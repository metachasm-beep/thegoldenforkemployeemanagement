'use server';

import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/prisma';
import {
  createNotification,
  getSessionUser,
  logAction,
  requireManagerOrCOO,
} from './core';
import { postBotChannelFeed } from '@/app/chatActions';
import {
  CLOSER_CONSTANTS,
  computeCloserBatchMetrics,
  computeCloserDailyQuotaSummary,
  evaluateCloserEodSubmission,
  getCloserActivityMeta,
  getDispositionMeta,
  PRIMARY_MANAGER_EMAIL,
} from '@/lib/closerEngine';
import { toIstDateKey } from '@/lib/hiringMetrics';
import { CloserLeadAssignmentRecord, Lead } from '@/types';

/**
 * Returns live per-Closer daily dispatch quota counts & today's active assignments
 * so the COO / Manager Lead Modal can display a real-time quota counter and dispatch directly.
 */
export async function getCloserDailyQuotaSnapshot(batchDate?: string) {
  await requireManagerOrCOO();

  try {
    await sweepIdleCloserSessions();
    const targetDate = batchDate || toIstDateKey(new Date());
    const [closers, todayAssignmentsRaw, todaySessionsRaw] = await Promise.all([
      prisma.employee.findMany({
        where: { role: 'Closer' },
        select: { id: true, name: true, email: true, role: true },
        orderBy: { name: 'asc' },
      }),
      prisma.closerLeadAssignment.findMany({
        where: {
          batchDate: targetDate,
          isRecycled: false,
        },
        orderBy: { slotNumber: 'asc' },
      }),
      prisma.closerWorkSession
        .findMany({
          where: { sessionDate: targetDate },
          orderBy: { startedAt: 'desc' },
        })
        .catch(() => []),
    ]);

    const assignments: CloserLeadAssignmentRecord[] = todayAssignmentsRaw.map((a) => ({
      ...a,
      assignedAt: a.assignedAt.toISOString(),
      firstTouchedAt: a.firstTouchedAt ? a.firstTouchedAt.toISOString() : null,
      lastWorkedAt: a.lastWorkedAt ? a.lastWorkedAt.toISOString() : null,
      closedAt: a.closedAt ? a.closedAt.toISOString() : null,
    }));

    const nowMs = Date.now();
    const liveStatusByCloser: Record<
      string,
      { liveStatus: 'ACTIVE' | 'AUTO_PAUSED_IDLE' | 'OFFLINE'; todayHours: number; activeModeLabel?: string }
    > = {};

    for (const c of closers) {
      const mySessions = todaySessionsRaw.filter((s) => s.employeeId === c.id);
      const active = mySessions.find((s) => s.status === 'ACTIVE');
      const latest = mySessions[0];
      const liveStatus: 'ACTIVE' | 'AUTO_PAUSED_IDLE' | 'OFFLINE' = active
        ? 'ACTIVE'
        : latest?.status === 'AUTO_PAUSED_IDLE'
        ? 'AUTO_PAUSED_IDLE'
        : 'OFFLINE';

      const todayMins = mySessions.reduce((sum, s) => {
        if (s.status === 'ACTIVE') {
          const el = Math.max(1, Math.round((nowMs - new Date(s.startedAt).getTime()) / 60000));
          return sum + Math.max(s.durationMinutes || 0, el);
        }
        if (s.verifiedBySupervisor && (s.status === 'COMPLETED' || s.status === 'AUTO_PAUSED_IDLE')) {
          return sum + Math.max(0, s.durationMinutes || 0);
        }
        return sum;
      }, 0);

      liveStatusByCloser[c.id] = {
        liveStatus,
        todayHours: Math.round((todayMins / 60) * 10) / 10,
        activeModeLabel: active ? getCloserActivityMeta(active.activityType).shortLabel : undefined,
      };
    }

    const summary = computeCloserDailyQuotaSummary(closers, assignments, targetDate);
    return {
      success: true,
      summary,
      assignments,
      liveStatusByCloser,
    };
  } catch (error: any) {
    console.error('getCloserDailyQuotaSnapshot error:', error);
    return {
      success: false,
      error: error.message || 'Failed to load Closer daily quota.',
    };
  }
}

/**
 * COO or Manager/Founder dispatches up to 10 fresh leads for a given IST date to a Closer.
 * Preserves Lead.employeeId (original lead generator) and sets Lead.closerId = closerId.
 */
export async function dispatchCloserLeads(params: {
  closerId: string;
  leadIds: string[];
  batchDate?: string;
  briefingNotes?: Record<string, string>;
}) {
  const user = await requireManagerOrCOO();

  try {
    const closer = await prisma.employee.findUnique({
      where: { id: params.closerId },
      select: { id: true, name: true, role: true },
    });
    if (!closer || closer.role !== 'Closer') {
      return { success: false, error: 'Selected employee is not a Closer.' };
    }

    const batchDate = params.batchDate || toIstDateKey(new Date());
    const uniqueLeadIds = Array.from(new Set(params.leadIds.filter(Boolean)));
    if (uniqueLeadIds.length === 0) {
      return { success: false, error: 'Please select at least 1 lead to dispatch.' };
    }

    const existingToday = await prisma.closerLeadAssignment.findMany({
      where: {
        closerId: closer.id,
        batchDate,
        isRecycled: false,
      },
      orderBy: { slotNumber: 'asc' },
    });

    const existingLeadIdSet = new Set(existingToday.map((a) => a.leadId));
    const newLeadIds = uniqueLeadIds.filter((id) => !existingLeadIdSet.has(id));

    const remainingSlots = Math.max(
      0,
      CLOSER_CONSTANTS.DAILY_LEAD_QUOTA - existingToday.length
    );

    if (remainingSlots <= 0) {
      return {
        success: false,
        error: `${closer.name} already has ${CLOSER_CONSTANTS.DAILY_LEAD_QUOTA}/${CLOSER_CONSTANTS.DAILY_LEAD_QUOTA} leads assigned for ${batchDate}.`,
      };
    }

    const leadIdsToDispatch = newLeadIds.slice(0, remainingSlots);
    if (leadIdsToDispatch.length === 0) {
      return {
        success: false,
        error: 'All selected leads are already in today’s batch for this Closer.',
      };
    }

    const leadsToAssign = await prisma.lead.findMany({
      where: { leadId: { in: leadIdsToDispatch } },
    });

    if (leadsToAssign.length === 0) {
      return { success: false, error: 'Selected leads could not be found.' };
    }

    let nextSlot = existingToday.length + 1;
    const createdIds: string[] = [];

    for (const lead of leadsToAssign) {
      if (lead.status === 'Converted' || lead.status === 'Lost') continue;

      const note = (params.briefingNotes?.[lead.leadId] || '').trim() || null;

      await prisma.closerLeadAssignment.upsert({
        where: {
          leadId_closerId_batchDate: {
            leadId: lead.leadId,
            closerId: closer.id,
            batchDate,
          },
        },
        update: {
          isRecycled: false,
          disposition: 'UNWORKED',
          slotNumber: nextSlot,
          cooBriefingNote: note,
          assignedById: user.employeeId,
          assignedAt: new Date(),
        },
        create: {
          leadId: lead.leadId,
          closerId: closer.id,
          assignedById: user.employeeId,
          batchDate,
          slotNumber: nextSlot,
          cooBriefingNote: note,
          disposition: 'UNWORKED',
          callAttempts: 0,
          closerNotes: '',
        },
      });

      // Set Lead.closerId while keeping Lead.employeeId intact (original creator attribution)
      await prisma.lead.update({
        where: { leadId: lead.leadId },
        data: { closerId: closer.id },
      });

      createdIds.push(lead.leadId);
      nextSlot += 1;
    }

    if (createdIds.length === 0) {
      return {
        success: false,
        error: 'No eligible open leads were dispatched (Converted/Lost leads are skipped).',
      };
    }

    const totalForDay = existingToday.length + createdIds.length;
    const dispatchedLeadNames = leadsToAssign
      .filter((l) => createdIds.includes(l.leadId))
      .map((l) => l.name);

    await logAction('DISPATCH_CLOSER_LEADS', {
      closerId: closer.id,
      closerName: closer.name,
      dispatchedById: user.employeeId,
      dispatchedByName: user.name || user.email,
      dispatchedByRole: user.role,
      batchDate,
      dispatchedCount: createdIds.length,
      totalForDay,
      leadIds: createdIds,
      leadNames: dispatchedLeadNames,
    });

    await createNotification(
      closer.id,
      `📋 ${user.name || user.role} handed you ${createdIds.length} lead${
        createdIds.length === 1 ? '' : 's'
      } for ${batchDate} (${totalForDay}/${CLOSER_CONSTANTS.DAILY_LEAD_QUOTA} today).`,
      '/'
    );

    // Notify Primary Manager (metachasm@gmail.com) whenever COO dispatches leads to a Closer
    if (String(user.email || '').toLowerCase() !== PRIMARY_MANAGER_EMAIL) {
      const primaryMgr = await prisma.employee.findFirst({
        where: { email: { equals: PRIMARY_MANAGER_EMAIL, mode: 'insensitive' } },
        select: { id: true },
      });
      if (primaryMgr && primaryMgr.id !== user.employeeId) {
        const previewNames =
          dispatchedLeadNames.length <= 2
            ? dispatchedLeadNames.join(', ')
            : `${dispatchedLeadNames.slice(0, 2).join(', ')} +${dispatchedLeadNames.length - 2} more`;
        await createNotification(
          primaryMgr.id,
          `👀 COO ${user.name || 'COO'} sent ${createdIds.length} lead${
            createdIds.length === 1 ? '' : 's'
          } (${previewNames}) to Closer ${closer.name} — Quota: ${totalForDay}/${
            CLOSER_CONSTANTS.DAILY_LEAD_QUOTA
          } (${batchDate}).`,
          '/coo?tab=oversight'
        );
      }
    }

    await postBotChannelFeed(
      '#closer-desk',
      `📋 **[Daily Closer Handoff — ${batchDate}]** ${user.name || user.role} dispatched **${
        createdIds.length
      } lead${createdIds.length === 1 ? '' : 's'}** to **${closer.name}** (Queue: \`${totalForDay}/${
        CLOSER_CONSTANTS.DAILY_LEAD_QUOTA
      }\`).`
    );

    revalidatePath('/');
    revalidatePath('/coo');
    return {
      success: true,
      dispatchedCount: createdIds.length,
      totalForDay,
    };
  } catch (error: any) {
    console.error('dispatchCloserLeads error:', error);
    return { success: false, error: error.message || 'Failed to dispatch leads.' };
  }
}

/**
 * Closer (or COO/Manager) updates disposition, call attempts, closing notes, and follow-up date
 * on an assigned lead. Automatically syncs the underlying Lead status & notes.
 */
export async function updateCloserAssignment(params: {
  assignmentId: string;
  disposition: string;
  callAttempts?: number;
  closerNotes?: string;
  nextFollowUpDate?: string;
}) {
  const user = await getSessionUser();
  if (!user) throw new Error('Unauthorized');

  try {
    const existing = await prisma.closerLeadAssignment.findUnique({
      where: { id: params.assignmentId },
    });
    if (!existing) return { success: false, error: 'Assignment not found.' };

    const isSupervisor = user.role === 'Manager' || user.role === 'COO';
    if (!isSupervisor && existing.closerId !== user.employeeId) {
      return { success: false, error: 'Forbidden: You can only update your own assigned leads.' };
    }

    // Closers cannot directly mark CLOSED_WON without Manager/COO payment verification
    let normalizedDisposition = params.disposition;
    if (normalizedDisposition === 'CLOSED_WON' && !isSupervisor) {
      normalizedDisposition = 'PENDING_VERIFICATION';
    }

    const meta = getDispositionMeta(normalizedDisposition);
    const now = new Date();
    const callAttempts =
      params.callAttempts !== undefined
        ? Math.max(0, Number(params.callAttempts) || 0)
        : existing.callAttempts;

    const wasTouched = meta.countsAsWorked || callAttempts > 0;
    const firstTouchedAt = existing.firstTouchedAt || (wasTouched ? now : null);

    const updated = await prisma.closerLeadAssignment.update({
      where: { id: existing.id },
      data: {
        disposition: normalizedDisposition,
        callAttempts,
        closerNotes:
          params.closerNotes !== undefined ? params.closerNotes : existing.closerNotes,
        nextFollowUpDate:
          params.nextFollowUpDate !== undefined
            ? params.nextFollowUpDate || null
            : existing.nextFollowUpDate,
        firstTouchedAt,
        lastWorkedAt: now,
        ...(normalizedDisposition === 'CLOSED_WON' && { closedAt: now }),
      },
    });

    // Sync underlying Lead record while preserving Lead.employeeId
    const lead = await prisma.lead.findUnique({ where: { leadId: existing.leadId } });
    if (lead) {
      const leadUpdate: Record<string, any> = {
        closerId: existing.closerId,
      };

      if (meta.mapsToLeadStatus) {
        if (meta.mapsToLeadStatus === 'Converted' && !isSupervisor) {
          leadUpdate.status = 'Pending Verification';
        } else {
          leadUpdate.status = meta.mapsToLeadStatus;
          if (meta.mapsToLeadStatus === 'Converted' && lead.status !== 'Converted') {
            leadUpdate.convertedAt = now;
          }
        }
      }

      if (params.nextFollowUpDate !== undefined && params.nextFollowUpDate) {
        leadUpdate.followUp = params.nextFollowUpDate;
      }

      if (params.closerNotes && params.closerNotes.trim().length > 0) {
        const cleanNote = params.closerNotes.trim();
        const tag = `[Closer ${toIstDateKey(now)}]: ${cleanNote}`;
        if (!lead.notes?.includes(cleanNote)) {
          leadUpdate.notes = lead.notes ? `${lead.notes}\n${tag}` : tag;
        }
      }

      await prisma.lead.update({
        where: { leadId: lead.leadId },
        data: leadUpdate,
      });

      if (
        (leadUpdate.status === 'Pending Verification' || leadUpdate.status === 'Converted') &&
        lead.status !== leadUpdate.status
      ) {
        const supervisors = await prisma.employee.findMany({
          where: { role: { in: ['Manager', 'COO'] } },
          select: { id: true },
        });
        for (const sup of supervisors) {
          await createNotification(
            sup.id,
            `🏆 Closer ${user.name || user.email} moved ${lead.name} to ${leadUpdate.status}!`,
            '/approvals'
          );
        }
        await postBotChannelFeed(
          '#closer-desk',
          `🏆 **[Closer Deal Update]** **${user.name || user.email}** moved **${
            lead.name
          }** to \`${leadUpdate.status}\`.\n[LEAD:${lead.leadId}]`
        );
      }
    }

    await logAction('UPDATE_CLOSER_ASSIGNMENT', {
      assignmentId: updated.id,
      leadId: updated.leadId,
      leadName: lead?.name || null,
      closerId: existing.closerId,
      assignedById: existing.assignedById,
      batchDate: existing.batchDate,
      disposition: updated.disposition,
      callAttempts: updated.callAttempts,
      closerNotes: updated.closerNotes || '',
    });

    revalidatePath('/');
    revalidatePath('/coo');
    revalidatePath('/approvals');
    revalidatePath('/leaderboard');

    return { success: true, assignment: updated };
  } catch (error: any) {
    console.error('updateCloserAssignment error:', error);
    return { success: false, error: error.message || 'Failed to update assignment.' };
  }
}

/**
 * Closer submits their EOD Daily Report (9:00 PM IST deadline).
 * Auto-computes exact objective counts from today's 10-lead batch.
 * Allows submission even if unworkedCount > 0, highlighting unworked count prominently to COO & Managers.
 */
export async function submitCloserDailyReport(params: {
  reportDate?: string;
  winsSummary: string;
  topObjections: string;
  tomorrowHotClosures: string;
  supportNeededFromCoo: string;
}) {
  const user = await getSessionUser();
  if (!user || user.role !== 'Closer') {
    return { success: false, error: 'Only Closers can submit a Closer EOD Report.' };
  }

  try {
    const now = new Date();
    const reportDate = params.reportDate || toIstDateKey(now);
    const { deadlineAt, isOnTime } = evaluateCloserEodSubmission(reportDate, now);

    const todayAssignmentsRaw = await prisma.closerLeadAssignment.findMany({
      where: {
        closerId: user.employeeId,
        batchDate: reportDate,
        isRecycled: false,
      },
    });

    const leadIds = todayAssignmentsRaw.map((a) => a.leadId);
    const relatedLeads =
      leadIds.length > 0
        ? await prisma.lead.findMany({ where: { leadId: { in: leadIds } } })
        : [];

    const leadsMap = new Map<string, Lead>(
      relatedLeads.map((row) => [
        row.leadId,
        {
          leadId: row.leadId,
          employeeId: row.employeeId,
          closerId: row.closerId || null,
          date: row.date,
          status: row.status,
          name: row.name,
          email: row.email,
          phone: row.phone,
          linkedIn: row.linkedIn,
          objections: row.objections,
          nextAction: row.nextAction,
          followUp: row.followUp,
          notes: row.notes,
          createdAt: row.createdAt,
          convertedAt: row.convertedAt || undefined,
          customFields: (row.customFields as Record<string, any>) || undefined,
        },
      ])
    );

    const serializedAssignments: CloserLeadAssignmentRecord[] = todayAssignmentsRaw.map((a) => ({
      ...a,
      assignedAt: a.assignedAt.toISOString(),
      firstTouchedAt: a.firstTouchedAt ? a.firstTouchedAt.toISOString() : null,
      lastWorkedAt: a.lastWorkedAt ? a.lastWorkedAt.toISOString() : null,
      closedAt: a.closedAt ? a.closedAt.toISOString() : null,
    }));

    const metrics = computeCloserBatchMetrics(serializedAssignments, leadsMap);

    // Sweep stale idle sessions and snapshot verified + active tracked minutes for reportDate
    await sweepIdleCloserSessions(user.employeeId);
    const daySessions = await prisma.closerWorkSession
      .findMany({
        where: { employeeId: user.employeeId, sessionDate: reportDate },
      })
      .catch(() => []);

    const trackedMinutesToday = daySessions.reduce((sum, s) => {
      const countable =
        s.status === 'ACTIVE' ||
        (s.verifiedBySupervisor &&
          (s.status === 'COMPLETED' || s.status === 'AUTO_PAUSED_IDLE'));
      if (!countable) return sum;
      if (s.status === 'ACTIVE') {
        const elapsed = Math.max(
          1,
          Math.round((now.getTime() - new Date(s.startedAt).getTime()) / 60000)
        );
        return sum + Math.max(s.durationMinutes || 0, elapsed);
      }
      return sum + Math.max(0, s.durationMinutes || 0);
    }, 0);

    const trackedHoursStr = (trackedMinutesToday / 60).toFixed(1);

    const report = await prisma.closerDailyReport.upsert({
      where: {
        closerId_reportDate: {
          closerId: user.employeeId,
          reportDate,
        },
      },
      update: {
        deadlineAt,
        submittedAt: now,
        isOnTime,
        assignedCount: metrics.assignedCount,
        workedCount: metrics.workedCount,
        unworkedCount: metrics.unworkedCount,
        connectedCount: metrics.connectedCount,
        demosCount: metrics.demosCount,
        proposalsSentCount: metrics.proposalsSentCount,
        sentForVerificationCount: metrics.sentForVerificationCount,
        closedWonCount: metrics.closedWonCount,
        lostCount: metrics.lostCount,
        netRevenueClosed: metrics.netRevenueClosed,
        trackedMinutesToday,
        winsSummary: params.winsSummary.trim(),
        topObjections: params.topObjections.trim(),
        tomorrowHotClosures: params.tomorrowHotClosures.trim(),
        supportNeededFromCoo: params.supportNeededFromCoo.trim(),
      },
      create: {
        closerId: user.employeeId,
        reportDate,
        deadlineAt,
        submittedAt: now,
        isOnTime,
        assignedCount: metrics.assignedCount,
        workedCount: metrics.workedCount,
        unworkedCount: metrics.unworkedCount,
        connectedCount: metrics.connectedCount,
        demosCount: metrics.demosCount,
        proposalsSentCount: metrics.proposalsSentCount,
        sentForVerificationCount: metrics.sentForVerificationCount,
        closedWonCount: metrics.closedWonCount,
        lostCount: metrics.lostCount,
        netRevenueClosed: metrics.netRevenueClosed,
        trackedMinutesToday,
        winsSummary: params.winsSummary.trim(),
        topObjections: params.topObjections.trim(),
        tomorrowHotClosures: params.tomorrowHotClosures.trim(),
        supportNeededFromCoo: params.supportNeededFromCoo.trim(),
      },
    });

    await logAction('SUBMIT_CLOSER_EOD_REPORT', {
      reportId: report.id,
      reportDate,
      isOnTime,
      workedCount: metrics.workedCount,
      unworkedCount: metrics.unworkedCount,
      assignedCount: metrics.assignedCount,
      trackedMinutesToday,
    });

    const supervisors = await prisma.employee.findMany({
      where: { role: { in: ['COO', 'Manager'] } },
      select: { id: true },
    });

    const unworkedFlag =
      metrics.unworkedCount > 0 ? ` ⚠️ ${metrics.unworkedCount} UNWORKED` : ' ✅ All Worked';
    const timingLabel = isOnTime ? 'On-Time (≤ 9 PM IST)' : 'Late (> 9 PM IST)';

    for (const sup of supervisors) {
      await createNotification(
        sup.id,
        `📝 Closer EOD Report (${reportDate}) by ${user.name || user.email}: ${metrics.workedCount}/${metrics.assignedCount} worked • ${trackedHoursStr}h/${CLOSER_CONSTANTS.DAILY_HOURS_TARGET}h logged${unworkedFlag} • ${timingLabel}`,
        '/coo'
      );
    }

    await postBotChannelFeed(
      '#closer-desk',
      `📝 **[Closer EOD Report — ${reportDate}]** **${user.name || user.email}** submitted (${timingLabel})\n• Queue: \`${metrics.workedCount}/${metrics.assignedCount} worked\`${unworkedFlag} | Shift Time: \`${trackedHoursStr}h / ${CLOSER_CONSTANTS.DAILY_HOURS_TARGET}h\`\n• Connected: \`${metrics.connectedCount}\` | Proposals: \`${metrics.proposalsSentCount}\` | Sent for Verification: \`${metrics.sentForVerificationCount}\` | Closed Won: \`${metrics.closedWonCount}\``
    );

    revalidatePath('/');
    revalidatePath('/coo');
    return { success: true, report };
  } catch (error: any) {
    console.error('submitCloserDailyReport error:', error);
    return { success: false, error: error.message || 'Failed to submit EOD report.' };
  }
}

/**
 * COO or Manager/Founder reviews, rates, and acknowledges a Closer's EOD Daily Report.
 */
export async function reviewCloserDailyReport(params: {
  reportId: string;
  cooRating: string;
  cooFeedback: string;
}) {
  const user = await requireManagerOrCOO();

  try {
    const report = await prisma.closerDailyReport.update({
      where: { id: params.reportId },
      data: {
        cooReviewed: true,
        cooReviewedById: user.employeeId,
        cooReviewedAt: new Date(),
        cooRating: params.cooRating || 'MEETS',
        cooFeedback: (params.cooFeedback || '').trim(),
      },
    });

    await logAction('REVIEW_CLOSER_EOD_REPORT', {
      reportId: report.id,
      closerId: report.closerId,
      reportDate: report.reportDate,
      cooRating: report.cooRating,
      cooFeedback: report.cooFeedback || '',
      reviewerRole: user.role,
      reviewerName: user.name || user.email,
    });

    await createNotification(
      report.closerId,
      `✅ ${user.name || user.role} reviewed your EOD Report (${report.reportDate}) — Rating: ${report.cooRating}.`,
      '/'
    );

    if (String(user.email || '').toLowerCase() !== PRIMARY_MANAGER_EMAIL) {
      const [primaryMgr, closerEmp] = await Promise.all([
        prisma.employee.findFirst({
          where: { email: { equals: PRIMARY_MANAGER_EMAIL, mode: 'insensitive' } },
          select: { id: true },
        }),
        prisma.employee.findUnique({
          where: { id: report.closerId },
          select: { name: true },
        }),
      ]);
      if (primaryMgr && primaryMgr.id !== user.employeeId) {
        await createNotification(
          primaryMgr.id,
          `👀 COO ${user.name || 'COO'} reviewed ${closerEmp?.name || 'Closer'}'s EOD Report (${
            report.reportDate
          }) — Rating: ${report.cooRating}.`,
          '/coo?tab=oversight'
        );
      }
    }

    revalidatePath('/');
    revalidatePath('/coo');
    return { success: true, report };
  } catch (error: any) {
    console.error('reviewCloserDailyReport error:', error);
    return { success: false, error: error.message || 'Failed to review EOD report.' };
  }
}

/**
 * COO or Manager/Founder recycles an unclosed/unresponsive lead back to the open pool
 * while preserving the historical CloserLeadAssignment row for audit & metrics.
 */
export async function recycleCloserAssignment(assignmentId: string) {
  await requireManagerOrCOO();

  try {
    const existing = await prisma.closerLeadAssignment.findUnique({
      where: { id: assignmentId },
    });
    if (!existing) return { success: false, error: 'Assignment not found.' };

    await prisma.closerLeadAssignment.update({
      where: { id: assignmentId },
      data: {
        isRecycled: true,
        disposition: 'RECYCLED',
      },
    });

    const lead = await prisma.lead.findUnique({ where: { leadId: existing.leadId } });
    if (lead && lead.status !== 'Converted' && lead.closerId === existing.closerId) {
      await prisma.lead.update({
        where: { leadId: lead.leadId },
        data: { closerId: null },
      });
    }

    await logAction('RECYCLE_CLOSER_LEAD', {
      assignmentId,
      leadId: existing.leadId,
      leadName: lead?.name || null,
      closerId: existing.closerId,
      batchDate: existing.batchDate,
    });

    revalidatePath('/');
    revalidatePath('/coo');
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message || 'Failed to recycle lead.' };
  }
}

/**
 * COO or Manager/Founder removes an unworked lead from today's 10-lead batch so they can swap in another lead.
 */
export async function removeAssignmentFromBatch(assignmentId: string) {
  await requireManagerOrCOO();

  try {
    const existing = await prisma.closerLeadAssignment.findUnique({
      where: { id: assignmentId },
    });
    if (!existing) return { success: false, error: 'Assignment not found.' };

    await prisma.closerLeadAssignment.delete({ where: { id: assignmentId } });

    // Check if the Closer still has any other active assignment for this lead; if not, clear Lead.closerId
    const otherActive = await prisma.closerLeadAssignment.findFirst({
      where: {
        leadId: existing.leadId,
        closerId: existing.closerId,
        isRecycled: false,
      },
    });
    if (!otherActive) {
      const lead = await prisma.lead.findUnique({ where: { leadId: existing.leadId } });
      if (lead && lead.closerId === existing.closerId && lead.status !== 'Converted') {
        await prisma.lead.update({
          where: { leadId: lead.leadId },
          data: { closerId: null },
        });
      }
    }

    await logAction('REMOVE_CLOSER_ASSIGNMENT', {
      assignmentId,
      leadId: existing.leadId,
      closerId: existing.closerId,
      batchDate: existing.batchDate,
      slotNumber: existing.slotNumber,
    });

    revalidatePath('/');
    revalidatePath('/coo');
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message || 'Failed to remove lead from batch.' };
  }
}

/* ============================================================================
 * CLOSER SHIFT / ACTIVITY BLOCK TIME TRACKER (8h/day target, 1h standby)
 * Strictly isolated from CooWorkSession / CooMonthlyLedger.
 * ========================================================================== */

export async function sweepIdleCloserSessions(employeeId?: string) {
  try {
    const activeSessions = await prisma.closerWorkSession.findMany({
      where: {
        status: 'ACTIVE',
        ...(employeeId ? { employeeId } : {}),
      },
    });

    const now = new Date();
    const idleCapMs = CLOSER_CONSTANTS.IDLE_TIMEOUT_MS; // 1 hour

    for (const s of activeSessions) {
      const startedAtMs = new Date(s.startedAt).getTime();
      const lastBeatMs = new Date(s.lastHeartbeatAt).getTime();
      const sessionAgeMs = now.getTime() - startedAtMs;
      const elapsedSinceHeartbeat = now.getTime() - lastBeatMs;

      if (sessionAgeMs >= idleCapMs && elapsedSinceHeartbeat > idleCapMs) {
        const cappedEnd = new Date(Math.min(now.getTime(), lastBeatMs + idleCapMs));
        const durationMinutes = Math.max(
          1,
          Math.round((cappedEnd.getTime() - startedAtMs) / 60000)
        );
        await prisma.closerWorkSession.update({
          where: { id: s.id },
          data: {
            status: 'AUTO_PAUSED_IDLE',
            endedAt: cappedEnd,
            durationMinutes,
          },
        });

        const emp = await prisma.employee.findUnique({ where: { id: s.employeeId } });
        if (emp) {
          const cf = (emp.customFields as Record<string, any>) || {};
          await prisma.employee
            .update({
              where: { id: s.employeeId },
              data: { customFields: { ...cf, chatStatus: null } },
            })
            .catch(() => {});
        }
      }
    }
  } catch (e) {
    console.error('Failed to sweep idle Closer sessions:', e);
  }
}

/**
 * Starts (or switches) a Closer's single shift / activity block timer.
 * Automatically closes any currently running block cleanly and syncs live chatStatus + #closer-desk.
 */
export async function startCloserWorkSession(params: {
  activityType: string;
  taskTitle?: string;
  notes?: string;
  relatedLeadId?: string | null;
}) {
  const user = await getSessionUser();
  if (!user || user.role !== 'Closer') {
    return { success: false, error: 'Only Closers can start a Closer shift session.' };
  }

  try {
    const employeeId = user.employeeId;
    await sweepIdleCloserSessions(employeeId);

    const now = new Date();
    const sessionDate = toIstDateKey(now);
    const activityMeta = getCloserActivityMeta(params.activityType);
    const taskTitle = (params.taskTitle || '').trim() || activityMeta.label;
    const notes = (params.notes || '').trim();
    const relatedLeadId = params.relatedLeadId || null;

    // Close any currently active block for this Closer cleanly before starting the new one
    const existingActive = await prisma.closerWorkSession.findMany({
      where: { employeeId, status: 'ACTIVE' },
    });
    for (const act of existingActive) {
      const mins = Math.max(
        1,
        Math.round((now.getTime() - new Date(act.startedAt).getTime()) / 60000)
      );
      await prisma.closerWorkSession.update({
        where: { id: act.id },
        data: {
          status: 'COMPLETED',
          endedAt: now,
          lastHeartbeatAt: now,
          durationMinutes: mins,
        },
      });
    }

    const session = await prisma.closerWorkSession.create({
      data: {
        employeeId,
        activityType: activityMeta.code,
        taskTitle,
        notes,
        relatedLeadId,
        sessionDate,
        status: 'ACTIVE',
        startedAt: now,
        lastHeartbeatAt: now,
        verifiedBySupervisor: true,
      },
    });

    await logAction('CLOSER_START_SESSION', {
      sessionId: session.id,
      activityType: activityMeta.code,
      taskTitle,
      sessionDate,
      relatedLeadId,
    });

    // Auto-sync live Closer status badge in /chat & /team
    const emp = await prisma.employee.findUnique({ where: { id: employeeId } });
    if (emp) {
      const cf = (emp.customFields as Record<string, any>) || {};
      await prisma.employee
        .update({
          where: { id: employeeId },
          data: {
            customFields: {
              ...cf,
              chatStatus: {
                emoji: activityMeta.emoji,
                text: `Closer Shift: ${activityMeta.shortLabel}`,
                updatedAt: now.toISOString(),
              },
            },
          },
        })
        .catch(() => {});
    }

    await postBotChannelFeed(
      '#closer-desk',
      `🟢 **[Closer Shift Active]** **${user.name || user.email}** clocked into **${activityMeta.emoji} ${activityMeta.label}**${
        taskTitle !== activityMeta.label ? ` — *${taskTitle}*` : ''
      }`
    );

    revalidatePath('/');
    revalidatePath('/coo');
    revalidatePath('/chat');
    return { success: true, sessionId: session.id };
  } catch (error: any) {
    console.error('startCloserWorkSession error:', error);
    return { success: false, error: error.message || 'Failed to start closing shift.' };
  }
}

/**
 * Stops an active Closer shift / activity block, logs duration, and clears live chatStatus.
 */
export async function stopCloserWorkSession(sessionId: string, closingNotes?: string) {
  const user = await getSessionUser();
  if (!user) throw new Error('Unauthorized');

  try {
    const existing = await prisma.closerWorkSession.findUnique({ where: { id: sessionId } });
    if (!existing) return { success: false, error: 'Session not found.' };

    const isSupervisor = user.role === 'Manager' || user.role === 'COO';
    if (!isSupervisor && existing.employeeId !== user.employeeId) {
      return { success: false, error: 'Forbidden.' };
    }

    const now = new Date();
    const durationMinutes = Math.max(
      1,
      Math.round((now.getTime() - new Date(existing.startedAt).getTime()) / 60000)
    );

    const updated = await prisma.closerWorkSession.update({
      where: { id: sessionId },
      data: {
        status: 'COMPLETED',
        endedAt: now,
        lastHeartbeatAt: now,
        durationMinutes,
        notes:
          closingNotes !== undefined && closingNotes.trim() !== ''
            ? closingNotes.trim()
            : existing.notes,
      },
    });

    await logAction('CLOSER_COMPLETE_SESSION', {
      sessionId,
      employeeId: existing.employeeId,
      activityType: updated.activityType,
      durationMinutes,
      stoppedBy: user.email,
    });

    const emp = await prisma.employee.findUnique({ where: { id: existing.employeeId } });
    if (emp) {
      const cf = (emp.customFields as Record<string, any>) || {};
      await prisma.employee
        .update({
          where: { id: existing.employeeId },
          data: { customFields: { ...cf, chatStatus: null } },
        })
        .catch(() => {});
    }

    const activityMeta = getCloserActivityMeta(updated.activityType);
    const hrsLabel =
      durationMinutes >= 60
        ? `${Math.floor(durationMinutes / 60)}h ${durationMinutes % 60}m`
        : `${durationMinutes}m`;

    await postBotChannelFeed(
      '#closer-desk',
      `⏹️ **[Closer Block Completed]** **${emp?.name || user.name || user.email}** logged **${hrsLabel}** on **${activityMeta.emoji} ${activityMeta.label}**${
        updated.notes ? `\n> ${updated.notes}` : ''
      }`
    );

    revalidatePath('/');
    revalidatePath('/coo');
    revalidatePath('/chat');
    return { success: true, durationMinutes };
  } catch (error: any) {
    console.error('stopCloserWorkSession error:', error);
    return { success: false, error: error.message || 'Failed to stop shift block.' };
  }
}

/**
 * Resumes an AUTO_PAUSED_IDLE Closer session into a fresh active block with the same mode & focus.
 */
export async function resumeCloserWorkSession(sessionId: string) {
  const user = await getSessionUser();
  if (!user || user.role !== 'Closer') {
    return { success: false, error: 'Only Closers can resume their shift session.' };
  }

  try {
    const paused = await prisma.closerWorkSession.findUnique({ where: { id: sessionId } });
    if (!paused || paused.employeeId !== user.employeeId) {
      return { success: false, error: 'Paused session not found.' };
    }

    return await startCloserWorkSession({
      activityType: paused.activityType,
      taskTitle: paused.taskTitle,
      notes: paused.notes,
      relatedLeadId: paused.relatedLeadId,
    });
  } catch (error: any) {
    return { success: false, error: error.message || 'Failed to resume session.' };
  }
}

/**
 * COO or Manager/Founder verifies or flags a Closer's tracked work session.
 */
export async function toggleVerifyCloserSession(sessionId: string, verified: boolean) {
  const user = await requireManagerOrCOO();

  try {
    const existing = await prisma.closerWorkSession.findUnique({ where: { id: sessionId } });
    if (!existing) return { success: false, error: 'Session not found.' };

    await prisma.closerWorkSession.update({
      where: { id: sessionId },
      data: {
        verifiedBySupervisor: verified,
        reviewedById: user.employeeId,
        status: verified
          ? existing.status === 'FLAGGED_BY_SUPERVISOR'
            ? 'COMPLETED'
            : existing.status
          : 'FLAGGED_BY_SUPERVISOR',
      },
    });

    await logAction('CLOSER_VERIFY_SESSION', {
      sessionId,
      closerId: existing.employeeId,
      verified,
      reviewedBy: user.email,
    });

    revalidatePath('/coo');
    revalidatePath('/');
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message || 'Failed to update session verification.' };
  }
}

/**
 * 1-Click "Ping COO / Manager for Backup" from the Closer's active timer bar.
 * Sends instant bell notification + posts active deal context into #closer-desk.
 */
export async function requestCooBackup(params: {
  message: string;
  leadId?: string | null;
}) {
  const user = await getSessionUser();
  if (!user || user.role !== 'Closer') {
    return { success: false, error: 'Only Closers can request COO backup.' };
  }

  try {
    const cleanMsg = (params.message || '').trim();
    if (!cleanMsg) {
      return { success: false, error: 'Please include a brief note on what backup you need.' };
    }

    const lead = params.leadId
      ? await prisma.lead.findUnique({
          where: { leadId: params.leadId },
          select: { leadId: true, name: true, phone: true, status: true },
        })
      : null;

    const supervisors = await prisma.employee.findMany({
      where: { role: { in: ['COO', 'Manager'] } },
      select: { id: true },
    });

    const leadSuffix = lead ? ` on ${lead.name}` : '';
    for (const sup of supervisors) {
      await createNotification(
        sup.id,
        `🆘 Closer ${user.name || user.email} requested COO backup${leadSuffix}: "${cleanMsg}"`,
        '/coo?tab=closer_desk'
      );
    }

    await postBotChannelFeed(
      '#closer-desk',
      `🆘 **[COO Backup Requested]** **${user.name || user.email}**${
        lead ? ` regarding **${lead.name}** (${lead.status})` : ''
      }:\n> ${cleanMsg}${lead ? `\n[LEAD:${lead.leadId}]` : ''}`
    );

    await logAction('CLOSER_BACKUP_PING', {
      closerId: user.employeeId,
      leadId: lead?.leadId || null,
      leadName: lead?.name || null,
      message: cleanMsg,
    });

    revalidatePath('/chat');
    revalidatePath('/coo');
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message || 'Failed to send backup ping.' };
  }
}

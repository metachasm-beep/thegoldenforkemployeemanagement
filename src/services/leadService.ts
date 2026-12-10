'use server';
import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/prisma';
import { extractCustomFields } from '@/lib/customFieldsUtils';
import { getKraftshalaMeta, isKraftshalaEmployee } from '@/lib/kraftshala';
import { getSessionUser, logAction, createNotification } from './core';
import { postBotChannelFeed } from '@/app/chatActions';

export async function addLead(data: FormData) {
  try {
    const user = await getSessionUser();
    const role = user?.role || 'Employee';
    if (role === 'Closer') {
      return {
        success: false,
        error: 'Closers do not generate leads. Work the 10 daily leads dispatched by the COO.',
      };
    }
    let status = data.get('status') as string;
    if (status === 'Converted' && role !== 'Manager' && role !== 'COO' && role !== 'Team Lead') {
      status = 'Pending Verification';
    }

    const targetEmployeeId = user?.employeeId || (data.get('employeeId') as string);
    let creatorName = (user?.name as string) || '';
    let creatorPartner: string | null = null;
    let creatorCohort: string | null = null;
    if (targetEmployeeId) {
      const empRow = await prisma.employee.findUnique({
        where: { id: targetEmployeeId },
        select: { name: true, role: true, startDate: true, customFields: true },
      });
      if (!creatorName && empRow?.name) creatorName = empRow.name.trim();
      if (empRow && isKraftshalaEmployee(empRow as any)) {
        const meta = getKraftshalaMeta(empRow as any);
        creatorPartner = meta.partnerOrg;
        creatorCohort = meta.cohortName;
      }
    }

    const extractedCustom = extractCustomFields(data);
    if (creatorName) {
      extractedCustom.createdByName = creatorName;
    }
    if (creatorPartner) {
      extractedCustom.createdByPartner = creatorPartner;
    }
    if (creatorCohort) {
      extractedCustom.createdByCohort = creatorCohort;
    }
    const pricingRegion = data.get('pricingRegion') as string | null;
    if (pricingRegion) {
      extractedCustom.pricingRegion = pricingRegion;
    }
    const billingModel = data.get('billingModel') as string | null;
    if (billingModel) {
      extractedCustom.billingModel = billingModel;
    }
    const extraOutletsRaw = data.get('extraOutlets');
    if (extraOutletsRaw !== null && extraOutletsRaw !== '') {
      extractedCustom.extraOutlets = Math.max(1, Number(extraOutletsRaw) || 1);
    }
    const subscribedModulesRaw = data.get('subscribedModules') as string | null;
    if (subscribedModulesRaw) {
      try {
        extractedCustom.subscribedModules = JSON.parse(subscribedModulesRaw);
      } catch {
        // ignore invalid json
      }
    }
    const netAnnualRevenueRaw = data.get('netAnnualRevenue');
    if (netAnnualRevenueRaw !== null && netAnnualRevenueRaw !== '') {
      extractedCustom.netAnnualRevenue = Number(netAnnualRevenueRaw);
    }
    const grossInvoiceRaw = data.get('grossInvoiceWithGst');
    if (grossInvoiceRaw !== null && grossInvoiceRaw !== '') {
      extractedCustom.grossInvoiceWithGst = Number(grossInvoiceRaw);
    }
    if (data.get('liveDemoCompleted') === 'true') {
      extractedCustom.liveDemoCompleted = true;
    }
    if (data.get('freeTrialEnrolled') === 'true') {
      extractedCustom.freeTrialEnrolled = true;
    }
    if (data.get('isUpsell') === 'true') {
      extractedCustom.isUpsell = true;
    }

    const lead = await prisma.lead.create({
      data: {
        employeeId: targetEmployeeId,
        date: new Date().toISOString().split('T')[0],
        status: status,
        name: (data.get('name') as string) || '',
        email: (data.get('email') as string) || null,
        phone: (data.get('phone') as string) || null,
        linkedIn: (data.get('linkedIn') as string) || null,
        objections: (data.get('objections') as string) || null,
        nextAction: (data.get('nextAction') as string) || null,
        notes: (data.get('notes') as string) || '',
        followUp: (data.get('followUp') as string) || '',
        customFields: extractedCustom,
      },
    });
    await logAction('CREATE_LEAD', { leadId: lead.leadId, leadDetails: lead });
    await postBotChannelFeed(
      '#field-pipeline-feed',
      `🎯 **[New Lead Logged]** **${lead.name}** logged by \`${user?.email || 'Sales Team'}\` — Stage: \`${status}\`\n[LEAD:${lead.leadId}]\n[ACTION:DEMO:${lead.leadId}]`
    );
    revalidatePath('/');
    revalidatePath('/leaderboard');
    return { success: true };
  } catch (e: any) {
    return { success: false, error: e.message };
  }
}

export async function checkDuplicateLead(email: string) {
  if (!email) return false;
  const existing = await prisma.lead.findFirst({ where: { email } });
  return !!existing;
}

export async function updateLead(leadId: string, updates: Record<string, any>) {
  try {
    const user = await getSessionUser();
    const role = user?.role || 'Employee';

    const existingLead = await prisma.lead.findUnique({ where: { leadId } });
    if (!existingLead) {
      return { success: false, error: 'Lead not found' };
    }

    let status = updates.status || updates.stage;
    if (status === 'Converted' && role !== 'Manager' && role !== 'COO' && role !== 'Team Lead') {
      status = 'Pending Verification';
    }

    const updateData: any = {};
    if (status) {
      updateData.status = status;
      if (status === 'Converted' && existingLead.status !== 'Converted') {
        updateData.convertedAt = new Date();
      }
    }
    if (updates.name !== undefined) updateData.name = updates.name;
    if (updates.email !== undefined) updateData.email = updates.email || null;
    if (updates.phone !== undefined) updateData.phone = updates.phone || null;
    if (updates.linkedIn !== undefined) updateData.linkedIn = updates.linkedIn || null;
    if (updates.notes !== undefined) updateData.notes = updates.notes;
    if (updates.followUp !== undefined) updateData.followUp = updates.followUp;
    if (updates.nextAction !== undefined) updateData.nextAction = updates.nextAction || null;
    if (updates.objections !== undefined) updateData.objections = updates.objections || null;
    if (
      updates.employeeId !== undefined &&
      updates.employeeId &&
      (role === 'Manager' || role === 'COO' || role === 'Team Lead')
    ) {
      updateData.employeeId = updates.employeeId;
    }
    if (updates.customFields !== undefined) {
      updateData.customFields = {
        ...((existingLead.customFields as Record<string, any>) || {}),
        ...(updates.customFields || {}),
      };
    }

    const lead = await prisma.lead.update({
      where: { leadId },
      data: updateData,
    });

    // Sync active CloserLeadAssignment disposition when lead stage changes
    if (status && lead.closerId) {
      const syncedDisp =
        status === 'Converted'
          ? 'CLOSED_WON'
          : status === 'Pending Verification'
          ? 'PENDING_VERIFICATION'
          : status === 'Proposal Sent'
          ? 'PROPOSAL_SENT'
          : status === 'Lost'
          ? 'CLOSED_LOST'
          : null;
      if (syncedDisp) {
        await prisma.closerLeadAssignment
          .updateMany({
            where: { leadId, closerId: lead.closerId, isRecycled: false },
            data: {
              disposition: syncedDisp,
              lastWorkedAt: new Date(),
              ...(syncedDisp === 'CLOSED_WON' && { closedAt: new Date() }),
            },
          })
          .catch(() => {});
      }
    }

    await logAction('UPDATE_LEAD', { leadId, updates, leadDetails: lead });

    // Notify manager if newly moved to Converted or Pending Verification
    if (
      (status === 'Converted' || status === 'Pending Verification') &&
      existingLead.status !== status
    ) {
      const managers = await prisma.employee.findMany({
        where: { role: { in: ['Manager', 'COO'] } },
      });
      for (const m of managers) {
        await createNotification(m.id, `Lead ${lead.name} marked ${status} by ${user.email}`);
      }
      await postBotChannelFeed(
        '#field-pipeline-feed',
        `${
          status === 'Converted'
            ? '🏆 **[Deal Converted!]**'
            : '⏳ **[Conversion Pending Verification]**'
        } **${lead.name}** updated to \`${status}\` by \`${user?.email}\`\n[LEAD:${lead.leadId}]\n[ACTION:DEMO:${lead.leadId}]`
      );
    }

    revalidatePath('/');
    revalidatePath('/leaderboard');
    revalidatePath('/coo');
    return {
      success: true,
      lead: lead as any,
    };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function bulkReassignLeads(
  leadIds: string[],
  newEmployeeId: string,
  newAssigneeName: string
) {
  const user = await getSessionUser();
  if (!user || (user.role !== 'Manager' && user.role !== 'COO')) {
    throw new Error('Forbidden');
  }
  try {
    await prisma.lead.updateMany({
      where: { leadId: { in: leadIds } },
      data: { employeeId: newEmployeeId, name: newAssigneeName },
    });
    await logAction('BULK_REASSIGN_LEADS', { count: leadIds.length, newEmployeeId });
    revalidatePath('/');
    revalidatePath('/leaderboard');
    return { success: true };
  } catch {
    return { success: false };
  }
}

export async function updateLeadStatusWithReason(
  leadId: string,
  newStage: string,
  reason?: string
) {
  try {
    const user = await getSessionUser();
    if (user.role !== 'Manager' && user.role !== 'COO' && user.role !== 'Team Lead') {
      throw new Error('Unauthorized');
    }

    const isConverted = newStage === 'Converted';
    const lead = await prisma.lead.update({
      where: { leadId },
      data: {
        status: newStage,
        ...(isConverted && { convertedAt: new Date() }),
      },
    });

    // Keep CloserLeadAssignment in sync when Manager/COO verifies or rejects conversion
    if (lead.closerId) {
      await prisma.closerLeadAssignment
        .updateMany({
          where: { leadId, closerId: lead.closerId, isRecycled: false },
          data: {
            disposition: isConverted ? 'CLOSED_WON' : 'FOLLOW_UP',
            lastWorkedAt: new Date(),
            ...(isConverted && { closedAt: new Date() }),
          },
        })
        .catch(() => {});
    }

    await logAction('UPDATE_LEAD_STATUS', { leadId, newStage, reason, leadDetails: lead });

    // Notify the conversion credit owner (Closer if assigned, otherwise original executive)
    const notifyTargetId = lead.closerId || lead.employeeId;
    if (newStage === 'Converted') {
      await createNotification(
        notifyTargetId,
        `Your sale conversion for ${lead.name} was verified and approved!`
      );
    } else {
      await createNotification(
        notifyTargetId,
        `Your sale conversion for ${lead.name} was rejected. Reason: ${reason || 'Not provided'}`
      );
    }

    revalidatePath('/');
    revalidatePath('/approvals');
    revalidatePath('/leaderboard');
    revalidatePath('/coo');
  } catch (e) {
    console.error(e);
    throw e;
  }
}

export async function deleteLead(leadId: string) {
  try {
    const user = await getSessionUser();
    const lead = await prisma.lead.findUnique({ where: { leadId } });
    if (!lead) return { success: false, error: 'Not found' };

    if (
      user.role !== 'Manager' &&
      user.role !== 'COO' &&
      lead.employeeId !== user.employeeId
    ) {
      throw new Error('Unauthorized');
    }

    await prisma.lead.delete({
      where: { leadId },
    });

    await logAction('DELETE_LEAD', { leadId, leadDetails: lead });
    revalidatePath('/');
    revalidatePath('/leaderboard');
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

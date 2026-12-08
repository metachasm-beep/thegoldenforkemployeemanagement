'use server';

import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/prisma';
import {
  createNotification,
  logAction,
  requireManagerOrCOO,
  requireManagerOrHR,
} from './core';
import { toIstDateKey } from '@/lib/hiringMetrics';
import {
  computeOverallScore,
  getRoleCompensationDefaults,
  suggestStageFromOutcome,
} from '@/lib/hrRecruitment';
import { serializeHrCandidate, serializeHrInterview } from '@/lib/db/hr';

function parseOptionalNumber(val: unknown): number | null {
  if (val === undefined || val === null || val === '') return null;
  const n = Number(val);
  return Number.isNaN(n) ? null : n;
}

function parseOptionalScore(val: unknown): number | null {
  const n = parseOptionalNumber(val);
  if (n === null) return null;
  const clamped = Math.round(n);
  if (clamped < 1 || clamped > 5) return null;
  return clamped;
}

async function notifyManagersAndCoo(message: string, link: string, excludeEmployeeId?: string) {
  try {
    const leaders = await prisma.employee.findMany({
      where: { role: { in: ['Manager', 'COO'] } },
      select: { id: true },
    });
    await Promise.all(
      leaders
        .filter((l) => l.id !== excludeEmployeeId)
        .map((l) => createNotification(l.id, message, link))
    );
  } catch (e) {
    console.error('Manager HR notification failed:', e);
  }
}

export type CreateCandidateAndInterviewInput = {
  fullName: string;
  phone: string;
  email?: string;
  city?: string;
  linkedinUrl?: string;
  resumeUrl?: string;
  roleApplied: string;
  source: string;
  referredByEmployeeId?: string;
  experienceYears?: number | string | null;
  currentCompany?: string;
  currentCtcMonthly?: number | string | null;
  expectedCtcMonthly?: number | string | null;
  offeredCtcMonthly?: number | string | null;
  noticePeriodDays?: number | string | null;
  stage?: string;
  rejectionReason?: string;
  expectedJoiningDate?: string;
  joiningStatus?: string;
  nextFollowUpDate?: string;
  tags?: string[];
  notes?: string;
  includeInterview?: boolean;
  interview?: {
    roundType: string;
    mode: string;
    interviewDateIST: string;
    durationMinutes?: number | string;
    outcome: string;
    communicationScore?: number | string | null;
    salesAptitudeScore?: number | string | null;
    experienceScore?: number | string | null;
    attitudeScore?: number | string | null;
    strengths?: string;
    concerns?: string;
    summaryNotes?: string;
    recordingOrDocUrl?: string;
  };
};

export async function createCandidateAndInterviewAction(input: CreateCandidateAndInterviewInput) {
  const user = await requireManagerOrHR();

  const fullName = String(input.fullName || '').trim();
  const phone = String(input.phone || '').trim();
  const roleApplied = String(input.roleApplied || 'Sales Executive').trim();

  if (!fullName || !phone) {
    return { success: false, error: 'Candidate full name and phone number are required.' };
  }

  try {
    const todayIST = toIstDateKey(new Date());
    const now = new Date();
    const includeInterview = Boolean(input.includeInterview && input.interview);

    const resolvedStage =
      input.stage ||
      (includeInterview && input.interview
        ? suggestStageFromOutcome('SOURCED', input.interview.outcome)
        : 'SOURCED');

    const isHiredStage = resolvedStage === 'HIRED' || resolvedStage === 'ONBOARDED';
    const isOfferedStage = resolvedStage === 'OFFER_EXTENDED' || isHiredStage;

    const comm = parseOptionalScore(input.interview?.communicationScore);
    const sales = parseOptionalScore(input.interview?.salesAptitudeScore);
    const exp = parseOptionalScore(input.interview?.experienceScore);
    const att = parseOptionalScore(input.interview?.attitudeScore);
    const overallRating = computeOverallScore({
      communicationScore: comm,
      salesAptitudeScore: sales,
      experienceScore: exp,
      attitudeScore: att,
    });

    const created = await prisma.hrCandidate.create({
      data: {
        fullName,
        phone,
        email: input.email?.trim() || null,
        city: input.city?.trim() || null,
        linkedinUrl: input.linkedinUrl?.trim() || null,
        resumeUrl: input.resumeUrl?.trim() || null,
        roleApplied,
        source: String(input.source || 'Direct').trim() || 'Direct',
        referredByEmployeeId: input.referredByEmployeeId?.trim() || null,
        experienceYears: parseOptionalNumber(input.experienceYears),
        currentCompany: input.currentCompany?.trim() || null,
        currentCtcMonthly: parseOptionalNumber(input.currentCtcMonthly),
        expectedCtcMonthly: parseOptionalNumber(input.expectedCtcMonthly),
        offeredCtcMonthly: parseOptionalNumber(input.offeredCtcMonthly),
        noticePeriodDays: parseOptionalNumber(input.noticePeriodDays) ?? 0,
        stage: resolvedStage,
        rejectionReason: input.rejectionReason?.trim() || null,
        offerExtendedAt: isOfferedStage ? now : null,
        expectedJoiningDate: input.expectedJoiningDate?.trim() || null,
        hiredAt: isHiredStage ? now : null,
        hiredDateIST: isHiredStage ? todayIST : null,
        joiningStatus: isHiredStage
          ? input.joiningStatus?.trim() || 'PENDING_JOINING'
          : input.joiningStatus?.trim() || null,
        ownerHrId: user.employeeId,
        hiredById: isHiredStage ? user.employeeId : null,
        nextFollowUpDate: input.nextFollowUpDate?.trim() || null,
        tags: (input.tags || []).map((t) => t.trim()).filter(Boolean),
        notes: String(input.notes || '').trim(),
        interviews: includeInterview && input.interview
          ? {
              create: {
                interviewerId: user.employeeId,
                roundNumber: 1,
                roundType: input.interview.roundType || 'HR_SCREENING',
                mode: input.interview.mode || 'PHONE',
                interviewDateIST: input.interview.interviewDateIST || todayIST,
                scheduledAt: now,
                conductedAt:
                  input.interview.outcome !== 'PENDING' && input.interview.outcome !== 'RESCHEDULED'
                    ? now
                    : null,
                durationMinutes: Number(input.interview.durationMinutes) || 20,
                outcome: input.interview.outcome || 'PENDING',
                communicationScore: comm,
                salesAptitudeScore: sales,
                experienceScore: exp,
                attitudeScore: att,
                overallRating,
                strengths: String(input.interview.strengths || '').trim(),
                concerns: String(input.interview.concerns || '').trim(),
                summaryNotes: String(input.interview.summaryNotes || '').trim(),
                recordingOrDocUrl: input.interview.recordingOrDocUrl?.trim() || null,
              },
            }
          : undefined,
      },
      include: {
        interviews: {
          orderBy: [{ interviewDateIST: 'desc' }, { roundNumber: 'desc' }],
        },
      },
    });

    await logAction(includeInterview ? 'HR_INTERVIEW_LOGGED' : 'HR_CANDIDATE_CREATED', {
      candidateId: created.id,
      fullName: created.fullName,
      roleApplied: created.roleApplied,
      stage: created.stage,
      outcome: input.interview?.outcome || null,
    });

    if (isHiredStage) {
      await notifyManagersAndCoo(
        `🎉 ${user.name || 'HR'} marked ${created.fullName} (${created.roleApplied}) as Hired!`,
        '/hr',
        user.employeeId
      );
    } else if (resolvedStage === 'OFFER_EXTENDED') {
      await notifyManagersAndCoo(
        `📄 ${user.name || 'HR'} extended an offer to ${created.fullName} (${created.roleApplied}).`,
        '/hr',
        user.employeeId
      );
    }

    revalidatePath('/hr');
    revalidatePath('/');
    return { success: true, candidate: serializeHrCandidate(created) };
  } catch (e: any) {
    console.error('createCandidateAndInterviewAction failed:', e);
    return { success: false, error: e?.message || 'Failed to save candidate & interview.' };
  }
}

export type LogHrInterviewInput = {
  candidateId: string;
  roundType: string;
  mode: string;
  interviewDateIST: string;
  durationMinutes?: number | string;
  outcome: string;
  communicationScore?: number | string | null;
  salesAptitudeScore?: number | string | null;
  experienceScore?: number | string | null;
  attitudeScore?: number | string | null;
  strengths?: string;
  concerns?: string;
  summaryNotes?: string;
  recordingOrDocUrl?: string;
  updateCandidateStage?: string;
  rejectionReason?: string;
  offeredCtcMonthly?: number | string | null;
  expectedJoiningDate?: string;
  nextFollowUpDate?: string;
};

export async function logHrInterviewAction(input: LogHrInterviewInput) {
  const user = await requireManagerOrHR();

  try {
    const candidate = await prisma.hrCandidate.findUnique({
      where: { id: input.candidateId },
      include: { interviews: true },
    });
    if (!candidate) {
      return { success: false, error: 'Candidate not found.' };
    }

    const nextRoundNumber =
      candidate.interviews.reduce((max, iv) => Math.max(max, iv.roundNumber), 0) + 1;
    const now = new Date();
    const todayIST = toIstDateKey(now);

    const comm = parseOptionalScore(input.communicationScore);
    const sales = parseOptionalScore(input.salesAptitudeScore);
    const exp = parseOptionalScore(input.experienceScore);
    const att = parseOptionalScore(input.attitudeScore);
    const overallRating = computeOverallScore({
      communicationScore: comm,
      salesAptitudeScore: sales,
      experienceScore: exp,
      attitudeScore: att,
    });

    const newInterview = await prisma.hrInterview.create({
      data: {
        candidateId: candidate.id,
        interviewerId: user.employeeId,
        roundNumber: nextRoundNumber,
        roundType: input.roundType || 'HR_SCREENING',
        mode: input.mode || 'PHONE',
        interviewDateIST: input.interviewDateIST || todayIST,
        scheduledAt: now,
        conductedAt:
          input.outcome !== 'PENDING' && input.outcome !== 'RESCHEDULED' ? now : null,
        durationMinutes: Number(input.durationMinutes) || 20,
        outcome: input.outcome || 'PENDING',
        communicationScore: comm,
        salesAptitudeScore: sales,
        experienceScore: exp,
        attitudeScore: att,
        overallRating,
        strengths: String(input.strengths || '').trim(),
        concerns: String(input.concerns || '').trim(),
        summaryNotes: String(input.summaryNotes || '').trim(),
        recordingOrDocUrl: input.recordingOrDocUrl?.trim() || null,
      },
    });

    const nextStage =
      input.updateCandidateStage || suggestStageFromOutcome(candidate.stage, input.outcome);
    const becameHired =
      (nextStage === 'HIRED' || nextStage === 'ONBOARDED') &&
      candidate.stage !== 'HIRED' &&
      candidate.stage !== 'ONBOARDED';
    const becameOffered =
      nextStage === 'OFFER_EXTENDED' && candidate.stage !== 'OFFER_EXTENDED';

    const updateData: Record<string, any> = {
      stage: nextStage,
    };
    if (input.rejectionReason !== undefined) {
      updateData.rejectionReason = input.rejectionReason?.trim() || null;
    }
    if (input.offeredCtcMonthly !== undefined && input.offeredCtcMonthly !== '') {
      updateData.offeredCtcMonthly = parseOptionalNumber(input.offeredCtcMonthly);
    }
    if (input.expectedJoiningDate !== undefined && input.expectedJoiningDate !== '') {
      updateData.expectedJoiningDate = input.expectedJoiningDate.trim() || null;
    }
    if (input.nextFollowUpDate !== undefined) {
      updateData.nextFollowUpDate = input.nextFollowUpDate.trim() || null;
    }
    if (becameOffered && !candidate.offerExtendedAt) {
      updateData.offerExtendedAt = now;
    }
    if (becameHired) {
      updateData.hiredAt = candidate.hiredAt || now;
      updateData.hiredDateIST = candidate.hiredDateIST || todayIST;
      updateData.hiredById = candidate.hiredById || user.employeeId;
      updateData.joiningStatus = candidate.joiningStatus || 'PENDING_JOINING';
      if (!candidate.offerExtendedAt) updateData.offerExtendedAt = now;
    }

    const updatedCandidate = await prisma.hrCandidate.update({
      where: { id: candidate.id },
      data: updateData,
      include: {
        interviews: {
          orderBy: [{ interviewDateIST: 'desc' }, { roundNumber: 'desc' }],
        },
      },
    });

    await logAction('HR_INTERVIEW_LOGGED', {
      candidateId: candidate.id,
      interviewId: newInterview.id,
      fullName: candidate.fullName,
      roundNumber: nextRoundNumber,
      roundType: newInterview.roundType,
      outcome: newInterview.outcome,
      stage: updatedCandidate.stage,
    });

    if (becameHired) {
      await notifyManagersAndCoo(
        `🎉 ${user.name || 'HR'} marked ${candidate.fullName} (${candidate.roleApplied}) as Hired after Round ${nextRoundNumber}!`,
        '/hr',
        user.employeeId
      );
    } else if (becameOffered) {
      await notifyManagersAndCoo(
        `📄 ${user.name || 'HR'} moved ${candidate.fullName} (${candidate.roleApplied}) to Offer Extended.`,
        '/hr',
        user.employeeId
      );
    }

    revalidatePath('/hr');
    revalidatePath('/');
    return {
      success: true,
      candidate: serializeHrCandidate(updatedCandidate),
      interview: serializeHrInterview(newInterview),
    };
  } catch (e: any) {
    console.error('logHrInterviewAction failed:', e);
    return { success: false, error: e?.message || 'Failed to log interview round.' };
  }
}

export type UpdateHrCandidateInput = {
  candidateId: string;
  fullName?: string;
  phone?: string;
  email?: string | null;
  city?: string | null;
  linkedinUrl?: string | null;
  resumeUrl?: string | null;
  roleApplied?: string;
  source?: string;
  referredByEmployeeId?: string | null;
  experienceYears?: number | string | null;
  currentCompany?: string | null;
  currentCtcMonthly?: number | string | null;
  expectedCtcMonthly?: number | string | null;
  offeredCtcMonthly?: number | string | null;
  noticePeriodDays?: number | string | null;
  stage?: string;
  rejectionReason?: string | null;
  expectedJoiningDate?: string | null;
  joiningStatus?: string | null;
  nextFollowUpDate?: string | null;
  tags?: string[];
  notes?: string;
};

export async function updateHrCandidateAction(input: UpdateHrCandidateInput) {
  const user = await requireManagerOrHR();

  try {
    const existing = await prisma.hrCandidate.findUnique({
      where: { id: input.candidateId },
    });
    if (!existing) {
      return { success: false, error: 'Candidate not found.' };
    }

    const now = new Date();
    const todayIST = toIstDateKey(now);
    const nextStage = input.stage || existing.stage;
    const becameHired =
      (nextStage === 'HIRED' || nextStage === 'ONBOARDED') &&
      existing.stage !== 'HIRED' &&
      existing.stage !== 'ONBOARDED';
    const becameOffered =
      nextStage === 'OFFER_EXTENDED' && existing.stage !== 'OFFER_EXTENDED';

    const data: Record<string, any> = {};
    if (input.fullName !== undefined) data.fullName = input.fullName.trim();
    if (input.phone !== undefined) data.phone = input.phone.trim();
    if (input.email !== undefined) data.email = input.email?.trim() || null;
    if (input.city !== undefined) data.city = input.city?.trim() || null;
    if (input.linkedinUrl !== undefined) data.linkedinUrl = input.linkedinUrl?.trim() || null;
    if (input.resumeUrl !== undefined) data.resumeUrl = input.resumeUrl?.trim() || null;
    if (input.roleApplied !== undefined) data.roleApplied = input.roleApplied.trim();
    if (input.source !== undefined) data.source = input.source.trim();
    if (input.referredByEmployeeId !== undefined) {
      data.referredByEmployeeId = input.referredByEmployeeId?.trim() || null;
    }
    if (input.experienceYears !== undefined) {
      data.experienceYears = parseOptionalNumber(input.experienceYears);
    }
    if (input.currentCompany !== undefined) {
      data.currentCompany = input.currentCompany?.trim() || null;
    }
    if (input.currentCtcMonthly !== undefined) {
      data.currentCtcMonthly = parseOptionalNumber(input.currentCtcMonthly);
    }
    if (input.expectedCtcMonthly !== undefined) {
      data.expectedCtcMonthly = parseOptionalNumber(input.expectedCtcMonthly);
    }
    if (input.offeredCtcMonthly !== undefined) {
      data.offeredCtcMonthly = parseOptionalNumber(input.offeredCtcMonthly);
    }
    if (input.noticePeriodDays !== undefined) {
      data.noticePeriodDays = parseOptionalNumber(input.noticePeriodDays);
    }
    if (input.stage !== undefined) data.stage = nextStage;
    if (input.rejectionReason !== undefined) {
      data.rejectionReason = input.rejectionReason?.trim() || null;
    }
    if (input.expectedJoiningDate !== undefined) {
      data.expectedJoiningDate = input.expectedJoiningDate?.trim() || null;
    }
    if (input.joiningStatus !== undefined) {
      data.joiningStatus = input.joiningStatus?.trim() || null;
    }
    if (input.nextFollowUpDate !== undefined) {
      data.nextFollowUpDate = input.nextFollowUpDate?.trim() || null;
    }
    if (input.tags !== undefined) {
      data.tags = input.tags.map((t) => t.trim()).filter(Boolean);
    }
    if (input.notes !== undefined) data.notes = input.notes.trim();

    if (becameOffered && !existing.offerExtendedAt) {
      data.offerExtendedAt = now;
    }
    if (becameHired) {
      data.hiredAt = existing.hiredAt || now;
      data.hiredDateIST = existing.hiredDateIST || todayIST;
      data.hiredById = existing.hiredById || user.employeeId;
      data.joiningStatus = input.joiningStatus?.trim() || existing.joiningStatus || 'PENDING_JOINING';
      if (!existing.offerExtendedAt) data.offerExtendedAt = now;
    }

    const updated = await prisma.hrCandidate.update({
      where: { id: existing.id },
      data,
      include: {
        interviews: {
          orderBy: [{ interviewDateIST: 'desc' }, { roundNumber: 'desc' }],
        },
      },
    });

    await logAction('HR_CANDIDATE_UPDATED', {
      candidateId: updated.id,
      fullName: updated.fullName,
      fromStage: existing.stage,
      toStage: updated.stage,
    });

    if (becameHired) {
      await notifyManagersAndCoo(
        `🎉 ${user.name || 'HR'} hired ${updated.fullName} for ${updated.roleApplied}!`,
        '/hr',
        user.employeeId
      );
    }

    revalidatePath('/hr');
    revalidatePath('/');
    return { success: true, candidate: serializeHrCandidate(updated) };
  } catch (e: any) {
    console.error('updateHrCandidateAction failed:', e);
    return { success: false, error: e?.message || 'Failed to update candidate.' };
  }
}

export async function updateHrInterviewAction(input: {
  interviewId: string;
  roundType?: string;
  mode?: string;
  interviewDateIST?: string;
  durationMinutes?: number | string;
  outcome?: string;
  communicationScore?: number | string | null;
  salesAptitudeScore?: number | string | null;
  experienceScore?: number | string | null;
  attitudeScore?: number | string | null;
  strengths?: string;
  concerns?: string;
  summaryNotes?: string;
}) {
  await requireManagerOrHR();

  try {
    const existing = await prisma.hrInterview.findUnique({
      where: { id: input.interviewId },
    });
    if (!existing) return { success: false, error: 'Interview record not found.' };

    const comm =
      input.communicationScore !== undefined
        ? parseOptionalScore(input.communicationScore)
        : existing.communicationScore;
    const sales =
      input.salesAptitudeScore !== undefined
        ? parseOptionalScore(input.salesAptitudeScore)
        : existing.salesAptitudeScore;
    const exp =
      input.experienceScore !== undefined
        ? parseOptionalScore(input.experienceScore)
        : existing.experienceScore;
    const att =
      input.attitudeScore !== undefined
        ? parseOptionalScore(input.attitudeScore)
        : existing.attitudeScore;

    const overallRating = computeOverallScore({
      communicationScore: comm,
      salesAptitudeScore: sales,
      experienceScore: exp,
      attitudeScore: att,
    });

    const nextOutcome = input.outcome || existing.outcome;

    const updated = await prisma.hrInterview.update({
      where: { id: existing.id },
      data: {
        roundType: input.roundType || existing.roundType,
        mode: input.mode || existing.mode,
        interviewDateIST: input.interviewDateIST || existing.interviewDateIST,
        durationMinutes:
          input.durationMinutes !== undefined
            ? Number(input.durationMinutes) || existing.durationMinutes
            : existing.durationMinutes,
        outcome: nextOutcome,
        conductedAt:
          nextOutcome !== 'PENDING' && nextOutcome !== 'RESCHEDULED'
            ? existing.conductedAt || new Date()
            : null,
        communicationScore: comm,
        salesAptitudeScore: sales,
        experienceScore: exp,
        attitudeScore: att,
        overallRating,
        strengths: input.strengths !== undefined ? input.strengths.trim() : existing.strengths,
        concerns: input.concerns !== undefined ? input.concerns.trim() : existing.concerns,
        summaryNotes:
          input.summaryNotes !== undefined ? input.summaryNotes.trim() : existing.summaryNotes,
      },
    });

    await logAction('HR_INTERVIEW_UPDATED', {
      interviewId: updated.id,
      candidateId: updated.candidateId,
      outcome: updated.outcome,
    });

    const candidate = await prisma.hrCandidate.findUnique({
      where: { id: updated.candidateId },
      include: {
        interviews: {
          orderBy: [{ interviewDateIST: 'desc' }, { roundNumber: 'desc' }],
        },
      },
    });

    revalidatePath('/hr');
    revalidatePath('/');
    return {
      success: true,
      candidate: candidate ? serializeHrCandidate(candidate) : null,
      interview: serializeHrInterview(updated),
    };
  } catch (e: any) {
    console.error('updateHrInterviewAction failed:', e);
    return { success: false, error: e?.message || 'Failed to update interview.' };
  }
}

export async function reviewHrCandidateAsManagerAction(input: {
  candidateId: string;
  managerReviewStatus: 'NONE' | 'APPROVED' | 'NEEDS_REVIEW' | 'FLAGGED';
  managerFeedback?: string;
}) {
  const user = await requireManagerOrCOO();

  try {
    const existing = await prisma.hrCandidate.findUnique({
      where: { id: input.candidateId },
    });
    if (!existing) return { success: false, error: 'Candidate not found.' };

    const updated = await prisma.hrCandidate.update({
      where: { id: existing.id },
      data: {
        managerReviewStatus: input.managerReviewStatus,
        managerFeedback: input.managerFeedback?.trim() || null,
        managerReviewedById: user.employeeId,
        managerReviewedAt: new Date(),
      },
      include: {
        interviews: {
          orderBy: [{ interviewDateIST: 'desc' }, { roundNumber: 'desc' }],
        },
      },
    });

    await logAction('HR_MANAGER_REVIEWED', {
      candidateId: updated.id,
      fullName: updated.fullName,
      managerReviewStatus: updated.managerReviewStatus,
      managerFeedback: updated.managerFeedback,
    });

    if (existing.ownerHrId && existing.ownerHrId !== user.employeeId) {
      await createNotification(
        existing.ownerHrId,
        `👔 ${user.name || user.role} marked ${updated.fullName} as ${input.managerReviewStatus}${
          updated.managerFeedback ? `: "${updated.managerFeedback.slice(0, 80)}"` : ''
        }`,
        '/hr'
      );
    }

    revalidatePath('/hr');
    revalidatePath('/');
    return { success: true, candidate: serializeHrCandidate(updated) };
  } catch (e: any) {
    console.error('reviewHrCandidateAsManagerAction failed:', e);
    return { success: false, error: e?.message || 'Failed to submit manager review.' };
  }
}

export async function commentHrInterviewAsManagerAction(input: {
  interviewId: string;
  managerComment: string;
}) {
  const user = await requireManagerOrCOO();

  try {
    const existing = await prisma.hrInterview.findUnique({
      where: { id: input.interviewId },
      include: { candidate: true },
    });
    if (!existing) return { success: false, error: 'Interview not found.' };

    await prisma.hrInterview.update({
      where: { id: existing.id },
      data: {
        managerComment: input.managerComment.trim() || null,
        managerCommentedById: user.employeeId,
        managerCommentedAt: new Date(),
      },
    });

    await logAction('HR_INTERVIEW_MANAGER_COMMENT', {
      interviewId: existing.id,
      candidateId: existing.candidateId,
      fullName: existing.candidate.fullName,
    });

    if (existing.interviewerId && existing.interviewerId !== user.employeeId) {
      await createNotification(
        existing.interviewerId,
        `💬 ${user.name || user.role} commented on your interview with ${existing.candidate.fullName}`,
        '/hr'
      );
    }

    const refreshed = await prisma.hrCandidate.findUnique({
      where: { id: existing.candidateId },
      include: {
        interviews: {
          orderBy: [{ interviewDateIST: 'desc' }, { roundNumber: 'desc' }],
        },
      },
    });

    revalidatePath('/hr');
    return { success: true, candidate: refreshed ? serializeHrCandidate(refreshed) : null };
  } catch (e: any) {
    console.error('commentHrInterviewAsManagerAction failed:', e);
    return { success: false, error: e?.message || 'Failed to add comment.' };
  }
}

export async function onboardCandidateToEmployeeAction(input: {
  candidateId: string;
  email: string;
  role: string;
  baseSalary?: number | string;
  probationSalary?: number | string;
  commissionRate?: number | string;
  target?: number | string;
  probationDuration?: number | string;
  managerId?: string | null;
}) {
  const user = await requireManagerOrHR();

  const requestedRole = String(input.role || '').trim();
  const email = String(input.email || '').trim().toLowerCase();

  if (!email || !requestedRole) {
    return { success: false, error: 'Work email and CRM role are required to onboard.' };
  }

  if (user.role === 'HR' && (requestedRole === 'Manager' || requestedRole === 'HR' || requestedRole === 'COO')) {
    return { success: false, error: 'HR is not authorized to onboard Manager, COO, or HR roles.' };
  }
  if (requestedRole === 'Manager' && user.email !== 'metachasm@gmail.com') {
    return { success: false, error: 'Only the Head Manager can onboard other Managers.' };
  }

  try {
    const candidate = await prisma.hrCandidate.findUnique({
      where: { id: input.candidateId },
    });
    if (!candidate) return { success: false, error: 'Candidate not found.' };
    if (candidate.onboardedEmployeeId) {
      return { success: false, error: 'This candidate is already onboarded in the Team Directory.' };
    }

    const defaults = getRoleCompensationDefaults(requestedRole);
    const todayIST = toIstDateKey(new Date());
    const now = new Date();

    const emp = await prisma.employee.create({
      data: {
        name: candidate.fullName.trim(),
        role: requestedRole,
        email,
        startDate: todayIST,
        baseSalary: Number(input.baseSalary) || defaults.baseSalary,
        probationSalary: Number(input.probationSalary) || defaults.probationSalary,
        commissionRate: Number(input.commissionRate) || defaults.commissionRate,
        target: Number(input.target) || defaults.target,
        probationDuration: Number(input.probationDuration) || defaults.probationDuration,
        managerId: input.managerId?.trim() || null,
        isProbation: false,
        failedMonths: 0,
        penalty: 0,
        customFields: {
          phone: candidate.phone,
          hrCandidateId: candidate.id,
          hiredSource: candidate.source,
        },
      },
    });

    const updatedCandidate = await prisma.hrCandidate.update({
      where: { id: candidate.id },
      data: {
        email,
        roleApplied: requestedRole,
        stage: 'ONBOARDED',
        joiningStatus: 'JOINED',
        onboardedEmployeeId: emp.id,
        hiredAt: candidate.hiredAt || now,
        hiredDateIST: candidate.hiredDateIST || todayIST,
        hiredById: candidate.hiredById || user.employeeId,
        offerExtendedAt: candidate.offerExtendedAt || now,
      },
      include: {
        interviews: {
          orderBy: [{ interviewDateIST: 'desc' }, { roundNumber: 'desc' }],
        },
      },
    });

    // Write CREATE_EMPLOYEE log so HiringMetricsSection (30/mo tracker) counts this hire seamlessly!
    await logAction('CREATE_EMPLOYEE', {
      employeeId: emp.id,
      name: emp.name,
      role: emp.role,
      hiredByName: user.name || user.email || 'HR',
      hiredByRole: user.role || 'HR',
      hrCandidateId: candidate.id,
      source: candidate.source,
    });

    await logAction('HR_CANDIDATE_ONBOARDED', {
      candidateId: candidate.id,
      employeeId: emp.id,
      name: emp.name,
      role: emp.role,
    });

    await notifyManagersAndCoo(
      `✅ ${user.name || 'HR'} onboarded ${emp.name} (${emp.role}) from the HR Interview Hub into Team Directory!`,
      '/team',
      user.employeeId
    );

    revalidatePath('/hr');
    revalidatePath('/team');
    revalidatePath('/');
    return {
      success: true,
      employeeId: emp.id,
      candidate: serializeHrCandidate(updatedCandidate),
    };
  } catch (e: any) {
    console.error('onboardCandidateToEmployeeAction failed:', e);
    if (e?.code === 'P2002' || String(e?.message || '').includes('Unique constraint')) {
      return {
        success: false,
        error: 'An employee with this email already exists in the Team Directory.',
      };
    }
    return { success: false, error: e?.message || 'Failed to onboard candidate.' };
  }
}

export async function deleteHrCandidateAction(candidateId: string) {
  const user = await requireManagerOrHR();

  try {
    const existing = await prisma.hrCandidate.findUnique({ where: { id: candidateId } });
    if (!existing) return { success: false, error: 'Candidate not found.' };
    if (existing.onboardedEmployeeId && user.role === 'HR') {
      return {
        success: false,
        error: 'Onboarded candidates can only be archived/deleted by a Manager or COO.',
      };
    }

    await prisma.hrCandidate.delete({ where: { id: candidateId } });
    await logAction('HR_CANDIDATE_DELETED', {
      candidateId,
      fullName: existing.fullName,
      roleApplied: existing.roleApplied,
    });

    revalidatePath('/hr');
    revalidatePath('/');
    return { success: true };
  } catch (e: any) {
    console.error('deleteHrCandidateAction failed:', e);
    return { success: false, error: e?.message || 'Failed to delete candidate.' };
  }
}

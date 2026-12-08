import { prisma } from '@/lib/prisma';
import { HrCandidateRecord, HrInterviewRecord } from '@/types';
import type { HrCandidate, HrInterview } from '@prisma/client';

export function serializeHrInterview(row: HrInterview): HrInterviewRecord {
  return {
    id: row.id,
    candidateId: row.candidateId,
    interviewerId: row.interviewerId,
    roundNumber: row.roundNumber,
    roundType: row.roundType,
    mode: row.mode,
    interviewDateIST: row.interviewDateIST,
    scheduledAt: row.scheduledAt instanceof Date ? row.scheduledAt.toISOString() : String(row.scheduledAt),
    conductedAt: row.conductedAt
      ? row.conductedAt instanceof Date
        ? row.conductedAt.toISOString()
        : String(row.conductedAt)
      : null,
    durationMinutes: row.durationMinutes,
    outcome: row.outcome,
    communicationScore: row.communicationScore ?? null,
    salesAptitudeScore: row.salesAptitudeScore ?? null,
    experienceScore: row.experienceScore ?? null,
    attitudeScore: row.attitudeScore ?? null,
    overallRating: row.overallRating ?? null,
    strengths: row.strengths || '',
    concerns: row.concerns || '',
    summaryNotes: row.summaryNotes || '',
    recordingOrDocUrl: row.recordingOrDocUrl ?? null,
    managerComment: row.managerComment ?? null,
    managerCommentedById: row.managerCommentedById ?? null,
    managerCommentedAt: row.managerCommentedAt
      ? row.managerCommentedAt instanceof Date
        ? row.managerCommentedAt.toISOString()
        : String(row.managerCommentedAt)
      : null,
    createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : String(row.createdAt),
    updatedAt: row.updatedAt instanceof Date ? row.updatedAt.toISOString() : String(row.updatedAt),
  };
}

export function serializeHrCandidate(
  row: HrCandidate & { interviews?: HrInterview[] }
): HrCandidateRecord {
  return {
    id: row.id,
    fullName: row.fullName,
    email: row.email ?? null,
    phone: row.phone,
    city: row.city ?? null,
    linkedinUrl: row.linkedinUrl ?? null,
    resumeUrl: row.resumeUrl ?? null,
    roleApplied: row.roleApplied,
    source: row.source || 'Direct',
    referredByEmployeeId: row.referredByEmployeeId ?? null,
    experienceYears: row.experienceYears ?? null,
    currentCompany: row.currentCompany ?? null,
    currentCtcMonthly: row.currentCtcMonthly ?? null,
    expectedCtcMonthly: row.expectedCtcMonthly ?? null,
    offeredCtcMonthly: row.offeredCtcMonthly ?? null,
    noticePeriodDays: row.noticePeriodDays ?? null,
    stage: row.stage || 'INTERVIEWED',
    rejectionReason: row.rejectionReason ?? null,
    offerExtendedAt: row.offerExtendedAt
      ? row.offerExtendedAt instanceof Date
        ? row.offerExtendedAt.toISOString()
        : String(row.offerExtendedAt)
      : null,
    expectedJoiningDate: row.expectedJoiningDate ?? null,
    hiredAt: row.hiredAt
      ? row.hiredAt instanceof Date
        ? row.hiredAt.toISOString()
        : String(row.hiredAt)
      : null,
    hiredDateIST: row.hiredDateIST ?? null,
    joiningStatus: row.joiningStatus ?? null,
    onboardedEmployeeId: row.onboardedEmployeeId ?? null,
    ownerHrId: row.ownerHrId,
    hiredById: row.hiredById ?? null,
    nextFollowUpDate: row.nextFollowUpDate ?? null,
    tags: Array.isArray(row.tags) ? row.tags : [],
    notes: row.notes || '',
    managerReviewStatus: row.managerReviewStatus || 'NONE',
    managerFeedback: row.managerFeedback ?? null,
    managerReviewedById: row.managerReviewedById ?? null,
    managerReviewedAt: row.managerReviewedAt
      ? row.managerReviewedAt instanceof Date
        ? row.managerReviewedAt.toISOString()
        : String(row.managerReviewedAt)
      : null,
    createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : String(row.createdAt),
    updatedAt: row.updatedAt instanceof Date ? row.updatedAt.toISOString() : String(row.updatedAt),
    interviews: Array.isArray(row.interviews)
      ? row.interviews
          .map(serializeHrInterview)
          .sort(
            (a: HrInterviewRecord, b: HrInterviewRecord) =>
              b.interviewDateIST.localeCompare(a.interviewDateIST) || b.roundNumber - a.roundNumber
          )
      : [],
  };
}

export async function getHrCandidatesWithInterviews(): Promise<HrCandidateRecord[]> {
  try {
    const rows = await prisma.hrCandidate.findMany({
      include: {
        interviews: {
          orderBy: [{ interviewDateIST: 'desc' }, { roundNumber: 'desc' }],
        },
      },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map(serializeHrCandidate);
  } catch (err) {
    console.error('Failed to load HR candidates:', err);
    return [];
  }
}

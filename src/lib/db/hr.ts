import { prisma } from '@/lib/prisma';
import {
  HrCandidateRecord,
  HrChannelSpendRecord,
  HrDailyReportRecord,
  HrInterviewRecord,
} from '@/types';
import type {
  HrCandidate,
  HrChannelSpend,
  HrDailyReport,
  HrInterview,
} from '@prisma/client';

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
    panNumber: row.panNumber ?? null,
    aadhaarNumber: row.aadhaarNumber ?? null,
    bankAccountSummary: row.bankAccountSummary ?? null,
    signedAgreementUrl: row.signedAgreementUrl ?? null,
    kycPanVerified: Boolean(row.kycPanVerified),
    kycAadhaarVerified: Boolean(row.kycAadhaarVerified),
    kycBankVerified: Boolean(row.kycBankVerified),
    kycAgreementSigned: Boolean(row.kycAgreementSigned),
    kycInductionDone: Boolean(row.kycInductionDone),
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

export function serializeHrDailyReport(row: HrDailyReport): HrDailyReportRecord {
  return {
    id: row.id,
    hrEmployeeId: row.hrEmployeeId,
    reportDate: row.reportDate,
    deadlineAt: row.deadlineAt instanceof Date ? row.deadlineAt.toISOString() : String(row.deadlineAt),
    submittedAt:
      row.submittedAt instanceof Date ? row.submittedAt.toISOString() : String(row.submittedAt),
    isOnTime: Boolean(row.isOnTime),
    interviewsTarget: row.interviewsTarget,
    interviewsConductedCount: row.interviewsConductedCount,
    shortfallCount: row.shortfallCount,
    noShowsCount: row.noShowsCount,
    callsScreenedCount: row.callsScreenedCount,
    offersExtendedCount: row.offersExtendedCount,
    hiresClosedCount: row.hiresClosedCount,
    tomorrowJoinersConfirmed: row.tomorrowJoinersConfirmed,
    topPipelineWins: row.topPipelineWins || '',
    sourcingBlockers: row.sourcingBlockers || '',
    supportNeededFromManagement: row.supportNeededFromManagement || '',
    managerReviewed: Boolean(row.managerReviewed),
    managerReviewedById: row.managerReviewedById ?? null,
    managerReviewedAt: row.managerReviewedAt
      ? row.managerReviewedAt instanceof Date
        ? row.managerReviewedAt.toISOString()
        : String(row.managerReviewedAt)
      : null,
    managerRating: row.managerRating ?? null,
    managerFeedback: row.managerFeedback ?? null,
  };
}

export function serializeHrChannelSpend(row: HrChannelSpend): HrChannelSpendRecord {
  return {
    id: row.id,
    month: row.month,
    source: row.source,
    amountInr: row.amountInr,
    notes: row.notes || '',
    loggedById: row.loggedById,
    createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : String(row.createdAt),
    updatedAt: row.updatedAt instanceof Date ? row.updatedAt.toISOString() : String(row.updatedAt),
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

export async function getHrDailyReports(): Promise<HrDailyReportRecord[]> {
  try {
    const rows = await prisma.hrDailyReport.findMany({
      orderBy: [{ reportDate: 'desc' }, { submittedAt: 'desc' }],
      take: 180,
    });
    return rows.map(serializeHrDailyReport);
  } catch (err) {
    console.error('Failed to load HR daily reports:', err);
    return [];
  }
}

export async function getHrChannelSpends(): Promise<HrChannelSpendRecord[]> {
  try {
    const rows = await prisma.hrChannelSpend.findMany({
      orderBy: [{ month: 'desc' }, { amountInr: 'desc' }],
      take: 240,
    });
    return rows.map(serializeHrChannelSpend);
  } catch (err) {
    console.error('Failed to load HR channel spends:', err);
    return [];
  }
}

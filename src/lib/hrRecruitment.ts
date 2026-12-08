import {
  Employee,
  HrCandidateRecord,
  HrCandidateStage,
  HrChannelSpendRecord,
  HrInterviewMode,
  HrInterviewOutcome,
  HrInterviewRecord,
  HrInterviewRoundType,
  HrJoiningStatus,
  HrManagerReviewStatus,
  Lead,
} from '@/types';
import { HR_HIRING_TARGETS, getIsoWeekStartKey, toIstDateKey } from './hiringMetrics';

export const HR_DAILY_INTERVIEW_BENCHMARK = 8;
export const HR_MONTHLY_HIRE_AIM = HR_HIRING_TARGETS.MONTHLY_AIM; // 30 hires/month
export const HR_EOD_DEADLINE_HOUR_IST = 21; // 9:00 PM IST
export const HR_APPROVAL_REQUIRED_ROLES = ['Closer', 'Team Lead'] as const;

export const HR_CANDIDATE_STAGES: {
  value: HrCandidateStage;
  label: string;
  shortLabel: string;
  colorClass: string;
  dotClass: string;
}[] = [
  {
    value: 'SOURCED',
    label: 'Sourced',
    shortLabel: 'Sourced',
    colorClass: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
    dotClass: 'bg-slate-400',
  },
  {
    value: 'SCREENING',
    label: 'Screening',
    shortLabel: 'Screening',
    colorClass: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-800',
    dotClass: 'bg-sky-500',
  },
  {
    value: 'INTERVIEW_SCHEDULED',
    label: 'Interview Scheduled',
    shortLabel: 'Scheduled',
    colorClass: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800',
    dotClass: 'bg-blue-500',
  },
  {
    value: 'INTERVIEWED',
    label: 'Interviewed',
    shortLabel: 'Interviewed',
    colorClass: 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-800',
    dotClass: 'bg-indigo-500',
  },
  {
    value: 'SHORTLISTED',
    label: 'Shortlisted',
    shortLabel: 'Shortlisted',
    colorClass: 'bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/40 dark:text-violet-300 dark:border-violet-800',
    dotClass: 'bg-violet-500',
  },
  {
    value: 'OFFER_EXTENDED',
    label: 'Offer Extended',
    shortLabel: 'Offered',
    colorClass: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800',
    dotClass: 'bg-amber-500',
  },
  {
    value: 'HIRED',
    label: 'Hired (Joining)',
    shortLabel: 'Hired',
    colorClass: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800',
    dotClass: 'bg-emerald-500',
  },
  {
    value: 'ONBOARDED',
    label: 'Onboarded to CRM',
    shortLabel: 'Onboarded',
    colorClass: 'bg-teal-50 text-teal-800 border-teal-200 dark:bg-teal-950/40 dark:text-teal-300 dark:border-teal-800',
    dotClass: 'bg-teal-500',
  },
  {
    value: 'ON_HOLD',
    label: 'On Hold',
    shortLabel: 'On Hold',
    colorClass: 'bg-yellow-50 text-yellow-800 border-yellow-200 dark:bg-yellow-950/40 dark:text-yellow-300 dark:border-yellow-800',
    dotClass: 'bg-yellow-500',
  },
  {
    value: 'NO_SHOW',
    label: 'No-Show',
    shortLabel: 'No-Show',
    colorClass: 'bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-950/40 dark:text-orange-300 dark:border-orange-800',
    dotClass: 'bg-orange-500',
  },
  {
    value: 'REJECTED',
    label: 'Rejected',
    shortLabel: 'Rejected',
    colorClass: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800',
    dotClass: 'bg-rose-500',
  },
  {
    value: 'OFFER_DECLINED',
    label: 'Offer Declined',
    shortLabel: 'Declined',
    colorClass: 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-800',
    dotClass: 'bg-red-500',
  },
];

export const HR_RECRUITMENT_ROLES = [
  'Sales Executive',
  'Part-Time Sales Executive',
  'Closer',
  'Team Lead',
  'HR',
  'Other',
] as const;

export const HR_SOURCES = [
  'Naukri',
  'Indeed',
  'Apna',
  'LinkedIn',
  'Internshala',
  'WorkIndia',
  'Referral',
  'Walk-In',
  'Instagram / Social',
  'Agency',
  'Direct',
  'Other',
] as const;

export const HR_INTERVIEW_ROUNDS: { value: HrInterviewRoundType; label: string }[] = [
  { value: 'HR_SCREENING', label: 'HR Screening' },
  { value: 'SALES_ROLEPLAY', label: 'Sales Pitch / Roleplay' },
  { value: 'MANAGER_ROUND', label: 'Manager Round' },
  { value: 'COO_ROUND', label: 'COO Final Round' },
  { value: 'FINAL_OFFER', label: 'Offer & Joining Discussion' },
];

export const HR_INTERVIEW_MODES: { value: HrInterviewMode; label: string }[] = [
  { value: 'PHONE', label: 'Phone Call' },
  { value: 'VIDEO_MEET', label: 'Google Meet / Video' },
  { value: 'IN_PERSON', label: 'In-Person / Walk-In' },
  { value: 'WHATSAPP_VIDEO', label: 'WhatsApp Video' },
];

export const HR_INTERVIEW_OUTCOMES: {
  value: HrInterviewOutcome;
  label: string;
  colorClass: string;
}[] = [
  {
    value: 'PENDING',
    label: 'Scheduled / Pending',
    colorClass: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800',
  },
  {
    value: 'STRONG_HIRE',
    label: 'Strong Hire',
    colorClass: 'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-700',
  },
  {
    value: 'HIRE',
    label: 'Hire',
    colorClass: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800',
  },
  {
    value: 'NEXT_ROUND',
    label: 'Move to Next Round',
    colorClass: 'bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/40 dark:text-violet-300 dark:border-violet-800',
  },
  {
    value: 'HOLD',
    label: 'On Hold',
    colorClass: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800',
  },
  {
    value: 'REJECT',
    label: 'Reject',
    colorClass: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800',
  },
  {
    value: 'NO_SHOW',
    label: 'No-Show',
    colorClass: 'bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-950/40 dark:text-orange-300 dark:border-orange-800',
  },
  {
    value: 'RESCHEDULED',
    label: 'Rescheduled',
    colorClass: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  },
];

export const HR_REJECTION_REASONS: { value: string; label: string }[] = [
  { value: 'COMMUNICATION', label: 'Communication / Fluency Gap' },
  { value: 'NO_SALES_APTITUDE', label: 'Weak Sales Pitch / Objection Handling' },
  { value: 'SALARY_MISMATCH', label: 'Salary / Compensation Mismatch' },
  { value: 'LOCATION_ISSUE', label: 'Location / Field Travel Issue' },
  { value: 'NO_SHOW', label: 'Candidate No-Show / Unreachable' },
  { value: 'ATTITUDE_FIT', label: 'Attitude / Coachability Concern' },
  { value: 'EXPERIENCE_GAP', label: 'Experience / Domain Mismatch' },
  { value: 'BACKED_OUT', label: 'Backed Out / Joined Elsewhere' },
  { value: 'OTHER', label: 'Other' },
];

export const HR_JOINING_STATUSES: { value: HrJoiningStatus; label: string }[] = [
  { value: 'PENDING_JOINING', label: 'Pending Joining' },
  { value: 'JOINED', label: 'Joined' },
  { value: 'DEFERRED', label: 'Joining Deferred' },
  { value: 'NO_SHOW_JOINING', label: 'No-Show on Joining Day' },
];

export const HR_MANAGER_REVIEW_STATUSES: {
  value: HrManagerReviewStatus;
  label: string;
  colorClass: string;
}[] = [
  {
    value: 'NONE',
    label: 'Unreviewed',
    colorClass: 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700',
  },
  {
    value: 'APPROVED',
    label: 'Manager Approved',
    colorClass: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800',
  },
  {
    value: 'NEEDS_REVIEW',
    label: 'Needs Manager Review',
    colorClass: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800',
  },
  {
    value: 'FLAGGED',
    label: 'Flagged by Manager',
    colorClass: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800',
  },
];

export function getRoleCompensationDefaults(role: string): {
  baseSalary: number;
  probationSalary: number;
  commissionRate: number;
  target: number;
  probationDuration: number;
} {
  if (role === 'Part-Time Sales Executive') {
    return {
      baseSalary: 18000,
      probationSalary: 6000,
      commissionRate: 3600,
      target: 5,
      probationDuration: 1,
    };
  }
  if (role === 'Closer') {
    return {
      baseSalary: 60000,
      probationSalary: 30000,
      commissionRate: 10,
      target: 10,
      probationDuration: 2,
    };
  }
  return {
    baseSalary: 45000,
    probationSalary: 15000,
    commissionRate: 5000,
    target: 5,
    probationDuration: 1,
  };
}

export function computeOverallScore(scores: {
  communicationScore?: number | null;
  salesAptitudeScore?: number | null;
  experienceScore?: number | null;
  attitudeScore?: number | null;
}): number | null {
  const vals = [
    scores.communicationScore,
    scores.salesAptitudeScore,
    scores.experienceScore,
    scores.attitudeScore,
  ].filter((v): v is number => typeof v === 'number' && !Number.isNaN(v) && v >= 1 && v <= 5);
  if (vals.length === 0) return null;
  const avg = vals.reduce((sum, v) => sum + v, 0) / vals.length;
  return Math.round(avg * 10) / 10;
}

export function normalizePhoneDigits(phone?: string | null): string {
  const digits = String(phone || '').replace(/\D/g, '');
  if (digits.length > 10 && digits.startsWith('91')) {
    return digits.slice(-10);
  }
  return digits;
}

export function findDuplicateCandidates(
  candidates: HrCandidateRecord[],
  phone: string,
  email?: string | null,
  excludeCandidateId?: string
): HrCandidateRecord[] {
  const targetDigits = normalizePhoneDigits(phone);
  const targetEmail = String(email || '').trim().toLowerCase();

  return candidates.filter((c) => {
    if (excludeCandidateId && c.id === excludeCandidateId) return false;
    const cDigits = normalizePhoneDigits(c.phone);
    if (targetDigits.length >= 8 && cDigits === targetDigits) return true;
    const cEmail = String(c.email || '').trim().toLowerCase();
    if (targetEmail && cEmail && cEmail === targetEmail) return true;
    return false;
  });
}

export function getCandidateLatestRating(candidate: HrCandidateRecord): number | null {
  const rated = (candidate.interviews || [])
    .filter((i) => typeof i.overallRating === 'number' && i.overallRating > 0)
    .sort((a, b) => b.interviewDateIST.localeCompare(a.interviewDateIST) || b.roundNumber - a.roundNumber);
  return rated.length > 0 ? (rated[0].overallRating ?? null) : null;
}

export function suggestStageFromOutcome(
  currentStage: string,
  outcome: HrInterviewOutcome | string
): HrCandidateStage {
  switch (outcome) {
    case 'STRONG_HIRE':
    case 'HIRE':
      return currentStage === 'HIRED' || currentStage === 'ONBOARDED'
        ? (currentStage as HrCandidateStage)
        : 'SHORTLISTED';
    case 'NEXT_ROUND':
      return 'SHORTLISTED';
    case 'HOLD':
      return 'ON_HOLD';
    case 'REJECT':
      return 'REJECTED';
    case 'NO_SHOW':
      return 'NO_SHOW';
    case 'PENDING':
    case 'RESCHEDULED':
      return 'INTERVIEW_SCHEDULED';
    default:
      return 'INTERVIEWED';
  }
}

export function isInterviewConducted(interview: HrInterviewRecord): boolean {
  return interview.outcome !== 'PENDING' && interview.outcome !== 'RESCHEDULED';
}

export function isCandidateHired(candidate: HrCandidateRecord): boolean {
  return candidate.stage === 'HIRED' || candidate.stage === 'ONBOARDED';
}

// ---------- FEATURE 3: ROLE-BASED MANAGER APPROVAL GATE ----------

export function requiresManagerApprovalToOnboard(role: string): boolean {
  return (HR_APPROVAL_REQUIRED_ROLES as readonly string[]).includes(role);
}

export function canHrOnboardCandidate(
  candidate: Pick<HrCandidateRecord, 'roleApplied' | 'managerReviewStatus' | 'onboardedEmployeeId'>,
  actorRole: string,
  targetRole?: string
): { allowed: boolean; needsManagerApproval: boolean; reason?: string } {
  if (candidate.onboardedEmployeeId) {
    return {
      allowed: false,
      needsManagerApproval: false,
      reason: 'Candidate is already onboarded in Team Directory.',
    };
  }
  const effectiveRole = targetRole || candidate.roleApplied;
  const isLeadership = actorRole === 'Manager' || actorRole === 'COO';
  if (isLeadership) {
    return { allowed: true, needsManagerApproval: false };
  }
  if (requiresManagerApprovalToOnboard(effectiveRole)) {
    if (candidate.managerReviewStatus !== 'APPROVED') {
      return {
        allowed: false,
        needsManagerApproval: true,
        reason: `${effectiveRole} onboarding requires Manager or COO approval first.`,
      };
    }
  }
  return { allowed: true, needsManagerApproval: false };
}

// ---------- FEATURE 4: PRE-JOINING KYC CHECKLIST ----------

export function computeCandidateKycProgress(candidate: HrCandidateRecord): {
  completed: number;
  total: number;
  percent: number;
  missing: string[];
} {
  const checks: { ok: boolean; label: string }[] = [
    { ok: Boolean(candidate.kycPanVerified), label: 'PAN Verified' },
    { ok: Boolean(candidate.kycAadhaarVerified), label: 'Aadhaar Verified' },
    { ok: Boolean(candidate.kycBankVerified), label: 'Bank Details' },
    { ok: Boolean(candidate.kycAgreementSigned), label: 'Signed Agreement' },
    { ok: Boolean(candidate.kycInductionDone), label: 'Induction Done' },
  ];
  const completed = checks.filter((c) => c.ok).length;
  const total = checks.length;
  return {
    completed,
    total,
    percent: Math.round((completed / total) * 100),
    missing: checks.filter((c) => !c.ok).map((c) => c.label),
  };
}

// ---------- FEATURE 1: HR DAILY EOD SNAPSHOT & DEADLINE ----------

export function getHrEodDeadlineUtc(dateKeyIST: string): Date {
  // 21:00:00 IST == 15:30:00 UTC of the same calendar date
  const [y, m, d] = dateKeyIST.split('-').map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1, 15, 30, 0));
}

export type HrDailyEodSnapshot = {
  reportDate: string;
  tomorrowIST: string;
  interviewsTarget: number;
  interviewsConductedCount: number;
  shortfallCount: number;
  noShowsCount: number;
  offersExtendedCount: number;
  hiresClosedCount: number;
  expectedJoinersTomorrow: number;
};

export function computeHrDailyEodSnapshot(params: {
  candidates: HrCandidateRecord[];
  hrEmployeeId?: string;
  dateKeyIST: string;
  dailyTarget?: number;
}): HrDailyEodSnapshot {
  const { candidates, hrEmployeeId, dateKeyIST } = params;
  const target = params.dailyTarget ?? HR_DAILY_INTERVIEW_BENCHMARK;
  const tomorrowIST = shiftIstDateKey(dateKeyIST, 1);

  let interviewsConductedCount = 0;
  let noShowsCount = 0;
  let offersExtendedCount = 0;
  let hiresClosedCount = 0;
  let expectedJoinersTomorrow = 0;

  for (const c of candidates) {
    const ownedOrAll = !hrEmployeeId || c.ownerHrId === hrEmployeeId || c.hiredById === hrEmployeeId;
    for (const iv of c.interviews || []) {
      if (iv.interviewDateIST !== dateKeyIST) continue;
      if (hrEmployeeId && iv.interviewerId !== hrEmployeeId) continue;
      if (isInterviewConducted(iv)) {
        if (iv.outcome === 'NO_SHOW') {
          noShowsCount += 1;
        } else {
          interviewsConductedCount += 1;
        }
      }
    }
    if (ownedOrAll) {
      if (c.offerExtendedAt && toIstDateKey(c.offerExtendedAt) === dateKeyIST) {
        offersExtendedCount += 1;
      }
      if (isCandidateHired(c) && (c.hiredDateIST === dateKeyIST || (c.hiredAt && toIstDateKey(c.hiredAt) === dateKeyIST))) {
        hiresClosedCount += 1;
      }
      if (
        (c.stage === 'HIRED' || c.stage === 'OFFER_EXTENDED') &&
        !c.onboardedEmployeeId &&
        c.expectedJoiningDate === tomorrowIST
      ) {
        expectedJoinersTomorrow += 1;
      }
    }
  }

  return {
    reportDate: dateKeyIST,
    tomorrowIST,
    interviewsTarget: target,
    interviewsConductedCount,
    shortfallCount: Math.max(0, target - interviewsConductedCount),
    noShowsCount,
    offersExtendedCount,
    hiresClosedCount,
    expectedJoinersTomorrow,
  };
}

const DAY_MS = 24 * 60 * 60 * 1000;
const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function shiftIstDateKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1) + deltaDays * DAY_MS);
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(
    dt.getUTCDate()
  ).padStart(2, '0')}`;
}

function formatShortDay(dateKey: string): string {
  const [, m, d] = dateKey.split('-').map(Number);
  return `${d} ${SHORT_MONTHS[(m || 1) - 1] || ''}`;
}

function getPreviousMonthPrefix(todayIST: string): string {
  const [y, m] = todayIST.split('-').map(Number);
  const prevMonth = m === 1 ? 12 : m - 1;
  const prevYear = m === 1 ? y - 1 : y;
  return `${prevYear}-${String(prevMonth).padStart(2, '0')}`;
}

export type HrDatePreset =
  | 'all'
  | 'today'
  | 'yesterday'
  | 'last_7d'
  | 'last_30d'
  | 'this_month'
  | 'last_month'
  | 'custom';

function matchesIstDatePreset(
  dateKey: string,
  preset: HrDatePreset,
  dateFrom: string,
  dateTo: string,
  todayIST: string
): boolean {
  if (preset === 'all') return true;
  if (!dateKey) return false;
  if (preset === 'today') return dateKey === todayIST;
  if (preset === 'yesterday') return dateKey === shiftIstDateKey(todayIST, -1);
  if (preset === 'last_7d') return dateKey >= shiftIstDateKey(todayIST, -6) && dateKey <= todayIST;
  if (preset === 'last_30d') return dateKey >= shiftIstDateKey(todayIST, -29) && dateKey <= todayIST;
  if (preset === 'this_month') return dateKey.startsWith(todayIST.slice(0, 7));
  if (preset === 'last_month') return dateKey.startsWith(getPreviousMonthPrefix(todayIST));
  if (preset === 'custom') {
    if (dateFrom && dateKey < dateFrom) return false;
    if (dateTo && dateKey > dateTo) return false;
    return true;
  }
  return true;
}

export type HrRecruiterPerformance = {
  employeeId: string;
  name: string;
  role: string;
  interviewsToday: number;
  interviewsWeek: number;
  interviewsMonth: number;
  interviewsTotal: number;
  noShowsTotal: number;
  noShowRatePct: number;
  avgScoreGiven: number | null;
  offersTotal: number;
  hiresMonth: number;
  hiresTotal: number;
  onboardedCount: number;
  activeRetainedHires: number;
  hiresGeneratedLeads: number;
  hiresConversions: number;
};

export type HrSourceBreakdown = {
  source: string;
  candidates: number;
  interviews: number;
  hires: number;
  noShows: number;
  retainedHires: number;
  productiveHires: number;
  hireRatePct: number;
  noShowRatePct: number;
  totalSpendInr: number;
  costPerHire: number | null;
  costPerRetainedHire: number | null;
};

export type HrProbationCohort = {
  eligible: number;
  retained: number;
  survivalPct: number | null;
};

export type HrProbationSurvivalAnalytics = {
  onboardedTotal: number;
  activeRetainedTotal: number;
  overallRetentionPct: number;
  productiveHiresCount: number;
  productiveHirePct: number;
  day30: HrProbationCohort;
  day60: HrProbationCohort;
  day90: HrProbationCohort;
};

export type HrCostPerHireAnalytics = {
  totalSpendInr: number;
  thisMonthSpendInr: number;
  overallCostPerHire: number | null;
  costPerRetainedHire: number | null;
  costPerProductiveHire: number | null;
  costPerInterview: number | null;
};

export type HrRoleBreakdown = {
  role: string;
  candidates: number;
  interviews: number;
  offers: number;
  hires: number;
  onboarded: number;
};

export type HrRejectionBreakdown = {
  reason: string;
  label: string;
  count: number;
};

export type HrDailyTrendPoint = {
  dateKey: string;
  label: string;
  interviews: number;
  hires: number;
  noShows: number;
};

export type HrRecruitmentAnalytics = {
  todayIST: string;
  interviews: {
    today: number;
    week: number;
    month: number;
    year: number;
    total: number;
    scheduledUpcoming: number;
    scheduledToday: number;
    noShowsMonth: number;
    noShowRateMonthPct: number;
    strongHiresMonth: number;
    avgRatingMonth: number | null;
  };
  hires: {
    today: number;
    week: number;
    month: number;
    year: number;
    total: number;
    monthlyAim: number;
    monthlyProgressPct: number;
    offersExtendedActive: number;
    pendingOnboardingCount: number;
    onboardedCount: number;
    joiningTodayOrOverdueCount: number;
  };
  funnel: {
    totalCandidates: number;
    interviewedCandidates: number;
    shortlistedOrBeyond: number;
    offeredOrBeyond: number;
    hiredOrOnboarded: number;
    onboarded: number;
    interviewToHirePct: number;
    offerAcceptancePct: number;
  };
  alerts: {
    scheduledTodayCount: number;
    pendingOnboardingCount: number;
    awaitingManagerReviewCount: number;
    followUpsDueCount: number;
  };
  dailyTrend14d: HrDailyTrendPoint[];
  sourceBreakdown: HrSourceBreakdown[];
  roleBreakdown: HrRoleBreakdown[];
  rejectionBreakdown: HrRejectionBreakdown[];
  recruiters: HrRecruiterPerformance[];
  probationSurvival: HrProbationSurvivalAnalytics;
  costPerHire: HrCostPerHireAnalytics;
};

export function computeHrRecruitmentAnalytics(params: {
  candidates: HrCandidateRecord[];
  employees: Employee[];
  leads?: Lead[];
  channelSpends?: HrChannelSpendRecord[];
  now?: Date;
}): HrRecruitmentAnalytics {
  const { candidates, employees, leads = [], channelSpends = [] } = params;
  const now = params.now || new Date();
  const todayIST = toIstDateKey(now);
  const weekStartIST = getIsoWeekStartKey(todayIST);
  const monthPrefix = todayIST.slice(0, 7);
  const yearPrefix = todayIST.slice(0, 4);

  const empMap = new Map<string, Employee>(employees.map((e) => [e.id, e]));
  const activeEmpIds = new Set(employees.map((e) => e.id));

  // Precompute leads & conversions per employee for Quality-of-Hire metrics
  const leadsByEmp = new Map<string, { leads: number; conversions: number }>();
  for (const lead of leads) {
    const owner = lead.status === 'Converted' && lead.closerId ? lead.closerId : lead.employeeId;
    if (!owner) continue;
    const prev = leadsByEmp.get(owner) || { leads: 0, conversions: 0 };
    prev.leads += 1;
    if (lead.status === 'Converted') prev.conversions += 1;
    leadsByEmp.set(owner, prev);
  }

  const allInterviews: (HrInterviewRecord & { candidate: HrCandidateRecord })[] = [];
  for (const c of candidates) {
    for (const iv of c.interviews || []) {
      allInterviews.push({ ...iv, candidate: c });
    }
  }

  const conducted = allInterviews.filter(isInterviewConducted);
  const pendingScheduled = allInterviews.filter((iv) => iv.outcome === 'PENDING');

  const ivToday = conducted.filter((iv) => iv.interviewDateIST === todayIST).length;
  const ivWeek = conducted.filter(
    (iv) => iv.interviewDateIST >= weekStartIST && iv.interviewDateIST <= todayIST
  ).length;
  const ivMonthList = conducted.filter((iv) => iv.interviewDateIST.startsWith(monthPrefix));
  const ivYear = conducted.filter((iv) => iv.interviewDateIST.startsWith(yearPrefix)).length;

  const noShowsMonth = ivMonthList.filter((iv) => iv.outcome === 'NO_SHOW').length;
  const noShowRateMonthPct =
    ivMonthList.length > 0 ? Math.round((noShowsMonth / ivMonthList.length) * 1000) / 10 : 0;
  const strongHiresMonth = ivMonthList.filter(
    (iv) => iv.outcome === 'STRONG_HIRE' || iv.outcome === 'HIRE'
  ).length;
  const ratedMonth = ivMonthList
    .map((iv) => iv.overallRating)
    .filter((r): r is number => typeof r === 'number' && r > 0);
  const avgRatingMonth =
    ratedMonth.length > 0
      ? Math.round((ratedMonth.reduce((s, v) => s + v, 0) / ratedMonth.length) * 10) / 10
      : null;

  const scheduledTodayCount = pendingScheduled.filter((iv) => iv.interviewDateIST === todayIST).length;
  const scheduledUpcoming = pendingScheduled.filter((iv) => iv.interviewDateIST >= todayIST).length;

  // Hires metrics
  const hiredCandidates = candidates.filter(isCandidateHired);
  const getHireDate = (c: HrCandidateRecord) =>
    c.hiredDateIST || (c.hiredAt ? toIstDateKey(c.hiredAt) : toIstDateKey(c.updatedAt));

  const hiresToday = hiredCandidates.filter((c) => getHireDate(c) === todayIST).length;
  const hiresWeek = hiredCandidates.filter((c) => {
    const d = getHireDate(c);
    return d >= weekStartIST && d <= todayIST;
  }).length;
  const hiresMonth = hiredCandidates.filter((c) => getHireDate(c).startsWith(monthPrefix)).length;
  const hiresYear = hiredCandidates.filter((c) => getHireDate(c).startsWith(yearPrefix)).length;

  const offersExtendedActive = candidates.filter((c) => c.stage === 'OFFER_EXTENDED').length;
  const pendingOnboardingCount = candidates.filter(
    (c) => c.stage === 'HIRED' && !c.onboardedEmployeeId
  ).length;
  const onboardedCount = candidates.filter(
    (c) => c.stage === 'ONBOARDED' || Boolean(c.onboardedEmployeeId)
  ).length;
  const joiningTodayOrOverdueCount = candidates.filter(
    (c) =>
      (c.stage === 'HIRED' || c.stage === 'OFFER_EXTENDED') &&
      !c.onboardedEmployeeId &&
      Boolean(c.expectedJoiningDate) &&
      String(c.expectedJoiningDate) <= todayIST
  ).length;

  // Funnel
  const totalCandidates = candidates.length;
  const interviewedCandidates = candidates.filter(
    (c) =>
      (c.interviews || []).some(isInterviewConducted) ||
      ['INTERVIEWED', 'SHORTLISTED', 'OFFER_EXTENDED', 'HIRED', 'ONBOARDED', 'REJECTED', 'ON_HOLD', 'OFFER_DECLINED'].includes(
        c.stage
      )
  ).length;
  const shortlistedOrBeyond = candidates.filter((c) =>
    ['SHORTLISTED', 'OFFER_EXTENDED', 'HIRED', 'ONBOARDED', 'OFFER_DECLINED'].includes(c.stage)
  ).length;
  const offeredOrBeyond = candidates.filter((c) =>
    ['OFFER_EXTENDED', 'HIRED', 'ONBOARDED', 'OFFER_DECLINED'].includes(c.stage)
  ).length;
  const hiredOrOnboarded = hiredCandidates.length;

  const interviewToHirePct =
    interviewedCandidates > 0
      ? Math.round((hiredOrOnboarded / interviewedCandidates) * 1000) / 10
      : 0;
  const offerAcceptancePct =
    offeredOrBeyond > 0 ? Math.round((hiredOrOnboarded / offeredOrBeyond) * 1000) / 10 : 0;

  // Alerts
  const awaitingManagerReviewCount = candidates.filter(
    (c) => c.managerReviewStatus === 'NEEDS_REVIEW' || c.managerReviewStatus === 'FLAGGED'
  ).length;
  const followUpsDueCount = candidates.filter(
    (c) =>
      Boolean(c.nextFollowUpDate) &&
      String(c.nextFollowUpDate) <= todayIST &&
      !['ONBOARDED', 'REJECTED', 'OFFER_DECLINED'].includes(c.stage)
  ).length;

  // 14-Day Trend
  const dailyTrend14d: HrDailyTrendPoint[] = [];
  for (let offset = -13; offset <= 0; offset++) {
    const dk = shiftIstDateKey(todayIST, offset);
    const dayIv = conducted.filter((iv) => iv.interviewDateIST === dk);
    const dayHires = hiredCandidates.filter((c) => getHireDate(c) === dk).length;
    dailyTrend14d.push({
      dateKey: dk,
      label: formatShortDay(dk),
      interviews: dayIv.filter((iv) => iv.outcome !== 'NO_SHOW').length,
      noShows: dayIv.filter((iv) => iv.outcome === 'NO_SHOW').length,
      hires: dayHires,
    });
  }

  // Channel Spend Aggregation
  const spendBySource = new Map<string, number>();
  let totalSpendInr = 0;
  let thisMonthSpendInr = 0;
  for (const sp of channelSpends) {
    const amt = Number(sp.amountInr) || 0;
    if (amt <= 0) continue;
    totalSpendInr += amt;
    if (sp.month === monthPrefix) thisMonthSpendInr += amt;
    const key = (sp.source || 'Direct').trim() || 'Direct';
    spendBySource.set(key, (spendBySource.get(key) || 0) + amt);
  }

  // Probation Survival (30 / 60 / 90-Day Cohorts) & Productivity
  const onboardedCandidates = candidates.filter((c) => Boolean(c.onboardedEmployeeId));
  const parseDateKeyUtcMs = (dk: string) => {
    const [y, m, d] = dk.split('-').map(Number);
    return Date.UTC(y, (m || 1) - 1, d || 1);
  };
  const todayUtcMs = parseDateKeyUtcMs(todayIST);

  let activeRetainedTotal = 0;
  let productiveHiresCount = 0;
  const cohorts = {
    day30: { eligible: 0, retained: 0 },
    day60: { eligible: 0, retained: 0 },
    day90: { eligible: 0, retained: 0 },
  };

  for (const c of onboardedCandidates) {
    const empId = c.onboardedEmployeeId!;
    const activeEmp = empMap.get(empId);
    const isActive = Boolean(activeEmp);
    if (isActive) activeRetainedTotal += 1;

    const perf = leadsByEmp.get(empId);
    if (perf && (perf.leads > 0 || perf.conversions > 0)) {
      productiveHiresCount += 1;
    }

    const startKey = activeEmp?.startDate
      ? toIstDateKey(activeEmp.startDate)
      : getHireDate(c);
    const ageDays = Math.floor((todayUtcMs - parseDateKeyUtcMs(startKey)) / DAY_MS);

    if (ageDays >= 30) {
      cohorts.day30.eligible += 1;
      if (isActive) cohorts.day30.retained += 1;
    }
    if (ageDays >= 60) {
      cohorts.day60.eligible += 1;
      if (isActive) cohorts.day60.retained += 1;
    }
    if (ageDays >= 90) {
      cohorts.day90.eligible += 1;
      if (isActive) cohorts.day90.retained += 1;
    }
  }

  const toCohort = (c: { eligible: number; retained: number }): HrProbationCohort => ({
    eligible: c.eligible,
    retained: c.retained,
    survivalPct: c.eligible > 0 ? Math.round((c.retained / c.eligible) * 1000) / 10 : null,
  });

  const probationSurvival: HrProbationSurvivalAnalytics = {
    onboardedTotal: onboardedCandidates.length,
    activeRetainedTotal,
    overallRetentionPct:
      onboardedCandidates.length > 0
        ? Math.round((activeRetainedTotal / onboardedCandidates.length) * 1000) / 10
        : 0,
    productiveHiresCount,
    productiveHirePct:
      onboardedCandidates.length > 0
        ? Math.round((productiveHiresCount / onboardedCandidates.length) * 1000) / 10
        : 0,
    day30: toCohort(cohorts.day30),
    day60: toCohort(cohorts.day60),
    day90: toCohort(cohorts.day90),
  };

  // Source Breakdown (with Spend & Cost-Per-Hire)
  const sourceMap = new Map<
    string,
    {
      candidates: number;
      interviews: number;
      hires: number;
      noShows: number;
      retainedHires: number;
      productiveHires: number;
    }
  >();
  for (const srcKey of spendBySource.keys()) {
    sourceMap.set(srcKey, {
      candidates: 0,
      interviews: 0,
      hires: 0,
      noShows: 0,
      retainedHires: 0,
      productiveHires: 0,
    });
  }
  for (const c of candidates) {
    const src = (c.source || 'Direct').trim() || 'Direct';
    const cur = sourceMap.get(src) || {
      candidates: 0,
      interviews: 0,
      hires: 0,
      noShows: 0,
      retainedHires: 0,
      productiveHires: 0,
    };
    cur.candidates += 1;
    const cConducted = (c.interviews || []).filter(isInterviewConducted);
    cur.interviews += cConducted.length;
    cur.noShows += cConducted.filter((iv) => iv.outcome === 'NO_SHOW').length;
    if (isCandidateHired(c)) cur.hires += 1;
    if (c.onboardedEmployeeId && activeEmpIds.has(c.onboardedEmployeeId)) {
      cur.retainedHires += 1;
    }
    if (c.onboardedEmployeeId) {
      const perf = leadsByEmp.get(c.onboardedEmployeeId);
      if (perf && (perf.leads > 0 || perf.conversions > 0)) {
        cur.productiveHires += 1;
      }
    }
    sourceMap.set(src, cur);
  }
  const sourceBreakdown: HrSourceBreakdown[] = Array.from(sourceMap.entries())
    .map(([source, s]) => {
      const spend = Math.round(spendBySource.get(source) || 0);
      return {
        source,
        candidates: s.candidates,
        interviews: s.interviews,
        hires: s.hires,
        noShows: s.noShows,
        retainedHires: s.retainedHires,
        productiveHires: s.productiveHires,
        hireRatePct: s.candidates > 0 ? Math.round((s.hires / s.candidates) * 1000) / 10 : 0,
        noShowRatePct: s.interviews > 0 ? Math.round((s.noShows / s.interviews) * 1000) / 10 : 0,
        totalSpendInr: spend,
        costPerHire: spend > 0 && s.hires > 0 ? Math.round(spend / s.hires) : null,
        costPerRetainedHire:
          spend > 0 && s.retainedHires > 0 ? Math.round(spend / s.retainedHires) : null,
      };
    })
    .sort((a, b) => b.hires - a.hires || b.totalSpendInr - a.totalSpendInr || b.candidates - a.candidates);

  const costPerHire: HrCostPerHireAnalytics = {
    totalSpendInr: Math.round(totalSpendInr),
    thisMonthSpendInr: Math.round(thisMonthSpendInr),
    overallCostPerHire:
      totalSpendInr > 0 && hiredCandidates.length > 0
        ? Math.round(totalSpendInr / hiredCandidates.length)
        : null,
    costPerRetainedHire:
      totalSpendInr > 0 && activeRetainedTotal > 0
        ? Math.round(totalSpendInr / activeRetainedTotal)
        : null,
    costPerProductiveHire:
      totalSpendInr > 0 && productiveHiresCount > 0
        ? Math.round(totalSpendInr / productiveHiresCount)
        : null,
    costPerInterview:
      totalSpendInr > 0 && conducted.length > 0
        ? Math.round(totalSpendInr / conducted.length)
        : null,
  };

  // Role Breakdown
  const roleMap = new Map<
    string,
    { candidates: number; interviews: number; offers: number; hires: number; onboarded: number }
  >();
  for (const c of candidates) {
    const r = (c.roleApplied || 'Other').trim() || 'Other';
    const cur = roleMap.get(r) || { candidates: 0, interviews: 0, offers: 0, hires: 0, onboarded: 0 };
    cur.candidates += 1;
    cur.interviews += (c.interviews || []).filter(isInterviewConducted).length;
    if (['OFFER_EXTENDED', 'HIRED', 'ONBOARDED'].includes(c.stage)) cur.offers += 1;
    if (isCandidateHired(c)) cur.hires += 1;
    if (c.stage === 'ONBOARDED' || c.onboardedEmployeeId) cur.onboarded += 1;
    roleMap.set(r, cur);
  }
  const roleBreakdown: HrRoleBreakdown[] = Array.from(roleMap.entries())
    .map(([role, r]) => ({ role, ...r }))
    .sort((a, b) => b.hires - a.hires || b.candidates - a.candidates);

  // Rejection Reason Breakdown
  const rejMap = new Map<string, number>();
  for (const c of candidates) {
    if (!c.rejectionReason) continue;
    rejMap.set(c.rejectionReason, (rejMap.get(c.rejectionReason) || 0) + 1);
  }
  const rejLabelMap = new Map(HR_REJECTION_REASONS.map((r) => [r.value, r.label]));
  const rejectionBreakdown: HrRejectionBreakdown[] = Array.from(rejMap.entries())
    .map(([reason, count]) => ({
      reason,
      label: rejLabelMap.get(reason) || reason,
      count,
    }))
    .sort((a, b) => b.count - a.count);

  // Recruiter / HR Performance & Quality of Hire
  const recruiterIds = new Set<string>();
  for (const emp of employees) {
    if (emp.role === 'HR') recruiterIds.add(emp.id);
  }
  for (const iv of allInterviews) {
    if (iv.interviewerId) recruiterIds.add(iv.interviewerId);
  }
  for (const c of candidates) {
    if (c.ownerHrId) recruiterIds.add(c.ownerHrId);
    if (c.hiredById) recruiterIds.add(c.hiredById);
  }

  const recruiters: HrRecruiterPerformance[] = Array.from(recruiterIds)
    .map((empId) => {
      const emp = empMap.get(empId);
      const myIv = conducted.filter((iv) => iv.interviewerId === empId);
      const myNoShows = myIv.filter((iv) => iv.outcome === 'NO_SHOW').length;
      const myRated = myIv
        .map((iv) => iv.overallRating)
        .filter((r): r is number => typeof r === 'number' && r > 0);
      const avgScoreGiven =
        myRated.length > 0
          ? Math.round((myRated.reduce((s, v) => s + v, 0) / myRated.length) * 10) / 10
          : null;

      const myOwnedOffers = candidates.filter(
        (c) =>
          (c.hiredById || c.ownerHrId) === empId &&
          ['OFFER_EXTENDED', 'HIRED', 'ONBOARDED', 'OFFER_DECLINED'].includes(c.stage)
      ).length;

      const myHires = hiredCandidates.filter((c) => (c.hiredById || c.ownerHrId) === empId);
      const hiresMonthCount = myHires.filter((c) => getHireDate(c).startsWith(monthPrefix)).length;
      const myOnboarded = myHires.filter((c) => Boolean(c.onboardedEmployeeId));
      const activeRetainedHires = myOnboarded.filter(
        (c) => c.onboardedEmployeeId && activeEmpIds.has(c.onboardedEmployeeId)
      ).length;

      let hiresGeneratedLeads = 0;
      let hiresConversions = 0;
      for (const h of myOnboarded) {
        if (!h.onboardedEmployeeId) continue;
        const stats = leadsByEmp.get(h.onboardedEmployeeId);
        if (stats) {
          hiresGeneratedLeads += stats.leads;
          hiresConversions += stats.conversions;
        }
      }

      return {
        employeeId: empId,
        name: emp?.name || 'Former HR / Staff',
        role: emp?.role || 'HR',
        interviewsToday: myIv.filter((iv) => iv.interviewDateIST === todayIST).length,
        interviewsWeek: myIv.filter(
          (iv) => iv.interviewDateIST >= weekStartIST && iv.interviewDateIST <= todayIST
        ).length,
        interviewsMonth: myIv.filter((iv) => iv.interviewDateIST.startsWith(monthPrefix)).length,
        interviewsTotal: myIv.length,
        noShowsTotal: myNoShows,
        noShowRatePct: myIv.length > 0 ? Math.round((myNoShows / myIv.length) * 1000) / 10 : 0,
        avgScoreGiven,
        offersTotal: myOwnedOffers,
        hiresMonth: hiresMonthCount,
        hiresTotal: myHires.length,
        onboardedCount: myOnboarded.length,
        activeRetainedHires,
        hiresGeneratedLeads,
        hiresConversions,
      };
    })
    .sort(
      (a, b) =>
        b.hiresMonth - a.hiresMonth ||
        b.interviewsMonth - a.interviewsMonth ||
        b.hiresTotal - a.hiresTotal ||
        b.interviewsTotal - a.interviewsTotal
    );

  return {
    todayIST,
    interviews: {
      today: ivToday,
      week: ivWeek,
      month: ivMonthList.length,
      year: ivYear,
      total: conducted.length,
      scheduledUpcoming,
      scheduledToday: scheduledTodayCount,
      noShowsMonth,
      noShowRateMonthPct,
      strongHiresMonth,
      avgRatingMonth,
    },
    hires: {
      today: hiresToday,
      week: hiresWeek,
      month: hiresMonth,
      year: hiresYear,
      total: hiredCandidates.length,
      monthlyAim: HR_MONTHLY_HIRE_AIM,
      monthlyProgressPct: Math.min(100, Math.round((hiresMonth / HR_MONTHLY_HIRE_AIM) * 1000) / 10),
      offersExtendedActive,
      pendingOnboardingCount,
      onboardedCount,
      joiningTodayOrOverdueCount,
    },
    funnel: {
      totalCandidates,
      interviewedCandidates,
      shortlistedOrBeyond,
      offeredOrBeyond,
      hiredOrOnboarded,
      onboarded: onboardedCount,
      interviewToHirePct,
      offerAcceptancePct,
    },
    alerts: {
      scheduledTodayCount,
      pendingOnboardingCount,
      awaitingManagerReviewCount,
      followUpsDueCount,
    },
    dailyTrend14d,
    sourceBreakdown,
    roleBreakdown,
    rejectionBreakdown,
    recruiters,
    probationSurvival,
    costPerHire,
  };
}

// ---------- FILTERING & SORTING: CANDIDATES ----------

export type HrCandidateSortOption =
  | 'createdAt_desc'
  | 'updatedAt_desc'
  | 'rating_desc'
  | 'hiredAt_desc'
  | 'joining_asc'
  | 'interviews_desc'
  | 'name_asc';

export type HrCandidateFilterState = {
  search: string;
  stages: string[];
  roleApplied: string;
  source: string;
  ownerHrId: string;
  managerReviewStatus: string;
  onboardingFilter: 'all' | 'pending_onboarding' | 'onboarded' | 'hired_only';
  datePreset: HrDatePreset;
  dateFrom: string;
  dateTo: string;
  minRating: string;
  quickFlag: 'all' | 'followup_due' | 'has_resume' | 'referred_only';
  sortBy: HrCandidateSortOption;
};

export const DEFAULT_HR_CANDIDATE_FILTERS: HrCandidateFilterState = {
  search: '',
  stages: [],
  roleApplied: 'all',
  source: 'all',
  ownerHrId: 'all',
  managerReviewStatus: 'all',
  onboardingFilter: 'all',
  datePreset: 'all',
  dateFrom: '',
  dateTo: '',
  minRating: 'all',
  quickFlag: 'all',
  sortBy: 'createdAt_desc',
};

export function filterAndSortHrCandidates(
  candidates: HrCandidateRecord[],
  filters: HrCandidateFilterState,
  employees: Employee[],
  now: Date = new Date()
): HrCandidateRecord[] {
  const todayIST = toIstDateKey(now);
  const empMap = new Map<string, Employee>(employees.map((e) => [e.id, e]));
  const q = filters.search.trim().toLowerCase();
  const minRatingNum = filters.minRating !== 'all' ? Number(filters.minRating) : null;

  const filtered = candidates.filter((c) => {
    if (filters.stages.length > 0 && !filters.stages.includes(c.stage)) return false;
    if (filters.roleApplied !== 'all' && c.roleApplied !== filters.roleApplied) return false;
    if (filters.source !== 'all' && c.source !== filters.source) return false;
    if (
      filters.ownerHrId !== 'all' &&
      c.ownerHrId !== filters.ownerHrId &&
      c.hiredById !== filters.ownerHrId
    ) {
      return false;
    }
    if (
      filters.managerReviewStatus !== 'all' &&
      c.managerReviewStatus !== filters.managerReviewStatus
    ) {
      return false;
    }

    if (filters.onboardingFilter === 'pending_onboarding') {
      if (!(c.stage === 'HIRED' && !c.onboardedEmployeeId)) return false;
    } else if (filters.onboardingFilter === 'onboarded') {
      if (!(c.stage === 'ONBOARDED' || Boolean(c.onboardedEmployeeId))) return false;
    } else if (filters.onboardingFilter === 'hired_only') {
      if (!isCandidateHired(c)) return false;
    }

    const createdIST = toIstDateKey(c.createdAt);
    if (!matchesIstDatePreset(createdIST, filters.datePreset, filters.dateFrom, filters.dateTo, todayIST)) {
      return false;
    }

    if (minRatingNum !== null && !Number.isNaN(minRatingNum)) {
      const rating = getCandidateLatestRating(c);
      if (rating === null || rating < minRatingNum) return false;
    }

    if (filters.quickFlag === 'followup_due') {
      if (
        !c.nextFollowUpDate ||
        c.nextFollowUpDate > todayIST ||
        ['ONBOARDED', 'REJECTED', 'OFFER_DECLINED'].includes(c.stage)
      ) {
        return false;
      }
    } else if (filters.quickFlag === 'has_resume') {
      if (!c.resumeUrl) return false;
    } else if (filters.quickFlag === 'referred_only') {
      if (c.source !== 'Referral' && !c.referredByEmployeeId) return false;
    }

    if (q) {
      const ownerName = empMap.get(c.ownerHrId)?.name || '';
      const interviewerNames = (c.interviews || [])
        .map((iv) => empMap.get(iv.interviewerId)?.name || '')
        .join(' ');
      const haystack = [
        c.fullName,
        c.phone,
        c.email || '',
        c.city || '',
        c.roleApplied,
        c.source,
        c.currentCompany || '',
        c.notes || '',
        c.managerFeedback || '',
        (c.tags || []).join(' '),
        ownerName,
        interviewerNames,
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }

    return true;
  });

  const sorted = [...filtered];
  sorted.sort((a, b) => {
    switch (filters.sortBy) {
      case 'updatedAt_desc':
        return b.updatedAt.localeCompare(a.updatedAt);
      case 'rating_desc': {
        const ra = getCandidateLatestRating(a) ?? -1;
        const rb = getCandidateLatestRating(b) ?? -1;
        return rb - ra || b.createdAt.localeCompare(a.createdAt);
      }
      case 'hiredAt_desc': {
        const ha = a.hiredAt || '';
        const hb = b.hiredAt || '';
        return hb.localeCompare(ha) || b.createdAt.localeCompare(a.createdAt);
      }
      case 'joining_asc': {
        const ja = a.expectedJoiningDate || '9999-12-31';
        const jb = b.expectedJoiningDate || '9999-12-31';
        return ja.localeCompare(jb) || b.createdAt.localeCompare(a.createdAt);
      }
      case 'interviews_desc':
        return (b.interviews?.length || 0) - (a.interviews?.length || 0) || b.createdAt.localeCompare(a.createdAt);
      case 'name_asc':
        return a.fullName.localeCompare(b.fullName);
      case 'createdAt_desc':
      default:
        return b.createdAt.localeCompare(a.createdAt);
    }
  });

  return sorted;
}

// ---------- FILTERING & SORTING: INTERVIEWS ----------

export type HrInterviewRow = HrInterviewRecord & {
  candidate: HrCandidateRecord;
};

export type HrInterviewSortOption =
  | 'interviewDate_desc'
  | 'interviewDate_asc'
  | 'rating_desc'
  | 'rating_asc'
  | 'duration_desc';

export type HrInterviewFilterState = {
  search: string;
  outcome: string;
  roundType: string;
  mode: string;
  roleApplied: string;
  interviewerId: string;
  datePreset: HrDatePreset;
  dateFrom: string;
  dateTo: string;
  minRating: string;
  sortBy: HrInterviewSortOption;
};

export const DEFAULT_HR_INTERVIEW_FILTERS: HrInterviewFilterState = {
  search: '',
  outcome: 'all',
  roundType: 'all',
  mode: 'all',
  roleApplied: 'all',
  interviewerId: 'all',
  datePreset: 'all',
  dateFrom: '',
  dateTo: '',
  minRating: 'all',
  sortBy: 'interviewDate_desc',
};

export function flattenCandidateInterviews(candidates: HrCandidateRecord[]): HrInterviewRow[] {
  const rows: HrInterviewRow[] = [];
  for (const c of candidates) {
    for (const iv of c.interviews || []) {
      rows.push({ ...iv, candidate: c });
    }
  }
  return rows;
}

export function filterAndSortHrInterviews(
  rows: HrInterviewRow[],
  filters: HrInterviewFilterState,
  employees: Employee[],
  now: Date = new Date()
): HrInterviewRow[] {
  const todayIST = toIstDateKey(now);
  const empMap = new Map<string, Employee>(employees.map((e) => [e.id, e]));
  const q = filters.search.trim().toLowerCase();
  const minRatingNum = filters.minRating !== 'all' ? Number(filters.minRating) : null;

  const filtered = rows.filter((row) => {
    if (filters.outcome !== 'all' && row.outcome !== filters.outcome) return false;
    if (filters.roundType !== 'all' && row.roundType !== filters.roundType) return false;
    if (filters.mode !== 'all' && row.mode !== filters.mode) return false;
    if (filters.roleApplied !== 'all' && row.candidate.roleApplied !== filters.roleApplied) return false;
    if (filters.interviewerId !== 'all' && row.interviewerId !== filters.interviewerId) return false;

    if (
      !matchesIstDatePreset(
        row.interviewDateIST,
        filters.datePreset,
        filters.dateFrom,
        filters.dateTo,
        todayIST
      )
    ) {
      return false;
    }

    if (minRatingNum !== null && !Number.isNaN(minRatingNum)) {
      if (row.overallRating === null || row.overallRating === undefined || row.overallRating < minRatingNum) {
        return false;
      }
    }

    if (q) {
      const interviewerName = empMap.get(row.interviewerId)?.name || '';
      const haystack = [
        row.candidate.fullName,
        row.candidate.phone,
        row.candidate.email || '',
        row.candidate.roleApplied,
        row.candidate.source,
        row.strengths,
        row.concerns,
        row.summaryNotes,
        row.managerComment || '',
        interviewerName,
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }

    return true;
  });

  const sorted = [...filtered];
  sorted.sort((a, b) => {
    switch (filters.sortBy) {
      case 'interviewDate_asc':
        return a.interviewDateIST.localeCompare(b.interviewDateIST) || a.createdAt.localeCompare(b.createdAt);
      case 'rating_desc':
        return (b.overallRating ?? -1) - (a.overallRating ?? -1) || b.createdAt.localeCompare(a.createdAt);
      case 'rating_asc':
        return (a.overallRating ?? 99) - (b.overallRating ?? 99) || b.createdAt.localeCompare(a.createdAt);
      case 'duration_desc':
        return b.durationMinutes - a.durationMinutes || b.createdAt.localeCompare(a.createdAt);
      case 'interviewDate_desc':
      default:
        return b.interviewDateIST.localeCompare(a.interviewDateIST) || b.createdAt.localeCompare(a.createdAt);
    }
  });

  return sorted;
}

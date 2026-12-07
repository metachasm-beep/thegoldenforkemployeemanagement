import {
  AuditLog,
  CloserActivityType,
  CloserDailyReportRecord,
  CloserDisposition,
  CloserLeadAssignmentRecord,
  CloserWorkSessionRecord,
  Employee,
  Lead,
} from '@/types';
import { getLeadNetAnnualRevenue, isLeadVerifiedDemo } from './compensation';
import { getIsoWeekStartKey, toIstDateKey } from './hiringMetrics';

export const PRIMARY_MANAGER_EMAIL = 'metachasm@gmail.com';

export function isPrimaryManager(
  role?: string | null,
  email?: string | null
): boolean {
  return (
    role === 'Manager' &&
    String(email || '').trim().toLowerCase() === PRIMARY_MANAGER_EMAIL
  );
}

export const CLOSER_CONSTANTS = {
  DAILY_LEAD_QUOTA: 10,
  DAILY_HOURS_TARGET: 8, // 8h/day active shift target
  DAILY_MINUTES_TARGET: 480,
  IDLE_TIMEOUT_MINUTES: 60, // 1 hour auto-idle standby
  IDLE_TIMEOUT_MS: 60 * 60 * 1000,
  PROBATION_DURATION_MONTHS: 2,
  PROBATION_SALARY_INR: 30000,
  POST_PROBATION_SALARY_INR: 60000,
  INCENTIVE_PERCENT: 10, // 10% of closed sales (Net Annual Revenue)
  INCENTIVE_RATE: 0.1,
  EOD_DEADLINE_HOUR_IST: 21, // 9:00 PM IST
  EOD_DEADLINE_MINUTE_IST: 0,
  EOD_DEADLINE_LABEL: '9:00 PM IST',
} as const;

export type CloserActivityModeMeta = {
  code: CloserActivityType;
  label: string;
  shortLabel: string;
  emoji: string;
  description: string;
};

export const CLOSER_ACTIVITY_MODES: CloserActivityModeMeta[] = [
  {
    code: 'DAILY_QUEUE_CALLING',
    label: 'Daily 10-Lead Calling',
    shortLabel: 'Daily Queue',
    emoji: '🎯',
    description: 'Outbound calls & qualification on today’s 10 COO-dispatched leads',
  },
  {
    code: 'CARRYOVER_FOLLOWUP',
    label: 'Carry-Over Follow-Ups',
    shortLabel: 'Follow-Ups',
    emoji: '🔄',
    description: 'Warm follow-ups & negotiations from previous days’ pipeline',
  },
  {
    code: 'CLOSING_DEMO',
    label: 'Live Closing Demo & Pricing',
    shortLabel: 'Live Demo',
    emoji: '💻',
    description: 'Live product walkthrough & modular pricing presentation',
  },
  {
    code: 'PROPOSAL_NEGOTIATION',
    label: 'Proposal & Objection Handling',
    shortLabel: 'Proposals',
    emoji: '📑',
    description: 'Custom quotes, multi-outlet structuring & payment settlement push',
  },
  {
    code: 'EOD_COACHING',
    label: 'EOD Wrap-Up & COO Huddle',
    shortLabel: 'EOD & Sync',
    emoji: '📝',
    description: 'CRM hygiene, EOD report submission & COO coaching review',
  },
];

export function getCloserActivityMeta(code: string): CloserActivityModeMeta {
  return (
    CLOSER_ACTIVITY_MODES.find((m) => m.code === code) || CLOSER_ACTIVITY_MODES[0]
  );
}

export type CloserDispositionMeta = {
  code: CloserDisposition;
  label: string;
  shortLabel: string;
  countsAsWorked: boolean;
  countsAsConnected: boolean;
  isCarryOver: boolean;
  mapsToLeadStatus?: string;
  badgeClass: string;
};

export const CLOSER_DISPOSITIONS: CloserDispositionMeta[] = [
  {
    code: 'UNWORKED',
    label: 'Unworked (Not Touched Yet)',
    shortLabel: 'Unworked',
    countsAsWorked: false,
    countsAsConnected: false,
    isCarryOver: false,
    badgeClass:
      'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  },
  {
    code: 'CALL_ATTEMPTED',
    label: 'Call Attempted (No Pickup)',
    shortLabel: 'Call Attempted',
    countsAsWorked: true,
    countsAsConnected: false,
    isCarryOver: false,
    badgeClass:
      'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800',
  },
  {
    code: 'CONNECTED',
    label: 'Connected / Discovery Done',
    shortLabel: 'Connected',
    countsAsWorked: true,
    countsAsConnected: true,
    isCarryOver: false,
    badgeClass:
      'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800',
  },
  {
    code: 'DEMO_SCHEDULED',
    label: 'Closing Call / Demo Scheduled',
    shortLabel: 'Demo Scheduled',
    countsAsWorked: true,
    countsAsConnected: true,
    isCarryOver: true,
    badgeClass:
      'bg-cyan-50 text-cyan-700 border-cyan-200 dark:bg-cyan-950/50 dark:text-cyan-300 dark:border-cyan-800',
  },
  {
    code: 'FOLLOW_UP',
    label: 'Follow-Up (Carry-Over Pipeline)',
    shortLabel: 'Follow-Up',
    countsAsWorked: true,
    countsAsConnected: true,
    isCarryOver: true,
    badgeClass:
      'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800',
  },
  {
    code: 'PROPOSAL_SENT',
    label: 'Proposal Sent (Carry-Over Pipeline)',
    shortLabel: 'Proposal Sent',
    countsAsWorked: true,
    countsAsConnected: true,
    isCarryOver: true,
    mapsToLeadStatus: 'Proposal Sent',
    badgeClass:
      'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-800',
  },
  {
    code: 'PENDING_VERIFICATION',
    label: 'Closed — Pending Payment Verification',
    shortLabel: 'Pending Verif.',
    countsAsWorked: true,
    countsAsConnected: true,
    isCarryOver: true,
    mapsToLeadStatus: 'Pending Verification',
    badgeClass:
      'bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/50 dark:text-violet-300 dark:border-violet-800',
  },
  {
    code: 'CLOSED_WON',
    label: 'Closed Won (Verified)',
    shortLabel: 'Closed Won',
    countsAsWorked: true,
    countsAsConnected: true,
    isCarryOver: false,
    mapsToLeadStatus: 'Converted',
    badgeClass:
      'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800',
  },
  {
    code: 'CLOSED_LOST',
    label: 'Closed Lost / Disqualified',
    shortLabel: 'Closed Lost',
    countsAsWorked: true,
    countsAsConnected: true,
    isCarryOver: false,
    mapsToLeadStatus: 'Lost',
    badgeClass:
      'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800',
  },
  {
    code: 'UNRESPONSIVE',
    label: 'Unresponsive (Eligible for Recycle)',
    shortLabel: 'Unresponsive',
    countsAsWorked: true,
    countsAsConnected: false,
    isCarryOver: false,
    badgeClass:
      'bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-950/50 dark:text-orange-300 dark:border-orange-800',
  },
  {
    code: 'RECYCLED',
    label: 'Recycled to Pool by COO',
    shortLabel: 'Recycled',
    countsAsWorked: true,
    countsAsConnected: false,
    isCarryOver: false,
    badgeClass:
      'bg-gray-100 text-gray-500 border-gray-200 dark:bg-gray-800 dark:text-gray-400 dark:border-gray-700',
  },
];

export const CLOSER_SELECTABLE_DISPOSITIONS = CLOSER_DISPOSITIONS.filter(
  (d) => d.code !== 'RECYCLED' && d.code !== 'CLOSED_WON'
);

export const CARRY_OVER_DISPOSITIONS = new Set<string>([
  'FOLLOW_UP',
  'PROPOSAL_SENT',
  'DEMO_SCHEDULED',
  'PENDING_VERIFICATION',
]);

export function getDispositionMeta(code: string): CloserDispositionMeta {
  return (
    CLOSER_DISPOSITIONS.find((d) => d.code === code) || CLOSER_DISPOSITIONS[0]
  );
}

/**
 * Computes Closer monthly compensation:
 * - Months 1 & 2 (2-month probation): ₹30,000 fixed base/month
 * - Month 3+ (post-probation): ₹60,000 fixed base/month
 * - Incentive: 10% of closed sales (settled Net Annual Revenue)
 */
export function calculateCloserMonthlyCompensation(params: {
  empBaseSalary?: number;
  empProbationSalary?: number;
  probationDuration?: number;
  incentivePercent?: number;
  monthsSinceJoin: number;
  netRevenueClosedThisMonth: number;
  conversionsThisMonth: number;
}) {
  const probationDuration = Math.max(
    1,
    params.probationDuration ?? CLOSER_CONSTANTS.PROBATION_DURATION_MONTHS
  );
  const probationBase =
    params.empProbationSalary && params.empProbationSalary > 0
      ? params.empProbationSalary
      : CLOSER_CONSTANTS.PROBATION_SALARY_INR;
  const postProbationBase =
    params.empBaseSalary && params.empBaseSalary > 0
      ? params.empBaseSalary
      : CLOSER_CONSTANTS.POST_PROBATION_SALARY_INR;

  // Normalize commissionRate: Closer stores percentage (e.g. 10 for 10%). Guard against invalid values.
  const rawPct =
    params.incentivePercent !== undefined && params.incentivePercent > 0 && params.incentivePercent <= 100
      ? params.incentivePercent
      : CLOSER_CONSTANTS.INCENTIVE_PERCENT;
  const incentiveRate = rawPct / 100;

  const isProbationPeriod = params.monthsSinceJoin < probationDuration;
  const basePayout = isProbationPeriod ? probationBase : postProbationBase;
  const netRev = Math.max(0, params.netRevenueClosedThisMonth || 0);
  const incentivePayout = Math.round(netRev * incentiveRate);
  const grossPayout = basePayout + incentivePayout;
  const tdsDeduction = 0;
  const totalPayout = grossPayout;

  const currentMonthNumber = Math.max(1, params.monthsSinceJoin + 1);
  const tierStatusLabel = isProbationPeriod
    ? `Probation (Month ${currentMonthNumber} of ${probationDuration}) — ₹${basePayout.toLocaleString(
        'en-IN'
      )} Base + ${rawPct}% Closed Sales Incentive`
    : `Post-Probation — ₹${basePayout.toLocaleString(
        'en-IN'
      )} Base + ${rawPct}% Closed Sales Incentive`;

  return {
    basePayout,
    incentivePayout,
    incentivePercent: rawPct,
    grossPayout,
    tdsDeduction,
    totalPayout,
    isProbationPeriod,
    probationDuration,
    tierStatusLabel,
    willTerminate: false,
  };
}

/**
 * Returns the exact UTC Date corresponding to 9:00 PM IST (21:00:00+05:30)
 * on the specified IST calendar date (`YYYY-MM-DD`).
 */
export function getCloserEodDeadlineUtc(istDateKey: string): Date {
  const [year, month, day] = istDateKey.split('-').map(Number);
  // 21:00 IST == 15:30 UTC of the same calendar day
  return new Date(Date.UTC(year, (month || 1) - 1, day || 1, 15, 30, 0, 0));
}

export function evaluateCloserEodSubmission(
  reportDateIST: string,
  submittedAt: Date = new Date()
): { deadlineAt: Date; isOnTime: boolean } {
  const deadlineAt = getCloserEodDeadlineUtc(reportDateIST);
  return {
    deadlineAt,
    isOnTime: submittedAt.getTime() <= deadlineAt.getTime(),
  };
}

export type CloserBatchMetrics = {
  assignedCount: number;
  workedCount: number;
  unworkedCount: number;
  connectedCount: number;
  demosCount: number;
  proposalsSentCount: number;
  sentForVerificationCount: number;
  closedWonCount: number;
  lostCount: number;
  carryOverCount: number;
  netRevenueClosed: number;
  avgTimeToFirstTouchMins: number | null;
};

export function computeCloserBatchMetrics(
  assignments: CloserLeadAssignmentRecord[],
  leadsMap: Map<string, Lead>
): CloserBatchMetrics {
  const activeAssignments = assignments.filter((a) => !a.isRecycled);
  let workedCount = 0;
  let unworkedCount = 0;
  let connectedCount = 0;
  let demosCount = 0;
  let proposalsSentCount = 0;
  let sentForVerificationCount = 0;
  let closedWonCount = 0;
  let lostCount = 0;
  let carryOverCount = 0;
  let netRevenueClosed = 0;
  const touchDelaysMins: number[] = [];

  for (const a of activeAssignments) {
    const lead = leadsMap.get(a.leadId);
    // Derive effective disposition if Manager/COO already converted or marked lost on the Lead
    let disp = a.disposition;
    if (lead?.status === 'Converted') disp = 'CLOSED_WON';
    else if (lead?.status === 'Pending Verification' && disp !== 'CLOSED_WON') {
      disp = 'PENDING_VERIFICATION';
    } else if (lead?.status === 'Lost') {
      disp = 'CLOSED_LOST';
    }

    const meta = getDispositionMeta(disp);
    if (meta.countsAsWorked) workedCount += 1;
    else unworkedCount += 1;

    if (meta.countsAsConnected) connectedCount += 1;
    if (disp === 'DEMO_SCHEDULED') demosCount += 1;
    if (disp === 'PROPOSAL_SENT') proposalsSentCount += 1;
    if (disp === 'PENDING_VERIFICATION') sentForVerificationCount += 1;
    if (disp === 'CLOSED_WON') {
      closedWonCount += 1;
      if (lead) netRevenueClosed += getLeadNetAnnualRevenue(lead);
    }
    if (disp === 'CLOSED_LOST') lostCount += 1;
    if (CARRY_OVER_DISPOSITIONS.has(disp)) carryOverCount += 1;

    if (a.firstTouchedAt && a.assignedAt) {
      const diffMs =
        new Date(a.firstTouchedAt).getTime() - new Date(a.assignedAt).getTime();
      if (diffMs >= 0) {
        touchDelaysMins.push(Math.round(diffMs / 60000));
      }
    }
  }

  const avgTimeToFirstTouchMins =
    touchDelaysMins.length > 0
      ? Math.round(
          touchDelaysMins.reduce((acc, m) => acc + m, 0) / touchDelaysMins.length
        )
      : null;

  return {
    assignedCount: activeAssignments.length,
    workedCount,
    unworkedCount,
    connectedCount,
    demosCount,
    proposalsSentCount,
    sentForVerificationCount,
    closedWonCount,
    lostCount,
    carryOverCount,
    netRevenueClosed,
    avgTimeToFirstTouchMins,
  };
}

/**
 * Separates a Closer's assignments into:
 * 1. Today's fresh 10-lead batch (`batchDate === todayIST`, non-recycled)
 * 2. Active Carry-Over Pipeline (prior-day assignments marked Follow-Up, Proposal Sent,
 *    Demo Scheduled, or Pending Verification whose lead is not yet Converted/Lost).
 * Carry-over leads stay in Tab 2 and NEVER reduce tomorrow's fresh 10-lead daily quota.
 */
export function partitionCloserQueue(
  assignments: CloserLeadAssignmentRecord[],
  leadsMap: Map<string, Lead>,
  todayIST: string
): {
  todayBatch: CloserLeadAssignmentRecord[];
  carryOverQueue: CloserLeadAssignmentRecord[];
  closedHistory: CloserLeadAssignmentRecord[];
} {
  const todayBatch: CloserLeadAssignmentRecord[] = [];
  const todayLeadIds = new Set<string>();

  for (const a of assignments) {
    if (!a.isRecycled && a.batchDate === todayIST) {
      todayBatch.push(a);
      todayLeadIds.add(a.leadId);
    }
  }
  todayBatch.sort((a, b) => a.slotNumber - b.slotNumber);

  // Deduplicate carry-over by leadId (keeping latest assignment per lead)
  const carryOverByLead = new Map<string, CloserLeadAssignmentRecord>();
  const closedHistory: CloserLeadAssignmentRecord[] = [];

  const sortedOlder = assignments
    .filter((a) => !a.isRecycled && a.batchDate < todayIST)
    .sort((a, b) => b.batchDate.localeCompare(a.batchDate));

  for (const a of sortedOlder) {
    const lead = leadsMap.get(a.leadId);
    const isLeadClosed = lead?.status === 'Converted' || lead?.status === 'Lost';

    if (lead?.status === 'Converted' || a.disposition === 'CLOSED_WON') {
      closedHistory.push(a);
      continue;
    }

    if (isLeadClosed || todayLeadIds.has(a.leadId)) {
      continue;
    }

    const effectiveDisp =
      lead?.status === 'Pending Verification'
        ? 'PENDING_VERIFICATION'
        : lead?.status === 'Proposal Sent' && a.disposition === 'UNWORKED'
        ? 'PROPOSAL_SENT'
        : a.disposition;

    if (
      CARRY_OVER_DISPOSITIONS.has(effectiveDisp) &&
      !carryOverByLead.has(a.leadId)
    ) {
      carryOverByLead.set(a.leadId, a);
    }
  }

  return {
    todayBatch,
    carryOverQueue: Array.from(carryOverByLead.values()),
    closedHistory,
  };
}

export type CloserLiveStatus = 'ACTIVE' | 'AUTO_PAUSED_IDLE' | 'OFFLINE';

export type CloserTimeSummary = {
  liveStatus: CloserLiveStatus;
  activeSession: CloserWorkSessionRecord | null;
  latestAutoPausedToday: CloserWorkSessionRecord | null;
  todayMinutes: number;
  todayHours: number;
  todayTargetHours: number;
  todayProgressPct: number;
  weekMinutes: number;
  weekHours: number;
  monthMinutes: number;
  monthHours: number;
  autoPausedTodayCount: number;
  firstShiftStartByDate: Map<string, number>;
  activityBreakdownToday: Record<string, number>;
};

export function getSessionEffectiveMinutes(
  s: CloserWorkSessionRecord,
  now: Date = new Date()
): number {
  if (s.status === 'ACTIVE') {
    const elapsed = Math.round(
      (now.getTime() - new Date(s.startedAt).getTime()) / 60000
    );
    return Math.max(s.durationMinutes || 0, Math.max(1, elapsed));
  }
  return Math.max(0, s.durationMinutes || 0);
}

export function computeCloserTimeSummary(
  closerId: string,
  allSessions: CloserWorkSessionRecord[],
  now: Date = new Date()
): CloserTimeSummary {
  const todayIST = toIstDateKey(now);
  const weekStartIST = getIsoWeekStartKey(todayIST);
  const monthPrefix = todayIST.slice(0, 7);

  const mine = allSessions
    .filter((s) => s.employeeId === closerId)
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt));

  const activeSession = mine.find((s) => s.status === 'ACTIVE') || null;
  const latestAutoPausedToday =
    mine.find(
      (s) => s.status === 'AUTO_PAUSED_IDLE' && s.sessionDate === todayIST
    ) || null;

  let liveStatus: CloserLiveStatus = 'OFFLINE';
  if (activeSession) {
    liveStatus = 'ACTIVE';
  } else if (latestAutoPausedToday) {
    // Only show AUTO_PAUSED_IDLE if the latest session today was auto-paused (not subsequently completed)
    const latestToday = mine.find((s) => s.sessionDate === todayIST);
    if (latestToday?.status === 'AUTO_PAUSED_IDLE') {
      liveStatus = 'AUTO_PAUSED_IDLE';
    }
  }

  let todayMinutes = 0;
  let weekMinutes = 0;
  let monthMinutes = 0;
  let autoPausedTodayCount = 0;
  const firstShiftStartByDate = new Map<string, number>();
  const activityBreakdownToday: Record<string, number> = {};

  for (const s of mine) {
    const startMs = new Date(s.startedAt).getTime();
    const existingFirst = firstShiftStartByDate.get(s.sessionDate);
    if (existingFirst === undefined || startMs < existingFirst) {
      firstShiftStartByDate.set(s.sessionDate, startMs);
    }

    if (s.sessionDate === todayIST && s.status === 'AUTO_PAUSED_IDLE') {
      autoPausedTodayCount += 1;
    }

    // Count verified sessions + currently active sessions toward tracked hours
    const countable =
      s.status === 'ACTIVE' ||
      (s.verifiedBySupervisor &&
        (s.status === 'COMPLETED' || s.status === 'AUTO_PAUSED_IDLE'));
    if (!countable) continue;

    const mins = getSessionEffectiveMinutes(s, now);
    if (s.sessionDate === todayIST) {
      todayMinutes += mins;
      activityBreakdownToday[s.activityType] =
        (activityBreakdownToday[s.activityType] || 0) + mins;
    }
    if (s.sessionDate >= weekStartIST && s.sessionDate <= todayIST) {
      weekMinutes += mins;
    }
    if (s.sessionDate.startsWith(monthPrefix)) {
      monthMinutes += mins;
    }
  }

  const todayHours = Math.round((todayMinutes / 60) * 10) / 10;
  const weekHours = Math.round((weekMinutes / 60) * 10) / 10;
  const monthHours = Math.round((monthMinutes / 60) * 10) / 10;
  const todayProgressPct = Math.min(
    100,
    Math.round((todayMinutes / CLOSER_CONSTANTS.DAILY_MINUTES_TARGET) * 100)
  );

  return {
    liveStatus,
    activeSession,
    latestAutoPausedToday,
    todayMinutes,
    todayHours,
    todayTargetHours: CLOSER_CONSTANTS.DAILY_HOURS_TARGET,
    todayProgressPct,
    weekMinutes,
    weekHours,
    monthMinutes,
    monthHours,
    autoPausedTodayCount,
    firstShiftStartByDate,
    activityBreakdownToday,
  };
}

export type CloserPerformanceScorecard = {
  closerId: string;
  todayAssigned: number;
  todayWorked: number;
  todayUnworked: number;
  carryOverActiveCount: number;
  weekAssigned: number;
  weekWorked: number;
  weekClosedWon: number;
  monthAssigned: number;
  monthWorked: number;
  monthConnected: number;
  monthProposals: number;
  monthClosedWon: number;
  monthNetRevenue: number;
  monthIncentiveInr: number;
  touchCompletionRatePct: number;
  connectRatePct: number;
  closeRatePct: number;
  avgTimeToFirstTouchMins: number | null;
  eodSubmittedToday: boolean;
  eodTodayUnworked: number;
  eodOnTimeCount: number;
  eodTotalReports: number;
  // Time Tracker Metrics (8h/day target, 1h standby)
  liveStatus: CloserLiveStatus;
  activeActivityType: string | null;
  activeTaskTitle: string | null;
  activeElapsedMins: number;
  todayMinutes: number;
  todayHours: number;
  dailyHoursTarget: number;
  dailyHoursProgressPct: number;
  weekHours: number;
  monthHours: number;
  leadsWorkedPerActiveHour: number | null;
  autoPausedTodayCount: number;
};

export function computeCloserPerformanceScorecard(
  closerId: string,
  allAssignments: CloserLeadAssignmentRecord[],
  allReports: CloserDailyReportRecord[],
  leads: Lead[],
  now: Date = new Date(),
  incentivePercent: number = CLOSER_CONSTANTS.INCENTIVE_PERCENT,
  allSessions: CloserWorkSessionRecord[] = []
): CloserPerformanceScorecard {
  const todayIST = toIstDateKey(now);
  const weekStartIST = getIsoWeekStartKey(todayIST);
  const monthPrefix = todayIST.slice(0, 7);

  const leadsMap = new Map<string, Lead>(leads.map((l) => [l.leadId, l]));
  const mine = allAssignments.filter((a) => a.closerId === closerId && !a.isRecycled);
  const myReports = allReports.filter((r) => r.closerId === closerId);
  const timeSummary = computeCloserTimeSummary(closerId, allSessions, now);

  const { todayBatch, carryOverQueue } = partitionCloserQueue(mine, leadsMap, todayIST);
  const todayMetrics = computeCloserBatchMetrics(todayBatch, leadsMap);

  const weekAssignments = mine.filter(
    (a) => a.batchDate >= weekStartIST && a.batchDate <= todayIST
  );
  const weekMetrics = computeCloserBatchMetrics(weekAssignments, leadsMap);

  const monthAssignments = mine.filter((a) => a.batchDate.startsWith(monthPrefix));
  const monthMetrics = computeCloserBatchMetrics(monthAssignments, leadsMap);

  // Shift-aware Speed-to-Lead: measure from max(assignedAt, shiftStartedAt) when shift start exists for that batchDate
  const shiftAwareDelays: number[] = [];
  for (const a of monthAssignments) {
    if (!a.firstTouchedAt || !a.assignedAt) continue;
    const assignedMs = new Date(a.assignedAt).getTime();
    const shiftStartMs = timeSummary.firstShiftStartByDate.get(a.batchDate);
    const effectiveStartMs =
      shiftStartMs !== undefined ? Math.max(assignedMs, shiftStartMs) : assignedMs;
    const touchMs = new Date(a.firstTouchedAt).getTime();
    if (touchMs >= effectiveStartMs) {
      shiftAwareDelays.push(Math.round((touchMs - effectiveStartMs) / 60000));
    } else if (touchMs >= assignedMs) {
      shiftAwareDelays.push(Math.round((touchMs - assignedMs) / 60000));
    }
  }
  const shiftAwareAvgFirstTouchMins =
    shiftAwareDelays.length > 0
      ? Math.round(
          shiftAwareDelays.reduce((acc, m) => acc + m, 0) / shiftAwareDelays.length
        )
      : monthMetrics.avgTimeToFirstTouchMins;

  // Authoritative month closed deals & revenue directly from Converted leads where closerId === closerId
  const monthConvertedLeads = leads.filter((l) => {
    if (l.closerId !== closerId || l.status !== 'Converted') return false;
    const convDate = toIstDateKey(l.convertedAt ? new Date(l.convertedAt) : l.date);
    return convDate.startsWith(monthPrefix);
  });
  const weekConvertedLeads = leads.filter((l) => {
    if (l.closerId !== closerId || l.status !== 'Converted') return false;
    const convDate = toIstDateKey(l.convertedAt ? new Date(l.convertedAt) : l.date);
    return convDate >= weekStartIST && convDate <= todayIST;
  });

  const monthClosedWon = Math.max(monthMetrics.closedWonCount, monthConvertedLeads.length);
  const monthNetRevenue = Math.max(
    monthMetrics.netRevenueClosed,
    monthConvertedLeads.reduce((sum, l) => sum + getLeadNetAnnualRevenue(l), 0)
  );
  const weekClosedWon = Math.max(weekMetrics.closedWonCount, weekConvertedLeads.length);

  const touchCompletionRatePct =
    monthMetrics.assignedCount > 0
      ? Math.round((monthMetrics.workedCount / monthMetrics.assignedCount) * 100)
      : 0;
  const connectRatePct =
    monthMetrics.workedCount > 0
      ? Math.round((monthMetrics.connectedCount / monthMetrics.workedCount) * 100)
      : 0;
  const closeRatePct =
    monthMetrics.assignedCount > 0
      ? Math.round((monthClosedWon / monthMetrics.assignedCount) * 1000) / 10
      : 0;

  const leadsWorkedPerActiveHour =
    timeSummary.monthMinutes >= 15
      ? Math.round((monthMetrics.workedCount / (timeSummary.monthMinutes / 60)) * 10) / 10
      : null;

  const todayReport = myReports.find((r) => r.reportDate === todayIST);
  const monthReports = myReports.filter((r) => r.reportDate.startsWith(monthPrefix));

  const activeElapsedMins = timeSummary.activeSession
    ? getSessionEffectiveMinutes(timeSummary.activeSession, now)
    : 0;

  return {
    closerId,
    todayAssigned: todayMetrics.assignedCount,
    todayWorked: todayMetrics.workedCount,
    todayUnworked: todayMetrics.unworkedCount,
    carryOverActiveCount: carryOverQueue.length,
    weekAssigned: weekMetrics.assignedCount,
    weekWorked: weekMetrics.workedCount,
    weekClosedWon,
    monthAssigned: monthMetrics.assignedCount,
    monthWorked: monthMetrics.workedCount,
    monthConnected: monthMetrics.connectedCount,
    monthProposals: monthMetrics.proposalsSentCount,
    monthClosedWon,
    monthNetRevenue,
    monthIncentiveInr: Math.round(monthNetRevenue * (incentivePercent / 100)),
    touchCompletionRatePct,
    connectRatePct,
    closeRatePct,
    avgTimeToFirstTouchMins: shiftAwareAvgFirstTouchMins,
    eodSubmittedToday: Boolean(todayReport),
    eodTodayUnworked: todayReport ? todayReport.unworkedCount : todayMetrics.unworkedCount,
    eodOnTimeCount: monthReports.filter((r) => r.isOnTime).length,
    eodTotalReports: monthReports.length,
    liveStatus: timeSummary.liveStatus,
    activeActivityType: timeSummary.activeSession?.activityType || null,
    activeTaskTitle: timeSummary.activeSession?.taskTitle || null,
    activeElapsedMins,
    todayMinutes: timeSummary.todayMinutes,
    todayHours: timeSummary.todayHours,
    dailyHoursTarget: timeSummary.todayTargetHours,
    dailyHoursProgressPct: timeSummary.todayProgressPct,
    weekHours: timeSummary.weekHours,
    monthHours: timeSummary.monthHours,
    leadsWorkedPerActiveHour,
    autoPausedTodayCount: timeSummary.autoPausedTodayCount,
  };
}

/**
 * Smart-Fill priority scorer for COO's 1-click "Fill Remaining to 10" action.
 * Prioritizes: Proposal Sent > COO Verified Demo > Has Phone > Higher Modular Value > Recency.
 */
export function selectSmartFillLeads(eligibleLeads: Lead[], count: number): Lead[] {
  if (count <= 0) return [];
  const scored = eligibleLeads.map((lead) => {
    let score = 0;
    if (lead.status === 'Proposal Sent') score += 50;
    else if (lead.status === 'Lead Captured') score += 20;

    if ((lead.customFields as any)?.cooDemoVerified) score += 25;
    if (isLeadVerifiedDemo(lead)) score += 15;
    if (lead.phone && lead.phone.trim().length >= 7) score += 20;
    if ((lead.customFields as any)?.netAnnualRevenue > 0) score += 10;
    if (lead.notes && lead.notes.trim().length > 20) score += 5;

    return { lead, score };
  });

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return new Date(b.lead.createdAt).getTime() - new Date(a.lead.createdAt).getTime();
  });

  return scored.slice(0, count).map((s) => s.lead);
}

export type CloserDailyQuotaRow = {
  closerId: string;
  closerName: string;
  closerEmail: string;
  dispatchedToday: number;
  quota: number;
  remaining: number;
  leadIdsToday: string[];
  assignments: CloserLeadAssignmentRecord[];
};

export type CloserDailyQuotaSummary = {
  batchDate: string;
  quotaPerCloser: number;
  closers: CloserDailyQuotaRow[];
  totalDispatchedToday: number;
  totalQuota: number;
  totalRemaining: number;
};

/**
 * Computes per-Closer and aggregate daily dispatch quota usage for a given IST batch date.
 */
export function computeCloserDailyQuotaSummary(
  employees: Pick<Employee, 'id' | 'name' | 'email' | 'role'>[],
  assignments: CloserLeadAssignmentRecord[],
  batchDate: string = toIstDateKey(new Date())
): CloserDailyQuotaSummary {
  const closers = employees.filter((e) => e.role === 'Closer');
  const todayActive = assignments.filter(
    (a) => a.batchDate === batchDate && !a.isRecycled
  );

  const rows: CloserDailyQuotaRow[] = closers.map((c) => {
    const mine = todayActive
      .filter((a) => a.closerId === c.id)
      .sort((a, b) => a.slotNumber - b.slotNumber);
    const dispatchedToday = mine.length;
    const remaining = Math.max(0, CLOSER_CONSTANTS.DAILY_LEAD_QUOTA - dispatchedToday);
    return {
      closerId: c.id,
      closerName: c.name,
      closerEmail: c.email,
      dispatchedToday,
      quota: CLOSER_CONSTANTS.DAILY_LEAD_QUOTA,
      remaining,
      leadIdsToday: mine.map((a) => a.leadId),
      assignments: mine,
    };
  });

  const totalDispatchedToday = rows.reduce((sum, r) => sum + r.dispatchedToday, 0);
  const totalQuota = rows.length * CLOSER_CONSTANTS.DAILY_LEAD_QUOTA;
  const totalRemaining = Math.max(0, totalQuota - totalDispatchedToday);

  return {
    batchDate,
    quotaPerCloser: CLOSER_CONSTANTS.DAILY_LEAD_QUOTA,
    closers: rows,
    totalDispatchedToday,
    totalQuota,
    totalRemaining,
  };
}

export type CooCloserDailyAuditRow = {
  date: string;
  cooDispatched: number;
  managerDispatched: number;
  totalDispatched: number;
  quotaTarget: number;
  worked: number;
  unworked: number;
  closedWon: number;
  eodSubmitted: number;
  eodOnTime: number;
  cooReviewed: number;
  avgReviewLagHours: number | null;
  flags: string[];
};

export type CooCloserCoachingPair = {
  reportId: string;
  reportDate: string;
  closerId: string;
  closerName: string;
  submittedAt: string;
  isOnTime: boolean;
  workedCount: number;
  assignedCount: number;
  unworkedCount: number;
  supportNeededFromCoo: string;
  winsSummary: string;
  topObjections: string;
  cooReviewed: boolean;
  reviewerName: string | null;
  reviewerRole: string | null;
  cooReviewedAt: string | null;
  cooRating: string | null;
  cooFeedback: string | null;
  reviewLagHours: number | null;
};

export type CooCloserOversightSummary = {
  todayIST: string;
  todayQuotaDispatched: number;
  todayQuotaTarget: number;
  todayQuotaRemaining: number;
  todayCooDispatched: number;
  todayManagerDispatched: number;
  todayCloserWorked: number;
  todayCloserUnworked: number;
  totalDispatchedByCoo: number;
  totalDispatchedByManager: number;
  totalActiveAssignments: number;
  overallTouchRatePct: number;
  avgFirstTouchMins: number | null;
  totalEodReports: number;
  eodOnTimeCount: number;
  cooReviewedCount: number;
  pendingCooReviewCount: number;
  avgCooReviewLagHours: number | null;
  ratingsBreakdown: {
    EXCEEDS: number;
    MEETS: number;
    NEEDS_COACHING: number;
  };
  jointClosedWonCount: number;
  jointNetRevenueInr: number;
  dailyLedger: CooCloserDailyAuditRow[];
  coachingLoop: CooCloserCoachingPair[];
};

/**
 * Pure analytics aggregator for Primary Manager (metachasm@gmail.com) monitoring
 * the COO ↔ Closer relationship, daily quota adherence, coaching responsiveness, and joint pipeline outcomes.
 */
export function computeCooCloserOversightSummary(params: {
  employees: Pick<Employee, 'id' | 'name' | 'email' | 'role'>[];
  leads: Lead[];
  assignments: CloserLeadAssignmentRecord[];
  dailyReports: CloserDailyReportRecord[];
  auditLogs?: AuditLog[];
  now?: Date;
}): CooCloserOversightSummary {
  const { employees, leads, assignments, dailyReports } = params;
  const now = params.now || new Date();
  const todayIST = toIstDateKey(now);

  const empMap = new Map(employees.map((e) => [e.id, e]));
  const leadsMap = new Map(leads.map((l) => [l.leadId, l]));
  const closers = employees.filter((e) => e.role === 'Closer');
  const closerIds = new Set(closers.map((c) => c.id));
  const cooIds = new Set(employees.filter((e) => e.role === 'COO').map((e) => e.id));

  const activeAssignments = assignments.filter((a) => !a.isRecycled);
  const todayAssignments = activeAssignments.filter((a) => a.batchDate === todayIST);

  const todayCooDispatched = todayAssignments.filter((a) => cooIds.has(a.assignedById)).length;
  const todayManagerDispatched = todayAssignments.length - todayCooDispatched;
  const todayQuotaTarget = closers.length * CLOSER_CONSTANTS.DAILY_LEAD_QUOTA;
  const todayQuotaDispatched = todayAssignments.length;
  const todayQuotaRemaining = Math.max(0, todayQuotaTarget - todayQuotaDispatched);

  const todayBatchMetrics = computeCloserBatchMetrics(todayAssignments, leadsMap);
  const overallMetrics = computeCloserBatchMetrics(activeAssignments, leadsMap);

  const totalDispatchedByCoo = activeAssignments.filter((a) => cooIds.has(a.assignedById)).length;
  const totalDispatchedByManager = activeAssignments.length - totalDispatchedByCoo;

  const overallTouchRatePct =
    overallMetrics.assignedCount > 0
      ? Math.round((overallMetrics.workedCount / overallMetrics.assignedCount) * 100)
      : 0;

  // Joint closed won deals attributed to Closers
  const closerConvertedLeads = leads.filter(
    (l) => l.status === 'Converted' && l.closerId && closerIds.has(l.closerId)
  );
  const jointClosedWonCount = Math.max(overallMetrics.closedWonCount, closerConvertedLeads.length);
  const jointNetRevenueInr = Math.max(
    overallMetrics.netRevenueClosed,
    closerConvertedLeads.reduce((sum, l) => sum + getLeadNetAnnualRevenue(l), 0)
  );

  // EOD review turnaround & ratings breakdown
  const reviewLags: number[] = [];
  const ratingsBreakdown = { EXCEEDS: 0, MEETS: 0, NEEDS_COACHING: 0 };
  let cooReviewedCount = 0;
  let eodOnTimeCount = 0;

  const coachingLoop: CooCloserCoachingPair[] = [...dailyReports]
    .sort((a, b) => b.reportDate.localeCompare(a.reportDate))
    .map((r) => {
      if (r.isOnTime) eodOnTimeCount += 1;
      if (r.cooReviewed) cooReviewedCount += 1;
      if (r.cooRating === 'EXCEEDS') ratingsBreakdown.EXCEEDS += 1;
      else if (r.cooRating === 'MEETS') ratingsBreakdown.MEETS += 1;
      else if (r.cooRating === 'NEEDS_COACHING') ratingsBreakdown.NEEDS_COACHING += 1;

      let lagHours: number | null = null;
      if (r.cooReviewed && r.cooReviewedAt && r.submittedAt) {
        const diffMs =
          new Date(r.cooReviewedAt).getTime() - new Date(r.submittedAt).getTime();
        if (diffMs >= 0) {
          lagHours = Math.round((diffMs / 3600000) * 10) / 10;
          reviewLags.push(lagHours);
        }
      }

      const closer = empMap.get(r.closerId);
      const reviewer = r.cooReviewedById ? empMap.get(r.cooReviewedById) : null;

      return {
        reportId: r.id,
        reportDate: r.reportDate,
        closerId: r.closerId,
        closerName: closer?.name || 'Closer',
        submittedAt: r.submittedAt,
        isOnTime: r.isOnTime,
        workedCount: r.workedCount,
        assignedCount: r.assignedCount,
        unworkedCount: r.unworkedCount,
        supportNeededFromCoo: r.supportNeededFromCoo || '',
        winsSummary: r.winsSummary || '',
        topObjections: r.topObjections || '',
        cooReviewed: r.cooReviewed,
        reviewerName: reviewer?.name || null,
        reviewerRole: reviewer?.role || null,
        cooReviewedAt: r.cooReviewedAt || null,
        cooRating: (r.cooRating as string) || null,
        cooFeedback: r.cooFeedback || null,
        reviewLagHours: lagHours,
      };
    });

  const avgCooReviewLagHours =
    reviewLags.length > 0
      ? Math.round((reviewLags.reduce((a, b) => a + b, 0) / reviewLags.length) * 10) / 10
      : null;

  // Daily Ledger across all dates present in assignments or reports (plus todayIST)
  const dateSet = new Set<string>([todayIST]);
  for (const a of activeAssignments) dateSet.add(a.batchDate);
  for (const r of dailyReports) dateSet.add(r.reportDate);

  const dailyLedger: CooCloserDailyAuditRow[] = Array.from(dateSet)
    .sort((a, b) => b.localeCompare(a))
    .slice(0, 14)
    .map((date) => {
      const dayAssns = activeAssignments.filter((a) => a.batchDate === date);
      const dayMetrics = computeCloserBatchMetrics(dayAssns, leadsMap);
      const cooDisp = dayAssns.filter((a) => cooIds.has(a.assignedById)).length;
      const mgrDisp = dayAssns.length - cooDisp;
      const dayReports = dailyReports.filter((r) => r.reportDate === date);
      const dayReviewed = dayReports.filter((r) => r.cooReviewed);
      const dayLags = dayReviewed
        .map((r) => {
          if (!r.cooReviewedAt || !r.submittedAt) return null;
          const diff = new Date(r.cooReviewedAt).getTime() - new Date(r.submittedAt).getTime();
          return diff >= 0 ? Math.round((diff / 3600000) * 10) / 10 : null;
        })
        .filter((x): x is number => x !== null);

      const flags: string[] = [];
      if (todayQuotaTarget > 0 && dayAssns.length > 0 && dayAssns.length < todayQuotaTarget) {
        flags.push(`Quota ${dayAssns.length}/${todayQuotaTarget}`);
      }
      if (dayMetrics.unworkedCount > 0) {
        flags.push(`${dayMetrics.unworkedCount} Unworked`);
      }
      if (dayReports.length > 0 && dayReviewed.length < dayReports.length) {
        flags.push('COO Review Pending');
      }
      if (dayAssns.length > 0 && dayReports.length === 0 && date < todayIST) {
        flags.push('EOD Missing');
      }

      return {
        date,
        cooDispatched: cooDisp,
        managerDispatched: mgrDisp,
        totalDispatched: dayAssns.length,
        quotaTarget: todayQuotaTarget,
        worked: dayMetrics.workedCount,
        unworked: dayMetrics.unworkedCount,
        closedWon: dayMetrics.closedWonCount,
        eodSubmitted: dayReports.length,
        eodOnTime: dayReports.filter((r) => r.isOnTime).length,
        cooReviewed: dayReviewed.length,
        avgReviewLagHours:
          dayLags.length > 0
            ? Math.round((dayLags.reduce((a, b) => a + b, 0) / dayLags.length) * 10) / 10
            : null,
        flags,
      };
    });

  return {
    todayIST,
    todayQuotaDispatched,
    todayQuotaTarget,
    todayQuotaRemaining,
    todayCooDispatched,
    todayManagerDispatched,
    todayCloserWorked: todayBatchMetrics.workedCount,
    todayCloserUnworked: todayBatchMetrics.unworkedCount,
    totalDispatchedByCoo,
    totalDispatchedByManager,
    totalActiveAssignments: activeAssignments.length,
    overallTouchRatePct,
    avgFirstTouchMins: overallMetrics.avgTimeToFirstTouchMins,
    totalEodReports: dailyReports.length,
    eodOnTimeCount,
    cooReviewedCount,
    pendingCooReviewCount: Math.max(0, dailyReports.length - cooReviewedCount),
    avgCooReviewLagHours,
    ratingsBreakdown,
    jointClosedWonCount,
    jointNetRevenueInr,
    dailyLedger,
    coachingLoop,
  };
}

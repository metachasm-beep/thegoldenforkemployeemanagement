import { Employee, Lead } from '@/types';
import { getLeadNetAnnualRevenue, isLeadVerifiedDemo } from './compensation';
import { toIstDateKey } from './hiringMetrics';

export const KRAFTSHALA_ROLE = 'Kraftshala Student' as const;

export const KRAFTSHALA_CONSTANTS = {
  ROLE: KRAFTSHALA_ROLE,
  PARTNER_ORG: 'Kraftshala',
  DEFAULT_DURATION_WEEKS: 4,
  DEFAULT_DURATION_DAYS: 28,
  BASE_SALARY_INR: 0,
  PROBATION_SALARY_INR: 0,
  INCENTIVE_PERCENT: 10, // 10% of closed sales (Net Annual Revenue)
  INCENTIVE_RATE: 0.1,
  DEFAULT_TARGET: 5,
} as const;

const DAY_MS = 24 * 60 * 60 * 1000;

export function addDaysToIstDateKey(dateKey: string, days: number): string {
  const clean = toIstDateKey(dateKey);
  const [y, m, d] = clean.split('-').map(Number);
  const utc = Date.UTC(y, (m || 1) - 1, d || 1) + days * DAY_MS;
  const dt = new Date(utc);
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(
    dt.getUTCDate()
  ).padStart(2, '0')}`;
}

export function diffDaysBetweenDateKeys(startKey: string, endKey: string): number {
  const [sy, sm, sd] = toIstDateKey(startKey).split('-').map(Number);
  const [ey, em, ed] = toIstDateKey(endKey).split('-').map(Number);
  const startUtc = Date.UTC(sy, (sm || 1) - 1, sd || 1);
  const endUtc = Date.UTC(ey, (em || 1) - 1, ed || 1);
  return Math.round((endUtc - startUtc) / DAY_MS);
}

/**
 * Returns true if the employee currently holds the Kraftshala Student project role.
 */
export function isKraftshalaEmployee(
  emp?: { role?: string | null; customFields?: Record<string, any> | null } | null
): boolean {
  if (!emp) return false;
  const role = String(emp.role || '').trim().toLowerCase();
  if (role === KRAFTSHALA_ROLE.toLowerCase() || role.includes('kraftshala')) {
    return true;
  }
  const cf = (emp.customFields as Record<string, any>) || {};
  return (
    cf.isPartnerStudent === true &&
    String(cf.partnerOrg || '').trim().toLowerCase() === 'kraftshala'
  );
}

/**
 * Returns true if an employee or CREATE_EMPLOYEE audit payload must be excluded
 * from HR hiring counts (Daily / Weekly / Monthly 30-hire aim / Yearly).
 *
 * Covers:
 * 1. Current Kraftshala Students
 * 2. Any employee explicitly flagged `excludeFromHrHiring: true`
 * 3. Kraftshala Students later converted to an official role (`convertedFromPartner === 'Kraftshala'`)
 */
export function isExcludedFromHrHiring(
  record?: {
    role?: string | null;
    customFields?: Record<string, any> | null;
    excludeFromHrHiring?: boolean;
    isPartnerStudent?: boolean;
    partnerOrg?: string | null;
    convertedFromPartner?: string | null;
  } | null
): boolean {
  if (!record) return false;
  if (isKraftshalaEmployee(record)) return true;
  if (record.excludeFromHrHiring === true || record.isPartnerStudent === true) return true;
  if (String(record.partnerOrg || '').trim().toLowerCase() === 'kraftshala') return true;
  if (String(record.convertedFromPartner || '').trim().toLowerCase() === 'kraftshala') return true;

  const cf = (record.customFields as Record<string, any>) || {};
  if (cf.excludeFromHrHiring === true || cf.isPartnerStudent === true) return true;
  if (String(cf.partnerOrg || '').trim().toLowerCase() === 'kraftshala') return true;
  if (String(cf.convertedFromPartner || '').trim().toLowerCase() === 'kraftshala') return true;

  return false;
}

export type KraftshalaMeta = {
  partnerOrg: string;
  cohortName: string;
  projectStartDate: string;
  projectEndDate: string;
  mentorContact: string;
  durationWeeks: number;
};

export function getKraftshalaMeta(emp: {
  startDate?: string | null;
  customFields?: Record<string, any> | null;
}): KraftshalaMeta {
  const cf = (emp.customFields as Record<string, any>) || {};
  const projectStartDate = toIstDateKey(
    cf.projectStartDate || emp.startDate || toIstDateKey(new Date())
  );
  const projectEndDate = cf.projectEndDate
    ? toIstDateKey(cf.projectEndDate)
    : addDaysToIstDateKey(projectStartDate, KRAFTSHALA_CONSTANTS.DEFAULT_DURATION_DAYS);
  const spanDays = Math.max(1, diffDaysBetweenDateKeys(projectStartDate, projectEndDate));
  const durationWeeks = Math.max(1, Math.round(spanDays / 7));

  return {
    partnerOrg: String(cf.partnerOrg || KRAFTSHALA_CONSTANTS.PARTNER_ORG),
    cohortName: String(cf.cohortName || 'Kraftshala Project Cohort').trim(),
    projectStartDate,
    projectEndDate,
    mentorContact: String(cf.mentorContact || '').trim(),
    durationWeeks,
  };
}

export type KraftshalaSprintProgress = {
  totalDays: number;
  elapsedDays: number;
  remainingDays: number;
  currentWeek: number;
  totalWeeks: number;
  progressPct: number;
  isTermElapsed: boolean;
  statusLabel: string;
};

export function computeKraftshalaSprintProgress(
  projectStartDate: string,
  projectEndDate: string,
  todayIST: string = toIstDateKey(new Date())
): KraftshalaSprintProgress {
  const totalDays = Math.max(1, diffDaysBetweenDateKeys(projectStartDate, projectEndDate));
  const rawElapsed = diffDaysBetweenDateKeys(projectStartDate, todayIST) + 1;
  const elapsedDays = Math.max(0, Math.min(totalDays, rawElapsed));
  const remainingDays = Math.max(0, diffDaysBetweenDateKeys(todayIST, projectEndDate));
  const totalWeeks = Math.max(1, Math.round(totalDays / 7));
  const currentWeek = Math.min(totalWeeks, Math.max(1, Math.ceil(Math.max(1, rawElapsed) / 7)));
  const isTermElapsed = diffDaysBetweenDateKeys(todayIST, projectEndDate) < 0;
  const progressPct = Math.min(100, Math.max(0, Math.round((elapsedDays / totalDays) * 100)));

  const statusLabel = isTermElapsed
    ? `${totalWeeks}-Week Project Term Elapsed (Active until offboarded)`
    : remainingDays === 0
    ? `Final Day (Week ${currentWeek} of ${totalWeeks})`
    : `Week ${currentWeek} of ${totalWeeks} • ${remainingDays} day${remainingDays === 1 ? '' : 's'} left`;

  return {
    totalDays,
    elapsedDays,
    remainingDays,
    currentWeek,
    totalWeeks,
    progressPct,
    isTermElapsed,
    statusLabel,
  };
}

/**
 * Kraftshala Student Compensation Engine:
 * - Base Salary: ₹0 (project student)
 * - Incentive: 10% (or configured commissionRate%) of closed sales (settled Net Annual Revenue)
 * - No probation relegation or automatic termination trigger
 */
export function calculateKraftshalaCompensation(params: {
  incentivePercent?: number;
  netRevenueClosed: number;
  conversions: number;
}) {
  const rawPct =
    params.incentivePercent && params.incentivePercent > 0 && params.incentivePercent <= 100
      ? params.incentivePercent
      : KRAFTSHALA_CONSTANTS.INCENTIVE_PERCENT;
  const incentiveRate = rawPct / 100;
  const netRev = Math.max(0, params.netRevenueClosed);
  const incentivePayout = Math.round(netRev * incentiveRate);
  const grossPayout = incentivePayout;
  const tdsDeduction = 0;
  const totalPayout = grossPayout;

  const tierStatusLabel =
    params.conversions > 0
      ? `Kraftshala Project • ${rawPct}% Sales Incentive (${params.conversions} Closed • ₹${netRev.toLocaleString(
          'en-IN'
        )} Net)`
      : `Kraftshala Project (4-Wk Sprint) • ${rawPct}% of Closed Sales`;

  return {
    basePayout: 0,
    incentivePayout,
    incentivePercent: rawPct,
    grossPayout,
    tdsDeduction,
    totalPayout,
    tierStatusLabel,
    willTerminate: false,
  };
}

export type ParsedKraftshalaStudentInput = {
  name: string;
  email: string;
  phone: string;
};

/**
 * Parses bulk student rows pasted as CSV, TSV, or comma/semicolon-separated lines:
 *   "Aarav Sharma, aarav@gmail.com, 9876543210"
 *   "Aarav Sharma\taarav@gmail.com\t+91 98765 43210"
 * Automatically skips header rows ("name, email, phone").
 */
export function parseKraftshalaBulkInput(rawText: string): {
  valid: ParsedKraftshalaStudentInput[];
  invalid: { lineNumber: number; raw: string; reason: string }[];
} {
  const lines = rawText.split(/\r?\n/);
  const valid: ParsedKraftshalaStudentInput[] = [];
  const invalid: { lineNumber: number; raw: string; reason: string }[] = [];
  const seenEmails = new Set<string>();

  lines.forEach((rawLine, idx) => {
    const trimmed = rawLine.trim();
    if (!trimmed) return;

    const parts = trimmed
      .split(/[\t,;]+/)
      .map((p) => p.trim().replace(/^["']|["']$/g, ''))
      .filter(Boolean);

    // Skip common header rows
    if (
      idx === 0 &&
      parts.some((p) => p.toLowerCase() === 'email') &&
      parts.some((p) => p.toLowerCase().includes('name'))
    ) {
      return;
    }

    const emailIdx = parts.findIndex((p) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p));
    if (emailIdx === -1) {
      invalid.push({
        lineNumber: idx + 1,
        raw: trimmed,
        reason: 'Missing or invalid email address',
      });
      return;
    }

    const email = parts[emailIdx].toLowerCase();
    if (seenEmails.has(email)) {
      invalid.push({
        lineNumber: idx + 1,
        raw: trimmed,
        reason: 'Duplicate email in pasted batch',
      });
      return;
    }

    const remaining = parts.filter((_, i) => i !== emailIdx);
    let name = '';
    let phone = '';

    for (const token of remaining) {
      const digits = token.replace(/\D/g, '');
      if (!phone && digits.length >= 7 && digits.length <= 15 && /^[\d+\s()-]+$/.test(token)) {
        phone = token;
      } else if (!name) {
        name = token;
      } else if (!phone) {
        phone = token;
      }
    }

    if (!name) {
      name = email.split('@')[0].replace(/[._-]+/g, ' ').trim();
    }

    seenEmails.add(email);
    valid.push({ name, email, phone });
  });

  return { valid, invalid };
}

export type KraftshalaStudentScorecardRow = {
  employeeId: string;
  name: string;
  email: string;
  phone: string;
  cohortName: string;
  projectStartDate: string;
  projectEndDate: string;
  leadsLogged: number;
  withPhoneCount: number;
  contactCompletenessPct: number;
  verifiedDemos: number;
  proposalsSent: number;
  directConversions: number;
  closerAssistedConversions: number;
  totalSourcedConversions: number;
  directClosedRevenue: number;
  incentivePercent: number;
  incentiveEarned: number;
  pipelineValue: number;
  lastLogin: string | null;
};

export function buildKraftshalaCohortScorecard(
  students: Employee[],
  leads: Lead[]
): KraftshalaStudentScorecardRow[] {
  return students
    .filter((s) => isKraftshalaEmployee(s))
    .map((student) => {
      const meta = getKraftshalaMeta(student);
      const cf = (student.customFields as Record<string, any>) || {};
      const phone = String(cf.phone || cf.phoneNumber || cf.mobile || '').trim();
      const sourcedLeads = leads.filter((l) => l.employeeId === student.id);
      const withPhoneCount = sourcedLeads.filter(
        (l) => Boolean(l.phone && l.phone.trim().length >= 7)
      ).length;
      const verifiedDemos = sourcedLeads.filter((l) => isLeadVerifiedDemo(l)).length;
      const proposalsSent = sourcedLeads.filter((l) => l.status === 'Proposal Sent').length;

      const directConverted = sourcedLeads.filter(
        (l) => l.status === 'Converted' && !l.closerId
      );
      const closerAssisted = sourcedLeads.filter(
        (l) => l.status === 'Converted' && Boolean(l.closerId)
      );

      const directClosedRevenue = directConverted.reduce(
        (sum, l) => sum + getLeadNetAnnualRevenue(l),
        0
      );
      const pipelineValue = sourcedLeads
        .filter((l) => l.status !== 'Lost')
        .reduce((sum, l) => sum + getLeadNetAnnualRevenue(l), 0);

      const comp = calculateKraftshalaCompensation({
        incentivePercent: student.commissionRate || KRAFTSHALA_CONSTANTS.INCENTIVE_PERCENT,
        netRevenueClosed: directClosedRevenue,
        conversions: directConverted.length,
      });

      return {
        employeeId: student.id,
        name: student.name,
        email: student.email,
        phone,
        cohortName: meta.cohortName,
        projectStartDate: meta.projectStartDate,
        projectEndDate: meta.projectEndDate,
        leadsLogged: sourcedLeads.length,
        withPhoneCount,
        contactCompletenessPct:
          sourcedLeads.length > 0
            ? Math.round((withPhoneCount / sourcedLeads.length) * 100)
            : 0,
        verifiedDemos,
        proposalsSent,
        directConversions: directConverted.length,
        closerAssistedConversions: closerAssisted.length,
        totalSourcedConversions: directConverted.length + closerAssisted.length,
        directClosedRevenue,
        incentivePercent: comp.incentivePercent,
        incentiveEarned: comp.incentivePayout,
        pipelineValue,
        lastLogin: student.lastLogin || null,
      };
    })
    .sort((a, b) => {
      if (b.directConversions !== a.directConversions) {
        return b.directConversions - a.directConversions;
      }
      if (b.leadsLogged !== a.leadsLogged) {
        return b.leadsLogged - a.leadsLogged;
      }
      return a.name.localeCompare(b.name);
    });
}

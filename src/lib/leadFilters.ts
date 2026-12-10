import {
  CloserLeadAssignmentRecord,
  CustomFieldDefinition,
  Employee,
  Lead,
} from '@/types';
import { getLeadNetAnnualRevenue, isLeadVerifiedDemo } from './compensation';
import { toIstDateKey } from './hiringMetrics';
import { isKraftshalaEmployee } from './kraftshala';

export const LEAD_STAGES = [
  'Lead Captured',
  'Proposal Sent',
  'Pending Verification',
  'Converted',
  'Lost',
] as const;

export type LeadSortOption =
  | 'createdAt_desc'
  | 'createdAt_asc'
  | 'revenue_desc'
  | 'revenue_asc'
  | 'followUp_asc'
  | 'name_asc'
  | 'name_desc'
  | 'stage_asc'
  | 'creator_asc';

export const LEAD_SORT_OPTIONS: { value: LeadSortOption; label: string }[] = [
  { value: 'createdAt_desc', label: 'Logged At: Newest First' },
  { value: 'createdAt_asc', label: 'Logged At: Oldest First' },
  { value: 'revenue_desc', label: 'Deal Value: High → Low' },
  { value: 'revenue_asc', label: 'Deal Value: Low → High' },
  { value: 'followUp_asc', label: 'Follow-Up Date: Soonest' },
  { value: 'name_asc', label: 'Lead Name: A → Z' },
  { value: 'name_desc', label: 'Lead Name: Z → A' },
  { value: 'stage_asc', label: 'Pipeline Stage' },
  { value: 'creator_asc', label: 'Creator / Executive: A → Z' },
];

export type DatePreset =
  | 'all'
  | 'today'
  | 'yesterday'
  | 'last_7d'
  | 'last_30d'
  | 'this_month'
  | 'last_month'
  | 'custom';

export type FollowUpFilter =
  | 'all'
  | 'overdue'
  | 'today'
  | 'upcoming'
  | 'has_followup'
  | 'no_followup'
  | 'stagnant';

export type DemoVerificationFilter =
  | 'all'
  | 'coo_verified'
  | 'needs_coo_verify'
  | 'live_demo'
  | 'free_trial'
  | 'upsell';

export type ContactQualityFilter =
  | 'all'
  | 'has_phone'
  | 'missing_phone'
  | 'has_email'
  | 'has_linkedin'
  | 'has_notes'
  | 'has_objections'
  | 'has_next_action';

export type CreatorStatusFilter = 'all' | 'active' | 'former' | 'kraftshala' | 'core_staff';

export type LeadFilterState = {
  search: string;
  stages: string[]; // empty = all stages
  employeeId: string; // 'all' or specific employeeId
  creatorStatus: CreatorStatusFilter;
  closerFilter: string; // 'all' | 'unassigned' | 'any_assigned' | 'dispatched_today' | <closerId>
  datePreset: DatePreset;
  dateFrom: string; // YYYY-MM-DD (IST)
  dateTo: string; // YYYY-MM-DD (IST)
  followUpStatus: FollowUpFilter;
  demoStatus: DemoVerificationFilter;
  contactFilter: ContactQualityFilter;
  pricingRegion: string; // 'all' | 'india' | 'europe' | 'north_america'
  billingModel: string; // 'all' | 'annual_modular' | 'monthly_2999' | 'payg_2_percent'
  moduleCode: string; // 'all' | module code
  minRevenue: string;
  maxRevenue: string;
  hasPricingOnly: boolean;
  customFieldFilters: Record<string, string>;
  sortBy: LeadSortOption;
};

export const DEFAULT_LEAD_FILTERS: LeadFilterState = {
  search: '',
  stages: [],
  employeeId: 'all',
  creatorStatus: 'all',
  closerFilter: 'all',
  datePreset: 'all',
  dateFrom: '',
  dateTo: '',
  followUpStatus: 'all',
  demoStatus: 'all',
  contactFilter: 'all',
  pricingRegion: 'all',
  billingModel: 'all',
  moduleCode: 'all',
  minRevenue: '',
  maxRevenue: '',
  hasPricingOnly: false,
  customFieldFilters: {},
  sortBy: 'createdAt_desc',
};

export type LeadFilterContext = {
  employees: Employee[];
  todayCloserAssignments?: CloserLeadAssignmentRecord[];
  customFieldDefs?: CustomFieldDefinition[];
  now?: Date;
};

const DAY_MS = 24 * 60 * 60 * 1000;

function shiftIstDateKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const utc = Date.UTC(y, (m || 1) - 1, d || 1) + deltaDays * DAY_MS;
  const dt = new Date(utc);
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(
    dt.getUTCDate()
  ).padStart(2, '0')}`;
}

function getPreviousMonthPrefix(todayIST: string): string {
  const [y, m] = todayIST.split('-').map(Number);
  const prevMonth = m === 1 ? 12 : m - 1;
  const prevYear = m === 1 ? y - 1 : y;
  return `${prevYear}-${String(prevMonth).padStart(2, '0')}`;
}

export function getLeadCreatorName(lead: Lead, empMap: Map<string, Employee>): string {
  return (
    empMap.get(lead.employeeId)?.name ||
    (lead.customFields as any)?.createdByName ||
    'Unassigned'
  );
}

export function getLeadTimestampMs(lead: Lead): number {
  const raw = lead.createdAt || lead.date;
  const t = new Date(raw).getTime();
  return Number.isNaN(t) ? 0 : t;
}

export function filterAndSortLeads(
  leads: Lead[],
  filters: LeadFilterState,
  context: LeadFilterContext
): Lead[] {
  const now = context.now || new Date();
  const todayIST = toIstDateKey(now);
  const yesterdayIST = shiftIstDateKey(todayIST, -1);
  const last7StartIST = shiftIstDateKey(todayIST, -6);
  const last30StartIST = shiftIstDateKey(todayIST, -29);
  const thisMonthPrefix = todayIST.slice(0, 7);
  const lastMonthPrefix = getPreviousMonthPrefix(todayIST);

  const empMap = new Map<string, Employee>(context.employees.map((e) => [e.id, e]));
  const dispatchedTodayLeadIds = new Set(
    (context.todayCloserAssignments || [])
      .filter((a) => !a.isRecycled && a.batchDate === todayIST)
      .map((a) => a.leadId)
  );

  const q = filters.search.trim().toLowerCase();
  const minRevNum =
    filters.minRevenue.trim() !== '' && !Number.isNaN(Number(filters.minRevenue))
      ? Number(filters.minRevenue)
      : null;
  const maxRevNum =
    filters.maxRevenue.trim() !== '' && !Number.isNaN(Number(filters.maxRevenue))
      ? Number(filters.maxRevenue)
      : null;

  const activeCustomEntries = Object.entries(filters.customFieldFilters || {}).filter(
    ([, v]) => String(v || '').trim() !== ''
  );

  const filtered = leads.filter((lead) => {
    const cf = (lead.customFields as Record<string, any>) || {};
    const stage = lead.status || 'Lead Captured';

    // 1. Stage filter
    if (filters.stages.length > 0 && !filters.stages.includes(stage)) {
      return false;
    }

    // 2. Creator / Executive filter
    if (filters.employeeId !== 'all' && lead.employeeId !== filters.employeeId) {
      return false;
    }

    // 3. Creator Active vs Former Staff / Kraftshala Student filter
    if (filters.creatorStatus !== 'all') {
      const emp = empMap.get(lead.employeeId);
      const isActiveEmp = Boolean(emp);
      const isKraftshalaLead =
        isKraftshalaEmployee(emp) ||
        String(cf.createdByPartner || '').trim().toLowerCase() === 'kraftshala';
      if (filters.creatorStatus === 'active' && !isActiveEmp) return false;
      if (filters.creatorStatus === 'former' && isActiveEmp) return false;
      if (filters.creatorStatus === 'kraftshala' && !isKraftshalaLead) return false;
      if (filters.creatorStatus === 'core_staff' && isKraftshalaLead) return false;
    }

    // 4. Closer Assignment filter
    if (filters.closerFilter !== 'all') {
      if (filters.closerFilter === 'unassigned') {
        if (lead.closerId) return false;
      } else if (filters.closerFilter === 'any_assigned') {
        if (!lead.closerId) return false;
      } else if (filters.closerFilter === 'dispatched_today') {
        if (!dispatchedTodayLeadIds.has(lead.leadId)) return false;
      } else {
        if (lead.closerId !== filters.closerFilter) return false;
      }
    }

    // 5. Logged Date (IST) filter
    if (filters.datePreset !== 'all') {
      const leadDateIST = toIstDateKey(lead.createdAt || lead.date);
      if (filters.datePreset === 'today' && leadDateIST !== todayIST) return false;
      if (filters.datePreset === 'yesterday' && leadDateIST !== yesterdayIST) return false;
      if (filters.datePreset === 'last_7d' && leadDateIST < last7StartIST) return false;
      if (filters.datePreset === 'last_30d' && leadDateIST < last30StartIST) return false;
      if (filters.datePreset === 'this_month' && !leadDateIST.startsWith(thisMonthPrefix)) {
        return false;
      }
      if (filters.datePreset === 'last_month' && !leadDateIST.startsWith(lastMonthPrefix)) {
        return false;
      }
      if (filters.datePreset === 'custom') {
        if (filters.dateFrom && leadDateIST < filters.dateFrom) return false;
        if (filters.dateTo && leadDateIST > filters.dateTo) return false;
      }
    }

    // 6. Follow-Up & Stagnation filter
    if (filters.followUpStatus !== 'all') {
      const fu = (lead.followUp || '').trim();
      const isOpen = stage !== 'Converted' && stage !== 'Lost';
      if (filters.followUpStatus === 'overdue') {
        if (!isOpen || !fu || fu >= todayIST) return false;
      } else if (filters.followUpStatus === 'today') {
        if (!fu || fu !== todayIST) return false;
      } else if (filters.followUpStatus === 'upcoming') {
        if (!fu || fu <= todayIST) return false;
      } else if (filters.followUpStatus === 'has_followup') {
        if (!fu) return false;
      } else if (filters.followUpStatus === 'no_followup') {
        if (fu) return false;
      } else if (filters.followUpStatus === 'stagnant') {
        const ageDays = (now.getTime() - getLeadTimestampMs(lead)) / DAY_MS;
        if (!isOpen || ageDays <= 5) return false;
      }
    }

    // 7. Demo / Trial / Verification filter
    if (filters.demoStatus !== 'all') {
      const isCooVerified = cf.cooDemoVerified === true;
      if (filters.demoStatus === 'coo_verified' && !isCooVerified) return false;
      if (filters.demoStatus === 'needs_coo_verify' && isCooVerified) return false;
      if (filters.demoStatus === 'live_demo' && !isLeadVerifiedDemo(lead)) return false;
      if (filters.demoStatus === 'free_trial' && cf.freeTrialEnrolled !== true) return false;
      if (filters.demoStatus === 'upsell' && cf.isUpsell !== true) return false;
    }

    // 8. Contact & Data Completeness filter
    if (filters.contactFilter !== 'all') {
      const hasPhone = Boolean(lead.phone && lead.phone.trim().length >= 7);
      if (filters.contactFilter === 'has_phone' && !hasPhone) return false;
      if (filters.contactFilter === 'missing_phone' && hasPhone) return false;
      if (filters.contactFilter === 'has_email' && !lead.email?.trim()) return false;
      if (filters.contactFilter === 'has_linkedin' && !lead.linkedIn?.trim()) return false;
      if (filters.contactFilter === 'has_notes' && !lead.notes?.trim()) return false;
      if (filters.contactFilter === 'has_objections' && !lead.objections?.trim()) return false;
      if (filters.contactFilter === 'has_next_action' && !lead.nextAction?.trim()) return false;
    }

    // 9. Modular Pricing / Region / Billing Model / Revenue filter
    if (filters.pricingRegion !== 'all') {
      const reg = String(cf.pricingRegion || 'india');
      if (reg !== filters.pricingRegion) return false;
    }
    if (filters.billingModel !== 'all') {
      const bm = String(cf.billingModel || '');
      if (bm !== filters.billingModel) return false;
    }
    if (filters.moduleCode !== 'all') {
      const mods: string[] = Array.isArray(cf.subscribedModules) ? cf.subscribedModules : [];
      if (!mods.includes(filters.moduleCode)) return false;
    }
    if (filters.hasPricingOnly) {
      const hasExplicit =
        (typeof cf.netAnnualRevenue === 'number' && cf.netAnnualRevenue > 0) ||
        (Array.isArray(cf.subscribedModules) && cf.subscribedModules.length > 0);
      if (!hasExplicit) return false;
    }
    if (minRevNum !== null || maxRevNum !== null) {
      const netRev =
        typeof cf.netAnnualRevenue === 'number'
          ? cf.netAnnualRevenue
          : getLeadNetAnnualRevenue(lead);
      if (minRevNum !== null && netRev < minRevNum) return false;
      if (maxRevNum !== null && netRev > maxRevNum) return false;
    }

    // 10. Dynamic Custom Fields filter
    for (const [key, filterVal] of activeCustomEntries) {
      const val = String(cf[key] ?? '').toLowerCase();
      if (!val.includes(filterVal.trim().toLowerCase())) return false;
    }

    // 11. Universal Search (name, phone, email, linkedIn, notes, objections, nextAction, creator, closer, customFields)
    if (q) {
      const creatorName = getLeadCreatorName(lead, empMap).toLowerCase();
      const closerName = lead.closerId
        ? (empMap.get(lead.closerId)?.name || '').toLowerCase()
        : '';
      const customText = Object.values(cf)
        .filter((v) => typeof v === 'string' || typeof v === 'number')
        .join(' ')
        .toLowerCase();

      const hit =
        (lead.name || '').toLowerCase().includes(q) ||
        (lead.phone || '').toLowerCase().includes(q) ||
        (lead.email || '').toLowerCase().includes(q) ||
        (lead.linkedIn || '').toLowerCase().includes(q) ||
        (lead.notes || '').toLowerCase().includes(q) ||
        (lead.objections || '').toLowerCase().includes(q) ||
        (lead.nextAction || '').toLowerCase().includes(q) ||
        creatorName.includes(q) ||
        closerName.includes(q) ||
        customText.includes(q);
      if (!hit) return false;
    }

    return true;
  });

  // Sort (defaults to createdAt_desc — descending order of Logged At)
  const stageOrder = new Map<string, number>(LEAD_STAGES.map((s, idx) => [s, idx]));

  return [...filtered].sort((a, b) => {
    switch (filters.sortBy) {
      case 'createdAt_asc':
        return getLeadTimestampMs(a) - getLeadTimestampMs(b);
      case 'revenue_desc': {
        const revA = Number((a.customFields as any)?.netAnnualRevenue) || 0;
        const revB = Number((b.customFields as any)?.netAnnualRevenue) || 0;
        if (revB !== revA) return revB - revA;
        return getLeadTimestampMs(b) - getLeadTimestampMs(a);
      }
      case 'revenue_asc': {
        const revA = Number((a.customFields as any)?.netAnnualRevenue) || 0;
        const revB = Number((b.customFields as any)?.netAnnualRevenue) || 0;
        if (revA !== revB) return revA - revB;
        return getLeadTimestampMs(b) - getLeadTimestampMs(a);
      }
      case 'followUp_asc': {
        const fa = a.followUp || '9999-12-31';
        const fb = b.followUp || '9999-12-31';
        if (fa !== fb) return fa.localeCompare(fb);
        return getLeadTimestampMs(b) - getLeadTimestampMs(a);
      }
      case 'name_asc':
        return (a.name || '').localeCompare(b.name || '');
      case 'name_desc':
        return (b.name || '').localeCompare(a.name || '');
      case 'stage_asc': {
        const sa = stageOrder.get(a.status || 'Lead Captured') ?? 99;
        const sb = stageOrder.get(b.status || 'Lead Captured') ?? 99;
        if (sa !== sb) return sa - sb;
        return getLeadTimestampMs(b) - getLeadTimestampMs(a);
      }
      case 'creator_asc': {
        const ca = getLeadCreatorName(a, empMap);
        const cb = getLeadCreatorName(b, empMap);
        const cmp = ca.localeCompare(cb);
        return cmp !== 0 ? cmp : getLeadTimestampMs(b) - getLeadTimestampMs(a);
      }
      case 'createdAt_desc':
      default:
        return getLeadTimestampMs(b) - getLeadTimestampMs(a);
    }
  });
}

export function countActiveLeadFilters(filters: LeadFilterState): number {
  let count = 0;
  if (filters.search.trim()) count += 1;
  if (filters.stages.length > 0) count += 1;
  if (filters.employeeId !== 'all') count += 1;
  if (filters.creatorStatus !== 'all') count += 1;
  if (filters.closerFilter !== 'all') count += 1;
  if (filters.datePreset !== 'all') count += 1;
  if (filters.followUpStatus !== 'all') count += 1;
  if (filters.demoStatus !== 'all') count += 1;
  if (filters.contactFilter !== 'all') count += 1;
  if (filters.pricingRegion !== 'all') count += 1;
  if (filters.billingModel !== 'all') count += 1;
  if (filters.moduleCode !== 'all') count += 1;
  if (filters.minRevenue.trim() || filters.maxRevenue.trim()) count += 1;
  if (filters.hasPricingOnly) count += 1;
  for (const val of Object.values(filters.customFieldFilters || {})) {
    if (String(val || '').trim()) count += 1;
  }
  return count;
}

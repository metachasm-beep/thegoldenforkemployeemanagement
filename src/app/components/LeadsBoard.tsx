'use client';

import {
  Lead,
  Employee,
  CustomFieldDefinition,
  CloserLeadAssignmentRecord,
} from '@/types';
import { useState, useMemo, useEffect } from 'react';
import Link from 'next/link';
import {
  Search,
  LayoutList,
  Calendar as CalendarIcon,
  Table as TableIcon,
  Download,
  Send,
  ArrowRight,
  SlidersHorizontal,
  ArrowUpDown,
  X,
  RotateCcw,
} from 'lucide-react';
import {
  CLOSER_CONSTANTS,
  computeCloserDailyQuotaSummary,
} from '@/lib/closerEngine';
import {
  GOLDEN_FORK_REGIONS,
  PT_SALES_SCHEDULE_A,
} from '@/lib/compensation';
import { toIstDateKey } from '@/lib/hiringMetrics';
import {
  ContactQualityFilter,
  countActiveLeadFilters,
  CreatorStatusFilter,
  DatePreset,
  DEFAULT_LEAD_FILTERS,
  DemoVerificationFilter,
  filterAndSortLeads,
  FollowUpFilter,
  LEAD_SORT_OPTIONS,
  LEAD_STAGES,
  LeadFilterState,
  LeadSortOption,
} from '@/lib/leadFilters';
import { Input } from '@/components/ui/input';
import LeadsKanban from './LeadsKanban';
import LeadsCalendar from './LeadsCalendar';
import LeadsTable from './LeadsTable';

type Props = {
  initialLeads: Lead[];
  employees: Employee[];
  isManager?: boolean;
  currentUserRole?: string;
  initialTodayCloserAssignments?: CloserLeadAssignmentRecord[];
  customFieldDefs?: CustomFieldDefinition[];
  defaultViewMode?: 'kanban' | 'calendar' | 'table';
};

const EMPTY_CLOSER_ASSIGNMENTS: CloserLeadAssignmentRecord[] = [];
const EMPTY_CUSTOM_FIELDS: CustomFieldDefinition[] = [];

export default function LeadsBoard({
  initialLeads,
  employees,
  isManager = false,
  currentUserRole,
  initialTodayCloserAssignments = EMPTY_CLOSER_ASSIGNMENTS,
  customFieldDefs = EMPTY_CUSTOM_FIELDS,
  defaultViewMode = 'kanban',
}: Props) {
  const [mounted, setMounted] = useState(false);
  const [leads, setLeads] = useState<Lead[]>(initialLeads);
  const [todayCloserAssignments, setTodayCloserAssignments] = useState<
    CloserLeadAssignmentRecord[]
  >(initialTodayCloserAssignments);
  const [viewMode, setViewMode] = useState<'kanban' | 'calendar' | 'table'>(defaultViewMode);
  const [filters, setFilters] = useState<LeadFilterState>(DEFAULT_LEAD_FILTERS);
  const [showAllFilters, setShowAllFilters] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    setLeads((prev) => (prev === initialLeads ? prev : initialLeads));
  }, [initialLeads]);

  useEffect(() => {
    setTodayCloserAssignments((prev) =>
      prev === initialTodayCloserAssignments ? prev : initialTodayCloserAssignments
    );
  }, [initialTodayCloserAssignments]);

  const canDispatchToCloser =
    currentUserRole === 'COO' || currentUserRole === 'Manager';
  const todayIST = useMemo(() => toIstDateKey(new Date()), []);

  const closerQuotaSummary = useMemo(
    () =>
      canDispatchToCloser
        ? computeCloserDailyQuotaSummary(employees, todayCloserAssignments, todayIST)
        : null,
    [canDispatchToCloser, employees, todayCloserAssignments, todayIST]
  );

  const closers = useMemo(
    () => employees.filter((e) => e.role === 'Closer'),
    [employees]
  );

  const empMap = useMemo(
    () => new Map<string, Employee>(employees.map((e) => [e.id, e])),
    [employees]
  );

  const handleLeadUpdated = (updatedLead: Lead) => {
    setLeads((prev) =>
      prev.map((l) => (l.leadId === updatedLead.leadId ? { ...l, ...updatedLead } : l))
    );
  };

  const handleLeadDeleted = (leadId: string) => {
    setLeads((prev) => prev.filter((l) => l.leadId !== leadId));
  };

  const memberFilterOptions = useMemo(() => {
    const countMap = new Map<string, number>();
    leads.forEach((l) => {
      if (l.employeeId) countMap.set(l.employeeId, (countMap.get(l.employeeId) || 0) + 1);
    });

    const map = new Map<string, { id: string; name: string; count: number; isActive: boolean }>();
    employees
      .filter((e) => e.role !== 'System Bot')
      .forEach((emp) => {
        map.set(emp.id, {
          id: emp.id,
          name: emp.name,
          count: countMap.get(emp.id) || 0,
          isActive: true,
        });
      });

    leads.forEach((lead) => {
      if (lead.employeeId && !map.has(lead.employeeId)) {
        const formerName = (lead.customFields as any)?.createdByName;
        if (formerName) {
          map.set(lead.employeeId, {
            id: lead.employeeId,
            name: `${formerName} (Former)`,
            count: countMap.get(lead.employeeId) || 0,
            isActive: false,
          });
        }
      }
    });

    return Array.from(map.values()).sort((a, b) => {
      if (b.count !== a.count) return b.count - a.count;
      return a.name.localeCompare(b.name);
    });
  }, [employees, leads]);

  // Stage counts across leads matching all OTHER filters (ignoring stage selection)
  const stageCounts = useMemo(() => {
    const baseWithoutStage =
      filters.stages.length > 0
        ? filterAndSortLeads(
            leads,
            { ...filters, stages: [] },
            { employees, todayCloserAssignments, customFieldDefs }
          )
        : filterAndSortLeads(leads, filters, {
            employees,
            todayCloserAssignments,
            customFieldDefs,
          });

    const counts: Record<string, number> = { __all: baseWithoutStage.length };
    for (const s of LEAD_STAGES) counts[s] = 0;
    for (const l of baseWithoutStage) {
      const st = l.status || 'Lead Captured';
      counts[st] = (counts[st] || 0) + 1;
    }
    return counts;
  }, [leads, filters, employees, todayCloserAssignments, customFieldDefs]);

  const filteredLeads = useMemo(
    () =>
      filterAndSortLeads(leads, filters, {
        employees,
        todayCloserAssignments,
        customFieldDefs,
      }),
    [leads, filters, employees, todayCloserAssignments, customFieldDefs]
  );

  const activeFilterCount = useMemo(() => countActiveLeadFilters(filters), [filters]);

  const patchFilters = (patch: Partial<LeadFilterState>) => {
    setFilters((prev) => ({ ...prev, ...patch }));
  };

  const toggleStage = (stage: string) => {
    setFilters((prev) => {
      const exists = prev.stages.includes(stage);
      return {
        ...prev,
        stages: exists ? prev.stages.filter((s) => s !== stage) : [...prev.stages, stage],
      };
    });
  };

  const resetFilters = () => {
    setFilters({ ...DEFAULT_LEAD_FILTERS, sortBy: filters.sortBy });
  };

  const resetAllIncludingSort = () => {
    setFilters(DEFAULT_LEAD_FILTERS);
  };

  // Build removable active filter chips
  const activeChips = useMemo(() => {
    const chips: { key: string; label: string; clear: () => void }[] = [];
    if (filters.search.trim()) {
      chips.push({
        key: 'search',
        label: `Search: "${filters.search.trim()}"`,
        clear: () => patchFilters({ search: '' }),
      });
    }
    if (filters.stages.length > 0) {
      chips.push({
        key: 'stages',
        label: `Stage: ${filters.stages.join(', ')}`,
        clear: () => patchFilters({ stages: [] }),
      });
    }
    if (filters.employeeId !== 'all') {
      const found = memberFilterOptions.find((m) => m.id === filters.employeeId);
      chips.push({
        key: 'employee',
        label: `Creator: ${found?.name || filters.employeeId}`,
        clear: () => patchFilters({ employeeId: 'all' }),
      });
    }
    if (filters.creatorStatus !== 'all') {
      const labelMap: Record<CreatorStatusFilter, string> = {
        all: 'All Staff',
        active: 'Active Staff Creators',
        former: 'Former Staff Creators',
        kraftshala: 'Kraftshala Students',
        core_staff: 'Core Staff Only (Excl. Kraftshala)',
      };
      chips.push({
        key: 'creatorStatus',
        label: labelMap[filters.creatorStatus] || 'Staff Filter',
        clear: () => patchFilters({ creatorStatus: 'all' }),
      });
    }
    if (filters.closerFilter !== 'all') {
      const lbl =
        filters.closerFilter === 'unassigned'
          ? 'Closer: Unassigned Open Pool'
          : filters.closerFilter === 'any_assigned'
          ? 'Closer: Assigned'
          : filters.closerFilter === 'dispatched_today'
          ? 'Closer: Dispatched Today'
          : `Closer: ${empMap.get(filters.closerFilter)?.name || 'Selected'}`;
      chips.push({
        key: 'closer',
        label: lbl,
        clear: () => patchFilters({ closerFilter: 'all' }),
      });
    }
    if (filters.datePreset !== 'all') {
      const map: Record<string, string> = {
        today: 'Logged: Today',
        yesterday: 'Logged: Yesterday',
        last_7d: 'Logged: Last 7 Days',
        last_30d: 'Logged: Last 30 Days',
        this_month: 'Logged: This Month',
        last_month: 'Logged: Last Month',
        custom: `Logged: ${filters.dateFrom || '…'} → ${filters.dateTo || '…'}`,
      };
      chips.push({
        key: 'date',
        label: map[filters.datePreset] || 'Logged Date',
        clear: () => patchFilters({ datePreset: 'all', dateFrom: '', dateTo: '' }),
      });
    }
    if (filters.followUpStatus !== 'all') {
      const map: Record<string, string> = {
        overdue: 'Follow-Up: Overdue',
        today: 'Follow-Up: Due Today',
        upcoming: 'Follow-Up: Upcoming',
        has_followup: 'Has Follow-Up',
        no_followup: 'No Follow-Up',
        stagnant: 'Stagnant (>5 Days)',
      };
      chips.push({
        key: 'followup',
        label: map[filters.followUpStatus],
        clear: () => patchFilters({ followUpStatus: 'all' }),
      });
    }
    if (filters.demoStatus !== 'all') {
      const map: Record<string, string> = {
        coo_verified: 'COO Demo Verified',
        needs_coo_verify: 'Needs COO Verify',
        live_demo: 'Live Demo Logged',
        free_trial: '14-Day Free Trial',
        upsell: 'Module Upsell',
      };
      chips.push({
        key: 'demo',
        label: map[filters.demoStatus],
        clear: () => patchFilters({ demoStatus: 'all' }),
      });
    }
    if (filters.contactFilter !== 'all') {
      const map: Record<string, string> = {
        has_phone: 'Has Phone',
        missing_phone: 'Missing Phone',
        has_email: 'Has Email',
        has_linkedin: 'Has LinkedIn',
        has_notes: 'Has Notes',
        has_objections: 'Has Objections',
        has_next_action: 'Has Next Action',
      };
      chips.push({
        key: 'contact',
        label: map[filters.contactFilter],
        clear: () => patchFilters({ contactFilter: 'all' }),
      });
    }
    if (filters.pricingRegion !== 'all') {
      chips.push({
        key: 'region',
        label: `Region: ${filters.pricingRegion.replace('_', ' ')}`,
        clear: () => patchFilters({ pricingRegion: 'all' }),
      });
    }
    if (filters.billingModel !== 'all') {
      chips.push({
        key: 'billing',
        label: `Billing: ${filters.billingModel}`,
        clear: () => patchFilters({ billingModel: 'all' }),
      });
    }
    if (filters.moduleCode !== 'all') {
      const mod = PT_SALES_SCHEDULE_A.find((m) => m.code === filters.moduleCode);
      chips.push({
        key: 'module',
        label: `Module: ${mod?.shortName || filters.moduleCode}`,
        clear: () => patchFilters({ moduleCode: 'all' }),
      });
    }
    if (filters.hasPricingOnly) {
      chips.push({
        key: 'hasPricing',
        label: 'Modular Pricing Configured',
        clear: () => patchFilters({ hasPricingOnly: false }),
      });
    }
    if (filters.minRevenue.trim() || filters.maxRevenue.trim()) {
      chips.push({
        key: 'revenue',
        label: `Value: ₹${filters.minRevenue || '0'} – ₹${filters.maxRevenue || '∞'}`,
        clear: () => patchFilters({ minRevenue: '', maxRevenue: '' }),
      });
    }
    for (const [k, v] of Object.entries(filters.customFieldFilters || {})) {
      if (!v?.trim()) continue;
      const def = customFieldDefs.find((d) => d.name === k);
      chips.push({
        key: `cf_${k}`,
        label: `${def?.label || k}: ${v}`,
        clear: () =>
          setFilters((prev) => {
            const nextCf = { ...prev.customFieldFilters };
            delete nextCf[k];
            return { ...prev, customFieldFilters: nextCf };
          }),
      });
    }
    return chips;
  }, [filters, memberFilterOptions, empMap, customFieldDefs]);

  const downloadCSV = () => {
    const headers = [
      'Lead Name',
      'Stage',
      'Logged At',
      'Follow-up Date',
      'Next Action',
      'Objections',
      'Creator / Executive',
      'Assigned Closer',
      'Net Annual Plan (INR)',
      'Email',
      'Phone',
      'LinkedIn',
      'Notes',
      ...customFieldDefs.map((def) => def.label),
    ];

    const escapeCell = (val: any) => {
      if (val === null || val === undefined) return '""';
      const str = String(val).replace(/"/g, '""');
      return `"${str}"`;
    };

    const rows = filteredLeads.map((lead) => {
      const assigneeName =
        empMap.get(lead.employeeId)?.name ||
        (lead.customFields as any)?.createdByName ||
        'Unassigned';
      const closerName = lead.closerId ? empMap.get(lead.closerId)?.name || 'Assigned' : '';
      const netAnnual = (lead.customFields as any)?.netAnnualRevenue ?? '';
      const loggedAt = new Date(lead.createdAt).toLocaleString('en-IN', {
        timeZone: 'Asia/Kolkata',
        dateStyle: 'medium',
        timeStyle: 'short',
      });

      const customFieldValues = customFieldDefs.map((def) =>
        escapeCell((lead.customFields as any)?.[def.name])
      );

      return [
        escapeCell(lead.name),
        escapeCell(lead.status),
        escapeCell(loggedAt),
        escapeCell(lead.followUp),
        escapeCell(lead.nextAction),
        escapeCell(lead.objections),
        escapeCell(assigneeName),
        escapeCell(closerName),
        escapeCell(netAnnual),
        escapeCell(lead.email),
        escapeCell(lead.phone),
        escapeCell(lead.linkedIn),
        escapeCell(lead.notes),
        ...customFieldValues,
      ].join(',');
    });

    const csvContent = [headers.map((h) => `"${h}"`).join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', `leads_export_${todayIST}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  if (!mounted)
    return (
      <div className="h-[520px] flex items-center justify-center text-gray-500">
        Loading Pipeline...
      </div>
    );

  const sortLabel =
    LEAD_SORT_OPTIONS.find((o) => o.value === filters.sortBy)?.label ||
    'Logged At: Newest First';

  return (
    <div className="space-y-4">
      {/* Compact COO / Manager Daily Closer Dispatch Quota Strip */}
      {canDispatchToCloser && closerQuotaSummary && closerQuotaSummary.closers.length > 0 && (
        <div
          data-testid="leads-board-closer-quota-bar"
          className="flex flex-wrap items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-2xl bg-gradient-to-r from-indigo-50/90 via-white to-amber-50/70 dark:from-indigo-950/50 dark:via-gray-900 dark:to-amber-950/30 border border-indigo-200/80 dark:border-indigo-800/60"
        >
          <div className="flex items-center gap-2.5 flex-wrap text-xs">
            <span className="inline-flex items-center gap-1.5 font-bold text-indigo-700 dark:text-indigo-300">
              <Send size={13} /> Closer Daily Quota ({todayIST}):
            </span>
            <span
              className={`font-black px-2 py-0.5 rounded-full tabular-nums ${
                closerQuotaSummary.totalRemaining === 0
                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300'
                  : 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300'
              }`}
            >
              {closerQuotaSummary.totalDispatchedToday}/{closerQuotaSummary.totalQuota} Sent
              {closerQuotaSummary.totalRemaining > 0
                ? ` • ${closerQuotaSummary.totalRemaining} left`
                : ' • Met'}
            </span>
            {closerQuotaSummary.closers.map((c) => (
              <span
                key={c.closerId}
                className="px-2 py-0.5 rounded-lg bg-white/90 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 text-[11px] font-semibold text-gray-700 dark:text-gray-200 tabular-nums"
              >
                {c.closerName}:{' '}
                <strong
                  className={
                    c.remaining === 0
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-indigo-600 dark:text-indigo-400'
                  }
                >
                  {c.dispatchedToday}/{c.quota}
                </strong>
              </span>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                patchFilters({
                  closerFilter:
                    filters.closerFilter === 'unassigned' ? 'all' : 'unassigned',
                })
              }
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors ${
                filters.closerFilter === 'unassigned'
                  ? 'bg-indigo-600 text-white border-indigo-600'
                  : 'bg-white dark:bg-gray-900 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800 hover:bg-indigo-50'
              }`}
            >
              {filters.closerFilter === 'unassigned'
                ? '✓ Showing Unassigned Pool'
                : 'Filter Open Pool'}
            </button>
            <Link
              href="/coo?tab=closer_desk"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold transition-colors"
            >
              Bulk Closer Desk <ArrowRight size={12} />
            </Link>
          </div>
        </div>
      )}

      {/* Primary Search, Sort, Filter Drawer Toggle & View Bar */}
      <div className="spatial-card p-3.5 rounded-2xl bg-white/75 dark:bg-gray-900/75 backdrop-blur-md space-y-3 border border-gray-200/80 dark:border-gray-800">
        <div className="flex flex-col xl:flex-row justify-between items-stretch xl:items-center gap-3">
          {/* Left: Universal Search + Sort + All Filters Button */}
          <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2.5 flex-1">
            <div className="relative flex-1 min-w-[220px] max-w-md">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
              <Input
                placeholder="Search venue, phone, email, notes, creator, closer..."
                value={filters.search}
                onChange={(e) => patchFilters({ search: e.target.value })}
                className="pl-9 pr-8 w-full h-9 text-xs sm:text-sm border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-white rounded-xl"
              />
              {filters.search && (
                <button
                  type="button"
                  onClick={() => patchFilters({ search: '' })}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                >
                  <X size={14} />
                </button>
              )}
            </div>

            {/* Global Sort Selector (Default: Logged At Descending) */}
            <div className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 px-2.5 h-9">
              <ArrowUpDown size={14} className="text-indigo-500 shrink-0" />
              <select
                aria-label="Sort leads"
                value={filters.sortBy}
                onChange={(e) => patchFilters({ sortBy: e.target.value as LeadSortOption })}
                className="bg-transparent text-xs font-bold text-gray-800 dark:text-gray-100 outline-none cursor-pointer pr-1"
              >
                {LEAD_SORT_OPTIONS.map((opt) => (
                  <option
                    key={opt.value}
                    value={opt.value}
                    className="bg-white dark:bg-gray-900 text-gray-900 dark:text-white"
                  >
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Expandable All Filters Toggle */}
            <button
              type="button"
              onClick={() => setShowAllFilters((v) => !v)}
              className={`inline-flex items-center justify-center gap-2 px-3.5 h-9 rounded-xl text-xs font-bold border transition-colors ${
                showAllFilters || activeFilterCount > 0
                  ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                  : 'bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700'
              }`}
            >
              <SlidersHorizontal size={14} />
              All Filters
              {activeFilterCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-white text-indigo-700 text-[10px] font-black leading-none">
                  {activeFilterCount}
                </span>
              )}
            </button>

            {activeFilterCount > 0 && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center justify-center gap-1 px-2.5 h-9 rounded-xl text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
              >
                <RotateCcw size={13} /> Clear
              </button>
            )}
          </div>

          {/* Right: Export + View Switcher */}
          <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
            <button
              type="button"
              onClick={downloadCSV}
              className="flex items-center gap-1.5 px-3 h-9 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 border border-gray-200 dark:border-gray-700 rounded-xl text-xs font-semibold hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Export CSV</span>
            </button>

            <div className="flex items-center p-1 bg-gray-100/90 dark:bg-gray-800/90 rounded-xl border border-gray-200 dark:border-gray-700">
              <button
                type="button"
                onClick={() => setViewMode('kanban')}
                className={`px-2.5 py-1 rounded-lg transition-colors flex items-center gap-1.5 text-xs font-bold ${
                  viewMode === 'kanban'
                    ? 'bg-white dark:bg-gray-700 shadow-xs text-indigo-600 dark:text-indigo-300'
                    : 'text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200'
                }`}
              >
                <LayoutList className="w-3.5 h-3.5" />
                <span>Kanban</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`px-2.5 py-1 rounded-lg transition-colors flex items-center gap-1.5 text-xs font-bold ${
                  viewMode === 'table'
                    ? 'bg-white dark:bg-gray-700 shadow-xs text-indigo-600 dark:text-indigo-300'
                    : 'text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200'
                }`}
              >
                <TableIcon className="w-3.5 h-3.5" />
                <span>Grid</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('calendar')}
                className={`px-2.5 py-1 rounded-lg transition-colors flex items-center gap-1.5 text-xs font-bold ${
                  viewMode === 'calendar'
                    ? 'bg-white dark:bg-gray-700 shadow-xs text-indigo-600 dark:text-indigo-300'
                    : 'text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200'
                }`}
              >
                <CalendarIcon className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Calendar</span>
              </button>
            </div>
          </div>
        </div>

        {/* Always-Visible Quick Stage Pills + 1-Click Power Chips */}
        <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-gray-100 dark:border-gray-800">
          <button
            type="button"
            onClick={() => patchFilters({ stages: [] })}
            className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition-colors tabular-nums ${
              filters.stages.length === 0
                ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700'
            }`}
          >
            All Stages ({stageCounts.__all || 0})
          </button>
          {LEAD_STAGES.map((stage) => {
            const active = filters.stages.includes(stage);
            return (
              <button
                key={stage}
                type="button"
                onClick={() => toggleStage(stage)}
                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors tabular-nums ${
                  active
                    ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                    : 'bg-white dark:bg-gray-900 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-gray-700 hover:border-indigo-300'
                }`}
              >
                {stage} ({stageCounts[stage] || 0})
              </button>
            );
          })}

          <span className="hidden md:inline-block h-4 w-px bg-gray-200 dark:bg-gray-700 mx-1" />

          {/* 1-Click Quick Filters */}
          <button
            type="button"
            onClick={() =>
              patchFilters({
                datePreset: filters.datePreset === 'today' ? 'all' : 'today',
              })
            }
            className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
              filters.datePreset === 'today'
                ? 'bg-blue-600 text-white border-blue-600'
                : 'bg-blue-50/60 dark:bg-blue-950/30 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800/60 hover:bg-blue-100'
            }`}
          >
            Today
          </button>
          <button
            type="button"
            onClick={() =>
              patchFilters({
                datePreset: filters.datePreset === 'last_7d' ? 'all' : 'last_7d',
              })
            }
            className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
              filters.datePreset === 'last_7d'
                ? 'bg-blue-600 text-white border-blue-600'
                : 'bg-blue-50/60 dark:bg-blue-950/30 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800/60 hover:bg-blue-100'
            }`}
          >
            Last 7d
          </button>
          <button
            type="button"
            onClick={() =>
              patchFilters({
                followUpStatus: filters.followUpStatus === 'overdue' ? 'all' : 'overdue',
              })
            }
            className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
              filters.followUpStatus === 'overdue'
                ? 'bg-rose-600 text-white border-rose-600'
                : 'bg-rose-50/60 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800/60 hover:bg-rose-100'
            }`}
          >
            Overdue Follow-Up
          </button>
          <button
            type="button"
            onClick={() =>
              patchFilters({
                followUpStatus: filters.followUpStatus === 'stagnant' ? 'all' : 'stagnant',
              })
            }
            className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
              filters.followUpStatus === 'stagnant'
                ? 'bg-amber-600 text-white border-amber-600'
                : 'bg-amber-50/60 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/60 hover:bg-amber-100'
            }`}
          >
            Stagnant &gt;5d
          </button>
          <button
            type="button"
            onClick={() =>
              patchFilters({
                contactFilter: filters.contactFilter === 'has_phone' ? 'all' : 'has_phone',
              })
            }
            className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
              filters.contactFilter === 'has_phone'
                ? 'bg-emerald-600 text-white border-emerald-600'
                : 'bg-emerald-50/60 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60 hover:bg-emerald-100'
            }`}
          >
            Has Phone
          </button>
          <button
            type="button"
            onClick={() =>
              patchFilters({
                demoStatus: filters.demoStatus === 'coo_verified' ? 'all' : 'coo_verified',
              })
            }
            className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
              filters.demoStatus === 'coo_verified'
                ? 'bg-purple-600 text-white border-purple-600'
                : 'bg-purple-50/60 dark:bg-purple-950/30 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-800/60 hover:bg-purple-100'
            }`}
          >
            COO Verified
          </button>
        </div>

        {/* Expandable Comprehensive Filter Matrix */}
        {showAllFilters && (
          <div className="pt-3 border-t border-gray-200 dark:border-gray-800 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              {/* 1. Creator / Executive */}
              {isManager && (
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-500 mb-1">
                    Created By / Executive
                  </label>
                  <select
                    value={filters.employeeId}
                    onChange={(e) => patchFilters({ employeeId: e.target.value })}
                    className="w-full rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 px-2.5 py-2 text-xs text-gray-900 dark:text-white outline-none focus:border-indigo-500"
                  >
                    <option value="all">All Executives ({leads.length})</option>
                    {memberFilterOptions.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.name} ({emp.count})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* 2. Creator Staff Status */}
              {isManager && (
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-500 mb-1">
                    Creator Staff Status
                  </label>
                  <select
                    value={filters.creatorStatus}
                    onChange={(e) =>
                      patchFilters({ creatorStatus: e.target.value as CreatorStatusFilter })
                    }
                    className="w-full rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 px-2.5 py-2 text-xs text-gray-900 dark:text-white outline-none focus:border-indigo-500"
                  >
                    <option value="all">All Staff (Active + Former + Kraftshala)</option>
                    <option value="core_staff">Core Staff Only (Excl. Kraftshala)</option>
                    <option value="kraftshala">🎓 Kraftshala Students Only</option>
                    <option value="active">Active Staff Only</option>
                    <option value="former">Former / Offboarded Staff Pool</option>
                  </select>
                </div>
              )}

              {/* 3. Closer Assignment */}
              {isManager && (
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-500 mb-1">
                    Closer Assignment
                  </label>
                  <select
                    value={filters.closerFilter}
                    onChange={(e) => patchFilters({ closerFilter: e.target.value })}
                    className="w-full rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 px-2.5 py-2 text-xs text-gray-900 dark:text-white outline-none focus:border-indigo-500"
                  >
                    <option value="all">All Leads</option>
                    <option value="unassigned">Unassigned to Any Closer (Open Pool)</option>
                    <option value="any_assigned">Assigned to Any Closer</option>
                    <option value="dispatched_today">Dispatched to Closer Today</option>
                    {closers.map((c) => (
                      <option key={c.id} value={c.id}>
                        Closer: {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* 4. Logged Date Preset */}
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-500 mb-1">
                  Logged Date (IST)
                </label>
                <select
                  value={filters.datePreset}
                  onChange={(e) =>
                    patchFilters({
                      datePreset: e.target.value as DatePreset,
                      ...(e.target.value !== 'custom' ? { dateFrom: '', dateTo: '' } : {}),
                    })
                  }
                  className="w-full rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 px-2.5 py-2 text-xs text-gray-900 dark:text-white outline-none focus:border-indigo-500"
                >
                  <option value="all">All Time</option>
                  <option value="today">Today</option>
                  <option value="yesterday">Yesterday</option>
                  <option value="last_7d">Last 7 Days</option>
                  <option value="last_30d">Last 30 Days</option>
                  <option value="this_month">This Month</option>
                  <option value="last_month">Last Month</option>
                  <option value="custom">Custom Date Range…</option>
                </select>
              </div>

              {/* Custom Date Range Inputs */}
              {filters.datePreset === 'custom' && (
                <>
                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-500 mb-1">
                      Logged From (IST)
                    </label>
                    <input
                      type="date"
                      value={filters.dateFrom}
                      onChange={(e) => patchFilters({ dateFrom: e.target.value })}
                      className="w-full rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 px-2.5 py-2 text-xs text-gray-900 dark:text-white outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-500 mb-1">
                      Logged To (IST)
                    </label>
                    <input
                      type="date"
                      value={filters.dateTo}
                      onChange={(e) => patchFilters({ dateTo: e.target.value })}
                      className="w-full rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 px-2.5 py-2 text-xs text-gray-900 dark:text-white outline-none focus:border-indigo-500"
                    />
                  </div>
                </>
              )}

              {/* 5. Follow-Up & Stagnation */}
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-500 mb-1">
                  Follow-Up &amp; Health
                </label>
                <select
                  value={filters.followUpStatus}
                  onChange={(e) =>
                    patchFilters({ followUpStatus: e.target.value as FollowUpFilter })
                  }
                  className="w-full rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 px-2.5 py-2 text-xs text-gray-900 dark:text-white outline-none focus:border-indigo-500"
                >
                  <option value="all">Any Follow-Up Status</option>
                  <option value="overdue">Overdue Follow-Up (Open)</option>
                  <option value="today">Follow-Up Due Today</option>
                  <option value="upcoming">Upcoming Follow-Up</option>
                  <option value="has_followup">Has Follow-Up Date</option>
                  <option value="no_followup">No Follow-Up Scheduled</option>
                  <option value="stagnant">Stagnant (&gt; 5 Days Open)</option>
                </select>
              </div>

              {/* 6. Demo, Trial & QA Verification */}
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-500 mb-1">
                  Demo, Trial &amp; QA Status
                </label>
                <select
                  value={filters.demoStatus}
                  onChange={(e) =>
                    patchFilters({ demoStatus: e.target.value as DemoVerificationFilter })
                  }
                  className="w-full rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 px-2.5 py-2 text-xs text-gray-900 dark:text-white outline-none focus:border-indigo-500"
                >
                  <option value="all">All Demo / Trial States</option>
                  <option value="coo_verified">COO Demo Verified ✓</option>
                  <option value="needs_coo_verify">Needs COO Demo Verification</option>
                  <option value="live_demo">Live Demo Logged</option>
                  <option value="free_trial">14-Day Free Trial Enrolled</option>
                  <option value="upsell">90-Day Module Upsell</option>
                </select>
              </div>

              {/* 7. Contact & Data Completeness */}
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-500 mb-1">
                  Contact &amp; Data Quality
                </label>
                <select
                  value={filters.contactFilter}
                  onChange={(e) =>
                    patchFilters({ contactFilter: e.target.value as ContactQualityFilter })
                  }
                  className="w-full rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 px-2.5 py-2 text-xs text-gray-900 dark:text-white outline-none focus:border-indigo-500"
                >
                  <option value="all">All Leads</option>
                  <option value="has_phone">Has Phone Number</option>
                  <option value="missing_phone">Missing Phone Number</option>
                  <option value="has_email">Has Email Address</option>
                  <option value="has_linkedin">Has LinkedIn URL</option>
                  <option value="has_notes">Has Field Notes</option>
                  <option value="has_objections">Has Objections Logged</option>
                  <option value="has_next_action">Has Next Action</option>
                </select>
              </div>

              {/* 8. Pricing Region */}
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-500 mb-1">
                  Pricing Region
                </label>
                <select
                  value={filters.pricingRegion}
                  onChange={(e) => patchFilters({ pricingRegion: e.target.value })}
                  className="w-full rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 px-2.5 py-2 text-xs text-gray-900 dark:text-white outline-none focus:border-indigo-500"
                >
                  <option value="all">All Regions</option>
                  {GOLDEN_FORK_REGIONS.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.label} ({r.currencySymbol})
                    </option>
                  ))}
                </select>
              </div>

              {/* 9. Billing Model */}
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-500 mb-1">
                  Billing Model
                </label>
                <select
                  value={filters.billingModel}
                  onChange={(e) => patchFilters({ billingModel: e.target.value })}
                  className="w-full rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 px-2.5 py-2 text-xs text-gray-900 dark:text-white outline-none focus:border-indigo-500"
                >
                  <option value="all">All Billing Models</option>
                  <option value="annual_modular">Modular Annual</option>
                  <option value="monthly_2999">Flexible Monthly (₹2,999/mo)</option>
                  <option value="payg_2_percent">Pay-As-You-Go (2% Fee)</option>
                </select>
              </div>

              {/* 10. Subscribed Module */}
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-500 mb-1">
                  Subscribed Module
                </label>
                <select
                  value={filters.moduleCode}
                  onChange={(e) => patchFilters({ moduleCode: e.target.value })}
                  className="w-full rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 px-2.5 py-2 text-xs text-gray-900 dark:text-white outline-none focus:border-indigo-500"
                >
                  <option value="all">All Modules</option>
                  {PT_SALES_SCHEDULE_A.map((m) => (
                    <option key={m.code} value={m.code}>
                      {m.shortName}
                    </option>
                  ))}
                </select>
              </div>

              {/* 11. Deal Value Range (INR) */}
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-500 mb-1">
                  Deal Value Range (Net ₹/yr)
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min="0"
                    placeholder="Min ₹"
                    value={filters.minRevenue}
                    onChange={(e) => patchFilters({ minRevenue: e.target.value })}
                    className="w-1/2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 px-2.5 py-2 text-xs text-gray-900 dark:text-white outline-none focus:border-indigo-500"
                  />
                  <input
                    type="number"
                    min="0"
                    placeholder="Max ₹"
                    value={filters.maxRevenue}
                    onChange={(e) => patchFilters({ maxRevenue: e.target.value })}
                    className="w-1/2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 px-2.5 py-2 text-xs text-gray-900 dark:text-white outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              {/* 12. Modular Pricing Configured Only */}
              <div className="flex items-end pb-1.5">
                <label className="inline-flex items-center gap-2 cursor-pointer px-3 py-2 rounded-xl bg-gray-50 dark:bg-gray-800/80 border border-gray-200 dark:border-gray-700 w-full font-semibold text-gray-700 dark:text-gray-200">
                  <input
                    type="checkbox"
                    checked={filters.hasPricingOnly}
                    onChange={(e) => patchFilters({ hasPricingOnly: e.target.checked })}
                    className="rounded text-indigo-600"
                  />
                  Pricing Configured Only
                </label>
              </div>

              {/* 13. Dynamic Custom Field Filters */}
              {customFieldDefs.map((def) => {
                let selectOptions: string[] = [];
                if (def.type === 'select' && def.options) {
                  try {
                    selectOptions = JSON.parse(def.options);
                  } catch {
                    selectOptions = [];
                  }
                }
                const val = filters.customFieldFilters[def.name] || '';
                return (
                  <div key={def.name}>
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-500 mb-1">
                      {def.label}
                    </label>
                    {def.type === 'select' && selectOptions.length > 0 ? (
                      <select
                        value={val}
                        onChange={(e) =>
                          setFilters((prev) => ({
                            ...prev,
                            customFieldFilters: {
                              ...prev.customFieldFilters,
                              [def.name]: e.target.value,
                            },
                          }))
                        }
                        className="w-full rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 px-2.5 py-2 text-xs text-gray-900 dark:text-white outline-none focus:border-indigo-500"
                      >
                        <option value="">Any {def.label}</option>
                        {selectOptions.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type={def.type === 'date' ? 'date' : 'text'}
                        placeholder={`Filter by ${def.label}...`}
                        value={val}
                        onChange={(e) =>
                          setFilters((prev) => ({
                            ...prev,
                            customFieldFilters: {
                              ...prev.customFieldFilters,
                              [def.name]: e.target.value,
                            },
                          }))
                        }
                        className="w-full rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 px-2.5 py-2 text-xs text-gray-900 dark:text-white outline-none focus:border-indigo-500"
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Results Summary + Active Filter Chips */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs pt-1 border-t border-gray-100 dark:border-gray-800">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-gray-600 dark:text-gray-300 font-medium tabular-nums">
              Showing <strong className="text-gray-900 dark:text-white">{filteredLeads.length}</strong>{' '}
              of <strong>{leads.length}</strong> leads
            </span>
            <span className="text-gray-300 dark:text-gray-700">•</span>
            <span className="text-[11px] text-indigo-600 dark:text-indigo-400 font-semibold">
              {sortLabel}
            </span>
          </div>

          {activeChips.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {activeChips.map((chip) => (
                <span
                  key={chip.key}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 text-[11px] font-semibold"
                >
                  {chip.label}
                  <button
                    type="button"
                    onClick={chip.clear}
                    className="hover:text-rose-600 transition-colors"
                    aria-label={`Remove ${chip.label}`}
                  >
                    <X size={11} />
                  </button>
                </span>
              ))}
              <button
                type="button"
                onClick={resetAllIncludingSort}
                className="text-[11px] font-bold text-rose-600 dark:text-rose-400 hover:underline ml-1"
              >
                Clear All
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Render Active View */}
      {viewMode === 'kanban' && (
        <LeadsKanban
          leads={filteredLeads}
          employees={employees}
          customFieldDefs={customFieldDefs}
          isManager={isManager}
          currentUserRole={currentUserRole}
          todayCloserAssignments={todayCloserAssignments}
          onCloserAssignmentsChanged={setTodayCloserAssignments}
          onLeadUpdated={handleLeadUpdated}
          onLeadDeleted={handleLeadDeleted}
        />
      )}
      {viewMode === 'calendar' && (
        <LeadsCalendar
          leads={filteredLeads}
          employees={employees}
          customFieldDefs={customFieldDefs}
          isManager={isManager}
          currentUserRole={currentUserRole}
          todayCloserAssignments={todayCloserAssignments}
          onCloserAssignmentsChanged={setTodayCloserAssignments}
          onLeadUpdated={handleLeadUpdated}
          onLeadDeleted={handleLeadDeleted}
        />
      )}
      {viewMode === 'table' && (
        <LeadsTable
          leads={filteredLeads}
          employees={employees}
          customFieldDefs={customFieldDefs}
          isManager={isManager}
          currentUserRole={currentUserRole}
          todayCloserAssignments={todayCloserAssignments}
          onCloserAssignmentsChanged={setTodayCloserAssignments}
          onLeadUpdated={handleLeadUpdated}
          onLeadDeleted={handleLeadDeleted}
        />
      )}
    </div>
  );
}

'use client';

import { useMemo, useState } from 'react';
import {
  Employee,
  HrCandidateRecord,
  HrChannelSpendRecord,
  HrDailyReportRecord,
  Lead,
} from '@/types';
import {
  DEFAULT_HR_CANDIDATE_FILTERS,
  DEFAULT_HR_INTERVIEW_FILTERS,
  HR_CANDIDATE_STAGES,
  HR_INTERVIEW_MODES,
  HR_INTERVIEW_OUTCOMES,
  HR_INTERVIEW_ROUNDS,
  HR_MANAGER_REVIEW_STATUSES,
  HR_RECRUITMENT_ROLES,
  HR_SOURCES,
  HrCandidateFilterState,
  HrCandidateSortOption,
  HrDatePreset,
  HrInterviewFilterState,
  HrInterviewSortOption,
  canHrOnboardCandidate,
  computeCandidateKycProgress,
  computeHrRecruitmentAnalytics,
  filterAndSortHrCandidates,
  filterAndSortHrInterviews,
  flattenCandidateInterviews,
  getCandidateLatestRating,
} from '@/lib/hrRecruitment';
import { buildHrReminderTemplates } from '@/lib/hrReminders';
import { downloadCandidateOfferLetterPdf } from '@/lib/hrOfferLetterPdf';
import { requestManagerApprovalForCandidateAction } from '@/services/hrService';
import { toast } from 'sonner';
import {
  CandidateDetailModal,
  OnboardCandidateModal,
  QuickLogInterviewModal,
} from './HrModals';
import { HrFunnelAnalyticsPanel, HrTeamQualityPanel } from './HrAnalyticsTabs';
import HrEodReportTab from './HrEodReportTab';
import {
  Plus,
  UserPlus,
  Search,
  SlidersHorizontal,
  Download,
  Star,
  Calendar,
  Phone,
  ShieldCheck,
  MessageSquare,
  CheckCircle2,
  Clock,
  AlertCircle,
  BarChart3,
  Award,
  Users,
  ClipboardList,
  ClipboardCheck,
  LayoutGrid,
  Table as TableIcon,
  RotateCcw,
  FileText,
  FileDown,
  Eye,
  Briefcase,
  Lock,
  Send,
} from 'lucide-react';

type HubTab = 'interviews' | 'candidates' | 'hires' | 'eod' | 'analytics' | 'team';

const DATE_PRESETS: { value: HrDatePreset; label: string }[] = [
  { value: 'all', label: 'All Dates' },
  { value: 'today', label: 'Today (IST)' },
  { value: 'yesterday', label: 'Yesterday' },
  { value: 'last_7d', label: 'Last 7 Days' },
  { value: 'last_30d', label: 'Last 30 Days' },
  { value: 'this_month', label: 'This Month' },
  { value: 'last_month', label: 'Last Month' },
  { value: 'custom', label: 'Custom Range' },
];

function csvCell(val: unknown): string {
  const s = String(val ?? '').replace(/\r?\n/g, ' ');
  if (s.includes(',') || s.includes('"')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function downloadCsv(filename: string, headers: string[], rows: unknown[][]) {
  const lines = [headers.map(csvCell).join(','), ...rows.map((r) => r.map(csvCell).join(','))];
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function HrRecruitmentHub({
  initialCandidates,
  initialDailyReports = [],
  initialChannelSpends = [],
  employees,
  leads,
  currentUserId = '',
  currentUserName = 'HR Team',
  currentUserRole,
  todayIST,
}: {
  initialCandidates: HrCandidateRecord[];
  initialDailyReports?: HrDailyReportRecord[];
  initialChannelSpends?: HrChannelSpendRecord[];
  employees: Employee[];
  leads: Lead[];
  currentUserId?: string;
  currentUserName?: string;
  currentUserRole: string;
  todayIST: string;
}) {
  const [candidates, setCandidates] = useState<HrCandidateRecord[]>(initialCandidates);
  const [dailyReports, setDailyReports] = useState<HrDailyReportRecord[]>(initialDailyReports);
  const [channelSpends, setChannelSpends] = useState<HrChannelSpendRecord[]>(initialChannelSpends);
  const [activeTab, setActiveTab] = useState<HubTab>('interviews');
  const [candidateViewMode, setCandidateViewMode] = useState<'table' | 'board'>('table');

  // Filters
  const [ivFilters, setIvFilters] = useState<HrInterviewFilterState>(DEFAULT_HR_INTERVIEW_FILTERS);
  const [candFilters, setCandFilters] = useState<HrCandidateFilterState>(
    DEFAULT_HR_CANDIDATE_FILTERS
  );
  const [showMoreIvFilters, setShowMoreIvFilters] = useState(false);
  const [showMoreCandFilters, setShowMoreCandFilters] = useState(false);

  // Pagination
  const [ivPage, setIvPage] = useState(1);
  const [candPage, setCandPage] = useState(1);
  const pageSize = 50;

  // Modals
  const [logModalState, setLogModalState] = useState<{
    open: boolean;
    mode: 'new_interview' | 'next_round' | 'new_candidate';
    candidate: HrCandidateRecord | null;
  }>({ open: false, mode: 'new_interview', candidate: null });
  const [selectedCandidateId, setSelectedCandidateId] = useState<string | null>(null);
  const [onboardCandidateId, setOnboardCandidateId] = useState<string | null>(null);

  const isLeadership = currentUserRole === 'Manager' || currentUserRole === 'COO';
  const empMap = useMemo(() => new Map(employees.map((e) => [e.id, e])), [employees]);
  const hrAndLeadership = useMemo(
    () =>
      employees.filter((e) => e.role === 'HR' || e.role === 'Manager' || e.role === 'COO'),
    [employees]
  );

  // Leads per employee for post-hire performance badge
  const leadsByEmp = useMemo(() => {
    const map = new Map<string, { leads: number; won: number }>();
    for (const l of leads) {
      const owner = l.status === 'Converted' && l.closerId ? l.closerId : l.employeeId;
      if (!owner) continue;
      const cur = map.get(owner) || { leads: 0, won: 0 };
      cur.leads += 1;
      if (l.status === 'Converted') cur.won += 1;
      map.set(owner, cur);
    }
    return map;
  }, [leads]);

  const analytics = useMemo(
    () => computeHrRecruitmentAnalytics({ candidates, employees, leads, channelSpends }),
    [candidates, employees, leads, channelSpends]
  );

  const unreviewedEodCount = useMemo(
    () => dailyReports.filter((r) => !r.managerReviewed).length,
    [dailyReports]
  );

  function upsertDailyReport(rep: HrDailyReportRecord) {
    setDailyReports((prev) => {
      const idx = prev.findIndex((r) => r.id === rep.id);
      if (idx === -1) return [rep, ...prev];
      const next = [...prev];
      next[idx] = rep;
      return next;
    });
  }

  function upsertChannelSpend(sp: HrChannelSpendRecord) {
    setChannelSpends((prev) => {
      const idx = prev.findIndex((x) => x.id === sp.id);
      if (idx === -1) return [sp, ...prev];
      const next = [...prev];
      next[idx] = sp;
      return next;
    });
  }

  function removeChannelSpend(spendId: string) {
    setChannelSpends((prev) => prev.filter((x) => x.id !== spendId));
  }

  const allInterviewRows = useMemo(() => flattenCandidateInterviews(candidates), [candidates]);

  const filteredInterviews = useMemo(
    () => filterAndSortHrInterviews(allInterviewRows, ivFilters, employees),
    [allInterviewRows, ivFilters, employees]
  );

  const filteredCandidates = useMemo(
    () => filterAndSortHrCandidates(candidates, candFilters, employees),
    [candidates, candFilters, employees]
  );

  const hiresAndOffersList = useMemo(
    () =>
      candidates
        .filter((c) => ['OFFER_EXTENDED', 'HIRED', 'ONBOARDED'].includes(c.stage))
        .sort((a, b) => {
          const priority = (s: string) => (s === 'HIRED' ? 0 : s === 'OFFER_EXTENDED' ? 1 : 2);
          const pDiff = priority(a.stage) - priority(b.stage);
          if (pDiff !== 0) return pDiff;
          return (b.hiredAt || b.updatedAt).localeCompare(a.hiredAt || a.updatedAt);
        }),
    [candidates]
  );

  const stageCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const c of candidates) {
      map[c.stage] = (map[c.stage] || 0) + 1;
    }
    return map;
  }, [candidates]);

  const selectedCandidate = useMemo(
    () => candidates.find((c) => c.id === selectedCandidateId) || null,
    [candidates, selectedCandidateId]
  );
  const onboardCandidate = useMemo(
    () => candidates.find((c) => c.id === onboardCandidateId) || null,
    [candidates, onboardCandidateId]
  );

  function upsertCandidate(updated: HrCandidateRecord) {
    setCandidates((prev) => {
      const idx = prev.findIndex((c) => c.id === updated.id);
      if (idx === -1) return [updated, ...prev];
      const next = [...prev];
      next[idx] = updated;
      return next;
    });
  }

  function removeCandidate(candidateId: string) {
    setCandidates((prev) => prev.filter((c) => c.id !== candidateId));
  }

  function toggleStageFilter(stageValue: string) {
    setCandPage(1);
    setCandFilters((prev) => ({
      ...prev,
      stages: prev.stages.includes(stageValue)
        ? prev.stages.filter((s) => s !== stageValue)
        : [...prev.stages, stageValue],
    }));
  }

  function handleExportInterviewsCsv() {
    downloadCsv(
      `hr-interviews-${todayIST}.csv`,
      [
        'Date (IST)',
        'Candidate Name',
        'Phone',
        'Email',
        'Role Applied',
        'Source',
        'Round #',
        'Round Type',
        'Mode',
        'Duration (min)',
        'Interviewer',
        'Outcome',
        'Overall Rating',
        'Comm',
        'Sales',
        'Exp',
        'Attitude',
        'Candidate Stage',
        'Strengths',
        'Concerns',
        'Summary',
        'Manager Comment',
      ],
      filteredInterviews.map((iv) => [
        iv.interviewDateIST,
        iv.candidate.fullName,
        iv.candidate.phone,
        iv.candidate.email || '',
        iv.candidate.roleApplied,
        iv.candidate.source,
        iv.roundNumber,
        iv.roundType,
        iv.mode,
        iv.durationMinutes,
        empMap.get(iv.interviewerId)?.name || 'HR',
        iv.outcome,
        iv.overallRating ?? '',
        iv.communicationScore ?? '',
        iv.salesAptitudeScore ?? '',
        iv.experienceScore ?? '',
        iv.attitudeScore ?? '',
        iv.candidate.stage,
        iv.strengths,
        iv.concerns,
        iv.summaryNotes,
        iv.managerComment || '',
      ])
    );
  }

  function handleExportCandidatesCsv() {
    downloadCsv(
      `hr-candidates-hires-${todayIST}.csv`,
      [
        'Candidate Name',
        'Phone',
        'Email',
        'City',
        'Role Applied',
        'Source',
        'Stage',
        'Interviews Count',
        'Latest Rating',
        'Expected ₹/mo',
        'Offered ₹/mo',
        'Expected Joining',
        'Joining Status',
        'Hired Date (IST)',
        'Onboarded in CRM',
        'HR Owner',
        'Manager Review',
        'Manager Feedback',
        'Rejection Reason',
        'Notes',
      ],
      filteredCandidates.map((c) => [
        c.fullName,
        c.phone,
        c.email || '',
        c.city || '',
        c.roleApplied,
        c.source,
        c.stage,
        c.interviews.length,
        getCandidateLatestRating(c) ?? '',
        c.expectedCtcMonthly ?? '',
        c.offeredCtcMonthly ?? '',
        c.expectedJoiningDate || '',
        c.joiningStatus || '',
        c.hiredDateIST || '',
        c.onboardedEmployeeId ? 'Yes' : 'No',
        empMap.get(c.ownerHrId)?.name || 'HR',
        c.managerReviewStatus,
        c.managerFeedback || '',
        c.rejectionReason || '',
        c.notes,
      ])
    );
  }

  const pagedInterviews = filteredInterviews.slice((ivPage - 1) * pageSize, ivPage * pageSize);
  const totalIvPages = Math.max(1, Math.ceil(filteredInterviews.length / pageSize));

  const pagedCandidates = filteredCandidates.slice((candPage - 1) * pageSize, candPage * pageSize);
  const totalCandPages = Math.max(1, Math.ceil(filteredCandidates.length / pageSize));

  const boardColumns = [
    'SOURCED',
    'INTERVIEW_SCHEDULED',
    'INTERVIEWED',
    'SHORTLISTED',
    'OFFER_EXTENDED',
    'HIRED',
    'ONBOARDED',
    'REJECTED',
  ];

  return (
    <div className="w-full space-y-5 min-w-0">
      {/* Top Executive Header */}
      <div className="bg-gradient-to-r from-slate-950 via-indigo-950 to-slate-900 text-white p-5 rounded-3xl shadow-md border border-indigo-500/30 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-indigo-500/25 text-indigo-200 border border-indigo-400/30">
              <Briefcase size={12} /> HR Recruitment &amp; Interview Log
            </span>
            {isLeadership && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-500/20 text-amber-300 border border-amber-400/30">
                <ShieldCheck size={12} /> Manager / COO Oversight Enabled
              </span>
            )}
          </div>
          <h1 className="text-2xl md:text-3xl font-serif font-black tracking-tight">
            HR Interviews &amp; Hiring Tracker
          </h1>
          <p className="text-xs text-slate-300 max-w-2xl">
            Log every candidate interview, structured 1–5 scorecard, offer, and hire. Onboard hired
            candidates directly to the Team Directory and track progress toward the{' '}
            <strong className="text-emerald-300">30 hires/month</strong> aim.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() =>
              setLogModalState({ open: true, mode: 'new_candidate', candidate: null })
            }
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/15 text-xs font-bold transition-colors"
          >
            <UserPlus size={15} /> Add Candidate
          </button>
          <button
            type="button"
            onClick={() =>
              setLogModalState({ open: true, mode: 'new_interview', candidate: null })
            }
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs sm:text-sm font-black shadow-md transition-colors"
          >
            <Plus size={16} /> Log Interview
          </button>
        </div>
      </div>

      {/* Compact Live KPI Pulse + Action Alerts */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="bg-white dark:bg-gray-900 p-3.5 rounded-2xl border border-gray-200/80 dark:border-gray-800">
          <p className="text-[11px] font-semibold text-gray-500">Interviews Today</p>
          <p className="text-2xl font-black text-indigo-600 dark:text-indigo-400 tabular-nums mt-0.5">
            {analytics.interviews.today}
          </p>
          <p className="text-[10px] text-gray-400 mt-0.5">
            Week: {analytics.interviews.week} • Mo: {analytics.interviews.month}
          </p>
        </div>

        <div className="bg-white dark:bg-gray-900 p-3.5 rounded-2xl border border-gray-200/80 dark:border-gray-800">
          <p className="text-[11px] font-semibold text-gray-500">Hires This Month</p>
          <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400 tabular-nums mt-0.5">
            {analytics.hires.month}
            <span className="text-xs font-bold text-gray-400"> / {analytics.hires.monthlyAim}</span>
          </p>
          <div className="w-full h-1.5 rounded-full bg-gray-100 dark:bg-gray-800 mt-1.5 overflow-hidden">
            <div
              className="h-full bg-emerald-500 rounded-full"
              style={{ width: `${Math.min(100, analytics.hires.monthlyProgressPct)}%` }}
            />
          </div>
        </div>

        <div className="bg-white dark:bg-gray-900 p-3.5 rounded-2xl border border-gray-200/80 dark:border-gray-800">
          <p className="text-[11px] font-semibold text-gray-500">Active Offers</p>
          <p className="text-2xl font-black text-amber-600 dark:text-amber-400 tabular-nums mt-0.5">
            {analytics.hires.offersExtendedActive}
          </p>
          <p className="text-[10px] text-gray-400 mt-0.5">
            Accept Rate: {analytics.funnel.offerAcceptancePct}%
          </p>
        </div>

        <button
          type="button"
          onClick={() => setActiveTab('hires')}
          className="text-left bg-white dark:bg-gray-900 p-3.5 rounded-2xl border border-gray-200/80 dark:border-gray-800 hover:border-emerald-400 transition-colors"
        >
          <p className="text-[11px] font-semibold text-gray-500">Pending CRM Onboard</p>
          <p className="text-2xl font-black text-teal-600 dark:text-teal-400 tabular-nums mt-0.5">
            {analytics.hires.pendingOnboardingCount}
          </p>
          <p className="text-[10px] text-teal-600 dark:text-teal-400 font-semibold mt-0.5">
            {analytics.hires.onboardedCount} onboarded total →
          </p>
        </button>

        <div className="bg-white dark:bg-gray-900 p-3.5 rounded-2xl border border-gray-200/80 dark:border-gray-800">
          <p className="text-[11px] font-semibold text-gray-500">Interview → Hire</p>
          <p className="text-2xl font-black text-violet-600 dark:text-violet-400 tabular-nums mt-0.5">
            {analytics.funnel.interviewToHirePct}%
          </p>
          <p className="text-[10px] text-gray-400 mt-0.5">
            No-Show: {analytics.interviews.noShowRateMonthPct}%
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setActiveTab('candidates');
            setCandFilters({
              ...DEFAULT_HR_CANDIDATE_FILTERS,
              managerReviewStatus:
                analytics.alerts.awaitingManagerReviewCount > 0 ? 'NEEDS_REVIEW' : 'all',
            });
          }}
          className="text-left bg-white dark:bg-gray-900 p-3.5 rounded-2xl border border-gray-200/80 dark:border-gray-800 hover:border-indigo-400 transition-colors"
        >
          <p className="text-[11px] font-semibold text-gray-500">Alerts / Follow-Ups</p>
          <p className="text-2xl font-black text-rose-600 dark:text-rose-400 tabular-nums mt-0.5">
            {analytics.alerts.followUpsDueCount + analytics.alerts.scheduledTodayCount}
          </p>
          <p className="text-[10px] text-gray-400 mt-0.5">
            {analytics.alerts.scheduledTodayCount} sched today •{' '}
            {analytics.alerts.awaitingManagerReviewCount} review
          </p>
        </button>
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white/90 dark:bg-gray-900/90 p-2 rounded-2xl border border-gray-200/80 dark:border-gray-800 shadow-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            {
              id: 'interviews' as const,
              label: 'Interview Log',
              badge: allInterviewRows.length,
              icon: ClipboardList,
            },
            {
              id: 'candidates' as const,
              label: 'Candidates Pipeline',
              badge: candidates.length,
              icon: Users,
            },
            {
              id: 'hires' as const,
              label: 'Hires & Onboarding',
              badge: hiresAndOffersList.length,
              icon: CheckCircle2,
            },
            {
              id: 'eod' as const,
              label: 'Daily EOD & Quota',
              badge: isLeadership ? unreviewedEodCount : dailyReports.length,
              icon: ClipboardCheck,
            },
            {
              id: 'analytics' as const,
              label: 'Funnel, ROI & Survival',
              icon: BarChart3,
            },
            {
              id: 'team' as const,
              label: 'HR Team & Quality of Hire',
              icon: Award,
            },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all ${
                  active
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800'
                }`}
              >
                <Icon size={15} />
                <span>{tab.label}</span>
                {tab.badge !== undefined && (
                  <span
                    className={`text-[10px] font-black px-1.5 py-0.5 rounded-full tabular-nums ${
                      active
                        ? 'bg-white/20 text-white'
                        : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300'
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* ============================================================ */}
      {/* TAB 1: INTERVIEW LOG (ALL INTERVIEWS TAKEN)                  */}
      {/* ============================================================ */}
      {activeTab === 'interviews' && (
        <section className="bg-white dark:bg-gray-900 p-4 md:p-6 rounded-3xl border border-gray-200/80 dark:border-gray-800 shadow-xs space-y-4">
          {/* Primary Filter Row */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 min-w-[220px]">
              <Search
                size={15}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
              />
              <input
                type="text"
                value={ivFilters.search}
                onChange={(e) => {
                  setIvPage(1);
                  setIvFilters((p) => ({ ...p, search: e.target.value }));
                }}
                placeholder="Search candidate, phone, role, interviewer, strengths, notes..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-950 text-xs sm:text-sm"
              />
            </div>

            <select
              value={ivFilters.datePreset}
              onChange={(e) => {
                setIvPage(1);
                setIvFilters((p) => ({ ...p, datePreset: e.target.value as HrDatePreset }));
              }}
              className="px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-950 text-xs font-semibold"
            >
              {DATE_PRESETS.map((d) => (
                <option key={d.value} value={d.value}>
                  {d.label}
                </option>
              ))}
            </select>

            <select
              value={ivFilters.sortBy}
              onChange={(e) =>
                setIvFilters((p) => ({ ...p, sortBy: e.target.value as HrInterviewSortOption }))
              }
              className="px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-950 text-xs font-semibold"
            >
              <option value="interviewDate_desc">Date: Newest First</option>
              <option value="interviewDate_asc">Date: Oldest First</option>
              <option value="rating_desc">Rating: High → Low</option>
              <option value="rating_asc">Rating: Low → High</option>
              <option value="duration_desc">Duration: Longest First</option>
            </select>

            <button
              type="button"
              onClick={() => setShowMoreIvFilters((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-bold transition-colors ${
                showMoreIvFilters
                  ? 'bg-indigo-50 border-indigo-300 text-indigo-700 dark:bg-indigo-950/40 dark:border-indigo-700 dark:text-indigo-300'
                  : 'bg-white dark:bg-gray-950 border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300'
              }`}
            >
              <SlidersHorizontal size={13} /> Filters
            </button>

            <button
              type="button"
              onClick={handleExportInterviewsCsv}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-950 text-xs font-bold text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800"
            >
              <Download size={13} /> CSV
            </button>
          </div>

          {/* Quick Outcome Filter Pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setIvPage(1);
                setIvFilters((p) => ({ ...p, outcome: 'all' }));
              }}
              className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                ivFilters.outcome === 'all'
                  ? 'bg-gray-900 text-white border-gray-900 dark:bg-white dark:text-gray-900'
                  : 'bg-gray-50 dark:bg-gray-800/60 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-gray-700'
              }`}
            >
              All ({allInterviewRows.length})
            </button>
            {HR_INTERVIEW_OUTCOMES.map((o) => {
              const count = allInterviewRows.filter((r) => r.outcome === o.value).length;
              const active = ivFilters.outcome === o.value;
              return (
                <button
                  key={o.value}
                  type="button"
                  onClick={() => {
                    setIvPage(1);
                    setIvFilters((p) => ({ ...p, outcome: active ? 'all' : o.value }));
                  }}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition-all ${
                    active ? 'ring-2 ring-indigo-500 ' + o.colorClass : o.colorClass + ' opacity-80 hover:opacity-100'
                  }`}
                >
                  {o.label} ({count})
                </button>
              );
            })}
          </div>

          {/* Expanded Interview Filters */}
          {showMoreIvFilters && (
            <div className="p-4 rounded-2xl bg-gray-50 dark:bg-gray-950/60 border border-gray-200/80 dark:border-gray-800 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
              <div>
                <label className="text-[10px] font-bold uppercase text-gray-500">Round Type</label>
                <select
                  value={ivFilters.roundType}
                  onChange={(e) => {
                    setIvPage(1);
                    setIvFilters((p) => ({ ...p, roundType: e.target.value }));
                  }}
                  className="mt-1 w-full px-2.5 py-1.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900"
                >
                  <option value="all">All Rounds</option>
                  {HR_INTERVIEW_ROUNDS.map((r) => (
                    <option key={r.value} value={r.value}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase text-gray-500">Mode</label>
                <select
                  value={ivFilters.mode}
                  onChange={(e) => {
                    setIvPage(1);
                    setIvFilters((p) => ({ ...p, mode: e.target.value }));
                  }}
                  className="mt-1 w-full px-2.5 py-1.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900"
                >
                  <option value="all">All Modes</option>
                  {HR_INTERVIEW_MODES.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase text-gray-500">Role</label>
                <select
                  value={ivFilters.roleApplied}
                  onChange={(e) => {
                    setIvPage(1);
                    setIvFilters((p) => ({ ...p, roleApplied: e.target.value }));
                  }}
                  className="mt-1 w-full px-2.5 py-1.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900"
                >
                  <option value="all">All Roles</option>
                  {HR_RECRUITMENT_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase text-gray-500">Interviewer</label>
                <select
                  value={ivFilters.interviewerId}
                  onChange={(e) => {
                    setIvPage(1);
                    setIvFilters((p) => ({ ...p, interviewerId: e.target.value }));
                  }}
                  className="mt-1 w-full px-2.5 py-1.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900"
                >
                  <option value="all">All Interviewers</option>
                  {hrAndLeadership.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.name} ({e.role})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase text-gray-500">Min Rating</label>
                <select
                  value={ivFilters.minRating}
                  onChange={(e) => {
                    setIvPage(1);
                    setIvFilters((p) => ({ ...p, minRating: e.target.value }));
                  }}
                  className="mt-1 w-full px-2.5 py-1.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900"
                >
                  <option value="all">Any Rating</option>
                  <option value="3">≥ 3.0 Stars</option>
                  <option value="3.5">≥ 3.5 Stars</option>
                  <option value="4">≥ 4.0 Stars</option>
                  <option value="4.5">≥ 4.5 Stars</option>
                </select>
              </div>
              <div className="flex items-end">
                <button
                  type="button"
                  onClick={() => {
                    setIvPage(1);
                    setIvFilters(DEFAULT_HR_INTERVIEW_FILTERS);
                  }}
                  className="w-full inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-xl bg-gray-200 dark:bg-gray-800 hover:bg-gray-300 dark:hover:bg-gray-700 font-bold"
                >
                  <RotateCcw size={12} /> Reset
                </button>
              </div>

              {ivFilters.datePreset === 'custom' && (
                <>
                  <div>
                    <label className="text-[10px] font-bold uppercase text-gray-500">From (IST)</label>
                    <input
                      type="date"
                      value={ivFilters.dateFrom}
                      onChange={(e) => setIvFilters((p) => ({ ...p, dateFrom: e.target.value }))}
                      className="mt-1 w-full px-2.5 py-1.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold uppercase text-gray-500">To (IST)</label>
                    <input
                      type="date"
                      value={ivFilters.dateTo}
                      onChange={(e) => setIvFilters((p) => ({ ...p, dateTo: e.target.value }))}
                      className="mt-1 w-full px-2.5 py-1.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900"
                    />
                  </div>
                </>
              )}
            </div>
          )}

          {/* Interview Table */}
          {pagedInterviews.length === 0 ? (
            <div className="p-10 text-center rounded-2xl border border-dashed border-gray-200 dark:border-gray-800 space-y-2">
              <p className="text-sm font-bold text-gray-700 dark:text-gray-300">
                No interviews match the current filters.
              </p>
              <p className="text-xs text-gray-500">
                Click <strong>+ Log Interview</strong> at the top right to log your first candidate
                interview.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="border-b border-gray-100 dark:border-gray-800 text-[10px] uppercase tracking-wider text-gray-500">
                    <th className="py-2.5 pr-3">Date (IST)</th>
                    <th className="py-2.5 px-3">Candidate &amp; Role</th>
                    <th className="py-2.5 px-3">Round &amp; Mode</th>
                    <th className="py-2.5 px-3">Interviewer</th>
                    <th className="py-2.5 px-3">Scorecard</th>
                    <th className="py-2.5 px-3">Outcome &amp; Stage</th>
                    <th className="py-2.5 px-3">Notes / Manager</th>
                    <th className="py-2.5 pl-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-gray-800/70">
                  {pagedInterviews.map((iv) => {
                    const interviewer = empMap.get(iv.interviewerId);
                    const outcomeMeta = HR_INTERVIEW_OUTCOMES.find((o) => o.value === iv.outcome);
                    const stageMeta = HR_CANDIDATE_STAGES.find((s) => s.value === iv.candidate.stage);
                    const roundLabel =
                      HR_INTERVIEW_ROUNDS.find((r) => r.value === iv.roundType)?.label ||
                      iv.roundType;
                    const modeLabel =
                      HR_INTERVIEW_MODES.find((m) => m.value === iv.mode)?.label || iv.mode;

                    return (
                      <tr
                        key={iv.id}
                        className="hover:bg-gray-50/70 dark:hover:bg-gray-800/40 transition-colors"
                      >
                        <td className="py-3 pr-3 whitespace-nowrap">
                          <div className="font-bold text-gray-900 dark:text-white tabular-nums">
                            {iv.interviewDateIST}
                          </div>
                          <div className="text-[10px] text-gray-400 flex items-center gap-1">
                            <Clock size={10} /> {iv.durationMinutes} min
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <button
                            type="button"
                            onClick={() => setSelectedCandidateId(iv.candidateId)}
                            className="font-bold text-gray-900 dark:text-white hover:text-indigo-600 dark:hover:text-indigo-400 text-left"
                          >
                            {iv.candidate.fullName}
                          </button>
                          <div className="text-[11px] text-gray-500 flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-indigo-600 dark:text-indigo-400">
                              {iv.candidate.roleApplied}
                            </span>
                            <span className="inline-flex items-center gap-0.5">
                              <Phone size={10} /> {iv.candidate.phone}
                            </span>
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-800">
                              {iv.candidate.source}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <div className="font-semibold text-gray-800 dark:text-gray-200">
                            R{iv.roundNumber}: {roundLabel}
                          </div>
                          <div className="text-[10px] text-gray-500">{modeLabel}</div>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <div className="font-semibold text-gray-800 dark:text-gray-200">
                            {interviewer?.name || 'HR'}
                          </div>
                          <div className="text-[10px] text-gray-400">{interviewer?.role || 'HR'}</div>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          {iv.overallRating ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 font-black tabular-nums">
                              <Star size={11} className="fill-amber-500 text-amber-500" />
                              {iv.overallRating.toFixed(1)} / 5
                            </span>
                          ) : (
                            <span className="text-gray-400">—</span>
                          )}
                        </td>
                        <td className="py-3 px-3 space-y-1">
                          <div>
                            <span
                              className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                                outcomeMeta?.colorClass || 'bg-gray-100 text-gray-700'
                              }`}
                            >
                              {outcomeMeta?.label || iv.outcome}
                            </span>
                          </div>
                          <div>
                            <span
                              className={`inline-block text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                                stageMeta?.colorClass || 'bg-gray-100 text-gray-600'
                              }`}
                            >
                              Stage: {stageMeta?.shortLabel || iv.candidate.stage}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-3 max-w-[220px]">
                          <p className="text-[11px] text-gray-600 dark:text-gray-300 line-clamp-2">
                            {iv.summaryNotes || iv.strengths || iv.concerns || '—'}
                          </p>
                          {iv.managerComment && (
                            <p className="text-[10px] text-indigo-600 dark:text-indigo-400 font-semibold mt-0.5 flex items-center gap-1">
                              <MessageSquare size={10} /> Mgr comment
                            </p>
                          )}
                        </td>
                        <td className="py-3 pl-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {(() => {
                              const templates = buildHrReminderTemplates({
                                candidate: iv.candidate,
                                hrName: currentUserName,
                                interviewDate: iv.interviewDateIST,
                              });
                              const targetId =
                                iv.outcome === 'NO_SHOW'
                                  ? 'no_show_reschedule'
                                  : iv.outcome === 'PENDING'
                                  ? 'same_day_reminder'
                                  : 'interview_invite';
                              const tmpl = templates.find((t) => t.id === targetId);
                              return tmpl?.whatsappUrl ? (
                                <a
                                  href={tmpl.whatsappUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="p-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100"
                                  title={`WhatsApp: ${tmpl.shortLabel}`}
                                >
                                  <Send size={12} />
                                </a>
                              ) : null;
                            })()}
                            <button
                              type="button"
                              onClick={() => setSelectedCandidateId(iv.candidateId)}
                              className="px-2.5 py-1 rounded-lg bg-gray-100 dark:bg-gray-800 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 text-gray-700 dark:text-gray-200 font-bold"
                            >
                              <Eye size={12} className="inline mr-1" />
                              View
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setLogModalState({
                                  open: true,
                                  mode: 'next_round',
                                  candidate: iv.candidate,
                                })
                              }
                              className="px-2 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 font-bold hover:bg-indigo-100"
                              title="Log Next Round"
                            >
                              +R{iv.candidate.interviews.length + 1}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {totalIvPages > 1 && (
            <div className="flex items-center justify-between pt-2 text-xs text-gray-500">
              <span>
                Showing {(ivPage - 1) * pageSize + 1}–
                {Math.min(ivPage * pageSize, filteredInterviews.length)} of{' '}
                {filteredInterviews.length} interviews
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={ivPage <= 1}
                  onClick={() => setIvPage((p) => p - 1)}
                  className="px-3 py-1 rounded-lg border border-gray-200 dark:border-gray-700 disabled:opacity-40"
                >
                  Prev
                </button>
                <span className="font-bold">
                  {ivPage} / {totalIvPages}
                </span>
                <button
                  type="button"
                  disabled={ivPage >= totalIvPages}
                  onClick={() => setIvPage((p) => p + 1)}
                  className="px-3 py-1 rounded-lg border border-gray-200 dark:border-gray-700 disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      {/* ============================================================ */}
      {/* TAB 2: CANDIDATES PIPELINE                                   */}
      {/* ============================================================ */}
      {activeTab === 'candidates' && (
        <section className="bg-white dark:bg-gray-900 p-4 md:p-6 rounded-3xl border border-gray-200/80 dark:border-gray-800 shadow-xs space-y-4">
          {/* Primary Filter Row */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 min-w-[220px]">
              <Search
                size={15}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
              />
              <input
                type="text"
                value={candFilters.search}
                onChange={(e) => {
                  setCandPage(1);
                  setCandFilters((p) => ({ ...p, search: e.target.value }));
                }}
                placeholder="Search name, phone, email, city, company, HR owner, notes..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-950 text-xs sm:text-sm"
              />
            </div>

            <select
              value={candFilters.sortBy}
              onChange={(e) =>
                setCandFilters((p) => ({ ...p, sortBy: e.target.value as HrCandidateSortOption }))
              }
              className="px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-950 text-xs font-semibold"
            >
              <option value="createdAt_desc">Added: Newest First</option>
              <option value="updatedAt_desc">Recently Updated</option>
              <option value="rating_desc">Rating: High → Low</option>
              <option value="hiredAt_desc">Hired Date: Newest</option>
              <option value="joining_asc">Joining Date: Soonest</option>
              <option value="interviews_desc">Most Interviews</option>
              <option value="name_asc">Name: A → Z</option>
            </select>

            <div className="inline-flex rounded-xl border border-gray-200 dark:border-gray-700 p-0.5 bg-gray-50 dark:bg-gray-950">
              <button
                type="button"
                onClick={() => setCandidateViewMode('table')}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1 ${
                  candidateViewMode === 'table'
                    ? 'bg-white dark:bg-gray-800 shadow-xs text-indigo-600'
                    : 'text-gray-500'
                }`}
              >
                <TableIcon size={13} /> Table
              </button>
              <button
                type="button"
                onClick={() => setCandidateViewMode('board')}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1 ${
                  candidateViewMode === 'board'
                    ? 'bg-white dark:bg-gray-800 shadow-xs text-indigo-600'
                    : 'text-gray-500'
                }`}
              >
                <LayoutGrid size={13} /> Pipeline
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowMoreCandFilters((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-bold ${
                showMoreCandFilters
                  ? 'bg-indigo-50 border-indigo-300 text-indigo-700 dark:bg-indigo-950/40 dark:border-indigo-700 dark:text-indigo-300'
                  : 'bg-white dark:bg-gray-950 border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300'
              }`}
            >
              <SlidersHorizontal size={13} /> All Filters
            </button>

            <button
              type="button"
              onClick={handleExportCandidatesCsv}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-950 text-xs font-bold text-gray-700 dark:text-gray-300"
            >
              <Download size={13} /> CSV
            </button>
          </div>

          {/* Multi-Select Stage Pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setCandPage(1);
                setCandFilters((p) => ({ ...p, stages: [] }));
              }}
              className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                candFilters.stages.length === 0
                  ? 'bg-gray-900 text-white border-gray-900 dark:bg-white dark:text-gray-900'
                  : 'bg-gray-50 dark:bg-gray-800 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-gray-700'
              }`}
            >
              All Stages ({candidates.length})
            </button>
            {HR_CANDIDATE_STAGES.map((st) => {
              const cnt = stageCounts[st.value] || 0;
              const active = candFilters.stages.includes(st.value);
              return (
                <button
                  key={st.value}
                  type="button"
                  onClick={() => toggleStageFilter(st.value)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border transition-all ${
                    active ? 'ring-2 ring-indigo-500 ' + st.colorClass : st.colorClass + ' opacity-80 hover:opacity-100'
                  }`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full ${st.dotClass}`} />
                  {st.shortLabel} ({cnt})
                </button>
              );
            })}
          </div>

          {/* Expanded Candidate Filters */}
          {showMoreCandFilters && (
            <div className="p-4 rounded-2xl bg-gray-50 dark:bg-gray-950/60 border border-gray-200/80 dark:border-gray-800 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3 text-xs">
              <div>
                <label className="text-[10px] font-bold uppercase text-gray-500">Role</label>
                <select
                  value={candFilters.roleApplied}
                  onChange={(e) => setCandFilters((p) => ({ ...p, roleApplied: e.target.value }))}
                  className="mt-1 w-full px-2.5 py-1.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900"
                >
                  <option value="all">All Roles</option>
                  {HR_RECRUITMENT_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase text-gray-500">Source</label>
                <select
                  value={candFilters.source}
                  onChange={(e) => setCandFilters((p) => ({ ...p, source: e.target.value }))}
                  className="mt-1 w-full px-2.5 py-1.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900"
                >
                  <option value="all">All Channels</option>
                  {HR_SOURCES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase text-gray-500">HR Owner</label>
                <select
                  value={candFilters.ownerHrId}
                  onChange={(e) => setCandFilters((p) => ({ ...p, ownerHrId: e.target.value }))}
                  className="mt-1 w-full px-2.5 py-1.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900"
                >
                  <option value="all">All HR Staff</option>
                  {hrAndLeadership.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase text-gray-500">Manager Review</label>
                <select
                  value={candFilters.managerReviewStatus}
                  onChange={(e) =>
                    setCandFilters((p) => ({ ...p, managerReviewStatus: e.target.value }))
                  }
                  className="mt-1 w-full px-2.5 py-1.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900"
                >
                  <option value="all">Any Status</option>
                  {HR_MANAGER_REVIEW_STATUSES.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase text-gray-500">Onboarding</label>
                <select
                  value={candFilters.onboardingFilter}
                  onChange={(e) =>
                    setCandFilters((p) => ({
                      ...p,
                      onboardingFilter: e.target.value as HrCandidateFilterState['onboardingFilter'],
                    }))
                  }
                  className="mt-1 w-full px-2.5 py-1.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900"
                >
                  <option value="all">All</option>
                  <option value="hired_only">Hired Only</option>
                  <option value="pending_onboarding">Pending CRM Onboard</option>
                  <option value="onboarded">Onboarded to CRM</option>
                </select>
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase text-gray-500">Added Date</label>
                <select
                  value={candFilters.datePreset}
                  onChange={(e) =>
                    setCandFilters((p) => ({ ...p, datePreset: e.target.value as HrDatePreset }))
                  }
                  className="mt-1 w-full px-2.5 py-1.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900"
                >
                  {DATE_PRESETS.map((d) => (
                    <option key={d.value} value={d.value}>
                      {d.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase text-gray-500">Quick Filter</label>
                <select
                  value={candFilters.quickFlag}
                  onChange={(e) =>
                    setCandFilters((p) => ({
                      ...p,
                      quickFlag: e.target.value as HrCandidateFilterState['quickFlag'],
                    }))
                  }
                  className="mt-1 w-full px-2.5 py-1.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900"
                >
                  <option value="all">All</option>
                  <option value="followup_due">Follow-Up Due</option>
                  <option value="has_resume">Has Resume</option>
                  <option value="referred_only">Employee Referrals</option>
                </select>
              </div>
              <div className="flex items-end">
                <button
                  type="button"
                  onClick={() => {
                    setCandPage(1);
                    setCandFilters(DEFAULT_HR_CANDIDATE_FILTERS);
                  }}
                  className="w-full inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-xl bg-gray-200 dark:bg-gray-800 hover:bg-gray-300 dark:hover:bg-gray-700 font-bold"
                >
                  <RotateCcw size={12} /> Reset
                </button>
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase text-gray-500">Min Rating</label>
                <select
                  value={candFilters.minRating}
                  onChange={(e) => {
                    setCandPage(1);
                    setCandFilters((p) => ({ ...p, minRating: e.target.value }));
                  }}
                  className="mt-1 w-full px-2.5 py-1.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900"
                >
                  <option value="all">Any Rating</option>
                  <option value="3">≥ 3.0 Stars</option>
                  <option value="3.5">≥ 3.5 Stars</option>
                  <option value="4">≥ 4.0 Stars</option>
                  <option value="4.5">≥ 4.5 Stars</option>
                </select>
              </div>
              {candFilters.datePreset === 'custom' && (
                <>
                  <div>
                    <label className="text-[10px] font-bold uppercase text-gray-500">From (IST)</label>
                    <input
                      type="date"
                      value={candFilters.dateFrom}
                      onChange={(e) => {
                        setCandPage(1);
                        setCandFilters((p) => ({ ...p, dateFrom: e.target.value }));
                      }}
                      className="mt-1 w-full px-2.5 py-1.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold uppercase text-gray-500">To (IST)</label>
                    <input
                      type="date"
                      value={candFilters.dateTo}
                      onChange={(e) => {
                        setCandPage(1);
                        setCandFilters((p) => ({ ...p, dateTo: e.target.value }));
                      }}
                      className="mt-1 w-full px-2.5 py-1.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900"
                    />
                  </div>
                </>
              )}
            </div>
          )}

          {/* Table or Board */}
          {candidateViewMode === 'table' ? (
            <>
              {pagedCandidates.length === 0 ? (
                <div className="p-10 text-center rounded-2xl border border-dashed border-gray-200 dark:border-gray-800 text-xs text-gray-500">
                  No candidates match your filter criteria.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead>
                      <tr className="border-b border-gray-100 dark:border-gray-800 text-[10px] uppercase tracking-wider text-gray-500">
                        <th className="py-2.5 pr-3">Candidate</th>
                        <th className="py-2.5 px-3">Role &amp; Source</th>
                        <th className="py-2.5 px-3">Stage</th>
                        <th className="py-2.5 px-3">Rounds &amp; Rating</th>
                        <th className="py-2.5 px-3">Offer / Joining</th>
                        <th className="py-2.5 px-3">HR Owner &amp; Mgr Review</th>
                        <th className="py-2.5 pl-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 dark:divide-gray-800/70">
                      {pagedCandidates.map((c) => {
                        const stageMeta = HR_CANDIDATE_STAGES.find((s) => s.value === c.stage);
                        const reviewMeta = HR_MANAGER_REVIEW_STATUSES.find(
                          (r) => r.value === c.managerReviewStatus
                        );
                        const latestRating = getCandidateLatestRating(c);

                        return (
                          <tr
                            key={c.id}
                            className="hover:bg-gray-50/70 dark:hover:bg-gray-800/40 transition-colors"
                          >
                            <td className="py-3 pr-3">
                              <button
                                type="button"
                                onClick={() => setSelectedCandidateId(c.id)}
                                className="font-bold text-gray-900 dark:text-white hover:text-indigo-600 dark:hover:text-indigo-400 text-left flex items-center gap-1.5"
                              >
                                <span>{c.fullName}</span>
                                {c.resumeUrl && (
                                  <FileText size={11} className="text-indigo-500 shrink-0" />
                                )}
                              </button>
                              <div className="text-[11px] text-gray-500">
                                {c.phone} {c.city ? `• ${c.city}` : ''}
                              </div>
                            </td>
                            <td className="py-3 px-3">
                              <div className="font-semibold text-indigo-600 dark:text-indigo-400">
                                {c.roleApplied}
                              </div>
                              <div className="text-[10px] text-gray-500">
                                {c.source}
                                {c.experienceYears ? ` • ${c.experienceYears}y exp` : ''}
                              </div>
                            </td>
                            <td className="py-3 px-3">
                              <span
                                className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                                  stageMeta?.colorClass || 'bg-gray-100 text-gray-700'
                                }`}
                              >
                                {stageMeta?.label || c.stage}
                              </span>
                            </td>
                            <td className="py-3 px-3 whitespace-nowrap">
                              <div className="font-semibold text-gray-800 dark:text-gray-200">
                                {c.interviews.length} round{c.interviews.length === 1 ? '' : 's'}
                              </div>
                              {latestRating !== null && (
                                <div className="text-[11px] font-bold text-amber-600 dark:text-amber-400 inline-flex items-center gap-0.5">
                                  <Star size={11} className="fill-amber-500 text-amber-500" />
                                  {latestRating.toFixed(1)}
                                </div>
                              )}
                            </td>
                            <td className="py-3 px-3 whitespace-nowrap text-[11px]">
                              {c.offeredCtcMonthly ? (
                                <div className="font-bold text-emerald-700 dark:text-emerald-400">
                                  ₹{c.offeredCtcMonthly.toLocaleString('en-IN')}/mo
                                </div>
                              ) : c.expectedCtcMonthly ? (
                                <div className="text-gray-500">
                                  Exp: ₹{c.expectedCtcMonthly.toLocaleString('en-IN')}
                                </div>
                              ) : (
                                <span className="text-gray-400">—</span>
                              )}
                              {c.expectedJoiningDate && (
                                <div className="text-[10px] text-gray-500 flex items-center gap-1">
                                  <Calendar size={10} /> Join: {c.expectedJoiningDate}
                                </div>
                              )}
                            </td>
                            <td className="py-3 px-3">
                              <div className="font-semibold text-gray-700 dark:text-gray-300">
                                {empMap.get(c.ownerHrId)?.name || 'HR'}
                              </div>
                              {c.managerReviewStatus !== 'NONE' && reviewMeta && (
                                <span
                                  className={`inline-block mt-0.5 text-[10px] font-bold px-2 py-0.5 rounded-full border ${reviewMeta.colorClass}`}
                                >
                                  {reviewMeta.label}
                                </span>
                              )}
                            </td>
                            <td className="py-3 pl-3 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setSelectedCandidateId(c.id)}
                                  className="px-2.5 py-1 rounded-lg bg-gray-100 dark:bg-gray-800 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 font-bold"
                                >
                                  Open
                                </button>
                                {(c.stage === 'HIRED' || c.stage === 'OFFER_EXTENDED') &&
                                  !c.onboardedEmployeeId && (
                                    <button
                                      type="button"
                                      onClick={() => setOnboardCandidateId(c.id)}
                                      className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
                                    >
                                      Onboard
                                    </button>
                                  )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              {totalCandPages > 1 && (
                <div className="flex items-center justify-between pt-2 text-xs text-gray-500">
                  <span>
                    Showing {(candPage - 1) * pageSize + 1}–
                    {Math.min(candPage * pageSize, filteredCandidates.length)} of{' '}
                    {filteredCandidates.length} candidates
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={candPage <= 1}
                      onClick={() => setCandPage((p) => p - 1)}
                      className="px-3 py-1 rounded-lg border border-gray-200 dark:border-gray-700 disabled:opacity-40"
                    >
                      Prev
                    </button>
                    <span className="font-bold">
                      {candPage} / {totalCandPages}
                    </span>
                    <button
                      type="button"
                      disabled={candPage >= totalCandPages}
                      onClick={() => setCandPage((p) => p + 1)}
                      className="px-3 py-1 rounded-lg border border-gray-200 dark:border-gray-700 disabled:opacity-40"
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </>
          ) : (
            /* Pipeline Board View */
            <div className="flex gap-3 overflow-x-auto pb-3">
              {boardColumns.map((colStage) => {
                const meta = HR_CANDIDATE_STAGES.find((s) => s.value === colStage)!;
                const colItems = filteredCandidates.filter((c) => c.stage === colStage);
                return (
                  <div
                    key={colStage}
                    className="min-w-[260px] max-w-[280px] shrink-0 rounded-2xl bg-gray-50 dark:bg-gray-950/60 border border-gray-200/80 dark:border-gray-800 p-3 flex flex-col gap-2.5"
                  >
                    <div className="flex items-center justify-between px-1">
                      <span className="text-xs font-bold text-gray-800 dark:text-gray-200 flex items-center gap-1.5">
                        <span className={`w-2 h-2 rounded-full ${meta.dotClass}`} />
                        {meta.shortLabel}
                      </span>
                      <span className="text-[11px] font-black px-2 py-0.5 rounded-full bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 tabular-nums">
                        {colItems.length}
                      </span>
                    </div>
                    <div className="space-y-2 max-h-[540px] overflow-y-auto">
                      {colItems.slice(0, 40).map((c) => {
                        const rating = getCandidateLatestRating(c);
                        return (
                          <div
                            key={c.id}
                            onClick={() => setSelectedCandidateId(c.id)}
                            className="cursor-pointer p-3 rounded-xl bg-white dark:bg-gray-900 border border-gray-200/80 dark:border-gray-800 hover:border-indigo-400 shadow-2xs space-y-1.5 transition-all"
                          >
                            <div className="flex items-start justify-between gap-1">
                              <p className="text-xs font-bold text-gray-900 dark:text-white leading-tight">
                                {c.fullName}
                              </p>
                              {rating !== null && (
                                <span className="inline-flex items-center gap-0.5 text-[10px] font-black text-amber-600 shrink-0">
                                  <Star size={10} className="fill-amber-500 text-amber-500" />
                                  {rating.toFixed(1)}
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400">
                              {c.roleApplied}
                            </p>
                            <div className="flex items-center justify-between text-[10px] text-gray-500">
                              <span>{c.source}</span>
                              <span>{c.interviews.length} rd</span>
                            </div>
                          </div>
                        );
                      })}
                      {colItems.length === 0 && (
                        <p className="text-[11px] text-gray-400 text-center py-4">Empty</p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* ============================================================ */}
      {/* TAB 3: HIRES & ONBOARDING TRACKER                            */}
      {/* ============================================================ */}
      {activeTab === 'hires' && (
        <section className="bg-white dark:bg-gray-900 p-4 md:p-6 rounded-3xl border border-gray-200/80 dark:border-gray-800 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-gray-900 dark:text-white">
                Offers Extended, Hires &amp; CRM Onboarding Tracker
              </h2>
              <p className="text-xs text-gray-500">
                Convert hired candidates into live CRM staff in 1 click and monitor post-hire active
                retention &amp; lead performance.
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <span className="px-2.5 py-1 rounded-full bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 font-bold">
                {analytics.hires.offersExtendedActive} Offered
              </span>
              <span className="px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 font-bold">
                {analytics.hires.pendingOnboardingCount} Ready to Onboard
              </span>
              <span className="px-2.5 py-1 rounded-full bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 font-bold">
                {analytics.hires.onboardedCount} Onboarded
              </span>
            </div>
          </div>

          {hiresAndOffersList.length === 0 ? (
            <div className="p-10 text-center rounded-2xl border border-dashed border-gray-200 dark:border-gray-800 text-xs text-gray-500">
              No candidates have reached Offer Extended or Hired yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="border-b border-gray-100 dark:border-gray-800 text-[10px] uppercase tracking-wider text-gray-500">
                    <th className="py-2.5 pr-3">Candidate &amp; Role</th>
                    <th className="py-2.5 px-3">Stage &amp; Hired Date</th>
                    <th className="py-2.5 px-3">Offered CTC</th>
                    <th className="py-2.5 px-3">Expected Joining</th>
                    <th className="py-2.5 px-3">KYC Checklist</th>
                    <th className="py-2.5 px-3">Hired By (HR)</th>
                    <th className="py-2.5 px-3">Post-Hire CRM Performance</th>
                    <th className="py-2.5 pl-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-gray-800/70">
                  {hiresAndOffersList.map((c) => {
                    const stageMeta = HR_CANDIDATE_STAGES.find((s) => s.value === c.stage);
                    const onboardedEmp = c.onboardedEmployeeId
                      ? empMap.get(c.onboardedEmployeeId)
                      : null;
                    const perf = c.onboardedEmployeeId
                      ? leadsByEmp.get(c.onboardedEmployeeId)
                      : null;
                    const joiningOverdue =
                      !c.onboardedEmployeeId &&
                      c.expectedJoiningDate &&
                      c.expectedJoiningDate <= todayIST;
                    const kyc = computeCandidateKycProgress(c);
                    const gate = canHrOnboardCandidate(c, currentUserRole);
                    const offerWa = buildHrReminderTemplates({
                      candidate: c,
                      hrName: currentUserName,
                    }).find((t) =>
                      t.id === (c.stage === 'HIRED' ? 'joining_day_welcome' : 'offer_kyc_request')
                    )?.whatsappUrl;

                    return (
                      <tr key={c.id} className="hover:bg-gray-50/70 dark:hover:bg-gray-800/40">
                        <td className="py-3 pr-3">
                          <button
                            type="button"
                            onClick={() => setSelectedCandidateId(c.id)}
                            className="font-bold text-gray-900 dark:text-white hover:text-indigo-600 text-left"
                          >
                            {c.fullName}
                          </button>
                          <div className="text-[11px] text-gray-500">
                            {c.roleApplied} • {c.phone} • {c.source}
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <span
                            className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                              stageMeta?.colorClass || 'bg-gray-100'
                            }`}
                          >
                            {stageMeta?.label || c.stage}
                          </span>
                          {c.hiredDateIST && (
                            <div className="text-[10px] text-gray-500 mt-0.5">
                              Hired: {c.hiredDateIST}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3 font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                          {c.offeredCtcMonthly
                            ? `₹${c.offeredCtcMonthly.toLocaleString('en-IN')}/mo`
                            : '—'}
                        </td>
                        <td className="py-3 px-3">
                          {c.expectedJoiningDate ? (
                            <span
                              className={`inline-flex items-center gap-1 font-semibold ${
                                joiningOverdue ? 'text-rose-600 dark:text-rose-400' : 'text-gray-700 dark:text-gray-300'
                              }`}
                            >
                              {joiningOverdue && <AlertCircle size={12} />}
                              {c.expectedJoiningDate}
                            </span>
                          ) : (
                            <span className="text-gray-400">Not set</span>
                          )}
                          {c.joiningStatus && (
                            <div className="text-[10px] text-gray-500">{c.joiningStatus}</div>
                          )}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => setSelectedCandidateId(c.id)}
                            className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                              kyc.completed === kyc.total
                                ? 'bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 border-teal-200 dark:border-teal-800'
                                : 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                            }`}
                            title={kyc.missing.length ? `Missing: ${kyc.missing.join(', ')}` : 'All KYC Complete'}
                          >
                            <ClipboardCheck size={11} /> {kyc.completed}/{kyc.total} KYC
                          </button>
                        </td>
                        <td className="py-3 px-3 font-semibold text-gray-700 dark:text-gray-300">
                          {empMap.get(c.hiredById || c.ownerHrId)?.name || 'HR'}
                        </td>
                        <td className="py-3 px-3">
                          {c.onboardedEmployeeId ? (
                            <div className="space-y-0.5">
                              <span
                                className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                  onboardedEmp
                                    ? 'bg-teal-100 dark:bg-teal-950 text-teal-800 dark:text-teal-300'
                                    : 'bg-gray-100 dark:bg-gray-800 text-gray-500'
                                }`}
                              >
                                {onboardedEmp ? '● Active in CRM' : 'Offboarded'}
                              </span>
                              <div className="text-[11px] text-gray-600 dark:text-gray-400 tabular-nums">
                                {perf?.leads || 0} leads •{' '}
                                <strong className="text-emerald-600 dark:text-emerald-400">
                                  {perf?.won || 0} converted
                                </strong>
                              </div>
                            </div>
                          ) : (
                            <span className="text-[11px] text-gray-400">Not onboarded yet</span>
                          )}
                        </td>
                        <td className="py-3 pl-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                downloadCandidateOfferLetterPdf({
                                  candidate: c,
                                  hrName: currentUserName,
                                  issueDateIST: todayIST,
                                });
                                toast.success('Offer PDF downloaded!');
                              }}
                              className="p-1.5 rounded-lg bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 hover:bg-amber-100"
                              title="Download Offer Letter PDF"
                            >
                              <FileDown size={13} />
                            </button>
                            {offerWa && (
                              <a
                                href={offerWa}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="p-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100"
                                title="Send WhatsApp Offer / Welcome Reminder"
                              >
                                <Send size={12} />
                              </a>
                            )}
                            {!c.onboardedEmployeeId ? (
                              gate.allowed ? (
                                <button
                                  type="button"
                                  onClick={() => setOnboardCandidateId(c.id)}
                                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold shadow-xs"
                                >
                                  <UserPlus size={12} /> Onboard
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const res = await requestManagerApprovalForCandidateAction(c.id);
                                    if (!res.success || !res.candidate) {
                                      toast.error(res.error || 'Failed to request approval.');
                                    } else {
                                      upsertCandidate(res.candidate);
                                      toast.success('Manager pre-hire approval requested!');
                                    }
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 border border-amber-300 dark:border-amber-700 font-bold"
                                  title={gate.reason}
                                >
                                  <Lock size={11} />
                                  {c.managerReviewStatus === 'NEEDS_REVIEW'
                                    ? 'Pending Approval'
                                    : 'Req. Approval'}
                                </button>
                              )
                            ) : (
                              <button
                                type="button"
                                onClick={() => setSelectedCandidateId(c.id)}
                                className="px-3 py-1.5 rounded-xl bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 font-bold"
                              >
                                Dossier
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* ============================================================ */}
      {/* TAB 4: DAILY EOD REPORT & QUOTA (FEATURE 1)                  */}
      {/* ============================================================ */}
      {activeTab === 'eod' && (
        <HrEodReportTab
          candidates={candidates}
          employees={employees}
          dailyReports={dailyReports}
          currentUserId={currentUserId}
          currentUserRole={currentUserRole}
          todayIST={todayIST}
          onReportSaved={upsertDailyReport}
        />
      )}

      {/* ============================================================ */}
      {/* TAB 5: FUNNEL, SOURCE ROI, SURVIVAL & COST-PER-HIRE          */}
      {/* ============================================================ */}
      {activeTab === 'analytics' && (
        <HrFunnelAnalyticsPanel
          analytics={analytics}
          channelSpends={channelSpends}
          onSpendSaved={upsertChannelSpend}
          onSpendDeleted={removeChannelSpend}
        />
      )}

      {/* ============================================================ */}
      {/* TAB 6: HR TEAM & QUALITY OF HIRE                             */}
      {/* ============================================================ */}
      {activeTab === 'team' && <HrTeamQualityPanel analytics={analytics} />}

      {/* MODALS */}
      {logModalState.open && (
        <QuickLogInterviewModal
          key={`${logModalState.mode}-${logModalState.candidate?.id || 'new'}`}
          open={logModalState.open}
          onClose={() => setLogModalState({ open: false, mode: 'new_interview', candidate: null })}
          mode={logModalState.mode}
          preselectedCandidate={logModalState.candidate}
          candidates={candidates}
          employees={employees}
          todayIST={todayIST}
          onSaved={upsertCandidate}
        />
      )}

      {selectedCandidate && (
        <CandidateDetailModal
          key={selectedCandidate.id + selectedCandidate.updatedAt}
          candidate={selectedCandidate}
          employees={employees}
          isLeadership={isLeadership}
          currentUserRole={currentUserRole}
          currentUserName={currentUserName}
          todayIST={todayIST}
          onClose={() => setSelectedCandidateId(null)}
          onUpdated={upsertCandidate}
          onDeleted={removeCandidate}
          onOpenLogNextRound={(cand) => {
            setSelectedCandidateId(null);
            setLogModalState({ open: true, mode: 'next_round', candidate: cand });
          }}
          onOpenOnboard={(cand) => setOnboardCandidateId(cand.id)}
        />
      )}

      {onboardCandidate && (
        <OnboardCandidateModal
          key={onboardCandidate.id}
          candidate={onboardCandidate}
          employees={employees}
          currentUserRole={currentUserRole}
          onClose={() => setOnboardCandidateId(null)}
          onOnboarded={upsertCandidate}
        />
      )}
    </div>
  );
}

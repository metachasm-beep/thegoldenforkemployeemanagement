'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ShieldCheck,
  Eye,
  Send,
  TrendingUp,
  Clock,
  AlertTriangle,
  CheckCircle2,
  MessageSquare,
  Activity,
  Award,
  UserCheck,
  ArrowRight,
  Filter,
  RotateCcw,
  FileText,
} from 'lucide-react';
import {
  CloserDailyReportRecord,
  CloserLeadAssignmentRecord,
  Employee,
  Lead,
} from '@/types';
import {
  CLOSER_CONSTANTS,
  computeCloserPerformanceScorecard,
  computeCooCloserOversightSummary,
  getDispositionMeta,
  PRIMARY_MANAGER_EMAIL,
} from '@/lib/closerEngine';
import type { CooCloserChatMessageRecord } from '@/lib/db/closerOversight';

type SerializedAuditLog = {
  id: string;
  employeeId: string;
  action: string;
  details: string;
  timestamp: string;
};

type Props = {
  employees: Employee[];
  leads: Lead[];
  assignments: CloserLeadAssignmentRecord[];
  dailyReports: CloserDailyReportRecord[];
  cooCloserMessages: CooCloserChatMessageRecord[];
  cooCloserAuditLogs: SerializedAuditLog[];
  cooEmployee: Employee | null;
};

function formatIstDateTime(iso: string | null | undefined) {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

function parseDetailsSafe(details: string): Record<string, any> {
  try {
    const parsed = JSON.parse(details);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export default function ManagerCooCloserMonitor({
  employees,
  leads,
  assignments,
  dailyReports,
  cooCloserMessages,
  cooCloserAuditLogs,
  cooEmployee,
}: Props) {
  const [section, setSection] = useState<'ledger' | 'coaching' | 'comms' | 'activity'>('ledger');
  const [commFilter, setCommFilter] = useState<'all' | 'DIRECT_COO_CLOSER' | 'CLOSER_DESK'>('all');
  const [activityFilter, setActivityFilter] = useState<
    'all' | 'dispatch' | 'closer_update' | 'eod_review' | 'recycle'
  >('all');
  const [closerFilter, setCloserFilter] = useState<string>('all');

  const empMap = useMemo(() => new Map(employees.map((e) => [e.id, e])), [employees]);
  const leadsMap = useMemo(() => new Map(leads.map((l) => [l.leadId, l])), [leads]);
  const closers = useMemo(() => employees.filter((e) => e.role === 'Closer'), [employees]);

  const oversight = useMemo(
    () =>
      computeCooCloserOversightSummary({
        employees,
        leads,
        assignments,
        dailyReports,
      }),
    [employees, leads, assignments, dailyReports]
  );

  const closerScorecards = useMemo(() => {
    const now = new Date();
    const cooIds = new Set(
      employees
        .filter((e) => e.role === 'COO' || e.email.toLowerCase() === 'ankurotto@gmail.com')
        .map((e) => e.id)
    );
    return closers.map((c) => {
      const card = computeCloserPerformanceScorecard(
        c.id,
        assignments,
        dailyReports,
        leads,
        now,
        c.commissionRate || CLOSER_CONSTANTS.INCENTIVE_PERCENT
      );
      const fromCooCount = assignments.filter(
        (a) => a.closerId === c.id && !a.isRecycled && cooIds.has(a.assignedById)
      ).length;
      return { closer: c, card, fromCooCount };
    });
  }, [closers, assignments, dailyReports, leads, employees]);

  const filteredMessages = useMemo(
    () =>
      cooCloserMessages.filter((m) =>
        commFilter === 'all' ? true : m.channelType === commFilter
      ),
    [cooCloserMessages, commFilter]
  );

  const directMessageCount = useMemo(
    () => cooCloserMessages.filter((m) => m.channelType === 'DIRECT_COO_CLOSER').length,
    [cooCloserMessages]
  );

  // Unified chronological activity stream combining AuditLogs + Assignment handoffs
  const activityFeed = useMemo(() => {
    const items: Array<{
      id: string;
      timestamp: string;
      category: 'dispatch' | 'closer_update' | 'eod_review' | 'recycle';
      actorName: string;
      actorRole: string;
      closerId?: string;
      title: string;
      subtitle: string;
      metaBadge?: string;
      badgeClass?: string;
    }> = [];

    for (const log of cooCloserAuditLogs) {
      const actor = empMap.get(log.employeeId);
      const d = parseDetailsSafe(log.details);

      if (log.action === 'DISPATCH_CLOSER_LEADS') {
        const names = Array.isArray(d.leadNames) && d.leadNames.length > 0
          ? d.leadNames.join(', ')
          : `${d.dispatchedCount || 1} lead(s)`;
        items.push({
          id: `audit-${log.id}`,
          timestamp: log.timestamp,
          category: 'dispatch',
          actorName: d.dispatchedByName || actor?.name || 'COO',
          actorRole: d.dispatchedByRole || actor?.role || 'COO',
          closerId: d.closerId,
          title: `Dispatched ${d.dispatchedCount || 1} lead(s) to ${d.closerName || 'Closer'}`,
          subtitle: `Leads: ${names} • Batch ${d.batchDate || '—'} (Quota: ${d.totalForDay || '?'}/${CLOSER_CONSTANTS.DAILY_LEAD_QUOTA})`,
          metaBadge: 'Dispatch',
          badgeClass: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300',
        });
      } else if (log.action === 'UPDATE_CLOSER_ASSIGNMENT') {
        const leadName = d.leadName || leadsMap.get(d.leadId)?.name || 'Lead';
        const meta = getDispositionMeta(d.disposition || 'UNWORKED');
        items.push({
          id: `audit-${log.id}`,
          timestamp: log.timestamp,
          category: 'closer_update',
          actorName: actor?.name || 'Closer',
          actorRole: actor?.role || 'Closer',
          closerId: d.closerId || log.employeeId,
          title: `Updated "${leadName}" → ${meta.shortLabel}`,
          subtitle: `Call attempts: ${d.callAttempts ?? 0}${
            d.closerNotes ? ` • Note: "${d.closerNotes}"` : ''
          }`,
          metaBadge: meta.shortLabel,
          badgeClass: meta.badgeClass,
        });
      } else if (log.action === 'SUBMIT_CLOSER_EOD_REPORT') {
        items.push({
          id: `audit-${log.id}`,
          timestamp: log.timestamp,
          category: 'eod_review',
          actorName: actor?.name || 'Closer',
          actorRole: actor?.role || 'Closer',
          closerId: log.employeeId,
          title: `Submitted 9 PM EOD Report (${d.reportDate || '—'})`,
          subtitle: `Worked ${d.workedCount ?? 0}/${d.assignedCount ?? 0} • Unworked: ${
            d.unworkedCount ?? 0
          } • ${d.isOnTime ? 'On-Time' : 'Late'}`,
          metaBadge: d.isOnTime ? 'EOD On-Time' : 'EOD Late',
          badgeClass: d.isOnTime
            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
            : 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300',
        });
      } else if (log.action === 'REVIEW_CLOSER_EOD_REPORT') {
        const targetCloser = d.closerId ? empMap.get(d.closerId) : null;
        items.push({
          id: `audit-${log.id}`,
          timestamp: log.timestamp,
          category: 'eod_review',
          actorName: d.reviewerName || actor?.name || 'COO',
          actorRole: d.reviewerRole || actor?.role || 'COO',
          closerId: d.closerId,
          title: `Reviewed ${targetCloser?.name || 'Closer'}'s EOD (${d.reportDate || '—'})`,
          subtitle: `Rating: ${d.cooRating || 'MEETS'}${
            d.cooFeedback ? ` • Feedback: "${d.cooFeedback}"` : ''
          }`,
          metaBadge: `Rating: ${d.cooRating || 'MEETS'}`,
          badgeClass: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
        });
      } else if (
        log.action === 'RECYCLE_CLOSER_LEAD' ||
        log.action === 'REMOVE_CLOSER_ASSIGNMENT'
      ) {
        const leadName = d.leadName || leadsMap.get(d.leadId)?.name || 'Lead';
        const targetCloser = d.closerId ? empMap.get(d.closerId) : null;
        items.push({
          id: `audit-${log.id}`,
          timestamp: log.timestamp,
          category: 'recycle',
          actorName: actor?.name || 'COO',
          actorRole: actor?.role || 'COO',
          closerId: d.closerId,
          title:
            log.action === 'RECYCLE_CLOSER_LEAD'
              ? `Recycled "${leadName}" from ${targetCloser?.name || 'Closer'}`
              : `Removed "${leadName}" from ${targetCloser?.name || 'Closer'}'s daily batch`,
          subtitle: `Batch ${d.batchDate || '—'}${d.slotNumber ? ` • Slot #${d.slotNumber}` : ''}`,
          metaBadge: log.action === 'RECYCLE_CLOSER_LEAD' ? 'Recycled' : 'Swapped',
          badgeClass: 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300',
        });
      }
    }

    return items
      .filter((item) => {
        if (activityFilter !== 'all' && item.category !== activityFilter) return false;
        if (closerFilter !== 'all' && item.closerId && item.closerId !== closerFilter) {
          return false;
        }
        return true;
      })
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  }, [cooCloserAuditLogs, empMap, leadsMap, activityFilter, closerFilter]);

  return (
    <div className="space-y-6" data-testid="manager-coo-closer-monitor">
      {/* Executive Oversight Header */}
      <div className="bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 text-white p-6 rounded-3xl border border-amber-400/30 shadow-lg space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-black uppercase tracking-wider bg-amber-400/20 text-amber-300 border border-amber-400/40">
                <ShieldCheck size={13} /> Primary Manager Oversight
              </span>
              <span className="text-[11px] font-mono px-2.5 py-0.5 rounded-full bg-white/10 text-indigo-200">
                {PRIMARY_MANAGER_EMAIL}
              </span>
            </div>
            <h2 className="text-xl md:text-2xl font-serif font-black tracking-tight">
              COO ↔ Closer Relationship &amp; Activity Monitor
            </h2>
            <p className="text-xs text-indigo-200/90 max-w-2xl">
              Live executive visibility into {cooEmployee?.name || 'COO'}&apos;s daily 10-lead
              dispatches, Closer execution speed &amp; conversion output, 9 PM EOD coaching
              turnaround, and direct COO↔Closer communications.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {cooEmployee && (
              <Link
                href={`/chat?impersonate=${cooEmployee.id}`}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-bold text-white transition-colors"
              >
                <Eye size={14} /> Inspect COO Chat
              </Link>
            )}
            {closers[0] && (
              <Link
                href={`/chat?impersonate=${closers[0].id}`}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-bold text-white transition-colors"
              >
                <Eye size={14} /> Inspect Closer Chat
              </Link>
            )}
          </div>
        </div>

        {/* 5 Relationship Health KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 pt-4 border-t border-white/10">
          <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10">
            <div className="text-[10px] uppercase tracking-wider text-indigo-200 flex items-center gap-1">
              <Send size={11} /> Today&apos;s Quota ({oversight.todayIST})
            </div>
            <div className="text-xl font-black tabular-nums mt-1">
              <span
                className={
                  oversight.todayQuotaRemaining === 0 && oversight.todayQuotaTarget > 0
                    ? 'text-emerald-400'
                    : 'text-amber-300'
                }
              >
                {oversight.todayQuotaDispatched}
              </span>
              <span className="text-white/50 text-sm"> / {oversight.todayQuotaTarget}</span>
            </div>
            <div className="text-[10px] text-indigo-200/80 mt-0.5">
              COO: {oversight.todayCooDispatched} • Mgr: {oversight.todayManagerDispatched}
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10">
            <div className="text-[10px] uppercase tracking-wider text-indigo-200 flex items-center gap-1">
              <TrendingUp size={11} /> Closer Touch Rate
            </div>
            <div className="text-xl font-black text-sky-300 tabular-nums mt-1">
              {oversight.overallTouchRatePct}%
            </div>
            <div className="text-[10px] text-indigo-200/80 mt-0.5">
              Today: {oversight.todayCloserWorked} worked • {oversight.todayCloserUnworked} unworked
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10">
            <div className="text-[10px] uppercase tracking-wider text-indigo-200 flex items-center gap-1">
              <Clock size={11} /> Handoff → 1st Touch
            </div>
            <div className="text-xl font-black text-white tabular-nums mt-1">
              {oversight.avgFirstTouchMins !== null ? `${oversight.avgFirstTouchMins}m` : '—'}
            </div>
            <div className="text-[10px] text-indigo-200/80 mt-0.5">
              COO Total Sent: {oversight.totalDispatchedByCoo} leads
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10">
            <div className="text-[10px] uppercase tracking-wider text-indigo-200 flex items-center gap-1">
              <UserCheck size={11} /> COO EOD Reviews
            </div>
            <div className="text-xl font-black tabular-nums mt-1">
              <span
                className={
                  oversight.pendingCooReviewCount > 0 ? 'text-amber-300' : 'text-emerald-400'
                }
              >
                {oversight.cooReviewedCount}/{oversight.totalEodReports}
              </span>
            </div>
            <div className="text-[10px] text-indigo-200/80 mt-0.5">
              {oversight.pendingCooReviewCount > 0
                ? `⚠ ${oversight.pendingCooReviewCount} pending review`
                : oversight.avgCooReviewLagHours !== null
                ? `Avg lag: ${oversight.avgCooReviewLagHours}h`
                : 'All caught up'}
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10 col-span-2 lg:col-span-1">
            <div className="text-[10px] uppercase tracking-wider text-indigo-200 flex items-center gap-1">
              <Award size={11} /> Joint Closed Revenue
            </div>
            <div className="text-xl font-black text-emerald-400 tabular-nums mt-1">
              ₹{Math.round(oversight.jointNetRevenueInr).toLocaleString('en-IN')}
            </div>
            <div className="text-[10px] text-indigo-200/80 mt-0.5">
              {oversight.jointClosedWonCount} closed deal
              {oversight.jointClosedWonCount === 1 ? '' : 's'}
            </div>
          </div>
        </div>
      </div>

      {/* Sub-Navigation Pills */}
      <div className="flex flex-wrap gap-2 bg-white dark:bg-gray-900 p-3 rounded-2xl border border-gray-200 dark:border-gray-800 shadow-sm">
        {[
          { id: 'ledger', label: 'Daily Accountability Ledger', icon: TrendingUp },
          {
            id: 'coaching',
            label: `Coaching & Escalation Loop (${oversight.coachingLoop.length})`,
            icon: FileText,
            alertCount: oversight.pendingCooReviewCount,
          },
          {
            id: 'comms',
            label: `COO ↔ Closer Messages (${cooCloserMessages.length})`,
            icon: MessageSquare,
          },
          {
            id: 'activity',
            label: `Activity & Audit Stream (${activityFeed.length})`,
            icon: Activity,
          },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = section === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSection(tab.id as any)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-colors ${
                active
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700'
              }`}
            >
              <Icon size={14} />
              {tab.label}
              {tab.alertCount && tab.alertCount > 0 ? (
                <span className="px-1.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-black">
                  {tab.alertCount}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      {/* SECTION 1: DAILY ACCOUNTABILITY LEDGER & CLOSER PAIRING CARDS */}
      {section === 'ledger' && (
        <div className="space-y-6">
          {/* Per-Closer Pairing Summary */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {closerScorecards.map(({ closer, card, fromCooCount }) => (
              <div
                key={closer.id}
                className="bg-white dark:bg-gray-900 p-5 rounded-3xl border border-gray-200 dark:border-gray-800 shadow-sm space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400">
                        {cooEmployee?.name || 'COO'}
                      </span>
                      <ArrowRight size={13} className="text-gray-400" />
                      <span className="text-base font-bold text-gray-900 dark:text-white">
                        {closer.name}
                      </span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                        Closer
                      </span>
                    </div>
                    <p className="text-xs text-gray-500 mt-0.5">
                      {closer.email} • {fromCooCount} lifetime leads dispatched by COO
                    </p>
                  </div>
                  <Link
                    href={`/chat?impersonate=${closer.id}`}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-gray-100 dark:bg-gray-800 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 text-[11px] font-bold text-gray-700 dark:text-gray-300 shrink-0"
                  >
                    <Eye size={12} /> Chat
                  </Link>
                </div>

                <div className="grid grid-cols-4 gap-2 text-center text-xs">
                  <div className="p-2 rounded-xl bg-gray-50 dark:bg-gray-800/70">
                    <p className="text-[10px] text-gray-500">Today</p>
                    <p className="font-black tabular-nums">
                      {card.todayAssigned}/{CLOSER_CONSTANTS.DAILY_LEAD_QUOTA}
                    </p>
                  </div>
                  <div className="p-2 rounded-xl bg-gray-50 dark:bg-gray-800/70">
                    <p className="text-[10px] text-gray-500">Touch %</p>
                    <p className="font-black text-indigo-600 dark:text-indigo-400 tabular-nums">
                      {card.touchCompletionRatePct}%
                    </p>
                  </div>
                  <div className="p-2 rounded-xl bg-gray-50 dark:bg-gray-800/70">
                    <p className="text-[10px] text-gray-500">Close %</p>
                    <p className="font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
                      {card.closeRatePct}%
                    </p>
                  </div>
                  <div className="p-2 rounded-xl bg-gray-50 dark:bg-gray-800/70">
                    <p className="text-[10px] text-gray-500">EOD On-Time</p>
                    <p className="font-black tabular-nums">
                      {card.eodOnTimeCount}/{card.eodTotalReports}
                    </p>
                  </div>
                </div>
              </div>
            ))}
            {closerScorecards.length === 0 && (
              <div className="md:col-span-2 bg-white dark:bg-gray-900 p-8 rounded-3xl border border-gray-200 dark:border-gray-800 text-center text-sm text-gray-400">
                No Closers onboarded yet. Add a Closer in Team Directory to begin tracking the COO ↔
                Closer relationship.
              </div>
            )}
          </div>

          {/* 14-Day Handoff & Accountability Table */}
          <div className="bg-white dark:bg-gray-900 p-6 rounded-3xl border border-gray-200 dark:border-gray-800 shadow-sm space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div>
                <h3 className="text-base font-bold text-gray-900 dark:text-white">
                  14-Day COO → Closer Quota &amp; Execution Ledger
                </h3>
                <p className="text-xs text-gray-500">
                  Tracks daily dispatch volume by COO vs Manager, Closer queue completion, 9 PM EOD
                  timeliness, and COO review speed.
                </p>
              </div>
              <div className="flex items-center gap-2 text-[11px] font-semibold">
                <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                  Exceeds: {oversight.ratingsBreakdown.EXCEEDS}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300">
                  Meets: {oversight.ratingsBreakdown.MEETS}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                  Coaching: {oversight.ratingsBreakdown.NEEDS_COACHING}
                </span>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-gray-200 dark:border-gray-800 text-[10px] uppercase text-gray-500">
                    <th className="py-2.5 px-2">Date (IST)</th>
                    <th className="py-2.5 px-2">COO Sent</th>
                    <th className="py-2.5 px-2">Mgr Sent</th>
                    <th className="py-2.5 px-2">Total / Quota</th>
                    <th className="py-2.5 px-2">Closer Worked</th>
                    <th className="py-2.5 px-2">Closed Won</th>
                    <th className="py-2.5 px-2">EOD (On-Time)</th>
                    <th className="py-2.5 px-2">COO Reviewed</th>
                    <th className="py-2.5 px-2">Oversight Flags</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                  {oversight.dailyLedger.map((row) => (
                    <tr
                      key={row.date}
                      className="hover:bg-gray-50/70 dark:hover:bg-gray-800/40 transition-colors"
                    >
                      <td className="py-2.5 px-2 font-mono font-bold text-gray-900 dark:text-white">
                        {row.date}
                        {row.date === oversight.todayIST && (
                          <span className="ml-1.5 text-[9px] font-sans uppercase px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                            Today
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-2 font-mono font-bold text-indigo-600 dark:text-indigo-400">
                        {row.cooDispatched}
                      </td>
                      <td className="py-2.5 px-2 font-mono text-gray-500">
                        {row.managerDispatched}
                      </td>
                      <td className="py-2.5 px-2 font-mono font-bold">
                        {row.totalDispatched} / {row.quotaTarget}
                      </td>
                      <td className="py-2.5 px-2 font-mono">
                        <span className="font-bold text-emerald-600 dark:text-emerald-400">
                          {row.worked}
                        </span>
                        {row.unworked > 0 && (
                          <span className="ml-1 text-rose-600 dark:text-rose-400 font-bold">
                            ({row.unworked} left)
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-2 font-mono font-bold text-emerald-700 dark:text-emerald-300">
                        {row.closedWon}
                      </td>
                      <td className="py-2.5 px-2 font-mono">
                        {row.eodSubmitted} ({row.eodOnTime} on-time)
                      </td>
                      <td className="py-2.5 px-2 font-mono">
                        {row.cooReviewed}/{row.eodSubmitted}
                        {row.avgReviewLagHours !== null && (
                          <span className="ml-1 text-[10px] text-gray-400">
                            ({row.avgReviewLagHours}h)
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-2">
                        {row.flags.length === 0 ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 dark:text-emerald-400">
                            <CheckCircle2 size={12} /> Healthy
                          </span>
                        ) : (
                          <div className="flex flex-wrap gap-1">
                            {row.flags.map((f) => (
                              <span
                                key={f}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                              >
                                <AlertTriangle size={10} /> {f}
                              </span>
                            ))}
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 2: COACHING & ESCALATION LOOP (CLOSER ASK ↔ COO FEEDBACK) */}
      {section === 'coaching' && (
        <div className="space-y-4">
          {oversight.coachingLoop.length === 0 ? (
            <div className="bg-white dark:bg-gray-900 p-10 rounded-3xl border border-gray-200 dark:border-gray-800 text-center text-sm text-gray-400 italic">
              No Closer EOD reports or COO coaching reviews recorded yet.
            </div>
          ) : (
            oversight.coachingLoop.map((pair) => (
              <div
                key={pair.reportId}
                className={`bg-white dark:bg-gray-900 p-5 rounded-3xl border shadow-sm space-y-4 ${
                  !pair.cooReviewed
                    ? 'border-amber-300 dark:border-amber-800'
                    : 'border-gray-200 dark:border-gray-800'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-xs font-bold px-2.5 py-0.5 rounded-lg bg-gray-100 dark:bg-gray-800">
                      {pair.reportDate}
                    </span>
                    <span className="font-bold text-sm text-gray-900 dark:text-white">
                      {pair.closerName}
                    </span>
                    <span className="text-xs text-gray-500">
                      Worked {pair.workedCount}/{pair.assignedCount}
                      {pair.unworkedCount > 0 ? ` (⚠ ${pair.unworkedCount} unworked)` : ''}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    {pair.cooReviewed ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                        <CheckCircle2 size={12} /> Reviewed by {pair.reviewerName || 'COO'}
                        {pair.reviewLagHours !== null ? ` (${pair.reviewLagHours}h lag)` : ''}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                        <AlertTriangle size={12} /> Pending COO Review
                      </span>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  {/* Closer Escalation / Support Ask */}
                  <div className="p-4 rounded-2xl bg-sky-50/60 dark:bg-sky-950/20 border border-sky-200/70 dark:border-sky-900/50 space-y-2">
                    <div className="text-[10px] font-black uppercase tracking-wider text-sky-700 dark:text-sky-300">
                      Closer&apos;s Support Request &amp; Blockers (Submitted{' '}
                      {formatIstDateTime(pair.submittedAt)} IST)
                    </div>
                    <p className="text-gray-800 dark:text-gray-200 font-medium whitespace-pre-line">
                      {pair.supportNeededFromCoo || 'No support escalation requested.'}
                    </p>
                    {pair.topObjections && (
                      <p className="text-[11px] text-gray-500 dark:text-gray-400 pt-1 border-t border-sky-200/50 dark:border-sky-900/40">
                        <strong>Top Objections:</strong> {pair.topObjections}
                      </p>
                    )}
                  </div>

                  {/* COO Response & Rating */}
                  <div className="p-4 rounded-2xl bg-indigo-50/60 dark:bg-indigo-950/20 border border-indigo-200/70 dark:border-indigo-900/50 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-black uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                        COO Coaching Response
                      </span>
                      {pair.cooRating && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-indigo-600 text-white">
                          {pair.cooRating}
                        </span>
                      )}
                    </div>
                    {pair.cooReviewed ? (
                      <>
                        <p className="text-gray-800 dark:text-gray-200 font-medium whitespace-pre-line">
                          {pair.cooFeedback || 'Acknowledged without written coaching note.'}
                        </p>
                        <p className="text-[10px] text-gray-400">
                          Reviewed {formatIstDateTime(pair.cooReviewedAt)} IST by{' '}
                          {pair.reviewerName || 'COO'} ({pair.reviewerRole || 'COO'})
                        </p>
                      </>
                    ) : (
                      <p className="text-amber-700 dark:text-amber-300 italic">
                        COO has not yet reviewed or responded to this EOD report.
                      </p>
                    )}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* SECTION 3: READ-ONLY COO ↔ CLOSER COMMUNICATION MONITOR */}
      {section === 'comms' && (
        <div className="bg-white dark:bg-gray-900 p-6 rounded-3xl border border-gray-200 dark:border-gray-800 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-gray-900 dark:text-white flex items-center gap-2">
                <MessageSquare size={18} className="text-indigo-500" />
                Read-Only COO ↔ Closer Communication Monitor
              </h3>
              <p className="text-xs text-gray-500">
                Direct messages between COO and Closer(s) ({directMessageCount} DMs) plus{' '}
                <code className="font-mono">#closer-desk</code> operational channel traffic.
              </p>
            </div>
            <div className="inline-flex p-1 rounded-xl bg-gray-100 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-xs">
              {[
                { id: 'all', label: `All (${cooCloserMessages.length})` },
                { id: 'DIRECT_COO_CLOSER', label: `Direct DMs (${directMessageCount})` },
                {
                  id: 'CLOSER_DESK',
                  label: `#closer-desk (${cooCloserMessages.length - directMessageCount})`,
                },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setCommFilter(opt.id as any)}
                  className={`px-3 py-1 rounded-lg font-bold transition-colors ${
                    commFilter === opt.id
                      ? 'bg-white dark:bg-gray-700 text-indigo-600 dark:text-indigo-300 shadow-xs'
                      : 'text-gray-500'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2.5 max-h-[540px] overflow-y-auto pr-1">
            {filteredMessages.map((msg) => (
              <div
                key={msg.id}
                className="p-3.5 rounded-2xl bg-gray-50 dark:bg-gray-800/60 border border-gray-200/70 dark:border-gray-700/60 space-y-1.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                        msg.channelType === 'DIRECT_COO_CLOSER'
                          ? 'bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300'
                          : 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300'
                      }`}
                    >
                      {msg.channelLabel}
                    </span>
                    <span className="font-bold text-gray-900 dark:text-white">
                      {msg.senderName}
                    </span>
                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300">
                      {msg.senderRole}
                    </span>
                  </div>
                  <span className="text-[10px] font-mono text-gray-400">
                    {formatIstDateTime(msg.createdAt)} IST
                  </span>
                </div>
                <p className="text-gray-700 dark:text-gray-200 whitespace-pre-line leading-relaxed">
                  {msg.content}
                </p>
              </div>
            ))}
            {filteredMessages.length === 0 && (
              <p className="text-center py-10 text-xs text-gray-400 italic">
                No messages recorded in this stream yet.
              </p>
            )}
          </div>
        </div>
      )}

      {/* SECTION 4: FULL FILTERABLE ACTIVITY & AUDIT STREAM */}
      {section === 'activity' && (
        <div className="bg-white dark:bg-gray-900 p-6 rounded-3xl border border-gray-200 dark:border-gray-800 shadow-sm space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-gray-900 dark:text-white flex items-center gap-2">
                <Activity size={18} className="text-indigo-500" />
                Chronological COO ↔ Closer Activity Stream
              </h3>
              <p className="text-xs text-gray-500">
                Every lead dispatch, Closer disposition update, EOD report, COO review, and batch
                swap/recycle logged in real time.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-1.5 text-xs">
                <Filter size={13} className="text-gray-400" />
                <select
                  value={activityFilter}
                  onChange={(e) => setActivityFilter(e.target.value as any)}
                  className="rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 px-2.5 py-1.5 text-xs font-semibold text-gray-800 dark:text-gray-200 outline-none"
                >
                  <option value="all">All Activities</option>
                  <option value="dispatch">Lead Dispatches</option>
                  <option value="closer_update">Closer Updates</option>
                  <option value="eod_review">EOD &amp; COO Reviews</option>
                  <option value="recycle">Recycles &amp; Swaps</option>
                </select>
              </div>
              {closers.length > 0 && (
                <select
                  value={closerFilter}
                  onChange={(e) => setCloserFilter(e.target.value)}
                  className="rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 px-2.5 py-1.5 text-xs font-semibold text-gray-800 dark:text-gray-200 outline-none"
                >
                  <option value="all">All Closers</option>
                  {closers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          <div className="divide-y divide-gray-100 dark:divide-gray-800 max-h-[540px] overflow-y-auto pr-1">
            {activityFeed.map((ev) => (
              <div key={ev.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-gray-900 dark:text-white">{ev.actorName}</span>
                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300">
                      {ev.actorRole}
                    </span>
                    {ev.metaBadge && (
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${ev.badgeClass}`}
                      >
                        {ev.metaBadge}
                      </span>
                    )}
                  </div>
                  <p className="font-semibold text-gray-800 dark:text-gray-200">{ev.title}</p>
                  <p className="text-[11px] text-gray-500 dark:text-gray-400 break-words">
                    {ev.subtitle}
                  </p>
                </div>
                <span className="text-[10px] font-mono text-gray-400 shrink-0">
                  {formatIstDateTime(ev.timestamp)} IST
                </span>
              </div>
            ))}
            {activityFeed.length === 0 && (
              <div className="py-10 text-center text-xs text-gray-400 italic flex flex-col items-center gap-2">
                <RotateCcw size={16} className="opacity-50" />
                No COO ↔ Closer activities match the selected filters yet.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

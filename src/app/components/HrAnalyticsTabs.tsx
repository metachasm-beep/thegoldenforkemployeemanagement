'use client';

import { useState } from 'react';
import { HR_SOURCES, HrRecruitmentAnalytics } from '@/lib/hrRecruitment';
import { HrChannelSpendRecord } from '@/types';
import {
  deleteHrChannelSpendAction,
  upsertHrChannelSpendAction,
} from '@/services/hrService';
import { toast } from 'sonner';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts';
import {
  Target,
  TrendingUp,
  UserCheck,
  Users,
  AlertTriangle,
  Star,
  Award,
  BarChart3,
  Briefcase,
  IndianRupee,
  ShieldCheck,
  Plus,
  Trash2,
} from 'lucide-react';

export function HrFunnelAnalyticsPanel({
  analytics,
  channelSpends = [],
  onSpendSaved,
  onSpendDeleted,
}: {
  analytics: HrRecruitmentAnalytics;
  channelSpends?: HrChannelSpendRecord[];
  onSpendSaved?: (spend: HrChannelSpendRecord) => void;
  onSpendDeleted?: (spendId: string) => void;
}) {
  const {
    interviews,
    hires,
    funnel,
    dailyTrend14d,
    sourceBreakdown,
    roleBreakdown,
    rejectionBreakdown,
    probationSurvival,
    costPerHire,
  } = analytics;

  const [spendMonth, setSpendMonth] = useState(analytics.todayIST.slice(0, 7));
  const [spendSource, setSpendSource] = useState<string>('Naukri');
  const [spendAmount, setSpendAmount] = useState('');
  const [spendNotes, setSpendNotes] = useState('');
  const [savingSpend, setSavingSpend] = useState(false);

  async function handleSaveSpend(e: React.FormEvent) {
    e.preventDefault();
    if (!spendAmount || Number(spendAmount) < 0) {
      toast.error('Enter a valid INR spend amount.');
      return;
    }
    setSavingSpend(true);
    try {
      const res = await upsertHrChannelSpendAction({
        month: spendMonth,
        source: spendSource,
        amountInr: spendAmount,
        notes: spendNotes,
      });
      if (!res.success || !res.spend) {
        toast.error(res.error || 'Failed to save spend.');
        return;
      }
      toast.success(`Saved ₹${Number(spendAmount).toLocaleString('en-IN')} spend for ${spendSource} (${spendMonth})`);
      onSpendSaved?.(res.spend);
      setSpendAmount('');
      setSpendNotes('');
    } finally {
      setSavingSpend(false);
    }
  }

  async function handleDeleteSpend(id: string) {
    const res = await deleteHrChannelSpendAction(id);
    if (!res.success) {
      toast.error(res.error || 'Delete failed.');
      return;
    }
    onSpendDeleted?.(id);
    toast.success('Spend entry removed.');
  }

  const funnelSteps = [
    { label: 'Total Candidates', count: funnel.totalCandidates, color: 'bg-slate-500' },
    { label: 'Interviewed', count: funnel.interviewedCandidates, color: 'bg-indigo-500' },
    { label: 'Shortlisted+', count: funnel.shortlistedOrBeyond, color: 'bg-violet-500' },
    { label: 'Offer Extended+', count: funnel.offeredOrBeyond, color: 'bg-amber-500' },
    { label: 'Hired', count: funnel.hiredOrOnboarded, color: 'bg-emerald-500' },
    { label: 'Onboarded to CRM', count: funnel.onboarded, color: 'bg-teal-600' },
  ];
  const maxFunnel = Math.max(1, funnel.totalCandidates);

  return (
    <div className="space-y-6">
      {/* Row 1: Interviews & Hires Cadence Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-2xl bg-gradient-to-br from-indigo-50 to-white dark:from-indigo-950/40 dark:to-gray-900 border border-indigo-100 dark:border-indigo-900/50 space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-indigo-600 dark:text-indigo-400 uppercase">
            <span>Interviews Taken</span>
            <Users size={15} />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-black text-gray-900 dark:text-white tabular-nums">
              {interviews.month}
            </span>
            <span className="text-xs text-gray-500">this month</span>
          </div>
          <div className="flex flex-wrap gap-2 text-[11px] text-gray-600 dark:text-gray-400">
            <span className="px-2 py-0.5 rounded-md bg-white/80 dark:bg-gray-800 font-semibold">
              Today: {interviews.today}
            </span>
            <span className="px-2 py-0.5 rounded-md bg-white/80 dark:bg-gray-800 font-semibold">
              Week: {interviews.week}
            </span>
            <span className="px-2 py-0.5 rounded-md bg-white/80 dark:bg-gray-800 font-semibold">
              Year: {interviews.year}
            </span>
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-gradient-to-br from-emerald-50 to-white dark:from-emerald-950/40 dark:to-gray-900 border border-emerald-100 dark:border-emerald-900/50 space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-emerald-600 dark:text-emerald-400 uppercase">
            <span>Hires vs 30/Mo Aim</span>
            <Target size={15} />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-black text-gray-900 dark:text-white tabular-nums">
              {hires.month}
            </span>
            <span className="text-sm font-bold text-emerald-700 dark:text-emerald-400">
              / {hires.monthlyAim} ({hires.monthlyProgressPct}%)
            </span>
          </div>
          <div className="w-full h-2 rounded-full bg-emerald-100 dark:bg-emerald-950 overflow-hidden">
            <div
              className="h-full bg-emerald-500 rounded-full transition-all"
              style={{ width: `${Math.min(100, hires.monthlyProgressPct)}%` }}
            />
          </div>
          <div className="flex flex-wrap gap-2 text-[11px] text-gray-600 dark:text-gray-400">
            <span>Today: {hires.today}</span>
            <span>• Week: {hires.week}</span>
            <span>• Year: {hires.year}</span>
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-gray-900 border border-gray-200/80 dark:border-gray-800 space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-violet-600 dark:text-violet-400 uppercase">
            <span>Conversion Health</span>
            <TrendingUp size={15} />
          </div>
          <div className="grid grid-cols-2 gap-2 pt-1">
            <div className="p-2.5 rounded-xl bg-violet-50/60 dark:bg-violet-950/30">
              <p className="text-[10px] font-semibold text-gray-500">Interview → Hire</p>
              <p className="text-xl font-black text-violet-700 dark:text-violet-300 tabular-nums">
                {funnel.interviewToHirePct}%
              </p>
            </div>
            <div className="p-2.5 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/30">
              <p className="text-[10px] font-semibold text-gray-500">Offer Accept</p>
              <p className="text-xl font-black text-emerald-700 dark:text-emerald-300 tabular-nums">
                {funnel.offerAcceptancePct}%
              </p>
            </div>
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-gray-900 border border-gray-200/80 dark:border-gray-800 space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-amber-600 dark:text-amber-400 uppercase">
            <span>Interview Quality &amp; No-Shows</span>
            <AlertTriangle size={15} />
          </div>
          <div className="grid grid-cols-2 gap-2 pt-1">
            <div className="p-2.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/30">
              <p className="text-[10px] font-semibold text-gray-500">Avg Score (Mo)</p>
              <p className="text-xl font-black text-amber-700 dark:text-amber-300 tabular-nums flex items-center gap-1">
                <Star size={14} className="fill-amber-500 text-amber-500" />
                {interviews.avgRatingMonth !== null ? interviews.avgRatingMonth.toFixed(1) : '—'}
              </p>
            </div>
            <div className="p-2.5 rounded-xl bg-orange-50/70 dark:bg-orange-950/30">
              <p className="text-[10px] font-semibold text-gray-500">No-Show Rate</p>
              <p className="text-xl font-black text-orange-700 dark:text-orange-300 tabular-nums">
                {interviews.noShowRateMonthPct}%
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Row 2: 14-Day Activity Chart + Conversion Funnel */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 p-5 rounded-2xl bg-white dark:bg-gray-900 border border-gray-200/80 dark:border-gray-800">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-gray-900 dark:text-white flex items-center gap-2">
                <BarChart3 size={16} className="text-indigo-500" />
                14-Day Daily Interview &amp; Hiring Velocity (IST)
              </h3>
              <p className="text-xs text-gray-500">
                Tracks interviews completed, no-shows, and hires closed day by day.
              </p>
            </div>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dailyTrend14d} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip
                  contentStyle={{
                    borderRadius: '12px',
                    fontSize: '12px',
                    border: '1px solid rgba(148,163,184,0.3)',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey="interviews" name="Interviews Taken" fill="#6366F1" radius={[4, 4, 0, 0]} />
                <Bar dataKey="noShows" name="No-Shows" fill="#F97316" radius={[4, 4, 0, 0]} />
                <Bar dataKey="hires" name="Hires Closed" fill="#10B981" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-gray-900 border border-gray-200/80 dark:border-gray-800 space-y-4">
          <div>
            <h3 className="text-sm font-bold text-gray-900 dark:text-white">
              Recruitment Conversion Funnel
            </h3>
            <p className="text-xs text-gray-500">End-to-end candidate progression</p>
          </div>
          <div className="space-y-3">
            {funnelSteps.map((step) => {
              const pct = Math.round((step.count / maxFunnel) * 100);
              return (
                <div key={step.label} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-gray-700 dark:text-gray-300">
                      {step.label}
                    </span>
                    <span className="font-bold tabular-nums text-gray-900 dark:text-white">
                      {step.count}{' '}
                      <span className="text-[10px] font-medium text-gray-400">({pct}%)</span>
                    </span>
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-gray-100 dark:bg-gray-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${step.color}`}
                      style={{ width: `${Math.max(step.count > 0 ? 4 : 0, pct)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Row 3: Source ROI + Role Breakdown + Rejection Reasons */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Source ROI */}
        <div className="lg:col-span-2 p-5 rounded-2xl bg-white dark:bg-gray-900 border border-gray-200/80 dark:border-gray-800 space-y-3">
          <h3 className="text-sm font-bold text-gray-900 dark:text-white">
            Sourcing Channel ROI &amp; Cost-Per-Hire (Which Job Boards Deliver Productive Hires)
          </h3>
          {sourceBreakdown.length === 0 ? (
            <p className="text-xs text-gray-500 py-4">No candidate data logged yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="border-b border-gray-100 dark:border-gray-800 text-gray-500 uppercase text-[10px]">
                    <th className="py-2 pr-3">Channel</th>
                    <th className="py-2 px-2 text-right">Cand.</th>
                    <th className="py-2 px-2 text-right">Int.</th>
                    <th className="py-2 px-2 text-right">Hires</th>
                    <th className="py-2 px-2 text-right">Retained</th>
                    <th className="py-2 px-2 text-right">Hire %</th>
                    <th className="py-2 px-2 text-right">Spend (₹)</th>
                    <th className="py-2 pl-2 text-right">Cost / Hire</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-gray-800/70">
                  {sourceBreakdown.map((row) => (
                    <tr key={row.source} className="hover:bg-gray-50 dark:hover:bg-gray-800/40">
                      <td className="py-2.5 pr-3 font-bold text-gray-900 dark:text-white">
                        {row.source}
                      </td>
                      <td className="py-2.5 px-2 text-right tabular-nums">{row.candidates}</td>
                      <td className="py-2.5 px-2 text-right tabular-nums">{row.interviews}</td>
                      <td className="py-2.5 px-2 text-right font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                        {row.hires}
                      </td>
                      <td className="py-2.5 px-2 text-right tabular-nums text-teal-600 dark:text-teal-400 font-semibold">
                        {row.retainedHires}
                      </td>
                      <td className="py-2.5 px-2 text-right tabular-nums">
                        <span className="px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 font-bold">
                          {row.hireRatePct}%
                        </span>
                      </td>
                      <td className="py-2.5 px-2 text-right tabular-nums font-medium">
                        {row.totalSpendInr > 0 ? `₹${row.totalSpendInr.toLocaleString('en-IN')}` : '—'}
                      </td>
                      <td className="py-2.5 pl-2 text-right tabular-nums font-bold text-indigo-700 dark:text-indigo-300">
                        {row.costPerHire !== null
                          ? `₹${row.costPerHire.toLocaleString('en-IN')}`
                          : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Role & Rejection Reasons */}
        <div className="space-y-4">
          <div className="p-5 rounded-2xl bg-white dark:bg-gray-900 border border-gray-200/80 dark:border-gray-800 space-y-3">
            <h3 className="text-sm font-bold text-gray-900 dark:text-white flex items-center gap-1.5">
              <Briefcase size={15} className="text-indigo-500" /> Pipeline by Role
            </h3>
            {roleBreakdown.length === 0 ? (
              <p className="text-xs text-gray-500">No role data yet.</p>
            ) : (
              <div className="space-y-2">
                {roleBreakdown.map((r) => (
                  <div
                    key={r.role}
                    className="flex items-center justify-between text-xs p-2.5 rounded-xl bg-gray-50 dark:bg-gray-800/50"
                  >
                    <span className="font-bold text-gray-800 dark:text-gray-200">{r.role}</span>
                    <div className="flex items-center gap-2 tabular-nums">
                      <span className="text-gray-500">{r.candidates} cand</span>
                      <span className="px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 font-bold">
                        {r.hires} hired
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="p-5 rounded-2xl bg-white dark:bg-gray-900 border border-gray-200/80 dark:border-gray-800 space-y-3">
            <h3 className="text-sm font-bold text-gray-900 dark:text-white">
              Top Rejection / Drop-Off Reasons
            </h3>
            {rejectionBreakdown.length === 0 ? (
              <p className="text-xs text-gray-500">No rejection reasons logged yet.</p>
            ) : (
              <div className="space-y-2">
                {rejectionBreakdown.map((r) => (
                  <div
                    key={r.reason}
                    className="flex items-center justify-between text-xs p-2 rounded-xl bg-rose-50/60 dark:bg-rose-950/20 text-rose-900 dark:text-rose-200"
                  >
                    <span className="font-medium truncate pr-2">{r.label}</span>
                    <span className="font-black tabular-nums">{r.count}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Row 4 (Feature 6): 30 / 60 / 90-Day Probation Survival & Cost-Per-Hire Spend Tracker */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Probation Survival Cohorts */}
        <div className="p-5 rounded-2xl bg-white dark:bg-gray-900 border border-gray-200/80 dark:border-gray-800 space-y-4">
          <div>
            <h3 className="text-sm font-bold text-gray-900 dark:text-white flex items-center gap-2">
              <ShieldCheck size={16} className="text-teal-600 dark:text-teal-400" />
              30 / 60 / 90-Day Probation Survival &amp; Productivity
            </h3>
            <p className="text-xs text-gray-500">
              Measures active retention of onboarded HR hires across probation milestones and CRM
              productivity.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-center">
            <div className="p-3 rounded-xl bg-teal-50/70 dark:bg-teal-950/30 border border-teal-100 dark:border-teal-900/40">
              <p className="text-[10px] font-bold text-teal-700 dark:text-teal-400 uppercase">
                Active Retained
              </p>
              <p className="text-xl font-black text-teal-900 dark:text-white tabular-nums mt-0.5">
                {probationSurvival.overallRetentionPct}%
              </p>
              <p className="text-[10px] text-gray-500">
                {probationSurvival.activeRetainedTotal}/{probationSurvival.onboardedTotal}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-100 dark:border-emerald-900/40">
              <p className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400 uppercase">
                Productive
              </p>
              <p className="text-xl font-black text-emerald-900 dark:text-white tabular-nums mt-0.5">
                {probationSurvival.productiveHirePct}%
              </p>
              <p className="text-[10px] text-gray-500">
                {probationSurvival.productiveHiresCount} logged leads
              </p>
            </div>
            {[
              { label: '30-Day', cohort: probationSurvival.day30 },
              { label: '60-Day', cohort: probationSurvival.day60 },
              { label: '90-Day', cohort: probationSurvival.day90 },
            ].map((item) => (
              <div
                key={item.label}
                className="p-3 rounded-xl bg-gray-50 dark:bg-gray-800/50 border border-gray-200/70 dark:border-gray-700/70"
              >
                <p className="text-[10px] font-bold text-gray-500 uppercase">{item.label}</p>
                <p className="text-xl font-black text-gray-900 dark:text-white tabular-nums mt-0.5">
                  {item.cohort.survivalPct !== null ? `${item.cohort.survivalPct}%` : '—'}
                </p>
                <p className="text-[10px] text-gray-400">
                  {item.cohort.eligible > 0
                    ? `${item.cohort.retained}/${item.cohort.eligible}`
                    : 'No cohort yet'}
                </p>
              </div>
            ))}
          </div>

          {/* Cost Per Hire Summary Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2 border-t border-gray-100 dark:border-gray-800">
            <div className="p-2.5 rounded-xl bg-indigo-50/60 dark:bg-indigo-950/30">
              <p className="text-[10px] font-bold text-gray-500">Total Ad Spend</p>
              <p className="text-sm font-black text-indigo-700 dark:text-indigo-300 tabular-nums">
                ₹{costPerHire.totalSpendInr.toLocaleString('en-IN')}
              </p>
            </div>
            <div className="p-2.5 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/30">
              <p className="text-[10px] font-bold text-gray-500">Cost / Hire</p>
              <p className="text-sm font-black text-emerald-700 dark:text-emerald-300 tabular-nums">
                {costPerHire.overallCostPerHire !== null
                  ? `₹${costPerHire.overallCostPerHire.toLocaleString('en-IN')}`
                  : '—'}
              </p>
            </div>
            <div className="p-2.5 rounded-xl bg-teal-50/60 dark:bg-teal-950/30">
              <p className="text-[10px] font-bold text-gray-500">Cost / Retained</p>
              <p className="text-sm font-black text-teal-700 dark:text-teal-300 tabular-nums">
                {costPerHire.costPerRetainedHire !== null
                  ? `₹${costPerHire.costPerRetainedHire.toLocaleString('en-IN')}`
                  : '—'}
              </p>
            </div>
            <div className="p-2.5 rounded-xl bg-amber-50/60 dark:bg-amber-950/30">
              <p className="text-[10px] font-bold text-gray-500">Cost / Productive</p>
              <p className="text-sm font-black text-amber-700 dark:text-amber-300 tabular-nums">
                {costPerHire.costPerProductiveHire !== null
                  ? `₹${costPerHire.costPerProductiveHire.toLocaleString('en-IN')}`
                  : '—'}
              </p>
            </div>
          </div>
        </div>

        {/* Monthly Job-Board Ad Spend Logger */}
        <div className="p-5 rounded-2xl bg-white dark:bg-gray-900 border border-gray-200/80 dark:border-gray-800 space-y-4">
          <div>
            <h3 className="text-sm font-bold text-gray-900 dark:text-white flex items-center gap-2">
              <IndianRupee size={15} className="text-emerald-600" />
              Job-Board &amp; Sourcing Ad Spend Tracker
            </h3>
            <p className="text-xs text-gray-500">
              Log monthly spend on Naukri, Apna, Indeed, LinkedIn, or referral payouts to calculate
              exact Cost-Per-Hire ROI.
            </p>
          </div>

          <form onSubmit={handleSaveSpend} className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
            <input
              type="month"
              required
              value={spendMonth}
              onChange={(e) => setSpendMonth(e.target.value)}
              className="px-2.5 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-950"
            />
            <select
              value={spendSource}
              onChange={(e) => setSpendSource(e.target.value)}
              className="px-2.5 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-950 font-semibold"
            >
              {HR_SOURCES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            <input
              type="number"
              min="0"
              required
              value={spendAmount}
              onChange={(e) => setSpendAmount(e.target.value)}
              placeholder="Amount ₹"
              className="px-2.5 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-950"
            />
            <button
              type="submit"
              disabled={savingSpend}
              className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
            >
              <Plus size={13} /> {savingSpend ? 'Saving...' : 'Log Spend'}
            </button>
            <input
              type="text"
              value={spendNotes}
              onChange={(e) => setSpendNotes(e.target.value)}
              placeholder="Optional note (e.g., Naukri Job Boost + Resdex pack)"
              className="col-span-2 sm:col-span-4 px-2.5 py-1.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-950 text-[11px]"
            />
          </form>

          {channelSpends.length > 0 && (
            <div className="max-h-40 overflow-y-auto divide-y divide-gray-100 dark:divide-gray-800 text-xs">
              {channelSpends.map((sp) => (
                <div key={sp.id} className="py-2 flex items-center justify-between gap-2">
                  <div>
                    <span className="font-bold text-gray-900 dark:text-white">{sp.source}</span>
                    <span className="text-gray-400 mx-1.5">•</span>
                    <span className="text-gray-500">{sp.month}</span>
                    {sp.notes && <p className="text-[10px] text-gray-400">{sp.notes}</p>}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-black tabular-nums text-emerald-700 dark:text-emerald-400">
                      ₹{sp.amountInr.toLocaleString('en-IN')}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDeleteSpend(sp.id)}
                      className="p-1 text-gray-400 hover:text-rose-600"
                      title="Remove spend entry"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function HrTeamQualityPanel({
  analytics,
}: {
  analytics: HrRecruitmentAnalytics;
}) {
  const { recruiters } = analytics;

  return (
    <div className="space-y-4">
      <div className="p-4 rounded-2xl bg-gradient-to-r from-indigo-50 via-white to-emerald-50 dark:from-indigo-950/30 dark:via-gray-900 dark:to-emerald-950/20 border border-indigo-100 dark:border-indigo-900/40 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-gray-900 dark:text-white flex items-center gap-2">
            <Award size={18} className="text-indigo-600 dark:text-indigo-400" />
            HR Recruiter Accountability &amp; Quality-of-Hire Scorecard
          </h3>
          <p className="text-xs text-gray-600 dark:text-gray-400 mt-0.5">
            Shows interview volume, no-show discipline, hiring velocity, active staff retention, and
            live CRM leads/conversions generated by each recruiter&apos;s onboarded hires.
          </p>
        </div>
      </div>

      <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200/80 dark:border-gray-800 overflow-x-auto">
        {recruiters.length === 0 ? (
          <div className="p-8 text-center text-sm text-gray-500">
            No HR team activity logged yet. Start logging interviews to see recruiter performance
            here.
          </div>
        ) : (
          <table className="w-full text-xs text-left">
            <thead>
              <tr className="bg-gray-50 dark:bg-gray-950/60 border-b border-gray-100 dark:border-gray-800 text-[10px] uppercase tracking-wider text-gray-500">
                <th className="py-3 px-4">HR / Interviewer</th>
                <th className="py-3 px-3 text-right">Int. Today</th>
                <th className="py-3 px-3 text-right">Int. Week</th>
                <th className="py-3 px-3 text-right">Int. Month</th>
                <th className="py-3 px-3 text-right">Int. Total</th>
                <th className="py-3 px-3 text-right">Avg Score</th>
                <th className="py-3 px-3 text-right">No-Show %</th>
                <th className="py-3 px-3 text-right">Offers</th>
                <th className="py-3 px-3 text-right">Hires (Mo)</th>
                <th className="py-3 px-3 text-right">Hires (All)</th>
                <th className="py-3 px-3 text-right">Active Retained</th>
                <th className="py-3 px-4 text-right">Hires&apos; CRM Leads / Won</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-gray-800/70">
              {recruiters.map((r) => (
                <tr key={r.employeeId} className="hover:bg-gray-50/70 dark:hover:bg-gray-800/40">
                  <td className="py-3 px-4">
                    <div className="font-bold text-gray-900 dark:text-white">{r.name}</div>
                    <div className="text-[10px] text-gray-500">{r.role}</div>
                  </td>
                  <td className="py-3 px-3 text-right font-bold tabular-nums text-indigo-600 dark:text-indigo-400">
                    {r.interviewsToday}
                  </td>
                  <td className="py-3 px-3 text-right tabular-nums">{r.interviewsWeek}</td>
                  <td className="py-3 px-3 text-right font-semibold tabular-nums">
                    {r.interviewsMonth}
                  </td>
                  <td className="py-3 px-3 text-right tabular-nums text-gray-500">
                    {r.interviewsTotal}
                  </td>
                  <td className="py-3 px-3 text-right tabular-nums">
                    {r.avgScoreGiven !== null ? (
                      <span className="inline-flex items-center gap-0.5 font-bold text-amber-600 dark:text-amber-400">
                        <Star size={11} className="fill-amber-500 text-amber-500" />
                        {r.avgScoreGiven.toFixed(1)}
                      </span>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className="py-3 px-3 text-right tabular-nums text-orange-600 dark:text-orange-400">
                    {r.noShowRatePct}%
                  </td>
                  <td className="py-3 px-3 text-right tabular-nums">{r.offersTotal}</td>
                  <td className="py-3 px-3 text-right tabular-nums">
                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-black">
                      {r.hiresMonth}
                    </span>
                  </td>
                  <td className="py-3 px-3 text-right font-bold tabular-nums">{r.hiresTotal}</td>
                  <td className="py-3 px-3 text-right tabular-nums">
                    <span className="inline-flex items-center gap-1 font-semibold text-teal-700 dark:text-teal-300">
                      <UserCheck size={12} /> {r.activeRetainedHires}/{r.onboardedCount}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right tabular-nums">
                    <span className="font-semibold text-gray-800 dark:text-gray-200">
                      {r.hiresGeneratedLeads} leads
                    </span>{' '}
                    <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                      ({r.hiresConversions} won)
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

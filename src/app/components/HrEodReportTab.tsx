'use client';

import { useMemo, useState } from 'react';
import { Employee, HrCandidateRecord, HrDailyReportRecord } from '@/types';
import {
  HR_DAILY_INTERVIEW_BENCHMARK,
  computeHrDailyEodSnapshot,
} from '@/lib/hrRecruitment';
import {
  reviewHrDailyReportAction,
  submitHrDailyReportAction,
} from '@/services/hrService';
import { toast } from 'sonner';
import {
  ClipboardCheck,
  Clock,
  AlertTriangle,
  CheckCircle2,
  Send,
  ShieldCheck,
  Loader2,
  Target,
  Award,
} from 'lucide-react';

export default function HrEodReportTab({
  candidates,
  employees,
  dailyReports,
  currentUserId,
  currentUserRole,
  todayIST,
  onReportSaved,
}: {
  candidates: HrCandidateRecord[];
  employees: Employee[];
  dailyReports: HrDailyReportRecord[];
  currentUserId: string;
  currentUserRole: string;
  todayIST: string;
  onReportSaved: (report: HrDailyReportRecord) => void;
}) {
  const isLeadership = currentUserRole === 'Manager' || currentUserRole === 'COO';
  const empMap = useMemo(() => new Map(employees.map((e) => [e.id, e])), [employees]);

  const existingTodayMine = useMemo(
    () =>
      dailyReports.find(
        (r) => r.hrEmployeeId === currentUserId && r.reportDate === todayIST
      ) || null,
    [dailyReports, currentUserId, todayIST]
  );

  const [interviewsTarget, setInterviewsTarget] = useState(
    String(existingTodayMine?.interviewsTarget || HR_DAILY_INTERVIEW_BENCHMARK)
  );
  const [callsScreenedCount, setCallsScreenedCount] = useState(
    String(existingTodayMine?.callsScreenedCount ?? '')
  );

  const liveSnapshot = useMemo(
    () =>
      computeHrDailyEodSnapshot({
        candidates,
        hrEmployeeId: currentUserId,
        dateKeyIST: todayIST,
        dailyTarget: Number(interviewsTarget) || HR_DAILY_INTERVIEW_BENCHMARK,
      }),
    [candidates, currentUserId, todayIST, interviewsTarget]
  );

  const [tomorrowJoinersConfirmed, setTomorrowJoinersConfirmed] = useState(
    existingTodayMine
      ? String(existingTodayMine.tomorrowJoinersConfirmed)
      : String(liveSnapshot.expectedJoinersTomorrow)
  );
  const [topPipelineWins, setTopPipelineWins] = useState(
    existingTodayMine?.topPipelineWins || ''
  );
  const [sourcingBlockers, setSourcingBlockers] = useState(
    existingTodayMine?.sourcingBlockers || ''
  );
  const [supportNeeded, setSupportNeeded] = useState(
    existingTodayMine?.supportNeededFromManagement || ''
  );
  const [submitting, setSubmitting] = useState(false);

  // Manager review state per report
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [reviewRating, setReviewRating] = useState<'EXCEEDS' | 'MEETS' | 'NEEDS_COACHING'>('MEETS');
  const [reviewFeedback, setReviewFeedback] = useState('');
  const [savingReview, setSavingReview] = useState(false);

  const quotaPct = Math.min(
    100,
    Math.round(
      (liveSnapshot.interviewsConductedCount / Math.max(1, liveSnapshot.interviewsTarget)) * 100
    )
  );

  async function handleSubmitEod(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await submitHrDailyReportAction({
        reportDate: todayIST,
        interviewsTarget,
        callsScreenedCount,
        tomorrowJoinersConfirmed,
        topPipelineWins,
        sourcingBlockers,
        supportNeededFromManagement: supportNeeded,
      });
      if (!res.success || !res.report) {
        toast.error(res.error || 'Failed to submit HR EOD report.');
        return;
      }
      toast.success('HR Daily EOD report submitted & Managers notified!');
      onReportSaved(res.report);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleReviewSubmit(reportId: string) {
    setSavingReview(true);
    try {
      const res = await reviewHrDailyReportAction({
        reportId,
        managerRating: reviewRating,
        managerFeedback: reviewFeedback,
      });
      if (!res.success || !res.report) {
        toast.error(res.error || 'Failed to save EOD review.');
        return;
      }
      toast.success('HR EOD review saved & HR notified!');
      onReportSaved(res.report);
      setReviewingId(null);
      setReviewFeedback('');
    } finally {
      setSavingReview(false);
    }
  }

  const pendingReviewsCount = dailyReports.filter((r) => !r.managerReviewed).length;

  return (
    <div className="space-y-6">
      {/* Daily Quota & EOD Submission Card */}
      <section className="bg-white dark:bg-gray-900 p-5 md:p-6 rounded-3xl border border-gray-200/80 dark:border-gray-800 shadow-xs space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base md:text-lg font-bold text-gray-900 dark:text-white flex items-center gap-2">
              <ClipboardCheck size={18} className="text-indigo-600 dark:text-indigo-400" />
              HR Daily Interview Quota &amp; EOD Report ({todayIST})
            </h2>
            <p className="text-xs text-gray-500 mt-0.5">
              Mandatory EOD summary due <strong>9:00 PM IST</strong>. Daily benchmark:{' '}
              <strong>{liveSnapshot.interviewsTarget} interviews/day</strong> to sustain the{' '}
              <strong>30 hires/month</strong> target.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {existingTodayMine ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-xs font-bold">
                <CheckCircle2 size={13} /> Submitted Today ({existingTodayMine.isOnTime ? 'On Time' : 'Late'})
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 text-xs font-bold">
                <Clock size={13} /> EOD Pending — Due 9:00 PM IST
              </span>
            )}
          </div>
        </div>

        {/* Live Auto-Populated Today Metrics */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <div className="p-3 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-100 dark:border-indigo-900/50">
            <p className="text-[10px] font-bold uppercase text-indigo-600 dark:text-indigo-400">
              My Interviews Today
            </p>
            <p className="text-2xl font-black text-indigo-900 dark:text-white tabular-nums mt-0.5">
              {liveSnapshot.interviewsConductedCount}
              <span className="text-xs font-bold text-indigo-400">
                {' '}
                / {liveSnapshot.interviewsTarget}
              </span>
            </p>
            <div className="w-full h-1.5 rounded-full bg-indigo-100 dark:bg-indigo-950 mt-1.5 overflow-hidden">
              <div
                className={`h-full rounded-full ${
                  liveSnapshot.shortfallCount === 0 ? 'bg-emerald-500' : 'bg-indigo-600'
                }`}
                style={{ width: `${quotaPct}%` }}
              />
            </div>
          </div>

          <div
            className={`p-3 rounded-2xl border ${
              liveSnapshot.shortfallCount > 0
                ? 'bg-rose-50/70 dark:bg-rose-950/25 border-rose-200 dark:border-rose-900/50'
                : 'bg-emerald-50/70 dark:bg-emerald-950/25 border-emerald-200 dark:border-emerald-900/50'
            }`}
          >
            <p className="text-[10px] font-bold uppercase text-gray-500">Quota Shortfall</p>
            <p
              className={`text-2xl font-black tabular-nums mt-0.5 ${
                liveSnapshot.shortfallCount > 0
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-emerald-600 dark:text-emerald-400'
              }`}
            >
              {liveSnapshot.shortfallCount > 0 ? `-${liveSnapshot.shortfallCount}` : '0 ✓'}
            </p>
            <p className="text-[10px] text-gray-500 mt-0.5">
              {liveSnapshot.shortfallCount > 0 ? 'Highlighted to Mgmt' : 'Daily target met'}
            </p>
          </div>

          <div className="p-3 rounded-2xl bg-orange-50/60 dark:bg-orange-950/25 border border-orange-100 dark:border-orange-900/40">
            <p className="text-[10px] font-bold uppercase text-orange-600">No-Shows Today</p>
            <p className="text-2xl font-black text-orange-700 dark:text-orange-300 tabular-nums mt-0.5">
              {liveSnapshot.noShowsCount}
            </p>
          </div>

          <div className="p-3 rounded-2xl bg-amber-50/60 dark:bg-amber-950/25 border border-amber-100 dark:border-amber-900/40">
            <p className="text-[10px] font-bold uppercase text-amber-700 dark:text-amber-400">
              Offers Today
            </p>
            <p className="text-2xl font-black text-amber-800 dark:text-amber-300 tabular-nums mt-0.5">
              {liveSnapshot.offersExtendedCount}
            </p>
          </div>

          <div className="p-3 rounded-2xl bg-emerald-50/60 dark:bg-emerald-950/25 border border-emerald-100 dark:border-emerald-900/40">
            <p className="text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-400">
              Hires Closed Today
            </p>
            <p className="text-2xl font-black text-emerald-700 dark:text-emerald-300 tabular-nums mt-0.5">
              {liveSnapshot.hiresClosedCount}
            </p>
          </div>

          <div className="p-3 rounded-2xl bg-teal-50/60 dark:bg-teal-950/25 border border-teal-100 dark:border-teal-900/40">
            <p className="text-[10px] font-bold uppercase text-teal-700 dark:text-teal-400">
              Joiners Tomorrow
            </p>
            <p className="text-2xl font-black text-teal-700 dark:text-teal-300 tabular-nums mt-0.5">
              {liveSnapshot.expectedJoinersTomorrow}
            </p>
            <p className="text-[10px] text-gray-500 mt-0.5">{liveSnapshot.tomorrowIST}</p>
          </div>
        </div>

        {/* EOD Form */}
        <form onSubmit={handleSubmitEod} className="space-y-4 pt-2 border-t border-gray-100 dark:border-gray-800">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="text-xs font-semibold text-gray-600 dark:text-gray-300 flex items-center gap-1">
                <Target size={12} className="text-indigo-500" /> Daily Interview Target
              </label>
              <input
                type="number"
                min="1"
                max="50"
                value={interviewsTarget}
                onChange={(e) => setInterviewsTarget(e.target.value)}
                className="mt-1 w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-950 text-sm font-bold"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-gray-600 dark:text-gray-300">
                Total Screening Calls Dialed Today
              </label>
              <input
                type="number"
                min="0"
                value={callsScreenedCount}
                onChange={(e) => setCallsScreenedCount(e.target.value)}
                placeholder="e.g., 45"
                className="mt-1 w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-950 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-gray-600 dark:text-gray-300">
                Joiners Confirmed for Tomorrow
              </label>
              <input
                type="number"
                min="0"
                value={tomorrowJoinersConfirmed}
                onChange={(e) => setTomorrowJoinersConfirmed(e.target.value)}
                className="mt-1 w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-950 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="text-xs font-semibold text-gray-600 dark:text-gray-300">
                Top Pipeline Wins &amp; Strong Candidates
              </label>
              <textarea
                rows={2}
                value={topPipelineWins}
                onChange={(e) => setTopPipelineWins(e.target.value)}
                placeholder="e.g., 2 strong Closers shortlisted for COO final round, 3 Sales Exec offers accepted..."
                className="mt-1 w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-950 text-xs"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-gray-600 dark:text-gray-300">
                Sourcing / No-Show Blockers
              </label>
              <textarea
                rows={2}
                value={sourcingBlockers}
                onChange={(e) => setSourcingBlockers(e.target.value)}
                placeholder="e.g., High no-shows from Apna today, Naukri resume credits running low..."
                className="mt-1 w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-950 text-xs"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-gray-600 dark:text-gray-300">
                Support / Approvals Needed from Management
              </label>
              <textarea
                rows={2}
                value={supportNeeded}
                onChange={(e) => setSupportNeeded(e.target.value)}
                placeholder="e.g., Need Manager approval on 1 Closer hire before Monday onboarding..."
                className="mt-1 w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-950 text-xs"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            {liveSnapshot.shortfallCount > 0 ? (
              <p className="text-xs text-rose-600 dark:text-rose-400 font-semibold flex items-center gap-1.5">
                <AlertTriangle size={14} /> You are {liveSnapshot.shortfallCount} interview(s) below
                today&apos;s {liveSnapshot.interviewsTarget}-interview quota — submission is allowed
                and shortfall will be highlighted to Managers.
              </p>
            ) : (
              <p className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1.5">
                <CheckCircle2 size={14} /> Daily interview quota achieved!
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-bold shadow-sm disabled:opacity-60"
            >
              {submitting ? <Loader2 size={15} className="animate-spin" /> : <Send size={14} />}
              {existingTodayMine ? 'Update Today’s HR EOD' : 'Submit Today’s HR EOD'}
            </button>
          </div>
        </form>
      </section>

      {/* Submitted EOD History & Manager Review Desk */}
      <section className="bg-white dark:bg-gray-900 p-5 md:p-6 rounded-3xl border border-gray-200/80 dark:border-gray-800 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-gray-900 dark:text-white flex items-center gap-2">
              <ShieldCheck size={17} className="text-amber-500" />
              HR EOD Recruitment Reports Archive ({dailyReports.length})
            </h3>
            <p className="text-xs text-gray-500">
              {isLeadership
                ? 'Review HR daily interview quotas, shortfall flags, blockers, and leave coaching ratings.'
                : 'Track your daily submissions and Manager / COO feedback.'}
            </p>
          </div>
          {pendingReviewsCount > 0 && (
            <span className="px-3 py-1 rounded-full bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 text-xs font-bold">
              {pendingReviewsCount} Pending Manager Review
            </span>
          )}
        </div>

        {dailyReports.length === 0 ? (
          <div className="p-8 text-center rounded-2xl border border-dashed border-gray-200 dark:border-gray-800 text-xs text-gray-500">
            No HR EOD reports submitted yet. Submit today&apos;s report above!
          </div>
        ) : (
          <div className="space-y-3">
            {dailyReports.map((rep) => {
              const hrEmp = empMap.get(rep.hrEmployeeId);
              const reviewerEmp = rep.managerReviewedById
                ? empMap.get(rep.managerReviewedById)
                : null;
              return (
                <div
                  key={rep.id}
                  className="p-4 rounded-2xl bg-gray-50/70 dark:bg-gray-950/60 border border-gray-200/80 dark:border-gray-800 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-black text-gray-900 dark:text-white">
                        {rep.reportDate}
                      </span>
                      <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400">
                        {hrEmp?.name || 'HR'}
                      </span>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          rep.isOnTime
                            ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                            : 'bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300'
                        }`}
                      >
                        {rep.isOnTime ? 'On Time (≤9 PM IST)' : 'Late EOD'}
                      </span>
                      {rep.shortfallCount > 0 && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300">
                          Shortfall: -{rep.shortfallCount} vs Quota
                        </span>
                      )}
                      {rep.managerReviewed ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300">
                          <Award size={10} /> Reviewed: {rep.managerRating}
                        </span>
                      ) : (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300">
                          Awaiting Review
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums">
                      <span className="px-2 py-0.5 rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 font-bold">
                        Int: {rep.interviewsConductedCount}/{rep.interviewsTarget}
                      </span>
                      <span className="px-2 py-0.5 rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700">
                        Calls: {rep.callsScreenedCount}
                      </span>
                      <span className="px-2 py-0.5 rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 text-orange-600 font-semibold">
                        No-Shows: {rep.noShowsCount}
                      </span>
                      <span className="px-2 py-0.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 font-bold">
                        Hires: {rep.hiresClosedCount} • Offers: {rep.offersExtendedCount}
                      </span>
                      <span className="px-2 py-0.5 rounded-lg bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 font-semibold">
                        Tmrw Joiners: {rep.tomorrowJoinersConfirmed}
                      </span>
                    </div>
                  </div>

                  {(rep.topPipelineWins ||
                    rep.sourcingBlockers ||
                    rep.supportNeededFromManagement) && (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-xs">
                      {rep.topPipelineWins && (
                        <div className="p-2.5 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/20 text-emerald-900 dark:text-emerald-200">
                          <strong>Wins:</strong> {rep.topPipelineWins}
                        </div>
                      )}
                      {rep.sourcingBlockers && (
                        <div className="p-2.5 rounded-xl bg-amber-50/60 dark:bg-amber-950/20 text-amber-900 dark:text-amber-200">
                          <strong>Blockers:</strong> {rep.sourcingBlockers}
                        </div>
                      )}
                      {rep.supportNeededFromManagement && (
                        <div className="p-2.5 rounded-xl bg-indigo-50/60 dark:bg-indigo-950/20 text-indigo-900 dark:text-indigo-200">
                          <strong>Support Needed:</strong> {rep.supportNeededFromManagement}
                        </div>
                      )}
                    </div>
                  )}

                  {rep.managerReviewed && rep.managerFeedback && (
                    <div className="p-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-100 dark:border-indigo-900 text-xs text-indigo-900 dark:text-indigo-200">
                      <strong>
                        Manager Feedback ({reviewerEmp?.name || 'Management'} — {rep.managerRating}):
                      </strong>{' '}
                      {rep.managerFeedback}
                    </div>
                  )}

                  {isLeadership && (
                    <div>
                      {reviewingId === rep.id ? (
                        <div className="p-3 rounded-xl bg-white dark:bg-gray-900 border border-indigo-200 dark:border-indigo-800 space-y-2">
                          <div className="flex flex-wrap items-center gap-2">
                            {(['EXCEEDS', 'MEETS', 'NEEDS_COACHING'] as const).map((rt) => (
                              <button
                                key={rt}
                                type="button"
                                onClick={() => setReviewRating(rt)}
                                className={`px-3 py-1 rounded-lg text-xs font-bold border ${
                                  reviewRating === rt
                                    ? 'bg-indigo-600 text-white border-indigo-600'
                                    : 'bg-gray-50 dark:bg-gray-800 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-gray-700'
                                }`}
                              >
                                {rt.replace('_', ' ')}
                              </button>
                            ))}
                          </div>
                          <div className="flex gap-2">
                            <input
                              type="text"
                              value={reviewFeedback}
                              onChange={(e) => setReviewFeedback(e.target.value)}
                              placeholder="Manager / COO feedback for HR..."
                              className="flex-1 px-3 py-1.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-950 text-xs"
                            />
                            <button
                              type="button"
                              disabled={savingReview}
                              onClick={() => handleReviewSubmit(rep.id)}
                              className="px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold"
                            >
                              {savingReview ? 'Saving...' : 'Save Review'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setReviewingId(null)}
                              className="px-2.5 py-1.5 rounded-xl text-xs text-gray-500"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setReviewingId(rep.id);
                            setReviewRating(
                              (['EXCEEDS', 'MEETS', 'NEEDS_COACHING'].includes(
                                rep.managerRating || ''
                              )
                                ? (rep.managerRating as 'EXCEEDS' | 'MEETS' | 'NEEDS_COACHING')
                                : 'MEETS')
                            );
                            setReviewFeedback(rep.managerFeedback || '');
                          }}
                          className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline"
                        >
                          {rep.managerReviewed ? 'Edit Manager Review' : 'Review & Rate This EOD →'}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

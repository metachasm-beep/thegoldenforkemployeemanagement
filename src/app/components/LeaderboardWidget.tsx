'use client';

import { useMemo, useState } from 'react';
import Image from 'next/image';
import { SalaryReport } from '@/types';
import { Trophy, Medal, Flame, GraduationCap, Users } from 'lucide-react';
import { motion } from 'framer-motion';

const EMPTY_KRAFTSHALA_LEADERBOARD: SalaryReport[] = [];

export default function LeaderboardWidget({
  report,
  leaderboard,
  kraftshalaLeaderboard = EMPTY_KRAFTSHALA_LEADERBOARD,
  defaultTab = 'core',
  blindMode,
}: {
  report?: SalaryReport;
  leaderboard: SalaryReport[];
  kraftshalaLeaderboard?: SalaryReport[];
  defaultTab?: 'core' | 'kraftshala';
  blindMode: boolean;
}) {
  const [activeTab, setActiveTab] = useState<'core' | 'kraftshala'>(defaultTab);
  const [selectedCohort, setSelectedCohort] = useState<string>('ALL');

  const availableCohorts = useMemo(() => {
    const set = new Set<string>();
    for (const row of kraftshalaLeaderboard) {
      if (row.cohortName) set.add(row.cohortName);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [kraftshalaLeaderboard]);

  const activeRows = useMemo(() => {
    if (activeTab === 'core') return leaderboard;
    if (selectedCohort === 'ALL') return kraftshalaLeaderboard;
    return kraftshalaLeaderboard.filter((row) => (row.cohortName || '') === selectedCohort);
  }, [activeTab, leaderboard, kraftshalaLeaderboard, selectedCohort]);

  const isKraftshalaView = activeTab === 'kraftshala';

  return (
    <div className="bg-white/80 dark:bg-gray-900/50 backdrop-blur-xl p-6 md:p-8 rounded-3xl shadow-sm border border-gray-100 dark:border-gray-800 space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <h3 className="text-xl font-bold text-gray-800 dark:text-gray-100 flex items-center gap-2">
          {isKraftshalaView ? (
            <GraduationCap className="text-teal-500" />
          ) : (
            <Trophy className="text-amber-500" />
          )}
          <span>{isKraftshalaView ? 'Kraftshala Cohort Leaderboard' : 'Core Sales Leaderboard'}</span>
          {blindMode && (
            <span className="text-xs text-gray-400 ml-2" aria-label="Blind Mode Active">
              (Blind Mode Active)
            </span>
          )}
        </h3>

        {/* Core Sales vs Kraftshala Cohort Tabs */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center p-1 rounded-xl bg-gray-100 dark:bg-gray-800 border border-gray-200 dark:border-gray-700">
            <button
              type="button"
              onClick={() => setActiveTab('core')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                activeTab === 'core'
                  ? 'bg-white dark:bg-gray-900 text-indigo-700 dark:text-indigo-300 shadow-xs'
                  : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200'
              }`}
            >
              <Users size={13} />
              Core Sales Team
              <span className="ml-0.5 px-1.5 py-0.5 rounded-full text-[10px] bg-gray-200/80 dark:bg-gray-700 text-gray-700 dark:text-gray-300 tabular-nums">
                {leaderboard.length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('kraftshala')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                activeTab === 'kraftshala'
                  ? 'bg-teal-600 text-white shadow-xs'
                  : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200'
              }`}
            >
              <GraduationCap size={14} />
              Kraftshala Cohort
              <span
                className={`ml-0.5 px-1.5 py-0.5 rounded-full text-[10px] tabular-nums ${
                  activeTab === 'kraftshala'
                    ? 'bg-white/20 text-white'
                    : 'bg-teal-100 dark:bg-teal-900/40 text-teal-700 dark:text-teal-300'
                }`}
              >
                {kraftshalaLeaderboard.length}
              </span>
            </button>
          </div>

          {isKraftshalaView && availableCohorts.length > 1 && (
            <select
              value={selectedCohort}
              onChange={(e) => setSelectedCohort(e.target.value)}
              aria-label="Filter by Kraftshala cohort"
              className="px-3 py-1.5 rounded-xl text-xs font-semibold border border-teal-200 dark:border-teal-800 bg-teal-50/70 dark:bg-teal-950/40 text-teal-800 dark:text-teal-200 outline-none focus:ring-2 focus:ring-teal-500"
            >
              <option value="ALL">All Cohorts ({kraftshalaLeaderboard.length})</option>
              {availableCohorts.map((cohort) => (
                <option key={cohort} value={cohort}>
                  {cohort}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {isKraftshalaView && (
        <div className="px-4 py-3 rounded-xl bg-teal-50/70 dark:bg-teal-950/30 border border-teal-200/70 dark:border-teal-800/60 text-xs text-teal-800 dark:text-teal-200 flex flex-wrap items-center justify-between gap-2">
          <span>
            <strong>Kraftshala Live Sales Project (~4 Weeks):</strong> Students are ranked
            separately from core sales staff by Closed Sales, then Leads Logged. Direct closures
            earn a <strong>10% sales incentive</strong>.
          </span>
        </div>
      )}

      {activeRows.length === 0 ? (
        <div className="py-10 text-center text-sm text-gray-500 dark:text-gray-400">
          {isKraftshalaView
            ? 'No active Kraftshala project students found in this cohort yet.'
            : 'No core sales executives found in the system yet.'}
        </div>
      ) : (
        <div className="flex flex-col gap-3.5">
          {activeRows.map((l, index) => {
            const isMe = report ? l.employeeId === report.employeeId : false;
            const isTopCloser = index === 0 && l.conversions > 0;
            const isOnFire = l.conversions >= (l.target || 5);

            return (
              <motion.div
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: Math.min(index * 0.05, 0.4) }}
                key={l.employeeId}
                className={`flex items-center gap-4 p-3.5 rounded-xl border relative overflow-hidden ${
                  isMe
                    ? isKraftshalaView
                      ? 'bg-teal-50 dark:bg-teal-900/20 border-teal-200 dark:border-teal-800'
                      : 'bg-orange-50 dark:bg-orange-900/20 border-orange-100 dark:border-orange-900/50'
                    : 'bg-gray-50 dark:bg-gray-800/50 border-gray-200 dark:border-gray-700'
                }`}
              >
                <div
                  className={`absolute left-0 top-0 bottom-0 w-1 ${
                    isMe
                      ? isKraftshalaView
                        ? 'bg-teal-500'
                        : 'bg-orange-500'
                      : isTopCloser
                      ? 'bg-amber-500'
                      : 'bg-gray-400'
                  }`}
                />

                {isTopCloser ? (
                  <motion.div
                    animate={{ scale: [1, 1.2, 1] }}
                    transition={{ repeat: Infinity, duration: 2 }}
                  >
                    <Medal className="text-amber-500" size={28} />
                  </motion.div>
                ) : (
                  <div className="w-8 text-center font-bold text-gray-400 shrink-0 tabular-nums">
                    #{index + 1}
                  </div>
                )}

                <div className="flex-1 min-w-0">
                  <div className="font-bold text-gray-900 dark:text-gray-100 text-sm flex items-center gap-2 flex-wrap">
                    <span className="truncate">{isMe ? 'You' : l.employeeName}</span>
                    {isKraftshalaView && l.cohortName && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-teal-100 dark:bg-teal-900/50 text-teal-800 dark:text-teal-200 border border-teal-200/80 dark:border-teal-800 shrink-0">
                        🎓 {l.cohortName}
                      </span>
                    )}
                    {isOnFire && (
                      <motion.div
                        animate={{ scale: [1, 1.2, 1] }}
                        transition={{ repeat: Infinity, duration: 1.5 }}
                      >
                        <Flame
                          size={14}
                          className="text-orange-500 shrink-0"
                          aria-label="On Fire Badge"
                        />
                      </motion.div>
                    )}
                  </div>
                  <p
                    className={`text-xs font-medium mt-0.5 ${
                      isMe
                        ? isKraftshalaView
                          ? 'text-teal-700 dark:text-teal-300'
                          : 'text-orange-600 dark:text-orange-500'
                        : 'text-gray-500 dark:text-gray-400'
                    }`}
                    title={`${l.leads ?? 0} leads associated`}
                  >
                    {blindMode && !isMe ? (
                      <span aria-label="Hidden in blind mode">***</span>
                    ) : isKraftshalaView ? (
                      <span>
                        {l.conversions} {l.conversions === 1 ? 'Closed Sale' : 'Closed Sales'} •{' '}
                        {l.verifiedDemos ?? 0}{' '}
                        {(l.verifiedDemos ?? 0) === 1 ? 'Verified Demo' : 'Verified Demos'} •{' '}
                        {l.leads ?? 0} {l.leads === 1 ? 'Lead Logged' : 'Leads Logged'}
                      </span>
                    ) : (
                      <span>
                        {l.conversions} {l.conversions === 1 ? 'Conversion' : 'Conversions'} •{' '}
                        {l.leads ?? 0} {l.leads === 1 ? 'Associated Lead' : 'Associated Leads'}
                      </span>
                    )}
                  </p>
                </div>

                {isKraftshalaView && !(blindMode && !isMe) && l.totalPayout > 0 && (
                  <div className="hidden sm:flex flex-col items-end shrink-0 mr-1">
                    <span className="text-xs font-extrabold text-teal-700 dark:text-teal-300 tabular-nums">
                      ₹{l.totalPayout.toLocaleString('en-IN')}
                    </span>
                    <span className="text-[10px] text-gray-400">10% Earned</span>
                  </div>
                )}

                <div className="relative w-8 h-8 rounded-full overflow-hidden shrink-0">
                  <Image
                    src={
                      l.avatarUrl ||
                      `https://ui-avatars.com/api/?name=${encodeURIComponent(
                        l.employeeName
                      )}&background=random`
                    }
                    alt={l.employeeName}
                    fill
                    className="object-cover"
                    sizes="32px"
                  />
                </div>
              </motion.div>
            );
          })}
        </div>
      )}
    </div>
  );
}

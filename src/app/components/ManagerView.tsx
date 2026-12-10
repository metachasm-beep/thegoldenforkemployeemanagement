'use client';

import { useMemo, useState } from 'react';
import {
  Employee,
  Lead,
  SalaryReport,
  AuditLog,
  CustomFieldDefinition,
  CloserLeadAssignmentRecord,
  HrCandidateRecord,
  HrChannelSpendRecord,
  HrDailyReportRecord,
} from '@/types';
import { HiringRecord, toIstDateKey } from '@/lib/hiringMetrics';
import { getLeadNetAnnualRevenue, PT_SALES_CONSTANTS } from '@/lib/compensation';
import LazyManagerDashboard from './LazyManagerDashboard';
import LeadsBoard from './LeadsBoard';
import PayrollTable from './PayrollTable';
import AuditLogsWidget from './AuditLogsWidget';
import HrRecruitmentHub from './HrRecruitmentHub';
import {
  Target,
  BarChart3,
  Wallet,
  ScrollText,
  TrendingUp,
  AlertCircle,
  Users,
  CheckCircle2,
  Briefcase,
} from 'lucide-react';

type Props = {
  employees: Employee[];
  leads: Lead[];
  reports: SalaryReport[];
  auditLogs: AuditLog[];
  hiringRecords?: HiringRecord[];
  hrCandidates?: HrCandidateRecord[];
  hrDailyReports?: HrDailyReportRecord[];
  hrChannelSpends?: HrChannelSpendRecord[];
  todayIST?: string;
  customFieldDefs?: CustomFieldDefinition[];
  currentUserId?: string;
  currentUserName?: string;
  currentUserRole?: string;
  todayCloserAssignments?: CloserLeadAssignmentRecord[];
  isHR?: boolean;
};

type ManagerSectionTab = 'leads' | 'hr' | 'analytics' | 'payroll' | 'rules';
type HrSectionTab = 'recruitment' | 'hiring_analytics' | 'payroll_rules';

const EMPTY_HIRING_RECORDS: HiringRecord[] = [];
const EMPTY_HR_CANDIDATES: HrCandidateRecord[] = [];
const EMPTY_HR_DAILY_REPORTS: HrDailyReportRecord[] = [];
const EMPTY_HR_CHANNEL_SPENDS: HrChannelSpendRecord[] = [];
const EMPTY_CUSTOM_FIELDS: CustomFieldDefinition[] = [];
const EMPTY_CLOSER_ASSIGNMENTS: CloserLeadAssignmentRecord[] = [];

export default function ManagerView({
  employees,
  leads,
  reports,
  auditLogs,
  hiringRecords = EMPTY_HIRING_RECORDS,
  hrCandidates = EMPTY_HR_CANDIDATES,
  hrDailyReports = EMPTY_HR_DAILY_REPORTS,
  hrChannelSpends = EMPTY_HR_CHANNEL_SPENDS,
  todayIST,
  customFieldDefs = EMPTY_CUSTOM_FIELDS,
  currentUserId = '',
  currentUserName = 'Team',
  currentUserRole,
  todayCloserAssignments = EMPTY_CLOSER_ASSIGNMENTS,
  isHR = false,
}: Props) {
  // For Managers & COO, land directly on Leads Pipeline right at the top!
  const [activeTab, setActiveTab] = useState<ManagerSectionTab>('leads');
  const [hrTab, setHrTab] = useState<HrSectionTab>('recruitment');
  const resolvedTodayIST = todayIST || toIstDateKey(new Date());

  const totalHrInterviews = useMemo(
    () => hrCandidates.reduce((sum, c) => sum + (c.interviews?.length || 0), 0),
    [hrCandidates]
  );

  const quickStats = useMemo(() => {
    const convertedCount = leads.filter((l) => l.status === 'Converted').length;
    const activeLeads = leads.filter(
      (l) => l.status !== 'Converted' && l.status !== 'Lost'
    );
    let forecastedRevenue = 0;
    let stagnantCount = 0;
    const nowMs = new Date(`${resolvedTodayIST}T23:59:59+05:30`).getTime();
    for (const l of activeLeads) {
      let prob = 0.1;
      if (l.status === 'Lead Captured') prob = 0.2;
      if (l.status === 'Proposal Sent') prob = 0.5;
      if (l.status === 'Pending Verification') prob = 0.9;
      forecastedRevenue += getLeadNetAnnualRevenue(l) * prob;

      const dateMs = new Date(l.createdAt || l.date).getTime();
      if (!Number.isNaN(dateMs) && (nowMs - dateMs) / (1000 * 3600 * 24) > 5) {
        stagnantCount += 1;
      }
    }
    return {
      convertedCount,
      forecastedRevenue: Math.round(forecastedRevenue),
      stagnantCount,
    };
  }, [leads, resolvedTodayIST]);

  const PayoutRulesSection = (
    <section className="bg-white/70 dark:bg-gray-900/70 backdrop-blur-xl p-6 md:p-8 rounded-3xl shadow-sm border border-gray-100 dark:border-gray-800 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <h2 className="text-xl font-bold text-gray-800 dark:text-gray-100 flex items-center gap-2 text-balance">
          <span className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-900/30 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
            📜
          </span>
          Payout &amp; Probation Rules (Full-Time, Part-Time, Closer &amp; Kraftshala)
        </h2>
        <span className="text-xs font-mono font-semibold px-3 py-1 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
          Part-Time Ref: {PT_SALES_CONSTANTS.DOCUMENT_REF}
        </span>
      </div>

      {/* Full-Time Sales Executive Rules */}
      <div>
        <h3 className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 mb-3">
          A. Full-Time Sales Executive Compensation
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-sm text-gray-700 dark:text-gray-300">
          <div className="bg-gray-50 dark:bg-gray-800/50 p-4 rounded-xl border border-gray-100 dark:border-gray-700">
            <h4 className="font-bold text-gray-900 dark:text-white mb-2">Month 1 (Probation)</h4>
            <ul className="list-disc pl-4 space-y-2">
              <li>
                <span className="font-semibold text-green-600 dark:text-green-400">≥ 2 Sales:</span>{' '}
                ₹15,000 Base Salary
              </li>
              <li>
                <span className="font-semibold text-red-600 dark:text-red-400">&lt; 2 Sales:</span>{' '}
                ₹0 Base + Termination Risk
              </li>
            </ul>
          </div>
          <div className="bg-gray-50 dark:bg-gray-800/50 p-4 rounded-xl border border-gray-100 dark:border-gray-700">
            <h4 className="font-bold text-gray-900 dark:text-white mb-2">Month 2+ (Standard)</h4>
            <ul className="list-disc pl-4 space-y-2">
              <li>
                <span className="font-semibold text-green-600 dark:text-green-400">≥ 5 Sales:</span>{' '}
                ₹45,000 Base Salary
              </li>
              <li>
                <span className="font-semibold text-amber-600 dark:text-amber-500">
                  &lt; 5 Sales:
                </span>{' '}
                ₹9,000 per Sale
                <br />
                <span className="text-xs text-gray-500">
                  (Triggers auto-relegation to Month 1 rules)
                </span>
              </li>
            </ul>
          </div>
          <div className="bg-gray-50 dark:bg-gray-800/50 p-4 rounded-xl border border-gray-100 dark:border-gray-700">
            <h4 className="font-bold text-gray-900 dark:text-white mb-2">
              Bonuses &amp; Milestones
            </h4>
            <ul className="list-disc pl-4 space-y-2">
              <li>
                <span className="font-semibold text-blue-600 dark:text-blue-400">Performance:</span>{' '}
                ₹5,000 per sale over quota (5)
              </li>
              <li>
                <span className="font-semibold text-purple-600 dark:text-purple-400">
                  Milestone:
                </span>{' '}
                ₹1,00,000 every 100 cumulative sales
              </li>
            </ul>
          </div>
        </div>
      </div>

      {/* Part-Time Field Sales & Product Demonstration Executive Rules */}
      <div className="pt-4 border-t border-gray-200/70 dark:border-gray-800">
        <h3 className="text-xs font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400 mb-3">
          B. Part-Time Field Sales &amp; Product Demonstration Executive (
          {PT_SALES_CONSTANTS.DOCUMENT_REF})
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-sm text-gray-700 dark:text-gray-300">
          <div className="bg-amber-50/50 dark:bg-amber-950/20 p-4 rounded-xl border border-amber-100 dark:border-amber-900/40">
            <h4 className="font-bold text-gray-900 dark:text-white mb-2">
              Month 1 Probation (3 Tiers)
            </h4>
            <ul className="list-disc pl-4 space-y-1.5 text-xs">
              <li>
                <span className="font-semibold text-green-600 dark:text-green-400">Tier 1:</span> ≥
                ₹59,950 Net Rev + ≥ 15 Verified Demos → <strong>₹6,000 Fixed Fee</strong> (+20%
                accel &gt; ₹60k) &amp; Clears Probation
              </li>
              <li>
                <span className="font-semibold text-amber-600 dark:text-amber-400">Tier 2:</span>{' '}
                ₹23,990–₹59,949 Net Rev + ≥ 15 Demos → <strong>₹6,000 Fixed Fee</strong> (Terminates
                at end of Month 1)
              </li>
              <li>
                <span className="font-semibold text-red-600 dark:text-red-400">Tier 3:</span> &lt;
                ₹23,990 Net Rev OR &lt; 15 Demos → <strong>₹0 Forfeited</strong> &amp; Termination
              </li>
            </ul>
          </div>
          <div className="bg-amber-50/50 dark:bg-amber-950/20 p-4 rounded-xl border border-amber-100 dark:border-amber-900/40">
            <h4 className="font-bold text-gray-900 dark:text-white mb-2">
              Month 2+ Standard Part-Time
            </h4>
            <ul className="list-disc pl-4 space-y-1.5 text-xs">
              <li>
                <span className="font-semibold text-green-600 dark:text-green-400">
                  Quota Met (≥ ₹59,950 + 15 Demos):
                </span>{' '}
                <strong>₹18,000 Fixed Base</strong>
              </li>
              <li>
                <span className="font-semibold text-amber-600 dark:text-amber-400">
                  Under Quota (&lt; ₹59,950):
                </span>{' '}
                ₹18k base void; paid <strong>30% of Net Annual Revenue</strong> (e.g. ₹3,600/POS,
                ₹4,500/PMS, ₹10,500/Suite) + Secondary Probation
              </li>
            </ul>
          </div>
          <div className="bg-amber-50/50 dark:bg-amber-950/20 p-4 rounded-xl border border-amber-100 dark:border-amber-900/40">
            <h4 className="font-bold text-gray-900 dark:text-white mb-2">
              Accelerator, Upsells &amp; Milestones
            </h4>
            <ul className="list-disc pl-4 space-y-1.5 text-xs">
              <li>
                <span className="font-semibold text-blue-600 dark:text-blue-400">
                  Over-Quota Accelerator:
                </span>{' '}
                <strong>20% uncapped bonus</strong> on Net Annual Revenue above ₹60,000/mo
              </li>
              <li>
                <span className="font-semibold text-purple-600 dark:text-purple-400">
                  Cumulative Milestone:
                </span>{' '}
                <strong>₹60,000 bonus</strong> per ₹12,00,000 cumulative settled Net Revenue
              </li>
              <li>
                <span className="font-semibold text-indigo-600 dark:text-indigo-400">
                  90-Day Upsell Window:
                </span>{' '}
                100% credit on module upgrades within 90 days of initial settlement
              </li>
            </ul>
          </div>
        </div>
      </div>

      {/* Closer Compensation Rules */}
      <div className="pt-4 border-t border-gray-200/70 dark:border-gray-800">
        <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 mb-3">
          C. Closer (Deal Closing Specialist — COO Monitored)
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-sm text-gray-700 dark:text-gray-300">
          <div className="bg-emerald-50/50 dark:bg-emerald-950/20 p-4 rounded-xl border border-emerald-100 dark:border-emerald-900/40">
            <h4 className="font-bold text-gray-900 dark:text-white mb-2">
              2-Month Probation &amp; Base Salary
            </h4>
            <ul className="list-disc pl-4 space-y-1.5 text-xs">
              <li>
                <span className="font-semibold text-amber-600 dark:text-amber-400">
                  Months 1–2 (Probation):
                </span>{' '}
                <strong>₹30,000 / month</strong> fixed base
              </li>
              <li>
                <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                  Month 3+ (Post-Probation):
                </span>{' '}
                <strong>₹60,000 / month</strong> fixed base
              </li>
            </ul>
          </div>
          <div className="bg-emerald-50/50 dark:bg-emerald-950/20 p-4 rounded-xl border border-emerald-100 dark:border-emerald-900/40">
            <h4 className="font-bold text-gray-900 dark:text-white mb-2">
              10% Sales Incentive &amp; Full Credit
            </h4>
            <ul className="list-disc pl-4 space-y-1.5 text-xs">
              <li>
                <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                  Closing Incentive:
                </span>{' '}
                <strong>10% of closed sales</strong> (settled Net Annual Revenue)
              </li>
              <li>
                <span className="font-semibold text-indigo-600 dark:text-indigo-400">
                  Conversion Attribution:
                </span>{' '}
                Closer receives <strong>100% conversion credit</strong> even on leads generated by
                active Sales Executives
              </li>
            </ul>
          </div>
          <div className="bg-emerald-50/50 dark:bg-emerald-950/20 p-4 rounded-xl border border-emerald-100 dark:border-emerald-900/40">
            <h4 className="font-bold text-gray-900 dark:text-white mb-2">
              Daily 10-Lead Queue &amp; EOD Governance
            </h4>
            <ul className="list-disc pl-4 space-y-1.5 text-xs">
              <li>
                No cold lead generation — COO/Manager dispatches <strong>10 fresh leads/day</strong>
              </li>
              <li>
                <strong>Follow-Up / Proposal Sent</strong> leads stay in Carry-Over tab separately
                from tomorrow&apos;s fresh 10
              </li>
              <li>
                Mandatory EOD report due <strong>9:00 PM IST</strong> (unworked count flagged to
                COO)
              </li>
            </ul>
          </div>
        </div>
      </div>

      {/* Kraftshala Partner Students (~4-Week Live Sales Project) */}
      <div className="pt-4 border-t border-gray-200/70 dark:border-gray-800">
        <h3 className="text-xs font-bold uppercase tracking-wider text-teal-600 dark:text-teal-400 mb-3">
          D. Kraftshala Partner Students (~4-Week Live Sales Project)
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-sm text-gray-700 dark:text-gray-300">
          <div className="bg-teal-50/50 dark:bg-teal-950/20 p-4 rounded-xl border border-teal-100 dark:border-teal-900/40">
            <h4 className="font-bold text-gray-900 dark:text-white mb-2">
              10% Sales Incentive (No Base)
            </h4>
            <ul className="list-disc pl-4 space-y-1.5 text-xs">
              <li>
                <span className="font-semibold text-teal-700 dark:text-teal-300">Base Salary:</span>{' '}
                <strong>₹0 / month</strong> (no probation lock or relegation)
              </li>
              <li>
                <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                  Sales Incentive:
                </span>{' '}
                <strong>10% of closed sales</strong> (settled Net Annual Revenue on deals closed
                directly by the student)
              </li>
            </ul>
          </div>
          <div className="bg-teal-50/50 dark:bg-teal-950/20 p-4 rounded-xl border border-teal-100 dark:border-teal-900/40">
            <h4 className="font-bold text-gray-900 dark:text-white mb-2">
              HR Hiring Exclusion &amp; Conversion
            </h4>
            <ul className="list-disc pl-4 space-y-1.5 text-xs">
              <li>
                Managers, COO &amp; HR can onboard cohorts, but students are{' '}
                <strong>never counted as HR hires</strong> (excluded from 30/mo hiring aim)
              </li>
              <li>
                Converting a top student to an official role (Part-Time, Full-Time, or Closer) also{' '}
                <strong>does not count</strong> toward HR&apos;s monthly hiring target
              </li>
            </ul>
          </div>
          <div className="bg-teal-50/50 dark:bg-teal-950/20 p-4 rounded-xl border border-teal-100 dark:border-teal-900/40">
            <h4 className="font-bold text-gray-900 dark:text-white mb-2">
              ~4-Week Sprint &amp; Manual Offboarding
            </h4>
            <ul className="list-disc pl-4 space-y-1.5 text-xs">
              <li>
                Default project duration is <strong>4 weeks (28 days)</strong> tracked per cohort
                with mentor scorecard CSV export
              </li>
              <li>
                CRM access stays <strong>open until manually offboarded</strong>; leads retain full
                student &amp; cohort attribution post-offboarding
              </li>
            </ul>
          </div>
        </div>
      </div>

      <div className="p-4 bg-blue-50 dark:bg-blue-900/20 rounded-xl border border-blue-100 dark:border-blue-900/50 text-blue-800 dark:text-blue-300 text-sm">
        <span className="font-bold">⚠️ Settlement &amp; 18% GST Exclusion Rule:</span> Only{' '}
        <strong className="font-bold underline">settled annual subscriptions</strong> cleared into
        the official bank account of Metachasm Enterprises count toward revenue quotas and
        commissions (calculated strictly on Net Annual Fee excluding 18% GST). Enrolling a venue in
        a 14-Day Free Trial counts toward the 15-demo gate (subject to CRM verification) but
        generates ₹0 revenue credit until converted to a paid annual subscription.
      </div>
    </section>
  );

  // HR gets Interviews & Hiring Log right at the top, with 1-click tabs for 30/mo Hiring Analytics & Payroll
  if (isHR) {
    return (
      <div className="space-y-4 w-full min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-3 bg-white/85 dark:bg-gray-900/85 backdrop-blur-md p-2.5 rounded-2xl border border-gray-200/80 dark:border-gray-800 shadow-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              {
                id: 'recruitment' as const,
                label: 'Interviews & Hires Hub',
                badge: String(totalHrInterviews),
                icon: Briefcase,
              },
              {
                id: 'hiring_analytics' as const,
                label: 'Hiring Analytics (30/mo)',
                badge: String(hiringRecords.length),
                icon: BarChart3,
              },
              {
                id: 'payroll_rules' as const,
                label: 'Payroll & Payout Rules',
                badge: String(reports.length),
                icon: Wallet,
              },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = hrTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setHrTab(tab.id)}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs md:text-sm font-bold transition-all ${
                    active
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800'
                  }`}
                >
                  <Icon size={15} />
                  <span>{tab.label}</span>
                  <span
                    className={`text-[10px] font-black px-1.5 py-0.5 rounded-full tabular-nums ${
                      active
                        ? 'bg-white/20 text-white'
                        : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300'
                    }`}
                  >
                    {tab.badge}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {hrTab === 'recruitment' && (
          <HrRecruitmentHub
            initialCandidates={hrCandidates}
            initialDailyReports={hrDailyReports}
            initialChannelSpends={hrChannelSpends}
            employees={employees}
            leads={leads}
            currentUserId={currentUserId}
            currentUserName={currentUserName}
            currentUserRole={currentUserRole || 'HR'}
            todayIST={resolvedTodayIST}
          />
        )}

        {hrTab === 'hiring_analytics' && (
          <LazyManagerDashboard
            employees={employees}
            leads={leads}
            auditLogs={auditLogs}
            hiringRecords={hiringRecords}
            isHR={true}
          />
        )}

        {hrTab === 'payroll_rules' && (
          <div className="space-y-6">
            {PayoutRulesSection}
            <section className="bg-white/70 dark:bg-gray-900/70 backdrop-blur-xl p-6 md:p-8 rounded-3xl shadow-sm border border-gray-100 dark:border-gray-800 relative">
              <PayrollTable reports={reports} />
            </section>
          </div>
        )}
      </div>
    );
  }

  // Managers & COO: Leads Pipeline visible IMMEDIATELY from the top with 1-click workspace tabs
  return (
    <div className="space-y-4 w-full min-w-0">
      {/* Top Executive Navigation Tabs + Compact KPI Pulse */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 bg-white/80 dark:bg-gray-900/80 backdrop-blur-md p-2.5 rounded-2xl border border-gray-200/80 dark:border-gray-800 shadow-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            {
              id: 'leads' as const,
              label: 'Leads Pipeline',
              badge: leads.length.toLocaleString('en-IN'),
              icon: Target,
            },
            {
              id: 'hr' as const,
              label: 'HR Interviews & Hires',
              badge: String(totalHrInterviews),
              icon: Briefcase,
            },
            {
              id: 'analytics' as const,
              label: 'Analytics & HR Hiring',
              icon: BarChart3,
            },
            {
              id: 'payroll' as const,
              label: 'Master Payroll',
              badge: String(reports.length),
              icon: Wallet,
            },
            {
              id: 'rules' as const,
              label: 'Payout Rules',
              icon: ScrollText,
            },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs md:text-sm font-bold transition-all ${
                  active
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800'
                }`}
              >
                <Icon size={15} />
                <span>{tab.label}</span>
                {tab.badge && (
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

        {/* Inline Micro KPI Strip + Audit Logs Button */}
        <div className="flex flex-wrap items-center gap-2 text-xs px-1">
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 font-bold tabular-nums">
            <CheckCircle2 size={12} /> {quickStats.convertedCount} Won
          </span>
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 font-bold tabular-nums">
            <TrendingUp size={12} /> ₹{quickStats.forecastedRevenue.toLocaleString('en-IN')} Fore.
          </span>
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 font-bold tabular-nums">
            <AlertCircle size={12} /> {quickStats.stagnantCount} Stagnant
          </span>
          <span className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 font-bold tabular-nums">
            <Users size={12} /> {employees.length} Staff
          </span>
          <AuditLogsWidget logs={auditLogs} employees={employees} />
        </div>
      </div>

      {/* TAB 1 (DEFAULT — TOP OF SCREEN): ACTIVE LEADS PIPELINE */}
      {activeTab === 'leads' && (
        <section className="bg-white dark:bg-gray-900 p-4 md:p-6 rounded-3xl shadow-sm border border-gray-100 dark:border-gray-800">
          <LeadsBoard
            initialLeads={leads}
            employees={employees}
            isManager={true}
            currentUserRole={currentUserRole}
            initialTodayCloserAssignments={todayCloserAssignments}
            customFieldDefs={customFieldDefs}
            defaultViewMode="table"
          />
        </section>
      )}

      {/* TAB 2: HR INTERVIEWS & HIRES OVERSIGHT */}
      {activeTab === 'hr' && (
        <HrRecruitmentHub
          initialCandidates={hrCandidates}
          initialDailyReports={hrDailyReports}
          initialChannelSpends={hrChannelSpends}
          employees={employees}
          leads={leads}
          currentUserId={currentUserId}
          currentUserName={currentUserName}
          currentUserRole={currentUserRole || 'Manager'}
          todayIST={resolvedTodayIST}
        />
      )}

      {/* TAB 3: EXECUTIVE ANALYTICS & HR HIRING */}
      {activeTab === 'analytics' && (
        <LazyManagerDashboard
          employees={employees}
          leads={leads}
          auditLogs={auditLogs}
          hiringRecords={hiringRecords}
          isHR={false}
        />
      )}

      {/* TAB 3: MASTER PAYROLL */}
      {activeTab === 'payroll' && (
        <section className="bg-white/70 dark:bg-gray-900/70 backdrop-blur-xl p-6 md:p-8 rounded-3xl shadow-sm border border-gray-100 dark:border-gray-800 relative">
          <PayrollTable reports={reports} />
        </section>
      )}

      {/* TAB 4: PAYOUT & PROBATION RULES */}
      {activeTab === 'rules' && PayoutRulesSection}
    </div>
  );
}

import { Employee, Lead, SalaryReport, CustomFieldDefinition } from '@/types';
import LeadsBoard from './LeadsBoard';
import Link from 'next/link';
import { PT_SALES_CONSTANTS } from '@/lib/compensation';
import {
  computeKraftshalaSprintProgress,
  getKraftshalaMeta,
  isKraftshalaEmployee,
} from '@/lib/kraftshala';

type Props = {
  loggedInEmployeeId: string;
  employees: Employee[];
  leads: Lead[];
  reports: SalaryReport[];
  settings: Record<string, string>;
  customFieldDefs?: CustomFieldDefinition[];
};

export default function EmployeeView({
  loggedInEmployeeId,
  employees,
  leads,
  reports,
  customFieldDefs = [],
}: Props) {
  const myReport = reports.find((r) => r.employeeId === loggedInEmployeeId);

  const loggedInEmployee = employees.find((e) => e.id === loggedInEmployeeId);
  const isTeamLead = loggedInEmployee?.role === 'Team Lead';
  const isPartTime = Boolean(myReport?.isPartTime);
  const isKraftshala = Boolean(myReport?.isKraftshala || isKraftshalaEmployee(loggedInEmployee));
  const kraftshalaMeta =
    isKraftshala && loggedInEmployee ? getKraftshalaMeta(loggedInEmployee) : null;
  const kraftshalaProgress = kraftshalaMeta
    ? computeKraftshalaSprintProgress(
        kraftshalaMeta.projectStartDate,
        kraftshalaMeta.projectEndDate
      )
    : null;

  const myLeads = leads.filter((l) => {
    if (l.employeeId === loggedInEmployeeId) return true;
    if (isTeamLead) {
      const leadOwner = employees.find((e) => e.id === l.employeeId);
      return leadOwner?.managerId === loggedInEmployeeId;
    }
    return false;
  });

  if (!myReport) {
    return (
      <div className="bg-red-50 p-6 rounded-2xl border border-red-100 text-red-600 shadow-sm">
        <p className="font-semibold">⚠️ Employee record unlinked. Please contact HR.</p>
      </div>
    );
  }

  const teamEmployees = isTeamLead
    ? employees.filter((e) => e.id === loggedInEmployeeId || e.managerId === loggedInEmployeeId)
    : loggedInEmployee
    ? [loggedInEmployee]
    : [];

  return (
    <div className="space-y-6">
      {isKraftshala && kraftshalaMeta && kraftshalaProgress && (
        <section className="bg-gradient-to-r from-slate-900 via-teal-950 to-slate-900 text-white p-6 rounded-3xl shadow-lg border border-teal-500/30 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-teal-500/20 text-teal-300 border border-teal-400/30">
                🎓 Kraftshala Sales Project
              </span>
              <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-white/10 text-teal-100 border border-white/15">
                {kraftshalaMeta.cohortName}
              </span>
              <span className="text-xs text-teal-200">
                {kraftshalaProgress.statusLabel}
              </span>
            </div>
            <p className="text-sm font-semibold text-white">
              {myReport.kraftshalaIncentivePercent || 10}% Sales Incentive on every closed Net Annual Subscription •{' '}
              <span className="text-teal-200 font-normal">
                {kraftshalaMeta.projectStartDate} → {kraftshalaMeta.projectEndDate}
              </span>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 w-full lg:w-auto justify-between lg:justify-end">
            <div className="flex items-center gap-2.5 flex-wrap">
              <div className="bg-white/10 px-3.5 py-2 rounded-xl border border-white/10 text-center">
                <p className="text-[10px] uppercase tracking-wider text-teal-200">Leads Logged</p>
                <p className="text-sm font-mono font-bold tabular-nums">{myLeads.length}</p>
              </div>
              <div className="bg-white/10 px-3.5 py-2 rounded-xl border border-white/10 text-center">
                <p className="text-[10px] uppercase tracking-wider text-teal-200">Verified Demos</p>
                <p className="text-sm font-mono font-bold tabular-nums">
                  {myReport.verifiedDemos || 0}
                </p>
              </div>
              <div className="bg-white/10 px-3.5 py-2 rounded-xl border border-white/10 text-center">
                <p className="text-[10px] uppercase tracking-wider text-teal-200">Closed Sales</p>
                <p className="text-sm font-mono font-bold tabular-nums">{myReport.conversions}</p>
              </div>
              <div className="bg-white/10 px-3.5 py-2 rounded-xl border border-white/10 text-center">
                <p className="text-[10px] uppercase tracking-wider text-teal-200">10% Incentive</p>
                <p className="text-sm font-mono font-bold text-emerald-400 tabular-nums">
                  ₹{myReport.totalPayout.toLocaleString('en-IN')}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Link
                href="/leads/new"
                className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition-colors shadow-sm"
              >
                + Log New Lead
              </Link>
              <Link
                href="/leaderboard"
                className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/15 font-bold text-xs transition-colors"
              >
                Kraftshala Leaderboard
              </Link>
              <Link
                href="/earnings"
                className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition-colors"
              >
                View 10% Earnings →
              </Link>
            </div>
          </div>
        </section>
      )}

      {isPartTime && (
        <section className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white p-6 rounded-3xl shadow-lg border border-indigo-500/30 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-400/30">
                Part-Time Field Sales &amp; Product Demo Executive ({PT_SALES_CONSTANTS.DOCUMENT_REF})
              </span>
              <span className="text-xs text-indigo-200">
                {PT_SALES_CONSTANTS.WEEKLY_HOURS_RANGE} • {PT_SALES_CONSTANTS.FIELD_WINDOWS}
              </span>
            </div>
            <p className="text-sm font-semibold text-white">
              {myReport.tierStatusLabel || 'Monthly Performance Tracker Active'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 w-full lg:w-auto justify-between lg:justify-end">
            <div className="flex items-center gap-3">
              <div className="bg-white/10 px-3.5 py-2 rounded-xl border border-white/10 text-center">
                <p className="text-[10px] uppercase tracking-wider text-indigo-200">Net Annual Rev</p>
                <p className="text-sm font-mono font-bold">
                  ₹{(myReport.netRevenueThisMonth || 0).toLocaleString('en-IN')} / ₹60,000
                </p>
              </div>
              <div className="bg-white/10 px-3.5 py-2 rounded-xl border border-white/10 text-center">
                <p className="text-[10px] uppercase tracking-wider text-indigo-200">Verified Demos</p>
                <p className="text-sm font-mono font-bold">
                  {myReport.verifiedDemos || 0} / {PT_SALES_CONSTANTS.MONTHLY_DEMO_QUOTA}
                </p>
              </div>
              <div className="bg-white/10 px-3.5 py-2 rounded-xl border border-white/10 text-center">
                <p className="text-[10px] uppercase tracking-wider text-indigo-200">Est. Payout</p>
                <p className="text-sm font-mono font-bold text-emerald-400">
                  ₹{myReport.totalPayout.toLocaleString('en-IN')}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Link
                href="/leads/new"
                className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition-colors shadow-sm"
              >
                + Log New Lead
              </Link>
              <Link
                href="/earnings"
                className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition-colors"
              >
                View Schedule A &amp; Earnings →
              </Link>
            </div>
          </div>
        </section>
      )}

      <section className="bg-white dark:bg-gray-900 p-4 md:p-8 rounded-3xl shadow-sm border border-slate-100 dark:border-gray-800">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-8">
          <h2 className="text-3xl font-serif font-black tracking-tight text-slate-800 dark:text-gray-100 flex items-center gap-2">
            <span className="w-10 h-10 rounded-lg bg-purple-50 dark:bg-purple-900/30 flex items-center justify-center text-purple-600 dark:text-purple-400">
              📊
            </span>
            My Pipeline
          </h2>
          <Link
            href="/leads/new"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm shadow-sm transition-colors"
          >
            🎯 + Log New Lead
          </Link>
        </div>
        <LeadsBoard
          initialLeads={myLeads}
          employees={teamEmployees}
          isManager={isTeamLead}
          customFieldDefs={customFieldDefs}
        />
      </section>
    </div>
  );
}

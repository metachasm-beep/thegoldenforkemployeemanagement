import DashboardLayout from './components/DashboardLayout';
import { getServerSession } from 'next-auth';
import { authOptions } from './api/auth/[...nextauth]/route';
import { redirect } from 'next/navigation';
import { getEmployees } from '@/lib/db/employees';
import { getLeads } from '@/lib/db/leads';
import { getSystemSettings } from '@/lib/db/settings';
import { buildHiringRecords } from '@/lib/db/hiring';
import { toIstDateKey } from '@/lib/hiringMetrics';
import { generateSalaryReport } from '@/lib/payroll';
import ManagerView from './components/ManagerView';
import EmployeeView from './components/EmployeeView';
import CloserWorkspace from './components/CloserWorkspace';
import { prisma } from '@/lib/prisma';
import { getCustomFieldDefinitions } from '@/services/customFieldService';
import {
  AlertCircle,
  ShieldCheck,
  Clock,
  Building2,
  Award,
  ArrowRight,
  Eye,
  Send,
  MessageSquare,
} from 'lucide-react';
import Link from 'next/link';
import { COO_CONTRACT_CONSTANTS, calculateCooVesting } from '@/lib/cooCompensation';
import {
  computeCooCloserOversightSummary,
  isPrimaryManager,
  PRIMARY_MANAGER_EMAIL,
} from '@/lib/closerEngine';
import { loadCooCloserOversightStreams } from '@/lib/db/closerOversight';
import { sweepIdleCloserSessions } from '@/services/closerService';
import {
  CloserDailyReportRecord,
  CloserLeadAssignmentRecord,
  CloserWorkSessionRecord,
} from '@/types';

export const dynamic = 'force-dynamic';

export default async function Home() {
  const session = await getServerSession(authOptions);

  if (!session || !session.user) redirect('/login');

  const role = (session.user as any).role || 'Employee';
  const userEmail = (session.user as any).email || '';
  const loggedInEmployeeId = (session.user as any).employeeId;
  const isManager = role === 'Manager' || role === 'COO' || role === 'HR';
  const canViewCoo = role === 'Manager' || role === 'COO';
  const primaryManager = isPrimaryManager(role, userEmail);
  const isHR = role === 'HR';
  const isCloser = role === 'Closer';

  const currentMonthPrefix = new Date().toISOString().slice(0, 7);
  const todayIST = toIstDateKey(new Date());

  if (isCloser && loggedInEmployeeId) {
    await sweepIdleCloserSessions(loggedInEmployeeId).catch(() => {});
  } else if (canViewCoo) {
    await sweepIdleCloserSessions().catch(() => {});
  }

  const [
    employees,
    leads,
    settings,
    auditLogsRes,
    createEmployeeLogs,
    invoicesRes,
    customFields,
    cooSessions,
    cooMonthlyLedgers,
    activeDeploymentsCount,
    closerAssignmentsRaw,
    closerDailyReportsRaw,
    closerWorkSessionsRaw,
  ] = await Promise.all([
    getEmployees(),
    getLeads(),
    getSystemSettings(),
    prisma.auditLog.findMany({ orderBy: { timestamp: 'desc' }, take: 20 })
      .then(data => ({ data, error: null as string | null }))
      .catch(err => {
        console.error("Failed to load audit logs:", err);
        return { data: [], error: (err?.message as string) || 'Database connection error' };
      }),
    isManager
      ? prisma.auditLog.findMany({
          where: { action: 'CREATE_EMPLOYEE' },
          orderBy: { timestamp: 'desc' },
        }).catch(() => [])
      : Promise.resolve([]),
    prisma.invoice.findMany()
      .then(data => ({ data, error: null as string | null }))
      .catch(err => {
        console.error("Failed to load invoices:", err);
        return { data: [], error: (err?.message as string) || 'Database connection error' };
      }),
    getCustomFieldDefinitions('LEAD'),
    canViewCoo
      ? prisma.cooWorkSession.findMany({ orderBy: { startedAt: 'desc' }, take: 60 }).catch(() => [])
      : Promise.resolve([]),
    canViewCoo
      ? prisma.cooMonthlyLedger.findMany({ orderBy: { month: 'desc' }, take: 24 }).catch(() => [])
      : Promise.resolve([]),
    canViewCoo
      ? prisma.merchantDeployment.count().catch(() => 0)
      : Promise.resolve(0),
    isCloser && loggedInEmployeeId
      ? prisma.closerLeadAssignment
          .findMany({
            where: { closerId: loggedInEmployeeId },
            orderBy: [{ batchDate: 'desc' }, { slotNumber: 'asc' }],
            take: 300,
          })
          .catch(() => [])
      : primaryManager
      ? prisma.closerLeadAssignment
          .findMany({
            orderBy: [{ batchDate: 'desc' }, { slotNumber: 'asc' }],
            take: 400,
          })
          .catch(() => [])
      : canViewCoo
      ? prisma.closerLeadAssignment
          .findMany({
            where: { batchDate: todayIST, isRecycled: false },
            orderBy: { slotNumber: 'asc' },
          })
          .catch(() => [])
      : Promise.resolve([]),
    isCloser && loggedInEmployeeId
      ? prisma.closerDailyReport
          .findMany({
            where: { closerId: loggedInEmployeeId },
            orderBy: { reportDate: 'desc' },
            take: 60,
          })
          .catch(() => [])
      : primaryManager
      ? prisma.closerDailyReport
          .findMany({
            orderBy: { reportDate: 'desc' },
            take: 60,
          })
          .catch(() => [])
      : Promise.resolve([]),
    isCloser && loggedInEmployeeId
      ? prisma.closerWorkSession
          .findMany({
            where: { employeeId: loggedInEmployeeId },
            orderBy: { startedAt: 'desc' },
            take: 150,
          })
          .catch(() => [])
      : canViewCoo
      ? prisma.closerWorkSession
          .findMany({
            where: { sessionDate: todayIST },
            orderBy: { startedAt: 'desc' },
            take: 100,
          })
          .catch(() => [])
      : Promise.resolve([]),
  ]);

  const auditLogs = auditLogsRes.data;
  const invoices = invoicesRes.data;
  const dbErrorNotice = auditLogsRes.error || invoicesRes.error;
  const hiringRecords = isManager ? buildHiringRecords(createEmployeeLogs, employees) : [];

  const reports = generateSalaryReport(employees, leads, invoices);

  // Serialize Closer assignments & reports for Client Component
  const closerAssignments: CloserLeadAssignmentRecord[] = closerAssignmentsRaw.map((a: any) => ({
    ...a,
    assignedAt: a.assignedAt.toISOString(),
    firstTouchedAt: a.firstTouchedAt ? a.firstTouchedAt.toISOString() : null,
    lastWorkedAt: a.lastWorkedAt ? a.lastWorkedAt.toISOString() : null,
    closedAt: a.closedAt ? a.closedAt.toISOString() : null,
  }));
  const closerDailyReports: CloserDailyReportRecord[] = closerDailyReportsRaw.map((r: any) => ({
    ...r,
    deadlineAt: r.deadlineAt.toISOString(),
    submittedAt: r.submittedAt.toISOString(),
    cooReviewedAt: r.cooReviewedAt ? r.cooReviewedAt.toISOString() : null,
  }));
  const closerWorkSessions: CloserWorkSessionRecord[] = closerWorkSessionsRaw.map((s: any) => ({
    ...s,
    startedAt: s.startedAt.toISOString(),
    lastHeartbeatAt: s.lastHeartbeatAt.toISOString(),
    endedAt: s.endedAt ? s.endedAt.toISOString() : null,
  }));
  const activeCloserSessionsToday = closerWorkSessions.filter((s) => s.status === 'ACTIVE');

  const closerEmployee = isCloser
    ? employees.find((e) => e.id === loggedInEmployeeId) || null
    : null;
  const closerSalaryReport = isCloser
    ? reports.find((r) => r.employeeId === loggedInEmployeeId) || null
    : null;

  // Scope leads passed to CloserWorkspace strictly to leads assigned to this Closer
  const closerAssignedLeadIds = isCloser
    ? new Set([
        ...closerAssignments.map((a) => a.leadId),
        ...leads.filter((l) => l.closerId === loggedInEmployeeId).map((l) => l.leadId),
      ])
    : new Set<string>();
  const closerScopedLeads = isCloser
    ? leads.filter((l) => closerAssignedLeadIds.has(l.leadId))
    : [];

  // COO Live Governance Metrics for Founder / COO Banner
  const activeCooSession = cooSessions.find(s => s.status === 'ACTIVE');
  const currentMonthMinutes = cooSessions
    .filter(s => new Date(s.startedAt).toISOString().startsWith(currentMonthPrefix))
    .reduce((acc, s) => acc + (s.durationMinutes || 0), 0);
  const currentMonthHours = Math.round((currentMonthMinutes / 60) * 10) / 10;
  const completedVestingMonths = cooMonthlyLedgers.filter(l => l.qualifiesAsCompletedMonth).length;
  const vestingState = calculateCooVesting({ completedMonths: completedVestingMonths });

  const todayCloserAssignments = closerAssignments.filter(
    (a) => a.batchDate === todayIST && !a.isRecycled
  );

  const oversightSummary = primaryManager
    ? computeCooCloserOversightSummary({
        employees,
        leads,
        assignments: closerAssignments,
        dailyReports: closerDailyReports,
      })
    : null;

  const primaryOversightStreams = primaryManager
    ? await loadCooCloserOversightStreams(employees)
    : { cooCloserMessages: [], cooCloserAuditLogs: [] };

  return (
    <DashboardLayout role={role}>
      <div className="w-full space-y-6 min-w-0">
        {dbErrorNotice && (
          <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 p-5 rounded-2xl flex items-start gap-3 text-amber-900 dark:text-amber-200 shadow-sm" role="alert">
            <AlertCircle className="text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" size={20} />
            <div className="text-sm space-y-1">
              <p className="font-bold">Database Notice: {dbErrorNotice.includes('quota') ? 'Quota Exceeded' : 'Connection Issue'}</p>
              <p className="text-xs opacity-90">{dbErrorNotice}</p>
              {dbErrorNotice.includes('quota') && (
                <p className="text-xs text-amber-700 dark:text-amber-300 pt-1">
                  The Neon PostgreSQL database has exceeded its compute quota. Please upgrade or reset compute in the Neon console.
                </p>
              )}
            </div>
          </div>
        )}

        {(role === 'Manager' || role === 'COO') && (
          <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white p-6 rounded-3xl shadow-lg border border-indigo-500/30 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2.5 flex-wrap">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-indigo-500/20 text-indigo-300 border border-indigo-400/30">
                  <ShieldCheck size={14} /> {COO_CONTRACT_CONSTANTS.DOCUMENT_REF}
                </span>
                {activeCooSession ? (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-400/40 animate-pulse">
                    ● COO Active Session ({activeCooSession.pillar.replace('PILLAR_', 'P')})
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-slate-800 text-slate-300 border border-slate-700">
                    COO Timer Idle
                  </span>
                )}
                {activeCloserSessionsToday.length > 0 && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-sky-500/20 text-sky-300 border border-sky-400/40 animate-pulse">
                    ● {activeCloserSessionsToday.length} Closer
                    {activeCloserSessionsToday.length === 1 ? '' : 's'} Active Now
                  </span>
                )}
              </div>
              <h2 className="text-xl font-bold tracking-tight">
                COO Governance, Closer Desk &amp; Revenue-Share Console ({COO_CONTRACT_CONSTANTS.EXECUTIVE_NAME})
              </h2>
              <p className="text-xs text-slate-300 max-w-2xl">
                5-Pillar work-session monitoring, Closer 10-lead daily dispatch &amp; 9 PM IST EOD reviews, 21-day merchant trial conversions, and 18-month graded vesting ledger.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-4 w-full lg:w-auto justify-between lg:justify-end">
              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="bg-white/5 border border-white/10 px-3.5 py-2 rounded-xl">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400 flex items-center justify-center gap-1">
                    <Clock size={11} /> Month Hrs
                  </div>
                  <div className="text-sm font-bold tabular-nums mt-0.5">
                    {currentMonthHours} / 60h
                  </div>
                </div>
                <div className="bg-white/5 border border-white/10 px-3.5 py-2 rounded-xl">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400 flex items-center justify-center gap-1">
                    <Building2 size={11} /> Deployments
                  </div>
                  <div className="text-sm font-bold tabular-nums mt-0.5">
                    {activeDeploymentsCount}
                  </div>
                </div>
                <div className="bg-white/5 border border-white/10 px-3.5 py-2 rounded-xl">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400 flex items-center justify-center gap-1">
                    <Award size={11} /> Vested Share
                  </div>
                  <div className="text-sm font-bold text-amber-400 tabular-nums mt-0.5">
                    {vestingState.survivingRevenueSharePercent.toFixed(2)}%
                  </div>
                </div>
              </div>

              <Link
                href="/coo"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm transition-colors shadow-md shrink-0"
              >
                Open COO &amp; Closer Console <ArrowRight size={16} />
              </Link>
            </div>
          </div>
        )}

        {primaryManager && oversightSummary && (
          <div className="bg-white dark:bg-gray-900 p-5 rounded-3xl shadow-sm border border-amber-300/70 dark:border-amber-800/60 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-black uppercase tracking-wider bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                  <Eye size={12} /> Manager Oversight ({PRIMARY_MANAGER_EMAIL})
                </span>
                <span className="text-[11px] font-mono text-gray-500">
                  COO ↔ Closer Relationship Pulse ({todayIST} IST)
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 pt-1 text-xs text-gray-700 dark:text-gray-300">
                <span className="inline-flex items-center gap-1.5">
                  <Send size={13} className="text-indigo-500" />
                  Today&apos;s Quota:{' '}
                  <strong className="font-mono text-gray-900 dark:text-white">
                    {oversightSummary.todayQuotaDispatched}/{oversightSummary.todayQuotaTarget}
                  </strong>{' '}
                  <span className="text-gray-500">
                    (COO: {oversightSummary.todayCooDispatched} • Mgr:{' '}
                    {oversightSummary.todayManagerDispatched})
                  </span>
                </span>
                <span>
                  Closer Worked Today:{' '}
                  <strong className="text-emerald-600 dark:text-emerald-400">
                    {oversightSummary.todayCloserWorked}
                  </strong>
                  {oversightSummary.todayCloserUnworked > 0 && (
                    <span className="text-rose-600 dark:text-rose-400 font-bold ml-1">
                      ({oversightSummary.todayCloserUnworked} unworked)
                    </span>
                  )}
                </span>
                <span>
                  Pending COO EOD Reviews:{' '}
                  <strong
                    className={
                      oversightSummary.pendingCooReviewCount > 0
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-emerald-600 dark:text-emerald-400'
                    }
                  >
                    {oversightSummary.pendingCooReviewCount}
                  </strong>
                </span>
                <span className="inline-flex items-center gap-1">
                  <MessageSquare size={12} className="text-purple-500" />
                  COO↔Closer Messages:{' '}
                  <strong className="text-gray-900 dark:text-white">
                    {primaryOversightStreams.cooCloserMessages.length}
                  </strong>
                </span>
              </div>
            </div>

            <Link
              href="/coo?tab=oversight"
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-sm transition-colors shrink-0"
            >
              <Eye size={14} /> Monitor COO ↔ Closer Activities <ArrowRight size={14} />
            </Link>
          </div>
        )}

        {isManager ? (
          <ManagerView
            employees={employees}
            leads={leads}
            reports={reports}
            auditLogs={auditLogs}
            hiringRecords={hiringRecords}
            isHR={isHR}
            currentUserRole={role}
            todayCloserAssignments={todayCloserAssignments}
            customFieldDefs={customFields}
          />
        ) : isCloser && closerEmployee && closerSalaryReport ? (
          <CloserWorkspace
            closer={closerEmployee}
            myReport={closerSalaryReport}
            employees={employees}
            leads={closerScopedLeads}
            assignments={closerAssignments}
            dailyReports={closerDailyReports}
            workSessions={closerWorkSessions}
            todayIST={todayIST}
            customFieldDefs={customFields}
          />
        ) : (
          <EmployeeView
            loggedInEmployeeId={loggedInEmployeeId}
            employees={employees}
            leads={leads}
            reports={reports}
            settings={settings}
            customFieldDefs={customFields}
          />
        )}
      </div>
    </DashboardLayout>
  );
}

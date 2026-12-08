import DashboardLayout from './components/DashboardLayout';
import { getServerSession } from 'next-auth';
import { authOptions } from './api/auth/[...nextauth]/route';
import { redirect } from 'next/navigation';
import { getEmployees } from '@/lib/db/employees';
import { getLeads } from '@/lib/db/leads';
import { getSystemSettings } from '@/lib/db/settings';
import { buildHiringRecords } from '@/lib/db/hiring';
import {
  getHrCandidatesWithInterviews,
  getHrChannelSpends,
  getHrDailyReports,
} from '@/lib/db/hr';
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
    hrCandidates,
    hrDailyReports,
    hrChannelSpends,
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
    isManager ? getHrCandidatesWithInterviews() : Promise.resolve([]),
    isManager ? getHrDailyReports() : Promise.resolve([]),
    isManager ? getHrChannelSpends() : Promise.resolve([]),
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
          <div className="bg-gradient-to-r from-slate-950 via-indigo-950 to-slate-900 text-white px-4 py-3 rounded-2xl shadow-md border border-indigo-500/30 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-bold bg-indigo-500/20 text-indigo-200 border border-indigo-400/30">
                <ShieldCheck size={12} /> {COO_CONTRACT_CONSTANTS.EXECUTIVE_NAME}
              </span>
              {activeCooSession ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-400/40 animate-pulse">
                  ● COO Active ({activeCooSession.pillar.replace('PILLAR_', 'P')})
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-medium bg-slate-800 text-slate-300 border border-slate-700">
                  COO Idle
                </span>
              )}
              {activeCloserSessionsToday.length > 0 && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-bold bg-sky-500/20 text-sky-300 border border-sky-400/40 animate-pulse">
                  ● {activeCloserSessionsToday.length} Closer
                  {activeCloserSessionsToday.length === 1 ? '' : 's'} Active
                </span>
              )}
              <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white/5 border border-white/10 text-[11px] tabular-nums">
                <Clock size={11} className="text-indigo-300" /> {currentMonthHours}/60h
              </span>
              <span className="hidden md:inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white/5 border border-white/10 text-[11px] tabular-nums">
                <Building2 size={11} className="text-sky-300" /> {activeDeploymentsCount} Venues
              </span>
              <span className="hidden lg:inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white/5 border border-white/10 text-[11px] text-amber-300 font-bold tabular-nums">
                <Award size={11} /> {vestingState.survivingRevenueSharePercent.toFixed(2)}%
              </span>
              {primaryManager && oversightSummary && (
                <>
                  <span className="hidden xl:inline-block h-4 w-px bg-white/15" />
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-500/15 border border-amber-400/30 text-[11px] text-amber-200 tabular-nums">
                    <Send size={11} /> Quota: {oversightSummary.todayQuotaDispatched}/
                    {oversightSummary.todayQuotaTarget}
                    {oversightSummary.pendingCooReviewCount > 0 &&
                      ` • ${oversightSummary.pendingCooReviewCount} EOD pending`}
                  </span>
                  <span className="hidden xl:inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white/5 border border-white/10 text-[11px] text-purple-200 tabular-nums">
                    <MessageSquare size={11} /> {primaryOversightStreams.cooCloserMessages.length}
                  </span>
                </>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {primaryManager && oversightSummary && (
                <Link
                  href="/coo?tab=oversight"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/15 font-bold text-xs transition-colors"
                >
                  <Eye size={13} /> Oversight
                </Link>
              )}
              <Link
                href="/coo"
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition-colors shadow-sm"
              >
                COO &amp; Closer Console <ArrowRight size={13} />
              </Link>
            </div>
          </div>
        )}

        {isManager ? (
          <ManagerView
            employees={employees}
            leads={leads}
            reports={reports}
            auditLogs={auditLogs}
            hiringRecords={hiringRecords}
            hrCandidates={hrCandidates}
            hrDailyReports={hrDailyReports}
            hrChannelSpends={hrChannelSpends}
            todayIST={todayIST}
            isHR={isHR}
            currentUserId={loggedInEmployeeId || ''}
            currentUserName={(session.user as { name?: string }).name || userEmail || 'Team'}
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

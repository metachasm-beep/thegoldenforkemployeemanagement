import DashboardLayout from '../components/DashboardLayout';
import { getServerSession } from 'next-auth';
import { authOptions } from '../api/auth/[...nextauth]/route';
import { redirect } from 'next/navigation';
import { getEmployees } from '@/lib/db/employees';
import { getLeads } from '@/lib/db/leads';
import { prisma } from '@/lib/prisma';
import { sweepIdleCooSessions } from '@/services/cooService';
import { sweepIdleCloserSessions } from '@/services/closerService';
import { isPrimaryManager } from '@/lib/closerEngine';
import { loadCooCloserOversightStreams } from '@/lib/db/closerOversight';
import CooOperationsClient from '../components/CooOperationsClient';

export const dynamic = 'force-dynamic';

export default async function CooOperationsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const session = await getServerSession(authOptions);
  if (!session || !session.user) redirect('/login');

  const role = (session.user as any).role || 'Employee';
  const email = (session.user as any).email || '';
  if (role !== 'Manager' && role !== 'COO') {
    redirect('/');
  }

  const primaryManager = isPrimaryManager(role, email);
  const { tab } = await searchParams;

  await Promise.all([
    sweepIdleCooSessions().catch(() => {}),
    sweepIdleCloserSessions().catch(() => {}),
  ]);

  const [
    employees,
    leads,
    sessions,
    weeklyReports,
    monthlyLedgers,
    deployments,
    closerAssignments,
    closerDailyReports,
    closerWorkSessions,
  ] = await Promise.all([
    getEmployees(),
    getLeads(),
    prisma.cooWorkSession
      .findMany({ orderBy: { startedAt: 'desc' }, take: 150 })
      .catch(() => []),
    prisma.cooWeeklyReport
      .findMany({ orderBy: { weekStartDate: 'desc' }, take: 52 })
      .catch(() => []),
    prisma.cooMonthlyLedger
      .findMany({ orderBy: { month: 'desc' }, take: 36 })
      .catch(() => []),
    prisma.merchantDeployment
      .findMany({ orderBy: { updatedAt: 'desc' }, take: 200 })
      .catch(() => []),
    prisma.closerLeadAssignment
      .findMany({ orderBy: [{ batchDate: 'desc' }, { slotNumber: 'asc' }], take: 600 })
      .catch(() => []),
    prisma.closerDailyReport
      .findMany({ orderBy: { reportDate: 'desc' }, take: 120 })
      .catch(() => []),
    prisma.closerWorkSession
      .findMany({ orderBy: { startedAt: 'desc' }, take: 300 })
      .catch(() => []),
  ]);

  const cooEmployee =
    employees.find(e => e.role === 'COO' || e.email.toLowerCase() === 'ankurotto@gmail.com') || null;

  const oversightStreams = primaryManager
    ? await loadCooCloserOversightStreams(employees)
    : { cooCloserMessages: [], cooCloserAuditLogs: [] };

  return (
    <DashboardLayout role={role}>
      <div className="w-full min-w-0">
        <CooOperationsClient
          isFounder={role === 'Manager'}
          isPrimaryManager={primaryManager}
          isCoo={role === 'COO'}
          initialTab={tab}
          cooEmployee={cooEmployee}
          sessions={JSON.parse(JSON.stringify(sessions))}
          weeklyReports={JSON.parse(JSON.stringify(weeklyReports))}
          monthlyLedgers={JSON.parse(JSON.stringify(monthlyLedgers))}
          deployments={JSON.parse(JSON.stringify(deployments))}
          closerAssignments={JSON.parse(JSON.stringify(closerAssignments))}
          closerDailyReports={JSON.parse(JSON.stringify(closerDailyReports))}
          closerWorkSessions={JSON.parse(JSON.stringify(closerWorkSessions))}
          cooCloserMessages={oversightStreams.cooCloserMessages}
          cooCloserAuditLogs={oversightStreams.cooCloserAuditLogs}
          leads={leads}
          employees={employees}
        />
      </div>
    </DashboardLayout>
  );
}

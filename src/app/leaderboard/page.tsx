import DashboardLayout from '../components/DashboardLayout';
import { getServerSession } from 'next-auth';
import { authOptions } from '../api/auth/[...nextauth]/route';
import { redirect } from 'next/navigation';
import { getEmployees } from '@/lib/db/employees';
import { getLeads } from '@/lib/db/leads';
import { getSystemSettings } from '@/lib/db/settings';
import { generateSalaryReport } from '@/lib/payroll';
import { isKraftshalaEmployee, KRAFTSHALA_ROLE } from '@/lib/kraftshala';
import LeaderboardWidget from '../components/LeaderboardWidget';
import { prisma } from '@/lib/prisma';

export const dynamic = 'force-dynamic';
export const maxDuration = 300; // Vercel Pro 5-minute timeout

async function getLeaderboardData() {
  const [employees, leads, settings, invoices] = await Promise.all([
    getEmployees(),
    getLeads(),
    getSystemSettings(),
    prisma.invoice.findMany().catch(() => [])
  ]);
  const reports = generateSalaryReport(employees, leads, invoices);
  const employeeMap = new Map(employees.map((e) => [e.id, e]));

  const enrichAndSort = (list: typeof reports) =>
    list
      .map((r) => {
        const totalConversions = leads.filter(
          (l) => (l.closerId || l.employeeId) === r.employeeId && l.status === 'Converted'
        ).length;
        return {
          ...r,
          conversions: Math.max(r.conversions, totalConversions),
        };
      })
      .sort((a, b) => {
        if (b.conversions !== a.conversions) {
          return b.conversions - a.conversions;
        }
        if (b.leads !== a.leads) {
          return b.leads - a.leads;
        }
        return a.employeeName.localeCompare(b.employeeName);
      });

  const coreLeaderboard = enrichAndSort(
    reports.filter((r) => {
      const emp = employeeMap.get(r.employeeId);
      const role = emp?.role || '';
      if (isKraftshalaEmployee(emp)) return false;
      return role !== 'Manager' && role !== 'COO' && role !== 'HR' && !role.toLowerCase().includes('bot');
    })
  );

  const kraftshalaLeaderboard = enrichAndSort(
    reports.filter((r) => isKraftshalaEmployee(employeeMap.get(r.employeeId)))
  );

  return {
    reports,
    coreLeaderboard,
    kraftshalaLeaderboard,
    blindMode: settings['LeaderboardBlindMode'] === 'true'
  };
}

export default async function LeaderboardPage() {
  const session = await getServerSession(authOptions);

  if (!session || !session.user) redirect('/login');

  const role = (session.user as any).role || 'Employee';
  const loggedInEmployeeId = (session.user as any).employeeId;

  const { reports, coreLeaderboard, kraftshalaLeaderboard, blindMode } = await getLeaderboardData();
  const isKraftshalaUser = role === KRAFTSHALA_ROLE;
  const myReport =
    (isKraftshalaUser ? kraftshalaLeaderboard : coreLeaderboard).find(
      (r) => r.employeeId === loggedInEmployeeId
    ) || reports.find((r) => r.employeeId === loggedInEmployeeId);

  return (
    <DashboardLayout role={role}>
      <div className="w-full space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-700 min-w-0">
        <div className="bg-white/80 dark:bg-gray-900/70 backdrop-blur-xl p-6 md:p-10 rounded-3xl shadow-sm border border-slate-100 dark:border-gray-800">
          <h1 className="text-3xl font-bold mb-6 text-slate-800 dark:text-gray-100">
            Company Leaderboard
          </h1>
          <LeaderboardWidget
            report={myReport}
            leaderboard={coreLeaderboard}
            kraftshalaLeaderboard={kraftshalaLeaderboard}
            defaultTab={isKraftshalaUser ? 'kraftshala' : 'core'}
            blindMode={blindMode}
          />
        </div>
      </div>
    </DashboardLayout>
  );
}

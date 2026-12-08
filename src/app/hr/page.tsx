import { getServerSession } from 'next-auth';
import { redirect } from 'next/navigation';
import { authOptions } from '../api/auth/[...nextauth]/route';
import DashboardLayout from '../components/DashboardLayout';
import HrRecruitmentHub from '../components/HrRecruitmentHub';
import HiringMetricsSection from '../components/HiringMetricsSection';
import { getEmployees } from '@/lib/db/employees';
import { getLeads } from '@/lib/db/leads';
import {
  getHrCandidatesWithInterviews,
  getHrChannelSpends,
  getHrDailyReports,
} from '@/lib/db/hr';
import { getHiringRecords } from '@/lib/db/hiring';
import { toIstDateKey } from '@/lib/hiringMetrics';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

export default async function HrRecruitmentPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user) redirect('/login');

  const sessionUser = session.user as { role?: string; employeeId?: string; name?: string; email?: string };
  const role = sessionUser.role || 'Employee';
  if (role !== 'HR' && role !== 'Manager' && role !== 'COO') {
    redirect('/');
  }

  const [candidates, dailyReports, channelSpends, employees, leads] = await Promise.all([
    getHrCandidatesWithInterviews(),
    getHrDailyReports(),
    getHrChannelSpends(),
    getEmployees(),
    getLeads(),
  ]);
  const hiringRecords = await getHiringRecords(employees);
  const todayIST = toIstDateKey(new Date());

  return (
    <DashboardLayout role={role}>
      <div className="w-full space-y-6 min-w-0">
        <HrRecruitmentHub
          initialCandidates={candidates}
          initialDailyReports={dailyReports}
          initialChannelSpends={channelSpends}
          employees={employees}
          leads={leads}
          currentUserId={sessionUser.employeeId || ''}
          currentUserName={sessionUser.name || sessionUser.email || 'HR Team'}
          currentUserRole={role}
          todayIST={todayIST}
        />

        {/* Existing CRM Team Directory Hiring Analytics (Daily / Weekly / Monthly 30-aim / Yearly) */}
        <HiringMetricsSection
          hiringRecords={hiringRecords}
          isHR={role === 'HR'}
          compact
          referenceNowIso={new Date().toISOString()}
        />
      </div>
    </DashboardLayout>
  );
}

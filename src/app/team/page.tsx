import Image from 'next/image';
import DashboardLayout from '../components/DashboardLayout';
import { getServerSession } from 'next-auth';
import { authOptions } from '../api/auth/[...nextauth]/route';
import { redirect } from 'next/navigation';
import EmployeeForm from '../components/EmployeeForm';
import EditEmployeeModal from '../components/EditEmployeeModal';
import HiringMetricsSection from '../components/HiringMetricsSection';
import KraftshalaCohortManager from '../components/KraftshalaCohortManager';
import { getEmployees } from '@/lib/db/employees';
import { getLeads } from '@/lib/db/leads';
import { buildHiringRecords } from '@/lib/db/hiring';
import { toIstDateKey } from '@/lib/hiringMetrics';
import { isKraftshalaEmployee } from '@/lib/kraftshala';
import { generateSalaryReport } from '@/lib/payroll';
import { offboardEmployee, forceLogoutEmployee } from '@/services/employeeService';
import Link from 'next/link';
import SubmitButton from '../components/SubmitButton';
import ClientDate from '../components/ClientDate';
import { prisma } from '@/lib/prisma';
import { getCustomFieldDefinitions } from '@/services/customFieldService';
import { Phone, Mail } from 'lucide-react';

const INTERNAL_KRAFTSHALA_KEYS = new Set([
  'partnerOrg',
  'isPartnerStudent',
  'excludeFromHrHiring',
  'cohortName',
  'projectStartDate',
  'projectEndDate',
  'mentorContact',
  'convertedFromPartner',
  'convertedFromCohort',
  'convertedAt',
  'convertedByName',
]);

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

export default async function TeamPage() {
  const session = await getServerSession(authOptions);
  
  if (!session) redirect('/');
  const role = (session.user as any).role;

  if (role !== 'Manager' && role !== 'COO' && role !== 'Team Lead' && role !== 'HR') {
    redirect('/');
  }

  const isManager = role === 'Manager' || role === 'COO' || role === 'HR';
  const canViewAll = role === 'Manager' || role === 'COO' || role === 'HR';
  const [allEmployees, leads, pendingOffboards, employeeCustomFields, createEmployeeLogs] =
    await Promise.all([
      getEmployees(),
      getLeads(),
      prisma.offboardRequest.findMany({ where: { status: 'Pending' } }).catch(() => []),
      getCustomFieldDefinitions('EMPLOYEE'),
      isManager
        ? prisma.auditLog
            .findMany({
              where: { action: 'CREATE_EMPLOYEE' },
              orderBy: { timestamp: 'desc' },
            })
            .catch(() => [])
        : Promise.resolve([]),
    ]);

  const employees = canViewAll
    ? allEmployees
    : allEmployees.filter(e => e.managerId === (session.user as any).employeeId);

  const coreEmployees = employees.filter((e) => !isKraftshalaEmployee(e));
  const todayIST = toIstDateKey(new Date());
  const teamLeads = allEmployees.filter((e) => e.role === 'Team Lead');

  const hiringRecords = isManager ? buildHiringRecords(createEmployeeLogs, allEmployees) : [];
  const reports = generateSalaryReport(employees, leads);

  // Determine Top Performer among Core Staff
  const topPerformers = [...reports]
    .filter((r) => !r.isKraftshala)
    .sort((a, b) => b.conversions - a.conversions);

  return (
    <DashboardLayout role={role}>
      <div className="w-full space-y-6 min-w-0">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div>
            <h1 className="text-3xl font-bold text-gray-900 dark:text-gray-100 text-balance">Team Directory</h1>
            <p className="text-gray-500 dark:text-gray-400 mt-1 text-pretty">Manage employees, Kraftshala project cohorts, payroll, and offboarding.</p>
          </div>
          
          <Link 
            href="/team/org-chart" 
            className="bg-indigo-600 text-white px-4 py-2 rounded-lg font-medium hover:bg-indigo-700 transition-colors shadow-sm"
          >
            View Org Chart
          </Link>
        </div>

        {isManager && (
          <HiringMetricsSection
            hiringRecords={hiringRecords}
            isHR={role === 'HR'}
            compact
            referenceNowIso={new Date().toISOString()}
          />
        )}

        {/* Dedicated Kraftshala Partner Cohorts Manager (Excluded from HR Hiring Counts) */}
        <KraftshalaCohortManager
          employees={employees}
          teamLeads={teamLeads}
          leads={leads}
          pendingOffboardIds={pendingOffboards.map((r) => r.employeeId)}
          customFieldDefs={employeeCustomFields}
          currentUserRole={role}
          todayIST={todayIST}
        />
        
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          
          {isManager && (
            <div className="lg:col-span-1">
              <EmployeeForm teamLeads={teamLeads} currentUserRole={role} customFieldDefs={employeeCustomFields} />
            </div>
          )}

          <div className={isManager ? "lg:col-span-2" : "lg:col-span-3"}>
            <section className="bg-white dark:bg-gray-900 p-8 rounded-3xl shadow-sm border border-gray-100 dark:border-gray-800">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-6">
                <h2 className="text-xl font-bold text-gray-800 dark:text-gray-200 text-balance">
                  Active Employees (Core Staff)
                </h2>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-800 tabular-nums">
                  {coreEmployees.length} Active
                </span>
              </div>
              <div className="space-y-4">
                {coreEmployees.length === 0 && (
                  <p className="text-sm text-gray-500 dark:text-gray-400 text-center py-8">No active core employees found.</p>
                )}
                {coreEmployees.map(emp => {
                  const r = reports.find(r => r.employeeId === emp.id);
                  const offboardWithId = offboardEmployee.bind(null, emp.id);
                  const isTopPerformer = isManager && topPerformers && topPerformers[0]?.employeeId === emp.id && r && r.conversions > 0;
                  const empPhone =
                    (emp.customFields?.phone as string) ||
                    (emp.customFields?.phoneNumber as string) ||
                    (emp.customFields?.mobile as string) ||
                    (emp.customFields?.Phone as string) ||
                    '';
                  const convertedFromKraftshala =
                    String(emp.customFields?.convertedFromPartner || '').toLowerCase() === 'kraftshala';
                  const convertedCohort = String(emp.customFields?.convertedFromCohort || '').trim();
                  
                  return (
                    <div key={emp.id} className={`w-full p-4 rounded-xl border ${isTopPerformer ? 'border-green-400 dark:border-green-600 bg-green-50 dark:bg-green-900/10' : 'border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-900/50'} flex flex-col md:flex-row justify-between items-start md:items-center gap-4 transition-colors`}>
                      <div className="flex items-center gap-4">
                        <div className="relative w-12 h-12 rounded-full overflow-hidden shrink-0">
                          <Image src={emp.avatarUrl || `https://ui-avatars.com/api/?name=${encodeURIComponent(emp.name)}&background=random`} alt={emp.name} fill className="object-cover" sizes="48px" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="font-bold text-gray-900 dark:text-gray-100">{emp.name}</p>
                            <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-gray-200/70 dark:bg-gray-800 text-gray-700 dark:text-gray-300">
                              {emp.role}
                            </span>
                            {convertedFromKraftshala && (
                              <span
                                className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-teal-100 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300 border border-teal-200 dark:border-teal-800"
                                title="Converted from Kraftshala Partner Program (excluded from HR monthly hiring quota)"
                              >
                                🎓 Ex-Kraftshala{convertedCohort ? ` • ${convertedCohort}` : ''}
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-gray-500 dark:text-gray-400 mt-1">
                            <a
                              href={`mailto:${emp.email}`}
                              className="inline-flex items-center gap-1.5 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors"
                            >
                              <Mail className="w-3.5 h-3.5 shrink-0" />
                              <span>{emp.email}</span>
                            </a>
                            {empPhone ? (
                              <a
                                href={`tel:${empPhone}`}
                                className="inline-flex items-center gap-1.5 font-medium text-emerald-700 dark:text-emerald-400 hover:underline"
                              >
                                <Phone className="w-3.5 h-3.5 shrink-0" />
                                <span>{empPhone}</span>
                              </a>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-xs text-gray-400 dark:text-gray-500 italic">
                                <Phone className="w-3 h-3 shrink-0" />
                                No phone added
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-gray-400 dark:text-gray-500 mt-1">
                            Last Login: {
                              (role === 'HR' && emp.role === 'Manager') 
                                ? 'Restricted' 
                                : emp.lastLogin 
                                  ? <ClientDate date={emp.lastLogin} />
                                  : 'Never'
                            }
                          </p>
                          {emp.customFields && Object.keys(emp.customFields).length > 0 && (
                            <div className="flex flex-wrap gap-1 mt-1">
                              {Object.entries(emp.customFields).map(([k, v]) => {
                                if (v === null || v === undefined || v === '') return null;
                                // Skip phone keys already shown in the primary contact line
                                if (['phone', 'phoneNumber', 'mobile', 'Phone'].includes(k)) return null;
                                // Skip internal Kraftshala metadata keys
                                if (INTERNAL_KRAFTSHALA_KEYS.has(k)) return null;
                                // Render chatStatus object ({ text, emoji, updatedAt }) safely as a status pill
                                if (k === 'chatStatus' && typeof v === 'object') {
                                  const statusObj = v as { text?: string; emoji?: string };
                                  if (!statusObj.text && !statusObj.emoji) return null;
                                  return (
                                    <span
                                      key={k}
                                      className="text-[10px] px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-900/20 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800"
                                    >
                                      Status: {[statusObj.emoji, statusObj.text].filter(Boolean).join(' ')}
                                    </span>
                                  );
                                }
                                // Skip internal system keys or format any non-primitive value safely
                                if (k.startsWith('coo')) return null;
                                const def = employeeCustomFields.find(d => d.name === k);
                                const displayVal =
                                  typeof v === 'object'
                                    ? ('text' in (v as any) || 'emoji' in (v as any))
                                      ? [(v as any).emoji, (v as any).text].filter(Boolean).join(' ')
                                      : JSON.stringify(v)
                                    : String(v);
                                if (!displayVal) return null;
                                return (
                                  <span key={k} className="text-[10px] px-1.5 py-0.5 rounded bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-300 border border-blue-100 dark:border-blue-800">
                                    {def?.label || k}: {displayVal}
                                  </span>
                                );
                              })}
                            </div>
                          )}
                          {r && (
                            <div className="text-xs font-semibold mt-1 text-indigo-600 dark:text-indigo-400 tabular-nums">
                              {isManager 
                                ? `Base: ₹${r.baseSalary.toLocaleString()} | Net: ₹${r.totalPayout.toLocaleString()}` 
                                : `Base: *** | Net: ***`
                              }
                            </div>
                          )}
                        </div>
                      </div>

                      {isManager && (
                        <div className="flex gap-2 flex-wrap items-center">
                          <EditEmployeeModal employee={emp} teamLeads={teamLeads} customFieldDefs={employeeCustomFields} />
                          {role === 'Manager' && (
                            <Link href={`/team/impersonate/${emp.id}`} className="px-3 py-1.5 bg-blue-100 dark:bg-blue-900/30 hover:bg-blue-200 dark:hover:bg-blue-900/50 text-blue-700 dark:text-blue-400 rounded-lg text-sm font-medium transition-colors">
                              Log in
                            </Link>
                          )}
                          <form action={forceLogoutEmployee.bind(null, emp.id)}>
                            <button type="submit" className="py-1.5 px-3 rounded-lg text-sm bg-orange-100 dark:bg-orange-900/30 text-orange-700 dark:text-orange-400 hover:bg-orange-200 dark:hover:bg-orange-900/50 font-medium transition-colors">
                              Force Logout
                            </button>
                          </form>
                          
                          {pendingOffboards.some(r => r.employeeId === emp.id) ? (
                            <span className="py-1.5 px-3 rounded-lg text-sm bg-gray-100 dark:bg-gray-800 text-gray-500 font-medium">Offboard Pending</span>
                          ) : (
                            <form action={offboardWithId}>
                              <SubmitButton text={role === 'HR' ? "Request Offboard" : "Offboard"} loadingText="Processing..." variant="danger" className="py-1.5 text-sm" />
                            </form>
                          )}

                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            </section>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}

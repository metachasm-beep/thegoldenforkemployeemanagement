'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { CustomFieldDefinition, Employee, Lead } from '@/types';
import { toIstDateKey } from '@/lib/hiringMetrics';
import {
  addDaysToIstDateKey,
  buildKraftshalaCohortScorecard,
  computeKraftshalaSprintProgress,
  getKraftshalaMeta,
  isKraftshalaEmployee,
  KRAFTSHALA_CONSTANTS,
  parseKraftshalaBulkInput,
} from '@/lib/kraftshala';
import {
  bulkAddKraftshalaCohort,
  convertKraftshalaStudentToHire,
  forceLogoutEmployee,
  offboardEmployee,
  offboardKraftshalaCohort,
} from '@/services/employeeService';
import EditEmployeeModal from './EditEmployeeModal';
import {
  GraduationCap,
  Users,
  Upload,
  Download,
  UserCheck,
  UserMinus,
  Calendar,
  Clock,
  AlertTriangle,
  X,
  CheckCircle2,
  Phone,
  Mail,
  LogOut,
  ShieldCheck,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';

type Props = {
  employees: Employee[];
  teamLeads: Employee[];
  leads: Lead[];
  pendingOffboardIds: string[];
  customFieldDefs?: CustomFieldDefinition[];
  currentUserRole: string;
  todayIST: string;
};

const EMPTY_CUSTOM_FIELDS: CustomFieldDefinition[] = [];

function escapeCsvCell(val: string | number | null | undefined): string {
  const s = val === null || val === undefined ? '' : String(val);
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export default function KraftshalaCohortManager({
  employees,
  teamLeads,
  leads,
  pendingOffboardIds,
  customFieldDefs = EMPTY_CUSTOM_FIELDS,
  currentUserRole,
  todayIST,
}: Props) {
  const router = useRouter();
  const canManage =
    currentUserRole === 'Manager' || currentUserRole === 'COO' || currentUserRole === 'HR';
  const isHR = currentUserRole === 'HR';
  const isManager = currentUserRole === 'Manager';

  const pendingOffboardSet = useMemo(() => new Set(pendingOffboardIds), [pendingOffboardIds]);

  const students = useMemo(
    () => employees.filter((emp) => isKraftshalaEmployee(emp)),
    [employees]
  );

  // Group students by cohortName
  const cohorts = useMemo(() => {
    const map = new Map<
      string,
      {
        cohortName: string;
        projectStartDate: string;
        projectEndDate: string;
        mentorContact: string;
        students: Employee[];
      }
    >();

    for (const student of students) {
      const meta = getKraftshalaMeta(student);
      const existing = map.get(meta.cohortName);
      if (!existing) {
        map.set(meta.cohortName, {
          cohortName: meta.cohortName,
          projectStartDate: meta.projectStartDate,
          projectEndDate: meta.projectEndDate,
          mentorContact: meta.mentorContact,
          students: [student],
        });
      } else {
        existing.students.push(student);
        if (meta.projectStartDate < existing.projectStartDate) {
          existing.projectStartDate = meta.projectStartDate;
        }
        if (meta.projectEndDate > existing.projectEndDate) {
          existing.projectEndDate = meta.projectEndDate;
        }
        if (!existing.mentorContact && meta.mentorContact) {
          existing.mentorContact = meta.mentorContact;
        }
      }
    }

    return Array.from(map.values()).sort((a, b) =>
      b.projectStartDate.localeCompare(a.projectStartDate)
    );
  }, [students]);

  const [collapsedCohorts, setCollapsedCohorts] = useState<Record<string, boolean>>({});

  // Bulk Add Modal State
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkCohortName, setBulkCohortName] = useState('');
  const [bulkStartDate, setBulkStartDate] = useState(todayIST || toIstDateKey(new Date()));
  const [bulkEndDate, setBulkEndDate] = useState(
    addDaysToIstDateKey(todayIST || toIstDateKey(new Date()), KRAFTSHALA_CONSTANTS.DEFAULT_DURATION_DAYS)
  );
  const [bulkIncentivePct, setBulkIncentivePct] = useState(
    String(KRAFTSHALA_CONSTANTS.INCENTIVE_PERCENT)
  );
  const [bulkManagerId, setBulkManagerId] = useState('');
  const [bulkMentorContact, setBulkMentorContact] = useState('');
  const [bulkRawText, setBulkRawText] = useState('');
  const [bulkSubmitting, setBulkSubmitting] = useState(false);

  const parsedBulk = useMemo(() => parseKraftshalaBulkInput(bulkRawText), [bulkRawText]);

  // Convert-to-Hire Modal State
  const [convertTarget, setConvertTarget] = useState<Employee | null>(null);
  const [convertRole, setConvertRole] = useState<
    'Part-Time Sales Executive' | 'Sales Executive' | 'Closer'
  >('Part-Time Sales Executive');
  const [convertManagerId, setConvertManagerId] = useState('');
  const [converting, setConverting] = useState(false);

  // Offboard Cohort Confirmation State
  const [confirmOffboardCohort, setConfirmOffboardCohort] = useState<string | null>(null);
  const [offboardingCohort, setOffboardingCohort] = useState(false);
  const [busyStudentId, setBusyStudentId] = useState<string | null>(null);

  const handleBulkStartChange = (nextStart: string) => {
    setBulkStartDate(nextStart);
    if (nextStart) {
      setBulkEndDate(addDaysToIstDateKey(nextStart, KRAFTSHALA_CONSTANTS.DEFAULT_DURATION_DAYS));
    }
  };

  async function handleBulkSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!bulkCohortName.trim()) {
      toast.error('Please enter a Kraftshala Cohort / Batch name.');
      return;
    }
    if (parsedBulk.valid.length === 0) {
      toast.error('Please paste at least one valid student row with an email address.');
      return;
    }
    setBulkSubmitting(true);
    try {
      const res = await bulkAddKraftshalaCohort({
        cohortName: bulkCohortName.trim(),
        projectStartDate: bulkStartDate,
        projectEndDate: bulkEndDate,
        managerId: bulkManagerId || null,
        mentorContact: bulkMentorContact.trim() || undefined,
        commissionRate: Number(bulkIncentivePct) || KRAFTSHALA_CONSTANTS.INCENTIVE_PERCENT,
        students: parsedBulk.valid,
      });
      if (res?.success) {
        const skippedMsg =
          res.skippedEmails && res.skippedEmails.length > 0
            ? ` (${res.skippedEmails.length} already in CRM skipped)`
            : '';
        toast.success(
          `Added ${res.createdCount} Kraftshala student${res.createdCount === 1 ? '' : 's'} to ${bulkCohortName.trim()}${skippedMsg}`
        );
        setBulkOpen(false);
        setBulkCohortName('');
        setBulkRawText('');
        setBulkMentorContact('');
        setBulkManagerId('');
        router.refresh();
      } else {
        toast.error(res?.error || 'Failed to add Kraftshala cohort');
      }
    } catch {
      toast.error('Unexpected error while adding Kraftshala cohort');
    } finally {
      setBulkSubmitting(false);
    }
  }

  async function handleConvertSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!convertTarget) return;
    setConverting(true);
    try {
      const res = await convertKraftshalaStudentToHire({
        employeeId: convertTarget.id,
        targetRole: convertRole,
        managerId: convertManagerId || null,
      });
      if (res?.success) {
        toast.success(
          `${convertTarget.name} converted to ${convertRole} (excluded from HR monthly hiring quota).`
        );
        setConvertTarget(null);
        router.refresh();
      } else {
        toast.error(res?.error || 'Failed to convert student');
      }
    } catch {
      toast.error('Unexpected error converting student');
    } finally {
      setConverting(false);
    }
  }

  async function handleOffboardCohort(cohortName: string) {
    setOffboardingCohort(true);
    try {
      const res = await offboardKraftshalaCohort(cohortName);
      if (res?.success) {
        if (res.mode === 'requested') {
          toast.success(
            `Submitted offboard requests for ${res.count} student(s) in ${cohortName} for Manager approval.`
          );
        } else {
          toast.success(
            `Offboarded ${res.count} student(s) from ${cohortName}. All leads & cohort attribution preserved.`
          );
        }
        setConfirmOffboardCohort(null);
        router.refresh();
      } else {
        toast.error(res?.error || 'Failed to offboard cohort');
      }
    } catch {
      toast.error('Unexpected error while offboarding cohort');
    } finally {
      setOffboardingCohort(false);
    }
  }

  async function handleSingleForceLogout(student: Employee) {
    setBusyStudentId(student.id);
    try {
      await forceLogoutEmployee(student.id);
      toast.success(`Forced logout triggered for ${student.name}`);
      router.refresh();
    } catch {
      toast.error('Failed to force logout');
    } finally {
      setBusyStudentId(null);
    }
  }

  async function handleSingleOffboard(student: Employee) {
    setBusyStudentId(student.id);
    try {
      await offboardEmployee(student.id);
      toast.success(
        isHR
          ? `Offboard request submitted for ${student.name}`
          : `${student.name} offboarded (lead attribution preserved)`
      );
      router.refresh();
    } catch {
      toast.error('Failed to process offboard');
    } finally {
      setBusyStudentId(null);
    }
  }

  function handleExportScorecard(cohortName: string, cohortStudents: Employee[]) {
    const rows = buildKraftshalaCohortScorecard(cohortStudents, leads);
    const headers = [
      'Student Name',
      'Email',
      'Phone',
      'Cohort',
      'Project Start',
      'Project End',
      'Leads Logged',
      'Leads With Phone',
      'Contact Completeness (%)',
      'Verified Demos',
      'Proposals Sent',
      'Direct Conversions',
      'Closer-Assisted Conversions',
      'Total Sourced Conversions',
      'Direct Closed Net Revenue (INR)',
      'Incentive Rate (%)',
      '10% Incentive Earned (INR)',
      'Active Pipeline Value (INR)',
      'Last Login',
    ];

    const csvLines = [
      headers.map(escapeCsvCell).join(','),
      ...rows.map((r) =>
        [
          r.name,
          r.email,
          r.phone,
          r.cohortName,
          r.projectStartDate,
          r.projectEndDate,
          r.leadsLogged,
          r.withPhoneCount,
          r.contactCompletenessPct,
          r.verifiedDemos,
          r.proposalsSent,
          r.directConversions,
          r.closerAssistedConversions,
          r.totalSourcedConversions,
          r.directClosedRevenue,
          r.incentivePercent,
          r.incentiveEarned,
          r.pipelineValue,
          r.lastLogin || 'Never',
        ]
          .map(escapeCsvCell)
          .join(',')
      ),
    ];

    const blob = new Blob(['\uFEFF' + csvLines.join('\r\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const safeSlug = cohortName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    a.download = `kraftshala-scorecard-${safeSlug || 'cohort'}-${todayIST}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast.success(`Exported mentor scorecard CSV for ${cohortName}`);
  }

  return (
    <section className="bg-white dark:bg-gray-900 p-6 md:p-8 rounded-3xl shadow-sm border border-teal-200/70 dark:border-teal-900/60 space-y-6">
      {/* Header Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-teal-100 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300">
              <GraduationCap size={20} />
            </span>
            <h2 className="text-xl font-bold text-gray-900 dark:text-gray-100">
              Kraftshala Partner Cohorts
            </h2>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-teal-100 dark:bg-teal-950/60 text-teal-800 dark:text-teal-200 border border-teal-200 dark:border-teal-800 tabular-nums">
              {students.length} Active {students.length === 1 ? 'Student' : 'Students'} •{' '}
              {cohorts.length} {cohorts.length === 1 ? 'Cohort' : 'Cohorts'}
            </span>
          </div>
          <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400">
            ~4-week live sales projects • <strong>10% closed sales incentive</strong> (₹0 base) •{' '}
            <span className="text-teal-700 dark:text-teal-300 font-semibold">
              Excluded from HR&apos;s 30/mo hiring counts
            </span>{' '}
            • CRM access stays open until manually offboarded.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/leaderboard"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800 hover:bg-teal-100 dark:hover:bg-teal-900/50 transition-colors"
          >
            <GraduationCap size={14} />
            Kraftshala Leaderboard
          </Link>
          {canManage && (
            <button
              type="button"
              onClick={() => setBulkOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-teal-600 hover:bg-teal-700 text-white shadow-sm transition-colors"
            >
              <Upload size={14} />
              Bulk Add Kraftshala Cohort
            </button>
          )}
        </div>
      </div>

      {/* Empty State */}
      {cohorts.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-teal-300/80 dark:border-teal-800 bg-teal-50/40 dark:bg-teal-950/20 p-6 text-center space-y-2">
          <p className="text-sm font-semibold text-gray-800 dark:text-gray-200">
            No active Kraftshala project cohorts yet
          </p>
          <p className="text-xs text-gray-500 dark:text-gray-400 max-w-xl mx-auto">
            Add an individual student using the onboarding form (Role:{' '}
            <strong>Kraftshala Student</strong>) or paste an entire batch roster using{' '}
            <strong>Bulk Add Kraftshala Cohort</strong>. Students never affect HR hiring quotas.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {cohorts.map((cohort) => {
            const sprint = computeKraftshalaSprintProgress(
              cohort.projectStartDate,
              cohort.projectEndDate,
              todayIST
            );
            const scorecard = buildKraftshalaCohortScorecard(cohort.students, leads);
            const totalLeads = scorecard.reduce((sum, r) => sum + r.leadsLogged, 0);
            const totalDemos = scorecard.reduce((sum, r) => sum + r.verifiedDemos, 0);
            const totalDirectClosed = scorecard.reduce((sum, r) => sum + r.directConversions, 0);
            const totalCloserAssisted = scorecard.reduce(
              (sum, r) => sum + r.closerAssistedConversions,
              0
            );
            const totalIncentive = scorecard.reduce((sum, r) => sum + r.incentiveEarned, 0);
            const isCollapsed = Boolean(collapsedCohorts[cohort.cohortName]);

            return (
              <div
                key={cohort.cohortName}
                className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-gray-50/70 dark:bg-gray-900/60 overflow-hidden"
              >
                {/* Cohort Card Header */}
                <div className="p-4 md:p-5 bg-white dark:bg-gray-900 border-b border-gray-100 dark:border-gray-800 space-y-4">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-bold text-gray-900 dark:text-white">
                          🎓 {cohort.cohortName}
                        </h3>
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                            sprint.isTermElapsed
                              ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800'
                              : 'bg-teal-100 dark:bg-teal-950/60 text-teal-800 dark:text-teal-200 border border-teal-200 dark:border-teal-800'
                          }`}
                        >
                          {sprint.isTermElapsed ? (
                            <AlertTriangle size={11} />
                          ) : (
                            <Clock size={11} />
                          )}
                          {sprint.statusLabel}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-500 dark:text-gray-400">
                        <span className="inline-flex items-center gap-1">
                          <Calendar size={12} />
                          {cohort.projectStartDate} → {cohort.projectEndDate} ({sprint.totalWeeks}{' '}
                          wks)
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Users size={12} />
                          {cohort.students.length}{' '}
                          {cohort.students.length === 1 ? 'Student' : 'Students'}
                        </span>
                        {cohort.mentorContact && (
                          <span className="inline-flex items-center gap-1 text-teal-700 dark:text-teal-300 font-medium">
                            Mentor: {cohort.mentorContact}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleExportScorecard(cohort.cohortName, cohort.students)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 transition-colors"
                      >
                        <Download size={13} />
                        Export Mentor Scorecard CSV
                      </button>
                      {canManage && (
                        <button
                          type="button"
                          onClick={() => setConfirmOffboardCohort(cohort.cohortName)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 hover:bg-rose-100 dark:hover:bg-rose-900/50 transition-colors"
                        >
                          <UserMinus size={13} />
                          {isHR ? 'Request Cohort Offboard' : 'Offboard Cohort'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setCollapsedCohorts((prev) => ({
                            ...prev,
                            [cohort.cohortName]: !prev[cohort.cohortName],
                          }))
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors"
                      >
                        {isCollapsed ? (
                          <>
                            Show Roster <ChevronDown size={13} />
                          </>
                        ) : (
                          <>
                            Hide <ChevronUp size={13} />
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Sprint Progress Bar + Cohort Aggregate KPIs */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
                    <div className="lg:col-span-5 space-y-1">
                      <div className="flex justify-between text-[11px] font-semibold text-gray-500 dark:text-gray-400">
                        <span>4-Week Sprint Progress</span>
                        <span className="tabular-nums">{sprint.progressPct}%</span>
                      </div>
                      <div className="h-2 rounded-full bg-gray-200 dark:bg-gray-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${
                            sprint.isTermElapsed ? 'bg-amber-500' : 'bg-teal-500'
                          }`}
                          style={{ width: `${sprint.progressPct}%` }}
                        />
                      </div>
                    </div>
                    <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                      <div className="px-3 py-2 rounded-xl bg-gray-50 dark:bg-gray-800/70 border border-gray-100 dark:border-gray-700">
                        <div className="text-[10px] font-semibold uppercase text-gray-400">
                          Leads Logged
                        </div>
                        <div className="text-base font-extrabold text-gray-900 dark:text-white tabular-nums">
                          {totalLeads}
                        </div>
                      </div>
                      <div className="px-3 py-2 rounded-xl bg-gray-50 dark:bg-gray-800/70 border border-gray-100 dark:border-gray-700">
                        <div className="text-[10px] font-semibold uppercase text-gray-400">
                          Verified Demos
                        </div>
                        <div className="text-base font-extrabold text-indigo-600 dark:text-indigo-400 tabular-nums">
                          {totalDemos}
                        </div>
                      </div>
                      <div className="px-3 py-2 rounded-xl bg-gray-50 dark:bg-gray-800/70 border border-gray-100 dark:border-gray-700">
                        <div className="text-[10px] font-semibold uppercase text-gray-400">
                          Closed Sales
                        </div>
                        <div
                          className="text-base font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums"
                          title={`${totalDirectClosed} direct + ${totalCloserAssisted} closed via Closer`}
                        >
                          {totalDirectClosed}
                          {totalCloserAssisted > 0 && (
                            <span className="text-[11px] font-semibold text-gray-400 ml-1">
                              (+{totalCloserAssisted})
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="px-3 py-2 rounded-xl bg-teal-50/70 dark:bg-teal-950/30 border border-teal-100 dark:border-teal-900/50">
                        <div className="text-[10px] font-semibold uppercase text-teal-700 dark:text-teal-300">
                          10% Incentive
                        </div>
                        <div className="text-base font-extrabold text-teal-700 dark:text-teal-300 tabular-nums">
                          ₹{totalIncentive.toLocaleString('en-IN')}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Student Roster Table */}
                {!isCollapsed && (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-gray-100/80 dark:bg-gray-800/80 text-gray-500 dark:text-gray-400 uppercase text-[10px] font-bold">
                        <tr>
                          <th className="py-2.5 px-4">Student</th>
                          <th className="py-2.5 px-3 text-right">Leads</th>
                          <th className="py-2.5 px-3 text-right">Demos</th>
                          <th className="py-2.5 px-3 text-right">Closed</th>
                          <th className="py-2.5 px-3 text-right">10% Earned</th>
                          <th className="py-2.5 px-4 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-200/70 dark:divide-gray-800">
                        {scorecard.map((row) => {
                          const emp = cohort.students.find((s) => s.id === row.employeeId);
                          if (!emp) return null;
                          const isPendingOffboard = pendingOffboardSet.has(emp.id);
                          const isBusy = busyStudentId === emp.id;

                          return (
                            <tr
                              key={emp.id}
                              className="hover:bg-white/80 dark:hover:bg-gray-800/40 transition-colors"
                            >
                              <td className="py-3 px-4">
                                <div className="font-bold text-gray-900 dark:text-gray-100 text-sm">
                                  {emp.name}
                                </div>
                                <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-gray-500 dark:text-gray-400 mt-0.5">
                                  <a
                                    href={`mailto:${emp.email}`}
                                    className="inline-flex items-center gap-1 hover:text-indigo-600 dark:hover:text-indigo-400"
                                  >
                                    <Mail size={11} />
                                    {emp.email}
                                  </a>
                                  {row.phone && (
                                    <a
                                      href={`tel:${row.phone}`}
                                      className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400"
                                    >
                                      <Phone size={11} />
                                      {row.phone}
                                    </a>
                                  )}
                                </div>
                              </td>
                              <td className="py-3 px-3 text-right font-bold text-gray-800 dark:text-gray-200 tabular-nums">
                                {row.leadsLogged}
                                <div className="text-[10px] font-normal text-gray-400">
                                  {row.contactCompletenessPct}% phone
                                </div>
                              </td>
                              <td className="py-3 px-3 text-right font-bold text-indigo-600 dark:text-indigo-400 tabular-nums">
                                {row.verifiedDemos}
                              </td>
                              <td className="py-3 px-3 text-right font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                                {row.directConversions}
                                {row.closerAssistedConversions > 0 && (
                                  <span
                                    className="block text-[10px] font-normal text-gray-400"
                                    title="Deals sourced by student and closed by a Closer"
                                  >
                                    +{row.closerAssistedConversions} via Closer
                                  </span>
                                )}
                              </td>
                              <td className="py-3 px-3 text-right font-extrabold text-teal-700 dark:text-teal-300 tabular-nums">
                                ₹{row.incentiveEarned.toLocaleString('en-IN')}
                                <div className="text-[10px] font-normal text-gray-400">
                                  {row.incentivePercent}% of ₹
                                  {row.directClosedRevenue.toLocaleString('en-IN')}
                                </div>
                              </td>
                              <td className="py-3 px-4">
                                <div className="flex items-center justify-end gap-1.5 flex-wrap">
                                  {canManage && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setConvertTarget(emp);
                                          setConvertRole('Part-Time Sales Executive');
                                          setConvertManagerId(emp.managerId || '');
                                        }}
                                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-emerald-100 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-200 dark:hover:bg-emerald-900/60 transition-colors"
                                        title="Convert top student to an official role (excluded from HR monthly target)"
                                      >
                                        <UserCheck size={12} />
                                        Convert
                                      </button>
                                      <EditEmployeeModal
                                        employee={emp}
                                        teamLeads={teamLeads}
                                        customFieldDefs={customFieldDefs}
                                      />
                                      {isManager && (
                                        <Link
                                          href={`/team/impersonate/${emp.id}`}
                                          className="px-2.5 py-1.5 bg-blue-100 dark:bg-blue-900/30 hover:bg-blue-200 dark:hover:bg-blue-900/50 text-blue-700 dark:text-blue-400 rounded-lg text-xs font-medium transition-colors"
                                        >
                                          Log in
                                        </Link>
                                      )}
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() => handleSingleForceLogout(emp)}
                                        className="p-1.5 rounded-lg bg-orange-100 dark:bg-orange-900/30 text-orange-700 dark:text-orange-400 hover:bg-orange-200 dark:hover:bg-orange-900/50 transition-colors disabled:opacity-50"
                                        title="Force Logout"
                                      >
                                        <LogOut size={13} />
                                      </button>
                                      {isPendingOffboard ? (
                                        <span className="px-2.5 py-1.5 rounded-lg text-xs bg-gray-100 dark:bg-gray-800 text-gray-500 font-medium">
                                          Pending
                                        </span>
                                      ) : (
                                        <button
                                          type="button"
                                          disabled={isBusy}
                                          onClick={() => handleSingleOffboard(emp)}
                                          className="px-2.5 py-1.5 rounded-lg text-xs font-bold bg-rose-100 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 hover:bg-rose-200 dark:hover:bg-rose-900/60 transition-colors disabled:opacity-50"
                                        >
                                          {isHR ? 'Req. Offboard' : 'Offboard'}
                                        </button>
                                      )}
                                    </>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Bulk Add Kraftshala Cohort Modal */}
      {bulkOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-sm">
          <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-2xl border border-gray-200 dark:border-gray-800 w-full max-w-2xl max-h-[92vh] overflow-y-auto p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-gray-900 dark:text-white flex items-center gap-2">
                  <GraduationCap className="text-teal-600" size={20} />
                  Bulk Add Kraftshala Cohort (~4 Weeks)
                </h3>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                  Onboard an entire Kraftshala student batch in one step. Students are automatically
                  excluded from HR hiring counts and get ₹0 base + 10% sales incentive.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBulkOpen(false)}
                className="p-1.5 rounded-lg text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleBulkSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">
                    Cohort / Batch Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={bulkCohortName}
                    onChange={(e) => setBulkCohortName(e.target.value)}
                    placeholder="e.g. Kraftshala Batch Dec 2026"
                    className="w-full rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-teal-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">
                    Project Start Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={bulkStartDate}
                    onChange={(e) => handleBulkStartChange(e.target.value)}
                    className="w-full rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-teal-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">
                    Target End Date (Default +4 Weeks) *
                  </label>
                  <input
                    type="date"
                    required
                    value={bulkEndDate}
                    onChange={(e) => setBulkEndDate(e.target.value)}
                    className="w-full rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-teal-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">
                    Closed Sales Incentive (%)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={bulkIncentivePct}
                    onChange={(e) => setBulkIncentivePct(e.target.value)}
                    className="w-full rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-teal-500 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">
                    Assign to Team Lead (Optional)
                  </label>
                  <select
                    value={bulkManagerId}
                    onChange={(e) => setBulkManagerId(e.target.value)}
                    className="w-full rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-teal-500"
                  >
                    <option value="">-- Direct to Manager / COO --</option>
                    {teamLeads.map((tl) => (
                      <option key={tl.id} value={tl.id}>
                        {tl.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">
                    Kraftshala Mentor / Coordinator Contact (Optional)
                  </label>
                  <input
                    type="text"
                    value={bulkMentorContact}
                    onChange={(e) => setBulkMentorContact(e.target.value)}
                    placeholder="e.g. mentor@kraftshala.com / +91 98765 00000"
                    className="w-full rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-teal-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">
                  Paste Student Roster (CSV or Excel/Sheets rows: Name, Email, Phone) *
                </label>
                <textarea
                  rows={6}
                  value={bulkRawText}
                  onChange={(e) => setBulkRawText(e.target.value)}
                  placeholder={
                    'Aarav Sharma, aarav.sharma@gmail.com, 9876543210\nDiya Patel, diya.patel@gmail.com, +91 98111 22334\nRohan Verma, rohan.verma@gmail.com'
                  }
                  className="w-full rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 px-3 py-2 text-xs font-mono outline-none focus:ring-2 focus:ring-teal-500"
                />
                <div className="mt-2 flex flex-wrap items-center gap-3 text-xs">
                  <span className="inline-flex items-center gap-1 font-bold text-teal-700 dark:text-teal-300">
                    <CheckCircle2 size={13} />
                    {parsedBulk.valid.length} valid student
                    {parsedBulk.valid.length === 1 ? '' : 's'} ready
                  </span>
                  {parsedBulk.invalid.length > 0 && (
                    <span className="inline-flex items-center gap-1 font-bold text-amber-600 dark:text-amber-400">
                      <AlertTriangle size={13} />
                      {parsedBulk.invalid.length} skipped line
                      {parsedBulk.invalid.length === 1 ? '' : 's'}
                    </span>
                  )}
                </div>

                {parsedBulk.invalid.length > 0 && (
                  <div className="mt-2 p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-[11px] text-amber-800 dark:text-amber-200 space-y-0.5 max-h-24 overflow-y-auto">
                    {parsedBulk.invalid.map((inv) => (
                      <div key={`${inv.lineNumber}-${inv.raw}`}>
                        Line {inv.lineNumber}: {inv.reason} — <code>{inv.raw}</code>
                      </div>
                    ))}
                  </div>
                )}

                {parsedBulk.valid.length > 0 && (
                  <div className="mt-2 max-h-36 overflow-y-auto rounded-lg border border-gray-200 dark:border-gray-700">
                    <table className="w-full text-[11px] text-left">
                      <thead className="bg-gray-50 dark:bg-gray-800 text-gray-500 uppercase text-[10px]">
                        <tr>
                          <th className="py-1.5 px-2.5">Name</th>
                          <th className="py-1.5 px-2.5">Email</th>
                          <th className="py-1.5 px-2.5">Phone</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                        {parsedBulk.valid.map((s) => (
                          <tr key={s.email}>
                            <td className="py-1.5 px-2.5 font-semibold text-gray-900 dark:text-gray-100">
                              {s.name}
                            </td>
                            <td className="py-1.5 px-2.5 text-gray-600 dark:text-gray-300">
                              {s.email}
                            </td>
                            <td className="py-1.5 px-2.5 text-gray-500 dark:text-gray-400">
                              {s.phone || '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="p-3 rounded-xl bg-teal-50 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-800 text-xs text-teal-800 dark:text-teal-200 flex items-start gap-2">
                <ShieldCheck size={16} className="shrink-0 mt-0.5" />
                <span>
                  All students added here receive <strong>Kraftshala Student</strong> role (₹0 base
                  + {bulkIncentivePct || 10}% closed sales incentive), are{' '}
                  <strong>never counted as HR hires</strong>, and retain CRM login until manually
                  offboarded.
                </span>
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setBulkOpen(false)}
                  className="px-4 py-2 rounded-lg text-sm font-medium bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={bulkSubmitting || parsedBulk.valid.length === 0}
                  className="px-5 py-2 rounded-lg text-sm font-bold bg-teal-600 hover:bg-teal-700 text-white disabled:opacity-50 transition-colors"
                >
                  {bulkSubmitting
                    ? 'Onboarding Cohort...'
                    : `Add ${parsedBulk.valid.length} Student${parsedBulk.valid.length === 1 ? '' : 's'}`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Convert Kraftshala Student to Official Hire Modal */}
      {convertTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-sm">
          <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-2xl border border-gray-200 dark:border-gray-800 w-full max-w-md p-6 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-lg font-bold text-gray-900 dark:text-white flex items-center gap-2">
                  <UserCheck className="text-emerald-600" size={20} />
                  Convert Student to Official Role
                </h3>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                  Promote <strong>{convertTarget.name}</strong> ({convertTarget.email}) from
                  Kraftshala Student to an active staff role.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setConvertTarget(null)}
                className="p-1 rounded-lg text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleConvertSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">
                  Target Official Role
                </label>
                <select
                  value={convertRole}
                  onChange={(e) =>
                    setConvertRole(
                      e.target.value as 'Part-Time Sales Executive' | 'Sales Executive' | 'Closer'
                    )
                  }
                  className="w-full rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-emerald-500"
                >
                  <option value="Part-Time Sales Executive">
                    Part-Time Sales Executive (₹6k prob → ₹18k base)
                  </option>
                  <option value="Sales Executive">
                    Sales Executive Full-Time (₹15k prob → ₹45k base)
                  </option>
                  <option value="Closer">
                    Closer (2-Mo ₹30k prob → ₹60k base + 10% incentive)
                  </option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">
                  Assign to Team Lead (Optional)
                </label>
                <select
                  value={convertManagerId}
                  onChange={(e) => setConvertManagerId(e.target.value)}
                  className="w-full rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-emerald-500"
                >
                  <option value="">-- Direct to Manager / COO --</option>
                  {teamLeads.map((tl) => (
                    <option key={tl.id} value={tl.id}>
                      {tl.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200">
                <strong>HR Hiring Quota Rule:</strong> Converting a Kraftshala student to{' '}
                <strong>{convertRole}</strong> keeps their account intact with all historical leads,
                applies the new role&apos;s compensation preset from today, and{' '}
                <strong>does NOT count</strong> toward HR&apos;s 30/mo hiring target.
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setConvertTarget(null)}
                  className="px-4 py-2 rounded-lg text-sm font-medium bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={converting}
                  className="px-4 py-2 rounded-lg text-sm font-bold bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-50"
                >
                  {converting ? 'Converting...' : 'Confirm Conversion'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Offboard Cohort Confirmation Modal */}
      {confirmOffboardCohort && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-sm">
          <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-2xl border border-gray-200 dark:border-gray-800 w-full max-w-md p-6 space-y-4">
            <h3 className="text-lg font-bold text-gray-900 dark:text-white flex items-center gap-2">
              <AlertTriangle className="text-rose-600" size={20} />
              {isHR ? 'Request Offboard for Cohort?' : 'Offboard Entire Cohort?'}
            </h3>
            <p className="text-sm text-gray-600 dark:text-gray-300">
              {isHR ? (
                <>
                  This will submit Manager-approval offboard requests for all active students in{' '}
                  <strong>{confirmOffboardCohort}</strong>.
                </>
              ) : (
                <>
                  This will revoke CRM access for all remaining active students in{' '}
                  <strong>{confirmOffboardCohort}</strong>. Every lead they logged will remain in
                  the CRM with their full student name and Kraftshala cohort attribution preserved.
                </>
              )}
            </p>
            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setConfirmOffboardCohort(null)}
                className="px-4 py-2 rounded-lg text-sm font-medium bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={offboardingCohort}
                onClick={() => handleOffboardCohort(confirmOffboardCohort)}
                className="px-4 py-2 rounded-lg text-sm font-bold bg-rose-600 hover:bg-rose-700 text-white disabled:opacity-50"
              >
                {offboardingCohort
                  ? 'Processing...'
                  : isHR
                  ? 'Submit Offboard Requests'
                  : 'Offboard Cohort'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

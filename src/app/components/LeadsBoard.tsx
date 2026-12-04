'use client';

import {
  Lead,
  Employee,
  CustomFieldDefinition,
  CloserLeadAssignmentRecord,
} from '@/types';
import { useState, useMemo, useEffect } from 'react';
import Link from 'next/link';
import {
  Search,
  LayoutList,
  Calendar as CalendarIcon,
  Table as TableIcon,
  User,
  Download,
  Send,
  ArrowRight,
} from 'lucide-react';
import {
  CLOSER_CONSTANTS,
  computeCloserDailyQuotaSummary,
} from '@/lib/closerEngine';
import { toIstDateKey } from '@/lib/hiringMetrics';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import LeadsKanban from './LeadsKanban';
import LeadsCalendar from './LeadsCalendar';
import LeadsTable from './LeadsTable';

type Props = {
  initialLeads: Lead[];
  employees: Employee[];
  isManager?: boolean;
  currentUserRole?: string;
  initialTodayCloserAssignments?: CloserLeadAssignmentRecord[];
  customFieldDefs?: CustomFieldDefinition[];
};

export default function LeadsBoard({
  initialLeads,
  employees,
  isManager = false,
  currentUserRole,
  initialTodayCloserAssignments = [],
  customFieldDefs = [],
}: Props) {
  const [mounted, setMounted] = useState(false);
  const [leads, setLeads] = useState<Lead[]>(initialLeads);
  const [todayCloserAssignments, setTodayCloserAssignments] = useState<
    CloserLeadAssignmentRecord[]
  >(initialTodayCloserAssignments);
  const [viewMode, setViewMode] = useState<'kanban' | 'calendar' | 'table'>('kanban');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedEmployee, setSelectedEmployee] = useState('all');

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    setLeads(initialLeads);
  }, [initialLeads]);

  useEffect(() => {
    setTodayCloserAssignments(initialTodayCloserAssignments);
  }, [initialTodayCloserAssignments]);

  const canDispatchToCloser =
    currentUserRole === 'COO' || currentUserRole === 'Manager';
  const todayIST = useMemo(() => toIstDateKey(new Date()), []);
  const closerQuotaSummary = useMemo(
    () =>
      canDispatchToCloser
        ? computeCloserDailyQuotaSummary(employees, todayCloserAssignments, todayIST)
        : null,
    [canDispatchToCloser, employees, todayCloserAssignments, todayIST]
  );

  const handleLeadUpdated = (updatedLead: Lead) => {
    setLeads((prev) =>
      prev.map((l) => (l.leadId === updatedLead.leadId ? { ...l, ...updatedLead } : l))
    );
  };

  const handleLeadDeleted = (leadId: string) => {
    setLeads((prev) => prev.filter((l) => l.leadId !== leadId));
  };

  const memberFilterOptions = useMemo(() => {
    const map = new Map<string, string>();
    employees
      .filter((e) => e.role !== 'System Bot')
      .forEach((emp) => {
        map.set(emp.id, emp.name);
      });
    leads.forEach((lead) => {
      if (lead.employeeId && !map.has(lead.employeeId)) {
        const formerName = (lead.customFields as any)?.createdByName;
        if (formerName) {
          map.set(lead.employeeId, `${formerName}`);
        }
      }
    });
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [employees, leads]);

  const filteredLeads = useMemo(() => {
    return leads.filter((l) => {
      const assigneeName =
        employees.find((e) => e.id === l.employeeId)?.name ||
        (l.customFields as any)?.createdByName ||
        '';
      const matchesSearch =
        l.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        l.notes?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        l.phone?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        l.email?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        assigneeName.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesEmployee = selectedEmployee === 'all' || l.employeeId === selectedEmployee;
      return matchesSearch && matchesEmployee;
    });
  }, [leads, employees, searchQuery, selectedEmployee]);

  const downloadCSV = () => {
    const headers = [
      'Lead Name',
      'Stage',
      'Logged At',
      'Follow-up Date',
      'Next Action',
      'Objections',
      'Assignee',
      'Net Annual Plan (INR)',
      'Email',
      'Phone',
      'LinkedIn',
      'Notes',
      ...customFieldDefs.map((def) => def.label),
    ];

    const escapeCell = (val: any) => {
      if (val === null || val === undefined) return '""';
      const str = String(val).replace(/"/g, '""');
      return `"${str}"`;
    };

    const rows = filteredLeads.map((lead) => {
      const assigneeName =
        employees.find((e) => e.id === lead.employeeId)?.name ||
        (lead.customFields as any)?.createdByName ||
        'Unassigned';
      const netAnnual = (lead.customFields as any)?.netAnnualRevenue ?? '';
      const loggedAt = new Date(lead.createdAt).toLocaleString('en-IN', {
        dateStyle: 'medium',
        timeStyle: 'short',
      });

      const customFieldValues = customFieldDefs.map((def) =>
        escapeCell((lead.customFields as any)?.[def.name])
      );

      return [
        escapeCell(lead.name),
        escapeCell(lead.status),
        escapeCell(loggedAt),
        escapeCell(lead.followUp),
        escapeCell(lead.nextAction),
        escapeCell(lead.objections),
        escapeCell(assigneeName),
        escapeCell(netAnnual),
        escapeCell(lead.email),
        escapeCell(lead.phone),
        escapeCell(lead.linkedIn),
        escapeCell(lead.notes),
        ...customFieldValues,
      ].join(',');
    });

    const csvContent = [headers.map((h) => `"${h}"`).join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', `leads_export_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  if (!mounted)
    return (
      <div className="h-[600px] flex items-center justify-center text-gray-500">
        Loading Board...
      </div>
    );

  return (
    <div className="space-y-6">
      {/* COO / Manager Daily Closer Dispatch Quota Counter */}
      {canDispatchToCloser && closerQuotaSummary && closerQuotaSummary.closers.length > 0 && (
        <div
          data-testid="leads-board-closer-quota-bar"
          className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 p-4 rounded-2xl bg-gradient-to-r from-indigo-50 via-white to-amber-50/70 dark:from-indigo-950/50 dark:via-gray-900 dark:to-amber-950/30 border border-indigo-200/80 dark:border-indigo-800/60 shadow-xs"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0 shadow-sm">
              <Send size={18} />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-sm font-bold text-gray-900 dark:text-white">
                  Daily Quota to Send to Closer ({todayIST} IST)
                </span>
                <span
                  className={`text-xs font-black px-2.5 py-0.5 rounded-full tabular-nums ${
                    closerQuotaSummary.totalRemaining === 0
                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300'
                      : 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300'
                  }`}
                >
                  {closerQuotaSummary.totalDispatchedToday} / {closerQuotaSummary.totalQuota} Sent
                  {closerQuotaSummary.totalRemaining > 0
                    ? ` • ${closerQuotaSummary.totalRemaining} Remaining`
                    : ' • Quota Met'}
                </span>
              </div>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                Click any lead card below to open the Lead Modal and send it directly to a Closer
                ({CLOSER_CONSTANTS.DAILY_LEAD_QUOTA} leads/Closer/day).
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {closerQuotaSummary.closers.map((c) => (
              <div
                key={c.closerId}
                className="px-3 py-1.5 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 text-xs flex items-center gap-2"
              >
                <span className="font-semibold text-gray-700 dark:text-gray-200">
                  {c.closerName}
                </span>
                <span
                  className={`font-mono font-black tabular-nums ${
                    c.remaining === 0
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-indigo-600 dark:text-indigo-400'
                  }`}
                >
                  {c.dispatchedToday}/{c.quota}
                </span>
              </div>
            ))}
            <Link
              href="/coo?tab=closer_desk"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs transition-colors"
            >
              Bulk Closer Desk <ArrowRight size={13} />
            </Link>
          </div>
        </div>
      )}

      {/* Global Controls */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 spatial-card p-4 rounded-2xl bg-white/50 dark:bg-gray-900/50 backdrop-blur-md">
        <div className="flex flex-col sm:flex-row gap-3 w-full md:w-auto">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
            <Input
              placeholder="Search leads by name, phone, email, notes..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9 w-full sm:w-72 spatial-card border-gray-200 dark:border-gray-700 bg-white/80 dark:bg-gray-800/80 text-gray-900 dark:text-white"
            />
          </div>
          {isManager && (
            <Select value={selectedEmployee} onValueChange={setSelectedEmployee}>
              <SelectTrigger className="w-full sm:w-[200px] spatial-card border-gray-200 dark:border-gray-700 bg-white/80 dark:bg-gray-800/80 text-gray-900 dark:text-white">
                <User className="w-4 h-4 mr-2 text-gray-400" />
                <SelectValue placeholder="All Members" />
              </SelectTrigger>
              <SelectContent className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 shadow-xl z-50 max-h-80">
                <SelectItem value="all">All Members</SelectItem>
                {memberFilterOptions.map((emp) => (
                  <SelectItem key={emp.id} value={emp.id}>
                    {emp.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>

        <div className="flex items-center gap-3">
          {/* Export Button */}
          <button
            onClick={downloadCSV}
            className="flex items-center gap-2 px-4 py-2 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 border border-gray-200 dark:border-gray-700 rounded-xl text-sm font-medium hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors shadow-sm"
          >
            <Download className="w-4 h-4" />
            <span className="hidden sm:inline">Export CSV</span>
          </button>

          {/* View Toggles */}
          <div className="flex items-center p-1 bg-gray-100/80 dark:bg-gray-800/80 rounded-xl border border-gray-200 dark:border-gray-700">
            <button
              onClick={() => setViewMode('kanban')}
              className={`p-2 rounded-lg transition-colors flex items-center gap-2 text-sm font-medium ${
                viewMode === 'kanban'
                  ? 'bg-white dark:bg-gray-700 shadow-sm text-blue-600 dark:text-blue-400'
                  : 'text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200'
              }`}
            >
              <LayoutList className="w-4 h-4" />
              <span className="hidden sm:inline">Kanban</span>
            </button>
            <button
              onClick={() => setViewMode('calendar')}
              className={`p-2 rounded-lg transition-colors flex items-center gap-2 text-sm font-medium ${
                viewMode === 'calendar'
                  ? 'bg-white dark:bg-gray-700 shadow-sm text-blue-600 dark:text-blue-400'
                  : 'text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200'
              }`}
            >
              <CalendarIcon className="w-4 h-4" />
              <span className="hidden sm:inline">Calendar</span>
            </button>
            <button
              onClick={() => setViewMode('table')}
              className={`p-2 rounded-lg transition-colors flex items-center gap-2 text-sm font-medium ${
                viewMode === 'table'
                  ? 'bg-white dark:bg-gray-700 shadow-sm text-blue-600 dark:text-blue-400'
                  : 'text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200'
              }`}
            >
              <TableIcon className="w-4 h-4" />
              <span className="hidden sm:inline">Grid</span>
            </button>
          </div>
        </div>
      </div>

      {/* Render Active View */}
      {viewMode === 'kanban' && (
        <LeadsKanban
          leads={filteredLeads}
          employees={employees}
          customFieldDefs={customFieldDefs}
          isManager={isManager}
          currentUserRole={currentUserRole}
          todayCloserAssignments={todayCloserAssignments}
          onCloserAssignmentsChanged={setTodayCloserAssignments}
          onLeadUpdated={handleLeadUpdated}
          onLeadDeleted={handleLeadDeleted}
        />
      )}
      {viewMode === 'calendar' && (
        <LeadsCalendar
          leads={filteredLeads}
          employees={employees}
          customFieldDefs={customFieldDefs}
          isManager={isManager}
          currentUserRole={currentUserRole}
          todayCloserAssignments={todayCloserAssignments}
          onCloserAssignmentsChanged={setTodayCloserAssignments}
          onLeadUpdated={handleLeadUpdated}
          onLeadDeleted={handleLeadDeleted}
        />
      )}
      {viewMode === 'table' && (
        <LeadsTable
          leads={filteredLeads}
          employees={employees}
          customFieldDefs={customFieldDefs}
          isManager={isManager}
          currentUserRole={currentUserRole}
          todayCloserAssignments={todayCloserAssignments}
          onCloserAssignmentsChanged={setTodayCloserAssignments}
          onLeadUpdated={handleLeadUpdated}
          onLeadDeleted={handleLeadDeleted}
        />
      )}
    </div>
  );
}

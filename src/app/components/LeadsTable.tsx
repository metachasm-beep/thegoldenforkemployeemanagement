'use client';

import {
  Lead,
  Employee,
  CustomFieldDefinition,
  CloserLeadAssignmentRecord,
} from '@/types';
import { updateLead } from '@/services/leadService';
import { useState, useMemo, useEffect } from 'react';
import { toast } from 'sonner';
import Avatar from 'boring-avatars';
import EditLeadModal from './EditLeadModal';
import { ArrowUpDown, ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Eye, Pencil } from 'lucide-react';

type Props = {
  leads: Lead[];
  employees: Employee[];
  customFieldDefs?: CustomFieldDefinition[];
  isManager?: boolean;
  currentUserRole?: string;
  todayCloserAssignments?: CloserLeadAssignmentRecord[];
  onCloserAssignmentsChanged?: (assignments: CloserLeadAssignmentRecord[]) => void;
  onLeadUpdated?: (updatedLead: Lead) => void;
  onLeadDeleted?: (leadId: string) => void;
};

const STAGES = ['Lead Captured', 'Proposal Sent', 'Pending Verification', 'Converted', 'Lost'];
const EMPTY_CUSTOM_FIELDS: CustomFieldDefinition[] = [];

export default function LeadsTable({
  leads,
  employees,
  customFieldDefs = EMPTY_CUSTOM_FIELDS,
  isManager = false,
  currentUserRole,
  todayCloserAssignments,
  onCloserAssignmentsChanged,
  onLeadUpdated,
  onLeadDeleted,
}: Props) {
  const [savingId, setSavingId] = useState<string | null>(null);
  const [selectedLead, setSelectedLead] = useState<Lead | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'view' | 'edit'>('view');
  const [sortConfig, setSortConfig] = useState<{ key: string; direction: 'asc' | 'desc' } | null>(
    null
  );
  const [pageSize, setPageSize] = useState<number>(100);
  const [page, setPage] = useState<number>(1);

  useEffect(() => {
    setPage(1);
  }, [leads.length, pageSize]);

  const sortedLeads = useMemo(() => {
    // When no table-column override is clicked, preserve LeadsBoard's sort (default: Logged At descending)
    if (!sortConfig) return leads;
    return [...leads].sort((a, b) => {
      if (sortConfig.key === 'createdAt') {
        const aTime = new Date(a.createdAt || a.date).getTime() || 0;
        const bTime = new Date(b.createdAt || b.date).getTime() || 0;
        return sortConfig.direction === 'asc' ? aTime - bTime : bTime - aTime;
      }

      let aVal: any = (a as any)[sortConfig.key] ?? '';
      let bVal: any = (b as any)[sortConfig.key] ?? '';

      if (sortConfig.key === 'assignee') {
        aVal =
          employees.find((e) => e.id === a.employeeId)?.name ||
          (a.customFields as any)?.createdByName ||
          '';
        bVal =
          employees.find((e) => e.id === b.employeeId)?.name ||
          (b.customFields as any)?.createdByName ||
          '';
      }

      if (customFieldDefs.some((def) => def.name === sortConfig.key)) {
        aVal = (a.customFields as any)?.[sortConfig.key] || '';
        bVal = (b.customFields as any)?.[sortConfig.key] || '';
      }

      if (aVal < bVal) return sortConfig.direction === 'asc' ? -1 : 1;
      if (aVal > bVal) return sortConfig.direction === 'asc' ? 1 : -1;
      return 0;
    });
  }, [leads, sortConfig, employees, customFieldDefs]);

  const totalPages = pageSize === 0 ? 1 : Math.max(1, Math.ceil(sortedLeads.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedLeads = useMemo(() => {
    if (pageSize === 0) return sortedLeads;
    const start = (safePage - 1) * pageSize;
    return sortedLeads.slice(start, start + pageSize);
  }, [sortedLeads, safePage, pageSize]);

  const requestSort = (key: string) => {
    let direction: 'asc' | 'desc' = key === 'createdAt' ? 'desc' : 'asc';
    if (sortConfig && sortConfig.key === key) {
      direction = sortConfig.direction === 'desc' ? 'asc' : 'desc';
    }
    setSortConfig({ key, direction });
  };

  const renderSortIcon = (key: string) => {
    if (sortConfig?.key === key) {
      return sortConfig.direction === 'desc' ? (
        <ArrowDown size={13} className="text-indigo-600 dark:text-indigo-400" />
      ) : (
        <ArrowUp size={13} className="text-indigo-600 dark:text-indigo-400" />
      );
    }
    return <ArrowUpDown size={13} className="opacity-50" />;
  };

  const handleBlur = async (lead: Lead, field: string, value: string, isCustom = false) => {
    const oldValue = isCustom ? (lead.customFields as any)?.[field] : (lead as any)[field];

    if ((oldValue || '') === (value || '')) return;

    setSavingId(lead.leadId);
    try {
      const updates: any = {};

      if (isCustom) {
        updates.customFields = {
          ...((lead.customFields as object) || {}),
          [field]: value,
        };
      } else {
        updates[field] = value;
      }

      const res = await updateLead(lead.leadId, updates);
      if (!res?.success) throw new Error(res?.error || 'Failed');
      toast.success('Saved');
      if (res.lead) {
        onLeadUpdated?.(res.lead as Lead);
      }
    } catch {
      toast.error('Failed to auto-save change');
    }
    setSavingId(null);
  };

  return (
    <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 overflow-hidden shadow-sm">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm text-gray-700 dark:text-gray-300 font-lexend">
          <thead className="bg-gray-50 dark:bg-gray-800/50 text-gray-500 dark:text-gray-400 border-b border-gray-200 dark:border-gray-800">
            <tr>
              {isManager && <th className="px-4 py-3 font-medium w-14 text-center">#</th>}
              <th
                className="px-4 py-3 font-medium min-w-[200px] cursor-pointer hover:text-gray-900 dark:hover:text-gray-100"
                onClick={() => requestSort('name')}
              >
                <div className="flex items-center gap-1">
                  Lead Name {renderSortIcon('name')}
                </div>
              </th>
              <th
                className="px-4 py-3 font-medium min-w-[160px] cursor-pointer hover:text-gray-900 dark:hover:text-gray-100"
                onClick={() => requestSort('status')}
              >
                <div className="flex items-center gap-1">
                  Stage {renderSortIcon('status')}
                </div>
              </th>
              <th
                className="px-4 py-3 font-medium min-w-[150px] cursor-pointer hover:text-gray-900 dark:hover:text-gray-100"
                onClick={() => requestSort('followUp')}
              >
                <div className="flex items-center gap-1">
                  Follow-up {renderSortIcon('followUp')}
                </div>
              </th>
              <th
                className="px-4 py-3 font-medium min-w-[250px] cursor-pointer hover:text-gray-900 dark:hover:text-gray-100"
                onClick={() => requestSort('notes')}
              >
                <div className="flex items-center gap-1">
                  Notes {renderSortIcon('notes')}
                </div>
              </th>
              <th
                className="px-4 py-3 font-medium min-w-[165px] cursor-pointer hover:text-gray-900 dark:hover:text-gray-100"
                onClick={() => requestSort('createdAt')}
              >
                <div className="flex items-center gap-1">
                  Logged At {renderSortIcon('createdAt')}
                </div>
              </th>
              <th
                className="px-4 py-3 font-medium min-w-[150px] cursor-pointer hover:text-gray-900 dark:hover:text-gray-100"
                onClick={() => requestSort('assignee')}
              >
                <div className="flex items-center gap-1">
                  Assignee {renderSortIcon('assignee')}
                </div>
              </th>
              {customFieldDefs.map((def) => (
                <th
                  key={def.name}
                  className="px-4 py-3 font-medium min-w-[150px] cursor-pointer hover:text-gray-900 dark:hover:text-gray-100"
                  onClick={() => requestSort(def.name)}
                >
                  <div className="flex items-center gap-1">
                    {def.label} <ArrowUpDown size={14} />
                  </div>
                </th>
              ))}
              <th className="px-4 py-3 font-medium w-36 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
            {sortedLeads.length === 0 ? (
              <tr>
                <td
                  colSpan={7 + customFieldDefs.length + (isManager ? 1 : 0)}
                  className="px-4 py-8 text-center text-gray-500"
                >
                  No leads found.
                </td>
              </tr>
            ) : (
              paginatedLeads.map((lead, index) => {
                const rowNumber = pageSize === 0 ? index + 1 : (safePage - 1) * pageSize + index + 1;
                const netRev = Number((lead.customFields as any)?.netAnnualRevenue) || 0;
                return (
                <tr
                  key={lead.leadId}
                  onClick={() => {
                    setModalMode('view');
                    setSelectedLead(lead);
                    setIsModalOpen(true);
                  }}
                  className={`hover:bg-gray-50/50 dark:hover:bg-gray-800/20 transition-colors ${
                    savingId === lead.leadId ? 'opacity-70' : ''
                  } cursor-pointer`}
                >
                  {isManager && (
                    <td className="px-4 py-3 text-center text-gray-400 font-medium tabular-nums">
                      {rowNumber}
                    </td>
                  )}
                  <td className="px-0 py-0 relative" onClick={(e) => e.stopPropagation()}>
                    <input
                      type="text"
                      defaultValue={lead.name}
                      onBlur={(e) => handleBlur(lead, 'name', e.target.value)}
                      className="w-full bg-transparent px-4 pt-2.5 pb-0.5 font-semibold text-gray-900 dark:text-white focus:bg-indigo-50/40 dark:focus:bg-indigo-950/30 focus:outline-none"
                    />
                    {(lead.phone || netRev > 0) && (
                      <div className="px-4 pb-2 flex items-center gap-2 text-[10px] text-gray-400">
                        {lead.phone && <span className="font-mono">{lead.phone}</span>}
                        {netRev > 0 && (
                          <span className="px-1.5 py-0.2 rounded bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 font-bold">
                            ₹{netRev.toLocaleString('en-IN')}/yr
                          </span>
                        )}
                      </div>
                    )}
                  </td>
                  <td className="px-0 py-0 relative" onClick={(e) => e.stopPropagation()}>
                    <select
                      defaultValue={lead.status || 'Lead Captured'}
                      onChange={(e) => handleBlur(lead, 'status', e.target.value)}
                      className="w-full bg-transparent dark:bg-gray-900 px-4 py-3 cursor-pointer focus:outline-none"
                    >
                      {STAGES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-0 py-0 relative" onClick={(e) => e.stopPropagation()}>
                    <input
                      type="date"
                      defaultValue={lead.followUp || ''}
                      onBlur={(e) => handleBlur(lead, 'followUp', e.target.value)}
                      className="w-full bg-transparent px-4 py-3 focus:bg-indigo-50/40 dark:focus:bg-indigo-950/30 focus:outline-none"
                    />
                  </td>
                  <td className="px-0 py-0 relative" onClick={(e) => e.stopPropagation()}>
                    <input
                      type="text"
                      defaultValue={lead.notes || ''}
                      onBlur={(e) => handleBlur(lead, 'notes', e.target.value)}
                      placeholder="Add notes..."
                      className="w-full bg-transparent px-4 py-3 focus:bg-indigo-50/40 dark:focus:bg-indigo-950/30 focus:outline-none"
                    />
                  </td>
                  <td className="px-4 py-3 text-gray-500 whitespace-nowrap">
                    {new Date(lead.createdAt).toLocaleString('en-IN', {
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </td>
                  <td className="px-4 py-3 text-gray-500">
                    <div className="flex items-center gap-2">
                      <Avatar
                        size={20}
                        name={lead.employeeId}
                        variant="marble"
                        colors={['#3b82f6', '#10b981', '#6366f1', '#eab308', '#ec4899']}
                      />
                      <div className="min-w-0">
                        <span className="truncate block">
                          {employees.find((e) => e.id === lead.employeeId)?.name ||
                            (lead.customFields as any)?.createdByName ||
                            'Unassigned'}
                        </span>
                        {lead.closerId && (
                          <span className="inline-block text-[10px] font-bold text-emerald-700 dark:text-emerald-400">
                            Closer: {employees.find((e) => e.id === lead.closerId)?.name || 'Assigned'}
                          </span>
                        )}
                      </div>
                    </div>
                  </td>

                  {/* Custom Fields */}
                  {customFieldDefs.map((def) => {
                    const val = (lead.customFields as Record<string, any>)?.[def.name] || '';
                    return (
                      <td
                        key={def.name}
                        className="px-0 py-0 relative"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {def.type === 'select' ? (
                          <select
                            defaultValue={val}
                            onChange={(e) => handleBlur(lead, def.name, e.target.value, true)}
                            className="w-full bg-transparent dark:bg-gray-900 px-4 py-3 cursor-pointer focus:outline-none"
                          >
                            <option value="">--</option>
                            {def.options &&
                              JSON.parse(def.options).map((opt: string) => (
                                <option key={opt} value={opt}>
                                  {opt}
                                </option>
                              ))}
                          </select>
                        ) : (
                          <input
                            type={
                              def.type === 'number'
                                ? 'number'
                                : def.type === 'date'
                                ? 'date'
                                : 'text'
                            }
                            defaultValue={val}
                            onBlur={(e) => handleBlur(lead, def.name, e.target.value, true)}
                            className="w-full bg-transparent px-4 py-3 focus:bg-indigo-50/40 dark:focus:bg-indigo-950/30 focus:outline-none"
                          />
                        )}
                      </td>
                    );
                  })}

                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setModalMode('view');
                          setSelectedLead(lead);
                          setIsModalOpen(true);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700 text-xs font-semibold transition-colors"
                      >
                        <Eye size={12} /> View
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setModalMode('edit');
                          setSelectedLead(lead);
                          setIsModalOpen(true);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-300 hover:bg-indigo-100 text-xs font-semibold transition-colors"
                      >
                        <Pencil size={12} /> Edit
                      </button>
                    </div>
                  </td>
                </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Bar */}
      {sortedLeads.length > 50 && (
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-4 py-3 bg-gray-50/80 dark:bg-gray-800/40 border-t border-gray-200 dark:border-gray-800 text-xs">
          <div className="flex items-center gap-2 text-gray-600 dark:text-gray-300 tabular-nums">
            <span>
              Rows{' '}
              <strong>
                {pageSize === 0 ? 1 : (safePage - 1) * pageSize + 1}–
                {pageSize === 0
                  ? sortedLeads.length
                  : Math.min(safePage * pageSize, sortedLeads.length)}
              </strong>{' '}
              of <strong>{sortedLeads.length}</strong>
            </span>
            <select
              value={pageSize}
              onChange={(e) => setPageSize(Number(e.target.value))}
              className="rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-2 py-1 text-xs font-semibold text-gray-800 dark:text-gray-200 outline-none"
            >
              <option value={50}>50 / page</option>
              <option value={100}>100 / page</option>
              <option value={250}>250 / page</option>
              <option value={0}>Show All</option>
            </select>
          </div>

          {pageSize > 0 && totalPages > 1 && (
            <div className="flex items-center gap-1.5 tabular-nums">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 font-semibold disabled:opacity-40 hover:bg-gray-100"
              >
                <ChevronLeft size={13} /> Prev
              </button>
              <span className="px-2 text-gray-600 dark:text-gray-300 font-bold">
                Page {safePage} / {totalPages}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 font-semibold disabled:opacity-40 hover:bg-gray-100"
              >
                Next <ChevronRight size={13} />
              </button>
            </div>
          )}
        </div>
      )}

      <EditLeadModal
        selectedLead={selectedLead}
        isOpen={isModalOpen}
        onOpenChange={setIsModalOpen}
        employees={employees}
        customFieldDefs={customFieldDefs}
        isManager={isManager}
        currentUserRole={currentUserRole}
        todayCloserAssignments={todayCloserAssignments}
        onCloserAssignmentsChanged={onCloserAssignmentsChanged}
        initialMode={modalMode}
        onLeadUpdated={(updated) => {
          setSelectedLead((prev) =>
            prev?.leadId === updated.leadId ? { ...prev, ...updated } : prev
          );
          onLeadUpdated?.(updated);
        }}
        onLeadDeleted={onLeadDeleted}
      />
    </div>
  );
}

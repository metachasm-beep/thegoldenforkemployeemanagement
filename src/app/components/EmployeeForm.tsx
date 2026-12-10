'use client';

import { useState } from 'react';
import { addEmployee } from '@/services/employeeService';
import { toast } from 'sonner';
import { Employee, CustomFieldDefinition } from '@/types';
import { toIstDateKey } from '@/lib/hiringMetrics';
import {
  addDaysToIstDateKey,
  KRAFTSHALA_CONSTANTS,
  KRAFTSHALA_ROLE,
} from '@/lib/kraftshala';
import CustomFieldsRenderer from './CustomFieldsRenderer';

const EMPTY_CUSTOM_FIELDS: CustomFieldDefinition[] = [];

export default function EmployeeForm({
  teamLeads,
  currentUserRole,
  customFieldDefs = EMPTY_CUSTOM_FIELDS,
}: {
  teamLeads: Employee[];
  currentUserRole?: string;
  customFieldDefs?: CustomFieldDefinition[];
}) {
  const [loading, setLoading] = useState(false);

  const availableRoles =
    currentUserRole === 'HR'
      ? ['Sales Executive', 'Part-Time Sales Executive', 'Closer', 'Team Lead', KRAFTSHALA_ROLE]
      : [
          'Sales Executive',
          'Part-Time Sales Executive',
          'Closer',
          'Team Lead',
          KRAFTSHALA_ROLE,
          'HR',
          'COO',
          'Manager',
        ];

  const defaultTodayIST = toIstDateKey(new Date());
  const defaultEndIST = addDaysToIstDateKey(
    defaultTodayIST,
    KRAFTSHALA_CONSTANTS.DEFAULT_DURATION_DAYS
  );

  const [formData, setFormData] = useState({
    name: '',
    role: '',
    email: '',
    phone: '',
    baseSalary: '45000',
    probationSalary: '15000',
    commissionRate: '5000',
    target: '5',
    probationDuration: '1',
    managerId: '',
    cohortName: '',
    projectStartDate: defaultTodayIST,
    projectEndDate: defaultEndIST,
    mentorContact: '',
  });

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    if (name === 'role') {
      if (value === 'Part-Time Sales Executive') {
        setFormData((prev) => ({
          ...prev,
          role: value,
          baseSalary: '18000',
          probationSalary: '6000',
          commissionRate: '3600',
          target: '5',
          probationDuration: '1',
        }));
        return;
      } else if (value === 'Closer') {
        setFormData((prev) => ({
          ...prev,
          role: value,
          baseSalary: '60000',
          probationSalary: '30000',
          commissionRate: '10',
          target: '10',
          probationDuration: '2',
        }));
        return;
      } else if (value === KRAFTSHALA_ROLE) {
        setFormData((prev) => ({
          ...prev,
          role: value,
          baseSalary: '0',
          probationSalary: '0',
          commissionRate: String(KRAFTSHALA_CONSTANTS.INCENTIVE_PERCENT),
          target: String(KRAFTSHALA_CONSTANTS.DEFAULT_TARGET),
          probationDuration: '0',
          projectStartDate: prev.projectStartDate || defaultTodayIST,
          projectEndDate:
            prev.projectEndDate ||
            addDaysToIstDateKey(
              prev.projectStartDate || defaultTodayIST,
              KRAFTSHALA_CONSTANTS.DEFAULT_DURATION_DAYS
            ),
        }));
        return;
      } else if (value === 'Sales Executive') {
        setFormData((prev) => ({
          ...prev,
          role: value,
          baseSalary: '45000',
          probationSalary: '15000',
          commissionRate: '5000',
          target: '5',
          probationDuration: '1',
        }));
        return;
      }
    }
    if (name === 'projectStartDate' && value) {
      setFormData((prev) => ({
        ...prev,
        projectStartDate: value,
        projectEndDate: addDaysToIstDateKey(value, KRAFTSHALA_CONSTANTS.DEFAULT_DURATION_DAYS),
      }));
      return;
    }
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    const wasKraftshala = formData.role === KRAFTSHALA_ROLE;
    const form = e.target as HTMLFormElement;
    const fd = new FormData(form);
    const res = await addEmployee(fd);
    if (res?.success) {
      const nextToday = toIstDateKey(new Date());
      setFormData({
        name: '',
        role: '',
        email: '',
        phone: '',
        baseSalary: '45000',
        probationSalary: '15000',
        commissionRate: '5000',
        target: '5',
        probationDuration: '1',
        managerId: '',
        cohortName: '',
        projectStartDate: nextToday,
        projectEndDate: addDaysToIstDateKey(
          nextToday,
          KRAFTSHALA_CONSTANTS.DEFAULT_DURATION_DAYS
        ),
        mentorContact: '',
      });
      toast.success(
        wasKraftshala
          ? 'Kraftshala student added (excluded from HR hire count)!'
          : 'Employee onboarded successfully!'
      );
    } else {
      toast.error(res?.error || 'Failed to onboard employee. Email might already exist.');
    }
    setLoading(false);
  }

  const isPartTimeSelected = formData.role === 'Part-Time Sales Executive';
  const isCloserSelected = formData.role === 'Closer';
  const isKraftshalaSelected = formData.role === KRAFTSHALA_ROLE;

  return (
    <section className="bg-white dark:bg-gray-900 p-8 rounded-3xl shadow-sm border border-gray-100 dark:border-gray-800">
      <h2 className="text-xl font-bold mb-6 text-gray-800 dark:text-gray-100 text-balance">
        {isKraftshalaSelected ? 'Add Kraftshala Student' : 'Onboard New Hire'}
      </h2>

      <form onSubmit={handleSubmit} className="w-full space-y-6">
        <div className="space-y-4">
          <h3 className="text-sm font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
            Basic Info
          </h3>
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
              Name
            </label>
            <input
              type="text"
              name="name"
              value={formData.name}
              onChange={handleChange}
              required
              className="mt-1 block w-full rounded-md border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 px-3 py-2 shadow-sm focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none transition-colors"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                Role
              </label>
              <select
                name="role"
                value={formData.role}
                onChange={handleChange}
                required
                className="mt-1 block w-full rounded-md border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 px-3 py-2 shadow-sm focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none transition-colors"
              >
                <option value="" disabled>
                  Select a role...
                </option>
                {availableRoles.map((r) => (
                  <option key={r} value={r}>
                    {r === KRAFTSHALA_ROLE ? '🎓 Kraftshala Student (4-Wk Project)' : r}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                Email
              </label>
              <input
                type="email"
                name="email"
                value={formData.email}
                onChange={handleChange}
                required
                className="mt-1 block w-full rounded-md border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 px-3 py-2 shadow-sm focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none transition-colors"
              />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
              Phone Number
            </label>
            <input
              type="tel"
              name="phone"
              value={formData.phone}
              onChange={handleChange}
              placeholder="+91 98765 43210"
              className="mt-1 block w-full rounded-md border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 px-3 py-2 shadow-sm focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none transition-colors"
            />
          </div>
        </div>

        {isPartTimeSelected && (
          <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 text-xs text-amber-900 dark:text-amber-200 space-y-1">
            <p className="font-bold">Part-Time Field Sales Preset Applied (ME/TGF/PT-SALES/2026)</p>
            <p>
              • Schedule: 20–24 hrs/wk (10:30 AM–12:30 PM &amp; 3:00 PM–6:00 PM) • Non-Exclusive
            </p>
            <p>
              • Month 1 Probation: ₹6,000 Fixed Fee • Month 2+ Standard: ₹18,000 Base (at ≥ ₹59,950
              Net Rev + 15 Verified Demos) or 30% Pro-Rata Under-Quota Commission + 20% Accelerator
              above ₹60k.
            </p>
          </div>
        )}

        {isCloserSelected && (
          <div className="p-3.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800/60 text-xs text-indigo-900 dark:text-indigo-200 space-y-1">
            <p className="font-bold">Closer (Deal Closing Specialist) Preset Applied</p>
            <p>
              • Scope: No lead generation — works 10 fresh leads/day handed by the COO &amp; submits
              EOD report by 9:00 PM IST.
            </p>
            <p>
              • Compensation: 2-Month Probation at <strong>₹30,000/mo</strong> → Post-Probation{' '}
              <strong>₹60,000/mo</strong> + <strong>10% incentive</strong> on closed Net Annual
              Sales (Closer receives full conversion credit).
            </p>
          </div>
        )}

        {isKraftshalaSelected && (
          <div className="p-3.5 rounded-xl bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800/60 text-xs text-teal-900 dark:text-teal-200 space-y-1.5">
            <p className="font-bold flex items-center gap-1.5">
              <span>🎓</span> Kraftshala Partner Student Preset (~4 Weeks)
            </p>
            <p>
              • <strong>Excluded from HR Hiring Counts:</strong> Will NOT count toward HR&apos;s
              30/mo hiring aim or Daily/Weekly/Monthly/Yearly hiring analytics.
            </p>
            <p>
              • <strong>Compensation:</strong> ₹0 Base Salary + <strong>10% incentive</strong> on
              closed Net Annual Revenue. Login remains open until manually offboarded.
            </p>
          </div>
        )}

        {isKraftshalaSelected && (
          <div className="space-y-4 pt-4 border-t border-teal-100 dark:border-teal-900/40">
            <h3 className="text-sm font-semibold text-teal-700 dark:text-teal-400 uppercase tracking-wider">
              Kraftshala Cohort Details (~4 Weeks)
            </h3>
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                Cohort / Batch Name
              </label>
              <input
                type="text"
                name="cohortName"
                value={formData.cohortName}
                onChange={handleChange}
                required={isKraftshalaSelected}
                placeholder="e.g. Kraftshala Batch Dec 2026"
                className="mt-1 block w-full rounded-md border border-teal-300 dark:border-teal-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 px-3 py-2 shadow-sm focus:border-teal-500 focus:ring-1 focus:ring-teal-500 outline-none transition-colors"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                  Project Start Date
                </label>
                <input
                  type="date"
                  name="projectStartDate"
                  value={formData.projectStartDate}
                  onChange={handleChange}
                  required={isKraftshalaSelected}
                  className="mt-1 block w-full rounded-md border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 px-3 py-2 shadow-sm focus:border-teal-500 focus:ring-1 focus:ring-teal-500 outline-none transition-colors"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                  Target End Date (+4 Weeks)
                </label>
                <input
                  type="date"
                  name="projectEndDate"
                  value={formData.projectEndDate}
                  onChange={handleChange}
                  required={isKraftshalaSelected}
                  className="mt-1 block w-full rounded-md border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 px-3 py-2 shadow-sm focus:border-teal-500 focus:ring-1 focus:ring-teal-500 outline-none transition-colors"
                />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                Kraftshala Mentor / Coordinator Contact (Optional)
              </label>
              <input
                type="text"
                name="mentorContact"
                value={formData.mentorContact}
                onChange={handleChange}
                placeholder="mentor@kraftshala.com or phone"
                className="mt-1 block w-full rounded-md border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 px-3 py-2 shadow-sm focus:border-teal-500 focus:ring-1 focus:ring-teal-500 outline-none transition-colors"
              />
            </div>
          </div>
        )}

        <div className="space-y-4 pt-4 border-t border-gray-100 dark:border-gray-800">
          <h3 className="text-sm font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
            Compensation &amp; Assignment
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                {isKraftshalaSelected
                  ? 'Base Salary (₹ — Partner Project)'
                  : isCloserSelected
                  ? 'Post-Probation Salary (₹)'
                  : 'Base Salary (₹)'}
              </label>
              <input
                type="number"
                name="baseSalary"
                value={formData.baseSalary}
                onChange={handleChange}
                readOnly={isKraftshalaSelected}
                required
                min="0"
                step="100"
                className={`mt-1 block w-full rounded-md border border-gray-300 dark:border-gray-700 px-3 py-2 shadow-sm focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none transition-colors tabular-nums ${
                  isKraftshalaSelected
                    ? 'bg-gray-100 dark:bg-gray-800/60 text-gray-500 dark:text-gray-400'
                    : 'bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100'
                }`}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                Probation Salary (₹)
              </label>
              <input
                type="number"
                name="probationSalary"
                value={formData.probationSalary as string}
                onChange={handleChange}
                readOnly={isKraftshalaSelected}
                required
                min="0"
                step="100"
                className={`mt-1 block w-full rounded-md border border-gray-300 dark:border-gray-700 px-3 py-2 shadow-sm focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none transition-colors tabular-nums ${
                  isKraftshalaSelected
                    ? 'bg-gray-100 dark:bg-gray-800/60 text-gray-500 dark:text-gray-400'
                    : 'bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100'
                }`}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                {isCloserSelected || isKraftshalaSelected
                  ? 'Closed Sales Incentive (%)'
                  : 'Commission (₹)'}
              </label>
              <input
                type="number"
                name="commissionRate"
                value={formData.commissionRate}
                onChange={handleChange}
                required
                min="0"
                step={isCloserSelected || isKraftshalaSelected ? '1' : '10'}
                className="mt-1 block w-full rounded-md border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 px-3 py-2 shadow-sm focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none transition-colors tabular-nums"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                {isCloserSelected
                  ? 'Daily Lead Quota'
                  : isKraftshalaSelected
                  ? 'Project Sales Target'
                  : 'Target Quota (Sales)'}
              </label>
              <input
                type="number"
                name="target"
                value={formData.target}
                onChange={handleChange}
                required
                min="1"
                className="mt-1 block w-full rounded-md border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 px-3 py-2 shadow-sm focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none transition-colors tabular-nums"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                Probation (Months)
              </label>
              <input
                type="number"
                name="probationDuration"
                value={formData.probationDuration}
                onChange={handleChange}
                readOnly={isKraftshalaSelected}
                required
                min="0"
                className={`mt-1 block w-full rounded-md border border-gray-300 dark:border-gray-700 px-3 py-2 shadow-sm focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none transition-colors tabular-nums ${
                  isKraftshalaSelected
                    ? 'bg-gray-100 dark:bg-gray-800/60 text-gray-500 dark:text-gray-400'
                    : 'bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100'
                }`}
              />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
              Assign to Team Lead
            </label>
            <select
              name="managerId"
              value={formData.managerId}
              onChange={handleChange}
              className="mt-1 block w-full rounded-md border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 px-3 py-2 shadow-sm focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none transition-colors"
            >
              <option value="">-- None (Direct to Manager) --</option>
              {teamLeads.map((lead) => (
                <option key={lead.id} value={lead.id}>
                  {lead.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <CustomFieldsRenderer fields={customFieldDefs} entityType="EMPLOYEE" />

        <button
          type="submit"
          disabled={loading}
          className={`w-full mt-6 text-white py-2.5 px-4 rounded-lg font-medium transition-colors focus:ring-2 focus:ring-offset-2 dark:focus:ring-offset-gray-900 disabled:opacity-50 ${
            isKraftshalaSelected
              ? 'bg-teal-600 hover:bg-teal-700 focus:ring-teal-500'
              : 'bg-indigo-600 hover:bg-indigo-700 focus:ring-indigo-500'
          }`}
        >
          {loading
            ? 'Onboarding...'
            : isKraftshalaSelected
            ? 'Add Kraftshala Student'
            : 'Onboard Employee'}
        </button>
      </form>
    </section>
  );
}

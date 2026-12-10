'use client';
import { useState } from 'react';
import { Employee, CustomFieldDefinition } from '@/types';
import { updateEmployee } from '@/services/employeeService';
import { toast } from 'sonner';
import { toIstDateKey } from '@/lib/hiringMetrics';
import {
  addDaysToIstDateKey,
  getKraftshalaMeta,
  isKraftshalaEmployee,
  KRAFTSHALA_CONSTANTS,
  KRAFTSHALA_ROLE,
} from '@/lib/kraftshala';
import CustomFieldsRenderer from './CustomFieldsRenderer';

const EMPTY_CUSTOM_FIELDS: CustomFieldDefinition[] = [];

export default function EditEmployeeModal({
  employee,
  teamLeads,
  customFieldDefs = EMPTY_CUSTOM_FIELDS,
}: {
  employee: Employee;
  teamLeads: Employee[];
  customFieldDefs?: CustomFieldDefinition[];
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const initialPhone =
    (employee.customFields?.phone as string) ||
    (employee.customFields?.phoneNumber as string) ||
    (employee.customFields?.mobile as string) ||
    (employee.customFields?.Phone as string) ||
    '';

  const wasKraftshala = isKraftshalaEmployee(employee);
  const initialKsMeta = wasKraftshala ? getKraftshalaMeta(employee) : null;
  const fallbackToday = toIstDateKey(new Date());

  const [formData, setFormData] = useState({
    role: employee.role,
    phone: initialPhone,
    baseSalary: employee.baseSalary.toString(),
    probationSalary: (employee.probationSalary ?? 15000).toString(),
    probationDuration: (employee.probationDuration ?? 1).toString(),
    commissionRate: employee.commissionRate.toString(),
    target: employee.target.toString(),
    managerId: employee.managerId || '',
    cohortName: initialKsMeta?.cohortName || '',
    projectStartDate: initialKsMeta?.projectStartDate || fallbackToday,
    projectEndDate:
      initialKsMeta?.projectEndDate ||
      addDaysToIstDateKey(fallbackToday, KRAFTSHALA_CONSTANTS.DEFAULT_DURATION_DAYS),
    mentorContact: initialKsMeta?.mentorContact || '',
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
          probationDuration: '1',
          commissionRate: '3600',
          target: '5',
        }));
        return;
      } else if (value === 'Closer') {
        setFormData((prev) => ({
          ...prev,
          role: value,
          baseSalary: '60000',
          probationSalary: '30000',
          probationDuration: '2',
          commissionRate: '10',
          target: '10',
        }));
        return;
      } else if (value === KRAFTSHALA_ROLE) {
        setFormData((prev) => ({
          ...prev,
          role: value,
          baseSalary: '0',
          probationSalary: '0',
          probationDuration: '0',
          commissionRate: String(KRAFTSHALA_CONSTANTS.INCENTIVE_PERCENT),
          target: String(KRAFTSHALA_CONSTANTS.DEFAULT_TARGET),
        }));
        return;
      } else if (value === 'Sales Executive') {
        setFormData((prev) => ({
          ...prev,
          role: value,
          baseSalary: '45000',
          probationSalary: '15000',
          probationDuration: '1',
          commissionRate: '5000',
          target: '5',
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
    const form = e.target as HTMLFormElement;
    const fd = new FormData(form);
    fd.append('employeeId', employee.id);

    try {
      const res = await updateEmployee(fd);
      if (res && res.error) {
        toast.error(res.error);
      } else {
        toast.success('Employee updated successfully!');
        setIsOpen(false);
      }
    } catch {
      toast.error('Failed to update employee');
    }
    setLoading(false);
  }

  const isKraftshalaRole = formData.role === KRAFTSHALA_ROLE;
  const isConvertingFromKraftshala = wasKraftshala && !isKraftshalaRole;

  return (
    <>
      <button
        onClick={() => setIsOpen(true)}
        className="px-3 py-1.5 bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300 rounded-lg text-sm font-medium transition-colors"
      >
        Edit
      </button>

      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-white dark:bg-gray-900 p-6 rounded-2xl shadow-xl border border-gray-100 dark:border-gray-800 w-full max-w-md relative max-h-[90vh] overflow-y-auto">
            <h2 className="text-xl font-bold mb-4 text-gray-900 dark:text-white">
              Edit {employee.name}
            </h2>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                    Role
                  </label>
                  <select
                    name="role"
                    value={formData.role}
                    onChange={handleChange}
                    className="mt-1 block w-full rounded-md border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 px-3 py-2 shadow-sm focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none"
                  >
                    <option value="Sales Executive">Sales Executive (Full-Time)</option>
                    <option value="Part-Time Sales Executive">Part-Time Sales Executive</option>
                    <option value="Closer">Closer (Deal Closing Specialist)</option>
                    <option value={KRAFTSHALA_ROLE}>🎓 Kraftshala Student (4-Wk Project)</option>
                    <option value="Team Lead">Team Lead</option>
                    <option value="HR">HR</option>
                    <option value="COO">COO</option>
                    <option value="Manager">Manager</option>
                  </select>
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
                    className="mt-1 block w-full rounded-md border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 px-3 py-2 shadow-sm focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none"
                  />
                </div>
              </div>

              {isConvertingFromKraftshala && (
                <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-200">
                  <strong>Kraftshala Conversion Policy:</strong> Converting this student to{' '}
                  <strong>{formData.role}</strong> keeps them <strong>excluded</strong> from
                  HR&apos;s monthly hiring target.
                </div>
              )}

              {isKraftshalaRole && (
                <div className="p-3.5 rounded-xl bg-teal-50/70 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-800/60 space-y-3">
                  <p className="text-xs font-bold uppercase tracking-wider text-teal-700 dark:text-teal-300">
                    🎓 Kraftshala Cohort Metadata (~4 Weeks)
                  </p>
                  <div>
                    <label className="block text-xs font-medium text-gray-700 dark:text-gray-300">
                      Cohort Name
                    </label>
                    <input
                      type="text"
                      name="cohortName"
                      value={formData.cohortName}
                      onChange={handleChange}
                      placeholder="Kraftshala Batch Dec 2026"
                      className="mt-1 block w-full rounded-md border border-teal-300 dark:border-teal-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 px-3 py-1.5 text-sm outline-none focus:ring-1 focus:ring-teal-500"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-gray-700 dark:text-gray-300">
                        Start Date
                      </label>
                      <input
                        type="date"
                        name="projectStartDate"
                        value={formData.projectStartDate}
                        onChange={handleChange}
                        className="mt-1 block w-full rounded-md border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 px-2.5 py-1.5 text-sm outline-none focus:ring-1 focus:ring-teal-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-gray-700 dark:text-gray-300">
                        Target End (+4 Wk)
                      </label>
                      <input
                        type="date"
                        name="projectEndDate"
                        value={formData.projectEndDate}
                        onChange={handleChange}
                        className="mt-1 block w-full rounded-md border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 px-2.5 py-1.5 text-sm outline-none focus:ring-1 focus:ring-teal-500"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-700 dark:text-gray-300">
                      Mentor Contact (Optional)
                    </label>
                    <input
                      type="text"
                      name="mentorContact"
                      value={formData.mentorContact}
                      onChange={handleChange}
                      placeholder="mentor@kraftshala.com"
                      className="mt-1 block w-full rounded-md border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 px-3 py-1.5 text-sm outline-none focus:ring-1 focus:ring-teal-500"
                    />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                    Base Salary
                  </label>
                  <input
                    type="number"
                    name="baseSalary"
                    value={formData.baseSalary}
                    onChange={handleChange}
                    readOnly={isKraftshalaRole}
                    required
                    min="0"
                    className={`mt-1 block w-full rounded-md border border-gray-300 dark:border-gray-700 px-3 py-2 shadow-sm focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none ${
                      isKraftshalaRole
                        ? 'bg-gray-100 dark:bg-gray-800/60 text-gray-500'
                        : 'bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100'
                    }`}
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                    Probation Salary
                  </label>
                  <input
                    type="number"
                    name="probationSalary"
                    value={formData.probationSalary}
                    onChange={handleChange}
                    readOnly={isKraftshalaRole}
                    required
                    min="0"
                    className={`mt-1 block w-full rounded-md border border-gray-300 dark:border-gray-700 px-3 py-2 shadow-sm focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none ${
                      isKraftshalaRole
                        ? 'bg-gray-100 dark:bg-gray-800/60 text-gray-500'
                        : 'bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100'
                    }`}
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                    {formData.role === 'Closer' || isKraftshalaRole
                      ? 'Incentive (%)'
                      : 'Bonus Rate'}
                  </label>
                  <input
                    type="number"
                    name="commissionRate"
                    value={formData.commissionRate}
                    onChange={handleChange}
                    required
                    min="0"
                    className="mt-1 block w-full rounded-md border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 px-3 py-2 shadow-sm focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                    {formData.role === 'Closer' ? 'Daily Leads' : 'Target Sales'}
                  </label>
                  <input
                    type="number"
                    name="target"
                    value={formData.target}
                    onChange={handleChange}
                    required
                    min="1"
                    className="mt-1 block w-full rounded-md border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 px-3 py-2 shadow-sm focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                    Prob. (Mo)
                  </label>
                  <input
                    type="number"
                    name="probationDuration"
                    value={formData.probationDuration}
                    onChange={handleChange}
                    readOnly={isKraftshalaRole}
                    required
                    min="0"
                    className={`mt-1 block w-full rounded-md border border-gray-300 dark:border-gray-700 px-3 py-2 shadow-sm focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none ${
                      isKraftshalaRole
                        ? 'bg-gray-100 dark:bg-gray-800/60 text-gray-500'
                        : 'bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100'
                    }`}
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                  Assign Manager (Team Lead)
                </label>
                <select
                  name="managerId"
                  value={formData.managerId}
                  onChange={handleChange}
                  className="mt-1 block w-full rounded-md border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 px-3 py-2 shadow-sm focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none"
                >
                  <option value="">No Manager (Direct to Admin)</option>
                  {teamLeads.map((tl) => (
                    <option key={tl.id} value={tl.id}>
                      {tl.name}
                    </option>
                  ))}
                </select>
              </div>

              <CustomFieldsRenderer
                fields={customFieldDefs}
                entityType="EMPLOYEE"
                values={employee.customFields}
              />

              <div className="flex justify-end gap-3 mt-6">
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 rounded-lg transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="px-4 py-2 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors disabled:opacity-50"
                >
                  {loading ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}

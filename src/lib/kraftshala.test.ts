jest.mock('./prisma', () => ({
  prisma: {
    auditLog: { findMany: jest.fn() },
  },
}));

import {
  addDaysToIstDateKey,
  buildKraftshalaCohortScorecard,
  calculateKraftshalaCompensation,
  computeKraftshalaSprintProgress,
  getKraftshalaMeta,
  isExcludedFromHrHiring,
  isKraftshalaEmployee,
  KRAFTSHALA_CONSTANTS,
  KRAFTSHALA_ROLE,
  parseKraftshalaBulkInput,
} from './kraftshala';
import { buildHiringRecords } from './db/hiring';
import { computeHiringAnalytics } from './hiringMetrics';
import { generateSalaryReport } from './payroll';
import { DEFAULT_LEAD_FILTERS, filterAndSortLeads } from './leadFilters';
import { Employee, Lead } from '@/types';

function makeEmployee(overrides: Partial<Employee> & { id: string; name: string }): Employee {
  return {
    id: overrides.id,
    name: overrides.name,
    role: overrides.role || 'Sales Executive',
    email: overrides.email || `${overrides.id}@example.com`,
    startDate: overrides.startDate || '2026-12-01',
    baseSalary: overrides.baseSalary ?? 45000,
    probationSalary: overrides.probationSalary ?? 15000,
    commissionRate: overrides.commissionRate ?? 5000,
    target: overrides.target ?? 5,
    probationDuration: overrides.probationDuration ?? 1,
    isProbation: overrides.isProbation ?? false,
    failedMonths: overrides.failedMonths ?? 0,
    penalty: overrides.penalty ?? 0,
    sessionVersion: overrides.sessionVersion ?? 1,
    customFields: overrides.customFields || {},
    managerId: overrides.managerId ?? null,
    lastLogin: overrides.lastLogin,
  };
}

function makeLead(overrides: Partial<Lead> & { leadId: string; employeeId: string }): Lead {
  return {
    leadId: overrides.leadId,
    employeeId: overrides.employeeId,
    closerId: overrides.closerId ?? null,
    date: overrides.date || '2026-12-08',
    status: overrides.status || 'Lead Captured',
    name: overrides.name || 'Test Venue',
    email: overrides.email ?? null,
    phone: overrides.phone !== undefined ? overrides.phone : '+91 9876543210',
    linkedIn: overrides.linkedIn ?? null,
    objections: overrides.objections ?? null,
    nextAction: overrides.nextAction ?? null,
    followUp: overrides.followUp ?? '',
    notes: overrides.notes ?? '',
    createdAt: overrides.createdAt || new Date('2026-12-08T08:00:00.000Z'),
    convertedAt: overrides.convertedAt,
    customFields: overrides.customFields || {},
  };
}

describe('Kraftshala Partner Student Integration', () => {
  it('identifies Kraftshala students and HR hiring exclusions accurately', () => {
    const ksStudent = makeEmployee({
      id: 'ks-1',
      name: 'Aarav Kraftshala',
      role: KRAFTSHALA_ROLE,
      baseSalary: 0,
      probationSalary: 0,
      commissionRate: 10,
      probationDuration: 0,
      customFields: {
        partnerOrg: 'Kraftshala',
        isPartnerStudent: true,
        excludeFromHrHiring: true,
        cohortName: 'Kraftshala Dec 2026',
      },
    });

    const convertedStudent = makeEmployee({
      id: 'ks-2',
      name: 'Diya Converted',
      role: 'Part-Time Sales Executive',
      baseSalary: 18000,
      probationSalary: 6000,
      customFields: {
        isPartnerStudent: false,
        excludeFromHrHiring: true,
        convertedFromPartner: 'Kraftshala',
        convertedFromCohort: 'Kraftshala Dec 2026',
      },
    });

    const regularHire = makeEmployee({
      id: 'exec-1',
      name: 'Regular Hire',
      role: 'Sales Executive',
    });

    expect(isKraftshalaEmployee(ksStudent)).toBe(true);
    expect(isExcludedFromHrHiring(ksStudent)).toBe(true);

    // Converted student is no longer a Kraftshala Student, but MUST remain excluded from HR hires
    expect(isKraftshalaEmployee(convertedStudent)).toBe(false);
    expect(isExcludedFromHrHiring(convertedStudent)).toBe(true);

    expect(isKraftshalaEmployee(regularHire)).toBe(false);
    expect(isExcludedFromHrHiring(regularHire)).toBe(false);
  });

  it('strictly excludes Kraftshala students (and converted students) from HR hiring counts', () => {
    const hrUser = makeEmployee({ id: 'hr-1', name: 'HR Lead', role: 'HR' });
    const regularHire = makeEmployee({
      id: 'emp-regular',
      name: 'Regular Exec',
      role: 'Part-Time Sales Executive',
      startDate: '2026-12-05',
    });
    const ksStudentAddedByHr = makeEmployee({
      id: 'ks-hr',
      name: 'Student Added By HR',
      role: KRAFTSHALA_ROLE,
      startDate: '2026-12-06',
      baseSalary: 0,
      commissionRate: 10,
      customFields: {
        partnerOrg: 'Kraftshala',
        isPartnerStudent: true,
        excludeFromHrHiring: true,
        cohortName: 'Kraftshala Dec 2026',
      },
    });
    const ksStudentNoAuditLog = makeEmployee({
      id: 'ks-backfill',
      name: 'Backfill Student',
      role: KRAFTSHALA_ROLE,
      startDate: '2026-12-07',
      baseSalary: 0,
      commissionRate: 10,
    });
    const convertedKsStudent = makeEmployee({
      id: 'ks-converted',
      name: 'Promoted Student',
      role: 'Sales Executive',
      startDate: '2026-12-08',
      customFields: {
        isPartnerStudent: false,
        excludeFromHrHiring: true,
        convertedFromPartner: 'Kraftshala',
      },
    });

    const auditLogs = [
      {
        id: 'log-1',
        employeeId: 'hr-1',
        action: 'CREATE_EMPLOYEE',
        details: JSON.stringify({
          employeeId: 'emp-regular',
          name: 'Regular Exec',
          role: 'Part-Time Sales Executive',
          hiredByName: 'HR Lead',
          hiredByRole: 'HR',
        }),
        timestamp: new Date('2026-12-05T06:00:00.000Z'),
      },
      {
        id: 'log-2',
        employeeId: 'hr-1',
        action: 'CREATE_EMPLOYEE',
        details: JSON.stringify({
          employeeId: 'ks-hr',
          name: 'Student Added By HR',
          role: KRAFTSHALA_ROLE,
          hiredByName: 'HR Lead',
          hiredByRole: 'HR',
          excludeFromHrHiring: true,
          isPartnerStudent: true,
          partnerOrg: 'Kraftshala',
        }),
        timestamp: new Date('2026-12-06T06:00:00.000Z'),
      },
      {
        id: 'log-3',
        employeeId: 'hr-1',
        action: 'CREATE_EMPLOYEE',
        details: JSON.stringify({
          employeeId: 'ks-offboarded',
          name: 'Offboarded Kraftshala Student',
          role: KRAFTSHALA_ROLE,
          hiredByName: 'HR Lead',
          hiredByRole: 'HR',
        }),
        timestamp: new Date('2026-12-06T09:00:00.000Z'),
      },
    ];

    const records = buildHiringRecords(auditLogs, [
      hrUser,
      regularHire,
      ksStudentAddedByHr,
      ksStudentNoAuditLog,
      convertedKsStudent,
    ]);

    const ids = records.map((r) => r.hiredEmployeeId);
    expect(ids).toContain('emp-regular');
    expect(ids).not.toContain('ks-hr');
    expect(ids).not.toContain('ks-backfill');
    expect(ids).not.toContain('ks-offboarded');
    expect(ids).not.toContain('ks-converted');
    expect(records.filter((r) => r.isHrHire).map((r) => r.hiredEmployeeId)).toEqual(['emp-regular']);

    const hrAnalytics = computeHiringAnalytics(
      records,
      'hr',
      new Date('2026-12-10T06:00:00.000Z')
    );
    expect(hrAnalytics.monthly.count).toBe(1);
    expect(hrAnalytics.monthly.target).toBe(30);
  });

  it('computes 4-week (28-day) project dates and sprint progress accurately', () => {
    expect(KRAFTSHALA_CONSTANTS.DEFAULT_DURATION_WEEKS).toBe(4);
    expect(KRAFTSHALA_CONSTANTS.DEFAULT_DURATION_DAYS).toBe(28);
    expect(addDaysToIstDateKey('2026-12-01', 28)).toBe('2026-12-29');

    const student = makeEmployee({
      id: 'ks-sprint',
      name: 'Sprint Student',
      role: KRAFTSHALA_ROLE,
      startDate: '2026-12-01',
      customFields: {
        cohortName: 'Batch Dec 2026',
        projectStartDate: '2026-12-01',
      },
    });

    const meta = getKraftshalaMeta(student);
    expect(meta.projectStartDate).toBe('2026-12-01');
    expect(meta.projectEndDate).toBe('2026-12-29');
    expect(meta.durationWeeks).toBe(4);

    const midSprint = computeKraftshalaSprintProgress('2026-12-01', '2026-12-29', '2026-12-15');
    expect(midSprint.totalWeeks).toBe(4);
    expect(midSprint.currentWeek).toBe(3);
    expect(midSprint.remainingDays).toBe(14);
    expect(midSprint.isTermElapsed).toBe(false);

    const elapsedSprint = computeKraftshalaSprintProgress('2026-12-01', '2026-12-29', '2027-01-03');
    expect(elapsedSprint.isTermElapsed).toBe(true);
    expect(elapsedSprint.remainingDays).toBe(0);
    expect(elapsedSprint.statusLabel).toContain('Active until offboarded');
  });

  it('calculates ₹0 base + 10% closed sales incentive and honors Closer attribution in payroll', () => {
    const ksStudent = makeEmployee({
      id: 'ks-1',
      name: 'Riya Student',
      role: KRAFTSHALA_ROLE,
      baseSalary: 0,
      probationSalary: 0,
      commissionRate: 10,
      probationDuration: 0,
      customFields: {
        partnerOrg: 'Kraftshala',
        isPartnerStudent: true,
        cohortName: 'Batch Dec 2026',
        projectStartDate: '2026-12-01',
        projectEndDate: '2026-12-29',
      },
    });
    const closer = makeEmployee({
      id: 'closer-1',
      name: 'Vikram Closer',
      role: 'Closer',
      startDate: '2026-12-01',
      baseSalary: 60000,
      probationSalary: 30000,
      commissionRate: 10,
      probationDuration: 2,
    });

    const leads: Lead[] = [
      // Direct student closure: ₹34,999 Net Annual Revenue -> 10% = ₹3,500
      makeLead({
        leadId: 'l-direct',
        employeeId: 'ks-1',
        status: 'Converted',
        convertedAt: '2026-12-09T10:00:00.000Z',
        customFields: { netAnnualRevenue: 34999, cooDemoVerified: true },
      }),
      // Handed off & closed by Closer: ₹20,000 -> Closer gets 100% credit, student gets ₹0
      makeLead({
        leadId: 'l-closer',
        employeeId: 'ks-1',
        closerId: 'closer-1',
        status: 'Converted',
        convertedAt: '2026-12-09T12:00:00.000Z',
        customFields: { netAnnualRevenue: 20000, cooDemoVerified: true },
      }),
      // Open pipeline lead
      makeLead({
        leadId: 'l-open',
        employeeId: 'ks-1',
        status: 'Proposal Sent',
        customFields: { netAnnualRevenue: 14999 },
      }),
    ];

    const comp = calculateKraftshalaCompensation({
      incentivePercent: 10,
      netRevenueClosed: 34999,
      conversions: 1,
    });
    expect(comp.basePayout).toBe(0);
    expect(comp.incentivePayout).toBe(3500);
    expect(comp.totalPayout).toBe(3500);
    expect(comp.willTerminate).toBe(false);

    const reports = generateSalaryReport([ksStudent, closer], leads);
    const ksReport = reports.find((r) => r.employeeId === 'ks-1')!;
    const closerReport = reports.find((r) => r.employeeId === 'closer-1')!;

    expect(ksReport.isKraftshala).toBe(true);
    expect(ksReport.baseSalary).toBe(0);
    expect(ksReport.conversions).toBe(1);
    expect(ksReport.leads).toBe(3);
    expect(ksReport.verifiedDemos).toBe(3); // 2 cooDemoVerified + 1 Proposal Sent
    expect(ksReport.commission).toBe(3500);
    expect(ksReport.totalPayout).toBe(3500);
    expect(ksReport.cohortName).toBe('Batch Dec 2026');

    expect(closerReport.conversions).toBe(1);
    expect(closerReport.commission).toBe(2000);

    // Mentor scorecard should distinguish direct vs closer-assisted conversions
    const scorecard = buildKraftshalaCohortScorecard([ksStudent, closer], leads);
    expect(scorecard).toHaveLength(1);
    expect(scorecard[0].directConversions).toBe(1);
    expect(scorecard[0].closerAssistedConversions).toBe(1);
    expect(scorecard[0].totalSourcedConversions).toBe(2);
    expect(scorecard[0].incentiveEarned).toBe(3500);
    expect(scorecard[0].proposalsSent).toBe(1);
  });

  it('parses CSV/TSV student batches and flags invalid or duplicate rows', () => {
    const raw = [
      'Name, Email, Phone',
      'Aarav Sharma, Aarav.Sharma@gmail.com, +91 98765 43210',
      'Diya Patel\tdiya@kraftshala.com\t9811122334',
      'Duplicate Aarav, aarav.sharma@gmail.com, 9999999999',
      'Invalid Row Without Email, 9876543210',
      'rohan.verma@gmail.com',
    ].join('\n');

    const result = parseKraftshalaBulkInput(raw);
    expect(result.valid).toHaveLength(3);
    expect(result.valid[0]).toEqual({
      name: 'Aarav Sharma',
      email: 'aarav.sharma@gmail.com',
      phone: '+91 98765 43210',
    });
    expect(result.valid[1]).toEqual({
      name: 'Diya Patel',
      email: 'diya@kraftshala.com',
      phone: '9811122334',
    });
    expect(result.valid[2]).toEqual({
      name: 'rohan verma',
      email: 'rohan.verma@gmail.com',
      phone: '',
    });
    expect(result.invalid).toHaveLength(2);
    expect(result.invalid[0].reason).toContain('Duplicate');
    expect(result.invalid[1].reason).toContain('Missing or invalid email');
  });

  it('filters leads by Kraftshala Students (active & archived) vs Core Staff', () => {
    const coreExec = makeEmployee({ id: 'core-1', name: 'Core Exec', role: 'Sales Executive' });
    const ksStudent = makeEmployee({
      id: 'ks-active',
      name: 'Active Student',
      role: KRAFTSHALA_ROLE,
    });
    const employees = [coreExec, ksStudent];

    const leads: Lead[] = [
      makeLead({ leadId: 'lead-core', employeeId: 'core-1', name: 'Core Venue' }),
      makeLead({
        leadId: 'lead-ks-active',
        employeeId: 'ks-active',
        name: 'Active KS Venue',
        customFields: { createdByPartner: 'Kraftshala', createdByCohort: 'Batch Dec 2026' },
      }),
      makeLead({
        leadId: 'lead-ks-former',
        employeeId: 'ks-offboarded-id',
        name: 'Archived KS Venue',
        customFields: {
          createdByName: 'Past Student',
          createdByPartner: 'Kraftshala',
          createdByCohort: 'Batch Nov 2026',
        },
      }),
    ];

    const ksOnly = filterAndSortLeads(
      leads,
      { ...DEFAULT_LEAD_FILTERS, creatorStatus: 'kraftshala' },
      { employees }
    );
    expect(ksOnly.map((l) => l.leadId).sort()).toEqual(['lead-ks-active', 'lead-ks-former']);

    const coreOnly = filterAndSortLeads(
      leads,
      { ...DEFAULT_LEAD_FILTERS, creatorStatus: 'core_staff' },
      { employees }
    );
    expect(coreOnly.map((l) => l.leadId)).toEqual(['lead-core']);
  });
});

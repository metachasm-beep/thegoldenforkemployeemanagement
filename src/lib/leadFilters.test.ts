import {
  countActiveLeadFilters,
  DEFAULT_LEAD_FILTERS,
  filterAndSortLeads,
  LeadFilterState,
} from './leadFilters';
import { Employee, Lead } from '@/types';

function makeEmp(id: string, name: string, role = 'Sales Executive'): Employee {
  return {
    id,
    name,
    role,
    email: `${id}@example.com`,
    baseSalary: 45000,
    commissionRate: 5000,
    target: 5,
    probationDuration: 1,
    isProbation: false,
    failedMonths: 0,
    penalty: 0,
    sessionVersion: 1,
  };
}

function makeLead(overrides: Partial<Lead> & { leadId: string }): Lead {
  return {
    leadId: overrides.leadId,
    employeeId: overrides.employeeId || 'emp-1',
    closerId: overrides.closerId ?? null,
    date: overrides.date || '2026-12-08',
    status: overrides.status || 'Lead Captured',
    name: overrides.name || 'Venue',
    email: overrides.email !== undefined ? overrides.email : null,
    phone: overrides.phone !== undefined ? overrides.phone : '+91 9876543210',
    linkedIn: overrides.linkedIn ?? null,
    objections: overrides.objections ?? null,
    nextAction: overrides.nextAction ?? null,
    followUp: overrides.followUp ?? '',
    notes: overrides.notes ?? '',
    createdAt: overrides.createdAt || new Date('2026-12-08T10:00:00.000Z'),
    customFields: overrides.customFields || {},
  };
}

describe('Lead Filter & Default Descending Logged-At Sort Engine', () => {
  const employees = [
    makeEmp('emp-1', 'Active Setter', 'Sales Executive'),
    makeEmp('closer-1', 'Star Closer', 'Closer'),
  ];
  const now = new Date('2026-12-08T12:00:00.000Z'); // 2026-12-08 17:30 IST

  const leads: Lead[] = [
    makeLead({
      leadId: 'oldest',
      name: 'Old Cafe',
      employeeId: 'former-1',
      status: 'Lead Captured',
      phone: null,
      followUp: '2026-12-01', // overdue
      createdAt: new Date('2026-11-20T06:00:00.000Z'),
      customFields: {
        createdByName: 'Former Exec',
        pricingRegion: 'europe',
        netAnnualRevenue: 11999,
        subscribedModules: ['CORE_POS_11999'],
      },
    }),
    makeLead({
      leadId: 'middle',
      name: 'Mid Hotel',
      employeeId: 'emp-1',
      closerId: 'closer-1',
      status: 'Proposal Sent',
      phone: '+91 9999999999',
      email: 'hotel@example.com',
      followUp: '2026-12-08', // due today IST
      createdAt: new Date('2026-12-05T06:00:00.000Z'),
      customFields: {
        cooDemoVerified: true,
        freeTrialEnrolled: true,
        pricingRegion: 'india',
        billingModel: 'annual_modular',
        netAnnualRevenue: 34999,
        subscribedModules: ['ALL_IN_ONE_34999'],
      },
    }),
    makeLead({
      leadId: 'newest',
      name: 'Brand New Bistro',
      employeeId: 'emp-1',
      status: 'Converted',
      phone: '+91 8888888888',
      createdAt: new Date('2026-12-08T09:00:00.000Z'),
      customFields: {
        pricingRegion: 'india',
        netAnnualRevenue: 23998,
        subscribedModules: ['CORE_POS_11999', 'HOTEL_PMS_14999'],
      },
    }),
  ];

  it('sorts by Logged At descending (newest first) by default', () => {
    expect(DEFAULT_LEAD_FILTERS.sortBy).toBe('createdAt_desc');
    const result = filterAndSortLeads(leads, DEFAULT_LEAD_FILTERS, { employees, now });
    expect(result.map((l) => l.leadId)).toEqual(['newest', 'middle', 'oldest']);
  });

  it('filters by stage, closer, former creator, overdue follow-up, contact completeness, and modular pricing', () => {
    const formerOverdue = filterAndSortLeads(
      leads,
      {
        ...DEFAULT_LEAD_FILTERS,
        creatorStatus: 'former',
        followUpStatus: 'overdue',
        contactFilter: 'missing_phone',
        pricingRegion: 'europe',
      },
      { employees, now }
    );
    expect(formerOverdue.map((l) => l.leadId)).toEqual(['oldest']);

    const closerVerifiedSuite = filterAndSortLeads(
      leads,
      {
        ...DEFAULT_LEAD_FILTERS,
        stages: ['Proposal Sent'],
        closerFilter: 'closer-1',
        demoStatus: 'coo_verified',
        moduleCode: 'ALL_IN_ONE_34999',
        minRevenue: '30000',
      },
      { employees, now }
    );
    expect(closerVerifiedSuite.map((l) => l.leadId)).toEqual(['middle']);

    const todayOnly = filterAndSortLeads(
      leads,
      { ...DEFAULT_LEAD_FILTERS, datePreset: 'today' },
      { employees, now }
    );
    expect(todayOnly.map((l) => l.leadId)).toEqual(['newest']);
  });

  it('counts active filters accurately', () => {
    expect(countActiveLeadFilters(DEFAULT_LEAD_FILTERS)).toBe(0);
    const custom: LeadFilterState = {
      ...DEFAULT_LEAD_FILTERS,
      stages: ['Proposal Sent'],
      closerFilter: 'unassigned',
      datePreset: 'last_7d',
      hasPricingOnly: true,
    };
    expect(countActiveLeadFilters(custom)).toBe(4);
  });
});

import {
  DEFAULT_HR_CANDIDATE_FILTERS,
  DEFAULT_HR_INTERVIEW_FILTERS,
  computeHrRecruitmentAnalytics,
  computeOverallScore,
  filterAndSortHrCandidates,
  filterAndSortHrInterviews,
  findDuplicateCandidates,
  flattenCandidateInterviews,
  normalizePhoneDigits,
} from './hrRecruitment';
import { Employee, HrCandidateRecord, HrInterviewRecord, Lead } from '@/types';

const nowRef = new Date('2026-12-08T12:00:00.000Z'); // 2026-12-08 17:30 IST

const employees: Employee[] = [
  {
    id: 'hr-1',
    name: 'Ananya HR',
    role: 'HR',
    email: 'ananya@metachasm.com',
    baseSalary: 35000,
    commissionRate: 0,
    target: 30,
    probationDuration: 1,
    isProbation: false,
    failedMonths: 0,
    penalty: 0,
    sessionVersion: 1,
  },
  {
    id: 'emp-new-1',
    name: 'Rohan Sales',
    role: 'Sales Executive',
    email: 'rohan@metachasm.com',
    baseSalary: 45000,
    commissionRate: 5000,
    target: 5,
    probationDuration: 1,
    isProbation: false,
    failedMonths: 0,
    penalty: 0,
    sessionVersion: 1,
  },
];

function makeInterview(overrides: Partial<HrInterviewRecord> = {}): HrInterviewRecord {
  return {
    id: overrides.id || 'iv-1',
    candidateId: overrides.candidateId || 'cand-1',
    interviewerId: overrides.interviewerId || 'hr-1',
    roundNumber: overrides.roundNumber ?? 1,
    roundType: overrides.roundType || 'HR_SCREENING',
    mode: overrides.mode || 'VIDEO_MEET',
    interviewDateIST: overrides.interviewDateIST || '2026-12-08',
    scheduledAt: overrides.scheduledAt || '2026-12-08T09:00:00.000Z',
    conductedAt: overrides.conductedAt ?? '2026-12-08T09:30:00.000Z',
    durationMinutes: overrides.durationMinutes ?? 25,
    outcome: overrides.outcome || 'STRONG_HIRE',
    communicationScore: overrides.communicationScore ?? 5,
    salesAptitudeScore: overrides.salesAptitudeScore ?? 4,
    experienceScore: overrides.experienceScore ?? 4,
    attitudeScore: overrides.attitudeScore ?? 5,
    overallRating: overrides.overallRating ?? 4.5,
    strengths: overrides.strengths || 'Strong objection handling',
    concerns: overrides.concerns || '',
    summaryNotes: overrides.summaryNotes || 'Great fit',
    recordingOrDocUrl: overrides.recordingOrDocUrl ?? null,
    managerComment: overrides.managerComment ?? null,
    managerCommentedById: overrides.managerCommentedById ?? null,
    managerCommentedAt: overrides.managerCommentedAt ?? null,
    createdAt: overrides.createdAt || '2026-12-08T09:30:00.000Z',
    updatedAt: overrides.updatedAt || '2026-12-08T09:30:00.000Z',
  };
}

function makeCandidate(overrides: Partial<HrCandidateRecord> = {}): HrCandidateRecord {
  return {
    id: overrides.id || 'cand-1',
    fullName: overrides.fullName || 'Rohan Sales',
    email: overrides.email !== undefined ? overrides.email : 'rohan@metachasm.com',
    phone: overrides.phone || '+91 98765 43210',
    city: overrides.city ?? 'Bengaluru',
    linkedinUrl: overrides.linkedinUrl ?? null,
    resumeUrl: overrides.resumeUrl ?? null,
    roleApplied: overrides.roleApplied || 'Sales Executive',
    source: overrides.source || 'Naukri',
    referredByEmployeeId: overrides.referredByEmployeeId ?? null,
    experienceYears: overrides.experienceYears ?? 2,
    currentCompany: overrides.currentCompany ?? 'FoodTech Co',
    currentCtcMonthly: overrides.currentCtcMonthly ?? 30000,
    expectedCtcMonthly: overrides.expectedCtcMonthly ?? 45000,
    offeredCtcMonthly: overrides.offeredCtcMonthly ?? 45000,
    noticePeriodDays: overrides.noticePeriodDays ?? 0,
    stage: overrides.stage || 'ONBOARDED',
    rejectionReason: overrides.rejectionReason ?? null,
    offerExtendedAt: overrides.offerExtendedAt ?? '2026-12-07T10:00:00.000Z',
    expectedJoiningDate: overrides.expectedJoiningDate ?? '2026-12-08',
    hiredAt: overrides.hiredAt ?? '2026-12-08T10:00:00.000Z',
    hiredDateIST: overrides.hiredDateIST ?? '2026-12-08',
    joiningStatus: overrides.joiningStatus ?? 'JOINED',
    onboardedEmployeeId:
      overrides.onboardedEmployeeId !== undefined ? overrides.onboardedEmployeeId : 'emp-new-1',
    ownerHrId: overrides.ownerHrId || 'hr-1',
    hiredById: overrides.hiredById ?? 'hr-1',
    nextFollowUpDate: overrides.nextFollowUpDate ?? null,
    tags: overrides.tags || [],
    notes: overrides.notes || '',
    managerReviewStatus: overrides.managerReviewStatus || 'APPROVED',
    managerFeedback: overrides.managerFeedback ?? null,
    managerReviewedById: overrides.managerReviewedById ?? null,
    managerReviewedAt: overrides.managerReviewedAt ?? null,
    createdAt: overrides.createdAt || '2026-12-08T08:00:00.000Z',
    updatedAt: overrides.updatedAt || '2026-12-08T10:00:00.000Z',
    interviews: overrides.interviews || [makeInterview()],
  };
}

describe('hrRecruitment engine', () => {
  test('computeOverallScore averages valid 1-5 rubric scores', () => {
    expect(
      computeOverallScore({
        communicationScore: 5,
        salesAptitudeScore: 4,
        experienceScore: 4,
        attitudeScore: 5,
      })
    ).toBe(4.5);
    expect(computeOverallScore({ communicationScore: null, salesAptitudeScore: 3 })).toBe(3);
    expect(computeOverallScore({})).toBeNull();
  });

  test('normalizePhoneDigits and findDuplicateCandidates detect prior interviewees across formats', () => {
    expect(normalizePhoneDigits('+91 98765-43210')).toBe('9876543210');
    const list = [makeCandidate()];
    expect(findDuplicateCandidates(list, '9876543210', '')).toHaveLength(1);
    expect(findDuplicateCandidates(list, '0000000000', 'ROHAN@METACHASM.COM')).toHaveLength(1);
    expect(findDuplicateCandidates(list, '9999999999', 'other@x.com')).toHaveLength(0);
  });

  test('computeHrRecruitmentAnalytics calculates funnel, source ROI, recruiter quality-of-hire, and 30/mo aim', () => {
    const c1 = makeCandidate();
    const c2 = makeCandidate({
      id: 'cand-2',
      fullName: 'Vikram Closer',
      phone: '9123456789',
      email: 'vikram@example.com',
      roleApplied: 'Closer',
      source: 'LinkedIn',
      stage: 'HIRED',
      onboardedEmployeeId: null,
      hiredDateIST: '2026-12-07',
      hiredAt: '2026-12-07T10:00:00.000Z',
      managerReviewStatus: 'NEEDS_REVIEW',
      interviews: [
        makeInterview({
          id: 'iv-2',
          candidateId: 'cand-2',
          interviewDateIST: '2026-12-07',
          outcome: 'HIRE',
          overallRating: 4.0,
        }),
      ],
    });
    const c3 = makeCandidate({
      id: 'cand-3',
      fullName: 'Neha NoShow',
      phone: '9000011111',
      email: 'neha@example.com',
      source: 'Naukri',
      stage: 'NO_SHOW',
      rejectionReason: 'NO_SHOW',
      hiredDateIST: null,
      hiredAt: null,
      onboardedEmployeeId: null,
      interviews: [
        makeInterview({
          id: 'iv-3',
          candidateId: 'cand-3',
          interviewDateIST: '2026-12-08',
          outcome: 'NO_SHOW',
          overallRating: null,
        }),
      ],
    });

    const sampleLeads: Lead[] = [
      {
        leadId: 'l-1',
        employeeId: 'emp-new-1',
        date: '2026-12-08',
        status: 'Converted',
        name: 'Spice Bistro',
        email: null,
        phone: '9999999999',
        linkedIn: null,
        objections: null,
        nextAction: null,
        followUp: '',
        notes: '',
        createdAt: nowRef,
      },
    ];

    const analytics = computeHrRecruitmentAnalytics({
      candidates: [c1, c2, c3],
      employees,
      leads: sampleLeads,
      now: nowRef,
    });

    expect(analytics.interviews.today).toBe(2);
    expect(analytics.interviews.month).toBe(3);
    expect(analytics.interviews.noShowsMonth).toBe(1);
    expect(analytics.hires.month).toBe(2);
    expect(analytics.hires.monthlyAim).toBe(30);
    expect(analytics.hires.pendingOnboardingCount).toBe(1);
    expect(analytics.hires.onboardedCount).toBe(1);
    expect(analytics.alerts.awaitingManagerReviewCount).toBe(1);
    expect(analytics.sourceBreakdown.find((s) => s.source === 'Naukri')?.candidates).toBe(2);
    expect(analytics.rejectionBreakdown[0].reason).toBe('NO_SHOW');

    const hrStats = analytics.recruiters.find((r) => r.employeeId === 'hr-1')!;
    expect(hrStats.hiresMonth).toBe(2);
    expect(hrStats.activeRetainedHires).toBe(1);
    expect(hrStats.hiresGeneratedLeads).toBe(1);
    expect(hrStats.hiresConversions).toBe(1);
  });

  test('filterAndSortHrCandidates and filterAndSortHrInterviews default to newest first and apply filters', () => {
    const older = makeCandidate({
      id: 'cand-old',
      fullName: 'Aarav Old',
      roleApplied: 'Closer',
      stage: 'REJECTED',
      createdAt: '2026-12-01T08:00:00.000Z',
      interviews: [
        makeInterview({
          id: 'iv-old',
          candidateId: 'cand-old',
          interviewDateIST: '2026-12-01',
          outcome: 'REJECT',
          overallRating: 2.0,
        }),
      ],
    });
    const newer = makeCandidate({
      id: 'cand-new',
      fullName: 'Zara New',
      roleApplied: 'Sales Executive',
      stage: 'HIRED',
      onboardedEmployeeId: null,
      createdAt: '2026-12-08T10:00:00.000Z',
      interviews: [
        makeInterview({
          id: 'iv-new',
          candidateId: 'cand-new',
          interviewDateIST: '2026-12-08',
          outcome: 'STRONG_HIRE',
          overallRating: 4.8,
        }),
      ],
    });

    const sortedCands = filterAndSortHrCandidates(
      [older, newer],
      DEFAULT_HR_CANDIDATE_FILTERS,
      employees,
      nowRef
    );
    expect(sortedCands.map((c) => c.id)).toEqual(['cand-new', 'cand-old']);

    const pendingOnboard = filterAndSortHrCandidates(
      [older, newer],
      { ...DEFAULT_HR_CANDIDATE_FILTERS, onboardingFilter: 'pending_onboarding' },
      employees,
      nowRef
    );
    expect(pendingOnboard.map((c) => c.id)).toEqual(['cand-new']);

    const rows = flattenCandidateInterviews([older, newer]);
    const sortedIvs = filterAndSortHrInterviews(
      rows,
      DEFAULT_HR_INTERVIEW_FILTERS,
      employees,
      nowRef
    );
    expect(sortedIvs.map((i) => i.id)).toEqual(['iv-new', 'iv-old']);

    const strongOnly = filterAndSortHrInterviews(
      rows,
      { ...DEFAULT_HR_INTERVIEW_FILTERS, outcome: 'STRONG_HIRE', minRating: '4.5' },
      employees,
      nowRef
    );
    expect(strongOnly.map((i) => i.id)).toEqual(['iv-new']);
  });
});

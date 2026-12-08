import {
  DEFAULT_HR_CANDIDATE_FILTERS,
  DEFAULT_HR_INTERVIEW_FILTERS,
  canHrOnboardCandidate,
  computeCandidateKycProgress,
  computeHrDailyEodSnapshot,
  computeHrRecruitmentAnalytics,
  computeOverallScore,
  filterAndSortHrCandidates,
  filterAndSortHrInterviews,
  findDuplicateCandidates,
  flattenCandidateInterviews,
  getHrEodDeadlineUtc,
  normalizePhoneDigits,
} from './hrRecruitment';
import { buildHrReminderTemplates } from './hrReminders';
import { getInterviewScriptForRole } from './hrInterviewScripts';
import { Employee, HrCandidateRecord, HrChannelSpendRecord, HrInterviewRecord, Lead } from '@/types';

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
    panNumber: overrides.panNumber ?? null,
    aadhaarNumber: overrides.aadhaarNumber ?? null,
    bankAccountSummary: overrides.bankAccountSummary ?? null,
    signedAgreementUrl: overrides.signedAgreementUrl ?? null,
    kycPanVerified: overrides.kycPanVerified ?? false,
    kycAadhaarVerified: overrides.kycAadhaarVerified ?? false,
    kycBankVerified: overrides.kycBankVerified ?? false,
    kycAgreementSigned: overrides.kycAgreementSigned ?? false,
    kycInductionDone: overrides.kycInductionDone ?? false,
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

  test('Feature 3: enforces Manager/COO pre-hire approval gate for Closer & Team Lead but allows Sales Execs', () => {
    const closerUnapproved = makeCandidate({
      roleApplied: 'Closer',
      onboardedEmployeeId: null,
      managerReviewStatus: 'NONE',
    });
    expect(canHrOnboardCandidate(closerUnapproved, 'HR').allowed).toBe(false);
    expect(canHrOnboardCandidate(closerUnapproved, 'HR').needsManagerApproval).toBe(true);
    expect(canHrOnboardCandidate(closerUnapproved, 'Manager').allowed).toBe(true);
    expect(canHrOnboardCandidate(closerUnapproved, 'COO').allowed).toBe(true);

    const closerApproved = { ...closerUnapproved, managerReviewStatus: 'APPROVED' };
    expect(canHrOnboardCandidate(closerApproved, 'HR').allowed).toBe(true);

    const salesExecUnapproved = makeCandidate({
      roleApplied: 'Sales Executive',
      onboardedEmployeeId: null,
      managerReviewStatus: 'NONE',
    });
    expect(canHrOnboardCandidate(salesExecUnapproved, 'HR').allowed).toBe(true);
  });

  test('Feature 4 & 5 & 7: KYC progress, WhatsApp/Email reminders, and role-specific scripts work cleanly', () => {
    const c = makeCandidate({
      roleApplied: 'Closer',
      kycPanVerified: true,
      kycAadhaarVerified: true,
      kycBankVerified: true,
    });
    const kyc = computeCandidateKycProgress(c);
    expect(kyc.completed).toBe(3);
    expect(kyc.total).toBe(5);
    expect(kyc.percent).toBe(60);
    expect(kyc.missing).toEqual(['Signed Agreement', 'Induction Done']);

    const reminders = buildHrReminderTemplates({ candidate: c, hrName: 'Ananya HR' });
    expect(reminders).toHaveLength(5);
    expect(reminders[0].whatsappUrl).toContain('https://wa.me/919876543210?text=');
    expect(reminders[0].mailtoUrl).toContain('mailto:rohan%40metachasm.com');

    const closerScript = getInterviewScriptForRole('Closer');
    expect(closerScript.role).toBe('Closer');
    expect(closerScript.questions.length).toBeGreaterThanOrEqual(3);
    expect(closerScript.roleplayPrompt.objectionToThrow).toContain('18% GST');
  });

  test('Feature 1 & 6: HR EOD snapshot shortfall/deadline, 30/60/90-day probation survival, and Cost-Per-Hire', () => {
    // 2026-12-08 21:00 IST == 2026-12-08T15:30:00.000Z
    expect(getHrEodDeadlineUtc('2026-12-08').toISOString()).toBe('2026-12-08T15:30:00.000Z');

    const cToday = makeCandidate({
      id: 'cand-today',
      stage: 'HIRED',
      onboardedEmployeeId: null,
      expectedJoiningDate: '2026-12-09',
      hiredDateIST: '2026-12-08',
      interviews: [
        makeInterview({ id: 'iv-a', interviewDateIST: '2026-12-08', outcome: 'HIRE' }),
        makeInterview({ id: 'iv-b', interviewDateIST: '2026-12-08', outcome: 'NO_SHOW' }),
      ],
    });
    const snap = computeHrDailyEodSnapshot({
      candidates: [cToday],
      hrEmployeeId: 'hr-1',
      dateKeyIST: '2026-12-08',
      dailyTarget: 8,
    });
    expect(snap.interviewsConductedCount).toBe(1);
    expect(snap.noShowsCount).toBe(1);
    expect(snap.shortfallCount).toBe(7);
    expect(snap.hiresClosedCount).toBe(1);
    expect(snap.expectedJoinersTomorrow).toBe(1);

    // 45-day old retained employee + 75-day old offboarded employee + Naukri spend
    const veteranRetained = makeCandidate({
      id: 'cand-vet-1',
      source: 'Naukri',
      stage: 'ONBOARDED',
      onboardedEmployeeId: 'emp-new-1',
      hiredDateIST: '2026-10-20', // 49 days before 2026-12-08 -> eligible for 30d cohort
    });
    const veteranChurned = makeCandidate({
      id: 'cand-vet-2',
      source: 'Naukri',
      stage: 'ONBOARDED',
      onboardedEmployeeId: 'emp-gone-999', // not in active employees -> churned
      hiredDateIST: '2026-09-01', // 98 days before 2026-12-08 -> eligible for 30/60/90 cohorts
    });
    const spends: HrChannelSpendRecord[] = [
      {
        id: 'sp-1',
        month: '2026-12',
        source: 'Naukri',
        amountInr: 12000,
        notes: 'Resdex + listings',
        loggedById: 'hr-1',
        createdAt: '2026-12-01T00:00:00.000Z',
        updatedAt: '2026-12-01T00:00:00.000Z',
      },
    ];

    const analytics = computeHrRecruitmentAnalytics({
      candidates: [veteranRetained, veteranChurned],
      employees,
      channelSpends: spends,
      now: nowRef,
    });

    expect(analytics.probationSurvival.day30.eligible).toBe(2);
    expect(analytics.probationSurvival.day30.retained).toBe(1);
    expect(analytics.probationSurvival.day30.survivalPct).toBe(50);
    expect(analytics.probationSurvival.day60.eligible).toBe(1);
    expect(analytics.probationSurvival.day60.retained).toBe(0);
    expect(analytics.probationSurvival.day90.eligible).toBe(1);

    expect(analytics.costPerHire.totalSpendInr).toBe(12000);
    expect(analytics.costPerHire.overallCostPerHire).toBe(6000); // 12,000 / 2 hires
    expect(analytics.costPerHire.costPerRetainedHire).toBe(12000); // 12,000 / 1 retained
    const naukriRow = analytics.sourceBreakdown.find((s) => s.source === 'Naukri')!;
    expect(naukriRow.totalSpendInr).toBe(12000);
    expect(naukriRow.costPerHire).toBe(6000);
  });
});

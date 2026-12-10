export type EmployeeRole =
  | 'Manager'
  | 'COO'
  | 'Team Lead'
  | 'Sales Executive'
  | 'Part-Time Sales Executive'
  | 'Kraftshala Student'
  | 'Closer'
  | 'HR';

export type Employee = {
  id: string;
  name: string;
  role: string;
  email: string;
  startDate?: string;
  baseSalary: number;
  probationSalary?: number;
  commissionRate: number;
  target: number;
  managerId?: string;
  probationDuration: number;
  isProbation: boolean;
  failedMonths: number;
  penalty: number;
  sessionVersion: number;
  avatarUrl?: string | null;
  panNumber?: string | null;
  aadhaarNumber?: string | null;
  lastLogin?: string | null;
  customFields?: Record<string, any>;
};

export type CustomFieldDefinition = {
  id: string;
  entityType: 'LEAD' | 'EMPLOYEE';
  name: string;
  label: string;
  type: 'text' | 'number' | 'date' | 'select';
  options?: string | null;
  required: boolean;
};

export type Lead = {
  leadId: string;
  employeeId: string;
  closerId?: string | null;
  date: string;
  status: string;
  name: string;
  email: string | null;
  phone: string | null;
  linkedIn: string | null;
  objections: string | null;
  nextAction: string | null;
  followUp: string;
  notes: string;
  createdAt: Date;
  convertedAt?: Date;
  customFields?: Record<string, any>;
};

export type Expense = {
  expenseId: string;
  employeeId: string;
  date: string;
  amount: number;
  description: string;
  status: string;
};

export type PTO = {
  ptoId: string;
  employeeId: string;
  startDate: string;
  endDate: string;
  status: string;
};

export type SalaryReport = {
  employeeId: string;
  employeeName: string;
  role?: string;
  isPartTime?: boolean;
  isCloser?: boolean;
  isKraftshala?: boolean;
  kraftshalaIncentivePercent?: number;
  cohortName?: string | null;
  partnerOrg?: string | null;
  projectStartDate?: string | null;
  projectEndDate?: string | null;
  closerIncentivePercent?: number;
  isProbationPeriod?: boolean;
  probationDuration?: number;
  avatarUrl?: string | null;
  target: number;
  conversions: number;
  leads: number;
  verifiedDemos?: number;
  demoQuota?: number;
  netRevenueThisMonth?: number;
  netRevenueQuota?: number;
  cumulativeNetRevenue?: number;
  tierStatusLabel?: string;
  baseSalary: number;
  commission: number;
  grossPayout: number;
  tdsDeduction: number;
  totalPayout: number;
  panNumber?: string | null;
  aadhaarNumber?: string | null;
  invoiceId?: string | null;
  willTerminate?: boolean;
};

export type CloserDisposition =
  | 'UNWORKED'
  | 'CALL_ATTEMPTED'
  | 'CONNECTED'
  | 'DEMO_SCHEDULED'
  | 'PROPOSAL_SENT'
  | 'FOLLOW_UP'
  | 'PENDING_VERIFICATION'
  | 'CLOSED_WON'
  | 'CLOSED_LOST'
  | 'UNRESPONSIVE'
  | 'RECYCLED';

export type CloserLeadAssignmentRecord = {
  id: string;
  leadId: string;
  closerId: string;
  assignedById: string;
  batchDate: string; // YYYY-MM-DD IST
  slotNumber: number;
  cooBriefingNote?: string | null;
  disposition: CloserDisposition | string;
  callAttempts: number;
  closerNotes: string;
  nextFollowUpDate?: string | null;
  assignedAt: string;
  firstTouchedAt?: string | null;
  lastWorkedAt?: string | null;
  closedAt?: string | null;
  isRecycled: boolean;
};

export type CloserCooRating = 'EXCEEDS' | 'MEETS' | 'NEEDS_COACHING';

export type CloserDailyReportRecord = {
  id: string;
  closerId: string;
  reportDate: string; // YYYY-MM-DD IST
  deadlineAt: string;
  submittedAt: string;
  isOnTime: boolean;
  assignedCount: number;
  workedCount: number;
  unworkedCount: number;
  connectedCount: number;
  demosCount: number;
  proposalsSentCount: number;
  sentForVerificationCount: number;
  closedWonCount: number;
  lostCount: number;
  netRevenueClosed: number;
  trackedMinutesToday?: number;
  winsSummary: string;
  topObjections: string;
  tomorrowHotClosures: string;
  supportNeededFromCoo: string;
  cooReviewed: boolean;
  cooReviewedById?: string | null;
  cooReviewedAt?: string | null;
  cooRating?: CloserCooRating | string | null;
  cooFeedback?: string | null;
};

export type CloserActivityType =
  | 'DAILY_QUEUE_CALLING'
  | 'CARRYOVER_FOLLOWUP'
  | 'CLOSING_DEMO'
  | 'PROPOSAL_NEGOTIATION'
  | 'EOD_COACHING';

export type CloserWorkSessionRecord = {
  id: string;
  employeeId: string;
  activityType: CloserActivityType | string;
  taskTitle: string;
  notes: string;
  relatedLeadId?: string | null;
  sessionDate: string; // YYYY-MM-DD IST
  startedAt: string;
  lastHeartbeatAt: string;
  endedAt?: string | null;
  durationMinutes: number;
  status: 'ACTIVE' | 'COMPLETED' | 'AUTO_PAUSED_IDLE' | 'FLAGGED_BY_SUPERVISOR' | string;
  verifiedBySupervisor: boolean;
  reviewedById?: string | null;
};

export type AuditLog = {
  id: string;
  employeeId: string;
  action: string;
  details: string;
  timestamp: Date;
};

export type Notification = {
  id: string;
  recipientId: string;
  message: string;
  link?: string | null;
  read: boolean;
  createdAt: Date;
};

export type HrCandidateStage =
  | 'SOURCED'
  | 'SCREENING'
  | 'INTERVIEW_SCHEDULED'
  | 'INTERVIEWED'
  | 'SHORTLISTED'
  | 'OFFER_EXTENDED'
  | 'HIRED'
  | 'ONBOARDED'
  | 'ON_HOLD'
  | 'NO_SHOW'
  | 'REJECTED'
  | 'OFFER_DECLINED';

export type HrInterviewRoundType =
  | 'HR_SCREENING'
  | 'SALES_ROLEPLAY'
  | 'MANAGER_ROUND'
  | 'COO_ROUND'
  | 'FINAL_OFFER';

export type HrInterviewMode =
  | 'PHONE'
  | 'VIDEO_MEET'
  | 'IN_PERSON'
  | 'WHATSAPP_VIDEO';

export type HrInterviewOutcome =
  | 'PENDING'
  | 'STRONG_HIRE'
  | 'HIRE'
  | 'NEXT_ROUND'
  | 'HOLD'
  | 'REJECT'
  | 'NO_SHOW'
  | 'RESCHEDULED';

export type HrManagerReviewStatus = 'NONE' | 'APPROVED' | 'NEEDS_REVIEW' | 'FLAGGED';

export type HrJoiningStatus =
  | 'PENDING_JOINING'
  | 'JOINED'
  | 'NO_SHOW_JOINING'
  | 'DEFERRED';

export type HrInterviewRecord = {
  id: string;
  candidateId: string;
  interviewerId: string;
  roundNumber: number;
  roundType: HrInterviewRoundType | string;
  mode: HrInterviewMode | string;
  interviewDateIST: string;
  scheduledAt: string;
  conductedAt?: string | null;
  durationMinutes: number;
  outcome: HrInterviewOutcome | string;
  communicationScore?: number | null;
  salesAptitudeScore?: number | null;
  experienceScore?: number | null;
  attitudeScore?: number | null;
  overallRating?: number | null;
  strengths: string;
  concerns: string;
  summaryNotes: string;
  recordingOrDocUrl?: string | null;
  managerComment?: string | null;
  managerCommentedById?: string | null;
  managerCommentedAt?: string | null;
  createdAt: string;
  updatedAt: string;
};

export type HrCandidateRecord = {
  id: string;
  fullName: string;
  email?: string | null;
  phone: string;
  city?: string | null;
  linkedinUrl?: string | null;
  resumeUrl?: string | null;
  roleApplied: string;
  source: string;
  referredByEmployeeId?: string | null;
  experienceYears?: number | null;
  currentCompany?: string | null;
  currentCtcMonthly?: number | null;
  expectedCtcMonthly?: number | null;
  offeredCtcMonthly?: number | null;
  noticePeriodDays?: number | null;
  stage: HrCandidateStage | string;
  rejectionReason?: string | null;
  offerExtendedAt?: string | null;
  expectedJoiningDate?: string | null;
  hiredAt?: string | null;
  hiredDateIST?: string | null;
  joiningStatus?: HrJoiningStatus | string | null;
  onboardedEmployeeId?: string | null;
  ownerHrId: string;
  hiredById?: string | null;
  nextFollowUpDate?: string | null;
  tags: string[];
  notes: string;
  managerReviewStatus: HrManagerReviewStatus | string;
  managerFeedback?: string | null;
  managerReviewedById?: string | null;
  managerReviewedAt?: string | null;
  panNumber?: string | null;
  aadhaarNumber?: string | null;
  bankAccountSummary?: string | null;
  signedAgreementUrl?: string | null;
  kycPanVerified: boolean;
  kycAadhaarVerified: boolean;
  kycBankVerified: boolean;
  kycAgreementSigned: boolean;
  kycInductionDone: boolean;
  createdAt: string;
  updatedAt: string;
  interviews: HrInterviewRecord[];
};

export type HrEodManagerRating = 'EXCEEDS' | 'MEETS' | 'NEEDS_COACHING';

export type HrDailyReportRecord = {
  id: string;
  hrEmployeeId: string;
  reportDate: string; // YYYY-MM-DD IST
  deadlineAt: string;
  submittedAt: string;
  isOnTime: boolean;
  interviewsTarget: number;
  interviewsConductedCount: number;
  shortfallCount: number;
  noShowsCount: number;
  callsScreenedCount: number;
  offersExtendedCount: number;
  hiresClosedCount: number;
  tomorrowJoinersConfirmed: number;
  topPipelineWins: string;
  sourcingBlockers: string;
  supportNeededFromManagement: string;
  managerReviewed: boolean;
  managerReviewedById?: string | null;
  managerReviewedAt?: string | null;
  managerRating?: HrEodManagerRating | string | null;
  managerFeedback?: string | null;
};

export type HrChannelSpendRecord = {
  id: string;
  month: string; // YYYY-MM IST
  source: string;
  amountInr: number;
  notes: string;
  loggedById: string;
  createdAt: string;
  updatedAt: string;
};

'use client';

import { useMemo, useState } from 'react';
import {
  Employee,
  HrCandidateRecord,
  HrInterviewRecord,
} from '@/types';
import {
  HR_CANDIDATE_STAGES,
  HR_INTERVIEW_MODES,
  HR_INTERVIEW_OUTCOMES,
  HR_INTERVIEW_ROUNDS,
  HR_JOINING_STATUSES,
  HR_MANAGER_REVIEW_STATUSES,
  HR_RECRUITMENT_ROLES,
  HR_REJECTION_REASONS,
  HR_SOURCES,
  canHrOnboardCandidate,
  computeCandidateKycProgress,
  computeOverallScore,
  findDuplicateCandidates,
  getRoleCompensationDefaults,
  suggestStageFromOutcome,
} from '@/lib/hrRecruitment';
import { getInterviewScriptForRole } from '@/lib/hrInterviewScripts';
import { buildHrReminderTemplates } from '@/lib/hrReminders';
import { downloadCandidateOfferLetterPdf } from '@/lib/hrOfferLetterPdf';
import {
  commentHrInterviewAsManagerAction,
  createCandidateAndInterviewAction,
  deleteHrCandidateAction,
  logHrInterviewAction,
  onboardCandidateToEmployeeAction,
  requestManagerApprovalForCandidateAction,
  reviewHrCandidateAsManagerAction,
  updateHrCandidateAction,
} from '@/services/hrService';
import { toast } from 'sonner';
import {
  X,
  Star,
  Upload,
  AlertTriangle,
  UserPlus,
  CheckCircle2,
  ShieldCheck,
  MessageSquare,
  Calendar,
  Phone,
  Mail,
  MapPin,
  FileText,
  ExternalLink,
  Plus,
  Trash2,
  Loader2,
  Briefcase,
  Sparkles,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Lock,
  FileDown,
  Copy,
  Send,
  ClipboardCheck,
} from 'lucide-react';

function ScorePicker({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number | null;
  onChange: (val: number | null) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-2 bg-gray-50 dark:bg-gray-800/60 px-3 py-2 rounded-xl border border-gray-200/70 dark:border-gray-700/70">
      <span className="text-xs font-semibold text-gray-700 dark:text-gray-300">{label}</span>
      <div className="flex items-center gap-1">
        {[1, 2, 3, 4, 5].map((n) => {
          const active = value !== null && n <= value;
          return (
            <button
              key={n}
              type="button"
              onClick={() => onChange(value === n ? null : n)}
              className={`w-7 h-7 rounded-lg text-xs font-bold transition-all ${
                active
                  ? 'bg-amber-500 text-white shadow-xs'
                  : 'bg-white dark:bg-gray-900 text-gray-400 hover:text-amber-500 border border-gray-200 dark:border-gray-700'
              }`}
              title={`${n} / 5`}
            >
              {n}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ============================================================
// 1. QUICK LOG INTERVIEW / ADD CANDIDATE MODAL
// ============================================================

export function QuickLogInterviewModal({
  open,
  onClose,
  mode: initialMode,
  preselectedCandidate,
  candidates,
  employees,
  todayIST,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  mode: 'new_interview' | 'next_round' | 'new_candidate';
  preselectedCandidate?: HrCandidateRecord | null;
  candidates: HrCandidateRecord[];
  employees: Employee[];
  todayIST: string;
  onSaved: (candidate: HrCandidateRecord) => void;
}) {
  const [entryMode, setEntryMode] = useState<'new_interview' | 'next_round' | 'new_candidate'>(
    preselectedCandidate ? 'next_round' : initialMode
  );
  const [selectedCandidateId, setSelectedCandidateId] = useState<string>(
    preselectedCandidate?.id || ''
  );
  const [candidateSearch, setCandidateSearch] = useState('');

  // New candidate fields
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [city, setCity] = useState('');
  const [roleApplied, setRoleApplied] = useState<string>('Sales Executive');
  const [source, setSource] = useState<string>('Naukri');
  const [referredByEmployeeId, setReferredByEmployeeId] = useState('');
  const [experienceYears, setExperienceYears] = useState('');
  const [currentCompany, setCurrentCompany] = useState('');
  const [expectedCtcMonthly, setExpectedCtcMonthly] = useState('');
  const [offeredCtcMonthly, setOfferedCtcMonthly] = useState('');
  const [noticePeriodDays, setNoticePeriodDays] = useState('0');
  const [resumeUrl, setResumeUrl] = useState('');
  const [linkedinUrl, setLinkedinUrl] = useState('');
  const [candidateNotes, setCandidateNotes] = useState('');
  const [uploadingResume, setUploadingResume] = useState(false);

  // Interview fields
  const [roundType, setRoundType] = useState<string>(
    preselectedCandidate && preselectedCandidate.interviews.length > 0
      ? 'SALES_ROLEPLAY'
      : 'HR_SCREENING'
  );
  const [interviewMode, setInterviewMode] = useState<string>('PHONE');
  const [interviewDateIST, setInterviewDateIST] = useState<string>(todayIST);
  const [durationMinutes, setDurationMinutes] = useState<string>('20');
  const [outcome, setOutcome] = useState<string>('HIRE');
  const [stageOverride, setStageOverride] = useState<string>('');
  const [rejectionReason, setRejectionReason] = useState<string>('');
  const [expectedJoiningDate, setExpectedJoiningDate] = useState<string>('');
  const [nextFollowUpDate, setNextFollowUpDate] = useState<string>('');

  const [commScore, setCommScore] = useState<number | null>(4);
  const [salesScore, setSalesScore] = useState<number | null>(4);
  const [expScore, setExpScore] = useState<number | null>(null);
  const [attScore, setAttScore] = useState<number | null>(4);
  const [strengths, setStrengths] = useState('');
  const [concerns, setConcerns] = useState('');
  const [summaryNotes, setSummaryNotes] = useState('');
  const [showScriptGuide, setShowScriptGuide] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const scriptRole = useMemo(() => {
    if (entryMode === 'next_round') {
      const existing = candidates.find((c) => c.id === selectedCandidateId);
      return existing?.roleApplied || 'Sales Executive';
    }
    return roleApplied || 'Sales Executive';
  }, [entryMode, candidates, selectedCandidateId, roleApplied]);

  const roleScript = useMemo(() => getInterviewScriptForRole(scriptRole), [scriptRole]);

  const duplicates = useMemo(() => {
    if (entryMode === 'next_round') return [];
    if (!phone.trim() && !email.trim()) return [];
    return findDuplicateCandidates(candidates, phone, email);
  }, [candidates, phone, email, entryMode]);

  const filteredCandidateOptions = useMemo(() => {
    const q = candidateSearch.trim().toLowerCase();
    return candidates
      .filter((c) => {
        if (!q) return true;
        return (
          c.fullName.toLowerCase().includes(q) ||
          c.phone.toLowerCase().includes(q) ||
          (c.email || '').toLowerCase().includes(q) ||
          c.roleApplied.toLowerCase().includes(q)
        );
      })
      .slice(0, 50);
  }, [candidates, candidateSearch]);

  const computedScore = useMemo(
    () =>
      computeOverallScore({
        communicationScore: commScore,
        salesAptitudeScore: salesScore,
        experienceScore: expScore,
        attitudeScore: attScore,
      }),
    [commScore, salesScore, expScore, attScore]
  );

  const effectiveStage = useMemo(() => {
    if (stageOverride) return stageOverride;
    if (entryMode === 'new_candidate') return 'SOURCED';
    const existing = candidates.find((c) => c.id === selectedCandidateId);
    return suggestStageFromOutcome(existing?.stage || 'SOURCED', outcome);
  }, [stageOverride, entryMode, candidates, selectedCandidateId, outcome]);

  if (!open) return null;

  async function handleResumeUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingResume(true);
    try {
      const safeName = `hr-resumes/${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
      const res = await fetch(`/api/upload?filename=${encodeURIComponent(safeName)}`, {
        method: 'POST',
        body: file,
      });
      if (!res.ok) throw new Error('Upload failed');
      const blob = await res.json();
      setResumeUrl(blob.url);
      toast.success('Resume uploaded!');
    } catch {
      toast.error('Resume upload failed. You can also paste a Google Drive link.');
    } finally {
      setUploadingResume(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (entryMode === 'next_round') {
        if (!selectedCandidateId) {
          toast.error('Please select a candidate first.');
          setSubmitting(false);
          return;
        }
        const res = await logHrInterviewAction({
          candidateId: selectedCandidateId,
          roundType,
          mode: interviewMode,
          interviewDateIST,
          durationMinutes,
          outcome,
          communicationScore: outcome === 'NO_SHOW' || outcome === 'PENDING' ? null : commScore,
          salesAptitudeScore: outcome === 'NO_SHOW' || outcome === 'PENDING' ? null : salesScore,
          experienceScore: outcome === 'NO_SHOW' || outcome === 'PENDING' ? null : expScore,
          attitudeScore: outcome === 'NO_SHOW' || outcome === 'PENDING' ? null : attScore,
          strengths,
          concerns,
          summaryNotes,
          updateCandidateStage: effectiveStage,
          rejectionReason:
            effectiveStage === 'REJECTED' || outcome === 'REJECT' || outcome === 'NO_SHOW'
              ? rejectionReason || (outcome === 'NO_SHOW' ? 'NO_SHOW' : undefined)
              : undefined,
          offeredCtcMonthly: offeredCtcMonthly || undefined,
          expectedJoiningDate: expectedJoiningDate || undefined,
          nextFollowUpDate: nextFollowUpDate || undefined,
        });
        if (!res.success || !res.candidate) {
          toast.error(res.error || 'Failed to log interview.');
          setSubmitting(false);
          return;
        }
        toast.success(`Interview round logged for ${res.candidate.fullName}!`);
        onSaved(res.candidate);
        onClose();
      } else {
        if (!fullName.trim() || !phone.trim()) {
          toast.error('Candidate name and phone number are required.');
          setSubmitting(false);
          return;
        }
        const includeInterview = entryMode === 'new_interview';
        const res = await createCandidateAndInterviewAction({
          fullName,
          phone,
          email,
          city,
          linkedinUrl,
          resumeUrl,
          roleApplied,
          source,
          referredByEmployeeId: source === 'Referral' ? referredByEmployeeId : undefined,
          experienceYears: experienceYears || null,
          currentCompany,
          expectedCtcMonthly: expectedCtcMonthly || null,
          offeredCtcMonthly: offeredCtcMonthly || null,
          noticePeriodDays: noticePeriodDays || 0,
          stage: effectiveStage,
          rejectionReason:
            effectiveStage === 'REJECTED' || outcome === 'REJECT' || outcome === 'NO_SHOW'
              ? rejectionReason || (outcome === 'NO_SHOW' ? 'NO_SHOW' : undefined)
              : undefined,
          expectedJoiningDate: expectedJoiningDate || undefined,
          nextFollowUpDate: nextFollowUpDate || undefined,
          notes: candidateNotes,
          includeInterview,
          interview: includeInterview
            ? {
                roundType,
                mode: interviewMode,
                interviewDateIST,
                durationMinutes,
                outcome,
                communicationScore:
                  outcome === 'NO_SHOW' || outcome === 'PENDING' ? null : commScore,
                salesAptitudeScore:
                  outcome === 'NO_SHOW' || outcome === 'PENDING' ? null : salesScore,
                experienceScore: outcome === 'NO_SHOW' || outcome === 'PENDING' ? null : expScore,
                attitudeScore: outcome === 'NO_SHOW' || outcome === 'PENDING' ? null : attScore,
                strengths,
                concerns,
                summaryNotes,
              }
            : undefined,
        });
        if (!res.success || !res.candidate) {
          toast.error(res.error || 'Failed to save record.');
          setSubmitting(false);
          return;
        }
        toast.success(
          includeInterview
            ? `Logged interview for ${res.candidate.fullName}!`
            : `Added candidate ${res.candidate.fullName}!`
        );
        onSaved(res.candidate);
        onClose();
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto">
      <div className="bg-white dark:bg-gray-900 rounded-3xl shadow-2xl border border-gray-200 dark:border-gray-800 w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between gap-3 bg-gradient-to-r from-indigo-50/70 via-white to-amber-50/50 dark:from-indigo-950/30 dark:via-gray-900 dark:to-amber-950/20">
          <div>
            <h3 className="text-lg font-bold text-gray-900 dark:text-white flex items-center gap-2">
              <Sparkles size={18} className="text-indigo-600 dark:text-indigo-400" />
              {entryMode === 'new_candidate'
                ? 'Add New Candidate'
                : entryMode === 'next_round'
                ? 'Log Next Interview Round'
                : 'Quick Log Interview & Candidate'}
            </h3>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              Capture candidate details, structured scorecard, outcome, and hiring status in one flow.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-500"
          >
            <X size={18} />
          </button>
        </div>

        {/* Mode Switcher */}
        {!preselectedCandidate && (
          <div className="px-6 pt-3 pb-2 bg-gray-50/60 dark:bg-gray-950/40 border-b border-gray-100 dark:border-gray-800 flex flex-wrap gap-2">
            {[
              { id: 'new_interview' as const, label: 'New Candidate + Interview' },
              { id: 'next_round' as const, label: 'Existing Candidate (Next Round)' },
              { id: 'new_candidate' as const, label: 'Add Candidate Only (Sourced)' },
            ].map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setEntryMode(m.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                  entryMode === m.id
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'bg-white dark:bg-gray-900 text-gray-600 dark:text-gray-300 border border-gray-200 dark:border-gray-700 hover:bg-gray-100 dark:hover:bg-gray-800'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* Candidate Selector OR New Candidate Fields */}
          {entryMode === 'next_round' ? (
            <div className="space-y-3 bg-indigo-50/40 dark:bg-indigo-950/20 p-4 rounded-2xl border border-indigo-100 dark:border-indigo-900/40">
              <label className="text-xs font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-300 block">
                Select Existing Candidate *
              </label>
              {!preselectedCandidate && (
                <input
                  type="text"
                  value={candidateSearch}
                  onChange={(e) => setCandidateSearch(e.target.value)}
                  placeholder="Search by name, phone, email, or role..."
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-sm"
                />
              )}
              <select
                required
                value={selectedCandidateId}
                onChange={(e) => setSelectedCandidateId(e.target.value)}
                disabled={Boolean(preselectedCandidate)}
                className="w-full px-3 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-sm font-medium"
              >
                <option value="">-- Choose Candidate --</option>
                {filteredCandidateOptions.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.fullName} • {c.roleApplied} • {c.phone} ({c.stage} • {c.interviews.length} rd)
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                  1. Candidate Profile
                </h4>
              </div>

              {/* Duplicate Warning */}
              {duplicates.length > 0 && (
                <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-amber-900 dark:text-amber-200">
                  <div className="flex items-start gap-2">
                    <AlertTriangle size={16} className="text-amber-600 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-bold">Possible Repeat Candidate Detected!</p>
                      <p className="opacity-90">
                        {duplicates[0].fullName} ({duplicates[0].phone}) is already in pipeline as{' '}
                        <strong>{duplicates[0].stage}</strong> with{' '}
                        <strong>{duplicates[0].interviews.length}</strong> interview(s).
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCandidateId(duplicates[0].id);
                      setEntryMode('next_round');
                    }}
                    className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold shrink-0"
                  >
                    Log Next Round Instead
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                <div>
                  <label className="text-xs font-semibold text-gray-600 dark:text-gray-300">
                    Full Name *
                  </label>
                  <input
                    required
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g., Arjun Sharma"
                    className="mt-1 w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-950 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-gray-600 dark:text-gray-300">
                    Phone Number *
                  </label>
                  <input
                    required
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="mt-1 w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-950 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-gray-600 dark:text-gray-300">
                    Email
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="candidate@gmail.com"
                    className="mt-1 w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-950 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-gray-600 dark:text-gray-300">
                    Role Applied *
                  </label>
                  <select
                    value={roleApplied}
                    onChange={(e) => setRoleApplied(e.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-950 text-sm"
                  >
                    {HR_RECRUITMENT_ROLES.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-gray-600 dark:text-gray-300">
                    Sourcing Channel
                  </label>
                  <select
                    value={source}
                    onChange={(e) => setSource(e.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-950 text-sm"
                  >
                    {HR_SOURCES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-gray-600 dark:text-gray-300">
                    City / Location
                  </label>
                  <input
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="e.g., Delhi NCR / Mumbai"
                    className="mt-1 w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-950 text-sm"
                  />
                </div>
              </div>

              {source === 'Referral' && (
                <div>
                  <label className="text-xs font-semibold text-gray-600 dark:text-gray-300">
                    Referred By Employee
                  </label>
                  <select
                    value={referredByEmployeeId}
                    onChange={(e) => setReferredByEmployeeId(e.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-950 text-sm"
                  >
                    <option value="">-- Select Referring Staff --</option>
                    {employees.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.name} ({emp.role})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="text-xs font-semibold text-gray-600 dark:text-gray-300">
                    Exp (Years)
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    value={experienceYears}
                    onChange={(e) => setExperienceYears(e.target.value)}
                    placeholder="1.5"
                    className="mt-1 w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-950 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-gray-600 dark:text-gray-300">
                    Current / Prev Co.
                  </label>
                  <input
                    type="text"
                    value={currentCompany}
                    onChange={(e) => setCurrentCompany(e.target.value)}
                    placeholder="Zomato / Petpooja"
                    className="mt-1 w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-950 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-gray-600 dark:text-gray-300">
                    Expected ₹/mo
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={expectedCtcMonthly}
                    onChange={(e) => setExpectedCtcMonthly(e.target.value)}
                    placeholder="35000"
                    className="mt-1 w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-950 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-gray-600 dark:text-gray-300">
                    Notice (Days)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={noticePeriodDays}
                    onChange={(e) => setNoticePeriodDays(e.target.value)}
                    placeholder="0 (Immediate)"
                    className="mt-1 w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-950 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-gray-600 dark:text-gray-300 flex items-center justify-between">
                    <span>Resume URL or PDF Upload</span>
                    <label className="cursor-pointer inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-400 hover:underline font-bold">
                      <Upload size={12} />
                      {uploadingResume ? 'Uploading...' : 'Upload PDF'}
                      <input
                        type="file"
                        accept=".pdf,.doc,.docx,image/*"
                        onChange={handleResumeUpload}
                        className="hidden"
                      />
                    </label>
                  </label>
                  <input
                    type="url"
                    value={resumeUrl}
                    onChange={(e) => setResumeUrl(e.target.value)}
                    placeholder="https://... or upload PDF"
                    className="mt-1 w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-950 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-gray-600 dark:text-gray-300">
                    LinkedIn Profile URL
                  </label>
                  <input
                    type="url"
                    value={linkedinUrl}
                    onChange={(e) => setLinkedinUrl(e.target.value)}
                    placeholder="https://linkedin.com/in/..."
                    className="mt-1 w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-950 text-sm"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Interview Section (shown for new_interview and next_round) */}
          {entryMode !== 'new_candidate' && (
            <div className="space-y-4 pt-4 border-t border-gray-200 dark:border-gray-800">
              {/* Feature 7: Collapsible Role-Specific Interview Question Bank & Roleplay Script */}
              <div className="rounded-2xl border border-indigo-200/80 dark:border-indigo-900/60 bg-indigo-50/40 dark:bg-indigo-950/20 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowScriptGuide((v) => !v)}
                  className="w-full px-4 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-indigo-50 dark:hover:bg-indigo-950/40 transition-colors"
                >
                  <div className="flex items-center gap-2 text-xs font-bold text-indigo-800 dark:text-indigo-200">
                    <BookOpen size={14} className="text-indigo-600 dark:text-indigo-400" />
                    <span>
                      Interview Script &amp; Roleplay Guide: <strong>{roleScript.role}</strong>
                    </span>
                    <span className="hidden sm:inline text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white/80 dark:bg-gray-900 text-indigo-600 dark:text-indigo-300">
                      {roleScript.durationSuggestion}
                    </span>
                  </div>
                  {showScriptGuide ? (
                    <ChevronUp size={15} className="text-indigo-600" />
                  ) : (
                    <ChevronDown size={15} className="text-indigo-600" />
                  )}
                </button>

                {showScriptGuide && (
                  <div className="px-4 pb-4 pt-2 space-y-3 border-t border-indigo-100 dark:border-indigo-900/50 text-xs">
                    <div className="p-3 rounded-xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200/70 dark:border-amber-900/50 space-y-1">
                      <p className="font-bold text-amber-900 dark:text-amber-200">
                        Live Roleplay Test ({roleScript.headline})
                      </p>
                      <p className="text-gray-700 dark:text-gray-300">
                        <strong>Prompt:</strong> {roleScript.roleplayPrompt.scenario}
                      </p>
                      <p className="text-rose-700 dark:text-rose-300">
                        <strong>Throw This Objection:</strong> {roleScript.roleplayPrompt.objectionToThrow}
                      </p>
                      <p className="text-emerald-800 dark:text-emerald-300">
                        <strong>Passing Bar:</strong> {roleScript.roleplayPrompt.passingCriteria}
                      </p>
                    </div>

                    <div className="space-y-2">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                        Core Screening Questions
                      </p>
                      {roleScript.questions.map((item, idx) => (
                        <div
                          key={idx}
                          className="p-2.5 rounded-xl bg-white dark:bg-gray-900 border border-gray-200/70 dark:border-gray-800 space-y-1"
                        >
                          <p className="font-bold text-gray-900 dark:text-white">
                            Q{idx + 1}. {item.question}
                          </p>
                          <p className="text-[11px] text-emerald-700 dark:text-emerald-400">
                            ✓ Green Flag: {item.goodSignal}
                          </p>
                          <p className="text-[11px] text-rose-600 dark:text-rose-400">
                            ✕ Red Flag: {item.redFlag}
                          </p>
                        </div>
                      ))}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                      <div className="p-2 rounded-lg bg-white/80 dark:bg-gray-900">
                        <strong>Comm:</strong> {roleScript.rubricGuide.communication}
                      </div>
                      <div className="p-2 rounded-lg bg-white/80 dark:bg-gray-900">
                        <strong>Sales:</strong> {roleScript.rubricGuide.salesAptitude}
                      </div>
                      <div className="p-2 rounded-lg bg-white/80 dark:bg-gray-900">
                        <strong>Exp:</strong> {roleScript.rubricGuide.experience}
                      </div>
                      <div className="p-2 rounded-lg bg-white/80 dark:bg-gray-900">
                        <strong>Attitude:</strong> {roleScript.rubricGuide.attitude}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                  {entryMode === 'next_round' ? 'Interview Details & Scorecard' : '2. Interview Details & Scorecard'}
                </h4>
                {computedScore !== null && outcome !== 'NO_SHOW' && outcome !== 'PENDING' && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 text-xs font-bold">
                    <Star size={12} className="fill-amber-500 text-amber-500" /> Overall:{' '}
                    {computedScore.toFixed(1)} / 5.0
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="text-xs font-semibold text-gray-600 dark:text-gray-300">
                    Interview Round
                  </label>
                  <select
                    value={roundType}
                    onChange={(e) => setRoundType(e.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-950 text-sm"
                  >
                    {HR_INTERVIEW_ROUNDS.map((r) => (
                      <option key={r.value} value={r.value}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-gray-600 dark:text-gray-300">
                    Mode
                  </label>
                  <select
                    value={interviewMode}
                    onChange={(e) => setInterviewMode(e.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-950 text-sm"
                  >
                    {HR_INTERVIEW_MODES.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-gray-600 dark:text-gray-300">
                    Interview Date (IST)
                  </label>
                  <input
                    type="date"
                    required
                    value={interviewDateIST}
                    onChange={(e) => setInterviewDateIST(e.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-950 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-gray-600 dark:text-gray-300">
                    Duration (mins)
                  </label>
                  <input
                    type="number"
                    min="5"
                    max="180"
                    value={durationMinutes}
                    onChange={(e) => setDurationMinutes(e.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-950 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-gray-600 dark:text-gray-300">
                    Interview Outcome *
                  </label>
                  <select
                    value={outcome}
                    onChange={(e) => {
                      setOutcome(e.target.value);
                      setStageOverride('');
                    }}
                    className="mt-1 w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-950 text-sm font-semibold"
                  >
                    {HR_INTERVIEW_OUTCOMES.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-gray-600 dark:text-gray-300">
                    Resulting Pipeline Stage
                  </label>
                  <select
                    value={effectiveStage}
                    onChange={(e) => setStageOverride(e.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-950 text-sm font-semibold"
                  >
                    {HR_CANDIDATE_STAGES.filter((s) => s.value !== 'ONBOARDED').map((s) => (
                      <option key={s.value} value={s.value}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Structured 1-5 Rubric (hidden if No-Show or Pending) */}
              {outcome !== 'NO_SHOW' && outcome !== 'PENDING' && outcome !== 'RESCHEDULED' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <ScorePicker
                    label="Communication & Fluency"
                    value={commScore}
                    onChange={setCommScore}
                  />
                  <ScorePicker
                    label="Sales Pitch & Objection Handling"
                    value={salesScore}
                    onChange={setSalesScore}
                  />
                  <ScorePicker
                    label="Experience & Domain Fit"
                    value={expScore}
                    onChange={setExpScore}
                  />
                  <ScorePicker
                    label="Attitude & Coachability"
                    value={attScore}
                    onChange={setAttScore}
                  />
                </div>
              )}

              {/* Offer / Joining / Rejection Conditional Fields */}
              {(effectiveStage === 'OFFER_EXTENDED' || effectiveStage === 'HIRED') && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-900">
                  <div>
                    <label className="text-xs font-bold text-emerald-800 dark:text-emerald-300">
                      Offered Monthly Base / Stipend (₹)
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={offeredCtcMonthly}
                      onChange={(e) => setOfferedCtcMonthly(e.target.value)}
                      placeholder="e.g., 15000 (Probation) / 30000 (Closer)"
                      className="mt-1 w-full px-3 py-2 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-gray-950 text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-emerald-800 dark:text-emerald-300">
                      Expected Joining Date
                    </label>
                    <input
                      type="date"
                      value={expectedJoiningDate}
                      onChange={(e) => setExpectedJoiningDate(e.target.value)}
                      className="mt-1 w-full px-3 py-2 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-gray-950 text-sm"
                    />
                  </div>
                </div>
              )}

              {(effectiveStage === 'REJECTED' || outcome === 'REJECT') && (
                <div>
                  <label className="text-xs font-semibold text-rose-700 dark:text-rose-400">
                    Primary Rejection Reason (helps Managers optimize sourcing)
                  </label>
                  <select
                    value={rejectionReason}
                    onChange={(e) => setRejectionReason(e.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-xl border border-rose-200 dark:border-rose-900 bg-white dark:bg-gray-950 text-sm"
                  >
                    <option value="">-- Select Rejection Reason --</option>
                    {HR_REJECTION_REASONS.map((r) => (
                      <option key={r.value} value={r.value}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-gray-600 dark:text-gray-300">
                    Key Strengths
                  </label>
                  <textarea
                    rows={2}
                    value={strengths}
                    onChange={(e) => setStrengths(e.target.value)}
                    placeholder="Confident pitch, local restaurant network, immediate joiner..."
                    className="mt-1 w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-950 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-gray-600 dark:text-gray-300">
                    Concerns / Red Flags
                  </label>
                  <textarea
                    rows={2}
                    value={concerns}
                    onChange={(e) => setConcerns(e.target.value)}
                    placeholder="Needs training on pricing objections, travel constraints..."
                    className="mt-1 w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-950 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="text-xs font-semibold text-gray-600 dark:text-gray-300">
                    Interview Summary Notes
                  </label>
                  <input
                    type="text"
                    value={summaryNotes}
                    onChange={(e) => setSummaryNotes(e.target.value)}
                    placeholder="Brief takeaway or next step for Manager / HR..."
                    className="mt-1 w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-950 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-gray-600 dark:text-gray-300">
                    Next Follow-Up Date
                  </label>
                  <input
                    type="date"
                    value={nextFollowUpDate}
                    onChange={(e) => setNextFollowUpDate(e.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-950 text-sm"
                  />
                </div>
              </div>
            </div>
          )}

          {entryMode === 'new_candidate' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-gray-100 dark:border-gray-800">
              <div>
                <label className="text-xs font-semibold text-gray-600 dark:text-gray-300">
                  Initial Stage
                </label>
                <select
                  value={stageOverride || 'SOURCED'}
                  onChange={(e) => setStageOverride(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-950 text-sm"
                >
                  {HR_CANDIDATE_STAGES.filter((s) => s.value !== 'ONBOARDED').map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-gray-600 dark:text-gray-300">
                  Next Follow-Up Date
                </label>
                <input
                  type="date"
                  value={nextFollowUpDate}
                  onChange={(e) => setNextFollowUpDate(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-950 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="text-xs font-semibold text-gray-600 dark:text-gray-300">
                  Sourcing Notes
                </label>
                <textarea
                  rows={2}
                  value={candidateNotes}
                  onChange={(e) => setCandidateNotes(e.target.value)}
                  placeholder="Call availability, salary expectation notes..."
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-950 text-sm"
                />
              </div>
            </div>
          )}

          {/* Footer Buttons */}
          <div className="flex items-center justify-end gap-2 pt-4 border-t border-gray-100 dark:border-gray-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-sm font-semibold text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold shadow-sm disabled:opacity-60"
            >
              {submitting ? <Loader2 size={15} className="animate-spin" /> : <CheckCircle2 size={15} />}
              {entryMode === 'new_candidate'
                ? 'Save Candidate'
                : entryMode === 'next_round'
                ? 'Save Interview Round'
                : 'Save Candidate & Interview'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ============================================================
// 2. 1-CLICK ONBOARD HIRED CANDIDATE TO CRM MODAL
// ============================================================

export function OnboardCandidateModal({
  candidate,
  employees,
  currentUserRole,
  onClose,
  onOnboarded,
}: {
  candidate: HrCandidateRecord | null;
  employees: Employee[];
  currentUserRole: string;
  onClose: () => void;
  onOnboarded: (candidate: HrCandidateRecord) => void;
}) {
  const initialRole = candidate?.roleApplied || 'Sales Executive';
  const defaults = getRoleCompensationDefaults(initialRole);

  const [role, setRole] = useState(initialRole);
  const [email, setEmail] = useState(candidate?.email || '');
  const [baseSalary, setBaseSalary] = useState(String(defaults.baseSalary));
  const [probationSalary, setProbationSalary] = useState(String(defaults.probationSalary));
  const [commissionRate, setCommissionRate] = useState(String(defaults.commissionRate));
  const [target, setTarget] = useState(String(defaults.target));
  const [probationDuration, setProbationDuration] = useState(String(defaults.probationDuration));
  const [managerId, setManagerId] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!candidate) return null;

  const gate = canHrOnboardCandidate(candidate, currentUserRole, role);
  const kyc = computeCandidateKycProgress(candidate);

  const availableRoles =
    currentUserRole === 'HR'
      ? ['Sales Executive', 'Part-Time Sales Executive', 'Closer', 'Team Lead']
      : ['Sales Executive', 'Part-Time Sales Executive', 'Closer', 'Team Lead', 'HR', 'COO', 'Manager'];

  const teamLeads = employees.filter(
    (e) => e.role === 'Team Lead' || e.role === 'COO' || e.role === 'Manager'
  );

  function handleRoleChange(nextRole: string) {
    setRole(nextRole);
    const d = getRoleCompensationDefaults(nextRole);
    setBaseSalary(String(d.baseSalary));
    setProbationSalary(String(d.probationSalary));
    setCommissionRate(String(d.commissionRate));
    setTarget(String(d.target));
    setProbationDuration(String(d.probationDuration));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!candidate) return;
    setSubmitting(true);
    try {
      const res = await onboardCandidateToEmployeeAction({
        candidateId: candidate.id,
        email,
        role,
        baseSalary,
        probationSalary,
        commissionRate,
        target,
        probationDuration,
        managerId: managerId || null,
      });
      if (!res.success || !res.candidate) {
        toast.error(res.error || 'Failed to onboard candidate.');
        setSubmitting(false);
        return;
      }
      toast.success(`${candidate.fullName} is now live in Team Directory & counted in Hiring Metrics!`);
      onOnboarded(res.candidate);
      onClose();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
      <div className="bg-white dark:bg-gray-900 rounded-3xl shadow-2xl border border-gray-200 dark:border-gray-800 w-full max-w-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between bg-emerald-50/70 dark:bg-emerald-950/30">
          <div>
            <h3 className="text-base font-bold text-emerald-950 dark:text-emerald-200 flex items-center gap-2">
              <UserPlus size={18} className="text-emerald-600" />
              Onboard Hire to CRM Team Directory
            </h3>
            <p className="text-xs text-emerald-700 dark:text-emerald-400">
              Creates CRM login for <strong>{candidate.fullName}</strong> &amp; updates 30/mo Hiring Analytics.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl hover:bg-emerald-100 dark:hover:bg-emerald-900/40 text-emerald-800 dark:text-emerald-300"
          >
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {/* Feature 3 & 4: Approval Gate Notice + KYC Summary */}
          {!gate.allowed && gate.needsManagerApproval && (
            <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2">
              <Lock size={15} className="text-amber-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold">Manager / COO Pre-Hire Approval Required</p>
                <p className="opacity-90">{gate.reason}</p>
              </div>
            </div>
          )}

          <div className="p-3 rounded-2xl bg-gray-50 dark:bg-gray-800/50 border border-gray-200/70 dark:border-gray-700 text-xs flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold text-gray-700 dark:text-gray-200">
              Pre-Joining KYC: {kyc.completed}/{kyc.total} ({kyc.percent}%)
            </span>
            <span className="text-[11px] text-gray-500">
              {candidate.panNumber ? `PAN: ${candidate.panNumber}` : 'PAN pending'} •{' '}
              {candidate.aadhaarNumber
                ? `Aadhaar: XXXX-${candidate.aadhaarNumber.slice(-4)}`
                : 'Aadhaar pending'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="text-xs font-semibold text-gray-600 dark:text-gray-300">
                CRM Login Email (Google / Work Email) *
              </label>
              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="employee@gmail.com"
                className="mt-1 w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-950 text-sm"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-gray-600 dark:text-gray-300">
                CRM Staff Role *
              </label>
              <select
                value={role}
                onChange={(e) => handleRoleChange(e.target.value)}
                className="mt-1 w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-950 text-sm font-semibold"
              >
                {availableRoles.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-xs font-semibold text-gray-600 dark:text-gray-300">
                Reporting Manager / Lead
              </label>
              <select
                value={managerId}
                onChange={(e) => setManagerId(e.target.value)}
                className="mt-1 w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-950 text-sm"
              >
                <option value="">None / Direct to Management</option>
                {teamLeads.map((tl) => (
                  <option key={tl.id} value={tl.id}>
                    {tl.name} ({tl.role})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-xs font-semibold text-gray-600 dark:text-gray-300">
                Probation Salary (₹/mo)
              </label>
              <input
                type="number"
                value={probationSalary}
                onChange={(e) => setProbationSalary(e.target.value)}
                className="mt-1 w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-950 text-sm"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-gray-600 dark:text-gray-300">
                Post-Probation Base (₹/mo)
              </label>
              <input
                type="number"
                value={baseSalary}
                onChange={(e) => setBaseSalary(e.target.value)}
                className="mt-1 w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-950 text-sm"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-gray-600 dark:text-gray-300">
                {role === 'Closer' ? 'Closed Sales Incentive (%)' : 'Commission / Sale (₹)'}
              </label>
              <input
                type="number"
                value={commissionRate}
                onChange={(e) => setCommissionRate(e.target.value)}
                className="mt-1 w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-950 text-sm"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-gray-600 dark:text-gray-300">
                Probation (Months) &amp; Target
              </label>
              <div className="grid grid-cols-2 gap-2 mt-1">
                <input
                  type="number"
                  min="0"
                  value={probationDuration}
                  onChange={(e) => setProbationDuration(e.target.value)}
                  title="Probation Duration (Months)"
                  className="w-full px-2.5 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-950 text-sm"
                />
                <input
                  type="number"
                  min="0"
                  value={target}
                  onChange={(e) => setTarget(e.target.value)}
                  title="Monthly Target"
                  className="w-full px-2.5 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-950 text-sm"
                />
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-gray-100 dark:border-gray-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-sm font-semibold text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || !gate.allowed}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold shadow-sm disabled:opacity-50"
            >
              {submitting ? <Loader2 size={15} className="animate-spin" /> : <UserPlus size={15} />}
              {gate.allowed ? 'Confirm & Onboard to CRM' : 'Locked — Needs Manager Approval'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ============================================================
// 3. CANDIDATE DOSSIER & MANAGER REVIEW DRAWER / MODAL
// ============================================================

export function CandidateDetailModal({
  candidate,
  employees,
  isLeadership,
  currentUserRole,
  currentUserName,
  todayIST,
  onClose,
  onUpdated,
  onDeleted,
  onOpenLogNextRound,
  onOpenOnboard,
}: {
  candidate: HrCandidateRecord | null;
  employees: Employee[];
  isLeadership: boolean; // Manager or COO
  currentUserRole: string;
  currentUserName?: string;
  todayIST?: string;
  onClose: () => void;
  onUpdated: (candidate: HrCandidateRecord) => void;
  onDeleted: (candidateId: string) => void;
  onOpenLogNextRound: (candidate: HrCandidateRecord) => void;
  onOpenOnboard: (candidate: HrCandidateRecord) => void;
}) {
  const [stage, setStage] = useState(candidate?.stage || 'INTERVIEWED');
  const [rejectionReason, setRejectionReason] = useState(candidate?.rejectionReason || '');
  const [offeredCtcMonthly, setOfferedCtcMonthly] = useState(
    candidate?.offeredCtcMonthly ? String(candidate.offeredCtcMonthly) : ''
  );
  const [expectedJoiningDate, setExpectedJoiningDate] = useState(
    candidate?.expectedJoiningDate || ''
  );
  const [joiningStatus, setJoiningStatus] = useState(candidate?.joiningStatus || '');
  const [nextFollowUpDate, setNextFollowUpDate] = useState(candidate?.nextFollowUpDate || '');
  const [notes, setNotes] = useState(candidate?.notes || '');
  const [saving, setSaving] = useState(false);

  // Feature 4: Pre-Joining KYC & Document Checklist
  const [panNumber, setPanNumber] = useState(candidate?.panNumber || '');
  const [aadhaarNumber, setAadhaarNumber] = useState(candidate?.aadhaarNumber || '');
  const [bankAccountSummary, setBankAccountSummary] = useState(
    candidate?.bankAccountSummary || ''
  );
  const [signedAgreementUrl, setSignedAgreementUrl] = useState(
    candidate?.signedAgreementUrl || ''
  );
  const [kycPanVerified, setKycPanVerified] = useState(Boolean(candidate?.kycPanVerified));
  const [kycAadhaarVerified, setKycAadhaarVerified] = useState(
    Boolean(candidate?.kycAadhaarVerified)
  );
  const [kycBankVerified, setKycBankVerified] = useState(Boolean(candidate?.kycBankVerified));
  const [kycAgreementSigned, setKycAgreementSigned] = useState(
    Boolean(candidate?.kycAgreementSigned)
  );
  const [kycInductionDone, setKycInductionDone] = useState(Boolean(candidate?.kycInductionDone));
  const [uploadingAgreement, setUploadingAgreement] = useState(false);

  // Feature 5: Reminders state
  const [selectedReminderId, setSelectedReminderId] = useState('interview_invite');
  const [reminderTime, setReminderTime] = useState('');
  const [reminderMeetLink, setReminderMeetLink] = useState('');

  // Feature 3: Request Manager approval
  const [requestingApproval, setRequestingApproval] = useState(false);

  // Manager review fields
  const [reviewStatus, setReviewStatus] = useState<'NONE' | 'APPROVED' | 'NEEDS_REVIEW' | 'FLAGGED'>(
    (['NONE', 'APPROVED', 'NEEDS_REVIEW', 'FLAGGED'].includes(candidate?.managerReviewStatus || '')
      ? (candidate?.managerReviewStatus as 'NONE' | 'APPROVED' | 'NEEDS_REVIEW' | 'FLAGGED')
      : 'NONE')
  );
  const [managerFeedback, setManagerFeedback] = useState(candidate?.managerFeedback || '');
  const [savingReview, setSavingReview] = useState(false);

  // Per-interview manager comment
  const [activeCommentIvId, setActiveCommentIvId] = useState<string | null>(null);
  const [ivCommentText, setIvCommentText] = useState('');

  if (!candidate) return null;

  const empMap = new Map(employees.map((e) => [e.id, e]));
  const ownerEmp = empMap.get(candidate.ownerHrId);
  const onboardedEmp = candidate.onboardedEmployeeId
    ? empMap.get(candidate.onboardedEmployeeId)
    : null;
  const stageMeta = HR_CANDIDATE_STAGES.find((s) => s.value === candidate.stage);
  const reviewMeta = HR_MANAGER_REVIEW_STATUSES.find(
    (r) => r.value === candidate.managerReviewStatus
  );
  const onboardGate = canHrOnboardCandidate(candidate, currentUserRole);
  const liveKycProgress = computeCandidateKycProgress({
    ...candidate,
    kycPanVerified,
    kycAadhaarVerified,
    kycBankVerified,
    kycAgreementSigned,
    kycInductionDone,
  });
  const reminderTemplates = buildHrReminderTemplates({
    candidate,
    hrName: currentUserName || ownerEmp?.name || 'HR Team, The Golden Fork',
    interviewTime: reminderTime || undefined,
    meetingLink: reminderMeetLink || undefined,
  });
  const activeReminder =
    reminderTemplates.find((t) => t.id === selectedReminderId) || reminderTemplates[0];

  async function handleAgreementUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !candidate) return;
    setUploadingAgreement(true);
    try {
      const safeName = `hr-agreements/${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
      const res = await fetch(`/api/upload?filename=${encodeURIComponent(safeName)}`, {
        method: 'POST',
        body: file,
      });
      if (!res.ok) throw new Error('Upload failed');
      const blob = await res.json();
      setSignedAgreementUrl(blob.url);
      setKycAgreementSigned(true);
      toast.success('Signed agreement uploaded! Remember to click Save Updates.');
    } catch {
      toast.error('Upload failed. You can also paste an agreement link.');
    } finally {
      setUploadingAgreement(false);
    }
  }

  async function handleRequestApproval() {
    if (!candidate) return;
    setRequestingApproval(true);
    try {
      const res = await requestManagerApprovalForCandidateAction(candidate.id);
      if (!res.success || !res.candidate) {
        toast.error(res.error || 'Failed to request approval.');
      } else {
        toast.success('Manager / COO pre-hire approval requested!');
        onUpdated(res.candidate);
      }
    } finally {
      setRequestingApproval(false);
    }
  }

  async function handleSaveDetails() {
    if (!candidate) return;
    setSaving(true);
    try {
      const res = await updateHrCandidateAction({
        candidateId: candidate.id,
        stage,
        rejectionReason: rejectionReason || null,
        offeredCtcMonthly: offeredCtcMonthly || null,
        expectedJoiningDate: expectedJoiningDate || null,
        joiningStatus: joiningStatus || null,
        nextFollowUpDate: nextFollowUpDate || null,
        notes,
        panNumber: panNumber || null,
        aadhaarNumber: aadhaarNumber || null,
        bankAccountSummary: bankAccountSummary || null,
        signedAgreementUrl: signedAgreementUrl || null,
        kycPanVerified,
        kycAadhaarVerified,
        kycBankVerified,
        kycAgreementSigned,
        kycInductionDone,
      });
      if (!res.success || !res.candidate) {
        toast.error(res.error || 'Failed to update candidate.');
      } else {
        toast.success('Candidate & KYC checklist updated!');
        onUpdated(res.candidate);
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveManagerReview() {
    if (!candidate) return;
    setSavingReview(true);
    try {
      const res = await reviewHrCandidateAsManagerAction({
        candidateId: candidate.id,
        managerReviewStatus: reviewStatus,
        managerFeedback,
      });
      if (!res.success || !res.candidate) {
        toast.error(res.error || 'Failed to save Manager review.');
      } else {
        toast.success('Manager review saved & HR notified!');
        onUpdated(res.candidate);
      }
    } finally {
      setSavingReview(false);
    }
  }

  async function handleSaveInterviewComment(interviewId: string) {
    if (!ivCommentText.trim()) return;
    const res = await commentHrInterviewAsManagerAction({
      interviewId,
      managerComment: ivCommentText,
    });
    if (!res.success) {
      toast.error(res.error || 'Failed to add comment.');
      return;
    }
    if (res.candidate) onUpdated(res.candidate);
    setActiveCommentIvId(null);
    setIvCommentText('');
    toast.success('Interview comment added!');
  }

  async function handleDelete() {
    if (!candidate) return;
    if (!confirm(`Delete candidate record for "${candidate.fullName}" and all interview logs?`)) {
      return;
    }
    const res = await deleteHrCandidateAction(candidate.id);
    if (!res.success) {
      toast.error(res.error || 'Delete failed.');
      return;
    }
    toast.success('Candidate deleted.');
    onDeleted(candidate.id);
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto">
      <div className="bg-white dark:bg-gray-900 rounded-3xl shadow-2xl border border-gray-200 dark:border-gray-800 w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Top Bar */}
        <div className="px-6 py-4 border-b border-gray-100 dark:border-gray-800 flex flex-wrap items-start justify-between gap-3 bg-gray-50/70 dark:bg-gray-950/60">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-xl font-bold text-gray-900 dark:text-white">
                {candidate.fullName}
              </h3>
              <span
                className={`text-xs font-bold px-2.5 py-0.5 rounded-full border ${
                  stageMeta?.colorClass || 'bg-gray-100 text-gray-700'
                }`}
              >
                {stageMeta?.label || candidate.stage}
              </span>
              {candidate.managerReviewStatus !== 'NONE' && reviewMeta && (
                <span
                  className={`text-xs font-bold px-2.5 py-0.5 rounded-full border ${reviewMeta.colorClass}`}
                >
                  {reviewMeta.label}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs text-gray-500 dark:text-gray-400">
              <span className="inline-flex items-center gap-1 font-semibold text-indigo-600 dark:text-indigo-400">
                <Briefcase size={12} /> {candidate.roleApplied}
              </span>
              <span className="inline-flex items-center gap-1">
                <Phone size={12} /> {candidate.phone}
              </span>
              {candidate.email && (
                <span className="inline-flex items-center gap-1">
                  <Mail size={12} /> {candidate.email}
                </span>
              )}
              {candidate.city && (
                <span className="inline-flex items-center gap-1">
                  <MapPin size={12} /> {candidate.city}
                </span>
              )}
              <span>Source: {candidate.source}</span>
              <span>HR Owner: {ownerEmp?.name || 'HR'}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Feature 2: 1-Click Branded Offer Letter PDF */}
            <button
              type="button"
              onClick={() => {
                downloadCandidateOfferLetterPdf({
                  candidate,
                  hrName: currentUserName || ownerEmp?.name || 'HR Team',
                  issueDateIST: todayIST,
                });
                toast.success('Offer Letter PDF downloaded!');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold shadow-xs"
            >
              <FileDown size={13} /> Offer PDF
            </button>
            <button
              type="button"
              onClick={() => onOpenLogNextRound(candidate)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs"
            >
              <Plus size={13} /> Log Round
            </button>
            {!candidate.onboardedEmployeeId &&
              (onboardGate.allowed ? (
                <button
                  type="button"
                  onClick={() => onOpenOnboard(candidate)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs"
                >
                  <UserPlus size={13} /> Onboard to CRM
                </button>
              ) : (
                <button
                  type="button"
                  disabled={requestingApproval}
                  onClick={handleRequestApproval}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 border border-amber-300 dark:border-amber-700 text-xs font-bold"
                  title={onboardGate.reason}
                >
                  <Lock size={13} />
                  {candidate.managerReviewStatus === 'NEEDS_REVIEW'
                    ? 'Awaiting Manager Approval'
                    : requestingApproval
                    ? 'Requesting...'
                    : 'Request Approval to Onboard'}
                </button>
              ))}
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl hover:bg-gray-200 dark:hover:bg-gray-800 text-gray-500"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Quick Profile Pills + External Links */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {candidate.experienceYears !== null && candidate.experienceYears !== undefined && (
              <span className="px-2.5 py-1 rounded-lg bg-gray-100 dark:bg-gray-800 font-medium">
                Exp: {candidate.experienceYears} yrs
              </span>
            )}
            {candidate.currentCompany && (
              <span className="px-2.5 py-1 rounded-lg bg-gray-100 dark:bg-gray-800 font-medium">
                Current/Prev: {candidate.currentCompany}
              </span>
            )}
            {candidate.expectedCtcMonthly && (
              <span className="px-2.5 py-1 rounded-lg bg-gray-100 dark:bg-gray-800 font-medium">
                Expected: ₹{candidate.expectedCtcMonthly.toLocaleString('en-IN')}/mo
              </span>
            )}
            {candidate.offeredCtcMonthly && (
              <span className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 font-bold">
                Offered: ₹{candidate.offeredCtcMonthly.toLocaleString('en-IN')}/mo
              </span>
            )}
            {candidate.resumeUrl && (
              <a
                href={candidate.resumeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 font-bold hover:underline"
              >
                <FileText size={12} /> View Resume <ExternalLink size={11} />
              </a>
            )}
            {candidate.linkedinUrl && (
              <a
                href={candidate.linkedinUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 font-bold hover:underline"
              >
                LinkedIn <ExternalLink size={11} />
              </a>
            )}
            {candidate.onboardedEmployeeId && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-teal-100 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300 font-bold">
                <CheckCircle2 size={12} />{' '}
                {onboardedEmp ? `Active Staff (${onboardedEmp.role})` : 'Onboarded (Currently Offboarded)'}
              </span>
            )}
          </div>

          {/* Pipeline & Offer Update Form */}
          <div className="p-4 rounded-2xl bg-gray-50 dark:bg-gray-800/40 border border-gray-200/80 dark:border-gray-800 space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
              Pipeline Stage, Offer &amp; Joining Tracker
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="text-[11px] font-semibold text-gray-500">Pipeline Stage</label>
                <select
                  value={stage}
                  onChange={(e) => setStage(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-950 text-xs font-semibold"
                >
                  {HR_CANDIDATE_STAGES.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[11px] font-semibold text-gray-500">
                  Offered Monthly ₹
                </label>
                <input
                  type="number"
                  value={offeredCtcMonthly}
                  onChange={(e) => setOfferedCtcMonthly(e.target.value)}
                  placeholder="e.g., 18000"
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-950 text-xs"
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-gray-500">
                  Expected Joining Date
                </label>
                <input
                  type="date"
                  value={expectedJoiningDate}
                  onChange={(e) => setExpectedJoiningDate(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-950 text-xs"
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-gray-500">Joining Status</label>
                <select
                  value={joiningStatus}
                  onChange={(e) => setJoiningStatus(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-950 text-xs"
                >
                  <option value="">Not Set</option>
                  {HR_JOINING_STATUSES.map((j) => (
                    <option key={j.value} value={j.value}>
                      {j.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[11px] font-semibold text-gray-500">Next Follow-Up</label>
                <input
                  type="date"
                  value={nextFollowUpDate}
                  onChange={(e) => setNextFollowUpDate(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-950 text-xs"
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-gray-500">Rejection Reason</label>
                <select
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-950 text-xs"
                >
                  <option value="">None</option>
                  {HR_REJECTION_REASONS.map((r) => (
                    <option key={r.value} value={r.value}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className="text-[11px] font-semibold text-gray-500">HR Notes</label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="mt-1 w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-950 text-xs"
              />
            </div>

            {/* Feature 4: Pre-Joining Document & KYC Checklist */}
            <div className="pt-3 border-t border-gray-200/80 dark:border-gray-700/80 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h5 className="text-xs font-bold uppercase tracking-wider text-teal-700 dark:text-teal-400 flex items-center gap-1.5">
                  <ClipboardCheck size={14} /> Pre-Joining Document &amp; KYC Checklist
                </h5>
                <span className="text-[11px] font-black px-2.5 py-0.5 rounded-full bg-teal-100 dark:bg-teal-950 text-teal-800 dark:text-teal-300">
                  {liveKycProgress.completed}/{liveKycProgress.total} Ready ({liveKycProgress.percent}%)
                </span>
              </div>

              <div className="w-full h-1.5 rounded-full bg-gray-200 dark:bg-gray-800 overflow-hidden">
                <div
                  className="h-full bg-teal-500 rounded-full transition-all"
                  style={{ width: `${liveKycProgress.percent}%` }}
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-[11px]">
                {[
                  { label: 'PAN Verified', checked: kycPanVerified, set: setKycPanVerified },
                  {
                    label: 'Aadhaar Verified',
                    checked: kycAadhaarVerified,
                    set: setKycAadhaarVerified,
                  },
                  { label: 'Bank Details', checked: kycBankVerified, set: setKycBankVerified },
                  {
                    label: 'Signed Agreement',
                    checked: kycAgreementSigned,
                    set: setKycAgreementSigned,
                  },
                  { label: 'Induction Done', checked: kycInductionDone, set: setKycInductionDone },
                ].map((item) => (
                  <label
                    key={item.label}
                    className={`cursor-pointer flex items-center gap-1.5 px-2.5 py-2 rounded-xl border font-semibold transition-colors ${
                      item.checked
                        ? 'bg-teal-50 dark:bg-teal-950/40 border-teal-300 dark:border-teal-800 text-teal-800 dark:text-teal-200'
                        : 'bg-white dark:bg-gray-950 border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-400'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={item.checked}
                      onChange={(e) => item.set(e.target.checked)}
                      className="rounded accent-teal-600"
                    />
                    <span className="truncate">{item.label}</span>
                  </label>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                <div>
                  <label className="text-[10px] font-bold uppercase text-gray-500">
                    PAN Number (auto-syncs to CRM)
                  </label>
                  <input
                    type="text"
                    value={panNumber}
                    onChange={(e) => setPanNumber(e.target.value.toUpperCase())}
                    placeholder="ABCDE1234F"
                    className="mt-1 w-full px-2.5 py-1.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-950 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold uppercase text-gray-500">
                    Aadhaar Number (masked in PDFs)
                  </label>
                  <input
                    type="text"
                    value={aadhaarNumber}
                    onChange={(e) => setAadhaarNumber(e.target.value)}
                    placeholder="12-digit Aadhaar"
                    className="mt-1 w-full px-2.5 py-1.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-950 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold uppercase text-gray-500">
                    Bank / IFSC Summary
                  </label>
                  <input
                    type="text"
                    value={bankAccountSummary}
                    onChange={(e) => setBankAccountSummary(e.target.value)}
                    placeholder="HDFC ••4512 / HDFC0001"
                    className="mt-1 w-full px-2.5 py-1.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-950 text-xs"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold uppercase text-gray-500 flex items-center justify-between">
                    <span>Signed Agreement</span>
                    <label className="cursor-pointer text-teal-600 dark:text-teal-400 hover:underline font-bold">
                      {uploadingAgreement ? 'Uploading...' : 'Upload'}
                      <input
                        type="file"
                        accept=".pdf,.doc,.docx,image/*"
                        onChange={handleAgreementUpload}
                        className="hidden"
                      />
                    </label>
                  </label>
                  <div className="mt-1 flex items-center gap-1.5">
                    <input
                      type="url"
                      value={signedAgreementUrl}
                      onChange={(e) => setSignedAgreementUrl(e.target.value)}
                      placeholder="Uploaded URL..."
                      className="w-full px-2.5 py-1.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-950 text-xs"
                    />
                    {signedAgreementUrl && (
                      <a
                        href={signedAgreementUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-1.5 rounded-lg bg-teal-50 dark:bg-teal-950 text-teal-700 dark:text-teal-300"
                        title="Open Signed Agreement"
                      >
                        <ExternalLink size={12} />
                      </a>
                    )}
                  </div>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={handleDelete}
                disabled={Boolean(candidate.onboardedEmployeeId && currentUserRole === 'HR')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 hover:text-rose-700 disabled:opacity-40"
              >
                <Trash2 size={13} /> Delete Record
              </button>
              <button
                type="button"
                onClick={handleSaveDetails}
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gray-900 dark:bg-indigo-600 hover:bg-black dark:hover:bg-indigo-700 text-white text-xs font-bold"
              >
                {saving ? <Loader2 size={13} className="animate-spin" /> : <CheckCircle2 size={13} />}
                Save Candidate &amp; KYC Updates
              </button>
            </div>
          </div>

          {/* Feature 5: Automated WhatsApp & Email Reminders Bar */}
          <div className="p-4 rounded-2xl bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200/70 dark:border-emerald-900/50 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                <Send size={13} /> 1-Click WhatsApp &amp; Email Candidate Reminders
              </h4>
              <div className="flex flex-wrap gap-1.5">
                {reminderTemplates.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSelectedReminderId(t.id)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition-all ${
                      activeReminder.id === t.id
                        ? 'bg-emerald-600 text-white shadow-2xs'
                        : 'bg-white dark:bg-gray-900 text-gray-600 dark:text-gray-300 border border-emerald-200 dark:border-emerald-900'
                    }`}
                  >
                    {t.shortLabel}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              <input
                type="text"
                value={reminderTime}
                onChange={(e) => setReminderTime(e.target.value)}
                placeholder="Optional time slot (e.g., 3:30 PM IST)"
                className="px-3 py-1.5 rounded-xl border border-emerald-200 dark:border-emerald-900 bg-white dark:bg-gray-950"
              />
              <input
                type="url"
                value={reminderMeetLink}
                onChange={(e) => setReminderMeetLink(e.target.value)}
                placeholder="Optional Google Meet / Video link"
                className="px-3 py-1.5 rounded-xl border border-emerald-200 dark:border-emerald-900 bg-white dark:bg-gray-950"
              />
            </div>

            <div className="p-3 rounded-xl bg-white dark:bg-gray-950 border border-emerald-100 dark:border-emerald-900/50 text-[11px] text-gray-700 dark:text-gray-300 whitespace-pre-line max-h-32 overflow-y-auto">
              {activeReminder.body}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {activeReminder.whatsappUrl && (
                <a
                  href={activeReminder.whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                >
                  <Send size={12} /> Send via WhatsApp
                </a>
              )}
              {activeReminder.mailtoUrl && (
                <a
                  href={activeReminder.mailtoUrl}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold"
                >
                  <Mail size={12} /> Open Email Draft
                </a>
              )}
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(activeReminder.body);
                  toast.success('Reminder message copied!');
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 text-xs font-bold text-gray-700 dark:text-gray-200"
              >
                <Copy size={12} /> Copy Text
              </button>
            </div>
          </div>

          {/* Manager / COO Oversight Panel */}
          <div className="p-4 rounded-2xl bg-indigo-50/50 dark:bg-indigo-950/20 border border-indigo-200/70 dark:border-indigo-900/50 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-300 flex items-center gap-1.5">
                <ShieldCheck size={14} /> Manager &amp; COO Oversight Review
              </h4>
              {candidate.managerReviewedById && (
                <span className="text-[11px] text-indigo-600 dark:text-indigo-400">
                  Last reviewed by {empMap.get(candidate.managerReviewedById)?.name || 'Management'}
                </span>
              )}
            </div>

            {isLeadership ? (
              <div className="space-y-2.5">
                <div className="flex flex-wrap gap-2">
                  {HR_MANAGER_REVIEW_STATUSES.map((st) => (
                    <button
                      key={st.value}
                      type="button"
                      onClick={() => setReviewStatus(st.value)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                        reviewStatus === st.value
                          ? 'ring-2 ring-indigo-500 ' + st.colorClass
                          : 'bg-white dark:bg-gray-900 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-gray-700'
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
                <textarea
                  rows={2}
                  value={managerFeedback}
                  onChange={(e) => setManagerFeedback(e.target.value)}
                  placeholder="Leave Manager / COO review guidance or hiring approval note for HR..."
                  className="w-full px-3 py-2 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-white dark:bg-gray-950 text-xs"
                />
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleSaveManagerReview}
                    disabled={savingReview}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold"
                  >
                    {savingReview ? <Loader2 size={13} className="animate-spin" /> : <ShieldCheck size={13} />}
                    Save Review &amp; Notify HR
                  </button>
                </div>
              </div>
            ) : (
              <div className="text-xs text-gray-700 dark:text-gray-300">
                {candidate.managerFeedback ? (
                  <p className="bg-white dark:bg-gray-900 p-3 rounded-xl border border-indigo-100 dark:border-indigo-900">
                    <strong>Manager Note:</strong> {candidate.managerFeedback}
                  </p>
                ) : (
                  <p className="text-gray-500">No Manager / COO review feedback recorded yet.</p>
                )}
              </div>
            )}
          </div>

          {/* Multi-Round Interview Timeline */}
          <div className="space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
              Interview History ({candidate.interviews.length} Round
              {candidate.interviews.length === 1 ? '' : 's'})
            </h4>

            {candidate.interviews.length === 0 ? (
              <div className="p-6 text-center rounded-2xl border border-dashed border-gray-200 dark:border-gray-800 text-xs text-gray-500">
                No interviews logged yet for this candidate. Click <strong>Log Interview Round</strong> above.
              </div>
            ) : (
              <div className="space-y-3">
                {candidate.interviews.map((iv: HrInterviewRecord) => {
                  const interviewer = empMap.get(iv.interviewerId);
                  const outcomeMeta = HR_INTERVIEW_OUTCOMES.find((o) => o.value === iv.outcome);
                  const roundLabel =
                    HR_INTERVIEW_ROUNDS.find((r) => r.value === iv.roundType)?.label || iv.roundType;
                  const modeLabel =
                    HR_INTERVIEW_MODES.find((m) => m.value === iv.mode)?.label || iv.mode;

                  return (
                    <div
                      key={iv.id}
                      className="p-4 rounded-2xl bg-white dark:bg-gray-950/60 border border-gray-200/80 dark:border-gray-800 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="px-2 py-0.5 rounded-lg bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 text-[11px] font-black">
                            Round {iv.roundNumber}
                          </span>
                          <span className="text-sm font-bold text-gray-900 dark:text-white">
                            {roundLabel}
                          </span>
                          <span className="text-xs text-gray-500">({modeLabel})</span>
                          <span
                            className={`text-[11px] font-bold px-2 py-0.5 rounded-full border ${
                              outcomeMeta?.colorClass || 'bg-gray-100 text-gray-700'
                            }`}
                          >
                            {outcomeMeta?.label || iv.outcome}
                          </span>
                        </div>
                        <div className="flex items-center gap-3 text-xs text-gray-500">
                          <span className="inline-flex items-center gap-1">
                            <Calendar size={12} /> {iv.interviewDateIST}
                          </span>
                          <span>{iv.durationMinutes}m</span>
                          <span>By: {interviewer?.name || 'HR'}</span>
                          {iv.overallRating && (
                            <span className="inline-flex items-center gap-1 font-bold text-amber-600 dark:text-amber-400">
                              <Star size={12} className="fill-amber-500 text-amber-500" />
                              {iv.overallRating.toFixed(1)}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Rubric pills */}
                      {(iv.communicationScore ||
                        iv.salesAptitudeScore ||
                        iv.experienceScore ||
                        iv.attitudeScore) && (
                        <div className="flex flex-wrap gap-2 text-[11px]">
                          {iv.communicationScore && (
                            <span className="px-2 py-0.5 rounded-md bg-gray-100 dark:bg-gray-800">
                              Comm: <strong>{iv.communicationScore}/5</strong>
                            </span>
                          )}
                          {iv.salesAptitudeScore && (
                            <span className="px-2 py-0.5 rounded-md bg-gray-100 dark:bg-gray-800">
                              Sales Pitch: <strong>{iv.salesAptitudeScore}/5</strong>
                            </span>
                          )}
                          {iv.experienceScore && (
                            <span className="px-2 py-0.5 rounded-md bg-gray-100 dark:bg-gray-800">
                              Exp Fit: <strong>{iv.experienceScore}/5</strong>
                            </span>
                          )}
                          {iv.attitudeScore && (
                            <span className="px-2 py-0.5 rounded-md bg-gray-100 dark:bg-gray-800">
                              Attitude: <strong>{iv.attitudeScore}/5</strong>
                            </span>
                          )}
                        </div>
                      )}

                      {(iv.strengths || iv.concerns || iv.summaryNotes) && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                          {iv.strengths && (
                            <p className="p-2.5 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/20 text-emerald-900 dark:text-emerald-200">
                              <strong>Strengths:</strong> {iv.strengths}
                            </p>
                          )}
                          {iv.concerns && (
                            <p className="p-2.5 rounded-xl bg-rose-50/60 dark:bg-rose-950/20 text-rose-900 dark:text-rose-200">
                              <strong>Concerns:</strong> {iv.concerns}
                            </p>
                          )}
                          {iv.summaryNotes && (
                            <p className="sm:col-span-2 p-2.5 rounded-xl bg-gray-50 dark:bg-gray-900 text-gray-700 dark:text-gray-300">
                              <strong>Summary:</strong> {iv.summaryNotes}
                            </p>
                          )}
                        </div>
                      )}

                      {iv.managerComment && (
                        <div className="p-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-100 dark:border-indigo-900 text-xs text-indigo-900 dark:text-indigo-200">
                          <strong>
                            Manager Comment (
                            {empMap.get(iv.managerCommentedById || '')?.name || 'Management'}):
                          </strong>{' '}
                          {iv.managerComment}
                        </div>
                      )}

                      {isLeadership && (
                        <div className="pt-1">
                          {activeCommentIvId === iv.id ? (
                            <div className="flex gap-2">
                              <input
                                type="text"
                                value={ivCommentText}
                                onChange={(e) => setIvCommentText(e.target.value)}
                                placeholder="Add Manager/COO coaching comment on this interview..."
                                className="flex-1 px-3 py-1.5 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-white dark:bg-gray-900 text-xs"
                              />
                              <button
                                type="button"
                                onClick={() => handleSaveInterviewComment(iv.id)}
                                className="px-3 py-1.5 rounded-xl bg-indigo-600 text-white text-xs font-bold"
                              >
                                Post
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveCommentIvId(null);
                                  setIvCommentText('');
                                }}
                                className="px-2.5 py-1.5 rounded-xl text-xs text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setActiveCommentIvId(iv.id);
                                setIvCommentText(iv.managerComment || '');
                              }}
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                            >
                              <MessageSquare size={12} />{' '}
                              {iv.managerComment ? 'Edit Manager Comment' : 'Add Manager Comment'}
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

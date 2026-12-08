import { HrCandidateRecord } from '@/types';
import { normalizePhoneDigits } from './hrRecruitment';

export type HrReminderTemplateId =
  | 'interview_invite'
  | 'same_day_reminder'
  | 'no_show_reschedule'
  | 'offer_kyc_request'
  | 'joining_day_welcome';

export type HrReminderTemplate = {
  id: HrReminderTemplateId;
  label: string;
  shortLabel: string;
  subject: string;
  body: string;
  whatsappUrl: string | null;
  mailtoUrl: string | null;
};

export function formatWhatsAppPhoneIndia(phone?: string | null): string | null {
  const digits = normalizePhoneDigits(phone);
  if (digits.length === 10) return `91${digits}`;
  if (digits.length >= 11) return digits;
  return null;
}

export function buildHrReminderTemplates(params: {
  candidate: HrCandidateRecord;
  hrName?: string;
  interviewDate?: string;
  interviewTime?: string;
  meetingLink?: string;
}): HrReminderTemplate[] {
  const { candidate, hrName = 'HR Team, Metachasm Enterprises (The Golden Fork)' } = params;
  const firstName = candidate.fullName.trim().split(/\s+/)[0] || candidate.fullName;
  const role = candidate.roleApplied || 'Sales Executive';
  const ivDate =
    params.interviewDate ||
    candidate.interviews?.[0]?.interviewDateIST ||
    candidate.nextFollowUpDate ||
    'upcoming scheduled date';
  const ivTime = params.interviewTime || 'your scheduled slot';
  const joinDate = candidate.expectedJoiningDate || 'your confirmed joining date';
  const meetLine = params.meetingLink
    ? `\nMeeting Link: ${params.meetingLink}`
    : '\nMode: Phone / Video (link will be shared 15 mins prior)';

  const waPhone = formatWhatsAppPhoneIndia(candidate.phone);
  const email = (candidate.email || '').trim();

  const rawTemplates: {
    id: HrReminderTemplateId;
    label: string;
    shortLabel: string;
    subject: string;
    body: string;
  }[] = [
    {
      id: 'interview_invite',
      label: 'Interview Invitation & Confirmation',
      shortLabel: 'Interview Invite',
      subject: `Interview Confirmation — ${role} at The Golden Fork (Metachasm Enterprises)`,
      body: `Hi ${firstName},\n\nThank you for applying for the ${role} role at The Golden Fork (Metachasm Enterprises).\n\nYour interview is scheduled for ${ivDate} at ${ivTime}.${meetLine}\n\nPlease reply "CONFIRMED" to lock your slot and keep a quiet environment ready.\n\nWarm regards,\n${hrName}`,
    },
    {
      id: 'same_day_reminder',
      label: '1-Hour Interview Reminder (Anti No-Show)',
      shortLabel: '1-Hr Reminder',
      subject: `Reminder: Your ${role} Interview Today — The Golden Fork`,
      body: `Hi ${firstName},\n\nQuick reminder for your ${role} interview with The Golden Fork today (${ivDate}, ${ivTime}).${meetLine}\n\nLooking forward to speaking with you shortly! Reply if you need any help joining.\n\nBest,\n${hrName}`,
    },
    {
      id: 'no_show_reschedule',
      label: 'No-Show / Missed Interview Reschedule',
      shortLabel: 'Reschedule',
      subject: `Missed Interview Follow-Up — ${role} at The Golden Fork`,
      body: `Hi ${firstName},\n\nWe missed connecting with you for your ${role} interview on ${ivDate}.\n\nIf you are still interested in joining The Golden Fork sales team, please reply with two available time slots tomorrow so we can reschedule.\n\nBest regards,\n${hrName}`,
    },
    {
      id: 'offer_kyc_request',
      label: 'Offer Congratulations & KYC Checklist',
      shortLabel: 'Offer & KYC',
      subject: `Offer & Pre-Onboarding KYC — ${role} at The Golden Fork`,
      body: `Congratulations ${firstName}!\n\nWe are excited to extend an offer for the ${role} position at Metachasm Enterprises (The Golden Fork)${
        candidate.offeredCtcMonthly
          ? ` (Offered Monthly Base: Rs. ${candidate.offeredCtcMonthly.toLocaleString('en-IN')}/month + performance incentives)`
          : ''
      }.\n\nExpected Joining Date: ${joinDate}\n\nTo complete your pre-onboarding before Day 1, please reply with:\n1. PAN Card photo / number\n2. Aadhaar Card (masked/front & back)\n3. Bank Account & IFSC for payouts\n4. Signed Offer / Agreement PDF\n\nWelcome aboard!\n${hrName}`,
    },
    {
      id: 'joining_day_welcome',
      label: 'Day-1 Joining Reminder & Onboarding Steps',
      shortLabel: 'Day-1 Welcome',
      subject: `Welcome to The Golden Fork! Day-1 Joining Details (${joinDate})`,
      body: `Hi ${firstName},\n\nExcited to welcome you to The Golden Fork as ${role} on ${joinDate}!\n\nDay-1 Checklist:\n• Keep your Google email ready for CRM login activation\n• Ensure PAN, Aadhaar & signed agreement are submitted\n• Join the morning induction & product walkthrough on time\n\nReply "READY" to confirm your joining tomorrow.\n\nSee you soon,\n${hrName}`,
    },
  ];

  return rawTemplates.map((t) => ({
    ...t,
    whatsappUrl: waPhone ? `https://wa.me/${waPhone}?text=${encodeURIComponent(t.body)}` : null,
    mailtoUrl: email
      ? `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(
          t.subject
        )}&body=${encodeURIComponent(t.body)}`
      : null,
  }));
}

'use client';

import jsPDF from 'jspdf';
import { HrCandidateRecord } from '@/types';
import { getRoleCompensationDefaults } from './hrRecruitment';

type OfferTermsSummary = {
  title: string;
  probationLine: string;
  postProbationLine: string;
  incentiveLine: string;
  expectations: string[];
};

function getRoleOfferTerms(candidate: HrCandidateRecord): OfferTermsSummary {
  const role = candidate.roleApplied || 'Sales Executive';
  const defaults = getRoleCompensationDefaults(role);
  const offeredOverride = candidate.offeredCtcMonthly;

  if (role === 'Closer') {
    const probPay = offeredOverride || defaults.probationSalary;
    return {
      title: 'OFFER OF ENGAGEMENT — DEAL CLOSER',
      probationLine: `Rs. ${probPay.toLocaleString('en-IN')} / month fixed base during 2-Month Probation`,
      postProbationLine: `Rs. ${defaults.baseSalary.toLocaleString('en-IN')} / month fixed base from Month 3 onward (upon probation clearance)`,
      incentiveLine:
        '10% sales incentive on settled Net Annual Revenue (excluding 18% GST), with 100% conversion credit on closed deals.',
      expectations: [
        'Work daily COO/Manager-allocated queue of 10 fresh leads plus active Carry-Over follow-up leads.',
        'Maintain an 8-hour tracked closing workday with timely CRM disposition updates on every assigned lead.',
        'Submit the mandatory End-of-Day (EOD) Closer Report by 9:00 PM IST daily.',
      ],
    };
  }

  if (role === 'Part-Time Sales Executive') {
    const probPay = offeredOverride || defaults.probationSalary;
    return {
      title: 'OFFER OF ENGAGEMENT — PART-TIME FIELD SALES & DEMO EXECUTIVE',
      probationLine: `Month 1 Probation: Rs. ${probPay.toLocaleString('en-IN')} fixed fee upon >= 15 CRM-verified live demos & qualifying Net Revenue tier`,
      postProbationLine: `Month 2+ Standard: Rs. ${defaults.baseSalary.toLocaleString('en-IN')} / month fixed base upon meeting quota (>= Rs. 59,950 Net Annual Revenue + 15 verified demos), or 30% of settled Net Annual Revenue if under quota`,
      incentiveLine:
        '20% uncapped over-quota accelerator above Rs. 60,000/month Net Annual Revenue + Rs. 60,000 cumulative milestone bonus per Rs. 12,00,000 settled Net Revenue + 90-day upsell window.',
      expectations: [
        'Conduct in-person restaurant/hospitality demonstrations of The Golden Fork modular platform.',
        'Log all leads, demo proofs, and 14-day free trial enrollments accurately in the CRM.',
        'Revenue credit applies strictly to settled annual subscriptions cleared into Metachasm Enterprises bank account (excluding 18% GST).',
      ],
    };
  }

  if (role === 'Sales Executive') {
    const probPay = offeredOverride || defaults.probationSalary;
    return {
      title: 'OFFER OF ENGAGEMENT — FULL-TIME SALES EXECUTIVE',
      probationLine: `Month 1 Probation: Rs. ${probPay.toLocaleString('en-IN')} base salary upon achieving >= 2 settled annual sales`,
      postProbationLine: `Month 2+ Standard: Rs. ${defaults.baseSalary.toLocaleString('en-IN')} / month base salary upon achieving >= 5 settled annual sales (Rs. 9,000/sale if below quota)`,
      incentiveLine:
        'Rs. 5,000 performance bonus per settled sale above monthly quota (5) + Rs. 1,00,000 milestone bonus every 100 cumulative settled sales.',
      expectations: [
        'Source, qualify, and demonstrate The Golden Fork modular hospitality suite to restaurants, cafes, cloud kitchens, and hotels.',
        'Maintain accurate daily lead logging, pricing configuration, and follow-up discipline inside the CRM.',
        'All payouts are calculated strictly on settled annual subscriptions (excluding 18% GST) and subject to applicable TDS.',
      ],
    };
  }

  const monthlyPay = offeredOverride || defaults.baseSalary;
  return {
    title: `OFFER OF ENGAGEMENT — ${role.toUpperCase()}`,
    probationLine: `Offered Monthly Compensation: Rs. ${monthlyPay.toLocaleString('en-IN')} / month`,
    postProbationLine: `Probation Duration: ${defaults.probationDuration} month(s) subject to performance & operational KPI review`,
    incentiveLine: 'Performance bonuses and variable incentives as defined in company policy.',
    expectations: [
      'Adhere to Metachasm Enterprises CRM operational workflows, reporting standards, and confidentiality obligations.',
      'Complete pre-joining KYC verification (PAN, Aadhaar, Bank details) prior to onboarding activation.',
    ],
  };
}

export function downloadCandidateOfferLetterPdf(params: {
  candidate: HrCandidateRecord;
  hrName?: string;
  issueDateIST?: string;
}) {
  const { candidate, hrName = 'HR Department', issueDateIST } = params;
  const doc = new jsPDF();
  const terms = getRoleOfferTerms(candidate);
  const issueDate = issueDateIST || new Date().toISOString().slice(0, 10);
  const joinDate = candidate.expectedJoiningDate || 'To be confirmed upon acceptance';

  // Top Header Banner
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, 210, 34, 'F');

  doc.setFontSize(20);
  doc.setTextColor(255, 255, 255);
  doc.text('METACHASM ENTERPRISES', 105, 15, { align: 'center' });

  doc.setFontSize(10);
  doc.setTextColor(251, 191, 36);
  doc.text('THE GOLDEN FORK — HOSPITALITY OS & EXECUTIVE CRM', 105, 23, { align: 'center' });

  doc.setFontSize(8.5);
  doc.setTextColor(203, 213, 225);
  doc.text('Company PAN: DRPPM2400H  |  Official Offer & Engagement Letter', 105, 29.5, {
    align: 'center',
  });

  // Document Title
  doc.setFontSize(12.5);
  doc.setTextColor(15, 23, 42);
  doc.text(terms.title, 105, 45, { align: 'center' });

  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.4);
  doc.line(18, 49, 192, 49);

  // Meta & Candidate Details
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  doc.text(`Date of Issue: ${issueDate}`, 18, 57);
  doc.text(`Ref ID: TGF-HR-${candidate.id.slice(0, 8).toUpperCase()}`, 192, 57, {
    align: 'right',
  });

  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text(`To: ${candidate.fullName}`, 18, 66);
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  doc.text(`Phone: ${candidate.phone}   |   Email: ${candidate.email || 'Not Provided'}`, 18, 72);
  if (candidate.city) {
    doc.text(`Location: ${candidate.city}`, 18, 78);
  }

  let y = candidate.city ? 88 : 83;

  // Intro paragraph
  doc.setFontSize(10);
  doc.setTextColor(30, 41, 59);
  const intro = `Dear ${candidate.fullName}, following your recent interview(s) with Metachasm Enterprises, we are delighted to offer you the position of ${candidate.roleApplied} for The Golden Fork. Your expected joining date is ${joinDate}.`;
  const introLines = doc.splitTextToSize(intro, 174);
  doc.text(introLines, 18, y);
  y += introLines.length * 5.2 + 6;

  // Compensation Box
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(18, y, 174, 52, 3, 3, 'FD');

  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text('Compensation & Performance Structure', 23, y + 8);

  doc.setFontSize(9.2);
  doc.setTextColor(51, 65, 85);
  const compLines = [
    `• Role: ${candidate.roleApplied}`,
    `• Probation Terms: ${terms.probationLine}`,
    `• Post-Probation Terms: ${terms.postProbationLine}`,
    `• Incentives & Milestones: ${terms.incentiveLine}`,
  ];
  let cy = y + 15;
  for (const line of compLines) {
    const wrapped = doc.splitTextToSize(line, 164);
    doc.text(wrapped, 23, cy);
    cy += wrapped.length * 4.5 + 1.5;
  }

  y = Math.max(y + 58, cy + 6);

  // Key Role Commitments
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text('Key Role Responsibilities & Settlement Rules', 18, y);
  y += 6.5;

  doc.setFontSize(9.2);
  doc.setTextColor(51, 65, 85);
  for (const exp of terms.expectations) {
    const wrapped = doc.splitTextToSize(`• ${exp}`, 172);
    doc.text(wrapped, 20, y);
    y += wrapped.length * 4.6 + 2;
  }

  y += 4;
  // Pre-Joining KYC Requirements
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text('Pre-Joining KYC & Documentation Checklist', 18, y);
  y += 6.5;

  const maskedAadhaar =
    candidate.aadhaarNumber && candidate.aadhaarNumber.length >= 4
      ? `XXXX-XXXX-${candidate.aadhaarNumber.slice(-4)}`
      : 'Pending Submission';
  doc.setFontSize(9.2);
  doc.setTextColor(51, 65, 85);
  const kycLines = [
    `• PAN Verification: ${candidate.panNumber || 'Pending Submission'} (${candidate.kycPanVerified ? 'Verified' : 'Required before Day 1'})`,
    `• Aadhaar Verification: ${maskedAadhaar} (${candidate.kycAadhaarVerified ? 'Verified' : 'Required before Day 1'})`,
    `• Bank / Payout Details: ${candidate.kycBankVerified ? 'Verified' : 'Required before first payout'}`,
    '• Confidentiality & IP: All leads, merchant contacts, pricing proposals, and CRM data remain exclusive property of Metachasm Enterprises.',
  ];
  for (const line of kycLines) {
    const wrapped = doc.splitTextToSize(line, 172);
    doc.text(wrapped, 20, y);
    y += wrapped.length * 4.5 + 1.5;
  }

  // Signatures
  const sigY = Math.min(266, Math.max(y + 14, 235));
  doc.setDrawColor(148, 163, 184);
  doc.line(18, sigY, 85, sigY);
  doc.line(125, sigY, 192, sigY);

  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);
  doc.text('For Metachasm Enterprises', 18, sigY + 5);
  doc.setTextColor(100, 116, 139);
  doc.text(`Issued by: ${hrName}`, 18, sigY + 10);

  doc.setTextColor(15, 23, 42);
  doc.text(`Accepted by: ${candidate.fullName}`, 125, sigY + 5);
  doc.setTextColor(100, 116, 139);
  doc.text('Signature & Date', 125, sigY + 10);

  // Footer
  doc.setFontSize(7.5);
  doc.setTextColor(148, 163, 184);
  doc.text(
    'Generated via The Golden Fork Executive CRM — Valid subject to pre-joining KYC verification and acceptance.',
    105,
    288,
    { align: 'center' }
  );

  const safeSlug = candidate.fullName.replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '');
  doc.save(`GoldenFork_Offer_${safeSlug}_${issueDate}.pdf`);
}

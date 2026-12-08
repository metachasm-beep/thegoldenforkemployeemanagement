export type HrInterviewQuestion = {
  question: string;
  goodSignal: string;
  redFlag: string;
};

export type HrRoleScript = {
  role: string;
  headline: string;
  durationSuggestion: string;
  roleplayPrompt: {
    scenario: string;
    objectionToThrow: string;
    passingCriteria: string;
  };
  questions: HrInterviewQuestion[];
  rubricGuide: {
    communication: string;
    salesAptitude: string;
    experience: string;
    attitude: string;
  };
};

export const HR_INTERVIEW_SCRIPTS: Record<string, HrRoleScript> = {
  'Sales Executive': {
    role: 'Sales Executive',
    headline: 'Full-Time Hospitality SaaS Field & Inside Sales Screening',
    durationSuggestion: '20–25 mins',
    roleplayPrompt: {
      scenario:
        'Ask candidate to pitch The Golden Fork restaurant OS (POS, QR Ordering, Kitchen Display, Inventory) to you as a busy café owner.',
      objectionToThrow:
        '"I already use Petpooja / manual billing and I don\'t have time to switch software right now."',
      passingCriteria:
        'Acknowledges current tool without bashing it, asks 1–2 discovery questions (pain points: order leakage, billing speed, aggregator fees), and pivots to a quick 10-minute live demo.',
    },
    questions: [
      {
        question: 'Walk me through the toughest B2B or field sale you closed from cold outreach.',
        goodSignal: 'Specific metrics, clear objection overcome, owns the outcome.',
        redFlag: 'Vague team credit only, blames pricing or leads for misses.',
      },
      {
        question: 'How do you structure a day to capture 10–15 qualified local restaurant leads?',
        goodSignal: 'Mentions territory clustering, off-peak visits (2–5 PM), owner/decision-maker ask.',
        redFlag: 'Plans to visit restaurants during lunch/dinner rush or only drops brochures.',
      },
      {
        question: 'Our Month 1 probation requires ≥2 closed sales (₹15k base) and Month 2+ targets 5 sales (₹45k base + ₹5k/extra sale). How do you feel about target-linked pay?',
        goodSignal: 'Energized by upside, asks about average deal cycle and demo conversion rate.',
        redFlag: 'Hesitant about accountability or expects high fixed pay with no quota.',
      },
    ],
    rubricGuide: {
      communication: 'Clear English/Hindi fluency, confident voice modulation, listens before pitching.',
      salesAptitude: 'Asks discovery questions, handles price/competitor objection calmly, closes for next step.',
      experience: 'Prior F&B, SaaS, POS, fintech, or local merchant acquisition background.',
      attitude: 'High hustle, coachable when given feedback during roleplay, reliable follow-through.',
    },
  },
  'Part-Time Sales Executive': {
    role: 'Part-Time Sales Executive',
    headline: 'Part-Time Field Sales & Live Product Demonstration Screening',
    durationSuggestion: '15–20 mins',
    roleplayPrompt: {
      scenario:
        'Ask candidate to walk into a restaurant counter (you play the manager) and secure a 10-minute live tablet demo or 14-day free trial enrollment.',
      objectionToThrow:
        '"Send the brochure on WhatsApp, the owner is not here right now."',
      passingCriteria:
        'Gets the owner\'s direct contact / exact return window, books a concrete follow-up slot, or demonstrates 1 quick killer feature on screen before leaving.',
    },
    questions: [
      {
        question: 'Which days and hours each week can you consistently dedicate to on-ground restaurant visits?',
        goodSignal: 'Clear weekly schedule (15–25 hrs/week) aligned with afternoon owner availability.',
        redFlag: 'Uncertain schedule, heavy college/job clashes during daytime hours.',
      },
      {
        question: 'The role requires at least 15 CRM-verified live demos/month plus ₹59,950 Net Annual Revenue quota (₹6k M1 probation → ₹18k base + 20% over-quota accelerator). Does that fit your goals?',
        goodSignal: 'Understands demo-to-close math, motivated by 20% uncapped accelerator.',
        redFlag: 'Confused by demo verification or unwilling to do in-person visits.',
      },
      {
        question: 'Tell me about a time you learned a new digital app or product quickly and explained it to someone non-technical.',
        goodSignal: 'Simple, jargon-free explanation style; comfortable on smartphone/tablet.',
        redFlag: 'Struggles to simplify features or gets impatient.',
      },
    ],
    rubricGuide: {
      communication: 'Approachable, polite, clear demo delivery suitable for restaurant owners.',
      salesAptitude: 'Comfortable cold walking into venues and securing live demos/trials.',
      experience: 'Local city familiarity, prior field marketing, hospitality, or campus sales.',
      attitude: 'Self-starter, punctual, disciplined with daily CRM logging.',
    },
  },
  Closer: {
    role: 'Closer',
    headline: 'High-Ticket Deal Closer (COO-Monitored Daily 10-Lead Desk)',
    durationSuggestion: '25–35 mins',
    roleplayPrompt: {
      scenario:
        'You are a multi-outlet restaurant owner who received a demo from a Sales Executive 3 days ago. Candidate must close an annual modular subscription today.',
      objectionToThrow:
        '"Your annual price plus 18% GST feels steep upfront. Give me 3 months free or let me pay monthly without commitment."',
      passingCriteria:
        'Frames annual ROI against monthly savings/leakage, holds price integrity (uses modular scoping or 14-day structured trial rather than panic-discounting), asks directly for settlement today.',
    },
    questions: [
      {
        question: 'What was your average close rate and monthly closed revenue in your previous closing role?',
        goodSignal: 'Knows exact funnel numbers (connect rate, demo-to-close %, ACV, monthly revenue).',
        redFlag: 'Cannot state personal numbers or only did lead generation without closing payment.',
      },
      {
        question: 'You will receive 10 fresh leads daily from the COO (plus Carry-Over follow-ups), work an 8-hour tracked shift, and submit a mandatory EOD report by 9:00 PM IST. Walk me through how you run a 10-lead day.',
        goodSignal: 'Structured call blocks (morning fresh dials, afternoon scheduled demos, evening follow-ups + EOD wrap).',
        redFlag: 'Dislikes CRM tracking, time-tracking, or daily accountability.',
      },
      {
        question: 'Comp is ₹30k/mo during 2-month probation, ₹60k/mo post-probation, plus 10% incentive on settled Net Annual Revenue. What monthly closing target would you set for yourself?',
        goodSignal: 'Ambitious, calculates earnings reverse-engineered from 10 leads/day.',
        redFlag: 'Only focused on base salary without hunger for the 10% closing incentive.',
      },
    ],
    rubricGuide: {
      communication: 'Executive presence, crisp articulation, strong control of the call.',
      salesAptitude: 'Elite objection handling, urgency creation, clean close for payment settlement.',
      experience: 'Proven B2B SaaS / high-ticket tele-closing or consultative closing track record.',
      attitude: 'Thrives under daily 10-lead KPIs, transparent on EOD reporting, zero excuses.',
    },
  },
  'Team Lead': {
    role: 'Team Lead',
    headline: 'Sales Team Lead & Field Coaching Assessment',
    durationSuggestion: '25–30 mins',
    roleplayPrompt: {
      scenario:
        'A probation Sales Executive has logged 25 leads in 2 weeks but 0 conversions. Roleplay a 3-minute coaching huddle.',
      objectionToThrow:
        '"All restaurant owners in my area say they have no budget right now."',
      passingCriteria:
        'Diagnoses call/demo quality with data, runs a quick pitch drill, sets 48-hour measurable action plan instead of lecturing.',
    },
    questions: [
      {
        question: 'How many reps have you managed, and how did you turn around an underperforming executive?',
        goodSignal: 'Hands-on call/field shadowing, specific before/after conversion uplift.',
        redFlag: 'Purely administrative management without active selling/coaching.',
      },
      {
        question: 'How do you balance hitting team monthly targets while keeping CRM hygiene accurate?',
        goodSignal: 'Daily morning standup + EOD pipeline audit routine.',
        redFlag: 'Treats CRM updates as optional paperwork.',
      },
    ],
    rubricGuide: {
      communication: 'Inspiring, direct, structured leadership communication.',
      salesAptitude: 'Can personally close deals and teach objection frameworks to juniors.',
      experience: 'Prior team leadership in field sales, SaaS, or hospitality distribution.',
      attitude: 'Accountable for team numbers, empathetic yet firm on probation standards.',
    },
  },
};

export function getInterviewScriptForRole(role: string): HrRoleScript {
  return HR_INTERVIEW_SCRIPTS[role] || HR_INTERVIEW_SCRIPTS['Sales Executive'];
}

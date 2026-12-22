// 2027 Plan Data & Domain Configuration
// Drafted December 21, 2026

export const PLAN_META = {
  title: '2027 Plan',
  drafted: '2026-12-21',
  subtitle:
    'Deadlines and weekly numbers are proposals — customize any target, move league night, or add personal dates anytime.',
};

export const CATEGORIES = {
  fitness: { id: 'fitness', label: 'Fitness & Wake-up', short: 'Fitness', colorVar: '--cat-fitness' },
  character: { id: 'character', label: 'Better Man', short: 'Character', colorVar: '--cat-character' },
  job: { id: 'job', label: '$200k Job', short: '$200k Job', colorVar: '--cat-job' },
  sidebiz: { id: 'sidebiz', label: '$5k/mo Side Biz', short: 'Side Biz', colorVar: '--cat-sidebiz' },
  trust: { id: 'trust', label: 'House Trust', short: 'Trust', colorVar: '--cat-trust' },
  relationships: { id: 'relationships', label: 'Relationships', short: 'People', colorVar: '--cat-relationships' },
  leagues: { id: 'leagues', label: 'Leagues', short: 'Leagues', colorVar: '--cat-leagues' },
  life: { id: 'life', label: 'Money, Health & Rest', short: 'Life', colorVar: '--cat-life' },
};

export const QUARTERS = [
  {
    id: 'Q1',
    name: 'Q1 (Jan–Mar)',
    months: [1, 2, 3],
    push: 'Habits, trust, job search',
    doneBy: 'Trust signed, deeds recorded, routine steady',
    accent: 'trust',
  },
  {
    id: 'Q2',
    name: 'Q2 (Apr–Jun)',
    months: [4, 5, 6],
    push: 'Land the job',
    doneBy: '$200k offer signed, side business chosen & first sale made',
    accent: 'job',
  },
  {
    id: 'Q3',
    name: 'Q3 (Jul–Sep)',
    months: [7, 8, 9],
    push: 'Grow side income',
    doneBy: '$2,000 a month in side business profit',
    accent: 'sidebiz',
  },
  {
    id: 'Q4',
    name: 'Q4 (Oct–Dec)',
    months: [10, 11, 12],
    push: 'Scale and review',
    doneBy: '$5,000 a month profit & 3-month savings built',
    accent: 'character',
  },
];

// Default weekly rhythm (dayOfWeek: 1 = Monday ... 7 = Sunday in ISO Temporal)
export const BASE_WEEKLY_RHYTHM = {
  1: {
    dayName: 'Monday',
    shortName: 'Mon',
    summary: 'Gym, applications',
    items: [
      { id: 'gym-mon', label: 'Gym (Full Body)', category: 'fitness', type: 'gym' },
      { id: 'apps-mon', label: 'Tailored Job Applications & Outreach', category: 'job', activeMonths: [1, 2, 3, 4, 5, 6] },
    ],
  },
  2: {
    dayName: 'Tuesday',
    shortName: 'Tue',
    summary: 'Run, side business',
    items: [
      { id: 'run-tue', label: 'Run (2–2.5 mi)', category: 'fitness', type: 'run', milesJan: 2, milesAfter: 2.5 },
      { id: 'biz-tue', label: 'Side Business Work Block', category: 'sidebiz' },
    ],
  },
  3: {
    dayName: 'Wednesday',
    shortName: 'Wed',
    summary: 'Gym, call someone',
    items: [
      { id: 'gym-wed', label: 'Gym (Full Body)', category: 'fitness', type: 'gym' },
      { id: 'call-wed', label: 'Call Someone Close', category: 'relationships' },
    ],
  },
  4: {
    dayName: 'Thursday',
    shortName: 'Thu',
    summary: 'Run, side business',
    items: [
      { id: 'run-thu', label: 'Run (2–2.5 mi)', category: 'fitness', type: 'run', milesJan: 2, milesAfter: 2.5 },
      { id: 'biz-thu', label: 'Side Business Work Block', category: 'sidebiz' },
    ],
  },
  5: {
    dayName: 'Friday',
    shortName: 'Fri',
    summary: 'Gym, date or friends',
    items: [
      { id: 'gym-fri', label: 'Gym (Full Body)', category: 'fitness', type: 'gym' },
      { id: 'social-fri', label: 'Planned Date or Friends / Family Time', category: 'relationships' },
    ],
  },
  6: {
    dayName: 'Saturday',
    shortName: 'Sat',
    summary: 'Long run, side business block',
    items: [
      { id: 'run-sat', label: 'Long Run (3+ mi)', category: 'fitness', type: 'run', milesJan: 3, milesAfter: 3.5 },
      { id: 'biz-sat', label: 'Side Business Deep Block', category: 'sidebiz' },
      { id: 'call-sat', label: 'Second Close Call / Deliberate Kind Act', category: 'relationships' },
    ],
  },
  7: {
    dayName: 'Sunday',
    shortName: 'Sun',
    summary: 'Rest, league, 30-minute review',
    items: [
      { id: 'rest-sun', label: 'Rest Evening (Nothing to Achieve)', category: 'life' },
      { id: 'chess-sun', label: 'Weekly Rated / League Chess Game', category: 'leagues' },
      { id: 'review-sun', label: '30-Minute Sunday Review & Top 3 Priorities', category: 'character', isReview: true },
    ],
  },
};

export const CHARACTER_TRAITS = [
  {
    id: 'decisive',
    name: 'Decisive',
    cue: 'Write top 3 priorities each Sunday. Decide small things within a day and big ones by a date you set.',
  },
  {
    id: 'calm',
    name: 'Calm',
    cue: 'Before answering anything heated, pause, breathe, and ask one question. Then say what you want to resolve.',
  },
  {
    id: 'noComplain',
    name: 'No Complaining',
    cue: 'When you catch a complaint, turn it into a clear request or an action.',
  },
  {
    id: 'goodToLoved',
    name: 'Good to Loved Ones',
    cue: 'One deliberate act a week for someone close, without being asked.',
  },
];

// All fixed & proposed deadlines from the plan (ISO PlainDate strings)
export const PLAN_MILESTONES = [
  // Before January 1 (Prep Week Dec 21–31, 2026)
  {
    id: 'prep-calendar',
    date: '2026-12-22',
    title: 'Put all 2027 deadlines in calendar',
    category: 'character',
    phase: 'Before Jan 1',
    detail: 'Lock in deadlines, adjust any dates that do not fit, and export to your personal calendar if desired.',
    critical: false,
  },
  {
    id: 'prep-physical',
    date: '2026-12-23',
    title: 'Book annual physical exam',
    category: 'life',
    phase: 'Before Jan 1',
    detail: 'Book physical before Feb 15 so you are medically cleared for flag football league.',
    critical: false,
  },
  {
    id: 'prep-attorney-refs',
    date: '2026-12-24',
    title: 'Ask 2 people for Arizona estate attorney referrals',
    category: 'trust',
    phase: 'Before Jan 1',
    detail: 'Get trusted referrals early to hire by Jan 31 for Rio Rico & Nogales house trust.',
    critical: false,
  },
  {
    id: 'prep-first-review',
    date: '2026-12-27',
    title: 'First Sunday Review',
    category: 'character',
    phase: 'Before Jan 1',
    detail: 'Run your baseline 30-minute Sunday review and set your Top 3 priorities for Week 1 of 2027.',
    critical: true,
  },

  // January 2027
  {
    id: 'jan1-kickoff',
    date: '2027-01-01',
    title: '2027 Kickoff — Q1 Main Push Begins',
    category: 'character',
    phase: 'Q1',
    detail: 'Q1 focus: Habits, trust, job search. In bed by 10:30 PM (phone out of reach), wake at 6:30 AM.',
    critical: false,
  },
  {
    id: 'jan10-lifts',
    date: '2027-01-10',
    title: 'Record starting gym lifts',
    category: 'fitness',
    phase: 'Q1',
    detail: 'Log baseline working weights/PRs so you can retest at the end of each quarter.',
    critical: true,
  },
  {
    id: 'jan10-job-target',
    date: '2027-01-10',
    title: 'Define $200k target role, industry & location',
    category: 'job',
    phase: 'Q1',
    detail: 'Verify market data confirms the target role really pays $200k+ in total compensation.',
    critical: true,
  },
  {
    id: 'jan10-15-people',
    date: '2027-01-10',
    title: 'List 15 close people & add birthdays to calendar',
    category: 'relationships',
    phase: 'Q1',
    detail: 'Identify the 15 people you refuse to drift from and save their birthdays in your Relationships roster.',
    critical: true,
  },
  {
    id: 'jan15-trust-docs',
    date: '2027-01-15',
    title: 'Trust: Gather Rio Rico & Nogales deeds, parcels, mortgages & insurance',
    category: 'trust',
    phase: 'Q1',
    detail: 'Gather current deeds, parcel numbers, mortgage statements, and insurance policies for both houses. Confirm who is on title.',
    critical: true,
  },
  {
    id: 'jan15-football-reg',
    date: '2027-01-15',
    title: 'Register for Flag Football league (Volo)',
    category: 'leagues',
    phase: 'Q1',
    detail: 'Pick Sunday 5v5 Men’s (Avondale, starts Jan 31) or Monday 7v7 Coed (starts Jan 25). Get cleared by a doctor if no recent physical.',
    critical: true,
  },
  {
    id: 'jan21-volo-closes',
    date: '2027-01-21',
    title: 'Volo Flag Football registration closes',
    category: 'leagues',
    phase: 'Q1',
    detail: 'Hard cutoff for Volo Phoenix/Avondale winter registration.',
    critical: false,
  },
  {
    id: 'jan25-volo-mon',
    date: '2027-01-25',
    title: 'Volo Coed 7v7 Monday League starts',
    category: 'leagues',
    phase: 'Q1',
    detail: 'Start date if you chose the Volo Coed 7v7 Monday league.',
    critical: false,
  },
  {
    id: 'jan31-wake-steady',
    date: '2027-01-31',
    title: '6:30 AM wake-up steady (5/7 days)',
    category: 'fitness',
    phase: 'Q1',
    detail: 'Bed by 10:30 PM with phone out of reach; hitting 6:30 AM at least 5 days a week consistently.',
    critical: true,
  },
  {
    id: 'jan31-resume-30',
    date: '2027-01-31',
    title: 'Finish resume & LinkedIn, list 30 target companies, spot skill gaps',
    category: 'job',
    phase: 'Q1',
    detail: 'Complete resume/LinkedIn overhaul, build 30-company target list, and identify any credential or skill gaps.',
    critical: true,
  },
  {
    id: 'jan31-hire-attorney',
    date: '2027-01-31',
    title: 'Trust: Hire an Arizona estate attorney',
    category: 'trust',
    phase: 'Q1',
    detail: 'Engage AZ estate attorney to draft trust, will, powers of attorney, and deed transfer strategy.',
    critical: true,
  },
  {
    id: 'jan31-chess-join',
    date: '2027-01-31',
    title: 'Join a Chess club or league',
    category: 'leagues',
    phase: 'Q1',
    detail: 'Join an in-person club or online rated league and commit to 1 rated/league game every week.',
    critical: true,
  },
  {
    id: 'jan31-volo-sun',
    date: '2027-01-31',
    title: 'Volo Men’s 5v5 Sunday League (Avondale) starts',
    category: 'leagues',
    phase: 'Q1',
    detail: 'Start date if you chose the Volo Men’s 5v5 Sunday league in Avondale.',
    critical: false,
  },
  {
    id: 'jan31-budget',
    date: '2027-01-31',
    title: 'Set 2027 monthly budget & consult tax pro plan',
    category: 'life',
    phase: 'Q1',
    detail: 'Establish monthly budget toward 3 months of expenses saved by Dec 31. Plan side-income tax withholding.',
    critical: false,
  },

  // February 2027
  {
    id: 'feb1-8miles',
    date: '2027-02-01',
    title: 'Reach 8+ miles/week running — hold all year',
    category: 'fitness',
    phase: 'Q1',
    detail: 'Transition from January ramp-up to 8+ miles every week (e.g., Tue 2.5, Thu 2.5, Sat 3.5).',
    critical: true,
  },
  {
    id: 'feb1-job-sprint',
    date: '2027-02-01',
    title: 'Job Sprint begins: 5 tailored apps + 5 field convos/week',
    category: 'job',
    phase: 'Q1',
    detail: 'Runs February through May: 5 tailored applications and 5 conversations with people in the field every week.',
    critical: false,
  },
  {
    id: 'feb15-sidebiz-ideas',
    date: '2027-02-15',
    title: 'Side Biz: List 3 skill-based ideas & talk to 10 possible customers',
    category: 'sidebiz',
    phase: 'Q1',
    detail: 'Build on skills you already have. Validate pain points with 10 real conversations before building.',
    critical: true,
  },
  {
    id: 'feb15-physical',
    date: '2027-02-15',
    title: 'Complete annual physical exam',
    category: 'life',
    phase: 'Q1',
    detail: 'Health baseline completed & cleared for leagues/running.',
    critical: true,
  },
  {
    id: 'feb28-trustee',
    date: '2027-02-28',
    title: 'Trust: Decide trustee, successor trustee & beneficiaries',
    category: 'trust',
    phase: 'Q1',
    detail: 'Finalize roles and distribution instructions with your Arizona estate attorney.',
    critical: true,
  },

  // March 2027
  {
    id: 'mar15-trust-sign',
    date: '2027-03-15',
    title: 'Trust: Sign & notarize trust, will, and powers of attorney',
    category: 'trust',
    phase: 'Q1',
    detail: 'Execute and notarize all estate documents. Remember: signing alone is not enough — deeds must be recorded!',
    critical: true,
  },
  {
    id: 'mar28-q1-feedback',
    date: '2027-03-28',
    title: 'Q1 Character Check-In: Ask someone close what they’ve noticed',
    category: 'character',
    phase: 'Q1',
    detail: 'March quarterly feedback check on decisiveness, calm conflict resolution, no complaining, and kindness.',
    critical: false,
  },
  {
    id: 'mar31-trust-record',
    date: '2027-03-31',
    title: 'TRUST DEADLINE: Deeds recorded (Santa Cruz County) & insurance updated',
    category: 'trust',
    phase: 'Q1',
    detail: 'Record deeds into trust (or beneficiary deeds per attorney) with Santa Cruz County Recorder and update homeowner policies for Rio Rico & Nogales.',
    critical: true,
  },
  {
    id: 'mar31-sidebiz-pick',
    date: '2027-03-31',
    title: 'Side Biz: Pick ONE business & set startup spending limit',
    category: 'sidebiz',
    phase: 'Q1',
    detail: 'Commit to one business until it works. Set a strict cap on initial spend.',
    critical: true,
  },
  {
    id: 'mar31-q1-lifts',
    date: '2027-03-31',
    title: 'Q1 Gym Lift Retest & Q1 Closeout',
    category: 'fitness',
    phase: 'Q1',
    detail: 'Retest starting lifts and verify Q1 Done-By: Trust signed, deeds recorded, routine steady.',
    critical: false,
  },

  // April 2027 (Q2 begins)
  {
    id: 'apr1-job-checkpoint',
    date: '2027-04-01',
    title: 'JOB CHECKPOINT: Diagnose interviews vs offers (Q2 Push Begins)',
    category: 'job',
    phase: 'Q2',
    detail: 'No interviews → fix resume or target list. Interviews but no offers → intensive interview practice.',
    critical: true,
  },
  {
    id: 'apr15-tax-pro',
    date: '2027-04-15',
    title: 'Tax Pro Check-In: Side-income tax withholding strategy',
    category: 'life',
    phase: 'Q2',
    detail: 'Ask a tax professional how much to set aside for side business profit and quarterly estimates.',
    critical: false,
  },

  // May 2027
  {
    id: 'may15-dental-1',
    date: '2027-05-15',
    title: 'Dental Cleaning #1 (1st of 2 per year)',
    category: 'life',
    phase: 'Q2',
    detail: 'Proposed first semiannual dental cleaning.',
    critical: false,
  },

  // June 2027
  {
    id: 'jun27-q2-feedback',
    date: '2027-06-27',
    title: 'Q2 Character Check-In: Ask someone close what they’ve noticed',
    category: 'character',
    phase: 'Q2',
    detail: 'June quarterly feedback check + review 6 months of Sunday scores.',
    critical: false,
  },
  {
    id: 'jun30-job-offer',
    date: '2027-06-30',
    title: '$200K JOB DEADLINE: Signed offer (check outside-work terms!)',
    category: 'job',
    phase: 'Q2',
    detail: 'Sign $200k+ offer. CRITICAL: Review outside-work and IP/ownership clauses before signing.',
    critical: true,
  },
  {
    id: 'jun30-first-sale',
    date: '2027-06-30',
    title: 'Side Biz: First paying customers',
    category: 'sidebiz',
    phase: 'Q2',
    detail: 'Land first real paying customers — profit counted, not vanity metrics.',
    critical: true,
  },
  {
    id: 'jun30-q2-lifts',
    date: '2027-06-30',
    title: 'Q2 Gym Lift Retest & Q2 Closeout',
    category: 'fitness',
    phase: 'Q2',
    detail: 'Retest quarterly lifts and verify Q2 Done-By goals.',
    critical: false,
  },

  // July 2027 (Q3 begins)
  {
    id: 'jul1-q3-push',
    date: '2027-07-01',
    title: 'Q3 Main Push Begins: Grow side income to $2,000/mo',
    category: 'sidebiz',
    phase: 'Q3',
    detail: 'Shift evening/Saturday momentum into scaling your one side business while keeping fitness & relationships locked.',
    critical: false,
  },
  {
    id: 'aug15-10k-signup',
    date: '2027-08-15',
    title: 'Sign up for a Fall 10K race',
    category: 'fitness',
    phase: 'Q3',
    detail: 'Register for an October or November 10K race to give your 8+ mi/week running a sharp fall target.',
    critical: false,
  },

  // September 2027
  {
    id: 'sep26-q3-feedback',
    date: '2027-09-26',
    title: 'Q3 Character Check-In: Ask someone close what they’ve noticed',
    category: 'character',
    phase: 'Q3',
    detail: 'September quarterly check-in with someone close.',
    critical: false,
  },
  {
    id: 'sep30-2k-month',
    date: '2027-09-30',
    title: 'Side Biz Milestone: $2,000/month profit',
    category: 'sidebiz',
    phase: 'Q3',
    detail: 'Q3 Done-By target ($2,000/mo net profit). Treat as an early warning signal for December $5k push.',
    critical: true,
  },
  {
    id: 'sep30-q3-lifts',
    date: '2027-09-30',
    title: 'Q3 Gym Lift Retest & Q3 Closeout',
    category: 'fitness',
    phase: 'Q3',
    detail: 'Retest lifts and review Q3 numbers.',
    critical: false,
  },

  // October 2027 (Q4 begins)
  {
    id: 'oct1-q4-push',
    date: '2027-10-01',
    title: 'Q4 Main Push Begins: Scale side income to $5,000/mo & review',
    category: 'sidebiz',
    phase: 'Q4',
    detail: 'Final quarter push: scale profit from $2k → $5k/mo and lock in 3 months of savings.',
    critical: false,
  },
  {
    id: 'oct24-fall-10k',
    date: '2027-10-24',
    title: 'Target Fall 10K Race Day (Proposed)',
    category: 'fitness',
    phase: 'Q4',
    detail: 'Placeholder race day for your Fall 10K — adjust once you pick your exact race!',
    critical: false,
  },

  // November 2027
  {
    id: 'nov15-dental-2',
    date: '2027-11-15',
    title: 'Dental Cleaning #2 (2nd of 2 per year)',
    category: 'life',
    phase: 'Q4',
    detail: 'Second semiannual dental cleaning.',
    critical: false,
  },

  // December 2027
  {
    id: 'dec26-q4-feedback',
    date: '2027-12-26',
    title: 'Q4 Character Check-In & Final 2027 Sunday Review',
    category: 'character',
    phase: 'Q4',
    detail: 'Ask someone close what they noticed over 2027 and complete your final Sunday Review of the year.',
    critical: true,
  },
  {
    id: 'dec31-5k-deadline',
    date: '2027-12-31',
    title: 'SIDE BIZ DEADLINE: $5,000/month profit in December',
    category: 'sidebiz',
    phase: 'Q4',
    detail: 'Net profit target for December 2027.',
    critical: true,
  },
  {
    id: 'dec31-savings',
    date: '2027-12-31',
    title: '3 Months of Expenses Saved & Q4 Lift Retest',
    category: 'life',
    phase: 'Q4',
    detail: 'Verify 3-month emergency fund complete, log final 2027 lifts, and draft 2028 Plan.',
    critical: true,
  },
];

export const LEAGUE_LINKS = [
  {
    title: 'Volo Men’s 5v5 Flag Football — Sunday (Avondale)',
    url: 'https://www.volosports.com/l/57ceea47-3e6a-4232-86ec-cf7c4114bca4',
    starts: 'Starts Jan 31, 2027 • Registration closes Jan 21',
    dayOfWeek: 7,
  },
  {
    title: 'Volo Coed 7v7 Flag Football — Monday',
    url: 'https://www.volosports.com/l/8578f101-6c6e-48fb-a77b-e114ab3a1ebd',
    starts: 'Starts Jan 25, 2027 • Registration closes Jan 21',
    dayOfWeek: 1,
  },
];

export const PLAYBOOK_SECTIONS = [
  {
    id: 'before-jan1',
    title: 'Before January 1',
    category: 'character',
    summary: 'Immediate prep actions between Dec 21 and Dec 31, 2026.',
    tasks: [
      { id: 'pb-cal', text: 'Put all 2027 deadlines into your calendar', due: '2026-12-22' },
      { id: 'pb-phys', text: 'Book annual physical exam', due: '2026-12-23' },
      { id: 'pb-refs', text: 'Ask two people for Arizona estate attorney referrals', due: '2026-12-24' },
      { id: 'pb-rev0', text: 'Complete first Sunday review on December 27', due: '2026-12-27' },
    ],
  },
  {
    id: 'trust',
    title: 'Trust — Rio Rico & Nogales Houses',
    category: 'trust',
    summary: 'Signing the trust isn’t enough — houses must be deeded into it or covered by a recorded beneficiary deed.',
    tasks: [
      { id: 'tr-1', text: 'Gather both deeds, parcel numbers, mortgage statements & insurance; confirm title', due: '2027-01-15' },
      { id: 'tr-2', text: 'Hire an Arizona estate attorney', due: '2027-01-31' },
      { id: 'tr-3', text: 'Decide trustee, successor trustee & beneficiaries', due: '2027-02-28' },
      { id: 'tr-4', text: 'Sign and notarize trust, will & powers of attorney', due: '2027-03-15' },
      { id: 'tr-5', text: 'Record deeds with Santa Cruz County Recorder & update insurance', due: '2027-03-31' },
    ],
  },
  {
    id: 'job',
    title: '$200k Job Search',
    category: 'job',
    summary: 'Feb–May sprint: 5 tailored applications + 5 field conversations per week. Deadline: June 30.',
    tasks: [
      { id: 'jb-1', text: 'Define target role, industry & location; verify $200k total comp', due: '2027-01-10' },
      { id: 'jb-2', text: 'Finish resume & LinkedIn, list 30 target companies, spot skill/credential gaps', due: '2027-01-31' },
      { id: 'jb-3', text: 'April 1 checkpoint: no interviews → fix resume/target; interviews w/o offers → practice', due: '2027-04-01' },
      { id: 'jb-4', text: 'Check employer outside-work & IP ownership terms before signing', due: '2027-06-25' },
      { id: 'jb-5', text: 'Signed $200k+ offer', due: '2027-06-30' },
    ],
  },
  {
    id: 'sidebiz',
    title: '$5,000/mo Side Business',
    category: 'sidebiz',
    summary: 'Count net profit, not revenue. Run ONE business until it works. Treat quarterly numbers as early warnings.',
    tasks: [
      { id: 'sb-1', text: 'List 3 ideas built on existing skills & talk to 10 possible customers', due: '2027-02-15' },
      { id: 'sb-2', text: 'Pick one business and set a startup spending limit', due: '2027-03-31' },
      { id: 'sb-3', text: 'Land first paying customers', due: '2027-06-30' },
      { id: 'sb-4', text: 'Reach $2,000/month net profit', due: '2027-09-30' },
      { id: 'sb-5', text: 'Reach $5,000/month net profit in December', due: '2027-12-31' },
    ],
  },
  {
    id: 'fitness',
    title: 'Fitness & 6:30 AM Wake-Up',
    category: 'fitness',
    summary: 'Run 8+ mi/wk (start 2/2/3, hit 8+ by Feb 1), Gym 3–5×/wk (Mon/Wed/Fri floor), Bed 10:30 PM phone out of reach.',
    tasks: [
      { id: 'ft-1', text: 'Record starting lifts (retest each quarter)', due: '2027-01-10' },
      { id: 'ft-2', text: '6:30 AM wake-up steady 5/7 days (in bed by 10:30 PM)', due: '2027-01-31' },
      { id: 'ft-3', text: 'Reach 8+ miles/week running and hold it', due: '2027-02-01' },
      { id: 'ft-4', text: 'Sign up for and run a Fall 10K race', due: '2027-10-24' },
    ],
  },
  {
    id: 'leagues',
    title: 'Two Leagues: Flag Football & Chess',
    category: 'leagues',
    summary: 'Football (register by Jan 15, Volo closes Jan 21; doctor clearance first) & Chess (join by Jan 31, 1 rated/league game/wk).',
    tasks: [
      { id: 'lg-1', text: 'Confirm doctor clearance & register for Flag Football league', due: '2027-01-15' },
      { id: 'lg-2', text: 'Join a Chess club or league', due: '2027-01-31' },
    ],
  },
  {
    id: 'life',
    title: 'Money, Health & Rest',
    category: 'life',
    summary: 'Foundations that keep everything sustainable across all 52 weeks.',
    tasks: [
      { id: 'lf-1', text: 'Set monthly budget in January', due: '2027-01-31' },
      { id: 'lf-2', text: 'Complete annual physical exam', due: '2027-02-15' },
      { id: 'lf-3', text: 'Ask a tax professional about setting money aside for side income', due: '2027-04-15' },
      { id: 'lf-4', text: 'Dental cleaning #1', due: '2027-05-15' },
      { id: 'lf-5', text: 'Dental cleaning #2', due: '2027-11-15' },
      { id: 'lf-6', text: 'Build 3 months of expenses in savings', due: '2027-12-31' },
    ],
  },
];

export const DEFAULT_SETTINGS = {
  weeklyMilesTarget: 8,
  weeklyGymFloor: 3,
  weeklyWakeTarget: 5,
  wakeTime: '6:30 AM',
  bedTime: '10:30 PM',
  leagueDayOfWeek: 7, // 7 = Sunday default ("Move league night to whatever you sign up for")
  leagueName: 'Flag Football League',
  restDayOfWeek: 7,
  weekStartsOn: 1, // 1 = Monday (matches Mon–Sun weekly rhythm table)
};

// Persistent State Store (localStorage) + JSON Backup & .ics Calendar Export
import { DEFAULT_SETTINGS, PLAN_MILESTONES } from './data.js';

const STORAGE_KEY = 'plan2027_state_v1';

export function createInitialState() {
  return {
    version: 1,
    settings: { ...DEFAULT_SETTINGS },
    // Daily logs keyed by ISO date 'YYYY-MM-DD'
    // { wake630: bool, bed1030: bool, gym: bool, miles: number, apps: number, convos: number,
    //   sideProfit: number, calls: number, dateOrFamily: bool, kindAct: bool, chess: bool,
    //   league: bool, rest: bool, completedItems: { [itemId]: bool }, note: string }
    days: {},
    // Sunday reviews keyed by Sunday ISO date 'YYYY-MM-DD'
    // { scores: { decisive, calm, noComplain, goodToLoved }, sideProfit: number,
    //   whoContacted: string, topThree: [string, string, string], quarterlyFeedback: string,
    //   completed: bool }
    reviews: {},
    // Milestone completion keyed by milestone id
    completedMilestones: {},
    // Playbook checklist completion keyed by task id
    completedPlaybook: {},
    // User-added custom events/deadlines: [{ id, date, title, category, detail, critical }]
    customEvents: [],
    // 15 Inner Circle People: [{ id, name, relation, birthday: 'MM-DD' }]
    innerCircle: [],
    // Monthly social log keyed by 'YYYY-MM': { getTogether: bool, newPeople: number, sideProfit: number }
    monthlyLogs: {},
    // Structured goal trackers
    trackers: {
      jobTargetRole: '',
      jobIndustry: '',
      jobLocation: '',
      jobCompaniesCount: 0,
      sideIdeas: ['', '', ''],
      sideCustomerConvos: 0,
      sideChosenName: '',
      sideSpendLimit: '',
      lifts: {
        baseline: { squat: '', bench: '', deadlift: '', ohp: '' },
        q1: { squat: '', bench: '', deadlift: '', ohp: '' },
        q2: { squat: '', bench: '', deadlift: '', ohp: '' },
        q3: { squat: '', bench: '', deadlift: '', ohp: '' },
        q4: { squat: '', bench: '', deadlift: '', ohp: '' },
      },
      fall10kName: '',
      savingsGoal: 0,
      savingsCurrent: 0,
      netWorthBaseline: 245000,
      manualNetWorth: null,
    },
  };
}

export function loadState() {
  const base = createInitialState();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw);
    return {
      ...base,
      ...parsed,
      settings: { ...base.settings, ...(parsed.settings || {}) },
      trackers: {
        ...base.trackers,
        ...(parsed.trackers || {}),
        lifts: {
          ...base.trackers.lifts,
          ...((parsed.trackers && parsed.trackers.lifts) || {}),
        },
      },
    };
  } catch {
    return base;
  }
}

export function saveState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    console.warn('Could not save state to localStorage:', err);
  }
}

export function getDayLog(state, isoDate) {
  return (
    state.days[isoDate] || {
      wake630: false,
      bed1030: false,
      gym: false,
      miles: 0,
      apps: 0,
      convos: 0,
      sideProfit: 0,
      calls: 0,
      dateOrFamily: false,
      kindAct: false,
      chess: false,
      league: false,
      rest: false,
      completedItems: {},
      note: '',
    }
  );
}

export function getReview(state, sundayIso) {
  return (
    state.reviews[sundayIso] || {
      scores: { decisive: 0, calm: 0, noComplain: 0, goodToLoved: 0 },
      sideProfit: '',
      whoContacted: '',
      topThree: ['', '', ''],
      quarterlyFeedback: '',
      completed: false,
    }
  );
}

export function getMonthlyLog(state, yearMonth) {
  return (
    state.monthlyLogs[yearMonth] || {
      getTogether: false,
      newPeople: 0,
      sideProfit: 0,
    }
  );
}

// Escape text for RFC 5545 ICS format
function icsEscape(str = '') {
  return String(str)
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function isoToIcsDate(iso) {
  return iso.replace(/-/g, '');
}

function nextIcsDate(iso) {
  const pd = Temporal.PlainDate.from(iso).add({ days: 1 });
  return isoToIcsDate(pd.toString());
}

/**
 * Generates a full RFC 5545 .ics calendar file containing all 2027 deadlines,
 * custom events, inner-circle birthdays, and optionally recurring weekly rhythm events.
 */
export function buildIcsFile(state, includeWeeklyRhythm = true) {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//2027 Plan//Goal Calendar//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:2027 Plan & Goals',
  ];

  const stamp = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';

  // 1. All plan milestones + custom events
  const allMilestones = [...PLAN_MILESTONES, ...(state.customEvents || [])];
  for (const m of allMilestones) {
    lines.push(
      'BEGIN:VEVENT',
      `UID:${m.id}@2027plan.local`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${isoToIcsDate(m.date)}`,
      `DTEND;VALUE=DATE:${nextIcsDate(m.date)}`,
      `SUMMARY:${icsEscape(m.critical ? `[DEADLINE] ${m.title}` : m.title)}`,
      `DESCRIPTION:${icsEscape(m.detail || '')}`,
      'END:VEVENT'
    );
  }

  // 2. Inner circle birthdays in 2027
  for (const person of state.innerCircle || []) {
    if (!person.birthday || !/^\d{2}-\d{2}$/.test(person.birthday)) continue;
    const dateStr = `2027-${person.birthday}`;
    lines.push(
      'BEGIN:VEVENT',
      `UID:bday-${person.id}@2027plan.local`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${isoToIcsDate(dateStr)}`,
      `DTEND;VALUE=DATE:${nextIcsDate(dateStr)}`,
      `SUMMARY:${icsEscape(`🎂 ${person.name}'s Birthday`)}`,
      `DESCRIPTION:${icsEscape(`Inner Circle (${person.relation || 'Close'}). Reach out!`)}`,
      'END:VEVENT'
    );
  }

  // 3. Weekly rhythm recurring rules for 2027
  if (includeWeeklyRhythm) {
    const leagueDays = ['', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];
    const leagueByDay = leagueDays[state.settings.leagueDayOfWeek] || 'SU';
    const recurring = [
      {
        uid: 'rhythm-gym',
        summary: 'Gym (Full Body — 3-5x/wk floor)',
        desc: 'Monday, Wednesday, Friday full body gym session.',
        rrule: 'FREQ=WEEKLY;BYDAY=MO,WE,FR;UNTIL=20271231T235959Z',
        start: '2027-01-04',
      },
      {
        uid: 'rhythm-run',
        summary: `Run (Target ${state.settings.weeklyMilesTarget}+ mi/week)`,
        desc: 'Tue/Thu runs + Saturday long run. Reach 8+ mi/wk by Feb 1.',
        rrule: 'FREQ=WEEKLY;BYDAY=TU,TH,SA;UNTIL=20271231T235959Z',
        start: '2027-01-05',
      },
      {
        uid: 'rhythm-sidebiz',
        summary: 'Side Business Work Block ($5k/mo goal)',
        desc: 'Tue/Thu evenings + Saturday deep block. Focus on one business until it works.',
        rrule: 'FREQ=WEEKLY;BYDAY=TU,TH,SA;UNTIL=20271231T235959Z',
        start: '2027-01-05',
      },
      {
        uid: 'rhythm-league',
        summary: `${state.settings.leagueName || 'Flag Football League'} Night`,
        desc: 'Weekly league night (movable in 2027 Plan settings).',
        rrule: `FREQ=WEEKLY;BYDAY=${leagueByDay};UNTIL=20271231T235959Z`,
        start: '2027-01-31',
      },
      {
        uid: 'rhythm-sunday-review',
        summary: '30-Minute Sunday Review + Top 3 Priorities',
        desc: 'Check miles, gym days, 6:30 wake-ups, 4 character scores (1-5), apps/convos/side profit, who you called, and Top 3 for next week.',
        rrule: 'FREQ=WEEKLY;BYDAY=SU;UNTIL=20271231T235959Z',
        start: '2027-01-03',
      },
    ];

    for (const r of recurring) {
      lines.push(
        'BEGIN:VEVENT',
        `UID:${r.uid}@2027plan.local`,
        `DTSTAMP:${stamp}`,
        `DTSTART;VALUE=DATE:${isoToIcsDate(r.start)}`,
        `DTEND;VALUE=DATE:${nextIcsDate(r.start)}`,
        `RRULE:${r.rrule}`,
        `SUMMARY:${icsEscape(r.summary)}`,
        `DESCRIPTION:${icsEscape(r.desc)}`,
        'END:VEVENT'
      );
    }
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

export function triggerDownload(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

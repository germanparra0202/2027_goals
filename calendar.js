// Temporal-powered Calendar & Rhythm Engine (Location-Agnostic PlainDate / PlainMonthDay)
import { BASE_WEEKLY_RHYTHM, PLAN_MILESTONES, QUARTERS } from './data.js';
import { getDayLog } from './storage.js';

export const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export const SHORT_MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

export const WEEKDAY_NAMES_MON = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const WEEKDAY_NAMES_SUN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const FULL_WEEKDAY_NAMES = [
  '',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
];

export function getTodayPlainDate() {
  return Temporal.Now.plainDateISO();
}

export function formatShortDate(iso) {
  const pd = Temporal.PlainDate.from(iso);
  return `${SHORT_MONTH_NAMES[pd.month - 1]} ${pd.day}`;
}

export function formatFullDate(iso) {
  const pd = Temporal.PlainDate.from(iso);
  return `${FULL_WEEKDAY_NAMES[pd.dayOfWeek]}, ${MONTH_NAMES[pd.month - 1]} ${pd.day}, ${pd.year}`;
}

export function getQuarterForDate(iso) {
  const pd = Temporal.PlainDate.from(iso);
  if (pd.year < 2027) {
    return {
      id: 'PREP',
      name: 'Pre-2027 Prep (Dec 21–31)',
      push: 'Setup, physical, attorney referrals & 1st Sunday review',
      doneBy: 'Deadlines scheduled & ready for Jan 1 launch',
      accent: 'character',
    };
  }
  const qIndex = Math.floor((pd.month - 1) / 3);
  return QUARTERS[qIndex] || QUARTERS[0];
}

/**
 * Returns phase-aware actionable instructions for Side Business work blocks
 * based on the exact calendar date in the 2027 Plan.
 */
function getSideBizDetail(pd) {
  const iso = pd.toString();
  if (iso <= '2027-02-15') {
    return 'List 3 ideas built on existing skills & talk to 10 possible customers (due Feb 15).';
  }
  if (iso <= '2027-03-31') {
    return 'Pick ONE business to run until it works & set a strict startup spending limit (due Mar 31).';
  }
  if (iso <= '2027-06-30') {
    return 'Build and sell to land your first paying customers — count profit, not revenue (due Jun 30).';
  }
  if (iso <= '2027-09-30') {
    return 'Grow net profit to $2,000/month — treat quarterly numbers as early warnings (due Sep 30).';
  }
  return 'Scale net profit from $2,000/mo to $5,000/month in December (deadline Dec 31).';
}

/**
 * Computes the dynamic daily rhythm items for any calendar date,
 * reflecting the user's movable League Night, running ramp-up (Jan vs Feb+),
 * job search sprint months (Feb–May), and phase-specific instructions.
 */
export function getRhythmForDate(iso, settings) {
  const pd = Temporal.PlainDate.from(iso);
  const dow = pd.dayOfWeek; // 1=Mon..7=Sun
  const base = BASE_WEEKLY_RHYTHM[dow];
  const items = [];

  // Daily baseline habit: 6:30 AM wake-up / 10:30 PM bed
  const isBeforeFeb = pd.year < 2027 || pd.month === 1;
  items.push({
    id: 'wake-630',
    label: `Wake at ${settings.wakeTime} (In bed by ${settings.bedTime})`,
    short: settings.wakeTime,
    detail: isBeforeFeb
      ? `Target ${settings.weeklyWakeTarget}/7 days steady by Jan 31. Put phone out of reach at ${settings.bedTime}.`
      : `Hold ${settings.weeklyWakeTarget}/7 days steady all year. Put phone out of reach at ${settings.bedTime}.`,
    category: 'fitness',
    type: 'wake',
    syncField: 'wake630',
  });

  for (const item of base.items) {
    if (item.id === 'apps-mon') {
      if (pd.year === 2027 && pd.month >= 2 && pd.month <= 5) {
        items.push({
          ...item,
          label: 'Job Sprint: 5 Tailored Apps + 5 Field Convos',
          short: 'Apps/Convos',
          detail:
            pd.month >= 4
              ? 'Weekly sprint target (Feb–May). Apply Apr 1 checkpoint lessons: fix resume if no interviews, practice if no offers.'
              : 'Weekly sprint target (Feb–May): send 5 tailored applications & hold 5 conversations with people in the field.',
        });
      } else if (pd.year === 2027 && pd.month === 1) {
        items.push({
          ...item,
          label: 'Job Prep: Role Target, Resume & 30 Companies',
          short: 'Job Prep',
          detail:
            pd.day <= 10
              ? 'Define target role, industry & location and confirm $200k total comp (due Jan 10).'
              : 'Finish resume & LinkedIn, list 30 target companies, and identify skill/credential gaps (due Jan 31).',
        });
      } else if (pd.year === 2027 && pd.month === 6) {
        items.push({
          ...item,
          label: 'Job Interviews & Offer Review',
          short: 'Interviews',
          detail: 'Close signed $200k offer by June 30. Check employer outside-work & IP ownership terms before signing!',
        });
      }
      continue;
    }

    if (item.type === 'run') {
      const isJanOrPrep = pd.year < 2027 || pd.month === 1;
      const targetMi = isJanOrPrep ? item.milesJan : item.milesAfter;
      const runTitle =
        dow === 6
          ? `Long Run (${targetMi}+ mi)`
          : `Run (${targetMi} mi${isJanOrPrep ? ' Jan ramp' : ''})`;
      items.push({
        ...item,
        label: runTitle,
        short: `Run ${targetMi}m`,
        detail: isJanOrPrep
          ? 'January ramp-up (2, 2, and 3 mi). Build cleanly to 8+ miles/week by Feb 1.'
          : `Part of your ${settings.weeklyMilesTarget}+ miles/week target (hold all year; train for Fall 10K).`,
        targetMiles: targetMi,
      });
      continue;
    }

    if (item.id === 'rest-sun') {
      if (dow === settings.restDayOfWeek) {
        items.push({
          ...item,
          short: 'Rest Eve',
          detail: 'Protect one evening a week with nothing to achieve so the full-year pace stays sustainable.',
          syncField: 'rest',
        });
      }
      continue;
    }

    if (item.id === 'gym-mon' || item.id === 'gym-wed' || item.id === 'gym-fri') {
      items.push({
        ...item,
        short: 'Gym',
        detail: `Full-body floor (${settings.weeklyGymFloor}–5×/wk: Mon/Wed/Fri). Add extra days only when sleep & running are on track.`,
        syncField: 'gym',
      });
      continue;
    }

    if (item.id === 'biz-tue' || item.id === 'biz-thu' || item.id === 'biz-sat') {
      items.push({
        ...item,
        short: 'Side Biz',
        detail: getSideBizDetail(pd),
      });
      continue;
    }

    if (item.id === 'call-wed') {
      items.push({
        ...item,
        short: 'Call Close',
        detail: 'Weekly goal: call 2 people close to you (15 Inner Circle) so you never drift.',
      });
      continue;
    }

    if (item.id === 'social-fri') {
      items.push({
        ...item,
        short: 'Date/Friends',
        detail: 'Weekly planned date or family time (plus 1 friend get-together & 2 new people met each month).',
        syncField: 'dateOrFamily',
      });
      continue;
    }

    if (item.id === 'call-sat') {
      items.push({
        ...item,
        short: 'Kind Act',
        detail: 'Second weekly close call + one deliberate act for someone close, without being asked.',
        syncField: 'kindAct',
      });
      continue;
    }

    if (item.id === 'chess-sun') {
      items.push({
        ...item,
        short: 'Chess',
        detail: 'Play 1 rated or league chess game this week (online or in person). Join club/league by Jan 31.',
        syncField: 'chess',
      });
      continue;
    }

    if (item.id === 'review-sun') {
      items.push({
        ...item,
        short: 'Review',
        detail: 'Check miles/gym/6:30, score 4 character traits (1–5), review apps/convos/profit, who you called, and write Top 3 for next week.',
      });
      continue;
    }

    items.push({ ...item, short: item.label, detail: '' });
  }

  // Inject custom rest day if moved off Sunday
  if (settings.restDayOfWeek !== 7 && dow === settings.restDayOfWeek) {
    items.push({
      id: 'rest-custom',
      label: 'Rest Evening (Nothing to Achieve)',
      short: 'Rest Eve',
      detail: 'Protect one evening a week with nothing to achieve.',
      category: 'life',
      syncField: 'rest',
    });
  }

  // Inject League Night on user's chosen day of week (starting late Jan 2027)
  const leagueStart = Temporal.PlainDate.from('2027-01-25');
  if (dow === settings.leagueDayOfWeek && Temporal.PlainDate.compare(pd, leagueStart) >= 0) {
    items.push({
      id: 'league-night',
      label: `${settings.leagueName || 'Flag Football League'} Night`,
      short: 'League',
      detail: 'Show up, compete, and connect with teammates. Move league night anytime in Settings.',
      category: 'leagues',
      syncField: 'league',
    });
  }

  return items;
}

/**
 * Returns upcoming events/deadlines within the next `windowDays` after `iso`,
 * plus any unchecked deadlines from the prior 21 days so nothing slips through the cracks.
 */
export function getUpcomingAndOverdueEvents(iso, state, windowDays = 14) {
  const basePd = Temporal.PlainDate.from(iso);
  const allEvents = [
    ...PLAN_MILESTONES.map((m) => ({ ...m, source: 'plan' })),
    ...(state.customEvents || []).map((c) => ({ ...c, source: 'custom' })),
  ];

  // Also project inner-circle birthdays for 2027
  for (const person of state.innerCircle || []) {
    if (!person.birthday || !/^\d{2}-\d{2}$/.test(person.birthday)) continue;
    allEvents.push({
      id: `bday-${person.id}`,
      date: `2027-${person.birthday}`,
      title: `🎂 ${person.name}'s Birthday`,
      category: 'relationships',
      detail: person.relation || 'Inner Circle',
      critical: false,
      source: 'birthday',
    });
  }

  const upcoming = [];
  const overdue = [];

  for (const ev of allEvents) {
    let evPd;
    try {
      evPd = Temporal.PlainDate.from(ev.date);
    } catch {
      continue;
    }
    const diffDays = basePd.until(evPd, { largestUnit: 'day' }).days;
    const isDone = Boolean(state.completedMilestones[ev.id]);

    if (diffDays > 0 && diffDays <= windowDays) {
      upcoming.push({ ...ev, diffDays, isDone });
    } else if (diffDays < 0 && diffDays >= -21 && !isDone && ev.source !== 'birthday') {
      overdue.push({ ...ev, diffDays: Math.abs(diffDays), isDone });
    }
  }

  upcoming.sort((a, b) => a.diffDays - b.diffDays || Number(b.critical) - Number(a.critical));
  overdue.sort((a, b) => a.diffDays - b.diffDays);

  return { upcoming, overdue };
}

/**
 * Returns all milestones, custom events, and inner-circle birthdays for a specific ISO date.
 */
export function getEventsForDate(iso, state) {
  const pd = Temporal.PlainDate.from(iso);
  const events = [];

  for (const m of PLAN_MILESTONES) {
    if (m.date === iso) {
      events.push({ ...m, source: 'plan' });
    }
  }

  for (const c of state.customEvents || []) {
    if (c.date === iso) {
      events.push({ ...c, source: 'custom' });
    }
  }

  // Birthdays via Temporal.PlainMonthDay (location-agnostic annual dates)
  const md = pd.toPlainMonthDay();
  for (const person of state.innerCircle || []) {
    if (!person.birthday || !/^\d{2}-\d{2}$/.test(person.birthday)) continue;
    const [mStr, dStr] = person.birthday.split('-');
    try {
      const bday = Temporal.PlainMonthDay.from({
        month: Number(mStr),
        day: Number(dStr),
        calendar: 'iso8601',
      });
      if (bday.equals(md)) {
        events.push({
          id: `bday-${person.id}`,
          date: iso,
          title: `🎂 ${person.name}'s Birthday`,
          category: 'relationships',
          detail: person.relation ? `${person.relation} — call or send a thoughtful message.` : 'Inner Circle birthday!',
          critical: false,
          source: 'birthday',
        });
      }
    } catch {
      // Ignore invalid month-day combinations
    }
  }

  return events;
}

/**
 * Builds the grid cells for a given year & month (including leading/trailing padding days).
 */
export function buildMonthGrid(year, month, weekStartsOn = 1) {
  const firstOfMonth = Temporal.PlainDate.from({ year, month, day: 1 });
  const daysInMonth = firstOfMonth.daysInMonth;

  // Calculate offset: ISO dayOfWeek is 1 (Mon) .. 7 (Sun)
  let leadingDays;
  if (weekStartsOn === 1) {
    leadingDays = firstOfMonth.dayOfWeek - 1; // Mon -> 0, Sun -> 6
  } else {
    leadingDays = firstOfMonth.dayOfWeek % 7; // Sun -> 0, Mon -> 1
  }

  const cells = [];
  const gridStart = firstOfMonth.subtract({ days: leadingDays });
  const totalCells = Math.ceil((leadingDays + daysInMonth) / 7) * 7;

  for (let i = 0; i < totalCells; i++) {
    const pd = gridStart.add({ days: i });
    cells.push({
      iso: pd.toString(),
      plainDate: pd,
      inMonth: pd.year === year && pd.month === month,
    });
  }
  return cells;
}

/**
 * Generates all 53 Monday–Sunday weeks covering Dec 21, 2026 through Jan 2, 2028
 * (Prep week + all 52 weeks of 2027).
 */
export function getAllPlanWeeks() {
  const weeks = [];
  let cursor = Temporal.PlainDate.from('2026-12-21'); // Monday Dec 21, 2026
  const end = Temporal.PlainDate.from('2027-12-31');
  let index = 0;

  while (Temporal.PlainDate.compare(cursor, end) <= 0) {
    const days = [];
    for (let i = 0; i < 7; i++) {
      days.push(cursor.add({ days: i }).toString());
    }
    const sundayIso = days[6];
    const isPrep = index === 0;
    weeks.push({
      index,
      label: isPrep ? 'Prep Week (Dec 21–27, 2026)' : `Week ${index}`,
      shortLabel: isPrep ? 'Prep' : `W${index}`,
      startIso: days[0],
      endIso: sundayIso,
      sundayIso,
      days,
      isPrep,
      isQuarterlyReview:
        sundayIso === '2027-03-28' ||
        sundayIso === '2027-06-27' ||
        sundayIso === '2027-09-26' ||
        sundayIso === '2027-12-26',
    });
    cursor = cursor.add({ days: 7 });
    index++;
  }
  return weeks;
}

/**
 * Aggregates daily logs across a 7-day week for telemetry and Sunday review auto-fill.
 */
export function computeWeekStats(week, state) {
  let miles = 0;
  let gymDays = 0;
  let wakeDays = 0;
  let bedDays = 0;
  let apps = 0;
  let convos = 0;
  let calls = 0;
  let sideProfit = 0;
  let dateOrFamily = false;
  let kindAct = false;
  let chess = false;
  let league = false;
  let rest = false;

  for (const iso of week.days) {
    const d = getDayLog(state, iso);
    miles += Number(d.miles) || 0;
    if (d.gym) gymDays++;
    if (d.wake630) wakeDays++;
    if (d.bed1030) bedDays++;
    apps += Number(d.apps) || 0;
    convos += Number(d.convos) || 0;
    calls += Number(d.calls) || 0;
    sideProfit += Number(d.sideProfit) || 0;
    if (d.dateOrFamily) dateOrFamily = true;
    if (d.kindAct) kindAct = true;
    if (d.chess) chess = true;
    if (d.league) league = true;
    if (d.rest) rest = true;
  }

  return {
    miles: Math.round(miles * 10) / 10,
    gymDays,
    wakeDays,
    bedDays,
    apps,
    convos,
    calls,
    sideProfit,
    dateOrFamily,
    kindAct,
    chess,
    league,
    rest,
  };
}

/**
 * Computes a simple 0..4 completion score for a single day (for Year heatmap & Month rings).
 */
export function getDayCompletionScore(iso, state) {
  const d = getDayLog(state, iso);
  let pts = 0;
  if (d.wake630) pts++;
  if (d.gym || (Number(d.miles) || 0) > 0) pts++;
  if ((Number(d.apps) || 0) > 0 || (Number(d.convos) || 0) > 0 || (Number(d.sideProfit) || 0) > 0) pts++;
  if ((Number(d.calls) || 0) > 0 || d.dateOrFamily || d.kindAct || d.chess || d.league || d.rest) pts++;
  const checkedItems = Object.values(d.completedItems || {}).filter(Boolean).length;
  if (checkedItems >= 2 && pts < 4) pts = Math.min(4, pts + 1);
  return pts; // 0..4
}

/**
 * Computes overall year progress stats for the header telemetry strip.
 */
export function computeYearTelemetry(state) {
  let totalMiles = 0;
  let totalGym = 0;
  let totalWake = 0;
  let totalApps = 0;
  let totalConvos = 0;
  let totalCalls = 0;

  for (const [iso, d] of Object.entries(state.days || {})) {
    if (!iso.startsWith('2027-')) continue;
    totalMiles += Number(d.miles) || 0;
    if (d.gym) totalGym++;
    if (d.wake630) totalWake++;
    totalApps += Number(d.apps) || 0;
    totalConvos += Number(d.convos) || 0;
    totalCalls += Number(d.calls) || 0;
  }

  const allMilestones = [...PLAN_MILESTONES, ...(state.customEvents || [])];
  const milestonesDone = allMilestones.filter((m) => state.completedMilestones[m.id]).length;

  // Average character score across all scored (>0) character traits in Sunday reviews
  let scoreTotal = 0;
  let scoreCount = 0;
  let reviewCount = 0;
  for (const rev of Object.values(state.reviews || {})) {
    if (!rev || !rev.scores) continue;
    const vals = Object.values(rev.scores)
      .map(Number)
      .filter((v) => v > 0);
    if (vals.length > 0) {
      reviewCount++;
      for (const v of vals) {
        scoreTotal += v;
        scoreCount++;
      }
    }
  }

  const avgCharacter = scoreCount > 0 ? (scoreTotal / scoreCount).toFixed(1) : '—';

  // Latest monthly side profit
  let peakSideProfit = 0;
  for (const ml of Object.values(state.monthlyLogs || {})) {
    peakSideProfit = Math.max(peakSideProfit, Number(ml.sideProfit) || 0);
  }

  return {
    totalMiles: Math.round(totalMiles * 10) / 10,
    totalGym,
    totalWake,
    totalApps,
    totalConvos,
    totalCalls,
    milestonesDone,
    milestonesTotal: allMilestones.length,
    reviewsLogged: reviewCount,
    avgCharacter,
    peakSideProfit,
  };
}

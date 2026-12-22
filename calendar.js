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
 * Computes the dynamic daily rhythm items for any calendar date,
 * reflecting the user's movable League Night, running ramp-up (Jan vs Feb+),
 * and job search sprint months (Feb–May).
 */
export function getRhythmForDate(iso, settings) {
  const pd = Temporal.PlainDate.from(iso);
  const dow = pd.dayOfWeek; // 1=Mon..7=Sun
  const base = BASE_WEEKLY_RHYTHM[dow];
  const items = [];

  // Daily baseline habit: 6:30 AM wake-up / 10:30 PM bed
  items.push({
    id: 'wake-630',
    label: `Wake ${settings.wakeTime} (Bed ${settings.bedTime})`,
    short: settings.wakeTime,
    category: 'fitness',
    type: 'wake',
  });

  for (const item of base.items) {
    // Filter job application rhythm items outside Jan-Jun (still editable, just lighter in Q3/Q4)
    if (item.id === 'apps-mon') {
      if (pd.year === 2027 && pd.month >= 2 && pd.month <= 5) {
        items.push({
          ...item,
          label: '5 Tailored Apps + 5 Field Convos (Weekly Target)',
          short: 'Apps/Convos',
        });
      } else if (pd.year === 2027 && (pd.month === 1 || pd.month === 6)) {
        items.push({
          ...item,
          label: pd.month === 1 ? 'Job Prep (Target Role, Resume, 30 Companies)' : 'Job Interviews & Offer Negotiation',
          short: pd.month === 1 ? 'Job Prep' : 'Interviews',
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
          : `Run (${targetMi} mi${isJanOrPrep ? ' ramp' : ''})`;
      items.push({
        ...item,
        label: runTitle,
        short: `Run ${targetMi}m`,
        targetMiles: targetMi,
      });
      continue;
    }

    if (item.id === 'rest-sun') {
      if (dow === settings.restDayOfWeek) {
        items.push({ ...item, short: 'Rest Eve' });
      }
      continue;
    }

    if (item.id === 'gym-mon' || item.id === 'gym-wed' || item.id === 'gym-fri') {
      items.push({ ...item, short: 'Gym' });
      continue;
    }

    if (item.id === 'biz-tue' || item.id === 'biz-thu' || item.id === 'biz-sat') {
      items.push({ ...item, short: 'Side Biz' });
      continue;
    }

    if (item.id === 'call-wed') {
      items.push({ ...item, short: 'Call Close' });
      continue;
    }

    if (item.id === 'social-fri') {
      items.push({ ...item, short: 'Date/Friends' });
      continue;
    }

    if (item.id === 'call-sat') {
      items.push({ ...item, short: 'Kind Act' });
      continue;
    }

    if (item.id === 'chess-sun') {
      // Only show chess after Jan 15 or always as weekly game
      items.push({ ...item, short: 'Chess' });
      continue;
    }

    if (item.id === 'review-sun') {
      items.push({ ...item, short: 'Review' });
      continue;
    }

    items.push({ ...item, short: item.label });
  }

  // Inject custom rest day if moved off Sunday
  if (settings.restDayOfWeek !== 7 && dow === settings.restDayOfWeek) {
    items.push({
      id: 'rest-custom',
      label: 'Rest Evening (Nothing to Achieve)',
      short: 'Rest Eve',
      category: 'life',
    });
  }

  // Inject League Night on user's chosen day of week (starting late Jan 2027)
  const leagueStart = Temporal.PlainDate.from('2027-01-25');
  if (dow === settings.leagueDayOfWeek && Temporal.PlainDate.compare(pd, leagueStart) >= 0) {
    items.push({
      id: 'league-night',
      label: `${settings.leagueName || 'Flag Football League'} Night`,
      short: 'League',
      category: 'leagues',
    });
  }

  return items;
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

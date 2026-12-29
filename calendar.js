// Temporal-powered Calendar & Rhythm Engine (Location-Agnostic PlainDate / PlainMonthDay)
import { BASE_WEEKLY_RHYTHM, PLAN_MILESTONES, PLAYBOOK_SECTIONS, QUARTERS } from './data.js';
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

export const WARMUP_DATES = ['2026-12-29', '2026-12-30', '2026-12-31'];

export function isWarmupDate(iso) {
  return WARMUP_DATES.includes(iso);
}

export function isActivePlanDate(iso) {
  return iso >= '2026-12-29' && iso <= '2027-12-31';
}

export function getQuarterForDate(iso) {
  if (isWarmupDate(iso)) {
    return {
      id: 'WARMUP',
      name: 'Dec 29–31 Warm-Up',
      push: 'Running only — build momentum into Jan 1',
      doneBy: 'Hit your runs Dec 29–31 & start 2027 in motion',
      accent: 'fitness',
    };
  }
  const pd = Temporal.PlainDate.from(iso);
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
  // Dec 29–31, 2026: Running is the ONLY task needed
  if (isWarmupDate(iso)) {
    return [
      {
        id: 'warmup-run',
        label: 'Run (Warm-Up)',
        short: 'Run',
        detail: 'Running is the only task needed for Dec 29–31 — get your miles in and carry momentum into 2027.',
        category: 'fitness',
        type: 'run',
        targetMiles: 2,
      },
    ];
  }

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
 * Generates all 53 calendar weeks covering Dec 29, 2026 through Dec 31, 2027.
 * Week 1 is Tue Dec 29, 2026 – Sun Jan 3, 2027 (Dec 29–31 running warm-up + Jan 1–3 kickoff),
 * Weeks 2–52 are full Mon–Sun weeks, and Week 53 is Mon Dec 27 – Fri Dec 31, 2027.
 */
export function getAllPlanWeeks() {
  const weeks = [];
  const startPlan = Temporal.PlainDate.from('2026-12-29');
  const endPlan = Temporal.PlainDate.from('2027-12-31');
  let cursor = startPlan;
  let index = 0;

  while (Temporal.PlainDate.compare(cursor, endPlan) <= 0) {
    const days = [];
    // Advance day-by-day until Sunday (dayOfWeek === 7) or Dec 31, 2027
    while (Temporal.PlainDate.compare(cursor, endPlan) <= 0) {
      days.push(cursor.toString());
      const dow = cursor.dayOfWeek;
      cursor = cursor.add({ days: 1 });
      if (dow === 7) break;
    }

    const weekNum = index + 1;
    const endIso = days[days.length - 1];
    weeks.push({
      index,
      label: `Week ${weekNum}`,
      shortLabel: `W${weekNum}`,
      startIso: days[0],
      endIso,
      sundayIso: endIso,
      days,
      isQuarterlyReview:
        endIso === '2027-03-28' ||
        endIso === '2027-06-27' ||
        endIso === '2027-09-26' ||
        endIso === '2027-12-26',
    });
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
    if (!isActivePlanDate(iso)) continue;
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

/**
 * Checks whether a Playbook task is complete (checking both playbook & linked milestone state).
 */
export function isPlaybookTaskDone(state, task) {
  if (state.completedPlaybook[task.id]) return true;
  if (task.milestoneId && state.completedMilestones[task.milestoneId]) return true;
  return false;
}

/**
 * Computes rich per-goal & overall progress bar metrics for the 2027 Plan.
 */
export function computeGoalProgressSummary(state) {
  const t = computeYearTelemetry(state);
  const s = state.settings;
  const tr = state.trackers;

  // Helper to compute checklist done/total for a playbook section
  const secStats = (sectionId) => {
    const sec = PLAYBOOK_SECTIONS.find((x) => x.id === sectionId);
    if (!sec) return { done: 0, total: 0, pct: 0 };
    const total = sec.tasks.length;
    const done = sec.tasks.filter((task) => isPlaybookTaskDone(state, task)).length;
    const pct = total > 0 ? Math.round((done / total) * 100) : 0;
    return { done, total, pct };
  };

  // Count completed Sunday reviews in 2027
  let reviewsDone = 0;
  for (const [iso, rev] of Object.entries(state.reviews || {})) {
    if (!iso.startsWith('2027-')) continue;
    if (rev && (rev.completed || Object.values(rev.scores || {}).some((v) => Number(v) > 0))) {
      reviewsDone++;
    }
  }

  // Count weekly chess & league games logged in 2027
  let chessGames = 0;
  let leagueGames = 0;
  for (const [iso, d] of Object.entries(state.days || {})) {
    if (!iso.startsWith('2027-')) continue;
    if (d.chess) chessGames++;
    if (d.league) leagueGames++;
  }

  const annualMilesGoal = Math.round(s.weeklyMilesTarget * 52);
  const annualGymGoal = s.weeklyGymFloor * 52;
  const annualWakeGoal = s.weeklyWakeTarget * 52;

  const kickoff = secStats('week1-kickoff');
  const trust = secStats('trust');
  const job = secStats('job');
  const sidebiz = secStats('sidebiz');
  const fitness = secStats('fitness');
  const leagues = secStats('leagues');
  const life = secStats('life');

  const innerCount = (state.innerCircle || []).length;
  const peoplePct = Math.min(100, Math.round((innerCount / 15) * 100));
  const profitPct = Math.min(100, Math.round((t.peakSideProfit / 5000) * 100));
  const milesPct = Math.min(100, Math.round((t.totalMiles / annualMilesGoal) * 100));
  const gymPct = Math.min(100, Math.round((t.totalGym / annualGymGoal) * 100));
  const wakePct = Math.min(100, Math.round((t.totalWake / annualWakeGoal) * 100));
  const reviewPct = Math.min(100, Math.round((reviewsDone / 52) * 100));

  // Combine side business checklist + profit progress (50/50 blend if profit logged, otherwise milestone pct or higher of both)
  const sideCombinedPct = Math.max(sidebiz.pct, Math.round((sidebiz.pct + profitPct) / 2));

  // Master checklist across all 7 playbook sections + inner circle 15 people milestone
  const allPlaybookTasks = PLAYBOOK_SECTIONS.flatMap((sec) => sec.tasks);
  const playbookDone = allPlaybookTasks.filter((task) => isPlaybookTaskDone(state, task)).length;
  const playbookTotal = allPlaybookTasks.length;
  const overallMilestonePct = t.milestonesTotal > 0 ? Math.round((t.milestonesDone / t.milestonesTotal) * 100) : 0;

  const tracks = [
    {
      id: 'week1-kickoff',
      cardId: 'goal-card-week1-kickoff',
      title: 'Week 1 Kickoff (Jan 1–3)',
      category: 'character',
      pct: kickoff.pct,
      metric: `${kickoff.done}/${kickoff.total} tasks`,
      sub: 'Calendar locked, physical booked, attorney refs, 1st review',
    },
    {
      id: 'trust',
      cardId: 'goal-card-trust',
      title: 'House Trust (Rio Rico & Nogales)',
      category: 'trust',
      pct: trust.pct,
      metric: `${trust.done}/${trust.total} milestones`,
      sub: 'Deadline Mar 31 · Santa Cruz County Recorder',
    },
    {
      id: 'job',
      cardId: 'goal-card-job',
      title: '$200k Job Search',
      category: 'job',
      pct: job.pct,
      metric: `${job.done}/${job.total} milestones`,
      sub: `${t.totalApps} apps · ${t.totalConvos} convos · ${tr.jobCompaniesCount || 0}/30 companies`,
    },
    {
      id: 'sidebiz',
      cardId: 'goal-card-sidebiz',
      title: '$5,000/mo Side Business',
      category: 'sidebiz',
      pct: sideCombinedPct,
      metric: `$${t.peakSideProfit.toLocaleString()}/$5k · ${sidebiz.done}/${sidebiz.total} tasks`,
      sub: `Q3 $2,000/mo · Dec $5,000/mo net profit`,
    },
    {
      id: 'running',
      cardId: 'goal-card-fitness',
      title: `Running (${s.weeklyMilesTarget}+ mi/week)`,
      category: 'fitness',
      pct: milesPct,
      metric: `${t.totalMiles} / ${annualMilesGoal} mi`,
      sub: `${fitness.done}/${fitness.total} fitness milestones · Fall 10K`,
    },
    {
      id: 'gym',
      cardId: 'goal-card-fitness',
      title: `Gym (${s.weeklyGymFloor}–5×/week)`,
      category: 'fitness',
      pct: gymPct,
      metric: `${t.totalGym} / ${annualGymGoal} sessions`,
      sub: 'Mon / Wed / Fri full-body floor + quarterly retests',
    },
    {
      id: 'wakeup',
      cardId: 'goal-card-fitness',
      title: `${s.wakeTime} Wake-Up (${s.weeklyWakeTarget}/7 days)`,
      category: 'fitness',
      pct: wakePct,
      metric: `${t.totalWake} / ${annualWakeGoal} days`,
      sub: `In bed by ${s.bedTime} with phone out of reach`,
    },
    {
      id: 'character',
      cardId: 'goal-card-character',
      title: 'Become a Better Man (Sunday Reviews)',
      category: 'character',
      pct: reviewPct,
      metric: `${reviewsDone}/52 reviews · Avg ${t.avgCharacter}/5`,
      sub: 'Decisive · Calm · No Complaining · Good to Loved Ones',
    },
    {
      id: 'relationships',
      cardId: 'goal-card-relationships',
      title: 'Relationships & 15 Inner Circle',
      category: 'relationships',
      pct: peoplePct,
      metric: `${innerCount}/15 people · ${t.totalCalls} calls`,
      sub: '2 calls + 1 date/family weekly · 1 hang + 2 new monthly',
    },
    {
      id: 'leagues',
      cardId: 'goal-card-leagues',
      title: 'Two Leagues (Flag Football & Chess)',
      category: 'leagues',
      pct: leagues.pct,
      metric: `${leagues.done}/${leagues.total} joined`,
      sub: `${leagueGames} football · ${chessGames} chess games logged`,
    },
    {
      id: 'life',
      cardId: 'goal-card-life',
      title: 'Money, Health & Rest',
      category: 'life',
      pct: life.pct,
      metric: `${life.done}/${life.total} tasks`,
      sub: tr.savingsGoal > 0
        ? `Savings: $${Number(tr.savingsCurrent || 0).toLocaleString()} / $${Number(tr.savingsGoal).toLocaleString()}`
        : 'Budget, physical, 2× dental, tax pro & 3-mo savings',
    },
  ];

  return {
    overallMilestonePct,
    milestonesDone: t.milestonesDone,
    milestonesTotal: t.milestonesTotal,
    playbookDone,
    playbookTotal,
    playbookPct: playbookTotal > 0 ? Math.round((playbookDone / playbookTotal) * 100) : 0,
    tracks,
    sectionStats: {
      'week1-kickoff': kickoff,
      trust,
      job,
      sidebiz,
      fitness,
      leagues,
      life,
    },
  };
}

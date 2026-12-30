// 2027 Plan — Interactive Application Entry Point
import {
  BASE_WEEKLY_RHYTHM,
  CATEGORIES,
  CHARACTER_TRAITS,
  LEAGUE_LINKS,
  PLAN_MILESTONES,
  PLAYBOOK_SECTIONS,
  QUARTERS,
} from './data.js';
import {
  buildIcsFile,
  createInitialState,
  getDayLog,
  getMonthlyLog,
  getReview,
  loadState,
  saveState,
  triggerDownload,
} from './storage.js';
import {
  FULL_WEEKDAY_NAMES,
  MONTH_NAMES,
  SHORT_MONTH_NAMES,
  WEEKDAY_NAMES_MON,
  WEEKDAY_NAMES_SUN,
  buildMonthGrid,
  computeGoalProgressSummary,
  computeWeekStats,
  computeYearTelemetry,
  formatFullDate,
  formatShortDate,
  getAllPlanWeeks,
  getDayCompletionScore,
  getEventsForDate,
  getQuarterForDate,
  getRhythmForDate,
  getTodayPlainDate,
  getUpcomingAndOverdueEvents,
  isActivePlanDate,
  isPlaybookTaskDone,
  isWarmupDate,
  WARMUP_DATES,
} from './calendar.js';
import {
  APPS_SCRIPT_SNIPPET,
  fetchLiveFinancials,
  renderFinancialsView,
  saveAppsScriptUrl,
  savePasscode,
} from './financials-view.js';
import { formatCurrency, formatSignedCurrency } from './financials-parser.js';

// App runtime state
let state = null;
let allWeeks = [];
const financialsState = {
  status: 'idle', // 'idle' | 'loading' | 'ok' | 'auth_required' | 'passcode_required' | 'error'
  source: null,
  sourceLabel: '',
  sheetUrl: '',
  fetchedAt: null,
  message: '',
  parsed: null,
};
const ui = {
  view: 'home', // 'home' | 'month' | 'year' | 'week' | 'goals' | 'financials'
  year: 2027,
  month: 1, // 1..12 (all of 2027)
  weekIndex: 0, // 0..52 (Weeks 1–53 of 2027)
  activeCategory: 'all', // 'all' | 'deadlines' | category id
  openDayIso: null,
};

// HTML escaping helper for safe dynamic rendering
function esc(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function catColor(catId) {
  return `var(${(CATEGORIES[catId] && CATEGORIES[catId].colorVar) || '--accent'})`;
}

function showToast(message) {
  const region = document.getElementById('toast-region');
  if (!region) return;
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = message;
  region.appendChild(el);
  setTimeout(() => el.remove(), 2800);
}

// Persist state & re-render telemetry + current view
function commit(options = { renderView: true }) {
  saveState(state);
  renderTelemetry();
  if (options.renderView) {
    render();
  }
}

// ==========================================================================
// Color Scheme Management (Modern Web Guidance: dark-mode-toggle)
// ==========================================================================

function getStoredColorScheme() {
  try {
    const val = localStorage.getItem('color-scheme');
    return val === 'light' || val === 'dark' ? val : null;
  } catch {
    return null;
  }
}

function applyColorScheme(pref) {
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (pref === 'light' || pref === 'dark') {
    try {
      localStorage.setItem('color-scheme', pref);
    } catch {}
    if (meta) meta.content = pref;
  } else {
    try {
      localStorage.removeItem('color-scheme');
    } catch {}
    if (meta) meta.content = 'light dark';
  }
}

function getSystemColorSchemeLabel() {
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

// 2-state quick toggle per Modern Web Guidance (dark-mode-toggle):
// Switches to opposite of currently rendered scheme; removes override when returning to OS default.
function toggleQuickColorScheme() {
  const stored = getStoredColorScheme();
  const system = getSystemColorSchemeLabel();
  const rendered = stored || system;
  const target = rendered === 'dark' ? 'light' : 'dark';
  if (target === system) {
    applyColorScheme(null);
  } else {
    applyColorScheme(target);
  }
  const settingsDialog = document.getElementById('settings-dialog');
  if (settingsDialog && settingsDialog.open) renderSettingsContent();
  showToast(`Switched to ${target} mode`);
}

// ==========================================================================
// Dialog Light-Dismiss Fallback (Modern Web Guidance: dialog)
// ==========================================================================

function installDialogFallbacks() {
  if (!('closedBy' in HTMLDialogElement.prototype)) {
    const outside = (e, dialog) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    for (const dialog of document.querySelectorAll('dialog[closedby="any"]')) {
      let pressedOutside = false;
      dialog.addEventListener('pointerdown', (e) => {
        pressedOutside = outside(e, dialog);
      });
      dialog.addEventListener('pointerup', (e) => {
        if (pressedOutside && outside(e, dialog)) dialog.close();
      });
    }
  }

  // Always reset returnValue on close to avoid stale values
  for (const dialog of document.querySelectorAll('dialog')) {
    dialog.addEventListener('close', () => {
      dialog.returnValue = '';
    });
  }
}

// ==========================================================================
// Header Telemetry & Filter Controls
// ==========================================================================

function renderTelemetry() {
  const el = document.getElementById('telemetry-bar');
  if (!el) return;
  const t = computeYearTelemetry(state);

  el.innerHTML = `
    <span class="telemetry-stat">
      <span class="telemetry-dot" style="--dot-color: var(--cat-fitness)"></span>
      <span>2027 Miles:</span> <strong>${t.totalMiles}</strong>
    </span>
    <span class="telemetry-stat">
      <span class="telemetry-dot" style="--dot-color: var(--cat-fitness)"></span>
      <span>Gym:</span> <strong>${t.totalGym}</strong>
    </span>
    <span class="telemetry-stat">
      <span class="telemetry-dot" style="--dot-color: var(--cat-fitness)"></span>
      <span>6:30 Wake-ups:</span> <strong>${t.totalWake}</strong>
    </span>
    <span class="telemetry-stat">
      <span class="telemetry-dot" style="--dot-color: var(--cat-character)"></span>
      <span>Character Avg:</span> <strong>${t.avgCharacter}/5</strong>
    </span>
    <span class="telemetry-stat">
      <span class="telemetry-dot" style="--dot-color: var(--cat-job)"></span>
      <span>Apps / Convos:</span> <strong>${t.totalApps} / ${t.totalConvos}</strong>
    </span>
    <span class="telemetry-stat">
      <span class="telemetry-dot" style="--dot-color: var(--cat-sidebiz)"></span>
      <span>Peak Side Profit:</span> <strong>$${t.peakSideProfit.toLocaleString()}/mo</strong>
    </span>
    <span class="telemetry-stat">
      <span class="telemetry-dot" style="--dot-color: var(--cat-trust)"></span>
      <span>Milestones:</span> <strong>${t.milestonesDone}/${t.milestonesTotal}</strong>
    </span>
  `;
}

function renderControlStrip() {
  const strip = document.getElementById('control-strip');
  const subnav = document.getElementById('view-subnav');
  const filters = document.getElementById('category-filters');

  if (ui.view === 'home' || ui.view === 'week' || ui.view === 'goals' || ui.view === 'financials') {
    strip.hidden = true;
    return;
  }
  strip.hidden = false;

  if (ui.view === 'month') {
    const sampleIso = `${ui.year}-${String(ui.month).padStart(2, '0')}-15`;
    const q = getQuarterForDate(sampleIso);
    const isJan = ui.year === 2027 && ui.month === 1;

    const monthsList = SHORT_MONTH_NAMES.map((name, idx) => ({ year: 2027, month: idx + 1, label: name }));

    subnav.innerHTML = `
      <div class="month-switcher">
        <button type="button" class="btn btn-icon" id="btn-prev-month" aria-label="Previous month" ${isJan ? 'disabled' : ''}>
          <svg class="icon" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12.5 4.5L7 10l5.5 5.5"/></svg>
        </button>
        <h2 class="month-heading">${MONTH_NAMES[ui.month - 1]} ${ui.year}</h2>
        <button type="button" class="btn btn-icon" id="btn-next-month" aria-label="Next month" ${ui.year === 2027 && ui.month === 12 ? 'disabled' : ''}>
          <svg class="icon" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M7.5 4.5L13 10l-5.5 5.5"/></svg>
        </button>
        <span class="quarter-pill" style="--q-color: ${catColor(q.accent)}">
          <strong>${esc(q.name)}:</strong> ${esc(q.push)}
        </span>
      </div>
      <div class="month-strip" role="group" aria-label="Jump to month">
        ${monthsList
          .map(
            (m) => `
          <button
            type="button"
            class="month-chip ${m.year === ui.year && m.month === ui.month ? 'is-active' : ''}"
            data-jump-year="${m.year}"
            data-jump-month="${m.month}"
          >${m.label}</button>`
          )
          .join('')}
      </div>
    `;
  } else if (ui.view === 'year') {
    subnav.innerHTML = `
      <div class="month-switcher">
        <h2 class="month-heading">2027 Full Year (All 365 Days)</h2>
        <span class="quarter-pill" style="--q-color: var(--accent)">
          Click any month to zoom in, or click any day to check in
        </span>
      </div>
    `;
  }

  // Category filter pills
  const pillDefs = [
    { id: 'all', label: 'All Goals', color: 'var(--accent)' },
    { id: 'deadlines', label: 'Deadlines Only', color: 'var(--cat-relationships)' },
    ...Object.values(CATEGORIES).map((c) => ({
      id: c.id,
      label: c.label,
      color: `var(${c.colorVar})`,
    })),
  ];

  filters.innerHTML = pillDefs
    .map(
      (p) => `
      <button
        type="button"
        class="filter-pill ${ui.activeCategory === p.id ? 'is-active' : ''}"
        style="--pill-color: ${p.color}"
        data-filter-cat="${p.id}"
        aria-pressed="${ui.activeCategory === p.id}"
      >
        <span class="cat-swatch" aria-hidden="true"></span>
        <span>${esc(p.label)}</span>
      </button>`
    )
    .join('');
}

// ==========================================================================
// View 0: Home — 2027 Executive Summary & Highest Priorities
// ==========================================================================

function renderHomeView() {
  const today = getTodayPlainDate();
  const todayStr = today.toString();
  const focusIso = isActivePlanDate(todayStr) ? todayStr : '2027-01-01';
  const currentQ = getQuarterForDate(focusIso);
  const progress = computeGoalProgressSummary(state);
  const t = computeYearTelemetry(state);
  const s = state.settings;
  const activeWeek = allWeeks[ui.weekIndex] || allWeeks[0];
  const weekStats = activeWeek ? computeWeekStats(activeWeek, state) : null;
  const milesTarget = activeWeek && (activeWeek.startIso.startsWith('2026-12') || activeWeek.startIso.startsWith('2027-01')) ? 7 : s.weeklyMilesTarget;

  // Warm-up Dec 30-31 quick cards
  const warmupStripHtml = WARMUP_DATES.map((wIso) => {
    const pd = Temporal.PlainDate.from(wIso);
    const d = getDayLog(state, wIso);
    const ran = Boolean(d.completedItems?.['warmup-run']) || (Number(d.miles) || 0) > 0;
    const isToday = wIso === todayStr;
    return `
      <button type="button" class="warmup-day-pill ${ran ? 'is-done' : ''} ${isToday ? 'is-today' : ''}" data-open-day="${wIso}">
        <span class="warmup-dow">${FULL_WEEKDAY_NAMES[pd.dayOfWeek].slice(0, 3)}</span>
        <span class="warmup-date mono">Dec ${pd.day}</span>
        <span class="warmup-tag">${Number(d.miles) > 0 ? `${d.miles} mi ✓` : ran ? 'Run ✓' : 'Run'}</span>
      </button>`;
  }).join('');

  // Helper to find the next incomplete task in a playbook section
  const nextTaskFor = (sectionId) => {
    const sec = PLAYBOOK_SECTIONS.find((x) => x.id === sectionId);
    if (!sec) return null;
    return sec.tasks.find((task) => !isPlaybookTaskDone(state, task)) || null;
  };

  const ss = progress.sectionStats;
  const trustNext = nextTaskFor('trust');
  const jobNext = nextTaskFor('job');
  const sideNext = nextTaskFor('sidebiz');

  const topPriorities = [
    {
      rank: '01',
      title: 'Finalize Rio Rico & Nogales House Trust',
      quarter: 'Q1 Priority · Due Mar 31',
      category: 'trust',
      pct: ss.trust.pct,
      metric: `${ss.trust.done}/${ss.trust.total} steps`,
      summary: 'Hire AZ estate attorney, sign & notarize trust/will/POA, and record deeds with Santa Cruz County Recorder + update insurance.',
      nextStep: trustNext ? `Next (${formatShortDate(trustNext.due)}): ${trustNext.text}` : 'All Trust milestones complete!',
      actionDate: trustNext ? trustNext.due : '2027-03-31',
      cardId: 'goal-card-trust',
    },
    {
      rank: '02',
      title: 'Secure a $200k Job Offer',
      quarter: 'Q2 Priority · Due Jun 30',
      category: 'job',
      pct: ss.job.pct,
      metric: `${ss.job.done}/${ss.job.total} steps · ${t.totalApps} apps`,
      summary: 'Define $200k target by Jan 10, finish resume & 30 companies by Jan 31, run Feb–May sprint (5 tailored apps + 5 convos/wk), Apr 1 checkpoint.',
      nextStep: jobNext ? `Next (${formatShortDate(jobNext.due)}): ${jobNext.text}` : 'Signed $200k offer achieved!',
      actionDate: jobNext ? jobNext.due : '2027-06-30',
      cardId: 'goal-card-job',
    },
    {
      rank: '03',
      title: 'Build $5,000/mo Side Business (Net Profit)',
      quarter: 'Q3 $2k/mo · Q4 $5k/mo by Dec 31',
      category: 'sidebiz',
      pct: progress.tracks.find((x) => x.id === 'sidebiz')?.pct || 0,
      metric: `$${t.peakSideProfit.toLocaleString()}/$5,000 · ${ss.sidebiz.done}/${ss.sidebiz.total} steps`,
      summary: 'Run ONE business until it works. 3 skill-based ideas + 10 customer convos by Feb 15, pick 1 by Mar 31, first sale by Jun 30.',
      nextStep: sideNext ? `Next (${formatShortDate(sideNext.due)}): ${sideNext.text}` : '$5,000/mo profit target reached!',
      actionDate: sideNext ? sideNext.due : '2027-12-31',
      cardId: 'goal-card-sidebiz',
    },
    {
      rank: '04',
      title: 'Daily Engine: Fitness, 6:30 AM & Better Man',
      quarter: 'Year-Round Foundation',
      category: 'fitness',
      pct: Math.round(
        ((progress.tracks.find((x) => x.id === 'running')?.pct || 0) +
          (progress.tracks.find((x) => x.id === 'gym')?.pct || 0) +
          (progress.tracks.find((x) => x.id === 'wakeup')?.pct || 0)) /
          3
      ),
      metric: `${t.totalMiles} mi · ${t.totalGym} gym · ${t.totalWake} wake-ups`,
      summary: 'Run 8+ mi/wk (Feb 1+), Gym 3–5×/wk (Mon/Wed/Fri floor), bed 10:30 PM / wake 6:30 AM (5/7 days), score 4 character traits 1–5 every Sunday.',
      nextStep: `Character Avg: ${t.avgCharacter}/5 across ${t.reviewsLogged} Sunday reviews · Fall 10K target`,
      actionDate: '2027-01-10',
      cardId: 'goal-card-fitness',
    },
    {
      rank: '05',
      title: 'Close Relationships & Two Leagues',
      quarter: 'Weekly Rhythm + Jan Sign-Ups',
      category: 'relationships',
      pct: Math.round(
        ((progress.tracks.find((x) => x.id === 'relationships')?.pct || 0) +
          (progress.tracks.find((x) => x.id === 'leagues')?.pct || 0)) /
          2
      ),
      metric: `${state.innerCircle.length}/15 inner circle · ${ss.leagues.done}/${ss.leagues.total} leagues`,
      summary: 'List 15 close people & birthdays (Jan 10), call 2 close people + 1 date/family weekly, register for Volo Flag Football (Jan 15) & Chess league (Jan 31).',
      nextStep: 'Weekly: 2 calls, 1 date/family time, 1 rated chess game, 1 flag football game + 1 rest evening.',
      actionDate: '2027-01-15',
      cardId: 'goal-card-relationships',
    },
  ];

  // Next 6 incomplete upcoming milestones from focusIso onward
  const upcomingDeadlines = [...PLAN_MILESTONES, ...(state.customEvents || [])]
    .filter((m) => m.date >= focusIso && !state.completedMilestones[m.id])
    .sort((a, b) => a.date.localeCompare(b.date) || Number(b.critical) - Number(a.critical))
    .slice(0, 6);

  // Financials teaser block
  let finTeaserHtml = '';
  if (financialsState.status === 'ok' && financialsState.parsed) {
    const { netWorth: nw, mom } = financialsState.parsed;
    const totalNw = nw.totalNetWorth ?? mom.latestCompleted?.netWorth ?? 0;
    const latestDelta = mom.latestCompleted?.delta ?? null;
    const totalEq = mom.latestEquity?.realEstate?.totalEquity ?? null;
    finTeaserHtml = `
      <div class="home-fin-stats">
        <div>
          <span class="kpi-label">Live Net Worth</span>
          <div class="kpi-value" style="--kpi-color: var(--cat-fitness)">${formatCurrency(totalNw)}</div>
          ${latestDelta !== null ? `<span class="kpi-sub">MoM: <strong>${formatSignedCurrency(latestDelta)}</strong></span>` : ''}
        </div>
        <div>
          <span class="kpi-label">Real Estate Equity</span>
          <div class="kpi-value" style="--kpi-color: var(--cat-trust)">${formatCurrency(totalEq)}</div>
          <span class="kpi-sub">Liquid Cash: ${formatCurrency(nw.liquidCash)}</span>
        </div>
      </div>
    `;
  } else {
    finTeaserHtml = `
      <p class="goal-summary">Live-synced to your <strong>My Financials</strong> Google Sheet (Net Worth, MoM Trajectory, Real Estate Equity, Lending &amp; 2028 Target).</p>
    `;
  }

  // Home Key Stats calculations (Total Miles, Net Worth Increase from $245k baseline, etc.)
  const nwBaseline = Number(state.trackers.netWorthBaseline) || 245000;
  const liveNw =
    financialsState.status === 'ok' && financialsState.parsed
      ? financialsState.parsed.netWorth.totalNetWorth ?? financialsState.parsed.mom.latestCompleted?.netWorth ?? null
      : null;
  const currentNw =
    liveNw !== null
      ? liveNw
      : state.trackers.manualNetWorth !== null && state.trackers.manualNetWorth !== ''
        ? Number(state.trackers.manualNetWorth)
        : nwBaseline;
  const nwIncrease = currentNw - nwBaseline;
  const nwIncreasePct = nwBaseline > 0 ? Math.round((nwIncrease / nwBaseline) * 1000) / 10 : 0;

  const annualMilesGoal = Math.round(s.weeklyMilesTarget * 52);
  const annualGymGoal = s.weeklyGymFloor * 52;
  const annualWakeGoal = s.weeklyWakeTarget * 52;
  const milesPct = Math.min(100, Math.round((t.totalMiles / annualMilesGoal) * 100));
  const gymPct = Math.min(100, Math.round((t.totalGym / annualGymGoal) * 100));
  const wakePct = Math.min(100, Math.round((t.totalWake / annualWakeGoal) * 100));
  const sidePct = Math.min(100, Math.round((t.peakSideProfit / 5000) * 100));
  const charTrack = progress.tracks.find((x) => x.id === 'character');
  const reviewsPct = charTrack ? charTrack.pct : 0;
  const milestonesPct = progress.overallMilestonePct;

  const homeStatsHtml = `
    <section aria-label="2027 key stats overview" style="margin-block-end: 1.35rem;">
      <div class="section-heading-row" style="margin-block-end: 0.7rem;">
        <h2 style="font-size: 1.05rem; font-weight: 800;">2027 Scoreboard &amp; Key Stats</h2>
        <span class="milestone-meta">Live totals across your calendar &amp; financials</span>
      </div>
      <div class="home-stats-grid">
        <article class="home-stat-card" style="--stat-color: var(--cat-fitness)">
          <div class="home-stat-top">
            <span class="kpi-label">Total Miles Run</span>
            <span class="mini-month-badge mono">${milesPct}%</span>
          </div>
          <div class="home-stat-value mono" style="color: var(--cat-fitness)">${t.totalMiles} <span class="home-stat-unit">mi</span></div>
          <div class="progress-track"><div class="progress-fill" style="--q-color: var(--cat-fitness); --pct: ${milesPct}%"></div></div>
          <span class="kpi-sub">Goal: ${annualMilesGoal} mi/yr (${s.weeklyMilesTarget}+ mi/wk)</span>
        </article>

        <article class="home-stat-card" style="--stat-color: var(--cat-trust)">
          <div class="home-stat-top">
            <span class="kpi-label">Net Worth Increase</span>
            ${
              liveNw !== null
                ? `<span class="mini-month-badge" style="color: var(--cat-fitness);">Live Sheet</span>`
                : `<button type="button" class="text-btn" id="btn-edit-home-nw" style="font-size: 0.72rem;">Update $</button>`
            }
          </div>
          <div class="home-stat-value mono" style="color: ${nwIncrease > 0 ? 'var(--cat-fitness)' : nwIncrease < 0 ? 'var(--cat-relationships)' : 'var(--text-primary)'}">
            ${formatSignedCurrency(nwIncrease)}
          </div>
          <span class="kpi-sub">
            From <strong>$245k</strong> baseline (${nwIncreasePct >= 0 ? '+' : ''}${nwIncreasePct}%)
          </span>
          <span class="kpi-sub mono">Current: <strong>${formatCurrency(currentNw)}</strong></span>
        </article>

        <article class="home-stat-card" style="--stat-color: var(--cat-job)">
          <div class="home-stat-top">
            <span class="kpi-label">Gym Sessions</span>
            <span class="mini-month-badge mono">${gymPct}%</span>
          </div>
          <div class="home-stat-value mono" style="color: var(--cat-job)">${t.totalGym}</div>
          <div class="progress-track"><div class="progress-fill" style="--q-color: var(--cat-job); --pct: ${gymPct}%"></div></div>
          <span class="kpi-sub">Goal: ${annualGymGoal}+ floor (${s.weeklyGymFloor}–5×/wk)</span>
        </article>

        <article class="home-stat-card" style="--stat-color: var(--cat-fitness)">
          <div class="home-stat-top">
            <span class="kpi-label">${esc(s.wakeTime)} Wake-Ups</span>
            <span class="mini-month-badge mono">${wakePct}%</span>
          </div>
          <div class="home-stat-value mono">${t.totalWake} <span class="home-stat-unit">days</span></div>
          <div class="progress-track"><div class="progress-fill" style="--q-color: var(--cat-fitness); --pct: ${wakePct}%"></div></div>
          <span class="kpi-sub">Goal: ${annualWakeGoal} days (${s.weeklyWakeTarget}/7 steady)</span>
        </article>

        <article class="home-stat-card" style="--stat-color: var(--cat-sidebiz)">
          <div class="home-stat-top">
            <span class="kpi-label">Side Business Profit</span>
            <span class="mini-month-badge mono">${sidePct}%</span>
          </div>
          <div class="home-stat-value mono" style="color: var(--cat-sidebiz)">${formatCurrency(t.peakSideProfit)}<span class="home-stat-unit">/mo</span></div>
          <div class="progress-track"><div class="progress-fill" style="--q-color: var(--cat-sidebiz); --pct: ${sidePct}%"></div></div>
          <span class="kpi-sub">Peak net · Q3 $2k &rarr; Dec $5k/mo</span>
        </article>

        <article class="home-stat-card" style="--stat-color: var(--cat-job)">
          <div class="home-stat-top">
            <span class="kpi-label">Job Search Outreach</span>
            <span class="mini-month-badge mono">${ss.job.done}/${ss.job.total} steps</span>
          </div>
          <div class="home-stat-value mono">${t.totalApps} <span class="home-stat-unit">apps</span> &middot; ${t.totalConvos} <span class="home-stat-unit">convos</span></div>
          <div class="progress-track"><div class="progress-fill" style="--q-color: var(--cat-job); --pct: ${ss.job.pct}%"></div></div>
          <span class="kpi-sub">Target: $200k signed offer by Jun 30</span>
        </article>

        <article class="home-stat-card" style="--stat-color: var(--cat-character)">
          <div class="home-stat-top">
            <span class="kpi-label">Better Man Score</span>
            <span class="mini-month-badge mono">${reviewsPct}%</span>
          </div>
          <div class="home-stat-value mono" style="color: var(--cat-character)">${t.avgCharacter} <span class="home-stat-unit">/ 5</span></div>
          <div class="progress-track"><div class="progress-fill" style="--q-color: var(--cat-character); --pct: ${reviewsPct}%"></div></div>
          <span class="kpi-sub">${t.reviewsLogged} / 52 Sunday reviews logged</span>
        </article>

        <article class="home-stat-card" style="--stat-color: var(--cat-relationships)">
          <div class="home-stat-top">
            <span class="kpi-label">People &amp; Milestones</span>
            <span class="mini-month-badge mono">${milestonesPct}%</span>
          </div>
          <div class="home-stat-value mono">${t.totalCalls} <span class="home-stat-unit">calls</span> &middot; ${state.innerCircle.length}<span class="home-stat-unit">/15</span></div>
          <div class="progress-track"><div class="progress-fill" style="--q-color: var(--cat-relationships); --pct: ${milestonesPct}%"></div></div>
          <span class="kpi-sub">${progress.milestonesDone}/${progress.milestonesTotal} key 2027 milestones done</span>
        </article>
      </div>
    </section>
  `;

  return `
    <!-- Hero Executive Banner -->
    <section class="home-hero" aria-label="2027 Plan executive overview">
      <div class="home-hero-main">
        <span class="quarter-pill" style="--q-color: ${catColor(currentQ.accent)}">
          <strong>Active Focus · ${esc(currentQ.name)}:</strong> ${esc(currentQ.push)}
        </span>
        <h2 class="home-hero-title">2027 Plan — Executive Summary</h2>
        <p class="home-hero-sub">
          Nine goals, four quarters, one disciplined rhythm. Done by end of ${esc(currentQ.id === 'WARMUP' ? 'Dec 30–31' : currentQ.id)}: <strong>${esc(currentQ.doneBy)}</strong>.
        </p>
        <div class="home-hero-actions">
          <button type="button" class="btn btn-primary" data-open-day="${focusIso}">
            Open ${isWarmupDate(focusIso) ? `Today (${formatShortDate(focusIso)})` : focusIso === '2027-01-01' ? 'Jan 1 Kickoff' : 'Today'}
          </button>
          <button type="button" class="btn btn-subtle" data-go-view="month">Month Calendar</button>
          <button type="button" class="btn btn-subtle" data-go-view="week">Sunday Review</button>
          <button type="button" class="btn btn-subtle" data-go-view="goals">All Progress Bars</button>
          <button type="button" class="btn btn-subtle" data-go-view="financials">Live Financials</button>
        </div>

        <div class="warmup-strip-box" aria-label="December 30 to 31 running warm-up">
          <div class="warmup-strip-meta">
            <strong>Dec 30–31 Warm-Up</strong>
            <span>Running is the only task needed</span>
          </div>
          <div class="warmup-pills-row">${warmupStripHtml}</div>
        </div>
      </div>

      <div class="home-hero-meter">
        <div class="progress-hero-pct mono">${progress.playbookPct}%</div>
        <div class="progress-hero-label">${progress.playbookDone}/${progress.playbookTotal} Core Tasks &middot; ${progress.milestonesDone}/${progress.milestonesTotal} Milestones</div>
        <div class="progress-track progress-track-lg" style="inline-size: 100%; margin-block-start: 0.45rem;">
          <div class="progress-fill progress-fill-gradient" style="--pct: ${progress.playbookPct}%"></div>
        </div>
        <span class="milestone-meta" style="margin-block-start: 0.25rem;">Updates live as you check off days &amp; deadlines</span>
      </div>
    </section>

    ${homeStatsHtml}

    <!-- Highest Priorities for 2027 -->
    <section aria-label="Highest priorities for 2027">
      <div class="section-heading-row" style="margin-block-end: 0.7rem;">
        <h2 style="font-size: 1.05rem; font-weight: 800;">Highest Priorities for 2027</h2>
        <button type="button" class="text-btn" data-go-view="goals">View all 11 progress bars &rarr;</button>
      </div>
      <div class="priorities-grid">
        ${topPriorities
          .map(
            (p) => `
          <article class="priority-card" style="--p-color: ${catColor(p.category)}">
            <div class="priority-card-top">
              <span class="priority-rank mono">#${p.rank}</span>
              <span class="due-cat-tag" style="--item-color: ${catColor(p.category)}">${esc(p.quarter)}</span>
            </div>
            <h3 class="priority-title">${esc(p.title)}</h3>
            <p class="priority-summary">${esc(p.summary)}</p>
            <div class="card-progress-block">
              <div class="card-progress-meta">
                <span>${esc(p.metric)}</span>
                <strong class="mono">${p.pct}%</strong>
              </div>
              <div class="progress-track progress-track-md">
                <div class="progress-fill" style="--q-color: ${catColor(p.category)}; --pct: ${p.pct}%"></div>
              </div>
            </div>
            <div class="priority-footer">
              <span class="priority-next">${esc(p.nextStep)}</span>
              <button type="button" class="text-btn" data-open-day="${p.actionDate}" style="white-space: nowrap; font-size: 0.76rem;">Open Date &rarr;</button>
            </div>
          </article>`
          )
          .join('')}
      </div>
    </section>

    <!-- 2-Column Executive Pulse -->
    <div class="home-pulse-grid">
      <!-- Upcoming Critical Deadlines -->
      <section class="panel-card">
        <div class="panel-title">
          <h3>Next Critical Deadlines</h3>
          <button type="button" class="text-btn" data-go-view="year" style="font-size: 0.78rem;">Full 2027 Timeline &rarr;</button>
        </div>
        <ul class="milestone-list">
          ${upcomingDeadlines
            .map(
              (ev) => `
            <li class="milestone-row" style="--item-color: ${catColor(ev.category)}">
              <input type="checkbox" data-toggle-milestone="${esc(ev.id)}" aria-label="Mark ${esc(ev.title)} complete">
              <div class="milestone-content">
                <button type="button" class="milestone-date-link" data-open-day="${ev.date}">
                  ${ev.critical ? '★ ' : ''}${esc(ev.title)}
                </button>
                <div class="milestone-meta">
                  <span class="mono">${formatShortDate(ev.date)}</span> &middot; ${esc(CATEGORIES[ev.category]?.short || 'Goal')} &middot; ${esc(ev.detail || '')}
                </div>
              </div>
            </li>`
            )
            .join('')}
        </ul>
      </section>

      <!-- Right Column: Financials Snapshot + Weekly Quotas + Quarterly Order -->
      <div class="side-panel">
        <section class="panel-card">
          <div class="panel-title">
            <h3>Live Financials</h3>
            <button type="button" class="text-btn" data-go-view="financials" style="font-size: 0.78rem;">Open Financials &rarr;</button>
          </div>
          ${finTeaserHtml}
        </section>

        ${
          weekStats
            ? `<section class="panel-card">
                <div class="panel-title">
                  <h3>${esc(activeWeek.label)} Quotas</h3>
                  <button type="button" class="text-btn" data-go-view="week" style="font-size: 0.78rem;">Sunday Review &rarr;</button>
                </div>
                <div class="weekly-quota-strip" style="border-block-start: none; padding-block-start: 0;">
                  <span class="quota-pill ${weekStats.miles >= milesTarget ? 'is-met' : ''}">Miles: <strong>${weekStats.miles}/${milesTarget}+</strong></span>
                  <span class="quota-pill ${weekStats.gymDays >= s.weeklyGymFloor ? 'is-met' : ''}">Gym: <strong>${weekStats.gymDays}/${s.weeklyGymFloor}</strong></span>
                  <span class="quota-pill ${weekStats.wakeDays >= s.weeklyWakeTarget ? 'is-met' : ''}">${esc(s.wakeTime)}: <strong>${weekStats.wakeDays}/${s.weeklyWakeTarget}</strong></span>
                  <span class="quota-pill ${weekStats.calls >= 2 ? 'is-met' : ''}">Calls: <strong>${weekStats.calls}/2</strong></span>
                </div>
              </section>`
            : ''
        }

        <section class="panel-card">
          <div class="panel-title">
            <h3>4-Quarter Attack Plan</h3>
          </div>
          <div class="home-quarters-list">
            ${QUARTERS.map(
              (q) => `
              <div class="home-q-row" style="--q-color: ${catColor(q.accent)}">
                <strong>${esc(q.name)}</strong>
                <span class="home-q-push">${esc(q.push)}</span>
                <span class="milestone-meta">Done: ${esc(q.doneBy)}</span>
              </div>`
            ).join('')}
          </div>
        </section>
      </div>
    </div>
  `;
}

// ==========================================================================
// View 1: Month Calendar View
// ==========================================================================

function renderMonthView() {
  const todayIso = getTodayPlainDate().toString();
  const cells = buildMonthGrid(ui.year, ui.month, state.settings.weekStartsOn);
  const weekdayLabels = state.settings.weekStartsOn === 1 ? WEEKDAY_NAMES_MON : WEEKDAY_NAMES_SUN;
  const weekdayIsoOrder = state.settings.weekStartsOn === 1 ? [1, 2, 3, 4, 5, 6, 7] : [7, 1, 2, 3, 4, 5, 6];

  const getWeekdayHint = (isoDow) => {
    let text = BASE_WEEKLY_RHYTHM[isoDow].summary;
    if (isoDow === state.settings.leagueDayOfWeek && isoDow !== 7) {
      text += ', league';
    }
    if (isoDow === 7 && state.settings.leagueDayOfWeek !== 7) {
      text = 'Rest, 30-min review';
    }
    return text;
  };

  const monthPrefix = `${ui.year}-${String(ui.month).padStart(2, '0')}`;
  const allMonthEvents = [];

  const gridHtml = cells
    .map((cell) => {
      const iso = cell.iso;
      const isWarmup = isWarmupDate(iso);

      // Keep calendar strictly Dec 30–31, 2026 + all 365 days of 2027
      if (!isActivePlanDate(iso)) {
        return `<div class="day-cell is-outside is-non-2027" aria-hidden="true"></div>`;
      }

      const isToday = iso === todayIso;
      const isSunday = cell.plainDate.dayOfWeek === 7;
      const events = isWarmup ? [] : getEventsForDate(iso, state);
      const rhythm = getRhythmForDate(iso, state.settings);
      const dayLog = getDayLog(state, iso);

      if (cell.inMonth) {
        for (const ev of events) allMonthEvents.push(ev);
      }

      // Filter events & rhythm based on activeCategory
      const visibleEvents = events.filter((ev) => {
        if (ui.activeCategory === 'all') return true;
        if (ui.activeCategory === 'deadlines') return true;
        return ev.category === ui.activeCategory;
      });

      const visibleRhythm =
        ui.activeCategory === 'deadlines'
          ? []
          : rhythm.filter((r) => {
              if (r.type === 'wake') return false; // shown as status pip to keep cells crisp
              if (ui.activeCategory === 'all') return true;
              return r.category === ui.activeCategory;
            });

      const hasCritical = visibleEvents.some((e) => e.critical);
      const classes = [
        'day-cell',
        !cell.inMonth && !isWarmup ? 'is-outside' : '',
        isWarmup ? 'is-warmup' : '',
        isToday ? 'is-today' : '',
        isSunday ? 'is-sunday' : '',
        hasCritical ? 'has-critical' : '',
      ]
        .filter(Boolean)
        .join(' ');

      // Status pips for logged habits
      const pips = [];
      if (dayLog.wake630) pips.push(`<span class="status-pip" style="--pip-color: var(--cat-fitness)" title="6:30 AM wake-up"></span>`);
      if (dayLog.gym) pips.push(`<span class="status-pip" style="--pip-color: var(--cat-job)" title="Gym completed"></span>`);
      if (Number(dayLog.miles) > 0 || (isWarmup && dayLog.completedItems?.['warmup-run'])) {
        pips.push(`<span class="status-pip" style="--pip-color: var(--cat-fitness)" title="Ran ${dayLog.miles || 0} mi"></span>`);
      }
      if (dayLog.note && dayLog.note.trim()) pips.push(`<span class="status-pip" style="--pip-color: var(--cat-character)" title="Has note"></span>`);

      const eventChipsHtml = visibleEvents
        .slice(0, 3)
        .map((ev) => {
          const isDone = Boolean(state.completedMilestones[ev.id]);
          const prefix = ev.critical ? '★ ' : '';
          return `<span class="chip is-milestone ${isDone ? 'is-done' : ''}" style="--chip-color: ${catColor(ev.category)}" title="${esc(ev.title)}">${prefix}${esc(ev.title)}</span>`;
        })
        .join('');

      const moreCount = visibleEvents.length > 3 ? `<span class="rhythm-tag">+${visibleEvents.length - 3} more</span>` : '';

      const rhythmTagsHtml = visibleRhythm
        .map((r) => {
          const label =
            isWarmup && Number(dayLog.miles) > 0
              ? `Run ${dayLog.miles}m ✓`
              : isWarmup && dayLog.completedItems?.['warmup-run']
                ? 'Run ✓'
                : r.short;
          return `<span class="rhythm-tag" style="--chip-color: ${catColor(r.category)}">${esc(label)}</span>`;
        })
        .join('');

      const dayNumLabel = isWarmup ? `Dec ${cell.plainDate.day}` : String(cell.plainDate.day);

      return `
        <button type="button" class="${classes}" data-open-day="${iso}" aria-label="${esc(formatFullDate(iso))}">
          <span class="day-top">
            <span class="day-num ${isWarmup ? 'is-warmup-num' : ''}">${dayNumLabel}</span>
            <span class="day-status-dots">${pips.join('')}</span>
          </span>
          <span class="day-chips">
            ${eventChipsHtml}
            ${moreCount}
          </span>
          ${rhythmTagsHtml ? `<span class="chip-rhythm-row">${rhythmTagsHtml}</span>` : ''}
        </button>
      `;
    })
    .join('');

  // Sort sidebar month events chronologically
  allMonthEvents.sort((a, b) => a.date.localeCompare(b.date));
  const mLog = getMonthlyLog(state, monthPrefix);

  const sidebarMilestonesHtml =
    allMonthEvents.length === 0
      ? `<p class="goal-summary">No fixed deadlines in ${MONTH_NAMES[ui.month - 1]} ${ui.year} — stay locked on your weekly rhythm and monthly social/side-business targets.</p>`
      : `<ul class="milestone-list">
          ${allMonthEvents
            .map((ev) => {
              const checked = Boolean(state.completedMilestones[ev.id]);
              return `
                <li class="milestone-row" style="--item-color: ${catColor(ev.category)}">
                  <input
                    type="checkbox"
                    data-toggle-milestone="${esc(ev.id)}"
                    ${checked ? 'checked' : ''}
                    aria-label="Mark ${esc(ev.title)} complete"
                  >
                  <div class="milestone-content">
                    <button type="button" class="milestone-date-link ${checked ? 'is-done' : ''}" data-open-day="${ev.date}">
                      ${ev.critical ? '★ ' : ''}${esc(ev.title)}
                    </button>
                    <div class="milestone-meta mono">${formatShortDate(ev.date)} &middot; ${esc(CATEGORIES[ev.category]?.short || 'Goal')}</div>
                  </div>
                </li>`;
            })
            .join('')}
        </ul>`;

  const monthQuarter = getQuarterForDate(`${monthPrefix}-15`);

  return `
    <div class="month-layout">
      <div class="calendar-card">
        <div class="weekday-header" role="row">
          ${weekdayLabels
            .map(
              (lbl, idx) => `
            <div class="weekday-cell" role="columnheader">
              ${lbl}
              <span class="weekday-rhythm-hint">${esc(getWeekdayHint(weekdayIsoOrder[idx]))}</span>
            </div>`
            )
            .join('')}
        </div>
        <div class="month-grid">
          ${gridHtml}
        </div>
      </div>

      <aside class="side-panel" aria-label="Month milestones and check-in">
        <section class="panel-card">
          <div class="panel-title">
            <h3>${MONTH_NAMES[ui.month - 1]} Milestones</h3>
            <span class="mini-month-badge">${allMonthEvents.filter((e) => state.completedMilestones[e.id]).length}/${allMonthEvents.length}</span>
          </div>
          ${sidebarMilestonesHtml}
        </section>

        <section class="panel-card">
          <div class="panel-title">
            <h3>${SHORT_MONTH_NAMES[ui.month - 1]} Monthly Targets</h3>
          </div>
          <label class="checkbox-row">
            <input type="checkbox" data-month-gettogether="${monthPrefix}" ${mLog.getTogether ? 'checked' : ''}>
            <span>1 Get-together with friends</span>
          </label>
          <div class="form-row">
            <div class="field">
              <label for="m-new-people">New people met (goal: 2)</label>
              <input type="number" id="m-new-people" min="0" max="50" value="${mLog.newPeople || 0}" data-month-newpeople="${monthPrefix}">
            </div>
            <div class="field">
              <label for="m-side-profit">Side profit ($)</label>
              <input type="number" id="m-side-profit" min="0" step="50" value="${mLog.sideProfit || 0}" data-month-profit="${monthPrefix}">
            </div>
          </div>
        </section>

        <section class="panel-card">
          <div class="panel-title">
            <h3>${esc(monthQuarter.name)} Push</h3>
          </div>
          <p class="quarter-push" style="--q-color: ${catColor(monthQuarter.accent)}">${esc(monthQuarter.push)}</p>
          <p class="quarter-done"><strong>Done by end:</strong> ${esc(monthQuarter.doneBy)}</p>
        </section>
      </aside>
    </div>
  `;
}

// ==========================================================================
// View 2: 365-Day Year Overview + Master Timeline
// ==========================================================================

function renderYearView() {
  const todayIso = getTodayPlainDate().toString();
  const allMilestones = [...PLAN_MILESTONES, ...(state.customEvents || [])].sort((a, b) =>
    a.date.localeCompare(b.date)
  );

  // Quarter cards with live completion progress
  const quartersHtml = QUARTERS.map((q) => {
    const qMilestones = allMilestones.filter((m) => {
      const pd = Temporal.PlainDate.from(m.date);
      return pd.year === 2027 && q.months.includes(pd.month);
    });
    const doneCount = qMilestones.filter((m) => state.completedMilestones[m.id]).length;
    const pct = qMilestones.length ? Math.round((doneCount / qMilestones.length) * 100) : 0;

    return `
      <article class="quarter-card" style="--q-color: ${catColor(q.accent)}">
        <div class="quarter-card-header">
          <h2>${esc(q.name)}</h2>
          <span class="mini-month-badge">${doneCount}/${qMilestones.length}</span>
        </div>
        <p class="quarter-push">${esc(q.push)}</p>
        <p class="quarter-done"><strong>Done by end:</strong> ${esc(q.doneBy)}</p>
        <div class="progress-track" aria-label="${pct}% of ${q.id} milestones complete">
          <div class="progress-fill" style="--pct: ${pct}%"></div>
        </div>
      </article>
    `;
  }).join('');

  // All 12 months of 2027
  const yearMonths = MONTH_NAMES.map((name, i) => ({ year: 2027, month: i + 1, label: `${name} 2027` }));

  const dowInitials = state.settings.weekStartsOn === 1 ? ['M', 'T', 'W', 'T', 'F', 'S', 'S'] : ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

  const monthsGridHtml = yearMonths
    .map(({ year, month, label }) => {
      const cells = buildMonthGrid(year, month, state.settings.weekStartsOn);
      const monthEvents = [];

      const daysHtml = cells
        .map((cell) => {
          if (!cell.inMonth) {
            return `<span class="mini-day is-blank" aria-hidden="true"></span>`;
          }
          const iso = cell.iso;
          const events = getEventsForDate(iso, state);
          const matchingEvents = events.filter((e) => {
            if (ui.activeCategory === 'all' || ui.activeCategory === 'deadlines') return true;
            return e.category === ui.activeCategory;
          });
          for (const e of matchingEvents) monthEvents.push(e);

          const score = getDayCompletionScore(iso, state);
          const isToday = iso === todayIso;
          const hasEvent = matchingEvents.length > 0;
          const evColor = hasEvent ? catColor(matchingEvents[0].category) : '';
          const isDimmed =
            ui.activeCategory === 'deadlines'
              ? !hasEvent
              : ui.activeCategory !== 'all' && !hasEvent && !getRhythmForDate(iso, state.settings).some((r) => r.category === ui.activeCategory);

          const classes = [
            'mini-day',
            score > 0 ? `score-${score}` : '',
            isToday ? 'is-today' : '',
            hasEvent ? 'has-event' : '',
            isDimmed ? 'is-dimmed' : '',
          ]
            .filter(Boolean)
            .join(' ');

          const titleText = hasEvent
            ? `${formatShortDate(iso)}: ${matchingEvents.map((e) => e.title).join('; ')}`
            : formatFullDate(iso);

          return `
            <button
              type="button"
              class="${classes}"
              style="${evColor ? `--ev-color: ${evColor}` : ''}"
              data-open-day="${iso}"
              title="${esc(titleText)}"
            >${cell.plainDate.day}</button>
          `;
        })
        .join('');

      const highlightsHtml =
        monthEvents.length > 0
          ? `<div class="mini-month-highlights">
              ${monthEvents
                .slice(0, 3)
                .map(
                  (e) => `
                <div class="mini-hl-item" style="--ev-color: ${catColor(e.category)}">
                  <span class="mini-hl-date">${formatShortDate(e.date)}</span>
                  <span>${esc(e.title)}</span>
                </div>`
                )
                .join('')}
              ${monthEvents.length > 3 ? `<div class="mini-hl-item">+${monthEvents.length - 3} more milestones</div>` : ''}
            </div>`
          : '';

      return `
        <article class="mini-month-card">
          <div class="mini-month-header">
            <button type="button" class="mini-month-title" data-open-month-year="${year}" data-open-month="${month}">
              ${esc(label)}
            </button>
            <span class="mini-month-badge">${monthEvents.length} key</span>
          </div>
          <div class="mini-grid">
            ${dowInitials.map((d) => `<span class="mini-dow">${d}</span>`).join('')}
            ${daysHtml}
          </div>
          ${highlightsHtml}
        </article>
      `;
    })
    .join('');

  // Filtered Master Timeline
  const timelineEvents = allMilestones.filter((m) => {
    if (ui.activeCategory === 'all' || ui.activeCategory === 'deadlines') return true;
    return m.category === ui.activeCategory;
  });

  // Compact 2-day Dec 30–31 Running Warm-Up bar for Year View
  const warmupYearBar = `
    <section class="panel-card warmup-year-bar" aria-label="December 30 to 31 running warm-up">
      <div class="warmup-year-left">
        <h3>Dec 30–31, 2026 &middot; Running Warm-Up</h3>
        <p class="goal-summary">2-day runway into 2027 — running is the only task needed.</p>
      </div>
      <div class="warmup-pills-row">
        ${WARMUP_DATES.map((wIso) => {
          const pd = Temporal.PlainDate.from(wIso);
          const d = getDayLog(state, wIso);
          const ran = Boolean(d.completedItems?.['warmup-run']) || (Number(d.miles) || 0) > 0;
          const isToday = wIso === todayIso;
          return `
            <button type="button" class="warmup-day-pill ${ran ? 'is-done' : ''} ${isToday ? 'is-today' : ''}" data-open-day="${wIso}">
              <span class="warmup-dow">${FULL_WEEKDAY_NAMES[pd.dayOfWeek].slice(0, 3)}</span>
              <span class="warmup-date mono">Dec ${pd.day}</span>
              <span class="warmup-tag">${Number(d.miles) > 0 ? `${d.miles} mi ✓` : ran ? 'Run ✓' : 'Run'}</span>
            </button>`;
        }).join('')}
      </div>
    </section>
  `;

  return `
    <section aria-label="Quarterly order of attack">
      <div class="quarters-grid">${quartersHtml}</div>
    </section>

    ${warmupYearBar}

    <section aria-label="All 12 months of 2027">
      <div class="year-months-grid">${monthsGridHtml}</div>
    </section>

    <section class="panel-card" style="margin-block-start: 1.25rem;" aria-label="Master 2027 deadlines timeline">
      <div class="panel-title">
        <h2>Master 2027 Deadlines &amp; Checkpoints</h2>
        <span class="mini-month-badge">${timelineEvents.filter((m) => state.completedMilestones[m.id]).length}/${timelineEvents.length} done</span>
      </div>
      <ul class="milestone-list">
        ${timelineEvents
          .map((ev) => {
            const done = Boolean(state.completedMilestones[ev.id]);
            return `
              <li class="milestone-row" style="--item-color: ${catColor(ev.category)}">
                <input type="checkbox" data-toggle-milestone="${esc(ev.id)}" ${done ? 'checked' : ''} aria-label="Complete ${esc(ev.title)}">
                <div class="milestone-content">
                  <button type="button" class="milestone-date-link ${done ? 'is-done' : ''}" data-open-day="${ev.date}">
                    ${ev.critical ? '★ ' : ''}${esc(ev.title)}
                  </button>
                  <div class="milestone-meta">
                    <span class="mono">${ev.date}</span> &middot; ${esc(ev.phase || 'Custom')} &middot; ${esc(ev.detail || '')}
                  </div>
                </div>
              </li>`;
          })
          .join('')}
      </ul>
    </section>
  `;
}

// ==========================================================================
// View 3: Week Planner & Sunday Review Scorecard
// ==========================================================================

function renderWeekView() {
  const week = allWeeks[ui.weekIndex] || allWeeks[1];
  const prevWeek = ui.weekIndex > 0 ? allWeeks[ui.weekIndex - 1] : null;
  const prevReview = prevWeek ? getReview(state, prevWeek.sundayIso) : null;
  const carryoverTop3 = prevReview ? (prevReview.topThree || []).filter((x) => x && x.trim()) : [];

  const stats = computeWeekStats(week, state);
  const rev = getReview(state, week.sundayIso);
  const todayIso = getTodayPlainDate().toString();
  const s = state.settings;

  const weekPd = Temporal.PlainDate.from(week.startIso);
  const isJobSprint = weekPd.year === 2027 && weekPd.month >= 2 && weekPd.month <= 5;
  const milesTarget = weekPd.year < 2027 || weekPd.month === 1 ? 7 : s.weeklyMilesTarget;

  const weekOptions = allWeeks
    .map(
      (w) =>
        `<option value="${w.index}" ${w.index === ui.weekIndex ? 'selected' : ''}>${w.label} (${formatShortDate(w.startIso)} – ${formatShortDate(w.endIso)})</option>`
    )
    .join('');

  const carryoverHtml =
    carryoverTop3.length > 0
      ? `<div class="carryover-banner">
          <h3>Top 3 Priorities for This Week (set in ${prevWeek.shortLabel} Sunday Review)</h3>
          <ol class="carryover-list">
            ${carryoverTop3.map((item) => `<li>${esc(item)}</li>`).join('')}
          </ol>
        </div>`
      : '';

  const daysHtml = week.days
    .map((iso) => {
      const pd = Temporal.PlainDate.from(iso);
      const isToday = iso === todayIso;
      const isSun = pd.dayOfWeek === 7;
      const isWarmup = isWarmupDate(iso);
      const d = getDayLog(state, iso);
      const events = isWarmup ? [] : getEventsForDate(iso, state);
      const rhythm = getRhythmForDate(iso, state.settings).filter((r) => r.type !== 'wake');

      const quickTogglesHtml = isWarmup
        ? `<span class="quota-pill ${Number(d.miles) > 0 || d.completedItems?.['warmup-run'] ? 'is-met' : ''}">Warm-Up: <strong>Run Only</strong></span>`
        : `
            <button type="button" class="quick-toggle ${d.wake630 ? 'is-on' : ''}" style="--t-color: var(--cat-fitness)" data-quick-toggle="${iso}" data-field="wake630">6:30</button>
            <button type="button" class="quick-toggle ${d.gym ? 'is-on' : ''}" style="--t-color: var(--cat-job)" data-quick-toggle="${iso}" data-field="gym">Gym</button>
            <button type="button" class="quick-toggle ${d.kindAct ? 'is-on' : ''}" style="--t-color: var(--cat-character)" data-quick-toggle="${iso}" data-field="kindAct">Kind Act</button>
            ${isSun ? `<button type="button" class="quick-toggle ${d.rest ? 'is-on' : ''}" style="--t-color: var(--cat-life)" data-quick-toggle="${iso}" data-field="rest">Rest</button>` : ''}
            ${pd.dayOfWeek === s.leagueDayOfWeek ? `<button type="button" class="quick-toggle ${d.league ? 'is-on' : ''}" style="--t-color: var(--cat-leagues)" data-quick-toggle="${iso}" data-field="league">League</button>` : ''}
          `;

      return `
        <article class="week-day-card ${isToday ? 'is-today' : ''} ${isSun ? 'is-sunday' : ''} ${isWarmup ? 'is-warmup' : ''}">
          <div class="week-day-head">
            <button type="button" class="week-day-btn" data-open-day="${iso}">
              ${FULL_WEEKDAY_NAMES[pd.dayOfWeek].slice(0, 3)} ${pd.month}/${pd.day}
            </button>
            ${Number(d.miles) > 0 ? `<span class="mini-month-badge mono">${d.miles} mi</span>` : ''}
          </div>

          <div class="quick-toggles">${quickTogglesHtml}</div>

          <div class="day-chips">
            ${events
              .map(
                (ev) =>
                  `<span class="chip is-milestone" style="--chip-color: ${catColor(ev.category)}" title="${esc(ev.title)}">${ev.critical ? '★ ' : ''}${esc(ev.title)}</span>`
              )
              .join('')}
            ${rhythm
              .map(
                (r) =>
                  `<span class="chip" style="--chip-color: ${catColor(r.category)}" title="${esc(r.label)}">${esc(r.label)}</span>`
              )
              .join('')}
          </div>
          <button type="button" class="text-btn" style="margin-block-start: auto; font-size: 0.76rem; text-align: start;" data-open-day="${iso}">
            ${isWarmup ? 'Log run miles &rarr;' : 'Log miles, calls &amp; notes &rarr;'}
          </button>
        </article>
      `;
    })
    .join('');

  const traitsHtml = CHARACTER_TRAITS.map((trait) => {
    const val = Number(rev.scores?.[trait.id]) || 0;
    return `
      <div class="trait-row">
        <div class="trait-head">
          <span class="trait-name">${esc(trait.name)}</span>
          <div class="score-buttons" role="group" aria-label="${esc(trait.name)} score 1 to 5">
            ${[1, 2, 3, 4, 5]
              .map(
                (n) => `
              <button
                type="button"
                class="score-btn ${val === n ? 'is-selected' : ''}"
                data-review-score="${week.sundayIso}"
                data-trait="${trait.id}"
                data-score="${n}"
                aria-pressed="${val === n}"
              >${n}</button>`
              )
              .join('')}
          </div>
        </div>
        <p class="trait-cue">${esc(trait.cue)}</p>
      </div>
    `;
  }).join('');

  return `
    <div class="week-header-bar">
      <div class="month-switcher">
        <button type="button" class="btn btn-icon" id="btn-prev-week" aria-label="Previous week" ${ui.weekIndex <= 0 ? 'disabled' : ''}>
          <svg class="icon" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12.5 4.5L7 10l5.5 5.5"/></svg>
        </button>
        <select id="week-selector" aria-label="Choose week of 2027" style="padding: 0.45rem 0.65rem; border-radius: var(--radius-sm); border: 1px solid var(--border-strong); background: var(--bg-surface); font-weight: 700;">
          ${weekOptions}
        </select>
        <button type="button" class="btn btn-icon" id="btn-next-week" aria-label="Next week" ${ui.weekIndex >= allWeeks.length - 1 ? 'disabled' : ''}>
          <svg class="icon" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M7.5 4.5L13 10l-5.5 5.5"/></svg>
        </button>
      </div>
      <div class="header-actions">
        <span class="quarter-pill" style="--q-color: var(--cat-character)">
          <strong>Sunday Review:</strong> ${formatFullDate(week.sundayIso)}
        </span>
      </div>
    </div>

    ${carryoverHtml}

    <div class="week-kpis">
      <div class="kpi-card">
        <span class="kpi-label">Miles Run</span>
        <span class="kpi-value" style="--kpi-color: ${stats.miles >= milesTarget ? 'var(--cat-fitness)' : 'var(--text-primary)'}">${stats.miles} / ${milesTarget}+</span>
        <span class="kpi-sub">Goal: ${milesTarget}+ mi/week</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">Gym Sessions</span>
        <span class="kpi-value" style="--kpi-color: ${stats.gymDays >= s.weeklyGymFloor ? 'var(--cat-fitness)' : 'var(--text-primary)'}">${stats.gymDays} / ${s.weeklyGymFloor}–5</span>
        <span class="kpi-sub">Floor: Mon / Wed / Fri</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">${esc(s.wakeTime)} Wake-ups</span>
        <span class="kpi-value" style="--kpi-color: ${stats.wakeDays >= s.weeklyWakeTarget ? 'var(--cat-fitness)' : 'var(--text-primary)'}">${stats.wakeDays} / ${s.weeklyWakeTarget}</span>
        <span class="kpi-sub">Bed by ${esc(s.bedTime)} (${stats.bedDays}/7)</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">Apps &amp; Convos</span>
        <span class="kpi-value" style="--kpi-color: var(--cat-job)">${stats.apps} / ${stats.convos}</span>
        <span class="kpi-sub">${isJobSprint ? 'Sprint target: 5 apps + 5 convos' : 'Career outreach log'}</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">People &amp; Kindness</span>
        <span class="kpi-value" style="--kpi-color: var(--cat-relationships)">${stats.calls} calls</span>
        <span class="kpi-sub">${stats.dateOrFamily ? '✓ Date/Family' : '○ Date/Family'} &middot; ${stats.kindAct ? '✓ Kind Act' : '○ Kind Act'}</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">Leagues &amp; Rest</span>
        <span class="kpi-value" style="--kpi-color: var(--cat-leagues)">${stats.chess ? '♟' : '○'} ${stats.league ? '🏈' : '○'} ${stats.rest ? '🌙' : '○'}</span>
        <span class="kpi-sub">Chess &middot; Football &middot; Rest Eve</span>
      </div>
    </div>

    <div class="week-days-grid">${daysHtml}</div>

    <section class="review-card" aria-label="30-minute Sunday review scorecard">
      <div class="panel-title">
        <div>
          <h2>30-Minute Sunday Review — ${formatShortDate(week.sundayIso)}</h2>
          <p class="goal-summary">Score the four character traits 1–5, capture numbers, and lock in your Top 3 priorities for next week.</p>
        </div>
        <label class="checkbox-row">
          <input type="checkbox" data-review-done="${week.sundayIso}" ${rev.completed ? 'checked' : ''}>
          <span>Review Completed</span>
        </label>
      </div>

      <div class="review-grid">
        <div class="form-stack">
          <h3 style="font-size: 0.85rem; text-transform: uppercase; letter-spacing: 0.04em; color: var(--text-secondary);">Becoming a Better Man (1–5)</h3>
          ${traitsHtml}
        </div>

        <div class="form-stack">
          <h3 style="font-size: 0.85rem; text-transform: uppercase; letter-spacing: 0.04em; color: var(--text-secondary);">Numbers, Relationships &amp; Next Week</h3>
          <div class="field">
            <label for="rev-profit">Weekly Side Business Profit ($ net, daily sum: $${stats.sideProfit})</label>
            <input type="number" id="rev-profit" step="10" placeholder="${stats.sideProfit}" value="${esc(rev.sideProfit)}" data-review-field="sideProfit" data-sunday="${week.sundayIso}">
          </div>
          <div class="field">
            <label for="rev-who">Who did I call or see this week?</label>
            <textarea id="rev-who" rows="2" placeholder="Names of people you called, planned date/family time, or new people met..." data-review-field="whoContacted" data-sunday="${week.sundayIso}">${esc(rev.whoContacted || '')}</textarea>
          </div>
          <div class="field">
            <label>Top 3 Priorities for Next Week (Decisiveness Habit)</label>
            <input type="text" placeholder="1. Most important priority..." value="${esc(rev.topThree?.[0] || '')}" data-review-top="0" data-sunday="${week.sundayIso}">
            <input type="text" placeholder="2. Second priority..." value="${esc(rev.topThree?.[1] || '')}" data-review-top="1" data-sunday="${week.sundayIso}">
            <input type="text" placeholder="3. Third priority..." value="${esc(rev.topThree?.[2] || '')}" data-review-top="2" data-sunday="${week.sundayIso}">
          </div>
          ${
            week.isQuarterlyReview
              ? `<div class="field" style="padding: 0.75rem; border-radius: var(--radius-md); background: color-mix(in srgb, var(--cat-character) 12%, var(--bg-elevated));">
                  <label for="rev-q-feedback">★ Quarterly Character Check-In: Ask someone close what they’ve noticed</label>
                  <textarea id="rev-q-feedback" rows="3" placeholder="What did they notice about your decisiveness, calmness, complaining, and kindness this quarter?" data-review-field="quarterlyFeedback" data-sunday="${week.sundayIso}">${esc(rev.quarterlyFeedback || '')}</textarea>
                </div>`
              : ''
          }
        </div>
      </div>
    </section>
  `;
}

// ==========================================================================
// View 4: Goals & Progress Command Center
// ==========================================================================

function renderGoalsView() {
  const tr = state.trackers;
  const progress = computeGoalProgressSummary(state);
  const savingsPct = tr.savingsGoal > 0 ? Math.min(100, Math.round((tr.savingsCurrent / tr.savingsGoal) * 100)) : 0;

  const renderCardProgressBar = (done, total, colorVar) => {
    const pct = total > 0 ? Math.round((done / total) * 100) : 0;
    return `
      <div class="card-progress-block">
        <div class="card-progress-meta">
          <span>${done} of ${total} tasks completed</span>
          <strong class="mono">${pct}%</strong>
        </div>
        <div class="progress-track progress-track-md" aria-label="${pct}% complete">
          <div class="progress-fill" style="--q-color: ${colorVar}; --pct: ${pct}%"></div>
        </div>
      </div>
    `;
  };

  const renderChecklist = (section) => `
    <ul class="checklist">
      ${section.tasks
        .map((task) => {
          const checked = isPlaybookTaskDone(state, task);
          return `
            <li class="check-item ${checked ? 'is-done' : ''}">
              <input type="checkbox" id="pb-${task.id}" data-toggle-playbook="${task.id}" data-milestone-id="${task.milestoneId || ''}" ${checked ? 'checked' : ''}>
              <label for="pb-${task.id}">${esc(task.text)}</label>
              <button type="button" class="text-btn check-due" data-open-day="${task.due}" title="Open ${task.due} in calendar">${formatShortDate(task.due)}</button>
            </li>`;
        })
        .join('')}
    </ul>
  `;

  const secById = Object.fromEntries(PLAYBOOK_SECTIONS.map((s) => [s.id, s]));
  const ss = progress.sectionStats;

  // Monthly side profit inputs Jan–Dec 2027
  const profitInputsHtml = SHORT_MONTH_NAMES.map((mName, idx) => {
    const ym = `2027-${String(idx + 1).padStart(2, '0')}`;
    const mLog = getMonthlyLog(state, ym);
    return `
      <div class="month-profit-cell">
        <label for="gp-${ym}">${mName}</label>
        <input type="number" id="gp-${ym}" min="0" step="50" value="${mLog.sideProfit || ''}" placeholder="$0" data-month-profit="${ym}">
      </div>`;
  }).join('');

  // Lifts rows
  const liftPeriods = [
    { key: 'baseline', label: 'Jan 10' },
    { key: 'q1', label: 'Q1 End' },
    { key: 'q2', label: 'Q2 End' },
    { key: 'q3', label: 'Q3 End' },
    { key: 'q4', label: 'Q4 End' },
  ];

  const liftsRowsHtml = liftPeriods
    .map((p) => {
      const row = tr.lifts[p.key] || {};
      return `
        <tr>
          <th scope="row">${p.label}</th>
          <td><input type="text" value="${esc(row.squat || '')}" placeholder="lbs" data-lift-period="${p.key}" data-lift-name="squat" aria-label="${p.label} Squat"></td>
          <td><input type="text" value="${esc(row.bench || '')}" placeholder="lbs" data-lift-period="${p.key}" data-lift-name="bench" aria-label="${p.label} Bench"></td>
          <td><input type="text" value="${esc(row.deadlift || '')}" placeholder="lbs" data-lift-period="${p.key}" data-lift-name="deadlift" aria-label="${p.label} Deadlift"></td>
          <td><input type="text" value="${esc(row.ohp || '')}" placeholder="lbs" data-lift-period="${p.key}" data-lift-name="ohp" aria-label="${p.label} Overhead Press"></td>
        </tr>`;
    })
    .join('');

  // Inner circle 15 people list
  const peopleHtml =
    state.innerCircle.length === 0
      ? `<p class="goal-summary">Add the 15 people you don’t want to drift from. Adding a birthday (MM-DD) puts it straight onto your 2027 calendar &amp; .ics export.</p>`
      : state.innerCircle
          .map(
            (p) => `
          <div class="person-row">
            <div>
              <strong>${esc(p.name)}</strong>
              ${p.relation ? `<span style="color: var(--text-secondary);"> &middot; ${esc(p.relation)}</span>` : ''}
            </div>
            <div style="display: flex; align-items: center; gap: 0.5rem;">
              ${p.birthday ? `<span class="mini-month-badge mono">🎂 ${esc(p.birthday)}</span>` : ''}
              <button type="button" class="text-btn" style="color: var(--cat-relationships);" data-remove-person="${esc(p.id)}" aria-label="Remove ${esc(p.name)}">&times;</button>
            </div>
          </div>`
          )
          .join('');

  const peoplePct = Math.min(100, Math.round((state.innerCircle.length / 15) * 100));
  const charTrack = progress.tracks.find((t) => t.id === 'character');

  return `
    <!-- Master 2027 Task & Goal Progress Bars Dashboard -->
    <section class="progress-dashboard" aria-label="2027 goal and task progress">
      <div class="progress-dashboard-head">
        <div>
          <h2>2027 Goal &amp; Task Progress</h2>
          <p class="goal-summary">Live progress across every goal, milestone checklist, and annual habit target — synced automatically with your calendar.</p>
        </div>
        <div class="progress-hero-stat">
          <span class="progress-hero-pct mono">${progress.playbookPct}%</span>
          <span class="progress-hero-label">${progress.playbookDone}/${progress.playbookTotal} Core Tasks &middot; ${progress.milestonesDone}/${progress.milestonesTotal} Milestones</span>
        </div>
      </div>

      <div class="progress-track progress-track-lg" aria-label="Overall 2027 core tasks ${progress.playbookPct}% complete">
        <div class="progress-fill progress-fill-gradient" style="--pct: ${progress.playbookPct}%"></div>
      </div>

      <div class="progress-tracks-grid">
        ${progress.tracks
          .map(
            (track) => `
          <button type="button" class="progress-track-row" data-scroll-card="${track.cardId}">
            <div class="progress-row-head">
              <span class="progress-row-title">
                <span class="cat-swatch" style="--pill-color: ${catColor(track.category)}" aria-hidden="true"></span>
                <span>${esc(track.title)}</span>
              </span>
              <span class="progress-row-metric mono">${esc(track.metric)} &middot; <strong>${track.pct}%</strong></span>
            </div>
            <div class="progress-track progress-track-md">
              <div class="progress-fill" style="--q-color: ${catColor(track.category)}; --pct: ${track.pct}%"></div>
            </div>
            <span class="progress-row-sub">${esc(track.sub)}</span>
          </button>`
          )
          .join('')}
      </div>
    </section>

    <div class="quarters-grid">
      ${QUARTERS.map(
        (q) => `
        <article class="quarter-card" style="--q-color: ${catColor(q.accent)}">
          <h2>${esc(q.name)}</h2>
          <p class="quarter-push">${esc(q.push)}</p>
          <p class="quarter-done"><strong>Done by end:</strong> ${esc(q.doneBy)}</p>
        </article>`
      ).join('')}
    </div>

    <div class="goals-grid">
      <!-- Week 1 Kickoff -->
      <article id="goal-card-week1-kickoff" class="goal-card" style="--g-color: var(--cat-character)">
        <div class="goal-card-head">
          <h2>${esc(secById['week1-kickoff'].title)}</h2>
          <span class="mini-month-badge">Jan 1–3</span>
        </div>
        <p class="goal-summary">${esc(secById['week1-kickoff'].summary)}</p>
        ${renderCardProgressBar(ss['week1-kickoff'].done, ss['week1-kickoff'].total, 'var(--cat-character)')}
        ${renderChecklist(secById['week1-kickoff'])}
      </article>

      <!-- House Trust -->
      <article id="goal-card-trust" class="goal-card" style="--g-color: var(--cat-trust)">
        <div class="goal-card-head">
          <h2>${esc(secById.trust.title)}</h2>
          <span class="mini-month-badge">Due Mar 31</span>
        </div>
        <p class="goal-summary">${esc(secById.trust.summary)}</p>
        ${renderCardProgressBar(ss.trust.done, ss.trust.total, 'var(--cat-trust)')}
        ${renderChecklist(secById.trust)}
      </article>

      <!-- $200k Job -->
      <article id="goal-card-job" class="goal-card" style="--g-color: var(--cat-job)">
        <div class="goal-card-head">
          <h2>${esc(secById.job.title)}</h2>
          <span class="mini-month-badge">Due Jun 30</span>
        </div>
        <p class="goal-summary">${esc(secById.job.summary)}</p>
        ${renderCardProgressBar(ss.job.done, ss.job.total, 'var(--cat-job)')}
        <div class="form-row">
          <div class="field">
            <label for="tr-role">Target Role</label>
            <input type="text" id="tr-role" placeholder="e.g. Staff Engineer / Director" value="${esc(tr.jobTargetRole)}" data-tracker-field="jobTargetRole">
          </div>
          <div class="field">
            <label for="tr-industry">Industry &amp; Location</label>
            <input type="text" id="tr-industry" placeholder="e.g. FinTech / Remote or PHX" value="${esc(tr.jobIndustry)}" data-tracker-field="jobIndustry">
          </div>
        </div>
        <div class="field">
          <label for="tr-companies">Target Companies Listed (Goal: 30 by Jan 31)</label>
          <input type="number" id="tr-companies" min="0" max="200" value="${tr.jobCompaniesCount || 0}" data-tracker-num="jobCompaniesCount">
        </div>
        ${renderChecklist(secById.job)}
      </article>

      <!-- $5k/mo Side Business -->
      <article id="goal-card-sidebiz" class="goal-card" style="--g-color: var(--cat-sidebiz)">
        <div class="goal-card-head">
          <h2>${esc(secById.sidebiz.title)}</h2>
          <span class="mini-month-badge">$2k Sep &rarr; $5k Dec</span>
        </div>
        <p class="goal-summary">${esc(secById.sidebiz.summary)}</p>
        ${renderCardProgressBar(ss.sidebiz.done, ss.sidebiz.total, 'var(--cat-sidebiz)')}
        <div class="form-row">
          <div class="field">
            <label for="tr-biz-name">Chosen Business (pick 1 by Mar 31)</label>
            <input type="text" id="tr-biz-name" placeholder="The one business you commit to" value="${esc(tr.sideChosenName)}" data-tracker-field="sideChosenName">
          </div>
          <div class="field">
            <label for="tr-biz-limit">Startup Spend Limit ($)</label>
            <input type="text" id="tr-biz-limit" placeholder="e.g. $500 max" value="${esc(tr.sideSpendLimit)}" data-tracker-field="sideSpendLimit">
          </div>
        </div>
        <details class="plan-details">
          <summary>3 Skill-Based Ideas &amp; Customer Discovery (${tr.sideCustomerConvos || 0}/10 convos)</summary>
          <div class="form-stack">
            <input type="text" placeholder="Idea #1" value="${esc(tr.sideIdeas?.[0] || '')}" data-side-idea="0">
            <input type="text" placeholder="Idea #2" value="${esc(tr.sideIdeas?.[1] || '')}" data-side-idea="1">
            <input type="text" placeholder="Idea #3" value="${esc(tr.sideIdeas?.[2] || '')}" data-side-idea="2">
            <div class="field">
              <label for="tr-cust-convos">Possible Customers Talked To (Goal: 10 by Feb 15)</label>
              <input type="number" id="tr-cust-convos" min="0" max="100" value="${tr.sideCustomerConvos || 0}" data-tracker-num="sideCustomerConvos">
            </div>
          </div>
        </details>
        <details class="plan-details">
          <summary>2027 Monthly Net Profit Tracker ($)</summary>
          <div class="monthly-profit-grid">${profitInputsHtml}</div>
        </details>
        ${renderChecklist(secById.sidebiz)}
      </article>

      <!-- Fitness & Starting Lifts -->
      <article id="goal-card-fitness" class="goal-card" style="--g-color: var(--cat-fitness)">
        <div class="goal-card-head">
          <h2>${esc(secById.fitness.title)}</h2>
          <span class="mini-month-badge">8+ mi/wk &middot; 3–5× gym</span>
        </div>
        <p class="goal-summary">${esc(secById.fitness.summary)}</p>
        ${renderCardProgressBar(ss.fitness.done, ss.fitness.total, 'var(--cat-fitness)')}
        ${renderChecklist(secById.fitness)}
        <div class="field">
          <label for="tr-10k">Fall 10K Race Name &amp; Date</label>
          <input type="text" id="tr-10k" placeholder="e.g. Phoenix 10K — Oct 24" value="${esc(tr.fall10kName)}" data-tracker-field="fall10kName">
        </div>
        <details class="plan-details">
          <summary>Quarterly Gym Lifts Log (Baseline Jan 10 + Q1–Q4 Retests)</summary>
          <table class="lifts-table">
            <thead>
              <tr><th>Period</th><th>Squat</th><th>Bench</th><th>Deadlift</th><th>OHP</th></tr>
            </thead>
            <tbody>${liftsRowsHtml}</tbody>
          </table>
        </details>
      </article>

      <!-- Leagues: Flag Football & Chess -->
      <article id="goal-card-leagues" class="goal-card" style="--g-color: var(--cat-leagues)">
        <div class="goal-card-head">
          <h2>${esc(secById.leagues.title)}</h2>
          <span class="mini-month-badge">Night: ${FULL_WEEKDAY_NAMES[state.settings.leagueDayOfWeek]}</span>
        </div>
        <p class="goal-summary">${esc(secById.leagues.summary)}</p>
        ${renderCardProgressBar(ss.leagues.done, ss.leagues.total, 'var(--cat-leagues)')}
        ${LEAGUE_LINKS.map(
          (l) => `
          <a class="league-link-card" href="${l.url}" target="_blank" rel="noopener noreferrer">
            <strong>${esc(l.title)} &nearr;</strong>
            <span>${esc(l.starts)}</span>
          </a>`
        ).join('')}
        <div class="field">
          <label for="quick-league-day">Move League Night on Calendar</label>
          <select id="quick-league-day">
            ${[1, 2, 3, 4, 5, 6, 7]
              .map((d) => `<option value="${d}" ${state.settings.leagueDayOfWeek === d ? 'selected' : ''}>${FULL_WEEKDAY_NAMES[d]}</option>`)
              .join('')}
          </select>
        </div>
        ${renderChecklist(secById.leagues)}
      </article>

      <!-- Relationships & 15 Inner Circle -->
      <article id="goal-card-relationships" class="goal-card" style="--g-color: var(--cat-relationships)">
        <div class="goal-card-head">
          <h2>Relationships &amp; 15 Inner Circle</h2>
          <span class="mini-month-badge">${state.innerCircle.length}/15 listed</span>
        </div>
        <p class="goal-summary">Weekly: call 2 close people + 1 date/family time. Monthly: 1 friend get-together + 2 new people met. Due Jan 10: list 15 people &amp; birthdays.</p>
        <div class="card-progress-block">
          <div class="card-progress-meta">
            <span>Inner Circle Roster (${state.innerCircle.length}/15)</span>
            <strong class="mono">${peoplePct}%</strong>
          </div>
          <div class="progress-track progress-track-md">
            <div class="progress-fill" style="--q-color: var(--cat-relationships); --pct: ${peoplePct}%"></div>
          </div>
        </div>
        <form id="add-person-form" class="form-row">
          <input type="text" id="person-name" placeholder="Name" required aria-label="Person name" style="padding: 0.42rem 0.55rem; border: 1px solid var(--border-strong); border-radius: var(--radius-sm); background: var(--bg-surface);">
          <input type="text" id="person-rel" placeholder="Relation (e.g. Mom)" aria-label="Relation" style="padding: 0.42rem 0.55rem; border: 1px solid var(--border-strong); border-radius: var(--radius-sm); background: var(--bg-surface);">
          <input type="text" id="person-bday" placeholder="Birthday MM-DD" pattern="\\d{2}-\\d{2}" title="Format MM-DD, e.g. 07-14" aria-label="Birthday MM-DD" style="padding: 0.42rem 0.55rem; border: 1px solid var(--border-strong); border-radius: var(--radius-sm); background: var(--bg-surface);">
          <button type="submit" class="btn btn-primary">Add</button>
        </form>
        <div class="people-list">${peopleHtml}</div>
      </article>

      <!-- Become a Better Man (4 Pillars) -->
      <article id="goal-card-character" class="goal-card" style="--g-color: var(--cat-character)">
        <div class="goal-card-head">
          <h2>Become a Better Man</h2>
          <span class="mini-month-badge">Scored 1–5 Sundays</span>
        </div>
        <p class="goal-summary">Score each trait every Sunday. In March, June, September, and December, ask someone close what they’ve noticed.</p>
        <div class="card-progress-block">
          <div class="card-progress-meta">
            <span>${esc(charTrack?.metric || '0/52 reviews')}</span>
            <strong class="mono">${charTrack?.pct || 0}%</strong>
          </div>
          <div class="progress-track progress-track-md">
            <div class="progress-fill" style="--q-color: var(--cat-character); --pct: ${charTrack?.pct || 0}%"></div>
          </div>
        </div>
        <div class="form-stack">
          ${CHARACTER_TRAITS.map(
            (t) => `
            <div class="trait-row">
              <span class="trait-name">${esc(t.name)}</span>
              <p class="trait-cue">${esc(t.cue)}</p>
            </div>`
          ).join('')}
        </div>
      </article>

      <!-- Money, Health & Rest -->
      <article id="goal-card-life" class="goal-card" style="--g-color: var(--cat-life)">
        <div class="goal-card-head">
          <h2>${esc(secById.life.title)}</h2>
          <span class="mini-month-badge">${savingsPct}% saved</span>
        </div>
        <p class="goal-summary">${esc(secById.life.summary)}</p>
        ${renderCardProgressBar(ss.life.done, ss.life.total, 'var(--cat-life)')}
        <div class="form-row">
          <div class="field">
            <label for="tr-sav-goal">3-Month Savings Target ($)</label>
            <input type="number" id="tr-sav-goal" min="0" step="250" value="${tr.savingsGoal || ''}" placeholder="e.g. 15000" data-tracker-num="savingsGoal">
          </div>
          <div class="field">
            <label for="tr-sav-curr">Saved So Far ($)</label>
            <input type="number" id="tr-sav-curr" min="0" step="100" value="${tr.savingsCurrent || ''}" placeholder="0" data-tracker-num="savingsCurrent">
          </div>
        </div>
        <div class="progress-track" aria-label="${savingsPct}% of 3-month savings goal">
          <div class="progress-fill" style="--q-color: var(--cat-fitness); --pct: ${savingsPct}%"></div>
        </div>
        ${renderChecklist(secById.life)}
      </article>
    </div>
  `;
}

// ==========================================================================
// Day Detail & Check-In Modal
// ==========================================================================

function openDayDialog(iso) {
  ui.openDayIso = iso;
  const dialog = document.getElementById('day-dialog');
  renderDayDialogContent(iso);
  const body = document.getElementById('day-dialog-body');
  if (body) body.scrollTop = 0;
  if (!dialog.open) {
    dialog.showModal();
  }
}

function renderDayDialogContent(iso) {
  const pd = Temporal.PlainDate.from(iso);
  const q = getQuarterForDate(iso);
  const events = getEventsForDate(iso, state);
  const rhythm = getRhythmForDate(iso, state.settings);
  const log = getDayLog(state, iso);
  const { upcoming, overdue } = getUpcomingAndOverdueEvents(iso, state, 14);

  document.getElementById('day-dialog-eyebrow').textContent = `${q.name} • ${q.push}`;
  document.getElementById('day-dialog-title').textContent = formatFullDate(iso);
  const prevBtn = document.getElementById('day-prev-btn');
  const nextBtn = document.getElementById('day-next-btn');
  if (prevBtn) prevBtn.disabled = iso <= '2026-12-30';
  if (nextBtn) nextBtn.disabled = iso >= '2027-12-31';

  // Focused Running-Only view for Dec 30–31, 2026
  if (isWarmupDate(iso)) {
    const ran = Boolean(log.completedItems?.['warmup-run']) || (Number(log.miles) || 0) > 0;
    const body = document.getElementById('day-dialog-body');
    body.innerHTML = `
      <div class="due-banner">
        <div class="due-banner-top">
          <div>
            <p class="due-banner-headline">Running Warm-Up Day</p>
            <p class="due-banner-sub">Running is the only task needed for Dec 30–31 before your full 2027 plan begins Jan 1.</p>
          </div>
          <span class="due-count-badge is-clear">${ran ? 'RUN LOGGED ✓' : 'RUN ONLY'}</span>
        </div>
      </div>

      <div class="day-section">
        <div class="section-heading-row">
          <h2>Today’s Only Task</h2>
          <span class="mini-month-badge">${ran ? '1/1' : '0/1'}</span>
        </div>
        <ul class="task-list">
          <li class="task-item ${ran ? 'is-done' : ''}" style="--item-color: var(--cat-fitness)">
            <input type="checkbox" id="dr-warmup-run" data-day-rhythm="warmup-run" ${ran ? 'checked' : ''}>
            <label for="dr-warmup-run" class="task-item-content">
              <span class="task-item-head">
                <span class="task-item-title">Run (Warm-Up)</span>
                <span class="due-cat-tag">Fitness</span>
              </span>
              <span class="task-item-detail">Get your run in and carry momentum straight into January 1, 2027.</span>
            </label>
          </li>
        </ul>
      </div>

      <div class="day-section">
        <h2>Log Your Run</h2>
        <div class="form-row">
          <div class="field">
            <label for="dl-miles">Miles Run</label>
            <input type="number" id="dl-miles" min="0" max="50" step="0.1" value="${log.miles || ''}" placeholder="e.g. 2.5" data-day-num="miles">
          </div>
        </div>
      </div>

      <div class="day-section">
        <h2>Run Notes (Optional)</h2>
        <div class="field">
          <label for="dl-note">Pace, route, or how you felt</label>
          <textarea id="dl-note" rows="3" placeholder="Optional run notes..." data-day-text="note">${esc(log.note || '')}</textarea>
        </div>
      </div>
    `;
    return;
  }

  // Find which week this day belongs to for Weekly Remaining Quotas & Sunday Review link
  const matchingWeek = allWeeks.find((w) => w.days.includes(iso));
  const weekStats = matchingWeek ? computeWeekStats(matchingWeek, state) : null;
  const s = state.settings;
  const milesTarget = pd.year < 2027 || pd.month === 1 ? 7 : s.weeklyMilesTarget;
  const isJobSprint = pd.year === 2027 && pd.month >= 2 && pd.month <= 5;

  // Check how many items are completed today
  const isRhythmItemDone = (item) => {
    if (item.syncField && log[item.syncField]) return true;
    return Boolean(log.completedItems?.[item.id]);
  };
  const deadlinesRemaining = events.filter((ev) => ev.source !== 'birthday' && !state.completedMilestones[ev.id]).length;
  const rhythmDoneCount = rhythm.filter(isRhythmItemDone).length;

  // 1. Today at a Glance summary banner + Weekly Quotas remaining
  const quotaPills = weekStats
    ? [
        {
          label: 'Miles',
          text: `${weekStats.miles}/${milesTarget}+`,
          done: weekStats.miles >= milesTarget,
          color: 'var(--cat-fitness)',
        },
        {
          label: 'Gym',
          text: `${weekStats.gymDays}/${s.weeklyGymFloor}`,
          done: weekStats.gymDays >= s.weeklyGymFloor,
          color: 'var(--cat-fitness)',
        },
        {
          label: s.wakeTime,
          text: `${weekStats.wakeDays}/${s.weeklyWakeTarget}`,
          done: weekStats.wakeDays >= s.weeklyWakeTarget,
          color: 'var(--cat-fitness)',
        },
        {
          label: 'Calls',
          text: `${weekStats.calls}/2`,
          done: weekStats.calls >= 2,
          color: 'var(--cat-relationships)',
        },
        ...(isJobSprint
          ? [
              {
                label: 'Apps/Convos',
                text: `${weekStats.apps}/5 · ${weekStats.convos}/5`,
                done: weekStats.apps >= 5 && weekStats.convos >= 5,
                color: 'var(--cat-job)',
              },
            ]
          : []),
      ]
    : [];

  const summaryBannerHtml = `
    <div class="due-banner ${deadlinesRemaining > 0 ? 'has-due' : ''}">
      <div class="due-banner-top">
        <div>
          <p class="due-banner-headline">
            ${
              events.length > 0
                ? `${events.length} ${events.length === 1 ? 'deadline/event' : 'deadlines & events'} due today`
                : 'No hard deadlines due today'
            }
          </p>
          <p class="due-banner-sub">
            ${rhythmDoneCount}/${rhythm.length} scheduled ${FULL_WEEKDAY_NAMES[pd.dayOfWeek]} tasks checked off${
              upcoming.length > 0 ? ` · ${upcoming.length} coming up in the next 14 days` : ''
            }
          </p>
        </div>
        ${
          deadlinesRemaining > 0
            ? `<span class="due-count-badge">${deadlinesRemaining} DUE TODAY</span>`
            : `<span class="due-count-badge is-clear">${events.length > 0 ? 'ALL CLEAR ✓' : 'RHYTHM DAY'}</span>`
        }
      </div>
      ${
        quotaPills.length > 0
          ? `<div class="weekly-quota-strip" aria-label="This week's progress toward targets">
              <span class="quota-strip-label">This week:</span>
              ${quotaPills
                .map(
                  (p) =>
                    `<span class="quota-pill ${p.done ? 'is-met' : ''}" style="--q-dot: ${p.color}">${esc(p.label)}: <strong>${esc(p.text)}</strong>${p.done ? ' ✓' : ''}</span>`
                )
                .join('')}
            </div>`
          : ''
      }
    </div>
  `;

  // 2. Due Today (Exact Deadlines, Milestones & Birthdays)
  const dueTodayHtml =
    events.length > 0
      ? `<div class="day-section">
          <div class="section-heading-row">
            <h2>Due Today (${events.length})</h2>
            <span class="mini-month-badge">${events.filter((e) => state.completedMilestones[e.id]).length}/${events.length} done</span>
          </div>
          <ul class="due-list">
            ${events
              .map((ev) => {
                const done = Boolean(state.completedMilestones[ev.id]);
                const catLabel = CATEGORIES[ev.category]?.short || 'Goal';
                const badgeText =
                  ev.source === 'birthday'
                    ? 'BIRTHDAY'
                    : ev.critical
                      ? 'KEY DEADLINE'
                      : ev.source === 'custom'
                        ? 'CUSTOM'
                        : 'MILESTONE';
                const showVoloLinks = ev.id === 'jan15-football-reg' || ev.id === 'jan21-volo-closes';
                return `
                  <li class="due-card ${done ? 'is-done' : ''} ${ev.critical ? 'is-critical' : ''}" style="--item-color: ${catColor(ev.category)}">
                    ${
                      ev.source !== 'birthday'
                        ? `<input type="checkbox" class="due-checkbox" data-day-toggle-milestone="${esc(ev.id)}" ${done ? 'checked' : ''} aria-label="Complete ${esc(ev.title)}">`
                        : `<span class="due-icon" aria-hidden="true">🎂</span>`
                    }
                    <div class="due-card-body">
                      <div class="due-card-meta">
                        <span class="due-type-badge">${badgeText}</span>
                        <span class="due-cat-tag">${esc(catLabel)}</span>
                        ${
                          ev.source === 'custom'
                            ? `<button type="button" class="text-btn" style="margin-inline-start: auto; color: var(--cat-relationships); font-size: 0.75rem;" data-delete-custom="${esc(ev.id)}" aria-label="Delete custom event">Delete</button>`
                            : ''
                        }
                      </div>
                      <p class="due-card-title">${esc(ev.title)}</p>
                      ${ev.detail ? `<p class="due-card-detail">${esc(ev.detail)}</p>` : ''}
                      ${
                        showVoloLinks
                          ? `<div class="due-inline-links">
                              ${LEAGUE_LINKS.map(
                                (l) => `<a href="${l.url}" target="_blank" rel="noopener noreferrer">${esc(l.title)} &nearr;</a>`
                              ).join('')}
                            </div>`
                          : ''
                      }
                    </div>
                  </li>`;
              })
              .join('')}
          </ul>
        </div>`
      : '';

  // 3. Today's Scheduled Tasks (Actionable Rhythm Checklist with exact instructions)
  const rhythmChecklistHtml = rhythm
    .map((item) => {
      const checked = isRhythmItemDone(item);
      const catLabel = CATEGORIES[item.category]?.short || 'Goal';
      return `
        <li class="task-item ${checked ? 'is-done' : ''}" style="--item-color: ${catColor(item.category)}">
          <input type="checkbox" id="dr-${item.id}" data-day-rhythm="${item.id}" data-sync-field="${item.syncField || ''}" ${checked ? 'checked' : ''}>
          <label for="dr-${item.id}" class="task-item-content">
            <span class="task-item-head">
              <span class="task-item-title">${esc(item.label)}</span>
              <span class="due-cat-tag">${esc(catLabel)}</span>
            </span>
            ${item.detail ? `<span class="task-item-detail">${esc(item.detail)}</span>` : ''}
          </label>
        </li>`;
    })
    .join('');

  // 4. Upcoming (Next 14 Days) & Open from Earlier
  const upcomingSectionHtml =
    upcoming.length > 0 || overdue.length > 0
      ? `<div class="day-section">
          ${
            overdue.length > 0
              ? `<div class="section-heading-row">
                  <h2 style="color: var(--cat-relationships);">Still Open from Earlier (${overdue.length})</h2>
                </div>
                <ul class="upcoming-list" style="margin-block-end: ${upcoming.length > 0 ? '0.85rem' : '0'};">
                  ${overdue
                    .slice(0, 4)
                    .map(
                      (ev) => `
                    <li class="upcoming-row is-overdue" style="--item-color: ${catColor(ev.category)}">
                      <input type="checkbox" data-day-toggle-milestone="${esc(ev.id)}" aria-label="Mark ${esc(ev.title)} done">
                      <button type="button" class="upcoming-link" data-jump-day="${ev.date}">
                        <span class="upcoming-title">${ev.critical ? '★ ' : ''}${esc(ev.title)}</span>
                      </button>
                      <span class="countdown-badge is-overdue">${ev.diffDays}d ago · ${formatShortDate(ev.date)}</span>
                    </li>`
                    )
                    .join('')}
                  ${
                    overdue.length > 4
                      ? `<li class="milestone-meta" style="padding-inline-start: 0.25rem;">+${overdue.length - 4} more open items from the past 21 days (see Year view timeline)</li>`
                      : ''
                  }
                </ul>`
              : ''
          }
          ${
            upcoming.length > 0
              ? `<div class="section-heading-row">
                  <h2>Coming Up Next (14 Days)</h2>
                  <span class="mini-month-badge">${upcoming.length} upcoming</span>
                </div>
                <ul class="upcoming-list">
                  ${upcoming
                    .slice(0, 6)
                    .map(
                      (ev) => `
                    <li class="upcoming-row ${ev.isDone ? 'is-done' : ''}" style="--item-color: ${catColor(ev.category)}">
                      ${
                        ev.source !== 'birthday'
                          ? `<input type="checkbox" data-day-toggle-milestone="${esc(ev.id)}" ${ev.isDone ? 'checked' : ''} aria-label="Mark ${esc(ev.title)} done">`
                          : `<span aria-hidden="true">🎂</span>`
                      }
                      <button type="button" class="upcoming-link" data-jump-day="${ev.date}">
                        <span class="upcoming-title">${ev.critical ? '★ ' : ''}${esc(ev.title)}</span>
                      </button>
                      <span class="countdown-badge ${ev.diffDays <= 3 ? 'is-soon' : ''}">
                        ${ev.diffDays === 1 ? 'Tomorrow' : `In ${ev.diffDays}d`} · ${formatShortDate(ev.date)}
                      </span>
                    </li>`
                    )
                    .join('')}
                  ${
                    upcoming.length > 6
                      ? `<li class="milestone-meta" style="padding-inline-start: 0.25rem;">+${upcoming.length - 6} more upcoming in the next 14 days</li>`
                      : ''
                  }
                </ul>`
              : ''
          }
        </div>`
      : '';

  // 5. Extra Habits (only show those not already checked directly via today's scheduled rhythm, or keep compact secondary check-ins)
  const scheduledSyncFields = new Set(rhythm.map((r) => r.syncField).filter(Boolean));
  const extraHabits = [
    { field: 'bed1030', label: `In bed by ${s.bedTime} (phone away)`, color: 'var(--cat-fitness)' },
    { field: 'gym', label: 'Bonus Gym Session', color: 'var(--cat-fitness)' },
    { field: 'dateOrFamily', label: 'Date / Family Time', color: 'var(--cat-relationships)' },
    { field: 'kindAct', label: 'Deliberate Kind Act', color: 'var(--cat-character)' },
    { field: 'chess', label: 'Rated Chess Game', color: 'var(--cat-leagues)' },
    { field: 'league', label: 'League Night', color: 'var(--cat-leagues)' },
    { field: 'rest', label: 'Rest Evening', color: 'var(--cat-life)' },
  ].filter((h) => !scheduledSyncFields.has(h.field));

  const body = document.getElementById('day-dialog-body');
  body.innerHTML = `
    ${summaryBannerHtml}
    ${dueTodayHtml}

    <div class="day-section">
      <div class="section-heading-row">
        <h2>Today’s Scheduled Tasks (${FULL_WEEKDAY_NAMES[pd.dayOfWeek]})</h2>
        <span class="mini-month-badge">${rhythmDoneCount}/${rhythm.length}</span>
      </div>
      <ul class="task-list">${rhythmChecklistHtml}</ul>
    </div>

    ${upcomingSectionHtml}

    <div class="day-section">
      <h2>Log Today’s Numbers</h2>
      <div class="form-row">
        <div class="field">
          <label for="dl-miles">Miles Run</label>
          <input type="number" id="dl-miles" min="0" max="50" step="0.1" value="${log.miles || ''}" placeholder="0" data-day-num="miles">
        </div>
        <div class="field">
          <label for="dl-apps">Tailored Job Apps</label>
          <input type="number" id="dl-apps" min="0" max="50" value="${log.apps || ''}" placeholder="0" data-day-num="apps">
        </div>
        <div class="field">
          <label for="dl-convos">Field Conversations</label>
          <input type="number" id="dl-convos" min="0" max="50" value="${log.convos || ''}" placeholder="0" data-day-num="convos">
        </div>
        <div class="field">
          <label for="dl-calls">Close People Called</label>
          <input type="number" id="dl-calls" min="0" max="20" value="${log.calls || ''}" placeholder="0" data-day-num="calls">
        </div>
        <div class="field">
          <label for="dl-profit">Side Profit ($)</label>
          <input type="number" id="dl-profit" step="10" value="${log.sideProfit || ''}" placeholder="0" data-day-num="sideProfit">
        </div>
      </div>

      <details class="plan-details" style="margin-block-start: 0.4rem;">
        <summary>Additional Habits Logged Today (Bedtime &amp; Off-Schedule Wins)</summary>
        <div class="habit-pill-grid">
          ${extraHabits
            .map(
              (h) => `
            <label class="habit-toggle-card" style="--h-color: ${h.color}">
              <input type="checkbox" data-day-bool="${h.field}" ${log[h.field] ? 'checked' : ''}>
              <span>${esc(h.label)}</span>
            </label>`
            )
            .join('')}
        </div>
      </details>
    </div>

    <div class="day-section">
      <h2>Notes &amp; Reflections</h2>
      <div class="field">
        <label for="dl-note">Daily log (wins, decisions made, lifts, who you talked to)</label>
        <textarea id="dl-note" rows="3" placeholder="Capture anything worth remembering from today..." data-day-text="note">${esc(log.note || '')}</textarea>
      </div>
      <div style="display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0.5rem; margin-block-start: 0.35rem;">
        <button type="button" class="btn btn-subtle" id="btn-day-add-custom" data-add-for-date="${iso}">+ Add Deadline/Event on This Day</button>
        ${
          matchingWeek
            ? `<button type="button" class="btn btn-primary" data-jump-week-review="${matchingWeek.index}">Open ${matchingWeek.shortLabel} Sunday Review &rarr;</button>`
            : ''
        }
      </div>
    </div>
  `;
}

// ==========================================================================
// Settings, Customization & Export Modal
// ==========================================================================

function openSettingsDialog() {
  const dialog = document.getElementById('settings-dialog');
  renderSettingsContent();
  dialog.showModal();
}

function renderSettingsContent() {
  const body = document.getElementById('settings-dialog-body');
  const s = state.settings;
  const storedScheme = getStoredColorScheme();
  const currentSystem = getSystemColorSchemeLabel();

  body.innerHTML = `
    <div class="field">
      <label>Appearance (Color Scheme)</label>
      <div class="segmented-control" role="group" aria-label="Color scheme preference">
        <button type="button" class="segmented-btn ${storedScheme === null ? 'is-active' : ''}" data-set-scheme="system" aria-pressed="${storedScheme === null}">
          System (${currentSystem})
        </button>
        <button type="button" class="segmented-btn ${storedScheme === 'light' ? 'is-active' : ''}" data-set-scheme="light" aria-pressed="${storedScheme === 'light'}">
          Light
        </button>
        <button type="button" class="segmented-btn ${storedScheme === 'dark' ? 'is-active' : ''}" data-set-scheme="dark" aria-pressed="${storedScheme === 'dark'}">
          Dark
        </button>
      </div>
    </div>

    <div class="form-row">
      <div class="field">
        <label for="set-league-day">Flag Football League Night</label>
        <select id="set-league-day" data-setting-num="leagueDayOfWeek">
          ${[1, 2, 3, 4, 5, 6, 7]
            .map((d) => `<option value="${d}" ${s.leagueDayOfWeek === d ? 'selected' : ''}>${FULL_WEEKDAY_NAMES[d]}</option>`)
            .join('')}
        </select>
      </div>
      <div class="field">
        <label for="set-rest-day">Rest Evening (Nothing to Achieve)</label>
        <select id="set-rest-day" data-setting-num="restDayOfWeek">
          ${[1, 2, 3, 4, 5, 6, 7]
            .map((d) => `<option value="${d}" ${s.restDayOfWeek === d ? 'selected' : ''}>${FULL_WEEKDAY_NAMES[d]}</option>`)
            .join('')}
        </select>
      </div>
    </div>

    <div class="form-row">
      <div class="field">
        <label for="set-league-name">League Name</label>
        <input type="text" id="set-league-name" value="${esc(s.leagueName)}" data-setting-str="leagueName">
      </div>
      <div class="field">
        <label for="set-week-start">Calendar Week Starts On</label>
        <select id="set-week-start" data-setting-num="weekStartsOn">
          <option value="1" ${s.weekStartsOn === 1 ? 'selected' : ''}>Monday (Matches Mon–Sun Rhythm)</option>
          <option value="7" ${s.weekStartsOn === 7 ? 'selected' : ''}>Sunday</option>
        </select>
      </div>
    </div>

    <div class="form-row">
      <div class="field">
        <label for="set-miles">Weekly Miles Target</label>
        <input type="number" id="set-miles" min="1" max="100" step="0.5" value="${s.weeklyMilesTarget}" data-setting-num="weeklyMilesTarget">
      </div>
      <div class="field">
        <label for="set-gym">Weekly Gym Floor</label>
        <input type="number" id="set-gym" min="1" max="7" value="${s.weeklyGymFloor}" data-setting-num="weeklyGymFloor">
      </div>
      <div class="field">
        <label for="set-wake">6:30 Wake Days / Wk</label>
        <input type="number" id="set-wake" min="1" max="7" value="${s.weeklyWakeTarget}" data-setting-num="weeklyWakeTarget">
      </div>
    </div>

    <div class="day-section" style="padding-block-start: 0.75rem; border-block-start: 1px solid var(--border);">
      <h2>Export to Apple / Google Calendar (.ics)</h2>
      <p class="goal-summary">Import all 2027 deadlines, birthdays, and optionally your recurring weekly rhythm directly into Apple Calendar, Google Calendar, or Outlook.</p>
      <div style="display: flex; flex-wrap: wrap; gap: 0.5rem;">
        <button type="button" class="btn btn-primary" id="btn-export-ics-full">Download Full 2027 .ics (Deadlines + Weekly Rhythm)</button>
        <button type="button" class="btn btn-subtle" id="btn-export-ics-deadlines">Deadlines &amp; Birthdays Only .ics</button>
      </div>
    </div>

    <div class="day-section">
      <h2>Backup &amp; Restore Progress</h2>
      <div style="display: flex; flex-wrap: wrap; gap: 0.5rem;">
        <button type="button" class="btn btn-subtle" id="btn-export-json">Export JSON Backup</button>
        <label class="btn btn-subtle" style="cursor: pointer;">
          Import JSON Backup
          <input type="file" id="input-import-json" accept="application/json" hidden>
        </label>
        <button type="button" class="btn btn-danger" id="btn-reset-data">Reset All Data</button>
      </div>
    </div>
  `;
}

// ==========================================================================
// Main Render Loop
// ==========================================================================

async function loadFinancials(force = false) {
  if (!force && (financialsState.status === 'loading' || financialsState.status === 'ok')) {
    return;
  }
  financialsState.status = 'loading';
  if (ui.view === 'financials') render();
  const result = await fetchLiveFinancials();
  Object.assign(financialsState, {
    status: result.status,
    source: result.source || null,
    sourceLabel: result.sourceLabel || '',
    sheetUrl: result.sheetUrl || '',
    fetchedAt: result.fetchedAt || null,
    message: result.message || '',
    parsed: result.parsed || null,
  });
  if (ui.view === 'financials' || ui.view === 'home') {
    render();
  }
}

function render() {
  // Update nav tabs active state
  for (const tab of document.querySelectorAll('.nav-tab')) {
    const isActive = tab.dataset.view === ui.view;
    tab.classList.toggle('is-active', isActive);
    tab.setAttribute('aria-pressed', String(isActive));
  }

  renderTelemetry();
  renderControlStrip();

  const root = document.getElementById('view-root');
  if (ui.view === 'home') {
    root.innerHTML = renderHomeView();
  } else if (ui.view === 'month') {
    root.innerHTML = renderMonthView();
  } else if (ui.view === 'year') {
    root.innerHTML = renderYearView();
  } else if (ui.view === 'week') {
    root.innerHTML = renderWeekView();
  } else if (ui.view === 'goals') {
    root.innerHTML = renderGoalsView();
  } else if (ui.view === 'financials') {
    root.innerHTML = renderFinancialsView(financialsState);
  }
}

// ==========================================================================
// Event Delegation & Wiring
// ==========================================================================

function ensureDayLog(iso) {
  if (!state.days[iso]) {
    state.days[iso] = getDayLog(state, iso);
  }
  return state.days[iso];
}

function ensureReview(sundayIso) {
  if (!state.reviews[sundayIso]) {
    state.reviews[sundayIso] = getReview(state, sundayIso);
  }
  return state.reviews[sundayIso];
}

function ensureMonthlyLog(ym) {
  if (!state.monthlyLogs[ym]) {
    state.monthlyLogs[ym] = getMonthlyLog(state, ym);
  }
  return state.monthlyLogs[ym];
}

// Keep linked playbook tasks & calendar milestones in sync when toggled from any view
function syncMilestoneAndPlaybook(milestoneId, playbookId, checked) {
  if (milestoneId) {
    state.completedMilestones[milestoneId] = checked;
    for (const sec of PLAYBOOK_SECTIONS) {
      for (const task of sec.tasks) {
        if (task.milestoneId === milestoneId) {
          state.completedPlaybook[task.id] = checked;
        }
      }
    }
  }
  if (playbookId) {
    state.completedPlaybook[playbookId] = checked;
    for (const sec of PLAYBOOK_SECTIONS) {
      const task = sec.tasks.find((x) => x.id === playbookId);
      if (task && task.milestoneId) {
        state.completedMilestones[task.milestoneId] = checked;
      }
    }
  }
}

function stepMonth(delta) {
  const current = Temporal.PlainYearMonth.from({ year: ui.year, month: ui.month, calendar: 'iso8601' });
  const next = current.add({ months: delta });
  // Keep strictly within Jan 2027 .. Dec 2027
  const minYm = Temporal.PlainYearMonth.from({ year: 2027, month: 1, calendar: 'iso8601' });
  const maxYm = Temporal.PlainYearMonth.from({ year: 2027, month: 12, calendar: 'iso8601' });
  if (Temporal.PlainYearMonth.compare(next, minYm) < 0 || Temporal.PlainYearMonth.compare(next, maxYm) > 0) {
    return;
  }
  ui.year = next.year;
  ui.month = next.month;
  render();
}

function jumpToToday() {
  const today = getTodayPlainDate();
  const todayStr = today.toString();
  if (isActivePlanDate(todayStr)) {
    ui.year = 2027;
    ui.month = today.year === 2027 ? today.month : 1;
    const wk = allWeeks.find((w) => w.days.includes(todayStr));
    if (wk) ui.weekIndex = wk.index;
    render();
    openDayDialog(todayStr);
  } else {
    ui.year = 2027;
    ui.month = 1;
    ui.weekIndex = 0;
    render();
    openDayDialog('2027-01-01');
    showToast('Jumped to January 1, 2027 kickoff');
  }
}

function openAddEventDialog(prefillDate) {
  const dialog = document.getElementById('event-dialog');
  const select = document.getElementById('ev-category');
  select.innerHTML = Object.values(CATEGORIES)
    .map((c) => `<option value="${c.id}">${esc(c.label)}</option>`)
    .join('');

  const dateInput = document.getElementById('ev-date');
  if (prefillDate && isActivePlanDate(prefillDate)) {
    dateInput.value = prefillDate;
  } else {
    const today = getTodayPlainDate().toString();
    dateInput.value = isActivePlanDate(today) ? today : '2027-01-15';
  }
  document.getElementById('ev-title').value = '';
  document.getElementById('ev-detail').value = '';
  document.getElementById('ev-critical').checked = false;
  dialog.showModal();
}

function wireEvents() {
  // Primary navigation tabs
  document.querySelector('.primary-nav').addEventListener('click', (e) => {
    const tab = e.target.closest('.nav-tab');
    if (!tab) return;
    ui.view = tab.dataset.view;
    render();
    if (ui.view === 'financials') {
      loadFinancials(financialsState.status !== 'ok');
    }
  });

  // Header & Footer buttons
  document.getElementById('btn-jump-today').addEventListener('click', jumpToToday);
  document.getElementById('btn-add-event').addEventListener('click', () => openAddEventDialog());
  document.getElementById('btn-quick-theme')?.addEventListener('click', toggleQuickColorScheme);
  document.getElementById('btn-open-settings').addEventListener('click', openSettingsDialog);
  document.getElementById('btn-footer-settings').addEventListener('click', openSettingsDialog);
  document.getElementById('btn-footer-ics').addEventListener('click', () => {
    const ics = buildIcsFile(state, true);
    triggerDownload('2027_Plan_Calendar.ics', ics, 'text/calendar;charset=utf-8');
    showToast('Downloaded 2027_Plan_Calendar.ics');
  });

  // Control strip delegation (month switcher, jump chips, category filters)
  document.getElementById('control-strip').addEventListener('click', (e) => {
    if (e.target.closest('#btn-prev-month')) {
      stepMonth(-1);
      return;
    }
    if (e.target.closest('#btn-next-month')) {
      stepMonth(1);
      return;
    }
    const jumpBtn = e.target.closest('[data-jump-month]');
    if (jumpBtn) {
      ui.year = Number(jumpBtn.dataset.jumpYear);
      ui.month = Number(jumpBtn.dataset.jumpMonth);
      render();
      return;
    }
    const filterBtn = e.target.closest('[data-filter-cat]');
    if (filterBtn) {
      ui.activeCategory = filterBtn.dataset.filterCat;
      render();
    }
  });

  // Main view delegation (click)
  const viewRoot = document.getElementById('view-root');
  viewRoot.addEventListener('click', (e) => {
    // Quick manual Net Worth update on Home (used when live Google Sheet isn't connected yet)
    if (e.target.closest('#btn-edit-home-nw')) {
      const current = state.trackers.manualNetWorth ?? state.trackers.netWorthBaseline ?? 245000;
      const entered = window.prompt(
        'Enter your current Net Worth ($) to calculate increase from your $245,000 baseline (automatically overridden once your Google Sheet is connected live):',
        String(current)
      );
      if (entered !== null) {
        const cleaned = Number(String(entered).replace(/[$,\s]/g, ''));
        if (Number.isFinite(cleaned) && cleaned >= 0) {
          state.trackers.manualNetWorth = cleaned;
          commit();
          showToast(`Updated Net Worth to ${formatCurrency(cleaned)}`);
        } else {
          showToast('Please enter a valid dollar amount');
        }
      }
      return;
    }

    // Quick view switchers from Home summary page
    const goViewBtn = e.target.closest('[data-go-view]');
    if (goViewBtn) {
      ui.view = goViewBtn.dataset.goView;
      render();
      if (ui.view === 'financials') {
        loadFinancials(financialsState.status !== 'ok');
      }
      return;
    }

    // Refresh Live Financials
    if (e.target.closest('#btn-refresh-financials')) {
      loadFinancials(true);
      showToast('Refreshing live Google Sheet...');
      return;
    }

    // Copy Google Apps Script snippet
    if (e.target.closest('#btn-copy-apps-script')) {
      navigator.clipboard
        ?.writeText(APPS_SCRIPT_SNIPPET)
        .then(() => showToast('Apps Script copied to clipboard!'))
        .catch(() => showToast('Select & copy the Apps Script code block above'));
      return;
    }

    // Scroll smoothly to goal card when clicking a progress bar row
    const scrollCardBtn = e.target.closest('[data-scroll-card]');
    if (scrollCardBtn) {
      const targetEl = document.getElementById(scrollCardBtn.dataset.scrollCard);
      if (targetEl) {
        targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      return;
    }

    // Open Day Detail Dialog
    const openDayBtn = e.target.closest('[data-open-day]');
    if (openDayBtn) {
      openDayDialog(openDayBtn.dataset.openDay);
      return;
    }

    // Zoom into month from Year View
    const openMonthBtn = e.target.closest('[data-open-month]');
    if (openMonthBtn) {
      ui.year = Number(openMonthBtn.dataset.openMonthYear);
      ui.month = Number(openMonthBtn.dataset.openMonth);
      ui.view = 'month';
      render();
      return;
    }

    // Week navigation
    if (e.target.closest('#btn-prev-week')) {
      if (ui.weekIndex > 0) {
        ui.weekIndex--;
        render();
      }
      return;
    }
    if (e.target.closest('#btn-next-week')) {
      if (ui.weekIndex < allWeeks.length - 1) {
        ui.weekIndex++;
        render();
      }
      return;
    }

    // Quick daily toggle in Week view
    const qt = e.target.closest('[data-quick-toggle]');
    if (qt) {
      const iso = qt.dataset.quickToggle;
      const field = qt.dataset.field;
      const d = ensureDayLog(iso);
      d[field] = !d[field];
      commit();
      return;
    }

    // Sunday review 1-5 score button
    const scoreBtn = e.target.closest('[data-review-score]');
    if (scoreBtn) {
      const sundayIso = scoreBtn.dataset.reviewScore;
      const trait = scoreBtn.dataset.trait;
      const score = Number(scoreBtn.dataset.score);
      const rev = ensureReview(sundayIso);
      rev.scores[trait] = rev.scores[trait] === score ? 0 : score;
      commit();
      return;
    }

    // Remove inner circle person
    const rmPerson = e.target.closest('[data-remove-person]');
    if (rmPerson) {
      const id = rmPerson.dataset.removePerson;
      state.innerCircle = state.innerCircle.filter((p) => p.id !== id);
      commit();
      showToast('Removed from Inner Circle');
    }
  });

  // Main view delegation (change / input)
  viewRoot.addEventListener('change', (e) => {
    const t = e.target;

    if (t.id === 'week-selector') {
      ui.weekIndex = Number(t.value);
      render();
      return;
    }

    if (t.id === 'quick-league-day') {
      state.settings.leagueDayOfWeek = Number(t.value);
      commit();
      showToast(`League night moved to ${FULL_WEEKDAY_NAMES[state.settings.leagueDayOfWeek]}`);
      return;
    }

    if (t.dataset.toggleMilestone) {
      syncMilestoneAndPlaybook(t.dataset.toggleMilestone, null, t.checked);
      commit();
      return;
    }

    if (t.dataset.togglePlaybook) {
      syncMilestoneAndPlaybook(t.dataset.milestoneId || null, t.dataset.togglePlaybook, t.checked);
      commit();
      return;
    }

    if (t.dataset.monthGettogether) {
      const ml = ensureMonthlyLog(t.dataset.monthGettogether);
      ml.getTogether = t.checked;
      commit({ renderView: false });
      return;
    }

    if (t.dataset.monthNewpeople) {
      const ml = ensureMonthlyLog(t.dataset.monthNewpeople);
      ml.newPeople = Number(t.value) || 0;
      commit({ renderView: false });
      return;
    }

    if (t.dataset.monthProfit) {
      const ml = ensureMonthlyLog(t.dataset.monthProfit);
      ml.sideProfit = Number(t.value) || 0;
      commit();
      return;
    }

    if (t.dataset.reviewDone) {
      const rev = ensureReview(t.dataset.reviewDone);
      rev.completed = t.checked;
      commit({ renderView: false });
      showToast(t.checked ? 'Sunday Review marked complete!' : 'Sunday Review reopened');
      return;
    }

    if (t.dataset.trackerField) {
      state.trackers[t.dataset.trackerField] = t.value;
      commit({ renderView: false });
      return;
    }

    if (t.dataset.trackerNum) {
      state.trackers[t.dataset.trackerNum] = Number(t.value) || 0;
      commit();
      return;
    }

    if (t.dataset.sideIdea !== undefined) {
      state.trackers.sideIdeas[Number(t.dataset.sideIdea)] = t.value;
      commit({ renderView: false });
      return;
    }

    if (t.dataset.liftPeriod && t.dataset.liftName) {
      state.trackers.lifts[t.dataset.liftPeriod][t.dataset.liftName] = t.value;
      commit({ renderView: false });
      return;
    }
  });

  // Live text saving in Sunday Review without losing focus
  viewRoot.addEventListener('input', (e) => {
    const t = e.target;
    if (t.dataset.reviewField && t.dataset.sunday) {
      const rev = ensureReview(t.dataset.sunday);
      rev[t.dataset.reviewField] = t.value;
      saveState(state);
      return;
    }
    if (t.dataset.reviewTop !== undefined && t.dataset.sunday) {
      const rev = ensureReview(t.dataset.sunday);
      if (!Array.isArray(rev.topThree)) rev.topThree = ['', '', ''];
      rev.topThree[Number(t.dataset.reviewTop)] = t.value;
      saveState(state);
    }
  });

  // Form submits inside views (Inner Circle, Financials Apps Script URL & Passcode)
  viewRoot.addEventListener('submit', (e) => {
    if (e.target.id === 'fin-apps-script-form') {
      e.preventDefault();
      const input = document.getElementById('fin-apps-script-input');
      saveAppsScriptUrl(input ? input.value : '');
      loadFinancials(true);
      showToast('Connecting to Google Apps Script feed...');
      return;
    }

    if (e.target.id === 'fin-passcode-form') {
      e.preventDefault();
      const input = document.getElementById('fin-passcode-input');
      savePasscode(input ? input.value : '');
      loadFinancials(true);
      return;
    }

    if (e.target.id !== 'add-person-form') return;
    e.preventDefault();
    const name = document.getElementById('person-name').value.trim();
    const relation = document.getElementById('person-rel').value.trim();
    const birthday = document.getElementById('person-bday').value.trim();
    if (!name) return;
    state.innerCircle.push({
      id: `p-${Date.now()}`,
      name,
      relation,
      birthday,
    });
    commit();
    showToast(`Added ${name}${birthday ? ' (+ birthday on calendar)' : ''}`);
  });

  // Day Dialog controls
  const dayDialog = document.getElementById('day-dialog');
  document.getElementById('day-prev-btn').addEventListener('click', () => {
    if (!ui.openDayIso) return;
    const prev = Temporal.PlainDate.from(ui.openDayIso).subtract({ days: 1 });
    if (Temporal.PlainDate.compare(prev, Temporal.PlainDate.from('2026-12-30')) < 0) return;
    openDayDialog(prev.toString());
  });
  document.getElementById('day-next-btn').addEventListener('click', () => {
    if (!ui.openDayIso) return;
    const next = Temporal.PlainDate.from(ui.openDayIso).add({ days: 1 });
    if (Temporal.PlainDate.compare(next, Temporal.PlainDate.from('2027-12-31')) > 0) return;
    openDayDialog(next.toString());
  });

  dayDialog.addEventListener('change', (e) => {
    if (!ui.openDayIso) return;
    const t = e.target;
    const log = ensureDayLog(ui.openDayIso);

    if (t.dataset.dayToggleMilestone) {
      syncMilestoneAndPlaybook(t.dataset.dayToggleMilestone, null, t.checked);
      commit();
      renderDayDialogContent(ui.openDayIso);
      return;
    }

    if (t.dataset.dayRhythm) {
      if (!log.completedItems) log.completedItems = {};
      log.completedItems[t.dataset.dayRhythm] = t.checked;
      if (t.dataset.dayRhythm === 'warmup-run' && !t.checked) {
        log.miles = 0;
      }
      if (t.dataset.syncField) {
        log[t.dataset.syncField] = t.checked;
      }
      commit();
      renderDayDialogContent(ui.openDayIso);
      return;
    }

    if (t.dataset.dayBool) {
      log[t.dataset.dayBool] = t.checked;
      commit();
      renderDayDialogContent(ui.openDayIso);
      return;
    }

    if (t.dataset.dayNum) {
      log[t.dataset.dayNum] = Number(t.value) || 0;
      commit();
      renderDayDialogContent(ui.openDayIso);
      return;
    }
  });

  dayDialog.addEventListener('input', (e) => {
    if (!ui.openDayIso) return;
    const t = e.target;
    if (t.dataset.dayText === 'note') {
      const log = ensureDayLog(ui.openDayIso);
      log.note = t.value;
      saveState(state);
    }
  });

  dayDialog.addEventListener('click', (e) => {
    const jumpDayBtn = e.target.closest('[data-jump-day]');
    if (jumpDayBtn) {
      openDayDialog(jumpDayBtn.dataset.jumpDay);
      return;
    }

    const addBtn = e.target.closest('[data-add-for-date]');
    if (addBtn) {
      const targetDate = addBtn.dataset.addForDate;
      dayDialog.close();
      openAddEventDialog(targetDate);
      return;
    }

    const jumpRev = e.target.closest('[data-jump-week-review]');
    if (jumpRev) {
      ui.weekIndex = Number(jumpRev.dataset.jumpWeekReview);
      ui.view = 'week';
      dayDialog.close();
      render();
      return;
    }

    const delCustom = e.target.closest('[data-delete-custom]');
    if (delCustom) {
      const id = delCustom.dataset.deleteCustom;
      state.customEvents = state.customEvents.filter((c) => c.id !== id);
      commit();
      renderDayDialogContent(ui.openDayIso);
      showToast('Deleted custom event');
    }
  });

  // Custom Event Dialog
  const eventDialog = document.getElementById('event-dialog');
  document.getElementById('ev-cancel-btn').addEventListener('click', () => eventDialog.close());
  document.getElementById('custom-event-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const date = document.getElementById('ev-date').value;
    const title = document.getElementById('ev-title').value.trim();
    const category = document.getElementById('ev-category').value;
    const detail = document.getElementById('ev-detail').value.trim();
    const critical = document.getElementById('ev-critical').checked;
    if (!date || !title) return;

    state.customEvents.push({
      id: `custom-${Date.now()}`,
      date,
      title,
      category,
      detail,
      critical,
      phase: 'Custom',
    });

    const pd = Temporal.PlainDate.from(date);
    ui.year = pd.year;
    ui.month = pd.month;
    eventDialog.close();
    commit();
    showToast(`Added "${title}" on ${formatShortDate(date)}`);
  });

  // Settings Dialog
  const settingsDialog = document.getElementById('settings-dialog');
  settingsDialog.addEventListener('click', (e) => {
    const schemeBtn = e.target.closest('[data-set-scheme]');
    if (schemeBtn) {
      const val = schemeBtn.dataset.setScheme;
      applyColorScheme(val === 'system' ? null : val);
      renderSettingsContent();
      showToast(`Theme set to ${val}`);
      return;
    }

    if (e.target.closest('#btn-export-ics-full')) {
      const ics = buildIcsFile(state, true);
      triggerDownload('2027_Plan_Full_Calendar.ics', ics, 'text/calendar;charset=utf-8');
      showToast('Downloaded full 2027 .ics calendar');
      return;
    }

    if (e.target.closest('#btn-export-ics-deadlines')) {
      const ics = buildIcsFile(state, false);
      triggerDownload('2027_Plan_Deadlines.ics', ics, 'text/calendar;charset=utf-8');
      showToast('Downloaded deadlines & birthdays .ics');
      return;
    }

    if (e.target.closest('#btn-export-json')) {
      triggerDownload(
        `2027_plan_backup_${getTodayPlainDate().toString()}.json`,
        JSON.stringify(state, null, 2),
        'application/json'
      );
      showToast('Exported JSON backup');
      return;
    }

    if (e.target.closest('#btn-reset-data')) {
      if (window.confirm('Reset all logged habits, Sunday reviews, custom dates, and checklists?')) {
        state = createInitialState();
        commit();
        renderSettingsContent();
        showToast('All 2027 Plan data reset');
      }
    }
  });

  settingsDialog.addEventListener('change', (e) => {
    const t = e.target;
    if (t.dataset.settingNum) {
      state.settings[t.dataset.settingNum] = Number(t.value);
      commit();
      return;
    }
    if (t.dataset.settingStr) {
      state.settings[t.dataset.settingStr] = t.value;
      commit();
      return;
    }
    if (t.id === 'input-import-json' && t.files && t.files[0]) {
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const imported = JSON.parse(String(reader.result));
          state = { ...createInitialState(), ...imported };
          commit();
          renderSettingsContent();
          showToast('Backup restored successfully!');
        } catch {
          showToast('Invalid JSON backup file');
        }
      };
      reader.readAsText(t.files[0]);
    }
  });

  // Sync color-scheme override across tabs & system preference display
  window.addEventListener('storage', (e) => {
    if (e.key === 'color-scheme') {
      const meta = document.querySelector('meta[name="color-scheme"]');
      if (meta) meta.content = e.newValue === 'light' || e.newValue === 'dark' ? e.newValue : 'light dark';
      if (settingsDialog.open) renderSettingsContent();
    }
  });

  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    if (settingsDialog.open) renderSettingsContent();
  });
}

// ==========================================================================
// Bootstrap (Conditional Temporal Polyfill per Modern Web Guidance)
// ==========================================================================

async function initializeApp() {
  state = loadState();
  allWeeks = getAllPlanWeeks();

  // Always start in 2027 (matching month if currently in 2027, otherwise January 2027)
  const today = getTodayPlainDate();
  ui.year = 2027;
  ui.month = today.year === 2027 ? today.month : 1;

  const currentWeek = allWeeks.find((w) => w.days.includes(today.toString()));
  ui.weekIndex = currentWeek ? currentWeek.index : 0;

  installDialogFallbacks();
  wireEvents();
  render();
  // Silently pre-fetch live financials in background for Home teaser & Financials tab
  loadFinancials(false);
}

(async () => {
  if (typeof Temporal === 'undefined') {
    const module = await import('https://esm.sh/temporal-polyfill@0.3.0');
    globalThis.Temporal = module.Temporal;
    if (module.toTemporalInstant && !Date.prototype.toTemporalInstant) {
      Date.prototype.toTemporalInstant = module.toTemporalInstant;
    }
  }
  initializeApp();
})();

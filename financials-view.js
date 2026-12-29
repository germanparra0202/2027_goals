// Live Financials Page Renderer & Connection Manager
import {
  formatCurrency,
  formatSignedCurrency,
  parseFinancialsData,
} from './financials-parser.js';

export const SHEET_URL =
  'https://docs.google.com/spreadsheets/d/1ukwRPClYLXV7xKXbnRaSycFrcjg0WTYAlDHwsrN0poY/edit?gid=0#gid=0';

const APPS_SCRIPT_STORAGE_KEY = 'plan2027_apps_script_url';
const PASSCODE_STORAGE_KEY = 'plan2027_financials_passcode';

export const APPS_SCRIPT_SNIPPET = `function doGet() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var out = {};
  ss.getSheets().forEach(function (sheet) {
    out[sheet.getName()] = sheet.getDataRange().getDisplayValues();
  });
  return ContentService
    .createTextOutput(JSON.stringify({ sheets: out }))
    .setMimeType(ContentService.MimeType.JSON);
}`;

function esc(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function getSavedAppsScriptUrl() {
  try {
    return localStorage.getItem(APPS_SCRIPT_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function saveAppsScriptUrl(url) {
  try {
    const trimmed = (url || '').trim();
    if (trimmed) {
      localStorage.setItem(APPS_SCRIPT_STORAGE_KEY, trimmed);
    } else {
      localStorage.removeItem(APPS_SCRIPT_STORAGE_KEY);
    }
  } catch {}
}

export function getSavedPasscode() {
  try {
    return localStorage.getItem(PASSCODE_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function savePasscode(code) {
  try {
    const trimmed = (code || '').trim();
    if (trimmed) {
      localStorage.setItem(PASSCODE_STORAGE_KEY, trimmed);
    } else {
      localStorage.removeItem(PASSCODE_STORAGE_KEY);
    }
  } catch {}
}

/**
 * Fetches live spreadsheet data from Vercel's /api/financials endpoint.
 * Falls back cleanly to a local dev snapshot only if running on localhost without Vercel API.
 */
export async function fetchLiveFinancials() {
  const headers = {};
  const scriptUrl = getSavedAppsScriptUrl();
  const passcode = getSavedPasscode();
  if (scriptUrl) headers['x-apps-script-url'] = scriptUrl;
  if (passcode) headers['x-financials-passcode'] = passcode;

  try {
    const res = await fetch('/api/financials', { headers, cache: 'no-store' });
    const contentType = res.headers.get('content-type') || '';

    if (contentType.includes('application/json')) {
      const payload = await res.json();
      if (payload.status === 'ok' && payload.sheets) {
        return {
          status: 'ok',
          source: payload.source,
          sourceLabel: payload.sourceLabel || 'Live · Google Sheets',
          sheetUrl: payload.sheetUrl || SHEET_URL,
          fetchedAt: payload.fetchedAt || new Date().toISOString(),
          parsed: parseFinancialsData(payload.sheets),
        };
      }
      return {
        status: payload.status || 'error',
        sheetUrl: payload.sheetUrl || SHEET_URL,
        message: payload.message || 'Unable to load Google Sheet.',
        fetchedAt: payload.fetchedAt || new Date().toISOString(),
      };
    }

    // Running under a plain local static server (no Vercel /api runtime)
    if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
      const localRes = await fetch('/.local-financials.json', { cache: 'no-store' });
      if (localRes.ok) {
        const localJson = await localRes.json();
        return {
          status: 'ok',
          source: 'local_dev',
          sourceLabel: 'Local Dev Preview (gitignored)',
          sheetUrl: SHEET_URL,
          fetchedAt: localJson.fetchedAt || new Date().toISOString(),
          parsed: parseFinancialsData(localJson.sheets || localJson),
        };
      }
    }

    return {
      status: 'auth_required',
      sheetUrl: SHEET_URL,
      message:
        'Connect your Google Sheet using the live Vercel /api/financials setup options below.',
    };
  } catch (err) {
    return {
      status: 'error',
      sheetUrl: SHEET_URL,
      message: err instanceof Error ? err.message : 'Network error connecting to /api/financials.',
    };
  }
}

/**
 * Renders a crisp, responsive SVG Net Worth trajectory chart.
 */
function renderNetWorthChartSvg(completedMonths) {
  if (!completedMonths || completedMonths.length < 2) {
    return `<p class="goal-summary">Add at least two monthly Net Worth rows in your Google Sheet to see the trajectory chart.</p>`;
  }

  const width = 720;
  const height = 220;
  const padL = 62;
  const padR = 22;
  const padT = 22;
  const padB = 34;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;

  const vals = completedMonths.map((m) => m.netWorth);
  const rawMin = Math.min(...vals);
  const rawMax = Math.max(...vals);
  const span = Math.max(10000, rawMax - rawMin);
  const minVal = Math.max(0, Math.floor((rawMin - span * 0.12) / 10000) * 10000);
  const maxVal = Math.ceil((rawMax + span * 0.12) / 10000) * 10000;

  const xAt = (idx) => padL + (idx / (completedMonths.length - 1)) * innerW;
  const yAt = (v) => padT + innerH - ((v - minVal) / (maxVal - minVal || 1)) * innerH;

  const points = completedMonths.map((m, i) => ({
    x: xAt(i),
    y: yAt(m.netWorth),
    ...m,
  }));

  const linePath = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const areaPath = `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(padT + innerH).toFixed(1)} L ${points[0].x.toFixed(1)} ${(padT + innerH).toFixed(1)} Z`;

  // 4 horizontal gridlines
  const gridTicks = [0, 0.33, 0.66, 1].map((t) => {
    const val = minVal + (maxVal - minVal) * t;
    const y = yAt(val);
    const label = `$${Math.round(val / 1000)}k`;
    return { y, label };
  });

  // Show every label or every 2nd label if >10 points
  const labelStep = points.length > 10 ? 2 : 1;

  return `
    <div class="fin-chart-wrap">
      <svg class="fin-chart-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Monthly Net Worth trajectory chart">
        <defs>
          <linearGradient id="nw-area-grad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="var(--cat-fitness)" stop-opacity="0.32"/>
            <stop offset="100%" stop-color="var(--cat-fitness)" stop-opacity="0.02"/>
          </linearGradient>
        </defs>

        ${gridTicks
          .map(
            (g) => `
          <line x1="${padL}" y1="${g.y.toFixed(1)}" x2="${width - padR}" y2="${g.y.toFixed(1)}" stroke="var(--border)" stroke-dasharray="3 3"/>
          <text x="${padL - 8}" y="${(g.y + 4).toFixed(1)}" text-anchor="end" fill="var(--text-muted)" font-size="11" font-family="var(--font-mono)">${g.label}</text>`
          )
          .join('')}

        <path d="${areaPath}" fill="url(#nw-area-grad)"/>
        <path d="${linePath}" fill="none" stroke="var(--cat-fitness)" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"/>

        ${points
          .map((p, idx) => {
            const showXLabel = idx % labelStep === 0 || idx === points.length - 1;
            const shortMonth = p.month.replace('-20', " '");
            return `
              <g>
                <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="4.2" fill="var(--bg-surface)" stroke="var(--cat-fitness)" stroke-width="2.4">
                  <title>${esc(p.month)}: ${formatCurrency(p.netWorth)}${p.delta !== null ? ` (${formatSignedCurrency(p.delta)})` : ''}</title>
                </circle>
                ${
                  showXLabel
                    ? `<text x="${p.x.toFixed(1)}" y="${height - 10}" text-anchor="middle" fill="var(--text-secondary)" font-size="10.5" font-family="var(--font-mono)">${esc(shortMonth)}</text>`
                    : ''
                }
              </g>`;
          })
          .join('')}
      </svg>
    </div>
  `;
}

function renderConnectionSetupPanel(finState) {
  const savedScript = getSavedAppsScriptUrl();
  const isPasscode = finState.status === 'passcode_required';

  if (isPasscode) {
    return `
      <section class="panel-card fin-setup-card">
        <div class="panel-title">
          <h2>Unlock Live Financials</h2>
          <span class="mini-month-badge">Protected</span>
        </div>
        <p class="goal-summary">This deployment has a Financials passcode enabled. Enter your passcode to load live Google Sheets data.</p>
        <form id="fin-passcode-form" class="form-row" style="max-inline-size: 460px;">
          <input type="password" id="fin-passcode-input" placeholder="Passcode" required style="padding: 0.48rem 0.65rem; border: 1px solid var(--border-strong); border-radius: var(--radius-sm); background: var(--bg-surface);">
          <button type="submit" class="btn btn-primary">Unlock Financials</button>
        </form>
      </section>
    `;
  }

  return `
    <section class="panel-card fin-setup-card">
      <div class="panel-title">
        <h2>Connect Your Private Google Sheet Live</h2>
        <a class="btn btn-subtle" href="${esc(finState.sheetUrl || SHEET_URL)}" target="_blank" rel="noopener noreferrer">Open Google Sheet &nearr;</a>
      </div>
      <p class="goal-summary">
        ${esc(finState.message || 'Your "My Financials" sheet is private, so Vercel needs one of the live-sync options below to pull the latest numbers automatically every time you visit this page.')}
      </p>

      <div class="fin-setup-options">
        <article class="fin-option-card">
          <div class="fin-option-head">
            <span class="due-type-badge" style="background: var(--cat-fitness);">FASTEST · PRIVATE SHEET</span>
            <h3>Option 1: Google Apps Script Live Feed (30 sec)</h3>
          </div>
          <ol class="fin-steps">
            <li>Open your Google Sheet &rarr; <strong>Extensions &rarr; Apps Script</strong>.</li>
            <li>Paste the 10-line script below &rarr; click <strong>Deploy &rarr; New deployment &rarr; Web app</strong> (Execute as <em>Me</em>, Who has access: <em>Anyone</em>).</li>
            <li>Paste the Web App URL below (or save it as <code>GOOGLE_SHEET_APPS_SCRIPT_URL</code> in Vercel env vars for all devices).</li>
          </ol>
          <pre class="fin-code-block" tabindex="0"><code>${esc(APPS_SCRIPT_SNIPPET)}</code></pre>
          <div style="display: flex; flex-wrap: wrap; gap: 0.5rem; margin-block-end: 0.65rem;">
            <button type="button" class="btn btn-subtle" id="btn-copy-apps-script">Copy Apps Script</button>
          </div>
          <form id="fin-apps-script-form" class="form-row">
            <input
              type="url"
              id="fin-apps-script-input"
              placeholder="https://script.google.com/macros/s/.../exec"
              value="${esc(savedScript)}"
              aria-label="Google Apps Script Web App URL"
              style="padding: 0.48rem 0.65rem; border: 1px solid var(--border-strong); border-radius: var(--radius-sm); background: var(--bg-surface);"
            >
            <button type="submit" class="btn btn-primary">Connect Live</button>
          </form>
        </article>

        <article class="fin-option-card">
          <div class="fin-option-head">
            <span class="due-type-badge" style="background: var(--cat-job);">PRODUCTION · PRIVATE SHEET</span>
            <h3>Option 2: Google Service Account in Vercel</h3>
          </div>
          <p class="goal-summary">
            Share your sheet (Viewer) with a Google Cloud Service Account email and add its JSON key to Vercel Environment Variables as <code>GOOGLE_SERVICE_ACCOUNT_JSON</code>. Optionally set <code>FINANCIALS_PASSCODE</code> to lock this tab.
          </p>

          <div class="fin-option-head" style="margin-block-start: 0.85rem;">
            <span class="due-type-badge" style="background: var(--cat-character);">ZERO CODE</span>
            <h3>Option 3: Link-Shared Sheet</h3>
          </div>
          <p class="goal-summary">
            In Google Sheets, click <strong>Share &rarr; Anyone with the link (Viewer)</strong>, then click <strong>Refresh Live</strong> above — <code>/api/financials</code> will automatically pull all 4 tabs via live CSV.
          </p>
        </article>
      </div>
    </section>
  `;
}

export function renderFinancialsView(finState) {
  const isLoading = finState.status === 'loading';
  const isOk = finState.status === 'ok' && finState.parsed;
  const updatedText = finState.fetchedAt
    ? new Date(finState.fetchedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
    : '';

  const headerBar = `
    <div class="fin-topbar">
      <div>
        <div style="display: flex; align-items: center; gap: 0.55rem; flex-wrap: wrap;">
          <h2 class="month-heading" style="min-inline-size: 0;">My Financials</h2>
          ${
            isOk
              ? `<span class="live-pill"><span class="live-dot" aria-hidden="true"></span>${esc(finState.sourceLabel)}${updatedText ? ` · ${esc(updatedText)}` : ''}</span>`
              : isLoading
                ? `<span class="mini-month-badge">Syncing live Google Sheet...</span>`
                : `<span class="mini-month-badge">Connection Required</span>`
          }
        </div>
        <p class="goal-summary">Live dashboard connected to your <strong>My Financials</strong> Google Sheet (Net Worth, MoM Trajectory, Contribution Goals &amp; 2028 Target).</p>
      </div>
      <div class="header-actions">
        <a class="btn btn-subtle" href="${esc(finState.sheetUrl || SHEET_URL)}" target="_blank" rel="noopener noreferrer">Open Sheet &nearr;</a>
        <button type="button" class="btn btn-primary" id="btn-refresh-financials" ${isLoading ? 'disabled' : ''}>
          ${isLoading ? 'Syncing...' : 'Refresh Live'}
        </button>
      </div>
    </div>
  `;

  if (isLoading && !isOk) {
    return `
      ${headerBar}
      <div class="panel-card" style="padding: 2.5rem; text-align: center;">
        <p class="goal-summary">Pulling latest live data from your Google Sheet...</p>
      </div>
    `;
  }

  if (!isOk) {
    return `
      ${headerBar}
      ${renderConnectionSetupPanel(finState)}
    `;
  }

  const { netWorth: nw, mom, great, goal2028 } = finState.parsed;
  const totalNw = nw.totalNetWorth ?? mom.latestCompleted?.netWorth ?? 0;
  const latestDelta = mom.latestCompleted?.delta ?? null;
  const totalEquity = mom.latestEquity?.realEstate?.totalEquity ?? null;

  const assetPalette = [
    'var(--cat-trust)',
    'var(--cat-job)',
    'var(--cat-sidebiz)',
    'var(--cat-fitness)',
    'var(--cat-character)',
    'var(--cat-leagues)',
    'var(--cat-relationships)',
    'var(--cat-life)',
  ];

  // Filter non-zero or top assets for visual breakdown
  const displayAssets = nw.assets.filter((a) => a.amount > 0);
  const zeroAssets = nw.assets.filter((a) => a.amount === 0);

  return `
    ${headerBar}

    <!-- Hero Financial KPIs -->
    <div class="fin-kpi-grid">
      <article class="kpi-card fin-kpi-hero" style="--kpi-accent: var(--cat-fitness)">
        <span class="kpi-label">Total Net Worth</span>
        <span class="kpi-value" style="--kpi-color: var(--cat-fitness)">${formatCurrency(totalNw)}</span>
        <span class="kpi-sub">
          ${
            latestDelta !== null
              ? `Latest MoM: <strong>${formatSignedCurrency(latestDelta)}</strong> (${esc(mom.latestCompleted.month)})`
              : 'Live from Net Worth tab'
          }
        </span>
      </article>

      <article class="kpi-card" style="--kpi-accent: var(--cat-trust)">
        <span class="kpi-label">Total Real Estate Equity</span>
        <span class="kpi-value" style="--kpi-color: var(--cat-trust)">${formatCurrency(totalEquity)}</span>
        <span class="kpi-sub">${mom.latestEquity ? `As of ${esc(mom.latestEquity.month)}` : 'Rio Rico + Austin'}</span>
      </article>

      <article class="kpi-card" style="--kpi-accent: var(--cat-job)">
        <span class="kpi-label">Liquid Cash</span>
        <span class="kpi-value" style="--kpi-color: var(--cat-job)">${formatCurrency(nw.liquidCash)}</span>
        <span class="kpi-sub">2027 Goal: 3 months expenses saved</span>
      </article>

      <article class="kpi-card" style="--kpi-accent: var(--cat-sidebiz)">
        <span class="kpi-label">Retirement Accounts</span>
        <span class="kpi-value" style="--kpi-color: var(--cat-sidebiz)">${formatCurrency(nw.retirementTotal)}</span>
        <span class="kpi-sub">${nw.retirement.map((r) => `${esc(r.label)}: ${formatCurrency(r.amount)}`).join(' · ') || '401k & Roth IRA'}</span>
      </article>

      <article class="kpi-card" style="--kpi-accent: var(--cat-character)">
        <span class="kpi-label">Lending Principal</span>
        <span class="kpi-value" style="--kpi-color: var(--cat-character)">${formatCurrency(nw.lendingTotal?.principal)}</span>
        <span class="kpi-sub">
          ${
            nw.lendingTotal?.monthlyInterest
              ? `${formatCurrency(nw.lendingTotal.monthlyInterest, { decimals: true })}/mo (${nw.lendingTotal.annualYieldPct ?? 0}% avg)`
              : 'Active lending balance'
          }
        </span>
      </article>

      <article class="kpi-card" style="--kpi-accent: var(--cat-life)">
        <span class="kpi-label">YTD Growth (${esc(mom.firstCompleted?.month || '')}–${esc(mom.latestCompleted?.month || '')})</span>
        <span class="kpi-value" style="--kpi-color: ${mom.totalGrowth >= 0 ? 'var(--cat-fitness)' : 'var(--cat-relationships)'}">${formatSignedCurrency(mom.totalGrowth)}</span>
        <span class="kpi-sub">${mom.totalGrowthPct !== null ? `${mom.totalGrowthPct > 0 ? '+' : ''}${mom.totalGrowthPct}% trajectory` : 'Month-over-month delta'}</span>
      </article>
    </div>

    <!-- Trajectory Chart + Asset Allocation -->
    <div class="fin-main-grid">
      <section class="panel-card">
        <div class="panel-title">
          <h3>Net Worth Trajectory (Month over Month)</h3>
          <span class="mini-month-badge">${mom.completedMonths.length} months logged</span>
        </div>
        ${renderNetWorthChartSvg(mom.completedMonths)}
      </section>

      <section class="panel-card">
        <div class="panel-title">
          <h3>Asset Allocation</h3>
          <span class="mini-month-badge mono">${formatCurrency(totalNw)}</span>
        </div>
        <div class="fin-alloc-list">
          ${displayAssets
            .map((asset, i) => {
              const pct = totalNw > 0 ? Math.round((asset.amount / totalNw) * 1000) / 10 : 0;
              const barColor = assetPalette[i % assetPalette.length];
              return `
                <div class="fin-alloc-row">
                  <div class="card-progress-meta">
                    <span>${esc(asset.category)}</span>
                    <span class="mono"><strong>${formatCurrency(asset.amount)}</strong> (${pct}%)</span>
                  </div>
                  <div class="progress-track progress-track-md">
                    <div class="progress-fill" style="--q-color: ${barColor}; --pct: ${Math.min(100, pct)}%"></div>
                  </div>
                </div>`;
            })
            .join('')}
          ${
            zeroAssets.length > 0
              ? `<p class="milestone-meta">At $0: ${zeroAssets.map((a) => esc(a.category)).join(', ')}</p>`
              : ''
          }
        </div>
      </section>
    </div>

    <!-- Detailed Financial Cards Grid (2x2 balanced) -->
    <div class="fin-cards-grid" style="margin-block-start: 1rem;">
      <!-- Lending Portfolio -->
      <article class="goal-card" style="--g-color: var(--cat-character)">
        <div class="goal-card-head">
          <h2>Lending Portfolio &amp; Yield</h2>
          <span class="mini-month-badge mono">${formatCurrency(nw.lendingTotal?.monthlyInterest, { decimals: true })}/mo</span>
        </div>
        <table class="fin-table">
          <thead>
            <tr><th>Entity / Person</th><th class="num">Principal</th><th class="num">Monthly</th><th class="num">Yield</th></tr>
          </thead>
          <tbody>
            ${nw.lending
              .map(
                (l) => `
              <tr>
                <td>${esc(l.name)}</td>
                <td class="num mono">${formatCurrency(l.principal)}</td>
                <td class="num mono">${formatCurrency(l.monthlyInterest, { decimals: true })}</td>
                <td class="num mono">${l.annualYieldPct.toFixed(1)}%</td>
              </tr>`
              )
              .join('')}
          </tbody>
          ${
            nw.lendingTotal
              ? `<tfoot>
                  <tr>
                    <th>Total</th>
                    <th class="num mono">${formatCurrency(nw.lendingTotal.principal)}</th>
                    <th class="num mono">${formatCurrency(nw.lendingTotal.monthlyInterest, { decimals: true })}</th>
                    <th class="num mono">${nw.lendingTotal.annualYieldPct ?? 0}%</th>
                  </tr>
                </tfoot>`
              : ''
          }
        </table>
        ${
          nw.lendingAnnualIncome?.annual
            ? `<p class="milestone-meta">Theoretical annual lending income: <strong class="mono">${formatCurrency(nw.lendingAnnualIncome.annual)}</strong></p>`
            : ''
        }
      </article>

      <!-- Contribution Goals (Great tab) -->
      <article class="goal-card" style="--g-color: var(--cat-sidebiz)">
        <div class="goal-card-head">
          <h2>Contribution Goals</h2>
          <span class="mini-month-badge mono">${great.goalsTotal ? `${formatCurrency(great.goalsTotal.amount)} / ${formatCurrency(great.goalsTotal.goal)}` : 'Live from Great tab'}</span>
        </div>
        <div class="fin-alloc-list">
          ${great.goals
            .map(
              (g) => `
            <div class="fin-alloc-row">
              <div class="card-progress-meta">
                <span>${esc(g.type)}</span>
                <span class="mono">${formatCurrency(g.amount)} / ${formatCurrency(g.goal)} (<strong>${g.pct}%</strong>)</span>
              </div>
              <div class="progress-track progress-track-md">
                <div class="progress-fill" style="--q-color: var(--cat-sidebiz); --pct: ${Math.min(100, g.pct)}%"></div>
              </div>
            </div>`
            )
            .join('')}
        </div>
      </article>

      <!-- 2028 Financial Goal -->
      <article class="goal-card" style="--g-color: var(--cat-job)">
        <div class="goal-card-head">
          <h2>2028 Financial Target</h2>
          <span class="mini-month-badge mono">${formatCurrency(goal2028.targetSalary)}/yr</span>
        </div>
        <p class="goal-summary">
          Target Austin Salary: <strong class="mono">${formatCurrency(goal2028.targetSalary)}</strong>
          ${goal2028.salaryNote ? ` (${esc(goal2028.salaryNote)})` : ''} ·
          Investments: <strong class="mono">${formatCurrency(goal2028.investmentsTotal)}/mo</strong> ·
          Fun/Needs: <strong class="mono">${formatCurrency(goal2028.funNeedsTotal)}/mo</strong>
        </p>
        <table class="fin-table">
          <thead>
            <tr><th>Monthly Category</th><th class="num">Needed / Mo</th></tr>
          </thead>
          <tbody>
            ${goal2028.categories
              .map(
                (c) => `
              <tr>
                <td>${esc(c.category)}</td>
                <td class="num mono">${formatCurrency(c.monthlyAmount)}</td>
              </tr>`
              )
              .join('')}
          </tbody>
          ${
            goal2028.totalMonthlyNeeded !== null
              ? `<tfoot>
                  <tr><th>Total Needed</th><th class="num mono">${formatCurrency(goal2028.totalMonthlyNeeded)}</th></tr>
                </tfoot>`
              : ''
          }
        </table>
      </article>

      <!-- House Split, Credit Cards & ESPP -->
      <article class="goal-card" style="--g-color: var(--cat-trust)">
        <div class="goal-card-head">
          <h2>House Split, Cards &amp; Stock Plan</h2>
          <span class="mini-month-badge mono">Fees: ${formatCurrency(nw.creditCardFeesTotal)}/yr</span>
        </div>

        ${
          nw.houseSplit.length > 0
            ? `<div class="fin-sub-block">
                <h3 class="fin-sub-title">House Down Payment Split (${formatCurrency(nw.houseSplitTotal)})</h3>
                ${nw.houseSplit
                  .map(
                    (h) => `
                  <div class="card-progress-meta" style="margin-block: 0.25rem;">
                    <span>${esc(h.person)}</span>
                    <span class="mono"><strong>${formatCurrency(h.amount)}</strong>${h.sharePct !== null ? ` (${h.sharePct.toFixed(2)}%)` : ''}</span>
                  </div>`
                  )
                  .join('')}
              </div>`
            : ''
        }

        ${
          nw.creditCards.length > 0
            ? `<div class="fin-sub-block">
                <h3 class="fin-sub-title">Credit Cards (${nw.creditCards.length})</h3>
                <div class="fin-pill-list">
                  ${nw.creditCards
                    .map(
                      (c) =>
                        `<span class="quota-pill">${esc(c.name)}: <strong>${formatCurrency(c.annualFee)}</strong></span>`
                    )
                    .join('')}
                </div>
              </div>`
            : ''
        }

        ${
          nw.stockPlan.length > 0
            ? `<div class="fin-sub-block">
                <h3 class="fin-sub-title">Visa ESPP Stock Plan</h3>
                <p class="goal-summary">
                  Current balance: <strong class="mono">${formatCurrency(nw.stockPlanTotal, { decimals: true })}</strong>
                  ${nw.stockPlanTakenOut ? ` · Total taken out: <strong class="mono">${formatCurrency(nw.stockPlanTakenOut)}</strong>` : ''}
                </p>
              </div>`
            : ''
        }
      </article>
    </div>

    <!-- Full Month-over-Month Table -->
    <section class="panel-card" style="margin-block-start: 1rem;">
      <div class="panel-title">
        <h3>Month-over-Month Net Worth, Contributions &amp; Equity</h3>
        <span class="mini-month-badge">Target Contrib: $8,500/mo</span>
      </div>
      <div class="fin-table-scroll">
        <table class="fin-table">
          <thead>
            <tr>
              <th>Month</th>
              <th class="num">Net Worth</th>
              <th class="num">MoM Delta</th>
              <th class="num">S&amp;P / Roth</th>
              <th class="num">Savings</th>
              <th class="num">Housing</th>
              <th class="num">Total Contrib</th>
              <th class="num">Total Equity</th>
            </tr>
          </thead>
          <tbody>
            ${mom.months
              .slice()
              .reverse()
              .map(
                (m) => `
              <tr class="${m.isPending ? 'is-pending-row' : ''}">
                <td class="mono"><strong>${esc(m.month)}</strong></td>
                <td class="num mono">${m.isPending ? '<span class="mini-month-badge">PENDING</span>' : formatCurrency(m.netWorth)}</td>
                <td class="num mono ${m.delta > 0 ? 'val-pos' : m.delta < 0 ? 'val-neg' : ''}">${m.isPending ? '—' : formatSignedCurrency(m.delta)}</td>
                <td class="num mono">${formatCurrency(m.contributions.spRoth)}</td>
                <td class="num mono">${formatCurrency(m.contributions.savings)}</td>
                <td class="num mono">${formatCurrency(m.contributions.housing)}</td>
                <td class="num mono"><strong>${formatCurrency(m.contributions.total)}</strong></td>
                <td class="num mono">${formatCurrency(m.realEstate.totalEquity)}</td>
              </tr>`
              )
              .join('')}
          </tbody>
        </table>
      </div>
    </section>

    <details class="plan-details" style="margin-block-start: 1rem;">
      <summary>Live Sheet Connection Settings (${esc(finState.sourceLabel)})</summary>
      <div style="margin-block-start: 0.75rem;">
        ${renderConnectionSetupPanel(finState)}
      </div>
    </details>
  `;
}

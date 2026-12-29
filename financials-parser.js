// Parser for "My Financials" Google Sheet (all 4 tabs)
// Pure functional parser — zero hardcoded personal data.

export function parseMoney(val) {
  if (val === null || val === undefined) return null;
  if (typeof val === 'number') return Number.isFinite(val) ? val : null;
  const str = String(val).trim();
  if (!str || str === '-' || str.toLowerCase() === 'x' || str.toUpperCase() === 'PENDING') {
    return null;
  }
  const cleaned = str.replace(/[$,\s]/g, '');
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

export function parsePercent(val) {
  if (val === null || val === undefined) return null;
  const str = String(val).trim();
  if (!str || str === '-') return null;
  const cleaned = str.replace(/[%,\s]/g, '');
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

export function formatCurrency(num, opts = {}) {
  if (num === null || num === undefined || !Number.isFinite(num)) return '—';
  const showDecimals = opts.decimals ?? (Math.abs(num) < 1000 && Math.abs(num % 1) > 0.001);
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  }).format(num);
}

export function formatSignedCurrency(num) {
  if (num === null || num === undefined || !Number.isFinite(num)) return '—';
  const sign = num > 0 ? '+' : '';
  return `${sign}${formatCurrency(num)}`;
}

function cell(row, idx) {
  return row && row[idx] !== undefined ? String(row[idx]).trim() : '';
}

/**
 * Parses Tab 1 ("Net Worth")
 */
function parseNetWorthTab(rows = []) {
  const lending = [];
  let lendingTotal = null;
  let lendingAnnualIncome = null;

  const assets = [];
  let totalNetWorth = null;
  let liquidCash = null;

  const retirement = [];
  let retirementTotal = null;

  const creditCards = [];
  let creditCardFeesTotal = null;

  const houseSplit = [];
  let houseSplitTotal = null;

  const stockPlan = [];
  let stockPlanTotal = null;
  let stockPlanTakenOut = null;

  let section = '';

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i] || [];
    const c0 = cell(r, 0);
    const c1 = cell(r, 1);
    const c2 = cell(r, 2);
    const c3 = cell(r, 3);
    const c4 = cell(r, 4);
    const c5 = cell(r, 5);
    const l0 = c0.toLowerCase();

    // Retirement side-table in columns D..F (indices 3..5)
    if (c3 && section === 'assets') {
      const l3 = c3.toLowerCase();
      if (l3 === 'total') {
        retirementTotal = parseMoney(c5);
      } else if (l3 !== 'retirement accounts') {
        const amt = parseMoney(c5);
        if (amt !== null) {
          retirement.push({ account: c4 || c3, label: c3, amount: amt });
        }
      }
    }

    if (l0.startsWith('assets (lending)')) {
      section = 'lending';
      continue;
    }
    if (l0.startsWith('asset category')) {
      section = 'assets';
      continue;
    }
    if (l0 === 'liquid cash') {
      liquidCash = parseMoney(c1);
      section = '';
      continue;
    }
    if (l0.startsWith('credit cards')) {
      section = 'cards';
      continue;
    }
    if (l0.startsWith('put down for house')) {
      section = 'houseSplit';
      continue;
    }
    if (l0.startsWith('stock plan')) {
      section = 'stockPlan';
      continue;
    }

    if (!c0 && section === 'houseSplit') {
      const amt = parseMoney(c1);
      if (amt !== null) houseSplitTotal = amt;
      section = '';
      continue;
    }

    if (section === 'lending') {
      if (l0.startsWith('entity/person')) continue;
      if (l0 === 'total') {
        lendingTotal = {
          principal: parseMoney(c1),
          monthlyInterest: parseMoney(c2),
          annualYieldPct: parsePercent(c3),
        };
        continue;
      }
      if (l0.startsWith('current theoretical monthly income')) {
        lendingAnnualIncome = {
          monthly: parseMoney(c1),
          annual: parseMoney(c2),
        };
        section = '';
        continue;
      }
      const principal = parseMoney(c1);
      if (c0 && principal !== null) {
        lending.push({
          name: c0,
          principal,
          monthlyInterest: parseMoney(c2) ?? 0,
          annualYieldPct: parsePercent(c3) ?? 0,
        });
      }
    } else if (section === 'assets') {
      if (l0 === 'total') {
        totalNetWorth = parseMoney(c1);
        section = '';
        continue;
      }
      const amount = parseMoney(c1);
      if (c0 && amount !== null) {
        assets.push({ category: c0, amount });
      }
    } else if (section === 'cards') {
      if (l0 === 'total') {
        creditCardFeesTotal = parseMoney(c1);
        section = '';
        continue;
      }
      const fee = parseMoney(c1);
      if (c0 && fee !== null) {
        creditCards.push({ name: c0, annualFee: fee });
      }
    } else if (section === 'houseSplit') {
      const amount = parseMoney(c1);
      if (c0 && amount !== null) {
        houseSplit.push({
          person: c0,
          amount,
          sharePct: parsePercent(c2),
        });
      }
    } else if (section === 'stockPlan') {
      if (l0 === 'total') {
        stockPlanTotal = parseMoney(c1);
        continue;
      }
      if (!c0 && c2) {
        const val = parseMoney(c2);
        if (val !== null && val > 10000) {
          stockPlanTakenOut = val;
        }
        continue;
      }
      const amount = parseMoney(c1);
      if (c0 && amount !== null) {
        stockPlan.push({
          label: c0,
          amount,
          takenOut: parseMoney(c2),
        });
      }
    }
  }

  // Fallback total net worth sum if Total row wasn't matched
  if (totalNetWorth === null && assets.length > 0) {
    totalNetWorth = assets.reduce((sum, a) => sum + a.amount, 0);
  }

  // Sort assets descending by value
  assets.sort((a, b) => b.amount - a.amount);

  return {
    totalNetWorth,
    liquidCash,
    assets,
    retirement,
    retirementTotal,
    lending,
    lendingTotal,
    lendingAnnualIncome,
    creditCards,
    creditCardFeesTotal,
    houseSplit,
    houseSplitTotal,
    stockPlan,
    stockPlanTotal,
    stockPlanTakenOut,
  };
}

/**
 * Parses Tab 2 ("Net Worth Month over Month Oct2025-Dec2026")
 */
function parseMomTab(rows = []) {
  if (rows.length < 2) return { months: [], completedMonths: [], latestCompleted: null, latestEquity: null };

  const months = [];
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i] || [];
    const month = cell(r, 0);
    if (!month) continue;
    const netWorth = parseMoney(cell(r, 1));
    const deltaRaw = cell(r, 2);
    const delta = parseMoney(deltaRaw);
    const isPending = deltaRaw.toUpperCase() === 'PENDING' || netWorth === null;

    const spRoth = parseMoney(cell(r, 3));
    const savings = parseMoney(cell(r, 4));
    const housing = parseMoney(cell(r, 5));
    const rolex = parseMoney(cell(r, 6));
    const totalContrib = parseMoney(cell(r, 7));

    const principal1 = parseMoney(cell(r, 8));
    const equity1 = parseMoney(cell(r, 10));
    const principal2 = parseMoney(cell(r, 11));
    const equity2 = parseMoney(cell(r, 13));
    const totalEquity = parseMoney(cell(r, 14));

    months.push({
      month,
      netWorth,
      delta,
      isPending,
      contributions: {
        spRoth,
        savings,
        housing,
        rolex,
        total: totalContrib,
      },
      realEstate: {
        principal1,
        equity1,
        principal2,
        equity2,
        totalEquity,
      },
    });
  }

  const completedMonths = months.filter((m) => !m.isPending && m.netWorth !== null);
  const latestCompleted = completedMonths.length > 0 ? completedMonths[completedMonths.length - 1] : null;
  const firstCompleted = completedMonths.length > 0 ? completedMonths[0] : null;

  // Latest row with complete real estate equity (both properties filled, or fallback to latest completed row)
  const fullEquityRows = months.filter(
    (m) =>
      m.realEstate.totalEquity !== null &&
      m.realEstate.totalEquity > 0 &&
      m.realEstate.equity1 !== null &&
      m.realEstate.equity2 !== null
  );
  const anyEquityRows = months.filter(
    (m) => !m.isPending && m.realEstate.totalEquity !== null && m.realEstate.totalEquity > 0
  );
  const latestEquity =
    fullEquityRows.length > 0
      ? fullEquityRows[fullEquityRows.length - 1]
      : anyEquityRows.length > 0
        ? anyEquityRows[anyEquityRows.length - 1]
        : null;

  const totalGrowth =
    latestCompleted && firstCompleted ? latestCompleted.netWorth - firstCompleted.netWorth : null;
  const totalGrowthPct =
    totalGrowth !== null && firstCompleted && firstCompleted.netWorth > 0
      ? Math.round((totalGrowth / firstCompleted.netWorth) * 1000) / 10
      : null;

  return {
    months,
    completedMonths,
    latestCompleted,
    firstCompleted,
    latestEquity,
    totalGrowth,
    totalGrowthPct,
  };
}

/**
 * Parses Tab 3 ("Great") — Contribution Goals & Allocation Targets
 */
function parseGreatTab(rows = []) {
  const goals = [];
  let goalsTotal = null;
  const targets = [];

  let inGoals = false;

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i] || [];
    const c0 = cell(r, 0);
    const c1 = cell(r, 1);
    const c2 = cell(r, 2);
    const c3 = cell(r, 3);
    const c7 = cell(r, 7);
    const c8 = cell(r, 8);
    const c9 = cell(r, 9);
    const c10 = cell(r, 10);

    // Right-side target table (cols H..K)
    if (c7 && c7.toLowerCase() !== 'january' && c7.toLowerCase() !== 'total') {
      const targetVal = parseMoney(c8);
      const neededVal = parseMoney(c9);
      const currentVal = parseMoney(c10);
      if (targetVal !== null || neededVal !== null) {
        targets.push({
          label: c7,
          target: targetVal,
          needed: neededVal,
          current: currentVal ?? 0,
        });
      }
    }

    // Bottom-left goals table ("Type | Goal | Amount | Done?")
    if (c0.toLowerCase() === 'type' && c1.toLowerCase() === 'goal') {
      inGoals = true;
      continue;
    }

    if (inGoals && c0) {
      const goalAmt = parseMoney(c1);
      const currentAmt = parseMoney(c2) ?? 0;
      const pct = parsePercent(c3) ?? (goalAmt ? Math.round((currentAmt / goalAmt) * 100) : 0);
      if (c0.toLowerCase() === 'total') {
        goalsTotal = { goal: goalAmt, amount: currentAmt, pct };
        inGoals = false;
      } else if (goalAmt !== null) {
        goals.push({ type: c0, goal: goalAmt, amount: currentAmt, pct });
      }
    }
  }

  return { goals, goalsTotal, targets };
}

/**
 * Parses Tab 4 ("2028 Financial Goal (Set)")
 */
function parseGoal2028Tab(rows = []) {
  const categories = [];
  let totalMonthlyNeeded = null;
  let targetSalary = null;
  let salaryNote = '';
  let investmentsTotal = null;
  let funNeedsTotal = null;

  for (let i = 1; i < rows.length; i++) {
    const r = rows[i] || [];
    const c0 = cell(r, 0);
    const c1 = cell(r, 1);
    const c4 = cell(r, 4);
    const c5 = cell(r, 5);
    const c6 = cell(r, 6);

    if (c4.toLowerCase().includes('salary')) {
      targetSalary = parseMoney(c5);
      salaryNote = c6;
    } else if (c4.toLowerCase().includes('investments')) {
      investmentsTotal = parseMoney(c5);
    } else if (c4.toLowerCase().includes('fun/needs')) {
      funNeedsTotal = parseMoney(c5);
    }

    if (c0) {
      const amt = parseMoney(c1);
      if (c0.toLowerCase().includes('total needed')) {
        totalMonthlyNeeded = amt;
      } else if (amt !== null) {
        categories.push({ category: c0, monthlyAmount: amt });
      }
    }
  }

  return {
    categories,
    totalMonthlyNeeded,
    targetSalary,
    salaryNote,
    investmentsTotal,
    funNeedsTotal,
  };
}

/**
 * Master entry point: parses raw API sheets map into structured financial dashboard data.
 */
export function parseFinancialsData(sheets = {}) {
  return {
    netWorth: parseNetWorthTab(sheets.netWorth || []),
    mom: parseMomTab(sheets.mom || []),
    great: parseGreatTab(sheets.great || []),
    goal2028: parseGoal2028Tab(sheets.goal2028 || []),
  };
}

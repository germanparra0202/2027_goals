// Vercel Serverless Function — Live Google Sheets Financials Connector
// Supports (in priority order):
// 1. GOOGLE_SERVICE_ACCOUNT_JSON env var (private sheet via Google Sheets API v4)
// 2. GOOGLE_SHEET_APPS_SCRIPT_URL env var or x-apps-script-url header (private sheet via Apps Script Web App)
// 3. GOOGLE_SHEETS_API_KEY env var (Google Sheets API v4)
// 4. Direct Google Sheets CSV export per tab gid (if sheet is published or link-shared)

import { createSign } from 'node:crypto';

const DEFAULT_SHEET_ID = '1ukwRPClYLXV7xKXbnRaSycFrcjg0WTYAlDHwsrN0poY';

const SHEET_TABS = [
  { key: 'netWorth', title: 'Net Worth', gid: '0' },
  { key: 'mom', title: 'Net Worth Month over Month Oct2025-Dec2026', gid: '559686446' },
  { key: 'great', title: 'Great', gid: '1413613292' },
  { key: 'goal2028', title: '2028 Financial Goal (Set)', gid: '1166311871' },
];

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store, max-age=0',
    },
  });
}

// RFC 4180 CSV parser -> 2D string array
function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

function base64UrlEncode(input) {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

async function getServiceAccountAccessToken(saJson) {
  const sa = typeof saJson === 'string' ? JSON.parse(saJson) : saJson;
  const now = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = base64UrlEncode(
    JSON.stringify({
      iss: sa.client_email,
      scope: 'https://www.googleapis.com/auth/spreadsheets.readonly',
      aud: 'https://oauth2.googleapis.com/token',
      iat: now,
      exp: now + 3600,
    })
  );
  const unsigned = `${header}.${claim}`;
  const signer = createSign('RSA-SHA256');
  signer.update(unsigned);
  signer.end();
  const signature = signer
    .sign(sa.private_key, 'base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');

  const assertion = `${unsigned}.${signature}`;
  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
  });
  if (!tokenRes.ok) {
    throw new Error(`Google OAuth token exchange failed (${tokenRes.status})`);
  }
  const tokenData = await tokenRes.json();
  return tokenData.access_token;
}

async function fetchViaSheetsApi(sheetId, { accessToken, apiKey }) {
  const params = new URLSearchParams();
  for (const tab of SHEET_TABS) {
    params.append('ranges', `'${tab.title}'!A1:Z120`);
  }
  if (apiKey) params.set('key', apiKey);

  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(sheetId)}/values:batchGet?${params.toString()}`;
  const headers = accessToken ? { authorization: `Bearer ${accessToken}` } : {};
  const res = await fetch(url, { headers, cache: 'no-store' });
  if (!res.ok) {
    throw new Error(`Sheets API returned ${res.status}`);
  }
  const data = await res.json();
  const sheets = {};
  (data.valueRanges || []).forEach((vr, idx) => {
    const tab = SHEET_TABS[idx];
    if (tab) sheets[tab.key] = vr.values || [];
  });
  return sheets;
}

async function fetchViaAppsScript(scriptUrl) {
  let parsedUrl;
  try {
    parsedUrl = new URL(scriptUrl);
  } catch {
    throw new Error('Invalid Apps Script URL');
  }
  if (parsedUrl.protocol !== 'https:' || parsedUrl.hostname !== 'script.google.com') {
    throw new Error('Apps Script URL must be hosted on https://script.google.com');
  }
  const res = await fetch(parsedUrl.toString(), { redirect: 'follow', cache: 'no-store' });
  if (!res.ok) {
    throw new Error(`Apps Script returned HTTP ${res.status}`);
  }
  const text = await res.text();
  if (text.trim().startsWith('<')) {
    throw new Error('Apps Script returned HTML login page — ensure Web App access is set to "Anyone"');
  }
  const json = JSON.parse(text);
  // Normalize either keyed format { netWorth, mom, great, goal2028 } or title-keyed { "Net Worth": [...] }
  if (json.sheets && typeof json.sheets === 'object') {
    return normalizeSheetsMap(json.sheets);
  }
  return normalizeSheetsMap(json);
}

function normalizeSheetsMap(rawMap) {
  const out = {};
  for (const tab of SHEET_TABS) {
    if (Array.isArray(rawMap[tab.key])) {
      out[tab.key] = rawMap[tab.key];
    } else if (Array.isArray(rawMap[tab.title])) {
      out[tab.key] = rawMap[tab.title];
    } else {
      // Fuzzy title match (handles slight renames like Oct2025-Dec2027)
      const matchKey = Object.keys(rawMap).find((k) => {
        const lk = k.toLowerCase();
        if (tab.key === 'netWorth') return lk === 'net worth';
        if (tab.key === 'mom') return lk.includes('month over month') || lk.includes('mom');
        if (tab.key === 'great') return lk === 'great' || lk.includes('contribution');
        if (tab.key === 'goal2028') return lk.includes('2028') || lk.includes('financial goal');
        return false;
      });
      out[tab.key] = matchKey && Array.isArray(rawMap[matchKey]) ? rawMap[matchKey] : [];
    }
  }
  return out;
}

async function fetchViaPublicCsv(sheetId) {
  const sheets = {};
  for (const tab of SHEET_TABS) {
    const url = `https://docs.google.com/spreadsheets/d/${encodeURIComponent(sheetId)}/export?format=csv&gid=${encodeURIComponent(tab.gid)}`;
    const res = await fetch(url, { redirect: 'follow', cache: 'no-store' });
    const contentType = res.headers.get('content-type') || '';
    if (!res.ok || contentType.includes('text/html')) {
      return null; // Private sheet / login redirect
    }
    const csvText = await res.text();
    if (csvText.trim().startsWith('<!DOCTYPE') || csvText.trim().startsWith('<html')) {
      return null;
    }
    sheets[tab.key] = parseCsv(csvText);
  }
  return sheets;
}

export async function GET(request) {
  const sheetId = process.env.GOOGLE_SHEET_ID || DEFAULT_SHEET_ID;
  const sheetUrl = `https://docs.google.com/spreadsheets/d/${sheetId}/edit#gid=0`;

  // Optional passcode protection if user sets FINANCIALS_PASSCODE on Vercel
  const requiredPasscode = process.env.FINANCIALS_PASSCODE;
  if (requiredPasscode) {
    const provided = request.headers.get('x-financials-passcode') || '';
    if (provided !== requiredPasscode) {
      return jsonResponse(
        {
          status: 'passcode_required',
          sheetId,
          sheetUrl,
          message: 'Enter your Financials passcode to unlock live sheet data.',
        },
        403
      );
    }
  }

  const fetchedAt = new Date().toISOString();

  try {
    // 1. Private Google Service Account (preferred production method)
    if (process.env.GOOGLE_SERVICE_ACCOUNT_JSON) {
      const accessToken = await getServiceAccountAccessToken(process.env.GOOGLE_SERVICE_ACCOUNT_JSON);
      const sheets = await fetchViaSheetsApi(sheetId, { accessToken });
      return jsonResponse({
        status: 'ok',
        source: 'service_account',
        sourceLabel: 'Live · Google Sheets API (Private)',
        sheetId,
        sheetUrl,
        fetchedAt,
        sheets,
      });
    }

    // 2. Private Apps Script Web App (env var or user-configured header)
    const headerScriptUrl = request.headers.get('x-apps-script-url');
    const scriptUrl = process.env.GOOGLE_SHEET_APPS_SCRIPT_URL || headerScriptUrl;
    if (scriptUrl) {
      const sheets = await fetchViaAppsScript(scriptUrl);
      return jsonResponse({
        status: 'ok',
        source: 'apps_script',
        sourceLabel: 'Live · Google Apps Script (Private)',
        sheetId,
        sheetUrl,
        fetchedAt,
        sheets,
      });
    }

    // 3. Google Sheets API Key (if configured)
    if (process.env.GOOGLE_SHEETS_API_KEY) {
      const sheets = await fetchViaSheetsApi(sheetId, { apiKey: process.env.GOOGLE_SHEETS_API_KEY });
      return jsonResponse({
        status: 'ok',
        source: 'api_key',
        sourceLabel: 'Live · Google Sheets API',
        sheetId,
        sheetUrl,
        fetchedAt,
        sheets,
      });
    }

    // 4. Direct Public / Published CSV export (works automatically if Sheet is link-shared or published)
    const csvSheets = await fetchViaPublicCsv(sheetId);
    if (csvSheets) {
      return jsonResponse({
        status: 'ok',
        source: 'public_csv',
        sourceLabel: 'Live · Google Sheets CSV',
        sheetId,
        sheetUrl,
        fetchedAt,
        sheets: csvSheets,
      });
    }

    // Sheet is private and no auth method configured yet
    return jsonResponse({
      status: 'auth_required',
      sheetId,
      sheetUrl,
      fetchedAt,
      message:
        'Your Google Sheet is private. Connect it via a 15-line Google Apps Script Web App, a Google Service Account in Vercel env vars, or Publish to Web CSV.',
    });
  } catch (err) {
    console.error('[api/financials] Live Google Sheets sync failed:', err);
    return jsonResponse(
      {
        status: 'error',
        sheetId,
        sheetUrl,
        fetchedAt,
        message: err instanceof Error ? err.message : 'Unable to fetch live financial spreadsheet.',
      },
      502
    );
  }
}

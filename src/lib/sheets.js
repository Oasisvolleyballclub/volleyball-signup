import { google } from 'googleapis';

export const SHEET = process.env.SPREADSHEET_ID;

export function getSheets() {
  const auth = new google.auth.GoogleAuth({
    credentials: {
      client_email: process.env.GOOGLE_CLIENT_EMAIL,
      private_key: process.env.GOOGLE_PRIVATE_KEY?.replace(/\\n/g, '\n'),
    },
    scopes: ['https://www.googleapis.com/auth/spreadsheets'],
  });
  return google.sheets({ version: 'v4', auth });
}

export const rng = (title, a1) => `'${title}'!${a1}`;

let titleCache = { at: 0, titles: null };

export async function sheetTitles(s, fresh = false) {
  if (!fresh && titleCache.titles && Date.now() - titleCache.at < 60000) return titleCache.titles;
  const meta = await s.spreadsheets.get({ spreadsheetId: SHEET, fields: 'sheets.properties.title' });
  titleCache = { at: Date.now(), titles: new Set(meta.data.sheets.map(x => x.properties.title)) };
  return titleCache.titles;
}

// Make sure each { title, head } tab exists, creating it with a header row if not.
export async function ensureTabs(s, tabs) {
  let have = await sheetTitles(s);
  let missing = tabs.filter(t => !have.has(t.title));
  if (missing.length) { have = await sheetTitles(s, true); missing = tabs.filter(t => !have.has(t.title)); }
  if (!missing.length) return have;
  await s.spreadsheets.batchUpdate({
    spreadsheetId: SHEET,
    requestBody: { requests: missing.map(t => ({ addSheet: { properties: { title: t.title, gridProperties: { frozenRowCount: 1 } } } })) },
  });
  await s.spreadsheets.values.batchUpdate({
    spreadsheetId: SHEET,
    requestBody: { valueInputOption: 'RAW', data: missing.map(t => ({ range: rng(t.title, 'A1'), values: [t.head] })) },
  });
  missing.forEach(t => have.add(t.title));
  return have;
}

const ACTIVITY = { title: 'Activity Log', head: ['Time (UAE)', 'Who', 'Role', 'Action', 'Details'] };

export function uaeNow() {
  return new Date(Date.now() + 4 * 3600 * 1000).toISOString().slice(0, 16).replace('T', ' ');
}

// Record who did what. Never let logging break the actual action.
export async function logActivity(s, me, action, details = '') {
  try {
    await ensureTabs(s, [ACTIVITY]);
    await s.spreadsheets.values.append({
      spreadsheetId: SHEET, range: rng(ACTIVITY.title, 'A:A'), valueInputOption: 'RAW', insertDataOption: 'INSERT_ROWS',
      requestBody: { values: [[uaeNow(), me?.name || 'Public', me?.role || '', action, String(details).slice(0, 500)]] },
    });
  } catch (e) { console.error('activity log failed', e.message); }
}

export async function readActivity(s, limit = 200) {
  await ensureTabs(s, [ACTIVITY]);
  const r = await s.spreadsheets.values.get({ spreadsheetId: SHEET, range: rng(ACTIVITY.title, 'A1:E') });
  return (r.data.values || []).slice(1).slice(-limit).reverse()
    .map(([time, who, role, action, details]) => ({ time, who, role, action, details }));
}

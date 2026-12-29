import { google } from 'googleapis';
import { tabColour } from './colors';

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
// "#2f9e5f" -> { red, green, blue } between 0 and 1, for Sheets colours
export const rgb = hex => { const n = parseInt(hex.slice(1), 16); return { red: (n >> 16 & 255) / 255, green: (n >> 8 & 255) / 255, blue: (n & 255) / 255 }; };

// Colour every tab of the sheet by area (club colour code), so the database matches the app
export async function colourTabs(s) {
  const meta = await s.spreadsheets.get({ spreadsheetId: SHEET, fields: 'sheets.properties(sheetId,title)' });
  const requests = meta.data.sheets.map(x => ({ updateSheetProperties: { properties: { sheetId: x.properties.sheetId, tabColorStyle: { rgbColor: rgb(tabColour(x.properties.title)) } }, fields: 'tabColorStyle' } }));
  if (requests.length) await s.spreadsheets.batchUpdate({ spreadsheetId: SHEET, requestBody: { requests } });
  return requests.length;
}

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
    requestBody: { requests: missing.map(t => ({ addSheet: { properties: { title: t.title, gridProperties: { frozenRowCount: 1 }, tabColorStyle: { rgbColor: rgb(tabColour(t.title)) } } } })) },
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

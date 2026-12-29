import { google } from 'googleapis';
import { tabColour } from './colors';

export const SHEET = process.env.SPREADSHEET_ID;

// One Sheets client per server, with a short cache of reads.
// Google allows about 60 reads a minute for the app's account. One page in program management reads
// several tabs, so without a cache a few quick clicks hit the limit ("Quota exceeded"). Reads are kept
// for 20 seconds and any write empties the cache, so nobody sees old data after saving.
// If Google still says "too many requests", it waits and tries again.
const TTL = 20000;
const cache = new Map();
let client = null;
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function retry(fn) {
  for (let i = 0; ; i++) {
    try { return await fn(); } catch (e) {
      const quota = e?.code === 429 || e?.status === 429 || /quota|rate limit/i.test(e?.message || '');
      if (!quota || i >= 3) throw e;
      await sleep(1500 * (i + 1) + Math.random() * 500);
    }
  }
}
function wrap(api) {
  const v = api.spreadsheets.values;
  const read = (name, fn) => async args => {
    const k = name + JSON.stringify(args), hit = cache.get(k);
    if (hit && Date.now() - hit.at < TTL) return hit.res;
    const res = await retry(() => fn(args));
    cache.set(k, { at: Date.now(), res });
    if (cache.size > 500) cache.delete(cache.keys().next().value);
    return res;
  };
  const write = fn => async args => { cache.clear(); try { return await retry(() => fn(args)); } finally { cache.clear(); } };
  return {
    spreadsheets: {
      get: read('meta', a => api.spreadsheets.get(a)),
      batchUpdate: write(a => api.spreadsheets.batchUpdate(a)),
      values: {
        get: read('get', a => v.get(a)),
        batchGet: read('batch', a => v.batchGet(a)),
        update: write(a => v.update(a)),
        append: write(a => v.append(a)),
        clear: write(a => v.clear(a)),
        batchUpdate: write(a => v.batchUpdate(a)),
      },
    },
  };
}
export function getSheets() {
  if (client) return client;
  const auth = new google.auth.GoogleAuth({
    credentials: {
      client_email: process.env.GOOGLE_CLIENT_EMAIL,
      private_key: process.env.GOOGLE_PRIVATE_KEY?.replace(/\\n/g, '\n'),
    },
    scopes: ['https://www.googleapis.com/auth/spreadsheets'],
  });
  client = wrap(google.sheets({ version: 'v4', auth }));
  return client;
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

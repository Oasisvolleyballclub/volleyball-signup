// Ladies team stats, stored in "Stats …" tabs.
import { normDate } from '@/lib/dates';
import { SHEET, rng, ensureTabs } from '@/lib/sheets';

export const STABS = {
  players:  { title: 'Stats Players',  cols: ['name', 'number', 'position', 'phone', 'active'],
              head: ['Player', 'Shirt number', 'Position', 'WhatsApp', 'Active (Y/N)'] },
  sessions: { title: 'Stats Sessions', cols: ['id', 'date', 'kind', 'title', 'status', 'lineup', 'by', 'notes'],
              head: ['ID', 'Date', 'Match or Practice', 'Opponent / focus', 'Status (Live/Done)', 'Players (comma separated)', 'Started by', 'Notes'] },
  events:   { title: 'Stats Events',   cols: ['id', 'sessionId', 'at', 'player', 'skill', 'result', 'data', 'by'],
              head: ['ID', 'Session ID', 'Time', 'Player', 'Skill', 'Result', 'Details (lineup, subs)', 'By'] },
};
const KEYS = Object.keys(STABS);
export const genId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const clean = v => (v === undefined || v === null ? '' : String(v));
const toRow = (tab, o) => tab.cols.map(c => clean(o[c]));

export async function readStats(s) {
  await ensureTabs(s, Object.values(STABS));
  const res = await s.spreadsheets.values.batchGet({ spreadsheetId: SHEET, ranges: KEYS.map(k => rng(STABS[k].title, 'A1:Z')), valueRenderOption: 'FORMATTED_VALUE' });
  const data = {};
  KEYS.forEach((k, i) => {
    data[k] = (res.data.valueRanges[i].values || []).slice(1)
      .filter(r => r.some(c => String(c ?? '').trim() !== ''))
      .map(r => { const o = {}; STABS[k].cols.forEach((c, j) => { o[c] = r[j] === undefined ? '' : String(r[j]).trim(); }); if ('date' in o) o.date = normDate(o.date); return o; });
  });
  return data;
}

export async function writeStats(s, key, rows) {
  const tab = STABS[key];
  await s.spreadsheets.values.clear({ spreadsheetId: SHEET, range: rng(tab.title, 'A2:Z') });
  if (rows.length) await s.spreadsheets.values.update({ spreadsheetId: SHEET, range: rng(tab.title, 'A2'), valueInputOption: 'RAW', requestBody: { values: rows.map(o => toRow(tab, o)) } });
}

export async function appendStats(s, key, rows) {
  if (!rows.length) return;
  const tab = STABS[key];
  await s.spreadsheets.values.append({ spreadsheetId: SHEET, range: rng(tab.title, 'A:A'), valueInputOption: 'RAW', insertDataOption: 'INSERT_ROWS', requestBody: { values: rows.map(o => toRow(tab, o)) } });
}

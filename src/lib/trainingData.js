import { normDate } from '@/lib/dates';
import { SHEET, rng, ensureTabs as ensureNamedTabs } from '@/lib/sheets';
import { nameKey } from '@/lib/training';

// Social-game host credits after this date are read straight from the Sessions tab.
// Earlier ones were imported from the old financial tracker.
const HOST_AUTO_FROM = '2026-12-01';

export const TABS = {
  players:    { title: 'Ladies Players',      cols: ['name', 'rate', 'free', 'active', 'notes'],
                head: ['Name', 'Rate (AED, blank = 100)', 'Free (Y/N)', 'Active (Y/N)', 'Notes'] },
  sessions:   { title: 'Ladies Sessions',     cols: ['date', 'status', 'costOverride', 'notes'],
                head: ['Date', 'Status (blank or Cancelled)', 'Cost Override (AED)', 'Notes'] },
  attendance: { title: 'Ladies Attendance',   cols: ['date', 'player', 'trial', 'recordedAt'],
                head: ['Date', 'Player', 'Free Trial (Y/N)', 'Recorded At'] },
  packages:   { title: 'Ladies Packages',     cols: ['id', 'player', 'type', 'sessions', 'price', 'start', 'validUntil', 'notes'],
                head: ['ID', 'Player', 'Package', 'Sessions', 'Price (AED)', 'Start', 'Valid Until', 'Notes'] },
  payments:   { title: 'Ladies Payments',     cols: ['id', 'date', 'player', 'amount', 'method', 'forWhat', 'notes'],
                head: ['ID', 'Date', 'Player', 'Amount (AED)', 'Method', 'For', 'Notes'] },
  hostGames:  { title: 'Ladies Host Credits', cols: ['date', 'player', 'source'],
                head: ['Date', 'Player', 'Source'] },
  // Money pages
  gameMoney:  { title: 'Game Money', cols: ['date', 'courts', 'costOverride', 'incomeOverride', 'playersOverride', 'notes', 'cancelled'],
                head: ['Game Date', 'Courts', 'Court Cost Override (AED)', 'Income Override (AED)', 'Paying Players Override', 'Notes', 'Cancelled (Y)'] },
  expenses:   { title: 'Expenses', cols: ['id', 'date', 'item', 'category', 'amount', 'paidBy', 'notes'],
                head: ['ID', 'Date', 'Item', 'Category', 'Amount (AED)', 'Paid By', 'Notes'] },
};
const TRAINING_KEYS = ['players', 'sessions', 'attendance', 'packages', 'payments', 'hostGames'];
const MONEY_KEYS = ['gameMoney', 'expenses'];

// Mark a social game as cancelled (or not). It stays listed but counts as 0 in the money.
export async function setGameCancelled(s, date, on) {
  const data = await readAll(s, { money: true });
  const rows = data.gameMoney;
  const idx = rows.findIndex(r => r.date === date);
  const rec = { ...(idx >= 0 ? rows[idx] : { date, courts: '', costOverride: '', incomeOverride: '', playersOverride: '', notes: '' }), cancelled: on ? 'Y' : '' };
  if (idx >= 0) rows[idx] = rec; else rows.push(rec);
  rows.sort((a, b) => a.date.localeCompare(b.date));
  await writeTab(s, 'gameMoney', rows);
  await s.spreadsheets.values.update({ spreadsheetId: SHEET, range: rng(TABS.gameMoney.title, 'G1'), valueInputOption: 'RAW', requestBody: { values: [['Cancelled (Y)']] } }).catch(() => {});
  await setSignupsCancelled(s, date, on).catch(() => {});
}

// The sign-ups of a cancelled game: Status "Cancelled", so nobody is chased for them
// (the Sessions tab is read directly by reports and agents). Undo puts the usual status back.
async function setSignupsCancelled(s, date, on) {
  const meta = await s.spreadsheets.get({ spreadsheetId: SHEET, fields: 'sheets.properties.title' });
  const tabs = ['Sessions', ...meta.data.sheets.map(x => x.properties.title).filter(t => t.startsWith('Archive_'))];
  for (const tab of tabs) {
    const res = await s.spreadsheets.values.get({ spreadsheetId: SHEET, range: `'${tab}'!A:K` });
    const data = [];
    (res.data.values || []).forEach((r, i) => {
      if (normDate(r[1]) !== date || !String(r[4] || '').trim()) return;
      const cur = String(r[7] || '').trim();
      let status;
      if (on) {
        if (cur === 'Cancelled') return;
        status = 'Cancelled';
      } else {
        if (cur !== 'Cancelled') return;
        const paid = String(r[3] || 'No').trim();
        status = String(r[9] || '').trim() === 'Yes' ? 'Host'
          : String(r[8] || 'Yes').trim() === 'No' ? 'No-Show'
          : paid === 'Yes' ? 'Confirmed' : paid === 'Cash' ? 'Cash - collect' : 'Pending';
      }
      data.push({ range: `'${tab}'!H${i + 1}`, values: [[status]] });
    });
    if (data.length) await s.spreadsheets.values.batchUpdate({ spreadsheetId: SHEET, requestBody: { valueInputOption: 'RAW', data } });
  }
}

export const genId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

async function ensureTabs(s) {
  return ensureNamedTabs(s, Object.values(TABS));
}

function toObjects(tab, values) {
  return (values || []).slice(1)
    .filter(r => r.some(c => String(c ?? '').trim() !== ''))
    .map(r => {
      const o = {};
      tab.cols.forEach((c, i) => { o[c] = r[i] === undefined ? '' : String(r[i]).trim(); });
      if ('date' in o) o.date = normDate(o.date);
      if ('start' in o) o.start = normDate(o.start);
      if ('validUntil' in o) o.validUntil = normDate(o.validUntil);
      return o;
    });
}
const toRow = (tab, o) => tab.cols.map(c => (o[c] === undefined || o[c] === null ? '' : o[c]));

// opts.money: also read the money tabs and every social-game sign-up row
export async function readAll(s, opts = {}) {
  const have = await ensureTabs(s);
  // Game Money is always read: cancelled games give no host credit
  const keys = opts.money ? [...TRAINING_KEYS, ...MONEY_KEYS] : [...TRAINING_KEYS, 'gameMoney'];
  const ranges = keys.map(k => rng(TABS[k].title, 'A1:Z'));
  const archives = [...have].filter(t => t === 'Sessions' || t.startsWith('Archive_'));
  ranges.push(...archives.map(t => rng(t, 'A1:K')));
  const res = await s.spreadsheets.values.batchGet({ spreadsheetId: SHEET, ranges, valueRenderOption: 'FORMATTED_VALUE' });
  const vr = res.data.valueRanges;
  const data = {};
  keys.forEach((k, i) => { data[k] = toObjects(TABS[k], vr[i].values); });

  // Host credits from the social-games app (Host = Yes), from HOST_AUTO_FROM onwards
  const seen = new Set(data.hostGames.map(h => h.date + '|' + nameKey(h.player)));
  const cancelled = new Set((data.gameMoney || []).filter(g => String(g.cancelled || '').toUpperCase() === 'Y').map(g => g.date));
  const auto = [];
  const signups = [];
  vr.slice(keys.length).forEach(v => {
    for (const r of (v.values || []).slice(2)) {
      const d = normDate(r[1]); const name = (r[4] || '').trim();
      if (opts.money && /^\d{4}-\d{2}-\d{2}$/.test(d) && name) {
        signups.push({ date: d, amount: r[2], paid: (r[3] || '').trim(), name, type: (r[5] || '').trim(), attended: (r[8] || '').trim(), host: (r[9] || '').trim() });
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || d < HOST_AUTO_FROM || !name || cancelled.has(d)) continue;
      if (String(r[9] || '').trim().toLowerCase() !== 'yes') continue;
      const key = d + '|' + nameKey(name);
      if (seen.has(key)) continue;
      seen.add(key); auto.push({ date: d, player: name, source: 'Social games app' });
    }
  });
  data.hostGames = [...data.hostGames, ...auto];
  if (opts.money) data.signups = signups;
  return data;
}

export async function writeTab(s, key, rows) {
  const tab = TABS[key];
  await s.spreadsheets.values.clear({ spreadsheetId: SHEET, range: rng(tab.title, 'A2:Z') });
  if (rows.length) {
    await s.spreadsheets.values.update({
      spreadsheetId: SHEET, range: rng(tab.title, 'A2'), valueInputOption: 'RAW',
      requestBody: { values: rows.map(o => toRow(tab, o)) },
    });
  }
}
export async function appendTab(s, key, rows) {
  if (!rows.length) return;
  const tab = TABS[key];
  await s.spreadsheets.values.append({
    spreadsheetId: SHEET, range: rng(tab.title, 'A:A'), valueInputOption: 'RAW', insertDataOption: 'INSERT_ROWS',
    requestBody: { values: rows.map(o => toRow(tab, o)) },
  });
}


// Year-at-a-glance calendar: every programme day in one place, colour-coded by area.
// Programme days come from the app's own data (games, women's team nights, kids groups and terms).
// Tournaments, holidays and one-off events live in the "Calendar Events" tab.
import { SHEET, rng, ensureTabs } from '@/lib/sheets';
import { normDate } from '@/lib/dates';
import { groupDays } from '@/lib/kids';
import { TRAINING_DAYS, SEASON_END } from '@/lib/training';

export const CAL_TYPES = ['Tournament', 'Ladies', 'Social', 'ASA', 'Academy', 'Holiday', 'Other'];

export const CTAB = {
  title: 'Calendar Events',
  cols: ['id', 'date', 'end', 'title', 'type', 'notes'],
  head: ['ID', 'Date', 'End date (blank = one day)', 'Title', `Type (${CAL_TYPES.join(' / ')})`, 'Notes'],
};

// School breaks from the 2026/27 calendar on the website. Islamic holidays are approximate.
const STARTER = [
  ['2026-12-24', '2027-01-03', 'Winter break'],
  ['2027-03-09', '2027-03-11', 'Eid al-Fitr (about)'],
  ['2027-04-05', '2027-04-11', 'Spring break'],
  ['2027-05-16', '2027-05-20', 'Eid al-Adha (about)'],
  ['2027-06-05', '2027-06-07', 'Islamic New Year (about)'],
];

export const newEventId = () => 'e' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const toRow = o => CTAB.cols.map(c => (o[c] === undefined || o[c] === null ? '' : String(o[c])));
const typeOf = t => CAL_TYPES.find(x => x.toLowerCase() === String(t || '').trim().toLowerCase()) || 'Other';

export async function readEvents(s) {
  await ensureTabs(s, [CTAB]);
  const res = await s.spreadsheets.values.get({ spreadsheetId: SHEET, range: rng(CTAB.title, 'A1:F') });
  let rows = (res.data.values || []).slice(1).map((r, i) => {
    const o = { row: i + 2 };
    CTAB.cols.forEach((c, j) => { o[c] = r[j] === undefined ? '' : String(r[j]).trim(); });
    o.removed = /^removed$/i.test(o.type);
    o.date = normDate(o.date); o.end = normDate(o.end) || ''; o.type = typeOf(o.type);
    return o;
  }).filter(o => /^\d{4}-\d{2}-\d{2}$/.test(o.date) && o.title && !o.removed);
  // First time only (the tab has just its header): add the school breaks
  if ((res.data.values || []).length <= 1) {
    const add = STARTER.map(([date, end, title]) => ({ id: newEventId(), date, end, title, type: 'Holiday', notes: 'From the school calendar' }));
    await appendEvents(s, add);
    rows = add;
  }
  return rows;
}

export async function appendEvents(s, list) {
  if (!list.length) return;
  await s.spreadsheets.values.append({
    spreadsheetId: SHEET, range: rng(CTAB.title, 'A1'), valueInputOption: 'RAW', insertDataOption: 'INSERT_ROWS',
    requestBody: { values: list.map(toRow) },
  });
}

export async function removeEvent(s, ev) {
  // Marked "Removed" rather than wiped, so the rows don't move and the school breaks never come back by themselves
  await s.spreadsheets.values.update({
    spreadsheetId: SHEET, range: rng(CTAB.title, `E${ev.row}`), valueInputOption: 'RAW',
    requestBody: { values: [['Removed']] },
  });
}

// ---- Pure part (no Google) ----
const add = (iso, n) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const wd = iso => new Date(iso + 'T00:00:00Z').getUTCDay();

/** Every day a multi-day event covers. */
export function spanDays(ev) {
  const out = [];
  const end = ev.end && ev.end >= ev.date ? ev.end : ev.date;
  for (let d = ev.date; d <= end && out.length < 60; d = add(d, 1)) out.push(d);
  return out;
}

/**
 * Build the list of programme days.
 * Returns [{ date, type, title, planned }]: planned = a future day from the schedule, not yet held.
 */
export function buildCalendar({ games = [], configSessions = [], training = [], kids = null, events = [], today }) {
  const items = [];
  const off = new Set(events.filter(e => e.type === 'Holiday').flatMap(spanDays));
  const seen = new Set();
  const push = (date, type, title, planned) => {
    const k = date + '|' + type + '|' + title;
    if (!date || seen.has(k)) return;
    seen.add(k); items.push({ date, type, title, planned: !!planned });
  };

  // Social games: everything the app has seen, plus games already set up for later
  const venue = d => ({ 1: 'ICS', 5: 'Raha' })[wd(d)] || '';
  for (const c of configSessions) {
    if (!c.date || c.cancelled) continue;
    push(c.date, 'Social', `Social game${c.location ? ' · ' + c.location.trim() : ''}${c.time ? ' · ' + c.time.split(/[–-]/)[0].trim() : ''}`, c.date > today);
  }
  const configured = new Set(configSessions.map(c => c.date));
  for (const g of games) {
    if (g.cancelled || configured.has(g.date)) continue;
    push(g.date, 'Social', `Social game${venue(g.date) ? ' · ' + venue(g.date) : ''}`, g.date > today);
  }

  // Women's team: nights held, then Tuesday/Thursday to the end of the season
  const cancelled = new Set(training.filter(t => t.cancelled).map(t => t.date));
  for (const t of training) if (t.held) push(t.date, 'Ladies', "Women's team training", false);
  for (let d = add(today, 1); d <= SEASON_END; d = add(d, 1)) {
    if (TRAINING_DAYS.includes(wd(d)) && !cancelled.has(d) && !off.has(d)) push(d, 'Ladies', "Women's team training", true);
  }

  // Kids: ECAs (ASA) and the youth club (academy). Days held, then each term's schedule.
  if (kids) {
    const groups = (kids.groups || []).filter(g => String(g.active || 'Y').toUpperCase() !== 'N');
    const kind = g => (String(g.type).toLowerCase() === 'eca' ? 'ASA' : 'Academy');
    const kc = new Set((kids.sessions || []).filter(x => x.status === 'Cancelled').map(x => x.groupId + '|' + x.date));
    for (const a of kids.attendance || []) {
      const g = groups.find(x => x.id === a.groupId);
      if (g && a.date <= today && !kc.has(g.id + '|' + a.date)) push(a.date, kind(g), g.name, false);
    }
    for (const term of kids.terms || []) {
      if (!term.start || !term.end) continue;
      for (const g of groups) {
        const days = groupDays(g);
        for (let d = term.start > today ? term.start : add(today, 1); d <= term.end; d = add(d, 1)) {
          if (days.includes(wd(d)) && !kc.has(g.id + '|' + d) && !off.has(d)) push(d, kind(g), g.name + (g.time ? ' · ' + g.time : ''), true);
        }
      }
    }
  }

  // Tournaments and other one-off events from the Calendar Events tab
  for (const e of events) for (const d of spanDays(e)) push(d, e.type, e.title, d > today);

  return items.sort((a, b) => a.date.localeCompare(b.date));
}

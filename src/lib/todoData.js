// Weekly to-do list: one row per job in the "To Do" tab. Jobs belong to a week (its Monday).
// Weekly jobs come back each new week; jobs not done yet stay on the list until someone does them.
import { SHEET, rng, ensureTabs } from '@/lib/sheets';
import { isoToday } from '@/lib/training';

export const TTAB = {
  title: 'To Do',
  cols: ['id', 'week', 'title', 'details', 'area', 'for', 'status', 'by', 'done', 'weekly', 'series', 'created'],
  head: ['ID', 'Week (Monday)', 'Job', 'Details', 'Area', 'For (Anyone or a name)', 'Status (blank / Taken / Done / Skipped)', 'Taken by', 'Done on', 'Weekly (Y/N)', 'Series', 'Added by'],
};
export const AREAS = ['Schools', 'Social games', "Women's team", 'Kids', 'Marketing', 'Admin', 'Other'];

const pad = n => String(n).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export function mondayOf(day) {
  const [y, m, d] = day.split('-').map(Number);
  const x = new Date(y, m - 1, d);
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return iso(x);
}
export const newId = () => 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const toRow = o => TTAB.cols.map(c => (o[c] === undefined || o[c] === null ? '' : String(o[c])));
const lastCol = String.fromCharCode(64 + TTAB.cols.length);

async function readRaw(s) {
  await ensureTabs(s, [TTAB]);
  const res = await s.spreadsheets.values.get({ spreadsheetId: SHEET, range: rng(TTAB.title, `A1:${lastCol}`) });
  return (res.data.values || []).slice(1).map((r, i) => {
    const o = { row: i + 2 };
    TTAB.cols.forEach((c, j) => { o[c] = r[j] === undefined ? '' : String(r[j]).trim(); });
    o.weekly = o.weekly.toUpperCase() === 'Y';
    o.status = /^done$/i.test(o.status) ? 'Done' : /^taken$/i.test(o.status) ? 'Taken' : /^removed$/i.test(o.status) ? 'Removed' : /^skipped$/i.test(o.status) ? 'Skipped' : '';
    if (!o.for) o.for = 'Anyone';
    return o;
  }).filter(o => o.id && o.title);
}

export async function appendJobs(s, jobs) {
  if (!jobs.length) return;
  await s.spreadsheets.values.append({
    spreadsheetId: SHEET, range: rng(TTAB.title, 'A1'), valueInputOption: 'RAW', insertDataOption: 'INSERT_ROWS',
    requestBody: { values: jobs.map(j => toRow({ ...j, weekly: j.weekly ? 'Y' : 'N' })) },
  });
}
export async function writeJob(s, o) {
  await s.spreadsheets.values.update({
    spreadsheetId: SHEET, range: rng(TTAB.title, `A${o.row}:${lastCol}${o.row}`), valueInputOption: 'RAW',
    requestBody: { values: [toRow({ ...o, weekly: o.weekly ? 'Y' : 'N' })] },
  });
}
export async function clearJob(s, o, all = []) {
  // Removing a weekly job stops it coming back: the older copies stop repeating too
  for (const x of all) if (x.id !== o.id && x.weekly && (x.series || x.id) === (o.series || o.id)) await writeJob(s, { ...x, weekly: false });
  // Kept as "Removed" (not wiped) so the history stays and the starter list never comes back
  await writeJob(s, { ...o, status: 'Removed', weekly: false });
}

// A first list so the tab isn't empty on day one. Keri can edit or delete any of these.
function starter(week, admin, growth) {
  const j = (title, details, area, who) => ({ id: newId(), week, title, details, area, for: who || 'Anyone', status: '', weekly: true, created: 'Starter list' });
  return [
    j('Call 5 schools', 'Use the Schools tab. Add a short note after each call.', 'Schools'),
    j('Film clips at a social game', 'Short clips of rallies and smiles for Instagram. Drop them in the media folder.', 'Marketing'),
    j('Post 3 times on Instagram', 'One reel, one post, stories on game nights.', 'Marketing'),
    j('Reply to families waiting', 'Kids → Interested families.', 'Kids', admin),
    j('Send payment reminders', 'Check Money for anyone who owes.', 'Admin', admin),
    j('Update the weekly numbers', 'Sign-ups, income, costs, profit against the 20K goal.', 'Admin', growth),
  ].map(x => ({ ...x, series: x.id }));
}

// Read the list, making sure this week has its weekly jobs.
export async function readJobs(s, { admin, growth } = {}) {
  const week = mondayOf(isoToday());
  let jobs = await readRaw(s);
  const add = [];
  if (!jobs.length) add.push(...starter(week, admin, growth));
  else {
    const latest = {};
    for (const x of jobs) { const k = x.series || x.id; if (!latest[k] || x.week >= latest[k].week) latest[k] = x; }
    for (const x of Object.values(latest)) {
      if (!x.weekly) continue;
      // A weekly job comes back once last week's one is done or skipped (an unfinished one just stays on the list)
      if (x.week < week && (x.status === 'Done' || x.status === 'Skipped')) {
        add.push({ id: newId(), week, title: x.title, details: x.details, area: x.area, for: x.for, status: '', weekly: true, series: x.series || x.id, created: x.created });
      }
    }
  }
  if (add.length) { await appendJobs(s, add); jobs = await readRaw(s); }
  // If two people opened the list at the same moment of a new week, keep one copy of each weekly job
  const seen = new Set();
  jobs = jobs.filter(x => { if (!x.weekly) return true; const k = (x.series || x.id) + '|' + x.week; if (seen.has(k)) return false; seen.add(k); return true; });
  // Skipped = a weekly job that doesn't apply this week: hidden until it comes back next Monday
  return { week, jobs: jobs.filter(x => x.status !== 'Removed' && x.status !== 'Skipped') };
}

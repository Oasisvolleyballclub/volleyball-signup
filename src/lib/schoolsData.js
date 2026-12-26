// School outreach: one row per school in the "School Outreach" tab. Callers update one row at a time.
import { SHEET, rng, ensureTabs } from '@/lib/sheets';
import seed from '@/lib/schoolsSeed.json';

export const STAB = {
  title: 'School Outreach',
  cols: ['id', 'name', 'area', 'phone', 'priority', 'type', 'grades', 'fac', 'vb', 'research', 'status', 'by', 'last', 'follow', 'spoke', 'notes', 'log'],
  head: ['ID', 'School', 'Area', 'Phone', 'Priority', 'Type', 'Grades', 'Facilities', 'Volleyball there?', 'Research notes',
    'Status', 'Last called by', 'Last contact', 'Follow up on', 'Spoke to', 'Notes', 'History (app)'],
};
export const STATUSES = ['Not contacted', 'No answer', 'Left message', 'Call back', 'Emailed', 'Interested', 'Meeting booked', 'Not interested'];
const toRow = o => STAB.cols.map(c => (o[c] === undefined || o[c] === null ? '' : String(o[c])));
const col = n => String.fromCharCode(64 + n);

export async function readSchools(s) {
  await ensureTabs(s, [STAB]);
  const res = await s.spreadsheets.values.get({ spreadsheetId: SHEET, range: rng(STAB.title, 'A1:Q') });
  let rows = (res.data.values || []).slice(1).filter(r => String(r[0] || '').trim());
  if (!rows.length) {
    // First use: fill the tab with the researched school list
    const fresh = seed.map(x => ({ ...x, status: 'Not contacted', log: '[]' }));
    await s.spreadsheets.values.update({ spreadsheetId: SHEET, range: rng(STAB.title, 'A2'), valueInputOption: 'RAW', requestBody: { values: fresh.map(toRow) } });
    rows = fresh.map(toRow);
  }
  return rows.map((r, i) => {
    const o = { row: i + 2 };
    STAB.cols.forEach((c, j) => { o[c] = r[j] === undefined ? '' : String(r[j]).trim(); });
    try { o.log = JSON.parse(o.log || '[]'); } catch { o.log = []; }
    if (!o.status) o.status = 'Not contacted';
    return o;
  });
}

// Write one school's row (never the whole tab, so two callers saving at once don't overwrite each other)
export async function writeSchool(s, o) {
  await s.spreadsheets.values.update({
    spreadsheetId: SHEET, range: rng(STAB.title, `A${o.row}:${col(STAB.cols.length)}${o.row}`), valueInputOption: 'RAW',
    requestBody: { values: [toRow({ ...o, log: JSON.stringify(o.log || []) })] },
  });
}

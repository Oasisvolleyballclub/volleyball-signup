// Program management lists: team, club material, campaigns, known future costs, weekly plan, competitions and links.
// One tab each, one row per record.
import { SHEET, rng, ensureTabs } from '@/lib/sheets';

export const MTABS = {
  team: { title: 'Team Members', cols: ['id', 'name', 'role', 'kind', 'reportsTo', 'area', 'since', 'notes'],
    head: ['ID', 'Name', 'Role', 'Type (Owner / Administrator / Coach / Volunteer)', 'Reports to (ID)', 'Looks after', 'Since', 'Notes'] },
  material: { title: 'Club Material', cols: ['id', 'item', 'category', 'qty', 'value', 'serial', 'condition', 'holder', 'given', 'place', 'notes'],
    head: ['ID', 'Item', 'Category', 'Quantity', 'Value each (AED)', 'Serial or mark', 'Condition', 'Given to', 'Given on', 'Kept at', 'Notes'] },
  campaigns: { title: 'Campaigns', cols: ['id', 'title', 'channels', 'start', 'end', 'status', 'owner', 'goal', 'link'],
    head: ['ID', 'Campaign', 'Channels', 'Start', 'End', 'Status (Idea / Planned / Live / Done)', 'Who', 'Goal', 'Link'] },
  upcoming: { title: 'Coming Up', cols: ['id', 'item', 'when', 'amount', 'notes'], head: ['ID', 'Item', 'When', 'Amount (AED)', 'Notes'] },
  plan: { title: 'Weekly Plan', cols: ['id', 'title', 'type', 'days', 'start', 'end', 'venue', 'coach', 'coachOk', 'fee', 'from', 'to', 'status', 'perNight', 'players', 'breaks', 'notes'],
    head: ['ID', 'Activity', 'Type (Social / Ladies / ASA / Academy / Other)', 'Days (Mon,Tue…)', 'Start (24h)', 'End (24h)', 'Venue', 'Coach or host', 'Coach confirmed (Y/N)', 'Fee per player', 'First date', 'Last date', 'Status (Secured / Goal)', 'Profit per session (AED)', 'Players', 'Runs in school breaks (Y/N)', 'Notes'] },
  changes: { title: 'Plan Changes', cols: ['id', 'planId', 'date', 'start', 'end', 'venue', 'coach', 'off'],
    head: ['ID', 'Activity ID', 'Date', 'Start', 'End', 'Venue', 'Coach or host', 'Cancelled (Y)'] },
  comps: { title: 'Competitions', cols: ['id', 'title', 'city', 'start', 'end', 'status', 'link', 'notes'],
    head: ['ID', 'Competition', 'City', 'First day', 'Last day', 'Status', 'Link', 'Notes'] },
  links: { title: 'Club Links', cols: ['id', 'url'], head: ['ID', 'Link'] },
};
export const KINDS = ['Owner', 'Administrator', 'Coach', 'Volunteer'];
const last = t => String.fromCharCode(64 + t.cols.length);
const text = v => (v === undefined || v === null ? '' : String(v));

export async function readManage(s) {
  const keys = Object.keys(MTABS);
  await ensureTabs(s, Object.values(MTABS));
  const res = await s.spreadsheets.values.batchGet({ spreadsheetId: SHEET, ranges: keys.map(k => rng(MTABS[k].title, `A1:${last(MTABS[k])}`)) });
  return Object.fromEntries(keys.map((k, i) => [k, (res.data.valueRanges[i].values || []).slice(1)
    .map((r, j) => ({ row: j + 2, ...Object.fromEntries(MTABS[k].cols.map((c, n) => [c, text(r[n]).trim()])) }))
    .filter(o => o.id)]));
}

// Writes one row only, so two people saving at once don't overwrite each other.
export async function saveRow(s, key, o) {
  const t = MTABS[key], values = [t.cols.map(c => text(o[c]))];
  if (o.row) await s.spreadsheets.values.update({ spreadsheetId: SHEET, range: rng(t.title, `A${o.row}:${last(t)}${o.row}`), valueInputOption: 'RAW', requestBody: { values } });
  else await s.spreadsheets.values.append({ spreadsheetId: SHEET, range: rng(t.title, 'A1'), valueInputOption: 'RAW', insertDataOption: 'INSERT_ROWS', requestBody: { values } });
}
// Blanks the row rather than removing it, so the other rows keep their numbers.
export const clearRow = (s, key, o) => saveRow(s, key, { row: o.row });

/** Would making `boss` the manager of `id` put someone above themselves? */
export function makesLoop(team, id, boss) {
  for (let x = boss, i = 0; x && i <= team.length; i++) { if (x === id) return true; x = team.find(t => t.id === x)?.reportsTo; }
  return false;
}

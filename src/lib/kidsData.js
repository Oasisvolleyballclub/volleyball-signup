// Kids & youth programmes: groups, rosters, attendance and notes, stored in "Kids …" tabs.
import { normDate } from '@/lib/dates';
import { SHEET, rng, ensureTabs } from '@/lib/sheets';

export const KTABS = {
  groups:     { title: 'Kids Groups',     cols: ['id', 'name', 'school', 'days', 'time', 'years', 'coach', 'active', 'notes', 'type', 'coachCost', 'hallCost'],
                head: ['ID', 'Group', 'School', 'Days (Mon,Wed…)', 'Time', 'Years / ages', 'Coach', 'Active (Y/N)', 'Notes', 'Type (ECA/Club)', 'Coach cost per session (AED)', 'Hall cost per session (AED)'] },
  players:    { title: 'Kids Players',    cols: ['id', 'groupId', 'name', 'year', 'dob', 'parentName', 'parentPhone', 'parentEmail', 'medical', 'photo', 'status', 'joined', 'notes'],
                head: ['ID', 'Group ID', 'Player', 'Year', 'Date of birth', 'Parent', 'Parent WhatsApp', 'Parent email', 'Medical / allergies', 'Photo consent (Y/N)', 'Status (Active/Left)', 'Joined', 'Notes'] },
  attendance: { title: 'Kids Attendance', cols: ['date', 'groupId', 'playerId', 'by', 'recordedAt'],
                head: ['Date', 'Group ID', 'Player ID', 'Marked by', 'Recorded at'] },
  sessions:   { title: 'Kids Sessions',   cols: ['date', 'groupId', 'status', 'plan'],
                head: ['Date', 'Group ID', 'Status (blank or Cancelled)', 'Session plan / notes'] },
  notes:      { title: 'Kids Notes',      cols: ['id', 'date', 'groupId', 'playerId', 'type', 'text', 'by', 'private', 'sentAt', 'sentBy'],
                head: ['ID', 'Date', 'Group ID', 'Player ID', 'Type', 'Note', 'By', 'Private (Y = never send)', 'Sent to parent at', 'Sent by'] },
  terms:      { title: 'Kids Terms',      cols: ['id', 'name', 'start', 'end', 'sessionsTwice', 'sessionsOnce', 'rateTwice', 'rateOnce'],
                head: ['ID', 'Term', 'Start', 'End', 'Sessions (twice a week)', 'Sessions (once a week)', 'Rate twice a week (AED)', 'Rate once a week (AED)'] },
  fees:       { title: 'Kids Fees',       cols: ['id', 'termId', 'groupId', 'playerId', 'plan', 'day', 'start', 'sessions', 'rate', 'amount', 'discount', 'notes'],
                head: ['ID', 'Term ID', 'Group ID', 'Player ID', 'Plan', 'Day (once a week: 0=Sun…6=Sat)', 'Starts', 'Sessions', 'Rate (AED)', 'Fee (AED)', 'Discount (AED)', 'Notes'] },
  payments:   { title: 'Kids Payments',   cols: ['id', 'date', 'termId', 'groupId', 'playerId', 'amount', 'method', 'notes', 'by'],
                head: ['ID', 'Date', 'Term ID', 'Group ID', 'Player ID (blank = ISM payout)', 'Amount (AED)', 'Method', 'Notes', 'Recorded by'] },
  interest:   { title: 'Youth Interest',  cols: ['id', 'date', 'child', 'age', 'group', 'parentName', 'parentPhone', 'status', 'notes', 'playerId'],
                head: ['ID', 'Date', 'Child', 'Age', 'Group', 'Parent', 'Parent WhatsApp', 'Status (blank / Contacted / Registered / Not now / Archived)', 'Notes', 'Added as player ID'] },
  stars:      { title: 'Kids Stars',      cols: ['week', 'groupId', 'playerId', 'reason', 'by', 'sentAt', 'sentBy'],
                head: ['Week starting (Mon)', 'Group ID', 'Player ID', 'Why', 'Chosen by', 'Sent to parent at', 'Sent by'] },
};
const KEYS = Object.keys(KTABS);

// First-time groups, created the first time the Kids tabs are set up.
export const DEFAULT_GROUPS = [
  { id: 'bisad-y13', name: 'BISAD Year 1–3', school: 'BISAD', days: 'Tue,Fri', time: 'After school', years: 'Year 1–3', coach: '', active: 'Y', notes: 'ECA via ISM', type: 'ECA', coachCost: '300', hallCost: '0' },
  { id: 'bisad-y46', name: 'BISAD Year 4–6', school: 'BISAD', days: 'Thu', time: 'After school', years: 'Year 4–6', coach: '', active: 'Y', notes: 'ECA via ISM', type: 'ECA', coachCost: '300', hallCost: '0' },
  { id: 'bisad-u15', name: 'BISAD U15', school: 'BISAD', days: 'Tue,Thu', time: '5:00–6:30 pm', years: 'Year 7–9', coach: '', active: 'Y', notes: 'Youth club', type: 'Club', coachCost: '375', hallCost: '187.5' },
  { id: 'bisad-u18', name: 'BISAD U18', school: 'BISAD', days: 'Tue,Thu', time: '6:30–8:00 pm', years: 'Year 10–13', coach: '', active: 'Y', notes: 'Youth club', type: 'Club', coachCost: '375', hallCost: '187.5' },
];
export const DEFAULT_TERMS = [
  { id: 't2-2627', name: 'Term 2 2026–27', start: '2027-01-05', end: '2027-04-02', sessionsTwice: '24', sessionsOnce: '12', rateTwice: '75', rateOnce: '100' },
];
const GROUP_EXTRAS = Object.fromEntries(DEFAULT_GROUPS.map(g => [g.id, { type: g.type, coachCost: g.coachCost, hallCost: g.hallCost }]));

export const genId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

function toObjects(tab, values) {
  return (values || []).slice(1)
    .filter(r => r.some(c => String(c ?? '').trim() !== ''))
    .map(r => {
      const o = {};
      tab.cols.forEach((c, i) => { o[c] = r[i] === undefined ? '' : String(r[i]).trim(); });
      if ('date' in o) o.date = normDate(o.date);
      if ('joined' in o) o.joined = normDate(o.joined);
      if ('dob' in o) o.dob = normDate(o.dob);
      if ('week' in o) o.week = normDate(o.week);
      if ('start' in o) o.start = normDate(o.start);
      if ('end' in o) o.end = normDate(o.end);
      return o;
    });
}
// Values are written RAW, so Sheets never treats them as formulas.
const clean = v => (v === undefined || v === null ? '' : String(v));
const toRow = (tab, o) => tab.cols.map(c => clean(o[c]));

export async function readKids(s) {
  const have = await ensureTabs(s, Object.values(KTABS));
  const res = await s.spreadsheets.values.batchGet({ spreadsheetId: SHEET, ranges: KEYS.map(k => rng(KTABS[k].title, 'A1:Z')), valueRenderOption: 'FORMATTED_VALUE' });
  const data = {};
  const oldHeads = [];
  KEYS.forEach((k, i) => {
    const vals = res.data.valueRanges[i].values || [];
    data[k] = toObjects(KTABS[k], vals);
    if ((vals[0] || []).length < KTABS[k].head.length) oldHeads.push(k);
  });
  // Tabs made by an earlier version get their new header columns added.
  if (oldHeads.length) {
    await s.spreadsheets.values.batchUpdate({ spreadsheetId: SHEET, requestBody: { valueInputOption: 'RAW',
      data: oldHeads.map(k => ({ range: rng(KTABS[k].title, 'A1'), values: [KTABS[k].head] })) } });
  }
  if (!data.groups.length) {
    data.groups = DEFAULT_GROUPS.map(g => ({ ...g }));
    await writeKids(s, 'groups', data.groups);
  } else if (data.groups.some(g => !g.type && GROUP_EXTRAS[g.id])) {
    data.groups = data.groups.map(g => (!g.type && GROUP_EXTRAS[g.id] ? { ...g, ...GROUP_EXTRAS[g.id] } : g));
    await writeKids(s, 'groups', data.groups);
  }
  // Dec 2026: BISAD moved to Tuesday/Thursday (ECAs Year 1–3 Tue & Fri, Year 4–6 Thu) and Term 2 starts 5 Jan.
  // Only changes values that still hold the old defaults, so later edits in the app are kept.
  const MOVE = { 'bisad-y13': ['Mon,Fri', 'Tue,Fri'], 'bisad-y46': ['Wed', 'Thu'], 'bisad-u15': ['Mon,Wed', 'Tue,Thu'], 'bisad-u18': ['Mon,Wed', 'Tue,Thu'] };
  if (data.groups.some(g => MOVE[g.id] && g.days === MOVE[g.id][0])) {
    data.groups = data.groups.map(g => (MOVE[g.id] && g.days === MOVE[g.id][0] ? { ...g, days: MOVE[g.id][1] } : g));
    await writeKids(s, 'groups', data.groups);
    // Once-a-week youth fees on Monday/Wednesday move to Tuesday/Thursday
    const youth = new Set(['bisad-u15', 'bisad-u18']);
    if (data.fees.some(f => youth.has(f.groupId) && (f.day === '1' || f.day === '3'))) {
      data.fees = data.fees.map(f => (youth.has(f.groupId) && (f.day === '1' || f.day === '3') ? { ...f, day: f.day === '1' ? '2' : '4' } : f));
      await writeKids(s, 'fees', data.fees);
    }
  }
  if (data.terms.some(t => t.id === 't2-2627' && t.start === '2027-01-04')) {
    data.terms = data.terms.map(t => (t.id === 't2-2627' && t.start === '2027-01-04' ? { ...t, start: '2027-01-05' } : t));
    await writeKids(s, 'terms', data.terms);
  }
  if (!data.terms.length) {
    data.terms = DEFAULT_TERMS.map(t => ({ ...t }));
    await writeKids(s, 'terms', data.terms);
  }
  // A child who left before a term started owes nothing for it: that term's fee is removed,
  // unless a payment was recorded towards it (then it stays, so a refund can be sorted out).
  const todayUae = new Date(Date.now() + 4 * 3600 * 1000).toISOString().slice(0, 10);
  const left = new Set(data.players.filter(p => p.status === 'Left').map(p => p.id));
  const notStarted = new Set(data.terms.filter(t => /^\d{4}-\d{2}-\d{2}$/.test(t.start || '') && t.start > todayUae).map(t => t.id));
  const paid = new Set(data.payments.filter(x => x.playerId).map(x => `${x.playerId}|${x.termId}`));
  const fees = data.fees.filter(f => !(left.has(f.playerId) && notStarted.has(f.termId) && !paid.has(`${f.playerId}|${f.termId}`)));
  if (fees.length !== data.fees.length) {
    data.fees = fees;
    await writeKids(s, 'fees', data.fees);
  }
  return data;
}

export async function writeKids(s, key, rows) {
  const tab = KTABS[key];
  await s.spreadsheets.values.clear({ spreadsheetId: SHEET, range: rng(tab.title, 'A2:Z') });
  if (rows.length) {
    await s.spreadsheets.values.update({
      spreadsheetId: SHEET, range: rng(tab.title, 'A2'), valueInputOption: 'RAW',
      requestBody: { values: rows.map(o => toRow(tab, o)) },
    });
  }
}

export async function appendKids(s, key, rows) {
  if (!rows.length) return;
  const tab = KTABS[key];
  await s.spreadsheets.values.append({
    spreadsheetId: SHEET, range: rng(tab.title, 'A:A'), valueInputOption: 'RAW', insertDataOption: 'INSERT_ROWS',
    requestBody: { values: rows.map(o => toRow(tab, o)) },
  });
}

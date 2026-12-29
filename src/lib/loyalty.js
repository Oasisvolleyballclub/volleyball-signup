// Social games loyalty card: every 16th game is free (15 paid games earn 1 free).
// Stamps expire 6 months after the game, so the 15 paid games must fall within 6 months.
// A full card earns a free game and starts a new card; an earned free game does not expire.
// A stamp = a paid social game played from LOYALTY_START (amount > 0, paid Yes/Cash,
// not a no-show, not waitlist, not as host, date before today).
// A free game used = a sign-up from LOYALTY_START with amount 0, paid Yes, not as host
// (future sign-ups count too, so a free game can't be claimed twice).
export const LOYALTY_START = '2027-01-01';
export const PER_FREE = 15; // 15 paid games earn 1 free game (the 16th)
export const STAMP_MONTHS = 6;
const minusMonths = (iso, n) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() - n); return d.toISOString().slice(0, 10); };

const MON = { jan:0,feb:1,mar:2,apr:3,may:4,jun:5,jul:6,aug:7,sep:8,sept:8,oct:9,nov:10,dec:11 };
export function normDate(v) {
  const s = String(v ?? '').trim();
  if (!s) return '';
  const pad = n => String(n).padStart(2, '0');
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return `${m[1]}-${pad(m[2])}-${pad(m[3])}`;
  m = s.match(/^(\d{1,2})[\s-]+([A-Za-z]{3,4})[a-z]*[\s-]+(\d{4})$/);
  if (m) { const mo = MON[m[2].toLowerCase()]; if (mo !== undefined) return `${m[3]}-${pad(mo + 1)}-${pad(m[1])}`; }
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m) return `${m[3]}-${pad(m[2])}-${pad(m[1])}`;
  if (/^\d{5}(\.\d+)?$/.test(s)) {
    const d = new Date(Date.UTC(1899, 11, 30) + Math.floor(Number(s)) * 86400000);
    return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
  }
  return s;
}
const todayUAE = () => new Date(Date.now() + 4 * 3600 * 1000).toISOString().slice(0, 10);
const key = n => String(n || '').trim().toLowerCase().replace(/\s+/g, ' ');

// rows: Sessions-style rows starting at column B: [Date, Amount, Paid, Name, Type, Rating, Status, Attended, Host]
export function countCard(rows, name, today = todayUAE()) {
  const who = key(name);
  let paid = 0, used = 0; const dates = [];
  for (const r of rows) {
    if (key(r[3]) !== who) continue;
    const d = normDate(r[0]);
    if (!d || d < LOYALTY_START) continue;
    if ((r[8] || '').trim() === 'Yes') continue;            // host
    if ((r[4] || '').trim() === 'Waitlist') continue;
    const amount = Number(String(r[1] ?? '').replace(/[^\d.]/g, '')) || 0;
    const p = (r[2] || '').trim();
    if (amount === 0 && p === 'Yes') { used++; continue; }   // a free game
    if (amount > 0 && (p === 'Yes' || p === 'Cash') && (r[7] || '').trim() !== 'No' && d < today) { paid++; dates.push(d); }
  }
  // Fill cards in date order; stamps older than 6 months (from the latest game) fall off.
  dates.sort();
  let card = [], earned = 0;
  for (const d of dates) {
    const cut = minusMonths(d, STAMP_MONTHS);
    card = card.filter(x => x > cut); card.push(d);
    if (card.length === PER_FREE) { earned++; card = []; }
  }
  const cutNow = minusMonths(today, STAMP_MONTHS);
  card = card.filter(x => x > cutNow);
  // When the oldest stamp on the card expires (so the player can see the clock)
  const nextExpiry = card.length ? (() => { const d = new Date(card[0] + 'T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() + STAMP_MONTHS); return d.toISOString().slice(0, 10); })() : null;
  return { stamps: card.length, perFree: PER_FREE, months: STAMP_MONTHS, nextExpiry, available: Math.max(0, earned - used), paid, used, start: LOYALTY_START };
}

// Sign-ups from the Sessions tab and every Archive_ tab.
export async function readSignupRows(s, sheet) {
  const meta = await s.spreadsheets.get({ spreadsheetId: sheet, fields: 'sheets.properties.title' });
  const tabs = (meta.data.sheets || []).map(x => x.properties.title)
    .filter(t => t === 'Sessions' || t.startsWith('Archive_'));
  const r = await s.spreadsheets.values.batchGet({ spreadsheetId: sheet, ranges: tabs.map(t => `'${t}'!B:J`) });
  return (r.data.valueRanges || []).flatMap(v => (v.values || []).slice(2));
}

export async function loyaltyFor(s, sheet, name) {
  return countCard(await readSignupRows(s, sheet), name);
}

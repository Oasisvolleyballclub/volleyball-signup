// Kids & youth money: term fees (with prorating for late joiners), payments and costs.
// Pure functions (no Google / React) so they work on the server and in the browser.

const DAY_KEYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const wd = iso => new Date(iso + 'T00:00:00Z').getUTCDay();
const add = (iso, n) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const n = v => (v === '' || v === null || v === undefined || isNaN(Number(v)) ? 0 : Number(v));

export const PLANS = ['Twice a week', 'Once a week', 'ECA'];
export const PAY_METHODS = ['Aani', 'Bank transfer', 'Cash', 'ISM payout'];

export function groupDays(g) {
  return String(g?.days || '').split(/[,\s/&]+/).map(x => DAY_KEYS.findIndex(k => x.toLowerCase().startsWith(k.toLowerCase()))).filter(i => i >= 0);
}

/** Number of training days for a group between two dates (inclusive). onlyDay limits it to one weekday. */
export function countMeetings(g, from, to, onlyDay) {
  const days = onlyDay !== undefined && onlyDay !== '' && onlyDay !== null ? [Number(onlyDay)] : groupDays(g);
  if (!from || !to || from > to || !days.length) return 0;
  let c = 0;
  for (let d = from; d <= to; d = add(d, 1)) if (days.includes(wd(d))) c++;
  return c;
}

/**
 * Suggested fee for a child.
 * Full term = the term's set number of sessions (e.g. 24 twice a week, 12 once a week).
 * Joining late = the same share of sessions as the share of training days left, rounded,
 * so allowances like Eid are scaled fairly.
 */
export function suggestFee(term, g, plan, day, start) {
  if (!term) return { sessions: 0, rate: 0, amount: 0, full: 0, prorated: false };
  const once = plan === 'Once a week';
  const full = n(once ? term.sessionsOnce : term.sessionsTwice);
  const rate = n(once ? term.rateOnce : term.rateTwice);
  const s = start && start > term.start ? start : term.start;
  const dayIdx = once ? (day === '' || day === undefined ? undefined : Number(day)) : undefined;
  const all = countMeetings(g, term.start, term.end, dayIdx);
  const left = countMeetings(g, s, term.end, dayIdx);
  const sessions = s === term.start || !all ? full : Math.max(0, Math.min(full, Math.round(full * left / all)));
  return { sessions, rate, amount: sessions * rate, full, prorated: sessions < full, left, all };
}

/** Fee + payments per child for a term. */
export function feeStatus(fee, payments) {
  const due = Math.max(0, n(fee?.amount) - n(fee?.discount));
  const paid = payments.reduce((t, p) => t + n(p.amount), 0);
  return { due, paid, balance: due - paid, status: !fee ? 'No fee set' : paid >= due ? 'Paid' : paid > 0 ? 'Part paid' : 'Not paid' };
}

/** A group's sessions that were held (someone marked present, not cancelled), with their cost. */
export function heldSessions(data, g) {
  const cancelled = new Set((data.sessions || []).filter(s => s.groupId === g.id && s.status === 'Cancelled').map(s => s.date));
  const dates = [...new Set((data.attendance || []).filter(a => a.groupId === g.id).map(a => a.date))].filter(d => !cancelled.has(d)).sort();
  const cost = n(g.coachCost) + n(g.hallCost);
  return dates.map(date => ({ date, cost }));
}

/** Everything the Money section needs from Kids: payments in, session costs out, still owed. */
export function kidsMoney(data, today) {
  const payments = (data.payments || []).filter(p => p.date && p.date <= today).map(p => ({ date: p.date, amount: n(p.amount) }));
  const sessions = (data.groups || []).flatMap(g => heldSessions(data, g)).filter(s => s.date <= today && s.cost);
  let owed = 0;
  // Only children still in a group count. Someone removed (marked Left, or deleted from the sheet) no longer owes.
  const current = new Set((data.players || []).filter(p => p.status !== 'Left').map(p => p.id));
  for (const f of data.fees || []) {
    if (!current.has(f.playerId)) continue;
    const st = feeStatus(f, (data.payments || []).filter(p => p.playerId === f.playerId && p.termId === f.termId));
    if (st.balance > 0) owed += st.balance;
  }
  return { payments, sessions, owed };
}

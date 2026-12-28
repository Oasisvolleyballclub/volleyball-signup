// Payments per player across social games, women's training and kids. Pure functions (no Google / React).
// Uses the same rules as the Money tab, so the totals owed match the dashboard.
import { APP_GAMES_FROM, MONEY_START } from './money';
import { nameKey } from './training';
import { feeStatus } from './kids';

const n = v => Number(v) || 0;

export function buildLedger({ signups, gameMoney, players, kids, today, showChildren }) {
  const rows = [];
  const push = r => rows.push({ due: 0, paid: 0, owed: 0, early: 0, method: '', ...r });

  // Social games: one line per person per game. Sign-ups before APP_GAMES_FROM are the old records:
  // an unpaid one goes in `early`, not in `owed`, so the total owed still matches the Money tab.
  const off = new Set((gameMoney || []).filter(g => String(g.cancelled || '').toUpperCase() === 'Y').map(g => g.date));
  const seen = new Set();
  for (const r of signups || []) {
    if (!r.name || r.date < MONEY_START || r.date > today || off.has(r.date) || /^waitlist$/i.test(r.type)) continue;
    const k = r.date + '|' + nameKey(r.name);
    if (seen.has(k)) continue;
    seen.add(k);
    const paid = String(r.paid || '').toLowerCase(), here = String(r.attended || 'Yes').toLowerCase() !== 'no';
    const base = { area: 'Social games', date: r.date, who: r.name, what: 'Social game' };
    if (String(r.host || '').toLowerCase() === 'yes') { push({ ...base, status: 'Host, plays free' }); continue; }
    const due = n(r.amount);
    if (paid === 'yes' || (paid === 'cash' && here)) push({ ...base, due, paid: due, method: paid === 'cash' ? 'Cash' : '', status: 'Paid' });
    else if (paid === 'cash') push({ ...base, status: 'Cash, did not come' });
    else if (r.date < APP_GAMES_FROM) push({ ...base, due, early: due, status: 'Not marked as paid' });
    else push({ ...base, due, owed: due, status: here ? 'Not paid' : 'Not paid, did not come' });
  }

  // Women's team: payments received, plus one line for any balance still owed
  for (const p of players || []) {
    for (const y of p.payments) push({ area: "Women's team", date: y.date, who: p.name, what: /^package/.test(y.forWhat || '') ? 'Package' : /^session/.test(y.forWhat || '') ? 'Single session' : 'Balance', paid: n(y.amount), method: y.method, status: 'Paid' });
    if (p.balance > 0) push({ area: "Women's team", date: today, who: p.name, what: 'Balance today', due: p.balance, owed: p.balance, status: 'Not paid' });
  }

  // Kids and youth. Children's names only go to an admin; others see the group.
  if (kids) {
    const group = id => kids.groups.find(g => g.id === id)?.name || 'Kids';
    const child = p => (showChildren && p ? p.name : group(p?.groupId) + ' (names hidden)');
    const find = id => kids.players.find(p => p.id === id);
    for (const y of kids.payments) {
      const p = find(y.playerId);
      push({ area: 'Kids & youth', date: y.date, who: p ? child(p) : group(y.groupId) + ' (school payout)', what: kids.terms.find(t => t.id === y.termId)?.name || 'Fee', paid: n(y.amount), method: y.method, status: 'Paid' });
    }
    for (const f of kids.fees) {
      const p = find(f.playerId);
      if (!p || p.status === 'Left') continue;
      const st = feeStatus(f, kids.payments.filter(y => y.playerId === f.playerId && y.termId === f.termId));
      if (st.balance > 0) push({ area: 'Kids & youth', date: today, who: child(p), what: (kids.terms.find(t => t.id === f.termId)?.name || 'Fee') + ' balance', due: st.balance, owed: st.balance, status: st.status });
    }
  }
  return rows.sort((a, b) => b.date.localeCompare(a.date) || a.who.localeCompare(b.who));
}

/** One line per person: paid in each area, owed, and early games never marked as paid. */
export function byPlayer(rows) {
  const m = new Map();
  for (const r of rows) {
    const k = nameKey(r.who);
    if (!m.has(k)) m.set(k, { who: r.who, areas: {}, paid: 0, owed: 0, early: 0, last: '' });
    const x = m.get(k);
    x.areas[r.area] = (x.areas[r.area] || 0) + r.paid;
    x.paid += r.paid; x.owed += r.owed; x.early += r.early;
    if (r.paid && r.date > x.last) x.last = r.date;
  }
  return [...m.values()].sort((a, b) => b.owed - a.owed || b.early - a.early || b.paid - a.paid || a.who.localeCompare(b.who));
}

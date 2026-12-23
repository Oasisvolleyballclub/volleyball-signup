// Club money — social games, ladies' training and other expenses.
// Pure functions (no Google / React) so they work on server and client.
import { weekday, addMonths, SEASON_END, nameKey } from './training';

export const MONEY_START = '2026-06-01';      // first month shown in the money pages
// Games before this date come only from the 'Game Money' tab (imported from the old
// tracker, where the counts were checked by hand). From this date the app counts them.
export const APP_GAMES_FROM = '2026-11-30';
export const SEASON_START = '2026-09-01';
export const GAME_COST_PER_COURT = { 1: 360, 5: 352 }; // Monday, Friday
export const DEFAULT_COURT_COST = 360;
export const EXPENSE_CATEGORIES = [
  'Tournaments & leagues', 'Fees & licences', 'Equipment', 'Jerseys & merch', 'Events', 'Marketing', 'Court hire', 'Other',
];

const num = v => (v === '' || v === null || v === undefined || isNaN(Number(v)) ? null : Number(v));

export function defaultGameCost(date, courts = 1) {
  const per = GAME_COST_PER_COURT[weekday(date)] ?? DEFAULT_COURT_COST;
  return Math.round(per * (num(courts) || 1));
}

/**
 * Build the per-game list.
 * signups: rows from Sessions/Archive [{ date, amount, paid, name, type, attended, host }]
 * settings: rows from 'Game Money' tab [{ date, courts, costOverride, incomeOverride, playersOverride, notes }]
 */
export function buildGames(signups, settings, today) {
  const byDate = new Map();
  const get = d => {
    if (!byDate.has(d)) byDate.set(d, { date: d, people: new Map(), hosts: [] });
    return byDate.get(d);
  };
  for (const r of signups) {
    if (!r.date || r.date < APP_GAMES_FROM || !r.name) continue;
    if (String(r.type).toLowerCase() === 'waitlist') continue;
    const g = get(r.date);
    const k = nameKey(r.name);
    if (g.people.has(k)) continue; // ignore duplicate rows for the same person
    const paid = String(r.paid || '').toLowerCase();
    const attended = String(r.attended || 'Yes').toLowerCase() !== 'no';
    const host = String(r.host || '').toLowerCase() === 'yes';
    const amount = num(r.amount) ?? 0;
    const collected = host ? 0 : (paid === 'yes' || (paid === 'cash' && attended)) ? amount : 0;
    const owing = host ? 0 : collected ? 0 : (paid === 'no' || paid === '' ? amount : 0);
    const noShowCash = !host && paid === 'cash' && !attended;
    g.people.set(k, { name: r.name, collected, owing, noShowCash, host, attended });
    if (host) g.hosts.push(r.name);
  }
  const set = new Map((settings || []).filter(s => s.date).map(s => [s.date, s]));
  for (const d of set.keys()) if (d >= MONEY_START) get(d);

  return [...byDate.values()].map(g => {
    const s = set.get(g.date) || {};
    const people = [...g.people.values()];
    const appIncome = people.reduce((t, p) => t + p.collected, 0);
    const appPaying = people.filter(p => p.collected > 0).length;
    const courts = num(s.courts) || 1;
    const income = num(s.incomeOverride) ?? appIncome;
    const paying = num(s.playersOverride) ?? appPaying;
    const cost = num(s.costOverride) ?? defaultGameCost(g.date, courts);
    const upcoming = g.date > today;
    // Cancelled: still listed, but no money in or out
    if (String(s.cancelled || '').toUpperCase() === 'Y') return {
      date: g.date, upcoming, cancelled: true, courts, income: 0, paying: 0, cost: 0, net: 0,
      costIsDefault: num(s.costOverride) === null, incomeFromApp: true,
      players: people.filter(p => !p.host).length, hosts: g.hosts, unpaid: [], unpaidAmount: 0, noShowCash: [],
      notes: s.notes || '', defaultCost: defaultGameCost(g.date, courts),
    };
    return {
      date: g.date, upcoming, courts, income, paying, cost, net: income - cost,
      costIsDefault: num(s.costOverride) === null, incomeFromApp: num(s.incomeOverride) === null,
      players: people.filter(p => !p.host).length, hosts: g.hosts,
      unpaid: people.filter(p => p.owing > 0).map(p => p.name),
      unpaidAmount: people.reduce((t, p) => t + p.owing, 0),
      noShowCash: people.filter(p => p.noShowCash).map(p => p.name),
      notes: s.notes || '', defaultCost: defaultGameCost(g.date, courts),
    };
  }).sort((a, b) => b.date.localeCompare(a.date));
}

const monthOf = d => d.slice(0, 7);

/**
 * Totals for a period. Only things dated on/before today count as money in/out;
 * upcoming games are listed separately.
 * training = { payments:[{date,amount}], sessions:[{date,cost}], owed, credits, prepaidSessionsLeft }
 */
export function summarise({ games, training, kids, expenses, from, to, today }) {
  const inRange = d => d && d >= from && d <= to && d <= today;
  const g = games.filter(x => inRange(x.date));
  const tp = (training.payments || []).filter(p => inRange(p.date));
  const ts = (training.sessions || []).filter(s => inRange(s.date) && s.cost);
  const ex = (expenses || []).filter(e => inRange(e.date));
  const kp = ((kids && kids.payments) || []).filter(p => inRange(p.date));
  const ks = ((kids && kids.sessions) || []).filter(s => inRange(s.date) && s.cost);

  const social = { in: sum(g, 'income'), out: sum(g, 'cost'), games: g.length, players: sum(g, 'paying') };
  social.net = social.in - social.out;
  const train = { in: sum(tp, 'amount'), out: sum(ts, 'cost'), sessions: ts.length };
  train.net = train.in - train.out;
  const kid = { in: sum(kp, 'amount'), out: sum(ks, 'cost'), sessions: ks.length };
  kid.net = kid.in - kid.out;
  const other = { out: sum(ex, 'amount'), count: ex.length };
  const byCategory = {};
  for (const e of ex) byCategory[e.category || 'Other'] = (byCategory[e.category || 'Other'] || 0) + (num(e.amount) || 0);

  const moneyIn = social.in + train.in + kid.in;
  const moneyOut = social.out + train.out + kid.out + other.out;

  // Month by month
  const months = [];
  let m = from.slice(0, 7);
  const last = (to < today ? to : today).slice(0, 7);
  while (m <= last) {
    const inM = d => d && monthOf(d) === m;
    const row = {
      month: m,
      socialIn: sum(g.filter(x => inM(x.date)), 'income'), socialOut: sum(g.filter(x => inM(x.date)), 'cost'),
      trainIn: sum(tp.filter(x => inM(x.date)), 'amount'), trainOut: sum(ts.filter(x => inM(x.date)), 'cost'),
      otherOut: sum(ex.filter(x => inM(x.date)), 'amount'),
      kidsIn: sum(kp.filter(x => inM(x.date)), 'amount'), kidsOut: sum(ks.filter(x => inM(x.date)), 'cost'),
    };
    row.in = row.socialIn + row.trainIn + row.kidsIn; row.out = row.socialOut + row.trainOut + row.kidsOut + row.otherOut; row.net = row.in - row.out;
    months.push(row);
    m = addMonths(m + '-01', 1).slice(0, 7);
  }

  const unpaidGames = g.filter(x => x.unpaidAmount > 0);
  return {
    from, to, social, train, kids: kid, other, byCategory, moneyIn, moneyOut, net: moneyIn - moneyOut, months,
    owedKids: (kids && kids.owed) || 0,
    owedTraining: training.owed || 0, creditsTraining: training.credits || 0,
    prepaidSessionsLeft: training.prepaidSessionsLeft || 0,
    unpaidSocial: unpaidGames.reduce((t, x) => t + x.unpaidAmount, 0), unpaidGames,
  };
}

// Rough end-of-season estimate from the regular activity (games + training) of the
// last 3 complete months. One-off expenses aren't projected — they're unpredictable.
export function projectSeason(seasonSummary, today) {
  const full = seasonSummary.months.filter(r => r.month < today.slice(0, 7));
  const recent = full.slice(-3);
  if (!recent.length) return null;
  const avg = recent.reduce((t, r) => t + (r.socialIn - r.socialOut + r.trainIn - r.trainOut + (r.kidsIn || 0) - (r.kidsOut || 0)), 0) / recent.length;
  // whole months after this one, up to May, plus half of June (season ends 15 June)
  let monthsLeft = 0, m = addMonths(today.slice(0, 7) + '-01', 1).slice(0, 7);
  while (m < SEASON_END.slice(0, 7)) { monthsLeft++; m = addMonths(m + '-01', 1).slice(0, 7); }
  monthsLeft += 0.5;
  return { avgMonthlyNet: Math.round(avg), monthsLeft, projected: Math.round(seasonSummary.net + avg * monthsLeft) };
}

function sum(arr, key) { return arr.reduce((t, x) => t + (num(x[key]) || 0), 0); }

// Weekly agenda: recurring activities turned into dated sessions, plus what happened on past dates.
// Pure functions (no Google / React) so they work on server and client.
import { addDays, weekday, nameKey } from './training';

export const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const PLAN_TYPES = [['Social', 'Social game'], ['Ladies', "Women's team"], ['ASA', 'After-school activity'], ['Academy', 'Youth club'], ['Other', 'Camp or other']];
export const TRAVEL_MIN = 45; // minutes a coach needs between two venues
const n = v => Number(v) || 0;

/** Every day an event covers (at most a year). */
export function spanDays(e) {
  const out = [], end = e.end && e.end > e.date ? e.end : e.date;
  for (let d = e.date; d <= end && out.length < 366; d = addDays(d, 1)) out.push(d);
  return out;
}

export const isTime = t => /^([01]\d|2[0-3]):[0-5]\d$/.test(t || '');
export const mins = t => (isTime(t) ? Number(t.slice(0, 2)) * 60 + Number(t.slice(3)) : null);
export const planDays = p => String(p.days || '').split(',').map(d => DAYS.indexOf(d.trim())).filter(d => d >= 0);
export const names = coach => String(coach || '').split(/,|&|\band\b/).map(x => x.trim()).filter(Boolean);

/**
 * Sessions from the plan between two dates (inclusive).
 * plan: [{ id, title, type, days, start, end, venue, coach, coachOk, fee, from, to, status, perNight, players, breaks, notes }]
 *   status 'Goal' = a target from the KPI plan, anything else = already secured
 *   breaks 'Y' = also runs in school breaks (then marked to confirm)
 * changes: one date of one activity [{ id, planId, date, start, end, venue, coach, off }]
 */
export function expandPlan({ plan = [], changes = [], events = [], from, to }) {
  const free = new Set(events.filter(e => e.type === 'Holiday').flatMap(spanDays));
  const ramadan = new Set(events.filter(e => /ramadan/i.test(e.title)).flatMap(spanDays));
  const change = new Map(changes.map(c => [c.planId + '|' + c.date, c]));
  const out = [];
  for (const p of plan) {
    const days = planDays(p);
    let d = p.from && p.from > from ? p.from : from;
    const last = p.to && p.to < to ? p.to : to;
    for (; d <= last; d = addDays(d, 1)) {
      if (!days.includes(weekday(d))) continue;
      const c = change.get(p.id + '|' + d);
      if (c?.off === 'Y') continue;
      if (free.has(d) && p.breaks !== 'Y' && !c) continue;
      const why = c ? '' : ramadan.has(d) ? 'Ramadan: check the time, or whether it runs' : free.has(d) && p.type !== 'Other' ? 'School break: check that it runs' : '';
      out.push({
        key: p.id + d, planId: p.id, date: d, type: p.type, goal: p.status === 'Goal', title: p.title,
        start: c?.start || p.start, end: c?.end || p.end, venue: c?.venue || p.venue,
        coach: c?.coach || p.coach, coachOk: c?.coach ? true : p.coachOk === 'Y', fee: p.fee,
        perNight: p.perNight, players: p.players, notes: p.notes, confirm: why, changeId: c?.id || '',
      });
    }
  }
  return out;
}

/** What happened up to today: games, women's nights and kids sessions, with money where it is recorded. */
export function pastSessions({ games = [], signups = [], training, kidsSessions = [], plan = [], today }) {
  const usual = (type, date) => plan.find(p => p.type === type && p.status !== 'Goal' && planDays(p).includes(weekday(date)));
  const base = (type, date) => { const u = usual(type, date); return { type, date, key: type + date, past: true, now: date === today, start: u?.start || '20:00', end: u?.end || '22:00', venue: u?.venue || '', usual: !!u }; };
  const out = [];

  const byDate = new Map();
  for (const r of signups) {
    if (!r.name || r.date > today || /^waitlist$/i.test(r.type)) continue;
    if (!byDate.has(r.date)) byDate.set(r.date, new Map());
    byDate.get(r.date).set(nameKey(r.name), r);
  }
  const people = d => [...(byDate.get(d)?.values() || [])];
  const isHost = r => /^yes$/i.test(r.host);
  const fee = list => { const c = {}; list.filter(r => !isHost(r) && n(r.amount)).forEach(r => { c[r.amount] = (c[r.amount] || 0) + 1; }); return Object.entries(c).sort((a, b) => b[1] - a[1])[0]?.[0] || ''; };
  const social = date => ({ ...base('Social', date), title: 'Social game', coach: people(date).filter(isHost).map(r => r.name).join(', ') || (date === today && usual('Social', date)?.coach) || '', coachOk: true, fee: fee(people(date)), link: 'finances/games/' + date });
  for (const g of games) if (g.date <= today && !g.cancelled) out.push({ ...social(g.date), count: g.paying, income: g.income, cost: g.cost, net: g.net });
  // Early games that only have sign-ups. Fewer than 5 names is more likely a wrong date than a game.
  const known = new Set(games.map(g => g.date));
  for (const [date, m] of byDate) if (!known.has(date) && m.size >= 5) out.push({ ...social(date), count: m.size, link: '' });

  // Women's income is paid by package, so each night gets an average share per player
  const held = (training?.sessions || []).filter(x => x.held && x.date <= today);
  const paid = (training?.payments || []).filter(p => p.date <= today).reduce((t, p) => t + n(p.amount), 0);
  const share = paid / (held.reduce((t, x) => t + x.count, 0) || 1);
  for (const x of held) out.push({ ...base('Ladies', x.date), title: "Women's team training", coach: usual('Ladies', x.date)?.coach || '', coachUsual: true, coachOk: true, count: x.count, income: share * x.count, cost: x.cost, net: share * x.count - x.cost, about: true, link: 'finances/training/' + x.date });
  for (const x of kidsSessions) if (x.date <= today) out.push({ ...base(x.type, x.date), ...x, key: x.title + x.date, past: true, link: 'finances/training/' + x.date });
  return out;
}

/** Side-by-side columns for sessions that overlap, as calendar apps do. */
export function placeDay(list) {
  const items = [...list].sort((a, b) => mins(a.start) - mins(b.start) || mins(b.end) - mins(a.end));
  const out = [];
  let group = [], until = -1;
  const flush = () => { const cols = Math.max(0, ...group.map(g => g.col)) + 1; group.forEach(g => out.push({ ...g, cols })); group = []; };
  for (const it of items) {
    if (mins(it.start) >= until) { flush(); until = -1; }
    const busy = new Set(group.filter(g => mins(g.item.end) > mins(it.start)).map(g => g.col));
    let col = 0; while (busy.has(col)) col++;
    group.push({ item: it, col });
    until = Math.max(until, mins(it.end));
  }
  flush();
  return out;
}

/** A coach booked twice at once, or without time to travel between two venues. */
export function findClashes(items) {
  const by = new Map();
  for (const it of items) for (const c of names(it.coach)) { const k = c + '|' + it.date; if (!by.has(k)) by.set(k, []); by.get(k).push(it); }
  const out = [];
  for (const [k, list] of by) {
    const s = list.filter(x => mins(x.start) !== null && mins(x.end) !== null).sort((a, b) => mins(a.start) - mins(b.start));
    for (let i = 0; i < s.length; i++) for (let j = i + 1; j < s.length; j++) {
      const gap = mins(s[j].start) - mins(s[i].end);
      if (gap < 0) out.push({ coach: k.split('|')[0], a: s[i], b: s[j], why: 'at the same time' });
      else if (gap < TRAVEL_MIN && s[i].venue !== s[j].venue) out.push({ coach: k.split('|')[0], a: s[i], b: s[j], why: `only ${gap} minutes to change venue` });
    }
  }
  return out;
}

export const hours = it => Math.max(0, (mins(it.end) - mins(it.start)) / 60) || 0;

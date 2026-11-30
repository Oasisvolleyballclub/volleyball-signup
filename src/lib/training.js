// Ladies' training — shared rules and balance calculations.
// Pure functions only (no Google / React), so they can run on server or client.

export const SEASON_END = '2027-06-15';
export const DEFAULT_RATE = 100;      // single session price (AED)
export const HOST_CREDIT = 50;        // credit per social game hosted (AED)
export const LOW_SESSIONS = 1;        // warn when this many (or fewer) sessions left
export const EXPIRY_WARN_DAYS = 7;    // warn when package expires within this many days

// Package types. validWeeks / validMonths / untilSeasonEnd decide the expiry date.
export const PACKAGES = [
  { key: '6',  label: '6 sessions',  sessions: 6,  price: 500,  validWeeks: 6 },
  { key: '15', label: '15 sessions', sessions: 15, price: 1000, validMonths: 3 },
  { key: '30', label: '30 sessions', sessions: 30, price: 1600, untilSeasonEnd: true },
];

// Default court + coach cost per training night, by weekday (0 = Sunday).
export const DEFAULT_COSTS = { 2: 800, 4: 750 };

export const TRAINING_DAYS = [2, 4]; // Tuesday, Thursday

const pad = n => String(n).padStart(2, '0');

export function isoToday() {
  // Today's date in Abu Dhabi (UTC+4), as YYYY-MM-DD
  const d = new Date(Date.now() + 4 * 3600 * 1000);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

export function addDays(iso, n) {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + n));
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
}

export function addMonths(iso, n) {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1 + n, 1));
  const last = new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + 1, 0)).getUTCDate();
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(Math.min(d, last))}`;
}

export function weekday(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function daysBetween(a, b) {
  const t = s => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d); };
  return Math.round((t(b) - t(a)) / 86400000);
}

export function packageType(keyOrLabel) {
  const s = String(keyOrLabel || '').toLowerCase().trim();
  return PACKAGES.find(p => p.key === s || p.label.toLowerCase() === s || s.startsWith(p.key + ' '));
}

// Expiry date for a package bought/started on `start`. Never later than season end.
export function packageValidUntil(type, start) {
  const p = packageType(type);
  if (!p || !start) return '';
  let end;
  if (p.untilSeasonEnd) end = SEASON_END;
  else if (p.validWeeks) end = addDays(start, p.validWeeks * 7);
  else if (p.validMonths) end = addMonths(start, p.validMonths);
  return end > SEASON_END ? SEASON_END : end;
}

export function sessionCost(date, override) {
  if (override !== '' && override !== null && override !== undefined && !isNaN(Number(override))) return Number(override);
  return DEFAULT_COSTS[weekday(date)] ?? 0;
}

// Name key: case-, space- and accent-insensitive ("Inès" === "ines")
export function nameKey(s) {
  return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

const truthy = v => ['y', 'yes', 'true', '1'].includes(String(v ?? '').toLowerCase().trim());

/**
 * Work out everything from the raw tables.
 * data = { players, sessions, attendance, packages, payments, hostGames }
 *  players:    [{ name, rate, free, active, notes }]
 *  sessions:   [{ date, status, costOverride, notes }]   (status: '' | 'Cancelled')
 *  attendance: [{ date, player, trial }]
 *  packages:   [{ id, player, type, sessions, price, start, validUntil, notes }]
 *  payments:   [{ id, date, player, amount, method, forWhat, notes }]
 *  hostGames:  [{ date, player }]   one row per social game hosted
 */
export function computeTraining(data, today = isoToday()) {
  const players = (data.players || []).filter(p => p.name);
  const byKey = new Map(players.map(p => [nameKey(p.name), p]));
  const keyOf = name => {
    const k = nameKey(name);
    if (byKey.has(k)) return k;
    // first-name fallback when unique ("Judith" → "Judith Nuwahereza")
    const hits = [...byKey.keys()].filter(x => x.split(' ')[0] === k.split(' ')[0]);
    return hits.length === 1 ? hits[0] : k;
  };

  const summary = new Map();
  const get = k => {
    if (!summary.has(k)) {
      const p = byKey.get(k) || { name: k, rate: '', free: '', active: 'N', notes: '', unknown: true };
      summary.set(k, {
        name: p.name, rate: p.rate === '' || p.rate === undefined ? DEFAULT_RATE : Number(p.rate),
        free: truthy(p.free), active: p.active === undefined || p.active === '' ? true : truthy(p.active),
        notes: p.notes || '', unknown: !!p.unknown,
        attended: [], packages: [], payments: [], hostCredits: [],
        charges: 0, paid: 0, credit: 0, balance: 0, sessionsLeft: 0, activePackage: null, flags: [],
      });
    }
    return summary.get(k);
  };
  players.forEach(p => get(nameKey(p.name)));

  // Sessions: union of explicit session rows and attendance dates
  const sessMap = new Map();
  for (const s of data.sessions || []) if (s.date) sessMap.set(s.date, { ...s });
  for (const a of data.attendance || []) if (a.date && !sessMap.has(a.date)) sessMap.set(a.date, { date: a.date, status: '', costOverride: '', notes: '' });

  const cancelled = new Set([...sessMap.values()].filter(s => String(s.status).toLowerCase() === 'cancelled').map(s => s.date));

  // Packages per player, oldest first
  for (const pk of data.packages || []) {
    if (!pk.player) continue;
    const t = packageType(pk.type);
    const sessions = Number(pk.sessions) || t?.sessions || 0;
    const price = pk.price === '' || pk.price === undefined ? (t?.price || 0) : Number(pk.price);
    const validUntil = pk.validUntil || packageValidUntil(pk.type, pk.start);
    get(keyOf(pk.player)).packages.push({ ...pk, sessions, price, validUntil, used: 0, usedDates: [] });
  }

  // Attendance, chronological, allocated to packages
  const att = (data.attendance || []).filter(a => a.date && a.player && !cancelled.has(a.date))
    .sort((a, b) => a.date.localeCompare(b.date));
  const paidSessions = new Set(); // "key|date" with a single-session payment
  for (const p of data.payments || []) {
    const m = String(p.forWhat || '').match(/^session (\d{4}-\d{2}-\d{2})$/);
    if (m) paidSessions.add(keyOf(p.player) + '|' + m[1]);
  }

  for (const a of att) {
    const k = keyOf(a.player);
    const s = get(k);
    const rec = { date: a.date, trial: truthy(a.trial), coveredBy: null, charge: 0, paidOnNight: paidSessions.has(k + '|' + a.date) };
    if (rec.trial) rec.coveredBy = 'Free trial';
    else if (s.free) rec.coveredBy = 'Free';
    else {
      const pk = s.packages
        .filter(p => p.start <= a.date && a.date <= p.validUntil && p.used < p.sessions)
        .sort((x, y) => x.validUntil.localeCompare(y.validUntil) || x.start.localeCompare(y.start))[0];
      if (pk) { pk.used++; pk.usedDates.push(a.date); rec.coveredBy = pk.id || pk.type; }
      else rec.charge = s.rate;
    }
    s.attended.push(rec);
  }

  for (const p of data.payments || []) {
    if (!p.player) continue;
    get(keyOf(p.player)).payments.push(p);
  }
  for (const h of data.hostGames || []) {
    const k = keyOf(h.player);
    if (summary.has(k) && !summary.get(k).unknown) summary.get(k).hostCredits.push(h.date);
  }

  // Totals + flags
  for (const s of summary.values()) {
    const pkgCharges = s.packages.reduce((t, p) => t + p.price, 0);
    const sessCharges = s.attended.reduce((t, a) => t + a.charge, 0);
    s.charges = pkgCharges + sessCharges;
    s.paid = s.payments.reduce((t, p) => t + (Number(p.amount) || 0), 0);
    s.credit = s.hostCredits.length * HOST_CREDIT;
    s.balance = s.charges - s.paid - s.credit;       // > 0 owes the club, < 0 club owes / credit
    s.unpaidSessions = s.attended.filter(a => a.charge > 0 && !a.paidOnNight).map(a => a.date);

    for (const p of s.packages) {
      p.left = Math.max(0, p.sessions - p.used);
      p.status = p.left === 0 ? 'Used up' : (today > p.validUntil ? 'Expired' : (today < p.start ? 'Not started' : 'Active'));
    }
    const active = s.packages.filter(p => p.status === 'Active' || p.status === 'Not started')
      .sort((x, y) => x.validUntil.localeCompare(y.validUntil));
    s.activePackage = active[0] || null;
    s.sessionsLeft = active.reduce((t, p) => t + p.left, 0);
    s.lastSeen = s.attended.length ? s.attended[s.attended.length - 1].date : '';

    if (s.balance > 0) s.flags.push('owes');
    if (s.active && !s.free && active.length) {
      if (s.sessionsLeft <= LOW_SESSIONS) s.flags.push('low');
      if (daysBetween(today, s.activePackage.validUntil) <= EXPIRY_WARN_DAYS) s.flags.push('expiring');
    }
    const hadPackage = s.packages.length > 0;
    if (s.active && !s.free && hadPackage && !active.length) s.flags.push('no package');
  }

  // Session list with headcount and cost
  const sessions = [...sessMap.values()].sort((a, b) => b.date.localeCompare(a.date)).map(s => {
    const isCancelled = cancelled.has(s.date);
    const count = att.filter(a => a.date === s.date).length;
    const held = !isCancelled && count > 0;
    return { ...s, cancelled: isCancelled, count, held, cost: held ? sessionCost(s.date, s.costOverride) : 0,
      defaultCost: sessionCost(s.date, '') };
  });

  const list = [...summary.values()].sort((a, b) => a.name.localeCompare(b.name));
  const moneyIn = (data.payments || []).reduce((t, p) => t + (Number(p.amount) || 0), 0);
  const costs = sessions.reduce((t, s) => t + s.cost, 0);
  const totals = {
    moneyIn, costs, net: moneyIn - costs,
    owed: list.filter(s => s.balance > 0).reduce((t, s) => t + s.balance, 0),
    credits: list.filter(s => s.balance < 0).reduce((t, s) => t - s.balance, 0),
    sessionsHeld: sessions.filter(s => s.held).length,
    prepaidSessionsLeft: list.reduce((t, s) => t + s.sessionsLeft, 0),
  };
  return { players: list, sessions, totals };
}

// Next (or today's) training date on/after `from`
export function nextTrainingDate(from = isoToday()) {
  let d = from;
  for (let i = 0; i < 7; i++) { if (TRAINING_DAYS.includes(weekday(d))) return d; d = addDays(d, 1); }
  return from;
}
// Most recent training date on/before `from`
export function lastTrainingDate(from = isoToday()) {
  let d = from;
  for (let i = 0; i < 7; i++) { if (TRAINING_DAYS.includes(weekday(d))) return d; d = addDays(d, -1); }
  return from;
}

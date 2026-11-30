import { NextResponse } from 'next/server';
import { normDate } from '@/lib/dates';
import { getSheets, ensureTabs as ensureNamedTabs, logActivity, SHEET } from '@/lib/sheets';
import { getMe, can } from '@/lib/auth';
import { computeTraining, nameKey, packageType, packageValidUntil, isoToday } from '@/lib/training';

export const dynamic = 'force-dynamic';

// Social-game host credits after this date are read straight from the Sessions tab.
// Earlier ones were imported from the old financial tracker.
const HOST_AUTO_FROM = '2026-12-01';

const TABS = {
  players:    { title: 'Ladies Players',      cols: ['name', 'rate', 'free', 'active', 'notes'],
                head: ['Name', 'Rate (AED, blank = 100)', 'Free (Y/N)', 'Active (Y/N)', 'Notes'] },
  sessions:   { title: 'Ladies Sessions',     cols: ['date', 'status', 'costOverride', 'notes'],
                head: ['Date', 'Status (blank or Cancelled)', 'Cost Override (AED)', 'Notes'] },
  attendance: { title: 'Ladies Attendance',   cols: ['date', 'player', 'trial', 'recordedAt'],
                head: ['Date', 'Player', 'Free Trial (Y/N)', 'Recorded At'] },
  packages:   { title: 'Ladies Packages',     cols: ['id', 'player', 'type', 'sessions', 'price', 'start', 'validUntil', 'notes'],
                head: ['ID', 'Player', 'Package', 'Sessions', 'Price (AED)', 'Start', 'Valid Until', 'Notes'] },
  payments:   { title: 'Ladies Payments',     cols: ['id', 'date', 'player', 'amount', 'method', 'forWhat', 'notes'],
                head: ['ID', 'Date', 'Player', 'Amount (AED)', 'Method', 'For', 'Notes'] },
  hostGames:  { title: 'Ladies Host Credits', cols: ['date', 'player', 'source'],
                head: ['Date', 'Player', 'Source'] },
};

const rng = (title, a1) => `'${title}'!${a1}`;
const genId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

async function ensureTabs(s) {
  return ensureNamedTabs(s, Object.values(TABS));
}

function toObjects(tab, values) {
  return (values || []).slice(1)
    .filter(r => r.some(c => String(c ?? '').trim() !== ''))
    .map(r => {
      const o = {};
      tab.cols.forEach((c, i) => { o[c] = r[i] === undefined ? '' : String(r[i]).trim(); });
      if ('date' in o) o.date = normDate(o.date);
      if ('start' in o) o.start = normDate(o.start);
      if ('validUntil' in o) o.validUntil = normDate(o.validUntil);
      return o;
    });
}
const toRow = (tab, o) => tab.cols.map(c => (o[c] === undefined || o[c] === null ? '' : o[c]));

async function readAll(s) {
  const have = await ensureTabs(s);
  const keys = Object.keys(TABS);
  const ranges = keys.map(k => rng(TABS[k].title, 'A1:Z'));
  const archives = [...have].filter(t => t === 'Sessions' || t.startsWith('Archive_'));
  ranges.push(...archives.map(t => rng(t, 'A1:K')));
  const res = await s.spreadsheets.values.batchGet({ spreadsheetId: SHEET, ranges, valueRenderOption: 'FORMATTED_VALUE' });
  const vr = res.data.valueRanges;
  const data = {};
  keys.forEach((k, i) => { data[k] = toObjects(TABS[k], vr[i].values); });

  // Host credits from the social-games app (Host = Yes), from HOST_AUTO_FROM onwards
  const seen = new Set(data.hostGames.map(h => h.date + '|' + nameKey(h.player)));
  const auto = [];
  vr.slice(keys.length).forEach(v => {
    for (const r of (v.values || []).slice(2)) {
      const d = normDate(r[1]); const name = (r[4] || '').trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || d < HOST_AUTO_FROM || !name) continue;
      if (String(r[9] || '').trim().toLowerCase() !== 'yes') continue;
      const key = d + '|' + nameKey(name);
      if (seen.has(key)) continue;
      seen.add(key); auto.push({ date: d, player: name, source: 'Social games app' });
    }
  });
  data.hostGames = [...data.hostGames, ...auto];
  return data;
}

async function writeTab(s, key, rows) {
  const tab = TABS[key];
  await s.spreadsheets.values.clear({ spreadsheetId: SHEET, range: rng(tab.title, 'A2:Z') });
  if (rows.length) {
    await s.spreadsheets.values.update({
      spreadsheetId: SHEET, range: rng(tab.title, 'A2'), valueInputOption: 'RAW',
      requestBody: { values: rows.map(o => toRow(tab, o)) },
    });
  }
}
async function appendTab(s, key, rows) {
  if (!rows.length) return;
  const tab = TABS[key];
  await s.spreadsheets.values.append({
    spreadsheetId: SHEET, range: rng(tab.title, 'A:A'), valueInputOption: 'RAW', insertDataOption: 'INSERT_ROWS',
    requestBody: { values: rows.map(o => toRow(tab, o)) },
  });
}

// Coaches only see what they need for roll call — no money.
function forRole(me, data, computed) {
  if (me.role === 'admin') return { raw: data, ...computed, role: me.role };
  const players = computed.players.map(p => ({
    name: p.name, free: p.free, active: p.active, unknown: p.unknown, sessionsLeft: p.sessionsLeft,
    activePackage: p.activePackage ? { validUntil: p.activePackage.validUntil } : null,
    attended: p.attended.map(a => ({ date: a.date, trial: a.trial, coveredBy: a.coveredBy ? 'yes' : null, charge: 0 })),
    flags: p.flags.filter(f => f === 'low' || f === 'expiring' || f === 'no package'),
    lastSeen: p.lastSeen, balance: 0, payments: [], packages: [], hostCredits: [],
  }));
  const sessions = computed.sessions.map(s => ({ date: s.date, cancelled: s.cancelled, count: s.count, held: s.held }));
  return { raw: { players: data.players.map(p => ({ name: p.name })), attendance: data.attendance, payments: [] },
    players, sessions, totals: null, role: me.role };
}
const COACH_ACTIONS = new Set(['set_attendance', 'save_player']);

const bad = msg => NextResponse.json({ error: msg }, { status: 400 });
const isISO = d => /^\d{4}-\d{2}-\d{2}$/.test(d || '');

export async function GET(req) {
  try {
    const s = getSheets();
    const me = await getMe(s, req);
    if (!can(me, 'admin', 'coach')) return NextResponse.json({ error: 'Please log in' }, { status: 401 });
    const data = await readAll(s);
    return NextResponse.json({ ...forRole(me, data, computeTraining(data, isoToday())), today: isoToday() });
  } catch (e) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

export async function POST(req) {
  try {
    const body = await req.json();
    const s = getSheets();
    const me = await getMe(s, req);
    if (!can(me, 'admin', 'coach')) return NextResponse.json({ error: 'Please log in' }, { status: 401 });
    if (me.role === 'coach' && (!COACH_ACTIONS.has(body.action) || (body.action === 'save_player' && !body.isNew))) {
      return NextResponse.json({ error: 'Coaches can only take attendance and add new players' }, { status: 403 });
    }
    const data = await readAll(s);
    const now = new Date().toISOString().slice(0, 16).replace('T', ' ');
    const same = (a, b) => nameKey(a) === nameKey(b);

    switch (body.action) {
      case 'import': {
        const d = body.data || {};
        if (data.players.length && !body.force) return bad('Ladies data already exists — import skipped so nothing is overwritten.');
        for (const k of ['players', 'sessions', 'attendance', 'packages', 'payments', 'hostGames']) {
          let rows = Array.isArray(d[k]) ? d[k] : [];
          if (k === 'payments') rows = rows.map(p => ({ id: p.id || genId(), ...p }));
          if (k === 'attendance') rows = rows.map(a => ({ recordedAt: 'Imported', ...a }));
          await writeTab(s, k, rows);
        }
        break;
      }

      case 'save_player': {
        const p = body.player || {};
        const name = String(p.name || '').trim();
        if (!name) return bad('Name is required');
        const rows = data.players;
        const orig = body.originalName ? rows.findIndex(r => same(r.name, body.originalName)) : -1;
        const existing = rows.findIndex(r => same(r.name, name));
        if (existing >= 0 && existing !== orig) {
          if (orig >= 0 || body.isNew) return bad(`"${rows[existing].name}" is already on the list`);
        }
        const rec = { name, rate: p.rate ?? '', free: p.free ? 'Y' : '', active: p.active === false ? 'N' : 'Y', notes: p.notes || '' };
        const idx = orig >= 0 ? orig : existing;
        if (idx >= 0) {
          const oldName = rows[idx].name;
          rows[idx] = rec;
          await writeTab(s, 'players', rows);
          if (oldName !== name) { // rename everywhere
            for (const k of ['attendance', 'packages', 'payments', 'hostGames']) {
              let changed = false;
              data[k].forEach(r => { if (same(r.player, oldName)) { r.player = name; changed = true; } });
              if (changed) await writeTab(s, k, data[k]);
            }
          }
        } else {
          await appendTab(s, 'players', [rec]);
        }
        break;
      }

      case 'set_attendance': {
        const { date, player, present, trial } = body;
        if (!isISO(date) || !player) return bad('Date and player are required');
        const rows = data.attendance;
        const idx = rows.findIndex(r => r.date === date && same(r.player, player));
        if (present) {
          if (idx >= 0) {
            if (trial !== undefined) { rows[idx].trial = trial ? 'Y' : ''; await writeTab(s, 'attendance', rows); }
          } else {
            await appendTab(s, 'attendance', [{ date, player, trial: trial ? 'Y' : '', recordedAt: now }]);
          }
        } else if (idx >= 0) {
          await writeTab(s, 'attendance', rows.filter((_, i) => i !== idx));
          // Also undo a single-session payment for that night
          const pays = data.payments.filter(p => !(same(p.player, player) && p.forWhat === 'session ' + date));
          if (pays.length !== data.payments.length) await writeTab(s, 'payments', pays);
        }
        break;
      }

      case 'set_session_paid': {
        const { date, player, paid, amount, method } = body;
        if (!isISO(date) || !player) return bad('Date and player are required');
        const forWhat = 'session ' + date;
        const exists = data.payments.some(p => same(p.player, player) && p.forWhat === forWhat);
        if (paid && !exists) {
          await appendTab(s, 'payments', [{ id: genId(), date, player, amount: Number(amount) || 0, method: method || 'Cash', forWhat, notes: '' }]);
        } else if (!paid && exists) {
          await writeTab(s, 'payments', data.payments.filter(p => !(same(p.player, player) && p.forWhat === forWhat)));
        }
        break;
      }

      case 'set_session': {
        const { date, status, costOverride, notes } = body;
        if (!isISO(date)) return bad('Date is required');
        const rows = data.sessions;
        const rec = { date, status: status || '', costOverride: costOverride ?? '', notes: notes || '' };
        const idx = rows.findIndex(r => r.date === date);
        if (idx >= 0) rows[idx] = rec; else rows.push(rec);
        rows.sort((a, b) => a.date.localeCompare(b.date));
        await writeTab(s, 'sessions', rows);
        break;
      }

      case 'add_package': {
        const { player, type, start, price, amountPaid, method, payDate, notes } = body;
        const t = packageType(type);
        if (!player || !t || !isISO(start)) return bad('Player, package and start date are required');
        const id = genId();
        const pk = { id, player, type: t.key, sessions: t.sessions, price: price === '' || price === undefined ? t.price : Number(price),
          start, validUntil: packageValidUntil(t.key, start), notes: notes || '' };
        await appendTab(s, 'packages', [pk]);
        if (Number(amountPaid) > 0) {
          await appendTab(s, 'payments', [{ id: genId(), date: isISO(payDate) ? payDate : isoToday(), player,
            amount: Number(amountPaid), method: method || 'Bank transfer', forWhat: 'package ' + id, notes: `${t.label} package` }]);
        }
        break;
      }

      case 'add_payment': {
        const { player, date, amount, method, forWhat, notes } = body;
        if (!player || !(Number(amount) > 0)) return bad('Player and amount are required');
        await appendTab(s, 'payments', [{ id: genId(), date: isISO(date) ? date : isoToday(), player,
          amount: Number(amount), method: method || 'Bank transfer', forWhat: forWhat || 'balance', notes: notes || '' }]);
        break;
      }

      case 'delete_package': {
        const { id } = body;
        if (!data.packages.some(p => p.id === id)) return bad('Package not found');
        await writeTab(s, 'packages', data.packages.filter(p => p.id !== id));
        const pays = data.payments.filter(p => p.forWhat !== 'package ' + id);
        if (pays.length !== data.payments.length) await writeTab(s, 'payments', pays);
        break;
      }

      case 'delete_payment': {
        const { id } = body;
        if (!data.payments.some(p => p.id === id)) return bad('Payment not found');
        await writeTab(s, 'payments', data.payments.filter(p => p.id !== id));
        break;
      }

      default:
        return bad('Unknown action');
    }

    await logActivity(s, me, 'ladies ' + body.action, [body.date, (typeof body.player === 'object' ? body.player?.name : body.player), body.type ? `${body.type} package` : '',
      body.amount || body.amountPaid ? `${body.amount || body.amountPaid} AED` : '', body.present === false ? 'removed' : '',
      body.paid !== undefined ? (body.paid ? 'paid' : 'unpaid') : ''].filter(x => x && typeof x !== 'object').join(' · '));
    const fresh = await readAll(s);
    return NextResponse.json({ ok: true, ...forRole(me, fresh, computeTraining(fresh, isoToday())), today: isoToday() });
  } catch (e) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

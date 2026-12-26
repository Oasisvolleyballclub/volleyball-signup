import { NextResponse } from 'next/server';
import { getSheets, logActivity } from '@/lib/sheets';
import { getMe, can } from '@/lib/auth';
import { computeTraining, isoToday } from '@/lib/training';
import { readAll, writeTab, appendTab, genId, setGameCancelled } from '@/lib/trainingData';
import { buildGames } from '@/lib/money';
import { readKids } from '@/lib/kidsData';
import { kidsMoney } from '@/lib/kids';

export const dynamic = 'force-dynamic';

const bad = msg => NextResponse.json({ error: msg }, { status: 400 });
const isISO = d => /^\d{4}-\d{2}-\d{2}$/.test(d || '');
const numOrBlank = v => (v === '' || v === null || v === undefined || isNaN(Number(v)) ? '' : Number(v));

function payload(data, kidsData) {
  const today = isoToday();
  const t = computeTraining(data, today);
  return {
    today,
    games: buildGames(data.signups, data.gameMoney, today),
    expenses: [...data.expenses].sort((a, b) => b.date.localeCompare(a.date)),
    training: {
      payments: data.payments.map(p => ({ date: p.date, amount: Number(p.amount) || 0 })),
      sessions: t.sessions.filter(s => s.held).map(s => ({ date: s.date, cost: s.cost })),
      owed: t.totals.owed, credits: t.totals.credits, prepaidSessionsLeft: t.totals.prepaidSessionsLeft,
      hostCreditsGiven: t.players.reduce((n, p) => n + p.credit, 0),
    },
    kids: kidsData ? kidsMoney(kidsData, today) : { payments: [], sessions: [], owed: 0 },
    needsImport: data.gameMoney.length === 0 && data.expenses.length === 0,
  };
}

export async function GET(req) {
  try {
    const s = getSheets();
    const me = await getMe(s, req);
    // Growth coordinator can read the numbers; only admin changes them (POST below)
    if (!can(me, 'growth')) return NextResponse.json({ error: 'Admins only' }, { status: 401 });
    const [data, kidsData] = await Promise.all([readAll(s, { money: true }), readKids(s).catch(() => null)]);
    return NextResponse.json(payload(data, kidsData));
  } catch (e) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

export async function POST(req) {
  try {
    const body = await req.json();
    const s = getSheets();
    const me = await getMe(s, req);
    if (!can(me, 'admin')) return NextResponse.json({ error: 'Admins only' }, { status: 401 });
    const data = await readAll(s, { money: true });
    let log = '';

    switch (body.action) {
      case 'import': {
        if ((data.gameMoney.length || data.expenses.length) && !body.force) return bad('Money data already exists — import skipped so nothing is overwritten.');
        const d = body.data || {};
        await writeTab(s, 'gameMoney', (d.gameMoney || []).filter(g => isISO(g.date)));
        await writeTab(s, 'expenses', (d.expenses || []).filter(e => isISO(e.date)).map(e => ({ id: e.id || genId(), ...e })));
        log = `${(d.gameMoney || []).length} games, ${(d.expenses || []).length} expenses`;
        break;
      }

      case 'set_game': {
        const { date, courts, costOverride, notes } = body;
        if (!isISO(date)) return bad('Date is required');
        const rows = data.gameMoney;
        const idx = rows.findIndex(r => r.date === date);
        const prev = idx >= 0 ? rows[idx] : { date, incomeOverride: '', playersOverride: '' };
        const rec = { ...prev, date, courts: numOrBlank(courts), costOverride: numOrBlank(costOverride), notes: notes ?? prev.notes ?? '' };
        if (idx >= 0) rows[idx] = rec; else rows.push(rec);
        rows.sort((a, b) => a.date.localeCompare(b.date));
        await writeTab(s, 'gameMoney', rows);
        log = `${date} · courts ${rec.courts || 1} · cost ${rec.costOverride === '' ? 'usual' : rec.costOverride}`;
        break;
      }

      case 'cancel_game': {
        if (!isISO(body.date)) return bad('Date is required');
        await setGameCancelled(s, body.date, body.cancelled !== false);
        log = `${body.date} · ${body.cancelled !== false ? 'cancelled' : 'cancel undone'}`;
        break;
      }

      case 'save_expense': {
        const e = body.expense || {};
        if (!isISO(e.date) || !String(e.item || '').trim() || !(Number(e.amount) > 0)) return bad('Date, item and amount are required');
        const rec = { id: e.id || genId(), date: e.date, item: String(e.item).trim(), category: e.category || 'Other',
          amount: Number(e.amount), paidBy: e.paidBy || 'Club funds', notes: e.notes || '' };
        const idx = e.id ? data.expenses.findIndex(x => x.id === e.id) : -1;
        if (idx >= 0) { data.expenses[idx] = rec; await writeTab(s, 'expenses', data.expenses); }
        else await appendTab(s, 'expenses', [rec]);
        log = `${rec.date} · ${rec.item} · ${rec.amount} AED`;
        break;
      }

      case 'delete_expense': {
        const ex = data.expenses.find(x => x.id === body.id);
        if (!ex) return bad('Expense not found');
        await writeTab(s, 'expenses', data.expenses.filter(x => x.id !== body.id));
        log = `${ex.date} · ${ex.item} · ${ex.amount} AED`;
        break;
      }

      default:
        return bad('Unknown action');
    }

    await logActivity(s, me, 'money ' + body.action, log);
    return NextResponse.json({ ok: true, ...payload(await readAll(s, { money: true }), await readKids(s).catch(() => null)) });
  } catch (e) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

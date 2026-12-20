import { NextResponse } from 'next/server';
import { getSheets, logActivity } from '@/lib/sheets';
import { getMe, can } from '@/lib/auth';
import { readStats, writeStats, appendStats, genId } from '@/lib/statsData';
import { readAll } from '@/lib/trainingData';
import { isoToday } from '@/lib/training';
import { SKILL } from '@/lib/stats';

export const dynamic = 'force-dynamic';
const bad = msg => NextResponse.json({ error: msg }, { status: 400 });
const clip = (v, n = 80) => String(v ?? '').trim().slice(0, n);

// Ladies team stats: admin and coaches. Phone numbers are only sent to admin.
async function payload(s, me) {
  const data = await readStats(s);
  // First time: start the stats team list from the active ladies' training players
  if (!data.players.length) {
    try {
      const tr = await readAll(s);
      const names = tr.players.filter(p => p.active !== 'N').map(p => p.name).filter(Boolean);
      if (names.length) { data.players = names.map(name => ({ name, number: '', position: '', phone: '', active: 'Y' })); await writeStats(s, 'players', data.players); }
    } catch {}
  }
  if (me.role !== 'admin') data.players = data.players.map(p => ({ ...p, phone: '' }));
  return { ...data, today: isoToday(), role: me.role };
}

export async function GET(req) {
  try {
    const s = getSheets();
    const me = await getMe(s, req);
    if (!can(me, 'admin', 'coach')) return NextResponse.json({ error: 'Please log in' }, { status: 401 });
    return NextResponse.json(await payload(s, me));
  } catch (e) { return NextResponse.json({ error: e.message }, { status: 500 }); }
}

export async function POST(req) {
  try {
    const body = await req.json();
    const s = getSheets();
    const me = await getMe(s, req);
    if (!can(me, 'admin', 'coach')) return NextResponse.json({ error: 'Please log in' }, { status: 401 });
    switch (body.action) {
      case 'events': {
        // Taps sent in small batches from the live screen. Ids come from the phone so a retry never doubles a tap.
        const valid = k => SKILL[k] || ['setstart', 'sub', 'libero', 'rot', 'serving', 'endset', 'point', 'adj', 'undo'].includes(k) || (k.startsWith('drill:') && k.length < 60);
        const rows = (Array.isArray(body.events) ? body.events : []).slice(0, 200)
          .filter(e => e && e.id && e.sessionId && valid(String(e.skill || '')))
          .map(e => ({ id: clip(e.id, 40), sessionId: clip(e.sessionId, 40), at: clip(e.at, 30), player: clip(e.player), skill: clip(e.skill, 60), result: clip(e.result, 40), data: typeof e.data === 'string' ? e.data.slice(0, 800) : e.data ? JSON.stringify(e.data).slice(0, 800) : '', by: me.name }));
        if (body.known) {
          // Skip taps already saved (the phone may resend after a dropped connection)
          const have = new Set((await readStats(s)).events.map(e => e.id));
          await appendStats(s, 'events', rows.filter(r => !have.has(r.id)));
        } else await appendStats(s, 'events', rows);
        return NextResponse.json({ ok: true, saved: rows.map(r => r.id) });
      }
      case 'new_session': {
        const kind = body.kind === 'Practice' ? 'Practice' : 'Match';
        const lineup = (Array.isArray(body.lineup) ? body.lineup : []).map(n => clip(n)).filter(Boolean);
        if (!lineup.length) return bad('Choose the players who are there');
        const data = await readStats(s);
        // New names are added to the team list
        const known = new Set(data.players.map(p => p.name.toLowerCase()));
        const add = lineup.filter(n => !known.has(n.toLowerCase())).map(name => ({ name, number: '', position: '', phone: '', active: 'Y' }));
        if (add.length) await appendStats(s, 'players', add);
        const sess = { id: clip(body.id, 40) || genId(), date: /^\d{4}-\d{2}-\d{2}$/.test(body.date || '') ? body.date : isoToday(), kind, title: clip(body.title, 80), status: 'Live', lineup: lineup.join(', '), by: me.name, notes: '' };
        await appendStats(s, 'sessions', [sess]);
        await logActivity(s, me, 'Stats: new ' + kind.toLowerCase(), `${sess.date} ${sess.title}`);
        return NextResponse.json({ ...(await payload(s, me)), session: sess });
      }
      case 'update_session': {
        const data = await readStats(s);
        const x = data.sessions.find(x => x.id === body.id);
        if (!x) return bad('Not found');
        if (body.status) x.status = body.status === 'Done' ? 'Done' : 'Live';
        if (body.title !== undefined) x.title = clip(body.title, 80);
        if (Array.isArray(body.lineup)) x.lineup = body.lineup.map(n => clip(n)).filter(Boolean).join(', ');
        if (body.notes !== undefined) x.notes = clip(body.notes, 500);
        await writeStats(s, 'sessions', data.sessions);
        return NextResponse.json(await payload(s, me));
      }
      case 'delete_session': {
        if (me.role !== 'admin') return NextResponse.json({ error: 'Only Keri can delete' }, { status: 403 });
        const data = await readStats(s);
        await writeStats(s, 'sessions', data.sessions.filter(x => x.id !== body.id));
        await writeStats(s, 'events', data.events.filter(e => e.sessionId !== body.id));
        await logActivity(s, me, 'Stats: deleted session', body.id);
        return NextResponse.json(await payload(s, me));
      }
      case 'save_player': {
        if (me.role !== 'admin') return NextResponse.json({ error: 'Only Keri can edit players' }, { status: 403 });
        const data = await readStats(s);
        const name = clip(body.name);
        if (!name) return bad('Name needed');
        const p = { name, number: clip(body.number, 4), position: clip(body.position, 30), phone: clip(body.phone, 30), active: body.active === 'N' ? 'N' : 'Y' };
        const i = data.players.findIndex(x => x.name.toLowerCase() === (clip(body.oldName) || name).toLowerCase());
        if (i >= 0) data.players[i] = p; else data.players.push(p);
        await writeStats(s, 'players', data.players);
        return NextResponse.json(await payload(s, me));
      }
      default: return bad('Unknown action');
    }
  } catch (e) { return NextResponse.json({ error: e.message }, { status: 500 }); }
}

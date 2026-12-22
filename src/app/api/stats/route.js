import { NextResponse } from 'next/server';
import { getSheets, logActivity, SHEET } from '@/lib/sheets';
import { getMe, can, isAdmin } from '@/lib/auth';
import { readStats, writeStats, appendStats, genId } from '@/lib/statsData';
import { readAll } from '@/lib/trainingData';
import { isoToday } from '@/lib/training';
import { SKILL, liveEvents } from '@/lib/stats';

export const dynamic = 'force-dynamic';
const bad = msg => NextResponse.json({ error: msg }, { status: 400 });
const clip = (v, n = 80) => String(v ?? '').trim().slice(0, n);

// Two separate areas share the same tabs: the ladies team (Match / Practice, for ladies coaches)
// and social games (kind "Social", for hosts). Each only sees its own sessions.
const cleanTeams = list => list.slice(0, 8).map(tm => ({ color: clip(tm.color, 30) || 'Team', players: (Array.isArray(tm.players) ? tm.players : []).map(n => clip(n)).filter(Boolean).slice(0, 20) })).filter(tm => tm.players.length);
const groupOf = v => (v === 'social' ? 'social' : 'ladies');
const inGroup = (sess, group) => (sess.kind === 'Social') === (group === 'social');
const allowed = (me, group) => can(me, group === 'social' ? 'host' : 'ladies');

// Names for social stats: everyone in the Players sheet plus names (and nicknames) used before
async function socialPayload(s, me, data) {
  // Notes ("red shirt") are only for the night itself: clear them once the date has passed
  const today = isoToday();
  const old = data.sessions.filter(x => { if (x.kind !== 'Social' || !x.notes || x.date >= today) return false; try { return !!JSON.parse(x.notes).tags; } catch { return true; } });
  if (old.length) {
    old.forEach(x => { let cur = {}; try { cur = JSON.parse(x.notes) || {}; } catch {} delete cur.tags; x.notes = cur.teams ? JSON.stringify({ teams: cur.teams }) : ''; });
    try { await writeStats(s, 'sessions', data.sessions); } catch {}
  }
  const sessions = data.sessions.filter(x => x.kind === 'Social');
  const ids = new Set(sessions.map(x => x.id));
  const names = new Map();
  try {
    const pr = await s.spreadsheets.values.get({ spreadsheetId: SHEET, range: 'Players!B:B' });
    for (const r of (pr.data.values || []).slice(2)) { const n = String(r[0] || '').trim(); if (n && n !== 'Name') names.set(n.toLowerCase(), n); }
  } catch {}
  const known = new Set(names.keys());
  for (const x of sessions) for (const n of x.lineup.split(',').map(v => v.trim()).filter(Boolean)) if (!names.has(n.toLowerCase())) names.set(n.toLowerCase(), n);
  const players = [...names.values()].map(name => ({ name, number: '', position: '', phone: '', active: 'Y', nick: !known.has(name.toLowerCase()) }));
  return { players, sessions, events: data.events.filter(e => ids.has(e.sessionId)), today: isoToday(), role: me.role, group: 'social' };
}

async function payload(s, me, group = 'ladies') {
  const all = await readStats(s);
  if (group === 'social') return socialPayload(s, me, all);
  const data = { ...all, sessions: all.sessions.filter(x => x.kind !== 'Social') };
  const ids = new Set(data.sessions.map(x => x.id));
  data.events = all.events.filter(e => ids.has(e.sessionId));
  // First time: start the stats team list from the active ladies' training players
  if (!data.players.length) {
    try {
      const tr = await readAll(s);
      const names = tr.players.filter(p => p.active !== 'N').map(p => p.name).filter(Boolean);
      if (names.length) { data.players = names.map(name => ({ name, number: '', position: '', phone: '', active: 'Y' })); await writeStats(s, 'players', data.players); }
    } catch {}
  }
  if (!isAdmin(me)) data.players = data.players.map(p => ({ ...p, phone: '' }));
  return { ...data, today: isoToday(), role: me.role, group };
}

export async function GET(req) {
  try {
    const s = getSheets();
    const me = await getMe(s, req);
    const group = groupOf(new URL(req.url).searchParams.get('group'));
    if (!allowed(me, group)) return NextResponse.json({ error: 'Please log in' }, { status: 401 });
    return NextResponse.json(await payload(s, me, group));
  } catch (e) { return NextResponse.json({ error: e.message }, { status: 500 }); }
}

export async function POST(req) {
  try {
    const body = await req.json();
    const s = getSheets();
    const me = await getMe(s, req);
    const group = groupOf(body.group);
    if (!allowed(me, group)) return NextResponse.json({ error: 'Please log in' }, { status: 401 });
    const out = async () => NextResponse.json(await payload(s, me, group));
    // The session being changed must belong to this area
    const findSess = (data, id) => data.sessions.find(x => x.id === id && inGroup(x, group));
    switch (body.action) {
      case 'events': {
        // Taps sent in small batches from the live screen. Ids come from the phone so a retry never doubles a tap.
        const valid = k => SKILL[k] || ['setstart', 'sub', 'libero', 'rot', 'serving', 'endset', 'point', 'adj', 'undo'].includes(k) || (k.startsWith('drill:') && k.length < 60);
        const rows = (Array.isArray(body.events) ? body.events : []).slice(0, 200)
          .filter(e => e && e.id && e.sessionId && valid(String(e.skill || '')))
          .map(e => ({ id: clip(e.id, 40), sessionId: clip(e.sessionId, 40), at: clip(e.at, 30), player: clip(e.player), skill: clip(e.skill, 60), result: clip(e.result, 40), data: typeof e.data === 'string' ? e.data.slice(0, 800) : e.data ? JSON.stringify(e.data).slice(0, 800) : '', by: me.name }));
        // Skip taps already saved (the phone may resend after a dropped connection) and taps for the other area
        const data = await readStats(s);
        const have = new Set(data.events.map(e => e.id));
        const mine = new Set(data.sessions.filter(x => inGroup(x, group)).map(x => x.id));
        const ok = rows.filter(r => mine.has(r.sessionId));
        await appendStats(s, 'events', ok.filter(r => !have.has(r.id)));
        return NextResponse.json({ ok: true, saved: ok.map(r => r.id) });
      }
      case 'new_session': {
        const kind = group === 'social' ? 'Social' : body.kind === 'Practice' ? 'Practice' : 'Match';
        const lineup = (Array.isArray(body.lineup) ? body.lineup : []).map(n => clip(n)).filter(Boolean);
        if (!lineup.length) return bad('Choose the players who are there');
        const data = await readStats(s);
        // New names are added to the ladies team list (social names stay with their games)
        const known = new Set(data.players.map(p => p.name.toLowerCase()));
        const add = lineup.filter(n => !known.has(n.toLowerCase())).map(name => ({ name, number: '', position: '', phone: '', active: 'Y' }));
        if (add.length && group !== 'social') await appendStats(s, 'players', add);
        const sess = { id: clip(body.id, 40) || genId(), date: /^\d{4}-\d{2}-\d{2}$/.test(body.date || '') ? body.date : isoToday(), kind, title: clip(body.title, 80), status: 'Live', lineup: lineup.join(', '), by: me.name, notes: '' };
        // Social night: the teams (A, B, C…) live with the session; each game tracks one of them
        if (group === 'social' && Array.isArray(body.teams)) sess.notes = JSON.stringify({ teams: cleanTeams(body.teams) }).slice(0, 8000);
        await appendStats(s, 'sessions', [sess]);
        await logActivity(s, me, 'Stats: new ' + kind.toLowerCase(), `${sess.date} ${sess.title}`);
        return NextResponse.json({ ...(await payload(s, me, group)), session: sess });
      }
      case 'update_session': {
        const data = await readStats(s);
        const x = findSess(data, body.id);
        if (!x) return bad('Not found');
        if (body.status) x.status = body.status === 'Done' ? 'Done' : 'Live';
        if (body.title !== undefined) x.title = clip(body.title, 80);
        if (Array.isArray(body.lineup)) x.lineup = body.lineup.map(n => clip(n)).filter(Boolean).join(', ');
        if (body.notes !== undefined) x.notes = clip(body.notes, 500);
        // Social games: notes ("red shirt" shows instead of a name; stats stay under the real name) and the night's teams
        if ((body.tags && typeof body.tags === 'object') || Array.isArray(body.teams)) {
          let cur = {}; try { cur = JSON.parse(x.notes || '{}') || {}; } catch {}
          if (body.tags && typeof body.tags === 'object') cur.tags = Object.fromEntries(Object.entries(body.tags).map(([k, v]) => [clip(k), clip(v, 30)]).filter(([k, v]) => k && v).slice(0, 40));
          if (Array.isArray(body.teams)) cur.teams = cleanTeams(body.teams);
          x.notes = JSON.stringify(cur).slice(0, 8000);
          const everyone = new Set(x.lineup.split(',').map(v => v.trim()).filter(Boolean));
          for (const tm of cur.teams || []) tm.players.forEach(n => everyone.add(n));
          x.lineup = [...everyone].join(', ');
        }
        await writeStats(s, 'sessions', data.sessions);
        return out();
      }
      case 'delete_session': {
        const data = await readStats(s);
        const x = findSess(data, body.id);
        if (!x) return bad('Not found');
        if (!isAdmin(me) && x.by !== me.name) return NextResponse.json({ error: 'Only Keri or the person who started it can delete this' }, { status: 403 });
        await writeStats(s, 'sessions', data.sessions.filter(x => x.id !== body.id));
        await writeStats(s, 'events', data.events.filter(e => e.sessionId !== body.id));
        await logActivity(s, me, 'Stats: deleted session', `${x.date} ${x.title}`);
        return out();
      }
      case 'delete_set': {
        // Removes one set (or scrimmage game): everything from its start up to the next set's start
        const data = await readStats(s);
        const x = findSess(data, body.id);
        if (!x) return bad('Not found');
        const n = Number(body.set);
        const mine = data.events.filter(e => e.sessionId === x.id);
        const live = new Set(liveEvents(mine).filter(e => e.skill === 'setstart').map(e => e.id));
        let count = 0;
        const drop = new Set();
        for (const e of mine) {
          if (e.skill === 'setstart' && live.has(e.id)) count++;
          if (count === n) drop.add(e.id);
        }
        if (!drop.size) return bad('That set was not found');
        await writeStats(s, 'events', data.events.filter(e => !drop.has(e.id)));
        await logActivity(s, me, 'Stats: deleted a set', `${x.date} ${x.title} · set ${n}`);
        return out();
      }
      case 'rename_player': {
        // Change a nickname ("Red shirt B") to the real name, or fix a spelling, in one game
        const data = await readStats(s);
        const x = findSess(data, body.id);
        const from = clip(body.from), to = clip(body.to);
        if (!x || !from || !to) return bad('Name needed');
        const swap = v => (v === from ? to : Array.isArray(v) ? v.map(swap) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, w]) => [k, swap(w)])) : v);
        x.lineup = x.lineup.split(',').map(v => v.trim()).filter(Boolean).map(swap).filter((v, i, a) => a.indexOf(v) === i).join(', ');
        if (x.title === from) x.title = to;
        for (const e of data.events) {
          if (e.sessionId !== x.id) continue;
          if (e.player === from) e.player = to;
          if (e.data) { try { e.data = JSON.stringify(swap(JSON.parse(e.data))); } catch {} }
        }
        await writeStats(s, 'sessions', data.sessions);
        await writeStats(s, 'events', data.events);
        await logActivity(s, me, 'Stats: renamed', `${from} → ${to}`);
        return out();
      }
      case 'save_player': {
        if (!isAdmin(me) || group === 'social') return NextResponse.json({ error: 'Only Keri can edit players' }, { status: 403 });
        const data = await readStats(s);
        const name = clip(body.name);
        if (!name) return bad('Name needed');
        const p = { name, number: clip(body.number, 4), position: clip(body.position, 30), phone: clip(body.phone, 30), active: body.active === 'N' ? 'N' : 'Y' };
        const i = data.players.findIndex(x => x.name.toLowerCase() === (clip(body.oldName) || name).toLowerCase());
        if (i >= 0) data.players[i] = p; else data.players.push(p);
        await writeStats(s, 'players', data.players);
        return out();
      }
      default: return bad('Unknown action');
    }
  } catch (e) { return NextResponse.json({ error: e.message }, { status: 500 }); }
}

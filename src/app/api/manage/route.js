import { NextResponse } from 'next/server';
import { getSheets, logActivity, SHEET } from '@/lib/sheets';
import { getMe, can, isAdmin, readUsers, rolesOf } from '@/lib/auth';
import { MTABS, KINDS, readManage, saveRow, clearRow, makesLoop } from '@/lib/manageData';
import { computeTraining, isoToday } from '@/lib/training';
import { readAll } from '@/lib/trainingData';
import { readKids } from '@/lib/kidsData';
import { heldSessions } from '@/lib/kids';
import { buildLedger } from '@/lib/ledger';
import { buildGames } from '@/lib/money';
import { readEvents } from '@/lib/calendar';
import { pastSessions, planDays, isTime, PLAN_TYPES } from '@/lib/agenda';

export const dynamic = 'force-dynamic';
const json = (d, status = 200) => NextResponse.json(d, { status });
const clip = (v, n = 300) => String(v ?? '').trim().slice(0, n);
const isISO = d => /^\d{4}-\d{2}-\d{2}$/.test(d || '');
const DATES = { team: ['since'], material: ['given'], campaigns: ['start', 'end'], comps: ['start', 'end'], plan: ['from', 'to'], changes: ['date'] };
const NAME = { team: 'name', material: 'item', campaigns: 'title', upcoming: 'item', plan: 'title', changes: 'planId', comps: 'title' };
const strip = list => list.map(({ row, ...o }) => o);

// Admin and the growth coordinator see everything; a Social media login only the Marketing page
const allowed = me => me && !me.mustChange && can(me, 'growth', 'social');
const mediaOnly = me => !can(me, 'growth');
const MEDIA_LINKS = ['instagram','linkedin','whatsapp','tiktok','youtube','facebook','canva','metricool'];

async function lists(s, me) {
  if (mediaOnly(me)) return mediaLists(s, me);
  const [data, users, cfg] = await Promise.all([readManage(s), readUsers(s), s.spreadsheets.values.get({ spreadsheetId: SHEET, range: 'Config!A1:B500' })]);
  let hub = {};
  try { hub = JSON.parse((cfg.data.values || []).find(r => r[0] === 'links')?.[1] || '{}'); } catch {}
  return {
    team: strip(data.team), material: strip(data.material), campaigns: strip(data.campaigns), upcoming: strip(data.upcoming),
    plan: strip(data.plan), changes: strip(data.changes), comps: strip(data.comps),
    links: Object.fromEntries(data.links.map(l => [l.id, l.url])), hub, today: isoToday(), me: me.name, admin: isAdmin(me), kinds: KINDS,
    admins: users.filter(u => u.active && rolesOf(u.role).some(r => r !== 'planner')).map(u => u.name),
    logins: users.filter(u => u.active && rolesOf(u.role).some(r => r !== 'planner')).map(u => ({ name: u.name, roles: rolesOf(u.role) })),
  };
}

// Only what the Marketing page needs: campaigns, the social and marketing links, team names for "Who"
async function mediaLists(s, me) {
  const [data, cfg] = await Promise.all([readManage(s), s.spreadsheets.values.get({ spreadsheetId: SHEET, range: 'Config!A1:B500' })]);
  let hub = {};
  try { hub = JSON.parse((cfg.data.values || []).find(r => r[0] === 'links')?.[1] || '{}'); } catch {}
  return {
    mediaOnly: true, campaigns: strip(data.campaigns), team: data.team.map(p => ({ id: p.id, name: p.name })),
    links: Object.fromEntries(data.links.filter(l => MEDIA_LINKS.includes(l.id)).map(l => [l.id, l.url])),
    hub: { instagram: hub.instagram }, today: isoToday(), me: me.name, admin: false,
  };
}

// Everything the weekly agenda needs besides the plan itself: what happened, and the calendar's events
async function agenda(s) {
  const today = isoToday();
  const [data, kids, manage, events, cfg] = await Promise.all([readAll(s, { money: true }), readKids(s), readManage(s), readEvents(s),
    s.spreadsheets.values.get({ spreadsheetId: SHEET, range: 'Config!A1:B500' })]);
  const t = computeTraining(data, today);
  // Games already published in the app: they fill the agenda by themselves, so nobody types them twice
  let open = [];
  try { open = JSON.parse((cfg.data.values || []).find(r => r[0] === 'sessions')?.[1] || '[]'); } catch {}
  const to24 = x => { const m = String(x || '').trim().match(/^(\d{1,2})(?::(\d{2}))?\s*(AM|PM)?$/i); if (!m) return ''; let h = Number(m[1]) % 12; if (/pm/i.test(m[3] || '')) h += 12; if (!m[3] && Number(m[1]) === 12) h = 12; return String(h).padStart(2, '0') + ':' + (m[2] || '00'); };
  const published = open.filter(g => g.date >= today).map(g => {
    const [a, b] = String(g.time || '').split(/\s*[–—-]\s*/), signed = data.signups.filter(r => r.date === g.date && r.name && !/^waitlist$/i.test(r.type)).length;
    return { key: 'app' + (g.id || g.date), date: g.date, type: 'Social', title: g.title || 'Social game', start: to24(a) || '20:00', end: to24(b) || '22:00',
      venue: g.location || '', coach: g.hosts || '', coachOk: true, fee: String(g.prices?.games || 35), players: `${signed} signed up of ${g.maxGames || 18}`, app: true };
  });
  const kidsSessions = kids.groups.flatMap(g => heldSessions(kids, g).map(x => ({ date: x.date, type: /^eca$/i.test(g.type) ? 'ASA' : 'Academy', title: g.name, coach: g.coach, coachOk: true, count: kids.attendance.filter(a => a.playerId && a.groupId === g.id && a.date === x.date).length, cost: x.cost })));
  return {
    today, events: events.map(({ row, ...e }) => e), published,
    past: pastSessions({ games: buildGames(data.signups, data.gameMoney, today), signups: data.signups, training: { sessions: t.sessions, payments: data.payments }, kidsSessions, plan: manage.plan, today }),
  };
}

async function ledger(s, me) {
  const today = isoToday();
  const [data, kids] = await Promise.all([readAll(s, { money: true }), readKids(s)]);
  const t = computeTraining(data, today);
  const sessions = [
    ...t.sessions.filter(x => x.held && x.date <= today).map(x => ({ date: x.date, area: "Women's team", title: "Women's team training", count: x.count, cost: x.cost, who: data.attendance.filter(a => a.date === x.date).map(a => a.player) })),
    ...kids.groups.flatMap(g => heldSessions(kids, g).filter(x => x.date <= today).map(x => ({ ...x, area: 'Kids & youth', title: g.name, count: kids.attendance.filter(a => a.playerId && a.groupId === g.id && a.date === x.date).length }))),
  ].sort((a, b) => b.date.localeCompare(a.date));
  return { sessions, rows: buildLedger({ signups: data.signups, gameMoney: data.gameMoney, players: t.players, kids, today, showChildren: isAdmin(me) }) };
}

export async function GET(req) {
  try {
    const s = getSheets(), me = await getMe(s, req);
    if (!allowed(me)) return json({ error: 'Please log in' }, 401);
    const part = new URL(req.url).searchParams.get('part');
    if (part && mediaOnly(me)) return json({ error: 'Not allowed' }, 403);
    return json(part === 'ledger' ? await ledger(s, me) : part === 'agenda' ? await agenda(s) : await lists(s, me));
  } catch (e) { return json({ error: e.message }, 500); }
}

export async function POST(req) {
  try {
    const s = getSheets(), me = await getMe(s, req);
    if (!allowed(me)) return json({ error: 'Please log in' }, 401);
    const b = await req.json();
    if (mediaOnly(me) && !(b.list === 'campaigns' || (b.action === 'link' && MEDIA_LINKS.includes(b.id)))) return json({ error: 'Not allowed' }, 403);
    const data = await readManage(s);

    if (b.action === 'link') {
      const id = clip(b.id, 40), url = clip(b.url, 500);
      if (!/^[a-z]+$/.test(id)) return json({ error: 'Unknown link' }, 400);
      if (url && !/^https:\/\/\S+$/.test(url)) return json({ error: 'The link must start with https://' }, 400);
      await saveRow(s, 'links', { ...data.links.find(l => l.id === id), id, url });
      await logActivity(s, me, 'Club link', id);
      return json(await lists(s, me));
    }

    if (!NAME[b.list]) return json({ error: 'Unknown list' }, 400);
    const old = b.id ? data[b.list].find(x => x.id === b.id) : null;
    if (b.id && !old) return json({ error: 'That entry is gone. Reload the page.' }, 404);

    if (b.action === 'delete') {
      if (!old) return json({ error: 'Nothing to delete' }, 400);
      if (b.list === 'team') for (const x of data.team.filter(y => y.reportsTo === old.id)) await saveRow(s, 'team', { ...x, reportsTo: old.reportsTo });
      if (b.list === 'plan') for (const x of data.changes.filter(y => y.planId === old.id)) await clearRow(s, 'changes', x);
      await clearRow(s, b.list, old);
      await logActivity(s, me, 'Removed from ' + MTABS[b.list].title, old[NAME[b.list]]);
      return json(await lists(s, me));
    }
    if (b.action !== 'save') return json({ error: 'Unknown action' }, 400);

    const o = { ...old, id: old?.id || 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6) };
    for (const c of MTABS[b.list].cols) if (c !== 'id' && c in (b.item || {})) o[c] = DATES[b.list]?.includes(c) ? (isISO(b.item[c]) ? b.item[c] : '') : clip(b.item[c]);
    if (!o[NAME[b.list]]) return json({ error: 'Add a name' }, 400);
    if (b.list === 'team') {
      if (!KINDS.includes(o.kind)) o.kind = 'Volunteer';
      if (o.reportsTo && !data.team.some(x => x.id === o.reportsTo)) o.reportsTo = '';
      if (makesLoop(data.team, o.id, o.reportsTo)) return json({ error: 'That would put someone above themselves' }, 400);
    }
    if (b.list === 'material') {
      o.qty = String(Math.max(1, Math.round(Number(o.qty)) || 1));
      // Only an admin (the owner) sets the insurance value
      if (!isAdmin(me)) o.value = old?.value || '';
      if (o.value !== '' && !(Number(o.value) >= 0)) return json({ error: 'The value must be a number' }, 400);
    }
    if (b.list === 'upcoming' && !(o.amount !== '' && Number(o.amount) >= 0)) return json({ error: 'Add the amount as a number' }, 400);
    if (b.list === 'plan' || b.list === 'changes') {
      if ((o.start || o.end) && !(isTime(o.start) && isTime(o.end) && o.end > o.start)) return json({ error: 'Add a start time and a later end time' }, 400);
    }
    if (b.list === 'plan') {
      if (!PLAN_TYPES.some(t => t[0] === o.type)) o.type = 'Other';
      if (!planDays(o).length) return json({ error: 'Add the days, for example Tue,Thu' }, 400);
      if (!o.from || !o.to || o.to < o.from) return json({ error: 'Add the first and last date' }, 400);
      if (o.status !== 'Goal') o.status = 'Secured';
    }
    if (b.list === 'changes' && (!o.date || !data.plan.some(p => p.id === o.planId))) return json({ error: 'That activity is gone. Reload the page.' }, 400);
    if (b.list === 'campaigns' || b.list === 'comps') {
      if (o.end && o.start && o.end < o.start) return json({ error: 'The end date must be after the start' }, 400);
      if (o.link && !/^https:\/\/\S+$/.test(o.link)) return json({ error: 'The link must start with https://' }, 400);
    }
    await saveRow(s, b.list, o);
    await logActivity(s, me, (old ? 'Edited ' : 'Added to ') + MTABS[b.list].title, o[NAME[b.list]]);
    return json(await lists(s, me));
  } catch (e) { return json({ error: e.message }, 500); }
}

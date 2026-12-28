import { NextResponse } from 'next/server';
import { getSheets, SHEET, logActivity } from '@/lib/sheets';
import { getMe, can } from '@/lib/auth';
import { computeTraining, isoToday } from '@/lib/training';
import { readAll } from '@/lib/trainingData';
import { buildGames } from '@/lib/money';
import { readKids } from '@/lib/kidsData';
import { readEvents, appendEvents, removeEvent, buildCalendar, newEventId, CAL_TYPES } from '@/lib/calendar';

export const dynamic = 'force-dynamic';
const isISO = d => /^\d{4}-\d{2}-\d{2}$/.test(d || '');
const clip = (v, n = 120) => String(v ?? '').trim().slice(0, n);

async function payload(s) {
  const today = isoToday();
  const [data, kids, events, cfg] = await Promise.all([
    readAll(s, { money: true }),
    readKids(s).catch(() => null),
    readEvents(s),
    s.spreadsheets.values.get({ spreadsheetId: SHEET, range: 'Config!A1:B500' }),
  ]);
  const row = (cfg.data.values || []).find(r => r[0] === 'sessions');
  let configSessions = [];
  try { configSessions = row?.[1] ? JSON.parse(row[1]) : []; } catch {}
  const games = buildGames(data.signups, data.gameMoney, today);
  const training = computeTraining(data, today).sessions.map(t => ({ date: t.date, held: t.held, cancelled: t.cancelled }));
  const items = buildCalendar({ games, configSessions, training, kids, events, today });
  return { today, items, events: events.map(({ row, ...e }) => e), types: CAL_TYPES };
}

// Admin and the growth coordinator see the calendar and add tournaments and events.
export async function GET(req) {
  try {
    const s = getSheets();
    const me = await getMe(s, req);
    if (!me || me.mustChange || !can(me, 'growth')) return NextResponse.json({ error: 'Please log in' }, { status: 401 });
    return NextResponse.json(await payload(s));
  } catch (e) { return NextResponse.json({ error: e.message }, { status: 500 }); }
}

export async function POST(req) {
  try {
    const s = getSheets();
    const me = await getMe(s, req);
    if (!me || me.mustChange || !can(me, 'growth')) return NextResponse.json({ error: 'Please log in' }, { status: 401 });
    const b = await req.json();
    if (b.action === 'add') {
      const title = clip(b.title), date = clip(b.date, 10), end = clip(b.end, 10);
      const type = CAL_TYPES.includes(b.type) ? b.type : 'Other';
      if (!title || !isISO(date)) return NextResponse.json({ error: 'Add a title and a date' }, { status: 400 });
      if (end && (!isISO(end) || end < date)) return NextResponse.json({ error: 'The end date must be after the start' }, { status: 400 });
      await appendEvents(s, [{ id: newEventId(), date, end: end === date ? '' : end, title, type, notes: clip(b.notes, 300) }]);
      await logActivity(s, me, 'Calendar: added', `${type} · ${title} · ${date}${end ? '–' + end : ''}`);
    } else if (b.action === 'delete') {
      const ev = (await readEvents(s)).find(e => e.id === b.id);
      if (!ev) return NextResponse.json({ error: 'Not found' }, { status: 404 });
      await removeEvent(s, ev);
      await logActivity(s, me, 'Calendar: removed', `${ev.type} · ${ev.title} · ${ev.date}`);
    } else return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
    return NextResponse.json(await payload(s));
  } catch (e) { return NextResponse.json({ error: e.message }, { status: 500 }); }
}

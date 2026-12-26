import { NextResponse } from 'next/server';
import { getSheets, logActivity } from '@/lib/sheets';
import { getMe, can } from '@/lib/auth';
import { isoToday } from '@/lib/training';
import { readSchools, writeSchool, STATUSES } from '@/lib/schoolsData';

export const dynamic = 'force-dynamic';
const clip = (v, n = 300) => String(v ?? '').trim().slice(0, n);
const strip = x => { const { row, ...rest } = x; return rest; };

// School callers, the growth coordinator and admin
const allowed = me => can(me, 'schools', 'growth');

export async function GET(req) {
  try {
    const s = getSheets();
    const me = await getMe(s, req);
    if (!allowed(me)) return NextResponse.json({ error: 'Please log in' }, { status: 401 });
    return NextResponse.json({ schools: (await readSchools(s)).map(strip), today: isoToday(), statuses: STATUSES });
  } catch (e) { return NextResponse.json({ error: e.message }, { status: 500 }); }
}

export async function POST(req) {
  try {
    const s = getSheets();
    const me = await getMe(s, req);
    if (!allowed(me)) return NextResponse.json({ error: 'Please log in' }, { status: 401 });
    const body = await req.json();
    if (body.action !== 'update') return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
    const list = await readSchools(s);
    const x = list.find(r => r.id === body.id);
    if (!x) return NextResponse.json({ error: 'School not found' }, { status: 400 });
    const status = STATUSES.includes(body.status) ? body.status : x.status;
    const notes = clip(body.notes, 1000), spoke = clip(body.spoke, 100);
    const follow = /^\d{4}-\d{2}-\d{2}$/.test(body.follow || '') ? body.follow : '';
    const changed = status !== x.status || notes !== x.notes;
    const next = { ...x, status, notes, spoke, follow, by: me.name, last: isoToday() };
    if (body.phone && !x.phone) next.phone = clip(body.phone, 30);
    if (changed) next.log = [...(x.log || []), { d: isoToday(), by: me.name, s: status !== x.status ? status : '', n: notes !== x.notes ? notes : '' }].slice(-20);
    await writeSchool(s, next);
    await logActivity(s, me, 'School call', `${x.name} · ${status}`);
    const fresh = list.map(r => (r.id === x.id ? next : r));
    return NextResponse.json({ schools: fresh.map(strip), today: isoToday(), statuses: STATUSES });
  } catch (e) { return NextResponse.json({ error: e.message }, { status: 500 }); }
}

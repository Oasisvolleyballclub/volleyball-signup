import { NextResponse } from 'next/server';
import { getSheets, logActivity } from '@/lib/sheets';
import { getMe, can, readUsers, rolesOf } from '@/lib/auth';
import { isoToday } from '@/lib/training';
import { readJobs, appendJobs, writeJob, clearJob, newId, AREAS, mondayOf } from '@/lib/todoData';

export const dynamic = 'force-dynamic';
const clip = (v, n = 200) => String(v ?? '').trim().slice(0, n);

// Anyone with a login sees the list and can pick up jobs. Admin and the growth coordinator plan it.
const planner = me => can(me, 'growth', 'planner');

async function people(s) {
  const users = (await readUsers(s)).filter(u => u.active);
  const first = r => users.find(u => rolesOf(u.role).includes(r))?.name || '';
  return { names: users.map(u => u.name), admin: first('admin'), growth: first('growth') };
}

async function payload(s, me) {
  const ppl = await people(s);
  const { week, jobs } = await readJobs(s, ppl);
  // This week's jobs, plus anything older that isn't done yet
  const list = jobs.filter(x => x.week === week || (x.week < week && x.status !== 'Done') || (x.week > week && planner(me)))
    .map(({ row, series, ...x }) => ({ ...x, old: x.week < week, next: x.week > week }));
  return { week, today: isoToday(), jobs: list, me: me.name, planner: planner(me), people: planner(me) ? ppl.names : [], areas: AREAS };
}

export async function GET(req) {
  try {
    const s = getSheets();
    const me = await getMe(s, req);
    if (!me || me.mustChange) return NextResponse.json({ error: 'Please log in' }, { status: 401 });
    return NextResponse.json(await payload(s, me));
  } catch (e) { return NextResponse.json({ error: e.message }, { status: 500 }); }
}

export async function POST(req) {
  try {
    const s = getSheets();
    const me = await getMe(s, req);
    if (!me || me.mustChange) return NextResponse.json({ error: 'Please log in' }, { status: 401 });
    const b = await req.json();
    const ppl = await people(s);
    const { week, jobs } = await readJobs(s, ppl);
    const x = b.id ? jobs.find(j => j.id === b.id) : null;
    if (b.id && !x) return NextResponse.json({ error: 'That job is gone. Pull to refresh.' }, { status: 400 });
    const mine = x && x.by === me.name;

    if (b.action === 'take') {
      if (x.status && !mine) return NextResponse.json({ error: `${x.by} already took this one` }, { status: 409 });
      await writeJob(s, { ...x, status: 'Taken', by: me.name, done: '' });
      await logActivity(s, me, 'To do', `Took: ${x.title}`);
    } else if (b.action === 'release') {
      if (!mine && !planner(me)) return NextResponse.json({ error: 'Only the person who took it can let it go' }, { status: 403 });
      await writeJob(s, { ...x, status: '', by: '', done: '' });
    } else if (b.action === 'done') {
      if (x.status === 'Taken' && !mine && !planner(me)) return NextResponse.json({ error: `${x.by} is doing this one` }, { status: 409 });
      await writeJob(s, { ...x, status: 'Done', by: x.by || me.name, done: isoToday() });
      await logActivity(s, me, 'To do', `Done: ${x.title}`);
    } else if (b.action === 'undo') {
      if (!mine && !planner(me)) return NextResponse.json({ error: 'Only the person who did it can undo' }, { status: 403 });
      await writeJob(s, { ...x, status: 'Taken', done: '' });
    } else if (b.action === 'skip') {
      // A weekly job that doesn't apply this week: it disappears and comes back next Monday
      if (!planner(me)) return NextResponse.json({ error: 'Only Keri and the growth coordinator can skip a week' }, { status: 403 });
      if (!x.weekly) return NextResponse.json({ error: 'Only weekly jobs can skip a week. Remove this one instead.' }, { status: 400 });
      await writeJob(s, { ...x, status: 'Skipped', by: me.name, done: isoToday() });
      await logActivity(s, me, 'To do', `Skipped this week: ${x.title}`);
    } else if (b.action === 'save' || b.action === 'delete') {
      if (!planner(me)) return NextResponse.json({ error: 'Only Keri and the growth coordinator can change the list' }, { status: 403 });
      if (b.action === 'delete') {
        await clearJob(s, x, jobs);
        await logActivity(s, me, 'To do', `Removed: ${x.title}`);
      } else {
        const title = clip(b.title, 120);
        if (!title) return NextResponse.json({ error: 'Give the job a name' }, { status: 400 });
        const fields = {
          title, details: clip(b.details, 600), area: AREAS.includes(b.area) ? b.area : 'Other',
          for: ppl.names.includes(b.for) ? b.for : 'Anyone', weekly: !!b.weekly,
        };
        if (x) await writeJob(s, { ...x, ...fields });
        else {
          // A job can be planned for next week (the Sunday planner does this)
          const wk = /^\d{4}-\d{2}-\d{2}$/.test(b.week || '') && b.week >= week ? mondayOf(b.week) : week;
          const id = newId(); await appendJobs(s, [{ id, week: wk, ...fields, status: '', series: id, created: me.name }]);
        }
        await logActivity(s, me, 'To do', `${x ? 'Edited' : 'Added'}: ${title}`);
      }
    } else return NextResponse.json({ error: 'Unknown action' }, { status: 400 });

    return NextResponse.json(await payload(s, me));
  } catch (e) { return NextResponse.json({ error: e.message }, { status: 500 }); }
}

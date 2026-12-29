// Agents page and the agents themselves.
// Keri / growth coordinator: see agents, tasks and runs; give and cancel tasks.
// The agents (the "Claude" login, planner role): read their open tasks, mark them done, log a run, add families.
import { NextResponse } from 'next/server';
import { getSheets, logActivity } from '@/lib/sheets';
import { getMe, can } from '@/lib/auth';
import { AGENTS } from '@/lib/agents';
import { readAgentData, addTask, setTask, addRun } from '@/lib/agentData';
import { readKids, appendKids } from '@/lib/kidsData';
import { newFamily } from '@/lib/families';

export const dynamic = 'force-dynamic';
const bad = (msg, status = 400) => NextResponse.json({ error: msg }, { status });
const IDS = new Set(AGENTS.map(a => a.id));
const clip = (v, n) => String(v ?? '').trim().slice(0, n);

const MEDIA_AGENTS = ['social-media-plan', 'game-announcement', 'group-photo-story'];

export async function GET(req) {
  const s = getSheets();
  const me = await getMe(s, req);
  const agent = new URL(req.url).searchParams.get('agent');
  if (agent) {                                    // an agent asking for its open tasks
    if (!can(me, 'planner', 'growth')) return bad('Please log in', 401);
    const { tasks } = await readAgentData(s);
    return NextResponse.json({ tasks: tasks.filter(t => t.agent === agent && t.status === 'Open') });
  }
  if (can(me, 'growth')) {
    const { tasks, runs } = await readAgentData(s);
    return NextResponse.json({ agents: AGENTS, tasks: tasks.slice(-300).reverse(), runs: runs.slice(-500).reverse(), me: me.name });
  }
  if (!can(me, 'social')) return bad('Please log in', 401);
  // Social media login: only the marketing agents
  const { tasks, runs } = await readAgentData(s);
  const mine = x => MEDIA_AGENTS.includes(x.agent);
  return NextResponse.json({ agents: AGENTS.filter(a => MEDIA_AGENTS.includes(a.id)), tasks: tasks.filter(mine).slice(-300).reverse(), runs: runs.filter(mine).slice(-500).reverse(), me: me.name });
}

export async function POST(req) {
  const s = getSheets();
  const me = await getMe(s, req);
  const b = await req.json().catch(() => ({}));
  const media = !can(me, 'growth') && can(me, 'social') && b.action === 'add_task' && MEDIA_AGENTS.includes(b.agent);
  const staff = can(me, 'growth') || media, bot = can(me, 'planner');
  if (!staff && !bot) return bad('Please log in', 401);

  if (b.action === 'add_task') {
    if (!staff) return bad('Not allowed', 403);
    if (!IDS.has(b.agent)) return bad('Unknown agent');
    const task = clip(b.task, 3000);
    if (!task) return bad('Write the task first');
    const rec = await addTask(s, b.agent, task, me.name);
    await logActivity(s, me, 'agent task', `${b.agent}: ${task.slice(0, 80)}`);
    return NextResponse.json({ ok: true, task: rec });
  }
  if (b.action === 'done_task' || b.action === 'cancel_task') {
    if (b.action === 'cancel_task' && !staff) return bad('Not allowed', 403);
    const { tasks } = await readAgentData(s);
    const t = tasks.find(x => x.id === b.id);
    if (!t) return bad('Task not found');
    await setTask(s, t.row, b.action === 'done_task' ? 'Done' : 'Cancelled', clip(b.reply, 2000));
    return NextResponse.json({ ok: true });
  }
  if (b.action === 'log_run') {
    if (!IDS.has(b.agent)) return bad('Unknown agent');
    await addRun(s, b.agent, clip(b.summary, 1000));
    return NextResponse.json({ ok: true });
  }
  if (b.action === 'add_families') {
    // Families from the families agent: [{ child, age, group, parentName, parentPhone, status, area, canDo, notes }]
    const list = Array.isArray(b.families) ? b.families.slice(0, 50) : [];
    const data = await readKids(s);
    const last9 = v => String(v || '').replace(/\D/g, '').slice(-9);
    const seen = new Set((data.interest || []).map(x => `${last9(x.parentPhone)}|${x.child.toLowerCase()}`));
    const rows = [], skipped = [];
    for (const f of list) {
      const child = clip(f.child, 80), phone = clip(f.parentPhone, 30);
      const k = `${last9(phone)}|${child.toLowerCase()}`;
      if (!child || (!last9(phone) && f.status !== 'Wrong time/place') || seen.has(k)) { skipped.push(child || '(no name)'); continue; }
      seen.add(k); rows.push(newFamily(f, child, phone));
    }
    if (rows.length) await appendKids(s, 'interest', rows);
    await logActivity(s, me, 'families added', `${rows.length} added, ${skipped.length} skipped`);
    return NextResponse.json({ ok: true, added: rows.map(r => r.child), skipped });
  }
  return bad('Unknown action');
}

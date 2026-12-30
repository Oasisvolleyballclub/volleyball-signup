// Game packs (admin): list, add when a transfer arrives, delete a mistake.
import { NextResponse } from 'next/server';
import { getSheets, logActivity } from '@/lib/sheets';
import { getMe, isAdmin } from '@/lib/auth';
import { readPacks, addPack, deletePack, settleUnpaid, giveBack } from '@/lib/packs';
import { isoToday } from '@/lib/training';

export const dynamic = 'force-dynamic';
const bad = (m, st = 400) => NextResponse.json({ error: m }, { status: st });

export async function GET(req) {
  const s = getSheets(), me = await getMe(s, req);
  if (!isAdmin(me)) return bad('Only admin can see packs', 403);
  const packs = (await readPacks(s)).map(({ row, ...p }) => p).reverse();
  return NextResponse.json({ packs, today: isoToday() });
}

export async function POST(req) {
  const s = getSheets(), me = await getMe(s, req);
  if (!isAdmin(me)) return bad('Only admin can change packs', 403);
  const b = await req.json().catch(() => ({}));
  let settled = [];
  try {
    if (b.action === 'add') {
      const player = String(b.player || '').trim().slice(0, 80);
      if (!player) return bad('Add the player\'s name, as they sign up');
      const date = /^\d{4}-\d{2}-\d{2}$/.test(b.date || '') ? b.date : isoToday();
      settled = await addPack(s, { player, games: b.games, date, method: String(b.method || '').slice(0, 30), notes: String(b.notes || '').slice(0, 200), by: me.name });
      await logActivity(s, me, 'Game pack added', `${player} · ${b.games} games${settled.length ? ` · paid ${settled.length} unpaid` : ''}`);
    } else if (b.action === 'settle') {
      const pack = (await readPacks(s)).find(p => p.id === b.id);
      if (!pack) return bad('Pack not found');
      settled = await settleUnpaid(s, pack);
      await logActivity(s, me, 'Game pack used for unpaid games', `${pack.player} · ${settled.length}`);
    } else if (b.action === 'giveback') {
      const p = await giveBack(s, b.id, b.date || '');
      await logActivity(s, me, 'Game pack: games given back', `${p.player} · ${b.date || 'all'}`);
    } else if (b.action === 'delete') {
      await deletePack(s, b.id);
      await logActivity(s, me, 'Game pack deleted', b.id);
    } else return bad('Unknown action');
    const packs = (await readPacks(s)).map(({ row, ...p }) => p).reverse();
    return NextResponse.json({ ok: true, packs, today: isoToday(), settled });
  } catch (e) { return bad(e.message); }
}

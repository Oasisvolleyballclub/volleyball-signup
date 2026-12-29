// Loyalty card for one player: GET /api/loyalty?name=Sara%20M
import { NextResponse } from 'next/server';
import { getSheets, SHEET } from '@/lib/sheets';
import { loyaltyFor } from '@/lib/loyalty';
import { readPacks, packSummary } from '@/lib/packs';
import { isoToday } from '@/lib/training';

export const dynamic = 'force-dynamic';

export async function GET(req) {
  const name = (new URL(req.url).searchParams.get('name') || '').trim();
  if (!name) return NextResponse.json({ error: 'Missing name' }, { status: 400 });
  try {
    const s = getSheets();
    const [card, packs] = await Promise.all([loyaltyFor(s, SHEET, name), readPacks(s).catch(() => [])]);
    return NextResponse.json({ ...card, pack: packSummary(packs, name, isoToday()) });
  } catch {
    return NextResponse.json({ error: 'Could not load card' }, { status: 500 });
  }
}

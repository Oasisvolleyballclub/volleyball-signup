// Colours the Google Sheet's tabs by area (club colour code). Admin, or the agents' "Claude" login.
import { NextResponse } from 'next/server';
import { getSheets, colourTabs, logActivity } from '@/lib/sheets';
import { getMe, can } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function POST(req) {
  const s = getSheets();
  const me = await getMe(s, req);
  if (!can(me, 'planner')) return NextResponse.json({ error: 'Please log in' }, { status: 401 });
  try {
    const n = await colourTabs(s);
    await logActivity(s, me, 'Coloured sheet tabs', String(n));
    return NextResponse.json({ ok: true, tabs: n });
  } catch (e) { return NextResponse.json({ error: e.message }, { status: 500 }); }
}

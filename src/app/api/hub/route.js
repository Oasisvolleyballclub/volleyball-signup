import { NextResponse } from 'next/server';
import { getSheets, logActivity, SHEET } from '@/lib/sheets';
import { getMe, isAdmin } from '@/lib/auth';

export const dynamic = 'force-dynamic';

// Shared links on the staff home: file storage, media storage, website…  Kept in Config → links (JSON).
const KEYS = ['media', 'files', 'website', 'instagram', 'signup'];
async function readConfig(s) {
  const r = await s.spreadsheets.values.get({ spreadsheetId: SHEET, range: 'Config!A1:B500' });
  return r.data.values || [];
}
async function getLinks(s) {
  const row = (await readConfig(s)).find(r => r[0] === 'links');
  try { return row?.[1] ? JSON.parse(row[1]) : {}; } catch { return {}; }
}

export async function GET(req) {
  try {
    const s = getSheets();
    const me = await getMe(s, req);
    if (!me) return NextResponse.json({ error: 'Please log in' }, { status: 401 });
    return NextResponse.json({ links: await getLinks(s) });
  } catch (e) { return NextResponse.json({ error: e.message }, { status: 500 }); }
}

export async function POST(req) {
  try {
    const s = getSheets();
    const me = await getMe(s, req);
    if (!isAdmin(me)) return NextResponse.json({ error: 'Only admin can change the links' }, { status: 403 });
    const body = await req.json();
    const links = {};
    for (const k of KEYS) { const v = String(body.links?.[k] || '').trim().slice(0, 500); if (/^https:\/\//.test(v)) links[k] = v; }
    const rows = await readConfig(s);
    const idx = rows.findIndex(r => r[0] === 'links');
    const range = idx >= 0 ? `Config!A${idx + 1}:B${idx + 1}` : `Config!A${rows.length + 1}:B${rows.length + 1}`;
    await s.spreadsheets.values.update({ spreadsheetId: SHEET, range, valueInputOption: 'RAW', requestBody: { values: [['links', JSON.stringify(links)]] } });
    await logActivity(s, me, 'Updated home links', Object.keys(links).join(', '));
    return NextResponse.json({ links });
  } catch (e) { return NextResponse.json({ error: e.message }, { status: 500 }); }
}

// Group photo of a social game, uploaded by the host. Saved to Vercel Blob,
// listed in the "Story Photos" tab; the group photo story agent posts it to Instagram.
import { NextResponse } from 'next/server';
import { put } from '@vercel/blob';
import { getSheets, SHEET, rng, ensureTabs, uaeNow, logActivity } from '@/lib/sheets';
import { getMe, can } from '@/lib/auth';

export const dynamic = 'force-dynamic';
const TAB = { title: 'Story Photos', head: ['Game date', 'Uploaded at (UAE)', 'By', 'Photo URL'] };
const isISO = d => /^\d{4}-\d{2}-\d{2}$/.test(d || '');

async function allPhotos(s) {
  await ensureTabs(s, [TAB]);
  const r = await s.spreadsheets.values.get({ spreadsheetId: SHEET, range: rng(TAB.title, 'A2:D') });
  // id = sheet row number, stable because rows are only ever appended
  return (r.data.values || []).map((x, i) => ({ id: i + 2, date: x[0] || '', at: x[1] || '', by: x[2] || '', url: x[3] || '' }))
    .filter(p => p.url);
}
const photosFor = async (s, date) => (await allPhotos(s)).filter(p => p.date === date);

// GET ?date=YYYY-MM-DD   photos for one game (hosts)
// GET ?recent=1          photos uploaded in the last 2 days (for the story agent)
// GET ?raw=<id>          the photo itself, passed through the app (for the story agent)
export async function GET(req) {
  const s = getSheets();
  const me = await getMe(s, req);
  if (!can(me, 'host', 'planner')) return NextResponse.json({ error: 'Not allowed' }, { status: 403 });
  const q = new URL(req.url).searchParams;
  if (q.get('raw')) {
    const p = (await allPhotos(s)).find(x => String(x.id) === q.get('raw'));
    if (!p) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    const r = await fetch(p.url);
    if (!r.ok) return NextResponse.json({ error: 'Photo missing' }, { status: 502 });
    return new Response(r.body, { headers: { 'Content-Type': r.headers.get('content-type') || 'image/jpeg' } });
  }
  if (q.get('recent')) {
    const since = new Date(Date.now() + 4 * 3600 * 1000 - 2 * 86400 * 1000).toISOString().slice(0, 16).replace('T', ' ');
    return NextResponse.json({ photos: (await allPhotos(s)).filter(p => p.at >= since) });
  }
  const date = q.get('date');
  if (!isISO(date)) return NextResponse.json({ error: 'Bad date' }, { status: 400 });
  return NextResponse.json({ ready: !!process.env.BLOB_READ_WRITE_TOKEN, photos: await photosFor(s, date) });
}

export async function POST(req) {
  const s = getSheets();
  const me = await getMe(s, req);
  if (!can(me, 'host')) return NextResponse.json({ error: 'Not allowed' }, { status: 403 });
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    return NextResponse.json({ error: "Photo uploads aren't switched on yet. Please send the photo to Keri." }, { status: 503 });
  }
  const form = await req.formData();
  const date = String(form.get('date') || '');
  const file = form.get('photo');
  if (!isISO(date) || !file || typeof file === 'string') return NextResponse.json({ error: 'Missing photo' }, { status: 400 });
  if (!String(file.type).startsWith('image/') || file.size > 4 * 1024 * 1024) {
    return NextResponse.json({ error: 'Please choose a photo under 4 MB' }, { status: 400 });
  }
  const blob = await put(`group-photos/${date}.jpg`, file, { access: 'public', addRandomSuffix: true, contentType: 'image/jpeg' });
  await ensureTabs(s, [TAB]);
  await s.spreadsheets.values.append({
    spreadsheetId: SHEET, range: rng(TAB.title, 'A:A'), valueInputOption: 'RAW', insertDataOption: 'INSERT_ROWS',
    requestBody: { values: [[date, uaeNow(), me.name, blob.url]] },
  });
  await logActivity(s, me, 'Group photo uploaded', date);
  return NextResponse.json({ ok: true, photos: await photosFor(s, date) });
}

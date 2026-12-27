import { NextResponse } from 'next/server';
import { getSheets, SHEET } from '@/lib/sheets';
import { getMe, can } from '@/lib/auth';
import { normDate } from '@/lib/dates';
import { isoToday } from '@/lib/training';

export const dynamic = 'force-dynamic';

// Big-screen dashboard extras: upcoming social games with sign-up counts.
export async function GET(req) {
  try {
    const s = getSheets();
    const me = await getMe(s, req);
    if (!me || me.mustChange || !can(me, 'growth')) return NextResponse.json({ error: 'Please log in' }, { status: 401 });
    const today = isoToday();
    const [cfg, sr] = await Promise.all([
      s.spreadsheets.values.get({ spreadsheetId: SHEET, range: 'Config!A1:B500' }),
      s.spreadsheets.values.get({ spreadsheetId: SHEET, range: 'Sessions!A:K' }),
    ]);
    const row = (cfg.data.values || []).find(r => r[0] === 'sessions');
    let sessions = [];
    try { sessions = row?.[1] ? JSON.parse(row[1]) : []; } catch {}
    const rows = (sr.data.values || []).slice(3);
    const upcoming = sessions
      .filter(x => x.date && x.date >= today && !x.cancelled)
      .sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')))
      .slice(0, 6)
      .map(x => {
        const mine = rows.filter(r => normDate(r[1]) === x.date && (r[4] || '').trim() && (r[4] || '').trim() !== '—');
        const st = r => (r[5] || '').trim();
        const live = mine.filter(r => !/cancel/i.test(st(r)) && !/cancel/i.test(r[7] || ''));
        const waitlist = live.filter(r => st(r) === 'Waitlist').length;
        const confirmed = live.length - waitlist;
        const unpaid = live.filter(r => st(r) !== 'Waitlist' && (r[9] || '').trim() !== 'Yes' && (r[3] || '').trim() !== 'Yes').length;
        return { title: x.title || 'Social game', date: x.date, time: x.time || '', location: x.location || '', max: Number(x.maxGames) || 0, confirmed, waitlist, unpaid };
      });
    return NextResponse.json({ today, upcoming });
  } catch (e) { return NextResponse.json({ error: e.message }, { status: 500 }); }
}

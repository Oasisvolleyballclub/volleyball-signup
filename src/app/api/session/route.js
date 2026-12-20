import { google } from 'googleapis';
import { NextResponse } from 'next/server';
import { getMe, can } from '@/lib/auth';

const SHEET = process.env.SPREADSHEET_ID;

function getSheets() {
  const auth = new google.auth.GoogleAuth({
    credentials: {
      client_email: process.env.GOOGLE_CLIENT_EMAIL,
      private_key: process.env.GOOGLE_PRIVATE_KEY?.replace(/\\n/g, '\n'),
    },
    scopes: ['https://www.googleapis.com/auth/spreadsheets'],
  });
  return google.sheets({ version: 'v4', auth });
}

function toSheetDate(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr + 'T00:00:00');
  const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  return `${String(d.getDate()).padStart(2,'0')} ${months[d.getMonth()]} ${d.getFullYear()}`;
}

// Normalise any date the sheet may return ("4 Dec 2026", "04 Dec 2026",
// "4 Sept 2026", "2026-12-04", "04/12/2026", or a serial number) to "YYYY-MM-DD".
// Google Sheets converts dates we write into real dates and may display them
// without the leading zero, so never compare date strings directly.
const MON_IDX = { jan:0,feb:1,mar:2,apr:3,may:4,jun:5,jul:6,aug:7,sep:8,sept:8,oct:9,nov:10,dec:11 };
function normDate(v) {
  if (v === null || v === undefined) return '';
  const s = String(v).trim();
  if (!s) return '';
  const pad = n => String(n).padStart(2, '0');
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return `${m[1]}-${pad(m[2])}-${pad(m[3])}`;
  m = s.match(/^(\d{1,2})[\s-]+([A-Za-z]{3,4})[a-z]*[\s-]+(\d{4})$/);
  if (m) { const mo = MON_IDX[m[2].toLowerCase()]; if (mo !== undefined) return `${m[3]}-${pad(mo + 1)}-${pad(m[1])}`; }
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/); // day/month/year (UK)
  if (m) return `${m[3]}-${pad(m[2])}-${pad(m[1])}`;
  if (/^\d{5}(\.\d+)?$/.test(s)) { // Sheets serial number
    const d = new Date(Date.UTC(1899, 11, 30) + Math.floor(Number(s)) * 86400000);
    return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
  }
  return s;
}
function sameDate(a, b) { const x = normDate(a); return x !== '' && x === normDate(b); }

function parseSheetDate(str) {
  if (!str) return null;
  const iso = normDate(str);
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  return new Date(parseInt(m[1]), parseInt(m[2]) - 1, parseInt(m[3]));
}

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const date     = searchParams.get('date') || '';
    const nameF    = searchParams.get('name') || '';
    const paidF    = searchParams.get('paid') || '';
    const attF     = searchParams.get('attended') || '';
    const fromF    = searchParams.get('from') || '';
    const toF      = searchParams.get('to') || '';
    const limit    = parseInt(searchParams.get('limit') || '2000');

    const s = getSheets();

    // The public page only asks for one date's sign-ups. Searching history needs an admin login.
    if (!date || nameF || paidF || attF || fromF || toF) {
      const me = await getMe(s, request);
      if (!can(me, 'admin')) return NextResponse.json({ error: 'Please log in as admin' }, { status: 401 });
    }

    // Get all sheet names
    const meta = await s.spreadsheets.get({ spreadsheetId: SHEET });
    const allSheets = meta.data.sheets.map(sh => sh.properties.title);
    const toScan = ['Sessions', ...allSheets.filter(n => n.startsWith('Archive_'))];

    const results = [];
    // No-shows in the last 3 months (not hosts, not waitlist), by name — shown to staff next to sign-ups
    const noShows = {};
    const cutoff = new Date(); cutoff.setMonth(cutoff.getMonth() - 3);

    for (const sheetName of toScan) {
      let res;
      try {
        res = await s.spreadsheets.values.get({ spreadsheetId: SHEET, range: `'${sheetName}'!A:K` });
      } catch { continue; }

      const rows = res.data.values || [];

      for (const row of rows.slice(2)) {
        const rawDate = (row[1] || '').trim();
        const iso = normDate(rawDate);
        const rowDate = /^\d{4}-\d{2}-\d{2}$/.test(iso) ? toSheetDate(iso) : rawDate;
        const rowName = (row[4] || '').trim();
        if (!rowDate || !rowName || rowDate === 'Date' || rowName === 'Name' || rowName === '—') continue;

        if (date && (row[8] || '').trim() === 'No' && (row[9] || '').trim() !== 'Yes' && (row[5] || '').trim() !== 'Waitlist' && !sameDate(rowDate, date)) {
          const d = parseSheetDate(rowDate);
          if (d && d >= cutoff) { const k = rowName.toLowerCase(); noShows[k] = noShows[k] || []; noShows[k].push(normDate(rowDate)); }
        }

        // Filter by specific date
        if (date && !sameDate(rowDate, date)) continue;

        // Filter by date range
        if (fromF || toF) {
          const d = parseSheetDate(rowDate);
          if (!d) continue;
          if (fromF && d < new Date(fromF + 'T00:00:00')) continue;
          if (toF   && d > new Date(toF   + 'T23:59:59')) continue;
        }

        if (nameF && !rowName.toLowerCase().includes(nameF.toLowerCase())) continue;
        if (paidF && (row[3] || '').trim() !== paidF) continue;
        if (attF  && (row[8] || '').trim() !== attF)  continue;

        results.push({
          date:       rowDate,
          amount:     parseFloat(row[2]) || 0,
          paid:       (row[3] || 'No').trim(),
          name:       rowName,
          type:       (row[5] || '').trim(),
          rating:     (row[6] || '').trim(),
          status:     (row[7] || '').trim(),
          attended:   (row[8] || 'Yes').trim(),
          host:       (row[9] || 'No').trim(),
          signedUpAt: (row[10] || '').trim(),
          source:     sheetName,
        });
      }
    }

    // Sort by date descending only — preserve signup order within each session
    results.sort((a, b) => {
      const da = parseSheetDate(a.date) || new Date(0);
      const db = parseSheetDate(b.date) || new Date(0);
      return db - da;
    });

    // Friend requests for specific date
    let friendRequests = [];
    if (date) {
      try {
        const cr = await s.spreadsheets.values.get({ spreadsheetId: SHEET, range: 'Config!A1:B500' });
        const fr = (cr.data.values || []).find(r => r[0] === `fr_${date}`);
        if (fr?.[1]) friendRequests = JSON.parse(fr[1]);
      } catch {}
    }

    // Staff see who has missed a game recently (they must pay by bank transfer before getting a spot)
    let ns;
    if (date) {
      const me = await getMe(s, request);
      if (can(me, 'admin', 'host')) {
        ns = {};
        for (const r of results) { const k = r.name.toLowerCase(); if (noShows[k]) ns[k] = noShows[k].sort().reverse(); }
      }
    }

    return NextResponse.json({ signups: results.slice(0, limit), total: results.length, friendRequests, ...(ns ? { noShows: ns } : {}) });
  } catch (e) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

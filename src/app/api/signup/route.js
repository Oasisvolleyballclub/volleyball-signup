import { NextResponse } from 'next/server';
import { getMe, can } from '@/lib/auth';
import { logActivity, getSheets } from '@/lib/sheets';
import { setGameCancelled } from '@/lib/trainingData';
import { loyaltyFor } from '@/lib/loyalty';
import { readPacks, packFor, usePack, refundPack } from '@/lib/packs';

// VERSION: 14-SEP-2026-v3

const SHEET = process.env.SPREADSHEET_ID;


// Convert YYYY-MM-DD to "07 Sep 2026"
function toSheetDate(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr + 'T00:00:00');
  const day = String(d.getDate()).padStart(2, '0');
  const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  return `${day} ${months[d.getMonth()]} ${d.getFullYear()}`;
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

function nowTs() {
  return new Date().toLocaleString('en-GB', {
    day:'2-digit', month:'short', year:'numeric',
    hour:'2-digit', minute:'2-digit', hour12:true,
  });
}

// When a game ends (UAE time, UTC+4). Uses the end of the time range ("8:00 PM – 10:00 PM");
// an end at or before the start (e.g. "9:00 PM – 12:00 AM") is the next day.
function toMins(str) {
  const m = String(str || '').trim().match(/^(\d{1,2})(?::(\d{2}))?\s*(AM|PM)?$/i);
  if (!m) return null;
  let h = Number(m[1]) % 12; if ((m[3] || '').toUpperCase() === 'PM') h += 12;
  if (!m[3] && Number(m[1]) === 12) h = 12;
  return h * 60 + Number(m[2] || 0);
}
function sessionEndUtc(sess) {
  const [y, mo, d] = String(sess.date || '').split('-').map(Number);
  if (!y || !mo || !d) return null;
  const parts = String(sess.time || '').split(/\s*[–—-]\s*/);
  const start = toMins(parts[0]);
  let end = toMins(parts[1]);
  if (end === null) end = start === null ? 23 * 60 + 59 : start + 120;   // no end time: 2 hours after the start
  if (start !== null && end <= start) end += 24 * 60;
  return Date.UTC(y, mo - 1, d, 0, end) - 4 * 3600 * 1000;
}
const hasEnded = sess => { const e = sessionEndUtc(sess); return e !== null && Date.now() >= e; };

// Open games. A game closes by itself once its end time has passed.
async function getSessions(s) {
  try {
    const r = await s.spreadsheets.values.get({ spreadsheetId: SHEET, range: 'Config!A1:B500' });
    const row = (r.data.values || []).find(r => r[0] === 'sessions');
    const all = row?.[1] ? JSON.parse(row[1]) : [];
    return all.filter(x => !hasEnded(x));
  } catch { return []; }
}

async function saveSessions(s, sessions) {
  const r = await s.spreadsheets.values.get({ spreadsheetId: SHEET, range: 'Config!A1:B500' });
  const rows = r.data.values || [];
  const idx = rows.findIndex(r => r[0] === 'sessions');
  if (idx >= 0) {
    await s.spreadsheets.values.update({
      spreadsheetId: SHEET, range: `Config!B${idx + 1}`,
      valueInputOption: 'RAW', requestBody: { values: [[JSON.stringify(sessions)]] },
    });
  } else {
    await s.spreadsheets.values.append({
      spreadsheetId: SHEET, range: 'Config!A:B',
      valueInputOption: 'RAW', requestBody: { values: [['sessions', JSON.stringify(sessions)]] },
    });
  }
}

async function findNextRow(s) {
  const r = await s.spreadsheets.values.get({ spreadsheetId: SHEET, range: 'Sessions!E:E' });
  const rows = r.data.values || [];
  let last = 2; // header rows are 0,1,2 (indices), data from index 2
  for (let i = 2; i < rows.length; i++) {
    const v = (rows[i]?.[0] || '').trim();
    if (v && v !== 'Name' && v !== '—') last = i;
  }
  return last + 2; // 1-indexed sheet row
}

// Missed games in the last 3 months (not as host, not from the waitlist), before the given date.
// Anyone with one goes on the waitlist when signing up, until they pay by bank transfer.
async function getRecentNoShows(s, name, beforeSheetDate) {
  const cutoff = new Date();
  cutoff.setMonth(cutoff.getMonth() - 3);
  const r = await s.spreadsheets.values.get({ spreadsheetId: SHEET, range: 'Sessions!B:J' });
  let n = 0;
  for (const row of (r.data.values || []).slice(2)) {
    if ((row[3] || '').trim().toLowerCase() !== name.trim().toLowerCase()) continue;
    if ((row[8] || '').trim() === 'Yes' || (row[4] || '').trim() === 'Waitlist' || (row[7] || '').trim() !== 'No') continue;
    if (sameDate(row[0], beforeSheetDate)) continue;
    const d = new Date(normDate(row[0]) + 'T00:00:00'); if (!isNaN(d) && d >= cutoff) n++;
  }
  return n;
}

async function getStrikeCount(s, name) {
  const cutoff = new Date();
  cutoff.setMonth(cutoff.getMonth() - 3);
  const r = await s.spreadsheets.values.get({ spreadsheetId: SHEET, range: 'Sessions!B:J' });
  let strikes = 0;
  for (const row of (r.data.values || []).slice(2)) {
    if ((row[3] || '').trim().toLowerCase() !== name.trim().toLowerCase()) continue;
    if ((row[8] || '').trim() === 'Yes') continue; // host
    if ((row[7] || '').trim() !== 'No') continue;  // not a no-show
    try { if (new Date(row[0]) >= cutoff) strikes++; } catch {}
  }
  return strikes;
}

export async function GET() {
  try {
    const s = getSheets();

    const [pr, sessions] = await Promise.all([
      s.spreadsheets.values.get({ spreadsheetId: SHEET, range: 'Players!B:H' }),
      getSessions(s),
    ]);

    const players = (pr.data.values || []).slice(2)
      .filter(r => r[0]?.trim() && r[0].trim() !== 'Name')
      .map(r => ({
        name: r[0].trim(),
        gender: r[1] || '',
        rating: r[2] || '',
        level: r[3] || '',
        setter: r[4] || '',
        attack: r[5] || '',
        receive: r[6] || '',
      }));

    // Unpaid 24 hours before the game → moved to the waitlist (club rule: pay by bank transfer or Aani 24h ahead)
    for (const sess of sessions) {
      if (!sess.date || !sess.time) continue;
      try {
        const timeStr = sess.time.split('–')[0].trim();
        const [timePart, meridiem] = timeStr.split(' ');
        let [h, m] = timePart.split(':').map(Number);
        if (meridiem === 'PM' && h !== 12) h += 12;
        if (meridiem === 'AM' && h === 12) h = 0;
        const [yr, mo, dy] = sess.date.split('-').map(Number);
        const sessTime = new Date(yr, mo - 1, dy, h, m || 0);
        const diff = sessTime - Date.now();
        if (diff >= 0 && diff <= 24 * 3600 * 1000) {
          const fd = toSheetDate(sess.date);
          const sr = await s.spreadsheets.values.get({ spreadsheetId: SHEET, range: 'Sessions!A:K' });
          for (let i = 2; i < sr.data.values.length; i++) {
            const row = sr.data.values[i];
            if (!sameDate(row[1], fd)) continue;
            if (!(row[4] || '').trim() || row[4].trim() === '—') continue;
            if ((row[9] || '').trim() === 'Yes') continue; // host
            if ((row[5] || '').trim() === 'Waitlist') continue;
            // Only bump players who are fully unpaid (not Cash — they've confirmed to pay on the night)
            const paidVal = (row[3] || '').trim();
            if (paidVal === 'No') {
              await s.spreadsheets.values.update({
                spreadsheetId: SHEET, range: `Sessions!F${i + 1}`,
                valueInputOption: 'RAW', requestBody: { values: [['Waitlist']] },
              });
            }
          }
        }
      } catch {}
    }

    return NextResponse.json({ players, sessions });
  } catch (e) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

// Which logged-in roles may use each action. Anything not listed is public
// (sign up, add friend request, self-remove before the 24h cut-off).
const STAFF_ACTIONS = {
  publish: ['admin', 'host'], close: ['admin', 'host'],
  update_signup: ['admin', 'host'], rate_player: ['admin', 'host'], mark_host: ['admin', 'host'],
  bump_to_waitlist: ['admin', 'host'], promote_waitlist: ['admin', 'host'],
  save_teams: ['admin', 'host'], load_teams: ['admin', 'host'],
  archive: ['admin'], debug_date: ['admin'], cancel_session: ['admin'],
};
const NOT_LOGGED = new Set(['load_teams', 'debug_date', 'version']);

// Session start (UAE time, UTC+4) within the next 24 hours?
function startsWithin24h(sess) {
  try {
    const [timePart, meridiem] = String(sess.time || '8:00 PM').split('–')[0].trim().split(' ');
    let [h, m] = timePart.split(':').map(Number);
    if (meridiem === 'PM' && h !== 12) h += 12;
    if (meridiem === 'AM' && h === 12) h = 0;
    const [y, mo, d] = sess.date.split('-').map(Number);
    const startUtc = Date.UTC(y, mo - 1, d, h - 4, m || 0);
    const diff = startUtc - Date.now();
    return diff <= 24 * 3600 * 1000;
  } catch { return false; }
}

function describe(body) {
  const b = body || {};
  const who = b.name || b.player || '';
  const bits = [b.date, who, b.field ? `${b.field} → ${b.value}` : '', b.session?.date ? `${b.session.title || ''} ${b.session.date}` : ''];
  return bits.filter(Boolean).join(' · ');
}

export async function POST(req) {
  try {
    const body = await req.json();
    const s = getSheets();
    const me = await getMe(s, req);
    const allowed = STAFF_ACTIONS[body.action];
    if (allowed && !can(me, ...allowed)) {
      return NextResponse.json({ error: me ? 'You don\'t have access to that' : 'Please log in' }, { status: me ? 403 : 401 });
    }
    if (body.action === 'remove' && !can(me, 'admin', 'host')) {
      const sess = (await getSessions(s)).find(x => x.date === body.date);
      if (sess && startsWithin24h(sess)) {
        return NextResponse.json({ error: 'Less than 24 hours to go — please message the organiser to cancel.' }, { status: 403 });
      }
    }
    if (me && (allowed || body.action === 'remove') && !NOT_LOGGED.has(body.action)) {
      await logActivity(s, me, body.action, describe(body));
    }

    // ── publish ──────────────────────────────────────────────
    if (body.action === 'publish') {
      const sessions = await getSessions(s);
      const { session } = body;
      const idx = sessions.findIndex(x => x.id === session.id);
      if (idx >= 0) {
        const oldMax = sessions[idx].maxGames || 0;
        sessions[idx] = session;
        await saveSessions(s, sessions);
        // Auto-promote waitlist if max increased
        if (session.maxGames > oldMax && session.date) {
          const fd = toSheetDate(session.date);
          const sr = await s.spreadsheets.values.get({ spreadsheetId: SHEET, range: 'Sessions!A:K' });
          const rows = sr.data.values || [];
          const confirmed = rows.slice(2).filter(r =>
            sameDate(r[1], fd) && r[4]?.trim() && r[5] !== 'Waitlist' && r[9] !== 'Yes'
          ).length;
          const toFill = Math.min(session.maxGames - oldMax, session.maxGames - confirmed);
          const wl = rows.slice(2).filter(r => sameDate(r[1], fd) && r[4]?.trim() && r[5] === 'Waitlist');
          for (let i = 0; i < Math.min(toFill, wl.length); i++) {
            const wi = rows.indexOf(wl[i]);
            await s.spreadsheets.values.update({
              spreadsheetId: SHEET, range: `Sessions!F${wi + 1}`,
              valueInputOption: 'RAW', requestBody: { values: [['Games Only']] },
            });
          }
        }
      } else {
        sessions.push(session);
        await saveSessions(s, sessions);
      }
      return NextResponse.json({ success: true });
    }

    // ── close ────────────────────────────────────────────────
    if (body.action === 'close') {
      const sessions = await getSessions(s);
      await saveSessions(s, sessions.filter(x => x.id !== body.sessionId));
      return NextResponse.json({ success: true });
    }

    // ── cancel: off the sign-up page, and the game counts as 0 in the money (no court cost, no income, no host credit)
    if (body.action === 'cancel_session') {
      const sessions = await getSessions(s);
      const sess = sessions.find(x => x.id === body.sessionId);
      const date = sess?.date || body.date;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) return NextResponse.json({ error: 'Session not found' }, { status: 400 });
      await saveSessions(s, sessions.filter(x => x.id !== body.sessionId));
      await setGameCancelled(s, date, true);
      return NextResponse.json({ success: true });
    }

    // ── signup ───────────────────────────────────────────────
    if (body.action === 'signup') {
      const { date, name, type, amount, isNew, friend, useFree, usePackGame } = body;
      const fd = toSheetDate(date);
      const ts = nowTs();

      // Server-side duplicate check
      const sr = await s.spreadsheets.values.get({ spreadsheetId: SHEET, range: 'Sessions!B:F' });
      const existing = (sr.data.values || []).slice(2).find(r =>
        sameDate(r[0], fd) && r[3]?.trim().toLowerCase() === name.trim().toLowerCase()
      );
      if (existing) return NextResponse.json({ error: 'duplicate' }, { status: 400 });

      // Strike check
      const strikes = await getStrikeCount(s, name);
      if (strikes >= 3 && type !== 'Waitlist') {
        return NextResponse.json({ error: 'strike_block', strikes }, { status: 400 });
      }

      // Get player rating
      const pr = await s.spreadsheets.values.get({ spreadsheetId: SHEET, range: 'Players!B:D' });
      const pm = (pr.data.values || []).slice(2).find(r =>
        r[0]?.trim().toLowerCase() === name.trim().toLowerCase()
      );
      const rating = pm?.[2] || '';

      // Check if player is a host for this session
      const sessions = await getSessions(s);
      const sess = sessions.find(s => s.date === date);
      const hostNames = (sess?.hosts || '').split(',').map(h => h.trim().toLowerCase());
      const isHost = hostNames.includes(name.trim().toLowerCase());
      const finalHost = isHost ? 'Yes' : 'No';
      // Missed a game recently → waitlist until they pay by bank transfer (staff then promote them)
      // Loyalty card: a free game (amount 0, paid) if they've earned one
      let freeUsed = false;
      if (useFree && !isHost && type !== 'Waitlist') {
        try { freeUsed = (await loyaltyFor(s, SHEET, name)).available > 0; } catch {}
      }
      // Game pack: paid ahead, so this game is paid (a normal 35 AED game) and one game comes off the pack
      let pack = null;
      if (usePackGame && !isHost && !freeUsed && type === 'Games Only') {
        try { pack = packFor(await readPacks(s), name, date); } catch {}
      }
      // Missed a game recently → waitlist until they pay by bank transfer (a pack or free game counts as paid)
      const payFirst = !isHost && !freeUsed && !pack && type !== 'Waitlist' && !can(me, 'admin', 'host') && (await getRecentNoShows(s, name, fd)) > 0;
      const finalType = isHost ? (type === 'Waitlist' ? 'Games Only' : type) : payFirst ? 'Waitlist' : type;
      const finalAmount = isHost || freeUsed ? 0 : amount;
      const finalPaid = isHost || freeUsed || pack ? 'Yes' : 'No';

      const row = await findNextRow(s);
      await s.spreadsheets.values.update({
        spreadsheetId: SHEET, range: `Sessions!A${row}:K${row}`,
        valueInputOption: 'USER_ENTERED',
        requestBody: { values: [['', fd, finalAmount, finalPaid, name.trim(), finalType, rating, pack ? 'Confirmed' : 'Pending', 'Yes', finalHost, ts]] },
      });
      if (pack) await usePack(s, pack, date);

      // Friend request
      if (friend?.trim()) {
        const cr = await s.spreadsheets.values.get({ spreadsheetId: SHEET, range: 'Config!A1:B500' });
        const crows = cr.data.values || [];
        const key = `fr_${date}`;
        const ci = crows.findIndex(r => r[0] === key);
        let existing = [];
        if (ci >= 0 && crows[ci][1]) { try { existing = JSON.parse(crows[ci][1]); } catch {} }
        existing.push({ name: name.trim(), with: friend.trim() });
        if (ci >= 0) {
          await s.spreadsheets.values.update({ spreadsheetId: SHEET, range: `Config!B${ci + 1}`, valueInputOption: 'RAW', requestBody: { values: [[JSON.stringify(existing)]] } });
        } else {
          await s.spreadsheets.values.append({ spreadsheetId: SHEET, range: 'Config!A:B', valueInputOption: 'RAW', requestBody: { values: [[key, JSON.stringify(existing)]] } });
        }
      }

      // New player
      if (isNew) {
        await s.spreadsheets.values.append({
          spreadsheetId: SHEET, range: 'Players!A:K',
          valueInputOption: 'USER_ENTERED',
          requestBody: { values: [['', name.trim(), '', '', '', '', '', '', 'New — set rating', fd]] },
        });
      }

      return NextResponse.json({ success: true, strikes, isHost, payFirst, freeUsed, packUsed: !!pack, packLeft: pack ? pack.left - 1 : undefined, wanted: payFirst ? type : undefined });
    }

    // ── remove ───────────────────────────────────────────────
    if (body.action === 'remove') {
      const { date, name, title, late } = body;
      const fd = toSheetDate(date);
      const ts = nowTs();

      // Read full sheet
      const sr = await s.spreadsheets.values.get({ spreadsheetId: SHEET, range: 'Sessions!A:K' });
      const rows = sr.data.values || [];

      // Find player — search every row, log all date values to debug
      let playerSheetRow = -1;
      let ctype = '';
      for (let i = 0; i < rows.length; i++) {
        const rowDate = (rows[i][1]||'').trim();
        const rowName = (rows[i][4]||'').trim();
        if (rowName === name && sameDate(rowDate, fd)) {
          playerSheetRow = i + 1;
          ctype = (rows[i][5]||'').trim();
          break;
        }
      }

      // If not found with exact date match, try partial match (handles Sept vs Sep)
      if (playerSheetRow < 0) {
        for (let i = 0; i < rows.length; i++) {
          const rowDate = (rows[i][1]||'').trim().replace('Sept','Sep');
          const rowName = (rows[i][4]||'').trim();
          if (rowName === name && sameDate(rowDate, fd)) {
            playerSheetRow = i + 1;
            ctype = (rows[i][5]||'').trim();
            break;
          }
        }
      }

      if (playerSheetRow < 0) {
        return NextResponse.json({ success: false, error: `Player ${name} not found for date ${fd}` });
      }

      const isMain = ctype === 'Games Only' || ctype === 'Training + Games';

      // Clear the player row
      await s.spreadsheets.values.update({
        spreadsheetId: SHEET,
        range: `Sessions!A${playerSheetRow}:K${playerSheetRow}`,
        valueInputOption: 'RAW',
        requestBody: { values: [['','','','','','','','','','','']] },
      });

      // Re-read sheet fresh
      const sr2 = await s.spreadsheets.values.get({ spreadsheetId: SHEET, range: 'Sessions!A:K' });
      const rows2 = sr2.data.values || [];

      // Find first waitlist player for this date
      let promoted = null;
      if (isMain) {
        for (let i = 0; i < rows2.length; i++) {
          const r = rows2[i];
          const rDate = (r[1]||'').trim().replace('Sept','Sep');
          const rName = (r[4]||'').trim();
          const rType = (r[5]||'').trim();
          if (!sameDate(rDate, fd)) continue;
          if (!rName || rName === '—') continue;
          if (rType !== 'Waitlist') continue;
          // Found — promote them
          const wlRow = i + 1;
          await s.spreadsheets.values.update({
            spreadsheetId: SHEET, range: `Sessions!F${wlRow}`,
            valueInputOption: 'RAW', requestBody: { values: [['Games Only']] },
          });
          // Set amount if it was 0 (waitlist players often have 0)
          const wlAmount = parseFloat(r[2]||0);
          if (wlAmount === 0) {
            await s.spreadsheets.values.update({
              spreadsheetId: SHEET, range: `Sessions!C${wlRow}`,
              valueInputOption: 'RAW', requestBody: { values: [[35]] },
            });
          }
          // Update status based on paid value
          const paidVal = (r[3]||'No').trim();
          const newStatus = paidVal==='Yes' ? 'Confirmed' : paidVal==='Cash' ? 'Cash - collect' : 'Pending';
          await s.spreadsheets.values.update({
            spreadsheetId: SHEET, range: `Sessions!H${wlRow}`,
            valueInputOption: 'RAW', requestBody: { values: [[newStatus]] },
          });
          promoted = rName;
          break;
        }
      }

      // A game paid from a pack goes back on the pack
      let refunded = false;
      try { refunded = await refundPack(s, name, normDate(fd) || date); } catch {}

      // Log cancellation
      try {
        await s.spreadsheets.values.append({
          spreadsheetId: SHEET, range: 'Cancellations!A:G',
          valueInputOption: 'USER_ENTERED',
          requestBody: { values: [[ts, name, fd, title||'', ctype, promoted||'', late?'Yes':'No']] },
        });
      } catch {}

      return NextResponse.json({ success: true, promoted, refunded });
    }


    // ── update paid/attended ─────────────────────────────────
    if (body.action === 'update_signup') {
      const { date, name, field, value, type } = body;
      // History sends dates like "05 Dec 2026"; the session screens send "2026-12-05". Accept both.
      const iso = normDate(date);
      const colMap = { paid: 'D', attended: 'I' };
      const col = colMap[field];
      if (!col) return NextResponse.json({ error: 'bad field' }, { status: 400 });
      if (!iso) return NextResponse.json({ error: 'Unknown date' }, { status: 400 });
      // Past sessions may have been moved to an Archive_ tab, so look there too.
      const meta = await s.spreadsheets.get({ spreadsheetId: SHEET, fields: 'sheets.properties.title' });
      const tabs = ['Sessions', ...meta.data.sheets.map(x => x.properties.title).filter(t => t.startsWith('Archive_'))];
      const who = String(name || '').trim().toLowerCase();
      let hit = null;
      for (const tab of tabs) {
        const sr = await s.spreadsheets.values.get({ spreadsheetId: SHEET, range: `'${tab}'!A:K` });
        const rows = sr.data.values || [];
        const match = r => sameDate(r[1], iso) && String(r[4] || '').trim().toLowerCase() === who;
        let ri = type ? rows.findIndex(r => match(r) && String(r[5] || '').trim() === type) : -1;
        if (ri < 0) ri = rows.findIndex(match);
        if (ri >= 0) { hit = { tab, ri, row: rows[ri] }; break; }
      }
      if (!hit) return NextResponse.json({ error: `Couldn't find ${name} on ${date}` }, { status: 404 });
      const { tab, ri, row } = hit;
      const isHost    = (row[9] || '').trim() === 'Yes';
      const attended  = field === 'attended' ? value : (row[8] || 'Yes').trim();
      const paid      = field === 'paid'     ? value : (row[3] || 'No').trim();
      let status = 'Pending';
      if (isHost)                          status = 'Host';
      else if (attended === 'No')          status = 'No-Show';
      else if (paid === 'Yes')             status = 'Confirmed';
      else if (paid === 'Cash')            status = 'Cash - collect';
      await s.spreadsheets.values.batchUpdate({ spreadsheetId: SHEET, requestBody: { valueInputOption: 'RAW', data: [
        { range: `'${tab}'!${col}${ri + 1}`, values: [[value]] },
        { range: `'${tab}'!H${ri + 1}`, values: [[status]] },
      ] } });
      return NextResponse.json({ success: true });
    }

    // ── rate player ──────────────────────────────────────────
    if (body.action === 'rate_player') {
      const { name, field, value } = body;
      const colMap = { rating: 'D', setter: 'F', attack: 'G', receive: 'H' };
      const col = colMap[field];
      if (!col) return NextResponse.json({ error: 'bad field' }, { status: 400 });
      const pr = await s.spreadsheets.values.get({ spreadsheetId: SHEET, range: 'Players!B:B' });
      const rows = pr.data.values || [];
      const ri = rows.findIndex(r => r[0]?.trim().toLowerCase() === name.trim().toLowerCase());
      if (ri >= 0) {
        await s.spreadsheets.values.update({
          spreadsheetId: SHEET, range: `Players!${col}${ri + 1}`,
          valueInputOption: 'RAW', requestBody: { values: [[value]] },
        });
      }
      return NextResponse.json({ success: true });
    }

    // ── mark as host ─────────────────────────────────────────
    if (body.action === 'mark_host') {
      const { date, name, isHost } = body;
      const fd = toSheetDate(date);
      const sr = await s.spreadsheets.values.get({ spreadsheetId: SHEET, range: 'Sessions!A:K' });
      const rows = sr.data.values || [];
      const ri = rows.findIndex(r => sameDate(r[1], fd) && r[4]?.trim() === name);
      if (ri >= 0) {
        // Host=Yes/No, Paid=Yes/No, Amount=0 if host, Status
        const amount  = isHost ? 0 : (parseFloat(rows[ri][2]) || 0);
        const paid    = isHost ? 'Yes' : 'No';
        const status  = isHost ? 'Host' : 'Pending';
        const hostVal = isHost ? 'Yes' : 'No';
        await s.spreadsheets.values.update({
          spreadsheetId: SHEET, range: `Sessions!C${ri+1}:J${ri+1}`,
          valueInputOption: 'RAW',
          requestBody: { values: [[amount, paid, rows[ri][4], rows[ri][5], rows[ri][6], status, rows[ri][8], hostVal]] },
        });
      }
      return NextResponse.json({ success: true });
    }

    // ── bump to waitlist (10h rule) ──────────────────────────
    if (body.action === 'bump_to_waitlist') {
      const { date, name, title } = body;
      const fd = toSheetDate(date);
      const ts = nowTs();

      const sr = await s.spreadsheets.values.get({ spreadsheetId: SHEET, range: 'Sessions!A:K' });
      const rows = sr.data.values || [];

      // Find player row
      let playerIdx = -1;
      let oldType = '';
      let playerRow = null;
      for (let i = 0; i < rows.length; i++) {
        if (sameDate(rows[i][1], fd) && (rows[i][4]||'').trim() === name) {
          playerIdx = i;
          oldType = (rows[i][5]||'').trim();
          playerRow = rows[i];
          break;
        }
      }
      if (playerIdx < 0) return NextResponse.json({ success: true });

      const isMain = oldType === 'Games Only' || oldType === 'Training + Games';

      // Step 1: Clear the player's original row
      await s.spreadsheets.values.update({
        spreadsheetId: SHEET,
        range: `Sessions!A${playerIdx + 1}:K${playerIdx + 1}`,
        valueInputOption: 'RAW',
        requestBody: { values: [['','','','','','','','','','','']] },
      });

      // Step 2: Add player as Waitlist on the next free row (same as a normal sign-up).
      // values.append is not used here: column A is blank on app rows, so Sheets' table
      // detection could start the row in column B and shift every value one column right.
      // Amount=0, Paid=No, Name, Type=Waitlist, Rating, Status=Pending, Attended=Yes, Host=No, SignedAt=original
      const wlRow = await findNextRow(s);
      await s.spreadsheets.values.update({
        spreadsheetId: SHEET, range: `Sessions!A${wlRow}:K${wlRow}`,
        valueInputOption: 'RAW',
        requestBody: { values: [[
          '',
          fd,
          '0',
          'No',
          name,
          'Waitlist',
          playerRow[6]||'',
          'Pending',
          'Yes',
          'No',
          playerRow[10]||''
        ]] },
      });

      // Step 3: Re-read and promote first waitlist player (not the one we just moved)
      let promoted = null;
      if (isMain) {
        const sr2 = await s.spreadsheets.values.get({ spreadsheetId: SHEET, range: 'Sessions!A:K' });
        const rows2 = sr2.data.values || [];
        for (let i = 0; i < rows2.length; i++) {
          const r = rows2[i];
          if (!sameDate(r[1], fd)) continue;
          if (!(r[4]||'').trim() || (r[4]||'').trim() === '—') continue;
          if ((r[5]||'').trim() !== 'Waitlist') continue;
          if ((r[4]||'').trim() === name) continue; // skip bumped player
          // Promote — keep their existing paid status (could be Cash)
          const wlRow = i + 1;
          await s.spreadsheets.values.update({
            spreadsheetId: SHEET, range: `Sessions!F${wlRow}`,
            valueInputOption: 'RAW', requestBody: { values: [['Games Only']] },
          });
          await s.spreadsheets.values.update({
            spreadsheetId: SHEET, range: `Sessions!H${wlRow}`,
            valueInputOption: 'RAW',
            // Status depends on their paid value
            requestBody: { values: [[(r[3]||'No').trim() === 'No' ? 'Pending' : 'Confirmed']] },
          });
          promoted = (r[4]||'').trim();
          break;
        }
      }

      // Log
      try {
        await s.spreadsheets.values.append({
          spreadsheetId: SHEET, range: 'Cancellations!A:G',
          valueInputOption: 'USER_ENTERED',
          requestBody: { values: [[ts, name, fd, title||'', oldType, promoted||'', 'Yes']] },
        });
      } catch {}

      return NextResponse.json({ success: true, promoted });
    }

    // ── save teams ───────────────────────────────────────────
    if (body.action === 'save_teams') {
      const { date, teams } = body;
      const fd = toSheetDate(date);

      // Read existing Teams sheet
      const tr = await s.spreadsheets.values.get({ spreadsheetId: SHEET, range: 'Teams!A:F' });
      const trows = tr.data.values || [];

      // Keep rows that are NOT for this date (preserve other sessions' teams)
      const toKeep = trows.filter((r, i) => {
        if (i < 3) return true; // keep header rows
        const rDate = (r[1]||'').trim().replace('Sept','Sep');
        return !sameDate(rDate, fd);
      });

      // Build new rows for this date
      const newRows = [];
      let n = 1;
      for (const t of teams) {
        for (const p of t.players) {
          newRows.push([n++, fd, p.name, t.color, p.setter ? 'Setter' : 'Player', p.rating||'']);
        }
      }

      // Write back: kept rows + new rows, pad to clear leftovers
      const allRows = [...toKeep, ...newRows];
      const maxRow = Math.max(allRows.length, trows.length) + 5;
      while (allRows.length < maxRow) allRows.push(['','','','','','']);

      await s.spreadsheets.values.update({
        spreadsheetId: SHEET, range: 'Teams!A1',
        valueInputOption: 'USER_ENTERED', requestBody: { values: allRows },
      });
      return NextResponse.json({ success: true });
    }

    // ── archive ──────────────────────────────────────────────
    if (body.action === 'archive') {
      const cutoff = new Date();
      cutoff.setMonth(cutoff.getMonth() - 3);
      const sr = await s.spreadsheets.values.get({ spreadsheetId: SHEET, range: 'Sessions!A:K' });
      const rows = sr.data.values || [];
      const headers = rows.slice(0, 2);
      const dataRows = rows.slice(2);
      const toArchive = [], toKeep = [];
      for (const row of dataRows) {
        if (!row[1] || !row[4]) { toKeep.push(row); continue; }
        try {
          const months = { Jan:0,Feb:1,Mar:2,Apr:3,May:4,Jun:5,Jul:6,Aug:7,Sep:8,Oct:9,Nov:10,Dec:11 };
          const [, dy, mo, yr] = row[1].trim().match(/(\d+)\s+(\w+)\s+(\d+)/) || [];
          const d = new Date(yr, months[mo], dy);
          if (!isNaN(d) && d < cutoff) toArchive.push(row);
          else toKeep.push(row);
        } catch { toKeep.push(row); }
      }
      if (toArchive.length === 0) return NextResponse.json({ success: true, archived: 0 });
      const archiveName = `Archive_${cutoff.toLocaleString('en-GB', { month: 'short', year: 'numeric' }).replace(' ', '_')}`;
      try {
        await s.spreadsheets.batchUpdate({
          spreadsheetId: SHEET,
          requestBody: { requests: [{ addSheet: { properties: { title: archiveName } } }] },
        });
      } catch {}
      await s.spreadsheets.values.update({
        spreadsheetId: SHEET, range: `'${archiveName}'!A1`,
        valueInputOption: 'USER_ENTERED', requestBody: { values: [...headers, ...toArchive] },
      });
      const clearRows = [...headers, ...toKeep, ...toArchive.map(() => ['','','','','','','','','','',''])];
      await s.spreadsheets.values.update({
        spreadsheetId: SHEET, range: 'Sessions!A1',
        valueInputOption: 'USER_ENTERED', requestBody: { values: clearRows },
      });
      return NextResponse.json({ success: true, archived: toArchive.length, archiveName });
    }

    // ── debug: see raw sheet rows for a date ────────────────
    if (body.action === 'debug_date') {
      const { date } = body;
      const fd = toSheetDate(date);
      const sr = await s.spreadsheets.values.get({ spreadsheetId: SHEET, range: 'Sessions!A:K' });
      const rows = sr.data.values || [];
      const matching = rows.map((r, i) => ({
        sheetRow: i + 1,
        date: r[1]||'',
        paid: r[3]||'',
        name: r[4]||'',
        type: r[5]||'',
        status: r[7]||'',
      })).filter(r => sameDate(r.date, fd));
      return NextResponse.json({ fd, matching });
    }

    // ── load teams for a date ────────────────────────────────
    if (body.action === 'load_teams') {
      const { date } = body;
      const fd = toSheetDate(date);
      const tr = await s.spreadsheets.values.get({ spreadsheetId: SHEET, range: 'Teams!A:F' });
      const trows = tr.data.values || [];
      // Collect rows for this date
      const teamMap = {};
      for (let i = 3; i < trows.length; i++) {
        const r = trows[i];
        const rDate = (r[1]||'').trim().replace('Sept','Sep');
        const rName = (r[2]||'').trim();
        const rColor = (r[3]||'').trim();
        const rRole = (r[4]||'').trim();
        const rRating = (r[5]||'').trim();
        if (!sameDate(rDate, fd) || !rName || !rColor) continue;
        if (!teamMap[rColor]) teamMap[rColor] = [];
        teamMap[rColor].push({
          name: rName,
          setter: rRole === 'Setter',
          rating: rRating,
        });
      }
      const teams = Object.entries(teamMap).map(([color, players]) => ({ color, players }));
      return NextResponse.json({ success: true, teams });
    }

    // version check
    if (body.action === 'version') {
      return NextResponse.json({ version: '14-SEP-2026-v4' });
    }

    // ── promote waitlist player (first or specific name) ────────
    if (body.action === 'promote_waitlist') {
      const { date, name } = body; // name is optional — if provided, promote that specific player
      const fd = toSheetDate(date);
      const sr = await s.spreadsheets.values.get({ spreadsheetId: SHEET, range: 'Sessions!A:K' });
      const rows = sr.data.values || [];

      // Find the target player
      let target = null;
      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        const rDate = (r[1]||'').trim().replace('Sept','Sep');
        const rName = (r[4]||'').trim();
        const rType = (r[5]||'').trim();
        if (!sameDate(rDate, fd)) continue;
        if (!rName || rName === '—') continue;
        if (rType !== 'Waitlist') continue;
        // If specific name requested, match it; otherwise take first waitlist player
        if (name && rName !== name) continue;
        target = { sheetRow: i+1, name: rName, paid: (r[3]||'No').trim(), amount: parseFloat(r[2]||0) };
        break;
      }

      if (!target) {
        return NextResponse.json({ success: false, error: `No waitlist player found${name?' named '+name:''}` });
      }

      // Promote: set type to Games Only
      await s.spreadsheets.values.update({
        spreadsheetId: SHEET, range: `Sessions!F${target.sheetRow}`,
        valueInputOption: 'RAW', requestBody: { values: [['Games Only']] },
      });

      // Set amount to 35 if it was 0 and player hasn't paid
      if (target.amount === 0 && target.paid === 'No') {
        await s.spreadsheets.values.update({
          spreadsheetId: SHEET, range: `Sessions!C${target.sheetRow}`,
          valueInputOption: 'RAW', requestBody: { values: [[35]] },
        });
      }

      // Update status
      const newStatus = target.paid==='Yes'?'Confirmed':target.paid==='Cash'?'Cash - collect':'Pending';
      await s.spreadsheets.values.update({
        spreadsheetId: SHEET, range: `Sessions!H${target.sheetRow}`,
        valueInputOption: 'RAW', requestBody: { values: [[newStatus]] },
      });

      return NextResponse.json({ success: true, promoted: target.name });
    }

    return NextResponse.json({ error: 'unknown action' }, { status: 400 });
  } catch (e) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

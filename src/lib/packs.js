// Social game packs: players pay ahead for 5 or 10 games (175 / 350 AED, no discount), valid 3 months.
// Keri adds a pack when the transfer arrives. Each sign-up paid from a pack is a normal paid game
// (35 AED, Paid Yes), so money and the loyalty card count it like any other game; the pack itself
// only keeps the count. Cancelling a game paid from a pack gives the game back.
import { SHEET, rng, ensureTabs } from '@/lib/sheets';
import { genId } from '@/lib/kidsData';
import { normDate } from '@/lib/dates';

export const PACKS = { title: 'Game Packs', cols: ['id', 'date', 'player', 'games', 'price', 'validUntil', 'used', 'usedDates', 'method', 'notes', 'by'],
  head: ['ID', 'Paid on', 'Player', 'Games', 'Price (AED)', 'Valid until', 'Games used', 'Games used on (dates)', 'Paid by (Bank / Aani)', 'Notes', 'Added by'] };
export const PACK_OPTIONS = [{ games: 5, price: 175 }, { games: 10, price: 350 }];
export const PACK_MONTHS = 3;
const key = n => String(n || '').trim().toLowerCase().replace(/\s+/g, ' ');

export async function readPacks(s) {
  await ensureTabs(s, [PACKS]);
  const r = await s.spreadsheets.values.get({ spreadsheetId: SHEET, range: rng(PACKS.title, 'A2:K') });
  return (r.data.values || []).map((x, i) => {
    const o = { row: i + 2 }; PACKS.cols.forEach((c, j) => { o[c] = String(x[j] ?? '').trim(); });
    o.games = Number(o.games) || 0; o.used = Number(o.used) || 0; o.left = Math.max(0, o.games - o.used);
    o.dates = o.usedDates ? o.usedDates.split(',').map(d => d.trim()).filter(Boolean) : [];
    return o;
  }).filter(o => o.id && o.player);
}
// The pack to use for a game on `date` (YYYY-MM-DD): valid on that date, games left, oldest first
export function packFor(packs, name, date) {
  return packs.filter(p => key(p.player) === key(name) && p.left > 0 && p.date <= date && date <= p.validUntil)
    .sort((a, b) => a.validUntil.localeCompare(b.validUntil))[0] || null;
}
export function packSummary(packs, name, today) {
  const mine = packs.filter(p => key(p.player) === key(name) && p.left > 0 && today <= p.validUntil);
  if (!mine.length) return null;
  return { left: mine.reduce((t, p) => t + p.left, 0), until: mine.map(p => p.validUntil).sort().slice(-1)[0] };
}
async function write(s, p) {
  await s.spreadsheets.values.update({ spreadsheetId: SHEET, range: rng(PACKS.title, `A${p.row}:K${p.row}`), valueInputOption: 'RAW',
    requestBody: { values: [PACKS.cols.map(c => c === 'usedDates' ? p.dates.join(',') : c === 'used' ? String(p.dates.length) : String(p[c] ?? ''))] } });
}
export async function usePack(s, p, date) { p.dates = [...p.dates, date]; await write(s, p); }
// Gives back a game when a sign-up paid from a pack is cancelled. Returns true if one was given back.
export async function refundPack(s, name, date) {
  const p = (await readPacks(s)).find(x => key(x.player) === key(name) && x.dates.includes(date));
  if (!p) return false;
  const i = p.dates.lastIndexOf(date); p.dates = p.dates.filter((_, j) => j !== i); await write(s, p); return true;
}
// A new pack first pays the player's unpaid social games (oldest first), then the rest stays on the pack.
// Unpaid = Paid "No", amount > 0, not host, not waitlist, not cancelled (no-shows still owe, so they count).
export async function settleUnpaid(s, pack) {
  const r = await s.spreadsheets.values.get({ spreadsheetId: SHEET, range: 'Sessions!A:K' });
  const rows = r.data.values || [];
  const owed = [];
  for (let i = 3; i < rows.length; i++) {
    const row = rows[i] || [];
    if (key(row[4]) !== key(pack.player)) continue;
    const paid = String(row[3] || '').trim(), amt = Number(row[2]) || 0;
    const type = String(row[5] || '').trim(), status = String(row[7] || '').trim(), host = String(row[9] || '').trim();
    if (paid !== 'No' || amt <= 0 || host === 'Yes' || type === 'Waitlist' || /cancel/i.test(status)) continue;
    const d = normDate(row[1]); if (!d) continue;
    owed.push({ row: i + 1, date: d, status });
  }
  owed.sort((a, b) => a.date.localeCompare(b.date));
  const use = owed.slice(0, pack.left);
  for (const o of use) {
    await s.spreadsheets.values.update({ spreadsheetId: SHEET, range: `Sessions!D${o.row}`, valueInputOption: 'RAW', requestBody: { values: [['Yes']] } });
    if (/pending/i.test(o.status))
      await s.spreadsheets.values.update({ spreadsheetId: SHEET, range: `Sessions!H${o.row}`, valueInputOption: 'RAW', requestBody: { values: [['Confirmed']] } });
    pack.dates.push(o.date);
  }
  if (use.length) await write(s, pack);
  return use.map(o => o.date);
}

// Undo: give games back to the pack (all, or one date). The games themselves stay as they are (paid).
export async function giveBack(s, id, date) {
  const p = (await readPacks(s)).find(x => x.id === id);
  if (!p) throw new Error('Pack not found');
  if (date) { const i = p.dates.lastIndexOf(date); if (i < 0) return p; p.dates = p.dates.filter((_, j) => j !== i); }
  else p.dates = [];
  await write(s, p); return p;
}

export async function addPack(s, { player, games, date, method, notes, by }) {
  const opt = PACK_OPTIONS.find(o => o.games === Number(games));
  if (!opt) throw new Error('Choose 5 or 10 games');
  const d = new Date(date + 'T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() + PACK_MONTHS);
  const until = d.toISOString().slice(0, 10);
  await ensureTabs(s, [PACKS]);
  const id = genId();
  await s.spreadsheets.values.append({ spreadsheetId: SHEET, range: rng(PACKS.title, 'A:K'), valueInputOption: 'RAW', insertDataOption: 'INSERT_ROWS',
    requestBody: { values: [[id, date, player.trim(), String(opt.games), String(opt.price), until, '0', '', method || '', notes || '', by || '']] } });
  const pack = (await readPacks(s)).find(p => p.id === id);
  return pack ? settleUnpaid(s, pack) : [];
}
export async function deletePack(s, id) {
  const p = (await readPacks(s)).find(x => x.id === id);
  if (!p) return;
  await s.spreadsheets.values.update({ spreadsheetId: SHEET, range: rng(PACKS.title, `A${p.row}:K${p.row}`), valueInputOption: 'RAW', requestBody: { values: [Array(11).fill('')] } });
}

// Social game packs: players pay ahead for 5 or 10 games (175 / 350 AED, no discount), valid 3 months.
// Keri adds a pack when the transfer arrives. Each sign-up paid from a pack is a normal paid game
// (35 AED, Paid Yes), so money and the loyalty card count it like any other game; the pack itself
// only keeps the count. Cancelling a game paid from a pack gives the game back.
import { SHEET, rng, ensureTabs } from '@/lib/sheets';
import { genId } from '@/lib/kidsData';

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
export async function addPack(s, { player, games, date, method, notes, by }) {
  const opt = PACK_OPTIONS.find(o => o.games === Number(games));
  if (!opt) throw new Error('Choose 5 or 10 games');
  const d = new Date(date + 'T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() + PACK_MONTHS);
  const until = d.toISOString().slice(0, 10);
  await ensureTabs(s, [PACKS]);
  await s.spreadsheets.values.append({ spreadsheetId: SHEET, range: rng(PACKS.title, 'A:K'), valueInputOption: 'RAW', insertDataOption: 'INSERT_ROWS',
    requestBody: { values: [[genId(), date, player.trim(), String(opt.games), String(opt.price), until, '0', '', method || '', notes || '', by || '']] } });
}
export async function deletePack(s, id) {
  const p = (await readPacks(s)).find(x => x.id === id);
  if (!p) return;
  await s.spreadsheets.values.update({ spreadsheetId: SHEET, range: rng(PACKS.title, `A${p.row}:K${p.row}`), valueInputOption: 'RAW', requestBody: { values: [Array(11).fill('')] } });
}

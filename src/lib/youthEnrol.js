// Adds a child to a youth club group (U15 / U18) with a term fee for their plan.
// Used by the website registration form and by "Registered" in Interested families.
import { writeKids, appendKids, genId } from '@/lib/kidsData';
import { suggestFee } from '@/lib/kids';
import { isoToday } from '@/lib/training';

// Offers: early bird until this date, and 10% off for a brother or sister already registered
export const EARLY_BIRD_UNTIL = '2026-12-20';
const EARLY_BIRD = { 'Twice a week': 150, 'Once a week': 100 };
const SIBLING_PCT = 10;
const digits = v => String(v || '').replace(/\D/g, '').slice(-9);

export const findYouthGroup = (data, key) => {
  const want = String(key || '').toUpperCase();
  if (!want) return null;
  return data.groups.find(x => x.active !== 'N' && x.name.toUpperCase().includes(want)) || data.groups.find(x => x.id === 'bisad-' + want.toLowerCase()) || null;
};

// player: the child's details (name, parentName, parentPhone, …). plan: 'Twice a week' | 'Once a week'. day: '1'..'5' for once a week.
// Returns the saved player. Writes players (and a fee if none exists yet for the current term).
export async function enrolYouth(s, data, g, player, plan, day, source) {
  const today = isoToday();
  const dup = data.players.find(p => p.groupId === g.id && p.status !== 'Left' && p.name.toLowerCase() === player.name.toLowerCase());
  const rec = { id: dup?.id || genId(), groupId: g.id, year: '', dob: '', parentEmail: '', medical: '', photo: '', notes: '',
    ...player, status: 'Active', joined: dup?.joined || today };
  if (dup) data.players = data.players.map(p => (p.id === dup.id ? { ...dup, ...rec } : p));
  else data.players.push(rec);
  await writeKids(s, 'players', data.players);

  // Term fee for the term that hasn't finished yet (prorated if the term has already started)
  const term = (data.terms || []).find(t => t.end >= today);
  if (term && !data.fees.some(x => x.termId === term.id && x.playerId === rec.id)) {
    const start = today > term.start ? today : term.start;
    const sg = suggestFee(term, g, plan, day, start);
    const early = today <= EARLY_BIRD_UNTIL ? EARLY_BIRD[plan] || 0 : 0;
    const youthIds = new Set(data.groups.filter(x => /u1[58]/i.test(x.name + ' ' + x.id)).map(x => x.id));
    const sibling = digits(rec.parentPhone) && data.players.some(p => p.id !== rec.id && p.status !== 'Left'
      && youthIds.has(p.groupId) && digits(p.parentPhone) === digits(rec.parentPhone));
    const sib = sibling ? Math.round((Number(sg.amount) - early) * SIBLING_PCT / 100) : 0;
    const why = [source, early && `Early bird -${early}`, sib && `Sibling ${SIBLING_PCT}% -${sib}`].filter(Boolean).join(' · ');
    await appendKids(s, 'fees', [{ id: genId(), termId: term.id, groupId: g.id, playerId: rec.id, plan, day, start,
      sessions: sg.sessions, rate: sg.rate, amount: sg.amount, discount: early + sib, notes: why }]);
  }
  return rec;
}

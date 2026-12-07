// Public endpoint for the website's youth club registration form.
// Adds the child to the right Kids group, with parent details and a term fee for the chosen plan.
import { NextResponse } from 'next/server';
import { getSheets, logActivity } from '@/lib/sheets';
import { readKids, writeKids, appendKids, genId } from '@/lib/kidsData';
import { suggestFee } from '@/lib/kids';
import { isoToday } from '@/lib/training';

export const dynamic = 'force-dynamic';

const ORIGINS = ['https://www.oasisvolleyballclub.com', 'https://oasisvolleyballclub.com'];
function cors(req) {
  const o = req.headers.get('origin') || '';
  return {
    'Access-Control-Allow-Origin': ORIGINS.includes(o) || o.startsWith('http://localhost') ? o : ORIGINS[0],
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    Vary: 'Origin',
  };
}
const reply = (req, body, status = 200) => NextResponse.json(body, { status, headers: cors(req) });
const clip = (v, n = 300) => String(v ?? '').trim().slice(0, n);
const DAY = { monday: '1', tuesday: '2', wednesday: '3', thursday: '4', friday: '5', saturday: '6', sunday: '0' };

export async function OPTIONS(req) {
  return new NextResponse(null, { status: 204, headers: cors(req) });
}

export async function POST(req) {
  try {
    let f = {};
    const type = req.headers.get('content-type') || '';
    if (type.includes('application/json')) f = await req.json();
    else { const fd = await req.formData(); fd.forEach((v, k) => { f[k] = v; }); }
    if (f.website) return reply(req, { ok: true }); // spam trap
    const name = `${clip(f.first_name, 60)} ${clip(f.last_name, 60)}`.trim();
    if (!name || !clip(f.parent_phone) || !clip(f.parent_name)) return reply(req, { ok: false, error: 'Missing name or parent details' }, 400);

    const s = getSheets();
    const data = await readKids(s);
    const want = clip(f.group, 10).toUpperCase(); // "U15" or "U18"
    const g = data.groups.find(x => x.active !== 'N' && x.name.toUpperCase().includes(want)) || data.groups.find(x => x.id === 'bisad-' + want.toLowerCase());
    if (!g) return reply(req, { ok: false, error: 'Group not found' }, 400);

    const today = isoToday();
    const dup = data.players.find(p => p.groupId === g.id && p.status !== 'Left' && p.name.toLowerCase() === name.toLowerCase());
    const plan = clip(f.plan) === 'Once a week' ? 'Once a week' : 'Twice a week';
    const day = plan === 'Once a week' ? (DAY[clip(f.day).toLowerCase()] ?? '') : '';
    const notes = ['Website registration', clip(f.gender, 20), clip(f.school, 120), clip(f.level, 60) && `Level: ${clip(f.level, 60)}`,
      `Plan: ${plan}${plan === 'Once a week' && f.day ? ` (${clip(f.day, 12)})` : ''}`,
      (clip(f.emergency_name) || clip(f.emergency_phone)) && `Emergency: ${clip(f.emergency_name, 80)} ${clip(f.emergency_phone, 30)}`.trim(),
      f.terms ? 'Terms agreed' : '', f.medical_consent ? 'First aid consent given' : ''].filter(Boolean).join(' · ');
    const player = {
      id: dup?.id || genId(), groupId: g.id, name, year: clip(f.school_year, 20), dob: clip(f.dob, 10),
      parentName: clip(f.parent_name, 100), parentPhone: clip(f.parent_phone, 30), parentEmail: clip(f.parent_email, 120),
      medical: /^(none|no|n\/a|-)?$/i.test(clip(f.medical)) ? '' : clip(f.medical, 500),
      photo: /^y/i.test(clip(f.photo_consent)) ? 'Y' : /^n/i.test(clip(f.photo_consent)) ? 'N' : '',
      status: 'Active', joined: today, notes,
    };
    if (dup) data.players = data.players.map(p => (p.id === dup.id ? { ...dup, ...player, joined: dup.joined || today } : p));
    else data.players.push(player);
    await writeKids(s, 'players', data.players);

    // Term fee for the term that hasn't finished yet (prorated if the term has already started)
    const term = (data.terms || []).find(t => t.end >= today);
    if (term && !data.fees.some(x => x.termId === term.id && x.playerId === player.id)) {
      const start = today > term.start ? today : term.start;
      const sg = suggestFee(term, g, plan, day, start);
      await appendKids(s, 'fees', [{ id: genId(), termId: term.id, groupId: g.id, playerId: player.id, plan, day, start,
        sessions: sg.sessions, rate: sg.rate, amount: sg.amount, discount: 0, notes: 'From website registration' }]);
    }
    await logActivity(s, { name: 'Website', role: 'public' }, 'youth registration', `${name} · ${g.name} · ${plan}`);
    return reply(req, { ok: true, group: g.name });
  } catch (e) {
    return reply(req, { ok: false, error: e.message }, 500);
  }
}

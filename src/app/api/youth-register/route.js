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
// Offers: early bird until this date, and 10% off for a brother or sister already registered
const EARLY_BIRD_UNTIL = '2026-12-20';
const EARLY_BIRD = { 'Twice a week': 150, 'Once a week': 100 };
const SIBLING_PCT = 10;
const digits = v => String(v || '').replace(/\D/g, '').slice(-9);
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
    // "Register your interest": just the basics, saved to the Youth Interest list (no group place, no fee)
    if (clip(f.mode, 20) === 'interest') {
      const age = parseInt(clip(f.age, 3), 10);
      const group = Number.isFinite(age) ? (age < 15 ? 'U15' : 'U18') : '';
      const data = await readKids(s);
      const phone = String(f.parent_phone).replace(/\D/g, '').slice(-9);
      const dupI = (data.interest || []).find(x => String(x.parentPhone).replace(/\D/g, '').slice(-9) === phone && x.child.toLowerCase() === name.toLowerCase());
      if (!dupI) await appendKids(s, 'interest', [{ id: genId(), date: new Date().toISOString().slice(0, 10), child: name,
        age: Number.isFinite(age) ? String(age) : '', group, parentName: clip(f.parent_name), parentPhone: clip(f.parent_phone, 30), status: '', notes: '' }]);
      return reply(req, { ok: true, group });
    }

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
      const early = today <= EARLY_BIRD_UNTIL ? EARLY_BIRD[plan] || 0 : 0;
      const youthIds = new Set(data.groups.filter(x => /u1[58]/i.test(x.name + ' ' + x.id)).map(x => x.id));
      const sibling = digits(player.parentPhone) && data.players.some(p => p.id !== player.id && p.status !== 'Left'
        && youthIds.has(p.groupId) && digits(p.parentPhone) === digits(player.parentPhone));
      const sib = sibling ? Math.round((Number(sg.amount) - early) * SIBLING_PCT / 100) : 0;
      const why = ['From website registration', early && `Early bird -${early}`, sib && `Sibling ${SIBLING_PCT}% -${sib}`].filter(Boolean).join(' · ');
      await appendKids(s, 'fees', [{ id: genId(), termId: term.id, groupId: g.id, playerId: player.id, plan, day, start,
        sessions: sg.sessions, rate: sg.rate, amount: sg.amount, discount: early + sib, notes: why }]);
    }
    await logActivity(s, { name: 'Website', role: 'public' }, 'youth registration', `${name} · ${g.name} · ${plan}`);
    return reply(req, { ok: true, group: g.name });
  } catch (e) {
    return reply(req, { ok: false, error: e.message }, 500);
  }
}

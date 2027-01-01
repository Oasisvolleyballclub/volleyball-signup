// Public endpoint for the website's youth club registration form.
// Adds the child to the right Kids group, with parent details and a term fee for the chosen plan.
import { NextResponse } from 'next/server';
import { getSheets, logActivity } from '@/lib/sheets';
import { readKids, appendKids, writeKids, genId } from '@/lib/kidsData';
import { findYouthGroup } from '@/lib/youthEnrol';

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

    // Full registration form: saved to Interested families (Active) so Keri can contact them first.
    // She marks them "Registered" in the app, which adds them to the group with a term fee.
    const data = await readKids(s);
    const g = findYouthGroup(data, clip(f.group, 10));
    const grp = g ? (g.name.toUpperCase().includes('U18') ? 'U18' : 'U15') : clip(f.group, 10).toUpperCase();
    const plan = clip(f.plan) === 'Once a week' ? 'Once a week' : 'Twice a week';
    const medical = /^(none|no|n\/a|-)?$/i.test(clip(f.medical)) ? '' : clip(f.medical, 500);
    const photo = /^y/i.test(clip(f.photo_consent)) ? 'Photos OK' : /^n/i.test(clip(f.photo_consent)) ? 'No photos' : '';
    const notes = ['Website registration', `Plan: ${plan}${plan === 'Once a week' && f.day ? ` (${clip(f.day, 12)})` : ''}`,
      clip(f.parent_email, 120), clip(f.gender, 20), clip(f.school, 120), clip(f.school_year, 20) && `Year ${clip(f.school_year, 20)}`,
      clip(f.dob, 10) && `Born ${clip(f.dob, 10)}`, clip(f.level, 60) && `Level: ${clip(f.level, 60)}`, medical && `Medical: ${medical}`, photo,
      (clip(f.emergency_name) || clip(f.emergency_phone)) && `Emergency: ${clip(f.emergency_name, 80)} ${clip(f.emergency_phone, 30)}`.trim(),
      f.terms ? 'Terms agreed' : '', f.medical_consent ? 'First aid consent given' : ''].filter(Boolean).join(' · ');
    const ph = String(f.parent_phone).replace(/\D/g, '').slice(-9);
    const list = data.interest || [];
    const lead = list.find(x => String(x.parentPhone).replace(/\D/g, '').slice(-9) === ph && x.child.toLowerCase() === name.toLowerCase());
    let age = parseInt(clip(f.age, 3), 10);
    if (!Number.isFinite(age) && clip(f.dob, 10)) { const d = new Date(clip(f.dob, 10)); if (!isNaN(d)) age = Math.floor((Date.now() - d) / 3.15576e10); }
    if (lead) {
      if (lead.status !== 'Registered') { lead.notes = [lead.notes, notes].filter(Boolean).join(' · ').slice(0, 2000); lead.group = lead.group || grp; await writeKids(s, 'interest', list); }
    } else {
      await appendKids(s, 'interest', [{ id: genId(), date: new Date().toISOString().slice(0, 10), child: name, age: Number.isFinite(age) ? String(age) : '',
        group: grp, parentName: clip(f.parent_name, 100), parentPhone: clip(f.parent_phone, 30), status: '', notes, playerId: '', area: '', canDo: '' }]);
    }
    await logActivity(s, { name: 'Website', role: 'public' }, 'youth registration', `${name} · ${grp} · ${plan} · to Interested families`);
    return reply(req, { ok: true, group: g ? g.name : grp });
  } catch (e) {
    return reply(req, { ok: false, error: e.message }, 500);
  }
}

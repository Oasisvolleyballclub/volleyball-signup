import { NextResponse } from 'next/server';
import { getSheets, logActivity, uaeNow } from '@/lib/sheets';
import { getMe, can, isAdmin } from '@/lib/auth';
import { readKids, writeKids, appendKids, genId } from '@/lib/kidsData';
import { isoToday } from '@/lib/training';
import { newFamily } from '@/lib/families';
import { PLANS, PAY_METHODS, groupDays } from '@/lib/kids';
import { enrolYouth, findYouthGroup } from '@/lib/youthEnrol';

export const dynamic = 'force-dynamic';

const STAFF = ['kids'];
const ADMIN_ONLY = new Set(['mark_sent', 'star_sent', 'save_group', 'save_term', 'save_fee', 'delete_fee', 'add_payment', 'delete_payment', 'set_interest', 'delete_interest', 'enrol_interest', 'add_interest']);

// Coaches never see money: fees and payments are only sent to admins.
const forRole = (data, me) => (isAdmin(me) ? data : { ...data, fees: [], payments: [], interest: [] });
const bad = msg => NextResponse.json({ error: msg }, { status: 400 });
const isISO = d => /^\d{4}-\d{2}-\d{2}$/.test(d || '');
const NOTE_TYPES = ['Comment', 'Parent message', 'Progress', 'Injury'];

export async function GET(req) {
  try {
    const s = getSheets();
    const me = await getMe(s, req);
    if (!can(me, ...STAFF)) return NextResponse.json({ error: 'Please log in' }, { status: 401 });
    const data = await readKids(s);
    return NextResponse.json({ ...forRole(data, me), today: isoToday(), role: me.role, me: me.name });
  } catch (e) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

export async function POST(req) {
  try {
    const s = getSheets();
    const me = await getMe(s, req);
    if (!can(me, ...STAFF)) return NextResponse.json({ error: 'Please log in' }, { status: 401 });
    const body = await req.json();
    if (ADMIN_ONLY.has(body.action) && !isAdmin(me)) return NextResponse.json({ error: 'Only an admin can do that' }, { status: 403 });
    const data = await readKids(s);
    let detail = '';

    switch (body.action) {
      case 'save_group': {
        const g = body.group || {};
        if (!String(g.name || '').trim()) return bad('Group name is required');
        const rec = { id: g.id || genId(), name: g.name.trim(), school: g.school || '', days: g.days || '', time: g.time || '',
          years: g.years || '', coach: g.coach || '', active: g.active === 'N' ? 'N' : 'Y', notes: g.notes || '',
          type: g.type === 'ECA' ? 'ECA' : 'Club', coachCost: g.coachCost ?? '', hallCost: g.hallCost ?? '' };
        const i = data.groups.findIndex(x => x.id === rec.id);
        if (i >= 0) data.groups[i] = rec; else data.groups.push(rec);
        await writeKids(s, 'groups', data.groups);
        detail = rec.name;
        break;
      }
      case 'save_player': {
        const p = body.player || {};
        if (!String(p.name || '').trim()) return bad('Player name is required');
        if (!data.groups.some(g => g.id === p.groupId)) return bad('Choose a group');
        const rec = { id: p.id || genId(), groupId: p.groupId, name: p.name.trim(), year: p.year || '', dob: p.dob || '',
          parentName: p.parentName || '', parentPhone: p.parentPhone || '', parentEmail: p.parentEmail || '',
          medical: p.medical || '', photo: p.photo === 'N' ? 'N' : p.photo === 'Y' ? 'Y' : '', status: p.status === 'Left' ? 'Left' : 'Active',
          joined: p.joined || isoToday(), notes: p.notes || '' };
        const i = data.players.findIndex(x => x.id === rec.id);
        if (i >= 0) data.players[i] = rec;
        else {
          const dup = data.players.find(x => x.groupId === rec.groupId && x.name.toLowerCase() === rec.name.toLowerCase() && x.status !== 'Left');
          if (dup) return bad(`${dup.name} is already in this group`);
          data.players.push(rec);
        }
        await writeKids(s, 'players', data.players);
        detail = rec.name;
        break;
      }
      case 'set_attendance': {
        const { date, groupId, playerId, present } = body;
        if (!isISO(date) || !groupId || !playerId) return bad('Date, group and player are required');
        const i = data.attendance.findIndex(a => a.date === date && a.groupId === groupId && a.playerId === playerId);
        if (present && i < 0) await appendKids(s, 'attendance', [{ date, groupId, playerId, by: me.name, recordedAt: uaeNow() }]);
        else if (!present && i >= 0) await writeKids(s, 'attendance', data.attendance.filter((_, j) => j !== i));
        detail = `${date} ${data.players.find(p => p.id === playerId)?.name || ''} ${present ? 'here' : 'removed'}`;
        break;
      }
      case 'set_session': {
        const { date, groupId, status, plan } = body;
        if (!isISO(date) || !groupId) return bad('Date and group are required');
        const rec = { date, groupId, status: status === 'Cancelled' ? 'Cancelled' : '', plan: plan || '' };
        const i = data.sessions.findIndex(x => x.date === date && x.groupId === groupId);
        if (i >= 0) data.sessions[i] = rec; else data.sessions.push(rec);
        data.sessions.sort((a, b) => a.date.localeCompare(b.date));
        await writeKids(s, 'sessions', data.sessions);
        detail = `${date} ${rec.status || 'plan saved'}`;
        break;
      }
      case 'add_note': {
        const { groupId, playerId, type, text, date, private: priv } = body;
        if (!String(text || '').trim()) return bad('Write a note first');
        if (!groupId) return bad('Group is required');
        await appendKids(s, 'notes', [{ id: genId(), date: isISO(date) ? date : isoToday(), groupId, playerId: playerId || '',
          type: NOTE_TYPES.includes(type) ? type : 'Comment', text: String(text).trim().slice(0, 2000), by: me.name,
          private: priv ? 'Y' : '', sentAt: '', sentBy: '' }]);
        detail = `${type || 'Comment'} ${data.players.find(p => p.id === playerId)?.name || ''}`;
        break;
      }
      case 'mark_sent': {
        const i = data.notes.findIndex(x => x.id === body.id);
        if (i < 0) return bad('Note not found');
        if (data.notes[i].private === 'Y') return bad('This note is private');
        data.notes[i] = { ...data.notes[i], sentAt: uaeNow(), sentBy: me.name };
        await writeKids(s, 'notes', data.notes);
        detail = `note to parent of ${data.players.find(p => p.id === data.notes[i].playerId)?.name || ''}`;
        break;
      }
      case 'set_star': {
        const { week, groupId, playerId, reason } = body;
        if (!isISO(week) || !groupId || !playerId) return bad('Week, group and player are required');
        const rec = { week, groupId, playerId, reason: String(reason || '').trim().slice(0, 500), by: me.name, sentAt: '', sentBy: '' };
        const rows = data.stars.filter(x => !(x.week === week && x.groupId === groupId));
        rows.push(rec); rows.sort((a, b) => a.week.localeCompare(b.week));
        await writeKids(s, 'stars', rows);
        detail = `star ${week} ${data.players.find(p => p.id === playerId)?.name || ''}`;
        break;
      }
      case 'clear_star': {
        await writeKids(s, 'stars', data.stars.filter(x => !(x.week === body.week && x.groupId === body.groupId)));
        detail = `star cleared ${body.week}`;
        break;
      }
      case 'star_sent': {
        const i = data.stars.findIndex(x => x.week === body.week && x.groupId === body.groupId);
        if (i < 0) return bad('No star chosen for that week');
        data.stars[i] = { ...data.stars[i], sentAt: uaeNow(), sentBy: me.name };
        await writeKids(s, 'stars', data.stars);
        break;
      }
      case 'save_term': {
        const t = body.term || {};
        if (!String(t.name || '').trim() || !isISO(t.start) || !isISO(t.end)) return bad('Term name, start and end are required');
        const rec = { id: t.id || genId(), name: t.name.trim(), start: t.start, end: t.end, sessionsTwice: t.sessionsTwice ?? '', sessionsOnce: t.sessionsOnce ?? '',
          rateTwice: t.rateTwice ?? '', rateOnce: t.rateOnce ?? '' };
        const i = data.terms.findIndex(x => x.id === rec.id);
        if (i >= 0) data.terms[i] = rec; else data.terms.push(rec);
        data.terms.sort((a, b) => a.start.localeCompare(b.start));
        await writeKids(s, 'terms', data.terms);
        detail = rec.name;
        break;
      }
      case 'save_fee': {
        const f = body.fee || {};
        if (!f.termId || !f.groupId || !f.playerId) return bad('Term, group and player are required');
        const rec = { id: f.id || genId(), termId: f.termId, groupId: f.groupId, playerId: f.playerId, plan: PLANS.includes(f.plan) ? f.plan : 'Twice a week',
          day: f.plan === 'Once a week' ? String(f.day ?? '') : '', start: isISO(f.start) ? f.start : '', sessions: Number(f.sessions) || 0,
          rate: Number(f.rate) || 0, amount: Number(f.amount) || 0, discount: Number(f.discount) || 0, notes: f.notes || '' };
        const rows = data.fees.filter(x => x.id !== rec.id && !(x.termId === rec.termId && x.playerId === rec.playerId));
        rows.push(rec);
        await writeKids(s, 'fees', rows);
        detail = `${data.players.find(p => p.id === rec.playerId)?.name || ''} ${rec.plan} ${rec.amount - rec.discount} AED`;
        break;
      }
      case 'delete_fee': {
        await writeKids(s, 'fees', data.fees.filter(x => x.id !== body.id));
        break;
      }
      case 'add_payment': {
        const p = body.payment || {};
        if (!(Number(p.amount) > 0) || !p.termId || !p.groupId) return bad('Amount, term and group are required');
        await appendKids(s, 'payments', [{ id: genId(), date: isISO(p.date) ? p.date : isoToday(), termId: p.termId, groupId: p.groupId,
          playerId: p.playerId || '', amount: Number(p.amount), method: PAY_METHODS.includes(p.method) ? p.method : 'Bank transfer',
          notes: p.notes || '', by: me.name }]);
        detail = `${p.amount} AED ${data.players.find(x => x.id === p.playerId)?.name || 'ISM payout'}`;
        break;
      }
      case 'delete_payment': {
        await writeKids(s, 'payments', data.payments.filter(x => x.id !== body.id));
        break;
      }
      case 'set_interest': {
        const list = data.interest || [];
        const x = list.find(i => i.id === body.id);
        if (!x) return bad('Not found');
        const STAT = ['', 'Contacted', 'Registered', 'Not now', 'Wrong time/place', 'Archived', 'Not interested'];
        if (body.status !== undefined) x.status = STAT.includes(body.status) ? body.status : '';
        // Edited details from the family card
        if (body.child !== undefined) {
          const child = String(body.child).trim().slice(0, 80);
          if (!child) return bad('Add the child\'s name');
          x.child = child;
        }
        if (body.parentPhone !== undefined) {
          const phone = String(body.parentPhone).trim().slice(0, 30);
          if (x.parentPhone && !phone.replace(/\D/g, '') && x.status !== 'Wrong time/place') return bad('Add a parent phone number');
          x.parentPhone = phone;
        }
        if (body.parentName !== undefined) x.parentName = String(body.parentName).trim().slice(0, 80);
        if (body.age !== undefined) x.age = String(body.age).replace(/\D/g, '').slice(0, 2);
        if (body.group !== undefined) x.group = ['U15', 'U18'].includes(body.group) ? body.group : '';
        if (body.notes !== undefined) x.notes = String(body.notes).trim().slice(0, 1000);
        if (body.area !== undefined) x.area = String(body.area).trim().slice(0, 80);
        if (body.canDo !== undefined) x.canDo = String(body.canDo).trim().slice(0, 120);
        await writeKids(s, 'interest', list);
        detail = x.child + ' ' + x.status;
        break;
      }
      case 'enrol_interest': {
        // Parent said yes: add the child to their group with a term fee, and mark the family Registered
        const list = data.interest || [];
        const x = list.find(i => i.id === body.id);
        if (!x) return bad('Not found');
        const age = parseInt(x.age, 10);
        const key = body.group || x.group || (Number.isFinite(age) ? (age < 15 ? 'U15' : 'U18') : '');
        const g = findYouthGroup(data, key);
        if (!g) return bad('Choose U15 or U18');
        const plan = body.plan === 'Once a week' ? 'Once a week' : 'Twice a week';
        const gd = groupDays(g).map(String);
        const day = plan === 'Once a week' ? (gd.includes(String(body.day)) ? String(body.day) : (gd[0] || '')) : '';
        const DAYN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
        const player = await enrolYouth(s, data, g, {
          name: x.child, parentName: x.parentName, parentPhone: x.parentPhone,
          notes: ['From Interested families', x.age && `Age ${x.age}`, `Plan: ${plan}${day ? ` (${DAYN[Number(day)]})` : ''}`, x.notes].filter(Boolean).join(' · ').slice(0, 2000),
        }, plan, day, 'Registered by ' + me.name);
        x.status = 'Registered'; x.playerId = player.id; x.group = key.toUpperCase();
        await writeKids(s, 'interest', list);
        detail = `${x.child} added to ${g.name} · ${plan}`;
        break;
      }
      case 'add_interest': {
        // A family added by hand (e.g. from an event or a WhatsApp chat), kept to contact about new sessions
        const child = String(body.child || '').trim().slice(0, 80);
        const parentPhone = String(body.parentPhone || '').trim().slice(0, 30);
        if (!child) return bad('Add the child\'s name');
        if (!parentPhone.replace(/\D/g, '') && body.status !== 'Wrong time/place') return bad('Add a parent phone number');
        await appendKids(s, 'interest', [newFamily(body, child, parentPhone)]);
        detail = 'added ' + child;
        break;
      }
      case 'delete_interest': {
        const list = data.interest || [];
        const x = list.find(i => i.id === body.id);
        if (!x) return bad('Not found');
        await writeKids(s, 'interest', list.filter(i => i.id !== body.id));
        detail = 'removed ' + x.child;
        break;
      }
      case 'delete_note': {
        const n = data.notes.find(x => x.id === body.id);
        if (!n) return bad('Note not found');
        if (!isAdmin(me) && n.by !== me.name) return NextResponse.json({ error: 'You can only delete your own notes' }, { status: 403 });
        await writeKids(s, 'notes', data.notes.filter(x => x.id !== body.id));
        break;
      }
      default:
        return bad('Unknown action');
    }
    await logActivity(s, me, 'kids ' + body.action, detail);
    const fresh = await readKids(s);
    return NextResponse.json({ ok: true, ...forRole(fresh, me), today: isoToday(), role: me.role, me: me.name });
  } catch (e) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

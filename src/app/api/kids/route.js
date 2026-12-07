import { NextResponse } from 'next/server';
import { getSheets, logActivity, uaeNow } from '@/lib/sheets';
import { getMe, can } from '@/lib/auth';
import { readKids, writeKids, appendKids, genId } from '@/lib/kidsData';
import { isoToday } from '@/lib/training';

export const dynamic = 'force-dynamic';

const STAFF = ['admin', 'coach', 'kids'];
const ADMIN_ONLY = new Set(['save_group']);
const bad = msg => NextResponse.json({ error: msg }, { status: 400 });
const isISO = d => /^\d{4}-\d{2}-\d{2}$/.test(d || '');
const NOTE_TYPES = ['Comment', 'Parent message', 'Progress', 'Injury'];

export async function GET(req) {
  try {
    const s = getSheets();
    const me = await getMe(s, req);
    if (!can(me, ...STAFF)) return NextResponse.json({ error: 'Please log in' }, { status: 401 });
    const data = await readKids(s);
    return NextResponse.json({ ...data, today: isoToday(), role: me.role, me: me.name });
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
    if (ADMIN_ONLY.has(body.action) && me.role !== 'admin') return NextResponse.json({ error: 'Only an admin can do that' }, { status: 403 });
    const data = await readKids(s);
    let detail = '';

    switch (body.action) {
      case 'save_group': {
        const g = body.group || {};
        if (!String(g.name || '').trim()) return bad('Group name is required');
        const rec = { id: g.id || genId(), name: g.name.trim(), school: g.school || '', days: g.days || '', time: g.time || '',
          years: g.years || '', coach: g.coach || '', active: g.active === 'N' ? 'N' : 'Y', notes: g.notes || '' };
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
      case 'delete_note': {
        const n = data.notes.find(x => x.id === body.id);
        if (!n) return bad('Note not found');
        if (me.role !== 'admin' && n.by !== me.name) return NextResponse.json({ error: 'You can only delete your own notes' }, { status: 403 });
        await writeKids(s, 'notes', data.notes.filter(x => x.id !== body.id));
        break;
      }
      default:
        return bad('Unknown action');
    }
    await logActivity(s, me, 'kids ' + body.action, detail);
    const fresh = await readKids(s);
    return NextResponse.json({ ok: true, ...fresh, today: isoToday(), role: me.role, me: me.name });
  } catch (e) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

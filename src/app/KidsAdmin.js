'use client';
import { useState, useEffect, useCallback } from 'react';
import Icon from './Icons';
import { suggestFee, feeStatus, heldSessions, groupDays as gDays, PAY_METHODS } from '@/lib/kids';

// Club business account, for fee reminders to parents
const PAY_TEXT = 'Bank transfer: Wio Bank, KERI ZELLER SPORTS CLUBS AND FACILITIES MANAGEMENT AND OPERATION - L.L.C - S.P.C, IBAN AE77 0860 0000 0908 4715 850. Or Aani: scan our QR code https://volleyball-signup.vercel.app/aani-qr.png';

const DAY_KEYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAY_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const NOTE_TYPES = ['Comment', 'Parent message', 'Progress', 'Injury'];
const NOTE_COLORS = { Comment: ['#eef0f8', '#0d1b5e'], 'Parent message': ['#e7f8f6', '#0a7d72'], Progress: ['#e8f7ee', '#1f9d55'], Injury: ['#fdecec', '#e5383b'] };
const GROUP_COLORS = ['#0d1b5e', '#0a9e91', '#5b3cc4', '#d4537e', '#b86e00', '#1f9d55'];

const wd = iso => new Date(iso + 'T00:00:00Z').getUTCDay();
const add = (iso, n) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const fmt = iso => { if (!iso) return ''; const [, m, d] = iso.split('-').map(Number); return `${d} ${MON[m - 1]}`; };
const fmtDay = iso => iso ? `${DAY_LONG[wd(iso)]} ${fmt(iso)}` : '';
const groupDays = g => String(g.days || '').split(/[,\s/]+/).map(x => DAY_KEYS.findIndex(k => x.toLowerCase().startsWith(k.toLowerCase()))).filter(i => i >= 0);
const daysLabel = g => groupDays(g).map(i => DAY_KEYS[i]).join(' & ');
const waLink = (phone, text) => {
  let d = String(phone || '').replace(/\D/g, '');
  if (!d) return '';
  if (d.startsWith('00')) d = d.slice(2); else if (d.startsWith('0')) d = '971' + d.slice(1);
  return `https://wa.me/${d}` + (text ? `?text=${encodeURIComponent(text)}` : '');
};
const first = s => String(s || '').trim().split(/\s+/)[0] || '';
// One entry per parent phone (brothers and sisters share one message)
const recipients = rows => {
  const m = new Map();
  for (const r of rows) {
    const k = String(r.parentPhone || '').replace(/\D/g, '').slice(-9);
    if (!k) continue;
    const e = m.get(k) || { key: k, name: r.parentName || '', phone: r.parentPhone, kids: [] };
    if (!e.name && r.parentName) e.name = r.parentName;
    if (r.child || r.name) e.kids.push(first(r.child || r.name));
    m.set(k, e);
  }
  return [...m.values()];
};
const fill = (text, r) => text.replace(/\{name\}/g, first(r.name) || 'there').replace(/\{child\}/g, r.kids.join(' and ') || 'your child');
const parentMessage = (n, pl) => `Hi ${first(pl.parentName) || 'there'}, a quick update on ${first(pl.name)} from Oasis Volleyball:\n\n${n.text}\n\nCoach ${n.by}`;
const SENDABLE = t => t !== 'Parent message';
const weekOf = iso => add(iso, -((wd(iso) + 6) % 7)); // Monday of that week
const starMessage = (st, pl, g) => `Hi ${first(pl.parentName) || 'there'}! ${first(pl.name)} is this week's Oasis Volleyball Star of the Week in ${g.name}!${st.reason ? `\n\n${st.reason}` : ''}\n\nWell done ${first(pl.name)}, keep it up!\n\nCoach ${st.by}`;

function stepDay(g, iso, dir) {
  const days = groupDays(g);
  if (!days.length) return add(iso, dir * 7);
  let d = iso;
  for (let i = 0; i < 14; i++) { d = add(d, dir); if (days.includes(wd(d))) return d; }
  return add(iso, dir * 7);
}
function defaultDay(g, today) {
  const days = groupDays(g);
  if (!days.length || days.includes(wd(today))) return today;
  return stepDay(g, today, -1);
}

const CSS = `
.kd-groups{display:grid;gap:12px;}
.kd-group{display:flex;align-items:center;gap:14px;width:100%;text-align:left;border:none;background:#fff;border-radius:18px;padding:16px;min-height:88px;transition:transform .12s;}
.kd-group:active{transform:scale(.98);}
.kd-gico{width:52px;height:52px;border-radius:15px;color:#fff;display:flex;align-items:center;justify-content:center;flex-shrink:0;font-weight:700;font-size:15px;letter-spacing:-.01em;}
.kd-gname{font-size:19px;font-weight:700;color:#1c1c1e;letter-spacing:-.015em;}
.kd-gsub{font-size:14px;color:#6e6e73;margin-top:2px;}
.kd-sub{display:flex;gap:2px;margin:0 0 14px;padding:3px;background:rgba(118,118,128,.12);border-radius:12px;}
.kd-sb{flex:1;min-height:38px;border:none;background:none;border-radius:9px;font-size:15px;font-weight:600;color:#3a3a3c;}
.kd-sb.on{background:#fff;color:#1c1c1e;box-shadow:0 1px 3px rgba(0,0,0,.12),0 0 0 .5px rgba(0,0,0,.04);}
.kd-datebar{display:flex;align-items:center;gap:8px;margin-bottom:12px;}
.kd-arrow{border:none;background:#fff;border-radius:12px;width:50px;height:50px;color:#0d1b5e;flex-shrink:0;display:flex;align-items:center;justify-content:center;}
.kd-row{display:flex;align-items:center;gap:12px;width:100%;text-align:left;background:#fff;border:none;border-radius:14px;min-height:62px;padding:12px 14px;margin-bottom:8px;color:#1c1c1e;}
.kd-chk{width:30px;height:30px;border-radius:50%;border:2px solid #c7c7cc;display:flex;align-items:center;justify-content:center;color:#fff;flex-shrink:0;background:#fff;transition:all .15s;}
.kd-row.on .kd-chk{background:#1f9d55;border-color:#1f9d55;}
.kd-name{font-size:17px;font-weight:600;}
.kd-meta{font-size:14px;color:#6e6e73;margin-top:2px;}
.kd-flag{display:inline-flex;align-items:center;gap:4px;font-size:12px;font-weight:600;padding:3px 8px;border-radius:7px;background:#fdecec;color:#e5383b;margin-left:6px;vertical-align:middle;}
.kd-note{background:#fff;border-radius:14px;padding:12px 14px;margin-bottom:8px;}
.kd-ntype{display:inline-block;font-size:12px;font-weight:600;padding:3px 8px;border-radius:7px;}
.kd-ntext{font-size:16px;color:#1c1c1e;line-height:1.45;margin-top:6px;white-space:pre-wrap;}
.kd-nmeta{font-size:13px;color:#8e8e93;margin-top:6px;display:flex;justify-content:space-between;align-items:center;}
.kd-types{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px;}
.kd-type{min-height:36px;border:none;border-radius:18px;padding:0 14px;font-size:14px;font-weight:600;background:#fff;color:#3a3a3c;}
.kd-type.on{background:#0d1b5e;color:#fff;}
.kd-info{display:flex;justify-content:space-between;gap:12px;font-size:16px;padding:12px 0;border-bottom:.5px solid #e5e5ea;}
.kd-info:last-child{border-bottom:none;}
.kd-info span:first-child{color:#6e6e73;}
.kd-info span:last-child{text-align:right;}
.kd-stat{display:flex;gap:10px;margin-bottom:12px;}
.kd-stat div{flex:1;background:#fff;border-radius:14px;padding:12px 8px;text-align:center;}
.kd-stat b{display:block;font-size:22px;font-weight:700;letter-spacing:-.02em;}
.kd-stat span{font-size:13px;color:#6e6e73;}
.kd-star{background:linear-gradient(135deg,#0d1b5e,#1b2d7a);color:#fff;border-radius:20px;padding:20px;margin-bottom:14px;position:relative;overflow:hidden;}
.kd-star .kd-starico{width:54px;height:54px;border-radius:16px;background:#f4c21b;color:#2a2000;display:flex;align-items:center;justify-content:center;margin-bottom:12px;}
.kd-star h3{font-size:24px;font-weight:700;letter-spacing:-.02em;margin:0;}
.kd-star p{font-size:15px;opacity:.85;margin-top:4px;line-height:1.4;}
.kd-cnt{display:inline-flex;align-items:center;gap:3px;font-size:13px;font-weight:600;color:#b86e00;}
.kd-sugg{display:inline-block;font-size:12px;font-weight:600;padding:3px 8px;border-radius:7px;background:#fdf0c4;color:#7a5a00;margin-left:6px;vertical-align:middle;}
`;

export default function KidsAdmin({ role }) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState({});
  const [gid, setGid] = useState(null);
  const [sub, setSub] = useState('att');
  const [date, setDate] = useState('');
  const [pid, setPid] = useState(null);
  const [form, setForm] = useState(null);      // player being added / edited
  const [gForm, setGForm] = useState(null);    // group being added / edited (admin)
  const [note, setNote] = useState({ type: 'Comment', text: '', priv: false });
  const [planOpen, setPlanOpen] = useState(false);
  const [plan, setPlan] = useState('');
  const [week, setWeek] = useState('');
  const [starPick, setStarPick] = useState(null);
  const [starWhy, setStarWhy] = useState('');
  const [termId, setTermId] = useState('');
  const [feeKid, setFeeKid] = useState(null);   // player whose fee is open
  const [fee, setFee] = useState(null);         // fee being edited
  const [pay, setPay] = useState({ amount: '', method: 'Aani', date: '', notes: '' });
  const [tForm, setTForm] = useState(null);     // term being edited (admin)
  const [inbox, setInbox] = useState(false);    // admin: coach notes waiting to be sent
  const [leads, setLeads] = useState(false);    // admin: families who registered interest on the website
  const [enrol, setEnrol] = useState(null);     // interested family being added to a group: { id, group, plan, day }
  const [bulk, setBulk] = useState(null);       // message many parents: { title, sub, list: [{ key, name, phone, kids }], text }
  const [sent, setSent] = useState({});         // bulk: keys already opened in WhatsApp
  const [leadView, setLeadView] = useState('open'); // interested families filter: open | registered | no | all
  const [addFam, setAddFam] = useState(null);   // add a family by hand: { child, age, parentName, parentPhone, notes }
  const [editFam, setEditFam] = useState(null); // interested family being edited: { id, child, age, group, parentName, parentPhone, area, canDo, notes }
  const [copied, setCopied] = useState(null);   // interested family whose message was just copied
  const isAdmin = role === 'admin';

  const load = useCallback(async () => {
    try { const r = await fetch('/api/kids'); const d = await r.json(); if (d.error) throw new Error(d.error); setData(d); setErr(''); }
    catch (e) { setErr(e.message); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const act = async (key, body) => {
    setBusy(b => ({ ...b, [key]: true }));
    try {
      const r = await fetch('/api/kids', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const d = await r.json(); if (d.error) throw new Error(d.error);
      setData(d); setErr(''); return true;
    } catch (e) { setErr(e.message); return false; }
    finally { setBusy(b => ({ ...b, [key]: false })); }
  };

  if (!data) return <div className="page pad" style={{ color: '#6e6e73' }}>{err || 'Loading…'}</div>;

  const groups = data.groups.filter(g => isAdmin || g.active !== 'N');
  const g = groups.find(x => x.id === gid);
  const roster = g ? data.players.filter(p => p.groupId === g.id && p.status !== 'Left').sort((a, b) => a.name.localeCompare(b.name)) : [];
  const attOf = (pId) => data.attendance.filter(a => a.playerId === pId);
  const starsOf = (pId) => (data.stars || []).filter(x => x.playerId === pId);
  const groupDates = g ? [...new Set(data.attendance.filter(a => a.groupId === g.id).map(a => a.date))] : [];
  const errBox = err && <div className="alert-err" style={{ marginBottom: 12 }}><Icon n="alert" size={18} style={{ marginTop: 1 }} /><span>{err}</span></div>;

  const NoteForm = ({ playerId }) => ( // called as a function, not <NoteForm/>, so typing never loses focus
    <div className="card">
      <div className="kd-types">
        {NOTE_TYPES.map(t => <button key={t} className={`kd-type${note.type === t ? ' on' : ''}`} style={note.type === t ? null : { background: '#f2f2f7' }} onClick={() => setNote(n => ({ ...n, type: t }))}>{t}</button>)}
      </div>
      <textarea className="inp" rows={3} placeholder={note.type === 'Parent message' ? 'What did you tell the parent, or what did they say?' : 'Write a note'}
        value={note.text} onChange={e => setNote(n => ({ ...n, text: e.target.value }))} />
      {playerId && SENDABLE(note.type) && (
        <label className={`tog${note.priv ? ' on' : ''}`} style={{ marginTop: 10 }}>
          <input type="checkbox" checked={note.priv} onChange={e => setNote(n => ({ ...n, priv: e.target.checked }))} style={{ accentColor: '#0d1b5e' }} />
          <span>{isAdmin ? 'Private, staff only (never sent to the parent)' : 'Private, staff only (Keri won\'t send it to the parent)'}</span>
        </label>
      )}
      <button className="btn-primary" style={{ marginTop: 10 }} disabled={busy.note} onClick={async () => {
        if (await act('note', { action: 'add_note', groupId: g.id, playerId: playerId || '', type: note.type, text: note.text, date: data.today, private: playerId ? note.priv : true })) setNote({ type: note.type, text: '', priv: false });
      }}>{busy.note ? 'Saving…' : 'Save note'}</button>
    </div>
  );
  const NoteList = ({ list, showGroup }) => list.length === 0
    ? <div className="alert-info">No notes yet.</div>
    : list.map(n => {
      const [bg, fg] = NOTE_COLORS[n.type] || NOTE_COLORS.Comment;
      const who = data.players.find(p => p.id === n.playerId);
      return (
        <div key={n.id} className="kd-note">
          <span className="kd-ntype" style={{ background: bg, color: fg }}>{n.type}</span>
          {who && <span style={{ fontSize: 15, fontWeight: 600, marginLeft: 8 }}>{who.name}</span>}
          {n.private === 'Y' && n.playerId && <span className="kd-ntype" style={{ background: '#f2f2f7', color: '#6e6e73', marginLeft: 6 }}>Private</span>}
          <div className="kd-ntext">{n.text}</div>
          {who && n.private !== 'Y' && SENDABLE(n.type) && !isAdmin && (
            <div style={{ fontSize: 13, color: n.sentAt ? '#1f9d55' : '#8e8e93', marginTop: 8, fontWeight: n.sentAt ? 600 : 400 }}>
              {n.sentAt ? `Sent to the parent ${fmt(n.sentAt.slice(0, 10))}` : 'Keri can send this to the parent'}
            </div>
          )}
          {who && n.private !== 'Y' && SENDABLE(n.type) && isAdmin && (() => {
            const link = waLink(who.parentPhone, parentMessage(n, who));
            if (!link) return <div style={{ fontSize: 13, color: '#8e8e93', marginTop: 8 }}>No parent WhatsApp number on file</div>;
            return (
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 10, flexWrap: 'wrap' }}>
                <a className="btn-outline" href={link} target="_blank" rel="noreferrer"
                  style={n.sentAt ? null : { background: '#1f9d55', color: '#fff' }}
                  onClick={() => act('s' + n.id, { action: 'mark_sent', id: n.id })}>
                  <Icon n="chat" size={17} />{n.sentAt ? 'Send again' : 'Send to parent'}
                </a>
                {n.sentAt && <span style={{ fontSize: 13, color: '#1f9d55', fontWeight: 600 }}>Sent {fmt(n.sentAt.slice(0, 10))} by {n.sentBy}</span>}
              </div>
            );
          })()}
          <div className="kd-nmeta"><span>{showGroup ? `${data.groups.find(x => x.id === n.groupId)?.name || ''} · ` : ''}{fmt(n.date)} · {n.by}</span>
            {(isAdmin || n.by === data.me) && <button className="btn-ghost" style={{ minHeight: 30, padding: 0, color: '#8e8e93' }}
              onClick={() => confirm('Delete this note?') && act('dn' + n.id, { action: 'delete_note', id: n.id })}><Icon n="x" size={16} /></button>}
          </div>
        </div>
      );
    });

  // ── Group editor (admin) ──────────────────────────────
  if (gForm) {
    const f = gForm, set = (k, v) => setGForm(x => ({ ...x, [k]: v }));
    return (
      <div className="page pad" style={{ paddingTop: 14 }}>
        <style>{CSS}</style>
        <button className="back-btn" style={{ marginLeft: -6 }} onClick={() => setGForm(null)}><Icon n="back" size={20} />{f.id ? f.name || 'Group' : 'Groups'}</button>
        {errBox}
        <div className="fl"><label>Group name</label><input className="inp" value={f.name} onChange={e => set('name', e.target.value)} placeholder="BISAD U15" /></div>
        <div className="row2">
          <div className="fl"><label>School</label><input className="inp" value={f.school} onChange={e => set('school', e.target.value)} /></div>
          <div className="fl"><label>Years / ages</label><input className="inp" value={f.years} onChange={e => set('years', e.target.value)} placeholder="Year 7–9" /></div>
        </div>
        <div className="row2">
          <div className="fl"><label>Days</label><input className="inp" value={f.days} onChange={e => set('days', e.target.value)} placeholder="Mon,Wed" /></div>
          <div className="fl"><label>Time</label><input className="inp" value={f.time} onChange={e => set('time', e.target.value)} placeholder="5:00–6:20 pm" /></div>
        </div>
        <div className="fl"><label>Coach</label><input className="inp" value={f.coach} onChange={e => set('coach', e.target.value)} /></div>
        <div className="fl"><label>How parents pay</label>
          <select className="inp" value={f.type || 'Club'} onChange={e => set('type', e.target.value)}>
            <option value="Club">Club: parents pay us a term fee</option><option value="ECA">ECA: parents pay ISM, ISM pays us</option>
          </select>
        </div>
        <div className="row2">
          <div className="fl"><label>Coach cost per session</label><input className="inp" type="number" value={f.coachCost} onChange={e => set('coachCost', e.target.value)} placeholder="AED" /></div>
          <div className="fl"><label>Hall cost per session</label><input className="inp" type="number" value={f.hallCost} onChange={e => set('hallCost', e.target.value)} placeholder="AED" /></div>
        </div>
        <div className="fl"><label>Notes</label><input className="inp" value={f.notes} onChange={e => set('notes', e.target.value)} /></div>
        <label className={`tog${f.active !== 'N' ? ' on' : ''}`} style={{ marginBottom: 16 }}>
          <input type="checkbox" checked={f.active !== 'N'} onChange={e => set('active', e.target.checked ? 'Y' : 'N')} style={{ accentColor: '#0d1b5e' }} />
          <span>Active group (coaches can see it)</span>
        </label>
        <button className="btn-primary" disabled={busy.group} onClick={async () => { if (await act('group', { action: 'save_group', group: f })) setGForm(null); }}>
          {busy.group ? 'Saving…' : 'Save group'}
        </button>
      </div>
    );
  }

  const toSend = (data.notes || []).filter(n => n.playerId && n.private !== 'Y' && SENDABLE(n.type) && !n.sentAt)
    .map(n => ({ n, who: data.players.find(p => p.id === n.playerId), grp: data.groups.find(x => x.id === n.groupId) }))
    .filter(x => x.who && x.grp).sort((a, b) => b.n.date.localeCompare(a.n.date) || b.n.id.localeCompare(a.n.id));
  const starsToSend = (data.stars || []).filter(x => !x.sentAt && x.week >= add(data.today, -21))
    .map(x => ({ x, who: data.players.find(p => p.id === x.playerId), grp: data.groups.find(gg => gg.id === x.groupId) })).filter(o => o.who && o.grp);

  // ── Admin inbox: coach notes and stars waiting to be sent ──────────────
  if (inbox && isAdmin && !g) {
    return (
      <div className="page pad" style={{ paddingTop: 14 }}>
        <style>{CSS}</style>
        <button className="back-btn" style={{ marginLeft: -6 }} onClick={() => setInbox(false)}><Icon n="back" size={20} />Groups</button>
        <div style={{ padding: '0 4px 12px' }}><div className="ltitle" style={{ fontSize: 28 }}>To send to parents</div><div className="lsub">Read each note, then tap Send to open WhatsApp</div></div>
        {errBox}
        {starsToSend.map(({ x, who, grp }) => {
          const link = waLink(who.parentPhone, starMessage(x, who, grp));
          return (
            <div key={x.week + x.groupId} className="kd-note">
              <span className="kd-ntype" style={{ background: '#fdf0c4', color: '#7a5a00' }}>Star of the week</span>
              <span style={{ fontSize: 15, fontWeight: 600, marginLeft: 8 }}>{who.name}</span>
              <div className="kd-ntext">{x.reason || 'Star of the week'}</div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 10 }}>
                {link ? <a className="btn-outline" href={link} target="_blank" rel="noreferrer" style={{ background: '#1f9d55', color: '#fff' }} onClick={() => act('ss' + x.week, { action: 'star_sent', week: x.week, groupId: x.groupId })}><Icon n="chat" size={17} />Send to parent</a>
                  : <span style={{ fontSize: 13, color: '#8e8e93' }}>No parent WhatsApp on file</span>}
              </div>
              <div className="kd-nmeta"><span>{grp.name} · week of {fmt(x.week)} · {x.by}</span></div>
            </div>
          );
        })}
        {NoteList({ list: toSend.map(o => o.n), showGroup: true })}
        {!toSend.length && !starsToSend.length && <div className="alert-info">All caught up. Nothing waiting to send.</div>}
      </div>
    );
  }

  // ── Message many parents (admin) ──────────────────────────────
  if (bulk && isAdmin) {
    const done = bulk.list.filter(r => sent[bulk.title + r.key]).length;
    const nums = bulk.list.map(r => { let d = String(r.phone).replace(/\D/g, ''); if (d.startsWith('00')) d = d.slice(2); else if (d.startsWith('0')) d = '971' + d.slice(1); return '+' + d; }).join('\n');
    return (
      <div className="page pad" style={{ paddingTop: 14 }}>
        <style>{CSS}</style>
        <button className="back-btn" style={{ marginLeft: -6 }} onClick={() => setBulk(null)}><Icon n="back" size={20} />Back</button>
        <div style={{ padding: '4px 4px 14px' }}><div className="ltitle">Message {bulk.title}</div><div className="lsub">{bulk.list.length} parent{bulk.list.length !== 1 ? 's' : ''}{bulk.sub ? ` · ${bulk.sub}` : ''}</div></div>
        <div className="card" style={{ padding: 14, marginBottom: 12 }}>
          <textarea className="inp" rows={7} value={bulk.text} onChange={e => setBulk({ ...bulk, text: e.target.value })} />
          <div className="lsub" style={{ marginTop: 6 }}>{'{name}'} becomes the parent's first name and {'{child}'} the child's name.</div>
        </div>
        <div className="lsub" style={{ padding: '0 4px 10px' }}>Tap Send for each parent. WhatsApp opens with the message ready; send it there and come back for the next one.{done ? ` ${done} of ${bulk.list.length} done.` : ''}</div>
        {bulk.list.map(r => {
          const ok = sent[bulk.title + r.key];
          return (
            <div key={r.key} className="card" style={{ padding: 12, marginBottom: 8, display: 'flex', alignItems: 'center', gap: 10, opacity: ok ? .55 : 1 }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 600 }}>{r.name || r.phone}</div>
                <div className="lsub">{r.kids.join(', ')}{r.name ? ` · ${r.phone}` : ''}</div>
              </div>
              <a className="btn-primary" style={{ width: 'auto', background: ok ? '#8e8e93' : '#1f9d55', minHeight: 40, padding: '0 18px', flexShrink: 0 }} href={waLink(r.phone, fill(bulk.text, r))} target="_blank" rel="noreferrer"
                onClick={() => setSent(x => ({ ...x, [bulk.title + r.key]: true }))}>{ok ? 'Sent' : 'Send'}</a>
            </div>
          );
        })}
        <button className="btn-outline" style={{ width: '100%', marginTop: 8 }} onClick={() => { navigator.clipboard?.writeText(nums); alert('Numbers copied. In WhatsApp you can paste them into a new broadcast list or group.'); }}>Copy all numbers</button>
      </div>
    );
  }

  // ── Interested families (admin) ──────────────────────────────
  if (leads && isAdmin && !g) {
    const all = [...(data.interest || [])].sort((a, b) => (a.status === '' ? 0 : 1) - (b.status === '' ? 0 : 1) || b.date.localeCompare(a.date));
    // "Not now" = keep them posted about new places and days. "Archived" = no longer interested: kept, but never messaged.
    const notNow = x => x.status === 'Not now' || x.status === 'Not interested';
    const VIEWS = [['open', 'Active', x => !x.status || x.status === 'Contacted'], ['later', 'Not now', notNow], ['wrong', 'Wrong time/place', x => x.status === 'Wrong time/place'], ['registered', 'Joined', x => x.status === 'Registered'], ['archived', 'Archived', x => x.status === 'Archived']];
    const view = VIEWS.find(v => v[0] === leadView) || VIEWS[0];
    const list = all.filter(view[2]);
    const groupOf = x => x.group || (Number(x.age) ? (Number(x.age) < 15 ? 'U15' : 'U18') : 'U18');
    // One short message for a new family (WhatsApp button and Copy)
    const TIMES = { U15: '5:00–6:20 pm', U18: '6:25–7:45 pm' };
    const msg = x => { const kid = first(x.child) || 'your child';
      return `Hi ${first(x.parentName) || 'there'}! Thank you for your interest in Oasis Volleyball for ${kid} 🏐 Our ${x.group || 'youth'} group trains on Tuesdays and Thursdays at BISAD${TIMES[x.group] ? `, ${TIMES[x.group]}` : ''}, starting 5 January. The first session is free. Would ${kid} like to come and try it? Just reply here and I will save a spot.`; };
    return (
      <div className="page pad" style={{ paddingTop: 14 }}>
        <style>{CSS}</style>
        <button className="back-btn" style={{ marginLeft: -6 }} onClick={() => setLeads(false)}><Icon n="back" size={20} />Kids</button>
        <div style={{ padding: '4px 4px 14px' }}><div className="ltitle">Interested families</div><div className="lsub">Everyone who asked about the club. Keep the ones who have not joined to tell them about new groups.</div></div>
        {errBox}
        <div className="n-sel" style={{ marginBottom: 10 }}>
          {VIEWS.map(v => <button key={v[0]} className={`n-btn${leadView === v[0] ? ' on' : ''}`} onClick={() => setLeadView(v[0])}>{v[1]} {all.filter(v[2]).length}</button>)}
        </div>
        <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
          {list.length > 0 && (leadView === 'open' || leadView === 'later' || leadView === 'wrong') && <button className="btn-primary" style={{ flex: 1, background: '#1f9d55' }} onClick={() => { setSent({}); setBulk({ title: 'families', sub: view[1], list: recipients(list),
            text: "Hi {name}, it's Keri from Oasis Volleyball Club. You asked about volleyball for {child} earlier, so I wanted to let you know: " }); window.scrollTo(0, 0); }}><Icon n="chat" size={18} />Message all</button>}
          <button className="btn-outline" style={{ flex: 1 }} onClick={() => setAddFam(addFam ? null : { child: '', age: '', parentName: '', parentPhone: '', notes: '', area: '', canDo: '', status: leadView === 'wrong' ? 'Wrong time/place' : '' })}>Add a family</button>
        </div>
        {addFam && (
          <div className="card" style={{ padding: 14, marginBottom: 12 }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10, fontWeight: 600 }}>
              <input type="checkbox" style={{ width: 20, height: 20 }} checked={addFam.status === 'Wrong time/place'} onChange={e => setAddFam({ ...addFam, status: e.target.checked ? 'Wrong time/place' : '' })} />
              Our time or place doesn't work for them
            </label>
            {[['child', "Child's name"], ['age', 'Age'], ['parentName', "Parent's name"], ['parentPhone', 'Parent WhatsApp'],
              ...(addFam.status === 'Wrong time/place' ? [['area', 'Area (where they live or go to school)'], ['canDo', 'Days and times that would work']] : []),
              ['notes', 'Notes (e.g. met at the BISAD event)']].map(([k, l]) => (
              <div key={k} className="fl" style={{ marginBottom: 8 }}><label>{l}</label><input className="inp" value={addFam[k]} inputMode={k === 'age' ? 'numeric' : k === 'parentPhone' ? 'tel' : undefined} onChange={e => setAddFam({ ...addFam, [k]: e.target.value })} /></div>
            ))}
            <button className="btn-primary" style={{ width: '100%' }} disabled={!!busy.addFam}
              onClick={async () => { if (await act('addFam', { action: 'add_interest', ...addFam })) setAddFam(null); }}>{busy.addFam ? 'Saving…' : 'Save family'}</button>
          </div>
        )}
        {leadView === 'wrong' && list.length > 0 && (() => {
          const tally = f => Object.entries(list.reduce((m, x) => { const k = (x[f] || '').trim(); if (k) m[k] = (m[k] || 0) + 1; return m; }, {})).sort((a, b) => b[1] - a[1]);
          const areas = tally('area'), times = tally('canDo');
          return (
            <div className="card" style={{ padding: 14, marginBottom: 12, background: '#eef9f8' }}>
              <div style={{ fontWeight: 700, marginBottom: 6 }}>{list.length} {list.length === 1 ? 'family' : 'families'} would join at another time or place</div>
              {areas.length > 0 && <div className="lsub" style={{ color: '#0d1b5e' }}><b>Areas:</b> {areas.map(([k, n]) => `${k} (${n})`).join(', ')}</div>}
              {times.length > 0 && <div className="lsub" style={{ color: '#0d1b5e', marginTop: 4 }}><b>Times:</b> {times.map(([k, n]) => `${k} (${n})`).join(', ')}</div>}
            </div>
          );
        })()}
        {!list.length && <div className="lsub" style={{ padding: '0 4px' }}>No one here.</div>}
        {list.map(x => {
          const link = waLink(x.parentPhone, msg(x));
          return (
            <div key={x.id} className="card" style={{ padding: 14, marginBottom: 10, opacity: x.status === 'Archived' ? .55 : 1 }}>
              <div style={{ fontWeight: 600, fontSize: 17 }}>{x.child}{x.age ? `, ${x.age}` : ''}{x.group ? ` · ${x.group}` : ''}</div>
              <div className="lsub" style={{ marginTop: 2 }}>{[x.parentName, x.parentPhone, x.date].filter(Boolean).join(' · ')}</div>
              {(x.area || x.canDo) && <div className="lsub" style={{ marginTop: 4, color: '#0d1b5e' }}>{[x.area && `Area: ${x.area}`, x.canDo && `Can do: ${x.canDo}`].filter(Boolean).join(' · ')}</div>}
              {x.notes && editFam?.id !== x.id && <div style={{ marginTop: 8, padding: '8px 10px', borderRadius: 10, background: '#f2f2f7', fontSize: 15, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{x.notes}</div>}
              {editFam?.id !== x.id ? (
                <button className="btn-outline" style={{ marginTop: 10, width: '100%', minHeight: 44 }} onClick={() => setEditFam({ id: x.id, child: x.child || '', age: x.age || '', group: x.group || '', parentName: x.parentName || '', parentPhone: x.parentPhone || '', area: x.area || '', canDo: x.canDo || '', notes: x.notes || '' })}>{x.notes ? 'Edit details or notes' : 'Edit or add notes'}</button>
              ) : (
                <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid #ececf0' }}>
                  <div className="fl" style={{ marginBottom: 8 }}><label>Notes</label><textarea className="inp" rows={3} maxLength={1000} value={editFam.notes} onChange={e => setEditFam({ ...editFam, notes: e.target.value })} /></div>
                  {[['child', "Child's name"], ['age', 'Age'], ['parentName', "Parent's name"], ['parentPhone', 'Parent WhatsApp'], ['area', 'Area (where they live or go to school)'], ['canDo', 'Days and times that would work']].map(([k, l]) => (
                    <div key={k} className="fl" style={{ marginBottom: 8 }}><label>{l}</label><input className="inp" value={editFam[k]} inputMode={k === 'age' ? 'numeric' : k === 'parentPhone' ? 'tel' : undefined}
                      onChange={e => { const v = e.target.value; const n = Number(v); setEditFam({ ...editFam, [k]: v, ...(k === 'age' && n ? { group: n < 15 ? 'U15' : 'U18' } : {}) }); }} /></div>
                  ))}
                  <div className="n-sel" style={{ marginBottom: 10 }}>
                    {['U15', 'U18'].map(k => <button key={k} className={`n-btn${editFam.group === k ? ' on' : ''}`} onClick={() => setEditFam({ ...editFam, group: k })}>{k}</button>)}
                  </div>
                  {x.playerId && <div className="lsub" style={{ marginBottom: 10 }}>This changes the families list only. Edit the player in their group too.</div>}
                  {errBox}
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button className="btn-outline" style={{ flex: 1 }} onClick={() => setEditFam(null)}>Cancel</button>
                    <button className="btn-primary" style={{ flex: 2 }} disabled={!!busy['lead' + x.id]}
                      onClick={async () => { if (await act('lead' + x.id, { action: 'set_interest', ...editFam })) setEditFam(null); }}>{busy['lead' + x.id] ? 'Saving…' : 'Save'}</button>
                  </div>
                </div>)}
              <div style={{ display: 'flex', gap: 8, marginTop: 10, alignItems: 'center' }}>
                {link && <a className="btn-primary" style={{ flex: 1, background: '#1f9d55', minHeight: 44 }} href={link} target="_blank" rel="noreferrer"
                  onClick={() => { if (!x.status) act('lead' + x.id, { action: 'set_interest', id: x.id, status: 'Contacted' }); }}><Icon n="chat" size={18} />WhatsApp</a>}
                <select className="inp" style={{ flex: 1, minHeight: 44 }} value={enrol?.id === x.id ? 'Registered' : x.status === 'Not interested' ? 'Not now' : x.status} disabled={!!busy['lead' + x.id]}
                  onChange={e => {
                    const v = e.target.value;
                    if (v === 'Registered' && !x.playerId) { setEnrol({ id: x.id, group: groupOf(x), plan: 'Twice a week', day: '' }); return; }
                    if (enrol?.id === x.id) setEnrol(null);
                    act('lead' + x.id, { action: 'set_interest', id: x.id, status: v });
                  }}>
                  <option value="">New</option><option>Contacted</option><option>Registered</option><option>Not now</option><option>Wrong time/place</option><option>Archived</option>
                </select>
              </div>
              <button className="kd-link" style={{ display: 'block', marginTop: 12, color: '#0d1b5e', background: 'none', border: 0, padding: 0, fontSize: 15, fontWeight: 600 }} onClick={async () => { try { await navigator.clipboard.writeText(msg(x)); setCopied(x.id); setTimeout(() => setCopied(c => (c === x.id ? null : c)), 2000); } catch { alert('Could not copy on this phone. Use the WhatsApp button instead.'); } }}>{copied === x.id ? 'Message copied' : 'Copy message'}</button>
              {x.playerId && (() => { const p = data.players.find(q => q.id === x.playerId); const gg = p && data.groups.find(q => q.id === p.groupId);
                return <div className="lsub" style={{ marginTop: 10, display: 'flex', alignItems: 'center', gap: 6, color: '#1f9d55', fontWeight: 600 }}><Icon n="check" size={16} />{gg && p.status !== 'Left' ? `In ${gg.name}` : 'Added to a group'}</div>; })()}
              {!x.playerId && x.status === 'Registered' && enrol?.id !== x.id && (
                <button className="btn-outline" style={{ marginTop: 10, width: '100%' }} onClick={() => setEnrol({ id: x.id, group: groupOf(x), plan: 'Twice a week', day: '' })}>Add {x.child.split(' ')[0]} to a group</button>)}
              {enrol?.id === x.id && (
                <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid #ececf0' }}>
                  <div style={{ fontWeight: 600, marginBottom: 8 }}>Add {x.child.split(' ')[0]} to a group</div>
                  <div className="n-sel" style={{ marginBottom: 8 }}>
                    {['U15', 'U18'].map(k => <button key={k} className={`n-btn${enrol.group === k ? ' on' : ''}`} onClick={() => setEnrol({ ...enrol, group: k })}>{k}</button>)}
                  </div>
                  <div className="n-sel" style={{ marginBottom: 8 }}>
                    {['Twice a week', 'Once a week'].map(pl => <button key={pl} className={`n-btn${enrol.plan === pl ? ' on' : ''}`} onClick={() => setEnrol({ ...enrol, plan: pl })}>{pl}</button>)}
                  </div>
                  {enrol.plan === 'Once a week' && (
                    <div className="n-sel" style={{ marginBottom: 8 }}>
                      {(() => { const eg = data.groups.find(q => q.active !== 'N' && q.name.toUpperCase().includes(enrol.group)); const ds = eg ? gDays(eg) : [2, 4];
                        return ds.map(d => <button key={d} className={`n-btn${String(enrol.day || ds[0]) === String(d) ? ' on' : ''}`} onClick={() => setEnrol({ ...enrol, day: String(d) })}>{DAY_LONG[d]}</button>); })()}
                    </div>)}
                  <div className="lsub" style={{ marginBottom: 10 }}>Adds {x.child.split(' ')[0]} to the {enrol.group} roster with the term fee (early bird and sibling discounts included).</div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button className="btn-outline" style={{ flex: 1 }} onClick={() => setEnrol(null)}>Cancel</button>
                    <button className="btn-primary" style={{ flex: 2 }} disabled={!!busy['lead' + x.id]}
                      onClick={async () => { if (await act('lead' + x.id, { action: 'enrol_interest', id: x.id, group: enrol.group, plan: enrol.plan, day: enrol.day })) setEnrol(null); }}>
                      {busy['lead' + x.id] ? 'Adding…' : `Add to ${enrol.group}`}</button>
                  </div>
                </div>)}
              <button className="kd-link" style={{ marginTop: 10, color: '#e5383b', background: 'none', border: 0, padding: 0, fontSize: 14, fontWeight: 600 }} disabled={!!busy['lead' + x.id]}
                onClick={() => { if (x.status === 'Archived') { if (confirm(`Delete ${x.child} for good?`)) act('lead' + x.id, { action: 'delete_interest', id: x.id }); } else act('lead' + x.id, { action: 'set_interest', id: x.id, status: 'Archived' }); }}>{x.status === 'Archived' ? 'Delete for good' : 'No longer interested · archive'}</button>
            </div>
          );
        })}
      </div>
    );
  }

  // ── Groups list ──────────────────────────────
  if (!g) {
    return (
      <div className="page pad" style={{ paddingTop: 18 }}>
        <style>{CSS}</style>
        <div style={{ padding: '0 4px 14px' }}><div className="ltitle">Kids</div><div className="lsub">Choose a group</div></div>
        {errBox}
        {isAdmin && (toSend.length + starsToSend.length) > 0 && (
          <button className="kd-group" style={{ background: '#1f9d55', color: '#fff', minHeight: 72, marginBottom: 12 }} onClick={() => { setInbox(true); window.scrollTo(0, 0); }}>
            <span className="kd-gico" style={{ background: 'rgba(255,255,255,.2)' }}><Icon n="chat" size={24} stroke={2} /></span>
            <span style={{ flex: 1 }}><span className="kd-gname" style={{ display: 'block', color: '#fff' }}>{toSend.length + starsToSend.length} to send to parents</span>
              <span className="kd-gsub" style={{ display: 'block', color: 'rgba(255,255,255,.85)' }}>New coach notes and stars of the week</span></span>
            <Icon n="chevron" size={20} />
          </button>
        )}
        {isAdmin && (() => {
          const fresh = (data.interest || []).filter(x => !x.status).length;
          return (
            <button className="kd-group" style={{ marginBottom: 12 }} onClick={() => { setLeads(true); window.scrollTo(0, 0); }}>
              <span className="kd-gico" style={{ background: '#0d1b5e' }}><Icon n="chat" size={22} stroke={2} /></span>
              <span style={{ flex: 1 }}><span className="kd-gname" style={{ display: 'block' }}>Interested families</span>
                <span className="kd-gsub" style={{ display: 'block' }}>{(data.interest || []).filter(x => x.status !== 'Registered' && x.status !== 'Archived').length} not joined yet{fresh ? ` · ${fresh} new` : ''}</span></span>
              <Icon n="chevron" size={20} />
            </button>
          );
        })()}
        <div className="kd-groups">
          {groups.map((x, i) => {
            const n = data.players.filter(p => p.groupId === x.id && p.status !== 'Left').length;
            const short = (x.name.match(/U\d+|\d[–-]\d/) || [x.name.slice(0, 2)])[0].replace('-', '–');
            return (
              <button key={x.id} className="kd-group" onClick={() => { setGid(x.id); setSub('att'); setPid(null); setDate(defaultDay(x, data.today)); window.scrollTo(0, 0); }}
                style={x.active === 'N' ? { opacity: .5 } : null}>
                <span className="kd-gico" style={{ background: x.type === 'ECA' ? '#12cdbd' : x.type === 'Club' ? '#0d1b5e' : GROUP_COLORS[i % GROUP_COLORS.length] }}>{short}</span>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span className="kd-gname" style={{ display: 'block' }}>{x.name}</span>
                  <span className="kd-gsub" style={{ display: 'block' }}>{[x.years, daysLabel(x), x.time].filter(Boolean).join(' · ')}</span>
                  <span className="kd-gsub" style={{ display: 'block' }}>{n} player{n !== 1 ? 's' : ''}{x.coach ? ` · Coach ${x.coach}` : ''}</span>
                </span>
                <span style={{ color: '#c7c7cc' }}><Icon n="chevron" size={20} /></span>
              </button>
            );
          })}
        </div>
        {isAdmin && (
          <button className="btn-outline" style={{ width: '100%', marginTop: 14 }}
            onClick={() => setGForm({ id: '', name: '', school: 'BISAD', days: '', time: '', years: '', coach: '', active: 'Y', notes: '', type: 'Club', coachCost: '', hallCost: '' })}>
            <Icon n="plus" size={18} />Add a group
          </button>
        )}
        <button className="btn-ghost" style={{ marginTop: 8 }} onClick={load}><Icon n="refresh" size={17} />Refresh</button>
      </div>
    );
  }

  // ── Term editor (admin) ──────────────────────────────
  if (tForm) {
    const f = tForm, set = (k, v) => setTForm(x => ({ ...x, [k]: v }));
    return (
      <div className="page pad" style={{ paddingTop: 14 }}>
        <style>{CSS}</style>
        <button className="back-btn" style={{ marginLeft: -6 }} onClick={() => setTForm(null)}><Icon n="back" size={20} />Fees</button>
        {errBox}
        <div className="fl"><label>Term name</label><input className="inp" value={f.name} onChange={e => set('name', e.target.value)} placeholder="Term 3 2026–27" /></div>
        <div className="row2">
          <div className="fl"><label>First day</label><input className="inp" type="date" value={f.start} onChange={e => set('start', e.target.value)} /></div>
          <div className="fl"><label>Last day</label><input className="inp" type="date" value={f.end} onChange={e => set('end', e.target.value)} /></div>
        </div>
        <div className="row2">
          <div className="fl"><label>Sessions, twice a week</label><input className="inp" type="number" value={f.sessionsTwice} onChange={e => set('sessionsTwice', e.target.value)} /></div>
          <div className="fl"><label>Price per session</label><input className="inp" type="number" value={f.rateTwice} onChange={e => set('rateTwice', e.target.value)} /></div>
        </div>
        <div className="row2">
          <div className="fl"><label>Sessions, once a week</label><input className="inp" type="number" value={f.sessionsOnce} onChange={e => set('sessionsOnce', e.target.value)} /></div>
          <div className="fl"><label>Price per session</label><input className="inp" type="number" value={f.rateOnce} onChange={e => set('rateOnce', e.target.value)} /></div>
        </div>
        <div className="alert-info" style={{ marginBottom: 14 }}>Full term: twice a week {Number(f.sessionsTwice || 0) * Number(f.rateTwice || 0)} AED, once a week {Number(f.sessionsOnce || 0) * Number(f.rateOnce || 0)} AED. Set the sessions a little below the calendar count to allow for holidays.</div>
        <button className="btn-primary" disabled={busy.term} onClick={async () => { if (await act('term', { action: 'save_term', term: f })) { setTermId(f.id || ''); setTForm(null); } }}>{busy.term ? 'Saving…' : 'Save term'}</button>
      </div>
    );
  }

  // ── Player editor ──────────────────────────────
  if (form) {
    const f = form, set = (k, v) => setForm(x => ({ ...x, [k]: v }));
    return (
      <div className="page pad" style={{ paddingTop: 14 }}>
        <style>{CSS}</style>
        <button className="back-btn" style={{ marginLeft: -6 }} onClick={() => setForm(null)}><Icon n="back" size={20} />{g.name}</button>
        {errBox}
        <div className="fl"><label>Player name</label><input className="inp" value={f.name} onChange={e => set('name', e.target.value)} /></div>
        <div className="row2">
          <div className="fl"><label>School year</label><input className="inp" value={f.year} onChange={e => set('year', e.target.value)} placeholder="Year 2" /></div>
          <div className="fl"><label>Date of birth</label><input className="inp" type="date" value={f.dob} onChange={e => set('dob', e.target.value)} /></div>
        </div>
        <div className="fl"><label>Parent name</label><input className="inp" value={f.parentName} onChange={e => set('parentName', e.target.value)} /></div>
        <div className="row2">
          <div className="fl"><label>Parent WhatsApp</label><input className="inp" type="tel" value={f.parentPhone} onChange={e => set('parentPhone', e.target.value)} placeholder="+971 50 …" /></div>
          <div className="fl"><label>Parent email</label><input className="inp" type="email" value={f.parentEmail} onChange={e => set('parentEmail', e.target.value)} /></div>
        </div>
        <div className="fl"><label>Medical, allergies or injuries</label><textarea className="inp" rows={2} value={f.medical} onChange={e => set('medical', e.target.value)} placeholder="Leave empty if none" /></div>
        <div className="fl"><label>Photos and videos allowed?</label>
          <select className="inp" value={f.photo} onChange={e => set('photo', e.target.value)}>
            <option value="">Not asked yet</option><option value="Y">Yes</option><option value="N">No photos</option>
          </select>
        </div>
        <div className="fl"><label>Group</label>
          <select className="inp" value={f.groupId} onChange={e => set('groupId', e.target.value)}>
            {data.groups.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}
          </select>
        </div>
        <button className="btn-primary" disabled={busy.player} onClick={async () => {
          if (await act('player', { action: 'save_player', player: f })) { setForm(null); if (f.groupId !== g.id) { setPid(null); } }
        }}>{busy.player ? 'Saving…' : f.id ? 'Save changes' : 'Add player'}</button>
        {f.id && (
          <button className="btn-danger" style={{ width: '100%', marginTop: 10 }} disabled={busy.player}
            onClick={async () => { if (confirm(`Mark ${f.name} as left the group? Their history is kept.`) && await act('player', { action: 'save_player', player: { ...f, status: 'Left' } })) { setForm(null); setPid(null); } }}>
            Mark as left the group
          </button>
        )}
      </div>
    );
  }

  // ── Player profile ──────────────────────────────
  const pl = pid && data.players.find(p => p.id === pid);
  if (pl) {
    const att = attOf(pl.id).filter(a => a.groupId === g.id);
    const notes = data.notes.filter(n => n.playerId === pl.id).sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
    const wa = waLink(pl.parentPhone);
    return (
      <div className="page pad" style={{ paddingTop: 14 }}>
        <style>{CSS}</style>
        <button className="back-btn" style={{ marginLeft: -6 }} onClick={() => setPid(null)}><Icon n="back" size={20} />{g.name}</button>
        {errBox}
        <div style={{ padding: '0 4px 12px' }}>
          <div className="ltitle" style={{ fontSize: 28 }}>{pl.name}</div>
          <div className="lsub">{[pl.year, g.name].filter(Boolean).join(' · ')}</div>
        </div>
        <div className="kd-stat">
          <div><b>{att.length}</b><span>sessions</span></div>
          <div><b>{groupDates.length ? Math.round(100 * att.length / groupDates.length) : 0}%</b><span>attendance</span></div>
          <div><b style={{ color: '#b86e00' }}>{starsOf(pl.id).length}</b><span>star awards</span></div>
        </div>
        {pl.medical && <div className="alert-err" style={{ marginTop: 0, marginBottom: 12 }}><Icon n="alert" size={18} style={{ marginTop: 1 }} /><span><b>Medical:</b> {pl.medical}</span></div>}
        <div className="card" style={{ padding: '4px 16px' }}>
          <div className="kd-info"><span>Parent</span><span>{pl.parentName || '–'}</span></div>
          <div className="kd-info"><span>WhatsApp</span><span>{pl.parentPhone || '–'}</span></div>
          <div className="kd-info"><span>Email</span><span style={{ wordBreak: 'break-all' }}>{pl.parentEmail || '–'}</span></div>
          <div className="kd-info"><span>Photos</span><span>{pl.photo === 'Y' ? 'Allowed' : pl.photo === 'N' ? 'Not allowed' : 'Not asked yet'}</span></div>
          {pl.dob && <div className="kd-info"><span>Date of birth</span><span>{fmt(pl.dob)} {pl.dob.slice(0, 4)}</span></div>}
        </div>
        <div style={{ display: 'flex', gap: 10, marginBottom: 6 }}>
          {isAdmin && wa && <a className="btn-primary" style={{ flex: 1, background: '#1f9d55' }} href={wa} target="_blank" rel="noreferrer"><Icon n="chat" size={19} />Message parent</a>}
          <button className="btn-outline" style={{ flex: isAdmin && wa ? 'none' : 1, minHeight: 54 }} onClick={() => setForm({ ...pl })}>Edit details</button>
        </div>
        <div className="sec">Add a note</div>
        {NoteForm({ playerId: pl.id })}
        <div className="sec">Notes and parent messages</div>
        {NoteList({ list: notes })}
      </div>
    );
  }

  // ── Group view ──────────────────────────────
  const sess = data.sessions.find(x => x.date === date && x.groupId === g.id);
  const cancelled = sess?.status === 'Cancelled';
  const hereIds = new Set(data.attendance.filter(a => a.date === date && a.groupId === g.id).map(a => a.playerId));
  const gNotes = data.notes.filter(n => n.groupId === g.id).sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
  return (
    <div className="page pad" style={{ paddingTop: 14 }}>
      <style>{CSS}</style>
      <button className="back-btn" style={{ marginLeft: -6 }} onClick={() => setGid(null)}><Icon n="back" size={20} />All groups</button>
      <div style={{ padding: '0 4px 14px' }}>
        <div className="ltitle" style={{ fontSize: 28 }}>{g.name}</div>
        <div className="lsub">{[g.years, daysLabel(g), g.time].filter(Boolean).join(' · ')}</div>
        {isAdmin && <button className="btn-ghost" style={{ minHeight: 36, padding: 0, marginTop: 2, color: '#0b8f84', fontWeight: 600 }}
          onClick={() => { setGForm({ id: g.id, name: g.name || '', school: g.school || '', days: g.days || '', time: g.time || '', years: g.years || '', coach: g.coach || '', active: g.active || 'Y', notes: g.notes || '', type: g.type || 'Club', coachCost: g.coachCost ?? '', hallCost: g.hallCost ?? '' }); window.scrollTo(0, 0); }}>
          Edit group (days, time, coach)</button>}
      </div>
      {isAdmin && roster.some(p => p.parentPhone) && (
        <button className="btn-primary" style={{ width: '100%', background: '#1f9d55', marginBottom: 12 }}
          onClick={() => { setSent({}); setBulk({ title: `${g.name} parents`, sub: g.name, list: recipients(roster), text: `Hi {name}, a message from Oasis Volleyball Club about ${g.name}:\n\n` }); window.scrollTo(0, 0); }}>
          <Icon n="chat" size={18} />Message all parents ({recipients(roster).length})</button>
      )}
      <div className="kd-sub">
        <button className={`kd-sb${sub === 'att' ? ' on' : ''}`} onClick={() => setSub('att')}>Roll call</button>
        <button className={`kd-sb${sub === 'players' ? ' on' : ''}`} onClick={() => setSub('players')}>Players</button>
        <button className={`kd-sb${sub === 'star' ? ' on' : ''}`} onClick={() => { setSub('star'); setWeek(w => w || weekOf(data.today)); setStarPick(null); }}>Star</button>
        <button className={`kd-sb${sub === 'notes' ? ' on' : ''}`} onClick={() => setSub('notes')}>Notes</button>
        {isAdmin && <button className={`kd-sb${sub === 'fees' ? ' on' : ''}`} onClick={() => { setSub('fees'); setFeeKid(null); }}>Fees</button>}
      </div>
      {errBox}

      {sub === 'att' && (
        <>
          <div className="kd-datebar">
            <button className="kd-arrow" aria-label="Previous session" onClick={() => { setDate(d => stepDay(g, d, -1)); setPlanOpen(false); }}><Icon n="back" size={22} /></button>
            <input className="inp" type="date" value={date} onChange={e => { setDate(e.target.value); setPlanOpen(false); }} style={{ textAlign: 'center' }} />
            <button className="kd-arrow" aria-label="Next session" onClick={() => { setDate(d => stepDay(g, d, 1)); setPlanOpen(false); }}><Icon n="chevron" size={22} /></button>
          </div>
          <div className="card">
            <div style={{ fontSize: 17, fontWeight: 600 }}>{fmtDay(date)}{date === data.today ? ' · today' : ''}</div>
            <div style={{ fontSize: 15, color: '#6e6e73', marginTop: 2 }}>
              {cancelled ? 'Session cancelled' : `${hereIds.size} of ${roster.length} here`}{sess?.plan && !planOpen ? ` · ${sess.plan}` : ''}
            </div>
            {planOpen ? (
              <div style={{ marginTop: 10 }}>
                <textarea className="inp" rows={2} value={plan} onChange={e => setPlan(e.target.value)} placeholder="What did you work on? Anything to remember?" />
                <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                  <button className="btn-outline" style={{ flex: 1 }} disabled={busy.sess} onClick={async () => { if (await act('sess', { action: 'set_session', date, groupId: g.id, status: sess?.status || '', plan })) setPlanOpen(false); }}>Save</button>
                  <button className="btn-outline" style={{ flex: 1, background: '#f2f2f7', color: '#3a3a3c' }} onClick={() => setPlanOpen(false)}>Close</button>
                </div>
              </div>
            ) : (
              <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
                <button className="btn-outline" onClick={() => { setPlan(sess?.plan || ''); setPlanOpen(true); }}>Session notes</button>
                <button className={cancelled ? 'btn-outline' : 'btn-danger'} disabled={busy.sess}
                  onClick={() => act('sess', { action: 'set_session', date, groupId: g.id, status: cancelled ? '' : 'Cancelled', plan: sess?.plan || '' })}>
                  {cancelled ? 'Undo cancel' : 'Cancel session'}
                </button>
              </div>
            )}
          </div>
          {!cancelled && <div className="sec">Tap who came</div>}
          {!cancelled && roster.map(p => {
            const here = hereIds.has(p.id); const k = 'a' + p.id;
            return (
              <button key={p.id} className={`kd-row${here ? ' on' : ''}`} disabled={busy[k]}
                onClick={() => act(k, { action: 'set_attendance', date, groupId: g.id, playerId: p.id, present: !here })}>
                <span className="kd-chk">{here ? <Icon n="check" size={18} stroke={3} /> : null}</span>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span className="kd-name">{p.name}</span>{p.medical && <span className="kd-flag"><Icon n="alert" size={13} stroke={2.2} />Medical</span>}
                  <span className="kd-meta" style={{ display: 'block' }}>{[p.year, p.photo === 'N' ? 'No photos' : ''].filter(Boolean).join(' · ') || ' '}</span>
                </span>
              </button>
            );
          })}
          {!cancelled && roster.length === 0 && <div className="alert-info">No players in this group yet. Add them in Players.</div>}
        </>
      )}

      {sub === 'players' && (
        <>
          <button className="btn-primary" style={{ marginBottom: 14 }}
            onClick={() => setForm({ id: '', groupId: g.id, name: '', year: '', dob: '', parentName: '', parentPhone: '', parentEmail: '', medical: '', photo: '', status: 'Active', joined: '', notes: '' })}>
            <Icon n="plus" size={19} />Add player
          </button>
          {roster.map(p => {
            const n = attOf(p.id).filter(a => a.groupId === g.id).length;
            return (
              <button key={p.id} className="kd-row" onClick={() => { setPid(p.id); window.scrollTo(0, 0); }}>
                <span className="gi" style={{ width: 38, height: 38, borderRadius: '50%', background: '#eef0f8', color: '#0d1b5e', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, flexShrink: 0 }}>{p.name.slice(0, 1).toUpperCase()}</span>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span className="kd-name">{p.name}</span>{p.medical && <span className="kd-flag">Medical</span>}
                  {starsOf(p.id).length > 0 && <span className="kd-cnt" style={{ marginLeft: 8 }}><Icon n="star" size={14} stroke={2.2} />{starsOf(p.id).length}</span>}
                  <span className="kd-meta" style={{ display: 'block' }}>{[p.year, `${n} session${n !== 1 ? 's' : ''}`, p.parentName ? `Parent: ${p.parentName}` : ''].filter(Boolean).join(' · ')}</span>
                </span>
                <span style={{ color: '#c7c7cc' }}><Icon n="chevron" size={18} /></span>
              </button>
            );
          })}
          {roster.length === 0 && <div className="alert-info">No players yet.</div>}
        </>
      )}

      {sub === 'star' && (() => {
        const wk = week || weekOf(data.today);
        const cur = (data.stars || []).find(x => x.week === wk && x.groupId === g.id);
        const curP = cur && data.players.find(p => p.id === cur.playerId);
        const wkEnd = add(wk, 6);
        const hereThisWeek = new Set(data.attendance.filter(a => a.groupId === g.id && a.date >= wk && a.date <= wkEnd).map(a => a.playerId));
        const gStars = (data.stars || []).filter(x => x.groupId === g.id);
        const ranked = roster.map(p => {
          const mine = gStars.filter(x => x.playerId === p.id);
          return { p, count: mine.length, last: mine.map(x => x.week).sort().pop() || '', here: hereThisWeek.has(p.id) };
        }).sort((a, b) => a.count - b.count || (b.here - a.here) || a.last.localeCompare(b.last) || a.p.name.localeCompare(b.p.name));
        const minCount = ranked.length ? Math.min(...ranked.filter(r => r.here || !hereThisWeek.size).map(r => r.count).concat([Infinity])) : 0;
        const link = curP ? waLink(curP.parentPhone, starMessage(cur, curP, g)) : '';
        return (
          <>
            <div className="kd-datebar">
              <button className="kd-arrow" aria-label="Previous week" onClick={() => { setWeek(add(wk, -7)); setStarPick(null); }}><Icon n="back" size={22} /></button>
              <div className="inp" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 600 }}>Week of {fmt(wk)}{wk === weekOf(data.today) ? ' · this week' : ''}</div>
              <button className="kd-arrow" aria-label="Next week" onClick={() => { setWeek(add(wk, 7)); setStarPick(null); }}><Icon n="chevron" size={22} /></button>
            </div>
            {cur && curP && !starPick ? (
              <div className="kd-star">
                <div className="kd-starico"><Icon n="star" size={30} stroke={2} /></div>
                <div style={{ fontSize: 13, opacity: .7, fontWeight: 600 }}>STAR OF THE WEEK</div>
                <h3>{curP.name}</h3>
                {cur.reason && <p>{cur.reason}</p>}
                <p style={{ fontSize: 13, opacity: .6 }}>Chosen by {cur.by}{cur.sentAt ? ` · sent to parent ${fmt(cur.sentAt.slice(0, 10))}` : ''}</p>
                <div style={{ display: 'flex', gap: 8, marginTop: 14, flexWrap: 'wrap' }}>
                  {!isAdmin ? <span style={{ fontSize: 13, opacity: .75, alignSelf: 'center' }}>{cur.sentAt ? 'Parent has been told' : 'Keri will let the parent know'}</span> : link ? <a className="btn-outline" href={link} target="_blank" rel="noreferrer" style={{ background: cur.sentAt ? 'rgba(255,255,255,.15)' : '#1f9d55', color: '#fff' }}
                      onClick={() => act('ss', { action: 'star_sent', week: wk, groupId: g.id })}><Icon n="chat" size={17} />{cur.sentAt ? 'Send again' : 'Tell the parent'}</a>
                    : <span style={{ fontSize: 13, opacity: .7 }}>No parent WhatsApp on file</span>}
                  <button className="btn-outline" style={{ background: 'rgba(255,255,255,.15)', color: '#fff' }} onClick={() => { setStarPick(cur.playerId); setStarWhy(cur.reason || ''); }}>Change</button>
                </div>
              </div>
            ) : (
              <>
                <div className="sec" style={{ marginTop: 6 }}>{starPick ? 'Why are they the star?' : 'Pick this week\'s star'}</div>
                {starPick && (() => { const sp = data.players.find(p => p.id === starPick); return (
                  <div className="card">
                    <div style={{ fontSize: 19, fontWeight: 700, marginBottom: 8 }}>{sp?.name}</div>
                    <textarea className="inp" rows={2} value={starWhy} onChange={e => setStarWhy(e.target.value)} placeholder="For example: amazing effort and always helping teammates" />
                    <button className="btn-primary" style={{ marginTop: 10 }} disabled={busy.star}
                      onClick={async () => { if (await act('star', { action: 'set_star', week: wk, groupId: g.id, playerId: starPick, reason: starWhy })) { setStarPick(null); setStarWhy(''); } }}>
                      <Icon n="star" size={19} />{busy.star ? 'Saving…' : 'Make them star of the week'}
                    </button>
                    <button className="btn-ghost" style={{ width: '100%', justifyContent: 'center' }} onClick={() => setStarPick(null)}>Cancel</button>
                  </div>
                ); })()}
                {!starPick && <div style={{ fontSize: 14, color: '#6e6e73', margin: '-2px 4px 10px' }}>Players with the fewest stars are at the top, so everyone gets a turn.</div>}
                {!starPick && ranked.map(r => (
                  <button key={r.p.id} className="kd-row" onClick={() => { setStarPick(r.p.id); setStarWhy(''); }}>
                    <span className="kd-chk" style={{ borderColor: '#f4c21b', color: '#b86e00', background: r.count ? '#fdf0c4' : '#fff', fontSize: 14, fontWeight: 700 }}>{r.count}</span>
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <span className="kd-name">{r.p.name}</span>{r.count === minCount && (r.here || !hereThisWeek.size) && <span className="kd-sugg">Suggested</span>}
                      <span className="kd-meta" style={{ display: 'block' }}>{[r.count ? `${r.count} star${r.count !== 1 ? 's' : ''}, last week of ${fmt(r.last)}` : 'No stars yet', r.here ? 'Here this week' : ''].filter(Boolean).join(' · ')}</span>
                    </span>
                    <span style={{ color: '#c7c7cc' }}><Icon n="chevron" size={18} /></span>
                  </button>
                ))}
                {!starPick && ranked.length === 0 && <div className="alert-info">Add players to this group first.</div>}
              </>
            )}
            {gStars.length > 0 && !starPick && (
              <>
                <div className="sec">Past stars</div>
                <div className="glist">
                  {[...gStars].sort((a, b) => b.week.localeCompare(a.week)).slice(0, 12).map(x => (
                    <button key={x.week} className="grow" onClick={() => setWeek(x.week)}>
                      <span className="gi" style={{ background: '#f4c21b', color: '#2a2000' }}><Icon n="star" size={17} stroke={2} /></span>
                      <span className="gt">{data.players.find(p => p.id === x.playerId)?.name || 'Unknown'}<span style={{ display: 'block', fontSize: 13, color: '#6e6e73' }}>Week of {fmt(x.week)}</span></span>
                    </button>
                  ))}
                </div>
              </>
            )}
          </>
        );
      })()}

      {sub === 'fees' && isAdmin && (() => {
        const terms = data.terms || [];
        const term = terms.find(t => t.id === termId) || terms.find(t => t.end >= data.today) || terms[terms.length - 1];
        if (!term) return <div className="alert-info">No terms yet.</div>;
        const inTerm = d => d >= term.start && d <= term.end;
        const held = heldSessions(data, g).filter(x => inTerm(x.date));
        const cost = held.reduce((t, x) => t + x.cost, 0);
        const pays = data.payments.filter(p => p.groupId === g.id && p.termId === term.id);
        const money = n => `${Math.round(Number(n) || 0).toLocaleString('en-US')} AED`;
        const termBar = (
          <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
            <select className="inp" value={term.id} onChange={e => { setTermId(e.target.value); setFeeKid(null); }}>
              {terms.map(t => <option key={t.id} value={t.id}>{t.name} ({fmt(t.start)} – {fmt(t.end)})</option>)}
            </select>
            <button className="btn-outline" style={{ minHeight: 50 }} onClick={() => setTForm({ ...term })}>Edit</button>
            <button className="btn-outline" style={{ minHeight: 50 }} aria-label="Add a term" onClick={() => setTForm({ id: '', name: '', start: '', end: '', sessionsTwice: term.sessionsTwice, sessionsOnce: term.sessionsOnce, rateTwice: term.rateTwice, rateOnce: term.rateOnce })}><Icon n="plus" size={18} /></button>
          </div>
        );
        const line = (k, v, c) => <div className="kd-info"><span>{k}</span><span style={c ? { color: c, fontWeight: 600 } : null}>{v}</span></div>;

        // ECA: ISM pays the club
        if (g.type === 'ECA') {
          const got = pays.reduce((t, p) => t + Number(p.amount || 0), 0);
          return (
            <>
              {termBar}
              <div className="card" style={{ padding: '4px 16px' }}>
                {line('ISM payouts received', money(got), '#1f9d55')}
                {line(`Sessions held (${held.length} × ${money(Number(g.coachCost || 0) + Number(g.hallCost || 0))})`, money(cost))}
                {line('Profit so far', money(got - cost), got - cost < 0 ? '#e5383b' : '#1f9d55')}
              </div>
              <div className="sec">Record an ISM payout</div>
              <div className="card">
                <div className="row2">
                  <div className="fl"><label>Amount (AED)</label><input className="inp" type="number" value={pay.amount} onChange={e => setPay(p => ({ ...p, amount: e.target.value }))} /></div>
                  <div className="fl"><label>Date received</label><input className="inp" type="date" value={pay.date || data.today} onChange={e => setPay(p => ({ ...p, date: e.target.value }))} /></div>
                </div>
                <div className="fl"><label>Notes</label><input className="inp" value={pay.notes} onChange={e => setPay(p => ({ ...p, notes: e.target.value }))} placeholder="For example: 9 students × 683, less 30%" /></div>
                <button className="btn-primary" disabled={busy.pay} onClick={async () => {
                  if (await act('pay', { action: 'add_payment', payment: { termId: term.id, groupId: g.id, playerId: '', amount: pay.amount, method: 'ISM payout', date: pay.date || data.today, notes: pay.notes } })) setPay({ amount: '', method: 'Aani', date: '', notes: '' });
                }}>{busy.pay ? 'Saving…' : 'Save payout'}</button>
              </div>
              {pays.length > 0 && <div className="sec">Payouts this term</div>}
              {pays.map(p => (
                <div key={p.id} className="kd-row" style={{ cursor: 'default' }}>
                  <span style={{ flex: 1 }}><span className="kd-name">{money(p.amount)}</span><span className="kd-meta" style={{ display: 'block' }}>{fmt(p.date)} · {p.method}{p.notes ? ` · ${p.notes}` : ''}</span></span>
                  <button className="btn-ghost" style={{ color: '#8e8e93' }} onClick={() => confirm(`Delete payout of ${money(p.amount)}?`) && act('dp' + p.id, { action: 'delete_payment', id: p.id })}><Icon n="x" size={18} /></button>
                </div>
              ))}
            </>
          );
        }

        // Club: each child pays a term fee
        const feeOf = pid => data.fees.find(f => f.playerId === pid && f.termId === term.id);
        const payOf = pid => pays.filter(p => p.playerId === pid);
        const rows = roster.map(p => ({ p, f: feeOf(p.id), st: feeStatus(feeOf(p.id), payOf(p.id)) }));
        const due = rows.reduce((t, r) => t + r.st.due, 0), paid = rows.reduce((t, r) => t + r.st.paid, 0);

        const kid = feeKid && data.players.find(p => p.id === feeKid);
        if (kid) {
          const existing = feeOf(kid.id);
          const f = fee || existing || (() => { const sg = suggestFee(term, g, 'Twice a week', '', kid.joined > term.start ? kid.joined : term.start);
            return { id: '', termId: term.id, groupId: g.id, playerId: kid.id, plan: 'Twice a week', day: '', start: kid.joined > term.start ? kid.joined : term.start, sessions: sg.sessions, rate: sg.rate, amount: sg.amount, discount: 0, notes: '' }; })();
          const recalc = ch => { const nf = { ...f, ...ch }; const sg = suggestFee(term, g, nf.plan, nf.day, nf.start); setFee({ ...nf, sessions: sg.sessions, rate: sg.rate, amount: sg.sessions * sg.rate }); };
          const setF = ch => { const nf = { ...f, ...ch }; nf.amount = Number(nf.sessions || 0) * Number(nf.rate || 0); setFee(nf); };
          const sg = suggestFee(term, g, f.plan, f.day, f.start);
          const st = feeStatus(existing, payOf(kid.id));
          const kp = payOf(kid.id);
          const wa = existing && st.balance > 0 && kid.parentPhone ? `https://wa.me/${String(kid.parentPhone).replace(/\D/g, '').replace(/^0/, '971')}?text=${encodeURIComponent(`Hi ${String(kid.parentName || '').split(' ')[0] || 'there'}, the ${term.name} volleyball fee for ${kid.name.split(' ')[0]} is ${money(st.balance)} (${existing.sessions} sessions${existing.plan === 'Once a week' ? ', once a week' : ''}). You can pay by bank transfer or Aani, with ${kid.name.split(' ')[0]}'s name as the reference:\n\n${PAY_TEXT}\n\nThank you! Oasis Volleyball Club`)}` : '';
          return (
            <>
              <button className="back-btn" style={{ marginLeft: -6, marginTop: -4 }} onClick={() => { setFeeKid(null); setFee(null); }}><Icon n="back" size={20} />All fees</button>
              <div style={{ padding: '0 4px 12px' }}><div className="ltitle" style={{ fontSize: 26 }}>{kid.name}</div><div className="lsub">{term.name} · {g.name}</div></div>
              {existing && (
                <div className="kd-stat">
                  <div><b>{money(st.due).replace(' AED', '')}</b><span>fee</span></div>
                  <div><b style={{ color: '#1f9d55' }}>{money(st.paid).replace(' AED', '')}</b><span>paid</span></div>
                  <div><b style={{ color: st.balance > 0 ? '#e5383b' : '#1f9d55' }}>{money(Math.max(0, st.balance)).replace(' AED', '')}</b><span>{st.balance > 0 ? 'still owed' : 'all paid'}</span></div>
                </div>
              )}
              {wa && <a className="btn-primary" style={{ background: '#1f9d55', marginBottom: 12 }} href={wa} target="_blank" rel="noreferrer"><Icon n="chat" size={19} />Send payment reminder</a>}
              <div className="sec">{existing ? 'Term fee' : 'Set the term fee'}</div>
              <div className="card">
                <div className="n-sel" style={{ marginBottom: 12 }}>
                  {['Twice a week', 'Once a week'].map(pl => <button key={pl} className={`n-btn${f.plan === pl ? ' on' : ''}`} onClick={() => recalc({ plan: pl, day: pl === 'Once a week' ? (f.day !== '' ? f.day : String(gDays(g)[0] ?? '')) : '' })}>{pl}</button>)}
                </div>
                <div className="row2">
                  {f.plan === 'Once a week' && (
                    <div className="fl"><label>Which day</label>
                      <select className="inp" value={f.day} onChange={e => recalc({ day: e.target.value })}>
                        {gDays(g).map(d => <option key={d} value={String(d)}>{['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][d]}</option>)}
                      </select>
                    </div>
                  )}
                  <div className="fl"><label>Starts</label><input className="inp" type="date" value={f.start || term.start} onChange={e => recalc({ start: e.target.value })} /></div>
                </div>
                {sg.prorated && <div className="alert-warn" style={{ marginBottom: 12 }}><Icon n="info" size={18} style={{ marginTop: 1 }} /><span>Joining late: {sg.left} of {sg.all} training days left, so {sg.sessions} of {sg.full} sessions.</span></div>}
                <div className="row2">
                  <div className="fl"><label>Sessions</label><input className="inp" type="number" value={f.sessions} onChange={e => setF({ sessions: e.target.value })} /></div>
                  <div className="fl"><label>Price per session</label><input className="inp" type="number" value={f.rate} onChange={e => setF({ rate: e.target.value })} /></div>
                </div>
                <div className="row2">
                  <div className="fl"><label>Discount (AED)</label><input className="inp" type="number" value={f.discount} onChange={e => setFee({ ...f, discount: e.target.value })} placeholder="e.g. sibling" /></div>
                  <div className="fl"><label>Notes</label><input className="inp" value={f.notes} onChange={e => setFee({ ...f, notes: e.target.value })} /></div>
                </div>
                <div style={{ fontSize: 17, fontWeight: 700, margin: '2px 2px 12px' }}>Fee: {money(Number(f.amount || 0) - Number(f.discount || 0))}</div>
                <button className="btn-primary" disabled={busy.fee} onClick={async () => { if (await act('fee', { action: 'save_fee', fee: { ...f, id: existing?.id || f.id } })) setFee(null); }}>{busy.fee ? 'Saving…' : existing ? 'Update fee' : 'Save fee'}</button>
              </div>
              {existing && (
                <>
                  <div className="sec">Record a payment</div>
                  <div className="card">
                    <div className="row2">
                      <div className="fl"><label>Amount (AED)</label><input className="inp" type="number" value={pay.amount} placeholder={String(Math.max(0, st.balance))} onChange={e => setPay(p => ({ ...p, amount: e.target.value }))} /></div>
                      <div className="fl"><label>Date</label><input className="inp" type="date" value={pay.date || data.today} onChange={e => setPay(p => ({ ...p, date: e.target.value }))} /></div>
                    </div>
                    <div className="n-sel" style={{ marginBottom: 12 }}>
                      {PAY_METHODS.filter(m => m !== 'ISM payout').map(m => <button key={m} className={`n-btn${pay.method === m ? ' on' : ''}`} onClick={() => setPay(p => ({ ...p, method: m }))}>{m}</button>)}
                    </div>
                    <button className="btn-primary" disabled={busy.pay} onClick={async () => {
                      const amount = pay.amount || Math.max(0, st.balance);
                      if (await act('pay', { action: 'add_payment', payment: { termId: term.id, groupId: g.id, playerId: kid.id, amount, method: pay.method, date: pay.date || data.today, notes: pay.notes } })) setPay({ amount: '', method: pay.method, date: '', notes: '' });
                    }}>{busy.pay ? 'Saving…' : `Save payment${pay.amount ? '' : ` of ${money(Math.max(0, st.balance))}`}`}</button>
                  </div>
                  {kp.length > 0 && <div className="sec">Payments</div>}
                  {kp.map(p => (
                    <div key={p.id} className="kd-row" style={{ cursor: 'default' }}>
                      <span style={{ flex: 1 }}><span className="kd-name">{money(p.amount)}</span><span className="kd-meta" style={{ display: 'block' }}>{fmt(p.date)} · {p.method} · by {p.by}</span></span>
                      <button className="btn-ghost" style={{ color: '#8e8e93' }} onClick={() => confirm(`Delete payment of ${money(p.amount)}?`) && act('dp' + p.id, { action: 'delete_payment', id: p.id })}><Icon n="x" size={18} /></button>
                    </div>
                  ))}
                  <button className="btn-ghost" style={{ color: '#e5383b', marginTop: 6 }} onClick={() => confirm('Remove this fee? Payments stay recorded.') && act('df', { action: 'delete_fee', id: existing.id }).then(() => setFee(null))}>Remove fee</button>
                </>
              )}
            </>
          );
        }

        return (
          <>
            {termBar}
            <div className="card" style={{ padding: '4px 16px' }}>
              {line('Fees due', money(due))}
              {line('Paid', money(paid), '#1f9d55')}
              {line('Still owed', money(due - paid), due - paid > 0 ? '#e5383b' : '#1f9d55')}
              {line(`Sessions held (${held.length} × ${money(Number(g.coachCost || 0) + Number(g.hallCost || 0))})`, money(cost))}
              {line('Profit so far (paid − costs)', money(paid - cost), paid - cost < 0 ? '#e5383b' : '#1f9d55')}
            </div>
            <div className="sec">Players</div>
            {rows.map(({ p, f, st }) => {
              const [bg, fg, txt] = !f ? ['#f2f2f7', '#6e6e73', 'Set fee'] : st.balance <= 0 ? ['#e8f7ee', '#1f9d55', 'Paid'] : st.paid > 0 ? ['#fff4e0', '#b86e00', `Owes ${Math.round(st.balance)}`] : ['#fdecec', '#e5383b', `Owes ${Math.round(st.balance)}`];
              return (
                <button key={p.id} className="kd-row" onClick={() => { setFeeKid(p.id); setFee(null); setPay({ amount: '', method: 'Aani', date: '', notes: '' }); window.scrollTo(0, 0); }}>
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span className="kd-name">{p.name}</span>
                    <span className="kd-meta" style={{ display: 'block' }}>{f ? `${f.plan} · ${f.sessions} sessions · ${money(st.due)}${Number(f.sessions) < Number(f.plan === 'Once a week' ? term.sessionsOnce : term.sessionsTwice) ? ' · joined late' : ''}` : 'No fee set for this term'}</span>
                  </span>
                  <span style={{ fontSize: 13, fontWeight: 600, padding: '5px 10px', borderRadius: 8, background: bg, color: fg, whiteSpace: 'nowrap' }}>{txt}</span>
                </button>
              );
            })}
            {rows.length === 0 && <div className="alert-info">No players in this group yet.</div>}
          </>
        );
      })()}

      {sub === 'notes' && (
        <>
          {NoteForm({ playerId: '' })}
          <div className="sec">All notes for this group</div>
          {NoteList({ list: gNotes })}
        </>
      )}
    </div>
  );
}

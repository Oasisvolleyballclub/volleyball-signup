'use client';
import { useState, useEffect, useCallback } from 'react';
import Icon from './Icons';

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
const waLink = phone => { const d = String(phone || '').replace(/\D/g, ''); return d ? `https://wa.me/${d.startsWith('0') ? '971' + d.slice(1) : d}` : ''; };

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
  const [note, setNote] = useState({ type: 'Comment', text: '' });
  const [planOpen, setPlanOpen] = useState(false);
  const [plan, setPlan] = useState('');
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
  const groupDates = g ? [...new Set(data.attendance.filter(a => a.groupId === g.id).map(a => a.date))] : [];
  const errBox = err && <div className="alert-err" style={{ marginBottom: 12 }}><Icon n="alert" size={18} style={{ marginTop: 1 }} /><span>{err}</span></div>;

  // ── Group editor (admin) ──────────────────────────────
  if (gForm) {
    const f = gForm, set = (k, v) => setGForm(x => ({ ...x, [k]: v }));
    return (
      <div className="page pad" style={{ paddingTop: 14 }}>
        <style>{CSS}</style>
        <button className="back-btn" style={{ marginLeft: -6 }} onClick={() => setGForm(null)}><Icon n="back" size={20} />Groups</button>
        {errBox}
        <div className="fl"><label>Group name</label><input className="inp" value={f.name} onChange={e => set('name', e.target.value)} placeholder="BISAD U15" /></div>
        <div className="row2">
          <div className="fl"><label>School</label><input className="inp" value={f.school} onChange={e => set('school', e.target.value)} /></div>
          <div className="fl"><label>Years / ages</label><input className="inp" value={f.years} onChange={e => set('years', e.target.value)} placeholder="Year 7–9" /></div>
        </div>
        <div className="row2">
          <div className="fl"><label>Days</label><input className="inp" value={f.days} onChange={e => set('days', e.target.value)} placeholder="Mon,Wed" /></div>
          <div className="fl"><label>Time</label><input className="inp" value={f.time} onChange={e => set('time', e.target.value)} placeholder="5:00–6:30 pm" /></div>
        </div>
        <div className="fl"><label>Coach</label><input className="inp" value={f.coach} onChange={e => set('coach', e.target.value)} /></div>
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

  // ── Groups list ──────────────────────────────
  if (!g) {
    return (
      <div className="page pad" style={{ paddingTop: 18 }}>
        <style>{CSS}</style>
        <div style={{ padding: '0 4px 14px' }}><div className="ltitle">Kids</div><div className="lsub">Choose a group</div></div>
        {errBox}
        <div className="kd-groups">
          {groups.map((x, i) => {
            const n = data.players.filter(p => p.groupId === x.id && p.status !== 'Left').length;
            const short = (x.name.match(/U\d+|\d[–-]\d/) || [x.name.slice(0, 2)])[0].replace('-', '–');
            return (
              <button key={x.id} className="kd-group" onClick={() => { setGid(x.id); setSub('att'); setPid(null); setDate(defaultDay(x, data.today)); window.scrollTo(0, 0); }}
                style={x.active === 'N' ? { opacity: .5 } : null}>
                <span className="kd-gico" style={{ background: GROUP_COLORS[i % GROUP_COLORS.length] }}>{short}</span>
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
            onClick={() => setGForm({ id: '', name: '', school: 'BISAD', days: '', time: '', years: '', coach: '', active: 'Y', notes: '' })}>
            <Icon n="plus" size={18} />Add a group
          </button>
        )}
        <button className="btn-ghost" style={{ marginTop: 8 }} onClick={load}><Icon n="refresh" size={17} />Refresh</button>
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

  const NoteForm = ({ playerId }) => (
    <div className="card">
      <div className="kd-types">
        {NOTE_TYPES.map(t => <button key={t} className={`kd-type${note.type === t ? ' on' : ''}`} style={note.type === t ? null : { background: '#f2f2f7' }} onClick={() => setNote(n => ({ ...n, type: t }))}>{t}</button>)}
      </div>
      <textarea className="inp" rows={3} placeholder={note.type === 'Parent message' ? 'What did you tell the parent, or what did they say?' : 'Write a note'}
        defaultValue={note.text} onBlur={e => setNote(n => ({ ...n, text: e.target.value }))} id={'kd-note-' + (playerId || 'group')} />
      <button className="btn-primary" style={{ marginTop: 10 }} disabled={busy.note} onClick={async () => {
        const el = document.getElementById('kd-note-' + (playerId || 'group')); const text = el ? el.value : note.text;
        if (await act('note', { action: 'add_note', groupId: g.id, playerId: playerId || '', type: note.type, text, date: data.today })) { setNote({ type: note.type, text: '' }); if (el) el.value = ''; }
      }}>{busy.note ? 'Saving…' : 'Save note'}</button>
    </div>
  );
  const NoteList = ({ list }) => list.length === 0
    ? <div className="alert-info">No notes yet.</div>
    : list.map(n => {
      const [bg, fg] = NOTE_COLORS[n.type] || NOTE_COLORS.Comment;
      const who = data.players.find(p => p.id === n.playerId);
      return (
        <div key={n.id} className="kd-note">
          <span className="kd-ntype" style={{ background: bg, color: fg }}>{n.type}</span>
          {who && <span style={{ fontSize: 15, fontWeight: 600, marginLeft: 8 }}>{who.name}</span>}
          <div className="kd-ntext">{n.text}</div>
          <div className="kd-nmeta"><span>{fmt(n.date)} · {n.by}</span>
            {(isAdmin || n.by === data.me) && <button className="btn-ghost" style={{ minHeight: 30, padding: 0, color: '#8e8e93' }}
              onClick={() => confirm('Delete this note?') && act('dn' + n.id, { action: 'delete_note', id: n.id })}><Icon n="x" size={16} /></button>}
          </div>
        </div>
      );
    });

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
          <div><b>{att.length ? fmt(att.map(a => a.date).sort().pop()) : '–'}</b><span>last here</span></div>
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
          {wa && <a className="btn-primary" style={{ flex: 1, background: '#1f9d55' }} href={wa} target="_blank" rel="noreferrer"><Icon n="chat" size={19} />Message parent</a>}
          <button className="btn-outline" style={{ flex: wa ? 'none' : 1, minHeight: 54 }} onClick={() => setForm({ ...pl })}>Edit</button>
        </div>
        <div className="sec">Add a note</div>
        <NoteForm playerId={pl.id} />
        <div className="sec">Notes and parent messages</div>
        <NoteList list={notes} />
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
      </div>
      <div className="kd-sub">
        <button className={`kd-sb${sub === 'att' ? ' on' : ''}`} onClick={() => setSub('att')}>Attendance</button>
        <button className={`kd-sb${sub === 'players' ? ' on' : ''}`} onClick={() => setSub('players')}>Players</button>
        <button className={`kd-sb${sub === 'notes' ? ' on' : ''}`} onClick={() => setSub('notes')}>Notes</button>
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
                  <span className="kd-meta" style={{ display: 'block' }}>{[p.year, `${n} session${n !== 1 ? 's' : ''}`, p.parentName ? `Parent: ${p.parentName}` : ''].filter(Boolean).join(' · ')}</span>
                </span>
                <span style={{ color: '#c7c7cc' }}><Icon n="chevron" size={18} /></span>
              </button>
            );
          })}
          {roster.length === 0 && <div className="alert-info">No players yet.</div>}
        </>
      )}

      {sub === 'notes' && (
        <>
          <NoteForm playerId="" />
          <div className="sec">All notes for this group</div>
          <NoteList list={gNotes} />
        </>
      )}
    </div>
  );
}

'use client';
// School outreach calling list: one school at a time, tap to call, one tap for what happened.
import { useEffect, useMemo, useState } from 'react';

const STATUS = {
  'No answer': ['#fde7cc', '#8a4b00'], 'Left message': ['#fdf1c2', '#7a5d00'], 'Call back': ['#dce8ff', '#1d4ea8'],
  'Emailed': ['#d4f3ef', '#0b6b62'], 'Interested': ['#d8f5dd', '#17703a'], 'Meeting booked': ['#ece0fb', '#6233a8'],
  'Not interested': ['#f1f2f6', '#5a6386'],
};
const PRI = { High: '#e0457b', Medium: '#3d7be0', Low: '#a6adc4' };
const FOLLOW = ['No answer', 'Left message', 'Call back', 'Emailed'];
const TABS = [['next', 'To call'], ['follow', 'Follow up'], ['won', 'Interested'], ['all', 'All']];
const RANK = { High: 0, Medium: 1, Low: 2 };
const pad = n => String(n).padStart(2, '0');
const plus = (today, n) => { const [y, m, d] = today.split('-').map(Number); const x = new Date(y, m - 1, d + n); return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`; };
const nice = s => { if (!s) return ''; const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }); };
const isNew = s => !s.status || s.status === 'Not contacted';

const CSS = `
.sc-tabs{display:flex;gap:6px;overflow-x:auto;padding:2px 0 12px;scrollbar-width:none}
.sc-tab{flex:none;border:none;border-radius:99px;padding:10px 16px;background:#fff;color:#6e6e73;font:inherit;font-weight:600;font-size:15px;min-height:44px;cursor:pointer}
.sc-tab.on{background:#0d1b5e;color:#fff}
.sc-tab em{font-style:normal;opacity:.7;margin-left:4px}
.sc-item{display:flex;align-items:center;gap:12px;width:100%;text-align:left;border:none;background:#fff;border-radius:16px;padding:14px 16px;margin-bottom:8px;font:inherit;color:inherit;cursor:pointer}
.sc-item .n{font-weight:700;line-height:1.3}
.sc-item .s{font-size:14px;color:#6e6e73;margin-top:2px}
.sc-dot{width:10px;height:10px;border-radius:50%;flex:none}
.sc-pill{flex:none;font-size:13px;font-weight:600;padding:5px 10px;border-radius:99px;white-space:nowrap}
.sc-call{display:flex;align-items:center;justify-content:center;margin:16px 0 6px;background:#12cdbd;color:#06243a;text-decoration:none;font-weight:800;font-size:19px;border-radius:18px;min-height:60px}
.sc-box{background:#fff;border-radius:18px;padding:16px;margin-top:14px}
.sc-box h3{margin:0 0 10px;font-size:16px}
.sc-opts{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.sc-opt{border:none;border-radius:14px;padding:12px 10px;min-height:48px;font:inherit;font-weight:700;font-size:15px;cursor:pointer}
.sc-opt.on{box-shadow:0 0 0 3px #0d1b5e inset}
.sc-when{display:flex;flex-wrap:wrap;gap:6px}
.sc-when button{border:none;border-radius:99px;padding:9px 14px;font:inherit;font-weight:600;font-size:14px;background:#f2f2f7;min-height:40px;cursor:pointer}
.sc-when button.on{background:#0d1b5e;color:#fff}
.sc-log div{font-size:14px;border-left:3px solid #e5e5ea;padding-left:10px;margin-bottom:8px}
`;

export default function SchoolsAdmin() {
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const [tab, setTab] = useState('next');
  const [q, setQ] = useState('');
  const [shown, setShown] = useState(25);
  const [open, setOpen] = useState(null);
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  const load = () => fetch('/api/schools', { cache: 'no-store' }).then(r => r.json()).then(j => (j.error ? setErr(j.error) : (setData(j), setErr('')))).catch(() => setErr('Could not load the schools'));
  // Everyone's calls show up here: refresh every 30 seconds while the list is open
  useEffect(() => { load(); const t = setInterval(() => { if (!document.hidden) load(); }, 30000); return () => clearInterval(t); }, []);

  const list = data?.schools || [];
  const today = data?.today || '';
  const counts = useMemo(() => ({
    next: list.filter(isNew).length, follow: list.filter(s => FOLLOW.includes(s.status)).length,
    won: list.filter(s => s.status === 'Interested' || s.status === 'Meeting booked').length, all: list.length,
  }), [list]);
  const rows = useMemo(() => {
    if (tab === 'next') return list.filter(isNew).sort((a, b) => (RANK[a.priority] ?? 3) - (RANK[b.priority] ?? 3) || a.name.localeCompare(b.name));
    if (tab === 'follow') return list.filter(s => FOLLOW.includes(s.status)).sort((a, b) => (a.follow || '9999').localeCompare(b.follow || '9999'));
    if (tab === 'won') return list.filter(s => s.status === 'Interested' || s.status === 'Meeting booked').sort((a, b) => (b.last || '').localeCompare(a.last || ''));
    const k = q.trim().toLowerCase();
    return list.filter(s => !k || (s.name + ' ' + s.area).toLowerCase().includes(k)).sort((a, b) => a.name.localeCompare(b.name));
  }, [list, tab, q]);

  const school = open && list.find(s => s.id === open);
  const start = s => { setOpen(s.id); setForm({ status: isNew(s) ? '' : s.status, follow: s.follow || '', spoke: s.spoke || '', notes: s.notes || '', phone: '' }); window.scrollTo(0, 0); };
  const pick = st => setForm(f => ({ ...f, status: st, follow: st === 'Not interested' ? '' : f.follow || (FOLLOW.includes(st) ? plus(today, st === 'Call back' ? 1 : 3) : f.follow) }));
  const save = async () => {
    setBusy(true); setErr('');
    try {
      const r = await fetch('/api/schools', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'update', id: open, ...form, status: form.status || school.status }) });
      const j = await r.json(); if (!r.ok || j.error) throw new Error(j.error || 'Could not save');
      setData(j); setOpen(null); setMsg('Saved'); setTimeout(() => setMsg(''), 2000);
    } catch (e) { setErr(e.message); }
    setBusy(false);
  };

  if (school && form) return (
    <div className="page pad" style={{ paddingTop: 10 }}>
      <style>{CSS}</style>
      <button className="btn-ghost" style={{ padding: '10px 0', color: '#0a7d73', fontWeight: 700 }} onClick={() => setOpen(null)}>‹ All schools</button>
      <div className="ltitle" style={{ marginTop: 4 }}>{school.name}</div>
      <div className="lsub">{[school.area, school.type, school.grades].filter(Boolean).join(' · ')}</div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
        <span className="sc-pill" style={{ background: '#fff' }}>{school.priority} priority</span>
        {school.vb === 'Yes' && <span className="sc-pill" style={{ background: '#fff' }}>Volleyball played here</span>}
        {school.fac && <span className="sc-pill" style={{ background: '#fff' }}>{school.fac}</span>}
      </div>
      {school.phone
        ? <><a className="sc-call" href={`tel:${school.phone.replace(/\s/g, '')}`}>Call school</a><div className="lsub" style={{ textAlign: 'center', marginTop: 0 }}>{school.phone}</div></>
        : <div className="sc-box"><h3>No phone number yet</h3><input className="inp" placeholder="Add a number if you find one" inputMode="tel" value={form.phone} onChange={e => setForm(f => ({ ...f, phone: e.target.value }))} /></div>}
      <div className="sc-box">
        <h3>What happened?</h3>
        <div className="sc-opts">
          {Object.entries(STATUS).map(([n, [bg, fg]]) => <button key={n} className={`sc-opt${form.status === n ? ' on' : ''}`} style={{ background: bg, color: fg }} onClick={() => pick(n)}>{n}</button>)}
        </div>
        <div className="fl" style={{ marginTop: 14 }}><label>Call again on</label></div>
        <div className="sc-when">
          {[['Tomorrow', plus(today, 1)], ['In 3 days', plus(today, 3)], ['Next week', plus(today, 7)], ['No follow-up', '']].map(([l, v]) =>
            <button key={l} className={form.follow === v ? 'on' : ''} onClick={() => setForm(f => ({ ...f, follow: v }))}>{l}</button>)}
        </div>
        <input className="inp" type="date" style={{ marginTop: 8 }} value={form.follow} onChange={e => setForm(f => ({ ...f, follow: e.target.value }))} aria-label="Follow-up date" />
        <div className="fl" style={{ marginTop: 14 }}><label>Who you spoke to</label><input className="inp" value={form.spoke} placeholder="e.g. Sara, facilities manager" onChange={e => setForm(f => ({ ...f, spoke: e.target.value }))} /></div>
        <div className="fl" style={{ marginTop: 10 }}><label>Notes</label><textarea className="inp" style={{ minHeight: 96 }} value={form.notes} placeholder="Price, free evenings, ceiling height, interest in ECAs…" onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} /></div>
        {err && <div style={{ color: '#e5383b', fontSize: 14, marginTop: 8 }}>{err}</div>}
        <button className="btn-primary" style={{ marginTop: 14 }} disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save'}</button>
      </div>
      {school.log?.length > 0 && (
        <div className="sc-box sc-log"><h3>History</h3>
          {[...school.log].reverse().map((l, i) => <div key={i}><b>{l.s || 'Note'}</b> · {l.by} · {nice(l.d)}{l.n && <><br />{l.n}</>}</div>)}
        </div>
      )}
      {school.research && <div className="lsub" style={{ marginTop: 12 }}>{school.research}</div>}
    </div>
  );

  return (
    <div className="page pad" style={{ paddingTop: 14 }}>
      <style>{CSS}</style>
      {msg && <div className="lsub" style={{ color: '#1f9d55', fontWeight: 600, marginTop: 0 }}>{msg}</div>}
      {err && <div className="lsub" style={{ color: '#e5383b', marginTop: 0 }}>{err}</div>}
      {!data && !err && <div className="lsub">Loading schools…</div>}
      {data && <>
        <div className="sc-tabs">
          {TABS.map(([k, l]) => <button key={k} className={`sc-tab${tab === k ? ' on' : ''}`} onClick={() => { setTab(k); setShown(25); }}>{l}<em>{counts[k]}</em></button>)}
        </div>
        {tab === 'all' && <input className="inp" style={{ marginBottom: 12 }} placeholder="Search schools or areas" value={q} onChange={e => { setQ(e.target.value); setShown(25); }} />}
        <div className="lsub" style={{ margin: '0 2px 10px' }}>{{ next: 'Highest priority first. Tap a school to call.', follow: 'Soonest follow-up first.', won: 'Schools that said yes or want to meet.', all: '' }[tab]}</div>
        {!rows.length && <div className="lsub" style={{ textAlign: 'center', padding: 30 }}>{tab === 'won' ? 'No interested schools yet. Keep calling!' : 'Nothing here yet.'}</div>}
        {rows.slice(0, shown).map(s => {
          const due = FOLLOW.includes(s.status) && s.follow && s.follow <= today;
          let right = null;
          if (tab === 'follow' && s.follow) right = <span className="sc-pill" style={{ background: due ? '#fde2e2' : '#f2f2f7', color: due ? '#a8201a' : '#6e6e73' }}>{s.follow < today ? 'Overdue' : s.follow === today ? 'Today' : nice(s.follow)}</span>;
          else if (!isNew(s) && STATUS[s.status]) right = <span className="sc-pill" style={{ background: STATUS[s.status][0], color: STATUS[s.status][1] }}>{s.status}</span>;
          return (
            <button key={s.id} className="sc-item" onClick={() => start(s)}>
              <span className="sc-dot" style={{ background: PRI[s.priority] || '#a6adc4' }} title={`${s.priority} priority`} />
              <span style={{ flex: 1, minWidth: 0 }}><div className="n">{s.name}</div><div className="s">{s.area}{!isNew(s) && s.by ? ` · ${s.by}` : ''}</div></span>
              {right}
            </button>
          );
        })}
        {rows.length > shown && <button className="btn-outline" style={{ width: '100%' }} onClick={() => setShown(n => n + 25)}>Show more</button>}
      </>}
    </div>
  );
}

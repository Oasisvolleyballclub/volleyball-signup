'use client';
// Weekly to-do list. Anyone with a login picks a job ("I'll do it"), then ticks it off.
// Keri and the growth coordinator add, edit and remove jobs.
import { useEffect, useState } from 'react';

const AREA_COL = {
  Schools: '#3d5afe', 'Social games': '#0d1b5e', "Women's team": '#d4537e', Kids: '#0a9e91',
  Marketing: '#e07b00', Admin: '#1f9d55', Other: '#8e8e93',
};
const nice = s => { if (!s) return ''; const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }); };
const BLANK = { id: '', title: '', details: '', area: 'Other', for: 'Anyone', weekly: true };

const CSS = `
.td-head{display:flex;align-items:baseline;justify-content:space-between;margin:2px 2px 12px}
.td-head b{font-size:15px;color:#6e6e73;font-weight:600}
.td-bar{height:8px;border-radius:99px;background:#e5e5ea;overflow:hidden;margin:0 2px 16px}
.td-bar i{display:block;height:100%;background:#12cdbd;border-radius:99px}
.td-tabs{display:flex;gap:6px;overflow-x:auto;padding:2px 0 12px;scrollbar-width:none}
.td-tab{flex:none;border:none;border-radius:99px;padding:10px 16px;background:#fff;color:#6e6e73;font:inherit;font-weight:600;font-size:15px;min-height:44px;cursor:pointer}
.td-tab.on{background:#0d1b5e;color:#fff}
.td-tab em{font-style:normal;opacity:.7;margin-left:4px}
.td-card{background:#fff;border-radius:16px;padding:14px 16px;margin-bottom:8px}
.td-card.done .t{text-decoration:line-through;color:#8e8e93}
.td-top{display:flex;gap:10px;align-items:flex-start}
.td-top .t{font-weight:700;line-height:1.3;flex:1}
.td-d{font-size:14px;color:#6e6e73;margin-top:4px;line-height:1.4;white-space:pre-wrap}
.td-meta{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px;align-items:center}
.td-pill{font-size:12px;font-weight:700;padding:4px 9px;border-radius:99px;white-space:nowrap}
.td-acts{display:flex;gap:8px;margin-top:12px}
.td-btn{flex:1;border:none;border-radius:12px;min-height:44px;font:inherit;font-weight:700;font-size:15px;cursor:pointer}
.td-go{background:#12cdbd;color:#06243a}
.td-ok{background:#0d1b5e;color:#fff}
.td-soft{background:#f2f2f7;color:#1c1c1e;flex:none;padding:0 14px}
.td-who{font-size:14px;font-weight:600;color:#0d1b5e}
.td-edit{border:none;background:none;color:#8e8e93;font:inherit;font-size:14px;cursor:pointer;padding:2px 0 2px 8px}
.td-sec{font-size:13px;font-weight:700;color:#8e8e93;text-transform:uppercase;letter-spacing:.04em;margin:18px 4px 8px}
.td-form{background:#fff;border-radius:18px;padding:16px;margin-bottom:14px}
.td-chips{display:flex;flex-wrap:wrap;gap:6px}
.td-chips button{border:none;border-radius:99px;padding:8px 13px;font:inherit;font-weight:600;font-size:14px;background:#f2f2f7;min-height:38px;cursor:pointer}
.td-chips button.on{background:#0d1b5e;color:#fff}
.td-empty{text-align:center;color:#8e8e93;padding:30px 10px}
`;

export default function TodoAdmin() {
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  const [tab, setTab] = useState('open');
  const [busy, setBusy] = useState('');
  const [form, setForm] = useState(null);

  const load = async () => {
    try {
      const r = await fetch('/api/todo', { cache: 'no-store' });
      const j = await r.json();
      if (!r.ok || j.error) throw new Error(j.error || 'Could not load');
      setD(j); setErr('');
    } catch (e) { setErr(e.message); }
  };
  useEffect(() => { load(); const t = setInterval(load, 30000); return () => clearInterval(t); }, []);

  const act = async (body, key) => {
    setBusy(key || body.id || 'x');
    try {
      const r = await fetch('/api/todo', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const j = await r.json();
      if (j.jobs) setD(j);
      if (!r.ok || j.error) throw new Error(j.error || 'Something went wrong');
      setErr(''); return true;
    } catch (e) { setErr(e.message); load(); return false; }
    finally { setBusy(''); }
  };

  if (!d) return <div className="card" style={{ padding: 20 }}><style>{CSS}</style>{err || 'Loading…'}</div>;

  const later = d.jobs.filter(j => j.next);
  const jobs = d.jobs.filter(j => !j.next);
  const done = jobs.filter(j => j.status === 'Done').length;
  const forMe = j => j.for === d.me || j.by === d.me;
  const lists = {
    open: jobs.filter(j => !j.status && (j.for === 'Anyone' || j.for === d.me)),
    mine: jobs.filter(j => forMe(j) && j.status !== 'Done'),
    all: jobs,
  };
  const TABS = [['open', 'Up for grabs'], ['mine', 'Mine'], ['all', 'Whole week']];
  const shown = [...lists[tab]].sort((a, b) => (a.status === 'Done') - (b.status === 'Done') || (b.old - a.old));
  const groups = tab === 'all'
    ? [['To do', shown.filter(j => j.status !== 'Done')], ['Done', shown.filter(j => j.status === 'Done')], ['Planned for next week', later]]
    : [['', shown]];

  const save = async () => { if (await act({ action: 'save', ...form }, 'form')) setForm(null); };

  return (
    <div>
      <style>{CSS}</style>
      <div className="td-head">
        <span style={{ fontWeight: 800, fontSize: 20 }}>Week of {nice(d.week)}</span>
        <b>{done} of {jobs.length} done</b>
      </div>
      <div className="td-bar"><i style={{ width: `${jobs.length ? (done / jobs.length) * 100 : 0}%` }} /></div>

      {err && <div className="card" style={{ background: '#fff1f1', color: '#b42318', padding: 12, marginBottom: 12 }}>{err}</div>}

      {d.planner && !form && (
        <button className="btn-primary" style={{ marginBottom: 14 }} onClick={() => setForm({ ...BLANK })}>+ Add a job</button>
      )}
      {form && (
        <div className="td-form">
          <div className="fl"><label>Job</label>
            <input className="inp" value={form.title} autoFocus placeholder="e.g. Call 10 schools" onChange={e => setForm(f => ({ ...f, title: e.target.value }))} /></div>
          <div className="fl"><label>Details (optional)</label>
            <textarea className="inp" rows={2} value={form.details} placeholder="What to do, links, who to ask" onChange={e => setForm(f => ({ ...f, details: e.target.value }))} /></div>
          <div className="fl"><label>Area</label>
            <div className="td-chips">{d.areas.map(a => <button key={a} className={form.area === a ? 'on' : ''} onClick={() => setForm(f => ({ ...f, area: a }))}>{a}</button>)}</div></div>
          <div className="fl"><label>For</label>
            <div className="td-chips">{['Anyone', ...d.people].map(p => <button key={p} className={form.for === p ? 'on' : ''} onClick={() => setForm(f => ({ ...f, for: p }))}>{p}</button>)}</div></div>
          <div className={`tog${form.weekly ? ' on' : ''}`} style={{ marginBottom: 12 }} onClick={() => setForm(f => ({ ...f, weekly: !f.weekly }))}>
            <span>{form.weekly ? '☑' : '☐'} Every week</span>
          </div>
          <div className="td-acts">
            <button className="td-btn td-ok" disabled={busy === 'form'} onClick={save}>{busy === 'form' ? 'Saving…' : form.id ? 'Save' : 'Add job'}</button>
            <button className="td-btn td-soft" onClick={() => setForm(null)}>Cancel</button>
          </div>
          {form.id && (
            <button className="td-edit" style={{ color: '#b42318', marginTop: 10, padding: 0 }}
              onClick={async () => { if (confirmRemove(form.title) && await act({ action: 'delete', id: form.id }, 'form')) setForm(null); }}>
              Remove this job
            </button>
          )}
        </div>
      )}

      <div className="td-tabs">
        {TABS.map(([k, l]) => <button key={k} className={`td-tab${tab === k ? ' on' : ''}`} onClick={() => setTab(k)}>{l}<em>{lists[k].length}</em></button>)}
      </div>

      {shown.length === 0 && !(tab === 'all' && later.length) && (
        <div className="td-empty">{tab === 'open' ? 'Nothing left to pick up this week. Thank you!' : tab === 'mine' ? 'Nothing on your list. Pick one from Up for grabs.' : 'No jobs yet.'}</div>
      )}

      {groups.map(([label, list]) => list.length > 0 && (
        <div key={label || 'x'}>
          {label && <div className="td-sec">{label}</div>}
          {list.map(j => <Job key={j.id} j={j} me={d.me} planner={d.planner} busy={busy === j.id} act={act} edit={() => { setForm({ ...BLANK, ...j }); window.scrollTo(0, 0); }} />)}
        </div>
      ))}
    </div>
  );
}

// window.confirm is fine here: it's the app's own page, not a stats screen
function confirmRemove(title) { return typeof window === 'undefined' || window.confirm(`Remove "${title}"?`); }

function Job({ j, me, planner, busy, act, edit }) {
  const col = AREA_COL[j.area] || AREA_COL.Other;
  const mine = j.by === me;
  const isDone = j.status === 'Done';
  return (
    <div className={`td-card${isDone ? ' done' : ''}`}>
      <div className="td-top">
        <span className="t">{j.title}</span>
        {planner && <button className="td-edit" onClick={edit}>Edit</button>}
      </div>
      {j.details && <div className="td-d">{j.details}</div>}
      <div className="td-meta">
        <span className="td-pill" style={{ background: col + '1a', color: col }}>{j.area || 'Other'}</span>
        {j.for !== 'Anyone' && <span className="td-pill" style={{ background: '#f2f2f7', color: '#1c1c1e' }}>For {j.for === me ? 'you' : j.for}</span>}
        {j.weekly && <span className="td-pill" style={{ background: '#f2f2f7', color: '#6e6e73' }}>Weekly</span>}
        {j.old && !isDone && <span className="td-pill" style={{ background: '#fde7cc', color: '#8a4b00' }}>From {nice(j.week)}</span>}
      </div>

      {!j.status && !j.next && (
        <div className="td-acts">
          <button className="td-btn td-go" disabled={busy} onClick={() => act({ action: 'take', id: j.id })}>{busy ? '…' : "I'll do it"}</button>
          <button className="td-btn td-soft" disabled={busy} onClick={() => act({ action: 'done', id: j.id })}>Already done</button>
        </div>
      )}
      {j.status === 'Taken' && (mine ? (
        <div className="td-acts">
          <button className="td-btn td-ok" disabled={busy} onClick={() => act({ action: 'done', id: j.id })}>{busy ? '…' : '✓ Done'}</button>
          <button className="td-btn td-soft" disabled={busy} onClick={() => act({ action: 'release', id: j.id })}>Let it go</button>
        </div>
      ) : (
        <div className="td-meta" style={{ marginTop: 10 }}>
          <span className="td-who">{j.by} is on it</span>
          {planner && <button className="td-edit" onClick={() => act({ action: 'release', id: j.id })}>Free it up</button>}
        </div>
      ))}
      {isDone && (
        <div className="td-meta" style={{ marginTop: 10 }}>
          <span className="td-who" style={{ color: '#17703a' }}>✓ {mine ? 'You' : j.by} · {nice(j.done)}</span>
          {(mine || planner) && <button className="td-edit" onClick={() => act({ action: 'undo', id: j.id })}>Undo</button>}
        </div>
      )}
    </div>
  );
}

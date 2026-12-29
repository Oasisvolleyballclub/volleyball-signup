'use client';
// Weekly to-do list. Anyone with a login picks a job ("I'll do it"), then ticks it off.
// Keri and the growth coordinator add, edit and remove jobs.
import { useEffect, useState } from 'react';

const AREA_COL = {
  // club colour code (src/lib/colors.js)
  Schools: '#12cdbd', 'Social games': '#2f9e5f', "Women's team": '#d6408f', Kids: '#0d1b5e',
  Marketing: '#3d5afe', Admin: '#c9a227', Other: '#8e8e93',
};
const nice = s => { if (!s) return ''; const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }); };
const BLANK = { id: '', title: '', details: '', area: 'Other', for: 'Anyone', weekly: true };

const CSS = `
.td-top2{display:flex;align-items:flex-end;justify-content:space-between;margin:0 4px 4px}
.td-top2 h2{margin:0;font-size:17px;font-weight:700}
.td-top2 span{font-size:14px;color:#8e8e93}
.td-sub{font-size:14px;color:#8e8e93;margin:0 4px 12px;line-height:1.4}
.td-bar{height:4px;border-radius:99px;background:#e5e5ea;overflow:hidden;margin:0 4px 16px}
.td-bar i{display:block;height:100%;background:#12cdbd}
.td-seg{display:flex;background:#e9e9ee;border-radius:10px;padding:2px;margin-bottom:14px}
.td-seg button{flex:1;border:none;background:none;border-radius:8px;padding:8px 0;font:inherit;font-size:14px;font-weight:600;color:#6e6e73;cursor:pointer;min-height:36px}
.td-seg button.on{background:#fff;color:#1c1c1e;box-shadow:0 1px 3px rgba(0,0,0,.08)}
.td-list{background:#fff;border-radius:14px;overflow:hidden;margin-bottom:16px}
.td-row{display:flex;align-items:center;gap:12px;padding:13px 14px;border-top:1px solid #f0f0f3;cursor:pointer}
.td-row:first-child{border-top:none}
.td-dot{width:8px;height:8px;border-radius:50%;flex:none}
.td-main{flex:1;min-width:0}
.td-t{font-weight:600;font-size:15px;line-height:1.3}
.td-m{font-size:13px;color:#8e8e93;margin-top:2px}
.td-row.done .td-t{text-decoration:line-through;color:#aeaeb2}
.td-take{flex:none;border:1.5px solid #12cdbd;background:#fff;color:#0b8f84;border-radius:99px;padding:6px 14px;font:inherit;font-weight:700;font-size:14px;cursor:pointer;min-height:34px}
.td-done{flex:none;border:none;background:#0d1b5e;color:#fff;border-radius:99px;padding:7px 14px;font:inherit;font-weight:700;font-size:14px;cursor:pointer;min-height:34px}
.td-who{flex:none;font-size:13px;color:#8e8e93}
.td-chk{flex:none;width:22px;height:22px;border-radius:50%;background:#12cdbd;color:#fff;display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:800}
.td-more{padding:0 14px 14px 34px;font-size:14px;color:#3a3a3c;line-height:1.45}
.td-more .d{white-space:pre-wrap;margin-bottom:10px}
.td-links{display:flex;gap:16px;flex-wrap:wrap}
.td-link{border:none;background:none;padding:4px 0;font:inherit;font-size:14px;font-weight:600;color:#0b8f84;cursor:pointer}
.td-link.red{color:#b42318}
.td-link.grey{color:#8e8e93}
.td-sec{font-size:13px;font-weight:600;color:#8e8e93;margin:4px 6px 6px}
.td-add{border:none;background:none;color:#0b8f84;font:inherit;font-weight:700;font-size:15px;cursor:pointer;padding:4px 0}
.td-form{background:#fff;border-radius:14px;padding:16px;margin-bottom:14px}
.td-chips{display:flex;flex-wrap:wrap;gap:6px}
.td-chips button{border:none;border-radius:99px;padding:7px 12px;font:inherit;font-weight:600;font-size:14px;background:#f2f2f7;min-height:36px;cursor:pointer}
.td-chips button.on{background:#0d1b5e;color:#fff}
.td-acts{display:flex;gap:8px;margin-top:12px}
.td-btn{flex:1;border:none;border-radius:12px;min-height:44px;font:inherit;font-weight:700;font-size:15px;cursor:pointer}
.td-ok{background:#0d1b5e;color:#fff}
.td-soft{background:#f2f2f7;color:#1c1c1e;flex:none;padding:0 14px}
.td-empty{text-align:center;color:#8e8e93;padding:28px 10px;font-size:15px}
`;

export default function TodoAdmin() {
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  const [tab, setTab] = useState('open');
  const [busy, setBusy] = useState('');
  const [form, setForm] = useState(null);
  const [open, setOpen] = useState('');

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
  const TABS = [['open', 'Open'], ['mine', 'Mine'], ['all', 'All']];
  const shown = [...lists[tab]].sort((a, b) => (a.status === 'Done') - (b.status === 'Done') || (b.old - a.old));
  const groups = tab === 'all'
    ? [['To do', shown.filter(j => j.status !== 'Done')], ['Done', shown.filter(j => j.status === 'Done')], ['Planned for next week', later]]
    : [['', shown]];

  const save = async () => { if (await act({ action: 'save', ...form }, 'form')) setForm(null); };

  const end = (() => { const [y, m, dd] = d.week.split('-').map(Number); const x = new Date(y, m - 1, dd + 6); return x.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }); })();
  const open1 = id => setOpen(o => (o === id ? '' : id));

  return (
    <div>
      <style>{CSS}</style>
      <div className="td-top2">
        <h2>{nice(d.week)} – {end}</h2>
        {d.planner && !form ? <button className="td-add" onClick={() => setForm({ ...BLANK })}>+ Add</button> : <span>{done} of {jobs.length} done</span>}
      </div>
      <div className="td-sub">Pick anything that suits you. You only take it for this week.</div>
      <div className="td-bar"><i style={{ width: `${jobs.length ? (done / jobs.length) * 100 : 0}%` }} /></div>

      {err && <div className="card" style={{ background: '#fff1f1', color: '#b42318', padding: 12, marginBottom: 12 }}>{err}</div>}

      {form && (
        <div className="td-form">
          <div className="fl"><label>Job</label>
            <input className="inp" value={form.title} autoFocus placeholder="e.g. Call 5 schools" onChange={e => setForm(f => ({ ...f, title: e.target.value }))} /></div>
          <div className="fl"><label>Details (optional)</label>
            <textarea className="inp" rows={2} value={form.details} placeholder="What to do, links, who to ask" onChange={e => setForm(f => ({ ...f, details: e.target.value }))} /></div>
          <div className="fl"><label>Area</label>
            <div className="td-chips">{d.areas.map(a => <button key={a} className={form.area === a ? 'on' : ''} onClick={() => setForm(f => ({ ...f, area: a }))}>{a}</button>)}</div></div>
          <div className="fl"><label>For</label>
            <div className="td-chips">{['Anyone', ...d.people].map(p => <button key={p} className={form.for === p ? 'on' : ''} onClick={() => setForm(f => ({ ...f, for: p }))}>{p}</button>)}</div></div>
          <div className={`tog${form.weekly ? ' on' : ''}`} style={{ marginBottom: 4 }} onClick={() => setForm(f => ({ ...f, weekly: !f.weekly }))}>
            <span>{form.weekly ? '☑' : '☐'} Comes back every week</span>
          </div>
          <div className="td-acts">
            <button className="td-btn td-ok" disabled={busy === 'form'} onClick={save}>{busy === 'form' ? 'Saving…' : form.id ? 'Save' : 'Add job'}</button>
            <button className="td-btn td-soft" onClick={() => setForm(null)}>Cancel</button>
          </div>
          {form.id && (
            <button className="td-link red" style={{ marginTop: 10 }}
              onClick={async () => { if (confirmRemove(form.title) && await act({ action: 'delete', id: form.id }, 'form')) setForm(null); }}>
              Remove this job
            </button>
          )}
        </div>
      )}

      <div className="td-seg">
        {TABS.map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l} {lists[k].length > 0 && <span style={{ opacity: .5 }}>{lists[k].length}</span>}</button>)}
      </div>

      {shown.length === 0 && !(tab === 'all' && later.length) && (
        <div className="td-empty">{tab === 'open' ? 'Everything is taken this week. Thank you!' : tab === 'mine' ? 'Nothing taken yet. Pick one from Open.' : 'No jobs yet.'}</div>
      )}

      {groups.map(([label, list]) => list.length > 0 && (
        <div key={label || 'x'}>
          {label && <div className="td-sec">{label}</div>}
          <div className="td-list">
            {list.map(j => <Job key={j.id} j={j} me={d.me} planner={d.planner} busy={busy === j.id} act={act} open={open === j.id} toggle={() => open1(j.id)}
              edit={() => { setForm({ ...BLANK, ...j }); window.scrollTo(0, 0); }} />)}
          </div>
        </div>
      ))}
    </div>
  );
}

// window.confirm is fine here: it's the app's own page, not a stats screen
function confirmRemove(title) { return typeof window === 'undefined' || window.confirm(`Remove "${title}"?`); }

function Job({ j, me, planner, busy, act, edit, open, toggle }) {
  const col = AREA_COL[j.area] || AREA_COL.Other;
  const mine = j.by === me;
  const isDone = j.status === 'Done';
  const stop = f => e => { e.stopPropagation(); f(); };
  const meta = [
    j.area || 'Other',
    j.for !== 'Anyone' ? `For ${j.for === me ? 'you' : j.for}` : '',
    isDone ? `Done by ${mine ? 'you' : j.by}` : j.status === 'Taken' ? (mine ? 'Yours this week' : `${j.by} has it this week`) : '',
    j.old && !isDone ? `From ${nice(j.week)}` : '',
    j.weekly && !j.status ? 'New each week' : '',
  ].filter(Boolean).join(' · ');

  let right = null;
  if (j.next) right = null;
  else if (isDone) right = <span className="td-chk">✓</span>;
  else if (!j.status) right = <button className="td-take" disabled={busy} onClick={stop(() => act({ action: 'take', id: j.id }))}>{busy ? '…' : 'Take'}</button>;
  else if (mine) right = <button className="td-done" disabled={busy} onClick={stop(() => act({ action: 'done', id: j.id }))}>{busy ? '…' : 'Done'}</button>;

  return (
    <>
      <div className={`td-row${isDone ? ' done' : ''}`} onClick={toggle}>
        <span className="td-dot" style={{ background: col }} />
        <div className="td-main">
          <div className="td-t">{j.title}</div>
          <div className="td-m">{meta}</div>
        </div>
        {right}
      </div>
      {open && (
        <div className="td-more">
          {j.details && <div className="d">{j.details}</div>}
          <div className="td-links">
            {!j.status && !j.next && <button className="td-link grey" onClick={() => act({ action: 'done', id: j.id })}>Mark as already done</button>}
            {j.status === 'Taken' && (mine || planner) && <button className="td-link grey" onClick={() => act({ action: 'release', id: j.id })}>{mine ? "Let it go" : 'Free it up'}</button>}
            {isDone && (mine || planner) && <button className="td-link grey" onClick={() => act({ action: 'undo', id: j.id })}>Undo</button>}
            {planner && j.weekly && !isDone && !j.next && <button className="td-link grey" onClick={() => act({ action: 'skip', id: j.id })}>Skip this week</button>}
            {planner && <button className="td-link" onClick={edit}>Edit</button>}
          </div>
        </div>
      )}
    </>
  );
}

'use client';
// Agents: one column per area, like the marketing board. Tap an agent to see what it does,
// its last runs and its tasks, or to give it a new task.
import { useEffect, useRef, useState } from 'react';
import { AREA_COLORS, AREAS } from '@/lib/agents';
import Icon from '../Icons';
import { Head, State, useLoad, api } from './ui';

const short = t => (t || '').slice(5).replace('-', '/');   // "2026-12-29 10:50" -> "12/29 10:50"

export function Agent({ a, d, onClose, reload }) {
  const ref = useRef(null);
  const [text, setText] = useState(''), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  useEffect(() => { ref.current?.showModal(); }, []);
  const [bd, bg, fg] = AREA_COLORS[a.area] || AREA_COLORS.Admin;
  const tasks = d.tasks.filter(t => t.agent === a.id).slice(0, 15), runs = d.runs.filter(r => r.agent === a.id).slice(0, 10);
  const send = async body => { setBusy(true); setErr(''); try { await api('/api/agents', body); await reload(); setText(''); } catch (e) { setErr(e.message); } setBusy(false); };
  return (
    <dialog ref={ref} className="mg-dlg mg-wide" onClose={onClose} aria-label={a.name}>
      <div style={{ display: 'grid', gap: 12 }}>
        <div className="mg-head" style={{ alignItems: 'flex-start' }}>
          <div><span className="ag-tag" style={{ background: bg, borderColor: bd, color: fg }}>{a.area}</span><h2 style={{ marginTop: 8 }}>{a.name}</h2><p className="mg-dim" style={{ margin: 0 }}>{a.when} · {a.gives}</p></div>
          <button className="mg-btn" onClick={() => ref.current?.close()}>Close</button>
        </div>
        <p style={{ margin: 0 }}>{a.does}</p>
        <label style={{ display: 'grid', gap: 6, fontWeight: 600 }}>Give it a task
          <textarea rows={4} value={text} onChange={e => setText(e.target.value)} placeholder={a.id === 'families'
            ? 'Paste the families, e.g. "Sara, mum of Adam (12), 050 123 4567, Khalifa City, Saturdays would work"'
            : 'What should it do next time it runs?'} />
        </label>
        <div className="mg-acts"><span className="mg-dim">Picked up next run ({a.when.toLowerCase()}).</span>
          <button className="mg-btn go" disabled={busy || !text.trim()} onClick={() => send({ action: 'add_task', agent: a.id, task: text })}>{busy ? 'Saving…' : 'Send task'}</button></div>
        {err && <p className="neg" role="alert">{err}</p>}
        <div className="mg-two">
          <section><h2>Tasks</h2>
            {tasks.map(t => <div key={t.id} className={'mg-job ' + (t.status === 'Done' ? 'agreed' : t.status === 'Open' ? 'assigned' : '')} style={{ background: '#f6f7fb' }}>
              <small>{short(t.created)} · {t.from} <span className="mg-pill">{t.status}</span></small>
              <p style={{ whiteSpace: 'pre-wrap' }}>{t.task}</p>
              {t.reply && <p style={{ background: '#fff', borderRadius: 8, padding: '6px 8px' }}>{t.reply}</p>}
              {t.status === 'Open' && <button className="mg-link" style={{ color: '#c62828' }} disabled={busy} onClick={() => send({ action: 'cancel_task', id: t.id })}>Cancel task</button>}
            </div>)}
            {!tasks.length && <p className="mg-dim">No tasks yet.</p>}
          </section>
          <section><h2>Recent runs</h2>
            {runs.map((r, i) => <div key={i} className="mg-job" style={{ background: '#f6f7fb' }}><small>{short(r.time)}</small><p>{r.summary}</p></div>)}
            {!runs.length && <p className="mg-dim">Nothing yet. The agent adds a line here every time it runs.</p>}
          </section>
        </div>
      </div>
    </dialog>
  );
}

export default function Agents() {
  const [d, err, , reload] = useLoad('/api/agents');
  const [open, setOpen] = useState(null);
  if (!d) return <State err={err} />;
  const last = id => d.runs.find(r => r.agent === id);
  const openTasks = id => d.tasks.filter(t => t.agent === id && t.status === 'Open').length;
  return <>
    <Head title="Agents" sub={`${d.agents.length} agents. Tap one to see what it did or give it a task.`} />
    <div className="mg-board">{AREAS.map(area => {
      const list = d.agents.filter(a => a.area === area), [bd, bg, fg] = AREA_COLORS[area];
      if (!list.length) return null;
      return <section key={area} className="mg-col">
        <h2><span className="ag-tag" style={{ background: bg, borderColor: bd, color: fg, fontSize: 'inherit' }}>{area}</span> <span>{list.length}</span></h2>
        {list.map(a => { const r = last(a.id), n = openTasks(a.id);
          return <button key={a.id} className="mg-job" style={{ borderLeft: `3px solid ${bd}` }} onClick={() => setOpen(a)}>
            <b>{a.name}{n > 0 && <span className="mg-pill" style={{ marginLeft: 6, background: '#fdf0c4', color: '#6b4e00' }}>{n} task{n > 1 ? 's' : ''}</span>}</b>
            <small>{a.when}</small>
            <p>{r ? <><span className="mg-dim">{short(r.time)} · </span>{r.summary}</> : <span className="mg-dim">No runs recorded yet</span>}</p>
          </button>; })}
      </section>;
    })}</div>
    {open && <Agent a={open} d={d} reload={reload} onClose={() => setOpen(null)} />}
  </>;
}

// Agents as round buttons, the same style as the links on Marketing and Club tools
function Bubbles({ list, d, onOpen }) {
  return <div className="mg-bubs">{list.map(a => {
    const [bd] = AREA_COLORS[a.area] || AREA_COLORS.Admin, r = d.runs.find(x => x.agent === a.id), n = d.tasks.filter(t => t.agent === a.id && t.status === 'Open').length;
    return <div key={a.id}><button onClick={() => onOpen(a)} title={r ? r.summary : ''}>
      <span className="mg-bub" style={{ borderColor: bd, borderWidth: 2, color: bd, position: 'relative' }}><Icon n={a.icon || 'chat'} size={30} />{n > 0 && <i className="mg-badge" aria-label={`${n} open tasks`}>{n}</i>}</span>
      <b>{a.name}</b><small>{a.when}</small><small>{r ? `Last run ${short(r.time)}` : 'No runs yet'}</small></button></div>;
  })}</div>;
}

// The agents that work in one section, in the same round style as the links on Marketing and Club tools.
// Tap one for the same details as on the Agents page.
export function AgentStrip({ ids, all = true }) {
  const [d, , , reload] = useLoad('/api/agents');
  const [open, setOpen] = useState(null);
  if (!d) return null;
  const list = ids.map(id => d.agents.find(a => a.id === id)).filter(Boolean);
  return <div className="mg-card"><h2>Agents for this page {all && <a className="mg-link" href="#agents">All agents</a>}</h2><Bubbles list={list} d={d} onOpen={setOpen} />
    {open && <Agent a={open} d={d} reload={reload} onClose={() => setOpen(null)} />}</div>;
}

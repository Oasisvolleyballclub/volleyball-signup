'use client';
// Agents: every agent on one page. Tap one to see what it does, its last runs and its tasks, or give it a new task.
// Admin and growth coordinator.
import { useEffect, useState } from 'react';
import { AREA_COLORS } from '@/lib/agents';

const NAVY = '#0d1b5e', AQUA = '#12cdbd';
const CSS = `
*{box-sizing:border-box}
body{margin:0;background:#f2f3f7;color:#1c1c1e;font-family:-apple-system,BlinkMacSystemFont,'SF Pro Text','Segoe UI',Roboto,sans-serif}
.ag{max-width:1200px;margin:0 auto;padding:24px 20px 56px}
.ag-top{display:flex;flex-wrap:wrap;gap:12px;align-items:center;justify-content:space-between;margin-bottom:18px}
.ag-top h1{margin:0;font-size:26px}.ag-top p{margin:2px 0 0;color:#6e6e73;font-size:14px}
.btn{display:inline-flex;align-items:center;min-height:44px;border:0;border-radius:10px;padding:0 16px;font:inherit;font-weight:600;font-size:14px;cursor:pointer;text-decoration:none;background:#fff;color:${NAVY}}
.btn.dark{background:${NAVY};color:#fff}.btn:disabled{opacity:.5}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:12px}
.card{background:#fff;border-radius:16px;padding:16px;border:2px solid transparent;text-align:left;font:inherit;color:inherit;cursor:pointer;display:flex;flex-direction:column;gap:6px;min-height:150px}
.card:hover{border-color:#d6dcf6}.card.on{border-color:${NAVY}}
.card:focus-visible,.btn:focus-visible,textarea:focus-visible{outline:3px solid ${AQUA};outline-offset:2px}
.tag{align-self:flex-start;font-size:11px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;padding:3px 8px;border-radius:99px;color:#fff}
.name{font-size:17px;font-weight:700}.when{font-size:13px;color:#6e6e73}
.last{margin-top:auto;font-size:13px;color:#3a3a3c;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.pill{display:inline-block;background:#fff4e0;color:#8a5a00;border-radius:99px;padding:2px 8px;font-size:12px;font-weight:700;margin-left:6px}
.panel{background:#fff;border-radius:18px;padding:20px;margin-top:16px}
.panel h2{margin:0 0 4px;font-size:21px}.dim{color:#6e6e73;font-size:14px}
.cols{display:grid;grid-template-columns:1fr 1fr;gap:20px;margin-top:16px}
.cols h3{margin:0 0 8px;font-size:15px}
textarea{width:100%;min-height:110px;border:1px solid #c7c7cc;border-radius:12px;padding:10px 12px;font:inherit;font-size:16px;resize:vertical}
.item{border-top:1px solid #ececf0;padding:10px 0;font-size:14px}.item:first-of-type{border-top:0}
.item small{color:#8e8e93;display:block;margin-bottom:2px}
.st{font-size:11px;font-weight:700;padding:2px 7px;border-radius:99px;margin-left:6px}
.st.Open{background:#fff4e0;color:#8a5a00}.st.Done{background:#e3f5ea;color:#1f7a45}.st.Cancelled{background:#f1f2f6;color:#6e6e73}
.reply{margin-top:6px;background:#f6f7fb;border-radius:10px;padding:8px 10px;white-space:pre-wrap}
.link{border:0;background:none;padding:0;color:#c62828;font:inherit;font-size:13px;font-weight:600;cursor:pointer;margin-top:4px}
.err{background:#fdecec;color:#a61b1b;border-radius:10px;padding:10px 12px;margin:10px 0}
@media(max-width:760px){.cols{grid-template-columns:1fr}}
`;

export default function AgentsPage() {
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  const [sel, setSel] = useState('');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const load = () => fetch('/api/agents', { cache: 'no-store' }).then(r => r.json()).then(j => { if (j.error) setErr(j.error); else { setD(j); setErr(''); } }).catch(() => setErr('Could not load'));
  useEffect(() => { load(); }, []);

  if (err && !d) return <main className="ag"><style>{CSS}</style><div className="panel"><h2>Please log in first</h2><p className="dim">Log in on the app (admin or growth coordinator), then come back.</p><a className="btn dark" href="/?admin=1">Open the app</a></div></main>;
  if (!d) return <main className="ag"><style>{CSS}</style><p className="dim">Loading…</p></main>;

  const lastRun = id => d.runs.find(r => r.agent === id);
  const open = id => d.tasks.filter(t => t.agent === id && t.status === 'Open').length;
  const a = d.agents.find(x => x.id === sel);
  const send = async (body) => {
    setBusy(true); setErr('');
    try {
      const r = await fetch('/api/agents', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const j = await r.json(); if (!r.ok || j.error) throw new Error(j.error || 'Could not save');
      await load(); return true;
    } catch (e) { setErr(e.message); return false; } finally { setBusy(false); }
  };

  return (
    <main className="ag">
      <style>{CSS}</style>
      <div className="ag-top">
        <div><h1>Agents</h1><p>What each agent does, what it did last, and tasks you have given it.</p></div>
        <div style={{ display: 'flex', gap: 8 }}><a className="btn" href="/dashboard">Dashboard</a><a className="btn dark" href="/?admin=1">Open the app</a></div>
      </div>
      <div className="grid">
        {d.agents.map(x => {
          const r = lastRun(x.id), n = open(x.id);
          return (
            <button key={x.id} className={`card${sel === x.id ? ' on' : ''}`} onClick={() => { setSel(sel === x.id ? '' : x.id); setText(''); }} aria-expanded={sel === x.id}>
              <span className="tag" style={{ background: AREA_COLORS[x.area] || NAVY }}>{x.area}</span>
              <span className="name">{x.name}{n > 0 && <span className="pill">{n} task{n > 1 ? 's' : ''}</span>}</span>
              <span className="when">{x.when}</span>
              <span className="last">{r ? `${r.time.slice(5)} · ${r.summary}` : 'No runs recorded yet'}</span>
            </button>
          );
        })}
      </div>

      {a && (
        <section className="panel" aria-live="polite">
          <h2>{a.name}</h2>
          <div className="dim">{a.when} · gives: {a.gives}</div>
          <p style={{ margin: '10px 0 0' }}>{a.does}</p>
          {err && <div className="err">{err}</div>}
          <div className="cols">
            <div>
              <h3>Give {a.name.toLowerCase()} a task</h3>
              <textarea value={text} onChange={e => setText(e.target.value)} placeholder={a.id === 'families'
                ? 'Paste the families here, e.g. "Sara, mum of Adam (12), 050 123 4567, lives in Khalifa City, Saturdays would work"'
                : 'What should it do next time it runs?'} />
              <button className="btn dark" style={{ marginTop: 8 }} disabled={busy || !text.trim()}
                onClick={async () => { if (await send({ action: 'add_task', agent: a.id, task: text })) setText(''); }}>{busy ? 'Saving…' : 'Send task'}</button>
              <p className="dim" style={{ marginTop: 8 }}>It picks this up the next time it runs ({a.when.toLowerCase()}).</p>
              <h3 style={{ marginTop: 18 }}>Tasks</h3>
              {d.tasks.filter(t => t.agent === a.id).slice(0, 20).map(t => (
                <div key={t.id} className="item">
                  <small>{t.created} · {t.from}<span className={`st ${t.status}`}>{t.status}</span></small>
                  <div style={{ whiteSpace: 'pre-wrap' }}>{t.task}</div>
                  {t.reply && <div className="reply">{t.reply}</div>}
                  {t.status === 'Open' && <button className="link" disabled={busy} onClick={() => send({ action: 'cancel_task', id: t.id })}>Cancel task</button>}
                </div>
              ))}
              {!d.tasks.some(t => t.agent === a.id) && <p className="dim">No tasks yet.</p>}
            </div>
            <div>
              <h3>Recent runs</h3>
              {d.runs.filter(r => r.agent === a.id).slice(0, 15).map((r, i) => (
                <div key={i} className="item"><small>{r.time}</small>{r.summary}</div>
              ))}
              {!d.runs.some(r => r.agent === a.id) && <p className="dim">Nothing recorded yet. Each agent adds a line here when it runs.</p>}
            </div>
          </div>
        </section>
      )}
    </main>
  );
}

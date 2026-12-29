'use client';
// Small shared pieces for the program management pages.
import { useEffect, useRef, useState } from 'react';

export const aed = v => (v <= -0.5 ? '−' : '') + Math.round(Math.abs(Number(v) || 0)).toLocaleString('en-US');
export const fmt = (d, o = { weekday: 'short', day: 'numeric', month: 'short' }) => (d ? new Date(d + 'T00:00:00').toLocaleDateString('en-GB', o) : '');
export const tone = v => (v < 0 ? 'neg' : v > 0 ? 'pos' : '');

export async function api(url, body) {
  const r = await fetch(url, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : { cache: 'no-store' });
  const j = await r.json().catch(() => ({ error: 'Could not reach the server' }));
  if (!r.ok || j.error) throw new Error(j.error || 'Something went wrong');
  return j;
}

/** Loads a URL. Returns [data, error, setData, reload]. */
export function useLoad(url) {
  const [d, setD] = useState(null), [err, setErr] = useState('');
  const load = () => api(url).then(j => { setErr(''); setD(j); }).catch(e => setErr(e.message));
  useEffect(() => { load(); }, [url]);
  return [d, err, setD, load];
}

export function Head({ title, sub, children }) {
  return <div className="mg-head"><div><h1>{title}</h1>{sub && <p>{sub}</p>}</div><div className="mg-acts">{children}</div></div>;
}
export function Tabs({ list, value, onChange, label }) {
  return <div className="mg-tabs" role="group" aria-label={label}>{list.map(([k, l]) => <button key={k} type="button" aria-pressed={value === k} onClick={() => onChange(k)}>{l}</button>)}</div>;
}
export const State = ({ err }) => <div className={'mg-card ' + (err ? 'neg' : 'mg-dim')} role="status">{err || 'Loading…'}</div>;

/** Add / edit dialog. fields: [key, label, type, options, disabledNote] */
export function Edit({ title, fields, item, onSave, onDelete, onClose, children }) {
  const ref = useRef(null);
  const [v, setV] = useState(() => Object.fromEntries(fields.map(f => [f[0], item?.[f[0]] ?? (f[2] === 'select' ? (Array.isArray(f[3][0]) ? f[3][0][0] : f[3][0]) : '')])));
  const [err, setErr] = useState(''), [busy, setBusy] = useState(false), [sure, setSure] = useState(false);
  useEffect(() => { ref.current?.showModal(); }, []);
  const run = async f => { setBusy(true); setErr(''); try { await f(); onClose(); } catch (e) { setErr(e.message); setBusy(false); } };
  return (
    <dialog ref={ref} className="mg-dlg" onClose={onClose} aria-label={title}>
      <form onSubmit={e => { e.preventDefault(); run(() => onSave(v)); }}>
        <h2>{title}</h2>
        {children}
        {fields.map(([k, l, type, opts, locked]) => {
          const p = { id: 'f-' + k, value: v[k], disabled: !!locked, onChange: e => setV({ ...v, [k]: e.target.value }) };
          return <label key={k} htmlFor={p.id}>{l}
            {type === 'select' ? <select {...p}>{opts.map(o => (Array.isArray(o) ? <option key={o[0]} value={o[0]}>{o[1]}</option> : <option key={o}>{o}</option>))}</select>
              : type === 'area' ? <textarea rows={3} {...p} /> : <input type={type} min={type === 'number' ? 0 : undefined} step={type === 'number' ? 'any' : undefined} list={opts ? 'l-' + k : undefined} {...p} />}
            {type !== 'select' && opts && <datalist id={'l-' + k}>{opts.map(o => <option key={o} value={o} />)}</datalist>}
            {locked && <small>{locked}</small>}
          </label>;
        })}
        {err && <p className="neg" role="alert">{err}</p>}
        <div className="mg-acts">
          {onDelete && <button type="button" className="mg-btn" style={{ marginRight: 'auto' }} disabled={busy} onClick={() => (sure ? run(onDelete) : setSure(true))}>{sure ? 'Yes, delete it' : 'Delete'}</button>}
          <button type="button" className="mg-btn" onClick={onClose}>Cancel</button>
          <button className="mg-btn go" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
        </div>
      </form>
    </dialog>
  );
}

'use client';
// Game packs (admin): players pay ahead for 5 or 10 social games. Add a pack when the transfer arrives;
// the app then pays their sign-ups from it and counts down.
import { useEffect, useState } from 'react';

const OPTIONS = [{ games: 5, price: 175 }, { games: 10, price: 350 }];
const nice = d => (d ? new Date(d + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '');

export default function GamePacks({ players = [] }) {
  const [d, setD] = useState(null), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const [form, setForm] = useState(null), [show, setShow] = useState('active'), [msg, setMsg] = useState('');
  const load = () => fetch('/api/packs', { cache: 'no-store' }).then(r => r.json()).then(j => (j.error ? setErr(j.error) : setD(j))).catch(() => setErr('Could not load'));
  useEffect(() => { load(); }, []);
  const send = async body => {
    setBusy(true); setErr('');
    try { const r = await fetch('/api/packs', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); const j = await r.json();
      if (!r.ok || j.error) throw new Error(j.error || 'Could not save'); setD(j);
      if (body.action === 'giveback') setMsg(body.date ? `Game on ${nice(body.date)} given back to the pack.` : 'All games given back to the pack.');
      if (body.action === 'settle') setMsg(j.settled?.length ? `Paid ${j.settled.length} unpaid game${j.settled.length > 1 ? 's' : ''} from the pack (${j.settled.join(', ')}).` : 'No unpaid games found for this player.');
      if (body.action === 'add') setMsg(j.settled?.length ? `Pack added. It first paid ${j.settled.length} unpaid game${j.settled.length > 1 ? 's' : ''} (${j.settled.join(', ')}).` : 'Pack added.');
      return true; } catch (e) { setErr(e.message); return false; } finally { setBusy(false); }
  };
  if (!d) return <div className="pad"><div className="lsub">{err || 'Loading…'}</div></div>;
  const active = p => p.left > 0 && d.today <= p.validUntil;
  const list = d.packs.filter(p => (show === 'active' ? active(p) : !active(p)));
  const names = players.map(p => p.name);
  return (
    <div className="pad" style={{ paddingTop: 14 }}>
      <div style={{ padding: '0 4px 12px' }}>
        <div className="lsub">5 games 175 AED or 10 games 350 AED, valid 3 months. When the transfer arrives, add the pack here. It first pays any unpaid games, then the player's next sign-ups are paid from it automatically.</div>
      </div>
      {err && <div className="alert-err" style={{ marginBottom: 10 }}><span>{err}</span></div>}
      {msg && <div style={{ marginBottom: 10, padding: '10px 12px', borderRadius: 12, background: '#e8f6ee', color: '#1f7a45', fontSize: 15 }}>{msg}</div>}
      <button className="btn-primary btn-teal" style={{ marginBottom: 12 }} onClick={() => setForm(form ? null : { player: '', games: 5, date: d.today, method: 'Bank transfer' })}>{form ? 'Close' : 'Add a pack'}</button>
      {form && (
        <div className="card" style={{ padding: 14, marginBottom: 12 }}>
          <div className="fl" style={{ marginBottom: 8 }}><label className="lbl">Player (name as they sign up)</label>
            <input className="inp" list="pack-names" value={form.player} onChange={e => setForm({ ...form, player: e.target.value })} />
            <datalist id="pack-names">{names.map(n => <option key={n} value={n} />)}</datalist></div>
          <div className="n-sel" style={{ marginBottom: 8, display: 'flex', gap: 8 }}>
            {OPTIONS.map(o => <button key={o.games} className={`tbtn${form.games === o.games ? ' sel' : ''}`} style={{ flex: 1, margin: 0 }} onClick={() => setForm({ ...form, games: o.games })}>
              <div className="tbtn-l">{o.games} games</div><div className="tbtn-price">{o.price} AED</div></button>)}
          </div>
          <div className="fl" style={{ marginBottom: 8 }}><label className="lbl">Paid on</label><input className="inp" type="date" value={form.date} onChange={e => setForm({ ...form, date: e.target.value })} /></div>
          <div className="fl" style={{ marginBottom: 10 }}><label className="lbl">Paid by</label>
            <select className="inp" value={form.method} onChange={e => setForm({ ...form, method: e.target.value })}><option>Bank transfer</option><option>Aani</option><option>Cash (agreed)</option></select></div>
          <button className="btn-primary" disabled={busy || !form.player.trim()} onClick={async () => { if (await send({ action: 'add', ...form })) setForm(null); }}>{busy ? 'Saving…' : `Add ${form.games} games for ${form.player || '…'}`}</button>
        </div>
      )}
      <div className="n-sel" style={{ marginBottom: 10 }}>
        {[['active', 'Active'], ['old', 'Used up or expired']].map(([k, l]) => <button key={k} className={`n-btn${show === k ? ' on' : ''}`} onClick={() => setShow(k)}>{l}</button>)}
      </div>
      {!list.length && <div className="lsub" style={{ padding: '0 4px' }}>{show === 'active' ? 'No active packs yet.' : 'Nothing here.'}</div>}
      {list.map(p => (
        <div key={p.id} className="card" style={{ padding: 14, marginBottom: 8 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <div style={{ fontWeight: 700, fontSize: 17 }}>{p.player}</div>
            <div style={{ fontWeight: 800, fontSize: 20, color: p.left ? '#2f9e5f' : '#8e8e93' }}>{p.left} <span style={{ fontSize: 13, fontWeight: 600 }}>of {p.games} left</span></div>
          </div>
          <div className="lsub" style={{ marginTop: 4 }}>{p.price} AED · paid {nice(p.date)}{p.method ? ` by ${p.method}` : ''} · valid until {nice(p.validUntil)}</div>
          {p.dates.length > 0 && <div style={{ marginTop: 8 }}>
            <div className="lsub" style={{ marginBottom: 6 }}>Used on (tap × to give a game back to the pack):</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {p.dates.map((x, k) => <span key={k} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: '#f2f2f7', borderRadius: 999, padding: '4px 6px 4px 12px', fontSize: 14 }}>
                {nice(x).replace(/ \d{4}$/, '')}
                <button aria-label="Give back" disabled={busy} onClick={() => { if (window.confirm(`Give the ${nice(x)} game back to ${p.player}'s pack? The game itself stays marked as paid.`)) send({ action: 'giveback', id: p.id, date: x }); }}
                  style={{ border: 'none', background: '#d1d1d6', color: '#1c1c1e', borderRadius: 999, width: 22, height: 22, lineHeight: '20px', padding: 0, cursor: 'pointer', fontWeight: 700 }}>×</button>
              </span>)}
            </div>
            <button disabled={busy} onClick={() => { if (window.confirm(`Undo: give all ${p.dates.length} games back to ${p.player}'s pack? The games themselves stay marked as paid.`)) send({ action: 'giveback', id: p.id }); }}
              style={{ marginTop: 8, border: 'none', background: 'none', color: '#b42318', fontWeight: 600, padding: 0, cursor: 'pointer' }}>Undo: give all games back</button>
          </div>}
          {p.left > 0 && <button style={{ marginTop: 8, marginRight: 16, border: 'none', background: 'none', color: '#0b8f84', fontWeight: 600, padding: 0, cursor: 'pointer' }} disabled={busy}
            onClick={() => send({ action: 'settle', id: p.id })}>Pay unpaid games from this pack</button>}
          {p.dates.length === 0 && <button className="td-link red" style={{ marginTop: 8, border: 'none', background: 'none', color: '#b42318', fontWeight: 600, padding: 0, cursor: 'pointer' }} disabled={busy}
            onClick={() => { if (window.confirm(`Delete ${p.player}'s pack? Only do this if it was added by mistake.`)) send({ action: 'delete', id: p.id }); }}>Delete (added by mistake)</button>}
        </div>
      ))}
    </div>
  );
}

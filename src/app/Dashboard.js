'use client';
// Staff home dashboard: the numbers that matter (admin and growth coordinator), plus shared links for everyone.
import { useEffect, useMemo, useState } from 'react';
import Icon from './Icons';
import { summarise, SEASON_START } from '@/lib/money';
import { SEASON_END } from '@/lib/training';

const GOAL = 20000; // monthly profit target
const aed = n => Math.round(Number(n) || 0).toLocaleString('en-US');
const signed = n => (n < 0 ? '−' : '') + aed(Math.abs(n));
const monthName = ym => new Date(ym + '-01T00:00:00').toLocaleDateString('en-GB', { month: 'short' });
const FOLLOW = ['No answer', 'Left message', 'Call back', 'Emailed'];

const CSS = `
.db-hero{background:#0d1b5e;color:#fff;border-radius:22px;padding:20px 20px 18px;margin-bottom:12px}
.db-hero .k{font-size:14px;color:#c9d0f0}
.db-hero .v{font-size:40px;font-weight:800;line-height:1.1;margin-top:2px;letter-spacing:-.5px}
.db-bar{height:10px;border-radius:99px;background:rgba(255,255,255,.16);margin:12px 0 8px;overflow:hidden}
.db-bar i{display:block;height:100%;border-radius:99px;background:#12cdbd}
.db-row{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin-bottom:12px}
.db-tile{background:#fff;border-radius:18px;padding:14px 16px;text-align:left;border:none;font:inherit;color:inherit}
.db-tile .k{font-size:13px;color:#6e6e73}
.db-tile .v{font-size:24px;font-weight:800;margin-top:2px}
.db-card{background:#fff;border-radius:18px;padding:16px;margin-bottom:12px;display:block;width:100%;text-align:left;border:none;font:inherit;color:inherit}
.db-card h3{margin:0 0 10px;font-size:16px;display:flex;justify-content:space-between;align-items:center}
.db-m{display:grid;grid-template-columns:38px minmax(0,1fr) 78px;gap:8px;align-items:center;font-size:13px;margin:6px 0}
.db-m .t{height:12px;border-radius:99px;background:#f2f2f7;overflow:hidden}
.db-m .t i{display:block;height:100%;border-radius:99px}
.db-m b{text-align:right}
.db-sb{height:8px;border-radius:99px;background:#eef0f6;overflow:hidden;margin:6px 0 12px}
.db-sb i{display:block;height:100%;background:#3d5afe;border-radius:99px}
.db-st{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
.db-st div{background:#f6f7fb;border-radius:12px;padding:10px}
.db-st b{display:block;font-size:20px}
.db-st span{font-size:12px;color:#6e6e73}
.db-desk{display:none!important}
@media (min-width:900px){.db-desk{display:flex!important}}
`;

export default function Dashboard({ isAdmin, hasKids, go }) {
  const [m, setM] = useState(null);
  const [schools, setSchools] = useState(null);
  const [families, setFamilies] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    const get = u => fetch(u, { cache: 'no-store' }).then(r => r.json());
    get('/api/money').then(j => (j.error ? setErr(j.error) : setM(j))).catch(() => setErr('Could not load the numbers'));
    get('/api/schools').then(j => !j.error && setSchools(j)).catch(() => {});
    if (isAdmin && hasKids) get('/api/kids').then(j => !j.error && setFamilies((j.interest || []).filter(i => !i.status).length)).catch(() => {});
  }, [isAdmin, hasKids]);

  const s = useMemo(() => {
    if (!m) return null;
    const t = m.today;
    const base = { games: m.games, training: m.training, kids: m.kids, expenses: m.expenses, today: t };
    const month = summarise({ ...base, from: t.slice(0, 7) + '-01', to: t });
    const season = summarise({ ...base, from: SEASON_START, to: SEASON_END });
    return { month, season, months: season.months.slice(-6), owed: season.owedKids + season.owedTraining + season.unpaidSocial };
  }, [m]);

  const sc = useMemo(() => {
    if (!schools) return null;
    const list = schools.schools || [], today = schools.today;
    return {
      total: list.length,
      called: list.filter(x => x.status && x.status !== 'Not contacted').length,
      interested: list.filter(x => x.status === 'Interested').length,
      meetings: list.filter(x => x.status === 'Meeting booked').length,
      due: list.filter(x => FOLLOW.includes(x.status) && x.follow && x.follow <= today).length,
    };
  }, [schools]);

  const maxAbs = s ? Math.max(1, ...s.months.map(r => Math.abs(r.net))) : 1;
  return (
    <div style={{ marginBottom: 18 }}>
      <style>{CSS}</style>
      {err && <div className="lsub" style={{ padding: '0 4px 12px' }}>{err}</div>}
      {!s && !err && <div className="lsub" style={{ padding: '0 4px 12px' }}>Loading the numbers…</div>}
      {s && <>
        <div className="db-hero">
          <div className="k">Profit this month</div>
          <div className="v">{signed(s.month.net)} AED</div>
          <div className="db-bar"><i style={{ width: `${Math.max(0, Math.min(100, s.month.net / GOAL * 100))}%` }} /></div>
          <div className="k">Goal {aed(GOAL)} AED · in {aed(s.month.moneyIn)} · out {aed(s.month.moneyOut)}</div>
        </div>
        <div className="db-row">
          <button className="db-tile" onClick={() => go('money')}><div className="k">Season profit so far</div><div className="v" style={{ color: s.season.net < 0 ? '#e5383b' : '#1f9d55' }}>{signed(s.season.net)}</div></button>
          <button className="db-tile" onClick={() => go('money')}><div className="k">Owed to the club</div><div className="v" style={{ color: s.owed > 0 ? '#c2410c' : undefined }}>{aed(s.owed)}</div></button>
        </div>
        <button className="db-card" onClick={() => go('money')}>
          <h3>Profit by month <span className="lsub" style={{ margin: 0, fontWeight: 500 }}>AED</span></h3>
          {s.months.map(r => (
            <div key={r.month} className="db-m">
              <span>{monthName(r.month)}</span>
              <span className="t"><i style={{ width: `${Math.abs(r.net) / maxAbs * 100}%`, background: r.net < 0 ? '#e5383b' : '#1f9d55' }} /></span>
              <b style={{ color: r.net < 0 ? '#e5383b' : undefined }}>{signed(r.net)}</b>
            </div>
          ))}
        </button>
      </>}
      {isAdmin && families > 0 && (
        <button className="db-card" onClick={() => go('kids')} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span className="gi" style={{ background: '#0a9e91', color: '#fff', width: 36, height: 36, borderRadius: 10, display: 'grid', placeItems: 'center' }}><Icon n="youth" size={19} stroke={2} /></span>
          <span style={{ flex: 1 }}><b>{families} {families === 1 ? 'family is' : 'families are'} waiting for a reply</b><span className="lsub" style={{ display: 'block', margin: 0 }}>Interested in kids volleyball</span></span>
          <Icon n="chevron" size={18} />
        </button>
      )}
      <a className="db-card" href="/agents" style={{ display: 'flex', alignItems: 'center', gap: 12, textDecoration: 'none' }}>
        <span style={{ background: '#12cdbd', color: '#0d1b5e', width: 36, height: 36, borderRadius: 10, display: 'grid', placeItems: 'center', flex: 'none' }}><Icon n="chat" size={19} stroke={2} /></span>
        <span style={{ flex: 1 }}><b>Agents</b><span className="lsub" style={{ display: 'block', margin: 0 }}>See what each agent does, or give one a task</span></span>
        <Icon n="chevron" size={18} />
      </a>
      <a className="db-card db-desk" href="/dashboard" style={{ alignItems: 'center', gap: 12, textDecoration: 'none' }}>
        <span style={{ background: '#0d1b5e', color: '#fff', width: 36, height: 36, borderRadius: 10, display: 'grid', placeItems: 'center', flex: 'none' }}><Icon n="globe" size={19} stroke={2} /></span>
        <span style={{ flex: 1 }}><b>Big-screen dashboard</b><span className="lsub" style={{ display: 'block', margin: 0 }}>Everything on one page, for your computer</span></span>
        <Icon n="chevron" size={18} />
      </a>
      <a className="db-card" href="/api/export" download style={{ display: 'flex', alignItems: 'center', gap: 12, textDecoration: 'none' }}>
        <span style={{ background: '#1f9d55', color: '#fff', width: 36, height: 36, borderRadius: 10, display: 'grid', placeItems: 'center', flex: 'none' }}><Icon n="save" size={19} stroke={2} /></span>
        <span style={{ flex: 1 }}><b>Export all data</b><span className="lsub" style={{ display: 'block', margin: 0 }}>One Excel file: money summary plus every sheet, to date</span></span>
        <Icon n="chevron" size={18} />
      </a>
      {sc && (
        <button className="db-card" onClick={() => go('schools')}>
          <h3>School calls <span className="lsub" style={{ margin: 0, fontWeight: 600 }}>{sc.called} of {sc.total} called</span></h3>
          <div className="db-sb"><i style={{ width: `${sc.total ? sc.called / sc.total * 100 : 0}%` }} /></div>
          <div className="db-st">
            <div><b>{sc.due}</b><span>Follow-ups due</span></div>
            <div><b>{sc.interested}</b><span>Interested</span></div>
            <div><b>{sc.meetings}</b><span>Meetings</span></div>
          </div>
        </button>
      )}
    </div>
  );
}

// Shared links: file storage, media storage, website… (admin sets them)
const LINKS = [
  ['media', 'Photos & videos', 'Club media storage', 'image', '#d4537e'],
  ['files', 'Files & documents', 'Contracts, plans, forms', 'folder', '#f5a524'],
  ['signup', 'Sign-up page', 'Where players and parents sign up', 'link', '#0a9e91'],
  ['website', 'Website', 'oasisvolleyballclub.com', 'globe', '#0d1b5e'],
  ['instagram', 'Instagram', '@oasisvolleyballclub', 'chat', '#8e44ad'],
];
export function LinksCard({ isAdmin }) {
  const [links, setLinks] = useState(null);
  const [edit, setEdit] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => { fetch('/api/hub', { cache: 'no-store' }).then(r => r.json()).then(j => setLinks(j.links || {})).catch(() => setLinks({})); }, []);
  if (!links) return null;
  const shown = LINKS.filter(([k]) => links[k]);
  if (!shown.length && !isAdmin) return null;
  const save = async () => {
    setBusy(true); setErr('');
    try {
      const r = await fetch('/api/hub', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ links: edit }) });
      const j = await r.json(); if (!r.ok || j.error) throw new Error(j.error || 'Could not save');
      setLinks(j.links); setEdit(null);
    } catch (e) { setErr(e.message); }
    setBusy(false);
  };
  return (
    <>
      <div className="sec" style={{ marginTop: 28, display: 'flex', justifyContent: 'space-between' }}>
        <span>Storage and links</span>
        {isAdmin && !edit && <button onClick={() => setEdit({ ...links })} style={{ border: 'none', background: 'none', color: '#0a7d73', fontWeight: 600, font: 'inherit', cursor: 'pointer' }}>Edit</button>}
      </div>
      {edit ? (
        <div className="card" style={{ padding: 16 }}>
          {LINKS.map(([k, l]) => (
            <div key={k} className="fl" style={{ marginBottom: 10 }}>
              <label>{l}</label>
              <input className="inp" value={edit[k] || ''} placeholder="https://…" onChange={e => setEdit(v => ({ ...v, [k]: e.target.value }))} />
            </div>
          ))}
          {err && <div style={{ color: '#e5383b', fontSize: 14, marginBottom: 8 }}>{err}</div>}
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn-primary" style={{ flex: 2 }} disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save links'}</button>
            <button className="btn-outline" style={{ flex: 1 }} onClick={() => setEdit(null)}>Cancel</button>
          </div>
        </div>
      ) : (
        <div className="glist">
          {(isAdmin ? LINKS : shown).map(([k, l, sub, ic, color]) => links[k]
            ? <a key={k} className="grow" href={links[k]} target="_blank" rel="noreferrer" style={{ textDecoration: 'none', color: 'inherit' }}>
                <span className="gi" style={{ background: color }}><Icon n={ic} size={17} stroke={2} /></span>
                <span className="gt">{l}<span style={{ display: 'block', fontSize: 13, color: '#6e6e73', marginTop: 1 }}>{sub}</span></span>
                <span className="gc"><Icon n="chevron" size={18} /></span>
              </a>
            : <button key={k} className="grow" onClick={() => setEdit({ ...links })}>
                <span className="gi" style={{ background: '#c7c7cc' }}><Icon n={ic} size={17} stroke={2} /></span>
                <span className="gt">{l}<span style={{ display: 'block', fontSize: 13, color: '#6e6e73', marginTop: 1 }}>Not set yet · tap to add the link</span></span>
              </button>)}
        </div>
      )}
    </>
  );
}

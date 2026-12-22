'use client';
// Ladies team stats: live court screen (5-1, setter rotations S1–S6), drills, session reports and team analysis.
import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import Icon from './Icons';
import { SKILLS, SKILL, DRILLS, POSITIONS, replay, playerStats, rotationStats, lineupStats, playerReport, hitPct, playPositions, lineupRoles, drillLine } from '@/lib/stats';

const MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const DAYS = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const fmt = iso => { if (!iso) return ''; const [y, m, d] = iso.split('-').map(Number); return `${DAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]} ${d} ${MON[m - 1]}`; };
const first = s => String(s || '').trim().split(/\s+/)[0] || '';
const genId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const waLink = (phone, text) => { let d = String(phone || '').replace(/\D/g, ''); if (d.startsWith('00')) d = d.slice(2); else if (d.startsWith('0')) d = '971' + d.slice(1); return `https://wa.me/${d}?text=${encodeURIComponent(text)}`; };
const PENDING_KEY = 'ovc-stats-pending';
// Court spots on the picture: net at the top. [zone, column, row]
const SPOTS = [[4, 0, 0], [3, 1, 0], [2, 2, 0], [5, 0, 1], [6, 1, 1], [1, 2, 1]];
const pctTxt = v => (v === null || v === undefined ? '–' : `${v}%`);

const CSS = `
button.card{border:none;font:inherit;color:inherit;}
.st-full{position:fixed;inset:0;z-index:60;background:#f2f2f7;overflow-y:auto;-webkit-overflow-scrolling:touch;}
.st-in{max-width:520px;margin:0 auto;padding:max(6px,env(safe-area-inset-top)) 14px 24px;}
.st-court{position:relative;background:#e9eefb;border-radius:18px;padding:24px 8px 6px;margin-bottom:10px;}
.st-net{position:absolute;top:10px;left:10px;right:10px;height:6px;border-radius:3px;background:repeating-linear-gradient(90deg,#0d1b5e 0 6px,#e9eefb 6px 9px);}
.st-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:10px 8px;}
.st-grid .st-row2{margin-top:8px;}
.st-spot{display:flex;flex-direction:column;align-items:center;gap:3px;background:none;border:none;padding:2px 0;min-height:80px;}
.st-dot{width:56px;height:56px;border-radius:50%;background:#fff;border:3px solid #0d1b5e;display:flex;align-items:center;justify-content:center;font-size:21px;font-weight:800;color:#0d1b5e;position:relative;transition:transform .1s;}
.st-spot.lib .st-dot{border-color:#14b8a6;color:#0f766e;background:#f0fdfa;}
.st-spot.sel .st-dot{background:#0d1b5e;color:#fff;transform:scale(1.08);}
.st-spot.sel.lib .st-dot{background:#14b8a6;border-color:#14b8a6;color:#fff;}
.st-spot.empty .st-dot{border-style:dashed;border-color:#9aa4c7;color:#9aa4c7;font-size:15px;}
.st-nm{font-size:14px;font-weight:600;color:#1c1c1e;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.st-badge{position:absolute;top:-6px;right:-8px;background:#f5b700;color:#0d1b5e;font-size:10px;font-weight:800;border-radius:9px;padding:2px 6px;}
.st-badge.s{background:#0d1b5e;color:#fff;left:-8px;right:auto;}
.st-minus{width:30px;height:30px;border-radius:15px;border:none;background:rgba(118,118,128,.14);color:#3a3a3c;font-size:20px;font-weight:700;line-height:1;}
.st-ab{position:relative;}
.st-cnt{position:absolute;top:-6px;right:-4px;min-width:18px;height:18px;border-radius:9px;background:#0d1b5e;color:#fff;font-size:11px;font-weight:800;display:flex;align-items:center;justify-content:center;padding:0 4px;}
.st-role{font-size:11px;font-weight:700;color:#6e6e73;}
.st-rot{position:absolute;bottom:-4px;left:-6px;min-width:20px;height:20px;border-radius:10px;background:#fff;border:1.5px solid #9aa4c7;color:#6e6e73;font-size:11px;font-weight:800;display:flex;align-items:center;justify-content:center;padding:0 4px;}
.st-spot.sel .st-rot{border-color:#fff;}
.st-spot.dragging{opacity:.35;}
.st-ghost{position:fixed;z-index:80;transform:translate(-50%,-60%);pointer-events:none;}
.st-ghost .st-dot{background:#0d1b5e;color:#fff;box-shadow:0 8px 24px rgba(13,27,94,.35);}
.st-rotbar{display:flex;gap:6px;margin-bottom:10px;}
.st-mb.on{background:#0d1b5e;color:#fff;}
.st-acts{background:#fff;border-radius:16px;padding:10px;margin-bottom:10px;box-shadow:0 1px 3px rgba(0,0,0,.06);}
.st-acth{display:flex;align-items:center;justify-content:space-between;font-size:16px;padding:0 2px 6px;}
.st-act{display:flex;align-items:center;gap:5px;padding:4px 2px;border-radius:10px;}
.st-act.guess{background:#eef1fb;}
.st-actl{width:52px;flex-shrink:0;font-size:12px;font-weight:700;color:#6e6e73;text-transform:uppercase;letter-spacing:.03em;}
.st-ab{flex:1;min-height:48px;border-radius:10px;border:1px solid #e5e5ea;background:#fff;font-size:14px;font-weight:700;color:#1c1c1e;padding:0 4px;}
.st-ab.us{background:#1f9d55;border-color:#1f9d55;color:#fff;}
.st-job{display:inline-block;margin-left:6px;font-size:11px;font-weight:700;padding:2px 7px;border-radius:6px;background:#eef1fb;color:#0d1b5e;vertical-align:2px;}
.st-job.libero{background:#e6f7f5;color:#0f766e;}
.st-job.setter{background:#fff4d6;color:#8a5a00;}
.st-toast{display:flex;align-items:center;gap:10px;background:#1c1c1e;color:#fff;border-radius:12px;padding:4px 4px 4px 14px;font-size:14px;margin:0 0 8px;min-height:40px;}
.st-toast button{background:#f5b700;color:#1c1c1e;border:none;border-radius:9px;font-weight:800;font-size:14px;padding:7px 16px;}
.st-ab.pick{outline:3px solid #0d1b5e;outline-offset:2px;transform:scale(1.04);z-index:1;}
.st-hint{text-align:center;font-size:14px;color:#6e6e73;margin:2px 0 8px;min-height:20px;}
.st-hint.on{color:#0d1b5e;}
.st-court.wait{box-shadow:0 0 0 3px #f5b700 inset;}
.st-court.wait .st-dot{border-color:#b86e00;}
.st-ab.them{background:#e5383b;border-color:#e5383b;color:#fff;}
.st-score{display:flex;align-items:center;justify-content:center;gap:14px;margin:2px 0 10px;}
.st-sc{font-size:40px;font-weight:800;letter-spacing:-.03em;color:#1c1c1e;min-width:64px;text-align:center;line-height:1;}
.st-scl{font-size:12px;font-weight:700;color:#6e6e73;text-transform:uppercase;letter-spacing:.06em;text-align:center;}
.st-srv{display:inline-block;width:10px;height:10px;border-radius:50%;background:#f5b700;margin-left:6px;vertical-align:middle;}
.st-skills{display:flex;gap:6px;overflow-x:auto;padding-bottom:4px;margin-bottom:10px;scrollbar-width:none;}
.st-skills::-webkit-scrollbar{display:none;}
.st-sk{flex-shrink:0;min-height:40px;padding:0 15px;border-radius:20px;border:1.5px solid #d8d8de;background:#fff;font-size:15px;font-weight:600;color:#3a3a3c;}
.st-sk.on{background:#0d1b5e;border-color:#0d1b5e;color:#fff;}
.st-res{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:10px;}
.st-rb{min-height:56px;border-radius:14px;border:none;font-size:18px;font-weight:700;background:#fff;color:#1c1c1e;box-shadow:0 1px 2px rgba(0,0,0,.06);}
.st-rb.us{background:#1f9d55;color:#fff;}
.st-rb.them{background:#e5383b;color:#fff;}
.st-pts{display:grid;grid-template-columns:1fr 1fr 74px;gap:8px;margin:0 -14px 10px;padding:8px 14px calc(8px + env(safe-area-inset-bottom));position:sticky;bottom:0;z-index:5;background:rgba(242,242,247,.94);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);}
.st-pb{min-height:52px;border-radius:14px;border:none;font-size:15px;font-weight:700;}
.st-more{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px;}
.st-mb{min-height:36px;padding:0 12px;border-radius:18px;border:none;background:rgba(118,118,128,.12);font-size:14px;font-weight:600;color:#3a3a3c;}
.st-feed{font-size:14px;color:#6e6e73;}
.st-feed div{padding:6px 2px;border-bottom:.5px solid #e5e5ea;}
.st-chip{min-height:40px;padding:0 14px;border-radius:20px;border:1.5px solid #d8d8de;background:#fff;font-size:15px;font-weight:600;color:#1c1c1e;}
.st-chip.on{background:#0d1b5e;border-color:#0d1b5e;color:#fff;}
.st-chip.teal.on{background:#14b8a6;border-color:#14b8a6;}
.st-chips{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px;}
.st-h{font-size:13px;font-weight:700;color:#6e6e73;text-transform:uppercase;letter-spacing:.06em;margin:16px 4px 8px;}
.st-bar{height:10px;border-radius:5px;background:#ececf0;overflow:hidden;flex:1;}
.st-bar i{display:block;height:100%;border-radius:5px;}
.st-tbl{width:100%;border-collapse:collapse;font-size:14px;white-space:nowrap;}
.st-tbl th{font-size:12px;color:#6e6e73;font-weight:700;text-align:right;padding:6px 6px;}
.st-tbl td{padding:9px 6px;text-align:right;border-top:.5px solid #e5e5ea;}
.st-tbl th:first-child,.st-tbl td:first-child{text-align:left;position:sticky;left:0;background:#fff;}
.st-sync{font-size:12px;font-weight:600;color:#8e8e93;text-align:right;}
.st-drill{display:flex;align-items:center;gap:10px;background:#fff;border-radius:14px;padding:10px 12px;margin-bottom:8px;}
.st-dbtn{width:52px;height:50px;border-radius:12px;border:none;font-size:22px;font-weight:800;color:#fff;}
/* Tablet, and phones turned sideways: court on the left, buttons on the right */
@media (min-width: 700px), (orientation: landscape) and (min-width: 560px) {
  .st-full .st-in{max-width:1180px;}
  .st-live{display:grid;grid-template-columns:minmax(300px,1fr) minmax(320px,1fr);gap:18px;align-items:start;}
  .st-left{position:sticky;top:6px;}
  .st-pts{margin:0 0 10px;padding:8px 0 calc(8px + env(safe-area-inset-bottom));}
}
/* Short screens (a phone on its side): make the court smaller so it fits */
@media (orientation: landscape) and (max-height: 520px) {
  .st-in{padding-top:max(2px,env(safe-area-inset-top));}
  .st-score{margin:0 0 4px;gap:10px;}
  .st-sc{font-size:30px;}
  .st-court{padding:18px 6px 2px;margin-bottom:6px;}
  .st-spot{min-height:58px;gap:1px;}
  .st-dot{width:42px;height:42px;font-size:16px;border-width:2.5px;}
  .st-nm{font-size:12px;}
  .st-rotbar{margin-bottom:4px;}
  .st-rotbar .st-mb{min-height:32px;font-size:13px;}
  .st-ab{min-height:36px;font-size:13px;}
  .st-act{padding:2px;}
  .st-acts{padding:6px 8px;}
  .st-acth{font-size:14px;padding-bottom:2px;}
  .st-pb{min-height:42px;}
}
`;

// Short label on the court dot: shirt number, else first two letters, or initials for a nickname ("Red shirt B" → RSB)
const initials = n => { const w = String(n || '').trim().split(/\s+/); return w.length > 1 ? w.slice(0, 3).map(x => x[0]).join('').toUpperCase() : (w[0] || '?').slice(0, 2); };
const titleOf = s => s.kind === 'Social' ? `${s.title || 'Social games'}` : s.kind === 'Match' ? `vs ${s.title || 'opponent'}` : `Practice${s.title ? ` · ${s.title}` : ''}`;

export default function StatsAdmin({ role, group = 'ladies', date = '' }) {
  const isAdmin = String(role || '').split(',').includes('admin');
  const social = group === 'social';
  const PKEY = PENDING_KEY + (social ? '-social' : '');
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const [view, setView] = useState({ name: 'home' });
  const [mine, setMine] = useState([]);           // taps made on this phone (saved or waiting to save)
  const [sync, setSync] = useState('');
  const groups = useRef([]);                      // undo stack: ids of each tap (a kill also adds the setter's assist)
  const flushing = useRef(false);

  const call = async (method, body) => {
    const res = await fetch(`/api/stats?group=${group}`, method === 'GET' ? { cache: 'no-store' } : { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...body, group }) });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(d.error || 'Something went wrong');
    return d;
  };
  const load = useCallback(async () => { try { setData(await call('GET')); setErr(''); } catch (e) { setErr(e.message); } }, []);
  useEffect(() => {
    load();
    try { const p = JSON.parse(localStorage.getItem(PKEY) || '[]'); if (p.length) setMine(p.map(e => ({ ...e, saved: false }))); } catch {}
  }, [load]);

  // Save taps in small batches; keep unsaved ones on the phone so nothing is lost if the signal drops.
  useEffect(() => {
    const pending = mine.filter(e => !e.saved);
    try { localStorage.setItem(PKEY, JSON.stringify(pending)); } catch {}
    if (!pending.length) { setSync(s => (s ? 'Saved' : '')); return; }
    setSync('Saving…');
    const t = setTimeout(async () => {
      if (flushing.current) return;
      flushing.current = true;
      try {
        const d = await call('POST', { action: 'events', events: pending.map(({ saved, ...e }) => e), known: true });
        const ok = new Set(d.saved || []);
        setMine(m => m.map(e => (ok.has(e.id) ? { ...e, saved: true } : e)));
        setSync('Saved');
      } catch { setSync('No signal · will save when back'); }
      finally { flushing.current = false; }
    }, 900);
    return () => clearTimeout(t);
  }, [mine]);

  const events = useMemo(() => {
    if (!data) return [];
    const have = new Set(data.events.map(e => e.id));
    return [...data.events, ...mine.filter(e => !have.has(e.id))];
  }, [data, mine]);
  const evFor = id => events.filter(e => e.sessionId === id);
  const pos = useMemo(() => new Map((data?.players || []).map(p => [p.name, p])), [data]);
  // Social games: notes per game ("red shirt") show instead of the name; stats stay under the real name
  const curSess = data && view.id ? data.sessions.find(s => s.id === view.id) : null;
  const info = useMemo(() => { if (!social || !curSess) return {}; try { return JSON.parse(curSess.notes || '{}') || {}; } catch { return {}; } }, [social, curSess?.notes]);
  const tags = info.tags || {};
  const teams = info.teams || [];
  const [night, setNight] = useState([]);         // everyone signed up on that game's night
  useEffect(() => {
    if (!social || !curSess?.date) return;
    fetch(`/api/session?date=${encodeURIComponent(curSess.date)}`).then(r => r.json())
      .then(d => setNight([...new Set((d.signups || []).filter(p => p.type !== 'Waitlist').map(p => p.name).filter(Boolean))])).catch(() => {});
  }, [social, curSess?.date]);
  const label = n => { if (tags[n]) return initials(tags[n]); const p = pos.get(n); return p?.number ? p.number : social ? initials(n) : (first(n).slice(0, 2) || '?'); };
  const post = async (body, then) => { try { const d = await call('POST', body); setMine(m => m.filter(e => !e.saved)); setData(d); then && then(d); return d; } catch (e) { setErr(e.message); } };

  const add = (sessionId, list) => {
    const at = new Date().toISOString();
    const evs = list.map(e => ({ id: genId(), sessionId, at, player: e.player || '', skill: e.skill, result: e.result ?? '', data: e.data ? JSON.stringify(e.data) : '', saved: false }));
    if (!list.every(e => e.noUndo)) groups.current.push({ sessionId, ids: evs.map(e => e.id) });
    setMine(m => [...m, ...evs]);
  };
  const undo = sessionId => {
    let g = null;
    for (let i = groups.current.length - 1; i >= 0; i--) if (groups.current[i].sessionId === sessionId) { g = groups.current.splice(i, 1)[0]; break; }
    let ids = g?.ids;
    if (!ids) {   // after a reload: undo the last tap of this session
      const undone = new Set(evFor(sessionId).filter(e => e.skill === 'undo').map(e => e.result));
      const last = [...evFor(sessionId)].reverse().find(e => e.skill !== 'undo' && !undone.has(e.id));
      ids = last ? [last.id] : [];
    }
    if (ids.length) add(sessionId, ids.map(id => ({ skill: 'undo', result: id, noUndo: true })));
  };

  if (!data) return <div className="pad" style={{ textAlign: 'center', color: '#6e6e73', paddingTop: 40 }}>{err ? <><div className="alert-err">{err}</div><button className="btn-outline" style={{ marginTop: 12 }} onClick={load}>Try again</button></> : 'Loading stats…'}</div>;

  // Opened from one game night: only that night's stats
  const sessions = [...data.sessions].filter(s => !date || s.date === date).sort((a, b) => b.date.localeCompare(a.date));
  const sess = view.id ? data.sessions.find(s => s.id === view.id) : null;
  const go = (name, extra = {}) => { setView({ name, ...extra }); window.scrollTo(0, 0); };
  const Back = ({ to = 'home', extra = {}, text = 'Stats' }) => <button className="back-btn" style={{ marginLeft: -6 }} onClick={() => go(to, extra)}><Icon n="back" size={20} />{text}</button>;
  const FULL = ['court', 'setup', 'drills'].includes(view.name);
  const wrap = body => <div className={FULL ? 'st-full' : 'pad'}><style>{CSS}</style><div className={FULL ? 'st-in' : ''}>{err && <div className="alert-err" style={{ marginBottom: 12 }}>{err}</div>}{body}</div></div>;

  // ── Home ────────────────────────────────────────────────────
  if (view.name === 'home') {
    const live = sessions.filter(s => s.status === 'Live');
    return wrap(<>
      {social
        ? (() => { const night = sessions.find(s => s.date === (date || data.today));
            return <button className="btn-primary" style={{ marginBottom: 12 }} onClick={() => (night ? go('court', { id: night.id }) : go('new', { kind: 'Social' }))}>{night ? 'Continue tonight\'s stats' : 'Start tonight\'s stats'}</button>; })()
        : <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
          <button className="btn-primary" style={{ flex: 1 }} onClick={() => go('new', { kind: 'Match' })}>Start a match</button>
          <button className="btn-primary btn-teal" style={{ flex: 1 }} onClick={() => go('new', { kind: 'Practice' })}>Start practice</button>
        </div>}
      {live.map(s => (
        <button key={s.id} className="card" style={{ width: '100%', textAlign: 'left', border: '2px solid #1f9d55', display: 'block' }} onClick={() => go(s.kind === 'Practice' ? 'practice' : 'court', { id: s.id })}>
          <div style={{ fontWeight: 700, color: '#1f9d55', fontSize: 13 }}>IN PROGRESS · TAP TO CONTINUE</div>
          <div style={{ fontSize: 18, fontWeight: 700, marginTop: 2 }}>{titleOf(s)}</div>
          <div className="lsub">{fmt(s.date)}</div>
        </button>
      ))}
      <div style={{ display: 'flex', gap: 8 }}>
        <button className="btn-outline" style={{ flex: 1, minHeight: 52 }} onClick={() => go('analysis')}>{social ? 'All players' : 'Team analysis'}</button>
        {!social && <button className="btn-outline" style={{ flex: 1, minHeight: 52 }} onClick={() => go('team')}>Team list</button>}
      </div>
      <div className="st-h">{date ? 'Done this night' : social ? 'Past games' : 'Past matches and practices'}</div>
      {!sessions.filter(s => s.status !== 'Live').length && <div className="lsub" style={{ padding: '0 4px' }}>{social ? 'Nothing yet. Tap “Start tonight\'s stats” to begin.' : 'Nothing yet. Start a match or practice above.'}</div>}
      {sessions.filter(s => s.status !== 'Live').map(s => {
        const { state } = replay(evFor(s.id));
        const sets = state.sets.length ? state.sets : [];
        const w = sets.filter(x => x.us > x.them).length, l = sets.filter(x => x.them > x.us).length;
        return (
          <button key={s.id} className="card" style={{ width: '100%', textAlign: 'left', display: 'flex', alignItems: 'center', gap: 10, padding: 14, marginBottom: 8 }} onClick={() => go('report', { id: s.id })}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 700 }}>{titleOf(s)}</div>
              <div className="lsub">{fmt(s.date)}{sets.length ? ` · ${sets.map(x => `${x.us}–${x.them}`).join(', ')}` : ''}</div>
            </div>
            {s.kind !== 'Practice' && sets.length > 0 && <span style={{ fontWeight: 800, color: w > l ? '#1f9d55' : w < l ? '#e5383b' : '#6e6e73' }}>{w}–{l}</span>}
            <Icon n="chevron" size={18} />
          </button>
        );
      })}
    </>);
  }

  // ── New match / practice: who is here ───────────────────────
  if (view.name === 'new' && social) return <NewSocial data={data} wrap={wrap} Back={Back} day={date}
    onStart={body => post({ action: 'new_session', ...body }, d => go('setup', { id: d.session.id }))} />;
  if (view.name === 'new') return <NewSession data={data} kind={view.kind} wrap={wrap} Back={Back} label={label}
    onStart={async (body) => { try { const d = await call('POST', { action: 'new_session', ...body }); setData(d); go(body.kind === 'Practice' ? 'practice' : 'setup', { id: d.session.id }); } catch (e) { setErr(e.message); } }} />;

  if (!sess && view.id) return wrap(<><Back /><div className="lsub">This session was not found.</div></>);

  const sessPlayers = sess ? sess.lineup.split(',').map(x => x.trim()).filter(Boolean) : [];

  // ── Practice home: scrimmage or drills ──────────────────────
  if (view.name === 'practice') {
    const { state } = replay(evFor(sess.id));
    return wrap(<>
      <Back />
      <div style={{ padding: '4px 4px 14px' }}><div className="ltitle">Practice</div><div className="lsub">{fmt(sess.date)}{sess.title ? ` · ${sess.title}` : ''} · {sessPlayers.length} players</div></div>
      <button className="btn-primary" style={{ marginBottom: 10, minHeight: 64 }} onClick={() => go(state.started ? 'court' : 'setup', { id: sess.id })}>{state.started ? 'Back to the scrimmage' : 'Scrimmage on the court'}</button>
      <button className="btn-primary btn-teal" style={{ marginBottom: 10, minHeight: 64 }} onClick={() => go('drills', { id: sess.id })}>Drills: made or missed</button>
      <button className="btn-outline" style={{ width: '100%', marginBottom: 10 }} onClick={() => go('report', { id: sess.id })}>See today's stats</button>
      <button className="btn-outline" style={{ width: '100%' }} onClick={async () => { try { setData(await call('POST', { action: 'update_session', id: sess.id, status: 'Done' })); go('report', { id: sess.id }); } catch (e) { setErr(e.message); } }}>Finish practice</button>
    </>);
  }

  // ── Set up a set: lineup on the court, setter, libero, serve ─
  // Someone new turns up mid-game (a name or a nickname)
  const addPlayer = n => { n = String(n || '').trim(); if (!n || sessPlayers.includes(n)) return; post({ action: 'update_session', id: sess.id, lineup: [...sessPlayers, n] }); };
  const saveTags = tg => post({ action: 'update_session', id: sess.id, tags: tg });
  // Move a player into a team for the rest of the night (someone switched teams, or arrived late)
  const moveToTeam = (n, color) => post({ action: 'update_session', id: sess.id, teams: teams.map(x => ({ ...x, players: x.color === color ? [...x.players.filter(p => p !== n), n] : x.players.filter(p => p !== n) })) });
  const others = night.filter(n => !sessPlayers.includes(n));   // tonight's players on other teams
  if (view.name === 'setup') return <SetSetup data={data} sess={sess} events={evFor(sess.id)} players={sessPlayers} pos={pos} label={label} wrap={wrap} Back={Back} social={social} addPlayer={addPlayer} tags={tags} saveTags={saveTags} others={others} teams={teams} moveToTeam={moveToTeam}
    onStart={setup => { add(sess.id, [{ skill: 'setstart', data: setup, noUndo: true }]); go('court', { id: sess.id }); }} />;

  // ── Live court ───────────────────────────────────────────────
  if (view.name === 'court') return <Court sess={sess} events={evFor(sess.id)} players={sessPlayers} pos={pos} label={label} wrap={wrap} Back={Back} sync={sync} social={social} addPlayer={addPlayer} tags={tags} saveTags={saveTags} others={others} teams={teams} moveToTeam={moveToTeam}
    add={list => add(sess.id, list)} undo={() => undo(sess.id)} go={go}
    finish={async () => { try { setData(await call('POST', { action: 'update_session', id: sess.id, status: 'Done' })); go('report', { id: sess.id }); } catch (e) { setErr(e.message); } }} />;

  // ── Drills ───────────────────────────────────────────────────
  if (view.name === 'drills') return <Drills sess={sess} events={evFor(sess.id)} players={sessPlayers} pos={pos} wrap={wrap} Back={Back} sync={sync} add={list => add(sess.id, list)} undo={() => undo(sess.id)} />;

  // ── Report for one match / practice ─────────────────────────
  if (view.name === 'report') return <Report sess={sess} events={evFor(sess.id)} players={sessPlayers} pos={pos} isAdmin={isAdmin} wrap={wrap} Back={Back} go={go} social={social} known={data.players}
    delSet={n => post({ action: 'delete_set', id: sess.id, set: n })}
    rename={(from, to) => post({ action: 'rename_player', id: sess.id, from, to })}
    reopen={async () => { try { setData(await call('POST', { action: 'update_session', id: sess.id, status: 'Live' })); go(sess.kind === 'Practice' ? 'practice' : 'court', { id: sess.id }); } catch (e) { setErr(e.message); } }}
    remove={async () => { if (!confirm(social ? 'Delete this game and all its stats?' : 'Delete this session and all its stats?')) return; try { setData(await call('POST', { action: 'delete_session', id: sess.id })); go('home'); } catch (e) { setErr(e.message); } }} />;

  // ── Team analysis ────────────────────────────────────────────
  if (view.name === 'analysis') return social ? <SocialPlayers data={data} events={events} wrap={wrap} Back={Back} go={go} /> : <Analysis data={data} events={events} pos={pos} wrap={wrap} Back={Back} go={go} />;
  if (view.name === 'player') return <PlayerPage name={view.player} data={data} events={events} pos={pos} wrap={wrap} Back={Back} go={go} social={social} />;

  // ── Team list ────────────────────────────────────────────────
  if (view.name === 'team') return <TeamList data={data} isAdmin={isAdmin} wrap={wrap} Back={Back}
    save={async p => { try { setData(await call('POST', { action: 'save_player', ...p })); return true; } catch (e) { setErr(e.message); return false; } }} />;

  return wrap(<Back />);
}

// ═══════════════════════════════════════════════════════════════
// Social games: that night's players and teams. Drag (or tap) players between teams if they changed,
// then choose the team to take stats for.
function NewSocial({ data, wrap, Back, onStart, day }) {
  const [date, setDate] = useState(day || data.today);
  const [teams, setTeams] = useState(null);       // [{ color, players: [names] }]
  const [night, setNight] = useState([]);         // everyone signed up that night
  const [picked, setPicked] = useState(null);     // player tapped, waiting for a team
  const [drag, setDrag] = useState(null);
  const [extra, setExtra] = useState('');
  const [busy, setBusy] = useState(false);
  const [sel, setSel] = useState([]);             // used when there are no teams yet
  const [title, setTitle] = useState('');
  useEffect(() => {
    setTeams(null); setNight([]); setSel([]); setTitle('');
    const post = body => fetch('/api/signup', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(r => r.json()).catch(() => ({}));
    Promise.all([post({ action: 'load_teams', date }), fetch(`/api/session?date=${encodeURIComponent(date)}`).then(r => r.json()).catch(() => ({}))]).then(([tm, ss]) => {
      const names = [...new Set((ss.signups || []).filter(p => p.type !== 'Waitlist').map(p => p.name).filter(Boolean))];
      const list = (tm.teams || []).map(x => ({ color: x.color, players: x.players.map(p => p.name) }));
      const inTeam = new Set(list.flatMap(x => x.players));
      const left = names.filter(n => !inTeam.has(n));
      setNight([...new Set([...names, ...inTeam])]);
      // No teams made in the app yet: three empty teams to fill by dragging
      const base = list.length ? list : [{ color: 'Team A', players: [] }, { color: 'Team B', players: [] }, { color: 'Team C', players: [] }];
      setTeams([...base, ...(left.length ? [{ color: 'Not in a team', players: left, spare: true }] : [])]);
    });
  }, [date]);

  const moveTo = (name, color) => setTeams(ts => ts.map(x => ({ ...x, players: x.color === color ? (x.players.includes(name) ? x.players : [...x.players, name]) : x.players.filter(n => n !== name) })));
  const startDrag = (e, name) => {
    const x0 = e.clientX, y0 = e.clientY; let moved = false;
    const move = ev => { if (!moved && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 8) return; moved = true; ev.preventDefault(); setDrag({ name, x: ev.clientX, y: ev.clientY }); };
    const up = ev => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
      setDrag(null);
      if (!moved) return;
      const el = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('[data-team]');
      if (el) moveTo(name, el.dataset.team);
    };
    window.addEventListener('pointermove', move, { passive: false }); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
  };
  // Someone who didn't sign up goes to "Not in a team" first, then gets dragged to a team
  const addExtra = () => { const n = extra.trim(); if (!n || !teams) return;
    setTeams(ts => ts.some(x => x.players.includes(n)) ? ts : ts.some(x => x.spare) ? ts.map(x => (x.spare ? { ...x, players: [...x.players, n] } : x)) : [...ts, { color: 'Not in a team', players: [n], spare: true }]);
    setExtra(''); };
  const ready = (teams || []).filter(x => !x.spare && x.players.length >= 4);
  const go = async () => {
    setBusy(true);
    const real = teams.filter(x => !x.spare && x.players.length);
    await onStart({ kind: 'Social', title: '', date, lineup: [...new Set(teams.flatMap(x => x.players))], teams: real.map(x => ({ color: x.color, players: x.players })) });
    setBusy(false);
  };

  return wrap(<>
    <Back />
    <div style={{ padding: '4px 4px 14px' }}><div className="ltitle">Social game stats</div><div className="lsub">The whole night in one place.</div></div>
    {!day && <div className="fl" style={{ marginBottom: 10 }}><label>Date</label><input className="inp" type="date" value={date} onChange={e => setDate(e.target.value)} /></div>}
    {teams === null && <div className="lsub" style={{ padding: '0 4px' }}>Loading that night's teams…</div>}
    {teams && teams.length > 0 && <>
      <div className="lsub" style={{ margin: '0 4px 10px' }}>One game at a time, one team at a time: A vs B, then B vs C, then C vs A. Players changed? Drag a name to another team, or tap a name and then the team.</div>
      {teams.map(tm => (
        <div key={tm.color} data-team={tm.color} className="card" style={{ padding: 12, marginBottom: 10, border: picked ? '2px dashed #0d1b5e' : undefined }}
          onClick={() => { if (picked) { moveTo(picked.name, tm.color); setPicked(null); } }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
            <div style={{ flex: 1, fontWeight: 800 }}>{tm.color} <span style={{ fontWeight: 500, color: '#6e6e73' }}>· {tm.players.length}</span></div>
          </div>
          <div className="st-chips" style={{ marginBottom: 0 }}>
            {tm.players.map(n => <button key={n} className={`st-chip${picked?.name === n ? ' on' : ''}`} style={{ touchAction: 'none' }}
              onPointerDown={ev => startDrag(ev, n)} onClick={ev => { ev.stopPropagation(); setPicked(picked?.name === n ? null : { name: n, team: tm.color }); }}>{n}</button>)}
            {!tm.players.length && <span className="lsub">Drop players here</span>}
          </div>
        </div>
      ))}
    </>}
    {teams && <div className="fl" style={{ marginBottom: 12 }}><label>Someone who didn't sign up</label>
      <div style={{ display: 'flex', gap: 8 }}>
        <input className="inp" value={extra} onChange={e => setExtra(e.target.value)} onKeyDown={e => e.key === 'Enter' && addExtra()} placeholder="Their name" />
        <button className="btn-outline" onClick={addExtra}>Add</button>
      </div>
    </div>}
    {teams && <button className="btn-primary" disabled={busy || !ready.length} onClick={go}>{busy ? 'Starting…' : ready.length ? 'Start: game 1' : 'Each team needs at least 4 players'}</button>}
    {drag && <div className="st-ghost" style={{ left: drag.x, top: drag.y }}><span className="st-chip on" style={{ margin: 0 }}>{drag.name}</span></div>}
  </>);
}

// ═══════════════════════════════════════════════════════════════
function NewSession({ data, kind, wrap, Back, onStart, label }) {
  const active = data.players.filter(p => p.active !== 'N').map(p => p.name);
  const [sel, setSel] = useState([]);
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(data.today);
  const [extra, setExtra] = useState('');
  const [busy, setBusy] = useState(false);
  const toggle = n => setSel(s => (s.includes(n) ? s.filter(x => x !== n) : [...s, n]));
  return wrap(<>
    <Back />
    <div style={{ padding: '4px 4px 14px' }}><div className="ltitle">{kind === 'Match' ? 'New match' : 'New practice'}</div></div>
    <div className="fl" style={{ marginBottom: 10 }}><label>{kind === 'Match' ? 'Opponent' : 'Focus (optional)'}</label><input className="inp" value={title} onChange={e => setTitle(e.target.value)} placeholder={kind === 'Match' ? 'e.g. Dubai Falcons' : 'e.g. Serve receive'} /></div>
    <div className="fl" style={{ marginBottom: 10 }}><label>Date</label><input className="inp" type="date" value={date} onChange={e => setDate(e.target.value)} /></div>
    <div className="st-h">Who is here? ({sel.length})</div>
    <div className="st-chips">
      {active.map(n => <button key={n} className={`st-chip${sel.includes(n) ? ' on' : ''}`} onClick={() => toggle(n)}>{label(n) !== first(n).slice(0, 2) ? `${label(n)} · ` : ''}{n}</button>)}
    </div>
    <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
      <input className="inp" placeholder="Add someone else" value={extra} onChange={e => setExtra(e.target.value)} />
      <button className="btn-outline" onClick={() => { const n = extra.trim(); if (n && !sel.includes(n)) setSel(s => [...s, n]); setExtra(''); }}>Add</button>
    </div>
    <button className="btn-primary" disabled={busy || (kind === 'Match' ? sel.length < 6 : !sel.length)} onClick={async () => { setBusy(true); await onStart({ kind, title, date, lineup: sel }); setBusy(false); }}>
      {busy ? 'Starting…' : kind === 'Match' ? (sel.length < 6 ? 'Choose at least 6 players' : 'Next: starting lineup') : 'Start practice'}</button>
  </>);
}

// ═══════════════════════════════════════════════════════════════
function SetSetup({ sess, events, players: allPlayers, pos, label, wrap, Back, onStart, social, addPlayer, tags = {}, saveTags, others: nightOthers = [], teams = [], moveToTeam }) {
  const [notes, setNotes] = useState(false);
  const [showOthers, setShowOthers] = useState(false);
  // Start from the previous set's starting lineup
  const prev = useMemo(() => { const s = [...events].reverse().find(e => e.skill === 'setstart'); try { return s ? JSON.parse(s.data) : null; } catch { return null; } }, [events]);
  const { state } = replay(events);
  // Social night with teams A, B, C: track one team per game, in turn (A vs B, then B vs C, then C vs A)
  const useTeams = social && teams.length > 0;
  const nextOf = c => { const i = teams.findIndex(x => x.color === c); return teams[(i + 1) % teams.length]?.color || ''; };
  const [team, setTeamState] = useState(() => (useTeams ? (prev?.team && teams.some(x => x.color === prev.team) ? nextOf(prev.team) : teams[0].color) : ''));
  const [vs, setVs] = useState(() => (useTeams && teams.length > 1 ? nextOf(useTeams ? (prev?.team && teams.some(x => x.color === prev.team) ? nextOf(prev.team) : teams[0].color) : '') : ''));
  const players = useTeams ? (teams.find(x => x.color === team)?.players || []) : allPlayers;
  const others = useTeams ? [...new Set([...allPlayers, ...nightOthers])].filter(n => !players.includes(n)) : nightOthers;
  const fill = list => [0, 1, 2, 3, 4, 5].map(i => list[i] || '');
  const [lu, setLu] = useState(() => useTeams ? fill(players) : prev?.lineup?.length === 6 && prev.lineup.every(n => !n || players.includes(n)) ? prev.lineup : ['', '', '', '', '', '']);
  const setTeam = c => { setTeamState(c); if (vs === c || !vs) setVs(nextOf(c)); setLu(fill(teams.find(x => x.color === c)?.players || [])); setSetter(''); };
  const [zone, setZone] = useState(null);
  const [setter, setSetter] = useState(prev?.setter || '');
  const [libero, setLibero] = useState(social ? '' : prev?.libero || players.find(n => pos.get(n)?.position === 'Libero') || '');
  const [rotateIn, setRotateIn] = useState(prev ? prev.rotateIn !== false : true);
  // Practice only: 5-1, or "fixed setter rotation" (setter stays in zone 3, the others go 4 → 2 → 1 → 6 → 5 → 4)
  const canFix = !social && sess.kind === 'Practice';
  const [fixedRot, setFixedRot] = useState(social ? !!prev?.setter : canFix && prev?.mode === 'fixed');
  const [nick, setNick] = useState('');
  const [libFor, setLibFor] = useState(prev?.liberoFor || null);
  const [serve, setServe] = useState(prev && !social ? (prev.serve === 'us' ? 'them' : 'us') : 'us');
  const [drag, setDrag] = useState(null);       // { name, from, x, y } while a player is being dragged
  const placed = new Set(lu.filter(Boolean));
  const bench = players.filter(n => !placed.has(n) && n !== libero);
  const setterNow = setter && lu.includes(setter) ? setter : social ? '' : lu.find(n => pos.get(n)?.position === 'Setter') || '';
  const setupRoles = social || fixedRot ? {} : lineupRoles(lu, setterNow);
  // In the fixed setter rotation, picking the setter puts her in zone 3
  const pickSetter = n => { setSetter(n); if (fixedRot && n && lu.indexOf(n) !== 2) placeAt(n, 2, lu.indexOf(n) >= 0 ? lu.indexOf(n) : null); };
  const setterOff3 = fixedRot && setterNow && lu[2] !== setterNow;
  const libTargets = libFor ? libFor.filter(n => lu.includes(n)) : lu.filter(n => setupRoles[n] === 'Middle');
  const S = setterNow ? lu.indexOf(setterNow) + 1 : null;

  // Put a player in a spot (index 0–5). Whoever was there swaps to where the player came from, or back to the bench.
  const placeAt = (n, z, from = null) => {
    setLu(l => {
      const c = [...l];
      const there = c[z];
      const was = c.indexOf(n);
      if (was >= 0) c[was] = '';
      c[z] = n;
      if (there && there !== n && from !== null && from !== z) c[from] = there;
      return c;
    });
    if (libero === n) setLibero('');
  };
  const put = n => {
    const z = zone ?? lu.findIndex(x => !x);
    if (z < 0) return;
    placeAt(n, z);
    const nextEmpty = lu.findIndex((x, i) => !x && i !== z);
    setZone(nextEmpty >= 0 ? nextEmpty : null);
  };

  // Drag and drop (works with a finger or a mouse). A short tap still works as before.
  const startDrag = (e, name, from) => {
    if (!name) return;
    const x0 = e.clientX, y0 = e.clientY;
    let moved = false;
    const move = ev => {
      if (!moved && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 8) return;
      moved = true;
      ev.preventDefault();
      setDrag({ name, from, x: ev.clientX, y: ev.clientY });
    };
    const up = ev => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      setDrag(null);
      if (!moved) return;   // a tap: handled by onClick
      const el = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('[data-zone],[data-bench]');
      if (!el) return;
      if (el.dataset.bench !== undefined) { if (from !== null) setLu(l => { const c = [...l]; c[from] = ''; return c; }); return; }
      placeAt(name, Number(el.dataset.zone), from);
      setZone(null);
    };
    window.addEventListener('pointermove', move, { passive: false });
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  };

  const setterInOne = false;
  const ready = social ? lu.filter(Boolean).length >= 4 && (!fixedRot || (setterNow && !setterOff3)) : lu.every(Boolean) && setterNow && !setterOff3;
  const setNo = (state.started ? state.set : state.set + 1) || 1;
  const addNick = () => { const n = nick.trim(); if (n) (useTeams ? moveToTeam(n, team) : addPlayer(n)); setNick(''); };
  return wrap(<>
    <Back to={sess.kind === 'Practice' ? 'practice' : 'home'} extra={{ id: sess.id }} text={sess.kind === 'Practice' ? 'Practice' : 'Stats'} />
    <div style={{ padding: '4px 4px 10px' }}><div className="ltitle">{social ? `${sess.title ? sess.title + ' · ' : ''}Game ${setNo}` : sess.kind === 'Match' ? `Set ${setNo}` : `Scrimmage game ${setNo}`}</div>
      {useTeams && <div style={{ marginTop: 10 }}>
        <div className="st-h" style={{ marginTop: 0 }}>Tracking</div>
        <div className="st-chips">{teams.map(x => <button key={x.color} className={`st-chip${team === x.color ? ' on' : ''}`} onClick={() => setTeam(x.color)}>{x.color}</button>)}</div>
        {teams.length > 1 && <>
          <div className="st-h">Playing against</div>
          <div className="st-chips">{teams.filter(x => x.color !== team).map(x => <button key={x.color} className={`st-chip teal${vs === x.color ? ' on' : ''}`} onClick={() => setVs(x.color)}>{x.color}</button>)}</div>
        </>}
      </div>}
      <div className="lsub">{social || fixedRot ? 'Drag players onto the court, or tap a spot and then a name. Zone 1 serves first.' : 'Drag players onto the court, or tap a spot and then a name. Zone 1 serves first. In serving order after the setter: outside, middle, opposite, outside, middle.'}</div></div>
    <div className="st-live"><div className="st-left">
    <div className="st-court">
      <div className="st-net" />
      <div className="st-grid">
        {SPOTS.map(([z, c, r]) => {
          const n = lu[z - 1];
          return <button key={z} data-zone={z - 1} className={`st-spot${!n ? ' empty' : ''}${zone === z - 1 ? ' sel' : ''}${drag && drag.from === z - 1 ? ' dragging' : ''}`} style={{ gridColumn: c + 1, gridRow: r + 1, touchAction: n ? 'none' : 'auto' }}
            onPointerDown={e => startDrag(e, n, z - 1)}
            onClick={() => setZone(zone === z - 1 ? null : z - 1)}>
            <span className="st-dot">{n ? label(n) : z}{n && n === setterNow && <span className="st-badge s">S</span>}</span>
            <span className="st-nm">{n ? (tags[n] || first(n)) : `Zone ${z}`}{n && setupRoles[n] && <span className="st-role"> {{ Setter: 'S', Opposite: 'OPP', Middle: 'MB', Outside: 'OH' }[setupRoles[n]]}</span>}</span>
          </button>;
        })}
      </div>
    </div>
    </div><div className="st-right">
    <div className="st-h">{zone !== null ? `Who goes in zone ${zone + 1}?` : 'Bench'}</div>
    <div className="st-chips" data-bench="">
      {bench.map(n => <button key={n} className="st-chip" style={{ touchAction: 'none' }} onPointerDown={e => startDrag(e, n, null)} onClick={() => put(n)}>{tags[n] ? `${tags[n]} · ${first(n)}` : n}</button>)}
      {zone !== null && lu[zone] && <button className="st-chip" style={{ color: '#e5383b' }} onClick={() => setLu(l => { const c = [...l]; c[zone] = ''; return c; })}>Clear spot</button>}
      {!bench.length && <span className="lsub">Everyone is on the court.</span>}
    </div>
    {social && others.length > 0 && !showOthers && <button className="btn-outline" style={{ width: '100%', marginBottom: 10 }} onClick={() => setShowOthers(true)}>Someone from another team playing?</button>}
    {social && others.length > 0 && showOthers && <>
      <div className="lsub" style={{ margin: '0 4px 6px', fontSize: 13 }}>Tap to move them into this team:</div>
      <div className="st-chips">{others.map(n => <button key={n} className="st-chip teal" onClick={() => (useTeams ? moveToTeam(n, team) : addPlayer(n))}>+ {n}</button>)}</div>
    </>}
    {social && <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
      <input className="inp" value={nick} onChange={e => setNick(e.target.value)} onKeyDown={e => e.key === 'Enter' && addNick()} placeholder="Someone who didn't sign up" />
      <button className="btn-outline" onClick={addNick}>Add</button>
    </div>}
    {social && (notes
      ? <TagsPanel players={players} tags={tags} save={async tg => { await saveTags(tg); setNotes(false); }} close={() => setNotes(false)} />
      : <button className="btn-outline" style={{ width: '100%', marginBottom: 12 }} onClick={() => setNotes(true)}>Notes: “red shirt” instead of a name{Object.keys(tags).length ? ` (${Object.keys(tags).length})` : ''}</button>)}
    {social && bench.length > 0 && <>
      <div className="st-h">Extra players</div>
      <div className="n-sel">
        <button className={`n-btn${rotateIn ? ' on' : ''}`} onClick={() => setRotateIn(true)}>Rotate in to serve</button>
        <button className={`n-btn${!rotateIn ? ' on' : ''}`} onClick={() => setRotateIn(false)}>I'll sub them</button>
      </div>
      {rotateIn && <div className="lsub" style={{ margin: '-4px 4px 10px', fontSize: 13 }}>On each rotation the next bench player comes in at zone 1 to serve, and the player who would have served sits out. Order: {bench.map(first).join(', ')}.</div>}
    </>}
    {drag && <div className="st-ghost" style={{ left: drag.x, top: drag.y }}><span className="st-dot">{label(drag.name)}</span></div>}
    {social ? <>
      <div className="st-h">Rotation</div>
      <div className="n-sel">
        <button className={`n-btn${!fixedRot ? ' on' : ''}`} onClick={() => { setFixedRot(false); setSetter(''); }}>Everyone rotates</button>
        <button className={`n-btn${fixedRot ? ' on' : ''}`} onClick={() => setFixedRot(true)}>Fixed setter rotation</button>
      </div>
      {fixedRot && <>
        <div className="lsub" style={{ margin: '-4px 4px 10px', fontSize: 13 }}>The setter stays in zone 3 and doesn't rotate or serve. Everyone else rotates 4 → 2 → 1 → 6 → 5 → 4. Who is the setter?</div>
        <div className="st-chips">{lu.filter(Boolean).map(n => <button key={n} className={`st-chip${setterNow === n ? ' on' : ''}`} onClick={() => pickSetter(n)}>{tags[n] || n}</button>)}</div>
      </>}
    </> : <>
    {canFix && <>
      <div className="st-h">Rotation</div>
      <div className="n-sel">
        <button className={`n-btn${!fixedRot ? ' on' : ''}`} onClick={() => setFixedRot(false)}>5-1</button>
        <button className={`n-btn${fixedRot ? ' on' : ''}`} onClick={() => { setFixedRot(true); if (setterNow && lu.indexOf(setterNow) !== 2) placeAt(setterNow, 2, lu.indexOf(setterNow)); }}>Fixed setter rotation</button>
      </div>
      {fixedRot && <div className="lsub" style={{ margin: '-4px 4px 10px', fontSize: 13 }}>The setter stays in zone 3 and doesn't rotate or serve. Everyone else rotates 4 → 2 → 1 → 6 → 5 → 4.</div>}
    </>}
    <div className="st-h">Setter {S && !fixedRot ? `· this is S${S}` : ''}</div>
    <div className="st-chips">{lu.filter(Boolean).map(n => <button key={n} className={`st-chip${setterNow === n ? ' on' : ''}`} onClick={() => pickSetter(n)}>{first(n)}</button>)}</div>
    </>}
    {!social && <>
    <div className="st-h">Libero</div>
    <div className="st-chips">
      <button className={`st-chip teal${!libero ? ' on' : ''}`} onClick={() => setLibero('')}>No libero</button>
      {players.filter(n => !placed.has(n)).map(n => <button key={n} className={`st-chip teal${libero === n ? ' on' : ''}`} onClick={() => setLibero(n)}>{first(n)}</button>)}
    </div>
    {libero && <>
      <div className="lsub" style={{ margin: '-4px 4px 8px' }}>{first(libero)} comes in for these players in the back row:</div>
      <div className="st-chips">{lu.filter(Boolean).map(n => <button key={n} className={`st-chip teal${libTargets.includes(n) ? ' on' : ''}`} onClick={() => setLibFor(libTargets.includes(n) ? libTargets.filter(x => x !== n) : [...libTargets, n])}>{first(n)}</button>)}</div>
    </>}
    </>}
    <div className="st-h">Who serves first?</div>
    <div className="n-sel">
      <button className={`n-btn${serve === 'us' ? ' on' : ''}`} onClick={() => setServe('us')}>We serve</button>
      <button className={`n-btn${serve === 'them' ? ' on' : ''}`} onClick={() => setServe('them')}>They serve</button>
    </div>
    <button className="btn-primary" disabled={!ready} style={{ marginTop: 4 }} onClick={() => onStart(social
      ? { mode: 'social', lineup: lu, setter: fixedRot ? setterNow : '', serve, rotateIn, queue: bench, ...(useTeams ? { team, vs } : {}) }
      : { ...(fixedRot ? { mode: 'fixed' } : {}), lineup: lu, setter: setterNow, libero, liberoFor: libero ? libTargets : [], serve })}>
      {ready ? `Start ${sess.kind === 'Match' ? 'set' : 'game'} ${setNo}` : social ? (lu.filter(Boolean).length < 4 ? 'Place at least 4 players' : !setterNow ? 'Choose the setter' : 'Put the setter in zone 3') : !lu.every(Boolean) ? 'Place all 6 players' : setterOff3 ? 'Put the setter in zone 3' : 'Choose the setter'}</button>
    </div></div>
  </>);
}

// ═══════════════════════════════════════════════════════════════
function Court({ sess, events, players: allPlayers, pos, label, wrap, Back, add, undo, go, finish, sync, social, addPlayer, tags = {}, saveTags, others: nightOthers = [], teams = [], moveToTeam }) {
  const { state, taps } = useMemo(() => replay(events), [events]);
  const [sel, setSel] = useState(null);           // action picked, waiting for the player
  const [panel, setPanel] = useState(null);       // 'sub' | 'libero'
  const [subOut, setSubOut] = useState(null);
  const [order, setOrder] = useState(!!social);   // false = playing positions, true = rotation order (social: always)
  const [nick, setNick] = useState('');
  // Quick or Full, remembered per match on this phone
  const modeKey = 'ovc-stats-mode-' + sess.id;
  const [quick, setQuick] = useState(() => { try { return localStorage.getItem(modeKey) !== 'full'; } catch { return true; } });
  const setMode = q => { setQuick(q); try { localStorage.setItem(modeKey, q ? 'quick' : 'full'); } catch {} };
  const [toast, setToast] = useState(null);       // last tap, with an Undo button for a few seconds
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 4000); return () => clearTimeout(t); }, [toast]);
  const nm = n => (tags[n] ? tags[n] : social && (!pos.get(n) || pos.get(n).nick) ? n : first(n));
  useEffect(() => { setSel(null); }, [events.length]);
  // Social night: this game's team is the roster; everyone else that night can be brought in
  const useTeams = social && teams.length > 0 && state.team;
  const players = useTeams ? (teams.find(x => x.color === state.team)?.players || allPlayers) : allPlayers;
  const others = useTeams ? [...new Set([...allPlayers, ...nightOthers])].filter(n => !players.includes(n)) : nightOthers;
  if (!state.started) return wrap(<>
    <Back />
    <div style={{ padding: '4px 4px 14px' }}><div className="ltitle">{social ? titleOf(sess) : sess.kind === 'Match' ? `vs ${sess.title || 'opponent'}` : 'Scrimmage'}</div>
      {social && state.sets.length
        ? <div style={{ marginTop: 8 }}>{state.sets.map((x, i) => <div key={i} className="lsub" style={{ margin: '2px 0' }}>Game {i + 1}{x.team ? ` · ${x.team}${x.vs ? ` vs ${x.vs}` : ''}` : ''}: <b>{x.us}–{x.them}</b></div>)}</div>
        : <div className="lsub">{state.sets.length ? state.sets.map((x, i) => `Set ${i + 1}: ${x.us}–${x.them}`).join(' · ') : social ? 'No games yet' : 'No sets yet'}</div>}</div>
    <button className="btn-primary" style={{ marginBottom: 10 }} onClick={() => go('setup', { id: sess.id })}>Start {sess.kind === 'Match' ? 'set' : 'game'} {state.set + 1}</button>
    <button className="btn-outline" style={{ width: '100%' }} onClick={finish}>{social ? 'Finish and see the stats' : sess.kind === 'Match' ? 'Finish match' : 'Done with scrimmage'}</button>
  </>);

  const roleOf = n => (n === state.libero ? 'Libero' : state.roles[n] || pos.get(n)?.position || '');
  const ROLE_SHORT = { Setter: 'S', Opposite: 'OPP', Middle: 'MB', Outside: 'OH', Libero: 'L', 'Defensive specialist': 'DS' };
  // Spots on the picture: playing positions (with the rotation spot shown small) or the order at the serve
  const fixedRot = !social && state.fixed >= 0;
  const slots = order || fixedRot ? state.court.map((n, i) => ({ name: n, rot: i + 1 })) : playPositions(state.court, roleOf);
  // Action first, then the player. Serves need no player tap: the server in zone 1 is known.
  const record = (player, skill, res) => {
    const list = [{ player, skill, result: res }];
    // A kill also gives the setter an assist, unless the setter made the touch before it
    if (skill === 'attack' && res === 'kill' && state.setter && player !== state.setter && state.court.includes(state.setter) && state.rallyLast?.player !== state.setter)
      list.unshift({ player: state.setter, skill: 'set', result: 'assist' });
    add(list);
    try { navigator.vibrate?.(15); } catch {}
    const o = LADIES_ACTS.concat(SOCIAL_ACTS).flatMap(r => r[2]).find(o => o[0] === skill && o[1] === res);
    setToast({ text: `${nm(player)} · ${skill === 'fault' ? 'Error' : `${SKILL[skill]?.label || skill} ${o ? o[2] : res}`}`, at: Date.now() });
  };
  const tapAction = (skill, res) => {
    if (skill === 'serve' && state.serving === 'us' && state.court[0]) { record(state.court[0], skill, res); setSel(null); return; }
    setSel(sel && sel.skill === skill && sel.res === res ? null : { skill, res });
  };
  const tapPlayer = (n, rot) => {
    if (panel === 'sub') { setSubOut(state.lineup[rot - 1]); return; }
    if (!n || !sel) return;
    record(n, sel.skill, sel.res); setSel(null);
  };
  const rows = (social ? SOCIAL_ACTS : LADIES_ACTS).map(([id, l, opts]) => [id, l, opts.filter(o => !(quick && o[4] === 'full'))]);
  const selLabel = sel ? `${SKILL[sel.skill]?.label || ''} · ${(rows.flatMap(r => r[2]).find(o => o[0] === sel.skill && o[1] === sel.res) || [])[2] || ''}` : '';
  const recent = [...taps].reverse().slice(0, 3);

  return wrap(<>
    <div style={{ display: 'flex', alignItems: 'center' }}>
      <Back to={sess.kind === 'Practice' ? 'practice' : 'home'} extra={{ id: sess.id }} text={sess.kind === 'Practice' ? 'Practice' : 'Stats'} />
      <div className="st-sync" style={{ flex: 1 }}>{sync}</div>
    </div>
    <div className="st-live"><div className="st-left">
    <div className="st-score">
      <div style={{ textAlign: 'center' }}><div className="st-scl">{(social && state.team) || 'Us'}{state.serving === 'us' && <span className="st-srv" />}</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}><button className="st-minus" aria-label="Take a point off us" onClick={() => state.us && add([{ skill: 'adj', result: 'us' }])}>−</button><div className="st-sc">{state.us}</div></div></div>
      <div style={{ textAlign: 'center' }}><div className="st-scl">{social ? 'Game' : 'Set'} {state.set}</div>{!social && !fixedRot && <div style={{ fontSize: 20, fontWeight: 800, color: '#0d1b5e', marginTop: 6 }}>S{state.S || '?'}</div>}</div>
      <div style={{ textAlign: 'center' }}><div className="st-scl">{social ? (state.vs || 'Them') : (sess.title || 'Them').slice(0, 10)}{state.serving === 'them' && <span className="st-srv" />}</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}><div className="st-sc">{state.them}</div><button className="st-minus" aria-label="Take a point off them" onClick={() => state.them && add([{ skill: 'adj', result: 'them' }])}>−</button></div></div>
    </div>

    {panel === 'sub' && (
      <div className="card" style={{ padding: 14 }}>
        <div style={{ fontWeight: 700, marginBottom: 8 }}>{subOut ? `${nm(subOut)} out. Who comes in?` : 'Tap the player coming off on the court below'}</div>
        {subOut && <div className="st-chips">{players.filter(n => !state.lineup.includes(n) && n !== state.libero).map(n => <button key={n} className="st-chip" onClick={() => { add([{ skill: 'sub', data: { out: subOut, in: n } }]); setPanel(null); setSubOut(null); }}>{tags[n] ? `${tags[n]} · ${first(n)}` : n}</button>)}</div>}
        {subOut && social && others.length > 0 && <>
          <div className="lsub" style={{ margin: '0 0 6px', fontSize: 13 }}>From another team tonight:</div>
          <div className="st-chips">{others.map(n => <button key={n} className="st-chip teal" onClick={() => { useTeams ? moveToTeam(n, state.team) : addPlayer(n); add([{ skill: 'sub', data: { out: subOut, in: n } }]); setPanel(null); setSubOut(null); }}>{n}</button>)}</div>
        </>}
        {subOut && social && <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
          <input className="inp" value={nick} onChange={e => setNick(e.target.value)} placeholder="Someone who didn't sign up" />
          <button className="btn-outline" onClick={() => { const n = nick.trim(); if (n) (useTeams ? moveToTeam(n, state.team) : addPlayer(n)); setNick(''); }}>Add</button>
        </div>}
        <button className="btn-outline" style={{ width: '100%' }} onClick={() => { setPanel(null); setSubOut(null); }}>Cancel</button>
      </div>
    )}
    {panel === 'tags' && <TagsPanel players={players} tags={tags} save={async tg => { await saveTags(tg); setPanel(null); }} close={() => setPanel(null)} />}
    {panel === 'libero' && <LiberoPanel state={state} players={players} done={d => { if (d) add([{ skill: 'libero', data: d }]); setPanel(null); }} />}

    {!panel && <div className="st-acts">
      {!social && <div className="n-sel" style={{ marginBottom: 6 }}>
        <button className={`n-btn${quick ? ' on' : ''}`} onClick={() => setMode(true)}>Quick</button>
        <button className={`n-btn${!quick ? ' on' : ''}`} onClick={() => setMode(false)}>Full</button>
      </div>}
      {rows.map(([key, label, opts]) => {
        const off = key === 'serve' && state.serving !== 'us';
        return <div key={key} className={`st-act${!social && opts.some(o => o[0] === state.next) ? ' guess' : ''}`}>
          <span className="st-actl">{label}</span>
          {opts.map(([sk, k, l, p]) => <button key={sk + k} className={`st-ab${p ? ` ${p}` : ''}${sel && sel.skill === sk && sel.res === k ? ' pick' : ''}`} style={off ? { opacity: .45 } : undefined} onClick={() => tapAction(sk, k)}>{l}</button>)}
        </div>;
      })}
      {quick && !social && <div className="lsub" style={{ fontSize: 12, margin: '4px 2px 0' }}>Quick: serves, passes and anything that ends the rally. Switch to Full to also log attacks in play and digs.</div>}
    </div>}
    </div><div className="st-right">

    {toast && !sel && panel !== 'sub'
      ? <div className="st-toast"><span style={{ flex: 1 }}>✓ <b>{toast.text}</b></span><button onClick={() => { undo(); setToast(null); }}>Undo</button></div>
      : <div className={`st-hint${sel ? ' on' : ''}`}>{panel === 'sub' ? 'Tap the player coming off' : sel ? <>{selLabel} → <b>now tap the player</b></> : 'Tap what happened, then who did it'}</div>}
    <div className={`st-court${sel ? ' wait' : ''}`}>
      <div className="st-net" />
      <div className="st-grid">
        {SPOTS.map(([z, c, r]) => {
          const { name: n, rot } = slots[z - 1];
          const lib = n && n === state.libero;
          return <button key={z} className={`st-spot${lib ? ' lib' : ''}`} style={{ gridColumn: c + 1, gridRow: r + 1 }} onClick={() => tapPlayer(n, rot)}>
            <span className="st-dot">{n ? label(n) : ''}{n && n === state.setter && <span className="st-badge s">S</span>}{rot === 1 && state.serving === 'us' && <span className="st-badge">SERVE</span>}
              {!order && !fixedRot && <span className="st-rot">{rot}</span>}</span>
            <span className="st-nm">{nm(n)}{!social && roleOf(n) && <span className="st-role"> {ROLE_SHORT[roleOf(n)] || ''}</span>}</span>
          </button>;
        })}
      </div>
    </div>
    <div className="st-rotbar">
      <button className="st-mb" onClick={() => add([{ skill: 'rot', result: '-1' }])}>↺ Back</button>
      {social || fixedRot
        ? <div className="lsub" style={{ flex: 1, textAlign: 'center', fontSize: 13, margin: 0 }}>{state.queue.length ? `Next in: ${state.queue.slice(0, 2).map(nm).join(', ')}` : state.setter ? `${nm(state.setter)} stays as setter` : ''}</div>
        : <button className="st-mb" style={{ flex: 1 }} onClick={() => setOrder(o => !o)}>{order ? 'Show playing positions' : 'Show rotation order'}</button>}
      <button className="st-mb on" onClick={() => add([{ skill: 'rot', result: '1' }])}>Rotate ↻</button>
    </div>
    <div className="st-pts">
      <button className="st-pb" style={{ background: '#e8f7ee', color: '#1f9d55' }} onClick={() => add([{ skill: 'point', result: 'us' }])}>+1 Us<div style={{ fontSize: 11, fontWeight: 600 }}>their error</div></button>
      <button className="st-pb" style={{ background: '#fdecec', color: '#e5383b' }} onClick={() => add([{ skill: 'point', result: 'them' }])}>+1 Them<div style={{ fontSize: 11, fontWeight: 600 }}>their point</div></button>
      <button className="st-pb" style={{ background: 'rgba(118,118,128,.12)', color: '#3a3a3c' }} onClick={undo}>Undo</button>
    </div>
    <div className="st-more">
      <button className="st-mb" onClick={() => { setSel(null); setPanel('sub'); }}>Sub</button>
      {!social && <button className="st-mb" onClick={() => setPanel('libero')}>Libero</button>}
      {social && <button className="st-mb" onClick={() => setPanel('tags')}>Notes</button>}
      <button className="st-mb" style={{ color: '#0d1b5e' }} onClick={() => { if (confirm(`End ${social ? 'game' : 'set'} ${state.set} at ${state.us}–${state.them}?`)) add([{ skill: 'endset' }]); }}>End {social ? 'game' : 'set'}</button>
    </div>
    <div className="st-feed">
      {recent.map(t => <div key={t.id}><b style={{ color: '#1c1c1e' }}>{nm(t.player)}</b> · {SKILL[t.skill]?.label || t.skill} · {(SKILL[t.skill]?.results.find(r => r[0] === t.result) || [])[1] || t.result}{t.won ? ` → point ${t.won === 'us' ? 'us' : 'them'}` : ''}</div>)}
    </div>
    </div></div>
  </>);
}

// Notes for players whose name we don't remember: the note shows on the court, stats stay under the name
function TagsPanel({ players, tags, save, close }) {
  const [tg, setTg] = useState({ ...tags });
  const [busy, setBusy] = useState(false);
  return <div className="card" style={{ padding: 14 }}>
    <div style={{ fontWeight: 700 }}>Notes</div>
    <div className="lsub" style={{ marginTop: 2, marginBottom: 10, fontSize: 13 }}>Can't remember a name? Write something like “red shirt”. That shows on the court instead of the name, and the stats are still saved under the real name.</div>
    {players.map(n => (
      <div key={n} style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
        <span style={{ width: 110, fontWeight: 600, fontSize: 14, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{n}</span>
        <input className="inp" style={{ flex: 1, minHeight: 40 }} value={tg[n] || ''} onChange={e => setTg({ ...tg, [n]: e.target.value })} placeholder="e.g. red shirt" />
      </div>))}
    <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
      <button className="btn-outline" style={{ flex: 1 }} onClick={close}>Cancel</button>
      <button className="btn-primary" style={{ flex: 2 }} disabled={busy} onClick={async () => { setBusy(true); await save(Object.fromEntries(Object.entries(tg).map(([k, v]) => [k, String(v || '').trim()]).filter(([, v]) => v))); setBusy(false); }}>{busy ? 'Saving…' : 'Save notes'}</button>
    </div>
  </div>;
}

function LiberoPanel({ state, players, done }) {
  const [lib, setLib] = useState(state.libero);
  const [forW, setForW] = useState(state.liberoFor);
  return (
    <div className="card" style={{ padding: 14 }}>
      <div style={{ fontWeight: 700, marginBottom: 8 }}>Libero</div>
      <div className="st-chips">
        <button className={`st-chip teal${!lib ? ' on' : ''}`} onClick={() => setLib('')}>None</button>
        {players.filter(n => !state.lineup.includes(n)).map(n => <button key={n} className={`st-chip teal${lib === n ? ' on' : ''}`} onClick={() => setLib(n)}>{first(n)}</button>)}
      </div>
      {lib && <><div className="lsub" style={{ marginBottom: 6 }}>Comes in for, in the back row:</div>
        <div className="st-chips">{state.lineup.map(n => <button key={n} className={`st-chip teal${forW.includes(n) ? ' on' : ''}`} onClick={() => setForW(f => (f.includes(n) ? f.filter(x => x !== n) : [...f, n]))}>{first(n)}</button>)}</div></>}
      <div style={{ display: 'flex', gap: 8 }}>
        <button className="btn-outline" style={{ flex: 1 }} onClick={() => done(null)}>Cancel</button>
        <button className="btn-primary" style={{ flex: 2 }} onClick={() => done({ libero: lib, liberoFor: lib ? forW : [] })}>Save</button>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// Hitting lines: one drill, three jobs. The libero's taps count as Digging, the setter's as Setting,
// everyone else's as Attacking (marked as coming from hitting lines).
const HL = 'Hitting lines';
const HL_SKILL = { libero: 'Digging', setter: 'Setting', hitter: 'Attacking' };
const fromHL = e => { try { return JSON.parse(e.data || '{}').from === HL; } catch { return false; } };

function Drills({ sess, events, players, pos, wrap, Back, add, undo, sync }) {
  const used = [...new Set(events.filter(e => e.skill.startsWith('drill:') && !fromHL(e)).map(e => e.skill.slice(6)))];
  const [drill, setDrill] = useState(events.some(fromHL) ? HL : used[used.length - 1] || DRILLS[0]);
  const [custom, setCustom] = useState('');
  const { taps } = useMemo(() => replay(events), [events]);
  // Who is libero / setter in hitting lines, remembered for this practice on this phone
  const hlKey = 'ovc-hl-' + sess.id;
  const [roles, setRolesState] = useState(() => {
    try { const r = JSON.parse(localStorage.getItem(hlKey) || 'null'); if (r) return r; } catch {}
    return { libero: players.find(n => pos?.get(n)?.position === 'Libero') || '', setter: players.find(n => pos?.get(n)?.position === 'Setter') || '' };
  });
  const setRoles = r => { setRolesState(r); try { localStorage.setItem(hlKey, JSON.stringify(r)); } catch {} };
  const hl = drill === HL;
  const jobOf = n => (n === roles.libero ? 'libero' : n === roles.setter ? 'setter' : 'hitter');
  const skillFor = n => 'drill:' + (hl ? HL_SKILL[jobOf(n)] : drill);
  const count = n => { const sk = skillFor(n); const t = taps.filter(e => e.player === n && e.skill === sk && (!hl || fromHL(e))); const made = t.filter(e => e.result === 'made').length, ok = t.filter(e => e.result === 'ok').length;
    return t.length ? { made, ok, miss: t.length - made - ok, tries: t.length, score: Math.round((made + ok / 2) / t.length * 100) } : null; };
  const tapDrill = (n, result) => add([{ player: n, skill: skillFor(n), result, ...(hl ? { data: { from: HL } } : {}) }]);
  const names = [...new Set([HL, ...DRILLS, ...used])];
  const pick = (job, n) => setRoles({ ...roles, [job]: roles[job] === n ? '' : n, ...(roles[job === 'libero' ? 'setter' : 'libero'] === n ? { [job === 'libero' ? 'setter' : 'libero']: '' } : {}) });
  return wrap(<>
    <div style={{ display: 'flex', alignItems: 'center' }}><Back to="practice" extra={{ id: sess.id }} text="Practice" /><div className="st-sync" style={{ flex: 1 }}>{sync}</div></div>
    <div style={{ padding: '4px 4px 10px' }}><div className="ltitle">Drills</div><div className="lsub">Tap for every try: ✓ good, – okay, ✗ missed. – counts as half in the %.</div></div>
    <div className="st-chips">{names.map(d => <button key={d} className={`st-chip${drill === d ? ' on' : ''}`} onClick={() => setDrill(d)}>{d}</button>)}</div>
    <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
      <input className="inp" placeholder="Other drill name" value={custom} onChange={e => setCustom(e.target.value)} />
      <button className="btn-outline" onClick={() => { const d = custom.trim().slice(0, 40); if (d) { setDrill(d); setCustom(''); } }}>Use</button>
    </div>
    {hl && <div className="card" style={{ padding: 12, marginBottom: 12 }}>
      <div className="st-h" style={{ marginTop: 0 }}>Libero · counts as digging</div>
      <div className="st-chips">{players.map(n => <button key={n} className={`st-chip teal${roles.libero === n ? ' on' : ''}`} onClick={() => pick('libero', n)}>{first(n)}</button>)}</div>
      <div className="st-h">Setter · counts as setting</div>
      <div className="st-chips" style={{ marginBottom: 4 }}>{players.map(n => <button key={n} className={`st-chip${roles.setter === n ? ' on' : ''}`} onClick={() => pick('setter', n)}>{first(n)}</button>)}</div>
      <div className="lsub" style={{ fontSize: 13 }}>Everyone else is hitting: counts as attacking.</div>
    </div>}
    {(hl ? [...players].sort((a, b) => ['libero', 'setter', 'hitter'].indexOf(jobOf(a)) - ['libero', 'setter', 'hitter'].indexOf(jobOf(b))) : players).map(n => {
      const c = count(n);
      const job = hl ? { libero: 'Digging', setter: 'Setting', hitter: 'Attacking' }[jobOf(n)] : '';
      return <div key={n} className="st-drill">
        <div style={{ flex: 1, minWidth: 0 }}><div style={{ fontWeight: 700 }}>{n}{job && <span className={`st-job ${jobOf(n)}`}>{job}</span>}</div><div className="lsub">{c ? drillLine(c) : 'No tries yet'}</div></div>
        <button className="st-dbtn" style={{ background: '#e5383b' }} onClick={() => tapDrill(n, 'miss')}>✗</button>
        <button className="st-dbtn" style={{ background: '#f5b700', color: '#4a3500' }} onClick={() => tapDrill(n, 'ok')}>–</button>
        <button className="st-dbtn" style={{ background: '#1f9d55' }} onClick={() => tapDrill(n, 'made')}>✓</button>
      </div>;
    })}
    <button className="btn-outline" style={{ width: '100%', marginTop: 6 }} onClick={undo}>Undo last tap</button>
  </>);
}

// ═══════════════════════════════════════════════════════════════
function RotationChart({ rows }) {
  const has = rows.some(r => r.rallies);
  if (!has) return <div className="lsub" style={{ padding: '0 4px' }}>No rallies recorded yet.</div>;
  const worst = rows.filter(r => r.receive >= 3).sort((a, b) => (a.sideout ?? 100) - (b.sideout ?? 100))[0];
  return (
    <div className="card" style={{ padding: 14 }}>
      <div style={{ display: 'flex', gap: 14, fontSize: 12, fontWeight: 700, color: '#6e6e73', marginBottom: 8 }}>
        <span><i style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 3, background: '#0d1b5e', marginRight: 5 }} />Side-out % (they serve)</span>
        <span><i style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 3, background: '#14b8a6', marginRight: 5 }} />Break % (we serve)</span>
      </div>
      {rows.map(r => (
        <div key={r.S} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '7px 0', borderTop: '.5px solid #eee' }}>
          <div style={{ width: 34, fontWeight: 800, fontSize: 17, color: worst?.S === r.S ? '#e5383b' : '#0d1b5e' }}>S{r.S}</div>
          <div style={{ flex: 1 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}><div className="st-bar"><i style={{ width: `${r.sideout ?? 0}%`, background: '#0d1b5e' }} /></div><span style={{ width: 40, fontSize: 13, fontWeight: 700, textAlign: 'right' }}>{pctTxt(r.sideout)}</span></div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 4 }}><div className="st-bar"><i style={{ width: `${r.breakPct ?? 0}%`, background: '#14b8a6' }} /></div><span style={{ width: 40, fontSize: 13, fontWeight: 700, textAlign: 'right' }}>{pctTxt(r.breakPct)}</span></div>
          </div>
          <div style={{ width: 62, textAlign: 'right', fontSize: 13 }}><b style={{ color: r.won >= r.lost ? '#1f9d55' : '#e5383b' }}>{r.won}–{r.lost}</b><div className="lsub" style={{ fontSize: 12, marginTop: 0 }}>hit {hitPct(r.hit)}</div></div>
        </div>
      ))}
      {worst && <div className="lsub" style={{ marginTop: 8 }}>Weakest side-out: <b style={{ color: '#e5383b' }}>S{worst.S}</b> ({pctTxt(worst.sideout)} from {worst.receive} serves received).</div>}
    </div>
  );
}

// Where our points came from, and how we gave points away
// Social games are just for fun: only the highlights and errors
// Each row: [id, label, [[skill, result, button text, who gets the point]]]
const SOCIAL_ACTS = [
  ['serve', 'Serve', [['serve', 'ace', 'Ace', 'us'], ['serve', 'error', 'Error', 'them']]],
  ['attack', 'Attack', [['attack', 'kill', 'Kill', 'us'], ['attack', 'error', 'Error', 'them']]],
  ['block', 'Block', [['block', 'stuff', 'Block', 'us']]],
  ['dig', 'Dig', [['dig', 'dig', 'Dig', '']]],
];
// Ladies team: five rows. Quick mode leaves out the touches that don't end a rally (attack in play, dig).
const LADIES_ACTS = [
  ['serve', 'Serve', [['serve', 'ace', 'Ace', 'us'], ['serve', 'in', 'In', ''], ['serve', 'error', 'Error', 'them']]],
  ['pass', 'Pass', [['pass', '3', '3', ''], ['pass', '2', '2', ''], ['pass', '1', '1', ''], ['pass', '0', 'Aced', 'them']]],
  ['attack', 'Attack', [['attack', 'kill', 'Kill', 'us'], ['attack', 'play', 'In play', '', 'full'], ['attack', 'blocked', 'Blocked', 'them'], ['attack', 'error', 'Error', 'them']]],
  ['bd', 'Block Dig', [['block', 'stuff', 'Stuff', 'us'], ['dig', 'dig', 'Dig', '', 'full'], ['dig', 'point', 'Dig point', 'us']]],
  ['fault', 'Error', [['fault', 'error', 'Error · net, lift, double, bad set', 'them']]],
];
function SocialTable({ rows, onPick }) {
  return (
    <div className="card" style={{ padding: '6px 10px', overflowX: 'auto' }}>
      <table className="st-tbl">
        <thead><tr><th>Player</th><th>Points</th><th>Aces</th><th>Kills</th><th>Blocks</th><th>Digs</th><th>Errors</th></tr></thead>
        <tbody>{rows.map(s => (
          <tr key={s.name} onClick={() => onPick?.(s.name)} style={{ cursor: onPick ? 'pointer' : 'default' }}>
            <td style={{ fontWeight: 600 }}>{s.name}</td>
            <td style={{ fontWeight: 800 }}>{s.points || '–'}</td>
            <td>{s.serve.aces || '–'}</td><td>{s.attack.kills || '–'}</td><td>{s.block.stuffs || '–'}</td><td>{s.dig.digs || '–'}</td>
            <td style={{ color: s.errors ? '#e5383b' : undefined }}>{s.errors || '–'}</td>
          </tr>))}
        </tbody>
      </table>
    </div>
  );
}

const WON = [['Their errors', r => r.skill === 'point', '#6366f1'], ['Attack', r => r.skill === 'attack', '#1f9d55'], ['Block', r => r.skill === 'block', '#a855f7'], ['Ace', r => r.skill === 'serve', '#f5b700'], ['Dig over for a point', r => r.skill === 'dig', '#0a9e91']];
const LOST = [['Their good play', r => r.skill === 'point', '#e5383b'], ['Attack errors', r => r.skill === 'attack', '#f97316'], ['Serve errors', r => r.skill === 'serve', '#f5b700'], ['Aced on serve receive', r => r.skill === 'pass', '#a855f7'], ['Other errors', r => !['point', 'attack', 'serve', 'pass'].includes(r.skill), '#8e8e93']];
function PointsCard({ rallies }) {
  const block = (title, list, defs) => {
    const total = list.length;
    const rows = defs.map(([l, f, c]) => ({ l, c, n: list.filter(f).length })).filter(r => r.n);
    return (
      <div style={{ marginBottom: 14 }}>
        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 8 }}>
          <div style={{ fontWeight: 700 }}>{title}</div><div style={{ fontSize: 22, fontWeight: 800 }}>{total}</div>
        </div>
        {total > 0 && <div style={{ display: 'flex', height: 12, borderRadius: 6, overflow: 'hidden', marginBottom: 8, gap: 2 }}>
          {rows.map(r => <i key={r.l} style={{ flex: r.n, background: r.c }} />)}
        </div>}
        {rows.map(r => (
          <div key={r.l} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '3px 0', fontSize: 15 }}>
            <i style={{ width: 10, height: 10, borderRadius: 5, background: r.c, flexShrink: 0 }} />
            <span style={{ flex: 1 }}>{r.l}</span>
            <b>{r.n}</b><span className="lsub" style={{ width: 42, textAlign: 'right', marginTop: 0 }}>{Math.round(r.n / total * 100)}%</span>
          </div>))}
        {!total && <div className="lsub">None yet.</div>}
      </div>
    );
  };
  if (!rallies.length) return <div className="lsub" style={{ padding: '0 4px' }}>No points recorded yet.</div>;
  const won = rallies.filter(r => r.won === 'us'), lost = rallies.filter(r => r.won === 'them');
  const ours = won.filter(r => r.skill !== 'point').length;
  return (
    <div className="card" style={{ padding: 14 }}>
      {block('Points we won', won, WON)}
      {block('Points we gave away', lost, LOST)}
      <div className="lsub" style={{ marginTop: 0 }}>{won.length ? `${Math.round(ours / won.length * 100)}% of our points we earned ourselves; the rest were the other team's mistakes.` : ''}</div>
    </div>
  );
}

function PlayerTable({ rows, onPick }) {
  return (
    <div className="card" style={{ padding: '6px 10px', overflowX: 'auto' }}>
      <table className="st-tbl">
        <thead><tr><th>Player</th><th>Pts</th><th>+/–</th><th>Serve</th><th>Pass</th><th>Attack</th><th>Hit %</th><th>Blk</th><th>Dig</th><th>Ast</th></tr></thead>
        <tbody>{rows.map(s => (
          <tr key={s.name} onClick={() => onPick?.(s.name)} style={{ cursor: onPick ? 'pointer' : 'default' }}>
            <td style={{ fontWeight: 600 }}>{first(s.name)}</td>
            <td>{s.points}</td>
            <td style={{ color: s.plusMinus > 0 ? '#1f9d55' : s.plusMinus < 0 ? '#e5383b' : undefined, fontWeight: 600 }}>{s.rallies ? (s.plusMinus > 0 ? '+' : '') + s.plusMinus : '–'}</td>
            <td>{s.serve.tries ? `${s.serve.tries - s.serve.errors}/${s.serve.tries}${s.serve.aces ? ` · ${s.serve.aces}A` : ''}` : '–'}</td>
            <td>{s.pass.tries ? `${s.pass.avg.toFixed(2)} (${s.pass.tries})` : '–'}</td>
            <td>{s.attack.tries ? `${s.attack.kills}-${s.attack.errors}/${s.attack.tries}` : '–'}</td>
            <td>{s.attack.tries ? hitPct(s.attack.pct) : '–'}</td>
            <td>{s.block.stuffs || s.block.touches ? `${s.block.stuffs}${s.block.touches ? `+${s.block.touches}t` : ''}` : '–'}</td>
            <td>{s.dig.digs || '–'}</td>
            <td>{s.set.assists || '–'}</td>
          </tr>))}
        </tbody>
      </table>
      <div className="lsub" style={{ fontSize: 12, padding: '6px 2px' }}>Serve = in/tries · Pass = average 0–3 · Attack = kills-errors/tries · t = block touches</div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
function Report({ sess, events, players, pos, isAdmin, wrap, Back, go, reopen, remove, social, known = [], delSet, rename }) {
  const { state, rallies, taps } = useMemo(() => replay(events), [events]);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState({});
  const [edit, setEdit] = useState(null);         // { from, to } while changing a name
  const [busy, setBusy] = useState(false);
  const setWord = social || sess.kind === 'Practice' ? 'Game' : 'Set';
  const nicks = social ? players.filter(n => !known.some(p => p.name === n && !p.nick)) : [];
  const suggest = edit && edit.to.trim().length >= 2 ? known.filter(p => !p.nick && p.name.toLowerCase().includes(edit.to.trim().toLowerCase())).slice(0, 6) : [];
  const names = [...new Set([...players, ...taps.map(t => t.player).filter(Boolean)])];
  const stats = names.map(n => playerStats(taps, rallies, n)).filter(s => s.total || s.rallies).sort((a, b) => b.points - a.points || b.plusMinus - a.plusMinus);
  const sets = [...state.sets, ...(state.started ? [{ set: state.set, us: state.us, them: state.them, team: state.team, vs: state.vs, live: true }] : [])];
  const drills = {};
  for (const s of stats) for (const [d, v] of Object.entries(s.drills)) { drills[d] = drills[d] || []; drills[d].push({ name: s.name, ...v }); }
  const info = { ...sess, dateLabel: fmt(sess.date) };
  return wrap(<>
    <Back />
    <div style={{ padding: '4px 4px 12px' }}>
      <div className="ltitle">{titleOf(sess)}</div>
      <div className="lsub">{fmt(sess.date)}{sets.length ? ` · ${sets.map(x => `${x.us}–${x.them}${x.live ? ' (live)' : ''}`).join(', ')}` : ''}</div>
    </div>
    {sending ? (
      <>
        <div className="st-h">Send each player her stats</div>
        {stats.map(s => {
          const text = playerReport(s, info); const phone = pos.get(s.name)?.phone;
          if (!text) return null;
          return <div key={s.name} className="card" style={{ padding: 12, marginBottom: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <div style={{ flex: 1, fontWeight: 700 }}>{s.name}</div>
              <button className="btn-outline" style={{ minHeight: 38 }} onClick={() => { navigator.clipboard?.writeText(text); setSent(x => ({ ...x, [s.name]: 'copied' })); }}>{sent[s.name] === 'copied' ? 'Copied' : 'Copy'}</button>
              {phone && <a className="btn-primary" style={{ width: 'auto', minHeight: 38, padding: '0 14px', background: sent[s.name] === 'sent' ? '#8e8e93' : '#1f9d55' }} href={waLink(phone, text)} target="_blank" rel="noreferrer" onClick={() => setSent(x => ({ ...x, [s.name]: 'sent' }))}>{sent[s.name] === 'sent' ? 'Sent' : 'Send'}</a>}
            </div>
            <div className="lsub" style={{ whiteSpace: 'pre-line', fontSize: 13, marginTop: 6 }}>{text}</div>
          </div>;
        })}
        <button className="btn-outline" style={{ width: '100%' }} onClick={() => setSending(false)}>Back to the stats</button>
      </>
    ) : (<>
      {stats.length > 0 && <button className="btn-primary" style={{ background: '#1f9d55', marginBottom: 4 }} onClick={() => setSending(true)}><Icon n="chat" size={18} />Send players their stats</button>}
      {!social && rallies.length > 0 && <><div className="st-h">Where the points came from</div><PointsCard rallies={rallies} /></>}
      {!social && (sess.kind === 'Match' || rallies.some(r => r.S)) && <><div className="st-h">Rotations</div><RotationChart rows={rotationStats(rallies, taps)} /></>}
      <div className="st-h">Players</div>
      {stats.length ? (social ? <SocialTable rows={stats.filter(s => s.total)} onPick={n => go('player', { player: n })} /> : <PlayerTable rows={stats} onPick={n => go('player', { player: n })} />) : <div className="lsub" style={{ padding: '0 4px' }}>No stats yet.</div>}
      {Object.keys(drills).length > 0 && <>
        <div className="st-h">Drills</div>
        {Object.entries(drills).map(([d, rows]) => (
          <div key={d} className="card" style={{ padding: 14 }}>
            <div style={{ fontWeight: 700, marginBottom: 6 }}>{d}</div>
            {rows.sort((a, b) => b.score - a.score).map(r => (
              <div key={r.name} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '4px 0' }}>
                <span style={{ width: 80, fontWeight: 600 }}>{first(r.name)}</span>
                <div className="st-bar"><i style={{ width: `${r.score}%`, background: '#1f9d55' }} /></div>
                <span style={{ width: 120, textAlign: 'right', fontSize: 13 }}>{drillLine(r)}</span>
              </div>))}
          </div>))}
      </>}
      {sets.length > 0 && <>
        <div className="st-h">{setWord}s</div>
        <div className="card" style={{ padding: '4px 14px' }}>
          {sets.map((x, i) => (
            <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 0', borderBottom: i < sets.length - 1 ? '.5px solid #e5e5ea' : 'none' }}>
              <span style={{ flex: 1, fontWeight: 600 }}>{setWord} {i + 1}{x.team ? <span style={{ fontWeight: 500, color: '#6e6e73' }}> · {x.team}{x.vs ? ` vs ${x.vs}` : ''}</span> : ''}</span>
              <span style={{ fontWeight: 800 }}>{x.us}–{x.them}{x.live ? ' (live)' : ''}</span>
              <button className="st-mb" style={{ color: '#e5383b' }} disabled={busy} onClick={async () => { if (!confirm(`Delete ${setWord.toLowerCase()} ${i + 1} (${x.us}–${x.them}) and all its stats?`)) return; setBusy(true); await delSet(i + 1); setBusy(false); }}>Delete</button>
            </div>))}
        </div>
      </>}
      {nicks.length > 0 && <>
        <div className="st-h">Names</div>
        <div className="card" style={{ padding: 14 }}>
          <div className="lsub" style={{ marginTop: 0, marginBottom: 8, fontSize: 13 }}>Found out who someone is? Change the nickname to their real name.</div>
          {edit ? <>
            <div style={{ fontWeight: 700, marginBottom: 6 }}>{edit.from} is really…</div>
            <input className="inp" autoFocus value={edit.to} onChange={e => setEdit({ ...edit, to: e.target.value })} placeholder="Their name" />
            {suggest.length > 0 && <div className="st-chips" style={{ marginTop: 8 }}>{suggest.map(p => <button key={p.name} className="st-chip" onClick={() => setEdit({ ...edit, to: p.name })}>{p.name}</button>)}</div>}
            <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
              <button className="btn-outline" style={{ flex: 1 }} onClick={() => setEdit(null)}>Cancel</button>
              <button className="btn-primary" style={{ flex: 2 }} disabled={busy || !edit.to.trim() || edit.to.trim() === edit.from} onClick={async () => { setBusy(true); await rename(edit.from, edit.to.trim()); setBusy(false); setEdit(null); }}>{busy ? 'Saving…' : 'Save'}</button>
            </div>
          </> : <div className="st-chips" style={{ marginBottom: 0 }}>{nicks.map(n => <button key={n} className="st-chip" onClick={() => setEdit({ from: n, to: '' })}>{n} ✎</button>)}</div>}
        </div>
      </>}
      <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
        {sess.status === 'Done'
          ? <button className="btn-outline" style={{ flex: 1 }} onClick={reopen}>Continue recording</button>
          : <button className="btn-outline" style={{ flex: 1 }} onClick={() => go(sess.kind === 'Practice' ? 'practice' : 'court', { id: sess.id })}>Back to recording</button>}
        <button className="btn-outline" style={{ flex: 1, color: '#e5383b' }} onClick={remove}>Delete all</button>
      </div>
    </>)}
  </>);
}

// ═══════════════════════════════════════════════════════════════
function useAll(data, events, onlyMatches) {
  return useMemo(() => {
    const sessions = data.sessions.filter(s => !onlyMatches || s.kind === 'Match');
    let rallies = [], taps = [];
    for (const s of sessions) { const r = replay(events.filter(e => e.sessionId === s.id)); rallies = rallies.concat(r.rallies); taps = taps.concat(r.taps); }
    return { rallies, taps, sessions };
  }, [data, events, onlyMatches]);
}

function Analysis({ data, events, pos, wrap, Back, go }) {
  const [only, setOnly] = useState(false);
  const [tab, setTab] = useState('pts');
  const { rallies, taps } = useAll(data, events, only);
  const names = [...new Set([...data.players.map(p => p.name), ...taps.map(t => t.player).filter(Boolean)])];
  const stats = names.map(n => playerStats(taps, rallies, n)).filter(s => s.total || s.rallies);
  const lineups = lineupStats(rallies).filter(l => l.rallies >= 3);
  const byPos = {};
  for (const s of stats) { const p = pos.get(s.name)?.position || 'No position set'; (byPos[p] = byPos[p] || []).push(s); }
  const order = [...POSITIONS, 'No position set'].filter(p => byPos[p]);
  const keyLine = (p, s) => {
    const parts = [];
    if (p === 'Setter') parts.push(`${s.set.assists} assists`, s.serve.tries ? `serve ${s.serve.inPct}% in` : null);
    else if (p === 'Libero' || p === 'Defensive specialist') parts.push(s.pass.tries ? `pass ${s.pass.avg.toFixed(2)} (${s.pass.tries})` : null, `${s.dig.digs} digs`);
    else if (p === 'Middle') parts.push(s.attack.tries ? `hit ${hitPct(s.attack.pct)} (${s.attack.tries})` : null, `${s.block.stuffs} stuffs`);
    else parts.push(s.attack.tries ? `hit ${hitPct(s.attack.pct)} (${s.attack.tries})` : null, s.pass.tries ? `pass ${s.pass.avg.toFixed(2)}` : null, s.block.stuffs ? `${s.block.stuffs} stuffs` : null);
    return parts.filter(Boolean).join(' · ');
  };
  return wrap(<>
    <Back />
    <div style={{ padding: '4px 4px 10px' }}><div className="ltitle">Team analysis</div><div className="lsub">{rallies.length} rallies recorded</div></div>
    <div className="n-sel" style={{ marginBottom: 8 }}>
      <button className={`n-btn${!only ? ' on' : ''}`} onClick={() => setOnly(false)}>Matches + scrimmages</button>
      <button className={`n-btn${only ? ' on' : ''}`} onClick={() => setOnly(true)}>Matches only</button>
    </div>
    <div className="n-sel">
      {[['pts', 'Points'], ['rot', 'Rotations'], ['line', 'Lineups'], ['pos', 'Positions']].map(([k, l]) => <button key={k} className={`n-btn${tab === k ? ' on' : ''}`} onClick={() => setTab(k)}>{l}</button>)}
    </div>
    {tab === 'pts' && <PointsCard rallies={rallies} />}
    {tab === 'rot' && <RotationChart rows={rotationStats(rallies, taps)} />}
    {tab === 'line' && (lineups.length ? lineups.map((l, i) => (
      <div key={l.key} className="card" style={{ padding: 14, marginBottom: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <div style={{ flex: 1, fontWeight: 600, fontSize: 14 }}>{l.key.split(' (L: ')[0].split(' · ').map(first).join(', ')}{l.key.includes('(L: ') && <span style={{ color: '#0f766e' }}> · L {first(l.key.split('(L: ')[1].replace(')', ''))}</span>}</div>
          <div style={{ fontSize: 20, fontWeight: 800, color: l.plusMinus > 0 ? '#1f9d55' : l.plusMinus < 0 ? '#e5383b' : '#6e6e73' }}>{l.plusMinus > 0 ? '+' : ''}{l.plusMinus}</div>
        </div>
        <div className="lsub" style={{ fontSize: 13 }}>{l.won}–{l.lost} in {l.rallies} rallies · side-out {pctTxt(l.sideout)} · break {pctTxt(l.breakPct)}</div>
      </div>)) : <div className="lsub" style={{ padding: '0 4px' }}>Lineups show here once they have played a few rallies.</div>)}
    {tab === 'pos' && (order.length ? order.map(p => (
      <div key={p}>
        <div className="st-h">{p}</div>
        {byPos[p].sort((a, b) => b.plusMinus - a.plusMinus).map(s => (
          <button key={s.name} className="card" style={{ width: '100%', textAlign: 'left', padding: 12, marginBottom: 8, display: 'flex', alignItems: 'center', gap: 8 }} onClick={() => go('player', { player: s.name })}>
            <div style={{ flex: 1, minWidth: 0 }}><div style={{ fontWeight: 700 }}>{s.name}</div><div className="lsub" style={{ fontSize: 13 }}>{keyLine(p, s) || 'Not many touches yet'}</div></div>
            <div style={{ textAlign: 'right' }}><div style={{ fontWeight: 800, color: s.plusMinus > 0 ? '#1f9d55' : s.plusMinus < 0 ? '#e5383b' : '#6e6e73' }}>{s.rallies ? (s.plusMinus > 0 ? '+' : '') + s.plusMinus : '–'}</div><div className="lsub" style={{ fontSize: 12, marginTop: 0 }}>{s.points} pts</div></div>
          </button>))}
      </div>)) : <div className="lsub" style={{ padding: '0 4px' }}>No stats yet.</div>)}
    {tab === 'pos' && stats.length > 0 && <div className="lsub" style={{ padding: '4px 4px 0' }}>Set positions in the Team list. +/– = points won minus points lost while she was on the court.</div>}
  </>);
}

// Social games: everyone's numbers across all games
function SocialPlayers({ data, events, wrap, Back, go }) {
  const { rallies, taps, sessions } = useAll(data, events, false);
  const [q, setQ] = useState('');
  const names = [...new Set(taps.map(t => t.player).filter(Boolean))];
  const stats = names.map(n => playerStats(taps, rallies, n)).filter(s => s.total && (!q.trim() || s.name.toLowerCase().includes(q.trim().toLowerCase())))
    .sort((a, b) => b.points - a.points || b.plusMinus - a.plusMinus);
  return wrap(<>
    <Back />
    <div style={{ padding: '4px 4px 10px' }}><div className="ltitle">All players</div><div className="lsub">{sessions.length} game{sessions.length !== 1 ? 's' : ''} · {rallies.length} rallies</div></div>

    <input className="inp" style={{ margin: '12px 0' }} value={q} onChange={e => setQ(e.target.value)} placeholder="Find a player" />
    {stats.length ? <SocialTable rows={stats} onPick={n => go('player', { player: n })} /> : <div className="lsub" style={{ padding: '0 4px' }}>No stats yet.</div>}
  </>);
}

function PlayerPage({ name, data, events, pos, wrap, Back, go, social }) {
  const { rallies, taps } = useAll(data, events, false);
  const s = playerStats(taps, rallies, name);
  const byS = rotationStats(rallies.filter(r => r.court.includes(name)), taps.filter(t => t.player === name));
  const row = (l, v) => <div className="lt-line" style={{ display: 'flex', justifyContent: 'space-between', padding: '9px 0', borderBottom: '.5px solid #e5e5ea', fontSize: 15 }}><span>{l}</span><b>{v}</b></div>;
  return wrap(<>
    <Back to="analysis" text={social ? 'All players' : 'Team analysis'} />
    <div style={{ padding: '4px 4px 12px' }}><div className="ltitle">{name}</div><div className="lsub">{[pos.get(name)?.number && `#${pos.get(name).number}`, pos.get(name)?.position].filter(Boolean).join(' · ') || (social ? 'All social games' : 'All matches and practices')}</div></div>
    {social ? <div className="card" style={{ padding: '4px 14px' }}>
      {row('Points scored', s.points)}
      {row('Aces', s.serve.aces || '–')}
      {row('Kills', s.attack.kills || '–')}
      {row('Blocks', s.block.stuffs || '–')}
      {row('Digs', s.dig.digs || '–')}
      {row('Errors', s.errors || '–')}
    </div> :
    <div className="card" style={{ padding: '4px 14px' }}>
      {row('Points scored', s.points)}
      {row('Plus / minus on court', s.rallies ? `${s.plusMinus > 0 ? '+' : ''}${s.plusMinus} in ${s.rallies} rallies` : '–')}
      {row('Serving', s.serve.tries ? `${s.serve.inPct}% in · ${s.serve.aces} aces · ${s.serve.errors} errors` : '–')}
      {row('Passing', s.pass.tries ? `${s.pass.avg.toFixed(2)} avg · ${s.pass.perfect} perfect · ${s.pass.aced} aced` : '–')}
      {row('Attacking', s.attack.tries ? `${hitPct(s.attack.pct)} · ${s.attack.kills} K, ${s.attack.errors} E, ${s.attack.tries} att` : '–')}
      {row('Setting', s.set.assists || s.set.errors ? `${s.set.assists} assists · ${s.set.errors} errors` : '–')}
      {row('Blocking', s.block.stuffs || s.block.touches ? `${s.block.stuffs} stuffs · ${s.block.touches} touches` : '–')}
      {row('Digs', s.dig.digs ? `${s.dig.digs}${s.dig.points ? ` · ${s.dig.points} won the point` : ''}` : '–')}
      {Object.entries(s.drills).map(([d, v]) => row(`${d} drill`, drillLine(v)))}
    </div>}
    {!social && s.rallies > 0 && <><div className="st-h">Team when she is on court, by rotation</div><RotationChart rows={byS} /></>}
  </>);
}

// ═══════════════════════════════════════════════════════════════
function TeamList({ data, isAdmin, wrap, Back, save }) {
  const [edit, setEdit] = useState(null);
  const [busy, setBusy] = useState(false);
  const list = [...data.players].sort((a, b) => (a.active === 'N') - (b.active === 'N') || a.name.localeCompare(b.name));
  return wrap(<>
    <Back />
    <div style={{ padding: '4px 4px 12px' }}><div className="ltitle">Team list</div><div className="lsub">Shirt numbers and positions show on the court and in the analysis.</div></div>
    {isAdmin && <button className="btn-outline" style={{ width: '100%', marginBottom: 12 }} onClick={() => setEdit({ name: '', number: '', position: '', phone: '', active: 'Y', isNew: true })}>Add a player</button>}
    {edit && (
      <div className="card" style={{ padding: 14 }}>
        {[['name', 'Name'], ['number', 'Shirt number'], ['phone', 'WhatsApp (for her stats)']].map(([k, l]) => <div key={k} className="fl" style={{ marginBottom: 8 }}><label>{l}</label><input className="inp" value={edit[k]} inputMode={k === 'number' ? 'numeric' : k === 'phone' ? 'tel' : undefined} onChange={e => setEdit({ ...edit, [k]: e.target.value })} /></div>)}
        <div className="lbl">Position</div>
        <div className="st-chips">{POSITIONS.map(p => <button key={p} className={`st-chip${edit.position === p ? ' on' : ''}`} onClick={() => setEdit({ ...edit, position: p })}>{p}</button>)}</div>
        <div className="st-chips"><button className={`st-chip${edit.active === 'N' ? ' on' : ''}`} onClick={() => setEdit({ ...edit, active: edit.active === 'N' ? 'Y' : 'N' })}>{edit.active === 'N' ? 'Not on the team now' : 'On the team'}</button></div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn-outline" style={{ flex: 1 }} onClick={() => setEdit(null)}>Cancel</button>
          <button className="btn-primary" style={{ flex: 2 }} disabled={busy || !edit.name.trim()} onClick={async () => { setBusy(true); if (await save({ ...edit, oldName: edit.isNew ? '' : edit.oldName })) setEdit(null); setBusy(false); }}>{busy ? 'Saving…' : 'Save'}</button>
        </div>
      </div>
    )}
    {list.map(p => (
      <button key={p.name} className="card" style={{ width: '100%', textAlign: 'left', padding: 12, marginBottom: 8, display: 'flex', alignItems: 'center', gap: 12, opacity: p.active === 'N' ? .5 : 1 }}
        onClick={() => isAdmin && setEdit({ ...p, oldName: p.name })}>
        <span className="st-dot" style={{ width: 44, height: 44, fontSize: 16, borderWidth: 2 }}>{p.number || first(p.name).slice(0, 2)}</span>
        <div style={{ flex: 1, minWidth: 0 }}><div style={{ fontWeight: 700 }}>{p.name}</div><div className="lsub" style={{ fontSize: 13 }}>{p.position || 'No position set'}{isAdmin && !p.phone ? ' · no WhatsApp' : ''}</div></div>
        {isAdmin && <Icon n="chevron" size={18} />}
      </button>
    ))}
  </>);
}


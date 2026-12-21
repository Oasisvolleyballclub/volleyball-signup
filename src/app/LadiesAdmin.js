'use client';
import Icon from './Icons';
import StatsAdmin from './StatsAdmin';
import { useState, useEffect, useMemo } from 'react';
import {
  PACKAGES, DEFAULT_RATE, packageValidUntil, packageType, addDays, weekday,
  nextTrainingDate, lastTrainingDate, TRAINING_DAYS, nameKey,
} from '@/lib/training';

const DAYS = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
const MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const fmt = iso => { if (!iso) return ''; const [y,m,d] = iso.split('-').map(Number); return `${d} ${MON[m-1]}`; };
const fmtY = iso => { if (!iso) return ''; const [y,m,d] = iso.split('-').map(Number); return `${d} ${MON[m-1]} ${y}`; };
const fmtDay = iso => iso ? `${DAYS[weekday(iso)]} ${fmt(iso)}` : '';
const aed = n => `${Math.round(Number(n)||0).toLocaleString('en-US')} AED`;
const METHODS = ['Aani', 'Bank transfer', 'Cash'];

const CSS = `
.lt-sub{display:flex;gap:2px;margin:10px 16px 0;padding:3px;background:rgba(118,118,128,.12);border-radius:12px;max-width:488px;}
@media(min-width:521px){.lt-sub{margin-left:auto;margin-right:auto;}}
.lt-sb{flex:1;min-height:38px;border:none;background:none;border-radius:9px;padding:6px 4px;font-size:15px;font-weight:600;color:#3a3a3c;transition:all .15s;}
.lt-sb.on{background:#fff;color:#1c1c1e;box-shadow:0 1px 3px rgba(0,0,0,.12),0 0 0 .5px rgba(0,0,0,.04);}
.lt-row{display:flex;align-items:center;gap:12px;background:#fff;border-radius:14px;min-height:64px;padding:12px 14px;margin-bottom:8px;transition:background .15s;}
.lt-row.on{background:#fff;}
.lt-chk{width:30px;height:30px;border-radius:50%;border:2px solid #c7c7cc;display:flex;align-items:center;justify-content:center;color:#fff;flex-shrink:0;background:#fff;transition:all .15s;padding:0;}
.lt-row.on .lt-chk{background:#1f9d55;border-color:#1f9d55;}
.lt-name{font-size:17px;font-weight:600;color:#1c1c1e;}
.lt-meta{font-size:14px;color:#6e6e73;margin-top:2px;}
.lt-mini{display:inline-flex;align-items:center;gap:4px;min-height:34px;border:none;background:rgba(118,118,128,.12);border-radius:17px;padding:0 12px;font-size:13px;font-weight:600;color:#3a3a3c;white-space:nowrap;}
.lt-mini.paid{background:#e8f7ee;color:#1f9d55;}
.lt-mini.owe{background:#fdecec;color:#e5383b;}
.lt-mini.trial{background:#ece7fd;color:#5b3cc4;}
.lt-stats{display:flex;gap:10px;margin-bottom:14px;}
.lt-stat{flex:1;background:#fff;border-radius:14px;padding:12px 8px;text-align:center;}
.lt-stat b{display:block;font-size:22px;font-weight:700;color:#1c1c1e;letter-spacing:-.02em;}
.lt-stat span{font-size:13px;color:#6e6e73;font-weight:500;}
.lt-bal{font-size:15px;font-weight:600;text-align:right;white-space:nowrap;}
.lt-line{display:flex;justify-content:space-between;gap:8px;font-size:15px;padding:10px 0;border-bottom:.5px solid #e5e5ea;}
.lt-line:last-child{border-bottom:none;}
.lt-x{background:none;border:none;color:#c7c7cc;padding:4px;display:inline-flex;}
.lt-x:hover{color:#e5383b;}
.lt-datebar{display:flex;align-items:center;gap:8px;margin-bottom:14px;}
.lt-arrow{border:none;background:#fff;border-radius:12px;width:50px;height:50px;color:#0d1b5e;flex-shrink:0;display:flex;align-items:center;justify-content:center;}
`;

function flagPills(p) {
  const out = [];
  if (p.flags.includes('owes')) out.push(<span key="o" className="pill-red">Owes {aed(p.balance)}</span>);
  if (p.flags.includes('low')) out.push(<span key="l" className="pill-amber">{p.sessionsLeft} left</span>);
  if (p.flags.includes('expiring')) out.push(<span key="e" className="pill-amber">Expires {fmt(p.activePackage?.validUntil)}</span>);
  if (p.flags.includes('no package')) out.push(<span key="n" className="pill-blue">No active package</span>);
  return out;
}

function planLine(p) {
  if (p.free) return 'Free (coach / sponsored)';
  if (p.activePackage) return `${p.sessionsLeft} session${p.sessionsLeft===1?'':'s'} left · until ${fmt(p.activePackage.validUntil)}`;
  return p.rate ? `Pay per session · ${p.rate} AED` : 'No package — pays per session';
}

export default function LadiesAdmin({ role }) {
  const isCoach = !String(role || '').split(',').includes('admin');
  const [sub, setSub] = useState('roll');
  const [state, setState] = useState(null);   // { raw, players, sessions, totals, today }
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState({});

  // roll call
  const [date, setDate] = useState(lastTrainingDate());
  const [newName, setNewName] = useState('');
  const [showAll, setShowAll] = useState(false);
  const [costEdit, setCostEdit] = useState(null);

  // players
  const [selPlayer, setSelPlayer] = useState(null);
  const [pFilter, setPFilter] = useState('active');
  const [edit, setEdit] = useState(null);

  // payments
  const blankPay = () => ({ player: '', what: '6', amount: PACKAGES[0].price, method: 'Aani', payDate: state?.today || '', start: '', notes: '' });
  const [pay, setPay] = useState(null);

  async function call(method, body) {
    const res = await fetch('/api/training', {
      method, headers: { 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });
    const d = await res.json().catch(() => ({ error: 'Bad response from server' }));
    if (!res.ok || d.error) throw new Error(d.error || `Error ${res.status}`);
    return d;
  }
  async function load() {
    setLoading(true); setErr('');
    try { setState(await call('GET')); } catch (e) { setErr(e.message); }
    setLoading(false);
  }
  async function act(key, body) {
    setBusy(b => ({ ...b, [key]: true })); setErr('');
    try { const d = await call('POST', body); setState(d); return true; }
    catch (e) { setErr(e.message); return false; }
    finally { setBusy(b => { const n = { ...b }; delete n[key]; return n; }); }
  }
  useEffect(() => { load(); }, []);
  useEffect(() => { if (state && !pay) setPay(blankPay()); }, [state]);

  const players = state?.players || [];
  const byKey = useMemo(() => new Map(players.map(p => [nameKey(p.name), p])), [players]);
  const sessionInfo = state?.sessions.find(s => s.date === date);
  const presentSet = useMemo(() => new Set((state?.raw.attendance || []).filter(a => a.date === date).map(a => nameKey(a.player))), [state, date]);
  const recFor = p => p.attended.find(a => a.date === date);

  const stepDate = dir => {
    let d = addDays(date, dir);
    for (let i = 0; i < 7 && !TRAINING_DAYS.includes(weekday(d)); i++) d = addDays(d, dir);
    setDate(d); setCostEdit(null);
  };

  if (loading && !state) return <div className="pad" style={{ textAlign: 'center', color: '#6e6e73', paddingTop: 40 }}>Loading ladies' training…</div>;
  if (!state) return <div className="pad"><div className="alert-err">{err || 'Could not load'}</div><button className="btn-outline" style={{ marginTop: 12 }} onClick={load}>Try again</button></div>;

  const needsImport = state.raw.players.length === 0;
  const view = isCoach && sub !== 'stats' ? 'roll' : sub;

  return (
    <div>
      <style>{CSS}</style>
      <div className="lt-sub">
        <button className={`lt-sb${sub==='roll'?' on':''}`} onClick={() => setSub('roll')}>Roll call</button>
        {!isCoach && <button className={`lt-sb${sub==='players'?' on':''}`} onClick={() => { setSub('players'); setSelPlayer(null); }}>Players</button>}
        {!isCoach && <button className={`lt-sb${sub==='pay'?' on':''}`} onClick={() => setSub('pay')}>Payments</button>}
        <button className={`lt-sb${sub==='stats'?' on':''}`} onClick={() => setSub('stats')}>Stats</button>
      </div>
      {sub === 'stats' && <StatsAdmin role={role} />}
      {sub !== 'stats' && <div className="pad">
        {err && <div className="alert-err" style={{ marginTop: 0, marginBottom: 12 }}>{err}</div>}

        {needsImport && isCoach && <div className="alert-info">The ladies' list hasn't been set up yet — ask Keri.</div>}
        {needsImport && !isCoach && <ImportCard onImport={data => act('import', { action: 'import', data })} busy={busy.import} />}

        {/* ═════ ROLL CALL ═════ */}
        {view === 'roll' && !needsImport && (() => {
          const cancelled = sessionInfo?.cancelled;
          const defaultCost = sessionInfo?.defaultCost ?? (({2:800,4:750})[weekday(date)] || 0);
          const costNow = sessionInfo?.costOverride !== undefined && sessionInfo?.costOverride !== '' ? Number(sessionInfo.costOverride) : defaultCost;
          const list = players.filter(p => !p.unknown && (p.active || presentSet.has(nameKey(p.name)) || showAll));
          const hereCount = presentSet.size;
          const saveSession = patch => act('sess', { action: 'set_session', date, status: sessionInfo?.status || '', costOverride: sessionInfo?.costOverride ?? '', notes: sessionInfo?.notes || '', ...patch });
          return (
            <>
              <div className="lt-datebar">
                <button className="lt-arrow" onClick={() => stepDate(-1)} aria-label="Previous session"><Icon n="back" size={22} /></button>
                <input className="inp" type="date" value={date} onChange={e => { if (e.target.value) { setDate(e.target.value); setCostEdit(null); } }} style={{ textAlign: 'center', fontWeight: 700 }} />
                <button className="lt-arrow" onClick={() => stepDate(1)} aria-label="Next session"><Icon n="chevron" size={22} /></button>
              </div>
              <div className="card" style={{ padding: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <div style={{ fontSize: 16, fontWeight: 700, color: '#0d1b5e' }}>{fmtDay(date)}</div>
                    <div style={{ fontSize: 14, color: '#6e6e73', marginTop: 2 }}>
                      {cancelled ? 'Cancelled — no sessions used' : isCoach ? `${hereCount} here` : `${hereCount} here · Court & coach ${aed(costNow)}`}
                    </div>
                  </div>
                  {busy.sess && <span style={{ fontSize: 13, color: '#6e6e73' }}>Saving…</span>}
                </div>
                {isCoach ? null : costEdit === null ? (
                  <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                    {!cancelled && <button className="btn-outline" onClick={() => setCostEdit(String(costNow))}>Change cost</button>}
                    <button className={cancelled ? 'btn-outline' : 'btn-danger'} onClick={() => {
                      if (!cancelled && hereCount > 0 && !confirm('Cancel this session? Attendance stays recorded but no sessions are used and no cost is counted.')) return;
                      saveSession({ status: cancelled ? '' : 'Cancelled' });
                    }}>{cancelled ? 'Un-cancel session' : 'Cancel session'}</button>
                  </div>
                ) : (
                  <div style={{ display: 'flex', gap: 8, marginTop: 10, alignItems: 'center' }}>
                    <input className="inp" type="number" inputMode="numeric" value={costEdit} onChange={e => setCostEdit(e.target.value)} style={{ width: 110 }} />
                    <button className="btn-outline" onClick={async () => { if (await saveSession({ costOverride: costEdit === '' || Number(costEdit) === defaultCost ? '' : Number(costEdit) })) setCostEdit(null); }}>Save</button>
                    <button className="btn-ghost" onClick={() => setCostEdit(null)}>Cancel</button>
                    <span style={{ fontSize: 12, color: '#8e8e93' }}>Usual: {defaultCost}</span>
                  </div>
                )}
              </div>

              <div className="sec">Tap who came</div>
              {list.map(p => {
                const k = nameKey(p.name);
                const here = presentSet.has(k);
                const rec = recFor(p);
                const isBusy = busy['a' + k] || busy['p' + k];
                const firstTime = p.attended.filter(a => a.date !== date).length === 0;
                return (
                  <div key={k} className={`lt-row${here ? ' on' : ''}`} style={{ opacity: isBusy ? .6 : 1 }}>
                    <button className="lt-chk" disabled={isBusy || cancelled}
                      onClick={() => act('a' + k, { action: 'set_attendance', date, player: p.name, present: !here })}>{here ? <Icon n="check" size={18} stroke={3} /> : null}</button>
                    <div style={{ flex: 1, minWidth: 0 }} onClick={() => !isBusy && !cancelled && act('a' + k, { action: 'set_attendance', date, player: p.name, present: !here })}>
                      <div className="lt-name">{p.name}{!p.active && <span style={{ fontSize: 12, color: '#8e8e93', fontWeight: 600 }}> · inactive</span>}</div>
                      <div className="lt-meta">
                        {planLine(p)}
                        {!isCoach && p.balance > 0 && <span style={{ color: '#e5383b', fontWeight: 700 }}> · owes {p.balance}</span>}
                        {!isCoach && p.balance < 0 && <span style={{ color: '#1f9d55', fontWeight: 700 }}> · credit {-p.balance}</span>}
                      </div>
                    </div>
                    {here && rec && rec.charge > 0 && !isCoach && (
                      <button className={`lt-mini${rec.paidOnNight ? ' paid' : ' owe'}`} disabled={isBusy}
                        onClick={() => act('p' + k, { action: 'set_session_paid', date, player: p.name, paid: !rec.paidOnNight, amount: rec.charge, method: 'Cash' })}>
                        {rec.paidOnNight ? `Paid ${rec.charge}` : `Unpaid ${rec.charge}`}
                      </button>
                    )}
                    {here && rec && (rec.trial || (firstTime && !p.free && (isCoach ? !rec.coveredBy : rec.charge > 0))) && (
                      <button className={`lt-mini${rec.trial ? ' trial' : ''}`} disabled={isBusy}
                        onClick={() => act('a' + k, { action: 'set_attendance', date, player: p.name, present: true, trial: !rec.trial })}>
                        {rec.trial ? 'Free trial' : 'Free trial?'}
                      </button>
                    )}
                  </div>
                );
              })}
              <button className="btn-ghost" onClick={() => setShowAll(v => !v)}>{showAll ? 'Hide inactive players' : 'Show inactive players too'}</button>

              <div className="sec sec-line">New player tonight</div>
              <div style={{ display: 'flex', gap: 8 }}>
                <input className="inp" placeholder="Name (add surname initial if needed)" value={newName} onChange={e => setNewName(e.target.value)} />
                <button className="btn-outline" disabled={!newName.trim() || busy.newp || cancelled} onClick={async () => {
                  const name = newName.trim();
                  if (byKey.has(nameKey(name))) { await act('newp', { action: 'set_attendance', date, player: byKey.get(nameKey(name)).name, present: true }); setNewName(''); return; }
                  if (await act('newp', { action: 'save_player', isNew: true, player: { name, active: true } })
                    && await act('newp', { action: 'set_attendance', date, player: name, present: true, trial: true })) setNewName('');
                }}>{busy.newp ? '…' : 'Add'}</button>
              </div>
              <div style={{ fontSize: 13, color: '#8e8e93', marginTop: 6 }}>New players are marked as a free first session — untick "Free trial" if they paid.</div>
            </>
          );
        })()}

        {/* ═════ PLAYERS ═════ */}
        {view === 'players' && !needsImport && !selPlayer && (() => {
          const t = state.totals;
          let list = players.filter(p => !p.unknown);
          if (pFilter === 'active') list = list.filter(p => p.active);
          if (pFilter === 'attention') list = list.filter(p => p.flags.length || p.balance !== 0);
          const unknown = players.filter(p => p.unknown && p.attended.length);
          return (
            <>
              <div className="lt-stats">
                <div className="lt-stat"><b style={{ color: '#e5383b' }}>{t.owed}</b><span>AED owed</span></div>
                <div className="lt-stat"><b style={{ color: '#1f9d55' }}>{t.credits}</b><span>AED credit</span></div>
                <div className="lt-stat"><b>{t.prepaidSessionsLeft}</b><span>Prepaid left</span></div>
              </div>
              <div style={{ display: 'flex', gap: 6, marginBottom: 12 }}>
                {[['active', 'Active'], ['attention', 'Needs attention'], ['all', 'Everyone']].map(([k, l]) =>
                  <button key={k} className={`lt-sb${pFilter === k ? ' on' : ''}`} onClick={() => setPFilter(k)}>{l}</button>)}
              </div>
              {list.map(p => (
                <div key={p.name} className="lt-row" style={{ cursor: 'pointer' }} onClick={() => { setSelPlayer(p.name); setEdit(null); }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="lt-name">{p.name}{!p.active && <span style={{ fontSize: 12, color: '#8e8e93', fontWeight: 600 }}> · inactive</span>}</div>
                    <div className="lt-meta">{planLine(p)} · {p.attended.length} sessions{p.lastSeen ? ` · last ${fmt(p.lastSeen)}` : ''}</div>
                    {(p.flags.length > 0) && <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginTop: 5 }}>{flagPills(p)}</div>}
                  </div>
                  <div className="lt-bal" style={{ color: p.balance > 0 ? '#e5383b' : p.balance < 0 ? '#1f9d55' : '#8e8e93' }}>
                    {p.balance > 0 ? `owes ${p.balance}` : p.balance < 0 ? `credit ${-p.balance}` : 'Settled'}
                  </div>
                </div>
              ))}
              {unknown.length > 0 && (
                <div className="alert-warn" style={{ marginTop: 12 }}>
                  Attendance or payments recorded for names not on the list: {unknown.map(u => u.name).join(', ')}. Add them as players (or fix the spelling in the sheet).
                </div>
              )}
              <div className="sec sec-line">Add a player</div>
              <PlayerForm busy={busy.save} onSave={p => act('save', { action: 'save_player', isNew: true, player: p })} />
            </>
          );
        })()}

        {view === 'players' && !needsImport && selPlayer && (() => {
          const p = players.find(x => x.name === selPlayer) || players.find(x => nameKey(x.name) === nameKey(selPlayer));
          if (!p) return <button className="btn-ghost" onClick={() => setSelPlayer(null)}>‹ Back</button>;
          const pays = [...p.payments].sort((a, b) => b.date.localeCompare(a.date));
          return (
            <>
              <button className="btn-ghost" onClick={() => setSelPlayer(null)} style={{ marginBottom: 8 }}>‹ All players</button>
              <div className="card card-navy">
                <div style={{ fontSize: 20, fontWeight: 700 }}>{p.name}</div>
                <div style={{ fontSize: 14, color: '#8e8e93', marginTop: 4 }}>{planLine(p)}</div>
                <div style={{ display: 'flex', gap: 16, marginTop: 12, fontSize: 14 }}>
                  <div><div style={{ color: '#8e8e93', fontSize: 12 }}>BALANCE</div><b style={{ fontSize: 18, color: p.balance > 0 ? '#fca5a5' : '#5eead4' }}>{p.balance > 0 ? `owes ${p.balance}` : p.balance < 0 ? `credit ${-p.balance}` : 'settled'}</b></div>
                  <div><div style={{ color: '#8e8e93', fontSize: 12 }}>SESSIONS</div><b style={{ fontSize: 18 }}>{p.attended.length}</b></div>
                  {p.credit > 0 && <div><div style={{ color: '#8e8e93', fontSize: 12 }}>HOSTED</div><b style={{ fontSize: 18 }}>{p.hostCredits.length}×</b></div>}
                </div>
                <div style={{ fontSize: 13, color: '#8e8e93', marginTop: 10 }}>
                  Charged {aed(p.charges)} − paid {aed(p.paid)}{p.credit ? ` − host credit ${aed(p.credit)}` : ''}
                </div>
              </div>
              {p.flags.length > 0 && <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginBottom: 12 }}>{flagPills(p)}</div>}
              <div style={{ display: 'flex', gap: 8, marginBottom: 4 }}>
                <button className="btn-primary btn-teal" style={{ flex: 1 }} onClick={() => { setPay({ ...blankPay(), player: p.name, ...(p.balance > 0 ? { what: 'balance', amount: p.balance } : {}) }); setSub('pay'); }}>+ Payment / package</button>
                <button className="btn-outline" onClick={() => setEdit(edit ? null : true)}>{edit ? 'Close' : 'Edit'}</button>
              </div>
              {edit && <div className="card" style={{ marginTop: 10 }}><PlayerForm initial={p} busy={busy.save} onSave={async np => { if (await act('save', { action: 'save_player', originalName: p.name, player: np })) { setSelPlayer(np.name); setEdit(null); } }} /></div>}

              <div className="sec">Packages</div>
              {p.packages.length === 0 && <div style={{ fontSize: 14, color: '#8e8e93' }}>None</div>}
              {[...p.packages].sort((a, b) => b.start.localeCompare(a.start)).map(pk => (
                <div key={pk.id || pk.start} className="card" style={{ padding: 12 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <b style={{ fontSize: 14 }}>{packageType(pk.type)?.label || pk.type} · {aed(pk.price)}</b>
                    <span className={pk.status === 'Active' ? 'pill-green' : pk.status === 'Not started' ? 'pill-blue' : 'pill-amber'}>{pk.status}</span>
                  </div>
                  <div style={{ fontSize: 13, color: '#6e6e73', marginTop: 4 }}>{fmtY(pk.start)} → {fmtY(pk.validUntil)} · used {pk.used} of {pk.sessions}{pk.left ? ` · ${pk.left} left` : ''}</div>
                  {pk.notes && <div style={{ fontSize: 13, color: '#8e8e93', marginTop: 2 }}>{pk.notes}</div>}
                  <button className="btn-ghost" style={{ color: '#e5383b', marginTop: 4 }} disabled={busy['dk' + pk.id]}
                    onClick={() => confirm(`Delete this ${packageType(pk.type)?.label || ''} package and its linked payment?`) && act('dk' + pk.id, { action: 'delete_package', id: pk.id })}>Delete package</button>
                </div>
              ))}

              <div className="sec">Payments</div>
              <div className="card" style={{ padding: '4px 14px' }}>
                {pays.length === 0 && <div className="lt-line" style={{ color: '#8e8e93' }}>None</div>}
                {pays.map(x => (
                  <div key={x.id} className="lt-line">
                    <span>{fmtY(x.date)} · <b>{aed(x.amount)}</b> <span style={{ color: '#8e8e93' }}>{x.method}{x.forWhat?.startsWith('session') ? ' · on the night' : ''}</span></span>
                    <button className="lt-x" title="Delete" onClick={() => confirm(`Delete payment of ${aed(x.amount)} on ${fmtY(x.date)}?`) && act('dp' + x.id, { action: 'delete_payment', id: x.id })}><Icon n="x" size={18} /></button>
                  </div>
                ))}
              </div>

              <div className="sec">Attendance</div>
              <div className="card" style={{ padding: '4px 14px' }}>
                {p.attended.length === 0 && <div className="lt-line" style={{ color: '#8e8e93' }}>No sessions yet</div>}
                {[...p.attended].reverse().map(a => (
                  <div key={a.date} className="lt-line">
                    <span>{fmtDay(a.date)}</span>
                    <span style={{ color: a.charge && !a.paidOnNight ? '#e5383b' : '#6e6e73', fontWeight: 600 }}>
                      {a.trial ? 'Free trial' : a.coveredBy === 'Free' ? 'Free' : a.coveredBy ? 'Package' : a.paidOnNight ? `Paid ${a.charge}` : `${a.charge} AED`}
                    </span>
                  </div>
                ))}
              </div>
              {p.hostCredits.length > 0 && (
                <>
                  <div className="sec">Host credits ({HOSTLINE(p)})</div>
                  <div style={{ fontSize: 13, color: '#6e6e73', lineHeight: 1.7 }}>{[...p.hostCredits].sort().reverse().map(fmt).join(' · ')}</div>
                </>
              )}
            </>
          );
        })()}

        {/* ═════ PAYMENTS ═════ */}
        {view === 'pay' && !needsImport && pay && (() => {
          const t = packageType(pay.what);
          const start = pay.start || pay.payDate || state.today;
          const recent = [...state.raw.payments].filter(x => !x.forWhat?.startsWith('session')).sort((a, b) => (b.date + b.id).localeCompare(a.date + a.id)).slice(0, 25);
          const tt = state.totals;
          const submit = async () => {
            if (!pay.player) return setErr('Pick a player');
            const ok = t
              ? await act('pay', { action: 'add_package', player: pay.player, type: t.key, start, amountPaid: pay.amount, method: pay.method, payDate: pay.payDate, notes: pay.notes })
              : await act('pay', { action: 'add_payment', player: pay.player, date: pay.payDate, amount: pay.amount, method: pay.method, forWhat: 'balance', notes: pay.notes });
            if (ok) setPay({ ...blankPay(), payDate: pay.payDate });
          };
          const sel = players.find(x => x.name === pay.player);
          return (
            <>
              <div className="sec" style={{ marginTop: 4 }}>Record a payment</div>
              <div className="fl"><label>Player</label>
                <select className="inp" value={pay.player} onChange={e => setPay(v => ({ ...v, player: e.target.value }))}>
                  <option value="">Choose…</option>
                  {players.filter(x => !x.unknown).map(x => <option key={x.name} value={x.name}>{x.name}{x.balance > 0 ? ` (owes ${x.balance})` : ''}</option>)}
                </select>
              </div>
              {sel && <div style={{ fontSize: 13, color: '#6e6e73', marginTop: -8, marginBottom: 12 }}>{planLine(sel)}{sel.balance > 0 ? ` · owes ${sel.balance}` : sel.balance < 0 ? ` · credit ${-sel.balance}` : ''}</div>}
              <div className="fl"><label>What for</label>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                  {PACKAGES.map(pk => (
                    <button key={pk.key} className={`lt-sb${pay.what === pk.key ? ' on' : ''}`} onClick={() => setPay(v => ({ ...v, what: pk.key, amount: pk.price }))}>{pk.label} · {pk.price}</button>
                  ))}
                  <button className={`lt-sb${pay.what === 'balance' ? ' on' : ''}`} onClick={() => setPay(v => ({ ...v, what: 'balance', amount: sel?.balance > 0 ? sel.balance : DEFAULT_RATE }))}>Sessions / balance</button>
                </div>
              </div>
              <div className="row2">
                <div className="fl"><label>Amount paid (AED)</label>
                  <input className="inp" type="number" inputMode="numeric" value={pay.amount} onChange={e => setPay(v => ({ ...v, amount: e.target.value }))} />
                </div>
                <div className="fl"><label>Paid on</label>
                  <input className="inp" type="date" value={pay.payDate} onChange={e => setPay(v => ({ ...v, payDate: e.target.value }))} />
                </div>
              </div>
              <div className="fl"><label>Method</label>
                <div style={{ display: 'flex', gap: 6 }}>
                  {METHODS.map(m => <button key={m} className={`lt-sb${pay.method === m ? ' on' : ''}`} onClick={() => setPay(v => ({ ...v, method: m }))}>{m}</button>)}
                </div>
              </div>
              {t && (
                <div className="fl"><label>Package starts</label>
                  <input className="inp" type="date" value={start} onChange={e => setPay(v => ({ ...v, start: e.target.value }))} />
                  <div style={{ fontSize: 13, color: '#6e6e73', marginTop: 5 }}>
                    Valid until <b>{fmtY(packageValidUntil(t.key, start))}</b>. Sessions she came to from this date are taken from the package — backdate it if she started before paying.
                    {Number(pay.amount) < t.price && Number(pay.amount) >= 0 && ` She'll owe ${t.price - Number(pay.amount)} AED until the rest is paid.`}
                  </div>
                </div>
              )}
              <div className="fl"><label>Note (optional)</label>
                <input className="inp" value={pay.notes} onChange={e => setPay(v => ({ ...v, notes: e.target.value }))} />
              </div>
              <button className="btn-primary" disabled={busy.pay || !pay.player} onClick={submit}>{busy.pay ? 'Saving…' : t ? `Save ${t.label} package` : 'Save payment'}</button>

              <div className="sec sec-line">Training money so far</div>
              <div className="lt-stats">
                <div className="lt-stat"><b>{tt.moneyIn.toLocaleString()}</b><span>Paid in</span></div>
                <div className="lt-stat"><b>{tt.costs.toLocaleString()}</b><span>Court + coach</span></div>
                <div className="lt-stat"><b style={{ color: tt.net < 0 ? '#e5383b' : '#1f9d55' }}>{tt.net.toLocaleString()}</b><span>Net</span></div>
              </div>
              <div style={{ fontSize: 13, color: '#8e8e93', marginTop: -4, marginBottom: 8 }}>{tt.sessionsHeld} sessions held · {tt.owed} AED still owed to the club</div>

              <div className="sec">Recent payments</div>
              <div className="card" style={{ padding: '4px 14px' }}>
                {recent.map(x => (
                  <div key={x.id} className="lt-line">
                    <span>{fmt(x.date)} · <b>{x.player}</b> · {aed(x.amount)} <span style={{ color: '#8e8e93' }}>{x.method}</span></span>
                    <button className="lt-x" title="Delete" onClick={() => confirm(`Delete ${x.player}'s payment of ${aed(x.amount)}?`) && act('dp' + x.id, { action: 'delete_payment', id: x.id })}><Icon n="x" size={18} /></button>
                  </div>
                ))}
              </div>
            </>
          );
        })()}

        <button className="btn-ghost" style={{ marginTop: 16 }} onClick={load}>{loading ? 'Refreshing…' : <><Icon n="refresh" size={17} />Refresh</>}</button>
      </div>}
    </div>
  );
}

const HOSTLINE = p => `${p.hostCredits.length} × 50 = ${p.credit} AED`;

function PlayerForm({ initial, onSave, busy }) {
  const [f, setF] = useState({
    name: initial?.name || '', rate: initial && initial.rate !== DEFAULT_RATE ? String(initial.rate) : '',
    free: !!initial?.free, active: initial ? initial.active : true, notes: initial?.notes || '',
  });
  return (
    <>
      <div className="fl"><label>Name</label><input className="inp" value={f.name} onChange={e => setF(v => ({ ...v, name: e.target.value }))} /></div>
      <div className="row2">
        <div className="fl"><label>Price per session</label><input className="inp" type="number" placeholder={String(DEFAULT_RATE)} value={f.rate} onChange={e => setF(v => ({ ...v, rate: e.target.value }))} /></div>
        <div className="fl"><label>Notes</label><input className="inp" value={f.notes} onChange={e => setF(v => ({ ...v, notes: e.target.value }))} /></div>
      </div>
      <div className="tog-row">
        <div className={`tog${f.free ? ' on' : ''}`} onClick={() => setF(v => ({ ...v, free: !v.free }))}><span>Plays free (coach or sponsored)</span></div>
        <div className={`tog${f.active ? ' on' : ''}`} onClick={() => setF(v => ({ ...v, active: !v.active }))}><span>{f.active ? 'Active' : 'Inactive'}</span></div>
      </div>
      <button className="btn-primary" disabled={busy || !f.name.trim()} onClick={() => onSave({ ...f, name: f.name.trim(), rate: f.rate === '' ? '' : Number(f.rate) })}>
        {busy ? 'Saving…' : initial ? 'Save changes' : 'Add player'}
      </button>
    </>
  );
}

function ImportCard({ onImport, busy }) {
  const [file, setFile] = useState(null);
  const [info, setInfo] = useState('');
  return (
    <div className="card card-teal">
      <div style={{ fontSize: 15, fontWeight: 700, color: '#0d1b5e', marginBottom: 6 }}>Bring in your existing data</div>
      <div style={{ fontSize: 14, color: '#134e4a', lineHeight: 1.6, marginBottom: 12 }}>
        Choose the <b>ladies-import.json</b> file Claude sent you. It loads the roster, packages, payments, attendance and host credits from the old financial tracker. This only works once, while the ladies' list is empty.
      </div>
      <input type="file" accept=".json,application/json" onChange={async e => {
        const f = e.target.files?.[0]; if (!f) return;
        try {
          const d = JSON.parse(await f.text());
          setFile(d);
          setInfo(`${d.players?.length || 0} players · ${d.packages?.length || 0} packages · ${d.payments?.length || 0} payments · ${d.attendance?.length || 0} attendance marks`);
        } catch { setFile(null); setInfo('That file could not be read — is it the .json file?'); }
      }} />
      {info && <div style={{ fontSize: 13, color: '#134e4a', marginTop: 8 }}>{info}</div>}
      <button className="btn-primary" style={{ marginTop: 12 }} disabled={!file || busy} onClick={() => onImport(file)}>{busy ? 'Importing…' : 'Import'}</button>
    </div>
  );
}

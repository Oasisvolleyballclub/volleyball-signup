'use client';
import Icon from './Icons';
import { useState, useEffect, useMemo } from 'react';
import { summarise, projectSeason, SEASON_START, MONEY_START, EXPENSE_CATEGORIES } from '@/lib/money';
import { SEASON_END, weekday, addMonths, addDays } from '@/lib/training';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const fmt = iso => { if (!iso) return ''; const [, m, d] = iso.split('-').map(Number); return `${d} ${MON[m - 1]}`; };
const fmtDay = iso => iso ? `${DAYS[weekday(iso)]} ${fmt(iso)}` : '';
const monthName = ym => { const [y, m] = ym.split('-').map(Number); return `${MON[m - 1]} ${String(y).slice(2)}`; };
const n0 = v => Math.round(Number(v) || 0).toLocaleString('en-US');
const signed = v => (v > 0 ? '+' : v < 0 ? '−' : '') + n0(Math.abs(v));
const col = v => (v < 0 ? '#e5383b' : v > 0 ? '#1f9d55' : '#6e6e73');

const CSS = `
.mn-sub{display:flex;gap:2px;margin:10px 16px 0;padding:3px;background:rgba(118,118,128,.12);border-radius:12px;max-width:488px;}
@media(min-width:521px){.mn-sub{margin-left:auto;margin-right:auto;}}
.mn-sb{flex:1;min-height:38px;border:none;background:none;border-radius:9px;padding:6px 4px;font-size:15px;font-weight:600;color:#3a3a3c;transition:all .15s;}
.mn-sb.on{background:#fff;color:#1c1c1e;box-shadow:0 1px 3px rgba(0,0,0,.12),0 0 0 .5px rgba(0,0,0,.04);}
.mn-chip{min-height:36px;border:none;background:#fff;border-radius:18px;padding:0 14px;font-size:14px;font-weight:600;color:#3a3a3c;white-space:nowrap;}
.mn-chip.on{background:#0d1b5e;color:#fff;}
.mn-tbl{width:100%;border-collapse:collapse;font-size:15px;}
.mn-tbl th{font-size:12px;color:#8e8e93;font-weight:600;text-align:right;padding:6px 4px;}
.mn-tbl th:first-child,.mn-tbl td:first-child{text-align:left;}
.mn-tbl td{padding:11px 4px;border-top:.5px solid #e5e5ea;text-align:right;font-variant-numeric:tabular-nums;}
.mn-tbl tr.tot td{font-weight:700;border-top:1px solid #d1d1d6;}
.mn-bar{height:8px;border-radius:4px;background:#e5e5ea;overflow:hidden;margin-top:5px;}
.mn-bar>div{height:100%;border-radius:4px;}
.mn-game{background:#fff;border:none;border-radius:14px;padding:14px;margin-bottom:8px;cursor:pointer;}
.mn-game.up{background:transparent;border:1.5px dashed #c7c7cc;}
.mn-line{display:flex;justify-content:space-between;gap:8px;font-size:15px;padding:11px 0;border-bottom:.5px solid #e5e5ea;}
.mn-line:last-child{border-bottom:none;}
.mn-x{background:none;border:none;color:#c7c7cc;padding:4px;display:inline-flex;}
.mn-x:hover{color:#e5383b;}
`;

export default function MoneyAdmin({ readOnly = false }) {
  const [sub, setSub] = useState('dash');
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState({});
  const [period, setPeriod] = useState('season');
  const [openGame, setOpenGame] = useState(null);
  const [gameEdit, setGameEdit] = useState(null);
  const [exp, setExp] = useState(null);
  const [showAllGames, setShowAllGames] = useState(false);

  async function call(method, body) {
    const r = await fetch('/api/money', { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    const j = await r.json().catch(() => ({ error: 'Bad response from server' }));
    if (!r.ok || j.error) throw new Error(j.error || `Error ${r.status}`);
    return j;
  }
  const load = async () => { setErr(''); try { setD(await call('GET')); } catch (e) { setErr(e.message); } };
  const act = async (key, body) => {
    setBusy(b => ({ ...b, [key]: true })); setErr('');
    try { setD(await call('POST', body)); return true; } catch (e) { setErr(e.message); return false; }
    finally { setBusy(b => { const x = { ...b }; delete x[key]; return x; }); }
  };
  useEffect(() => { load(); }, []);

  const today = d?.today || '';
  const periods = useMemo(() => {
    if (!today) return {};
    const thisM = today.slice(0, 7), lastM = addMonths(thisM + '-01', -1).slice(0, 7);
    const endOf = ym => addDays(addMonths(ym + '-01', 1), -1);
    return {
      season: { label: 'This season', from: SEASON_START, to: SEASON_END },
      month: { label: MONTHS_LONG[+thisM.slice(5) - 1], from: thisM + '-01', to: endOf(thisM) },
      last: { label: MONTHS_LONG[+lastM.slice(5) - 1], from: lastM + '-01', to: endOf(lastM) },
      all: { label: 'Since June', from: MONEY_START, to: '2099-12-31' },
    };
  }, [today]);

  const sum = useMemo(() => {
    if (!d) return null;
    const p = periods[period];
    return summarise({ games: d.games, training: d.training, kids: d.kids, expenses: d.expenses, from: p.from, to: p.to, today });
  }, [d, period, periods]);
  const projection = useMemo(() => {
    if (!d) return null;
    const s = summarise({ games: d.games, training: d.training, kids: d.kids, expenses: d.expenses, from: SEASON_START, to: SEASON_END, today });
    return projectSeason(s, today);
  }, [d]);

  if (!d) return <div className="pad">{err ? <div className="alert-err">{err}</div> : <div style={{ textAlign: 'center', color: '#6e6e73', paddingTop: 30 }}>Adding it all up…</div>}</div>;

  const maxCat = Math.max(1, ...Object.values(sum.byCategory));
  const maxMonth = Math.max(1, ...sum.months.map(m => Math.max(m.in, m.out)));

  return (
    <div>
      <style>{CSS}</style>
      <a href="/manage#finances" style={{ display: 'block', margin: '0 0 12px', padding: '10px 14px', borderRadius: 12, background: '#eef0fb', color: '#0d1b5e', fontWeight: 600, fontSize: 14, textDecoration: 'none' }}>
        Full finances (profit by month, payments per player, forecasts) are in Program management on your computer →</a>
      <div className="mn-sub">
        <button className={`mn-sb${sub === 'dash' ? ' on' : ''}`} onClick={() => setSub('dash')}>Overview</button>
        <button className={`mn-sb${sub === 'games' ? ' on' : ''}`} onClick={() => setSub('games')}>Games</button>
        <button className={`mn-sb${sub === 'exp' ? ' on' : ''}`} onClick={() => setSub('exp')}>Expenses</button>
      </div>
      <div className="pad">
        {err && <div className="alert-err" style={{ marginTop: 0, marginBottom: 12 }}>{err}</div>}
        {d.needsImport && !readOnly && <ImportCard busy={busy.imp} onImport={data => act('imp', { action: 'import', data })} />}

        {/* ═════ OVERVIEW ═════ */}
        {sub === 'dash' && (
          <>
            <div style={{ display: 'flex', gap: 6, overflowX: 'auto', marginBottom: 12 }}>
              {Object.entries(periods).map(([k, p]) => <button key={k} className={`mn-chip${period === k ? ' on' : ''}`} onClick={() => setPeriod(k)}>{p.label}</button>)}
            </div>

            <div className="card card-navy">
              <div style={{ fontSize: 12, color: '#8e8e93', fontWeight: 700, letterSpacing: 1, textTransform: 'uppercase' }}>Club result · {periods[period].label}</div>
              <div style={{ fontSize: 34, fontWeight: 700, color: sum.net < 0 ? '#fca5a5' : '#5eead4', margin: '4px 0 10px' }}>{signed(sum.net)} <span style={{ fontSize: 15 }}>AED</span></div>
              <div style={{ display: 'flex', gap: 22, fontSize: 14 }}>
                <div><div style={{ color: '#8e8e93', fontSize: 12 }}>MONEY IN</div><b style={{ fontSize: 17 }}>{n0(sum.moneyIn)}</b></div>
                <div><div style={{ color: '#8e8e93', fontSize: 12 }}>MONEY OUT</div><b style={{ fontSize: 17 }}>{n0(sum.moneyOut)}</b></div>
              </div>
            </div>

            <div className="sec">Where it came from and went</div>
            <div className="card" style={{ padding: '6px 12px' }}>
              <table className="mn-tbl">
                <thead><tr><th></th><th>In</th><th>Out</th><th>Net</th></tr></thead>
                <tbody>
                  <tr><td>Social games<div style={{ fontSize: 12, color: '#8e8e93' }}>{sum.social.games} games · court hire</div></td><td>{n0(sum.social.in)}</td><td>{n0(sum.social.out)}</td><td style={{ color: col(sum.social.net), fontWeight: 700 }}>{signed(sum.social.net)}</td></tr>
                  <tr><td>Ladies training<div style={{ fontSize: 12, color: '#8e8e93' }}>{sum.train.sessions} sessions · court + coach</div></td><td>{n0(sum.train.in)}</td><td>{n0(sum.train.out)}</td><td style={{ color: col(sum.train.net), fontWeight: 700 }}>{signed(sum.train.net)}</td></tr>
                  <tr><td>Kids &amp; youth<div style={{ fontSize: 12, color: '#8e8e93' }}>{sum.kids.sessions} sessions · coach + hall</div></td><td>{n0(sum.kids.in)}</td><td>{n0(sum.kids.out)}</td><td style={{ color: col(sum.kids.net), fontWeight: 700 }}>{signed(sum.kids.net)}</td></tr>
                  <tr><td>Other expenses<div style={{ fontSize: 12, color: '#8e8e93' }}>{sum.other.count} items</div></td><td>—</td><td>{n0(sum.other.out)}</td><td style={{ color: col(-sum.other.out), fontWeight: 700 }}>{signed(-sum.other.out)}</td></tr>
                  <tr className="tot"><td>Total</td><td>{n0(sum.moneyIn)}</td><td>{n0(sum.moneyOut)}</td><td style={{ color: col(sum.net) }}>{signed(sum.net)}</td></tr>
                </tbody>
              </table>
            </div>

            {Object.keys(sum.byCategory).length > 0 && (
              <>
                <div className="sec">Other expenses by type</div>
                <div className="card">
                  {Object.entries(sum.byCategory).sort((a, b) => b[1] - a[1]).map(([c, v]) => (
                    <div key={c} style={{ marginBottom: 10 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14 }}><span>{c}</span><b>{n0(v)}</b></div>
                      <div className="mn-bar"><div style={{ width: `${(v / maxCat) * 100}%`, background: '#0d1b5e' }} /></div>
                    </div>
                  ))}
                </div>
              </>
            )}

            {sum.months.length > 1 && (
              <>
                <div className="sec">Month by month</div>
                <div className="card" style={{ padding: '6px 12px' }}>
                  <table className="mn-tbl">
                    <thead><tr><th>Month</th><th>In</th><th>Out</th><th>Net</th></tr></thead>
                    <tbody>
                      {sum.months.map(m => (
                        <tr key={m.month}>
                          <td>{monthName(m.month)}
                            <div style={{ display: 'flex', gap: 2, marginTop: 4, width: 90 }}>
                              <div style={{ height: 5, width: `${(m.in / maxMonth) * 90}px`, background: '#1f9d55', borderRadius: 3 }} />
                            </div>
                            <div style={{ display: 'flex', gap: 2, marginTop: 2, width: 90 }}>
                              <div style={{ height: 5, width: `${(m.out / maxMonth) * 90}px`, background: '#e5383b', borderRadius: 3 }} />
                            </div>
                          </td>
                          <td>{n0(m.in)}</td><td>{n0(m.out)}</td><td style={{ color: col(m.net), fontWeight: 700 }}>{signed(m.net)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}

            <div className="sec">Still to come in</div>
            <div className="card" style={{ padding: '4px 14px' }}>
              <div className="mn-line"><span>Ladies owe for training</span><b style={{ color: d.training.owed ? '#e5383b' : '#6e6e73' }}>{n0(d.training.owed)} AED</b></div>
              <div className="mn-line"><span>Kids &amp; youth fees not paid yet</span><b style={{ color: d.kids?.owed ? '#e5383b' : '#6e6e73' }}>{n0(d.kids?.owed || 0)} AED</b></div>
              <div className="mn-line"><span>Unpaid at social games <span style={{ color: '#8e8e93' }}>({periods[period].label.toLowerCase()})</span></span><b style={{ color: sum.unpaidSocial ? '#e5383b' : '#6e6e73' }}>{n0(sum.unpaidSocial)} AED</b></div>
              {sum.unpaidGames.slice(0, 6).map(g => (
                <div key={g.date} style={{ fontSize: 13, color: '#6e6e73', padding: '0 0 8px' }}>{fmtDay(g.date)}: {g.unpaid.join(', ')}</div>
              ))}
              <div className="mn-line"><span>Credit held by hosts / players</span><b>{n0(d.training.credits)} AED</b></div>
              <div className="mn-line"><span>Prepaid training sessions not used yet</span><b>{d.training.prepaidSessionsLeft}</b></div>
            </div>

            {period === 'season' && projection && (
              <div className="card card-teal" style={{ marginTop: 12 }}>
                <div style={{ fontSize: 14, fontWeight: 700, color: '#0d1b5e', marginBottom: 4 }}>End of season estimate (15 June)</div>
                <div style={{ fontSize: 24, fontWeight: 700, color: col(projection.projected) }}>{signed(projection.projected)} AED</div>
                <div style={{ fontSize: 13, color: '#134e4a', marginTop: 6, lineHeight: 1.6 }}>
                  Games and training have made about <b>{signed(projection.avgMonthlyNet)} AED a month</b> over the last 3 months. If that continues for the {projection.monthsLeft} months left, with no more one-off expenses, the season ends around here. Each future league fee or big purchase comes off this.
                </div>
              </div>
            )}
            <div style={{ fontSize: 12, color: '#8e8e93', marginTop: 12, lineHeight: 1.6 }}>
              Training money counts payments on the day they were received. Hosts earned {n0(d.training.hostCreditsGiven)} AED of credit in total; that's not cash, it reduces what they owe for training.
            </div>
          </>
        )}

        {/* ═════ GAMES ═════ */}
        {sub === 'games' && (() => {
          const list = showAllGames ? d.games : d.games.slice(0, 20);
          return (
            <>
              <div style={{ fontSize: 13, color: '#6e6e73', marginBottom: 12, lineHeight: 1.6 }}>
                From tonight, each game's money comes from On Night (paid / cash / attended). Usual court cost: Monday 360, Friday 352 per court — tap a game to change it.
              </div>
              {list.map(g => {
                const open = openGame === g.date;
                return (
                  <div key={g.date} className={`mn-game${g.upcoming ? ' up' : ''}`} style={g.cancelled ? { opacity: open ? 1 : .6 } : undefined} onClick={() => { if (!open && !readOnly) { setOpenGame(g.date); setGameEdit({ courts: g.courts === 1 ? '' : String(g.courts), cost: g.costIsDefault ? '' : String(g.cost), notes: g.notes }); } }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                      <b style={{ fontSize: 15 }}>{fmtDay(g.date)}{g.cancelled ? <span className="pill-red" style={{ marginLeft: 6 }}>cancelled</span> : g.upcoming && <span className="pill-blue" style={{ marginLeft: 6 }}>upcoming</span>}</b>
                      <b style={{ color: g.cancelled ? '#8e8e93' : col(g.net) }}>{g.cancelled ? '–' : signed(g.net)}</b>
                    </div>
                    {g.cancelled ? <div style={{ fontSize: 13, color: '#6e6e73', marginTop: 3 }}>Not counted · no court cost, no income</div> :
                    <div style={{ fontSize: 13, color: '#6e6e73', marginTop: 3 }}>
                      {g.paying} paid · {n0(g.income)} in · court {n0(g.cost)}{g.courts !== 1 ? ` (${g.courts} courts)` : ''}{g.costIsDefault ? '' : ' (edited)'}
                      {g.hosts.length > 0 && ` · hosts ${g.hosts.join(' & ')}`}
                    </div>}
                    {g.unpaid.length > 0 && <div style={{ fontSize: 13, color: '#e5383b', marginTop: 3 }}>Unpaid: {g.unpaid.join(', ')}</div>}
                    {g.noShowCash.length > 0 && <div style={{ fontSize: 13, color: '#d97706', marginTop: 3 }}>Cash no-shows (not counted): {g.noShowCash.join(', ')}</div>}
                    {g.notes && !open && <div style={{ fontSize: 13, color: '#8e8e93', marginTop: 3 }}>{g.notes}</div>}
                    {open && gameEdit && (
                      <div style={{ marginTop: 12 }} onClick={e => e.stopPropagation()}>
                        <div className="row2">
                          <div className="fl"><label>Courts</label><input className="inp" type="number" inputMode="decimal" step="0.5" placeholder="1" value={gameEdit.courts} onChange={e => setGameEdit(v => ({ ...v, courts: e.target.value }))} /></div>
                          <div className="fl"><label>Court cost (AED)</label><input className="inp" type="number" inputMode="numeric" placeholder={`usual ${g.defaultCost}`} value={gameEdit.cost} onChange={e => setGameEdit(v => ({ ...v, cost: e.target.value }))} /></div>
                        </div>
                        <div className="fl"><label>Note</label><input className="inp" value={gameEdit.notes} onChange={e => setGameEdit(v => ({ ...v, notes: e.target.value }))} /></div>
                        <div style={{ fontSize: 12, color: '#8e8e93', marginTop: -6, marginBottom: 10 }}>Leave court cost blank to use the usual price × courts.</div>
                        <div style={{ display: 'flex', gap: 8 }}>
                          <button className="btn-primary" style={{ flex: 1 }} disabled={busy.g} onClick={async () => {
                            if (await act('g', { action: 'set_game', date: g.date, courts: gameEdit.courts, costOverride: gameEdit.cost, notes: gameEdit.notes })) setOpenGame(null);
                          }}>{busy.g ? 'Saving…' : 'Save'}</button>
                          <button className="btn-outline" onClick={() => setOpenGame(null)}>Close</button>
                        </div>
                        <button className="btn-ghost" style={{ width: '100%', marginTop: 8, color: g.cancelled ? '#0d1b5e' : '#e5383b' }} disabled={busy.g} onClick={async () => {
                          if (!g.cancelled && !confirm(`Mark ${fmtDay(g.date)} as cancelled? It won't count in the money.`)) return;
                          if (await act('g', { action: 'cancel_game', date: g.date, cancelled: !g.cancelled })) setOpenGame(null);
                        }}>{g.cancelled ? 'Undo cancel · count this game again' : 'Game was cancelled · don\'t count it'}</button>
                      </div>
                    )}
                  </div>
                );
              })}
              {d.games.length > 20 && <button className="btn-ghost" onClick={() => setShowAllGames(v => !v)}>{showAllGames ? 'Show fewer' : `Show all ${d.games.length} games`}</button>}
            </>
          );
        })()}

        {/* ═════ EXPENSES ═════ */}
        {sub === 'exp' && (
          <>
            {!exp && !readOnly && <button className="btn-primary btn-teal" onClick={() => setExp({ date: today, item: '', category: 'Equipment', amount: '', paidBy: 'Club funds', notes: '' })}>+ Add an expense</button>}
            {exp && (
              <div className="card" style={{ border: '1.5px solid #0d1b5e' }}>
                <div style={{ fontSize: 15, fontWeight: 700, color: '#0d1b5e', marginBottom: 12 }}>{exp.id ? 'Edit expense' : 'New expense'}</div>
                <div className="fl"><label>What was it?</label><input className="inp" placeholder="e.g. UAE League fees" value={exp.item} onChange={e => setExp(v => ({ ...v, item: e.target.value }))} /></div>
                <div className="row2">
                  <div className="fl"><label>Amount (AED)</label><input className="inp" type="number" inputMode="numeric" value={exp.amount} onChange={e => setExp(v => ({ ...v, amount: e.target.value }))} /></div>
                  <div className="fl"><label>Date</label><input className="inp" type="date" value={exp.date} onChange={e => setExp(v => ({ ...v, date: e.target.value }))} /></div>
                </div>
                <div className="fl"><label>Type</label>
                  <select className="inp" value={exp.category} onChange={e => setExp(v => ({ ...v, category: e.target.value }))}>
                    {EXPENSE_CATEGORIES.map(c => <option key={c}>{c}</option>)}
                  </select>
                </div>
                <div className="row2">
                  <div className="fl"><label>Paid by</label><input className="inp" value={exp.paidBy} onChange={e => setExp(v => ({ ...v, paidBy: e.target.value }))} /></div>
                  <div className="fl"><label>Note</label><input className="inp" value={exp.notes} onChange={e => setExp(v => ({ ...v, notes: e.target.value }))} /></div>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button className="btn-primary" style={{ flex: 1 }} disabled={busy.e || !exp.item.trim() || !(Number(exp.amount) > 0)} onClick={async () => { if (await act('e', { action: 'save_expense', expense: exp })) setExp(null); }}>{busy.e ? 'Saving…' : 'Save'}</button>
                  <button className="btn-outline" onClick={() => setExp(null)}>Cancel</button>
                </div>
              </div>
            )}
            {(() => {
              const groups = {};
              for (const e of d.expenses) (groups[e.date.slice(0, 7)] ||= []).push(e);
              return Object.entries(groups).sort((a, b) => b[0].localeCompare(a[0])).map(([m, rows]) => (
                <div key={m}>
                  <div className="sec" style={{ display: 'flex', justifyContent: 'space-between' }}><span>{MONTHS_LONG[+m.slice(5) - 1]} {m.slice(0, 4)}</span><span>{n0(rows.reduce((t, r) => t + Number(r.amount), 0))} AED</span></div>
                  <div className="card" style={{ padding: '2px 14px' }}>
                    {rows.map(e => (
                      <div key={e.id} className="mn-line" style={{ alignItems: 'center' }}>
                        <span style={{ cursor: readOnly ? 'default' : 'pointer', flex: 1 }} onClick={() => !readOnly && setExp({ ...e, amount: String(e.amount) })}>
                          <b>{e.item}</b> <span style={{ color: '#8e8e93' }}>· {fmt(e.date)} · {e.category}</span>
                          {e.notes && <div style={{ fontSize: 12, color: '#8e8e93' }}>{e.notes}</div>}
                        </span>
                        <b style={{ marginRight: 8 }}>{n0(e.amount)}</b>
                        {!readOnly && <button className="mn-x" title="Delete" onClick={() => confirm(`Delete "${e.item}" (${n0(e.amount)} AED)?`) && act('d' + e.id, { action: 'delete_expense', id: e.id })}><Icon n="x" size={18} /></button>}
                      </div>
                    ))}
                  </div>
                </div>
              ));
            })()}
          </>
        )}

        <button className="btn-ghost" style={{ marginTop: 16 }} onClick={load}><Icon n="refresh" size={17} />Refresh</button>
      </div>
    </div>
  );
}

function ImportCard({ onImport, busy }) {
  const [file, setFile] = useState(null);
  const [info, setInfo] = useState('');
  return (
    <div className="card card-teal">
      <div style={{ fontSize: 15, fontWeight: 700, color: '#0d1b5e', marginBottom: 6 }}>Bring in past games and expenses</div>
      <div style={{ fontSize: 14, color: '#134e4a', lineHeight: 1.6, marginBottom: 12 }}>
        Choose the <b>money-import.json</b> file Claude sent you. It loads every social game up to 27 November (players, income, court cost) and your expenses list from the old financial tracker. Works once.
      </div>
      <input type="file" accept=".json,application/json" onChange={async e => {
        const f = e.target.files?.[0]; if (!f) return;
        try { const j = JSON.parse(await f.text()); setFile(j); setInfo(`${j.gameMoney?.length || 0} games · ${j.expenses?.length || 0} expenses`); }
        catch { setFile(null); setInfo('That file could not be read — is it the .json file?'); }
      }} />
      {info && <div style={{ fontSize: 13, color: '#134e4a', marginTop: 8 }}>{info}</div>}
      <button className="btn-primary" style={{ marginTop: 12 }} disabled={!file || busy} onClick={() => onImport(file)}>{busy ? 'Importing…' : 'Import'}</button>
    </div>
  );
}

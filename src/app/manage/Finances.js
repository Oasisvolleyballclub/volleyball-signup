'use client';
// Finances: P&L, every game and training session, payments per player, and forecast scenarios.
import { useMemo, useState } from 'react';
import { summarise, projectSeason, SEASON_START, MONEY_START } from '@/lib/money';
import { SEASON_END } from '@/lib/training';
import { byPlayer } from '@/lib/ledger';
import { Head, State, Tabs, useLoad, aed, fmt, tone } from './ui';

const TABS = [['pnl', 'P&L'], ['games', 'Games'], ['training', 'Training'], ['players', 'Payments per player'], ['forecast', 'KPI forecasts']];
const AREAS = ['Social games', "Women's team", 'Kids & youth'];
const month = m => fmt(m + '-01', { month: 'short', year: '2-digit' });

export default function Finances() {
  const [tab, setTab] = useState('pnl');
  const [m, err] = useLoad('/api/money');
  const [l, lerr] = useLoad('/api/manage?part=ledger');
  const needs = tab === 'training' || tab === 'players' ? [l, lerr] : [m, err];
  return <>
    <Head title="Finances" sub="All amounts in AED"><Tabs list={TABS} value={tab} onChange={setTab} label="Finance pages" /></Head>
    {!needs[0] ? <State err={needs[1]} /> : tab === 'pnl' ? <Pnl m={m} /> : tab === 'games' ? <Games m={m} /> : tab === 'training' ? <Training l={l} /> : tab === 'players' ? <Players l={l} /> : <Forecast m={m} />}
  </>;
}
const total = (m, from) => summarise({ games: m.games, training: m.training, kids: m.kids, expenses: m.expenses, from, to: SEASON_END, today: m.today });

function Pnl({ m }) {
  const [from, setFrom] = useState(SEASON_START);
  const s = useMemo(() => total(m, from), [m, from]);
  const now = m.today.slice(0, 7);
  const Line = (name, f, cls) => <tr key={name} className={cls}><th scope="row">{name}</th>{s.months.map(r => <td key={r.month} className={(r.month === now ? 'now ' : '') + (cls === 'net' ? tone(f(r)) : '')}>{aed(f(r))}</td>)}<td className={'sum ' + (cls === 'net' ? tone(s.net) : '')}>{aed(s.months.reduce((t, r) => t + f(r), 0))}</td></tr>;
  return <div className="mg-card">
    <h2>Profit and loss by month <Tabs label="Period" value={from} onChange={setFrom} list={[[SEASON_START, 'This season'], [MONEY_START, 'Since June 2026']]} /></h2>
    <div className="mg-scroll"><table className="mg-t">
      <thead><tr><th /> {s.months.map(r => <th key={r.month} className={r.month === now ? 'now' : ''}>{month(r.month)}{r.month === now ? ' so far' : ''}</th>)}<th>Total</th></tr></thead>
      <tbody>
        {Line('Social games', r => r.socialIn)}{Line("Women's team", r => r.trainIn)}{Line('Kids & youth', r => r.kidsIn)}{Line('Money in', r => r.in, 'tot')}
        {Line('Social game courts', r => r.socialOut)}{Line("Women's team court and coach", r => r.trainOut)}{Line('Kids coaches and halls', r => r.kidsOut)}{Line('Other costs', r => r.otherOut)}{Line('Money out', r => r.out, 'tot')}
        {Line('Profit', r => r.net, 'net')}
      </tbody></table></div>
  </div>;
}

function Games({ m }) {
  const list = m.games.filter(g => !g.upcoming);
  return <div className="mg-card"><h2>Every game <span>{list.length} played</span></h2><div className="mg-scroll"><table className="mg-t">
    <thead><tr><th>Date</th><th>Paid</th><th>In</th><th>Court</th><th>Profit</th><th className="l">Not paid yet</th></tr></thead>
    <tbody>{list.map(g => <tr key={g.date}><th scope="row">{fmt(g.date)}</th><td>{g.cancelled ? 'Cancelled' : g.paying}</td><td>{aed(g.income)}</td><td>{aed(g.cost)}</td><td className={tone(g.net)}>{aed(g.net)}</td><td className="l">{g.unpaid.join(', ')}</td></tr>)}</tbody>
  </table></div></div>;
}

function Training({ l }) {
  const [area, setArea] = useState('All');
  const list = l.sessions.filter(x => area === 'All' || x.area === area);
  return <div className="mg-card"><h2>Every session <Tabs label="Team" value={area} onChange={setArea} list={[['All', 'All'], [AREAS[1], AREAS[1]], [AREAS[2], AREAS[2]]]} /></h2>
    <p className="mg-dim">Training is paid by package or by term, so income is in the P&amp;L and under each player, not per session.</p>
    <div className="mg-scroll"><table className="mg-t">
      <thead><tr><th>Date</th><th className="l">Session</th><th>Came</th><th>Cost</th><th>Cost per person</th></tr></thead>
      <tbody>{list.map(x => <tr key={x.date + x.title}><th scope="row">{fmt(x.date)}</th><td className="l">{x.title}</td><td>{x.count}</td><td>{aed(x.cost)}</td><td>{x.count ? aed(x.cost / x.count) : ''}</td></tr>)}</tbody>
      <tfoot><tr className="tot"><th scope="row">Total</th><td /><td /><td>{aed(list.reduce((t, x) => t + x.cost, 0))}</td><td /></tr></tfoot>
    </table></div></div>;
}

function Players({ l }) {
  const [q, setQ] = useState(''), [owing, setOwing] = useState(false), [open, setOpen] = useState('');
  const all = useMemo(() => byPlayer(l.rows), [l]);
  const list = all.filter(p => (!owing || p.owed > 0) && p.who.toLowerCase().includes(q.trim().toLowerCase()));
  return <div className="mg-card">
    <h2>Payments per player <span>{aed(all.reduce((t, p) => t + p.owed, 0))} still owed</span></h2>
    <div className="mg-acts"><input type="search" aria-label="Search a player" placeholder="Search a player" value={q} onChange={e => setQ(e.target.value)} /><Tabs label="Show" value={owing} onChange={setOwing} list={[[false, 'Everyone'], [true, 'Owes money']]} /></div>
    <p className="mg-dim">Press a name to see each payment. Social games are per player from 30 November 2026, when the app started counting them.</p>
    <div className="mg-scroll"><table className="mg-t">
      <thead><tr><th>Player</th>{AREAS.map(a => <th key={a}>{a}</th>)}<th>Paid</th><th>Owed</th><th>Last payment</th></tr></thead>
      <tbody>{list.map(p => [
        <tr key={p.who}><th scope="row"><button className="mg-link" aria-expanded={open === p.who} onClick={() => setOpen(open === p.who ? '' : p.who)}>{p.who}</button></th>{AREAS.map(a => <td key={a}>{p.areas[a] ? aed(p.areas[a]) : '–'}</td>)}<td>{aed(p.paid)}</td><td className={p.owed ? 'neg' : ''}>{p.owed ? aed(p.owed) : '–'}</td><td>{fmt(p.last, { day: 'numeric', month: 'short' })}</td></tr>,
        open === p.who && <tr key={p.who + '-d'} className="det"><td colSpan={7}><ul>{l.rows.filter(r => r.who === p.who).map((r, i) => <li key={i}><span>{fmt(r.date)}</span><span>{r.area}: {r.what}</span><span>{r.status}{r.method ? `, ${r.method}` : ''}</span><b>{aed(r.paid || r.owed)}</b></li>)}</ul></td></tr>,
      ])}</tbody>
    </table></div>
    {!list.length && <p className="mg-dim">Nobody matches.</p>}
  </div>;
}

function Forecast({ m }) {
  const [pct, setPct] = useState({ Low: 80, Expected: 100, High: 120 });
  const s = useMemo(() => total(m, SEASON_START), [m]);
  const p = projectSeason(s, m.today);
  if (!p) return <div className="mg-card mg-dim">A forecast needs at least one complete month.</div>;
  const last = s.months.filter(r => r.month < m.today.slice(0, 7)).slice(-3), avg = f => last.reduce((t, r) => t + f(r), 0) / last.length;
  const inn = avg(r => r.in), out = avg(r => r.out - r.otherOut);
  return <>
    <div className="mg-three">{Object.entries(pct).map(([k, v]) => {
      const rest = (inn * v / 100 - out) * p.monthsLeft;
      return <div key={k} className="mg-card"><h2>{k}</h2><p className={'mg-big ' + tone(s.net + rest)}>{aed(s.net + rest)}</p><p className="mg-dim">season result by 15 June 2027</p>
        <label>Income, % of the recent average<input id={'pct-' + k} type="number" min="0" max="500" value={v} onChange={e => setPct({ ...pct, [k]: Math.max(0, Number(e.target.value) || 0) })} /></label></div>;
    })}</div>
    <div className="mg-card"><h2>How this is worked out</h2><p>So far the season stands at {aed(s.net)}. An average month brings in {aed(inn)} and costs {aed(out)}, based on {last.map(r => month(r.month)).join(', ')}. There are {p.monthsLeft} months left after this one. The rest of this month and one-off costs are not included.</p><p className="mg-dim">This is a placeholder until the club’s objectives are agreed and the Excel is connected.</p></div>
  </>;
}

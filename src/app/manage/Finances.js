'use client';
// Finances: P&L, every game and training session, payments per player, and forecast scenarios.
import { useEffect, useMemo, useState } from 'react';
import { summarise, projectSeason, SEASON_START, MONEY_START } from '@/lib/money';
import { SEASON_END } from '@/lib/training';
import { byPlayer } from '@/lib/ledger';
import { AgentStrip } from './Agents';
import { Head, State, Tabs, Edit, useLoad, api, aed, fmt, tone } from './ui';

const TABS = [['pnl', 'P&L'], ['games', 'Games'], ['training', 'Training'], ['players', 'Payments per player'], ['forecast', 'KPI forecasts']];
const AREAS = ['Social games', "Women's team", 'Kids & youth'];
const month = m => fmt(m + '-01', { month: 'short', year: '2-digit' });

export default function Finances({ d, setD, arg = [] }) {
  // The address holds the tab and the open row, for example #finances/games/2026-12-21
  const tab = TABS.some(t => t[0] === arg[0]) ? arg[0] : 'pnl', at = arg[1] || '';
  const setTab = k => { window.location.hash = '#finances/' + k; };
  const [m, err] = useLoad('/api/money');
  const [l, lerr] = useLoad('/api/manage?part=ledger');
  const needs = tab === 'training' || tab === 'players' ? [l, lerr] : tab === 'games' ? [m && l, err || lerr] : [m, err];
  return <>
    <Head title="Finances" sub="All amounts in AED"><Tabs list={TABS} value={tab} onChange={setTab} label="Finance pages" /></Head>
    {!needs[0] ? <State err={needs[1]} /> : tab === 'pnl' ? <Pnl m={m} /> : tab === 'games' ? <Games m={m} l={l} at={at} /> : tab === 'training' ? <Training l={l} at={at} /> : tab === 'players' ? <Players l={l} at={at} /> : <Forecast m={m} d={d} setD={setD} />}
    <AgentStrip ids={['money-chaser', 'growth-report']} />
  </>;
}
const total = (m, from) => summarise({ games: m.games, training: m.training, kids: m.kids, expenses: m.expenses, from, to: SEASON_END, today: m.today });

function Pnl({ m }) {
  const [from, setFrom] = useState(MONEY_START);
  const s = useMemo(() => total(m, from), [m, from]);
  const now = m.today.slice(0, 7);
  const Line = (name, f, cls) => <tr key={name} className={cls}><th scope="row">{name}</th>{s.months.map(r => <td key={r.month} className={(r.month === now ? 'now ' : '') + (cls === 'net' ? tone(f(r)) : '')}>{aed(f(r))}</td>)}<td className={'sum ' + (cls === 'net' ? tone(s.net) : '')}>{aed(s.months.reduce((t, r) => t + f(r), 0))}</td></tr>;
  return <div className="mg-card">
    <h2>Profit and loss by month <Tabs label="Period" value={from} onChange={setFrom} list={[[MONEY_START, 'Since June 2026'], [SEASON_START, 'This season']]} /></h2>
    <div className="mg-scroll"><table className="mg-t">
      <thead><tr><th />{s.months.map(r => <th key={r.month} className={r.month === now ? 'now' : ''}>{month(r.month)}{r.month === now ? ' so far' : ''}</th>)}<th>Total</th></tr></thead>
      <tbody>
        {Line('Social games', r => r.socialIn)}{Line("Women's team", r => r.trainIn)}{Line('Kids & youth', r => r.kidsIn)}{Line('Money in', r => r.in, 'tot')}
        {Line('Social game courts', r => r.socialOut)}{Line("Women's team court and coach", r => r.trainOut)}{Line('Kids coaches and halls', r => r.kidsOut)}{Line('Other costs', r => r.otherOut)}{Line('Money out', r => r.out, 'tot')}
        {Line('Profit', r => r.net, 'net')}
      </tbody></table></div>
  </div>;
}

/** Opens a row named in the address and scrolls to it. */
function useRow(at) {
  const [open, setOpen] = useState(at);
  useEffect(() => { setOpen(at); if (at) document.querySelector('.mg-t [aria-expanded=true]')?.scrollIntoView({ block: 'center' }); }, [at]);
  return [open, setOpen];
}
const InAgenda = ({ date }) => <a className="mg-link" href={'#week/' + date}>Open in the weekly agenda</a>;

/** Table row that opens to show its people. */
function Fold({ label, cells, cols, open, onOpen, children }) {
  return <>
    <tr><th scope="row"><button className="mg-link" aria-expanded={open} onClick={onOpen}>{label}</button></th>{cells}</tr>
    {open && <tr className="det"><td colSpan={cols}>{children}</td></tr>}
  </>;
}

function Games({ m, l, at }) {
  const [open, setOpen] = useRow(at);
  const list = m.games.filter(g => !g.upcoming);
  const people = date => l.rows.filter(r => r.area === AREAS[0] && r.date === date);
  return <div className="mg-card"><h2>Every game <span>{list.length} played</span></h2>
    <p className="mg-dim">Press a date to see who signed up and what each person paid. Before 30 November 2026 the totals come from the checked game list, so they can differ a little from the sign-ups.</p>
    <div className="mg-scroll"><table className="mg-t">
      <thead><tr><th>Date</th><th>Paying players</th><th>In</th><th>Court</th><th>Profit</th></tr></thead>
      <tbody>{list.map(g => {
        const who = open === g.date ? people(g.date) : [];
        return <Fold key={g.date} label={fmt(g.date)} cols={5} open={open === g.date} onOpen={() => setOpen(open === g.date ? '' : g.date)}
          cells={<><td>{g.cancelled ? 'Cancelled' : g.paying}</td><td>{aed(g.income)}</td><td>{aed(g.cost)}</td><td className={tone(g.net)}>{aed(g.net)}</td></>}>
          {who.length ? <ul>{who.map(r => <li key={r.who}><span><a className="mg-link" href={'#finances/players/' + encodeURIComponent(r.who)}>{r.who}</a></span><span>{r.status}{r.method ? `, ${r.method.toLowerCase()}` : ''}</span><b className={r.owed || r.early ? 'neg' : ''}>{aed(r.due)}</b></li>)}</ul> : 'No sign-ups were recorded for this game. '}
          <InAgenda date={g.date} />
        </Fold>;
      })}</tbody>
      <tfoot><tr className="tot"><th scope="row">Total</th><td>{list.reduce((t, g) => t + g.paying, 0)}</td><td>{aed(list.reduce((t, g) => t + g.income, 0))}</td><td>{aed(list.reduce((t, g) => t + g.cost, 0))}</td><td>{aed(list.reduce((t, g) => t + g.net, 0))}</td></tr></tfoot>
    </table></div></div>;
}

function Training({ l, at }) {
  const [area, setArea] = useState('All'), [open, setOpen] = useRow(at);
  const list = l.sessions.filter(x => area === 'All' || x.area === area);
  return <div className="mg-card"><h2>Every session <Tabs label="Team" value={area} onChange={setArea} list={[['All', 'All'], [AREAS[1], AREAS[1]], [AREAS[2], AREAS[2]]]} /></h2>
    <p className="mg-dim">Press a date to see who came. Training is paid by package or by term, so income is in the P&amp;L and under each player, not per session.</p>
    <div className="mg-scroll"><table className="mg-t">
      <thead><tr><th>Date</th><th className="l">Session</th><th>Came</th><th>Cost</th><th>Cost per person</th></tr></thead>
      <tbody>{list.map(x => {
        const k = x.date + x.title, on = open === k || open === x.date;
        return <Fold key={k} label={fmt(x.date)} cols={5} open={on} onOpen={() => setOpen(on ? '' : k)}
          cells={<><td className="l">{x.title}</td><td>{x.count || '–'}</td><td>{aed(x.cost)}</td><td>{x.count ? aed(x.cost / x.count) : ''}</td></>}>
          {x.who?.length ? x.who.join(', ') : x.area === AREAS[2] ? 'Children’s names stay in the Kids pages.' : 'No names were recorded.'}{' '}<InAgenda date={x.date} />
        </Fold>;
      })}</tbody>
      <tfoot><tr className="tot"><th scope="row">Total</th><td /><td /><td>{aed(list.reduce((t, x) => t + x.cost, 0))}</td><td /></tr></tfoot>
    </table></div></div>;
}

function Players({ l, at }) {
  const [q, setQ] = useState(''), [owing, setOwing] = useState(at === 'owed'), [open, setOpen] = useRow(at === 'owed' ? '' : at);
  const all = useMemo(() => byPlayer(l.rows), [l]);
  const list = all.filter(p => (!owing || p.owed + p.early > 0) && p.who.toLowerCase().includes(q.trim().toLowerCase()));
  return <div className="mg-card">
    <h2>Payments per player <span>{aed(all.reduce((t, p) => t + p.owed, 0))} still owed</span></h2>
    <div className="mg-acts"><input type="search" aria-label="Search a player" placeholder="Search a player" value={q} onChange={e => setQ(e.target.value)} /><Tabs label="Show" value={owing} onChange={setOwing} list={[[false, 'Everyone'], [true, 'Not paid']]} /></div>
    <p className="mg-dim">Press a name to see each payment, since June 2026. “Old unpaid” is a game before 30 November that was never marked as paid. It may have been paid in cash, so it isn’t counted in the amount owed.</p>
    <div className="mg-scroll"><table className="mg-t">
      <thead><tr><th>Player</th>{AREAS.map(a => <th key={a}>{a}</th>)}<th>Paid</th><th>Owed</th><th>Old unpaid</th><th>Last payment</th></tr></thead>
      <tbody>{list.map(p => [
        <tr key={p.who}><th scope="row"><button className="mg-link" aria-expanded={open === p.who} onClick={() => setOpen(open === p.who ? '' : p.who)}>{p.who}</button></th>{AREAS.map(a => <td key={a}>{p.areas[a] ? aed(p.areas[a]) : '–'}</td>)}<td>{aed(p.paid)}</td><td className={p.owed ? 'neg' : ''}>{p.owed ? aed(p.owed) : '–'}</td><td>{p.early ? aed(p.early) : '–'}</td><td>{fmt(p.last, { day: 'numeric', month: 'short' })}</td></tr>,
        open === p.who && <tr key={p.who + '-d'} className="det"><td colSpan={8}><ul>{l.rows.filter(r => r.who === p.who).map((r, i) => <li key={i}><span><a className="mg-link" href={r.area === AREAS[0] ? '#finances/games/' + r.date : '#week/' + r.date}>{fmt(r.date)}</a></span><span>{r.area}: {r.what}</span><span>{r.status}{r.method ? `, ${r.method}` : ''}</span><b>{aed(r.paid || r.due)}</b></li>)}</ul></td></tr>,
      ])}</tbody>
    </table></div>
    {!list.length && <p className="mg-dim">Nobody matches.</p>}
  </div>;
}

function Forecast({ m, d, setD }) {
  const [pct, setPct] = useState({ Low: 80, Expected: 100, High: 120 });
  const [edit, setEdit] = useState(null);
  const s = useMemo(() => total(m, SEASON_START), [m]);
  const p = projectSeason(s, m.today);
  const coming = d.upcoming.reduce((t, x) => t + (Number(x.amount) || 0), 0), owed = s.owedKids + s.owedTraining + s.unpaidSocial;
  const post = b => api('/api/manage', { list: 'upcoming', ...b }).then(setD);
  const last = s.months.filter(r => r.month < m.today.slice(0, 7)).slice(-3), avg = f => last.reduce((t, r) => t + f(r), 0) / (last.length || 1);
  const inn = avg(r => r.in), out = avg(r => r.out - r.otherOut);
  return <>
    {p ? <div className="mg-three">{Object.entries(pct).map(([k, v]) => {
      const end = s.net + (inn * v / 100 - out) * p.monthsLeft + owed - coming;
      return <div key={k} className="mg-card"><h2>{k}</h2><p className={'mg-big ' + tone(end)}>{aed(end)}</p><p className="mg-dim">season result by 15 June 2027</p>
        <label>Income, % of the recent average<input id={'pct-' + k} type="number" min="0" max="500" value={v} onChange={e => setPct({ ...pct, [k]: Math.max(0, Number(e.target.value) || 0) })} /></label></div>;
    })}</div> : <div className="mg-card mg-dim">A forecast needs at least one complete month.</div>}
    {p && <div className="mg-card"><h2>How this is worked out</h2>
      <div className="mg-scroll"><table className="mg-t"><tbody>
        <tr><th scope="row">Season so far</th><td>{aed(s.net)}</td></tr>
        <tr><th scope="row">Usual income a month, average of {last.map(r => month(r.month)).join(', ')}</th><td>{aed(inn)}</td></tr>
        <tr><th scope="row">Usual courts and coaches a month</th><td>{aed(-out)}</td></tr>
        <tr><th scope="row">Months left after this one</th><td>{p.monthsLeft}</td></tr>
        <tr><th scope="row">Still owed to the club</th><td>{aed(owed)}</td></tr>
        <tr><th scope="row">Known costs coming up</th><td>{aed(-coming)}</td></tr>
      </tbody></table></div>
      <p className="mg-dim">New youth and school sign-ups are not included yet. This is a placeholder until the club’s objectives are agreed and the KPI Excel is connected.</p></div>}
    <div className="mg-card"><h2>Known costs coming up <button className="mg-btn" onClick={() => setEdit({})}>Add cost</button></h2>
      <p className="mg-dim">Delete a line once it has been paid and logged as an expense, so it isn’t counted twice.</p>
      <div className="mg-scroll"><table className="mg-t"><thead><tr><th>Item</th><th className="l">When</th><th>Amount</th><th className="l">Notes</th></tr></thead>
        <tbody>{d.upcoming.map(x => <tr key={x.id}><th scope="row"><button className="mg-link" onClick={() => setEdit(x)}>{x.item}</button></th><td className="l">{x.when}</td><td>{aed(x.amount)}</td><td className="l">{x.notes}</td></tr>)}</tbody>
        <tfoot><tr className="tot"><th scope="row">Total</th><td /><td>{aed(coming)}</td><td /></tr></tfoot></table></div></div>
    {edit && <Edit title={edit.id ? 'Edit ' + edit.item : 'Add a known cost'} item={edit} onClose={() => setEdit(null)} fields={[['item', 'Item', 'text'], ['when', 'When', 'text'], ['amount', 'Amount, AED', 'number'], ['notes', 'Notes', 'area']]}
      onSave={item => post({ action: 'save', id: edit.id, item })} onDelete={edit.id && (() => post({ action: 'delete', id: edit.id }))} />}
  </>;
}

'use client';
// Weekly agenda, hour by hour: what happened, what is secured, the KPI goals, and women's competitions.
import { useEffect, useRef, useState } from 'react';
import { addDays, weekday } from '@/lib/training';
import { expandPlan, placeDay, findClashes, spanDays, mins, names, hours, PLAN_TYPES } from '@/lib/agenda';
import { Head, State, Tabs, Edit, useLoad, api, aed, fmt, tone } from './ui';
import { AgentStrip } from './Agents';

const FIRST = 9, LAST = 23; // 9 am to 11 pm
const monday = d => addDays(d, -((weekday(d) + 6) % 7));
const clock = (t, short) => { if (mins(t) === null) return ''; const [h, m] = t.split(':').map(Number); return `${h % 12 || 12}${m || !short ? ':' + String(m).padStart(2, '0') : ''} ${h < 12 ? 'AM' : 'PM'}`; };
const span = x => (x.start ? `${clock(x.start, true).replace(/ [AP]M$/, '')} to ${clock(x.end, true)}` : 'Time to confirm');
const hourName = h => (h === 12 ? <b>Midday</b> : <>{h % 12 || 12} <small>{h < 12 ? 'AM' : 'PM'}</small></>);
const money = v => (v > 0 ? '+' : '') + aed(v);
const cls = x => (x.goal ? 'goal' : String(x.type).toLowerCase()) + (x.past && !x.now ? ' past' : '') + (x.confirm ? ' ask' : '');
const coachText = x => (x.coach ? x.coach + (x.coachOk ? '' : ' (suggested)') : x.past ? 'Not recorded' : 'Nobody yet');
const place = v => String(v).split(',')[0]; // the full address is in the details
const feeText = f => (/^\d+(\.\d+)?$/.test(f || '') ? f + ' AED' : f || '');

export default function Agenda({ d, setD, arg = [] }) {
  const [a, err] = useLoad('/api/manage?part=agenda');
  const [view, setView] = useState('week'), [goals, setGoals] = useState(true), [who, setWho] = useState(arg[1] || '');
  const [open, setOpen] = useState(null), [edit, setEdit] = useState(null);
  const day = /^\d{4}-\d{2}-\d{2}$/.test(arg[0] || '') ? arg[0] : d.today;
  useEffect(() => { setWho(arg[1] || ''); }, [arg[1]]);
  if (!a) return <State err={err} />;

  const go = date => { window.location.hash = `#week/${date}${who ? '/' + encodeURIComponent(who) : ''}`; };
  const from = monday(day), days = Array.from({ length: 7 }, (_, i) => addDays(from, i)), to = days[6];
  const past = a.past.filter(x => x.date >= from && x.date <= to);
  const done = new Set(past.map(x => x.type + x.date));
  // Games published in the app replace the plan's usual social game on that date
  const pub = (a.published || []).filter(x => x.date >= from && x.date <= to && !done.has('Social' + x.date));
  const pubDays = new Set(pub.map(x => x.date));
  const coming = to < a.today ? [] : [...expandPlan({ plan: d.plan, changes: d.changes, events: a.events, from: from > a.today ? from : a.today, to })
    .filter(x => !(x.date === a.today && done.has(x.type + x.date) && !x.goal) && !(x.type === 'Social' && !x.goal && pubDays.has(x.date))), ...pub];
  const all = [...past, ...coming].filter(x => goals || !x.goal);
  const items = all.filter(x => !who || names(x.coach).includes(who));
  const people = [...new Set([...d.team.filter(p => p.kind === 'Coach').map(p => p.name), ...d.plan.flatMap(p => names(p.coach))])];
  const bars = [
    ...d.comps.filter(c => c.start).map(c => ({ key: c.id, date: c.start, end: c.end, title: c.title, kind: 'comp', link: c.link, note: c.status })),
    ...a.events.map(e => ({ key: e.id, date: e.date, end: e.end, title: e.title, kind: e.type === 'Tournament' ? 'comp' : 'free' })),
    ...d.campaigns.filter(c => c.start && c.status !== 'Done').map(c => ({ key: c.id, date: c.start, end: c.end, title: c.title, kind: 'ad', to: '#marketing' })),
    ...items.filter(x => !x.start).map(x => ({ key: x.key, date: x.date, title: x.title, kind: cls(x), item: x })),
  ].map(b => ({ ...b, end: b.end && b.end > b.date ? b.end : b.date })).filter(b => b.date <= to && b.end >= from);

  const [m1, y1] = [fmt(from, { month: 'long' }), from.slice(0, 4)], m2 = fmt(to, { month: 'long' });
  const post = b => api('/api/manage', b).then(setD);
  return <>
    <Head title={<>{m1}{m2 !== m1 && ` to ${m2}`} <span>{to.slice(0, 4) !== y1 ? `${y1}/${to.slice(2, 4)}` : y1}</span></>}>
      <Tabs label="View" value={view} onChange={setView} list={[['week', 'Week'], ['coaches', 'Coaches'], ['comps', 'Competitions']]} />
      <button className="mg-btn" onClick={() => setEdit({ status: 'Secured' })}>Add activity</button>
      <input type="date" aria-label="Go to a date" value={day} onChange={e => e.target.value && go(e.target.value)} />
      <span className="mg-nav"><button aria-label="Previous week" onClick={() => go(addDays(from, -7))}>‹</button><button onClick={() => go(a.today)}>Today</button><button aria-label="Next week" onClick={() => go(addDays(from, 7))}>›</button></span>
    </Head>
    {view !== 'comps' && <div className="ag-key">
      {[['social', 'Social games'], ['ladies', "Women's team"], ['asa', 'After-school'], ['academy', 'Youth club']].map(([k, l]) => <span key={k}><i className={'ag-' + k} />{l}</span>)}
      <button aria-pressed={goals} onClick={() => setGoals(!goals)}><i className="ag-goal" />KPI goals {goals ? 'shown' : 'hidden'}</button>
      <span><i className="ag-comp" />Competitions</span>
      <label>Coach <select value={who} onChange={e => { setWho(e.target.value); window.history.replaceState(null, '', `#week/${day}${e.target.value ? '/' + encodeURIComponent(e.target.value) : ''}`); }}><option value="">Everyone</option>{people.map(p => <option key={p}>{p}</option>)}</select></label>
    </div>}
    {view === 'week' ? <Week {...{ days, day, items, bars, today: a.today, go, onOpen: setOpen }} />
      : view === 'coaches' ? <Coaches {...{ days, items: all.filter(x => !x.past), people, onOpen: setOpen, d }} /> : <Competitions {...{ d, post, go }} />}
    {open && <Details x={open} d={d} onClose={() => setOpen(null)} onEdit={e => { setOpen(null); setEdit(e); }} />}
    {edit && <PlanEdit edit={edit} d={d} post={post} onClose={() => setEdit(null)} />}
    <AgentStrip ids={['social-game-check', 'lapsed-players']} />
  </>;
}

function Week({ days, day, items, bars, today, go, onOpen }) {
  const lanes = [];
  for (const b of [...bars].sort((x, y) => x.date.localeCompare(y.date) || y.end.localeCompare(x.end))) {
    const s = Math.max(0, days.indexOf(b.date)), e = b.end > days[6] ? 6 : days.indexOf(b.end);
    let l = lanes.findIndex(x => x.every(o => o.e < s || o.s > e)); if (l < 0) { l = lanes.length; lanes.push([]); }
    lanes[l].push({ ...b, s, e });
  }
  const bar = b => {
    const p = { className: 'ag-bar ag-' + b.kind.replace(/ /g, ' ag-'), title: [b.title, b.note].filter(Boolean).join(', ') };
    return b.link ? <a {...p} href={b.link} target="_blank" rel="noreferrer">{b.title} ↗</a> : b.to ? <a {...p} href={b.to}>{b.title}</a> : b.item ? <button {...p} onClick={() => onOpen(b.item)}>{b.title}</button> : <span {...p}>{b.title}</span>;
  };
  const now = new Date(Date.now() + 4 * 3600e3), nowTop = now.getUTCHours() + now.getUTCMinutes() / 60 - FIRST; // Abu Dhabi time
  return <div className="ag">
    <div className="ag-row ag-days"><div />{days.map(x => <button key={x} className={(x === day ? 'on ' : '') + (x === today ? 'now ' : '')} onClick={() => go(x)}>{fmt(x, { weekday: 'short' })} <b>{Number(x.slice(8))}</b></button>)}</div>
    <div className="ag-all" style={{ gridTemplateRows: `repeat(${lanes.length || 1}, auto)` }}><div className="ag-h">all-day</div>
      {lanes.flatMap((l, i) => l.map(b => <div key={b.key} className={days.indexOf(day) >= b.s && days.indexOf(day) <= b.e ? 'on' : ''} style={{ gridRow: i + 1, gridColumn: `${b.s + 2} / ${b.e + 3}` }}>{bar(b)}</div>))}
    </div>
    <div className="ag-row ag-body">
      <div className="ag-hours">{Array.from({ length: LAST - FIRST + 1 }, (_, i) => <span key={i} style={{ top: `calc(var(--h) * ${i})` }}>{hourName(FIRST + i)}</span>)}</div>
      {days.map(x => <div key={x} className={'ag-col' + (x === day ? ' on' : '') + ([0, 6].includes(weekday(x)) ? ' we' : '')}>
        {x === today && nowTop > 0 && nowTop < LAST - FIRST && <hr style={{ top: `calc(var(--h) * ${nowTop})` }} />}
        {placeDay(items.filter(i => i.date === x && i.start)).map(({ item: e, col, cols }) => {
          const top = Math.max(0, mins(e.start) / 60 - FIRST), h = mins(e.end) / 60 - FIRST - top;
          return <button key={e.key} className={'ag-ev ag-' + cls(e).replace(/ /g, ' ag-')} onClick={() => onOpen(e)}
            style={{ top: `calc(var(--h) * ${top})`, height: `calc(var(--h) * ${h} - 2px)`, left: `${col / cols * 100}%`, width: `calc(${100 / cols}% - 3px)` }}>
            <b>{e.title}</b><span>{span(e)}{e.usual === false ? ' (usual time)' : ''}</span>
            {hours(e) > 1 && <span>{e.venue ? place(e.venue) : 'Venue not recorded'}</span>}<span>{hours(e) > 1 && cols === 1 && (e.type === 'Social' ? 'Host: ' : 'Coach: ')}{coachText(e)}</span>{e.fee && <span>{feeText(e.fee)}{/^\d/.test(e.fee) && ' a player'}</span>}
            {e.net !== undefined ? <span className={'pl ' + tone(e.net)}>P&amp;L {e.now ? 'so far ' : e.about ? 'about ' : ''}{money(e.net)}</span> : e.perNight && <span className="pl">{e.goal ? 'Goal' : 'Average'} {money(Number(e.perNight))}</span>}
          </button>;
        })}
      </div>)}
    </div>
  </div>;
}

const Pop = ({ title, onClose, children }) => {
  const ref = useRef(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  return <dialog ref={ref} className="mg-dlg" onClose={onClose} aria-label={title} onClick={e => { if (e.target === ref.current) ref.current.close(); }}><div className="ag-pop"><h2>{title}</h2>{children}<div className="mg-acts"><button className="mg-btn" onClick={() => ref.current.close()}>Close</button></div></div></dialog>;
};

function Details({ x, d, onClose, onEdit }) {
  const p = d.plan.find(q => q.id === x.planId), row = (k, v) => v !== undefined && v !== '' && <><dt>{k}</dt><dd>{v}</dd></>;
  const coach = x.coach && (x.coachUsual ? `${x.coach} (usual coach)` : coachText(x));
  return <Pop title={x.title} onClose={onClose}>
    <p><span className={'ag-tag ag-' + (x.goal ? 'goal' : String(x.type).toLowerCase())}>{x.now ? 'Today' : x.past ? 'Took place' : x.goal ? 'KPI goal, not secured' : 'Secured'}</span></p>
    <dl>
      {row('When', `${fmt(x.date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}, ${span(x)}`)}{row('Where', x.venue || 'Not recorded')}
      {row(x.type === 'Social' ? 'Host' : 'Coach', coach || coachText(x))}{row('Fee per player', feeText(x.fee))}{row(x.goal ? 'Players needed' : 'Players', x.past ? x.count : x.players)}
      {x.income !== undefined && row('Money in', `${x.about ? 'about ' : ''}${aed(x.income)} AED`)}{x.cost !== undefined && row('Cost', `${aed(x.cost)} AED`)}
      {x.net !== undefined && row(x.now ? 'P&L so far' : 'P&L', <b className={tone(x.net)}>{x.about ? 'about ' : ''}{money(x.net)} AED</b>)}
      {!x.past && x.perNight && row(x.goal ? 'P&L goal' : 'Average P&L so far', `${money(Number(x.perNight))} AED a session`)}
      {row('To check', x.confirm)}{row('Notes', x.notes)}
    </dl>
    {x.about && <p className="mg-dim">Women’s players pay by package, so each night gets an average share per player.</p>}
    {x.past && x.income === undefined && x.type === 'Social' && <p className="mg-dim">Only the sign-ups were recorded for this game, not the money.</p>}
    <div className="mg-acts">
      {x.link && <a className="mg-btn" href={'#' + x.link}>Who came and paid</a>}
      {names(x.coach).length > 0 && <a className="mg-btn" href="#team">Team org</a>}
      {p && <button className="mg-btn" onClick={() => onEdit({ planId: p.id, date: x.date, id: x.changeId, start: x.start, end: x.end, venue: x.venue, coach: x.coach, one: true })}>Change this date</button>}
      {p && <button className="mg-btn" onClick={() => onEdit(p)}>Change every week</button>}
    </div>
  </Pop>;
}

function PlanEdit({ edit, d, post, onClose }) {
  const team = d.team.map(p => p.name), time = [['start', 'Start', 'time'], ['end', 'End', 'time'], ['venue', 'Venue', 'text', [...new Set(d.plan.map(p => p.venue).filter(Boolean))]], ['coach', 'Coach or host', 'text', team]];
  if (edit.one) return <Edit title={`Change ${fmt(edit.date)}`} item={{ ...edit, off: 'N' }} onClose={onClose} fields={[...time, ['off', 'This date', 'select', [['N', 'Goes ahead'], ['Y', 'Cancelled']]]]}
    onSave={v => post({ action: 'save', list: 'changes', id: edit.id || undefined, item: { ...v, planId: edit.planId, date: edit.date } })} onDelete={edit.id && (() => post({ action: 'delete', list: 'changes', id: edit.id }))} />;
  return <Edit title={edit.id ? 'Change ' + edit.title : 'Add an activity'} item={edit} onClose={onClose}
    fields={[['title', 'Activity', 'text'], ['type', 'Type', 'select', PLAN_TYPES], ['status', 'Status', 'select', [['Secured', 'Secured'], ['Goal', 'KPI goal, not secured']]], ['days', 'Days, for example Tue,Thu', 'text'], ...time, ['coachOk', 'Coach', 'select', [['N', 'Suggested'], ['Y', 'Confirmed']]], ['fee', 'Fee per player, AED', 'text'], ['from', 'First date', 'date'], ['to', 'Last date', 'date'], ['breaks', 'School breaks', 'select', [['N', 'Stops'], ['Y', 'May still run']]], ['players', 'Players', 'text'], ['perNight', 'Profit per session, AED', 'text'], ['notes', 'Notes', 'area']]}
    onSave={item => post({ action: 'save', list: 'plan', id: edit.id, item })} onDelete={edit.id && (() => post({ action: 'delete', list: 'plan', id: edit.id }))} />;
}

function Coaches({ days, items, people, onOpen, d }) {
  const clashes = findClashes(items), rows = [...people, ''];
  const of = (p, x) => items.filter(i => (!x || i.date === x) && (p ? names(i.coach).includes(p) : !names(i.coach).length)).sort((a, b) => (a.start || '').localeCompare(b.start || ''));
  const role = p => d.team.find(t => t.name === p)?.role;
  return <div className="mg-card"><h2>Who is where this week <span>Upcoming sessions only</span></h2>
    {clashes.map((c, i) => <p key={i} className="neg">{c.coach}, {fmt(c.a.date)}: {c.a.title} and {c.b.title} are {c.why === 'at the same time' ? c.why : 'too close, ' + c.why}.</p>)}
    {!clashes.length && <p className="pos">No coach is booked twice, and everyone has time to travel.</p>}
    <div className="mg-scroll"><table className="mg-t ag-who"><thead><tr><th>Coach or host</th>{days.map(x => <th key={x} className="l">{fmt(x)}</th>)}<th>Hours</th></tr></thead>
      <tbody>{rows.map(p => (p || of('').length) ? <tr key={p || 'none'}><th scope="row">{p ? <a className="mg-link" href="#team">{p}</a> : <span className="neg">Nobody yet</span>}{p && role(p) && <small>{role(p)}</small>}</th>
        {days.map(x => <td key={x} className="l">{of(p, x).map(i => <button key={i.key} className={'ag-chip ag-' + cls(i).replace(/ /g, ' ag-')} onClick={() => onOpen(i)}><b>{span(i)}</b>{i.title}<small>{place(i.venue)}</small></button>)}</td>)}
        <td>{of(p).reduce((t, i) => t + hours(i), 0) || '–'}</td></tr> : null)}</tbody></table></div>
  </div>;
}

function Competitions({ d, post, go }) {
  const [edit, setEdit] = useState(null);
  const list = [...d.comps].sort((a, b) => (a.start || '9').localeCompare(b.start || '9'));
  return <div className="mg-card"><h2>Women’s competitions <button className="mg-btn" onClick={() => setEdit({})}>Add competition</button></h2>
    <div className="mg-scroll"><table className="mg-t"><thead><tr><th>Competition</th><th className="l">City</th><th className="l">Dates</th><th className="l">Status</th><th className="l">Notes</th><th /></tr></thead>
      <tbody>{list.map(c => <tr key={c.id}><th scope="row">{c.link ? <a className="mg-link" href={c.link} target="_blank" rel="noreferrer">{c.title} ↗</a> : c.title}</th><td className="l">{c.city}</td>
        <td className="l">{c.start ? <button className="mg-link" onClick={() => go(c.start)}>{fmt(c.start, { day: 'numeric', month: 'short', year: 'numeric' })}{c.end && c.end !== c.start ? ' to ' + fmt(c.end, { day: 'numeric', month: 'short', year: 'numeric' }) : ''}</button> : 'Not announced'}</td>
        <td className="l">{c.status}</td><td className="l">{c.notes}</td><td><button className="mg-link" onClick={() => setEdit(c)}>Edit</button></td></tr>)}</tbody></table></div>
    {!list.length && <p className="mg-dim">Add the first competition. Once it has dates, it shows on the agenda in light pink.</p>}
    {edit && <Edit title={edit.id ? 'Edit ' + edit.title : 'Add a competition'} item={edit} onClose={() => setEdit(null)} fields={[['title', 'Competition', 'text'], ['city', 'City', 'text'], ['start', 'First day', 'date'], ['end', 'Last day', 'date'], ['status', 'Status', 'text'], ['link', 'Link, starting with https://', 'url'], ['notes', 'Notes', 'area']]}
      onSave={item => post({ action: 'save', list: 'comps', id: edit.id, item })} onDelete={edit.id && (() => post({ action: 'delete', list: 'comps', id: edit.id }))} />}
  </div>;
}

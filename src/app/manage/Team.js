'use client';
// Org chart of the team and volunteers, and the responsibilities board.
import { useState } from 'react';
import { Head, State, Edit, useLoad, api, fmt } from './ui';

function Branch({ list, all, onPick }) {
  return <ul>{list.map(p => {
    const under = all.filter(x => x.reportsTo === p.id);
    return <li key={p.id}>
      <button className={'mg-person ' + p.kind.toLowerCase()} onClick={() => onPick(p)}><b>{p.name}</b><span>{p.role || p.kind}</span>{p.area && <small>{p.area}</small>}<em>{p.kind}</em></button>
      {under.length > 0 && <Branch list={under} all={all} onPick={onPick} />}
    </li>;
  })}</ul>;
}

export default function Team({ d, setD }) {
  const [edit, setEdit] = useState(null);
  const count = k => d.team.filter(p => p.kind === k).length;
  const post = b => api('/api/manage', { list: 'team', ...b }).then(setD);
  const tops = d.team.filter(p => !d.team.some(x => x.id === p.reportsTo));
  return <>
    <Head title="Team org & benefits" sub={`${d.team.length} people, ${count('Volunteer')} of them volunteers`}><button className="mg-btn go" onClick={() => setEdit({})}>Add person</button></Head>
    <div className="mg-card">
      {d.team.length ? <div className="mg-scroll"><div className="mg-org"><Branch list={tops} all={d.team} onPick={setEdit} /></div></div>
        : <p className="mg-dim">Start with the owner, then add each person and who they report to.</p>}
    </div>
    {(() => {
      // One list of people: everyone with an app login should also be in the team, so they can be picked everywhere
      const inTeam = n => d.team.some(p => p.name.trim().toLowerCase() === n.trim().toLowerCase());
      const kindOf = r => (r.includes('admin') || r.includes('growth') ? 'Administrator' : r.includes('ladies') || r.includes('kids') ? 'Coach' : 'Volunteer');
      const ROLE = { admin: 'Admin', growth: 'Growth', host: 'Host', ladies: "Women's coach", kids: 'Kids coach', schools: 'School calls', volunteer: 'Volunteer' };
      const logins = d.logins || [], missing = logins.filter(u => !inTeam(u.name));
      return logins.length > 0 && <div className="mg-card"><h2>App logins <span>{missing.length ? `${missing.length} not in the team yet` : 'everyone is in the team'}</span></h2>
        <div className="mg-scroll"><table className="mg-t"><tbody>{logins.map(u => <tr key={u.name}><th scope="row">{u.name}</th><td className="l">{u.roles.map(r => ROLE[r] || r).join(', ')}</td>
          <td>{inTeam(u.name) ? <span className="mg-dim">In the team</span> : <button className="mg-link" onClick={() => setEdit({ name: u.name, kind: kindOf(u.roles), role: u.roles.map(r => ROLE[r] || r).join(', ') })}>Add to the team</button>}</td></tr>)}</tbody></table></div>
        <p className="mg-dim" style={{ marginTop: 8 }}>The team list is the one list of people: coaches in the agenda, who holds club material and campaign owners are picked from it.</p>
      </div>;
    })()}
    <div className="mg-card"><h2>Benefits</h2><p className="mg-dim">To be designed.</p></div>
    {edit && <Edit title={edit.id ? 'Edit ' + edit.name : 'Add a person'} item={edit} onClose={() => setEdit(null)}
      fields={[['name', 'Name', 'text'], ['role', 'Role', 'text'], ['kind', 'Type', 'select', d.kinds], ['reportsTo', 'Reports to', 'select', [['', 'Nobody'], ...d.team.filter(p => p.id !== edit.id).map(p => [p.id, p.name])]], ['area', 'Looks after', 'text'], ['since', 'Since', 'date'], ['notes', 'Notes', 'area']]}
      onSave={item => post({ action: 'save', id: edit.id, item })} onDelete={edit.id && (() => post({ action: 'delete', id: edit.id }))}>
      {edit.id && <div className="mg-acts"><a className="mg-btn" href={`#week/${d.today}/${encodeURIComponent(edit.name)}`}>Weekly agenda</a><a className="mg-btn" href="#board">Tasks</a><a className="mg-btn" href={'#material/' + encodeURIComponent(edit.name)}>Club material held</a></div>}
    </Edit>}
  </>;
}

// The page that goes with each to-do area
const PAGE_OF = { Marketing: 'marketing', Admin: 'finances', 'Social games': 'week', "Women's team": 'week', Kids: 'week' };

// One column per administrator. Cards are the jobs from the To do list, so there is no second list to keep.
export function Board({ d }) {
  const [t, err, setT] = useLoad('/api/todo');
  const [add, setAdd] = useState(null), [msg, setMsg] = useState('');
  if (!t) return <State err={err} />;
  const who = j => j.by || (j.for === 'Anyone' ? '' : j.for);
  const names = [...new Set([...d.admins, ...t.jobs.map(who).filter(Boolean)])];
  // Your own column first, then whoever has tasks, the unassigned ones, and people with none
  const rank = p => (p === d.me ? 0 : !p ? 2 : t.jobs.some(j => who(j) === p) ? 1 : 3);
  const people = [...names, ''].sort((a, b) => rank(a) - rank(b));
  const act = b => api('/api/todo', b).then(j => { setMsg(''); setT(j); });
  const quick = b => act(b).catch(e => setMsg(e.message));
  const save = (j, to) => act({ action: 'save', id: j.id, title: j.title, details: j.details, area: j.area, weekly: j.weekly, for: to });
  const Card = j => {
    const state = j.status === 'Done' ? 'Done' : j.status === 'Taken' ? 'Agreed' : who(j) ? 'Assigned' : 'Open';
    return <div key={j.id} className={'mg-job ' + state.toLowerCase()}>
      <b>{j.title}</b><small>{PAGE_OF[j.area] ? <a href={'#' + PAGE_OF[j.area]}>{j.area}</a> : j.area}{j.old ? ', from an earlier week' : j.next ? ', next week' : ''}</small>{j.details && <p>{j.details}</p>}
      <div className="mg-acts"><span className="mg-pill">{state}</span>
        {!j.status && (!who(j) || who(j) === d.me) && <button className="mg-link" onClick={() => quick({ action: 'take', id: j.id })}>I’ll do it</button>}
        {j.status === 'Taken' && <button className="mg-link" onClick={() => quick({ action: 'done', id: j.id })}>Mark done</button>}
        {!j.status && t.planner && <button className="mg-link" onClick={() => setAdd(j)}>Edit</button>}
      </div>
    </div>;
  };
  return <>
    <Head title="Responsibilities board" sub="“Agreed” means the person took the task on. “Assigned” means they haven’t confirmed yet."><button className="mg-btn go" onClick={() => setAdd({})}>Add task</button></Head>
    {msg && <div className="mg-card neg" role="alert">{msg}</div>}
    <div className="mg-board">
      {people.map(p => {
        const jobs = t.jobs.filter(j => who(j) === p).sort((a, b) => (a.status === 'Done') - (b.status === 'Done'));
        return <section key={p} className="mg-col"><h2>{p ? <a className="mg-link" href="#team">{p}</a> : 'Nobody yet'} <span>{jobs.filter(j => j.status !== 'Done').length} to do</span></h2>{jobs.map(Card)}{!jobs.length && <p className="mg-dim">No tasks</p>}</section>;
      })}
    </div>
    {add && <Edit title={add.id ? 'Edit task' : 'Add a task'} item={add} onClose={() => setAdd(null)}
      fields={[['title', 'Task', 'text'], ['for', 'Assign to', 'select', ['Anyone', ...t.people]], ['area', 'Area', 'select', t.areas], ['details', 'Details', 'area']]}
      onSave={v => save({ ...add, ...v }, v.for)} onDelete={add.id && (() => act({ action: 'delete', id: add.id }))} />}
  </>;
}

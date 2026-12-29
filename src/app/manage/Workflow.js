'use client';
// Workflow: the club's tools and accounts (one list of links, also shown on the app's home screen),
// club material, and marketing campaigns with the social media accounts.
import { useState } from 'react';
import Icon from '../Icons';
import { BRANDS } from './brands';
import { Head, Edit, api, aed, fmt } from './ui';
import { AgentStrip } from './Agents';

// id, name, group, what it's for, default link
const SERVICES = [
  ['drive', 'Club Drive', 'Office', 'Contracts, finance, schools and sponsors', h => h.files],
  ['photos', 'Photos & videos', 'Office', 'Club media folder', h => h.media, 'drive'],
  ['gmail', 'Club email', 'Office', 'The official inbox', () => 'https://mail.google.com/mail/?authuser=info@oasisvolleyballclub.com'],
  ['gcal', 'Club calendar', 'Office', 'One shared calendar for halls, schools and meetings'],
  ['instagram', 'Instagram', 'Social media', 'Players and parents', h => h.instagram || 'https://www.instagram.com/oasisvolleyballclub'],
  ['linkedin', 'LinkedIn page', 'Social media', 'Sponsors and school decision makers'],
  ['whatsapp', 'WhatsApp Business', 'Social media', 'Community channel, away from personal numbers'],
  ['tiktok', 'TikTok', 'Social media', 'Reuse the reels to reach teenagers'],
  ['youtube', 'YouTube', 'Social media', 'Match videos and highlights for sponsors'],
  ['facebook', 'Facebook page', 'Social media', 'Parents’ groups, and needed for Instagram ads'],
  ['website', 'Website', 'Public pages and tools', 'oasisvolleyballclub.com', h => h.website || 'https://www.oasisvolleyballclub.com', 'globe'],
  ['signup', 'Sign-up page', 'Public pages and tools', 'Where players sign up for games', h => h.signup || 'https://volleyball-signup.vercel.app', 'link'],
  ['links', 'Links page', 'Public pages and tools', 'The link in the Instagram bio', () => 'https://www.oasisvolleyballclub.com/links', 'link'],
  ['google', 'Google Business Profile', 'Public pages and tools', 'Shows the club on Maps, with reviews'],
  ['canva', 'Canva', 'Marketing tools', 'Posters and post designs', () => 'https://www.canva.com'],
  ['metricool', 'Metricool', 'Marketing tools', 'Schedules posts and tracks results', () => 'https://app.metricool.com', 'chart'],
];
const linkOf = (d, s) => d.links[s[0]] || s[4]?.(d.hub) || '';
function Logo({ s }) {
  const b = BRANDS[s[5] || s[0]];
  return b ? <svg viewBox="0 0 24 24" width="38" height="38" aria-hidden="true"><path d={b[1]} fill={b[0]} /></svg> : <Icon n={s[5]} size={38} />;
}

function Bubbles({ d, setD, groups }) {
  const [edit, setEdit] = useState(null);
  return <>
    {groups.map(g => <div key={g} className="mg-card"><h2>{g}</h2><div className="mg-bubs">
      {SERVICES.filter(s => s[2] === g).map(s => {
        const url = linkOf(d, s), body = <><span className="mg-bub"><Logo s={s} /></span><b>{s[1]}</b><small>{s[3]}</small></>;
        return <div key={s[0]} className={url ? '' : 'off'}>
          {url ? <a href={url} target="_blank" rel="noreferrer">{body}</a> : <button onClick={() => setEdit(s)}>{body}</button>}
          <button className="mg-link" onClick={() => setEdit(s)} aria-label={(url ? 'Change the link for ' : 'Add a link for ') + s[1]}>{url ? 'Change link' : 'Not set up yet: add link'}</button>
        </div>;
      })}
    </div></div>)}
    {edit && <Edit title={edit[1]} item={{ url: linkOf(d, edit) }} onClose={() => setEdit(null)} fields={[['url', 'Link, starting with https://', 'url']]} onSave={v => api('/api/manage', { action: 'link', id: edit[0], url: v.url }).then(setD)} />}
  </>;
}

// Club tools & material: the office links and public pages (the one list of links, also shown on the app's home screen),
// then the club's equipment. Marketing tools and social accounts are on the Marketing page.
export default function Workflow({ d, setD, arg }) {
  const GROUPS = ['Office', 'Public pages and tools'], WORK = SERVICES.filter(s => GROUPS.includes(s[2])), on = WORK.filter(s => linkOf(d, s)).length;
  return <><Head title="Club tools & material" sub={`${on} of ${WORK.length} tools linked. These links also show on the app's home screen.`} /><Bubbles d={d} setD={setD} groups={GROUPS} /><Material d={d} setD={setD} arg={arg} sub /></>;
}

const STATUS = ['Idea', 'Planned', 'Live', 'Done'];
export function Marketing({ d, setD }) {
  const [edit, setEdit] = useState(null);
  const post = b => api('/api/manage', { list: 'campaigns', ...b }).then(setD);
  return <>
    <Head title="Marketing" sub="Campaigns, social media accounts and marketing tools"><button className="mg-btn go" onClick={() => setEdit({})}>Add campaign</button></Head>
    <div className="mg-board four">{STATUS.map(st => {
      const list = d.campaigns.filter(c => c.status === st).sort((a, b) => (a.start || '9').localeCompare(b.start || '9'));
      return <section key={st} className="mg-col"><h2>{st} <span>{list.length}</span></h2>{list.map(c => <button key={c.id} className="mg-job" onClick={() => setEdit(c)}><b>{c.title}</b><small>{[c.start && fmt(c.start, { day: 'numeric', month: 'short' }) + (c.end ? ' to ' + fmt(c.end, { day: 'numeric', month: 'short' }) : ''), c.channels].filter(Boolean).join(', ')}</small>{c.goal && <p>{c.goal}</p>}{c.owner && <small>{c.owner}</small>}</button>)}{!list.length && <p className="mg-dim">None</p>}</section>;
    })}</div>
    <Bubbles d={d} setD={setD} groups={['Social media', 'Marketing tools']} />
    <AgentStrip ids={['social-media-plan', 'game-announcement', 'group-photo-story']} all={!d.mediaOnly} />
    {edit && <Edit title={edit.id ? 'Edit campaign' : 'Add a campaign'} item={edit} onClose={() => setEdit(null)}
      fields={[['title', 'Campaign', 'text'], ['channels', 'Channels', 'text'], ['status', 'Status', 'select', STATUS], ['start', 'Start', 'date'], ['end', 'End', 'date'], ['owner', 'Who', 'text', d.team.map(p => p.name)], ['goal', 'Goal', 'text'], ['link', 'Link to the design or brief', 'url']]}
      onSave={item => post({ action: 'save', id: edit.id, item })} onDelete={edit.id && (() => post({ action: 'delete', id: edit.id }))} />}
  </>;
}

const CATS = ['Balls', 'Nets and court', 'Sound', 'Posters and banners', 'Wristbands and bibs', 'Clothing', 'Electronics', 'First aid', 'Other'];
export function Material({ d, setD, arg = [], sub }) {
  const [edit, setEdit] = useState(null), [q, setQ] = useState(arg[0] || ''), [msg, setMsg] = useState('');
  const post = b => api('/api/manage', { list: 'material', ...b }).then(setD);
  const worth = x => (Number(x.qty) || 1) * (Number(x.value) || 0);
  const list = d.material.filter(x => `${x.item} ${x.category} ${x.holder} ${x.serial}`.toLowerCase().includes(q.trim().toLowerCase()));
  const missing = d.material.filter(x => x.value === '').length;
  const copy = () => {
    const safe = v => String(v).replace(/[\t\n]/g, ' ').replace(/^[=+\-@]/, "'$&");
    const rows = [['Item', 'Category', 'Quantity', 'Value each (AED)', 'Total (AED)', 'Serial or mark', 'Condition', 'Given to', 'Given on', 'Kept at', 'Notes'], ...d.material.map(x => [x.item, x.category, x.qty, x.value, x.value === '' ? '' : worth(x), x.serial, x.condition, x.holder, x.given, x.place, x.notes])];
    navigator.clipboard.writeText(rows.map(r => r.map(safe).join('\t')).join('\n')).then(() => setMsg('Copied. Paste it into Excel or Sheets.'), () => setMsg('Your browser blocked copying.'));
  };
  return <>
    <Head title={sub ? <span style={{ fontSize: '0.8em', fontWeight: 700 }}>Club material</span> : 'Club Material'} sub={`Total value ${aed(d.material.reduce((t, x) => t + worth(x), 0))} AED${missing ? `, ${missing} without a value yet` : ''}`}>
      <button className="mg-btn" onClick={copy}>Copy for insurance</button><button className="mg-btn go" onClick={() => setEdit({ qty: 1 })}>Add item</button></Head>
    {msg && <p role="status">{msg}</p>}
    <div className="mg-card">
      <input type="search" aria-label="Search material" placeholder="Search an item or a person" value={q} onChange={e => setQ(e.target.value)} />
      <div className="mg-scroll"><table className="mg-t">
        <thead><tr><th>Item</th><th className="l">Category</th><th>Quantity</th><th>Value each</th><th>Total</th><th className="l">Given to</th><th className="l">Kept at</th><th className="l">Condition</th></tr></thead>
        <tbody>{list.map(x => <tr key={x.id}><th scope="row"><button className="mg-link" onClick={() => setEdit(x)}>{x.item}</button></th><td className="l">{x.category}</td><td>{x.qty}</td><td>{x.value === '' ? 'To add' : aed(x.value)}</td><td>{x.value === '' ? '–' : aed(worth(x))}</td><td className="l">{x.holder ? <>{x.holder}{x.given && <small>since {fmt(x.given, { day: 'numeric', month: 'short', year: 'numeric' })}</small>}</> : 'Nobody'}</td><td className="l">{x.place}</td><td className="l">{x.condition}</td></tr>)}</tbody>
      </table></div>
      {!list.length && <p className="mg-dim">{d.material.length ? 'Nothing matches.' : 'Add the first item: balls, speakers, posters, wristbands.'}</p>}
    </div>
    {edit && <Edit title={edit.id ? 'Edit ' + edit.item : 'Add an item'} item={edit} onClose={() => setEdit(null)}
      fields={[['item', 'Item', 'text'], ['category', 'Category', 'select', CATS], ['qty', 'Quantity', 'number'], ['value', 'Value each, AED', 'number', null, d.admin ? '' : 'Only the owner can set the value.'], ['holder', 'Given to', 'text', d.team.map(p => p.name)], ['given', 'Given on', 'date'], ['place', 'Kept at', 'text'], ['condition', 'Condition', 'select', ['Not checked', 'Good', 'Worn', 'Broken', 'Lost or stolen']], ['serial', 'Serial number or mark', 'text'], ['notes', 'Notes', 'area']]}
      onSave={item => post({ action: 'save', id: edit.id, item })} onDelete={edit.id && (() => post({ action: 'delete', id: edit.id }))} />}
  </>;
}

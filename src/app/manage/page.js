'use client';
// Program management: Keri's dashboard plus team, finances, marketing and workflow, behind one left menu.
// Admin and growth coordinator only. The existing /dashboard page is reused as it is.
import { useEffect, useState } from 'react';
import Icon from '../Icons';
import BigDashboard from '../dashboard/page';
import Agenda from './Agenda';
import Team, { Board } from './Team';
import Finances from './Finances';
import Workflow, { Marketing, Material } from './Workflow';
import { State, useLoad } from './ui';

const MENU = [
  ['kpis', '2027 KPIs', 'chart', [['week', 'Weekly agenda']]],
  ['team', 'Team org & benefits', 'users', [['board', 'Responsibilities board']]],
  ['finances', 'Finances', 'wallet'],
  ['marketing', 'Marketing', 'image'],
  ['workflow', 'Workflow', 'link', [['material', 'Club Material']]],
];
const PAGES = MENU.flatMap(m => [m[0], ...(m[3] || []).map(s => s[0])]);

const CSS = `
.mg{--navy:#0d1b5e;--aqua:#12cdbd;--line:#e5e5ea;--dim:#6e6e73;display:flex;min-height:100vh;background:#f2f3f7;color:#1c1c1e;font:15px/1.5 -apple-system,BlinkMacSystemFont,'SF Pro Text','Segoe UI',Roboto,sans-serif}
.mg *{box-sizing:border-box}
.mg-side{width:248px;flex:none;background:var(--navy);color:#fff;padding:18px 12px;position:sticky;top:0;height:100vh;overflow-y:auto}
.mg-side.shut{display:none}
.mg-side img{width:92px;display:block;background:#fff;border-radius:12px;padding:8px;margin:0 8px 18px}
.mg-side a{display:flex;align-items:center;gap:10px;min-height:44px;padding:0 12px;border-radius:10px;color:#fff;text-decoration:none;font-weight:600}
.mg-side a.sub{padding-left:42px;font-weight:500;color:#c9d0f0;min-height:40px}
.mg-side a:hover{background:rgba(255,255,255,.1)}.mg-side a[aria-current]{background:var(--aqua);color:var(--navy)}
.mg-main{flex:1;min-width:0}
.mg-bar{padding:12px 24px 0}.mg-menu{display:inline-flex;align-items:center;gap:8px}
.mg-page{max-width:1440px;margin:0 auto;padding:16px 24px 56px;display:grid;gap:16px;grid-template-columns:minmax(0,1fr)}
.mg-head{display:flex;flex-wrap:wrap;gap:12px;justify-content:space-between;align-items:center}
.mg-head h1{margin:0;font-size:26px;line-height:1.2}.mg-head p{margin:4px 0 0;color:var(--dim);max-width:60ch}
.mg-acts{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.mg-btn,.mg-menu{min-height:44px;border:1px solid var(--line);border-radius:10px;background:#fff;color:var(--navy);font:inherit;font-weight:600;padding:0 16px;cursor:pointer}
.mg-btn.go{background:var(--navy);color:#fff;border-color:var(--navy)}
.mg :focus-visible{outline:3px solid var(--aqua);outline-offset:2px}
.mg-link{border:0;background:none;padding:6px 0;font:inherit;font-weight:600;color:#2741c4;cursor:pointer;text-align:left}
.mg-card{background:#fff;border-radius:18px;padding:20px 22px;min-width:0}
.mg-card h2,.mg-col h2{margin:0 0 12px;font-size:16px;display:flex;flex-wrap:wrap;gap:8px;justify-content:space-between;align-items:center}
.mg h2 span{font-weight:500;color:var(--dim);font-size:14px}.mg-card p{margin:0 0 10px}
.mg-dim{color:var(--dim)}.mg .neg{color:#c62828}.mg .pos{color:#18794a}
.mg input,.mg select,.mg textarea{min-height:44px;border:1px solid #c7c7cc;border-radius:10px;padding:8px 12px;font:inherit;font-size:16px;background:#fff;color:inherit;max-width:100%}
.mg-tabs{display:flex;flex-wrap:wrap;gap:2px;background:#e6e8f0;border-radius:12px;padding:3px}
.mg-tabs button{border:0;background:none;min-height:40px;padding:0 14px;border-radius:9px;font:inherit;font-size:14px;font-weight:600;color:#3a3a3c;cursor:pointer}
.mg-tabs button[aria-pressed=true]{background:#fff;color:var(--navy);box-shadow:0 1px 3px rgba(0,0,0,.14)}
.mg-scroll{overflow-x:auto}
.mg-t{width:100%;border-collapse:collapse;font-size:14px;font-variant-numeric:tabular-nums}
.mg-t th,.mg-t td{padding:10px;text-align:right;border-top:1px solid var(--line);vertical-align:top}
.mg-t thead th{border:0;color:var(--dim);font-size:13px;white-space:nowrap}
.mg-t th:first-child{text-align:left;padding-left:0;font-weight:600;min-width:130px}.mg-t .l{text-align:left}
.mg-t .now{background:#eef9f8}.mg-t .tot>*,.mg-t .net>*{font-weight:700;border-top:2px solid #c7c7cc}.mg-t small{display:block;color:var(--dim)}
.mg-t .mg-link{padding:0}.mg-t .det td{background:#f6f7fb;border:0;text-align:left}
.mg-t ul{list-style:none;margin:0;padding:0}.mg-t li{display:grid;grid-template-columns:110px 1.4fr 1fr 80px;gap:10px;padding:6px 0}.mg-t li b{text-align:right}
.mg-week{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:10px}.mg-week .mg-card{padding:14px;min-height:220px}.mg-week .today{outline:2px solid var(--navy)}
.mg-ev{display:flex;gap:8px;padding:8px 0;border-top:1px solid var(--line);font-size:14px;overflow-wrap:anywhere}.mg-ev i{width:10px;height:10px;border-radius:3px;flex:none;margin-top:6px}
.mg-org{width:max-content;min-width:100%;padding:4px}
.mg-org ul{display:flex;justify-content:center;gap:14px;list-style:none;margin:0;padding:0;position:relative}
.mg-org ul ul{padding-top:24px;margin-top:24px}.mg-org ul ul::before{content:'';position:absolute;top:-24px;left:50%;height:24px;border-left:2px solid #c7c7cc}
.mg-org li{display:flex;flex-direction:column;align-items:center;position:relative}
.mg-org ul ul>li::before{content:'';position:absolute;top:-24px;left:-7px;right:-7px;border-top:2px solid #c7c7cc}
.mg-org ul ul>li:first-child::before{left:50%}.mg-org ul ul>li:last-child::before{right:50%}
.mg-org ul ul>li::after{content:'';position:absolute;top:-24px;left:50%;height:24px;border-left:2px solid #c7c7cc}
.mg-person{width:168px;border:2px solid var(--navy);border-radius:14px;background:#fff;padding:12px;font:inherit;color:inherit;cursor:pointer;display:grid;gap:2px;text-align:center}
.mg-person.owner{background:var(--navy);color:#fff}.mg-person.coach{border-color:var(--aqua)}.mg-person.volunteer{border:2px dashed #8e8e93}
.mg-person span,.mg-person small{font-size:13px}.mg-person em{font-style:normal;font-size:13px;opacity:.75}
.mg-board{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px;align-items:start}
.mg-col{background:#e9ebf2;border-radius:18px;padding:14px}.mg-col h2{padding:0 4px}
.mg-job{display:block;width:100%;text-align:left;border:0;font:inherit;color:inherit;background:#fff;border-radius:12px;padding:12px 14px;margin-bottom:8px}button.mg-job{cursor:pointer}
.mg-job b,.mg-job small{display:block}.mg-job small{color:var(--dim);font-size:13px}.mg-job p{margin:6px 0 0;font-size:14px}.mg-job.done b{text-decoration:line-through;color:var(--dim)}
.mg-pill{font-size:13px;font-weight:700;padding:2px 10px;border-radius:99px;background:#ececf1;color:#4a4a4f}.agreed .mg-pill{background:#dff6f3;color:#07655c}.assigned .mg-pill{background:#fdf0c4;color:#6b4e00}.done .mg-pill{background:#e3f6ea;color:#18794a}
.mg-bubs{display:grid;grid-template-columns:repeat(auto-fill,minmax(134px,1fr));gap:20px 12px}
.mg-bubs>div{text-align:center}.mg-bubs>div>a,.mg-bubs>div>button:first-child{display:grid;justify-items:center;gap:4px;width:100%;border:0;background:none;font:inherit;color:inherit;text-decoration:none;cursor:pointer}
.mg-bub{width:84px;height:84px;border-radius:50%;display:grid;place-items:center;background:#fff;border:1px solid var(--line);box-shadow:0 4px 14px rgba(13,27,94,.1);color:var(--navy);margin-bottom:4px}
.mg-bubs small{color:var(--dim);font-size:13px}.mg-bubs .mg-link{font-size:13px;text-align:center}.off .mg-bub{border:2px dashed #aeaeb2;box-shadow:none}.off svg{opacity:.45}
.mg-three{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px}.mg .mg-big{font-size:34px;font-weight:800;margin:0;line-height:1.2}.mg-three label{display:grid;gap:4px;font-size:14px}
.mg-dlg{border:0;border-radius:18px;padding:24px;width:min(480px,94vw);max-height:90vh;color:inherit;background:#fff}.mg-dlg::backdrop{background:rgba(13,27,94,.45)}
.mg-dlg form{display:grid;gap:12px}.mg-dlg h2{margin:0;font-size:20px}.mg-dlg label{display:grid;gap:4px;font-weight:600;font-size:14px}.mg-dlg small{font-weight:400;color:var(--dim)}.mg-dlg .mg-acts{justify-content:flex-end}
@media(max-width:1100px){.mg-week{grid-template-columns:repeat(2,minmax(0,1fr))}.mg-week .mg-card{min-height:0}}
@media(max-width:860px){.mg-side{position:fixed;z-index:50;left:0;box-shadow:0 0 0 100vw rgba(13,27,94,.4)}.mg-side .mg-close{display:flex}.mg-page{padding:16px 14px 48px}.mg-bar{padding:12px 14px 0}.mg-three,.mg-week{grid-template-columns:minmax(0,1fr)}.mg-t li{grid-template-columns:1fr 1fr}.mg-card{padding:16px}}
.mg-close{display:none;align-items:center;min-height:44px;border:0;background:none;color:#fff;font:inherit;font-weight:600;padding:0 12px;cursor:pointer}
@media(max-width:700px){.mg-org{width:auto}.mg-org ul{flex-direction:column;gap:10px}.mg-org li{align-items:stretch}.mg-org ul ul{margin:10px 0 0 10px;padding:0 0 0 14px;border-left:2px solid #c7c7cc}.mg-org ul::before,.mg-org ul>li::before,.mg-org ul>li::after{display:none!important}.mg-person{width:100%}}
@media print{.mg-side,.mg-bar{display:none}}
`;

function Body({ page }) {
  const [d, err, setD] = useLoad('/api/manage');
  if (page === 'kpis') return <BigDashboard />;
  if (!d) return <div className="mg-page"><State err={err} />{/log in/i.test(err) && <a href="/">Open the app to log in</a>}</div>;
  const P = { week: Agenda, team: Team, board: Board, finances: Finances, marketing: Marketing, workflow: Workflow, material: Material }[page];
  return <div className="mg-page"><P d={d} setD={setD} /></div>;
}

export default function Manage() {
  const [page, setPage] = useState('kpis'), [open, setOpen] = useState(true);
  useEffect(() => {
    const go = () => { const h = window.location.hash.slice(1); setPage(PAGES.includes(h) ? h : 'kpis'); window.scrollTo(0, 0); };
    go();
    let saved = null; try { saved = localStorage.getItem('ovc-menu'); } catch {}
    setOpen(window.innerWidth > 860 && saved !== 'shut');
    window.addEventListener('hashchange', go);
    return () => window.removeEventListener('hashchange', go);
  }, []);
  const toggle = () => { try { localStorage.setItem('ovc-menu', open ? 'shut' : 'open'); } catch {} setOpen(!open); };
  const item = ([k, l, ic], sub) => <a key={k} href={'#' + k} className={sub ? 'sub' : ''} aria-current={page === k ? 'page' : undefined} onClick={() => { if (window.innerWidth <= 860) setOpen(false); }}>{!sub && <Icon n={ic} size={20} />}{l}</a>;
  return <div className="mg">
    <style>{CSS}</style>
    <nav id="mg-side" className={'mg-side' + (open ? '' : ' shut')} aria-label="Program management">
      <button className="mg-close" onClick={toggle}>Close menu</button>
      <img src="/logo.png" alt="Oasis Volleyball Club" />
      {MENU.map(m => [item(m), ...(m[3] || []).map(s => item(s, true))])}
    </nav>
    <main className="mg-main">
      <div className="mg-bar"><button className="mg-menu" aria-expanded={open} aria-controls="mg-side" onClick={toggle}><svg width="18" height="14" viewBox="0 0 18 14" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M0 1h18M0 7h18M0 13h18" /></svg>{open ? 'Hide menu' : 'Menu'}</button></div>
      <Body page={page} />
    </main>
  </div>;
}

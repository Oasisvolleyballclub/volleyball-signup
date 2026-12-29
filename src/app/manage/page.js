'use client';
// Program management: Keri's dashboard plus team, finances, marketing and workflow, behind one left menu.
// Admin and growth coordinator; a Social media login sees only the Marketing page. The existing /dashboard page is reused as it is.
import { useEffect, useState } from 'react';
import Icon from '../Icons';
import BigDashboard from '../dashboard/page';
import Agenda from './Agenda';
import Team, { Board } from './Team';
import Finances from './Finances';
import Workflow, { Marketing } from './Workflow';
import Agents from './Agents';
import { State, useLoad } from './ui';

const MENU = [
  ['kpis', '2027 KPIs', 'chart', [['week', 'Weekly agenda']]],
  ['team', 'Team org & benefits', 'users', [['board', 'Responsibilities board']]],
  ['finances', 'Finances', 'wallet'],
  ['marketing', 'Marketing', 'image'],
  ['workflow', 'Club tools & material', 'link'],
  ['agents', 'Agents', 'chat'],
];
const PAGES = [...MENU.flatMap(m => [m[0], ...(m[3] || []).map(s => s[0])]), 'material'];

const CSS = `
.mg{--navy:#0d1b5e;--aqua:#12cdbd;--line:#e5e5ea;--dim:#6e6e73;display:flex;min-height:100vh;background:#f2f3f7;color:#1c1c1e;font:15px/1.5 -apple-system,BlinkMacSystemFont,'SF Pro Text','Inter',system-ui,'Segoe UI',Roboto,sans-serif;letter-spacing:-.01em;-webkit-font-smoothing:antialiased}
.mg *{box-sizing:border-box}
.mg-side{width:212px;flex:none;background:var(--navy);color:#fff;padding:10px 8px;position:sticky;top:0;height:100vh;overflow-y:auto}
.mg-side img{width:116px;display:block;margin:6px 10px 18px}
.mg-burger{display:grid;place-items:center;width:40px;height:40px;border:0;border-radius:8px;background:none;color:#fff;cursor:pointer}.mg-burger:hover{background:rgba(255,255,255,.12)}
.mg-side.shut{width:56px}.mg-side.shut img,.mg-side.shut a span,.mg-side.shut a.sub{display:none}.mg-side.shut a{justify-content:center;padding:0}
.mg-side a{display:flex;align-items:center;gap:10px;min-height:44px;padding:0 12px;border-radius:10px;color:#fff;text-decoration:none;font-weight:600}
.mg-side a.sub{padding-left:42px;font-weight:500;color:#c9d0f0;min-height:40px}
.mg-side a:hover{background:rgba(255,255,255,.1)}.mg-side a[aria-current]{background:var(--aqua);color:var(--navy)}
.mg-main{flex:1;min-width:0}
.mg-page{max-width:1440px;margin:0 auto;padding:16px 24px 56px;display:grid;gap:16px;grid-template-columns:minmax(0,1fr)}
.mg-head{display:flex;flex-wrap:wrap;gap:12px;justify-content:space-between;align-items:center}
.mg-head h1{margin:0;font-size:26px;line-height:1.2}.mg-head p{margin:4px 0 0;color:var(--dim);max-width:60ch}
.mg-acts{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.mg-btn{min-height:44px;display:inline-flex;align-items:center;text-decoration:none;border:1px solid var(--line);border-radius:10px;background:#fff;color:var(--navy);font:inherit;font-weight:600;padding:0 16px;cursor:pointer}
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
.mg-head h1 span{font-weight:400}.mg-nav{display:inline-flex;gap:4px}.mg-nav button{min-width:30px;height:30px;border:0;border-radius:99px;background:#e6e8f0;color:inherit;font:inherit;padding:0 12px;cursor:pointer}.mg-nav button:not(:nth-child(2)){padding:0;font-size:17px;line-height:1}
.ag-key{display:flex;flex-wrap:wrap;gap:6px 16px;align-items:center;font-size:12.5px}.ag-key span,.ag-key button,.ag-key label{display:inline-flex;gap:6px;align-items:center}.ag-key button{border:0;background:none;font:inherit;color:inherit;cursor:pointer;padding:4px 0;text-decoration:underline;text-underline-offset:3px}.ag-key label{margin-left:auto}.ag-key i{width:12px;height:12px;border-radius:3px;border-left-width:3px;border-left-style:solid;flex:none}
.ag{--h:clamp(46px,calc((100vh - 222px) / 14),66px);background:#fff;border-radius:12px;overflow:hidden;border:1px solid var(--line)}
.ag-row,.ag-all{display:grid;grid-template-columns:62px repeat(7,minmax(0,1fr))}
.ag-days button{border:0;background:none;font:inherit;font-size:15px;color:inherit;padding:12px 0 9px;cursor:pointer}.ag-days button b{font-weight:400;display:inline-grid;place-items:center;min-width:25px;height:25px}.ag-days .now b{background:#e5383b;color:#fff;border-radius:99px;font-weight:600}.ag-days button:nth-child(n+7){color:var(--dim)}
.ag-all{border-top:1px solid var(--line);border-bottom:4px solid #dcdce1;padding:3px 0;row-gap:2px;min-height:28px}.ag-h{grid-column:1;font-size:11px;font-weight:600;color:var(--dim);text-align:right;padding:2px 8px 0 0}
.ag-bar{display:block;width:calc(100% - 4px);margin:0 2px;border:0;border-left:3px solid;border-radius:4px;padding:2px 6px;font:inherit;font-size:11.5px;font-weight:600;text-align:left;text-decoration:none;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ag-hours{position:relative}.ag-hours span{position:absolute;right:8px;transform:translateY(-50%);font-size:12px;white-space:nowrap}.ag-hours span:first-child{transform:none}.ag-hours span:last-child{transform:translateY(-100%)}.ag-hours small{font-size:10px;color:var(--dim)}.ag-hours b{font-size:11px}
.ag-col{position:relative;height:calc(var(--h) * 14);border-left:1px solid var(--line);background:repeating-linear-gradient(to bottom,transparent 0 calc(var(--h) - 1px),var(--line) calc(var(--h) - 1px) var(--h))}.ag-col.we{background-color:#f8f8fa}
.ag-col hr{position:absolute;left:0;right:0;margin:0;border:0;border-top:2px solid #e5383b;z-index:3;pointer-events:none}
.ag-ev{position:absolute;margin-left:1px;border:0;border-left:3px solid;border-radius:5px;padding:3px 5px;font:inherit;font-size:11px;line-height:1.22;text-align:left;overflow:hidden;cursor:pointer;display:flex;flex-direction:column}.ag-ev b{font-size:11.5px}.ag-ev span{overflow-wrap:anywhere}.ag-ev .pl{font-weight:700}
.ag-ev:hover,.ag-ev:focus-visible{z-index:4;box-shadow:0 2px 10px rgba(0,0,0,.18)}.ag-past{opacity:.82}.ag-ask{outline:1px dashed currentColor;outline-offset:-2px}
.ag-social{background:#dcf1e4;border-color:#2f9e5f;color:#134a29}.ag-ladies{background:#f9cde2;border-color:#d6408f;color:#701541}.ag-asa{background:#cdf4f0;border-color:#12cdbd;color:#07524c}.ag-academy{background:#d6dcf6;border-color:#0d1b5e;color:#0d1b5e}.ag-other,.ag-free{background:#ececf1;border-color:#8e8e93;color:#3a3a3c}
.ag-goal{background:#fcf3d3;border-color:#dfbd52;color:#5c4500}.ag-comp{background:#fef0f6;border-color:#f6bfd7;color:#8a2350}.ag-ad{background:#e8ecff;border-color:#3d5afe;color:#22319a}
.ag-chip{display:block;width:100%;border-width:0 0 0 3px;border-style:solid;border-radius:5px;padding:4px 6px;margin-bottom:4px;font:inherit;font-size:11.5px;text-align:left;cursor:pointer}.ag-chip b{display:block}.ag-who td{min-width:112px}.mg-t .ag-chip small{color:inherit}
.ag-pop{display:grid;gap:12px}.ag-pop p{margin:0}.ag-pop dl{display:grid;grid-template-columns:auto 1fr;gap:5px 14px;margin:0}.ag-pop dt{color:var(--dim)}.ag-pop dd{margin:0;white-space:pre-line}.ag-tag{border-width:0 0 0 3px;border-style:solid;border-radius:5px;padding:3px 9px;font-weight:700}
@media(max-width:860px){.ag-row,.ag-all{grid-template-columns:56px minmax(0,1fr)}.ag{--h:46px}.ag-days{grid-template-columns:repeat(7,minmax(0,1fr))}.ag-days>div{display:none}.ag-days button{font-size:12px;display:grid;justify-items:center;padding:8px 0;min-height:52px}.ag-days button.on{background:#e6e8f0}.ag-col:not(.on),.ag-all>div:not(.on):not(.ag-h){display:none}.ag-all>div{grid-column:2!important;grid-row:auto!important}.ag-all .ag-h{grid-column:1!important;grid-row:1!important}.ag-ev,.ag-ev b,.ag-bar{font-size:13px}.ag-key label{margin-left:0}.mg-nav button{height:44px;min-width:44px}}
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
.mg-dlg form{display:grid;gap:12px}.mg-dlg.mg-wide{width:min(880px,96vw)}.mg-badge{position:absolute;top:-4px;right:-4px;min-width:22px;height:22px;border-radius:99px;background:#e5383b;color:#fff;font:700 12px/22px inherit;font-style:normal;text-align:center;padding:0 5px}.mg-strip{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.mg-chipbtn{display:inline-flex;align-items:baseline;gap:6px;border:0;border-left:3px solid;border-radius:8px;padding:6px 10px;font:inherit;font-size:13px;cursor:pointer}.mg-chipbtn small{opacity:.75;font-size:11.5px}.mg-chipbtn:hover{box-shadow:0 2px 8px rgba(0,0,0,.12)}.mg-person[draggable=true]{cursor:grab}.mg-person.drop{outline:3px dashed var(--aqua);outline-offset:3px}.mg-droptop{border:2px dashed var(--line);border-radius:12px;padding:10px;text-align:center;color:var(--dim);margin-bottom:12px}.mg-droptop.drop{border-color:var(--aqua);color:var(--navy)}.mg-two{display:grid;grid-template-columns:1fr 1fr;gap:16px}@media(max-width:760px){.mg-two{grid-template-columns:1fr}}.mg-dlg h2{margin:0;font-size:20px}.mg-dlg label{display:grid;gap:4px;font-weight:600;font-size:14px}.mg-dlg small{font-weight:400;color:var(--dim)}.mg-dlg .mg-acts{justify-content:flex-end}
@media(max-width:860px){.mg{display:block}.mg-side{position:fixed;z-index:50;left:0;width:248px;box-shadow:0 0 0 100vw rgba(13,27,94,.4)}
.mg-side.shut{position:sticky;top:0;z-index:40;width:auto;height:52px;padding:6px 8px;box-shadow:none;display:flex;align-items:center;gap:8px;overflow:hidden}.mg-side.shut img{display:block;width:auto;height:36px;margin:0}.mg-side.shut a{display:none}
.mg-page{padding:16px 14px 48px}.mg-three{grid-template-columns:minmax(0,1fr)}.mg-t li{grid-template-columns:1fr 1fr}.mg-card{padding:16px}}
@media(max-width:700px){.mg .kpis{grid-template-columns:1fr 1fr}.mg .kpis .hero{grid-column:span 2}.mg .dd{padding:20px 14px}.mg .dd-top{flex-wrap:wrap;gap:12px}.mg-org{width:auto}.mg-org ul{flex-direction:column;gap:10px}.mg-org li{align-items:stretch}.mg-org ul ul{margin:10px 0 0 10px;padding:0 0 0 14px;border-left:2px solid #c7c7cc}.mg-org ul::before,.mg-org ul>li::before,.mg-org ul>li::after{display:none!important}.mg-person{width:100%}}
@media(min-width:861px){.mg{font-size:13px}.mg-side a{min-height:34px;padding:0 10px;gap:9px}.mg-side a.sub{min-height:30px;padding-left:37px}
.mg-page{padding:18px 22px 40px;gap:12px}.mg-head h1{font-size:21px}.mg-card{border-radius:12px;padding:14px 16px}.mg-card h2,.mg-col h2{font-size:14px;margin-bottom:8px}.mg h2 span,.mg-t,.mg-tabs button,.mg-job p,.mg-three label,.mg-dlg label{font-size:12.5px}
.mg-t thead th,.mg-job small,.mg-pill,.mg-bubs small,.mg-bubs .mg-link,.mg-person span,.mg-person small,.mg-person em{font-size:11.5px}.mg-t th,.mg-t td{padding:6px 8px}
.mg-btn{min-height:30px;padding:0 11px;border-radius:7px}.mg input,.mg select,.mg textarea{min-height:30px;padding:3px 8px;border-radius:7px;font-size:13px}.mg-tabs{border-radius:8px;padding:2px}.mg-tabs button{min-height:26px;padding:0 10px;border-radius:6px}
.mg-col{border-radius:12px;padding:10px}.mg-job{border-radius:8px;padding:9px 11px;margin-bottom:6px}.mg-person{width:148px;padding:9px;border-radius:10px}.mg-bub{width:62px;height:62px}.mg-bub svg{width:28px;height:28px}.mg-bubs{grid-template-columns:repeat(auto-fill,minmax(120px,1fr));gap:14px 10px}.mg .mg-big{font-size:25px}
.mg .dd{zoom:.86;padding-top:20px}}
@media print{.mg-side{display:none}}
`;

function Body({ page, arg, d, err, setD }) {
  if (!d) return <div className="mg-page"><State err={err} />{/log in/i.test(err) && <a href="/">Open the app to log in</a>}</div>;
  if (d.mediaOnly && page !== 'marketing') page = 'marketing';
  if (page === 'kpis') return <BigDashboard linked />;
  if (page === 'agents') return <div className="mg-page"><Agents /></div>;
  const P = { week: Agenda, team: Team, board: Board, finances: Finances, marketing: Marketing, workflow: Workflow, material: Workflow }[page];
  return <div className="mg-page"><P d={d} setD={setD} arg={arg} /></div>;
}

export default function Manage() {
  const [[page, ...arg], setAt] = useState(['kpis']), [open, setOpen] = useState(true);
  const [d, err, setD] = useLoad('/api/manage');
  useEffect(() => { if (d?.mediaOnly && page !== 'marketing') window.location.hash = 'marketing'; }, [d, page]);
  const menu = d?.mediaOnly ? MENU.filter(m => m[0] === 'marketing').map(m => [m[0], 'Social media', m[2]]) : MENU;
  useEffect(() => {
    // Addresses look like #finances/games/2026-12-21, so any page can link to any other
    let at = '';
    const go = () => { const h = window.location.hash.slice(1).split('/') .map(x => { try { return decodeURIComponent(x); } catch { return x; } }), to = PAGES.includes(h[0]) ? h : ['kpis']; setAt(to); if (to[0] !== at) window.scrollTo(0, 0); at = to[0]; };
    go();
    let saved = null; try { saved = localStorage.getItem('ovc-menu'); } catch {}
    setOpen(window.innerWidth > 860 && saved !== 'shut');
    window.addEventListener('hashchange', go);
    return () => window.removeEventListener('hashchange', go);
  }, []);
  const toggle = () => { try { localStorage.setItem('ovc-menu', open ? 'shut' : 'open'); } catch {} setOpen(!open); };
  const item = ([k, l, ic], sub) => <a key={k} href={'#' + k} className={sub ? 'sub' : ''} aria-current={page === k || (k === 'workflow' && page === 'material') ? 'page' : undefined} onClick={() => { if (window.innerWidth <= 860) setOpen(false); }} title={l}>{!sub && <Icon n={ic} size={18} />}<span>{l}</span></a>;
  return <div className="mg">
    <style>{CSS}</style>
    <nav id="mg-side" className={'mg-side' + (open ? '' : ' shut')} aria-label="Program management">
      <button className="mg-burger" aria-label={open ? 'Close the menu' : 'Open the menu'} aria-expanded={open} onClick={toggle}><svg width="18" height="14" viewBox="0 0 18 14" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M0 1h18M0 7h18M0 13h18" /></svg></button>
      <img src="/logo-white.png" alt="Oasis Volleyball Club" />
      {menu.map(m => [item(m), ...(m[3] || []).map(s => item(s, true))])}
      {d?.mediaOnly && <a href="/" title="Back to the app"><Icon n="back" size={18} /><span>Back to the app</span></a>}
    </nav>
    <main className="mg-main">
      <Body page={page} arg={arg} d={d} err={err} setD={setD} />
    </main>
  </div>;
}

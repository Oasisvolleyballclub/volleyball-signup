'use client';
// Big-screen dashboard for laptops and desktops: everything on one page.
// Uses the same APIs (and login) as the app. Admin and growth coordinator only.
import { useEffect, useMemo, useState } from 'react';
import { summarise, SEASON_START } from '@/lib/money';
import { SEASON_END } from '@/lib/training';
import YearCalendar from './YearCalendar';

const GOAL = 20000;
const aed = n => Math.round(Number(n) || 0).toLocaleString('en-US');
const signed = n => (n < 0 ? '−' : '') + aed(Math.abs(n));
const mon = ym => new Date(ym + '-01T00:00:00').toLocaleDateString('en-GB', { month: 'short' });
const day = d => new Date(d + 'T00:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
const FOLLOW = ['No answer', 'Left message', 'Call back', 'Emailed'];
const NAVY = '#0d1b5e', AQUA = '#12cdbd', RED = '#e5383b', GREEN = '#1f9d55';

const CSS = `
*{box-sizing:border-box}
body{margin:0;background:#f2f3f7;color:#1c1c1e;font-family:-apple-system,BlinkMacSystemFont,'SF Pro Text','Segoe UI',Roboto,sans-serif}
.dd{max-width:1440px;margin:0 auto;padding:28px 32px 48px}
.dd-top{display:flex;align-items:center;justify-content:space-between;margin-bottom:22px}
.dd-top h1{margin:0;font-size:26px;letter-spacing:-.3px}
.dd-top .sub{color:#6e6e73;font-size:14px;margin-top:2px}
.dd-btns{display:flex;gap:8px}
.dd-btn{border:none;border-radius:10px;padding:10px 16px;font:inherit;font-weight:600;font-size:14px;cursor:pointer;text-decoration:none;background:#fff;color:${NAVY}}
.dd-btn.dark{background:${NAVY};color:#fff}
.dd-grid{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:16px}
.c{background:#fff;border-radius:18px;padding:20px 22px;min-width:0}
.c h2{margin:0 0 14px;font-size:15px;font-weight:700;display:flex;justify-content:space-between;align-items:baseline}
.c h2 span{font-weight:500;color:#8e8e93;font-size:13px}
.k{font-size:13px;color:#6e6e73}
.v{font-size:30px;font-weight:800;letter-spacing:-.5px;margin-top:4px}
.hero{background:${NAVY};color:#fff}
.hero .k{color:#c9d0f0}
.bar{height:8px;border-radius:99px;background:rgba(255,255,255,.18);margin-top:12px;overflow:hidden}
.bar i{display:block;height:100%;background:${AQUA};border-radius:99px}
.s3{grid-column:span 3}.s4{grid-column:span 4}.s5{grid-column:span 5}.s6{grid-column:span 6}.s7{grid-column:span 7}.s8{grid-column:span 8}.s12{grid-column:span 12}
.kpis{grid-column:span 12;display:grid;grid-template-columns:1.4fr 1fr 1fr 1fr 1fr;gap:16px}
table{width:100%;border-collapse:collapse;font-size:14px}
th{text-align:right;font-weight:600;color:#8e8e93;font-size:12px;padding:0 0 8px}
th:first-child,td:first-child{text-align:left}
td{text-align:right;padding:9px 0;border-top:1px solid #f0f0f3;font-variant-numeric:tabular-nums}
tr.tot td{font-weight:800;border-top:1.5px solid #d1d1d6}
.row{display:flex;align-items:center;gap:12px;padding:10px 0;border-top:1px solid #f0f0f3;font-size:14px}
.row:first-child{border-top:none}
.row .main{flex:1;min-width:0}
.row .m{font-size:12px;color:#8e8e93;margin-top:2px}
.fill{height:6px;border-radius:99px;background:#eef0f6;overflow:hidden;margin-top:6px}
.fill i{display:block;height:100%;border-radius:99px;background:${AQUA}}
.pill{font-size:12px;font-weight:700;padding:3px 9px;border-radius:99px;white-space:nowrap}
.empty{color:#8e8e93;font-size:14px;padding:8px 0}
.funnel{display:flex;flex-direction:column;gap:8px}
.funnel div{display:flex;align-items:center;gap:10px;font-size:14px}
.funnel b{width:46px;text-align:right;font-variant-numeric:tabular-nums}
.funnel span.t{height:22px;border-radius:6px;background:#3d5afe}
.dd-go{color:inherit;text-decoration:none}a.dd-go:hover,a.c:hover .k:first-child{text-decoration:underline}a.c{color:inherit;text-decoration:none}a.hero{color:#fff}.dd a:focus-visible,.cal-d:focus-visible{outline:3px solid ${AQUA};outline-offset:2px}
.links{display:flex;gap:10px;flex-wrap:wrap}
.links a{background:#f6f7fb;border-radius:12px;padding:12px 16px;text-decoration:none;color:${NAVY};font-weight:600;font-size:14px}
@media (max-width:1100px){.kpis{grid-template-columns:repeat(3,1fr)}.s3,.s4,.s5,.s6,.s7,.s8{grid-column:span 12}}
`;

// linked: inside the program management area, where each card opens its page
export default function BigDashboard({ linked }) {
  // The big-screen dashboard now lives in program management (2027 KPIs). Old links still work.
  useEffect(() => { if (!linked) window.location.replace('/manage'); }, [linked]);
  const [d, setD] = useState({});
  const [err, setErr] = useState('');
  const [me, setMe] = useState(undefined);

  const load = () => {
    const get = u => fetch(u, { cache: 'no-store' }).then(r => r.json()).catch(() => ({}));
    Promise.all([get('/api/money'), get('/api/schools'), get('/api/kids'), get('/api/todo'), get('/api/dash'), get('/api/hub')])
      .then(([money, schools, kids, todo, dash, hub]) => {
        if (money.error) setErr(money.error);
        setD({ money: money.error ? null : money, schools, kids, todo, dash, hub });
      });
  };
  useEffect(() => {
    fetch('/api/auth', { cache: 'no-store' }).then(r => r.json()).then(j => {
      setMe(j.me || null);
      if (j.me && !j.me.mustChange) load();
    }).catch(() => setMe(null));
    const t = setInterval(load, 120000);
    return () => clearInterval(t);
  }, []);

  const s = useMemo(() => {
    const m = d.money; if (!m) return null;
    const t = m.today;
    const base = { games: m.games, training: m.training, kids: m.kids, expenses: m.expenses, today: t };
    const month = summarise({ ...base, from: t.slice(0, 7) + '-01', to: t });
    const season = summarise({ ...base, from: SEASON_START, to: SEASON_END });
    const [y, mo, dd] = t.split('-').map(Number);
    const dim = new Date(y, mo, 0).getDate();
    return { t, month, season, owed: season.owedKids + season.owedTraining + season.unpaidSocial, daysLeft: dim - dd, dim, dd };
  }, [d.money]);

  if (me === undefined) return <Shell><div className="empty">Loading…</div></Shell>;
  if (!me || me.mustChange) return <Shell><div className="c" style={{ maxWidth: 460 }}><h2>Please log in first</h2><p className="k">Log in on the app, then come back to this page.</p><a className="dd-btn dark" href="/?admin=1">Open the app</a></div></Shell>;

  const roles = String(me.role || '').split(',');
  const isAdmin = roles.includes('admin');
  const families = (d.kids?.interest || []).filter(i => !i.status);
  const sc = (() => {
    const list = d.schools?.schools || [], today = d.schools?.today || '';
    return {
      total: list.length,
      called: list.filter(x => x.status && x.status !== 'Not contacted').length,
      interested: list.filter(x => x.status === 'Interested').length,
      meetings: list.filter(x => x.status === 'Meeting booked').length,
      due: list.filter(x => FOLLOW.includes(x.status) && x.follow && x.follow <= today),
    };
  })();
  const jobs = (d.todo?.jobs || []).filter(j => !j.next);
  const upcoming = d.dash?.upcoming || [];
  const links = d.hub?.links || {};

  return (
    <Shell>
      <div className="dd-top">
        <div>
          <h1>Oasis Volleyball Club</h1>
          <div className="sub">{s ? new Date(s.t + 'T00:00:00').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : ''} · updates every 2 minutes</div>
        </div>
        <div className="dd-btns">
          <a className="dd-btn" href="/api/export" download>Export all data</a>
          <a className="dd-btn dark" href="/?admin=1">Open the app</a>
        </div>
      </div>
      {err && <div className="c" style={{ marginBottom: 16, color: RED }}>{err}</div>}

      <div className="dd-grid">
        {s && <div className="kpis">
          <Tile className="c hero" to={linked && 'finances/pnl'}>
            <div className="k">Profit this month</div>
            <div className="v">{signed(s.month.net)} AED</div>
            <div className="bar"><i style={{ width: `${Math.max(0, Math.min(100, s.month.net / GOAL * 100))}%` }} /></div>
            <div className="k" style={{ marginTop: 8 }}>Goal {aed(GOAL)} · {Math.max(0, Math.round(s.month.net / GOAL * 100))}% · {s.daysLeft} days left</div>
          </Tile>
          <Kpi to={linked && 'finances/pnl'} k="Money in this month" v={aed(s.month.moneyIn)} sub={`Costs ${aed(s.month.moneyOut)}`} />
          <Kpi to={linked && 'finances/pnl'} k="Season profit so far" v={signed(s.season.net)} color={s.season.net < 0 ? RED : GREEN} sub={`Since ${mon(SEASON_START.slice(0, 7))} ${SEASON_START.slice(0, 4)}`} />
          <Kpi to={linked && 'finances/players/owed'} k="Owed to the club" v={aed(s.owed)} color={s.owed > 0 ? '#c2410c' : undefined} sub={`Kids ${aed(s.season.owedKids)} · Women ${aed(s.season.owedTraining)} · Social ${aed(s.season.unpaidSocial)}`} />
          <Kpi to={linked && 'board'} k="Families waiting" v={isAdmin ? families.length : '–'} color={families.length ? '#c2410c' : undefined} sub="Youth interest, no reply yet" />
        </div>}

        <YearCalendar linked={linked} />

        {s && <div className="c s7">
          <h2>{linked ? <a className="dd-go" href="#finances/pnl">Profit by month</a> : 'Profit by month'} <span>AED · season to date</span></h2>
          <MonthChart months={s.season.months.filter(r => r.month <= s.t.slice(0, 7))} />
        </div>}

        {s && <div className="c s5">
          <h2>{linked ? <a className="dd-go" href="#finances/pnl">Where the money comes from</a> : 'Where the money comes from'} <span>season to date, AED</span></h2>
          <table>
            <thead><tr><th>Area</th><th>In</th><th>Out</th><th>Profit</th></tr></thead>
            <tbody>
              <Area to={linked && 'finances/games'} n="Social games" a={s.season.social} />
              <Area to={linked && 'finances/training'} n="Women's team" a={s.season.train} />
              <Area to={linked && 'finances/training'} n="Kids & youth" a={s.season.kids} />
              <tr><td>Other costs</td><td>–</td><td>{aed(s.season.other.out)}</td><td style={{ color: RED }}>{signed(-s.season.other.out)}</td></tr>
              <tr className="tot"><td>Total</td><td>{aed(s.season.moneyIn)}</td><td>{aed(s.season.moneyOut)}</td><td style={{ color: s.season.net < 0 ? RED : GREEN }}>{signed(s.season.net)}</td></tr>
            </tbody>
          </table>
          <h2 style={{ marginTop: 22 }}>Other costs by type <span>season</span></h2>
          {Object.entries(s.season.byCategory).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([c, v]) => (
            <div key={c} style={{ display: 'grid', gridTemplateColumns: '150px 1fr 70px', gap: 10, alignItems: 'center', fontSize: 13, margin: '6px 0' }}>
              <span>{c}</span>
              <span className="fill" style={{ marginTop: 0 }}><i style={{ width: `${v / Math.max(...Object.values(s.season.byCategory)) * 100}%`, background: '#f5a524' }} /></span>
              <b style={{ textAlign: 'right' }}>{aed(v)}</b>
            </div>
          ))}
        </div>}

        <div className="c s4">
          <h2>{linked ? <a className="dd-go" href="#week">Next social games</a> : 'Next social games'} <span>sign-ups</span></h2>
          {upcoming.length === 0 && <div className="empty">No games open in the app yet.</div>}
          {upcoming.map(g => (
            <div key={g.date + g.title} className="row">
              <div className="main">
                <div><b>{linked ? <a className="dd-go" href={'#week/' + g.date}>{day(g.date)}</a> : day(g.date)}</b> · {g.location || g.title}</div>
                <div className="fill"><i style={{ width: `${g.max ? Math.min(100, g.confirmed / g.max * 100) : 0}%` }} /></div>
                <div className="m">{g.confirmed}{g.max ? ` of ${g.max}` : ''} signed up{g.waitlist ? ` · ${g.waitlist} waitlist` : ''}{g.unpaid ? ` · ${g.unpaid} not paid` : ''}</div>
              </div>
            </div>
          ))}
        </div>

        <div className="c s4">
          <h2>{linked ? <a className="dd-go" href="#board">This week's to-do</a> : "This week's to-do"} <span>{jobs.filter(j => j.status === 'Done').length} of {jobs.length} done</span></h2>
          {jobs.length === 0 && <div className="empty">No jobs yet.</div>}
          {[...jobs].sort((a, b) => ['', 'Taken', 'Done'].indexOf(a.status) - ['', 'Taken', 'Done'].indexOf(b.status)).slice(0, 8).map(j => (
            <div key={j.id} className="row">
              <div className="main"><div style={{ textDecoration: j.status === 'Done' ? 'line-through' : 'none', color: j.status === 'Done' ? '#aeaeb2' : undefined }}>{j.title}</div>
                <div className="m">{j.area}{j.for !== 'Anyone' ? ` · for ${j.for}` : ''}</div></div>
              <span className="pill" style={j.status === 'Done' ? { background: '#e3f6ea', color: GREEN } : j.status === 'Taken' ? { background: '#e8ecff', color: '#3d5afe' } : { background: '#f2f2f7', color: '#6e6e73' }}>
                {j.status === 'Done' ? 'Done' : j.status === 'Taken' ? j.by : 'Open'}
              </span>
            </div>
          ))}
        </div>

        <div className="c s4">
          <h2>School calls <span>{sc.called} of {sc.total} called</span></h2>
          <div className="funnel">
            {[['Schools on the list', sc.total, '#c5cdfa'], ['Called', sc.called, '#8c9cf8'], ['Interested', sc.interested, '#5b72f6'], ['Meetings booked', sc.meetings, '#3d5afe']].map(([l, n, c]) => (
              <div key={l}><b>{n}</b><span className="t" style={{ width: `${sc.total ? Math.max(2, n / sc.total * 100) : 2}%`, background: c }} /><span style={{ whiteSpace: 'nowrap' }}>{l}</span></div>
            ))}
          </div>
          <h2 style={{ marginTop: 20 }}>Follow-ups due <span>{sc.due.length}</span></h2>
          {sc.due.length === 0 && <div className="empty">None due.</div>}
          {sc.due.slice(0, 4).map(x => <div key={x.id} className="row"><div className="main">{x.name}<div className="m">{x.status} · {x.follow}</div></div></div>)}
        </div>

        {isAdmin && <div className="c s6">
          <h2>Families waiting for a reply <span>{families.length}</span></h2>
          {families.length === 0 && <div className="empty">Everyone has been answered.</div>}
          {families.slice(0, 6).map(f => (
            <div key={f.id} className="row"><div className="main"><b>{f.parentName || 'Parent'}</b> · {f.child}{f.age ? `, ${f.age}` : ''}{f.group ? ` (${f.group})` : ''}<div className="m">Asked on {f.date}</div></div>
              {f.parentPhone && <a className="pill" style={{ background: '#e3f6ea', color: GREEN, textDecoration: 'none' }} href={`https://wa.me/${String(f.parentPhone).replace(/\D/g, '').replace(/^0/, '971')}`} target="_blank" rel="noreferrer">WhatsApp</a>}
            </div>
          ))}
        </div>}

        <div className={`c ${isAdmin ? 's6' : 's12'}`}>
          <h2>{linked ? <a className="dd-go" href="#workflow">Storage and links</a> : 'Storage and links'}</h2>
          <div className="links">
            {[['media', 'Photos & videos'], ['files', 'Files & documents'], ['signup', 'Sign-up page'], ['website', 'Website'], ['instagram', 'Instagram']]
              .filter(([k]) => links[k]).map(([k, l]) => <a key={k} href={links[k]} target="_blank" rel="noreferrer">{l}</a>)}
            <a href="/api/export" download>Export all data</a>
          </div>
        </div>
      </div>
    </Shell>
  );
}

function Shell({ children }) { return <div className="dd"><style>{CSS}</style>{children}</div>; }
const Tile = ({ to, className = 'c', children }) => (to ? <a className={className} href={'#' + to}>{children}</a> : <div className={className}>{children}</div>);
function Kpi({ k, v, sub, color, to }) {
  return <Tile to={to}><div className="k">{k}</div><div className="v" style={{ color }}>{v}</div>{sub && <div className="k" style={{ marginTop: 6, fontSize: 12 }}>{sub}</div>}</Tile>;
}
function Area({ n, a, to }) {
  return <tr><td>{to ? <a className="dd-go" href={'#' + to}>{n}</a> : n}</td><td>{aed(a.in)}</td><td>{aed(a.out)}</td><td style={{ color: a.net < 0 ? RED : GREEN }}>{signed(a.net)}</td></tr>;
}

// Profit by month: bars around zero, with money in and out underneath.
function MonthChart({ months }) {
  if (!months.length) return <div className="empty">No months yet.</div>;
  const W = 760, H = 300, pad = 36, top = 30, bottom = 64; // room for value labels above/below bars
  const vals = months.map(r => r.net);
  const hi = Math.max(0, ...vals), lo = Math.min(0, ...vals);
  const span = Math.max(1, hi - lo);
  const scale = (H - top - bottom) / span;
  const zeroY = top + hi * scale;
  const bw = (W - pad * 2) / months.length;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: 'block' }} role="img" aria-label="Profit by month">
      <line x1={pad} x2={W - pad} y1={zeroY} y2={zeroY} stroke="#d1d1d6" />
      {months.map((r, i) => {
        const h = Math.abs(r.net) * scale, x = pad + i * bw + bw * 0.2, w = bw * 0.6;
        const y = r.net >= 0 ? zeroY - h : zeroY;
        return (
          <g key={r.month}>
            <rect x={x} y={y} width={w} height={Math.max(1, h)} rx="5" fill={r.net < 0 ? RED : GREEN} />
            <text x={x + w / 2} y={r.net >= 0 ? y - 6 : y + h + 14} textAnchor="middle" fontSize="12" fontWeight="700" fill={r.net < 0 ? RED : '#1c1c1e'}>{signed(r.net)}</text>
            <text x={x + w / 2} y={H - 22} textAnchor="middle" fontSize="12" fill="#6e6e73">{mon(r.month)}</text>
            <text x={x + w / 2} y={H - 6} textAnchor="middle" fontSize="10" fill="#aeaeb2">in {aed(r.in)}</text>
          </g>
        );
      })}
    </svg>
  );
}

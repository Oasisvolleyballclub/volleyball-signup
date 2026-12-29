'use client';
// Year at a glance: one row per month, days lined up by weekday, a colour per programme.
import { useEffect, useMemo, useState } from 'react';

export const CAL_COLORS = {
  Ladies: '#d6408f',     // pink: women's training (club colour code, src/lib/colors.js)
  Tournament: '#db2777', // deep pink: women's team tournaments
  Social: '#2f9e5f',     // money green: social games
  ASA: '#12cdbd',        // turquoise: after-school activities (ECAs)
  Academy: '#0d1b5e',    // deep blue: teen academy (youth club)
  Goal: '#dfbd52',       // gold: KPI goals, not secured yet
  Competition: '#f6bfd7', // light pink: women's competitions found or entered
  Holiday: '#c7c7cc',
  Other: '#8e8e93',
};
const LABELS = { Ladies: "Women's training", Tournament: 'Tournaments', Social: 'Social games', ASA: 'ASA (ECAs)', Academy: 'Teen academy', Goal: 'KPI goals', Competition: 'Competitions', Holiday: 'Breaks', Other: 'Other' };
const STRIPES = ['Competition', 'Ladies', 'Social', 'ASA', 'Academy', 'Goal', 'Other'];
const DOW = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const pad = n => String(n).padStart(2, '0');
const isoOf = (y, m, d) => `${y}-${pad(m + 1)}-${pad(d)}`;
const nice = iso => new Date(iso + 'T00:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });

const CSS = `
.cal-head{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:14px}
.cal-head h2{margin:0}
.cal-nav{display:flex;align-items:center;gap:6px}
.cal-nav button,.cal-add button,.cal-print{border:none;background:#f2f3f7;border-radius:8px;padding:7px 11px;font:inherit;font-size:13px;font-weight:600;cursor:pointer;color:#0d1b5e}
.cal-nav b{font-size:14px;min-width:110px;text-align:center}
.cal-legend{display:flex;gap:6px;flex-wrap:wrap}
.cal-legend button{display:flex;align-items:center;gap:6px;border:1px solid #e5e5ea;background:#fff;border-radius:99px;padding:5px 10px;font:inherit;font-size:12px;font-weight:600;cursor:pointer;color:#3a3a3c}
.cal-legend button.off{opacity:.35}
.cal-legend i{width:10px;height:10px;border-radius:3px;display:block}
.cal-wrap{overflow-x:auto}
.cal-grid{display:grid;grid-template-columns:52px repeat(37,minmax(24px,1fr));min-width:1000px;font-variant-numeric:tabular-nums}
.cal-dow{font-size:10px;font-weight:700;color:#8e8e93;text-align:center;padding-bottom:4px}
.cal-dow.we{color:#7c6fd6}
.cal-mon{font-size:12px;font-weight:700;color:#3a3a3c;display:flex;align-items:center;border-top:1px solid #eef0f4}
.cal-d{position:relative;height:36px;border-top:1px solid #eef0f4;border-left:1px solid #f4f5f8;padding:2px 2px 0}
.cal-d.we{background:#f1effa}
.cal-d.hol{background:repeating-linear-gradient(135deg,#ececf1 0 4px,#f6f6f9 4px 8px)}
.cal-d.tour{background:#fbd5e6}
.cal-d.today{outline:2px solid #0d1b5e;outline-offset:-2px;z-index:2}
.cal-d.past .n{color:#c7c7cc}
.cal-d .n{font-size:9px;color:#6e6e73;line-height:1}
.cal-d .st{position:absolute;left:3px;right:3px;bottom:3px;display:flex;flex-direction:column;gap:1.5px}
.cal-d .st i{display:block;height:4px;border-radius:2px}
.cal-d .st i.pl{opacity:.6}
.cal-d .lab{position:absolute;left:3px;top:11px;font-size:9.5px;font-weight:700;white-space:nowrap;z-index:3;pointer-events:none}
.cal-x{width:100%;height:36px;border-top:1px solid #eef0f4}
.cal-add{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:16px}
.cal-add input,.cal-add select{border:1px solid #e5e5ea;border-radius:8px;padding:7px 9px;font:inherit;font-size:13px}
.cal-add input[type=text]{flex:1;min-width:180px}
.cal-ev{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}
.cal-ev span{display:flex;align-items:center;gap:6px;background:#f6f7fb;border-radius:99px;padding:5px 6px 5px 10px;font-size:12px}
.cal-ev span i{width:8px;height:8px;border-radius:2px}
.cal-ev button{border:none;background:none;cursor:pointer;color:#8e8e93;font-size:14px;line-height:1;padding:0 4px}
.cal-note{font-size:12px;color:#8e8e93;margin-top:10px}
@media print{
  @page{size:A4 landscape;margin:8mm}
  body{background:#fff}
  .dd-top .dd-btns,.dd-grid>.c:not(.cal),.kpis,.cal .noprint{display:none!important}
  .dd{padding:0;max-width:none}
  .cal{grid-column:span 12;padding:0}
  .cal-grid{min-width:0}
  .cal-d,.cal-d.we,.cal-d.hol,.cal-d.tour,.cal-legend i,.cal-d .st i{-webkit-print-color-adjust:exact;print-color-adjust:exact}
}
`;

export default function YearCalendar({ linked }) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const [hide, setHide] = useState({});
  const [start, setStart] = useState(null); // first year of the season shown
  const [form, setForm] = useState({ title: '', type: 'Tournament', date: '', end: '' });
  const [busy, setBusy] = useState(false);

  const load = () => fetch('/api/calendar', { cache: 'no-store' }).then(r => r.json()).then(j => {
    if (j.error) setErr(j.error); else { setErr(''); setData(j); }
  }).catch(() => setErr('Could not load the calendar'));
  useEffect(() => { load(); }, []);

  const today = data?.today || new Date().toISOString().slice(0, 10);
  const season = start ?? (Number(today.slice(5, 7)) >= 9 ? Number(today.slice(0, 4)) : Number(today.slice(0, 4)) - 1);

  // date -> items
  const byDay = useMemo(() => {
    const m = new Map();
    for (const it of data?.items || []) {
      if (hide[it.type]) continue;
      if (!m.has(it.date)) m.set(it.date, []);
      m.get(it.date).push(it);
    }
    return m;
  }, [data, hide]);
  const firstDays = useMemo(() => new Set((data?.events || []).map(e => e.date)), [data]);

  // Season months: September to August
  const months = Array.from({ length: 12 }, (_, i) => { const mi = (8 + i) % 12; return { y: mi < 8 ? season + 1 : season, m: mi }; });

  const post = body => {
    setBusy(true);
    fetch('/api/calendar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(r => r.json()).then(j => { if (j.error) setErr(j.error); else { setErr(''); setData(j); } })
      .finally(() => setBusy(false));
  };
  const addEvent = e => {
    e.preventDefault();
    if (!form.title.trim() || !form.date) return setErr('Add a title and a start date');
    post({ action: 'add', ...form });
    setForm({ ...form, title: '', date: '', end: '' });
  };

  const events = (data?.events || []).filter(e => (e.end || e.date) >= `${season}-09-01` && e.date <= `${season + 1}-08-31`).sort((a, b) => a.date.localeCompare(b.date));

  return (
    <div className="c s12 cal">
      <style>{CSS}</style>
      <div className="cal-head">
        <h2 style={{ marginRight: 'auto' }}>Year at a glance <span style={{ marginLeft: 8 }}>season {season}/{String(season + 1).slice(2)}</span></h2>
        <div className="cal-legend">
          {Object.keys(CAL_COLORS).map(t => (
            <button key={t} type="button" className={hide[t] ? 'off' : ''} onClick={() => setHide(h => ({ ...h, [t]: !h[t] }))}>
              <i style={{ background: CAL_COLORS[t] }} />{LABELS[t]}
            </button>
          ))}
        </div>
        <div className="cal-nav noprint">
          <button type="button" onClick={() => setStart(season - 1)} aria-label="Previous season">‹</button>
          <b>{season}/{String(season + 1).slice(2)}</b>
          <button type="button" onClick={() => setStart(season + 1)} aria-label="Next season">›</button>
          <button type="button" className="cal-print" onClick={() => window.print()}>Print</button>
        </div>
      </div>
      {err && <div style={{ color: '#e5383b', fontSize: 13, marginBottom: 10 }}>{err}</div>}
      {!data && !err && <div className="empty">Loading the calendar…</div>}

      {data && <div className="cal-wrap"><div className="cal-grid">
        <div />
        {Array.from({ length: 37 }, (_, i) => <div key={i} className={`cal-dow${i % 7 >= 5 ? ' we' : ''}`}>{DOW[i % 7]}</div>)}
        {months.map(({ y, m }) => {
          const off = (new Date(y, m, 1).getDay() + 6) % 7;
          const dim = new Date(y, m + 1, 0).getDate();
          return [
            <div key={`${y}-${m}`} className="cal-mon">{new Date(y, m, 1).toLocaleDateString('en-GB', { month: 'short' })} {String(y).slice(2)}</div>,
            ...Array.from({ length: 37 }, (_, i) => {
              const dn = i - off + 1;
              if (dn < 1 || dn > dim) return <div key={`${y}-${m}-${i}`} className="cal-x" />;
              const iso = isoOf(y, m, dn);
              const list = byDay.get(iso) || [];
              const types = new Set(list.map(x => x.type));
              const tour = list.find(x => x.type === 'Tournament');
              const hol = list.find(x => x.type === 'Holiday');
              const other = list.find(x => x.type === 'Other');
              const label = (tour && firstDays.has(iso) && tour) || (other && firstDays.has(iso) && other) || (hol && firstDays.has(iso) && hol);
              const cls = ['cal-d', i % 7 >= 5 && 'we', hol && 'hol', tour && 'tour', iso === today && 'today', iso < today && 'past'].filter(Boolean).join(' ');
              const tip = [nice(iso), ...list.map(x => `• ${x.title}${x.planned ? ' (planned)' : ''}`)].join('\n');
              return (
                <div key={iso} className={cls} title={tip} {...(linked ? { role: 'link', tabIndex: 0, style: { cursor: 'pointer' }, 'aria-label': 'Week of ' + nice(iso), onClick: () => { window.location.hash = '#week/' + iso; }, onKeyDown: e => { if (e.key === 'Enter') window.location.hash = '#week/' + iso; } } : {})}>
                  <div className="n">{dn}</div>
                  {label && <div className="lab" style={{ color: label.type === 'Tournament' ? '#9d174d' : '#6e6e73' }}>{label.title}</div>}
                  <div className="st">
                    {STRIPES.filter(t => types.has(t)).map(t => {
                      const planned = list.filter(x => x.type === t).every(x => x.planned);
                      return <i key={t} className={planned ? 'pl' : ''} style={{ background: CAL_COLORS[t] }} />;
                    })}
                  </div>
                </div>
              );
            }),
          ];
        })}
      </div></div>}

      {data && <>
        <form className="cal-add noprint" onSubmit={addEvent}>
          <input type="text" placeholder="Add a tournament or event, e.g. UAE League round 1" value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} />
          <select value={form.type} onChange={e => setForm({ ...form, type: e.target.value })}>
            {(data.types || []).filter(t => t !== 'Social' && t !== 'ASA' && t !== 'Academy' && t !== 'Ladies').map(t => <option key={t} value={t}>{LABELS[t] ? LABELS[t].replace(/s$/, '') : t}</option>)}
          </select>
          <input type="date" value={form.date} onChange={e => setForm({ ...form, date: e.target.value })} aria-label="Start date" />
          <input type="date" value={form.end} onChange={e => setForm({ ...form, end: e.target.value })} aria-label="End date (optional)" />
          <button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Add'}</button>
        </form>
        {events.length > 0 && <div className="cal-ev noprint">
          {events.map(e => (
            <span key={e.id}><i style={{ background: CAL_COLORS[e.type] }} />{e.title} · {nice(e.date)}{e.end ? ` – ${nice(e.end)}` : ''}
              <button type="button" title="Remove" onClick={() => { if (window.confirm(`Remove "${e.title}"?`)) post({ action: 'delete', id: e.id }); }}>×</button>
            </span>
          ))}
        </div>}
        <div className="cal-note noprint">Games, training and kids sessions come from the app by themselves. Faded bars are planned days that haven't happened yet. Hover a day to see what's on{linked ? ', or press it to open that week' : ''}.</div>
      </>}
    </div>
  );
}

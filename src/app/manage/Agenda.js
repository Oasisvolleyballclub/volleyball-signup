'use client';
// Weekly agenda: the same programme days as the yearly calendar, seven days at a time.
import { useState } from 'react';
import { CAL_COLORS } from '../dashboard/YearCalendar';
import { addDays, weekday } from '@/lib/training';
import { Head, State, useLoad, fmt } from './ui';

export default function Agenda() {
  const [d, err] = useLoad('/api/calendar');
  const [shift, setShift] = useState(0);
  if (!d) return <State err={err} />;
  const start = addDays(d.today, -((weekday(d.today) + 6) % 7) + shift * 7);
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  return <>
    <Head title="Weekly agenda" sub={`${fmt(start, { day: 'numeric', month: 'long' })} to ${fmt(days[6], { day: 'numeric', month: 'long', year: 'numeric' })}`}>
      <button className="mg-btn" onClick={() => setShift(shift - 1)} aria-label="Previous week">‹</button>
      <button className="mg-btn" onClick={() => setShift(0)}>This week</button>
      <button className="mg-btn" onClick={() => setShift(shift + 1)} aria-label="Next week">›</button>
    </Head>
    <div className="mg-week">
      {days.map(day => {
        const list = d.items.filter(x => x.date === day);
        return <section key={day} className={'mg-card' + (day === d.today ? ' today' : '')}>
          <h2>{fmt(day)}</h2>
          {!list.length && <p className="mg-dim">Nothing planned</p>}
          {list.map(x => <div key={x.type + x.title} className="mg-ev"><i style={{ background: CAL_COLORS[x.type] }} /><span>{x.title}</span></div>)}
        </section>;
      })}
    </div>
  </>;
}

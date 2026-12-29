import { genId } from '@/lib/kidsData';
import { isoToday } from '@/lib/training';

// A family added by hand or by the families agent. "Wrong time/place" = interested, but our days or venue don't suit them.
export function newFamily(body, child, parentPhone) {
  const age = String(body.age || '').replace(/\D/g, '').slice(0, 2);
  const n = Number(age);
  const g = String(body.group || '').toUpperCase();
  return { id: genId(), date: isoToday(), child, age, group: ['U15', 'U18'].includes(g) ? g : n ? (n < 15 ? 'U15' : 'U18') : '',
    parentName: String(body.parentName || '').trim().slice(0, 80), parentPhone,
    status: body.status === 'Wrong time/place' ? 'Wrong time/place' : '', notes: String(body.notes || '').trim().slice(0, 300), playerId: '',
    area: String(body.area || '').trim().slice(0, 80), canDo: String(body.canDo || '').trim().slice(0, 120) };
}

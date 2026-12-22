// Ladies team stats (5-1). Everything is worked out by replaying the taps of a session in order:
// the court, rotations (named by the setter's zone, S1–S6), libero swaps, score, and every player's numbers.

// Skills and results. The third value says who wins the point when that result happens.
export const SKILLS = [
  { key: 'serve',  label: 'Serve',  results: [['ace', 'Ace', 'us'], ['in', 'In'], ['error', 'Error', 'them']] },
  { key: 'pass',   label: 'Pass',   results: [['3', '3 Perfect'], ['2', '2 Good'], ['1', '1 Poor'], ['0', '0 Aced', 'them']] },
  { key: 'attack', label: 'Attack', results: [['kill', 'Kill', 'us'], ['play', 'In play'], ['blocked', 'Blocked', 'them'], ['error', 'Error', 'them']] },
  { key: 'set',    label: 'Set',    results: [['assist', 'Assist'], ['play', 'Good set'], ['error', 'Error', 'them']] },
  { key: 'block',  label: 'Block',  results: [['stuff', 'Stuff', 'us'], ['touch', 'Touch'], ['error', 'Error', 'them']] },
  { key: 'dig',    label: 'Dig',    results: [['dig', 'Dig'], ['point', 'Point', 'us'], ['error', 'Error', 'them']] },   // point: the dig goes over and wins the rally
  { key: 'free',   label: 'Free',   results: [['good', 'Good'], ['error', 'Error', 'them']] },
  // Any other error that gives them the point: net touch, lift, double, bad set…
  { key: 'fault',  label: 'Error',  results: [['error', 'Error', 'them']] },
];
export const SKILL = Object.fromEntries(SKILLS.map(s => [s.key, s]));
export const DRILLS = ['Serving', 'Passing', 'Attacking', 'Setting', 'Blocking', 'Digging'];
export const POSITIONS = ['Setter', 'Outside', 'Middle', 'Opposite', 'Libero', 'Defensive specialist'];
export const pointFor = (skill, result) => (SKILL[skill]?.results.find(r => r[0] === result) || [])[2] || null;

// Court zones 1–6 (1 = right back, the server; 2 right front; 3 middle front; 4 left front; 5 left back; 6 middle back)
export const BACK_ROW = new Set([1, 5, 6]);
// Next rotation: everyone moves one zone clockwise (2→1, 3→2 … 1→6)
export const rotate = lu => [lu[1], lu[2], lu[3], lu[4], lu[5], lu[0]];
export const rotateBack = lu => [lu[5], lu[0], lu[1], lu[2], lu[3], lu[4]];
// Social games: a fixed setter keeps her spot (index `fixed`); the other five rotate around her.
const others = fixed => [0, 1, 2, 3, 4, 5].filter(i => i !== fixed);
export function rotateFixed(lu, fixed, dir = 1) {
  if (fixed < 0) return dir < 0 ? rotateBack(lu) : rotate(lu);
  const idx = others(fixed), c = [...lu];
  idx.forEach((z, k) => { c[z] = lu[idx[(k + dir + idx.length) % idx.length]]; });
  return c;
}
const parse = d => { try { return d ? JSON.parse(d) : {}; } catch { return {}; } };

// Taps that were undone are ignored everywhere.
export function liveEvents(events) {
  const undone = new Set(events.filter(e => e.skill === 'undo').map(e => e.result));
  return events.filter(e => e.skill !== 'undo' && !undone.has(e.id));
}

// Roles in a 5-1, worked out from the starting lineup by serving order (zone 1, then 2, 3 …):
// setter, then outside, middle, opposite, outside, middle. The libero does not change this,
// because she may come in for any position.
export function lineupRoles(lineup, setter) {
  const roles = {};
  const si = lineup.indexOf(setter);
  if (si < 0) return roles;
  ['Setter', 'Outside', 'Middle', 'Opposite', 'Outside', 'Middle'].forEach((r, k) => { const n = lineup[(si + k) % 6]; if (n) roles[n] = r; });
  return roles;
}

// Who is actually on the court: the libero takes the back-row spot of the players she replaces,
// except the server in zone 1 when we are serving (the libero does not serve).
export function onCourt(st) {
  return st.lineup.map((p, i) => {
    const zone = i + 1;
    if (st.libero && st.liberoFor.includes(p) && BACK_ROW.has(zone) && !(zone === 1 && st.serving === 'us')) return st.libero;
    return p;
  });
}
export const setterZone = st => { if (st.fixed >= 0) return null; const i = st.lineup.indexOf(st.setter); return i >= 0 ? i + 1 : null; };

// What the next touch probably is, so only the player and the result need tapping.
export function guessSkill(st) {
  const last = st.rallyLast;
  if (!last) return st.serving === 'us' ? 'serve' : 'pass';   // pass is only serve receive
  if (last.skill === 'serve') return 'dig';
  if (['pass', 'set', 'dig', 'free'].includes(last.skill)) return 'attack';
  return 'dig';
}

// Replay a session. Returns the live state (for the court screen), every rally (for rotation and lineup numbers)
// and the taps with the context they happened in.
export function replay(events) {
  const st = { set: 0, us: 0, them: 0, serving: 'us', lineup: [], setter: '', libero: '', liberoFor: [], roles: {}, sets: [], rallyLast: null, started: false, social: false, fixed: -1, queue: [], team: '', vs: '' };
  // One rotation forward or back. Social games with extra players: whoever would move into zone 1 sits out
  // and the next player waiting comes in to serve.
  const turn = dir => {
    if (dir > 0) {
      st.lineup = rotateFixed(st.lineup, st.fixed, 1);
      if (st.social && st.queue.length) { const out = st.lineup[0]; st.lineup[0] = st.queue.shift(); if (out) st.queue.push(out); }
    } else {
      if (st.social && st.queue.length) { const back = st.queue.pop(); const cur = st.lineup[0]; st.lineup[0] = back; if (cur) st.queue.unshift(cur); }
      st.lineup = rotateFixed(st.lineup, st.fixed, -1);
    }
  };
  const rallies = [], taps = [];
  const ctx = () => ({ set: st.set, S: setterZone(st), serving: st.serving, us: st.us, them: st.them, court: onCourt(st), lineupKey: [...st.lineup].sort().join(' · ') + (st.libero ? ` (L: ${st.libero})` : '') });
  const point = (who, e) => {
    if (!st.started) return;
    rallies.push({ ...ctx(), won: who, by: e?.player || '', skill: e?.skill || 'point', result: e?.result || who });
    if (who === 'us') { st.us++; if (st.serving === 'them') { turn(1); st.serving = 'us'; } }
    else { st.them++; st.serving = 'them'; }
    st.rallyLast = null;
  };
  for (const e of liveEvents(events)) {
    const d = parse(e.data);
    if (e.skill === 'setstart') {
      if (st.started) st.sets.push({ set: st.set, us: st.us, them: st.them, team: st.team, vs: st.vs });
      st.set++; st.us = 0; st.them = 0; st.started = true; st.rallyLast = null;
      st.serving = d.serve === 'them' ? 'them' : 'us';
      st.lineup = (d.lineup || []).slice(0, 6); while (st.lineup.length < 6) st.lineup.push('');
      st.setter = d.setter || ''; st.libero = d.libero || ''; st.liberoFor = d.liberoFor || [];
      st.social = d.mode === 'social';
      st.team = d.team || ''; st.vs = d.vs || '';   // social night: which team we track this game, and who they play
      // Social games and the practice "fixed setter rotation": the setter keeps her spot (zone 3 in practice)
      st.fixedMode = st.social || d.mode === 'fixed';
      st.fixed = st.fixedMode && st.setter ? st.lineup.indexOf(st.setter) : -1;
      st.queue = st.social && d.rotateIn ? (d.queue || []).filter(n => n && !st.lineup.includes(n)) : [];
      st.roles = st.fixedMode ? (st.setter ? { [st.setter]: 'Setter' } : {}) : lineupRoles(st.lineup, st.setter);
      continue;
    }
    if (e.skill === 'sub') {
      const i = st.lineup.indexOf(d.out);
      if (i >= 0) st.lineup[i] = d.in;
      const q = st.queue.indexOf(d.in); if (q >= 0) st.queue[q] = d.out;
      if (st.setter === d.out) st.setter = d.in;
      if (st.roles[d.out]) { st.roles[d.in] = st.roles[d.out]; delete st.roles[d.out]; }
      st.liberoFor = st.liberoFor.map(n => (n === d.out ? d.in : n));
      continue;
    }
    if (e.skill === 'libero') { st.libero = d.libero || ''; st.liberoFor = d.liberoFor || []; continue; }
    if (e.skill === 'rot') { turn(Number(e.result) < 0 ? -1 : 1); continue; }
    if (e.skill === 'serving') { st.serving = e.result === 'them' ? 'them' : 'us'; continue; }
    if (e.skill === 'endset') { if (st.started) { st.sets.push({ set: st.set, us: st.us, them: st.them, team: st.team, vs: st.vs }); st.started = false; } continue; }
    if (e.skill === 'point') { point(e.result === 'them' ? 'them' : 'us', null); continue; }
    // Score fix (the − buttons): takes a point off without changing the rotation
    if (e.skill === 'adj') { if (e.result === 'them') st.them = Math.max(0, st.them - 1); else st.us = Math.max(0, st.us - 1); continue; }
    // A player's touch (match or scrimmage court, or a drill)
    taps.push({ ...e, ...ctx(), won: pointFor(e.skill, e.result) });
    if (SKILL[e.skill] && st.started) {
      const p = pointFor(e.skill, e.result);
      if (p) point(p, e); else if (!(e.skill === 'set' && e.result === 'assist')) st.rallyLast = e;
    }
  }
  return { state: { ...st, court: onCourt(st), S: setterZone(st), next: guessSkill(st) }, rallies, taps };
}

const pct = (a, b) => (b ? Math.round((a / b) * 100) : null);
const r3 = n => (n === null || n === undefined ? null : Math.round(n * 1000) / 1000);
// Hitting percentage the volleyball way: .267, 1.000, -.100
export const hitPct = v => (v === null || v === undefined ? '–' : (v < 0 ? '-' : '') + Math.abs(v).toFixed(3).replace(/^0(?=\.)/, ''));

// Numbers for one player. taps/rallies come from replay() of one or more sessions.
export function playerStats(taps, rallies, name) {
  const mine = taps.filter(e => e.player === name);
  const n = (skill, result) => mine.filter(e => e.skill === skill && (!result || e.result === result)).length;
  const passes = mine.filter(e => e.skill === 'pass');
  const att = n('attack'), kills = n('attack', 'kill'), aErr = n('attack', 'error') + n('attack', 'blocked');
  const drills = {};
  for (const e of mine.filter(e => e.skill.startsWith('drill:'))) {
    const d = e.skill.slice(6); drills[d] = drills[d] || { made: 0, ok: 0, miss: 0, tries: 0 };
    drills[d].tries++; if (e.result === 'made') drills[d].made++; else if (e.result === 'ok') drills[d].ok++; else drills[d].miss++;
  }
  // Score: ✓ counts fully, – (in between) counts half, ✗ counts nothing
  for (const v of Object.values(drills)) v.score = Math.round((v.made + v.ok / 2) / v.tries * 100);
  const onFor = rallies.filter(r => r.court.includes(name));
  const won = onFor.filter(r => r.won === 'us').length;
  return {
    name,
    serve: { tries: n('serve'), aces: n('serve', 'ace'), errors: n('serve', 'error'), inPct: pct(n('serve') - n('serve', 'error'), n('serve')) },
    pass: { tries: passes.length, avg: passes.length ? Math.round(passes.reduce((s, e) => s + Number(e.result), 0) / passes.length * 100) / 100 : null, perfect: n('pass', '3'), aced: n('pass', '0') },
    attack: { tries: att, kills, errors: aErr, pct: att ? r3((kills - aErr) / att) : null },
    set: { tries: n('set'), assists: n('set', 'assist'), errors: n('set', 'error') },
    block: { stuffs: n('block', 'stuff'), touches: n('block', 'touch'), errors: n('block', 'error') },
    dig: { digs: n('dig', 'dig') + n('dig', 'point'), points: n('dig', 'point'), errors: n('dig', 'error') },
    free: { good: n('free', 'good'), errors: n('free', 'error') },
    points: n('serve', 'ace') + kills + n('block', 'stuff') + n('dig', 'point'),
    errors: mine.filter(e => pointFor(e.skill, e.result) === 'them').length,
    rallies: onFor.length, plusMinus: won - (onFor.length - won),
    drills, total: mine.length,
  };
}

// Side-out % (winning the point when they serve) and break-point % (winning when we serve), per setter rotation.
export function rotationStats(rallies, taps = []) {
  return [1, 2, 3, 4, 5, 6].map(S => {
    const rs = rallies.filter(r => r.S === S);
    const rec = rs.filter(r => r.serving === 'them'), srv = rs.filter(r => r.serving === 'us');
    const so = rec.filter(r => r.won === 'us').length, bp = srv.filter(r => r.won === 'us').length;
    const at = taps.filter(t => t.S === S && t.skill === 'attack');
    const k = at.filter(t => t.result === 'kill').length, e = at.filter(t => t.result === 'error' || t.result === 'blocked').length;
    return { S, rallies: rs.length, won: rs.filter(r => r.won === 'us').length, lost: rs.filter(r => r.won === 'them').length,
      receive: rec.length, sideout: pct(so, rec.length), serve: srv.length, breakPct: pct(bp, srv.length), hit: at.length ? r3((k - e) / at.length) : null };
  });
}

// How each group of six (plus libero) did together.
export function lineupStats(rallies) {
  const m = new Map();
  for (const r of rallies) {
    const x = m.get(r.lineupKey) || { key: r.lineupKey, rallies: 0, won: 0, rec: 0, so: 0, srv: 0, bp: 0 };
    x.rallies++; if (r.won === 'us') x.won++;
    if (r.serving === 'them') { x.rec++; if (r.won === 'us') x.so++; } else { x.srv++; if (r.won === 'us') x.bp++; }
    m.set(r.lineupKey, x);
  }
  return [...m.values()].map(x => ({ ...x, lost: x.rallies - x.won, plusMinus: 2 * x.won - x.rallies, sideout: pct(x.so, x.rec), breakPct: pct(x.bp, x.srv) }))
    .sort((a, b) => b.rallies - a.rallies);
}

// "5 ✓ · 2 – · 1 ✗ · 75%"
export const drillLine = v => [v.made && `${v.made} ✓`, v.ok && `${v.ok} –`, v.miss && `${v.miss} ✗`].filter(Boolean).join(' · ') + ` · ${v.score}%`;

// Short WhatsApp summary for one player.
export function playerReport(st, session) {
  const first = String(st.name).split(' ')[0];
  if (session.kind === 'Social') {
    // Just for fun: the highlights only
    const bits = [[st.points, 'point'], [st.serve.aces, 'ace'], [st.attack.kills, 'kill'], [st.block.stuffs, 'block'], [st.dig.digs, 'dig']]
      .filter(([v]) => v).map(([v, w]) => `${v} ${w}${v > 1 ? 's' : ''}`);
    if (!bits.length) return '';
    return `Hi ${first}! Your stats from volleyball on ${session.dateLabel || session.date} 🏐\n\n${bits.join(' · ')}\n\nSee you next game!`;
  }
  const what = session.kind === 'Social' ? `social volleyball${session.title ? ` (${session.title})` : ''}` : session.kind === 'Match' ? `the match${session.title ? ` against ${session.title}` : ''}` : `training${session.title ? ` (${session.title})` : ''}`;
  const lines = [];
  if (st.serve.tries) lines.push(`Serving: ${st.serve.tries - st.serve.errors} of ${st.serve.tries} in${st.serve.aces ? `, ${st.serve.aces} ace${st.serve.aces > 1 ? 's' : ''}` : ''}`);
  if (st.pass.tries) lines.push(`Passing: ${st.pass.avg.toFixed(2)} average from ${st.pass.tries} pass${st.pass.tries > 1 ? 'es' : ''}${st.pass.perfect ? ` (${st.pass.perfect} perfect)` : ''}`);
  if (st.attack.tries) lines.push(`Attacking: ${st.attack.kills} kill${st.attack.kills !== 1 ? 's' : ''}, ${st.attack.errors} error${st.attack.errors !== 1 ? 's' : ''} from ${st.attack.tries} attacks (${hitPct(st.attack.pct)})`);
  if (st.set.assists || st.set.errors) lines.push(`Setting: ${st.set.assists} assist${st.set.assists !== 1 ? 's' : ''}${st.set.errors ? `, ${st.set.errors} error${st.set.errors > 1 ? 's' : ''}` : ''}`);
  if (st.block.stuffs || st.block.touches) lines.push(`Blocking: ${st.block.stuffs} stuff block${st.block.stuffs !== 1 ? 's' : ''}, ${st.block.touches} touch${st.block.touches !== 1 ? 'es' : ''}`);
  if (st.dig.digs) lines.push(`Digs: ${st.dig.digs}${st.dig.points ? ` (${st.dig.points} won the point)` : ''}`);
  for (const [d, v] of Object.entries(st.drills)) lines.push(`${d} drill: ${drillLine(v)}`);
  if (!lines.length) return '';
  return `Hi ${first}! Here are your stats from ${what} on ${session.dateLabel || session.date} 🏐\n\n${lines.join('\n')}${st.points ? `\n\nPoints scored: ${st.points}` : ''}\n\nWell done, keep it up!`;
}

// Where each player actually plays once the rally starts (5-1 base positions), keeping her rotation spot.
// Front row: setter or opposite right (2), middle in the middle (3), outside left (4).
// Back row: setter or opposite right back (1), libero or defensive specialist left back (5), outside middle back (6).
// Returns 6 slots by court zone: { name, rot } where rot is her rotation spot (1–6).
const FRONT_PREF = { Setter: [2], Opposite: [2], Middle: [3], Outside: [4, 3], 'Defensive specialist': [4] };
const BACK_PREF = { Setter: [1], Opposite: [1], Libero: [5, 6], 'Defensive specialist': [5, 6], Outside: [6, 5], Middle: [6, 5] };
const ORDER = ['Setter', 'Libero', 'Middle', 'Opposite', 'Outside', 'Defensive specialist'];
export function playPositions(court, roleOf) {
  const slots = {};
  const place = (zones, pref) => {
    const people = zones.map(z => ({ name: court[z - 1], rot: z, role: roleOf(court[z - 1]) })).filter(p => p.name);
    people.sort((a, b) => (ORDER.indexOf(a.role) + 1 || 9) - (ORDER.indexOf(b.role) + 1 || 9));
    const free = new Set(zones);
    const left = [];
    for (const p of people) {
      const z = (pref[p.role] || []).find(z => free.has(z));
      if (z) { slots[z] = p; free.delete(z); } else left.push(p);
    }
    // Anyone without a matching spot keeps her rotation spot if it is free, otherwise takes what is left
    for (const p of left) { const z = free.has(p.rot) ? p.rot : [...free][0]; slots[z] = p; free.delete(z); }
  };
  place([2, 3, 4], FRONT_PREF);
  place([1, 5, 6], BACK_PREF);
  return [1, 2, 3, 4, 5, 6].map(z => slots[z] || { name: '', rot: z });
}

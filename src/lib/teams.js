// Team builder for social games.
// Goal, in order: even teams (level, setters, men/women), then keep friend requests together
// whenever that does not make the teams noticeably uneven.

// Rating 1 = Pro … 6 = Beginner. Unrated players count as Intermediate (4).
const level = p => { const r = parseInt(p.rating, 10); return r >= 1 && r <= 6 ? r : 4; };
const norm = s => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');

// Friend requests are typed freely ("Sara", "sara m", "Mona and Lina").
// Match each name to a player in the pool: full name, then a unique first name, then a unique start.
export function friendPairs(pool, requests) {
  const names = pool.map(p => p.name);
  const find = raw => {
    const q = norm(raw).replace(/^@/, '');
    if (!q) return null;
    const exact = names.filter(n => norm(n) === q);
    if (exact.length === 1) return exact[0];
    const byFirst = names.filter(n => norm(n).split(' ')[0] === q.split(' ')[0] && (q.split(' ').length === 1 || norm(n).startsWith(q)));
    if (byFirst.length === 1) return byFirst[0];
    const starts = names.filter(n => norm(n).startsWith(q));
    return starts.length === 1 ? starts[0] : null;
  };
  const pairs = [];
  const seen = new Set();
  for (const r of requests || []) {
    const a = find(r.name);
    if (!a) continue;
    for (const part of String(r.with || '').split(/,|&|\+|\band\b|\//i)) {
      const b = find(part);
      if (!b || b === a) continue;
      const key = [a, b].sort().join('|');
      if (seen.has(key)) continue;
      seen.add(key);
      pairs.push([a, b]);
    }
  }
  return pairs;
}

// How uneven a set of teams is (lower is better). Friend pairs that end up apart add a smaller cost,
// so a request is only split when keeping it would cost more than about a third of a level.
const W_FRIEND = 0.35;
function cost(teams, pairs, totalSetters) {
  const avgs = teams.map(t => t.reduce((s, p) => s + level(p), 0) / (t.length || 1));
  let c = Math.max(...avgs) - Math.min(...avgs);
  // Setters: one per team where possible, never two on a team while another has none
  const setters = teams.map(t => t.filter(p => p.setter).length);
  const want = Math.min(1, Math.floor(totalSetters / teams.length));
  c += setters.filter(n => n < want).length * 1.5;
  c += (Math.max(...setters) - Math.min(...setters) > 1 ? 1 : 0);
  // Men and women spread across teams
  const women = teams.map(t => t.filter(p => /^f/i.test(p.gender || '')).length);
  c += (Math.max(...women) - Math.min(...women)) * 0.25;
  // Strongest players spread out (no team with two Pros while another has none)
  const top = teams.map(t => t.filter(p => level(p) <= 2).length);
  c += Math.max(0, Math.max(...top) - Math.min(...top) - 1) * 0.5;
  // Friend requests kept together
  const where = new Map();
  teams.forEach((t, i) => t.forEach(p => where.set(p.name, i)));
  for (const [a, b] of pairs) if (where.get(a) !== where.get(b)) c += W_FRIEND;
  return c;
}

// Build n teams. Tries several random starts and improves each by swapping players; returns the best.
export function buildTeams(pool, n, requests, tries = 40) {
  const pairs = friendPairs(pool, requests);
  const totalSetters = pool.filter(p => p.setter).length;
  let best = null, bestCost = Infinity;
  for (let k = 0; k < tries; k++) {
    // Start: snake draft by level with a little shuffling, friends placed next to each other
    const order = [...pool].sort((a, b) => level(a) - level(b) + (Math.random() - 0.5) * 1.5);
    const teams = Array.from({ length: n }, () => []);
    order.forEach((p, i) => { const r = Math.floor(i / n), c = i % n; teams[r % 2 ? n - 1 - c : c].push(p); });
    // Improve: swap two players on different teams while it lowers the cost
    let cur = cost(teams, pairs, totalSetters), improved = true;
    while (improved) {
      improved = false;
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
        for (let a = 0; a < teams[i].length; a++) for (let b = 0; b < teams[j].length; b++) {
          [teams[i][a], teams[j][b]] = [teams[j][b], teams[i][a]];
          const c = cost(teams, pairs, totalSetters);
          if (c < cur - 1e-9) { cur = c; improved = true; }
          else [teams[i][a], teams[j][b]] = [teams[j][b], teams[i][a]];
        }
      }
    }
    if (cur < bestCost) { bestCost = cur; best = teams.map(t => [...t]); }
  }
  const where = new Map();
  best.forEach((t, i) => t.forEach(p => where.set(p.name, i)));
  const kept = pairs.filter(([a, b]) => where.get(a) === where.get(b)).length;
  return { teams: best, pairs: pairs.length, kept };
}

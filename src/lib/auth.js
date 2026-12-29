// Per-person logins. Users live in the 'Admin Users' tab; passwords are stored hashed.
import crypto from 'crypto';
import { SHEET, rng, ensureTabs } from './sheets';

export const ROLES = {
  admin:  { label: 'Admin', tabs: ['dash', 'todo', 'setup', 'night', 'teams', 'players', 'packs', 'history', 'ladies', 'kids', 'money', 'schools', 'team'] },
  host:   { label: 'Host',  tabs: ['todo', 'setup', 'night', 'teams', 'players'] },
  ladies: { label: 'Ladies team coach', tabs: ['todo', 'ladies'] },
  kids:   { label: 'Kids coach', tabs: ['todo', 'kids'] },
  growth: { label: 'Growth coordinator', tabs: ['dash', 'todo', 'money', 'schools'] },   // sees the numbers, changes nothing in Money
  schools: { label: 'School calls', tabs: ['todo', 'schools'] },
  volunteer: { label: 'Volunteer', tabs: ['todo'] },   // weekly to-do list only
  planner: { label: 'To-do planner', tabs: ['todo'] },
  social: { label: 'Social media', tabs: ['todo', 'media'] },  // Marketing page in Program management: campaigns, accounts, marketing agents  // adds and edits to-do jobs (used by the Sunday planner agent)
};
// A login can have several roles, saved as "host,ladies". The old "coach" role = ladies + kids.
export function rolesOf(role) {
  const out = new Set();
  for (const r of String(role || '').toLowerCase().split(/[,\s]+/).filter(Boolean)) {
    if (r === 'coach') { out.add('ladies'); out.add('kids'); } else if (ROLES[r]) out.add(r);
  }
  return out.has('admin') ? ['admin'] : [...out];
}

const USERS = { title: 'Admin Users', head: ['Name', 'Roles (admin / host, ladies, kids, growth, schools, social, volunteer, planner)', 'Password (hashed)', 'Active (Y/N)', 'Created', 'Last Login'] };
export const COOKIE = 'ovc_session';
const MAX_AGE = 60 * 60 * 24 * 30; // 30 days

const legacyPassword = () => process.env.ADMIN_PASSWORD || process.env.NEXT_PUBLIC_ADMIN_PASSWORD || 'OVC2026';
const secret = () => process.env.SESSION_SECRET ||
  crypto.createHash('sha256').update('ovc-session:' + (process.env.GOOGLE_PRIVATE_KEY || 'dev')).digest('hex');

export const nameKey = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

export function hashPassword(pw) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(pw), salt, 32).toString('hex');
  return `scrypt$${salt}$${hash}`;
}
function checkPassword(pw, stored) {
  const [kind, salt, hash] = String(stored || '').split('$');
  if (kind !== 'scrypt' || !salt || !hash) return false;
  const test = crypto.scryptSync(String(pw), salt, 32);
  const real = Buffer.from(hash, 'hex');
  return real.length === test.length && crypto.timingSafeEqual(real, test);
}
const safeEq = (a, b) => {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

let cache = { at: 0, users: null };
export async function readUsers(s, fresh = false) {
  if (!fresh && cache.users && Date.now() - cache.at < 30000) return cache.users;
  await ensureTabs(s, [USERS]);
  const r = await s.spreadsheets.values.get({ spreadsheetId: SHEET, range: rng(USERS.title, 'A1:F') });
  const users = (r.data.values || []).slice(1).filter(x => (x[0] || '').trim()).map(x => ({
    name: x[0].trim(), role: (x[1] || '').trim().toLowerCase(), hash: x[2] || '',
    active: (x[3] || 'Y').trim().toUpperCase() !== 'N', created: x[4] || '', lastLogin: x[5] || '',
  }));
  cache = { at: Date.now(), users };
  return users;
}
export async function writeUsers(s, users) {
  await ensureTabs(s, [USERS]);
  await s.spreadsheets.values.clear({ spreadsheetId: SHEET, range: rng(USERS.title, 'A2:F') });
  if (users.length) {
    await s.spreadsheets.values.update({
      spreadsheetId: SHEET, range: rng(USERS.title, 'A2'), valueInputOption: 'RAW',
      requestBody: { values: users.map(u => [u.name, u.role, u.hash, u.active ? 'Y' : 'N', u.created || '', u.lastLogin || '']) },
    });
  }
  cache = { at: Date.now(), users };
}

// ── Signed session token ────────────────────────────────────
const b64 = s => Buffer.from(s).toString('base64url');
function sign(payload) {
  const body = b64(JSON.stringify(payload));
  const mac = crypto.createHmac('sha256', secret()).update(body).digest('base64url');
  return `${body}.${mac}`;
}
function unsign(token) {
  const [body, mac] = String(token || '').split('.');
  if (!body || !mac) return null;
  const good = crypto.createHmac('sha256', secret()).update(body).digest('base64url');
  if (!safeEq(mac, good)) return null;
  try { const p = JSON.parse(Buffer.from(body, 'base64url').toString()); return p.exp > Date.now() ? p : null; } catch { return null; }
}
// Version stamp: changes whenever the password changes, so old logins stop working.
const stamp = hash => crypto.createHash('sha256').update(String(hash)).digest('hex').slice(0, 12);

export function sessionCookie(user) {
  const token = sign({ n: user.name, v: user.legacy ? 'legacy' : stamp(user.hash), exp: Date.now() + MAX_AGE * 1000 });
  return `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Secure; Max-Age=${MAX_AGE}`;
}
export const clearCookie = () => `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Secure; Max-Age=0`;

function readCookie(req) {
  const raw = req.headers.get('cookie') || '';
  const m = raw.split(/;\s*/).find(c => c.startsWith(COOKIE + '='));
  return m ? m.slice(COOKIE.length + 1) : '';
}

// Before any admin account exists, the old shared password still works once,
// logging in as "Keri" (admin) who must then set her own password.
const hasAdmin = users => users.some(u => rolesOf(u.role).includes('admin') && u.active && u.hash);

/** Who is calling? Returns { name, role, mustChange } or null. */
export async function getMe(s, req) {
  const p = unsign(readCookie(req));
  if (!p) return null;
  const users = await readUsers(s);
  if (p.v === 'legacy') {
    if (hasAdmin(users)) return null;
    return { name: p.n, role: 'admin', roles: ['admin'], mustChange: true };
  }
  const u = users.find(x => nameKey(x.name) === nameKey(p.n));
  const roles = u ? rolesOf(u.role) : [];
  if (!u || !u.active || !roles.length || stamp(u.hash) !== p.v) return null;
  return { name: u.name, role: roles.join(','), roles, mustChange: false };
}

export async function login(s, name, password) {
  const users = await readUsers(s, true);
  if (!hasAdmin(users) && nameKey(name) === 'keri' && safeEq(password, legacyPassword())) {
    return { user: { name: 'Keri', role: 'admin', legacy: true }, me: { name: 'Keri', role: 'admin', roles: ['admin'], mustChange: true } };
  }
  const u = users.find(x => nameKey(x.name) === nameKey(name));
  const roles = u ? rolesOf(u.role) : [];
  if (!u || !u.active || !roles.length || !checkPassword(password, u.hash)) return null;
  return { user: u, me: { name: u.name, role: roles.join(','), roles, mustChange: false } };
}

// Does this person have one of these roles? Admin can do everything a role can.
export function can(me, ...roles) {
  if (!me || me.mustChange) return false;
  const mine = me.roles || rolesOf(me.role);
  return mine.includes('admin') || roles.some(r => mine.includes(r));
}
export const isAdmin = me => !!me && (me.roles || rolesOf(me.role)).includes('admin');

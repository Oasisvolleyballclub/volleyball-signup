import { NextResponse } from 'next/server';
import { getSheets, logActivity, readActivity, uaeNow } from '@/lib/sheets';
import { getMe, login, readUsers, writeUsers, hashPassword, sessionCookie, clearCookie, can, nameKey, ROLES, rolesOf } from '@/lib/auth';

export const dynamic = 'force-dynamic';

const json = (d, status = 200, cookie) => {
  const res = NextResponse.json(d, { status });
  if (cookie) res.headers.set('Set-Cookie', cookie);
  return res;
};
const publicUser = u => ({ name: u.name, role: rolesOf(u.role).join(','), roles: rolesOf(u.role), active: u.active, created: u.created, lastLogin: u.lastLogin, hasPassword: !!u.hash });

export async function GET(req) {
  try {
    const me = await getMe(getSheets(), req);
    return json({ me });
  } catch (e) { return json({ error: e.message }, 500); }
}

export async function POST(req) {
  try {
    const s = getSheets();
    const body = await req.json();
    const me = await getMe(s, req);

    switch (body.action) {
      case 'login': {
        const r = await login(s, String(body.name || ''), String(body.password || ''));
        if (!r) {
          await new Promise(ok => setTimeout(ok, 600)); // slow down guessing
          return json({ error: 'Name or password is wrong' }, 401);
        }
        if (!r.user.legacy) {
          const users = await readUsers(s, true);
          const u = users.find(x => nameKey(x.name) === nameKey(r.user.name));
          if (u) { u.lastLogin = uaeNow(); await writeUsers(s, users); }
        }
        await logActivity(s, r.me, 'Logged in');
        return json({ me: r.me }, 200, sessionCookie(r.user));
      }

      case 'logout':
        return json({ me: null }, 200, clearCookie());

      case 'change_password': {
        if (!me) return json({ error: 'Please log in again' }, 401);
        const pw = String(body.newPassword || '');
        if (pw.length < 6) return json({ error: 'Use at least 6 characters' }, 400);
        const users = await readUsers(s, true);
        let u = users.find(x => nameKey(x.name) === nameKey(me.name));
        if (!u) { u = { name: me.name, role: 'admin', active: true, created: uaeNow(), lastLogin: uaeNow() }; users.push(u); }
        u.hash = hashPassword(pw);
        await writeUsers(s, users);
        await logActivity(s, me, 'Changed own password');
        return json({ me: { name: u.name, role: rolesOf(u.role).join(','), roles: rolesOf(u.role), mustChange: false } }, 200, sessionCookie(u));
      }

      case 'list_users': {
        if (!can(me, 'admin')) return json({ error: 'Admins only' }, 403);
        return json({ users: (await readUsers(s, true)).map(publicUser) });
      }

      case 'save_user': {
        if (!can(me, 'admin')) return json({ error: 'Admins only' }, 403);
        const name = String(body.name || '').trim();
        const role = rolesOf(Array.isArray(body.roles) ? body.roles.join(',') : body.role).join(',');
        if (!name) return json({ error: 'Name is required' }, 400);
        if (!role) return json({ error: 'Pick at least one role' }, 400);
        const users = await readUsers(s, true);
        const orig = body.originalName ? users.find(x => nameKey(x.name) === nameKey(body.originalName)) : null;
        const clash = users.find(x => nameKey(x.name) === nameKey(name));
        if (clash && clash !== orig) return json({ error: `There is already a login called "${clash.name}"` }, 400);
        const u = orig || { created: uaeNow(), lastLogin: '', hash: '' };
        if (!orig) users.push(u);
        // Don't let the last admin lock themselves out
        const willBeAdmins = users.filter(x => (x === u ? role === 'admin' && body.active !== false : rolesOf(x.role).includes('admin') && x.active));
        if (!willBeAdmins.length) return json({ error: 'There must always be at least one active admin' }, 400);
        u.name = name; u.role = role; u.active = body.active !== false;
        if (body.password) {
          if (String(body.password).length < 6) return json({ error: 'Password needs at least 6 characters' }, 400);
          u.hash = hashPassword(body.password);
        }
        if (!u.hash) return json({ error: 'Set a password for the new login' }, 400);
        await writeUsers(s, users);
        await logActivity(s, me, orig ? 'Updated login' : 'Added login', `${name} (${role})${body.password ? ', password set' : ''}${u.active ? '' : ', deactivated'}`);
        return json({ users: users.map(publicUser) });
      }

      case 'activity': {
        if (!can(me, 'admin')) return json({ error: 'Admins only' }, 403);
        return json({ activity: await readActivity(s, Number(body.limit) || 200) });
      }

      default:
        return json({ error: 'Unknown action' }, 400);
    }
  } catch (e) { return json({ error: e.message }, 500); }
}

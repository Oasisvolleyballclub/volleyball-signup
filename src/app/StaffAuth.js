'use client';
import Icon from './Icons';
import { useState, useEffect } from 'react';

// Must match ROLES in src/lib/auth.js (the server enforces it; this only decides which tabs show)
export const ROLE_TABS = {
  admin: ['setup', 'night', 'teams', 'players', 'history', 'ladies', 'kids', 'money', 'team'],
  host:  ['setup', 'night', 'teams', 'players'],
  coach: ['ladies', 'kids'],
  kids:  ['kids'],
};
const ROLE_INFO = {
  admin: { label: 'Admin', what: 'Everything, including money and logins' },
  host:  { label: 'Host',  what: 'Social games: sessions, tonight, teams, players' },
  coach: { label: 'Coach', what: 'Ladies roll call and kids groups, no money' },
  kids:  { label: 'Kids coach', what: 'Kids groups only: attendance, players, notes' },
};

async function post(body) {
  const r = await fetch('/api/auth', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const d = await r.json().catch(() => ({ error: 'Something went wrong' }));
  if (!r.ok || d.error) throw new Error(d.error || 'Something went wrong');
  return d;
}

export function LoginCard({ onLogin }) {
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const go = async () => {
    if (!name.trim() || !password) return;
    setBusy(true); setErr('');
    try { onLogin((await post({ action: 'login', name: name.trim(), password })).me); }
    catch (e) { setErr(e.message); }
    setBusy(false);
  };
  return (
    <div className="lock">
      <div className="lock-card">
        <img className="lock-logo" src="/logo.png" alt="Oasis Volleyball Club" />
        <div className="lock-title">Staff login</div>
        <div className="lock-sub">For admins, hosts and coaches</div>
        <input className="inp" placeholder="Your name" autoComplete="username" value={name} onChange={e => setName(e.target.value)} style={{ marginBottom: 10 }} />
        <input className="inp" type="password" placeholder="Password" autoComplete="current-password" value={password}
          onChange={e => setPassword(e.target.value)} onKeyDown={e => e.key === 'Enter' && go()} style={{ marginBottom: 12 }} />
        <button className="btn-primary" disabled={busy} onClick={go}>{busy ? 'Checking…' : 'Log in'}</button>
        {err && <div className="alert-err">{err}</div>}
      </div>
    </div>
  );
}

function PasswordFields({ onSave, busy, label }) {
  const [a, setA] = useState(''); const [b, setB] = useState(''); const [err, setErr] = useState('');
  const save = () => {
    if (a.length < 6) return setErr('Use at least 6 characters');
    if (a !== b) return setErr("The two passwords don't match");
    setErr(''); onSave(a).catch(e => setErr(e.message));
  };
  return (
    <>
      <input className="inp" type="password" autoComplete="new-password" placeholder="New password" value={a} onChange={e => setA(e.target.value)} style={{ marginBottom: 10 }} />
      <input className="inp" type="password" autoComplete="new-password" placeholder="Type it again" value={b} onChange={e => setB(e.target.value)} onKeyDown={e => e.key === 'Enter' && save()} style={{ marginBottom: 12 }} />
      <button className="btn-primary" disabled={busy} onClick={save}>{busy ? 'Saving…' : label}</button>
      {err && <div className="alert-err">{err}</div>}
    </>
  );
}

export function SetPasswordCard({ me, onDone }) {
  const [busy, setBusy] = useState(false);
  return (
    <div className="lock">
      <div className="lock-card">
        <img className="lock-logo" src="/logo.png" alt="Oasis Volleyball Club" />
        <div className="lock-title">Hi {me.name}!</div>
        <div className="lock-sub">Set your own password. After this, the old shared password stops working for everyone.</div>
        <PasswordFields busy={busy} label="Save my password" onSave={async pw => {
          setBusy(true);
          try { onDone((await post({ action: 'change_password', newPassword: pw })).me); } finally { setBusy(false); }
        }} />
      </div>
    </div>
  );
}

export function UserBar({ me, onChange }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  return (
    <>
      <div className="glist">
        <div className="grow" style={{ cursor: 'default' }}>
          <span className="gi" style={{ borderRadius: '50%', background: '#12cdbd', color: '#0d1b5e', fontWeight: 700, fontSize: 15 }}>{(me.name || '?').slice(0, 1).toUpperCase()}</span>
          <span className="gt">{me.name}<span style={{ display: 'block', fontSize: 13, color: '#6e6e73', marginTop: 1 }}>{ROLE_INFO[me.role]?.label}</span></span>
        </div>
        <button className="grow" onClick={() => { setOpen(o => !o); setDone(false); }}>
          <span className="gi" style={{ background: '#8e8e93' }}><Icon n="key" size={17} stroke={2} /></span>
          <span className="gt">Change password</span>
          <span className="gc"><Icon n="chevron" size={18} /></span>
        </button>
        <button className="grow" style={{ color: '#e5383b' }} onClick={async () => { await post({ action: 'logout' }).catch(() => {}); onChange(null); }}>
          <span className="gi" style={{ background: '#e5383b' }}><Icon n="back" size={17} stroke={2.2} /></span>
          <span className="gt">Log out</span>
        </button>
      </div>
      {open && (
        <div className="card">
          {done ? <div className="alert-info">Password changed</div> :
            <PasswordFields busy={busy} label="Save new password" onSave={async pw => {
              setBusy(true);
              try { onChange((await post({ action: 'change_password', newPassword: pw })).me); setDone(true); } finally { setBusy(false); }
            }} />}
        </div>
      )}
    </>
  );
}

export function TeamAdmin({ me }) {
  const [users, setUsers] = useState(null);
  const [activity, setActivity] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState(null); // { originalName?, name, role, password, active }
  const [filter, setFilter] = useState('');

  const load = async () => {
    setErr('');
    try {
      const [u, a] = await Promise.all([post({ action: 'list_users' }), post({ action: 'activity', limit: 300 })]);
      setUsers(u.users); setActivity(a.activity);
    } catch (e) { setErr(e.message); }
  };
  useEffect(() => { load(); }, []);

  const save = async () => {
    setBusy(true); setErr('');
    try {
      const d = await post({ action: 'save_user', ...form });
      setUsers(d.users); setForm(null);
      post({ action: 'activity', limit: 300 }).then(a => setActivity(a.activity)).catch(() => {});
    } catch (e) { setErr(e.message); }
    setBusy(false);
  };

  const shown = (activity || []).filter(a => !filter || `${a.who} ${a.action} ${a.details}`.toLowerCase().includes(filter.toLowerCase()));

  return (
    <div className="pad">
      {err && <div className="alert-err" style={{ marginTop: 0, marginBottom: 12 }}>{err}</div>}
      <div className="sec" style={{ marginTop: 4 }}>Who can log in</div>
      {!users && <div style={{ color: '#6e6e73', fontSize: 14 }}>Loading…</div>}
      {users?.map(u => (
        <div key={u.name} className="card" style={{ padding: 12, opacity: u.active ? 1 : .55, cursor: 'pointer' }}
          onClick={() => setForm({ originalName: u.name, name: u.name, role: u.role, password: '', active: u.active })}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <b style={{ fontSize: 15 }}>{u.name}{u.name === me.name ? ' (you)' : ''}</b>
            <span className={u.role === 'admin' ? 'pill-navy' : u.role === 'host' ? 'pill-blue' : 'pill-green'} style={{ marginTop: 0, fontSize: 12, padding: '3px 10px' }}>{ROLE_INFO[u.role]?.label || u.role}</span>
          </div>
          <div style={{ fontSize: 13, color: '#6e6e73', marginTop: 3 }}>
            {u.active ? (u.lastLogin ? `Last login ${u.lastLogin}` : 'Has not logged in yet') : 'Deactivated — cannot log in'}
          </div>
        </div>
      ))}
      {!form && <button className="btn-primary btn-teal" onClick={() => setForm({ name: '', role: 'host', password: '', active: true })}>+ Add a login</button>}

      {form && (
        <div className="card" style={{ border: '1.5px solid #0d1b5e' }}>
          <div style={{ fontSize: 15, fontWeight: 700, color: '#0d1b5e', marginBottom: 12 }}>{form.originalName ? `Edit ${form.originalName}` : 'New login'}</div>
          <div className="fl"><label>Name (what they type to log in)</label>
            <input className="inp" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} />
          </div>
          <div className="fl"><label>Role</label>
            {Object.entries(ROLE_INFO).map(([k, r]) => (
              <div key={k} className={`tog${form.role === k ? ' on' : ''}`} style={{ marginBottom: 6 }} onClick={() => setForm(f => ({ ...f, role: k }))}>
                <span>{form.role === k ? '● ' : '○ '}{r.label}<span style={{ fontWeight: 500, color: '#6e6e73' }}> — {r.what}</span></span>
              </div>
            ))}
          </div>
          <div className="fl"><label>{form.originalName ? 'New password (leave blank to keep)' : 'Password (share it with them privately)'}</label>
            <input className="inp" value={form.password} onChange={e => setForm(f => ({ ...f, password: e.target.value }))} placeholder="At least 6 characters" />
          </div>
          {form.originalName && (
            <div className={`tog${form.active ? ' on' : ''}`} style={{ marginBottom: 12 }} onClick={() => setForm(f => ({ ...f, active: !f.active }))}>
              <span>{form.active ? 'Active · can log in' : 'Deactivated · cannot log in'}</span>
            </div>
          )}
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn-primary" style={{ flex: 1 }} disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save'}</button>
            <button className="btn-outline" onClick={() => setForm(null)}>Cancel</button>
          </div>
        </div>
      )}

      <div className="sec sec-line">Activity</div>
      <input className="inp" placeholder="Search (name, action…)" value={filter} onChange={e => setFilter(e.target.value)} style={{ marginBottom: 10 }} />
      <div className="card" style={{ padding: '4px 14px' }}>
        {!activity && <div style={{ padding: 8, color: '#6e6e73', fontSize: 14 }}>Loading…</div>}
        {activity && shown.length === 0 && <div style={{ padding: 8, color: '#8e8e93', fontSize: 14 }}>Nothing yet</div>}
        {shown.slice(0, 150).map((a, i) => (
          <div key={i} style={{ padding: '8px 0', borderBottom: '1px solid #f1f5f9', fontSize: 14 }}>
            <div><b>{a.who}</b> <span style={{ color: '#3a3a3c' }}>{a.action.replace(/_/g, ' ')}</span></div>
            <div style={{ fontSize: 13, color: '#8e8e93' }}>{a.time}{a.details ? ` · ${a.details}` : ''}</div>
          </div>
        ))}
      </div>
      <button className="btn-ghost" style={{ marginTop: 12 }} onClick={load}><Icon n="refresh" size={17} />Refresh</button>
    </div>
  );
}

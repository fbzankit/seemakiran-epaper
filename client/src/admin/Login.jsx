import { useEffect, useState } from 'react';
import { api } from '../api.js';

export default function Login({ onLogin, siteName }) {
  const [setup, setSetup] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { api('/auth/status').then((r) => setSetup(r.needsSetup)).catch(() => setSetup(false)); }, []);

  async function submit(e) {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget));
    if (setup && f.password !== f.password2) { setErr('Passwords do not match.'); return; }
    setBusy(true); setErr('');
    try {
      const r = await api(setup ? '/auth/setup' : '/auth/login', { method: 'POST', body: { username: f.username, password: f.password } });
      onLogin(r.token, r.username);
    } catch (e2) { setErr(e2.message); } finally { setBusy(false); }
  }

  if (setup === null) return null;
  return (
    <div className="login-page">
      <form className="login card" onSubmit={submit}>
        <img className="login-logo" src="/brand/logo-full.png" alt={siteName} /><div className="abrand big"><small>ई-पेपर Admin</small></div>
        <h1>{setup ? 'Create admin account' : 'Login'}</h1>
        {setup && <p className="muted">First time setup — choose the username and password you will use to manage the e-paper.</p>}
        {err && <div className="flash flash-err">{err}</div>}
        <label>Username<input name="username" required autoComplete="username" /></label>
        <label>Password<input name="password" type="password" required minLength={setup ? 8 : undefined} autoComplete={setup ? 'new-password' : 'current-password'} /></label>
        {setup && <label>Confirm password<input name="password2" type="password" required autoComplete="new-password" /></label>}
        <button className="abtn abtn-primary abtn-block" type="submit" disabled={busy}>{setup ? 'Create account' : 'Login'}</button>
        <a className="muted small" href="/">← Back to website</a>
      </form>
    </div>
  );
}

import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { NavLink, Route, Routes, useNavigate } from 'react-router-dom';
import { api, getToken, setToken } from '../api.js';
import Login from './Login.jsx';
import Editions from './Editions.jsx';
import EditEdition from './EditEdition.jsx';
import Messages from './Messages.jsx';
import Settings from './Settings.jsx';
import '../styles/admin.css';

const Ctx = createContext(null);
export const useAdmin = () => useContext(Ctx);

export default function AdminApp() {
  const [user, setUser] = useState(getToken() ? '…' : null);
  const [flash, setFlashState] = useState(null);
  const [unread, setUnread] = useState(0);
  const [siteName, setSiteName] = useState('सीमा किरण');
  const nav = useNavigate();

  const setFlash = useCallback((text, type = 'ok') => { setFlashState(text ? { text, type } : null); if (text) window.scrollTo({ top: 0, behavior: 'smooth' }); }, []);
  const refreshUnread = useCallback(() => api('/admin/stats', { auth: true }).then((s) => setUnread(s.unread)).catch(() => {}), []);

  useEffect(() => {
    document.body.className = '';
    document.title = 'Admin · e-paper';
    api('/settings').then((s) => setSiteName(s.siteNameHi)).catch(() => {});
    const onOut = () => setUser(null);
    window.addEventListener('sk-logout', onOut);
    if (getToken()) api('/auth/me', { auth: true }).then((r) => setUser(r.username)).catch(() => setUser(null));
    return () => window.removeEventListener('sk-logout', onOut);
  }, []);
  useEffect(() => { if (user && user !== '…') refreshUnread(); }, [user, refreshUnread]);

  const login = (token, username) => { setToken(token); setUser(username); };
  const logout = () => { setToken(null); setUser(null); nav('/admin'); };

  if (!user) return <Login onLogin={login} siteName={siteName} />;
  if (user === '…') return null;

  return (
    <Ctx.Provider value={{ flash, setFlash, refreshUnread, setToken }}>
      <header className="ahead">
        <NavLink className="abrand" to="/admin"><img className="abrand-img" src="/brand/emblem.png" alt="" /><span>{siteName}</span> <small>ई-पेपर Admin</small></NavLink>
        <nav className="anav">
          <NavLink to="/admin" end className={({ isActive }) => (isActive ? 'on' : '')} onClick={() => setFlash(null)}>📰 <span>E-Papers</span></NavLink>
          <NavLink to="/admin/messages" className={({ isActive }) => (isActive ? 'on' : '')} onClick={() => setFlash(null)}>✉️ <span>Messages</span>{unread > 0 && <b className="badge">{unread}</b>}</NavLink>
          <NavLink to="/admin/settings" className={({ isActive }) => (isActive ? 'on' : '')} onClick={() => setFlash(null)}>⚙️ <span>Settings</span></NavLink>
          <a href="/" target="_blank" rel="noopener">🌐 <span>View site</span></a>
          <a href="#logout" onClick={(e) => { e.preventDefault(); logout(); }}>⏻ <span>Logout</span></a>
        </nav>
      </header>
      <main className="amain">
        {flash && <div className={`flash flash-${flash.type}`}>{flash.text}</div>}
        <Routes>
          <Route index element={<Editions />} />
          <Route path="editions/:id" element={<EditEdition />} />
          <Route path="messages" element={<Messages />} />
          <Route path="settings" element={<Settings />} />
          <Route path="*" element={<Editions />} />
        </Routes>
      </main>
    </Ctx.Provider>
  );
}

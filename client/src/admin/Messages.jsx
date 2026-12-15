import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { useAdmin } from './AdminApp.jsx';

const wa = (p) => { const d = p.replace(/\D+/g, ''); return d.length === 10 ? '91' + d : d; };

export default function Messages() {
  const { refreshUnread } = useAdmin();
  const [items, setItems] = useState(null);
  const [email, setEmail] = useState('');
  const load = () => api('/admin/messages', { auth: true }).then((r) => { setItems(r.items); refreshUnread(); });
  useEffect(() => { load(); api('/admin/settings', { auth: true }).then((s) => setEmail(s.contactEmail)); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const act = async (path, method, body) => { await api(path, { method, auth: true, body }); load(); };

  return (
    <section className="card">
      <div className="card-head">
        <h2>Contact messages</h2>
        {items?.length > 0 && <button className="abtn abtn-sm" onClick={() => act('/admin/messages/read-all', 'POST')}>Mark all read</button>}
      </div>
      <p className="muted small">Every message from the website's contact form is saved here{email ? <> and emailed to <b>{email}</b></> : ' — set an email in Settings to also receive them by email'}.</p>
      {items?.length === 0 && <p className="muted">No messages yet.</p>}
      <div className="mlist">
        {items?.map((m) => (
          <article key={m._id} className={'msg' + (m.read ? '' : ' is-new')}>
            <header>
              <b>{m.name}</b>
              <span className="tag tag-mute">{m.subject}</span>
              <small className="muted">{new Date(m.createdAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}{m.mailed ? ' · ✉ emailed' : ''}</small>
            </header>
            <p style={{ whiteSpace: 'pre-line' }}>{m.message}</p>
            <footer>
              <a className="abtn abtn-sm abtn-wa" href={`https://wa.me/${wa(m.phone)}`} target="_blank" rel="noopener">WhatsApp {m.phone}</a>
              <a className="abtn abtn-sm" href={`tel:${m.phone.replace(/[^\d+]/g, '')}`}>Call</a>
              {m.email && <a className="abtn abtn-sm" href={`mailto:${m.email}`}>Email</a>}
              <button className="abtn abtn-sm" onClick={() => act(`/admin/messages/${m._id}`, 'PATCH', { read: !m.read })}>{m.read ? 'Mark unread' : 'Mark read'}</button>
              <button className="abtn abtn-sm abtn-danger" onClick={() => window.confirm('Delete this message?') && act(`/admin/messages/${m._id}`, 'DELETE')}>Delete</button>
            </footer>
          </article>
        ))}
      </div>
    </section>
  );
}

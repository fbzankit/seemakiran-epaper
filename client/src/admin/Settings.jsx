import { useEffect, useState } from 'react';
import { api, uploadWithProgress } from '../api.js';
import { useAdmin } from './AdminApp.jsx';

const GROUPS = {
  Website: [['siteNameHi', 'Newspaper name (Hindi)'], ['siteNameEn', 'Newspaper name (English)'], ['tagline', 'Tagline'], ['archiveDays', 'Days shown in the date strip (7–31)', 'number']],
  'Contact number': [['phone', 'Phone number (used for Call)', 'tel'], ['whatsapp', 'WhatsApp number (leave empty to use the phone number)', 'tel'], ['contactEmail', 'Email that receives contact-form messages', 'email'], ['address', 'Office address', 'textarea']],
  'Social links': [['facebookUrl', 'Facebook page URL', 'url'], ['instagramUrl', 'Instagram profile URL', 'url'], ['youtubeUrl', 'YouTube channel URL (optional)', 'url']],
  'Email sending (SMTP)': [['smtpHost', 'SMTP host (e.g. smtp.gmail.com, smtp.hostinger.com). Empty = server sendmail'], ['smtpPort', 'SMTP port', 'number'], ['smtpSecure', 'Encryption', 'select'], ['smtpUser', 'SMTP username (usually the full email address)'], ['smtpPass', 'SMTP password / app password', 'password'], ['mailFrom', 'From address (empty = SMTP username)', 'email']],
};

export default function Settings() {
  const { setFlash, setToken } = useAdmin();
  const [s, setS] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { api('/admin/settings', { auth: true }).then(setS); }, []);
  if (!s) return null;
  const set = (k) => (e) => setS({ ...s, [k]: e.target.value });

  async function save(e) {
    e.preventDefault(); setBusy(true);
    const body = {};
    Object.values(GROUPS).flat().forEach(([k]) => { body[k] = s[k] ?? ''; });
    try { const r = await api('/admin/settings', { method: 'PUT', auth: true, body }); setS({ ...r.settings, smtpPass: '' }); setFlash(r.message); }
    catch (err) { setFlash(err.message, 'err'); } finally { setBusy(false); }
  }
  async function logo(file, remove) {
    const fd = new FormData();
    if (file) fd.set('logo', file); if (remove) fd.set('remove', '1');
    try { const r = await uploadWithProgress('/admin/settings/logo', fd); setS({ ...s, logoUrl: r.settings.logoUrl }); setFlash(r.message); }
    catch (err) { setFlash(err.message, 'err'); }
  }
  async function testMail() {
    try { const r = await api('/admin/settings/test-email', { method: 'POST', auth: true }); setFlash(r.message); } catch (err) { setFlash(err.message, 'err'); }
  }
  async function password(e) {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget));
    if (f.next !== f.next2) { setFlash('New passwords do not match.', 'err'); return; }
    try { const r = await api('/auth/password', { method: 'POST', auth: true, body: f }); setToken(r.token); e.target.reset(); setFlash(r.message); }
    catch (err) { setFlash(err.message, 'err'); }
  }

  const field = ([k, label, type = 'text']) => (
    <label key={k} className={type === 'textarea' ? 'span2' : ''}>{label}
      {type === 'textarea' ? <textarea rows={2} value={s[k] || ''} onChange={set(k)} />
        : type === 'select' ? <select value={s[k]} onChange={set(k)}><option value="tls">TLS (port 587)</option><option value="ssl">SSL (port 465)</option><option value="none">None</option></select>
        : type === 'password' ? <input type="password" value={s[k] || ''} onChange={set(k)} placeholder={s.smtpPassSet ? '•••••••• (saved — leave empty to keep)' : ''} autoComplete="new-password" />
        : <input type={type === 'url' ? 'text' : type} inputMode={type === 'url' ? 'url' : undefined} placeholder={type === 'url' ? 'https://' : undefined} value={s[k] ?? ''} onChange={set(k)} />}
    </label>
  );

  return (
    <>
      <form className="settings" onSubmit={save}>
        {Object.entries(GROUPS).map(([g, fields]) => (
          <section className="card" key={g}>
            <h2>{g}</h2>
            <div className="grid2">
              {fields.map(field)}
              {g === 'Website' && (
                <label className="span2">Logo image (optional — replaces the text name in the header)
                  <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => e.target.files[0] && logo(e.target.files[0])} />
                  {s.logoUrl && <span className="logo-now"><img src={s.logoUrl} alt="" /> <button type="button" className="abtn abtn-sm" onClick={() => logo(null, true)}>Remove logo</button></span>}
                </label>
              )}
            </div>
            {g === 'Contact number' && <p className="muted small">Preview: <a href={`https://wa.me/${s.whatsappNumber}`} target="_blank" rel="noopener">WhatsApp link</a> · <a href={`tel:${s.telNumber}`}>Call link</a>. On phones, WhatsApp opens the app; on computers it opens WhatsApp Web/Desktop. Save to update the preview.</p>}
            {g === 'Email sending (SMTP)' && <p className="muted small">Gmail: host <code>smtp.gmail.com</code>, port 587, TLS, your Gmail address and an <a href="https://myaccount.google.com/apppasswords" target="_blank" rel="noopener">App Password</a>. Hostinger: <code>smtp.hostinger.com</code>, 465, SSL.</p>}
          </section>
        ))}
        <div className="sticky-save"><button className="abtn abtn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save settings'}</button></div>
      </form>
      <div className="grid2 cards2">
        <div className="card">
          <h2>Test email</h2>
          <p className="muted small">Sends a test message to the contact email above. Save settings first.</p>
          <button className="abtn" onClick={testMail}>Send test email</button>
        </div>
        <form className="card" onSubmit={password}>
          <h2>Change password</h2>
          <label>Current password<input type="password" name="current" required autoComplete="current-password" /></label>
          <label>New password<input type="password" name="next" required minLength={8} autoComplete="new-password" /></label>
          <label>Repeat new password<input type="password" name="next2" required minLength={8} autoComplete="new-password" /></label>
          <button className="abtn">Change password</button>
        </form>
      </div>
    </>
  );
}

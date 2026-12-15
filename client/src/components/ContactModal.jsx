import { useRef, useState } from 'react';
import Modal from './Modal.jsx';
import Icon from './Icon.jsx';
import { useSite } from '../SiteContext.jsx';
import { api } from '../api.js';

const SUBJECTS = ['सामान्य जानकारी', 'विज्ञापन', 'समाचार / सूचना भेजें', 'सदस्यता / वितरण', 'सुझाव / शिकायत'];

export function ContactForm({ onSent, inline }) {
  const { toast, waLink, telLink } = useSite();
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const form = useRef();

  async function submit(e) {
    e.preventDefault();
    const f = form.current;
    if (!f.checkValidity()) { setMsg({ err: true, text: 'कृपया सभी ज़रूरी (*) जानकारी सही भरें।' }); f.querySelector(':invalid')?.focus(); return; }
    setBusy(true); setMsg(null);
    try {
      const res = await api('/contact', { method: 'POST', body: Object.fromEntries(new FormData(f)) });
      setMsg({ text: res.message });
      toast(res.message, 4500);
      f.reset();
      setTimeout(() => { onSent?.(); setMsg(null); }, inline ? 6000 : 2200);
    } catch (err) {
      setMsg({ err: true, text: err.status ? err.message : 'नेटवर्क त्रुटि। कृपया दोबारा प्रयास करें या WhatsApp करें।' });
    } finally { setBusy(false); }
  }

  return (
      <form className="contact-form" ref={form} onSubmit={submit} noValidate>
        {inline ? <h3>संदेश भेजें</h3> : <h2 id="contactTitle">संपर्क करें</h2>}
        <p className="muted">अपना विवरण भरें, हम जल्द से जल्द जवाब देंगे।</p>
        <input type="text" name="website" className="hp" tabIndex={-1} autoComplete="off" aria-hidden="true" />
        <label>नाम *<input name="name" required minLength={2} maxLength={120} autoComplete="name" /></label>
        <div className="row2">
          <label>मोबाइल *<input name="phone" type="tel" required inputMode="tel" pattern="[0-9+\-\s]{10,20}" autoComplete="tel" /></label>
          <label>ईमेल<input name="email" type="email" autoComplete="email" /></label>
        </div>
        <label>विषय<select name="subject">{SUBJECTS.map((s) => <option key={s}>{s}</option>)}</select></label>
        <label>संदेश *<textarea name="message" rows={4} required minLength={5} maxLength={3000} /></label>
        {msg && <p className={'form-msg ' + (msg.err ? 'is-err' : 'is-ok')} role="status">{msg.text}</p>}
        <button className="btn btn-primary btn-block" type="submit" disabled={busy}>{busy ? 'भेजा जा रहा है…' : 'संदेश भेजें'}</button>
        {!inline && <div className="modal-alt">
          या सीधे: <a href={waLink()} target="_blank" rel="noopener"><Icon name="whatsapp" size={16} /> WhatsApp</a> · <a href={telLink}><Icon name="phone" size={16} /> कॉल</a>
        </div>}
      </form>
  );
}

export default function ContactModal() {
  const { contactOpen, closeContact } = useSite();
  return (
    <Modal open={contactOpen} onClose={closeContact} labelledBy="contactTitle">
      <ContactForm onSent={closeContact} />
    </Modal>
  );
}

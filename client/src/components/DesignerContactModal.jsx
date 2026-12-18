import { useRef, useState } from 'react';
import Modal from './Modal.jsx';
import { useSite } from '../SiteContext.jsx';
import { api } from '../api.js';

export default function DesignerContactModal() {
  const { designerContactOpen, closeDesignerContact, toast } = useSite();
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const form = useRef();

  async function submit(e) {
    e.preventDefault();
    const f = form.current;
    if (!f.checkValidity()) { setMsg({ err: true, text: 'कृपया सभी ज़रूरी (*) जानकारी सही भरें।' }); f.querySelector(':invalid')?.focus(); return; }
    setBusy(true); setMsg(null);
    try {
      const res = await api('/designer-contact', { method: 'POST', body: Object.fromEntries(new FormData(f)) });
      setMsg({ text: res.message });
      toast(res.message, 4500);
      f.reset();
      setTimeout(() => { closeDesignerContact(); setMsg(null); }, 2200);
    } catch (err) {
      setMsg({ err: true, text: err.status ? err.message : 'नेटवर्क त्रुटि। कृपया दोबारा प्रयास करें।' });
    } finally { setBusy(false); }
  }

  return (
    <Modal open={designerContactOpen} onClose={closeDesignerContact} labelledBy="designerContactTitle">
      <form className="contact-form" ref={form} onSubmit={submit} noValidate>
        <h2 id="designerContactTitle">वेबसाइट डिज़ाइनर से संपर्क करें</h2>
        <p className="muted">अपना विवरण भरें — यह सीधे Ankit Sukhija को मेल हो जाएगा।</p>
        <input type="text" name="website" className="hp" tabIndex={-1} autoComplete="off" aria-hidden="true" />
        <label>नाम *<input name="name" required minLength={2} maxLength={120} autoComplete="name" /></label>
        <div className="row2">
          <label>ईमेल *<input name="email" type="email" required autoComplete="email" /></label>
          <label>मोबाइल<input name="phone" type="tel" inputMode="tel" pattern="[0-9+\-\s]{7,20}" autoComplete="tel" /></label>
        </div>
        <label>संदेश *<textarea name="message" rows={4} required minLength={5} maxLength={3000} placeholder="अपनी वेबसाइट / प्रोजेक्ट के बारे में बताएं…" /></label>
        {msg && <p className={'form-msg ' + (msg.err ? 'is-err' : 'is-ok')} role="status">{msg.text}</p>}
        <button className="btn btn-primary btn-block" type="submit" disabled={busy}>{busy ? 'भेजा जा रहा है…' : 'संदेश भेजें'}</button>
      </form>
    </Modal>
  );
}

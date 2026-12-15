import { useEffect, useRef, useState } from 'react';
import Icon from './Icon.jsx';
import { useSite } from '../SiteContext.jsx';

/** Floating contact: one number, two choices (WhatsApp chat or phone call) + message form. */
export default function Fab() {
  const { settings: s, openContact, waLink, telLink } = useSite();
  const [open, setOpen] = useState(false);
  const ref = useRef();
  useEffect(() => {
    const onDoc = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('click', onDoc);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('click', onDoc); document.removeEventListener('keydown', onKey); };
  }, []);
  return (
    <div className={'fab' + (open ? ' is-open' : '')} ref={ref}>
      <div className="fab-menu" id="fabMenu" role="menu">
        <a className="fab-opt fab-wa" role="menuitem" href={waLink(`नमस्ते ${s.siteNameHi || ''}, `)} target="_blank" rel="noopener"><Icon name="whatsapp" /><span>WhatsApp पर चैट</span></a>
        <a className="fab-opt fab-call" role="menuitem" href={telLink}><Icon name="phone" /><span>कॉल करें</span></a>
        <button className="fab-opt fab-mail" role="menuitem" type="button" onClick={() => { setOpen(false); openContact(); }}><Icon name="mail" /><span>संदेश भेजें</span></button>
      </div>
      <button className="fab-btn" type="button" aria-label="संपर्क करें" aria-expanded={open} aria-controls="fabMenu" onClick={() => setOpen(!open)}>
        <span className="fab-ic-open"><Icon name="phone" size={24} /></span><span className="fab-ic-close"><Icon name="close" size={24} /></span>
      </button>
    </div>
  );
}

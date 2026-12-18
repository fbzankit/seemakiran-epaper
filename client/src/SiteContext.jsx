import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { api } from './api.js';

const Ctx = createContext(null);
export const useSite = () => useContext(Ctx);

export function SiteProvider({ children }) {
  const [settings, setSettings] = useState(null);
  const [toastMsg, setToastMsg] = useState('');
  const [contactOpen, setContactOpen] = useState(false);
  const [designerContactOpen, setDesignerContactOpen] = useState(false);
  const t = useRef();

  useEffect(() => { api('/settings').then(setSettings).catch(() => setSettings({})); }, []);

  const toast = useCallback((msg, ms = 3200) => {
    setToastMsg(msg);
    clearTimeout(t.current);
    t.current = setTimeout(() => setToastMsg(''), ms);
  }, []);

  const s = settings || {};
  const waLink = (text = '') => `https://wa.me/${s.whatsappNumber || ''}${text ? '?text=' + encodeURIComponent(text) : ''}`;
  const telLink = `tel:${s.telNumber || ''}`;

  return (
    <Ctx.Provider value={{ settings: s, loaded: !!settings, toast, toastMsg, contactOpen, openContact: () => setContactOpen(true), closeContact: () => setContactOpen(false), designerContactOpen, openDesignerContact: () => setDesignerContactOpen(true), closeDesignerContact: () => setDesignerContactOpen(false), waLink, telLink }}>
      {children}
    </Ctx.Provider>
  );
}

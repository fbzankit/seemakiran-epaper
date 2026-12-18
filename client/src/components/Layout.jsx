import { useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Header from './Header.jsx';
import Footer from './Footer.jsx';
import Fab from './Fab.jsx';
import ContactModal from './ContactModal.jsx';
import DesignerContactModal from './DesignerContactModal.jsx';
import { useSite } from '../SiteContext.jsx';
import { api } from '../api.js';

export default function Layout() {
  const { toastMsg } = useSite();
  const loc = useLocation();
  const reader = loc.pathname.startsWith('/epaper');
  const [latestDate, setLatestDate] = useState(null);

  useEffect(() => { api('/editions/latest').then((e) => setLatestDate(e.date)).catch(() => {}); }, []);
  useEffect(() => { document.body.className = reader ? 'is-reader' : ''; }, [reader]);
  useEffect(() => {
    if (loc.hash && !reader) setTimeout(() => document.getElementById(loc.hash.slice(1))?.scrollIntoView({ behavior: 'smooth' }), 300);
    else if (!reader) window.scrollTo(0, 0);
  }, [loc.pathname, loc.hash, reader]);

  return (
    <>
      <a className="skip" href="#main">मुख्य सामग्री पर जाएँ</a>
      <Header latestDate={latestDate} />
      <div id="main" />
      <Outlet />
      {!reader && <Footer />}
      <Fab />
      <ContactModal />
      <DesignerContactModal />
      <div className={'toast' + (toastMsg ? ' show' : '')} role="status" aria-live="polite">{toastMsg}</div>
    </>
  );
}

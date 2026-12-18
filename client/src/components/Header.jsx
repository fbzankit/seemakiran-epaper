import { useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import Icon from './Icon.jsx';
import { useSite } from '../SiteContext.jsx';

export default function Header({ latestDate }) {
  const { settings: s, openContact, waLink, telLink } = useSite();
  const [open, setOpen] = useState(false);
  const loc = useLocation();
  const close = () => setOpen(false);
  const reading = loc.pathname.startsWith('/epaper');

  const links = (cls) => (<>
    <NavLink to="/" end onClick={close} className={({ isActive }) => (isActive && !loc.hash ? 'is-active' : '')}>होम</NavLink>
    {latestDate && <NavLink to={`/epaper/${latestDate}`} onClick={close} className={() => (reading ? 'is-active' : '')}>आज का अंक</NavLink>}
    <Link to="/#pages" onClick={close}>आज के पेज</Link>
    <Link to="/#archive" onClick={close} className={loc.hash === '#archive' ? 'is-active' : ''}>पुराने अंक</Link>
    <Link to="/#contact" onClick={close} className={cls}>संपर्क करें</Link>
  </>);

  const social = (<>
    {s.facebookUrl && <a className="icon-btn" href={s.facebookUrl} target="_blank" rel="noopener" aria-label="Facebook" style={{ color: '#1877f2' }}><Icon name="facebook" /></a>}
    {s.instagramUrl && <a className="icon-btn" href={s.instagramUrl} target="_blank" rel="noopener" aria-label="Instagram" style={{ color: '#e1306c' }}><Icon name="instagram" /></a>}
    {s.youtubeUrl && <a className="icon-btn" href={s.youtubeUrl} target="_blank" rel="noopener" aria-label="YouTube" style={{ color: '#f00' }}><Icon name="youtube" /></a>}
  </>);

  return (
    <header className="site-head">
      <div className="wrap" style={{ position: 'relative' }}>
        <div className="headbar">
          <Link className="brand" to="/" onClick={close}>
            <span className="brand-id">
              {!s.logoUrl && <span className="brand-mark has-img" aria-hidden="true"><img src="/brand/emblem.png" alt="" /></span>}
              <span className="brand-wordwrap">
                {s.logoUrl ? <img src={s.logoUrl} alt={s.siteNameHi} className="brand-logo" /> : <img className="brand-word" src="/brand/wordmark.png" alt={`${s.siteNameHi || 'सीमा किरण'} — ${s.tagline || ''}`} />}
                <span className="brand-est"><span className="brand-est-full">1981 से स्थापित</span><span className="brand-est-short">1981</span></span>
              </span>
            </span>
          </Link>
          <nav className="mainnav" aria-label="मुख्य">{links()}</nav>
          <div className="head-actions">
            <span className="head-social">{social}</span>
            <a className="btn btn-call head-call" href={telLink} aria-label="कॉल करें"><Icon name="phone" size={18} /><span>कॉल</span></a>
            <a className="btn btn-wa head-wa" href={waLink(`नमस्ते ${s.siteNameHi || ''}, `)} target="_blank" rel="noopener" aria-label="WhatsApp"><Icon name="whatsapp" size={20} /><span>WhatsApp</span></a>
            <button className="icon-btn nav-toggle" type="button" aria-label="मेन्यू" aria-expanded={open} onClick={() => setOpen(!open)}><Icon name={open ? 'close' : 'menu'} size={22} /></button>
          </div>
        </div>
        {open && (
          <nav className="mobnav" aria-label="मेन्यू">
            {links()}
            <a href="#contact-form" onClick={(e) => { e.preventDefault(); close(); openContact(); }}>संदेश भेजें ✉️</a>
            <div className="mobnav-social">{social}</div>
          </nav>
        )}
      </div>
    </header>
  );
}

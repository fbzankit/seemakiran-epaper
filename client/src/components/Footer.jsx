import { Link } from 'react-router-dom';
import Icon from './Icon.jsx';
import { useSite } from '../SiteContext.jsx';

const DESIGNER_EMAIL = 'ankit03992@gmail.com';

export default function Footer() {
  const { settings: s, openContact, waLink, telLink, toast } = useSite();
  const copyDesignerEmail = async (e) => {
    try { await navigator.clipboard.writeText(DESIGNER_EMAIL); toast('ईमेल कॉपी हो गया: ' + DESIGNER_EMAIL); }
    catch (_) { e.preventDefault(); prompt('ईमेल कॉपी करें', DESIGNER_EMAIL); }
  };
  return (
    <footer className="site-foot">
      <div className="wrap">
        <div className="foot-card">
          <div className="foot-in">
            <div className="foot-brand">
              <span className="foot-logo"><img src={s.logoUrl || '/brand/logo-full.png'} alt={s.siteNameHi} /></span>
              <span className="foot-since"><Icon name="book" size={14} /> 1981 से प्रकाशित</span>
              <p>{s.tagline} — हर सुबह आपके हाथ में, अब आपकी स्क्रीन पर भी।</p>
              <div className="foot-social">
                {s.facebookUrl && <a className="soc soc-fb" href={s.facebookUrl} target="_blank" rel="noopener" aria-label="Facebook"><Icon name="facebook" /></a>}
                {s.instagramUrl && <a className="soc soc-ig" href={s.instagramUrl} target="_blank" rel="noopener" aria-label="Instagram"><Icon name="instagram" /></a>}
                {s.youtubeUrl && <a className="soc soc-yt" href={s.youtubeUrl} target="_blank" rel="noopener" aria-label="YouTube"><Icon name="youtube" /></a>}
                <a className="soc soc-wa" href={waLink()} target="_blank" rel="noopener" aria-label="WhatsApp"><Icon name="whatsapp" /></a>
              </div>
            </div>
            <div className="foot-col">
              <h3>संपर्क</h3>
              {s.phone && <a href={telLink}><Icon name="phone" size={16} /> {s.phone}</a>}
              {s.contactEmail && <a href={`mailto:${s.contactEmail}`}><Icon name="mail" size={16} /> {s.contactEmail}</a>}
              {s.address && <span><Icon name="pin" size={16} /> <span style={{ whiteSpace: 'pre-line' }}>{s.address}</span></span>}
            </div>
            <div className="foot-col">
              <h3>लिंक</h3>
              <Link to="/">होम</Link>
              <Link to="/#archive">पुराने अंक</Link>
              <a href="#contact" onClick={(e) => { e.preventDefault(); openContact(); }}>संपर्क फ़ॉर्म</a>
            </div>
          </div>
          <div className="foot-copy">
            © {new Date().getFullYear()} {s.siteNameHi} ({s.siteNameEn})। सर्वाधिकार सुरक्षित।
            <span className="foot-credit">Designed By: <a href={`mailto:${DESIGNER_EMAIL}`} onClick={copyDesignerEmail}>Ankit Sukhija</a></span>
          </div>
        </div>
      </div>
    </footer>
  );
}

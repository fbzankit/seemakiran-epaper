import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import { ContactForm } from '../components/ContactModal.jsx';
import { useSite } from '../SiteContext.jsx';
import { api } from '../api.js';
import { addDays, dayOfWeek, hiDate, hiDay, hiDayMonth, hiMonth, humanSize, HI_DAYS_SHORT, HI_MONTHS } from '../lib/hindi.js';

/* ---------- last N days as clay chips */
function DateStrip({ home }) {
  const ref = useRef();
  const avail = new Set(home.available);
  const days = Array.from({ length: home.days }, (_, i) => addDays(home.today, -(home.days - 1 - i)));
  useEffect(() => {
    const el = ref.current;
    const cur = el?.querySelector('.is-current');
    if (el) el.scrollLeft = cur ? cur.offsetLeft - el.offsetLeft - el.clientWidth / 2 + cur.clientWidth / 2 : el.scrollWidth;
  }, []);
  return (
    <section className="datestrip" aria-label={`पिछले ${home.days} दिन`}>
      <div className="wrap">
        <div className="datestrip-scroll" ref={ref}>
          {days.map((d) => {
            const has = avail.has(d);
            const cls = 'dchip' + (has ? '' : ' is-off') + (home.latest?.date === d ? ' is-current' : '');
            const inner = (<>
              <span className="dchip-day">{HI_DAYS_SHORT[dayOfWeek(d)]}</span>
              <span className="dchip-num">{Number(d.slice(8))}</span>
              <span className="dchip-mon">{d === home.today ? 'आज' : HI_MONTHS[Number(d.slice(5, 7)) - 1].slice(0, 3)}</span>
            </>);
            return has
              ? <Link key={d} className={cls} to={`/epaper/${d}`} title={hiDate(d, true)}>{inner}</Link>
              : <span key={d} className={cls} title={`${hiDate(d)} — अंक उपलब्ध नहीं`}>{inner}</span>;
          })}
        </div>
      </div>
    </section>
  );
}

/* ---------- month calendar with available editions */
function Calendar({ dates, today, current }) {
  const set = useMemo(() => new Set(dates), [dates]);
  const [ym, setYm] = useState((current || today).slice(0, 7));
  const [y, m] = ym.split('-').map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  const len = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const shift = (n) => { const d = new Date(Date.UTC(y, m - 1 + n, 1)); setYm(d.toISOString().slice(0, 7)); };
  const oldest = dates[dates.length - 1]?.slice(0, 7) || ym;
  const cells = [];
  for (let i = 0; i < first; i++) cells.push(<span key={'e' + i} />);
  for (let d = 1; d <= len; d++) {
    const iso = `${ym}-${String(d).padStart(2, '0')}`;
    const cls = 'cal-day' + (set.has(iso) ? ' has' : '') + (iso === current ? ' cur' : '') + (iso === today ? ' today' : '');
    cells.push(set.has(iso) ? <Link key={iso} className={cls} to={`/epaper/${iso}`} title={hiDate(iso, true)}>{d}</Link> : <span key={iso} className={cls}>{d}</span>);
  }
  return (
    <div className="clay cal">
      <div className="cal-head">
        <b>📅 {hiMonth(ym)}</b>
        <div className="cal-nav">
          <button className="icon-btn" onClick={() => shift(-1)} disabled={ym <= oldest} aria-label="पिछला महीना"><Icon name="left" size={18} /></button>
          <button className="icon-btn" onClick={() => shift(1)} disabled={ym >= today.slice(0, 7)} aria-label="अगला महीना"><Icon name="right" size={18} /></button>
        </div>
      </div>
      <div className="cal-grid">
        {HI_DAYS_SHORT.map((d) => <span key={d} className="cal-dow">{d}</span>)}
        {cells}
      </div>
      <div className="cal-legend"><span><i />अंक उपलब्ध</span><span><i className="r" />नवीनतम</span></div>
    </div>
  );
}

function Hero({ home, dates }) {
  const { latest, prev } = home;
  const { settings: s, waLink, telLink } = useSite();
  if (!latest) return (
    <section className="hero"><div className="wrap"><div className="clay empty"><h1>जल्द आ रहा है</h1><p>ई-पेपर का पहला अंक जल्द ही यहाँ उपलब्ध होगा।</p></div></div></section>
  );
  const isToday = latest.date === home.today;
  return (
    <section className="hero">
      <div className="wrap hero-grid">
        <div className="clay hero-info">
          <span className="pill"><i className="dot" />{isToday ? 'आज की ताज़ा ख़बर' : 'नवीनतम अंक'}</span>
          <h1 className="hero-date">{hiDayMonth(latest.date)}<small>{latest.date.slice(0, 4)} · {hiDay(latest.date)}</small></h1>
          {latest.title && <p className="hero-title">✨ {latest.title}</p>}
          <div className="hero-facts">
            <div className="fact"><b>{latest.pages || '–'}</b><small>पेज</small></div>
            <div className="fact"><b>{home.total}</b><small>कुल अंक</small></div>
            <div className="fact"><b>{latest.fileSize ? humanSize(latest.fileSize).replace(' ', '') : '–'}</b><small>PDF</small></div>
          </div>
          <div className="hero-actions">
            <Link className="btn btn-primary" to={`/epaper/${latest.date}`}>
              <Icon name="book" size={24} /><span className="txt">आज का अख़बार पढ़ें<small>पन्ना पलटें, ज़ूम करें, ख़बर क्लिप करें</small></span><Icon name="arrow" />
            </Link>
            <a className="btn btn-light" href={latest.downloadUrl}>
              <Icon name="download" size={24} /><span className="txt">PDF डाउनलोड करें<small>पूरा अख़बार एक फ़ाइल में</small></span>
            </a>
          </div>
          {prev && <Link className="hero-prev" to={`/epaper/${prev.date}`}>← पिछला अंक · {hiDate(prev.date)}</Link>}
        </div>

        <div className="hero-cover-wrap">
          <Link className="hero-cover" to={`/epaper/${latest.date}`} aria-label="अख़बार खोलें">
            {prev?.coverUrl && <img className="cover-back" src={prev.coverUrl} alt="" loading="lazy" />}
            {latest.coverUrl
              ? <img className="cover-front" src={latest.coverUrl} alt={`${hiDate(latest.date)} का मुखपृष्ठ`} />
              : <div className="cover-front cover-placeholder"><img src="/brand/logo-full.png" alt={s.siteNameHi} /></div>}
            {isToday && <span className="badge-new">नया<small>आज</small></span>}
          </Link>
        </div>

        <div className="hero-side">
          {dates && <Calendar dates={dates} today={home.today} current={latest.date} />}
          <div className="quick">
            <a className="qcard q-wa" href={waLink(`नमस्ते ${s.siteNameHi}, `)} target="_blank" rel="noopener">
              <span className="qic"><Icon name="whatsapp" size={22} /></span><b>WhatsApp पर चैट</b><small>ख़बर या विज्ञापन भेजें</small>
            </a>
            <a className="qcard q-call" href={telLink}>
              <span className="qic"><Icon name="phone" size={22} /></span><b>कॉल करें</b><small>{s.phone}</small>
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ---------- every page of the latest edition as a thumbnail */
function TodayPages({ latest }) {
  if (!latest?.thumbs?.length) return null;
  return (
    <section className="sec" id="pages">
      <div className="wrap">
        <div className="sec-head">
          <div>
            <h2 className="sec-title"><span className="chip-ic"><Icon name="grid" /></span>आज के अंक के पेज</h2>
            <p className="sec-sub">{hiDate(latest.date, true)} · किसी भी पेज पर टैप करके सीधे वहीं से पढ़ें</p>
          </div>
          <Link className="btn btn-sm" to={`/epaper/${latest.date}`}>पूरा अख़बार <Icon name="arrow" size={18} /></Link>
        </div>
        <div className="pages-row">
          {latest.thumbs.map((src, i) => (
            <Link key={i} className="ptile" to={`/epaper/${latest.date}#page=${i + 1}`}>
              <span className="ptile-img">{src && <img src={src} alt={`पेज ${i + 1}`} loading="lazy" />}</span>
              <span className="ptile-n">पेज {i + 1}{i === 0 && <span>मुखपृष्ठ</span>}</span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}

function Archive({ home }) {
  const [month, setMonth] = useState('');
  const [items, setItems] = useState(null);
  const [next, setNext] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = async (reset) => {
    setBusy(true);
    try {
      const res = await api(`/editions?month=${month}&offset=${reset ? 0 : next}&limit=20`);
      setItems((old) => (reset ? res.items : [...(old || []), ...res.items]));
      setNext(res.next); setHasMore(res.hasMore);
    } catch { if (reset) setItems([]); } finally { setBusy(false); }
  };
  useEffect(() => { load(true); }, [month]); // eslint-disable-line react-hooks/exhaustive-deps

  const tag = (d) => (d === home.today ? 'आज' : d === addDays(home.today, -1) ? 'कल' : '');
  return (
    <section className="sec" id="archive">
      <div className="wrap">
        <div className="sec-head">
          <div>
            <h2 className="sec-title"><span className="chip-ic"><Icon name="calendar" /></span>पिछले अख़बार</h2>
            <p className="sec-sub">हर अंक का मुखपृष्ठ — क्लिक करें और पढ़ें</p>
          </div>
        </div>
        <div className="monthtabs" role="tablist">
          <button className={'mtab' + (month === '' ? ' active' : '')} onClick={() => setMonth('')}>सभी</button>
          {home.months.map((m) => <button key={m.month} className={'mtab' + (month === m.month ? ' active' : '')} onClick={() => setMonth(m.month)}>{hiMonth(m.month)} · {m.count}</button>)}
        </div>
        <div className="archive-list">
          {items === null ? [1, 2, 3, 4, 5].map((i) => <div key={i} className="skel" />)
            : items.length === 0 ? <p className="muted">इस महीने का कोई अंक नहीं।</p>
            : items.map((it) => (
              <Link key={it.date} className="ecard" to={`/epaper/${it.date}`}>
                <span className="ecard-img">
                  {it.coverUrl ? <img src={it.coverUrl} alt={`${hiDayMonth(it.date)} का मुखपृष्ठ`} loading="lazy" /> : <span className="cover-placeholder small" />}
                  {tag(it.date) && <span className="ecard-tag">{tag(it.date)}</span>}
                  <span className="ecard-read">पढ़ें →</span>
                </span>
                {it.thumbs?.length > 1 && (
                  <span className="ecard-strip">{it.thumbs.slice(1, 5).map((t, i) => t && <img key={i} src={t} alt="" loading="lazy" />)}</span>
                )}
                <span className="ecard-body">
                  <span><b>{hiDayMonth(it.date)}</b><small>{hiDay(it.date)} · {it.date.slice(0, 4)}</small></span>
                  {it.pages > 0 && <span className="ecard-pages">{it.pages} पेज</span>}
                </span>
              </Link>
            ))}
        </div>
        {hasMore && <div className="archive-more"><button className="btn" disabled={busy} onClick={() => load(false)}>और अंक देखें ↓</button></div>}
      </div>
    </section>
  );
}

function Contact() {
  const { settings: s, waLink, telLink } = useSite();
  return (
    <section className="sec" id="contact">
      <div className="wrap">
        <div className="sec-head">
          <div>
            <h2 className="sec-title"><span className="chip-ic"><Icon name="phone" /></span>हमसे जुड़ें</h2>
            <p className="sec-sub">ख़बर, विज्ञापन, सदस्यता या सुझाव — हम एक संदेश की दूरी पर हैं</p>
          </div>
        </div>
        <div className="contact-grid">
          <div className="contact-cards">
            <a className="ccard c-wa" href={waLink(`नमस्ते ${s.siteNameHi}, `)} target="_blank" rel="noopener"><span className="qic"><Icon name="whatsapp" size={26} /></span><span><b>WhatsApp पर चैट करें</b><small>{s.whatsapp || s.phone} · तुरंत जवाब</small></span></a>
            <a className="ccard c-call" href={telLink}><span className="qic"><Icon name="phone" size={26} /></span><span><b>कॉल करें</b><small>{s.phone}</small></span></a>
            {s.facebookUrl && <a className="ccard c-fb" href={s.facebookUrl} target="_blank" rel="noopener"><span className="qic"><Icon name="facebook" size={26} /></span><span><b>Facebook पर जुड़ें</b><small>ताज़ा ख़बरें और अपडेट</small></span></a>}
            {s.instagramUrl && <a className="ccard c-ig" href={s.instagramUrl} target="_blank" rel="noopener"><span className="qic"><Icon name="instagram" size={26} /></span><span><b>Instagram पर फ़ॉलो करें</b><small>फ़ोटो, रील्स और ख़बरें</small></span></a>}
            {s.contactEmail && <a className="ccard c-mail" href={`mailto:${s.contactEmail}`}><span className="qic"><Icon name="mail" size={26} /></span><span><b>ईमेल करें</b><small>{s.contactEmail}</small></span></a>}
          </div>
          <div className="clay contact-card"><ContactForm inline /></div>
        </div>
      </div>
    </section>
  );
}

export default function Home() {
  const { settings: s } = useSite();
  const [home, setHome] = useState(null);
  const [dates, setDates] = useState(null);
  useEffect(() => {
    api('/home').then(setHome).catch(() => setHome({ days: 15, available: [], months: [], total: 0, today: '' }));
    api('/editions/dates').then((r) => setDates(r.dates)).catch(() => setDates([]));
  }, []);
  useEffect(() => { if (s.siteNameHi) document.title = `${s.siteNameHi} ई-पेपर — ${home?.latest ? hiDate(home.latest.date) : 'आज का अख़बार'}`; }, [s.siteNameHi, home]);

  if (!home) return <main className="hero"><div className="wrap hero-grid"><div className="skel" /><div className="skel" /><div className="skel" /></div></main>;
  return (
    <main>
      {home.today && <DateStrip home={home} />}
      <Hero home={home} dates={dates} />
      <TodayPages latest={home.latest} />
      {home.total > 0 && <Archive home={home} />}
      <Contact />
    </main>
  );
}

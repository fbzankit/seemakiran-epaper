import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import Modal from '../components/Modal.jsx';
import { useSite } from '../SiteContext.jsx';
import { api } from '../api.js';
import { hiDate, hiDay, hiDayMonth } from '../lib/hindi.js';
import { createReader } from './reader/engine.js';

export function LatestRedirect() {
  const nav = useNavigate();
  const [none, setNone] = useState(false);
  useEffect(() => { api('/editions/latest').then((e) => nav(`/epaper/${e.date}`, { replace: true })).catch(() => setNone(true)); }, [nav]);
  return none ? <NotFoundBox /> : <main className="reader"><div className="stage-loading"><span className="spinner" /></div></main>;
}

function NotFoundBox({ date, nearest }) {
  return (
    <main className="wrap notfound" style={{ color: 'var(--ink)', background: 'var(--paper)', minHeight: '80vh' }}>
      <h1>इस तारीख़ का अंक उपलब्ध नहीं है</h1>
      <p>{date ? `${hiDate(date, true)} का ई-पेपर अभी अपलोड नहीं हुआ है।` : 'अभी कोई अंक उपलब्ध नहीं है।'}</p>
      {nearest && <Link className="btn btn-primary" to={`/epaper/${nearest.date}`}>{hiDate(nearest.date)} का अंक पढ़ें</Link>}
      <Link className="btn btn-ghost" to="/">होम पर जाएँ</Link>
    </main>
  );
}

export default function Reader() {
  const { date } = useParams();
  return <ReaderInner key={date} date={date} />;
}

function ReaderInner({ date }) {
  const { settings: s, toast } = useSite();
  const nav = useNavigate();
  const [ed, setEd] = useState(null);
  const [missing, setMissing] = useState(null);
  const [dates, setDates] = useState(null);
  const [clipOpen, setClipOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);

  useEffect(() => {
    const key = 'sk_seen_' + date;
    const seen = sessionStorage.getItem(key);
    api(`/editions/${date}${seen ? '?count=0' : ''}`).then((e) => { sessionStorage.setItem(key, '1'); setEd(e); }).catch((e) => setMissing(e.data || {}));
    api('/editions/dates').then((r) => setDates(r.dates)).catch(() => setDates([]));
  }, [date]);

  useEffect(() => {
    if (!ed) return;
    document.title = `${s.siteNameHi || ''} ई-पेपर — ${hiDate(ed.date, true)}`;
  }, [ed, s.siteNameHi]);

  useEffect(() => {
    if (!ed || !dates) return;
    const origin = window.location.origin;
    return createReader({
      pdf: ed.pdfUrl,
      pages: ed.pages,
      date: ed.date,
      dateLabel: hiDate(ed.date),
      site: s.siteNameHi || 'सीमा किरण',
      shareUrl: `${origin}/epaper/${ed.date}`,
      dates,
      thumbs: ed.thumbs,
      navigate: (d) => nav(`/epaper/${d}`),
      toast,
      openClip: () => setClipOpen(true),
      openShare: () => setShareOpen(true),
    });
  }, [ed, dates]); // eslint-disable-line react-hooks/exhaustive-deps

  if (missing) return <NotFoundBox date={date} nearest={missing.nearest} />;
  const minDate = dates?.[dates.length - 1], maxDate = dates?.[0];

  return (
    <>
      <main className="reader" id="reader">
        <div className="rbar">
          <div className="rbar-group rbar-date">
            {ed?.prevDate ? <Link className="rbtn" to={`/epaper/${ed.prevDate}`} title={`पिछला अंक: ${hiDate(ed.prevDate)}`} aria-label="पिछला अंक"><Icon name="left" /></Link> : <span className="rbtn is-disabled"><Icon name="left" /></span>}
            <label className="rdate" title="तारीख़ बदलें">
              <Icon name="calendar" size={18} />
              <span><b>{hiDayMonth(date)}</b> <small>{date.slice(0, 4)} · {hiDay(date)}</small></span>
              <input type="date" id="datePick" defaultValue={date} min={minDate} max={maxDate} aria-label="तारीख़ चुनें" />
            </label>
            {ed?.nextDate ? <Link className="rbtn" to={`/epaper/${ed.nextDate}`} title={`अगला अंक: ${hiDate(ed.nextDate)}`} aria-label="अगला अंक"><Icon name="right" /></Link> : <span className="rbtn is-disabled"><Icon name="right" /></span>}
          </div>
          <div className="rbar-group rbar-tools">
            <button className="rbtn rbtn-share" type="button" id="btnShare" title="शेयर करें" aria-label="शेयर करें"><Icon name="share" /><span className="rbtn-txt">शेयर करें</span></button>
            <button className={'rbtn' + (window.innerWidth >= 1200 ? ' is-on' : '')} type="button" id="btnThumbs" title="सभी पेज" aria-label="सभी पेज"><Icon name="grid" /></button>
            <button className="rbtn hide-sm" type="button" id="btnSpread" title="एक / दो पेज" aria-label="एक या दो पेज"><span className="when-single"><Icon name="spread" /></span><span className="when-spread"><Icon name="single" /></span></button>
            <button className="rbtn hide-sm" type="button" id="btnZoomOut" title="छोटा करें" aria-label="छोटा करें"><Icon name="zoomout" /></button>
            <span className="rzoom" id="zoomLabel">100%</span>
            <button className="rbtn hide-sm" type="button" id="btnZoomIn" title="बड़ा करें" aria-label="बड़ा करें"><Icon name="zoomin" /></button>
            <button className="rbtn rbtn-clip" type="button" id="btnClip" title="ख़बर क्लिप करें" aria-label="ख़बर क्लिप करें"><Icon name="scissors" /><span className="rbtn-txt">क्लिप</span></button>
            <a className="rbtn" href={`/api/editions/${date}/download`} title="PDF डाउनलोड" aria-label="PDF डाउनलोड"><Icon name="download" /></a>
            <button className="rbtn hide-sm" type="button" id="btnFull" title="फ़ुल स्क्रीन" aria-label="फ़ुल स्क्रीन"><Icon name="full" /></button>
          </div>
        </div>
        <div className="rbody">
          <aside className={'thumbs' + (window.innerWidth >= 1200 ? ' is-open' : '')} id="thumbs" aria-label="पेज सूची" />
          <div className="stage-wrap">
            <div className="stage" id="stage" tabIndex={0} aria-label="अख़बार">
              <div className="sheet" id="sheet" />
              <div className="stage-loading" id="stageLoading"><span className="spinner" /><span id="loadPct">अख़बार लोड हो रहा है…</span></div>
              <div className="clip-layer" id="clipLayer" hidden><div className="clip-hint">ख़बर के चारों ओर खींचकर चुनें <button type="button" id="clipCancel">रद्द करें</button></div><div className="clip-box" id="clipBox" /></div>
            </div>
            <button className="turn turn-prev" type="button" id="turnPrev" aria-label="पिछला पेज"><Icon name="left" size={28} /></button>
            <button className="turn turn-next" type="button" id="turnNext" aria-label="अगला पेज"><Icon name="right" size={28} /></button>
          </div>
        </div>
        <div className="pager">
          <button className="pbtn" type="button" id="pFirst" aria-label="पहला पेज">«</button>
          <button className="pbtn" type="button" id="pPrev" aria-label="पिछला पेज"><Icon name="left" size={18} /></button>
          <span className="pinfo">पेज <input id="pageInput" type="number" min="1" defaultValue="1" inputMode="numeric" aria-label="पेज नंबर" /> / <b id="pageTotal">{ed?.pages || '–'}</b></span>
          <button className="pbtn" type="button" id="pNext" aria-label="अगला पेज"><Icon name="right" size={18} /></button>
          <button className="pbtn" type="button" id="pLast" aria-label="आख़िरी पेज">»</button>
        </div>
      </main>

      <Modal open={clipOpen} onClose={() => setClipOpen(false)} wide labelledBy="clipTitle">
        <div className="clip-result">
          <h2 id="clipTitle">आपकी क्लिप</h2>
          <div className="clip-preview"><img id="clipImg" alt="क्लिप की गई ख़बर" /></div>
          <div className="clip-actions">
            <button className="btn btn-wa" type="button" id="clipShare"><Icon name="share" size={18} /> शेयर करें</button>
            <a className="btn btn-primary" id="clipDownload" download><Icon name="download" size={18} /> डाउनलोड</a>
          </div>
        </div>
      </Modal>

      <Modal open={shareOpen} onClose={() => setShareOpen(false)} labelledBy="shareTitle">
        <h2 id="shareTitle">शेयर करें</h2>
        <div className="share-grid">
          <a className="share-opt s-wa" id="shWa" target="_blank" rel="noopener"><Icon name="whatsapp" size={26} />WhatsApp</a>
          <a className="share-opt s-fb" id="shFb" target="_blank" rel="noopener"><Icon name="facebook" size={26} />Facebook</a>
          <button className="share-opt s-copy" type="button" id="shCopy"><Icon name="share" size={26} />लिंक कॉपी</button>
        </div>
      </Modal>
    </>
  );
}

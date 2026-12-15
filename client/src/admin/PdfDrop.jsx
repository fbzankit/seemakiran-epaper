import { useRef, useState } from 'react';
import { readPdfCover } from '../lib/pdf.js';

const mb = (b) => (b / 1048576).toFixed(1) + ' MB';

/** PDF picker with drag & drop. Reads the PDF in the browser to get page count + cover image. */
export default function PdfDrop({ onChange, maxMb, idle, required }) {
  const [info, setInfo] = useState(null);
  const [over, setOver] = useState(false);
  const input = useRef();
  const preview = useRef();

  async function pick(file) {
    if (!file) { setInfo(null); onChange(null); return; }
    const isPdf = /\.pdf$/i.test(file.name) || file.type === 'application/pdf';
    const tooBig = maxMb && file.size > maxMb * 1048576;
    setInfo({ name: file.name, meta: mb(file.size) + ' · reading pages…', error: !isPdf ? 'Please choose a PDF file.' : tooBig ? `This file is ${mb(file.size)}; the limit is ${maxMb} MB.` : '' });
    const job = (async () => {
      if (!isPdf) return { file, pages: 0, cover: '' };
      try {
        const r = await readPdfCover(file, (i, n) => setInfo((x) => ({ ...x, meta: `${mb(file.size)} · making page thumbnails ${i}/${n}…` })));
        const img = new Image();
        img.onload = () => { const c = preview.current; if (!c) return; c.width = 120; c.height = Math.round(120 * img.height / img.width); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); };
        img.src = r.cover;
        setInfo((i) => ({ ...i, meta: `${mb(file.size)} · ${r.pages} pages ✓` }));
        return { file, ...r };
      } catch (e) {
        console.warn(e);
        setInfo((i) => ({ ...i, meta: mb(file.size) + ' · preview not available (the server will count pages)' }));
        return { file, pages: 0, cover: '', thumbs: [] };
      }
    })();
    onChange({ file, ready: job, invalid: !isPdf || tooBig });
  }

  return (
    <>
      <label className={'drop' + (over ? ' is-over' : '')}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragEnter={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); const f = e.dataTransfer.files[0]; if (f) { input.current.files = e.dataTransfer.files; pick(f); } }}>
        <input ref={input} type="file" name="pdf" accept="application/pdf,.pdf" required={required} onChange={(e) => pick(e.target.files[0])} />
        <span className="drop-idle" hidden={!!info}>{idle}</span>
        <span className="drop-file" hidden={!info}><canvas ref={preview} /><span><b>{info?.name}</b><small>{info?.meta}</small></span></span>
      </label>
      {info?.error && <p className="form-msg is-err" style={{ gridColumn: '1 / -1' }}>{info.error}</p>}
    </>
  );
}

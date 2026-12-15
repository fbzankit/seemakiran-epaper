import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, uploadWithProgress } from '../api.js';
import { hiDate, humanSize } from '../lib/hindi.js';
import { readPdfCover } from '../lib/pdf.js';
import PdfDrop from './PdfDrop.jsx';
import { useAdmin } from './AdminApp.jsx';

export default function EditEdition() {
  const { id } = useParams();
  const nav = useNavigate();
  const { setFlash } = useAdmin();
  const [ed, setEd] = useState(null);
  const [pdf, setPdf] = useState(null);
  const [prog, setProg] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => { api(`/admin/editions/${id}`, { auth: true }).then(setEd).catch((e) => { setFlash(e.message, 'err'); nav('/admin'); }); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  async function submit(e) {
    e.preventDefault();
    setBusy(true); setErr('');
    const fd = new FormData(e.currentTarget);
    if (pdf && !pdf.invalid) { const r = await pdf.ready; fd.set('pages', r.pages || ''); fd.set('cover', r.cover || ''); fd.set('thumbs', JSON.stringify(r.thumbs || [])); } else fd.delete('pdf');
    try {
      const res = await uploadWithProgress(`/admin/editions/${id}`, fd, { method: 'PATCH', onProgress: pdf ? (l, t) => setProg(Math.round(l / t * 100)) : undefined });
      setFlash(res.message); nav('/admin');
    } catch (e2) { setErr(e2.message); setProg(null); } finally { setBusy(false); }
  }

  async function regenCover() {
    setBusy(true);
    try {
      const r = await readPdfCover(ed.pdfUrl);
      const fd = new FormData(); fd.set('cover', r.cover); fd.set('pages', r.pages); fd.set('thumbs', JSON.stringify(r.thumbs));
      const res = await uploadWithProgress(`/admin/editions/${id}`, fd, { method: 'PATCH' });
      setEd(res.edition); setFlash('Cover and page thumbnails generated.');
    } catch (e2) { setErr('Could not read the PDF to make a cover: ' + e2.message); } finally { setBusy(false); }
  }

  if (!ed) return null;
  return (
    <>
      <p><Link to="/admin">← All e-papers</Link></p>
      <section className="card">
        <div className="card-head"><h2>Edit: {hiDate(ed.date, true)}</h2><a className="abtn abtn-sm" target="_blank" rel="noopener" href={`/epaper/${ed.date}`}>Open in reader ↗</a></div>
        {err && <div className="flash flash-err">{err}</div>}
        <form className="upload" onSubmit={submit}>
          <PdfDrop onChange={setPdf} idle={<>{ed.coverUrl && <img className="drop-thumb" src={ed.coverUrl} alt="" />}<b>Replace PDF (optional)</b><small>Current: {ed.pages} pages · {humanSize(ed.fileSize)}</small></>} />
          <div className="upload-fields">
            <label>Edition date<input type="date" name="date" defaultValue={ed.date} required /></label>
            <label>Headline / note<input name="title" maxLength={255} defaultValue={ed.title} /></label>
            <label>Status<select name="status" defaultValue={ed.status}><option value="published">Published</option><option value="draft">Draft (hidden)</option></select></label>
            {(!ed.coverUrl || !ed.thumbs?.length) && <button className="abtn" type="button" onClick={regenCover} disabled={busy}>Generate cover &amp; page thumbnails</button>}
            <button className="abtn abtn-primary" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button>
          </div>
          {prog !== null && <div className="progress"><div className="progress-bar" style={{ width: prog + '%' }} /><span>{prog}%</span></div>}
        </form>
      </section>
    </>
  );
}

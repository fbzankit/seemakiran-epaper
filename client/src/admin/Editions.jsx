import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, uploadWithProgress } from '../api.js';
import { hiDate, humanSize } from '../lib/hindi.js';
import PdfDrop from './PdfDrop.jsx';
import { useAdmin } from './AdminApp.jsx';

function Upload({ stats, onDone }) {
  const [pdf, setPdf] = useState(null);
  const [prog, setProg] = useState(null);
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const [key, setKey] = useState(0);

  async function submit(e) {
    e.preventDefault();
    const form = e.currentTarget;
    if (!pdf) { setMsg({ err: true, text: 'Please choose a PDF file.' }); return; }
    if (pdf.invalid) return;
    setBusy(true); setMsg(null);
    const { pages, cover, thumbs } = await pdf.ready;
    const fd = new FormData(form);
    fd.set('pages', pages || ''); fd.set('cover', cover || ''); fd.set('thumbs', JSON.stringify(thumbs || []));
    fd.set('replace', form.replace.checked ? 'true' : 'false');
    setProg({ pct: 0, text: '' });
    try {
      const res = await uploadWithProgress('/admin/editions', fd, {
        onProgress: (l, t) => { const p = Math.round(l / t * 100); setProg({ pct: p, text: p < 100 ? `${p}% · ${humanSize(l)} / ${humanSize(t)}` : 'Processing on server…' }); },
      });
      setProg({ pct: 100, text: 'Done ✓' });
      setMsg({ text: res.message, url: `/epaper/${res.edition.date}` });
      form.reset(); setPdf(null); setKey((k) => k + 1);
      onDone();
      setTimeout(() => setProg(null), 1500);
    } catch (err) { setProg(null); setMsg({ err: true, text: err.message }); } finally { setBusy(false); }
  }

  return (
    <section className="card" id="upload">
      <div className="card-head">
        <h2>Upload e-paper</h2>
        {stats && (stats.todayLive ? <span className="tag tag-ok">Today's paper is live ✓</span> : <span className="tag tag-warn">Today's paper not uploaded yet</span>)}
      </div>
      <form className="upload" onSubmit={submit}>
        <PdfDrop key={key} required onChange={setPdf} maxMb={stats?.maxPdfMb}
          idle={<><b>📄 Choose the newspaper PDF</b><small>or drag &amp; drop it here · max {stats?.maxPdfMb || 100} MB</small></>} />
        <div className="upload-fields">
          <label>Edition date<input type="date" name="date" defaultValue={stats?.today} key={stats?.today} required /></label>
          <label>Headline / note <small>(optional)</small><input name="title" maxLength={255} placeholder="e.g. विशेष अंक: दीपावली" /></label>
          <label>Status<select name="status"><option value="published">Publish now</option><option value="draft">Save as draft</option></select></label>
          <label className="check"><input type="checkbox" name="replace" /> Replace if this date already has a paper</label>
          <button className="abtn abtn-primary" type="submit" disabled={busy}>{busy ? 'Uploading…' : 'Upload'}</button>
        </div>
        {prog && <div className="progress"><div className="progress-bar" style={{ width: prog.pct + '%' }} /><span>{prog.text}</span></div>}
        {msg && <p className={'form-msg ' + (msg.err ? 'is-err' : 'is-ok')}>{msg.text} {msg.url && <a href={msg.url} target="_blank" rel="noopener">Open it ↗</a>}</p>}
      </form>
    </section>
  );
}

export default function Editions() {
  const { setFlash } = useAdmin();
  const [stats, setStats] = useState(null);
  const [list, setList] = useState(null);
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);

  const load = useCallback(() => {
    api('/admin/stats', { auth: true }).then(setStats).catch(() => {});
    api(`/admin/editions?page=${page}&q=${encodeURIComponent(q)}`, { auth: true }).then(setList).catch((e) => setFlash(e.message, 'err'));
  }, [page, q, setFlash]);
  useEffect(() => { load(); }, [page]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggle = async (e) => {
    const res = await api(`/admin/editions/${e.id}`, { method: 'PATCH', auth: true, body: { status: e.status === 'published' ? 'draft' : 'published' } });
    setFlash(`${e.date} is now ${res.edition.status === 'published' ? 'live.' : 'hidden (draft).'}`); load();
  };
  const del = async (e) => {
    if (!window.confirm(`Delete the e-paper of ${e.date}? This cannot be undone.`)) return;
    const res = await api(`/admin/editions/${e.id}`, { method: 'DELETE', auth: true });
    setFlash(res.message); load();
  };

  return (
    <>
      <section className="stats">
        <div className="stat"><b>{stats?.editions ?? '–'}</b><span>E-papers</span></div>
        <div className="stat"><b>{stats ? stats.views.toLocaleString('en-IN') : '–'}</b><span>Views</span></div>
        <div className="stat"><b>{stats ? stats.downloads.toLocaleString('en-IN') : '–'}</b><span>Downloads</span></div>
        <Link className={'stat' + (stats?.unread ? ' stat-hot' : '')} to="/admin/messages"><b>{stats?.unread ?? '–'}</b><span>New messages</span></Link>
      </section>
      <Upload stats={stats} onDone={load} />
      <section className="card">
        <div className="card-head">
          <h2>All e-papers <small className="muted">({list?.total ?? 0})</small></h2>
          <form className="search" onSubmit={(e) => { e.preventDefault(); setPage(1); load(); }}>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search date (2026-12) or headline" />
            <button className="abtn">Search</button>
          </form>
        </div>
        {list && list.items.length === 0 && <p className="muted">No e-papers yet. Upload your first one above.</p>}
        <div className="elist">
          {list?.items.map((e) => (
            <div className="erow" key={e.id}>
              <a className="erow-cover" href={`/epaper/${e.date}`} target="_blank" rel="noopener">{e.coverUrl && <img src={e.coverUrl} alt="" loading="lazy" />}</a>
              <div className="erow-main">
                <b>{hiDate(e.date, true)}</b>
                <small>{e.date} · {e.pages} pages · {humanSize(e.fileSize)}</small>
                {e.title && <span className="erow-title">{e.title}</span>}
                <small className="muted">👁 {e.views} views · ⬇ {e.downloads} downloads</small>
              </div>
              <div className="erow-actions">
                <button className={'tag ' + (e.status === 'published' ? 'tag-ok' : 'tag-mute')} onClick={() => toggle(e)} title={e.status === 'published' ? 'Click to hide' : 'Click to publish'}>{e.status === 'published' ? '● Live' : '○ Draft'}</button>
                <Link className="abtn abtn-sm" to={`/admin/editions/${e.id}`}>Edit</Link>
                <button className="abtn abtn-sm abtn-danger" onClick={() => del(e)}>Delete</button>
              </div>
            </div>
          ))}
        </div>
        {list?.pages > 1 && (
          <div className="pagination">
            {Array.from({ length: list.pages }, (_, i) => i + 1).map((p) => <a key={p} href="#p" className={p === page ? 'on' : ''} onClick={(ev) => { ev.preventDefault(); setPage(p); }}>{p}</a>)}
          </div>
        )}
        {stats && <p className="muted small">Storage used: {humanSize(stats.storage)}</p>}
      </section>
    </>
  );
}

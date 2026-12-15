/* E-paper reading engine (PDF.js): page turn, spread view, zoom/pinch, thumbnails,
   news clipping, sharing and deep links (#page=N). Mounted by Reader.jsx. */
import { pdfjsLib, PDF_OPTS } from '../../lib/pdf.js';

export function createReader(C) {
  let destroyed = false;
  const listeners = [];
  const on = (target, ev, fn, opts) => { target.addEventListener(ev, fn, opts); listeners.push([target, ev, fn, opts]); };

  const $ = (id) => document.getElementById(id);
  const stage = $('stage'), sheet = $('sheet'), thumbs = $('thumbs');
  const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  const MAX_PIXELS = 14e6;          // stay well under mobile canvas limits
  const ZOOMS = [1, 1.25, 1.5, 2, 2.5, 3, 4];

  let pdf = null, total = C.pages || 0;
  let current = 1;                  // first page of the current view
  let zoom = 1;
  let spread = window.matchMedia('(min-width: 1000px)').matches && !sessionStorage.getItem('ep-single');
  let pageSize = { w: 1, h: 1.6 };  // PDF units of page 1 (used for layout)
  const sizes = {};                 // per-page viewport size at scale 1
  let renderTok = 0;

  const head = document.querySelector('.site-head');
  const setTop = () => document.documentElement.style.setProperty('--rtop', Math.round(head.getBoundingClientRect().bottom) + 'px');
  setTop();

  const toast = (m) => C.toast(m);
  const isNarrow = () => window.innerWidth < 1000;

  /* ------------------------------------------------------------------ load */
  const task = pdfjsLib.getDocument({
    ...PDF_OPTS, url: C.pdf,
    disableAutoFetch: true, rangeChunkSize: 262144,
  });
  task.onProgress = ({ loaded, total: t }) => {
    if (t) $('loadPct').textContent = `अख़बार लोड हो रहा है… ${Math.min(99, Math.round(loaded / t * 100))}%`;
  };

  task.promise.then(async (doc) => {
    if (destroyed) return;
    pdf = doc; total = doc.numPages;
    $('pageTotal').textContent = total;
    $('pageInput').max = total;
    const p1 = await doc.getPage(1);
    const vp = p1.getViewport({ scale: 1 });
    pageSize = sizes[1] = { w: vp.width, h: vp.height };
    const fromHash = parseInt((location.hash.match(/page=(\d+)/) || [])[1], 10);
    current = normalise(fromHash || 1);
    buildThumbs();
    show(current, false);
    $('stageLoading').hidden = true;
  }).catch((err) => {
    if (destroyed) return;
    console.error(err);
    $('loadPct').innerHTML = 'अख़बार लोड नहीं हो सका। <a href="' + C.pdf + '">PDF सीधे खोलें</a>';
  });

  /* ------------------------------------------------------------------ layout */
  function pagesInView(n) {
    if (!spread || n === 1) return [n];
    const left = n % 2 === 0 ? n : n - 1;
    return left + 1 <= total ? [left, left + 1] : [left];
  }
  function normalise(n) {
    n = Math.max(1, Math.min(total || 1, n | 0));
    return pagesInView(n)[0];
  }
  function fitScale(list) {
    const pad = isNarrow() ? 8 : 32;
    const sw = stage.clientWidth - pad, sh = stage.clientHeight - pad;
    const w = list.reduce((a, p) => a + (sizes[p] || pageSize).w, 0);
    const h = Math.max(...list.map((p) => (sizes[p] || pageSize).h));
    // Phones/tablets in portrait: fit width (newspapers are read by scrolling). Desktop: fit whole page(s).
    if (isNarrow() && list.length === 1) return sw / w;
    return Math.min(sw / w, sh / h);
  }

  async function show(n, keepScroll) {
    if (!pdf) return;
    current = normalise(n);
    const list = pagesInView(current);
    await Promise.all(list.map(async (p) => {
      if (!sizes[p]) { const vp = (await pdf.getPage(p)).getViewport({ scale: 1 }); sizes[p] = { w: vp.width, h: vp.height }; }
    }));
    const tok = ++renderTok;
    const scale = fitScale(list) * zoom;

    const frag = document.createDocumentFragment();
    const slots = list.map((p) => {
      const sz = sizes[p];
      const div = document.createElement('div');
      div.className = 'pg';
      div.dataset.page = p;
      div.style.width = Math.floor(sz.w * scale) + 'px';
      div.style.height = Math.floor(sz.h * scale) + 'px';
      const old = sheet.querySelector(`.pg[data-page="${p}"] canvas`);
      if (old) div.appendChild(old);          // keep the low-res image while re-rendering
      else div.innerHTML = '<span class="pg-num">' + p + '</span>';
      frag.appendChild(div);
      return div;
    });
    sheet.replaceChildren(frag);
    sheet.classList.toggle('is-spread', list.length === 2);
    sheet.classList.toggle('is-zoomed', zoom > 1);
    if (!keepScroll) { stage.scrollTop = 0; stage.scrollLeft = 0; centerSheet(); }

    updateUi(list);
    await Promise.all(slots.map((div, i) => renderInto(div, list[i], scale, tok)));
    if (tok === renderTok) prefetch(list);
  }

  async function renderInto(div, p, scale, tok) {
    const page = await pdf.getPage(p);
    if (tok !== renderTok) return;
    let ratio = dpr;
    const vp0 = page.getViewport({ scale });
    if (vp0.width * vp0.height * ratio * ratio > MAX_PIXELS) ratio = Math.sqrt(MAX_PIXELS / (vp0.width * vp0.height));
    const vp = page.getViewport({ scale: scale * ratio });
    const canvas = document.createElement('canvas');
    canvas.width = Math.floor(vp.width); canvas.height = Math.floor(vp.height);
    canvas.setAttribute('aria-label', `पेज ${p}`);
    try {
      await page.render({ canvasContext: canvas.getContext('2d', { alpha: false }), viewport: vp }).promise;
    } catch (e) { if (e?.name !== 'RenderingCancelledException') console.error(e); return; }
    if (tok !== renderTok || !div.isConnected) return;
    div.replaceChildren(canvas);
  }

  function prefetch(list) {
    // Warm the next pages' data so turning feels instant.
    const last = list[list.length - 1];
    [last + 1, last + 2].filter((p) => p <= total).forEach((p) => pdf.getPage(p).catch(() => {}));
  }

  function centerSheet() {
    requestAnimationFrame(() => {
      stage.scrollLeft = Math.max(0, (stage.scrollWidth - stage.clientWidth) / 2);
    });
  }

  function updateUi(list) {
    $('pageInput').value = list[0];
    $('pageTotal').textContent = total;
    const atStart = list[0] <= 1, atEnd = list[list.length - 1] >= total;
    ['pPrev', 'pFirst', 'turnPrev'].forEach((id) => ($(id).disabled = atStart));
    ['pNext', 'pLast', 'turnNext'].forEach((id) => ($(id).disabled = atEnd));
    $('zoomLabel').textContent = Math.round(zoom * 100) + '%';
    document.body.classList.toggle('spread-on', spread);
    thumbs.querySelectorAll('.th').forEach((t) => t.classList.toggle('is-current', list.includes(+t.dataset.page)));
    const cur = thumbs.querySelector('.th.is-current');
    if (cur && !thumbs.classList.contains('is-open')) cur.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    history.replaceState(history.state, '', list[0] > 1 ? '#page=' + list[0] : location.pathname + location.search);
  }

  const go = (n) => { if (pdf) { zoom = 1; show(n); } };
  const nextPage = () => { const l = pagesInView(current); if (l[l.length - 1] < total) turnTo(l[l.length - 1] + 1, 1); };
  const prevPage = () => { if (current > 1) turnTo(current - (spread ? 2 : 1), -1); };

  /* Flips the outgoing edge page over like a real newspaper page, revealing the new
     content underneath. Falls back to a plain swap when nothing is on screen yet,
     while zoomed in, or when the visitor prefers reduced motion. */
  const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  function turnTo(targetN, direction) {
    if (!pdf) return;
    zoom = 1;
    if (reduceMotion()) { show(targetN); return; }
    const pgs = [...sheet.querySelectorAll('.pg')];
    const leaf = direction > 0 ? pgs[pgs.length - 1] : pgs[0];
    const canvas = leaf && leaf.querySelector('canvas');
    if (!leaf || !canvas) { show(targetN); return; }

    const wrap = stage.parentElement;
    const wrapRect = wrap.getBoundingClientRect();
    const leafRect = leaf.getBoundingClientRect();
    const overlay = document.createElement('div');
    overlay.className = 'flip-pg ' + (direction > 0 ? 'flip-next' : 'flip-prev');
    overlay.style.left = (leafRect.left - wrapRect.left) + 'px';
    overlay.style.top = (leafRect.top - wrapRect.top) + 'px';
    overlay.style.width = leafRect.width + 'px';
    overlay.style.height = leafRect.height + 'px';
    overlay.appendChild(canvas); // move the live canvas, no re-render needed
    wrap.appendChild(overlay);

    show(targetN); // new content renders into `sheet`, underneath the overlay

    requestAnimationFrame(() => requestAnimationFrame(() => overlay.classList.add('is-animating')));
    const cleanup = () => overlay.remove();
    overlay.addEventListener('transitionend', cleanup, { once: true });
    setTimeout(cleanup, 650);
  }

  /* ------------------------------------------------------------------ zoom */
  function setZoom(z, cx, cy) {
    z = Math.max(1, Math.min(4, z));
    if (Math.abs(z - zoom) < 0.01) return;
    // Keep the point under the finger/cursor fixed.
    const r = stage.getBoundingClientRect();
    const px = (cx ?? r.left + r.width / 2) - r.left, py = (cy ?? r.top + r.height / 2) - r.top;
    const fx = (stage.scrollLeft + px) / Math.max(1, stage.scrollWidth);
    const fy = (stage.scrollTop + py) / Math.max(1, stage.scrollHeight);
    const k = z / zoom;
    zoom = z;
    // Instant CSS resize, crisp re-render shortly after.
    sheet.querySelectorAll('.pg').forEach((d) => {
      d.style.width = parseFloat(d.style.width) * k + 'px';
      d.style.height = parseFloat(d.style.height) * k + 'px';
    });
    sheet.classList.toggle('is-zoomed', zoom > 1);
    stage.scrollLeft = fx * stage.scrollWidth - px;
    stage.scrollTop = fy * stage.scrollHeight - py;
    $('zoomLabel').textContent = Math.round(zoom * 100) + '%';
    clearTimeout(setZoom.t);
    setZoom.t = setTimeout(() => show(current, true), 220);
  }
  const zoomStep = (dir) => {
    const i = ZOOMS.findIndex((z) => z >= zoom - 0.01);
    setZoom(dir > 0 ? ZOOMS[Math.min(ZOOMS.length - 1, (ZOOMS[i] > zoom + 0.01 ? i : i + 1))] : ZOOMS[Math.max(0, (i <= 0 ? 0 : i - 1))]);
  };

  /* ------------------------------------------------------------------ gestures */
  const pts = new Map();
  let pinch = null, swipe = null, lastTap = 0, drag = null;

  stage.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.turn, .clip-layer')) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 2) {
      const [a, b] = [...pts.values()];
      pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), z: zoom };
      swipe = null;
    } else if (pts.size === 1) {
      swipe = { x: e.clientX, y: e.clientY, t: Date.now(), sl: stage.scrollLeft, st: stage.scrollTop };
      if (e.pointerType === 'mouse' && zoom > 1) { drag = swipe; stage.classList.add('is-dragging'); }
      const now = Date.now();
      if (now - lastTap < 300 && e.pointerType !== 'mouse') { setZoom(zoom > 1 ? 1 : 2.5, e.clientX, e.clientY); lastTap = 0; }
      else lastTap = now;
    }
  });
  stage.addEventListener('pointermove', (e) => {
    if (!pts.has(e.pointerId)) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch && pts.size === 2) {
      const [a, b] = [...pts.values()];
      setZoom(pinch.z * Math.hypot(a.x - b.x, a.y - b.y) / pinch.d, (a.x + b.x) / 2, (a.y + b.y) / 2);
    } else if (drag) {
      stage.scrollLeft = drag.sl - (e.clientX - drag.x);
      stage.scrollTop = drag.st - (e.clientY - drag.y);
    }
  });
  const endPointer = (e) => {
    if (swipe && pts.size === 1 && !pinch) {
      const dx = e.clientX - swipe.x, dy = e.clientY - swipe.y;
      const noHScroll = stage.scrollWidth <= stage.clientWidth + 2;
      if (noHScroll && Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5 && Date.now() - swipe.t < 700) dx < 0 ? nextPage() : prevPage();
    }
    pts.delete(e.pointerId);
    if (pts.size < 2) pinch = null;
    if (!pts.size) { swipe = null; drag = null; stage.classList.remove('is-dragging'); }
  };
  ['pointerup', 'pointercancel', 'pointerleave'].forEach((ev) => stage.addEventListener(ev, endPointer));
  stage.addEventListener('dblclick', (e) => setZoom(zoom > 1 ? 1 : 2, e.clientX, e.clientY));
  stage.addEventListener('wheel', (e) => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    setZoom(zoom * (e.deltaY < 0 ? 1.12 : 1 / 1.12), e.clientX, e.clientY);
  }, { passive: false });
  // Stop iOS Safari's page-level pinch so our own pinch can work inside the stage.
  ['gesturestart', 'gesturechange'].forEach((ev) => stage.addEventListener(ev, (e) => e.preventDefault()));

  on(document, 'keydown', (e) => {
    if (e.target.matches('input, textarea, select') || document.querySelector('dialog[open]')) return;
    if (e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); nextPage(); }
    else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); prevPage(); }
    else if (e.key === '+' || e.key === '=') zoomStep(1);
    else if (e.key === '-') zoomStep(-1);
    else if (e.key === 'Home') go(1);
    else if (e.key === 'End') go(total);
    else if (e.key === 'Escape' && !$('clipLayer').hidden) endClip();
  });

  let rT;
  on(window, 'resize', () => { setTop(); clearTimeout(rT); rT = setTimeout(() => show(current, true), 200); });

  /* ------------------------------------------------------------------ toolbar */
  $('turnNext').onclick = $('pNext').onclick = nextPage;
  $('turnPrev').onclick = $('pPrev').onclick = prevPage;
  $('pFirst').onclick = () => go(1);
  $('pLast').onclick = () => go(total);
  $('pageInput').addEventListener('change', (e) => go(parseInt(e.target.value, 10) || 1));
  $('btnZoomIn').onclick = () => zoomStep(1);
  $('btnZoomOut').onclick = () => zoomStep(-1);
  $('btnSpread').onclick = () => {
    spread = !spread;
    spread ? sessionStorage.removeItem('ep-single') : sessionStorage.setItem('ep-single', '1');
    zoom = 1; show(current);
  };
  $('btnFull').onclick = () => {
    const el = document.getElementById('reader');
    if (document.fullscreenElement) document.exitFullscreen();
    else (el.requestFullscreen || el.webkitRequestFullscreen)?.call(el);
  };
  on(document, 'fullscreenchange', () => setTimeout(() => show(current, true), 100));
  $('btnThumbs').onclick = () => {
    const open = thumbs.classList.toggle('is-open');
    document.body.classList.toggle('thumbs-open', open);
    $('btnThumbs').classList.toggle('is-on', open);
    if (window.innerWidth >= 1200) setTimeout(() => show(current, true), 60);
  };
  thumbs.addEventListener('click', (e) => {
    const t = e.target.closest('.th');
    if (!t) return;
    if (window.innerWidth < 1200) { thumbs.classList.remove('is-open'); document.body.classList.remove('thumbs-open'); }
    go(+t.dataset.page);
  });
  $('datePick').addEventListener('change', (e) => {
    const d = e.target.value;
    if (!d) return;
    if (C.dates.includes(d)) C.navigate(d);
    else { toast('उस तारीख़ का अंक उपलब्ध नहीं है।'); e.target.value = C.date; }
  });

  /* ------------------------------------------------------------------ thumbnails */
  function buildThumbs() {
    const frag = document.createDocumentFragment();
    const head = document.createElement('div');
    head.className = 'thumbs-head';
    head.innerHTML = `<b>सभी पेज</b><span>${total}</span>`;
    frag.appendChild(head);
    for (let p = 1; p <= total; p++) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'th'; b.dataset.page = p;
      b.style.aspectRatio = `${pageSize.w} / ${pageSize.h}`;
      b.innerHTML = `<span class="th-n">${p}</span>`;
      if (C.thumbs?.[p - 1]) { const im = new Image(); im.loading = 'lazy'; im.alt = ''; im.src = C.thumbs[p - 1]; b.prepend(im); b.dataset.done = '1'; }
      frag.appendChild(b);
    }
    thumbs.appendChild(frag);
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (!en.isIntersecting) return;
        io.unobserve(en.target);
        renderThumb(en.target);
      });
    }, { root: thumbs, rootMargin: '300px' });
    thumbs.querySelectorAll('.th:not([data-done])').forEach((t) => io.observe(t));
  }
  const thumbQueue = [];
  let thumbBusy = false;
  function renderThumb(el) { thumbQueue.push(el); if (!thumbBusy) drainThumbs(); }
  async function drainThumbs() {
    thumbBusy = true;
    while (thumbQueue.length) {
      const el = thumbQueue.shift();
      try {
        const page = await pdf.getPage(+el.dataset.page);
        const vp1 = page.getViewport({ scale: 1 });
        const vp = page.getViewport({ scale: (150 * dpr) / vp1.width });
        const c = document.createElement('canvas');
        c.width = vp.width; c.height = vp.height;
        await page.render({ canvasContext: c.getContext('2d', { alpha: false }), viewport: vp }).promise;
        el.prepend(c);
      } catch (e) { console.warn(e); }
    }
    thumbBusy = false;
  }

  /* ------------------------------------------------------------------ clipping */
  const layer = $('clipLayer'), box = $('clipBox');
  let clipStart = null;
  $('btnClip').onclick = () => {
    layer.hidden = false;
    document.body.classList.add('clipping');
    toast('जिस ख़बर को क्लिप करना है, उसके चारों ओर खींचें');
  };
  $('clipCancel').onclick = (e) => { e.stopPropagation(); endClip(); };
  function endClip() { layer.hidden = true; box.style.cssText = ''; clipStart = null; document.body.classList.remove('clipping'); }

  layer.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button')) return;
    layer.setPointerCapture(e.pointerId);
    clipStart = { x: e.clientX, y: e.clientY };
    Object.assign(box.style, { display: 'block', left: e.clientX + 'px', top: e.clientY + 'px', width: 0, height: 0 });
  });
  layer.addEventListener('pointermove', (e) => {
    if (!clipStart) return;
    const x = Math.min(e.clientX, clipStart.x), y = Math.min(e.clientY, clipStart.y);
    Object.assign(box.style, { left: x + 'px', top: y + 'px', width: Math.abs(e.clientX - clipStart.x) + 'px', height: Math.abs(e.clientY - clipStart.y) + 'px' });
  });
  layer.addEventListener('pointerup', async (e) => {
    if (!clipStart) return;
    const sel = { l: Math.min(e.clientX, clipStart.x), t: Math.min(e.clientY, clipStart.y), r: Math.max(e.clientX, clipStart.x), b: Math.max(e.clientY, clipStart.y) };
    clipStart = null;
    if (sel.r - sel.l < 20 || sel.b - sel.t < 20) { box.style.display = 'none'; return; }
    // Pick the page the selection overlaps most.
    let best = null, bestA = 0;
    sheet.querySelectorAll('.pg').forEach((pg) => {
      const r = pg.getBoundingClientRect();
      const a = Math.max(0, Math.min(r.right, sel.r) - Math.max(r.left, sel.l)) * Math.max(0, Math.min(r.bottom, sel.b) - Math.max(r.top, sel.t));
      if (a > bestA) { bestA = a; best = { pg, r }; }
    });
    if (!best) { toast('कृपया पेज के ऊपर चुनें'); return; }
    const { pg, r } = best;
    const fx = (Math.max(sel.l, r.left) - r.left) / r.width, fy = (Math.max(sel.t, r.top) - r.top) / r.height;
    const fw = (Math.min(sel.r, r.right) - Math.max(sel.l, r.left)) / r.width, fh = (Math.min(sel.b, r.bottom) - Math.max(sel.t, r.top)) / r.height;
    endClip();
    toast('क्लिप बन रही है…');
    try { await makeClip(+pg.dataset.page, fx, fy, fw, fh); } catch (err) { console.error(err); toast('क्लिप नहीं बन सकी'); }
  });

  async function makeClip(p, fx, fy, fw, fh) {
    const page = await pdf.getPage(p);
    const vp1 = page.getViewport({ scale: 1 });
    // Render just the selected region at high resolution (~1600px wide crop).
    let scale = Math.min(6, Math.max(2, 1600 / (vp1.width * fw)));
    while (vp1.width * fw * scale * vp1.height * fh * scale > 12e6) scale *= 0.85;
    const vp = page.getViewport({ scale });
    const cw = Math.round(vp.width * fw), ch = Math.round(vp.height * fh);
    const footer = Math.max(44, Math.round(cw * 0.05));
    const c = document.createElement('canvas');
    c.width = cw; c.height = ch + footer;
    const ctx = c.getContext('2d', { alpha: false });
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
    ctx.save();
    ctx.translate(-vp.width * fx, -vp.height * fy);
    ctx.beginPath(); ctx.rect(vp.width * fx, vp.height * fy, cw, ch); ctx.clip();
    await page.render({ canvasContext: ctx, viewport: vp }).promise;
    ctx.restore();
    // Branded strip
    ctx.fillStyle = '#e0161e'; ctx.fillRect(0, ch, cw, footer);
    ctx.fillStyle = '#fff'; ctx.textBaseline = 'middle';
    ctx.font = `700 ${Math.round(footer * 0.42)}px Mukta, sans-serif`;
    ctx.fillText(`${C.site} ई-पेपर`, footer * 0.35, ch + footer / 2);
    ctx.font = `500 ${Math.round(footer * 0.34)}px Mukta, sans-serif`;
    const right = `${C.dateLabel} · पेज ${p}`;
    ctx.fillText(right, cw - ctx.measureText(right).width - footer * 0.35, ch + footer / 2);

    const blob = await new Promise((res) => c.toBlob(res, 'image/jpeg', 0.9));
    const url = URL.createObjectURL(blob);
    const name = `SeemaKiran-${C.date}-p${p}.jpg`;
    $('clipImg').src = url;
    $('clipDownload').href = url;
    $('clipDownload').download = name;
    $('clipShare').onclick = async () => {
      const file = new File([blob], name, { type: 'image/jpeg' });
      const text = `${C.site} ई-पेपर, ${C.dateLabel} (पेज ${p})\n${C.shareUrl}#page=${p}`;
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try { await navigator.share({ files: [file], text, title: C.site }); } catch (_) {}
      } else {
        window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank', 'noopener');
      }
    };
    C.openClip();
  }

  /* ------------------------------------------------------------------ share */
  $('btnShare').onclick = async () => {
    const url = C.shareUrl + (current > 1 ? '#page=' + current : '');
    const text = `${C.site} ई-पेपर — ${C.dateLabel}`;
    if (navigator.share && matchMedia('(pointer: coarse)').matches) {
      try { await navigator.share({ title: text, text, url }); return; } catch (_) { return; }
    }
    $('shWa').href = 'https://wa.me/?text=' + encodeURIComponent(text + '\n' + url);
    $('shFb').href = 'https://www.facebook.com/sharer/sharer.php?u=' + encodeURIComponent(url);
    $('shCopy').onclick = async () => {
      try { await navigator.clipboard.writeText(url); toast('लिंक कॉपी हो गया'); } catch (_) { prompt('लिंक कॉपी करें', url); }
    };
    C.openShare();
  };

  on(window, 'hashchange', () => {
    const n = parseInt((location.hash.match(/page=(\d+)/) || [])[1], 10);
    if (n && pdf && !pagesInView(current).includes(n)) go(n);
  });


  return function destroy() {
    destroyed = true;
    listeners.forEach(([t, ev, fn, o]) => t.removeEventListener(ev, fn, o));
    clearTimeout(setZoom.t);
    task.destroy();
  };
}

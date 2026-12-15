import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.min.mjs';
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;
export const PDF_OPTS = { cMapUrl: '/pdfjs/cmaps/', cMapPacked: true, standardFontDataUrl: '/pdfjs/standard_fonts/' };
export { pdfjsLib };

async function renderPage(page, width, quality) {
  const vp1 = page.getViewport({ scale: 1 });
  const vp = page.getViewport({ scale: width / vp1.width });
  const c = document.createElement('canvas');
  c.width = Math.round(vp.width); c.height = Math.round(vp.height);
  const ctx = c.getContext('2d', { alpha: false });
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
  await page.render({ canvasContext: ctx, viewport: vp }).promise;
  const url = c.toDataURL('image/jpeg', quality);
  c.width = c.height = 0;
  return url;
}

/** Reads a PDF (File or URL) → { pages, cover (900px JPEG), thumbs: [300px JPEG per page] }. */
export async function readPdfCover(source, onProgress) {
  const doc = await pdfjsLib.getDocument({ ...PDF_OPTS, ...(source instanceof File ? { data: new Uint8Array(await source.arrayBuffer()) } : { url: source }) }).promise;
  const cover = await renderPage(await doc.getPage(1), 900, 0.82);
  const thumbs = [];
  for (let i = 1; i <= doc.numPages; i++) {
    thumbs.push(await renderPage(await doc.getPage(i), 300, 0.72));
    onProgress?.(i, doc.numPages);
  }
  const out = { pages: doc.numPages, cover, thumbs };
  doc.destroy();
  return out;
}

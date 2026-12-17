import { config } from '../config.js';
import { Edition } from '../models/Edition.js';
import { getSettings } from '../models/Setting.js';
import { fileUrl } from './serialize.js';
import { escapeHtml, hiDate, isValidDate, publicUrl } from './util.js';

const PUB = { status: 'published' };
const absolute = (base, u) => (/^https?:\/\//i.test(u) ? u : base + u);
// "<" is escaped so a setting can never close the <script> tag.
const json = (o) => JSON.stringify(o).replace(/</g, '\\u003c');

export function robotsTxt(req, res) {
  // /api stays crawlable: Google needs it to render the React pages. Only the PDF
  // download endpoint is blocked, so bots don't inflate the download counter.
  res.set('Cache-Control', 'public, max-age=3600').type('text/plain')
    .send(`User-agent: *\nDisallow: /api/editions/*/download\n\nSitemap: ${publicUrl(req)}/sitemap.xml\n`);
}

export async function sitemapXml(req, res) {
  const base = publicUrl(req);
  // createdAt, not updatedAt: every page view touches updatedAt.
  const rows = await Edition.find(PUB).sort({ date: -1 }).limit(49000).select('date createdAt').lean();
  const entry = (loc, d) => `  <url><loc>${escapeHtml(loc)}</loc>${d ? `<lastmod>${d.toISOString()}</lastmod>` : ''}</url>`;
  const urls = [entry(`${base}/`, rows[0]?.createdAt), ...rows.map((e) => entry(`${base}/epaper/${e.date}`, e.createdAt))];
  res.set('Cache-Control', 'public, max-age=600').type('application/xml')
    .send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`);
}

function analyticsTag() {
  const id = config.gtmContainerId;
  if (!id) return '';
  return `<script>(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer','${id}');</script>`;
}

/** <noscript> fallback GTM asks to be placed right after <body>. Empty when GTM is off. */
export function analyticsNoscript() {
  const id = config.gtmContainerId;
  if (!id) return '';
  return `<noscript><iframe src="https://www.googletagmanager.com/ns.html?id=${id}" height="0" width="0" style="display:none;visibility:hidden"></iframe></noscript>`;
}

/** Status code and <head> tags for one page of the site. */
export async function pageHead(req) {
  if (/^\/admin(\/|$)/.test(req.path)) {
    return { status: 200, head: '<title>Admin · e-paper</title><meta name="robots" content="noindex">' };
  }
  const base = publicUrl(req);
  const path = req.path.replace(/\/+$/, '') || '/';
  const s = await getSettings();
  const dated = /^\/epaper\/([^/]+)$/.exec(path);
  const isLatest = path === '/' || path === '/epaper';

  let e = null;
  if (dated) e = isValidDate(dated[1]) ? await Edition.findOne({ ...PUB, date: dated[1] }) : null;
  else if (isLatest) e = await Edition.findOne(PUB).sort({ date: -1 });
  const found = isLatest || !!e;

  let title = `${s.siteNameHi} ई-पेपर`;
  let desc = `${s.siteNameHi} (${s.siteNameEn}) — 1981 से प्रकाशित। ${s.tagline}। रोज़ का ई-पेपर ऑनलाइन पढ़ें और PDF डाउनलोड करें।`;
  if (dated && e) {
    title += ` — ${hiDate(e.date)}`;
    desc = `${s.siteNameHi} (${s.siteNameEn}) का ${hiDate(e.date)} का ई-पेपर${e.title ? ' — ' + e.title : ''}। ऑनलाइन पढ़ें या PDF डाउनलोड करें।`;
  }
  // /epaper only forwards to the newest edition, so that edition is the canonical page.
  const url = base + (path === '/' || !e ? path : `/epaper/${e.date}`);

  const t = escapeHtml(title), d = escapeHtml(desc), u = escapeHtml(url);
  const tags = [
    `<title>${t}</title>`,
    `<meta name="description" content="${d}">`,
    found ? `<link rel="canonical" href="${u}">` : '<meta name="robots" content="noindex">',
    '<meta property="og:type" content="website">',
    '<meta property="og:locale" content="hi_IN">',
    `<meta property="og:site_name" content="${escapeHtml(s.siteNameHi)} ई-पेपर">`,
    `<meta property="og:title" content="${t}">`,
    `<meta property="og:description" content="${d}">`,
    `<meta property="og:url" content="${u}">`,
  ];
  // WhatsApp/Facebook need an absolute URL; fileUrl is already absolute on R2.
  if (e?.coverPath) tags.push(`<meta property="og:image" content="${escapeHtml(absolute(base, fileUrl(e.coverPath)))}">`, '<meta name="twitter:card" content="summary_large_image">');
  if (path === '/') {
    if (config.googleSiteVerification) tags.push(`<meta name="google-site-verification" content="${escapeHtml(config.googleSiteVerification)}">`);
    tags.push(`<script type="application/ld+json">${json({
      '@context': 'https://schema.org',
      '@graph': [
        { '@type': 'WebSite', name: `${s.siteNameHi} ई-पेपर`, alternateName: `${s.siteNameEn} E-Paper`, url: `${base}/`, inLanguage: 'hi' },
        {
          '@type': 'NewsMediaOrganization', name: s.siteNameHi, alternateName: s.siteNameEn, url: `${base}/`,
          logo: s.logoPath ? absolute(base, fileUrl(s.logoPath)) : `${base}/favicon-512.png`,
          sameAs: [s.facebookUrl, s.instagramUrl, s.youtubeUrl].filter(Boolean),
        },
      ],
    })}</script>`);
  }
  tags.push(analyticsTag());
  return { status: found ? 200 : 404, head: tags.join('') };
}

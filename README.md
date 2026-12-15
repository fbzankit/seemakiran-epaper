# सीमा किरण ई-पेपर — SeemaKiran E-Paper

E-paper website + admin panel.
**Backend:** Node.js · Express 5 · MongoDB (Mongoose) · JWT auth · Multer uploads · Nodemailer
**Frontend:** React 19 · React Router 7 · Vite · PDF.js

```
server/   Express REST API (also serves the built React app and uploaded PDFs)
client/   React website (/) and admin panel (/admin)
```

## Features
**Website (phone, tablet, desktop)** — today's paper with Read / Download PDF, last-15-days date strip, archive by month,
reader with page turn (swipe/arrows/keys), 2-page spread on desktop, zoom (buttons, pinch, double-tap, Ctrl+scroll),
page thumbnails, date picker, fullscreen, deep links (`/epaper/2026-12-15#page=4`), **news clipping** to a branded JPG
(download / WhatsApp share), share on WhatsApp/Facebook, Facebook + Instagram links, floating contact button with
**WhatsApp chat** (opens the app on phones) and **Call**, and a **contact form** that is saved and emailed.
WhatsApp/Facebook link previews show the paper's cover (meta tags are added by the server).

**Admin (`/admin`)** — first visit creates the admin account; drag & drop PDF upload with progress bar (cover image and
page count made automatically in the browser); publish/draft, edit, replace PDF, delete; views & downloads;
messages inbox with one-click WhatsApp/Call/Email reply; settings (names, phone, WhatsApp, email, address, social links,
logo, SMTP, test email, change password).

## Run locally
Needs Node.js 20+ and MongoDB (local, or a free MongoDB Atlas cluster).
```bash
npm run install:all
cp server/.env.example server/.env      # set MONGODB_URI and JWT_SECRET
npm run dev:server                       # API on http://localhost:5000
npm run dev:client                       # site on http://localhost:5173 (proxies /api to 5000)
```
Open http://localhost:5173/admin to create the admin account.

## Deploy (one Node app serves everything)
```bash
npm run install:all
npm run build                            # builds client/dist
cp server/.env.example server/.env       # fill in production values
npm start                                # or: pm2 start ecosystem.config.cjs
```
- **VPS (Hostinger VPS, DigitalOcean, AWS Lightsail…):** run with PM2 behind Nginx. Set
  `client_max_body_size 110m;` in Nginx so big PDFs can be uploaded.
- **Render / Railway:** build command `npm run install:all && npm run build`, start command `npm start`.
  Use Cloudflare R2 (below) so PDFs survive redeploys, or add a persistent disk mounted at `server/uploads`.
- **Database:** MongoDB Atlas free tier works well. Put its connection string in `MONGODB_URI`.

`.env` keys: `PORT`, `MONGODB_URI`, `JWT_SECRET` (required in production), `PUBLIC_URL`, `CORS_ORIGINS`, `TIMEZONE`,
`MAX_PDF_MB`, `UPLOAD_DIR`, and the `R2_*` block below.

## File storage — local disk or Cloudflare R2
PDFs, covers and page thumbnails live on local disk by default. Fill in the four `R2_*` keys and they go to
Cloudflare R2 instead — no code change, and the database is unaffected (it stores the same relative keys either way).

```bash
# server/.env
R2_ACCOUNT_ID=...            # R2 → Overview
R2_ACCESS_KEY_ID=...         # R2 → Manage API tokens → Object Read & Write
R2_SECRET_ACCESS_KEY=...
R2_BUCKET=seemakiran-epaper
R2_PUBLIC_BASE_URL=https://pub-xxxx.r2.dev   # or your own https://cdn.example.com
R2_PREFIX=                   # optional folder inside the bucket
```

The bucket must be **publicly readable** (r2.dev subdomain or a custom domain) and needs a **CORS rule** allowing
`GET` from your site's origin — the reader fetches the PDF in the browser with pdf.js.

```bash
npm --prefix server run r2:check      # upload → public read → signed download → delete
npm --prefix server run r2:migrate    # copy existing server/uploads to R2 (add -- --delete to clear local copies)
```

Downloads redirect to a 5-minute signed URL so the PDF bytes never pass through the Node server.
`/uploads` stays mounted, so anything not yet migrated still resolves.

## Contact-form email
Admin → Settings → *Email sending (SMTP)*, then **Send test email**.
Gmail: `smtp.gmail.com`, 587, TLS, Gmail address + App Password. Hostinger: `smtp.hostinger.com`, 465, SSL.
Every message is also stored in Admin → Messages.

## REST API (ready for a mobile app)
All JSON. Admin routes need `Authorization: Bearer <token>` (token from login, valid 30 days).
Add the app's origin to `CORS_ORIGINS` if it calls the API from a browser/webview.

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/settings` | Public site settings (names, phone, WhatsApp number, social links) |
| GET | `/api/home` | Latest + previous edition, date strip, months |
| GET | `/api/editions?month=YYYY-MM&offset=0&limit=24` | Archive list |
| GET | `/api/editions/latest` | Latest published edition |
| GET | `/api/editions/dates` | All published dates |
| GET | `/api/editions/:date` | One edition (`pdfUrl`, `coverUrl`, `pages`, `prevDate`, `nextDate`); counts a view (`?count=0` to skip) |
| GET | `/api/editions/:date/download` | PDF download (counts downloads) |
| POST | `/api/contact` | `{name, phone, email?, subject?, message}` |
| GET | `/api/auth/status` | `{needsSetup}` |
| POST | `/api/auth/setup` · `/api/auth/login` | `{username, password}` → `{token}` |
| GET | `/api/auth/me` · POST `/api/auth/password` | Current admin · change password `{current, next}` |
| GET | `/api/admin/stats` | Dashboard numbers |
| GET/POST | `/api/admin/editions` | List (`?page&q`) · upload (multipart: `pdf`, `date`, `title`, `status`, `replace`, `pages`, `cover`) |
| GET/PATCH/DELETE | `/api/admin/editions/:id` | Read · edit (JSON or multipart with new `pdf`) · delete |
| GET | `/api/admin/messages` · PATCH/DELETE `/:id` · POST `/read-all` | Messages inbox |
| GET/PUT | `/api/admin/settings` · POST `/settings/logo` · POST `/settings/test-email` | Settings |

`pdfUrl`, `coverUrl` and `thumbs` are relative (`/uploads/...`) on local disk and absolute R2/CDN URLs when R2 is on —
treat them as opaque URLs.

## Backup
Back up the MongoDB database, plus `server/uploads/` (local disk) or the R2 bucket.

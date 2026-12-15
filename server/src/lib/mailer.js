import nodemailer from 'nodemailer';

export async function sendMail(settings, { to, subject, html, replyTo }) {
  const from = settings.mailFrom || settings.smtpUser;
  let transport;
  if (settings.smtpHost) {
    transport = nodemailer.createTransport({
      host: settings.smtpHost,
      port: Number(settings.smtpPort) || 587,
      secure: settings.smtpSecure === 'ssl',
      requireTLS: settings.smtpSecure === 'tls',
      auth: settings.smtpUser ? { user: settings.smtpUser, pass: settings.smtpPass } : undefined,
      connectionTimeout: 15000,
    });
  } else {
    // Fallback: local sendmail binary (most VPS / some hosts).
    transport = nodemailer.createTransport({ sendmail: true, newline: 'unix' });
  }
  return transport.sendMail({
    from: { name: `${settings.siteNameHi} ई-पेपर`, address: from || 'no-reply@localhost' },
    to,
    subject,
    html,
    text: html.replace(/<br\s*\/?>|<\/p>|<\/tr>/g, '\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').trim(),
    replyTo: replyTo || undefined,
  });
}

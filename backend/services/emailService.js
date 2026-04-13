const nodemailer = require('nodemailer');

let transporter = null;
let transporterVerified = false;

function getEmailConfig() {
  const host = String(process.env.SMTP_HOST || '').trim();
  const port = Number.parseInt(process.env.SMTP_PORT, 10) || 587;
  const user = String(process.env.SMTP_USER || '').trim();
  const pass = String(process.env.SMTP_PASS || '').replace(/\s+/g, '');
  const from = String(process.env.EMAIL_FROM || '').trim() || user || 'noreply@fitzone.com';
  const siteName = String(process.env.SITE_NAME || 'FitZone').trim();

  return { host, port, user, pass, from, siteName };
}

function isEmailConfigured() {
  const { host, user, pass } = getEmailConfig();
  return Boolean(host && user && pass);
}

function getTransporter() {
  if (transporter) return transporter;

  const { host, port, user, pass } = getEmailConfig();
  if (!host || !user || !pass) return null;

  transporter = nodemailer.createTransport({
    host,
    port,
    secure: false,
    requireTLS: true,
    auth: { user, pass },
  });

  return transporter;
}

async function verifyTransporterOnce() {
  if (transporterVerified) return;

  const trans = getTransporter();
  if (!trans) return;

  try {
    await trans.verify();
    transporterVerified = true;
    console.log('[EmailService] SMTP prêt (Gmail).');
  } catch (error) {
    console.error('[EmailService] Vérification SMTP échouée:', error.message);
    if (String(error.response || '').includes('535') || String(error.message || '').includes('535')) {
      console.error('[EmailService] Gmail 535: vérifiez SMTP_USER et SMTP_PASS (App Password 16 caractères sans espaces).');
    }
    throw error;
  }
}

function stripHtml(html) {
  return String(html || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

function buildEmailTemplate(title, contentHtml) {
  const { siteName } = getEmailConfig();
  return `
    <div style="background:#f6f7fb;padding:24px;font-family:Arial,sans-serif;color:#1f2937;">
      <div style="max-width:640px;margin:0 auto;background:#ffffff;border:1px solid #e5e7eb;border-radius:12px;overflow:hidden;">
        <div style="background:#111827;color:#fbbf24;padding:18px 24px;font-size:22px;font-weight:700;">${siteName}</div>
        <div style="padding:24px;">
          <h2 style="margin:0 0 16px 0;color:#111827;font-size:20px;">${title}</h2>
          <div style="font-size:15px;line-height:1.6;color:#374151;">
            ${contentHtml}
          </div>
        </div>
        <div style="padding:16px 24px;background:#f9fafb;border-top:1px solid #e5e7eb;color:#6b7280;font-size:12px;">
          Cet email vous a été envoyé par ${siteName}. Merci de ne pas répondre directement à ce message.
        </div>
      </div>
    </div>
  `;
}

async function sendEmail(to, subject, html) {
  const recipient = String(to || '').trim();
  const mailSubject = String(subject || '').trim();
  const contentHtml = String(html || '').trim();

  if (!recipient || !mailSubject || !contentHtml) {
    const message = '[EmailService] Paramètres invalides pour sendEmail(to, subject, html).';
    console.error(message, { to: recipient, subject: mailSubject });
    return { ok: false, error: message };
  }

  if (!isEmailConfigured()) {
    const message = '[EmailService] SMTP non configuré. Vérifiez SMTP_HOST/PORT/USER/PASS dans .env.';
    console.error(message);
    return { ok: false, skipped: true, error: message };
  }

  try {
    const trans = getTransporter();
    await verifyTransporterOnce();

    const { from } = getEmailConfig();
    const wrappedHtml = buildEmailTemplate(mailSubject, contentHtml);

    const info = await trans.sendMail({
      from,
      to: recipient,
      subject: mailSubject,
      html: wrappedHtml,
      text: stripHtml(contentHtml),
    });

    return { ok: true, messageId: info.messageId };
  } catch (error) {
    console.error('[EmailService] Erreur envoi email:', {
      to: recipient,
      subject: mailSubject,
      message: error.message,
      code: error.code,
      response: error.response,
    });

    if (String(error.response || '').includes('535') || String(error.message || '').includes('535')) {
      console.error('[EmailService] Gmail 535: activez la validation en 2 étapes et utilisez un App Password valide.');
    }

    return { ok: false, error: error.message };
  }
}

module.exports = {
  getEmailConfig,
  isEmailConfigured,
  getTransporter,
  buildEmailTemplate,
  sendEmail,
};

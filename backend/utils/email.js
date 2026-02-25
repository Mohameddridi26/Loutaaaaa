const nodemailer = require('nodemailer');
const pool = require('../config/database');
const { generateId } = require('./helpers');

let transporter = null;

function getTransporter() {
  if (transporter) return transporter;
  const host = (process.env.SMTP_HOST || '').trim();
  const port = parseInt(process.env.SMTP_PORT, 10) || 587;
  const user = (process.env.SMTP_USER || '').trim();
  let pass = (process.env.SMTP_PASS || '').trim();
  // Gmail attend le mot de passe d'application sans espaces (16 caractères)
  if (pass) pass = pass.replace(/\s+/g, '');
  if (!host || !user) {
    return null;
  }
  transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: user && pass ? { user, pass } : undefined,
  });
  return transporter;
}

const FROM = process.env.EMAIL_FROM || process.env.SMTP_USER || 'noreply@fitzone.com';
const SITE_NAME = process.env.SITE_NAME || 'Fit Zone';

async function sendMailDirect(to, subject, html, text) {
  const trans = getTransporter();
  if (!trans) {
    console.warn('[Email] SMTP non configuré — email non envoyé:', { to, subject });
    return { ok: false, skipped: true };
  }
  try {
    await trans.sendMail({
      from: FROM,
      to,
      subject,
      html: html || text,
      text: text || html?.replace(/<[^>]+>/g, '') || '',
    });
    return { ok: true };
  } catch (err) {
    console.error('[Email] Erreur envoi:', err);
    return { ok: false, error: err.message };
  }
}

// ——— File d'attente ———
async function queueEmail(to, subject, html, text, type = 'generic', payload = null) {
  const id = generateId('eq');
  await pool.execute(
    `INSERT INTO email_queue (id, to_email, subject, html_body, text_body, type, payload, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'pending')`,
    [id, to, subject, html || null, text || null, type, payload ? JSON.stringify(payload) : null]
  );
  return id;
}

async function processEmailQueue(limit = 20) {
  const [rows] = await pool.execute(
    'SELECT id, to_email, subject, html_body, text_body FROM email_queue WHERE status = ? ORDER BY created_at ASC LIMIT ?',
    ['pending', limit]
  );
  const trans = getTransporter();
  for (const row of rows) {
    if (!trans) {
      console.warn('[Email] Queue: SMTP non configuré, emails en attente');
      break;
    }
    try {
      await trans.sendMail({
        from: FROM,
        to: row.to_email,
        subject: row.subject,
        html: row.html_body || row.text_body,
        text: row.text_body || (row.html_body && row.html_body.replace(/<[^>]+>/g, '')),
      });
      await pool.execute('UPDATE email_queue SET status = ?, sent_at = NOW() WHERE id = ?', ['sent', row.id]);
    } catch (err) {
      await pool.execute(
        'UPDATE email_queue SET status = ?, error_message = ? WHERE id = ?',
        ['failed', (err.message || '').substring(0, 500), row.id]
      );
    }
  }
  return rows.length;
}

// ——— Modèles d'emails ———

function sendWelcome(toEmail, prenom, numeroMembre) {
  const subject = `Bienvenue chez ${SITE_NAME}`;
  const html = `
    <p>Bonjour ${prenom || 'Membre'},</p>
    <p>Votre inscription a été validée. Bienvenue chez ${SITE_NAME} !</p>
    <p>Votre numéro de membre : <strong>${numeroMembre || '—'}</strong></p>
    <p>Présentez ce numéro (ou votre badge QR dans l'espace membre) à l'accueil.</p>
    <p>À bientôt à la salle !</p>
    <p>L'équipe ${SITE_NAME}</p>
  `;
  return sendMailDirect(toEmail, subject, html).catch(() => {});
}

function sendRappelFinAbonnement(toEmail, prenom, dateFin, typeAbonnement) {
  const subject = `Rappel : fin d'abonnement ${SITE_NAME}`;
  const html = `
    <p>Bonjour ${prenom || 'Membre'},</p>
    <p>Votre abonnement <strong>${typeAbonnement || 'actuel'}</strong> arrive à échéance le <strong>${dateFin || '—'}</strong>.</p>
    <p>Pensez à renouveler depuis votre espace membre pour continuer à profiter de la salle sans interruption.</p>
    <p>L'équipe ${SITE_NAME}</p>
  `;
  return sendMailDirect(toEmail, subject, html).catch(() => {});
}

function sendRappelSeance(toEmail, prenom, activite, dateSeance, heureDebut, salle) {
  const subject = `Rappel : séance ${activite || 'réservée'} — ${SITE_NAME}`;
  const html = `
    <p>Bonjour ${prenom || 'Membre'},</p>
    <p>Rappel : vous avez une séance réservée.</p>
    <ul>
      <li><strong>Activité :</strong> ${activite || '—'}</li>
      <li><strong>Date :</strong> ${dateSeance || '—'}</li>
      <li><strong>Heure :</strong> ${heureDebut || '—'}</li>
      <li><strong>Salle :</strong> ${salle || '—'}</li>
    </ul>
    <p>À très bientôt !</p>
    <p>L'équipe ${SITE_NAME}</p>
  `;
  return sendMailDirect(toEmail, subject, html).catch(() => {});
}

/** Email de confirmation envoyé dès qu'un membre confirme une réservation */
function sendConfirmationReservation(toEmail, prenom, activite, dateSeance, heureDebut, salle) {
  const subject = `Confirmation de réservation — ${activite || 'Séance'} — ${SITE_NAME}`;
  const html = `
    <p>Bonjour ${prenom || 'Membre'},</p>
    <p>Votre réservation est bien confirmée.</p>
    <ul>
      <li><strong>Activité :</strong> ${activite || '—'}</li>
      <li><strong>Date :</strong> ${dateSeance || '—'}</li>
      <li><strong>Heure :</strong> ${heureDebut || '—'}</li>
      <li><strong>Salle :</strong> ${salle || '—'}</li>
    </ul>
    <p>À très bientôt !</p>
    <p>L'équipe ${SITE_NAME}</p>
  `;
  return sendMailDirect(toEmail, subject, html).catch(() => {});
}

// Envoyer les rappels (à appeler par un cron ou une route protégée)
async function sendScheduledReminders() {
  const results = { rappelAbo: 0, rappelSeance: 0, errors: [] };

  // Abonnements qui se terminent dans 3 jours
  const inThreeDays = new Date();
  inThreeDays.setDate(inThreeDays.getDate() + 3);
  const dateLimit = inThreeDays.toISOString().split('T')[0];

  try {
    const [abos] = await pool.execute(
      `SELECT a.user_id, a.date_fin, a.type,
        u.email, u.prenom
       FROM abonnements a
       JOIN users u ON a.user_id = u.id
       WHERE a.statut = 'actif' AND a.date_fin = ?`,
      [dateLimit]
    );
    for (const a of abos) {
      await sendRappelFinAbonnement(a.email, a.prenom, a.date_fin, a.type);
      results.rappelAbo++;
    }
  } catch (e) {
    results.errors.push('rappelAbo: ' + e.message);
  }

  // Réservations pour demain
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const dateDemain = tomorrow.toISOString().split('T')[0];

  try {
    const [reservations] = await pool.execute(
      `SELECT r.user_id, s.activite, s.date, s.heure_debut, s.salle,
        u.email, u.prenom
       FROM reservations r
       JOIN seances s ON r.seance_id = s.id
       JOIN users u ON r.user_id = u.id
       WHERE s.date = ?`,
      [dateDemain]
    );
    for (const r of reservations) {
      await sendRappelSeance(r.email, r.prenom, r.activite, r.date, r.heure_debut, r.salle);
      results.rappelSeance++;
    }
  } catch (e) {
    results.errors.push('rappelSeance: ' + e.message);
  }

  return results;
}

module.exports = {
  getTransporter,
  sendMailDirect,
  queueEmail,
  processEmailQueue,
  sendWelcome,
  sendRappelFinAbonnement,
  sendRappelSeance,
  sendConfirmationReservation,
  sendScheduledReminders,
};

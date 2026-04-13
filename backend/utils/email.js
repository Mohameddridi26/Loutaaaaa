const pool = require('../config/database');
const { generateId } = require('./helpers');
const { getTransporter, sendEmail } = require('../services/emailService');

const FROM = process.env.EMAIL_FROM || process.env.SMTP_USER || 'noreply@fitzone.com';
const SITE_NAME = process.env.SITE_NAME || 'Fit Zone';

async function sendMailDirect(to, subject, html, text) {
  try {
    return await sendEmail(to, subject, html || text || '');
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
  for (const row of rows) {
    if (!getTransporter()) {
      console.warn('[Email] Queue: SMTP non configuré, emails en attente');
      break;
    }
    try {
      const sendResult = await sendEmail(
        row.to_email,
        row.subject,
        row.html_body || row.text_body || ''
      );

      if (sendResult.ok) {
        await pool.execute('UPDATE email_queue SET status = ?, sent_at = NOW() WHERE id = ?', ['sent', row.id]);
      } else {
        await pool.execute(
          'UPDATE email_queue SET status = ?, error_message = ? WHERE id = ?',
          ['failed', String(sendResult.error || 'Erreur envoi').substring(0, 500), row.id]
        );
      }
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

function sendCoachSeanceAssigned(toEmail, prenom, activite, dateSeance, heureDebut, heureFin, salle) {
  const subject = `Nouvelle séance assignée — ${SITE_NAME}`;
  const html = `
    <p>Bonjour ${prenom || 'Coach'},</p>
    <p>Une nouvelle séance vous a été assignée par l'administration.</p>
    <ul>
      <li><strong>Activité :</strong> ${activite || '—'}</li>
      <li><strong>Date :</strong> ${dateSeance || '—'}</li>
      <li><strong>Heure :</strong> ${heureDebut || '—'}${heureFin ? ` - ${heureFin}` : ''}</li>
      <li><strong>Salle :</strong> ${salle || '—'}</li>
    </ul>
    <p>Merci de vérifier votre planning coach.</p>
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
  sendCoachSeanceAssigned,
  sendScheduledReminders,
};

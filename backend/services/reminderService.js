/**
 * ReminderService — business logic for session reminder emails.
 * Uses EmailService (utils/email.js) for sending; no duplicate reminders via reminder_sent flag.
 */

const pool = require('../config/database');
const { sendRappelSeance } = require('../utils/email');

/**
 * Get tomorrow's date in YYYY-MM-DD (server local time).
 */
function getTomorrowDate() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return d.toISOString().split('T')[0];
}

/**
 * Send reminder emails for all sessions scheduled for tomorrow that have not yet had reminders sent.
 * For each such session: get reserved members, send email, then set reminder_sent = true.
 * @returns { Promise<{ sessionsProcessed: number, emailsSent: number, errors: string[] }> }
 */
async function sendSessionReminders() {
  const tomorrow = getTomorrowDate();
  const result = { sessionsProcessed: 0, emailsSent: 0, errors: [] };

  try {
    const [seances] = await pool.execute(
      `SELECT id, activite, date, heure_debut, salle
       FROM seances
       WHERE date = ? AND (reminder_sent IS NULL OR reminder_sent = 0)
       ORDER BY heure_debut ASC`,
      [tomorrow]
    );

    for (const seance of seances) {
      try {
        const [reservations] = await pool.execute(
          `SELECT r.user_id, u.email, u.prenom
           FROM reservations r
           JOIN users u ON r.user_id = u.id
           WHERE r.seance_id = ?`,
          [seance.id]
        );

        for (const r of reservations) {
          if (r.email) {
            await sendRappelSeance(
              r.email,
              r.prenom || null,
              seance.activite || null,
              seance.date,
              seance.heure_debut || null,
              seance.salle || null
            );
            result.emailsSent++;
          }
        }

        await pool.execute(
          'UPDATE seances SET reminder_sent = 1 WHERE id = ?',
          [seance.id]
        );
        result.sessionsProcessed++;
      } catch (err) {
        result.errors.push(`seance ${seance.id}: ${err.message}`);
      }
    }
  } catch (err) {
    result.errors.push(`sendSessionReminders: ${err.message}`);
  }

  return result;
}

module.exports = {
  getTomorrowDate,
  sendSessionReminders,
};

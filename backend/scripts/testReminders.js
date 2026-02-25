/**
 * Script de test : envoi des rappels de séance (demain) sans attendre le cron 08:00.
 * Usage (depuis backend) : node scripts/testReminders.js
 */

const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const { sendSessionReminders } = require('../services/reminderService');

async function main() {
  console.log('Lancement envoi des rappels (séances de demain, reminder_sent = 0)...\n');
  const result = await sendSessionReminders();
  console.log('Résultat:', result);
  if (result.errors.length > 0) {
    console.error('Erreurs:', result.errors);
  }
  process.exit(result.errors.length > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

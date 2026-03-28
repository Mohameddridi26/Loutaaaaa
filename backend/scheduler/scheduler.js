/**
 * Internal scheduler — runs daily at 08:00 to send session reminder emails.
 * No external cron; runs inside the Node process when the server is up.
 */

const cron = require('node-cron');
const { sendSessionReminders } = require('../services/reminderService');
const { cleanupPastSeances } = require('../services/seanceCleanupService');
const { processEmailQueue } = require('../utils/email');

const CRON_SCHEDULE = '0 8 * * *'; // Every day at 08:00 (minute 0, hour 8)
const CLEANUP_SCHEDULE = '*/30 * * * *'; // Every 30 minutes
const EMAIL_QUEUE_SCHEDULE = '*/5 * * * *'; // Every 5 minutes

let scheduledTask = null;
let cleanupTask = null;
let emailQueueTask = null;

function start() {
  if (scheduledTask || cleanupTask || emailQueueTask) return;
  scheduledTask = cron.schedule(CRON_SCHEDULE, async () => {
    console.log('[Scheduler] Running daily session reminders at 08:00');
    try {
      const result = await sendSessionReminders();
      console.log('[Scheduler] Session reminders:', result);
      if (result.errors.length > 0) {
        console.error('[Scheduler] Errors:', result.errors);
      }
    } catch (err) {
      console.error('[Scheduler] Session reminders failed:', err);
    }
  }, {
    scheduled: true,
    timezone: process.env.TZ || 'Europe/Paris',
  });

  cleanupTask = cron.schedule(CLEANUP_SCHEDULE, async () => {
    try {
      const result = await cleanupPastSeances();
      if (result.deleted > 0) {
        console.log(`[Scheduler] Past sessions cleanup: ${result.deleted} séance(s) supprimée(s)`);
      }
    } catch (err) {
      console.error('[Scheduler] Past sessions cleanup failed:', err);
    }
  }, {
    scheduled: true,
    timezone: process.env.TZ || 'Europe/Paris',
  });

  // 🆕 Process email queue every 5 minutes
  emailQueueTask = cron.schedule(EMAIL_QUEUE_SCHEDULE, async () => {
    try {
      const processedCount = await processEmailQueue(20);
      if (processedCount > 0) {
        console.log(`[Scheduler] Email queue processed: ${processedCount} email(s)`);
      }
    } catch (err) {
      console.error('[Scheduler] Email queue processing failed:', err);
    }
  }, {
    scheduled: true,
    timezone: process.env.TZ || 'Europe/Paris',
  });

  console.log('[Scheduler] Daily session reminders scheduled at 08:00');
  console.log('[Scheduler] Past sessions cleanup scheduled every 30 minutes');
  console.log('[Scheduler] Email queue processing scheduled every 5 minutes');
}

function stop() {
  if (scheduledTask) {
    scheduledTask.stop();
    scheduledTask = null;
  }
  if (cleanupTask) {
    cleanupTask.stop();
    cleanupTask = null;
  }
  if (emailQueueTask) {
    emailQueueTask.stop();
    emailQueueTask = null;
  }
  console.log('[Scheduler] Stopped');
}

module.exports = {
  start,
  stop,
};

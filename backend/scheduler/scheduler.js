/**
 * Internal scheduler — runs daily at 08:00 to send session reminder emails.
 * No external cron; runs inside the Node process when the server is up.
 */

const cron = require('node-cron');
const { sendSessionReminders } = require('../services/reminderService');

const CRON_SCHEDULE = '0 8 * * *'; // Every day at 08:00 (minute 0, hour 8)

let scheduledTask = null;

function start() {
  if (scheduledTask) return;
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
  console.log('[Scheduler] Daily session reminders scheduled at 08:00');
}

function stop() {
  if (scheduledTask) {
    scheduledTask.stop();
    scheduledTask = null;
    console.log('[Scheduler] Stopped');
  }
}

module.exports = {
  start,
  stop,
};

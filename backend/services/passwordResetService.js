const pool = require('../config/database');

const RESET_CODE_TTL_MINUTES = 10;
const RESEND_COOLDOWN_SECONDS = 45;

function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

function normalizeResetCode(resetCode) {
  return String(resetCode || '').trim();
}

function generateResetCode() {
  return String(Math.floor(Math.random() * 1000000)).padStart(6, '0');
}

async function createResetCode(email) {
  const normalizedEmail = normalizeEmail(email);
  const code = generateResetCode();

  await pool.execute('DELETE FROM password_reset_codes WHERE email = ?', [normalizedEmail]);

  await pool.execute(
    `INSERT INTO password_reset_codes (email, code, expires_at)
     VALUES (?, ?, DATE_ADD(NOW(), INTERVAL ? MINUTE))`,
    [normalizedEmail, code, RESET_CODE_TTL_MINUTES]
  );

  return { code, ttlMinutes: RESET_CODE_TTL_MINUTES };
}

async function createResetCodeWithCooldown(email) {
  const normalizedEmail = normalizeEmail(email);

  const [latestRows] = await pool.execute(
    `SELECT id,
            TIMESTAMPDIFF(SECOND, created_at, NOW()) AS seconds_since_creation
     FROM password_reset_codes
     WHERE email = ?
     ORDER BY created_at DESC, id DESC
     LIMIT 1`,
    [normalizedEmail]
  );

  if (latestRows.length > 0) {
    const secondsSinceCreation = Number(latestRows[0].seconds_since_creation);
    const cooldownRemainingSeconds = RESEND_COOLDOWN_SECONDS - secondsSinceCreation;

    if (cooldownRemainingSeconds > 0) {
      return {
        success: false,
        cooldownRemainingSeconds,
      };
    }
  }

  const created = await createResetCode(normalizedEmail);
  return {
    success: true,
    ...created,
  };
}

async function getLatestResetCodeRecord(email) {
  const normalizedEmail = normalizeEmail(email);

  const [rows] = await pool.execute(
    `SELECT id, email, code, expires_at, created_at,
            CASE WHEN expires_at <= NOW() THEN 1 ELSE 0 END AS is_expired
     FROM password_reset_codes
     WHERE email = ?
     ORDER BY created_at DESC, id DESC
     LIMIT 1`,
    [normalizedEmail]
  );

  return rows.length > 0 ? rows[0] : null;
}

async function verifyResetCode(email, resetCode) {
  const normalizedEmail = normalizeEmail(email);
  const normalizedCode = normalizeResetCode(resetCode);

  if (!normalizedEmail || !/^\d{6}$/.test(normalizedCode)) {
    return { valid: false, reason: 'incorrect' };
  }

  const latest = await getLatestResetCodeRecord(normalizedEmail);
  if (!latest) {
    return { valid: false, reason: 'incorrect' };
  }

  if (String(latest.code) !== normalizedCode) {
    return { valid: false, reason: 'incorrect' };
  }

  if (Number(latest.is_expired) === 1) {
    return { valid: false, reason: 'expired' };
  }

  return {
    valid: true,
    codeId: latest.id,
    normalizedEmail,
    normalizedCode,
  };
}

async function invalidateResetCodes(email) {
  const normalizedEmail = normalizeEmail(email);
  await pool.execute('DELETE FROM password_reset_codes WHERE email = ?', [normalizedEmail]);
}

module.exports = {
  RESET_CODE_TTL_MINUTES,
  RESEND_COOLDOWN_SECONDS,
  normalizeEmail,
  normalizeResetCode,
  createResetCode,
  createResetCodeWithCooldown,
  verifyResetCode,
  invalidateResetCodes,
};

const pool = require('../config/database');

async function cleanupPastSeances() {
  const [result] = await pool.execute(
    `DELETE FROM seances
     WHERE date < CURDATE()
        OR (date = CURDATE() AND heure_fin < CURTIME())`
  );

  return {
    deleted: Number(result?.affectedRows ?? 0),
  };
}

module.exports = {
  cleanupPastSeances,
};

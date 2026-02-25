// Générer un ID unique
const generateId = (prefix = '') => {
  const timestamp = Date.now();
  const random = Math.random().toString(36).substring(2, 9);
  return prefix ? `${prefix}-${timestamp}-${random}` : `${timestamp}-${random}`;
};

// Formater une date pour MySQL (YYYY-MM-DD). Extrait le jour civil sans conversion fuseau (évite 26 → 25).
const formatDate = (date) => {
  if (date == null) return null;
  const s = String(date).trim();
  // Chaîne type "2025-02-26" ou "2025-02-26T00:00:00" ou "2025-02-26T00:00:00.000Z" → garder 2025-02-26
  const match = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) {
    return `${match[1]}-${match[2]}-${match[3]}`;
  }
  const d = new Date(date);
  if (isNaN(d.getTime())) return null;
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

// Formater une heure pour MySQL (HH:MM:SS)
const formatTime = (time) => {
  if (!time) return null;
  // Si c'est déjà au format HH:MM, ajouter :00
  if (time.length === 5) return `${time}:00`;
  return time;
};

// Calculer la date de fin d'un abonnement
const calculateEndDate = (startDate, type) => {
  const start = new Date(startDate);
  const end = new Date(start);

  switch (type) {
    case 'Mensuel':
      end.setMonth(end.getMonth() + 1);
      break;
    case 'Trimestriel':
      end.setMonth(end.getMonth() + 3);
      break;
    case 'Annuel':
      end.setFullYear(end.getFullYear() + 1);
      break;
    default:
      end.setMonth(end.getMonth() + 1);
  }

  return formatDate(end);
};

// Vérifier si une date est dans le passé (comparaison des jours civils, sans fuseau)
const isPastDate = (date) => {
  const dateStr = formatDate(date);
  if (!dateStr) return true;
  const today = new Date();
  const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  return dateStr < todayStr;
};

// Vérifier si deux créneaux horaires se chevauchent
const timeOverlaps = (start1, end1, start2, end2) => {
  const [h1, m1] = start1.split(':').map(Number);
  const [h2, m2] = end1.split(':').map(Number);
  const [h3, m3] = start2.split(':').map(Number);
  const [h4, m4] = end2.split(':').map(Number);

  const start1Minutes = h1 * 60 + m1;
  const end1Minutes = h2 * 60 + m2;
  const start2Minutes = h3 * 60 + m3;
  const end2Minutes = h4 * 60 + m4;

  return start1Minutes < end2Minutes && end1Minutes > start2Minutes;
};

// Générer un numéro membre unique : FIT-ANNEE-0001, 0002, ...
const generateNumeroMembre = async (pool) => {
  const year = new Date().getFullYear();
  const prefix = `FIT-${year}-`;
  const [rows] = await pool.execute(
    `SELECT numero_membre FROM users WHERE numero_membre LIKE ? ORDER BY numero_membre DESC LIMIT 1`,
    [`${prefix}%`]
  );
  let nextNum = 1;
  if (rows.length > 0 && rows[0].numero_membre) {
    const last = String(rows[0].numero_membre).replace(prefix, '');
    nextNum = parseInt(last, 10) + 1;
  }
  return `${prefix}${String(nextNum).padStart(4, '0')}`;
};

module.exports = {
  generateId,
  formatDate,
  formatTime,
  calculateEndDate,
  isPastDate,
  timeOverlaps,
  generateNumeroMembre
};

const pool = require('../config/database');

const DEFAULT_SITE_SETTINGS = {
  nom: 'Fit Zone',
  aboutText:
    'Fit Zone est une salle de sport moderne pensée pour tous les niveaux. Notre mission est de vous offrir un encadrement sérieux, des équipements performants et une ambiance motivante pour transformer vos objectifs en résultats durables.',
  adresse: '3 Rue Salah Ayach',
  ville: 'Le Kef, Tunisie',
  telephone: '+216 96094360',
  email: 'dridiii.mohamedd@gmail.com',
  horaires: 'Lun–Ven 6h–22h, Sam–Dim 8h–20h',
  googleMapsEmbedUrl:
    'https://www.google.com/maps?q=3+Rue+Salah+Ayach,+Le+Kef,+Tunisie&output=embed',
  googleMapsLink:
    'https://www.google.com/maps/search/?api=1&query=3+Rue+Salah+Ayach,+Le+Kef,+Tunisie',
};

const normalizeText = (value, fallback = '') => String(value ?? fallback).trim();

async function ensureSiteSettingsTable() {
  await pool.execute(`
    CREATE TABLE IF NOT EXISTS site_settings (
      id TINYINT UNSIGNED PRIMARY KEY,
      nom VARCHAR(120) NOT NULL,
      about_text TEXT NOT NULL,
      adresse VARCHAR(255) NOT NULL,
      ville VARCHAR(120) NOT NULL,
      telephone VARCHAR(30) NOT NULL,
      email VARCHAR(255) NOT NULL,
      horaires VARCHAR(255) NOT NULL,
      google_maps_embed_url TEXT NOT NULL,
      google_maps_link TEXT NOT NULL,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
}

function mapRowToSettings(row) {
  if (!row) return { ...DEFAULT_SITE_SETTINGS };

  return {
    nom: row.nom || DEFAULT_SITE_SETTINGS.nom,
    aboutText: row.about_text || DEFAULT_SITE_SETTINGS.aboutText,
    adresse: row.adresse || DEFAULT_SITE_SETTINGS.adresse,
    ville: row.ville || DEFAULT_SITE_SETTINGS.ville,
    telephone: row.telephone || DEFAULT_SITE_SETTINGS.telephone,
    email: row.email || DEFAULT_SITE_SETTINGS.email,
    horaires: row.horaires || DEFAULT_SITE_SETTINGS.horaires,
    googleMapsEmbedUrl: row.google_maps_embed_url || DEFAULT_SITE_SETTINGS.googleMapsEmbedUrl,
    googleMapsLink: row.google_maps_link || DEFAULT_SITE_SETTINGS.googleMapsLink,
  };
}

const getPublicSiteSettings = async (req, res) => {
  try {
    await ensureSiteSettingsTable();

    const [rows] = await pool.execute('SELECT * FROM site_settings WHERE id = 1 LIMIT 1');
    const settings = mapRowToSettings(rows[0]);

    res.json({
      success: true,
      settings,
    });
  } catch (error) {
    console.error('Erreur getPublicSiteSettings:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur',
      error: error.message,
    });
  }
};

const updateSiteSettings = async (req, res) => {
  try {
    await ensureSiteSettingsTable();

    const payload = {
      nom: normalizeText(req.body?.nom, DEFAULT_SITE_SETTINGS.nom),
      aboutText: normalizeText(req.body?.aboutText, DEFAULT_SITE_SETTINGS.aboutText),
      adresse: normalizeText(req.body?.adresse, DEFAULT_SITE_SETTINGS.adresse),
      ville: normalizeText(req.body?.ville, DEFAULT_SITE_SETTINGS.ville),
      telephone: normalizeText(req.body?.telephone, DEFAULT_SITE_SETTINGS.telephone),
      email: normalizeText(req.body?.email, DEFAULT_SITE_SETTINGS.email),
      horaires: normalizeText(req.body?.horaires, DEFAULT_SITE_SETTINGS.horaires),
      googleMapsEmbedUrl: normalizeText(req.body?.googleMapsEmbedUrl, DEFAULT_SITE_SETTINGS.googleMapsEmbedUrl),
      googleMapsLink: normalizeText(req.body?.googleMapsLink, DEFAULT_SITE_SETTINGS.googleMapsLink),
    };

    await pool.execute(
      `INSERT INTO site_settings (
        id, nom, about_text, adresse, ville, telephone, email, horaires, google_maps_embed_url, google_maps_link
      ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        nom = VALUES(nom),
        about_text = VALUES(about_text),
        adresse = VALUES(adresse),
        ville = VALUES(ville),
        telephone = VALUES(telephone),
        email = VALUES(email),
        horaires = VALUES(horaires),
        google_maps_embed_url = VALUES(google_maps_embed_url),
        google_maps_link = VALUES(google_maps_link)`,
      [
        payload.nom,
        payload.aboutText,
        payload.adresse,
        payload.ville,
        payload.telephone,
        payload.email,
        payload.horaires,
        payload.googleMapsEmbedUrl,
        payload.googleMapsLink,
      ]
    );

    res.json({
      success: true,
      message: 'Informations de la salle mises à jour',
      settings: payload,
    });
  } catch (error) {
    console.error('Erreur updateSiteSettings:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur',
      error: error.message,
    });
  }
};

module.exports = {
  getPublicSiteSettings,
  updateSiteSettings,
};

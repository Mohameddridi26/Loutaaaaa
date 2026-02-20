const pool = require('../config/database');

const MESSAGE_REFUS = 'Carte invalide ou solde insuffisant';

function normalizeNumero(num) {
  return String(num).replace(/\D/g, '');
}

function normalizeExpiration(exp) {
  return String(exp || '').trim().replace(/\s/g, '');
}

function normalizeTitulaire(t) {
  return String(t || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

// Vérifie que la carte est dans carte_bancaire_test et que les coordonnées + solde sont valides. Retourne { ok, carte, message }.
async function validerCarteEnBase(montantNum, numero_carte, date_expiration, titulaire, cvv) {
  const num = normalizeNumero(numero_carte || '');
  if (num.length !== 16) {
    return { ok: false, message: MESSAGE_REFUS };
  }
  const [rows] = await pool.execute(
    `SELECT id, numero_carte, titulaire, date_expiration, cvv, solde_disponible
     FROM carte_bancaire_test WHERE numero_carte = ?`,
    [num]
  );
  if (!rows || rows.length === 0) {
    return { ok: false, message: MESSAGE_REFUS };
  }
  const carte = rows[0];
  if (!normalizeTitulaire(titulaire)) {
    return { ok: false, message: MESSAGE_REFUS };
  }
  const expSaisie = normalizeExpiration(date_expiration);
  if (!/^(0[1-9]|1[0-2])\/[0-9]{2}$/.test(expSaisie)) {
    return { ok: false, message: MESSAGE_REFUS };
  }
  const cvvSaisi = String(cvv ?? '').trim();
  if (cvvSaisi.length < 3 || cvvSaisi.length > 4) {
    return { ok: false, message: MESSAGE_REFUS };
  }
  const expStock = normalizeExpiration(carte.date_expiration);
  if (expSaisie !== expStock) {
    return { ok: false, message: MESSAGE_REFUS };
  }
  const cvvStock = String(carte.cvv ?? '').trim();
  if (cvvSaisi !== cvvStock) {
    return { ok: false, message: MESSAGE_REFUS };
  }
  const titulaireSaisi = normalizeTitulaire(titulaire);
  const titulaireStock = normalizeTitulaire(carte.titulaire);
  if (titulaireSaisi !== titulaireStock) {
    return { ok: false, message: MESSAGE_REFUS };
  }
  const solde = Number(carte.solde_disponible);
  if (solde < montantNum) {
    return { ok: false, message: MESSAGE_REFUS };
  }
  return { ok: true, carte };
}

// Validation seule (sans auth) : pour la page d'inscription publique. N'enregistre pas le paiement.
const validerCarte = async (req, res) => {
  try {
    const { montant, numero_carte, date_expiration, titulaire, cvv } = req.body;
    const montantNum = parseFloat(montant);
    if (isNaN(montantNum) || montantNum <= 0) {
      return res.status(400).json({ success: false, message: 'Montant invalide.' });
    }
    const result = await validerCarteEnBase(montantNum, numero_carte, date_expiration, titulaire, cvv);
    if (!result.ok) {
      return res.status(400).json({ success: false, message: result.message });
    }
    res.json({ success: true, message: 'Carte valide.' });
  } catch (error) {
    console.error('Erreur validerCarte:', error);
    res.status(500).json({ success: false, message: 'Erreur serveur', error: error.message });
  }
};

// Paiement par carte : UNIQUEMENT les cartes présentes dans carte_bancaire_test (toutes les coordonnées doivent correspondre)
const createPaiement = async (req, res) => {
  try {
    const userId = req.user.id;
    const { montant, numero_carte, date_expiration, titulaire, cvv, inscription_id } = req.body;

    const montantNum = parseFloat(montant);
    if (isNaN(montantNum) || montantNum <= 0) {
      return res.status(400).json({ success: false, message: 'Montant invalide.' });
    }

    const result = await validerCarteEnBase(montantNum, numero_carte, date_expiration, titulaire, cvv);
    if (!result.ok) {
      return res.status(400).json({ success: false, message: result.message });
    }
    const carte = result.carte;

    const nouveauSolde = Number(carte.solde_disponible) - montantNum;
    await pool.execute(
      'UPDATE carte_bancaire_test SET solde_disponible = ? WHERE id = ?',
      [nouveauSolde, carte.id]
    );

    const last4 = (carte.numero_carte || '').slice(-4);
    await pool.execute(
      `INSERT INTO paiements (user_id, inscription_id, methode, montant, numero_carte, date_expiration, titulaire)
       VALUES (?, ?, 'carte_bancaire', ?, ?, ?, ?)`,
      [userId, inscription_id || null, montantNum, last4, carte.date_expiration, carte.titulaire]
    );

    res.status(201).json({
      success: true,
      message: 'Paiement accepté. Le montant a été déduit du solde de la carte.',
      solde_restant: nouveauSolde,
    });
  } catch (error) {
    console.error('Erreur createPaiement:', error);
    res.status(500).json({ success: false, message: 'Erreur serveur', error: error.message });
  }
};

module.exports = { createPaiement, validerCarte };

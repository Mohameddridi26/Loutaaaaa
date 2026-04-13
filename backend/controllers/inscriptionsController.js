const pool = require('../config/database');
const bcrypt = require('bcrypt');
const { generateId, formatDate, calculateEndDate } = require('../utils/helpers');

const PASSWORD_POLICY_REGEX = /^(?=.*[A-Za-z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/;
const CIN_POLICY_REGEX = /^(044|099|144|188)\d{5}$/;
const TELEPHONE_POLICY_REGEX = /^[9524]\d{7}$/;

function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

function normalizeCin(cin) {
  return String(cin || '').replace(/\D/g, '');
}

function normalizeTelephone(telephone) {
  return String(telephone || '').replace(/\D/g, '');
}

function normalizeSexe(sexe) {
  const value = String(sexe || '').trim().toLowerCase();
  if (!value) return null;
  if (value === 'homme' || value === 'femme') return value;
  return null;
}

function buildDuplicateMessage(field) {
  if (field === 'email') return 'Cet email est déjà utilisé';
  if (field === 'telephone') return 'Ce numéro de téléphone est déjà utilisé';
  if (field === 'cin') return 'Ce CIN est déjà utilisé';
  return 'Une donnée est déjà utilisée';
}

function parseJsonSafe(value) {
  if (!value) return {};
  if (typeof value === 'object') return value;
  try {
    return JSON.parse(value);
  } catch {
    return {};
  }
}

function normalizePaymentStatus(rawStatus) {
  if (rawStatus === true || rawStatus === 1) return true;
  if (rawStatus === false || rawStatus === 0) return false;
  const text = String(rawStatus || '').trim().toLowerCase();
  if (['1', 'true', 'success', 'paid'].includes(text)) return true;
  if (['0', 'false', 'failed', 'cancelled', 'canceled'].includes(text)) return false;
  return null;
}

function toWorkflowStatus(statut) {
  if (statut === 'valide') return 'APPROVED';
  if (statut === 'rejete') return 'REJECTED';
  return 'PENDING';
}

// Documents du membre connecté (inscription validée avec chemins)
const getMyDocuments = async (req, res) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Non authentifié' });
    }
    const [rows] = await pool.execute(
      `SELECT id, nom, prenom, email, date_soumission, certificat_medical, assurance, photo,
              photo_path, certificat_medical_path, assurance_path
       FROM inscriptions
       WHERE user_id = ? AND statut = 'valide'
       ORDER BY date_soumission DESC LIMIT 1`,
      [userId]
    );
    if (rows.length === 0) {
      return res.json({ success: true, inscription: null });
    }
    res.json({ success: true, inscription: rows[0] });
  } catch (error) {
    console.error('Erreur getMyDocuments:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur',
      error: error.message
    });
  }
};

// Obtenir toutes les inscriptions (admin)
const getAllInscriptions = async (req, res) => {
  try {
    let inscriptions = [];
    try {
      const [rows] = await pool.execute(`
        SELECT i.*,
          u.profile_photo_path AS user_profile_photo_path,
          GROUP_CONCAT(ipm.piece) as pieces_manquantes_list
        FROM inscriptions i
        LEFT JOIN users u ON u.id = i.user_id
        LEFT JOIN inscription_pieces_manquantes ipm ON i.id = ipm.inscription_id
        GROUP BY i.id
        ORDER BY i.date_soumission DESC
      `);
      inscriptions = rows;
    } catch (queryErr) {
      // Compatibilité si la colonne profile_photo_path n'existe pas encore
      const [rows] = await pool.execute(`
        SELECT i.*, 
          GROUP_CONCAT(ipm.piece) as pieces_manquantes_list
        FROM inscriptions i
        LEFT JOIN inscription_pieces_manquantes ipm ON i.id = ipm.inscription_id
        GROUP BY i.id
        ORDER BY i.date_soumission DESC
      `);
      inscriptions = rows;
    }

    // Parser les pièces manquantes
    const inscriptionsWithPieces = inscriptions.map(ins => ({
      ...ins,
      piecesManquantes: ins.pieces_manquantes_list 
        ? ins.pieces_manquantes_list.split(',') 
        : [],
      user_profile_photo_path: ins.user_profile_photo_path ?? null,
    }));

    res.json({
      success: true,
      inscriptions: inscriptionsWithPieces
    });
  } catch (error) {
    console.error('Erreur getAllInscriptions:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur',
      error: error.message
    });
  }
};

// Créer une inscription
const createInscription = async (req, res) => {
  try {
    const {
      user_id,
      nom, prenom, email, telephone, cin,
      certificat_medical, assurance, photo,
      type_abonnement_demande, methode_paiement,
      photo_path, certificat_medical_path, assurance_path
    } = req.body;

    const id = generateId('ins');
    const dateSoumission = formatDate(new Date());

    // Déterminer le statut initial
    let statut = 'en_attente_validation';
    const piecesManquantes = [];

    if (!certificat_medical) piecesManquantes.push('Certificat médical');
    if (!assurance) piecesManquantes.push('Assurance');
    if (!photo) piecesManquantes.push('Photo');

    if (piecesManquantes.length > 0) {
      statut = 'en_attente_pieces';
    }

    const pathPhoto = photo_path ?? null;
    const pathCertificat = certificat_medical_path ?? null;
    const pathAssurance = assurance_path ?? null;

    const baseValues = [
      id, user_id || null, nom || '', prenom || '', email || '', telephone || '', cin || '',
      dateSoumission, statut,
      certificat_medical ? 1 : 0, assurance ? 1 : 0, photo ? 1 : 0,
      type_abonnement_demande || null, methode_paiement || null,
    ];

    try {
      await pool.execute(
        `INSERT INTO inscriptions (
          id, user_id, nom, prenom, email, telephone, cin,
          date_soumission, statut,
          certificat_medical, assurance, photo,
          type_abonnement_demande, methode_paiement,
          photo_path, certificat_medical_path, assurance_path
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [...baseValues, pathPhoto, pathCertificat, pathAssurance]
      );
    } catch (insertErr) {
      const msg = (insertErr.message || '').toLowerCase();
      if (msg.includes('unknown column')) {
        await pool.execute(
          `INSERT INTO inscriptions (
            id, user_id, nom, prenom, email, telephone, cin,
            date_soumission, statut,
            certificat_medical, assurance, photo,
            type_abonnement_demande, methode_paiement
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          baseValues
        );
      } else {
        throw insertErr;
      }
    }

    // Insérer les pièces manquantes
    if (piecesManquantes.length > 0) {
      const values = piecesManquantes.map(piece => [id, piece]);
      await pool.query(
        'INSERT INTO inscription_pieces_manquantes (inscription_id, piece) VALUES ?',
        [values]
      );
    }

    res.status(201).json({
      success: true,
      message: 'Inscription créée avec succès',
      inscription: { id, statut, piecesManquantes }
    });
  } catch (error) {
    console.error('Erreur createInscription:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur',
      error: error.message,
      code: error.code
    });
  }
};

// Créer automatiquement un dossier après paiement Paymee confirmé (webhook validé)
const createInscriptionAfterPayment = async (req, res) => {
  let connection;
  try {
    const paymentToken = String(req.body?.payment_token || req.body?.paymee_token || '').trim();
    const inscription = req.body?.inscription && typeof req.body.inscription === 'object'
      ? req.body.inscription
      : null;

    console.log('Inscription creation requested:', {
      payment_token: paymentToken || null,
      email: inscription?.email || null,
    });

    if (!paymentToken || !inscription) {
      return res.status(400).json({
        success: false,
        message: 'payment_token et inscription sont requis.',
      });
    }

    const nom = String(inscription.nom || '').trim();
    const prenom = String(inscription.prenom || '').trim();
    const email = normalizeEmail(inscription.email);
    const password = String(inscription.password || '');
    const telephone = normalizeTelephone(inscription.telephone);
    const cin = normalizeCin(inscription.cin);
    const sexe = normalizeSexe(inscription.sexe);
    const dateOfBirth = String(inscription.dateOfBirth || '').trim();
    const typeAbonnementDemande = inscription.typeAbonnementDemande
      ? String(inscription.typeAbonnementDemande)
      : null;

    if (!nom || !prenom || !email || !password || !telephone || !cin || !dateOfBirth || !sexe) {
      return res.status(400).json({
        success: false,
        message: 'Champs inscription manquants.',
      });
    }

    if (!PASSWORD_POLICY_REGEX.test(password)) {
      return res.status(400).json({
        success: false,
        message: 'Mot de passe invalide.',
      });
    }

    if (!TELEPHONE_POLICY_REGEX.test(telephone)) {
      return res.status(400).json({
        success: false,
        message: 'Téléphone invalide.',
      });
    }

    if (!CIN_POLICY_REGEX.test(cin)) {
      return res.status(400).json({
        success: false,
        message: 'CIN invalide.',
      });
    }

    const birthDate = new Date(dateOfBirth);
    if (Number.isNaN(birthDate.getTime())) {
      return res.status(400).json({
        success: false,
        message: 'Date de naissance invalide.',
      });
    }

    let age = new Date().getFullYear() - birthDate.getFullYear();
    const monthDiff = new Date().getMonth() - birthDate.getMonth();
    if (monthDiff < 0 || (monthDiff === 0 && new Date().getDate() < birthDate.getDate())) {
      age -= 1;
    }
    if (age < 18) {
      return res.status(400).json({
        success: false,
        message: 'Vous devez avoir au moins 18 ans pour vous inscrire.',
      });
    }

    const [paymentRows] = await pool.execute(
      `SELECT id, user_id, inscription_id, montant, details_json
       FROM paiements
       WHERE JSON_UNQUOTE(JSON_EXTRACT(details_json, '$.paymee.token')) = ?
       ORDER BY created_at DESC
       LIMIT 1`,
      [paymentToken]
    );

    if (!paymentRows || paymentRows.length === 0) {
      return res.status(409).json({
        success: false,
        message: 'Paiement non confirmé pour le moment. Réessayez dans quelques secondes.',
      });
    }

    const paymentRow = paymentRows[0];
    const paymentDetails = parseJsonSafe(paymentRow.details_json);
    const paymeeDetails = paymentDetails.paymee || {};
    const paymentStatus = normalizePaymentStatus(paymeeDetails.payment_status);

    if (paymentStatus !== true) {
      return res.status(403).json({
        success: false,
        message: 'Paiement non validé.',
      });
    }

    const paymentEmail = normalizeEmail(paymeeDetails.email || paymentDetails?.raw?.email);
    if (paymentEmail && paymentEmail !== email) {
      return res.status(403).json({
        success: false,
        message: 'Le paiement ne correspond pas à cet email.',
      });
    }

    const requestedAmount = Number(req.body?.amount);
    const paidAmountRaw = Number(paymeeDetails.amount || paymentDetails?.raw?.amount || paymentRow.montant || 0);
    const paidAmount = Number.isFinite(paidAmountRaw) && paidAmountRaw > 0
      ? Number(paidAmountRaw.toFixed(3))
      : null;

    if (
      Number.isFinite(requestedAmount) &&
      requestedAmount > 0 &&
      paidAmount != null &&
      Math.abs(requestedAmount - paidAmount) > 0.01
    ) {
      return res.status(403).json({
        success: false,
        message: 'Montant payé différent du montant attendu.',
      });
    }

    if (paymentRow.inscription_id) {
      const [existingInscriptions] = await pool.execute(
        'SELECT id, statut FROM inscriptions WHERE id = ? LIMIT 1',
        [paymentRow.inscription_id]
      );
      if (existingInscriptions.length > 0) {
        return res.json({
          success: true,
          message: 'Dossier déjà soumis.',
          status: toWorkflowStatus(existingInscriptions[0].statut),
          inscription_id: existingInscriptions[0].id,
          user_id: paymentRow.user_id || null,
        });
      }
    }

    connection = await pool.getConnection();
    await connection.beginTransaction();

    const profilePhotoPath = inscription.profilePhotoPath ? String(inscription.profilePhotoPath) : null;
    const photoPath = inscription.photoPath ? String(inscription.photoPath) : null;
    const certificatMedicalPath = inscription.certificatMedicalPath ? String(inscription.certificatMedicalPath) : null;
    const assurancePath = inscription.assurancePath ? String(inscription.assurancePath) : null;

    let userId = paymentRow.user_id || null;

    if (!userId) {
      const [existingUsers] = await connection.execute(
        'SELECT id, role, statut_membre FROM users WHERE LOWER(email) = ? LIMIT 1',
        [email]
      );

      if (existingUsers.length > 0) {
        const existingUser = existingUsers[0];
        if (existingUser.role !== 'membre') {
          await connection.rollback();
          return res.status(409).json({
            success: false,
            message: 'Cet email est déjà utilisé.',
          });
        }
        if (existingUser.statut_membre === 'ACTIF') {
          await connection.rollback();
          return res.status(409).json({
            success: false,
            message: 'Ce compte membre est déjà actif.',
          });
        }
        userId = existingUser.id;
        await connection.execute(
          `UPDATE users
           SET sexe = COALESCE(sexe, ?),
               date_of_birth = COALESCE(date_of_birth, ?),
               profile_photo_path = COALESCE(profile_photo_path, ?)
           WHERE id = ?`,
          [sexe, dateOfBirth, profilePhotoPath, userId]
        );
      } else {
        const [duplicateUsers] = await connection.execute(
          `SELECT id, email, telephone, cin
           FROM users
           WHERE telephone = ? OR cin = ?
           LIMIT 1`,
          [telephone, cin]
        );

        if (duplicateUsers.length > 0) {
          const duplicateUser = duplicateUsers[0];
          const duplicateField = String(duplicateUser.telephone ?? '') === String(telephone)
            ? 'telephone'
            : 'cin';

          await connection.rollback();
          return res.status(409).json({
            success: false,
            message: buildDuplicateMessage(duplicateField),
          });
        }

        const hashedPassword = await bcrypt.hash(password, 10);
        userId = generateId('user');
        await connection.execute(
          `INSERT INTO users (
            id, nom, prenom, sexe, email, password, role, telephone, cin, statut_membre, date_of_birth, profile_photo_path
          ) VALUES (?, ?, ?, ?, ?, ?, 'membre', ?, ?, 'EN_ATTENTE', ?, ?)`,
          [userId, nom, prenom, sexe, email, hashedPassword, telephone, cin, dateOfBirth, profilePhotoPath]
        );
      }
    }

    const inscriptionId = paymentRow.inscription_id || generateId('ins');
    const dateSoumission = formatDate(new Date());
    const hasPhoto = Boolean(inscription.photo);
    const hasCertificat = Boolean(inscription.certificatMedical);
    const hasAssurance = Boolean(inscription.assurance);
    const piecesManquantes = [];
    if (!hasCertificat) piecesManquantes.push('Certificat médical');
    if (!hasAssurance) piecesManquantes.push('Assurance');
    if (!hasPhoto) piecesManquantes.push('Photo');
    const statut = piecesManquantes.length > 0 ? 'en_attente_pieces' : 'en_attente_validation';

    if (paymentRow.inscription_id) {
      await connection.execute(
        `UPDATE inscriptions
         SET user_id = ?, nom = ?, prenom = ?, email = ?, telephone = ?, cin = ?,
             date_soumission = ?, statut = ?,
             certificat_medical = ?, assurance = ?, photo = ?,
             type_abonnement_demande = ?, methode_paiement = ?,
             photo_path = ?, certificat_medical_path = ?, assurance_path = ?
         WHERE id = ?`,
        [
          userId,
          nom,
          prenom,
          email,
          telephone,
          cin,
          dateSoumission,
          statut,
          hasCertificat ? 1 : 0,
          hasAssurance ? 1 : 0,
          hasPhoto ? 1 : 0,
          typeAbonnementDemande,
          'carte_bancaire',
          photoPath,
          certificatMedicalPath,
          assurancePath,
          inscriptionId,
        ]
      );
      await connection.execute('DELETE FROM inscription_pieces_manquantes WHERE inscription_id = ?', [inscriptionId]);
    } else {
      try {
        await connection.execute(
          `INSERT INTO inscriptions (
            id, user_id, nom, prenom, email, telephone, cin,
            date_soumission, statut,
            certificat_medical, assurance, photo,
            type_abonnement_demande, methode_paiement,
            photo_path, certificat_medical_path, assurance_path
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            inscriptionId,
            userId,
            nom,
            prenom,
            email,
            telephone,
            cin,
            dateSoumission,
            statut,
            hasCertificat ? 1 : 0,
            hasAssurance ? 1 : 0,
            hasPhoto ? 1 : 0,
            typeAbonnementDemande,
            'carte_bancaire',
            photoPath,
            certificatMedicalPath,
            assurancePath,
          ]
        );
      } catch (insertError) {
        if (String(insertError.message || '').toLowerCase().includes('unknown column')) {
          await connection.execute(
            `INSERT INTO inscriptions (
              id, user_id, nom, prenom, email, telephone, cin,
              date_soumission, statut,
              certificat_medical, assurance, photo,
              type_abonnement_demande, methode_paiement
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              inscriptionId,
              userId,
              nom,
              prenom,
              email,
              telephone,
              cin,
              dateSoumission,
              statut,
              hasCertificat ? 1 : 0,
              hasAssurance ? 1 : 0,
              hasPhoto ? 1 : 0,
              typeAbonnementDemande,
              'carte_bancaire',
            ]
          );
        } else {
          throw insertError;
        }
      }
    }

    for (const piece of piecesManquantes) {
      await connection.execute(
        'INSERT INTO inscription_pieces_manquantes (inscription_id, piece) VALUES (?, ?)',
        [inscriptionId, piece]
      );
    }

    const mergedDetails = {
      ...paymentDetails,
      paymee: {
        ...paymeeDetails,
        token: paymentToken,
        payment_status: true,
        transaction_id: req.body?.transaction_id || paymeeDetails.transaction_id || null,
        order_id: req.body?.order_id || paymeeDetails.order_id || null,
        amount: paidAmount || paymeeDetails.amount || requestedAmount || null,
        email,
      },
      workflow: {
        status: 'PENDING',
        user_id: userId,
        inscription_id: inscriptionId,
        submitted_at: new Date().toISOString(),
      },
    };

    const finalAmountCandidate = paidAmount || (Number.isFinite(requestedAmount) && requestedAmount > 0 ? requestedAmount : Number(paymentRow.montant || 0));
    const finalAmount = Number.isFinite(finalAmountCandidate) && finalAmountCandidate > 0
      ? Number(finalAmountCandidate.toFixed(3))
      : null;

    await connection.execute(
      `UPDATE paiements
       SET user_id = ?, inscription_id = ?, montant = COALESCE(?, montant), details_json = ?
       WHERE id = ?`,
      [userId, inscriptionId, finalAmount, JSON.stringify(mergedDetails), paymentRow.id]
    );

    await connection.commit();

    console.log('Inscription created:', {
      inscription_id: inscriptionId,
      user_id: userId,
      status: 'PENDING',
    });

    return res.status(201).json({
      success: true,
      message: 'Dossier soumis. En attente de validation admin.',
      status: 'PENDING',
      user_id: userId,
      inscription_id: inscriptionId,
    });
  } catch (error) {
    if (connection) {
      try {
        await connection.rollback();
      } catch {
        // Ignore rollback errors
      }
    }
    console.error('Erreur createInscriptionAfterPayment:', error);
    return res.status(500).json({
      success: false,
      message: 'Erreur serveur',
      error: error.message,
    });
  } finally {
    if (connection) {
      connection.release();
    }
  }
};

// Valider une inscription (admin)
const validateInscription = async (req, res) => {
  try {
    const { id } = req.params;

    const [inscriptions] = await pool.execute(
      'SELECT * FROM inscriptions WHERE id = ?',
      [id]
    );

    if (inscriptions.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Inscription non trouvée'
      });
    }

    const inscription = inscriptions[0];

    // Vérifier le certificat médical
    if (!inscription.certificat_medical) {
      await pool.execute(
        'UPDATE inscriptions SET statut = ?, pieces_manquantes = ? WHERE id = ?',
        ['en_attente_pieces', 'Certificat médical', id]
      );
      return res.status(400).json({
        success: false,
        message: 'Le certificat médical est obligatoire'
      });
    }

    // Valider l'inscription
    await pool.execute(
      'UPDATE inscriptions SET statut = ? WHERE id = ?',
      ['valide', id]
    );

    // Supprimer les pièces manquantes
    await pool.execute(
      'DELETE FROM inscription_pieces_manquantes WHERE inscription_id = ?',
      [id]
    );

    // Si demande d'abonnement d'un membre existant (user_id + type_abonnement_demande) : renouveler l'existant ou créer
    if (inscription.user_id && inscription.type_abonnement_demande) {
      const typeDemande = inscription.type_abonnement_demande;
      const tarifIdMap = { Mensuel: 'mensuel', Trimestriel: 'trimestriel', Annuel: 'annuel' };
      const tarif_id = tarifIdMap[typeDemande] || 'mensuel';
      const [tarifs] = await pool.execute('SELECT id, price FROM tarifs WHERE id = ?', [tarif_id]);
      const prix = tarifs[0] ? Number(tarifs[0].price) : 160;

      const [abonnementsExistants] = await pool.execute(
        "SELECT id, date_fin FROM abonnements WHERE user_id = ? AND statut = 'actif' AND date_fin >= CURDATE() ORDER BY date_fin DESC LIMIT 1",
        [inscription.user_id]
      );

      if (abonnementsExistants.length > 0) {
        const abo = abonnementsExistants[0];
        const nouvelleDateFin = calculateEndDate(abo.date_fin, typeDemande);
        await pool.execute(
          `UPDATE abonnements SET tarif_id = ?, type = ?, prix = ?, date_fin = ?, statut = 'actif' WHERE id = ?`,
          [tarif_id, typeDemande, prix, nouvelleDateFin, abo.id]
        );
      } else {
        const date_debut = formatDate(new Date());
        const date_fin = calculateEndDate(date_debut, typeDemande);
        const abId = generateId('ab');
        await pool.execute(
          `INSERT INTO abonnements (id, user_id, tarif_id, type, prix, date_debut, date_fin, statut)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'actif')`,
          [abId, inscription.user_id, tarif_id, typeDemande, prix, date_debut, date_fin]
        );
      }
    }

    res.json({
      success: true,
      message: 'Inscription validée avec succès'
    });
  } catch (error) {
    console.error('Erreur validateInscription:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur',
      error: error.message
    });
  }
};

// Rejeter une inscription (admin)
const rejectInscription = async (req, res) => {
  try {
    const { id } = req.params;
    const { raison } = req.body;

    await pool.execute(
      'UPDATE inscriptions SET statut = ? WHERE id = ?',
      ['rejete', id]
    );

    res.json({
      success: true,
      message: 'Inscription rejetée'
    });
  } catch (error) {
    console.error('Erreur rejectInscription:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur',
      error: error.message
    });
  }
};

module.exports = {
  getMyDocuments,
  getAllInscriptions,
  createInscription,
  createInscriptionAfterPayment,
  validateInscription,
  rejectInscription
};

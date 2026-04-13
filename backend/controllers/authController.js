const pool = require('../config/database');
const bcrypt = require('bcrypt');
const { generateToken } = require('../middleware/auth');
const { generateId } = require('../utils/helpers');
const { sendEmail } = require('../services/emailService');
const {
  RESET_CODE_TTL_MINUTES,
  RESEND_COOLDOWN_SECONDS,
  normalizeEmail,
  normalizeResetCode,
  createResetCode,
  createResetCodeWithCooldown,
  verifyResetCode: verifyResetCodeService,
  invalidateResetCodes,
} = require('../services/passwordResetService');

const PASSWORD_POLICY_REGEX = /^(?=.*[A-Za-z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/;
const CIN_POLICY_REGEX = /^(044|099|144|188)\d{5}$/;
const TELEPHONE_POLICY_REGEX = /^[9524]\d{7}$/;
const LOGIN_LOCK_BASE_MINUTES = 5;
const LOGIN_LOCK_MAX_MINUTES = 24 * 60;

const isStrongPassword = (password) => PASSWORD_POLICY_REGEX.test(String(password ?? ''));
const normalizeCin = (cin) => String(cin ?? '').replace(/\D/g, '');
const normalizeTelephone = (telephone) => String(telephone ?? '').replace(/\D/g, '');
const normalizeLoginEmail = (email) => String(email ?? '').trim().toLowerCase();
const normalizeRegisterEmail = (email) => String(email ?? '').trim().toLowerCase();
const normalizeSexe = (sexe) => {
  const value = String(sexe ?? '').trim().toLowerCase();
  if (!value) return null;
  if (value === 'homme' || value === 'femme') return value;
  return null;
};

const buildDuplicateMessage = (field) => {
  if (field === 'email') return 'Cet email est déjà utilisé';
  if (field === 'telephone') return 'Ce numéro de téléphone est déjà utilisé';
  if (field === 'cin') return 'Ce CIN est déjà utilisé';
  return 'Une donnée est déjà utilisée';
};

const findDuplicateUser = async ({ email, telephone, cin }, excludeUserId = null) => {
  const clauses = [];
  const params = [];

  if (email) {
    clauses.push('LOWER(email) = ?');
    params.push(normalizeRegisterEmail(email));
  }
  if (telephone) {
    clauses.push('telephone = ?');
    params.push(telephone);
  }
  if (cin) {
    clauses.push('cin = ?');
    params.push(cin);
  }

  if (clauses.length === 0) return null;

  let query = `SELECT id, email, telephone, cin FROM users WHERE (${clauses.join(' OR ')})`;
  if (excludeUserId) {
    query += ' AND id != ?';
    params.push(excludeUserId);
  }
  query += ' LIMIT 1';

  const [rows] = await pool.execute(query, params);
  if (rows.length === 0) return null;

  const row = rows[0];
  if (email && normalizeRegisterEmail(row.email) === normalizeRegisterEmail(email)) return 'email';
  if (telephone && String(row.telephone ?? '') === String(telephone)) return 'telephone';
  if (cin && String(row.cin ?? '') === String(cin)) return 'cin';
  return 'email';
};

const getLockMinutesForAttempts = (failedAttempts) => {
  if (failedAttempts < 5) return 0;
  const escalationStep = failedAttempts - 5;
  return Math.min(LOGIN_LOCK_BASE_MINUTES * (2 ** escalationStep), LOGIN_LOCK_MAX_MINUTES);
};

const getLoginAttemptState = async (email) => {
  const [rows] = await pool.execute(
    'SELECT failed_attempts, lock_until FROM auth_login_attempts WHERE email = ?',
    [email]
  );
  if (rows.length === 0) {
    return { failedAttempts: 0, lockUntil: null };
  }
  return {
    failedAttempts: Number(rows[0].failed_attempts ?? 0),
    lockUntil: rows[0].lock_until ? new Date(rows[0].lock_until) : null,
  };
};

const recordFailedLoginAttempt = async (email, currentFailedAttempts) => {
  const failedAttempts = Number(currentFailedAttempts ?? 0) + 1;
  const lockMinutes = getLockMinutesForAttempts(failedAttempts);
  const lockUntil = lockMinutes > 0
    ? new Date(Date.now() + lockMinutes * 60 * 1000)
    : null;

  await pool.execute(
    `INSERT INTO auth_login_attempts (email, failed_attempts, lock_until)
     VALUES (?, ?, ?)
     ON DUPLICATE KEY UPDATE
       failed_attempts = VALUES(failed_attempts),
       lock_until = VALUES(lock_until),
       updated_at = CURRENT_TIMESTAMP`,
    [email, failedAttempts, lockUntil]
  );

  return { failedAttempts, lockMinutes, lockUntil };
};

const resetLoginAttempts = async (email) => {
  await pool.execute('DELETE FROM auth_login_attempts WHERE email = ?', [email]);
};

const passwordPolicyMessage =
  'Le mot de passe doit contenir au minimum 8 caractères, avec au moins une lettre, un chiffre et un caractère spécial';

const buildResetCodeEmailHtml = (prenom, resetCode, ttlMinutes) => `
  <h2>🔐 Réinitialisation de mot de passe</h2>
  <p>Bonjour <strong>${prenom}</strong>,</p>
  <p>Vous avez demandé une réinitialisation de mot de passe.</p>
  <p style="margin-top: 20px;">Voici votre code de confirmation (valide ${ttlMinutes} minutes) :</p>
  <div style="background: #D4AF37; padding: 20px; border-radius: 8px; text-align: center; margin: 20px 0;">
    <h3 style="color: white; font-size: 32px; letter-spacing: 3px; margin: 0;">${resetCode}</h3>
  </div>
  <p style="color: #888; font-size: 12px;">⚠️ Ne partagez ce code avec personne.</p>
  <p>Si vous n'avez pas demandé cette réinitialisation, ignorez simplement cet email.</p>
`;

// Login
const login = async (req, res) => {
  try {
    const { email, password } = req.body;
    const normalizedEmail = normalizeLoginEmail(email);

    if (!normalizedEmail || !password) {
      return res.status(400).json({
        success: false,
        message: 'Email et mot de passe requis'
      });
    }

    const attemptState = await getLoginAttemptState(normalizedEmail);
    if (attemptState.lockUntil && attemptState.lockUntil > new Date()) {
      const retryAfterSeconds = Math.max(1, Math.ceil((attemptState.lockUntil.getTime() - Date.now()) / 1000));
      return res.status(429).json({
        success: false,
        message: 'Compte temporairement verrouillé après plusieurs échecs. Réessayez plus tard.',
        retryAfterSeconds,
      });
    }

    // Chercher l'utilisateur
    const [users] = await pool.execute(
      'SELECT * FROM users WHERE email = ?',
      [normalizedEmail]
    );

    if (users.length === 0) {
      const failed = await recordFailedLoginAttempt(normalizedEmail, attemptState.failedAttempts);
      if (failed.lockMinutes > 0) {
        return res.status(429).json({
          success: false,
          message: `Trop de tentatives. Compte verrouillé pendant ${failed.lockMinutes} minute(s).`,
          retryAfterSeconds: failed.lockMinutes * 60,
        });
      }
      return res.status(401).json({
        success: false,
        message: 'Email ou mot de passe incorrect'
      });
    }

    const user = users[0];
    const storedPassword = user.password;
    if (!storedPassword || typeof storedPassword !== 'string') {
      return res.status(401).json({
        success: false,
        message: 'Email ou mot de passe incorrect'
      });
    }

    // Vérifier le mot de passe (bcrypt peut lever si le hash est invalide)
    let isValidPassword = false;
    try {
      isValidPassword = await bcrypt.compare(String(password), storedPassword);
    } catch (err) {
      console.error('Erreur bcrypt compare:', err.message);
      const failed = await recordFailedLoginAttempt(normalizedEmail, attemptState.failedAttempts);
      if (failed.lockMinutes > 0) {
        return res.status(429).json({
          success: false,
          message: `Trop de tentatives. Compte verrouillé pendant ${failed.lockMinutes} minute(s).`,
          retryAfterSeconds: failed.lockMinutes * 60,
        });
      }
      return res.status(401).json({
        success: false,
        message: 'Email ou mot de passe incorrect'
      });
    }
    if (!isValidPassword) {
      const failed = await recordFailedLoginAttempt(normalizedEmail, attemptState.failedAttempts);
      if (failed.lockMinutes > 0) {
        return res.status(429).json({
          success: false,
          message: `Trop de tentatives. Compte verrouillé pendant ${failed.lockMinutes} minute(s).`,
          retryAfterSeconds: failed.lockMinutes * 60,
        });
      }
      return res.status(401).json({
        success: false,
        message: 'Email ou mot de passe incorrect'
      });
    }

    await resetLoginAttempts(normalizedEmail);

    // Générer le token
    const token = generateToken({
      id: user.id,
      email: user.email,
      role: user.role
    });

    // Réponse utilisateur sans mot de passe, champs JSON-sérialisables uniquement
    const userWithoutPassword = {
      id: user.id,
      nom: user.nom,
      prenom: user.prenom,
      sexe: user.sexe ?? null,
      email: user.email,
      role: user.role,
      telephone: user.telephone ?? null,
      cin: user.cin ?? null,
      statut_membre: user.statut_membre ?? null,
      numero_membre: user.numero_membre ?? null,
      date_of_birth: user.date_of_birth ?? null,
      profile_photo_path: user.profile_photo_path ?? null,
      created_at: user.created_at ? String(user.created_at) : null,
      updated_at: user.updated_at ? String(user.updated_at) : null
    };

    res.json({
      success: true,
      message: 'Connexion réussie',
      token,
      user: userWithoutPassword
    });
  } catch (error) {
    console.error('Erreur login:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur lors de la connexion',
      error: error.message
    });
  }
};

// Inscription (créer un compte membre) - public
const register = async (req, res) => {
  try {
    const { nom, prenom, sexe, email, password, telephone, cin, dateOfBirth, profilePhotoPath } = req.body;
    const normalizedEmail = normalizeRegisterEmail(email);
    const normalizedCin = normalizeCin(cin);
    const normalizedTelephone = normalizeTelephone(telephone);
    const normalizedSexe = normalizeSexe(sexe);

    if (!nom || !prenom || !normalizedEmail || !password) {
      return res.status(400).json({
        success: false,
        message: 'Nom, prénom, email et mot de passe requis'
      });
    }

    if (!normalizedCin) {
      return res.status(400).json({
        success: false,
        message: 'Le CIN est obligatoire'
      });
    }

    if (!normalizedTelephone) {
      return res.status(400).json({
        success: false,
        message: 'Le numéro de téléphone est obligatoire'
      });
    }

    if (!TELEPHONE_POLICY_REGEX.test(normalizedTelephone)) {
      return res.status(400).json({
        success: false,
        message: 'Téléphone invalide: 8 chiffres obligatoires, commençant par 9, 5, 2 ou 4'
      });
    }

    if (!CIN_POLICY_REGEX.test(normalizedCin)) {
      return res.status(400).json({
        success: false,
        message: 'CIN invalide: 8 chiffres obligatoires, commençant par 099, 188, 144 ou 044'
      });
    }

    if (!isStrongPassword(password)) {
      return res.status(400).json({
        success: false,
        message: passwordPolicyMessage
      });
    }

    if (sexe != null && String(sexe).trim() !== '' && !normalizedSexe) {
      return res.status(400).json({
        success: false,
        message: 'Sexe invalide (valeurs acceptées: homme ou femme)'
      });
    }

    // Vérifier l'âge (>=18)
    if (dateOfBirth) {
      const birthDate = new Date(dateOfBirth);
      const today = new Date();
      let age = today.getFullYear() - birthDate.getFullYear();
      const monthDiff = today.getMonth() - birthDate.getMonth();
      if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) {
        age--;
      }
      if (age < 18) {
        return res.status(400).json({
          success: false,
          message: 'Vous devez avoir au moins 18 ans pour vous inscrire'
        });
      }
    }

    const duplicateField = await findDuplicateUser({ email: normalizedEmail, telephone: normalizedTelephone, cin: normalizedCin });
    if (duplicateField) {
      return res.status(400).json({
        success: false,
        message: buildDuplicateMessage(duplicateField)
      });
    }

    const userId = generateId('user');
    const hashedPassword = await bcrypt.hash(String(password), 10);

    // Insérer les champs de base
    await pool.execute(
      `INSERT INTO users (id, nom, prenom, email, password, role, telephone, cin, statut_membre)
       VALUES (?, ?, ?, ?, ?, 'membre', ?, ?, 'EN_ATTENTE')`,
      [userId, nom, prenom, normalizedEmail, hashedPassword, normalizedTelephone, normalizedCin]
    );

    // Essayer de mettre à jour les champs optionnels (si les colonnes existent)
    if (dateOfBirth || profilePhotoPath || normalizedSexe) {
      try {
        const updateFields = [];
        const updateValues = [];
        
        if (dateOfBirth) {
          updateFields.push('date_of_birth = ?');
          updateValues.push(dateOfBirth);
        }
        if (profilePhotoPath) {
          updateFields.push('profile_photo_path = ?');
          updateValues.push(profilePhotoPath);
        }
        if (normalizedSexe) {
          updateFields.push('sexe = ?');
          updateValues.push(normalizedSexe);
        }
        
        if (updateFields.length > 0) {
          updateValues.push(userId);
          await pool.execute(
            `UPDATE users SET ${updateFields.join(', ')} WHERE id = ?`,
            updateValues
          );
        }
      } catch (err) {
        // Colonnes optionnelles n'existent pas encore, continuer sans erreur
        console.warn('Colonnes optionnelles non disponibles:', err.message);
      }
    }

    const token = generateToken({
      id: userId,
      email: normalizedEmail,
      role: 'membre'
    });

    res.status(201).json({
      success: true,
      message: 'Compte créé avec succès',
      token,
      user: {
        id: userId,
        nom,
        prenom,
        sexe: normalizedSexe,
        email: normalizedEmail,
        role: 'membre',
        statut_membre: 'EN_ATTENTE',
        numero_membre: null,
        telephone: normalizedTelephone,
        cin: normalizedCin,
        date_of_birth: dateOfBirth || null,
        profile_photo_path: profilePhotoPath || null
      }
    });
  } catch (error) {
    console.error('Erreur register:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur',
      error: error.message
    });
  }
};

// Obtenir l'utilisateur actuel
const getMe = async (req, res) => {
  try {
    const [users] = await pool.execute(
      'SELECT id, nom, prenom, sexe, email, role, telephone, cin, statut_membre, numero_membre, created_at FROM users WHERE id = ?',
      [req.user.id]
    );

    if (users.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Utilisateur non trouvé'
      });
    }

    const user = users[0];
    
    // Vérifier si les colonnes date_of_birth et profile_photo_path existent et les ajouter si disponibles
    try {
      const [userWithExtendedFields] = await pool.execute(
        'SELECT date_of_birth, profile_photo_path FROM users WHERE id = ?',
        [req.user.id]
      );
      if (userWithExtendedFields.length > 0) {
        user.date_of_birth = userWithExtendedFields[0].date_of_birth ?? null;
        user.profile_photo_path = userWithExtendedFields[0].profile_photo_path ?? null;
      }
    } catch (err) {
      // Colonnes n'existent pas encore, continuer sans elles
      user.date_of_birth = null;
      user.profile_photo_path = null;
    }

    res.json({
      success: true,
      user
    });
  } catch (error) {
    console.error('Erreur getMe:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur',
      error: error.message
    });
  }
};

// 🆕 Demander un code pour réinitialiser le mot de passe
const forgotPassword = async (req, res) => {
  try {
    const { email } = req.body;
    const normalizedEmail = normalizeEmail(email);

    if (!normalizedEmail) {
      return res.status(400).json({
        success: false,
        message: 'Email requis'
      });
    }

    // Vérifier que l'utilisateur existe
    const [users] = await pool.execute(
      'SELECT id, nom, prenom FROM users WHERE email = ?',
      [normalizedEmail]
    );

    if (users.length === 0) {
      // Ne pas révéler que l'email n'existe pas (sécurité)
      return res.json({
        success: true,
        message: 'Si cet email existe, un code a été envoyé'
      });
    }

    const user = users[0];

    const { code: resetCode, ttlMinutes } = await createResetCode(normalizedEmail);

    const emailHtml = buildResetCodeEmailHtml(user.prenom, resetCode, ttlMinutes);

    const sendResult = await sendEmail(
      normalizedEmail,
      '🔐 Réinitialisation de mot de passe - FitZone',
      emailHtml
    );

    if (!sendResult.ok) {
      console.error('Erreur envoi email forgotPassword:', sendResult.error);
      return res.status(500).json({
        success: false,
        message: 'Impossible d\'envoyer l\'email pour le moment'
      });
    }

    res.json({
      success: true,
      message: 'Code envoyé à votre email'
    });
  } catch (error) {
    console.error('Erreur forgotPassword:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur'
    });
  }
};

const resendResetCode = async (req, res) => {
  try {
    const { email } = req.body;
    const normalizedEmail = normalizeEmail(email);

    if (!normalizedEmail) {
      return res.status(400).json({
        success: false,
        message: 'Email requis'
      });
    }

    const [users] = await pool.execute(
      'SELECT id, prenom FROM users WHERE email = ?',
      [normalizedEmail]
    );

    if (users.length === 0) {
      return res.json({
        success: true,
        message: 'Si cet email existe, un code a été envoyé',
        cooldownSeconds: RESEND_COOLDOWN_SECONDS,
      });
    }

    const creationResult = await createResetCodeWithCooldown(normalizedEmail);

    if (!creationResult.success) {
      return res.status(429).json({
        success: false,
        message: `Veuillez réessayer dans ${creationResult.cooldownRemainingSeconds} secondes`,
        cooldownRemainingSeconds: creationResult.cooldownRemainingSeconds,
      });
    }

    const emailHtml = buildResetCodeEmailHtml(
      users[0].prenom,
      creationResult.code,
      creationResult.ttlMinutes
    );

    const sendResult = await sendEmail(
      normalizedEmail,
      '🔁 Nouveau code de réinitialisation - FitZone',
      emailHtml
    );

    if (!sendResult.ok) {
      console.error('Erreur envoi email resendResetCode:', sendResult.error);
      return res.status(500).json({
        success: false,
        message: 'Impossible d\'envoyer l\'email pour le moment'
      });
    }

    return res.json({
      success: true,
      message: 'Nouveau code envoyé à votre email',
      ttlMinutes: creationResult.ttlMinutes,
      cooldownSeconds: RESEND_COOLDOWN_SECONDS,
    });
  } catch (error) {
    console.error('Erreur resendResetCode:', error);
    return res.status(500).json({
      success: false,
      message: 'Erreur serveur'
    });
  }
};

// Vérifier le code de réinitialisation avant d'autoriser l'étape mot de passe
const verifyResetCode = async (req, res) => {
  try {
    const { email, resetCode } = req.body;
    const normalizedEmail = normalizeEmail(email);
    const normalizedCode = normalizeResetCode(resetCode);

    if (!normalizedEmail || !normalizedCode) {
      return res.status(400).json({
        success: false,
        message: 'Email et code requis'
      });
    }

    if (!/^\d{6}$/.test(normalizedCode)) {
      return res.status(400).json({
        success: false,
        message: 'Code incorrect'
      });
    }

    const verification = await verifyResetCodeService(normalizedEmail, normalizedCode);

    if (!verification.valid) {
      return res.status(400).json({
        success: false,
        message: verification.reason === 'expired' ? 'Code expiré' : 'Code incorrect'
      });
    }

    return res.json({
      success: true,
      message: 'Code valide'
    });
  } catch (error) {
    console.error('Erreur verifyResetCode:', error);
    return res.status(500).json({
      success: false,
      message: 'Erreur serveur'
    });
  }
};

// 🆕 Vérifier le code et réinitialiser le mot de passe
const resetPassword = async (req, res) => {
  try {
    const { email, resetCode, newPassword } = req.body;
    const normalizedEmail = normalizeEmail(email);
    const normalizedCode = normalizeResetCode(resetCode);

    if (!normalizedEmail || !resetCode || !newPassword) {
      return res.status(400).json({
        success: false,
        message: 'Email, code et nouveau mot de passe requis'
      });
    }

    // Valider que le code est exactement 6 chiffres
    if (!/^\d{6}$/.test(normalizedCode)) {
      return res.status(400).json({
        success: false,
        message: 'Code incorrect'
      });
    }

    if (!isStrongPassword(newPassword)) {
      return res.status(400).json({
        success: false,
        message: passwordPolicyMessage
      });
    }

    // Chercher l'utilisateur
    const [users] = await pool.execute(
      'SELECT id, nom, prenom FROM users WHERE email = ?',
      [normalizedEmail]
    );

    if (users.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Utilisateur non trouvé'
      });
    }

    const userId = users[0].id;

    const verification = await verifyResetCodeService(normalizedEmail, normalizedCode);
    if (!verification.valid) {
      return res.status(400).json({
        success: false,
        message: verification.reason === 'expired' ? 'Code expiré' : 'Code incorrect'
      });
    }

    // Hash le nouveau mot de passe
    const hashedPassword = await bcrypt.hash(String(newPassword), 10);

    // Mettre à jour le mot de passe
    await pool.execute(
      'UPDATE users SET password = ? WHERE id = ?',
      [hashedPassword, userId]
    );

    // Supprimer tous les codes utilisés pour cet email
    await invalidateResetCodes(normalizedEmail);

    // Envoyer email de confirmation
    const confirmHtml = `
      <h2>✅ Mot de passe réinitialisé</h2>
      <p>Bonjour <strong>${users[0].prenom}</strong>,</p>
      <p>Votre mot de passe a été réinitialisé avec succès.</p>
      <p>Vous pouvez maintenant vous connecter avec votre nouveau mot de passe.</p>
      <p style="color: #888; font-size: 12px; margin-top: 30px;">
        ⚠️ Si vous n'avez pas effectué cette action, veuillez nous contacter immédiatement.
      </p>
    `;
    
    const sendResult = await sendEmail(
      normalizedEmail,
      '✅ Mot de passe réinitialisé - FitZone',
      confirmHtml
    );

    if (!sendResult.ok) {
      console.error('Erreur envoi email resetPassword:', sendResult.error);
      return res.status(500).json({
        success: false,
        message: 'Mot de passe mis à jour, mais email de confirmation non envoyé'
      });
    }

    res.json({
      success: true,
      message: 'Mot de passe réinitialisé avec succès'
    });
  } catch (error) {
    console.error('Erreur resetPassword:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur'
    });
  }
};

module.exports = {
  login,
  register,
  getMe,
  forgotPassword,
  resendResetCode,
  verifyResetCode,
  resetPassword
};

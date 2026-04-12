const pool = require('../config/database');
const crypto = require('crypto');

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

function normalizePaymeePaymentStatus(rawStatus) {
  if (typeof rawStatus === 'boolean') return rawStatus;
  if (typeof rawStatus === 'number') {
    if (rawStatus === 1) return true;
    if (rawStatus === 0) return false;
    return null;
  }

  const normalized = String(rawStatus ?? '').trim().toLowerCase();
  if (['1', 'true', 'success', 'paid'].includes(normalized)) return true;
  if (['0', 'false', 'failed', 'cancelled', 'canceled'].includes(normalized)) return false;
  return null;
}

function buildPaymeeChecksum(token, paymentStatus, apiToken) {
  const statusBit = paymentStatus ? '1' : '0';
  return crypto
    .createHash('md5')
    .update(`${token}${statusBit}${apiToken}`)
    .digest('hex');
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

const createPaymeePayment = async (req, res) => {
  try {
    console.log('createPaymeePayment req.body:', req.body);

    const amountRaw = req.body?.amount;
    const emailRaw = req.body?.email;
    if (
      typeof amountRaw !== 'number' ||
      !Number.isFinite(amountRaw) ||
      amountRaw <= 0 ||
      typeof emailRaw !== 'string' ||
      !emailRaw.trim()
    ) {
      return res.status(400).json({ error: 'Missing fields' });
    }

    const apiKey = String(process.env.PAYMEE_API_KEY || process.env.PAYMEE_TOKEN || '').trim();
    const baseUrl = process.env.PAYMEE_BASE_URL || 'https://sandbox.paymee.tn/api';
    const endpoint = process.env.PAYMEE_CREATE_URL || `${String(baseUrl).replace(/\/+$/, '')}/v2/payments/create`;
    const originFromRequest = String(req.headers.origin || '').trim();

    // Public ngrok URL used for Paymee redirects (frontend and backend if same host).
    const configuredBaseUrl = String(process.env.BASE_URL || '').trim().replace(/\/+$/, '');
    const publicBaseUrl = String(
      configuredBaseUrl ||
      process.env.PAYMEE_PUBLIC_BASE_URL ||
      process.env.FRONTEND_URL ||
      originFromRequest ||
      ''
    ).replace(/\/+$/, '');
    const backendPublicBaseUrl = String(
      process.env.BACKEND_PUBLIC_URL ||
      process.env.PAYMEE_BACKEND_BASE_URL ||
      configuredBaseUrl ||
      ''
    ).replace(/\/+$/, '');

    let successUrl = String(req.body?.return_url || req.body?.successUrl || req.body?.success_url || process.env.PAYMEE_SUCCESS_URL || `${publicBaseUrl}/payment-success`);
    let cancelUrl = String(req.body?.cancel_url || req.body?.failUrl || process.env.PAYMEE_CANCEL_URL || `${publicBaseUrl}/payment-fail`);
    let webhookUrl = String(
      req.body?.webhook_url ||
      req.body?.webhookUrl ||
      process.env.WEBHOOK_URL ||
      process.env.PAYMEE_WEBHOOK_URL ||
      (backendPublicBaseUrl
        ? `${backendPublicBaseUrl}/api/paiements/webhook`
        : `${publicBaseUrl}/api/paiements/webhook`)
    );

    if (!apiKey) {
      return res.status(500).json({
        success: false,
        message: 'Configuration Paymee manquante dans le backend.',
      });
    }

    const isAllowedReturnUrl = (url) => {
      const raw = String(url || '').trim();
      return /^https:\/\//i.test(raw);
    };

    const normalizePaymeeUrl = (url, fallbackPath) => {
      const raw = String(url || '').trim();
      if (/^https:\/\//i.test(raw)) return raw;
      // Force an HTTPS fallback base to satisfy Paymee callback URL requirements.
      const fallbackBase = String(
        process.env.PAYMEE_HTTPS_FALLBACK_BASE_URL ||
        process.env.BASE_URL ||
        'https://MY_NGROK_URL'
      ).replace(/\/+$/, '');
      if (!/^https:\/\//i.test(fallbackBase)) return '';
      return `${fallbackBase}${fallbackPath}`;
    };

    successUrl = normalizePaymeeUrl(successUrl, '/payment-success');
    cancelUrl = normalizePaymeeUrl(cancelUrl, '/payment-fail');
    webhookUrl = normalizePaymeeUrl(webhookUrl, '/api/paiements/webhook');

    if (!isAllowedReturnUrl(successUrl) || !isAllowedReturnUrl(cancelUrl) || !isAllowedReturnUrl(webhookUrl)) {
      return res.status(400).json({
        success: false,
        message: 'URLs Paymee invalides. Utilisez des URLs HTTPS valides.',
      });
    }

    const firstName = String(req.body?.first_name || req.body?.prenom || 'FITZONE').trim() || 'FITZONE';
    const lastName = String(req.body?.last_name || req.body?.nom || 'Client').trim() || 'Client';
    const email = emailRaw.trim();
    const phoneRaw = String(req.body?.phone || req.body?.telephone || '').trim() || '11111111';
    const phoneDigits = phoneRaw.replace(/\D/g, '');
    const phone = phoneDigits.length === 8 ? `+216${phoneDigits}` : phoneRaw;
    const note = String(req.body?.note || 'abonnement salle').trim() || 'abonnement salle';
    const orderId = String(req.body?.order_id || req.body?.orderId || `fitzone-${Date.now()}`);

    const amountInTND = amountRaw;

    const amountPaymeeTND = Number(amountInTND.toFixed(3));

    const payload = {
      amount: amountPaymeeTND,
      note,
      first_name: firstName,
      last_name: lastName,
      email,
      phone,
      return_url: successUrl,
      cancel_url: cancelUrl,
      webhook_url: webhookUrl,
      order_id: orderId,
    };

    console.log('Paymee create-payment payload:', payload);

    const allowInsecureTls =
      String(process.env.PAYMEE_ALLOW_INSECURE_TLS || '').toLowerCase() === 'true' ||
      /sandbox\.paymee\.tn/i.test(endpoint);
    const previousTls = process.env.NODE_TLS_REJECT_UNAUTHORIZED;

    let response;
    try {
      if (allowInsecureTls) {
        process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
      }
      response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Token ${apiKey}`,
        },
        body: JSON.stringify(payload),
      });
    } finally {
      if (allowInsecureTls) {
        if (typeof previousTls === 'undefined') {
          delete process.env.NODE_TLS_REJECT_UNAUTHORIZED;
        } else {
          process.env.NODE_TLS_REJECT_UNAUTHORIZED = previousTls;
        }
      }
    }

    const data = await response.json().catch(() => ({}));
    console.log('Paymee create-payment response status/data:', response.status, data);

    if (!response.ok) {
      return res.status(response.status).json({
        success: false,
        message: data?.message || 'Erreur lors de la création du paiement Paymee.',
        details: data,
      });
    }

    if (data?.status === false) {
      return res.status(400).json({
        success: false,
        message: data?.message || 'Paymee a refusé la création du paiement.',
        details: data,
      });
    }

    const paymentUrl =
      data?.payment_url ||
      data?.paymentUrl ||
      data?.url ||
      data?.data?.payment_url ||
      data?.data?.paymentUrl ||
      null;
    const paymeeToken = data?.data?.token || data?.token || null;
    const providerOrderId = data?.data?.order_id || data?.order_id || orderId;

    if (!paymentUrl) {
      return res.status(500).json({
        success: false,
        message: 'payment_url introuvable dans la réponse Paymee.',
        details: data,
      });
    }

    return res.json({
      success: true,
      payment_url: paymentUrl,
      paymee_token: paymeeToken,
      order_id: providerOrderId,
      amount_tnd: amountInTND,
      amount_paymee_tnd: amountPaymeeTND,
      return_url: successUrl,
      cancel_url: cancelUrl,
    });
  } catch (error) {
    console.error('Erreur createPaymeePayment:', error);
    return res.status(500).json({
      success: false,
      message: 'Erreur serveur lors de la création du paiement Paymee.',
      error: error.message,
    });
  }
};

const handlePaymeeWebhook = async (req, res) => {
  try {
    console.log('Webhook received:', req.body);

    const token = String(req.body?.token || '').trim();
    const checkSum = String(req.body?.check_sum || '').trim().toLowerCase();
    const paymentStatus = normalizePaymeePaymentStatus(req.body?.payment_status);

    if (!token || !checkSum || paymentStatus === null) {
      return res.status(400).json({
        success: false,
        message: 'Missing webhook fields',
      });
    }

    const apiToken = String(process.env.PAYMEE_API_KEY || process.env.PAYMEE_TOKEN || '').trim();
    if (!apiToken) {
      return res.status(500).json({
        success: false,
        message: 'Configuration Paymee manquante dans le backend.',
      });
    }

    const expectedCheckSum = buildPaymeeChecksum(token, paymentStatus, apiToken);
    if (expectedCheckSum !== checkSum) {
      return res.status(400).json({
        success: false,
        message: 'Invalid check_sum',
      });
    }

    const email = String(req.body?.email || '').trim();
    const amountCandidate = Number(req.body?.amount);
    const amount = Number.isFinite(amountCandidate) && amountCandidate > 0
      ? Number(amountCandidate.toFixed(3))
      : null;
    const firstName = String(req.body?.first_name || '').trim();
    const lastName = String(req.body?.last_name || '').trim();
    const titulaire = [firstName, lastName].filter(Boolean).join(' ') || null;
    const note = String(req.body?.note || '').trim() || null;

    let userId = null;
    if (email) {
      const [users] = await pool.execute('SELECT id FROM users WHERE email = ? LIMIT 1', [email]);
      if (users && users.length > 0) {
        userId = users[0].id;
      }
    }

    let alreadyProcessed = false;
    try {
      const [existing] = await pool.execute(
        `SELECT id
         FROM paiements
         WHERE JSON_UNQUOTE(JSON_EXTRACT(details_json, '$.paymee.token')) = ?
         LIMIT 1`,
        [token]
      );
      alreadyProcessed = Array.isArray(existing) && existing.length > 0;
    } catch (queryError) {
      console.warn('Webhook Paymee: idempotency check skipped:', queryError.message);
    }

    if (!alreadyProcessed) {
      const detailsJson = {
        paymee: {
          status: paymentStatus ? 'SUCCESS' : 'FAILED',
          token,
          check_sum: checkSum,
          payment_status: paymentStatus,
          order_id: req.body?.order_id || null,
          transaction_id: req.body?.transaction_id || null,
          received_amount: req.body?.received_amount || null,
          cost: req.body?.cost || null,
        },
        webhook_received_at: new Date().toISOString(),
        raw: req.body,
      };

      await pool.execute(
        `INSERT INTO paiements (user_id, inscription_id, methode, montant, titulaire, note, details_json)
         VALUES (?, NULL, 'carte_bancaire', ?, ?, ?, ?)`,
        [userId, amount, titulaire, note, JSON.stringify(detailsJson)]
      );
    }

    return res.status(200).json({
      success: true,
      message: alreadyProcessed ? 'Webhook déjà traité' : 'Webhook traité',
      payment_status: paymentStatus,
    });
  } catch (error) {
    console.error('Erreur handlePaymeeWebhook:', error);
    return res.status(500).json({
      success: false,
      message: 'Erreur serveur lors du traitement du webhook Paymee.',
      error: error.message,
    });
  }
};

module.exports = { createPaiement, validerCarte, createPaymeePayment, handlePaymeeWebhook };

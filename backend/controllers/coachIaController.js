const pool = require('../config/database');
const gemini = require('../utils/gemini');

const ELIGIBLE_TYPES = ['Trimestriel', 'Annuel'];

function isEligibleForCoachIa(type) {
  if (!type) return false;
  const t = String(type).toLowerCase();
  return t === 'trimestriel' || t === 'annuel';
}

/** Vérifier l'éligibilité (abonnement actif Trimestriel ou Annuel) */
const checkEligibility = async (req, res) => {
  try {
    const userId = req.user?.id;
    if (!userId || req.user.role !== 'membre') {
      return res.status(403).json({ success: false, eligible: false, message: 'Réservé aux membres.' });
    }

    const [rows] = await pool.execute(
      `SELECT a.type FROM abonnements a
       WHERE a.user_id = ? AND a.statut = 'actif'
       ORDER BY a.date_fin DESC LIMIT 1`,
      [userId]
    );
    const type = rows[0]?.type || null;
    const eligible = isEligibleForCoachIa(type);

    res.json({
      success: true,
      eligible,
      typeAbonnement: type,
      message: eligible ? null : 'Le Coach IA est réservé aux abonnements Trimestriel et Annuel.',
    });
  } catch (err) {
    console.error('Erreur checkEligibility:', err);
    res.status(500).json({ success: false, eligible: false, message: 'Erreur serveur.' });
  }
};

/** Générer programme + régime + conseils compléments via IA ou démo */
const genererProgramme = async (req, res) => {
  try {
    const userId = req.user?.id;
    if (!userId || req.user.role !== 'membre') {
      return res.status(403).json({ success: false, message: 'Réservé aux membres.' });
    }

    const [abos] = await pool.execute(
      `SELECT a.type FROM abonnements a
       WHERE a.user_id = ? AND a.statut = 'actif'
       ORDER BY a.date_fin DESC LIMIT 1`,
      [userId]
    );
    if (abos.length === 0 || !isEligibleForCoachIa(abos[0].type)) {
      return res.status(403).json({
        success: false,
        message: 'Le Coach IA est réservé aux abonnements Trimestriel et Annuel.',
      });
    }

    const { poids, taille, objectifs, problemesSante, sexe, age } = req.body || {};
    const poidsNum = poids != null ? Number(poids) : null;
    const tailleNum = taille != null ? Number(taille) : null;
    const objectifsStr = objectifs ? String(objectifs).trim() : '';
    const problemesSanteStr = problemesSante ? String(problemesSante).trim() : '';
    const sexeStr = sexe ? String(sexe).trim() : '';
    const ageNum = age != null ? Number(age) : null;

    if (!objectifsStr) {
      return res.status(400).json({ success: false, message: 'Les objectifs sont requis.' });
    }

    const geminiKey = process.env.GEMINI_API_KEY;
    let programme = '';
    let regime = '';
    let complements = '';

    if (geminiKey) {
      const systemInstruction = 'Tu réponds uniquement en JSON valide avec les clés programme, regime, complements. Pas de markdown.';
      const userPrompt = `Tu es un coach sportif et nutritionniste. À partir des infos suivantes, réponds en JSON avec "programme", "regime", "complements".
- Poids: ${poidsNum ?? 'non renseigné'} kg, Taille: ${tailleNum ?? 'non renseigné'} cm, Sexe: ${sexeStr || '?'}, Âge: ${ageNum ?? '?'}
- Objectifs: ${objectifsStr}
- Problèmes de santé: ${problemesSanteStr || 'aucun'}

programme = programme d'entraînement hebdomadaire adapté (jours, exercices, séries). regime = conseils alimentaires et exemples de repas. complements = conseils compléments (ou "Aucun complément particulier" si pas pertinent). Réponds uniquement le JSON.`;

      const result = await gemini.generate(systemInstruction, userPrompt);
      if (!result.ok) {
        return res.status(502).json({
          success: false,
          message: 'Service IA temporairement indisponible.',
        });
      }
      const content = result.text.replace(/^```json?\s*|\s*```$/g, '').trim();
      try {
        const parsed = JSON.parse(content);
        programme = parsed.programme ?? '';
        regime = parsed.regime ?? '';
        complements = parsed.complements ?? '';
      } catch (e) {
        programme = content;
        regime = '';
        complements = '';
      }
    } else {
      programme = `Programme type (personnalisé avec l'IA en production)\n\nLun: Full body – échauffement 10 min, squat 3x12, développé couché 3x10, rowing 3x12, gainage 2x30 s.\nMar: Repos ou marche 30 min.\nMer: Haut du corps – tractions/poulie 3x10, développé militaire 3x10, curl 2x12, extensions triceps 2x12.\nJeu: Repos.\nVen: Jambes + cardio – squat 4x10, fentes 3x10, leg curl 3x12, 15 min vélo.\nSam: Full body léger ou cours collectif.\nDim: Repos.\n\nAdapte les charges à ton niveau. En cas de problème de santé (${problemesSanteStr || 'aucun'}), respecte les contre-indications et demande avis médical.`;
      regime = `Conseils alimentaires (exemple)\n\n- Petit-déjeuner: œufs, flocons d'avoine, fruit, thé/café.\n- Déjeuner: viande blanche ou poisson, légumes, féculents (riz, patate), salade.\n- Collation: yaourt, fruit, ou poignée d'amandes.\n- Dîner: protéines, légumes verts, portion modérée de féculents selon objectifs (${objectifsStr}).\n- Hydratation: 1,5 à 2 L d'eau par jour.\n\nÉviter les régimes trop restrictifs. Pour des objectifs spécifiques (perte de poids, prise de masse), ajuster les portions avec un professionnel.`;
      complements = `Compléments: pour ton cas (objectifs: ${objectifsStr}, problèmes de santé: ${problemesSanteStr || 'aucun'}), une alimentation variée et un programme structuré suffisent souvent. Si carence avérée (fer, vitamine D, etc.), un médecin pourra te prescrire des compléments adaptés. Éviter l'automédication en compléments.`;
    }

    res.json({
      success: true,
      programme,
      regime,
      complements,
    });
  } catch (err) {
    console.error('Erreur genererProgramme:', err);
    res.status(500).json({
      success: false,
      message: err.message || 'Erreur serveur.',
    });
  }
};

/** Chat conversationnel avec le coach IA */
const chat = async (req, res) => {
  try {
    const userId = req.user?.id;
    if (!userId || req.user.role !== 'membre') {
      return res.status(403).json({ success: false, message: 'Réservé aux membres.' });
    }

    const [abos] = await pool.execute(
      `SELECT a.type FROM abonnements a
       WHERE a.user_id = ? AND a.statut = 'actif'
       ORDER BY a.date_fin DESC LIMIT 1`,
      [userId]
    );
    if (abos.length === 0 || !isEligibleForCoachIa(abos[0].type)) {
      return res.status(403).json({
        success: false,
        message: 'Le Coach IA est réservé aux abonnements Trimestriel et Annuel.',
      });
    }

    const { messages, profil } = req.body || {};
    const msgList = Array.isArray(messages) ? messages.filter(m => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string') : [];
    if (msgList.length === 0) {
      return res.status(400).json({ success: false, message: 'Aucun message.' });
    }

    const geminiKey = process.env.GEMINI_API_KEY;
    let reply = '';

    const systemContent = `Tu es un coach sportif et nutritionniste bienveillant et professionnel. Tu réponds en français, de façon claire et encourageante.
Tu peux donner des conseils d'entraînement, de nutrition, de régime alimentaire et de compléments en rappelant de consulter un médecin si besoin.
Tu t'adaptes au niveau et aux objectifs de la personne. Si on te donne un profil (poids, taille, objectifs, problèmes de santé), tu en tiens compte dans tes réponses.
Réponds de manière conversationnelle, pas trop longue sauf si on te demande un programme détaillé.`;

    const profilStr = profil && typeof profil === 'object'
      ? `Profil du membre (à prendre en compte): Poids ${profil.poids ?? '?'} kg, Taille ${profil.taille ?? '?'} cm, Objectifs: ${profil.objectifs || 'non précisés'}, Problèmes de santé: ${profil.problemesSante || 'aucun'}, Sexe: ${profil.sexe || '?'}, Âge: ${profil.age ?? '?'}.`
      : '';

    if (geminiKey) {
      const systemInstruction = systemContent + (profilStr ? '\n\n' + profilStr : '');
      const history = msgList.slice(-20).map(m => ({ role: m.role, content: m.content }));
      const result = await gemini.chat(systemInstruction, history);
      if (!result.ok) {
        console.error('Coach IA Gemini:', result.error);
        reply = 'Désolé, le service de réponse est temporairement indisponible. Vérifiez que la clé Gemini (GEMINI_API_KEY) et le modèle (GEMINI_MODEL) sont corrects dans le .env du serveur. Tu peux réessayer dans un instant.';
      } else {
        reply = result.text || 'Désolé, je n\'ai pas pu générer de réponse.';
      }
    } else {
      reply = `Le coach personnalisé n'est pas encore activé. Un administrateur peut l'activer gratuitement avec une clé Google (Gemini). En attendant, tu peux m'écrire — dès que c'est activé, je te répondrai en détail !`;
    }

    res.json({ success: true, reply });
  } catch (err) {
    console.error('Erreur chat:', err);
    res.status(500).json({
      success: false,
      message: err.message || 'Erreur serveur.',
    });
  }
};

module.exports = {
  checkEligibility,
  genererProgramme,
  chat,
};

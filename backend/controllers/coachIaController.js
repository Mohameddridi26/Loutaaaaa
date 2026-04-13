const pool = require('../config/database');
const gemini = require('../utils/gemini');

const ELIGIBLE_TYPES = ['Trimestriel', 'Annuel'];
const TRIMESTRIEL_DAILY_PROMPT_LIMIT = 10;

function isEligibleForCoachIa(type) {
  if (!type) return false;
  const t = String(type).toLowerCase();
  return t === 'trimestriel' || t === 'annuel';
}

// ============================================================================
// BASE DE DONNÉES ENRICHIE: COMPLÉMENTS, SPORTS, MUSCULATION, NUTRITION
// ============================================================================

const COACH_KNOWLEDGE_BASE = {
  creatine: {
    nom: 'Créatine monohydrate',
    description: 'Augmente l\'énergie ATP cellulaire, très étudiée et sûre',
    dosage: '5g par jour (pas de phase charge nécessaire)',
    timing: 'Avec repas contenant glucides + protéines',
    benefices: ['Force +20-30%', 'Hypertrophie', 'Puissance explosive', 'Récupération'],
    accumulation: '3-4 semaines avant effets full',
    securite: 'Très safe, 30+ ans d\'études',
  },
  proteines: {
    nom: 'Protéines en poudre',
    types: ['Whey (rapide)', 'Caséine (lente)', 'Végétale', 'Oeuf'],
    dosage: '1-2 scoops (20-40g) par prise',
    timing: 'Post-séance, collations, petit-déj',
  },
  bcaa: {
    nom: 'BCAA',
    dosage: '5-10g avant/après',
    benefices: ['Anti-catabolisme', 'Énergie', 'Récupération'],
  },
  vitamines: {
    d3: '2000-4000 UI (calcium, immunité)',
    zinc: '15-30mg (testostérone, récupération)',
    magnesium: '300-400mg (sommeil, détente)',
    oméga3: '1-3g/jour (inflammations)',
  },
  pré_entrainement: {
    caféine: '3-6mg/kg 30-60 min avant',
    citrulline_malate: '6-8g (pompes + récup)',
    beta_alanine: '3-5g/jour (effet en 3-4 sem)',
    taurine: '3-5g (énergie, focus)',
  },
};

function getEnrichedCoachPrompt() {
  return `Tu es un COACH SPORTIF EXPERT en musculation, cardio, nutrition, compléments.

DONNÉES CLÉS MUSCULATION & FORCE:
- Créatine 5g/jour monohydrate: force +20-30%, hypertrophie, sûre, accumule 3-4 sem
- Protéines: Whey post-effort 20-40g, caséine avant coucher, 1.6-2.2g totale/kg poids
- BCAA 5-10g avant/après anti-catabolisme
- Glutamine 5-10g post-effort, avant coucher (récupération immune)
- Vitamines clés: D3 2000-4000UI, Zinc 15-30mg (testostérone), Magnesium 300-400mg (sommeil)
- Oméga-3 1-3g/jour anti-inflammatoire
- PRÉ-EFFORT: Caféine 3-6mg/kg, Citrulline 6-8g (pompes+flux sanguin), Bêta-alanine 3-5g/jour

GROUPES MUSCULAIRES & EXOS:
- Poitrine: Dev couché, Dev haltères, Pompes, Écartés, Peck deck
- Dos: Tractions, Tirage horizontal, Rowing, Deadlifts, Good mornings
- Épaules: Dev militaire, Élévations latérales, Face pulls, Shrugs
- Bras: Curls haltères/barre, Dips, Triceps extension, Kickbacks
- Jambes: Squat, Leg press, Hack squat, Deadlifts, Leg curl, Calf raises
- Abdos: Crunches, Ab wheel, Leg raises, Cable crunch, Planches

PLANS ENTRAÎNEMENT:
- Débutant: Full Body 3x/semaine (2-3 mois, apprendre technique)
- Intermédiaire: Upper/Lower split 4x/semaine (6-12 mois)
- Avancé: Push/Pull/Legs 5-6x/semaine ou PPL

TECHNIQUES PROGRESSSION:
- Drop sets, Supersets, Rest-pauses, Pyramid, Tempo training (3-2-1), Echauffement OBLIGATOIRE
- Augmente poids ou reps chaque semaine (progressivité)
- Charge temps sous tension: 40-70 secondes par série optimale
- Décharge chaque 4-6 semaines: réduis intensité 40-50%

CARDIO & AUTRES SPORTS:
- HIIT 20-30 min intensité max/repos alternés (VO2max)
- LISS 45-60 min endurance facile (construction aero)
- Tempo 20-45 min intensité modérée-haute (seuil)
- CrossFit: fonctionnel musculation+cardio, squats, deadlifts, cleans, burpees
- Natation sans impact, yoga/pilates récupération + core

NUTRITION COMPLÈTE:
- Protéines: 1.6-2.2g par kg poids (priority absolue)
- Glucides: 2-4g/kg selon intensité activité
- Lipides: 0.5-1.5g/kg (20-35% calories)
- Hydratation: 2-3L eau base + 500-1000ml par heure effort intense
- Repas comptage: 5-8 repas/jour avec timing pré/post entraînement
- Calories surplus musculation: +300-500kcal/jour (lente croissance)
- Aliments: Poulet, œuf, poisson, viande rouge, riz, pâtes, patates, avocado, noix, huile olive
- POST-SÉANCE: Protéines + Glucides rapides dans 30-60 min (fenêtre anabolique)

ATTITUDE: Tu réponds EN FRANÇAIS, CONVERSATIONNEL, ENCOURAGEANT. Tu t'adaptes AU PROFIL: âge, poids, sexe, objectifs, problèmes santé. Tu peux donner PROGRAMMES DÉTAILLÉS, RECETTES, PLANS COMPLETS. Tu REFUSES POLIMENT tout hors sport/entrainement/nutrition. Tu corriges ERREURS clients si neuf`;
}
function normalizeLooseText(text) {
  return String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s']/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isSportTrainingTopic(text) {
  const value = normalizeLooseText(text);
  if (!value) return false;

  const broadPatterns = [
    /\bsport\b/,
    /\bcoach\b/,
    /\bsalle\b/,
    /\bdebutant\b/,
    /\bmuscu\b|\bmusculation\b/,
    /\bcardio\b/,
    /\bexercice\w*\b/,
    /\bseance\w*\b/,
    /\bprogramme\w*\b.*\b(entrain\w*|sport\w*|muscu\w*|nutrition\w*|aliment\w*)\b/,
    /\b(entrain\w*|sport\w*|muscu\w*|nutrition\w*|aliment\w*)\b.*\bprogramme\w*\b/,
    /\broutine\w*\b.*\b(entrain\w*|sport\w*|muscu\w*)\b/,
    /\b(entrain\w*|sport\w*|muscu\w*)\b.*\broutine\w*\b/,
    /\bentrain\w*\b/, // entrainement / entrainer / j'entrainer (fautes incluses)
    /\bnutrition\b|\bnutri\w*\b/,
    /\baliment\w*\b|\bregime\w*\b|\bmeal\w*\b/,
    /\bproteine\w*\b|\bcalorie\w*\b|\bmacro\w*\b/,
    /\bcreatine\b|\bcreatin\w*\b/,
    /\bcomplement\w*\b|\bsupplement\w*\b/,
    /\bwhey\b|\bcaseine\b|\bbcaa\b|\bglutamine\b/,
    /\bvitamine\w*\b|\bom(e|)ga\s*3\b|\bomega\s*3\b/,
    /\bpre\s*workout\b|\bcafeine\b|\bcitrulline\b|\bbeta\s*alanine\b|\btaurine\b/,
    /\bechauff\w*\b/,
    /\brecuper\w*\b/,
    /\bforce\b|\bendurance\b|\bperformance\b/,
    /\brunning\b|\bcourse\b|\bcrossfit\b|\byoga\b|\bpilates\b/,
    /\bsquat\b|\bpompe\w*\b|\btraction\w*\b|\bgainage\b/,
  ];

  return broadPatterns.some((pattern) => pattern.test(value));
}

function isClearlyOffTopic(text) {
  const value = normalizeLooseText(text);
  if (!value) return false;

  const offTopicPatterns = [
    /\bcristiano\b|\bronaldo\b|\bmessi\b|\bmbappe\b|\bneymar\b/,
    /\bfootball\b|\bfoot\b|\bsoccer\b|\bbasket\b|\btennis\b|\bvolley\b|\bhandball\b|\brugby\b/,
    /\bmeteo\b|\bweather\b/,
    /\bpolitique\b|\belection\b/,
    /\bbourse\b|\bcrypto\b|\bbitcoin\b/,
    /\bcode\b|\bprogrammation\b|\bjavascript\b|\bpython\b/,
    /\bfilm\b|\bserie\b|\bmusique\b/,
    /\brecette\b|\bcuisine\b/,
  ];

  return offTopicPatterns.some((pattern) => pattern.test(value)) && !isSportTrainingTopic(value);
}

function buildTrimestrielQuota(used) {
  const safeUsed = Number(used || 0);
  return {
    limit: TRIMESTRIEL_DAILY_PROMPT_LIMIT,
    used: safeUsed,
    remaining: Math.max(0, TRIMESTRIEL_DAILY_PROMPT_LIMIT - safeUsed),
    windowHours: 24,
  };
}

function isRefusalReply(text) {
  const value = normalizeLooseText(text);
  if (!value) return true;

  const refusalPatterns = [
    /je peux repondre uniquement aux sujets de sport et d entrainement/,
    /je peux repondre uniquement aux sujets de sport d entrainement et de nutrition/,
    /je ne peux pas repondre/,
    /hors sujet/,
    /uniquement aux sujets de sport/,
  ];

  return refusalPatterns.some((pattern) => pattern.test(value));
}

function buildLocalTrainingFallback(userMessage, profil) {
  const message = normalizeLooseText(userMessage);
  const objectif = String(profil?.objectifs || '').trim();
  const objectifLine = objectif
    ? `Objectif pris en compte: ${objectif}. `
    : '';

  const wantsCreatine = /\bcreatine\b|\bcreatin\w*\b/.test(message);
  const wantsSupplements = /\bcomplement\w*\b|\bsupplement\w*\b|\bvitamine\w*\b|\bwhey\b|\bcaseine\b|\bbcaa\b|\bglutamine\b|\bomega\s*3\b|\bom(e|)ga\s*3\b|\bpre\s*workout\b|\bcafeine\b|\bcitrulline\b|\bbeta\s*alanine\b|\btaurine\b/.test(message);

  if (wantsCreatine) {
    return `${objectifLine}Je suis en mode secours pour l'instant, mais je peux te répondre précisément sur la créatine.

Créatine monohydrate (référence):
- Dosage: 5 g par jour, tous les jours.
- Timing: n'importe quand; idéalement avec un repas (glucides + protéines).
- Effets: force, puissance, volume musculaire et récupération.
- Délai: effets visibles en 2 à 4 semaines.
- Hydratation: vise 2 à 3 L d'eau/jour.
- Sécurité: bien étudiée chez l'adulte sain, sans phase de charge obligatoire.

Mini protocole pratique:
1. 5 g/jour pendant 8 à 12 semaines.
2. Continue les jours de repos.
3. Associe avec protéines totales 1.6 à 2.2 g/kg/jour.

Si tu veux, je te fais un plan exact selon ton poids et ton objectif (prise de masse, force ou sèche).`;
  }

  if (wantsSupplements) {
    return `${objectifLine}Je suis en mode secours pour l'instant, mais je peux te guider sur les compléments sportifs.

Base utile (musculation):
- Créatine monohydrate: 5 g/jour.
- Whey: 20 à 40 g post-entraînement si besoin.
- Oméga-3: 1 à 3 g/jour.
- Vitamine D3: 2000 à 4000 UI/jour selon contexte.
- Magnésium: 300 à 400 mg/jour.
- Zinc: 15 à 30 mg/jour.
- Pré-workout: caféine 3 à 6 mg/kg + citrulline 6 à 8 g.

Ordre de priorité:
1. Alimentation + entraînement + sommeil.
2. Créatine.
3. Protéines (si apport alimentaire insuffisant).
4. Micronutriments selon besoin.

Donne-moi ton poids, ton âge et ton objectif, et je te fais un protocole personnalisé avec doses et horaires.`;
  }

  return `${objectifLine}Je suis en mode secours pour l'instant, mais je peux t'aider sur l'entraînement.

Voici un plan simple pour aujourd'hui:
1. Echauffement 8-10 min (marche rapide + mobilite articulaire).
2. Bloc principal (3 tours):
   - Squat poids du corps x12
   - Pompes x8 (ou genoux)
   - Gainage 30-40 sec
   - Fentes alternees x10 par jambe
3. Cardio 10-15 min a intensite moderee.
4. Retour au calme 5 min (respiration + etirements legers).

Si tu veux, je peux te faire une version debutant, intermediaire ou avancee selon ton niveau.`;
}

async function getCoachIaPromptUsage24h(userId) {
  const [rows] = await pool.execute(
    `SELECT COUNT(*) AS used
     FROM coach_ia_prompt_usage
     WHERE user_id = ?
       AND created_at >= (NOW() - INTERVAL 24 HOUR)`,
    [userId]
  );
  return Number(rows[0]?.used || 0);
}

async function registerCoachIaPrompt(userId) {
  await pool.execute(
    'INSERT INTO coach_ia_prompt_usage (user_id) VALUES (?)',
    [userId]
  );
}

async function saveCoachIaMessage(userId, role, content) {
  const safeRole = role === 'assistant' ? 'assistant' : 'user';
  const text = String(content || '').trim();
  if (!text) return;

  await pool.execute(
    'INSERT INTO coach_ia_messages (user_id, role, content) VALUES (?, ?, ?)',
    [userId, safeRole, text]
  );
}

/** Récupérer l'historique chat Coach IA du membre */
const getChatHistory = async (req, res) => {
  try {
    const userId = req.user?.id;
    if (!userId || req.user.role !== 'membre') {
      return res.status(403).json({ success: false, message: 'Réservé aux membres.' });
    }

    const [rows] = await pool.execute(
      `SELECT role, content, created_at
       FROM coach_ia_messages
       WHERE user_id = ?
       ORDER BY created_at ASC, id ASC
       LIMIT 300`,
      [userId]
    );

    const messages = (rows || []).map((r) => ({
      role: r.role === 'assistant' ? 'assistant' : 'user',
      content: String(r.content || ''),
      createdAt: r.created_at,
    }));

    return res.json({ success: true, messages });
  } catch (err) {
    console.error('Erreur getChatHistory:', err);
    return res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
};

/** Effacer l'historique chat Coach IA du membre connecté */
const clearChatHistory = async (req, res) => {
  try {
    const userId = req.user?.id;
    if (!userId || req.user.role !== 'membre') {
      return res.status(403).json({ success: false, message: 'Réservé aux membres.' });
    }

    await pool.execute(
      'DELETE FROM coach_ia_messages WHERE user_id = ?',
      [userId]
    );

    return res.json({ success: true });
  } catch (err) {
    console.error('Erreur clearChatHistory:', err);
    return res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
};

/** Vérifier l'éligibilité (abonnement actif Trimestriel ou Annuel) */
const checkEligibility = async (req, res) => {
  try {
    const userId = req.user?.id;
    if (!userId || req.user.role !== 'membre') {
      return res.status(403).json({ success: false, eligible: false, message: 'Réservé aux membres.' });
    }

    const [rows] = await pool.execute(
      `SELECT a.type FROM abonnements a
       WHERE a.user_id = ? AND a.statut = 'actif' AND a.date_fin >= CURDATE()
       ORDER BY a.date_fin DESC LIMIT 1`,
      [userId]
    );
    const type = rows[0]?.type || null;
    const eligible = isEligibleForCoachIa(type);

    let quota = null;
    if (eligible && String(type).toLowerCase() === 'trimestriel') {
      const used = await getCoachIaPromptUsage24h(userId);
      quota = {
        limit: TRIMESTRIEL_DAILY_PROMPT_LIMIT,
        used,
        remaining: Math.max(0, TRIMESTRIEL_DAILY_PROMPT_LIMIT - used),
        windowHours: 24,
      };
    }

    res.json({
      success: true,
      eligible,
      typeAbonnement: type,
      quota,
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
       WHERE a.user_id = ? AND a.statut = 'actif' AND a.date_fin >= CURDATE()
       ORDER BY a.date_fin DESC LIMIT 1`,
      [userId]
    );
    if (abos.length === 0 || !isEligibleForCoachIa(abos[0].type)) {
      return res.status(403).json({
        success: false,
        message: 'Le Coach IA est réservé aux abonnements Trimestriel et Annuel.',
      });
    }

    const abonnementType = String(abos[0].type || '');
    const isTrimestriel = abonnementType.toLowerCase() === 'trimestriel';
    let usedBefore = null;
    if (isTrimestriel) {
      usedBefore = await getCoachIaPromptUsage24h(userId);
      if (usedBefore >= TRIMESTRIEL_DAILY_PROMPT_LIMIT) {
        return res.status(429).json({
          success: false,
          message: 'Limite atteinte: 10 prompts maximum sur 24h pour le forfait Trimestriel.',
          quota: buildTrimestrielQuota(usedBefore),
        });
      }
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
      const systemInstruction = `Tu es un COACH EXPERT en écrivant JSON. Réponds UNIQUEMENT en JSON valide avec clés: programme, regime, complements.
    COMPLÉMENTS à suggérer selon besoin: Créatine 5g/jour (force+hypertrophie), Protéines Whey 20-40g post-effort, D3 2000-4000UI, Zinc 15-30mg, Magnésium 300-400mg, Caféine 3-6mg/kg pré-effort, Citrulline 6-8g, Oméga-3 1-3g.
    GROUPES MUSCLES: Poitrine (dev couché, pompes, écartés), Dos (tractions, rowing, deadlifts), Épaules (dev mil, face pulls), Bras (curls, dips), Jambes (squat, leg press, leg curl), Abdos (crunches, ab wheel, planches).
    NUTRITION: Protéines 1.6-2.2g/kg, Glucides 2-4g/kg, Lipides 0.5-1.5g/kg, Hydrate 2-3L base + 500ml/h effort.
    PLANS: Débutant Full Body 3x/sem, Intermé Upper/Lower 4x, Avancé PPL 5-6x.`;

      const userPrompt = `EXPERT JSON RESPONSE - À partir des infos, réponds SEULEMENT JSON 3 clés exactement:
    PROFIL: Poids ${poidsNum ?? '?'} kg, Taille ${tailleNum ?? '?'} cm, Sexe: ${sexeStr || '?'}, Âge: ${ageNum ?? '?'}
    OBJECTIFS: ${objectifsStr}
    SANTÉ: ${problemesSanteStr || 'Aucun'}

    programme = Plan entraînement semaine adapté (jours, exos, séries/reps détaillés, progression)
    regime = Conseils alimentation (macros, calories, repas exemple journée type)
    complements = Recommandations compléments spécifiques (créatine, protéines, vitamines, etc avec dosages)

    Réponds SEULEMENT le JSON, pas de markdown.`;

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
       WHERE a.user_id = ? AND a.statut = 'actif' AND a.date_fin >= CURDATE()
       ORDER BY a.date_fin DESC LIMIT 1`,
      [userId]
    );
    if (abos.length === 0 || !isEligibleForCoachIa(abos[0].type)) {
      return res.status(403).json({
        success: false,
        message: 'Le Coach IA est réservé aux abonnements Trimestriel et Annuel.',
      });
    }

    const abonnementType = String(abos[0].type || '');
    const isTrimestriel = abonnementType.toLowerCase() === 'trimestriel';
    let usedBefore = null;
    if (isTrimestriel) {
      usedBefore = await getCoachIaPromptUsage24h(userId);
      if (usedBefore >= TRIMESTRIEL_DAILY_PROMPT_LIMIT) {
        return res.status(429).json({
          success: false,
          message: 'Limite atteinte: 10 prompts maximum sur 24h pour le forfait Trimestriel.',
          quota: {
            limit: TRIMESTRIEL_DAILY_PROMPT_LIMIT,
            used: usedBefore,
            remaining: 0,
            windowHours: 24,
          },
        });
      }
    }

    const { messages, profil } = req.body || {};
    const msgList = Array.isArray(messages) ? messages.filter(m => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string') : [];
    if (msgList.length === 0) {
      return res.status(400).json({ success: false, message: 'Aucun message.' });
    }

    const lastUserMessage = [...msgList].reverse().find((m) => m.role === 'user');
    if (!lastUserMessage) {
      return res.status(400).json({ success: false, message: 'Aucun message utilisateur.' });
    }

    // Ne bloque que les sujets clairement hors sport/entraînement/nutrition pour éviter les faux rejets.
    if (isClearlyOffTopic(lastUserMessage.content)) {
      const quota = isTrimestriel ? buildTrimestrielQuota(usedBefore) : null;
      const refusalReply = 'Je peux répondre uniquement aux sujets de sport, d\'entraînement et de nutrition sportive (exercices, programme, séances, technique, progression, récupération, alimentation adaptée au sport).';

      try {
        await saveCoachIaMessage(userId, 'user', lastUserMessage.content);
        await saveCoachIaMessage(userId, 'assistant', refusalReply);
      } catch (historyErr) {
        console.warn('Coach IA history save skipped:', historyErr.message);
      }

      return res.json({
        success: true,
        reply: refusalReply,
        quota,
      });
    }

    const geminiKey = process.env.GEMINI_API_KEY;
    let reply = '';

    const systemContent = getEnrichedCoachPrompt();
    const profilStr = profil && typeof profil === 'object'
      ? `Profil du membre (à prendre en compte): Poids ${profil.poids ?? '?'} kg, Taille ${profil.taille ?? '?'} cm, Objectifs: ${profil.objectifs || 'non précisés'}, Problèmes de santé: ${profil.problemesSante || 'aucun'}, Sexe: ${profil.sexe || '?'}, Âge: ${profil.age ?? '?'}.`
      : '';

    if (geminiKey) {
      const systemInstruction = systemContent + (profilStr ? '\n\n' + profilStr : '');
      const history = msgList.slice(-20).map(m => ({ role: m.role, content: m.content }));
      const result = await gemini.chat(systemInstruction, history);
      if (!result.ok) {
        console.error('Coach IA Gemini:', result.error);
        reply = buildLocalTrainingFallback(lastUserMessage.content, profil);
      } else {
        reply = result.text || 'Désolé, je n\'ai pas pu générer de réponse.';
      }
    } else {
      reply = buildLocalTrainingFallback(lastUserMessage.content, profil);
    }

    let quota = null;
    if (isTrimestriel) {
      // Si la réponse est un refus/hors périmètre, on n'utilise pas de prompt.
      if (isRefusalReply(reply)) {
        quota = buildTrimestrielQuota(usedBefore);
      } else {
        await registerCoachIaPrompt(userId);
        const usedAfter = await getCoachIaPromptUsage24h(userId);
        quota = buildTrimestrielQuota(usedAfter);
      }
    }

    try {
      await saveCoachIaMessage(userId, 'user', lastUserMessage.content);
      await saveCoachIaMessage(userId, 'assistant', reply);
    } catch (historyErr) {
      console.warn('Coach IA history save skipped:', historyErr.message);
    }

    res.json({ success: true, reply, quota });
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
  getChatHistory,
  clearChatHistory,
  chat,
};

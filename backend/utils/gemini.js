/**
 * Appels à l'API Google Gemini (gratuite avec quota).
 * Clé gratuite : https://aistudio.google.com/app/apikey
 */

const DEFAULT_MODEL = 'gemini-2.5-flash';

const getModel = () => process.env.GEMINI_MODEL || DEFAULT_MODEL;

const getFallbackModels = () => String(
  process.env.GEMINI_FALLBACK_MODELS || 'gemini-flash-latest,gemini-2.0-flash,gemini-2.0-flash-lite'
)
  .split(',')
  .map((m) => m.trim())
  .filter(Boolean);

function isRetryableStatus(status) {
  return [429, 500, 502, 503, 504].includes(Number(status));
}

async function callGemini({ systemInstruction, contents, maxOutputTokens = 1500, temperature = 0.7 }) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return { ok: false, error: 'GEMINI_API_KEY non configurée' };

  const primaryModel = getModel();
  const fallbackModels = getFallbackModels().filter((m) => m !== primaryModel);
  const modelsToTry = [primaryModel, ...fallbackModels];

  let lastError = 'Erreur Gemini inconnue';

  for (const model of modelsToTry) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

    // Anciens modèles sans systemInstruction : on l'ajoute au premier message
    const legacyModels = ['gemini-pro', 'gemini-1.5-flash', 'gemini-1.5-pro'];
    let finalContents = contents && contents.length ? [...contents] : [];
    if (systemInstruction && legacyModels.includes(model) && finalContents.length > 0) {
      const first = finalContents[0];
      if (first.role === 'user' && first.parts?.[0]?.text) {
        finalContents[0] = { ...first, parts: [{ text: `${systemInstruction}\n\n---\n\n${first.parts[0].text}` }] };
      }
    }

    const body = {
      systemInstruction: systemInstruction && !legacyModels.includes(model) ? { parts: [{ text: systemInstruction }] } : undefined,
      contents: finalContents,
      generationConfig: {
        temperature,
        maxOutputTokens,
      },
    };

    try {
      const res = await fetch(`${url}?key=${encodeURIComponent(key)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      if (!res.ok) {
        const errText = await res.text();
        lastError = errText || `HTTP ${res.status}`;
        console.error('Gemini API error:', res.status, `model=${model}`, errText);

        if (isRetryableStatus(res.status)) {
          continue;
        }
        return { ok: false, error: lastError };
      }

      const data = await res.json();
      const candidate = data.candidates?.[0];
      const text = (candidate?.content?.parts || [])
        .map((p) => (typeof p?.text === 'string' ? p.text : ''))
        .join('\n')
        .trim();

      if (!text) {
        const reason = candidate?.finishReason || data.promptFeedback?.blockReason || 'Réponse vide';
        lastError = String(reason);
        console.error('Gemini réponse vide:', `model=${model}`, reason, JSON.stringify(data).slice(0, 200));
        continue;
      }

      return { ok: true, text, modelUsed: model };
    } catch (err) {
      lastError = err?.message || 'Erreur réseau Gemini';
      console.error('Gemini request error:', `model=${model}`, lastError);
    }
  }

  return { ok: false, error: lastError };
}

/**
 * Chat conversationnel : envoie l'historique + dernier message, retourne la réponse.
 * messages = [{ role: 'user'|'assistant', content: string }]
 */
async function chat(systemInstruction, messages) {
  const contents = messages.map((m) => ({
    role: m.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: m.content }],
  }));
  // Chat may return long training plans; allow a larger output budget.
  return callGemini({ systemInstruction, contents, maxOutputTokens: 3000 });
}

/**
 * Une seule requête (prompt) et récupère le texte.
 */
async function generate(systemInstruction, userPrompt) {
  const contents = [{ role: 'user', parts: [{ text: userPrompt }] }];
  return callGemini({ systemInstruction, contents, maxOutputTokens: 2000 });
}

module.exports = { callGemini, chat, generate };

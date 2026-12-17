/**
 * Thin wrapper around the Google Gemini API (Generative Language API).
 * Used for two features:
 *   1. AI-enhanced, personalized treatment recommendation text (analysisController.js)
 *   2. The "Ask FedHealth" site-help chatbot (chatbotController.js)
 *
 * Requires GEMINI_API_KEY to be set in .env. If it isn't set, callers should catch
 * the thrown error and gracefully fall back to non-AI behavior (see analysisController.js)
 * so the rest of the application keeps working without a key configured.
 *
 * NOTE ON MODEL NAMES: Google periodically retires older Gemini model ids (e.g.
 * gemini-2.0-flash was shut down in 2026). Rather than hard-coding a single model
 * name that can silently start returning "model not found" errors after a Google
 * deprecation, this module tries GEMINI_MODEL from .env first, then automatically
 * falls back through a short list of other current models if the configured one is
 * unavailable. If you see "model not found" errors, update GEMINI_MODEL in .env to
 * a model id from https://ai.google.dev/gemini-api/docs/models (or call listModels()
 * below to see exactly which models your API key currently has access to).
 */

const GEMINI_ENDPOINT = (model) =>
  `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

const LIST_MODELS_ENDPOINT =
  "https://generativelanguage.googleapis.com/v1beta/models";

// Ordered by preference. The first one is used unless overridden by GEMINI_MODEL in
// .env. If a model returns a 404 "not found" (e.g. because it was retired after this
// code was written), the next one in the list is tried automatically.
const CANDIDATE_MODELS = [
  process.env.GEMINI_MODEL,
  "gemini-2.5-flash",
  "gemini-2.5-flash-lite",
  "gemini-3.5-flash",
].filter(Boolean);

function isConfigured() {
  return Boolean(process.env.GEMINI_API_KEY);
}

function isModelNotFoundError(status, errText) {
  if (status === 404) return true;
  if (
    status === 400 &&
    /not found|not supported|invalid model/i.test(errText || "")
  )
    return true;
  return false;
}

async function callModel(model, body) {
  const url = `${GEMINI_ENDPOINT(model)}?key=${process.env.GEMINI_API_KEY}`;
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    const err = new Error(
      `Gemini API error (${response.status}) for model "${model}": ${errText}`,
    );
    err.status = response.status;
    err.rawBody = errText;
    throw err;
  }

  const data = await response.json();
  const text =
    data?.candidates?.[0]?.content?.parts?.map((p) => p.text).join("") || "";
  if (!text) {
    throw new Error(
      `Gemini API returned an empty response for model "${model}".`,
    );
  }
  return text.trim();
}

/**
 * Calls Gemini with a system instruction + user prompt and returns the plain text reply.
 * Automatically tries fallback models (see CANDIDATE_MODELS above) if the configured
 * or default model is unavailable / has been retired by Google.
 * @param {string} systemInstruction - persistent context/instructions for the model
 * @param {string} userPrompt - the actual question/content to respond to
 * @param {object} [options]
 * @param {number} [options.maxOutputTokens=512]
 * @param {number} [options.temperature=0.4]
 */
async function generateText(systemInstruction, userPrompt, options = {}) {
  if (!isConfigured()) {
    throw new Error("GEMINI_API_KEY is not configured on the server.");
  }

  const { maxOutputTokens = 512, temperature = 0.4 } = options;

  const body = {
    system_instruction: { parts: [{ text: systemInstruction }] },
    contents: [{ role: "user", parts: [{ text: userPrompt }] }],
    generationConfig: { temperature, maxOutputTokens },
  };

  let lastError = null;

  for (const model of CANDIDATE_MODELS) {
    try {
      return await callModel(model, body);
    } catch (err) {
      lastError = err;
      if (isModelNotFoundError(err.status, err.rawBody)) {
        console.warn(
          `[FedHealth] Gemini model "${model}" is unavailable (likely retired/renamed by Google) - trying the next fallback model...`,
        );
        continue; // try the next candidate model
      }
      // Non-"model not found" errors (bad API key, quota, network, etc.) - don't
      // bother trying other models, they'll fail the same way.
      throw err;
    }
  }

  throw new Error(
    `All configured Gemini models are unavailable. Last error: ${lastError?.message}. ` +
      `Set GEMINI_MODEL in .env to a valid current model id from https://ai.google.dev/gemini-api/docs/models, ` +
      `or call listModels() to see which models your API key can access.`,
  );
}

/**
 * Lists the Gemini models your API key currently has access to. Useful for
 * diagnosing "model not found" errors - run this and pick any id whose
 * supportedGenerationMethods includes "generateContent".
 */
async function listModels() {
  if (!isConfigured()) {
    throw new Error("GEMINI_API_KEY is not configured on the server.");
  }
  const url = `${LIST_MODELS_ENDPOINT}?key=${process.env.GEMINI_API_KEY}`;
  const response = await fetch(url);
  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    throw new Error(
      `Gemini API error (${response.status}) listing models: ${errText}`,
    );
  }
  const data = await response.json();
  return (data.models || []).map((m) => ({
    name: m.name,
    supportedGenerationMethods: m.supportedGenerationMethods,
  }));
}

module.exports = { generateText, isConfigured, listModels };

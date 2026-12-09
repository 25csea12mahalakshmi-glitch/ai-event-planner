// Thin wrapper around the Gemini API that always returns parsed JSON.
// When no API key is configured, `isLive()` is false and the agents fall
// back to their built-in rule-based planners (demo mode), so the app still
// runs end to end — handy for local testing and CI.

import { GoogleGenAI } from '@google/genai';

const MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
let client = null;

export function isLive() {
  return Boolean(process.env.GEMINI_API_KEY) && process.env.DEMO_MODE !== 'true';
}

export function modelName() {
  return isLive() ? MODEL : 'demo (rule-based, no API key)';
}

function getClient() {
  if (!client) client = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  return client;
}

/** Pull the first JSON object out of a model reply, tolerating ``` fences. */
export function extractJson(text) {
  if (!text) throw new Error('Empty model response');
  const cleaned = text.replace(/```(?:json)?/gi, '').trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end > start) return JSON.parse(cleaned.slice(start, end + 1));
    throw new Error('Model did not return valid JSON');
  }
}

/**
 * Ask Gemini for a JSON object.
 * @param {object} opts
 * @param {string} opts.system   system instruction (the agent's role)
 * @param {string} opts.prompt   the task for this call
 * @param {number} [opts.temperature]
 */
export async function generateJson({ system, prompt, temperature = 0.4 }) {
  const ai = getClient();
  let lastErr;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const res = await ai.models.generateContent({
        model: MODEL,
        contents: prompt,
        config: {
          systemInstruction: system,
          responseMimeType: 'application/json',
          temperature,
        },
      });
      return extractJson(res.text);
    } catch (err) {
      lastErr = err;
      await new Promise((r) => setTimeout(r, 400 * attempt));
    }
  }
  throw new Error(`Gemini request failed: ${lastErr?.message || lastErr}`);
}

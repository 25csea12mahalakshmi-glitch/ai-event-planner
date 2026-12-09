import dotenv from 'dotenv';
dotenv.config({ quiet: true });

import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateInput } from './lib/input.js';
import { runPlanner } from './agents/orchestrator.js';
import { isLive, modelName } from './lib/llm.js';
import { todayIso } from './lib/time.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = Number(process.env.PORT) || 8080;

app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(express.json({ limit: '20kb' }));

// Basic security headers (no extra dependency needed).
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'",
  );
  next();
});

// Tiny in-memory rate limiter: protects your Gemini quota on a public URL.
const WINDOW_MS = 60_000;
const LIMIT = Number(process.env.RATE_LIMIT_PER_MIN) || 8;
const hits = new Map();
function rateLimit(req, res, next) {
  const now = Date.now();
  const key = req.ip || 'unknown';
  const recent = (hits.get(key) || []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= LIMIT) {
    return res.status(429).json({ errors: ['Too many plans in a minute. Please wait a moment and try again.'] });
  }
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > 5000) hits.clear();
  return next();
}

app.get('/api/health', (req, res) => {
  res.json({ ok: true, mode: isLive() ? 'live' : 'demo', model: modelName(), today: todayIso() });
});

/**
 * POST /api/plan
 * Streams newline-delimited JSON (NDJSON) so the UI can show each agent working:
 *   {"type":"agent","agent":"mastermind|workhorse|devil","state":"working|done|rejected","message":"…"}
 *   {"type":"result","plan":{…}}
 *   {"type":"error","message":"…"}
 * Send `Accept: application/json` to get only the final plan as one JSON response.
 */
app.post('/api/plan', rateLimit, async (req, res) => {
  const checked = validateInput(req.body);
  if (!checked.ok) return res.status(400).json({ errors: checked.errors });

  const wantsStream = !String(req.headers.accept || '').includes('application/json');
  if (!wantsStream) {
    try {
      const plan = await runPlanner(checked.value);
      return res.json(plan);
    } catch (err) {
      console.error(err);
      return res.status(502).json({ errors: ['The AI agents could not finish the plan. Please try again.'] });
    }
  }

  res.status(200);
  res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  let closed = false;
  res.on('close', () => { closed = true; });
  const emit = (event) => { if (!closed) res.write(`${JSON.stringify(event)}\n`); };

  try {
    await runPlanner(checked.value, emit);
  } catch (err) {
    console.error(err);
    emit({ type: 'error', message: 'The AI agents could not finish the plan. Please try again.' });
  }
  res.end();
});

app.use(express.static(path.join(__dirname, '..', 'public'), { extensions: ['html'], maxAge: '1h' }));

app.use((req, res) => res.status(404).json({ errors: ['Not found'] }));

if (process.env.NODE_ENV !== 'test') {
  app.listen(PORT, () => {
    console.log(`AI Event Planner running on http://localhost:${PORT}  (mode: ${isLive() ? 'live' : 'demo'}, model: ${modelName()})`);
  });
}

export default app;

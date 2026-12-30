// dhanish — 30-12-2026: Shared server-side Gemini client, validation, and rate limiting for Vercel & Vite dev

import fs from 'node:fs';
import path from 'node:path';

export const ALLOWED_IMAGE_MIMES = ['image/jpeg', 'image/png', 'image/webp'];
export const MAX_ANALYSIS_BODY_BYTES = 5.5 * 1024 * 1024; // 5.5 MB
export const MAX_CHAT_BODY_BYTES = 64 * 1024; // 64 KB

const ALLOWED_GEMINI_MODELS = [
  'gemini-3.5-flash',
  'gemini-3.8-flash',
  'gemini-flash-latest',
  'gemini-pro-latest',
];

// Lightweight per-instance sliding-window rate limiter (replace/augment with distributed store in Phase 16/17)
const rateLimitBuckets = new Map();

export function getClientIp(req) {
  const forwarded = req.headers?.['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return req.socket?.remoteAddress || 'unknown';
}

export function checkRateLimit(req, { key = 'default', limit = 20, windowMs = 60_000 } = {}) {
  const now = Date.now();
  const bucketKey = `${key}:${getClientIp(req)}`;
  const timestamps = (rateLimitBuckets.get(bucketKey) || []).filter((ts) => now - ts < windowMs);

  if (timestamps.length >= limit) {
    const retryAfterSec = Math.max(1, Math.ceil((windowMs - (now - timestamps[0])) / 1000));
    return { allowed: false, retryAfterSec };
  }

  timestamps.push(now);
  rateLimitBuckets.set(bucketKey, timestamps);

  // Prevent unbounded memory growth on long-lived dev processes
  if (rateLimitBuckets.size > 1000) {
    for (const [k, list] of rateLimitBuckets.entries()) {
      if (!list.some((ts) => now - ts < windowMs)) {
        rateLimitBuckets.delete(k);
      }
    }
  }

  return { allowed: true, retryAfterSec: 0 };
}

export function getGeminiApiKey() {
  if (process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim()) {
    return process.env.GEMINI_API_KEY.trim();
  }
  // Local dev fallback only: read .env from cwd if Vite/Node hasn't loaded it into process.env
  try {
    const envFile = path.resolve(process.cwd(), '.env');
    if (fs.existsSync(envFile)) {
      const content = fs.readFileSync(envFile, 'utf8');
      const match = content.match(/^GEMINI_API_KEY=([^\r\n]+)/m);
      if (match && match[1].trim()) {
        return match[1].trim();
      }
    }
  } catch {
    // ignore filesystem errors in serverless environments
  }
  return null;
}

export function sendJson(res, statusCode, body) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.end(JSON.stringify(body));
}

export async function readJsonBody(req, maxBytes = MAX_CHAT_BODY_BYTES) {
  if (req.body && typeof req.body === 'object') {
    const serializedLen = Buffer.byteLength(JSON.stringify(req.body), 'utf8');
    if (serializedLen > maxBytes) {
      return { ok: false, status: 413, error: 'PAYLOAD_TOO_LARGE', message: 'Request payload exceeds size limit.' };
    }
    return { ok: true, data: req.body };
  }

  if (typeof req.body === 'string') {
    if (Buffer.byteLength(req.body, 'utf8') > maxBytes) {
      return { ok: false, status: 413, error: 'PAYLOAD_TOO_LARGE', message: 'Request payload exceeds size limit.' };
    }
    try {
      return { ok: true, data: JSON.parse(req.body) };
    } catch {
      return { ok: false, status: 400, error: 'INVALID_JSON', message: 'Malformed JSON payload.' };
    }
  }

  const chunks = [];
  let totalBytes = 0;

  for await (const chunk of req) {
    totalBytes += chunk.length;
    if (totalBytes > maxBytes) {
      return { ok: false, status: 413, error: 'PAYLOAD_TOO_LARGE', message: 'Request payload exceeds size limit.' };
    }
    chunks.push(chunk);
  }

  try {
    const raw = Buffer.concat(chunks).toString('utf8');
    return { ok: true, data: JSON.parse(raw) };
  } catch {
    return { ok: false, status: 400, error: 'INVALID_JSON', message: 'Malformed JSON payload.' };
  }
}

export async function callGeminiApi(apiKey, requestBody, models = ALLOWED_GEMINI_MODELS) {
  let lastError = null;
  const t0 = Date.now();

  for (const model of models) {
    if (!ALLOWED_GEMINI_MODELS.includes(model)) continue;

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 14000);

    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody),
        signal: controller.signal,
      });

      clearTimeout(timeout);

      if (response.ok) {
        const data = await response.json();
        const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (text) {
          return { text, model, elapsedMs: Date.now() - t0 };
        }
      } else {
        lastError = new Error(`Upstream AI HTTP ${response.status}`);
      }
    } catch (err) {
      clearTimeout(timeout);
      lastError = err?.name === 'AbortError' ? new Error('Upstream AI request timed out') : new Error('Upstream AI request failed');
    }
  }

  throw lastError || new Error('All configured Gemini models failed to return content');
}

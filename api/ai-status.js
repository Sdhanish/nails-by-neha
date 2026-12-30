// dhanish — 30-12-2026: Vercel Serverless endpoint for AI Stylist health/status check

import { getGeminiApiKey, sendJson } from './_lib/gemini.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return sendJson(res, 405, { error: 'METHOD_NOT_ALLOWED', message: 'Use GET for this endpoint.' });
  }

  const apiKey = getGeminiApiKey();
  return sendJson(res, 200, {
    status: 'ok',
    hasApiKey: Boolean(apiKey),
    provider: 'Google Gemini Multimodal',
    model: 'gemini-flash-lite-latest',
    fallbackModel: 'gemini-3.5-flash',
    maxFileSizeMb: 5,
    supportedMimes: ['image/jpeg', 'image/png', 'image/webp'],
  });
}

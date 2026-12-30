// dhanish — 30-12-2026: Vercel Serverless endpoint for compact Aria Stylist chat assistant

import {
  MAX_CHAT_BODY_BYTES,
  callGeminiApi,
  checkRateLimit,
  getGeminiApiKey,
  readJsonBody,
  sendJson,
} from './_lib/gemini.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return sendJson(res, 405, { error: 'METHOD_NOT_ALLOWED', message: 'Use POST for this endpoint.' });
  }

  const rate = checkRateLimit(req, { key: 'ai-chat', limit: 25, windowMs: 60_000 });
  if (!rate.allowed) {
    res.setHeader('Retry-After', String(rate.retryAfterSec));
    return sendJson(res, 429, {
      error: 'RATE_LIMITED',
      message: 'Too many chat requests. Please pause briefly before sending another message.',
    });
  }

  try {
    const parsedBody = await readJsonBody(req, MAX_CHAT_BODY_BYTES);
    if (!parsedBody.ok) {
      return sendJson(res, parsedBody.status, { error: parsedBody.error, message: parsedBody.message });
    }

    const { message, history = [], context = {} } = parsedBody.data || {};
    if (!message || typeof message !== 'string' || message.trim().length === 0 || message.length > 1000) {
      return sendJson(res, 400, {
        error: 'INVALID_MESSAGE',
        message: 'A message between 1 and 1000 characters is required.',
      });
    }

    const apiKey = getGeminiApiKey();
    if (!apiKey) {
      return sendJson(res, 200, {
        reply: "I'd love to help you style your nails! Live AI consultations are currently unavailable while the server key is not configured.",
        suggestedDesign: null,
      });
    }

    const currentDesign = context.currentDesign || {};
    const analysis = context.analysisResult?.analysis;

    const systemPrompt = `You are Aria, an exquisite, warm, and knowledgeable virtual fashion-beauty stylist at "Nails & Lashes by Neha" luxury atelier.
Your role:
- Guide clients on selecting nail shapes, lengths, colors, and finishes tailored to their hands, skin tone, outfits, and occasions.
- Tone: Warm, chic, concise, encouraging luxury boutique feel. Keep replies to 2-3 sentences maximum.
- Current 3D Hand Preview: Shape=${currentDesign.shape || 'Almond'}, Length=${currentDesign.length || 'Medium'}, Color=${currentDesign.color || 'Blush Rose'}, Finish=${currentDesign.finish || 'Glossy'}.
${analysis ? `Client Hand Scan Observations: Shape=${analysis.visibleNailShape}, Nail Bed=${analysis.nailBedProportion}, Skin Tone Harmony=${analysis.skinToneHarmony}.` : ''}

Available 3D Studio Options:
- Shapes: "Almond", "Oval", "Square", "Coffin", "Stiletto"
- Lengths: "Short", "Medium", "Long"
- Finishes: "Glossy", "Matte", "Chrome", "Glitter", "Cat Eye", "French Tip"

Return strictly valid JSON:
{
  "reply": "Your warm, concise response (1-3 sentences).",
  "suggestedDesign": {
    "name": "Design Name",
    "shape": "Almond" | "Oval" | "Square" | "Coffin" | "Stiletto",
    "length": "Short" | "Medium" | "Long",
    "color": "Color Name",
    "colorHex": "#E8A0BF",
    "finish": "Glossy" | "Matte" | "Chrome" | "Glitter" | "Cat Eye" | "French Tip"
  }
}
Set "suggestedDesign": null for greetings or general questions.`;

    const contents = [
      { role: 'user', parts: [{ text: systemPrompt }] },
      {
        role: 'model',
        parts: [
          {
            text: JSON.stringify({
              reply: "Bonjour! I'm Aria, your personal stylist at Nails & Lashes by Neha. Tell me about your dream look or event.",
              suggestedDesign: null,
            }),
          },
        ],
      },
    ];

    if (Array.isArray(history)) {
      for (const turn of history.slice(-6)) {
        if (turn?.text && turn?.role) {
          contents.push({
            role: turn.role === 'user' ? 'user' : 'model',
            parts: [{ text: typeof turn.text === 'object' ? JSON.stringify(turn.text) : String(turn.text).slice(0, 600) }],
          });
        }
      }
    }

    contents.push({ role: 'user', parts: [{ text: message.trim() }] });

    let textResponse = null;
    try {
      const geminiRes = await callGeminiApi(apiKey, {
        contents,
        generationConfig: { response_mime_type: 'application/json', temperature: 0.7 },
      });
      textResponse = geminiRes.text;
    } catch {
      // Fallback handled below
    }

    let parsed = {
      reply: 'A medium almond silhouette in soft blush or milky glazed finish brings out timeless elegance.',
      suggestedDesign: {
        name: 'Everyday Glazed Almond',
        shape: 'Almond',
        length: 'Medium',
        color: 'Blush Rose',
        colorHex: '#E8A0BF',
        finish: 'Glossy',
      },
    };

    try {
      if (textResponse) parsed = JSON.parse(textResponse);
    } catch {
      if (textResponse) parsed.reply = textResponse;
    }

    return sendJson(res, 200, parsed);
  } catch {
    return sendJson(res, 500, {
      reply: "I'm right here with you! Classic almond or oval shapes with a radiant blush gloss are always flattering.",
      suggestedDesign: null,
    });
  }
}

// dhanish — 30-12-2026: Vercel Serverless endpoint for hand photograph analysis (preserves AI Stylist contract)

import {
  ALLOWED_IMAGE_MIMES,
  MAX_ANALYSIS_BODY_BYTES,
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

  const rate = checkRateLimit(req, { key: 'ai-nail-analysis', limit: 12, windowMs: 60_000 });
  if (!rate.allowed) {
    res.setHeader('Retry-After', String(rate.retryAfterSec));
    return sendJson(res, 429, {
      error: 'RATE_LIMITED',
      message: 'Too many analysis requests. Please wait a moment and try again.',
    });
  }

  try {
    const parsedBody = await readJsonBody(req, MAX_ANALYSIS_BODY_BYTES);
    if (!parsedBody.ok) {
      return sendJson(res, parsedBody.status, { error: parsedBody.error, message: parsedBody.message });
    }

    const { imageBase64, mimeType, hand, preferences } = parsedBody.data || {};

    if (!imageBase64 || typeof imageBase64 !== 'string' || !mimeType || typeof mimeType !== 'string') {
      return sendJson(res, 400, {
        error: 'MISSING_DATA',
        message: 'A valid photograph (imageBase64 and mimeType) is required.',
      });
    }

    if (!ALLOWED_IMAGE_MIMES.includes(mimeType.toLowerCase())) {
      return sendJson(res, 400, {
        error: 'UNSUPPORTED_FORMAT',
        message: 'Unsupported image format. Please upload JPG, PNG, or WebP.',
      });
    }

    const apiKey = getGeminiApiKey();
    if (!apiKey) {
      return sendJson(res, 503, {
        error: 'AI_NOT_CONFIGURED',
        message: 'AI hand analysis service is not configured on this server.',
      });
    }

    const cleanBase64 = imageBase64.replace(/^data:image\/[a-zA-Z+]+;base64,/, '');

    const systemPrompt = `You are Aria, luxury personal nail stylist and fashion-beauty consultant at "Nails & Lashes by Neha" atelier.
Analyze the visible human hand photograph carefully.

TASK 1: High-Precision Hand & Fingernail Detection
1. Identify Hand Orientation & Anatomy:
   - Identify whether this is the "left" or "right" hand.
   - Identify overall hand orientation angle (in degrees, where -90 is pointing straight up).
   - Identify visible fingers (thumb, index, middle, ring, pinky) and any occluded fingers.
2. Locate Individual Fingernail Boundaries:
   For every genuinely visible nail plate, locate precise normalized coordinates (0.0 to 1.0, where 0,0 is top-left and 1,1 is bottom-right):
   - cuticle: { x, y } — the center of the proximal nail fold (cuticle base)
   - tip: { x, y } — center of the distal free edge
   - left: { x, y } — left lateral nail groove
   - right: { x, y } — right lateral nail groove
   - center: { x, y } — center point of the natural nail bed
   - orientationDeg: angle in degrees along finger axis from cuticle to tip (-180 to +180, where -90 is pointing up)
   - isDetected: boolean (true if nail plate is clearly visible, false if occluded, out of frame, or cut off)
   - confidence: float between 0.0 and 1.0 (set to 0.0 if not detected)
   - naturalShape: "Almond" | "Square" | "Oval" | "Round" | "Short Natural"
   - curvature: "Flat" | "Gentle C-Curve" | "Pronounced Arch"
   - estimatedSizeIndex: standard press-on tip mold index (0 = largest thumb 18mm .. 9 = 8mm pinky)
   - widthMmEstimated: relative estimated width in mm
   - lengthMmEstimated: relative estimated natural nail bed length in mm
3. Do NOT invent or hallucinate nails that are hidden or out of frame. If a finger or nail is obscured, cut off, or not visible, set "isDetected": false and "confidence": 0.

TASK 2: Sizing & Catalogue Recommendations
1. Analyze overall hand proportions and skin tone harmony.
2. Recommend overall kit size (XS, S, M, or L).
3. Provide 3 matching press-on nail recommendations tailored to the client's measured hand.

User preferences:
- Hand: ${hand || 'Not specified'}
- Occasion: ${preferences?.occasion || 'Everyday'}
- Preferred length: ${preferences?.length || 'No preference'}
- Preferred shape: ${preferences?.shape || 'No preference'}
- Preferred style: ${preferences?.style || 'Elegant'}

Return strictly valid JSON adhering to the schema with keys: hand, handOrientation, handAngleDeg, visibleNailCount, fingersVisible, occludedFingers, detectedNails, analysis, recommendations.`;

    const geminiRequestBody = {
      contents: [
        {
          parts: [
            { text: systemPrompt },
            {
              inline_data: {
                mime_type: mimeType,
                data: cleanBase64,
              },
            },
          ],
        },
      ],
      generationConfig: {
        response_mime_type: 'application/json',
        temperature: 0.2,
      },
    };

    const tGeminiStart = Date.now();
    let geminiResult;
    try {
      geminiResult = await callGeminiApi(apiKey, geminiRequestBody);
    } catch {
      return sendJson(res, 502, {
        error: 'AI_PROVIDER_ERROR',
        message: 'AI analysis service is temporarily busy. Please try again in a moment.',
      });
    }

    let parsedResult;
    try {
      parsedResult = JSON.parse(geminiResult.text);
    } catch {
      return sendJson(res, 502, {
        error: 'MALFORMED_AI_OUTPUT',
        message: 'AI returned non-JSON text. Please try again with a clearer photograph.',
      });
    }

    const sanitizedNails = [];
    if (Array.isArray(parsedResult.detectedNails)) {
      const clamp = (val) => Math.max(0.005, Math.min(0.995, val));
      const defaultSizeMap = { thumb: 1, index: 4, middle: 3, ring: 5, pinky: 7 };
      const defaultMmMap = { thumb: 16.0, index: 13.0, middle: 14.0, ring: 12.0, pinky: 10.0 };

      for (const nail of parsedResult.detectedNails) {
        if (
          nail &&
          nail.cuticle && typeof nail.cuticle.x === 'number' && typeof nail.cuticle.y === 'number' &&
          nail.tip && typeof nail.tip.x === 'number' && typeof nail.tip.y === 'number' &&
          nail.left && typeof nail.left.x === 'number' && typeof nail.left.y === 'number' &&
          nail.right && typeof nail.right.x === 'number' && typeof nail.right.y === 'number'
        ) {
          const fingerName = String(nail.finger || 'finger').toLowerCase();
          const dx = clamp(nail.tip.x) - clamp(nail.cuticle.x);
          const dy = clamp(nail.tip.y) - clamp(nail.cuticle.y);
          const lengthNorm = Math.hypot(dx, dy);
          const wx = clamp(nail.right.x) - clamp(nail.left.x);
          const wy = clamp(nail.right.y) - clamp(nail.left.y);
          const widthNorm = Math.hypot(wx, wy);
          const isDetected = nail.isDetected !== false && (typeof nail.confidence !== 'number' || nail.confidence > 0.1);

          sanitizedNails.push({
            finger: fingerName,
            isDetected,
            cuticle: { x: clamp(nail.cuticle.x), y: clamp(nail.cuticle.y) },
            tip: { x: clamp(nail.tip.x), y: clamp(nail.tip.y) },
            left: { x: clamp(nail.left.x), y: clamp(nail.left.y) },
            right: { x: clamp(nail.right.x), y: clamp(nail.right.y) },
            center:
              nail.center && typeof nail.center.x === 'number'
                ? { x: clamp(nail.center.x), y: clamp(nail.center.y) }
                : {
                    x: (clamp(nail.cuticle.x) + clamp(nail.tip.x)) / 2,
                    y: (clamp(nail.cuticle.y) + clamp(nail.tip.y)) / 2,
                  },
            orientationDeg: typeof nail.orientationDeg === 'number' ? nail.orientationDeg : -90,
            confidence: typeof nail.confidence === 'number' ? Math.max(0.1, Math.min(1.0, nail.confidence)) : 0.85,
            naturalShape: nail.naturalShape || 'Almond',
            curvature: nail.curvature || 'Gentle C-Curve',
            estimatedSizeIndex:
              typeof nail.estimatedSizeIndex === 'number' ? nail.estimatedSizeIndex : (defaultSizeMap[fingerName] ?? 4),
            widthMmEstimated:
              typeof nail.widthMmEstimated === 'number' ? nail.widthMmEstimated : (defaultMmMap[fingerName] ?? 13.0),
            lengthMmEstimated: typeof nail.lengthMmEstimated === 'number' ? nail.lengthMmEstimated : 14.0,
            widthNorm,
            lengthNorm,
            aspectRatio: widthNorm > 0 ? lengthNorm / widthNorm : 1.1,
          });
        }
      }
    }

    parsedResult.detectedNails = sanitizedNails;
    parsedResult.hand = parsedResult.hand || 'right';
    parsedResult.visibleNailCount = sanitizedNails.length;

    return sendJson(res, 200, {
      status: 'SUCCESS',
      data: parsedResult,
      timings: {
        geminiElapsedMs: geminiResult.elapsedMs,
        model: geminiResult.model,
        totalServerElapsedMs: Date.now() - tGeminiStart,
      },
    });
  } catch {
    return sendJson(res, 500, {
      error: 'INTERNAL_SERVER_ERROR',
      message: 'An error occurred during image processing.',
    });
  }
}

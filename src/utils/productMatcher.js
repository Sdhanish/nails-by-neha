import { PRODUCTS } from '../data/products';

/**
 * Matches AI nail recommendations against real products in the catalog.
 * 
 * Never invents fake products, prices, or availability.
 * Reuses actual products from src/data/products.js.
 */
export function matchProductsToRecommendation(recommendation, limit = 3) {
  if (!recommendation) return [];

  const recShape = (recommendation.shape || '').toLowerCase();
  const recLength = (recommendation.length || '').toLowerCase();
  const recFinish = (recommendation.finish || '').toLowerCase();
  const recOccasion = (recommendation.occasion || '').toLowerCase();
  const recColor = (recommendation.color || '').toLowerCase();

  const scored = PRODUCTS.map((product) => {
    let score = 0;
    const matchReasons = [];

    // 1. Shape match (+3 points)
    const prodShape = (product.shape || '').toLowerCase();
    const availableShapes = (product.availableShapes || []).map((s) => s.toLowerCase());
    if (prodShape === recShape || availableShapes.includes(recShape)) {
      score += 3;
      matchReasons.push(`${recommendation.shape} shape`);
    }

    // 2. Finish match (+3 points)
    const prodFinish = (product.finish || '').toLowerCase();
    const availableFinishes = (product.availableFinishes || []).map((f) => f.toLowerCase());
    if (prodFinish === recFinish || availableFinishes.includes(recFinish)) {
      score += 3;
      matchReasons.push(`${recommendation.finish} finish`);
    }

    // 3. Length match (+2 points)
    const prodLength = (product.length || '').toLowerCase();
    const availableLengths = (product.availableLengths || []).map((l) => l.toLowerCase());
    if (prodLength === recLength || availableLengths.includes(recLength)) {
      score += 2;
      matchReasons.push(`${recommendation.length} length`);
    }

    // 4. Occasion match (+2 points)
    const prodOccasion = (product.occasion || '').toLowerCase();
    if (prodOccasion === recOccasion) {
      score += 2;
      matchReasons.push(`${recommendation.occasion} style`);
    }

    // 5. Color or tag match (+2 points)
    const prodTags = (product.tags || []).map((t) => t.toLowerCase());
    const prodDesc = (product.description || '').toLowerCase() + ' ' + product.name.toLowerCase();
    if (
      (recColor && prodTags.some((t) => recColor.includes(t) || t.includes(recColor))) ||
      (recColor && prodDesc.includes(recColor))
    ) {
      score += 2;
      matchReasons.push('complementary shade palette');
    }

    return {
      product,
      score,
      matchReasons,
    };
  });

  // Filter to items that have at least some match score (>0), sort descending by score
  const matched = scored
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score);

  return matched.slice(0, limit).map((m) => ({
    ...m.product,
    matchScore: m.score,
    matchReasonText: m.matchReasons.join(' • '),
  }));
}

/**
 * Finds top overall matched products for an entire AI analysis result.
 */
export function matchProductsForAnalysis(analysisResult, limit = 4) {
  if (!analysisResult?.recommendations?.length) return [];

  const matchedMap = new Map();

  analysisResult.recommendations.forEach((rec) => {
    const matches = matchProductsToRecommendation(rec, 2);
    matches.forEach((p) => {
      if (!matchedMap.has(p.id)) {
        matchedMap.set(p.id, p);
      }
    });
  });

  return Array.from(matchedMap.values()).slice(0, limit);
}

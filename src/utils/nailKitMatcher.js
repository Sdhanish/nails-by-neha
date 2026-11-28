/**
 * Press-On Nail Kit Matching & Sizing Engine
 * 
 * Compares detected individual nail measurements with standard press-on
 * salon sizing tables and matches products from the existing catalog.
 */

// Industry standard press-on nail width chart (in millimeters)
export const SALON_SIZE_TABLE = {
  XS: {
    label: 'XS (Petite)',
    thumb: 14,
    index: 11,
    middle: 12,
    ring: 10,
    pinky: 8,
    tipIndices: [3, 6, 5, 7, 9],
  },
  S: {
    label: 'S (Small)',
    thumb: 15,
    index: 12,
    middle: 13,
    ring: 11,
    pinky: 9,
    tipIndices: [2, 5, 4, 6, 8],
  },
  M: {
    label: 'M (Medium / Universal)',
    thumb: 16,
    index: 13,
    middle: 14,
    ring: 12,
    pinky: 10,
    tipIndices: [1, 4, 3, 5, 7],
  },
  L: {
    label: 'L (Large)',
    thumb: 17,
    index: 14,
    middle: 15,
    ring: 13,
    pinky: 11,
    tipIndices: [0, 3, 2, 4, 6],
  },
};

/**
 * Match individual detected nails to the closest standard kit size
 * @param {Array} detectedNails 
 * @returns {Object} Sizing match result
 */
export function matchNailKitSizes(detectedNails = []) {
  if (!detectedNails || detectedNails.length === 0) {
    return {
      recommendedSize: 'M',
      recommendedSizeLabel: SALON_SIZE_TABLE.M.label,
      tipIndices: SALON_SIZE_TABLE.M.tipIndices,
      isEstimated: true,
      perFinger: [],
      note: 'Every atelier kit includes 30 nails in 15 sizes to ensure guaranteed custom fit at home.',
    };
  }

  // Find width for each finger
  const fingerWidths = {};
  detectedNails.forEach((n) => {
    const fName = String(n.finger || '').toLowerCase();
    // Use widthMmEstimated if provided, otherwise estimate from coordinates
    let widthMm = n.widthMmEstimated;
    if (!widthMm && n.left && n.right) {
      const wx = n.right.x - n.left.x;
      const wy = n.right.y - n.left.y;
      const wNorm = Math.hypot(wx, wy);
      widthMm = Math.round(wNorm * 165 * 10) / 10;
    } else if (!widthMm && n.widthNorm) {
      widthMm = Math.round(n.widthNorm * 165 * 10) / 10;
    }
    fingerWidths[fName] = widthMm || 13;
  });

  // Calculate distance to each size profile
  let bestSize = 'M';
  let minDiff = Infinity;

  Object.entries(SALON_SIZE_TABLE).forEach(([sizeKey, sizeData]) => {
    let diff = 0;
    let count = 0;

    if (fingerWidths.thumb) { diff += Math.abs(fingerWidths.thumb - sizeData.thumb); count++; }
    if (fingerWidths.index) { diff += Math.abs(fingerWidths.index - sizeData.index); count++; }
    if (fingerWidths.middle) { diff += Math.abs(fingerWidths.middle - sizeData.middle); count++; }
    if (fingerWidths.ring) { diff += Math.abs(fingerWidths.ring - sizeData.ring); count++; }
    if (fingerWidths.pinky) { diff += Math.abs(fingerWidths.pinky - sizeData.pinky); count++; }

    const avgDiff = count > 0 ? diff / count : 999;
    if (avgDiff < minDiff) {
      minDiff = avgDiff;
      bestSize = sizeKey;
    }
  });

  const sizeProfile = SALON_SIZE_TABLE[bestSize];

  // Build per-finger breakdown
  const perFinger = ['thumb', 'index', 'middle', 'ring', 'pinky'].map((fingerName, idx) => {
    const measuredMm = fingerWidths[fingerName] || sizeProfile[fingerName];
    const tipIndex = sizeProfile.tipIndices[idx];
    const targetMm = sizeProfile[fingerName];
    const variance = Math.abs(measuredMm - targetMm);

    return {
      finger: fingerName,
      displayName: fingerName.charAt(0).toUpperCase() + fingerName.slice(1),
      measuredWidthMm: measuredMm.toFixed(1),
      targetWidthMm: targetMm,
      tipIndex,
      fitQuality: variance <= 0.6 ? 'Exact Fit' : 'Comfort Match',
    };
  });

  return {
    recommendedSize: bestSize,
    recommendedSizeLabel: sizeProfile.label,
    tipIndices: sizeProfile.tipIndices,
    isEstimated: true,
    perFinger,
    note: 'Relative photo estimation. All 30 nails (15 sizes) are included in every box for guaranteed fit.',
  };
}

/**
 * Score and rank catalogue products against client hand analysis
 * @param {Array} detectedNails 
 * @param {Object} analysis 
 * @param {Array} catalogueProducts 
 * @returns {Array} Top matching products with match scores
 */
export function matchCatalogueKits(detectedNails = [], analysis = {}, catalogueProducts = []) {
  if (!catalogueProducts || catalogueProducts.length === 0) return [];

  const targetShape = (analysis.visibleNailShape || 'Almond').toLowerCase();
  const targetLength = (analysis.approximateNailLength || 'Medium').toLowerCase();
  const skinTone = (analysis.skinToneHarmony || 'Warm Glow').toLowerCase();

  const scored = catalogueProducts.map((product) => {
    let score = 70; // baseline

    const pShape = (product.shape || '').toLowerCase();
    const pLength = (product.length || '').toLowerCase();
    const pFinish = (product.finish || '').toLowerCase();
    const pText = `${product.name} ${(product.tags || []).join(' ')} ${product.shortDescription || ''}`.toLowerCase();

    // 1. Shape Compatibility (up to +15 pts)
    if (pShape === targetShape) {
      score += 15;
    } else if (product.availableShapes?.some((s) => s.toLowerCase() === targetShape)) {
      score += 10;
    }

    // 2. Length Suitability (up to +10 pts)
    if (pLength === targetLength) {
      score += 10;
    } else if (product.availableLengths?.some((l) => l.toLowerCase() === targetLength)) {
      score += 7;
    }

    // 3. Skin Tone & Color Harmony (up to +10 pts)
    if (skinTone.includes('warm') && (pText.includes('blush') || pText.includes('gold') || pText.includes('nude') || pText.includes('cherry'))) {
      score += 10;
    } else if (skinTone.includes('cool') && (pText.includes('french') || pText.includes('pink') || pText.includes('chrome'))) {
      score += 10;
    } else {
      score += 5;
    }

    // 4. Bestseller / Rating bonus (up to +5 pts)
    if (product.isBestseller) score += 3;
    if (product.rating >= 4.8) score += 2;

    score = Math.min(99, Math.max(75, Math.round(score)));

    // Derive suitable style parameters to apply to photo
    let applyColorHex = '#E8A0BF';
    if (pText.includes('cherry') || pText.includes('crimson') || pText.includes('bordeaux')) applyColorHex = '#5E0B15';
    else if (pText.includes('burgundy') || pText.includes('wine')) applyColorHex = '#4A1521';
    else if (pText.includes('french') || pText.includes('white') || pText.includes('milky')) applyColorHex = '#F5ECE8';
    else if (pText.includes('nude')) applyColorHex = '#D8B4A6';
    else if (pText.includes('champagne') || pText.includes('gold')) applyColorHex = '#E5D3B3';
    else if (pText.includes('rose gold')) applyColorHex = '#B76E79';
    else if (pText.includes('black')) applyColorHex = '#1E1A1D';
    else if (pText.includes('pink')) applyColorHex = '#F4C2C2';

    let applyFinish = 'Glossy';
    if (pFinish.includes('french')) applyFinish = 'French Tip';
    else if (pFinish.includes('chrome')) applyFinish = 'Chrome';
    else if (pFinish.includes('matte')) applyFinish = 'Matte';
    else if (pFinish.includes('glitter')) applyFinish = 'Glitter';
    else if (pFinish.includes('cat')) applyFinish = 'Cat Eye';

    return {
      ...product,
      matchScore: score,
      recommendedShape: product.shape || 'Almond',
      recommendedLength: product.length || 'Medium',
      recommendedFinish: applyFinish,
      recommendedColorHex: applyColorHex,
      sizeSummary: `Size ${analysis.recommendedKitSize || 'M'} (Universal Kit with 30 Nails)`,
    };
  });

  // Sort descending by matchScore
  return scored.sort((a, b) => b.matchScore - a.matchScore);
}

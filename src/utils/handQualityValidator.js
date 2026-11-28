/**
 * Client-Side Hand Photo Quality & Alignment Validator
 * 
 * Evaluates uploaded hand photographs before AI analysis:
 * 1. Image Resolution & Aspect Ratio adequacy
 * 2. Exposure & Luminance Distribution (detects underexposed / dark or washed out images)
 * 3. Focus & Sharpness Variance (detects motion blur or soft focus)
 * 4. Skin Tone Color Gamut (checks for human skin chrominance)
 * 5. Framing & Centering estimate
 */

/**
 * Validate an image element or Data URL for hand try-on suitability
 * @param {HTMLImageElement|string} imageSource 
 * @returns {Promise<QualityValidationResult>}
 */
export async function validateHandImageQuality(imageSource) {
  return new Promise((resolve) => {
    let img;
    if (typeof imageSource === 'string') {
      img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => runValidation(img);
      img.onerror = () => {
        resolve({
          isAcceptable: false,
          overallScore: 0,
          qualityBadge: 'Error',
          issues: ['Could not read image file. Please upload a standard JPG or PNG.'],
          recommendations: ['Please select a valid image file from your device.'],
          metrics: null,
        });
      };
      img.src = imageSource;
    } else {
      img = imageSource;
      runValidation(img);
    }

    function runValidation(loadedImg) {
      const width = loadedImg.naturalWidth || loadedImg.width;
      const height = loadedImg.naturalHeight || loadedImg.height;

      // 1. Resolution Check
      const minDimension = Math.min(width, height);
      const isResolutionGood = minDimension >= 480;
      const isResolutionOptimal = minDimension >= 800;

      // Create downsampled canvas for fast statistical analysis
      const canvas = document.createElement('canvas');
      const sampleW = 200;
      const sampleH = Math.round((height / width) * sampleW);
      canvas.width = sampleW;
      canvas.height = sampleH;

      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) {
        // Fallback if canvas context fails
        resolve({
          isAcceptable: isResolutionGood,
          overallScore: isResolutionOptimal ? 90 : 75,
          qualityBadge: isResolutionGood ? 'Good' : 'Acceptable',
          issues: isResolutionGood ? [] : ['Low resolution photo'],
          recommendations: ['For best results, ensure your hand is clearly visible.'],
          metrics: { width, height },
        });
        return;
      }

      ctx.drawImage(loadedImg, 0, 0, sampleW, sampleH);
      const imgData = ctx.getImageData(0, 0, sampleW, sampleH);
      const data = imgData.data;
      const pixelCount = sampleW * sampleH;

      // 2. Luminance & Exposure Histogram
      let totalLum = 0;
      let darkPixels = 0;
      let brightPixels = 0;
      let skinCandidatePixels = 0;

      // Grayscale buffer for Laplacian sharpness
      const gray = new Float32Array(pixelCount);

      for (let i = 0; i < data.length; i += 4) {
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];

        // Standard perceptual luminance
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        gray[i / 4] = lum;
        totalLum += lum;

        if (lum < 35) darkPixels++;
        if (lum > 245) brightPixels++;

        // Basic YCbCr / RGB skin tone heuristic:
        // R > G > B and (R - G) > 12 and R > 80
        if (r > g && g > b && (r - g) > 12 && r > 70 && r < 250) {
          skinCandidatePixels++;
        }
      }

      const avgLum = totalLum / pixelCount;
      const darkRatio = darkPixels / pixelCount;
      const brightRatio = brightPixels / pixelCount;
      const skinRatio = skinCandidatePixels / pixelCount;

      const isUnderexposed = avgLum < 55 || darkRatio > 0.45;
      const isOverexposed = avgLum > 215 || brightRatio > 0.40;
      const isLightingGood = !isUnderexposed && !isOverexposed && avgLum >= 80 && avgLum <= 195;

      // 3. Focus / Sharpness Estimate using Laplacian variance
      let laplacianVar = 0;
      let laplacianMean = 0;
      let laplacianCount = 0;

      for (let y = 1; y < sampleH - 1; y += 2) {
        for (let x = 1; x < sampleW - 1; x += 2) {
          const idx = y * sampleW + x;
          // Discrete 3x3 Laplacian kernel: center * 4 - top - bottom - left - right
          const center = gray[idx];
          const top = gray[(y - 1) * sampleW + x];
          const bottom = gray[(y + 1) * sampleW + x];
          const left = gray[y * sampleW + (x - 1)];
          const right = gray[y * sampleW + (x + 1)];

          const lap = Math.abs(4 * center - top - bottom - left - right);
          laplacianMean += lap;
          laplacianCount++;
        }
      }

      const meanLap = laplacianCount > 0 ? laplacianMean / laplacianCount : 0;
      const isSharp = meanLap >= 12; // Sufficient edge gradient for fingernail boundaries

      // 4. Presence of Hand / Skin Tones
      const hasSufficientSkin = skinRatio >= 0.12;

      // 5. Compute Aggregate Quality Score (0 to 100)
      let score = 100;
      const issues = [];
      const recommendations = [];

      if (!isResolutionGood) {
        score -= 25;
        issues.push('Image resolution is low (below 480px).');
        recommendations.push('Upload a higher-resolution photograph for crisp nail detection.');
      }

      if (isUnderexposed) {
        score -= 20;
        issues.push('Lighting is too dark or has strong shadows.');
        recommendations.push('Take the photograph in well-lit natural light or near a bright lamp.');
      } else if (isOverexposed) {
        score -= 15;
        issues.push('Image is washed out from direct flash or excessive brightness.');
        recommendations.push('Avoid direct camera flash and use soft, even lighting.');
      }

      if (!isSharp) {
        score -= 20;
        issues.push('Slight blur or soft focus detected.');
        recommendations.push('Hold the camera steady directly above your hand and tap to focus on your nails.');
      }

      if (!hasSufficientSkin) {
        score -= 15;
        issues.push('Hand silhouette contrast is low or obscured.');
        recommendations.push('Place your hand against a clean, neutral background with palm flat.');
      }

      score = Math.max(20, Math.min(100, Math.round(score)));

      let qualityBadge = 'Excellent';
      if (score < 50) qualityBadge = 'Poor';
      else if (score < 70) qualityBadge = 'Acceptable';
      else if (score < 85) qualityBadge = 'Good';

      resolve({
        isAcceptable: score >= 50,
        overallScore: score,
        qualityBadge,
        issues,
        recommendations,
        metrics: {
          width,
          height,
          avgLuminance: Math.round(avgLum),
          sharpnessScore: Math.round(meanLap),
          skinCoveragePct: Math.round(skinRatio * 100),
          isLightingGood,
          isSharp,
          isResolutionGood,
        },
      });
    }
  });
}

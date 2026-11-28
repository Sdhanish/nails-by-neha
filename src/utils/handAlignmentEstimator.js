/**
 * Hand Alignment & Transform Estimator
 * 
 * Reuses MediaPipe hand landmark detection to compute recommended
 * position (panX, panY), scale, and rotation angle to automatically
 * frame the customer's hand comfortably inside the reference hand guide.
 */

import { detectHandLandmarks } from './handLandmarker';

/**
 * Estimate optimal hand alignment parameters from an HTMLImageElement
 * @param {HTMLImageElement} imageElement
 * @param {number} viewportWidth - Width of the alignment container
 * @param {number} viewportHeight - Height of the alignment container
 * @returns {Promise<{ success: boolean, panX: number, panY: number, scale: number, rotation: number, confidence: number, landmarks?: Array }>}
 */
export async function estimateHandAlignment(imageElement, viewportWidth = 400, viewportHeight = 500) {
  if (!imageElement) {
    return { success: false, reason: 'No image element provided' };
  }

  try {
    const result = await detectHandLandmarks(imageElement);
    if (!result || !result.success || !result.landmarks || result.landmarks.length < 21) {
      return {
        success: false,
        reason: result?.reason || 'No hand landmarks detected. Please adjust position manually.',
        panX: 0,
        panY: 0,
        scale: 1.0,
        rotation: 0,
        confidence: 0,
      };
    }

    const lm = result.landmarks;

    // 1. Landmark Key Points (Normalized 0..1 in raw image space)
    const wrist = lm[0];
    const thumbTip = lm[4];
    const indexMcp = lm[5];
    const indexTip = lm[8];
    const middleMcp = lm[9];
    const middleTip = lm[12];
    const ringTip = lm[16];
    const pinkyMcp = lm[17];
    const pinkyTip = lm[20];

    // 2. Palm Centroid
    const palmX = (wrist.x + indexMcp.x + middleMcp.x + lm[13].x + pinkyMcp.x) / 5;
    const palmY = (wrist.y + indexMcp.y + middleMcp.y + lm[13].y + pinkyMcp.y) / 5;

    // 3. Hand Direction & Rotation Angle
    // Vector from wrist to middle finger tip defines hand direction
    const vx = middleTip.x - wrist.x;
    const vy = middleTip.y - wrist.y;
    const rawAngleRad = Math.atan2(vy, vx);
    const rawAngleDeg = (rawAngleRad * 180) / Math.PI;

    // Reference guide hand points straight up (-90 degrees)
    // Desired rotation to make hand upright:
    let rotation = -90 - rawAngleDeg;
    // Normalize rotation to range [-180, 180]
    while (rotation > 180) rotation -= 360;
    while (rotation < -180) rotation += 360;

    // Limit extreme flips for stability (customer hands are usually roughly pointing up/diagonal)
    if (Math.abs(rotation) > 135) {
      // Hand may be inverted; rotate by 180 if upside down
      rotation = rotation > 0 ? rotation - 180 : rotation + 180;
    }

    // 4. Hand Span & Scale
    // Distance from wrist to middle fingertip
    const handLength = Math.hypot(vx, vy);

    // Bounding box of hand
    const xs = lm.map(p => p.x);
    const ys = lm.map(p => p.y);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const handBoxHeight = maxY - minY;
    const handBoxWidth = maxX - minX;

    // Target hand length in reference guide is ~60% of viewport height
    const targetLengthFraction = 0.58;
    const effectiveSpan = Math.max(handLength, handBoxHeight * 0.85);

    let recommendedScale = targetLengthFraction / Math.max(0.15, effectiveSpan);
    // Clamp scale to comfortable bounds [0.65, 2.2]
    recommendedScale = Math.max(0.65, Math.min(2.2, recommendedScale));

    // 5. Target Center in Reference Guide Viewport
    // In our SVG guide, the palm center is around (50% X, 56% Y)
    const targetGuideNormX = 0.50;
    const targetGuideNormY = 0.56;

    // Calculate displacement needed to center palm at guide palm
    // Image coordinate (palmX, palmY) relative to image center (0.5, 0.5)
    const imgAspect = (imageElement.naturalWidth || 800) / (imageElement.naturalHeight || 800);
    const viewAspect = viewportWidth / viewportHeight;

    // Base rendered image size in viewport (object-fit: contain equivalent)
    let baseImgW, baseImgH;
    if (imgAspect > viewAspect) {
      baseImgW = viewportWidth;
      baseImgH = viewportWidth / imgAspect;
    } else {
      baseImgH = viewportHeight;
      baseImgW = viewportHeight * imgAspect;
    }

    // Rotation angle in radians for coordinate displacement rotation
    const rotRad = (rotation * Math.PI) / 180;
    const cosR = Math.cos(rotRad);
    const sinR = Math.sin(rotRad);

    // Vector from image center to detected palm in image pixels
    const relX = (palmX - 0.5) * baseImgW;
    const relY = (palmY - 0.5) * baseImgH;

    // Rotated palm position offset
    const rotatedPalmX = (relX * cosR - relY * sinR) * recommendedScale;
    const rotatedPalmY = (relX * sinR + relY * cosR) * recommendedScale;

    // Target position in viewport relative to viewport center
    const targetPxX = (targetGuideNormX - 0.5) * viewportWidth;
    const targetPxY = (targetGuideNormY - 0.5) * viewportHeight;

    // Final pan required
    const panX = Math.round(targetPxX - rotatedPalmX);
    const panY = Math.round(targetPxY - rotatedPalmY);

    return {
      success: true,
      panX,
      panY,
      scale: Number(recommendedScale.toFixed(2)),
      rotation: Math.round(rotation),
      confidence: 0.92,
      handedness: result.handedness || 'right',
      palmCenter: { x: palmX, y: palmY },
      handLength,
      landmarks: lm,
    };
  } catch (err) {
    console.warn('[estimateHandAlignment] Estimation error:', err);
    return {
      success: false,
      reason: err.message,
      panX: 0,
      panY: 0,
      scale: 1.0,
      rotation: 0,
      confidence: 0,
    };
  }
}

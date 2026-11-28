import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import {
  Sparkles,
  RotateCcw,
  Download,
  Eye,
  EyeOff,
  Move,
  Check,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Sliders,
  ChevronLeft,
  ChevronRight,
  Info,
  Camera,
  RefreshCw,
  Undo2,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react';
import { validateNailRegion } from '../../utils/nailVisionDetector';
import { render3DNail, ANATOMICAL_FINGER_FACTORS } from '../../utils/nail3DRenderer';
import FingerAlignmentWorkspace from './FingerAlignmentWorkspace';

/**
 * High-Precision Real Photo Nail Try-On Component
 * 
 * Features:
 * - Overlays parametric nail shapes, lengths, colors, and finishes directly
 *   onto the customer's uploaded hand photograph.
 * - Full-image Before/After Splitter with draggable vertical divider and center pill.
 * - Dynamic container aspect-ratio matching the natural photograph dimensions
 *   to eliminate letterboxing and preserve 1:1 pixel coordinate alignment.
 * - Seamless toggle to 5-Finger Alignment Workspace for manual adjustment.
 * - Realistic 3D apex lighting, cuticle depth shadows, and salon topcoats.
 */
export default function PhotoNailTryOn({
  imageSrc,
  detectedNails: initialDetectedNails = [],
  activeShape = 'Almond',
  activeLength = 'Medium',
  activeColor = '#E8A0BF',
  activeFinish = 'Glossy',
  onNailAdjust,
  onChangePhoto,
  onReanalyzePhoto,
  onResetDesign,
  className = '',
}) {
  const containerRef = useRef(null);
  const canvasRef = useRef(null);
  const imageObjRef = useRef(null);

  // Default natural landmarks if none provided or partial
  const DEFAULT_LANDMARKS = useMemo(() => [
    { finger: 'thumb', cuticle: { x: 0.22, y: 0.58 }, tip: { x: 0.18, y: 0.46 }, left: { x: 0.16, y: 0.54 }, right: { x: 0.25, y: 0.51 }, confidence: 0.90, isDetected: true },
    { finger: 'index', cuticle: { x: 0.35, y: 0.38 }, tip: { x: 0.33, y: 0.23 }, left: { x: 0.30, y: 0.32 }, right: { x: 0.39, y: 0.30 }, confidence: 0.95, isDetected: true },
    { finger: 'middle', cuticle: { x: 0.49, y: 0.33 }, tip: { x: 0.49, y: 0.17 }, left: { x: 0.44, y: 0.27 }, right: { x: 0.54, y: 0.26 }, confidence: 0.96, isDetected: true },
    { finger: 'ring', cuticle: { x: 0.64, y: 0.37 }, tip: { x: 0.66, y: 0.23 }, left: { x: 0.60, y: 0.31 }, right: { x: 0.69, y: 0.33 }, confidence: 0.95, isDetected: true },
    { finger: 'pinky', cuticle: { x: 0.77, y: 0.47 }, tip: { x: 0.82, y: 0.36 }, left: { x: 0.74, y: 0.43 }, right: { x: 0.81, y: 0.44 }, confidence: 0.90, isDetected: true },
  ], []);

  // Local state for editable nail landmarks
  const [nailLandmarks, setNailLandmarks] = useState(() => {
    if (initialDetectedNails && initialDetectedNails.length > 0) {
      return initialDetectedNails;
    }
    return DEFAULT_LANDMARKS;
  });

  // Keep landmarks in sync when prop changes
  useEffect(() => {
    if (initialDetectedNails && initialDetectedNails.length > 0) {
      setNailLandmarks(initialDetectedNails);
    }
  }, [initialDetectedNails]);

  // Mode: 'tryon' (virtual try-on preview) | 'align' (5-finger interactive alignment workspace)
  const [activeWorkspaceTab, setActiveWorkspaceTab] = useState('tryon');

  // View & Compare Controls
  const [compareMode, setCompareMode] = useState('split'); // 'split' | 'styled'
  const [splitPos, setSplitPos] = useState(0.5); // 0.0 to 1.0
  const [isSplittingDragging, setIsSplittingDragging] = useState(false);
  const [showOriginal, setShowOriginal] = useState(false); // for hold-to-compare
  const [showBoundaries, setShowBoundaries] = useState(false); // show detected anatomical polygons

  // Natural image dimensions and aspect ratio
  const [imageMeta, setImageMeta] = useState({
    loaded: false,
    width: 800,
    height: 800,
    aspectRatio: '1 / 1',
  });

  // Load Image Object
  useEffect(() => {
    if (!imageSrc) return;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      imageObjRef.current = img;
      const w = img.naturalWidth || 800;
      const h = img.naturalHeight || 800;
      setImageMeta({
        loaded: true,
        width: w,
        height: h,
        aspectRatio: `${w} / ${h}`,
      });
    };
    img.src = imageSrc;
  }, [imageSrc]);

  /**
   * Main High-Definition Rendering Loop
   */
  const renderCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    const img = imageObjRef.current;
    if (!canvas || !img || !imageMeta.loaded || activeWorkspaceTab !== 'tryon') return;

    const ctx = canvas.getContext('2d');
    const width = imageMeta.width;
    const height = imageMeta.height;

    // Set internal canvas resolution to match exact natural image pixels
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }

    ctx.clearRect(0, 0, width, height);

    // 1. Draw Original Photograph Base
    ctx.drawImage(img, 0, 0, width, height);

    // If user is holding "View Original", skip styled overlay
    if (showOriginal) return;

    // 2. Prepare Split-Screen Clipping if in split mode
    const splitX = compareMode === 'split' ? width * splitPos : width;

    ctx.save();
    if (compareMode === 'split') {
      ctx.beginPath();
      // Right side shows styled nails
      ctx.rect(splitX, 0, width - splitX, height);
      ctx.clip();
    }

    // 3. Render Each Fingernail Overlay with Boundary Validation
    nailLandmarks.forEach((landmark) => {
      if (landmark.isDetected === false) return; // Never render hidden or occluded nails
      const validation = validateNailRegion(landmark, width, height);
      if (validation.isValid) {
        drawNailOverlay(ctx, landmark, width, height, activeShape, activeLength, activeColor, activeFinish);
      }
    });

    ctx.restore();

    // 3B. Render Detected Nail Plate Boundary Polygons & Finger Labels
    if (showBoundaries) {
      ctx.save();
      nailLandmarks.forEach((landmark) => {
        if (landmark.isDetected === false) return;
        const { cuticle, tip, left, right, finger } = landmark;
        if (!cuticle || !tip || !left || !right) return;
        const cPx = { x: cuticle.x * width, y: cuticle.y * height };
        const tPx = { x: tip.x * width, y: tip.y * height };
        const lPx = { x: left.x * width, y: left.y * height };
        const rPx = { x: right.x * width, y: right.y * height };

        ctx.beginPath();
        ctx.moveTo(cPx.x, cPx.y);
        ctx.lineTo(rPx.x, rPx.y);
        ctx.lineTo(tPx.x, tPx.y);
        ctx.lineTo(lPx.x, lPx.y);
        ctx.closePath();

        ctx.strokeStyle = '#10B981';
        ctx.lineWidth = Math.max(1.8, Math.round(width * 0.0022));
        ctx.stroke();

        ctx.fillStyle = 'rgba(16, 185, 129, 0.18)';
        ctx.fill();

        // Finger Label
        const fText = finger ? finger.toUpperCase() : 'NAIL';
        ctx.font = `bold ${Math.max(10, Math.round(width * 0.014))}px sans-serif`;
        ctx.fillStyle = '#FFFFFF';
        ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
        ctx.shadowBlur = 4;
        ctx.fillText(fText, cPx.x - 14, cPx.y + 16);
      });
      ctx.restore();
    }

    // 4. Draw Split Line & Indicators if in Split Mode
    if (compareMode === 'split') {
      ctx.save();

      // Glowing vertical divider line
      ctx.beginPath();
      ctx.moveTo(splitX, 0);
      ctx.lineTo(splitX, height);
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = Math.max(2, Math.round(width * 0.0035));
      ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
      ctx.shadowBlur = 10;
      ctx.stroke();

      // Circular Center Handle
      const handleY = height * 0.5;
      const handleR = Math.max(16, Math.round(width * 0.024));

      ctx.beginPath();
      ctx.arc(splitX, handleY, handleR, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
      ctx.shadowBlur = 8;
      ctx.fill();

      // Handle Border
      ctx.strokeStyle = '#E8A0BF';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Inner arrows inside handle
      ctx.fillStyle = '#8E3A59';
      const arrowSize = Math.max(5, handleR * 0.35);

      // Left arrow
      ctx.beginPath();
      ctx.moveTo(splitX - arrowSize * 1.3, handleY);
      ctx.lineTo(splitX - arrowSize * 0.4, handleY - arrowSize * 0.7);
      ctx.lineTo(splitX - arrowSize * 0.4, handleY + arrowSize * 0.7);
      ctx.closePath();
      ctx.fill();

      // Right arrow
      ctx.beginPath();
      ctx.moveTo(splitX + arrowSize * 1.3, handleY);
      ctx.lineTo(splitX + arrowSize * 0.4, handleY - arrowSize * 0.7);
      ctx.lineTo(splitX + arrowSize * 0.4, handleY + arrowSize * 0.7);
      ctx.closePath();
      ctx.fill();

      // Badges: "Original" on Left, "Styled" on Right
      const fontSize = Math.max(13, Math.round(width * 0.02));
      ctx.font = `600 ${fontSize}px sans-serif`;
      ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
      ctx.shadowBlur = 5;
      ctx.fillStyle = '#FFFFFF';

      const originalText = 'Original';
      const styledText = 'Styled';
      const origTextW = ctx.measureText(originalText).width;

      const padX = Math.max(16, width * 0.025);
      const padY = Math.max(28, height * 0.04);

      if (splitX > origTextW + padX * 1.5) {
        ctx.fillText(originalText, splitX - origTextW - padX, padY);
      }
      if (width - splitX > 80) {
        ctx.fillText(styledText, splitX + padX, padY);
      }

      ctx.restore();
    }
  }, [
    imageMeta,
    nailLandmarks,
    activeShape,
    activeLength,
    activeColor,
    activeFinish,
    compareMode,
    splitPos,
    showOriginal,
    showBoundaries,
    activeWorkspaceTab,
  ]);

  // Re-render when styling or image changes
  useEffect(() => {
    renderCanvas();
  }, [renderCanvas]);

  /**
   * Draw Individual Parametric Nail onto Canvas with Anatomical Perspective
   */
  function drawNailOverlay(ctx, landmark, width, height, shape, length, colorHex, finish) {
    const { cuticle, tip, left, right, finger } = landmark;
    if (!cuticle || !tip || !left || !right) return;

    // Convert normalized coordinates to pixel values
    const cPx = { x: cuticle.x * width, y: cuticle.y * height };
    const tPx = { x: tip.x * width, y: tip.y * height };
    const lPx = { x: left.x * width, y: left.y * height };
    const rPx = { x: right.x * width, y: right.y * height };

    // Nail orientation vector (cuticle to tip)
    const vx = tPx.x - cPx.x;
    const vy = tPx.y - cPx.y;
    const naturalLength = Math.hypot(vx, vy);
    if (naturalLength < 5) return;

    // Angle of orientation (pointing up)
    const angle = Math.atan2(vy, vx) + Math.PI / 2;

    // Nail width across lateral walls
    const wx = rPx.x - lPx.x;
    const wy = rPx.y - lPx.y;
    const naturalWidth = Math.hypot(wx, wy);

    // Anatomical finger factors
    const fingerFactors = {
      thumb: { widthMult: 1.08, cuticleCurve: 0.36 },
      index: { widthMult: 0.98, cuticleCurve: 0.30 },
      middle: { widthMult: 1.00, cuticleCurve: 0.30 },
      ring: { widthMult: 0.96, cuticleCurve: 0.30 },
      pinky: { widthMult: 0.82, cuticleCurve: 0.26 },
    };
    const factor = fingerFactors[finger] || fingerFactors.middle;

    // Extension amount based on chosen length
    let lengthExtension = 0;
    if (length === 'Medium') {
      lengthExtension = naturalLength * 0.32;
    } else if (length === 'Long') {
      lengthExtension = naturalLength * 0.65;
    } else {
      // Short: slight 5% distal wrap
      lengthExtension = naturalLength * 0.05;
    }

    const totalLength = naturalLength + lengthExtension;
    const halfW = Math.max(6, (naturalWidth * factor.widthMult) / 2);

    // 1. Obtain genuine 3D-rendered nail from the 3D renderer
    const rendered3D = render3DNail(shape, length, colorHex, finish, finger);

    ctx.save();

    // Move to cuticle base & rotate along finger axis
    ctx.translate(cPx.x, cPx.y);
    ctx.rotate(angle);

    if (rendered3D && rendered3D.canvas) {
      // 2. Soft contact shadow cast by extended nail tip onto the fingertip skin
      if (lengthExtension > 0) {
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(0, -naturalLength * 0.94, halfW * 0.92, lengthExtension * 0.40, 0, 0, Math.PI * 2);
        const tipShadow = ctx.createRadialGradient(0, -naturalLength * 0.94, 2, 0, -naturalLength * 0.94, halfW * 0.95);
        tipShadow.addColorStop(0, 'rgba(30, 15, 20, 0.42)');
        tipShadow.addColorStop(0.65, 'rgba(30, 15, 20, 0.14)');
        tipShadow.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = tipShadow;
        ctx.fill();
        ctx.restore();
      }

      // 3. Draw the authentic 3D Rendered Nail
      // Canvas is 256x384. Cuticle is at cuticleNormY (~0.9545). Tip is at tipNormY (~0.0455).
      // Nail vertical span inside canvas is nailSpanNormY (~0.9090).
      // Nail horizontal span inside canvas is fractionW (~0.52).
      const drawCanvasH = totalLength / rendered3D.nailSpanNormY;
      const drawCanvasW = (halfW * 2) / (rendered3D.fractionW || 0.52);

      const drawX = -drawCanvasW * 0.5;
      const drawY = -drawCanvasH * rendered3D.cuticleNormY;

      ctx.drawImage(rendered3D.canvas, drawX, drawY, drawCanvasW, drawCanvasH);

      // 4. Subtle Natural Cuticle Fold Blend
      // Soft ambient shadow along the proximal cuticle fold where the nail meets natural skin
      ctx.save();
      const cuticleBlend = ctx.createLinearGradient(0, halfW * 0.16, 0, -naturalLength * 0.22);
      cuticleBlend.addColorStop(0, 'rgba(40, 20, 25, 0.34)');
      cuticleBlend.addColorStop(0.35, 'rgba(40, 20, 25, 0.10)');
      cuticleBlend.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = cuticleBlend;
      ctx.beginPath();
      ctx.ellipse(0, 0, halfW * 1.02, halfW * 0.22, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.restore();
      return;
    }

    // BUILD PARAMETRIC NAIL CONTOUR PATH (2D Fallback)
    ctx.beginPath();

    // 1. Cuticle Proximal Arc: smooth parabolic curve
    ctx.moveTo(-halfW, 0);
    ctx.quadraticCurveTo(0, halfW * factor.cuticleCurve, halfW, 0);

    // 2. Right Lateral Wall
    const rightDistalY = -naturalLength * 0.75;
    ctx.lineTo(halfW * 0.98, rightDistalY);

    // 3. Tip Contour according to shape
    const tipY = -totalLength;
    if (shape === 'Square') {
      // Flat horizontal free-edge with softened corner bevels
      const cornerR = halfW * 0.16;
      ctx.lineTo(halfW * 0.92, tipY + cornerR);
      ctx.quadraticCurveTo(halfW * 0.92, tipY, halfW * 0.92 - cornerR, tipY);
      ctx.lineTo(-halfW * 0.92 + cornerR, tipY);
      ctx.quadraticCurveTo(-halfW * 0.92, tipY, -halfW * 0.92, tipY + cornerR);
    } else if (shape === 'Almond') {
      // Elegant convex taper to a soft rounded apex
      ctx.bezierCurveTo(
        halfW * 0.95, -naturalLength - lengthExtension * 0.45,
        halfW * 0.45, tipY + 6,
        0, tipY
      );
      ctx.bezierCurveTo(
        -halfW * 0.45, tipY + 6,
        -halfW * 0.95, -naturalLength - lengthExtension * 0.45,
        -halfW * 0.98, rightDistalY
      );
    } else if (shape === 'Stiletto') {
      // Sharp, dramatic tapered stiletto point
      ctx.lineTo(halfW * 0.65, -naturalLength);
      ctx.lineTo(0, tipY);
      ctx.lineTo(-halfW * 0.65, -naturalLength);
    } else if (shape === 'Coffin') {
      // Ballerina/Coffin: tapered sides with crisp flat tip
      const coffinTipHalfW = halfW * 0.50;
      ctx.lineTo(coffinTipHalfW, tipY);
      ctx.lineTo(-coffinTipHalfW, tipY);
      ctx.lineTo(-halfW * 0.98, rightDistalY);
    } else if (shape === 'Oval') {
      // Smooth semi-elliptical curve
      ctx.bezierCurveTo(
        halfW * 0.95, -naturalLength - lengthExtension * 0.5,
        halfW * 0.65, tipY,
        0, tipY
      );
      ctx.bezierCurveTo(
        -halfW * 0.65, tipY,
        -halfW * 0.95, -naturalLength - lengthExtension * 0.5,
        -halfW * 0.98, rightDistalY
      );
    } else {
      // Default: Round
      ctx.quadraticCurveTo(halfW * 0.85, tipY, 0, tipY);
      ctx.quadraticCurveTo(-halfW * 0.85, tipY, -halfW * 0.98, rightDistalY);
    }

    // 4. Left Lateral Wall returning to Cuticle
    ctx.lineTo(-halfW, 0);
    ctx.closePath();

    // CLIP TO NAIL GEOMETRY
    ctx.clip();

    // LAYER A: Base Color Fill
    ctx.fillStyle = colorHex;
    ctx.fillRect(-halfW * 1.5, tipY - 20, halfW * 3, totalLength + 40);

    // LAYER B: 3D Cylindrical Curvature Shading (Darken edges, highlight spine)
    const curveGrad = ctx.createLinearGradient(-halfW, 0, halfW, 0);
    curveGrad.addColorStop(0, 'rgba(0, 0, 0, 0.28)');
    curveGrad.addColorStop(0.25, 'rgba(0, 0, 0, 0.05)');
    curveGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0.12)');
    curveGrad.addColorStop(0.75, 'rgba(0, 0, 0, 0.05)');
    curveGrad.addColorStop(1, 'rgba(0, 0, 0, 0.28)');
    ctx.fillStyle = curveGrad;
    ctx.fillRect(-halfW * 1.5, tipY - 20, halfW * 3, totalLength + 40);

    // LAYER C: Cuticle Blend Shadow (Emerges naturally under skin fold)
    const cuticleShadow = ctx.createLinearGradient(0, halfW * 0.25, 0, -naturalLength * 0.35);
    cuticleShadow.addColorStop(0, 'rgba(50, 30, 35, 0.38)');
    cuticleShadow.addColorStop(0.3, 'rgba(50, 30, 35, 0.15)');
    cuticleShadow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = cuticleShadow;
    ctx.fillRect(-halfW * 1.5, -naturalLength * 0.35, halfW * 3, naturalLength * 0.6);

    // LAYER D: Extended Tip Underside Occlusion (When Medium/Long)
    if (lengthExtension > 0) {
      const tipOcclusion = ctx.createLinearGradient(0, -naturalLength, 0, tipY);
      tipOcclusion.addColorStop(0, 'rgba(0, 0, 0, 0.14)');
      tipOcclusion.addColorStop(0.7, 'rgba(0, 0, 0, 0)');
      tipOcclusion.addColorStop(1, 'rgba(255, 255, 255, 0.18)');
      ctx.fillStyle = tipOcclusion;
      ctx.fillRect(-halfW * 1.5, tipY, halfW * 3, lengthExtension);
    }

    // LAYER E: Salon Finish Shaders
    if (finish === 'French Tip' || colorHex.toLowerCase() === '#f5ece8') {
      const frenchBedGrad = ctx.createLinearGradient(0, 0, 0, tipY);
      frenchBedGrad.addColorStop(0, 'rgba(245, 215, 218, 0.45)');
      frenchBedGrad.addColorStop(0.65, 'rgba(240, 205, 210, 0.25)');
      frenchBedGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = frenchBedGrad;
      ctx.fillRect(-halfW * 1.5, tipY, halfW * 3, totalLength);

      // Distal White French Smile-Line
      const smileDistalY = -totalLength + (lengthExtension > 0 ? lengthExtension * 0.75 : naturalLength * 0.28);
      ctx.beginPath();
      ctx.moveTo(-halfW * 0.95, smileDistalY + 5);
      ctx.quadraticCurveTo(0, smileDistalY - 6, halfW * 0.95, smileDistalY + 5);
      ctx.lineTo(halfW * 1.2, tipY - 5);
      ctx.lineTo(-halfW * 1.2, tipY - 5);
      ctx.closePath();
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();

      ctx.lineWidth = 1.2;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.stroke();
    } else if (finish === 'Chrome') {
      const chromeGrad = ctx.createLinearGradient(-halfW, -totalLength, halfW, 0);
      chromeGrad.addColorStop(0, 'rgba(255, 255, 255, 0.05)');
      chromeGrad.addColorStop(0.38, 'rgba(255, 255, 255, 0.20)');
      chromeGrad.addColorStop(0.46, 'rgba(255, 255, 255, 0.75)');
      chromeGrad.addColorStop(0.54, 'rgba(240, 230, 245, 0.92)');
      chromeGrad.addColorStop(0.62, 'rgba(255, 255, 255, 0.25)');
      chromeGrad.addColorStop(1, 'rgba(0, 0, 0, 0.15)');
      ctx.fillStyle = chromeGrad;
      ctx.fillRect(-halfW * 1.5, tipY - 10, halfW * 3, totalLength + 20);
    } else if (finish === 'Cat Eye') {
      const catEyeGrad = ctx.createLinearGradient(-halfW * 1.2, tipY * 0.3, halfW * 1.2, tipY * 0.7);
      catEyeGrad.addColorStop(0, 'rgba(255, 255, 255, 0)');
      catEyeGrad.addColorStop(0.42, 'rgba(255, 255, 255, 0.15)');
      catEyeGrad.addColorStop(0.50, 'rgba(255, 255, 255, 0.85)');
      catEyeGrad.addColorStop(0.58, 'rgba(255, 255, 255, 0.15)');
      catEyeGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = catEyeGrad;
      ctx.fillRect(-halfW * 1.5, tipY - 10, halfW * 3, totalLength + 20);
    } else if (finish === 'Glitter') {
      const count = 35;
      for (let i = 0; i < count; i++) {
        const gx = ((Math.sin(i * 997 + totalLength) * 0.45)) * halfW * 1.6;
        const gy = tipY * (0.08 + (Math.abs(Math.cos(i * 313)) * 0.88));
        const r = (Math.sin(i * 13) + 1.2) * 1.3;
        ctx.fillStyle = i % 3 === 0 ? 'rgba(255, 255, 255, 0.95)' : 'rgba(255, 235, 185, 0.85)';
        ctx.beginPath();
        ctx.arc(gx, gy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (finish === 'Matte') {
      const matteGrad = ctx.createLinearGradient(0, tipY, 0, 0);
      matteGrad.addColorStop(0, 'rgba(255, 255, 255, 0.08)');
      matteGrad.addColorStop(0.5, 'rgba(0, 0, 0, 0.06)');
      matteGrad.addColorStop(1, 'rgba(255, 255, 255, 0.04)');
      ctx.fillStyle = matteGrad;
      ctx.fillRect(-halfW * 1.5, tipY - 10, halfW * 3, totalLength + 20);
    } else {
      // Default: Glossy Specular Sheen Stripe
      const glossGrad = ctx.createLinearGradient(-halfW * 0.4, 0, halfW * 0.3, 0);
      glossGrad.addColorStop(0, 'rgba(255, 255, 255, 0)');
      glossGrad.addColorStop(0.45, 'rgba(255, 255, 255, 0.42)');
      glossGrad.addColorStop(0.75, 'rgba(255, 255, 255, 0.12)');
      glossGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = glossGrad;
      ctx.fillRect(-halfW * 0.5, tipY, halfW * 0.9, totalLength);
    }

    // LAYER F: Cuticle Proximal Edge Fine Micro-Bevel
    ctx.lineWidth = 0.8;
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.22)';
    ctx.stroke();

    ctx.restore();
  }

  /**
   * Split Slider Mouse/Touch Handlers
   */
  const handleSplitStart = (e) => {
    if (compareMode !== 'split') return;
    setIsSplittingDragging(true);
  };

  const handleSplitMove = (e) => {
    if (!isSplittingDragging || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const ratio = Math.max(0.02, Math.min(0.98, (clientX - rect.left) / rect.width));
    setSplitPos(ratio);
  };

  const handleSplitEnd = () => {
    setIsSplittingDragging(false);
  };

  /**
   * Download / Export Styled Look
   */
  const handleDownloadLook = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    try {
      const link = document.createElement('a');
      link.download = `Aria-Nail-Look-${activeShape}-${activeLength}-${activeFinish}.jpg`;
      link.href = canvas.toDataURL('image/jpeg', 0.95);
      link.click();
    } catch (err) {
      console.error('Failed to export canvas', err);
    }
  };

  // When alignment is confirmed in the workspace
  const handleConfirmAlignment = (updatedNails) => {
    setNailLandmarks(updatedNails);
    setActiveWorkspaceTab('tryon');
    if (onNailAdjust) {
      onNailAdjust(updatedNails);
    }
  };

  return (
    <div className={`space-y-3 ${className}`}>
      {/* Top Workspace Tab Switcher: Virtual Try-On vs. Align Guides */}
      <div className="flex items-center justify-between gap-2 p-1.5 rounded-2xl bg-white border border-[#F0E6E5] shadow-2xs">
        <div className="flex items-center gap-1">
          <button
            onClick={() => setActiveWorkspaceTab('tryon')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
              activeWorkspaceTab === 'tryon'
                ? 'bg-[#8E3A59] text-white shadow-xs'
                : 'text-[#7A7279] hover:text-[#2C272E]'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Virtual Try-On</span>
          </button>

          <button
            onClick={() => setActiveWorkspaceTab('align')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
              activeWorkspaceTab === 'align'
                ? 'bg-[#2C272E] text-white shadow-xs'
                : 'text-[#7A7279] hover:text-[#2C272E]'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Fine-Tune Alignment</span>
          </button>
        </div>

        <span className="text-[10px] text-[#A89FA4] pr-2 hidden sm:block">
          {activeWorkspaceTab === 'tryon' ? 'Live Photo Overlay' : '5-Finger Boundary Editor'}
        </span>
      </div>

      {/* RENDER ACTIVE MODE */}
      {activeWorkspaceTab === 'align' ? (
        /* ALIGNMENT WORKSPACE MODE */
        <FingerAlignmentWorkspace
          imageSrc={imageSrc}
          initialNails={nailLandmarks}
          onConfirmAlignment={handleConfirmAlignment}
          onResetToAuto={() => {
            if (initialDetectedNails && initialDetectedNails.length > 0) {
              setNailLandmarks(initialDetectedNails);
              if (onNailAdjust) onNailAdjust(initialDetectedNails);
            } else {
              setNailLandmarks(DEFAULT_LANDMARKS);
              if (onNailAdjust) onNailAdjust(DEFAULT_LANDMARKS);
            }
          }}
          onReAnalyze={onReanalyzePhoto}
        />
      ) : (
        /* VIRTUAL TRY-ON MODE */
        <div className="space-y-3">
          {/* Top Toolbar: View Toggles & Actions */}
          <div className="flex flex-wrap items-center justify-between gap-2 p-2 rounded-2xl bg-white/95 backdrop-blur-md border border-[#F0E6E5] shadow-2xs">
            {/* Left: Compare Modes */}
            <div className="flex items-center gap-1">
              <button
                onClick={() => {
                  setCompareMode('split');
                  setShowOriginal(false);
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer ${
                  compareMode === 'split' && !showOriginal
                    ? 'bg-[#2C272E] text-white shadow-2xs'
                    : 'text-[#7A7279] hover:text-[#2C272E]'
                }`}
              >
                <Sliders className="w-3.5 h-3.5" />
                <span>Split Slider</span>
              </button>

              <button
                onClick={() => {
                  setCompareMode('styled');
                  setShowOriginal(false);
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer ${
                  compareMode === 'styled' && !showOriginal
                    ? 'bg-[#8E3A59] text-white shadow-2xs'
                    : 'text-[#7A7279] hover:text-[#8E3A59]'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Full Styled</span>
              </button>

              <button
                onMouseDown={() => setShowOriginal(true)}
                onMouseUp={() => setShowOriginal(false)}
                onTouchStart={() => setShowOriginal(true)}
                onTouchEnd={() => setShowOriginal(false)}
                className={`px-2.5 py-1.5 rounded-xl text-xs font-medium transition-all flex items-center gap-1 cursor-pointer select-none ${
                  showOriginal ? 'bg-amber-100 text-amber-900 font-semibold' : 'text-[#7A7279] hover:text-[#2C272E]'
                }`}
                title="Press and hold to view original photo"
              >
                {showOriginal ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                <span className="hidden sm:inline">Hold for Original</span>
              </button>
            </div>

            {/* Right: Actions */}
            <div className="flex flex-wrap items-center gap-1.5">
              {onChangePhoto && (
                <button
                  onClick={onChangePhoto}
                  className="px-2.5 py-1.5 rounded-xl text-xs font-medium text-[#7A7279] hover:text-[#8E3A59] bg-[#FAF7F5] border border-[#F0E6E5] transition-all flex items-center gap-1 cursor-pointer"
                  title="Upload another hand photo"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span className="hidden md:inline">Change Photo</span>
                </button>
              )}

              {onReanalyzePhoto && (
                <button
                  onClick={onReanalyzePhoto}
                  className="px-2.5 py-1.5 rounded-xl text-xs font-medium text-[#7A7279] hover:text-[#8E3A59] bg-[#FAF7F5] border border-[#F0E6E5] transition-all flex items-center gap-1 cursor-pointer"
                  title="Re-run AI nail analysis"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span className="hidden md:inline">Reanalyse</span>
                </button>
              )}

              <button
                onClick={() => setShowBoundaries(!showBoundaries)}
                className={`px-2.5 py-1.5 rounded-xl text-xs font-medium transition-all flex items-center gap-1 cursor-pointer ${
                  showBoundaries
                    ? 'bg-emerald-700 text-white shadow-xs'
                    : 'text-[#7A7279] hover:text-[#2C272E] bg-[#FAF7F5] border border-[#F0E6E5]'
                }`}
                title="Highlight detected nail boundaries & finger labels"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Nail Outlines</span>
              </button>

              <button
                onClick={() => setActiveWorkspaceTab('align')}
                className="px-2.5 py-1.5 rounded-xl text-xs font-medium text-[#7A7279] hover:text-[#8E3A59] bg-[#FAF7F5] border border-[#F0E6E5] transition-all flex items-center gap-1 cursor-pointer"
                title="Open 5-finger alignment workspace"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Adjust Guides</span>
              </button>

              {onResetDesign && (
                <button
                  onClick={onResetDesign}
                  className="p-1.5 rounded-xl text-[#7A7279] hover:text-[#2C272E] bg-[#FAF7F5] border border-[#F0E6E5] text-xs cursor-pointer"
                  title="Reset design styling to default"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                </button>
              )}

              <button
                onClick={handleDownloadLook}
                className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#FAF7F5] hover:bg-[#8E3A59] text-[#2C272E] hover:text-white border border-[#F0E6E5] transition-all flex items-center gap-1.5 cursor-pointer shadow-2xs"
                title="Download high-resolution image"
              >
                <Download className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Save Look</span>
              </button>
            </div>
          </div>

          {/* Main Interactive Canvas Display matching Exact Photo Aspect Ratio */}
          <div
            ref={containerRef}
            onMouseMove={handleSplitMove}
            onMouseUp={handleSplitEnd}
            onTouchMove={handleSplitMove}
            onTouchEnd={handleSplitEnd}
            style={{ aspectRatio: imageMeta.aspectRatio }}
            className="relative w-full max-h-[750px] mx-auto rounded-3xl overflow-hidden bg-gradient-to-b from-[#FFFDFD] via-[#FAF7F5] to-[#F5ECE8] border border-[#F0E6E5] shadow-xs select-none touch-none flex items-center justify-center"
          >
            {/* HTML5 Canvas */}
            <canvas
              ref={canvasRef}
              onMouseDown={handleSplitStart}
              onTouchStart={handleSplitStart}
              className={`w-full h-full object-contain ${
                compareMode === 'split' ? 'cursor-ew-resize' : 'cursor-default'
              }`}
            />

            {/* Live Active Attributes Tag at Bottom */}
            <div className="absolute bottom-3.5 left-3.5 z-10 flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/95 backdrop-blur-md border border-[#F0E6E5] shadow-xs text-xs">
              <span
                className="w-3.5 h-3.5 rounded-full border border-black/15 shrink-0"
                style={{ backgroundColor: activeColor }}
              />
              <span className="font-semibold text-[#2C272E]">
                {activeShape} • {activeLength}
              </span>
              <span className="text-[#8E3A59] font-medium">• {activeFinish}</span>
            </div>

            {/* Bottom Guidance Pill */}
            <div className="absolute bottom-3.5 right-3.5 z-10 hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/90 backdrop-blur-md border border-[#F0E6E5] text-[10px] text-[#7A7279]">
              <Info className="w-3 h-3 text-[#8E3A59]" />
              <span>Drag divider to compare • Click &apos;Adjust Guides&apos; to fine-tune</span>
            </div>
          </div>

          {/* Status & Guidance Note */}
          <div className="flex flex-wrap items-center justify-between text-[11px] text-[#7A7279] px-1">
            <span>Nail designs try on directly on your uploaded photograph.</span>
            <span className="text-[#8E3A59]">
              {compareMode === 'split' ? 'Drag slider divider to compare with original' : 'Full styled look active'}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

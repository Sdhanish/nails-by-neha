import React, { useEffect, useRef, useState, useCallback } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  RotateCcw,
  Sparkles,
  Palette,
  RefreshCw,
  Info,
  ZoomIn,
  ZoomOut,
  Split,
  Eye,
  Sliders,
  Check,
} from 'lucide-react';
import DesignControls from './DesignControls';

// Color map fallback for known color names
const COLOR_NAME_MAP = {
  nude: '#D8B4A6',
  'soft pink': '#F4C2C2',
  'milky white': '#F5ECE8',
  white: '#FFFFFF',
  blush: '#E8A0BF',
  'blush rose': '#E8A0BF',
  burgundy: '#4A1521',
  'cherry red': '#5E0B15',
  red: '#5E0B15',
  champagne: '#E5D3B3',
  gold: '#E5D3B3',
  'rose gold': '#B76E79',
  chocolate: '#4A2E2B',
  black: '#1E1A1D',
  pink: '#F4C2C2',
};

function resolveColorHex(raw) {
  if (!raw) return '#E8A0BF';
  const str = String(raw).trim();
  if (str.startsWith('#')) {
    if (str.length === 4) {
      return `#${str[1]}${str[1]}${str[2]}${str[2]}${str[3]}${str[3]}`;
    }
    return str;
  }
  const lower = str.toLowerCase();
  return COLOR_NAME_MAP[lower] || '#E8A0BF';
}

// Preset Backdrop Colors for Sample Hand and 3D Studio
export const STUDIO_BACKGROUND_PRESETS = [
  { id: 'blush', name: 'Soft Blush Pink', hex: '#FAF0F2' },
  { id: 'ivory', name: 'Warm Ivory', hex: '#FAF6F0' },
  { id: 'beige', name: 'Cream Beige', hex: '#F5EFEB' },
  { id: 'lavender', name: 'Light Lavender', hex: '#F3EEF8' },
  { id: 'sage', name: 'Soft Sage', hex: '#EEF3EE' },
  { id: 'white', name: 'Pure White', hex: '#FFFFFF' },
  { id: 'grey', name: 'Light Grey', hex: '#F0F0F2' },
];

/**
 * Procedural Skin Albedo (Diffuse) Generator
 * Simulates authentic natural fair/light warm human skin tone with delicate cellular warmth
 */
function createProceduralSkinAlbedoTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  // Natural warm fair/light human skin tone (Fitzpatrick Type II/III)
  // Radiant soft warm peach-honey melanin base
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, '#D9A38C');
  grad.addColorStop(0.4, '#D49A83');
  grad.addColorStop(0.8, '#CE927B');
  grad.addColorStop(1, '#C78770');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  const imgData = ctx.getImageData(0, 0, 512, 512);
  const data = imgData.data;

  // Organic dermal cellular micro-variation (capillary and melanin micro-mottling)
  for (let i = 0; i < data.length; i += 4) {
    const noise = (Math.random() - 0.5) * 8;
    data[i] = Math.max(0, Math.min(255, data[i] + noise * 1.15));      // red capillary richness
    data[i + 1] = Math.max(0, Math.min(255, data[i + 1] + noise * 0.85)); // green
    data[i + 2] = Math.max(0, Math.min(255, data[i + 2] + noise * 0.65)); // blue
  }
  ctx.putImageData(imgData, 0, 0);

  // Delicate warm flexion creases
  ctx.strokeStyle = 'rgba(195, 110, 95, 0.08)';
  ctx.lineWidth = 1.6;
  for (let y = 60; y < 512; y += 42) {
    ctx.beginPath();
    ctx.moveTo(0, y + (Math.random() - 0.5) * 10);
    ctx.bezierCurveTo(
      170, y + (Math.random() - 0.5) * 14,
      340, y + (Math.random() - 0.5) * 14,
      512, y + (Math.random() - 0.5) * 10
    );
    ctx.stroke();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2, 2);
  return texture;
}

/**
 * Procedural Skin Micro-Bump Generator
 * Simulates delicate epidermal grain and subtle micro-relief
 */
function createProceduralSkinBumpTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 512, 512);

  const imgData = ctx.getImageData(0, 0, 512, 512);
  const data = imgData.data;

  // Ultra-fine cellular dermal grain
  for (let i = 0; i < data.length; i += 4) {
    const noise = (Math.random() - 0.5) * 16;
    const val = Math.max(0, Math.min(255, 128 + noise));
    data[i] = val;
    data[i + 1] = val;
    data[i + 2] = val;
    data[i + 3] = 255;
  }
  ctx.putImageData(imgData, 0, 0);

  // Soft transverse flexure micro-creases
  ctx.strokeStyle = 'rgba(60, 60, 60, 0.18)';
  ctx.lineWidth = 1.8;
  for (let y = 60; y < 512; y += 42) {
    ctx.beginPath();
    ctx.moveTo(0, y + (Math.random() - 0.5) * 10);
    ctx.bezierCurveTo(
      170, y + (Math.random() - 0.5) * 14,
      340, y + (Math.random() - 0.5) * 14,
      512, y + (Math.random() - 0.5) * 10
    );
    ctx.stroke();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(3, 3);
  return texture;
}

/**
 * Luxury Studio Environment Map Generator
 * Generates balanced overhead, fill, and rim softbox reflections for chrome and glossy nails
 */
function createStudioEnvironmentMap() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  // Ambient studio gradient
  const bg = ctx.createLinearGradient(0, 0, 0, 256);
  bg.addColorStop(0, '#FFFFFF');
  bg.addColorStop(0.35, '#F8F2EE');
  bg.addColorStop(0.70, '#F0E6E0');
  bg.addColorStop(1, '#E4D5CE');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 256);

  // Overhead softbox reflection
  ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
  ctx.beginPath();
  ctx.ellipse(256, 50, 115, 30, 0, 0, Math.PI * 2);
  ctx.fill();

  // Left fill softbox
  ctx.fillStyle = 'rgba(255, 235, 240, 0.75)';
  ctx.beginPath();
  ctx.ellipse(90, 95, 60, 40, 0, 0, Math.PI * 2);
  ctx.fill();

  // Right rim highlight
  ctx.fillStyle = 'rgba(255, 248, 238, 0.80)';
  ctx.beginPath();
  ctx.ellipse(425, 85, 70, 35, 0, 0, Math.PI * 2);
  ctx.fill();

  const texture = new THREE.CanvasTexture(canvas);
  texture.mapping = THREE.EquirectangularReflectionMapping;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Natural Unpolished Keratin Nail Bed Texture (For "Before" Original)
 */
function createNaturalNailBedTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  // Healthy rosy translucent keratin bed
  const bedGrad = ctx.createLinearGradient(0, 512, 0, 0);
  bedGrad.addColorStop(0, '#E8A0BF');
  bedGrad.addColorStop(0.30, '#EAA8BC');
  bedGrad.addColorStop(0.70, '#F5C6D0');
  bedGrad.addColorStop(0.88, '#FCE8EC');
  bedGrad.addColorStop(1.0, '#FFF5F6');
  ctx.fillStyle = bedGrad;
  ctx.fillRect(0, 0, 256, 512);

  // Subtle Lunula (half moon) at cuticle base (y ~ 470)
  ctx.fillStyle = 'rgba(255, 255, 255, 0.38)';
  ctx.beginPath();
  ctx.ellipse(128, 470, 50, 24, 0, 0, Math.PI * 2);
  ctx.fill();

  // Natural free edge smile line at distal edge (y ~ 22)
  ctx.fillStyle = 'rgba(255, 250, 246, 0.92)';
  ctx.beginPath();
  ctx.ellipse(128, 22, 118, 24, 0, 0, Math.PI * 2);
  ctx.fill();

  // Subtle longitudinal keratin striations
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = 1;
  for (let x = 20; x < 236; x += 16) {
    ctx.beginPath();
    ctx.moveTo(x, 480);
    ctx.lineTo(x + (Math.random() - 0.5) * 4, 30);
    ctx.stroke();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  return texture;
}

/**
 * Procedural Texture Generators for Specialty Finishes
 */
function createFrenchTipTexture(colorHex) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  // Sheer base tone
  ctx.fillStyle = colorHex || '#F5ECE8';
  ctx.fillRect(0, 0, 256, 512);

  // Depth gradient
  const bedGrad = ctx.createLinearGradient(0, 512, 0, 0);
  bedGrad.addColorStop(0, 'rgba(255, 255, 255, 0.12)');
  bedGrad.addColorStop(0.7, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = bedGrad;
  ctx.fillRect(0, 0, 256, 512);

  // Crisp white smile curve at free edge tip
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.ellipse(128, 20, 126, 75, 0, 0, Math.PI * 2);
  ctx.fill();

  // Glossy sheen band
  const grad = ctx.createLinearGradient(0, 0, 256, 0);
  grad.addColorStop(0, 'rgba(255,255,255,0)');
  grad.addColorStop(0.5, 'rgba(255,255,255,0.22)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 512);

  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  return texture;
}

function createGlitterTexture(colorHex) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = colorHex;
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 480; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const r = Math.random() * 2.2 + 0.6;
    ctx.fillStyle = Math.random() > 0.35 ? 'rgba(255, 255, 255, 0.95)' : 'rgba(255, 225, 170, 0.85)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  return texture;
}

function createCatEyeTexture(colorHex) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = colorHex;
  ctx.fillRect(0, 0, 256, 256);

  const grad = ctx.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, 'rgba(255,255,255,0)');
  grad.addColorStop(0.40, 'rgba(255,255,255,0.15)');
  grad.addColorStop(0.50, 'rgba(255,255,255,0.92)');
  grad.addColorStop(0.60, 'rgba(255,255,255,0.15)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  return texture;
}

/**
 * Anatomical Multipliers Per Finger
 * Thumb is wider/curved; Index/Middle/Ring have graduated length; Pinky is narrow and dainty
 */
const ANATOMICAL_FINGER_FACTORS = {
  thumb: { widthMult: 1.16, lengthMult: 1.02, curveMult: 1.15, cuticleOffset: 0.018 },
  index: { widthMult: 0.94, lengthMult: 0.98, curveMult: 1.00, cuticleOffset: 0.015 },
  middle: { widthMult: 1.00, lengthMult: 1.04, curveMult: 1.00, cuticleOffset: 0.015 },
  ring: { widthMult: 0.92, lengthMult: 1.00, curveMult: 1.00, cuticleOffset: 0.015 },
  pinky: { widthMult: 0.74, lengthMult: 0.86, curveMult: 0.92, cuticleOffset: 0.013 },
};

/**
 * Create Sculpted Seamless Human Finger Geometry (100% Solid Closed Manifold)
 * Features extended knuckle base that penetrates inside palm, PIP and DIP joints,
 * palmar pulp cushion, and recessed dorsal nail bed.
 */
function createSculptedFinger(totalLen, radius, fingerName = 'middle') {
  const segRadial = 32;
  const segHeight = 36;
  
  const positions = [];
  const uvs = [];
  const indices = [];

  // Base extends backwards by 0.18 * totalLen to penetrate deeply inside palm knuckle mound
  const baseExtension = 0.18 * totalLen;
  const effectiveLen = totalLen + baseExtension;

  for (let j = 0; j <= segHeight; j++) {
    const v = j / segHeight; // 0 at base inside palm, 1 at fingertip
    const z = baseExtension - v * effectiveLen; // z from +baseExtension to -totalLen

    // Normalized progress along visible finger shaft
    const shaftT = Math.max(0, Math.min(1, (v * effectiveLen - baseExtension) / totalLen));

    let r = radius;

    if (v < 0.15) {
      // Base knuckle bulb anchoring deep inside palm
      const tBase = 1 - v / 0.15;
      r = radius * (1.05 + tBase * 0.18);
    } else {
      // Anatomical joints along finger
      const k1 = Math.exp(-Math.pow((shaftT - 0.42) * 8.0, 2)) * 0.08; // PIP joint
      const k2 = Math.exp(-Math.pow((shaftT - 0.72) * 10.0, 2)) * 0.055; // DIP joint
      const taper = 1 - shaftT * 0.18;
      r = radius * taper * (1 + k1 + k2);
    }

    // Fingertip dome tapering
    let domeScaleX = 1.0;
    let domeScaleY = 1.0;
    let palmarPulpY = 0;

    if (shaftT > 0.84) {
      const tDome = (shaftT - 0.84) / 0.16;
      const domeFactor = Math.cos(tDome * (Math.PI / 2));
      domeScaleX = Math.max(0.04, domeFactor);
      domeScaleY = Math.max(0.04, domeFactor);
      // Soft palmar pulp cushion
      palmarPulpY = -Math.sin(tDome * Math.PI) * (radius * 0.22);
    }

    // Dorsal flattening for nail bed
    const nailBedFlatten = shaftT > 0.68 ? 0.84 : 1.0;

    for (let i = 0; i < segRadial; i++) {
      const angle = (i / segRadial) * Math.PI * 2;
      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);

      let x = cosA * r * domeScaleX;
      let y = sinA * r;

      if (sinA > 0) {
        y *= nailBedFlatten;
      } else {
        y += palmarPulpY;
      }
      y *= domeScaleY;

      positions.push(x, y, z);
      uvs.push(i / segRadial, v);
    }
  }

  // Quads
  for (let j = 0; j < segHeight; j++) {
    for (let i = 0; i < segRadial; i++) {
      const nextI = (i + 1) % segRadial;
      const a = j * segRadial + i;
      const b = (j + 1) * segRadial + i;
      const c = (j + 1) * segRadial + nextI;
      const d = j * segRadial + nextI;

      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  // 100% Closed base cap (j=0)
  const baseCenterIdx = positions.length / 3;
  positions.push(0, 0, baseExtension);
  uvs.push(0.5, 0);
  for (let i = 0; i < segRadial; i++) {
    const nextI = (i + 1) % segRadial;
    indices.push(baseCenterIdx, nextI, i);
  }

  // 100% Closed tip dome (j=segHeight)
  const tipCenterIdx = positions.length / 3;
  const tipRingStart = segHeight * segRadial;
  positions.push(0, 0, -totalLen - 0.01);
  uvs.push(0.5, 1);
  for (let i = 0; i < segRadial; i++) {
    const nextI = (i + 1) % segRadial;
    indices.push(tipCenterIdx, tipRingStart + i, tipRingStart + nextI);
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Create Sculpted Natural Solid Feminine Palm, Knuckles & Wrist Geometry
 * 100% Closed Manifold - ZERO open pipes, ZERO holes from ANY 360° angle.
 * Features:
 * - Knuckle mounds matching index, middle, ring, pinky
 * - Dorsal metacarpal arch
 * - Thenar eminence (fleshy thumb muscle) & hypothenar eminence
 * - Graceful downward-sloping forearm closed with a smooth dome
 */
function createSculptedSolidHand() {
  const segRadial = 48;
  const segZ = 44;

  const positions = [];
  const uvs = [];
  const indices = [];

  // z ranges from distal knuckle line (z ~ -0.48) to forearm (z ~ +1.85)
  for (let j = 0; j <= segZ; j++) {
    const t = j / segZ; // 0 at knuckles, 1 at forearm end
    const z = -0.48 + t * 2.33; // z from -0.48 to +1.85

    let width = 0.38;
    let thickness = 0.17;
    let yCenter = 0;
    let xCenter = 0;

    if (t < 0.38) {
      // PALM REGION (t from 0 to 0.38, z from -0.48 to +0.40)
      const palmT = t / 0.38;
      width = 0.39 + Math.sin(palmT * Math.PI) * 0.03 - palmT * 0.08;
      thickness = 0.15 + Math.sin(palmT * Math.PI) * 0.08;
      yCenter = Math.sin(palmT * Math.PI) * 0.02;
    } else {
      // WRIST & FOREARM REGION (t from 0.38 to 1.0, z from +0.40 to +1.85)
      const armT = (t - 0.38) / 0.62;
      const wristTaper = 1 - Math.sin(armT * Math.PI * 0.6) * 0.10;
      width = (0.33 + armT * 0.07) * wristTaper;
      thickness = (0.17 + armT * 0.06) * wristTaper;
      // Forearm gracefully curves downward away from camera
      yCenter = -Math.pow(armT, 1.6) * 0.48;
    }

    for (let i = 0; i < segRadial; i++) {
      const angle = (i / segRadial) * Math.PI * 2;
      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);

      let x = cosA * width + xCenter;
      let y = sinA * thickness + yCenter;

      if (t < 0.38) {
        const palmT = t / 0.38;

        if (sinA < 0) {
          // Palmar side: Thenar & Hypothenar mounds
          if (cosA < -0.15 && palmT > 0.10 && palmT < 0.90) {
            const thenarW = Math.sin(((palmT - 0.10) / 0.80) * Math.PI) * Math.abs(cosA);
            x -= thenarW * 0.09;
            y -= thenarW * 0.065;
          }
          if (cosA > 0.15 && palmT > 0.15 && palmT < 0.85) {
            const hypW = Math.sin(((palmT - 0.15) / 0.70) * Math.PI) * cosA;
            x += hypW * 0.045;
            y -= hypW * 0.035;
          }
        } else {
          // Dorsal side: Metacarpal arch
          const dorsalArch = Math.sin(palmT * Math.PI) * 0.03;
          y += dorsalArch;
        }

        // Knuckle mounds near distal edge (t < 0.16)
        if (t < 0.16 && sinA > 0) {
          const tK = 1 - t / 0.16;
          const kIdx = Math.exp(-Math.pow((x - (-0.24)) * 14, 2)) * 0.024;
          const kMid = Math.exp(-Math.pow((x - (-0.07)) * 14, 2)) * 0.028;
          const kRng = Math.exp(-Math.pow((x - 0.11) * 14, 2)) * 0.024;
          const kPnk = Math.exp(-Math.pow((x - 0.26) * 14, 2)) * 0.018;
          y += (kIdx + kMid + kRng + kPnk) * tK;
        }
      }

      positions.push(x, y, z);
      uvs.push(i / segRadial, t);
    }
  }

  // Quads
  for (let j = 0; j < segZ; j++) {
    for (let i = 0; i < segRadial; i++) {
      const nextI = (i + 1) % segRadial;
      const a = j * segRadial + i;
      const b = (j + 1) * segRadial + i;
      const c = (j + 1) * segRadial + nextI;
      const d = j * segRadial + nextI;

      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  // 100% Closed Distal Cap at Knuckle Arch (j=0)
  const distalCenterIdx = positions.length / 3;
  positions.push(0, 0, -0.49);
  uvs.push(0.5, 0);
  for (let i = 0; i < segRadial; i++) {
    const nextI = (i + 1) % segRadial;
    indices.push(distalCenterIdx, nextI, i);
  }

  // 100% Closed Proximal Dome at Forearm End (j=segZ)
  const proximalCenterIdx = positions.length / 3;
  const lastRingStart = segZ * segRadial;
  positions.push(0, -0.48, 1.87);
  uvs.push(0.5, 1);
  for (let i = 0; i < segRadial; i++) {
    const nextI = (i + 1) % segRadial;
    indices.push(proximalCenterIdx, lastRingStart + i, lastRingStart + nextI);
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Organic Interdigital Webbing Bridge
 * Bridges adjacent fingers at base with smooth, natural skin clefts
 */
function createInterdigitalWebbing(width, depth = 0.10) {
  const geom = new THREE.CylinderGeometry(width * 0.40, width * 0.52, depth, 14, 3, false);
  geom.rotateX(Math.PI / 2);
  geom.scale(1.0, 0.45, 1.0);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Create Anatomical Parametric Nail Geometry
 * Fitted individually to each finger with authentic transverse C-curve,
 * longitudinal apex arch, and beveled thickness.
 */
function createParametricNail(shape, length, fingerName = 'middle', scale = 1.0) {
  const factors = ANATOMICAL_FINGER_FACTORS[fingerName] || {
    widthMult: 1.0,
    lengthMult: 1.0,
    curveMult: 1.0,
  };

  let baseL = 0.36;
  if (length === 'Short') baseL = 0.25;
  if (length === 'Medium') baseL = 0.36;
  if (length === 'Long') baseL = 0.50;

  const L = baseL * factors.lengthMult * scale;
  const W0 = 0.142 * factors.widthMult * scale;
  const curveIntensity = factors.curveMult;

  const segX = 20;
  const segZ = 30;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let j = 0; j <= segZ; j++) {
    const v = j / segZ; // 0 at cuticle, 1 at free edge tip
    const z = -v * L;

    // Width contouring according to silhouette
    let width = W0;
    if (v <= 0.26) {
      // Gentle rounded cuticle proximal arch
      const tCuticle = Math.sin((v / 0.26) * (Math.PI / 2));
      width = W0 * (0.80 + 0.20 * tCuticle);
    } else {
      const t = (v - 0.26) / 0.74;
      if (shape === 'Square') {
        width = W0 * (1 - t * 0.02);
      } else if (shape === 'Almond') {
        width = W0 * (1 - Math.pow(t, 1.35) * 0.58);
      } else if (shape === 'Oval') {
        width = W0 * (1 - Math.pow(t, 1.85) * 0.44);
      } else if (shape === 'Coffin') {
        width = W0 * (1 - t * 0.52);
      } else if (shape === 'Stiletto') {
        width = W0 * (1 - t * 0.94);
      }
    }

    for (let i = 0; i <= segX; i++) {
      const u = (i / segX) * 2 - 1; // -1 to +1
      const x = u * (width / 2);

      // Transverse C-curve arch
      const archY = -Math.pow(u, 2) * (0.0085 * scale * curveIntensity);

      // Longitudinal apex arch (peaks around 35% of length)
      const apexY = Math.sin(v * Math.PI * 0.85) * (0.009 * scale);

      // Subtle convex tip profile for Almond and Oval
      let tipZOffset = 0;
      if (v > 0.82 && (shape === 'Almond' || shape === 'Oval')) {
        const tipT = (v - 0.82) / 0.18;
        tipZOffset = -Math.cos((u * Math.PI) / 2) * (0.024 * scale) * tipT;
      }

      positions.push(x, archY + apexY, z + tipZOffset);
      uvs.push(i / segX, v);
    }
  }

  for (let j = 0; j < segZ; j++) {
    for (let i = 0; i < segX; i++) {
      const a = j * (segX + 1) + i;
      const b = (j + 1) * (segX + 1) + i;
      const c = (j + 1) * (segX + 1) + (i + 1);
      const d = j * (segX + 1) + (i + 1);

      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  geom.computeBoundingBox();
  geom.computeBoundingSphere();
  return geom;
}

/**
 * Universal Nail Studio:
 * - Photorealistic 3D-Rendered Sample Preview (Before/After Comparison Splitter)
 * - Separate 360° Interactive 3D Studio with Controlled Zoom
 * - Unified Single Source of Truth Customization
 */
export default function HandCustomizer3D({
  activeShape = 'Almond',
  activeLength = 'Medium',
  activeColor = '#E8A0BF',
  activeFinish = 'Glossy',
  onShapeChange,
  onLengthChange,
  onColorChange,
  onFinishChange,
  onResetAll,
  className = '',
}) {
  const mountRef = useRef(null);
  const containerRef = useRef(null);
  const [webGlAvailable, setWebGlAvailable] = useState(true);

  // Studio Mode: 'preview' (Photorealistic Before/After) | 'interactive' (360° 3D Studio)
  const [studioMode, setStudioMode] = useState('preview');

  // Studio Backdrop Colour Preset State (Default: Soft Blush Pink)
  const [studioBgColor, setStudioBgColor] = useState('#FAF0F2');

  // Before/After Splitter States
  const [splitPos, setSplitPos] = useState(0.50);
  const [isSplittingDragging, setIsSplittingDragging] = useState(false);
  const [viewFilter, setViewFilter] = useState('split'); // 'split' | 'styled' | 'original'
  const [originalSnapshot, setOriginalSnapshot] = useState(null);
  const [styledSnapshot, setStyledSnapshot] = useState(null);

  // 3D Orbit Controls States
  const [autoRotate, setAutoRotate] = useState(false);
  const [zoomLevel, setZoomLevel] = useState(1.0);

  // Latest props ref to guarantee no stale closures during rapid clicks
  const latestPropsRef = useRef({
    shape: activeShape,
    length: activeLength,
    color: activeColor,
    finish: activeFinish,
  });
  latestPropsRef.current = {
    shape: activeShape,
    length: activeLength,
    color: activeColor,
    finish: activeFinish,
  };

  // Three.js instances ref
  const threeContextRef = useRef({
    renderer: null,
    scene: null,
    camera: null,
    controls: null,
    nailMeshes: [],
    naturalNailMat: null,
  });

  /**
   * Apply Customization to 3D Nails In-Place
   */
  const applyCustomizationTo3D = useCallback((shape, length, color, finish) => {
    const s = shape || latestPropsRef.current.shape;
    const l = length || latestPropsRef.current.length;
    const c = color || latestPropsRef.current.color;
    const f = finish || latestPropsRef.current.finish;

    const { nailMeshes, renderer, scene, camera } = threeContextRef.current;
    if (!nailMeshes || !nailMeshes.length) return;

    const colorHex = resolveColorHex(c);
    const targetColor = new THREE.Color(colorHex);

    // 1. Update Geometry for all 5 nails with individual anatomical fitting
    nailMeshes.forEach(({ mesh, finger, scale }) => {
      const oldGeom = mesh.geometry;
      mesh.geometry = createParametricNail(s, l, finger, scale);
      mesh.frustumCulled = false;
      if (oldGeom) oldGeom.dispose();
    });

    // 2. Update Materials for all 5 nails in-place
    nailMeshes.forEach(({ mesh }) => {
      const mat = mesh.material;
      if (!mat) return;

      mat.color.copy(targetColor);

      if (f === 'Matte') {
        if (mat.map) {
          mat.map.dispose();
          mat.map = null;
        }
        mat.roughness = 0.94;
        mat.metalness = 0.0;
        mat.clearcoat = 0.0;
        mat.needsUpdate = true;
      } else if (f === 'Chrome') {
        if (mat.map) {
          mat.map.dispose();
          mat.map = null;
        }
        mat.roughness = 0.06;
        mat.metalness = 0.96;
        mat.clearcoat = 0.70;
        mat.needsUpdate = true;
      } else if (f === 'French Tip' || f === 'French') {
        if (mat.map) mat.map.dispose();
        mat.map = createFrenchTipTexture(colorHex);
        mat.roughness = 0.04;
        mat.metalness = 0.02;
        mat.clearcoat = 1.0;
        mat.clearcoatRoughness = 0.02;
        mat.needsUpdate = true;
      } else if (f === 'Glitter') {
        if (mat.map) mat.map.dispose();
        mat.map = createGlitterTexture(colorHex);
        mat.roughness = 0.12;
        mat.metalness = 0.40;
        mat.clearcoat = 1.0;
        mat.clearcoatRoughness = 0.04;
        mat.needsUpdate = true;
      } else if (f === 'Cat Eye') {
        if (mat.map) mat.map.dispose();
        mat.map = createCatEyeTexture(colorHex);
        mat.roughness = 0.08;
        mat.metalness = 0.05;
        mat.clearcoat = 1.0;
        mat.clearcoatRoughness = 0.03;
        mat.needsUpdate = true;
      } else {
        // High-gloss gel topcoat (Glossy)
        if (mat.map) {
          mat.map.dispose();
          mat.map = null;
        }
        mat.roughness = 0.03;
        mat.metalness = 0.02;
        mat.clearcoat = 1.0;
        mat.clearcoatRoughness = 0.02;
        mat.needsUpdate = true;
      }
    });

    // 3. Immediate Repaint
    if (renderer && scene && camera) {
      renderer.render(scene, camera);
    }
  }, []);

  /**
   * Capture Clean Photorealistic Render Snapshot from Standard Beauty Angle
   */
  const captureStudioSnapshot = useCallback((isOriginal = false) => {
    const { renderer, scene, camera, nailMeshes, naturalNailMat } = threeContextRef.current;
    if (!renderer || !scene || !camera || !nailMeshes.length) return null;

    // Standard high-fashion beauty camera setup (Wide, well-balanced framing for all 5 fingers)
    const beautyPos = new THREE.Vector3(0, 2.65, 1.25);
    const beautyTarget = new THREE.Vector3(-0.04, 0.0, -0.36);

    // Save active interactive camera coordinates
    const savedPos = camera.position.clone();
    const savedRot = camera.rotation.clone();

    // Align to beauty perspective
    camera.position.copy(beautyPos);
    camera.lookAt(beautyTarget);

    let snapshot = null;

    if (isOriginal) {
      // Temporarily swap to natural unpolished nails
      const cachedGeoms = nailMeshes.map(n => n.mesh.geometry);
      const cachedMats = nailMeshes.map(n => n.mesh.material);

      nailMeshes.forEach(({ mesh, finger, scale }) => {
        mesh.geometry = createParametricNail('Oval', 'Short', finger, scale);
        mesh.material = naturalNailMat;
      });

      renderer.render(scene, camera);
      snapshot = renderer.domElement.toDataURL('image/jpeg', 0.95);

      // Restore styled meshes
      nailMeshes.forEach(({ mesh }, idx) => {
        mesh.geometry = cachedGeoms[idx];
        mesh.material = cachedMats[idx];
      });
    } else {
      renderer.render(scene, camera);
      snapshot = renderer.domElement.toDataURL('image/jpeg', 0.95);
    }

    // Restore interactive camera coordinates
    camera.position.copy(savedPos);
    camera.rotation.copy(savedRot);

    return snapshot;
  }, []);

  // Initialize Three.js Scene SYNCHRONOUSLY on mount
  useEffect(() => {
    if (!mountRef.current) return;
    const container = mountRef.current;
    container.innerHTML = '';

    const width = container.clientWidth || 440;
    const height = container.clientHeight || 500;

    let renderer = null;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    } catch {
      setWebGlAvailable(false);
      return;
    }

    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.98;

    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(studioBgColor);
    const studioEnvMap = createStudioEnvironmentMap();
    scene.environment = studioEnvMap;

    // Stable Camera Target focused on balanced center of the hand
    const targetPos = new THREE.Vector3(-0.04, 0.0, -0.36);

    // Camera: High-fashion beauty manicure perspective (~50° elevation), full hand & all 5 fingers framed
    const camera = new THREE.PerspectiveCamera(32, width / height, 0.1, 100);
    camera.position.set(0, 2.65, 1.25);
    camera.lookAt(targetPos);

    // OrbitControls: 360° Horizontal Rotation & Controlled Zoom (Pan Disabled)
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableRotate = true;
    controls.enableZoom = true; // Controlled zoom for close nail inspection
    controls.minDistance = 1.40; // Prevents clipping inside the hand
    controls.maxDistance = 4.80; // Full hand always visible at max zoom
    controls.enablePan = false;  // Disables panning to keep hand strictly centered
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.autoRotate = autoRotate;
    controls.autoRotateSpeed = 1.2;

    // Polar angle limits to prevent flipping upside down or clipping underneath
    controls.minPolarAngle = Math.PI / 4.8;
    controls.maxPolarAngle = Math.PI / 2.05;

    // Full 360-degree horizontal rotation
    controls.minAzimuthAngle = -Infinity;
    controls.maxAzimuthAngle = Infinity;

    controls.target.copy(targetPos);
    controls.update();

    // Multi-Angle Luxury Studio Lighting - Balanced to preserve natural human skin tones & depth
    const ambient = new THREE.AmbientLight(0xffede4, 0.36);
    scene.add(ambient);

    const keyLight = new THREE.DirectionalLight(0xfff8f4, 1.05);
    keyLight.position.set(2.2, 3.4, 2.0);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.width = 1024;
    keyLight.shadow.mapSize.height = 1024;
    keyLight.shadow.bias = -0.0002;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xfdedeb, 0.44);
    fillLight.position.set(-2.4, 2.2, 1.0);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xffe6e0, 0.50);
    rimLight.position.set(0, 2.4, -2.6);
    scene.add(rimLight);

    const frontSoftLight = new THREE.DirectionalLight(0xfff2ed, 0.30);
    frontSoftLight.position.set(0, 1.4, 2.0);
    scene.add(frontSoftLight);

    // Soft Radial Contact Shadow Plane
    const shadowCanvas = document.createElement('canvas');
    shadowCanvas.width = 256;
    shadowCanvas.height = 256;
    const sCtx = shadowCanvas.getContext('2d');
    const gradient = sCtx.createRadialGradient(128, 128, 18, 128, 128, 126);
    gradient.addColorStop(0, 'rgba(65, 40, 48, 0.22)');
    gradient.addColorStop(0.5, 'rgba(100, 70, 80, 0.08)');
    gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
    sCtx.fillStyle = gradient;
    sCtx.fillRect(0, 0, 256, 256);

    const shadowTexture = new THREE.CanvasTexture(shadowCanvas);
    const shadowPlaneGeom = new THREE.PlaneGeometry(2.6, 2.6);
    const shadowPlaneMat = new THREE.MeshBasicMaterial({
      map: shadowTexture,
      transparent: true,
      depthWrite: false,
    });
    const shadowMesh = new THREE.Mesh(shadowPlaneGeom, shadowPlaneMat);
    shadowMesh.rotation.x = -Math.PI / 2;
    shadowMesh.position.set(-0.04, -0.26, -0.65);
    scene.add(shadowMesh);

    // Hand Model Root Group
    const handRoot = new THREE.Group();
    handRoot.position.set(0, -0.04, 0);
    scene.add(handRoot);

    // Procedural Skin Textures & Subsurface Scattering Material (Natural Fair/Light Warm Human Skin Tone)
    const skinAlbedoTexture = createProceduralSkinAlbedoTexture();
    const skinBumpTexture = createProceduralSkinBumpTexture();
    const skinMaterial = new THREE.MeshPhysicalMaterial({
      map: skinAlbedoTexture,
      color: 0xffffff, // lets the warm natural albedo map provide rich, lifelike human skin color
      bumpMap: skinBumpTexture,
      bumpScale: 0.0028,
      roughness: 0.58, // soft velvety dermal texture, non-plastic
      metalness: 0.0,
      clearcoat: 0.02, // subtle natural dermal sebum, avoids synthetic plastic gloss
      clearcoatRoughness: 0.45,
      sheen: 0.65, // natural subcutaneous light scattering
      sheenColor: new THREE.Color(0xdc6b58), // warm living capillary glow along grazing angles
      sheenRoughness: 0.45,
      envMapIntensity: 0.18, // prevents studio softbox reflections from washing out skin
      transmission: 0.0,
      ior: 1.45,
    });

    // 1. Sculpted Solid Palm, Knuckles & Tapered Forearm (100% Closed Manifold - ZERO holes from ANY angle)
    const solidHandGeom = createSculptedSolidHand();
    const handMesh = new THREE.Mesh(solidHandGeom, skinMaterial);
    handMesh.position.set(0, 0, 0);
    handMesh.castShadow = true;
    handMesh.receiveShadow = true;
    handRoot.add(handMesh);

    // 2. Five Sculpted Fingers with Natural Proportions & Deep Anchoring Knuckles
    const fingerConfigs = [
      { name: 'thumb', x: -0.38, y: -0.06, z: -0.02, scale: 0.86, angleZ: -0.42, angleY: 0.38, angleX: 0.14 },
      { name: 'index', x: -0.23, y: 0.01, z: -0.40, scale: 0.94, angleZ: -0.04, angleY: 0.03, angleX: 0 },
      { name: 'middle', x: -0.07, y: 0.02, z: -0.44, scale: 1.02, angleZ: 0, angleY: 0, angleX: 0 },
      { name: 'ring', x: 0.10, y: 0.01, z: -0.40, scale: 0.95, angleZ: 0.03, angleY: -0.03, angleX: 0 },
      { name: 'pinky', x: 0.26, y: -0.02, z: -0.34, scale: 0.74, angleZ: 0.07, angleY: -0.06, angleX: 0 },
    ];

    // 3. Interdigital Webbing Bridges (Smooth, natural skin webs between fingers)
    const webConfigs = [
      { x: -0.15, y: 0.01, z: -0.38, width: 0.08, depth: 0.10 }, // Index-Middle
      { x: 0.015, y: 0.01, z: -0.38, width: 0.08, depth: 0.10 }, // Middle-Ring
      { x: 0.18, y: -0.005, z: -0.34, width: 0.07, depth: 0.09 }, // Ring-Pinky
      { x: -0.31, y: -0.025, z: -0.19, width: 0.10, depth: 0.14 }, // Thumb-Index
    ];
    webConfigs.forEach(w => {
      const wGeom = createInterdigitalWebbing(w.width, w.depth);
      const wMesh = new THREE.Mesh(wGeom, skinMaterial);
      wMesh.position.set(w.x, w.y, w.z);
      handRoot.add(wMesh);
    });

    const currentP = latestPropsRef.current;
    const initialColorHex = resolveColorHex(currentP.color);
    const createdNails = [];

    // Natural Unpolished Nail Material (Shared for "Before" state)
    const naturalBedTexture = createNaturalNailBedTexture();
    const naturalNailMat = new THREE.MeshPhysicalMaterial({
      map: naturalBedTexture,
      roughness: 0.16,
      metalness: 0.0,
      clearcoat: 0.65,
      clearcoatRoughness: 0.08,
      reflectivity: 0.92,
      ior: 1.54,
      side: THREE.DoubleSide,
    });

    fingerConfigs.forEach((cfg) => {
      const fingerGroup = new THREE.Group();
      fingerGroup.position.set(cfg.x, cfg.y, cfg.z);
      fingerGroup.rotation.z = cfg.angleZ;
      fingerGroup.rotation.y = cfg.angleY;
      if (cfg.angleX) fingerGroup.rotation.x = cfg.angleX;
      handRoot.add(fingerGroup);

      const totalLen = 0.92 * cfg.scale;
      const radius = 0.088 * cfg.scale;

      // Continuous sculpted finger geometry
      const fGeom = createSculptedFinger(totalLen, radius, cfg.name);
      const fMesh = new THREE.Mesh(fGeom, skinMaterial);
      fMesh.castShadow = true;
      fMesh.receiveShadow = true;
      fingerGroup.add(fMesh);

      // Dedicated MeshPhysicalMaterial per nail
      const nailMat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(initialColorHex),
        roughness: 0.03,
        metalness: 0.02,
        clearcoat: 1.0,
        clearcoatRoughness: 0.02,
        reflectivity: 0.96,
        ior: 1.58,
        side: THREE.DoubleSide,
      });

      const nailGeom = createParametricNail(currentP.shape, currentP.length, cfg.name, cfg.scale);
      const nailMesh = new THREE.Mesh(nailGeom, nailMat);
      nailMesh.castShadow = true;
      nailMesh.frustumCulled = false;

      // Position nail proudly on top of dorsal bed
      const zCuticle = -totalLen * 0.72;
      const factors = ANATOMICAL_FINGER_FACTORS[cfg.name] || { cuticleOffset: 0.015 };
      const yNail = (radius * 0.74 * 0.84) + factors.cuticleOffset;

      nailMesh.position.set(0, yNail, zCuticle);
      fingerGroup.add(nailMesh);

      createdNails.push({
        mesh: nailMesh,
        finger: cfg.name,
        scale: cfg.scale,
      });
    });

    // Save into threeContextRef
    threeContextRef.current = {
      renderer,
      scene,
      camera,
      controls,
      nailMeshes: createdNails,
      naturalNailMat,
    };
    window.__threeContext = threeContextRef.current;

    // Apply freshest props immediately
    const freshProps = latestPropsRef.current;
    applyCustomizationTo3D(freshProps.shape, freshProps.length, freshProps.color, freshProps.finish);

    // Capture initial Original and Styled Snapshots for Photorealistic Sample Preview
    const origShot = captureStudioSnapshot(true);
    const styledShot = captureStudioSnapshot(false);
    if (origShot) setOriginalSnapshot(origShot);
    if (styledShot) setStyledSnapshot(styledShot);

    // Continuous Render Loop
    let animFrameId = null;
    const animate = () => {
      animFrameId = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    const handleResize = () => {
      if (!container || !renderer || !camera) return;
      const w = container.clientWidth || 440;
      const h = container.clientHeight || 500;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      renderer.render(scene, camera);
    };
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      if (animFrameId) cancelAnimationFrame(animFrameId);
      if (renderer && renderer.domElement && renderer.domElement.parentNode) {
        renderer.domElement.parentNode.removeChild(renderer.domElement);
      }
      threeContextRef.current = {
        renderer: null,
        scene: null,
        camera: null,
        controls: null,
        nailMeshes: [],
        naturalNailMat: null,
      };
    };
  }, [applyCustomizationTo3D, captureStudioSnapshot]);

  // Synchronize auto-rotation state
  useEffect(() => {
    if (threeContextRef.current.controls) {
      threeContextRef.current.controls.autoRotate = autoRotate;
    }
  }, [autoRotate]);

  // UNIFIED CUSTOMIZATION EFFECT: Runs on EVERY filter change and prop update
  useEffect(() => {
    applyCustomizationTo3D(activeShape, activeLength, activeColor, activeFinish);
    // Update styled snapshot for Before/After Sample Preview immediately
    const styledShot = captureStudioSnapshot(false);
    if (styledShot) setStyledSnapshot(styledShot);
  }, [activeShape, activeLength, activeColor, activeFinish, applyCustomizationTo3D, captureStudioSnapshot]);

  // Synchronize Backdrop Colour with Three.js Scene and Before/After Snapshots
  useEffect(() => {
    const { scene, renderer, camera } = threeContextRef.current;
    if (scene) {
      scene.background.set(studioBgColor);
      if (renderer && camera) {
        renderer.render(scene, camera);
      }
      const origShot = captureStudioSnapshot(true);
      const styledShot = captureStudioSnapshot(false);
      if (origShot) setOriginalSnapshot(origShot);
      if (styledShot) setStyledSnapshot(styledShot);
    }
  }, [studioBgColor, captureStudioSnapshot]);

  const handleResetCamera = () => {
    const { camera, controls } = threeContextRef.current;
    if (controls && camera) {
      controls.reset();
      camera.position.set(0, 2.65, 1.25);
      controls.target.set(-0.04, 0.0, -0.36);
      controls.update();
      setZoomLevel(1.0);
    }
  };

  const handleZoom = (direction) => {
    const { camera, controls } = threeContextRef.current;
    if (!camera || !controls) return;
    const offset = camera.position.clone().sub(controls.target);
    const factor = direction === 'in' ? 0.85 : 1.18;
    offset.multiplyScalar(factor);

    // Clamp within min/max distance
    const dist = offset.length();
    if (dist >= 1.15 && dist <= 3.20) {
      camera.position.copy(controls.target).add(offset);
      controls.update();
      setZoomLevel(prev => (direction === 'in' ? Math.min(2.0, prev * 1.15) : Math.max(0.6, prev * 0.85)));
    }
  };

  const handleFullStudioReset = () => {
    handleResetCamera();
    setAutoRotate(false);
    if (onResetAll) {
      onResetAll();
    } else {
      onShapeChange?.('Almond');
      onLengthChange?.('Medium');
      onColorChange?.('#E8A0BF');
      onFinishChange?.('Glossy');
    }
  };

  // Split Slider Touch/Mouse Movement
  const handleSplitMove = (e) => {
    if (!isSplittingDragging || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const ratio = Math.max(0.04, Math.min(0.96, (clientX - rect.left) / rect.width));
    setSplitPos(ratio);
  };

  return (
    <div id="customizer-3d-section" className={`space-y-6 scroll-mt-28 ${className}`}>
      {/* TWO-COLUMN LAYOUT: Left Preview (~44%), Right Controls (~56%) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
        {/* LEFT COLUMN: Dual-Mode Presentation (Sample Preview vs 3D Studio) */}
        <div className="lg:col-span-5 lg:sticky lg:top-24 space-y-3">
          {/* Header Mode Segmented Switcher */}
          <div className="flex items-center justify-between gap-2 p-1.5 rounded-2xl bg-white border border-[#F0E6E5] shadow-2xs">
            <div className="flex items-center gap-1">
              <button
                onClick={() => setStudioMode('preview')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                  studioMode === 'preview'
                    ? 'bg-[#8E3A59] text-white shadow-xs'
                    : 'text-[#7A7279] hover:text-[#2C272E]'
                }`}
              >
                <Split className="w-3.5 h-3.5" />
                <span>Sample Preview</span>
              </button>

              <button
                onClick={() => setStudioMode('interactive')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                  studioMode === 'interactive'
                    ? 'bg-[#2C272E] text-white shadow-xs'
                    : 'text-[#7A7279] hover:text-[#2C272E]'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>3D Studio (360° & Zoom)</span>
              </button>
            </div>

            <span className="text-[10px] text-[#A89FA4] pr-2 hidden sm:block">
              {studioMode === 'preview' ? 'Before/After' : 'Live Three.js'}
            </span>
          </div>

          {/* MAIN PREVIEW CONTAINER */}
          <div
            ref={containerRef}
            onMouseMove={handleSplitMove}
            onTouchMove={handleSplitMove}
            onMouseUp={() => setIsSplittingDragging(false)}
            onTouchEnd={() => setIsSplittingDragging(false)}
            style={{ backgroundColor: studioBgColor }}
            className="relative aspect-[4/5] sm:aspect-square lg:aspect-[4/5] w-full rounded-3xl overflow-hidden border border-[#F0E6E5] shadow-xs select-none transition-colors duration-200"
          >
            {/* Subtle Studio Backlight Glow */}
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-72 h-72 rounded-full bg-radial from-white/35 to-transparent blur-3xl pointer-events-none" />

            {/* PRESENTATION A: PHOTOREALISTIC SAMPLE PREVIEW (BEFORE / AFTER SPLITTER) */}
            {studioMode === 'preview' && (
              <div className="absolute inset-0 z-10 w-full h-full">
                {/* 1. Underlying Styled "After" Image */}
                {styledSnapshot ? (
                  <img
                    src={viewFilter === 'original' ? originalSnapshot : styledSnapshot}
                    alt="Customized Atelier Nail Look"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-xs text-[#7A7279]">
                    Generating 3D sample preview...
                  </div>
                )}

                {/* 2. Left Clipped "Original" (Before) Image */}
                {viewFilter === 'split' && originalSnapshot && (
                  <div
                    className="absolute inset-0 overflow-hidden pointer-events-none"
                    style={{ width: `${splitPos * 100}%` }}
                  >
                    <img
                      src={originalSnapshot}
                      alt="Natural Nails Before"
                      className="absolute inset-0 w-full h-full object-cover max-w-none"
                      style={{ width: `${containerRef.current?.clientWidth || 440}px` }}
                    />
                  </div>
                )}

                {/* 3. Interactive Split Slider Handle */}
                {viewFilter === 'split' && (
                  <div
                    className="absolute top-0 bottom-0 z-20 flex items-center justify-center cursor-ew-resize touch-none"
                    style={{ left: `calc(${splitPos * 100}% - 14px)`, width: '28px' }}
                    onMouseDown={() => setIsSplittingDragging(true)}
                    onTouchStart={() => setIsSplittingDragging(true)}
                  >
                    <div className="w-0.5 h-full bg-white shadow-md relative flex items-center justify-center">
                      <div className="w-7 h-7 rounded-full bg-white border border-[#F0E6E5] shadow-md flex items-center justify-center text-[#8E3A59]">
                        <Split className="w-3.5 h-3.5 rotate-90" />
                      </div>
                    </div>
                  </div>
                )}

                {/* Top View Filter Modes: Split | Full Styled | Hold for Original */}
                <div className="absolute top-3 left-3 z-30 flex items-center gap-1 p-1 rounded-full bg-white/90 backdrop-blur-md border border-[#F0E6E5] text-[11px] shadow-2xs">
                  <button
                    onClick={() => setViewFilter('split')}
                    className={`px-2.5 py-1 rounded-full font-medium transition-colors cursor-pointer ${
                      viewFilter === 'split' ? 'bg-[#8E3A59] text-white shadow-2xs' : 'text-[#7A7279] hover:text-[#2C272E]'
                    }`}
                  >
                    Split
                  </button>
                  <button
                    onClick={() => setViewFilter('styled')}
                    className={`px-2.5 py-1 rounded-full font-medium transition-colors cursor-pointer ${
                      viewFilter === 'styled' ? 'bg-[#2C272E] text-white shadow-2xs' : 'text-[#7A7279] hover:text-[#2C272E]'
                    }`}
                  >
                    Styled
                  </button>
                  <button
                    onMouseDown={() => setViewFilter('original')}
                    onMouseUp={() => setViewFilter('split')}
                    onTouchStart={() => setViewFilter('original')}
                    onTouchEnd={() => setViewFilter('split')}
                    className="px-2.5 py-1 rounded-full font-medium text-[#7A7279] hover:text-[#8E3A59] transition-colors cursor-pointer"
                  >
                    Hold for Original
                  </button>
                </div>

                {/* Before / After Badges */}
                {viewFilter === 'split' && (
                  <>
                    <span className="absolute top-3.5 left-44 z-20 px-2 py-0.5 rounded-md bg-black/40 text-white text-[10px] font-semibold uppercase tracking-wider backdrop-blur-xs">
                      Natural
                    </span>
                    <span className="absolute top-3.5 right-3.5 z-20 px-2 py-0.5 rounded-md bg-[#8E3A59]/85 text-white text-[10px] font-semibold uppercase tracking-wider backdrop-blur-xs">
                      Atelier Look
                    </span>
                  </>
                )}

                {/* Bottom Information Pill */}
                <div className="absolute bottom-3.5 left-3.5 z-20 flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/90 backdrop-blur-md border border-[#F0E6E5] text-[10px] text-[#7A7279]">
                  <Info className="w-3 h-3 text-[#8E3A59]" />
                  <span>3D-Rendered Sample Preview • Drag divider to compare</span>
                </div>
              </div>
            )}

            {/* PRESENTATION B: 360° INTERACTIVE 3D STUDIO (WITH ZOOM) */}
            <div
              ref={mountRef}
              className={`absolute inset-0 w-full h-full cursor-grab active:cursor-grabbing transition-opacity duration-200 ${
                studioMode === 'interactive' && webGlAvailable
                  ? 'z-10 opacity-100 pointer-events-auto'
                  : 'z-0 opacity-0 pointer-events-none'
              }`}
            />

            {studioMode === 'interactive' && !webGlAvailable && (
              <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center space-y-3">
                <Palette className="w-8 h-8 text-[#8E3A59]" />
                <p className="text-xs text-[#7A7279]">
                  WebGL preview could not be loaded in your browser.
                </p>
              </div>
            )}

            {/* 3D Studio Controls Overlay: Zoom In, Zoom Out, Auto-Rotate, Reset */}
            {studioMode === 'interactive' && (
              <div className="absolute bottom-3.5 right-3.5 z-20 flex items-center gap-1.5 p-1 rounded-full bg-white/95 backdrop-blur-md border border-[#F0E6E5] shadow-xs">
                <button
                  onClick={() => handleZoom('in')}
                  className="p-1.5 rounded-full text-xs text-[#7A7279] hover:text-[#2C272E] transition-colors cursor-pointer"
                  title="Zoom In (or use mouse wheel)"
                  aria-label="Zoom in"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>

                <button
                  onClick={() => handleZoom('out')}
                  className="p-1.5 rounded-full text-xs text-[#7A7279] hover:text-[#2C272E] transition-colors cursor-pointer"
                  title="Zoom Out"
                  aria-label="Zoom out"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>

                <div className="w-px h-3.5 bg-[#F0E6E5]" />

                <button
                  onClick={() => setAutoRotate(!autoRotate)}
                  className={`p-1.5 rounded-full text-xs transition-colors cursor-pointer ${
                    autoRotate ? 'bg-[#2C272E] text-white' : 'text-[#7A7279] hover:text-[#2C272E]'
                  }`}
                  title={autoRotate ? 'Pause 360° rotation' : 'Auto-rotate 360°'}
                  aria-label="Toggle 360 degree rotation"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>

                <button
                  onClick={handleResetCamera}
                  className="p-1.5 rounded-full text-xs text-[#7A7279] hover:text-[#2C272E] transition-colors cursor-pointer"
                  title="Reset view"
                  aria-label="Reset view"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* 3D Drag & Zoom Hint */}
            {studioMode === 'interactive' && (
              <div className="absolute bottom-3.5 left-3.5 z-20 hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/85 backdrop-blur-md border border-[#F0E6E5] text-[10px] text-[#7A7279]">
                <Info className="w-3 h-3 text-[#8E3A59]" />
                <span>Drag to rotate 360° • Scroll wheel to zoom</span>
              </div>
            )}
          </div>

          {/* Studio Backdrop Colour Picker (Presets + Custom) */}
          <div className="flex items-center justify-between gap-2 p-2 rounded-2xl bg-white border border-[#F0E6E5] shadow-2xs">
            <div className="flex items-center gap-1.5 pl-1 shrink-0">
              <Palette className="w-3.5 h-3.5 text-[#8E3A59]" />
              <span className="text-[11px] font-semibold text-[#2C272E]">Backdrop</span>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap justify-end">
              {STUDIO_BACKGROUND_PRESETS.map((preset) => {
                const isSelected = studioBgColor.toLowerCase() === preset.hex.toLowerCase();
                return (
                  <button
                    key={preset.id}
                    onClick={() => setStudioBgColor(preset.hex)}
                    className={`w-5 h-5 sm:w-5.5 sm:h-5.5 rounded-full border transition-all cursor-pointer relative shrink-0 ${
                      isSelected
                        ? 'scale-110 border-[#8E3A59] shadow-xs ring-2 ring-[#8E3A59]/25'
                        : 'border-[#E2D5D3] hover:scale-105'
                    }`}
                    style={{ backgroundColor: preset.hex }}
                    title={`${preset.name} (${preset.hex})`}
                    aria-label={`Select ${preset.name} backdrop`}
                  >
                    {isSelected && (
                      <span className="absolute inset-0 flex items-center justify-center">
                        <Check className="w-2.5 h-2.5 text-[#8E3A59]" />
                      </span>
                    )}
                  </button>
                );
              })}

              {/* Custom Colour Picker Input */}
              <label
                htmlFor="custom-studio-bg"
                className="w-5 h-5 sm:w-5.5 sm:h-5.5 rounded-full border border-dashed border-[#8E3A59] flex items-center justify-center cursor-pointer hover:scale-105 transition-transform bg-[#FAF7F5] relative shrink-0"
                title="Choose custom backdrop colour"
              >
                <Sliders className="w-2.5 h-2.5 text-[#8E3A59]" />
                <input
                  id="custom-studio-bg"
                  type="color"
                  value={studioBgColor}
                  onChange={(e) => setStudioBgColor(e.target.value)}
                  className="sr-only"
                />
              </label>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: Single Source of Truth Customization Controls */}
        <div className="lg:col-span-7">
          <DesignControls
            activeShape={activeShape}
            activeLength={activeLength}
            activeColor={activeColor}
            activeFinish={activeFinish}
            onShapeChange={onShapeChange}
            onLengthChange={onLengthChange}
            onColorChange={onColorChange}
            onFinishChange={onFinishChange}
            onResetAll={handleFullStudioReset}
          />
        </div>
      </div>
    </div>
  );
}

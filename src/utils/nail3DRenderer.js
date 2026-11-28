import * as THREE from 'three';

// Color map fallback for known color names matching HandCustomizer3D
export const COLOR_NAME_MAP = {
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

export function resolveColorHex(raw) {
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

/**
 * Luxury Studio Environment Map Generator
 * Identical to HandCustomizer3D - creates balanced softbox reflections for chrome and glossy nails
 */
export function createStudioEnvironmentMap() {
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

  // Overhead zenith softbox highlight (directly above nail for top-down & grazing reflection)
  ctx.fillStyle = 'rgba(255, 255, 255, 0.98)';
  ctx.beginPath();
  ctx.ellipse(256, 20, 130, 20, 0, 0, Math.PI * 2);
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
 * Procedural Texture Generators for Specialty Finishes (identical to HandCustomizer3D)
 */
export function createFrenchTipTexture(colorHex) {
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

export function createGlitterTexture(colorHex) {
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

export function createCatEyeTexture(colorHex) {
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
 * Anatomical Multipliers Per Finger (identical to HandCustomizer3D)
 */
export const ANATOMICAL_FINGER_FACTORS = {
  thumb: { widthMult: 1.16, lengthMult: 1.02, curveMult: 1.15, cuticleOffset: 0.018 },
  index: { widthMult: 0.94, lengthMult: 0.98, curveMult: 1.00, cuticleOffset: 0.015 },
  middle: { widthMult: 1.00, lengthMult: 1.04, curveMult: 1.00, cuticleOffset: 0.015 },
  ring: { widthMult: 0.92, lengthMult: 1.00, curveMult: 1.00, cuticleOffset: 0.015 },
  pinky: { widthMult: 0.74, lengthMult: 0.86, curveMult: 0.92, cuticleOffset: 0.013 },
};

/**
 * Create Anatomical Parametric Nail Geometry (identical to HandCustomizer3D)
 */
export function createParametricNail(shape, length, fingerName = 'middle', scale = 1.0) {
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

  const segX = 24;
  const segZ = 36;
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

// -------------------------------------------------------------
// Dedicated Offscreen Three.js Renderer for Transparent 3D Nails
// -------------------------------------------------------------
let offscreenRenderer = null;
let offscreenScene = null;
let offscreenCamera = null;
let offscreenMesh = null;
let offscreenMaterial = null;
let offscreenEnvMap = null;

const CACHE = new Map();

function getOffscreenRenderer() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return null;
  if (!offscreenRenderer) {
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 256;
      canvas.height = 384;
      offscreenRenderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        alpha: true,
        preserveDrawingBuffer: true,
        powerPreference: 'high-performance',
      });
      offscreenRenderer.setSize(256, 384);
      offscreenRenderer.setPixelRatio(1);
      offscreenRenderer.toneMapping = THREE.ACESFilmicToneMapping;
      offscreenRenderer.toneMappingExposure = 1.02;

      offscreenScene = new THREE.Scene();
      // Completely transparent background
      offscreenScene.background = null;

      offscreenEnvMap = createStudioEnvironmentMap();
      offscreenScene.environment = offscreenEnvMap;

      // Studio Lighting matching HandCustomizer3D
      const ambient = new THREE.AmbientLight(0xffede4, 0.42);
      offscreenScene.add(ambient);

      const keyLight = new THREE.DirectionalLight(0xfff8f4, 1.15);
      keyLight.position.set(2.0, 3.2, 2.0);
      offscreenScene.add(keyLight);

      const fillLight = new THREE.DirectionalLight(0xfdedeb, 0.50);
      fillLight.position.set(-2.2, 2.0, 1.2);
      offscreenScene.add(fillLight);

      const rimLight = new THREE.DirectionalLight(0xffe6e0, 0.45);
      rimLight.position.set(0, 2.4, -2.6);
      offscreenScene.add(rimLight);

      const frontLight = new THREE.DirectionalLight(0xfff2ed, 0.38);
      frontLight.position.set(0, 1.6, 2.0);
      offscreenScene.add(frontLight);

      // Dedicated apex specular ridge light: produces the crisp longitudinal spine highlight seen in HandCustomizer3D
      const apexLight = new THREE.DirectionalLight(0xffffff, 0.75);
      apexLight.position.set(0.12, 2.6, 0.35);
      offscreenScene.add(apexLight);

      offscreenMaterial = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#E8A0BF'),
        roughness: 0.03,
        metalness: 0.02,
        clearcoat: 1.0,
        clearcoatRoughness: 0.02,
        reflectivity: 0.96,
        ior: 1.58,
        side: THREE.DoubleSide,
      });

      offscreenCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 10);
    } catch (e) {
      console.warn('[nail3DRenderer] Offscreen WebGL initialization failed:', e);
      return null;
    }
  }
  return offscreenRenderer;
}

/**
 * Render an individual 3D nail with authentic Three.js geometry, material, lighting & transparent background
 * @returns {{ canvas: HTMLCanvasElement, shape: string, length: string, color: string, finish: string, finger: string, cuticleNormY: number, tipNormY: number, nailSpanNormY: number }}
 */
export function render3DNail(shape = 'Almond', length = 'Medium', color = '#E8A0BF', finish = 'Glossy', finger = 'middle') {
  const colorHex = resolveColorHex(color);
  const fingerKey = (finger || 'middle').toLowerCase();
  const cacheKey = `${shape}_${length}_${colorHex}_${finish}_${fingerKey}`;
  if (CACHE.has(cacheKey)) {
    return CACHE.get(cacheKey);
  }

  const renderer = getOffscreenRenderer();
  if (!renderer) return null;

  // 1. Update Material in-place
  const targetColor = new THREE.Color(colorHex);
  offscreenMaterial.color.copy(targetColor);

  if (finish === 'Matte') {
    if (offscreenMaterial.map) {
      offscreenMaterial.map.dispose();
      offscreenMaterial.map = null;
    }
    offscreenMaterial.roughness = 0.94;
    offscreenMaterial.metalness = 0.0;
    offscreenMaterial.clearcoat = 0.0;
  } else if (finish === 'Chrome') {
    if (offscreenMaterial.map) {
      offscreenMaterial.map.dispose();
      offscreenMaterial.map = null;
    }
    offscreenMaterial.roughness = 0.06;
    offscreenMaterial.metalness = 0.96;
    offscreenMaterial.clearcoat = 0.70;
  } else if (finish === 'French Tip' || finish === 'French') {
    if (offscreenMaterial.map) offscreenMaterial.map.dispose();
    offscreenMaterial.map = createFrenchTipTexture(colorHex);
    offscreenMaterial.roughness = 0.04;
    offscreenMaterial.metalness = 0.02;
    offscreenMaterial.clearcoat = 1.0;
    offscreenMaterial.clearcoatRoughness = 0.02;
  } else if (finish === 'Glitter') {
    if (offscreenMaterial.map) offscreenMaterial.map.dispose();
    offscreenMaterial.map = createGlitterTexture(colorHex);
    offscreenMaterial.roughness = 0.12;
    offscreenMaterial.metalness = 0.40;
    offscreenMaterial.clearcoat = 1.0;
    offscreenMaterial.clearcoatRoughness = 0.04;
  } else if (finish === 'Cat Eye') {
    if (offscreenMaterial.map) offscreenMaterial.map.dispose();
    offscreenMaterial.map = createCatEyeTexture(colorHex);
    offscreenMaterial.roughness = 0.08;
    offscreenMaterial.metalness = 0.05;
    offscreenMaterial.clearcoat = 1.0;
    offscreenMaterial.clearcoatRoughness = 0.03;
  } else {
    // High-gloss salon gel (Glossy)
    if (offscreenMaterial.map) {
      offscreenMaterial.map.dispose();
      offscreenMaterial.map = null;
    }
    offscreenMaterial.roughness = 0.03;
    offscreenMaterial.metalness = 0.02;
    offscreenMaterial.clearcoat = 1.0;
    offscreenMaterial.clearcoatRoughness = 0.02;
  }
  offscreenMaterial.needsUpdate = true;

  // 2. Build 3D Mesh
  const geom = createParametricNail(shape, length, fingerKey, 1.0);
  geom.computeBoundingBox();
  const bbox = geom.boundingBox;
  const L = bbox.max.z - bbox.min.z;
  const W = bbox.max.x - bbox.min.x;

  if (offscreenMesh) {
    offscreenScene.remove(offscreenMesh);
    if (offscreenMesh.geometry) offscreenMesh.geometry.dispose();
  }
  offscreenMesh = new THREE.Mesh(geom, offscreenMaterial);
  offscreenScene.add(offscreenMesh);

  // 3. Configure Orthographic Camera Frame
  // Canvas size: 256 x 384
  const marginFactor = 1.10;
  const orthoHeight = L * marginFactor;
  const orthoWidth = orthoHeight * (256 / 384);
  const fractionW = W / orthoWidth;

  offscreenCamera.left = -orthoWidth / 2;
  offscreenCamera.right = orthoWidth / 2;
  offscreenCamera.top = orthoHeight / 2;
  offscreenCamera.bottom = -orthoHeight / 2;
  offscreenCamera.position.set(0, 1.8, -L / 2);
  offscreenCamera.up.set(0, 0, -1); // -Z (tip) is UP on canvas, +X is RIGHT
  offscreenCamera.lookAt(0, 0, -L / 2);
  offscreenCamera.updateProjectionMatrix();

  // 4. Render 3D nail
  renderer.render(offscreenScene, offscreenCamera);

  // 5. Copy rendered pixels to an isolated canvas
  const outCanvas = document.createElement('canvas');
  outCanvas.width = 256;
  outCanvas.height = 384;
  const outCtx = outCanvas.getContext('2d');
  outCtx.drawImage(renderer.domElement, 0, 0);

  const result = {
    canvas: outCanvas,
    shape,
    length,
    color: colorHex,
    finish,
    finger: fingerKey,
    cuticleNormY: 0.5 + 0.5 / marginFactor, // ~0.9545
    tipNormY: 0.5 - 0.5 / marginFactor,     // ~0.0455
    nailSpanNormY: 1.0 / marginFactor,       // ~0.9090
    centerNormX: 0.5,
    fractionW,
  };

  CACHE.set(cacheKey, result);
  return result;
}

/**
 * Pre-generate all 5 individual 3D nails for immediate use
 */
export function get3DNailsSet({ shape = 'Almond', length = 'Medium', color = '#E8A0BF', finish = 'Glossy' }) {
  const fingers = ['thumb', 'index', 'middle', 'ring', 'pinky'];
  const res = {};
  for (const f of fingers) {
    res[f] = render3DNail(shape, length, color, finish, f);
  }
  return res;
}

if (typeof window !== 'undefined') {
  window.__render3DNail = render3DNail;
}

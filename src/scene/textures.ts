import * as THREE from 'three';

let cachedWoodBump: THREE.CanvasTexture | null = null;
let cachedStoneBump: THREE.CanvasTexture | null = null;
let cachedContactShadow: THREE.CanvasTexture | null = null;
let cachedSailEmblem: THREE.CanvasTexture | null = null;
let cachedNavySailEmblem: THREE.CanvasTexture | null = null;

/** Procedural grayscale wood-plank grain bump/roughness texture */
export function getWoodBumpTexture(): THREE.CanvasTexture {
  if (cachedWoodBump) return cachedWoodBump;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);

  // Horizontal wood planks + grain lines
  for (let p = 0; p < 6; p++) {
    const y = Math.floor((p * 256) / 6);
    ctx.fillStyle = `rgb(${115 + (p % 2) * 16}, ${115 + (p % 2) * 16}, ${115 + (p % 2) * 16})`;
    ctx.fillRect(0, y + 2, 256, Math.floor(256 / 6) - 3);
    ctx.fillStyle = '#383838';
    ctx.fillRect(0, y, 256, 2);

    ctx.strokeStyle = 'rgba(210,210,210,0.18)';
    for (let g = 0; g < 10; g++) {
      const gy = y + 4 + g * 3.5;
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.bezierCurveTo(85, gy + Math.sin(p + g) * 2, 170, gy - Math.cos(g) * 2, 256, gy);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.needsUpdate = true;
  cachedWoodBump = tex;
  return tex;
}

/** Procedural grayscale stone masonry micro-relief texture */
export function getStoneBumpTexture(): THREE.CanvasTexture {
  if (cachedStoneBump) return cachedStoneBump;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#757575';
  ctx.fillRect(0, 0, 256, 256);

  for (let row = 0; row < 8; row++) {
    const y = row * 32;
    const offset = (row % 2) * 24;
    for (let col = -1; col < 6; col++) {
      const x = col * 52 + offset;
      const shade = 108 + ((row * 31 + col * 17) & 31);
      ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
      ctx.fillRect(x + 2, y + 2, 48, 28);
      ctx.strokeStyle = '#3a3a3a';
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 1, y + 1, 50, 30);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.needsUpdate = true;
  cachedStoneBump = tex;
  return tex;
}

/** Soft radial contact shadow disc texture for clear figure-ground grounding */
export function getContactShadowTexture(): THREE.CanvasTexture {
  if (cachedContactShadow) return cachedContactShadow;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
  grad.addColorStop(0, 'rgba(6, 12, 20, 0.72)');
  grad.addColorStop(0.55, 'rgba(6, 12, 20, 0.34)');
  grad.addColorStop(1, 'rgba(6, 12, 20, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  cachedContactShadow = tex;
  return tex;
}

/** Original Dawnbreaker Sun-Compass sail emblem (SRGB color texture) */
export function getPirateSailTexture(): THREE.CanvasTexture {
  if (cachedSailEmblem) return cachedSailEmblem;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // Warm cream sailcloth with subtle horizontal stitched seams
  ctx.fillStyle = '#f3e7ce';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = 'rgba(130, 106, 74, 0.25)';
  ctx.lineWidth = 2;
  for (let y = 32; y < 256; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }

  // Crimson & gold Sun-Compass crest (100% original emblem)
  ctx.save();
  ctx.translate(128, 128);
  ctx.fillStyle = '#c84236';
  ctx.beginPath();
  ctx.arc(0, 0, 56, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#f3e7ce';
  ctx.beginPath();
  ctx.arc(0, 0, 42, 0, Math.PI * 2);
  ctx.fill();

  // 8-point compass star
  ctx.fillStyle = '#182b3f';
  for (let i = 0; i < 8; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI) / 4);
    ctx.beginPath();
    ctx.moveTo(0, i % 2 === 0 ? -52 : -34);
    ctx.lineTo(9, 0);
    ctx.lineTo(0, 8);
    ctx.lineTo(-9, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  ctx.fillStyle = '#d4a24c';
  ctx.beginPath();
  ctx.arc(0, 0, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  cachedSailEmblem = tex;
  return tex;
}

/** Original Grand Navy Anchor sail emblem */
export function getNavySailTexture(): THREE.CanvasTexture {
  if (cachedNavySailEmblem) return cachedNavySailEmblem;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#edf3f8';
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = '#1e4f8a';
  ctx.fillRect(0, 22, 256, 18);
  ctx.fillRect(0, 216, 256, 18);

  // Stylized geometric anchor crest
  ctx.save();
  ctx.translate(128, 128);
  ctx.strokeStyle = '#1e4f8a';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(0, -48);
  ctx.lineTo(0, 44);
  ctx.moveTo(-28, -24);
  ctx.lineTo(28, -24);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 16, 36, 0.25, Math.PI - 0.25);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, -54, 10, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  cachedNavySailEmblem = tex;
  return tex;
}

const cachedRuneTextures = new Map<string, THREE.CanvasTexture>();

/** Procedural carved ancient Poneglyph stone rune tablet texture */
export function getPoneglyphRuneTexture(
  stoneHex = '#2a2228',
  glyphHex = '#f2cf72',
): THREE.CanvasTexture {
  const key = `${stoneHex}:${glyphHex}`;
  const existing = cachedRuneTextures.get(key);
  if (existing) return existing;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = stoneHex;
  ctx.fillRect(0, 0, 256, 256);

  // Chiseled stone frame border
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, 236, 236);

  // Ancient geometric maritime glyphs (6x6 grid)
  ctx.strokeStyle = glyphHex;
  ctx.lineWidth = 3;
  for (let row = 0; row < 5; row++) {
    for (let col = 0; col < 5; col++) {
      const cx = 36 + col * 46;
      const cy = 36 + row * 46;
      const seed = (row * 7 + col * 13) % 5;
      ctx.beginPath();
      if (seed === 0) {
        ctx.arc(cx, cy, 10, 0, Math.PI * 2);
        ctx.moveTo(cx, cy - 14);
        ctx.lineTo(cx, cy + 14);
      } else if (seed === 1) {
        ctx.moveTo(cx - 12, cy - 10);
        ctx.lineTo(cx + 12, cy - 10);
        ctx.lineTo(cx, cy + 12);
        ctx.closePath();
      } else if (seed === 2) {
        ctx.moveTo(cx - 12, cy);
        ctx.lineTo(cx + 12, cy);
        ctx.moveTo(cx - 8, cy - 10);
        ctx.lineTo(cx - 8, cy + 10);
        ctx.moveTo(cx + 8, cy - 10);
        ctx.lineTo(cx + 8, cy + 10);
      } else if (seed === 3) {
        ctx.moveTo(cx - 11, cy + 9);
        ctx.lineTo(cx, cy - 11);
        ctx.lineTo(cx + 11, cy + 9);
        ctx.moveTo(cx - 6, cy + 2);
        ctx.lineTo(cx + 6, cy + 2);
      } else {
        ctx.rect(cx - 9, cy - 9, 18, 18);
        ctx.moveTo(cx - 9, cy - 9);
        ctx.lineTo(cx + 9, cy + 9);
      }
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  cachedRuneTextures.set(key, tex);
  return tex;
}

const cachedRivalSailTextures = new Map<string, THREE.CanvasTexture>();

/** Procedural Crimson Wake / Saga II Rival Flagship sail texture */
export function getRivalSailTexture(
  sailHex = '#7c1d24',
  accentHex = '#f59e0b',
): THREE.CanvasTexture {
  const key = `${sailHex}:${accentHex}`;
  const existing = cachedRivalSailTextures.get(key);
  if (existing) return existing;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = sailHex;
  ctx.fillRect(0, 0, 256, 256);

  // Diagonal storm stripes
  ctx.fillStyle = 'rgba(10, 14, 20, 0.25)';
  ctx.fillRect(0, 28, 256, 16);
  ctx.fillRect(0, 212, 256, 16);

  // Twin crossed sabers + ember diamond crest
  ctx.save();
  ctx.translate(128, 128);
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(-54, -54);
  ctx.lineTo(54, 54);
  ctx.moveTo(54, -54);
  ctx.lineTo(-54, 54);
  ctx.stroke();

  ctx.fillStyle = '#f8f1df';
  ctx.beginPath();
  ctx.moveTo(0, -34);
  ctx.lineTo(26, 0);
  ctx.lineTo(0, 34);
  ctx.lineTo(-26, 0);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = sailHex;
  ctx.beginPath();
  ctx.arc(0, 0, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  cachedRivalSailTextures.set(key, tex);
  return tex;
}

let cachedSoftGlow: THREE.CanvasTexture | null = null;
let cachedSparkleParticle: THREE.CanvasTexture | null = null;
let cachedHealCrossParticle: THREE.CanvasTexture | null = null;

/** Smooth multi-stop radial glow sprite for additive ground pools and floating aura motes */
export function getSoftGlowTexture(): THREE.CanvasTexture {
  if (cachedSoftGlow) return cachedSoftGlow;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.22, 'rgba(255, 255, 255, 0.82)');
  grad.addColorStop(0.55, 'rgba(255, 255, 255, 0.28)');
  grad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  cachedSoftGlow = tex;
  return tex;
}

/** Crisp 4-point Smash star-sparkle sprite for high-energy attack, speed, and smash aura particles */
export function getSparkleParticleTexture(): THREE.CanvasTexture {
  if (cachedSparkleParticle) return cachedSparkleParticle;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  // Soft radial halo base
  const halo = ctx.createRadialGradient(64, 64, 2, 64, 64, 58);
  halo.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  halo.addColorStop(0.28, 'rgba(255, 255, 255, 0.58)');
  halo.addColorStop(0.65, 'rgba(255, 255, 255, 0.14)');
  halo.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, 128, 128);

  // Sharp 4-point star flare
  ctx.save();
  ctx.translate(64, 64);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
  ctx.beginPath();
  ctx.moveTo(0, -56);
  ctx.quadraticCurveTo(6, -6, 56, 0);
  ctx.quadraticCurveTo(6, 6, 0, 56);
  ctx.quadraticCurveTo(-6, 6, -56, 0);
  ctx.quadraticCurveTo(-6, -6, 0, -56);
  ctx.closePath();
  ctx.fill();

  // Subtle diagonal secondary rays
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.beginPath();
  ctx.moveTo(0, -32);
  ctx.quadraticCurveTo(4, -4, 32, 0);
  ctx.quadraticCurveTo(4, 4, 0, 32);
  ctx.quadraticCurveTo(-4, 4, -32, 0);
  ctx.quadraticCurveTo(-4, -4, 0, -32);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  cachedSparkleParticle = tex;
  return tex;
}

/** Luminous healing '+' cross enclosed in a soft halo for Health pickup rising particles */
export function getHealCrossParticleTexture(): THREE.CanvasTexture {
  if (cachedHealCrossParticle) return cachedHealCrossParticle;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  const halo = ctx.createRadialGradient(64, 64, 4, 64, 64, 58);
  halo.addColorStop(0.0, 'rgba(255, 255, 255, 0.92)');
  halo.addColorStop(0.38, 'rgba(255, 255, 255, 0.45)');
  halo.addColorStop(0.75, 'rgba(255, 255, 255, 0.12)');
  halo.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, 128, 128);

  // Crisp glowing '+' emblem
  ctx.fillStyle = 'rgba(255, 255, 255, 0.98)';
  ctx.fillRect(52, 22, 24, 84);
  ctx.fillRect(22, 52, 84, 24);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  cachedHealCrossParticle = tex;
  return tex;
}

const cachedDamagePopupTextures = new Map<string, THREE.CanvasTexture>();
const MAX_CACHED_DAMAGE_POPUP_TEXTURES = 48;

/**
 * Crisp billboarded CanvasTexture for floating 3D combat damage/heal numbers.
 * Colored by semantic damage type with a bold gradient fill, dark outline, and compact type badge.
 * Uses a bounded LRU map (disposing evicted textures) to prevent GPU memory growth.
 */
export function getDamagePopupTexture(
  text: string,
  typeLabel: string,
  color: string,
  coreColor: string,
  strokeColor: string,
  isCrit = false,
): THREE.CanvasTexture {
  const key = `${text}|${typeLabel}|${color}|${coreColor}|${strokeColor}|${isCrit ? 1 : 0}`;
  const existing = cachedDamagePopupTextures.get(key);
  if (existing) {
    // Refresh LRU recency
    cachedDamagePopupTextures.delete(key);
    cachedDamagePopupTextures.set(key, existing);
    return existing;
  }

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 128);

  // Subtle dark radial legibility scrim behind number (no harsh box)
  const scrim = ctx.createRadialGradient(128, 62, 8, 128, 62, 88);
  scrim.addColorStop(0, 'rgba(6, 12, 22, 0.52)');
  scrim.addColorStop(0.65, 'rgba(6, 12, 22, 0.18)');
  scrim.addColorStop(1, 'rgba(6, 12, 22, 0.0)');
  ctx.fillStyle = scrim;
  ctx.fillRect(0, 0, 256, 128);

  // Main Damage / Heal Number
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.miterLimit = 2;

  const numFontSize = isCrit ? 64 : 54;
  ctx.font = `900 ${numFontSize}px "Trebuchet MS", "Arial Black", system-ui, sans-serif`;

  // Drop shadow + thick contrasting stroke
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.78)';
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 3;
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = isCrit ? 12 : 10;
  ctx.strokeText(text, 128, 52);
  ctx.restore();

  // Gradient fill from luminous core to semantic damage-type color
  const grad = ctx.createLinearGradient(0, 20, 0, 82);
  grad.addColorStop(0.0, coreColor);
  grad.addColorStop(0.55, color);
  grad.addColorStop(1.0, color);
  ctx.fillStyle = grad;
  ctx.fillText(text, 128, 52);

  // Compact semantic damage-type label below the number (e.g. FIRE, STORM, HAKI, SLASH, HEAL)
  if (typeLabel) {
    ctx.font = `800 ${isCrit ? 19 : 17}px "Trebuchet MS", system-ui, sans-serif`;
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 6;
    ctx.strokeText(typeLabel, 128, 100);
    ctx.fillStyle = isCrit ? '#fef08a' : coreColor;
    ctx.fillText(typeLabel, 128, 100);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;

  if (cachedDamagePopupTextures.size >= MAX_CACHED_DAMAGE_POPUP_TEXTURES) {
    const oldestKey = cachedDamagePopupTextures.keys().next().value;
    if (oldestKey !== undefined) {
      const oldestTex = cachedDamagePopupTextures.get(oldestKey);
      oldestTex?.dispose();
      cachedDamagePopupTextures.delete(oldestKey);
    }
  }
  cachedDamagePopupTextures.set(key, tex);
  return tex;
}

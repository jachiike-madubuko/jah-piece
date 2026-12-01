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

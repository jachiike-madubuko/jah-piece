/**
 * Three.js arena for Captain Kuro — claw cones, Shakushi lines, multi-image feint.
 */

import * as THREE from 'three';
import { KURO, ARENA, CREW } from './kuroSpec.js';

export function createArena(canvasHost) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setSize(canvasHost.clientWidth, canvasHost.clientHeight);
  renderer.shadowMap.enabled = true;
  canvasHost.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x1a2430);
  scene.fog = new THREE.Fog(0x1a2430, 28, 55);

  const camera = new THREE.PerspectiveCamera(
    50,
    canvasHost.clientWidth / Math.max(1, canvasHost.clientHeight),
    0.1,
    120,
  );
  camera.position.set(0, 14, 18);

  const camState = { yaw: 0.35, pitch: 0.55, zoom: 18, shake: 0 };

  scene.add(new THREE.HemisphereLight(0xb8d4f0, 0x3a2a1a, 0.85));
  const sun = new THREE.DirectionalLight(0xfff0d8, 1.05);
  sun.position.set(8, 16, 6);
  sun.castShadow = true;
  scene.add(sun);

  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(ARENA.hardRadius + 1.5, 64),
    new THREE.MeshStandardMaterial({ color: 0x3a4a38, roughness: 0.92, metalness: 0.05 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(ARENA.hardRadius - 0.15, ARENA.hardRadius + 0.15, 64),
    new THREE.MeshBasicMaterial({ color: 0x8a9a6a, side: THREE.DoubleSide }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.02;
  scene.add(ring);

  // Slope hint (Syrup Village)
  const slope = new THREE.Mesh(
    new THREE.BoxGeometry(14, 0.2, 20),
    new THREE.MeshStandardMaterial({ color: 0x5a6b48, roughness: 0.9 }),
  );
  slope.position.set(0, 0.05, 2);
  slope.rotation.x = -0.04;
  scene.add(slope);

  // Kuro body
  const coreGroup = new THREE.Group();
  const torso = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.55, 1.2, 6, 12),
    new THREE.MeshStandardMaterial({ color: 0x2a2a32, roughness: 0.5, metalness: 0.2 }),
  );
  torso.position.y = 1.2;
  torso.castShadow = true;
  coreGroup.add(torso);
  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.42, 16, 16),
    new THREE.MeshStandardMaterial({ color: 0xe8d4b8, roughness: 0.55 }),
  );
  head.position.y = 2.35;
  coreGroup.add(head);
  const glasses = new THREE.Mesh(
    new THREE.BoxGeometry(0.55, 0.12, 0.12),
    new THREE.MeshStandardMaterial({ color: 0x111111, metalness: 0.6 }),
  );
  glasses.position.set(0, 2.38, 0.32);
  coreGroup.add(glasses);
  const coreHalo = new THREE.Mesh(
    new THREE.RingGeometry(0.95, 1.15, 32),
    new THREE.MeshBasicMaterial({
      color: 0xc9a227,
      transparent: true,
      opacity: 0.7,
      side: THREE.DoubleSide,
    }),
  );
  coreHalo.rotation.x = -Math.PI / 2;
  coreHalo.position.y = 0.05;
  coreGroup.add(coreHalo);
  const coreLabel = makeSpriteLabel('KURO', '#c9a227');
  coreLabel.position.set(0, 3.1, 0);
  coreGroup.add(coreLabel);
  scene.add(coreGroup);

  // Feint image ghosts
  const imageMeshes = [];
  for (let i = 0; i < KURO.imageCount; i += 1) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.5, 1.1, 4, 10),
      new THREE.MeshStandardMaterial({
        color: 0x3a3a48,
        transparent: true,
        opacity: 0.55,
        roughness: 0.45,
      }),
    );
    body.position.y = 1.15;
    g.add(body);
    const outline = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.58, 1.2, 4, 10),
      new THREE.MeshBasicMaterial({
        color: 0x88aaff,
        wireframe: true,
        transparent: true,
        opacity: 0.5,
      }),
    );
    outline.position.y = 1.15;
    g.add(outline);
    const lbl = makeSpriteLabel(`IMG ${i}`, '#88aaff');
    lbl.position.y = 2.9;
    g.add(lbl);
    g.visible = false;
    scene.add(g);
    imageMeshes.push({ group: g, body, outline, label: lbl, index: i });
  }

  const crewMeshes = {
    jahffy: makeCrewMesh(CREW.jahffy.color, 'Jahffy'),
    zoro: makeCrewMesh(CREW.zoro.color, 'Zoro'),
  };
  scene.add(crewMeshes.jahffy);
  scene.add(crewMeshes.zoro);

  // Claw cone telegraph
  const clawCone = new THREE.Mesh(
    new THREE.CircleGeometry(KURO.clawReach, 32, 0, (KURO.clawConeAngleDeg * Math.PI) / 180),
    new THREE.MeshBasicMaterial({
      color: 0xff6644,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
    }),
  );
  clawCone.rotation.x = -Math.PI / 2;
  clawCone.position.y = 0.07;
  scene.add(clawCone);

  // Shakushi line telegraph
  const dashLine = new THREE.Mesh(
    new THREE.PlaneGeometry(1.1, KURO.shakushiDashLength),
    new THREE.MeshBasicMaterial({
      color: 0xffcc44,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
    }),
  );
  dashLine.rotation.x = -Math.PI / 2;
  dashLine.position.y = 0.08;
  scene.add(dashLine);

  const fxRoot = new THREE.Group();
  scene.add(fxRoot);
  const sparkMeshes = [];
  const numberSprites = [];

  // Screen-projected edge pin cache (world → NDC → clamp)
  const edgePinScratch = new THREE.Vector3();

  function makeCrewMesh(color, name) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.35, 0.85, 4, 10),
      new THREE.MeshStandardMaterial({ color, roughness: 0.55 }),
    );
    body.position.y = 0.95;
    body.castShadow = true;
    g.add(body);
    const lbl = makeSpriteLabel(name, color);
    lbl.position.y = 2.15;
    g.add(lbl);
    return g;
  }

  function makeSpriteLabel(text, color) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, 256, 64);
    ctx.font = 'bold 28px Trebuchet MS, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = color;
    ctx.strokeStyle = 'rgba(0,0,0,0.75)';
    ctx.lineWidth = 4;
    ctx.strokeText(text, 128, 40);
    ctx.fillText(text, 128, 40);
    const tex = new THREE.CanvasTexture(canvas);
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
    const spr = new THREE.Sprite(mat);
    spr.scale.set(2.2, 0.55, 1);
    return spr;
  }

  function projectToScreen(x, y, z) {
    edgePinScratch.set(x, y, z).project(camera);
    const w = canvasHost.clientWidth;
    const h = canvasHost.clientHeight;
    return {
      ndcX: edgePinScratch.x,
      ndcY: edgePinScratch.y,
      ndcZ: edgePinScratch.z,
      sx: (edgePinScratch.x * 0.5 + 0.5) * w,
      sy: (-edgePinScratch.y * 0.5 + 0.5) * h,
      behind: edgePinScratch.z > 1,
      offscreen:
        edgePinScratch.z > 1 ||
        edgePinScratch.x < -1 ||
        edgePinScratch.x > 1 ||
        edgePinScratch.y < -1 ||
        edgePinScratch.y > 1,
    };
  }

  /** Projected edge pin (not angle heuristic). Returns CSS % for HUD. */
  function edgePinCss(x, y, z) {
    const p = projectToScreen(x, y, z);
    if (!p.offscreen) return { visible: false, left: 50, top: 50 };
    let nx = clamp(p.ndcX, -0.92, 0.92);
    let ny = clamp(p.ndcY, -0.82, 0.82);
    // Push to nearest edge
    const ax = Math.abs(nx);
    const ay = Math.abs(ny);
    if (ax > ay) nx = Math.sign(nx) * 0.92;
    else ny = Math.sign(ny) * 0.82;
    return {
      visible: true,
      left: (nx * 0.5 + 0.5) * 100,
      top: (-ny * 0.5 + 0.5) * 100,
    };
  }

  function resize() {
    const w = canvasHost.clientWidth;
    const h = Math.max(1, canvasHost.clientHeight);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  }
  window.addEventListener('resize', resize);

  function sync(state) {
    const kuro = state.kuro;
    coreGroup.position.set(kuro.corePosition.x, 0, kuro.corePosition.z);
    if (kuro.pinned) {
      torso.material.emissive = new THREE.Color(0xc9a227);
      torso.material.emissiveIntensity = 0.7 + Math.sin(state.timeSec * 10) * 0.3;
      coreHalo.scale.setScalar(1.1 + Math.sin(state.timeSec * 8) * 0.08);
    } else if (kuro.invulnRemaining > 0) {
      torso.material.emissive = new THREE.Color(0x4488ff);
      torso.material.emissiveIntensity = 0.9;
    } else {
      torso.material.emissive = new THREE.Color(0x000000);
      torso.material.emissiveIntensity = 0;
      coreHalo.scale.setScalar(1);
    }
    coreGroup.visible = !(kuro.glovesOff && kuro.images.length);

    // Images
    for (let i = 0; i < imageMeshes.length; i += 1) {
      const entry = imageMeshes[i];
      const img = kuro.images[i];
      if (!img || !kuro.glovesOff) {
        entry.group.visible = false;
        continue;
      }
      entry.group.visible = true;
      entry.group.position.set(img.position.x, 0, img.position.z);
      if (img.isReal) {
        entry.body.material.opacity = 0.95;
        entry.body.material.color.set(0x2a2a32);
        entry.outline.material.color.set(0xc9a227);
        entry.outline.material.opacity = 0.9;
        entry.label.material.map.image && updateLabel(entry.label, 'REAL', '#c9a227');
      } else {
        entry.body.material.opacity = 0.4;
        entry.body.material.color.set(0x556688);
        entry.outline.material.color.set(0x88aaff);
        entry.outline.material.opacity = 0.45;
        entry.label.material.map.image && updateLabel(entry.label, `FAKE ${i}`, '#88aaff');
      }
    }

    for (const id of ['jahffy', 'zoro']) {
      const c = state.crew[id];
      const m = crewMeshes[id];
      m.position.set(c.position.x, c.position.y || 0, c.position.z);
      const active = state.activeCrewId === id;
      m.scale.setScalar(active ? 1.05 : 0.85);
      m.children[0].material.transparent = !active;
      m.children[0].material.opacity = active ? 1 : 0.55;
    }

    // Claw cone
    const claw = kuro.claw;
    if ((claw.phase === 'windup' || claw.phase === 'active') && claw.origin) {
      clawCone.visible = true;
      clawCone.position.set(claw.origin.x, 0.07, claw.origin.z);
      clawCone.rotation.z = -claw.yaw + Math.PI / 2 - ((KURO.clawConeAngleDeg * Math.PI) / 180) / 2;
      const t =
        claw.phase === 'windup' ? 1 - claw.timer / KURO.clawWindupSec : 1;
      clawCone.material.opacity = claw.phase === 'active' ? 0.55 : 0.2 + t * 0.35;
      clawCone.material.color.set(claw.phase === 'active' ? 0xff2200 : 0xffaa44);
    } else {
      clawCone.material.opacity = 0;
    }

    // Shakushi line
    const s = kuro.shakushi;
    if ((s.phase === 'windup' || s.phase === 'active') && s.origin && s.direction) {
      dashLine.visible = true;
      const midX = s.origin.x + s.direction.x * (KURO.shakushiDashLength * 0.5);
      const midZ = s.origin.z + s.direction.z * (KURO.shakushiDashLength * 0.5);
      dashLine.position.set(midX, 0.08, midZ);
      dashLine.rotation.z = Math.atan2(s.direction.x, s.direction.z);
      const t = s.phase === 'windup' ? 1 - s.timer / KURO.shakushiWindupSec : 1;
      dashLine.material.opacity = s.phase === 'active' ? 0.7 : 0.25 + t * 0.45;
      dashLine.material.color.set(s.phase === 'active' ? 0xff4400 : 0xffcc44);
      if (s.phase === 'active') camState.shake = Math.max(camState.shake, 0.3);
    } else {
      dashLine.material.opacity = 0;
    }

    while (sparkMeshes.length < state.sparks.length) {
      const m = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.18),
        new THREE.MeshBasicMaterial({ color: 0xffee88 }),
      );
      fxRoot.add(m);
      sparkMeshes.push(m);
    }
    sparkMeshes.forEach((m, i) => {
      const sp = state.sparks[i];
      if (!sp) {
        m.visible = false;
        return;
      }
      m.visible = true;
      const t = sp.age / sp.life;
      m.position.set(sp.x, sp.y + t * 0.8, sp.z);
      m.scale.setScalar(1.4 * (1 - t));
    });

    while (numberSprites.length < state.floatingNumbers.length) {
      const canvas = document.createElement('canvas');
      canvas.width = 128;
      canvas.height = 64;
      const tex = new THREE.CanvasTexture(canvas);
      const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
      const spr = new THREE.Sprite(mat);
      spr.userData.canvas = canvas;
      fxRoot.add(spr);
      numberSprites.push(spr);
    }
    numberSprites.forEach((spr, i) => {
      const n = state.floatingNumbers[i];
      if (!n) {
        spr.visible = false;
        return;
      }
      spr.visible = true;
      spr.position.set(n.x, n.y, n.z);
      const ctx = spr.userData.canvas.getContext('2d');
      ctx.clearRect(0, 0, 128, 64);
      ctx.font = 'bold 36px Trebuchet MS, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = n.immune ? '#ffee66' : '#ffffff';
      ctx.strokeStyle = '#000';
      ctx.lineWidth = 5;
      const text = n.immune ? '0!' : String(n.value);
      ctx.strokeText(text, 64, 42);
      ctx.fillText(text, 64, 42);
      spr.material.map.needsUpdate = true;
      spr.material.opacity = 1 - n.age / n.life;
    });

    const active = state.crew[state.activeCrewId];
    const focus = new THREE.Vector3(
      (active.position.x + kuro.corePosition.x) * 0.5,
      1.2,
      (active.position.z + kuro.corePosition.z) * 0.5,
    );
    const zoom = camState.zoom;
    const ox = Math.sin(camState.yaw) * Math.cos(camState.pitch) * zoom;
    const oy = Math.sin(camState.pitch) * zoom;
    const oz = Math.cos(camState.yaw) * Math.cos(camState.pitch) * zoom;
    let shakeX = 0;
    let shakeY = 0;
    if (camState.shake > 0) {
      shakeX = (Math.random() - 0.5) * camState.shake;
      shakeY = (Math.random() - 0.5) * camState.shake;
      camState.shake *= 0.88;
      if (camState.shake < 0.02) camState.shake = 0;
    }
    camera.position.set(focus.x + ox + shakeX, focus.y + oy + shakeY, focus.z + oz);
    camera.lookAt(focus);
  }

  function updateLabel(spr, text, color) {
    const canvas = spr.material.map.image;
    if (!canvas?.getContext) return;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, 256, 64);
    ctx.font = 'bold 28px Trebuchet MS, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = color;
    ctx.strokeStyle = 'rgba(0,0,0,0.75)';
    ctx.lineWidth = 4;
    ctx.strokeText(text, 128, 40);
    ctx.fillText(text, 128, 40);
    spr.material.map.needsUpdate = true;
  }

  function render(state) {
    sync(state);
    renderer.render(scene, camera);
  }

  function triggerHitShake(amount = 0.25) {
    camState.shake = Math.max(camState.shake, amount);
  }

  return {
    renderer,
    scene,
    camera,
    camState,
    render,
    resize,
    triggerHitShake,
    projectToScreen,
    edgePinCss,
    domElement: renderer.domElement,
  };
}

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

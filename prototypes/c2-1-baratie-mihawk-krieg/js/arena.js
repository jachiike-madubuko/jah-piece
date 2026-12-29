/**
 * Three.js arena — Baratie deck, Mihawk patterns, Krieg gas wedge + rings.
 */

import * as THREE from 'three';
import { MIHAWK, KRIEG, ARENA, CREW } from './baratieSpec.js';

export function createArena(canvasHost) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setSize(canvasHost.clientWidth, canvasHost.clientHeight);
  canvasHost.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x1a2836);
  scene.fog = new THREE.Fog(0x1a2836, 26, 52);

  const camera = new THREE.PerspectiveCamera(
    50,
    canvasHost.clientWidth / Math.max(1, canvasHost.clientHeight),
    0.1,
    120,
  );
  const camState = { yaw: 0.4, pitch: 0.55, zoom: 17, shake: 0 };

  scene.add(new THREE.HemisphereLight(0xb8d4f0, 0x2a1a10, 0.9));
  const sun = new THREE.DirectionalLight(0xffe8c8, 1.05);
  sun.position.set(6, 14, 4);
  scene.add(sun);

  const deck = new THREE.Mesh(
    new THREE.BoxGeometry(22, 0.25, 28),
    new THREE.MeshStandardMaterial({ color: 0x6b4a2e, roughness: 0.9 }),
  );
  deck.position.y = -0.05;
  scene.add(deck);

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(ARENA.hardRadius - 0.12, ARENA.hardRadius + 0.12, 64),
    new THREE.MeshBasicMaterial({ color: 0xc9a227, side: THREE.DoubleSide }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.08;
  scene.add(ring);

  const bossGroup = new THREE.Group();
  const bossBody = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.6, 1.3, 6, 12),
    new THREE.MeshStandardMaterial({ color: 0x2a2a38, roughness: 0.45 }),
  );
  bossBody.position.y = 1.25;
  bossGroup.add(bossBody);
  const bossLabel = makeLabel('BOSS', '#c9a227');
  bossLabel.position.y = 3.1;
  bossGroup.add(bossLabel);
  scene.add(bossGroup);

  const crewMeshes = {
    jahffy: makeCrew(CREW.jahffy.color, 'Jahffy'),
    zoro: makeCrew(CREW.zoro.color, 'Zoro'),
    usopp: makeCrew(CREW.usopp.color, 'Usopp'),
  };
  Object.values(crewMeshes).forEach((m) => scene.add(m));

  // Pattern / gas / barrage visuals
  const cone = new THREE.Mesh(
    new THREE.CircleGeometry(9, 32, 0, (110 * Math.PI) / 180),
    new THREE.MeshBasicMaterial({ color: 0xff6644, transparent: true, opacity: 0, side: THREE.DoubleSide }),
  );
  cone.rotation.x = -Math.PI / 2;
  cone.position.y = 0.1;
  scene.add(cone);

  const line = new THREE.Mesh(
    new THREE.PlaneGeometry(1.2, 12),
    new THREE.MeshBasicMaterial({ color: 0xffcc44, transparent: true, opacity: 0, side: THREE.DoubleSide }),
  );
  line.rotation.x = -Math.PI / 2;
  line.position.y = 0.11;
  scene.add(line);

  const crossA = line.clone();
  const crossB = line.clone();
  scene.add(crossA);
  scene.add(crossB);

  const ringWave = new THREE.Mesh(
    new THREE.RingGeometry(3.5, 8.5, 64),
    new THREE.MeshBasicMaterial({ color: 0x66aaff, transparent: true, opacity: 0, side: THREE.DoubleSide }),
  );
  ringWave.rotation.x = -Math.PI / 2;
  ringWave.position.y = 0.1;
  scene.add(ringWave);

  const gasWedge = new THREE.Mesh(
    new THREE.CircleGeometry(ARENA.hardRadius, 48, 0, (70 * Math.PI) / 180),
    new THREE.MeshBasicMaterial({ color: 0x5dcea2, transparent: true, opacity: 0, side: THREE.DoubleSide }),
  );
  gasWedge.rotation.x = -Math.PI / 2;
  gasWedge.position.y = 0.09;
  scene.add(gasWedge);

  const gasOverlay = new THREE.Mesh(
    new THREE.CircleGeometry(ARENA.hardRadius, 64),
    new THREE.MeshBasicMaterial({ color: 0x66ff44, transparent: true, opacity: 0, side: THREE.DoubleSide }),
  );
  gasOverlay.rotation.x = -Math.PI / 2;
  gasOverlay.position.y = 0.07;
  scene.add(gasOverlay);

  const barrageRing = new THREE.Mesh(
    new THREE.RingGeometry(KRIEG.galleonRingRadius - 0.25, KRIEG.galleonRingRadius, 48),
    new THREE.MeshBasicMaterial({ color: 0xff4422, transparent: true, opacity: 0, side: THREE.DoubleSide }),
  );
  barrageRing.rotation.x = -Math.PI / 2;
  barrageRing.position.y = 0.12;
  scene.add(barrageRing);

  const fxRoot = new THREE.Group();
  scene.add(fxRoot);
  const numberSprites = [];
  const pinScratch = new THREE.Vector3();

  function makeCrew(color, name) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.35, 0.85, 4, 10),
      new THREE.MeshStandardMaterial({ color, roughness: 0.55, transparent: true }),
    );
    body.position.y = 0.95;
    g.add(body);
    const lbl = makeLabel(name, color);
    lbl.position.y = 2.1;
    g.add(lbl);
    return g;
  }

  function makeLabel(text, color) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    ctx.font = 'bold 28px Trebuchet MS, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = color;
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 4;
    ctx.strokeText(text, 128, 40);
    ctx.fillText(text, 128, 40);
    const spr = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, depthTest: false }),
    );
    spr.scale.set(2.1, 0.5, 1);
    return spr;
  }

  function edgePinCss(x, y, z) {
    pinScratch.set(x, y, z).project(camera);
    const off =
      pinScratch.z > 1 ||
      pinScratch.x < -1 ||
      pinScratch.x > 1 ||
      pinScratch.y < -1 ||
      pinScratch.y > 1;
    if (!off) return { visible: false, left: 50, top: 50 };
    let nx = Math.max(-0.92, Math.min(0.92, pinScratch.x));
    let ny = Math.max(-0.82, Math.min(0.82, pinScratch.y));
    if (Math.abs(nx) > Math.abs(ny)) nx = Math.sign(nx) * 0.92;
    else ny = Math.sign(ny) * 0.82;
    return { visible: true, left: (nx * 0.5 + 0.5) * 100, top: (-ny * 0.5 + 0.5) * 100 };
  }

  function hidePatternFx() {
    cone.material.opacity = 0;
    line.material.opacity = 0;
    crossA.material.opacity = 0;
    crossB.material.opacity = 0;
    ringWave.material.opacity = 0;
  }

  function sync(state) {
    const boss = state.stage === 'krieg' ? state.krieg : state.mihawk;
    bossGroup.position.set(boss.corePosition.x, 0, boss.corePosition.z);
    bossBody.material.color.set(state.stage === 'mihawk' ? 0x1a1a22 : 0x5a3a28);
    bossLabel.material.map.image && null;

    for (const id of ['jahffy', 'zoro', 'usopp']) {
      const c = state.crew[id];
      const m = crewMeshes[id];
      m.visible = !!c.present;
      m.position.set(c.position.x, c.position.y || 0, c.position.z);
      const active = state.activeCrewId === id;
      m.scale.setScalar(active ? 1.05 : 0.85);
      m.children[0].material.opacity = active ? 1 : 0.5;
    }

    hidePatternFx();
    gasOverlay.material.opacity = 0;
    gasWedge.material.opacity = 0;
    barrageRing.material.opacity = 0;

    if (state.stage === 'mihawk') {
      const p = state.mihawk.pattern;
      if ((p.phase === 'windup' || p.phase === 'active') && p.origin) {
        const t = p.phase === 'windup' ? 1 - p.timer / MIHAWK.patternWindupSec : 1;
        const op = p.phase === 'active' ? 0.55 : 0.2 + t * 0.35;
        if (p.kind === 'wide_cone') {
          cone.position.set(p.origin.x, 0.1, p.origin.z);
          cone.rotation.z = -p.yaw + Math.PI / 2 - (55 * Math.PI) / 180;
          cone.material.opacity = op;
        } else if (p.kind === 'slash_line') {
          const midX = p.origin.x + Math.sin(p.yaw) * 6;
          const midZ = p.origin.z + Math.cos(p.yaw) * 6;
          line.position.set(midX, 0.11, midZ);
          line.rotation.z = p.yaw;
          line.material.opacity = op;
        } else if (p.kind === 'ring_shockwave') {
          ringWave.position.set(p.origin.x, 0.1, p.origin.z);
          ringWave.material.opacity = op;
        } else if (p.kind === 'cross_slash') {
          crossA.position.set(p.origin.x, 0.11, p.origin.z);
          crossA.rotation.z = 0;
          crossA.material.opacity = op;
          crossB.position.set(p.origin.x, 0.11, p.origin.z);
          crossB.rotation.z = Math.PI / 2;
          crossB.material.opacity = op;
        }
        if (p.phase === 'active') camState.shake = Math.max(camState.shake, 0.28);
      }
    }

    if (state.stage === 'krieg') {
      const k = state.krieg;
      if (k.mh5GasActive) {
        gasOverlay.material.opacity = 0.12;
        gasOverlay.material.color.set(0x44aa33);
        const angle = (k.gasSafeWedgeAngle * Math.PI) / 180;
        gasWedge.geometry.dispose();
        gasWedge.geometry = new THREE.CircleGeometry(ARENA.hardRadius, 48, 0, angle);
        gasWedge.position.set(k.corePosition.x, 0.09, k.corePosition.z);
        gasWedge.rotation.z = -k.gasSafeWedgeYaw + Math.PI / 2 - angle / 2;
        gasWedge.material.opacity = 0.35;
      }
      if (k.spear.phase !== 'idle' && k.spear.origin) {
        const midX = k.spear.origin.x + Math.sin(k.spear.yaw) * 5.5;
        const midZ = k.spear.origin.z + Math.cos(k.spear.yaw) * 5.5;
        line.position.set(midX, 0.11, midZ);
        line.rotation.z = k.spear.yaw;
        line.material.opacity = k.spear.phase === 'active' ? 0.6 : 0.3;
      }
      if (k.barrage.phase !== 'idle' && k.barrage.origin) {
        barrageRing.position.set(k.barrage.origin.x, 0.12, k.barrage.origin.z);
        barrageRing.material.opacity = k.barrage.phase === 'active' ? 0.85 : 0.4;
        if (k.barrage.phase === 'active') camState.shake = Math.max(camState.shake, 0.35);
      }
    }

    while (numberSprites.length < state.floatingNumbers.length) {
      const canvas = document.createElement('canvas');
      canvas.width = 128;
      canvas.height = 64;
      const spr = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: new THREE.CanvasTexture(canvas),
          transparent: true,
          depthTest: false,
        }),
      );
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
      ctx.font = 'bold 34px Trebuchet MS, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = n.immune ? '#ffee66' : '#fff';
      ctx.strokeStyle = '#000';
      ctx.lineWidth = 4;
      const text = n.immune ? '0!' : String(n.value);
      ctx.strokeText(text, 64, 42);
      ctx.fillText(text, 64, 42);
      spr.material.map.needsUpdate = true;
      spr.material.opacity = 1 - n.age / n.life;
    });

    const active = state.crew[state.activeCrewId];
    const focus = new THREE.Vector3(
      (active.position.x + boss.corePosition.x) * 0.5,
      1.2,
      (active.position.z + boss.corePosition.z) * 0.5,
    );
    const ox = Math.sin(camState.yaw) * Math.cos(camState.pitch) * camState.zoom;
    const oy = Math.sin(camState.pitch) * camState.zoom;
    const oz = Math.cos(camState.yaw) * Math.cos(camState.pitch) * camState.zoom;
    let sx = 0;
    let sy = 0;
    if (camState.shake > 0) {
      sx = (Math.random() - 0.5) * camState.shake;
      sy = (Math.random() - 0.5) * camState.shake;
      camState.shake *= 0.88;
      if (camState.shake < 0.02) camState.shake = 0;
    }
    camera.position.set(focus.x + ox + sx, focus.y + oy + sy, focus.z + oz);
    camera.lookAt(focus);
  }

  function render(state) {
    sync(state);
    renderer.render(scene, camera);
  }

  window.addEventListener('resize', () => {
    const w = canvasHost.clientWidth;
    const h = Math.max(1, canvasHost.clientHeight);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  });

  return {
    renderer,
    scene,
    camera,
    camState,
    render,
    edgePinCss,
    triggerHitShake: (a = 0.25) => {
      camState.shake = Math.max(camState.shake, a);
    },
    domElement: renderer.domElement,
  };
}

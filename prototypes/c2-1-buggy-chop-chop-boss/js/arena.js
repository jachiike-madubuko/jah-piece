/**
 * Three.js arena view for Buggy Chop-Chop boss.
 * Meshes are a view; game state lives in chopChopLogic.
 */

import * as THREE from 'three';
import { PART_DEFS, CHOP, ARENA, CREW } from './chopChopSpec.js';

export function createArena(canvasHost) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setSize(canvasHost.clientWidth, canvasHost.clientHeight);
  renderer.shadowMap.enabled = true;
  canvasHost.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x1a2836);
  scene.fog = new THREE.Fog(0x1a2836, 28, 55);

  const camera = new THREE.PerspectiveCamera(
    50,
    canvasHost.clientWidth / Math.max(1, canvasHost.clientHeight),
    0.1,
    120,
  );
  camera.position.set(0, 14, 18);

  const camState = {
    yaw: 0.35,
    pitch: 0.55,
    zoom: 18,
    shake: 0,
  };

  // Lights
  const hemi = new THREE.HemisphereLight(0xb8d4f0, 0x3a2a1a, 0.85);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff0d8, 1.05);
  sun.position.set(8, 16, 6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  scene.add(sun);

  // Ground + ring
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(ARENA.hardRadius + 1.5, 64),
    new THREE.MeshStandardMaterial({
      color: 0x2d4a3e,
      roughness: 0.92,
      metalness: 0.05,
    }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(ARENA.hardRadius - 0.15, ARENA.hardRadius + 0.15, 64),
    new THREE.MeshBasicMaterial({ color: 0xc9a227, side: THREE.DoubleSide }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.02;
  scene.add(ring);

  // Pier planks hint
  const pier = new THREE.Mesh(
    new THREE.BoxGeometry(10, 0.18, 28),
    new THREE.MeshStandardMaterial({ color: 0x6b4a2e, roughness: 0.88 }),
  );
  pier.position.set(0, 0.05, 2);
  pier.receiveShadow = true;
  scene.add(pier);

  // Core (head + torso cluster)
  const coreGroup = new THREE.Group();
  const torso = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.7, 1.1, 6, 12),
    new THREE.MeshStandardMaterial({ color: 0xd94a4a, roughness: 0.55, metalness: 0.15 }),
  );
  torso.position.y = 1.15;
  torso.castShadow = true;
  coreGroup.add(torso);

  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.55, 16, 16),
    new THREE.MeshStandardMaterial({ color: 0xf2d6b3, roughness: 0.6 }),
  );
  head.position.y = 2.35;
  head.castShadow = true;
  coreGroup.add(head);

  // Clown nose
  const nose = new THREE.Mesh(
    new THREE.SphereGeometry(0.14, 10, 10),
    new THREE.MeshStandardMaterial({ color: 0xff2a2a, emissive: 0x661111 }),
  );
  nose.position.set(0, 2.3, 0.5);
  coreGroup.add(nose);

  // Core outline ring (readability)
  const coreHalo = new THREE.Mesh(
    new THREE.RingGeometry(1.05, 1.25, 32),
    new THREE.MeshBasicMaterial({
      color: 0xffdd55,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
    }),
  );
  coreHalo.rotation.x = -Math.PI / 2;
  coreHalo.position.y = 0.05;
  coreGroup.add(coreHalo);

  const coreLabel = makeSpriteLabel('CORE', '#ffdd55');
  coreLabel.position.set(0, 3.2, 0);
  coreGroup.add(coreLabel);
  scene.add(coreGroup);

  // Detached part meshes
  const partMeshes = new Map();
  for (const def of PART_DEFS) {
    const g = new THREE.Group();
    const isHand = def.kind === 'hand';
    const mesh = new THREE.Mesh(
      isHand
        ? new THREE.BoxGeometry(0.55, 0.4, 0.7)
        : new THREE.BoxGeometry(0.45, 0.35, 0.7),
      new THREE.MeshStandardMaterial({
        color: isHand ? 0xe8a060 : 0x4466aa,
        roughness: 0.5,
        emissive: isHand ? 0x3a2010 : 0x101828,
        emissiveIntensity: 0.35,
      }),
    );
    mesh.castShadow = true;
    g.add(mesh);

    const outline = new THREE.Mesh(
      new THREE.SphereGeometry(0.55, 12, 12),
      new THREE.MeshBasicMaterial({
        color: isHand ? 0xffaa44 : 0x66aaff,
        wireframe: true,
        transparent: true,
        opacity: 0.7,
      }),
    );
    g.add(outline);

    const pipRoot = new THREE.Group();
    pipRoot.position.y = 0.85;
    g.add(pipRoot);

    const label = makeSpriteLabel(def.label, isHand ? '#ffcc88' : '#88bbff');
    label.position.y = 1.15;
    g.add(label);

    g.visible = false;
    scene.add(g);
    partMeshes.set(def.id, { group: g, mesh, outline, pipRoot, label, def });
  }

  // Crew meshes
  const crewMeshes = {
    jahffy: makeCrewMesh(CREW.jahffy.color, 'Jahffy'),
    zoro: makeCrewMesh(CREW.zoro.color, 'Zoro'),
  };
  scene.add(crewMeshes.jahffy);
  scene.add(crewMeshes.zoro);

  // Buggy Ball telegraph ring
  const ballRing = new THREE.Mesh(
    new THREE.RingGeometry(CHOP.buggyBallRadius - 0.2, CHOP.buggyBallRadius, 64),
    new THREE.MeshBasicMaterial({
      color: 0xff4433,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
    }),
  );
  ballRing.rotation.x = -Math.PI / 2;
  ballRing.position.y = 0.08;
  scene.add(ballRing);

  const ballFill = new THREE.Mesh(
    new THREE.CircleGeometry(CHOP.buggyBallRadius, 64),
    new THREE.MeshBasicMaterial({
      color: 0xff2211,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
    }),
  );
  ballFill.rotation.x = -Math.PI / 2;
  ballFill.position.y = 0.06;
  scene.add(ballFill);

  // FX containers
  const fxRoot = new THREE.Group();
  scene.add(fxRoot);
  const sparkMeshes = [];
  const numberSprites = [];

  // Offscreen indicators (DOM synced separately; 3D arrows as backup)
  const offscreenArrows = new Map();
  for (const def of PART_DEFS) {
    const arrow = new THREE.Mesh(
      new THREE.ConeGeometry(0.25, 0.55, 8),
      new THREE.MeshBasicMaterial({ color: def.kind === 'hand' ? 0xffaa44 : 0x66aaff }),
    );
    arrow.visible = false;
    scene.add(arrow);
    offscreenArrows.set(def.id, arrow);
  }

  function makeCrewMesh(color, name) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.35, 0.85, 4, 10),
      new THREE.MeshStandardMaterial({ color, roughness: 0.55 }),
    );
    body.position.y = 0.95;
    body.castShadow = true;
    g.add(body);
    const hat = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.32, 0.22, 10),
      new THREE.MeshStandardMaterial({ color: 0x222222 }),
    );
    hat.position.y = 1.7;
    g.add(hat);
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

  function updateHpPips(pipRoot, hp, maxHp) {
    while (pipRoot.children.length) {
      const c = pipRoot.children[0];
      pipRoot.remove(c);
      c.geometry?.dispose();
      c.material?.dispose();
    }
    const n = 4;
    const filled = Math.ceil((hp / maxHp) * n);
    for (let i = 0; i < n; i += 1) {
      const pip = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 0.12, 0.08),
        new THREE.MeshBasicMaterial({
          color: i < filled ? 0x5dcea2 : 0x334455,
        }),
      );
      pip.position.x = (i - (n - 1) / 2) * 0.22;
      pipRoot.add(pip);
    }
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
    const chop = state.chop;
    coreGroup.position.set(chop.corePosition.x, 0, chop.corePosition.z);
    coreHalo.material.opacity = chop.splitActive ? 1.0 : 0.55;
    // Pulse core when bound (punish window)
    if (chop.bindRemainingSec > 0) {
      const pulse = 0.7 + Math.sin(state.timeSec * 10) * 0.3;
      torso.material.emissive = new THREE.Color(0xff4400);
      torso.material.emissiveIntensity = pulse;
      coreHalo.scale.setScalar(1 + Math.sin(state.timeSec * 8) * 0.08);
    } else {
      torso.material.emissive = new THREE.Color(0x000000);
      torso.material.emissiveIntensity = 0;
      coreHalo.scale.setScalar(1);
    }

    // Parts
    for (const p of chop.parts) {
      const entry = partMeshes.get(p.id);
      if (!entry) continue;
      const show = p.state === 'detached' || p.state === 'bound';
      entry.group.visible = show;
      if (!show) {
        offscreenArrows.get(p.id).visible = false;
        continue;
      }
      entry.group.position.set(p.position[0], p.position[1], p.position[2]);
      entry.outline.material.color.set(
        p.state === 'bound' ? 0xaa66ff : p.kind === 'hand' ? 0xffaa44 : 0x66aaff,
      );
      entry.mesh.material.emissiveIntensity = p.state === 'bound' ? 0.8 : 0.35;
      updateHpPips(entry.pipRoot, p.hp, p.maxHp);

      // Part telegraph
      if (p.telegraphPhase === 'windup') {
        entry.outline.scale.setScalar(1.2 + (1 - p.telegraphTimer / CHOP.partTelegraphWindupSec) * 0.4);
      } else if (p.telegraphPhase === 'active') {
        entry.outline.scale.setScalar(1.8);
        entry.mesh.material.emissiveIntensity = 1.2;
      } else {
        entry.outline.scale.setScalar(1);
      }

      // Offscreen indicator
      const arrow = offscreenArrows.get(p.id);
      const ndc = new THREE.Vector3(p.position[0], p.position[1] + 0.5, p.position[2]).project(camera);
      const off =
        ndc.x < -1 || ndc.x > 1 || ndc.y < -1 || ndc.y > 1 || ndc.z > 1;
      if (off) {
        arrow.visible = true;
        const clamped = new THREE.Vector3(
          clamp(ndc.x, -0.85, 0.85),
          clamp(ndc.y, -0.75, 0.75),
          0.5,
        );
        clamped.unproject(camera);
        arrow.position.copy(clamped);
        arrow.lookAt(camera.position);
      } else {
        arrow.visible = false;
      }
    }

    // Hide attached-state part meshes already handled; disabled_temp stay hidden.

    // Crew
    for (const id of ['jahffy', 'zoro']) {
      const c = state.crew[id];
      const m = crewMeshes[id];
      m.position.set(c.position.x, c.position.y || 0, c.position.z);
      const active = state.activeCrewId === id;
      m.scale.setScalar(active ? 1.05 : 0.85);
      m.children[0].material.opacity = active ? 1 : 0.55;
      m.children[0].material.transparent = !active;
    }

    // Buggy Ball telegraph
    const ball = chop.buggyBall;
    if (ball.phase === 'windup' && ball.origin) {
      const t = 1 - ball.timer / CHOP.buggyBallWindupSec;
      ballRing.visible = true;
      ballFill.visible = true;
      ballRing.position.set(ball.origin.x, 0.08, ball.origin.z);
      ballFill.position.set(ball.origin.x, 0.06, ball.origin.z);
      ballRing.material.opacity = 0.35 + t * 0.55;
      ballFill.material.opacity = 0.05 + t * 0.22;
      const s = 0.35 + t * 0.65;
      ballRing.scale.set(s, s, s);
      ballFill.scale.set(s, s, s);
      ballRing.material.color.set(0xffaa33);
    } else if (ball.phase === 'active' && ball.origin) {
      ballRing.position.set(ball.origin.x, 0.08, ball.origin.z);
      ballFill.position.set(ball.origin.x, 0.06, ball.origin.z);
      ballRing.scale.set(1, 1, 1);
      ballFill.scale.set(1, 1, 1);
      ballRing.material.opacity = 0.95;
      ballFill.material.opacity = 0.45;
      ballRing.material.color.set(0xff2200);
      camState.shake = Math.max(camState.shake, 0.35);
    } else {
      ballRing.material.opacity = 0;
      ballFill.material.opacity = 0;
    }

    // Sparks (cut immunity clang)
    while (sparkMeshes.length < state.sparks.length) {
      const s = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.18),
        new THREE.MeshBasicMaterial({ color: 0xffee88 }),
      );
      fxRoot.add(s);
      sparkMeshes.push(s);
    }
    sparkMeshes.forEach((m, i) => {
      const sp = state.sparks[i];
      if (!sp) {
        m.visible = false;
        return;
      }
      m.visible = true;
      const t = sp.age / sp.life;
      m.position.set(sp.x + Math.sin(t * 20 + i) * 0.3, sp.y + t * 0.8, sp.z);
      m.scale.setScalar(1.4 * (1 - t));
      m.rotation.y += 0.2;
    });

    // Damage numbers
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
      ctx.strokeStyle = n.immune ? '#aa4400' : '#000000';
      ctx.lineWidth = 5;
      const text = n.immune ? '0!' : String(n.value);
      ctx.strokeText(text, 64, 42);
      ctx.fillText(text, 64, 42);
      spr.material.map.needsUpdate = true;
      spr.scale.set(1.6, 0.8, 1);
      spr.material.opacity = 1 - n.age / n.life;
    });

    // Camera follow mid between active crew and core
    const active = state.crew[state.activeCrewId];
    const focus = new THREE.Vector3(
      (active.position.x + chop.corePosition.x) * 0.5,
      1.2,
      (active.position.z + chop.corePosition.z) * 0.5,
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
    domElement: renderer.domElement,
  };
}

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

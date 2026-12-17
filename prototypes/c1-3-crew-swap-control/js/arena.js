/**
 * Three.js arena: Skirmish Pad + Boss-Lock Dummy Ring with walkable bridge.
 */

import * as THREE from 'three';
import { STYLE_COLORS, STYLE_SILHOUETTE, ARENA } from './swapLogic.js';

function makeSilhouetteMesh(styleId, color) {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color,
    roughness: 0.55,
    metalness: 0.15,
  });
  const accent = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.4,
    metalness: 0.2,
    emissive: new THREE.Color(color),
    emissiveIntensity: 0.12,
  });

  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.35, 0.9, 4, 8), mat);
  body.position.y = 1.0;
  group.add(body);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 12), accent);
  head.position.y = 1.75;
  group.add(head);

  const kind = STYLE_SILHOUETTE[styleId];
  if (kind === 'dual-blade') {
    const bladeGeo = new THREE.BoxGeometry(0.08, 0.9, 0.12);
    const l = new THREE.Mesh(bladeGeo, accent);
    l.position.set(-0.55, 1.1, 0.1);
    l.rotation.z = 0.35;
    const r = new THREE.Mesh(bladeGeo, accent);
    r.position.set(0.55, 1.1, 0.1);
    r.rotation.z = -0.35;
    group.add(l, r);
  } else if (kind === 'staff-cape') {
    const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.8, 8), accent);
    staff.position.set(0.55, 1.2, 0);
    const cape = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.2, 8, 1, true), mat);
    cape.position.y = 0.9;
    cape.rotation.x = Math.PI;
    group.add(staff, cape);
  } else if (kind === 'wide-shield') {
    const shield = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.1, 0.12), accent);
    shield.position.set(0.15, 1.0, 0.45);
    const bulk = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.7, 0.5), mat);
    bulk.position.y = 0.95;
    group.add(shield, bulk);
  } else if (kind === 'tall-rifle') {
    const rifle = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.4, 0.1), accent);
    rifle.position.set(0.5, 1.3, 0.2);
    rifle.rotation.z = -0.2;
    const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.2, 10), mat);
    hat.position.y = 2.0;
    group.add(rifle, hat);
  } else if (kind === 'pan-compact') {
    const pan = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.12, 12), accent);
    pan.position.set(0.55, 1.05, 0.2);
    pan.rotation.x = Math.PI / 2;
    group.add(pan);
  } else if (kind === 'healer-satchel') {
    const bag = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.35, 0.25), accent);
    bag.position.set(-0.4, 0.95, 0.15);
    const wand = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.1, 8), accent);
    wand.position.set(0.45, 1.15, 0);
    group.add(bag, wand);
  }

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.55, 0.7, 24),
    new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, opacity: 0.85 }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.05;
  group.add(ring);
  group.userData.activeRing = ring;

  return group;
}

function makeDummy(kind, color) {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color, roughness: 0.7, metalness: 0.05 });
  if (kind === 'boss') {
    const torso = new THREE.Mesh(new THREE.BoxGeometry(2.2, 3.2, 1.4), bodyMat);
    torso.position.y = 2.0;
    const head = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.0, 1.0), bodyMat);
    head.position.y = 4.1;
    const horn = new THREE.Mesh(
      new THREE.ConeGeometry(0.25, 0.8, 6),
      new THREE.MeshStandardMaterial({ color: 0xe8a838 }),
    );
    horn.position.set(0.4, 4.7, 0);
    g.add(torso, head, horn);
  } else {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.5, 1.6, 10), bodyMat);
    post.position.y = 0.9;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.35, 10, 10), bodyMat);
    head.position.y = 1.9;
    g.add(post, head);
  }
  const lockRing = new THREE.Mesh(
    new THREE.RingGeometry(kind === 'boss' ? 1.6 : 0.7, kind === 'boss' ? 1.85 : 0.85, 28),
    new THREE.MeshBasicMaterial({
      color: 0xe8a838,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0,
    }),
  );
  lockRing.rotation.x = -Math.PI / 2;
  lockRing.position.y = 0.08;
  g.add(lockRing);
  g.userData.lockRing = lockRing;
  return g;
}

export function createArena(host) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b1520);
  scene.fog = new THREE.Fog(0x0b1520, 28, 70);

  const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 120);
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  host.appendChild(renderer.domElement);

  const hemi = new THREE.HemisphereLight(0xb8d4f0, 0x1a2a20, 0.85);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff2d6, 1.05);
  sun.position.set(-8, 18, 10);
  sun.castShadow = true;
  scene.add(sun);

  // Ground plane
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(70, 40),
    new THREE.MeshStandardMaterial({ color: 0x1a2834, roughness: 0.95 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // Skirmish pad
  const skirmish = new THREE.Mesh(
    new THREE.CircleGeometry(ARENA.skirmishRadius, 48),
    new THREE.MeshStandardMaterial({ color: 0x243848, roughness: 0.8 }),
  );
  skirmish.rotation.x = -Math.PI / 2;
  skirmish.position.set(ARENA.skirmishCenter.x, 0.02, ARENA.skirmishCenter.z);
  scene.add(skirmish);

  const skirmishRim = new THREE.Mesh(
    new THREE.RingGeometry(ARENA.skirmishRadius - 0.15, ARENA.skirmishRadius, 48),
    new THREE.MeshBasicMaterial({ color: 0x3d8bfd, side: THREE.DoubleSide }),
  );
  skirmishRim.rotation.x = -Math.PI / 2;
  skirmishRim.position.set(ARENA.skirmishCenter.x, 0.03, ARENA.skirmishCenter.z);
  scene.add(skirmishRim);

  // Boss ring
  const bossPad = new THREE.Mesh(
    new THREE.CircleGeometry(ARENA.bossRingRadius, 48),
    new THREE.MeshStandardMaterial({ color: 0x2a2230, roughness: 0.75 }),
  );
  bossPad.rotation.x = -Math.PI / 2;
  bossPad.position.set(ARENA.bossRingCenter.x, 0.02, ARENA.bossRingCenter.z);
  scene.add(bossPad);

  const bossRim = new THREE.Mesh(
    new THREE.RingGeometry(ARENA.bossRingRadius - 0.18, ARENA.bossRingRadius, 48),
    new THREE.MeshBasicMaterial({ color: 0xc9a227, side: THREE.DoubleSide }),
  );
  bossRim.rotation.x = -Math.PI / 2;
  bossRim.position.set(ARENA.bossRingCenter.x, 0.03, ARENA.bossRingCenter.z);
  scene.add(bossRim);

  // Bridge between pads (>6 m separation zone readable)
  const bridge = new THREE.Mesh(
    new THREE.BoxGeometry(12, 0.08, 3.2),
    new THREE.MeshStandardMaterial({ color: 0x314455, roughness: 0.85 }),
  );
  bridge.position.set(1, 0.04, 0);
  scene.add(bridge);

  // Labels (simple sprites via canvas textures)
  function makeLabel(text, color) {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 128;
    const ctx = c.getContext('2d');
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(0, 20, 512, 88);
    ctx.fillStyle = color;
    ctx.font = 'bold 42px Trebuchet MS, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(text, 256, 78);
    const tex = new THREE.CanvasTexture(c);
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true });
    const spr = new THREE.Sprite(mat);
    spr.scale.set(6, 1.5, 1);
    return spr;
  }
  const skLabel = makeLabel('SKIRMISH PAD', '#7eb6ff');
  skLabel.position.set(ARENA.skirmishCenter.x, 4.5, ARENA.skirmishCenter.z - 8);
  scene.add(skLabel);
  const bossLabel = makeLabel('BOSS-LOCK RING', '#e8c76a');
  bossLabel.position.set(ARENA.bossRingCenter.x, 5.2, ARENA.bossRingCenter.z - 7);
  scene.add(bossLabel);

  const fighterMeshes = new Map();
  const enemyMeshes = new Map();
  const tagFlash = new THREE.Mesh(
    new THREE.RingGeometry(0.8, 1.4, 24),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, side: THREE.DoubleSide }),
  );
  tagFlash.rotation.x = -Math.PI / 2;
  scene.add(tagFlash);
  let tagFlashT = 0;

  const camState = {
    yaw: 0.4,
    pitch: 0.48,
    zoom: 9,
    cinematic: false,
  };

  function ensureFighters(state) {
    for (const f of state.fighters) {
      if (fighterMeshes.has(f.id)) continue;
      const mesh = makeSilhouetteMesh(f.styleId, STYLE_COLORS[f.styleId] || '#888');
      mesh.castShadow = true;
      scene.add(mesh);
      fighterMeshes.set(f.id, mesh);
    }
  }

  function ensureEnemies(state) {
    for (const e of state.enemies) {
      if (enemyMeshes.has(e.id)) continue;
      const mesh = makeDummy(e.kind, e.kind === 'boss' ? 0x6a3a4a : 0x5a6670);
      mesh.position.set(e.x, 0, e.z);
      scene.add(mesh);
      enemyMeshes.set(e.id, mesh);
    }
  }

  function sync(state) {
    ensureFighters(state);
    ensureEnemies(state);

    for (const f of state.fighters) {
      const mesh = fighterMeshes.get(f.id);
      if (!mesh) continue;
      mesh.position.set(f.position.x, f.position.y, f.position.z);
      mesh.rotation.y = f.yaw || 0;
      mesh.visible = !f.bench || f.id === state.activeCrewId;
      if (f.ko) {
        mesh.rotation.z = Math.PI / 2;
        mesh.position.y = 0.35;
      } else {
        mesh.rotation.z = 0;
      }
      const ring = mesh.userData.activeRing;
      if (ring) {
        ring.material.opacity = f.id === state.activeCrewId ? 1 : 0.15;
        ring.scale.setScalar(f.id === state.activeCrewId ? 1.15 : 1);
      }
      // Dim bench ghosts near pad edge
      if (f.bench) {
        mesh.visible = true;
        mesh.position.y = 0;
        mesh.scale.setScalar(0.85);
        mesh.traverse((ch) => {
          if (ch.isMesh && ch.material && ch.material.opacity !== undefined) {
            ch.material.transparent = true;
            ch.material.opacity = 0.45;
          }
        });
      } else {
        mesh.scale.setScalar(1);
        mesh.traverse((ch) => {
          if (ch.isMesh && ch.material && 'opacity' in ch.material) {
            ch.material.opacity = 1;
          }
        });
      }
      if (f.ko) mesh.visible = true;
    }

    for (const e of state.enemies) {
      const mesh = enemyMeshes.get(e.id);
      if (!mesh) continue;
      mesh.visible = e.living;
      const lockRing = mesh.userData.lockRing;
      if (lockRing) {
        const locked = state.lockOnEnabled && state.lockedTargetId === e.id;
        lockRing.material.opacity = locked ? 0.95 : 0;
        if (locked) lockRing.rotation.z = (state.timeMs / 1000) * 1.2;
      }
    }

    if (tagFlashT > 0) {
      tagFlashT -= 0.05;
      tagFlash.material.opacity = Math.max(0, tagFlashT);
    }

    // Camera
    const focus = state.cameraFocus;
    const zoom = camState.zoom;
    const yaw = state.lockOnEnabled && state.lockedTargetId
      ? (() => {
          const enemy = state.enemies.find((en) => en.id === state.lockedTargetId);
          if (!enemy) return camState.yaw;
          const dx = enemy.x - focus.x;
          const dz = enemy.z - focus.z;
          return Math.atan2(dx, dz) + Math.PI;
        })()
      : camState.yaw;

    if (state.lockOnEnabled) camState.yaw = yaw;
    else camState.yaw = state.cameraYaw ?? camState.yaw;

    const pitch = camState.pitch;
    const ox = Math.sin(camState.yaw) * zoom * Math.cos(pitch);
    const oy = Math.sin(pitch) * zoom + 1.4;
    const oz = Math.cos(camState.yaw) * zoom * Math.cos(pitch);
    camera.position.set(focus.x + ox, focus.y + oy, focus.z + oz);
    camera.lookAt(focus.x, focus.y + 1.2, focus.z);
  }

  function pulseTag(at) {
    tagFlash.position.set(at.x, 0.1, at.z);
    tagFlashT = 1;
    tagFlash.material.opacity = 1;
  }

  function resize() {
    const w = host.clientWidth || window.innerWidth;
    const h = host.clientHeight || window.innerHeight;
    camera.aspect = w / Math.max(1, h);
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  }

  resize();
  window.addEventListener('resize', resize);

  return {
    scene,
    camera,
    renderer,
    domElement: renderer.domElement,
    camState,
    sync,
    pulseTag,
    resize,
    render() {
      renderer.render(scene, camera);
    },
  };
}

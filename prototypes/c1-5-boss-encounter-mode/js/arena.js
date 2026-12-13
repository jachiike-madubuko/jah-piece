/**
 * Three.js Boss Mode Arena: plaza, Vane Titan, telegraph decals,
 * player avatar, lock-on camera framing, Ultimate cinematic cameras.
 */

import * as THREE from 'three';
import {
  ARENA,
  VANE,
  HALF_ANGLE,
  coneVisualFullAngle,
  bossFramingZoom,
  lookAtMidpoint,
  ULTIMATE_STYLES,
} from './bossLogic.js';

const WINDUP_COLOR = 0xff3b30;
const ACTIVE_COLOR = 0xff8533;
const BREAK_COLOR = 0x5dcea2;

function buildRingDecal(radius) {
  const geo = new THREE.RingGeometry(Math.max(0.05, radius * 0.08), radius, 64);
  const mat = new THREE.MeshBasicMaterial({
    color: WINDUP_COLOR,
    transparent: true,
    opacity: 0.35,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.04;
  return mesh;
}

function buildConeDecal(radius, halfAngle) {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  const full = coneVisualFullAngle(halfAngle);
  const half = full / 2;
  const steps = 36;
  for (let i = 0; i <= steps; i++) {
    const a = -half + (full * i) / steps;
    // shape Y → world -Z after rot; use -cos so facing 0 = +Z
    shape.lineTo(Math.sin(a) * radius, -Math.cos(a) * radius);
  }
  shape.lineTo(0, 0);
  const geo = new THREE.ShapeGeometry(shape);
  const mat = new THREE.MeshBasicMaterial({
    color: WINDUP_COLOR,
    transparent: true,
    opacity: 0.38,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.05;
  return mesh;
}

function buildWaveDecal(radius, bandWidth) {
  const outer = radius;
  const inner = Math.max(0.05, radius - bandWidth);
  const geo = new THREE.RingGeometry(inner, outer, 64);
  const mat = new THREE.MeshBasicMaterial({
    color: WINDUP_COLOR,
    transparent: true,
    opacity: 0.4,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.06;
  return mesh;
}

function buildPlayerMesh() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.35, 0.9, 4, 8),
    new THREE.MeshStandardMaterial({ color: 0x5dcea2, roughness: 0.55 }),
  );
  body.position.y = 0.8;
  body.castShadow = true;
  g.add(body);
  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.28, 12, 12),
    new THREE.MeshStandardMaterial({ color: 0xe7eef6 }),
  );
  head.position.y = 1.55;
  g.add(head);
  // Facing marker
  const nose = new THREE.Mesh(
    new THREE.ConeGeometry(0.12, 0.35, 6),
    new THREE.MeshStandardMaterial({ color: 0x3d8bfd }),
  );
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, 1.1, 0.4);
  g.add(nose);
  g.name = 'player';
  return g;
}

function buildBossMesh() {
  const g = new THREE.Group();
  const scale = VANE.bodyScale;
  const torso = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.7 * scale, 1.4 * scale, 6, 12),
    new THREE.MeshStandardMaterial({ color: new THREE.Color(VANE.coatColor), metalness: 0.35, roughness: 0.5 }),
  );
  torso.position.y = 1.4 * scale;
  torso.castShadow = true;
  g.add(torso);

  const head = new THREE.Mesh(
    new THREE.BoxGeometry(0.7 * scale, 0.55 * scale, 0.65 * scale),
    new THREE.MeshStandardMaterial({ color: 0xd4c4a8 }),
  );
  head.position.y = 2.55 * scale;
  g.add(head);

  // Crest weak-point hint
  const crest = new THREE.Mesh(
    new THREE.SphereGeometry(0.18 * scale, 10, 10),
    new THREE.MeshStandardMaterial({ color: new THREE.Color(VANE.accentColor), emissive: 0x664400, emissiveIntensity: 0.4 }),
  );
  crest.position.set(0, 2.35 * scale, 0.35 * scale);
  crest.name = 'crest';
  g.add(crest);

  // Anchor-halberd
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.08, 3.2 * scale, 8),
    new THREE.MeshStandardMaterial({ color: 0x4a3a28 }),
  );
  pole.position.set(0.95 * scale, 1.6 * scale, 0);
  pole.rotation.z = -0.25;
  g.add(pole);
  const headAnchor = new THREE.Mesh(
    new THREE.TetrahedronGeometry(0.45 * scale),
    new THREE.MeshStandardMaterial({ color: 0x8a9098, metalness: 0.7, roughness: 0.35 }),
  );
  headAnchor.position.set(1.15 * scale, 3.1 * scale, 0);
  g.add(headAnchor);

  // Aura ring (phase tinted later)
  const aura = new THREE.Mesh(
    new THREE.TorusGeometry(1.1 * scale, 0.05, 8, 32),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(VANE.auraColor), transparent: true, opacity: 0.55 }),
  );
  aura.rotation.x = Math.PI / 2;
  aura.position.y = 0.15;
  aura.name = 'aura';
  g.add(aura);

  g.scale.setScalar(1);
  g.name = 'boss';
  return g;
}

export function createArena(container) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0f1a24);
  scene.fog = new THREE.Fog(0x0f1a24, 36, 70);

  const camera = new THREE.PerspectiveCamera(48, 1, 0.1, 140);
  camera.position.set(0, 14, 18);

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(container.clientWidth || 800, container.clientHeight || 600);
  renderer.shadowMap.enabled = true;
  container.appendChild(renderer.domElement);

  const hemi = new THREE.HemisphereLight(0xb8d4ff, 0x2a1a10, 0.9);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff2d8, 1.05);
  sun.position.set(10, 22, 8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  scene.add(sun);

  // Plaza floor
  const floorMat = new THREE.MeshStandardMaterial({ color: 0x2a4a5c, roughness: 0.9 });
  const floor = new THREE.Mesh(new THREE.CircleGeometry(ARENA.hardRadius, 64), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  const grid = new THREE.GridHelper(ARENA.hardRadius * 2, 28, 0x3a5a6c, 0x243848);
  grid.position.y = 0.02;
  scene.add(grid);

  // Soft tether ring
  const softRing = new THREE.Mesh(
    new THREE.RingGeometry(ARENA.softTetherRadius - 0.08, ARENA.softTetherRadius, 64),
    new THREE.MeshBasicMaterial({ color: 0xe8a838, transparent: true, opacity: 0.35, side: THREE.DoubleSide }),
  );
  softRing.rotation.x = -Math.PI / 2;
  softRing.position.y = 0.03;
  scene.add(softRing);

  // Hard ring wall hint
  const hardRing = new THREE.Mesh(
    new THREE.RingGeometry(ARENA.hardRadius - 0.12, ARENA.hardRadius, 64),
    new THREE.MeshBasicMaterial({ color: 0xe85d5d, transparent: true, opacity: 0.45, side: THREE.DoubleSide }),
  );
  hardRing.rotation.x = -Math.PI / 2;
  hardRing.position.y = 0.03;
  scene.add(hardRing);

  // Pier posts (atmosphere)
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const post = new THREE.Mesh(
      new THREE.CylinderGeometry(0.25, 0.3, 2.2, 8),
      new THREE.MeshStandardMaterial({ color: 0x4a3a28 }),
    );
    post.position.set(Math.sin(a) * 18, 1.1, Math.cos(a) * 18);
    post.castShadow = true;
    scene.add(post);
  }

  const playerMesh = buildPlayerMesh();
  scene.add(playerMesh);
  const bossMesh = buildBossMesh();
  scene.add(bossMesh);

  const telegraphGroup = new THREE.Group();
  scene.add(telegraphGroup);

  const vfxGroup = new THREE.Group();
  scene.add(vfxGroup);

  // Lock-on reticle
  const lockSprite = new THREE.Mesh(
    new THREE.RingGeometry(0.35, 0.48, 4),
    new THREE.MeshBasicMaterial({ color: 0x3d8bfd, transparent: true, opacity: 0.85, side: THREE.DoubleSide }),
  );
  lockSprite.rotation.x = -Math.PI / 2;
  scene.add(lockSprite);

  // I-frame flash
  const iframeHalo = new THREE.Mesh(
    new THREE.SphereGeometry(0.7, 12, 12),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false }),
  );
  scene.add(iframeHalo);

  // Letterbox for ultimate
  let letterboxActive = false;

  const camState = {
    yaw: 0.4,
    pitch: 0.38,
    zoom: bossFramingZoom(12),
    fovPunch: 0,
    cinematic: null,
  };

  function resize() {
    const w = container.clientWidth || 800;
    const h = container.clientHeight || 600;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  }
  resize();
  window.addEventListener('resize', resize);

  function clearTelegraphs() {
    while (telegraphGroup.children.length) {
      const c = telegraphGroup.children.pop();
      c.geometry?.dispose?.();
      c.material?.dispose?.();
    }
  }

  function syncTelegraph(active) {
    clearTelegraphs();
    if (!active) return;
    const color = active.segment === 'active' ? ACTIVE_COLOR : WINDUP_COLOR;
    const progress =
      active.segment === 'windup'
        ? clamp01(active.segmentElapsed / Math.max(0.001, active.windupSeconds))
        : 1;

    let mesh;
    if (active.style === 'ring') {
      const r = active.radius * (0.35 + 0.65 * progress);
      mesh = buildRingDecal(r);
      // Interior fill
      const fill = new THREE.Mesh(
        new THREE.CircleGeometry(r * 0.92, 48),
        new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: 0.12 + progress * 0.18,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      fill.rotation.x = -Math.PI / 2;
      fill.position.y = 0.03;
      telegraphGroup.add(fill);
    } else if (active.style === 'cone') {
      mesh = buildConeDecal(active.radius, active.halfAngle ?? HALF_ANGLE);
      mesh.rotation.z = active.facingYaw ?? 0;
    } else if (active.style === 'wave') {
      const wp = active.segment === 'active' ? active.waveProgress : progress * 0.15;
      const outer = active.radius * Math.max(0.08, wp);
      const bw = active.bandWidth ?? 0.9;
      mesh = buildWaveDecal(outer, bw);
    }
    if (mesh) {
      mesh.material.color.setHex(color);
      mesh.material.opacity = active.segment === 'active' ? 0.55 : 0.32 + progress * 0.2;
      mesh.position.x = active.origin.x;
      mesh.position.z = active.origin.z;
      if (active.style === 'cone') {
        // Rebuild orientation: ShapeGeometry lies in XY then rot -PI/2 → XZ; rotate around Y for facing
        mesh.rotation.set(-Math.PI / 2, 0, 0);
        mesh.rotateY(active.facingYaw ?? 0);
      }
      telegraphGroup.add(mesh);
    }
  }

  function setFloorTint(hex) {
    floorMat.color.set(hex);
  }

  function startCinematic(styleId) {
    const style = ULTIMATE_STYLES[styleId];
    letterboxActive = true;
    camState.cinematic = {
      t: 0,
      duration: style?.duration ?? 3.2,
      color: style?.color ?? 0xffffff,
    };
    // Impact burst placeholder
    const burst = new THREE.Mesh(
      new THREE.SphereGeometry(0.2, 8, 8),
      new THREE.MeshBasicMaterial({ color: style?.color ?? 0xffffff, transparent: true, opacity: 0.8 }),
    );
    burst.position.copy(bossMesh.position);
    burst.position.y += 2;
    burst.name = 'ultBurst';
    vfxGroup.add(burst);
  }

  function endCinematic() {
    letterboxActive = false;
    camState.cinematic = null;
    while (vfxGroup.children.length) {
      const c = vfxGroup.children.pop();
      c.geometry?.dispose?.();
      c.material?.dispose?.();
    }
  }

  function updateCamera(state, dt) {
    const p = state.player;
    const b = state.boss;

    if (camState.cinematic) {
      camState.cinematic.t += dt;
      const u = camState.cinematic.t / camState.cinematic.duration;
      // Orbit push-in choreography
      const ang = camState.yaw + u * Math.PI * 1.2;
      const dist = 16 - u * 6;
      const height = 10 + Math.sin(u * Math.PI) * 4;
      camera.position.set(
        b.x + Math.sin(ang) * dist,
        height,
        b.z + Math.cos(ang) * dist,
      );
      camera.lookAt(b.x, 2.2, b.z);
      camera.fov = 48 - Math.sin(u * Math.PI) * 6;
      camera.updateProjectionMatrix();
      const burst = vfxGroup.getObjectByName('ultBurst');
      if (burst) {
        const s = 0.2 + Math.max(0, (u - 0.5) * 8);
        burst.scale.setScalar(s);
        burst.material.opacity = u > 0.55 ? Math.max(0, 1.2 - u) : 0.3;
      }
      return;
    }

    // Free orbit yaw when unlocked via mouse drag handled externally
    const mid = lookAtMidpoint(p, b, 0.35);
    const zoom = bossFramingZoom(camState.zoom - 4);
    const cp = Math.cos(camState.pitch);
    const sp = Math.sin(camState.pitch);
    const cy = Math.cos(camState.yaw);
    const sy = Math.sin(camState.yaw);

    let targetPos;
    if (state.lockOnEnabled) {
      targetPos = new THREE.Vector3(
        mid.x + sy * cp * zoom,
        mid.y + sp * zoom + 2.5,
        mid.z + cy * cp * zoom,
      );
    } else {
      targetPos = new THREE.Vector3(
        p.x + sy * cp * zoom,
        p.y + sp * zoom + 3.2,
        p.z + cy * cp * zoom,
      );
    }

    camera.position.lerp(targetPos, 1 - Math.pow(0.001, dt));
    const look = state.lockOnEnabled
      ? new THREE.Vector3(mid.x, mid.y + 1.4, mid.z)
      : new THREE.Vector3(p.x, p.y + 1.4, p.z);
    // Soft magnetic assist during windup when unlocked
    if (!state.lockOnEnabled && state.activeTelegraph?.segment === 'windup') {
      look.lerp(new THREE.Vector3(b.x, 2, b.z), 0.18);
    }
    camera.lookAt(look);

    if (camState.fovPunch > 0) {
      camState.fovPunch = Math.max(0, camState.fovPunch - dt);
      camera.fov = 48 + 4 * (camState.fovPunch / 0.2);
    } else {
      camera.fov = 48;
    }
    camera.updateProjectionMatrix();
  }

  function sync(state, dt) {
    const p = state.player;
    const b = state.boss;

    playerMesh.position.set(p.x, p.y, p.z);
    playerMesh.rotation.y = p.facing;
    // Aerial squash/stretch feedback
    const airScale = p.grounded ? 1 : 1 + Math.min(0.15, Math.abs(p.vy) * 0.01);
    playerMesh.scale.set(1, airScale, 1);

    bossMesh.position.set(b.x, b.y, b.z);
    bossMesh.rotation.y = b.facing;

    const aura = bossMesh.getObjectByName('aura');
    if (aura) {
      const phaseColors = [0x5b8def, 0xe8a838, 0xe85d5d];
      aura.material.color.setHex(phaseColors[b.phaseIndex - 1] ?? phaseColors[0]);
      aura.rotation.z += dt * (state.breakWindowRemaining > 0 ? 4 : 1.2);
      if (state.breakWindowRemaining > 0) {
        aura.material.color.setHex(BREAK_COLOR);
      }
    }

    lockSprite.visible = state.lockOnEnabled && b.hp > 0;
    lockSprite.position.set(b.x, 0.12, b.z);
    lockSprite.rotation.z += dt * 2;

    iframeHalo.position.set(p.x, p.y + 1, p.z);
    iframeHalo.material.opacity = p.iframeRemaining > 0 ? 0.35 : 0;

    if (p.flipActive) {
      camState.fovPunch = 0.2;
    }

    syncTelegraph(state.activeTelegraph);
    updateCamera(state, dt);
  }

  function render() {
    renderer.render(scene, camera);
  }

  function dispose() {
    window.removeEventListener('resize', resize);
    renderer.dispose();
    container.removeChild(renderer.domElement);
  }

  return {
    scene,
    camera,
    renderer,
    camState,
    playerMesh,
    bossMesh,
    sync,
    render,
    resize,
    setFloorTint,
    startCinematic,
    endCinematic,
    isLetterboxed: () => letterboxActive,
    dispose,
    domElement: renderer.domElement,
  };
}

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

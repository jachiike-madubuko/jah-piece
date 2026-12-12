/**
 * Low-fi Three.js combat arena: flat floor, elevated platform,
 * fighters, enemies, readable telegraphs, aim reticle, melee reach preview.
 */

import * as THREE from 'three';
import {
  HIGH_GROUND_Y,
  isOnHighGround,
  resolveStrikeProfile,
  STRIKE_SHAPE_MODES,
} from './combatLogic.js';

const ARENA_SIZE = 28;

function buildArcGeometry(reach, arcDegrees) {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  const half = ((arcDegrees * Math.PI) / 180) / 2;
  const steps = 28;
  for (let i = 0; i <= steps; i++) {
    const a = -half + (2 * half * i) / steps;
    // After rotation.x = -PI/2, shape -Y maps to world +Z (facing 0).
    shape.lineTo(Math.sin(a) * reach, -Math.cos(a) * reach);
  }
  shape.lineTo(0, 0);
  return new THREE.ShapeGeometry(shape);
}

export function createArena(container) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x1a2433);
  scene.fog = new THREE.Fog(0x1a2433, 28, 55);

  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 120);
  camera.position.set(0, 18, 22);
  camera.lookAt(0, 0, 0);

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(container.clientWidth, container.clientHeight);
  renderer.shadowMap.enabled = true;
  container.appendChild(renderer.domElement);

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const platformPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -HIGH_GROUND_Y);

  // Lighting
  const hemi = new THREE.HemisphereLight(0xb8d4ff, 0x3a2a1a, 0.85);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff0d8, 0.95);
  sun.position.set(8, 16, 6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  scene.add(sun);

  // Floor
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(ARENA_SIZE, ARENA_SIZE),
    new THREE.MeshStandardMaterial({ color: 0x2f4a3a, roughness: 0.92 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  // Grid helper for readability
  const grid = new THREE.GridHelper(ARENA_SIZE, 28, 0x4a6b58, 0x355044);
  grid.position.y = 0.01;
  scene.add(grid);

  // Elevated platform (high ground)
  const platform = new THREE.Mesh(
    new THREE.BoxGeometry(6, HIGH_GROUND_Y, 6),
    new THREE.MeshStandardMaterial({ color: 0x6b5a3e, roughness: 0.6 }),
  );
  platform.position.set(-7, HIGH_GROUND_Y / 2, -6);
  platform.castShadow = true;
  platform.receiveShadow = true;
  platform.name = 'highGround';
  scene.add(platform);

  const platformTop = new THREE.Mesh(
    new THREE.PlaneGeometry(6, 6),
    new THREE.MeshStandardMaterial({ color: 0x8a7348, roughness: 0.55 }),
  );
  platformTop.rotation.x = -Math.PI / 2;
  platformTop.position.set(-7, HIGH_GROUND_Y + 0.02, -6);
  scene.add(platformTop);

  // Ramp onto platform
  const ramp = new THREE.Mesh(
    new THREE.BoxGeometry(3, 0.35, 4.5),
    new THREE.MeshStandardMaterial({ color: 0x7a6540 }),
  );
  ramp.position.set(-4.2, 0.9, -6);
  ramp.rotation.z = -0.45;
  ramp.castShadow = true;
  scene.add(ramp);

  const entityGroup = new THREE.Group();
  scene.add(entityGroup);

  const vfxGroup = new THREE.Group();
  scene.add(vfxGroup);

  const overlayGroup = new THREE.Group();
  scene.add(overlayGroup);

  // Melee reach preview (persistent, follows active fighter)
  const meleeMat = new THREE.MeshBasicMaterial({
    color: 0x6db3ff,
    transparent: true,
    opacity: 0.22,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const meleeFlashMat = new THREE.MeshBasicMaterial({
    color: 0xffe08a,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  let meleeMesh = new THREE.Mesh(buildArcGeometry(2.8, 100), meleeMat);
  meleeMesh.rotation.x = -Math.PI / 2;
  meleeMesh.position.y = 0.06;
  overlayGroup.add(meleeMesh);
  let meleeFlash = new THREE.Mesh(buildArcGeometry(2.8, 100), meleeFlashMat);
  meleeFlash.rotation.x = -Math.PI / 2;
  meleeFlash.position.y = 0.07;
  overlayGroup.add(meleeFlash);
  let meleeFlashAge = 999;

  // Free-aim reticle + aim line
  const reticle = new THREE.Mesh(
    new THREE.RingGeometry(0.35, 0.55, 24),
    new THREE.MeshBasicMaterial({
      color: 0xffe08a,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  reticle.rotation.x = -Math.PI / 2;
  reticle.visible = false;
  overlayGroup.add(reticle);

  const aimLineGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(),
    new THREE.Vector3(),
  ]);
  const aimLine = new THREE.Line(
    aimLineGeo,
    new THREE.LineBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.85 }),
  );
  aimLine.visible = false;
  overlayGroup.add(aimLine);

  // Target lock ring (follows locked enemy)
  const lockRing = new THREE.Mesh(
    new THREE.RingGeometry(0.75, 0.95, 32),
    new THREE.MeshBasicMaterial({
      color: 0xff6644,
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  lockRing.rotation.x = -Math.PI / 2;
  lockRing.visible = false;
  overlayGroup.add(lockRing);

  const meshes = new Map(); // entityId -> { root, body, ring, indicators }
  let currentWeaponKey = 'sword:2.8:100';

  function resize() {
    const w = container.clientWidth;
    const h = container.clientHeight;
    camera.aspect = w / Math.max(h, 1);
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  }
  window.addEventListener('resize', resize);
  resize();

  function makeUnitMesh(entity) {
    const root = new THREE.Group();
    root.position.set(entity.position.x, entity.position.y, entity.position.z);

    const bodyMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(entity.color || '#888'),
      roughness: 0.55,
      metalness: 0.1,
    });
    const isOfficer = entity.kind === 'officer';
    const height = entity.team === 'crew' ? 1.6 : isOfficer ? 1.7 : 1.4;
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.35, height * 0.55, 4, 8), bodyMat);
    body.position.y = height * 0.55;
    body.castShadow = true;
    root.add(body);

    // Head accent
    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 10, 10),
      new THREE.MeshStandardMaterial({ color: 0xf0d8c0 }),
    );
    head.position.y = height + 0.15;
    root.add(head);

    // Range ring (engagement band telegraph)
    const ringGeo = new THREE.RingGeometry(0.7, 0.85, 32);
    const ringMat = new THREE.MeshBasicMaterial({
      color: entity.team === 'crew' ? 0x7ec8ff : 0xff7a7a,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.45,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.05;
    root.add(ring);

    // Status / telegraph indicators
    const indicators = new THREE.Group();
    indicators.position.y = height + 0.55;
    root.add(indicators);

    entityGroup.add(root);
    const entry = { root, body, bodyMat, ring, ringMat, indicators, pulses: [] };
    meshes.set(entity.id, entry);
    return entry;
  }

  function ensureMeshes(fighters, enemies) {
    const alive = new Set([...fighters, ...enemies].map((e) => e.id));
    for (const [id, entry] of meshes) {
      if (!alive.has(id)) {
        entityGroup.remove(entry.root);
        meshes.delete(id);
      }
    }
    for (const e of [...fighters, ...enemies]) {
      if (!meshes.has(e.id)) makeUnitMesh(e);
    }
  }

  function clearIndicators(entry) {
    while (entry.indicators.children.length) {
      entry.indicators.remove(entry.indicators.children[0]);
    }
  }

  function addIndicatorDot(entry, color, offsetX) {
    const m = new THREE.Mesh(
      new THREE.SphereGeometry(0.12, 8, 8),
      new THREE.MeshBasicMaterial({ color }),
    );
    m.position.x = offsetX;
    entry.indicators.add(m);
  }

  function spawnPulse(position, color, scale = 2, life = 0.45) {
    const mesh = new THREE.Mesh(
      new THREE.RingGeometry(0.2, 0.45, 24),
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
      }),
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(position.x, 0.08, position.z);
    vfxGroup.add(mesh);
    return { mesh, age: 0, life, scale, color };
  }

  function spawnLine(from, to, color) {
    const points = [
      new THREE.Vector3(from.x, from.y + 1, from.z),
      new THREE.Vector3(to.x, to.y + 1, to.z),
    ];
    const geo = new THREE.BufferGeometry().setFromPoints(points);
    const line = new THREE.Line(
      geo,
      new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.9 }),
    );
    vfxGroup.add(line);
    return { mesh: line, age: 0, life: 0.35, scale: 1 };
  }

  const activeVfx = [];

  function flashHit(entityId) {
    const entry = meshes.get(entityId);
    if (!entry) return;
    const pulse = spawnPulse(entry.root.position, 0xffee88, 1.8, 0.3);
    activeVfx.push(pulse);
  }

  function telegraphSkill(attacker, power, target) {
    if (!power) return;
    const colorMap = {
      slash: 0x6db3ff,
      energy: 0xffd166,
      dodge: 0xa0ffe0,
      hit: 0xffffff,
      guard: 0x88ffaa,
      combo: 0xff66cc,
      heal: 0x66ff99,
    };
    const color = colorMap[power.openWorld?.vfxKind] || 0xffffff;
    activeVfx.push(spawnPulse(attacker.position, color, 2.4, 0.4));
    if (target) {
      activeVfx.push(spawnLine(attacker.position, target.position, color));
      activeVfx.push(spawnPulse(target.position, 0xff6644, 1.6, 0.35));
    }
    if (power.openWorld?.hitShape === 'aura' || power.openWorld?.hitShape === 'aoePulse') {
      activeVfx.push(spawnPulse(attacker.position, color, power.range || 4, 0.55));
    }
    if (power.openWorld?.hitShape === 'cone') {
      activeVfx.push(spawnPulse(attacker.position, 0xc45cff, 3.2, 0.45));
    }
  }

  function syncEntityVisuals(entity) {
    const entry = meshes.get(entity.id);
    if (!entry) return;
    entry.root.position.set(entity.position.x, entity.position.y, entity.position.z);

    // Dim dead units
    const alive = entity.hp > 0;
    entry.bodyMat.opacity = alive ? 1 : 0.25;
    entry.bodyMat.transparent = !alive;
    entry.ring.visible = alive;

    clearIndicators(entry);
    if (!alive) return;

    let ox = -0.35;
    if (entity.statuses?.marked) {
      addIndicatorDot(entry, 0xffcc33, ox);
      ox += 0.28;
    }
    if (entity.statuses?.primed) {
      addIndicatorDot(entry, 0xff66aa, ox);
      ox += 0.28;
    }
    if (entity.statuses?.braced || entity.classResource?.stanceActive) {
      addIndicatorDot(entry, 0x66ffcc, ox);
      ox += 0.28;
      entry.ringMat.color.set(0x66ffcc);
      entry.ringMat.opacity = 0.75;
    } else if (entity.statuses?.bolstered || entity.statuses?.resonating) {
      entry.ringMat.color.set(0xc45cff);
      entry.ringMat.opacity = 0.65;
    } else if (entity.team === 'crew') {
      entry.ringMat.color.set(0x7ec8ff);
      entry.ringMat.opacity = 0.45;
    } else {
      entry.ringMat.color.set(0xff7a7a);
      entry.ringMat.opacity = 0.45;
    }

    if (isOnHighGround(entity.position)) {
      addIndicatorDot(entry, 0xffffff, ox);
      // High-ground vertical beam
      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.04, 0.04, 1.2, 6),
        new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5 }),
      );
      beam.position.set(0.5, 0.2, 0);
      entry.indicators.add(beam);
    }

    // Aura pulse for Shanty Weaver resource
    if (entity.fightingStyle === 'shanty-weaver' && (entity.classResource?.value ?? 0) > 2) {
      entry.ring.scale.setScalar(1 + (entity.classResource.value / 8) * 0.6);
    } else {
      entry.ring.scale.setScalar(1);
    }
  }

  function rebuildMeleeMeshes(weaponTypeId, strikeShapeMode, power) {
    const p = resolveStrikeProfile(
      weaponTypeId || 'sword',
      strikeShapeMode || STRIKE_SHAPE_MODES.AUTO,
      power || null,
    );
    const key = `${p.weaponTypeId}:${p.strikeShapeId}:${p.reach.toFixed(2)}:${p.arcDegrees}`;
    if (key === currentWeaponKey) return;
    currentWeaponKey = key;
    const geo = buildArcGeometry(p.reach, p.arcDegrees);
    meleeMesh.geometry.dispose();
    meleeFlash.geometry.dispose();
    meleeMesh.geometry = geo;
    meleeFlash.geometry = geo.clone();
    // Narrow = warmer tint, wide = cool tint
    meleeMat.color.set(p.strikeShapeId === 'narrow' ? 0xffb86b : 0x6db3ff);
  }

  function setMeleePreview({
    visible,
    position,
    facing,
    weaponTypeId,
    strikeShapeMode,
    power,
  }) {
    if (!visible || !position) {
      meleeMesh.visible = false;
      meleeFlash.visible = false;
      return;
    }
    rebuildMeleeMeshes(weaponTypeId || 'sword', strikeShapeMode, power);
    meleeMesh.visible = true;
    meleeMesh.position.set(position.x, position.y + 0.06, position.z);
    meleeMesh.rotation.x = -Math.PI / 2;
    meleeMesh.rotation.z = facing || 0;
    meleeFlash.position.copy(meleeMesh.position);
    meleeFlash.rotation.x = -Math.PI / 2;
    meleeFlash.rotation.z = facing || 0;
    meleeFlash.visible = meleeFlashAge < 0.35;
  }

  function flashMeleeStrike(weaponTypeId, strikeShapeMode, power) {
    rebuildMeleeMeshes(weaponTypeId || 'sword', strikeShapeMode, power);
    meleeFlashAge = 0;
    meleeFlash.visible = true;
    meleeFlashMat.opacity = 0.7;
  }

  function setAimVisuals({
    mode,
    aimPoint,
    attackerPos,
    lockedEnemy,
    showAim,
  }) {
    if (!showAim) {
      reticle.visible = false;
      aimLine.visible = false;
      lockRing.visible = false;
      return;
    }

    if (mode === 'free-aim' && aimPoint && attackerPos) {
      reticle.visible = true;
      aimLine.visible = true;
      lockRing.visible = false;
      const y = (aimPoint.y ?? 0) + 0.08;
      reticle.position.set(aimPoint.x, y, aimPoint.z);
      const positions = aimLine.geometry.attributes.position.array;
      positions[0] = attackerPos.x;
      positions[1] = (attackerPos.y ?? 0) + 1.1;
      positions[2] = attackerPos.z;
      positions[3] = aimPoint.x;
      positions[4] = y + 0.3;
      positions[5] = aimPoint.z;
      aimLine.geometry.attributes.position.needsUpdate = true;
    } else if (mode === 'target-lock' && lockedEnemy) {
      reticle.visible = false;
      aimLine.visible = Boolean(attackerPos);
      lockRing.visible = true;
      lockRing.position.set(
        lockedEnemy.position.x,
        (lockedEnemy.position.y ?? 0) + 0.08,
        lockedEnemy.position.z,
      );
      lockRing.rotation.z += 0.02;
      if (attackerPos) {
        const positions = aimLine.geometry.attributes.position.array;
        positions[0] = attackerPos.x;
        positions[1] = (attackerPos.y ?? 0) + 1.1;
        positions[2] = attackerPos.z;
        positions[3] = lockedEnemy.position.x;
        positions[4] = (lockedEnemy.position.y ?? 0) + 1.1;
        positions[5] = lockedEnemy.position.z;
        aimLine.geometry.attributes.position.needsUpdate = true;
      }
    } else {
      reticle.visible = false;
      aimLine.visible = false;
      lockRing.visible = Boolean(lockedEnemy);
      if (lockedEnemy) {
        lockRing.position.set(
          lockedEnemy.position.x,
          (lockedEnemy.position.y ?? 0) + 0.08,
          lockedEnemy.position.z,
        );
      }
    }
  }

  /**
   * Raycast mouse onto floor or platform top. Returns {x,y,z} or null.
   */
  function raycastGround(clientX, clientY) {
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);

    const hitPlat = new THREE.Vector3();
    const hitFloor = new THREE.Vector3();
    const okPlat = raycaster.ray.intersectPlane(platformPlane, hitPlat);
    const okFloor = raycaster.ray.intersectPlane(groundPlane, hitFloor);

    // Prefer platform if the hit is within platform bounds
    if (okPlat) {
      const p = getPlatformBounds();
      if (Math.abs(hitPlat.x - p.x) <= p.half && Math.abs(hitPlat.z - p.z) <= p.half) {
        return { x: hitPlat.x, y: HIGH_GROUND_Y, z: hitPlat.z };
      }
    }
    if (okFloor) {
      return { x: hitFloor.x, y: 0, z: hitFloor.z };
    }
    return null;
  }

  function pickEnemyAt(clientX, clientY, enemies) {
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const roots = [];
    for (const e of enemies) {
      const entry = meshes.get(e.id);
      if (entry && e.hp > 0) roots.push(entry.root);
    }
    const hits = raycaster.intersectObjects(roots, true);
    if (!hits.length) return null;
    let obj = hits[0].object;
    while (obj && !meshesHasRoot(obj)) obj = obj.parent;
    for (const [id, entry] of meshes) {
      if (entry.root === obj || entry.root === hits[0].object.parent) {
        return enemies.find((e) => e.id === id) || null;
      }
    }
    // Walk up to find matching root
    for (const [id, entry] of meshes) {
      let o = hits[0].object;
      while (o) {
        if (o === entry.root) return enemies.find((e) => e.id === id) || null;
        o = o.parent;
      }
    }
    return null;
  }

  function meshesHasRoot(obj) {
    for (const entry of meshes.values()) {
      if (entry.root === obj) return true;
    }
    return false;
  }

  function update(fighters, enemies, dt, cameraTarget, overlay = {}) {
    ensureMeshes(fighters, enemies);
    for (const e of [...fighters, ...enemies]) syncEntityVisuals(e);

    meleeFlashAge += dt;
    if (meleeFlashAge < 0.35) {
      meleeFlashMat.opacity = 0.7 * (1 - meleeFlashAge / 0.35);
      meleeFlash.visible = true;
    } else {
      meleeFlash.visible = false;
      meleeFlashMat.opacity = 0;
    }

    if (overlay.melee) setMeleePreview(overlay.melee);
    if (overlay.aim) setAimVisuals(overlay.aim);

    // VFX age-out
    for (let i = activeVfx.length - 1; i >= 0; i--) {
      const v = activeVfx[i];
      v.age += dt;
      const t = v.age / v.life;
      if (v.mesh.isMesh) {
        v.mesh.scale.setScalar(1 + t * (v.scale || 2));
        v.mesh.material.opacity = Math.max(0, 0.85 * (1 - t));
      } else if (v.mesh.isLine) {
        v.mesh.material.opacity = Math.max(0, 0.9 * (1 - t));
      }
      if (t >= 1) {
        vfxGroup.remove(v.mesh);
        activeVfx.splice(i, 1);
      }
    }

    // Camera follow active fighter lightly
    if (cameraTarget) {
      const desired = new THREE.Vector3(
        cameraTarget.x + 0,
        16 + cameraTarget.y * 0.3,
        cameraTarget.z + 18,
      );
      camera.position.lerp(desired, Math.min(1, dt * 2.2));
      camera.lookAt(cameraTarget.x, cameraTarget.y + 0.5, cameraTarget.z);
    }

    renderer.render(scene, camera);
  }

  function getPlatformBounds() {
    return { x: -7, z: -6, half: 3, y: HIGH_GROUND_Y };
  }

  function sampleGroundHeight(x, z) {
    const p = getPlatformBounds();
    if (Math.abs(x - p.x) <= p.half && Math.abs(z - p.z) <= p.half) return HIGH_GROUND_Y;
    // Ramp zone
    if (x > -5.8 && x < -2.8 && Math.abs(z - p.z) < 2.2) {
      const t = (x + 5.8) / 3;
      return Math.max(0, HIGH_GROUND_Y * (1 - t * 0.85));
    }
    return 0;
  }

  function dispose() {
    window.removeEventListener('resize', resize);
    renderer.dispose();
    if (renderer.domElement.parentNode) {
      renderer.domElement.parentNode.removeChild(renderer.domElement);
    }
  }

  return {
    scene,
    camera,
    renderer,
    update,
    flashHit,
    telegraphSkill,
    flashMeleeStrike,
    setMeleePreview,
    setAimVisuals,
    raycastGround,
    pickEnemyAt,
    sampleGroundHeight,
    getPlatformBounds,
    dispose,
    canvas: renderer.domElement,
  };
}

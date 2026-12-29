
import * as THREE from 'three';
import { ARENA, CREW, CHECKPOINTS, MERRY, SMOKER } from './smokerSpec.js';

export function createArena(canvasHost) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setSize(canvasHost.clientWidth, canvasHost.clientHeight);
  canvasHost.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x1c2430);
  scene.fog = new THREE.Fog(0x1c2430, 30, 60);
  const camera = new THREE.PerspectiveCamera(50, canvasHost.clientWidth / Math.max(1, canvasHost.clientHeight), 0.1, 140);
  const camState = { yaw: 0.2, pitch: 0.55, zoom: 20, shake: 0 };
  scene.add(new THREE.HemisphereLight(0xc8d8f0, 0x2a2018, 0.9));
  const sun = new THREE.DirectionalLight(0xfff2d8, 1); sun.position.set(8, 16, 4); scene.add(sun);

  const ground = new THREE.Mesh(new THREE.CircleGeometry(ARENA.hardRadius + 2, 64), new THREE.MeshStandardMaterial({ color: 0x3a4650, roughness: 0.92 }));
  ground.rotation.x = -Math.PI / 2; scene.add(ground);

  // Street path markers
  CHECKPOINTS.forEach((cp, i) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 0.12, 24), new THREE.MeshBasicMaterial({ color: 0xc9a227, transparent: true, opacity: 0.35 }));
    m.position.set(cp.position.x, 0.08, cp.position.z); scene.add(m);
  });
  const merry = new THREE.Mesh(new THREE.BoxGeometry(4, 1.2, 2.2), new THREE.MeshStandardMaterial({ color: 0x8b5a2b }));
  merry.position.set(MERRY.position.x, 0.6, MERRY.position.z); scene.add(merry);
  const merryFlag = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.5, 0.6), new THREE.MeshBasicMaterial({ color: 0xe85d5d }));
  merryFlag.position.set(MERRY.position.x, 1.8, MERRY.position.z); scene.add(merryFlag);

  const smoker = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.55, 1.2, 6, 12), new THREE.MeshStandardMaterial({ color: 0x6a7a88, transparent: true, opacity: 0.7 }));
  body.position.y = 1.2; smoker.add(body);
  const smoke = new THREE.Mesh(new THREE.SphereGeometry(1.1, 16, 16), new THREE.MeshBasicMaterial({ color: 0x99aab8, transparent: true, opacity: 0.25 }));
  smoke.position.y = 1.4; smoker.add(smoke);
  scene.add(smoker);

  const crewMeshes = {};
  for (const [id, c] of Object.entries(CREW)) {
    const g = new THREE.Group();
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.8, 4, 10), new THREE.MeshStandardMaterial({ color: c.color, transparent: true }));
    m.position.y = 0.9; g.add(m); crewMeshes[id] = g; scene.add(g);
  }

  const chaseRing = new THREE.Mesh(new THREE.RingGeometry(2.0, 2.3, 32), new THREE.MeshBasicMaterial({ color: 0x88aacc, transparent: true, opacity: 0, side: THREE.DoubleSide }));
  chaseRing.rotation.x = -Math.PI / 2; chaseRing.position.y = 0.1; scene.add(chaseRing);
  const fxRoot = new THREE.Group(); scene.add(fxRoot);
  const numbers = [];
  const scratch = new THREE.Vector3();

  function edgePinCss(x, y, z) {
    scratch.set(x, y, z).project(camera);
    const off = scratch.z > 1 || Math.abs(scratch.x) > 1 || Math.abs(scratch.y) > 1;
    if (!off) return { visible: false, left: 50, top: 50 };
    let nx = Math.max(-0.92, Math.min(0.92, scratch.x));
    let ny = Math.max(-0.82, Math.min(0.82, scratch.y));
    if (Math.abs(nx) > Math.abs(ny)) nx = Math.sign(nx) * 0.92; else ny = Math.sign(ny) * 0.82;
    return { visible: true, left: (nx * 0.5 + 0.5) * 100, top: (-ny * 0.5 + 0.5) * 100 };
  }

  function sync(state) {
    const s = state.smoker;
    smoker.position.set(s.corePosition.x, 0, s.corePosition.z);
    body.material.opacity = s.smokeFormActive ? 0.45 : 0.95;
    smoke.visible = s.smokeFormActive;
    if (s.seastoneStunRemainingSec > 0) {
      body.material.emissive = new THREE.Color(0x4488ff);
      body.material.emissiveIntensity = 0.7;
    } else {
      body.material.emissive = new THREE.Color(0x000000);
      body.material.emissiveIntensity = 0;
    }
    for (const id of Object.keys(CREW)) {
      const c = state.crew[id];
      const m = crewMeshes[id];
      m.visible = !c.ko;
      m.position.set(c.position.x, c.position.y || 0, c.position.z);
      const on = state.activeCrewId === id;
      m.scale.setScalar(on ? 1.05 : 0.85);
      m.children[0].material.opacity = on ? 1 : 0.5;
    }
    if ((s.chase.phase === 'windup' || s.chase.phase === 'active') && s.chase.origin) {
      chaseRing.position.set(s.corePosition.x, 0.1, s.corePosition.z);
      chaseRing.material.opacity = s.chase.phase === 'active' ? 0.7 : 0.35;
      if (s.chase.phase === 'active') camState.shake = Math.max(camState.shake, 0.25);
    } else chaseRing.material.opacity = 0;

    while (numbers.length < state.floatingNumbers.length) {
      const canvas = document.createElement('canvas'); canvas.width = 128; canvas.height = 64;
      const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, depthTest: false }));
      spr.userData.canvas = canvas; fxRoot.add(spr); numbers.push(spr);
    }
    numbers.forEach((spr, i) => {
      const n = state.floatingNumbers[i];
      if (!n) { spr.visible = false; return; }
      spr.visible = true; spr.position.set(n.x, n.y, n.z);
      const ctx = spr.userData.canvas.getContext('2d');
      ctx.clearRect(0,0,128,64); ctx.font = 'bold 34px Trebuchet MS, sans-serif'; ctx.textAlign = 'center';
      ctx.fillStyle = n.immune ? '#aaccff' : '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 4;
      const text = n.immune ? '0!' : String(n.value);
      ctx.strokeText(text, 64, 42); ctx.fillText(text, 64, 42);
      spr.material.map.needsUpdate = true; spr.material.opacity = 1 - n.age / n.life;
    });

    const active = state.crew[state.activeCrewId];
    const focus = new THREE.Vector3((active.position.x + s.corePosition.x) * 0.5, 1.2, (active.position.z + s.corePosition.z) * 0.5);
    const ox = Math.sin(camState.yaw) * Math.cos(camState.pitch) * camState.zoom;
    const oy = Math.sin(camState.pitch) * camState.zoom;
    const oz = Math.cos(camState.yaw) * Math.cos(camState.pitch) * camState.zoom;
    let sx = 0, sy = 0;
    if (camState.shake > 0) { sx = (Math.random()-0.5)*camState.shake; sy = (Math.random()-0.5)*camState.shake; camState.shake *= 0.88; if (camState.shake < 0.02) camState.shake = 0; }
    camera.position.set(focus.x + ox + sx, focus.y + oy + sy, focus.z + oz);
    camera.lookAt(focus);
  }

  window.addEventListener('resize', () => {
    const w = canvasHost.clientWidth, h = Math.max(1, canvasHost.clientHeight);
    camera.aspect = w / h; camera.updateProjectionMatrix(); renderer.setSize(w, h);
  });

  return {
    renderer, scene, camera, camState, edgePinCss,
    render: (st) => { sync(st); renderer.render(scene, camera); },
    triggerHitShake: (a = 0.25) => { camState.shake = Math.max(camState.shake, a); },
    domElement: renderer.domElement,
  };
}

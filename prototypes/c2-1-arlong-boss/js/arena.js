/**
 * Three.js arena — Arlong Park pool, Kiribachi cones, nose line, chart pins.
 */
import * as THREE from 'three';
import { ARLONG, ARENA, CREW } from './arlongSpec.js';

export function createArena(canvasHost) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setSize(canvasHost.clientWidth, canvasHost.clientHeight);
  canvasHost.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x143040);
  scene.fog = new THREE.Fog(0x143040, 24, 50);
  const camera = new THREE.PerspectiveCamera(50, canvasHost.clientWidth / Math.max(1, canvasHost.clientHeight), 0.1, 120);
  const camState = { yaw: 0.35, pitch: 0.55, zoom: 17, shake: 0 };
  scene.add(new THREE.HemisphereLight(0xb0e0ff, 0x1a3040, 0.95));
  const sun = new THREE.DirectionalLight(0xfff0d0, 1.0);
  sun.position.set(5, 14, 6);
  scene.add(sun);

  const ground = new THREE.Mesh(new THREE.CircleGeometry(ARENA.hardRadius + 1, 64), new THREE.MeshStandardMaterial({ color: 0x2a5a48, roughness: 0.9 }));
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);
  const water = new THREE.Mesh(new THREE.CircleGeometry(ARENA.hardRadius - 2, 64), new THREE.MeshStandardMaterial({ color: 0x1a6a88, transparent: true, opacity: 0.45, roughness: 0.3 }));
  water.rotation.x = -Math.PI / 2;
  water.position.y = 0.04;
  scene.add(water);

  const boss = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.7, 1.4, 6, 12), new THREE.MeshStandardMaterial({ color: 0x3a8a9a, roughness: 0.45 }));
  body.position.y = 1.3;
  boss.add(body);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.18, 1.1, 10), new THREE.MeshStandardMaterial({ color: 0xddeeff, metalness: 0.6 }));
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, 2.2, 0.7);
  boss.add(nose);
  const noseHalo = new THREE.Mesh(new THREE.RingGeometry(0.35, 0.5, 20), new THREE.MeshBasicMaterial({ color: 0xaaccff, side: THREE.DoubleSide, transparent: true, opacity: 0.7 }));
  noseHalo.position.set(0, 2.2, 0.7);
  boss.add(noseHalo);
  scene.add(boss);

  const crewMeshes = {};
  for (const [id, c] of Object.entries(CREW)) {
    const g = new THREE.Group();
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.8, 4, 10), new THREE.MeshStandardMaterial({ color: c.color, transparent: true }));
    m.position.y = 0.9;
    g.add(m);
    crewMeshes[id] = g;
    scene.add(g);
  }

  const cone = new THREE.Mesh(new THREE.CircleGeometry(8, 32, 0, (80 * Math.PI) / 180), new THREE.MeshBasicMaterial({ color: 0xff6644, transparent: true, opacity: 0, side: THREE.DoubleSide }));
  cone.rotation.x = -Math.PI / 2; cone.position.y = 0.1; scene.add(cone);
  const line = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 10), new THREE.MeshBasicMaterial({ color: 0xffee88, transparent: true, opacity: 0, side: THREE.DoubleSide }));
  line.rotation.x = -Math.PI / 2; line.position.y = 0.11; scene.add(line);
  const pinMeshes = [];
  for (let i = 0; i < 4; i++) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 1.2, 8), new THREE.MeshBasicMaterial({ color: 0xf0a040 }));
    p.visible = false; scene.add(p); pinMeshes.push(p);
  }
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
    const a = state.arlong;
    boss.position.set(a.corePosition.x, 0, a.corePosition.z);
    water.material.opacity = 0.25 + a.waterHazardDepth * 0.45;
    noseHalo.material.opacity = a.noseSwordUnbreakable ? 0.85 : 0.3;
    if (a.namiAssistRemainingSec > 0) {
      body.material.emissive = new THREE.Color(0xf0a040);
      body.material.emissiveIntensity = 0.6 + Math.sin(state.timeSec * 10) * 0.3;
    } else {
      body.material.emissive = new THREE.Color(0x000000);
      body.material.emissiveIntensity = 0;
    }
    for (const id of Object.keys(CREW)) {
      const c = state.crew[id];
      const m = crewMeshes[id];
      m.visible = c.present && !c.ko;
      m.position.set(c.position.x, c.position.y || 0, c.position.z);
      const on = state.activeCrewId === id;
      m.scale.setScalar(on ? 1.05 : 0.85);
      m.children[0].material.opacity = on ? 1 : 0.5;
    }
    cone.material.opacity = 0; line.material.opacity = 0;
    const at = a.attack;
    if ((at.phase === 'windup' || at.phase === 'active') && at.origin) {
      const op = at.phase === 'active' ? 0.55 : 0.3;
      if (at.kind === 'kiribachi' || at.kind === 'grab') {
        cone.position.set(at.origin.x, 0.1, at.origin.z);
        cone.rotation.z = -at.yaw + Math.PI / 2 - (40 * Math.PI) / 180;
        cone.material.opacity = op;
      } else if (at.kind === 'nose') {
        const mx = at.origin.x + Math.sin(at.yaw) * 5;
        const mz = at.origin.z + Math.cos(at.yaw) * 5;
        line.position.set(mx, 0.11, mz);
        line.rotation.z = at.yaw;
        line.material.opacity = op;
      }
      if (at.phase === 'active') camState.shake = Math.max(camState.shake, 0.28);
    }
    pinMeshes.forEach((p, i) => {
      const pin = a.chartPins[i];
      if (!pin) { p.visible = false; return; }
      p.visible = true;
      p.position.set(pin.position.x, 0.6, pin.position.z);
    });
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
      ctx.fillStyle = n.immune ? '#ffee66' : '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 4;
      const text = n.immune ? '0!' : String(n.value);
      ctx.strokeText(text, 64, 42); ctx.fillText(text, 64, 42);
      spr.material.map.needsUpdate = true; spr.material.opacity = 1 - n.age / n.life;
    });
    const active = state.crew[state.activeCrewId];
    const focus = new THREE.Vector3((active.position.x + a.corePosition.x) * 0.5, 1.2, (active.position.z + a.corePosition.z) * 0.5);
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
    render: (s) => { sync(s); renderer.render(scene, camera); },
    triggerHitShake: (a = 0.25) => { camState.shake = Math.max(camState.shake, a); },
    domElement: renderer.domElement,
  };
}

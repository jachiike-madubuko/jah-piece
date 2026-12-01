import React, { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  useGameStore,
  getActiveCrewMember,
  getCurrentBountyTier,
  computeCrewShipBonuses,
  NearbyInteraction,
  PlacedBuildObject,
} from '../game/store';
import { CompanionBehavior, simWorld } from '../game/simState';
import { inputController } from '../game/input';
import {
  findNearestIsland,
  getIslandDockWorldPos,
  getWaveHeight,
  getWorldTerrainHeight,
  getWorldTerrainSlope,
} from '../game/worldMath';
import { IslandChunk } from './IslandChunk';
import { PirateCharacterMesh, StylizedShipMesh } from './ProceduralModels';
import { soundFx } from '../game/audio';
import { getActiveCombatant } from '../game/combatEngine';
import {
  computeDesiredCameraYaw,
  dampAngle,
  getFighterAttackSlots,
  normalizeAngle,
} from '../game/openWorldCombat';

/** Detect software WebGL (SwiftShader/llvmpipe) to pace frames cleanly without starving headless Chromium */
const isSoftwareGl: boolean = (() => {
  if (typeof document === 'undefined') return false;
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
})();

// Pre-allocated scratch math helpers (zero GC inside render loop)
const _camTarget = new THREE.Vector3();
const _camDesired = new THREE.Vector3();
const _sunColor = new THREE.Color();
const _skyColor = new THREE.Color();

/** Configures RoomEnvironment PBR reflections + software-WebGL afterDraw pacer */
function StudioEnvironmentAndPacer() {
  const { gl, scene, invalidate } = useThree();

  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    pmrem.dispose();

    return () => {
      envRT.dispose();
    };
  }, [gl, scene]);

  // On software WebGL (frameloop="demand"), pace frames using gl.fenceSync + 80ms rest
  useEffect(() => {
    if (!isSoftwareGl) return;
    let alive = true;
    let timerId = 0;

    const scheduleNext = () => {
      if (!alive) return;
      const ctx = gl.getContext() as WebGL2RenderingContext;
      if (ctx && typeof ctx.fenceSync === 'function') {
        const sync = ctx.fenceSync(ctx.SYNC_GPU_COMMANDS_COMPLETE, 0);
        ctx.flush();
        const poll = () => {
          if (!alive) {
            if (sync) ctx.deleteSync(sync);
            return;
          }
          const st = sync ? ctx.getSyncParameter(sync, ctx.SYNC_STATUS) : ctx.SIGNALED;
          if (st === ctx.UNSIGNALED) {
            timerId = window.setTimeout(poll, 8);
          } else {
            if (sync) ctx.deleteSync(sync);
            timerId = window.setTimeout(() => {
              if (!alive) return;
              invalidate();
              scheduleNext();
            }, 85);
          }
        };
        timerId = window.setTimeout(poll, 8);
      } else {
        timerId = window.setTimeout(() => {
          if (!alive) return;
          invalidate();
          scheduleNext();
        }, 120);
      }
    };

    invalidate();
    scheduleNext();
    return () => {
      alive = false;
      window.clearTimeout(timerId);
    };
  }, [gl, invalidate]);

  return null;
}

/** Animated low-poly sunlit ocean plane with vertex swell and crisp specular highlights */
function OceanSurface() {
  const meshRef = useRef<THREE.Mesh>(null);
  const weather = useGameStore((s) => s.weather);

  const geo = useMemo(() => {
    const g = new THREE.PlaneGeometry(760, 760, 48, 48);
    g.rotateX(-Math.PI / 2);
    return g;
  }, []);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    simWorld.elapsedTime += dt;
    if (!meshRef.current) return;
    // Keep ocean centered near player/ship
    meshRef.current.position.x = Math.round(simWorld.playerPos.x / 20) * 20;
    meshRef.current.position.z = Math.round(simWorld.playerPos.z / 20) * 20;

    // Subtle vertex wave motion (cheap 48x48 grid)
    const pos = geo.attributes.position;
    const wf = weather === 'squall' ? 1.7 : weather === 'breezy' ? 1.25 : 0.9;
    const t = simWorld.elapsedTime;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i) + meshRef.current.position.x;
      const vz = pos.getZ(i) + meshRef.current.position.z;
      pos.setY(i, getWaveHeight(vx, vz, t, wf));
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
  });

  const waterColor =
    weather === 'squall' ? '#174d68' : weather === 'fog' ? '#256c82' : '#1b7fa3';

  return (
    <mesh ref={meshRef} geometry={geo} receiveShadow position={[0, 0, 0]}>
      <meshStandardMaterial
        color={waterColor}
        roughness={0.22}
        metalness={0.18}
        flatShading
      />
    </mesh>
  );
}

/** Dynamic Day/Night Sky, Sun Key Light, Cool Hemisphere Fill, Fog & Weather Rain */
function AtmosphereRig() {
  const { scene } = useThree();
  const dirLightRef = useRef<THREE.DirectionalLight>(null);
  const hemiRef = useRef<THREE.HemisphereLight>(null);
  const rainRef = useRef<THREE.Points>(null);

  const weather = useGameStore((s) => s.weather);
  const timeOfDay = useGameStore((s) => s.timeOfDay);

  const rainGeo = useMemo(() => {
    const count = 420;
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      arr[i * 3] = (Math.random() - 0.5) * 70;
      arr[i * 3 + 1] = Math.random() * 28;
      arr[i * 3 + 2] = (Math.random() - 0.5) * 70;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    return g;
  }, []);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const hour = useGameStore.getState().timeOfDay;
    const w = useGameStore.getState().weather;

    // Sun arc from 6:00 sunrise -> 12:00 noon -> 18:00 sunset
    const sunAngle = ((hour - 6) / 24) * Math.PI * 2;
    const sunElev = Math.sin(sunAngle);
    const isNight = sunElev < -0.05;
    const isSunset = Math.abs(sunElev) < 0.25 && !isNight;

    if (dirLightRef.current) {
      const cx = simWorld.playerPos.x;
      const cz = simWorld.playerPos.z;
      dirLightRef.current.position.set(
        cx + Math.cos(sunAngle) * 85,
        Math.max(18, sunElev * 95 + 15),
        cz + 42,
      );
      dirLightRef.current.target.position.set(cx, 0, cz);
      dirLightRef.current.target.updateMatrixWorld();

      if (isNight) {
        _sunColor.set('#7fa7d8');
        dirLightRef.current.intensity = 0.72;
      } else if (isSunset) {
        _sunColor.set('#ffaa66');
        dirLightRef.current.intensity = 1.65;
      } else {
        _sunColor.set('#fff1d4');
        dirLightRef.current.intensity = w === 'squall' ? 1.15 : 2.1;
      }
      dirLightRef.current.color.copy(_sunColor);
    }

    if (hemiRef.current) {
      hemiRef.current.intensity = isNight ? 0.52 : w === 'squall' ? 0.72 : 0.92;
    }

    // Horizon-matched Sky & FogExp2
    if (isNight) _skyColor.set('#102138');
    else if (isSunset) _skyColor.set('#d9865b');
    else if (w === 'squall') _skyColor.set('#4c677a');
    else if (w === 'fog') _skyColor.set('#9ab6c2');
    else _skyColor.set('#78c0e0');

    scene.background = _skyColor;
    const fogDensity = w === 'fog' ? 0.0085 : w === 'squall' ? 0.0052 : 0.0024;
    if (!(scene.fog instanceof THREE.FogExp2)) {
      scene.fog = new THREE.FogExp2(_skyColor.getHex(), fogDensity);
    } else {
      scene.fog.color.copy(_skyColor);
      scene.fog.density = fogDensity;
    }

    // Animate squall rain particles
    if (rainRef.current && w === 'squall') {
      rainRef.current.position.set(simWorld.playerPos.x, 0, simWorld.playerPos.z);
      const pos = rainGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        let py = pos.getY(i) - 24 * dt;
        if (py < 0) py = 28;
        pos.setY(i, py);
      }
      pos.needsUpdate = true;
    }
  });

  // Trigger initial sky sync
  void timeOfDay;

  return (
    <>
      <hemisphereLight ref={hemiRef} args={['#9bd4f5', '#2c4c57', 0.9]} />
      <directionalLight
        ref={dirLightRef}
        position={[45, 75, 45]}
        intensity={2.0}
        color="#fff1d4"
        castShadow={!isSoftwareGl}
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-camera-left={-45}
        shadow-camera-right={45}
        shadow-camera-top={45}
        shadow-camera-bottom={-45}
        shadow-camera-near={5}
        shadow-camera-far={190}
        shadow-bias={-0.0005}
        shadow-normalBias={0.02}
      />
      {weather === 'squall' && (
        <points ref={rainRef} geometry={rainGeo}>
          <pointsMaterial color="#c9e4f5" size={0.18} transparent opacity={0.68} />
        </points>
      )}
    </>
  );
}

/** Physics-simulated placed buildable objects (gravity settling + raft water buoyancy) */
function PlacedStructuresLayer() {
  const placedBuilds = useGameStore((s) => s.placedBuilds);
  const islands = useGameStore((s) => s.db.islands);
  const refs = useRef<Record<string, THREE.Group | null>>({});

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const t = simWorld.elapsedTime;
    for (const obj of placedBuilds) {
      const grp = refs.current[obj.id];
      if (!grp) continue;
      const groundH = getWorldTerrainHeight(islands, obj.x, obj.z).height;
      const waterY = getWaveHeight(obj.x, obj.z, t, 1) + 0.12;
      const supportY = obj.floatsOnWater ? Math.max(groundH, waterY) : Math.max(-0.5, groundH);

      if (grp.position.y > supportY + 0.02) {
        obj.vy -= 18 * dt;
        grp.position.y = Math.max(supportY, grp.position.y + obj.vy * dt);
        obj.y = grp.position.y;
      } else {
        obj.vy = 0;
        grp.position.y = obj.floatsOnWater && groundH < waterY ? waterY : supportY;
        obj.y = grp.position.y;
      }
    }
  });

  return (
    <group>
      {placedBuilds.map((b: PlacedBuildObject) => (
        <group
          key={b.id}
          ref={(el) => {
            refs.current[b.id] = el;
          }}
          position={[b.x, b.y, b.z]}
          rotation={[0, b.rotY, 0]}
        >
          {b.blueprintId === 'ramp' && (
            <group>
              <mesh position={[0, 0.8, 0]} rotation={[-0.36, 0, 0]} castShadow receiveShadow>
                <boxGeometry args={[b.size.x, 0.24, b.size.z]} />
                <meshStandardMaterial color={b.color} roughness={0.8} />
              </mesh>
              <mesh position={[-1.2, 0.55, -1.2]} castShadow>
                <boxGeometry args={[0.28, 1.2, 0.28]} />
                <meshStandardMaterial color="#5d3a1e" roughness={0.86} />
              </mesh>
              <mesh position={[1.2, 0.55, -1.2]} castShadow>
                <boxGeometry args={[0.28, 1.2, 0.28]} />
                <meshStandardMaterial color="#5d3a1e" roughness={0.86} />
              </mesh>
            </group>
          )}
          {b.blueprintId === 'bridge' && (
            <group>
              <mesh position={[0, 0.22, 0]} castShadow receiveShadow>
                <boxGeometry args={[b.size.x, 0.26, b.size.z]} />
                <meshStandardMaterial color={b.color} roughness={0.82} />
              </mesh>
              {[-1.08, 1.08].map((rx, i) => (
                <mesh key={i} position={[rx, 0.55, 0]}>
                  <boxGeometry args={[0.14, 0.45, b.size.z]} />
                  <meshStandardMaterial color="#694322" roughness={0.85} />
                </mesh>
              ))}
            </group>
          )}
          {b.blueprintId === 'raft' && (
            <group>
              <mesh position={[0, 0.24, 0]} castShadow receiveShadow>
                <boxGeometry args={[b.size.x, 0.34, b.size.z]} />
                <meshStandardMaterial color={b.color} roughness={0.82} />
              </mesh>
              <mesh position={[0, 1.65, 0]} castShadow>
                <cylinderGeometry args={[0.08, 0.1, 2.8, 8]} />
                <meshStandardMaterial color="#613d20" roughness={0.8} />
              </mesh>
              <mesh position={[0, 2.1, 0.35]}>
                <boxGeometry args={[1.9, 1.5, 0.08]} />
                <meshStandardMaterial color="#f4e6cb" roughness={0.78} />
              </mesh>
            </group>
          )}
          {b.blueprintId === 'barricade' && (
            <group>
              <mesh position={[0, 0.9, 0]} castShadow receiveShadow>
                <boxGeometry args={[b.size.x, b.size.y, b.size.z]} />
                <meshStandardMaterial color={b.color} roughness={0.84} />
              </mesh>
              <mesh position={[0, 1.25, 0.44]}>
                <boxGeometry args={[b.size.x * 0.95, 0.22, 0.1]} />
                <meshStandardMaterial color="#424a54" roughness={0.32} metalness={0.85} />
              </mesh>
            </group>
          )}
          {b.blueprintId === 'trap' && (
            <group>
              <mesh position={[0, 0.12, 0]} receiveShadow>
                <boxGeometry args={[b.size.x, 0.2, b.size.z]} />
                <meshStandardMaterial color="#5e432a" roughness={0.86} />
              </mesh>
              {[-0.55, 0, 0.55].map((sx) =>
                [-0.55, 0.55].map((sz) => (
                  <mesh key={`${sx}-${sz}`} position={[sx, 0.45, sz]} castShadow>
                    <coneGeometry args={[0.16, 0.65, 6]} />
                    <meshStandardMaterial color="#8592a1" roughness={0.28} metalness={0.88} />
                  </mesh>
                )),
              )}
            </group>
          )}
          {b.blueprintId === 'tower' && (
            <group>
              {[-1.1, 1.1].map((px) =>
                [-1.1, 1.1].map((pz) => (
                  <mesh key={`${px}-${pz}`} position={[px, 1.65, pz]} castShadow>
                    <cylinderGeometry args={[0.14, 0.16, 3.3, 8]} />
                    <meshStandardMaterial color="#6e4624" roughness={0.85} />
                  </mesh>
                )),
              )}
              <mesh position={[0, 3.3, 0]} castShadow receiveShadow>
                <boxGeometry args={[b.size.x, 0.28, b.size.z]} />
                <meshStandardMaterial color={b.color} roughness={0.8} />
              </mesh>
            </group>
          )}
        </group>
      ))}
    </group>
  );
}

/** 3D Tactical Combat Arena Overlay: fighters, movement ring, cover barricades, clickable ground plane */
function TacticalCombatArenaLayer() {
  const combat = useGameStore((s) => s.combat);
  const combatSelectTarget = useGameStore((s) => s.combatSelectTarget);
  const combatMoveTo = useGameStore((s) => s.combatMoveTo);

  if (!combat) return null;
  const active = getActiveCombatant(combat);

  return (
    <group>
      {/* Clickable tactical arena floor for movement */}
      <mesh
        position={[combat.arenaCenter.x, combat.arenaCenter.y + 0.08, combat.arenaCenter.z]}
        rotation={[-Math.PI / 2, 0, 0]}
        onClick={(e) => {
          if (combat.moveMode && active.team === 'party') {
            e.stopPropagation();
            combatMoveTo(e.point.x, e.point.z);
          }
        }}
      >
        <circleGeometry args={[18, 36]} />
        <meshBasicMaterial
          color={combat.moveMode ? '#2aa89c' : '#d4a24c'}
          transparent
          opacity={combat.moveMode ? 0.18 : 0.08}
          depthWrite={false}
        />
      </mesh>

      {/* Active fighter movement range ring */}
      {active && active.hp > 0 && (
        <mesh
          position={[active.position.x, active.position.y + 0.12, active.position.z]}
          rotation={[-Math.PI / 2, 0, 0]}
        >
          <ringGeometry
            args={[Math.max(0.5, active.movementLeft - 0.18), Math.max(0.7, active.movementLeft), 36]}
          />
          <meshBasicMaterial
            color={active.team === 'party' ? '#3be3cf' : '#e85b48'}
            transparent
            opacity={0.75}
            side={THREE.DoubleSide}
          />
        </mesh>
      )}

      {/* Tactical Cover Markers */}
      {combat.coverPoints.map((cp, idx) => (
        <group key={idx} position={[cp.x, cp.y, cp.z]}>
          <mesh position={[0, 0.75, 0]} castShadow>
            <boxGeometry args={[1.6, 1.4, 0.9]} />
            <meshStandardMaterial color="#6e5a44" roughness={0.85} />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.08, 0]}>
            <ringGeometry args={[cp.radius, cp.radius + 0.18, 20]} />
            <meshBasicMaterial color="#e7be5d" transparent opacity={0.55} side={THREE.DoubleSide} />
          </mesh>
        </group>
      ))}

      {/* Combatants */}
      {combat.combatants.map((c) => {
        if (c.hp <= 0) return null;
        const isActive = active?.id === c.id;
        const isSelected = combat.selectedTargetId === c.id;
        const ringColor = isSelected
          ? '#ff4d3d'
          : isActive
            ? '#3be3cf'
            : c.team === 'party'
              ? '#e7be5d'
              : '#c84236';

        return (
          <group
            key={c.id}
            position={[c.position.x, c.position.y, c.position.z]}
            rotation={[0, c.team === 'party' ? Math.PI : 0, 0]}
            onClick={(e) => {
              e.stopPropagation();
              if (c.team === 'enemy') combatSelectTarget(c.id);
            }}
          >
            <PirateCharacterMesh
              coatColor={c.coatColor}
              accentColor={c.accentColor}
              hatStyle={c.team === 'enemy' ? 'navy' : c.role === 'captain' ? 'straw' : 'bandana'}
              highlightRingColor={ringColor}
              scale={isActive ? 1.15 : 1.05}
            />
          </group>
        );
      })}
    </group>
  );
}

/** 3D Open-World Free-Roam Combat Layer: live enemies, telegraphs, lock-on reticle, DBZ VFX bursts */
function OpenWorldFightLayer() {
  const fight = useGameStore((s) => s.openWorldFight);
  const lockOnEnabled = useGameStore((s) => s.lockOnEnabled);
  const lockedTargetId = useGameStore((s) => s.lockedTargetId);
  const setLockOnEnabled = useGameStore((s) => s.setLockOnEnabled);

  if (!fight) return null;

  return (
    <group>
      {/* Living Open-World Enemies */}
      {fight.enemies.map((e) => {
        if (e.hp <= 0) return null;
        const isLocked = lockOnEnabled && lockedTargetId === e.id;
        const isTelegraphing = e.telegraphTimer > 0;
        const ringColor = isTelegraphing
          ? '#ff3b30'
          : isLocked
            ? '#f4c96b'
            : '#c84236';

        return (
          <group
            key={e.id}
            position={[e.x, e.y, e.z]}
            rotation={[0, e.yaw, 0]}
            onClick={(ev) => {
              ev.stopPropagation();
              useGameStore.setState({
                lockOnEnabled: true,
                lockedTargetId: e.id,
                lockedTargetLabel: e.name,
              });
              void setLockOnEnabled;
            }}
          >
            <PirateCharacterMesh
              coatColor={e.hitFlashTimer > 0 ? '#fff4d6' : e.coatColor}
              accentColor={e.accentColor}
              hatStyle="navy"
              highlightRingColor={ringColor}
              scale={e.hitFlashTimer > 0 ? 1.18 : 1.08}
            />

            {/* Enemy Attack Telegraph Warning Ring (dodge window!) */}
            {isTelegraphing && (
              <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.14, 0]}>
                <ringGeometry args={[1.3, 1.85, 24]} />
                <meshBasicMaterial color="#ff3b30" transparent opacity={0.85} side={THREE.DoubleSide} />
              </mesh>
            )}

            {/* Floating Lock-On Target Diamond above locked enemy */}
            {isLocked && (
              <mesh position={[0, 2.85, 0]} rotation={[0, Math.PI / 4, 0]}>
                <octahedronGeometry args={[0.32, 0]} />
                <meshStandardMaterial
                  color="#ff5b49"
                  emissive="#ff4136"
                  emissiveIntensity={0.85}
                  roughness={0.2}
                />
              </mesh>
            )}
          </group>
        );
      })}

      {/* Expanding DBZ Slash / Energy / Team Combo / Heal / Dodge Shockwave Rings */}
      {fight.vfxPulses.map((p) => {
        const isCombo = p.kind === 'combo';
        const isFlat = p.kind === 'dodge' || p.kind === 'heal' || isCombo;
        return (
          <group key={p.id} position={[p.x, p.y, p.z]}>
            <mesh rotation={[isFlat ? -Math.PI / 2 : 0.4, 0, 0]}>
              <ringGeometry args={isCombo ? [1.1, 2.55, 28] : [0.7, 1.45, 22]} />
              <meshBasicMaterial
                color={p.color}
                transparent
                opacity={isCombo ? 0.88 : 0.78}
                side={THREE.DoubleSide}
              />
            </mesh>
            {isCombo && (
              <mesh rotation={[0.35, 0.5, 0]}>
                <ringGeometry args={[0.8, 1.9, 24]} />
                <meshBasicMaterial color="#fff3c4" transparent opacity={0.85} side={THREE.DoubleSide} />
              </mesh>
            )}
          </group>
        );
      })}
    </group>
  );
}

const DECK_STATIONS: ReadonlyArray<{ x: number; z: number; y: number }> = [
  { x: -1.35, z: -1.8, y: 1.42 },
  { x: 1.35, z: -1.8, y: 1.42 },
  { x: -1.2, z: 1.85, y: 1.42 },
  { x: 1.2, z: 1.85, y: 1.42 },
  { x: 0, z: -3.1, y: 1.52 },
  { x: -1.5, z: 0.1, y: 1.42 },
  { x: 1.5, z: 0.1, y: 1.42 },
];

/** Main 60Hz world simulation, third-person character/ship physics, live crew companions, Navy patrol AI, and damped camera rig */
function WorldSimulationController() {
  const { camera } = useThree();
  const playerRef = useRef<THREE.Group>(null);
  const shipRef = useRef<THREE.Group>(null);
  const patrolRef = useRef<THREE.Group>(null);
  const companionRefs = useRef<Record<string, THREE.Group | null>>({});
  const hudSyncAccum = useRef(0);
  const owTickAccum = useRef(0);

  const phase = useGameStore((s) => s.phase);
  const isSailing = useGameStore((s) => s.isSailing);
  const hudMode = useGameStore((s) => s.hudMode);
  const ship = useGameStore((s) => s.ship);
  const activeCrewId = useGameStore((s) => s.activeCrewId);
  const companionStatuses = useGameStore((s) => s.companionStatuses);
  const dbCrew = useGameStore((s) => s.db.crew);
  const openWorldFight = useGameStore((s) => s.openWorldFight);
  const activeFighter = useMemo(
    () => dbCrew.find((c) => c.id === activeCrewId && c.recruited) ?? dbCrew.find((c) => c.role === 'captain') ?? dbCrew[0],
    [dbCrew, activeCrewId],
  );
  const companionCrew = useMemo(
    () => dbCrew.filter((c) => c.recruited && c.id !== activeFighter.id),
    [dbCrew, activeFighter.id],
  );

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const state = useGameStore.getState();
    const islands = state.db.islands;

    // Advance day/night clock smoothly
    let nextTimeOfDay = state.timeOfDay;
    if (state.phase === 'playing' && !state.timePaused) {
      nextTimeOfDay = (state.timeOfDay + dt * 0.065) % 24;
    }

    // 1. TITLE SCREEN: Smooth atmospheric camera flyover around Windward Cay & Dawnbreaker
    if (state.phase === 'title') {
      const t = simWorld.elapsedTime * 0.16;
      const radius = 44;
      const camX = Math.sin(t) * radius;
      const camZ = 14 + Math.cos(t) * radius;
      camera.position.set(camX, 18 + Math.sin(t * 1.4) * 2.5, camZ);
      camera.lookAt(0, 4.5, 8);
      if (shipRef.current) {
        const wy = getWaveHeight(simWorld.shipPos.x, simWorld.shipPos.z, simWorld.elapsedTime, 0.85);
        shipRef.current.position.set(simWorld.shipPos.x, wy + 0.18, simWorld.shipPos.z);
        shipRef.current.rotation.set(Math.sin(simWorld.elapsedTime) * 0.03, simWorld.shipYaw, Math.cos(simWorld.elapsedTime * 0.8) * 0.035);
      }
      if (playerRef.current) {
        playerRef.current.position.set(simWorld.playerPos.x, simWorld.playerPos.y, simWorld.playerPos.z);
        playerRef.current.rotation.y = simWorld.playerYaw;
      }
      return;
    }

    // 2. TACTICAL COMBAT CAMERA: Elevated isometric BG3 framing of combat arena
    if (state.phase === 'combat' && state.combat) {
      const ac = state.combat.arenaCenter;
      const active = getActiveCombatant(state.combat);
      const focusX = active ? ac.x * 0.65 + active.position.x * 0.35 : ac.x;
      const focusZ = active ? ac.z * 0.65 + active.position.z * 0.35 : ac.z;
      _camDesired.set(focusX + 10.5, ac.y + 13.5, focusZ + 14.5);
      _camTarget.set(focusX, ac.y + 1.1, focusZ);
      const damp = 1 - Math.exp(-6 * dt);
      camera.position.lerp(_camDesired, damp);
      if (simWorld.cameraShake > 0.01) {
        camera.position.x += (Math.random() - 0.5) * simWorld.cameraShake;
        camera.position.y += (Math.random() - 0.5) * simWorld.cameraShake;
        simWorld.cameraShake *= Math.exp(-10 * dt);
      }
      camera.lookAt(_camTarget);
      return;
    }

    // 3. PAUSED / GAMEOVER: Freeze physics
    if (state.phase !== 'playing') return;

    // Sample unified input
    const inp = inputController.sampleAndConsume(dt);
    simWorld.cameraPitch = THREE.MathUtils.clamp(simWorld.cameraPitch + inp.orbitDeltaY, 0.16, 1.05);
    simWorld.cameraZoom = THREE.MathUtils.clamp(simWorld.cameraZoom + inp.zoomDelta, 7, 26);

    if (inp.interactJustPressed && !state.activePanel) {
      state.triggerNearbyInteraction();
    }

    // Instant Active Crew Swap [1]-[4] during exploration and live team battles!
    if (inp.swapCrewIndexJustPressed !== null && !state.activePanel) {
      const recruitedSquad = state.db.crew.filter((c) => c.recruited);
      const chosen = recruitedSquad[inp.swapCrewIndexJustPressed];
      if (chosen && chosen.id !== state.activeCrewId) {
        state.setActiveCrewMember(chosen.id);
      }
    }

    if (inp.combatJustPressed && !state.activePanel && !state.openWorldFight) {
      const curIsl = islands.find((i) => i.id === state.currentIslandId);
      if (curIsl?.encounterId && !state.clearedEncounters.includes(curIsl.encounterId)) {
        state.startCombatEncounter(curIsl.encounterId);
        return;
      }
    }

    // Resolve Lock-On world target coordinates when Lock-On Mode is ON
    let lockTargetPos: { x: number; z: number } | null = null;
    if (state.lockOnEnabled) {
      if (state.openWorldFight) {
        const living = state.openWorldFight.enemies.filter((e) => e.hp > 0);
        const locked =
          living.find((e) => e.id === state.lockedTargetId) ??
          living.sort(
            (a, b) =>
              Math.hypot(a.x - simWorld.playerPos.x, a.z - simWorld.playerPos.z) -
              Math.hypot(b.x - simWorld.playerPos.x, b.z - simWorld.playerPos.z),
          )[0];
        if (locked) {
          lockTargetPos = { x: locked.x, z: locked.z };
        }
      } else {
        const curIsl = islands.find((i) => i.id === state.currentIslandId);
        if (
          curIsl?.encounterId &&
          curIsl.enemySpawnOffset &&
          state.lockedTargetId === curIsl.encounterId &&
          !state.clearedEncounters.includes(curIsl.encounterId)
        ) {
          lockTargetPos = {
            x: curIsl.travelPosition.x + curIsl.enemySpawnOffset.x,
            z: curIsl.travelPosition.z + curIsl.enemySpawnOffset.z,
          };
        } else if (state.lockedTargetId === 'navy-patrol') {
          lockTargetPos = { x: simWorld.patrolPos.x, z: simWorld.patrolPos.z };
        }
      }
    }

    const bonuses = computeCrewShipBonuses(state.db);
    const weatherFactor = state.weather === 'squall' ? 1.55 : state.weather === 'breezy' ? 1.2 : 0.9;

    // 4. SAILING OR ON-FOOT THIRD-PERSON CONTROLLER
    if (state.isSailing) {
      const maxShipSpeed = state.ship.baseSpeed + (state.ship.baseSpeed * bonuses.speedPct) / 100;
      const steer = -inp.moveX;
      const throttle = -inp.moveZ;

      simWorld.shipYaw = normalizeAngle(simWorld.shipYaw + steer * 1.45 * dt - inp.orbitDeltaX * 0.7);
      if (throttle > 0.05) {
        simWorld.shipSpeed = THREE.MathUtils.lerp(simWorld.shipSpeed, maxShipSpeed * throttle, 2.2 * dt);
      } else if (throttle < -0.05) {
        simWorld.shipSpeed = THREE.MathUtils.lerp(simWorld.shipSpeed, -5.5, 3.2 * dt);
      } else {
        simWorld.shipSpeed *= Math.exp(-1.1 * dt);
      }

      const nextX = simWorld.shipPos.x + Math.sin(simWorld.shipYaw) * simWorld.shipSpeed * dt;
      const nextZ = simWorld.shipPos.z + Math.cos(simWorld.shipYaw) * simWorld.shipSpeed * dt;

      // Simple coastline collision: keep ship in navigable water (terrain height < 0.25)
      const terrainAtNext = getWorldTerrainHeight(islands, nextX, nextZ).height;
      if (terrainAtNext < 0.25) {
        simWorld.shipPos.x = THREE.MathUtils.clamp(nextX, -240, 240);
        simWorld.shipPos.z = THREE.MathUtils.clamp(nextZ, -280, 120);
      } else {
        simWorld.shipSpeed *= -0.25;
      }

      const waveY = getWaveHeight(simWorld.shipPos.x, simWorld.shipPos.z, simWorld.elapsedTime, weatherFactor);
      simWorld.shipPos.y = waveY + 0.16;
      simWorld.shipPitch = Math.sin(simWorld.elapsedTime * 1.8) * 0.045 * weatherFactor;
      simWorld.shipRoll = -steer * 0.1 + Math.cos(simWorld.elapsedTime * 1.4) * 0.04 * weatherFactor;

      simWorld.playerPos.x = simWorld.shipPos.x;
      simWorld.playerPos.y = simWorld.shipPos.y + 1.5;
      simWorld.playerPos.z = simWorld.shipPos.z;
      simWorld.playerYaw = simWorld.shipYaw;
      simWorld.playerMode = 'sail';
      simWorld.staminaLive = Math.min(simWorld.maxStaminaLive, simWorld.staminaLive + 22 * dt);
    } else {
      // ON-FOOT THIRD-PERSON MOVEMENT (Walk, Run, Jump, Climb, Glide, Swim + Dodge Dash)
      if (inp.jumpJustPressed) {
        simWorld.jumpBufferTimer = 0.14;
      } else {
        simWorld.jumpBufferTimer = Math.max(0, simWorld.jumpBufferTimer - dt);
      }

      const moveMag = Math.hypot(inp.moveX, inp.moveZ);
      const terrainHere = getWorldTerrainHeight(islands, simWorld.playerPos.x, simWorld.playerPos.z).height;
      const waterHere = getWaveHeight(simWorld.playerPos.x, simWorld.playerPos.z, simWorld.elapsedTime, weatherFactor);
      const inWater = simWorld.playerPos.y <= waterHere + 0.15 && terrainHere < waterHere - 0.35;

      let wishX = 0;
      let wishZ = 0;

      if (lockTargetPos) {
        // LOCK-ON MODE: Character & camera stay aimed at the locked enemy while WASD advances/strafes around them!
        const dx = lockTargetPos.x - simWorld.playerPos.x;
        const dz = lockTargetPos.z - simWorld.playerPos.z;
        if (dx * dx + dz * dz > 0.04) {
          const toEnemyYaw = Math.atan2(dx, dz);
          simWorld.playerYaw = dampAngle(simWorld.playerYaw, toEnemyYaw, 14, dt);
        }
        const fwdX = Math.sin(simWorld.playerYaw);
        const fwdZ = Math.cos(simWorld.playerYaw);
        // Right vector when facing (fwdX, fwdZ) in Y-up RH coords is (-fwdZ, fwdX)
        const rightX = -fwdZ;
        const rightZ = fwdX;
        const forwardInput = -inp.moveZ; // W = +1 toward enemy, S = -1 retreat
        const strafeInput = inp.moveX; // D = +1 right strafe, A = -1 left strafe
        wishX = fwdX * forwardInput + rightX * strafeInput;
        wishZ = fwdZ * forwardInput + rightZ * strafeInput;
      } else {
        // CHARACTER-FOLLOW CAMERA MODE (Default):
        // Turning via A/D or mouse drag rotates the character directly, and the camera always follows behind!
        if (Math.abs(inp.orbitDeltaX) > 0.0001) {
          simWorld.playerYaw = normalizeAngle(simWorld.playerYaw - inp.orbitDeltaX);
        }
        if (Math.abs(inp.moveX) > 0.05) {
          const turnRate = inp.sprint ? 2.85 : 2.35;
          simWorld.playerYaw = normalizeAngle(simWorld.playerYaw - inp.moveX * turnRate * dt);
        }
        const fwdX = Math.sin(simWorld.playerYaw);
        const fwdZ = Math.cos(simWorld.playerYaw);
        // W moves forward along character heading; S backs up along character heading
        const throttle = -inp.moveZ;
        const moveFactor = throttle >= 0 ? throttle : throttle * 0.65;
        wishX = fwdX * moveFactor;
        wishZ = fwdZ * moveFactor;
      }

      // Open-World Free-Roam Team Combat Hotkeys (J Strike, K Power 1, L Power 2, I Team Combo, U/Ctrl Dodge)
      if (state.openWorldFight && !state.activePanel) {
        const actor = getActiveCrewMember(state.db, state.activeCrewId);
        const slots = getFighterAttackSlots(actor, state.db.powers, state.db.weapons);
        if (inp.dodgeJustPressed) {
          state.openWorldDodge(wishX, wishZ);
        }
        if (inp.attackJustPressed) {
          state.openWorldAttack();
        }
        if (inp.power1JustPressed && slots.kPower) {
          state.openWorldAttack(slots.kPower.id);
        }
        if (inp.power2JustPressed && slots.lPower) {
          state.openWorldAttack(slots.lPower.id);
        }
        if (inp.teamComboJustPressed) {
          state.openWorldTeamCombo();
        }
      }

      const slope = getWorldTerrainSlope(islands, simWorld.playerPos.x, simWorld.playerPos.z);
      const isClimbing = !inWater && simWorld.playerGrounded && slope > 0.72 && moveMag > 0.1 && simWorld.staminaLive > 4;

      if (simWorld.dodgeDashTimer > 0) {
        // High-speed DBZ Vanish/Dash Burst
        simWorld.dodgeDashTimer = Math.max(0, simWorld.dodgeDashTimer - dt);
        const nextX = simWorld.playerPos.x + simWorld.dodgeDirX * simWorld.dodgeDashSpeed * dt;
        const nextZ = simWorld.playerPos.z + simWorld.dodgeDirZ * simWorld.dodgeDashSpeed * dt;
        const nextH = getWorldTerrainHeight(islands, nextX, nextZ).height;
        if (nextH > -0.2) {
          simWorld.playerPos.x = nextX;
          simWorld.playerPos.z = nextZ;
          simWorld.playerPos.y = Math.max(0.3, nextH);
        }
        simWorld.playerMode = 'run';
      } else if (inWater) {
        simWorld.playerMode = 'swim';
        const swimSpeed = 5.4;
        simWorld.playerPos.x += wishX * swimSpeed * dt;
        simWorld.playerPos.z += wishZ * swimSpeed * dt;
        simWorld.playerPos.y = THREE.MathUtils.lerp(simWorld.playerPos.y, waterHere - 0.15, 8 * dt);
        simWorld.playerVel.y = 0;
        simWorld.playerGrounded = false;
        if (moveMag > 0.1) simWorld.staminaLive = Math.max(5, simWorld.staminaLive - 7 * dt);
      } else {
        const wantsRun = inp.sprint && Math.hypot(wishX, wishZ) > 0.1 && simWorld.staminaLive > 4;
        const speed = isClimbing
          ? 4.2
          : simWorld.playerMode === 'glide'
            ? 10.2
            : wantsRun
              ? 11.4
              : 7.0;

        const nextX = simWorld.playerPos.x + wishX * speed * dt;
        const nextZ = simWorld.playerPos.z + wishZ * speed * dt;
        const nextTerrainH = getWorldTerrainHeight(islands, nextX, nextZ).height;

        // Check if standing atop a built physics structure (ramp/bridge/tower)
        let buildSupportY = -99;
        for (const b of state.placedBuilds) {
          if (
            Math.abs(nextX - b.x) <= b.size.x * 0.55 &&
            Math.abs(nextZ - b.z) <= b.size.z * 0.55
          ) {
            const topY = b.y + b.size.y * 0.85;
            if (simWorld.playerPos.y >= topY - 1.4) {
              buildSupportY = Math.max(buildSupportY, topY);
            }
          }
        }

        const floorY = Math.max(nextTerrainH, buildSupportY);

        simWorld.playerPos.x = nextX;
        simWorld.playerPos.z = nextZ;
        simWorld.walkDistance += Math.hypot(wishX, wishZ) * speed * dt;

        // Coyote time
        if (simWorld.playerGrounded) {
          simWorld.coyoteTimer = 0.11;
        } else {
          simWorld.coyoteTimer = Math.max(0, simWorld.coyoteTimer - dt);
        }

        // Jump OR mid-air Glide toggle (Zelda TotK feel!)
        if (simWorld.jumpBufferTimer > 0 && simWorld.coyoteTimer > 0) {
          simWorld.playerVel.y = 9.2;
          simWorld.playerGrounded = false;
          simWorld.coyoteTimer = 0;
          simWorld.jumpBufferTimer = 0;
          simWorld.playerMode = 'jump';
          soundFx.playJump();
        } else if (
          !simWorld.playerGrounded &&
          inp.jumpJustPressed &&
          simWorld.playerPos.y > floorY + 1.1 &&
          simWorld.staminaLive > 6
        ) {
          simWorld.playerMode = simWorld.playerMode === 'glide' ? 'jump' : 'glide';
          soundFx.playJump();
        }

        // Gravity / Glide descent
        if (!simWorld.playerGrounded) {
          if (simWorld.playerMode === 'glide' && simWorld.staminaLive > 2) {
            simWorld.playerVel.y = Math.max(-2.1, simWorld.playerVel.y - 6.5 * dt);
            simWorld.staminaLive = Math.max(0, simWorld.staminaLive - 10 * dt);
          } else {
            if (simWorld.playerMode === 'glide') simWorld.playerMode = 'jump';
            simWorld.playerVel.y -= 24 * dt;
          }
        }

        simWorld.playerPos.y += simWorld.playerVel.y * dt;

        if (simWorld.playerPos.y <= floorY + 0.04 && floorY > waterHere - 0.3) {
          simWorld.playerPos.y = floorY;
          simWorld.playerVel.y = 0;
          simWorld.playerGrounded = true;
          simWorld.playerMode = isClimbing ? 'climb' : wantsRun ? 'run' : 'walk';
        } else if (simWorld.playerPos.y > floorY + 0.15) {
          simWorld.playerGrounded = false;
          if (simWorld.playerMode !== 'glide') simWorld.playerMode = 'jump';
        }

        // Stamina consumption / regen
        if (wantsRun || isClimbing) {
          simWorld.staminaLive = Math.max(0, simWorld.staminaLive - (isClimbing ? 14 : 11) * dt);
        } else if (simWorld.playerMode !== 'glide') {
          simWorld.staminaLive = Math.min(simWorld.maxStaminaLive, simWorld.staminaLive + 24 * dt);
        }
      }
    }

    // 4A. LIVE 3D CREW COMPANION SIMULATION (Roam near player, Auto-Gather nodes, Sail on Deck, Fight Live)
    const latestState = useGameStore.getState();
    const recruitedAllies = latestState.db.crew.filter(
      (c) => c.recruited && c.id !== latestState.activeCrewId,
    );
    delete simWorld.companions[latestState.activeCrewId];

    const nearestIslandForComp = findNearestIsland(
      islands,
      simWorld.playerPos.x,
      simWorld.playerPos.z,
    ).island;
    const claimedNodes = new Set<string>();
    for (const ally of recruitedAllies) {
      const existing = simWorld.companions[ally.id];
      if (existing?.gatherTargetNodeId) {
        claimedNodes.add(existing.gatherTargetNodeId);
      }
    }

    const livingEnemies = latestState.openWorldFight
      ? latestState.openWorldFight.enemies.filter((e) => e.hp > 0)
      : [];

    recruitedAllies.forEach((ally, idx) => {
      let comp = simWorld.companions[ally.id];
      if (!comp) {
        const angle = simWorld.playerYaw + Math.PI + (idx % 2 === 0 ? 0.85 : -0.85);
        const sx = simWorld.playerPos.x + Math.sin(angle) * (3.2 + idx * 0.9);
        const sz = simWorld.playerPos.z + Math.cos(angle) * (3.2 + idx * 0.9);
        const sy = Math.max(0.35, getWorldTerrainHeight(islands, sx, sz).height);
        comp = {
          crewId: ally.id,
          x: sx,
          y: sy,
          z: sz,
          yaw: simWorld.playerYaw,
          walkDistance: 0,
          behavior: latestState.isSailing ? 'deck' : 'roam',
          wanderAngle: angle,
          wanderTimer: 2.0 + idx * 0.6,
          gatherTargetNodeId: null,
          gatherTimer: 0,
          attackCooldown: 1.0 + idx * 0.35,
          hitFlashTimer: 0,
          lungeTimer: 0,
        };
        simWorld.companions[ally.id] = comp;
      }

      comp.hitFlashTimer = Math.max(0, comp.hitFlashTimer - dt);
      comp.lungeTimer = Math.max(0, comp.lungeTimer - dt);

      if (ally.stats.hp <= 0) {
        comp.behavior = 'ko';
        comp.gatherTargetNodeId = null;
      } else if (latestState.isSailing) {
        comp.behavior = 'deck';
        comp.gatherTargetNodeId = null;
        const station = DECK_STATIONS[idx % DECK_STATIONS.length];
        const sinY = Math.sin(simWorld.shipYaw);
        const cosY = Math.cos(simWorld.shipYaw);
        comp.x = simWorld.shipPos.x + cosY * station.x + sinY * station.z;
        comp.z = simWorld.shipPos.z - sinY * station.x + cosY * station.z;
        comp.y = simWorld.shipPos.y + station.y;
        comp.yaw = simWorld.shipYaw;
      } else if (latestState.openWorldFight && !latestState.activePanel && livingEnemies.length > 0) {
        comp.behavior = 'combat';
        comp.gatherTargetNodeId = null;
        comp.attackCooldown = Math.max(0, comp.attackCooldown - dt);

        const targetEnemy =
          livingEnemies.find((e) => e.id === latestState.lockedTargetId) ??
          livingEnemies.reduce((best, cur) => {
            const db = Math.hypot(best.x - comp.x, best.z - comp.z);
            const dc = Math.hypot(cur.x - comp.x, cur.z - comp.z);
            return dc < db ? cur : best;
          }, livingEnemies[0]);

        const dx = targetEnemy.x - comp.x;
        const dz = targetEnemy.z - comp.z;
        const dist = Math.hypot(dx, dz) || 0.01;
        const desiredDist = ally.role === 'sniper' || ally.role === 'navigator' ? 7.2 : 2.35;
        const moveSpd = Math.max(4.6, (ally.stats.speed / 12) * 5.2);

        let vx = 0;
        let vz = 0;
        if (dist > desiredDist + 0.45) {
          vx = (dx / dist) * moveSpd;
          vz = (dz / dist) * moveSpd;
        } else if ((ally.role === 'sniper' || ally.role === 'navigator') && dist < 4.6) {
          vx = -(dx / dist) * moveSpd * 0.65;
          vz = -(dz / dist) * moveSpd * 0.65;
        }

        // Light squad separation so companions flank smoothly instead of overlapping
        for (const other of recruitedAllies) {
          if (other.id === ally.id) continue;
          const oc = simWorld.companions[other.id];
          if (!oc) continue;
          const sx = comp.x - oc.x;
          const sz = comp.z - oc.z;
          const sd = Math.hypot(sx, sz);
          if (sd > 0.01 && sd < 2.2) {
            vx += (sx / sd) * 2.4;
            vz += (sz / sd) * 2.4;
          }
        }

        const nx = comp.x + vx * dt;
        const nz = comp.z + vz * dt;
        const nh = getWorldTerrainHeight(islands, nx, nz).height;
        if (nh > 0.15) {
          comp.x = nx;
          comp.z = nz;
          comp.y = nh;
          comp.walkDistance += Math.hypot(vx, vz) * dt;
        }
        comp.yaw = dampAngle(comp.yaw, Math.atan2(dx, dz), 12, dt);
      } else {
        // ISLAND EXPLORATION: Auto-Gather nearby resource nodes OR roam naturally around player!
        const distToPlayer = Math.hypot(simWorld.playerPos.x - comp.x, simWorld.playerPos.z - comp.z);
        if (distToPlayer > 32) {
          const fallbackAngle = simWorld.playerYaw + Math.PI + (idx % 2 === 0 ? 0.7 : -0.7);
          const rx = simWorld.playerPos.x + Math.sin(fallbackAngle) * 3.8;
          const rz = simWorld.playerPos.z + Math.cos(fallbackAngle) * 3.8;
          comp.x = rx;
          comp.z = rz;
          comp.y = Math.max(0.35, getWorldTerrainHeight(islands, rx, rz).height);
          comp.gatherTargetNodeId = null;
          comp.gatherTimer = 0;
        }

        // Validate or find an ungathered nearby resource node on current island
        let targetNode = comp.gatherTargetNodeId
          ? nearestIslandForComp.resources.find(
              (r) => r.id === comp.gatherTargetNodeId && !latestState.gatheredNodes.includes(r.id),
            )
          : undefined;

        if (!targetNode && !latestState.activePanel) {
          let bestDist = Infinity;
          for (const res of nearestIslandForComp.resources) {
            if (latestState.gatheredNodes.includes(res.id) || claimedNodes.has(res.id)) continue;
            const rx = nearestIslandForComp.travelPosition.x + res.offsetX;
            const rz = nearestIslandForComp.travelPosition.z + res.offsetZ;
            const dPlayer = Math.hypot(simWorld.playerPos.x - rx, simWorld.playerPos.z - rz);
            const dComp = Math.hypot(comp.x - rx, comp.z - rz);
            if ((dPlayer <= 16.5 || dComp <= 14.5) && dComp < bestDist) {
              bestDist = dComp;
              targetNode = res;
            }
          }
          if (targetNode) {
            comp.gatherTargetNodeId = targetNode.id;
            comp.gatherTimer = 0;
            claimedNodes.add(targetNode.id);
          }
        }

        if (targetNode) {
          comp.behavior = 'gather';
          const rx = nearestIslandForComp.travelPosition.x + targetNode.offsetX;
          const rz = nearestIslandForComp.travelPosition.z + targetNode.offsetZ;
          const dx = rx - comp.x;
          const dz = rz - comp.z;
          const d = Math.hypot(dx, dz);
          if (d > 1.75) {
            const spd = 6.0;
            const step = Math.min(d - 1.5, spd * dt);
            const nx = comp.x + (dx / d) * step;
            const nz = comp.z + (dz / d) * step;
            const nh = getWorldTerrainHeight(islands, nx, nz).height;
            comp.x = nx;
            comp.z = nz;
            comp.y = Math.max(0.3, nh);
            comp.yaw = dampAngle(comp.yaw, Math.atan2(dx, dz), 10, dt);
            comp.walkDistance += step;
          } else {
            comp.yaw = dampAngle(comp.yaw, Math.atan2(dx, dz), 10, dt);
            comp.gatherTimer += dt;
            if (comp.gatherTimer >= 0.7) {
              latestState.gatherResourceNode(nearestIslandForComp.id, targetNode.id, ally.name);
              comp.gatherTargetNodeId = null;
              comp.gatherTimer = 0;
              comp.lungeTimer = 0.25;
            }
          }
        } else {
          comp.behavior = 'roam';
          comp.gatherTargetNodeId = null;
          comp.wanderTimer -= dt;
          if (comp.wanderTimer <= 0) {
            comp.wanderAngle =
              simWorld.playerYaw +
              Math.PI +
              ((idx - 0.5) * 1.15) +
              (Math.sin(simWorld.elapsedTime * 1.7 + idx * 2.1) * 1.1);
            comp.wanderTimer = 2.6 + (idx % 3) * 0.9;
          }
          const orbitR = 3.8 + (idx % 3) * 1.65;
          const goalX = simWorld.playerPos.x + Math.sin(comp.wanderAngle) * orbitR;
          const goalZ = simWorld.playerPos.z + Math.cos(comp.wanderAngle) * orbitR;
          const dx = goalX - comp.x;
          const dz = goalZ - comp.z;
          const d = Math.hypot(dx, dz);
          if (d > 0.75) {
            const spd = distToPlayer > 10 ? 7.8 : 4.5;
            const step = Math.min(d, spd * dt);
            const nx = comp.x + (dx / d) * step;
            const nz = comp.z + (dz / d) * step;
            const nh = getWorldTerrainHeight(islands, nx, nz).height;
            if (nh > 0.22) {
              comp.x = nx;
              comp.z = nz;
              comp.y = nh;
              comp.walkDistance += step;
            } else {
              comp.wanderTimer = 0;
            }
            comp.yaw = dampAngle(comp.yaw, Math.atan2(dx, dz), 9, dt);
          }
        }
      }

      // Apply 60Hz transform directly to the companion's 3D group
      const grp = companionRefs.current[ally.id];
      if (grp) {
        const bob =
          comp.behavior === 'roam' || comp.behavior === 'gather' || comp.behavior === 'combat'
            ? Math.abs(Math.sin(comp.walkDistance * 2.2)) * 0.1
            : 0;
        const lungePop = comp.lungeTimer > 0 ? 0.32 : 0;
        grp.position.set(comp.x, comp.y + bob + lungePop, comp.z);
        grp.rotation.set(comp.behavior === 'ko' ? 1.35 : 0, comp.yaw, 0);
      }
    });

    // 4B. OPEN-WORLD FREE-ROAM TEAM COMBAT SIMULATION (~10Hz state sync: multi-target Enemy AI + AI Ally attacks)
    if (latestState.openWorldFight && !latestState.activePanel) {
      owTickAccum.current += dt;
      if (owTickAccum.current >= 0.1) {
        const stepDt = Math.min(0.2, owTickAccum.current);
        owTickAccum.current = 0;
        const triggeredAttacks: Array<{ enemyId: string; targetCrewId: string }> = [];
        const triggeredAllyIds: string[] = [];

        // Build standing squad targets for enemies (Active Fighter + Standing Companions)
        const activeFighterNow = getActiveCrewMember(latestState.db, latestState.activeCrewId);
        const squadTargets: Array<{ id: string; x: number; z: number }> = [];
        if (activeFighterNow.stats.hp > 0) {
          squadTargets.push({
            id: activeFighterNow.id,
            x: simWorld.playerPos.x,
            z: simWorld.playerPos.z,
          });
        }
        for (const ally of recruitedAllies) {
          if (ally.stats.hp <= 0) continue;
          const comp = simWorld.companions[ally.id];
          if (comp) {
            squadTargets.push({ id: ally.id, x: comp.x, z: comp.z });
          }
        }

        // Trigger ready autonomous AI Crew Companion attacks / heals
        for (const ally of recruitedAllies) {
          if (ally.stats.hp <= 0) continue;
          const comp = simWorld.companions[ally.id];
          if (!comp || comp.attackCooldown > 0) continue;
          const isSupport = ally.role === 'doctor' || ally.role === 'cook' || ally.role === 'musician';
          const needsHeal =
            isSupport &&
            latestState.db.crew.some(
              (m) => m.recruited && m.stats.hp > 0 && m.stats.hp < m.stats.maxHp * 0.72,
            );
          const allyRange = ally.role === 'sniper' || ally.role === 'navigator' ? 13.5 : 4.2;
          const enemyInRange = livingEnemies.some(
            (e) => Math.hypot(e.x - comp.x, e.z - comp.z) <= allyRange,
          );
          if (needsHeal || enemyInRange) {
            triggeredAllyIds.push(ally.id);
            comp.attackCooldown = Math.max(1.85, 3.15 - ally.stats.speed * 0.06);
          }
        }

        const updatedEnemies = latestState.openWorldFight.enemies.map((e) => {
          if (e.hp <= 0) return e;
          const isStunned = e.statuses.some((s) => s.id === 'stunned');
          const target =
            squadTargets.length > 0
              ? squadTargets.reduce((best, cur) => {
                  const db = Math.hypot(best.x - e.x, best.z - e.z);
                  const dc = Math.hypot(cur.x - e.x, cur.z - e.z);
                  return dc < db ? cur : best;
                }, squadTargets[0])
              : { id: latestState.activeCrewId, x: simWorld.playerPos.x, z: simWorld.playerPos.z };

          const dx = target.x - e.x;
          const dz = target.z - e.z;
          const dist = Math.hypot(dx, dz) || 0.01;
          const yawToTarget = Math.atan2(dx, dz);

          let nx = e.x;
          let nz = e.z;
          let attackCooldown = Math.max(0, e.attackCooldown - stepDt);
          let telegraphTimer = e.telegraphTimer;

          if (!isStunned) {
            const desiredDist = e.archetype === 'ranged' ? 8.0 : Math.max(2.1, e.attackRange * 0.8);
            const moveSpeed = Math.max(2.2, (e.speed / 12) * 3.8);

            if (telegraphTimer > 0) {
              telegraphTimer = Math.max(0, telegraphTimer - stepDt);
              if (telegraphTimer === 0) {
                if (dist <= e.attackRange + 2.4) {
                  triggeredAttacks.push({ enemyId: e.id, targetCrewId: target.id });
                }
                attackCooldown = Math.max(1.8, 3.3 - e.speed * 0.06);
              }
            } else {
              if (dist > desiredDist + 0.5) {
                const step = Math.min(dist - desiredDist, moveSpeed * stepDt);
                nx += (dx / dist) * step;
                nz += (dz / dist) * step;
              } else if (e.archetype === 'ranged' && dist < 5.0) {
                nx -= (dx / dist) * moveSpeed * 0.6 * stepDt;
                nz -= (dz / dist) * moveSpeed * 0.6 * stepDt;
              }

              // Start visible telegraph windup when in range & cooldown ready!
              if (dist <= e.attackRange + 1.4 && attackCooldown <= 0) {
                telegraphTimer = 0.7;
              }
            }
          }

          const ny = Math.max(0.35, getWorldTerrainHeight(islands, nx, nz).height);
          return {
            ...e,
            x: nx,
            y: ny,
            z: nz,
            yaw: yawToTarget,
            attackCooldown,
            telegraphTimer,
          };
        });

        latestState.openWorldStepSimulation(stepDt, updatedEnemies, triggeredAttacks, triggeredAllyIds);
      }
    }

    // 5. NAVY PATROL CUTTER AI (Cruises between Windward Cay & Saltspire; chases player at higher bounty)
    const tier = getCurrentBountyTier(state.db, state.bounty);
    const distToShip = Math.hypot(simWorld.patrolPos.x - simWorld.shipPos.x, simWorld.patrolPos.z - simWorld.shipPos.z);
    if (state.isSailing && distToShip < tier.patrolAggroRadius) {
      simWorld.patrolChasing = true;
      const dx = simWorld.shipPos.x - simWorld.patrolPos.x;
      const dz = simWorld.shipPos.z - simWorld.patrolPos.z;
      simWorld.patrolYaw = Math.atan2(dx, dz);
      const chaseSpeed = 8.2 * tier.patrolSpeedMultiplier;
      simWorld.patrolPos.x += Math.sin(simWorld.patrolYaw) * chaseSpeed * dt;
      simWorld.patrolPos.z += Math.cos(simWorld.patrolYaw) * chaseSpeed * dt;
      if (distToShip < 6.8 && !state.clearedEncounters.includes('enc-navy-patrol-sea')) {
        state.startCombatEncounter('enc-navy-patrol-sea');
        return;
      }
    } else {
      simWorld.patrolChasing = false;
      simWorld.patrolPhase += dt * 0.22;
      const targetX = 58 + Math.cos(simWorld.patrolPhase) * 28;
      const targetZ = -34 + Math.sin(simWorld.patrolPhase) * 24;
      simWorld.patrolYaw = Math.atan2(targetX - simWorld.patrolPos.x, targetZ - simWorld.patrolPos.z);
      simWorld.patrolPos.x = THREE.MathUtils.lerp(simWorld.patrolPos.x, targetX, dt * 1.4);
      simWorld.patrolPos.z = THREE.MathUtils.lerp(simWorld.patrolPos.z, targetZ, dt * 1.4);
    }
    simWorld.patrolPos.y = getWaveHeight(simWorld.patrolPos.x, simWorld.patrolPos.z, simWorld.elapsedTime, weatherFactor) + 0.16;

    // 6. UPDATE 3D ACTOR MESH TRANSFORMS
    if (playerRef.current) {
      playerRef.current.visible = !state.isSailing;
      const bob =
        simWorld.playerGrounded && simWorld.playerMode !== 'sail' && simWorld.dodgeDashTimer <= 0
          ? Math.abs(Math.sin(simWorld.walkDistance * 2.2)) * 0.11
          : 0;
      playerRef.current.position.set(simWorld.playerPos.x, simWorld.playerPos.y + bob, simWorld.playerPos.z);
      playerRef.current.rotation.y = simWorld.playerYaw;
    }

    if (shipRef.current) {
      const waveY = getWaveHeight(simWorld.shipPos.x, simWorld.shipPos.z, simWorld.elapsedTime, weatherFactor);
      shipRef.current.position.set(simWorld.shipPos.x, waveY + 0.16, simWorld.shipPos.z);
      shipRef.current.rotation.set(simWorld.shipPitch, simWorld.shipYaw, simWorld.shipRoll);
    }

    if (patrolRef.current) {
      patrolRef.current.position.set(simWorld.patrolPos.x, simWorld.patrolPos.y, simWorld.patrolPos.z);
      patrolRef.current.rotation.set(
        Math.sin(simWorld.elapsedTime * 1.5) * 0.03,
        simWorld.patrolYaw,
        Math.cos(simWorld.elapsedTime * 1.2) * 0.03,
      );
    }

    // 7. CHARACTER-FOLLOWING & LOCK-ON DAMPED THIRD-PERSON CAMERA
    const desiredCamYaw = state.isSailing
      ? normalizeAngle(simWorld.shipYaw + Math.PI)
      : computeDesiredCameraYaw(simWorld.playerYaw, simWorld.playerPos, lockTargetPos);
    simWorld.cameraYaw = dampAngle(simWorld.cameraYaw, desiredCamYaw, state.isSailing ? 6.5 : 10.5, dt);

    const focusX = state.isSailing ? simWorld.shipPos.x : simWorld.playerPos.x;
    const focusY = state.isSailing ? simWorld.shipPos.y + 3.2 : simWorld.playerPos.y + 1.85;
    const focusZ = state.isSailing ? simWorld.shipPos.z : simWorld.playerPos.z;
    const zoom = state.isSailing ? simWorld.cameraZoom + 6.5 : simWorld.cameraZoom;

    const horizDist = Math.cos(simWorld.cameraPitch) * zoom;
    const vertDist = Math.sin(simWorld.cameraPitch) * zoom;
    const desiredCamX = focusX + Math.sin(simWorld.cameraYaw) * horizDist;
    const desiredCamZ = focusZ + Math.cos(simWorld.cameraYaw) * horizDist;
    const terrainUnderCam = getWorldTerrainHeight(islands, desiredCamX, desiredCamZ).height;
    const desiredCamY = Math.max(terrainUnderCam + 2.2, focusY + vertDist);

    _camDesired.set(desiredCamX, desiredCamY, desiredCamZ);
    // When locked onto an enemy, bias lookAt slightly toward the enemy so both fighters are cleanly framed
    if (lockTargetPos && !state.isSailing) {
      _camTarget.set(
        focusX * 0.72 + lockTargetPos.x * 0.28,
        focusY + 0.1,
        focusZ * 0.72 + lockTargetPos.z * 0.28,
      );
    } else {
      _camTarget.set(focusX, focusY, focusZ);
    }
    const camAlpha = 1 - Math.exp(-9.5 * dt);
    camera.position.lerp(_camDesired, camAlpha);
    if (simWorld.cameraShake > 0.01) {
      camera.position.x += (Math.random() - 0.5) * simWorld.cameraShake;
      camera.position.y += (Math.random() - 0.5) * simWorld.cameraShake;
      simWorld.cameraShake *= Math.exp(-12 * dt);
    }
    camera.lookAt(_camTarget);

    // 8. THROTTLED HUD & PROXIMITY INTERACTION SYNC (<= 6Hz)
    hudSyncAccum.current += dt;
    if (hudSyncAccum.current >= 0.18) {
      hudSyncAccum.current = 0;
      const { island: nearestIsland, distance: nearestDist } = findNearestIsland(
        islands,
        simWorld.playerPos.x,
        simWorld.playerPos.z,
      );

      // Auto-unlock island when sailing close
      if (nearestDist <= nearestIsland.radius + 18 && !state.unlockedIslands.includes(nearestIsland.id)) {
        state.discoverLandmark(nearestIsland.landmarks[0]?.id ?? '');
      }

      // Auto-discover nearby landmarks
      for (const lm of nearestIsland.landmarks) {
        if (!state.discoveredLandmarks.includes(lm.id)) {
          const lx = nearestIsland.travelPosition.x + lm.offsetX;
          const lz = nearestIsland.travelPosition.z + lm.offsetZ;
          if (Math.hypot(simWorld.playerPos.x - lx, simWorld.playerPos.z - lz) < 11) {
            state.discoverLandmark(lm.id);
          }
        }
      }

      // Compute closest contextual interaction prompt
      let bestPrompt: NearbyInteraction | null = null;
      let bestD = Infinity;

      const consider = (dist: number, maxRange: number, prompt: NearbyInteraction) => {
        if (dist <= maxRange && dist < bestD) {
          bestD = dist;
          bestPrompt = prompt;
        }
      };

      if (state.isSailing) {
        const dockPos = getIslandDockWorldPos(nearestIsland);
        const dockDist = Math.hypot(simWorld.shipPos.x - dockPos.x, simWorld.shipPos.z - dockPos.z);
        consider(dockDist, 22, {
          id: `dock-${nearestIsland.id}`,
          kind: 'dock',
          label: `Dock at ${nearestIsland.name}`,
          sublabel: 'Disembark & unlock harbor',
          islandId: nearestIsland.id,
          x: dockPos.x,
          y: dockPos.y,
          z: dockPos.z,
        });
      } else {
        // Ship boarding
        const dShip = Math.hypot(simWorld.playerPos.x - simWorld.shipPos.x, simWorld.playerPos.z - simWorld.shipPos.z);
        consider(dShip, 13.5, {
          id: 'board-ship',
          kind: 'ship',
          label: `Board ${state.ship.name}`,
          sublabel: 'Set sail across Suncrest Sea',
          islandId: nearestIsland.id,
          x: simWorld.shipPos.x,
          y: simWorld.shipPos.y,
          z: simWorld.shipPos.z,
        });

        // Recruitable crew NPC
        if (nearestIsland.recruitableCrewId && nearestIsland.recruitOffset) {
          const member = state.db.crew.find((c) => c.id === nearestIsland.recruitableCrewId);
          if (member && !member.recruited) {
            const rx = nearestIsland.travelPosition.x + nearestIsland.recruitOffset.x;
            const rz = nearestIsland.travelPosition.z + nearestIsland.recruitOffset.z;
            consider(Math.hypot(simWorld.playerPos.x - rx, simWorld.playerPos.z - rz), 6.5, {
              id: `recruit-${member.id}`,
              kind: 'recruit',
              label: `Recruit ${member.name}`,
              sublabel: `${member.role.toUpperCase()} · ${member.recruitCostGold > 0 ? `${member.recruitCostGold}G` : 'Free'}`,
              targetId: member.id,
              islandId: nearestIsland.id,
              x: rx,
              y: 1,
              z: rz,
            });
          }
        }

        // Crafting Bench
        if (nearestIsland.hasCraftingBench && nearestIsland.craftingOffset) {
          const cx = nearestIsland.travelPosition.x + nearestIsland.craftingOffset.x;
          const cz = nearestIsland.travelPosition.z + nearestIsland.craftingOffset.z;
          consider(Math.hypot(simWorld.playerPos.x - cx, simWorld.playerPos.z - cz), 5.8, {
            id: `craft-${nearestIsland.id}`,
            kind: 'craft',
            label: 'Use Harbor Crafting Bench',
            sublabel: 'Craft, Fuse Weapons & Upgrade Ship',
            islandId: nearestIsland.id,
            x: cx,
            y: 1,
            z: cz,
          });
        }

        // Cooking Pot
        if (nearestIsland.hasCookingPot && nearestIsland.cookingOffset) {
          const cx = nearestIsland.travelPosition.x + nearestIsland.cookingOffset.x;
          const cz = nearestIsland.travelPosition.z + nearestIsland.cookingOffset.z;
          consider(Math.hypot(simWorld.playerPos.x - cx, simWorld.playerPos.z - cz), 5.8, {
            id: `cook-${nearestIsland.id}`,
            kind: 'cook',
            label: 'Use Galley Cooking Pot',
            sublabel: 'Cook meals for HP, Stamina & Loyalty',
            islandId: nearestIsland.id,
            x: cx,
            y: 1,
            z: cz,
          });
        }

        // Build Zone
        if (nearestIsland.hasBuildZone && nearestIsland.buildZoneOffset) {
          const bx = nearestIsland.travelPosition.x + nearestIsland.buildZoneOffset.x;
          const bz = nearestIsland.travelPosition.z + nearestIsland.buildZoneOffset.z;
          consider(
            Math.hypot(simWorld.playerPos.x - bx, simWorld.playerPos.z - bz),
            nearestIsland.buildZoneOffset.radius,
            {
              id: `build-${nearestIsland.id}`,
              kind: 'build',
              label: 'Open Physics Build Zone',
              sublabel: 'Build ramps, bridges, rafts & cover',
              islandId: nearestIsland.id,
              x: bx,
              y: 1,
              z: bz,
            },
          );
        }

        // Resource nodes
        for (const res of nearestIsland.resources) {
          if (state.gatheredNodes.includes(res.id)) continue;
          const rx = nearestIsland.travelPosition.x + res.offsetX;
          const rz = nearestIsland.travelPosition.z + res.offsetZ;
          consider(Math.hypot(simWorld.playerPos.x - rx, simWorld.playerPos.z - rz), 5.0, {
            id: `res-${res.id}`,
            kind: 'resource',
            label: `Gather ${res.label}`,
            sublabel: `+${res.yieldQty} materials`,
            targetId: res.id,
            islandId: nearestIsland.id,
            x: rx,
            y: 1,
            z: rz,
          });
        }

        // Chests
        for (const ch of nearestIsland.chests) {
          if (state.openedChests.includes(ch.id)) continue;
          const cx = nearestIsland.travelPosition.x + ch.offsetX;
          const cz = nearestIsland.travelPosition.z + ch.offsetZ;
          consider(Math.hypot(simWorld.playerPos.x - cx, simWorld.playerPos.z - cz), 5.0, {
            id: `chest-${ch.id}`,
            kind: 'chest',
            label: `Open ${ch.name}`,
            sublabel: `+${ch.goldReward}G & Loot`,
            targetId: ch.id,
            islandId: nearestIsland.id,
            x: cx,
            y: 1,
            z: cz,
          });
        }

        // Enemy Encounter
        if (
          !state.openWorldFight &&
          nearestIsland.encounterId &&
          nearestIsland.enemySpawnOffset &&
          !state.clearedEncounters.includes(nearestIsland.encounterId)
        ) {
          const ex = nearestIsland.travelPosition.x + nearestIsland.enemySpawnOffset.x;
          const ez = nearestIsland.travelPosition.z + nearestIsland.enemySpawnOffset.z;
          const enc = state.db.encounters.find((e) => e.id === nearestIsland.encounterId);
          consider(Math.hypot(simWorld.playerPos.x - ex, simWorld.playerPos.z - ez), 8.5, {
            id: `enc-${nearestIsland.encounterId}`,
            kind: 'encounter',
            label: `Engage ${enc?.name ?? 'Enemy Garrison'}`,
            sublabel:
              state.combatMode === 'open-world'
                ? 'Start Free-Roam Open-World Fight'
                : 'Start Turn-Based Tactical Combat',
            targetId: nearestIsland.encounterId,
            islandId: nearestIsland.id,
            x: ex,
            y: 1,
            z: ez,
          });
        }
      }

      const nextStatuses: Record<string, CompanionBehavior> = {};
      for (const [cid, comp] of Object.entries(simWorld.companions)) {
        nextStatuses[cid] = comp.behavior;
      }

      state.syncHudFromSim({
        mode: simWorld.playerMode,
        speedKnots: Math.round(Math.abs(simWorld.shipSpeed) * 1.2),
        stamina: simWorld.staminaLive,
        maxStamina: simWorld.maxStaminaLive,
        currentIslandId: nearestIsland.id,
        nearbyPrompt: bestPrompt,
        timeOfDay: nextTimeOfDay,
        companionStatuses: nextStatuses,
      });
    }
  });

  return (
    <>
      {/* Active Player Fighter */}
      <group
        ref={playerRef}
        position={[simWorld.playerPos.x, simWorld.playerPos.y, simWorld.playerPos.z]}
        visible={!isSailing && phase !== 'combat'}
      >
        <PirateCharacterMesh
          coatColor={activeFighter.appearance.coatColor}
          accentColor={activeFighter.appearance.accentColor}
          hatStyle={activeFighter.appearance.hatStyle}
          isGliding={hudMode === 'glide'}
          highlightRingColor={
            openWorldFight && openWorldFight.dodgeIframeTimer > 0 ? '#3be3cf' : undefined
          }
          scale={1.08}
        />
      </group>

      {/* Live 3D Recruited Crew Companions (Roam, Auto-Gather, Sail on Deck, Fight Live) */}
      {phase !== 'combat' &&
        companionCrew.map((ally) => {
          const comp = simWorld.companions[ally.id];
          const status = companionStatuses[ally.id] ?? comp?.behavior ?? 'roam';
          const ringColor =
            status === 'ko'
              ? '#64748b'
              : status === 'combat'
                ? '#3be3cf'
                : status === 'gather'
                  ? '#f4c96b'
                  : undefined;

          return (
            <group
              key={ally.id}
              ref={(el) => {
                companionRefs.current[ally.id] = el;
              }}
              position={[
                comp?.x ?? simWorld.playerPos.x + 3.2,
                comp?.y ?? simWorld.playerPos.y,
                comp?.z ?? simWorld.playerPos.z + 2.0,
              ]}
            >
              <PirateCharacterMesh
                coatColor={ally.appearance.coatColor}
                accentColor={ally.appearance.accentColor}
                hatStyle={ally.appearance.hatStyle}
                highlightRingColor={ringColor}
                scale={1.04}
              />
            </group>
          );
        })}

      {/* Player Ship: Dawnbreaker */}
      <group
        ref={shipRef}
        position={[simWorld.shipPos.x, simWorld.shipPos.y, simWorld.shipPos.z]}
      >
        <StylizedShipMesh
          variant="player"
          sailOpen={isSailing || phase === 'title'}
          hasBronzeCannons={ship.upgradesInstalled.includes('upg-bronze-cannons')}
          hasStormSails={ship.upgradesInstalled.includes('upg-storm-sails')}
        />
      </group>

      {/* Live Navy Patrol Cutter */}
      <group
        ref={patrolRef}
        position={[simWorld.patrolPos.x, simWorld.patrolPos.y, simWorld.patrolPos.z]}
      >
        <StylizedShipMesh variant="navy" sailOpen />
      </group>
    </>
  );
}

/** Root isolated 3D WebGL Canvas container */
export const OceanWorld = React.memo(function OceanWorld() {
  const islands = useGameStore((s) => s.db.islands);
  const crew = useGameStore((s) => s.db.crew);
  const discoveredLandmarks = useGameStore((s) => s.discoveredLandmarks);
  const openedChests = useGameStore((s) => s.openedChests);
  const gatheredNodes = useGameStore((s) => s.gatheredNodes);
  const clearedEncounters = useGameStore((s) => s.clearedEncounters);
  const openWorldFight = useGameStore((s) => s.openWorldFight);
  const phase = useGameStore((s) => s.phase);

  return (
    <div
      data-testid="ocean-world-canvas"
      className="fixed inset-0 w-screen h-screen overflow-hidden"
    >
      <Canvas
        frameloop={isSoftwareGl ? 'demand' : 'always'}
        dpr={isSoftwareGl ? 1 : [1, 2]}
        shadows={!isSoftwareGl}
        camera={{ fov: 54, near: 0.3, far: 480, position: [0, 16, 46] }}
        gl={{
          antialias: !isSoftwareGl,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.1,
        }}
      >
        <StudioEnvironmentAndPacer />
        <AtmosphereRig />
        <OceanSurface />

        {islands.map((island) => (
          <IslandChunk
            key={island.id}
            island={island}
            recruitableCrew={crew.find((c) => c.id === island.recruitableCrewId)}
            discoveredLandmarks={discoveredLandmarks}
            openedChests={openedChests}
            gatheredNodes={gatheredNodes}
            encounterCleared={Boolean(
              island.encounterId &&
                (clearedEncounters.includes(island.encounterId) ||
                  openWorldFight?.encounterId === island.encounterId),
            )}
          />
        ))}

        <PlacedStructuresLayer />
        <WorldSimulationController />
        {phase === 'playing' && openWorldFight && <OpenWorldFightLayer />}
        {phase === 'combat' && <TacticalCombatArenaLayer />}
      </Canvas>
    </div>
  );
});

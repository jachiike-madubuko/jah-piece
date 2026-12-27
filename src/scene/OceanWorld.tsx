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
import type { IslandData } from '../data/schema';
import {
  CHARACTER_ARM_Y,
  CHARACTER_ATTACH_Y,
  CHARACTER_FOCUS_Y,
  CHARACTER_HIT_Y,
  CHARACTER_SCALE,
  CompanionBehavior,
  simWorld,
} from '../game/simState';
import { inputController } from '../game/input';
import { NEUTRAL_INPUT, screenOwnsInput } from '../game/inputOwnership';
import {
  SUNCREST_WORLD_BOUNDS,
  TINY_INTERMEDIATE_ISLETS,
  findNearestIsland,
  getIslandDockWorldPos,
  getIslandSeasonAt,
  getIslandZoneAt,
  getWaveHeight,
  getWorldTerrainHeight,
  getWorldTerrainSlope,
} from '../game/worldMath';
import {
  isBossIslandEncounter,
  isGruntIslandEncounter,
  livingMembers,
  resolveBuildingCollision,
} from '../game/islandGrunts';
import { IslandChunk } from './IslandChunk';
import {
  ArenaPowerUpMesh,
  BossCharacterMesh,
  BossTelegraphMesh,
  CombatHitFeedbackLayer,
  GomuArmMesh,
  PirateCharacterMesh,
  RivalShipMesh,
  SeaGateBarrierMesh,
  ShipDeckBoardingArenaMesh,
  StoryAnchorMarkerMesh,
  StylizedShipMesh,
} from './ProceduralModels';
import { soundFx } from '../game/audio';
import { clampPointToShipDeck, getActiveCombatant } from '../game/combatEngine';
import { canBoardEnemyShip } from '../game/navalEngine';
import {
  CAMPAIGN_PATROL_INTERCEPT_COOLDOWN_SEC,
  computeCrewNavalAssists,
  getActiveNavalFiringOption,
  getCameraYawForNavalFiringOption,
  resolveCameraWeaponSector,
  sampleWindAndSeaCurrent,
  stepHydrodynamics6DOF,
  stepSailingCameraYaw,
} from '../game/openSeaNavalEngine';
import { SHIPWRECK_DIVE_SITES, computeShipyardNavalProfile } from '../game/harbourmasterTechTree';
import { OpenSeaNavalLayer } from './OpenSeaNavalLayer';
import {
  computeDesiredCameraYaw,
  dampAngle,
  stepFollowCameraYawOffset,
  getClassKitForFighter,
  getFighterAttackSlots,
  isPositionInsideBossTelegraph,
  normalizeAngle,
} from '../game/openWorldCombat';
import { resolveMeleeStrikeProfile } from '../game/meleeStrike';
import {
  KNOCKBACK_DAMPING_RATE,
  evaluateAiPowerUpTarget,
  getBuffSpeedMultiplier,
} from '../game/arenaMechanics';
import { getActiveStoryBeat } from '../game/storyEngine';
import { resolveStorySpeaker } from '../game/storySpeaker';
import { placeEscapeForkMarkers } from '../game/escapeEngine';
import {
  GEAR_PROFILES,
  GOMU_GATLING_TICK_SEC,
  computeApexSlingshotImpulse,
  computeGomuCameraAdjust,
  cycleGearState,
  isGomuUser,
  gomuReach,
  stepGomuCarryMomentum,
  selectBestGrappleEnemy,
  selectGomuAttachPoint,
  selectGomuAimTarget,
  gomuTetherTension,
  computeTensionLaunch,
  stepElasticSpringPull,
  stepGearStamina,
  stepGomuR2Gesture,
  stepGomuAimGesture,
  gomuGrabEffect,
  gomuAimSceneryPullTarget,
  launchGrabbedEnemy,
  gomuDrawnArms,
  gomuShouldDropArms,
  gomuRockGrabKeepsWorldPose,
  stepGomuLaunchCharge,
  gomuLaunchHitsEnemy,
  gomuSelectedRingLook,
  GOMU_LAUNCH_DAMAGE,
  GOMU_LAUNCH_HIT_SPEED,
  GOMU_SELECTED_RING_RADIUS_M,
} from '../game/gomuCombat';
import {
  BOSS_ARCHETYPES,
  COMBAT_FEEL_PRESETS,
  SAGA2_BIOMES,
  createSaga2PreviewIsland,
  STORY_TALK_RADIUS,
  getBeatWorldAnchor,
  getPoneglyphWorldPlacements,
  preferStoryTalkPrompt,
  getSeaGateWorldBarriers,
  isIslandFeastActive,
} from '../game/variations';
import {
  TUTORIAL_ENCOUNTER_ID,
  TUTORIAL_ISLAND_ID,
  createTutorialIsland,
  createTutorialSparEncounter,
} from '../game/tutorialEngine';
import {
  BOSS_AERIAL_KIT,
  BOSS_DODGE_CADENCE,
  BOSS_TB_CAMERA_HEIGHT_OFFSET,
  BossEncounterRuntime,
  addBossStagger,
  addBossUltimate,
  applyBossPhaseTransition,
  armBossTelegraph,
  clampToBossArena,
  computeBossTitanFraming,
  evaluateBossSoftTether,
  getBossPhaseSpec,
  getBossSpec,
  isBossPastLeash,
  isInsideBossTelegraph,
  pickNextBossTelegraph,
  tickBossBreakAndTimers,
  tickBossTelegraphSegment,
  tickBossUltimateCutscene,
} from '../game/bossEncounter';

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
    const g = new THREE.PlaneGeometry(1800, 1800, 60, 60);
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
    const fogDensity = w === 'fog' ? 0.0072 : w === 'squall' ? 0.0042 : 0.00145;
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
  const saga2Biome = useGameStore((s) => s.saga2Biome);
  const allIslands = useMemo(
    () => [
      ...islands,
      ...TINY_INTERMEDIATE_ISLETS,
      createTutorialIsland(),
      createSaga2PreviewIsland(saga2Biome),
    ],
    [islands, saga2Biome],
  );
  const refs = useRef<Record<string, THREE.Group | null>>({});

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const t = simWorld.elapsedTime;
    for (const obj of placedBuilds) {
      const grp = refs.current[obj.id];
      if (!grp) continue;
      const groundH = getWorldTerrainHeight(allIslands, obj.x, obj.z).height;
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

/** 3D Tactical Combat Arena Overlay: fighters, movement ring, cover barricades, clickable ground plane & AoE targeting */
function TacticalCombatArenaLayer() {
  const combat = useGameStore((s) => s.combat);
  const navalBattle = useGameStore((s) => s.navalBattle);
  const combatSelectTarget = useGameStore((s) => s.combatSelectTarget);
  const combatMoveTo = useGameStore((s) => s.combatMoveTo);
  const combatConfirmTarget = useGameStore((s) => s.combatConfirmTarget);
  const combatConfirmAoePoint = useGameStore((s) => s.combatConfirmAoePoint);
  const combatSetAoeHoverPoint = useGameStore((s) => s.combatSetAoeHoverPoint);
  const combatTriggerDeckHazard = useGameStore((s) => s.combatTriggerDeckHazard);
  const showDamageVisuals = useGameStore((s) => s.showDamageVisuals);

  if (!combat) return null;
  const active = getActiveCombatant(combat);
  const pending = combat.pendingAction ?? null;
  const isAoeAiming = pending?.kind === 'aoe' && active?.team === 'party';
  const isDirectAiming = pending?.kind === 'direct' && active?.team === 'party';
  const isShipDeck = combat.arenaKind === 'ship-deck';
  const rawBoardingFaction =
    combat.boardingMeta?.enemyFaction ??
    navalBattle?.enemyShips.find((s) => s.id === combat.boardingEnemyShipId)?.faction ??
    'navy';
  const boardingEnemyFaction: 'navy' | 'rival' =
    rawBoardingFaction === 'navy' ? 'navy' : 'rival';
  const barrageDamageRatio = combat.boardingMeta?.barrageDamageRatio ?? 0.25;
  const deckHazards = combat.boardingMeta?.deckHazards ?? [];

  const aoeHover = combat.aoeHoverPoint ?? null;
  const aoeInReach =
    isAoeAiming && aoeHover && active
      ? Math.hypot(active.position.x - aoeHover.x, active.position.z - aoeHover.z) <=
        pending.range + active.movementLeft
      : true;

  return (
    <group>
      {/* Floating Twin-Ship Grappled Boarding Deck over open ocean */}
      {isShipDeck && (
        <group position={[combat.arenaCenter.x, 0, combat.arenaCenter.z]}>
          <ShipDeckBoardingArenaMesh
            enemyFaction={boardingEnemyFaction}
            barrageDamageRatio={barrageDamageRatio}
          />
        </group>
      )}

      {/* Clickable tactical arena floor for movement OR AoE ground area placement */}
      {isShipDeck ? (
        <group position={[combat.arenaCenter.x, 0, combat.arenaCenter.z]}>
          {[
            { pos: [0, combat.arenaCenter.y + 0.06, 4.4] as [number, number, number], size: [12.0, 4.5] as [number, number] },
            { pos: [0, combat.arenaCenter.y + 0.06, -4.4] as [number, number, number], size: [13.2, 5.0] as [number, number] },
            { pos: [6.35, combat.arenaCenter.y + 1.06, -4.4] as [number, number, number], size: [2.7, 5.0] as [number, number] },
            { pos: [-2.8, combat.arenaCenter.y + 0.06, 0] as [number, number, number], size: [2.0, 4.2] as [number, number] },
            { pos: [2.8, combat.arenaCenter.y + 0.06, 0] as [number, number, number], size: [2.0, 4.2] as [number, number] },
          ].map((zone, idx) => (
            <mesh
              key={idx}
              position={zone.pos}
              rotation={[-Math.PI / 2, 0, 0]}
              onPointerMove={(e) => {
                if (isAoeAiming) {
                  e.stopPropagation();
                  combatSetAoeHoverPoint({ x: e.point.x, z: e.point.z });
                }
              }}
              onClick={(e) => {
                if (isAoeAiming) {
                  e.stopPropagation();
                  combatConfirmAoePoint(e.point.x, e.point.z);
                } else if (combat.moveMode && active.team === 'party') {
                  e.stopPropagation();
                  combatMoveTo(e.point.x, e.point.z);
                }
              }}
            >
              <planeGeometry args={zone.size} />
              <meshBasicMaterial
                color={isAoeAiming ? '#ff7b3b' : idx === 2 ? '#f4c96b' : '#2aa89c'}
                transparent
                opacity={isAoeAiming ? 0.14 : combat.moveMode ? (idx === 2 ? 0.24 : 0.18) : 0.001}
                depthWrite={false}
              />
            </mesh>
          ))}
        </group>
      ) : (
        <mesh
          position={[combat.arenaCenter.x, combat.arenaCenter.y + 0.08, combat.arenaCenter.z]}
          rotation={[-Math.PI / 2, 0, 0]}
          onPointerMove={(e) => {
            if (isAoeAiming) {
              e.stopPropagation();
              combatSetAoeHoverPoint({ x: e.point.x, z: e.point.z });
            }
          }}
          onClick={(e) => {
            if (isAoeAiming) {
              e.stopPropagation();
              combatConfirmAoePoint(e.point.x, e.point.z);
            } else if (combat.moveMode && active.team === 'party') {
              e.stopPropagation();
              combatMoveTo(e.point.x, e.point.z);
            }
          }}
        >
          <circleGeometry args={[18, 36]} />
          <meshBasicMaterial
            color={isAoeAiming ? '#ff7b3b' : combat.moveMode ? '#2aa89c' : '#d4a24c'}
            transparent
            opacity={isAoeAiming ? 0.14 : combat.moveMode ? 0.22 : 0.08}
            depthWrite={false}
          />
        </mesh>
      )}

      {/* Live 3D AoE Area-of-Effect Landing Preview Disc & Perimeter Ring */}
      {isAoeAiming && aoeHover && (
        <group position={[aoeHover.x, combat.arenaCenter.y + 0.16, aoeHover.z]}>
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[pending.aoeRadius, 36]} />
            <meshBasicMaterial
              color={aoeInReach ? '#ff8b3d' : '#ff3b3b'}
              transparent
              opacity={0.28}
              side={THREE.DoubleSide}
              depthWrite={false}
            />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
            <ringGeometry args={[Math.max(0.4, pending.aoeRadius - 0.18), pending.aoeRadius + 0.04, 36]} />
            <meshBasicMaterial
              color={aoeInReach ? '#ffd166' : '#ff5252'}
              transparent
              opacity={0.92}
              side={THREE.DoubleSide}
            />
          </mesh>
        </group>
      )}

      {/* Interactive 3D Ship-Deck Boarding Hazards (Enemy Powder Kegs & Rail Swivel Grapeshot) */}
      {isShipDeck &&
        deckHazards.map((hz) => {
          if (hz.used) return null;
          const canClick = active?.team === 'party' && (active.bonusAvailable || active.actionAvailable);
          return (
            <group
              key={hz.id}
              position={[hz.x, hz.y, hz.z]}
              onClick={(e) => {
                if (canClick) {
                  e.stopPropagation();
                  combatTriggerDeckHazard(hz.id);
                }
              }}
            >
              {hz.kind === 'powder-keg' ? (
                <>
                  {/* Crimson-banded explosive powder barrel cluster */}
                  <mesh position={[0, 0.42, 0]} castShadow>
                    <cylinderGeometry args={[0.34, 0.36, 0.84, 12]} />
                    <meshStandardMaterial color="#a62b22" roughness={0.74} />
                  </mesh>
                  <mesh position={[0.42, 0.36, 0.28]} castShadow>
                    <cylinderGeometry args={[0.28, 0.3, 0.72, 10]} />
                    <meshStandardMaterial color="#8f241c" roughness={0.76} />
                  </mesh>
                  <mesh position={[0, 0.45, 0]}>
                    <cylinderGeometry args={[0.37, 0.37, 0.12, 12]} />
                    <meshStandardMaterial color="#2a313a" roughness={0.35} metalness={0.85} />
                  </mesh>
                  <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.07, 0]}>
                    <ringGeometry args={[0.7, 0.88, 22]} />
                    <meshBasicMaterial color="#ff6b35" transparent opacity={0.85} side={THREE.DoubleSide} />
                  </mesh>
                </>
              ) : (
                <>
                  {/* Brass Swivel Grapeshot Gun mounted on iron pintle */}
                  <mesh position={[0, 0.45, 0]} castShadow>
                    <cylinderGeometry args={[0.08, 0.12, 0.9, 8]} />
                    <meshStandardMaterial color="#2f3842" roughness={0.38} metalness={0.85} />
                  </mesh>
                  <mesh position={[0, 0.92, -0.22]} rotation={[Math.PI / 2, 0, 0]} castShadow>
                    <cylinderGeometry args={[0.11, 0.16, 1.05, 10]} />
                    <meshStandardMaterial color="#d4a24c" roughness={0.28} metalness={0.88} />
                  </mesh>
                  <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.07, 0]}>
                    <ringGeometry args={[0.62, 0.78, 22]} />
                    <meshBasicMaterial color="#4fd1c5" transparent opacity={0.8} side={THREE.DoubleSide} />
                  </mesh>
                </>
              )}
            </group>
          );
        })}

      {/* Active fighter movement or casting range ring */}
      {active && active.hp > 0 && (
        <mesh
          position={[active.position.x, active.position.y + 0.12, active.position.z]}
          rotation={[-Math.PI / 2, 0, 0]}
        >
          <ringGeometry
            args={[
              Math.max(0.5, (pending ? pending.range : active.movementLeft) - 0.18),
              Math.max(0.7, pending ? pending.range : active.movementLeft),
              36,
            ]}
          />
          <meshBasicMaterial
            color={pending ? '#ffd166' : active.team === 'party' ? '#3be3cf' : '#e85b48'}
            transparent
            opacity={0.78}
            side={THREE.DoubleSide}
          />
        </mesh>
      )}

      {/* Lightweight Typed Hit Bursts & Floating 3D Damage Numbers */}
      <CombatHitFeedbackLayer popups={combat.hitPopups} showDamageVisuals={showDamageVisuals} />

      {/* Super Smash Bros.-Style Tactical Arena Power-Ups (Click in Move Mode to sprint onto them!) */}
      {(combat.powerUps ?? []).map((p) => (
        <ArenaPowerUpMesh
          key={p.id}
          powerUp={p}
          onClick={() => {
            if (combat.moveMode) {
              combatMoveTo(p.x, p.z);
            }
          }}
        />
      ))}

      {/* Tactical Cover Markers (nautical supply crates on ship decks, timber barricades on land) */}
      {combat.coverPoints.map((cp, idx) => (
        <group key={idx} position={[cp.x, cp.y, cp.z]}>
          <mesh position={[0, isShipDeck ? 0.45 : 0.75, 0]} castShadow>
            <boxGeometry args={isShipDeck ? [1.15, 0.9, 0.85] : [1.6, 1.4, 0.9]} />
            <meshStandardMaterial color={isShipDeck ? '#734f2d' : '#6e5a44'} roughness={0.85} />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.08, 0]}>
            <ringGeometry args={[cp.radius, cp.radius + 0.16, 20]} />
            <meshBasicMaterial color="#e7be5d" transparent opacity={0.45} side={THREE.DoubleSide} />
          </mesh>
        </group>
      ))}

      {/* Turn-Based Boss Ground Telegraph Zone (visible on arena floor so party can reposition out) */}
      {combat.bossEncounter?.activeTelegraph && (
        <group
          position={[
            combat.bossEncounter.activeTelegraph.originX,
            combat.arenaCenter.y + 0.04,
            combat.bossEncounter.activeTelegraph.originZ,
          ]}
        >
          <BossTelegraphMesh
            style={combat.bossEncounter.activeTelegraph.style}
            radius={combat.bossEncounter.activeTelegraph.radius}
            progress={0.78}
            yaw={combat.bossEncounter.activeTelegraph.yaw}
            halfAngle={combat.bossEncounter.activeTelegraph.halfAngle}
            bandWidth={combat.bossEncounter.activeTelegraph.bandWidth}
            segment={combat.bossEncounter.activeTelegraph.segment}
            waveProgress={combat.bossEncounter.activeTelegraph.waveProgress}
            color={combat.bossEncounter.phaseIndex === 3 ? '#ff3b30' : '#f97316'}
          />
        </group>
      )}

      {/* Combatants */}
      {combat.combatants.map((c) => {
        if (c.hp <= 0) return null;
        const isActive = active?.id === c.id;
        const isOpposing = active ? c.team !== active.team : c.team === 'enemy';
        const isSelected = combat.selectedTargetId === c.id;
        const caughtInAoe =
          isAoeAiming &&
          isOpposing &&
          aoeHover !== null &&
          Math.hypot(c.position.x - aoeHover.x, c.position.z - aoeHover.z) <= pending.aoeRadius + 0.35;

        const ringColor = caughtInAoe
          ? '#ffd166'
          : isDirectAiming && isOpposing
            ? '#ff6b4a'
            : isSelected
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
            onPointerMove={(e) => {
              if (isAoeAiming && isOpposing) {
                e.stopPropagation();
                combatSetAoeHoverPoint({ x: c.position.x, z: c.position.z });
              }
            }}
            onClick={(e) => {
              e.stopPropagation();
              if (isOpposing) {
                if (isDirectAiming) {
                  combatConfirmTarget(c.id);
                } else if (isAoeAiming) {
                  combatConfirmAoePoint(c.position.x, c.position.z);
                } else {
                  combatSelectTarget(c.id);
                }
              }
            }}
          >
            {c.isBoss && c.bossArchetype ? (
              <BossCharacterMesh
                archetype={c.bossArchetype}
                coatColor={c.coatColor}
                accentColor={c.accentColor}
                auraColor={c.bossAuraColor ?? '#ef4444'}
                phase={c.bossPhase ?? combat.bossEncounter?.phaseIndex ?? 1}
                isBroken={Boolean(
                  combat.bossEncounter &&
                    c.isBoss &&
                    combat.bossEncounter.breakWindowRemaining > 0,
                )}
                highlightRingColor={ringColor}
              />
            ) : (
              <PirateCharacterMesh
                coatColor={c.coatColor}
                accentColor={c.accentColor}
                hatStyle={
                  c.team === 'enemy' && !combat.isPvp
                    ? 'navy'
                    : c.role === 'captain'
                      ? 'straw'
                      : 'bandana'
                }
                highlightRingColor={ringColor}
                woundRatio={1 - c.hp / Math.max(1, c.maxHp)}
                showDamageVisuals={showDamageVisuals}
                buffAuraColor={c.activeBuffs?.[0]?.color}
                scale={(isActive || caughtInAoe ? 1.16 : 1.05) * CHARACTER_SCALE}
              />
            )}
          </group>
        );
      })}
    </group>
  );
}

/** 3D Ship-to-Ship Naval Battle Arena floating on open ocean waves */
function NavalBattleArenaLayer() {
  const naval = useGameStore((s) => s.navalBattle);
  const ship = useGameStore((s) => s.ship);
  const selectNavalTarget = useGameStore((s) => s.selectNavalTarget);

  if (!naval) return null;
  const ox = naval.seaOrigin.x;
  const oz = naval.seaOrigin.z;
  const p = naval.playerShip;
  const boardCheck = canBoardEnemyShip(naval, naval.selectedEnemyShipId);

  return (
    <group>
      {/* Subtle nautical engagement perimeter ring */}
      <mesh position={[ox, 0.2, oz]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[naval.arenaRadius - 0.5, naval.arenaRadius, 64]} />
        <meshBasicMaterial color="#d4a24c" transparent opacity={0.28} side={THREE.DoubleSide} />
      </mesh>

      {/* Dawnbreaker Player Ship */}
      <group
        position={[ox + p.x, 0.24, oz + p.z]}
        rotation={[
          p.braceTimer > 0 ? 0.04 : 0,
          p.yaw,
          Math.sin(naval.elapsedSec * 1.6) * 0.045,
        ]}
      >
        <StylizedShipMesh
          variant="player"
          sailOpen
          hasBronzeCannons={
            ship.upgradesInstalled.includes('upg-bronze-cannons') ||
            ship.upgradesInstalled.includes('upg-heavy-mortar')
          }
          hasStormSails={ship.upgradesInstalled.includes('upg-storm-sails')}
          hitFlash={p.hitFlashTimer > 0}
        />
        {/* Brace shield ring when actively bracing */}
        {p.braceTimer > 0 && (
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.35, 0]}>
            <ringGeometry args={[4.8, 5.4, 36]} />
            <meshBasicMaterial color="#3be3cf" transparent opacity={0.75} side={THREE.DoubleSide} />
          </mesh>
        )}
        {/* Grapple & Board perimeter indicator */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.16, 0]}>
          <ringGeometry args={[p.grappleRange - 0.35, p.grappleRange, 48]} />
          <meshBasicMaterial
            color={boardCheck.allowed ? '#3be3cf' : '#e7be5d'}
            transparent
            opacity={boardCheck.allowed ? 0.5 : 0.2}
            side={THREE.DoubleSide}
          />
        </mesh>
      </group>

      {/* Enemy Fleet Warships (1 to 3 vessels depending on island danger & bounty) */}
      {naval.enemyShips.map((es) => {
        const isDead = es.status !== 'active';
        const isSelected = naval.selectedEnemyShipId === es.id && !isDead;
        const sailsRatio = es.maxSailsHp > 0 ? es.sailsHp / es.maxSailsHp : 1;
        return (
          <group
            key={es.id}
            position={[ox + es.x, isDead ? -0.9 : 0.24, oz + es.z]}
            rotation={[
              isDead ? 0.38 : Math.sin(naval.elapsedSec * 1.4 + es.x) * 0.035,
              es.yaw,
              isDead ? 0.45 : Math.cos(naval.elapsedSec * 1.1 + es.z) * 0.04,
            ]}
            onClick={(ev) => {
              ev.stopPropagation();
              if (!isDead) selectNavalTarget(es.id);
            }}
          >
            <StylizedShipMesh
              variant={es.faction === 'rival' ? 'rival' : 'navy'}
              sailOpen={!isDead}
              scale={es.scale}
              hullTint={isDead ? '#2d3748' : es.hullTint}
              isSelected={isSelected}
              hitFlash={es.hitFlashTimer > 0}
              sailsRatio={sailsRatio}
            />
          </group>
        );
      })}

      {/* Live 3D Cannonball & Chain-Shot Projectiles */}
      {naval.projectiles.map((proj) => (
        <mesh key={proj.id} position={[ox + proj.x, proj.y, oz + proj.z]} castShadow>
          <sphereGeometry args={[proj.kind === 'chain-shot' ? 0.45 : 0.36, 10, 10]} />
          <meshStandardMaterial
            color={
              proj.kind === 'chain-shot'
                ? '#38bdf8'
                : proj.fromTeam === 'player'
                  ? '#ff9d2e'
                  : '#ef4444'
            }
            emissive={
              proj.kind === 'chain-shot'
                ? '#0ea5e9'
                : proj.fromTeam === 'player'
                  ? '#ff6b00'
                  : '#dc2626'
            }
            emissiveIntensity={1.6}
            roughness={0.2}
          />
        </mesh>
      ))}
    </group>
  );
}

function buildWedgeFanGeometry(reach: number, halfArcRad: number, segments = 24): THREE.BufferGeometry {
  const positions: number[] = [];
  const r = Math.max(0.4, reach);
  for (let i = 0; i < segments; i++) {
    const a0 = -halfArcRad + (i / segments) * (halfArcRad * 2);
    const a1 = -halfArcRad + ((i + 1) / segments) * (halfArcRad * 2);
    positions.push(0, 0, 0);
    positions.push(Math.sin(a0) * r, 0, Math.cos(a0) * r);
    positions.push(Math.sin(a1) * r, 0, Math.cos(a1) * r);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

function buildWedgeOutlineGeometry(reach: number, halfArcRad: number, segments = 24): THREE.BufferGeometry {
  const pts: number[] = [0, 0.02, 0];
  const r = Math.max(0.4, reach);
  for (let i = 0; i <= segments; i++) {
    const a = -halfArcRad + (i / segments) * (halfArcRad * 2);
    pts.push(Math.sin(a) * r, 0.02, Math.cos(a) * r);
  }
  pts.push(0, 0.02, 0);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  return geo;
}

/**
 * Live 3D Melee Floor Preview Wedge & Free-Aim Ground Reticle.
 * Reads exact reach & half-arc directly from `resolveMeleeStrikeProfile` in `meleeStrike.ts`
 * so the floor preview matches hit resolution 1-to-1.
 */
function CombatAimAndMeleePreview() {
  const wedgeGroupRef = useRef<THREE.Group>(null);
  const wedgeMeshRef = useRef<THREE.Mesh>(null);
  const wedgeLineRef = useRef<THREE.Line>(null);
  const wedgeMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const lineMatRef = useRef<THREE.LineBasicMaterial>(null);
  const reticleGroupRef = useRef<THREE.Group>(null);
  const chargeGroupRef = useRef<THREE.Group>(null);
  const lastSigRef = useRef<string>('');

  const lineObj = useMemo(() => {
    const geo = buildWedgeOutlineGeometry(2.8, (60 * Math.PI) / 180);
    const mat = new THREE.LineBasicMaterial({ color: '#f4c96b', transparent: true, opacity: 0.9 });
    lineMatRef.current = mat;
    return new THREE.Line(geo, mat);
  }, []);

  useEffect(() => {
    wedgeLineRef.current = lineObj;
    return () => {
      wedgeMeshRef.current?.geometry?.dispose();
      lineObj.geometry.dispose();
      lineObj.material.dispose();
    };
  }, [lineObj]);

  useFrame(() => {
    const state = useGameStore.getState();
    const fight = state.openWorldFight;
    if (!fight || state.phase !== 'playing' || state.isSailing) {
      if (wedgeGroupRef.current) wedgeGroupRef.current.visible = false;
      if (reticleGroupRef.current) reticleGroupRef.current.visible = false;
      if (chargeGroupRef.current) chargeGroupRef.current.visible = false;
      return;
    }

    const actor = getActiveCrewMember(state.db, state.activeCrewId);
    const slots = getFighterAttackSlots(actor, state.db.powers, state.db.weapons, state.db.classKits);
    const heldSlot =
      simWorld.hoveredPreviewSlot ??
      (inputController.isTeamComboHeld()
        ? 'I'
        : inputController.isPower2Held()
          ? 'L'
          : inputController.isPower1Held()
            ? 'K'
            : 'J');

    const previewPower =
      heldSlot === 'K'
        ? slots.kPower
        : heldSlot === 'L'
          ? slots.lPower
          : heldSlot === 'I'
            ? slots.iCombo
            : slots.jPower;

    const hitShape = previewPower?.openWorld?.hitShape ?? 'melee-arc';
    const isMeleePreview =
      hitShape === 'melee-arc' || hitShape === 'cone';

    if (wedgeGroupRef.current) {
      wedgeGroupRef.current.visible = isMeleePreview;
      if (isMeleePreview) {
        wedgeGroupRef.current.position.set(
          simWorld.playerPos.x,
          simWorld.playerPos.y + 0.09,
          simWorld.playerPos.z,
        );
        wedgeGroupRef.current.rotation.set(0, simWorld.playerYaw, 0);

        const profile = resolveMeleeStrikeProfile(slots.jWeapon, previewPower, slots.kit);
        const sig = `${profile.reach.toFixed(2)}:${profile.halfArcRad.toFixed(3)}:${profile.strikeShape}:${heldSlot}`;
        if (sig !== lastSigRef.current && wedgeMeshRef.current) {
          lastSigRef.current = sig;
          wedgeMeshRef.current.geometry.dispose();
          wedgeMeshRef.current.geometry = buildWedgeFanGeometry(profile.reach, profile.halfArcRad);
          lineObj.geometry.dispose();
          lineObj.geometry = buildWedgeOutlineGeometry(profile.reach, profile.halfArcRad);
          const color =
            heldSlot === 'I'
              ? '#fb923c'
              : profile.strikeShape === 'narrow'
                ? '#f4c96b'
                : '#38bdf8';
          if (wedgeMatRef.current) {
            wedgeMatRef.current.color.set(color);
            wedgeMatRef.current.opacity = heldSlot === 'J' ? 0.22 : 0.34;
          }
          if (lineMatRef.current) {
            lineMatRef.current.color.set(color);
          }
        }
      }
    }

    // Free Aim ground reticle when Target Lock is OFF
    if (reticleGroupRef.current) {
      const showReticle = !state.lockOnEnabled && Boolean(simWorld.freeAimWorldPos);
      reticleGroupRef.current.visible = showReticle;
      if (showReticle && simWorld.freeAimWorldPos) {
        reticleGroupRef.current.position.set(
          simWorld.freeAimWorldPos.x,
          simWorld.playerPos.y + 0.14,
          simWorld.freeAimWorldPos.z,
        );
      }
    }

    // Active Charge rising halo around player
    if (chargeGroupRef.current) {
      const charging = Boolean(fight.activeCharge);
      chargeGroupRef.current.visible = charging;
      if (charging && fight.activeCharge) {
        const pct = Math.min(1, fight.activeCharge.elapsed / Math.max(0.1, fight.activeCharge.duration));
        chargeGroupRef.current.position.set(
          simWorld.playerPos.x,
          simWorld.playerPos.y + 0.16 + pct * 0.9,
          simWorld.playerPos.z,
        );
        const sc = 0.75 + pct * 0.65;
        chargeGroupRef.current.scale.set(sc, 1, sc);
      }
    }
  });

  return (
    <group>
      <group ref={wedgeGroupRef} visible={false}>
        <mesh ref={wedgeMeshRef}>
          <bufferGeometry />
          <meshBasicMaterial
            ref={wedgeMatRef}
            color="#38bdf8"
            transparent
            opacity={0.22}
            side={THREE.DoubleSide}
            depthWrite={false}
          />
        </mesh>
        <primitive object={lineObj} />
      </group>

      {/* Free-Aim ground target reticle */}
      <group ref={reticleGroupRef} visible={false}>
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.45, 0.68, 24]} />
          <meshBasicMaterial color="#38bdf8" transparent opacity={0.85} side={THREE.DoubleSide} />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
          <circleGeometry args={[0.14, 14]} />
          <meshBasicMaterial color="#fff6e5" transparent opacity={0.9} side={THREE.DoubleSide} />
        </mesh>
      </group>

      {/* Charged skill glowing halo */}
      <group ref={chargeGroupRef} visible={false}>
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[1.05, 1.45, 28]} />
          <meshBasicMaterial color="#f4c96b" transparent opacity={0.85} side={THREE.DoubleSide} />
        </mesh>
      </group>
    </group>
  );
}

function IdleIslandGruntLayer() {
  const db = useGameStore((s) => s.db);
  const runtime = useGameStore((s) => s.islandGruntRuntime);
  const clearedEncounters = useGameStore((s) => s.clearedEncounters);
  const fight = useGameStore((s) => s.openWorldFight);
  const islands = db.islands;

  return (
    <group>
      {islands.flatMap((island) =>
        (runtime[island.id] ?? []).flatMap((group) => {
          if (clearedEncounters.includes(group.encounterId)) return [];
          if (fight?.gruntGroupId === group.id) return [];
          return livingMembers(group).map((member) => {
            const tpl = db.enemies.find((e) => e.id === member.enemyId);
            const wx = island.travelPosition.x + member.localX;
            const wz = island.travelPosition.z + member.localZ;
            const wy = Math.max(0.35, getWorldTerrainHeight(islands, wx, wz).height);
            const navy = tpl?.factionId === 'grand-navy';
            return (
              <group key={member.id} position={[wx, wy, wz]}>
                <PirateCharacterMesh
                  coatColor={tpl?.coatColor ?? (navy ? '#eef4fa' : '#7f2b22')}
                  accentColor={tpl?.accentColor ?? (navy ? '#1e4f8a' : '#d97b2b')}
                  hatStyle={navy ? 'navy' : 'bandana'}
                  highlightRingColor="#e04f3e"
                  scale={1.08 * CHARACTER_SCALE}
                />
              </group>
            );
          });
        }),
      )}
    </group>
  );
}

/** 3D Open-World Free-Roam Combat Layer: live enemies, telegraphs, lock-on reticle, melee preview, zones & VFX bursts */
function OpenWorldFightLayer() {
  const fight = useGameStore((s) => s.openWorldFight);
  const lockOnEnabled = useGameStore((s) => s.lockOnEnabled);
  const lockedTargetId = useGameStore((s) => s.lockedTargetId);
  const setLockOnEnabled = useGameStore((s) => s.setLockOnEnabled);
  const showDamageVisuals = useGameStore((s) => s.showDamageVisuals);

  if (!fight) return null;

  return (
    <group>
      <CombatAimAndMeleePreview />

      {/* Lightweight Typed Hit Bursts & Floating 3D Damage Numbers */}
      <CombatHitFeedbackLayer popups={fight.hitPopups} showDamageVisuals={showDamageVisuals} />

      {/* Super Smash Bros.-Style Floating Battle Arena Power-Ups */}
      {(fight.powerUps ?? []).map((p) => (
        <ArenaPowerUpMesh key={p.id} powerUp={p} />
      ))}

      {/* Active Persistent Zones (Charted Tempest Storm / Drydock Barricade Cover) */}
      {fight.activeZones.map((zone) => (
        <group key={zone.id} position={[zone.x, zone.y + 0.12, zone.z]}>
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[Math.max(0.2, zone.radius - 0.35), zone.radius, 32]} />
            <meshBasicMaterial
              color={zone.kind === 'storm' ? '#38bdf8' : '#f59e0b'}
              transparent
              opacity={0.78}
              side={THREE.DoubleSide}
            />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]}>
            <circleGeometry args={[zone.radius, 32]} />
            <meshBasicMaterial
              color={zone.kind === 'storm' ? '#0ea5e9' : '#d97706'}
              transparent
              opacity={0.18}
              side={THREE.DoubleSide}
              depthWrite={false}
            />
          </mesh>
        </group>
      ))}

      {/* Boss Encounter Soft Tether (22m) & Hard Ring (28m) Subtle Arena Containment Boundary */}
      {fight.bossEncounter && (
        <group
          position={[
            fight.bossEncounter.arena.center.x,
            fight.bossEncounter.arena.center.y + 0.14,
            fight.bossEncounter.arena.center.z,
          ]}
        >
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry
              args={[
                Math.max(1, fight.bossEncounter.arena.softTetherRadius - 0.18),
                fight.bossEncounter.arena.softTetherRadius,
                64,
              ]}
            />
            <meshBasicMaterial
              color={fight.bossEncounter.arena.playerOutsideSoftTether ? '#f59e0b' : '#d4a24c'}
              transparent
              opacity={fight.bossEncounter.arena.playerOutsideSoftTether ? 0.55 : 0.18}
              depthWrite={false}
              side={THREE.DoubleSide}
            />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
            <ringGeometry
              args={[
                Math.max(1, fight.bossEncounter.arena.hardRadius - 0.28),
                fight.bossEncounter.arena.hardRadius,
                72,
              ]}
            />
            <meshBasicMaterial
              color="#ef4444"
              transparent
              opacity={fight.bossEncounter.arena.playerOutsideSoftTether ? 0.65 : 0.26}
              depthWrite={false}
              side={THREE.DoubleSide}
            />
          </mesh>
        </group>
      )}

      {/* Living Open-World Enemies & Multi-Phase 3D Bosses */}
      {fight.enemies.map((e) => {
        if (e.hp <= 0) return null;
        const bossRuntime = fight.bossEncounter;
        const isPrimaryBoss = Boolean(bossRuntime && e.isBoss);
        const activeBossTel = isPrimaryBoss ? bossRuntime?.activeTelegraph ?? null : null;
        const isBossBroken = Boolean(isPrimaryBoss && (bossRuntime?.breakWindowRemaining ?? 0) > 0);
        const bossPhaseDisplay = isPrimaryBoss
          ? bossRuntime?.phaseIndex ?? e.bossPhase ?? 1
          : e.bossPhase ?? 1;
        const isLocked = lockOnEnabled && lockedTargetId === e.id;
        const isTelegraphing = Boolean(activeBossTel) || e.telegraphTimer > 0;
        const isMarked = e.statuses.some((s) => s.id === 'marked');
        const ringColor = isBossBroken
          ? '#38bdf8'
          : isTelegraphing
            ? '#ff3b30'
            : isLocked
              ? '#f4c96b'
              : isMarked
                ? '#fb923c'
                : e.isBoss && bossPhaseDisplay >= 2
                  ? bossPhaseDisplay === 3
                    ? '#ff3b30'
                    : e.bossAuraColor ?? '#ff5b49'
                  : '#c84236';
        const maxDur = e.telegraphMaxDuration ?? 1.5;
        const telegraphProgress = activeBossTel
          ? activeBossTel.segment === 'windup'
            ? Math.max(0.05, Math.min(1, activeBossTel.elapsed / Math.max(0.05, activeBossTel.windupDuration)))
            : 1
          : isTelegraphing
            ? Math.max(0.05, 1 - e.telegraphTimer / Math.max(0.1, maxDur))
            : 0;

        return (
          <group key={e.id}>
            <group
              position={[e.x, e.y + (e.kbLift ?? 0) * 0.45, e.z]}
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
              {e.isBoss && e.bossArchetype ? (
                <BossCharacterMesh
                  archetype={e.bossArchetype}
                  coatColor={e.coatColor}
                  accentColor={e.accentColor}
                  auraColor={e.bossAuraColor ?? '#ef4444'}
                  phase={bossPhaseDisplay}
                  hitFlash={e.hitFlashTimer > 0}
                  isBroken={isBossBroken}
                  highlightRingColor={ringColor}
                />
              ) : (
                <PirateCharacterMesh
                  coatColor={e.hitFlashTimer > 0 ? '#fff4d6' : e.coatColor}
                  accentColor={e.accentColor}
                  hatStyle={e.fightingStyle ? (e.role === 'captain' ? 'straw' : 'bandana') : 'navy'}
                  highlightRingColor={ringColor}
                  woundRatio={1 - e.hp / Math.max(1, e.maxHp)}
                  showDamageVisuals={showDamageVisuals}
                  buffAuraColor={e.activeBuffs?.[0]?.color}
                  scale={(e.hitFlashTimer > 0 ? 1.18 : 1.08) * CHARACTER_SCALE}
                />
              )}

              {/* Standard Enemy Attack Telegraph Warning Ring */}
              {isTelegraphing && !e.isBoss && (
                <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.14, 0]}>
                  <ringGeometry args={[1.3, 1.85, 24]} />
                  <meshBasicMaterial color="#ff3b30" transparent opacity={0.85} side={THREE.DoubleSide} />
                </mesh>
              )}

              {/* Floating Lock-On Target Diamond above locked enemy */}
              {isLocked && (
                <mesh position={[0, (e.isBoss ? 4.1 : 2.85) * CHARACTER_SCALE, 0]} rotation={[0, Math.PI / 4, 0]}>
                  <octahedronGeometry args={[0.36 * CHARACTER_SCALE, 0]} />
                  <meshStandardMaterial
                    color="#ff5b49"
                    emissive="#ff4136"
                    emissiveIntensity={0.85}
                    roughness={0.2}
                  />
                </mesh>
              )}
            </group>

            {/* Boss Multi-Style Ground Telegraph Zone (shared geometry + 3-segment clock) */}
            {activeBossTel ? (
              <group position={[activeBossTel.originX, e.y, activeBossTel.originZ]}>
                <BossTelegraphMesh
                  style={activeBossTel.style}
                  radius={activeBossTel.radius}
                  progress={telegraphProgress}
                  yaw={activeBossTel.yaw}
                  halfAngle={activeBossTel.halfAngle}
                  bandWidth={activeBossTel.bandWidth}
                  segment={activeBossTel.segment}
                  waveProgress={activeBossTel.waveProgress}
                  color={bossPhaseDisplay === 3 ? '#ff3b30' : e.bossAuraColor ?? '#ff3b30'}
                />
              </group>
            ) : (
              isTelegraphing &&
              e.isBoss && (
                <group position={[e.telegraphOriginX ?? e.x, e.y, e.telegraphOriginZ ?? e.z]}>
                  <BossTelegraphMesh
                    style={e.telegraphStyle ?? 'ring'}
                    radius={(e.telegraphRadius ?? 5.5) * (bossPhaseDisplay === 3 ? 1.25 : bossPhaseDisplay === 2 ? 1.2 : 1.0)}
                    progress={telegraphProgress}
                    yaw={e.telegraphAngle ?? e.yaw}
                    color={bossPhaseDisplay >= 2 ? e.bossAuraColor ?? '#ff3b30' : '#ff3b30'}
                  />
                </group>
              )
            )}
          </group>
        );
      })}

      {/* Expanding DBZ Slash / Energy / Knockback Shockwave / Power-Up VFX Pulses */}
      {fight.vfxPulses.map((p) => {
        if (p.kind === 'blood') return null;

        const isCombo = p.kind === 'combo' || p.kind === 'knockback' || p.kind === 'powerup';
        const isFlat =
          p.kind === 'dodge' ||
          p.kind === 'heal' ||
          p.kind === 'knockback' ||
          p.kind === 'powerup' ||
          isCombo ||
          p.kind === 'zone';
        const outerR = p.radius ?? (isCombo ? 2.55 : 1.45);
        return (
          <group key={p.id} position={[p.x, p.y, p.z]}>
            <mesh rotation={[isFlat ? -Math.PI / 2 : 0.4, 0, 0]}>
              <ringGeometry args={[Math.max(0.4, outerR * 0.55), outerR, 26]} />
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
  const rivalRef = useRef<THREE.Group>(null);
  const companionRefs = useRef<Record<string, THREE.Group | null>>({});
  const hudSyncAccum = useRef(0);
  const owTickAccum = useRef(0);
  const autonomyTickAccum = useRef(0);
  const navalTickAccum = useRef(0);
  const freeAimRaycaster = useRef(new THREE.Raycaster());
  const freeAimPlane = useRef(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0));
  const freeAimNdc = useRef(new THREE.Vector2());
  const freeAimHit = useRef(new THREE.Vector3());
  const gomuSoftLockRef = useRef<THREE.Mesh>(null);
  const gomuHighlightRef = useRef<THREE.InstancedMesh>(null);
  const gomuTargetRingRef = useRef<THREE.Mesh>(null);
  const gomuHeldRockRef = useRef<THREE.Mesh>(null);

  const phase = useGameStore((s) => s.phase);
  const combat = useGameStore((s) => s.combat);
  const isSailing = useGameStore((s) => s.isSailing);
  const hudMode = useGameStore((s) => s.hudMode);
  const ship = useGameStore((s) => s.ship);
  const activeCrewId = useGameStore((s) => s.activeCrewId);
  const companionStatuses = useGameStore((s) => s.companionStatuses);
  const db = useGameStore((s) => s.db);
  const story = useGameStore((s) => s.story);
  const saga2Biome = useGameStore((s) => s.saga2Biome);
  const openWorldFight = useGameStore((s) => s.openWorldFight);
  const showDamageVisuals = useGameStore((s) => s.showDamageVisuals);
  const dbCrew = db.crew;
  const saga2Spec = SAGA2_BIOMES[saga2Biome];
  const activeFighter = useMemo(
    () => dbCrew.find((c) => c.id === activeCrewId && c.recruited) ?? dbCrew.find((c) => c.role === 'captain') ?? dbCrew[0],
    [dbCrew, activeCrewId],
  );
  const companionCrew = useMemo(
    () => dbCrew.filter((c) => c.recruited && c.id !== activeFighter.id),
    [dbCrew, activeFighter.id],
  );
  const activeStoryAnchor = useMemo(() => {
    const beat = getActiveStoryBeat(db, story);
    return beat ? getBeatWorldAnchor(db, beat) : null;
  }, [db, story]);
  const storySpeakerPresence = useMemo(() => {
    const beat = getActiveStoryBeat(db, story);
    return beat ? resolveStorySpeaker(beat, db.crew, activeCrewId) : { kind: 'nobody' as const };
  }, [db, story, activeCrewId]);
  const storyStandInCrew = useMemo(() => {
    if (storySpeakerPresence.kind !== 'stand-in' || !storySpeakerPresence.crewId) return null;
    return db.crew.find((c) => c.id === storySpeakerPresence.crewId) ?? null;
  }, [db.crew, storySpeakerPresence]);
  const tutorialIslandMemo = useMemo(() => createTutorialIsland(), []);
  const allIslandsMemo = useMemo(
    () => [
      ...db.islands,
      ...TINY_INTERMEDIATE_ISLETS,
      tutorialIslandMemo,
      createSaga2PreviewIsland(saga2Biome),
    ],
    [db.islands, saga2Biome, tutorialIslandMemo],
  );
  const activeStoryAnchorY = useMemo(() => {
    if (!activeStoryAnchor) return 0.5;
    return Math.max(0.3, getWorldTerrainHeight(allIslandsMemo, activeStoryAnchor.x, activeStoryAnchor.z).height);
  }, [activeStoryAnchor, allIslandsMemo]);

  // Lightweight local accumulators for tutorial signals (avoids 60Hz Zustand churn)
  const tutMoveAccumRef = useRef(0);
  const tutCamAccumRef = useRef(0);
  const tutSailAccumRef = useRef(0);
  const screenOwnedInputRef = useRef(false);
  const suppressGomuUntilReleaseRef = useRef(false);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const state = useGameStore.getState();
    const saga2Isl = createSaga2PreviewIsland(state.saga2Biome);
    const islands = [...state.db.islands, ...TINY_INTERMEDIATE_ISLETS, tutorialIslandMemo, saga2Isl];
    simWorld.seaGatePushToastCooldown = Math.max(0, simWorld.seaGatePushToastCooldown - dt);

    // Advance day/night clock smoothly
    let nextTimeOfDay = state.timeOfDay;
    if (state.phase === 'playing' && !state.timePaused) {
      nextTimeOfDay = (state.timeOfDay + dt * 0.065) % 24;
    }

    // 1. TITLE SCREEN: Smooth atmospheric camera flyover around enlarged mountainous Windward Cay & Dawnbreaker
    if (state.phase === 'title') {
      const t = simWorld.elapsedTime * 0.14;
      const radius = 148;
      const camX = Math.sin(t) * radius;
      const camZ = 24 + Math.cos(t) * radius;
      camera.position.set(camX, 52 + Math.sin(t * 1.3) * 4.5, camZ);
      camera.lookAt(0, 11.5, 4);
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

    // 2. TACTICAL COMBAT CAMERA: Elevated isometric BG3 framing of island or floating ship-deck boarding arena
    if (state.phase === 'combat' && state.combat) {
      const ac = state.combat.arenaCenter;
      const isDeck = state.combat.arenaKind === 'ship-deck';
      const isBossTb = Boolean(state.combat.bossEncounter);
      const active = getActiveCombatant(state.combat);
      const focusX = isBossTb ? ac.x : active ? ac.x * 0.72 + active.position.x * 0.28 : ac.x;
      const focusZ = isBossTb ? ac.z : active ? ac.z * 0.72 + active.position.z * 0.28 : ac.z;
      const bossHeightOffset = isBossTb ? BOSS_TB_CAMERA_HEIGHT_OFFSET : 0;
      _camDesired.set(
        focusX + (isDeck ? 9.5 : isBossTb ? 11.5 : 10.5),
        ac.y + (isDeck ? 12.2 : 13.5) + bossHeightOffset,
        focusZ + (isDeck ? 14.5 : isBossTb ? 16.5 : 14.5),
      );
      _camTarget.set(focusX, ac.y + (isDeck ? 1.2 : isBossTb ? 1.8 : 1.1), focusZ);
      const damp = 1 - Math.exp(-6 * dt);
      if (camera.position.distanceTo(_camDesired) > 38) {
        camera.position.copy(_camDesired);
      } else {
        camera.position.lerp(_camDesired, damp);
      }
      if (simWorld.cameraShake > 0.01) {
        const shakeAmp = simWorld.cameraShake * state.uiPrefs.cameraShakeScale;
        if (shakeAmp > 0.001) {
          camera.position.x += (Math.random() - 0.5) * shakeAmp;
          camera.position.y += (Math.random() - 0.5) * shakeAmp;
        }
        simWorld.cameraShake *= Math.exp(-10 * dt);
      }
      camera.lookAt(_camTarget);
      return;
    }

    // 2A. DEDICATED SHIP-TO-SHIP NAVAL BATTLE SIMULATION & CAMERA
    if (state.phase === 'naval' && state.navalBattle) {
      const inpNaval = inputController.sampleAndConsume(dt);
      const throttle = -inpNaval.moveZ;
      const turn = -inpNaval.moveX;

      if (inpNaval.attackJustPressed) {
        state.fireNavalBroadside('cannonball');
      }
      if (inpNaval.power1JustPressed) {
        state.fireNavalBroadside('chain-shot');
      }
      if (inpNaval.power2JustPressed) {
        state.repairNavalHull();
      }
      if (inpNaval.interactJustPressed) {
        const nbNow = useGameStore.getState().navalBattle;
        if (nbNow && canBoardEnemyShip(nbNow, nbNow.selectedEnemyShipId).allowed) {
          state.boardEnemyShip(nbNow.selectedEnemyShipId ?? undefined);
          return;
        }
      }

      navalTickAccum.current += dt;
      if (navalTickAccum.current >= 0.055) {
        const stepDt = Math.min(0.11, navalTickAccum.current);
        navalTickAccum.current = 0;
        state.stepNavalBattle(stepDt, throttle, turn);
      }

      const nb = useGameStore.getState().navalBattle;
      if (nb) {
        const ox = nb.seaOrigin.x;
        const oz = nb.seaOrigin.z;
        const px = ox + nb.playerShip.x;
        const pz = oz + nb.playerShip.z;
        const sel =
          nb.enemyShips.find((s) => s.id === nb.selectedEnemyShipId && s.status === 'active') ??
          nb.enemyShips.find((s) => s.status === 'active');

        if (sel) {
          const ex = ox + sel.x;
          const ez = oz + sel.z;
          const midX = px * 0.58 + ex * 0.42;
          const midZ = pz * 0.58 + ez * 0.42;
          const dx = ex - px;
          const dz = ez - pz;
          const d = Math.max(1, Math.hypot(dx, dz));
          // Elevate camera behind Dawnbreaker angled toward the selected enemy warship
          _camDesired.set(
            px - (dx / d) * 26 + (-dz / d) * 10,
            19 + Math.min(8, d * 0.14),
            pz - (dz / d) * 26 + (dx / d) * 10,
          );
          _camTarget.set(midX, 2.2, midZ);
        } else {
          _camDesired.set(px + 20, 20, pz + 24);
          _camTarget.set(px, 2.2, pz);
        }
        camera.position.lerp(_camDesired, 1 - Math.exp(-5.5 * dt));
        camera.lookAt(_camTarget);
      }
      return;
    }

    // 3. PAUSED / GAMEOVER: Freeze physics
    if (state.phase !== 'playing' && state.phase !== 'escape') return;

    // Sample unified input. A screen that owns the controls gets a neutral snapshot so gravity still runs.
    const ownsInput = screenOwnsInput({
      phase: state.phase,
      activeStoryBeatModalId: state.activeStoryBeatModalId,
      tutorialActive: state.tutorial.active,
      tutorialPopupOpen: state.tutorial.popupOpen,
      pvpActive: state.pvpActive,
      activePanel: state.activePanel,
      pvpLobbyOpen: state.pvpLobbyOpen,
    });
    if (screenOwnedInputRef.current && !ownsInput) {
      inputController.flushForTransition();
      suppressGomuUntilReleaseRef.current = true;
    }
    screenOwnedInputRef.current = ownsInput;
    let inp = inputController.sampleAndConsume(dt);
    if (ownsInput) {
      const dialogueOnScreen = state.phase === 'playing' && Boolean(state.activeStoryBeatModalId);
      inp =
        state.activePanel && !dialogueOnScreen
          ? {
              ...NEUTRAL_INPUT,
              pauseJustPressed: inp.pauseJustPressed,
              menuMapJustPressed: inp.menuMapJustPressed,
            }
          : NEUTRAL_INPUT;
    } else if (suppressGomuUntilReleaseRef.current) {
      if (!inp.gomuGrappleHeld) suppressGomuUntilReleaseRef.current = false;
      else inp = { ...inp, gomuGrappleHeld: false, gomuGrappleJustPressed: false };
    }
    simWorld.cameraPitch = THREE.MathUtils.clamp(simWorld.cameraPitch + inp.orbitDeltaY, 0.16, 1.05);
    simWorld.cameraZoom = THREE.MathUtils.clamp(simWorld.cameraZoom + inp.zoomDelta, 7, 26);

    // PS5 DualSense Options button toggles unified Zelda Slate Menu; Touchpad/Create opens World Map
    if (inp.pauseJustPressed) {
      if (state.activePanel) {
        state.setActivePanel(null);
      } else {
        state.pauseGame();
      }
      return;
    }

    if (inp.menuMapJustPressed) {
      if (state.activePanel === 'map') {
        state.setActivePanel(null);
      } else {
        state.setActivePanel('map');
      }
      return;
    }

    // PS5 DualSense Target Lock / Free Aim toggle (e.g. R3)
    if (inp.gamepadAimToggleJustPressed && !state.activePanel && !state.isSailing) {
      state.toggleTargetLock();
    }

    if (inp.interactJustPressed && !state.activePanel) {
      // Context-gated Boss Ultimate [F] on foot when 100/100 ready: suppresses triggerNearbyInteraction()
      const activeBossRt = state.openWorldFight?.bossEncounter;
      if (!state.isSailing && activeBossRt) {
        if (activeBossRt.ultimateCutsceneActive) {
          return;
        }
        if (activeBossRt.ultimateReady) {
          state.triggerBossUltimate();
          return;
        }
      }
      if (state.isSailing) {
        const bonusesNow = computeCrewShipBonuses(state.db);
        const shipyardNow = computeShipyardNavalProfile({
          installedUpgrades: state.ship.upgradesInstalled,
          crewBonuses: bonusesNow,
        });
        const disabledShip = state.openSeaNaval.vessels.find(
          (v) =>
            v.status === 'disabled' &&
            Math.hypot(v.body.x - simWorld.shipHydro.x, v.body.z - simWorld.shipHydro.z) <=
              shipyardNow.grappleRange + 4,
        );
        if (disabledShip) {
          state.boardOpenSeaVessel(disabledShip.id);
          return;
        }
        const nearWreck = SHIPWRECK_DIVE_SITES.find(
          (s) =>
            !state.openSeaNaval.divedShipwreckIds.includes(s.id) &&
            Math.hypot(s.x - simWorld.shipHydro.x, s.z - simWorld.shipHydro.z) <= 18,
        );
        if (nearWreck) {
          state.diveShipwreckSite(nearWreck.id);
          return;
        }
      }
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
        if (isGruntIslandEncounter(curIsl.encounterId)) {
          // Grunt islands start fights from sight or strike, not the combat button.
        } else if (isBossIslandEncounter(curIsl.encounterId)) {
          state.openBossEncounterDialogue(curIsl.encounterId);
          return;
        } else {
          state.startCombatEncounter(curIsl.encounterId);
          return;
        }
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

    // 4. SAILING (BLACK FLAG 6DOF HYDRODYNAMICS, CREW STATIONS, WIND/CURRENTS & K-KEY WEAPON CYCLE)
    if (state.isSailing) {
      const shipyardProfile = computeShipyardNavalProfile({
        installedUpgrades: state.ship.upgradesInstalled,
        crewBonuses: bonuses,
      });
      const crewAssists = computeCrewNavalAssists(
        state.db.crew,
        state.openSeaNaval.assignedHelmsmanId,
      );
      const windSample = sampleWindAndSeaCurrent(
        simWorld.shipHydro.x,
        simWorld.shipHydro.z,
        simWorld.elapsedTime,
        state.weather,
      );
      // Align ship heading with current/wind for smooth speed boost (Navigator amplifies sea currents & tailwinds!)
      const shipFwdX = Math.sin(simWorld.shipHydro.yaw);
      const shipFwdZ = Math.cos(simWorld.shipHydro.yaw);
      const currentAlign = windSample.activeCurrent
        ? Math.max(0.25, shipFwdX * windSample.currentDirX + shipFwdZ * windSample.currentDirZ)
        : 0;
      const seaCurrentBoost = windSample.activeCurrent
        ? windSample.currentSurgeBoost * currentAlign * crewAssists.currentBoostMultiplier
        : 0;
      const windDot =
        shipFwdX * Math.sin(windSample.windDirRad) + shipFwdZ * Math.cos(windSample.windDirRad);
      const tailwindMultiplier =
        windDot > 0.25 ? 1 + (crewAssists.tailwindSpeedMultiplier - 1) * windDot : 1.0;

      state.setOpenSeaCurrentTelemetry(
        windSample.activeCurrent ? windSample.activeCurrent.name : null,
        windSample.activeCurrent
          ? Math.round(windSample.currentSpeedBonusKnots * crewAssists.currentBoostMultiplier)
          : 0,
      );

      // Step 6DOF Hydrodynamics Solver for Dawnbreaker first so camera swivels cleanly with ship yaw
      const prevShipYaw = simWorld.shipHydro.yaw;
      const rudder = -inp.moveX;
      const inCombatOrStorm = state.openSeaNaval.inCombat || state.weather === 'squall';
      const nextHydro = stepHydrodynamics6DOF(
        simWorld.shipHydro,
        {
          rudder,
          sailGear: simWorld.shipHydro.sailGear,
          maxCombatSpeed: shipyardProfile.baseSpeed,
          inCombatOrStorm,
          turnAuthorityMultiplier: crewAssists.turnAuthorityMultiplier,
          pivotBoostMultiplier: crewAssists.pivotBoostMultiplier,
          swayDampingMultiplier: crewAssists.swayDampingMultiplier,
          seaCurrentBoost,
          tailwindMultiplier,
        },
        {
          elapsedSec: simWorld.elapsedTime,
          waveFreqRad: 1.15 * Math.sqrt(weatherFactor),
          waveAmplitude: 0.48 * weatherFactor,
          waveDirectionRad: windSample.windDirRad,
        },
        dt,
      );
      const shipYawDelta = normalizeAngle(nextHydro.yaw - prevShipYaw);

      // Naval Combat & Utility Controls (PS5 D-Pad Up/Down speed, Triangle cycle, plus keyboard parity)
      if (!state.activePanel) {
        if (inp.sailUpJustPressed) state.stepOpenSeaSailGear(1);
        if (inp.sailDownJustPressed) state.stepOpenSeaSailGear(-1);
        if (inp.cycleNavalWeaponJustPressed) state.cycleOpenSeaWeaponOption();
        if (inp.mortarToggleJustPressed) state.toggleOpenSeaMortarAim();
        if (inp.spyglassToggleJustPressed) state.toggleOpenSeaSpyglass();
        state.setOpenSeaAiming(inp.navalAimHeld);
        state.setOpenSeaBracing(inp.jumpHeld);

        // Camera swivels smoothly with Dawnbreaker's rudder turn, auto-switches to the active firing station
        // (Bow / Starboard / Port / Stern / Mortar) when cycled via [K]/[M], and rotates manually with Q/E or mouse drag.
        const userRotatedCamera = Math.abs(inp.orbitDeltaX) > 0.015 || inp.cameraRotateX !== 0;
        const latestNaval = useGameStore.getState().openSeaNaval;
        const activeOption = getActiveNavalFiringOption(latestNaval);
        let autoAlignTargetYaw: number | null = null;
        if (!userRotatedCamera && latestNaval.manualWeaponLock) {
          let mortarTargetBearing: number | null = null;
          if (activeOption === 'mortar') {
            const targetShip =
              latestNaval.vessels.find(
                (v) => v.id === latestNaval.selectedVesselId && (v.status === 'active' || v.status === 'disabled'),
              ) ??
              latestNaval.vessels.find(
                (v) =>
                  v.status === 'active' &&
                  Math.hypot(v.body.x - nextHydro.x, v.body.z - nextHydro.z) <= 105,
              );
            if (targetShip) {
              const mdx = targetShip.body.x - nextHydro.x;
              const mdz = targetShip.body.z - nextHydro.z;
              if (mdx * mdx + mdz * mdz > 16) {
                mortarTargetBearing = Math.atan2(mdx, mdz);
              }
            }
          }
          autoAlignTargetYaw = getCameraYawForNavalFiringOption(
            activeOption,
            nextHydro.yaw,
            mortarTargetBearing,
          );
        }

        simWorld.cameraYaw = stepSailingCameraYaw({
          cameraYaw: simWorld.cameraYaw,
          shipYawDelta,
          manualOrbitDeltaX: inp.orbitDeltaX,
          keyRotateX: inp.cameraRotateX,
          dt,
          autoAlignTargetYaw,
          autoAlignSpeed: 9.0,
        });
        const camLookYaw = normalizeAngle(simWorld.cameraYaw + Math.PI);
        if (userRotatedCamera || !latestNaval.manualWeaponLock) {
          const activeSector = resolveCameraWeaponSector(camLookYaw, nextHydro.yaw);
          if (activeSector !== latestNaval.activeSector || (userRotatedCamera && latestNaval.manualWeaponLock)) {
            state.setOpenSeaActiveSector(activeSector, userRotatedCamera);
          }
        }

        // Update Mortar impact offset along camera look direction when Mortar Aim is active
        if (useGameStore.getState().openSeaNaval.mortarAimActive) {
          const mortarRange = THREE.MathUtils.clamp(64 - simWorld.cameraPitch * 34, 24, 92);
          state.setOpenSeaMortarOffset(
            Math.sin(camLookYaw) * mortarRange,
            Math.cos(camLookYaw) * mortarRange,
          );
        }

        // Spyglass Reconnaissance: inspect closest warship along camera sightline
        if (state.openSeaNaval.spyglassActive) {
          let bestId: string | null = null;
          let bestAngle = 0.42;
          for (const v of state.openSeaNaval.vessels) {
            if (v.status === 'sunk' || v.status === 'captured') continue;
            const dx = v.body.x - nextHydro.x;
            const dz = v.body.z - nextHydro.z;
            const d = Math.hypot(dx, dz);
            if (d > 240) continue;
            const bearing = Math.atan2(dx, dz);
            const angErr = Math.abs(normalizeAngle(bearing - camLookYaw));
            if (angErr < bestAngle) {
              bestAngle = angErr;
              bestId = v.id;
            }
          }
          state.setOpenSeaSpyglassTarget(bestId);
        }

        // Fire Active Directional Weapon (Left-Click / J) or Swivel Gun (Shift)
        if (inp.swivelJustPressed) {
          state.fireOpenSeaWeapon('swivel');
        } else if (inp.navalFireJustPressed) {
          state.fireOpenSeaWeapon('sector');
        }
      } else {
        // Still swivel camera gently with hull drift even if a menu is open
        simWorld.cameraYaw = normalizeAngle(simWorld.cameraYaw + shipYawDelta);
      }

      // Coastline collision + Locked Ocean Iron Sea-Gate barrier enforcement
      const terrainAtNext = getWorldTerrainHeight(islands, nextHydro.x, nextHydro.z).height;
      let blockedBySeaGate: { reason?: string; name: string } | null = null;
      const seaGates = getSeaGateWorldBarriers(state.db, state.story);
      for (const gate of seaGates) {
        if (gate.unlocked) continue;
        const gdx = nextHydro.x - gate.x;
        const gdz = nextHydro.z - gate.z;
        const sinG = Math.sin(gate.yaw);
        const cosG = Math.cos(gate.yaw);
        const alongForward = gdx * sinG + gdz * cosG;
        const acrossWidth = gdx * cosG - gdz * sinG;
        if (Math.abs(alongForward) < 7.5 && Math.abs(acrossWidth) < gate.width * 0.56) {
          blockedBySeaGate = { reason: gate.reason, name: gate.name };
          break;
        }
      }

      if (blockedBySeaGate) {
        nextHydro.x = simWorld.shipHydro.x;
        nextHydro.z = simWorld.shipHydro.z;
        nextHydro.surgeSpeed *= -0.35;
        if (simWorld.seaGatePushToastCooldown <= 0) {
          simWorld.seaGatePushToastCooldown = 3.2;
          state.pushToast(
            `${blockedBySeaGate.name} Sealed: ${blockedBySeaGate.reason ?? 'Complete current arc to unlock sea gate.'}`,
            'crimson',
          );
        }
      } else if (terrainAtNext < 0.25) {
        nextHydro.x = THREE.MathUtils.clamp(nextHydro.x, SUNCREST_WORLD_BOUNDS.minX, SUNCREST_WORLD_BOUNDS.maxX);
        nextHydro.z = THREE.MathUtils.clamp(nextHydro.z, SUNCREST_WORLD_BOUNDS.minZ, SUNCREST_WORLD_BOUNDS.maxZ);
      } else {
        nextHydro.x = simWorld.shipHydro.x;
        nextHydro.z = simWorld.shipHydro.z;
        nextHydro.surgeSpeed *= -0.22;
      }

      // Preserve any sail-gear change triggered during the frame so hydrodynamics never reverts W/S input
      nextHydro.sailGear = simWorld.shipHydro.sailGear;
      simWorld.shipHydro = nextHydro;
      const waveY = getWaveHeight(nextHydro.x, nextHydro.z, simWorld.elapsedTime, weatherFactor);
      simWorld.shipPos.x = nextHydro.x;
      simWorld.shipPos.y = waveY + 0.16 + nextHydro.heave * 0.35;
      simWorld.shipPos.z = nextHydro.z;
      simWorld.shipYaw = nextHydro.yaw;
      simWorld.shipSpeed = nextHydro.surgeSpeed;
      simWorld.shipPitch = nextHydro.pitch;
      simWorld.shipRoll = nextHydro.roll;
      simWorld.sailOpen = nextHydro.sailGear !== 'stopped';

      simWorld.playerPos.x = simWorld.shipPos.x;
      simWorld.playerPos.y = simWorld.shipPos.y + 1.5;
      simWorld.playerPos.z = simWorld.shipPos.z;
      simWorld.playerYaw = simWorld.shipYaw;
      simWorld.playerMode = 'sail';
      simWorld.staminaLive = Math.min(simWorld.maxStaminaLive, simWorld.staminaLive + 22 * dt);

      // Track sailing progress for Tutorial Mission 4 without 60Hz Zustand churn
      if (state.tutorial.active && !state.tutorial.completedObjectives.sail_north) {
        const sailStep = Math.abs(nextHydro.surgeSpeed) * dt;
        if (sailStep > 0.01) {
          tutSailAccumRef.current += sailStep;
          if (tutSailAccumRef.current >= 4.0) {
            state.recordTutorialSignal({ type: 'sailed_distance', amount: tutSailAccumRef.current });
            tutSailAccumRef.current = 0;
          }
        }
      }

      // Step Seamless Open-Sea Warships, Projectiles, Barrels, Wanted Hunters & Fleet at ~16Hz
      navalTickAccum.current += dt;
      if (navalTickAccum.current >= 0.06) {
        const stepDt = Math.min(0.12, navalTickAccum.current);
        navalTickAccum.current = 0;
        state.stepOpenSeaNaval(stepDt, weatherFactor);
      }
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

      // Track live movement state for Stillness Focus & Gilded Execution cancel-on-move
      simWorld.isPlayerMoving = Math.hypot(wishX, wishZ) > 0.08;

      // Update Free-Aim world ground point via pointer raycast when in open-world combat without Target Lock
      if (state.openWorldFight && !state.lockOnEnabled && !state.activePanel) {
        if (inp.pointerOverCanvas) {
          freeAimNdc.current.set(inp.pointerNdcX, inp.pointerNdcY);
          freeAimPlane.current.set(new THREE.Vector3(0, 1, 0), -simWorld.playerPos.y);
          freeAimRaycaster.current.setFromCamera(freeAimNdc.current, camera);
          if (freeAimRaycaster.current.ray.intersectPlane(freeAimPlane.current, freeAimHit.current)) {
            const dx = freeAimHit.current.x - simWorld.playerPos.x;
            const dz = freeAimHit.current.z - simWorld.playerPos.z;
            const d = Math.hypot(dx, dz);
            const maxAim = 22;
            const scale = d > maxAim ? maxAim / d : 1;
            simWorld.freeAimWorldPos = {
              x: simWorld.playerPos.x + dx * scale,
              y: simWorld.playerPos.y,
              z: simWorld.playerPos.z + dz * scale,
            };
          }
        } else {
          simWorld.freeAimWorldPos = {
            x: simWorld.playerPos.x + Math.sin(simWorld.playerYaw) * 8,
            y: simWorld.playerPos.y,
            z: simWorld.playerPos.z + Math.cos(simWorld.playerYaw) * 8,
          };
        }
      } else {
        simWorld.freeAimWorldPos = null;
      }

      const activeBossRuntime = state.openWorldFight?.bossEncounter ?? null;
      const inBossCutscene = Boolean(activeBossRuntime?.ultimateCutsceneActive);

      // Tick boss-scoped transient combat timers
      simWorld.bossDodgeRecoveryTimer = Math.max(0, simWorld.bossDodgeRecoveryTimer - dt);
      simWorld.bossHitStunTimer = Math.max(0, simWorld.bossHitStunTimer - dt);
      simWorld.bossFlipPeakTimer = Math.max(0, simWorld.bossFlipPeakTimer - dt);
      simWorld.bossMidAirHoverTimer = Math.max(0, simWorld.bossMidAirHoverTimer - dt);
      simWorld.bossSlowMoTimer = Math.max(0, simWorld.bossSlowMoTimer - dt);

      // Gomu-Gomu (Gumi no Fruit) Gear cycling, stamina drain & Rocket grapple
      const activeActorForGomu = getActiveCrewMember(state.db, state.activeCrewId);
      const gomuEnabled = !state.isSailing && !state.activePanel && isGomuUser(activeActorForGomu);
      const gomuMaxDist = gomuReach(activeActorForGomu.level);
      simWorld.gomuArmVisualTimer = Math.max(0, simWorld.gomuArmVisualTimer - dt);
      simWorld.gomuSpringBackDist = THREE.MathUtils.lerp(simWorld.gomuSpringBackDist, 0, Math.min(1, dt * 3.5));

      if (gomuEnabled) {
        const pickFwdX = Math.sin(simWorld.playerYaw);
        const pickFwdZ = Math.cos(simWorld.playerYaw);
        const aimTarget = selectGomuAimTarget({
          origin: simWorld.playerPos,
          forwardX: pickFwdX,
          forwardZ: pickFwdZ,
          enemies: state.openWorldFight?.enemies ?? [],
          lockedTargetId: state.lockOnEnabled ? state.lockedTargetId : null,
          anchors: Object.values(simWorld.grappleAnchorsByIsland).flat(),
          enemyAttachY: CHARACTER_ATTACH_Y,
          maxDist: gomuMaxDist,
        });
        simWorld.gomuAimTarget = aimTarget;
        simWorld.gomuSoftLockPos = aimTarget ? { x: aimTarget.x, y: aimTarget.y, z: aimTarget.z } : null;
        if (inp.gearCycleJustPressed || inp.gearResetJustPressed) {
          const nextGear = cycleGearState(simWorld.gomuGear, inp.gearResetJustPressed);
          simWorld.gomuGear = nextGear;
          state.pushToast(GEAR_PROFILES[nextGear].label, nextGear === 'GEAR_5' ? 'teal' : 'gold');
        }
        const gearStep = stepGearStamina({
          gear: simWorld.gomuGear,
          stamina: simWorld.staminaLive,
          maxStamina: simWorld.maxStaminaLive,
          dt,
        });
        simWorld.staminaLive = gearStep.stamina;
        if (gearStep.reverted) {
          simWorld.gomuGear = 'BASE';
          state.pushToast('Exhausted! Reverted to Base Form', 'crimson');
        }

        const gomuProfile = GEAR_PROFILES[simWorld.gomuGear];
        // Process queued Gomu Gomu no Gatling multi-hit flurry ticks
        if (simWorld.gomuGatlingHitsLeft > 0 && state.openWorldFight) {
          simWorld.gomuGatlingTickTimer -= dt;
          if (simWorld.gomuGatlingTickTimer <= 0) {
            simWorld.gomuGatlingHitsLeft -= 1;
            simWorld.gomuGatlingTickTimer = GOMU_GATLING_TICK_SEC;
            const tgt =
              state.openWorldFight.enemies.find(
                (e) => e.id === simWorld.gomuGatlingTargetId && e.hp > 0,
              ) ?? state.openWorldFight.enemies.find((e) => e.hp > 0);
            if (tgt) {
              const flurryDmg = Math.max(2, Math.round(3 * gomuProfile.damageMult));
              const jitterX = (Math.random() - 0.5) * 0.9;
              const jitterY = (Math.random() - 0.5) * 0.7;
              simWorld.gomuArmEndPos = { x: tgt.x + jitterX, y: tgt.y + CHARACTER_HIT_Y + jitterY, z: tgt.z };
              simWorld.gomuArmVisualTimer = 0.16;
              simWorld.gomuArmMode = 'gatling';
              simWorld.cameraShake = Math.max(simWorld.cameraShake, 0.16);
              soundFx.playSlash();
              useGameStore.setState((s) =>
                s.openWorldFight
                  ? {
                      openWorldFight: {
                        ...s.openWorldFight,
                        enemies: s.openWorldFight.enemies.map((e) =>
                          e.id === tgt.id
                            ? { ...e, hp: Math.max(0, e.hp - flurryDmg), hitFlashTimer: 0.12 }
                            : e,
                        ),
                      },
                    }
                  : s,
              );
            } else {
              simWorld.gomuGatlingHitsLeft = 0;
            }
          }
        }

        simWorld.gomuAiming = Boolean(inp.gomuAimHeld && !inBossCutscene);
        const aimRes = stepGomuAimGesture({
          aimHeld: inp.gomuAimHeld && !inBossCutscene,
          fireHeld: inp.gomuFireHeld && !inBossCutscene,
          fireJustPressed: inp.gomuFireJustPressed && !inBossCutscene,
          fireJustReleased: inp.gomuFireJustReleased && !inBossCutscene,
          arms: simWorld.gomuAim.arms,
          firePrevHeld: simWorld.gomuAim.firePrevHeld,
          holdSec: simWorld.gomuAim.holdSec,
          pressArm: simWorld.gomuAim.pressArm,
          dt,
        });
        simWorld.gomuAim = aimRes.next;
        if (aimRes.fireArm) {
          const lock = simWorld.gomuSoftLockPos;
          const enemies = state.openWorldFight?.enemies ?? [];
          const enemy = lock
            ? enemies.find((e) => e.hp > 0 && Math.hypot(e.x - lock.x, e.z - lock.z) < 1.2)
            : undefined;
          if (lock) {
            const aim = simWorld.gomuAimTarget;
            const kind = enemy ? 'enemy' : aim?.kind === 'rock' ? 'rock' : 'scenery';
            simWorld.gomuArms[aimRes.fireArm] = {
              grabbed: true,
              kind,
              enemyId: enemy?.id ?? null,
              rockId: kind === 'rock' ? aim?.id ?? null : null,
              target: { ...lock },
            };
            if (gomuGrabEffect(kind) === 'move-character') {
              simWorld.gomuGrappleAnchor = { ...lock };
              simWorld.gomuGrappleActive = true;
              simWorld.gomuArmMode = 'rocket';
              simWorld.gomuTension = gomuTetherTension(simWorld.playerPos, lock);
            } else if (kind === 'rock' && aim?.id) {
              const pose = gomuRockGrabKeepsWorldPose(lock);
              simWorld.gomuHeldRock = {
                id: aim.id,
                x: pose.x,
                y: pose.y,
                z: pose.z,
                vx: 0,
                vy: 0,
                vz: 0,
                held: true,
              };
              simWorld.gomuArmMode = 'rocket';
            }
          } else {
            simWorld.gomuAim.arms[aimRes.fireArm].grabbed = false;
          }
        }
        if (aimRes.tapSling) {
          const tapArm = simWorld.gomuArms.right.grabbed && !simWorld.gomuAim.arms.right.grabbed
            ? simWorld.gomuArms.right
            : simWorld.gomuArms.left.grabbed && !simWorld.gomuAim.arms.left.grabbed
              ? simWorld.gomuArms.left
              : null;
          if (tapArm?.kind === 'rock' && simWorld.gomuHeldRock?.held) {
            const rock = simWorld.gomuHeldRock;
            rock.held = false;
            rock.vx = Math.sin(simWorld.playerYaw) * 16;
            rock.vy = 6;
            rock.vz = Math.cos(simWorld.playerYaw) * 16;
          } else if (tapArm?.kind === 'enemy' && tapArm.enemyId && state.openWorldFight) {
            const enemy = state.openWorldFight.enemies.find((e) => e.id === tapArm.enemyId);
            if (enemy) {
              const launched = launchGrabbedEnemy({
                enemy,
                aimX: Math.sin(simWorld.playerYaw),
                aimZ: Math.cos(simWorld.playerYaw),
                speed: 18,
              });
              enemy.x += launched.vx * 0.2;
              enemy.z += launched.vz * 0.2;
            }
          } else if (tapArm?.target) {
            const launch = computeTensionLaunch({
              playerPos: simWorld.playerPos,
              anchorPos: tapArm.target,
              tension: simWorld.gomuTension,
              profile: gomuProfile,
            });
            simWorld.playerVel.x = launch.vx;
            simWorld.playerVel.y = launch.vy;
            simWorld.playerVel.z = launch.vz;
            simWorld.playerGrounded = false;
          }
          if (!simWorld.gomuAim.arms.right.grabbed) {
            simWorld.gomuArms.right = { grabbed: false, kind: null, enemyId: null, rockId: null, target: null };
          }
          if (!simWorld.gomuAim.arms.left.grabbed) {
            simWorld.gomuArms.left = { grabbed: false, kind: null, enemyId: null, rockId: null, target: null };
          }
          if (!simWorld.gomuArms.right.grabbed && !simWorld.gomuArms.left.grabbed) {
            simWorld.gomuGrappleActive = false;
            simWorld.gomuGrappleAnchor = null;
            simWorld.gomuArmEndPos = null;
            simWorld.gomuTension = 0;
          }
        }
        if (aimRes.releaseAll) {
          for (const arm of [simWorld.gomuArms.right, simWorld.gomuArms.left]) {
            if (arm.kind === 'enemy' && arm.enemyId && state.openWorldFight) {
              const enemy = state.openWorldFight.enemies.find((e) => e.id === arm.enemyId);
              if (enemy) {
                const launched = launchGrabbedEnemy({
                  enemy,
                  aimX: Math.sin(simWorld.playerYaw),
                  aimZ: Math.cos(simWorld.playerYaw),
                  speed: 18,
                });
                enemy.x += launched.vx * 0.2;
                enemy.z += launched.vz * 0.2;
              }
            }
          }
          if (simWorld.gomuHeldRock?.held) {
            const rock = simWorld.gomuHeldRock;
            const spd = 16;
            rock.held = false;
            rock.vx = Math.sin(simWorld.playerYaw) * spd;
            rock.vy = 6;
            rock.vz = Math.cos(simWorld.playerYaw) * spd;
          }
          simWorld.gomuArms.right = { grabbed: false, kind: null, enemyId: null, rockId: null, target: null };
          simWorld.gomuArms.left = { grabbed: false, kind: null, enemyId: null, rockId: null, target: null };
          simWorld.gomuGrappleActive = false;
          simWorld.gomuGrappleAnchor = null;
          simWorld.gomuArmEndPos = null;
          simWorld.gomuTension = 0;
        } else if (state.openWorldFight) {
          for (const arm of [simWorld.gomuArms.right, simWorld.gomuArms.left]) {
            if (arm.kind !== 'enemy' || !arm.enemyId) continue;
            const enemy = state.openWorldFight.enemies.find((e) => e.id === arm.enemyId && e.hp > 0);
            if (!enemy) continue;
            const dx = simWorld.playerPos.x - enemy.x;
            const dz = simWorld.playerPos.z - enemy.z;
            const dist = Math.hypot(dx, dz) || 1;
            enemy.x += (dx / dist) * Math.min(dist, 10 * dt);
            enemy.z += (dz / dist) * Math.min(dist, 10 * dt);
            arm.target = { x: enemy.x, y: enemy.y, z: enemy.z };
          }
        }

        if (simWorld.gomuAiming) {
          const sceneryPull = gomuAimSceneryPullTarget(simWorld.gomuArms);
          const drawnArm = simWorld.gomuArms.left.grabbed
            ? simWorld.gomuArms.left
            : simWorld.gomuArms.right.grabbed
              ? simWorld.gomuArms.right
              : null;
          if (sceneryPull) {
            simWorld.gomuGrappleAnchor = sceneryPull;
            simWorld.gomuGrappleActive = true;
            simWorld.gomuArmEndPos = { ...sceneryPull };
            simWorld.gomuArmMode = 'rocket';
            simWorld.gomuTension = gomuTetherTension(simWorld.playerPos, sceneryPull);
            const pulled = stepElasticSpringPull({
              playerPos: simWorld.playerPos,
              playerVel: simWorld.playerVel,
              anchorPos: sceneryPull,
              profile: { ...gomuProfile, springK: gomuProfile.springK * 0.28 },
              dt,
            });
            simWorld.playerVel.x = pulled.vx * 0.22;
            simWorld.playerVel.z = pulled.vz * 0.22;
          } else if (simWorld.gomuHeldRock?.held) {
            simWorld.gomuArmEndPos = {
              x: simWorld.gomuHeldRock.x,
              y: simWorld.gomuHeldRock.y,
              z: simWorld.gomuHeldRock.z,
            };
            simWorld.gomuArmMode = 'rocket';
          } else if (drawnArm?.target) {
            simWorld.gomuArmEndPos = { ...drawnArm.target };
            simWorld.gomuArmMode = 'rocket';
            simWorld.gomuArmVisualTimer = Math.max(simWorld.gomuArmVisualTimer, 0.12);
          }
          const holdingTarget = Boolean(
            simWorld.gomuGrappleActive ||
              simWorld.gomuHeldRock?.held ||
              simWorld.gomuArms.right.grabbed ||
              simWorld.gomuArms.left.grabbed,
          );
          const walkingBack =
            inp.moveZ > 0.25 ||
            (Math.sin(simWorld.playerYaw) * inp.moveX + Math.cos(simWorld.playerYaw) * inp.moveZ) < -0.25;
          const charged = simWorld.gomuLaunchCharge;
          const launchStep = stepGomuLaunchCharge({
            holdingTarget,
            jumpHeld: inp.jumpHeld,
            jumpJustReleased: inp.jumpJustReleased,
            charge: charged,
            walkingBack,
            dt,
          });
          simWorld.gomuLaunchCharge = launchStep.charge;
          if (inp.jumpHeld && holdingTarget) {
            simWorld.jumpBufferTimer = 0;
          }
          if (launchStep.fire) {
            const anchor =
              simWorld.gomuGrappleAnchor ??
              simWorld.gomuHeldRock ??
              simWorld.gomuArms.left.target ??
              simWorld.gomuArms.right.target;
            if (anchor) {
              const launch = computeTensionLaunch({
                playerPos: simWorld.playerPos,
                anchorPos: anchor,
                tension: Math.max(simWorld.gomuTension, charged * 7),
                profile: gomuProfile,
              });
              simWorld.playerVel.x = launch.vx;
              simWorld.playerVel.y = launch.vy;
              simWorld.playerVel.z = launch.vz;
              simWorld.playerGrounded = false;
              simWorld.gomuGrappleActive = false;
              simWorld.gomuGrappleAnchor = null;
              simWorld.gomuArms.right = { grabbed: false, kind: null, enemyId: null, rockId: null, target: null };
              simWorld.gomuArms.left = { grabbed: false, kind: null, enemyId: null, rockId: null, target: null };
              simWorld.gomuAim.arms.right.grabbed = false;
              simWorld.gomuAim.arms.left.grabbed = false;
              simWorld.gomuArmEndPos = null;
              simWorld.gomuTension = 0;
              simWorld.gomuLaunchCharge = 0;
              soundFx.playJump();
            }
            simWorld.jumpBufferTimer = 0;
          }
        }
        if (
          gomuShouldDropArms({
            arms: simWorld.gomuArms,
            heldRock: simWorld.gomuHeldRock,
          })
        ) {
          simWorld.gomuArms.right = { grabbed: false, kind: null, enemyId: null, rockId: null, target: null };
          simWorld.gomuArms.left = { grabbed: false, kind: null, enemyId: null, rockId: null, target: null };
          simWorld.gomuAim.arms.right.grabbed = false;
          simWorld.gomuAim.arms.left.grabbed = false;
          simWorld.gomuArmEndPos = null;
          simWorld.gomuGrappleActive = false;
          simWorld.gomuGrappleAnchor = null;
        }
        if (simWorld.gomuHeldRock && !simWorld.gomuHeldRock.held) {
          const rock = simWorld.gomuHeldRock;
          rock.vy -= 18 * dt;
          rock.x += rock.vx * dt;
          rock.y += rock.vy * dt;
          rock.z += rock.vz * dt;
          if (rock.y < 0.4) {
            rock.y = 0.4;
            rock.vx *= 0.35;
            rock.vz *= 0.35;
            rock.vy = 0;
          }
        }

        const r2Res = stepGomuR2Gesture({
          state: simWorld.gomuR2,
          held: inp.gomuGrappleHeld && !inBossCutscene,
          dt,
          elapsedTime: simWorld.elapsedTime,
          grounded: simWorld.playerGrounded,
          target: simWorld.gomuSoftLockPos,
          latched: simWorld.gomuGrappleActive,
        });
        simWorld.gomuR2 = r2Res.next;
        simWorld.gomuTwoHanded = r2Res.next.twoHandedActive || r2Res.action === 'double_yank';

        // Tap R2 (1-hand yank) or Double-Tap R2 (2-hand heavy yank): pull nearest enemy toward player
        if (r2Res.action === 'single_yank' || r2Res.action === 'double_yank') {
          const isHeavy = r2Res.action === 'double_yank';
          const enemies = state.openWorldFight?.enemies ?? [];
          const fwdX = Math.sin(simWorld.playerYaw);
          const fwdZ = Math.cos(simWorld.playerYaw);
          const targetEnemy = selectBestGrappleEnemy({
            origin: simWorld.playerPos,
            forwardX: fwdX,
            forwardZ: fwdZ,
            enemies,
            lockedTargetId: state.lockOnEnabled ? state.lockedTargetId : null,
            maxDist: gomuMaxDist,
          });
          if (targetEnemy) {
            const dx = simWorld.playerPos.x - targetEnemy.x;
            const dz = simWorld.playerPos.z - targetEnemy.z;
            const dist = Math.hypot(dx, dz) || 1;
            const pullFrac = isHeavy ? 0.68 : 0.45;
            const pullDmg = Math.max(2, Math.round((isHeavy ? 8 : 4) * gomuProfile.damageMult));
            simWorld.gomuArmEndPos = { x: targetEnemy.x, y: targetEnemy.y + CHARACTER_HIT_Y, z: targetEnemy.z };
            simWorld.gomuArmVisualTimer = isHeavy ? 0.34 : 0.24;
            simWorld.gomuArmMode = 'rocket';
            simWorld.gomuTwoHanded = isHeavy;
            simWorld.cameraShake = Math.max(simWorld.cameraShake, isHeavy ? 0.36 : 0.18);
            soundFx.playSlash();
            state.pushToast(isHeavy ? '2-Hand Heavy Yank!' : 'Gomu Yank!', isHeavy ? 'gold' : 'teal');
            useGameStore.setState((s) =>
              s.openWorldFight
                ? {
                    openWorldFight: {
                      ...s.openWorldFight,
                      enemies: s.openWorldFight.enemies.map((e) =>
                        e.id === targetEnemy.id
                          ? {
                              ...e,
                              x: e.x + (dx / dist) * Math.min(dist - 1.8, dist * pullFrac),
                              z: e.z + (dz / dist) * Math.min(dist - 1.8, dist * pullFrac),
                              hp: Math.max(0, e.hp - pullDmg),
                              hitFlashTimer: 0.16,
                            }
                          : e,
                      ),
                    },
                  }
                : s,
            );
          }
        }

        // Hold R2 (1-hand pull) or Double-Tap R2 & Hold (2-hand super slingshot)
        if (r2Res.action === 'single_pull' || r2Res.action === 'double_slingshot') {
          const isSlingshot = r2Res.action === 'double_slingshot';
          if (!simWorld.gomuGrappleActive) {
            const saved = simWorld.gomuR2.pressTarget;
            if (r2Res.canStartLatch && saved) {
              simWorld.gomuGrappleAnchor = saved;
              simWorld.gomuGrappleActive = true;
              simWorld.gomuR2 = { ...simWorld.gomuR2, pressUsed: true, pressLatched: true };
              simWorld.gomuArmMode = 'rocket';
              if (isSlingshot) {
                state.pushToast('2-Hand Slingshot Charging!', 'gold');
              }
            }
          }
          if (simWorld.gomuGrappleAnchor) {
            simWorld.gomuArmEndPos = simWorld.gomuGrappleAnchor;
            const springProfile = isSlingshot
              ? { ...gomuProfile, zipSpeedMult: gomuProfile.zipSpeedMult * 1.6 }
              : gomuProfile;
            const pulled = stepElasticSpringPull({
              playerPos: simWorld.playerPos,
              playerVel: simWorld.playerVel,
              anchorPos: simWorld.gomuGrappleAnchor,
              profile: springProfile,
              dt,
            });
            simWorld.playerVel.x = pulled.vx;
            simWorld.playerVel.y = pulled.vy;
            simWorld.playerVel.z = pulled.vz;
            simWorld.playerPos.x += pulled.vx * dt;
            simWorld.playerPos.y = Math.max(0.4, simWorld.playerPos.y + pulled.vy * dt);
            simWorld.playerPos.z += pulled.vz * dt;
            simWorld.playerGrounded = false;
            if (inp.jumpJustPressed) {
              const launch = computeApexSlingshotImpulse({
                playerPos: simWorld.playerPos,
                anchorPos: simWorld.gomuGrappleAnchor,
                profile: springProfile,
              });
              simWorld.playerVel.x += launch.vx;
              simWorld.playerVel.y = launch.vy;
              simWorld.playerVel.z += launch.vz;
              simWorld.gomuSpringBackDist = isSlingshot ? 6.0 : 4.2;
              simWorld.gomuGrappleActive = false;
              simWorld.gomuGrappleAnchor = null;
              simWorld.gomuTwoHanded = false;
              soundFx.playJump();
            }
          }
        } else if (r2Res.releaseLaunch && simWorld.gomuGrappleAnchor) {
          const launch = computeApexSlingshotImpulse({
            playerPos: simWorld.playerPos,
            anchorPos: simWorld.gomuGrappleAnchor,
            profile: { ...gomuProfile, zipSpeedMult: gomuProfile.zipSpeedMult * 1.75 },
          });
          simWorld.playerVel.x += launch.vx;
          simWorld.playerVel.y = launch.vy;
          simWorld.playerVel.z += launch.vz;
          simWorld.gomuSpringBackDist = 6.2;
          simWorld.gomuGrappleActive = false;
          simWorld.gomuGrappleAnchor = null;
          simWorld.gomuTwoHanded = false;
          soundFx.playJump();
        } else if (simWorld.gomuGrappleActive && !inp.gomuGrappleHeld && !inp.gomuAimHeld) {
          simWorld.gomuGrappleActive = false;
          simWorld.gomuGrappleAnchor = null;
          simWorld.gomuTwoHanded = false;
        }
      } else if (simWorld.gomuGrappleActive) {
        simWorld.gomuGrappleActive = false;
        simWorld.gomuGrappleAnchor = null;
      }
      if (!gomuEnabled) {
        simWorld.gomuSoftLockPos = null;
        simWorld.gomuAimTarget = null;
        simWorld.gomuAiming = false;
      }

      // Open-World Free-Roam Team Combat Hotkeys (J Strike, K Power 1, L Power 2, I Burst, U/Ctrl Dodge, Q/E Lock Cycle; R handled in App.tsx)
      if (state.openWorldFight && !state.activePanel && !inBossCutscene) {
        if (state.lockOnEnabled) {
          if (inp.targetCyclePrevJustPressed) state.cycleLockOnTarget(-1);
          if (inp.targetCycleNextJustPressed) state.cycleLockOnTarget(1);
        }
        const actor = getActiveCrewMember(state.db, state.activeCrewId);
        const slots = getFighterAttackSlots(actor, state.db.powers, state.db.weapons, state.db.classKits);
        if (inp.dodgeJustPressed && simWorld.bossHitStunTimer <= 0) {
          if (activeBossRuntime) {
            if (simWorld.playerGrounded) {
              if (simWorld.bossDodgeRecoveryTimer <= 0) {
                if (simWorld.staminaLive < BOSS_DODGE_CADENCE.staminaCost) {
                  state.pushToast('Low stamina for dodge!', 'gold');
                } else {
                  simWorld.staminaLive = Math.max(0, simWorld.staminaLive - BOSS_DODGE_CADENCE.staminaCost);
                  simWorld.bossDodgeRecoveryTimer = BOSS_DODGE_CADENCE.recoverySeconds;
                  simWorld.bossLastGroundDodgeTime = simWorld.elapsedTime;
                  state.openWorldDodge(wishX, wishZ);
                }
              }
            } else if (simWorld.bossAirDashesUsed < BOSS_AERIAL_KIT.maxAirDashes) {
              if (simWorld.staminaLive < BOSS_AERIAL_KIT.airDashStaminaCost) {
                state.pushToast('Low stamina for air dash!', 'gold');
              } else {
                const isFlipWindow =
                  simWorld.elapsedTime - simWorld.bossLastDoubleJumpTime <= BOSS_AERIAL_KIT.flipComboWindowSeconds;
                simWorld.staminaLive = Math.max(0, simWorld.staminaLive - BOSS_AERIAL_KIT.airDashStaminaCost);
                simWorld.bossAirDashesUsed += 1;
                simWorld.bossMidAirHoverTimer = BOSS_AERIAL_KIT.airDashHoverDuration;
                if (isFlipWindow) {
                  simWorld.bossFlipActive = true;
                  simWorld.bossFlipPeakTimer = 0.24;
                  state.openWorldDodge(wishX, wishZ, {
                    overrideIframeSeconds: BOSS_AERIAL_KIT.flipIframes,
                    dashDistanceScale: BOSS_AERIAL_KIT.airDashDistanceMult,
                  });
                } else {
                  state.openWorldDodge(wishX, wishZ, {
                    overrideIframeSeconds: BOSS_AERIAL_KIT.airDashIframes,
                    dashDistanceScale: BOSS_AERIAL_KIT.airDashDistanceMult,
                  });
                }
              }
            }
          } else {
            state.openWorldDodge(wishX, wishZ);
          }
        }
        if (simWorld.bossHitStunTimer <= 0) {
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
      }

      const slope = getWorldTerrainSlope(islands, simWorld.playerPos.x, simWorld.playerPos.z);
      const isClimbing = !inWater && simWorld.playerGrounded && slope > 0.72 && moveMag > 0.1 && simWorld.staminaLive > 4;

      if (inBossCutscene) {
        // Freeze player locomotion during Boss Ultimate cutscene
        simWorld.playerMode = 'walk';
      } else if (simWorld.dodgeDashTimer > 0) {
        // High-speed DBZ Vanish/Dash Burst
        simWorld.dodgeDashTimer = Math.max(0, simWorld.dodgeDashTimer - dt);
        let nextX = simWorld.playerPos.x + simWorld.dodgeDirX * simWorld.dodgeDashSpeed * dt;
        let nextZ = simWorld.playerPos.z + simWorld.dodgeDirZ * simWorld.dodgeDashSpeed * dt;
        if (activeBossRuntime) {
          const clamped = clampToBossArena({ x: nextX, z: nextZ }, activeBossRuntime.arena, dt);
          nextX = clamped.x;
          nextZ = clamped.z;
        }
        const resolvedDodge = resolveBuildingCollision(nextX, nextZ, islands);
        nextX = resolvedDodge.x;
        nextZ = resolvedDodge.z;
        const nextH = getWorldTerrainHeight(islands, nextX, nextZ).height;
        if (nextH > -0.2) {
          simWorld.playerPos.x = nextX;
          simWorld.playerPos.z = nextZ;
          if (simWorld.playerGrounded) {
            simWorld.playerPos.y = Math.max(0.3, nextH);
          } else {
            simWorld.playerPos.y = Math.max(nextH, simWorld.playerPos.y);
          }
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
        const feelSpeedMult = COMBAT_FEEL_PRESETS[state.combatFeelPreset].moveSpeedMult;
        const playerBuffSpeedMult = getBuffSpeedMultiplier(
          state.openWorldFight?.fighterBuffs?.[state.activeCrewId],
        );
        const bossRecoverySpeedMult =
          activeBossRuntime && simWorld.bossDodgeRecoveryTimer > 0
            ? BOSS_DODGE_CADENCE.recoverySpeedMult
            : 1.0;
        const bossHitStunMult = activeBossRuntime && simWorld.bossHitStunTimer > 0 ? 0.35 : 1.0;
        const baseSpeed = isClimbing
          ? 4.2
          : simWorld.playerMode === 'glide'
            ? 10.2
            : wantsRun
              ? 11.4
              : 7.0;
        const gomuSpeedMult = isGomuUser(getActiveCrewMember(state.db, state.activeCrewId))
          ? GEAR_PROFILES[simWorld.gomuGear].moveSpeedMult
          : 1.0;
        const speed =
          baseSpeed * feelSpeedMult * playerBuffSpeedMult * bossRecoverySpeedMult * bossHitStunMult * gomuSpeedMult;

        // Smooth damped knockback slide velocity on player (keeps player safely on walkable island terrain)
        const kbDecay = Math.exp(-KNOCKBACK_DAMPING_RATE * dt);
        const kbStepX = simWorld.playerKnockbackVel.x * dt;
        const kbStepZ = simWorld.playerKnockbackVel.z * dt;
        simWorld.playerKnockbackVel.x *= kbDecay;
        simWorld.playerKnockbackVel.z *= kbDecay;
        if (Math.hypot(simWorld.playerKnockbackVel.x, simWorld.playerKnockbackVel.z) < 0.08) {
          simWorld.playerKnockbackVel.x = 0;
          simWorld.playerKnockbackVel.z = 0;
        }

        let moveDx = wishX * speed * dt;
        let moveDz = wishZ * speed * dt;

        // Soft Tether (>22m) inside Boss Encounter Mode: dampen outward speed & pull gently inward
        if (activeBossRuntime) {
          const tether = evaluateBossSoftTether(
            { x: simWorld.playerPos.x + moveDx, z: simWorld.playerPos.z + moveDz },
            activeBossRuntime.arena,
          );
          if (tether.outsideSoftTether) {
            moveDx = moveDx * tether.speedMult + tether.inwardDir.x * 1.4 * dt;
            moveDz = moveDz * tether.speedMult + tether.inwardDir.z * 1.4 * dt;
          }
        }

        if (!simWorld.gomuGrappleActive) {
          const airborne = !simWorld.playerGrounded || simWorld.playerPos.y > terrainHere + 0.45;
          const carried = stepGomuCarryMomentum({
            vx: simWorld.playerVel.x,
            vz: simWorld.playerVel.z,
            dt,
            grounded: !airborne,
            attached: false,
          });
          simWorld.playerVel.x = carried.vx;
          simWorld.playerVel.z = carried.vz;
          if (airborne) {
            moveDx += carried.vx * dt;
            moveDz += carried.vz * dt;
          }
        }

        let nextX = simWorld.playerPos.x + moveDx + kbStepX;
        let nextZ = simWorld.playerPos.z + moveDz + kbStepZ;

        // Hard Ring (28m) cylindrical clamp + 2s fail-safe snap for Boss Encounter Mode
        if (activeBossRuntime) {
          const clamped = clampToBossArena(
            { x: nextX, z: nextZ },
            { ...activeBossRuntime.arena, playerOutsideHardTimer: simWorld.bossOutsideHardRingTimer },
            dt,
          );
          nextX = clamped.x;
          nextZ = clamped.z;
          simWorld.bossOutsideHardRingTimer = clamped.nextOutsideHardTimer;
        }

        const boardingDeck = state.openWorldFight?.boardingMeta
          ? state.openWorldFight.arenaCenter
          : null;
        if (boardingDeck) {
          const clamped = clampPointToShipDeck(nextX, nextZ, boardingDeck);
          nextX = clamped.x;
          nextZ = clamped.z;
        }
        let nextTerrainH = boardingDeck
          ? clampPointToShipDeck(nextX, nextZ, boardingDeck).y
          : getWorldTerrainHeight(islands, nextX, nextZ).height;
        if ((Math.abs(kbStepX) > 0.01 || Math.abs(kbStepZ) > 0.01) && nextTerrainH <= 0.25) {
          nextX = simWorld.playerPos.x + moveDx;
          nextZ = simWorld.playerPos.z + moveDz;
          nextTerrainH = getWorldTerrainHeight(islands, nextX, nextZ).height;
        }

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

        const resolvedWalk = resolveBuildingCollision(nextX, nextZ, islands);
        nextX = resolvedWalk.x;
        nextZ = resolvedWalk.z;
        simWorld.playerPos.x = nextX;
        simWorld.playerPos.z = nextZ;
        const launchSpeed = Math.hypot(simWorld.playerVel.x, simWorld.playerVel.y, simWorld.playerVel.z);
        if (launchSpeed < GOMU_LAUNCH_HIT_SPEED) simWorld.gomuLaunchStruck = [];
        if (state.openWorldFight && launchSpeed >= GOMU_LAUNCH_HIT_SPEED) {
          useGameStore.setState((s) =>
            s.openWorldFight
              ? {
                  openWorldFight: {
                    ...s.openWorldFight,
                    enemies: s.openWorldFight.enemies.map((e) => {
                      if (simWorld.gomuLaunchStruck.includes(e.id)) return e;
                      if (
                        !gomuLaunchHitsEnemy({
                          playerPos: simWorld.playerPos,
                          speed: launchSpeed,
                          enemy: e,
                        })
                      ) {
                        return e;
                      }
                      simWorld.gomuLaunchStruck.push(e.id);
                      return { ...e, hp: Math.max(0, e.hp - GOMU_LAUNCH_DAMAGE), hitFlashTimer: 0.12 };
                    }),
                  },
                }
              : s,
          );
        }
        const stepDist = Math.hypot(wishX, wishZ) * speed * dt;
        simWorld.walkDistance += stepDist;

        if (state.phase === 'escape' && state.escapeState && !state.escapeState.outcome && !state.escapeState.pendingArena) {
          const island = islands.find((i) => i.id === state.escapeState!.islandId) ?? islands[0];
          const pier = getIslandDockWorldPos(island);
          const forkKey = `${state.escapeState.turn}:${state.escapeState.activeSquadIndex}:${state.escapeState.currentChoices.map((c) => c.id).join(',')}`;
          if (simWorld.escapeForkKey !== forkKey) {
            simWorld.escapeForkKey = forkKey;
            simWorld.escapeForks = placeEscapeForkMarkers(simWorld.playerPos, pier, state.escapeState.currentChoices);
            simWorld.escapeForkLock = false;
          }
          if (!simWorld.escapeForkLock) {
            const hit = simWorld.escapeForks.find(
              (fork) => Math.hypot(fork.x - simWorld.playerPos.x, fork.z - simWorld.playerPos.z) <= 2.4,
            );
            if (hit) {
              simWorld.escapeForkLock = true;
              state.chooseEscapeAction(hit.id);
            }
          }
        } else if (state.phase !== 'escape') {
          simWorld.escapeForks = [];
          simWorld.escapeForkKey = '';
        }

        // Track Tutorial Mission 1 signals (walk, camera look/turn, jump/sprint) with throttled dispatch
        if (state.tutorial.active) {
          if (!state.tutorial.completedObjectives.move_around && stepDist > 0.01) {
            tutMoveAccumRef.current += stepDist;
            if (tutMoveAccumRef.current >= 0.4) {
              state.recordTutorialSignal({ type: 'moved', amount: tutMoveAccumRef.current });
              tutMoveAccumRef.current = 0;
            }
          }
          if (!state.tutorial.completedObjectives.rotate_camera) {
            const camDelta =
              Math.abs(inp.orbitDeltaX) +
              Math.abs(inp.orbitDeltaY) +
              Math.abs(inp.cameraRotateX) * dt * 2.2 +
              Math.abs(inp.moveX) * dt * 1.3;
            if (camDelta > 0.005) {
              tutCamAccumRef.current += camDelta;
              if (tutCamAccumRef.current >= 0.08) {
                state.recordTutorialSignal({ type: 'camera_rotated', amount: tutCamAccumRef.current });
                tutCamAccumRef.current = 0;
              }
            }
          }
          if (!state.tutorial.completedObjectives.jump_or_sprint && (inp.jumpJustPressed || wantsRun)) {
            state.recordTutorialSignal({ type: 'jumped_or_sprinted' });
          }
        }

        // Coyote time
        if (simWorld.playerGrounded) {
          simWorld.coyoteTimer = 0.11;
        } else {
          simWorld.coyoteTimer = Math.max(0, simWorld.coyoteTimer - dt);
        }

        // Jump, Boss Double-Jump / Acrobatic Flip, OR mid-air Glide toggle
        if (simWorld.jumpBufferTimer > 0 && simWorld.coyoteTimer > 0) {
          simWorld.playerVel.y = 9.2;
          simWorld.playerGrounded = false;
          simWorld.coyoteTimer = 0;
          simWorld.jumpBufferTimer = 0;
          simWorld.bossJumpsUsed = 1;
          simWorld.playerMode = 'jump';
          // Acrobatic Flip when jumping within 0.10s of a ground dodge during Boss Encounter
          if (
            activeBossRuntime &&
            simWorld.elapsedTime - simWorld.bossLastGroundDodgeTime <= BOSS_AERIAL_KIT.flipComboWindowSeconds
          ) {
            simWorld.bossFlipActive = true;
            simWorld.bossFlipPeakTimer = 0.24;
            simWorld.playerVel.y = 9.8;
            useGameStore.setState((s) =>
              s.openWorldFight
                ? {
                    openWorldFight: {
                      ...s.openWorldFight,
                      dodgeIframeTimer: Math.max(
                        s.openWorldFight.dodgeIframeTimer,
                        BOSS_AERIAL_KIT.flipIframes,
                      ),
                    },
                  }
                : s,
            );
          }
          soundFx.playJump();
        } else if (
          activeBossRuntime &&
          !simWorld.playerGrounded &&
          inp.jumpJustPressed &&
          simWorld.bossJumpsUsed < 1 + BOSS_AERIAL_KIT.maxExtraJumps
        ) {
          // Boss-scoped Double Jump (second jump at 0.85x impulse)
          simWorld.playerVel.y = 9.2 * BOSS_AERIAL_KIT.doubleJumpImpulseMult;
          simWorld.bossJumpsUsed += 1;
          simWorld.bossLastDoubleJumpTime = simWorld.elapsedTime;
          simWorld.jumpBufferTimer = 0;
          simWorld.playerMode = 'jump';
          soundFx.playJump();
        } else if (
          !activeBossRuntime &&
          !simWorld.playerGrounded &&
          inp.jumpJustPressed &&
          simWorld.playerPos.y > floorY + 1.1 &&
          simWorld.staminaLive > 6
        ) {
          simWorld.playerMode = simWorld.playerMode === 'glide' ? 'jump' : 'glide';
          soundFx.playJump();
        }

        // Gravity / Glide descent (with boss mid-air dash hover damping)
        if (!simWorld.playerGrounded) {
          if (simWorld.playerMode === 'glide' && simWorld.staminaLive > 2) {
            simWorld.playerVel.y = Math.max(-2.1, simWorld.playerVel.y - 6.5 * dt);
            simWorld.staminaLive = Math.max(0, simWorld.staminaLive - 10 * dt);
          } else {
            if (simWorld.playerMode === 'glide') simWorld.playerMode = 'jump';
            const gomuGravScale = isGomuUser(getActiveCrewMember(state.db, state.activeCrewId))
              ? GEAR_PROFILES[simWorld.gomuGear].gravityScale
              : 1.0;
            const gravScale =
              (activeBossRuntime && simWorld.bossMidAirHoverTimer > 0
                ? BOSS_AERIAL_KIT.airDashHoverGravityMult
                : 1.0) * gomuGravScale;
            simWorld.playerVel.y -= 24 * gravScale * dt;
          }
        }

        simWorld.playerPos.y += simWorld.playerVel.y * dt;

        if (simWorld.playerPos.y <= floorY + 0.04 && floorY > waterHere - 0.3) {
          simWorld.playerPos.y = floorY;
          const gomuRest = isGomuUser(getActiveCrewMember(state.db, state.activeCrewId))
            ? GEAR_PROFILES[simWorld.gomuGear].restitution
            : 0;
          if (gomuRest >= 0.5 && simWorld.playerVel.y < -3.5) {
            simWorld.playerVel.y = Math.min(18, Math.abs(simWorld.playerVel.y) * gomuRest);
            simWorld.playerGrounded = false;
            simWorld.cameraShake = Math.max(simWorld.cameraShake, 0.22);
            soundFx.playJump();
          } else {
            simWorld.playerVel.y = 0;
            simWorld.playerGrounded = true;
            simWorld.bossJumpsUsed = 0;
            simWorld.bossAirDashesUsed = 0;
          }
          if (simWorld.bossFlipActive) {
            simWorld.bossFlipActive = false;
            simWorld.bossDodgeRecoveryTimer = Math.max(
              simWorld.bossDodgeRecoveryTimer,
              BOSS_AERIAL_KIT.flipLandingRecoverySeconds,
            );
          }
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
    const activeBeatForSpeaker = getActiveStoryBeat(latestState.db, latestState.story);
    const speakerPresence = activeBeatForSpeaker
      ? resolveStorySpeaker(activeBeatForSpeaker, latestState.db.crew, latestState.activeCrewId)
      : { kind: 'nobody' as const };
    const speakerAnchor = activeBeatForSpeaker
      ? getBeatWorldAnchor(latestState.db, activeBeatForSpeaker)
      : null;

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
      } else if (
        speakerPresence.kind === 'crewmate' &&
        speakerPresence.crewId === ally.id &&
        speakerAnchor &&
        !latestState.isSailing &&
        !latestState.openWorldFight
      ) {
        comp.behavior = 'roam';
        comp.gatherTargetNodeId = null;
        comp.x = speakerAnchor.x;
        comp.z = speakerAnchor.z;
        comp.y = Math.max(0.35, getWorldTerrainHeight(islands, speakerAnchor.x, speakerAnchor.z).height);
        const faceX = simWorld.playerPos.x - speakerAnchor.x;
        const faceZ = simWorld.playerPos.z - speakerAnchor.z;
        if (faceX * faceX + faceZ * faceZ > 0.04) {
          comp.yaw = Math.atan2(faceX, faceZ);
        }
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
        const allyKit = getClassKitForFighter(ally, latestState.db.classKits);
        const desiredDist =
          allyKit.engagementBand === 'long'
            ? 10.0
            : allyKit.engagementBand === 'mid'
              ? 6.5
              : 2.35;
        const kiteFloor =
          allyKit.engagementBand === 'long'
            ? 5.5
            : allyKit.engagementBand === 'mid'
              ? 3.6
              : 0;
        const allyBuffs = latestState.openWorldFight.fighterBuffs?.[ally.id];
        const moveSpd =
          Math.max(4.6, (ally.stats.speed / 12) * 5.2) * getBuffSpeedMultiplier(allyBuffs);

        // Strategic Smash-style Power-Up Hunting for AI Companions
        const allyPowerUpDecision = evaluateAiPowerUpTarget({
          fighterPos: comp,
          hp: ally.stats.hp,
          maxHp: ally.stats.maxHp,
          role: ally.role,
          enemyPos: targetEnemy,
          powerUps: latestState.openWorldFight.powerUps,
          activeBuffs: allyBuffs,
          maxChaseDistance: 15,
        });

        let vx = 0;
        let vz = 0;
        let desiredYaw = Math.atan2(dx, dz);
        if (allyPowerUpDecision) {
          const pdx = allyPowerUpDecision.pickup.x - comp.x;
          const pdz = allyPowerUpDecision.pickup.z - comp.z;
          const pDist = Math.hypot(pdx, pdz) || 0.01;
          vx = (pdx / pDist) * moveSpd * 1.18;
          vz = (pdz / pDist) * moveSpd * 1.18;
          desiredYaw = Math.atan2(pdx, pdz);
        } else if (dist > desiredDist + 0.45) {
          vx = (dx / dist) * moveSpd;
          vz = (dz / dist) * moveSpd;
        } else if (kiteFloor > 0 && dist < kiteFloor) {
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

        // Physical damped knockback velocity on companion
        const compKbDecay = Math.exp(-KNOCKBACK_DAMPING_RATE * dt);
        const kbX = comp.kbVx ?? 0;
        const kbZ = comp.kbVz ?? 0;
        comp.kbVx = Math.abs(kbX * compKbDecay) < 0.08 ? 0 : kbX * compKbDecay;
        comp.kbVz = Math.abs(kbZ * compKbDecay) < 0.08 ? 0 : kbZ * compKbDecay;

        const nx = comp.x + (vx + kbX) * dt;
        const nz = comp.z + (vz + kbZ) * dt;
        const nh = getWorldTerrainHeight(islands, nx, nz).height;
        if (nh > 0.22) {
          comp.x = nx;
          comp.z = nz;
          comp.y = nh;
          comp.walkDistance += Math.hypot(vx, vz) * dt;
        }
        comp.yaw = dampAngle(comp.yaw, desiredYaw, 12, dt);
      } else {
        const aut = latestState.crewAutonomy[ally.id];
        if (
          aut &&
          (aut.assignment === 'captain-order' || aut.assignment === 'autonomous-breakoff') &&
          aut.targetWorldPos
        ) {
          // AUTONOMOUS / CAPTAIN-ORDERED SPLIT MISSION: Walk physically to target island district!
          comp.behavior = 'split_mission';
          comp.gatherTargetNodeId = null;
          const dx = aut.targetWorldPos.x - comp.x;
          const dz = aut.targetWorldPos.z - comp.z;
          const d = Math.hypot(dx, dz);
          if (d > 2.4) {
            const spd = aut.assignment === 'autonomous-breakoff' ? 7.2 : 6.4;
            const step = Math.min(d - 1.8, spd * dt);
            const nx = comp.x + (dx / d) * step;
            const nz = comp.z + (dz / d) * step;
            const nh = getWorldTerrainHeight(islands, nx, nz).height;
            comp.x = nx;
            comp.z = nz;
            comp.y = Math.max(0.35, nh);
            comp.yaw = dampAngle(comp.yaw, Math.atan2(dx, dz), 9, dt);
            comp.walkDistance += step;
          } else {
            // Patrol / work around the mission district landmark
            comp.wanderAngle += dt * 0.9;
            const px = aut.targetWorldPos.x + Math.sin(comp.wanderAngle) * 2.2;
            const pz = aut.targetWorldPos.z + Math.cos(comp.wanderAngle) * 2.2;
            const pdx = px - comp.x;
            const pdz = pz - comp.z;
            const pd = Math.hypot(pdx, pdz);
            if (pd > 0.15) {
              const step = Math.min(pd, 2.4 * dt);
              const nx = comp.x + (pdx / pd) * step;
              const nz = comp.z + (pdz / pd) * step;
              comp.x = nx;
              comp.z = nz;
              comp.y = Math.max(0.35, getWorldTerrainHeight(islands, nx, nz).height);
              comp.yaw = dampAngle(comp.yaw, Math.atan2(pdx, pdz), 7, dt);
              comp.walkDistance += step;
            }
          }
        } else if (aut && aut.assignment === 'returning') {
          // RETURNING TO CREW: Sprint back toward Captain across the island to physically rejoin!
          comp.behavior = 'returning';
          comp.gatherTargetNodeId = null;
          const dx = simWorld.playerPos.x - comp.x;
          const dz = simWorld.playerPos.z - comp.z;
          const d = Math.hypot(dx, dz);
          if (d > 2.8) {
            const step = Math.min(d - 2.0, 8.2 * dt);
            const nx = comp.x + (dx / d) * step;
            const nz = comp.z + (dz / d) * step;
            comp.x = nx;
            comp.z = nz;
            comp.y = Math.max(0.35, getWorldTerrainHeight(islands, nx, nz).height);
            comp.yaw = dampAngle(comp.yaw, Math.atan2(dx, dz), 11, dt);
            comp.walkDistance += step;
          }
        } else {
          // ISLAND EXPLORATION: Auto-Gather nearby resource nodes OR roam naturally around player!
          const distToPlayer = Math.hypot(simWorld.playerPos.x - comp.x, simWorld.playerPos.z - comp.z);
          if (distToPlayer > 36) {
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
      }

      // Apply 60Hz transform directly to the companion's 3D group
      const grp = companionRefs.current[ally.id];
      if (grp) {
        const bob =
          comp.behavior === 'roam' ||
          comp.behavior === 'gather' ||
          comp.behavior === 'combat' ||
          comp.behavior === 'split_mission' ||
          comp.behavior === 'returning'
            ? Math.abs(Math.sin(comp.walkDistance * 2.2)) * 0.1
            : 0;
        const lungePop = comp.lungeTimer > 0 ? 0.32 : 0;
        grp.position.set(comp.x, comp.y + bob + lungePop, comp.z);
        grp.rotation.set(comp.behavior === 'ko' ? 1.35 : 0, comp.yaw, 0);
      }
    });

    // 4A-2. CREW AUTONOMY & SPLIT-OFF MISSION PROGRESSION (~1Hz tick on islands)
    if (!latestState.isSailing && !latestState.openWorldFight && !latestState.activePanel) {
      autonomyTickAccum.current += dt;
      if (autonomyTickAccum.current >= 1.0) {
        const stepDt = Math.min(2.0, autonomyTickAccum.current);
        autonomyTickAccum.current = 0;
        latestState.stepCrewAutonomySim(stepDt);
      }
    }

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

        // Trigger ready autonomous AI Crew Companion actions using fighting-style kit band
        for (const ally of recruitedAllies) {
          if (ally.stats.hp <= 0) continue;
          const comp = simWorld.companions[ally.id];
          if (!comp || comp.attackCooldown > 0) continue;
          const allyKit = getClassKitForFighter(ally, latestState.db.classKits);
          const isSupport =
            allyKit.id === 'tide-mender' ||
            allyKit.id === 'hearth-striker' ||
            allyKit.id === 'shanty-weaver';
          const needsHeal =
            isSupport &&
            latestState.db.crew.some(
              (m) => m.recruited && m.stats.hp > 0 && m.stats.hp < m.stats.maxHp * 0.72,
            );
          const allyRange =
            allyKit.engagementBand === 'long'
              ? 14.5
              : allyKit.engagementBand === 'mid'
                ? 11.5
                : 4.2;
          const enemyInRange = livingEnemies.some(
            (e) => Math.hypot(e.x - comp.x, e.z - comp.z) <= allyRange,
          );
          if (needsHeal || enemyInRange) {
            triggeredAllyIds.push(ally.id);
            comp.attackCooldown = Math.max(1.85, 3.15 - ally.stats.speed * 0.06);
          }
        }

        const activePowerUps = latestState.openWorldFight.powerUps ?? [];
        const claimedPickupIds = new Set<string>();
        const collectedPowerUps: Array<{
          pickupId: string;
          collectorTeam: 'teamA' | 'teamB';
          collectorId: string;
        }> = [];

        // Check active player & companion pickup collection first
        if (activePowerUps.length > 0) {
          for (const p of activePowerUps) {
            if (claimedPickupIds.has(p.id)) continue;
            if (
              activeFighterNow.stats.hp > 0 &&
              Math.hypot(simWorld.playerPos.x - p.x, simWorld.playerPos.z - p.z) <= p.radius + 0.5
            ) {
              claimedPickupIds.add(p.id);
              collectedPowerUps.push({
                pickupId: p.id,
                collectorTeam: 'teamA',
                collectorId: activeFighterNow.id,
              });
              continue;
            }
            for (const ally of recruitedAllies) {
              if (ally.stats.hp <= 0) continue;
              const comp = simWorld.companions[ally.id];
              if (comp && Math.hypot(comp.x - p.x, comp.z - p.z) <= p.radius + 0.45) {
                claimedPickupIds.add(p.id);
                collectedPowerUps.push({
                  pickupId: p.id,
                  collectorTeam: 'teamA',
                  collectorId: ally.id,
                });
                break;
              }
            }
          }
        }

        const tauntedTarget =
          latestState.openWorldFight.tauntCrewId && latestState.openWorldFight.tauntTimer > 0
            ? squadTargets.find((t) => t.id === latestState.openWorldFight!.tauntCrewId)
            : undefined;
        const enemyKbDecay = Math.exp(-KNOCKBACK_DAMPING_RATE * stepDt);

        let bossRt: BossEncounterRuntime | null = latestState.openWorldFight.bossEncounter
          ? {
              ...latestState.openWorldFight.bossEncounter,
              arena: {
                ...latestState.openWorldFight.bossEncounter.arena,
                playerOutsideSoftTether: evaluateBossSoftTether(
                  { x: simWorld.playerPos.x, z: simWorld.playerPos.z },
                  latestState.openWorldFight.bossEncounter.arena,
                ).outsideSoftTether,
              },
            }
          : null;

        // If Boss Ultimate Cutscene is playing: freeze boss AI, telegraphs & enemy actions while ticking cutscene!
        if (bossRt?.ultimateCutsceneActive) {
          const cutStep = tickBossUltimateCutscene(bossRt, stepDt);
          bossRt = cutStep.runtime;
          useGameStore.setState((s) =>
            s.openWorldFight
              ? { openWorldFight: { ...s.openWorldFight, bossEncounter: bossRt } }
              : s,
          );
          if (cutStep.impactNow) {
            latestState.applyBossUltimateImpact();
            simWorld.cameraShake = 0.85;
            soundFx.playSlash();
          }
          if (cutStep.finishedNow) {
            latestState.finishBossUltimateCutscene();
          }
        } else {
          const bossDt = simWorld.bossSlowMoTimer > 0 ? stepDt * 0.45 : stepDt;
          if (bossRt) {
            bossRt = tickBossBreakAndTimers(bossRt, bossDt);
          }

          const updatedEnemies = latestState.openWorldFight.enemies.map((e) => {
            if (e.hp <= 0) return e;
            const isPrimaryBoss = Boolean(bossRt && e.isBoss);
            const isStunned = e.statuses.some((s) => s.id === 'stunned');
            const target =
              tauntedTarget ??
              (squadTargets.length > 0
                ? squadTargets.reduce((best, cur) => {
                    const db = Math.hypot(best.x - e.x, best.z - e.z);
                    const dc = Math.hypot(cur.x - e.x, cur.z - e.z);
                    return dc < db ? cur : best;
                  }, squadTargets[0])
                : { id: latestState.activeCrewId, x: simWorld.playerPos.x, z: simWorld.playerPos.z });

            const dx = target.x - e.x;
            const dz = target.z - e.z;
            const dist = Math.hypot(dx, dz) || 0.01;
            let facingYaw = Math.atan2(dx, dz);

            let nx = e.x;
            let nz = e.z;
            let attackCooldown = Math.max(0, e.attackCooldown - stepDt);
            let telegraphTimer = e.telegraphTimer;
            let bossPhase = e.bossPhase;
            let telegraphOriginX = e.telegraphOriginX;
            let telegraphOriginZ = e.telegraphOriginZ;
            let telegraphAngle = e.telegraphAngle;
            let telegraphMaxDuration = e.telegraphMaxDuration;
            let telegraphAttackName = e.telegraphAttackName;

            // Physical damped knockback velocity + launch hop decay on enemy!
            let kbVx = e.kbVx ?? 0;
            let kbVz = e.kbVz ?? 0;
            let kbLift = Math.max(0, (e.kbLift ?? 0) - stepDt * 3.8);
            const kbMag = Math.hypot(kbVx, kbVz);
            if (kbMag > 0.1) {
              const tryKbX = nx + kbVx * stepDt;
              const tryKbZ = nz + kbVz * stepDt;
              if (getWorldTerrainHeight(islands, tryKbX, tryKbZ).height > 0.25) {
                nx = tryKbX;
                nz = tryKbZ;
              }
              kbVx *= enemyKbDecay;
              kbVz *= enemyKbDecay;
              if (Math.hypot(kbVx, kbVz) < 0.12) {
                kbVx = 0;
                kbVz = 0;
              }
            }

            // Boss Encounter Mode: 3-phase transitions, 3-segment deliberate cadence, Break pause, and 14m leash stride
            if (isPrimaryBoss && bossRt) {
              const phaseRes = applyBossPhaseTransition({
                runtime: bossRt,
                hp: e.hp,
                maxHp: e.maxHp,
                mode: 'open-world',
                bossPos: { x: nx, z: nz },
              });
              bossRt = phaseRes.runtime;
              if (phaseRes.transitioned && phaseRes.newPhase) {
                bossPhase = bossRt.phaseIndex;
                soundFx.playBossPhase2();
                latestState.pushToast(
                  `${e.name} — Phase ${bossRt.phaseIndex}: ${phaseRes.newPhase.name}`,
                  'crimson',
                );
                if (phaseRes.shouldSnapTowardCenter) {
                  nx = THREE.MathUtils.lerp(nx, bossRt.arena.center.x, 0.45);
                  nz = THREE.MathUtils.lerp(nz, bossRt.arena.center.z, 0.45);
                }
              } else {
                bossPhase = bossRt.phaseIndex;
              }

              const bossSpec = getBossSpec(bossRt.specId);
              const phaseSpec = getBossPhaseSpec(bossRt.specId, bossRt.phaseIndex);

              if (bossRt.breakWindowRemaining > 0) {
                // Boss is staggered (Break): immobile & vulnerable
                telegraphTimer = 0;
              } else if (bossRt.activeTelegraph) {
                const segStep = tickBossTelegraphSegment(bossRt, bossDt);
                bossRt = segStep.runtime;
                const activeTel = bossRt.activeTelegraph;
                if (activeTel) {
                  telegraphOriginX = activeTel.originX;
                  telegraphOriginZ = activeTel.originZ;
                  telegraphAngle = activeTel.yaw;
                  telegraphAttackName = activeTel.name;
                  telegraphMaxDuration = activeTel.windupDuration;
                  telegraphTimer =
                    activeTel.segment === 'windup'
                      ? Math.max(0.01, activeTel.windupDuration - activeTel.elapsed)
                      : 0.05;

                  if (activeTel.segment === 'active' && !activeTel.resolvedHit) {
                    const playerInside = isInsideBossTelegraph({
                      style: activeTel.style,
                      origin: { x: activeTel.originX, y: e.y, z: activeTel.originZ },
                      pos: simWorld.playerPos,
                      radius: activeTel.radius,
                      yaw: activeTel.yaw,
                      halfAngle: activeTel.halfAngle,
                      bandWidth: activeTel.bandWidth,
                      waveProgress: activeTel.waveProgress,
                    });

                    if (playerInside && latestState.openWorldFight!.dodgeIframeTimer > 0) {
                      if (!activeTel.perfectDodgeAwarded) {
                        const stagRes = addBossStagger(bossRt, 5, 'open-world');
                        bossRt = addBossUltimate(stagRes.runtime, 8);
                        if (bossRt.activeTelegraph) {
                          bossRt = {
                            ...bossRt,
                            activeTelegraph: {
                              ...bossRt.activeTelegraph,
                              perfectDodgeAwarded: true,
                              resolvedHit: true,
                            },
                          };
                        }
                        simWorld.bossSlowMoTimer = 0.12;
                        latestState.pushToast('PERFECT DODGE! +5 Poise · +8 Ultimate', 'teal');
                      }
                    } else if (playerInside) {
                      triggeredAttacks.push({ enemyId: e.id, targetCrewId: latestState.activeCrewId });
                      simWorld.bossHitStunTimer = 0.35;
                      simWorld.bossFlipActive = false;
                      bossRt = {
                        ...bossRt,
                        activeTelegraph: { ...activeTel, resolvedHit: true },
                      };
                    }

                    // Also check AI companions inside the telegraph
                    for (const sq of squadTargets) {
                      if (sq.id === latestState.activeCrewId) continue;
                      const compState = simWorld.companions[sq.id];
                      const sqPos = { x: sq.x, y: compState?.y ?? e.y, z: sq.z };
                      if (
                        isInsideBossTelegraph({
                          style: activeTel.style,
                          origin: { x: activeTel.originX, y: e.y, z: activeTel.originZ },
                          pos: sqPos,
                          radius: activeTel.radius,
                          yaw: activeTel.yaw,
                          halfAngle: activeTel.halfAngle,
                          bandWidth: activeTel.bandWidth,
                          waveProgress: activeTel.waveProgress,
                        })
                      ) {
                        triggeredAttacks.push({ enemyId: e.id, targetCrewId: sq.id });
                      }
                    }

                    if (activeTel.style !== 'wave' && bossRt && bossRt.activeTelegraph && !bossRt.activeTelegraph.resolvedHit) {
                      bossRt = {
                        ...bossRt,
                        activeTelegraph: { ...bossRt.activeTelegraph, resolvedHit: true },
                      };
                    }
                  } else if (activeTel.segment === 'recovery') {
                    // Slow boss turn rate during recovery punish window (0.4x)
                    facingYaw = dampAngle(e.yaw, facingYaw, 2.2 * 0.4, bossDt);
                  } else {
                    // Windup locks heading
                    facingYaw = activeTel.yaw;
                  }
                } else {
                  telegraphTimer = 0;
                }
              } else if (!isStunned && kbMag < 4.5) {
                const desiredDist = Math.max(2.6, e.attackRange * 0.85);
                const pastLeash = isBossPastLeash({ x: nx, z: nz }, bossRt.arena);
                if (pastLeash && simWorld.bossLeashStrideTimer <= 0) {
                  simWorld.bossLeashStrideTimer = 0.4;
                  bossRt = { ...bossRt, invulnRemaining: Math.max(bossRt.invulnRemaining, 0.4) };
                }
                simWorld.bossLeashStrideTimer = Math.max(0, simWorld.bossLeashStrideTimer - bossDt);
                const strideMult = pastLeash ? 1.65 : 1.0;
                const moveSpeed =
                  Math.max(2.4, (e.speed / 12) * 3.6 * phaseSpec.moveSpeedMult * strideMult);
                if (dist > desiredDist + 0.4) {
                  const step = Math.min(dist - desiredDist, moveSpeed * bossDt);
                  const candX = nx + (dx / dist) * step;
                  const candZ = nz + (dz / dist) * step;
                  const clampedBoss = clampToBossArena({ x: candX, z: candZ }, bossRt.arena);
                  if (getWorldTerrainHeight(islands, clampedBoss.x, clampedBoss.z).height > 0.22) {
                    nx = clampedBoss.x;
                    nz = clampedBoss.z;
                  }
                }

                // Arm next deliberate telegraph when idle cooldown & handoff cooldown have expired
                const canArm =
                  bossRt.idleForcedRemaining <= 0 &&
                  bossRt.handoffTelegraphCooldown <= 0 &&
                  dist <= Math.max(bossSpec.arena.bossLeashRadius, (e.telegraphRadius ?? 6.2) + 3.0);
                if (canArm) {
                  const picked = pickNextBossTelegraph({
                    runtime: bossRt,
                    preferredStyle: e.telegraphStyle,
                  });
                  bossRt = armBossTelegraph({
                    runtime: bossRt,
                    telegraphSpec: picked.spec,
                    origin: { x: nx, y: e.y, z: nz },
                    yaw: facingYaw,
                    feelPreset: latestState.combatFeelPreset,
                    nextScriptCursor: picked.nextScriptCursor,
                  });
                  telegraphOriginX = nx;
                  telegraphOriginZ = nz;
                  telegraphAngle = facingYaw;
                  telegraphAttackName = picked.spec.name;
                  telegraphMaxDuration =
                    bossRt.activeTelegraph?.windupDuration ?? picked.spec.windupSeconds;
                  telegraphTimer = telegraphMaxDuration;
                  soundFx.playBossTelegraph();
                }
              }
            } else {
              // Standard non-boss enemy AI (preserved unchanged)
              if (!isStunned && kbMag < 4.5) {
                const desiredDist = e.archetype === 'ranged' ? 8.0 : Math.max(2.1, e.attackRange * 0.8);
                const buffSpeedBoost = getBuffSpeedMultiplier(e.activeBuffs);
                const moveSpeed = Math.max(2.2, (e.speed / 12) * 3.8 * buffSpeedBoost);

                if (telegraphTimer > 0) {
                  telegraphTimer = Math.max(0, telegraphTimer - stepDt);
                  if (telegraphTimer === 0) {
                    if (dist <= e.attackRange + 2.4) {
                      triggeredAttacks.push({ enemyId: e.id, targetCrewId: target.id });
                    }
                    attackCooldown = Math.max(1.8, 3.3 - e.speed * 0.06);
                  }
                } else {
                  const availablePowerUps = activePowerUps.filter((p) => !claimedPickupIds.has(p.id));
                  const aiPowerUpChoice =
                    availablePowerUps.length > 0
                      ? evaluateAiPowerUpTarget({
                          fighterPos: { x: nx, z: nz },
                          hp: e.hp,
                          maxHp: e.maxHp,
                          archetype: e.archetype,
                          role: e.role,
                          enemyPos: target,
                          powerUps: availablePowerUps,
                          activeBuffs: e.activeBuffs,
                          maxChaseDistance: 16,
                        })
                      : null;

                  if (aiPowerUpChoice) {
                    const pdx = aiPowerUpChoice.pickup.x - nx;
                    const pdz = aiPowerUpChoice.pickup.z - nz;
                    const pDist = Math.hypot(pdx, pdz) || 0.01;
                    const sprintStep = Math.min(pDist, moveSpeed * 1.24 * stepDt);
                    const candX = nx + (pdx / pDist) * sprintStep;
                    const candZ = nz + (pdz / pDist) * sprintStep;
                    if (getWorldTerrainHeight(islands, candX, candZ).height > 0.22) {
                      nx = candX;
                      nz = candZ;
                    }
                    facingYaw = Math.atan2(pdx, pdz);
                  } else {
                    if (dist > desiredDist + 0.5) {
                      const step = Math.min(dist - desiredDist, moveSpeed * stepDt);
                      const candX = nx + (dx / dist) * step;
                      const candZ = nz + (dz / dist) * step;
                      if (getWorldTerrainHeight(islands, candX, candZ).height > 0.22) {
                        nx = candX;
                        nz = candZ;
                      }
                    } else if (e.archetype === 'ranged' && dist < 5.0) {
                      const candX = nx - (dx / dist) * moveSpeed * 0.6 * stepDt;
                      const candZ = nz - (dz / dist) * moveSpeed * 0.6 * stepDt;
                      if (getWorldTerrainHeight(islands, candX, candZ).height > 0.22) {
                        nx = candX;
                        nz = candZ;
                      }
                    }

                    if (dist <= e.attackRange + 1.4 && attackCooldown <= 0) {
                      telegraphTimer = 0.7;
                    }
                  }
                }
              }
            }

            // Check if enemy stepped onto an unclaimed Arena Power-Up!
            for (const p of activePowerUps) {
              if (claimedPickupIds.has(p.id)) continue;
              if (Math.hypot(nx - p.x, nz - p.z) <= p.radius + 0.45) {
                claimedPickupIds.add(p.id);
                collectedPowerUps.push({
                  pickupId: p.id,
                  collectorTeam: 'teamB',
                  collectorId: e.id,
                });
                break;
              }
            }

            const ny = Math.max(0.35, getWorldTerrainHeight(islands, nx, nz).height);
            return {
              ...e,
              x: nx,
              y: ny,
              z: nz,
              yaw: facingYaw,
              kbVx,
              kbVz,
              kbLift,
              attackCooldown,
              telegraphTimer,
              bossPhase,
              telegraphOriginX,
              telegraphOriginZ,
              telegraphAngle,
              telegraphMaxDuration,
              telegraphAttackName,
            };
          });

          latestState.openWorldStepSimulation(
            stepDt,
            updatedEnemies,
            triggeredAttacks,
            triggeredAllyIds,
            collectedPowerUps,
            bossRt,
          );
        }
      }
    }

    // 5. NAVY PATROL CUTTER AI (Campaign-paced cooldown so open-sea travel has breathing room)
    simWorld.patrolInterceptCooldown = Math.max(0, simWorld.patrolInterceptCooldown - dt);
    const tier = getCurrentBountyTier(state.db, state.bounty);
    const distToShip = Math.hypot(simWorld.patrolPos.x - simWorld.shipPos.x, simWorld.patrolPos.z - simWorld.shipPos.z);
    const activeSeaHostilesNearby = state.openSeaNaval.vessels.filter(
      (v) =>
        v.status === 'active' &&
        Math.hypot(v.body.x - simWorld.shipPos.x, v.body.z - simWorld.shipPos.z) <= 135,
    ).length;
    const canPatrolIntercept =
      state.isSailing &&
      simWorld.patrolInterceptCooldown <= 0 &&
      !state.openSeaNaval.inCombat &&
      activeSeaHostilesNearby < 2 &&
      distToShip < tier.patrolAggroRadius;

    if (canPatrolIntercept) {
      simWorld.patrolChasing = true;
      const dx = simWorld.shipPos.x - simWorld.patrolPos.x;
      const dz = simWorld.shipPos.z - simWorld.patrolPos.z;
      simWorld.patrolYaw = Math.atan2(dx, dz);
      const chaseSpeed = 5.6 * tier.patrolSpeedMultiplier;
      simWorld.patrolPos.x += Math.sin(simWorld.patrolYaw) * chaseSpeed * dt;
      simWorld.patrolPos.z += Math.cos(simWorld.patrolYaw) * chaseSpeed * dt;
      if (distToShip < 16) {
        state.spawnNearbyOpenSeaSquadron({ kind: 'patrol', maxShips: 1 });
        simWorld.patrolInterceptCooldown = CAMPAIGN_PATROL_INTERCEPT_COOLDOWN_SEC;
        simWorld.patrolPos.x = 265;
        simWorld.patrolPos.z = -155;
      }
    } else {
      simWorld.patrolChasing = false;
      simWorld.patrolPhase += dt * 0.14;
      const targetX = 205 + Math.cos(simWorld.patrolPhase) * 40;
      const targetZ = -18 + Math.sin(simWorld.patrolPhase) * 32;
      simWorld.patrolYaw = Math.atan2(targetX - simWorld.patrolPos.x, targetZ - simWorld.patrolPos.z);
      simWorld.patrolPos.x = THREE.MathUtils.lerp(simWorld.patrolPos.x, targetX, dt * 1.2);
      simWorld.patrolPos.z = THREE.MathUtils.lerp(simWorld.patrolPos.z, targetZ, dt * 1.2);
    }
    simWorld.patrolPos.y = getWaveHeight(simWorld.patrolPos.x, simWorld.patrolPos.z, simWorld.elapsedTime, weatherFactor) + 0.16;

    // 5B. CRIMSON WAKE / SAGA II RIVAL FLAGSHIP PATROL LOOP
    simWorld.rivalPhase += dt * 0.12;
    const rivalTargetX = 10 + Math.cos(simWorld.rivalPhase) * 125;
    const rivalTargetZ = -475 + Math.sin(simWorld.rivalPhase * 0.85) * 48;
    simWorld.rivalYaw = Math.atan2(rivalTargetX - simWorld.rivalPos.x, rivalTargetZ - simWorld.rivalPos.z);
    simWorld.rivalPos.x = THREE.MathUtils.lerp(simWorld.rivalPos.x, rivalTargetX, dt * 1.1);
    simWorld.rivalPos.z = THREE.MathUtils.lerp(simWorld.rivalPos.z, rivalTargetZ, dt * 1.1);
    simWorld.rivalPos.y =
      getWaveHeight(simWorld.rivalPos.x, simWorld.rivalPos.z, simWorld.elapsedTime, weatherFactor) + 0.18;

    // 6. UPDATE 3D ACTOR MESH TRANSFORMS
    if (playerRef.current) {
      playerRef.current.visible = !state.isSailing;
      const bob =
        simWorld.playerGrounded && simWorld.playerMode !== 'sail' && simWorld.dodgeDashTimer <= 0
          ? Math.abs(Math.sin(simWorld.walkDistance * 2.2)) * 0.11 * CHARACTER_SCALE
          : 0;
      playerRef.current.position.set(simWorld.playerPos.x, simWorld.playerPos.y + bob, simWorld.playerPos.z);
      playerRef.current.rotation.y = simWorld.playerYaw;
    }

    if (gomuSoftLockRef.current) {
      gomuSoftLockRef.current.visible = false;
    }
    if (gomuHighlightRef.current) {
      const mesh = gomuHighlightRef.current;
      const dummy = new THREE.Object3D();
      const color = new THREE.Color();
      const anchors = Object.values(simWorld.grappleAnchorsByIsland).flat();
      const reach = 28;
      let count = 0;
      if (simWorld.gomuAiming && !state.isSailing) {
        for (const anchor of anchors) {
          if (count >= 48) break;
          const dist = Math.hypot(anchor.x - simWorld.playerPos.x, anchor.z - simWorld.playerPos.z);
          if (dist > reach) continue;
          const targeted =
            Boolean(simWorld.gomuSoftLockPos) &&
            Math.hypot(anchor.x - simWorld.gomuSoftLockPos!.x, anchor.z - simWorld.gomuSoftLockPos!.z) <
              GOMU_SELECTED_RING_RADIUS_M;
          const look = gomuSelectedRingLook(targeted);
          dummy.position.set(anchor.x, anchor.y + 0.15, anchor.z);
          dummy.rotation.set(-Math.PI / 2, 0, 0);
          dummy.scale.setScalar(look.scale);
          dummy.updateMatrix();
          mesh.setMatrixAt(count, dummy.matrix);
          color.set(look.color);
          mesh.setColorAt(count, color);
          count += 1;
        }
      }
      mesh.count = count;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere();
      mesh.frustumCulled = false;
      mesh.visible = count > 0;
    }
    if (gomuTargetRingRef.current) {
      const lock = simWorld.gomuSoftLockPos;
      const show = Boolean(lock) && simWorld.gomuAiming && !state.isSailing;
      gomuTargetRingRef.current.visible = show;
      if (lock && show) {
        gomuTargetRingRef.current.position.set(lock.x, lock.y + 0.25, lock.z);
      }
    }
    if (gomuHeldRockRef.current) {
      const rock = simWorld.gomuHeldRock;
      gomuHeldRockRef.current.visible = Boolean(rock);
      if (rock) gomuHeldRockRef.current.position.set(rock.x, rock.y, rock.z);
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

    if (rivalRef.current) {
      rivalRef.current.position.set(simWorld.rivalPos.x, simWorld.rivalPos.y, simWorld.rivalPos.z);
      rivalRef.current.rotation.set(
        Math.sin(simWorld.elapsedTime * 1.3 + 1) * 0.035,
        simWorld.rivalYaw,
        Math.cos(simWorld.elapsedTime * 1.1) * 0.035,
      );
    }

    // 7. CHARACTER-FOLLOWING, BOSS TITAN FRAMING, SHIP-SWIVELING NAVAL CAMERA & Q/E OR [/] MANUAL ROTATION
    const camBossRt = !state.isSailing ? state.openWorldFight?.bossEncounter ?? null : null;
    const camBossEnemy = camBossRt
      ? state.openWorldFight?.enemies.find((e) => e.isBoss && e.hp > 0) ?? null
      : null;

    if (camBossRt?.ultimateCutsceneActive && camBossEnemy) {
      // Dramatic character-custom Ultimate Cutscene camera sweep (zero per-frame allocations)
      const cutDur = Math.max(0.5, camBossRt.ultimateCutsceneDuration ?? 3.4);
      const cutRem = camBossRt.ultimateCutsceneRemaining ?? cutDur;
      const prog = Math.max(0, Math.min(1, 1 - cutRem / cutDur));
      const midX = (simWorld.playerPos.x + camBossEnemy.x) * 0.5;
      const midZ = (simWorld.playerPos.z + camBossEnemy.z) * 0.5;
      const sweepAngle = simWorld.cameraYaw + prog * Math.PI * 1.15;
      const sweepRadius = prog < 0.55 ? 7.5 - prog * 3.0 : 5.8 + (prog - 0.55) * 6.5;
      const sweepHeight = prog < 0.55 ? 2.8 + prog * 3.2 : 4.2 + (prog - 0.55) * 1.5;
      _camDesired.set(
        midX + Math.sin(sweepAngle) * sweepRadius,
        Math.max(simWorld.playerPos.y, camBossEnemy.y) + sweepHeight,
        midZ + Math.cos(sweepAngle) * sweepRadius,
      );
      _camTarget.set(
        prog < 0.5 ? simWorld.playerPos.x * 0.5 + camBossEnemy.x * 0.5 : camBossEnemy.x,
        Math.max(simWorld.playerPos.y, camBossEnemy.y) + 2.0,
        prog < 0.5 ? simWorld.playerPos.z * 0.5 + camBossEnemy.z * 0.5 : camBossEnemy.z,
      );
      camera.position.lerp(_camDesired, 1 - Math.exp(-9 * dt));
      if (camera instanceof THREE.PerspectiveCamera) {
        const cutFov = prog > 0.5 && prog < 0.72 ? 46 : 52;
        if (Math.abs(camera.fov - cutFov) > 0.2) {
          camera.fov = THREE.MathUtils.lerp(camera.fov, cutFov, 1 - Math.exp(-10 * dt));
          camera.updateProjectionMatrix();
        }
      }
      if (simWorld.cameraShake > 0.01) {
        const shakeAmp = simWorld.cameraShake * state.uiPrefs.cameraShakeScale;
        if (shakeAmp > 0.001) {
          camera.position.x += (Math.random() - 0.5) * shakeAmp;
          camera.position.y += (Math.random() - 0.5) * shakeAmp;
        }
        simWorld.cameraShake *= Math.exp(-10 * dt);
      }
      camera.lookAt(_camTarget);
    } else {
      if (!state.isSailing) {
        const camRotateInput =
          state.openWorldFight && state.lockOnEnabled ? inp.bracketRotateX : inp.cameraRotateX;
        const userRotating = Math.abs(camRotateInput) > 0.001 || Math.abs(inp.orbitDeltaX) > 0.0001;
        if (!state.activePanel) {
          if (lockTargetPos) {
            if (userRotating) {
              simWorld.manualCameraYawOffset = normalizeAngle(
                simWorld.manualCameraYawOffset - camRotateInput * 2.15 * dt - inp.orbitDeltaX,
              );
            }
          } else {
            simWorld.manualCameraYawOffset = stepFollowCameraYawOffset(
              simWorld.manualCameraYawOffset,
              camRotateInput,
              dt,
            );
          }
        }
        const baseCamYaw = computeDesiredCameraYaw(simWorld.playerYaw, simWorld.playerPos, lockTargetPos);
        let desiredCamYaw = lockTargetPos
          ? baseCamYaw
          : normalizeAngle(baseCamYaw + simWorld.manualCameraYawOffset);

        // Soft ±18° magnetic windup assist in Free Aim during boss windup (never fights player drag)
        if (
          camBossRt &&
          camBossEnemy &&
          !state.lockOnEnabled &&
          !userRotating &&
          camBossRt.activeTelegraph?.segment === 'windup'
        ) {
          const toBossCamYaw = normalizeAngle(
            Math.atan2(camBossEnemy.x - simWorld.playerPos.x, camBossEnemy.z - simWorld.playerPos.z) + Math.PI,
          );
          const delta = normalizeAngle(toBossCamYaw - simWorld.cameraYaw);
          if (Math.abs(delta) <= (18 * Math.PI) / 180) {
            desiredCamYaw = normalizeAngle(simWorld.cameraYaw + delta * 0.45);
          }
        }
        simWorld.cameraYaw = dampAngle(simWorld.cameraYaw, desiredCamYaw, 10.5, dt);
      }

      const focusX = state.isSailing ? simWorld.shipPos.x : simWorld.playerPos.x;
      const focusY = state.isSailing ? simWorld.shipPos.y + 3.4 : simWorld.playerPos.y + CHARACTER_FOCUS_Y;
      const focusZ = state.isSailing ? simWorld.shipPos.z : simWorld.playerPos.z;
      const isSpyglass = state.isSailing && state.openSeaNaval.spyglassActive;
      const isMortar = state.isSailing && state.openSeaNaval.mortarAimActive;
      const firingOption = state.isSailing ? getActiveNavalFiringOption(state.openSeaNaval) : 'bow';

      const bossFraming =
        camBossRt && camBossEnemy
          ? computeBossTitanFraming({
              baseZoom: simWorld.cameraZoom,
              basePitch: simWorld.cameraPitch,
              playerPos: simWorld.playerPos,
              bossPos: camBossEnemy,
              specId: camBossRt.specId,
              lockOnEnabled: state.lockOnEnabled,
            })
          : null;

      const zoom = isSpyglass
        ? 4.2
        : isMortar
          ? simWorld.cameraZoom + 14.0
          : state.isSailing
            ? simWorld.cameraZoom + (firingOption === 'port' || firingOption === 'starboard' ? 8.5 : 7.5)
            : bossFraming
              ? Math.max(simWorld.cameraZoom, bossFraming.zoom)
              : simWorld.cameraZoom;

      const pitchEff = isMortar
        ? Math.max(0.68, simWorld.cameraPitch + 0.35)
        : isSpyglass
          ? 0.04
          : state.isSailing && firingOption === 'stern'
            ? Math.max(0.35, simWorld.cameraPitch + 0.08)
            : bossFraming
              ? Math.max(simWorld.cameraPitch, bossFraming.pitchFloor)
              : simWorld.cameraPitch;
      const horizDist = Math.cos(pitchEff) * zoom;
      const vertDist = Math.sin(pitchEff) * zoom;
      const lookYaw = normalizeAngle(simWorld.cameraYaw + Math.PI);
      const desiredCamX = isSpyglass
        ? focusX + Math.sin(lookYaw) * 5.2
        : focusX + Math.sin(simWorld.cameraYaw) * horizDist;
      const desiredCamZ = isSpyglass
        ? focusZ + Math.cos(lookYaw) * 5.2
        : focusZ + Math.cos(simWorld.cameraYaw) * horizDist;
      const terrainUnderCam = getWorldTerrainHeight(islands, desiredCamX, desiredCamZ).height;
      const desiredCamY = isSpyglass
        ? Math.max(terrainUnderCam + 4.5, focusY + 7.2)
        : Math.max(terrainUnderCam + 2.2, focusY + vertDist);

      _camDesired.set(desiredCamX, desiredCamY, desiredCamZ);
      if (isSpyglass) {
        _camTarget.set(
          focusX + Math.sin(lookYaw) * 140,
          2.4,
          focusZ + Math.cos(lookYaw) * 140,
        );
      } else if (isMortar) {
        _camTarget.set(
          focusX + state.openSeaNaval.mortarTargetOffset.x * 0.55,
          1.2,
          focusZ + state.openSeaNaval.mortarTargetOffset.z * 0.55,
        );
      } else if (state.isSailing) {
        const lookLead =
          firingOption === 'port' || firingOption === 'starboard'
            ? 14
            : firingOption === 'stern'
              ? 11
              : 10;
        _camTarget.set(
          focusX + Math.sin(lookYaw) * lookLead,
          focusY - 0.55,
          focusZ + Math.cos(lookYaw) * lookLead,
        );
      } else if (bossFraming && camBossRt) {
        const tetherBias = camBossRt.arena.playerOutsideSoftTether ? 0.22 : 0;
        _camTarget.set(
          bossFraming.lookAt.x * (1 - tetherBias) + camBossRt.arena.center.x * tetherBias,
          bossFraming.lookAt.y,
          bossFraming.lookAt.z * (1 - tetherBias) + camBossRt.arena.center.z * tetherBias,
        );
      } else if (lockTargetPos && !state.isSailing) {
        _camTarget.set(
          focusX * 0.72 + lockTargetPos.x * 0.28,
          focusY + 0.1,
          focusZ * 0.72 + lockTargetPos.z * 0.28,
        );
      } else {
        _camTarget.set(focusX, focusY, focusZ);
      }
      const camAlpha = 1 - Math.exp(-9.5 * dt);
      if (camera.position.distanceTo(_camDesired) > 45) {
        camera.position.copy(_camDesired);
      } else {
        camera.position.lerp(_camDesired, camAlpha);
      }
      if (camera instanceof THREE.PerspectiveCamera) {
        const flipFovBoost = simWorld.bossFlipPeakTimer > 0 ? BOSS_AERIAL_KIT.flipFovPunchDeg : 0;
        const gomuCam = !state.isSailing && isGomuUser(getActiveCrewMember(state.db, state.activeCrewId))
          ? computeGomuCameraAdjust({
              speed: Math.hypot(simWorld.playerVel.x, simWorld.playerVel.y, simWorld.playerVel.z),
              gear: simWorld.gomuGear,
              isAnchored: simWorld.gomuGrappleActive,
              lateralVelX: simWorld.playerVel.x,
            })
          : null;
        const targetFov = isSpyglass
          ? 22
          : isMortar
            ? 62
            : (gomuCam ? gomuCam.targetFov : 54) + flipFovBoost;
        if (Math.abs(camera.fov - targetFov) > 0.25) {
          camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, 1 - Math.exp(-8 * dt));
          camera.updateProjectionMatrix();
        }
      }
      if (simWorld.cameraShake > 0.01) {
        const shakeAmp = simWorld.cameraShake * state.uiPrefs.cameraShakeScale;
        if (shakeAmp > 0.001) {
          camera.position.x += (Math.random() - 0.5) * shakeAmp;
          camera.position.y += (Math.random() - 0.5) * shakeAmp;
        }
        simWorld.cameraShake *= Math.exp(-12 * dt);
      }
      camera.lookAt(_camTarget);
    }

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
      let storyTalk: NearbyInteraction | null = null;
      let storyTalkDist = Infinity;

      const consider = (dist: number, maxRange: number, prompt: NearbyInteraction) => {
        if (dist <= maxRange && dist < bestD) {
          bestD = dist;
          bestPrompt = prompt;
        }
      };

      const activeBeatNow = getActiveStoryBeat(state.db, state.story);
      const beatAnchor = activeBeatNow ? getBeatWorldAnchor(state.db, activeBeatNow) : null;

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

        // Nearby Rival Flagship prompt on the high seas
        const rivalDist = Math.hypot(simWorld.shipPos.x - simWorld.rivalPos.x, simWorld.shipPos.z - simWorld.rivalPos.z);
        const rSpec = SAGA2_BIOMES[state.saga2Biome];
        consider(rivalDist, 26, {
          id: 'rival-ship-hail',
          kind: 'rival_ship',
          label: `Hail ${rSpec.rivalShipName}`,
          sublabel: `${rSpec.rivalArchetypeLabel} · Inspect Rival Charter`,
          islandId: nearestIsland.id,
          x: simWorld.rivalPos.x,
          y: simWorld.rivalPos.y,
          z: simWorld.rivalPos.z,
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
          !state.clearedEncounters.includes(nearestIsland.encounterId) &&
          !isGruntIslandEncounter(nearestIsland.encounterId)
        ) {
          const ex = nearestIsland.travelPosition.x + nearestIsland.enemySpawnOffset.x;
          const ez = nearestIsland.travelPosition.z + nearestIsland.enemySpawnOffset.z;
          const isTutorialSparEnc = nearestIsland.encounterId === TUTORIAL_ENCOUNTER_ID;
          const isBossEnc = isBossIslandEncounter(nearestIsland.encounterId);
          const enc = isTutorialSparEnc
            ? createTutorialSparEncounter()
            : state.db.encounters.find((e) => e.id === nearestIsland.encounterId);
          consider(Math.hypot(simWorld.playerPos.x - ex, simWorld.playerPos.z - ez), 8.5, {
            id: `enc-${nearestIsland.encounterId}`,
            kind: 'encounter',
            label: isTutorialSparEnc
              ? 'Spar Quartermaster Dummy'
              : isBossEnc
                ? `Speak with ${enc?.name ?? 'the commander'}`
                : `Engage ${enc?.name ?? 'Enemy Garrison'}`,
            sublabel: isTutorialSparEnc
              ? 'Tutorial Combat Drill · Strike, Power, Lock & Dodge'
              : isBossEnc
                ? 'Hear the showdown, then fight'
                : state.combatMode === 'open-world'
                  ? 'Start Free-Roam Open-World Fight'
                  : 'Start Turn-Based Tactical Combat',
            targetId: nearestIsland.encounterId,
            islandId: nearestIsland.id,
            x: ex,
            y: 1,
            z: ez,
          });
        }

        // Physical 3D Story Beat Anchor interact prompt. Wins over closer prompts within 4 m.
        if (
          beatAnchor &&
          beatAnchor.islandId === nearestIsland.id &&
          !state.openWorldFight &&
          state.phase === 'playing'
        ) {
          storyTalkDist = Math.hypot(simWorld.playerPos.x - beatAnchor.x, simWorld.playerPos.z - beatAnchor.z);
          if (storyTalkDist <= STORY_TALK_RADIUS) {
            storyTalk = {
              id: `story-${beatAnchor.beatId}`,
              kind: 'story_anchor',
              label: beatAnchor.speakerName,
              sublabel: 'Triangle to talk',
              targetId: beatAnchor.beatId,
              islandId: nearestIsland.id,
              x: beatAnchor.x,
              y: 1,
              z: beatAnchor.z,
            };
          }
        }

        // Carved Poneglyph Monolith inspection / decipher prompt
        const islandPoneglyphs = getPoneglyphWorldPlacements(state.db, state.story).filter(
          (pg) => pg.islandId === nearestIsland.id,
        );
        for (const pg of islandPoneglyphs) {
          const pd = Math.hypot(simWorld.playerPos.x - pg.x, simWorld.playerPos.z - pg.z);
          consider(pd, 6.8, {
            id: `poneglyph-${pg.clueId}`,
            kind: 'poneglyph',
            label: pg.deciphered ? `Inspect ${pg.title}` : `Decipher ${pg.title}`,
            sublabel: pg.deciphered ? 'Already deciphered in Grand Chronicle' : 'Ancient Poneglyph Monolith · Interact to decipher',
            targetId: pg.clueId,
            islandId: nearestIsland.id,
            x: pg.x,
            y: 1,
            z: pg.z,
          });
        }
        // Nearby Recruited Companion Parley / Field Order Prompt
        for (const ally of recruitedAllies) {
          const comp = simWorld.companions[ally.id];
          if (!comp || ally.stats.hp <= 0) continue;
          const cd = Math.hypot(simWorld.playerPos.x - comp.x, simWorld.playerPos.z - comp.z);
          const aut = state.crewAutonomy[ally.id];
          consider(cd, 4.6, {
            id: `talk-crew-${ally.id}`,
            kind: 'talk_crew',
            label: `Talk / Order ${ally.name}`,
            sublabel: aut ? `${aut.currentObjective} · Captain Parley` : 'Captain Parley & Field Orders',
            targetId: ally.id,
            islandId: nearestIsland.id,
            x: comp.x,
            y: comp.y,
            z: comp.z,
          });
        }
      }

      bestPrompt = preferStoryTalkPrompt(bestPrompt, storyTalk, storyTalkDist);
      state.tickIslandGruntAggro();

      const nextStatuses: Record<string, CompanionBehavior> = {};
      for (const [cid, comp] of Object.entries(simWorld.companions)) {
        nextStatuses[cid] = comp.behavior;
      }

      const localX = simWorld.playerPos.x - nearestIsland.travelPosition.x;
      const localZ = simWorld.playerPos.z - nearestIsland.travelPosition.z;
      const activeZone = getIslandZoneAt(nearestIsland, simWorld.playerPos.x, simWorld.playerPos.z);
      const activeSeason = getIslandSeasonAt(nearestIsland, localX, localZ);

      state.syncHudFromSim({
        mode: simWorld.playerMode,
        speedKnots: Math.round(Math.abs(simWorld.shipSpeed) * 1.2),
        sailGear: simWorld.shipHydro.sailGear,
        waveRegime: simWorld.shipHydro.waveRegime,
        isPivoting: simWorld.shipHydro.isPivoting,
        stamina: simWorld.staminaLive,
        maxStamina: simWorld.maxStaminaLive,
        currentIslandId: nearestIsland.id,
        currentZoneName: state.isSailing ? 'Open Sea Lane' : activeZone?.name ?? nearestIsland.name,
        currentSeason: activeSeason,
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
        visible={!isSailing && phase !== 'combat' && phase !== 'naval'}
      >
        <PirateCharacterMesh
          coatColor={activeFighter.appearance.coatColor}
          accentColor={activeFighter.appearance.accentColor}
          hatStyle={activeFighter.appearance.hatStyle}
          isGliding={hudMode === 'glide'}
          highlightRingColor={
            openWorldFight && openWorldFight.dodgeIframeTimer > 0 ? '#3be3cf' : undefined
          }
          woundRatio={1 - activeFighter.stats.hp / Math.max(1, activeFighter.stats.maxHp)}
          showDamageVisuals={showDamageVisuals}
          buffAuraColor={
            (isGomuUser(activeFighter) ? GEAR_PROFILES[simWorld.gomuGear].auraColor : null) ??
            openWorldFight?.fighterBuffs?.[activeFighter.id]?.[0]?.color
          }
          scale={
            1.08 *
            CHARACTER_SCALE *
            (isGomuUser(activeFighter) ? GEAR_PROFILES[simWorld.gomuGear].bodyScale[0] : 1.0)
          }
        />
      </group>

      {/* Gomu-Gomu Elastic Rubber Arm(s): 1-Hand Pull/Yank or 2-Hand Heavy Yank/Slingshot */}
      {!isSailing &&
        phase !== 'combat' &&
        phase !== 'naval' &&
        isGomuUser(activeFighter) &&
        (simWorld.gomuGrappleActive || simWorld.gomuArmVisualTimer > 0 || simWorld.gomuAiming) &&
        (simWorld.gomuArmEndPos || gomuDrawnArms(simWorld.gomuArms).length > 0) && (() => {
          const sx = Math.cos(simWorld.playerYaw) * 0.45 * CHARACTER_SCALE;
          const sz = -Math.sin(simWorld.playerYaw) * 0.45 * CHARACTER_SCALE;
          const drawn = gomuDrawnArms(simWorld.gomuArms);
          const twoHand = drawn.length > 1 || simWorld.gomuTwoHanded || simWorld.gomuArmMode === 'bazooka';
          const color = GEAR_PROFILES[simWorld.gomuGear].armColor;
          const fistScale = GEAR_PROFILES[simWorld.gomuGear].bodyScale[0] * CHARACTER_SCALE;
          const mode = simWorld.gomuArmMode ?? 'pistol';
          if (drawn.length > 0) {
            return (
              <>
                {drawn.map((arm) => (
                  <GomuArmMesh
                    key={arm.id}
                    start={{
                      x: simWorld.playerPos.x + (arm.id === 'right' ? sx : -sx),
                      y: simWorld.playerPos.y + CHARACTER_ARM_Y,
                      z: simWorld.playerPos.z + (arm.id === 'right' ? sz : -sz),
                    }}
                    end={arm.target}
                    color={color}
                    fistScale={fistScale}
                    mode={mode}
                  />
                ))}
              </>
            );
          }
          const end = simWorld.gomuArmEndPos!;
          return twoHand ? (
            <>
              <GomuArmMesh
                start={{ x: simWorld.playerPos.x + sx, y: simWorld.playerPos.y + CHARACTER_ARM_Y, z: simWorld.playerPos.z + sz }}
                end={{ x: end.x + sx * 0.6, y: end.y, z: end.z + sz * 0.6 }}
                color={color}
                fistScale={fistScale}
                mode={mode}
              />
              <GomuArmMesh
                start={{ x: simWorld.playerPos.x - sx, y: simWorld.playerPos.y + CHARACTER_ARM_Y, z: simWorld.playerPos.z - sz }}
                end={{ x: end.x - sx * 0.6, y: end.y, z: end.z - sz * 0.6 }}
                color={color}
                fistScale={fistScale}
                mode={mode}
              />
            </>
          ) : (
            <GomuArmMesh
              start={{ x: simWorld.playerPos.x, y: simWorld.playerPos.y + CHARACTER_ARM_Y, z: simWorld.playerPos.z }}
              end={end}
              color={color}
              fistScale={fistScale}
              mode={mode}
            />
          );
        })()}

      <mesh ref={gomuSoftLockRef} visible={false}>
        <octahedronGeometry args={[0.48, 0]} />
        <meshStandardMaterial color="#2dd4bf" />
      </mesh>
      <instancedMesh ref={gomuHighlightRef} args={[undefined, undefined, 48]} frustumCulled={false}>
        <torusGeometry args={[0.95, 0.12, 8, 20]} />
        <meshStandardMaterial vertexColors emissive="#f59e0b" emissiveIntensity={0.9} roughness={0.3} toneMapped={false} />
      </instancedMesh>
      <mesh ref={gomuTargetRingRef} rotation={[-Math.PI / 2, 0, 0]} frustumCulled={false}>
        <torusGeometry args={[1.35, 0.16, 8, 22]} />
        <meshStandardMaterial color="#22c55e" emissive="#16a34a" emissiveIntensity={1.1} roughness={0.25} toneMapped={false} />
      </mesh>
      <mesh ref={gomuHeldRockRef} visible={false} castShadow>
        <dodecahedronGeometry args={[0.7, 0]} />
        <meshStandardMaterial color="#6b7280" roughness={0.9} flatShading />
      </mesh>

      {/* Live 3D Recruited Crew Companions (Roam, Auto-Gather, Sail on Deck, Fight Live) */}
      {phase !== 'combat' &&
        phase !== 'naval' &&
        companionCrew.map((ally) => {
          const comp = simWorld.companions[ally.id];
          const status = companionStatuses[ally.id] ?? comp?.behavior ?? 'roam';
          const ringColor =
            status === 'ko'
              ? '#64748b'
              : status === 'combat'
                ? '#3be3cf'
                : status === 'split_mission'
                  ? '#f59e0b'
                  : status === 'returning'
                    ? '#38bdf8'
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
                woundRatio={1 - ally.stats.hp / Math.max(1, ally.stats.maxHp)}
                showDamageVisuals={showDamageVisuals}
                buffAuraColor={openWorldFight?.fighterBuffs?.[ally.id]?.[0]?.color}
                scale={1.04 * CHARACTER_SCALE}
              />
            </group>
          );
        })}

      {/* Player Ship: Dawnbreaker (hidden during dedicated Naval Battle & Ship-Deck Boarding where arena renders ships) */}
      <group
        ref={shipRef}
        position={[simWorld.shipPos.x, simWorld.shipPos.y, simWorld.shipPos.z]}
        visible={phase !== 'naval' && combat?.arenaKind !== 'ship-deck' && !openWorldFight?.boardingMeta}
      >
        <StylizedShipMesh
          variant="player"
          sailOpen={isSailing || phase === 'title'}
          hasBronzeCannons={
            ship.upgradesInstalled.includes('upg-bronze-cannons') ||
            ship.upgradesInstalled.includes('upg-heavy-mortar')
          }
          hasStormSails={ship.upgradesInstalled.includes('upg-storm-sails')}
        />
      </group>

      {/* Live Navy Patrol Cutter */}
      <group
        ref={patrolRef}
        position={[simWorld.patrolPos.x, simWorld.patrolPos.y, simWorld.patrolPos.z]}
        visible={phase !== 'naval' && combat?.arenaKind !== 'ship-deck' && !openWorldFight?.boardingMeta}
      >
        <StylizedShipMesh variant="navy" sailOpen />
      </group>

      {/* Live Crimson Wake / Saga II Rival Flagship */}
      <group
        ref={rivalRef}
        position={[simWorld.rivalPos.x, simWorld.rivalPos.y, simWorld.rivalPos.z]}
        visible={phase !== 'naval' && combat?.arenaKind !== 'ship-deck' && !openWorldFight?.boardingMeta}
      >
        <RivalShipMesh
          hullColor={saga2Spec.rivalHullColor}
          sailColor={saga2Spec.rivalSailColor}
          accentColor={saga2Spec.rivalAccentColor}
        />
      </group>

      {/* Active Physical 3D Story Beat Anchor (NPC + Brass Waypoint Ring & Diamond) */}
      {phase === 'playing' && activeStoryAnchor && (
        <group position={[activeStoryAnchor.x, activeStoryAnchorY, activeStoryAnchor.z]}>
          <StoryAnchorMarkerMesh
            accentColor={activeStoryAnchor.accentColor}
            triggerRadius={STORY_TALK_RADIUS}
          />
          {storySpeakerPresence.kind === 'stand-in' && (
            <PirateCharacterMesh
              coatColor={storyStandInCrew?.appearance.coatColor ?? activeStoryAnchor.coatColor}
              accentColor={storyStandInCrew?.appearance.accentColor ?? activeStoryAnchor.accentColor}
              hatStyle={
                storyStandInCrew?.appearance.hatStyle ??
                (activeStoryAnchor.phaseKind === 'captain_fight' ? 'navy' : 'tricorn')
              }
              scale={1.12 * CHARACTER_SCALE}
            />
          )}
        </group>
      )}
    </>
  );
}

/** Bespoke composite 3D landmarks on Corsair's Cove (Sparring Ring + Dummy, Supply Lantern Post, North Launch Arch) */
function TutorialIslandLandmarks({
  island,
  sparActive,
}: {
  island: IslandData;
  sparActive: boolean;
}) {
  const islandsArr = useMemo(() => [island], [island]);
  const sparX = island.travelPosition.x + (island.enemySpawnOffset?.x ?? 14);
  const sparZ = island.travelPosition.z + (island.enemySpawnOffset?.z ?? 4);
  const sparY = useMemo(
    () => Math.max(0.4, getWorldTerrainHeight(islandsArr, sparX, sparZ).height),
    [islandsArr, sparX, sparZ],
  );

  const supplyX = island.travelPosition.x - 12;
  const supplyZ = island.travelPosition.z - 6;
  const supplyY = useMemo(
    () => Math.max(0.4, getWorldTerrainHeight(islandsArr, supplyX, supplyZ).height),
    [islandsArr, supplyX, supplyZ],
  );

  const archX = island.travelPosition.x;
  const archZ = island.travelPosition.z - 32;
  const archY = useMemo(
    () => Math.max(0.35, getWorldTerrainHeight(islandsArr, archX, archZ).height),
    [islandsArr, archX, archZ],
  );

  const ringPosts = useMemo(
    () =>
      Array.from({ length: 8 }, (_, i) => {
        const a = (i / 8) * Math.PI * 2;
        return { x: Math.cos(a) * 5.2, z: Math.sin(a) * 5.2, rotY: -a };
      }),
    [],
  );

  return (
    <group name="tutorial-island-landmarks">
      {/* 1. Composite Quartermaster Sparring Ring + Wooden Training Dummy */}
      <group position={[sparX, sparY, sparZ]}>
        {/* Grounded Sand & Rope Sparring Circle */}
        <mesh position={[0, 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <circleGeometry args={[5.2, 24]} />
          <meshStandardMaterial color="#e8cf96" roughness={0.94} />
        </mesh>
        <mesh position={[0, 0.07, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[4.85, 5.25, 28]} />
          <meshStandardMaterial color="#c84236" roughness={0.78} />
        </mesh>
        {/* 8 Timber Corner Ring Posts */}
        {ringPosts.map((p, idx) => (
          <group key={idx} position={[p.x, 0, p.z]} rotation={[0, p.rotY, 0]}>
            <mesh position={[0, 0.72, 0]} castShadow>
              <cylinderGeometry args={[0.12, 0.15, 1.44, 8]} />
              <meshStandardMaterial color="#6a4525" roughness={0.86} />
            </mesh>
            <mesh position={[0, 1.48, 0]}>
              <sphereGeometry args={[0.15, 8, 8]} />
              <meshStandardMaterial color="#d4a24c" roughness={0.42} metalness={0.22} />
            </mesh>
          </group>
        ))}

        {/* Composite 7-Part Wooden Sparring Dummy (hidden when live fight spawns enemy actor) */}
        {!sparActive && (
          <group position={[0, 0, 0]}>
            {/* Stone & Timber Plinth */}
            <mesh position={[0, 0.18, 0]} castShadow receiveShadow>
              <cylinderGeometry args={[0.68, 0.82, 0.36, 8]} />
              <meshStandardMaterial color="#7d776e" roughness={0.92} />
            </mesh>
            {/* Central Oak Post */}
            <mesh position={[0, 1.35, 0]} castShadow>
              <cylinderGeometry args={[0.14, 0.17, 2.3, 8]} />
              <meshStandardMaterial color="#5d3b1e" roughness={0.85} />
            </mesh>
            {/* Wrapped Straw Torso */}
            <mesh position={[0, 1.42, 0]} castShadow>
              <cylinderGeometry args={[0.42, 0.36, 1.05, 10]} />
              <meshStandardMaterial color="#c9a55b" roughness={0.92} />
            </mesh>
            {/* Crimson Training Sash */}
            <mesh position={[0, 1.24, 0]}>
              <cylinderGeometry args={[0.44, 0.42, 0.22, 10]} />
              <meshStandardMaterial color="#c84236" roughness={0.76} />
            </mesh>
            {/* Crossed Sparring Arms */}
            <mesh position={[0, 1.66, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
              <cylinderGeometry args={[0.1, 0.1, 1.85, 8]} />
              <meshStandardMaterial color="#6b4423" roughness={0.84} />
            </mesh>
            {/* Brass Target Medallion */}
            <mesh position={[-0.43, 1.52, 0]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.24, 0.24, 0.06, 12]} />
              <meshStandardMaterial
                color="#f0be59"
                emissive="#a66814"
                emissiveIntensity={0.35}
                roughness={0.36}
                metalness={0.22}
              />
            </mesh>
            {/* Carved Wooden Bucket Head & Tricorne Rim */}
            <mesh position={[0, 2.22, 0]} castShadow>
              <cylinderGeometry args={[0.26, 0.28, 0.48, 10]} />
              <meshStandardMaterial color="#875c34" roughness={0.84} />
            </mesh>
            <mesh position={[0, 2.48, 0]} castShadow>
              <coneGeometry args={[0.48, 0.26, 6]} />
              <meshStandardMaterial color="#23374d" roughness={0.72} />
            </mesh>
          </group>
        )}
      </group>

      {/* 2. Composite Harbor Supply Lantern Post & Directional Signboards */}
      <group position={[supplyX + 2.4, supplyY, supplyZ - 1.2]}>
        <mesh position={[0, 1.75, 0]} castShadow>
          <cylinderGeometry args={[0.11, 0.15, 3.5, 8]} />
          <meshStandardMaterial color="#5d3c20" roughness={0.88} />
        </mesh>
        <mesh position={[0.55, 3.15, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.07, 0.08, 1.2, 6]} />
          <meshStandardMaterial color="#5d3c20" roughness={0.86} />
        </mesh>
        {/* Glowing Warm Lantern Housing */}
        <mesh position={[0.98, 2.75, 0]}>
          <boxGeometry args={[0.32, 0.44, 0.32]} />
          <meshStandardMaterial
            color="#ffdf8e"
            emissive="#f5a623"
            emissiveIntensity={0.9}
            roughness={0.28}
          />
        </mesh>
        <mesh position={[0.98, 3.04, 0]}>
          <coneGeometry args={[0.28, 0.22, 4]} />
          <meshStandardMaterial color="#2c3a47" roughness={0.45} metalness={0.22} />
        </mesh>
        {/* Two Angled Timber Directional Signboards */}
        <mesh position={[-0.45, 2.35, 0.08]} rotation={[0, 0.35, 0]} castShadow>
          <boxGeometry args={[1.15, 0.28, 0.08]} />
          <meshStandardMaterial color="#a6743d" roughness={0.82} />
        </mesh>
        <mesh position={[0.45, 1.95, -0.1]} rotation={[0, -0.5, 0]} castShadow>
          <boxGeometry args={[1.2, 0.28, 0.08]} />
          <meshStandardMaterial color="#966534" roughness={0.82} />
        </mesh>
      </group>

      {/* 3. Composite North Pier Launch Arch framing Windward Cay across the Strait */}
      <group position={[archX, archY, archZ]}>
        <mesh position={[-2.6, 2.2, 0]} castShadow>
          <cylinderGeometry args={[0.18, 0.24, 4.4, 8]} />
          <meshStandardMaterial color="#5a391d" roughness={0.86} />
        </mesh>
        <mesh position={[2.6, 2.2, 0]} castShadow>
          <cylinderGeometry args={[0.18, 0.24, 4.4, 8]} />
          <meshStandardMaterial color="#5a391d" roughness={0.86} />
        </mesh>
        {/* Top Crossbeam */}
        <mesh position={[0, 4.25, 0]} castShadow>
          <boxGeometry args={[6.0, 0.34, 0.34]} />
          <meshStandardMaterial color="#6e4624" roughness={0.84} />
        </mesh>
        {/* Nautical Pennant Banner */}
        <mesh position={[0, 3.72, 0]}>
          <boxGeometry args={[4.4, 0.62, 0.08]} />
          <meshStandardMaterial color="#c84236" roughness={0.72} />
        </mesh>
        <mesh position={[0, 3.72, 0.06]}>
          <boxGeometry args={[3.9, 0.14, 0.04]} />
          <meshStandardMaterial color="#f0be59" roughness={0.45} metalness={0.2} />
        </mesh>
        {/* Dual Pier Lantern Finials */}
        <mesh position={[-2.6, 4.62, 0]}>
          <octahedronGeometry args={[0.26, 0]} />
          <meshStandardMaterial color="#ffe49c" emissive="#f5a623" emissiveIntensity={0.85} roughness={0.25} />
        </mesh>
        <mesh position={[2.6, 4.62, 0]}>
          <octahedronGeometry args={[0.26, 0]} />
          <meshStandardMaterial color="#ffe49c" emissive="#f5a623" emissiveIntensity={0.85} roughness={0.25} />
        </mesh>
      </group>
    </group>
  );
}

/** Root isolated 3D WebGL Canvas container */
export const OceanWorld = React.memo(function OceanWorld() {
  const db = useGameStore((s) => s.db);
  const story = useGameStore((s) => s.story);
  const saga2Biome = useGameStore((s) => s.saga2Biome);
  const discoveredLandmarks = useGameStore((s) => s.discoveredLandmarks);
  const openedChests = useGameStore((s) => s.openedChests);
  const gatheredNodes = useGameStore((s) => s.gatheredNodes);
  const clearedEncounters = useGameStore((s) => s.clearedEncounters);
  const openWorldFight = useGameStore((s) => s.openWorldFight);
  const phase = useGameStore((s) => s.phase);

  const tutorialIsland = useMemo(() => createTutorialIsland(), []);
  const saga2Island = useMemo(() => createSaga2PreviewIsland(saga2Biome), [saga2Biome]);
  const allPoneglyphs = useMemo(() => getPoneglyphWorldPlacements(db, story), [db, story]);
  const seaGateBarriers = useMemo(() => getSeaGateWorldBarriers(db, story), [db, story]);

  return (
    <div
      data-testid="ocean-world-canvas"
      className="fixed inset-0 w-screen h-screen overflow-hidden"
    >
      <Canvas
        frameloop={isSoftwareGl ? 'demand' : 'always'}
        dpr={isSoftwareGl ? 1 : [1, 2]}
        shadows={!isSoftwareGl}
        camera={{ fov: 54, near: 0.3, far: 1400, position: [0, 24, 96] }}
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

        {/* Dedicated Tutorial Training Atoll (Corsair's Cove — South of Windward Cay) */}
        <IslandChunk
          key={tutorialIsland.id}
          island={tutorialIsland}
          discoveredLandmarks={discoveredLandmarks}
          openedChests={openedChests}
          gatheredNodes={gatheredNodes}
          encounterCleared={Boolean(
            openWorldFight?.encounterId === TUTORIAL_ENCOUNTER_ID ||
              clearedEncounters.includes(TUTORIAL_ENCOUNTER_ID),
          )}
        />
        <TutorialIslandLandmarks
          island={tutorialIsland}
          sparActive={openWorldFight?.encounterId === TUTORIAL_ENCOUNTER_ID}
        />

        {db.islands.map((island) => (
          <IslandChunk
            key={island.id}
            island={island}
            recruitableCrew={db.crew.find((c) => c.id === island.recruitableCrewId)}
            discoveredLandmarks={discoveredLandmarks}
            openedChests={openedChests}
            gatheredNodes={gatheredNodes}
            encounterCleared={Boolean(
              island.encounterId &&
                (clearedEncounters.includes(island.encounterId) ||
                  openWorldFight?.encounterId === island.encounterId),
            )}
            storyFeastActive={isIslandFeastActive(db, story, island.id)}
            poneglyphs={allPoneglyphs.filter((pg) => pg.islandId === island.id)}
          />
        ))}

        {/* Tiny Explorable Intermediate Islets & Sea-Stacks Between the Major Islands */}
        {TINY_INTERMEDIATE_ISLETS.map((islet) => (
          <IslandChunk
            key={islet.id}
            island={islet}
            discoveredLandmarks={discoveredLandmarks}
            openedChests={openedChests}
            gatheredNodes={gatheredNodes}
            encounterCleared={true}
            isTinyIslet
          />
        ))}

        {/* 6th Playable Saga II Preview Island (Hot-Swaps Biome & Landmark Live!) */}
        <IslandChunk
          key={`${saga2Island.id}-${saga2Biome}`}
          island={saga2Island}
          discoveredLandmarks={discoveredLandmarks}
          openedChests={openedChests}
          gatheredNodes={gatheredNodes}
          encounterCleared={Boolean(
            openWorldFight?.encounterId === saga2Island.encounterId ||
              clearedEncounters.includes(saga2Island.encounterId ?? ''),
          )}
          saga2Biome={saga2Biome}
        />

        {/* Physical Ocean Iron Sea-Gate Barriers */}
        {seaGateBarriers.map((gate) => (
          <group
            key={gate.routeId}
            position={[gate.x, 0, gate.z]}
            rotation={[0, gate.yaw, 0]}
          >
            <SeaGateBarrierMesh width={gate.width} unlocked={gate.unlocked} />
          </group>
        ))}

        <PlacedStructuresLayer />
        <WorldSimulationController />
        {phase === 'playing' && <OpenSeaNavalLayer />}
        {phase === 'playing' && <IdleIslandGruntLayer />}
        {(phase === 'playing' || phase === 'escape') && openWorldFight && <OpenWorldFightLayer />}
        {phase === 'playing' && openWorldFight?.boardingMeta && openWorldFight.arenaCenter && (
          <group position={[openWorldFight.arenaCenter.x, 0, openWorldFight.arenaCenter.z]}>
            <ShipDeckBoardingArenaMesh
              enemyFaction={openWorldFight.boardingMeta.enemyFaction === 'navy' ? 'navy' : 'rival'}
              barrageDamageRatio={openWorldFight.boardingMeta.barrageDamageRatio}
            />
          </group>
        )}
        {phase === 'escape' &&
          simWorld.escapeForks.map((fork) => (
            <mesh key={fork.id} position={[fork.x, fork.y + 1.2, fork.z]} rotation={[0, Math.PI / 4, 0]}>
              <octahedronGeometry args={[0.55, 0]} />
              <meshStandardMaterial color="#f4c96b" emissive="#d4a24c" emissiveIntensity={0.7} />
            </mesh>
          ))}
        {phase === 'naval' && <NavalBattleArenaLayer />}
        {phase === 'combat' && <TacticalCombatArenaLayer />}
      </Canvas>
    </div>
  );
});

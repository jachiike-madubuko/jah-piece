import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { computeCrewShipBonuses, useGameStore } from '../game/store';
import { simWorld } from '../game/simState';
import { SHIPWRECK_DIVE_SITES, computeShipyardNavalProfile } from '../game/harbourmasterTechTree';
import {
  OCEAN_CURRENT_LANES,
  OpenSeaEnemyVessel,
  computeCrewNavalAssists,
} from '../game/openSeaNavalEngine';

/** Lightweight stylized 3D hull & rigging scaled by Black Flag vessel class (Schooner -> Legendary) */
function OpenSeaWarshipMesh({
  vessel,
  isSelected,
}: {
  vessel: OpenSeaEnemyVessel;
  isSelected: boolean;
}) {
  const isDisabled = vessel.status === 'disabled';
  const isCapital =
    vessel.shipClass === 'frigate' ||
    vessel.shipClass === 'man-o-war' ||
    vessel.shipClass === 'legendary';
  const isHuge = vessel.shipClass === 'man-o-war' || vessel.shipClass === 'legendary';
  const sailColor = vessel.isPirateHunter
    ? '#2b1218'
    : vessel.shipClass === 'legendary'
      ? '#4a171c'
      : '#ebe0c9';
  const accentColor = vessel.isPirateHunter
    ? '#ff4d4d'
    : vessel.shipClass === 'legendary'
      ? '#f4c96b'
      : '#3b82c4';
  const sailHeight = isDisabled ? 0.65 : isHuge ? 3.5 : 2.7;

  return (
    <group scale={vessel.scale}>
      {/* Hull body */}
      <mesh position={[0, 0.72, 0]} castShadow receiveShadow>
        <boxGeometry args={[2.75, 1.35, 6.8]} />
        <meshStandardMaterial
          color={vessel.hitFlashTimer > 0 ? '#ffffff' : vessel.hullTint}
          roughness={0.78}
          metalness={0.08}
        />
      </mesh>
      {/* Tapered Bow Prow */}
      <mesh position={[0, 0.85, 3.85]} rotation={[0.18, 0, 0]} castShadow>
        <coneGeometry args={[1.45, 2.2, 4]} />
        <meshStandardMaterial color={vessel.hullTint} roughness={0.78} />
      </mesh>
      {/* Stern Quarterdeck */}
      <mesh position={[0, 1.68, -2.25]} castShadow>
        <boxGeometry args={[2.5, 0.78, 2.3]} />
        <meshStandardMaterial color="#3c2618" roughness={0.85} />
      </mesh>
      {/* Trim stripe along gunports */}
      <mesh position={[0, 1.15, 0]}>
        <boxGeometry args={[2.86, 0.24, 6.2]} />
        <meshStandardMaterial color={accentColor} roughness={0.55} />
      </mesh>

      {/* Main Mast & Sail */}
      <mesh position={[0, 3.55, 0.25]} castShadow>
        <cylinderGeometry args={[0.11, 0.15, 5.4, 7]} />
        <meshStandardMaterial color="#4a311e" roughness={0.9} />
      </mesh>
      <mesh position={[0, isDisabled ? 2.1 : 3.5, 0.42]}>
        <boxGeometry args={[3.4, sailHeight, 0.14]} />
        <meshStandardMaterial
          color={isDisabled ? '#6b655c' : sailColor}
          roughness={0.88}
        />
      </mesh>

      {/* Fore Mast for Brig / Frigate / Man-o'-War / Legendary */}
      {(isCapital || vessel.shipClass === 'brig') && (
        <group position={[0, 0, 2.15]}>
          <mesh position={[0, 2.8, 0]}>
            <cylinderGeometry args={[0.09, 0.12, 4.1, 7]} />
            <meshStandardMaterial color="#4a311e" roughness={0.9} />
          </mesh>
          <mesh position={[0, isDisabled ? 1.8 : 2.9, 0.12]}>
            <boxGeometry args={[2.45, sailHeight * 0.78, 0.12]} />
            <meshStandardMaterial color={isDisabled ? '#6b655c' : sailColor} roughness={0.88} />
          </mesh>
        </group>
      )}

      {/* Aft Mizzen Mast for Man-o'-War / Legendary */}
      {isHuge && (
        <group position={[0, 0, -2.0]}>
          <mesh position={[0, 3.1, 0]}>
            <cylinderGeometry args={[0.08, 0.11, 3.8, 7]} />
            <meshStandardMaterial color="#4a311e" roughness={0.9} />
          </mesh>
          <mesh position={[0, isDisabled ? 2.2 : 3.2, 0.1]}>
            <boxGeometry args={[2.1, sailHeight * 0.65, 0.12]} />
            <meshStandardMaterial color={accentColor} roughness={0.85} />
          </mesh>
        </group>
      )}

      {/* Masthead Flag */}
      <mesh position={[0.45, 6.1, 0.25]}>
        <boxGeometry args={[0.9, 0.42, 0.06]} />
        <meshStandardMaterial color={accentColor} emissive={accentColor} emissiveIntensity={0.25} />
      </mesh>

      {/* Selection Ring */}
      {isSelected && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.18, 0]}>
          <ringGeometry args={[4.4, 4.9, 32]} />
          <meshBasicMaterial
            color={isDisabled ? '#ff4d4d' : '#f4c96b'}
            transparent
            opacity={0.78}
            side={THREE.DoubleSide}
            polygonOffset
            polygonOffsetFactor={-2}
          />
        </mesh>
      )}

      {/* 1% Red Disabled State: Floating Anchor Beacon + Grapple Ring */}
      {isDisabled && (
        <group position={[0, 7.6, 0]}>
          {/* Stylized 3D Golden-Crimson Anchor Icon */}
          <mesh position={[0, 0.55, 0]}>
            <torusGeometry args={[0.38, 0.1, 8, 16]} />
            <meshBasicMaterial color="#ff5252" />
          </mesh>
          <mesh position={[0, -0.1, 0]}>
            <cylinderGeometry args={[0.1, 0.1, 1.35, 8]} />
            <meshBasicMaterial color="#f4c96b" />
          </mesh>
          <mesh position={[0, 0.15, 0]}>
            <boxGeometry args={[0.95, 0.14, 0.14]} />
            <meshBasicMaterial color="#f4c96b" />
          </mesh>
          <mesh position={[0, -0.68, 0]} rotation={[0, 0, Math.PI]}>
            <torusGeometry args={[0.58, 0.11, 8, 16, Math.PI]} />
            <meshBasicMaterial color="#ff5252" />
          </mesh>
        </group>
      )}

      {/* Orange Deck-Glow Brace Timing Cue when enemy is about to fire */}
      {vessel.telegraph?.orangeGlowActive && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 1.65, 0]}>
          <ringGeometry args={[2.1, 3.6, 28]} />
          <meshBasicMaterial
            color="#ff8c1a"
            transparent
            opacity={0.85}
            side={THREE.DoubleSide}
          />
        </mesh>
      )}

      {/* Exposed Glowing Red Weak-Spot Crosshairs (targetable with [Shift] Swivel Gun!) */}
      {vessel.weakSpots.map((ws) => (
        <group key={ws.id} position={[ws.localOffsetX, 1.45, ws.localOffsetZ]}>
          <mesh>
            <sphereGeometry args={[0.42, 10, 10]} />
            <meshBasicMaterial color="#ff2e2e" />
          </mesh>
          <mesh rotation={[0, Math.PI / 2, 0]}>
            <ringGeometry args={[0.55, 0.78, 16]} />
            <meshBasicMaterial color="#ffbe3b" side={THREE.DoubleSide} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/**
 * 3D Seamless Open-Sea Black Flag Naval Combat Layer:
 *  - Camera-aimed water-ribbon arcs (Port/Starboard Broadsides & Heavy Shot, Bow Chain-Shot, Stern Barrels)
 *  - Overhead Mortar Target Ring & Parabolic Shells
 *  - Live 6DOF Open-Sea Warships, Enemy Red Telegraphs, Weak-Spot Crosshairs, Floating Anchor Icons
 *  - Floating Fire Barrels, Salvage Crates, and Shipwreck Dive Site Buoys
 */
export function OpenSeaNavalLayer() {
  const phase = useGameStore((s) => s.phase);
  const isSailing = useGameStore((s) => s.isSailing);
  const openSea = useGameStore((s) => s.openSeaNaval);
  const ship = useGameStore((s) => s.ship);
  const db = useGameStore((s) => s.db);
  const selectOpenSeaVessel = useGameStore((s) => s.selectOpenSeaVessel);

  const playerArcsRef = useRef<THREE.Group>(null);
  const mortarRingRef = useRef<THREE.Group>(null);
  const braceRingRef = useRef<THREE.Mesh>(null);

  const bonuses = useMemo(() => computeCrewShipBonuses(db), [db]);
  const crewAssists = useMemo(
    () => computeCrewNavalAssists(db.crew, openSea.assignedHelmsmanId),
    [db.crew, openSea.assignedHelmsmanId],
  );
  const profile = useMemo(
    () =>
      computeShipyardNavalProfile({
        installedUpgrades: ship.upgradesInstalled,
        crewBonuses: bonuses,
      }),
    [ship.upgradesInstalled, bonuses],
  );

  // Sync player water-ribbon aiming group and mortar reticle at 60Hz directly from simWorld (zero React re-renders)
  useFrame(() => {
    if (phase !== 'playing') return;
    if (playerArcsRef.current) {
      playerArcsRef.current.visible = isSailing;
      if (isSailing) {
        playerArcsRef.current.position.set(simWorld.shipPos.x, 0.24, simWorld.shipPos.z);
        playerArcsRef.current.rotation.set(0, simWorld.shipYaw, 0);
      }
    }
    if (mortarRingRef.current) {
      const showMortar = isSailing && openSea.mortarAimActive;
      mortarRingRef.current.visible = showMortar;
      if (showMortar) {
        mortarRingRef.current.position.set(
          simWorld.shipPos.x + openSea.mortarTargetOffset.x,
          0.26,
          simWorld.shipPos.z + openSea.mortarTargetOffset.z,
        );
      }
    }
    if (braceRingRef.current) {
      braceRingRef.current.visible = isSailing && openSea.isBracing;
      if (isSailing && openSea.isBracing) {
        braceRingRef.current.position.set(simWorld.shipPos.x, 0.35, simWorld.shipPos.z);
      }
    }
  });

  if (phase !== 'playing') return null;

  const sector = openSea.activeSector;
  const isHeavyReady = !openSea.isAiming && openSea.heavyAmmo > 0;
  const broadsideColor = isHeavyReady ? '#ff7b29' : '#f8e6b8';
  const broadsideSpread = openSea.isAiming ? 0.26 : isHeavyReady ? 0.56 : 0.42;
  const broadsideReach = isHeavyReady ? 26 : 42;

  return (
    <group>
      {/* 1. CAMERA-AIMED WATER-RIBBON ARCS AROUND DAWNBREAKER */}
      <group ref={playerArcsRef}>
        {/* Port Broadside Water Arc (Left of ship = +X in ship-local frame where bow is +Z) */}
        {sector === 'port' && !openSea.mortarAimActive && (
          <mesh rotation={[-Math.PI / 2, 0, -broadsideSpread * 0.5]} position={[2.6, 0, 0]}>
            <ringGeometry args={[3.4, broadsideReach, 20, 1, 0, broadsideSpread]} />
            <meshBasicMaterial
              color={broadsideColor}
              transparent
              opacity={openSea.isAiming ? 0.44 : 0.28}
              side={THREE.DoubleSide}
              polygonOffset
              polygonOffsetFactor={-2}
            />
          </mesh>
        )}

        {/* Starboard Broadside Water Arc (Right of ship = -X in ship-local frame) */}
        {sector === 'starboard' && !openSea.mortarAimActive && (
          <mesh rotation={[-Math.PI / 2, 0, Math.PI - broadsideSpread * 0.5]} position={[-2.6, 0, 0]}>
            <ringGeometry args={[3.4, broadsideReach, 20, 1, 0, broadsideSpread]} />
            <meshBasicMaterial
              color={broadsideColor}
              transparent
              opacity={openSea.isAiming ? 0.44 : 0.28}
              side={THREE.DoubleSide}
              polygonOffset
              polygonOffsetFactor={-2}
            />
          </mesh>
        )}

        {/* Bow Chain-Shot / Double Shot Forward Arc (+Z in ship-local frame) */}
        {sector === 'bow' && !openSea.mortarAimActive && (
          <mesh rotation={[-Math.PI / 2, 0, -Math.PI / 2 - 0.16]} position={[0, 0, 3.8]}>
            <ringGeometry args={[2.8, 38, 16, 1, 0, 0.32]} />
            <meshBasicMaterial
              color={openSea.useDoubleShotBow && profile.hasDoubleShot ? '#f4c96b' : '#38bdf8'}
              transparent
              opacity={0.38}
              side={THREE.DoubleSide}
              polygonOffset
              polygonOffsetFactor={-2}
            />
          </mesh>
        )}

        {/* Stern Fire Barrel Wake Drop Zone (-Z in ship-local frame) */}
        {sector === 'stern' && !openSea.mortarAimActive && (
          <mesh rotation={[-Math.PI / 2, 0, Math.PI / 2 - 0.38]} position={[0, 0, -4.4]}>
            <ringGeometry args={[2.0, 14, 16, 1, 0, 0.76]} />
            <meshBasicMaterial
              color="#ff6b35"
              transparent
              opacity={0.36}
              side={THREE.DoubleSide}
              polygonOffset
              polygonOffsetFactor={-2}
            />
          </mesh>
        )}
      </group>

      {/* 2. OVERHEAD MORTAR IMPACT RETICLE */}
      <group ref={mortarRingRef} visible={false}>
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[9.6, 11.4, 36]} />
          <meshBasicMaterial
            color="#4fd1c5"
            transparent
            opacity={0.78}
            side={THREE.DoubleSide}
            polygonOffset
            polygonOffsetFactor={-3}
          />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[9.5, 28]} />
          <meshBasicMaterial
            color="#4fd1c5"
            transparent
            opacity={0.14}
            side={THREE.DoubleSide}
            polygonOffset
            polygonOffsetFactor={-2}
          />
        </mesh>
      </group>

      {/* 3. PLAYER BRACE SHIELD RING */}
      <mesh ref={braceRingRef} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
        <ringGeometry args={[4.6, 5.4, 32]} />
        <meshBasicMaterial
          color={openSea.braceTimingBonusActive ? '#ffae34' : '#4fd1c5'}
          transparent
          opacity={0.82}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* 4. LIVE OPEN-SEA ENEMY WARSHIPS WITH 6DOF HEAVE/ROLL/PITCH & TELEGRAPHS */}
      {openSea.vessels.map((v) => {
        if (v.status === 'sunk' || v.status === 'captured') return null;
        const isSelected = openSea.selectedVesselId === v.id;
        return (
          <group key={v.id}>
            <group
              position={[v.body.x, 0.22 + v.body.heave, v.body.z]}
              rotation={[
                v.status === 'disabled' ? 0.1 : v.body.pitch,
                v.body.yaw,
                v.status === 'disabled' ? 0.16 : v.body.roll,
              ]}
              onClick={(ev) => {
                ev.stopPropagation();
                selectOpenSeaVessel(v.id);
              }}
            >
              <OpenSeaWarshipMesh vessel={v} isSelected={isSelected} />
            </group>

            {/* Enemy Crimson Water Telegraph Danger Zone */}
            {v.telegraph && (
              <mesh
                rotation={[-Math.PI / 2, 0, 0]}
                position={[v.telegraph.targetX, 0.25, v.telegraph.targetZ]}
              >
                <ringGeometry
                  args={[
                    Math.max(1.2, v.telegraph.radius - 1.3),
                    v.telegraph.radius,
                    28,
                  ]}
                />
                <meshBasicMaterial
                  color={v.telegraph.orangeGlowActive ? '#ff7a18' : '#ef4444'}
                  transparent
                  opacity={v.telegraph.orangeGlowActive ? 0.85 : 0.55}
                  side={THREE.DoubleSide}
                  polygonOffset
                  polygonOffsetFactor={-3}
                />
              </mesh>
            )}
          </group>
        );
      })}

      {/* 5. PROJECTILES (Round, Heavy, Chain, Double, Parabolic Mortar) */}
      {openSea.projectiles.map((proj) => (
        <mesh key={proj.id} position={[proj.x, proj.y, proj.z]}>
          <sphereGeometry
            args={[proj.kind === 'mortar' ? 0.62 : proj.kind === 'heavy-shot' ? 0.48 : 0.34, 8, 8]}
          />
          <meshBasicMaterial
            color={
              proj.kind === 'chain-shot'
                ? '#38bdf8'
                : proj.kind === 'mortar'
                  ? '#4fd1c5'
                  : proj.kind === 'heavy-shot'
                    ? '#ff6b1a'
                    : '#ffd166'
            }
          />
        </mesh>
      ))}

      {/* 6. FLOATING FIRE BARRELS (Proximity Mines — Intercept Enemy Barrels with Swivel!) */}
      {openSea.fireBarrels.map((b) => (
        <group key={b.id} position={[b.x, 0.35, b.z]}>
          <mesh>
            <cylinderGeometry args={[0.55, 0.55, 0.95, 8]} />
            <meshStandardMaterial color="#6b2b1d" roughness={0.8} />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.1, 0]}>
            <ringGeometry args={[b.radius - 0.4, b.radius, 20]} />
            <meshBasicMaterial
              color={b.fromTeam === 'enemy' ? '#ff3b30' : '#ff9f1c'}
              transparent
              opacity={0.48}
              side={THREE.DoubleSide}
              polygonOffset
              polygonOffsetFactor={-2}
            />
          </mesh>
        </group>
      ))}

      {/* 7. FLOATING SALVAGE CRATES */}
      {openSea.salvageCrates.map((crate) => (
        <group key={crate.id} position={[crate.x, 0.32, crate.z]}>
          <mesh>
            <boxGeometry args={[1.3, 0.85, 1.3]} />
            <meshStandardMaterial color="#b5813d" roughness={0.75} />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.05, 0]}>
            <ringGeometry args={[1.6, 2.1, 18]} />
            <meshBasicMaterial color="#f4c96b" transparent opacity={0.65} side={THREE.DoubleSide} />
          </mesh>
        </group>
      ))}

      {/* 8. SHIPWRECK DIVE SITE BUOYS (Glow Bright Gold Once Brass Diving Bell is Purchased) */}
      {SHIPWRECK_DIVE_SITES.map((site) => {
        const dived = openSea.divedShipwreckIds.includes(site.id);
        if (dived) return null;
        return (
          <group key={site.id} position={[site.x, 0.3, site.z]}>
            <mesh position={[0, 1.4, 0]}>
              <octahedronGeometry args={[0.85, 0]} />
              <meshBasicMaterial color={profile.hasDivingBell ? '#f4c96b' : '#3d8fa8'} />
            </mesh>
            <mesh rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[4.5, 5.4, 24]} />
              <meshBasicMaterial
                color={profile.hasDivingBell ? '#f4c96b' : '#4fd1c5'}
                transparent
                opacity={profile.hasDivingBell ? 0.55 : 0.22}
                side={THREE.DoubleSide}
                polygonOffset
                polygonOffsetFactor={-2}
              />
            </mesh>
          </group>
        );
      })}
      {/* 9. NAVIGATOR SEA CURRENT JETSTREAMS ON 3D OCEAN SURFACE */}
      {crewAssists.revealsWindAndCurrents &&
        OCEAN_CURRENT_LANES.map((lane) =>
          lane.points.slice(0, -1).map((a, idx) => {
            const b = lane.points[idx + 1];
            const dx = b.x - a.x;
            const dz = b.z - a.z;
            const len = Math.hypot(dx, dz);
            const midX = (a.x + b.x) * 0.5;
            const midZ = (a.z + b.z) * 0.5;
            const rotY = Math.atan2(dx, dz);
            return (
              <group key={`${lane.id}-${idx}`} position={[midX, 0.16, midZ]} rotation={[0, rotY, 0]}>
                <mesh rotation={[-Math.PI / 2, 0, 0]}>
                  <planeGeometry args={[lane.width * 0.38, len]} />
                  <meshBasicMaterial
                    color="#38e8ff"
                    transparent
                    opacity={0.22}
                    side={THREE.DoubleSide}
                    depthWrite={false}
                    polygonOffset
                    polygonOffsetFactor={-1}
                  />
                </mesh>
                {/* Directional flow chevron */}
                <mesh position={[0, 0.08, 0]} rotation={[Math.PI / 2, 0, 0]}>
                  <coneGeometry args={[2.1, 4.2, 3]} />
                  <meshBasicMaterial color="#7ef4ff" transparent opacity={0.55} />
                </mesh>
              </group>
            );
          }),
        )}
    </group>
  );
}

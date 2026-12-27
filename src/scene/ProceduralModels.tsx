import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { IslandControlState } from '../data/schema';
import { CHARACTER_SCALE } from '../game/simState';
import { ArenaPowerUp } from '../game/arenaMechanics';
import {
  evaluateAuraParticlePosition,
  generateAuraParticleSeeds,
  getPowerUpAuraProfile,
  parseHexRgb,
} from '../game/arenaPowerUpVfx';
import {
  COMBAT_HIT_BURST_LIFETIME_MS,
  COMBAT_HIT_POPUP_LIFETIME_MS,
  CombatHitPopup,
  computeBloodiedCoatTint,
} from '../game/combatHitFeedback';
import {
  BOSS_CONE_HALF_ANGLE,
  BOSS_WAVE_BAND_WIDTH,
  BossPhaseIndex,
  TelegraphSegment,
  coneVisualFullAngle,
} from '../game/bossEncounter';
import { BossArchetypeId, Saga2BiomeId, TelegraphStyleId } from '../game/variations';
import {
  getContactShadowTexture,
  getDamagePopupTexture,
  getHealCrossParticleTexture,
  getNavySailTexture,
  getPirateSailTexture,
  getPoneglyphRuneTexture,
  getRivalSailTexture,
  getSoftGlowTexture,
  getSparkleParticleTexture,
  getStoneBumpTexture,
  getWoodBumpTexture,
} from './textures';

// Shared zero-allocation geometries & materials for character battle wounds & brief hit bursts
const SHARED_WOUND_SLASH_GEO = new THREE.PlaneGeometry(0.32, 0.068);
const SHARED_WOUND_SPOT_GEO = new THREE.CircleGeometry(0.115, 8);
const SHARED_WOUND_BROW_GEO = new THREE.PlaneGeometry(0.15, 0.036);
const SHARED_WOUND_CRIT_RING_GEO = new THREE.RingGeometry(0.95, 1.14, 24);
const SHARED_WOUND_DARK_MAT = new THREE.MeshBasicMaterial({
  color: '#7f1d1d',
  transparent: true,
  opacity: 0.9,
  side: THREE.DoubleSide,
});
const SHARED_WOUND_BRIGHT_MAT = new THREE.MeshBasicMaterial({
  color: '#dc2626',
  transparent: true,
  opacity: 0.92,
  side: THREE.DoubleSide,
});
const SHARED_WOUND_CRIT_RING_MAT = new THREE.MeshBasicMaterial({
  color: '#ef4444',
  transparent: true,
  opacity: 0.78,
  side: THREE.DoubleSide,
  depthWrite: false,
});

const SHARED_HIT_BURST_RING_GEO = new THREE.RingGeometry(0.42, 0.7, 20);
const SHARED_HIT_BURST_SHARD_GEO = new THREE.OctahedronGeometry(0.115, 0);
const HIT_BURST_SHARD_DIRS: ReadonlyArray<readonly [number, number, number]> = [
  [0.92, 0.35, 0.16],
  [-0.78, 0.52, 0.35],
  [0.24, 0.76, -0.61],
  [-0.36, 0.28, -0.89],
  [0.54, 0.62, 0.56],
];

/** Soft radial ground contact shadow disc beneath grounded actors/props */
export function ContactShadowDisc({ radius = 0.85, y = 0.03 }: { radius?: number; y?: number }) {
  const shadowTex = useMemo(() => getContactShadowTexture(), []);
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, y, 0]} renderOrder={1}>
      <circleGeometry args={[radius, 18]} />
      <meshBasicMaterial
        map={shadowTex}
        transparent
        opacity={0.52}
        depthWrite={false}
        polygonOffset
        polygonOffsetFactor={-1}
      />
    </mesh>
  );
}

/**
 * Composite 9-part stylized pirate / crew / enemy character pivoted at bottom-center (y = 0).
 * Includes boots, trousers, coat torso, metallic belt buckle, head, signature hat,
 * shoulder cape/scarf, cutlass blade, and optional deployable sailcloth glider.
 */
export function PirateCharacterMesh({
  coatColor = '#c84236',
  accentColor = '#e7be5d',
  hatStyle = 'straw',
  isGliding = false,
  highlightRingColor,
  woundRatio = 0,
  showDamageVisuals = true,
  buffAuraColor,
  scale = CHARACTER_SCALE,
}: {
  coatColor?: string;
  accentColor?: string;
  hatStyle?: 'straw' | 'tricorn' | 'bandana' | 'goggles' | 'cap' | 'navy';
  isGliding?: boolean;
  highlightRingColor?: string;
  woundRatio?: number;
  showDamageVisuals?: boolean;
  buffAuraColor?: string;
  scale?: number;
}) {
  const effectiveCoatColor = computeBloodiedCoatTint(coatColor, woundRatio, showDamageVisuals);

  return (
    <group scale={scale}>
      <ContactShadowDisc radius={0.78} y={0.03} />

      {highlightRingColor && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.07, 0]}>
          <ringGeometry args={[0.72, 0.96, 24]} />
          <meshBasicMaterial color={highlightRingColor} side={THREE.DoubleSide} />
        </mesh>
      )}

      {/* Active Smash Power-Up Aura Ring */}
      {buffAuraColor && (
        <group>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.12, 0]}>
            <ringGeometry args={[0.98, 1.24, 28]} />
            <meshBasicMaterial
              color={buffAuraColor}
              transparent
              opacity={0.85}
              side={THREE.DoubleSide}
              depthWrite={false}
            />
          </mesh>
          <mesh position={[0, 1.05, 0]} rotation={[Math.PI / 2.2, 0.3, 0]}>
            <torusGeometry args={[0.76, 0.04, 8, 24]} />
            <meshStandardMaterial
              color={buffAuraColor}
              emissive={buffAuraColor}
              emissiveIntensity={1.6}
              roughness={0.2}
            />
          </mesh>
        </group>
      )}

      {/* Zero-allocation shared battle-damage / low-HP bloodied wounds on the fighter */}
      {showDamageVisuals && woundRatio >= 0.14 && (
        <mesh
          geometry={SHARED_WOUND_SLASH_GEO}
          material={SHARED_WOUND_DARK_MAT}
          position={[0.1, 1.14, 0.34]}
          rotation={[0, 0.12, 0.58]}
        />
      )}
      {showDamageVisuals && woundRatio >= 0.38 && (
        <group>
          <mesh
            geometry={SHARED_WOUND_SLASH_GEO}
            material={SHARED_WOUND_BRIGHT_MAT}
            position={[-0.12, 0.98, 0.36]}
            rotation={[0, -0.18, -0.52]}
          />
          <mesh
            geometry={SHARED_WOUND_SPOT_GEO}
            material={SHARED_WOUND_DARK_MAT}
            position={[0.24, 1.22, -0.28]}
            rotation={[0, Math.PI, 0.25]}
          />
          <mesh
            geometry={SHARED_WOUND_SPOT_GEO}
            material={SHARED_WOUND_BRIGHT_MAT}
            position={[-0.36, 1.16, 0.14]}
            rotation={[0, -0.9, 0.2]}
            scale={[0.85, 0.85, 1]}
          />
        </group>
      )}
      {showDamageVisuals && woundRatio >= 0.68 && (
        <group>
          <mesh
            geometry={SHARED_WOUND_BROW_GEO}
            material={SHARED_WOUND_BRIGHT_MAT}
            position={[-0.08, 1.67, 0.255]}
            rotation={[0, -0.15, 0.42]}
          />
          <mesh
            geometry={SHARED_WOUND_SLASH_GEO}
            material={SHARED_WOUND_BRIGHT_MAT}
            position={[0.04, 1.05, 0.37]}
            rotation={[0, 0.05, -0.68]}
            scale={[1.15, 1.15, 1]}
          />
          <mesh
            geometry={SHARED_WOUND_CRIT_RING_GEO}
            material={SHARED_WOUND_CRIT_RING_MAT}
            rotation={[-Math.PI / 2, 0, 0]}
            position={[0, 0.095, 0]}
          />
        </group>
      )}

      {/* Left & Right Boots */}
      <mesh position={[-0.19, 0.22, 0]} castShadow>
        <cylinderGeometry args={[0.12, 0.14, 0.44, 8]} />
        <meshStandardMaterial color="#2b211c" roughness={0.82} metalness={0.05} />
      </mesh>
      <mesh position={[0.19, 0.22, 0]} castShadow>
        <cylinderGeometry args={[0.12, 0.14, 0.44, 8]} />
        <meshStandardMaterial color="#2b211c" roughness={0.82} metalness={0.05} />
      </mesh>

      {/* Trousers */}
      <mesh position={[0, 0.58, 0]} castShadow>
        <cylinderGeometry args={[0.31, 0.28, 0.42, 10]} />
        <meshStandardMaterial color="#223447" roughness={0.85} metalness={0.02} />
      </mesh>

      {/* Pirate Coat Torso (darkens toward battered crimson when bloodied) */}
      <mesh position={[0, 1.06, 0]} castShadow>
        <cylinderGeometry args={[0.29, 0.37, 0.68, 10]} />
        <meshStandardMaterial color={effectiveCoatColor} roughness={0.68} metalness={0.08} />
      </mesh>

      {/* Brass Belt Sash & Buckle */}
      <mesh position={[0, 0.78, 0]}>
        <cylinderGeometry args={[0.36, 0.36, 0.13, 12]} />
        <meshStandardMaterial color={accentColor} roughness={0.32} metalness={0.68} />
      </mesh>
      <mesh position={[0, 0.78, 0.34]}>
        <boxGeometry args={[0.18, 0.15, 0.08]} />
        <meshStandardMaterial color="#f2cf72" roughness={0.22} metalness={0.88} />
      </mesh>

      {/* Arms */}
      <mesh position={[-0.4, 1.05, 0.06]} rotation={[0.15, 0, 0.24]} castShadow>
        <capsuleGeometry args={[0.1, 0.42, 4, 8]} />
        <meshStandardMaterial color={effectiveCoatColor} roughness={0.72} metalness={0.05} />
      </mesh>
      <mesh position={[0.4, 1.05, 0.06]} rotation={[0.15, 0, -0.24]} castShadow>
        <capsuleGeometry args={[0.1, 0.42, 4, 8]} />
        <meshStandardMaterial color={effectiveCoatColor} roughness={0.72} metalness={0.05} />
      </mesh>

      {/* Billowing Shoulder Scarf / Cape */}
      <mesh position={[0, 1.24, -0.22]} rotation={[0.32, 0, 0]} castShadow>
        <boxGeometry args={[0.56, 0.54, 0.08]} />
        <meshStandardMaterial color={accentColor} roughness={0.75} metalness={0.05} />
      </mesh>

      {/* Head */}
      <mesh position={[0, 1.62, 0]} castShadow>
        <sphereGeometry args={[0.25, 14, 12]} />
        <meshStandardMaterial color="#f0c79e" roughness={0.65} metalness={0.02} />
      </mesh>

      {/* Signature Headgear */}
      {hatStyle === 'straw' && (
        <group position={[0, 1.82, 0]}>
          <mesh castShadow>
            <cylinderGeometry args={[0.48, 0.54, 0.06, 16]} />
            <meshStandardMaterial color="#e5c063" roughness={0.85} metalness={0.0} />
          </mesh>
          <mesh position={[0, 0.11, 0]} castShadow>
            <cylinderGeometry args={[0.24, 0.28, 0.18, 14]} />
            <meshStandardMaterial color="#e5c063" roughness={0.85} metalness={0.0} />
          </mesh>
          <mesh position={[0, 0.05, 0]}>
            <cylinderGeometry args={[0.275, 0.285, 0.07, 14]} />
            <meshStandardMaterial color="#c84236" roughness={0.6} />
          </mesh>
        </group>
      )}

      {hatStyle === 'tricorn' && (
        <group position={[0, 1.84, 0]}>
          <mesh castShadow>
            <coneGeometry args={[0.44, 0.26, 3]} />
            <meshStandardMaterial color="#1d2733" roughness={0.72} />
          </mesh>
          <mesh position={[0, 0.04, 0.16]}>
            <boxGeometry args={[0.2, 0.07, 0.06]} />
            <meshStandardMaterial color="#d4a24c" roughness={0.28} metalness={0.82} />
          </mesh>
        </group>
      )}

      {hatStyle === 'navy' && (
        <group position={[0, 1.83, 0]}>
          <mesh castShadow>
            <cylinderGeometry args={[0.28, 0.25, 0.16, 12]} />
            <meshStandardMaterial color="#eef4fa" roughness={0.55} />
          </mesh>
          <mesh position={[0, -0.05, 0.16]} rotation={[0.15, 0, 0]}>
            <boxGeometry args={[0.36, 0.04, 0.22]} />
            <meshStandardMaterial color="#1e4f8a" roughness={0.4} metalness={0.2} />
          </mesh>
        </group>
      )}

      {(hatStyle === 'bandana' || hatStyle === 'goggles' || hatStyle === 'cap') && (
        <group position={[0, 1.79, 0]}>
          <mesh castShadow>
            <sphereGeometry args={[0.265, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55]} />
            <meshStandardMaterial color={accentColor} roughness={0.7} />
          </mesh>
          <mesh position={[0, 0.02, 0.22]}>
            <boxGeometry args={[0.28, 0.08, 0.08]} />
            <meshStandardMaterial color="#d4a24c" roughness={0.25} metalness={0.85} />
          </mesh>
        </group>
      )}

      {/* Sheathed / Drawn Cutlass on hip */}
      <group position={[0.34, 0.85, -0.08]} rotation={[0.5, 0.1, -0.35]}>
        <mesh>
          <boxGeometry args={[0.06, 0.85, 0.1]} />
          <meshStandardMaterial color="#ced7e0" roughness={0.22} metalness={0.9} />
        </mesh>
        <mesh position={[0, -0.45, 0]}>
          <cylinderGeometry args={[0.09, 0.09, 0.14, 8]} />
          <meshStandardMaterial color="#d4a24c" roughness={0.28} metalness={0.85} />
        </mesh>
      </group>

      {/* Sailcloth Paraglider when gliding! */}
      {isGliding && (
        <group position={[0, 2.38, -0.1]}>
          <mesh rotation={[0.12, 0, 0]} castShadow>
            <boxGeometry args={[3.2, 0.07, 1.35]} />
            <meshStandardMaterial color="#f4e6c8" roughness={0.8} />
          </mesh>
          <mesh position={[0, -0.05, 0]}>
            <boxGeometry args={[3.28, 0.09, 0.12]} />
            <meshStandardMaterial color="#7d4f28" roughness={0.7} />
          </mesh>
          <mesh position={[-0.75, -0.34, 0.12]} rotation={[0, 0, -0.35]}>
            <cylinderGeometry args={[0.03, 0.03, 0.8, 6]} />
            <meshStandardMaterial color="#5c3a1e" roughness={0.8} />
          </mesh>
          <mesh position={[0.75, -0.34, 0.12]} rotation={[0, 0, 0.35]}>
            <cylinderGeometry args={[0.03, 0.03, 0.8, 6]} />
            <meshStandardMaterial color="#5c3a1e" roughness={0.8} />
          </mesh>
        </group>
      )}
    </group>
  );
}

/**
 * Composite 12-part stylized pirate sloop ("Dawnbreaker") or Navy patrol cutter.
 */
export function StylizedShipMesh({
  variant = 'player',
  sailOpen = true,
  hasBronzeCannons = false,
  hasStormSails = false,
  scale = 1,
  hullTint,
  isSelected = false,
  hitFlash = false,
  sailsRatio = 1,
}: {
  variant?: 'player' | 'navy' | 'rival';
  sailOpen?: boolean;
  hasBronzeCannons?: boolean;
  hasStormSails?: boolean;
  scale?: number;
  hullTint?: string;
  isSelected?: boolean;
  hitFlash?: boolean;
  sailsRatio?: number;
}) {
  const woodBump = useMemo(() => getWoodBumpTexture(), []);
  const sailTex = useMemo(
    () =>
      variant === 'navy'
        ? getNavySailTexture()
        : variant === 'rival'
          ? getRivalSailTexture()
          : getPirateSailTexture(),
    [variant],
  );

  const baseHull =
    hullTint ?? (variant === 'navy' ? '#dfe6ee' : variant === 'rival' ? '#5c2320' : '#6c4223');
  const hullColor = hitFlash ? '#ffcf86' : baseHull;
  const trimColor =
    variant === 'navy' ? '#1e4f8a' : variant === 'rival' ? '#c84236' : '#d4a24c';
  const flagColor =
    variant === 'navy' ? '#1e4f8a' : variant === 'rival' ? '#a62626' : '#c84236';
  const effectiveSailScaleY = sailOpen ? Math.max(0.28, sailsRatio) : 0.22;

  return (
    <group scale={scale}>
      {isSelected && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.28, 0.3]}>
          <ringGeometry args={[4.4, 5.15, 36]} />
          <meshBasicMaterial color="#ff5b49" side={THREE.DoubleSide} transparent opacity={0.88} />
        </mesh>
      )}

      {/* 1. Main Tapered Hull Body */}
      <mesh position={[0, 0.55, 0]} castShadow receiveShadow>
        <boxGeometry args={[3.4, 1.35, 7.2]} />
        <meshStandardMaterial
          color={hullColor}
          bumpMap={woodBump}
          bumpScale={0.06}
          roughness={0.78}
          metalness={0.05}
        />
      </mesh>

      {/* 2. Pointed Prow / Bow */}
      <mesh position={[0, 0.65, 4.45]} rotation={[0, Math.PI / 4, 0]} castShadow>
        <boxGeometry args={[2.45, 1.28, 2.45]} />
        <meshStandardMaterial color={hullColor} bumpMap={woodBump} bumpScale={0.05} roughness={0.78} />
      </mesh>

      {/* 3. Planks Deck Floor */}
      <mesh position={[0, 1.26, 0.1]} receiveShadow>
        <boxGeometry args={[3.1, 0.12, 7.0]} />
        <meshStandardMaterial color="#b3824d" bumpMap={woodBump} bumpScale={0.04} roughness={0.84} />
      </mesh>

      {/* 4. Raised Quarterdeck Cabin at Stern */}
      <mesh position={[0, 1.72, -2.5]} castShadow receiveShadow>
        <boxGeometry args={[3.2, 0.92, 2.2]} />
        <meshStandardMaterial color={variant === 'navy' ? '#c8d6e5' : '#57331a'} roughness={0.76} />
      </mesh>

      {/* 5. Side Gunwale Trim Rails (Brass / Navy Stripe) */}
      <mesh position={[-1.68, 1.35, 0.2]}>
        <boxGeometry args={[0.16, 0.26, 7.3]} />
        <meshStandardMaterial color={trimColor} roughness={0.32} metalness={0.72} />
      </mesh>
      <mesh position={[1.68, 1.35, 0.2]}>
        <boxGeometry args={[0.16, 0.26, 7.3]} />
        <meshStandardMaterial color={trimColor} roughness={0.32} metalness={0.72} />
      </mesh>

      {/* 6. Bowsprit & Gilded Figurehead */}
      <mesh position={[0, 1.55, 6.2]} rotation={[1.22, 0, 0]} castShadow>
        <cylinderGeometry args={[0.09, 0.16, 3.6, 8]} />
        <meshStandardMaterial color="#7d4f28" roughness={0.76} />
      </mesh>
      <mesh position={[0, 1.2, 5.7]}>
        <octahedronGeometry args={[0.42, 0]} />
        <meshStandardMaterial color="#e8bc52" roughness={0.22} metalness={0.86} />
      </mesh>

      {/* 7. Main Mast & Crow's Nest */}
      <mesh position={[0, 4.9, 0.4]} castShadow>
        <cylinderGeometry args={[0.14, 0.22, 7.6, 10]} />
        <meshStandardMaterial color="#5d381c" roughness={0.82} />
      </mesh>
      <mesh position={[0, 7.45, 0.4]} castShadow>
        <cylinderGeometry args={[0.68, 0.52, 0.72, 10]} />
        <meshStandardMaterial color="#7c4e29" roughness={0.78} />
      </mesh>

      {/* 8. Horizontal Yardarm Spar */}
      <mesh position={[0, 6.4, 0.4]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.08, 0.08, 5.2, 8]} />
        <meshStandardMaterial color="#5d381c" roughness={0.8} />
      </mesh>

      {/* 9. Billowing Main Sail with Custom Emblem Texture */}
      <mesh
        position={[0, 4.4, sailOpen ? 0.85 : 0.56]}
        scale={[1, effectiveSailScaleY, 1]}
        castShadow
      >
        <boxGeometry args={[4.6, 3.8, 0.14]} />
        <meshStandardMaterial
          map={sailTex}
          color={hasStormSails ? '#fff5dc' : sailsRatio < 0.5 ? '#c4b8a6' : '#ffffff'}
          roughness={0.82}
          metalness={0.02}
        />
      </mesh>

      {/* 10. Masthead Pennant Flag */}
      <mesh position={[0.75, 8.65, 0.4]}>
        <boxGeometry args={[1.5, 0.52, 0.06]} />
        <meshStandardMaterial color={flagColor} roughness={0.68} />
      </mesh>

      {/* 11. Helm Steering Wheel */}
      <mesh position={[0, 2.55, -1.65]}>
        <torusGeometry args={[0.42, 0.06, 8, 16]} />
        <meshStandardMaterial color="#d4a24c" roughness={0.28} metalness={0.78} />
      </mesh>

      {/* 12. Twin Deck Cannons + Stern Lantern */}
      {[-1.55, 1.55].map((cx, i) => (
        <mesh
          key={i}
          position={[cx, 1.52, 1.2]}
          rotation={[0, 0, Math.PI / 2]}
          castShadow
        >
          <cylinderGeometry args={[0.18, 0.22, 1.15, 10]} />
          <meshStandardMaterial
            color={hasBronzeCannons ? '#c79238' : '#2a3038'}
            roughness={0.28}
            metalness={0.88}
          />
        </mesh>
      ))}
      <mesh position={[0, 2.65, -3.55]}>
        <sphereGeometry args={[0.24, 10, 10]} />
        <meshStandardMaterial
          color="#ffd875"
          emissive="#ffae33"
          emissiveIntensity={1.6}
          roughness={0.2}
        />
      </mesh>
    </group>
  );
}

/**
 * Composite 3D Grappled Twin-Ship Boarding Arena floating directly on the open ocean.
 * Renders Dawnbreaker (south deck, z = +4.4) lashed alongside the boarded Enemy Warship
 * (north deck, z = -4.4) connected by twin heavy timber boarding gangplanks at y = 1.45.
 */
export function ShipDeckBoardingArenaMesh({
  enemyFaction = 'navy',
  barrageDamageRatio = 0.25,
}: {
  enemyFaction?: 'navy' | 'rival';
  barrageDamageRatio?: number;
}) {
  const woodBump = useMemo(() => getWoodBumpTexture(), []);
  const pirateSail = useMemo(() => getPirateSailTexture(), []);
  const enemySail = useMemo(
    () => (enemyFaction === 'rival' ? getRivalSailTexture() : getNavySailTexture()),
    [enemyFaction],
  );
  const enemyHull = enemyFaction === 'rival' ? '#59211e' : '#cfd9e5';
  const enemyTrim = enemyFaction === 'rival' ? '#c84236' : '#1e4f8a';
  const scorchCount = barrageDamageRatio >= 0.4 ? 3 : barrageDamageRatio >= 0.12 ? 2 : 0;

  return (
    <group>
      {/* ===== SOUTH SHIP: DAWNBREAKER BOARDING DECK (z = +4.4) ===== */}
      <group position={[0, 0, 4.4]}>
        {/* Lower hull seated in waves */}
        <mesh position={[0, 0.55, 0]} castShadow receiveShadow>
          <boxGeometry args={[12.8, 1.65, 5.2]} />
          <meshStandardMaterial color="#613a1f" bumpMap={woodBump} bumpScale={0.06} roughness={0.8} />
        </mesh>
        {/* Walkable main plank deck (top at y = 1.45) */}
        <mesh position={[0, 1.38, 0]} receiveShadow>
          <boxGeometry args={[12.4, 0.16, 4.9]} />
          <meshStandardMaterial color="#b3824d" bumpMap={woodBump} bumpScale={0.05} roughness={0.84} />
        </mesh>
        {/* Tapered Prow & Walkable Raised Stern (top at y = 2.25) */}
        <mesh position={[7.2, 0.66, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
          <boxGeometry args={[3.2, 1.32, 3.2]} />
          <meshStandardMaterial color="#613a1f" bumpMap={woodBump} bumpScale={0.05} roughness={0.8} />
        </mesh>
        <mesh position={[-6.0, 1.85, 0]} castShadow receiveShadow>
          <boxGeometry args={[2.2, 0.8, 4.9]} />
          <meshStandardMaterial color="#8f6338" bumpMap={woodBump} bumpScale={0.04} roughness={0.82} />
        </mesh>
        {/* Outer gunwale rail + brass trim */}
        <mesh position={[0, 1.82, 2.45]} castShadow>
          <boxGeometry args={[12.6, 0.72, 0.28]} />
          <meshStandardMaterial color="#704425" roughness={0.74} />
        </mesh>
        <mesh position={[0, 2.2, 2.45]}>
          <boxGeometry args={[12.7, 0.12, 0.32]} />
          <meshStandardMaterial color="#d4a24c" roughness={0.3} metalness={0.75} />
        </mesh>
        {/* Dawnbreaker Main Mast & Sail (positioned to the side so camera has unobstructed sightline) */}
        <mesh position={[-4.8, 5.4, 1.8]} castShadow>
          <cylinderGeometry args={[0.18, 0.26, 8.2, 10]} />
          <meshStandardMaterial color="#5a361a" roughness={0.82} />
        </mesh>
        <mesh position={[-4.8, 6.2, 1.4]} castShadow>
          <boxGeometry args={[4.4, 3.2, 0.14]} />
          <meshStandardMaterial map={pirateSail} roughness={0.84} />
        </mesh>
        {/* Broadside cannons along rail */}
        {[-3.2, 0, 3.2].map((cx) => (
          <group key={cx} position={[cx, 1.62, -2.0]}>
            <mesh position={[0, 0, 0]} castShadow>
              <boxGeometry args={[0.72, 0.34, 0.86]} />
              <meshStandardMaterial color="#5c3920" roughness={0.82} />
            </mesh>
            <mesh position={[0, 0.22, -0.14]} rotation={[Math.PI / 2, 0, 0]} castShadow>
              <cylinderGeometry args={[0.16, 0.21, 1.15, 10]} />
              <meshStandardMaterial color="#c79238" roughness={0.28} metalness={0.85} />
            </mesh>
          </group>
        ))}
      </group>

      {/* ===== NORTH SHIP: BOARDED ENEMY WARSHIP DECK (z = -4.4) ===== */}
      <group position={[0, 0, -4.4]}>
        {/* Lower warship hull */}
        <mesh position={[0, 0.55, 0]} castShadow receiveShadow>
          <boxGeometry args={[14.6, 1.72, 5.8]} />
          <meshStandardMaterial color={enemyHull} bumpMap={woodBump} bumpScale={0.05} roughness={0.76} />
        </mesh>
        {/* Walkable main deck (top at y = 1.45) */}
        <mesh position={[0, 1.38, 0]} receiveShadow>
          <boxGeometry args={[14.0, 0.16, 5.4]} />
          <meshStandardMaterial color="#9c754d" bumpMap={woodBump} bumpScale={0.05} roughness={0.84} />
        </mesh>
        {/* Warship prow */}
        <mesh position={[-7.8, 0.68, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
          <boxGeometry args={[3.5, 1.38, 3.5]} />
          <meshStandardMaterial color={enemyHull} roughness={0.78} />
        </mesh>

        {/* Walkable Raised Enemy Quarterdeck (x in [+4.9, +7.8], top flush at y = 2.45 for High Ground +2!) */}
        <mesh position={[6.35, 1.95, 0]} castShadow receiveShadow>
          <boxGeometry args={[2.9, 1.0, 5.4]} />
          <meshStandardMaterial color={enemyTrim} roughness={0.72} />
        </mesh>
        <mesh position={[6.35, 2.43, 0]} receiveShadow>
          <boxGeometry args={[2.82, 0.08, 5.26]} />
          <meshStandardMaterial color="#a88054" bumpMap={woodBump} bumpScale={0.04} roughness={0.84} />
        </mesh>
        {/* Quarterdeck Wooden Ascent Steps */}
        <mesh position={[4.68, 1.65, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.55, 0.34, 2.2]} />
          <meshStandardMaterial color="#8c643c" roughness={0.85} />
        </mesh>
        <mesh position={[4.95, 1.98, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.45, 0.34, 2.2]} />
          <meshStandardMaterial color="#8c643c" roughness={0.85} />
        </mesh>
        {/* Ornate Enemy Ship Helm Wheel on Quarterdeck */}
        <group position={[7.0, 3.05, 0]}>
          <mesh position={[0, -0.32, 0]} castShadow>
            <boxGeometry args={[0.32, 0.64, 0.36]} />
            <meshStandardMaterial color="#4e3018" roughness={0.8} />
          </mesh>
          <mesh position={[-0.22, 0.12, 0]} rotation={[0, Math.PI / 2, 0]} castShadow>
            <torusGeometry args={[0.44, 0.06, 8, 16]} />
            <meshStandardMaterial color="#d4a24c" roughness={0.35} metalness={0.72} />
          </mesh>
        </group>
        {/* Stern Brass Lantern & Faction Banner */}
        <group position={[7.5, 2.45, -2.1]}>
          <mesh position={[0, 1.15, 0]} castShadow>
            <cylinderGeometry args={[0.05, 0.07, 2.3, 8]} />
            <meshStandardMaterial color="#3c4654" roughness={0.4} metalness={0.8} />
          </mesh>
          <mesh position={[0, 2.32, 0]}>
            <boxGeometry args={[0.28, 0.36, 0.28]} />
            <meshStandardMaterial
              color="#ffd670"
              emissive="#ff9f2e"
              emissiveIntensity={1.1}
              roughness={0.25}
            />
          </mesh>
        </group>

        {/* Outer armored gunwale rail */}
        <mesh position={[0, 1.88, -2.75]} castShadow>
          <boxGeometry args={[14.4, 0.82, 0.32]} />
          <meshStandardMaterial color={enemyHull} roughness={0.7} />
        </mesh>
        <mesh position={[0, 2.32, -2.75]}>
          <boxGeometry args={[14.5, 0.14, 0.36]} />
          <meshStandardMaterial color={enemyTrim} roughness={0.35} metalness={0.62} />
        </mesh>
        {/* Warship Main Mast & Emblem Sail */}
        <mesh position={[4.5, 5.8, -2.1]} castShadow>
          <cylinderGeometry args={[0.2, 0.3, 9.0, 10]} />
          <meshStandardMaterial color="#4e3119" roughness={0.82} />
        </mesh>
        <mesh position={[4.5, 6.7, -1.7]} castShadow>
          <boxGeometry args={[5.0, 3.6, 0.16]} />
          <meshStandardMaterial map={enemySail} roughness={0.84} />
        </mesh>
        {/* Enemy Deck Cannons */}
        {[-3.6, 0, 3.2].map((cx) => (
          <group key={cx} position={[cx, 1.62, 2.2]}>
            <mesh castShadow>
              <boxGeometry args={[0.74, 0.34, 0.86]} />
              <meshStandardMaterial color="#3b434d" roughness={0.78} />
            </mesh>
            <mesh position={[0, 0.22, 0.14]} rotation={[Math.PI / 2, 0, 0]} castShadow>
              <cylinderGeometry args={[0.18, 0.23, 1.25, 10]} />
              <meshStandardMaterial color="#2a3038" roughness={0.32} metalness={0.86} />
            </mesh>
          </group>
        ))}

        {/* Cannon Barrage Battle Scars (charred impact craters & smoldering embers on enemy deck) */}
        {[
          { x: -4.2, z: -0.4, r: 0.95 },
          { x: 0.6, z: -1.1, r: 1.1 },
          { x: -1.4, z: 1.1, r: 0.85 },
        ]
          .slice(0, scorchCount)
          .map((scar, idx) => (
            <group key={idx} position={[scar.x, 1.48, scar.z]}>
              <mesh rotation={[-Math.PI / 2, 0, 0]}>
                <circleGeometry args={[scar.r, 14]} />
                <meshStandardMaterial
                  color="#261c17"
                  roughness={0.95}
                  polygonOffset
                  polygonOffsetFactor={-1}
                  polygonOffsetUnits={-1}
                />
              </mesh>
              <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.015, 0]}>
                <circleGeometry args={[scar.r * 0.42, 12]} />
                <meshStandardMaterial
                  color="#ff7a33"
                  emissive="#ff5514"
                  emissiveIntensity={1.25}
                  roughness={0.6}
                />
              </mesh>
            </group>
          ))}
      </group>

      {/* ===== TWIN TIMBER BOARDING GANGPLANKS & GRAPPLING CHAINS (z = 0) ===== */}
      {[-2.8, 2.8].map((px) => (
        <group key={px} position={[px, 1.38, 0]}>
          <mesh castShadow receiveShadow>
            <boxGeometry args={[2.2, 0.18, 4.4]} />
            <meshStandardMaterial color="#8f5f32" bumpMap={woodBump} bumpScale={0.05} roughness={0.86} />
          </mesh>
          {/* Side rope railings */}
          {[-1.02, 1.02].map((rx) => (
            <mesh key={rx} position={[rx, 0.24, 0]}>
              <boxGeometry args={[0.08, 0.08, 4.35]} />
              <meshStandardMaterial color="#c8a870" roughness={0.9} />
            </mesh>
          ))}
          {/* Iron grapple cleats at both ends */}
          <mesh position={[-0.9, 0.16, -1.8]}>
            <boxGeometry args={[0.26, 0.18, 0.42]} />
            <meshStandardMaterial color="#3b444f" roughness={0.35} metalness={0.85} />
          </mesh>
          <mesh position={[0.9, 0.16, 1.8]}>
            <boxGeometry args={[0.26, 0.18, 0.42]} />
            <meshStandardMaterial color="#3b444f" roughness={0.35} metalness={0.85} />
          </mesh>
        </group>
      ))}

      {/* ===== TAUT GRAPPLING LINES & HOOKS LASHING BOTH HULLS TOGETHER ===== */}
      {[-5.2, 0, 5.2].map((gx) => (
        <group key={gx} position={[gx, 1.92, 0]}>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.045, 0.045, 4.5, 6]} />
            <meshStandardMaterial color="#c2a36b" roughness={0.88} />
          </mesh>
          <mesh position={[0, 0.02, -2.15]}>
            <boxGeometry args={[0.32, 0.14, 0.28]} />
            <meshStandardMaterial color="#424d5c" roughness={0.3} metalness={0.88} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/** Composite 5-10 part island landmarks pivoted at y = 0 */
export function LandmarkMesh({
  type,
  accentColor = '#d4a24c',
  discovered = false,
}: {
  type: 'lighthouse' | 'watchtower' | 'drydock' | 'obsidian-arch' | 'sea-gate';
  accentColor?: string;
  discovered?: boolean;
}) {
  const stoneBump = useMemo(() => getStoneBumpTexture(), []);
  const woodBump = useMemo(() => getWoodBumpTexture(), []);

  if (type === 'lighthouse') {
    return (
      <group>
        {/* Stone octagonal plinth */}
        <mesh position={[0, 1.2, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[2.5, 3.0, 2.4, 8]} />
          <meshStandardMaterial color="#8e8a80" bumpMap={stoneBump} bumpScale={0.07} roughness={0.86} />
        </mesh>
        {/* Lower white tower */}
        <mesh position={[0, 4.6, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[1.85, 2.3, 4.6, 8]} />
          <meshStandardMaterial color="#ede7d8" roughness={0.78} />
        </mesh>
        {/* Crimson maritime band */}
        <mesh position={[0, 8.1, 0]} castShadow>
          <cylinderGeometry args={[1.55, 1.85, 2.4, 8]} />
          <meshStandardMaterial color="#c84236" roughness={0.72} />
        </mesh>
        {/* Brass observation gallery */}
        <mesh position={[0, 9.5, 0]} castShadow>
          <cylinderGeometry args={[2.1, 1.75, 0.45, 8]} />
          <meshStandardMaterial color="#c9963f" roughness={0.3} metalness={0.8} />
        </mesh>
        {/* Glowing beacon lantern */}
        <mesh position={[0, 10.65, 0]}>
          <cylinderGeometry args={[1.15, 1.15, 1.8, 8]} />
          <meshStandardMaterial
            color="#ffe599"
            emissive="#ffb838"
            emissiveIntensity={discovered ? 2.1 : 1.3}
            roughness={0.18}
          />
        </mesh>
        {/* Copper dome roof */}
        <mesh position={[0, 12.15, 0]} castShadow>
          <coneGeometry args={[1.55, 1.6, 8]} />
          <meshStandardMaterial color="#2a7b73" roughness={0.35} metalness={0.62} />
        </mesh>
      </group>
    );
  }

  if (type === 'watchtower') {
    return (
      <group>
        <mesh position={[0, 1.4, 0]} castShadow receiveShadow>
          <boxGeometry args={[4.4, 2.8, 4.4]} />
          <meshStandardMaterial color="#68707a" bumpMap={stoneBump} bumpScale={0.08} roughness={0.88} />
        </mesh>
        <mesh position={[0, 5.2, 0]} castShadow>
          <boxGeometry args={[3.2, 4.8, 3.2]} />
          <meshStandardMaterial color="#7d532c" bumpMap={woodBump} bumpScale={0.06} roughness={0.8} />
        </mesh>
        <mesh position={[0, 8.0, 0]} castShadow>
          <boxGeometry args={[4.2, 0.5, 4.2]} />
          <meshStandardMaterial color="#593a1d" roughness={0.82} />
        </mesh>
        <mesh position={[0, 9.7, 0]} castShadow>
          <coneGeometry args={[3.1, 2.4, 4]} />
          <meshStandardMaterial color={accentColor} roughness={0.7} />
        </mesh>
        <mesh position={[0, 8.65, 1.6]}>
          <sphereGeometry args={[0.45, 10, 10]} />
          <meshStandardMaterial color="#ffb84d" emissive="#ff7b1c" emissiveIntensity={1.6} />
        </mesh>
      </group>
    );
  }

  if (type === 'drydock') {
    return (
      <group>
        {[-3.4, 3.4].map((x, idx) => (
          <group key={idx} position={[x, 0, 0]}>
            <mesh position={[0, 4.2, 0]} castShadow>
              <boxGeometry args={[0.9, 8.4, 0.9]} />
              <meshStandardMaterial color="#7a4e28" bumpMap={woodBump} bumpScale={0.05} roughness={0.82} />
            </mesh>
            <mesh position={[x < 0 ? 1.4 : -1.4, 7.6, 0]} rotation={[0, 0, x < 0 ? -0.35 : 0.35]}>
              <boxGeometry args={[3.4, 0.5, 0.55]} />
              <meshStandardMaterial color="#9c6a3b" roughness={0.78} />
            </mesh>
          </group>
        ))}
        <mesh position={[0, 8.4, 0]} castShadow>
          <boxGeometry args={[8.4, 0.7, 1.1]} />
          <meshStandardMaterial color="#2aa89c" roughness={0.45} metalness={0.25} />
        </mesh>
        <mesh position={[0, 1.1, 0]} receiveShadow>
          <boxGeometry args={[5.2, 1.4, 6.2]} />
          <meshStandardMaterial color="#8f6338" roughness={0.82} />
        </mesh>
      </group>
    );
  }

  if (type === 'obsidian-arch') {
    return (
      <group>
        <mesh position={[-3.2, 4.2, 0]} rotation={[0, 0, -0.22]} castShadow>
          <cylinderGeometry args={[1.1, 1.8, 8.8, 7]} />
          <meshStandardMaterial color="#2d282c" roughness={0.78} metalness={0.18} />
        </mesh>
        <mesh position={[3.2, 4.2, 0]} rotation={[0, 0, 0.22]} castShadow>
          <cylinderGeometry args={[1.1, 1.8, 8.8, 7]} />
          <meshStandardMaterial color="#2d282c" roughness={0.78} metalness={0.18} />
        </mesh>
        <mesh position={[0, 8.2, 0]} castShadow>
          <boxGeometry args={[6.2, 1.8, 2.2]} />
          <meshStandardMaterial color="#3b3236" roughness={0.72} metalness={0.2} />
        </mesh>
        <mesh position={[0, 7.3, 0]}>
          <octahedronGeometry args={[1.1, 0]} />
          <meshStandardMaterial color="#ff6b2b" emissive="#e84917" emissiveIntensity={1.8} roughness={0.3} />
        </mesh>
      </group>
    );
  }

  // Sea-Gate Citadel
  return (
    <group>
      {[-3.8, 3.8].map((x, idx) => (
        <group key={idx} position={[x, 0, 0]}>
          <mesh position={[0, 4.8, 0]} castShadow receiveShadow>
            <boxGeometry args={[3.2, 9.6, 3.2]} />
            <meshStandardMaterial color="#cfd5db" bumpMap={stoneBump} bumpScale={0.06} roughness={0.76} />
          </mesh>
          <mesh position={[0, 10.2, 0]} castShadow>
            <coneGeometry args={[2.5, 2.2, 4]} />
            <meshStandardMaterial color="#1e4f8a" roughness={0.45} metalness={0.25} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 7.2, 0]} castShadow>
        <boxGeometry args={[6.4, 2.1, 2.4]} />
        <meshStandardMaterial color="#dce2e8" bumpMap={stoneBump} bumpScale={0.05} roughness={0.72} />
      </mesh>
      <mesh position={[0, 7.2, 1.28]}>
        <circleGeometry args={[0.9, 16]} />
        <meshStandardMaterial color="#d4a24c" roughness={0.24} metalness={0.88} />
      </mesh>
    </group>
  );
}

/** Composite 5-part coastal building */
export function BuildingMesh({
  kind,
  accentColor = '#c84236',
}: {
  kind: 'tavern' | 'workshop' | 'house' | 'barracks' | 'market';
  accentColor?: string;
}) {
  const woodBump = useMemo(() => getWoodBumpTexture(), []);
  const wallColor =
    kind === 'barracks' ? '#dde3e9' : kind === 'market' ? '#f0dfbe' : kind === 'tavern' ? '#e7d5b5' : '#dfd2b8';
  const roofColor =
    kind === 'barracks' ? '#1e4f8a' : kind === 'market' ? '#2aa89c' : kind === 'workshop' ? '#6d472c' : accentColor;
  const w = kind === 'barracks' || kind === 'tavern' ? 5.2 : 3.8;
  const d = kind === 'tavern' ? 4.4 : 3.6;

  return (
    <group>
      {/* Foundation stone plinth */}
      <mesh position={[0, 0.35, 0]} receiveShadow castShadow>
        <boxGeometry args={[w + 0.3, 0.7, d + 0.3]} />
        <meshStandardMaterial color="#6e6d68" roughness={0.9} />
      </mesh>
      {/* Main walls */}
      <mesh position={[0, 1.9, 0]} castShadow receiveShadow>
        <boxGeometry args={[w, 2.4, d]} />
        <meshStandardMaterial color={wallColor} roughness={0.82} />
      </mesh>
      {/* Pitched roof */}
      <mesh position={[0, 3.9, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
        <coneGeometry args={[Math.max(w, d) * 0.78, 2.1, 4]} />
        <meshStandardMaterial color={roofColor} bumpMap={woodBump} bumpScale={0.04} roughness={0.68} />
      </mesh>
      {/* Framed doorway with solid jambs */}
      <mesh position={[0, 1.35, d / 2 + 0.04]}>
        <boxGeometry args={[1.1, 1.65, 0.14]} />
        <meshStandardMaterial color="#51341d" roughness={0.78} />
      </mesh>
      {/* Warm glowing windows */}
      {[-w * 0.28, w * 0.28].map((wx, i) => (
        <mesh key={i} position={[wx, 2.0, d / 2 + 0.05]}>
          <boxGeometry args={[0.68, 0.68, 0.08]} />
          <meshStandardMaterial color="#ffe08c" emissive="#ffad33" emissiveIntensity={0.85} roughness={0.2} />
        </mesh>
      ))}
    </group>
  );
}

/** Dynamic Island Control Flagpole reflecting live neutral/allied/contested/pirate-held/navy-held state */
export function ControlBannerMesh({ controlState }: { controlState: IslandControlState }) {
  const flagColor =
    controlState === 'pirate-held'
      ? '#c84236'
      : controlState === 'allied'
        ? '#2aa89c'
        : controlState === 'navy-held'
          ? '#1e4f8a'
          : controlState === 'contested'
            ? '#e38c2b'
            : '#d4a24c';

  return (
    <group>
      <mesh position={[0, 0.25, 0]}>
        <cylinderGeometry args={[0.65, 0.85, 0.5, 8]} />
        <meshStandardMaterial color="#73767a" roughness={0.85} />
      </mesh>
      <mesh position={[0, 3.2, 0]} castShadow>
        <cylinderGeometry args={[0.09, 0.12, 5.8, 8]} />
        <meshStandardMaterial color="#c99c45" roughness={0.3} metalness={0.8} />
      </mesh>
      <mesh position={[1.05, 5.25, 0]} castShadow>
        <boxGeometry args={[2.0, 1.1, 0.08]} />
        <meshStandardMaterial color={flagColor} roughness={0.65} />
      </mesh>
      <mesh position={[0, 6.2, 0]}>
        <sphereGeometry args={[0.2, 10, 10]} />
        <meshStandardMaterial color="#f2cf72" roughness={0.22} metalness={0.9} />
      </mesh>
    </group>
  );
}

/** Crafting Bench, Cooking Pot, Chest, and Resource Node composite props */
export function CraftingBenchProp() {
  return (
    <group>
      <ContactShadowDisc radius={1.25} />
      <mesh position={[0, 0.9, 0]} castShadow>
        <boxGeometry args={[2.1, 0.2, 1.1]} />
        <meshStandardMaterial color="#875930" roughness={0.8} />
      </mesh>
      {[-0.85, 0.85].map((x, i) => (
        <mesh key={i} position={[x, 0.45, 0]} castShadow>
          <boxGeometry args={[0.22, 0.9, 0.9]} />
          <meshStandardMaterial color="#59381c" roughness={0.85} />
        </mesh>
      ))}
      {/* Iron Anvil */}
      <mesh position={[-0.45, 1.18, 0]} castShadow>
        <boxGeometry args={[0.62, 0.36, 0.38]} />
        <meshStandardMaterial color="#3a424d" roughness={0.3} metalness={0.88} />
      </mesh>
      {/* Glowing Fuse Stone Sample */}
      <mesh position={[0.55, 1.24, 0]}>
        <octahedronGeometry args={[0.26, 0]} />
        <meshStandardMaterial color="#ff9240" emissive="#ff6b1a" emissiveIntensity={1.4} roughness={0.25} />
      </mesh>
    </group>
  );
}

export function CookingPotProp() {
  return (
    <group>
      <ContactShadowDisc radius={1.2} />
      {/* Stone fire ring */}
      <mesh position={[0, 0.22, 0]}>
        <torusGeometry args={[0.82, 0.22, 7, 12]} />
        <meshStandardMaterial color="#6e6c67" roughness={0.9} />
      </mesh>
      {/* Glowing embers */}
      <mesh position={[0, 0.24, 0]}>
        <cylinderGeometry args={[0.62, 0.68, 0.22, 10]} />
        <meshStandardMaterial color="#ff6a1a" emissive="#ff4e00" emissiveIntensity={1.7} roughness={0.5} />
      </mesh>
      {/* Iron cauldron */}
      <mesh position={[0, 0.88, 0]} castShadow>
        <sphereGeometry args={[0.58, 12, 10]} />
        <meshStandardMaterial color="#272c33" roughness={0.35} metalness={0.82} />
      </mesh>
      {/* Golden stew shimmer */}
      <mesh position={[0, 1.24, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.45, 12]} />
        <meshStandardMaterial color="#f5b841" emissive="#d98718" emissiveIntensity={0.6} roughness={0.2} />
      </mesh>
    </group>
  );
}

export function TreasureChestProp({ opened }: { opened: boolean }) {
  return (
    <group>
      <ContactShadowDisc radius={0.95} />
      <mesh position={[0, 0.42, 0]} castShadow>
        <boxGeometry args={[1.25, 0.72, 0.82]} />
        <meshStandardMaterial color="#7c4b23" roughness={0.78} />
      </mesh>
      <mesh
        position={[0, opened ? 0.96 : 0.86, opened ? -0.35 : 0]}
        rotation={[opened ? -0.95 : 0, 0, 0]}
        castShadow
      >
        <boxGeometry args={[1.3, 0.28, 0.86]} />
        <meshStandardMaterial color="#8f592c" roughness={0.76} />
      </mesh>
      <mesh position={[0, 0.65, 0.42]}>
        <boxGeometry args={[0.24, 0.26, 0.1]} />
        <meshStandardMaterial
          color="#f0c858"
          emissive={opened ? '#000000' : '#c98e1e'}
          emissiveIntensity={opened ? 0 : 0.8}
          roughness={0.22}
          metalness={0.88}
        />
      </mesh>
    </group>
  );
}

export function ResourceNodeProp({ itemId, gathered }: { itemId: string; gathered: boolean }) {
  if (gathered) return null;
  const color =
    itemId === 'iron-ore'
      ? '#6e8399'
      : itemId === 'flame-stone'
        ? '#f2642c'
        : itemId === 'shock-coil'
          ? '#46c7e8'
          : itemId === 'sea-herb'
            ? '#40c27d'
            : itemId === 'sea-bass'
              ? '#5ca8e6'
              : '#a87643';
  const emissive = itemId === 'flame-stone' || itemId === 'shock-coil' ? color : '#000000';

  return (
    <group>
      <ContactShadowDisc radius={0.85} />
      <mesh position={[0, 0.42, 0]} castShadow>
        <dodecahedronGeometry args={[0.52, 0]} />
        <meshStandardMaterial
          color={color}
          emissive={emissive}
          emissiveIntensity={emissive !== '#000000' ? 0.65 : 0}
          roughness={itemId === 'iron-ore' ? 0.32 : 0.72}
          metalness={itemId === 'iron-ore' || itemId === 'shock-coil' ? 0.72 : 0.08}
        />
      </mesh>
      <mesh position={[0.42, 0.26, 0.28]} rotation={[0.4, 0.5, 0.2]} castShadow>
        <dodecahedronGeometry args={[0.32, 0]} />
        <meshStandardMaterial color={color} roughness={0.68} />
      </mesh>
      <mesh position={[-0.36, 0.24, -0.22]} rotation={[0.2, 0.9, 0.3]} castShadow>
        <dodecahedronGeometry args={[0.28, 0]} />
        <meshStandardMaterial color={color} roughness={0.75} />
      </mesh>
    </group>
  );
}

/**
 * Composite 11-part Crimson Wake / Saga II Rival Warship patrolling the open sea lanes.
 * Hot-swaps hull, sail, and trim accents live with the selected Saga II biome archetype.
 */
export function RivalShipMesh({
  hullColor = '#2c2226',
  sailColor = '#c94726',
  accentColor = '#ff9638',
}: {
  hullColor?: string;
  sailColor?: string;
  accentColor?: string;
}) {
  const woodBump = useMemo(() => getWoodBumpTexture(), []);
  const sailTex = useMemo(() => getRivalSailTexture(), []);

  return (
    <group scale={1.14}>
      {/* Main Heavy Warship Hull */}
      <mesh position={[0, 0.65, 0]} castShadow receiveShadow>
        <boxGeometry args={[3.9, 1.55, 8.4]} />
        <meshStandardMaterial color={hullColor} bumpMap={woodBump} bumpScale={0.07} roughness={0.74} metalness={0.12} />
      </mesh>
      {/* Iron-Clad Ramming Prow */}
      <mesh position={[0, 0.72, 5.1]} rotation={[0, Math.PI / 4, 0]} castShadow>
        <boxGeometry args={[2.75, 1.45, 2.75]} />
        <meshStandardMaterial color={hullColor} roughness={0.72} metalness={0.18} />
      </mesh>
      <mesh position={[0, 0.52, 6.95]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <coneGeometry args={[0.62, 2.2, 6]} />
        <meshStandardMaterial color="#3c4652" roughness={0.28} metalness={0.86} />
      </mesh>
      {/* Armored Gunwales & Accent Trim */}
      {[-1.96, 1.96].map((x, idx) => (
        <mesh key={idx} position={[x, 1.48, 0.1]}>
          <boxGeometry args={[0.22, 0.34, 8.5]} />
          <meshStandardMaterial color={accentColor} roughness={0.34} metalness={0.72} />
        </mesh>
      ))}
      {/* Raised Aft War-Castle */}
      <mesh position={[0, 1.95, -2.9]} castShadow>
        <boxGeometry args={[3.6, 1.25, 2.5]} />
        <meshStandardMaterial color={hullColor} roughness={0.76} />
      </mesh>
      {/* Fore & Main Masts */}
      <mesh position={[0, 5.4, 1.6]} castShadow>
        <cylinderGeometry args={[0.14, 0.22, 8.6, 9]} />
        <meshStandardMaterial color="#382419" roughness={0.84} />
      </mesh>
      <mesh position={[0, 4.7, -1.5]} castShadow>
        <cylinderGeometry args={[0.12, 0.18, 7.2, 9]} />
        <meshStandardMaterial color="#382419" roughness={0.84} />
      </mesh>
      {/* Fore & Main Rival Sails with Emblem */}
      <mesh position={[0, 4.9, 2.08]} castShadow>
        <boxGeometry args={[5.2, 4.1, 0.16]} />
        <meshStandardMaterial map={sailTex} color={sailColor} roughness={0.78} />
      </mesh>
      <mesh position={[0, 4.3, -1.08]} castShadow>
        <boxGeometry args={[4.1, 3.2, 0.15]} />
        <meshStandardMaterial map={sailTex} color={sailColor} roughness={0.78} />
      </mesh>
      {/* War Pennant & Glowing Bow Lantern */}
      <mesh position={[0.9, 9.4, 1.6]}>
        <boxGeometry args={[1.8, 0.6, 0.08]} />
        <meshStandardMaterial color={accentColor} emissive={accentColor} emissiveIntensity={0.4} roughness={0.45} />
      </mesh>
      <mesh position={[0, 2.75, -4.25]}>
        <octahedronGeometry args={[0.38, 0]} />
        <meshStandardMaterial color={accentColor} emissive={accentColor} emissiveIntensity={1.6} roughness={0.2} />
      </mesh>
    </group>
  );
}

/**
 * Distinct multi-part 3D Boss Silhouettes for the Live Variations Switcher & Campaign Showdowns:
 *  - vane_titan: Towering Iron-Coat Admiral with gilded epaulettes, billowing justice cape & anchor-halberd
 *  - redwake_duelist: Sleek Crimson Sovereign with plumed tricorn & twin ember-edged sabers
 *  - marrow_bulwark: Heavy Harbor Juggernaut with brass tower-shield & chain war-mace
 */
export function BossCharacterMesh({
  archetype,
  coatColor,
  accentColor,
  auraColor,
  phase = 1,
  hitFlash = false,
  isBroken = false,
  highlightRingColor,
}: {
  archetype: BossArchetypeId;
  coatColor: string;
  accentColor: string;
  auraColor: string;
  phase?: BossPhaseIndex;
  hitFlash?: boolean;
  isBroken?: boolean;
  highlightRingColor?: string;
}) {
  const isTitan = archetype === 'vane_titan';
  const isDuelist = archetype === 'redwake_duelist';
  const bodyScale = (isTitan ? 1.48 : isDuelist ? 1.28 : 1.38) * CHARACTER_SCALE;
  const activeCoat = hitFlash ? '#fff6dc' : isBroken ? '#8fd8e8' : coatColor;
  const isEnraged = phase >= 2;
  const isPhase3 = phase === 3;
  const activeAura = isPhase3 ? '#ff3b30' : auraColor;

  return (
    <group scale={bodyScale} rotation={[isBroken ? 0.14 : 0, 0, 0]}>
      <ContactShadowDisc radius={1.08} y={0.03} />

      {/* Ground Lock / Telegraph Ring */}
      {highlightRingColor && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.07, 0]}>
          <ringGeometry args={[0.92, 1.22, 28]} />
          <meshBasicMaterial color={highlightRingColor} side={THREE.DoubleSide} />
        </mesh>
      )}

      {/* Break / Stagger Collapse Ring */}
      {isBroken && (
        <group>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.14, 0]}>
            <ringGeometry args={[1.18, 1.54, 32]} />
            <meshBasicMaterial color="#38bdf8" transparent opacity={0.9} side={THREE.DoubleSide} />
          </mesh>
          <mesh position={[0, 2.38, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.42, 0.045, 8, 24]} />
            <meshStandardMaterial color="#38bdf8" emissive="#0ea5e9" emissiveIntensity={2.0} roughness={0.2} />
          </mesh>
        </group>
      )}

      {/* Phase 2 & Phase 3 Awakening Aura Rings */}
      {isEnraged && !isBroken && (
        <group>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.11, 0]}>
            <ringGeometry args={[1.28, isPhase3 ? 1.78 : 1.62, 32]} />
            <meshBasicMaterial color={activeAura} transparent opacity={isPhase3 ? 0.92 : 0.85} side={THREE.DoubleSide} />
          </mesh>
          <mesh position={[0, 1.32, 0]} rotation={[0.35, 0.4, 0.15]}>
            <torusGeometry args={[0.92, isPhase3 ? 0.07 : 0.055, 8, 28]} />
            <meshStandardMaterial
              color={activeAura}
              emissive={activeAura}
              emissiveIntensity={isPhase3 ? 2.4 : 1.8}
              roughness={0.2}
            />
          </mesh>
          {isPhase3 && (
            <mesh position={[0, 1.48, 0]} rotation={[-0.45, -0.3, -0.22]}>
              <torusGeometry args={[1.08, 0.055, 8, 28]} />
              <meshStandardMaterial
                color="#fbbf24"
                emissive="#f59e0b"
                emissiveIntensity={2.1}
                roughness={0.18}
              />
            </mesh>
          )}
        </group>
      )}

      {/* Heavy Boots */}
      {[-0.24, 0.24].map((x, idx) => (
        <mesh key={idx} position={[x, 0.26, 0]} castShadow>
          <cylinderGeometry args={[0.15, 0.18, 0.52, 8]} />
          <meshStandardMaterial color="#1d2228" roughness={0.78} metalness={0.2} />
        </mesh>
      ))}

      {/* Lower Coat / Armored Greaves */}
      <mesh position={[0, 0.68, 0]} castShadow>
        <cylinderGeometry args={[0.36, 0.44, 0.52, 10]} />
        <meshStandardMaterial color={isTitan ? '#1e3a5f' : '#25242c'} roughness={0.78} />
      </mesh>

      {/* Broad Boss Torso */}
      <mesh position={[0, 1.22, 0]} castShadow>
        <cylinderGeometry args={[isDuelist ? 0.34 : 0.44, 0.36, 0.78, 10]} />
        <meshStandardMaterial color={activeCoat} roughness={0.58} metalness={0.14} />
      </mesh>

      {/* Gilded Sash & Chest Crest */}
      <mesh position={[0, 0.9, 0]}>
        <cylinderGeometry args={[0.42, 0.42, 0.15, 12]} />
        <meshStandardMaterial color={accentColor} roughness={0.26} metalness={0.82} />
      </mesh>
      <mesh position={[0, 1.32, 0.38]}>
        <octahedronGeometry args={[0.16, 0]} />
        <meshStandardMaterial
          color={accentColor}
          emissive={isEnraged ? activeAura : '#000000'}
          emissiveIntensity={isPhase3 ? 2.2 : isEnraged ? 1.5 : 0}
          roughness={0.2}
          metalness={0.9}
        />
      </mesh>

      {/* Shoulder Pauldrons / Epaulettes */}
      {[-0.52, 0.52].map((sx, idx) => (
        <mesh key={idx} position={[sx, 1.52, 0]} castShadow>
          <boxGeometry args={[isTitan ? 0.42 : 0.3, 0.22, 0.34]} />
          <meshStandardMaterial color={accentColor} roughness={0.25} metalness={0.85} />
        </mesh>
      ))}

      {/* Flowing Admiral / Sovereign Mantle Cape */}
      <mesh position={[0, 1.24, -0.34]} rotation={[0.28, 0, 0]} castShadow>
        <boxGeometry args={[isTitan ? 1.05 : 0.82, 1.08, 0.1]} />
        <meshStandardMaterial color={isDuelist ? '#591118' : activeCoat} roughness={0.7} />
      </mesh>

      {/* Arms */}
      <mesh position={[-0.5, 1.18, 0.12]} rotation={[0.25, 0, 0.22]} castShadow>
        <capsuleGeometry args={[0.12, 0.46, 4, 8]} />
        <meshStandardMaterial color={activeCoat} roughness={0.68} />
      </mesh>
      <mesh position={[0.5, 1.18, 0.12]} rotation={[0.25, 0, -0.22]} castShadow>
        <capsuleGeometry args={[0.12, 0.46, 4, 8]} />
        <meshStandardMaterial color={activeCoat} roughness={0.68} />
      </mesh>

      {/* Head */}
      <mesh position={[0, 1.84, 0]} castShadow>
        <sphereGeometry args={[0.26, 14, 12]} />
        <meshStandardMaterial color="#e7bd95" roughness={0.65} />
      </mesh>

      {/* Archetype Signature Headgear & Weapons */}
      {isTitan && (
        <>
          {/* Admiral Peaked Cap with Gold Crest */}
          <group position={[0, 2.08, 0]}>
            <mesh castShadow>
              <cylinderGeometry args={[0.34, 0.28, 0.22, 12]} />
              <meshStandardMaterial color="#eef4fa" roughness={0.48} />
            </mesh>
            <mesh position={[0, -0.06, 0.22]} rotation={[0.18, 0, 0]}>
              <boxGeometry args={[0.42, 0.05, 0.28]} />
              <meshStandardMaterial color="#1e3a5f" roughness={0.35} />
            </mesh>
            <mesh position={[0, 0.04, 0.28]}>
              <boxGeometry args={[0.16, 0.12, 0.06]} />
              <meshStandardMaterial color="#f0c858" roughness={0.22} metalness={0.9} />
            </mesh>
          </group>
          {/* Massive Iron Anchor-Halberd */}
          <group position={[0.68, 1.25, 0.34]} rotation={[0.25, 0, -0.15]}>
            <mesh castShadow>
              <cylinderGeometry args={[0.06, 0.07, 2.35, 8]} />
              <meshStandardMaterial color="#3c4654" roughness={0.3} metalness={0.86} />
            </mesh>
            <mesh position={[0, 0.92, 0]} castShadow>
              <boxGeometry args={[0.85, 0.24, 0.16]} />
              <meshStandardMaterial color="#c99a3e" roughness={0.24} metalness={0.88} />
            </mesh>
            <mesh position={[0, 1.15, 0]}>
              <coneGeometry args={[0.22, 0.55, 4]} />
              <meshStandardMaterial
                color="#dce4ee"
                emissive={isEnraged ? activeAura : '#000000'}
                emissiveIntensity={isPhase3 ? 1.9 : isEnraged ? 1.1 : 0}
                roughness={0.2}
                metalness={0.92}
              />
            </mesh>
          </group>
        </>
      )}

      {isDuelist && (
        <>
          {/* Grand Crimson Plumed Tricorn */}
          <group position={[0, 2.08, 0]}>
            <mesh castShadow>
              <coneGeometry args={[0.52, 0.32, 3]} />
              <meshStandardMaterial color="#2b1216" roughness={0.68} />
            </mesh>
            <mesh position={[0.26, 0.16, -0.12]} rotation={[0.3, 0, -0.45]}>
              <boxGeometry args={[0.14, 0.52, 0.08]} />
              <meshStandardMaterial color="#f59e0b" emissive="#d97706" emissiveIntensity={0.45} />
            </mesh>
          </group>
          {/* Twin Ember-Edged Sabers */}
          {[-0.64, 0.64].map((wx, idx) => (
            <group key={idx} position={[wx, 1.15, 0.42]} rotation={[0.92, idx === 0 ? 0.25 : -0.25, 0]}>
              <mesh castShadow>
                <boxGeometry args={[0.07, 1.42, 0.12]} />
                <meshStandardMaterial
                  color="#f5d0a9"
                  emissive={isEnraged ? '#ff4500' : '#d95b16'}
                  emissiveIntensity={isPhase3 ? 2.0 : isEnraged ? 1.5 : 0.7}
                  roughness={0.2}
                  metalness={0.88}
                />
              </mesh>
              <mesh position={[0, -0.68, 0]}>
                <cylinderGeometry args={[0.11, 0.11, 0.14, 8]} />
                <meshStandardMaterial color="#e7be5d" roughness={0.25} metalness={0.86} />
              </mesh>
            </group>
          ))}
        </>
      )}

      {!isTitan && !isDuelist && (
        <>
          {/* Iron-Banded Harbor Helm */}
          <group position={[0, 2.04, 0]}>
            <mesh castShadow>
              <cylinderGeometry args={[0.3, 0.34, 0.28, 10]} />
              <meshStandardMaterial color="#374151" roughness={0.35} metalness={0.82} />
            </mesh>
            <mesh position={[0, 0.18, 0]}>
              <boxGeometry args={[0.08, 0.22, 0.46]} />
              <meshStandardMaterial color="#f59e0b" roughness={0.3} metalness={0.78} />
            </mesh>
          </group>
          {/* Brass Tower-Shield (Left) + Iron War-Mace (Right) */}
          <mesh position={[-0.68, 1.1, 0.35]} rotation={[0, 0.28, 0]} castShadow>
            <boxGeometry args={[0.2, 1.38, 0.88]} />
            <meshStandardMaterial color="#4b5563" roughness={0.32} metalness={0.85} />
          </mesh>
          <mesh position={[-0.79, 1.1, 0.35]} rotation={[0, 0.28, 0]}>
            <boxGeometry args={[0.05, 0.9, 0.46]} />
            <meshStandardMaterial color="#d4a24c" roughness={0.25} metalness={0.88} />
          </mesh>
          <group position={[0.66, 1.24, 0.36]} rotation={[0.55, 0, -0.15]}>
            <mesh castShadow>
              <cylinderGeometry args={[0.06, 0.06, 1.25, 8]} />
              <meshStandardMaterial color="#4b3621" roughness={0.82} />
            </mesh>
            <mesh position={[0, 0.68, 0]} castShadow>
              <dodecahedronGeometry args={[0.28, 0]} />
              <meshStandardMaterial
                color="#9ca3af"
                emissive={isEnraged ? activeAura : '#000000'}
                emissiveIntensity={isPhase3 ? 1.8 : isEnraged ? 1.2 : 0}
                roughness={0.28}
                metalness={0.88}
              />
            </mesh>
          </group>
        </>
      )}
    </group>
  );
}

/**
 * Ground Attack Telegraph Zone rendered on terrain during Boss windup.
 * Supports Ring (AoE slam), Cone (directional cleave), and Wave (expanding shockwave bands).
 */
export function BossTelegraphMesh({
  style = 'ring',
  radius = 5.5,
  progress = 0.5,
  yaw = 0,
  color = '#ff3b30',
  halfAngle = BOSS_CONE_HALF_ANGLE,
  bandWidth = BOSS_WAVE_BAND_WIDTH,
  segment = 'windup',
  waveProgress,
}: {
  style: TelegraphStyleId;
  radius: number;
  progress: number;
  yaw?: number;
  color?: string;
  halfAngle?: number;
  bandWidth?: number;
  segment?: TelegraphSegment;
  waveProgress?: number;
}) {
  const clampedProgress = Math.max(0.06, Math.min(1, progress));
  const isActive = segment === 'active';
  const isRecovery = segment === 'recovery';
  const primaryColor = isActive ? '#ff6a00' : isRecovery ? '#38bdf8' : color;
  const fillColor = isActive ? '#fff0b3' : isRecovery ? '#7dd3fc' : '#ff8533';
  const baseOpacity = isActive ? 0.52 : isRecovery ? 0.14 : 0.24;
  const fillOpacity = isActive ? 0.82 : isRecovery ? 0.2 : 0.48;

  if (style === 'cone') {
    // Full cone sweep = 2 * halfAngle (shared single source of truth with isInsideCone)
    const arc = coneVisualFullAngle(halfAngle);
    return (
      <group rotation={[0, yaw, 0]} position={[0, 0.15, 0]}>
        <mesh rotation={[-Math.PI / 2, 0, -Math.PI / 2 - arc / 2]}>
          <circleGeometry args={[radius, 24, 0, arc]} />
          <meshBasicMaterial
            color={primaryColor}
            transparent
            opacity={baseOpacity}
            depthWrite={false}
            side={THREE.DoubleSide}
            polygonOffset
            polygonOffsetFactor={-2}
          />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, -Math.PI / 2 - arc / 2]} position={[0, 0.02, 0]}>
          <circleGeometry args={[radius * (isActive ? 1 : clampedProgress), 24, 0, arc]} />
          <meshBasicMaterial
            color={fillColor}
            transparent
            opacity={fillOpacity}
            depthWrite={false}
            side={THREE.DoubleSide}
            polygonOffset
            polygonOffsetFactor={-3}
          />
        </mesh>
      </group>
    );
  }

  if (style === 'wave') {
    const wp = Math.max(0.06, Math.min(1, waveProgress ?? clampedProgress));
    const waveOuter = Math.max(0.8, radius * wp);
    const waveInner = Math.max(0.2, waveOuter - Math.max(0.35, bandWidth));
    return (
      <group position={[0, 0.15, 0]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[Math.max(0.4, radius - 0.35), radius, 36]} />
          <meshBasicMaterial
            color={primaryColor}
            transparent
            opacity={isRecovery ? 0.25 : 0.82}
            depthWrite={false}
            side={THREE.DoubleSide}
            polygonOffset
            polygonOffsetFactor={-2}
          />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
          <ringGeometry args={[waveInner, waveOuter, 36]} />
          <meshBasicMaterial
            color={isActive ? '#fff0b3' : isRecovery ? '#7dd3fc' : '#ffad33'}
            transparent
            opacity={isActive ? 0.88 : isRecovery ? 0.22 : 0.62}
            depthWrite={false}
            side={THREE.DoubleSide}
            polygonOffset
            polygonOffsetFactor={-3}
          />
        </mesh>
      </group>
    );
  }

  // Default 'ring' AoE slam zone with interior charge fill
  return (
    <group position={[0, 0.15, 0]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[Math.max(0.5, radius - 0.3), radius, 36]} />
        <meshBasicMaterial
          color={primaryColor}
          transparent
          opacity={isRecovery ? 0.28 : 0.88}
          depthWrite={false}
          side={THREE.DoubleSide}
          polygonOffset
          polygonOffsetFactor={-2}
        />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
        <circleGeometry args={[radius * (isActive ? 1 : clampedProgress), 32]} />
        <meshBasicMaterial
          color={isActive ? '#ff9f43' : primaryColor}
          transparent
          opacity={isActive ? 0.72 : isRecovery ? 0.16 : 0.36}
          depthWrite={false}
          side={THREE.DoubleSide}
          polygonOffset
          polygonOffsetFactor={-3}
        />
      </mesh>
    </group>
  );
}

/**
 * Ancient Carved Poneglyph Monolith placed physically on islands.
 * Glows crimson-gold for Road Poneglyphs, emerald-teal once deciphered.
 */
export function PoneglyphMonolithMesh({
  clueKind,
  deciphered,
  discovered,
}: {
  clueKind: 'road' | 'historical' | 'cipher_key';
  deciphered: boolean;
  discovered: boolean;
}) {
  const runeTex = useMemo(() => getPoneglyphRuneTexture(), []);
  const stoneColor = clueKind === 'road' ? '#4a1d24' : '#252c36';
  const rimColor = deciphered ? '#2dd4bf' : clueKind === 'road' ? '#ef4444' : '#e7be5d';

  return (
    <group>
      <ContactShadowDisc radius={2.2} y={0.04} />
      {/* Stepped Ancient Stone Plinth */}
      <mesh position={[0, 0.3, 0]} castShadow receiveShadow>
        <boxGeometry args={[3.4, 0.6, 3.4]} />
        <meshStandardMaterial color="#585d63" roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.72, 0]} castShadow receiveShadow>
        <boxGeometry args={[2.75, 0.35, 2.75]} />
        <meshStandardMaterial color="#43484f" roughness={0.88} />
      </mesh>
      {/* Carved Poneglyph Cube */}
      <mesh position={[0, 2.2, 0]} castShadow receiveShadow>
        <boxGeometry args={[2.25, 2.65, 2.25]} />
        <meshStandardMaterial
          map={runeTex}
          color={stoneColor}
          emissive={rimColor}
          emissiveIntensity={deciphered ? 0.55 : discovered ? 0.32 : 0.16}
          roughness={0.55}
          metalness={0.18}
        />
      </mesh>
      {/* Glowing Ground Identification Ring */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.08, 0]}>
        <ringGeometry args={[2.05, 2.38, 28]} />
        <meshBasicMaterial color={rimColor} transparent opacity={0.78} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

/**
 * Physical Ocean Iron Sea-Gate Barrier spanning gated sea straits.
 * When locked, heavy chain spans & crimson beacons block passage; when unlocked, chains drop clear & beacons glow emerald.
 */
export function SeaGateBarrierMesh({
  width = 30,
  unlocked = false,
}: {
  width?: number;
  unlocked?: boolean;
}) {
  const stoneBump = useMemo(() => getStoneBumpTexture(), []);
  const half = width * 0.5;
  const beaconColor = unlocked ? '#2dd4bf' : '#ef4444';

  return (
    <group>
      {/* Twin Fortress Sea-Pylons */}
      {[-half, half].map((px, idx) => (
        <group key={idx} position={[px, 0, 0]}>
          <mesh position={[0, 3.4, 0]} castShadow receiveShadow>
            <boxGeometry args={[3.8, 7.4, 3.8]} />
            <meshStandardMaterial color="#4f5a66" bumpMap={stoneBump} bumpScale={0.07} roughness={0.82} />
          </mesh>
          <mesh position={[0, 7.6, 0]} castShadow>
            <boxGeometry args={[4.4, 1.1, 4.4]} />
            <meshStandardMaterial color="#343f4b" roughness={0.75} metalness={0.22} />
          </mesh>
          <mesh position={[0, 9.2, 0]}>
            <octahedronGeometry args={[0.92, 0]} />
            <meshStandardMaterial
              color={beaconColor}
              emissive={beaconColor}
              emissiveIntensity={1.65}
              roughness={0.22}
            />
          </mesh>
        </group>
      ))}

      {/* Suspended Iron Chain & Barrier Beam (drops underwater when unlocked!) */}
      {!unlocked && (
        <group>
          <mesh position={[0, 2.4, 0]} castShadow>
            <boxGeometry args={[width - 3.2, 0.52, 0.52]} />
            <meshStandardMaterial color="#2b323b" roughness={0.36} metalness={0.86} />
          </mesh>
          <mesh position={[0, 4.6, 0]} castShadow>
            <boxGeometry args={[width - 3.2, 0.34, 0.34]} />
            <meshStandardMaterial color="#3b444f" roughness={0.38} metalness={0.84} />
          </mesh>
          {[-0.3, 0, 0.3].map((frac, idx) => (
            <mesh key={idx} position={[frac * width, 3.5, 0]}>
              <boxGeometry args={[1.6, 2.8, 0.6]} />
              <meshStandardMaterial color="#991b1b" emissive="#7f1d1d" emissiveIntensity={0.45} roughness={0.55} />
            </mesh>
          ))}
        </group>
      )}
    </group>
  );
}

/**
 * Dynamic Post-Arc Celebration Feast Camp Props (Bonfire, Feast Tables, Rum Barrels, Overhead Lantern Posts).
 * Appears automatically on an island once its Oda arc reaches Feast or Resolution!
 */
export function FeastCampPropsMesh() {
  return (
    <group>
      {/* Central Beach Bonfire */}
      <mesh position={[0, 0.25, 0]}>
        <torusGeometry args={[1.25, 0.28, 7, 14]} />
        <meshStandardMaterial color="#6b6761" roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.85, 0]}>
        <coneGeometry args={[0.95, 1.85, 7]} />
        <meshStandardMaterial color="#ff9d2e" emissive="#ff5e00" emissiveIntensity={1.85} roughness={0.35} />
      </mesh>

      {/* Twin Timber Feast Tables with Golden Banquet Platters */}
      {[-3.2, 3.2].map((tx, idx) => (
        <group key={idx} position={[tx, 0, 0.6]} rotation={[0, idx === 0 ? 0.22 : -0.22, 0]}>
          <mesh position={[0, 0.85, 0]} castShadow>
            <boxGeometry args={[2.6, 0.18, 1.1]} />
            <meshStandardMaterial color="#8c5828" roughness={0.8} />
          </mesh>
          <mesh position={[-1.0, 0.42, 0]}>
            <boxGeometry args={[0.2, 0.84, 0.88]} />
            <meshStandardMaterial color="#593518" roughness={0.86} />
          </mesh>
          <mesh position={[1.0, 0.42, 0]}>
            <boxGeometry args={[0.2, 0.84, 0.88]} />
            <meshStandardMaterial color="#593518" roughness={0.86} />
          </mesh>
          <mesh position={[0, 1.06, 0]}>
            <cylinderGeometry args={[0.45, 0.38, 0.2, 10]} />
            <meshStandardMaterial color="#f2c45a" roughness={0.28} metalness={0.75} />
          </mesh>
        </group>
      ))}

      {/* Overhead Lantern String Posts */}
      {[-4.2, 4.2].map((lx, idx) => (
        <group key={idx} position={[lx, 0, -1.8]}>
          <mesh position={[0, 2.2, 0]} castShadow>
            <cylinderGeometry args={[0.1, 0.13, 4.4, 8]} />
            <meshStandardMaterial color="#613d1e" roughness={0.86} />
          </mesh>
          <mesh position={[0, 4.2, 0]}>
            <sphereGeometry args={[0.32, 10, 10]} />
            <meshStandardMaterial color="#ffe49e" emissive="#ffaa2b" emissiveIntensity={1.8} />
          </mesh>
        </group>
      ))}
      {/* Festive Overhead Banner Cord */}
      <mesh position={[0, 4.15, -1.8]}>
        <boxGeometry args={[8.4, 0.1, 0.08]} />
        <meshStandardMaterial color="#d4a24c" roughness={0.5} />
      </mesh>
    </group>
  );
}

/**
 * Clean Architectural Brass Ring + Floating Golden Waypoint Diamond for active 3D Story Beat Anchors.
 */
export function StoryAnchorMarkerMesh({
  accentColor = '#f2cf72',
  triggerRadius = 6.5,
}: {
  accentColor?: string;
  triggerRadius?: number;
}) {
  return (
    <group>
      {/* Subtle Outer Proximity Trigger Perimeter Ring */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.09, 0]}>
        <ringGeometry args={[Math.max(1.4, triggerRadius - 0.18), triggerRadius, 36]} />
        <meshBasicMaterial
          color={accentColor}
          transparent
          opacity={0.42}
          depthWrite={false}
          side={THREE.DoubleSide}
          polygonOffset
          polygonOffsetFactor={-1}
        />
      </mesh>
      {/* Inner Brass Pedestal Ring */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.11, 0]}>
        <ringGeometry args={[0.92, 1.24, 24]} />
        <meshBasicMaterial color={accentColor} side={THREE.DoubleSide} />
      </mesh>
      {/* Floating Golden Story Diamond Beacon */}
      <mesh position={[0, 3.05, 0]} rotation={[0, Math.PI / 4, 0]}>
        <octahedronGeometry args={[0.42, 0]} />
        <meshStandardMaterial
          color={accentColor}
          emissive={accentColor}
          emissiveIntensity={1.35}
          roughness={0.2}
          metalness={0.75}
        />
      </mesh>
    </group>
  );
}

/**
 * Distinct Towering Centerpiece Landmark for the Saga II Preview Island (Stormspire Reach).
 * Swaps geometry live between Volcanic Sky-Spire, Glacial Leviathan Ice-Ribs, and Biolume Coral Arch.
 */
export function Saga2BiomeLandmarkMesh({ biome }: { biome: Saga2BiomeId }) {
  if (biome === 'glacial_atoll') {
    return (
      <group>
        {/* Faceted Leviathan Ice-Rib Sanctum */}
        {[-3.4, -1.6, 1.6, 3.4].map((rx, idx) => (
          <mesh
            key={idx}
            position={[rx, 4.6, idx % 2 === 0 ? -1.4 : 1.4]}
            rotation={[0, 0, rx < 0 ? -0.34 : 0.34]}
            castShadow
          >
            <coneGeometry args={[1.05, 9.8, 5]} />
            <meshStandardMaterial color="#b9e3f5" roughness={0.24} metalness={0.18} />
          </mesh>
        ))}
        {/* Floating Aurora Compass Prism */}
        <mesh position={[0, 7.6, 0]}>
          <octahedronGeometry args={[1.55, 0]} />
          <meshStandardMaterial color="#67e8f9" emissive="#22d3ee" emissiveIntensity={1.85} roughness={0.15} />
        </mesh>
      </group>
    );
  }

  if (biome === 'abyssal_reef') {
    return (
      <group>
        {/* Giant Bioluminescent Twin Coral Arch */}
        <mesh position={[0, 5.2, 0]} castShadow>
          <torusGeometry args={[4.8, 1.05, 9, 24, Math.PI]} />
          <meshStandardMaterial color="#1f6f78" roughness={0.58} metalness={0.12} />
        </mesh>
        {[-3.6, 0, 3.6].map((gx, idx) => (
          <mesh key={idx} position={[gx, idx === 1 ? 10.1 : 6.2, 0]}>
            <dodecahedronGeometry args={[0.85, 0]} />
            <meshStandardMaterial color="#48f0d8" emissive="#2dd4bf" emissiveIntensity={1.75} roughness={0.22} />
          </mesh>
        ))}
      </group>
    );
  }

  // Default: volcanic_spire (Sky-Spire Magma Obelisk with levitating ember rings)
  return (
    <group>
      <mesh position={[0, 5.4, 0]} castShadow>
        <coneGeometry args={[2.6, 11.4, 6]} />
        <meshStandardMaterial color="#2c2429" roughness={0.8} metalness={0.22} />
      </mesh>
      <mesh position={[0, 6.2, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[3.4, 0.24, 8, 24]} />
        <meshStandardMaterial color="#ff7828" emissive="#ff5200" emissiveIntensity={1.8} roughness={0.25} />
      </mesh>
      <mesh position={[0, 9.2, 0]} rotation={[Math.PI / 2.4, 0.3, 0]}>
        <torusGeometry args={[2.2, 0.18, 8, 20]} />
        <meshStandardMaterial color="#ffb84d" emissive="#ff7b1c" emissiveIntensity={1.7} roughness={0.22} />
      </mesh>
    </group>
  );
}

function CombatHitPopupItem({
  popup,
  showDamageVisuals,
}: {
  popup: CombatHitPopup;
  showDamageVisuals: boolean;
}) {
  const spriteRef = useRef<THREE.Sprite>(null);
  const burstGroupRef = useRef<THREE.Group>(null);
  const burstRingRef = useRef<THREE.Mesh>(null);
  const shardRefs = useRef<(THREE.Mesh | null)[]>([]);

  const popupTexture = useMemo(
    () =>
      getDamagePopupTexture(
        popup.text,
        popup.typeLabel,
        popup.color,
        popup.coreColor,
        popup.strokeColor,
        popup.isCrit,
      ),
    [popup.text, popup.typeLabel, popup.color, popup.coreColor, popup.strokeColor, popup.isCrit],
  );

  const spriteMat = useMemo(
    () =>
      new THREE.SpriteMaterial({
        map: popupTexture,
        transparent: true,
        opacity: 1,
        depthTest: false,
        depthWrite: false,
      }),
    [popupTexture],
  );

  const ringMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: popup.color,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    [popup.color],
  );

  const shardMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: popup.isCrit ? popup.coreColor : popup.color,
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    [popup.color, popup.coreColor, popup.isCrit],
  );

  useEffect(() => {
    return () => {
      spriteMat.dispose();
      ringMat.dispose();
      shardMat.dispose();
    };
  }, [spriteMat, ringMat, shardMat]);

  useFrame(() => {
    const ageMs = Date.now() - popup.createdAt;
    const sprite = spriteRef.current;
    const burstGroup = burstGroupRef.current;

    if (ageMs < 0 || ageMs >= COMBAT_HIT_POPUP_LIFETIME_MS) {
      if (sprite) sprite.visible = false;
      if (burstGroup) burstGroup.visible = false;
      return;
    }

    const t = ageMs / COMBAT_HIT_POPUP_LIFETIME_MS;
    const easeOut = 1 - (1 - t) * (1 - t) * (1 - t);

    if (sprite) {
      sprite.visible = true;
      // Spring pop-in over first 14%, then settle
      let popScale = 1.0;
      if (t < 0.14) {
        popScale = 0.55 + (t / 0.14) * 0.72;
      } else if (t < 0.28) {
        popScale = 1.27 - ((t - 0.14) / 0.14) * 0.27;
      }
      const sizeMult = popup.isCrit ? 1.32 : popup.isHeavy ? 1.16 : 1.0;
      sprite.position.set(
        popup.x + popup.driftSeed * 0.62 * easeOut,
        popup.y + 0.55 + easeOut * 1.42,
        popup.z + popup.driftSeed * 0.24 * easeOut,
      );
      sprite.scale.set(2.35 * sizeMult * popScale, 1.18 * sizeMult * popScale, 1);
      spriteMat.opacity = t > 0.66 ? Math.max(0, 1 - (t - 0.66) / 0.34) : 1;
    }

    if (burstGroup) {
      if (!showDamageVisuals || popup.isHeal || ageMs >= COMBAT_HIT_BURST_LIFETIME_MS) {
        burstGroup.visible = false;
      } else {
        burstGroup.visible = true;
        const bt = ageMs / COMBAT_HIT_BURST_LIFETIME_MS;
        const bEase = 1 - (1 - bt) * (1 - bt);
        const burstMult = popup.isCrit ? 1.38 : popup.isHeavy ? 1.22 : 0.94;

        if (burstRingRef.current) {
          const ringScale = (0.38 + bEase * 1.52) * burstMult;
          burstRingRef.current.scale.set(ringScale, ringScale, 1);
        }
        ringMat.opacity = (1 - bt) * 0.88;

        const shardDist = (0.28 + bEase * 1.35) * burstMult;
        const shardScale = Math.max(0.01, (1 - bt * 0.88) * (popup.isHeavy || popup.isCrit ? 1.25 : 0.92));
        shardMat.opacity = (1 - bt) * 0.95;

        for (let i = 0; i < HIT_BURST_SHARD_DIRS.length; i++) {
          const mesh = shardRefs.current[i];
          if (!mesh) continue;
          const dir = HIT_BURST_SHARD_DIRS[i];
          mesh.position.set(
            dir[0] * shardDist,
            dir[1] * shardDist - bt * bt * 0.42,
            dir[2] * shardDist,
          );
          mesh.scale.setScalar(shardScale);
          mesh.rotation.set(bt * 4.5 + i, bt * 3.8 + i * 0.7, 0);
        }
      }
    }
  });

  return (
    <group>
      {/* Floating billboarded 3D damage/heal number colored by damage type */}
      <sprite
        ref={spriteRef}
        position={[popup.x, popup.y + 0.55, popup.z]}
        material={spriteMat}
        renderOrder={24}
      />

      {/* Brief zero-floor-clutter hit-impact burst (shared geometries, 420ms lifetime) */}
      <group
        ref={burstGroupRef}
        position={[popup.x, popup.y - 0.12, popup.z]}
        visible={showDamageVisuals && !popup.isHeal}
      >
        <mesh
          ref={burstRingRef}
          geometry={SHARED_HIT_BURST_RING_GEO}
          material={ringMat}
          rotation={[-Math.PI / 2.6, popup.driftSeed * 0.6, 0]}
          renderOrder={12}
        />
        {HIT_BURST_SHARD_DIRS.map((_, idx) => (
          <mesh
            key={idx}
            ref={(el) => {
              shardRefs.current[idx] = el;
            }}
            geometry={SHARED_HIT_BURST_SHARD_GEO}
            material={shardMat}
            renderOrder={13}
          />
        ))}
      </group>
    </group>
  );
}

/**
 * High-performance replacement for persistent arena floor blood splatters:
 * Renders brief damage-type-colored hit impact bursts (420ms) and crisp floating 3D
 * damage/heal numbers (920ms) with shared geometries, LRU-cached textures, and zero
 * persistent floor geometry accumulation.
 */
export function CombatHitFeedbackLayer({
  popups,
  showDamageVisuals = true,
}: {
  popups?: CombatHitPopup[];
  showDamageVisuals?: boolean;
}) {
  if (!popups || popups.length === 0) return null;

  return (
    <group>
      {popups.map((popup) => (
        <CombatHitPopupItem
          key={popup.id}
          popup={popup}
          showDamageVisuals={showDamageVisuals}
        />
      ))}
    </group>
  );
}

const _auraScratchPos = { x: 0, y: 0, z: 0 };
const _orbiterDummy = new THREE.Object3D();

/**
 * Super Smash Bros.-style floating 3D Arena Power-Up Collectible.
 * Features distinct color-coded glows (Emerald Health, Blazing Crimson-Orange Attack,
 * Electric Cyan Speed, Royal Violet Defense, Radiant Gold Smash Core) with:
 *  - Grounded contact shadow, additive floor glow pool, and expanding pulse ripple ring
 *  - Custom GLSL volumetric rising energy pillar shader
 *  - Custom GLSL Fresnel energy aura shell wrapping the floating emblem
 *  - 3D floating particle aura cloud (zero-allocation per-frame kinematics)
 *  - Orbiting 3D instanced crystal motes + dual counter-rotating halos + dynamic PointLight
 */
export function ArenaPowerUpMesh({
  powerUp,
  onClick,
}: {
  powerUp: ArenaPowerUp;
  onClick?: () => void;
}) {
  const profile = useMemo(() => getPowerUpAuraProfile(powerUp.kind), [powerUp.kind]);

  const floatRef = useRef<THREE.Group>(null);
  const haloRef = useRef<THREE.Mesh>(null);
  const outerHaloRef = useRef<THREE.Mesh>(null);
  const pulseRingRef = useRef<THREE.Mesh>(null);
  const groundGlowRef = useRef<THREE.Mesh>(null);
  const lightRef = useRef<THREE.PointLight>(null);
  const orbitersRef = useRef<THREE.InstancedMesh>(null);

  const phaseOffset = useMemo(
    () => (powerUp.x * 0.7 + powerUp.z * 1.1) % (Math.PI * 2),
    [powerUp.x, powerUp.z],
  );

  const seedHash = useMemo(() => {
    let h = 2166136261;
    for (let i = 0; i < powerUp.id.length; i++) {
      h ^= powerUp.id.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }, [powerUp.id]);

  const softGlowTex = useMemo(() => getSoftGlowTexture(), []);
  const particleSpriteTex = useMemo(() => {
    if (profile.spriteShape === 'heal-cross') return getHealCrossParticleTexture();
    if (profile.spriteShape === 'sparkle') return getSparkleParticleTexture();
    return getSoftGlowTexture();
  }, [profile.spriteShape]);

  // Deterministic floating 3D aura particle seeds & geometry buffers
  const particleSeeds = useMemo(
    () => generateAuraParticleSeeds(profile.particleCount, seedHash),
    [profile.particleCount, seedHash],
  );

  const rgbPalette = useMemo(
    () => ({
      primary: parseHexRgb(profile.primaryHex),
      secondary: parseHexRgb(profile.secondaryHex),
      core: parseHexRgb(profile.coreHex),
    }),
    [profile.primaryHex, profile.secondaryHex, profile.coreHex],
  );

  const particleGeom = useMemo(() => {
    const geom = new THREE.BufferGeometry();
    const count = particleSeeds.length;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const tmp = { x: 0, y: 0, z: 0 };

    for (let i = 0; i < count; i++) {
      const seed = particleSeeds[i];
      const bright = evaluateAuraParticlePosition(seed, profile.particlePattern, phaseOffset, tmp);
      positions[i * 3] = tmp.x;
      positions[i * 3 + 1] = tmp.y;
      positions[i * 3 + 2] = tmp.z;

      const mixT = seed.colorMix;
      const baseC =
        mixT < 0.45
          ? rgbPalette.primary
          : mixT < 0.82
            ? rgbPalette.secondary
            : rgbPalette.core;
      colors[i * 3] = baseC.r * bright;
      colors[i * 3 + 1] = baseC.g * bright;
      colors[i * 3 + 2] = baseC.b * bright;
    }

    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geom.computeBoundingSphere();
    return geom;
  }, [particleSeeds, profile.particlePattern, phaseOffset, rgbPalette]);

  // Volumetric vertical energy pillar shader (smooth vertical fade + rising spiral bands)
  const pillarMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uPrimaryColor: { value: new THREE.Color(profile.primaryHex) },
          uSecondaryColor: { value: new THREE.Color(profile.secondaryHex) },
          uCoreColor: { value: new THREE.Color(profile.coreHex) },
          uScrollSpeed: { value: profile.category === 'speed' ? 4.8 : profile.category === 'attack' ? 3.8 : 2.2 },
        },
        vertexShader: `
          varying vec2 vUv;
          varying vec3 vNormal;
          varying vec3 vViewDir;
          void main() {
            vUv = uv;
            vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
            vNormal = normalize(normalMatrix * normal);
            vViewDir = normalize(-mvPos.xyz);
            gl_Position = projectionMatrix * mvPos;
          }
        `,
        fragmentShader: `
          uniform float uTime;
          uniform vec3 uPrimaryColor;
          uniform vec3 uSecondaryColor;
          uniform vec3 uCoreColor;
          uniform float uScrollSpeed;
          varying vec2 vUv;
          varying vec3 vNormal;
          varying vec3 vViewDir;
          void main() {
            // Smooth top & bottom vertical taper so cylinder has zero hard edges
            float bottomFade = smoothstep(0.0, 0.16, vUv.y);
            float topFade = pow(1.0 - vUv.y, 1.65);
            float edgeSoft = pow(abs(dot(normalize(vNormal), normalize(vViewDir))), 0.65);

            // Animated rising helical energy ribbons
            float ribbonA = 0.5 + 0.5 * sin(vUv.y * 13.0 - uTime * uScrollSpeed + vUv.x * 12.56637);
            float ribbonB = 0.5 + 0.5 * sin(vUv.y * 7.0 - uTime * (uScrollSpeed * 0.65) - vUv.x * 6.28318);
            float bands = mix(0.45, 1.15, ribbonA * 0.65 + ribbonB * 0.35);

            vec3 col = mix(uPrimaryColor, uSecondaryColor, vUv.y * 0.75 + ribbonA * 0.25);
            col = mix(col, uCoreColor, pow(ribbonA * ribbonB, 2.2) * 0.55);

            float alpha = bottomFade * topFade * edgeSoft * bands * 0.44;
            gl_FragColor = vec4(col, alpha);
          }
        `,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      }),
    [profile.primaryHex, profile.secondaryHex, profile.coreHex, profile.category],
  );

  // Fresnel spherical energy aura wrapping the floating emblem
  const fresnelMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uPrimaryColor: { value: new THREE.Color(profile.primaryHex) },
          uCoreColor: { value: new THREE.Color(profile.coreHex) },
          uBaseOpacity: { value: profile.fresnelOpacity },
          uPulseSpeed: { value: profile.pulseSpeed },
        },
        vertexShader: `
          varying vec3 vNormal;
          varying vec3 vViewDir;
          varying vec3 vLocalPos;
          void main() {
            vLocalPos = position;
            vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
            vNormal = normalize(normalMatrix * normal);
            vViewDir = normalize(-mvPos.xyz);
            gl_Position = projectionMatrix * mvPos;
          }
        `,
        fragmentShader: `
          uniform float uTime;
          uniform vec3 uPrimaryColor;
          uniform vec3 uCoreColor;
          uniform float uBaseOpacity;
          uniform float uPulseSpeed;
          varying vec3 vNormal;
          varying vec3 vViewDir;
          varying vec3 vLocalPos;
          void main() {
            float ndotv = abs(dot(normalize(vNormal), normalize(vViewDir)));
            float fresnel = pow(1.0 - ndotv, 2.15);
            float shimmer = 0.85 + 0.15 * sin(vLocalPos.y * 7.5 - uTime * uPulseSpeed * 1.4);
            float pulse = 0.86 + 0.14 * sin(uTime * uPulseSpeed);

            vec3 col = mix(uPrimaryColor, uCoreColor, fresnel * 0.62);
            float alpha = (0.08 + fresnel * uBaseOpacity) * shimmer * pulse;
            gl_FragColor = vec4(col, alpha);
          }
        `,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.FrontSide,
      }),
    [profile.primaryHex, profile.coreHex, profile.fresnelOpacity, profile.pulseSpeed],
  );

  // Orbiting 3D micro-mote geometry & material (InstancedMesh) — saturated NormalBlending stays vivid on sunlit sand
  const orbiterGeom = useMemo(() => new THREE.OctahedronGeometry(0.095, 0), []);
  const orbiterMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: profile.primaryHex,
        transparent: true,
        opacity: 0.94,
        depthWrite: false,
      }),
    [profile.primaryHex],
  );

  // Seed initial orbiter transforms on mount (clean frame-0 placement) & dispose GPU resources on unmount
  useEffect(() => {
    if (orbitersRef.current) {
      const count = profile.orbiterCount;
      for (let i = 0; i < count; i++) {
        const frac = i / count;
        const angle = frac * Math.PI * 2 + phaseOffset;
        const radius = 0.84 + (i % 3) * 0.16;
        const elev = 1.2 + Math.sin(angle * 1.5 + i) * 0.45;
        _orbiterDummy.position.set(
          Math.cos(angle) * radius,
          elev,
          Math.sin(angle) * radius,
        );
        _orbiterDummy.rotation.set(i, i * 1.4, 0);
        _orbiterDummy.scale.setScalar(1.0);
        _orbiterDummy.updateMatrix();
        orbitersRef.current.setMatrixAt(i, _orbiterDummy.matrix);
      }
      orbitersRef.current.instanceMatrix.needsUpdate = true;
    }

    return () => {
      particleGeom.dispose();
      pillarMat.dispose();
      fresnelMat.dispose();
      orbiterGeom.dispose();
      orbiterMat.dispose();
    };
  }, [particleGeom, pillarMat, fresnelMat, orbiterGeom, orbiterMat, profile.orbiterCount, phaseOffset]);

  useFrame((state, dt) => {
    const t = state.clock.elapsedTime + phaseOffset;
    const pulse = 0.5 + 0.5 * Math.sin(t * profile.pulseSpeed);

    // Update volumetric pillar & Fresnel aura shader time uniforms
    pillarMat.uniforms.uTime.value = t;
    fresnelMat.uniforms.uTime.value = t;

    // Smooth bob & spin on the floating emblem
    if (floatRef.current) {
      floatRef.current.position.y = 1.24 + Math.sin(t * 2.8) * 0.22;
      floatRef.current.rotation.y += dt * (profile.category === 'speed' ? 2.4 : 1.7);
    }

    // Dual counter-rotating energy halos
    if (haloRef.current) {
      haloRef.current.rotation.z += dt * 2.35;
      haloRef.current.rotation.x = Math.PI / 2.5 + Math.sin(t * 1.9) * 0.28;
    }
    if (outerHaloRef.current) {
      outerHaloRef.current.rotation.z -= dt * 1.75;
      outerHaloRef.current.rotation.y += dt * 1.3;
      outerHaloRef.current.rotation.x = -Math.PI / 3 + Math.cos(t * 1.6) * 0.22;
    }

    // Expanding ground pulse ripple ring
    if (pulseRingRef.current) {
      const ripple = (t * 0.72) % 1;
      const s = 0.55 + ripple * 1.15;
      pulseRingRef.current.scale.set(s, s, 1);
      const mat = pulseRingRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity = Math.sin(ripple * Math.PI) * 0.82;
    }

    // Soft breathing ground glow pool
    if (groundGlowRef.current) {
      const gs = 0.94 + pulse * 0.16;
      groundGlowRef.current.scale.set(gs, gs, 1);
      const mat = groundGlowRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity = 0.58 + pulse * 0.24;
    }

    // Dynamic color-coded point light breathing
    if (lightRef.current) {
      lightRef.current.intensity = profile.lightIntensity * (0.78 + pulse * 0.34);
    }

    // Zero-allocation update of floating 3D particle aura positions & saturated color brightness
    const posAttr = particleGeom.attributes.position as THREE.BufferAttribute;
    const colAttr = particleGeom.attributes.color as THREE.BufferAttribute;
    const posArr = posAttr.array as Float32Array;
    const colArr = colAttr.array as Float32Array;
    const pCount = particleSeeds.length;
    for (let i = 0; i < pCount; i++) {
      const seed = particleSeeds[i];
      const bright = evaluateAuraParticlePosition(
        seed,
        profile.particlePattern,
        t,
        _auraScratchPos,
      );
      const idx = i * 3;
      posArr[idx] = _auraScratchPos.x;
      posArr[idx + 1] = _auraScratchPos.y;
      posArr[idx + 2] = _auraScratchPos.z;

      const mixT = seed.colorMix;
      const baseC =
        mixT < 0.62
          ? rgbPalette.primary
          : mixT < 0.9
            ? rgbPalette.secondary
            : rgbPalette.core;
      const lum = 0.58 + bright * 0.42;
      colArr[idx] = baseC.r * lum;
      colArr[idx + 1] = baseC.g * lum;
      colArr[idx + 2] = baseC.b * lum;
    }
    posAttr.needsUpdate = true;
    colAttr.needsUpdate = true;

    // Update orbiting 3D geometric crystal motes via InstancedMesh
    if (orbitersRef.current) {
      const count = profile.orbiterCount;
      const speedMult = profile.category === 'speed' ? 2.7 : profile.category === 'attack' ? 2.1 : 1.45;
      for (let i = 0; i < count; i++) {
        const frac = i / count;
        const angle = frac * Math.PI * 2 + t * speedMult * (i % 2 === 0 ? 1 : -0.82);
        const radius = 0.84 + (i % 3) * 0.16;
        const elev = 1.24 + Math.sin(angle * 1.5 + i) * 0.45;
        _orbiterDummy.position.set(
          Math.cos(angle) * radius,
          elev,
          Math.sin(angle) * radius,
        );
        _orbiterDummy.rotation.set(t * 2.2 + i, t * 3.1 + i, 0);
        const sc = 0.72 + 0.42 * (0.5 + 0.5 * Math.sin(t * 4.5 + i * 1.7));
        _orbiterDummy.scale.setScalar(sc);
        _orbiterDummy.updateMatrix();
        orbitersRef.current.setMatrixAt(i, _orbiterDummy.matrix);
      }
      orbitersRef.current.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group
      position={[powerUp.x, powerUp.y, powerUp.z]}
      onClick={(e) => {
        if (!onClick) return;
        e.stopPropagation();
        onClick();
      }}
    >
      {/* Dynamic Color-Coded Arena Illumination */}
      <pointLight
        ref={lightRef}
        position={[0, 1.35, 0]}
        color={profile.primaryHex}
        intensity={profile.lightIntensity}
        distance={profile.lightDistance}
        decay={2}
      />

      {/* Grounded Soft Contact Shadow for Figure-Ground Contrast */}
      <ContactShadowDisc radius={powerUp.radius * 0.82} y={0.08} />

      {/* Color-Coded Floor Glow Pool */}
      <mesh
        ref={groundGlowRef}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0.11, 0]}
        renderOrder={2}
      >
        <circleGeometry args={[powerUp.radius * 1.48, 28]} />
        <meshBasicMaterial
          map={softGlowTex}
          color={profile.primaryHex}
          transparent
          opacity={0.68}
          side={THREE.DoubleSide}
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-1}
        />
      </mesh>

      {/* Crisp Color-Coded Capture Perimeter Ring */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.14, 0]} renderOrder={3}>
        <ringGeometry args={[powerUp.radius * 0.7, powerUp.radius * 0.92, 32]} />
        <meshBasicMaterial
          color={profile.primaryHex}
          transparent
          opacity={0.94}
          side={THREE.DoubleSide}
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-2}
        />
      </mesh>

      {/* Expanding Ground Pulse Ripple Ring */}
      <mesh
        ref={pulseRingRef}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0.16, 0]}
        renderOrder={4}
      >
        <ringGeometry args={[powerUp.radius * 0.56, powerUp.radius * 0.7, 32]} />
        <meshBasicMaterial
          color={profile.secondaryHex}
          transparent
          opacity={0.75}
          side={THREE.DoubleSide}
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-3}
        />
      </mesh>

      {/* Custom GLSL Volumetric Vertical Energy Pillar */}
      <mesh
        position={[0, profile.pillarHeight * 0.5 + 0.12, 0]}
        material={pillarMat}
        renderOrder={4}
      >
        <cylinderGeometry args={[0.26, 0.76, profile.pillarHeight, 20, 1, true]} />
      </mesh>

      {/* Floating 3D Particle Aura Cloud (Saturated Color-Coded Sprites) */}
      <points geometry={particleGeom} frustumCulled={false} renderOrder={6}>
        <pointsMaterial
          map={particleSpriteTex}
          size={profile.particleSize * 1.18}
          sizeAttenuation
          vertexColors
          transparent
          opacity={0.96}
          alphaTest={0.04}
          depthWrite={false}
        />
      </points>

      {/* Orbiting 3D Luminous Crystal Motes */}
      <instancedMesh
        ref={orbitersRef}
        args={[orbiterGeom, orbiterMat, profile.orbiterCount]}
        frustumCulled={false}
        renderOrder={5}
      />

      {/* Floating Rotating Emblem + Fresnel Energy Aura Shell */}
      <group ref={floatRef} position={[0, 1.24, 0]}>
        {/* Volumetric Fresnel Color-Coded Glow Shell */}
        <mesh material={fresnelMat} renderOrder={5}>
          <sphereGeometry args={[profile.fresnelRadius, 24, 18]} />
        </mesh>

        {/* Primary Orbiting Energy Halo */}
        <mesh ref={haloRef}>
          <torusGeometry args={[0.74, 0.048, 8, 28]} />
          <meshStandardMaterial
            color={profile.coreHex}
            emissive={profile.primaryHex}
            emissiveIntensity={2.1}
            roughness={0.18}
            metalness={0.45}
          />
        </mesh>

        {/* Secondary Counter-Rotating Inner Accent Ring */}
        <mesh ref={outerHaloRef}>
          <torusGeometry args={[0.88, 0.028, 8, 28]} />
          <meshBasicMaterial
            color={profile.secondaryHex}
            transparent
            opacity={0.82}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>

        {powerUp.kind === 'sea-meat' && (
          /* Pirate Sea-Meat Feast (Roast Ham on Ivory Bone + Emerald Vitality Halo) */
          <group rotation={[0.25, 0, 0.35]}>
            <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
              <cylinderGeometry args={[0.3, 0.34, 0.72, 12]} />
              <meshStandardMaterial
                color="#b91c1c"
                emissive="#15803d"
                emissiveIntensity={0.45}
                roughness={0.42}
              />
            </mesh>
            <mesh rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.09, 0.09, 1.18, 8]} />
              <meshStandardMaterial
                color="#fef3c7"
                emissive="#4ade80"
                emissiveIntensity={0.35}
                roughness={0.35}
              />
            </mesh>
            <mesh position={[-0.6, 0.06, 0]}>
              <sphereGeometry args={[0.12, 8, 8]} />
              <meshStandardMaterial color="#fef3c7" roughness={0.35} />
            </mesh>
            <mesh position={[0.6, -0.06, 0]}>
              <sphereGeometry args={[0.12, 8, 8]} />
              <meshStandardMaterial color="#fef3c7" roughness={0.35} />
            </mesh>
            {/* Floating Emerald Vitality Cross Crest Above Roast */}
            <group position={[0, 0.56, 0]} rotation={[-0.25, 0, -0.35]}>
              <mesh>
                <boxGeometry args={[0.32, 0.09, 0.09]} />
                <meshStandardMaterial
                  color="#dcfce7"
                  emissive="#22c55e"
                  emissiveIntensity={2.2}
                  roughness={0.15}
                />
              </mesh>
              <mesh>
                <boxGeometry args={[0.09, 0.32, 0.09]} />
                <meshStandardMaterial
                  color="#dcfce7"
                  emissive="#22c55e"
                  emissiveIntensity={2.2}
                  roughness={0.15}
                />
              </mesh>
            </group>
          </group>
        )}

        {powerUp.kind === 'haki-surge' && (
          /* Blazing Haki Surge Attack Orb with Crossing Molten Energy Bands */
          <group>
            <mesh castShadow>
              <icosahedronGeometry args={[0.42, 1]} />
              <meshStandardMaterial
                color="#ff3b1f"
                emissive="#ff4500"
                emissiveIntensity={2.0}
                roughness={0.18}
                metalness={0.42}
              />
            </mesh>
            <mesh rotation={[Math.PI / 4, Math.PI / 4, 0]}>
              <torusGeometry args={[0.55, 0.052, 8, 24]} />
              <meshStandardMaterial
                color="#fef08a"
                emissive="#ff8c1a"
                emissiveIntensity={2.2}
                roughness={0.18}
              />
            </mesh>
            <mesh rotation={[-Math.PI / 4, Math.PI / 4, 0]}>
              <torusGeometry args={[0.55, 0.04, 8, 24]} />
              <meshStandardMaterial
                color="#ffedd5"
                emissive="#ff3b1f"
                emissiveIntensity={2.0}
                roughness={0.2}
              />
            </mesh>
          </group>
        )}

        {powerUp.kind === 'gale-boots' && (
          /* Gale-Step Speed Crystal, Twin Aero Wings & Slipstream Ring */
          <group>
            <mesh castShadow>
              <octahedronGeometry args={[0.42, 0]} />
              <meshStandardMaterial
                color="#06b6d4"
                emissive="#0ea5e9"
                emissiveIntensity={1.9}
                roughness={0.15}
                metalness={0.35}
              />
            </mesh>
            <mesh position={[-0.46, 0.08, 0]} rotation={[0, 0, 0.45]}>
              <boxGeometry args={[0.48, 0.14, 0.06]} />
              <meshStandardMaterial
                color="#e0f2fe"
                emissive="#38bdf8"
                emissiveIntensity={1.8}
                roughness={0.2}
              />
            </mesh>
            <mesh position={[0.46, 0.08, 0]} rotation={[0, 0, -0.45]}>
              <boxGeometry args={[0.48, 0.14, 0.06]} />
              <meshStandardMaterial
                color="#e0f2fe"
                emissive="#38bdf8"
                emissiveIntensity={1.8}
                roughness={0.2}
              />
            </mesh>
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[0.56, 0.032, 8, 24]} />
              <meshStandardMaterial
                color="#e0f2fe"
                emissive="#06b6d4"
                emissiveIntensity={2.1}
                roughness={0.15}
              />
            </mesh>
          </group>
        )}

        {powerUp.kind === 'iron-aegis' && (
          /* Iron Aegis Hexagonal Bastion Shield Crest */
          <group>
            <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
              <cylinderGeometry args={[0.48, 0.36, 0.18, 6]} />
              <meshStandardMaterial
                color="#9333ea"
                emissive="#7e22ce"
                emissiveIntensity={1.45}
                roughness={0.25}
                metalness={0.78}
              />
            </mesh>
            <mesh position={[0, 0, 0.12]}>
              <octahedronGeometry args={[0.22, 0]} />
              <meshStandardMaterial
                color="#f3e8ff"
                emissive="#c084fc"
                emissiveIntensity={2.1}
                roughness={0.15}
              />
            </mesh>
          </group>
        )}

        {powerUp.kind === 'smash-core' && (
          /* Iconic Super Smash Bros.-Style Blazing Cross-Star Core! */
          <group>
            <mesh castShadow>
              <sphereGeometry args={[0.44, 16, 14]} />
              <meshStandardMaterial
                color="#facc15"
                emissive="#eab308"
                emissiveIntensity={2.1}
                roughness={0.14}
                metalness={0.55}
              />
            </mesh>
            {/* Horizontal & Vertical Smash Cross-Bands */}
            <mesh position={[0, -0.06, 0]}>
              <boxGeometry args={[1.08, 0.13, 0.98]} />
              <meshStandardMaterial
                color="#ffffff"
                emissive="#fef08a"
                emissiveIntensity={2.3}
                roughness={0.15}
              />
            </mesh>
            <mesh position={[-0.1, 0, 0]}>
              <boxGeometry args={[0.16, 1.08, 0.98]} />
              <meshStandardMaterial
                color="#ffffff"
                emissive="#fef08a"
                emissiveIntensity={2.3}
                roughness={0.15}
              />
            </mesh>
          </group>
        )}
      </group>
    </group>
  );
}

/**
 * Elastic Gomu-Gomu rubber arm mesh using CatmullRomCurve3 + TubeGeometry.
 * Renders stretched arm + oversized fist for Pistol, Gatling, Bazooka, and Rocket grapple.
 */
export function GomuArmMesh({
  start,
  end,
  color = '#e0ac69',
  fistScale = 1.0,
  mode = 'pistol',
}: {
  start: { x: number; y: number; z: number };
  end: { x: number; y: number; z: number };
  color?: string;
  fistScale?: number;
  mode?: 'pistol' | 'gatling' | 'bazooka' | 'rocket';
}) {
  const geo = useMemo(() => {
    const s = new THREE.Vector3(start.x, start.y, start.z);
    const e = new THREE.Vector3(end.x, end.y, end.z);
    const mid = new THREE.Vector3().addVectors(s, e).multiplyScalar(0.5);
    if (mode === 'rocket') {
      mid.y -= 0.45;
    } else if (mode === 'gatling') {
      mid.y += Math.sin(performance.now() * 0.04) * 0.3;
    }
    const curve = new THREE.CatmullRomCurve3([s, mid, e]);
    const radius = Math.max(0.11, 0.14 * Math.min(2.0, fistScale));
    return new THREE.TubeGeometry(curve, 14, radius, 8, false);
  }, [start.x, start.y, start.z, end.x, end.y, end.z, fistScale, mode]);

  useEffect(() => {
    return () => {
      geo.dispose();
    };
  }, [geo]);

  const fistRadius = (mode === 'bazooka' ? 0.55 : mode === 'gatling' ? 0.36 : 0.42) * fistScale;

  return (
    <group>
      <mesh geometry={geo} castShadow>
        <meshStandardMaterial
          color={color}
          roughness={mode === 'rocket' ? 0.35 : 0.42}
          emissive={color === '#f1f5f9' ? '#e2e8f0' : '#000000'}
          emissiveIntensity={color === '#f1f5f9' ? 0.35 : 0}
        />
      </mesh>
      <mesh position={[end.x, end.y, end.z]} castShadow>
        <sphereGeometry args={[fistRadius, 12, 10]} />
        <meshStandardMaterial
          color={color}
          roughness={0.38}
          metalness={color === '#2d1c24' ? 0.45 : 0.08}
        />
      </mesh>
    </group>
  );
}





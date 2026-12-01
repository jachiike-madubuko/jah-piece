import React, { useMemo } from 'react';
import * as THREE from 'three';
import { IslandControlState } from '../data/schema';
import {
  getContactShadowTexture,
  getNavySailTexture,
  getPirateSailTexture,
  getStoneBumpTexture,
  getWoodBumpTexture,
} from './textures';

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
  scale = 1,
}: {
  coatColor?: string;
  accentColor?: string;
  hatStyle?: 'straw' | 'tricorn' | 'bandana' | 'goggles' | 'cap' | 'navy';
  isGliding?: boolean;
  highlightRingColor?: string;
  scale?: number;
}) {
  return (
    <group scale={scale}>
      <ContactShadowDisc radius={0.78} y={0.03} />

      {highlightRingColor && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.07, 0]}>
          <ringGeometry args={[0.72, 0.96, 24]} />
          <meshBasicMaterial color={highlightRingColor} side={THREE.DoubleSide} />
        </mesh>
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

      {/* Pirate Coat Torso */}
      <mesh position={[0, 1.06, 0]} castShadow>
        <cylinderGeometry args={[0.29, 0.37, 0.68, 10]} />
        <meshStandardMaterial color={coatColor} roughness={0.68} metalness={0.08} />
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
        <meshStandardMaterial color={coatColor} roughness={0.72} metalness={0.05} />
      </mesh>
      <mesh position={[0.4, 1.05, 0.06]} rotation={[0.15, 0, -0.24]} castShadow>
        <capsuleGeometry args={[0.1, 0.42, 4, 8]} />
        <meshStandardMaterial color={coatColor} roughness={0.72} metalness={0.05} />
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
}: {
  variant?: 'player' | 'navy';
  sailOpen?: boolean;
  hasBronzeCannons?: boolean;
  hasStormSails?: boolean;
}) {
  const woodBump = useMemo(() => getWoodBumpTexture(), []);
  const sailTex = useMemo(
    () => (variant === 'navy' ? getNavySailTexture() : getPirateSailTexture()),
    [variant],
  );

  const hullColor = variant === 'navy' ? '#dfe6ee' : '#6c4223';
  const trimColor = variant === 'navy' ? '#1e4f8a' : '#d4a24c';
  const flagColor = variant === 'navy' ? '#1e4f8a' : '#c84236';

  return (
    <group>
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
        scale={[1, sailOpen ? 1 : 0.22, 1]}
        castShadow
      >
        <boxGeometry args={[4.6, 3.8, 0.14]} />
        <meshStandardMaterial
          map={sailTex}
          color={hasStormSails ? '#fff5dc' : '#ffffff'}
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

import React, { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { CrewMemberData, IslandData } from '../data/schema';
import { generateIslandPropPlacements, getIslandLocalHeight } from '../game/worldMath';
import {
  BuildingMesh,
  ControlBannerMesh,
  CookingPotProp,
  CraftingBenchProp,
  LandmarkMesh,
  PirateCharacterMesh,
  ResourceNodeProp,
  TreasureChestProp,
} from './ProceduralModels';
import { getWoodBumpTexture } from './textures';

interface IslandChunkProps {
  island: IslandData;
  recruitableCrew?: CrewMemberData;
  discoveredLandmarks: string[];
  openedChests: string[];
  gatheredNodes: string[];
  encounterCleared: boolean;
}

/**
 * Chunked stylized low-poly island with vertex-colored procedural terrain,
 * timber dock, clear landing zone, instanced trees & rocks, buildings, landmarks,
 * resource nodes, chests, build zone, and faction control banner.
 */
export const IslandChunk = React.memo(function IslandChunk({
  island,
  recruitableCrew,
  discoveredLandmarks,
  openedChests,
  gatheredNodes,
  encounterCleared,
}: IslandChunkProps) {
  const trunkInstRef = useRef<THREE.InstancedMesh>(null);
  const crownInstRef = useRef<THREE.InstancedMesh>(null);
  const rockInstRef = useRef<THREE.InstancedMesh>(null);
  const woodBump = useMemo(() => getWoodBumpTexture(), []);

  // Build vertex-colored procedural terrain BufferGeometry once per island
  const terrainGeo = useMemo(() => {
    const size = island.radius * 2.35;
    const segs = 34;
    const geo = new THREE.PlaneGeometry(size, size, segs, segs);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const sandCol = new THREE.Color(island.palette.sand);
    const grassCol = new THREE.Color(island.palette.grass);
    const rockCol = new THREE.Color(island.palette.rock);
    const pathCol = new THREE.Color('#c8b48c');
    const c = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const lx = pos.getX(i);
      const lz = pos.getZ(i);
      const h = getIslandLocalHeight(island, lx, lz);
      pos.setY(i, h);

      // Blend biome vertex colors by elevation + landing road tint
      const landDist = Math.hypot(lx - island.landingZoneOffset.x, lz - island.landingZoneOffset.z);
      if (h < 0.72) {
        c.copy(sandCol);
      } else if (h < island.maxElevation * 0.62) {
        const t = Math.min(1, (h - 0.72) / 2.2);
        c.copy(sandCol).lerp(grassCol, t);
      } else {
        const t = Math.min(1, (h - island.maxElevation * 0.62) / 3.0);
        c.copy(grassCol).lerp(rockCol, t);
      }

      if (landDist < 5.5 && h > 0.35) {
        c.lerp(pathCol, 0.55);
      }

      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    return geo;
  }, [island]);

  const propsData = useMemo(() => generateIslandPropPlacements(island), [island]);

  // Populate InstancedMesh transforms & color tints for trees and rocks
  useLayoutEffect(() => {
    const dummy = new THREE.Object3D();
    const baseFoliage = new THREE.Color(island.palette.foliage);
    const baseRock = new THREE.Color(island.palette.rock);
    const tmpCol = new THREE.Color();

    if (trunkInstRef.current && crownInstRef.current) {
      propsData.trees.forEach((t, idx) => {
        // Trunk
        dummy.position.set(t.x, t.y + 1.55 * t.scale, t.z);
        dummy.rotation.set(0.08, t.rotY, 0.05);
        dummy.scale.set(t.scale, t.scale, t.scale);
        dummy.updateMatrix();
        trunkInstRef.current!.setMatrixAt(idx, dummy.matrix);

        // Foliage crown
        dummy.position.set(t.x, t.y + 3.45 * t.scale, t.z);
        dummy.rotation.set(0, t.rotY * 1.3, 0);
        dummy.scale.set(t.scale * 1.15, t.scale * 0.9, t.scale * 1.15);
        dummy.updateMatrix();
        crownInstRef.current!.setMatrixAt(idx, dummy.matrix);

        tmpCol.copy(baseFoliage).offsetHSL(0, 0, t.tint * 0.45);
        crownInstRef.current!.setColorAt(idx, tmpCol);
      });
      trunkInstRef.current.instanceMatrix.needsUpdate = true;
      trunkInstRef.current.computeBoundingSphere();
      crownInstRef.current.instanceMatrix.needsUpdate = true;
      if (crownInstRef.current.instanceColor) crownInstRef.current.instanceColor.needsUpdate = true;
      crownInstRef.current.computeBoundingSphere();
    }

    if (rockInstRef.current) {
      propsData.rocks.forEach((r, idx) => {
        dummy.position.set(r.x, r.y + 0.45 * r.scale, r.z);
        dummy.rotation.set(r.tint, r.rotY, r.tint * 0.5);
        dummy.scale.set(r.scale * 1.2, r.scale * 0.82, r.scale);
        dummy.updateMatrix();
        rockInstRef.current!.setMatrixAt(idx, dummy.matrix);
        tmpCol.copy(baseRock).offsetHSL(0, 0, r.tint * 0.4);
        rockInstRef.current!.setColorAt(idx, tmpCol);
      });
      rockInstRef.current.instanceMatrix.needsUpdate = true;
      if (rockInstRef.current.instanceColor) rockInstRef.current.instanceColor.needsUpdate = true;
      rockInstRef.current.computeBoundingSphere();
    }
  }, [propsData, island.palette.foliage, island.palette.rock]);

  const groundY = (lx: number, lz: number) => Math.max(0.2, getIslandLocalHeight(island, lx, lz));

  return (
    <group position={[island.travelPosition.x, 0, island.travelPosition.z]}>
      {/* Procedural Low-Poly Terrain */}
      <mesh geometry={terrainGeo} receiveShadow castShadow>
        <meshStandardMaterial vertexColors flatShading roughness={0.88} metalness={0.02} />
      </mesh>

      {/* Shallow turquoise coastal foam ring */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.08, 0]}>
        <ringGeometry args={[island.radius * 0.9, island.radius * 1.07, 42]} />
        <meshBasicMaterial color="#7ce3d6" transparent opacity={0.32} depthWrite={false} />
      </mesh>

      {/* Timber Dock Pier */}
      <group
        position={[island.dockOffset.x, 0.52, island.dockOffset.z]}
        rotation={[0, island.dockOffset.yaw, 0]}
      >
        <mesh castShadow receiveShadow>
          <boxGeometry args={[4.2, 0.32, 9.2]} />
          <meshStandardMaterial color="#875a31" bumpMap={woodBump} bumpScale={0.05} roughness={0.82} />
        </mesh>
        {[-1.7, 1.7].map((px) =>
          [-3.8, 0, 3.8].map((pz) => (
            <mesh key={`${px}-${pz}`} position={[px, -0.6, pz]} castShadow>
              <cylinderGeometry args={[0.22, 0.24, 2.2, 8]} />
              <meshStandardMaterial color="#59381c" roughness={0.88} />
            </mesh>
          )),
        )}
        {/* Dock Beacon Lantern */}
        <mesh position={[1.7, 1.35, 4.0]}>
          <sphereGeometry args={[0.24, 8, 8]} />
          <meshStandardMaterial color="#ffdf80" emissive="#ffae33" emissiveIntensity={1.6} />
        </mesh>
      </group>

      {/* Island Faction Control Banner beside the landing zone */}
      <group
        position={[
          island.landingZoneOffset.x + 4.5,
          groundY(island.landingZoneOffset.x + 4.5, island.landingZoneOffset.z - 2.5),
          island.landingZoneOffset.z - 2.5,
        ]}
      >
        <ControlBannerMesh controlState={island.factionControl} />
      </group>

      {/* Instanced Trees (Trunks + Foliage Crowns) */}
      <instancedMesh
        ref={trunkInstRef}
        args={[undefined, undefined, propsData.trees.length]}
        castShadow
        receiveShadow
      >
        <cylinderGeometry args={[0.2, 0.34, 3.2, 7]} />
        <meshStandardMaterial color="#6e4a2b" roughness={0.88} />
      </instancedMesh>
      <instancedMesh
        ref={crownInstRef}
        args={[undefined, undefined, propsData.trees.length]}
        castShadow
      >
        <dodecahedronGeometry args={[1.55, 0]} />
        <meshStandardMaterial flatShading roughness={0.78} />
      </instancedMesh>

      {/* Instanced Coastal Rocks */}
      <instancedMesh
        ref={rockInstRef}
        args={[undefined, undefined, propsData.rocks.length]}
        castShadow
        receiveShadow
      >
        <dodecahedronGeometry args={[0.92, 0]} />
        <meshStandardMaterial flatShading roughness={0.88} />
      </instancedMesh>

      {/* Landmarks */}
      {island.landmarks.map((lm) => (
        <group
          key={lm.id}
          position={[lm.offsetX, groundY(lm.offsetX, lm.offsetZ) - 0.15, lm.offsetZ]}
        >
          <LandmarkMesh
            type={lm.type}
            accentColor={island.palette.accent}
            discovered={discoveredLandmarks.includes(lm.id)}
          />
        </group>
      ))}

      {/* Buildings */}
      {island.buildings.map((b) => (
        <group
          key={b.id}
          position={[b.offsetX, groundY(b.offsetX, b.offsetZ) - 0.15, b.offsetZ]}
          rotation={[0, b.rotationY, 0]}
        >
          <BuildingMesh kind={b.kind} accentColor={island.palette.accent} />
        </group>
      ))}

      {/* Crafting Bench */}
      {island.hasCraftingBench && island.craftingOffset && (
        <group
          position={[
            island.craftingOffset.x,
            groundY(island.craftingOffset.x, island.craftingOffset.z),
            island.craftingOffset.z,
          ]}
        >
          <CraftingBenchProp />
        </group>
      )}

      {/* Cooking Pot */}
      {island.hasCookingPot && island.cookingOffset && (
        <group
          position={[
            island.cookingOffset.x,
            groundY(island.cookingOffset.x, island.cookingOffset.z),
            island.cookingOffset.z,
          ]}
        >
          <CookingPotProp />
        </group>
      )}

      {/* Build Zone Pad Marker */}
      {island.hasBuildZone && island.buildZoneOffset && (
        <group
          position={[
            island.buildZoneOffset.x,
            groundY(island.buildZoneOffset.x, island.buildZoneOffset.z) + 0.06,
            island.buildZoneOffset.z,
          ]}
        >
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry
              args={[island.buildZoneOffset.radius - 0.35, island.buildZoneOffset.radius, 32]}
            />
            <meshBasicMaterial color="#e7be5d" transparent opacity={0.7} side={THREE.DoubleSide} />
          </mesh>
        </group>
      )}

      {/* Resource Nodes */}
      {island.resources.map((res) => (
        <group
          key={res.id}
          position={[res.offsetX, groundY(res.offsetX, res.offsetZ), res.offsetZ]}
        >
          <ResourceNodeProp itemId={res.itemId} gathered={gatheredNodes.includes(res.id)} />
        </group>
      ))}

      {/* Treasure Chests */}
      {island.chests.map((ch) => (
        <group
          key={ch.id}
          position={[ch.offsetX, groundY(ch.offsetX, ch.offsetZ), ch.offsetZ]}
        >
          <TreasureChestProp opened={openedChests.includes(ch.id)} />
        </group>
      ))}

      {/* Recruitable Crew NPC waiting on island */}
      {recruitableCrew && !recruitableCrew.recruited && island.recruitOffset && (
        <group
          position={[
            island.recruitOffset.x,
            groundY(island.recruitOffset.x, island.recruitOffset.z),
            island.recruitOffset.z,
          ]}
          rotation={[0, 0.5, 0]}
        >
          <PirateCharacterMesh
            coatColor={recruitableCrew.appearance.coatColor}
            accentColor={recruitableCrew.appearance.accentColor}
            hatStyle={recruitableCrew.appearance.hatStyle}
            highlightRingColor="#f2cf72"
            scale={1.08}
          />
        </group>
      )}

      {/* Active Enemy Garrison Encounter Marker */}
      {island.encounterId && island.enemySpawnOffset && !encounterCleared && (
        <group
          position={[
            island.enemySpawnOffset.x,
            groundY(island.enemySpawnOffset.x, island.enemySpawnOffset.z),
            island.enemySpawnOffset.z,
          ]}
        >
          <PirateCharacterMesh
            coatColor={island.controllingFactionId === 'crimson-wake' ? '#7f2b22' : '#eef4fa'}
            accentColor={island.controllingFactionId === 'crimson-wake' ? '#d97b2b' : '#1e4f8a'}
            hatStyle={island.controllingFactionId === 'crimson-wake' ? 'bandana' : 'navy'}
            highlightRingColor="#e04f3e"
            scale={1.12}
          />
        </group>
      )}
    </group>
  );
});

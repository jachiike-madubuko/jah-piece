import React, { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { CrewMemberData, IslandData } from '../data/schema';
import {
  generateIslandPropPlacements,
  getIslandLocalHeight,
  getIslandSeasonBlend,
  getSeasonPalette,
} from '../game/worldMath';
import {
  BuildingMesh,
  ControlBannerMesh,
  CookingPotProp,
  CraftingBenchProp,
  FeastCampPropsMesh,
  LandmarkMesh,
  PirateCharacterMesh,
  PoneglyphMonolithMesh,
  ResourceNodeProp,
  Saga2BiomeLandmarkMesh,
  TreasureChestProp,
} from './ProceduralModels';
import { getWoodBumpTexture } from './textures';
import { PoneglyphWorldPlacement, Saga2BiomeId } from '../game/variations';

interface IslandChunkProps {
  island: IslandData;
  recruitableCrew?: CrewMemberData;
  discoveredLandmarks: string[];
  openedChests: string[];
  gatheredNodes: string[];
  encounterCleared: boolean;
  storyFeastActive?: boolean;
  poneglyphs?: PoneglyphWorldPlacement[];
  saga2Biome?: Saga2BiomeId;
  isTinyIslet?: boolean;
}

/**
 * Chunked stylized low-poly island with vertex-colored seasonal & split-season procedural terrain,
 * timber dock, clear landing zone, instanced seasonal trees & rocks, split-season border markers,
 * buildings, landmarks, resource nodes, chests, build zone, and faction control banner.
 */
export const IslandChunk = React.memo(function IslandChunk({
  island,
  recruitableCrew,
  discoveredLandmarks,
  openedChests,
  gatheredNodes,
  encounterCleared,
  storyFeastActive = false,
  poneglyphs = [],
  saga2Biome,
  isTinyIslet = false,
}: IslandChunkProps) {
  const trunkInstRef = useRef<THREE.InstancedMesh>(null);
  const crownInstRef = useRef<THREE.InstancedMesh>(null);
  const rockInstRef = useRef<THREE.InstancedMesh>(null);
  const seamInstRef = useRef<THREE.InstancedMesh>(null);
  const woodBump = useMemo(() => getWoodBumpTexture(), []);

  // Build vertex-colored procedural terrain BufferGeometry once per island (supports split-season blending!)
  const terrainGeo = useMemo(() => {
    const size = island.radius * 2.35;
    const segs = isTinyIslet || island.radius < 26 ? 22 : island.radius >= 70 ? 48 : 40;
    const geo = new THREE.PlaneGeometry(size, size, segs, segs);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const hasSeasonProfile = Boolean(island.seasonProfile);
    const baseSand = new THREE.Color(island.palette.sand);
    const baseGrass = new THREE.Color(island.palette.grass);
    const baseRock = new THREE.Color(island.palette.rock);
    const pathCol = new THREE.Color('#c8b48c');

    const sandA = new THREE.Color();
    const grassA = new THREE.Color();
    const rockA = new THREE.Color();
    const sandB = new THREE.Color();
    const grassB = new THREE.Color();
    const rockB = new THREE.Color();
    const sandCol = new THREE.Color();
    const grassCol = new THREE.Color();
    const rockCol = new THREE.Color();
    const c = new THREE.Color();

    if (hasSeasonProfile && island.seasonProfile) {
      const palA = getSeasonPalette(island.seasonProfile.primarySeason, island.biome);
      const palB = getSeasonPalette(
        island.seasonProfile.secondarySeason ?? island.seasonProfile.primarySeason,
        island.biome,
      );
      sandA.set(palA.sand);
      grassA.set(palA.grass);
      rockA.set(palA.rock);
      sandB.set(palB.sand);
      grassB.set(palB.grass);
      rockB.set(palB.rock);
    }

    for (let i = 0; i < pos.count; i++) {
      const lx = pos.getX(i);
      const lz = pos.getZ(i);
      const h = getIslandLocalHeight(island, lx, lz);
      pos.setY(i, h);

      if (hasSeasonProfile) {
        const { blend } = getIslandSeasonBlend(island, lx, lz);
        sandCol.copy(sandA).lerp(sandB, blend);
        grassCol.copy(grassA).lerp(grassB, blend);
        rockCol.copy(rockA).lerp(rockB, blend);
      } else {
        sandCol.copy(baseSand);
        grassCol.copy(baseGrass);
        rockCol.copy(baseRock);
      }

      // Blend biome vertex colors by elevation + landing road tint
      const landDist = Math.hypot(lx - island.landingZoneOffset.x, lz - island.landingZoneOffset.z);
      if (h < 0.85) {
        c.copy(sandCol);
      } else if (h < island.maxElevation * 0.62) {
        const t = Math.min(1, (h - 0.85) / 2.6);
        c.copy(sandCol).lerp(grassCol, t);
      } else {
        const t = Math.min(1, (h - island.maxElevation * 0.62) / 3.4);
        c.copy(grassCol).lerp(rockCol, t);
      }

      if (landDist < 6.8 && h > 0.35) {
        c.lerp(pathCol, 0.45);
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

  // Populate InstancedMesh transforms & seasonal color tints for trees, rocks, and split-season seam markers
  useLayoutEffect(() => {
    const dummy = new THREE.Object3D();
    const tmpCol = new THREE.Color();
    const hasSeason = Boolean(island.seasonProfile);

    if (trunkInstRef.current && crownInstRef.current) {
      propsData.trees.forEach((t, idx) => {
        // Trunk
        dummy.position.set(t.x, t.y + 1.55 * t.scale, t.z);
        dummy.rotation.set(0.08, t.rotY, 0.05);
        dummy.scale.set(t.scale, t.scale, t.scale);
        dummy.updateMatrix();
        trunkInstRef.current!.setMatrixAt(idx, dummy.matrix);

        // Foliage crown (taller pine-like proportions in winter, wider blossom/maple in spring/autumn)
        const crownStretchY = t.season === 'winter' ? 1.28 : 0.92;
        const crownStretchXZ = t.season === 'winter' ? 0.95 : 1.18;
        dummy.position.set(t.x, t.y + 3.45 * t.scale, t.z);
        dummy.rotation.set(0, t.rotY * 1.3, 0);
        dummy.scale.set(t.scale * crownStretchXZ, t.scale * crownStretchY, t.scale * crownStretchXZ);
        dummy.updateMatrix();
        crownInstRef.current!.setMatrixAt(idx, dummy.matrix);

        const pal = hasSeason ? getSeasonPalette(t.season, island.biome) : null;
        tmpCol.set(pal ? pal.foliage : island.palette.foliage).offsetHSL(0, 0, t.tint * 0.42);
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
        const pal = hasSeason ? getSeasonPalette(r.season, island.biome) : null;
        tmpCol.set(pal ? pal.rock : island.palette.rock).offsetHSL(0, 0, r.tint * 0.35);
        rockInstRef.current!.setColorAt(idx, tmpCol);
      });
      rockInstRef.current.instanceMatrix.needsUpdate = true;
      if (rockInstRef.current.instanceColor) rockInstRef.current.instanceColor.needsUpdate = true;
      rockInstRef.current.computeBoundingSphere();
    }

    if (seamInstRef.current && propsData.seamMarkers.length > 0) {
      propsData.seamMarkers.forEach((m, idx) => {
        dummy.position.set(m.x, m.y + 1.05 * m.scale, m.z);
        dummy.rotation.set(m.tint, m.rotY, -m.tint);
        dummy.scale.set(m.scale * 0.72, m.scale * 1.65, m.scale * 0.72);
        dummy.updateMatrix();
        seamInstRef.current!.setMatrixAt(idx, dummy.matrix);
        const pal = getSeasonPalette(m.season, island.biome);
        tmpCol.set(pal.accent);
        seamInstRef.current!.setColorAt(idx, tmpCol);
      });
      seamInstRef.current.instanceMatrix.needsUpdate = true;
      if (seamInstRef.current.instanceColor) seamInstRef.current.instanceColor.needsUpdate = true;
      seamInstRef.current.computeBoundingSphere();
    }
  }, [propsData, island]);

  const groundY = (lx: number, lz: number) => Math.max(0.2, getIslandLocalHeight(island, lx, lz));

  return (
    <group position={[island.travelPosition.x, 0, island.travelPosition.z]}>
      {/* Procedural Low-Poly Terrain */}
      <mesh geometry={terrainGeo} receiveShadow castShadow>
        <meshStandardMaterial vertexColors flatShading roughness={0.88} metalness={0.02} />
      </mesh>

      {/* Shallow turquoise coastal foam ring */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.08, 0]}>
        <ringGeometry args={[island.radius * 0.9, island.radius * 1.07, 48]} />
        <meshBasicMaterial color="#7ce3d6" transparent opacity={0.32} depthWrite={false} />
      </mesh>

      {/* Timber Dock Pier (compact landing skiff jetty on tiny intermediate islets) */}
      <group
        position={[island.dockOffset.x, 0.52, island.dockOffset.z]}
        rotation={[0, island.dockOffset.yaw, 0]}
        scale={isTinyIslet ? [0.62, 0.85, 0.55] : [1, 1, 1]}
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

      {/* Island Faction Control Banner beside the landing zone (major islands only) */}
      {!isTinyIslet && (
        <group
          position={[
            island.landingZoneOffset.x + 4.5,
            groundY(island.landingZoneOffset.x + 4.5, island.landingZoneOffset.z - 2.5),
            island.landingZoneOffset.z - 2.5,
          ]}
        >
          <ControlBannerMesh controlState={island.factionControl} />
        </group>
      )}

      {/* Instanced Trees (Trunks + Seasonal Foliage Crowns) */}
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

      {/* Instanced Coastal & Ridge Rocks */}
      <instancedMesh
        ref={rockInstRef}
        args={[undefined, undefined, propsData.rocks.length]}
        castShadow
        receiveShadow
      >
        <dodecahedronGeometry args={[0.92, 0]} />
        <meshStandardMaterial flatShading roughness={0.88} />
      </instancedMesh>

      {/* Split-Season Micro-Climate Divide Spires (Frost Crystals / Amber Totems / Magma Shards) */}
      {propsData.seamMarkers.length > 0 && (
        <instancedMesh
          ref={seamInstRef}
          args={[undefined, undefined, propsData.seamMarkers.length]}
          castShadow
        >
          <octahedronGeometry args={[0.82, 0]} />
          <meshStandardMaterial flatShading roughness={0.35} metalness={0.2} />
        </instancedMesh>
      )}

      {/* Landmarks (or live Saga II Biome Centerpiece Landmark on the 6th preview island) */}
      {island.landmarks.map((lm) => (
        <group
          key={lm.id}
          position={[lm.offsetX, groundY(lm.offsetX, lm.offsetZ) - 0.15, lm.offsetZ]}
        >
          {saga2Biome ? (
            <Saga2BiomeLandmarkMesh biome={saga2Biome} />
          ) : (
            <LandmarkMesh
              type={lm.type}
              accentColor={island.palette.accent}
              discovered={discoveredLandmarks.includes(lm.id)}
            />
          )}
        </group>
      ))}

      {/* Physical Carved Poneglyph Monoliths on this island */}
      {poneglyphs.map((pg) => {
        const localX = pg.x - island.travelPosition.x;
        const localZ = pg.z - island.travelPosition.z;
        return (
          <group
            key={pg.clueId}
            position={[localX, groundY(localX, localZ) - 0.08, localZ]}
          >
            <PoneglyphMonolithMesh
              clueKind={pg.clueKind}
              deciphered={pg.deciphered}
              discovered={pg.discovered}
            />
          </group>
        );
      })}

      {/* Dynamic Post-Arc Celebration Feast Camp Props */}
      {storyFeastActive && (
        <group
          position={[
            (island.cookingOffset?.x ?? island.landingZoneOffset.x + 5) + 0.5,
            groundY(
              (island.cookingOffset?.x ?? island.landingZoneOffset.x + 5) + 0.5,
              (island.cookingOffset?.z ?? island.landingZoneOffset.z - 6) - 4.2,
            ),
            (island.cookingOffset?.z ?? island.landingZoneOffset.z - 6) - 4.2,
          ]}
        >
          <FeastCampPropsMesh />
        </group>
      )}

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

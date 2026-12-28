import React, { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { CHARACTER_SCALE, simWorld } from '../game/simState';
import * as THREE from 'three';
import { CrewMemberData, IslandData } from '../data/schema';
import {
  IslandRiverGeometryData,
  generateIslandPropPlacements,
  getIslandCoastRadiusAtAngle,
  getIslandGeologyProfile,
  getIslandLocalHeight,
  getIslandLocalSlope,
  getIslandRiverGeometries,
  getIslandSeasonBlend,
  getSeasonPalette,
  sampleIslandRiver,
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
import { isGruntIslandEncounter } from '../game/islandGrunts';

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

/** Build a custom organic surf/foam ribbon hugging the warped coastline of an island */
function buildCoastFoamGeometry(island: IslandData): THREE.BufferGeometry {
  const segs = island.radius < 26 ? 36 : 72;
  const positions = new Float32Array((segs + 1) * 2 * 3);
  const indices: number[] = [];

  for (let i = 0; i <= segs; i++) {
    const angle = (i / segs) * Math.PI * 2;
    const coastR = getIslandCoastRadiusAtAngle(island, angle);
    const innerR = coastR * 0.91;
    const outerR = coastR * 1.08;
    const ca = Math.cos(angle);
    const sa = Math.sin(angle);

    const v0 = i * 2;
    positions[v0 * 3] = ca * innerR;
    positions[v0 * 3 + 1] = 0.09;
    positions[v0 * 3 + 2] = sa * innerR;

    const v1 = v0 + 1;
    positions[v1 * 3] = ca * outerR;
    positions[v1 * 3 + 1] = 0.07;
    positions[v1 * 3 + 2] = sa * outerR;

    if (i < segs) {
      const n0 = (i + 1) * 2;
      const n1 = n0 + 1;
      indices.push(v0, v1, n0, v1, n1, n0);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Build a continuous vertex-colored 3D river/waterfall/lava ribbon mesh along the island's spline */
function buildRiverRibbonGeometry(river: IslandRiverGeometryData): THREE.BufferGeometry {
  const samples = river.samples;
  const count = samples.length;
  const positions = new Float32Array(count * 2 * 3);
  const colors = new Float32Array(count * 2 * 3);
  const indices: number[] = [];

  const calmCol = new THREE.Color(river.isLava ? '#ff5b1c' : '#1b9dc4');
  const fastCol = new THREE.Color(river.isLava ? '#ffcf48' : '#ccf7ff');
  const bankCol = new THREE.Color(river.isLava ? '#b82510' : '#35cad4');
  const tmp = new THREE.Color();

  for (let i = 0; i < count; i++) {
    const s = samples[i];
    const perpX = -s.tangentZ;
    const perpZ = s.tangentX;
    const halfW = s.width * 0.54;
    // Above sea level lift slightly clear of low-poly riverbed triangles; below sea level submerge cleanly under ocean
    const ySurf = s.waterY > 0.02 ? s.waterY + (s.isWaterfall ? 0.24 : 0.16) : s.waterY;

    const vL = i * 2;
    const vR = vL + 1;

    positions[vL * 3] = s.x - perpX * halfW;
    positions[vL * 3 + 1] = ySurf;
    positions[vL * 3 + 2] = s.z - perpZ * halfW;

    positions[vR * 3] = s.x + perpX * halfW;
    positions[vR * 3 + 1] = ySurf;
    positions[vR * 3 + 2] = s.z + perpZ * halfW;

    if (s.isWaterfall) {
      tmp.copy(fastCol);
    } else {
      tmp.copy(calmCol).lerp(bankCol, 0.22 + s.progress * 0.28);
    }

    colors[vL * 3] = tmp.r;
    colors[vL * 3 + 1] = tmp.g;
    colors[vL * 3 + 2] = tmp.b;

    colors[vR * 3] = tmp.r;
    colors[vR * 3 + 1] = tmp.g;
    colors[vR * 3 + 2] = tmp.b;

    if (i < count - 1) {
      const nL = (i + 1) * 2;
      const nR = nL + 1;
      indices.push(vL, nL, vR, vR, nL, nR);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Composite timber & stone footbridge spanning an island river valley */
function RiverFootbridgeMesh({
  span,
  isLava,
  woodBump,
}: {
  span: number;
  isLava: boolean;
  woodBump: THREE.CanvasTexture;
}) {
  const deckColor = isLava ? '#574e4d' : '#855832';
  const postColor = isLava ? '#3a3438' : '#57361b';
  const halfSpan = span * 0.45;
  return (
    <group>
      {/* Main Timber/Basalt Deck */}
      <mesh position={[0, 0.14, 0]} castShadow receiveShadow>
        <boxGeometry args={[3.4, 0.28, span]} />
        <meshStandardMaterial color={deckColor} bumpMap={woodBump} bumpScale={0.04} roughness={0.85} />
      </mesh>
      {/* Twin Guardrails */}
      {[-1.55, 1.55].map((rx) => (
        <mesh key={`rail-${rx}`} position={[rx, 0.88, 0]} castShadow>
          <boxGeometry args={[0.16, 0.14, span]} />
          <meshStandardMaterial color={postColor} roughness={0.88} />
        </mesh>
      ))}
      {/* Support Pilings & Rail Posts */}
      {[-1.55, 1.55].map((px) =>
        [-halfSpan, 0, halfSpan].map((pz) => (
          <group key={`post-${px}-${pz}`} position={[px, 0, pz]}>
            <mesh position={[0, 0.45, 0]} castShadow>
              <cylinderGeometry args={[0.14, 0.16, 1.1, 6]} />
              <meshStandardMaterial color={postColor} roughness={0.88} />
            </mesh>
            <mesh position={[0, -0.85, 0]} castShadow>
              <cylinderGeometry args={[0.18, 0.22, 1.8, 6]} />
              <meshStandardMaterial color={postColor} roughness={0.92} />
            </mesh>
          </group>
        )),
      )}
      {/* Warm Bridge Lanterns */}
      <mesh position={[1.55, 1.2, halfSpan]}>
        <sphereGeometry args={[0.2, 7, 7]} />
        <meshStandardMaterial color="#ffe38a" emissive="#ffaa30" emissiveIntensity={1.5} />
      </mesh>
      <mesh position={[-1.55, 1.2, -halfSpan]}>
        <sphereGeometry args={[0.2, 7, 7]} />
        <meshStandardMaterial color="#ffe38a" emissive="#ffaa30" emissiveIntensity={1.5} />
      </mesh>
    </group>
  );
}

/**
 * Chunked stylized low-poly island with geological mountains, plateaus, valleys,
 * volcanic calderas, coral lagoons, winding 3D rivers & waterfalls, footbridges,
 * slope-aware cliff rock strata, instanced seasonal trees, rocks & cliff outcrops,
 * buildings, landmarks, resource nodes, chests, and faction control banner.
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
  const cliffInstRef = useRef<THREE.InstancedMesh>(null);
  const seamInstRef = useRef<THREE.InstancedMesh>(null);
  const woodBump = useMemo(() => getWoodBumpTexture(), []);

  const geology = useMemo(() => getIslandGeologyProfile(island), [island]);
  const riversData = useMemo(() => getIslandRiverGeometries(island), [island]);

  // Build vertex-colored procedural terrain BufferGeometry with geological & slope coloring
  const terrainGeo = useMemo(() => {
    const size = island.radius * 2.48;
    const segs = isTinyIslet || island.radius < 26 ? 24 : island.radius >= 95 ? 84 : 60;
    const geo = new THREE.PlaneGeometry(size, size, segs, segs);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const hasSeasonProfile = Boolean(island.seasonProfile);
    const baseSand = new THREE.Color(island.palette.sand);
    const baseGrass = new THREE.Color(island.palette.grass);
    const baseRock = new THREE.Color(island.palette.rock);
    const pathCol = new THREE.Color('#c8b48c');
    const snowCol = new THREE.Color('#eef6fc');
    const volcanicPeakCol = new THREE.Color('#2a2226');
    const emberCol = new THREE.Color('#e8531e');
    const riverBedCol = new THREE.Color('#5a6d6c');
    const wetBankCol = new THREE.Color('#3e7b52');
    const strataDarkCol = new THREE.Color('#474548');
    const lagoonSandCol = new THREE.Color('#6ad0c8');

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

    const isVolcanic = island.biome === 'volcanic-reef';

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

      const slope = h > -1.2 ? getIslandLocalSlope(island, lx, lz) : 0;
      const river = h > -1.4 ? sampleIslandRiver(island, lx, lz) : null;
      const landDist = Math.hypot(lx - island.landingZoneOffset.x, lz - island.landingZoneOffset.z);

      // Elevation & biome base tint
      if (h < 1.05) {
        c.copy(sandCol);
        // Coral lagoon turquoise sandy floor
        if (geology.lagoon && h < 0.2) {
          const ld = Math.hypot((lx - geology.lagoon.x) / geology.lagoon.rx, (lz - geology.lagoon.z) / geology.lagoon.rz);
          if (ld < 1.25) c.lerp(lagoonSandCol, 0.55);
        }
      } else if (h < island.maxElevation * 0.54) {
        const t = Math.min(1, (h - 1.05) / 2.8);
        c.copy(sandCol).lerp(grassCol, t);
      } else {
        const t = Math.min(1, (h - island.maxElevation * 0.54) / Math.max(3.5, island.maxElevation * 0.24));
        c.copy(grassCol).lerp(rockCol, t);
      }

      // Exposed cliff walls & sedimentary strata bands on steep slopes (plateaus, gorges, mountains!)
      if (slope > 0.44 && h > 0.6) {
        const cliffT = Math.min(1, (slope - 0.44) / 0.48);
        c.lerp(rockCol, cliffT * 0.88);
        const strataWave = 0.5 + 0.5 * Math.sin(h * 1.42 + lx * 0.04);
        c.lerp(strataDarkCol, cliffT * strataWave * 0.28);
      }

      // High mountain alpine snowcaps OR glowing volcanic caldera rims
      if (h > island.maxElevation * 0.72) {
        const summitT = Math.min(1, (h - island.maxElevation * 0.72) / Math.max(3.2, island.maxElevation * 0.22));
        if (isVolcanic) {
          c.lerp(volcanicPeakCol, summitT * 0.78);
        } else {
          c.lerp(snowCol, summitT * 0.82);
        }
      }

      // Volcanic caldera inner ember glow
      if (geology.caldera) {
        const cd = Math.hypot(lx - geology.caldera.x, lz - geology.caldera.z);
        if (cd < geology.caldera.rimRadius * 0.72) {
          const glowT = 1 - cd / (geology.caldera.rimRadius * 0.72);
          c.lerp(emberCol, glowT * 0.52);
        }
      }

      // Carved riverbed & lush alluvial riverbank tinting (or scorched magma channel)
      if (river && river.bankFactor > 0.02) {
        if (river.isLava) {
          c.lerp(volcanicPeakCol, river.bankFactor * 0.68);
          c.lerp(emberCol, river.channelFactor * 0.75);
        } else {
          c.lerp(wetBankCol, river.bankFactor * 0.42);
          c.lerp(riverBedCol, river.channelFactor * 0.75);
        }
      }

      if (landDist < 7.5 && h > 0.35) {
        c.lerp(pathCol, 0.42);
      }

      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    return geo;
  }, [island, isTinyIslet, geology]);

  const coastFoamGeo = useMemo(() => buildCoastFoamGeometry(island), [island]);
  const riverRibbons = useMemo(
    () =>
      riversData.map((r) => ({
        data: r,
        geo: buildRiverRibbonGeometry(r),
      })),
    [riversData],
  );

  // Dispose custom procedural BufferGeometries cleanly on unmount or island change
  useEffect(() => {
    return () => {
      terrainGeo.dispose();
    };
  }, [terrainGeo]);

  useEffect(() => {
    return () => {
      coastFoamGeo.dispose();
    };
  }, [coastFoamGeo]);

  useEffect(() => {
    return () => {
      for (const r of riverRibbons) {
        r.geo.dispose();
      }
    };
  }, [riverRibbons]);

  const propsData = useMemo(() => generateIslandPropPlacements(island), [island]);

  // Register real world-space tree, building, and landmark anchors for Gomu-Gomu web slinging
  useLayoutEffect(() => {
    const ox = island.travelPosition.x;
    const oz = island.travelPosition.z;
    const list: Array<{ id: string; x: number; y: number; z: number; kind: 'tree' | 'building' | 'landmark' | 'rock' }> = [];
    propsData.trees.forEach((t, idx) => {
      list.push({ id: `${island.id}:tree:${idx}`, x: ox + t.x, y: t.y + 3.4 * t.scale, z: oz + t.z, kind: 'tree' });
    });
    propsData.rocks.forEach((r, idx) => {
      list.push({
        id: `${island.id}:rock:${idx}`,
        x: ox + r.x,
        y: r.y + 0.55 * r.scale,
        z: oz + r.z,
        kind: 'rock',
      });
    });
    island.buildings.forEach((b, idx) => {
      list.push({
        id: `${island.id}:building:${idx}`,
        x: ox + b.offsetX,
        y: groundY(b.offsetX, b.offsetZ) + 4.2,
        z: oz + b.offsetZ,
        kind: 'building',
      });
    });
    island.landmarks.forEach((lm, idx) => {
      list.push({
        id: `${island.id}:landmark:${idx}`,
        x: ox + lm.offsetX,
        y: groundY(lm.offsetX, lm.offsetZ) + 7.5,
        z: oz + lm.offsetZ,
        kind: 'landmark',
      });
    });
    simWorld.grappleAnchorsByIsland[island.id] = list;
    return () => {
      delete simWorld.grappleAnchorsByIsland[island.id];
    };
  }, [island, propsData]);

  useFrame(() => {
    const mesh = rockInstRef.current;
    if (!mesh) return;
    const heldId = simWorld.gomuHeldRock?.held ? simWorld.gomuHeldRock.id : null;
    const dummy = new THREE.Object3D();
    let changed = false;
    propsData.rocks.forEach((r, idx) => {
      const id = `${island.id}:rock:${idx}`;
      if (heldId === id) {
        dummy.position.set(0, -40, 0);
        dummy.scale.setScalar(0);
      } else {
        dummy.position.set(r.x, r.y + 0.45 * r.scale, r.z);
        dummy.rotation.set(r.tint, r.rotY, r.tint * 0.5);
        dummy.scale.set(r.scale * 1.2, r.scale * 0.82, r.scale);
      }
      dummy.updateMatrix();
      mesh.setMatrixAt(idx, dummy.matrix);
      changed = true;
    });
    if (changed) mesh.instanceMatrix.needsUpdate = true;
  });

  // Populate InstancedMesh transforms & seasonal color tints for trees, rocks, cliff outcrops, and seam markers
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

    if (cliffInstRef.current && propsData.cliffOutcrops.length > 0) {
      propsData.cliffOutcrops.forEach((cOut, idx) => {
        dummy.position.set(cOut.x, cOut.y + 0.35 * cOut.scale, cOut.z);
        dummy.rotation.set(cOut.tint * 1.1, cOut.rotY, -cOut.tint * 0.9);
        dummy.scale.set(cOut.scale * 1.62, cOut.scale * 0.88, cOut.scale * 1.32);
        dummy.updateMatrix();
        cliffInstRef.current!.setMatrixAt(idx, dummy.matrix);
        const pal = hasSeason ? getSeasonPalette(cOut.season, island.biome) : null;
        tmpCol.set(pal ? pal.rock : island.palette.rock).offsetHSL(0, 0, cOut.tint * 0.35 - 0.06);
        cliffInstRef.current!.setColorAt(idx, tmpCol);
      });
      cliffInstRef.current.instanceMatrix.needsUpdate = true;
      if (cliffInstRef.current.instanceColor) cliffInstRef.current.instanceColor.needsUpdate = true;
      cliffInstRef.current.computeBoundingSphere();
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
      {/* Procedural Low-Poly Geological Terrain (Mountains, Plateaus, Valleys, Cliffs, Riverbeds) */}
      <mesh geometry={terrainGeo} receiveShadow castShadow>
        <meshStandardMaterial vertexColors flatShading roughness={0.88} metalness={0.02} />
      </mesh>

      {/* Organic Coastline Surf Foam Ribbon */}
      <mesh geometry={coastFoamGeo}>
        <meshBasicMaterial color="#7ce3d6" transparent opacity={0.34} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>

      {/* Interior Coral Atoll Turquoise Lagoon Surface (e.g., Coralhaven Atoll) */}
      {geology.lagoon && (
        <mesh
          position={[geology.lagoon.x, 0.14, geology.lagoon.z]}
          rotation={[-Math.PI / 2, 0, geology.lagoon.rotation]}
          scale={[geology.lagoon.rx * 1.04, geology.lagoon.rz * 1.04, 1]}
        >
          <circleGeometry args={[1, 28]} />
          <meshStandardMaterial
            color="#36cfc7"
            roughness={0.18}
            metalness={0.14}
            transparent
            opacity={0.86}
            polygonOffset
            polygonOffsetFactor={-1}
          />
        </mesh>
      )}

      {/* 3D Winding Rivers, Waterfall Cascades, Highland Spring Tarns & Scenic Footbridges */}
      {riverRibbons.map(({ data, geo }) => (
        <group key={data.id}>
          <mesh geometry={geo} receiveShadow>
            <meshStandardMaterial
              vertexColors
              flatShading
              roughness={data.isLava ? 0.35 : 0.18}
              metalness={data.isLava ? 0.08 : 0.16}
              emissive={data.isLava ? '#ff4a12' : '#125a70'}
              emissiveIntensity={data.isLava ? 0.85 : 0.12}
              transparent={!data.isLava}
              opacity={data.isLava ? 1 : 0.88}
              polygonOffset
              polygonOffsetFactor={-1}
              polygonOffsetUnits={-1}
              side={THREE.DoubleSide}
            />
          </mesh>
          {/* Highland Spring Tarn / Caldera Magma Pool */}
          {data.springPool && (
            <mesh
              position={[data.springPool.x, data.springPool.y, data.springPool.z]}
              rotation={[-Math.PI / 2, 0, 0]}
            >
              <circleGeometry args={[data.springPool.radius, 18]} />
              <meshStandardMaterial
                color={data.isLava ? '#ff7426' : '#32c7d4'}
                emissive={data.isLava ? '#ff4508' : '#166b7d'}
                emissiveIntensity={data.isLava ? 0.95 : 0.16}
                roughness={0.2}
                metalness={0.12}
                transparent={!data.isLava}
                opacity={data.isLava ? 1 : 0.9}
                polygonOffset
                polygonOffsetFactor={-1}
              />
            </mesh>
          )}
          {/* Composite Footbridge Crossing */}
          {data.bridge && (
            <group position={[data.bridge.x, data.bridge.y, data.bridge.z]} rotation={[0, data.bridge.rotY, 0]}>
              <RiverFootbridgeMesh span={data.bridge.span} isLava={data.isLava} woodBump={woodBump} />
            </group>
          )}
        </group>
      ))}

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

      {/* Instanced Coastal, Riverbank & Ridge Boulders */}
      <instancedMesh
        ref={rockInstRef}
        args={[undefined, undefined, propsData.rocks.length]}
        castShadow
        receiveShadow
      >
        <dodecahedronGeometry args={[0.92, 0]} />
        <meshStandardMaterial flatShading roughness={0.88} />
      </instancedMesh>

      {/* Instanced Geological Cliff Outcrops & Craggy Mountain Buttresses */}
      {propsData.cliffOutcrops.length > 0 && (
        <instancedMesh
          ref={cliffInstRef}
          args={[undefined, undefined, propsData.cliffOutcrops.length]}
          castShadow
          receiveShadow
        >
          <dodecahedronGeometry args={[1.38, 0]} />
          <meshStandardMaterial flatShading roughness={0.92} metalness={0.04} />
        </instancedMesh>
      )}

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
            groundY(island.buildZoneOffset.x, island.buildZoneOffset.z) + 0.08,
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
            scale={1.08 * CHARACTER_SCALE}
          />
        </group>
      )}

      {/* Active Enemy Garrison Encounter Marker */}
      {island.encounterId && island.enemySpawnOffset && !encounterCleared && !isGruntIslandEncounter(island.encounterId) && (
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
            scale={1.12 * CHARACTER_SCALE}
          />
        </group>
      )}
    </group>
  );
});

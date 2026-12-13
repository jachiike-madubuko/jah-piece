import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  ARENA_POWERUP_KINDS,
  ARENA_POWERUP_SPECS,
  spawnInitialArenaPowerUps,
} from './arenaMechanics';
import {
  POWERUP_AURA_PROFILES,
  computeHexColorDistance,
  evaluateAuraParticlePosition,
  generateAuraParticleSeeds,
  getPowerUpAuraProfile,
  parseHexRgb,
} from './arenaPowerUpVfx';

describe('Arena Power-Up 3D Particle Auras & Color-Coded Glows', () => {
  it('defines complete aura profiles synced with ARENA_POWERUP_SPECS for every pickup kind', () => {
    for (const kind of ARENA_POWERUP_KINDS) {
      const spec = ARENA_POWERUP_SPECS[kind];
      const profile = getPowerUpAuraProfile(kind);
      assert.equal(profile.kind, kind);
      assert.equal(
        profile.primaryHex.toLowerCase(),
        spec.color.toLowerCase(),
        `${kind} aura primaryHex should match ARENA_POWERUP_SPECS.color`,
      );
      assert.ok(profile.particleCount >= 24, `${kind} should spawn a rich 3D particle cloud`);
      assert.ok(profile.orbiterCount >= 6, `${kind} should spawn orbiting 3D micro-motes`);
      assert.ok(profile.lightIntensity > 2.0, `${kind} should emit vibrant color-coded light`);
      assert.ok(profile.fresnelRadius > 0.8, `${kind} should wrap emblem in Fresnel aura shell`);
    }
  });

  it('gives Health, Attack Buff, and Speed Boost strongly distinct color-coded glows and particle patterns', () => {
    const health = POWERUP_AURA_PROFILES['sea-meat'];
    const attack = POWERUP_AURA_PROFILES['haki-surge'];
    const speed = POWERUP_AURA_PROFILES['gale-boots'];
    const defense = POWERUP_AURA_PROFILES['iron-aegis'];
    const smash = POWERUP_AURA_PROFILES['smash-core'];

    assert.equal(health.category, 'health');
    assert.equal(attack.category, 'attack');
    assert.equal(speed.category, 'speed');
    assert.equal(defense.category, 'defense');

    // Distinct RGB hue dominance:
    // Health = Emerald Green (G dominates R & B)
    const hRgb = parseHexRgb(health.primaryHex);
    assert.ok(hRgb.g > hRgb.r + 0.35 && hRgb.g > hRgb.b + 0.25, 'Health glow must be vivid green');

    // Attack Buff = Blazing Crimson-Orange (R dominates G & B)
    const aRgb = parseHexRgb(attack.primaryHex);
    assert.ok(aRgb.r > 0.85 && aRgb.r > aRgb.g + 0.4 && aRgb.r > aRgb.b + 0.6, 'Attack glow must be fiery red-orange');

    // Speed Boost = Electric Aero Cyan (B & G strongly dominate R)
    const sRgb = parseHexRgb(speed.primaryHex);
    assert.ok(sRgb.b > 0.7 && sRgb.g > 0.6 && sRgb.r < 0.2, 'Speed glow must be electric cyan');

    // Strong pairwise Euclidean color separation across core pickup types
    assert.ok(computeHexColorDistance(health.primaryHex, attack.primaryHex) > 0.85);
    assert.ok(computeHexColorDistance(health.primaryHex, speed.primaryHex) > 0.42);
    assert.ok(computeHexColorDistance(attack.primaryHex, speed.primaryHex) > 1.0);

    // Every pickup kind has a unique particle motion signature
    const patterns = new Set([
      health.particlePattern,
      attack.particlePattern,
      speed.particlePattern,
      defense.particlePattern,
      smash.particlePattern,
    ]);
    assert.equal(patterns.size, 5);
    assert.equal(health.spriteShape, 'heal-cross');
  });

  it('spawns Health, Attack Buff, and Speed Boost together at Battle Arena match start', () => {
    const initial = spawnInitialArenaPowerUps({
      center: { x: 0, y: 1, z: 0 },
      count: 3,
      getGroundHeight: () => 1.2,
      rng: () => 0.42,
    });
    assert.equal(initial.length, 3);
    const kinds = new Set(initial.map((p) => p.kind));
    assert.ok(kinds.has('sea-meat'), 'Initial Battle Arena spawns Health pickup');
    assert.ok(kinds.has('haki-surge'), 'Initial Battle Arena spawns Attack Buff pickup');
    assert.ok(kinds.has('gale-boots'), 'Initial Battle Arena spawns Speed Boost pickup');
  });

  it('produces deterministic, finite, bounded 3D floating particle aura trajectories across all patterns', () => {
    const seedsA = generateAuraParticleSeeds(32, 9001);
    const seedsB = generateAuraParticleSeeds(32, 9001);
    assert.deepEqual(seedsA, seedsB, 'Seed generation must be deterministic');

    const out = { x: 0, y: 0, z: 0 };
    const outNext = { x: 0, y: 0, z: 0 };

    for (const kind of ARENA_POWERUP_KINDS) {
      const profile = getPowerUpAuraProfile(kind);
      let movedParticles = 0;

      for (const seed of seedsA) {
        const b0 = evaluateAuraParticlePosition(seed, profile.particlePattern, 0.5, out);
        const b1 = evaluateAuraParticlePosition(seed, profile.particlePattern, 1.0, outNext);

        assert.ok(Number.isFinite(out.x) && Number.isFinite(out.y) && Number.isFinite(out.z));
        assert.ok(Number.isFinite(b0) && b0 >= 0 && b0 <= 1.05);
        assert.ok(Number.isFinite(b1) && b1 >= 0 && b1 <= 1.05);

        // Stay cleanly within floating aura bounds around the pickup
        const radialDist = Math.hypot(out.x, out.z);
        assert.ok(radialDist <= 2.4, `${kind} particle radial distance ${radialDist} must stay bounded`);
        assert.ok(out.y >= 0.0 && out.y <= 4.2, `${kind} particle height ${out.y} must stay above ground`);

        const displacement = Math.hypot(outNext.x - out.x, outNext.y - out.y, outNext.z - out.z);
        if (displacement > 0.05) movedParticles++;
      }

      assert.equal(
        movedParticles,
        seedsA.length,
        `All floating particles for ${kind} should animate continuously over time`,
      );
    }
  });
});

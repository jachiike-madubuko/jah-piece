# Google AI Studio Prompt: Boss Encounter Mode (Cycle 3, C1-5)

**How to use:** paste everything below the line into Google AI Studio with the current `main` branch of `jachiike-madubuko/jah-piece` loaded as project context. Source of truth for design intent: `docs/product/specs/boss-encounter-mode.md`. Feel reference: `prototypes/c1-5-boss-encounter-mode/` (merged in PR #11). Issue: #9.

---

## ROLE AND GOAL

You are implementing a gameplay feature in Jah-Piece (Azure Horizon: Grand Sea Chronicles), a 3D React 19 + Three.js (React Three Fiber) + Zustand web game set in the One Piece world, with D&D-style tactical combat and Black Flag-style ship and naval combat.

**Goal:** turn the existing boss fights into a proper **boss encounter mode**. The fight should feel like a Dark Souls boss battle: a slower, deliberate pace where the player reads the boss's telegraphs, dodges through the active frames, learns the attack pattern, and punishes the boss during its recovery. At the same time the player should feel powerful and agile: double jumps, mid-air dashes, acrobatic flips, and a fight-local **Ultimate Meter** that unleashes a character-custom, auto-connecting cutscene attack before cutting back to the live battle. Build **Vane Titan** as the fully authored canonical blueprint, and put **Redwake Duelist** and **Marrow Bulwark** on the same reusable data contract.

Read these first, in this order:
1. `docs/product/specs/boss-encounter-mode.md` (audit G1-G16, lifecycle, Vane blueprint, stagger, crew parity, post-fight hooks, prototype learnings)
2. `docs/product/specs/mode-transition-contract.md` (C1-1 coordinator, invariants, no new `AppPhase`) and `docs/product/specs/crew-class-fighting-styles.md` (the eight C1-2 styles, Free Aim / Target Lock, melee geometry, handoff)
3. `src/game/variations.ts`, `src/game/openWorldCombat.ts`, `src/game/combatEngine.ts`, `src/game/modeHandoff.ts`, `src/game/modeTransition.ts`, `src/game/store.ts`, `src/game/input.ts`, `src/game/simState.ts`
4. `src/scene/OceanWorld.tsx`, `src/scene/ProceduralModels.tsx` (`BossCharacterMesh`, `BossTelegraphMesh`), `src/components/GameHud.tsx`, `src/components/CombatHud.tsx`
5. `src/game/escapeEngine.ts` (`evaluateEscapeTrigger`), `src/game/storyEngine.ts` (`handleCombatStoryWriteback`)
6. Reference behavior only (do not import or edit): `prototypes/c1-5-boss-encounter-mode/js/bossSpec.js` (tuned data) and `js/bossLogic.js` (pure logic for telegraph geometry, dodge cadence, aerial kit, stagger/break, phases, lock-on, and the Ultimate cutscene lifecycle). `verify.mjs` passes 80/80 there. Port the logic into TypeScript under `src/`. Prototype damage numbers are flat feel values; production resolves damage through the existing d20 and dice pipeline, using the dice below for Ultimates.

## VERIFIED CURRENT STATE ON `main`

These facts were checked against `main` at `25d1668`. Trust symbol names over line numbers.

**Modes and C1-1**
- `AppPhase` in `src/game/store.ts`: `'title' | 'playing' | 'paused' | 'combat' | 'naval' | 'escape' | 'gameover'`. There is no boss phase, and you must not add one.
- The C1-1 coordinator **is implemented on `main`**: `src/game/modeTransition.ts` exports `GameMode`, `deriveLogicalMode`, `checkTransitionAllowed`, `planExitCleanup`, and `assertModeInvariants`, and `store.ts` routes transitions through its internal `transitionToMode`. `src/game/modeTransition.test.ts` covers it. `GameMode` currently has no `'boss_fight'` value; see "Integration with C1-1" below.
- Input flush exists: `inputController.flushForTransition()` in `src/game/input.ts` (clears held keys and `justPressed`, and suppresses keys held at flush time until key-up). Sim transients reset through `resetTransientCombatSim()` in `src/game/simState.ts`.
- `src/game/modeHandoff.ts` already carries `isBoss`, `bossArchetype`, and `bossPhase` in both directions (`convertOpenWorldFightToTurnBased`, `convertTurnBasedToOpenWorldFight`, `MODE_HANDOFF_SECONDS_PER_TURN = 4.0`). It does not yet carry stagger, break, Ultimate Meter, arena, or lock preference.

**Existing boss code**
- `src/game/variations.ts`: `BossArchetypeId = 'vane_titan' | 'redwake_duelist' | 'marrow_bulwark'`, `TelegraphStyleId = 'ring' | 'cone' | 'wave'`, `BossArchetypeSpec`, `BOSS_ARCHETYPES`, `COMBAT_FEEL_PRESETS`. Vane Titan seeds: `maxHp: 145`, `defense: 15`, `strength: 18`, `speed: 12`, `attackDice: '2d8+4'`, `attackRange: 5.2`, `telegraphRadius: 5.8`, `telegraphDuration: 1.85`, island `bastion-shoal`. (The prototype used placeholder defense/strength/speed; production keeps the `BOSS_ARCHETYPES` values.)
- `src/game/openWorldCombat.ts`: `OpenWorldEnemy` has `isBoss`, `bossArchetype`, `bossPhase?: 1 | 2`, `bossAuraColor`, `telegraphStyle`, `telegraphRadius`, `telegraphMaxDuration`, telegraph origin/angle/attack name. `createOpenWorldFightState` infers boss archetypes for commanders; `createBossTestFightState` builds the lab fight; `OpenWorldFightState` holds dodge charges, `dodgeIframeTimer`, `classResources`, `activeCharge`, `isPvpArena`. `computeDodgeProfile` gives speed-scaled dodge charges, cooldowns, dash distance, and i-frames. `cancelOpenWorldCharge` refunds 50% of a cancelled charge. `triggerOpenWorldDodge`, `resolveOpenWorldEnemyAttack`, `tickOpenWorldTimers`.
- `isPositionInsideBossTelegraph(boss, pos)`: ring is a disk; cone uses `Math.PI * 0.34` half-angle; **wave currently behaves like a disk** (`dist <= radius * 1.15`); phase 2 multiplies radius by 1.2. It has no height input, so airborne players cannot clear a telegraph today.
- `src/scene/ProceduralModels.tsx`: `BossCharacterMesh` (Titan scale 1.48, Duelist 1.28, Bulwark 1.38) and `BossTelegraphMesh`, whose cone uses `const arc = Math.PI * 0.68` (about 122 degrees full) and whose wave draws an expanding ring band.
- `src/scene/OceanWorld.tsx`: the open-world tick flips `bossPhase = 2` at **HP <= 50%**, arms one `telegraphTimer` (no windup/active/recovery split), resolves hits through `isPositionInsideBossTelegraph`, plays `soundFx.playBossPhase2()`. Locomotion: jump sets `playerVel.y = 9.2`; pressing Space again while airborne toggles **glide**. There is no double jump, mid-air dash, or flip. `F` is `interactJustPressed` (interact on foot; board/dive while sailing).
- `src/game/input.ts`: `J` attack, `K`/`L` powers, `I` Burst / Team Combo, `U` or `ControlLeft` dodge, `R` aim toggle on foot (naval aim hold while sailing), `Q`/`E` target cycle, `1`-`4` crew swap, `Space` jump, `Shift` sprint, `F` interact.
- `src/game/combatEngine.ts`: turn-based `CombatState` (`arenaKind?: 'island' | 'ship-deck'`) and `Combatant` with `isBoss?`, `bossArchetype?`, `bossPhase?: 1 | 2`, `telegraphStyle?`. Turn-based boss telegraphs, phases, and stagger do not exist.
- Store: `lockOnEnabled`, `lockedTargetId`, `setLockOnEnabled`, `spawnBossVariationTest` (forces open-world, locks on the boss), `setActiveCrewMember`, `launchStoryBeatEncounter`, `applyStoryCombatOutcome`, `progressQuestObjective`, `changeIslandControl`, `startIslandEscape`, `pushToast`, `activeStoryBeatModalId`, `PersistedSaveData`, `SAVE_STORAGE_KEY = 'azure_horizon_pirate_rpg_save_v1'`.
- Victory paths in `store.ts` detect a boss clash (enemy `isBoss`, or encounter ids `enc-bastion-commander`, `enc-saltspire-garrison`, `enc-cinderwake-raiders`), then call `evaluateEscapeTrigger({ ..., afterBossVictory: true })` from `src/game/escapeEngine.ts`, which returns reason `'post-boss-pursuit'` when the island is not allied or the Navy is in sight.

**Tests:** `node:test` suite. Run `bun test src/game` or `npx tsx --test src/game/*.test.ts` (90 tests pass across 7 files on `main`). Type check with `npx tsc --noEmit` (clean on `main`).

## FILES YOU MAY TOUCH

Existing (verified present on `main`):
- `src/game/variations.ts`: boss data only if a seed must be exposed; prefer the new boss data module.
- `src/game/openWorldCombat.ts`: `OpenWorldEnemy` boss fields (`bossPhase` widened to `1 | 2 | 3`), `OpenWorldFightState.bossEncounter`, boss-aware `isPositionInsideBossTelegraph`, boss dodge cadence hooks in `triggerOpenWorldDodge`.
- `src/game/combatEngine.ts`: `Combatant.bossPhase` widened to `1 | 2 | 3`, `CombatState.bossEncounter`, turn-based boss telegraphs, break turns, Ultimate as an Action.
- `src/game/modeHandoff.ts`: additive boss overlay carry-over only.
- `src/game/modeTransition.ts`: optional additive logical `'boss_fight'` derivation and boss invariants.
- `src/game/store.ts`: attach the overlay on boss entry, auto-lock, Ultimate action, boss victory/defeat/flee/retry, post-fight sequencing.
- `src/game/input.ts`: add `ultimateJustPressed` (`F`) to `InputSnapshot`; keep `interactJustPressed` for non-boss contexts.
- `src/game/simState.ts`: aerial kit transient fields (jumps used, air dashes used, flip active) if they belong on the sim.
- `src/scene/OceanWorld.tsx`: boss tick (segments, phases, cadence, arena clamp, aerial locomotion, camera framing), `F` routing inside boss fights.
- `src/scene/ProceduralModels.tsx`: `BossTelegraphMesh` cone arc, annular wave, segment colors, break flash, arena ring.
- `src/components/GameHud.tsx`: boss phase label (`[P1]`/`[P2]`/`[P3]`), stagger bar, Ultimate bar, lock state, arena tether warning, Ultimate button for touch.
- `src/components/CombatHud.tsx`: turn-based boss phase, stagger, telegraph, and Ultimate Action UI.
- `src/game/rules.test.ts` and/or a new `src/game/bossEncounter.test.ts`.

New files to create:
- `src/game/bossEncounter.ts`: pure module with the `BossEncounterSpec` contract, Vane/Redwake/Marrow data, telegraph geometry with height, cadence, stagger, aerial rules, Ultimate Meter and cutscene lifecycle, arena helper. No Zustand or React imports.
- `src/game/bossEncounter.test.ts`: invariant tests (below).

Do NOT edit: naval, open-sea naval, boarding, escape rules, PvP arena balance (`navalEngine.ts`, `openSeaNavalEngine.ts`, `pvpArena.ts`, `arenaMechanics.ts`, their HUDs and layers), class kit data (`src/data/classKits.json`, `powers.json`), `server.ts`, `prototypes/`, `docs/`.

## NON-NEGOTIABLE CONSTRAINTS

1. **No new `AppPhase`.** Do not add `'boss'`. A boss encounter is a logical overlay attached to an open-world fight (`phase: 'playing'` + `openWorldFight.bossEncounter`) or a turn-based island fight (`phase: 'combat'` + `combat.bossEncounter`). Bosses never run on ship-deck boarding or in the PvP arena.
2. **Preserve C1-2 completely.** All eight fighting-style kits, J/K/L/I slots, class resources, Burst (`I`), melee strike geometry, Free Aim / Target Lock, Team Combo, and the `setCombatMode` handoff through `modeHandoff.ts` behave exactly as today. Boss rules extend these systems; they never replace a style's kit.
3. **Align with C1-1.** Every boss entry and exit goes through the existing transition paths and keeps the coordinator's cleanup: input flush, sim transient reset, exclusive-blob invariants. The Ultimate cutscene is not a mode change, but its exit must meet the same cleanup standard.
4. **Backwards-compatible saves.** Do not add required fields to `PersistedSaveData`, do not change `SAVE_STORAGE_KEY`, and never serialize a live boss fight, Ultimate Meter, stagger, or cutscene. Saves written before this change load without error.
5. **No regressions** to naval, open-sea naval, boarding, escape, story, exploration, trash combat, or the PvP arena. `F` stays interact outside boss fights. Space still toggles glide outside boss fights. `R` stays the naval aim hold while sailing.
6. **Ultimate never replaces Burst.** `I` remains the style Burst. The Ultimate is a separate, fight-local meter on `F`.
7. **Mesh and hit test must agree.** Cone mesh arc equals `2 * halfAngle`. Wave is annular with a safe hollow center, never a solid disk.
8. TypeScript compiles cleanly and all existing tests pass.

## INTEGRATION WITH C1-1

- **If `src/game/modeTransition.ts` exists (true on current `main`):** treat the boss overlay as a subtype of `open_world_combat` / `turn_based_combat`. Optionally add `'boss_fight'` as a derived logical label in `deriveLogicalMode` when the active combat blob has `bossEncounter`; if you add it, give it exactly the same allowed edges as its underlying combat mode so no existing transition changes. Add boss invariants to `assertModeInvariants`: if `bossEncounter` is present, exactly one of `openWorldFight` / `combat` is non-null and `navalBattle` / `escapeState` are null; `ultimateCutsceneActive` blocks other transitions. Boss entry through `startCombatEncounter`, `launchStoryBeatEncounter`, and `spawnBossVariationTest` already routes through `transitionToMode`; attach the overlay inside those paths. Boss teardown on victory, defeat, flee, load, quit to title, and fresh voyage must clear the overlay with the fight blob.
- **If `src/game/modeTransition.ts` does not exist on the branch you start from:** do not build the coordinator as part of this task. Attach and clear the overlay in the existing store actions, call `inputController.clearHeld()` (or `flushForTransition()` if present) on boss entry, cutscene exit, and boss exit, and keep the same invariants as assertions in tests. Keep the overlay self-contained so it slots into the coordinator later.

## DATA CONTRACT AND VANE TITAN BLUEPRINT

Add to `src/game/bossEncounter.ts` the spec types from `docs/product/specs/boss-encounter-mode.md` section 3.5: `TelegraphSpec`, `BossPhaseSpec`, `BossArenaSpec`, `StaggerBreakSpec`, `BossCadenceSpec`, `BossDodgeCadenceSpec`, `BossAerialKitSpec`, `BossUltimateMeterSpec`, `BossEncounterSpec`, plus the runtime `BossEncounterRuntime` from section 2.1 (`specId`, `encounterId`, `phaseIndex`, `staggerGauge`, `staggerMax`, `breakWindowRemaining`, `ultimateMeter`, `ultimateReady`, `ultimateCutsceneActive`, `arena`, `activeTelegraph`, `invulnRemaining`, `entrySource: 'story' | 'exploration' | 'lab'`, `rivalCrewId?`, `preUltCamera?`).

**Vane Titan (canonical):** Commander Vane, Iron-Coat Sea-Gate Titan, island `bastion-shoal`, `maxHp 145`, body scale 1.48, hurtbox radius 0.85.

| Phase | Enter at HP | Name | Move speed | Windup mult | Attack pattern |
| --- | --- | --- | --- | --- | --- |
| 1 | 100% | Iron Wall | x1.0 | x1.0 | Anchor Cleave (ring) weight 3, Citadel Sweep (cone) weight 1 |
| 2 | <= 70% | Sea-Gate Overdrive | x1.24 | x0.85 | Citadel Sweep weight 3, Shock Band (wave) weight 2, Anchor Cleave weight 1 |
| 3 | <= 35% | Citadel Collapse | x1.35 | x0.75 | Strict rotation ring, cone, wave |

Phase entry guards: on a threshold cross, set boss `invulnRemaining = 1.2 s` (0 for Phase 1), **cancel the active telegraph without damage**, reset the chain counter, set attack cooldown to a 1.0 s intro delay, snap the boss toward arena center if it is outside the soft tether, play the phase shout and a camera push-in of at most 0.8 s, and never refill player resources. Stagger carries across phases; an active break window ends on transition. If damage crosses two thresholds at once, advance to the lowest matching phase.

**Telegraphs (Phase 1 baseline, Balanced feel):**

| Id | Style | Radius | Timing windup / active / recovery | Damage seed | Counterplay |
| --- | --- | --- | --- | --- | --- |
| `anchor_cleave` | ring | 5.8 | 1.10 / 0.20 / 0.70 s | 18 | Dodge through the slam, leave the radius, or jump clear |
| `citadel_sweep` | cone, halfAngle `Math.PI * 0.34` | 7.2 | 0.95 / 0.25 / 0.65 s | 16 | Sidestep out of the sector, or high double jump |
| `shock_band` | wave, bandWidth 0.9 | 12 | 1.25 / 0.35 / 0.75 s | 14 | Step inward into the hollow, i-frame through the rim, or jump the rim |

Phase 2 and 3 multiply telegraph radius by 1.2 (existing behavior). Phase 3 multiplies telegraph damage by 1.25. Phase multipliers apply to windup only. Divide windups by the feel preset's `telegraphSpeedMult`; `anime_brawl` may shorten boss windups by at most 15% and must never remove recovery punish windows.

**Arena (Vane defaults):** soft tether 22 m (outside: move speed x0.55, inward camera bias, HUD "Return to the arena"), hard ring 28 m (invisible wall, slide along it), boss leash 14 m from center. Lab and story share one arena helper.

**Stagger / Break (Vane):** `staggerMax 100`, break 3.5 s in open-world, 1 boss turn in turn-based, damage x1.75 during break, effective boss defense -4 during break. Gains: basic hit +4, signature +6, primer apply +8, detonator payoff +18, perfect dodge +5, Riposte during recovery +12, Brace absorb +4. No stagger builds while the boss is invulnerable or while broken (gauge locked at 0 until break ends). Opening a break cancels the active telegraph safely, pauses boss AI, gives +15 Ultimate, and shows a teal/white break flash.

**Redwake Duelist and Marrow Bulwark (same contract, mapped, no new attack content this cycle):** Redwake: 2 phases (cone-weighted Twin Ember Cross, then Cinder Vortex wave + cone at 50%), hard radius 24, `staggerMax 85`, break 3.0 s, faster tells, max chain 3 with forced idle, tighter cone, `rivalCrewId: 'crimson-wake'`. Marrow: 2 phases (ring Iron Bulwark Slam, then wave Harbor Chain Tremor at 50%), soft tether 24 / hard 30, `staggerMax 120`, break 4.0 s, slower tells, max chain 2, longer forced idle. Both reuse the same runtime, telegraph resolver, stagger system, aerial kit, and Ultimate pipeline.

## DARK SOULS CADENCE

- Every boss attack runs **windup** (decal visible, body anticipation, no damage), **active** (short damage frames), **recovery** (boss vulnerable). Keep this grammar and show it: windup danger red `#ff3b30` (aura color from Phase 2), active flash `#ff8533`, decal fades in recovery.
- **Recovery turn-rate slowdown:** during recovery the boss turns at `x0.4` (`punishRecoveryTurnRateMult`), making the punish window readable without a modal.
- Chain limits: at least 0.35 s idle between telegraphs; at most 2 chained telegraphs, then a forced idle of at least 0.9 s (Redwake may chain 3).
- Hyper-armor: the boss ignores flinch from non-break hits during windup and active.
- **Player dodge in boss fights:** i-frames `clamp(max(0.28, profile.iframeSeconds), 0.28, 0.42)`; dodge recovery 0.22 s after the dash, during which grounded move speed is x0.45 and no second ground dodge is allowed; stamina cost 12 from `simWorld.staminaLive` on top of the dodge charge; if stamina is below cost, no dodge; dodge charges recharge x1.15 slower than in trash fights; directional input sets the dash vector, and with no direction while locked on, dodge away from the boss.
- **Teach toast (default):** on the first boss encounter entry of a session, show one `pushToast` such as "Boss fight: dodge through the flash, then strike while it recovers. Each dodge costs stamina." Show it once per session, not on every entry.
- **Perfect dodge:** i-frames overlap the telegraph's active segment while inside it. Reward +5 stagger and +8 Ultimate once per telegraph, plus a brief slow-mo of at most 0.12 s on the player only.
- **Hit by a telegraph:** normal damage, 0.35 s player hit-stun, cancel any flip.

## BOSS AUTO-LOCK AND FREE AIM

- On every boss entry (story, exploration, lab): `lockOnEnabled = true`, `lockedTargetId` = the boss enemy id, camera lerps to boss framing within 0.45 s.
- `R` on foot toggles lock off into Free Aim: orbit allowed, HUD shows "Lock: Off", camera keeps boss-framing distance but does not force yaw; soft magnetic assist of at most 18 degrees only while a telegraph is in windup. Pressing `R` again snaps lock back to the boss if it is alive. `Q`/`E` cycle targets with the boss first while locked, and rotate the camera while unlocked (existing C1-2 behavior).
- Crew swap keeps the lock flag and target.
- Framing: camera distance `clamp(baseZoom + bossScaleBonus, 10, 22)` with Titan `bossScaleBonus` about 4; look at the midpoint of player and boss with a slight player bias; keep the Titan's torso and the player on screen. In the air, hold the lock look-at, damp pitch, never lose lock because of a flip, and allow a FOV punch of at most 4 degrees on a flip peak recovering in 0.2 s. Turn-based boss camera sits 2.5 higher than a normal island arena and centers on the arena center; lock maps to `selectedTargetId = boss`.

## AERIAL MOBILITY (BOSS OVERLAY ONLY)

| Move | Input | Rules |
| --- | --- | --- |
| Jump | `Space` | Existing jump impulse (9.2) |
| Double jump | `Space` again while airborne, once per flight | Second impulse x0.85; resets on landing. Inside boss fights this replaces the airborne glide toggle; outside boss fights glide is unchanged |
| Mid-air dash | `U` / `ControlLeft` while airborne after a single jump | One per flight; costs one dodge charge + 8 stamina; dash speed about 0.85 of ground dash; **i-frames 0.20 s**; hover (gravity x0.35) for 0.15 s |
| Acrobatic flip | Grounded: `Space` + dodge together. Airborne: dodge after the double jump | Longer i-frame core **0.32 s**, upward arc over low ring edges, recovery 0.28 s on landing; costs a dodge charge and stamina like the move it replaces |

Do not bind dodge or flip to `Shift`: `Shift` is sprint on foot.

Aerial clears at telegraph resolve: ring misses if player Y > boss Y + 1.35; wave (ground band) misses if player Y > 1.15; cone hits airborne players unless player Y > boss Y + 2.4. Landing inside a ring or on the wave rim during active frames still hits. No third air dodge. Hitting the hard arena wall mid-dash slides along it and does not end i-frames early. Crew swap in mid-air forces a landing, refunds nothing, and keeps the Ultimate Meter. The aerial kit is open-world only; turn-based uses movement range.

## TELEGRAPH GEOMETRY

- **Ring:** disk `dist <= radius` on the ground, with the airborne clear above.
- **Cone:** `dist <= radius` and `abs(angleDelta) <= halfAngle`, `halfAngle = Math.PI * 0.34` (about 61 degrees each side, about 122 degrees full). Change `BossTelegraphMesh` so its cone arc is `2 * halfAngle` taken from the same constant the hit test uses. Note: the spec text once describes this half-angle as "about 39 degrees"; that is an arithmetic slip. `Math.PI * 0.34` radians is about 61 degrees, and the prototype uses it that way. Keep `Math.PI * 0.34`.
- **Wave:** annular band. With progress 0 to 1 across the active segment, `outer = radius * progress`, `inner = max(0, outer - bandWidth)`, hit when `inner <= dist <= outer`. The hollow center is safe, so stepping inward toward the boss is the intended answer. Replace the current disk-like wave test (`dist <= radius * 1.15`).
- Extend the hit test to accept player height and boss height (optional parameters keep existing callers valid) and use one shared function for both the damage check and any debug drawing.
- Colors: break window teal/white on the boss silhouette.

## ULTIMATE METER AND CUTSCENE ATTACKS

- One **fight-local** meter, 0-100, shared by the party, separate from class resources. It starts at 0 on boss entry, does not decay, and clears when the fight ends, on flee, defeat, retry, load, or quit.
- Build: perfect dodge +8, landed basic hit +3, landed signature +6, detonator payoff +10, primer apply on boss +4, stagger break opened +15. Taking damage and phase transitions give nothing.
- **Binding: `F`** (not `I`). Add `ultimateJustPressed` for `KeyF`. Inside an active boss fight, `F` triggers the Ultimate when the meter is 100; `F` does not interact there. Outside boss fights, `F` stays interact. Add a touch/HUD Ultimate button.
- Trigger guards: meter >= 100, no cutscene already running, boss not in phase-transition invulnerability, player not in hit-stun, fight not won or lost. Cancel any active charge first with `cancelOpenWorldCharge` (standard 50% refund).
- Cutscene sequence: snapshot `preUltCamera` (lock flag, locked target, camera yaw/pitch/zoom) and the pre-cutscene boss timers, break remaining, telegraph, and player position; set `ultimateCutsceneActive`; pause boss AI, telegraph segment clock, cooldowns, status ticks, and fight timers; make player and boss invulnerable for the sequence; play the active fighter's style cutscene (2.8-4.2 s); apply the **guaranteed hit** at about 55% of the clip (skip the miss roll, pierce the cutscene invulnerability for this one resolve, apply break multiplier if broken); add style stagger unless broken; set meter to 0.
- **Exit cleanup (must always run, including if the boss dies to the Ultimate or the fight ends mid-clip):** clear `ultimateCutsceneActive`, unpause timers, restore the paused telegraph if it still exists, clear the player's cutscene invulnerability, restore the boss invulnerability to its pre-cutscene value only, snap the player back to the pre-cutscene XZ if the cinematic moved them, restore `preUltCamera`, re-lock the boss if it was locked and is alive (clear lock if it died), call `inputController.flushForTransition()`, and assert mode invariants. Cutscene invulnerability must never stick. While the cutscene runs, block mode toggles, flee, crew swap, and pause.
- Turn-based: the Ultimate is an Action available only at 100, auto-targets the boss, plays a short letterboxed version of the same clip, hits guaranteed, spends the Action, and returns to the same turn.

| Fighting style | Cutscene | Damage | Extra effect |
| --- | --- | --- | --- |
| Gale Oathblade | Crew forms a wind-cross; captain oath-smite from above | `4d8+8` | Allies within 8 m gain `bolstered` 4 s / 1 turn; +12 stagger |
| Twin-Tide Bladesman | Dual-saber orbit, crest thrust | `5d8+6` | Apply `bleeding`; +20 stagger during break |
| Weather Mage | Sky opens; lightning pillar on boss | `4d6+10` | Apply `primed`; small storm zone 3 s |
| Hearth Striker | Flip-kick banquet slam | `4d8+7` | Apply `burning`; self Heat +20 |
| Keel Bulwark | Barricade catapult / hull-breaker shoulder | `3d10+8` | Defense shred -4 for 5 s / 1 turn; +15 stagger |
| Tide Mender | Surgical flash-step; pressure-point cascade | `3d6+6` | Party heal 14 split; cleanse one DoT on all |
| Crow's Nest Marksman | Crow's-nest freeze-frame; gilded piercer | `5d8+5` | Auto-crit presentation; apply `marked` |
| Shanty Weaver | Crescendo stage lights; sonic chorus | `3d8+6` | All allies `resonating` + `bolstered` 4 s / 1 turn; +8 stagger |

The style comes from the active fighter's `fightingStyle` via `resolveFightingStyle`. Skip is off for story bosses. Damage numbers pop on the impact frame. After exit, the Ultimate bar reads empty.

## DUAL-MODE PARITY AND HANDOFF

All eight styles keep their C1-2 jobs against the boss (spec section 4.1-4.4): primer to detonator chains keep the 4.0 s open-world lockout and once-per-round turn-based rule; melee reach against the boss adds the boss hurtbox radius (about 0.85 Titan, 0.70 Duelist, 0.80 Bulwark) without changing reach against normal enemies; Free Aim cone/beam tests use a boss capsule of about `0.9 * bodyScale`.

Extend `modeHandoff.ts` additively so a mid-fight `setCombatMode` preserves, in both directions: boss HP, `phaseIndex` (widen `bossPhase` to `1 | 2 | 3`), stagger gauge, break remaining (seconds to turns through `MODE_HANDOFF_SECONDS_PER_TURN`), Ultimate Meter and ready flag, telegraph cooldown intent, arena center and radii, `isBoss`, `bossArchetype`, aura colors, and lock preference (locked maps to turn-based `selectedTargetId = boss`). Cancel an active telegraph safely on convert and restore the cooldown intent so the boss does not instantly recast. Force the player to land and clear aerial flags before converting. **Refuse the handoff while `ultimateCutsceneActive`.** A round trip that drops `isBoss`, resets the phase or stagger, or zeroes a non-zero Ultimate Meter is a release blocker. Boarding still refuses the open-world handoff.

Turn-based boss expression: boss telegraphs are placed on its turn as ring/cone/wave zones the party steps out of on their movement; break lasts 1 boss turn with the damage multiplier; phase thresholds match open-world.

## POST-FIGHT HANDOFFS

1. **Victory, story entry:** tear down the overlay and fight through the existing victory path, call `applyStoryCombatOutcome(encounterId, 'won')`, and open the story beat modal as today. If Escape also applies, sequence **modal confirm, then Escape evaluation**; never start Escape underneath a blocking modal.
2. **Rewards:** keep existing XP, gold, bounty, loot, `progressQuestObjective('combat', encounterId)`, `changeIslandControl` when `victoryControlShift` is set, toast, and `soundFx.playVictory()`.
3. **Rival hook:** when the boss spec has `rivalCrewId`, record a `RivalBossOutcomeEvent` with `resolution: 'deferred'`. Do not build destroy/recruit UI or world-state changes this cycle.
4. **Escape the Island:** keep `evaluateEscapeTrigger({ afterBossVictory: true })` and reason `'post-boss-pursuit'`. Lab victories (`entrySource === 'lab'`, from `spawnBossVariationTest`) skip Escape.
5. **Defeat:** existing recovery, story outcome `lost` for story entries, no Escape. **Flee:** existing flee outcome, encounter stays re-triggerable, no Escape; blocked during a cutscene. **Retry** (story defeat): restart Phase 1 with boss HP, phase, stagger, and Ultimate reset, auto-lock re-enabled, and party HP retained.

## IMPLEMENTATION ORDER (INVARIANT TESTS FIRST)

1. Create `src/game/bossEncounter.ts` with types, Vane/Redwake/Marrow data, and pure geometry, cadence, stagger, aerial, and Ultimate functions ported from the prototype. No wiring yet.
2. **Write the invariant tests first** in `src/game/bossEncounter.test.ts`:
   - Lock restore: cutscene exit restores the pre-cutscene lock flag and re-locks the boss if alive; clears lock if the boss died.
   - Meter clear: meter and ready flag are 0/false after exit, and on fight end, flee, defeat, retry.
   - Telegraph cancel on phase change: crossing 70% or 35% removes the active telegraph without damaging the player, sets 1.2 s boss invulnerability, ends a break window, keeps stagger.
   - Cone parity: the mesh arc constant equals `2 * halfAngle`, and points just inside and just outside the half-angle resolve as the hit test says.
   - Annular wave: a point in the hollow center is safe; a point on the rim band is hit; airborne above 1.15 clears.
   - Cutscene exit: timers resume, the paused telegraph resumes, player invulnerability is 0, boss invulnerability equals its pre-cutscene value, input flush requested, guaranteed damage applied exactly once, exit is idempotent if called twice, and cleanup still runs when the Ultimate kills the boss.
   - Phases 1-3 thresholds, chain limits, dodge stamina/recovery gate, aerial clear heights, auto-lock and snap-back.
3. Wire open-world runtime: overlay attach on boss entry, auto-lock, arena clamp, segmented telegraphs, cadence, phases, stagger, mesh fixes.
4. Dodge cadence, teach toast, aerial kit, camera framing.
5. Ultimate Meter, `F` routing, cutscene pipeline for all eight styles, HUD bars.
6. `modeHandoff.ts` carry-over and turn-based boss expression, HUD in `CombatHud.tsx`.
7. Post-fight sequencing, lab Escape skip, deferred rival hook.
8. Full verification and manual checklist.

## VERIFICATION

Run `npx tsc --noEmit` and `bun test src/game` (or `npx tsx --test src/game/*.test.ts`). All 90 existing tests must still pass, plus the new boss tests.

Automated
- [ ] Invariant tests from step 2 pass.
- [ ] OW to TB to OW mid-Phase-2 boss fight preserves boss HP, phase index, stagger, Ultimate Meter, boss identity, and lock preference; handoff refused during a cutscene.
- [ ] Existing C1-2 handoff, fighting-style, mode-transition, escape, naval, and PvP tests pass unchanged.
- [ ] A save written before this change loads and re-saves without error and contains no boss runtime.

Manual playtest. Production is accepted only if it matches the prototype's feel criteria **1, 2, 3, and 7** below; criteria 4, 5, 6, and 8 must also be checked.
- [ ] (Gate, criterion 1) A new player can perfect-dodge all three telegraph styles at least once after one death and can name the punish window.
- [ ] (Gate, criterion 2) Cone decal edges match damage edges within about 5 degrees.
- [ ] (Gate, criterion 3) The wave is survivable by stepping inward or jumping/dashing over the rim; standing on the rim fails.
- [ ] (Gate, criterion 7) Ultimate at 100 plays the cutscene, deals guaranteed damage, and returns to live battle with lock-on restored, no stuck invulnerability, no held-key phantom attack, and no frozen boss AI.
- [ ] (Criterion 4) Double jump, mid-air dash, and flip feel responsive; camera stays stable; lock survives flips.
- [ ] (Criterion 5) Encounter starts auto-locked; `R` enables Free Aim; `R` again snaps back to the boss.
- [ ] (Criterion 6) Camera keeps Titan torso and player on screen at the soft tether edge.
- [ ] (Criterion 8) Dodge spam feels worse than patterned dodges; the teach toast appears once.
- [ ] Lab Vane: auto-locked entry, phases 1 to 3 at 70% and 35%, break window, Ultimate with each of the eight styles, kill, no Escape from lab.
- [ ] Story: Bastion commander victory on a non-allied island shows rewards and story modal, then Escape pursuit after modal confirm.
- [ ] Toggle to turn-based mid-fight and back; boss state preserved.
- [ ] `F` still interacts outside boss fights; Space still glides outside boss fights; no console errors.

## DEFAULTS FOR JAH TO CONFIRM

1. Ultimate on `F`; inside boss fights `F` does not interact.
2. Cone half-angle stays `Math.PI * 0.34` (about 61 degrees each side); only the mesh is corrected to match.
3. Teach toast once per session on first boss entry.
4. Airborne Space inside boss fights is double jump instead of glide.
5. Lab boss victories skip Escape; story victories sequence modal then Escape.
6. Retry retains party HP.
7. Rival destroy-or-recruit stays `deferred`.
8. Vane keeps `BOSS_ARCHETYPES` stats (defense 15, strength 18, speed 12), not the prototype's placeholder stats.

## DELIVERABLE

Implement in the order above, keeping each step buildable. When finished, summarize which files changed, how you integrated with the C1-1 coordinator, any place you deviated from this prompt and why, and anything you could not verify.

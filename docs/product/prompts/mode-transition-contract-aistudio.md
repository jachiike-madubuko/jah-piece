# Google AI Studio Prompt: Mode-Transition Audit and Contract (Cycle 2, C1-1)

**How to use:** paste everything below the line into Google AI Studio with the current `main` branch of `jachiike-madubuko/jah-piece` loaded as project context. Source of truth for the audit and target contract: `docs/product/specs/mode-transition-contract.md`. Issue: #6.

---

## ROLE AND GOAL

You are implementing an architecture fix in Jah-Piece (Azure Horizon: Grand Sea Chronicles), a 3D React 19 + Three.js (React Three Fiber) + Zustand web game set in the One Piece world, with D&D-style tactical combat, Black Flag-style ship and naval combat, and story arcs that move the player between island exploration, naval play, boss fights, and island escapes.

**Goal:** make every mode switch clean. Today each mode change is its own Zustand action with partial cleanup, so an old mode can stay alive behind the next one, two modes can overlap, a loaded save can inherit a fight from before the load, held keys can fire in the wrong mode, and a fresh voyage can keep the old sea's wanted level and enemy fleet. Introduce **one transition coordinator** that every mode change goes through. On each transition it checks that the change is legal, shuts the old mode down completely, clears held and buffered input, and carries over only the state that should survive (party HP, class resources, positions, ship, story progress, wanted level, combat-mode preference, active crew member).

Read these first, in this order:
1. `docs/product/specs/mode-transition-contract.md` (full audit F1-F12, state machine, allowed-transition matrix, payload contract, cleanup guarantees, phased plan, verification matrix V1-V10)
2. `docs/product/specs/crew-class-fighting-styles.md` sections 3.4-3.5 and 3.9 (combat handoff parity that must not regress)
3. `src/game/store.ts` (all transition actions, save/load), `src/game/modeHandoff.ts`, `src/game/input.ts`, `src/game/simState.ts`
4. `src/App.tsx`, `src/scene/OceanWorld.tsx`, `src/components/PauseModal.tsx`, `src/components/GameHud.tsx`, `src/components/TitleOverlay.tsx`, `src/components/ManagementDrawers.tsx`
5. `src/game/escapeEngine.ts`, `src/game/navalEngine.ts`, `src/game/openSeaNavalEngine.ts`, `src/game/combatEngine.ts`, `src/game/openWorldCombat.ts` (read to understand state shapes; change only if strictly needed)

## VERIFIED CURRENT STATE ON `main`

These facts were checked against `main` at `b0985c2` (the merge of the C1-1 spec). Line numbers are approximate; trust symbol names.

**Modes as implemented**
- `AppPhase` in `src/game/store.ts` (~178): `'title' | 'playing' | 'paused' | 'combat' | 'naval' | 'escape' | 'gameover'`. Nothing ever assigns `'gameover'`.
- `CombatMode` (~179): `'open-world' | 'turn-based'` (player preference).
- Mode blobs on the store (~347-351): `combat: CombatState | null`, `navalBattle: NavalBattleState | null`, `openSeaNaval: OpenSeaNavalState` (always present, initialized with `createInitialOpenSeaNavalState()` from `openSeaNavalEngine.ts`), `openWorldFight: OpenWorldFightState | null`, `escapeState: EscapeState | null`.
- Sailing vs on foot is `isSailing` plus `simWorld.playerMode` (`MovementMode` in `simState.ts`: walk, run, jump, climb, glide, swim, sail). Open-sea naval combat runs inside `playing` via `openSeaNaval.inCombat`.
- Nested modes that are legitimate: ship-deck boarding (`phase: 'combat'`, `combat.arenaKind === 'ship-deck'`) runs on top of either the dedicated naval battle (`navalBattle` kept, returns to `phase: 'naval'`) or open-sea combat (`combat.boardingMeta.openSeaVesselId` set, returns to sailing `playing`). Escape arena combat (`launchEscapeArenaBattle`) runs on top of `escapeState` and returns to `escape`.
- `src/scene/OceanWorld.tsx` gates simulation and layers by phase: input is sampled with `inputController.sampleAndConsume(dt)` only in the `naval` branch (~1360) and the `playing` branch (~1441). During `title`, `paused`, `combat`, and `escape` the scene does not consume input edges.

**Where `setPhase` is called from UI:** `src/App.tsx` (~48-50, Escape key toggles `playing` and `paused` only), `src/components/PauseModal.tsx` (~79, ~88 resume with `setPhase('playing')`; ~103 quit with `setPhase('title')`), `src/components/GameHud.tsx` (~708, ~754 pause buttons).

**The 12 audit findings and how they show up in code**

| ID | Sev | Problem | Evidence on `main` |
| --- | --- | --- | --- |
| F1 | S0 | `setPhase` changes phase with zero cleanup, so pause, resume, and quit to title leave live mode blobs behind. `startGame` also just sets `phase: 'playing'`. | `setPhase` (~787-792) only writes `document.body.dataset.state` and `set({ phase })` |
| F2 | S0 | Load restores voyage data into `phase: 'playing'` and clears only `openWorldFight`. `combat`, `navalBattle`, `escapeState`, and `openSeaNaval` are not touched. | `loadGame` (~3962-4027), `loadFromCloudSlot` (~4283-4353); `PersistedSaveData` (~261-284) stores no phase or mode blobs |
| F3 | S1 | Modes are not mutually exclusive. `startIslandEscape` clears OW/TB combat but not `navalBattle` or `isSailing`. `startNavalBattle` clears OW/TB but not `escapeState`. `boardOpenSeaVessel` does not clear a stale legacy `navalBattle`. | `startIslandEscape` (~3508-3535), `startNavalBattle` (~4981-5034), `boardOpenSeaVessel` (~5602-5701, `set` at ~5689) |
| F4 | S1 | Held keys and `justPressed` edges survive mode changes. `inputController.clearHeld()` already clears held keys, `justPressed`, virtual stick axes, pointer drag, right mouse, and pending canvas click, but is only called on blur/visibility change. `triggerAction` (mobile HUD buttons) also adds edges. | `src/game/input.ts` `clearHeld` (~94-101), `triggerAction` (~106) |
| F5 | S1 | `resetNewVoyage` rebuilds `simWorld` and clears `combat`, `navalBattle`, `openWorldFight`, `escapeState`, but not `openSeaNaval` (wanted tier, vessels, fleet, ammo, pending settlement). | `resetNewVoyage` (~4030-4073) |
| F6 | S2 | Remaining OW/TB handoff gaps: boss fields (`isBoss`, `bossPhase`, telegraphs) drop on round trip; initiative re-rolls; dodge charges refill; OW primers and enemy attack timers reset; OW to TB hardcodes `arenaKind: 'island'`. | `setCombatMode` (~1071-1203), `modeHandoff.ts` |
| F7 | S2 | `openWorldFlee` only nulls the fight and lock-on. No story writeback, no encounter marking, no reposition. | `openWorldFlee` (~2866-2868) |
| F8 | S2 | Two naval systems (seamless `openSeaNaval` and dedicated `phase: 'naval'`) with no campaign-canonical policy; some boarding return paths go back to `phase: 'naval'`. | `spawnNearbyOpenSeaSquadron` (~5485), `finishNavalBattleAndReturn` (~5160), `retreatFromBoarding` (~3154) |
| F9 | S2 | Escape entry does not force `isSailing: false` / on-foot locomotion. | `startIslandEscape` |
| F10 | S3 | `'gameover'` phase is unused. | only in the `AppPhase` type |
| F11 | S3 | Overlays are always mounted and self-gate; some intervals keep ticking while hidden. | `App.tsx` overlay list |
| F12 | S3 | No automated tests for transition exclusivity or `modeHandoff` store wiring. | `rules.test.ts`, `fightingStyles.test.ts`, `openSeaNaval.test.ts` |

**Save key:** `SAVE_STORAGE_KEY = 'azure_horizon_pirate_rpg_save_v1'`. Keep it.

**Tests:** the existing suite is `node:test`. It runs with `bun test src/game` or `npx tsx --test src/game/*.test.ts` (60 tests pass on `main`). Plain `node --test src/game/*.test.ts` fails on this repo because of extensionless TypeScript imports, so do not rely on it. Type check with `npx tsc --noEmit` (same as `npm run lint`).

## FILES YOU MAY TOUCH

Existing (verified present on `main`):
- `src/game/store.ts`: add `transitionToMode`; route `setPhase`, `startGame`, pause/resume/quit, `startCombatEncounter`, `setCombatMode`, `toggleCombatMode`, `openWorldFlee`, `startIslandEscape`, `retryIslandEscape`, `launchEscapeArenaBattle`, `breakoutFromEscapeArena`, `finishEscapeSequence`, `startNavalBattle`, `boardEnemyShip`, `boardOpenSeaVessel`, `retreatFromBoarding`, `combatCloseAndApplyResult`, `finishNavalBattleAndReturn`, `spawnNearbyOpenSeaSquadron`, `loadGame`, `loadFromCloudSlot`, `resetNewVoyage` through the coordinator.
- `src/game/input.ts`: add an explicit transition flush (may reuse `clearHeld`).
- `src/game/simState.ts`: add a small `resetTransientCombatSim()` helper for dodge dash, free-aim point, hovered preview slot, and camera shake.
- `src/App.tsx`: Escape-key pause/resume goes through coordinator actions.
- `src/components/PauseModal.tsx`, `src/components/GameHud.tsx`: pause, resume, and quit-to-title buttons go through coordinator actions (no behavior change beyond cleanup).
- `src/scene/OceanWorld.tsx`: only if needed so a mode cannot act on stale input in the first frame after a transition.
- `src/game/modeHandoff.ts`: only additive changes (for example carrying boss fields) and only if they do not change existing results.
- `src/game/rules.test.ts` and/or a new `src/game/modeTransition.test.ts`.

New file to create:
- `src/game/modeTransition.ts`: pure module with logical mode derivation, the guard matrix, payload snapshot helpers, exit-cleanup plans, and invariant checks. No Zustand import required.

Do NOT edit: `src/data/*.json` content, class kits, melee geometry (`meleeStrike.ts`), naval/escape/story balance and rules, `server/`, `functions/`, `drizzle/`, `prototypes/`, `docs/`.

## NON-NEGOTIABLE CONSTRAINTS

1. **Preserve C1-2 completely.** All eight fighting-style kits, class resources, melee strike geometry, Free Aim / Target Lock, charge bars, Team Combo rules, and the `setCombatMode` handoff through `modeHandoff.ts` (`convertOpenWorldFightToTurnBased`, `convertTurnBasedToOpenWorldFight`, `MODE_HANDOFF_SECONDS_PER_TURN = 4.0`) must behave exactly as today. The coordinator calls `modeHandoff.ts`; it never restarts an encounter cold.
2. **Backwards-compatible saves.** Existing local and cloud saves must load. Do not add required fields to `PersistedSaveData`, do not change `SAVE_STORAGE_KEY`, and do not start serializing live fights, naval battles, or escapes. Keep the `fightingStyle` hydration on load.
3. **Zero gameplay regressions** to naval, open-sea naval, boarding, escape, story, exploration, and combat. Outcomes, rewards, defeat recovery locations, toasts, and controls stay the same except for the specific bug fixes listed below.
4. **Boarding stays turn-based ship-deck.** `setCombatMode('open-world')` during boarding must keep refusing with its toast.
5. **Do not decide C1-4.** Keep both naval paths working; just make them exclusive with everything else.
6. **No new `phase: 'boss'`** and no new game-over flow.
7. **No prototype slice.** This is plumbing; do not change control feel.
8. TypeScript compiles cleanly and all existing tests pass.

## IMPLEMENTATION BLUEPRINT

### 1. `src/game/modeTransition.ts` (pure contract module)

Define logical modes on top of the real `AppPhase` plus flags:

~~~ts
export type GameMode =
  | 'title' | 'paused'
  | 'exploration' | 'sailing' | 'swimming'
  | 'open_sea_naval' | 'dedicated_naval'
  | 'open_world_combat' | 'turn_based_combat' | 'boarding'
  | 'escape' | 'escape_arena';

// Minimal read-only view of the store + sim needed to classify the current mode.
export interface ModeSnapshot {
  phase: AppPhase;
  isSailing: boolean;
  playerMode: MovementMode;
  openWorldFight: unknown | null;
  combat: { arenaKind?: 'island' | 'ship-deck'; boardingMeta?: { openSeaVesselId?: string } } | null;
  navalBattle: unknown | null;
  escapeState: unknown | null;
  openSeaInCombat: boolean;
}

export function deriveLogicalMode(s: ModeSnapshot): GameMode;
export function checkTransitionAllowed(from: GameMode, to: GameMode, reason: TransitionReason): TransitionGuardResult;
export function planExitCleanup(from: GameMode, to: GameMode, reason: TransitionReason): ModeExitCleanup;
export function assertModeInvariants(s: ModeSnapshot): { ok: boolean; violations: string[] };
~~~

**Invariant rules** (encode the nesting exceptions explicitly):
1. At most one of `openWorldFight`, `combat`, `navalBattle`, `escapeState` is non-null, **except** these two legal nestings:
   - `combat` (ship-deck) together with `navalBattle` while boarding from the dedicated naval battle.
   - `combat` together with `escapeState` while an escape arena battle is running.
   - Open-sea boarding keeps `openSeaNaval` (always present) and needs no `navalBattle`.
2. `phase === 'combat'` implies `combat != null`; `phase === 'naval'` implies `navalBattle != null`; `phase === 'escape'` implies `escapeState != null`.
3. `openWorldFight != null` implies `phase === 'playing'` or `phase === 'paused'` (paused keeps the fight frozen on purpose).
4. `phase === 'title'` implies every exclusive blob is null and `openSeaNaval.inCombat` is false.
5. After a load or a fresh voyage: `phase === 'playing'`, every exclusive blob is null, `openSeaNaval` equals a fresh `createInitialOpenSeaNavalState()` (or the documented persisted lite slice, see section 6), and input is flushed.
6. Boarding never hands off to open-world combat.
7. `phase !== 'gameover'`. Keep the enum value for now (removing it is optional and must not break CSS or type checks), but assert nothing sets it.

**Guard matrix:** implement the allowed-transition matrix from spec section 3.2. Hard blocks: boarding to open-world handoff; escape to or from dedicated naval without finishing one first; loading into anything other than exploration or sailing; any result that would violate the invariants. A blocked transition returns `ok: false` with a code, changes nothing, and may show a short toast. Pause and resume are always allowed from any in-game mode and never clear mode blobs.

### 2. Coordinator in `src/game/store.ts`

Add `transitionToMode(to, ctx, apply)` (internal is fine if the public actions keep their current signatures, which UI and tests call). Each transition runs, in order:

1. **Re-entrancy guard.** If a transition is already running, ignore the second request (covers key mashing the board key while escape is evaluating, or double combat-mode toggles).
2. **Derive** `from` with `deriveLogicalMode`.
3. **Guard** with `checkTransitionAllowed`. On failure, return without mutating.
4. **Snapshot** the preserved payload (section 4).
5. **Exit cleanup** from `planExitCleanup`: input flush when the input scheme changes or on pause, resume, quit, load, and fresh voyage; reset sim transients via `resetTransientCombatSim()`; null the leaving mode's exclusive blob unless the destination is a legal nesting or a pause; close `activeStoryBeatModalId` and `activePanel` where the destination is a different mode.
6. **Entry**: the existing action's own state creation (new fight, escape state, naval state, and so on), unchanged in content.
7. **Assert** invariants. In development and tests, log violations with `console.warn` and the from/to modes; do not crash production.

Make `setPhase` safe instead of raw. Keep its public signature because UI calls it, but implement it through the coordinator:
- `playing` to `paused`: keep all blobs; flush input.
- `paused` to `playing`: restore the same mode; flush input so buffered edges do not fire.
- any to `title`: clear `openWorldFight`, `combat`, `navalBattle`, `escapeState`, set `openSeaNaval.inCombat` false (keep sea voyage state otherwise), clear lock-on, close panels and story modal, flush input.
- `title` to `playing` (`startGame`): assert clean blobs; if stale blobs exist, clear them.
- Direct `setPhase('combat' | 'naval' | 'escape')` from outside the coordinator must not be possible in practice; if called, route it through the same cleanup or ignore it with a warning.

Update callers so pause, resume, and quit go through these safe paths: `App.tsx` Escape key, `PauseModal.tsx` resume and Return to Title, `GameHud.tsx` pause buttons.

### 3. Fix each finding

**F1 (S0) pause/title cleanup.** As in section 2. Pause and resume preserve the frozen mode but flush input. Quit to title fully tears down modes. Starting a game from title never inherits blobs.

**F2 (S0) load cleanup.** `loadGame` and `loadFromCloudSlot` must, after restoring voyage data, land in clean `playing` exploration or sailing derived from the saved `isSailing`: set `combat: null`, `navalBattle: null`, `escapeState: null`, `openWorldFight: null`, `openSeaNaval: createInitialOpenSeaNavalState()` (Option A, see section 6), clear lock-on (`lockOnEnabled`, `lockedTargetId`, `lockedTargetLabel`), close panels and story modal, reset sim transients, flush input, then assert invariants. Factor this into one shared helper used by both load paths so they cannot drift.

**F3 (S1) mutual exclusion.**
- `startIslandEscape`: also clear `navalBattle`; apply the F9 locomotion fix.
- `startNavalBattle`: also clear `escapeState`, or refuse if an escape is mid-run; follow the guard matrix and keep the choice consistent.
- `boardOpenSeaVessel`: clear any stale `navalBattle`.
- `spawnNearbyOpenSeaSquadron`: must not start while `navalBattle`, `escapeState`, or a non-boarding `combat` is active.
- `startCombatEncounter` and `launchStoryBeatEncounter`: refuse or first cleanly exit if `navalBattle` or `escapeState` is active.
- `spawnBossVariationTest`: same exclusion rules.

**F4 (S1) input flush.** Add `inputController.flushForTransition()` in `input.ts` (it can call `clearHeld()`, which already clears held keys, `justPressed`, virtual move axes, pointer drag, right mouse, and pending canvas click). Call it from the coordinator on every transition that changes the input scheme, and on pause, resume, quit to title, load, and fresh voyage. Because `triggerAction` can queue mobile button edges, the flush must clear those too. A key that is still physically held during the switch must not immediately re-register as a new press in the destination mode until the player releases and presses again (for example, suppress keys that were held at flush time until `keyup`).

**F5 (S1) fresh voyage.** `resetNewVoyage` sets `openSeaNaval: createInitialOpenSeaNavalState()`, flushes input, resets sim transients, and asserts invariants.

**F6 (S2) handoff gaps.** Keep current handoff behavior. If boss identity can be carried additively without changing existing converter outputs, add `isBoss` / `bossPhase` to the handoff so a boss round trip keeps its phase; otherwise leave it and report it as deferred to C1-5. Do not change initiative, dodge, or timer behavior in this cycle unless it is a preservation with no side effects; report what you did.

**F7 (S2) flee policy.** Keep the current flee outcome (fight cleared, lock cleared, HP as-is) but route it through the coordinator so it flushes input, resets sim transients, and asserts invariants. Do not add story writeback or mark encounters cleared; document the policy in a code comment: fleeing leaves the encounter re-triggerable.

**F8 (S2) dual naval.** No canonical decision. Enforce exclusion: dedicated naval and open-sea combat cannot both be active. Keep existing return paths.

**F9 (S2) escape locomotion.** On escape entry, make `isSailing`, `hudMode`, and `simWorld.playerMode` consistent with the escape scene. Escape finish already sets sailing on success and walking on capture; keep that.

**F10 (S3)** Leave `'gameover'` unused; invariant 7 covers it.

**F11 (S3)** Optional and low priority: skip hidden overlay intervals when cheap. Do not restructure overlay mounting.

**F12 (S3)** Add the tests in the checklist.

### 4. Preserved state payload contract

Snapshot on every story-critical transition (exploration, sailing, combat, escape, naval, boarding):

| Payload | Source on `main` | Rule |
| --- | --- | --- |
| Player transform | `simWorld.playerPos`, `simWorld.playerVel`, `simWorld.playerYaw`, `simWorld.playerMode` | Never reset unless the destination explicitly repositions (existing encounter snap, defeat recovery, escape finish) |
| Ship transform and hull | `simWorld.shipPos`, `simWorld.shipYaw`, `simWorld.shipHydro`, store `ship` (`ShipState`), `isSailing` | Preserve; escape and naval finish keep their existing placement rules |
| Party vitals | `db.crew[].stats` (hp, stamina), `role`, `fightingStyle` | Preserve across combat end, escape, boarding return, pause |
| Class resources, statuses, cooldowns | `openWorldFight.classResources`, fighter `statuses`, `cooldowns`, `combat` combatants, `modeHandoff.ts` | Preserve across OW/TB handoff exactly as C1-2 does; fight-local values drop only when a fight ends (existing behavior) |
| Active crew member | `activeCrewId` | Never reset by a transition except fresh voyage |
| Story and quest | `story` (`StorySaveState`), `activeStoryBeatModalId`, `currentIslandId`, `clearedEncounters` | Preserve; story modal closes on mode entry as today |
| Wanted and bounty | store `bounty`, `openSeaNaval.wanted` (tier) | Preserve within a voyage; reset only on fresh voyage (and load, Option A) |
| Combat preference and lock-on | `combatMode`, `lockOnEnabled`, `lockedTargetId`, `lockedTargetLabel` | Preference preserved; lock-on cleared when a fight ends or on load/title |
| Camera and input scheme | `simWorld.cameraYaw`, `cameraPitch`, `cameraZoom`, `cameraShake` | Camera framing stays scene-driven; flush input on scheme change |

The payload is a snapshot used for assertions and carry-over, not a new persisted format.

### 5. Cleanup guarantees (every mode exit)

1. Re-entrancy lock held for the duration of the transition.
2. Input flushed as described in F4.
3. No new global listeners per mode; App-lifetime listeners stay.
4. Mode HUD intervals stop because their state is cleared or they unmount (already true; keep it).
5. Sim transients reset: `dodgeDashTimer`, `freeAimWorldPos`, `hoveredPreviewSlot`, `cameraShake`. Voyage positions are not wiped.
6. The leaving mode's exclusive blob is nulled unless nesting or pause applies; invariants asserted.
7. Three.js layers keep using conditional mounts in `OceanWorld.tsx`; no new animation-frame leaks.
8. Entering the same mode twice is idempotent: no double state creation.

### 6. Save/load and sea-state policy

Use **Option A (minimal)** from spec section 4.4 unless Jah says otherwise: on load and fresh voyage, reset `openSeaNaval` with `createInitialOpenSeaNavalState()`. This matches today's full page reload, where sea wanted state is already lost because it is not in `PersistedSaveData`. Do not implement Option B (persisting a lite wanted/fleet slice) in this cycle. Saves written before this change must load without error.

## EDGE CASES TO HANDLE

- **Double triggers:** board key mashed while escape evaluates; combat mode toggled twice mid-charge; patrol spawn and manual naval start in the same frame. The second request no-ops or is blocked by the guard; state stays valid.
- **Pause mid-fight:** the fight stays frozen and intact; on resume no buffered attack, jump, dodge, or interact fires.
- **Quit to title mid-fight, mid-naval, or mid-escape, then start or load:** clean exploration or sailing, no leftover HUD or mode layer.
- **Load while in turn-based combat, dedicated naval, escape, or open-sea combat:** live encounter discarded; restored voyage in exploration or sailing per saved `isSailing`.
- **Defeat and retry:** escape capture recovers at Windward with escape cleared; escape retry does full exit cleanup and creates a fresh escape state; boarding defeat returns to its parent (dedicated naval or open-sea) with the existing hull penalty; OW defeat keeps existing recovery.
- **Boss to escape chain:** post-boss pursuit that starts an escape preserves party HP and island identity.
- **Nested returns:** boarding returns to dedicated naval (`phase: 'naval'`) or open-sea sailing exactly as today; escape arena returns to `escape`.
- **Story modal or panel open when a mode starts:** closed by the coordinator, as several paths already do.
- **Encounters started while sailing:** `startCombatEncounter` currently repositions the player to the arena and sets `playerMode = 'walk'` when sailing or far away. Keep this behavior; do not add a new refusal.

## VERIFICATION AND TEST CHECKLIST

Run `npx tsc --noEmit` and `bun test src/game` (or `npx tsx --test src/game/*.test.ts`). All existing 60 tests must still pass. Add tests (new `src/game/modeTransition.test.ts` preferred) covering every item below. Store tests may import `useGameStore` from `./store`, as `rules.test.ts` and `openSeaNaval.test.ts` already do. For load tests, stub `window.localStorage` if the test runtime has no DOM.

Pure module
- [ ] `deriveLogicalMode` classifies title, paused, exploration, sailing, open-sea combat, dedicated naval, OW combat, TB combat, both boarding parents, escape, and escape arena correctly.
- [ ] Guard matrix allows the legal edges in spec section 3.2 and blocks boarding to open-world, escape to or from dedicated naval, and load into non-exploration/sailing modes.
- [ ] `assertModeInvariants` passes for the two legal nestings and fails when `navalBattle` coexists with `escapeState`, or `openWorldFight` coexists with `combat`.

S0
- [ ] F1: start an OW fight, pause, quit to title: all exclusive blobs null, `openSeaNaval.inCombat` false. Pause and resume during an OW fight keeps the same fight object contents (HP, resources, cooldowns).
- [ ] F2: set `combat`, `navalBattle`, `escapeState`, and a non-default `openSeaNaval` in the store, then `loadGame` from a saved voyage: `phase === 'playing'`, all exclusive blobs null, `openSeaNaval` fresh, invariants pass. Same for the shared cloud-load helper.

S1
- [ ] F3: with a `navalBattle` present, `startIslandEscape` leaves `navalBattle` null. With `escapeState` present, `startNavalBattle` does not leave both active. `boardOpenSeaVessel` leaves no stale `navalBattle`. Invariants hold after each public transition action.
- [ ] F4: queue an edge with `inputController.triggerAction('KeyJ')` (and a virtual move), run a transition that flushes input, then sample: no attack edge and zero virtual axes. A key held across the flush does not produce a new press until released.
- [ ] F5: raise `openSeaNaval.wanted` tier and add vessels, call `resetNewVoyage`: `openSeaNaval` equals `createInitialOpenSeaNavalState()`.

S2 / S3 and regressions
- [ ] OW to TB to OW mid-fight still preserves HP, positions, statuses, cooldowns, class resources, `role`, and `fightingStyle` (existing handoff test still passes, plus a store-level wiring test through `setCombatMode`).
- [ ] Boarding still refuses the open-world handoff.
- [ ] `openWorldFlee` clears the fight and lock-on, flushes input, and leaves invariants valid.
- [ ] Escape entry leaves locomotion flags consistent; escape finish still sails on success and walks on capture.
- [ ] Existing escape lifecycle, naval battle, boarding, settlement, story, and fighting-style tests pass unchanged.
- [ ] A save written before this change (no new fields) loads and re-saves without error; saved JSON still contains no live combat, naval, or escape blobs.

Manual playtest
- [ ] Island explore, open-world skirmish, toggle to turn-based, toggle back, win, (if triggered) escape, sail, open-sea engage, board, settle, dock.
- [ ] Dedicated naval battle, board enemy ship, return to naval, finish to sailing.
- [ ] Pause and resume during each mode reachable by pause; quit to title from pause; start again.
- [ ] Save, enter a fight or naval battle, load: clean exploration or sailing.
- [ ] Hold a movement or attack key through a mode switch: no stuck movement or phantom attack.
- [ ] No console errors or invariant warnings during the smoke path.

## DELIVERABLE

Implement in this order, keeping each step buildable:
1. `src/game/modeTransition.ts` with types, mode derivation, guard matrix, cleanup plans, invariants, and pure tests (Phase A; no gameplay change).
2. Coordinator in `store.ts`; make `setPhase` safe; route pause, resume, quit, and `startGame` (fixes F1) (Phase B).
3. Mutual exclusion across escape, naval, boarding, open-sea spawn, and encounter starts (fixes F3, F9) (Phase B).
4. Input flush in `input.ts` and sim transient helper in `simState.ts`; wire App and HUD callers (fixes F4) (Phase C).
5. Shared load teardown for `loadGame` and `loadFromCloudSlot`, and `resetNewVoyage` sea reset (fixes F2, F5) (Phase D).
6. Flee routing, dual-naval exclusion, optional boss-field carry (F6, F7, F8).
7. Tests and the full checklist (Phase E).

When finished, summarize which files changed, which findings F1-F12 are fixed, any place you deviated from this prompt and why, and anything you could not verify.

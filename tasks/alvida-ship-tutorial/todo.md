# Task list: Alvida ship tutorial

Plan: `tasks/alvida-ship-tutorial/plan.md`.

**Every step also needs:** `npm run lint` clean, no new test failures (`pvpArena.test.ts` burst knockback already fails on `main`).

## Task 1: Retarget tutorial island, missions, and Alvida encounter data

**Description:** Keep `corsair-cove` as the walkable deck id. Present it as Alvida's Ship. Rewrite the four tutorial missions for deck controls, talking to Koby, the Alvida skirmish, and leaving on a found boat. Replace the spar dummy with Alvida and two pirates.

**Acceptance criteria:**
- [x] `createTutorialIsland().name` is `Alvida's Ship` and id stays `corsair-cove`
- [x] Missions cover move, camera, jump/sprint, interact, strike, power, dodge, lock-on, then leave
- [x] Encounter id is `enc-rd-alvida`; enemies include Alvida; copy uses Jahffy and never Dawnbreaker or Luffy

**Verification:**
- [x] Tests pass: `npx tsx --test src/game/tutorialEngine.test.ts`
- [x] Build succeeds: `npm run lint`

**Dependencies:** None

**Files likely touched:**
- `src/game/tutorialEngine.ts`
- `src/game/tutorialEngine.test.ts`
- `src/game/islandGrunts.ts`

**Estimated scope:** Medium: 3-5 files

## Task 2: Start, fight, flee, and leave on a found boat

**Description:** First-run `startTutorial` places the player on Alvida's ship. Launching the tutorial fight starts `enc-rd-alvida` as an open-world skirmish. Flee works. Graduation and skip put the player on Windward Cay with `Found Rowboat`. Escape the Island does not start.

**Acceptance criteria:**
- [x] `startTutorial` sets `currentIslandId` to the tutorial deck, `ship.name` to `Found Rowboat`, and tutorial active
- [x] `launchTutorialSpar` starts `enc-rd-alvida` with no boss overlay; `openWorldFlee` clears the fight
- [x] Graduation or skip lands on `windward-cay` with Found Rowboat; Escape does not trigger

**Verification:**
- [x] Tests pass: `npx tsx --test src/game/tutorialEngine.test.ts`
- [x] Build succeeds: `npm run lint`

**Dependencies:** Task 1

**Files likely touched:**
- `src/game/store.ts`
- `src/game/tutorialEngine.test.ts`

**Estimated scope:** Medium: 3-5 files

## Checkpoint: After Tasks 1-2
- [x] All tutorial tests pass
- [x] Typecheck clean
- [x] Title screen entries unchanged

## Task 3: Tutorial overlay and landmark labels match the ship deck

**Description:** Point the tracker buttons and deck landmarks at the Alvida fight and found-boat leave. Keep the existing landmark meshes.

**Acceptance criteria:**
- [x] Tracker fight button starts the Alvida skirmish; leave button uses found-boat copy
- [x] New on-screen tutorial copy never says Dawnbreaker, Corsair's Cove, or Luffy
- [x] Skip still works

**Verification:**
- [x] Tests pass: `npx tsx --test src/game/tutorialEngine.test.ts`
- [x] Manual check: search tutorial overlay and store toasts for Dawnbreaker

**Dependencies:** Task 2

**Files likely touched:**
- `src/components/TutorialOverlay.tsx`
- `src/game/store.ts`
- `src/scene/OceanWorld.tsx`

**Estimated scope:** Small: 1-2 files

## Checkpoint: Complete
- [x] All acceptance criteria met
- [x] `npx tsx --test src/game/*.test.ts` has no new failures
- [x] `npm run lint` passes
- [x] Ready for review

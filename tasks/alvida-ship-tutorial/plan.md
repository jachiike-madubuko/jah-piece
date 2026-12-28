# Implementation Plan: Alvida ship tutorial

## Overview

Move the first-run tutorial onto Alvida's ship inside the one open world. A new Set Sail starts Jahffy on that deck, teaches the existing controls, meets Koby held by Alvida, runs an open-world Alvida skirmish, and leaves on a found boat. No campaign mode, no `playMode`, no later East Blue arcs.

QA plan files `tasks/plan.md` and `tasks/todo.md` stay untouched.

## Architecture Decisions

- **One open world.** Title stays Set Sail, Battle Arena, Continue Voyage. Practice Arena already exists on `origin/main`; this slice does not add or remove title entries.
- **Reuse the tutorial island slot.** Keep save id `corsair-cove` so terrain, dock, combat lookup, and Escape exemption keep working. Display name becomes Alvida's Ship. No new island id.
- **Reuse the tutorial state machine.** Same objectives: move, camera, jump/sprint, interact, strike, power, dodge, lock-on. Retarget copy and the fight.
- **Alvida fight is an open-world skirmish.** Encounter id `enc-rd-alvida`. Flee stays allowed because this is not a boss overlay. No Escape after.
- **Found boat on leave.** Tutorial start and graduation set `ship.name` to `Found Rowboat` with found-boat stats. Do not add the full found-boat pool or `replaceFoundBoat`.
- **Skip later Romance Dawn work.** No `story.json` arc, no Shells Town, no Orange Town, no save migration, no display-name helper for Windward.

## Task List

### Phase 1: Tutorial data
- [x] Task 1: Retarget tutorial island, missions, and Alvida encounter data

### Checkpoint: Data
- [x] Tutorial tests fail on old Corsair Cove copy, then pass on Alvida ship data

### Phase 2: Store wiring
- [x] Task 2: Start, fight, flee, and leave on a found boat

### Checkpoint: Store
- [x] First-run start lands on Alvida's ship; Alvida fight is fleeable; leave uses Found Rowboat

### Phase 3: On-screen copy
- [x] Task 3: Tutorial overlay and landmark labels match the ship deck

### Checkpoint: Complete
- [x] `npx tsx --test src/game/*.test.ts` has no new failures
- [x] `npm run lint` passes
- [x] Ready for review

## Risks and Mitigations

| Risk | Impact | Mitigation |
|------|--------|------------|
| Changing `corsair-cove` id breaks terrain and tests | High | Keep the id; change display only |
| Making Alvida a boss overlay would block flee | High | Keep a normal open-world encounter, no `bossEncounter` |
| Renaming every Dawnbreaker string | Medium | Change only new tutorial and leave copy plus `ship.name` for this start |
| Building Romance Dawn foundations | High | Out of this slice |

## Open Questions

None. Scope is confirmed: no campaign mode; tutorial on Alvida's ship in the open world.

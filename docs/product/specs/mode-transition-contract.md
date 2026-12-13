# C1-1: Mode-Transition Audit and Contract

**Cycle:** Cycle 2 (`C1-1`)  
**Issue:** [#6](https://github.com/jachiike-madubuko/jah-piece/issues/6)  
**Owner:** Jah-Piece Researcher  
**Scope:** Audit, documentation, and specification only. This document contains no production `src/` changes. Implementation happens in a later cycle from a finalized Google AI Studio prompt.  
**Audit baseline:** `main` at commit `0616025` (`docs(c1-2): sync spec with prototype learnings and add Google AI Studio prompt`). Combat handoff source of truth includes `0fc331a` (`feat(combat): add distinct crew class fighting styles and kits`) and the live `src/game/modeHandoff.ts` module.  
**Status:** Depth spec for Jah review. Next handoff: Jah-Piece PM finalizes `docs/product/prompts/mode-transition-contract-aistudio.md`.  
**Proto recommendation:** **No** dedicated `Jah-Piece Proto` slice. Existing control schemes already ship (walk/sail, open-world/turn-based handoff, naval/boarding). Remaining work is coordinator, cleanup, and invariant enforcement, not a new control feel that needs isolation. See §5.4.

---

## 1. Executive Summary & Audit Findings Overview

### 1.1 Health against Pillar 4

Pillar 4 of `docs/product/roadmap.md` requires story arcs to move the player between island exploration, naval play, boss arenas, and escape sequences with clean transitions and state handoffs.

**What already works.** The repo has a rich multi-mode surface:

| Layer | Reality on `0616025` |
| --- | --- |
| App phase enum | `AppPhase` in `src/game/store.ts`: `title \| playing \| paused \| combat \| naval \| escape \| gameover` |
| Combat preference | `CombatMode`: `open-world \| turn-based` |
| Open-world ↔ turn-based mid-fight | `setCombatMode` + `modeHandoff.ts` (C1-2 / `0fc331a`) preserves HP, positions, class resources, statuses, cooldowns |
| Escape the Island | `escapeEngine.ts` + `startIslandEscape` / nested arena combat |
| Dual naval systems | Seamless `openSeaNaval` under `playing`, plus dedicated `phase: 'naval'` arena |
| Boarding | Ship-deck turn-based combat from both naval paths |
| Bosses | Open-world multi-phase enemies (`OpenWorldEnemy.isBoss` / `bossPhase`); post-boss pursuit can chain into Escape |
| Scene gating | `OceanWorld.WorldSimulationController` early-returns per phase; conditional layers for OW fight, open-sea, naval arena, tactical arena |

**What fails Pillar 4.** There is still no single transition coordinator. Mode changes are a scatter of Zustand actions that each perform partial cleanup. Overlapping mode blobs can coexist. Save/load restores voyage data into `phase: 'playing'` without clearing every active mode blob. Input edges and held keys are not flushed on mode exit. Story-arc flow (island → skirmish/boss → escape → sail → naval/boarding → next island) works in happy paths and breaks under pause, reload, flee, retry, and cross-system collision.

C1-2 closed the worst combat-mode restart gap. This contract treats `modeHandoff.ts` as the current truth for open-world ↔ turn-based parity and extends the same envelope idea to every other mode boundary.

### 1.2 Severity-ranked findings (verified)

| Sev | ID | Finding | Evidence |
| --- | --- | --- | --- |
| **S0** | F1 | Unconstrained `setPhase` performs no cleanup. Pause/title can leave `combat`, `navalBattle`, `escapeState`, or `openWorldFight` live while the scene freezes or re-enters `playing` with stale blobs. | `store.ts` `setPhase` (~787–792); `App.tsx` Escape key only toggles `playing`↔`paused` |
| **S0** | F2 | Save/load desync. `PersistedSaveData` never stores `phase`, active fights, naval, escape, or `openSeaNaval`. `loadGame` / `loadFromCloudSlot` force `phase: 'playing'` and clear only `openWorldFight`. Mid-session load can leave orphaned `combat` / `navalBattle` / `escapeState` / `openSeaNaval.inCombat`. | `PersistedSaveData` (261–284); `loadGame` (3962–4027); `loadFromCloudSlot` (4283–4353) |
| **S1** | F3 | Cross-mode non-exclusion. `startIslandEscape` clears OW/TB combat but not `navalBattle` or `isSailing`. `startNavalBattle` clears OW/TB but not `escapeState`. Open-sea boarding does not clear legacy `navalBattle`. | `startIslandEscape` (3508–3535); `startNavalBattle` (4981–5034); `boardOpenSeaVessel` (5602–5701) |
| **S1** | F4 | Input edge / held-key leakage. `inputController.sampleAndConsume` runs only in `playing` and `naval`. During `title` / `combat` / `escape` / `paused`, `justPressed` accumulates. `clearHeld` runs only on blur/visibility, never on mode exit. Resume can fire phantom jump/attack/interact. Virtual stick can stick if HUD unmounts mid-hold. | `input.ts` blur handlers; `OceanWorld` phase branches; `GameHud` virtual move |
| **S1** | F5 | `resetNewVoyage` rebuilds `simWorld` and clears combat/naval/OW/escape but does **not** reset `openSeaNaval` (wanted tier, fleet, vessels, ammo, settlement). “Fresh voyage” inherits sea combat heat. | `resetNewVoyage` (4030–4073); default `openSeaNaval` only at initial store create |
| **S2** | F6 | C1-2 handoff gaps remain. Ship-deck boarding refuses OW handoff (intentional). OW→TB hardcodes `arenaKind: 'island'`. Boss fields (`isBoss`, `bossPhase`, telegraphs) are not on `Combatant` and drop on round-trip. Initiative re-rolls; dodge charges refill; OW primers / enemy attack timers reset. | `setCombatMode` (1071–1203); `modeHandoff.ts` |
| **S2** | F7 | `openWorldFlee` nulls the fight and locks only. No story writeback, no encounter mark, no reposition, no class-resource/cooldown contract beyond dropping the fight blob. | `openWorldFlee` (2866–2868) |
| **S2** | F8 | Dual naval systems without a campaign-canonical policy (roadmap C1-4 still open). Runtime patrol interception uses open-sea (`spawnNearbyOpenSeaSquadron`); dedicated `startNavalBattle` is mostly test/legacy return paths. Boarding return paths still resurrect `phase: 'naval'`. | `OceanWorld` patrol; `finishNavalBattleAndReturn`; boarding close paths |
| **S2** | F9 | Escape enter does not force `isSailing: false` / `playerMode: 'walk'`. Scene escape camera ignores locomotion, but store flags can desync if Escape finishes into sailing recovery incorrectly after a mid-sailing trigger edge case. | `startIslandEscape`; Escape finish branches in `finishEscapeSequence` |
| **S3** | F10 | `AppPhase` includes `'gameover'` but nothing assigns it. Defeat paths stay in `playing`/`escape` with toast + teleport recovery. | Grep of `phase: 'gameover'` — none |
| **S3** | F11 | Overlay components are always mounted and self-gate. Some intervals (e.g. GameHud waypoint poll) keep ticking while not visible. Not a correctness leak, but wastes work and complicates “mode exclusive HUD” reasoning. | `App.tsx` 88–104; `GameHud` interval before early return |
| **S3** | F12 | No automated tests for `modeHandoff.ts` store wiring or cross-mode exclusion invariants. Existing tests cover naval boarding and combat kits more than transition exclusivity. | `fightingStyles.test.ts`, `openSeaNaval.test.ts`, `rules.test.ts` |

### 1.3 Contract thesis

Introduce one guarded `transitionToMode(...)` path (or equivalently harden every public transition through a shared coordinator) that:

1. Asserts the requested edge is legal.
2. Snapshots a `TransitionPayload` (preserved handoff envelope).
3. Runs mode-exit cleanup (input flush, timers, scene transient buffers, exclusive blob clears).
4. Applies entry for the destination mode.
5. Never leaves two exclusive mode blobs active.

C1-2's `modeHandoff` becomes one specialized converter inside that envelope for the combat preference flip. Everything else (escape, naval, boarding, pause, save/load) must speak the same language.

---

## 2. Complete Verified Audit of Existing Transitions

### 2.1 Mode vocabulary (as implemented)

Do not invent modes that the code does not have. Map player-facing fantasy onto these real layers:

| Player-facing name | Implementation | Primary symbols |
| --- | --- | --- |
| Title / menu | `phase: 'title'` | `TitleOverlay`, `startGame` |
| Island exploration | `phase: 'playing'` + `!isSailing` + no fight blobs | `WorldSimulationController` on-foot branch, `MovementMode` walk/run/jump/climb/glide/swim |
| Sailing / open sea roam | `phase: 'playing'` + `isSailing` | `boardOrDisembarkShip`, ship hydro in `simWorld` |
| Open-sea naval combat | `phase: 'playing'` + `openSeaNaval.inCombat` | `OpenSeaNavalLayer`, `OpenSeaNavalHud`, `stepOpenSeaNavalSimulation` |
| Dedicated naval battle | `phase: 'naval'` + `navalBattle` | `NavalBattleArenaLayer`, `NavalBattleHud`, `navalEngine.ts` |
| Open-world combat | `phase: 'playing'` + `openWorldFight` | `OpenWorldFightLayer`, `openWorldCombat.ts` |
| Turn-based combat | `phase: 'combat'` + `combat` (`arenaKind: 'island'`) | `TacticalCombatArenaLayer`, `CombatHud`, `combatEngine.ts` |
| Ship-deck boarding | `phase: 'combat'` + `combat.arenaKind === 'ship-deck'` | `boardEnemyShip`, `boardOpenSeaVessel`, boarding meta |
| Escape the Island | `phase: 'escape'` + `escapeState` | `EscapeHud`, `escapeEngine.ts` |
| Escape arena intercept | nested: `escape` → `combat` with `escapeState.activeArena` | `launchEscapeArenaBattle`, `breakoutFromEscapeArena` |
| Major boss fight | Usually OW fight with `isBoss` / `bossPhase`; lab entry via `spawnBossVariationTest` | `variations.ts`, `createBossTestFightState` |
| Pause | `phase: 'paused'` | `PauseModal` |
| Story beat / dialogue | Orthogonal overlay: `activeStoryBeatModalId`, `activePanel`, crew talk | `StoryBeatModal`, `CampaignDrawer` |
| Save / load | Actions, not phases | `saveGame`, `loadGame`, cloud slot APIs |
| Game over | Enum only; unused | — |

**Exclusive mode blobs (target invariant, currently violated):** at most one of `{ openWorldFight, combat, navalBattle, escapeState }` is non-null after a completed transition. `openSeaNaval` is always present as voyage sea state; its `inCombat` flag is nested under exploration/sailing and must suspend while boarding TB combat runs.

### 2.2 Transition inventory table

| From → To | Trigger / entry point | Files & symbols | Preserved state | Dropped / reset | Leaked timers / listeners / refs | Invariant issues |
| --- | --- | --- | --- | --- | --- | --- |
| `title` → `playing` | Enter/Space/click; `?autostart=1` | `TitleOverlay`; `startGame` | Voyage defaults / loaded save | `activePanel → null`; sets `body.dataset.state` | Input attach is App-lifetime (OK) | Does not assert exclusive blobs empty |
| `playing` ↔ `paused` | Escape key; HUD; PauseModal | `App.tsx` `onKeyDown`; `setPhase` | **All** mode blobs | None | Held keys + `justPressed` survive; scene freezes via early-return | F1: pause with live OW fight keeps fight; resume continues without flush |
| `paused` → `title` | PauseModal | `setPhase('title')` | Mode blobs uncleared | None | Same | Title over stale combat/naval possible |
| Explore → Sail | Board ship when escape not triggered | `boardOrDisembarkShip` | Ship/player pos glued to ship | Forces `playerMode='sail'`, sail gear half | None specific | Escape short-circuit can fire instead |
| Explore → Escape | Board attempt on non-allied / navy-in-sight | `evaluateEscapeTrigger` → `startIslandEscape` | Island + recruited crew into new `EscapeState` | Clears `openWorldFight`, `combat`, story modal, panels | Does not clear `navalBattle`, `isSailing`, input | F3, F9 |
| Sail → Explore / Swim | Disembark near island or overboard | `boardOrDisembarkShip` else branch; `dockAtNearestIsland` | Positions | `isSailing false`; walk or swim | — | — |
| Explore → OW fight | Encounter interact / story launch / start | `startCombatEncounter` (OW branch) | World pos or arena snap | `combat → null`; companions re-placed | — | No guard if already naval/escape |
| Explore → TB fight | Same with `combatMode==='turn-based'` | `startCombatEncounter` (TB branch) | — | `openWorldFight → null`; new `CombatState` | Scene stops sampling input (edges queue) | F4 |
| OW ↔ TB mid-fight | `setCombatMode` / `toggleCombatMode` | `modeHandoff.convert*`; HUD toggles | HP, XYZ, resources, statuses, CDs, zones, marks, taunt, riposte; charge cancel+refund OW→TB | Opposing fight blob; initiative re-roll; boss fields; dodge timers; primers | Input not flushed | F6; ship-deck blocked |
| OW victory → Explore | OW attack/combo/step pipelines | `openWorldCombat` resolvers in store | Rewards, XP | Fight null; locks cleared | — | May chain Escape |
| OW victory → Escape | Post-boss/garrison `evaluateEscapeTrigger({ afterBossVictory: true })` | victory paths → `startIslandEscape` | Escape state created | Fight cleared | Same as Escape enter | — |
| OW defeat → Explore | Full squad KO | store OW defeat path | Partial HP recover | Fight cleared; teleport Windward; story lost | — | Stays `playing` (no `gameover`) |
| OW flee → Explore | Flee control | `openWorldFlee` | HP as-is | Fight + locks only | — | F7: no story writeback |
| TB close → Explore | Victory/defeat UI confirm | `combatCloseAndApplyResult` (island) | Rewards / defeat recovery | `combat → null` | — | May start Escape after major bosses |
| Explore/Sail → Open-sea combat | Patrol intercept / spawn squadron | `spawnNearbyOpenSeaSquadron` | Sea vessels appended | Clears OW/combat | Layer mounts under `playing` | Leaves legacy naval alone |
| Open-sea → Boarding TB | Grapple board | `boardOpenSeaVessel` | Boarding meta + vessel id; sea coords frozen because `phase!=='playing'` | New ship-deck combat | `openSeaNaval` left as-is; legacy naval not cleared | F3 |
| Boarding (open-sea) → Sail | Win/lose/retreat | `combatCloseAndApplyResult` / `retreatFromBoarding` | Settlement / hull penalties | `combat → null` | `inCombat` may linger until vessel statuses clear | Needs explicit suspend/resume contract |
| `playing` → Dedicated naval | `startNavalBattle` | `navalEngine.createNavalBattleState` | Ship bonuses into naval | OW + combat null | Escape not cleared | F3; F8 |
| Naval → Boarding TB | Interact when boardable | `boardEnemyShip` | Carryover + `activeBoardingShipId` | New combat; keeps `navalBattle` | Input switches to CombatHud | Nesting OK if exclusive elsewhere |
| Boarding → Naval | Close / retreat | `combatCloseAndApplyResult` / `retreatFromBoarding` | Victory/defeat applied to naval | combat null; HP floor on retreat | — | — |
| Naval → Sail | Finish | `finishNavalBattleAndReturn` | Loot/gold/bounty/hull | naval+combat null; `isSailing true` | — | — |
| Escape → Escape arena TB | Pending arena launch | `launchEscapeArenaBattle` | Escape as `activeArena` | New combat; OW null | Escape/Combat HUD intervals | Nested OK |
| Escape arena → Escape | Close / breakout / timer capture | `combatCloseAndApplyResult`; `breakoutFromEscapeArena`; `tickEscapeTimer` | Escape outcome applied | combat null | Intervals cleaned on unmount | — |
| Escape → Explore/Sail | Finish / capture recovery | `finishEscapeSequence` | Rewards | `escapeState → null`; ship out or Windward | — | — |
| Escape retry | Retry control | `retryIslandEscape` → `startIslandEscape` | Reason/headline | Fresh escape state | — | Same enter gaps |
| Any → Boss lab OW | Debug/variation switcher | `spawnBossVariationTest` | — | Forces OW mode; replaces fight; lock-on boss | — | Phase stays `playing` |
| Story beat → Combat | Launch beat encounter | `launchStoryBeatEncounter` | Clears modal | Delegates to `startCombatEncounter` | — | — |
| Save | Manual / cloud | `saveGame` / `saveToCloudSlot` | Voyage + `combatMode` + story + positions | Does **not** persist active modes | Toast timeout | F2 by design today |
| Load | Local / cloud | `loadGame` / `loadFromCloudSlot` | Voyage restore | Forces `playing`; clears OW only | Does not flush input; leaves other blobs | F2 |
| Fresh voyage | PauseModal | `resetNewVoyage` | — | Rebuilds sim + clears combat/naval/OW/escape | Leaves `openSeaNaval` | F5 |

### 2.3 Deep-dive by mode cluster

#### 2.3.1 Exploration ↔ Sailing / Open-sea naval

Exploration and sailing share `phase: 'playing'`. The real switch is `isSailing` plus `simWorld.playerMode`.

- **Board:** `boardOrDisembarkShip` may divert into Escape before setting sail.
- **Open-sea combat** does not change `phase`. `OpenSeaNavalLayer` mounts whenever `phase === 'playing'`. Simulation steps only in the sailing branch of `WorldSimulationController`.
- **Risk:** Treating open-sea combat as “just playing” means pause/load/escape can collide with `openSeaNaval.inCombat` without a dedicated exit cleanup.
- **Wanted / bounty heat** lives on `openSeaNaval.wanted` and voyage `bounty`. Neither is part of a formal handoff envelope today.

#### 2.3.2 Naval ↔ Boarding

Two boarding parents exist:

1. Legacy: `naval` → ship-deck `combat` → back to `naval` → `finishNavalBattleAndReturn` → sailing `playing`.
2. Open-sea: `playing` + `inCombat` → ship-deck `combat` (with `boardingMeta.openSeaVesselId`) → back to sailing `playing` + settlement.

Boarding always forces turn-based ship-deck combat and ignores `combatMode`. `setCombatMode('open-world')` during boarding toasts and refuses. That refusal is correct and must remain in the contract.

#### 2.3.3 Exploration ↔ Open-world / Turn-based combat (C1-2 / `0fc331a` verified)

**Implemented and good:**

- `convertOpenWorldFightToTurnBased` / `convertTurnBasedToOpenWorldFight` in `src/game/modeHandoff.ts`.
- `MODE_HANDOFF_SECONDS_PER_TURN = 4.0`.
- Charge cancel before OW→TB with partial resource refund.
- Class resources, statuses, cooldowns, zones (including barricade→cover), marks, taunt, riposte preserved.
- TB→OW writes vitals back into `db.crew` and rebuilds companion sim entries.

**Still incomplete vs a full Pillar 4 envelope:**

- Boss identity and phase telegraphs do not survive handoff.
- Safe-return anchor / encounter progress / wanted heat are outside the converter.
- Camera mode is implicit (scene early-return) rather than an explicit handoff field.
- Input scheme is not flushed; turn-based UI does not call `sampleAndConsume`, so edges queue.

Align future work with `docs/product/specs/crew-class-fighting-styles.md` §3.4 (already updated for handoff). Do not reintroduce cold encounter restarts.

#### 2.3.4 Escape the Island

Escape is a full `AppPhase` with HUD-driven path choices, optional crew split, and nested TB arenas.

- Entry sources: boarding trigger, post-boss victory, manual drill.
- Nested combat returns to `escape`, not `playing`.
- Clock ticks from `EscapeHud` / `CombatHud` intervals; capture can force mid-arena failure.
- Finish either puts the player on the ship (escaped) or recovers at Windward (captured).

Gaps: non-exclusion with `navalBattle`; no input flush; `isSailing` not forced false on enter.

#### 2.3.5 Major boss fights

There is no `phase: 'boss'`. Bosses are content inside OW (and potentially TB after handoff loss of boss fields). Phase 2 is mutated in the scene tick when HP ≤ 50%. Post-boss Escape is a story-adjacent pursuit handoff and must preserve party HP and island identity.

#### 2.3.6 App-level / Save-Load boundaries

- Overlays always mount; visibility is internal.
- `document.body.dataset.state` maps combat/naval/escape → `'playing'` for shell CSS.
- Saves intentionally snapshot voyage continuity, not live encounters. That is acceptable **if and only if** load always performs full exclusive-mode teardown into a clean `playing` exploration/sailing restore. Today it does not (F2, F5).

---

## 3. Target Mode-Transition State Machine & Handoff Contract

### 3.1 Canonical state machine

```mermaid
stateDiagram-v2
    [*] --> Title

    Title --> Exploration: startGame / loadVoyage
    Exploration --> Title: quitToTitle (cleanup)
    Exploration --> Paused: pause
    Paused --> Exploration: resume
    Paused --> Title: quitToTitle (cleanup)

    Exploration --> Sailing: boardShip (escape not triggered)
    Sailing --> Exploration: dockIsland
    Sailing --> Swimming: overboard
    Swimming --> Exploration: reachShore
    Swimming --> Sailing: reboard

    Exploration --> OpenWorldCombat: startEncounter(OW)
    Exploration --> TurnBasedCombat: startEncounter(TB)
    OpenWorldCombat --> TurnBasedCombat: handoffToTB
    TurnBasedCombat --> OpenWorldCombat: handoffToOW (island only)
    OpenWorldCombat --> Exploration: victory / defeat / flee
    TurnBasedCombat --> Exploration: closeResult (island)

    Sailing --> OpenSeaNaval: engageSquadron
    OpenSeaNaval --> Sailing: disengageOrResolve
    OpenSeaNaval --> Boarding: boardOpenSeaVessel
    Boarding --> OpenSeaNaval: retreatOrResolve (open-sea parent)
    Boarding --> Sailing: postSettlement

    Exploration --> DedicatedNaval: startNavalBattle
    Sailing --> DedicatedNaval: startNavalBattle
    DedicatedNaval --> Boarding: boardEnemyShip
    Boarding --> DedicatedNaval: retreatOrResolve (legacy parent)
    DedicatedNaval --> Sailing: finishNavalBattle

    Exploration --> Escape: escapeTrigger / afterBoss / manual
    Sailing --> Escape: escapeTrigger (boarding diverted)
    OpenWorldCombat --> Escape: afterBossVictory
    TurnBasedCombat --> Escape: afterBossVictory close
    Escape --> EscapeArena: launchArena
    EscapeArena --> Escape: breakout / resolve / capture
    Escape --> Sailing: escaped
    Escape --> Exploration: capturedRecovery

    Exploration --> BossFight: storyOrLabBoss
    BossFight --> OpenWorldCombat: note_boss_is_OW_subtype
    BossFight --> Escape: afterBossVictory

    note right of Boarding
      Boarding is always Turn-Based ship-deck.
      No OW handoff.
    end note
```

**Implementation note:** `BossFight` and `Swimming` are logical modes. Runtime may continue to encode swimming as `playing` + `playerMode==='swim'` and bosses as OW fights with boss flags. The coordinator still treats them as named modes for entry/exit cleanup and payload rules.

### 3.2 Allowed-transitions matrix

| From \ To | Title | Explore | Sail | OpenSea | DedNaval | OW | TB | Board | Escape | EscArena | Pause |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Title | — | ✓ start/load | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ |
| Explore | ✓ quit | — | ✓ board | ✗ | ✓ | ✓ | ✓ | ✗ | ✓ | ✗ | ✓ |
| Sail | ✓ quit | ✓ dock | — | ✓ engage | ✓ | ✗* | ✗* | ✗ | ✓ divert | ✗ | ✓ |
| OpenSea | ✗ | ✗ | ✓ resolve | — | ✗ | ✗ | ✗ | ✓ | ✗** | ✗ | ✓ |
| DedNaval | ✗ | ✗ | ✓ finish | ✗ | — | ✗ | ✗ | ✓ | ✗ | ✗ | ✓*** |
| OW | ✗ | ✓ end/flee | ✗ | ✗ | ✗ | — | ✓ handoff | ✗ | ✓ boss | ✗ | ✓ |
| TB | ✗ | ✓ close | ✗ | ✗ | ✗ | ✓ island | — | ✗ | ✓ boss | nested↑ | ✓ |
| Board | ✗ | ✗ | ✓ open-sea | ✓ | ✓ legacy | ✗ blocked | — | — | ✗ | ✗ | ✓ |
| Escape | ✗ | ✓ capture | ✓ escape | ✗ | ✗ | ✗ | ✗ | ✗ | — | ✓ | ✓ |
| EscArena | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✓ | — | ✓ |
| Pause | ✓ quit | ✓ resume | resume parent | resume | resume | resume | resume | resume | resume | resume | — |

\* Island encounters while sailing should force disembark or refuse until docked (guard).  
\*\* Escape from open-sea combat is out of scope unless story explicitly requires it; default block.  
\*\*\* Pause during dedicated naval is allowed only if resume restores naval without clearing `navalBattle`.

**Hard blocks (must assert):**

1. Boarding → Open-world handoff.
2. Any transition that would leave two exclusive blobs non-null.
3. `setPhase` raw jumps that skip cleanup (replace with coordinator or make `setPhase` private to coordinator).
4. Load into any phase other than clean Explore or Sail (derived from `isSailing`).
5. Escape ↔ Dedicated naval without finishing one first.

### 3.3 Canonical entry / exit conditions (story-arc shaped)

One Piece-style arc loop:

`Arrive island → Explore → Skirmish/Boss → Escape → Sail → Open-sea/Naval/Boarding → Next island`

| Mode | Enter when | Exit when | Must carry out |
| --- | --- | --- | --- |
| Exploration | Load/start; dock; combat/escape recovery | Board; encounter; escape trigger; pause/quit | Player/crew on-foot pose; island id; quest/story |
| Sailing | Safe board; escape success; naval finish | Dock; overboard; open-sea engage; escape divert; naval start | Ship pose/velocity/gear; wanted; fleet |
| Open-sea naval | Squadron engage while sailing | Resolve/disengage; boarding | Vessel list; heat; ammo; camera sector |
| Dedicated naval | Explicit encounter start (until C1-4 decides fate) | Finish to sail; boarding nest | `NavalBattleState` |
| Open-world combat | Encounter with OW preference; handoff from TB; boss lab | Victory/defeat/flee; handoff to TB; boss→escape | Fight blob + party vitals |
| Turn-based combat | Encounter with TB preference; handoff from OW; boarding; escape arena | Close result; handoff to OW (island only); breakout | `CombatState` |
| Boarding | Grapple/board from either naval parent | Win/lose/retreat to parent | `boardingMeta` + parent pointer |
| Escape | Trigger rules / after boss / manual | Finish escaped/captured; nested arena | `EscapeState` |
| Escape arena | Pending arena | Back to Escape | Parent escape + combat |
| Boss | Story/lab spawn into OW (logical) | Same as OW + optional Escape | Boss phase flags in payload |
| Pause | User pause from allowed parents | Resume same parent; or quit with full cleanup | Parent mode id + payload snapshot |
| Title | Boot; quit | Start/load | No live blobs |

### 3.4 Preserved State Payload (`TransitionPayload`)

Every transition snapshots what the destination needs. Fields marked **required** must never silently drop across story-critical edges (Explore↔Combat↔Escape↔Sail↔Naval↔Boarding).

```ts
/** Logical modes for the coordinator (may map 1:N onto AppPhase + flags). */
type GameMode =
  | 'title'
  | 'exploration'
  | 'sailing'
  | 'open_sea_naval'
  | 'dedicated_naval'
  | 'open_world_combat'
  | 'turn_based_combat'
  | 'boarding'
  | 'escape'
  | 'escape_arena'
  | 'boss_fight' // logical subtype; runtime often shares OW storage
  | 'paused';

interface TransformSnapshot {
  position: { x: number; y: number; z: number };
  rotationYaw: number;
  velocity: { x: number; y: number; z: number };
  /** Safe return anchor: dock, arena entry, or pre-escape pier. */
  safeReturnAnchor: { x: number; y: number; z: number; islandId?: string; label?: string };
}

interface PartyMemberHandoff {
  crewId: string;
  role: string;
  fightingStyle: string;
  hp: number;
  stamina: number;
  classResource?: { id: string; value: number; max: number };
  statuses: Array<{ id: string; turnsOrSecondsLeft: number; magnitude?: number }>;
  cooldowns: Record<string, number>; // seconds or turns; converter interprets
}

interface TransitionPayload {
  from: GameMode;
  to: GameMode;
  reason:
    | 'player'
    | 'story'
    | 'encounter'
    | 'escape_trigger'
    | 'boarding'
    | 'victory'
    | 'defeat'
    | 'flee'
    | 'retry'
    | 'pause'
    | 'resume'
    | 'save_load'
    | 'quit';

  /** Required on spatial transitions. */
  player: TransformSnapshot;
  ship: TransformSnapshot & {
    hull: number;
    maxHull: number;
    sailGear?: string;
    isSailing: boolean;
  };

  party: PartyMemberHandoff[];
  activeCrewId: string;

  questStory: {
    story: unknown; // StorySaveState
    activeBeatModalId: string | null;
    currentIslandId: string | null;
    clearedEncounters: string[];
    encounterProgress?: {
      encounterId: string;
      arenaKind?: 'island' | 'ship-deck';
      bossPhase?: number;
      isBoss?: boolean;
    };
  };

  heat: {
    bounty: number;
    wantedTier?: number;
    alertState?: string;
  };

  cameraInput: {
    cameraMode: 'third_person' | 'isometric_combat' | 'naval_chase' | 'escape_orbit' | 'title_flyover';
    lockOnEnabled: boolean;
    lockedTargetId: string | null;
    combatModePreference: 'open-world' | 'turn-based';
    inputScheme: 'exploration' | 'sailing' | 'open_world_combat' | 'turn_based_ui' | 'naval' | 'escape_ui';
  };

  /** Opaque blobs for converters (modeHandoff, boarding meta, escape state). */
  opaque?: {
    openWorldFight?: unknown;
    combat?: unknown;
    navalBattle?: unknown;
    openSeaNaval?: unknown;
    escapeState?: unknown;
    boardingParent?: 'open_sea' | 'dedicated_naval';
  };
}
```

**Mapping rules:**

| Payload field | Source today | Must survive |
| --- | --- | --- |
| Player/ship transform + safe anchor | `simWorld.playerPos/Vel/Yaw`, `shipPos/Yaw`, hydro | Explore↔Sail↔Combat↔Escape↔Naval |
| Party HP / style resources / statuses / CDs | `db.crew`, fight/combatants, `modeHandoff` | Combat handoffs + Escape + boarding return |
| Quest / story / encounter progress | `story`, `clearedEncounters`, fight encounter ids, bossPhase | All story-critical edges; flee policy explicit |
| Wanted / bounty / alert | `bounty`, `openSeaNaval.wanted` | Sail↔Open-sea↔Boarding; Escape finish |
| Camera / lock / input scheme | `simWorld` camera*; store lock-on; `combatMode` | Every mode enter; flush keys on scheme change |

### 3.5 Cleanup guarantees (every mode exit)

`ModeExitCleanup` must run before destination entry:

1. **Re-entrancy lock** acquired; overlapping requests queue or reject with toast.
2. **Input:** `inputController.clearHeld()` + clear `justPressed` / virtual stick axes.
3. **DOM/window:** no new global listeners per mode; App-lifetime only. Mode-specific HUD listeners unmount via React deps (already mostly true).
4. **Timers/intervals:** Escape/Combat HUD intervals already clear on unmount; ensure coordinator does not leave `phase` such that an interval still believes it is active without state.
5. **`simWorld` transients:** zero `dodgeDashTimer`, clear `freeAimWorldPos`, `hoveredPreviewSlot`, optional camera shake; do not wipe voyage positions unless destination demands it.
6. **Exclusive blobs:** null the leaving mode’s blob; assert exclusivity.
7. **Three.js layers:** rely on conditional mount (`OpenWorldFightLayer`, `NavalBattleArenaLayer`, `TacticalCombatArenaLayer`, `OpenSeaNavalLayer`) plus existing IslandChunk dispose. No leaked `setTimeout` pacers (StudioEnvironmentAndPacer already cleans).
8. **Audio/VFX:** stop mode-local one-shots if a bus exists; today mostly fire-and-forget SFX (acceptable until an audio bus ships).
9. **Idempotent re-entry:** entering the same mode twice with the same payload is a no-op or safe replace, never double-subscribe.

---

## 4. Architecture & TypeScript Data-Model Plan

### 4.1 Grounding in current architecture

Keep the three-layer design:

| Layer | File(s) | Responsibility after this contract |
| --- | --- | --- |
| Durable voyage + mode blobs | `src/game/store.ts` (Zustand) | Owns `phase`, exclusive blobs, story, save/load; exposes `transitionToMode` |
| High-frequency sim | `src/game/simState.ts` | Positions, camera, stamina, companions; offers `resetTransientCombatSim()` helpers |
| View / input | `src/App.tsx`, `src/scene/*`, `src/components/*`, `src/game/input.ts` | Render gates; never flip modes except by calling store actions |

Converters stay pure modules:

- `src/game/modeHandoff.ts` — OW ↔ TB
- Future small helpers beside escape/naval engines for payload extract/apply

### 4.2 Coordinator interfaces

```ts
type TransitionGuardResult =
  | { ok: true }
  | { ok: false; code: string; message: string };

interface TransitionContext {
  now: number;
  source: 'ui' | 'scene' | 'story' | 'timer' | 'save' | 'debug';
  allowInterrupt?: boolean;
}

interface ModeExitCleanup {
  flushInput: boolean;
  clearExclusiveBlobs: Array<'openWorldFight' | 'combat' | 'navalBattle' | 'escapeState'>;
  resetSimTransients: boolean;
  clearOpenSeaInCombat?: boolean;
  resetOpenSeaNavalEntirely?: boolean; // only fresh voyage
  forceIsSailing?: boolean;
  forcePlayerMode?: MovementMode;
}

interface TransitionResult {
  ok: boolean;
  from: GameMode;
  to: GameMode;
  payload: TransitionPayload;
  guard?: TransitionGuardResult;
  error?: string;
}

interface GameStoreTransitionApi {
  /** Single public writer for mode changes. */
  transitionToMode: (
    to: GameMode,
    ctx: TransitionContext,
    patch?: Partial<TransitionPayload>,
  ) => TransitionResult;

  /** Test/debug: read derived logical mode. */
  getLogicalGameMode: () => GameMode;

  assertModeInvariants: () => void;
}
```

**Invariant assertions (run after every successful transition and on load):**

1. At most one of `openWorldFight`, `combat`, `navalBattle`, `escapeState` is non-null.
2. If `phase === 'combat'`, then `combat != null`.
3. If `phase === 'naval'`, then `navalBattle != null`.
4. If `phase === 'escape'`, then `escapeState != null`.
5. If `openWorldFight != null`, then `phase === 'playing'`.
6. If `openSeaNaval.inCombat`, then `phase === 'playing'` or (boarding nested: `phase === 'combat' && arenaKind === 'ship-deck'` with open-sea boarding meta).
7. `phase !== 'gameover'` until a real game-over flow ships (or remove the enum value).
8. Boarding never has `combatMode` handoff to OW.

### 4.3 Refactor shape (no silent behavior changes outside listed fixes)

1. Add `src/game/modeTransition.ts` with pure guard matrix, payload builders, and invariant checks.
2. Implement `transitionToMode` in `store.ts` that existing actions (`startIslandEscape`, `startCombatEncounter`, `setCombatMode`, …) call internally.
3. Narrow `setPhase` to coordinator-only (or make it apply cleanup).
4. Extend `loadGame` / `loadFromCloudSlot` / `resetNewVoyage` to clear all exclusive blobs and reset or rehydrate `openSeaNaval` deliberately.
5. Call input flush from coordinator on every scheme-changing exit.
6. Keep `modeHandoff.ts` as the OW↔TB payload converter; extend payload with boss fields when TB schema gains them (can be a follow-up if TB bosses are required).

### 4.4 Save / load compatibility and migration

**Keep `PersistedSaveData` voyage-shaped.** Do not start serializing live `combat` / `openWorldFight` / `escapeState` in C1-1 implementation unless a later cycle explicitly wants mid-fight saves.

Rules:

1. Saves remain valid without new required fields.
2. Optional additive fields later: `saveSchemaVersion`, `lastSafeMode: 'exploration' | 'sailing'`, `openSeaNavalLite` (wanted tier + fleet ids) if sea progression must persist — today sea wanted resets on full page reload anyway because it is not in `PersistedSaveData`; decide explicitly in implementation:
   - **Option A (minimal):** on load/fresh voyage always `createInitialOpenSeaNavalState()` (fixes F5; documents that wanted is session-only until a naval persistence cycle).
   - **Option B:** persist a lite wanted/fleet slice into save (additive optional field; default on missing).
3. On every load: `phase='playing'`, null exclusive blobs, flush input, apply `isSailing` → exploration or sailing entry cleanup, `assertModeInvariants()`.
4. Never restore into `combat` / `naval` / `escape` half-initialized.
5. `fightingStyle` hydration already present on load; keep it.

---

## 5. Edge Cases, Failure Modes & Story-Arc Scenarios

### 5.1 Re-entrancy / double triggers

- Board key mash while escape evaluates: coordinator lock; second call no-ops.
- Toggle combat mode twice mid-charge: first call cancels charge and converts; second sees destination mode already active.
- Patrol spawn + manual naval start in same frame: guard mutual exclusion; prefer open-sea if already sailing with `inCombat` (until C1-4).

### 5.2 Defeat / flee / retry / reload

| Scenario | Required behavior |
| --- | --- |
| Defeat in Escape | Capture recovery → Exploration at Windward; clear escape; flush input |
| Retry Escape | Full escape exit cleanup + fresh `createEscapeState`; preserve party HP policy from engine |
| Defeat in Boss OW | Existing Windward recovery **or** Escape chain if trigger says so; never leave boss fight blob |
| Flee OW | Explicit policy: keep HP/resources per fighting-styles §3.4 flee note; write story outcome `fled` or leave encounter re-triggerable by design; clear fight; optional step-back from enemy |
| Reload mid Escape/Naval/Combat | Discard live encounter; restore voyage Explore/Sail only |
| Defeat in Boarding | Return to parent naval/open-sea with hull penalty; clear combat |
| Defeat in Dedicated Naval | Finish to sailing or title policy (define in impl: currently victory/defeat via finish helper) |

### 5.3 Mid-attack / mid-cutscene / DoTs

- OW charge during handoff: already cancelled with refund in `modeHandoff` — keep.
- DoTs/statuses: survive via handoff mapping; Escape enter should snapshot party statuses into crew vitals before wiping fight blobs.
- Story beat modal open during encounter start: clear modal (already done in several paths); coordinator always clears.
- Pause mid-DoT: freeze sim (`timePaused` / phase pause); on resume do not flush fight state; **do** flush input edges.

### 5.4 Control-scheme shift assessment (Proto?)

| Transition | Control change | Risk | Proto needed? |
| --- | --- | --- | --- |
| Explore ↔ Sail | WASD move → ship throttle/steer + sail gear | Already shipped | No |
| Explore ↔ OW combat | Adds J/K/L/I, dodge, lock-on | Already shipped; C1-2 kits | No |
| OW ↔ TB | Real-time → UI clicks / isometric | Handoff exists; input flush is a bugfix | No |
| Sail ↔ Open-sea HUD | Same sailing plus weapon sectors | Already shipped | No |
| Any → Boarding TB | Always TB deck | Refusal of OW handoff is correct | No |
| Any → Escape | Full UI mode, cinematic camera | UI/timers, not new twin-stick feel | No |
| Pause resume | Held-key / edge leakage | Cleanup fix | No |

**Verdict: No Proto slice for C1-1.** If implementation reveals that input-scheme handoff still feels wrong after `clearHeld` + edge flush, spin a tiny Proto then. Do not block the contract on one.

---

## 6. Step-by-Step Implementation Plan & Verification Matrix

### Phase A — Types & contract module

**Touch:** `src/game/modeTransition.ts` (new), optionally `src/game/simState.ts` helpers, type exports.  
**Accept:**

- Guard matrix encoded; unit tests for allowed/blocked edges.
- `buildPayloadFromStore` / `assertModeInvariants` pure tests.
- No gameplay change yet.

### Phase B — Central coordinator in store

**Touch:** `src/game/store.ts` (`transitionToMode`, wrap `setPhase`, `setCombatMode`, `startIslandEscape`, `startCombatEncounter`, `startNavalBattle`, boarding enter/exit, escape finish/retry, `resetNewVoyage`).  
**Accept:**

- F1 fixed: no raw phase change without cleanup.
- F3 fixed: exclusive blobs enforced.
- Existing C1-2 handoff still passes fighting-style / handoff expectations.
- `assertModeInvariants()` after each wrapped action in dev/test.

### Phase C — Exit cleanups & App/scene wiring

**Touch:** `src/game/input.ts` (export flush for justPressed); `src/App.tsx` (pause/quit call coordinator); scene only if a mode enter must reset a sim transient; HUD triggers remain but call store.  
**Accept:**

- F4 fixed: no phantom attacks after combat→explore or pause→resume.
- Escape enter forces locomotion flags consistent (F9).
- Conditional layers still mount/unmount cleanly; no new rAF leaks.

### Phase D — Save/load & story-arc guards

**Touch:** `saveGame` / `loadGame` / cloud slot load / `resetNewVoyage`; optional lite `openSeaNaval` persistence decision (A or B in §4.4).  
**Accept:**

- F2 fixed: load never leaves orphan combat/naval/escape.
- F5 fixed: fresh voyage resets sea state (or intentionally persists lite slice).
- Story path island → boss → escape → sail exercised manually or via integration test harness.

### Phase E — Verification matrix

| ID | Test / invariant |
| --- | --- |
| V1 | Exclusive blob invariant holds after every public transition action |
| V2 | OW↔TB handoff preserves HP, resources, statuses, CDs (existing converter tests + store wiring) |
| V3 | Boarding rejects OW handoff |
| V4 | Escape enter clears navalBattle + OW/TB + flushes input |
| V5 | Pause→resume does not fire buffered `justPressed` |
| V6 | Load mid-fake-combat (test harness sets blobs, then load) yields clean playing |
| V7 | resetNewVoyage zeros openSeaNaval wanted/vessels (or restores persisted lite) |
| V8 | openWorldFlee policy documented and asserted (story flag or intentional re-trigger) |
| V9 | Story arc smoke: explore → OW boss → escape → sail → open-sea board → settle → dock |
| V10 | `git` / lint: no accidental persistence of live combat in save JSON |

**Dependency order:** A → B → C → D → E. C1-4 (canonical naval) can land later; this contract keeps both naval paths legal but exclusive.

---

## 7. Google AI Studio Prompt Draft

> Self-contained draft for Jah-Piece PM to refine into `docs/product/prompts/mode-transition-contract-aistudio.md`. Do not treat this draft as the final prompt file.

---

**Prompt title:** Jah-Piece C1-1 — Implement Mode-Transition Coordinator & Contract

**Role:** You are implementing the mode-transition contract for Azure Horizon: Grand Sea Chronicles (`jah-piece`), a React 19 + React Three Fiber + Zustand browser game.

**Read first:**

1. `docs/product/specs/mode-transition-contract.md` (this spec) — full audit + target contract.
2. `docs/product/roadmap.md` Pillar 4 and C1-1.
3. `docs/product/specs/crew-class-fighting-styles.md` §3.4–3.5 — combat handoff parity must not regress.
4. Live code: `src/game/store.ts`, `src/game/simState.ts`, `src/game/modeHandoff.ts`, `src/game/input.ts`, `src/App.tsx`, `src/scene/OceanWorld.tsx`.

**Goal:** Unify mode transitions so story arcs move cleanly between exploration, sailing, open-sea naval, dedicated naval, open-world combat, turn-based combat, boarding, escape, and boss fights without dropping party/ship/story state or leaking input/sim transients.

**Non-goals:**

- Do not redesign class kits, naval balance, or escape puzzles.
- Do not add mid-fight save serialization unless explicitly extending `PersistedSaveData` with optional lite sea fields.
- Do not add a new `phase: 'boss'`.
- Do not enable boarding → open-world handoff.

**Implement:**

1. Add `src/game/modeTransition.ts` with `GameMode`, guard matrix, `TransitionPayload` builders, `ModeExitCleanup`, and `assertModeInvariants`.
2. Add `transitionToMode` to the Zustand store; route existing transition actions through it.
3. Fix cleanup: input flush on scheme change; exclusive blob clearing; `resetNewVoyage` sea reset; loadGame/cloud load full teardown.
4. Keep `modeHandoff.ts` as OW↔TB converter; call it from the coordinator when toggling combat modes mid-fight.
5. Preserve C1-2 behavior: HP, positions, fightingStyle resources, statuses, cooldowns across OW↔TB.

**Acceptance checks:**

- Run through verification matrix V1–V10 in the spec.
- Manual smoke: island explore → open-world skirmish → toggle turn-based → toggle back → win → (if triggered) escape → sail → open-sea engage → board → settle → dock.
- Confirm saves from before this change still load into clean exploration/sailing.
- `tsc --noEmit` clean.

**Out of scope for this prompt:** C1-4 naval canonicalization decision; new Proto slice; World Government content.

---

## Appendix A — File map (audit touchpoints)

| Path | Role in transitions |
| --- | --- |
| `src/game/store.ts` | `AppPhase`, mode blobs, all transition actions, save/load |
| `src/game/simState.ts` | Mutable transforms, camera, dodge, companions |
| `src/game/modeHandoff.ts` | OW ↔ TB converter (C1-2) |
| `src/game/input.ts` | Held keys / edges; blur clear only |
| `src/game/escapeEngine.ts` | Escape state machine |
| `src/game/navalEngine.ts` | Dedicated naval + boarding carryover |
| `src/game/openSeaNavalEngine.ts` | Seamless sea combat + settlement |
| `src/game/combatEngine.ts` | TB combat + ship-deck |
| `src/game/openWorldCombat.ts` | OW fight + boss test fight |
| `src/game/storyEngine.ts` | Beat advance + combat writeback |
| `src/game/variations.ts` | Boss archetypes / feel presets |
| `src/App.tsx` | Overlay mount + Escape/pause keys |
| `src/scene/OceanWorld.tsx` | Phase camera/sim gates + layer mounts |
| `src/scene/OpenSeaNavalLayer.tsx` | Open-sea VFX/sync |
| `src/scene/IslandChunk.tsx` | Geo dispose on unmount |
| `src/components/*Hud.tsx` | Mode UI triggers |

## Appendix B — Relationship to sibling cycles

| Cycle | Relationship |
| --- | --- |
| C1-2 Fighting styles / `0fc331a` | Combat handoff converter exists; this contract wraps it and extends envelope to all modes |
| C1-3 Crew swap control | Orthogonal; swap stays inside Explore/OW; coordinator must not reset `activeCrewId` unless KO handoff demands |
| C1-4 Canonical naval | This contract keeps both naval paths exclusive-capable; C1-4 decides which campaign path remains |
| C1-5 Boss encounter mode | Boss stays logical subtype until C1-5 defines arena phase polish; payload already reserves boss fields |

---

_End of C1-1 depth specification._

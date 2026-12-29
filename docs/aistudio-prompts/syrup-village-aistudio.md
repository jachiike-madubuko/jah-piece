# Google AI Studio Prompt: Syrup Village (East Blue arc 3)

**How to use:** paste everything below the line into Google AI Studio with the current `main` branch of `jachiike-madubuko/jah-piece` loaded as project context. This prompt is self-contained. **Prerequisite:** the Romance Dawn + Orange Town slice (`arc-romance-dawn-orange-town`) is already built, including the shared foundations it added (arc progress keyed by arc id, side-story unlock flags, island display-name helper, found boats, free story recruitment, save migration).

---

## ROLE AND GOAL

You are implementing a story feature in Jah-Piece, a 3D React + Three.js + Zustand web game set in the One Piece world.

**Goal:** add **Syrup Village** (manga chapters 22–41) as the next main story arc after Romance Dawn + Orange Town. Jahffy, Zoro, and Nami arrive on a found boat looking for a real ship. They meet **Usopp** and the Usopp Pirates. Kaya's butler "Klahadore" is **Captain Kuro** of the Black Cat Pirates in disguise. The crew helps Usopp set up **playable barricade defenses** on the beach, beats Jango and the Nyaban Brothers, and defeats Kuro in a full boss fight. Kaya gives the crew the **Going Merry**, the first named crew ship. **Usopp joins** as sniper. The arc unlocks the Saga I side story **Ashes of the Crimson Wake**.

## LOCKED DESIGN DECISIONS

1. One open world. No campaign / free-roam split. Title screen stays Set Sail, Battle Arena, Continue Voyage.
2. Captain name in story copy is **"Jahffy"**.
3. Syrup Village remaps **`saltspire-outpost`**. No new island ids.
4. **Going Merry** is granted at `beat-sv-merry-gift` and starts **clean**. Found-boat fittings do not carry over. The found boat and its fittings are gone.
5. Usopp fully joins at `beat-sv-usopp-join`. Do not remap `orrin-keel` or `flint-hawk` to Usopp.
6. Nami is already a full crew member from Orange Town.
7. **Usopp's barricade plan is playable.** **Kuro is a full C1-5 boss.**
8. Escape the Island does not start after Kuro.
9. Ashes of the Crimson Wake (`arc-saltspire-ashes`) unlocks when Syrup Village is complete.
10. Level band **7–10, tentative**. Under-level players may still play, at higher difficulty.
11. Crew swap keeps existing slot keys. A swap-in tag attack uses only one button, K / R1.

## CURRENT CODE YOU MUST BUILD ON (verified on `main`, plus the previous slice)

From `main`:

- `src/data/story.json`, `src/data/schema.ts` (`StoryArcData`, `StoryBeatData`, `StorySaveState`, `OdaPhaseKind`), `src/game/storyEngine.ts` (`advanceStoryBeat`, `syncStoryAvailability`, `handleCombatStoryWriteback`, `isBeatUnlocked`, `validateStoryReferences`).
- `src/game/store.ts`: `ShipState`, `installShipUpgrade`, `launchStoryBeatEncounter`, `startCombatEncounter`, `applyStoryCombatOutcome`, `bossRetryPrompt`, `retryBossEncounter`, `applyLoadedVoyage`, `triggerPostBossEscapeOrDefer` (internal).
- `src/game/bossEncounter.ts`: `BossEncounterRuntime`, `BOSS_ENCOUNTER_SPECS`, `createBossEncounterRuntime`, `BOSS_AERIAL_CLEAR_RING_Y`, `BOSS_AERIAL_CLEAR_CONE_Y`, `BOSS_AERIAL_CLEAR_WAVE_Y`. `BossArchetypeId` (`src/game/variations.ts`) starts as `'vane_titan' | 'redwake_duelist' | 'marrow_bulwark'`.
- `src/game/modeHandoff.ts`: `MODE_HANDOFF_SECONDS_PER_TURN = 4.0`, `secondsToTurns`, `turnsToSeconds`, `convertOpenWorldFightToTurnBased`, `convertTurnBasedToOpenWorldFight`.
- `src/data/buildables.json`: buildable `"barricade"` ("Fortified Cover Wall"); `shipUpgrades` `upg-reinforced-hull`, `upg-storm-sails`.
- `src/data/islands.json`: `saltspire-outpost` zones `ss-frost-harbor`, `ss-glacier-ridge`, `ss-thermal-seam`, `ss-sun-garrison`.
- `src/data/crew.json`: sniper `flint-hawk` (`fightingStyle: 'crows-nest-marksman'`) is a good template for Usopp's row.

From the previous slice (confirm they exist before you start; if any is missing, add it as the previous prompt described):

- Saga `saga-east-blue`; arc `arc-romance-dawn-orange-town`; flag `east_blue_slice_rd_ot_complete`.
- `StorySaveState.arcStoryStates` keyed by arc id, and helper `isArcComplete(story, arcId)`.
- `StoryArcData.kind` and `sideStoryUnlockFlag`; flag `side_ashes_unlocked` reserved for this arc.
- Island display-name helper (`getIslandDisplayName`, `getZoneDisplayName`).
- `ShipState.activeVesselKind`, `foundBoatId`, `vesselSerial`, `FOUND_BOAT_POOL`, `replaceFoundBoat`.
- `recruitStoryCrewMember(crewId)` (free story recruitment).
- `migrateVoyageSave(parsed)` and the no-escape encounter list in `triggerPostBossEscapeOrDefer`.
- `BossEncounterRuntime.fruitRuntime` and the boss runtime handoff pattern from Buggy.

## STORY DATA

### Arc row

`arc-syrup-village`: `sagaId: 'saga-east-blue'`, `order: 2`, `kind: 'spine'`, `primaryIslandId: 'saltspire-outpost'`, `islandIds: ['saltspire-outpost']`, `resolutionKind: 'rescue'`, `startsOnLanding: true`, `endsOnDeparture: true`.

### Island presentation

| Canon place | Island / zone |
| --- | --- |
| Syrup Village harbor and approach | `saltspire-outpost` / `ss-frost-harbor` |
| Village streets, Usopp Pirates turf | `ss-thermal-seam`, `ss-glacier-ridge` |
| Kaya's mansion | `ss-sun-garrison` (interior presentation) |
| Front beach and cliff path | `ss-frost-harbor` beach strip |

Show "Syrup Village" for `saltspire-outpost` on the canon layer. When Ashes of the Crimson Wake is the active arc there, show "Saltspire Outpost".

### Phases and beats

All beats use `arcId: 'arc-syrup-village'`. Each beat requires `beat_done` on the previous beat unless noted.

| Phase | phaseKind | order | Beat | Island / zone | Encounter | Effects and notes |
| --- | --- | --- | --- | --- | --- | --- |
| `p-sv-01` | land | 1 | `beat-sv-landfall` | `ss-frost-harbor` | none | Requires `beat_done: beat-ot-depart`. Found boat docks. Usopp Pirates fake ambush gag. `set_flag: sv_landed`. |
| `p-sv-02` | meet_core_cast | 2 | `beat-sv-usopp-meet` | `ss-glacier-ridge` | none | Jahffy recognizes Yasopp's son. `set_flag: sv_usopp_met`. |
| `p-sv-03` | learn_wound | 3 | `beat-sv-klahadore-wound` | `ss-sun-garrison` | none | Klahadore's manners, Kaya sick in bed, night eavesdrop on Kuro and Jango. `set_flag: sv_klahadore_revealed`. |
| `p-sv-04` | villain_targets_crew | 4 | `beat-sv-jango-reveal` | `ss-frost-harbor` | `enc-sv-jango` | Night fight with Jango. `set_flag: sv_jango_beaten`. |
| `p-sv-05` | crew_split | 5 | `beat-sv-usopp-plan` | `ss-frost-harbor` beach | none (defense objective) | Playable barricade defense. Sets `sv_usopp_plan_success` on success. Always advances. |
| `p-sv-06` | parallel_fights | 6 | `beat-sv-nyaban` | `ss-frost-harbor` beach | `enc-sv-nyaban` | Buchu and Sham. `set_flag: sv_nyaban_beaten`. |
| `p-sv-07` | bond | 7 | `beat-sv-usopp-plea` | `ss-sun-garrison` | none | Usopp asks Jahffy to save Kaya and the village. `set_flag: sv_usopp_plea`. |
| `p-sv-08` | captain_fight | 8 | `beat-sv-kuro-boss` | `ss-frost-harbor` beach | `enc-sv-kuro-boss` | Full C1-5 boss. `set_flag: sv_kuro_defeated`. |
| `p-sv-09` | feast | 9 | `beat-sv-merry-gift` | `ss-frost-harbor` | none | Kaya and butler Merry present the Going Merry. Grant the Merry (see Ship). `set_flag: vessel_going_merry_owned`. |
| `p-sv-10` | departure | 10 | `beat-sv-usopp-join` | `ss-frost-harbor` | none | Usopp joins: `recruitStoryCrewMember('usopp')`. First Merry sail. `set_flag: side_ashes_unlocked`. `unlock_island: cinderwake-reef`. |

The spec also names a `beat-sv-depart`. Merge it into `beat-sv-usopp-join` so the arc has one departure beat. `advanceStoryBeat` marks the arc departed on a departure beat, so only the last beat uses `phaseKind: 'departure'`.

### Other rows

- `recruitmentArcs`: `rec-usopp`, `characterId: 'usopp'`, steps on `beat-sv-usopp-meet`, `beat-sv-usopp-plea`, `beat-sv-usopp-join`. Add `wound-usopp-courage` and `dream-usopp`.
- `antagonists`: `ant-kuro` (rank `arc_boss`), `ant-jango`, `ant-nyaban` (lieutenants).
- `fightMatchups`: `match-sv-nyaban` (Zoro vs Nyaban), `match-sv-kuro` (Jahffy vs Kuro).
- New crew row `usopp`: name "Usopp", role `sniper`, `fightingStyle: 'crows-nest-marksman'`, `recruited: false`, `recruitCostGold: 0`, `weaponId: 'wpn-flintlock'`, level about 6.
- Encounters: `enc-sv-jango`, `enc-sv-nyaban`, `enc-sv-kuro-boss`, `enc-sv-beach-defense` (barricade waves), all `islandId: 'saltspire-outpost'`. Enemies: `enemy-jango`, `enemy-buchu`, `enemy-sham`, `enemy-kuro`, `enemy-black-cat-grunt`.

## MECHANICS

### Entry gate

Syrup story beats stay locked until `beat-ot-depart` is complete. The player may sail to `saltspire-outpost` earlier and explore. Locked markers show the tip "Finish your business in Orange Town first."

### Jango (`enc-sv-jango`)

Mid-boss. Hypnosis cone telegraph, windup 1.2 s. A fighter caught in the cone gets 2 hypnosis stacks: input response slowed by 30% for 4 s. Not a three-phase boss. Flee allowed.

### Usopp's barricade plan (`beat-sv-usopp-plan`), playable

- The player places up to **4 barricades** on marked slots along the slope path from the beach. Use the existing buildable `"barricade"` look, but plan barricades are free and exist only for this objective.
- The player assigns crew posts: each recruited crew member can be posted at one barricade or kept with the player.
- Then **3 waves** of Black Cat grunts (`enc-sv-beach-defense`) climb the slope. Each barricade has 120 HP. Grunts attack barricades in their way.
- **Success** (`sv_usopp_plan_success`): at least 2 barricades still stand and Usopp is not knocked out after wave 3.
- **Soft failure:** otherwise the plan fails, but the beat still completes. Failure makes Kuro's phase 2 longer (see below). Show "The barricades fell, but the village still stands behind you."
- If Usopp is knocked out during the defense, count it as plan failure. Never block the arc.

### Nyaban Brothers (`enc-sv-nyaban`)

Pair fight. Staggering one brother for 3 s exposes the other (+30% damage taken). Encourage swapping to Zoro with a prompt.

### Captain Kuro boss (`enc-sv-kuro-boss`)

- C1-5 overlay, `entrySource: 'story'`, auto lock-on, `allowFlee: false`. Archetype: add `'kuro_silent_claw'`, leaning on `redwake_duelist` mobility. Starting HP about 1.25× Buggy.
- Phase 1 (100–66%): measured claw cone telegraphs and Black Cat adds.
- Phase 2 (66–33%): **Shakushi** dash chains. Line and wave telegraphs with very short windups (0.45 s). Wave clears need the existing aerial dodge rules. If `sv_usopp_plan_success` is false, phase 2 adds one extra dash chain per cycle.
- Phase 3 (33–0%): gloves off (`glovesOff: true`). Multi-image feint: `imageCount` 3 images, only `realImageIndex` has a real hitbox. Hitting a fake image does nothing. Kuro's phase shift shout gives him a short invulnerability window (existing `invulnRemaining`).
- **Usopp assist window:** in phase 3, every 18 s Usopp fires a star shot that pins Kuro for 3 s (open world) or 1 turn (turn-based), opening a punish window. If the plan failed, the window comes every 26 s.
- Defeat: retry from phase 1 via `bossRetryPrompt`.
- **Escape after victory: off.** Add `enc-sv-kuro-boss` to the no-escape encounter list.

#### `KuroShakushiRuntime`

Attach as optional `BossEncounterRuntime.fruitRuntime` variant (rename the union if needed, for example `bossGimmickRuntime`, but keep Buggy's fields working).

```ts
interface KuroShakushiRuntime {
  kind: 'shakushi';
  dashActive: boolean;
  realImageIndex: number;
  imageCount: number;
  hypnosisStacksOnParty: number;
  usoppAssistRemainingSec: number;
  usoppAssistRemainingTurns: number;
  glovesOff: boolean;
}
```

Handoff: deep-copy the whole object on open world ↔ turn-based conversion. Convert `usoppAssistRemainingSec` and `usoppAssistRemainingTurns` with `MODE_HANDOFF_SECONDS_PER_TURN` (4.0). Keep `realImageIndex` identical across the switch so the real image does not change mid-feint. A round trip that drops these fields is a release blocker. Add a unit test.

### Ship: found boat to Going Merry

- On `beat-sv-merry-gift`: set `ship.activeVesselKind = 'going_merry'`, `ship.name = 'Going Merry'`, `ship.upgradesInstalled = []`, `maxHull: 100`, `baseSpeed: 15`, `cannonPower: 14`, refill hull. Clear `foundBoatId`.
- Do not copy any found-boat fittings. If the found boat was lost earlier, still grant the Merry.
- Toast: "Kaya gives you the Going Merry! She starts fresh, with no fittings from your old boat."
- `upg-reinforced-hull` and `upg-storm-sails` become installable on the Merry through the existing shipyard (`installShipUpgrade`). Do not auto-install them.
- While `activeVesselKind === 'going_merry'`, `replaceFoundBoat` must not run.
- Save migration: saves that already own the Merry keep it. Saves on found boats are unchanged.

### Crew

Usopp joins at `beat-sv-usopp-join`. Show a short sniper kit hint. If the player tries to sail off before the join beat, show "Wait for the feast. Usopp wants to say goodbye." and keep the depart beat available. Do not hard-lock sailing.

### Side story

When `beat-sv-usopp-join` completes, set `side_ashes_unlocked`. Ashes beats become available under the existing side-story rules. Syrup flags (`sv_*`) and Ashes flags (`ss_*`) are separate. Completing one arc must not mark the other departed.

## UI COPY

- Landfall title: "Syrup Village: The Boy Who Cried Pirates".
- Plan objective: "Help Usopp build the barricades" / "Defend the slope".
- Kuro feint hint (first time): "Only one Kuro is real."
- Merry gift: "Kaya gives you the Going Merry! She starts fresh, with no fittings from your old boat."
- Usopp join toast: "Usopp joined your crew as sniper!"
- Side story toast: "Side Story unlocked: Ashes of the Crimson Wake."
- All narrative text uses "Jahffy".

## EDGE CASES

1. Arrive at Saltspire before Orange Town is done: explore freely, Syrup beats locked.
2. Under level 7: allowed, enemies hit harder.
3. Found boat lost before the Merry gift: Merry still granted.
4. Usopp knocked out during the barricade plan: plan fails softly, Kuro phase 2 harder, arc still completable.
5. Save during Kuro: load returns with the encounter uncleared.
6. Dual layer on Saltspire: Syrup and Ashes flags and arc states stay separate.
7. Old saves that already completed Ashes keep it unlocked (grandfathering from the previous slice).

## ACCEPTANCE CHECKLIST

- [ ] Syrup plays on `saltspire-outpost` with no new island id, shown as "Syrup Village".
- [ ] Syrup beats locked until `beat-ot-depart`.
- [ ] Barricade plan is playable: place up to 4 barricades, assign posts, survive 3 waves. Success sets `sv_usopp_plan_success`. Failure still advances.
- [ ] Jango hypnosis and Nyaban pair work.
- [ ] Kuro is a full three-phase boss with Shakushi dashes, feint images, and Usopp assist windows. Retry works. No Escape after.
- [ ] Kuro open world ↔ turn-based keeps `KuroShakushiRuntime` (unit test).
- [ ] Going Merry granted clean: no found-boat fittings, name "Going Merry", `vessel_going_merry_owned` set.
- [ ] Usopp recruited free of gold, sniper swap works.
- [ ] `side_ashes_unlocked` set on departure. Ashes available. Dual-layer flags safe.
- [ ] Save, reload, cloud load keep progress. Old saves load.
- [ ] Title screen unchanged. `npm run lint` and tests pass.

## DO NOT

- Do not add a new `AppPhase` or `GameMode`.
- Do not add a campaign / free-roam split or title screen choices.
- Do not add new island ids.
- Do not carry found-boat fittings into the Merry.
- Do not remap `flint-hawk` or `orrin-keel` to Usopp.
- Do not make the barricade plan a cutscene, and do not let its failure block the arc.
- Do not start Escape after Kuro.
- Do not write "Luffy" in new copy.
- Do not break saves.

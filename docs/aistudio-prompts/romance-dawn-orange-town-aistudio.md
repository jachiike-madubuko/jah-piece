# Google AI Studio Prompt: Romance Dawn + Orange Town (East Blue first slice)

**How to use:** paste everything below the line into Google AI Studio with the current `main` branch of `jachiike-madubuko/jah-piece` loaded as project context. This prompt is self-contained. It includes every design decision you need, so you do not need any other design document.

---

## ROLE AND GOAL

You are implementing a story feature in Jah-Piece, a 3D React + Three.js + Zustand web game set in the One Piece world, with D&D-style tactical combat and Black Flag-style naval combat.

**Goal:** add the first canon story slice, **Romance Dawn (manga chapters 1–7) plus Orange Town (chapters 8–21)**, as the main story spine of the one open world. A new voyage starts with the captain, **Jahffy**, alone on a small found boat at Foosha Village. He frees Koby from Alvida, recruits **Roronoa Zoro** at Shells Town after beating **Captain Morgan**, sails to Orange Town, meets **Nami**, beats Mohji and Richie and Cabaji, and defeats **Buggy the Clown**. Nami **fully joins the crew** when the crew leaves Orange Town. The slice ends with Jahffy, Zoro, and Nami on found boats, and it unlocks the old Saga I arc "The Taxman's Tide" as an optional side story.

This is the first of five East Blue prompts. Later prompts (Syrup Village, Baratie, Arlong Park, Loguetown) build on the systems you add here, so build the shared foundations cleanly.

## LOCKED DESIGN DECISIONS (do not change)

1. **One open world.** There is no campaign mode and no free-roam mode. The title screen keeps exactly three entries: Set Sail, Battle Arena, Continue Voyage. Main story missions run inside the same world and the same save.
2. **Progress gates** are crew level (soft: under-level players may try, at extreme difficulty), ship (hard), and main story missions (hard). This slice adds no regional gate. Reverse Mountain is only foreshadowed.
3. **Captain name in all story copy is "Jahffy".** Never write "Luffy" in new copy.
4. **Ship ladder:** random **found boats** early, then the **Going Merry** (Syrup Village, later prompt), then the **Thousand Sunny** (much later). Do not use "Dawnbreaker" or any other permanent ship name in new copy for the early game.
5. **Found-boat fittings are spend-only.** Upgrades apply only to the active found boat. When that boat is lost, sunk, abandoned, or replaced, its fittings are gone. Nothing banks into the Merry.
6. **Foosha Village and Shells Town remap `windward-cay`. Orange Town remaps `coralhaven-atoll`.** Add no new island ids.
7. **Nami fully joins the crew at Orange Town** (on departure). Arlong Park, later, is her personal arc, not her join.
8. **One story arc id** for the combined slice: `arc-romance-dawn-orange-town`. Do not add `arc-romance-dawn` or `arc-orange-town`.
9. **The three existing Saga I arcs become optional side stories.** Each unlocks only after its matching canon arc is complete. The Taxman's Tide (`arc-windward-tide`) unlocks when this slice is complete.
10. **Crew swap and tag-in:** crew swap keeps the existing slot keys. A swap-in tag attack, if one exists, uses only **one** button: **K** on keyboard and **R1** on DualSense. Do not add a second tag-in button.
11. Escape the Island does **not** start after Morgan or after Buggy.

## CURRENT CODE YOU MUST BUILD ON (verified on `main`)

Read these before editing:

- `src/data/story.json` (schemaVersion "4.0.0"). Top-level tables: `sagas`, `arcs`, `phases`, `beats`, `questlines`, `antagonists`, `fightMatchups`, `crewSplitGroups`, `wounds`, `dreams`, `recruitmentArcs`, `seaRoutes`, `routeGates`, `poneglyphClues`, `arcOutcomes`, and others. Today it has one saga, `saga-suncrest-horizon`, and three arcs: `arc-windward-tide` (order 1, primary island `windward-cay`), `arc-saltspire-ashes` (order 2, `saltspire-outpost`), `arc-bastion-seagate` (order 3, `bastion-shoal`). There are 34 phases and 17 beats.
- `src/data/schema.ts`: `StoryArcData` (has `order`, `primaryIslandId`, `islandIds`, optional `unlockRequiresArcId`, `unlockRequiresRouteId`), `ArcPhaseData`, `StoryBeatData` (has `districtZoneId`, `encounterId`, `conditions`, `effects`, `choices`), `OdaPhaseKind`, `StoryConditionKind` (`beat_done`, `flag_set`, `crew_recruited`, `encounter_cleared`, `island_visited`, `bounty_min`, `clue_deciphered`, `wound_resolved`, `relationship_min`, `arc_outcome`), `StoryEffectKind`, `StorySaveState` (`activeSagaId`, `activeArcId`, `beatStates`, `islandStoryStates`, `recruitmentStates`, `worldFlags`, `unlockedRoutes`, ...), `FightingStyleId`, `CrewRole`.
- `src/game/storyEngine.ts`: `validateStoryReferences`, `createInitialStorySaveState`, `evaluateCondition`, `isBeatUnlocked`, `syncStoryAvailability`, `getActiveStoryBeat`, `advanceStoryBeat`, `handleCombatStoryWriteback`, `evaluateRouteGate`, `computeRecruitmentReadiness`.
- `src/game/store.ts`: `AppPhase` (`'title' | 'playing' | 'paused' | 'combat' | 'naval' | 'escape' | 'gameover'`), `SAVE_STORAGE_KEY = 'azure_horizon_pirate_rpg_save_v1'`, `PersistedSaveData` (embeds the whole `db`, including `db.story`, plus `ship` and `story`), `applyLoadedVoyage`, `saveGame`, `loadGame`, `resetNewVoyage`, `createDefaultShip` (name `'Dawnbreaker'`), `ShipState` (`name`, `hull`, `maxHull`, `baseSpeed`, `cannonPower`, `upgradesInstalled`), `installShipUpgrade`, `recruitCrewMember` (charges `recruitCostGold`), `openStoryBeatModal`, `closeStoryBeatModal`, `completeStoryBeat`, `launchStoryBeatEncounter`, `startCombatEncounter`, `applyStoryCombatOutcome`, `setCombatMode`, `setActiveCrewMember`, `bossRetryPrompt`, `retryBossEncounter`, `pendingPostBossEscapeIslandId`, and the internal `triggerPostBossEscapeOrDefer`.
- `src/game/modeTransition.ts`: `GameMode`, `TransitionReason`, `checkTransitionAllowed`, `planExitCleanup`. `src/game/store.ts` owns the internal `transitionToMode` coordinator. All mode changes go through it.
- `src/game/bossEncounter.ts`: `BossEncounterRuntime`, `BossEncounterSpec`, `BOSS_ENCOUNTER_SPECS`, `createBossEncounterRuntime`, `inferBossArchetypeId`, `getTargetPhaseForHpRatio`, `applyBossPhaseTransition`. `BossArchetypeId` in `src/game/variations.ts` is `'vane_titan' | 'redwake_duelist' | 'marrow_bulwark'`.
- `src/game/modeHandoff.ts`: `MODE_HANDOFF_SECONDS_PER_TURN = 4.0`, `secondsToTurns`, `turnsToSeconds`, `convertOpenWorldFightToTurnBased`, `convertTurnBasedToOpenWorldFight`. Turn-based combat keeps world XYZ positions. There is no grid.
- `src/game/escapeEngine.ts`: `evaluateEscapeTrigger` returns `shouldTrigger: true` with reason `'post-boss-pursuit'` after a boss win unless the island is allied.
- `src/game/gomuCombat.ts`: Gomu captain kit helpers (`isGomuUser`, Gear state, combo). `src/game/combatHitFeedback.ts`: `resolveCombatDamageType` (visual colors only, not gameplay damage classes).
- `src/game/controlBindings.ts`: `power1` is `KeyK` and DualSense button 5 (R1) in the default preset. `crewSlot1`–`crewSlot4` are `Digit1`–`Digit4` and D-pad. `src/game/input.ts` exposes `swapCrewIndexJustPressed`, handled in `src/scene/OceanWorld.tsx`.
- `src/game/variations.ts`: `getBeatWorldAnchor` places a beat's world marker from `locationIslandId` and `districtZoneId`. `src/scene/OceanWorld.tsx` auto-opens the active beat modal near its anchor.
- `src/components/StoryBeatModal.tsx`, `src/components/CampaignDrawer.tsx`, `src/components/TitleOverlay.tsx`, `src/components/GameHud.tsx`.
- Data: `src/data/islands.json` (ids `windward-cay`, `saltspire-outpost`, `coralhaven-atoll`, `cinderwake-reef`, `bastion-shoal`; zones `wc-harbor-quay`, `wc-tavern-quarter`, `wc-amber-divide`, `wc-beacon-heights`, `ch-sun-pier`, `ch-bazaar-ring`, `ch-drydock-basin`, `ch-kettle-grove`), `src/data/crew.json` (captain `capt-rowan` named "Capt Jahffy", `fightingStyle: 'gomu'`, `recruited: true`, level 2; `kaelen-voss`, `mira-solis`, `tomas-galley`, `orrin-keel`, `sable-lin`, `flint-hawk`, `lyra-chord`, all `recruited: false`), `src/data/encounters.json`, `src/data/enemies.json`, `src/data/buildables.json` (`shipUpgrades`: `upg-reinforced-hull`, `upg-storm-sails`, `upg-bronze-cannons`, `upg-grappling-ram`, `upg-seastone-keel`, `upg-heavy-mortar`), `src/data/weapons.json`, `src/data/database.ts` (`createSeedDatabase`).

### Code facts that shape this build

1. **Saves embed the database.** `PersistedSaveData.db` stores `db.story`, `db.crew`, `db.encounters`, and `db.enemies`. A loaded old save will not contain new story rows unless you merge them from the seed. See "Save migration".
2. **Arc progress is keyed by island.** `StorySaveState.islandStoryStates` is a record keyed by `arc.primaryIslandId`. `createInitialStorySaveState`, `syncStoryAvailability`, `advanceStoryBeat`, and `evaluateRouteGate` all read it that way, and `CampaignDrawer.tsx` does too. Two arcs on the same island (this slice and The Taxman's Tide both use `windward-cay`) would overwrite each other's status.
3. **The first arc is the lowest `order`.** `createInitialStorySaveState` sets `activeArcId` to the lowest-order arc, today `arc-windward-tide`. `beat-wc-land` has no conditions, so it is available at the start.
4. **Post-boss Escape is on by default.** `triggerPostBossEscapeOrDefer` starts Escape the Island after any non-lab boss win on a non-allied island. `windward-cay` is neutral and `coralhaven-atoll` is allied, so Morgan would trigger Escape unless you suppress it.
5. **Recruitment costs gold.** `recruitCrewMember` refuses if gold is below `recruitCostGold`. Story joins must be free.
6. **`unlockRequiresArcId` is data only.** No code reads it today.
7. **Leveling:** crew `level = max(level, floor(xp / 150) + 1)`. The captain starts at level 2.

## SHARED FOUNDATIONS (build these in this slice)

### F1. East Blue saga and arc order

- Add saga `saga-east-blue` to `story.json` `sagas`: title "East Blue", destination for now `coralhaven-atoll`. Keep `saga-suncrest-horizon`.
- Add arc `arc-romance-dawn-orange-town` with `sagaId: 'saga-east-blue'`, `order: 1`, `primaryIslandId: 'windward-cay'`, `islandIds: ['windward-cay', 'coralhaven-atoll']`, `resolutionKind: 'liberation'`, `startsOnLanding: true`, `endsOnDeparture: true`.
- Move the Saga I arcs to orders 11 (`arc-windward-tide`), 12 (`arc-saltspire-ashes`), 13 (`arc-bastion-seagate`). Later East Blue arcs will take orders 2–5. Keep their ids, content, and beats.
- A new voyage must start with `activeSagaId: 'saga-east-blue'` and `activeArcId: 'arc-romance-dawn-orange-town'`.

### F2. Arc progress keyed by arc id

- Add optional `arcStoryStates?: Record<string, SaveIslandStoryState>` to `StorySaveState`, keyed by **arc id**. Keep `islandStoryStates` for backward compatibility.
- Write arc status (`locked`, `active`, `resolved`, `departed`) to `arcStoryStates[arc.id]`. Mirror it into `islandStoryStates[arc.primaryIslandId]` only when no other arc on that island is the active one, so old UI keeps working.
- Change `syncStoryAvailability`, `advanceStoryBeat`, `evaluateRouteGate`, `getUnlockedOffscreenEvents`, and `CampaignDrawer.tsx` to read arc status from `arcStoryStates` first, falling back to `islandStoryStates` for old saves.
- An arc is **complete** when its departure-phase beat is completed. Add one helper, for example `isArcComplete(story, arcId)`, and use it everywhere a completion check is needed.

### F3. Side-story unlocks

- Add optional `kind?: 'spine' | 'side'` and `sideStoryUnlockFlag?: string` to `StoryArcData`. Mark the three Saga I arcs `kind: 'side'`. Mark East Blue arcs `kind: 'spine'`.
- Side story unlock flags: `side_taxmans_tide_unlocked` (set by `beat-ot-depart`), `side_ashes_unlocked` (Syrup Village, later), `side_seagate_unlocked` (Loguetown, later).
- While a side story is locked, all of its beats stay `locked`, even beats with no conditions such as `beat-wc-land`. Enforce this in `isBeatUnlocked` (or `syncStoryAvailability`) by checking the arc's `sideStoryUnlockFlag`.
- Keep the existing Saga I route gates (`gate-windward-saltspire`, `gate-saltspire-bastion`) working as they do now once the side stories are unlocked.
- In `CampaignDrawer.tsx`, list spine arcs first under "East Blue", then side stories under "Side Stories", with locked side stories shown as locked and the unlock hint "Complete Romance Dawn & Orange Town" (and the matching text for later arcs).

### F4. Island presentation remap (display only)

- Add a small presentation helper, for example `getIslandDisplayName(islandId, story)` and `getZoneDisplayName(zoneId, story)`, that returns the canon place name for the current story layer. Do not rename ids and do not edit `islands.json` ids.
- `windward-cay`: show "Foosha Village" for `wc-harbor-quay` and `wc-tavern-quarter`, and "Shells Town" for `wc-beacon-heights` and `wc-amber-divide`. The island label can read "Foosha Village & Shells Town".
- `coralhaven-atoll`: show "Orange Town" while the Orange Town segment is active or complete.
- When a Saga I side story is the active arc on that island, show the original Suncrest names for that side story's markers and log entries. Canon flags and side-story flags must never overwrite each other.
- Use the helper in the HUD location badge, map labels, story modal location line, and Campaign drawer. Do not chase every "Windward Cay" string in old Saga I copy.

### F5. Found boats

- Extend `ShipState` with optional fields: `activeVesselKind?: 'found_boat' | 'going_merry' | 'temp_boat'` (later prompts add `going_merry` and `temp_boat`), `foundBoatId?: string`, and `vesselSerial?: number`.
- Add a found-boat pool, for example `FOUND_BOAT_POOL`: `{ id: 'found-rowboat', name: 'Found Rowboat' }`, `{ id: 'found-skiff', name: 'Found Skiff' }`, `{ id: 'stolen-cutter', name: 'Stolen Cutter' }`, `{ id: 'alvida-dinghy', name: "Alvida's Dinghy" }`, `{ id: 'borrowed-sloop', name: 'Borrowed Sloop' }`.
- A new voyage starts with `activeVesselKind: 'found_boat'` and a boat picked from the pool (seeded by voyage start time is fine). `ship.name` becomes that boat's display name.
- Found-boat stats: `maxHull: 60`, `baseSpeed: 12`, `cannonPower: 6` (starting tuning values; weak on purpose).
- `installShipUpgrade` keeps working on the active found boat. Record nothing in any bank.
- Add `replaceFoundBoat(reason)`: picks a different boat from the pool, sets `upgradesInstalled: []`, resets hull stats to the found-boat base, increments `vesselSerial`, and shows the toast "Your old boat and its fittings are gone. You set out on a <boat name>."
- Story boat changes in this slice: after `beat-rd-alvida-fight`, the crew takes Koby's escape boat (replace with "Stolen Cutter" if the current boat is the rowboat; otherwise keep it). On `beat-ot-depart`, keep the active found boat. Do not grant the Merry.
- Any UI that shows the ship name must show `ship.name`. Do not add new "Dawnbreaker" strings.

### F6. Story recruitment without gold

- Add a store action, for example `recruitStoryCrewMember(crewId)`, that sets `recruited: true`, sets `recruitmentStates[crewId].joinState = 'official'`, spawns the companion, and charges no gold. Reuse the spawn logic inside `recruitCrewMember`. Keep `recruitCrewMember` unchanged for paid recruitment.

### F7. Save migration

Add one migration, for example `migrateVoyageSave(parsed)`, called from `applyLoadedVoyage` for local and cloud loads. It must:

1. Merge missing seed content into `parsed.db`: new sagas, arcs, phases, beats, recruitment arcs, wounds, dreams, antagonists, encounters, enemies, and crew rows, matched by id. Never overwrite rows the save already has, except the `order` and `kind` fields of the three Saga I arcs.
2. Add `beatStates` entries for new beats (`locked`, or `available` if unlocked).
3. Build `arcStoryStates` from `islandStoryStates` for old saves: copy each old island state to the Saga I arc whose `primaryIslandId` matches.
4. Side-story grandfathering: if the save has any completed beat in a Saga I arc, set `side_taxmans_tide_unlocked`, `side_ashes_unlocked`, and `side_seagate_unlocked` to true, so existing players keep their Saga I progress. If the save has no completed Saga I beat, treat it like a new voyage for story availability: the East Blue spine starts, and side stories stay locked.
5. Vessel: if `ship.activeVesselKind` is missing, keep the saved `ship.name` and `upgradesInstalled` as they are, and set `activeVesselKind: 'found_boat'` only if the save has no completed Saga I beat and no Merry. Otherwise leave the vessel unchanged.
6. Keep `SAVE_STORAGE_KEY` and the cloud save format. Do not bump versions in a way that drops saves.

## STORY DATA FOR THIS SLICE

All beats use `arcId: 'arc-romance-dawn-orange-town'`. Add optional `segment?: 'romance_dawn' | 'orange_town'` on phases and beats. Beat `order` is numbered inside the arc, 1–16. Every beat's `locationIslandId` must be an existing island id. Use `districtZoneId` for placement.

### Phases

| Phase id | segment | phaseKind | order | Beat |
| --- | --- | --- | --- | --- |
| `p-rd-01` | romance_dawn | land | 1 | `beat-rd-set-sail` |
| `p-rd-02` | romance_dawn | meet_core_cast | 2 | `beat-rd-alvida-reveal` |
| `p-rd-03` | romance_dawn | first_loss | 3 | `beat-rd-alvida-fight` |
| `p-rd-04` | romance_dawn | explore | 4 | `beat-rd-shells-land` |
| `p-rd-05` | romance_dawn | learn_wound | 5 | `beat-rd-morgan-wound` |
| `p-rd-06` | romance_dawn | crew_split | 6 | `beat-rd-base-infiltrate` |
| `p-rd-07` | romance_dawn | bond | 7 | `beat-rd-zoro-oath` |
| `p-rd-08` | romance_dawn | captain_fight | 8 | `beat-rd-morgan-boss` |
| `p-rd-09` | romance_dawn | feast | 9 | `beat-rd-feast-depart` |
| `p-ot-01` | orange_town | land | 10 | `beat-ot-adrift` |
| `p-ot-02` | orange_town | villain_targets_crew | 11 | `beat-ot-buggy-reveal` |
| `p-ot-03` | orange_town | crew_split | 12 | `beat-ot-mohji-richie` |
| `p-ot-04` | orange_town | parallel_fights | 13 | `beat-ot-cabaji` |
| `p-ot-05` | orange_town | bond | 14 | `beat-ot-boodle-nami` |
| `p-ot-06` | orange_town | captain_fight | 15 | `beat-ot-buggy-boss` |
| `p-ot-07` | orange_town | departure | 16 | `beat-ot-depart` |

`beat-rd-feast-depart` must **not** use `phaseKind: 'departure'`, because `advanceStoryBeat` marks the arc departed on a departure beat. Only `beat-ot-depart` is the departure.

### Beats

Each beat's condition is `beat_done` on the previous beat, unless noted. Combat beats set `encounterId`, and a win advances the beat through `handleCombatStoryWriteback`.

| # | Beat id | Island / zone | Encounter | Effects and notes |
| --- | --- | --- | --- | --- |
| 1 | `beat-rd-set-sail` | `windward-cay` / `wc-harbor-quay` | none | No conditions. Condensed Shanks and Gomu fruit prologue as story text. `set_flag: rd_set_sail`. Speaker "Jahffy". |
| 2 | `beat-rd-alvida-reveal` | `windward-cay` / `wc-harbor-quay` (shore edge) | none | Meet Koby, held by Alvida. `set_flag: rd_koby_met`. |
| 3 | `beat-rd-alvida-fight` | `windward-cay` / `wc-harbor-quay` | `enc-rd-alvida` | Open-world skirmish, not a boss overlay. Flee allowed. `set_flag: rd_alvida_beaten`. Koby's boat (F5). |
| 4 | `beat-rd-shells-land` | `windward-cay` / `wc-beacon-heights` | none | Zoro tied on the Marine parade ground. `set_flag: rd_shells_landed`. |
| 5 | `beat-rd-morgan-wound` | `windward-cay` / `wc-beacon-heights` | none | Morgan and Helmeppo. Zoro's promise to Kuina, short flashback text. `set_flag: rd_morgan_revealed`. |
| 6 | `beat-rd-base-infiltrate` | `windward-cay` / `wc-amber-divide` | `enc-rd-marine-base` (optional skirmish) | If you add the skirmish, a win advances the beat. Otherwise no encounter. `set_flag: rd_base_infiltrated`. |
| 7 | `beat-rd-zoro-oath` | `windward-cay` / `wc-beacon-heights` | none | Zoro joins: `recruitStoryCrewMember('roronoa-zoro')`. `set_flag: rd_zoro_joined`. Show the crew swap tutorial hint. |
| 8 | `beat-rd-morgan-boss` | `windward-cay` / `wc-beacon-heights` | `enc-rd-morgan-boss` | C1-5 boss. `set_flag: rd_morgan_defeated`. |
| 9 | `beat-rd-feast-depart` | `windward-cay` / `wc-tavern-quarter` | none | Feast with the Marines and townsfolk. Sail with Zoro. `set_flag: rd_departed`, `unlock_island: coralhaven-atoll`. |
| 10 | `beat-ot-adrift` | `coralhaven-atoll` / `ch-sun-pier` | none | Lost at sea, the starvation gag, the bird that carries Jahffy off, Nami steals from Buggy's men. `set_flag: ot_nami_met`. |
| 11 | `beat-ot-buggy-reveal` | `coralhaven-atoll` / `ch-bazaar-ring` | none | Buggy rules the town. Nami's cage trick. Tease the Bara Bara fruit. `set_flag: ot_buggy_revealed`. |
| 12 | `beat-ot-mohji-richie` | `coralhaven-atoll` / `ch-bazaar-ring` | `enc-ot-mohji-richie` | Jahffy breaks the cage. Defend Chouchou's pet shop. `set_flag: ot_mohji_beaten`. |
| 13 | `beat-ot-cabaji` | `coralhaven-atoll` / `ch-sun-pier` | `enc-ot-cabaji` | Cabaji fights the wounded Zoro. Prompt a swap to Zoro. `set_flag: ot_cabaji_beaten`. |
| 14 | `beat-ot-boodle-nami` | `coralhaven-atoll` / `ch-bazaar-ring` | none | Mayor Boodle stands up for the town. Nami wants the Grand Line map. `set_flag: ot_boodle_stood`. |
| 15 | `beat-ot-buggy-boss` | `coralhaven-atoll` / `ch-sun-pier` | `enc-ot-buggy-boss` | C1-5 boss with chop-chop rules. `set_flag: ot_buggy_defeated`. |
| 16 | `beat-ot-depart` | `coralhaven-atoll` / `ch-sun-pier` | none | Treasure left for the town. **Nami fully joins**: `recruitStoryCrewMember('nami')`. Effects: `set_flag: east_blue_slice_rd_ot_complete`, `set_flag: side_taxmans_tide_unlocked`, `set_flag: nami_joined`, `unlock_island: saltspire-outpost`. Show a marker toward Syrup Village (Saltspire Outpost). |

Add `unlock_island` only if the island is not already unlocked. `windward-cay` and `coralhaven-atoll` start unlocked in `resetNewVoyage`.

### Other story rows

- `recruitmentArcs`: `rec-zoro` (`characterId: 'roronoa-zoro'`, steps on `beat-rd-shells-land`, `beat-rd-morgan-wound`, `beat-rd-zoro-oath`) and `rec-nami` (`characterId: 'nami'`, steps on `beat-ot-adrift`, `beat-ot-boodle-nami`, `beat-ot-depart`). `RecruitmentArcData` requires `woundId` and `dreamId`, so add `wound-zoro-kuina`, `dream-zoro`, `wound-nami-maps` (a light early wound; her full wound is Arlong Park), and `dream-nami`.
- `antagonists`: `ant-alvida`, `ant-morgan` (rank `arc_boss`), `ant-buggy` (rank `arc_boss`), all with `arcId: 'arc-romance-dawn-orange-town'`.
- `fightMatchups`: `match-rd-morgan` (Jahffy vs Morgan), `match-ot-cabaji` (Zoro vs Cabaji), `match-ot-buggy` (Jahffy vs Buggy).

### New crew rows (`crew.json`)

| id | name | role | fightingStyle | recruited | Notes |
| --- | --- | --- | --- | --- | --- |
| `roronoa-zoro` | Roronoa Zoro | swordsman | `twin-tide-bladesman` | false | `weaponId: 'wpn-twin-sabre'`, `recruitCostGold: 0`, level 2 |
| `nami` | Nami | navigator | `weather-mage` | false | `weaponId: 'wpn-storm-staff'`, `recruitCostGold: 0`, level 2 |

Copy the shape of existing rows, including `stats`, `shipBonus`, `appearance`, `bio`, and `autonomyProfile`. Do not rename or remap `kaelen-voss` or `mira-solis`. They stay as side-story characters.

### New encounters and enemies

Add encounters `enc-rd-alvida`, `enc-rd-marine-base` (optional), `enc-rd-morgan-boss`, `enc-ot-mohji-richie`, `enc-ot-cabaji`, `enc-ot-buggy-boss`, with matching enemy rows such as `enemy-alvida`, `enemy-morgan`, `enemy-helmeppo`, `enemy-marine-grunt-shells`, `enemy-buggy`, `enemy-buggy-pirate`, `enemy-mohji`, `enemy-richie`, `enemy-cabaji`. Use `factionId: 'grand-navy'` for Marines. For pirate crews, reuse an existing pirate faction id or add `buggy-pirates` and `alvida-pirates` to `factions.json`. `EncounterData.islandId` must be an existing island id.

## MECHANICS

### Level band (tentative)

Romance Dawn is tuned for crew levels 1–6 and Orange Town for 5–8. These numbers are tentative placeholders. Do not block any beat or route by level in this slice. Scale enemy stats so a level 2–4 crew can win Morgan and a level 5–7 crew can win Buggy with normal play.

### Crew swap

- After `beat-rd-zoro-oath`, Zoro is in the recruited squad and the existing swap keys work.
- For `enc-ot-cabaji`, show a swap prompt "Swap to Zoro" when the fight starts. Do not lock controls to Zoro. The prompt is advice.
- Scripted swap prompts must not add new buttons. If a swap-in tag attack exists, it uses only K / R1.

### Alvida skirmish (`enc-rd-alvida`)

Open-world fight against Alvida and 2–3 pirates. Not a boss overlay. Teaches Gomu basics. Flee allowed. No Escape after.

### Captain Morgan boss (`enc-rd-morgan-boss`)

- C1-5 boss overlay on the open world, `entrySource: 'story'`, auto lock-on. `allowFlee: false`.
- Archetype: extend `BossArchetypeId` with `'morgan_axe'` (lean on `marrow_bulwark` tuning), or reuse `marrow_bulwark` with a Morgan spec override. Starting HP about 1.3× `marrow_bulwark`.
- Phase 1 (100–66% HP): axe sweeps (cone telegraphs) and 2 Marine adds.
- Phase 2 (66–33%): plaza hazard. A falling statue or collapsing wall uses a ring or wave telegraph. Clear it with the existing aerial dodge rules (`BOSS_AERIAL_CLEAR_*`).
- Phase 3 (33–0%): Helmeppo hostage telegraph. Helmeppo holds Koby. If the player hits Helmeppo during the 2.5 s telegraph, the hostage is freed and Morgan is staggered for the break window. Optional, not required to win.
- Defeat: existing `bossRetryPrompt` retry. Retry restarts at phase 1 with full HP.
- **Escape after victory: off.**

### Mohji and Richie, Cabaji (mid-bosses)

Open-world fights (turn-based allowed). Mohji and Richie are a pair: Richie the lion charges in a line telegraph. Cabaji uses spinning tricks and thrown tops as small ring telegraphs. Not full three-phase bosses.

### Buggy the Clown boss (`enc-ot-buggy-boss`)

Buggy ate the Bara Bara no Mi (Chop-Chop Fruit). His body splits apart, and he is **immune to cutting and swords**.

- C1-5 boss overlay, `entrySource: 'story'`, auto lock-on, `allowFlee: false`. Archetype: add `'buggy_chop_chop'` (lean on `redwake_duelist` mobility). Starting HP about 1.5× Morgan.
- **Cut immunity.** Add a damage class to hits: `'cut' | 'blunt' | 'pierce' | 'other'`. A hit is `cut` when the attacker is a sword user: `fightingStyle === 'twin-tide-bladesman'`, or the weapon has `reachClass: 'sword'` and the attacker is not `gomu`. Gomu attacks are `blunt`. Do not use `resolveCombatDamageType` for this, because it is visual only and defaults to `'slash'`.
- A `cut` hit on Buggy's core or any part deals **0 HP damage** and shows the floating text "Blades won't finish him!". By default cuts do not build stagger (`cutBuildsStagger: false`).
- Blunt, Gomu, and non-cut hits deal full damage to the core.
- **Split parts.** Phase 1: Buggy whole, knife hands. At phase 2 he splits: detach 2–3 parts (hands, feet, head) as separate enemies or hitboxes that attack on their own. Reducing a part to 0 HP sets it to `disabled_temp`, not dead. After `reassemblyDurationSec` (12 s open world, 3 turns turn-based) detached parts that are not bound snap back to the core.
- **Nami bind assist.** Nami is present as an ally NPC (she is not crew yet). Every 20 s, or when the player uses the interact prompt near a detached part while Nami is within 12 m, Nami ties up one detached part: it becomes `bound`, is excluded from reassembly, and cannot attack. While at least 2 parts are `bound`, Buggy's core takes +50% damage (punish window). Bind lasts `bindDurationSec` 10 s (starting tuning value).
- **Buggy Ball.** Large ring telegraph, windup 1.8 s, heavy damage. Readable from far away.
- Optional mid-fight shout about Shanks. No gameplay effect.
- Phase 3: Buggy gathers parts into a bigger chop-chop rush. The bind window matters most here.
- Victory: Buggy is launched away. Then a short scripted comedy chase of the crew by angry townsfolk is shown as story text or a short non-interactive scene, **not** Escape the Island. Then `beat-ot-depart`.
- **Escape after victory: off.**

#### `BuggyChopChopRuntime` (required)

Attach to `BossEncounterRuntime` as optional `fruitRuntime?: BossFruitRuntime`.

```ts
type BossFruitRuntime = BuggyChopChopRuntime; // extend later for other Devil Fruit bosses

interface BuggyChopChopRuntime {
  kind: 'bara_bara';
  cutImmune: true;
  cutBuildsStagger: boolean;        // default false
  corePartId: string;               // usually the head + torso cluster
  parts: BuggyDetachedPart[];
  reassemblyRemainingSec: number;   // open world
  reassemblyRemainingTurns: number; // turn-based
  reassemblyDurationSec: number;    // 12
  reassemblyDurationTurns: number;  // 3
  boundPartIds: string[];
  bindRemainingSec: number;
  bindRemainingTurns: number;
  splitActive: boolean;
}

interface BuggyDetachedPart {
  id: string;
  kind: 'head' | 'torso' | 'left_arm' | 'right_arm' | 'left_leg' | 'right_leg' | 'hand' | 'foot';
  state: 'attached' | 'detached' | 'bound' | 'disabled_temp';
  hp: number;
  maxHp: number;
  position: { x: number; y: number; z: number }; // world position, used in both modes
  gridCell: { x: number; y: number } | null;     // reserved; keep null (no grid in current TB)
  attackCooldownSec: number;
  attackCooldownTurns: number;
  telegraphId: string | null;
}
```

**Handoff rules (normative):**

1. `convertOpenWorldFightToTurnBased` and `convertTurnBasedToOpenWorldFight` must deep-copy the whole `fruitRuntime`, including every part. Never rebuild parts from defaults mid-fight.
2. Convert `reassemblyRemainingSec` and `reassemblyRemainingTurns`, `bindRemainingSec` and `bindRemainingTurns`, and each part's attack cooldowns with `MODE_HANDOFF_SECONDS_PER_TURN` (4.0), using `secondsToTurns` and `turnsToSeconds`.
3. Part `position` carries over as world XYZ in both directions, the same way enemy positions already carry over.
4. Preserve `corePartId`, `boundPartIds`, `splitActive`, and each part's `hp`, `maxHp`, `state`, `kind`, and `telegraphId`.
5. Keep the existing rule that refuses a mode switch while `ultimateCutsceneActive`.
6. A round trip open world → turn-based → open world that drops parts, clears binds, or resets reassembly timers is a release blocker. Add a unit test for it.
7. Saves never store a live boss fight. Loading clears boss runtime state, as today.

### Escape suppression

In `triggerPostBossEscapeOrDefer`, skip Escape when the finished boss encounter id is in a story list of no-escape encounters: `enc-rd-morgan-boss`, `enc-ot-buggy-boss`. Apply the same check on the deferred path, where `closeStoryBeatModal` and `completeStoryBeat` call it with a null runtime. Store the encounter id next to `pendingPostBossEscapeIslandId` if needed. Do not change Escape behavior for existing encounters.

### Gating in this slice

| Gate | Rule |
| --- | --- |
| Orange Town beats | `beat-ot-adrift` requires `beat_done: beat-rd-feast-depart`. The player may sail to `coralhaven-atoll` early and explore, but Orange Town story markers stay locked, with the tip "Sail with Zoro first." |
| Shells Town after skipping Alvida | Allowed. Show the tip "Koby is still held by Alvida" but do not block. |
| Going Merry | Not granted here. |
| The Taxman's Tide | Locked until `side_taxmans_tide_unlocked`. |
| Reverse Mountain | Not reachable in this slice. No UI needed. |

## UI COPY (use exactly, or close)

- Set sail beat title: "Set Sail from Foosha Village".
- Zoro join toast: "Roronoa Zoro joined your crew!" Swap hint: "Press 1–4 (D-pad on controller) to swap crew."
- Morgan victory toast: "Captain Morgan is down. Shells Town is free."
- Cut feedback on Buggy: "Blades won't finish him!" First time, also toast: "Swords can't hurt Buggy. Swap to Jahffy or let Nami tie up his parts."
- Bind feedback: "Nami tied up Buggy's <part>!"
- Nami join toast: "Nami joined your crew as navigator!"
- Side story unlock toast: "Side Story unlocked: The Taxman's Tide."
- Found boat lost toast: see F5.
- All narrative text uses "Jahffy". Boat names come from the found-boat pool.

## EDGE CASES

1. Player skips Alvida: allowed, tip only.
2. Morgan or Buggy defeat: retry from phase 1 through `bossRetryPrompt`.
3. Save during a boss fight: load returns to the world with the encounter uncleared. No live boss state is restored.
4. Sail to Coralhaven before Zoro joins: explore freely, Orange Town beats locked.
5. Windward dual layer: The Taxman's Tide flags (`wc_*`) and canon flags (`rd_*`, `ot_*`) are separate keys. Completing one arc must not mark the other departed (F2).
6. Zoro fights Buggy: cut hits show clear feedback so the player swaps to Jahffy or waits for Nami's binds.
7. Nami is not in the squad during the Buggy fight. The bind assist works through the NPC Nami.
8. Old saves that finished Saga I arcs keep that progress, and those side stories stay unlocked (F7).
9. Paid recruitment of `kaelen-voss` and others still works as before.
10. Defeat toast text "Crew regrouped at Windward Cay harbor" may stay, or use the display-name helper.

## ACCEPTANCE CHECKLIST

- [ ] New voyage: Jahffy alone on a found boat with a pool name, at Foosha Village (`windward-cay`). No "Dawnbreaker" in new copy. `activeArcId` is `arc-romance-dawn-orange-town`.
- [ ] `beat-wc-land` does not open on a new voyage. The Taxman's Tide shows locked in the Campaign drawer.
- [ ] Alvida skirmish works, flee allowed, no Escape.
- [ ] Zoro joins at `beat-rd-zoro-oath`, free of gold cost, and crew swap works.
- [ ] Morgan boss runs three phases, cannot be fled, offers retry on defeat, and does **not** start Escape.
- [ ] Orange Town beats stay locked until `beat-rd-feast-depart`.
- [ ] Cabaji fight prompts a swap to Zoro.
- [ ] Buggy: sword hits deal 0 and show "Blades won't finish him!". Gomu hits deal full damage. Parts split in phase 2, reassemble after 12 s unless bound, and Nami binds parts.
- [ ] Buggy open world → turn-based → open world keeps parts, binds, and timers (unit test).
- [ ] Buggy victory does not start Escape. The scripted chase leads to `beat-ot-depart`.
- [ ] `beat-ot-depart`: Nami is recruited, crew is Jahffy, Zoro, Nami, still on a found boat, `east_blue_slice_rd_ot_complete` and `side_taxmans_tide_unlocked` set, The Taxman's Tide becomes available.
- [ ] Found-boat fittings disappear when the boat is replaced.
- [ ] Only `arc-romance-dawn-orange-town` is added for this slice. No new island ids.
- [ ] Save, reload, and cloud load keep progress. An old save loads without errors and keeps its Saga I progress.
- [ ] Title screen still shows only Set Sail, Battle Arena, Continue Voyage.
- [ ] `npm run lint` (tsc) passes and existing tests pass.

## DO NOT

- Do not add a new `AppPhase` or a new `GameMode`. Boss fights stay overlays on the open world or turn-based combat.
- Do not add a campaign / free-roam split, a `playMode` field, or title screen choices.
- Do not add new island ids, and do not rename existing island ids.
- Do not add `arc-romance-dawn` or `arc-orange-town`.
- Do not rename or remap `kaelen-voss`, `mira-solis`, or other Saga I crew to canon characters.
- Do not write "Luffy" in new copy. Do not add "Dawnbreaker" to new copy.
- Do not grant the Going Merry or bank found-boat fittings.
- Do not start Escape the Island after Morgan or Buggy.
- Do not make Nami a temporary partner. She fully joins at `beat-ot-depart`.
- Do not break existing saves, the save key, or cloud slots.
- Do not change naval, arena, or PvP behavior.
- Do not add a second tag-in button.

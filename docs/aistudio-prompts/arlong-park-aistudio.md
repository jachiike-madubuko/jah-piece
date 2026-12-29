# Google AI Studio Prompt: Arlong Park (East Blue arc 5, Nami's arc)

**How to use:** paste everything below the line into Google AI Studio with the current `main` branch of `jachiike-madubuko/jah-piece` loaded as project context. This prompt is self-contained. **Prerequisite:** Romance Dawn + Orange Town, Syrup Village, and Baratie are already built. Sanji has joined, and Nami left with the Going Merry.

---

## ROLE AND GOAL

You are implementing a story feature in Jah-Piece, a 3D React + Three.js + Zustand web game set in the One Piece world.

**Goal:** add **Arlong Park** (manga chapters 69–95), **Nami's personal arc**. The crew tracks Nami to Cocoyashi Village and Arlong Park. Nami has been drawing maps for Arlong to buy back her village. The crew recovers the Merry, learns Nami's past with Bellemere and Nojiko, and fights Arlong's officers in split duels: Hatchan, Kuroobi, and Chew. Nami breaks down and asks, "Help me." The crew storms Arlong Park, and Jahffy defeats **Arlong**. The village is freed, and the full crew sails on toward Loguetown.

**Nami already fully joined the crew at Orange Town.** This arc does **not** recruit her. It resolves her wound and deepens her bond with the crew.

## LOCKED DESIGN DECISIONS

1. One open world. No campaign / free-roam split. Title screen unchanged.
2. Captain name in story copy is **"Jahffy"**.
3. Cocoyashi Village and Arlong Park remap **`coralhaven-atoll`**, as a second story layer after Orange Town. Not Cinderwake. No new island ids.
4. Nami is not recruited here. Use `nami_wound_resolved`.
5. Signature duels are playable and prompt the right crewmate through crew swap.
6. Escape the Island does not start after Arlong.
7. The Merry is recovered here, with the fittings it had before Nami took it.
8. Level band **11–14, tentative**.
9. Crew swap keeps existing slot keys. A swap-in tag attack uses only one button, K / R1.

## CURRENT CODE YOU MUST BUILD ON (verified on `main`, plus earlier slices)

From `main`:

- `src/data/story.json`, `src/data/schema.ts`, `src/game/storyEngine.ts` (`advanceStoryBeat`, `syncStoryAvailability`, `handleCombatStoryWriteback`).
- `src/game/store.ts`: `ShipState`, `setActiveCrewMember`, `startCombatEncounter`, `launchStoryBeatEncounter`, `bossRetryPrompt`, `retryBossEncounter`, `applyLoadedVoyage`, internal `triggerPostBossEscapeOrDefer`.
- `src/game/bossEncounter.ts`: `BossEncounterRuntime`, `createBossEncounterRuntime`, aerial clear constants. `BossArchetypeId` in `src/game/variations.ts`.
- `src/game/modeHandoff.ts`: `MODE_HANDOFF_SECONDS_PER_TURN = 4.0`, `secondsToTurns`, `turnsToSeconds`, converters.
- `src/game/input.ts` `swapCrewIndexJustPressed`, `src/scene/OceanWorld.tsx` swap handling, `src/game/controlBindings.ts` `crewSlot1`–`crewSlot4`.
- `src/data/islands.json`: `coralhaven-atoll` zones `ch-sun-pier`, `ch-bazaar-ring`, `ch-drydock-basin`, `ch-kettle-grove`.

From earlier slices (confirm before starting):

- `arc-baratie`, flags `ba_nami_absconded`, `ba_departed`; Nami absence handling; `ShipState.activeVesselKind` with `'temp_boat'`; stored Merry fittings (`merryStoredUpgrades` or `merry_fittings_saved`).
- `arcStoryStates`, `isArcComplete`, display-name helper, `migrateVoyageSave`, no-escape encounter list, boss gimmick runtime handoff pattern.
- Orange Town flags `east_blue_slice_rd_ot_complete`, `nami_joined`; crew ids `nami`, `roronoa-zoro`, `usopp`, `sanji`.

## STORY DATA

### Arc row

`arc-arlong-park`: `sagaId: 'saga-east-blue'`, `order: 4`, `kind: 'spine'`, `primaryIslandId: 'coralhaven-atoll'`, `islandIds: ['coralhaven-atoll']`, `resolutionKind: 'liberation'`, `startsOnLanding: true`, `endsOnDeparture: true`.

### Island presentation (dual layer)

| Canon place | Island / zone |
| --- | --- |
| Cocoyashi Village | `coralhaven-atoll` / `ch-kettle-grove`, `ch-bazaar-ring` |
| Arlong Park complex, tower and pool arena | `ch-drydock-basin`, `ch-sun-pier` |
| Beach approaches | harbor edge |

While `arc-arlong-park` is active and not complete, show "Cocoyashi Village" and Arlong tyranny dressing (fish-man tax signs, Arlong Park tower on the drydock). Before the arc starts and after it completes, Coralhaven shows the rebuilt Orange Town look. Orange Town flags (`ot_*`) and completion must not change.

### Phases and beats

Each beat requires `beat_done` on the previous one unless noted.

| Phase | phaseKind | order | Beat | Tag | Zone | Encounter | Effects and notes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `p-ap-01` | land | 1 | `beat-ap-landfall` | playable | `ch-kettle-grove` | none | Requires `beat_done: beat-ba-sanji-join` and `flag_set: ba_nami_absconded`. Fish-man tax signs, Genzo's tension. `set_flag: ap_landed`. |
| `p-ap-02` | villain_targets_crew | 2 | `beat-ap-arlong-reveal` | hybrid | `ch-sun-pier` | none | Maps room. Nami acts cold. Recover the Merry here or at the next beat: `set_flag: merry_recovered_ap`. `set_flag: ap_arlong_revealed`. |
| `p-ap-03` | first_loss | 3 | `beat-ap-first-loss` | playable | `ch-drydock-basin` | `enc-ap-hatchan-skirmish` | Hatchan skirmish. Jahffy is pinned under rubble in the pool room (story). `set_flag: ap_first_loss`. |
| `p-ap-04` | flashback | 4 | `beat-ap-nami-plea` | cutscene | `ch-kettle-grove` | none | Bellemere, Nojiko, the tattoo, Nami asks "Jahffy... help me." Do not skip. `set_flag: ap_nami_plea_done`. |
| `p-ap-05` | parallel_fights | 5 | `beat-ap-chew` | playable | `ch-bazaar-ring` roofs | `enc-ap-chew` | Prompt Usopp or Sanji. `set_flag: ap_chew_beaten`. |
| `p-ap-06` | parallel_fights | 6 | `beat-ap-kuroobi` | playable | `ch-drydock-basin` | `enc-ap-kuroobi` | Prompt Sanji. `set_flag: ap_kuroobi_beaten`. |
| `p-ap-07` | parallel_fights | 7 | `beat-ap-hatchan` | playable | `ch-sun-pier` canals | `enc-ap-hatchan` | Prompt Zoro. `set_flag: ap_hatchan_beaten`. |
| `p-ap-08` | crew_split | 8 | `beat-ap-nezumi` | hybrid | `ch-kettle-grove` | none | Nezumi's Marines steal Nami's money. Short chase. `set_flag: ap_nezumi_raided`. |
| `p-ap-09` | captain_fight | 9 | `beat-ap-arlong-boss` | playable | `ch-drydock-basin` | `enc-ap-arlong-boss` | Requires `flag_set: ap_nami_plea_done`. Full C1-5 boss. `set_flag: ap_arlong_defeated`. |
| `p-ap-10` | departure | 10 | `beat-ap-feast-depart` | playable | `ch-kettle-grove` to sea | none | Feast. `set_flag: nami_wound_resolved`. Nami relationship loyalty up. Bounty seed. Course to Loguetown (Bastion Shoal). `unlock_island: bastion-shoal`. |

The feast phase and departure are merged into one departure beat so the arc has exactly one departure beat.

### Other rows

- `antagonists`: `ant-arlong` (rank `arc_boss`), `ant-hatchan`, `ant-kuroobi`, `ant-chew`, `ant-nezumi` (lieutenants).
- `fightMatchups`: `match-ap-hatchan` (Zoro), `match-ap-kuroobi` (Sanji), `match-ap-chew` (Usopp), `match-ap-arlong` (Jahffy).
- `crewSplitGroups`: `split-ap-lieutenants` (Zoro, Sanji, Usopp), `split-ap-rescue` (Jahffy, Nami).
- Do **not** add or complete a recruitment arc for Nami here. You may add `wound-nami-bellemere` and resolve it with `resolve_wound: nami` on `beat-ap-nami-plea` or `beat-ap-feast-depart`.
- Encounters: `enc-ap-hatchan-skirmish`, `enc-ap-chew`, `enc-ap-kuroobi`, `enc-ap-hatchan`, `enc-ap-arlong-boss`, all `islandId: 'coralhaven-atoll'`. Enemies: `enemy-arlong-pirate`, `enemy-hatchan`, `enemy-kuroobi`, `enemy-chew`, `enemy-arlong`. Add faction `arlong-pirates` if needed.

## MECHANICS

### Entry gate

Arlong Park beats stay locked until `beat-ba-sanji-join` is complete and `ba_nami_absconded` is set. Sailing to Coralhaven earlier is free. Locked markers show "Nami is still with you" before Baratie, or nothing special after Orange Town until Baratie.

### Nami returns

- When the arc starts, Nami is still absent from the party. She rejoins the active party at `beat-ap-nami-plea`. After that she can be swapped to and follows again.
- Her `recruited` value never changes in this arc.

### Merry recovery

- On `beat-ap-arlong-reveal` (or `beat-ap-first-loss` if the Merry is docked inside the park), restore the Merry: `ship.activeVesselKind = 'going_merry'`, `ship.name = 'Going Merry'`, Merry base stats (`maxHull: 100`, `baseSpeed: 15`, `cannonPower: 14`), and `upgradesInstalled` restored from the stored Merry fittings. Set `merry_recovered_ap`.
- Toast: "You found the Going Merry!"
- If the player lost the temp boat, the story still brings the crew to shore.

### Split duels and swap prompts

- Each lieutenant fight shows a prompt naming the best crewmate: "Zoro's fight" (Hatchan), "Sanji's fight" (Kuroobi), "Usopp or Sanji" (Chew). The prompt is advice. Do not lock controls.
- If the suggested crewmate fights, that lieutenant takes +15% damage from them (small reward, not required).
- Lieutenant fights are mid-bosses, open world or turn-based.

### Arlong boss (`enc-ap-arlong-boss`)

- C1-5 overlay, `entrySource: 'story'`, auto lock-on, `allowFlee: false`. Archetype: add `'arlong_fishman'`, leaning on `vane_titan` scale. Starting HP about 1.3× Krieg.
- Phase 1 (100–66%): room tyranny, grabs and throws, fish-man adds.
- Phase 2 (66–33%): **Kiribachi** saw-sword cones and waves. Wave clears need the aerial dodge. Nose thrust is a fast line telegraph (windup 0.5 s). `noseSwordUnbreakable: true`: the nose cannot be broken or disarmed.
- Arena change at phase 2: floor breaks into a pool. Water zones slow movement by 25% and deepen over time (`waterHazardDepth` 0 to 1). Deep water deals 2% max HP per second.
- Phase 3 (33–0%): berserk. The map table breaks. Every 20 s Nami pins Arlong's path with chart markers for 4 s (open world) or 1 turn (turn-based), exposing him (+40% damage taken). Player Ultimate is available in this window.
- Crew swap is encouraged. KO of the active fighter swaps per existing rules, skipping absent crew.
- Optional mastery: if no crew member is knocked out during the boss, set `ap_mastery_no_ally_ko`. Cosmetic only, never blocks.
- Defeat: retry from phase 1.
- **Escape after victory: off.** Add `enc-ap-arlong-boss` to the no-escape list.

```ts
interface ArlongFishmanRuntime {
  kind: 'fishman_park';
  waterHazardDepth: number;          // 0..1
  kiribachiHeat: number;             // 0..100, rises with swings
  noseSwordUnbreakable: true;
  namiAssistBoundPartIds: string[];  // chart pin zones
  namiAssistRemainingSec: number;
  namiAssistRemainingTurns: number;
  villageMasteryNoAllyKo: boolean;
}
```

Handoff: deep-copy both ways. Convert `namiAssistRemainingSec` and `namiAssistRemainingTurns` with 4.0 s per turn. Round-trip loss is a release blocker. Add a unit test.

### Departure

Party at the end: Jahffy, Zoro, Nami, Usopp, Sanji, on the Merry. Set a course marker to `bastion-shoal` for Loguetown.

## UI COPY

- Plea line: "Jahffy... help me." Jahffy puts his straw hat on Nami's head.
- Duel prompts: "Zoro's fight: Hatchan", "Sanji's fight: Kuroobi", "Usopp or Sanji: Chew".
- Merry toast: "You found the Going Merry!"
- Wound resolved toast: "Nami is free. She's your navigator, now and always."
- All narrative text uses "Jahffy".

## EDGE CASES

1. Arrive without `ba_nami_absconded`: Arlong Park markers locked, tip to go to the Baratie.
2. Nami knocked out during the climax: auto-bench. The plea flag still requires `beat-ap-nami-plea`.
3. Under-level attempt: allowed, lieutenants brutal.
4. Save mid-boss: load clears the live fight.
5. Dual layer: Orange Town complete, Arlong Park active, and the rebuilt town look must not conflict.
6. Temp boat lost: story grants a shore approach.
7. Stored Merry fittings missing (old or odd save): restore the Merry with no fittings.

## ACCEPTANCE CHECKLIST

- [ ] Arlong Park plays on `coralhaven-atoll` as a second layer. No new island id.
- [ ] Beats locked until Baratie departure and `ba_nami_absconded`.
- [ ] Nami's `recruited` value unchanged. She rejoins the party at the plea. `nami_wound_resolved` set at the end.
- [ ] Plea beat cannot be skipped and is required before the boss.
- [ ] Lieutenant duels prompt the right crewmates and are playable.
- [ ] Merry recovered with its stored fittings. `merry_recovered_ap` set.
- [ ] Arlong three phases with Kiribachi waves, pool hazard, Nami chart pins. Retry works. No Escape.
- [ ] Arlong runtime survives open world ↔ turn-based (unit test).
- [ ] Full party sails on the Merry toward Bastion Shoal.
- [ ] Saves keep progress. Old saves load. Title screen unchanged. `npm run lint` and tests pass.

## DO NOT

- Do not add a new `AppPhase` or `GameMode`.
- Do not add a campaign / free-roam split.
- Do not add new island ids.
- Do not recruit Nami here or show a "Nami joined" message.
- Do not move Arlong Park to Cinderwake.
- Do not start Escape after Arlong.
- Do not write "Luffy" in new copy.
- Do not break saves.

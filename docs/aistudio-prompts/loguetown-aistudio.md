# Google AI Studio Prompt: Loguetown and the Reverse Mountain gate teaser (East Blue finale)

**How to use:** paste everything below the line into Google AI Studio with the current `main` branch of `jachiike-madubuko/jah-piece` loaded as project context. This prompt is self-contained. **Prerequisite:** Romance Dawn + Orange Town, Syrup Village, Baratie, and Arlong Park are already built. The full crew sails the Going Merry.

---

## ROLE AND GOAL

You are implementing a story feature in Jah-Piece, a 3D React + Three.js + Zustand web game set in the One Piece world.

**Goal:** add **Loguetown** (manga chapters 96–100), the last East Blue stop and the town where Gold Roger was born and executed. The crew resupplies. Jahffy stands on the execution platform. **Buggy** and **Alvida** return for revenge and nearly execute Jahffy, and a sudden storm wind from the mysterious **Dragon** saves him. **Smoker**, a Logia smoke user, hunts the crew. The crew **escapes** Smoker; he cannot be beaten. The Merry sails north, and **`beat-lt-rm-teaser`** shows the Reverse Mountain gate on the north sea route. Loguetown unlocks the Saga I side story **Shatter the Iron Sea-Gate** and satisfies the **story** requirement of the Reverse Mountain gate. The full Reverse Mountain arc is out of scope.

## LOCKED DESIGN DECISIONS

1. One open world. No campaign / free-roam split. Title screen unchanged.
2. Captain name in story copy is **"Jahffy"**.
3. Loguetown remaps **`bastion-shoal`**. No new island ids.
4. **Smoker is unwinnable.** Success means escaping to the Merry, not reducing Smoker's HP.
5. Buggy and Alvida return as playable mid-bosses. Tashigi duels Zoro. Dragon appears only in a cutscene.
6. After departure, the Reverse Mountain entry is the **`beat-lt-rm-teaser`** gate modal on the north sea route `route-east-blue-rm`.
7. Reverse Mountain gate layers: **level soft**, crew average **12–14 (tentative)**; **ship hard**, Going Merry + `upg-reinforced-hull` + `upg-storm-sails`; **story hard**, Loguetown complete (`rm_story_gate_satisfied`). Under-level players may try, at extreme difficulty. Under-ship or missing story blocks the climb.
8. Shatter the Iron Sea-Gate (`arc-bastion-seagate`) unlocks when Loguetown is complete.
9. No new crew joins.
10. Level band **11–14, tentative**.
11. Crew swap keeps existing slot keys. A swap-in tag attack uses only one button, K / R1.

## CURRENT CODE YOU MUST BUILD ON (verified on `main`, plus earlier slices)

From `main`:

- `src/data/story.json`: `seaRoutes` (`route-windward-coralhaven`, `route-windward-saltspire`, `route-saltspire-cinderwake`, `route-saltspire-bastion`), `routeGates` (`gate-windward-saltspire`, `gate-saltspire-bastion`). `SeaRouteData` requires `fromIslandId` and `toIslandId`. `RouteGateData` has `requiredArcId`, `requiredFlagId`, `requiredCrewRole`.
- `src/game/storyEngine.ts`: `evaluateRouteGate`, `advanceStoryBeat`, `syncStoryAvailability`, `handleCombatStoryWriteback`.
- `src/game/store.ts`: `ShipState` (`upgradesInstalled`), `startCombatEncounter`, `launchStoryBeatEncounter`, `bossRetryPrompt`, `applyLoadedVoyage`, internal `triggerPostBossEscapeOrDefer`.
- `src/game/bossEncounter.ts`: `BossEncounterRuntime`, `createBossEncounterRuntime`. `src/game/modeHandoff.ts`: `MODE_HANDOFF_SECONDS_PER_TURN = 4.0`, converters.
- `src/game/escapeEngine.ts`: Escape the Island. Do not reuse it for the Smoker escape unless it fits cleanly; a boss overlay with an escape objective is preferred.
- `src/data/islands.json`: `bastion-shoal` zones `bs-chain-basin`, `bs-west-quartermaster`, `bs-east-garrison`, `bs-citadel-summit`. Position x 355, z -690.
- `src/data/buildables.json`: `upg-reinforced-hull`, `upg-storm-sails`.

From earlier slices (confirm before starting):

- `arc-arlong-park`, flag `nami_wound_resolved`, `merry_recovered_ap`, `ShipState.activeVesselKind`.
- `arcStoryStates`, `isArcComplete`, side-story `kind` / `sideStoryUnlockFlag`, reserved flag `side_seagate_unlocked`, display-name helper, `migrateVoyageSave`, no-escape list, boss gimmick runtime handoff.
- `BuggyChopChopRuntime` from Orange Town (optional reuse for Buggy's return).
- Crew ids `roronoa-zoro`, `nami`, `usopp`, `sanji`.

## STORY DATA

### Arc row

`arc-loguetown`: `sagaId: 'saga-east-blue'`, `order: 5`, `kind: 'spine'`, `primaryIslandId: 'bastion-shoal'`, `islandIds: ['bastion-shoal']`, `resolutionKind: 'escape'`, `startsOnLanding: true`, `endsOnDeparture: true`.

### Island presentation (dual layer)

| Canon place | Island / zone |
| --- | --- |
| Loguetown harbor and markets | `bastion-shoal` / `bs-chain-basin`, `bs-west-quartermaster` |
| Marine base, Smoker's HQ | `bs-east-garrison` |
| Execution platform and plaza | `bs-citadel-summit` |
| Reverse Mountain approach | open sea north of Bastion, route `route-east-blue-rm` |

Show "Loguetown" on the canon layer. When Shatter the Iron Sea-Gate is the active arc there, show "Bastion Shoal".

### Phases and beats

Each beat requires `beat_done` on the previous one unless noted.

| Phase | phaseKind | order | Beat | Tag | Zone | Encounter | Effects and notes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `p-lt-01` | land | 1 | `beat-lt-landfall` | playable | `bs-chain-basin` | none | Requires `beat_done: beat-ap-feast-depart`. Markets, Jahffy's wanted poster. `set_flag: lt_landed`. |
| `p-lt-02` | explore | 2 | `beat-lt-roger-platform` | cutscene | `bs-citadel-summit` | none | Jahffy stands where Roger died and makes a vow. `set_flag: lt_roger_platform`. |
| `p-lt-03` | villain_targets_crew | 3 | `beat-lt-smoker-reveal` | hybrid | `bs-east-garrison` | `enc-lt-smoker-demo` (optional tip fight) | Smoker turns to smoke. Seastone tip. `set_flag: lt_smoker_revealed`. |
| `p-lt-04` | explore | 4 | `beat-lt-kitetsu` | playable | `bs-west-quartermaster` | none | Optional: Zoro's Kitetsu luck roll, Nami shopping. Skippable with a "Skip shopping" choice. `set_flag: lt_shopping_done`. |
| `p-lt-05` | parallel_fights | 5 | `beat-lt-alvida` | playable | `bs-chain-basin` | `enc-lt-alvida-return` | Alvida rematch, stronger than Romance Dawn. Prompt Jahffy. `set_flag: lt_alvida_beaten`. |
| `p-lt-06` | parallel_fights | 6 | `beat-lt-tashigi` | playable | `bs-citadel-summit` plaza | `enc-lt-tashigi` | Prompt Zoro. `set_flag: lt_tashigi_beaten`. |
| `p-lt-07` | crew_split | 7 | `beat-lt-buggy-chase` | playable | streets to pier | `enc-lt-buggy-return` | Sabotage 3 lightning rods or street blocks, then Buggy and Alvida pressure. `set_flag: lt_buggy_chased`. |
| `p-lt-08` | flashback | 8 | `beat-lt-dragon-wind` | cutscene / hybrid | `bs-citadel-summit` | none | Jahffy on the block. Short struggle QTE allowed. Lightning and storm wind free him. Dragon stays a mystery. `set_flag: lt_dragon_wind`. |
| `p-lt-09` | captain_fight | 9 | `beat-lt-smoker-escape` | playable | garrison to pier | `enc-lt-smoker-escape` | Unwinnable escape encounter. `set_flag: lt_smoker_escaped`. |
| `p-lt-10` | departure | 10 | `beat-lt-depart` | playable | pier to sea | none | Merry sails north. `set_flag: east_blue_finale_complete`, `set_flag: rm_story_gate_satisfied`, `set_flag: side_seagate_unlocked`, `unlock_route: route-east-blue-rm`. |
| `p-lt-11` | world_reaction | 11 | `beat-lt-rm-teaser` | hybrid | sea north of Bastion | none | Requires `beat_done: beat-lt-depart`. Gate modal on the north route. Does not use `phaseKind: 'departure'`. |

### Other rows

- `antagonists`: `ant-smoker` (rank `arc_boss`), `ant-tashigi`, `ant-alvida-return`, `ant-buggy-return` (lieutenants).
- `fightMatchups`: `match-lt-tashigi` (Zoro), `match-lt-alvida` (Jahffy), `match-lt-smoker` (crew escape).
- Encounters: `enc-lt-smoker-demo` (optional), `enc-lt-alvida-return`, `enc-lt-tashigi`, `enc-lt-buggy-return`, `enc-lt-smoker-escape`, all `islandId: 'bastion-shoal'`. Enemies: `enemy-logue-marine`, `enemy-tashigi`, `enemy-alvida-return`, `enemy-buggy-return`, `enemy-smoker`.
- `seaRoutes`: add `route-east-blue-rm`, name "Reverse Mountain Approach", `fromIslandId: 'bastion-shoal'`, `toIslandId: 'bastion-shoal'` (the route leads to open sea; `SeaRouteData` requires an island id, so point back to Bastion and treat the route as a sea marker), `hazardLevel: 5`, `defaultUnlocked: false`.
- `routeGates`: add `gate-east-blue-rm`, `routeId: 'route-east-blue-rm'`, `requiredFlagId: 'rm_story_gate_satisfied'`, label "Reverse Mountain". The ship layer is checked in code, because route gates have no ship field.

## MECHANICS

### Entry gate

Loguetown beats stay locked until `beat-ap-feast-depart` is complete. Sailing to Bastion earlier is free.

### Returning villains and Tashigi

- Alvida return: mid-boss, stronger than in Romance Dawn (about 1.6× HP). Prompt Jahffy.
- Tashigi: sword duel. Prompt Zoro. Mid-boss.
- Buggy return: street objective. The player sabotages 3 lightning rods or barricade points, each by interact or hit. Then Buggy and Alvida press the crew toward the pier. If Buggy fights rather than only chases, reuse a simplified `BuggyChopChopRuntime`: cut immunity stays, parts optional. If he only chases, no runtime is needed.
- These are not full three-phase bosses.

### Dragon wind (`beat-lt-dragon-wind`)

Cutscene. Optional short QTE: press the interact button 3 times within 4 s to struggle. Failing the QTE changes nothing. The storm frees Jahffy either way.

### Smoker escape (`enc-lt-smoker-escape`)

- Special boss overlay, `entrySource: 'story'`, auto lock-on.
- Objective UI: **"Escape Smoker. Reach the Merry."**
- **Kill disabled.** Smoker's HP never drops below 50%. Normal hits pass through smoke (`smokeFormActive: true`) and deal 0 damage, with the text "Your attack passes through smoke!"
- Stall tools: a water bucket or seastone prop placed in the streets, or a story item, stuns Smoker for `seastoneStun` 3 s (open world) or 1 turn (turn-based). Stuns only buy time.
- Win: reach the Merry at the pier. `extractProgress` goes from 0 to 1 as the player moves along the escape route through 3 checkpoints. Optional timer 150 s: when it runs out, the storm wind (Dragon) blows the crew to the pier and the escape still succeeds. Never fail the story.
- If the whole squad is knocked out, restart the escape from the last checkpoint, not a game over.
- Flee is reframed as the success path.
- After success: scripted cast-off on the Merry. Do not start Escape the Island. Add `enc-lt-smoker-escape` to the no-escape list.
- If a bug drops Smoker to 0 HP, clamp at 50% and keep the escape path.

```ts
interface SmokerLogiaEscapeRuntime {
  kind: 'smoker_escape';
  smokeFormActive: boolean;
  seastoneStunRemainingSec: number;
  seastoneStunRemainingTurns: number;
  extractProgress: number;   // 0..1
  killDisabled: true;
  dragonWindArmed: boolean;
}
```

Handoff: deep-copy both ways. Convert stun timers with 4.0 s per turn. It is acceptable to lock this encounter to open-world combat. Say which you chose.

### Reverse Mountain teaser and gate (`beat-lt-rm-teaser`)

- Place a sea marker north of `bastion-shoal`, for example about x 355, z -1000. Sailing into it opens the gate modal.
- The modal shows the Reverse Mountain silhouette, an upward current warning, and a Laboon silhouette in the distance. It lists the three checks with pass or fail:
  1. **Story:** Loguetown complete (`rm_story_gate_satisfied`). Hard.
  2. **Ship:** `ship.activeVesselKind === 'going_merry'` and `upgradesInstalled` includes `upg-reinforced-hull` and `upg-storm-sails`. Hard.
  3. **Level:** average level of recruited crew at least 12 (band 12–14 tentative). Soft.
- Outcomes:
  - Story or ship fails: the climb is **blocked**. Show what is missing, for example "The Going Merry needs an Iron-Ribbed Hull and Suncrest Storm Sails." Button: "Turn back".
  - Only level fails: **allowed** with a warning: "The current is far beyond your crew's strength. Go anyway?" Buttons "Turn back" and "Climb anyway". If the player climbs, apply extreme difficulty: strong current push-back and hazard damage.
  - All pass: show "The Grand Line awaits." The climb itself is the next arc and is not built here. Button "Turn back" for now, plus a disabled "Coming soon" note.
- Before `beat-lt-depart`, the marker shows the modal with the story check failed.
- `evaluateRouteGate` handles `requiredFlagId`. Add the ship check in the teaser modal and wherever route travel is started, so the hard ship layer cannot be bypassed.

### Side story

On `beat-lt-depart`, set `side_seagate_unlocked`. Shatter beats become available under the side-story rules. Loguetown flags (`lt_*`) and Shatter flags (`bs_*`) stay separate.

## UI COPY

- Landfall title: "Loguetown: The Town of the Beginning and the End".
- Smoker objective: "Escape Smoker. Reach the Merry." Smoke text: "Your attack passes through smoke!"
- Escape success toast: "The crew escapes Loguetown!"
- Side story toast: "Side Story unlocked: Shatter the Iron Sea-Gate."
- Gate modal title: "Reverse Mountain". Checks labeled "East Blue finale", "Going Merry with reinforced hull and storm sails", "Crew strength (level 12+)".
- All narrative text uses "Jahffy".

## EDGE CASES

1. Enter Bastion before Arlong Park is complete: explore, Loguetown beats locked.
2. Reverse Mountain without Merry or upgrades: hard block with shipyard tip.
3. Reverse Mountain under level: warning, allowed, extreme currents.
4. Smoker at 0 HP by bug: clamp to 50%, escape path continues.
5. Save mid-Smoker: load clears the live fight.
6. Dual layer on Bastion: Loguetown and Shatter flags and arc states separate.
7. Crew member knocked out during escape: existing KO handoff, extract still possible.
8. Old saves that completed Shatter keep it unlocked.

## ACCEPTANCE CHECKLIST

- [ ] Loguetown plays on `bastion-shoal`, shown as "Loguetown". No new island id.
- [ ] Beats locked until Arlong Park departure.
- [ ] Alvida and Buggy return as playable fights or objectives. Tashigi prompts Zoro.
- [ ] Dragon appears only in the cutscene.
- [ ] Smoker cannot be defeated. HP floor 50%. Smoke passes hits through. Reaching the Merry succeeds. Timeout still succeeds through the storm wind. `lt_smoker_escaped` set. No Escape the Island mode.
- [ ] `beat-lt-depart` sets `east_blue_finale_complete`, `rm_story_gate_satisfied`, `side_seagate_unlocked`, and unlocks `route-east-blue-rm`.
- [ ] `beat-lt-rm-teaser` modal enforces story hard, ship hard, level soft (12–14 tentative). Laboon is a silhouette only.
- [ ] No full Reverse Mountain, Crocus, or Laboon gameplay.
- [ ] Saves keep progress. Old saves load. Title screen unchanged. `npm run lint` and tests pass.

## DO NOT

- Do not add a new `AppPhase` or `GameMode`.
- Do not add a campaign / free-roam split.
- Do not add new island ids.
- Do not let the player defeat Smoker.
- Do not build the full Reverse Mountain arc.
- Do not let found boats or the temp boat pass the ship check.
- Do not start Escape the Island after Smoker.
- Do not write "Luffy" in new copy.
- Do not break saves.

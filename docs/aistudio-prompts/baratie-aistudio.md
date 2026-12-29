# Google AI Studio Prompt: Baratie (East Blue arc 4)

**How to use:** paste everything below the line into Google AI Studio with the current `main` branch of `jachiike-madubuko/jah-piece` loaded as project context. This prompt is self-contained. **Prerequisite:** Romance Dawn + Orange Town and Syrup Village are already built. The crew has the Going Merry and Usopp.

---

## ROLE AND GOAL

You are implementing a story feature in Jah-Piece, a 3D React + Three.js + Zustand web game set in the One Piece world, with Black Flag-style naval combat.

**Goal:** add **Baratie** (manga chapters 42–68). The crew sails the Merry to the floating restaurant **Baratie** to find a cook. They meet **Sanji** and **Zeff**. **Don Krieg** arrives with his fleet to seize the restaurant. The crew defends the wharfs. **Zoro fights Dracule Mihawk and loses**: this is a **pure scripted loss** that gives Zoro his scar. Jahffy defeats Don Krieg in a full boss fight with armor, MH5 poison gas, and galleon fire. **Nami steals the Merry** and sails off, which sets up Arlong Park. **Sanji joins** as cook.

## LOCKED DESIGN DECISIONS

1. One open world. No campaign / free-roam split. Title screen unchanged.
2. Captain name in story copy is **"Jahffy"**.
3. Baratie is a floating venue, **`venue-baratie`**, not an island. **No new island ids.** Krieg's fleet waters use `cinderwake-reef` as the naval theater only.
4. **Mihawk is a pure scripted loss.** The player cannot win, kill, or get a graded win. The number of survived patterns only paces the scar cutscene.
5. Sanji fully joins on departure.
6. Nami leaves with the Merry mid-arc (`ba_nami_absconded`). The Merry is recovered in Arlong Park, not here.
7. Escape the Island does not start after Krieg or Mihawk.
8. Baratie unlocks no new side story.
9. Level band **9–12, tentative**.
10. Crew swap keeps existing slot keys. A swap-in tag attack uses only one button, K / R1.

## CURRENT CODE YOU MUST BUILD ON (verified on `main`, plus earlier slices)

From `main`:

- `src/data/story.json`, `src/data/schema.ts`, `src/game/storyEngine.ts` (`advanceStoryBeat`, `syncStoryAvailability`, `handleCombatStoryWriteback`, `getActiveStoryBeat`).
- `src/game/store.ts`: `ShipState`, `installShipUpgrade`, `startCombatEncounter`, `launchStoryBeatEncounter`, `startNavalBattle`, `startIslandEscape`, `bossRetryPrompt`, `retryBossEncounter`, `applyLoadedVoyage`, internal `triggerPostBossEscapeOrDefer`. `src/game/openSeaNavalEngine.ts` holds open-sea naval state (`openSeaNaval` in the store).
- `src/game/bossEncounter.ts`: `BossEncounterRuntime`, `createBossEncounterRuntime`, `beginBossUltimateCutscene`. `BossArchetypeId` in `src/game/variations.ts`.
- `src/game/modeHandoff.ts`: `MODE_HANDOFF_SECONDS_PER_TURN = 4.0`, `secondsToTurns`, `turnsToSeconds`, the two converters.
- `src/game/variations.ts`: `getBeatWorldAnchor` places beat markers on `locationIslandId`. A venue that is not an island needs its own anchor handling (see below).
- `src/data/islands.json`: `cinderwake-reef` zones `cw-glacier-dock`, `cw-obsidian-arch`.
- `src/data/buildables.json`: `upg-bronze-cannons`, `upg-grappling-ram`.
- `src/data/crew.json`: cook `tomas-galley` (`fightingStyle: 'hearth-striker'`) is a template for Sanji's row.

From earlier slices (confirm before starting):

- `saga-east-blue`, `arc-syrup-village`, flag `vessel_going_merry_owned`, `ShipState.activeVesselKind` (`'found_boat' | 'going_merry' | 'temp_boat'`).
- `arcStoryStates`, `isArcComplete`, side-story `kind` / `sideStoryUnlockFlag`, display-name helper, `recruitStoryCrewMember`, `migrateVoyageSave`, no-escape encounter list, boss gimmick runtime handoff pattern.

## STORY DATA

### Arc row

`arc-baratie`: `sagaId: 'saga-east-blue'`, `order: 3`, `kind: 'spine'`, `primaryIslandId: 'cinderwake-reef'`, `islandIds: ['cinderwake-reef']`, `resolutionKind: 'rescue'`, `startsOnLanding: true`, `endsOnDeparture: true`.

`primaryIslandId` must be an existing island id because `validateStoryReferences` checks it. Use `cinderwake-reef` for validation and arc bookkeeping only. Because arc progress is keyed by arc id (`arcStoryStates`), this does not collide with Ashes of the Crimson Wake, which also uses `cinderwake-reef`.

### Venue `venue-baratie`

- Add a floating point of interest, not an island: `{ id: 'venue-baratie', name: 'Baratie', position }`. Place it in open sea between `saltspire-outpost` (x 430, z -230) and `cinderwake-reef` (x -315, z -670), for example at about x 60, z -470. Tune so it is reachable by sailing and not inside an island radius.
- Render a restaurant ship: decks, galley, mast with the fish figurehead, customer pier. Docking uses the existing dock prompt pattern.
- Beat markers for Baratie beats use the venue position. Extend `getBeatWorldAnchor` (or add a wrapper) so a beat with optional `venueId: 'venue-baratie'` anchors at the venue. Keep `locationIslandId: 'cinderwake-reef'` on those beats for validation.
- Store venue discovery as flag `venue_baratie_discovered`. Do not add `venue-baratie` to `islands.json`.

### Phases and beats

Each beat requires `beat_done` on the previous one unless noted.

| Phase | phaseKind | order | Beat | Tag | Place | Encounter | Effects and notes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `p-ba-01` | land | 1 | `beat-ba-sea-meet` | playable | open sea, Merry deck | none | Requires `beat_done: beat-sv-usopp-join` and `flag_set: vessel_going_merry_owned`. Johnny and Yosaku, starvation gag, chart to Baratie. `set_flag: venue_baratie_discovered`. |
| `p-ba-02` | meet_core_cast | 2 | `beat-ba-sanji-meet` | hybrid | venue galley | none | Meal, Sanji's debt to Zeff, Sanji refuses to join. `set_flag: ba_sanji_met`. |
| `p-ba-03` | villain_targets_crew | 3 | `beat-ba-fullbody` | playable | customer deck | `enc-ba-fullbody` | Light skirmish, restaurant rules. Flee allowed. `set_flag: ba_fullbody_beaten`. |
| `p-ba-04` | world_reaction | 4 | `beat-ba-krieg-reveal` | cutscene | sea and decks | none | Krieg's galleon appears. MH5 tease. `set_flag: ba_krieg_arrived`. |
| `p-ba-05` | crew_split | 5 | `beat-ba-nami-abscond` | cutscene | venue pier | none | Night theft. Nami takes the Merry. `set_flag: ba_nami_absconded`. Vessel becomes `temp_boat` (see Ship). |
| `p-ba-06` | parallel_fights | 6 | `beat-ba-wharf-defense` | playable | venue decks, near `cinderwake-reef` | `enc-ba-wharf-defense` | Hold the decks against 3 waves of Krieg pirates. Optional short naval exchange with Krieg's ships using existing naval combat. `set_flag: ba_wharf_held`. |
| `p-ba-07` | first_loss | 7 | `beat-ba-gin` | hybrid | decks | none | Gin refuses to poison the cooks. Krieg's cruelty. `set_flag: ba_gin_spared`. |
| `p-ba-08` | flashback | 8 | `beat-ba-zeff-flashback` | cutscene | story modal | none | Zeff and Sanji on the rock. All Blue dream. `set_flag: ba_zeff_story`. |
| `p-ba-09` | parallel_fights | 9 | `beat-ba-mihawk` | hybrid | isolated deck or reef spit | `enc-ba-mihawk-loss` | Zoro vs Mihawk, scripted loss. Swap to Zoro. `set_flag: ba_mihawk_loss_complete`. |
| `p-ba-10` | captain_fight | 10 | `beat-ba-krieg-boss` | playable | outer deck or boarded galleon | `enc-ba-krieg-boss` | Full C1-5 boss. `set_flag: ba_krieg_defeated`. |
| `p-ba-11` | departure | 11 | `beat-ba-sanji-join` | playable | venue to sea | none | Zeff's blessing. Sanji joins: `recruitStoryCrewMember('sanji')`. Course to Arlong waters (Coralhaven). `set_flag: ba_departed`. |

### Other rows

- `recruitmentArcs`: `rec-sanji`, `characterId: 'sanji'`, steps on `beat-ba-sanji-meet`, `beat-ba-zeff-flashback`, `beat-ba-sanji-join`. Add `wound-sanji-zeff` and `dream-sanji`.
- `antagonists`: `ant-krieg` (rank `arc_boss`), `ant-mihawk` (rank `rival_captain`), `ant-gin`, `ant-fullbody` (lieutenants).
- `fightMatchups`: `match-ba-mihawk` (Zoro vs Mihawk), `match-ba-krieg` (Jahffy vs Krieg).
- New crew row `sanji`: "Sanji", role `cook`, `fightingStyle: 'hearth-striker'`, `recruited: false`, `recruitCostGold: 0`, `weaponId: 'wpn-galley-wraps'`, level about 9.
- Encounters: `enc-ba-fullbody`, `enc-ba-wharf-defense`, `enc-ba-mihawk-loss`, `enc-ba-krieg-boss`, all `islandId: 'cinderwake-reef'`. Enemies: `enemy-fullbody`, `enemy-krieg-pirate`, `enemy-gin`, `enemy-mihawk`, `enemy-krieg`.

## MECHANICS

### Entry gate

Baratie beats stay locked until Syrup Village is complete and `vessel_going_merry_owned` is set. The player may sail past the venue earlier. Show "The Baratie can wait until you have a real ship."

### Party and vessel during the arc

- After `beat-ba-nami-abscond`: Nami is unavailable. Set her `recruited` flag unchanged in data, but mark her absent with flag `ba_nami_absconded`. Absent crew cannot be swapped to and do not follow. Show Nami greyed out in the crew panel with "Left with the Merry".
- Vessel: set `ship.activeVesselKind = 'temp_boat'`, `ship.name = 'Baratie Supply Boat'`, keep hull stats similar to a found boat (`maxHull: 60`, `baseSpeed: 12`, `cannonPower: 6`), `upgradesInstalled: []`. Store the Merry's fittings before the theft in `story.worldFlags.merry_fittings_saved` as a comma-separated string, or in an optional `ShipState.merryStoredUpgrades?: string[]`, and restore them in Arlong Park. The Merry's fittings are **not** lost, because the Merry is stolen, not lost or replaced.
- If the Merry is docked at the venue when Nami leaves, still run the theft.
- If Nami is the active crew member at the theft, switch control to Jahffy.

### Fullbody (`enc-ba-fullbody`)

Comedy Marine skirmish. Flee allowed.

### Wharf defense (`enc-ba-wharf-defense`)

Three waves of `enemy-krieg-pirate` on the decks. Optional naval exchange: if you use naval combat, go through the existing naval start path and the mode coordinator, and return to the deck fight with party HP preserved. If that is risky, stage Krieg's galleon fire as arena hazards instead.

### Mihawk scripted loss (`enc-ba-mihawk-loss`)

- Special boss overlay, `entrySource: 'story'`, lock-on on, flee disabled. Control switches to Zoro at entry. If Zoro is knocked out, revive him to 30% HP for this scene.
- Objective UI: **"Survive. Prove your will."** Never "Defeat Mihawk".
- Mihawk HP is shown but **cannot go below 90%**. Clamp all damage to Mihawk. No kill, no reward for damage.
- Mihawk uses 4 authored patterns: a slow slash line, a wide cone, a ring shockwave, and a cross slash. `patternsRequired = 4`. Each pattern Zoro survives (dodges or takes the hit and stays up) increments `patternsSurvived`.
- When `patternsSurvived >= patternsRequired`, arm and play the scar cutscene: Mihawk cuts Zoro across the chest, Zoro stands and makes his vow, Mihawk leaves. Then the beat completes with `ba_mihawk_loss_complete`.
- If Zoro falls before the pattern count, replay from the start of the encounter with the pattern count reset. This is not a game over.
- Over-leveled or boosted damage still clamps. The cutscene still fires.
- Ultimate: an optional clash cinematic may play, and still ends in Zoro's loss.
- Escape after: off.

```ts
interface MihawkScriptedLossRuntime {
  kind: 'scripted_loss';
  patternsSurvived: number;
  patternsRequired: number;   // 4
  zoroHpFloor: number;        // 1: Zoro cannot be killed out of the scene except by falling, which replays
  scarCutsceneArmed: boolean;
  suppressBossKillReward: true;
}
```

Handoff: if mode switching is allowed in this encounter, deep-copy this object both ways. It is acceptable to lock this encounter to open-world combat if that is simpler. Say which you chose.

### Don Krieg boss (`enc-ba-krieg-boss`)

- C1-5 overlay, `entrySource: 'story'`, auto lock-on, `allowFlee: false`. Archetype: add `'krieg_armada'`, leaning on `marrow_bulwark`. Starting HP about 1.3× Kuro.
- Phase 1 (100–66%): armored bulwark. `armorIntegrity` starts at 100. Hits reduce armor first. While armor is above 0, Krieg takes 50% damage. Heavy and blunt hits reduce armor twice as fast.
- Phase 2 (66–33%): **MH5 poison gas**. Gas fills the arena except one safe wedge of `gasSafeWedgeAngle` 70 degrees, which rotates slowly (12 degrees per second). Standing in gas deals 3% max HP per second. If Sanji is recruited... he is not yet, so Sanji fights as a story ally NPC here and can kick a gas canister away once per phase to widen the safe wedge to 110 degrees for 8 s.
- Phase 3 (33–0%): armor breaks (`armorIntegrity` 0). Spear thrust line telegraphs. Galleon broadside waves every `galleonBarrageCooldownSec` 14 s (open world), 3 turns (turn-based), marked by rings on the deck.
- Player Ultimate is available on the armor-break window.
- Defeat: retry from phase 1.
- **Escape after victory: off.** Add `enc-ba-krieg-boss` and `enc-ba-mihawk-loss` to the no-escape list.

```ts
interface KriegArmadaRuntime {
  kind: 'krieg_armada';
  armorIntegrity: number;            // 0..100
  mh5GasActive: boolean;
  gasSafeWedgeAngle: number;         // degrees
  gasSafeWedgeYaw: number;           // current rotation
  galleonBarrageCooldownSec: number;
  galleonBarrageCooldownTurns: number;
  ginMercyTriggered: boolean;
}
```

Handoff: deep-copy both ways. Convert barrage cooldowns with 4.0 s per turn. Keep wedge angle and yaw. Round-trip loss is a release blocker. Add a unit test.

### Rewards

After Krieg, unlock `upg-bronze-cannons` and `upg-grappling-ram` for purchase at shipyards if they are not already available. Do not auto-install. Zoro gets a scar cosmetic or a "will" flag `zoro_scarred`, with no stat change.

### Departure

On `beat-ba-sanji-join`, Sanji joins even if he was knocked out. Party: Jahffy, Zoro (scarred), Usopp, Sanji, on the `temp_boat`. Nami and the Merry are missing. Show a course marker toward Coralhaven for Arlong Park.

## UI COPY

- Venue label: "Baratie".
- Mihawk objective: "Survive. Prove your will." Damage clamp text: "Mihawk doesn't even flinch."
- Scar cutscene line (Zoro): "Scars on the back are a swordsman's shame."
- Abscond toast: "Nami took the Going Merry!"
- Temp boat toast: "Zeff lends you a supply boat until you find the Merry."
- Sanji join toast: "Sanji joined your crew as cook!"
- All narrative text uses "Jahffy".

## EDGE CASES

1. Merry stolen: temp vessel. Reverse Mountain later still needs the Merry.
2. Sanji knocked out at the join beat: still recruited.
3. Player tries to beat Mihawk: clamp, cutscene still fires.
4. Under-level Krieg: allowed, gas harsher (4% max HP per second).
5. Save mid-Krieg or mid-Mihawk: load clears the live fight.
6. Return to Baratie later: safe restaurant hub, Krieg fleet gone.
7. Nami absent: crew swap skips her. KO auto-handoff skips her.
8. Ashes side story on Cinderwake: its flags and arc state stay separate from Baratie.

## ACCEPTANCE CHECKLIST

- [ ] Baratie reachable as floating venue `venue-baratie`. No new island id. Krieg waters use `cinderwake-reef`.
- [ ] Baratie beats locked until Syrup complete and Merry owned.
- [ ] Nami absconds with the Merry: `ba_nami_absconded` set, Nami absent, vessel `temp_boat`, Merry fittings stored for later.
- [ ] Wharf defense waves work.
- [ ] Mihawk cannot be won. Damage clamps at 90%. Objective says "Survive. Prove your will." Scar cutscene always plays. `ba_mihawk_loss_complete` set.
- [ ] Krieg three phases: armor, MH5 gas safe wedge, armor break with galleon barrages. Retry works. No Escape.
- [ ] Krieg runtime survives open world ↔ turn-based (unit test).
- [ ] Sanji recruited free. Party sails on temp boat toward Coralhaven.
- [ ] Saves keep progress. Old saves load. Title screen unchanged. `npm run lint` and tests pass.

## DO NOT

- Do not add a new `AppPhase` or `GameMode`.
- Do not add a campaign / free-roam split.
- Do not add `venue-baratie` or anything else to `islands.json`.
- Do not let the player defeat or kill Mihawk, and do not grade the loss.
- Do not recover the Merry or bring Nami back in this arc.
- Do not treat Nami's absence as leaving the crew for good. She stays recruited in data and returns in Arlong Park.
- Do not start Escape after Krieg or Mihawk.
- Do not write "Luffy" in new copy.
- Do not break saves.

# C2-1: Story Arc Integration Track (Ongoing)

**Cycle:** Cycle 2 (`C2-1`), ongoing across later cycles  
**Issue:** [#19](https://github.com/jachiike-madubuko/jah-piece/issues/19)  
**Owner:** Jah-Piece PM (tracking); Jah-Piece Researcher (per-arc research and integration specs)  
**Living document:** `docs/product/specs/story-arc-integration.md`. Update the arc tracker and the structural impact log whenever an arc is planned, specified, built, or changed.  
**Baseline:** `main` at `fc4481c` (December 26, 2026).  
**Supersedes:** the C2-1 campaign and free-roam mode split spec in closed PR #24 (`docs/product/specs/campaign-free-roam-split.md` on branch `cursor/c2-1-campaign-free-roam-split-7b81`, kept for reference).

---

## 1. Decision

On December 27, 2026, Jah decided to drop the separate campaign and free-roam modes. In his words: "in any open world RPG you can kind of progress freely. The only real cap is strength/level." Some areas in the campaign should be "gated by extreme difficulty quest unless you are a certain level", for example "making it up reverse Mountain or crossing over into the New World". Those gates open once the player reaches a strength level or acquires certain ship upgrades, which require progress in the main story missions.

Jah refocused this part of the cycle on an ongoing task: add the arcs of One Piece to the game in ways that stay close to the story. Each integration will inevitably change the structure of the game, so the task tracks those changes and stays aware of how each story integration affects other parts of the game.

## 2. Goal

Maintain one ongoing track that adds One Piece story arcs to the game, one arc at a time, in an order and form close to the canon story. For every arc, the track records:

- which canon beats are kept and which liberties are taken;
- what new content and mechanics the arc adds;
- which gates the arc introduces or changes;
- how the arc affects every other game system;
- which save and schema changes the arc needs;
- the Google AI Studio prompt that builds it.

The track is never "done" in the way a single feature is. It stays open while arcs are added, and each arc is delivered as its own scoped child issue, spec, and prompt.

## 3. One world and gating model

### 3.1 One world

- There is one voyage and one open world. The player can sail, explore, fight, recruit, hunt treasure, and upgrade the ship freely.
- The main story missions run inside that same world. They are the authored, manga-faithful spine, but they do not form a separate mode and do not have separate saves.
- The title screen keeps a single voyage entry (Set Sail), Battle Arena, and Continue Voyage. No Campaign or Free Roam choice is added.
- The real limit on progress is the crew's strength and level, supported by gear and ship upgrades.

### 3.2 Gate types

A gate blocks or makes a region, route, or challenge extremely dangerous until a condition is met. Gates should feel like part of the world, not like a menu lock.

| Gate type | What opens it | Typical use |
| --- | --- | --- |
| **Level or strength gate** | The crew reaches a required level or strength. Below it, the area or its guardians are extremely difficult, so the player can try early but is likely to lose. | Regions whose enemies and hazards are far above the player's current power. |
| **Ship-upgrade gate** | The ship has a required upgrade, such as a stronger hull, reinforced keel, or improved sails, that lets it survive the passage. | Dangerous sea routes and crossings. |
| **Main-story-mission gate** | A main story mission is completed. Story missions are also the main source of the levels, gear, and ship upgrades that satisfy the other two gate types. | Story-critical passages and the reveal of new regions. |

A gate can combine types, for example "level 20 or the reinforced hull from the Loguetown story mission". Exact numbers are not set yet and need Jah's decision.

### 3.3 Canonical gate examples

| Gate | Where it leads | Intended gating |
| --- | --- | --- |
| **Reverse Mountain** | From the East Blue into the Grand Line | Climbing the Reverse Mountain current is extremely difficult for an under-leveled crew or an under-upgraded ship. It opens when the crew reaches the required strength, or when the ship has the upgrades earned through the East Blue main story missions. |
| **Crossing into the New World** | From the first half of the Grand Line into the New World, past the Red Line | The crossing is extremely difficult without enough strength and ship upgrades. It opens through levels and ship upgrades earned by progress in the Grand Line main story missions. |

### 3.4 Existing gates in the game

`src/data/story.json` already has two route gates that use story progress:

- `gate-windward-saltspire` ("Windward Departure Clearance") requires completing Arc I, "The Taxman's Tide".
- `gate-saltspire-bastion` ("Iron Sea-Gate Poneglyph Cipher") requires completing Arc II and deciphering the Saltspire Tide-Cipher Poneglyph.

These are main-story-mission gates in the new model. Crew members already have `level` and `xp` fields (`src/data/schema.ts`), and the ship has upgrades in hull, sails, cannons, and boarding slots, so level and ship-upgrade gates have existing data to build on. How the existing original Saga I arcs relate to the canon One Piece arcs is an open question (section 9).

## 4. Per-arc integration checklist template

Copy this template for each arc and fill it in before the arc's Google AI Studio prompt is written.

```markdown
### Arc: <canon arc name> (<saga>)

- **Child issue:** #
- **Status:** not started | research | spec | prompt ready | in build | shipped
- **Spec:** docs/product/specs/<arc-slug>.md
- **AI Studio prompt:** docs/product/prompts/<arc-slug>-aistudio.md

#### Canon beats kept
- 

#### Liberties taken (and why)
- 

#### New content
- Locations and islands:
- Enemies and factions:
- Bosses:
- Crew recruits and allies:
- Items, gear, and ship upgrades:
- New mechanics:

#### Gates introduced or changed
- Gate, type (level / ship upgrade / main story mission), requirement, what it unlocks:

#### Impact on other systems
| System | Impact | Follow-up needed |
| --- | --- | --- |
| Combat (open-world and turn-based) | | |
| Crew and recruiting | | |
| Naval and ship upgrades | | |
| Boss mode | | |
| Mode transitions | | |
| Save data | | |
| UI and menus | | |
| Difficulty and leveling | | |
| Map and world | | |

#### Save and schema changes
- New fields, new IDs, migration of existing saves:

#### Structural impact log entries added
- 
```

## 5. Arc tracker

Status values: **in game** (content exists on `main`), **not started**, **research**, **spec**, **prompt ready**, **in build**, **shipped**.

### 5.1 Existing original story on `main`

| Order | Arc | Setting | Status | Notes |
| --- | --- | --- | --- | --- |
| 1 | The Taxman's Tide (`arc-windward-tide`) | Windward Cay | in game | 16 phases, 8 beats. Opens `gate-windward-saltspire`. |
| 2 | Ashes of the Crimson Wake (`arc-saltspire-ashes`) | Saltspire Outpost and Cinderwake Reef | in game | 10 phases, 5 beats. Tide-Cipher gate into Arc III. |
| 3 | Shatter the Iron Sea-Gate (`arc-bastion-seagate`) | Bastion Shoal | in game | 8 phases, 4 beats. Commander Vane boss. |

These three arcs belong to the original "Saga I: The Suncrest Horizon". Whether they stay, are reworked into canon arcs, or become side stories is an open question for Jah.

### 5.2 Canon arcs to integrate (East Blue first)

| Order | Canon arc | Saga | Status | Gates | Child issue |
| --- | --- | --- | --- | --- | --- |
| 1 | Romance Dawn | East Blue | not started | | |
| 2 | Orange Town | East Blue | not started | | |
| 3 | Syrup Village | East Blue | not started | | |
| 4 | Baratie | East Blue | not started | | |
| 5 | Arlong Park | East Blue | not started | | |
| 6 | Loguetown | East Blue | not started | Leads to Reverse Mountain | |
| 7 | Reverse Mountain | Grand Line entry | not started | **Reverse Mountain gate** into the Grand Line | |
| 8 | Whisky Peak | Arabasta | not started | | |
| 9 | Little Garden | Arabasta | not started | | |
| 10 | Drum Island | Arabasta | not started | | |
| 11 | Arabasta | Arabasta | not started | | |
| 12 | Jaya | Sky Island | not started | | |
| 13 | Skypiea | Sky Island | not started | | |
| 14 | Long Ring Long Land | Water 7 | not started | | |
| 15 | Water 7 | Water 7 | not started | | |
| 16 | Enies Lobby | Water 7 | not started | | |
| 17 | Post-Enies Lobby | Water 7 | not started | | |
| 18 | Thriller Bark | Thriller Bark | not started | | |
| 19 | Sabaody Archipelago | Summit War | not started | | |
| 20 | Amazon Lily | Summit War | not started | | |
| 21 | Impel Down | Summit War | not started | | |
| 22 | Marineford | Summit War | not started | | |
| 23 | Post-War | Summit War | not started | | |
| 24 | Return to Sabaody | Summit War | not started | | |
| 25 | Fish-Man Island | Fish-Man Island | not started | **New World crossing gate** after this arc | |
| 26 | Punk Hazard | Dressrosa | not started | | |
| 27 | Dressrosa | Dressrosa | not started | | |
| 28 | Zou | Whole Cake Island | not started | | |
| 29 | Whole Cake Island | Whole Cake Island | not started | | |
| 30 | Levely | Whole Cake Island | not started | | |
| 31 | Wano Country | Wano Country | not started | | |
| 32 | Egghead | Final Saga | not started | | |
| 33 | Elbaf | Final Saga | not started | | |

Arc and saga names follow the common fan grouping of the manga. Short filler or cover arcs are left out and can be added if Jah wants them. The order of integration after the East Blue is a proposal and can change.

## 6. Structural impact log

Every arc addition must add at least one entry here, even if the entry says "no structural change", so the track keeps a record of how story integration changes the game.

| Date | Arc or decision | Systems affected | Structural change | Follow-up issues or PRs |
| --- | --- | --- | --- | --- |
| 2026-12-27 | Jah drops the campaign and free-roam split | Title screen, saves, story engine, mode transitions, world gating | One open world with one voyage. Progress is limited by level, ship upgrades, and main story missions instead of by mode. No title-screen split, no per-mode saves, no import flow. C2-1 becomes this ongoing track. | PR #24 closed; issue #19 rewritten; this document |

## 7. Salvaged from the PR #24 split spec

The split spec audited `main` at `fc4481c`. These findings remain useful for the story integration track:

- **Story baseline.** `src/data/story.json` (schema version 4.0.0) holds one saga, three arcs, 34 phases, and 17 beats, plus questlines, antagonists, fight matchups, crew split groups, wounds, dreams, foreshadowing threads, world reactions, offscreen events, recruitment arcs, rival crews, sea routes, route gates, Poneglyph clues, and arc outcomes. This is the content structure each new canon arc will extend.
- **Oda-pattern arc shape.** Each existing arc starts on landing and ends on departure, and requires a crew split, a first loss, and a feast. This pattern is a useful starting template for canon arcs.
- **Story engine.** `src/game/storyEngine.ts` provides `validateStoryReferences`, `createInitialStorySaveState`, `evaluateCondition`, `isBeatUnlocked`, `syncStoryAvailability`, `getActiveStoryBeat`, and helpers for beat completion, combat outcomes, recruitment, and deciphering.
- **Story save state.** `StorySaveState` in `src/data/schema.ts` holds `activeSagaId`, `activeArcId`, `beatStates`, `questlineStates`, `islandStoryStates`, relationships, recruitment, rivalry, `arcOutcomes`, flags, clues, routes, and `eventLog`. New arcs will add to this state, and each addition must say how existing saves migrate.
- **Story UI.** `StoryBeatModal.tsx` shows beats, choices, skill checks, and encounter launches. `CampaignDrawer.tsx` is the campaign log and beat tracker.
- **Saves.** One local save (`azure_horizon_pirate_rpg_save_v1`) and three cloud slots through `/api/saves`, stored in Neon (`campaign_slots`, `player_state` with `storyState` jsonb and full `payload` jsonb). Settings, control bindings, UI preferences, and tutorial completion live outside the voyage save. With one world, the save layout stays as it is.
- **Mode transitions.** `src/game/modeTransition.ts` and the C1-1 contract remain the coordinator for gameplay mode changes. Arc beats that launch combat, boss fights, escapes, or naval play go through it.
- **Boss and escape handoffs.** Story captain and commander fights can use the C1-5 boss encounter rules, and post-boss escape uses the existing escape trigger.
- **Battle Arena.** It stays a standalone title-screen option outside story progression.
- **Reference pattern.** Assassin's Creed: Black Flag places story missions inside an open sea map where progress unlocks regions and free sailing is always available. This matches the one-world model with gates.

## 8. Dropped from the PR #24 split spec

- Two voyage kinds, `campaign` and `free_roam`.
- Splitting Set Sail into Campaign and Free Roam, and a mode-aware smart Continue.
- Separate crew, gear, ship, bounty, gold, and island progress per mode, and separate local save keys per mode.
- The `playMode` save field, `playMode` cloud slot tags, and migration of legacy saves to `campaign`.
- The sandbox story profile that idled beats and questlines in free roam.
- New transition reasons and guards for voyage kinds.
- The one-way New Game+ import from campaign into free roam, and the post-Arc III epilogue offer.
- The planned prompt `docs/product/prompts/campaign-free-roam-split-aistudio.md`.
- The eight open questions in the split spec, which were all about the split.

## 9. Open questions for Jah

1. **Existing Saga I arcs.** Should the original arcs (The Taxman's Tide, Ashes of the Crimson Wake, Shatter the Iron Sea-Gate) stay as the opening story before the canon arcs, be reworked into canon East Blue arcs, or become side stories in the one world?
2. **First canon arc.** Should integration start with Romance Dawn, or with another East Blue arc?
3. **Gate numbers.** What levels or ship upgrades should open Reverse Mountain and the New World crossing, and should an under-leveled player be allowed to attempt a gate and face extreme difficulty?

## 10. Workflow

- Jah-Piece PM keeps issue #19, this document, and the roadmap current.
- For each arc, Jah-Piece PM opens a scoped child issue and routes it to Jah-Piece Researcher for canon research and an integration spec that fills in the checklist in section 4.
- Jah-Piece Proto builds a slice only if an arc introduces a mechanic or control that needs a runnable test.
- Jah-Piece PM writes the arc's Google AI Studio prompt, and Jah builds it in Google AI Studio.
- After each arc, the arc tracker and structural impact log are updated.
- All work uses feature branches and pull requests. Nothing is pushed to `main` or merged without Jah's approval, and bots make no `src/` changes.

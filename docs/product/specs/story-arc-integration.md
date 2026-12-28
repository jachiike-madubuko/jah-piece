# C2-1: Story Arc Integration Track (Ongoing)

**Cycle:** Cycle 2 (`C2-1`), ongoing across later cycles  
**Issue:** [#19](https://github.com/jachiike-madubuko/jah-piece/issues/19)  
**Owner:** Jah-Piece PM (tracking); Jah-Piece Researcher (per-arc research and integration specs)  
**Living document:** `docs/product/specs/story-arc-integration.md`. Update the arc tracker and the structural impact log whenever an arc is planned, specified, built, or changed.  
**Baseline:** `main` at `fc4481c` (December 26, 2026).  
**Supersedes:** the C2-1 campaign and free-roam mode split spec in closed PR #24 (`docs/product/specs/campaign-free-roam-split.md` on branch `cursor/c2-1-campaign-free-roam-split-7b81`, kept for reference).

**Operational artifacts (keep in sync with this doc):**

| Artifact | Path |
| --- | --- |
| Per-arc checklist template | `docs/product/arcs/checklist-template.md` |
| Arc tracker | `docs/product/arcs/arc-tracker.md` |
| Structural impact log | `docs/product/arcs/structural-impact-log.md` |
| Per-arc specs | `docs/product/arcs/<arc-slug>.md` |
| AI Studio prompts | `docs/product/prompts/<arc-slug>-aistudio.md` |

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

A gate can combine types. Soft/hard policy and ship ladder are decided (§9.3). Level bands **12–14** (Reverse Mountain) and **32–38** (New World) are **TENTATIVE PLACEHOLDERS** pending Jah confirmation.

**Ship ladder:** found boats (early East Blue, no fixed flagship name; **spend-only** fittings, lost with the boat) → **Going Merry** (Syrup Village; does not inherit found-boat fittings) → **Thousand Sunny** (Post-Enies Lobby) + coating for the New World undersea route.

### 3.3 Canonical gate examples

| Gate | Where it leads | Intended gating |
| --- | --- | --- |
| **Reverse Mountain** | From the East Blue into the Grand Line | Soft level (**TENTATIVE PLACEHOLDER 12–14**); hard **Going Merry** + hull/sails; hard Loguetown / East Blue finale story. Found boats cannot climb. |
| **Crossing into the New World** | Past the Red Line after Fish-Man Island | Soft level (**TENTATIVE PLACEHOLDER 32–38**); hard **Thousand Sunny** + coating; hard Return to Sabaody + coating story. |

### 3.4 Existing gates in the game

`src/data/story.json` already has two route gates that use story progress:

- `gate-windward-saltspire` ("Windward Departure Clearance") requires completing Arc I, "The Taxman's Tide".
- `gate-saltspire-bastion` ("Iron Sea-Gate Poneglyph Cipher") requires completing Arc II and deciphering the Saltspire Tide-Cipher Poneglyph.

These are main-story-mission gates in the new model. Crew members already have `level` and `xp` fields (`src/data/schema.ts`), and the ship has upgrades in hull, sails, cannons, and boarding slots, so level and ship-upgrade gates have existing data to build on. Saga I arcs are side stories with unlocks decided in §9.1. Early voyages use the found-boat system (§9.3), not a fixed named flagship. Existing upgrade ids used by the Reverse Mountain hard ship layer include `upg-reinforced-hull` and `upg-storm-sails` in `src/data/buildables.json`.

### 3.5 East Blue progression overview (RD → RM gate)

One open world. Canon East Blue plays as the main spine on remapped Suncrest islands. Saga I content demotes to side stories after matching canon clears. Per-arc specs: `docs/product/arcs/`. PW compression research: `docs/product/arcs/research/pirate-warriors-arc-adaptation.md` (**PW4 Dramatic Log skips East Blue**; East Blue stage lessons come from **PW3 Legend Log**; NotebookLM notebook `40fd4dbb-c1b7-4a29-be73-22106142eaa9`).

#### Decisions (Dec 28, 2026) — Jah

Jah accepted the East Blue SV→LT defaults. Tagged **Jah**:

1. **Level bands (TENTATIVE placeholders, kept):** Romance Dawn **1–6**; Orange Town **5–8**; Syrup Village **7–10**; Baratie **9–12**; Arlong Park **11–14**; Reverse Mountain soft gate **12–14**. Loguetown uses the late East Blue **11–14** band (same window as AP exit / RM approach). Numbers stay TENTATIVE until a later numeric balance pass; the *shape* of the ladder is decided.
2. **Arlong Park** remaps to **`coralhaven-atoll` dual-layer** (not Cinderwake).
3. **Baratie** is floating POI **`venue-baratie`** with no new island id (Cinderwake remains naval theater only).
4. **Mihawk** is a **pure scripted loss**; pattern count only paces the scar cutscene (no kill, no graded “win”).
5. **Post-Loguetown RM entry** uses **`beat-lt-rm-teaser`** gate modal on the north sea route (`route-east-blue-rm`).

These five are closed. Do not re-list them as open questions.

#### Gating ladder

| Step | Arc id | Level band (TENTATIVE, Jah) | Ship | Story in | Story out / unlocks |
| --- | --- | --- | --- | --- | --- |
| 1 | `arc-romance-dawn-orange-town` (RD segment) | 1–6 | Found boats (spend-only fittings) | Voyage start | Zoro join |
| 2 | same arc (OT segment) | 5–8 | Found boats | RD segment done | Taxman's Tide; **Nami full join** |
| 3 | `arc-syrup-village` | 7–10 | **Going Merry** granted clean | RD+OT complete | Ashes; Usopp join; Merry coastal |
| 4 | `arc-baratie` | 9–12 | Merry → absconded mid-arc | Syrup + Merry | Sanji join; Nami/Merry missing |
| 5 | `arc-arlong-park` | 11–14 | Merry recovered | Baratie abscond | Nami **wound resolved** (not join) |
| 6 | `arc-loguetown` | 11–14 | Merry | Arlong complete | Shatter; `rm_story_gate_satisfied`; `beat-lt-rm-teaser` |
| 7 | Reverse Mountain **gate** (full arc later) | Soft **12–14** | Hard Merry + `upg-reinforced-hull` + `upg-storm-sails` | Hard Loguetown | Grand Line entry |

Under-level attempts: allowed at extreme difficulty. Under-ship / missing story identity crossings: blocked.

#### Crew join order

Jahffy (start) → Zoro (Romance Dawn) → Nami (Orange Town, **full join**) → Usopp (Syrup Village) → Sanji (Baratie). Arlong Park is Nami’s personal arc only.

#### Ship timeline

Found boats (early East Blue; fittings lost with the boat) → **Going Merry** at Syrup Village from Kaya / butler Merry (no inherited fittings) → temporary craft if Merry is stolen at Baratie → Merry recovered at Arlong Park → **Thousand Sunny** at Post-Enies Lobby (later) + coating before New World.

#### Island remap (East Blue)

| Canon | Existing id |
| --- | --- |
| Foosha / Shells | `windward-cay` |
| Orange Town | `coralhaven-atoll` |
| Syrup Village | `saltspire-outpost` |
| Baratie | Floating `venue-baratie` + `cinderwake-reef` naval theater (no new island) |
| Cocoyashi / Arlong Park | `coralhaven-atoll` dual-layer after OT |
| Loguetown | `bastion-shoal` |
| RM approach | Sea `route-east-blue-rm` (teaser only in Loguetown spec) |

## 4. Per-arc integration checklist template

**Canonical copy:** `docs/product/arcs/checklist-template.md` (includes the Oda-pattern beat backbone and full field list). Summary below for quick reference; prefer the arcs copy when filling a new arc.

### 4.1 Oda-pattern beat backbone (analysis consensus)

Not an Oda-stated formula. Reread / structure consensus; Arlong Park is the textbook case. Default spine for canon-close arcs:

1. Arrival + mystery  
2. Local tyrant reveal  
3. Crew split / setbacks  
4. Crewmate backstory + plea for help  
5. Duel climax (captain vs boss)  
6. Party + departure (bounty and/or new member)

Existing Saga I arcs already require landing, crew split, first loss, feast, and departure. Map canon onto that machinery.

### 4.2 Template (abbreviated)

```markdown
### Arc: <canon arc name> (<saga>)

- **Child issue:** #
- **Status:** not started | research | spec | prompt ready | in build | shipped
- **Spec:** docs/product/arcs/<arc-slug>.md
- **AI Studio prompt:** docs/product/prompts/<arc-slug>-aistudio.md
- **Canon chapter range:** ch. X–Y (verify on https://onepiece.fandom.com/wiki/Story_Arcs)

#### Canon beats kept (map to Oda-pattern slots + game beats)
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
- Gate, type (level / ship upgrade / main story mission), soft or hard, requirement, what it unlocks:

#### Ship state / map regions / systems touched
- See full tables in docs/product/arcs/checklist-template.md

#### Save and schema changes
- New fields, new IDs, migration of existing saves:

#### Structural impact log entries added
- 
```

## 5. Arc tracker

**Canonical table:** `docs/product/arcs/arc-tracker.md` (chapter ranges verified against Fandom). Summary:

Status values: **in game**, **side story**, **not started**, **research**, **spec**, **prompt ready**, **in build**, **shipped**.

### 5.1 Existing original story on `main`

| Order | Arc | Setting | Status | Unlocks after | Notes |
| --- | --- | --- | --- | --- | --- |
| 1 | The Taxman's Tide (`arc-windward-tide`) | Windward Cay | in game → **side story** | RD + Orange Town slice | 16 phases, 8 beats. Opens `gate-windward-saltspire`. |
| 2 | Ashes of the Crimson Wake (`arc-saltspire-ashes`) | Saltspire Outpost and Cinderwake Reef | in game → **side story** | Syrup Village | 10 phases, 5 beats. Tide-Cipher gate into Arc III. |
| 3 | Shatter the Iron Sea-Gate (`arc-bastion-seagate`) | Bastion Shoal | in game → **side story** | Loguetown | 8 phases, 4 beats. Commander Vane boss. |

These three arcs belong to the original "Saga I: The Suncrest Horizon". **Decided 2026-12-28:** demote to side stories with unlocks in §9.1.

### 5.2 Canon arcs to integrate (East Blue through New World entry)

| Order | Canon arc | Saga | Chapters | Status | Gates | Child issue |
| --- | --- | --- | --- | --- | --- | --- |
| 1–2 | Romance Dawn + Orange Town (**one slice**, `arc-romance-dawn-orange-town`) | East Blue | 1–7 + 8–21 | **spec** (`romance-dawn-orange-town.md`) | Found boats (spend-only); Nami full join; unlocks Taxman's Tide | |
| 3 | Syrup Village (`arc-syrup-village`) | East Blue | 22–41 | **spec** (`syrup-village.md`) | Going Merry clean; Usopp; unlocks Ashes; band 7–10 TENTATIVE | |
| 4 | Baratie (`arc-baratie`) | East Blue | 42–68 | **spec** (`baratie.md`) | Sanji; Mihawk pure scripted loss; Krieg naval; `venue-baratie`; band 9–12 TENTATIVE | |
| 5 | Arlong Park (`arc-arlong-park`) | East Blue | 69–95 | **spec** (`arlong-park.md`) | Nami personal arc (not join); Coralhaven dual-layer; band 11–14 TENTATIVE | |
| 6 | Loguetown (`arc-loguetown`) | East Blue | 96–100 | **spec** (`loguetown.md`) | Smoker escape; Shatter; `beat-lt-rm-teaser`; band 11–14 TENTATIVE | |
| 7 | Reverse Mountain | Grand Line entry | 101–105 | not started (teaser in Loguetown) | **Reverse Mountain gate** | |
| 8 | Whisky Peak | Arabasta | 106–114 | not started | | |
| 9 | Little Garden | Arabasta | 115–129 | not started | | |
| 10 | Drum Island | Arabasta | 130–154 | not started | | |
| 11 | Arabasta | Arabasta | 155–217 | not started | | |
| 12 | Jaya | Sky Island | 218–236 | not started | | |
| 13 | Skypiea | Sky Island | 237–302 | not started | | |
| 14 | Long Ring Long Land | Water 7 | 303–321 | not started | | |
| 15 | Water 7 | Water 7 | 322–374 | not started | | |
| 16 | Enies Lobby | Water 7 | 375–430 | not started | | |
| 17 | Post-Enies Lobby | Water 7 | 431–441 | not started | Thousand Sunny gained | |
| 18 | Thriller Bark | Thriller Bark | 442–489 | not started | | |
| 19 | Sabaody Archipelago | Summit War | 490–513 | not started | Coating prep | |
| 20 | Amazon Lily | Summit War | 514–524 | not started | | |
| 21 | Impel Down | Summit War | 525–549 | not started | | |
| 22 | Marineford | Summit War | 550–580 | not started | | |
| 23 | Post-War | Summit War | 581–597 | not started | | |
| 24 | Return to Sabaody | Fish-Man Island | 598–602 | not started | Reunion before undersea crossing | |
| 25 | Fish-Man Island | Fish-Man Island | 603–653 | not started | **New World crossing gate** after this arc | |
| 26+ | Punk Hazard → Elbaf | later sagas | see arc-tracker | not started | | |

Chapter ranges verified 2026-12-28 against [Story Arcs (Fandom)](https://onepiece.fandom.com/wiki/Story_Arcs). Short filler or cover arcs are left out unless Jah asks. Order after East Blue can change; the two named gates should not.

## 6. Structural impact log

**Canonical running log:** `docs/product/arcs/structural-impact-log.md`. Mirror major rows here.

Every arc addition must add at least one entry, even if the entry says "no structural change".

| Date | Arc or decision | Systems affected | Structural change | Follow-up issues or PRs |
| --- | --- | --- | --- | --- |
| 2026-12-27 | Jah drops the campaign and free-roam split | Title screen, saves, story engine, mode transitions, world gating | One open world with one voyage. Progress is limited by level, ship upgrades, and main story missions instead of by mode. No title-screen split, no per-mode saves, no import flow. C2-1 becomes this ongoing track. | PR #24 closed; issue #19 rewritten; this document |
| 2026-12-28 | Q1–Q3 recommendations + arcs/ tracking artifacts | Docs only: checklist, tracker, impact log, first-arc spec | Operational docs under `docs/product/arcs/`; recommendations recorded | PR #26 (later revised same day) |
| 2026-12-28 | Jah decisions: RD+OT slice, found boats, Windward remap, Jahffy, Saga I unlocks | Remap Foosha/Shells → `windward-cay`; Orange Town → `coralhaven-atoll` | Found boats → Merry → Sunny; level bands TENTATIVE; beat copy Jahffy | Combined first-slice flags + side-story unlocks | `romance-dawn-orange-town.md`; PR #26 |
| 2026-12-28 | §9.5 closed: spend-only fittings (Jah); Nami full join at OT (Jah); one arc id + Buggy chop-chop handoff fields (PM) | none new | Found-boat fittings lost with boat; Arlong Park = Nami personal arc; `arc-romance-dawn-orange-town` with `p-rd-`/`p-ot-` namespaces | `BuggyChopChopRuntime` on boss overlay for OW↔TB | Final docs edit on PR #26 |
| 2026-12-28 | East Blue SV→LT specs + PW research | Remaps Saltspire/Cinderwake/Coralhaven dual-layer/Bastion; `venue-baratie`; `route-east-blue-rm` | Arc ids `arc-syrup-village`…`arc-loguetown`; Usopp/Sanji recruits; vessel ladder; five boss/escape runtimes; Saga I unlocks refined | Naval Krieg; Mihawk scripted loss; Smoker escape; C1-3 split duels at Arlong | Specs + `research/pirate-warriors-arc-adaptation.md` (PW4 skips EB Dramatic Log) |
| 2026-12-28 | Jah accepts EB SV→LT defaults (§3.5) + NotebookLM PW pass | none new (confirms Coralhaven AP + `venue-baratie`) | Level ladder shape decided (bands still TENTATIVE numbers); Mihawk pure scripted loss; `beat-lt-rm-teaser` | none | Research doc revised: TE vs main objectives; unverified PW3 subtitles downgraded; Smoker PW3-kill vs jah-piece escape explained | PR #32 edit |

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

## 9. Decisions (2026-12-28)

All former open questions for this track are **decided**. Spec: `docs/product/arcs/romance-dawn-orange-town.md`. Labels: **Jah** = Jah decision; **PM** = Jah-Piece PM call.

### 9.1 Saga I arcs → side stories with gated unlocks (Jah)

Demote Taxman's Tide, Ashes of the Crimson Wake, and Shatter the Iron Sea-Gate to side stories. They unlock **after** the matching canon arc (or combined slice) is completed.

| Saga I side story | Matching canon (Q1 map) | Unlocks after |
| --- | --- | --- |
| The Taxman's Tide | Shells Town tyranny + Orange Town liberation | **Romance Dawn + Orange Town** slice complete |
| Ashes of the Crimson Wake | Syrup Village ambush / navigator charts | **Syrup Village** complete |
| Shatter the Iron Sea-Gate | Loguetown Marine pressure + gate fantasy | **Loguetown** complete |

Do not remap Kaelen→Zoro or Mira→Nami.

### 9.2 First slice = Romance Dawn + Orange Town together (Jah)

One first build slice: Romance Dawn (ch. 1–7) + Orange Town (ch. 8–21). Zoro recruit, Nami **full crew join** at Orange Town, Morgan and Buggy as C1-5 bosses, Buggy’s Bara Bara no Mi rules. Beat copy uses **Jahffy** (not Luffy).

**Arlong Park (later):** Nami’s personal arc (backstory, plea, Cocoyashi liberation). It is **not** her join event.

### 9.3 Gates, ships, fittings, and under-leveled policy

**Policy (Jah):** Soft level gates; hard ship gates; hard story gates for identity crossings.

**Ship ladder (Jah):**

1. **Found boats** for early East Blue (no fixed early flagship name).
2. **Going Merry** from Syrup Village.
3. **Thousand Sunny** from Post-Enies Lobby (+ **coating** before the New World undersea route).

**Found-boat fittings (Jah):** **Spend-only** on the active found boat. Fittings are **lost when that boat is lost or replaced**. Nothing banks into the Going Merry.

#### Reverse Mountain

| Layer | Soft / hard | Value |
| --- | --- | --- |
| Level / strength | Soft | **TENTATIVE PLACEHOLDER (Jah: keep until confirmed):** crew average **level 12–14**. |
| Ship | Hard | **Going Merry** + `upg-reinforced-hull` + `upg-storm-sails` (or Merry reverse-current upgrade). Found boats cannot climb. |
| Story | Hard | Loguetown / East Blue finale complete. |

#### New World crossing

| Layer | Soft / hard | Value |
| --- | --- | --- |
| Level / strength | Soft | **TENTATIVE PLACEHOLDER (Jah: keep until confirmed):** crew average **level 32–38**. |
| Ship | Hard | **Thousand Sunny** + **coating**. |
| Story | Hard | Return to Sabaody complete + coating obtained. |

| Gate type | Under-requirement attempt? |
| --- | --- |
| Level / strength | Yes (warning + extreme difficulty) |
| Ship (Merry / Sunny / coating) | No |
| Main story (identity crossings) | No |

### 9.4 Island remap (Jah)

| Canon place | Existing id | Zones |
| --- | --- | --- |
| Foosha Village | `windward-cay` | `wc-harbor-quay`, `wc-tavern-quarter` |
| Shells Town | `windward-cay` | `wc-beacon-heights`, `wc-amber-divide` |
| Orange Town | `coralhaven-atoll` | `ch-sun-pier`, `ch-bazaar-ring`, `ch-drydock-basin` |

No new island ids for the first slice.

### 9.5 Story data id for the combined slice (PM)

**One** `story.json` arc id: `arc-romance-dawn-orange-town`.

Namespace phases and beats inside it:

| Segment | Phase id prefix | Beat id prefix | `order` |
| --- | --- | --- | --- |
| Romance Dawn | `p-rd-` | `beat-rd-` | contiguous low block (e.g. 1–16) |
| Orange Town | `p-ot-` | `beat-ot-` | contiguous high block after RD (e.g. 17+) |

Optional phase/beat field `segment: 'romance_dawn' | 'orange_town'` for UI filters. Do not invent a second arc id.

### 9.6 Buggy split-body handoff fields (PM)

Buggy gets a dedicated chop-chop runtime on the C1-5 `BossEncounterRuntime` overlay. OW↔TB mid-fight handoff **must** preserve it (extends C1-5 §4.5 / C1-1 `modeHandoff`). Concrete fields are specified in `romance-dawn-orange-town.md` §8.4.1.

### 9.7 Remaining open questions

None for the East Blue SV→LT defaults. Jah accepted them on Dec 28, 2026 (§3.5). Level **numbers** remain TENTATIVE placeholders inside the decided ladder shape until a later balance pass. Do not reopen §9.1–§9.6 locks.

## 10. Workflow

- Jah-Piece PM keeps issue #19, this document, and the roadmap current.
- For each arc, Jah-Piece PM opens a scoped child issue and routes it to Jah-Piece Researcher for canon research and an integration spec under `docs/product/arcs/` that fills `checklist-template.md`.
- Jah-Piece Proto builds a slice only if an arc introduces a mechanic or control that needs a runnable test.
- Jah-Piece PM writes the arc's Google AI Studio prompt at `docs/product/prompts/<arc-slug>-aistudio.md`, and Jah builds it in Google AI Studio.
- After each arc, `arc-tracker.md`, `structural-impact-log.md`, and this living document are updated.
- Canon chapter ranges must be verified against [Story Arcs (Fandom)](https://onepiece.fandom.com/wiki/Story_Arcs) before a prompt is marked ready. Supporting analysis: [Library of Ohara](https://thelibraryofohara.com), [Arlong Park.net](https://arlongpark.net), [r/OnePiece wiki](https://www.reddit.com/r/OnePiece/wiki), [SBS](https://onepiece.fandom.com/wiki/SBS).
- All work uses feature branches and pull requests. Nothing is pushed to `main` or to `docs/cycle-2-roadmap` directly, nothing is merged without Jah's approval, and bots make no `src/` changes.

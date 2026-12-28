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

| Order | Arc | Setting | Status | Notes |
| --- | --- | --- | --- | --- |
| 1 | The Taxman's Tide (`arc-windward-tide`) | Windward Cay | in game → candidate **side story** | 16 phases, 8 beats. Opens `gate-windward-saltspire`. |
| 2 | Ashes of the Crimson Wake (`arc-saltspire-ashes`) | Saltspire Outpost and Cinderwake Reef | in game → candidate **side story** | 10 phases, 5 beats. Tide-Cipher gate into Arc III. |
| 3 | Shatter the Iron Sea-Gate (`arc-bastion-seagate`) | Bastion Shoal | in game → candidate **side story** | 8 phases, 4 beats. Commander Vane boss. |

These three arcs belong to the original "Saga I: The Suncrest Horizon". **Recommendation (pending Jah):** demote to East Blue / Suncrest Sea side stories. See §9.1.

### 5.2 Canon arcs to integrate (East Blue through New World entry)

| Order | Canon arc | Saga | Chapters | Status | Gates | Child issue |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Romance Dawn | East Blue | 1–7 | **spec** (`docs/product/arcs/romance-dawn.md`) | tutorial / first recruit | |
| 2 | Orange Town | East Blue | 8–21 | not started | | |
| 3 | Syrup Village | East Blue | 22–41 | not started | Going Merry gained | |
| 4 | Baratie | East Blue | 42–68 | not started | | |
| 5 | Arlong Park | East Blue | 69–95 | not started | | |
| 6 | Loguetown | East Blue | 96–100 | not started | Leads to Reverse Mountain | |
| 7 | Reverse Mountain | Grand Line entry | 101–105 | not started | **Reverse Mountain gate** | |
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
| 2026-12-28 | Q1–Q3 recommendations + arcs/ tracking artifacts | Docs only: checklist, tracker, impact log, Romance Dawn spec | Operational docs live under `docs/product/arcs/`; Saga I demotion and gate numbers proposed; first arc = Romance Dawn | Stacked docs PR on `docs/cycle-2-roadmap` |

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

## 9. Open questions for Jah — recommendations

These are Researcher recommendations. Jah decides. Until then, Romance Dawn and the tracking artifacts assume the recommended answers.

### 9.1 Q1 — Existing Saga I arcs (Taxman's Tide, Ashes of the Crimson Wake, Shatter the Iron Sea-Gate)

**Recommendation: demote to side stories** in the Suncrest Sea / East Blue open world. Do not keep them as the opening spine. Do not fully rework them into named canon arcs.

**Rationale.** The product goal is canon-close One Piece arcs in one voyage. Keeping Saga I as the opening delays Romance Dawn’s crew-of-one tutorial and creates two “first crews” (Kaelen/Mira/Orrin vs Zoro/Nami/…). Reworking Saga I *into* Orange Town / Arlong Park collapses distinct characters onto canon names and throws away clear side-content geography you already built (Windward, Saltspire, Bastion). Demotion keeps high reuse of story machinery (phases, beats, gates, recruitment, Vane/Marrow/Redwake boss archetypes) while the main spine becomes East Blue → Grand Line.

**Canon analogue map and reuse estimate**

| Saga I arc | Closest canon East Blue analogue | What maps | Reuse (engine / narrative / boss systems) |
| --- | --- | --- | --- |
| The Taxman's Tide | Shells Town tyranny (Romance Dawn) + Orange Town liberation | Land → wound → swordsman recruit (Kaelen ≈ role of early swordsman ally, not Zoro) → local enforcer fight (Marrow) → feast → departure; harbor oppression theme overlaps Arlong Park lightly | ~70% / ~20% / ~50% (Marrow Bulwark) |
| Ashes of the Crimson Wake | Syrup Village ambush structure + navigator partnership (Orange Town / early Nami) | Split, ambush, chart-house wound (Mira), rival captain (Redwake), feast, cipher gate | ~55% / ~25% / ~45% (Redwake Duelist) |
| Shatter the Iron Sea-Gate | Loguetown Marine pressure + Reverse Mountain “gate” fantasy | Citadel split, commander boss (Vane), horizon unlock, feast | ~50% / ~15% / ~70% (Vane Titan blueprint) |

**Alternatives**

1. **Keep as opening before canon.** Pros: zero content waste on day one; existing gates already work. Cons: two openings; Romance Dawn tutorial and Zoro recruit arrive late; player identity split.
2. **Rework into canon East Blue.** Pros: one spine only. Cons: forced Kaelen→Zoro / Mira→Nami remaps; high rewrite cost; loses Suncrest as optional sandbox stories.

**Audit facts reused from PR #24 (still accurate on `main`):** schema 4.0.0; one saga, three arcs, 34 phases, 17 beats; route gates `gate-windward-saltspire` / `gate-saltspire-bastion`; recruitment for Kaelen, Mira, Orrin; Commander Vane boss; `StorySaveState` fields and story UI as listed in §7.

### 9.2 Q2 — Start at Romance Dawn?

**Recommendation: yes.** First child issue and first build slice = Romance Dawn alone (ch. 1–7). Do **not** merge Orange Town into the first shippable arc.

**Rationale.**

- **Pacing.** Seven chapters is the right tutorial length: set sail, one pirate skirmish (Alvida), one town, one recruit (Zoro), one Marine boss (Morgan), feast, depart.
- **Tutorial fit.** Crew of one teaches Gomu and exploration before crew swap. Zoro is the first C1-2/C1-3 multi-crew moment. Morgan is the first full C1-5 story boss without post-boss Escape (Marines celebrate).
- **Open world fit.** Dinghy-scale sailing, then Shells Town as a small island slice. Full caravel (Going Merry) stays gated to Syrup Village so ship progression stays canon-shaped. Suncrest side stories can appear on the map after the player can sail, without blocking Orange Town.

**Alternatives**

1. **Romance Dawn + Orange Town as one package.** Pros: Nami appears sooner; Buggy is a flashier early boss. Cons: first prompt/build becomes too large; two bosses and a thief-partner beat overload the tutorial.
2. **Start at Orange Town.** Pros: skips prologue condensation. Cons: loses Zoro-origin and hat/fruit framing; crew-of-two start weakens the “alone at sea” fantasy.

Spec: `docs/product/arcs/romance-dawn.md`.

### 9.3 Q3 — Gate levels / ship upgrades / under-leveled attempts

**Recommendation: hybrid policy** — soft level gates (attempt allowed, extreme difficulty), hard ship gates when the vessel physically cannot make the passage, hard story gates when the narrative identity of the crossing requires a completed mission.

Reference patterns: *BotW/TotK* and *Elden Ring* (soft power walls), *Witcher 3* / *RDR2* (story missions unlock regions while world stays open), *AC Black Flag* (ship upgrades and story progress open seas), *One Piece Odyssey / World Seeker* (story spine inside a traversable world). Soft for “you are too weak”; hard for “your ship cannot coat / climb that current.”

#### Reverse Mountain (East Blue → Grand Line)

| Layer | Soft / hard | Proposed value |
| --- | --- | --- |
| Level / strength | **Soft** | Recommended crew average **level 12–14** (East Blue end band; start is ~2 today). Below that: enter allowed with warning; reverse current DPS, knockback, and Marine/sea-king pressure spike hard. |
| Ship upgrade | **Hard** | **Going Merry** (caravel) unlocked from Syrup Village story, plus at least existing **`upg-reinforced-hull`** and **`upg-storm-sails`** (or a dedicated Merry “reverse-current keel” upgrade). Dinghy / under-hull ships cannot start the climb. |
| Main story mission | **Hard** | **Loguetown** (or East Blue finale) main mission complete. Matches “last East Blue stop before the Grand Line.” |

Canon note: the Straw Hats enter on the Going Merry ([Reverse Mountain Arc](https://onepiece.fandom.com/wiki/Reverse_Mountain_Arc), ch. 101–105 per [Story Arcs](https://onepiece.fandom.com/wiki/Story_Arcs)).

#### New World crossing (after Fish-Man Island / Red Line undersea route)

| Layer | Soft / hard | Proposed value |
| --- | --- | --- |
| Level / strength | **Soft** | Recommended crew average **level 32–38**. Under-level: crushing pressure, high-tier New World threats if the player glitches or debugs past ship gates. |
| Ship upgrade | **Hard** | **Thousand Sunny** (Post-Enies Lobby) **+ coating** (Sabaody). No coating = no undersea Red Line route. |
| Main story mission | **Hard** | **Return to Sabaody** complete (ch. 598–602) and coating obtained; Fish-Man Island (ch. 603–653) is the crossing arc itself, then New World opens beyond. |

#### Under-leveled attempt policy (summary)

| Gate type | Under-requirement attempt? |
| --- | --- |
| Level / strength | **Yes**, with explicit warning UI and extreme difficulty scaling (BotW / Elden Ring). |
| Ship upgrade (Merry / Sunny / coating) | **No** hard block with a clear shipyard / story objective (Black Flag ship gate). |
| Main story mission | **No** for identity crossings (Reverse Mountain, New World entry); **yes** for optional side regions. |

**Alternatives**

1. **All soft.** Maximum freedom; risks sequence breaks that break crew/ship story (Sunny before Merry, New World before coating fantasy).
2. **All hard.** Cleanest authorship; fights Jah’s “strength is the real cap” line for level-only walls.
3. **Higher bands** (e.g. Reverse Mountain 18+, New World 45+). Use only if East Blue leveling proves too fast in playtests.

Exact numbers stay tunable; the soft/hard split is the decision that matters.

### 9.4 Still open for Jah (after these recommendations)

1. Confirm Q1 demotion (and whether Saga I side stories unlock immediately after Romance Dawn depart, or only after Orange Town).
2. Confirm Q2 Romance Dawn-only first slice (vs RD+Orange Town package).
3. Confirm Q3 bands and hard ship gates; any rename of Dawnbreaker → Merry/Sunny progression.
4. Capt Jahffy vs Luffy naming in canon-facing beats (keep Jahffy; alias; or dual credit).
5. Whether Shells Town / Foosha are new island ids or remaps of Windward districts for v1 art budget.

## 10. Workflow

- Jah-Piece PM keeps issue #19, this document, and the roadmap current.
- For each arc, Jah-Piece PM opens a scoped child issue and routes it to Jah-Piece Researcher for canon research and an integration spec under `docs/product/arcs/` that fills `checklist-template.md`.
- Jah-Piece Proto builds a slice only if an arc introduces a mechanic or control that needs a runnable test.
- Jah-Piece PM writes the arc's Google AI Studio prompt at `docs/product/prompts/<arc-slug>-aistudio.md`, and Jah builds it in Google AI Studio.
- After each arc, `arc-tracker.md`, `structural-impact-log.md`, and this living document are updated.
- Canon chapter ranges must be verified against [Story Arcs (Fandom)](https://onepiece.fandom.com/wiki/Story_Arcs) before a prompt is marked ready. Supporting analysis: [Library of Ohara](https://thelibraryofohara.com), [Arlong Park.net](https://arlongpark.net), [r/OnePiece wiki](https://www.reddit.com/r/OnePiece/wiki), [SBS](https://onepiece.fandom.com/wiki/SBS).
- All work uses feature branches and pull requests. Nothing is pushed to `main` or to `docs/cycle-2-roadmap` directly, nothing is merged without Jah's approval, and bots make no `src/` changes.

# Jah-Piece Product Roadmap

_Initial draft, December 11, 2026. Repository: `jachiike-madubuko/jah-piece` (shipped in-game title: "Azure Horizon: Grand Sea Chronicles")._

## 1. Product Vision & Core Pillars

Jah-Piece is a 3D browser game set in a One Piece-inspired world. It is built primarily in Google AI Studio on React 19, Three.js (React Three Fiber and drei), Zustand, Neon Postgres with Drizzle ORM, Neon Functions, and S3-compatible Neon Object Storage.

### Endgame fantasy

The player lives in the One Piece world: they build a crew, go on treasure hunts, and fight rival pirates. After defeating a rival, the player can choose to destroy them or recruit them onto the crew. As the game escalates in difficulty, the player moves on to fight the World Government and the Navy.

### Progression and RPG loop

The core loop is adventuring and completing quests, and finding and unlocking rare items and gear that grant stat boosts and buffs. Progression feeds crew growth, ship upgrades, and access to harder content.

### Game modes within the same world

All modes take place in one shared world and connect through story arcs:

1. **D&D-style tactical combat.** Turn-based encounters with dice rolls, positioning, and tactical choices.
2. **Open-world free-roam combat.** Real-time fighting while exploring the world.
3. **Boss arenas.** Dedicated encounters against major bosses.
4. **Escape modes.** Strategic running through an island to get back to the ship and set sail.
5. **Assassin's Creed: Black Flag-style ship building and naval battles.** Upgrading the ship and fighting at sea.

### Core pillars

1. **One Piece world setting.** A grand-sea archipelago of distinct islands, pirate crews and rival fleets, a pursuing Navy and World Government, bounties and wanted levels, Devil Fruit-style powers, willpower abilities, treasure hunts, and ancient lore such as Poneglyph-style clues and hidden sea routes.
2. **D&D-like tactical combat.** Turn-based tactical encounters with d20 to-hit rolls, damage dice, initiative, movement range, cover, height advantage, reactions, status effects, and area-of-effect powers.
3. **Assassin's Creed: Black Flag ship building and naval combat.** A player ship that can be upgraded at a shipyard, weighty sailing with wind and waves, directional broadsides (bow, port, starboard, stern, mortar), ramming, disabling and boarding enemy ships, fleet capture, and escalation through wanted levels and pirate hunters.
4. **Mode-switching across story arcs.** Story arcs move the player between island exploration, naval play, boss arenas, and escape sequences, with clean transitions and state handoffs between those modes.
5. **Distinct crew-member class fighting styles.** Each crew role (captain, swordsman, navigator, cook, shipwright, doctor, sniper, musician) should feel mechanically different in combat, on the ship, and in exploration, and the player should be able to switch control between crew members.
6. **Crew building and rival outcomes.** Recruiting and growing a crew, including the choice to destroy or recruit defeated rival pirates.
7. **Progression and rare gear.** Quests and adventuring that reward rare items and gear with stat boosts and buffs.

### Ongoing R&D track: One Piece lore to game mechanics

Alongside feature cycles, Jah-Piece runs a continuous research stream, owned by `Jah-Piece Researcher`, into One Piece story and lore elements that can be turned into concrete game mechanics. Examples of areas to investigate include Devil Fruits and willpower abilities, treasure maps and poneglyphs, bounties and wanted posters, rival crews and alliances, and the Navy and World Government hierarchy.

This track produces research notes and mechanic proposals rather than direct implementation. Promising proposals are scoped by Jah-Piece PM into roadmap issues and then follow the normal cycle workflow. R&D work does not consume a feature cycle unless a proposal is selected as that cycle's issue.

## 2. Current Baseline (Verified from Repo)

This section only describes what was read on `main` at commit `034ba2a` ("refactor: expand island zones and scale procedural world generation", December 11, 2026, 4:04 PM MT). There is no `docs/` directory, and the repository has no open issues or pull requests.

### Stack and runtime

- `package.json`: React 19, `three`, `@react-three/fiber`, `@react-three/drei`, `zustand`, Tailwind CSS 4, `motion`, `express`, `@google/genai`, `drizzle-orm`/`drizzle-kit`, `pg`, `@aws-sdk/client-s3` with presigner, and Neon packages (`@neon/config`, `@neon/env`, `@neon/functions`). Scripts: `dev` (`tsx server.ts`), `build`, `lint` (`tsc --noEmit`), and Drizzle `db:generate`/`db:push`/`db:migrate`.
- `metadata.json` names the app "Azure Horizon: Grand Sea Chronicles" and describes it as "a 3D pirate RPG foundation combining open-sea sailing, island exploration, crafting, weapon fusing, physics building, crew recruitment, island control, and turn-based tactical combat."
- `server.ts` is an Express server that serves the Vite app and exposes APIs for multi-slot cloud saves (`/api/saves`), editable campaign tables (`/api/campaign`), a bridge to Neon Functions (`/api/world-summary`, `/api/world-dispatch`, `/api/almanac`, `/api/packs`), and Gemini crew agents (`/api/crew-agent/evaluate`, `/api/crew-agent/evaluate-roster`, `/api/crew-agent/talk`).
- `neon.ts` declares three Neon Functions (`hello` "Grand Sea World Pulse", `almanac` on an hourly schedule, `assetproc` triggered by uploads to the private `voyage-packs` bucket) and disables Neon Auth.
- `server/db/schema.ts` and the `drizzle/0000_graceful_gateway.sql` migration define `campaign_slots` (3 slots), `player_state`, a legacy `save_slots` mirror, `campaign_overrides`, `world_dispatches`, `almanac_reports`, and `uploaded_assets`. `server/db.ts` falls back to a local JSON store when no database is configured.
- `.agents/skills/` contains Neon agent skills (postgres, functions, object storage, auth, realtime, AI gateway).

### Client structure

- Entry: `src/main.tsx` renders `src/App.tsx`, which mounts the 3D `OceanWorld` scene plus overlays: title, game HUD, open-sea naval HUD, naval battle HUD, tactical combat HUD, escape HUD, management drawers, campaign drawer, story beat modal, and pause modal.
- State: `src/game/store.ts` (Zustand, about 6,000 lines) is the central store. Its app phases are `title | playing | paused | combat | naval | escape | gameover`, and its combat mode setting is `open-world | turn-based`. A separate mutable `src/game/simState.ts` holds high-frequency 3D simulation state (player movement modes `walk | run | jump | climb | glide | swim | sail`, ship hydrodynamics, patrols, rival ship, companions) outside React.
- Scenes: `src/scene/` contains `OceanWorld.tsx`, `IslandChunk.tsx`, `OpenSeaNavalLayer.tsx`, `ProceduralModels.tsx`, and `textures.ts`. On-foot movement includes walk, run, jump, climb, glide, swim, lock-on, and a dodge dash; sailing uses a 6DOF hydrodynamics solver.
- Input: `src/game/input.ts` combines keyboard, touch, and Gamepad input. Crew control can be swapped with keys `[1]`-`[4]` during exploration and team battles.

### Gameplay systems present

- **Exploration and world.** Five islands in `src/data/islands.json` (Windward Cay, Saltspire Outpost, Coralhaven Atoll, Cinderwake Reef, Bastion Shoal), plus enlarged seasonal and split-season island zones, tiny intermediate islets, gathering, chests, landmarks, crafting, weapon fusing, cooking, placeable buildables (6 blueprints), ship upgrades (6), island control states, quests, and bounty tiers.
- **Turn-based tactical combat** (`src/game/combatEngine.ts`). d20 and dice-expression rolls, stat modifiers, initiative order, movement with opportunity reactions, cover, height advantage, AoE powers, bonus actions (food, dash), status effects (burning, stunned, bolstered, guarded, bleeding), enemy AI archetypes, and ship-deck boarding combat with deck hazards, pre-boarding swivel shots, and a cut-the-flag objective.
- **Open-world real-time combat** (`src/game/openWorldCombat.ts`). Real-time, DBZ-style fighting with cooldowns, d20 hit and damage rolls, speed-scaled dodge charges with invulnerability frames, J/K/L/I attack slots, team combos, AI allies, crew swap and KO handoff. The store can convert an in-progress fight between open-world and turn-based modes.
- **Bosses.** `src/game/variations.ts` defines three multi-phase boss archetypes (Vane Titan, Redwake Duelist, Marrow Bulwark) with ring, cone, and wave telegraphs, three combat-feel presets, and a procedurally generated "Saga II" preview island (`stormspire-reach`) with three biome options.
- **Naval combat.** A dedicated ship-to-ship battle mode (`src/game/navalEngine.ts`, broadsides, chain shot, repair/brace, boarding carryover) coexists with a larger seamless open-sea Black Flag-style system (`src/game/openSeaNavalEngine.ts`: hydrodynamics, sail gears, wind and sea currents, camera-selected weapon sectors, five ship classes, ramming, grapple and boarding, post-boarding settlement, wanted level, pirate hunters, crew naval assists). `src/game/harbourmasterTechTree.ts` provides a shipyard tech tree and shipwreck dive sites, surfaced in `HarbourmasterShipyardPanel.tsx`.
- **Escape the Island** (`src/game/escapeEngine.ts`). A hybrid timed and turn-based D&D pursuit mode triggered when leaving a non-allied island, with crew squads, branch roles, path choices, and arena interceptions.
- **Crew.** Eight crew members in `src/data/crew.json` covering the roles captain, swordsman, navigator, cook, shipwright, doctor, sniper, and musician. Each has stats, a weapon, a skill list, and a ship bonus. Skills are drawn from a shared pool of 11 powers, so several roles share the same powers.
- **Crew autonomy and AI** (`src/game/crewAutonomy.ts`, `server/geminiCrewAgent.ts`). Autonomous break-offs driven by backstory, temptation, and loyalty, captain orders, stealth cover, personal quests, and a crew AI feed, backed by Gemini evaluate and talk endpoints.
- **Story** (`src/game/storyEngine.ts`, `src/data/story.json`). An "Oda-pattern" campaign with one saga ("Saga I: The Suncrest Horizon"), three arcs (The Taxman's Tide, Ashes of the Crimson Wake, Shatter the Iron Sea-Gate), 34 phases and 17 beats, questlines, antagonists, crew split groups, wounds, dreams, foreshadowing, offscreen events, recruitment arcs, a rival crew, sea routes, route gates, and Poneglyph clues. Supporting design notes and schema drafts are stored under `public/assets/aistudio/`.
- **Persistence.** Local saves, three cloud save slots through the server API, campaign table overrides, and JSON database import/export.
- **Tests.** `src/game/rules.test.ts` (30 `node:test` cases) and `src/game/openSeaNaval.test.ts` (21 cases) cover the seed database, combat, story, escape, crew autonomy, naval, shipyard, and world expansion behavior. `package.json` has no dedicated test script.

### Observations relevant to planning

- The game already has substantial breadth across exploration, two on-foot combat modes, two naval systems, escape, crew autonomy, and story. Future cycles should focus on depth, differentiation, and cohesion rather than adding unrelated systems.
- A dedicated naval battle mode and the seamless open-sea naval system both exist. Which one is canonical for campaign play should be confirmed before more naval work.
- Crew roles exist in data, but fighting styles overlap because powers are shared. Distinct class identities are a clear gap against pillar 5.
- Mode transitions exist in the store (for example open-world to turn-based combat, boarding to deck combat, post-boss pursuit into escape), but there is no single documented mode-transition contract across exploration, naval, and boss play.
- The Saga II content is currently a preview island rather than a full saga.
- **Endgame fantasy gaps.** One rival crew exists (Crimson Wake Fleet, led by Captain Redwake), and tests indicate that rivalry win/loss memory persists. No mechanic was found that lets the player choose to destroy or recruit a defeated rival pirate onto the crew. The Navy is well represented (patrols, the wanted level, Commander Vane, Vice Admiral Garrick), but no World Government faction or content was found in the story or enemy data.
- **Treasure hunts.** The item data includes two items categorized as treasure (Spiced Maritime Rum and Refined Suncrest Sugar), and the world has chests and Poneglyph clues. No dedicated treasure-hunt system was found, and the word "treasure" does not appear in `src/data/story.json`.
- **Rare items and gear.** Items are categorized as material, ship-part, fuse, food, or treasure, and weapons have damage dice, range, attack bonus, and a fuse slot. No item rarity tiers, equippable gear slots, or gear-based stat boosts were found in the item or weapon data.
- **Game modes.** D&D-style tactical combat, open-world free-roam combat, multi-phase boss fights, Escape the Island, and Black Flag-style open-sea naval combat and shipyard upgrades are all present in the codebase, as described above.

## 3. Cycle Workflow

Each cycle handles one scoped issue at a time:

1. **Jah-Piece PM** selects and scopes one issue from this roadmap and records its goal, scope boundary, and acceptance criteria.
2. **Jah-Piece Researcher** researches the mechanic and architecture and writes a depth spec for that issue.
3. **Jah-Piece Proto** builds an isolated runnable slice only when a mechanic or control scheme needs validation before implementation. Otherwise this step is skipped.
4. **Jah-Piece PM** assembles and verifies the final Google AI Studio prompt at `docs/product/prompts/<slug>-aistudio.md`, next to the spec.
5. **Jah** builds the change in Google AI Studio, and the result is reviewed against the spec before the next cycle starts.

Separately, the ongoing R&D track (see section 1) feeds lore-derived mechanic proposals into the roadmap for future cycles.

Bot-to-bot handoffs are limited to one pass per bot per cycle. Changes to the repository go through feature branches and pull requests, and nothing is merged without Jah's approval.

## 4. Phased Roadmap

### Phase 0: Product and architecture alignment (current)

- Establish this roadmap and the cycle workflow.
- Confirm which naval system is canonical for campaign play and document the current mode-transition map across exploration, combat, naval, escape, and boss encounters.
- Start the ongoing One Piece lore-to-mechanics R&D track with Jah-Piece Researcher.
- Confirm whether Linear will be used for issues. A read-only check found only the unrelated "Weaver" team in Linear, so tracking stays in this repository for now.

### Phase 1: Mode-switching foundation and crew class identity

- Define and implement a single, explicit mode-transition contract so story arcs move cleanly between island exploration, naval play, boss arenas, and escape sequences, preserving position, party, ship, and story state.
- Give each crew role a distinct fighting style in both open-world and turn-based combat, with role-specific moves, resources, and tactical roles, and make crew swapping feel intentional.
- Validate control schemes for mode transitions and crew styles with prototypes where needed.

### Phase 2: Combat modes depth (tactical, free-roam, and escape)

- Deepen D&D-like tactical play: action economy, positioning, terrain and cover interactions, status synergies, and crew-class abilities that matter in turn-based encounters.
- Deepen open-world free-roam combat so crew classes and gear feel distinct in real time.
- Make the relationship between open-world and turn-based combat clear to the player, including when and why a fight switches modes.
- Refine escape modes so running strategically through an island to reach the ship and set sail is tense, readable, and tied to crew roles.

### Phase 3: Progression loop, rare gear, and treasure hunts

- Build out the adventuring and quest loop so it reliably rewards rare items and gear.
- Introduce rarity tiers and equippable gear with stat boosts and buffs, building on the existing items, weapons, and weapon fusing.
- Add treasure hunts as a repeatable activity that uses maps, clues, Poneglyph-style hints, and exploration, feeding rare gear and crew growth.

### Phase 4: Black Flag ship building and naval combat depth

- Consolidate naval play around the canonical system.
- Deepen shipyard progression, ship customization, crew stations, boarding, fleet management, and wanted-level escalation.
- Tie naval outcomes into story arcs, island control, treasure hunts, and crew progression.

### Phase 5: Boss arenas, rival pirates, and story arc flow

- Turn major boss fights into distinct, polished boss arenas with phases, telegraphs, crew roles, and story consequences, building on the existing boss archetypes.
- Expand rival pirate encounters and add the choice to destroy a defeated rival or recruit them onto the crew, with consequences for crew composition and loyalty.
- Complete the Saga I arc flow with reliable transitions into and out of boss arenas and escape sequences.

### Phase 6: Escalation to the World Government and the Navy, and saga expansion

- Add higher-difficulty escalation in which the player confronts the World Government and stronger Navy forces, building on the existing wanted level, Navy patrols, and Vice Admiral encounters.
- Expand beyond the Saga II preview into additional sagas, islands, rival crews, and crew recruitment arcs, reusing the mode, class, tactical, progression, naval, and boss foundations from earlier phases.
- Strengthen cloud persistence, content packs, and world events as content grows.

## 5. Candidate Cycle 1 Issues

These are candidates for Jah to choose from. Only one should enter a cycle at a time.

The ongoing lore-to-mechanics R&D track runs in parallel and is not itself a cycle issue. Candidate issues that touch endgame elements, such as rival recruitment, treasure hunts, rare gear, and the World Government, are planned for later phases once the mode and class foundations are settled.

### C1-1: Mode-transition audit and contract

- **Goal:** Produce a verified map of every existing transition between app phases and modes (exploration, sailing, open-sea naval, dedicated naval battle, open-world combat, turn-based combat, boarding, escape, boss fights) and define a target transition contract for story arcs.
- **Scope boundary:** Documentation and specification only. No gameplay changes in this cycle. The output identifies which transitions lose state or feel inconsistent.
- **Researcher:** Yes, to audit the store and scene logic and author the contract.
- **Proto:** No.

### C1-2: Distinct crew class fighting styles (design spec)

- **Goal:** Define a distinct combat identity for each of the eight crew roles across open-world and turn-based combat: signature moves, resource or cooldown profile, range and positioning role, and team-combo contribution.
- **Scope boundary:** Design and data-model specification for class kits. Implementation is a later cycle. Does not change story, naval, or progression systems.
- **Researcher:** Yes, including reference analysis of class design in tactical RPGs and action games.
- **Proto:** Recommended after the spec, as an isolated slice comparing two or three class kits side by side.

### C1-3: Crew swap and active-fighter control feel

- **Goal:** Evaluate and specify how the player switches control between crew members during exploration and combat, including input mapping for keyboard, touch, and gamepad, camera behavior, and AI handoff for the previous fighter.
- **Scope boundary:** Control scheme and handoff behavior only. No new abilities.
- **Researcher:** Yes, brief.
- **Proto:** Yes, because the control scheme needs a runnable test.

### C1-4: Canonical naval system decision

- **Goal:** Decide whether campaign naval play should center on the seamless open-sea system, the dedicated naval battle mode, or a defined combination, and document what happens to the non-canonical path.
- **Scope boundary:** Decision record and migration outline. No code changes.
- **Researcher:** Yes.
- **Proto:** Only if the decision depends on comparing feel between the two modes.

### C1-5: Boss encounter mode definition

- **Goal:** Define what a major boss encounter is as a mode: entry and exit conditions from story arcs, phase structure, telegraph readability, crew-class roles during the fight, and post-fight story and escape handoffs, using the three existing boss archetypes as the baseline.
- **Scope boundary:** Specification only, for one representative boss. No new boss content.
- **Researcher:** Yes.
- **Proto:** Optional, for telegraph readability and camera behavior.

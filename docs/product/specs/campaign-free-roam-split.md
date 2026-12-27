# C2-1: Campaign Mode and Free-Roam Mode Split

**Cycle:** Cycle 2 (`C2-1`)  
**Issue:** [#19](https://github.com/jachiike-madubuko/jah-piece/issues/19)  
**Owner:** Jah-Piece Researcher  
**Scope:** Depth specification only. Mode definition, menu entry points, save/state separation, system unlock lists, story-engine reuse, and mode-transition integration. No production `src/` changes in this PR.  
**Audit baseline:** `main` at `fc4481c` (`fix(gomu): tone down slingshot, shrink crew, and keep camera behind`). Cycle 2 roadmap context also read from unmerged `docs/cycle-2-roadmap` section 7.  
**Status:** Depth spec for Jah review. Next handoff: Jah-Piece PM finalizes `docs/product/prompts/campaign-free-roam-split-aistudio.md`.  
**Proto recommendation:** **No.** Structure and state design dominate. Menu copy and Continue routing do not need a feel prototype unless Jah rejects the recommended two-column title layout after reading §5 and §12. See §11.

**Jah's words (2026-12-27):** "Polished campaign mode (based on the manga) and a separate free roam mode."

---

## 0. Locked recommendations (executive)

| Topic | Recommended decision | Rationale |
| --- | --- | --- |
| Top-level modes | Two voyage kinds: `campaign` and `free_roam`, orthogonal to C1-1 `GameMode` | Same world, different fantasy and gating. Does not invent a new `AppPhase`. |
| Campaign fantasy | Authored Saga I flow through three arcs | Matches manga-style polish ask and existing `story.json` content. |
| Free-roam fantasy | Sandbox life in the Suncrest Sea without the authored beat sequence | Separate mode, not "campaign with story muted." |
| Progress carryover | **Separate** crew / gear / ship / bounty / gold / islands per mode | Prevents campaign pacing from eating free-roam rewards and vice versa. Settings and control bindings stay shared. |
| Optional bridge | One-way **New Game+ import** of campaign crew/ship into a new free-roam slot after Arc III departure (opt-in) | Gives completion payoff without blending live saves mid-run. |
| Title menu | Replace single "Set Sail" with **Campaign** and **Free Roam**; keep **Battle Arena**; make **Continue** mode-aware | Closes the gap named in the issue. |
| Saves | Namespace by `playMode` on local keys and cloud slot metadata; migrate all existing saves to `campaign` | Zero data loss; three cloud slots stay 1–3 but each stores `playMode`. |
| Story engine | Full authoring path in campaign; free-roam keeps `story.json` world tables but runs a **sandbox story profile** (beats/questlines idle; recruitment, rival, treasure, naval remain) | Reuses content without forcing the manga sequence in sandbox. |
| Mode transitions | Add voyage-kind reasons and guards; keep C1-1 exclusive-blob invariants | Coordinator already exists (`modeTransition.ts`); extend, do not fork. |
| Battle Arena | Remains a standalone PvP sandbox outside both voyage kinds | Already snapshots campaign state and returns to title or playing. |
| Proto | No | See §11. |

---

## 1. Baseline audit (AC1)

### 1.1 Title screen today

**File:** `src/components/TitleOverlay.tsx`  
**Gate:** renders only when `phase === 'title'` (`useGameStore`).

| CTA | Symbol | Behavior | State created / loaded |
| --- | --- | --- | --- |
| **Set Sail** | `startGame()` | Default autofocus; Enter/Space also call `startGame` when focus is not on another title button | If no local save and tutorial not completed/skipped → `startTutorial()` (Corsair's Cove). Else `transitionToMode(exploration\|sailing, 'start_game')` into `phase: 'playing'`, clears exclusive mode blobs and story modal. Does **not** ask campaign vs free roam. |
| **Battle Arena** | `openPvpLobby()` | Opens PvP lobby overlay | Builds `PvpCampaignSnapshot` (crew, positions, combat prefs) and sets `pvpLobbyOpen: true`, `pvpReturnPhase: 'title'\|'playing'`. Outside campaign progression (store comment ~475). |
| **Continue Voyage** | `loadGame()` | Shown only if `hasSave` | Reads `localStorage[SAVE_STORAGE_KEY]` (`azure_horizon_pirate_rpg_save_v1`), hydrates via `applyLoadedVoyage(..., 'load_local')` into clean exploration/sailing. |
| **Controls** | local modal | Remapper only | Uses `inputController` / `CONTROLS_STORAGE_KEY` (`jahpiece_controls_v1`); not voyage-scoped. |

**Gap G-TITLE-1:** One undifferentiated voyage entry. Set Sail always continues the single campaign-shaped seed (story runtime already initialized via `createInitialStorySaveState`).

### 1.2 Story content and runtime

| Asset | Evidence | Counts / shape |
| --- | --- | --- |
| Authored content | `src/data/story.json` (`schemaVersion: "4.0.0"`) | 1 saga (`saga-suncrest-horizon`, "Saga I: The Suncrest Horizon"); 3 arcs; 34 phases; 17 beats; plus questlines, antagonists, matchups, splits, wounds, dreams, foreshadowing, offscreen events, recruitment arcs, rival crew, sea routes, 2 route gates, poneglyph clues, arc outcomes. |
| Arc I | `arc-windward-tide` | "The Taxman's Tide" — 16 phases, 8 beats (land → meet wound → split → flashback → captain fight `enc-windward-skirmish` → resolution → feast → departure). |
| Arc II | `arc-saltspire-ashes` | "Ashes of the Crimson Wake" — 10 phases, 5 beats; garrison fight `enc-saltspire-garrison`; Tide-Cipher gate into Arc III. |
| Arc III | `arc-bastion-seagate` | "Shatter the Iron Sea-Gate" — 8 phases, 4 beats; final boss beat `enc-bastion-commander` (Commander Vane). |
| Route gates | `gate-windward-saltspire`, `gate-saltspire-bastion` | Arc completion + clue/cipher requirements. |
| Engine | `src/game/storyEngine.ts` | `validateStoryReferences`, `createInitialStorySaveState`, `evaluateCondition`, `isBeatUnlocked`, `syncStoryAvailability`, `getActiveStoryBeat`, beat completion / combat outcome / recruitment / decipher helpers. |
| Runtime save | `StorySaveState` in `src/data/schema.ts` (~959) | `activeSagaId`, `activeArcId`, `beatStates`, `questlineStates`, `islandStoryStates`, relationships, recruitment, rivalry, `arcOutcomes`, flags, clues, routes, `eventLog`. |
| UI | `StoryBeatModal.tsx`, `CampaignDrawer.tsx` | Modal opens when `phase === 'playing'` and `activeStoryBeatModalId` set; choices, skill checks, encounter launch (`launchStoryBeatEncounter` → combat), complete beat. Drawer is campaign log / beat tracker. |

**Initial story seed** (`createInitialStorySaveState`): first arc active at Windward; beats with zero conditions `available`, others `locked`; questlines locked except active arc; event log "Saga I Begins…".

**Gap G-STORY-1:** Story runtime always runs. There is no voyage-kind flag to idle beats or to start without Campaign Log pressure.  
**Gap G-STORY-2:** Route gates and island story states assume campaign order; free roam has no alternate unlock policy.

### 1.3 Mode-transition coordinator

| Piece | Path | Role |
| --- | --- | --- |
| Coordinator | `src/game/modeTransition.ts` | Pure module: `GameMode`, `TransitionReason`, `checkTransitionAllowed`, `planExitCleanup`, `snapshotPreservedPayload`, `assertModeInvariants`, `deriveLogicalMode`. |
| Store wiring | `store.ts` `transitionToMode` (~933) | Wraps coordinator for almost all public transitions. |
| Combat handoff | `src/game/modeHandoff.ts` | OW ↔ TB payload converter (C1-2). |
| Sim | `src/game/simState.ts` | High-frequency locomotion (`MovementMode`), positions, camera; not voyage-kind aware. |
| Spec | `docs/product/specs/mode-transition-contract.md` (C1-1) | Vocabulary, exclusive blobs, load lands only in exploration/sailing. |

**Current `TransitionReason` set** includes `start_game`, `new_voyage`, `load_local`, `load_cloud`, combat/naval/escape/boarding reasons, `quit_to_title`, pause/resume, `locomotion_change`, `set_phase`. **No** `campaign` / `free_roam` reasons.

**Current `GameMode` set** is locomotion and encounter modes (`title`, `exploration`, `sailing`, combat flavors, naval, escape…). It is the wrong layer for "campaign vs free roam." Voyage kind must sit **above** `GameMode`.

**Gap G-MODE-1:** Coordinator cleans gameplay modes well; it does not know which top-level product mode owns the voyage.  
**Gap G-MODE-2:** `new_voyage` / `start_game` / load reasons do not carry or guard `playMode`.

### 1.4 Save and persistence

| Layer | Evidence | Behavior |
| --- | --- | --- |
| Local single slot | `SAVE_STORAGE_KEY = 'azure_horizon_pirate_rpg_save_v1'` | One JSON blob (`PersistedSaveData`). `hasSave` = key present. |
| Cloud API | `src/game/cloudSync.ts` → `/api/saves`, `/api/saves/:slot` | Slots **1–3**. Browser fallback key `azure_horizon_cloud_slots_fallback_v3`. |
| Neon Postgres | `server/db/schema.ts` | `campaign_slots` (summary + `saveVersion` default `'3.0'`), `player_state` (normalized fields + `storyState` jsonb + full `payload` jsonb), legacy `save_slots` mirror. |
| S3 / object storage | `server/env.ts` `hasObjectStorage`, bucket `voyage-packs`; `uploaded_assets` table | Used for asset/pack uploads, **not** for the three voyage save slots. Saves live in Neon (or local JSON fallback in `server/db.ts`). |
| Payload | `PersistedSaveData` (`store.ts` ~359) | `version`, `savedAt`, full `db`, gold, bounty, inventory, islands/landmarks/chests/nodes/encounters/builds, ship, time/weather, player/ship pose, `isSailing`, `combatMode`, `activeCrewId`, **`story?: StorySaveState`**. No `playMode`. |
| Load contract | `applyLoadedVoyage` | Merges seed DB + save; restores story; `transitionToMode(exploration\|sailing, load_*)`; clears exclusive blobs; **resets** `openSeaNaval` to fresh (Option A from C1-1). |
| Fresh voyage | `resetNewVoyage` | Rebuilds seed DB + `createInitialStorySaveState`; toast "fresh Suncrest Sea **campaign** voyage." |
| Shared prefs (not in voyage save) | `CONTROLS_STORAGE_KEY`, UI prefs (`uiPreferences.ts`), tutorial completion, damage visuals | Survive across voyages; correct place for shared settings. |

**Cloud UI:** Management drawer (`ManagementDrawers.tsx`) lists slots 1–3 with save/load/delete; title Continue only uses **local** save.

**Gap G-SAVE-1:** One local namespace, three cloud slots, all campaign-shaped, no mode tag.  
**Gap G-SAVE-2:** Continue Voyage ignores cloud slots and free-roam existence.  
**Gap G-SAVE-3:** Slot summary fields (`activeArcTitle`) assume campaign arcs; free roam needs a different summary line.

### 1.5 Related shipped systems (context for unlock lists)

| System | Spec / code | Campaign relevance | Free-roam relevance |
| --- | --- | --- | --- |
| Mode transitions | C1-1 / `modeTransition.ts` | Required for arc beat → fight → escape → sail chains | Same coordinator; fewer story-forced edges |
| Class kits | C1-2 | Story fights and bosses | Sandbox fights and Arena |
| Crew swap | C1-3 spec (proto open) | Applies in both voyage kinds once built | Same |
| Naval canonical | C1-4 **open** | May differ by mode later | May unlock both systems as toys |
| Boss encounters | C1-5 / `bossEncounter.ts` | Arc captain fights + post-boss Escape | Optional challenge arenas |
| Battle Arena | `openPvpLobby` / PvP store block | Snapshot from current voyage or title defaults | Same; not a third voyage kind |
| Tutorial | `tutorialEngine.ts` | First-time campaign onboarding | Optional or skippable for free roam |

### 1.6 Audit thesis

The game already has **one voyage** that is campaign-shaped (Saga I story runtime + exploration/combat/naval/escape) plus a **standalone Battle Arena**. It does not yet have a second top-level product mode. Splitting campaign and free roam is primarily: (1) a title-menu and Continue product surface, (2) a `playMode` field on saves and runtime, (3) a story-profile policy for sandbox, (4) light extensions to `TransitionReason` / guards. Combat rules, naval physics, and world geometry stay shared.

---

## 2. Campaign mode definition (AC2, AC5)

### 2.1 Purpose and player fantasy

**Purpose:** Deliver a polished, manga-paced telling of Saga I in the shared Suncrest Sea world.

**Fantasy:** You are Capt Jahffy and crew sailing an Oda-pattern arc: land, wound/meet, crew split, flashback, captain fight, resolution feast, departure; then Saltspire and Bastion Sea-Gate; route gates and poneglyph cipher; rival heat and Escape the Island after major bosses.

**Tone contract:** Story beats, cutscene modal, Campaign Log, and arc outcomes are first-class. Side systems exist to support the arc, not to replace it.

### 2.2 Start conditions

| Path | Condition | Outcome |
| --- | --- | --- |
| New Campaign | Title → Campaign → New | `playMode: 'campaign'`. Tutorial if first-time and not skipped. Else Windward Cay with `createInitialStorySaveState`. Reason: `start_campaign` (or `new_voyage` with playMode campaign). |
| Continue Campaign | Title Continue when last/local/cloud campaign save exists | Load into exploration/sailing; restore `StorySaveState`. Reason: `continue_campaign` / `load_*`. |
| In-session New Voyage | Pause → New Voyage while in campaign | Existing `resetNewVoyage` semantics, forced `playMode: 'campaign'`. |

### 2.3 Exit / end conditions

| Exit | Behavior |
| --- | --- |
| Quit to title | `quit_to_title` full teardown (existing). Autosave optional later; manual/cloud save remain. |
| Saga I soft end | Completing `beat-bs-departure` marks Saga I complete (`worldFlags.saga1Complete` or arc outcome). Prompt: return to title, start Free Roam NG+ import, or keep sailing in campaign epilogue (see open Q1). |
| Hard fail | No `gameover` phase (C1-1). Defeat recovery stays Windward / Escape capture paths. |

### 2.4 Authored arc flow (normative reuse)

Campaign **owns** the current `story.json` graph:

1. **Arc I — The Taxman's Tide** (`arc-windward-tide`): beats `beat-wc-*` through departure; route gate `gate-windward-saltspire`.
2. **Arc II — Ashes of the Crimson Wake** (`arc-saltspire-ashes`): beats `beat-ss-*`; decipher Saltspire Tide-Cipher; gate `gate-saltspire-bastion`.
3. **Arc III — Shatter the Iron Sea-Gate** (`arc-bastion-seagate`): beats `beat-bs-*` including Commander Vane fight.

**UI:** `StoryBeatModal` + `CampaignDrawer` enabled. Active beat tracker visible in campaign HUD chrome.

**Boss (C1-5):** Story captain/commander encounters use boss encounter overlay rules when implemented; post-boss Escape uses existing `evaluateEscapeTrigger({ afterBossVictory: true })` → `startIslandEscape`.

**Escape:** Available when story/world triggers fire (navy sight, post-boss, manual drill). Part of campaign pacing.

**Naval:** Until C1-4 lands, campaign uses whatever the live world uses today (open-sea patrol interception as primary). Dedicated naval remains reachable via existing actions but is not the campaign "story beat" path unless C1-4 says so.

### 2.5 Systems unlocked in campaign

| System | Policy |
| --- | --- |
| Story beats / cutscenes | On; gated by `beatStates` + conditions |
| Campaign Log | On |
| Boss arenas | Via story encounters + lab tools |
| Escape the Island | On when triggers fire |
| Naval (open-sea / dedicated) | On; subject to C1-4 |
| Crew recruitment | On; follows recruitment arcs / story readiness |
| Treasure / gear / chests / builds | On; world content as authored |
| Route gates | Enforce campaign order |
| Battle Arena | Reachable from title anytime; from pause optional |
| Tutorial | Default on for first campaign |

---

## 3. Free-roam mode definition (AC2, AC5)

### 3.1 Purpose and player fantasy

**Purpose:** Let the player live as a pirate crew in the same world without the manga sequence driving the session.

**Fantasy:** Explore islands, recruit and train crew, hunt treasure, upgrade the ship, pick fights (including optional boss challenges), sail under wanted heat, and use Battle Arena. You are not "behind" or "ahead" on Saga I beats.

### 3.2 Start conditions

| Path | Condition | Outcome |
| --- | --- | --- |
| New Free Roam | Title → Free Roam → New | `playMode: 'free_roam'`. Seed world with **sandbox profile** (§7). Tutorial skipable; recommend skip by default if campaign tutorial already completed (`loadTutorialCompleted()`). |
| Continue Free Roam | Continue when free-roam save selected/last | Load free-roam payload only. |
| NG+ from campaign | After Saga I complete, opt-in | New free-roam slot; copy crew vitals, ship upgrades, inventory, gold/bounty; **do not** copy `beatStates` / arc locks; apply sandbox unlock table. |

### 3.3 Exit conditions

Quit to title with teardown. No saga finale required. Optional "retire crew" is out of scope.

### 3.4 System unlock matrix (free roam)

Recommended default: **Sandbox Open Core** (not "mirror campaign progress," not "everything locked," not "story on mute").

| System | Free-roam policy | Notes |
| --- | --- | --- |
| Story beats / StoryBeatModal | **Disabled as progression.** Beats stay in data; UI does not auto-surface Campaign Log or force `activeStoryBeatModalId`. | Almanac / lore codex may still show read-only arc summaries later (out of scope). |
| Questlines | Idle / hidden | Avoid fake "go do Arc I" pressure. |
| Route gates | **Open** the three Saga I islands' sea routes for sandbox travel | Sandbox is not gated behind Arc departure. |
| Islands | Start: Windward Cay + Coralhaven Atoll (match seed). Saltspire + Bastion Sea-Gate **discoverable** by sailing (no arc-complete gate). | Keeps early orientation without campaign order. |
| Boss arenas | **Optional challenges** via island markers / notice board / lab | Same C1-5 boss runtime; no mandatory post-boss story beat. Post-boss Escape **on** as gameplay toy. |
| Escape the Island | On when world triggers fire | Same engine. |
| Naval | On | Both systems available as toys until C1-4; free roam may be where dual-naval experimentation is acceptable. |
| Crew recruitment | On; all seed recruitable cast available through island meet loops without beat prerequisites | Use `recruitmentStates` without wound/dream story locks, or auto-mark wound/dream satisfied for sandbox (open Q3). |
| Treasure / gear / chests / gathers / builds | On | Primary sandbox loop fuel. |
| Rival crew | Optional sea encounters; rivalry score tracks without arc script | |
| Battle Arena | On from title; optional from pause | Unchanged |
| Campaign Log drawer | Hidden or replaced with "Crew Log" without beat checklist | Avoid lying UI |

**Rejected alternatives (and why):**

- *Always available story beats in free roam:* collapses the split; campaign polish disappears.
- *Strict unlock-by-campaign-progress:* punishes players who want sandbox first; contradicts "separate free roam mode."
- *Fully separate world instance:* out of scope; issue says same world.

---

## 4. Crew / gear / ship carryover (AC4 adjacent; required by issue context)

### 4.1 Shared vs separate

| State | Shared across modes? | Storage |
| --- | --- | --- |
| Control bindings | Yes | `jahpiece_controls_v1` |
| UI accessibility prefs | Yes | UI prefs key |
| Mute / soundscape defaults | Yes (session + prefs) | Not voyage payload |
| Tutorial completed flag | Yes | Tutorial storage |
| Crew roster, levels, kits equipped | **No** (per `playMode` save) | `PersistedSaveData.db.crew` |
| Inventory, gold, bounty | **No** | Voyage payload |
| Ship hull/upgrades | **No** | `ship` |
| Unlocked islands, chests, encounters | **No** | Voyage payload |
| `StorySaveState` | Campaign only meaningful; free roam keeps a dormant sandbox stub | Voyage payload |
| Cloud slot occupancy | Slots shared pool 1–3, each tagged with `playMode` | Neon / fallback |

### 4.2 Recommended decision

**Separate progression** between campaign and free roam.

**Rationale:**

1. Campaign pacing needs scarcity (route gates, recruitment arcs, boss order). Shared gold/crew would let free-roam farming trivialize Arc I.
2. Free roam needs generous toys; campaign needs authored constraint. Shared state forces one fantasy to win.
3. Settings/bindings already live outside `PersistedSaveData`; keep that pattern.
4. One-way NG+ import after Saga I gives a completion reward without continuous bleed.

**Implementation sketch (docs only):** every save carries `playMode: 'campaign' | 'free_roam'`. Local storage uses distinct keys or a small index (see §6). Cloud slot summary adds `playMode`. No silent merge of two live runs.

---

## 5. Main menu entry points and Continue (AC3)

### 5.1 Target title layout

Keep the existing left-third brand lockup. Replace the CTA row:

1. **Campaign** (primary) → submenu or second click: New Campaign | Continue Campaign (enabled if any campaign save).
2. **Free Roam** (secondary) → New Free Roam | Continue Free Roam.
3. **Battle Arena** (unchanged) → `openPvpLobby()`.
4. **Continue** (smart): loads **last played** voyage (`lastPlayMode` + timestamp in a tiny index). If only one mode has saves, label becomes "Continue Campaign" or "Continue Free Roam." If none, hide.
5. **Controls** (unchanged).

Space/Enter quick-start: start **last mode** if a save exists, else open Campaign (not Free Roam), matching "polished campaign" as the default product promise.

### 5.2 Continue behavior matrix

| Situation | Continue does |
| --- | --- |
| Only local campaign save | `loadGame` campaign namespace |
| Only free-roam save | Load free-roam namespace |
| Both exist | Load `lastPlayed` from index; subtitle shows mode + island + time |
| Cloud-only saves | Title Continue should eventually open slot picker filtered by mode (Phase B). Until then, Pause/Management drawer remains the cloud path. |
| Mid-Arena | Arena returns via existing `pvpReturnPhase`; does not invent a voyage. |

### 5.3 Battle Arena placement

Stays on the title screen as a **third pillar**, not nested under Free Roam. Rationale: already implemented as progression-outside sandbox with snapshot/restore; players expect a direct PvP door (Pirate Warriors Free Log / Arena analogue). From Pause, keep optional "Battle Arena" that snapshots the active voyage (existing `PvpCampaignSnapshot`).

### 5.4 Pause menu

- Save / Load must show **current** `playMode` and refuse cross-mode overwrite without confirm.
- "New Voyage" becomes "New Campaign" or "New Free Roam" matching current mode.
- Optional: "Switch Mode" returns to title rather than hot-swapping mid-session (recommended: **no mid-session mode switch**).

---

## 6. Save slots, schema, migration (AC4)

### 6.1 Design

**Voyage kind is a field on the save, not a separate database.** Cloud remains three slots (Neon check `slot BETWEEN 1 AND 3`). Players may store any mix of campaign and free-roam slots (e.g. 2 campaign + 1 free roam).

```ts
// Additive fields on PersistedSaveData (conceptual)
playMode: 'campaign' | 'free_roam';
playModeVersion: 1;
```

**Local keys:**

| Key | Role |
| --- | --- |
| `azure_horizon_pirate_rpg_save_v1` | Legacy; migrate then stop writing |
| `jahpiece_voyage_campaign_v1` | Active local campaign save |
| `jahpiece_voyage_free_roam_v1` | Active local free-roam save |
| `jahpiece_voyage_index_v1` | `{ lastPlayMode, lastSavedAt, hasCampaign, hasFreeRoam }` |

**Cloud:** keep `/api/saves`. Extend slot summary with `playMode` (and free-roam-friendly `activeArcTitle` fallback such as `"Free Roam"` / island name). Store `playMode` inside `payload` and optionally column later; first ship can read from payload only to avoid a hard DB migration.

**Neon:** `player_state.storyState` already jsonb; free roam may store sandbox stub or null. `campaign_slots.activeArcTitle` accepts `"Free Roam · Windward Cay"` style labels without schema break. `saveVersion` bump documentation from `3.0` → `3.1-playmode` in payload `version` / notes.

**S3:** unchanged; not part of voyage persistence.

### 6.2 Shared state (explicit)

Do **not** put bindings, UI prefs, or tutorial completion into voyage payloads. They remain global.

### 6.3 Migration (no data loss)

1. On boot, if legacy `SAVE_STORAGE_KEY` exists and campaign key does not:
   - Parse payload.
   - Set `playMode: 'campaign'` if missing.
   - Write `jahpiece_voyage_campaign_v1`.
   - Update index `lastPlayMode: 'campaign'`.
   - Keep legacy key until one successful campaign save write (belt-and-suspenders), then delete legacy or leave as read-only backup for one version.
2. Cloud slots: on load, if `playMode` missing → treat as `campaign`. Summaries without mode show campaign arc title as today.
3. Browser fallback map `azure_horizon_cloud_slots_fallback_v3`: same defaulting; rewrite on next save.
4. Never invent a free-roam save from legacy data.

### 6.4 Overwrite guards

- Saving a free-roam run into a cloud slot that holds campaign requires confirm ("Overwrite campaign Slot 2?").
- Local Continue never loads the wrong namespace.
- `hasSave` for title becomes `index.hasCampaign || index.hasFreeRoam` (or per-button enables).

---

## 7. Story engine reuse (AC6)

### 7.1 Campaign

- `db.story` remains the authored Saga I database from `story.json`.
- Runtime: full `StorySaveState` via `createInitialStorySaveState` / `syncStoryAvailability` / `completeStoryBeat` / `applyStoryCombatOutcome`.
- UI: `StoryBeatModal`, Campaign Drawer, beat tracker.
- Gating: conditions, route gates, recruitment readiness as authored.

### 7.2 Free roam

**Reuse the data, change the profile.**

| Engine API | Free-roam behavior |
| --- | --- |
| `validateStoryReferences` | Still used at boot (content integrity). |
| `createInitialStorySaveState` | Call, then apply `applySandboxStoryProfile(story)`: all beatStates → `locked` or `idle`; questlines locked; islandStoryStates status `sandbox`; set `worldFlags.sandboxProfile = true`; keep relationships/recruitment/rivalry structures. |
| `syncStoryAvailability` / `getActiveStoryBeat` | No-op or short-circuit when `playMode === 'free_roam'` so beats never auto-unlock. |
| `completeStoryBeat` / modal open | Guard: refuse in free roam (dev lab override optional). |
| Recruitment / rivalry helpers | Keep; drive sandbox meet loops. |
| Combat outcome story writeback | Skip beat advancement; still allow rivalry score updates if desired. |

**Do not fork `story.json`.** A second content file would drift. Sandbox policy is runtime.

**World content still comes from `GameDatabase`:** islands, encounters, chests, enemies, class kits. Free roam plays that content without the Oda beat sequencer.

---

## 8. Integration with `modeTransition.ts` (AC7)

### 8.1 Layering

```
playMode: campaign | free_roam     // product / voyage kind (NEW)
    └── GameMode / AppPhase        // C1-1 coordinator (EXISTING)
```

`playMode` lives on `GameStoreState` and `PersistedSaveData`. It is **not** a `GameMode`. Pause, combat, naval, escape rules stay identical unless a guard needs voyage context.

### 8.2 New transition reasons

Add to `TransitionReason`:

| Reason | From → To (GameMode) | Notes |
| --- | --- | --- |
| `start_campaign` | title → exploration | Fresh or post-tutorial campaign |
| `start_free_roam` | title → exploration | Fresh sandbox |
| `continue_campaign` | title → exploration\|sailing | Alias family with `load_*` + playMode check |
| `continue_free_roam` | title → exploration\|sailing | Same |
| `new_campaign_voyage` | any in-session → exploration | Replaces ambiguous `new_voyage` for campaign |
| `new_free_roam_voyage` | any in-session → exploration | Sandbox reset |

Keep `load_local` / `load_cloud` but require caller to set `playMode` from payload before/within apply. Prefer explicit continue_* reasons at the title boundary for clearer logs/tests.

Deprecate bare `start_game` for title CTAs; map internal tutorial completion to `start_campaign` or `start_free_roam` based on pending intent.

### 8.3 New guards

| Guard | Rule |
| --- | --- |
| `BLOCKED_PLAYMODE_MISMATCH` | Load reasons must land with payload `playMode` matching the Continue path the player chose. |
| `BLOCKED_STORY_BEAT_IN_FREE_ROAM` | `story_encounter` reason refused when `playMode === 'free_roam'` (boss challenge uses `start_encounter` / `boss_variation_test` instead). |
| `BLOCKED_CROSS_MODE_NEW_VOYAGE` | `new_campaign_voyage` illegal while store `playMode` is free_roam (must quit to title first), and vice versa. |

Existing hard blocks (load → only exploration/sailing, boarding ↔ open-world, escape ↔ dedicated naval, etc.) unchanged.

### 8.4 Cleanup and invariants

- Exit cleanup plans for title / load / new voyage already clear exclusive blobs and story modal. Keep that.
- Add invariant (dev assert): when `phase === 'title'`, `playMode` may be null or last-played; when `phase` is in-game, `playMode` must be set.
- `snapshotPreservedPayload` may include `playMode` for debugging; not required for combat handoff.

### 8.5 Boss and Escape handoffs

- Campaign: story beat → encounter → (boss overlay) → optional Escape (C1-5 / existing triggers).
- Free roam: notice-board / marker → `start_encounter` / boss test → optional Escape; **no** `launchStoryBeatEncounter`.

---

## 9. Reference patterns (AC8)

Concrete takeaways mapped to Jah-Piece decisions:

| Reference | Pattern | Takeaway → our decision |
| --- | --- | --- |
| **AC Black Flag** | Story missions inside an open sea map; progress unlocks regions; free sail always available | Same **world**; campaign uses mission/beat pressure; free roam is pure sail/sand. We split saves so mission order is not optional mid-campaign. |
| **Zelda BotW / TotK** | Main quest optional; almost all systems available early | Informs free-roam unlock generosity (islands discoverable, toys on). Campaign deliberately rejects BotW's "main quest is optional" so manga polish stays intact. |
| **RDR2** | Story chapters, then epilogue / free roam with carried progress | Supports **NG+ one-way import** after Saga I, not continuous shared saves. Epilogue-style campaign linger is open Q1. |
| **Ghost of Tsushima** | Strong story spine; open Mongol territories; Legends as separate mode | Title keeps **Battle Arena** as separate door (Legends analogue). Story vs open standoff maps to Campaign vs Free Roam. |
| **One Piece Odyssey** | Chaptered story islands with party Adventure; side content nested | Campaign mirrors chapter/island arc cadence and party fantasy; do not make free roam a second Odyssey chapter list. |
| **One Piece Pirate Warriors** | Legend Log (story) vs Free Log / Dream Log (sandbox / what-if) | Closest product language. **Campaign ≈ Legend Log**, **Free Roam ≈ Free Log**, **Battle Arena ≈ vs/arcade**. Separate entry points on the title screen. |

---

## 10. Phased implementation plan and AI Studio prompt breakdown (AC9 / deliverable handoff)

### 10.1 Phased build plan (for PM → AI Studio → build)

| Phase | Work | Exit criteria |
| --- | --- | --- |
| **A — Schema & migration** | Add `playMode` to payload + store; local key split; legacy migrate-to-campaign; cloud summary defaulting | Existing saves load as campaign; free-roam key empty |
| **B — Title & Continue** | Campaign / Free Roam CTAs; smart Continue; pause save guards | Player can start and continue each mode without cross-wipe |
| **C — Sandbox story profile** | `applySandboxStoryProfile`; guards on beat modal / `story_encounter`; Crew Log vs Campaign Log | Free roam never auto-opens Saga beats |
| **D — Unlock table** | Free-roam island/route/recruitment policy; optional boss challenge markers | Sandbox loop playable on Windward → open sea → other islands |
| **E — Transition reasons** | New reasons + guards + tests in `modeTransition.test.ts` | Tests cover mismatch and free-roam story block |
| **F — NG+ import (optional)** | Post-Saga I prompt → new free-roam slot | Opt-in only; campaign save untouched |
| **G — Polish** | Slot labels, Continue subtitles, copy, analytics hooks | Ready for C2-3/C2-4 context assumptions |

### 10.2 Google AI Studio prompt breakdown

PM should finalize `docs/product/prompts/campaign-free-roam-split-aistudio.md` with sections:

1. **Role and goal** — implement voyage kind split per this spec; no combat rule rewrites.
2. **Read first** — this spec; C1-1 mode contract; `TitleOverlay.tsx`; `store.ts` save/load/PvP; `storyEngine.ts`; `modeTransition.ts`; `cloudSync.ts`; `server/db/schema.ts`.
3. **Locked decisions** — paste §0 table.
4. **Files you may touch** — store, TitleOverlay, PauseModal, ManagementDrawers, storyEngine guards, modeTransition (+tests), cloudSync types, minimal schema types; **not** combat engines, naval physics, story.json content rewrite.
5. **Phase order** — A→E required; F if Jah approves Q2; G last.
6. **Acceptance tests** — migrate legacy → campaign; new free roam does not unlock beats; Continue respects lastPlayMode; cloud overwrite confirm; Arena still returns cleanly.
7. **Out of scope** — new arcs, fidelity, class controls (C2-3), D&D depth (C2-4), C1-4 naval canonical pick.

---

## 11. Prototype needed? (AC9)

**No.**

**Reasoning:** The issue default is No. The hard problems are save namespacing, story-profile policy, and menu IA. Those are validated by schema tests and a short manual title→save→reload checklist, not by a feel prototype. C1-3-style control cadence is not involved.

**Revisit proto only if** Jah wants to A/B the title CTA layout (two modes vs single Set Sail with a mode toggle) or NG+ import UX after seeing static mock copy. Even then, a static frame or in-title feature flag is enough; no `prototypes/` slice required for C2-1.

---

## 12. Open questions for Jah (AC9)

Real decisions only. Each includes a recommended default.

1. **Campaign epilogue after Arc III departure?** Keep sailing in campaign with beats idle, force title, or auto-offer Free Roam?  
   **Recommend:** Soft epilogue in campaign (world stays playable, Campaign Log shows Saga I complete) **plus** a one-tap "Start Free Roam with this crew" offer.

2. **NG+ import scope?** Import crew+ship+inventory+gold only, or also bounty/wanted heat?  
   **Recommend:** Crew, ship upgrades, inventory, gold; **reset** open-sea wanted tier; keep bounty as pirate identity (or halve it). Confirm taste.

3. **Free-roam recruitment locks?** Auto-clear wound/dream story gates, or keep light meet-quests without beat IDs?  
   **Recommend:** Auto-clear story gates in sandbox so recruitment is island conversation + short trial fight.

4. **Cloud slot policy?** Allow mixed modes in slots 1–3, or reserve slot 3 for free roam?  
   **Recommend:** Mixed; tag in UI. Three slots are already scarce.

5. **Smart Continue vs two Continue buttons?**  
   **Recommend:** One Continue (last played) + per-mode Continues inside Campaign/Free Roam submenus.

6. **Should free roam show read-only Saga codex entries?**  
   **Recommend:** Not in first build. Avoid spoiling Arc III for campaign-first players who peek at free roam.

7. **C1-4 naval asymmetry?** Campaign canonical path vs free roam dual-naval toys?  
   **Recommend:** Defer to C1-4; until then both modes use live open-sea primary. Note free roam as acceptable place to keep dedicated naval as optional challenge.

8. **Mid-session mode switch?**  
   **Recommend:** No. Always quit to title to change voyage kind.

---

## 13. Consistency with prior specs

| Spec | How this doc stays aligned |
| --- | --- |
| C1-1 `mode-transition-contract.md` | Voyage kind is orthogonal; exclusive blobs, load targets, Escape/naval blocks unchanged; extend reasons/guards only. |
| C1-2 `crew-class-fighting-styles.md` | Kits apply in both voyage kinds; Arena unchanged. |
| C1-3 `crew-swap-control.md` | Swap rules apply whenever OW/TB play; both modes. |
| C1-5 `boss-encounter-mode.md` | No `phase: 'boss'`; campaign uses story launch; free roam uses challenge launch. |
| C1-4 (open) | Called out; not blocked for C2-1 structure. |
| Roadmap §7 (C2 branch) | Matches goal, scope boundary, proto default, dependency order. |

---

## 14. Acceptance criteria traceability

| AC | Section |
| --- | --- |
| 1 Baseline audit with citations | §1 |
| 2 Mode definitions (purpose, fantasy, start/exit) | §2, §3 |
| 3 Main-menu entry points and Continue | §5 |
| 4 Save slots, shared state, migration | §4, §6 |
| 5 Systems unlocked + story-gated handling | §2.5, §3.4 |
| 6 `story.json` / `storyEngine` reuse | §7 |
| 7 `modeTransition` integration | §8 |
| 8 Reference patterns | §9 |
| 9 Open questions + proto yes/no | §11, §12 |
| 10 Docs-only PR | This file only under `docs/product/specs/` |

---

## 15. Out of scope (explicit)

- Writing new Saga beats or rewriting `story.json` prose.
- Combat, Gomu, or class kit balance (C2-3 / C2-4).
- Visual fidelity (C2-2).
- Choosing the canonical naval system (C1-4).
- Expanding cloud beyond three slots.
- Merging or implementing `src/` in this Researcher pass.

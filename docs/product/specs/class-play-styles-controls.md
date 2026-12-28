# C2-3: Class Play Styles and Controls

**Cycle:** Cycle 2 (`C2-3`)  
**Issue:** [#21](https://github.com/jachiike-madubuko/jah-piece/issues/21)  
**Owner:** Jah-Piece Researcher  
**Scope:** Depth specification only. Docs and (later) an isolated prototype under `prototypes/`. Zero production `src/` edits in this Researcher PR.  
**Audit baseline:** `main` at `fc4481c` (`fix(gomu): tone down slingshot, shrink crew, and keep camera behind`). Cross-refs: C1-2 `crew-class-fighting-styles.md`, C1-3 `crew-swap-control.md` + open proto PR #15, C1-5 `boss-encounter-mode.md`, C1-1 `mode-transition-contract.md`, roadmap §7 on branch `docs/cycle-2-roadmap`, open slingshot PRs #16 / #18.  
**Status:** Depth spec for Jah review. Next: `Jah-Piece Proto` slice (required), then PM finalizes `docs/product/prompts/class-play-styles-controls-aistudio.md`.  
**Proto:** **Yes.** One isolated feel slice at `prototypes/c2-3-class-play-styles-controls/` (§10).

### Locked decisions (executive)

| Topic | Decision |
| --- | --- |
| Devil Fruit vs class | **Kit-defining fruits are FightingStyleIds.** Capt Jahffy’s Gomu kit replaces Gale Oathblade as the captain default. Non-kit fruits (future) may layer later; not in C2-3 content. |
| Shared grammar | All eight classes use one control grammar (`ControlActionId` verbs). Classes vary inside slots, resources, aim rules, and optional gesture overlays. |
| Gomu reference | `gomuCombat.ts` is the depth ceiling for open-world class feel. Reconcile Gale Oathblade fantasy into Gomu (rubber commander), not restore Oathblade as captain default. |
| Crew swap tag-in | Jah lock: **manual** `power1`/`power2` (`K`/`L`) within **0.45 s** after a successful combat swap. Not auto-cast. |
| C2-4 boundary | This spec owns open-world kits + control schemes + a TB translation table. C2-4 owns full D&D tactical depth, terrain/cover redesign, and when/why OW↔TB presentation. |
| Proto | Required. One slice: Gomu + Twin-Tide + Crow’s Nest. |

---

## 1. Baseline Audit (files and symbols on `main`)

### 1.1 C1-2 role × fightingStyle — what shipped

| Spec claim (C1-2) | Live on `main` (`fc4481c`) | Gap |
| --- | --- | --- |
| Orthogonal `role` × `fightingStyle` | Shipped: `CrewRole`, `FightingStyleId`, `ROLE_TO_DEFAULT_STYLE`, `resolveFightingStyle` in `src/data/schema.ts`; every `crew.json` row has explicit `fightingStyle` | None for schema shape |
| Captain → Gale Oathblade (Paladin Vengeance) | **Superseded.** Captain default is `gomu`. `FightingStyleId` no longer includes `gale-oathblade`. Capt Jahffy (`capt-rowan`) uses `fightingStyle: "gomu"` | Spec docs still name Oathblade; production kit data for Gomu still reuses Oathblade power IDs as placeholders |
| Other 7 styles 1-to-1 | Shipped in `crew.json` + `classKits.json` | Kits exist; open-world depth uneven vs Gomu |
| `getFighterAttackSlots` kit-aware | Shipped in `openWorldCombat.ts` | Gomu’s real verbs live outside slot JSON (see §1.2) |
| Melee reach × strike shape | Shipped: `meleeStrike.ts` `resolveMeleeStrikeProfile` / `isInMeleeStrike`; `WeaponData.reachClass`; power `strikeShape` | Live floor preview in `OceanWorld.tsx` |
| Free Aim / Target Lock | Shipped: `AimMode`, store `lockOnEnabled` / `lockedTargetId`, per-power `openWorld.aim.beamHalfWidth` in `powers.json` | Gomu slingshot aim is a parallel soft-lock path (`selectGomuAttachPoint`) |
| Mode handoff preserves class resources | Shipped: `modeHandoff.ts` + `modeTransition.ts` | Boss-field round-trip still incomplete (C1-1 F6 / C1-5); not C2-3 to fix |

**Current `ROLE_TO_DEFAULT_STYLE` (authoritative on `main`):**

| `role` | `fightingStyle` | Jah category (C2-3) | BG3 DNA (kept / remapped) |
| --- | --- | --- | --- |
| `captain` | **`gomu`** (was `gale-oathblade`) | Fighter (rubber brawler) | Fruit kit; Paladin “crew surge” fantasy folded into Bajrang Ultimate / ally bolster |
| `swordsman` | `twin-tide-bladesman` | Swordsman | Fighter Battle Master |
| `navigator` | `weather-mage` | Mage | Sorcerer Storm |
| `cook` | `hearth-striker` | Monk / striker | Monk Open Hand |
| `shipwright` | `keel-bulwark` | Tank | Barbarian Wildheart + Artificer overlay |
| `doctor` | `tide-mender` | Cleric / medic | Cleric Life |
| `sniper` | `crows-nest-marksman` | Marksman | Ranger Hunter |
| `musician` | `shanty-weaver` | Bard | Bard Lore/Valor |

### 1.2 Gomu reference kit (`gomuCombat.ts`)

Shipped depth that other classes must eventually match in *feel density*, not move count:

| System | Symbols | Behavior |
| --- | --- | --- |
| Gear ladder | `GearState`, `GEAR_PROFILES`, `cycleGearState`, `stepGearStamina` | BASE → G2 → G3 → G4 Boundman → G5; stamina drain; body/FOV/camera offsets |
| Combo string | `GOMU_BASIC_COMBO`, `advanceGomuComboStep` | 4-hit Pistol → Cross-Pistol → Whip Kick → Jet Bazooka (1.45 s window) |
| Gatling | `GOMU_GATLING_TOTAL_HITS` (5), `GOMU_GATLING_TICK_SEC` | Multi-hit flurry ticks in `OceanWorld` |
| Rocket / web-sling | `stepElasticSpringPull`, `selectGomuAttachPoint`, `computeApexSlingshotImpulse` | Enemy or tree/building/landmark anchors; soft-lock distance `GOMU_MAX_LOCK_DISTANCE` |
| R2 gesture FSM | `stepGomuR2Gesture`, `GomuR2Action` | Tap yank, hold pull, double-tap heavy yank, double-tap-hold slingshot launch |
| Identity gate | `isGomuUser` | `id === 'capt-rowan'` **or** `fightingStyle === 'gomu'` |
| Input hooks | `input.ts` `gearResetJustPressed`, `gomuGrappleHeld` | Keyboard `G` / `Shift+G`, `V` / RMB; gamepad R2 held via button 7 |

**Data mismatch (S0 for C2-3 implementation):** `classKits.json` entry `gomu` still lists `pwr-cutlass-gale-cut`, `pwr-gale-palm`, `pwr-order-iron-horizon`, `pwr-twin-tide-volley` and resource id `command` labeled “Rubber Tension”. Live OW feel is driven by `gomuCombat.ts` + `OceanWorld` branches, not those power rows. Production must author real Gomu powers (or kit slots that call the Gomu engine) so `getFighterAttackSlots` and TB expression stop lying.

**Gale Oathblade reconciliation:** Do not restore Oathblade as captain default. Fold the commander fantasy into Gomu: mid-fight crew surge stays on Burst / boss Ultimate (`BOSS_ULTIMATE_STYLES.gomu` = Bajrang Gun with ally `bolstered`). Optional future recruit may use a restored `gale-oathblade` style; out of C2-3 launch scope (Open Q1).

### 1.3 Control bindings and DualSense

| Area | Evidence | Status |
| --- | --- | --- |
| Named verbs | `ControlActionId` in `controlBindings.ts` | Shared grammar already exists (attack, power1, power2, teamCombo, dodge, ultimateInteract, aimToggle, targetPrev/Next, jump, sprint, crewSlot1–4, pause, naval set) |
| Keyboard defaults | `BASE_KEYBOARD_BINDINGS` | J/K/L/I, U dodge, F ultimate, R aim, Q/E cycle, Space jump, 1–4 swap |
| Presets | `CONTROL_PRESETS` `ps5_action_brawler` (default), `ps5_souls_tactical`, `ps5_face_chord` | Remapper: `ControlsRemapperModal.tsx` |
| DualSense input | `dualSenseHid.ts` `DualSenseHidBridge`, HID parsers | Input normalize only |
| Haptics / adaptive triggers | Grep of `dualSenseHid.ts` | **Not shipped.** Spec proposes optional output hooks per class (§5.3) without blocking feel |
| Gomu gestures vs bindings | R2 / `KeyV` / Gear `KeyG` | **Hardcoded** in `input.ts`, not `ControlActionId`s. Conflict risk with `power2` (R2 on action-brawler) |

### 1.4 C1-3 crew swap

| Item | Source | C2-3 carry-forward |
| --- | --- | --- |
| Spec | `crew-swap-control.md` (merged PR #13) | Active Squad `[1]`–`[4]`, 0.75 s CD, lock preserve, mid-air force-land, Ultimate block |
| Proto | Open PR #15 (`prototypes/c1-3-crew-swap-control/`; not on `main` yet) | Feel validated in proto; production swap still gap in `src/` |
| Jah feel tweak | Roadmap / issue #21 | **Manual tag-in:** after combat swap, player may press `K` or `L` (`power1` / `power2`) within **0.45 s** to fire the style’s tag verb at 0.7×. Miss the window → no tag. Exploration / KO / TB → no tag window |

C2-3 owns the **per-style tag verb table** under the manual rule. It does not re-own camera blend math.

### 1.5 C1-5 boss controls (shared grammar extensions)

Already in bindings labels and (partially) in `OceanWorld` / `bossEncounter.ts`:

| Verb | Binding (keyboard baseline) | Rule |
| --- | --- | --- |
| Double jump | `jump` (Space) while airborne, once | Boss overlay aerial kit |
| Air dash / flip | `dodge` while airborne / chained | Consumes dodge charge + stamina |
| Auto Target Lock | On boss entry | Toggle off with `aimToggle` (`R`) |
| Ultimate Meter | `ultimateInteract` (`F`) at 100 | Separate from class Burst (`I` / `teamCombo`) |

Class kits must not steal these shared verbs. Boss Ultimate cutscenes already key off `FightingStyleId` including `gomu` (`BOSS_ULTIMATE_STYLES`).

### 1.6 Slingshot aim PRs #16 / #18 (open, not merged)

| PR | State | Relevance |
| --- | --- | --- |
| #16 Crosshair slingshot aim, tension tether, throwable rocks | OPEN | L2 crosshair + R2 grab + X launch — Free Aim / soft-lock UX for Gomu |
| #18 Fix slingshot arms, aim tell, rock grab, R2/X mapping | OPEN | Tap R2 sling-return, hold R2 grab, X charge-launch |

**C2-3 rule:** Treat Free Aim vs Target Lock from C1-2 as the **shared ranged contract** for sniper / mage / musician / doctor projectiles. Gomu Rocket is a **class gesture overlay** that may use soft-lock + L2 aim when #16/#18 merge. Re-audit Gomu controls if either PR lands before AI Studio build.

### 1.7 Roadmap / mode contexts

- `docs/product/roadmap.md` on `main` lacks §7; richer Cycle 2 text lives on `docs/cycle-2-roadmap` (PR #23 open). C2-3 / C2-4 text there matches issue #21.
- C2-1 is now an ongoing story-arc track (issue comment on #21), not a hard blocker. Class controls apply in exploration OW combat and TB combat regardless.
- `mode-transition-contract.md` contexts that matter: island exploration, open-world combat, turn-based combat, boss_fight (logical overlay), escape nested arenas. Naval / sail keep shared movement but not class gesture overlays.

### 1.8 Audit thesis

C1-2 gave eight kits and two-mode slot architecture. Production then replaced the captain kit with a deep Gomu implementation and added a real bindings system, while crew swap and DualSense output remain incomplete. C2-3’s job is to make every class feel like a *different game inside one grammar*, with Gomu as the depth reference, without inventing eight unrelated control schemes.

---

## 2. Shared Control Grammar

Classes differ by **what** a verb does, not by inventing parallel button maps. New class-only gestures (Gomu R2) are **overlays** that activate only when `resolveFightingStyle(active) === 'gomu'` (or future fruit styles opt in).

### 2.1 Verb table (all classes)

| Grammar verb | `ControlActionId` | Keyboard default | DualSense (action-brawler) | Open-world meaning | TB meaning (bridge; C2-4 deepens) |
| --- | --- | --- | --- | --- | --- |
| Move | sticks / WASD | WASD | L-stick | Locomotion | Movement points spend |
| Jump / double jump | `jump` | Space | ✕ | Jump; boss double jump | N/A (OW/boss only) |
| Dodge / air dash | `dodge` | U / Ctrl | ○ | Ground i-frames; boss air dash | Bonus Disengage / Reaction dodge fantasy |
| Light / basic | `attack` | J | □ | Style basic string | Weapon Action |
| Signature A | `power1` | K | R1 | Style Sig A; swap tag candidate | Action or Bonus per kit |
| Signature B | `power2` | L | R2* | Style Sig B; swap tag candidate | Action or Bonus / Reaction setup |
| Burst / Team Combo | `teamCombo` | I | L1+R1 | Style Burst | Expensive Action |
| Lock-on toggle | `aimToggle` | R | R3 | Free Aim ↔ Target Lock | Focus target |
| Cycle lock | `targetPrev` / `targetNext` | Q / E | L1+D← / L2 | Cycle while locked | Cycle selected target |
| Crew swap | `crewSlot1`–`4` | 1–4 | D-pad | Instant Active Squad swap | Focus/pan only (C1-3) |
| Ultimate | `ultimateInteract` | F | △ | Boss Ultimate at 100 | Boss Ultimate Action |
| Sprint | `sprint` | Shift | L3 | Run | N/A |

\*R2 is also the Gomu Rocket hold when Gomu is active under the action-brawler preset. See conflict rules §5.4.

### 2.2 Invariants

1. Remapping changes the physical key/button; it never changes which grammar verb a style implements.  
2. Presets are global, not per-class. Class variance is content, not a second remapper profile.  
3. Touch mirrors grammar via HUD buttons that call the same `ControlActionId`s / `input.triggerAction`.  
4. Swap never remaps the player’s bindings mid-fight; only slot meanings and HUD labels change.

---

## 3. Per-Class Play Styles (all 8)

Notation: **OW** = open-world real-time; **TB** = turn-based bridge (C2-4 owns deeper tactical rules). Each class has **one unique mechanic**.

### 3.1 Captain / Gomu (`gomu`) — Fighter

**Fantasy.** Rubber Devil Fruit brawler-commander. Stretch, Gear up, yank the battlefield, then rally the crew. Reference depth: One Piece Pirate Warriors / Odyssey Luffy; DMC-style gesture density; Pirate Warriors swap fantasy for crew surge.

**Unique mechanic — Gears + Rubber Tension + R2 stretch FSM.**  
Gear forms multiply move/damage/reach; Rubber Tension (kit meter) funds Burst; R2 tap/hold/double-tap is exclusive to this style.

| Slot | OW kit | TB translation |
| --- | --- | --- |
| Basic (J) | 4-hit rubber combo (Pistol…Bazooka) | Action melee; reach scales with Gear |
| Sig A (K) | Gatling / stretch barrage | Action multi-hit; medium range |
| Sig B (L) | Order / crew bolster pulse (commander leftover) | Bonus ally `bolstered` / self guarded |
| Burst (I) | Heavy rubber finisher / Twin-Tide-era surge replaced by authored Gomu Burst | Action; spend Tension |
| Overlay | Rocket sling, Gear cycle (`G`) | TB: Rocket = Action reposition or pull; Gears = stance lasting N turns (C2-4 details) |

**Reference games:** OP Pirate Warriors 4, OP Odyssey, Bayonetta (gesture timing), Genshin swap cadence for crew surge feel.

### 3.2 Swordsman / Twin-Tide Bladesman (`twin-tide-bladesman`) — Swordsman

**Fantasy.** Close duelist who answers hits. Ghost of Tsushima stance clarity + DMC counter windows + BG3 Battle Master Riposte.

**Unique mechanic — Focus Edge (0–3) + Riposte Stance.**  
Riposte arms a Reaction; Edge fuels Eclipse.

| Slot | OW | TB |
| --- | --- | --- |
| J | Twin Sabre String (wide arc, sword reach) | Weapon Action |
| K | Rising Slash gap-close | Action; `bleeding` |
| L | Riposte Stance | Bonus → Reaction armed |
| I | Twin Eclipse thrust (narrow) | Action; spend 3 Edge |

**Melee:** sword × wide for basics/Rising; Eclipse narrow cone. **Reference:** GoT, DMC, BG3 Fighter.

### 3.3 Navigator / Weather Mage (`weather-mage`) — Mage

**Fantasy.** Storm skirmisher. Drop weather, relocate, refuse melee brawls. Genshin catalyst pacing + BG3 Storm Sorcery.

**Unique mechanic — Barometer (0–4 pips).**  
Spend on Squall / Tempest; Foresight Step is CD-gated free reposition.

| Slot | OW | TB |
| --- | --- | --- |
| J | Staff Arc projectile | Ranged Action 8 m |
| K | Squall Bolt AoE | Action; AoE; spend 1 pip |
| L | Foresight Step | Bonus move ≤4 m |
| I | Charted Tempest zone | Action hazard; spend 3 pips |

**Ranged:** Free Aim / Target Lock; AoE places on aim point or lock. Soft interrupt if enemy &lt; 2 m. **Reference:** Genshin, HSR skill/ult cadence, BG3 Sorcerer.

### 3.4 Sniper / Crow’s Nest Marksman (`crows-nest-marksman`) — Marksman

**Fantasy.** Stillness and height. God of War ranged patience + Monster Hunter long-ammo focus + BG3 Hunter’s Mark.

**Unique mechanic — Stillness Focus (0–100).**  
Gain while still / high ground; drain while moving; Execution needs high Focus + Mark.

| Slot | OW | TB |
| --- | --- | --- |
| J | Flintlock Shot | Ranged Action |
| K | Pinpoint Shot | Action; height dice |
| L | Hunter’s Mark | Bonus `marked` |
| I | Gilded Execution (charge) | Action; auto-crit if Mark + height |

**Ranged:** Primary Free Aim / Target Lock consumer. Beam half-widths already authored. Soft-fail under 3 m. **Reference:** GoW 2018, MH bowguns, BG3 Ranger.

### 3.5 Cook / Hearth Striker (`hearth-striker`) — Monk

**Fantasy.** Aggressive kitchen brawler. Heat from kicks converts into meals. Monk flurry + Pirate Warriors Sanji energy.

**Unique mechanic — Heat (0–100).**  
Basics/Ember build Heat; Tonic/Banquet spend it. Heal identity tied to aggression (distinct from Tide Mender cleanse).

| Slot | OW | TB |
| --- | --- | --- |
| J | Pan-Iron Jab (narrow hand) | Melee Action |
| K | Ember Kick (wide) | Action `burning` |
| L | Galley Tonic | Bonus heal |
| I | Banquet Break AoE | Action; requires Heat ≥ 60 |

**Reference:** OP Pirate Warriors, BG3 Monk, DMC close tempo.

### 3.6 Musician / Shanty Weaver (`shanty-weaver`) — Bard

**Fantasy.** Rhythm buffer. Low solo DPS; wins by amplifying the squad. HSR harmony + BG3 Bardic Inspiration.

**Unique mechanic — Beat Track (0–8) with decay.**  
Inactivity decay after 0.6 s at 0.35 beats/s; metronome HUD required (C1-2 §3.8).

| Slot | OW | TB |
| --- | --- | --- |
| J | Concertina Bash | Melee Action; +Beat |
| K | Discordant Wave cone | Action `primed` |
| L | Horizon Shanty | Bonus heal + `bolstered` |
| I | Crescendo Chain | Action/Combo; spend Beats |

**Ranged/cone:** Wave uses cone aim; Free Aim faces cone. **Reference:** HSR, BG3 Bard, OP Odyssey support cast.

### 3.7 Doctor / Tide Mender (`tide-mender`) — Cleric

**Fantasy.** Triage first, disrupt second. Life Domain fantasy without stealing Crow’s Nest range.

**Unique mechanic — Triage Charges (0–3).**  
Cleanse economy; Field Surgery is the Channel-like spend-all burst.

| Slot | OW | TB |
| --- | --- | --- |
| J | Scalpel Shot | Ranged Action 6.5 m |
| K | Triage Dart | Bonus heal + cleanse |
| L | Nerve Pinch | Action short stun |
| I | Field Surgery (charge) | Action party heal pool |

**Ranged:** Free Aim / Target Lock for Scalpel/Triage. **Reference:** BG3 Cleric, HSR abundance.

### 3.8 Shipwright / Keel Bulwark (`keel-bulwark`) — Tank

**Fantasy.** Brace, break clusters, drop cover. Monster Hunter heavy weapon weight + Barbarian Rage window.

**Unique mechanic — Brace Integrity (0–100).**  
Damage taken while Braced converts into Integrity; Barricade spends it.

| Slot | OW | TB |
| --- | --- | --- |
| J | Halberd Drive (narrow spear) | Heavy Action |
| K | Hull Breaker slam | Action AoE |
| L | Brace Plate | Bonus `guarded`/`braced` + taunt |
| I | Drydock Barricade | Action spawn cover / guard zone |

**Melee:** spear reach × narrow basics; slam wide. Lowest mobility. **Reference:** MH Great Sword/Lance, Elden Ring tank weapons, BG3 Barbarian.

### 3.9 Identity matrix (unique mechanic one-liners)

| Style | Unique mechanic |
| --- | --- |
| Gomu | Gear forms + Rubber Tension + R2 stretch gesture FSM |
| Twin-Tide Bladesman | Focus Edge charges + Riposte Reaction stance |
| Weather Mage | Barometer pips fueling storm zones and Step |
| Crow’s Nest Marksman | Stillness Focus (stillness/height) gating Mark Execution |
| Hearth Striker | Heat meter converting aggression into meals |
| Shanty Weaver | Beat Track rhythm meter with idle decay |
| Tide Mender | Triage Charges as finite cleanse/heal budget |
| Keel Bulwark | Brace Integrity converting blocked hits into cover |

---

## 4. Ranged and Melee Rules (carry-over)

### 4.1 Ranged — Free Aim vs Target Lock

Carry C1-2 §3.7 and live `meleeStrike.ts` ranged helpers:

| Mode | Behavior |
| --- | --- |
| **Free Aim** | Aim line / reticle; hit test along aim segment within `beamHalfWidth`; sort by closeness to aim point |
| **Target Lock** | Hits only `lockedTargetId` if in range; else “No lock” |

**Applies to:** Crow’s Nest, Weather Mage, Tide Mender projectiles, Shanty Weaver cone facing, Gomu soft-lock when not using exclusive Rocket overlay.

**Controls:** `aimToggle` (`R`) on foot; `targetPrev`/`targetNext` while locked; boss entry forces lock (C1-5). Naval `R` remains naval aim while sailing.

**Gomu overlay:** Rocket may prefer soft-lock (`selectGomuAttachPoint`) and, if #16/#18 merge, L2 crosshair. Soft-lock must not fork a second Target Lock store; prefer reading `lockedTargetId` first (already coded in `selectBestGrappleEnemy`).

### 4.2 Melee — reach, arc, hit-cone

Carry C1-2 §3.6 / `resolveMeleeStrikeProfile`:

| Axis | Values |
| --- | --- |
| Reach class | hand 1.6 / sword 2.8 / staff 3.6 / spear 4.6 |
| Shape | wide 120° ×1.0 reach; narrow 36° ×1.12 reach |

**Applies to:** Twin-Tide, Hearth, Keel, Shanty bash, Gomu basics (hand reach × Gear `reachMult`).  
**Lunge:** only with Target Lock or authored `dashDistance`; Free Aim melee does not Z-Burst across the map.

---

## 5. Keyboard + DualSense Layouts and Conflict Check

### 5.1 Keyboard + mouse (shared)

| Action | Key | Notes |
| --- | --- | --- |
| Move | WASD | Camera-relative |
| Jump / double jump | Space | Boss aerial |
| Sprint | Shift | |
| Basic | J | |
| Power 1 / tag | K | Tag window after swap |
| Power 2 / tag | L | Tag window after swap |
| Burst | I | Class resource Burst |
| Dodge / air dash | U / Ctrl | |
| Ultimate | F | Boss meter; not Burst |
| Aim toggle | R | On foot only |
| Cycle lock | Q / E | While locked; else camera (also `[`/`]`) |
| Swap | 1–4 | C1-3 |
| Gomu Gear cycle | G | Overlay; Shift+G reset BASE |
| Gomu Rocket | V / RMB | Overlay; mirrors R2 hold |

### 5.2 DualSense — PS5 Action-Brawler (default preset)

| Action | Button | Haptics / adaptive (proposed; not shipped) |
| --- | --- | --- |
| Move / look | L / R sticks | — |
| Jump | ✕ | Light tick on double jump |
| Dodge | ○ | Short rumble on i-frame start |
| Attack | □ | — |
| Power 1 | R1 | — |
| Power 2 | R2 | **Conflict:** Gomu Rocket hold. See §5.4 |
| Team Combo | L1+R1 | Heavy rumble on Burst confirm |
| Ultimate | △ | Adaptive trigger stiffen when meter 100 |
| Aim toggle | R3 | Click |
| Target next | L2 | Soft resist while Free Aim (sniper) |
| Sprint | L3 | — |
| Crew slots | D-pad | Soft tick on successful swap |
| Pause | Options | — |

Souls-tactical and face-chord presets keep the same grammar; document glyph swaps in the remapper only.

### 5.3 Touch

Mirror grammar with on-screen: move stick, jump, dodge, J/K/L/I, aim toggle, lock cycle, squad strip 1–4, Ultimate when ready. Gomu: Gear button + Rocket hold pad. No separate touch-only verbs.

### 5.4 Conflict check (normative)

| Conflict | Resolution |
| --- | --- |
| Gomu R2 vs `power2` on action-brawler | While Gomu active: **R2 = Rocket gesture**; `power2` moves to **L1+□** (face-chord-like) or hold-R1 contextual — **default: L1+Square for Gomu Sig B**. Remapper shows overlay note. |
| Gomu `V` vs nothing | Keep `V` as keyboard Rocket; add optional `ControlActionId` `classGesturePrimary` in implementation so remaps stop being hardcoded |
| Burst `I` vs Ultimate `F` | Stay split (C1-5). Never bind both to same default |
| Swap tag `K`/`L` vs normal powers | During 0.45 s tag window, first `power1`/`power2` edge spends as tag at 0.7× and ends the window; does not also fire full-power cast |
| Aim `R` vs naval aim | Context gate: sailing → naval; on-foot fight → aim toggle |
| Q/E camera vs lock cycle | Locked → cycle; unlocked → camera (C1-2) |
| Crew D-pad vs sail D-pad | Context gate on `isSailing` |

---

## 6. Two Contexts and C2-4 Dependency

### 6.1 Open-world real-time (this spec owns)

- Full shared grammar + class overlays.  
- Resources as meters/charges/stances with seconds.  
- Melee geometry + Free Aim / Target Lock.  
- Swap + manual tag window.  
- Boss aerial + Ultimate as shared extensions.

### 6.2 D&D tactical turn-based (bridge here; depth in C2-4)

| This spec (C2-3) | C2-4 owns |
| --- | --- |
| Per-style Action / Bonus / Reaction mapping table (§3) | Full action-economy redesign, opportunity attack polish, terrain props |
| Range / AoE numbers already on powers | Cover/height readability, grunt groups interaction if #17 merges |
| Class resource as per-encounter charges | Short-rest vs long-rest fantasy, concentration UI |
| Gomu TB stub: Gear as stance, Rocket as Action pull/move | Authoritative Gomu TB rules and dice |
| Mode handoff preserves resources (existing) | Player-facing “why this fight is TB/OW” and forced-mode story beats |

**Dependency note:** C2-4 must not invent a ninth class list. It consumes this reconciled eight + Devil Fruit decision. C2-3 must not block on C2-4; OW kits ship with TB bridge rows only.

---

## 7. Data / State Schema Additions (fields, not code)

Plug into existing `role` × `fightingStyle` without collapsing them.

### 7.1 Fighting style / kit fields

```ts
// Conceptual additions for AI Studio / later implementation — not applied in this PR.

/** Kit-defining Devil Fruit styles are normal FightingStyleIds (e.g. 'gomu'). */
fightingStyle: FightingStyleId; // already on CrewMemberData

/** Optional future non-kit fruit layer (C2-3 does not author content for this). */
devilFruitId?: string; // e.g. cosmetic / passive fruit that does not replace fightingStyle

interface ClassKitData {
  // existing fields in classKits.json...
  controlOverlay?: 'none' | 'gomu-r2' | 'charge-hold' | 'stance-toggle';
  tagInPowerSlot?: 'power1' | 'power2'; // which verb the manual tag prefers
  tagInPowerId?: string;               // concrete power id for 0.7× tag
  uniqueMechanicId: string;            // e.g. 'gears-tension', 'focus-edge-riposte'
}

interface ClassControlProfile {
  fightingStyle: FightingStyleId;
  /** Remapper hint when overlay steals a face/trigger button. */
  overlayRemaps?: Partial<Record<ControlActionId, GamepadBinding>>;
  hapticCues?: Array<'perfect-dodge' | 'ultimate-ready' | 'resource-full' | 'tag-window'>;
}
```

### 7.2 Runtime state

| Field | Where | Purpose |
| --- | --- | --- |
| `classResources[crewId]` | OW fight / Combatant | Existing |
| `gomuGear`, `gomuR2`, … | `simState` | Existing Gomu; clear on non-Gomu swap |
| `tagWindowRemaining` | fight blob | 0.45 s after player swap |
| `tagWindowStyleId` | fight blob | Inbound style for verb table |
| `ultimateMeter` | boss overlay | Existing; shared |

### 7.3 Gomu data cleanup (implementation requirement)

Replace placeholder Oathblade power IDs on kit `gomu` with real Gomu power rows (or engine-backed kit slots) so OW HUD, TB, and JSON agree. Keep `defaultShipRole: "captain"`.

### 7.4 Manual tag verb table (Jah rule)

| Style | Preferred tag slot | Verb |
| --- | --- | --- |
| Gomu | K (`power1`) | Gatling / stretch barrage (0.7×); if Tension low → Basic Pistol |
| Twin-Tide | K | Rising Slash |
| Weather Mage | K | Squall Bolt |
| Hearth Striker | K | Ember Kick |
| Keel Bulwark | L | Brace Plate |
| Tide Mender | K | Triage Dart (else Scalpel) |
| Crow’s Nest | L | Hunter’s Mark (else Pinpoint) |
| Shanty Weaver | K | Discordant Wave |

Player may press either K or L in the window; if they press the non-preferred slot, fire that slot’s verb at 0.7× instead (still ends the window).

---

## 8. Edge Cases

| Case | Spec behavior |
| --- | --- |
| Swap mid-ability / mid-charge | Cancel charge (50% refund, 1.5 s short CD per C1-2); start tag window for inbound |
| Swap mid-Gomu Rocket | Release grapple; clear `gomuGrappleActive`; force land if aerial; then swap |
| Swap mid-Riposte | Outgoing keeps AI Riposte if still braced; inbound gets fresh stance off |
| Boss lock | Preserve lock across swap (C1-3 / C1-5); Gomu soft-lock rebinds to same id |
| Ultimate cutscene | Block swap and class gestures; flush input on exit |
| Ultimate vs class Burst | Independent; Burst spends class resource; Ultimate spends boss meter |
| KO handoff | No tag window; hard-cut camera; refill dodge (C1-3) |
| Mode OW↔TB | Preserve class resources and `fightingStyle`; cancel mid-air and Gomu tether; C2-4 may deepen TB expression only |
| Non-Gomu active | Gear/Rocket input edges ignored; no phantom R2 yanks |
| Remap during tag window | Window keys follow remapped `power1`/`power2` |
| Party of one Weaver | Solo clear tier-1 only (C1-2); do not hard-gate encounters |

---

## 9. Phased Implementation Plan + AI Studio Prompt Outline

### Phase A — Reconcile data

Author real Gomu powers / kit slots; fix Rubber Tension resource id; document overlays in `classKits.json`. Verify `ROLE_TO_DEFAULT_STYLE.captain === 'gomu'`.

### Phase B — Shared grammar hardening

Add `classGesturePrimary` (and optional Secondary) to `ControlActionId` **or** formalize Gomu overlay remaps in `ClassControlProfile`. Resolve R2 vs `power2` when Gomu active. Touch HUD parity.

### Phase C — Per-class OW depth

Raise non-Gomu kits toward Gomu density without copying rubber physics: Riposte timing frames, Stillness posture, Beat metronome, Brace absorb VFX, charge bars. Keep four slots.

### Phase D — Swap tag window

Implement 0.45 s manual tag per §7.4 once C1-3 production swap lands (depends on PR #15 feel sign-off).

### Phase E — DualSense output (optional polish)

Haptics / adaptive triggers behind feature detect; fail open on browsers without HID output.

### Phase F — TB bridge stubs

Ensure each kit’s Action/Bonus/Reaction mapping works in `combatEngine.ts`; leave deep tactical design to C2-4.

### Google AI Studio prompt outline (PM finalizes)

Path: `docs/product/prompts/class-play-styles-controls-aistudio.md`

1. Goal + non-goals (no new crew, no story, no C2-4 terrain rewrite).  
2. Audit citations and Gomu reference constraints.  
3. Devil Fruit decision + role×style table.  
4. Shared grammar + overlay remap rules.  
5. Per-class kits (unique mechanic, OW moves, TB bridge).  
6. Ranged/melee contracts.  
7. Binding tables + conflict matrix.  
8. Swap manual tag window.  
9. Schema field list.  
10. Edge cases + test checklist (keyboard, DualSense, touch).  
11. Proto findings appendix (fill after §10 slice).

---

## 10. Prototype Slice

**Proto: Yes** (issue #21 requires a feel test).

| Field | Value |
| --- | --- |
| Path | `prototypes/c2-3-class-play-styles-controls/` |
| Classes | **Exactly three:** Gomu (fighter reference), Twin-Tide Bladesman (melee class grammar), Crow’s Nest Marksman (ranged Free Aim / Target Lock) |
| Why this trio | Covers Jah’s named fighter / swordsman / marksman categories, melee vs ranged contracts, and Gomu overlay conflict with R2/`power2` without boiling the ocean |
| Devices | Keyboard+mouse, DualSense (or gamepad API), touch buttons |
| Must include | Shared J/K/L/I grammar; Gomu Gear + R2 gestures; Mark + Execution charge; Riposte window; aim toggle; fake swap into 0.45 s manual tag between the three |
| Out of scope | Full eight kits, naval, TB board, production HUD art, adaptive-trigger hardware requirement |
| Success criteria | Blind testers name the three fantasies; Gomu R2 never accidentally fires Twin-Tide Sig B; Crow’s Nest feels weak in melee and strong on a crate; tag window only accepts K/L for 0.45 s; `verify.mjs` asserts overlay remap + tag timing |
| Fail if | Classes differ only by damage numbers; bindings feel like three unrelated games; Rocket steals Sig B with no HUD explanation |

No second prototype. Other styles rely on this trio’s grammar proof plus C1-2’s earlier eight-style slice.

---

## 11. Open Questions for Jah (max 5)

| # | Question | Recommended default |
| --- | --- | --- |
| 1 | Keep Gale Oathblade as a future recruit FightingStyleId, or retire it permanently now that Gomu is captain default? | **Retire from launch roster;** allow a later recruit style PR if story needs a non-fruit captain. Do not ship a 9th overlapping kit in C2-3. |
| 2 | Gomu R2 vs Sig B on DualSense action-brawler: L1+□ for Sig B, or move Rocket to L2 and keep R2 as Sig B? | **L1+□ for Gomu Sig B; R2 stays Rocket** (matches shipped gesture muscle memory). |
| 3 | Are kit-defining fruits always FightingStyleIds, or should Gomu become `fightingStyle: twin-tide…` + `devilFruitId: gomu` later? | **Keep Gomu as FightingStyleId** (matches `main`). Add optional `devilFruitId` only for future non-kit fruits. |
| 4 | Manual tag: allow either K or L in the 0.45 s window, or only the preferred slot per style? | **Either K or L**; preferred slot is AI/HUD hint only. |
| 5 | Should DualSense adaptive triggers block Proto sign-off if WebHID output is unavailable in the test browser? | **No.** Proto passes on rumble-optional; adaptive triggers are polish in Phase E. |

---

## Appendix A — Reference games used

Baldur’s Gate 3; Genshin Impact / Honkai Star Rail (party swap & skill cadence); Devil May Cry / Bayonetta (gesture density); Ghost of Tsushima (stance clarity); God of War 2018 (lock + ranged patience); Monster Hunter (weapon-class weight); One Piece Pirate Warriors 4; One Piece Odyssey; Elden Ring (commitment and reach).

## Appendix B — Traceability

| Item | Link |
| --- | --- |
| Issue | [#21](https://github.com/jachiike-madubuko/jah-piece/issues/21) |
| C1-2 kits | `docs/product/specs/crew-class-fighting-styles.md` |
| C1-3 swap | `docs/product/specs/crew-swap-control.md`; proto PR #15 |
| C1-5 boss | `docs/product/specs/boss-encounter-mode.md` |
| Mode contexts | `docs/product/specs/mode-transition-contract.md` |
| Cycle 2 roadmap | `docs/cycle-2-roadmap` §7; issue #21 deps comment |
| Gomu | `src/game/gomuCombat.ts`; commit `8022a24` lineage |
| Bindings | `src/game/controlBindings.ts`, `src/game/dualSenseHid.ts` |
| Slingshot PRs | #16, #18 (open) |

---

_End of C2-3 depth specification._

# C1-5: Boss Encounter Mode Definition

**Cycle:** Cycle 3 (`C1-5`)  
**Issue:** [#9](https://github.com/jachiike-madubuko/jah-piece/issues/9)  
**Owner:** Jah-Piece Researcher  
**Scope:** Depth specification for one representative boss blueprint (Vane Titan), plus a reusable contract for the other two archetypes. This document and the prototype PR contain no production `src/` changes; production implementation happens in Google AI Studio from `docs/product/prompts/boss-encounter-mode-aistudio.md`.  
**Audit baseline:** `main` at commit `3ee1849` (PR #10 spec and PR #11 standalone Three.js prototype merged). Live boss content and combat truth include `0fc331a` (crew-class fighting styles) and live modules under `src/game/` and `src/scene/`.  
**Status:** Locked for Google AI Studio handoff. Depth spec merged (PR #10), prototype merged (PR #11, 80/80 `verify.mjs` passing), PM sync with prototype learnings and verified `main`-branch audit corrections applied. Final implementation prompt: `docs/product/prompts/boss-encounter-mode-aistudio.md`.  
**Proto recommendation:** **Yes (completed in PR #11).** See §6.1 and §6.1.1 for the tight slice and validated feel findings.  
**AppPhase decision:** **Do not add `phase: 'boss'`.** Boss encounters are a logical subtype / encounter overlay on open-world and turn-based combat, consistent with `docs/product/specs/mode-transition-contract.md` §2.3.5 and Appendix B.  
**Revision history:**
- **Rev 1 (PR #10):** Initial depth spec + Jah addendum (Souls-like cadence, default boss auto-lock, aerial mobility, Ultimate Meter cutscenes).
- **Rev 2 (PM sync):** Folds in PR #11 prototype validation and feel findings; fixes cone angle degree math in §3.3; records verified `main` audit bugs (`enemy-navy-commander` archetype mis-inference, annular wave dead code, lab victory Escape leak, `KeyF` Interact conflict); locks context-gated `KeyF` Ultimate and `U`/`Ctrl` dodge; replaces inline prompt draft (§6.3) with pointer to `docs/product/prompts/boss-encounter-mode-aistudio.md`.

---

## 1. Baseline Audit of Existing Boss Code

### 1.1 What already works (verified)

| Area | Evidence | What works |
| --- | --- | --- |
| Archetype data | `BOSS_ARCHETYPES` / `BossArchetypeSpec` in `src/game/variations.ts` | Three bosses: **Vane Titan** (`vane_titan`), **Redwake Duelist** (`redwake_duelist`), **Marrow Bulwark** (`marrow_bulwark`). Each has HP/defense/strength/speed, attack dice/range, coat/accent/aura colors, phase-2 shout, primary + phase-2 telegraph names, radius, duration, XP/gold/bounty. |
| Telegraph vocabulary | `TelegraphStyleId = 'ring' \| 'cone' \| 'wave'` | Lab/variation picker can force style; `BossTelegraphMesh` in `src/scene/ProceduralModels.tsx` renders ring fill, 120° cone sector, and expanding wave band. |
| Hit geometry | `isPositionInsideBossTelegraph` in `src/game/openWorldCombat.ts` | Ring = disk; cone = radius + half-angle ≈ `π * 0.34`; wave currently ≈ disk with `radius * 1.15` (see gap G4). Phase 2 multiplies radius × 1.2. |
| OW fight blob | `OpenWorldEnemy` boss fields | `isBoss`, `bossArchetype`, `bossPhase: 1 \| 2`, `bossAuraColor`, telegraph origin/angle/radius/max duration/attack name. |
| Encounter inference | `createOpenWorldFightState` | Commander templates whose ids contain `vane` / `redwake`\|`crimson` / else → Marrow map onto archetypes and start Phase 1 with default `ring` telegraphs. **Audit bug:** `enemy-navy-commander` (`src/data/enemies.json`) has no `'vane'` substring in `id`, so `enc-bastion-commander` silently falls through to `marrow_bulwark`. |
| Lab spawn | `createBossTestFightState` + `store.spawnBossVariationTest` | Forces `phase: 'playing'`, clears sailing, OW combat mode, lock-on to boss, toast. Variation bar in `GameHud` switches archetype/style. |
| Multi-phase tick | `OceanWorld` `WorldSimulationController` OW branch | At HP ≤ 50%, sets `bossPhase = 2`, swaps attack name to `phase2TelegraphName`, plays `soundFx.playBossPhase2()`, toast with `phase2Shout`, +24% move speed, shorter windups, faster post-hit cooldowns. |
| Telegraph windup → resolve | Same OW tick | When cooldown ready and player in `(telegraphRadius + 2.2)`, starts windup; on timer expiry, hits every standing squad member inside telegraph geometry via `resolveOpenWorldEnemyAttack`. |
| Boss mesh | `BossCharacterMesh` | Distinct silhouettes (Titan scale 1.48 / Duelist 1.28 / Bulwark 1.38), phase-2 aura rings, archetype weapons (anchor-halberd, twin sabers, shield+mace). |
| HUD | `GameHud` enemy bars | Shows `[P1]/`/`[P2]`, phase-2 amber HP fill, dodge warning with attack name. |
| Feel presets | `COMBAT_FEEL_PRESETS` | `telegraphSpeedMult` scales windup duration and post-resolve cooldown. |
| Post-boss Escape | `store` OW victory / combo / TB close paths | If fight had `isBoss` or known garrison encounter ids, calls `evaluateEscapeTrigger({ afterBossVictory: true })` → `startIslandEscape` with reason `post-boss-pursuit`. |
| Story writeback | `applyStoryCombatOutcome` in `storyEngine.ts` | On win/loss, updates rivalry score/memory for rival-linked encounters and advances beats bound to `encounterId`. |
| Tests | `rules.test.ts` | Boss archetype staging + ring/cone/wave zone evaluation; Escape post-boss trigger; Escape arena breakout. |

### 1.2 Severity-ranked gaps

| Sev | ID | Gap | Evidence |
| --- | --- | --- | --- |
| **S0** | G1 | **No boss encounter overlay / lifecycle contract.** Bosses are flags on OW enemies. No arena bounds, no encounter-local state machine, no formal enter/exit beyond spawning a fight. | `OpenWorldEnemy.isBoss`; C1-1 notes “Usually OW fight with `isBoss` / `bossPhase`” |
| **S0** | G2 | **Mid-fight OW ↔ TB handoff drops all boss identity.** `Combatant` has no boss fields. `convertOpenWorldFightToTurnBased` maps enemies without `isBoss` / `bossPhase` / telegraphs. `convertTurnBasedToOpenWorldFight` rebuilds enemies without restoring them (`telegraphTimer: 0`, no boss keys). | `modeHandoff.ts` enemy map (~204–248, ~415–447); C1-1 finding F6 |
| **S1** | G3 | **Phase orchestration is a single 50% HP flip.** Only phases `1 \| 2`. No Phase 3, no environmental arena shift, no invulnerability / scripted beat on transition, no authored attack rotation (same style for whole fight; names change, geometry often does not). | OceanWorld HP ≤ 50% block; `bossPhase?: 1 \| 2` |
| **S1** | G4 | **Telegraph readability incomplete.** `isPositionInsideBossTelegraph` returns `false` for `dist > radius` before the `wave` branch, making `dist <= radius * 1.15` unreachable dead code and wave identical to a solid ring disk (no annular “safe inside / die on rim”). `BossTelegraphMesh` hardcodes `arc = Math.PI * 0.68` while `isPositionInsideBossTelegraph` hardcodes `Math.PI * 0.34` (61.2° half / 122.4° full) instead of sharing one `halfAngle`-parameterized helper, so per-attack cone widths break parity. Style is a global lab toggle, not a per-attack authored pattern. No windup / active / recovery frame split beyond a single `telegraphTimer`. | `BossTelegraphMesh` vs `isPositionInsideBossTelegraph` |
| **S1** | G5 | **No stagger / break system.** No gauge, no break window, no primer-detonator stagger spike contract against bosses. | Grep: no stagger/break on boss enemies |
| **S1** | G6 | **No arena containment.** Lab and story bosses fight in open island space. No soft tether, hard ring wall, leash, or pushback. Player can kite indefinitely; camera has no boss-framing distance clamp. | `spawnBossVariationTest` places boss ~8.5 m ahead; no arena radius on fight state |
| **S2** | G7 | **Camera framing is generic third-person / lock-on.** Exploration/OW camera (`simWorld.cameraYaw/Pitch/Zoom`) does not pull back for Titan scale or keep both player and boss in frame when the boss is large. TB isometric uses arena center, not boss-aware framing. Escape uses island orbit, unrelated. | `OceanWorld` camera branches |
| **S2** | G8 | **Flee / retry / save-load are generic combat, not boss-aware.** `openWorldFlee` nulls fight only (C1-1 F7). Saves never persist live fights (acceptable), but there is no boss retry checkpoint, no “story loss” vs “lab abort” policy, no mid-phase resume. | `openWorldFlee`; `PersistedSaveData` |
| **S2** | G9 | **Turn-based boss AI / telegraphs do not exist.** TB enemies use generic commander AI. No ring/cone/wave placement UI for boss turns, no phase UI, no stagger in `combatEngine.ts`. | `Combatant` interface; enemy AI in combatEngine |
| **S2** | G10 | **Crew-class kits are not boss-specialized.** C1-2 kits work against any enemy, but there is no documented boss weak-point, armor-shred, or large-hitbox strike-shape guidance for Titan-scale targets. | Fighting-styles spec vs boss code |
| **S3** | G11 | **Rival destroy-or-recruit is absent.** Rivalry win/loss memory exists; no post-boss choice to destroy vs recruit. | Roadmap endgame gap; `rivalryStates` only |
| **S3** | G12 | **Story beat → boss path is thin.** `launchStoryBeatEncounter` delegates to `startCombatEncounter`. Captain-fight beats exist as `phaseKind`, but no dedicated boss arena cue, camera beat, or phase script tied to story. Additionally, `createOpenWorldFightState` mis-infers `enemy-navy-commander` as `marrow_bulwark`, and `store.ts` currently triggers Escape on any `isBoss` victory (including lab `boss-test-*` spawns) without deferring behind `activeStoryBeatModalId`. | `storyEngine` / store launch & victory paths |
| **S1** | G13 | **No Souls-like boss cadence contract.** Live OW combat is DBZ-paced with feel presets; dodge exists (`computeDodgeProfile` i-frames ~0.36s+, charge-based) but bosses do not author deliberate windup tells, punish windows, or dodge-recovery guardrails that force pattern learning over hit-trading. | `openWorldCombat.ts` dodge profile; OceanWorld telegraph arm |
| **S1** | G14 | **No boss-scoped aerial mobility.** `MovementMode` includes `jump` / `glide`; there is no double jump, mid-air dash, or acrobatic flip authored for boss arenas, nor rules for clearing ground `ring`/`wave` telegraphs in the air. | `simState.ts` `MovementMode`; OceanWorld locomotion |
| **S1** | G15 | **No Ultimate Meter or cutscene ultimate.** Class kits have Burst (I) resources, but there is no fight-local Ultimate Meter, no auto-connect cinematic attack, and no C1-1-clean cutscene enter/exit. | Kits / `OpenWorldFightState`; no ultimate fields |
| **S2** | G16 | **Lock-on is optional, not boss-default.** Lab spawn enables lock-on; story/explore boss entry does not guarantee auto-lock with a clean toggle-off / snap-back contract. | `spawnBossVariationTest` vs `startCombatEncounter` |

### 1.3 Audit thesis

The repo already has a playable **boss combat prototype**: three silhouettes, ground telegraphs, a Phase-2 awakening, rewards, and a post-victory Escape chain. It does **not** yet have a **boss encounter mode**: a lifecycle, arena, Souls-like dodge cadence, aerial mobility, Ultimate Meter cutscenes, stagger grammar, dual-mode parity for boss fields, and story/rival exit contracts. C1-5 defines that mode without inventing a new `AppPhase`.

---

## 2. Boss Mode Lifecycle & C1-1 Transition Contract Fit

### 2.1 AppPhase decision (normative)

**Decision: do not add `AppPhase = 'boss'`.**

Rationale:

1. C1-1 already encodes major bosses as a **logical** `GameMode` of `'boss_fight'` that “runtime often shares OW storage” (`mode-transition-contract.md` §3.1–3.3).
2. Adding a seventh exclusive `AppPhase` would force scene gates, HUD mounts, pause/save branches, and Escape nesting to fork again, while the exclusive-blob set remains `{ openWorldFight, combat, navalBattle, escapeState }`.
3. Dual-mode parity (OW ↔ TB mid-fight) requires the boss to live **inside** combat blobs, not beside them.

**State representation (canonical):**

```ts
/** Logical mode for the coordinator (C1-1). Runtime storage stays on combat blobs. */
type LogicalBossMode = 'boss_fight';

/**
 * Encounter overlay attached to either:
 * - phase: 'playing' + openWorldFight (OW expression), or
 * - phase: 'combat' + combat (TB expression, island arenas only).
 */
interface BossEncounterRuntime {
  specId: BossArchetypeId;
  encounterId: string;
  phaseIndex: number;          // 1-based; Vane blueprint uses 1..3
  staggerGauge: number;        // 0..staggerMax
  staggerMax: number;
  breakWindowRemaining: number; // seconds (OW) or turns (TB) — converter maps
  ultimateMeter: number;       // 0..100 fight-local; see §2.10
  ultimateReady: boolean;
  ultimateCutsceneActive: boolean;
  arena: BossArenaRuntime;
  activeTelegraph: ActiveTelegraphRuntime | null;
  invulnRemaining: number;     // phase-transition guard
  entrySource: 'story' | 'exploration' | 'lab';
  rivalCrewId?: string;        // when this boss is a rival captain
  /** Snapshot for C1-1-clean cutscene exit restore. */
  preUltCamera?: {
    lockOnEnabled: boolean;
    lockedTargetId: string | null;
    cameraYaw: number;
    cameraPitch: number;
    cameraZoom: number;
  };
}
```

Store the overlay as `openWorldFight.bossEncounter` and mirror critical fields onto the boss `OpenWorldEnemy` / `Combatant` for rendering and AI. Logical mode `'boss_fight'` is derived when the overlay is present.

### 2.2 Invariants (must hold after every transition)

1. If `bossEncounter != null`, then exactly one of `openWorldFight` or `combat` is non-null, and `navalBattle` / `escapeState` are null (until post-victory Escape starts **after** boss teardown).
2. `phase === 'playing'` when the OW expression is active; `phase === 'combat'` when the TB expression is active.
3. Mid-fight `setCombatMode` / coordinator handoff **preserves** `BossEncounterRuntime` fields listed in §4.5 (HP, phaseIndex, stagger, ultimateMeter, telegraph/cooldown intent, arena, party resources).
4. Boarding → OW handoff remains blocked; bosses never run on ship-deck arenas in Cycle 3.
5. Pause freezes the fight; resume does not reset phase, stagger, or ultimate meter; input flush still runs (C1-1 F4).
6. Load/save never restores a half-live boss; voyage load clears exclusive blobs (C1-1 F2).
7. Ultimate cutscene is exclusive: while `ultimateCutsceneActive`, no other mode transition may start; on cutscene end, restore lock-on/camera/input per §2.10 and assert mode invariants.
8. Boss entry always enables Target Lock on the boss (toggleable off); see §2.6.

### 2.3 Canonical entry conditions

| Source | Trigger | Entry path | Payload must carry |
| --- | --- | --- | --- |
| Story arc | Beat with `phaseKind` in `{ captain_fight, first_loss, parallel_fights }` and `encounterId` resolving to a boss/commander encounter | `launchStoryBeatEncounter` → `startCombatEncounter` with boss overlay built from archetype | Story beat id, island id, party vitals, `entrySource: 'story'` |
| Island exploration | Interact / engage garrison or commander encounter inferred as boss (`createOpenWorldFightState` commander branch) | Existing OW/TB start with overlay attached | Encounter id, island control, `entrySource: 'exploration'` |
| Lab / variations | `spawnBossVariationTest` | Force OW + lock-on; attach overlay for selected archetype/style | `entrySource: 'lab'`; no story writeback on abort |

**On every boss entry (story, explore, lab):** set `lockOnEnabled = true`, `lockedTargetId = bossEnemyId`, snap camera to boss-framing distance (§2.6). Player may toggle lock off afterward.

**Disallowed entries:** while `escapeState`, `navalBattle`, open-sea `inCombat`, or `ultimateCutsceneActive` is active (finish or refuse). While sailing, lab path already disembarks; story/explore paths must force walk on solid terrain before arena snap.

### 2.4 Canonical exit conditions

| Exit | Condition | Destination | Must carry out |
| --- | --- | --- | --- |
| **Victory** | Boss HP ≤ 0 (and any required break-finish rule satisfied) | Clear fight blobs → story beat modal / rewards → optional Escape | XP/gold/bounty/loot, island-control shift, story outcome `won`, rival outcome hook pending if applicable |
| **Defeat** | Full party KO | Windward recovery (existing) or story-loss beat if authored | Story outcome `lost`; clear boss overlay; no Escape pursuit |
| **Flee** | Player flee control | Exploration near arena edge with step-back | HP/resources kept per C1-2 flee; story outcome `fled` or re-triggerable encounter; **no** Escape |
| **Lab abort** | Variation re-spawn or HUD cancel | Exploration | No story/rival writeback |
| **Post-victory Escape** | `evaluateEscapeTrigger({ afterBossVictory: true })` true | `phase: 'escape'` | Party HP into Escape units; island id; reason `post-boss-pursuit` |
| **Retry** | After defeat UI (story bosses) | Re-enter same `BossEncounterSpec` Phase 1 | Reset boss HP/phase/stagger/arena props; **keep** party HP policy from design (default: retain current HP, refill consumable charges optionally) |

### 2.5 Arena boundaries

Define `BossArenaRuntime` around the fight center (enemy spawn / lab boss position):

| Layer | Radius (Vane default) | Behavior |
| --- | --- | --- |
| **Soft tether** | 22 m | Outside: gentle inward camera bias + move-speed penalty (×0.55); HUD “Return to the arena” |
| **Hard ring** | 28 m | Invisible cylindrical wall / slide; cannot leave during encounter |
| **Boss leash** | Boss wanders ≤ 14 m from arena center | If kited past leash, boss gap-closes with a short untelegraphed stride (i-frames on boss only during stride ≤ 0.4s) |
| **Pushback** | On hard-ring contact | Apply outward-rejection velocity toward center; never teleport unless soft-lock > 2s outside (fail-safe snap) |

Lab and story share the same arena helper. Environmental phase shifts (see §3) may change floor VFX and hazard props **inside** the ring without moving the center.

### 2.6 Camera framing & default boss auto-lock

**Default on entry:** auto Target Lock the boss. Reuse existing store lock-on (`lockOnEnabled`, `lockedTargetId`, C1-2 Free Aim vs Target Lock). Boss encounters do **not** start in Free Aim.

| Control | Behavior during boss overlay |
| --- | --- |
| **Enter encounter** | `lockOnEnabled = true`; lock id = boss; camera lerps to boss framing within ≤ 0.45s |
| **Toggle lock off** (`R` on foot per C1-2) | Free Aim: orbit allowed; HUD shows “Lock: Off”; camera keeps boss-framing **distance**, not forced yaw |
| **Toggle lock on** / re-press | Snap lock back to boss if alive; if multiple enemies ever exist, boss is priority 0 in cycle list |
| **Q / E while locked** | Cycle targets (boss remains first); while unlocked, Q/E keep camera rotate (C1-2) |
| **Crew swap** | Preserve lock-on flag and target id; do not clear lock |
| **Ultimate cutscene end** | Restore `preUltCamera` snapshot, then re-assert lock on boss if still alive (§2.10) |

| Mode | Framing rule |
| --- | --- |
| **OW boss (locked)** | Camera distance = `clamp(baseZoom + bossScaleBonus, 10, 22)` where Titan `bossScaleBonus ≈ 4`. Pitch floor raised so Titan head stays on-screen. Look-at = midpoint of player and boss with lateral bias to player. |
| **OW boss (unlocked / Free Aim)** | Same distance budget; do not yank yaw every frame; allow full orbit; soft magnetic assist (±18°) only while a telegraph is in windup. |
| **Aerial (jump / flip / mid-air dash)** | Hold lock look-at; damp pitch changes; never flip camera upside-down; brief FOV punch ≤ 4° on flip peak, recover in 0.2s. |
| **TB boss** | Isometric height +2.5 over normal island arena; arena center = boss arena center, not player-only. Lock concept maps to `selectedTargetId = boss`. |
| **Phase transition** | Brief authored push-in (≤ 0.8s) + shake; do not steal control longer than that. |
| **Break window** | Subtle desaturation + tighter FOV/zoom for readability; still player-controllable. |
| **Ultimate cutscene** | Scripted cinematic cameras; live combat camera frozen until exit restore. |

### 2.7 Defeat / flee / retry / save-load rules

| Scenario | Rule |
| --- | --- |
| Defeat | Clear overlay; teleport recovery; story `lost` if `entrySource === 'story'`; toast; stay `playing`. Ultimate meter discarded with fight. |
| Flee | Allowed in exploration/lab; story captains may set `allowFlee: false` (default true for Cycle 3 except final arc duel if PM locks it). Write `fled`; encounter remains uncleared. Block flee while `ultimateCutsceneActive`. |
| Retry | Story defeat modal offers Retry → re-enter Phase 1 with same spec; Lab uses variation respawn. Reset ultimate meter to 0; re-enable auto-lock. |
| Save mid-boss | Not supported. Save captures voyage only. Load tears down fight (C1-1). |
| Pause | Allowed only when cutscene inactive; freezes sim; flushes input on resume. |

### 2.8 Dark Souls-style boss arena feel & cadence

Boss encounters deliberately **slow down** relative to trash open-world brawls. The fantasy is: read the tell, dodge through the active frames, punish the recovery. Trading hits with Vane should feel wrong; clean dodges and punish windows should feel right.

**Boss cadence (Vane Phase 1 baseline, Balanced feel):**

| Rule | Value | Intent |
| --- | --- | --- |
| Min time between telegraphs | ≥ recovery + 0.35s idle | Breathing room to reposition |
| Max chained telegraphs | 2 before forced idle ≥ 0.9s | Prevent endless pressure |
| Windup tells | Full ground decal + body anticipation (weapon raise / foot plant) for ≥ 70% of windup | Pattern learning |
| Active frames | Short (§3.3); damage only then | Dodge skill matters |
| Punish window | Entire recovery + 0.15s; boss turn rate slowed ×0.4 during recovery | Clear “your turn” |
| Hyper-armor | Boss ignores flinch from non-break hits during windup/active | No stun-lock cheese |
| Feel preset note | `anime_brawl` may shorten windups ≤ 15% in boss mode; never remove punish windows. `heavy_tactical` may lengthen windups. | Presets tune, not erase Souls cadence |

**Player dodge contract (boss overlay only; extends `computeDodgeProfile`):**

| Parameter | Normative value | Notes |
| --- | --- | --- |
| **I-frame window** | `0.28s` perfect core inside the existing dodge dash; total i-frames = `max(0.28, profile.iframeSeconds)` clamped to ≤ `0.42s` in boss mode | Perfect dodge = i-frames overlap telegraph **active** segment |
| **Dodge recovery** | `0.22s` after dash ends: move-speed ×0.45, no second ground dodge until recovery ends | Stops dodge-spam trading |
| **Dodge stamina cost** | `12` from `simWorld.staminaLive` (in addition to charge spend) | Cadence guardrail; stamina < cost → toast, no dodge |
| **Charge economy** | Keep speed-scaled charges; boss mode recharge ×1.15 slower than trash fights | Rewards patience |
| **Directional dodge** | Input stick/WASD at dodge press sets dash vector; locked-on default is away-from-boss if no direction | Souls-like |
| **Perfect dodge reward** | +5 stagger (§3.4), +8 Ultimate (§2.10), brief slow-mo ≤ 0.12s (player only) | Teach the pattern |
| **Failed dodge / hit** | Standard damage; cancel aerial flip; grant 0.35s hit-stun (player) | Mistakes hurt |
| **TB expression** | “Dodge” becomes Bonus Disengage or Reaction (style-gated later); for Cycle 3 TB, boss telegraphs use AoE placement the player steps out of on their movement, and perfect-dodge fantasy maps to ending turn outside the zone | Keep one fantasy across modes |

**Pattern-learning loop (design acceptance):** after two deaths, a player should name each Phase-1 tell (“ring slam”, “cone sweep”, “wave rim”) and know the punish is on recovery, not on windup.

**Prototype-validated onboarding & keybinding guardrail:** show a brief boss-entry toast teaching “one clean dodge — read ground telegraphs, punish recovery” so trash-fight dodge habits do not drain stamina into recovery lock. In production, dodge stays on **`U` / `Ctrl` / Gamepad B** (`input.ts` `dodgeJustPressed`); never bind `Shift` to dodge in production, because `Shift` is `sprint` (`input.ts`).

### 2.9 Player power & acrobatic mobility

Souls cadence must not make the player feel weak. Inside the boss overlay, the active fighter gains a **boss aerial kit** layered on existing jump/dodge:

| Move | Input (keyboard baseline) | Rules |
| --- | --- | --- |
| **Jump** | Space (existing) | Standard vertical impulse; enters `playerMode: 'jump'` |
| **Double jump** | Space while airborne, once per flight | Second impulse ×`0.85` of first (`jumpImpulse` baseline); resets only on ground / climb / land |
| **Mid-air dash** | Dodge (`U`/`Ctrl`/Gamepad B) while airborne | Consumes one dodge charge + `8` stamina; horizontal dash `dashDistance * 0.85`; i-frames `0.20s` (shorter than ground); grants brief hover (gravity ×`0.35` for `0.15s`), max 1 per flight |
| **Acrobatic flip** | Dodge + forward/back while grounded into jump, or double-jump + dodge within 0.1s | Cosmetic + gameplay: longer i-frame core `0.32s`, travel arc over low ring edges; landing recovery `0.28s` |

**Interaction with ground telegraphs:**

| Telegraph | Aerial rule |
| --- | --- |
| **ring** | If player Y > `boss.y + 1.35` at active resolve, ring ground slam **misses** (jumped clear). Landing inside ring during active still hits. |
| **wave** | Expanding rim is ground-plane only; airborne above `1.15` clears the band. Vertical slam variants (Phase 3 optional) may author `hitsAirborne: true`. |
| **cone** | Horizontal cleave hits airborne unless Y > `boss.y + 2.4` (high double-jump). Titan cone is a mid cleave, not a sky beam. |

**Air recovery & camera:**

1. After mid-air dash or flip, player keeps facing lock target if locked.  
2. No third air dodge; buffer inputs land after recovery.  
3. Camera: §2.6 aerial damping; never lose lock because of a flip.  
4. Hitting a hard arena wall mid-dash slides along the wall; does not cancel i-frames early.  
5. TB: aerial kit is OW-only. Turn-based uses movement range + optional vertical props (crates) already in arenas; do not simulate double jump in TB grid.

**Crew swap mid-air:** force land (cancel air state) then swap; refund no dodge charge; preserve Ultimate meter.

### 2.10 Ultimate Meter & auto-connect cutscene attack

**Ultimate Meter** is fight-local (0–100), shared for the active party during the boss overlay (one meter, not eight). It is **separate** from per-style class resources (Command Meter, Focus Edge, Heat, etc.). Burst (`I`) still spends class resources; Ultimate is a second climax button locked to **`KeyF`** (context-gated, plus a clickable HUD button for mouse/touch) so Burst and Ultimate do not collide.

**`KeyF` context-gate rule (mirrors C1-2's `KeyR` rule):** `KeyF` is already `interactJustPressed` (`src/game/input.ts`, `src/scene/OceanWorld.tsx`). During an active boss fight (`openWorldFight?.bossEncounter != null`) on foot when `ultimateReady && !activePanel`, `KeyF` triggers Ultimate and suppresses `triggerNearbyInteraction()`. Outside boss fights, while sailing, or when the Ultimate Meter is not full, `KeyF` retains its normal Interact behavior.

**Build sources (per event, once per resolve):**

| Source | Gain |
| --- | --- |
| Clean / perfect dodge of boss active frames | +8 |
| Landed basic hit | +3 |
| Landed signature / detonator payoff | +6 / +10 |
| Primer apply on boss | +4 |
| Stagger Break opened | +15 |
| Take boss hit | +0 (no pity from damage) |
| Phase transition | +0 (no free fill) |

Cap 100. Meter does not decay. Lab and story share the same rules. On flee/defeat/teardown, meter clears with the fight.

**Trigger (OW):** when `ultimateMeter >= 100` and not already in cutscene/phase invuln/player hit-stun, press Ultimate. Cancel any active charge with standard 50% resource refund first (reuse `cancelOpenWorldCharge`).

**Cutscene sequence (normative):**

1. Set `ultimateCutsceneActive = true`; snapshot `preUltCamera` + input scheme.  
2. Freeze boss AI timers, telegraph timers, DoT ticks, escape-unrelated world sim; keep party HP frozen.  
3. Player + boss gain invulnerability for the sequence duration.  
4. Play **character-custom** cinematic for the **active fighter’s fighting style** (§4.6): camera path, animation beats, SFX. Duration budget **2.8–4.2s**.  
5. Apply **guaranteed hit** once at the impact frame (~55% of cutscene duration): skip d20 miss; deal Ultimate damage = style table (§4.6) with Break multiplier if break active (Break continues if time remains).  
6. Add stagger per style table (usually +8 to +20) when not already in Break.  
7. Set `ultimateMeter = 0`, `ultimateReady = false`.  
8. **Exit cleanup (C1-1):** `ultimateCutsceneActive = false`; `inputController.flush()`; snap player XZ back to `preUltSnapshot` if the cinematic drifted; restore pre-cutscene boss phase invulnerability (not cutscene padding) and clear player cutscene invulnerability; restore `preUltCamera`; re-enable Target Lock on boss if alive; resume timers; assert exclusive-blob invariants; no held-key phantom attacks.

**TB expression:** Ultimate is an Action available only when meter ≥ 100. It auto-targets the boss, plays a short modal cinematic (same style clip, camera may be 2D/letterboxed), guaranteed hit, then returns to the same turn state machine with Action spent. Meter converts with handoff (§4.5).

**Guards:** cannot Ultimate during boss phase-transition invuln; cannot nest two cutscenes; cannot mode-toggle mid-cutscene; pause blocked until exit cleanup finishes.

---

## 3. Canonical Representative Boss Blueprint (Vane Titan)

### 3.1 Why Vane Titan is the blueprint

| Criterion | Vane Titan | Redwake Duelist | Marrow Bulwark |
| --- | --- | --- | --- |
| Stresses camera / large hitbox | **Best** (scale 1.48, Bastion climax) | Fast dual-saber, smaller | Mid scale, shield-forward |
| Telegraph readability | Slowest windups (`telegraphDuration` 1.85) | Fastest (1.45) — harder to validate readability first | Slow (2.05) but more static |
| Story weight | Commander Vane / Iron Sea-Gate / Bastion Shoal | Rival captain (destroy/recruit later) | Harbor levy opener |
| Phase fantasy room | Wall → Overdrive → Sea-Gate collapse | Tempo/blade storm | Barricade/tremor |
| Schema coverage | Needs ring + cone + wave across phases | Favors cone/wave mobility | Favors ring/wave control |

**Pick: `vane_titan` (Commander Vane — Iron-Coat Sea-Gate Titan)** as the single fully authored blueprint. Redwake and Marrow map onto the same schema in §3.6 without new content production in this cycle.

### 3.2 Multi-phase structure (Vane)

Use **three phases**. Thresholds are HP percentage of `maxHp` (archetype baseline 145; feel presets may scale damage, not thresholds).

| Phase | HP enter | Arena / environment | Attack pattern focus | Player read |
| --- | --- | --- | --- | --- |
| **1 — Iron Wall** | 100% → 70% | Dry pier plaza; soft blue aura | Primary **ring** Anchor Cleave; occasional **cone** sweep | Learn dodge timing; build stagger |
| **2 — Sea-Gate Overdrive** | ≤ 70% (upgrade from live 50% single flip) | Cracked plaza; gold/amber fissures; +hazard rings at 1/3 radius | Faster **cone** Citadel sweeps + **wave** shock bands; shout uses existing `phase2Shout` | Forced movement; primer windows |
| **3 — Citadel Collapse** | ≤ 35% | Falling chain/gate props (cosmetic + one safe-lane ring hazard); red-gold aura | Alternating ring/cone/wave script; enrage attack cadence ×1.25 | Break window is primary kill opener |

**Phase transition guardrails:**

1. On threshold cross: set `invulnRemaining = 1.2s` (OW) / `1 turn` (TB); cancel active telegraph without dealing damage.
2. Snap boss to arena center leash if outside soft tether.
3. Reset `attackCooldown` to phase intro delay (1.0s OW / skip one enemy turn TB).
4. Play phase shout + camera push-in; do **not** refill player resources.
5. Stagger gauge carries across phases (does not reset), but an active break window ends on transition.

### 3.3 Attack patterns & telegraph readability

Each boss attack authors a `TelegraphSpec`. Timing uses a three-segment clock:

| Segment | Meaning | Vane defaults (Balanced feel) |
| --- | --- | --- |
| **Windup** | Decal visible; no damage | Ring 1.10s / Cone 0.95s / Wave 1.25s (Phase 1). Divide by `feel.telegraphSpeedMult`. Phase 2 ×0.85; Phase 3 ×0.75. |
| **Active** | Damage frames / tick | Ring 0.20s single slam; Cone 0.25s sweep; Wave 0.35s as rim expands |
| **Recovery** | Boss vulnerable; limited move | 0.55–0.80s before next telegraph can arm |

**Geometry (normative — fix G4):**

| Style | Ground decal | Hit test | Counterplay |
| --- | --- | --- | --- |
| **ring** | Outer danger ring + interior fill that grows with windup progress (existing mesh) | Disk `dist ≤ radius` (ground); airborne clear if Y above ring-clear height (§2.9) | Perfect-dodge i-frames through; leave radius before active; or double-jump / flip over |
| **cone** | Sector fill + hotter progress wedge; **mesh arc must equal hit arc** (`2 * halfAngle`) | `dist ≤ radius` AND `abs(angleDelta) ≤ halfAngle` with `halfAngle = π * 0.34` (~61.2° half / ~122.4° full). Parameterize `BossTelegraphMesh` with `halfAngle` (`arc = 2 * halfAngle`) via one shared geometry helper so visuals and damage always match. High double-jump may clear (§2.9). | Sidestep out of sector; Riposte during recovery; mid-air dash laterally |
| **wave** | Outer rim band + expanding orange front | Annular: `inner = max(0, radius*progress - bandWidth)` … `outer = radius*progress` with `bandWidth ≈ 0.9`; safe **inside** the hollow until the front reaches you; airborne clears ground band | Step **in** toward boss; dash through with i-frames; or jump the rim |

**Color hierarchy (UI/VFX):**

| State | Color | Audio / UI |
| --- | --- | --- |
| Windup | Danger red `#ff3b30` (Phase 1) / aura color (Phase 2+) | `playBossTelegraph`; HUD attack name |
| Active | Hot orange `#ff8533` flash | Hit SFX on connect |
| Safe / recovery | Decal fades; no pulse | — |
| Break window | Teal/white flash on boss silhouette | Distinct “Break!” cue + HUD stagger bar empty→flash |

**Existing radius/duration seeds** from `BOSS_ARCHETYPES.vane_titan`: `telegraphRadius: 5.8`, `telegraphDuration: 1.85` (treat as Phase-1 ring windup+active budget before the split above is implemented).

**Authored Vane attack library & phase weights (prototype-validated):**
- `anchor_cleave` (`ring`, radius `5.8`, windup `1.10s`, active `0.20s`, recovery `0.70s`)
- `citadel_sweep` (`cone`, radius `7.2`, `halfAngle = Math.PI * 0.34`, windup `0.95s`, active `0.25s`, recovery `0.65s`)
- `shock_band` (`wave`, radius `12.0`, `bandWidth = 0.9`, windup `1.25s`, active `0.35s`, recovery `0.75s`)
- **Phase weights:** Phase 1 `3:1` (`anchor_cleave` : `citadel_sweep`); Phase 2 `3:2:1` (`citadel_sweep` : `shock_band` : `anchor_cleave`); Phase 3 strict alternating `ring → cone → wave` script. Phase 2+ multiplies telegraph radius by `1.2`; Phase 3 multiplies telegraph damage by `1.25`. Prototype feel finding: tune Phase 2/3 attack density via authored weights rather than speed multipliers alone.

### 3.4 Stagger / Break gauge

```ts
interface StaggerBreakRules {
  staggerMax: number;           // Vane: 100
  breakDurationSeconds: number; // OW: 3.5
  breakDurationTurns: number;   // TB: 1 (boss skips actions; party gets full round of bonus damage)
  breakDamageMultiplier: number; // 1.75 on boss during break
  phaseTransitionCancelsBreak: true;
  invulnBlocksStaggerBuild: true;
}
```

**Build sources (Vane):**

| Source | Stagger gain | Notes |
| --- | --- | --- |
| Basic weapon hit | +4 | Once per resolve |
| Signature non-primer | +6 | — |
| Primer apply (`primed` / `marked` / `burning` / `resonating`) | +8 | Per application; respects detonation lockout for detonators |
| Detonator payoff on primed/marked boss | +18 | Primary spike; still once per 4s / once per TB round |
| Perfect dodge through telegraph (i-frames during active) | +5 | Rewards telegraph reading |
| Riposte (Twin-Tide) during recovery | +12 | — |
| Keel Barricade / Brace absorb of boss hit | +4 to party shared gauge | Enabler contribution |
| Heavy hit during Break | No gauge build | Gauge locked at 0 until break ends, then resumes from 0 |

**Break window effects:**

- Boss action AI paused; active telegraph cancelled safely.
- Boss defense soft-shred: effective defense −4 during break (TB `getEffectiveDefense`; OW attack rolls).
- Damage multiplier `1.75` for party hits.
- Weak-point hint: Target Lock snaps to chest crest (visual only; no separate HP pool in Cycle 3).
- Ends early if phase threshold crossed.

**TB equivalent:** stagger is an integer gauge on `BossEncounterRuntime`. At max, boss becomes `broken` for `breakDurationTurns`. Party members act with the multiplier; boss skips its next turn(s).

### 3.5 Reusable TypeScript contract

```ts
export type BossArchetypeId = 'vane_titan' | 'redwake_duelist' | 'marrow_bulwark';
export type TelegraphStyleId = 'ring' | 'cone' | 'wave';

export interface TelegraphSpec {
  id: string;
  name: string;
  style: TelegraphStyleId;
  /** Base radius in world units (XZ). */
  radius: number;
  /** Cone half-angle in radians; ignored for ring/wave. */
  halfAngle?: number;
  /** Wave band thickness in world units. */
  bandWidth?: number;
  windupSeconds: number;
  activeSeconds: number;
  recoverySeconds: number;
  /** Multiplies damage dice on resolve. */
  damageMult: number;
  /** Optional status on hit. */
  applyStatus?: { id: string; durationSeconds: number };
  counterplayHint: string;
}

export interface BossPhaseSpec {
  index: number; // 1-based
  name: string;
  /** Enter when HP / maxHp <= this value (Phase 1 uses 1.0). */
  hpThreshold: number;
  shout?: string;
  moveSpeedMult: number;
  telegraphSpeedMult: number;
  arenaModifiers: {
    hazardIds: string[];
    floorTint?: string;
    propLayoutId?: string;
  };
  /** Weighted or scripted attack ids from the parent spec attack library. */
  attackPattern: Array<{ telegraphId: string; weight: number }>;
  invulnOnEnterSeconds: number;
}

export interface BossArenaSpec {
  softTetherRadius: number;
  hardRadius: number;
  bossLeashRadius: number;
  centerOffsetFromEncounter?: { x: number; z: number };
}

export interface StaggerBreakSpec {
  staggerMax: number;
  breakDurationSeconds: number;
  breakDurationTurns: number;
  breakDamageMultiplier: number;
  gains: {
    basicHit: number;
    signatureHit: number;
    primerApply: number;
    detonatorPayoff: number;
    perfectDodge: number;
    riposte: number;
    braceAbsorb: number;
  };
}

export interface BossCadenceSpec {
  minIdleBetweenTelegraphsSeconds: number;
  maxChainedTelegraphs: number;
  forcedIdleAfterChainSeconds: number;
  punishRecoveryTurnRateMult: number;
  hyperArmorDuringWindupAndActive: boolean;
}

export interface BossDodgeCadenceSpec {
  perfectIframeCoreSeconds: number;
  maxIframeSeconds: number;
  recoverySeconds: number;
  staminaCost: number;
  chargeRechargeMult: number; // >1 = slower recharge in boss mode
  perfectDodgeStagger: number;
  perfectDodgeUltimate: number;
}

export interface BossAerialKitSpec {
  doubleJumpEnabled: boolean;
  midAirDashEnabled: boolean;
  acrobaticFlipEnabled: boolean;
  ringClearHeight: number;
  waveClearHeight: number;
  coneHighClearHeight: number;
  midAirDashIframeSeconds: number;
  flipIframeSeconds: number;
}

export interface BossUltimateMeterSpec {
  max: 100;
  build: {
    perfectDodge: number;
    basicHit: number;
    signatureHit: number;
    detonatorPayoff: number;
    primerApply: number;
    breakOpened: number;
  };
  cutsceneDurationRangeSeconds: [number, number];
  inputBindingHint: 'F' | 'HoldI';
}

export interface BossEncounterSpec {
  id: BossArchetypeId;
  displayName: string;
  title: string;
  islandId: string;
  /** Baseline combat stats (seeded from BOSS_ARCHETYPES). */
  stats: {
    maxHp: number;
    defense: number;
    strength: number;
    speed: number;
    attackDice: string;
    attackRange: number;
  };
  presentation: {
    coatColor: string;
    accentColor: string;
    auraColor: string;
    bodyScale: number;
  };
  arena: BossArenaSpec;
  phases: BossPhaseSpec[]; // length >= 2; Vane uses 3
  telegraphs: TelegraphSpec[];
  stagger: StaggerBreakSpec;
  cadence: BossCadenceSpec;
  dodgeCadence: BossDodgeCadenceSpec;
  aerialKit: BossAerialKitSpec;
  ultimateMeter: BossUltimateMeterSpec;
  rewards: { xp: number; gold: number; bountyIncrease: number; lootTable: Array<{ itemId: string; qty: number }> };
  postFight: {
    storyEncounterIds: string[];
    triggersEscapeOnHostileIsland: boolean;
    rivalCrewId?: string; // enables destroy/recruit hook
    allowFlee: boolean;
  };
}
```

### 3.6 Mapping the other two archetypes onto the same schema

Do **not** author full new attack content in this cycle. Map existing `BOSS_ARCHETYPES` fields:

| Field | Redwake Duelist | Marrow Bulwark |
| --- | --- | --- |
| Phases | 1: Twin Ember Cross (cone-weighted); 2 at 50% Cinder Vortex (wave + cone); optional Phase 3 later at 30% | 1: Iron Bulwark Slam (ring); 2: Harbor Chain Tremor (wave); optional Phase 3 barricade rain |
| Arena | Slightly smaller hard radius (24) for duel readability | Larger soft tether (24) / hard (30); more ring hazards |
| Stagger | Lower `staggerMax` (85); higher detonator gains; shorter break (3.0s) — rewards parry/riposte | Higher `staggerMax` (120); BraceAbsorb gains ↑; longer break (4.0s) |
| Cadence | Faster tells but still ≥ punish recovery; max chain 3 with forced idle | Slower tells; max chain 2; longer forced idle |
| Telegraphs | Prefer cone half-angle tighter; faster windups from `telegraphDuration: 1.45` | Prefer ring/wave; `telegraphDuration: 2.05` |
| Aerial / Ultimate | Same aerial kit + shared Ultimate Meter pipeline; style cutscenes from active fighter | Same |
| Post-fight | `rivalCrewId: 'crimson-wake'` (or live rival id) → destroy/recruit hook | Island levy / control shift; usually Escape on non-allied Windward departure paths |
| Presentation | Existing coat/accent/aura + Duelist mesh branch | Existing + Bulwark mesh branch |

Shared runtime code paths: one `BossEncounterRuntime`, one telegraph resolver, one stagger system, one arena helper. Archetype differences stay data-driven.

---

## 4. Crew-Class & Dual-Mode Parity (All 8 C1-2 Styles)

Grounded in `docs/product/specs/crew-class-fighting-styles.md` and kits shipped in `0fc331a`.

### 4.1 Role matrix during the Vane fight

| Fighting style | OW job on Vane | TB job on Vane | Boss-specific high impact |
| --- | --- | --- | --- |
| **Gale Oathblade** | Mid-range Orders keep squad alive through Phase 2 waves; Burst for break-window AoE | Action strike / Bonus Order; Amplify during break | Command Meter Burst inside break for crew-wide payoff |
| **Twin-Tide Bladesman** | Melee duelist on Titan legs/hips; Riposte after cone recovery | Reaction Riposte; Rising Slash / Twin Eclipse detonator | Highest stagger from Riposte + detonator spikes |
| **Weather Mage** | Squall zones near arena hazards; Foresight Step out of rings | Tempest zones as soft arena control; Barometer spends for relocate | Primer (`primed`) → team detonators; zones punish Vane’s leash center |
| **Hearth Striker** | Heat kicks into armor; Banquet on break | Ember Kick primer (`burning`); meal sustain between phases | Burning primer feeds stagger; Hot Burst during break |
| **Keel Bulwark** | Face telegraphs; Brace; drop Barricade as cover island | Bonus Brace; Hull Breaker armor pressure; Barricade cover points | BraceAbsorb builds shared stagger; Barricade enables Marksman height/cover |
| **Tide Mender** | Triage after wave chips; Nerve Pinch during recovery | Bonus Triage; Field Surgery between phases | Keeps party alive for Phase 3; cleanse burning from hazards |
| **Crow’s Nest Marksman** | Free Aim around fissure hazards; Lock on crest weak-point during break | Mark → Pinpoint → Gilded Execution | Mark is primary ranged primer; Execution during break ≈ nuke |
| **Shanty Weaver** | Discordant Wave cone primer; Shanty after heavy telegraphs | Inspiration Amplify; Crescendo on break | Beat Track Amplify multiplies break-window damage |

### 4.2 Primer → detonator against the boss

Canonical Vane chains (same lockout rules as C1-2: 4.0s OW / once per TB round; player-priority detonator window 2.5s):

1. **Weather Mage Squall (`primed`) → Twin-Tide Eclipse** — stagger spike + stun extend on recovery.  
2. **Crow’s Nest Mark → Gilded Execution or Twin-Tide detonator** — break-window preferred.  
3. **Shanty Discordant Wave (`primed`) → any Detonator** — amp via Beat Track.  
4. **Hearth Ember (`burning`) → Shanty / Gale Burst** — DoT + amplify during Overdrive.  
5. **Keel Barricade → Marksman charged shot** — safe Free Aim lane.

Armor-shred payoff: during **Break**, treat defense shred (−4) as the Cycle 3 “armor break” without a separate armor layer. Future cycles may add a true armor channel; do not build it here.

### 4.3 Free Aim vs Target Lock on a large boss

Boss fights **start locked** (§2.6). Free Aim is an opt-out for hazard aim and reposition awareness.

| Mode | Boss behavior |
| --- | --- |
| **Target Lock (default)** | Lock id = boss enemy id. Melee lunges allowed (C1-2). During break, optional weak-point socket at chest crest for Marksman/Mage aim assist (same hurtbox HP). Aerial kit keeps facing the boss. |
| **Free Aim (toggled off)** | Required to place Weather Mage AoE on hazards or aim past pillar props in Phase 3. Melee does **not** auto-lunge (C1-2). Cone/beam tests use large boss capsule: approximate radius `0.9 * bodyScale` so Titan is easier to clip than trash mobs. Soft magnetic assist during telegraph windup only. |

### 4.4 Melee reach / strike shapes vs large hitboxes

Use C1-2 §3.6 geometry unchanged, with one boss rule:

- Hit test distance may use boss **hurtbox radius** (`≈ 0.85` Titan / `0.70` Duelist / `0.80` Bulwark) added to reach, so wide arcs reliably connect on a fat silhouette without extending reach against normal enemies.
- Narrow cone thrusts (Keel Halberd, Twin Eclipse) still need facing; they are the tools for “stab the crest” fantasy during break.
- Hull Breaker / Banquet `aoePulse` should always hit Vane if the caster is within pulse radius of the hurtbox edge.

### 4.5 Mid-fight `modeHandoff.ts` invariants (boss-specific)

Extend the C1-2 / C1-1 handoff envelope. When either fight blob has `bossEncounter`:

| Field | OW → TB | TB → OW |
| --- | --- | --- |
| Boss HP / maxHp | Preserve on enemy combatant | Preserve |
| `phaseIndex` / `bossPhase` | Preserve (map 3 phases onto Combatant + overlay) | Preserve |
| `staggerGauge` / break remaining | Seconds → turns via `MODE_HANDOFF_SECONDS_PER_TURN` (4.0) | Inverse |
| **`ultimateMeter` / `ultimateReady`** | Preserve 0–100 integer; refuse handoff if `ultimateCutsceneActive` | Preserve; cutscene never starts mid-convert |
| Active telegraph | Cancel safely (no damage); store `telegraphIntent` cooldown so boss does not instantly re-cast | Restore cooldown intent; `telegraphTimer = 0` |
| Arena center / radii | Copy into `combat.arenaCenter` + overlay | Restore overlay arena |
| Party HP, stamina, class resources, statuses, cooldowns, marks, taunt, riposte, zones | Existing `modeHandoff` rules | Existing |
| Lock-on preference | Persist `lockOnEnabled` + boss target id into TB `selectedTargetId` when locked | Restore lock flag; if was locked, re-lock boss |
| Aerial state | Force land / clear double-jump & mid-air dash flags before convert | Start grounded |
| Initiative | Fresh roll OW→TB (accepted) | N/A |
| Dodge charges | Refill policy stays as today unless PM tightens later | — |
| `isBoss`, `bossArchetype`, aura colors | **Must** write onto `Combatant` (new optional fields) | **Must** restore onto `OpenWorldEnemy` |

**Hard fail:** a round-trip OW→TB→OW that drops `isBoss`, resets `phaseIndex` / stagger, or zeroes a non-zero `ultimateMeter` without an Ultimate spend is a release blocker for boss mode.

Ship-deck boarding remains non-boss and still refuses OW handoff.

### 4.6 Character-custom Ultimate cutscenes (all 8 styles)

One party Ultimate Meter; the **active fighter’s fighting style** chooses the cutscene and damage profile. Clips are short, readable, and must end with the fighter back at a legal arena position (snap to pre-ult XZ if the cinematic drifted).

| Fighting style | Cutscene fantasy (OW / TB same identity) | Guaranteed damage seed | Extra effect |
| --- | --- | --- | --- |
| **Gale Oathblade** | Crew forms a wind-cross; captain oath-smite from above | `4d8+8` | Allies in 8 m gain `bolstered` 4s / 1 turn; +12 stagger |
| **Twin-Tide Bladesman** | Dual-saber orbit → crest thrust | `5d8+6` | Apply `bleeding`; +20 stagger if during Break |
| **Weather Mage** | Sky opens; lightning pillar on boss | `4d6+10` (`powerMastery`) | Apply `primed`; small storm zone 3s |
| **Hearth Striker** | Flip-kick banquet slam | `4d8+7` | Apply `burning`; self Heat +20 |
| **Keel Bulwark** | Barricade catapult / hull-breaker shoulder | `3d10+8` | Defense shred −4 for 5s / 1 turn; +15 stagger |
| **Tide Mender** | Surgical flash-step; pressure-point cascade | `3d6+6` | Party heal 14 split; cleanse one DoT on all |
| **Crow’s Nest Marksman** | Crow’s-nest freeze-frame; gilded piercer | `5d8+5` auto-crit presentation | Apply `marked`; +10 Ultimate is already spent (no refund) |
| **Shanty Weaver** | Crescendo stage lights; sonic chorus | `3d8+6` | All allies `resonating` + `bolstered` 4s / 1 turn; +8 stagger |

**Presentation rules:** letterbox optional; hide non-essential HUD; keep a skip affordance **off** for Cycle 3 story bosses (lab may allow skip). Damage numbers pop on impact frame. After exit cleanup, HUD Ultimate bar reads empty and lock-on is restored.

---

## 5. Post-Fight Handoffs

### 5.1 Story beat modals

On victory with `entrySource === 'story'`:

1. Teardown boss overlay + fight blobs (coordinator cleanup).  
2. `applyStoryCombatOutcome(encounterId, 'won')` (existing rivalry + beat advance).  
3. If a beat becomes `available` / completion opens a modal, set `activeStoryBeatModalId` as today.  
4. Do **not** open Escape underneath a blocking modal; sequence **modal confirm → then Escape evaluation** when both apply.

On defeat: story outcome `lost`; optional retry modal; no Escape.

### 5.2 Bounty, loot, island control

Reuse existing OW/TB victory aggregation:

- Sum boss `xpReward` / `goldDrop` / `bountyIncrease` / `lootTable` (archetype seeds already set).  
- `progressQuestObjective('combat', encounterId)`.  
- `changeIslandControl` when `encounter.victoryControlShift` is set.  
- Toast + `soundFx.playVictory()`.

### 5.3 Rival-outcome hook (future-proof, not full rival system)

When `BossEncounterSpec.postFight.rivalCrewId` is set (Redwake path; Vane may omit):

```ts
type RivalBossResolution = 'destroy' | 'recruit' | 'deferred';

interface RivalBossOutcomeEvent {
  rivalCrewId: string;
  bossArchetypeId: BossArchetypeId;
  encounterId: string;
  resolution: RivalBossResolution;
  /** Populated when player chooses in a later cycle’s UI. */
  chosenAt?: number;
}
```

**Cycle 3 behavior:** after victory, if `rivalCrewId` present, emit/store `resolution: 'deferred'` and keep rivalry memory via `applyStoryCombatOutcome`. Do **not** build recruit roster UI or destroy world-state cascades here. UI may show a disabled “Decide fate (coming later)” affordance or skip straight to rewards.

**Contract only:** a future cycle replaces `deferred` with a modal that sets `destroy` | `recruit` and then mutates crew/rivalry tables.

### 5.4 Escape the Island

Fits C1-1: `OpenWorldCombat | TurnBasedCombat → Escape` on `afterBossVictory`.

Normative rule (matches `evaluateEscapeTrigger`):

- If island is **not allied** OR Navy is in sight → `shouldTrigger` with reason `post-boss-pursuit`.  
- Allied + clear Navy → no Escape; remain in exploration for feast/resolution beats.  
- Lab victories (`entrySource === 'lab'`) **skip** Escape unless a debug flag forces it.

Coordinator must: clear boss overlay → assert exclusive blobs → `startIslandEscape` with party HP snapshot → flush input.

---

## 6. Prototype Slice Recommendation & Implementation Plan

### 6.1 Proto recommendation (re-evaluated): **Yes**

Jah’s addendum raises the feel surface area: Souls dodge cadence, aerial mobility, default auto-lock toggle, telegraph readability, and Ultimate cutscene **return-to-battle** cleanup. Those are control and camera problems. Unit tests can lock geometry math; they cannot prove the fight feels deliberate and badass. Verdict remains **Yes**, with a tighter Proto charter than the pre-addendum draft.

**Tight slice scope (`Jah-Piece Proto`):**

| In scope | Out of scope |
| --- | --- |
| 1 hard-ring arena (flat plaza) + soft tether HUD | Story modal / Escape / rival UI |
| Vane Titan mesh + Phase 1 script (Phase 2 optional; Phase 3 stub OK) | Redwake/Marrow full patterns |
| ring + cone + wave with **matched** mesh/hit tests + punish recovery | Full 8-style kit rebalance |
| Dodge i-frame / recovery / stamina cadence (§2.8) | Production `store` / save-load |
| Double jump, mid-air dash, acrobatic flip vs ring/wave clears (§2.9) | Full TB boss AI |
| **Auto-lock on entry**, toggle off/on snap-back, Titan framing (§2.6) | Naval / boarding |
| Ultimate Meter fill + **one** sample cutscene (e.g. Twin-Tide or Gale) with leak-free return (restore lock, camera, input) | All 8 ultimate cinematics (one proves the pipeline) |
| Stagger bar + break window (keep from prior scope) | Mid-fight OW↔TB handoff (can stub; production owns §4.5) |

**Pass / fail feel criteria:**

1. A new player can **perfect-dodge** all three telegraph styles at least once after one death, and can name the punish window.  
2. Cone decal edges match damage edges within ~5°.  
3. Wave is survivable by stepping inward **or** jumping/dashing over the rim; standing still on the rim fails.  
4. Double jump / mid-air dash / flip feel responsive; camera stays stable and lock (if on) survives flips.  
5. Encounter starts **auto-locked**; toggle off enables Free Aim; toggle on snaps back to boss cleanly.  
6. Camera keeps Titan torso + player on-screen at soft tether edge without nausea-zoom.  
7. Ultimate at 100% plays the sample cutscene, deals guaranteed damage, then returns to live battle with lock-on restored, no stuck invuln, no held-key phantom attack, no frozen boss AI.  
8. Dodge spam feels worse than patterned dodges (recovery + stamina gate noticeable).

If the Proto fails criteria 1–3 or 7, fix those specs before AI Studio production work.

#### 6.1.1 Prototype Validation & Feel Findings (PR #11)

The standalone Three.js prototype in `prototypes/c1-5-boss-encounter-mode/` (merged in PR #11; pinned playable SHA `53c5f0d1358980a25e9c3937496fa8e476f05e38`) passed all 80 checks in `node prototypes/c1-5-boss-encounter-mode/verify.mjs` and headless Chromium render checks.

- **What worked:**
  - Ring, cone, and annular wave read as three distinct ground languages once windup fill and active flash were separated.
  - Boss recovery turn-rate slowdown (`×0.4`) made the punish window obvious without needing a modal or popup.
  - Auto-lock framing kept Titan torso and player readable; Free Aim snap-back eliminated “lost the boss” camera friction.
  - Vertical clearances on `ring` (`> boss.y + 1.35`) and `wave` (`> 1.15`) gave the aerial kit a concrete combat job.
  - Cutscene exit cleanup (meter reset to 0, lock restore, `preUltSnapshot` invuln restore, input flush, timer unpause) proved clean across all 8 style profiles.
- **What felt rough & locked production adjustments:**
  - Cone `halfAngle` (`Math.PI * 0.34`, ~61.2° half) must drive both `BossTelegraphMesh` (`arc = 2 * halfAngle`) and hit detection from one shared helper.
  - Annular wave (safe hollow) is mandatory in production; the current `dist <= radius * 1.15` solid disk is a feel regression.
  - Ultimate is locked to context-gated `KeyF` (plus HUD button), leaving `I` for Burst and `U`/`Ctrl` for dodge (do not port the prototype's `Shift` dodge).
  - Show a brief boss-entry onboarding toast (“one clean dodge — punish recovery”) so trash-fight dodge spam does not drain stamina.
  - Strip prototype-only debug tools (`T` / “Fill Ult” button and the 8-style Ultimate selector dropdown) from production HUD; Ultimate style always resolves from the active fighter's `resolveFightingStyle()`.

### 6.2 Dependency-ordered implementation plan

| Phase | Work | Acceptance invariants |
| --- | --- | --- |
| **P0 — Spec lock** | This document reviewed by Jah | AppPhase decision accepted; Vane blueprint accepted; Proto Yes + slice confirmed |
| **P1 — Proto slice** | Arena + Vane + telegraphs + dodge cadence + aerial kit + auto-lock camera + one Ultimate cutscene return | Feel criteria 1–8 |
| **P2 — Data & types** | `BossEncounterSpec` (+ cadence/aerial/ultimate); extend fight overlay / Combatant | Vane loads from schema; Redwake/Marrow mapped stubs compile |
| **P3 — OW runtime** | Arena; 3-phase script; invuln; telegraph segments; stagger; Souls cadence; aerial; Ultimate pipeline for all 8 style clips | G1/G3–G6/G13–G16 addressed in OW |
| **P4 — Handoff** | Extend `modeHandoff.ts` + TB fields; preserve overlay including ultimate meter + lock preference | Round-trip preserves HP/phase/stagger/ultimate; G2 closed |
| **P5 — TB expression** | Boss telegraph placement; break turns; Ultimate as Action; camera height | Dual-mode parity checklist green |
| **P6 — Post-fight** | Story modal sequencing; Escape after modal; deferred rival hook | §5 flows; lab skips Escape |
| **P7 — Verification** | Unit tests (telegraph geometry, stagger, ultimate cleanup, handoff) + smoke arc | `tsc --noEmit`; rules tests extended; Bastion story smoke |

**Dependency order:** P0 → P1 → P2 → P3 → P4 → P5 → P6 → P7. P5 may start in parallel with P6 only after P4 is green.

### 6.3 Google AI Studio prompt

The final, ready-to-paste implementation prompt lives at [`docs/product/prompts/boss-encounter-mode-aistudio.md`](../prompts/boss-encounter-mode-aistudio.md). It is self-contained and encodes the `BossEncounterRuntime` overlay (no new `AppPhase`), Vane Titan 3-phase blueprint plus mapped Redwake/Marrow stubs, shared telegraph geometry (fixing cone parity and annular wave dead code), Souls dodge cadence, boss aerial kit, default auto-lock camera framing, stagger/break, party Ultimate Meter with 8 style cutscenes and leak-free exit cleanup, `modeHandoff.ts` boss preservation, TB boss expression, post-fight story/Escape/deferred-rival handoffs, and the full verification checklist. It also locks the PM calls from prototype and `main` audit: context-gated `KeyF` Ultimate, `U`/`Ctrl` dodge, `enemy-navy-commander` → `vane_titan` archetype fix, `entrySource: 'lab'` Escape skip, and stripping prototype-only debug UI. If this spec and the prompt ever disagree, update both in the same PR.

---

## Appendix A — File map (audit touchpoints)

| Path | Boss-relevant role |
| --- | --- |
| `src/game/variations.ts` | `BOSS_ARCHETYPES`, `TelegraphStyleId`, feel presets |
| `src/game/openWorldCombat.ts` | `OpenWorldEnemy` boss fields, `createBossTestFightState`, `isPositionInsideBossTelegraph` |
| `src/game/combatEngine.ts` | TB `Combatant` / AI (no boss fields yet) |
| `src/game/modeHandoff.ts` | OW↔TB converter; currently drops boss fields |
| `src/game/store.ts` | Variation setters, `spawnBossVariationTest`, victory Escape chain, flee |
| `src/game/storyEngine.ts` | Beat kinds, `applyStoryCombatOutcome`, rivalry memory |
| `src/game/escapeEngine.ts` | `evaluateEscapeTrigger` + `post-boss-pursuit` |
| `src/game/simState.ts` | Camera yaw/pitch/zoom, player pose, jump/dodge dash timers, stamina |
| `src/game/input.ts` | Held keys / edges; must flush on Ultimate exit and mode changes |
| `src/scene/OceanWorld.tsx` | OW tick phase-2, telegraph arm/resolve, cameras, locomotion, `OpenWorldFightLayer` |
| `src/scene/ProceduralModels.tsx` | `BossCharacterMesh`, `BossTelegraphMesh` |
| `src/components/GameHud.tsx` | Boss HP/phase UI, variations bar; future Ultimate + stagger bars |
| `docs/product/specs/mode-transition-contract.md` | Coordinator + logical `boss_fight` |
| `docs/product/specs/crew-class-fighting-styles.md` | Kits, aim, melee, handoffs |

## Appendix B — Relationship to sibling cycles

| Cycle | Relationship |
| --- | --- |
| C1-1 Mode transition | Boss stays logical subtype; this spec fills arena/lifecycle/payload boss fields |
| C1-2 Fighting styles / `0fc331a` | Kits are the verbs inside the boss fight; handoff must not regress |
| C1-3 Crew swap | Swap remains valid mid-boss; do not reset boss overlay on swap |
| C1-4 Canonical naval | Orthogonal; bosses are island encounters |
| Future rival cycle | Consumes `RivalBossOutcomeEvent` destroy/recruit |

## Appendix C — Decision log

| Decision | Choice | Why |
| --- | --- | --- |
| New `AppPhase`? | **No** | C1-1 logical mode + combat overlay is enough; avoids exclusive-blob explosion |
| Canonical boss | **Vane Titan** | Largest read, slowest telegraphs, story climax, best Proto stress |
| Phase count | **3** (upgrade from live 2) | Room for arena shifts + collapse fantasy without new archetypes |
| Boss cadence | **Souls-like deliberate** | Pattern learning over hit-trading; punish on recovery |
| Lock-on | **Auto-on at entry, toggleable** | Readable Titan framing; Free Aim still available for hazards |
| Aerial kit | **Double jump + mid-air dash + flip** | Keep player fantasy badass without breaking ground telegraph grammar |
| Ultimate | **Fight-local meter + style cutscenes** | Separate from class Burst; C1-1-clean enter/exit |
| Proto? | **Yes** (re-evaluated) | Cadence + aerial + auto-lock + telegraphs + Ultimate return are feel-critical |
| Rival system | **Deferred hook only** | Future-proof type; no overbuild |

---

_End of C1-5 depth specification._

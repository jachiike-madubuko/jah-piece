# C1-3: Crew Swap and Active-Fighter Control Feel

**Cycle:** Cycle 4 (`C1-3`)  
**Issue:** [#12](https://github.com/jachiike-madubuko/jah-piece/issues/12)  
**Owner:** Jah-Piece Researcher  
**Scope:** Control scheme and handoff behavior only. No new abilities. No production `src/` changes.  
**Audit baseline:** `main` at `25d1668` (`feat(mode): implement centralized mode-transition coordinator and PvP arena`). Cross-refs: `C1-2` kits (`crew-class-fighting-styles.md`), `C1-5` boss lock-on / aerial / Ultimate (`boss-encounter-mode.md`), `C1-1` mode contract.  
**Status:** Brief depth spec for Jah review. Next: `Jah-Piece Proto` slice (required), then PM `docs/product/prompts/crew-swap-control-aistudio.md`.  
**Proto:** **Required** at `prototypes/c1-3-crew-swap-control/` with a pinned hosted playable link.

### Locked decisions (executive)

| Topic | Decision |
| --- | --- |
| Input model | Direct Active Squad `[1]`–`[4]` + cycle + hold-radial for bench when crew > 4 |
| Camera | Blend ≤ 150 ms if swap distance < 6 m; hard cut if ≥ 6 m or KO |
| Lock-on | Preserve across swap (C1-5 compatible); Free Aim keeps yaw continuity |
| Cooldown | 0.75 s global; KO bypass; manual swap no longer full-refills dodge |
| Tag-in | Style-mapped existing K/L verbs only; exploration / KO / TB = no tag |
| TB | Focus/pan only; never steals initiative |
| Proto | Required before AI Studio prompt |

---

## 1. Baseline Audit of Current Swap

### 1.1 What exists today (verified)

| Area | Evidence | Behavior |
| --- | --- | --- |
| Keyboard slots | `input.ts` `swapCrewIndexJustPressed` | `Digit1`–`Digit4` → indices `0`–`3`. First matching digit wins; no cycle, no radial, no Digit5+. |
| Touch hook surface | `input.triggerAction('Digit1'..'Digit4')` | API exists; mobile combat HUD does **not** call it. Squad strip uses click → `setActiveCrewMember` only. |
| Gamepad | `input.sampleAndConsume` | Stick move, sprint (LB/RT), jump/dodge/attack. **Zero** D-pad / face / shoulder mapping for crew swap. |
| Active id | `store.activeCrewId` | Canonical controlled fighter. `getActiveCrewMember` falls back to captain / first crew. |
| Sim companions | `simState.companions` | Non-active recruited crew as 3D puppets (`roam` / `gather` / `combat` / `deck` / `ko` / split / returning). |
| Instant swap | `store.setActiveCrewMember` | On foot: teleport `playerPos`/`yaw` to chosen companion; park previous at old pos with `behavior: combat\|roam\|ko`. In fight: cancel charge (`crew swap`), ensure class resource, **rebuild dodge charges** from new speed. Toast + jump SFX. |
| Input path | `OceanWorld` WorldSimulationController | Runs only when `phase === 'playing'` and `!activePanel`. Filters `db.crew` by `recruited`, indexes `[1]`–`[4]`. |
| HUD strip | `GameHud` `live-squad-strip` | Shows **first 4** recruited only (`slice(0, 4)`). Click swaps; KO slots disabled. |
| KO handoff | `store` OW step after enemy damage | If active HP ≤ 0, pick first other recruited with HP > 0, same position swap as manual, fallen → `behavior: 'ko'`, refill dodge, toast. Whole squad down → defeat. |
| Companion AI | `OceanWorld` combat branch + `resolveOpenWorldAllyAction` | Band from kit `engagementBand` (long 10 m / mid 6.5 / melee 2.35) + kite floors; prefer `lockedTargetId`; style comboRole heals/primers/detonators; 2.5 s player-priority detonation window. |
| Camera | `OceanWorld` §7 | Continuous damped third-person on `playerPos`. Soft cut if desired distance > 38 m (TB/naval). **No swap-aware blend budget.** |
| Lock-on | store + OW layer | Swap does **not** clear `lockOnEnabled` / `lockedTargetId` (compatible with C1-5 “preserve lock”). |
| Mode handoff | `modeHandoff.ts` | OW↔TB preserves party HP/pos/resources; TB→OW picks `nextActiveCrewId` from acting party unit if alive. Ship-deck boarding refuses OW convert. |
| Turn-based | `combatEngine.ts` + `phase: 'combat'` | Initiative owns the actor. `[1]`–`[4]` **never sampled** in combat phase (early return before swap block). |

### 1.2 Concrete gaps / bugs

| Sev | ID | Gap | Evidence |
| --- | --- | --- | --- |
| **S0** | G1 | No swap cooldown / debounce → spam-swap camera thrash and dodge refill abuse | `setActiveCrewMember` sets `dodgeCharges` to `min(max, max(1, max))` on every fight swap; no CD field anywhere |
| **S0** | G2 | No gamepad swap; touch not wired through `triggerAction` | Gamepad block maps move/sprint/jump/dodge/attack only; strip uses click |
| **S1** | G3 | Party > 4 unreachable in combat hotkeys | `OceanWorld` indexes recruited array; HUD `slice(0, 4)` |
| **S1** | G4 | Velocity / mid-dodge carryover onto inbound fighter | `setActiveCrewMember` never clears `playerVel` / knockback / `dodgeDashTimer` (unlike several encounter starts) |
| **S1** | G5 | No swap distance cut vs blend policy | Camera always damps to `playerPos`; only TB/naval uses >38 m hard snap |
| **S1** | G6 | Left fighter idle beat too long; no stance pulse | Parked companion always `attackCooldown: 1.1` |
| **S1** | G7 | No swap-in tag attack | Swap path: position + dodge profile + toast only |
| **S2** | G8 | No Ultimate / mid-air guards | C1-5 requires cutscene block + force-land; live code has neither |
| **S2** | G9 | Escape / naval / title ignore slots; Escape nested policy missing | Swap block sits after `phase !== 'playing'` early return |
| **S2** | G10 | TB cannot focus a party slot | Combat phase never reads `swapCrewIndexJustPressed` |
| **S3** | G11 | Sailing identity swap under-specified | `isSailing` branch only `delete companions[member.id]` |

**Audit thesis:** Instant `[1]`–`[4]` position hop + KO auto-handoff already exist and are tested (`rules.test.ts`), but the feel contract (device parity, camera, cooldown, AI stance, tag-in, mode guards, >4 bench) is missing. C1-3 specifies that contract without inventing kit verbs.

---

## 2. Input Mapping (Keyboard, Touch, Gamepad)

### 2.1 Decision: Active Squad direct slots + cycle + bench radial

**Lock:** Keep **direct slot keys** for an **Active Squad of up to 4**. Add a **cycle** control for one-handed / controller flow. When recruited living crew **> 4**, use a **hold-to-radial bench** so all eight C1-2 styles stay reachable without adding Digit5–8 combat clutter.

| Concept | Rule |
| --- | --- |
| **Active Squad** | Ordered list of up to 4 living recruited members. Default = first 4 by roster order; player may pin slots in Management (future UI; proto uses fixed 4). |
| **Bench** | Recruited living members beyond Active Squad. Enter fight only via radial promote (swaps into a chosen Active Squad slot) or KO backfill. |
| **Direct vs cycle vs radial** | Direct for muscle memory; cycle for accessibility; radial only for bench / >4. **No** exclusive-cycle scheme. |

### 2.2 Binding table

| Action | Keyboard | Touch | Gamepad |
| --- | --- | --- | --- |
| Swap to Active Squad slot 1–4 | `[1]` `[2]` `[3]` `[4]` | Squad strip tap (slots 1–4); also `triggerAction('DigitN')` from virtual keys | D-pad ↑/→/↓/← → slots 1–4 **or** face-button chord with LB held (proto: D-pad primary) |
| Cycle next / prev living Active Squad | `Tab` / `Shift+Tab` | Strip “⟲ / ⟳” buttons | RB / LB (shoulders) |
| Open bench radial (>4 only) | Hold `Tab` ≥ 200 ms | Hold squad strip overflow chip | Hold `View/Back` ≥ 200 ms |
| Promote bench → slot | Radial release on wedge; replaces that slot’s occupant (old goes to bench) | Same | Right-stick aim + A/Cross confirm |
| Cancel radial | Release outside wedges / `Esc` | Tap outside | B/Circle |
| Blocked toast | Soft click + toast | Haptic (if any) + toast | Soft rumble + toast |

**Edge rules**

1. Pressing the slot of the **already-active** fighter is a no-op (no cooldown spend).  
2. KO / unrecruited / empty slots ignore input.  
3. Only one swap edge per frame; Digit priority remains 1→4 if multiple pressed.  
4. `input.flushForTransition` clears pending swap edges on mode change (C1-1).  
5. Escape nested OW arenas inherit the same bindings; Escape overview camera (non-fight) ignores swap.

### 2.3 Normative input snapshot additions (for implementation / proto)

Keep `swapCrewIndexJustPressed: number | null` for slots 0–3. Add (names indicative):

| Field | Meaning |
| --- | --- |
| `cycleCrewNextJustPressed` / `Prev` | Tab / shoulder edges |
| `benchRadialHeld` | Hold ≥ 200 ms true |
| `benchRadialConfirmSlot` | 0–3 when promoting into that Active Squad slot |
| `benchRadialSelectedCrewId` | Bench member under cursor / stick |

Proto may encode these as local input state; production folds into `InputSnapshot` without breaking J/K/L/I.

---

## 3. Camera Behavior on Swap

### 3.1 Cut vs quick damped blend

| Condition | Camera rule | Budget |
| --- | --- | --- |
| Horizontal distance from old → new `playerPos` **< 6.0 m** | **Quick damped blend** of camera focus toward new fighter | ≤ **150 ms** to settle within 0.35 m of desired rig |
| Distance **≥ 6.0 m**, or **KO auto-handoff**, or Free Aim with no lock | **Hard cut** focus to new fighter; keep current yaw/pitch/zoom | 1 frame cut; optional ≤ 80 ms ease on look-at only |
| Desired cam distance to new focus still > 38 m after cut (edge case) | Existing hard snap (`OceanWorld` combat cam) | Immediate |

**Feel intent:** nearby tag-ins stay continuous; long leaps and KO rescues stay readable, never a 1-second rubber-band chase.

### 3.2 Lock-on & Free Aim continuity (C1-5 compatible)

| State | On successful swap |
| --- | --- |
| Target Lock ON | **Preserve** `lockOnEnabled` + `lockedTargetId` / label. Re-resolve living enemy; if id dead, fall back to nearest (boss priority 0 in boss overlay). |
| Boss auto-lock | Unchanged; do not clear lock (C1-5 §2.6). |
| Free Aim ON | Keep Free Aim; seed `freeAimWorldPos` along new fighter forward × 8 m if prior aim > 14 m from new pos. Preserve camera yaw offset. |
| Aim toggle `R` | Unchanged binding; swap never flips aim mode. |

### 3.3 Mid-air, dodge, boss Ultimate

| Situation | Swap rule | Camera |
| --- | --- | --- |
| Mid-dodge (`dodgeDashTimer > 0`) | Cancel dash; zero dodge dir; **no** charge refund; then swap | Blend/cut per §3.1 |
| Mid-air / aerial kit (C1-5) | **Force land** (cancel jump/glide/double-jump/air-dash); then swap; preserve Ultimate meter | Brief pitch damp ≤ 120 ms; never invert |
| Player hit-stun | Queue one swap until stun ends (≤ 0.35 s) or drop input | — |
| `ultimateCutsceneActive` / phase invuln script | **Block** swap; toast “Ultimate locked” | Cinematic cameras untouched |
| Charge skills (Execution / Surgery) | Existing cancel + 50% refund on swap | — |

### 3.4 Swap camera invariants

1. Never change `cameraZoom` solely because of a swap (boss framing bonuses from C1-5 still apply while overlay active).  
2. Never clear lock solely because of a swap.  
3. Shake from inbound tag-hit may stack ≤ 0.2 after settle; do not inherit outgoing fighter’s shake.  
4. Proto ships a debug overlay: last swap distance (m), blend|cut, settle ms.

---

## 4. AI Handoff, Swap Cooldown & Swap-In Tag Attacks

### 4.1 AI handoff for the left fighter

On successful on-foot / OW swap, the outgoing fighter **immediately**:

1. Enters `behavior: 'combat'` if `openWorldFight`, else `roam` (KO stays `ko`).  
2. Sets `attackCooldown` to **0.35 s** (not 1.1) so they act within a beat.  
3. Adopts **role-aware stance** from kit `engagementBand` (existing desiredDist / kiteFloor).  
4. Sets preferred combat target = current `lockedTargetId` if living, else nearest enemy.  
5. Resets wander/gather timers; clears split-mission only if assignment was follow-default (do not cancel explicit captain orders).  
6. Follow leash (explore): soft tether **8 m** reopen; sprint-catch if > 14 m.

**Fail condition:** frozen idle puppet for > 0.5 s after swap while enemies live = proto fail.

**Explore follow (non-fight):** outgoing joins soft leash; inbound inherits player locomotion immediately with zeroed velocity. Gather / split-mission orders on other crew stay intact.

### 4.2 Swap cooldown & guardrails

| Guard | Value | Notes |
| --- | --- | --- |
| **Global swap cooldown** | **0.75 s** | Shared; starts on successful swap |
| **Per-slot edge debounce** | **0.15 s** | Ignores repeat Digit spam |
| **Dodge refill rule** | Cap inbound `dodgeCharges` to `min(oldCharges, newMax)` after first fight swap; **full refill only on KO handoff** | Closes G1 abuse |
| **Velocity clear** | Zero `playerVel`, `playerKnockbackVel`; clear `dodgeDashTimer` | Closes G4 |
| **KO auto-handoff** | **Bypasses** global cooldown | Still clears velocity; hard-cut camera |
| **Radial promote** | Costs global cooldown | Same as direct swap |
| **Blocked contexts** | Ultimate cutscene; `activePanel`; sailing weapon-aim modals; TB enemy turn (see §5) | Toast once per press |

### 4.3 Swap-in tag attacks (8 C1-2 styles, existing verbs only)

**Trigger:** Successful player-initiated swap **during open-world combat or boss overlay**, inbound fighter grounded, global CD applied.  
**Not on:** exploration-only swaps, KO auto-handoff, TB, sailing deck, radial bench open without confirm.  
**Resolution:** Fire a **short tag window (0.45 s)** that auto-casts the style’s listed verb at **0.7× damage / standard primer rules**, spending the normal resource cost if available; if resource insufficient, fire Basic (J) tag instead. Uses existing hit shapes / statuses. **No new powers.**

| Fighting style | Swap-in tag verb (existing kit) | Intent |
| --- | --- | --- |
| **Gale Oathblade** | Order: Iron Horizon (L) | Guarded self + nearby ally Bolster on entry |
| **Twin-Tide Bladesman** | Rising Slash (K) | Gap-close crescent into current lock |
| **Weather Mage** | Squall Bolt (K) | Drop primed pressure on lock / aim point |
| **Hearth Striker** | Ember Kick (K) | Immediate `burning` primer on entry |
| **Keel Bulwark** | Brace Plate (L) | Guarded + taunt nearest on entry |
| **Tide Mender** | Triage Dart (K) | HoT/cleanse lowest-HP ally within 7 m (else Scalpel Shot) |
| **Crow’s Nest Marksman** | Hunter’s Mark (L) | Apply `marked` to lock (else Pinpoint if already marked) |
| **Shanty Weaver** | Discordant Wave (K) | Cone `primed` + Beat bump toward lock facing |

Team Combo Burst (I) is **never** auto-fired by swap-in.

**Tag timing:** tag resolves after position hop + camera decision, before inbound player input that frame is applied to attacks (movement still allowed). If tag would hit ally-hostile rules illegally, skip and toast once.

### 4.4 Runtime fields (normative sketch)

Attach to fight blob or voyage store (implementation detail left to PM prompt):

```ts
interface CrewSwapRuntime {
  globalCooldownRemaining: number; // seconds; 0.75 on success
  lastSwapAtMs: number;
  activeSquadIds: [string, string, string, string?]; // 1–4
  benchIds: string[];
  pendingTagStyleId: string | null; // one-shot
  cameraSwapMode: 'blend' | 'cut';
  cameraSwapSettleMs: number;
}
```

KO handoff sets `globalCooldownRemaining = 0` and `pendingTagStyleId = null`.

---

## 5. Per-Mode Swap Rules

| Mode | Swap allowed? | Camera | Tag attack | KO handoff |
| --- | --- | --- | --- | --- |
| **Island Exploration** | Yes (Active Squad + radial) | Blend/cut §3.1; no fight framing | No | N/A (no OW fight); explore KO only via story rare cases → block swap to KO |
| **Open-World Combat** | Yes; CD + guards §4.2 | §3.1–3.2; preserve lock | Yes §4.3 | Yes; bypass CD; hard cut; no tag |
| **Turn-Based Combat** | **Focus only:** `[1]`–`[4]` / strip pans isometric cam to that party combatant and sets `selectedTargetId` if legal. **Does not** steal initiative or skip turns. Slot swap of “who you are” is OW-only. | TB isometric damp toward unit (≤ 180 ms) | No | TB KO removes unit; next initiative proceeds (existing) |
| **Boss Arena (C1-5)** | Yes except Ultimate cutscene / scripted invuln; mid-air force-land | Preserve boss auto-lock; blend/cut §3.1; aerial pitch damp | Yes | Same as OW; preserve Ultimate meter |
| **Escape the Island** | Overview: **blocked**. Nested OW arena fight: same as OW Combat | Escape orbit unchanged when blocked | Only in nested OW fight | Nested fight only |
| **Ship Deck** | Sailing roam: swap **Active Squad identity** for deck fantasy (stations follow role); **no** 3D body teleport mid-sail hydro. Boarding TB: Focus-only like TB. | Ship camera unchanged on identity swap | No | N/A on hydro; boarding uses TB rules |

### 5.1 Mode notes (normative clarifications)

1. **OW ↔ TB mid-fight (`modeHandoff.ts`):** preserve `activeSquadIds` / `benchIds` / swap CD remaining (convert seconds ↔ turns via C1-1 `MODE_HANDOFF_SECONDS_PER_TURN` if needed; default: keep CD seconds on OW return).  
2. **PvP sandbox:** same as OW/TB per active combat mode; Team B never uses player swap bindings.  
3. **Panels / pause:** any `activePanel` or `phase: 'paused'` blocks swap edges (flush on resume).  
4. **Title / naval dedicated arena:** blocked. Open-sea hydro under `playing` follows Ship Deck row.  
5. **Bench backfill on KO:** if Active Squad slot dies and bench has a living member, auto-promote bench[0] into that slot **without** tag-in; optional toast “Bench in: Name”.

---

## 6. Proto Slice Scope & Feel Criteria (`Jah-Piece Proto`)

### 6.1 Proto charter (required)

| Field | Value |
| --- | --- |
| Path | `prototypes/c1-3-crew-swap-control/` |
| Stack | Isolated HTML / canvas (match C1-2 / C1-5 proto pattern); zero `src/` edits |
| Hosted link | Pin rawcdn.githack (or equivalent) commit URL in proto README |
| Fighters | **4 Active Squad** contrasting styles: Twin-Tide Bladesman, Weather Mage, Keel Bulwark, Crow’s Nest Marksman; bench stub of 2 more (Hearth + Tide Mender) to exercise radial |
| Arenas | Compact trash skirmish pad **and** small boss-lock ring (auto-lock dummy titan) |
| Inputs | Keyboard `[1]`–`[4]` + `Tab` cycle + hold-`Tab` radial; touch strip + overflow; gamepad D-pad + LB/RB |
| Toggles | Camera **blend vs force-cut** debug switch; cooldown on/off; tag-in on/off |
| Systems in slice | Swap CD 0.75 s, velocity clear, AI stance handoff, lock preserve, mid-air force-land, Ultimate-lock block stub, KO forced handoff, style tag-in table for the 4 + 2 bench styles |
| Out of scope | New abilities, full C1-5 telegraphs, naval, Escape overview, production HUD art |

### 6.2 Feel criteria (pass / fail)

| # | Criterion | Pass if |
| --- | --- | --- |
| F1 | Direct slots | `[1]`–`[4]` (and touch/gamepad equivalents) swap to the correct living Active Squad member in < 1 frame of input settle |
| F2 | Camera nearby | Swaps < 6 m settle without nausea; measured blend ≤ 150 ms |
| F3 | Camera far / KO | ≥ 6 m or KO uses hard cut; player can reorient within 0.25 s |
| F4 | Lock carryover | Boss dummy stays locked across 10 rapid swaps (with CD); Free Aim does not hard-reset yaw |
| F5 | Cooldown & anti-abuse | Cannot spam > 1 successful swap per 0.75 s; dodge charges do not fully refill on manual swap |
| F6 | AI handoff | Outgoing fighter moves to band stance and engages within 0.5 s; retains lock target |
| F7 | Tag-in | Each of the 4 primary styles fires its §4.3 verb (or Basic fallback) on combat swap; exploration swap fires none |
| F8 | Guards | Swap blocked during Ultimate stub; mid-air swap lands first; KO handoff still works while CD would otherwise block |

**Sign-off:** Jah-Piece Proto + Jah mark F1–F8 before PM writes the Google AI Studio prompt.

### 6.3 Proto verification checklist

| Check | Method |
| --- | --- |
| Hosted link loads | Headless Chromium: canvas present, zero console errors |
| Automated asserts | `verify.mjs`: CD timing, blend threshold 6 m, lock preserve, tag verb ids, KO bypass, Ultimate block, mid-air force-land |
| Device parity | Manual: keyboard + touch buttons + gamepad D-pad/shoulders on one build |
| README | Pin rawcdn commit URL (same pattern as C1-5 proto README) |

### 6.4 Explicit non-goals

- No ninth fighting style, no new power ids, no Digit5–8 combat binds.  
- No redesign of J/K/L/I or aim toggle `R`.  
- No full Escape / naval feel work (those stay C1-1 / C1-4).  
- No production `src/` edits in the Researcher or Proto PRs.

---

## 7. Handoff Notes (non-normative)

- Production implementation lands via AI Studio prompt after proto pin; this file stays the feel source of truth.  
- Do not weaken C1-2 kit identity or C1-5 lock/Ultimate rules; C1-3 only routes control between existing fighters.  
- When Active Squad pinning UI ships, keep radial promote as the only in-combat path to bench styles.  
- Suggested prompt owner after sign-off: `Jah-Piece PM` → `docs/product/prompts/crew-swap-control-aistudio.md`.

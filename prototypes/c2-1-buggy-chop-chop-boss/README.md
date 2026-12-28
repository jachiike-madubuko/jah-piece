# C2-1 Prototype: Buggy Chop-Chop Boss (DualSense)

Isolated Three.js slice for **cut-immunity + split-parts readability**, now **fully playable on a PS5 DualSense** using the game's live **PS5 Action-Brawler** scheme (`src/game/controlBindings.ts`) plus C1-3 **R1 tag-in**.

**Hard boundary:** this folder only. No `src/` edits. No pushes to `main`.

## Playable hosted URL

- **Pinned commit:** https://rawcdn.githack.com/jachiike-madubuko/jah-piece/3485ca08246459453954dd0c9b38677e5e0b1520/prototypes/c2-1-buggy-chop-chop-boss/index.html
- **Branch tip:** https://raw.githack.com/jachiike-madubuko/jah-piece/cursor/c2-1-buggy-dualsense-be04/prototypes/c2-1-buggy-chop-chop-boss/index.html

Relative assets + CDN Three.js import map.

## How to run

```bash
npx --yes serve prototypes/c2-1-buggy-chop-chop-boss -p 4176
node prototypes/c2-1-buggy-chop-chop-boss/verify.mjs
```

## Fork defaults

| Knob | Default |
| --- | --- |
| Parts | 4 (2 hands, 2 feet; head with core) |
| Nami bind | Player button, 6 s / 15 s CD |
| Render | OW only; TB via serializer (4.0 s/turn) |
| Tag-in | One button **R1** / `K`, 0.75 s CD |
| Stick deadzone | **0.16** (production) |
| Trigger threshold | **0.35** (production) |

---

## DualSense mapping table (production sources)

Surveyed from `main` @ Action-Brawler preset and stacked gameplay PRs #16–#31 (tip `cursor/square-triangle-cooldown-1651`, merged). Glyphs use standard W3C Gamepad indices (`controlBindings.ts:115–137`).

### Sticks & analog

| Input | Proto action | Production | Source |
| --- | --- | --- | --- |
| Left stick | Move | Move / strafe | `src/game/input.ts:788–794`; deadzone `controlBindings.ts:519` (**0.16**) |
| Right stick | Camera orbit | Camera orbit | `src/game/input.ts:790–801` |
| L2 / R2 | *(unused on foot in this slice)* | Gomu arms **or** target-next / Power 2 | `input.ts:868–873`; threshold **0.35** in `dualSenseHid.ts:202–205` |

Deadzone math: linear rescale after deadzone (`input.ts:109–114`). Proto uses the same per-axis helper plus a **radial** deadzone for move/look (`padInput.js`, input-systems skill).

### Face / shoulders (Action-Brawler)

| DualSense | Index | Proto action | Production action | Source | Notes |
| --- | --- | --- | --- | --- | --- |
| ✕ Cross | 0 | Jump | Jump / sling-launch / knock-up | `controlBindings.ts:414` | |
| ○ Circle | 1 | Dodge (i-frames) | Dodge / air dash | `controlBindings.ts:407` | |
| □ Square | 2 | Light attack | Light attack (no basic CD, PR #31) | `controlBindings.ts:402` | |
| △ Triangle | 3 | Heavy attack (1.55×) | Heavy (`c-base-02`) | `controlBindings.ts:403` | |
| L1 | 4 | **Nami Bind** | Block / parry | `controlBindings.ts:408` | **PROTO-ONLY remap** — block unused here |
| R1 | 5 | **Tag-in swap** (Jahffy↔Zoro) | Power Slot 1 | `controlBindings.ts:404` | **C1-3 override** (prod Power 1) |
| L3 | 10 | — | Sprint | `controlBindings.ts:415` | Unbound in proto |
| R3 | 11 | Lock On ↔ Free Aim | Aim / lock toggle | `controlBindings.ts:411` | |

### System / D-pad / touch

| DualSense | Index | Proto action | Production | Source | Notes |
| --- | --- | --- | --- | --- | --- |
| Options | 9 | Toggle debug panel | Pause | `controlBindings.ts:420` | |
| Create | 8 | Fake OW↔TB round-trip | Unbound on-foot | `controlBindings.ts` / `input.ts:804–812` | **PROTO-ONLY** |
| Touchpad | 17 | Retry / reset | Interact | `controlBindings.ts:410` | **PROTO-ONLY** (interact N/A) |
| D↑ | 12 | Force Phase 2 | Crew slot 1 | `controlBindings.ts:416` | **PROTO-ONLY debug** |
| D→ | 15 | Arm Buggy Ball | Crew slot 2 | `controlBindings.ts:417` | **PROTO-ONLY debug** |
| D↓ | 13 | Select Zoro | Crew slot 3 | `controlBindings.ts:418` | Direct slot (still 0.75 s CD) |
| D← | 14 | Select Jahffy | Crew slot 4 | `controlBindings.ts:419` | Direct slot |

### Keyboard still works

| Key | Action |
| --- | --- |
| WASD | Move |
| Mouse drag / wheel | Camera |
| J / H | Light / Heavy |
| Shift | Dodge |
| Space | Jump |
| K | Tag-in |
| N | Nami Bind |
| R | Lock |
| Esc | Debug panel |
| P / B / T / Enter | Phase 2 / Ball / Round-trip / Retry |

### Prompt glyphs

`promptMode: auto` — when any pad activity is seen, HUD prompts switch to PS glyphs (□ ○ ✕ △ L1 R1 …); keyboard activity switches back. Matches production `getActionPromptBadge` / `promptMode` (`controlBindings.ts:599–611`, `input.ts:818–826`).

### Rumble

`gamepad.vibrationActuator.playEffect('dual-rumble')` when supported: blunt hit, sword clang (immune), Buggy Ball windup/active. Production has **no** rumble implementation yet (C1-3 spec mentions it only).

### Buffering

Rising-edge → 0.15 s action buffer → single `consume` (input-systems skill). Matches production edge `justPressed` pattern (`controlBindings.ts:713–807`) with an explicit buffer window for recovery frames.

---

## Proto-only / overridden buttons (flagged)

1. **R1 → tag-in** — C1-3 one-button tag-in; production R1 is Power Slot 1.
2. **L1 → Nami Bind** — no production bind action; L1 block unused in this boss slice.
3. **Create → OW↔TB round-trip** — debug.
4. **Touchpad → Retry** — production interact unused in arena.
5. **D↑ / D→ → Phase 2 / Buggy Ball** — debug force actions (prod crew slots 1–2).

---

## What this proto proves

| Area | Behavior |
| --- | --- |
| Cut immunity | Zoro □/△ → 0 HP + clang rumble + hint |
| Square/Triangle chain | Light then heavy without full basic CD |
| DualSense-only play | All combat + swap + bind + debug reachable by pad |
| Parts | Phase 2 detach, HP pips, offscreen markers |
| Bind | L1 pauses reassembly 6 s / 15 s CD |
| Handoff | Create / T round-trip deep-equal |
| Pad UX | Connect toast, PS glyph swap, pad test overlay |

## Verification

```bash
node prototypes/c2-1-buggy-chop-chop-boss/verify.mjs
```

Logic + fake DualSense Gamepad API stub + Playwright page drive. Asserts deadzones, buffering, every mapped pad action, glyph swap, plus prior chop-chop checks. No console errors.

## Playtest findings

**Reads well:** PS glyph HUD when pad is live; R1 tag-in; □→△ chain; L1 bind; Options hides debug for cleaner play; clang rumble on sword hits.

**Rough:** D-pad debug forces can confuse a blind DualSense tester; consider gating Phase 2 / Ball behind debug-panel-open. Create (round-trip) is easy to brush on DualSense.

**Spec tweaks:** Document C1-3 R1 tag-in vs Action-Brawler Power 1 as an explicit combat-mode override; add a production `bindParts` action if Nami assist ships on pad; keep rumble on cut-immune feedback.

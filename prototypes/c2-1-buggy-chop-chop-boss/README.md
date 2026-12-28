# C2-1 Prototype: Buggy Chop-Chop Boss

Isolated, zero-build HTML / Three.js slice for **cut-immunity + split-parts readability** on Buggy the Clown (Orange Town). Spec source: `docs/product/arcs/romance-dawn-orange-town.md` §8.4 / §8.4.1 / §11.6 (branch `cursor/east-blue-arc-specs-a647`). Swap feel copied from C1-3 patterns.

**Hard boundary:** everything lives under this folder. No changes to `src/`, `server/`, or DB schemas.

## Playable hosted URL

- **Pinned commit (preferred):** https://rawcdn.githack.com/jachiike-madubuko/jah-piece/9324be2e75625edf082177fcc0823d516dc5b8c3/prototypes/c2-1-buggy-chop-chop-boss/index.html
- **Branch tip:** https://raw.githack.com/jachiike-madubuko/jah-piece/cursor/c2-1-buggy-chop-chop-boss-be04/prototypes/c2-1-buggy-chop-chop-boss/index.html

All asset paths are relative (`./css/...`, `./js/...`). Three.js loads from CDN via import map.

## Fork defaults (noted)

| Knob | Default |
| --- | --- |
| Detachable parts | **4** (2 hands, 2 feet; head stays with core) |
| Nami bind | **Player button** (`N` / gamepad Y), **6 s** duration, **15 s** cooldown |
| Render mode | **OW only**; TB is faked via serializer (4.0 s/turn) |
| Swap / tag-in | **0.75 s** CD; **one button** `K` / `R1` |
| Reassembly | **12 s** (paused while bound) |
| Flee | `allowFlee: false` |

## How to run locally

```bash
npx --yes serve prototypes/c2-1-buggy-chop-chop-boss -p 4176
node prototypes/c2-1-buggy-chop-chop-boss/verify.mjs
```

## What this proto proves

| Spec area | Proto behavior |
| --- | --- |
| Cut immunity | Zoro / swords → **0 HP** to core **and** parts; clang spark + `0!` number + “Blades won't finish him” |
| Blunt bias | Jahffy Gomu deals full damage to core |
| Split parts | Phase 2 (≤70% or Force Phase 2): 4 independent hitboxes, HP pips, outlines, offscreen markers |
| Destroyed part | `disabled_temp` until reassembly |
| Nami bind | Binds parts, pauses reassembly, exposes core punish window |
| Buggy Ball | Ring telegraph with windup → active → recovery |
| Handoff | Fake OW↔TB round-trip preserves parts, binds, timers (deep-equal) |
| Debug | Live `BuggyChopChopRuntime` dump + round-trip button |

## Controls

| Input | Action |
| --- | --- |
| WASD | Move |
| J / gamepad X | Attack nearest core/part |
| K / R1 | Tag-in swap (Jahffy ↔ Zoro), 0.75 s CD |
| N / gamepad Y | Nami Bind (when split) |
| Space | Jump |
| P | Force Phase 2 |
| B | Arm Buggy Ball |
| T | Fake OW↔TB round-trip |
| Mouse drag / wheel | Orbit / zoom |

## Verification

```bash
node prototypes/c2-1-buggy-chop-chop-boss/verify.mjs
```

Pure logic asserts + headless Chromium (Playwright) against the page: constants, cut immunity, swap CD, single-button tag-in, phase-2 detach, 12 s reassembly, bind pause + 6/15, Buggy Ball telegraph, `allowFlee: false`, round-trip deep-equal, no console errors.

## Playtest findings (web-game-playtest style)

Self-run + scripted Chromium pass against the local page. Provisional until a blind human playtest.

### What reads well

- Cut immunity is loud: yellow `0!` float, spark burst, centered “Blades won't finish him” flash. A blind tester should swap off Zoro within the first sword string.
- Core halo + CORE label stay readable while 4 parts fly; part chips in the HUD mirror state (`detached` / `bound` / `disabled_temp`).
- Bind punish window pulses the core emissive; reassembly timer meta line shows “(paused)” so the assist reads as a system, not a cutscene.
- Buggy Ball windup fills the ring before the red active flash; distinct from part melee telegraphs.

### What does not

- Offscreen DOM markers use a crude angle heuristic; they can crowd the HUD when parts orbit near the camera frustum edge. Prefer screen-projected edge pins in production.
- Bench Jahffy/Zoro silhouettes are both capsules; style difference is mostly color + nameplate. Sword vs fist silhouette would sell the damage-type lesson faster.
- Auto Buggy Ball cadence can overlap part telegraphs and muddy “what kills me.” Authored gaps matter more than density.
- Round-trip preserves OW world positions alongside `gridCell`. Pure grid-only TB consumers that rebuild position from rounded cells will drift; production converters need an explicit policy (store both, or use a reversible cell size).

### Recommended spec adjustments

1. Keep the cut-immunity feedback package (0 number + clang + sticky hint) as a hard UX requirement for any cutting kit vs Buggy, not optional juice.
2. Document that OW↔TB must preserve `position[]` when present; `gridCell` is a TB view, not the sole authority mid-fight.
3. Consider a short “sword bounce” tutorial toast the first time Zoro hits Buggy in the real fight (proto proves the feedback; production still needs a first-time teach).
4. Cap concurrent part telegraphs (e.g. max 2 windups) so Buggy Ball remains the readable panic read.
5. Offscreen indicators: require ≥3 parts trackable without losing the core; ship projected edge pins, not world-angle approximations.

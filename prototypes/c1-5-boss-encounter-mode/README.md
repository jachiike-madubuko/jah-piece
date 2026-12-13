# C1-5 Prototype: Boss Encounter Mode

Isolated, zero-build HTML / Three.js slice for Cycle 3 issue [#9](https://github.com/jachiike-madubuko/jah-piece/issues/9). Implements the Proto charter in `docs/product/specs/boss-encounter-mode.md` (§6.1): Vane Titan arena, Souls-like telegraph cadence, aerial kit, auto-lock camera, stagger/break, and Ultimate Meter cutscene return.

**Hard boundary:** everything lives under this folder. No changes to `src/`, `server/`, or app build config.

## Playable hosted URL

Verified in headless Chromium (Three.js canvas renders; relative assets load; zero app/Three.js console errors).

- **Pinned commit (preferred):** https://rawcdn.githack.com/jachiike-madubuko/jah-piece/53c5f0d1358980a25e9c3937496fa8e476f05e38/prototypes/c1-5-boss-encounter-mode/index.html
- **Branch tip:** https://raw.githack.com/jachiike-madubuko/jah-piece/cursor/c1-5-boss-encounter-mode-9dbe/prototypes/c1-5-boss-encounter-mode/index.html

rawgit.hack may show a one-time “Open the page” interstitial before the proto loads.

All asset paths are relative (`./css/...`, `./js/...`).

## How to run locally

```bash
npx --yes serve prototypes/c1-5-boss-encounter-mode -p 4175
node prototypes/c1-5-boss-encounter-mode/verify.mjs
```

## What this proto proves

| Spec area | Proto behavior |
| --- | --- |
| Arena | Hard ring 28 m, soft tether 22 m, boss leash 14 m |
| Boss | Vane Titan, 3 phases (100% / ≤70% / ≤35%), HP + poise bars |
| Telegraphs | Ring / cone / wave with matched hit arcs; windup → active → recovery |
| Dodge | I-frame core 0.28s (≤0.42), recovery 0.22s, stamina 12 |
| Aerial | Double jump, mid-air dash, acrobatic flip; vertical ring/wave clears |
| Camera | Auto-lock on entry; `R` Free Aim; snap-back on re-lock; Titan framing |
| Stagger | Gauge → 3.5s Break punish window (1.75× damage) |
| Ultimate | 0–100 meter; 8 style cutscenes; guaranteed hit; clean timer/lock restore |

## Controls

| Input | Action |
| --- | --- |
| WASD | Move |
| Space | Jump / double jump |
| Shift / U | Dodge · mid-air dash · flip (with jump / double-jump) |
| J | Basic attack (builds stagger + ultimate) |
| R | Target Lock ↔ Free Aim |
| F | Ultimate (when meter = 100) |
| T or HUD | Fill Ultimate (playtest) |
| Mouse drag | Orbit camera (especially Free Aim) |

HUD: style selector for all 8 character-custom ultimates; Lock toggle; Fill Ult; Retry after defeat/victory.

## Verification

```bash
node prototypes/c1-5-boss-encounter-mode/verify.mjs
```

Covers telegraph shapes + vertical clearance, dodge stamina/recovery, perfect-dodge rewards, stagger/break, auto-lock/Free Aim/snap-back, aerial kit rules, Ultimate meter + cutscene pause/restore, phase thresholds, and cadence segments.

## Feel findings (for Jah-Piece PM / AI Studio prompt)

### What worked

- Ring / cone / wave reads as three distinct ground languages once windup fill and active flash are separated.
- Recovery turn-rate slowdown makes the punish window obvious without a modal.
- Auto-lock framing keeps Titan torso + player readable; Free Aim snap-back removes “lost the boss” friction.
- Vertical clears on ring/wave give aerial kit a real job, not cosmetics.
- Ultimate exit cleanup (meter 0, lock restore, input flush, timer unpause) is the load-bearing C1-1 invariant; one style proves the pipeline for all eight.

### What felt rough

- Cone half-angle (~61°) is narrower than the old 120° mesh habit; players may over-dodge early until mesh/hit parity lands in production.
- Stamina + recovery together can feel harsh if trash-fight dodge habits carry over; teach “one clean dodge” in onboarding toast.
- Mid-air dash i-frames (0.20s) are tight vs ground (0.28); flip (0.32) is the intentional air answer for rim clears.
- Phase 2/3 attack density still needs authored weights, not only speed mults, before AI Studio production.

### Spec adjustments to consider

1. Keep cone mesh arc locked to `2 * halfAngle` in `BossTelegraphMesh` (G4).
2. Ship annular wave hit-test (safe hollow) exactly as proto; production wave ≈ disk is a feel regression.
3. Ultimate binding: prefer **F** so Burst (I) does not collide.
4. Proto feel criteria 1–3 and 7 are release gates before production AI Studio work.
5. Lab entry should skip Escape; story entry sequences modal → Escape (spec §5).

## File map

```
prototypes/c1-5-boss-encounter-mode/
  index.html
  css/styles.css
  js/bossSpec.js    # Vane data, phases, telegraphs, ultimates
  js/bossLogic.js   # pure logic (safe for Node verify)
  js/arena.js       # Three.js plaza, boss, telegraphs, camera
  js/hud.js
  js/game.js
  js/main.js
  verify.mjs
  README.md
```

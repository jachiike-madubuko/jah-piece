# C1-3 Prototype: Crew Swap Control

Isolated, zero-build HTML / Three.js slice for Cycle 4 issue [#12](https://github.com/jachiike-madubuko/jah-piece/issues/12). Implements the Proto charter in `docs/product/specs/crew-swap-control.md` (§6.1): Active Squad direct slots, Tab cycle, hold-Tab bench radial, camera blend/cut, lock carryover, Free Aim yaw continuity, mid-air force-land, 0.75s cooldown with KO bypass, dodge-refill cap, and style tag-in strikes.

**Hard boundary:** everything lives under this folder. No changes to `src/`, `server/`, or app build config.

## Playable hosted URL

Verified in headless Chromium (Three.js canvas renders; relative assets load; zero app/Three.js console errors).

- **Pinned commit (preferred):** `PENDING_AFTER_PUSH` — replace with `https://rawcdn.githack.com/jachiike-madubuko/jah-piece/<COMMIT_SHA>/prototypes/c1-3-crew-swap-control/index.html`
- **Branch tip:** https://raw.githack.com/jachiike-madubuko/jah-piece/cursor/c1-3-crew-swap-control-4784/prototypes/c1-3-crew-swap-control/index.html

rawgit.hack may show a one-time “Open the page” interstitial before the proto loads.

All asset paths are relative (`./css/...`, `./js/...`).

## How to run locally

```bash
npx --yes serve prototypes/c1-3-crew-swap-control -p 4176
node prototypes/c1-3-crew-swap-control/verify.mjs
```

## What this proto proves

| Spec area | Proto behavior |
| --- | --- |
| Roster | 4 Active Squad (Twin-Tide, Weather Mage, Keel Bulwark, Crow's Nest) + 2 Bench (Hearth Striker, Tide Mender) |
| Arenas | Skirmish Pad (multi-dummy, >6 m spacing) + Boss-Lock Dummy Ring + walkable bridge (`G`) |
| Inputs | `[1]`–`[4]`, Tab / Shift+Tab, hold-Tab ≥200 ms radial; touch strip + overflow; gamepad D-pad + LB/RB |
| Camera | Blend ≤150 ms if &lt;6 m; hard cut if ≥6 m or KO; Force-Cut toggle |
| Aim | Lock preserved across swaps; Free Aim keeps yaw |
| Mid-air | Force-land on swap; zero velocity / dodge i-frames |
| Cooldown | 0.75 s global; KO bypass; dodge refill cap; Cooldown On/Off toggle |
| Tag-in | 0.45 s window; style K/L at 0.7×; Tag-In On/Off toggle |

## Controls

| Input | Action |
| --- | --- |
| `1`–`4` | Direct Active Squad slot |
| `Tab` / `Shift+Tab` | Cycle next / prev |
| Hold `Tab` ≥200 ms | Open bench radial (Hearth / Tide Mender) |
| Squad cards / ⟲⟳ / Bench chip | Touch parity |
| Gamepad D-pad | Slots 1–4 |
| LB / RB | Cycle prev / next |
| Hold Back/View | Bench radial |
| `WASD` | Move |
| `Space` | Jump (test mid-air force-land) |
| `Shift` | Dodge (consumes charge) |
| `K` / `L` | Tag-in verbs during window (also auto-fires on swap) |
| `R` | Lock ↔ Free Aim |
| `G` | Skirmish Pad ↔ Boss-Lock Ring |
| `X` | Test KO handoff |

HUD toggles: **Camera Blend vs Force-Cut**, **Cooldown On/Off**, **Tag-In On/Off**, Ultimate lock stub.

## Verification

```bash
node prototypes/c1-3-crew-swap-control/verify.mjs
```

Covers F1–F8: direct slots + device parity, camera blend ≤150 ms under 6 m, hard cut ≥6 m / KO + force-cut toggle, lock carryover across 10 swaps + Free Aim yaw, 0.75 s CD + KO bypass + dodge-refill cap + CD toggle, AI handoff stance/engage, tag-in 0.45 s / 0.7× / explore none / toggle, Ultimate block + mid-air force-land + bench radial ≥200 ms vs tap cycle.

## Feel findings (for Jah-Piece PM / AI Studio prompt)

### What worked

- Direct `[1]`–`[4]` plus Tab cycle covers muscle memory and one-handed flow without Digit5–8 clutter; hold-Tab radial is the right gate for bench.
- 6 m blend/cut threshold reads clearly on the skirmish pad once Marksman sits past the cut line; Force-Cut toggle makes A/B instant.
- Lock carryover on the Boss-Lock Titan is the load-bearing C1-5 compatibility check; Free Aim yaw continuity prevents the “camera yanked” feel on nearby tags.
- 0.75 s CD + dodge-refill cap stops the thrash/refill exploit without making KO rescues feel punished.
- Tag-in at 0.7× with a 0.45 s window is readable as a reward, not a second Ultimate; exploration correctly fires none.

### What felt rough

- Auto-casting tag on swap (proto convenience) vs requiring K/L in the window needs a production decision; both are valid, but mixed teaching is confusing.
- Bench radial promote always stealing control when promoting into the active slot is correct; promoting into a non-active slot (roster-only) is easy to miss in playtest.
- Mid-air force-land is clean mechanically, but without a short pitch damp VFX it can feel abrupt next to the 150 ms blend.

### Spec adjustments to consider

1. Keep blend settle ≤150 ms and hard cut on KO as release gates (F2/F3/F8).
2. Ship dodge-refill cap exactly as `min(oldCharges, newMax)` on manual swap; full refill only on KO.
3. Prefer documenting “tag auto on swap in combat” OR “K/L during 0.45 s” as the single production rule before AI Studio.
4. Radial hold threshold 200 ms is tight but distinguishable from Tab tap; do not lower below ~160 ms.
5. Ultimate cutscene block + mid-air force-land must stay aligned with C1-5.

## File map

```
prototypes/c1-3-crew-swap-control/
  index.html
  css/styles.css
  js/swapSpec.js   # constants, roster, tag verbs
  js/swapLogic.js  # pure logic (safe for Node verify)
  js/arena.js      # Three.js pads, silhouettes, camera
  js/hud.js
  js/game.js
  js/main.js
  verify.mjs
  README.md
```

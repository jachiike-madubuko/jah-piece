# C1-2 Prototype: Distinct Crew Class Fighting Styles

Isolated, zero-build HTML / Three.js slice for Cycle 1 issue [#2](https://github.com/jachiike-madubuko/jah-piece/issues/2). Implements Section 9 of `docs/product/specs/crew-class-fighting-styles.md` (PR #3), with Jah’s Pass-1/Pass-2 control upgrades on PR #4.

**Hard boundary:** everything lives under this folder. No changes to `src/`, `server/`, or app build config.

## Playable hosted URL

Verified in headless Chromium (Three.js canvas; all 8 styles; Role/Style/Aim/Weapon/Strike Shape controls; zero app console errors). rawgit.hack may show a one-time “Open the page” interstitial.

- **Pinned commit (preferred):** https://rawcdn.githack.com/jachiike-madubuko/jah-piece/a50af7d3312e474ff1b85eb4efcd7f025591dc68/prototypes/c1-2-crew-class-styles/index.html
- **Branch tip:** https://raw.githack.com/jachiike-madubuko/jah-piece/cursor/c1-2-crew-class-styles-107b/prototypes/c1-2-crew-class-styles/index.html

All asset paths are relative (`./css/...`, `./js/...`).

## How to run locally

```bash
npx --yes serve prototypes/c1-2-crew-class-styles -p 4173
node prototypes/c1-2-crew-class-styles/verify.mjs
```

## All 8 fighting styles

| Ship Role | Fighting Style | Resource | Band | Combo |
| --- | --- | --- | --- | --- |
| captain | Gale Oathblade | Command Meter | Mid | Enabler / Amplifier |
| swordsman | Twin-Tide Bladesman | Focus Edge | Melee | Detonator |
| navigator | Weather Mage | Barometer | Skirmish | Primer |
| cook | Hearth Striker | Heat | Melee | Primer / Amplifier |
| shipwright | Keel Bulwark | Brace Integrity | Front | Enabler |
| doctor | Tide Mender | Triage Charges | Mid | Enabler / Amplifier |
| sniper | Crow’s Nest Marksman | Stillness Focus | Long | Primer / Detonator |
| musician | Shanty Weaver | Beat Track | Aura | Amplifier / Primer |

Each style has distinct J / K / L / I skills. Kits, resources, and mode handoff key off `fightingStyle` only.

## Controls

| Input | Action |
| --- | --- |
| WASD | Move (platform / ramp) |
| J / K / L / I | Style slots |
| Space / Shift | Dodge |
| 1 / 2 / 3 | Swap active party slot |
| R | Free Aim ↔ Target Lock |
| Q / E | Cycle lock |
| Click enemy | Lock target |
| Tab | Open-world ↔ Turn-based handoff |

### HUD panels

- **Coupled (1-to-1)** vs **Decoupled (custom)** — Coupled auto-maps all 8 roles ↔ styles; Decoupled allows any Role × Style.
- **Ship Role** (8) + **Fighting Style** (8) selectors for the active fighter.
- **Mismatch badge** when `role` ≠ style’s `defaultShipRole`.
- **Aim:** Free Aim | Target Lock.
- **Weapon Reach:** Hand / Sword / Staff / Spear (radius).
- **Strike Shape:** Auto (per-skill) | Wide Arc | Narrow Cone — floor preview + OW melee hit detection use `weaponReach × strikeShape`.

## Scenarios

- Core Trio / Swap Any Style (starts captain + weather mage + tide mender) / Duo / Solos / Start Decoupled / Reset

## Mode handoff (§3.4)

Preserves HP, positions, statuses, `role`, `fightingStyle`, class resources; converts cooldowns; mid-charge 50% refund; mid-Riposte keeps `braced` + reaction. Inspector shows pre/post snapshots.

## Prototype findings (for Jah-Piece PM)

### What worked

- All 8 kits feel distinguishable from resource + verb alone; Coupled no longer has unimplemented-role gaps.
- Weapon Reach × Strike Shape makes spear/jab vs hand/haymaker measurable on the floor preview.
- Auto strike shape reads power metadata (Rising Slash wide, Twin Eclipse narrow) without HUD fuss.
- Decoupled 8×8 still keeps combat keyed only on fighting style.

### What felt rough

- TB remains a thin stub (handoff-proof, not full action-economy UI).
- Eight styles in one HUD panel is dense on narrow viewports; party still capped at 3 active slots (by design).
- Companion AI tag heuristics are coarse for Enabler/Amplifier-heavy kits (Keel, Gale, Tide).
- Field Surgery / Gilded Execution charge UX still needs a visible charge bar.

### Spec adjustments to consider

1. Author `strikeShape` on every melee power in production schema.
2. Document Free Aim vs Target Lock as the OW ranged contract.
3. Player-priority window before companion Detonators cash primed/marked targets.
4. Split “handoff proto” from “full TB kit expression” acceptance criteria.
5. Per-weapon production profiles should replace the tester Weapon dropdown.

## File map

```
prototypes/c1-2-crew-class-styles/
  index.html
  css/styles.css
  js/kits.js          # all 8 kits + powers + weapons + strike shapes
  js/combatLogic.js   # pure logic (handoff, aim, melee geometry, resources)
  js/arena.js         # Three.js + previews
  js/ai.js
  js/hud.js
  js/game.js
  js/main.js
  verify.mjs
  README.md
```

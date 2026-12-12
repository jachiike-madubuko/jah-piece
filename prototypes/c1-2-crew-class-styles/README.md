# C1-2 Prototype: Distinct Crew Class Fighting Styles

Isolated, zero-build HTML / Three.js slice for Cycle 1 issue [#2](https://github.com/jachiike-madubuko/jah-piece/issues/2). Implements the Section 9 recommendation from `docs/product/specs/crew-class-fighting-styles.md` (PR #3), plus Jah’s Pass-1 control upgrades on PR #4.

**Hard boundary:** everything lives under this folder. No changes to `src/`, `server/`, or app build config.

## Playable hosted URL

Verified in headless Chromium (Three.js canvas renders; Role/Style/Aim/Weapon controls present; zero app console errors). Note: rawgit.hack may show a one-time “Open the page” interstitial before the prototype loads.

- **Pinned commit (preferred):** https://rawcdn.githack.com/jachiike-madubuko/jah-piece/e0047974756c737906351c8c266b0345ee4d8949/prototypes/c1-2-crew-class-styles/index.html
- **Branch tip:** https://raw.githack.com/jachiike-madubuko/jah-piece/cursor/c1-2-crew-class-styles-107b/prototypes/c1-2-crew-class-styles/index.html

All asset paths are relative (`./css/...`, `./js/...`) so the slice loads from githack or GitHub Pages with no build step.

## How to run locally

```bash
npx --yes serve prototypes/c1-2-crew-class-styles -p 4173
# or: python3 -m http.server 4173 --directory prototypes/c1-2-crew-class-styles
```

Open `http://localhost:4173/`.

Logic tests (no browser):

```bash
node prototypes/c1-2-crew-class-styles/verify.mjs
```

## What is in the slice

### Arena

- Flat combat floor + one elevated platform (high-ground / range-band tests)
- 3 melee rushers + 1 ranged officer
- Telegraphs: range rings, hit pulses, riposte glow, mark/primer dots, high-ground beam, aura scale
- **Melee reach preview** on the floor (resizes/reshapes with weapon type; flashes on strike)
- **Free-aim reticle + aim line**, or **target-lock ring** on the locked enemy

### Three contrasting kits (fighting style, not ship role)

| Fighter | Default ship `role` | `fightingStyle` | Resource | Fantasy |
| --- | --- | --- | --- | --- |
| Ryo Tide | `swordsman` | `twin-tide-bladesman` | Focus Edge (0–3) | Melee detonator / Riposte |
| Nell Crow | `sniper` | `crows-nest-marksman` | Stillness Focus (0–100) | Long primer-finisher; weak in melee |
| Pip Weaver | `musician` | `shanty-weaver` | Beat Track (0–8, decays) | Aura amplifier / sonic primer |

Kit slots, resources, and mode handoff key strictly off `fightingStyle`. Ship `role` is preserved independently.

### Role vs Fighting Style controls

- **Ship Role** selector: all 8 roles (`captain` … `musician`)
- **Fighting Style** selector: the prototype trio
- **Coupled (1-to-1)** vs **Decoupled (custom)** segmented toggle
  - Coupled: changing Role auto-sets its default Style when that style is in the proto trio; changing Style snaps Role to `defaultShipRole`. “Coupled” also resets the party to 1-to-1 defaults.
  - Decoupled: any Role + Style combination
- HUD badge **Ship job ≠ combat kit** whenever `role` differs from the style’s default ship role

### Aim mode (ranged)

- **Free Aim** (default): mouse raycast onto the arena/platform with a ground reticle + aim line; ranged shots hit along that vector
- **Target Lock**: `Q` / `E` cycle, click an enemy, or HUD button; lock ring + readout; ranged shots fire at the locked target
- Toggle with **R** or the HUD segmented control

Applies to Crow’s Nest shots/mark/execution and Shanty Discordant Wave (and other ranged hit shapes).

### Weapon type (open-world melee reach)

| Weapon | Reach | Arc | Shape |
| --- | --- | --- | --- |
| Hand / Unarmed | 1.6u | 140° | wide arc |
| Sword | 2.8u | 100° | medium arc |
| Staff | 3.6u | 120° | broad sweep |
| Spear | 4.6u | 40° | narrow thrust |

Visible floor preview updates immediately. Open-world melee hit detection uses the same reach + arc.

### Controls

| Input | Action |
| --- | --- |
| WASD | Move (including onto the platform / ramp) |
| J / K / L / I | Basic / Sig A / Sig B / Burst for the **active fighting style** |
| Space or Shift | Dodge (i-frames; cancels mid-charge) |
| 1 / 2 / 3 | Swap active fighter |
| R | Toggle Free Aim / Target Lock |
| Q / E | Cycle target lock |
| Click enemy | Lock that enemy |
| Tab or UI button | Open-world ↔ Turn-based handoff |

### Scenarios

- Solo Twin-Tide / Solo Crow's Nest / Solo Shanty
- Twin-Tide + Crow's Nest duo
- Full trio
- Start Decoupled Trio (navigator + Twin-Tide on Ryo)
- Reset Encounter

Companion AI (open-world only) keys off style combo tags.

## Mode handoff (§3.4)

Tab mid-fight converts the **same** entities between open-world and turn-based:

- Preserves HP, XYZ, statuses, `role`, `fightingStyle`
- Cooldowns: seconds ↔ `ceil(seconds / 4)` turns (never refresh)
- Class resources keep value/max
- Mid-charge cancel: 50% resource refund + short CD
- Mid-Riposte: keep `braced` + reaction available

The **Mode Handoff Inspector** prints pre/post snapshots.

## Prototype findings

### What worked

- Kits still read as three different jobs; Role/Style selectors make orthogonality obvious.
- Free Aim vs Target Lock is a useful A/B for ranged fantasy (Crow’s Nest especially).
- Weapon reach preview makes spear vs hand differences measurable in seconds.
- Detonation lockout and handoff inspector remain useful regression tools.
- Buff log lines no longer print `for undefined` (Horizon Shanty / Mark).

### What felt rough

- Turn-based mode is still a thin stub (handoff-proof, not full BG3 economy UI).
- Companion Detonators can still steal primed targets.
- Free-aim beam width is generous for feel-testing; production needs tuning per power.
- Coupled mode cannot auto-load captain/cook/etc. default styles until those kits exist in the slice (shows a note instead).

### Recommended adjustments to the C1-2 spec

1. Charge UI contract for interruptible OW bursts.
2. Split “mode handoff prototype” from “full TB kit expression.”
3. Player-priority window before companion Detonators cash primed/marked targets.
4. Mandatory Beat Track metronome VFX/SFX.
5. Document Free Aim vs Target Lock as a dual-mode OW aiming contract for ranged styles.
6. Author per-weapon `openWorld.meleeProfile` on kits/weapons rather than a global tester dropdown when production lands.

## Screenshots

![Open-world view with upgraded controls](./assets/open-world.png)

![Turn-based mode handoff inspector](./assets/turn-based-handoff.png)

![Hosted rawcdn.githack.com load](./assets/hosted-githack.png)

## File map

```
prototypes/c1-2-crew-class-styles/
  index.html          # importmap + Three.js CDN (relative assets)
  css/styles.css
  js/kits.js          # powers, class kits, roles, weapons, aim constants
  js/combatLogic.js   # pure role/style, resources, aim/melee filters, handoff
  js/arena.js         # Three.js arena + telegraphs + aim/melee overlays
  js/ai.js            # companion + enemy AI
  js/hud.js           # HUD / inspectors / selectors
  js/game.js          # loop, controls, wiring
  js/main.js          # bootstrap
  verify.mjs          # node logic tests
  assets/             # verification screenshots
  README.md
```

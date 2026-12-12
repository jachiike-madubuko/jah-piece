# C1-2 Prototype: Distinct Crew Class Fighting Styles

Isolated, zero-build HTML / Three.js slice for Cycle 1 issue [#2](https://github.com/jachiike-madubuko/jah-piece/issues/2). Implements the Section 9 recommendation from `docs/product/specs/crew-class-fighting-styles.md` (PR #3).

**Hard boundary:** everything lives under this folder. No changes to `src/`, `server/`, or app build config.

## How to run

From the repo root (any static server works):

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
- Readable telegraphs: range rings, hit pulses, parry/riposte glow, aura scale, mark/primer dots, high-ground beam

### Three contrasting kits (fighting style, not ship role)

| Fighter | Default ship `role` | `fightingStyle` | Resource | Fantasy |
| --- | --- | --- | --- | --- |
| Ryo Tide | `swordsman` | `twin-tide-bladesman` | Focus Edge (0–3) | Melee detonator / Riposte |
| Nell Crow | `sniper` | `crows-nest-marksman` | Stillness Focus (0–100) | Long primer-finisher; weak in melee |
| Pip Weaver | `musician` | `shanty-weaver` | Beat Track (0–8, decays) | Aura amplifier / sonic primer |

HUD always shows **Role** and **Style** as separate chips. The decouple toggle forces Ryo to `role: navigator` + `fightingStyle: twin-tide-bladesman` so the fields stay orthogonal.

### Controls

| Input | Action |
| --- | --- |
| WASD | Move (including onto the platform / ramp) |
| J / K / L / I | Basic / Sig A / Sig B / Burst for the **active fighting style** |
| Space or Shift | Dodge (i-frames; cancels mid-charge) |
| 1 / 2 / 3 | Swap active fighter |
| Tab or UI button | Open-world ↔ Turn-based handoff |

### Scenarios

- Solo Twin-Tide / Solo Crow's Nest / Solo Shanty
- Twin-Tide + Crow's Nest duo
- Full trio
- Decoupled Role/Style (navigator + Twin-Tide label test)
- Reset Encounter

Companion AI (open-world only) keys off style combo tags: Amplifiers buff near the player, Detonators chase primed/marked targets, Primers prefer elites / high ground.

## Mode handoff (§3.4)

Tab mid-fight converts the **same** entities between open-world and turn-based:

- Preserves HP, XYZ, statuses, `role`, `fightingStyle`
- Cooldowns: seconds ↔ `ceil(seconds / 4)` turns (never refresh)
- Class resources keep value/max
- Mid-charge cancel: 50% resource refund + short CD
- Mid-Riposte: keep `braced` + reaction available

The **Mode Handoff Inspector** prints pre/post snapshots so testers can confirm zero state loss.

## Prototype findings

### What worked

- Kits read as three different jobs from feel alone: close counter-assassin, stillness sniper, aura buffer.
- Crow's Nest is clearly worse in melee (soft-fail) and stronger on the platform (Focus gain + Execution auto-crit with Mark).
- Role vs Style chips + decouple toggle make the orthogonality rule obvious without a tutorial wall.
- Detonation lockout (once per target / 4s or TB round) stops primer spam from feeling broken in a tiny arena.
- Handoff inspector made §3.4 regressions obvious during iteration.

### What felt rough / broke

- Turn-based mode is a thin stub (shared 3D arena, no grid snaps / cover / full action economy UI). Fine for handoff proof, not for TB feel testing.
- Companion AI can cluster and steal primed detonations before the player acts.
- Beat Track decay is easy to miss unless you watch the meter; needs a stronger audio/visual beat pulse in production.
- Gilded Execution charge cancel-on-move is correct per spec but feels harsh without a charge bar on the 3D character.
- Solo Shanty clear is intentionally slow; with three rushers it can feel like a fail state rather than “amplifier fantasy” unless you swap.

### Recommended adjustments to the C1-2 spec

1. **Charge UI contract:** Require a visible charge meter / silhouette for interruptible OW bursts (Execution, Field Surgery) so §7.3 cancel rules are readable.
2. **TB stub vs TB slice:** Split “mode handoff prototype” from “full TB kit expression.” Section 9.3’s optional TB board should list minimum TB verbs (Action/Bonus/Reaction buttons) so Proto does not under-prove BG3 DNA.
3. **AI detonation etiquette:** Add a short player-priority window (e.g. 0.75s) before companion Detonators cash primed/marked targets.
4. **Beat Track telegraph:** Spec a mandatory OW metronome VFX/SFX tied to Beat value; decay alone failed the “readable without tutorial” bar (H5) in this slice.
5. **Decouple copy:** When `role !== defaultShipRole(style)`, HUD should add a one-line note (“Ship job ≠ combat kit”) so H6 stays true for players who only skim chips.
6. **Solo amplifier expectation:** Call out a recommended encounter size for solo Shanty feel tests (1–2 fodder), or give Crescendo a slightly stronger solo floor so “slow clear” does not read as “broken kit.”

## Screenshots

![Open-world view with Crow's Nest on high ground](./assets/open-world.png)

![Turn-based mode handoff inspector](./assets/turn-based-handoff.png)

## File map

```
prototypes/c1-2-crew-class-styles/
  index.html          # importmap + Three.js CDN
  css/styles.css
  js/kits.js          # powers + class kits
  js/combatLogic.js   # pure role/style, resources, detonation, handoff
  js/arena.js         # Three.js arena + telegraphs
  js/ai.js            # companion + enemy AI
  js/hud.js           # HUD / inspector / scenarios
  js/game.js          # loop, controls, wiring
  js/main.js          # bootstrap
  verify.mjs          # node logic tests
  assets/             # verification screenshots
  README.md
```

# C2-1 Prototype: Captain Kuro Shakushi Boss

Isolated, zero-build HTML / Three.js slice for **enc-sv-kuro-boss** (Syrup Village). Spec source: `docs/aistudio-prompts/syrup-village-aistudio.md` §MECHANICS "Captain Kuro boss" (branch `cursor/east-blue-proto-spec-inputs`). DualSense + handoff pattern from C2-1 Buggy DualSense.

**Hard boundary:** everything lives under this folder. No changes to `src/`, `server/`, or DB schemas.

## Playable hosted URL

- **Pinned commit (preferred):** https://rawcdn.githack.com/jachiike-madubuko/jah-piece/dcd7102e802ed7aaa590ae083bdd07590e57a3a6/prototypes/c2-1-kuro-boss/index.html
- **Branch tip:** https://raw.githack.com/jachiike-madubuko/jah-piece/cursor/c2-1-kuro-boss-84d9/prototypes/c2-1-kuro-boss/index.html

All asset paths are relative (`./css/...`, `./js/...`). Three.js loads from CDN via import map.

## Fork defaults

| Knob | Default |
| --- | --- |
| HP | **300** (~1.25× Buggy) |
| Shakushi windup | **0.45 s** |
| Feint images | **3** (`realImageIndex` only hittable) |
| Usopp assist | **18 s** / **26 s** if plan failed; pin **3 s** |
| Telegraph cap | **max 2** concurrent |
| Swap | **0.75 s**; **K / R1** |
| Flee | `allowFlee: false` |
| Skip Jango / Nyaban | toggles (default skip Jango ON, Nyaban ON) |

## How to run locally

```bash
npx --yes serve prototypes/c2-1-kuro-boss -p 4177
node prototypes/c2-1-kuro-boss/verify.mjs
```

## What this proto proves

| Spec area | Proto behavior |
| --- | --- |
| Phase 1 | Claw cone telegraphs |
| Phase 2 | Shakushi dash chains, 0.45 s windup; +1 dash if plan failed |
| Phase 3 | `glovesOff`, 3-image feint, only real hitbox |
| Usopp assist | Pin window; interval 18/26 |
| Handoff | `KuroShakushiRuntime` deep-copy; 4.0 s/turn; `realImageIndex` preserved |
| Buggy fixes | First fake-hit toast; telegraph cap; projected edge pins; world pos on OW↔TB |

## Controls

| Input | Action |
| --- | --- |
| WASD / L-stick | Move |
| J / □ | Light attack |
| H / △ | Heavy attack |
| K / R1 | Tag-in swap |
| N / L1 | Force Usopp assist (P3) |
| Shift / ○ | Dodge |
| Space / ✕ | Jump |
| P / O | Force Phase 2 / 3 |
| B | Arm Shakushi |
| T | Fake OW↔TB round-trip |
| 1 / 2 / 3 | Toggle plan / skip Jango / skip Nyaban |

## Verification

```bash
node prototypes/c2-1-kuro-boss/verify.mjs
```

## AI Studio handoff notes

1. Ship `KuroShakushiRuntime` as optional `BossEncounterRuntime` gimmick; deep-copy both ways; convert assist sec↔turns with 4.0; never reshuffle `realImageIndex` mid-feint.
2. Fake-image hits must read as loud feedback (0! + toast once), not silent whiffs.
3. Cap concurrent telegraphs (2) so Shakushi windup stays the panic read.
4. Preserve world `position` on OW↔TB; `gridCell` is TB view only.
5. Plan-fail lengthens P2 chain and slows Usopp assist — surface that in UI meta.

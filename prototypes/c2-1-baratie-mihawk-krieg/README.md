# C2-1 Prototype: Baratie Mihawk → Krieg

Isolated HTML / Three.js slice for **enc-ba-mihawk-loss** → **enc-ba-krieg-boss**. Spec: `docs/aistudio-prompts/baratie-aistudio.md` (~106–155). DualSense + Buggy handoff fixes reused.

**Hard boundary:** this folder only. No `src/` / server / DB edits.

## Playable hosted URL

- **Pinned commit:** https://rawcdn.githack.com/jachiike-madubuko/jah-piece/61daab670fcfb6f3fcc7e61d16f239c545930746/prototypes/c2-1-baratie-mihawk-krieg/index.html
- **Branch tip:** https://raw.githack.com/jachiike-madubuko/jah-piece/cursor/c2-1-baratie-mihawk-krieg-84d9/prototypes/c2-1-baratie-mihawk-krieg/index.html

## What it proves

| Beat | Behavior |
| --- | --- |
| Mihawk | Zoro-only control; objective **Survive. Prove your will.**; HP floor 90%; 4 patterns; fall → revive 30% + reset; scar → `ba_mihawk_loss_complete` |
| Krieg | Armor 100 (50% dmg, blunt×2 shred); P2 MH5 gas 70° wedge @ 12°/s; Sanji kick → 110° / 8s; P3 spear + galleon barrage 14s |
| Handoff | Deep-copy both runtimes; barrage sec↔turns @ 4.0; world position kept |

## Run

```bash
npx --yes serve prototypes/c2-1-baratie-mihawk-krieg -p 4178
node prototypes/c2-1-baratie-mihawk-krieg/verify.mjs
```

## AI Studio handoff

1. Lock Mihawk to OW if simpler; still deep-copy `MihawkScriptedLossRuntime` if TB ever opens.
2. Objective string is normative — never "Defeat Mihawk".
3. HP floor must clamp over-leveled damage; first clamp deserves a teach toast.
4. Krieg gas: wedge yaw + angle must survive OW↔TB; Sanji kick is story-ally NPC once/phase.
5. Telegraph cap (2) keeps spear vs barrage readable.

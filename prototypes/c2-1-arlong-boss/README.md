# C2-1 Prototype: Arlong Boss

Isolated HTML / Three.js slice for **enc-ap-arlong-boss** + split-duel swap prompts. Spec: `docs/aistudio-prompts/arlong-park-aistudio.md` ~104–136.

## Playable hosted URL

- **Pinned commit:** https://rawcdn.githack.com/jachiike-madubuko/jah-piece/468867b301bc86c1578167ee131f997ae134fcd0/prototypes/c2-1-arlong-boss/index.html
- **Branch tip:** https://raw.githack.com/jachiike-madubuko/jah-piece/cursor/c2-1-arlong-boss-84d9/prototypes/c2-1-arlong-boss/index.html

## Proves

| Area | Behavior |
| --- | --- |
| P1 | Grab telegraphs |
| P2 | Kiribachi cones, nose thrust 0.5s, water slow 25%, deepening hazard |
| P3 | Nami chart pins every 20s / 4s, +40% damage; Ultimate window = pin |
| Nose | `noseSwordUnbreakable` — 0 dmg + first-time toast |
| Prompts | Hatchan/Kuroobi/Chew advice; +15% if suggested crew fights; not locked |
| Handoff | `ArlongFishmanRuntime` deep-copy; assist sec↔turns @ 4.0; world pos kept |

## Run

```bash
node prototypes/c2-1-arlong-boss/verify.mjs
```

## AI Studio handoff

1. Duel prompts are advice only — never hard-lock controls; +15% is a small reward.
2. Nose hits must fail loudly (0! + teach toast), not silently.
3. Preserve `namiAssistBoundPartIds` + chart pin world positions across OW↔TB.
4. Water depth 0→1; slow at any water, DoT only when deep.
5. Telegraph cap 2; nose 0.5s windup must stay readable vs Kiribachi.

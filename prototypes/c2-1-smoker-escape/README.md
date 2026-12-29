# C2-1 Prototype: Smoker Escape + Reverse Mountain Gate

Isolated HTML / Three.js slice for **enc-lt-smoker-escape** and a stub of **beat-lt-rm-teaser**. Spec: `docs/aistudio-prompts/loguetown-aistudio.md`.

## Playable hosted URL

- **Pinned commit:** https://rawcdn.githack.com/jachiike-madubuko/jah-piece/9e0ceeefc003f06d46c707fe33d94cbe4609da68/prototypes/c2-1-smoker-escape/index.html
- **Branch tip:** https://raw.githack.com/jachiike-madubuko/jah-piece/cursor/c2-1-smoker-escape-84d9/prototypes/c2-1-smoker-escape/index.html

## Proves

| Area | Behavior |
| --- | --- |
| Objective | **Escape Smoker. Reach the Merry.** |
| Kill disabled | Smoke form → 0 dmg + "Your attack passes through smoke!"; HP floor 50% |
| Seastone | 3 s stun (OW) / 1 turn (TB) |
| Escape | 3 checkpoints → Merry; 150 s timer → Dragon wind still succeeds |
| Squad KO | Restart from last checkpoint (not game over) |
| Gate | Story hard, ship hard, level soft; blocked / soft_warn / pass outcomes |
| Handoff | `SmokerLogiaEscapeRuntime` deep-copy; stun sec↔turns @ 4.0 |

## Run

```bash
node prototypes/c2-1-smoker-escape/verify.mjs
```

## AI Studio handoff

1. Flee is the success path — do not open Escape the Island after.
2. Smoke pass text is normative UX; first hit should teach "you cannot kill him."
3. Gate ship check must also run wherever route travel starts (not only the modal).
4. Under-level climb is allowed with extreme difficulty flag; story/ship failures hard-block.
5. Preserve `extractProgress` + stun timers across OW↔TB; locking to OW is acceptable if noted.

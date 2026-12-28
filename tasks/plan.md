# Implementation Plan: QA pass 2026-12-26

**Status:** approved by Jah on 2026-12-26. Items 0 and 1 are built.

## Overview

Seven items from Jah's QA video, split into 27 small steps. Each step fits one work session, touches at most 5 files, and leaves the game playable. Steps, checks and progress live in `tasks/todo.md`.

| Read | For |
|---|---|
| `prd.md` | What must be true (REQ-001 to REQ-012) |
| `docs/product/specs/qa-2026-12-26-agent-spec.md` | How to build it, traps, and the fake-controller test method |
| This file | The plan for each item: order, decisions, risks |

## Order

```
0 Test script
└─ 1 Controller menus
   └─ 2 Dialogue owns the controls
      ├─ 3 Walk up and press Triangle ───────────┐
      └─ 4 Slingshot ── [Jah plays it]           │
         └─ 5 Crosshair ── [Jah plays it]        │
            └─ 6 Size and glide                  │
               └─ 7 Cutscene dialogue ◄──────────┘
```

Items 1 and 2 come first because every later check depends on trusting the controller. Item 4 is the riskiest for feel, so it gets a hands-on check before anything is built on it. Item 7 is last because it needs the final character size and the final speaker positions.

## Decisions that apply to everything

- **One local branch per item, one commit per step.** Each branch starts from the one before. A bad step can be undone without losing the item. Nothing is pushed until Jah says so.
- **Rules first, wiring second.** Each item starts with a pure function and its tests, then connects it to the game loop.
- **Work on `OceanWorld.tsx` one step at a time.** Items 2 to 7 all edit this 4,669-line file, so two agents there would collide.
- **Prove the bug before fixing it.** Run the matching baseline check first, so a pass means something.

## Item 0: Test script

**Goal:** one reusable script that drives the game with a fake DualSense.
**Why:** every item needs it. The method already works, but it lives only as a snippet in the spec.
**Steps:** 0.1
**Risk:** low. It adds files under `qa/` only.

## Item 1: Controller menus

**Goal:** a controller can enter, use and leave the Controls screen, and the highlight is always visible.
**Covers:** REQ-001, REQ-002, REQ-003

| Step | What | Size |
|---|---|---|
| 1.1 | Controller works on the Controls screen; Circle closes it | M |
| 1.2 | Recording a new button behaves cleanly | S |
| 1.3 | Remove the debugging UI | S |
| 1.4 | Highlight stays visible after using the mouse | S |

**Approach:** split the one "capture" switch into "screen is open" and "listening for a button". 1.1 fixes the trap by itself, so it ships value even if the rest waits.
**Decision:** do 1.2 before 1.3. Both edit the same file, and it is safer to fix behavior before deleting code around it.
**Main risk:** with the screen no longer blocking everything, a press could leak to the menu below. 1.1 tests all four places that open the screen.

## Item 2: Dialogue owns the controls

**Goal:** nothing in the world reacts while a scene or panel is open.
**Covers:** REQ-004

| Step | What | Size |
|---|---|---|
| 2.1 | Rule: which screens own the input | S |
| 2.2 | The game loop obeys the rule | S |
| 2.3 | Keyboard shortcuts and side panels obey it too | S |

**Approach:** feed the loop neutral input instead of stopping it, so gravity still works. Clear held buttons on the first frame after closing, using the flush that already exists.
**Found while planning:** `App.tsx` handles M, I, B, C, L and Tab on its own and never checks for open dialogue. So M would open the map on top of a scene. 2.3 covers this.
**Main risk:** side panels rely on the loop to close with Options and the touchpad. 2.3 checks each panel.

## Item 3: Walk up and press Triangle

**Goal:** scenes start only on request, next to one visible speaker.
**Covers:** REQ-005

| Step | What | Size |
|---|---|---|
| 3.1 | Rule: who stands at the scene | S |
| 3.2 | Triangle prompt within 4 m, and it wins over other prompts | M |
| 3.3 | Draw exactly one speaker | M |
| 3.4 | Remove automatic opening; play all 17 beats | S |

**Approach:** build the new way in first and remove the old way last. The story can be started at every step in between.
**Checked while planning:** all 17 story spots are on dry, walkable ground, so removing the automatic opening while sailing strands nothing.
**Decisions:**
- At `beat-wc-flashback`, the unrecruited Kaelen already stands on the exact story spot. Use that body and draw no stand-in.
- At `beat-wc-meet-wound`, the recruitable Kaelen stands 29 m away. Leave that one there. The rule is one body at the scene.
- The feast scene is 2 m from the cooking pot. The story prompt hides the cooking prompt until that scene is done.

**Main risk:** a blocked prompt would stall the whole story. 3.4 is not done until all 17 beats have been started and finished.

## Item 4: Slingshot range, latching and momentum

**Goal:** short, deliberate latches that chain into a swing.
**Covers:** REQ-007, REQ-008, REQ-009

| Step | What | Size |
|---|---|---|
| 4.1 | Range grows with level | S |
| 4.2 | Rule: one press, one latch | S |
| 4.3 | The game uses the new latch rule | S |
| 4.4 | Letting go keeps momentum | S |

**Approach:** 4.1 stands alone and fixes the loudest complaint. 4.2 and 4.3 fix the repeat latching. 4.4 turns it into swinging.
**Checked while planning:** at 18 m, 82% to 92% of anchors on every island can start a chain of three latches. The short range should not break chaining.
**Decision:** keep every tuning number (18, 2 per level, 40, fade rates) together at the top of `gomuCombat.ts`, so Jah's feedback is a one-line change.
**Main risk:** feel. Tests cannot judge it, so work stops here until Jah has played it.

## Item 5: Crosshair

**Goal:** the player always sees what R2 will grab.
**Covers:** REQ-010

| Step | What | Size |
|---|---|---|
| 5.1 | Rule: pick the target nearest the center of the screen | S |
| 5.2 | Latch and yank use that target | S |
| 5.3 | Draw the crosshair; remove the teal diamond | M |

**Approach:** change the choice of target first, with the old marker still showing it. Then change how it looks. If something feels off, it is clear which half caused it.
**Decision:** draw the crosshair in HTML, moved directly from the frame loop. It stays sharp at any distance and avoids 60 React updates a second.
**Main risk:** flicker between two close targets. 5.1 includes a 3° stickiness rule and a test for it.

## Item 6: Character size and glide

**Goal:** people are slightly bigger; glide is off but ready to be given to one character.
**Covers:** REQ-011, REQ-012

| Step | What | Size |
|---|---|---|
| 6.1 | People 12% bigger | XS |
| 6.2 | Glide only for characters who have it; nobody does yet | M |
| 6.3 | Remove glide from on-screen text | M |

**Approach:** three independent steps. 6.1 is one number, checked with before and after screenshots from the same spot.
**Decision:** a missing `canGlide` means no, so old saves need no conversion.
**Main risk:** low. The one thing to protect is the double jump in boss fights, which sits right beside the glide code.

## Item 7: Cutscene dialogue

**Goal:** story moments look like scenes, not menus.
**Covers:** REQ-006

| Step | What | Size |
|---|---|---|
| 7.1 | Rule: split a scene's text into short pages | S |
| 7.2 | Rule: find a clear camera angle | S |
| 7.3 | Camera moves in, characters face each other, camera returns | S |
| 7.4 | Bars on, HUD off | S |
| 7.5 | Lower-third text that advances with X | M |

**Approach:** 7.1 and 7.2 are pure rules tested against all 17 beats before anything moves on screen. 7.3 to 7.5 can each be seen and judged alone.
**Decision:** reuse the bars and HUD hiding from the boss ultimate scene, so both kinds of scene match.
**Main risk:** the request was open-ended. After 7.4, show Jah a screenshot before building 7.5.

## What can run in parallel

One agent working in order is the simplest choice. If you want two, these are safe because they add new files or touch files nothing else is using:

- 3.1, 7.1 and 7.2 at any time after item 0.
- 6.3 any time after item 1.

Everything else edits `OceanWorld.tsx`, `input.ts` or `gomuCombat.ts` and must go in order.

## Risks

| Risk | Impact | Plan |
|---|---|---|
| The slingshot passes its tests but feels wrong | High | Jah plays it after item 4 and again after item 5 |
| The story stalls when automatic opening is removed | High | Removed last in item 3; all 17 beats played |
| Input changes break sailing, boss fights or pause | High | Each checkpoint re-tests all three |
| Carried speed throws the player off the map or out of a boss arena | Medium | Boss clamp applies after momentum; checked in 4.4 |
| The cutscene style is not what Jah pictured | Medium | Screenshot review after 7.4 |
| Line numbers in the spec drift | Low | Search by name |

## Open questions for Jah

None of these block item 1. Each has a default that will be used unless you say otherwise.

| Question | Default | Needed by |
|---|---|---|
| Fix the slingshot arm drifting away from the hand? It was not in your narration. | No, leave it | 4.1 |
| Is 18 m at level 2, plus 2 m per level, about right? | Yes, tune after playing | 4.1 |
| Is 12% bigger what you meant by "a little bit bigger, just a tiny"? | Yes | 6.1 |
| Does "debugging part" include the live stick readout as well as the Debug button? | Yes, remove both | 1.3 |

# Agent spec: QA pass 2026-12-26

You are a coding agent working in the `jah-piece` repository. This file tells you how to build the fixes from Jah's QA video. Work through one task at a time, in order.

| File | What it is for |
|---|---|
| This file | How to build it: files, functions, traps, tests |
| `prd.md` | What must be true. Its acceptance criteria are your pass or fail list |
| `docs/product/qa/2026-12-26/stories.md` | What Jah actually said, with exact quotes |
| `tasks/plan.md` and `tasks/todo.md` | Each task split into small steps, with checks to tick off |

If this file and `prd.md` disagree, `prd.md` wins. Say so in your report.

**Status:** scope approved by Jah on 2026-12-26. Task 1 is built.
**Baseline:** `main` at `fc4481c`. Line numbers are from that commit and will drift, so search by name.

## Rules for every task

1. Create one local branch per task, starting from the previous task's branch. Make one commit per step in `tasks/todo.md`. Do not push, open a pull request or merge without Jah's yes. The GitHub repo is public.
2. Work through the tasks in order. Finish one before starting the next. Stop where this file says to stop for Jah.
3. Do not change the areas listed under "DO NOT CHANGE" in `prd.md`.
4. Do not add capabilities no story describes. If a quote is unclear, choose the smallest reading and write down the assumption.
5. Put new rules in pure functions in `src/game/`, with tests beside them. Keep per-frame values in `simWorld`, never in Zustand or React state.
6. Do not commit `.azure-horizon-data/`. It is local save data.
7. If a criterion cannot be met, stop and explain why. Do not loosen it.
8. If you notice an unrelated bug, list it in `qa/REPORT.md` and leave it alone.

## Commands

```bash
npm run dev                              # full app, http://localhost:3000
npx vite --port 5199 --strictPort        # front end only, enough for these tasks
npm run lint                             # typecheck, currently clean
npx tsx --test src/game/*.test.ts        # 124 of 125 pass today
```

The one failing test is `pvpArena.test.ts:268`. It fails on `main` already. Do not fix it here.

## How to test with a fake controller

This method was run against the baseline and works, at about 60 frames per second. Install the stub before the page loads:

```js
await page.addInitScript(() => {
  const buttons = Array.from({ length: 18 }, () => ({ pressed: false, touched: false, value: 0 }));
  window.__pad = { id: 'DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)',
    index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons };
  navigator.getGamepads = () => [window.__pad, null, null, null];
});
```

- Press a button by replacing `window.__pad.buttons[i]`, waiting about 120 ms, then releasing it.
- Button numbers: X 0, Circle 1, Square 2, Triangle 3, L1 4, R1 5, L2 6, R2 7, Options 9, D-pad up/down/left/right 12 to 15.
- `axes` is left stick X, Y, then right stick X, Y. Up is negative.
- Read live state inside the page with `await __mod('/src/game/simState.ts')` for `simWorld`, and `/src/game/store.ts` for `useGameStore`. Do not use a plain `import()`: after an edit it can load a second, blank copy of the state.
- All of this is ready to use in `qa/harness.js`. Run a check file with `node qa/run.mjs qa/<file>.js`, one at a time.

**Reproduced on the baseline.** Run the matching check before you change anything, so you know your test can fail.

| Check | Today | Must become |
|---|---|---|
| Circle, D-pad and X on the Controls screen | Screen stays open | Circle closes it |
| Highlight after closing Controls with the mouse, then D-pad | Moves, but no visible ring | Ring visible |
| Stand near a story marker, press nothing | Scene opens | Nothing opens |
| Hold left stick 3 s with dialogue open | Walks 18.9 m | 0 m |
| Press X in dialogue | Jumps, upward speed 6.9 m/s | No jump |
| Hold R2, tap X four times | 5 latches, 4 different targets | 1 latch |
| Let go of R2 at 20 m/s in mid-air | Speed drops to 0 | At least 70% kept after 0.5 s |
| Farthest target offered at level 2 | 47.9 m; 44% of offers are beyond 18 m | 18 m at most |

## Task 1: Controller menus

**Requirements:** REQ-001, REQ-002, REQ-003 | **Stories:** US-001, US-002, US-003

> "now I can't actually navigate out" (0:07)
> "after I clicked I lost the ability to see where my highlighter went" (0:25)

**Why it breaks.** `rebindCaptureActive` in `src/game/input.ts` does three jobs: it blocks the game, blocks the keyboard, and blocks menu navigation. `ControlsRemapperModal.tsx:145` turns it on whenever the screen is open.

**Build**
- Split it in two. "Controls screen is open" blocks the game and `pollGamepadPauseEdge` / `pollTitleStartEdge`. "Listening for a new button" also blocks `pollMenuNav`.
- In the modal, turn on the first with `open`, and the second only while `listening` is set.
- While either is on, `gomuGrappleHeld` must be false. It reads `prevGamepadButtons[7]` directly, so a stale R2 can leak through.
- Remove the Debug button, diagnostics panel, Copy Debug button, stick readouts and "Press buttons to test". Remove state and handlers nothing else uses. Keep the controller name and the Connect PS5 button.
- Show the highlight whenever the active device is the gamepad. `:focus-visible` alone is not enough after a mouse click. One way is to mirror `getActiveInputDevice()` onto a root `data-` attribute and add a matching `:focus` rule beside the one at `index.css:56`.

**Traps**
- Recording a button turns `useMenuFocusNav` off and on again, which jumps the highlight to the first item. Return it to the row that was just rebound.
- The X press that starts recording must not be recorded as the new button.
- The press that gets recorded must not also navigate or close the screen.

**Tests:** in `controlBindings.test.ts`, cover "open but not listening" (menu navigation works, game input is blocked) and "listening" (both blocked).

## Task 2: Dialogue owns the controls

**Requirement:** REQ-004 | **Stories:** US-004, US-005

> "when the menu is up I shouldn't my character shouldn't move when I use the D stick" (0:43)
> "like hitting X when I was on that screen, I shouldn't have jumped." (0:43)

**Why it breaks.** The loop in `OceanWorld.tsx` never checks `activeStoryBeatModalId`. `StoryBeatModal.tsx` also reads the controller on its own, so one X press reaches both.

**Build**
- Add a pure function that answers "does a screen own the input?" from: story dialogue open, tutorial pop-up open, side panel open, PvP lobby open.
- In the on-foot and sailing loop, call `sampleAndConsume` as usual. If a screen owns the input, replace the result with an all-neutral snapshot.
- On the first frame after the screen closes, call the existing `inputController.flushForTransition()` before sampling. It already ignores buttons and keys that are still held.

**Traps**
- Do not return early from the loop. Gravity runs in it, so a player in mid-air would freeze.
- Side panels depend on the loop to close with Options and the touchpad (`OceanWorld.tsx:1697` to `1713`). Keep that working for panels. Ignore both buttons during story dialogue.
- `App.tsx` handles M, I, B, C, L and Tab by itself, outside the loop. Block them while dialogue is open, or M opens the map over a scene.
- D-pad is also crew swap. Moving through choices must not switch character.
- A flush does not clear a held R2, because held state is read directly. R2 held through the end of a scene must not start a latch.

**Tests:** one for each case of the pure function. Add one that a button held through `flushForTransition` gives no fresh press until it is released.

## Task 3: Walk up and press Triangle

**Requirement:** REQ-005 | **Story:** US-008

> "You should have to actually walk up and engage the person, not just walk up to them and then this automatically pops up." (1:38)

**Why it breaks.** The "Proximity Auto-Trigger" block in `OceanWorld.tsx:3882` opens scenes by distance.

**Build**
- Delete that block. Then remove `autoTriggerCooldown`, `dismissedBeatAnchorId` and `lastAutoTriggeredBeatId` from `simState.ts` and `store.ts` if nothing else uses them.
- Add one talk radius constant, 4 m, in `variations.ts`. Use it for the prompt and for the ring drawn on the ground.
- Within that radius, the story prompt replaces any other prompt, whichever is closer. Label it with the speaker's name.
- In `triggerNearbyInteraction` (`store.ts`), do not open a story scene while `openWorldFight` is set.
- Show exactly one body for the speaker:

| Speaker | Who stands there |
|---|---|
| The character being played, or the captain | Nobody. The ground marker is enough |
| A recruited crewmate | That crewmate, held at the marker. No stand-in |
| A crewmate not yet recruited | One body in their own colors and hat. If the waiting recruit already stands there (`beat-wc-flashback`), use that one |
| Anyone else (Eldon, Marrow, Redwake, Vane) | A stand-in |

**Traps**
- Speakers are plain names in `story.json`, not IDs. Match them to crew by `name`.
- Three places can draw the same person: the stand-in (`OceanWorld.tsx:4338`), the companion list (`OceanWorld.tsx:4254`), and the recruit waiting on the island (`IslandChunk.tsx:805`).
- Stand-ins are drawn only when `anchorKind` is `npc`. Six beats with a real speaker use other kinds. `prd.md` lists them.
- Sailing no longer opens scenes. All 17 spots were checked and are on walkable ground.

**Tests:** prompt priority with a closer crewmate, no scene during a fight, and the speaker table above as a pure function over all 17 beats.

## Task 4: Slingshot range, latching and momentum

**Requirements:** REQ-007, REQ-008, REQ-009 | **Stories:** US-009, US-013, US-010, US-015

> "that range is ridiculous." (3:28)
> "holding R2 I just will automatically latch on to a different tree It should feel like swinging where I have to like click R2 with the right timing to latch on to the next object" (2:48)

**Build: range**
- Add `gomuReach(level)` to `gomuCombat.ts`: `min(40, 18 + 2 * max(0, level - 2))`. Use the active character's level.
- Pass it as `maxDist` everywhere a target is picked: `selectGomuAttachPoint` and the yank's own call to `selectBestGrappleEnemy`.
- Leave the function defaults alone, so existing tests keep their meaning. Leave `GOMU_MAX_LOCK_DISTANCE` in the spring formula, where it limits stretch rather than range.
- Delete the fallback at `OceanWorld.tsx:2288` that attaches to a point 22 m ahead.

**Build: one press, one latch**
- When R2 goes down, save the current target for that press. It may be empty.
- On the ground, start the pull at the existing 0.22 s hold, using the saved target. In the air, start it on the press itself.
- Mark the press as used once it latches, or if it had no target. A used press can keep an existing pull going, but can never start another.
- If a press latched in the air and is released quickly, do not also fire the yank.

**Build: momentum**
- While airborne and not attached, add `playerVel.x` and `playerVel.z` to the horizontal step in the movement block. Fade slowly in the air (keep about 78% after 0.5 s) and quickly on the ground (near zero within 0.3 s). Snap tiny values to zero.
- Apply it before the boss-arena clamp, so the clamp still holds the player in.

**Traps**
- The pull already moves the player by `playerVel`. Do not add it twice in the same frame.
- `GomuR2State` has its starting value in two places in `simState.ts`. Update both.
- `playerVel.x` and `.z` never fade today. In testing, 25.9 m/s was still stored 1.5 seconds after landing, and it feeds the next pull and the camera's field of view.

**Tests:** reach at levels 1, 2, 3, 5, 8, 13 and 20. For the gesture: hold with jumps, press with no target, target appearing mid-hold, press in the air, and all four existing ground gestures.

**Stop here for Jah.** Feel needs a real DualSense. Report the range, fade and hold numbers so they are easy to tune.

## Task 5: Crosshair

**Requirement:** REQ-010 | **Story:** US-011

> "like a crosshair type indicator just to make it a little bit more easy to see what I'm about to latch on to" (2:48)

**Build**
- Add a pure target picker that uses the camera's position and direction. A target must be within reach, in front of the player, on screen, and within 25° of the center. The one closest to the center wins.
- Add stickiness: keep the current target unless another is closer to the center by 3° or more.
- A locked-on enemy within reach always wins, even off screen.
- Use this one result for the crosshair, the latch and the yank. Replace the current facing-based picks.
- Draw the reticle and bracket as an HTML overlay. Move the bracket by setting its style from the frame loop through a ref.
- Remove the teal diamond (`gomuSoftLockRef`).

**Traps**
- Phone portrait is much narrower than 25° at the sides. Check the on-screen position as well as the angle.
- The existing helpers and their tests expect a facing direction. Add a new function instead of changing what they mean.
- Hide the overlay in dialogue, menus and sailing, and for characters without the slingshot.

**Tests:** center beats nearest, off-screen rejected, out-of-reach rejected, stickiness, locked enemy wins, and no target gives an empty result.

**Stop here for Jah.** This also needs a hands-on check.

## Task 6: Character size and glide

**Requirements:** REQ-011, REQ-012 | **Stories:** US-006, US-012, US-014

> "Maybe we can make the people a little bit bigger, just a tiny" (1:11, captions)
> "We can get rid of glide for now. It should be a character specific thing" (3:33)

**Build**
- Set `CHARACTER_SCALE` in `simState.ts` to 0.56. The arm, hit and focus heights derive from it.
- Add an optional `canGlide` to `CrewMemberData`. Missing means no, so old saves need no migration. Do not set it for anyone.
- Gate the glide toggle (`OceanWorld.tsx`, the `!activeBossRuntime` branch after the boss double jump) on the active character's `canGlide`.
- Remove glide from player-facing text: `controlBindings.ts` lines 207 and 208, `tutorialEngine.ts:101`, `GameHud.tsx:1765`, `buildables.json` lines 6 and 65, `items.json:34`.

**Traps**
- Keep the glide physics and the glider model. They are switched off, not deleted.
- "Glides" in `story.json:661` is about the ship. Leave it.
- Do not change camera distance to compensate for the new size.

**Tests:** glide is off for all 8 crew, on for one test character with the flag, and off for a save without the field.

## Task 7: Cutscene dialogue

**Requirement:** REQ-006 | **Story:** US-007

> "We need to figure out cutscene dialogue at least, or at least it pops to something more cinematic." (1:28)

**Build**
- Reuse the letterbox pattern from the boss ultimate scene (`GameHud.tsx:2001`), and hide the HUD the same way that scene does.
- Add a pure function that returns a camera position and look-at point for a player and a speaker. Try a few angles, and pick the first that is above terrain and clear of trees and buildings.
- Blend into that view within 0.8 s and back within 0.6 s. With `uiPrefs.reducedMotion`, cut instead.
- Restyle `StoryBeatModal` as a lower-third panel. Show the narrative in pages of up to two sentences, then subtext and wound text, then the choices.
- X completes a line, then advances. Choices appear only after the last page.

**Traps**
- Scenes can be opened from the campaign drawer while the speaker is far away. If the speaker is more than 12 m away, frame only the player.
- Keep the `data-testid`, the disabled-choice handling, the encounter launch buttons and the dice result.
- `StoryBeatModal` picks the first enabled choice when it opens. An X press that advances text must never also pick a choice.

**Tests:** page splitting loses no text for all 17 beats, and the camera function stays above terrain for all 17.

## Known gaps

Jah did not ask for these. Do not build them. Say so if your code forces a decision.

- What a missed slingshot press looks or sounds like.
- How a player gets down safely from height once glide is off.
- Which characters get glide later.
- The slingshot arm drifting away from the hand. It is under Deferred in `prd.md`, waiting for Jah's yes.

## Finish each task

1. Typecheck is clean, and there are no new test failures.
2. Every acceptance criterion for the task's requirements passes in the browser, with a screenshot saved as `qa/<task>-<REQ>.png`.
3. The main flow works at 964x720 and 390x844, with no console errors.
4. `qa/REPORT.md` has one row per criterion: requirement, criterion, before, after, pass or fail, evidence.
5. Your report says what changed, what you assumed, and what you could not verify.

Then go on to the next task, unless this file says to stop for Jah.

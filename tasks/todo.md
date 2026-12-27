# Task list: QA pass 2026-12-26

Plan and reasons: `tasks/plan.md`. How to build: `docs/product/specs/qa-2026-12-26-agent-spec.md`. Full criteria: `prd.md`.

**Every step also needs:** `npm run lint` clean, no new test failures (`pvpArena.test.ts:268` already fails on `main`), no console errors, one commit, and rows in `qa/REPORT.md`.

**Sizes:** XS is 1 file, S is 1 to 3, M is 3 to 5.

## Item 0: Test script

### [x] 0.1 Add a reusable fake-controller script

Turn the spec's snippet into a script that starts the game, presses buttons and reads live state.

**Acceptance criteria:**
- [x] It can press and hold any button, move both sticks, and read position, speed, latch target and open scene.
- [x] It re-runs the 8 baseline checks in the spec's table and prints today's values.
- [x] It writes nothing outside `qa/`.

**Verification:**
- [x] Run it on untouched `main`; the results match the spec's "Today" column

**Depends on:** None | **Size:** S

**Files:** `qa/run.mjs`, `qa/harness.js`, `qa/baseline.js`. Run with `node qa/run.mjs qa/baseline.js`.

## Item 1: Controller menus (REQ-001, REQ-002, REQ-003)

### [x] 1.1 Controller works on the Controls screen

Separate "screen is open" from "listening for a button", so menu navigation works while the game stays blocked.

**Acceptance criteria:**
- [x] Circle closes the screen; D-pad, left stick and X work on it.
- [x] The game and the menu below ignore every press, including the one that closes it.
- [x] Works from all four places that open it: title, slate menu, arena HUD and arena pause.

**Verification:**
- [x] Tests pass: `npx tsx --test src/game/controlBindings.test.ts`
- [x] Browser: baseline check "Circle on the Controls screen" now closes it

**Depends on:** 0.1 | **Size:** M

**Files:** `src/game/input.ts`, `src/components/ControlsRemapperModal.tsx`, `src/game/controlBindings.test.ts`

### [x] 1.2 Recording a new button behaves cleanly

Handle the edges of rebinding now that navigation is live.

**Acceptance criteria:**
- [x] The X press that starts recording is not recorded.
- [x] The recorded press does not also navigate or close the screen.
- [x] Afterwards the highlight is on the row that was rebound.

**Verification:**
- [x] Tests pass: `npx tsx --test src/game/controlBindings.test.ts`
- [x] Browser: rebind Dodge to L1, then back to Circle

**Depends on:** 1.1 | **Size:** S

**Files:** `src/components/ControlsRemapperModal.tsx`, `src/hooks/useMenuFocusNav.ts`, `src/game/controlBindings.test.ts`

### [x] 1.3 Remove the debugging UI

Delete the tester strip's debug parts and any code only they used.

**Acceptance criteria:**
- [x] Debug button, diagnostics panel, Copy Debug, stick readouts and "Press buttons to test" are gone.
- [x] The controller name shows when connected; Connect PS5 shows when not.
- [ ] Presets, sliders, rebinding and Copy/Import JSON still work. (All but Copy/Import contents checked.)

**Verification:**
- [x] Search finds no leftover diagnostics state, handlers or imports in the file
- [x] Browser: screenshot with and without a controller

**Depends on:** 1.2 | **Size:** S

**Files:** `src/components/ControlsRemapperModal.tsx`

### [x] 1.4 Highlight stays visible after using the mouse

Show the ring whenever the controller is the active device.

**Acceptance criteria:**
- [x] After closing Controls with the mouse, one D-pad press shows a ring on exactly one button.
- [x] Moving the mouse alone does not add stray rings.

**Verification:**
- [x] Browser: baseline check "highlight after mouse" now shows a ring
- [x] Check the title, pause and slate menus

**Depends on:** 1.1 | **Size:** S

**Files:** `src/index.css`, `src/App.tsx`

### Checkpoint after item 1

- [x] Open, use and leave every menu with no mouse.
- [x] Pause and resume still work in exploration, sailing and a fight.
- [x] Item 1 is committed on its own local branch. Not pushed.

## Item 2: Dialogue owns the controls (REQ-004)

### [x] 2.1 Rule: which screens own the input

A pure function that says yes when story dialogue, a tutorial pop-up, a side panel or the PvP lobby is open, plus an all-neutral input value.

**Acceptance criteria:**
- [x] Yes for each of the four screens alone; no when none is open.
- [x] The neutral value has no movement, camera, buttons or held R2.

**Verification:**
- [x] Tests pass: `npx tsx --test src/game/inputOwnership.test.ts`

**Depends on:** 0.1 | **Size:** S

**Files:** `src/game/inputOwnership.ts`, `src/game/inputOwnership.test.ts`

### [x] 2.2 The game loop obeys the rule

Swap in neutral input while a screen owns it, and clear held buttons on the first frame after it closes.

**Acceptance criteria:**
- [x] Holding the stick for 3 s in dialogue moves the player 0 m; X, R2 and D-pad do nothing in the world.
- [x] Choosing with X or closing with Circle never jumps or dodges, even if held; the next fresh X jumps.
- [x] Opening a scene in mid-air still lets the player land.

**Verification:**
- [x] Browser: baseline checks "hold left stick" and "press X in dialogue" now give 0 m and no jump

**Depends on:** 1.1, 2.1 | **Size:** S

**Files:** `src/scene/OceanWorld.tsx`

### [ ] 2.3 Keyboard shortcuts and side panels obey it too

Cover the input paths outside the loop.

**Acceptance criteria:**
- [ ] With dialogue open, M, I, B, C, L and Tab do nothing; Escape still closes it.
- [ ] Every side panel still closes with Options, Circle and Escape, and the map with the touchpad.
- [ ] W, A, S, D, Space and Enter pass the same checks as the controller.

**Verification:**
- [ ] Browser: open and close each panel both ways

**Depends on:** 2.2 | **Size:** S

**Files:** `src/App.tsx`, `src/scene/OceanWorld.tsx`

### Checkpoint after item 2

- [ ] The character never moves behind an open screen.
- [ ] Sailing, a normal fight and a boss fight still respond normally.
- [ ] Item 2 is committed on its own local branch. Not pushed.

## Item 3: Walk up and press Triangle (REQ-005)

### [ ] 3.1 Rule: who stands at the scene

A pure function that takes a beat and the crew, and returns nobody, a crewmate, the waiting recruit, or a stand-in.

**Acceptance criteria:**
- [ ] Gives the expected answer for all 17 beats, with Kaelen both recruited and not.
- [ ] The captain, or whoever is being played, returns nobody.

**Verification:**
- [ ] Tests pass: `npx tsx --test src/game/storySpeaker.test.ts`

**Depends on:** 0.1 | **Size:** S

**Files:** `src/game/storySpeaker.ts`, `src/game/storySpeaker.test.ts`

### [ ] 3.2 Triangle prompt within 4 m

Show the story prompt within 4 m and let it win over closer prompts.

**Acceptance criteria:**
- [ ] At 3.5 m the prompt names the speaker and Triangle opens the scene; at 4.5 m neither happens.
- [ ] It wins over a crewmate standing closer.
- [ ] It does not open a scene during a fight.

**Verification:**
- [ ] Tests pass: `npx tsx --test src/game/rules.test.ts`
- [ ] Browser: test with Kaelen recruited and standing next to the player

**Depends on:** 2.2 | **Size:** M

**Files:** `src/game/variations.ts`, `src/scene/OceanWorld.tsx`, `src/game/store.ts`, `src/game/rules.test.ts`

### [ ] 3.3 Draw exactly one speaker

Use the rule from 3.1 to draw or hold the right body.

**Acceptance criteria:**
- [ ] The six beats that have no speaker body today now have one.
- [ ] A recruited speaker waits at the marker while the scene is available, then goes back to following.
- [ ] The speaker is never drawn twice at the scene.

**Verification:**
- [ ] Browser: screenshot each of the six beats, plus the Kaelen beat after recruiting Kaelen

**Depends on:** 3.1, 3.2 | **Size:** M

**Files:** `src/scene/OceanWorld.tsx`, `src/scene/IslandChunk.tsx`

### [ ] 3.4 Remove automatic opening

Delete the distance trigger and the leftover state it used.

**Acceptance criteria:**
- [ ] No scene opens by itself on foot, while sailing, or after Set Sail.
- [ ] All 17 beats can be started and finished.
- [ ] Opening a beat from the campaign drawer still works.

**Verification:**
- [ ] Search finds no `autoTriggerCooldown`, `dismissedBeatAnchorId` or `lastAutoTriggeredBeatId`
- [ ] Browser: walk through all 17 beats

**Depends on:** 3.3 | **Size:** S

**Files:** `src/scene/OceanWorld.tsx`, `src/game/simState.ts`, `src/game/store.ts`

### Checkpoint after item 3

- [ ] The first arc can be played from start to finish.
- [ ] Recruiting, crafting, cooking, docking and chests still show their prompts.
- [ ] Item 3 is committed on its own local branch. Not pushed.

## Item 4: Slingshot (REQ-007, REQ-008, REQ-009)

### [ ] 4.1 Range grows with level

Add the reach rule and pass it everywhere a target is picked.

**Acceptance criteria:**
- [ ] 18 m at level 2, 20 at 3, 24 at 5, 30 at 8, 40 at 13 and above.
- [ ] It limits pull, yank, both double-tap moves and a locked enemy.
- [ ] With nothing in reach, R2 attaches to nothing.

**Verification:**
- [ ] Tests pass: `npx tsx --test src/game/gomuCombat.test.ts`
- [ ] Browser: baseline check "farthest target" now gives 18 m or less

**Depends on:** 2.2 | **Size:** S

**Files:** `src/game/gomuCombat.ts`, `src/game/gomuCombat.test.ts`, `src/scene/OceanWorld.tsx`

### [ ] 4.2 Rule: one press, one latch

Extend the R2 gesture so each press remembers its target and can start only one pull.

**Acceptance criteria:**
- [ ] A hold with jumps gives one latch; a press with no target gives none, even if one appears later.
- [ ] In the air the latch starts on the press, and a quick release does not also yank.
- [ ] All four ground gestures work as before.

**Verification:**
- [ ] Tests pass: `npx tsx --test src/game/gomuCombat.test.ts`

**Depends on:** 4.1 | **Size:** S

**Files:** `src/game/gomuCombat.ts`, `src/game/gomuCombat.test.ts`, `src/game/simState.ts`

### [ ] 4.3 The game uses the new latch rule

Start pulls from the press's saved target instead of whatever is nearby.

**Acceptance criteria:**
- [ ] Holding R2 and tapping X four times gives one latch.
- [ ] Release and press again latches the target marked at that press.
- [ ] R2 held through the end of a scene does not latch.

**Verification:**
- [ ] Browser: baseline check "hold R2, tap X four times" now gives 1

**Depends on:** 4.2 | **Size:** S

**Files:** `src/scene/OceanWorld.tsx`

### [ ] 4.4 Letting go keeps momentum

Carry sideways speed through the air after release, and clear it on landing.

**Acceptance criteria:**
- [ ] At least 70% of the speed is left 0.5 s after a mid-air release, and the stick can steer.
- [ ] It stops within 0.3 s of landing, with no leftover speed.
- [ ] It never leaves the map or a boss arena, and three latches can be chained at level 2.

**Verification:**
- [ ] Tests pass: `npx tsx --test src/game/gomuCombat.test.ts`
- [ ] Browser: baseline check "let go at 20 m/s"
- [ ] Browser: swing toward the edge of a boss arena

**Depends on:** 4.3 | **Size:** S

**Files:** `src/game/gomuCombat.ts`, `src/game/gomuCombat.test.ts`, `src/scene/OceanWorld.tsx`

### Checkpoint after item 4

- [ ] **STOP. Jah plays it on a real DualSense** and approves, or gives new numbers.
- [ ] Boss fights, gears and the Gatling combo still work.
- [ ] Item 4 is committed on its own local branch. Not pushed.

## Item 5: Crosshair (REQ-010)

### [ ] 5.1 Rule: target nearest the center of the screen

A pure picker based on the camera, not the way the character faces.

**Acceptance criteria:**
- [ ] Nearest the center wins over nearest the player.
- [ ] Rejects targets that are off screen, out of reach or behind the player.
- [ ] Keeps its choice unless another is closer to the center by 3° or more; a locked enemy in reach always wins.

**Verification:**
- [ ] Tests pass: `npx tsx --test src/game/gomuCombat.test.ts`

**Depends on:** 4.4 | **Size:** S

**Files:** `src/game/gomuCombat.ts`, `src/game/gomuCombat.test.ts`

### [ ] 5.2 Latch and yank use that target

Replace the facing-based picks. The old teal marker now shows the new choice.

**Acceptance criteria:**
- [ ] The marked object is the one latched, 20 times out of 20.
- [ ] Turning only the camera changes the target.

**Verification:**
- [ ] Browser: compare the marked and latched target over 20 presses

**Depends on:** 5.1 | **Size:** S

**Files:** `src/scene/OceanWorld.tsx`

### [ ] 5.3 Draw the crosshair

Add the center reticle and target bracket, then remove the teal diamond.

**Acceptance criteria:**
- [ ] The bracket shows over scenery at 24 to 64 px; with no target the reticle changes shape.
- [ ] Hidden in dialogue, menus and sailing, and for characters without the slingshot.
- [ ] The teal diamond is gone; story diamonds are unchanged.

**Verification:**
- [ ] Browser: screenshots against pink trees, orange trees, snow and a building, at 964x720 and 390x844
- [ ] No React updates per frame while swinging

**Depends on:** 5.2 | **Size:** M

**Files:** `src/components/SlingshotReticle.tsx`, `src/App.tsx`, `src/scene/OceanWorld.tsx`

### Checkpoint after item 5

- [ ] **STOP. Jah checks the crosshair on a real DualSense.**
- [ ] Combat lock-on still works.
- [ ] Item 5 is committed on its own local branch. Not pushed.

## Item 6: Character size and glide (REQ-011, REQ-012)

### [ ] 6.1 People 12% bigger

Change `CHARACTER_SCALE` from 0.5 to 0.56.

**Acceptance criteria:**
- [ ] Player, crew, story characters, recruits and enemies all grow equally.
- [ ] Feet touch the ground, the arm starts at the hand, and hits land on the body.
- [ ] World and camera distance are unchanged.

**Verification:**
- [ ] Tests pass: `npx tsx --test src/game/*.test.ts`
- [ ] Browser: before and after screenshots from the same spot

**Depends on:** 5.3 | **Size:** XS

**Files:** `src/game/simState.ts`

### [ ] 6.2 Glide only for characters who have it

Add an optional `canGlide`, off for everyone, and check it before gliding.

**Acceptance criteria:**
- [ ] X in mid-air does nothing for all 8 crew and costs no stamina.
- [ ] Turning it on for one test character gives glide to that character only.
- [ ] Boss double jump still works, and an old save loads with glide off.

**Verification:**
- [ ] Tests pass: `npx tsx --test src/game/rules.test.ts`
- [ ] Browser: jump twice in exploration and in a boss fight

**Depends on:** 5.3 | **Size:** M

**Files:** `src/data/schema.ts`, `src/game/gomuCombat.ts`, `src/scene/OceanWorld.tsx`, `src/game/rules.test.ts`

### [ ] 6.3 Remove glide from on-screen text

Update the labels and descriptions that still offer it.

**Acceptance criteria:**
- [ ] No glide wording in the controls list, tutorial, on-screen jump button, ramp, tower or canvas.
- [ ] The story line about the ship gliding is unchanged.

**Verification:**
- [ ] Search for "glid" finds only code, the ship line and the glider model
- [ ] Tests pass: `npx tsx --test src/game/*.test.ts`

**Depends on:** 1.3 | **Size:** M

**Files:** `src/game/controlBindings.ts`, `src/game/tutorialEngine.ts`, `src/components/GameHud.tsx`, `src/data/buildables.json`, `src/data/items.json`

### Checkpoint after item 6

- [ ] Swinging still feels right at the new size.
- [ ] Item 6 is committed on its own local branch. Not pushed.

## Item 7: Cutscene dialogue (REQ-006)

### [ ] 7.1 Rule: split text into short pages

A pure function that turns a beat into pages of up to two sentences.

**Acceptance criteria:**
- [ ] Joining the pages gives back the original text for all 17 beats.
- [ ] Subtext and wound text are included, before the choices.

**Verification:**
- [ ] Tests pass: `npx tsx --test src/game/dialoguePages.test.ts`

**Depends on:** 0.1 | **Size:** S

**Files:** `src/game/dialoguePages.ts`, `src/game/dialoguePages.test.ts`

### [ ] 7.2 Rule: find a clear camera angle

A pure function that frames two people and avoids terrain, trees and buildings.

**Acceptance criteria:**
- [ ] For all 17 beats, the camera is above ground and outside every obstacle.
- [ ] With no speaker, or one more than 12 m away, it frames only the player.

**Verification:**
- [ ] Tests pass: `npx tsx --test src/game/storyCamera.test.ts`

**Depends on:** 0.1 | **Size:** S

**Files:** `src/game/storyCamera.ts`, `src/game/storyCamera.test.ts`

### [ ] 7.3 Camera moves in and back

Use that angle while a scene is open.

**Acceptance criteria:**
- [ ] In within 0.8 s, back behind the player within 0.6 s.
- [ ] Player and speaker face each other.
- [ ] With reduced motion on, it cuts instead.

**Verification:**
- [ ] Browser: open and close a scene with reduced motion on and off

**Depends on:** 3.4, 6.1, 7.2 | **Size:** S

**Files:** `src/scene/OceanWorld.tsx`

### [ ] 7.4 Bars on, HUD off

Match the look of the boss ultimate scene.

**Acceptance criteria:**
- [ ] Bars show at top and bottom while a scene is open.
- [ ] Hearts, minimap, hints and quest tracker are hidden, then return.

**Verification:**
- [ ] Browser: screenshot at 964x720 and 390x844
- [ ] **Show Jah the screenshot before starting 7.5**

**Depends on:** 7.3 | **Size:** S

**Files:** `src/components/GameHud.tsx`, `src/components/StoryBeatModal.tsx`

### [ ] 7.5 Lower-third text that advances with X

Restyle the dialogue and page through it.

**Acceptance criteria:**
- [ ] The text area uses at most 35% of the height at 964x720 and covers neither face.
- [ ] X completes a line, then advances; it never picks a choice by accident.
- [ ] Choices still show check, difficulty and reward; encounter buttons and dice results still work.

**Verification:**
- [ ] Browser: play all 17 beats, one screenshot each
- [ ] Check with controller and keyboard

**Depends on:** 7.1, 7.4 | **Size:** M

**Files:** `src/components/StoryBeatModal.tsx`

### Checkpoint after item 7

- [ ] All 12 requirements have rows in `qa/REPORT.md`.
- [ ] Jah repeats the video's route, title screen to mountain, with only the controller.
- [ ] Item 7 is committed on its own local branch. Not pushed.

# Jah Piece: QA pass 2026-12-26 — PRD

Status: Draft, needs Jah's scope approval | Version: 2 | Date: 2026-12-26
Source: `jah piece (Window) 2026-12-26 06.10 PM.mp4` (4:05, PS5 DualSense, narrated by Jah)
Code baseline: `main` at `fc4481c`. All file and line references are to that commit.
Goal: make controller play trustworthy (menus, dialogue) and make the slingshot feel like timed swinging.

How to read the evidence: quotes come from the narration, cross-checked against the captions burned into the video. "Cause" lines come from reading the code. The main bugs in Phases 1 to 4 were then reproduced on the baseline with a simulated controller.

Version 2 splits three stories to match `docs/product/qa/2026-12-26/stories.md` (new: US-013, US-014, US-015). Requirements and phases are unchanged. How to build it is in `docs/product/specs/qa-2026-12-26-agent-spec.md`.

## Out of scope

- Do not change world, island, tree or building scale. Jah said the world "feels big enough".
- Do not change the default camera distance, pitch or follow behavior outside dialogue scenes.
- Do not add voice acting, lip sync, or hand-animated cutscenes. The cinematic work here is framing and presentation only.
- Do not rewrite story text, choices, skill checks or rewards.
- Do not delete the glide physics or the glider model. Glide is being switched off, not removed.
- Do not give any character glide in this cycle.
- Do not add new slingshot moves, gears or damage changes. Keep tap to yank, hold to pull, double-tap variants.
- Do not make the slingshot button remappable in this cycle.
- Do not touch sailing, naval combat, turn-based combat, escape mode or PvP, except where a shared input fix reaches them.
- Do not fix unrelated bugs found along the way. List them in `qa/REPORT.md`.

## Problem and goals

**Problem.** Three things broke the session. The controller got stuck in the Controls screen, so Jah had to use the mouse (0:07 to 0:25). Dialogue opened by itself, and the character kept walking and jumping behind it (0:45 to 1:08, 1:36 to 1:50). The slingshot reached "ridiculous" distances, grabbed new targets without a fresh press, and did not show what it would grab (2:00 to 3:34).

**Goals for this cycle**

| # | Goal | Measure |
|---|---|---|
| G1 | A controller alone can enter and leave every menu touched here | 0 mouse clicks needed in the Phase 1 and 2 checks |
| G2 | Open dialogue fully owns the controls | 0 m of movement and 0 jumps while dialogue is open |
| G3 | Story scenes start only when the player asks | 0 automatic openings across all 17 story beats |
| G4 | Slingshot reach is short early and grows with level | 18 m at level 2, down from 48 m (scenery) and 75 m (enemies) |
| G5 | Each latch is a deliberate, visible, timed press | 1 press gives at most 1 latch, always on the marked target |

**Done** means every acceptance criterion passes, and Jah has played Phases 4 and 5 on a real DualSense and approved the feel.

## Users and stories

One user: the player on a PS5 controller. Jah is both the tester and the decision maker.

| ID | Story | Evidence |
|---|---|---|
| US-001 | As a player, I want to leave the Controls screen with my controller, so that I am not stuck. | 0:07 "now I can't actually navigate out" |
| US-002 | As a player, I want the controller debugging UI gone, so that the screen is clean. | 0:15 "we can remove this debugging part" |
| US-003 | As a player, I want to always see which button is highlighted, so that I know what X will press. | 0:33 "after I clicked I lost the ability to see where my highlighter went, but that's okay" |
| US-004 | As a player, I want my character to stay still while a menu is up, so that the stick only moves the highlight. | 0:50 "when the menu is up… my character shouldn't move" |
| US-005 | As a player, I want X in dialogue to only select, so that I do not jump. | 1:04 "hitting X when I was on that screen, I shouldn't have jumped" |
| US-006 | As a player, I want people slightly bigger, so that they read better in the world. | 1:10 "the size is pretty good. Maybe we can make the people a little bit bigger, just a tiny…" |
| US-007 | As a player, I want dialogue to feel like a cutscene, so that story moments land. | 1:28 "figure out cutscene dialogue at least… pops to something more cinematic" |
| US-008 | As a player, I want to walk up to someone and press Triangle to talk, so that talking is my choice. | 1:38 "You should have to walk up and hit triangle" |
| US-009 | As a player, I want a short slingshot range early, so that I cannot latch onto far-away buildings. | 2:03 "reduce the range… for early levels"; 3:29 "that range is ridiculous. Shouldn't be able to latch onto that building from that far away" |
| US-010 | As a player, I want to press R2 again for each latch, so that holding does not grab another tree. | 2:34 "hit click R2 again, or click and hold R2" |
| US-011 | As a player, I want a crosshair on what I am about to grab, so that I can aim. | 3:05 "I can't really see the indicator… more like an iron sight, like a crosshair type indicator" |
| US-012 | As a player, I want glide gone for now, so that it is out of the way. | 3:41 "We can get rid of glide for now" |
| US-013 | As a player, I want slingshot range to grow as I level up, so that leveling lets me shoot further. | 2:12 "increasing levels will allow you to like shoot further" |
| US-014 | As a player, I want glide to belong to specific characters, so that not everyone can do it. | 3:45 "It should be a character specific thing" |
| US-015 | As a player, I want to time my R2 press to catch the next object, so that it feels like swinging. | 2:56 "click R2 with the right timing to latch on to the next object" |

## Technical context

- **Stack:** React 19, Three.js through React Three Fiber, Zustand, Vite, TypeScript.
- **Run:** `npm run dev`, then `http://localhost:3000`.
- **Typecheck:** `npm run lint`. Baseline: clean.
- **Tests:** `npx tsx --test src/game/*.test.ts` (there is no `test` script). Baseline: 124 of 125 pass. The one failure already exists on `main`: `pvpArena.test.ts:268`, "Burst knockback should launch much farther than basic".
- **Where things live:** 3D game loop in `src/scene/OceanWorld.tsx`; per-frame state in `src/game/simState.ts`; app state in `src/game/store.ts`; controller input in `src/game/input.ts`; slingshot rules in `src/game/gomuCombat.ts`; menu navigation in `src/hooks/useMenuFocusNav.ts`.
- **Constraint:** per-frame values belong in `simWorld`, not in Zustand or React state. The HUD syncs only about 6 times a second.
- **Constraint:** put new rules in pure functions in `src/game/` with tests beside them, as `gomuCombat.ts` does.
- **Git:** one local branch per phase, one commit per step in `tasks/todo.md`. Nothing is pushed or merged without Jah's approval.
- **Do not commit** `.azure-horizon-data/`. It is local save data that happens to be tracked.

## Non-functional requirements

- **Performance:** no new per-frame React renders or Zustand writes. No visible frame-rate drop while swinging.
- **Accessibility:** when the reduced-motion preference is on, dialogue camera moves become cuts. The crosshair must differ by shape as well as color.
- **Input parity:** every controller fix here must also hold for keyboard.
- **Saves:** existing saves must still load.
- **Security and compliance:** no requirement stated.

## Design direction

- **Dialogue:** the world stays visible, with the speaker framed and the text in the lower third. Today it is a large card that covers the player and most of the scene.
- **Crosshair:** a small, quiet center reticle that snaps a clear bracket onto the target. It replaces the small teal diamond, which looks like the story waypoint diamonds and is hidden by treetops.
- **Swinging:** latch, pull, release, carry through the air, then time the next press.

## Requirements

### REQ-001: The controller can operate and leave the Controls screen
- **from:** [US-001] | **priority:** P0 | **confidence:** high
- **statement:** The Controls screen must respond to the controller whenever it is not actively recording a new button.
- **cause:** `ControlsRemapperModal.tsx:145` turns on "rebind capture" for as long as the screen is open. `input.ts:688` ignores all menu navigation while capture is on.
- **acceptance criteria:**
  - Circle closes the screen and returns the highlight to the button that opened it.
  - D-pad and left stick move the highlight. X activates it, including the close button and Done.
  - While a row is waiting for a new button, the next press is recorded and does not navigate or close.
  - The menu or game underneath does not react to any press while the screen is open, or to the press that closes it.
  - All of this holds from every place the screen can be opened: title, pause, slate menu and in-game HUD.

### REQ-002: Controller debugging UI is removed
- **from:** [US-002] | **priority:** P1 | **confidence:** high
- **statement:** Players must not see testing or diagnostic tools on the Controls screen.
- **acceptance criteria:**
  - The Debug button, diagnostics panel, Copy Debug button, stick readouts and "Press buttons to test" text are gone.
  - The connected controller's name still shows.
  - With no controller connected, the Connect PS5 button still shows and still works.
  - Presets, prompt style, deadzone, camera speed, invert Y, rebinding, and Copy/Import JSON still work.

### REQ-003: The highlight is always visible when using a controller
- **from:** [US-003] | **priority:** P2 | **confidence:** high
- **statement:** Switching from mouse back to controller must bring the highlight back.
- **cause:** the ring is styled only with `:focus-visible` (`index.css:56`), which the browser suppresses after a mouse click. Reproduced: after closing Controls with the mouse, the D-pad moves the highlight but no ring shows.
- **acceptance criteria:**
  - On the title screen, click empty space with the mouse, then press any D-pad direction. Exactly one button shows the highlight ring.
  - Closing the Controls screen with a mouse click, then pressing the D-pad, also shows the ring.

### REQ-004: Open menus and dialogue own the controls
- **from:** [US-004, US-005] | **priority:** P0 | **confidence:** high
- **statement:** While story dialogue, a tutorial pop-up or a side panel is open, input must reach only that screen.
- **cause:** the game loop checks `activePanel` for some actions but never checks `activeStoryBeatModalId`. Movement and jump have no check. The dialogue and the game loop also read the same X press separately.
- **acceptance criteria:**
  - With dialogue open, holding the left stick for 3 seconds moves the highlight and moves the character 0 m.
  - With dialogue open, these do nothing in the world: right stick, X, Square, Triangle, Circle, R1, R2, L1, L2, D-pad crew swap, sprint, Options and touchpad.
  - Pressing X to choose, or Circle to close, does not make the character jump or dodge, even if the button stays held.
  - After the dialogue closes, the next fresh X press jumps normally.
  - If dialogue opens in mid-air, the character finishes falling and lands.
  - The same checks pass with W, A, S, D, Space and Enter.

### REQ-005: Talking requires walking up and pressing Triangle
- **from:** [US-008] | **priority:** P0 | **confidence:** high
- **statement:** A story scene must open only when the player presses Interact near the speaker.
- **cause:** `OceanWorld.tsx:3882-3907` opens scenes by distance alone (7.5 to 8.5 m on foot, 16 m while sailing). A Triangle prompt already exists at line 4091, but the automatic opening gets there first.
- **acceptance criteria:**
  - No story scene opens by itself on foot, while sailing, or right after Set Sail.
  - Within 4 m of the speaker, the prompt shows the Triangle icon and the speaker's name. Triangle opens the scene.
  - Beyond 4 m, Triangle does not open the scene.
  - Within 4 m, the story prompt wins over the "Talk / Order" prompt of a crewmate standing closer. Without this, a following crewmate can block the story.
  - Triangle does not open a story scene during a fight.
  - When the speaker is someone other than the player's captain, exactly one body for that speaker stands at the scene. Six beats have no body today: `beat-wc-land`, `beat-wc-resolution`, `beat-wc-feast-react`, `beat-ss-land`, `beat-ss-resolution`, `beat-ss-departure`. Kaelen appears twice at 1:39, once as crew and once as the story stand-in.
  - When the speaker is the player's captain, the existing ground marker is the thing to walk up to.
  - All 17 beats can still be started and completed. Opening a beat from the campaign drawer still works.

### REQ-006: Dialogue is presented as a cutscene
- **from:** [US-007] | **priority:** P1 | **confidence:** medium, because the request was open-ended
- **statement:** Opening a story scene must shift from gameplay view to a framed scene.
- **acceptance criteria:**
  - On open, bars appear at the top and bottom, and the gameplay HUD (hearts, minimap, hints, quest tracker) is hidden.
  - Within 0.8 seconds the camera frames the speaker and the player, and the two face each other. Neither is covered by the text.
  - If there is no separate speaker, the camera frames the player and the location.
  - The speaker's name and line sit in the lower third and use no more than 35% of the screen height at 964x720.
  - Lines advance with X. Choices appear only after the last line. The first X press on a line that is still revealing completes it.
  - Choices still show their skill check, difficulty and rewards. All existing text, including character wound panels, is still reachable.
  - On close, the HUD returns and the camera is back behind the player within 0.6 seconds.
  - With reduced motion on, camera moves are instant cuts.
  - The camera does not end up inside terrain, a tree or a building in any of the 17 beats.

### REQ-007: Slingshot range is short and grows with level
- **from:** [US-009, US-013] | **priority:** P0 | **confidence:** high on the need, medium on the numbers
- **statement:** Slingshot reach must depend on the active character's level, for both scenery and enemies.
- **cause:** reach is fixed at 48 m for scenery (`gomuCombat.ts:341`) and 75 m for enemies (`GOMU_MAX_LOCK_DISTANCE`). Level is not used.
- **rule:** reach = 18 m at level 2 and below, plus 2 m per level above 2, capped at 40 m.

| Level | 1 to 2 | 3 | 5 | 8 | 13 and up |
|---|---|---|---|---|---|
| Reach | 18 m | 20 m | 24 m | 30 m | 40 m |

- **why 18 m:** measured across all five islands, the nearest usable anchor is typically 9 to 12 m away, and within 15 to 19 m for 90% of anchors. So 18 m usually offers 2 or 3 targets instead of about 15.
- **acceptance criteria:**
  - Tests confirm the reach at levels 1, 2, 3, 5, 8, 13 and 20.
  - At level 2, a building 19 m away cannot be latched, and one 17 m away can.
  - The same limit applies to pull, yank, both double-tap moves, and a locked-on enemy.
  - With nothing in reach, R2 does not attach. Remove the hidden fallback that attaches to empty air 22 m ahead (`OceanWorld.tsx:2288`).
  - The numbers live in one place in `gomuCombat.ts`, so they can be tuned in one edit.

### REQ-008: One press, one latch
- **from:** [US-010] | **priority:** P0 | **confidence:** high
- **statement:** Every new latch must need R2 to be released and pressed again.
- **cause:** the hold action fires on every frame R2 is down. If the tether ends while R2 is still held (for example by jumping), the next frame grabs a new target.
- **acceptance criteria:**
  - Holding R2 for 10 seconds, with jumps during the hold, produces exactly one latch.
  - Releasing R2 and pressing again latches the target marked at the moment of the press.
  - In the air, a press latches on that same press, without the 0.22 second hold delay used on the ground.
  - Pressing with no valid target does nothing, and holding does not grab a target that appears later.
  - On the ground, tap to yank, hold to pull, double-tap, and double-tap-hold still work as they do today.
  - Tests cover each case above.

### REQ-009: Letting go keeps your momentum
- **from:** [US-015] | **priority:** P0 | **confidence:** high on the cause, medium on the tuning
- **statement:** Releasing the slingshot must carry the player forward, so there is a moment to time the next press.
- **cause:** `playerVel.x` and `playerVel.z` move the player only while attached (`OceanWorld.tsx:2311-2317`). After release, normal movement ignores them, so sideways speed vanishes. The leftover value is also never cleared, so it can leak into the next latch.
- **acceptance criteria:**
  - After releasing at 10 m/s or more, with the stick neutral, the player keeps at least 70% of that horizontal speed 0.5 seconds later if still airborne.
  - The left stick can steer during the carry.
  - Landing ends the carry within 0.3 seconds. Standing still leaves zero leftover speed.
  - Carry never pushes the player through terrain, out of a boss arena, or off the map.
  - On Windward Cay at level 2, a player can chain at least 3 latches without landing.

### REQ-010: A crosshair shows what R2 will grab
- **from:** [US-011] | **priority:** P0 | **confidence:** high
- **statement:** Before pressing R2, the player must be able to see the exact target, or see that there is none.
- **cause:** the marker is a 0.48 m teal diamond placed 1.35 m above the target, so treetops hide it. Targets are also chosen from the direction the character faces, not where the camera looks.
- **acceptance criteria:**
  - On foot with a slingshot character, a small reticle shows at the center of the screen.
  - When a target is valid, a bracket appears on it. It is drawn over scenery and stays between 24 and 64 px wide at any distance.
  - With no valid target, the reticle shows a different shape and no bracket appears.
  - The target is chosen by camera direction, favoring what is closest to the center of the screen. A target off screen is never chosen, except an enemy the player has locked on to.
  - The object R2 latches is always the bracketed one: 20 out of 20 tries.
  - The bracket does not flicker between two similar targets while the camera is still.
  - The old teal diamond is gone. Story waypoint diamonds are unchanged.
  - The reticle is hidden in dialogue, menus and sailing, and for characters without the slingshot.

### REQ-011: People are slightly bigger
- **from:** [US-006] | **priority:** P1 | **confidence:** medium on the exact number
- **statement:** All people grow by the same small amount, and the world stays the same size.
- **rule:** change `CHARACTER_SCALE` (`simState.ts:15`) from 0.5 to 0.56, about 12% bigger. The last commit had just halved it, and Jah liked the result apart from this nudge.
- **acceptance criteria:**
  - The player, crew, story characters, recruits and enemies all grow by the same ratio.
  - Feet touch the ground. The slingshot arm starts at the hand. Hit effects land on the body.
  - Trees, buildings, islands and default camera distance are unchanged.

### REQ-012: Glide is off, and becomes a per-character ability
- **from:** [US-012, US-014] | **priority:** P1 | **confidence:** high
- **statement:** Whether a character can glide must be a property of that character, and it is off for everyone now.
- **acceptance criteria:**
  - Outside boss fights, pressing X in mid-air does nothing for all 8 crew members. No glider appears and no stamina is spent.
  - Double jump in boss fights still works.
  - Turning the property on for one character in the crew data gives glide to that character only. A test covers this.
  - Saves made before this change load, with glide off.
  - No player-facing text offers glide: controls list, tutorial, on-screen jump button, and the ramp, tower and canvas descriptions.

## Build phases

Every phase ends with the same loop, called **QA loop** below:

1. Run `npm run lint` and the tests. No new failures against the baseline.
2. Start the app and open it with `/playwright-cli`. Drive the controller by stubbing `navigator.getGamepads`.
3. Exercise every acceptance criterion in the phase. Save a screenshot per requirement as `qa/<phase>-<REQ>.png`.
4. Check the main flow at 390x844, and check the console for errors.
5. Fix and re-run the whole phase until everything passes.
6. Add one row per criterion to `qa/REPORT.md` (requirement, criterion, pass or fail, evidence), commit, then go on to the next phase unless it says to stop for Jah.

### Phase 1: Controller menus
- **Objective:** a controller can enter, use and leave the Controls screen.
- **Covers:** REQ-001, REQ-002, REQ-003 | **Depends on:** none
- **DO NOT CHANGE:** saved control layouts, presets, controller pairing.
- **Definition of done:** all criteria pass from every entry point; rebinding still works; all previous functionality still works.
- **QA with /playwright-cli:** run the QA loop.

### Phase 2: Dialogue owns the controls
- **Objective:** nothing in the world reacts while dialogue or a panel is open.
- **Covers:** REQ-004 | **Depends on:** Phase 1
- **DO NOT CHANGE:** dialogue content and choice results.
- **Definition of done:** all criteria pass on controller and keyboard; all previous functionality still works.
- **QA with /playwright-cli:** run the QA loop. Compare the character's position before and after 3 seconds of stick input.

### Phase 3: Walk up and press Triangle
- **Objective:** story scenes open only on request, next to a visible speaker.
- **Covers:** REQ-005 | **Depends on:** Phase 2
- **DO NOT CHANGE:** story order, unlock rules, quest rewards.
- **Definition of done:** all 17 beats can be started and completed; all previous functionality still works.
- **QA with /playwright-cli:** run the QA loop. Include one run with Kaelen recruited and standing closer than the speaker.

### Phase 4: Slingshot range, latching and momentum
- **Objective:** short, deliberate latches that chain together.
- **Covers:** REQ-007, REQ-008, REQ-009 | **Depends on:** Phase 2
- **DO NOT CHANGE:** yank damage, gear stats, enemy health, launch strength constants.
- **Definition of done:** all criteria pass; new rules have tests; all previous functionality still works; Jah approves the feel on a DualSense.
- **QA with /playwright-cli:** run the QA loop. Then stop for Jah's hands-on check, because feel cannot be judged from screenshots.

### Phase 5: Crosshair
- **Objective:** the player always sees what R2 will grab.
- **Covers:** REQ-010 | **Depends on:** Phase 4
- **DO NOT CHANGE:** combat lock-on, story waypoint markers.
- **Definition of done:** all criteria pass on pink, orange, snow and building backgrounds; all previous functionality still works; Jah approves on a DualSense.
- **QA with /playwright-cli:** run the QA loop. Then stop for Jah's hands-on check.

### Phase 6: Character size and glide
- **Objective:** people are slightly bigger, and glide is off but ready to be per-character.
- **Covers:** REQ-011, REQ-012 | **Depends on:** Phase 5
- **DO NOT CHANGE:** world scale, camera distance, boss double jump.
- **Definition of done:** all criteria pass; before and after screenshots from the same spot; all previous functionality still works.
- **QA with /playwright-cli:** run the QA loop.

### Phase 7: Cutscene dialogue
- **Objective:** story scenes look like scenes.
- **Covers:** REQ-006 | **Depends on:** Phases 3 and 6
- **DO NOT CHANGE:** story text, choices, skill checks, rewards.
- **Definition of done:** all 17 beats play correctly; reduced motion works; all previous functionality still works.
- **QA with /playwright-cli:** run the QA loop, with one screenshot per beat.

## DO NOT CHANGE

- Save format, database schema, and server routes in `server.ts`.
- Story data in `src/data/story.json`.
- Sailing, naval, turn-based, escape and PvP rules.
- Default button layouts and players' saved custom layouts.
- Existing test expectations, except where a requirement here changes the behavior. Name each such change in the commit message.

## Agent context

- The repository has no `AGENTS.md` or `CLAUDE.md`. Use Technical context above.
- Build one phase at a time. Do not start the next phase until the current one passes its checks.
- Line numbers will drift after Phase 1. Search by function or variable name.
- In development, the page can usually read live game state with `await import('/src/game/simState.ts')`. Use this for position checks. Do not add debug globals to the game.
- If a criterion cannot be met as written, stop and say why. Do not loosen it.

## Assumptions

- **"Debugging part" means the Debug button, its panel and the live input readout.** The video shows all of these on one strip. Verify with Jah at scope approval.
- **People should be about 12% bigger.** Jah said "a little bit… just a tiny". Verify with the Phase 6 before and after screenshots.
- **18 m at level 2, plus 2 m per level, is the right curve.** It is based on measured anchor spacing, not play. Verify in Jah's Phase 4 check.
- **The player holds R2 to stay attached and releases to let go.** Jah asked for both "click again" and "click and hold". Verify in the Phase 4 check.
- **The slingshot stays a pull, not a true pendulum.** Jah tied the swinging feel to press timing, which REQ-008 and REQ-009 address. Verify in the Phase 4 check.
- **4 m is the right talking distance.** It is close enough to read as "walked up to them". Verify in Phase 3.
- **Jah's automatic re-latching came from jumping while holding R2.** This path is reproduced (one hold gave five latches), but the video cannot show which buttons were pressed. Verify in the Phase 4 check.

## Risks

- **Removing automatic scenes could stall the story** if a prompt is blocked or a speaker is missing. Phase 3 tests all 17 beats.
- **Short range could make some areas impossible to chain through.** Measured at 18 m, 82% to 92% of anchors can start a chain of three latches. Phase 4 tests chaining, and the range is one edit to tune.
- **Carried momentum could launch players into the sea or out of an arena.** REQ-009 has explicit limits.
- **Input fixes touch shared code** used by sailing and combat. Phases 1 and 2 re-check pause and menus in those modes.
- **Swing feel is subjective.** Phases 4 and 5 stop for Jah's hands-on approval.

## Deferred

Seen in the video but not mentioned by Jah, so not scheduled:

- **The slingshot arm floats away from the hand** (2:30, 2:54, 3:21, 3:30). The arm is positioned when React re-renders, not every frame, so it lags behind the player. Trigger: Jah approves adding it. Recommended for Phase 4, since it undercuts the swing feel.
- **The camera goes inside a lighthouse and a boulder** (3:15, 3:48). Trigger: it still happens after range is reduced in Phase 4.

Other items:

- **True pendulum swinging.** Trigger: Jah's Phase 4 check says timed pulls still do not feel like swinging.
- **Choosing which characters can glide.** Trigger: the next character-abilities cycle.
- **Remappable slingshot button.** R2 is fixed in `input.ts`, and by default R2 is also Power Slot 2. Trigger: the first report of the two clashing in a fight.
- **The failing PvP knockback test.** Trigger: the next PvP or combat-tuning cycle.

## Success metrics

- Jah can repeat the same route as the video, from the title screen to the mountain, using only the controller.
- 0 unrequested scenes, 0 unwanted jumps, and 0 latches on an unmarked target in that run.
- Typecheck is clean, there are no new test failures, and there are no console errors on the main flow.
- Every criterion has a row in `qa/REPORT.md` with evidence.

## Traceability

| REQ | Stories | Video | Phase |
|---|---|---|---|
| REQ-001 | US-001 | 0:03 to 0:25 | 1 |
| REQ-002 | US-002 | 0:15 to 0:25 | 1 |
| REQ-003 | US-003 | 0:31 to 0:43 | 1 |
| REQ-004 | US-004, US-005 | 0:45 to 1:08 | 2 |
| REQ-005 | US-008 | 0:45, 1:36 to 1:52 | 3 |
| REQ-006 | US-007 | 1:28 to 1:38 | 7 |
| REQ-007 | US-009, US-013 | 2:00 to 2:18, 3:27 to 3:35 | 4 |
| REQ-008 | US-010 | 2:33 to 3:04 | 4 |
| REQ-009 | US-015 | 2:56 to 3:04 | 4 |
| REQ-010 | US-011 | 3:04 to 3:29 | 5 |
| REQ-011 | US-006 | 1:10 to 1:26 | 6 |
| REQ-012 | US-012, US-014 | 3:41 to 3:56 | 6 |

## Appendix: transcript

Merged from Whisper and the on-screen captions, lightly cleaned. Where they disagreed, the captions were used if they made more sense. The main case is 1:20: Whisper heard "this looks tiny, though", while the captions read "just a tiny", which changes the request.

- **0:00** We're testing the scheme… controls. I get to the screen and I guess it's testing the controls, but now I can't actually navigate out.
- **0:15** And we can get rid of this. We're pretty confident about the controller testing or connecting, so we could remove this debugging part.
- **0:28** So now let's get into the game. Oh, looks like after I clicked I lost the ability to see where my highlighter went, but that's okay.
- **0:43** Now Set Sail… alright, when the menu is up, my character shouldn't move when I use the D-stick. You know, I'm using the left stick right now. I use the D-pad, that's fine.
- **1:01** Pick that one. Right, like hitting X when I was on that screen, I shouldn't have jumped.
- **1:10** Looks like the size is pretty good. Maybe we can make the people a little bit bigger, just a tiny… but this makes the world feel big enough.
- **1:28** We need to figure out, like, cutscene dialogue at least, or at least it pops to something more cinematic.
- **1:38** You should have to actually walk up and engage the person, not just walk up to them and then this automatically pops up. You should have to walk up and hit Triangle.
- **1:52** So then right now the slingshot still is, like, we need to reduce the range in which I can lock onto something, at least for early levels, and increasing levels will allow you to shoot further.
- **2:25** Let's see. And then you should have to hit, click R2 again, or click and hold R2, to latch on to something else. Right, like me holding R2, I just will automatically latch on to a different tree.
- **2:56** It should feel like swinging, where I have to click R2 with the right timing to latch on to the next object.
- **3:04** And I can't really see the indicator. I guess I see it in the trees. It might need to be more like an iron sight, like a crosshair type indicator, just to make it a little bit easier to see what I'm about to latch on to, because right now it's not obvious.
- **3:29** And that range is ridiculous. Shouldn't be able to latch onto that building from that far away.
- **3:41** We can get rid of glide for now. It should be a character specific thing. Like, maybe not all characters have the ability to glide.

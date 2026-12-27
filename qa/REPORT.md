# QA report

Run on 2026-12-26 with a simulated DualSense. A real controller has not been used yet.

## Item 1: Controller menus

| Requirement | Check | Before | After | Result | Evidence |
|---|---|---|---|---|---|
| REQ-001 | Circle closes Controls, from title, slate menu, arena HUD and arena pause | Stays open | Closes | Pass | `item1-controls.js` |
| REQ-001 | Highlight returns to the button that opened it | Not possible | Returns (the arena HUD button never holds a highlight) | Pass | `item1-controls.js` |
| REQ-001 | D-pad, left stick and X work on the screen | Ignored | Work | Pass | `item1-controls.js` |
| REQ-001 | Nothing underneath reacts, including to the closing press | Not tested | No walk, dodge or pause | Pass | `item1-controls.js` |
| REQ-001 | Recording a button takes only the next press | X recorded itself once navigation worked | Records the right button, highlight stays on the row | Pass | `item1-rebind.js` |
| REQ-002 | Debugging UI is gone | Shown | Gone | Pass | `1-REQ-002-connected.png`, `1-REQ-002-phone.png` |
| REQ-002 | Controller name shows; Connect PS5 shows with no controller | Shown | Shown | Pass | `1-REQ-002-no-controller.png` |
| REQ-002 | Presets, sliders, invert and rebinding still save | Worked | Work | Pass | `item1-rebind.js` |
| REQ-003 | Highlight shows after using the mouse | No ring | One ring | Pass | `1-REQ-003-ring.png`, `1-REQ-003-slate.png` |
| Checkpoint | Pause and resume while exploring, sailing and fighting | Not tested | Work | Pass | `item1-checkpoint.js` |

**Not verified:** a real DualSense, the Connect PS5 pairing itself, and Copy/Import JSON contents. The import box was only opened and closed.

## Item 2: Dialogue owns the controls

| Requirement | Check | Before | After | Result | Evidence |
|---|---|---|---|---|---|
| REQ-004 | Story dialogue, tutorial pop-up, side panel and PvP lobby each own the input; none open does not | No rule | Yes for each screen alone; no when none is open. Dialogue and the tutorial count only while drawn | Pass | `inputOwnership.test.ts` |
| REQ-004 | Neutral input has no movement, camera, buttons or held R2 | No neutral snapshot | All zeros, falses, and no crew swap | Pass | `inputOwnership.test.ts` |
| REQ-004 | Stick held 3 s in dialogue moves the player 0 m | 18.9 m | 0.0 m | Pass | `baseline.js` check 4, `item2-dialogue.js` |
| REQ-004 | X, R2 and D-pad do nothing in the world while dialogue is open | X jumped 6.8 m/s; R2 latched | No jump, no latch, crew unchanged | Pass | `item2-dialogue.js` |
| REQ-004 | X to choose or Circle to close does not jump or dodge, even if held; next fresh X jumps | Held X jumped | Held close stays grounded; next X jumps 7.2 m/s | Pass | `item2-dialogue.js` |
| REQ-004 | Dialogue opened in mid-air still lets the player land | Landed | Landed | Pass | `item2-dialogue.js` |
| REQ-004 | A scene marked open during an escape does not freeze the player | Not drawn, loop ran | Walked 5.6 m | Pass | `item2-dialogue.js`, `2-REQ-004.png` |
| REQ-004 | With dialogue open, M, I, B, C, L and Tab do nothing; Escape still closes it | L opened the log over the scene | Shortcuts ignored; Escape closed it | Pass | `item2-panels.js` |
| REQ-004 | Side panels close with Options, Circle and Escape; map closes with the touchpad | Worked | Worked for map, inventory, build, story, log, crew, craft, cook, quests, islands and data | Pass | `item2-panels.js`, `2-REQ-004-panels.png` |
| REQ-004 | W, Space and Enter match the controller in dialogue | W already blocked by the loop after 2.2 | 0 m, no jump, next Space jumps | Pass | `item2-panels.js` |
| Checkpoint | Open inventory, tutorial pop-up and PvP lobby freeze walking | Not tested | 0 m | Pass | `item2-checkpoint.js` |
| Checkpoint | Sailing, a normal fight and a boss fight still respond | Not tested | Ship steered; fights walked about 5 m | Pass | `item2-checkpoint.js` |
| Checkpoint | Phone 390x844: stick in dialogue moves 0 m | Not tested | 0.0 m | Pass | `2-REQ-004-phone.png` |
| REQ-004 | Baseline checks 4 and 5 | 18.9 m and a jump | 0.0 m and 0.0 m/s up | Pass | `baseline.js` |

## Item 3: Walk up and press Triangle

| Requirement | Check | Before | After | Result | Evidence |
|---|---|---|---|---|---|
| REQ-005 | Speaker body for all 17 beats, Kaelen recruited and not | No rule | Captain beats nobody; flashback uses the waiting recruit; others stand-in or crewmate | Pass | `storySpeaker.test.ts` |
| REQ-005 | Captain, or whoever is being played, returns nobody | No rule | Nobody | Pass | `storySpeaker.test.ts` |
| REQ-005 | At 3.5 m the prompt names the speaker and Triangle opens; at 4.5 m neither | Prompt at 10.5 m, auto-open first | Prompt "Harbor Keeper Eldon" at 3.5 m; none at 4.5 m | Pass | `item3-prompt.js`, `3-REQ-005-prompt.png` |
| REQ-005 | Story prompt wins over a closer crewmate | Closer prompt won | Story prompt still shown | Pass | `item3-prompt.js` |
| REQ-005 | Triangle does not open a scene during a fight | Not tested | Scene stayed closed | Pass | `rules.test.ts`, `item3-prompt.js` |
| REQ-005 | Six beats that had no speaker body now have one | Marker only | Eldon, Lyra and Mira stand at the marker | Pass | `3-REQ-005-beat-wc-land.png` and the other five beat shots |
| REQ-005 | Recruited Kaelen waits at the marker; one body | Followed the player, 2.5 m off | Held at 0.0 m; one Kaelen drawn | Pass | `item3-speaker.js`, `3-REQ-005-kaelen.png` |
| REQ-005 | No scene opens by itself on foot, sailing, or Set Sail | Set Sail opened beat-wc-land | None opened | Pass | `item3-no-auto.js`, `baseline.js` check 3 |
| REQ-005 | All 17 beats start with Triangle and finish; drawer still opens a beat | Auto-open started them | All 17 completed; drawer opened beat-wc-land | Pass | `item3-beats.js` |
| REQ-005 | Triangle during an escape opens no story scene | Triangle opened beat-wc-land | None | Pass | `item3-no-auto.js` |
| Checkpoint | Recruit, craft, cook, chest and dock prompts still show | Not tested | All five showed | Pass | `item3-checkpoint.js`, `3-REQ-005.png` |

## Item 4: Slingshot

| Requirement | Check | Before | After | Result | Evidence |
|---|---|---|---|---|---|
| REQ-007 | Reach at levels 1, 2, 3, 5, 8, 13 and 20 | Fixed 48 m scenery, 75 m enemies | 18, 18, 20, 24, 30, 40, 40 | Pass | `gomuCombat.test.ts` |
| REQ-007 | Farthest target at level 2 | 45.3 m | 17.8 m | Pass | `baseline.js` check 8, `item4-range.js` |
| REQ-007 | R2 with nothing in reach attaches to nothing | Fallback 22 m ahead | Free | Pass | `item4-range.js`, `4-REQ-007.png` |
| REQ-008 | One press remembers its target and can start only one latch | Hold re-latched after jumps | Used press cannot start another; empty press stays empty; air latch starts on press; quick air release does not yank; four ground gestures unchanged | Pass | `gomuCombat.test.ts` |
| REQ-008 | Hold R2 and tap X four times | 5 latches, 4 targets | 1 latch | Pass | `baseline.js` check 6, `item4-latch.js` |
| REQ-008 | Release and press again latches the marked target; R2 held through a scene does not latch | Not tested | Same marked target; held R2 after dialogue stays free | Pass | `item4-latch.js`, `4-REQ-008.png` |
| REQ-009 | Mid-air release keeps at least 70% speed after 0.5 s; stick can steer | Speed dropped to 0 | Release 19.4 m/s, 0.5 s later 15.2 m/s; stick moved 3.6 m | Pass | `baseline.js` check 7, `item4-momentum.js`, `4-REQ-009.png` |
| REQ-009 | Landing clears leftover speed within 0.3 s | Leftover vel stayed stored | 0.00 m/s | Pass | `item4-momentum.js` |
| REQ-009 | Carry stays in a boss arena and on a boarding deck; three latches chain at level 2 | Not tested | Arena 24.8 m of 28; deck 8.6 m from center; 3 latches | Pass | `item4-checkpoint.js` |
| Checkpoint | All eight baseline checks | 2 of 8 | 8 of 8 | Pass | `baseline.js` |

## Noticed, not fixed

- On the arena pause screen, Options pauses but does not resume. Circle does. Same on `main`.
- On the Controls screen, the D-pad moves off the Deadzone and Camera sliders instead of changing them, so they still need a mouse or keyboard.
- The second half of `PauseModal.tsx` can never show, because the file returns early outside the arena.

## Running the checks

`node qa/run.mjs qa/<file>.js`. Run them one at a time. Several 3D scenes at once slow each other down enough to fail.
`baseline.js` holds the eight original bugs. It passes in full only when items 1 to 4 are done.

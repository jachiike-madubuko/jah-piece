# Handoff prompt: finish the QA dev cycle

Copy everything below the line into a new agent session opened in `/Users/jahvilla/Projects/jah-piece`. The work so far is only on this computer, so a cloud session will not see it.

---

You are finishing a dev cycle for Jah Piece, a 3D browser game played with a PS5 controller. Items 0 and 1 of 7 are built. Build items 2 to 7.

## Read first, in this order

1. `docs/product/specs/qa-2026-12-26-agent-spec.md`: how to build each item, the traps, and the rules. This is your main file.
2. `tasks/todo.md`: the steps, with checkboxes. Start at step 2.1. One box in 1.3 is open on purpose, because Copy/Import JSON contents were never checked.
3. `tasks/plan.md`: why the order is what it is, and decisions already made.
4. `prd.md`: the acceptance criteria. It wins if the files disagree.
5. `qa/REPORT.md`: what is already checked, and known problems to leave alone.

## Where things stand

- Items 0 and 1 are committed on the local branch `qa/item-1-controller-menus`. It is not pushed or merged.
- Item 1 passes with a simulated controller. Jah has not tried it on a real one yet.
- Next step: **2.1**.
- The branch also holds Jah's own commit `6772c22`: controller navigation in turn-based combat, live ship boarding, and walking escapes. Keep it. It was made after the plan, so read "New since the plan" below.
- Another tool also edits this folder. Run `git status` before each step. If a change you did not make is there, ask Jah about it. Never discard, stash or commit it.

## How to work

- Start item 2 on a new branch made from `qa/item-1-controller-menus`, not from `main`. Make each later item's branch from the one before it. Name them `qa/item-2-dialogue-input`, `qa/item-3-talk`, `qa/item-4-slingshot`, `qa/item-5-crosshair`, `qa/item-6-size-glide` and `qa/item-7-cutscene`.
- For each step: write the failing test or check, see it fail, build it, see it pass, tick its boxes in `tasks/todo.md`, add rows to `qa/REPORT.md`, and make one commit. Add files to commits by name, so other people's edits stay out.
- Go straight on to the next step and the next item. Stop only at the places listed below.
- **Do not push, open a pull request, or merge.** Jah said no to pushing. The GitHub repo is public, and these branches contain a transcript of Jah's narration.
- Work on one step at a time. Most steps edit `src/scene/OceanWorld.tsx`.
- Line numbers in the spec have drifted. Search by name.

## Stop and wait for Jah

1. **After item 4.** Jah plays the slingshot on a real DualSense. Give the current range, fade and hold numbers and where to change them.
2. **After item 5.** Jah checks the crosshair on a real DualSense.
3. **After step 7.4.** Show Jah a screenshot of the cutscene look before building 7.5.
4. Any time a criterion cannot be met, or a step would delete data or reach outside this repo.

## Checks

```bash
npm run lint
npx tsx --test src/game/*.test.ts
node qa/run.mjs qa/baseline.js
```

- One test already fails on `main`: `pvpArena.test.ts:268`. Leave it. Any other failure is yours.
- `qa/baseline.js` holds the eight original bugs. It passes 2 of 8 now. After item 2, checks 4 and 5 must pass as well. After item 3, check 3. After item 4, checks 6, 7 and 8, which makes all eight.
- Before finishing an item, re-run the earlier items' checks: `qa/item1-rebind.js`, `qa/item1-checkpoint.js`, and `qa/item1-controls.js` with `menus`, then with `arena`.
- Write new check files like the existing ones, using the helpers in `qa/harness.js`.

## New since the plan

Commit `6772c22` changed the main loop in `OceanWorld.tsx`. These points come from reading that commit, so confirm them as you go.

- **The loop now runs in the `escape` phase too**, not only `playing`. Test items 2, 4 and 5 during an escape as well.
- **Item 2:** story dialogue draws only in the `playing` phase, but nothing stops a scene from being marked open during an escape. The input rule must count dialogue as open only when it is really on screen. Otherwise the player is frozen by a scene they cannot see.
- **Item 3:** no story scene may open during an escape, by itself or with Triangle.
- **Item 4:** live boarding holds the player on the ship's deck. Apply carried momentum before that clamp, as with the boss arena. Test a slingshot release on the deck.
- **Item 5:** gold diamonds now mark escape routes. Leave them alone, like the story diamonds. The crosshair should work during escapes.

## Lessons from item 1

- Run browser checks one at a time. Three 3D scenes at once were slow enough to fail.
- Read game state with `__mod('/src/game/store.ts')`, never a plain `import()`. After an edit, a plain import can load a second, blank copy, and the readings look real but are wrong.
- The game reads the controller once per frame. Use `qa.press` and `qa.hold`, which wait for real frames.
- `qa.startGame()` leaves a story scene open until item 3 removes automatic opening. Call `qa.closeScene()` after it.
- Boarding the ship at an unfriendly island starts an escape, not sailing. `item1-checkpoint.js` shows how to test sailing.
- Item 5 removes `gomuSoftLockPos`'s marker. If you rename or drop that value, update check 8 in `qa/baseline.js`.
- `timeout` does not exist on this Mac.

## Decisions to keep

- The slingshot arm drifting off the hand stays unfixed. Jah was asked and has not said yes.
- Slingshot range is 18 m at level 2, plus 2 m per level, up to 40 m. People are 12% bigger. Jah may change these after playing.
- Do not fix the items under "Noticed, not fixed" in `qa/REPORT.md`.

## When everything is done

All 12 requirements have rows in `qa/REPORT.md`, all eight baseline checks pass, and every box in `tasks/todo.md` is ticked except those that need Jah. Then tell Jah, in plain words: what changed, what you could not verify, any assumption you made, and the branch names. Ask whether to push or merge. Do not do either without a yes.

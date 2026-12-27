# Slingshot Aim and Two Arms Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let a slingshot user hold L2 to aim, press R2 to grab with one arm, press R2 again to grab with the other arm, and release to move either the character or the grabbed enemy.

**Architecture:** Put the new rules in pure functions beside the current R2 gesture. The game loop reads L2 as aim, keeps each arm's grab in `simWorld`, and applies either a player pull or an enemy pull. Existing tap-yank and hold-pull stay on R2 only while L2 is up.

**Tech Stack:** TypeScript, the existing `npx tsx --test` runner, and the `qa/run.mjs` fake DualSense.

**Spec:** `docs/product/specs/slingshot-aim-two-arm.md`

## Global Constraints

- Do not push, open a pull request, or merge.
- Do not remap saved control layouts. L2 and R2 change meaning only while a slingshot user is aiming on foot.
- Keep item 4 range, one-press latch, and release momentum unless a task below replaces that rule.
- Tests first. Run `npx tsx --test src/game/gomuCombat.test.ts` for the focused loop and `npx tsx --test src/game/*.test.ts` before finishing a task. The known failure `pvpArena.test.ts:268` stays.
- One local commit per task. Add files by name.
- Do not start item 5 until this plan is built or Jah drops it.

## Review Focus

- L2 held during a fight must aim the slingshot and must not cycle the lock target on that same press.
- R2 pressed while L2 is up must still fire Power Slot 2 and must not shoot an arm.
- Releasing R2 while L2 stays held must keep the first grab, so the next R2 press can fire the other arm.
- A second arm aimed at empty space must miss and must not drop the first grab.
- Releasing L2 after an enemy grab must launch the enemy, not pull the player off the enemy.

---

### Task 1: Aim and arm gesture rule

**Files:**
- Modify: `src/game/gomuCombat.ts`
- Test: `src/game/gomuCombat.test.ts`

**Interfaces:**
- Consumes: current `GomuR2State`, `stepGomuR2Gesture`
- Produces: `GomuArmId = 'right' | 'left'`; `GomuAimState`; `stepGomuAimGesture(params) -> { next, fireArm, releaseAll }`

- [ ] **Step 1: Write the failing test**

```typescript
assert.equal(stepGomuAimGesture({ aimHeld: false, fireHeld: true, fireJustPressed: true, arms: emptyArms }).fireArm, null);
const first = stepGomuAimGesture({ aimHeld: true, fireHeld: true, fireJustPressed: true, arms: emptyArms });
assert.equal(first.fireArm, 'right');
const held = stepGomuAimGesture({ aimHeld: true, fireHeld: false, fireJustPressed: false, arms: first.next.arms });
assert.equal(held.next.arms.right.grabbed, true);
const second = stepGomuAimGesture({ aimHeld: true, fireHeld: true, fireJustPressed: true, arms: held.next.arms });
assert.equal(second.fireArm, 'left');
const released = stepGomuAimGesture({ aimHeld: false, fireHeld: false, fireJustPressed: false, arms: second.next.arms });
assert.equal(released.releaseAll, true);
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx tsx --test src/game/gomuCombat.test.ts`
Expected: FAIL because `stepGomuAimGesture` is not exported.

- [ ] **Step 3: Implement `stepGomuAimGesture` in `src/game/gomuCombat.ts`**

L2 down enables fire. First R2 press claims `right`. After R2 is released and L2 stays down, the next R2 press claims `left`. L2 release sets `releaseAll`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx tsx --test src/game/gomuCombat.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/game/gomuCombat.ts src/game/gomuCombat.test.ts
git commit -m "feat(gomu): add L2 aim and two-arm fire rule"
```

### Task 2: Grab moves the character or the enemy

**Files:**
- Modify: `src/game/gomuCombat.ts`
- Test: `src/game/gomuCombat.test.ts`

**Interfaces:**
- Consumes: aim target kind `scenery` or `enemy`
- Produces: `gomuGrabEffect(kind) -> 'move-character' | 'move-target'`; `launchGrabbedEnemy(...)`

- [ ] **Step 1: Write the failing test**

```typescript
assert.equal(gomuGrabEffect('scenery'), 'move-character');
assert.equal(gomuGrabEffect('enemy'), 'move-target');
const launched = launchGrabbedEnemy({ enemy: { x: 0, z: 0 }, aimX: 0, aimZ: -1, speed: 18 });
assert.ok(launched.z < 0);
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx tsx --test src/game/gomuCombat.test.ts`
Expected: FAIL because `gomuGrabEffect` is not exported.

- [ ] **Step 3: Implement the two helpers in `src/game/gomuCombat.ts`**

Scenery keeps the current player pull. Enemy grabs pull the enemy toward the player while held, then launch on L2 release.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx tsx --test src/game/gomuCombat.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/game/gomuCombat.ts src/game/gomuCombat.test.ts
git commit -m "feat(gomu): split scenery pulls from enemy grabs"
```

### Task 3: Read L2 as aim and stop R2 from doing two jobs at once

**Files:**
- Modify: `src/game/input.ts`
- Modify: `src/game/inputOwnership.ts`
- Test: `src/game/controlBindings.test.ts`
- Test: `src/game/inputOwnership.test.ts`

**Interfaces:**
- Consumes: gamepad button 6 for L2, button 7 for R2
- Produces: `InputSnapshot.gomuAimHeld`, `InputSnapshot.gomuFireHeld`, `InputSnapshot.gomuFireJustPressed`

- [ ] **Step 1: Write the failing test**

```typescript
setPressed(6);
assert.equal(ctrl.sampleAndConsume(0.016).gomuAimHeld, true);
setPressed(6, 7);
const fired = ctrl.sampleAndConsume(0.016);
assert.equal(fired.gomuFireJustPressed, true);
assert.equal(fired.power2JustPressed, false);
setPressed(7);
assert.equal(ctrl.sampleAndConsume(0.016).power2JustPressed, true);
```

Also assert `NEUTRAL_INPUT.gomuAimHeld === false` and `NEUTRAL_INPUT.gomuFireHeld === false`.
Also assert that holding L2 does not emit `targetCycleNextJustPressed`, and that right-mouse hold sets `gomuAimHeld` while left click sets `gomuFireJustPressed`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx tsx --test src/game/controlBindings.test.ts src/game/inputOwnership.test.ts`
Expected: FAIL because `gomuAimHeld` is missing.

- [ ] **Step 3: Add the three snapshot fields in `src/game/input.ts` and zero them in `NEUTRAL_INPUT`**

While `gomuAimHeld` is true, suppress `targetCycleNext` from L2 and `power2` from R2. Keep the old R2 slingshot read only while aim is up.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx tsx --test src/game/controlBindings.test.ts src/game/inputOwnership.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/game/input.ts src/game/inputOwnership.ts src/game/controlBindings.test.ts src/game/inputOwnership.test.ts
git commit -m "feat(input): read L2 as slingshot aim and gate R2 fire"
```

### Task 4: Wire aim, two arms, and launch into the game loop

**Files:**
- Modify: `src/scene/OceanWorld.tsx`
- Modify: `src/game/simState.ts`
- Test: `qa/item4-aim.js`

**Interfaces:**
- Consumes: `stepGomuAimGesture`, `gomuGrabEffect`, `launchGrabbedEnemy`, `gomuAimHeld`, `gomuFireJustPressed`
- Produces: `simWorld.gomuArms.right` and `simWorld.gomuArms.left`, each with `grabbed` and `target`

- [ ] **Step 1: Write the failing browser check**

`qa/item4-aim.js` uses the fake DualSense. Hold L2, press R2, expect one arm grabbed. Release R2, keep L2, press R2, expect the second arm grabbed. Aim the second shot at empty space and expect the first grab to stay. Release L2 after an enemy grab and expect the enemy to move along the aim direction, with the player staying put. Press R2 with L2 up and expect no new grab.

- [ ] **Step 2: Run the check to verify it fails**

Run: `node qa/run.mjs qa/item4-aim.js`
Expected: FAIL, current code grabs on R2 without L2 and has only one arm.

- [ ] **Step 3: Store both arms in `simWorld` and drive them from the OceanWorld loop**

Aim target uses the current reach rule. Scenery grabs pull the player. Enemy grabs pull the enemy. L2 release launches a grabbed enemy and keeps player carry after a scenery pull.

- [ ] **Step 4: Run the check and the unit suite**

Run: `node qa/run.mjs qa/item4-aim.js`
Expected: PASS
Run: `npx tsx --test src/game/*.test.ts`
Expected: only `pvpArena.test.ts:268` fails
Run: `node qa/run.mjs qa/baseline.js`
Expected: checks 6, 7, and 8 still pass with L2 up, because the old R2 path remains while not aiming.

- [ ] **Step 5: Commit**

```bash
git add src/scene/OceanWorld.tsx src/game/simState.ts qa/item4-aim.js
git commit -m "feat(gomu): aim with L2 and grab with two arms"
```

### Task 5: Hands-on stop

**Files:**
- Modify: `qa/REPORT.md`

- [ ] **Step 1: Play on a real DualSense**

Hold L2, grab a tree, release R2, grab again, then grab an enemy and release L2. Write whether aim, second arm, and launch feel right.

- [ ] **Step 2: Stop**

Do not start the crosshair until Jah accepts or changes this scheme.

# Spec: slingshot aim, two arms, and launch

Date: 2026-12-26
Status: draft, waiting for Jah's review
Source: Jah, after the item 4 DualSense stop

## Request

> L2 be the aim button and then R2 is to shoot an arm. Holding it is to shoot an arm and grab onto the item. While you're still holding L2 down you can click R2 to shoot your other arm at the same item or another. Grab and hold could be used to launch the item. There is control with what the arm stretching is meant for, whether it's meant for moving the character or moving an item.

## Decisions locked for the plan

These are the smallest reading of that request. Change them before implementation if they are wrong.

1. L2 held is aim mode. The current aim target is shown. R2 does nothing for the slingshot unless L2 is held.
2. While L2 is held, an R2 press shoots one free arm at the current aim target and holds that grab while R2 stays down.
3. You cannot click R2 while R2 is already held. The second arm works like this: release R2, keep L2 held, press R2 again. The first arm stays grabbed until L2 is released.
4. A second arm may grab the same target or a different one.
5. Scenery grabs move the character. Enemy grabs move the enemy. There is no loose-item grab in this pass, because the world has no free physics props to pick up.
6. Releasing L2 ends aim and releases every arm. If the character was being pulled by scenery, that release keeps the current carry momentum. If an enemy was being pulled, that release launches the enemy along the aim direction.
7. While aiming, L2 does not cycle targets and R2 does not fire Power Slot 2. When L2 is up, both keep their current jobs.
8. Keyboard and mouse: hold right mouse to aim, left click to fire an arm. `KeyV` stays a fire key only while aim is held.
9. Old R2 tap-yank, hold-pull, and double-tap variants stay available only when L2 is up, until Jah says to remove them. Aim mode is the new path.
10. Item 5 crosshair waits until this aim mode exists. The crosshair is the aim indicator.

## Out of scope

- Remapping L2 or R2 in the Controls screen
- New gears or damage numbers
- Picking up chests, barrels, or other props
- True pendulum swing

## Current conflicts this plan must resolve

- Default preset `ps5_action_brawler`: L2 is `targetNext`, R2 is `power2`.
- Slingshot currently reads R2 directly from `prevGamepadButtons[7]`, even when R2 is also Power Slot 2.
- Item 4 made one R2 press start at most one latch. Two arms need two presses, gated by L2.

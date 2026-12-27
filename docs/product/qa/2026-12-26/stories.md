# User stories: QA pass 2026-12-26

Extracted from `transcript.txt` (video narration, Whisper plus on-screen captions). Quotes are exact and script-checked. IDs match `prd.md`.

1 persona, 4 workflows, 15 stories: 14 explicit, 1 implied, 0 speculative.

## Getting through the menus and into the game

### US-001 (explicit)

As a Player, I want to leave the Controls screen with my controller, so that I am not stuck there.

> "now I can't actually navigate out" (Jah, 00:07, T002)

Why this tier: Stated directly as something that failed.

### US-002 (explicit)

As a Player, I want to not see the controller debugging part, so that a tool we no longer need is out of the way.

> "We're pretty confident about the controller testing or connecting so we can remove this debugging part." (Jah, 00:15, T003)

Why this tier: Removal requested directly, with the reason.

### US-003 (implied)

As a Player, I want to see where my highlighter is after I click, so that I know where I am in the menu.

> "after I clicked I lost the ability to see where my highlighter went but that's okay" (Jah, 00:25, T004)

Why this tier: Reported as a problem but waved off with 'that's okay'; no fix requested.

**Gaps, not stories. Do not build these:**

- No story covers rebinding a button with the controller, although that screen exists for it.
- No story covers what a player with no controller connected should see.

## Talking to people in the world

### US-008 (explicit)

As a Player, I want to walk up to a person and press Triangle to talk, so that the scene does not pop up automatically.

> "You should have to actually walk up and engage the person, not just walk up to them and then this automatically pops up." (Jah, 01:38, T009)
>
> "You should have to walk up and hit triangle" (Jah, 01:38, T009)

Why this tier: Stated twice as how it should work.

### US-007 (explicit)

As a Player, I want to have dialogue presented as a cutscene, so that it feels more cinematic.

> "We need to figure out cutscene dialogue at least, or at least it pops to something more cinematic." (Jah, 01:28, T008)

Why this tier: Requested directly, but the form is left open.

### US-004 (explicit)

As a Player, I want to have my character stay still while the menu is up, so that the stick only works the menu.

> "my character shouldn't move when I use the D stick" (Jah, 00:43, T005)
>
> "when the menu is up I shouldn't my character shouldn't move when I use the D stick" (Captions, 00:43, T015)

Why this tier: Stated directly. The outcome is read from the situation.

### US-005 (explicit)

As a Player, I want to press X in dialogue without jumping, so that choosing an answer does only that.

> "Like hitting X when I was on that screen I shouldn't have jumped." (Jah, 00:56, T006)
>
> "like hitting X when I was on that screen, I shouldn't have jumped." (Captions, 00:43, T015)

Why this tier: Stated directly as wrong behavior.

**Gaps, not stories. Do not build these:**

- No story covers leaving a conversation early and coming back to it.
- No story covers scenes that have no person to walk up to, or where the speaker is the player's own captain.
- No story says what the cutscene should look like beyond 'more cinematic'.

## Swinging across the island

### US-009 (explicit)

As a Player, I want to have a short slingshot range at early levels, so that I cannot latch onto a building that is far away.

> "we need to reduce the range in which I can lock on to something at least for early levels" (Jah, 01:49, T010)
>
> "that range is ridiculous. Shouldn't be able to latch onto" (Jah, 03:28, T013)
>
> "that building from that far away." (Jah, 03:33, T014)

Why this tier: Requested directly and repeated later.

### US-013 (explicit)

As a Player, I want to have my slingshot range grow as I level up, so that leveling lets me shoot further.

> "increasing levels will allow you to like shoot further" (Jah, 01:49, T010)

Why this tier: Stated directly.

### US-011 (explicit)

As a Player, I want to see a crosshair on what I am about to latch onto, so that it is easy to see my target.

> "And I can't really see the indicator. I guess I see it in the trees." (Captions, 02:48, T017)
>
> "like a crosshair type indicator just to make it a little bit more easy to see what I'm about to latch on to" (Jah, 02:48, T012)
>
> "right now it's not obvious" (Jah, 03:28, T013)

Why this tier: Requested directly with a named form.

### US-010 (explicit)

As a Player, I want to press R2 again for each new latch, so that holding R2 does not grab a different tree by itself.

> "you should have to, like, hit click R2 again, or click and hold R2 to latch on to something else." (Jah, 02:25, T011)
>
> "holding R2 I just will automatically latch on to a different tree" (Jah, 02:48, T012)

Why this tier: Requested directly, with the current behavior described.

### US-015 (explicit)

As a Player, I want to time my R2 press to catch the next object, so that it feels like swinging.

> "It should feel like swinging where I have to like click R2 with the right timing to latch on to the next object" (Jah, 02:48, T012)

Why this tier: Stated directly as the intended feel.

**Gaps, not stories. Do not build these:**

- No story covers what the player sees or hears when a press misses.
- No story gives numbers for the starting range or how fast it grows.
- No story covers swinging onto enemies, as opposed to trees and buildings.

## Reading and moving through the world

### US-006 (explicit)

As a Player, I want to see people drawn slightly bigger, so that they do not look tiny.

> "Maybe we can make the people a little bit bigger." (Jah, 01:11, T007)
>
> "Maybe we can make the people a little bit bigger, just a tiny" (Captions, 01:11, T016)

Why this tier: Requested directly. Sources disagree on the wording: Whisper has 'This looks tiny, though', the captions have 'just a tiny'.

### US-012 (explicit)

As a Player, I want to play without glide for now, so that glide is out of the way until it belongs to specific characters.

> "We can get rid of glide for now. It should be a character specific thing" (Jah, 03:33, T014)

Why this tier: Requested directly. The outcome comes from the next sentence.

### US-014 (explicit)

As a Player, I want to have glide belong to specific characters, so that not every character can do it.

> "It should be a character specific thing, but maybe not all characters have the ability to glide." (Jah, 03:33, T014)

Why this tier: Direction stated directly; hedged with 'maybe' on who gets it.

**Gaps, not stories. Do not build these:**

- No story says which characters should be able to glide.
- No story covers how a player gets down from height safely once glide is gone.

## Set aside, not stories

- "this makes the world feel big enough." (T007): Approval of the current world size. Kept as a constraint: do not rescale the world.
- "use the D-pad, that's fine." (T015): Confirms D-pad menu navigation already works. Kept as a constraint.
- T001: Opening remark naming the screen being tested; the finding is in T002.

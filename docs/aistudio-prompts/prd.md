# PRD: Jah-Piece East Blue Story Arcs (Romance Dawn to Reverse Mountain)

**Owner:** Jah (Jachiike Madubuko)
**Date:** December 28, 2026
**Build tool:** Google AI Studio (paste one prompt per arc, in order)
**Repo:** `jachiike-madubuko/jah-piece` (baseline `main` @ `fc4481c`)

## 1. Goal

Bring the One Piece East Blue saga into the game as playable story arcs that stay close to canon, inside one open world. The player should be able to play from Jahffy setting out alone through Loguetown, ending at the Reverse Mountain gate with a crew of Jahffy, Zoro, Nami, Usopp and Sanji and the Going Merry.

## 2. Product model

- **One open world.** There are no separate campaign and free-roam modes. Story arcs are missions inside the open world.
- **Gates** control where the player can go:
  - **Level gates (soft).** Under-level players may attempt content at extreme difficulty.
  - **Ship gates (hard).** A ship that is too weak blocks entry.
  - **Story gates (hard).** Main story missions must be finished.
- **Reverse Mountain** (end of this PRD): soft level 12 to 14, hard gate Going Merry with reinforced hull and storm sails, hard story gate Loguetown complete.

## 3. Arc order and prompts

Paste and build in this order. Each prompt assumes the previous one is built.

| # | Arc | Prompt file | Tentative level band | Key outcome |
| --- | --- | --- | --- | --- |
| 1 | Romance Dawn + Orange Town | `romance-dawn-orange-town-aistudio.md` | 1 to 6, then 5 to 8 | Zoro and Nami join; Morgan and Buggy bosses; also builds shared foundations |
| 2 | Syrup Village | `syrup-village-aistudio.md` | 7 to 10 | Usopp joins; playable barricade plan; Kuro boss; Going Merry unlocked |
| 3 | Baratie | `baratie-aistudio.md` | 9 to 12 | Sanji joins; Mihawk scripted loss; Don Krieg boss |
| 4 | Arlong Park | `arlong-park-aistudio.md` | 11 to 14 | Nami's personal arc; Arlong boss; Merry fittings restored |
| 5 | Loguetown | `loguetown-aistudio.md` | 11 to 14 | Buggy return; Smoker unwinnable escape; Reverse Mountain teaser gate |

## 4. Locked decisions

- Captain name in all story text is **Jahffy**.
- Early ships are **found boats** (rowboats, skiffs, captured pirate boats). Their fittings are spend-only and are lost with each boat. The **Going Merry** unlocks at Syrup Village; the **Thousand Sunny** comes later. The default ship name Dawnbreaker is removed from story text.
- **Nami fully joins at Orange Town.** Arlong Park is her personal arc, not her recruitment.
- Romance Dawn and Orange Town are **one combined arc** with a single story arc id, `arc-romance-dawn-orange-town`.
- Foosha Village and Shells Town are **remapped onto the existing Windward isles**. No new island ids. Baratie is a floating venue, not an island. Arlong Park sits on Coralhaven.
- The old Saga I arcs (The Taxman's Tide, Ashes of the Crimson Wake, Shatter the Iron Sea-Gate) become **side stories** that unlock after their matching canon arc is finished.
- **Mihawk** is a scripted loss paced by a few attack patterns. **Smoker** in Loguetown is an escape, not a winnable fight.
- When a duel belongs to a specific crew member, the game requires swapping to them. Crew swap tag-in attacks use **one button: K on keyboard, R1 on DualSense**.
- Buggy's Bara Bara fruit uses `BuggyChopChopRuntime`. Swords deal 0 damage, parts detach and reassemble, and Nami can bind parts. All fields survive open-world and turn-based handoff.

## 5. Foundation changes (built in prompt 1)

These were found by checking the specs against `main` and are required before later arcs work:

1. **Save migration.** Saves store the full game database, including `story.json`, so old saves need the new arcs merged in.
2. **Per-arc story progress.** Progress is stored per island today; arcs sharing an island would overwrite each other.
3. **New voyage start.** New games start at Romance Dawn instead of The Taxman's Tide. Saga I arcs lock behind unlock flags, and old saves that already started them keep access.
4. **No escape after story bosses.** Escape the Island currently triggers after a boss win on non-allied islands; story bosses get a no-escape list.
5. **Free story recruitment.** Story recruits join without gold cost.
6. **Canon display names** for remapped islands while save ids stay the same.

## 6. Non-goals

- No new `AppPhase`.
- No campaign and free-roam split, and no `playMode` save field.
- No Grand Line content past the Reverse Mountain gate.
- No breaking existing saves.
- Naval combat design (C1-4) is out of scope; arcs use the current sailing.

## 7. Tentative and tuning values

The level bands are placeholders until Jah confirms them. Values the specs did not give are marked in the prompts as starting tuning values, including found-boat stats, boss HP multipliers, Nami bind duration, barricade HP, Mihawk's 4 patterns and 90% HP floor, and Smoker's 50% HP floor and 150-second escape timer.

## 8. Success criteria

- A new player can go from Romance Dawn to the Reverse Mountain gate without soft-locks.
- Crew grows in canon order: Jahffy, then Zoro, Nami, Usopp, Sanji.
- Each arc ends on its departure beat and unlocks the next sea route and its matching side story.
- Old saves load, keep their progress, and gain the new arcs.
- Bosses follow the C1-5 boss rules, and Buggy's sword immunity is obvious within the first minute (validated in the Buggy prototype, PR #33).

## 9. References

- Specs: `docs/product/specs/story-arc-integration.md` and `docs/product/arcs/` (PRs #23, #26, #32).
- Buggy prototype: [play it here](https://rawcdn.githack.com/jachiike-madubuko/jah-piece/f83ff4c9725a703d7f59bbc6861ad78d75bb2d4d/prototypes/c2-1-buggy-chop-chop-boss/index.html) (PR #33).
- Adaptation research: One Piece Pirate Warriors 3 and 1 East Blue stages (Pirate Warriors 4 has no East Blue story chapters).

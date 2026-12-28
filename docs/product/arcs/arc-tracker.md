# Canon Arc Tracker (through New World entry)

**Track:** C2-1 ([#19](https://github.com/jachiike-madubuko/jah-piece/issues/19))  
**Living document:** `docs/product/specs/story-arc-integration.md`  
**Status values:** `in game` | `side story` | `not started` | `research` | `spec` | `prompt ready` | `in build` | `shipped`

Chapter ranges below are verified against [One Piece Wiki — Story Arcs](https://onepiece.fandom.com/wiki/Story_Arcs) (Fandom) on 2026-12-28. Partner memory matched these ranges; Fandom is the cited source of truth. Supporting pacing notes: [Chapters and Volumes](https://onepiece.fandom.com/wiki/Chapters_and_Volumes), [Library of Ohara](https://thelibraryofohara.com), [Arlong Park.net](https://arlongpark.net), [r/OnePiece wiki](https://www.reddit.com/r/OnePiece/wiki), [SBS](https://onepiece.fandom.com/wiki/SBS).

---

## Existing original story on `main` (Saga I: The Suncrest Horizon)

Not canon One Piece arcs. Recommended fate: **demote to East Blue / Suncrest Sea side stories** (see recommendations in `story-arc-integration.md` §9). Keep until Jah confirms.

| Order | Arc | Setting | Status | Spec | Notes |
| --- | --- | --- | --- | --- | --- |
| S1 | The Taxman's Tide (`arc-windward-tide`) | Windward Cay | in game → candidate side story | — | 16 phases, 8 beats. Opens `gate-windward-saltspire`. Closest canon analogues: Shells Town tyranny + Orange Town liberation. |
| S2 | Ashes of the Crimson Wake (`arc-saltspire-ashes`) | Saltspire Outpost, Cinderwake Reef | in game → candidate side story | — | 10 phases, 5 beats. Tide-Cipher gate. Closest analogues: Syrup Village ambush / navigator partnership. |
| S3 | Shatter the Iron Sea-Gate (`arc-bastion-seagate`) | Bastion Shoal | in game → candidate side story | — | 8 phases, 4 beats. Commander Vane boss. Closest analogues: Loguetown Marine pressure + Reverse Mountain “gate” fantasy. |

---

## Canon arcs: East Blue through New World entry

| # | Canon arc | Saga | Chapters (manga) | Status | Gates | Spec | Child issue |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | Romance Dawn | East Blue | 1–7 | **spec** | none (tutorial / first recruit) | [`romance-dawn.md`](./romance-dawn.md) | |
| 2 | Orange Town | East Blue | 8–21 | not started | | | |
| 3 | Syrup Village | East Blue | 22–41 | not started | Ship: Going Merry (caravel) gained | | |
| 4 | Baratie | East Blue | 42–68 | not started | | | |
| 5 | Arlong Park | East Blue | 69–95 | not started | East Blue mid-tier strength checkpoint (soft) | | |
| 6 | Loguetown | East Blue | 96–100 | not started | Story prep for Reverse Mountain | | |
| 7 | Reverse Mountain | Arabasta (Grand Line entry) | 101–105 | not started | **Reverse Mountain gate** (level soft + ship hard + story) | | |
| 8 | Whisky Peak | Arabasta | 106–114 | not started | | | |
| 9 | Little Garden | Arabasta | 115–129 | not started | | | |
| 10 | Drum Island | Arabasta | 130–154 | not started | | | |
| 11 | Arabasta | Arabasta | 155–217 | not started | | | |
| 12 | Jaya | Sky Island | 218–236 | not started | | | |
| 13 | Skypiea | Sky Island | 237–302 | not started | | | |
| 14 | Long Ring Long Land | Water 7 | 303–321 | not started | | | |
| 15 | Water 7 | Water 7 | 322–374 | not started | | | |
| 16 | Enies Lobby | Water 7 | 375–430 | not started | | | |
| 17 | Post-Enies Lobby | Water 7 | 431–441 | not started | Ship: Thousand Sunny gained | | |
| 18 | Thriller Bark | Thriller Bark | 442–489 | not started | | | |
| 19 | Sabaody Archipelago | Summit War | 490–513 | not started | Ship: coating for undersea route (hard later) | | |
| 20 | Amazon Lily | Summit War | 514–524 | not started | | | |
| 21 | Impel Down | Summit War | 525–549 | not started | | | |
| 22 | Marineford | Summit War | 550–580 | not started | | | |
| 23 | Post-War | Summit War | 581–597 | not started | | | |
| 24 | Return to Sabaody | Fish-Man Island | 598–602 | not started | Story: crew reunion before undersea crossing | | |
| 25 | Fish-Man Island | Fish-Man Island | 603–653 | not started | **New World crossing gate** after this arc (level soft + Sunny+coating hard + story) | | |

Short filler and cover arcs are omitted unless Jah asks to add them. Order after East Blue can change; gates for Reverse Mountain and New World entry should not.

---

## Gate snapshot (proposed; pending Jah on Q3)

| Gate | When | Level (soft) | Ship (hard) | Story (hard) |
| --- | --- | --- | --- | --- |
| Reverse Mountain → Grand Line | After East Blue / Loguetown | Crew average **12–14** (warn + extreme difficulty below) | Caravel (Going Merry analogue) with **reinforced hull + storm sails** (or dedicated Merry unlock) | Loguetown / East Blue finale mission complete |
| New World crossing (Red Line / post–Fish-Man Island) | After Fish-Man Island | Crew average **32–38** | **Thousand Sunny** + **coating** upgrade | Return to Sabaody complete + coating obtained |

Full rationale: `docs/product/specs/story-arc-integration.md` §9.3.

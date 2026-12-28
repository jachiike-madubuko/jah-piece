# Canon Arc Tracker (through New World entry)

**Track:** C2-1 ([#19](https://github.com/jachiike-madubuko/jah-piece/issues/19))  
**Living document:** `docs/product/specs/story-arc-integration.md`  
**Status values:** `in game` | `side story` | `not started` | `research` | `spec` | `prompt ready` | `in build` | `shipped`

Chapter ranges verified against [One Piece Wiki — Story Arcs](https://onepiece.fandom.com/wiki/Story_Arcs) (Fandom) on 2026-12-28. Supporting pacing notes: [Chapters and Volumes](https://onepiece.fandom.com/wiki/Chapters_and_Volumes), [Library of Ohara](https://thelibraryofohara.com), [Arlong Park.net](https://arlongpark.net), [r/OnePiece wiki](https://www.reddit.com/r/OnePiece/wiki), [SBS](https://onepiece.fandom.com/wiki/SBS).

**Decisions locked 2026-12-28:** first slice = RD + Orange Town (`arc-romance-dawn-orange-town`); Nami **full join** at OT (Jah); Arlong Park = Nami personal arc later; found-boat fittings **spend-only** (Jah); Buggy chop-chop handoff fields + one arc id (PM); Foosha/Shells → `windward-cay`; found boats → Merry → Sunny; Jahffy beat copy; level bands **TENTATIVE PLACEHOLDERS**.

---

## Existing original story on `main` (Saga I: The Suncrest Horizon)

Demoted to **side stories**. Each unlocks only after its matching canon arc (or combined slice) is complete.

| Order | Arc | Setting | Status | Unlocks after | Spec |
| --- | --- | --- | --- | --- | --- |
| S1 | The Taxman's Tide (`arc-windward-tide`) | Windward Cay | in game → **side story** | Romance Dawn + Orange Town slice complete | — |
| S2 | Ashes of the Crimson Wake (`arc-saltspire-ashes`) | Saltspire Outpost, Cinderwake Reef | in game → **side story** | Syrup Village complete | — |
| S3 | Shatter the Iron Sea-Gate (`arc-bastion-seagate`) | Bastion Shoal | in game → **side story** | Loguetown complete | — |

Matching rationale (Q1 map): Taxman's Tide ≈ Shells Town tyranny + Orange Town liberation; Ashes ≈ Syrup Village ambush / navigator charts; Shatter ≈ Loguetown Marine pressure + gate fantasy.

---

## Canon arcs: East Blue through New World entry

| # | Canon arc | Saga | Chapters (manga) | Status | Gates / ships | Spec | Child issue |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1–2 | Romance Dawn + Orange Town (**one slice**, `arc-romance-dawn-orange-town`) | East Blue | 1–7 + 8–21 | **spec** | Found boats (spend-only fittings); Zoro + **Nami full join**; unlocks Taxman's Tide | [`romance-dawn-orange-town.md`](./romance-dawn-orange-town.md) | |
| 3 | Syrup Village | East Blue | 22–41 | not started | **Going Merry** gained (no inherited found-boat fittings); unlocks Ashes | | |
| 4 | Baratie | East Blue | 42–68 | not started | Merry | | |
| 5 | Arlong Park | East Blue | 69–95 | not started | Merry; **Nami personal arc** (backstory/plea/liberation), not join | | |
| 6 | Loguetown | East Blue | 96–100 | not started | Merry; unlocks Shatter side story; prep Reverse Mountain | | |
| 7 | Reverse Mountain | Arabasta (Grand Line entry) | 101–105 | not started | **Reverse Mountain gate** | | |
| 8 | Whisky Peak | Arabasta | 106–114 | not started | | | |
| 9 | Little Garden | Arabasta | 115–129 | not started | | | |
| 10 | Drum Island | Arabasta | 130–154 | not started | | | |
| 11 | Arabasta | Arabasta | 155–217 | not started | | | |
| 12 | Jaya | Sky Island | 218–236 | not started | | | |
| 13 | Skypiea | Sky Island | 237–302 | not started | | | |
| 14 | Long Ring Long Land | Water 7 | 303–321 | not started | | | |
| 15 | Water 7 | Water 7 | 322–374 | not started | | | |
| 16 | Enies Lobby | Water 7 | 375–430 | not started | | | |
| 17 | Post-Enies Lobby | Water 7 | 431–441 | not started | **Thousand Sunny** gained | | |
| 18 | Thriller Bark | Thriller Bark | 442–489 | not started | Sunny | | |
| 19 | Sabaody Archipelago | Summit War | 490–513 | not started | Coating prep | | |
| 20 | Amazon Lily | Summit War | 514–524 | not started | | | |
| 21 | Impel Down | Summit War | 525–549 | not started | | | |
| 22 | Marineford | Summit War | 550–580 | not started | | | |
| 23 | Post-War | Summit War | 581–597 | not started | | | |
| 24 | Return to Sabaody | Fish-Man Island | 598–602 | not started | Reunion before undersea crossing | | |
| 25 | Fish-Man Island | Fish-Man Island | 603–653 | not started | **New World crossing gate** after this arc | | |

Short filler and cover arcs omitted unless Jah asks.

---

## Gate snapshot

**Level bands are TENTATIVE PLACEHOLDERS pending Jah’s confirmation.** Soft/hard ship and story policy is decided.

| Gate | When | Level (soft) | Ship (hard) | Story (hard) |
| --- | --- | --- | --- | --- |
| Reverse Mountain → Grand Line | After East Blue / Loguetown | **TENTATIVE PLACEHOLDER:** crew average **12–14** | **Going Merry** + reinforced hull + storm sails (or Merry reverse-current upgrade). Found boats cannot climb. | Loguetown / East Blue finale complete |
| New World crossing | After Fish-Man Island | **TENTATIVE PLACEHOLDER:** crew average **32–38** | **Thousand Sunny** + **coating** | Return to Sabaody complete + coating obtained |

Full decision text: `docs/product/specs/story-arc-integration.md` §9.

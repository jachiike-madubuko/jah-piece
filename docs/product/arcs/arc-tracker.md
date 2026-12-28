# Canon Arc Tracker (through New World entry)

**Track:** C2-1 ([#19](https://github.com/jachiike-madubuko/jah-piece/issues/19))  
**Living document:** `docs/product/specs/story-arc-integration.md`  
**Status values:** `in game` | `side story` | `not started` | `research` | `spec` | `prompt ready` | `in build` | `shipped`

Chapter ranges verified against [One Piece Wiki — Story Arcs](https://onepiece.fandom.com/wiki/Story_Arcs) (Fandom) on 2026-12-28. Supporting pacing notes: [Chapters and Volumes](https://onepiece.fandom.com/wiki/Chapters_and_Volumes), [Library of Ohara](https://thelibraryofohara.com), [Arlong Park.net](https://arlongpark.net), [r/OnePiece wiki](https://www.reddit.com/r/OnePiece/wiki), [SBS](https://onepiece.fandom.com/wiki/SBS).

**Decisions locked 2026-12-28:** first slice = RD + Orange Town (`arc-romance-dawn-orange-town`); Nami **full join** at OT (Jah); Arlong Park = Nami personal arc later; found-boat fittings **spend-only** (Jah); Buggy chop-chop handoff fields + one arc id (PM); Foosha/Shells → `windward-cay`; found boats → Merry → Sunny; Jahffy beat copy; level bands **TENTATIVE PLACEHOLDERS**.

**East Blue spine specs locked 2026-12-28 (docs):** Syrup Village, Baratie, Arlong Park, Loguetown (+ PW research). Remaps: Syrup → `saltspire-outpost`; Baratie floating venue + `cinderwake-reef` naval theater; Arlong → `coralhaven-atoll` dual-layer; Loguetown → `bastion-shoal`. Research: [`research/pirate-warriors-arc-adaptation.md`](./research/pirate-warriors-arc-adaptation.md) (PW4 Dramatic Log skips East Blue; use PW3 Legend Log; NotebookLM `40fd4dbb-c1b7-4a29-be73-22106142eaa9`).

### Decisions (Dec 28, 2026) — Jah

Accepted East Blue SV→LT defaults (also recorded in `story-arc-integration.md` §3.5):

| # | Decision | Tag |
| --- | --- | --- |
| 1 | Level bands stay **TENTATIVE** with decided shape: RD **1–6** / OT **5–8** / SV **7–10** / Baratie **9–12** / AP **11–14** / Loguetown **11–14** / RM soft **12–14** | Jah |
| 2 | Arlong Park on **Coralhaven dual-layer** (not Cinderwake) | Jah |
| 3 | Baratie = floating **`venue-baratie`** POI, no island id | Jah |
| 4 | Mihawk = **pure scripted loss**; patterns only pace the cutscene | Jah |
| 5 | Post-Loguetown RM entry = **`beat-lt-rm-teaser`** gate modal on north sea route | Jah |

These five are **closed** (not open questions).

---

## Existing original story on `main` (Saga I: The Suncrest Horizon)

Demoted to **side stories**. Each unlocks only after its matching canon arc (or combined slice) is complete.

| Order | Arc | Setting | Status | Unlocks after | Spec |
| --- | --- | --- | --- | --- | --- |
| S1 | The Taxman's Tide (`arc-windward-tide`) | Windward Cay | in game → **side story** | Romance Dawn + Orange Town slice complete | — |
| S2 | Ashes of the Crimson Wake (`arc-saltspire-ashes`) | Saltspire Outpost, Cinderwake Reef | in game → **side story** | Syrup Village complete (~55% reuse) | — |
| S3 | Shatter the Iron Sea-Gate (`arc-bastion-seagate`) | Bastion Shoal | in game → **side story** | Loguetown complete (~70% reuse) | — |

Matching rationale (refined): Taxman's Tide ≈ Shells Town tyranny + Orange Town liberation; Ashes ≈ Syrup Village ambush / secret-captain village / charts; Shatter ≈ Loguetown Marine pressure + citadel / sea-gate fantasy. Baratie has **no** dedicated Saga I unlock (naval systems stay on spine).

---

## Canon arcs: East Blue through New World entry

| # | Canon arc | Saga | Chapters (manga) | Status | Gates / ships | Spec | Child issue |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1–2 | Romance Dawn + Orange Town (**one slice**, `arc-romance-dawn-orange-town`) | East Blue | 1–7 + 8–21 | **spec** | Found boats (spend-only); Zoro + **Nami full join**; unlocks Taxman's Tide; bands RD **1–6** / OT **5–8** TENTATIVE | [`romance-dawn-orange-town.md`](./romance-dawn-orange-town.md) | |
| 3 | Syrup Village (`arc-syrup-village`) | East Blue | 22–41 | **spec** | **Going Merry** gained (clean); Usopp join; unlocks Ashes; band **7–10** TENTATIVE | [`syrup-village.md`](./syrup-village.md) | |
| 4 | Baratie (`arc-baratie`) | East Blue | 42–68 | **spec** | Merry; Sanji join; Mihawk **pure scripted loss**; Krieg naval; `venue-baratie`; band **9–12** TENTATIVE | [`baratie.md`](./baratie.md) | |
| 5 | Arlong Park (`arc-arlong-park`) | East Blue | 69–95 | **spec** | Merry recovered; **Nami personal arc** (not join); Coralhaven dual-layer; band **11–14** TENTATIVE | [`arlong-park.md`](./arlong-park.md) | |
| 6 | Loguetown (`arc-loguetown`) | East Blue | 96–100 | **spec** | Merry; Smoker **escape**; unlocks Shatter; **`beat-lt-rm-teaser`**; band **11–14** TENTATIVE | [`loguetown.md`](./loguetown.md) | |
| 7 | Reverse Mountain | Arabasta (Grand Line entry) | 101–105 | not started | **Reverse Mountain gate** (full arc later; teaser in Loguetown) | | |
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

## East Blue gating ladder (spine)

| Step | Arc | Band (TENTATIVE) | Crew join / ship | In-gate | Out-gate / unlock |
| --- | --- | --- | --- | --- | --- |
| 1–2 | RD + Orange Town | RD 1–6 / OT 5–8 | Zoro; **Nami full join**; found boats | Voyage start | Taxman's Tide; sail toward Syrup |
| 3 | Syrup Village | 7–10 | **Usopp**; **Going Merry** (clean) | RD+OT complete | Ashes; Merry coastal band |
| 4 | Baratie | 9–12 | **Sanji**; Merry (then absconded); `venue-baratie` | Syrup + Merry | Nami/Merry missing → Arlong |
| 5 | Arlong Park | 11–14 | Nami **wound resolved** (not join); Merry recovered; Coralhaven dual-layer | Baratie abscond | Full East Blue party; Loguetown |
| 6 | Loguetown | 11–14 | No new join | Arlong complete | Shatter; **RM story hard** true; `beat-lt-rm-teaser` |
| 7 | RM gate | Soft 12–14 | — | Soft 12–14; hard Merry+`upg-reinforced-hull`+`upg-storm-sails`; hard Loguetown | Grand Line (full RM arc later) |

**Ship timeline:** found boats (spend-only) → Going Merry @ Syrup → (temp boat if Merry stolen at Baratie) → Merry recovered @ Arlong → Thousand Sunny @ Post-Enies Lobby (later).

**Crew join order:** Jahffy (start) → Zoro (RD) → Nami (OT) → Usopp (Syrup) → Sanji (Baratie). Chopper+ later sagas.

---

## Gate snapshot

**Level band numbers are TENTATIVE PLACEHOLDERS; ladder shape decided (Jah, Dec 28, 2026).** Soft/hard ship and story policy is decided.

| Gate | When | Level (soft) | Ship (hard) | Story (hard) |
| --- | --- | --- | --- | --- |
| Reverse Mountain → Grand Line | After East Blue / Loguetown | **TENTATIVE PLACEHOLDER:** crew average **12–14** | **Going Merry** + `upg-reinforced-hull` + `upg-storm-sails` (or Merry reverse-current upgrade). Found boats cannot climb. | Loguetown / East Blue finale complete (`rm_story_gate_satisfied`) |
| New World crossing | After Fish-Man Island | **TENTATIVE PLACEHOLDER:** crew average **32–38** | **Thousand Sunny** + **coating** | Return to Sabaody complete + coating obtained |

Full decision text: `docs/product/specs/story-arc-integration.md` §9. East Blue progression overview: same living doc §3.5 / §5.

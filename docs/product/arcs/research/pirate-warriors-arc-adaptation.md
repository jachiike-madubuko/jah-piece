# Research: Pirate Warriors Arc Adaptation for jah-piece

**Track:** C2-1 ([#19](https://github.com/jachiike-madubuko/jah-piece/issues/19))  
**Purpose:** Verify how One Piece: Pirate Warriors compresses East Blue into playable stages, then translate that into open-world recommendations for jah-piece (D&D tactical + Black Flag naval + C1-5 boss overlay).  
**Date:** 2026-12-28 (revised same day with NotebookLM pass)  
**Status:** research complete for East Blue (Syrup Village → Loguetown)

---

## 0. Research method (NotebookLM)

Primary synthesis for this revision used Google **NotebookLM** (CLI nlm 0.21.4) notebook:

| Field | Value |
| --- | --- |
| Notebook name | Pirate Warriors East Blue Arc Adaptation |
| Notebook id | `40fd4dbb-c1b7-4a29-be73-22106142eaa9` |
| URL | https://notebook.google.com/notebook/40fd4dbb-c1b7-4a29-be73-22106142eaa9 |
| Sources processed | 50 successful (71 entries attempted; 21 failed) |
| Bot store dump | `/cursor/stores/bot/research/pirate-warriors-notebooklm.md` |

Deep-research runs covered PW4 Dramatic Log, PW3 East Blue Legend Log, and PW1 Main Log, with follow-up queries separating **main objectives** from **Treasure Events**, crew unlock pacing, and beat compression. Prefer NotebookLM **Query 2b** over Query 2 when they conflict (Query 2 mixed TE conditions into main objectives).

Earlier GameFAQs / Fandom / trophy-guide passes in this file remain supporting citations. Claims that only appear in YouTube uploader titles or TE guides are marked **unverified** when official in-game wording is not confirmed.

---

## 1. Verification result: Pirate Warriors 4 and East Blue

**Finding (verified): Pirate Warriors 4’s Dramatic Log does not play East Blue as main story stages.**

| Claim | Result | Source |
| --- | --- | --- |
| PW4 Dramatic Log skips East Blue; opens Wano-era prologue → Alabasta… | **Verified** | NotebookLM Query 1; [GameFAQs Dramatic Log](https://gamefaqs.gamespot.com/pc/268803-one-piece-pirate-warriors-4/faqs/78239/dramatic-log); [IGN PW4 review](https://www.ign.com/articles/one-piece-pirate-warriors-4-review); [Koei Wiki PW4](https://koei.fandom.com/wiki/One_Piece:_Pirate_Warriors_4) |
| Dramatic Log ≈ **35 stages** across prologue + 6 arcs (Alabasta, Enies Lobby, Summit War, Entry to the New World, Whole Cake, Land of Wano game-original) | **Verified** (macro count); exhaustive 35 title list **not confirmed** | NotebookLM Query 1; GameFAQs arc pages |
| East Blue appears as Treasure Log **lowest tier** (then Grand Line, New World) | **Verified** | NotebookLM Query 1; [GameFAQs Treasure Log](https://gamefaqs.gamespot.com/pc/268803-one-piece-pirate-warriors-4/faqs/78239/treasure-log); Koei Wiki PW4 |
| PW4 DLC East Blue coverage | **Not confirmed by sources** | NotebookLM Query 1 |

**Implication for jah-piece:** Do not treat PW4 Dramatic Log as the East Blue adaptation model. Use **Pirate Warriors 3 Legend Log** (and PW1 where useful).

---

## 2. Pirate Warriors 3 — East Blue Legend Log (primary reference)

PW3 Legend Log covers East Blue from Romance Dawn through Loguetown as **6 stages** (Prologue + Chapter 1 EP 1–5), then continues toward Drum / Arabasta. Reverse Mountain is skipped in PW3 story differences on Fandom.

### 2.1 Stage list (prefer verified in-game locale titles)

Sources: NotebookLM Query 2b; [100% Completion wiki](https://100percent.fandom.com/wiki/One_Piece:_Pirate_Warriors_3); YouTube Legend Log walkthroughs (Prologue / Orange Town / Loguetown imported); Treasure Event guides.

| Order | Verified locale / episode framing | Canon arc | Alternate subtitle (see caveat) |
| --- | --- | --- | --- |
| Prologue | **Romance Dawn** (Shells Town focus in playthroughs) | Romance Dawn / Shells Town | — |
| Ch.1 EP 1 | **Orange Town** | Orange Town | Also called “Buggy the Clown” in guides/videos — **official in-game subtitle unverified** |
| Ch.1 EP 2 | **Syrup Village** | Syrup Village | “Captain Kuro of the Thousand Plans” appears in guides/videos — **official in-game subtitle unverified** |
| Ch.1 EP 3 | **Baratie** | Baratie | “The Don's Offer” appears in guides/videos — **official in-game subtitle unverified** |
| Ch.1 EP 4 | **Arlong Park** | Arlong Park | Same title in guides |
| Ch.1 EP 5 | **Loguetown** | Loguetown | “The Legend Begins” / “The Legend Begins!” appears in guides/videos — **official in-game subtitle unverified** |

**Numbering caveat:** Some YouTube series use continuous “Ep 1…Ep 7” titles across the whole game. That uploader numbering is **not** the same as in-game Chapter 1 EP 1–5. Do not treat “Ep 7: Loguetown” as an official PW3 episode index.

**Correction from earlier draft of this doc:** Prior text treated `"Captain Kuro of the Thousand Plans"`, `"The Don's Offer"`, and `"The Legend Begins"` as verified Legend Log stage titles. Those strings are **attested in secondary guides and YouTube titles**; whether they are the official on-screen episode subtitles is **unverified**. Prefer locale names (Syrup Village, Baratie, Loguetown) in jah-piece docs unless a primary capture confirms the subtitle.

### 2.2 Main story vs Treasure Events (prefer Query 2b)

Treasure Events are **optional 100% / diary** conditions (often require Free Log + specific character). Do not confuse them with main win conditions.

| Stage | Main win (verified / strong) | Optional TE examples (not main spine) |
| --- | --- | --- |
| Prologue Romance Dawn | Defeat **Axe-Hand Morgan**; rescue/defend Zoro path | Protect Nami from Marine Captains; destroy all Morgan statues |
| Orange Town | Defeat **Buggy** (Alvida appears twice as sub-pressure) | Play as Zoro for cannon-room TE; personally KO Alvida twice then chip Buggy |
| Syrup Village | Defend barricades / territories; defeat **Kuro** | Keep Usopp barriers intact; lure Kuro to Usopp before finishing him |
| Baratie | Defend restaurant; defeat **Don Krieg** | Defeat “?” captains; locate/defeat Mihawk; Sanji strategy territory exit |
| Arlong Park | Clear fish-man pressure; defeat **Arlong** | Sanji “?” captains; protect coastal allies; Zoro beats Hatchan before Arlong |
| Loguetown | Reach escape / defeat **Smoker** as stage boss (PW framing) | Zoro vs Tashigi; Luffy vs Alvida south; destroy three lightning rods |

**Loguetown main-objective order:** Query 2b lists Alvida south + lightning rods among main beats; Query 5 attributes both to Treasure Events. Treat that ordering as **partly unverified**. jah-piece keeps rods / Alvida / Tashigi as PLAYABLE escape-theater beats regardless.

### 2.3 Playable vs cutscene pattern (PW3 East Blue)

| Usually PLAYABLE | Usually CUTSCENE / VN |
| --- | --- |
| Marine / pirate waves, territory clears | Childhood / Shanks prologue |
| Rescues, barricade defense, escorts | Butler / inheritance conspiracy setup |
| Mid-bosses and final bosses | Nami “Help me” / hat placement |
| Role-locked duels (Zoro Hatchan; often Mihawk) | Zeff farewell; barrel oath; Dragon wind |

Compression: **one stage per major East Blue island/villain arc** (~15–30 minutes), folding many manga chapters into one map (NotebookLM Query 4).

### 2.4 Crew unlock pacing (PW3) vs jah-piece

| Character | PW3 story join (Query 2b) | PW3 playable unlock (Query 4) | jah-piece (decided) |
| --- | --- | --- | --- |
| Zoro | After Prologue | After Prologue | After RD Shells Town |
| Nami | Teams up after Orange Town; “official” join after Arlong Park | Playable unlock cited **after Alabasta** (Ch.2 EP 2) | **Full join at Orange Town**; Arlong = personal arc only |
| Usopp | After Syrup Village | After Syrup Village | After Syrup Village |
| Sanji | After Baratie | After Baratie | After Baratie |

**Contrast (intentional):** PW3 delays Nami as a freely playable fighter until Alabasta even if story join lands earlier. jah-piece **does not** copy that delay. Nami is a full recruited crewmate at OT depart (Jah).

### 2.5 Per-stage notes for jah-piece arc files

#### Syrup Village (Ch.1 EP 2)

- Main: intercept Black Cats, defend Usopp barricades, capture territories, defeat Kuro.
- TE: barrier mastery; herd Kuro to Usopp.
- Cutscenes: Klahadore/Kuro plot; Shakushi rage (may slash own crew).
- After: Usopp joins; **Going Merry** acquired from Kaya (attested in Query 2b).
- jah-piece: barricades PLAYABLE; Kuro C1-5; Merry hard unlock.

#### Baratie (Ch.1 EP 3)

- Main: defend Baratie; Sanji strategy territories; defeat Don Krieg.
- Mihawk: present as duel / TE / Legend objective. Query 2b claims mid-stage switch to Zoro; Query 5 frames Mihawk as side-boss TE. **Whether PW3 Mihawk is mandatory main-story is unverified.**
- PW1 clearly switches to Zoro, reduces Mihawk to ~50% HP, then QTE/cutscene (not a full kill fantasy in that guide).
- jah-piece: **pure scripted loss** (Jah, Dec 28). Patterns only pace the scar cutscene. Do not copy “defeat Mihawk” TE win.

#### Arlong Park (Ch.1 EP 4)

- Main: territories / fish-man captains / coastal defense; Hatchan; defeat Arlong.
- TE forces Sanji / Zoro for mastery.
- Cutscenes: Nami backstory, Nezumi theft, “Help me,” Park destruction, Nami “official” navigator join in PW framing.
- jah-piece: keep plea + liberation; **do not** treat as Nami join.

#### Loguetown (Ch.1 EP 5)

- PW3: Tashigi, Alvida, Buggy pressure; lightning-rod sabotage; **Smoker is a beatable stage boss**; Dragon wind + barrel oath as ending cutscenes.
- Execution platform / lightning: largely **cutscene**, with rod destruction as interactive TE/objective (sources disagree on main vs TE).
- jah-piece: keep escape theater, rods, returning villains, Dragon CUTSCENE, barrel-oath tone.
- **Smoker design divergence (decided):** PW3 lets the player defeat Smoker. jah-piece keeps Smoker as an **unwinnable Logia escape** encounter (`SmokerLogiaEscapeRuntime`). Reason: Logia fantasy + Marine pressure should teach “you cannot farm this fight yet,” and Loguetown’s job is departure to the Grand Line gate, not a permanent Smoker kill. PW4 later uses Smoker in Alabasta anyway.

### 2.6 Skipped in PW3

Reverse Mountain, Whisky Peak, Little Garden, Long Ring Long Land, Amazon Lily (Fandom Story Differences / prior research). jah-piece still needs Loguetown → RM **gate** (teaser only in Loguetown spec).

---

## 3. Pirate Warriors 1 East Blue (secondary)

Verified Main Log East Blue episodes (NotebookLM Query 3; GameFAQs InfernoCrossing; longplay titles):

| Episode | Exact title (verified) | Locale | Boss framing |
| --- | --- | --- | --- |
| Ep.1 | **Buggy the Clown** | Orange Town | vs Buggy |
| Ep.2 | **Pirate Fleet Commodore "Don Krieg"** | Baratie | vs Krieg; Mihawk mid-duel as Zoro |
| Ep.3 | **The Monster from the Grand Line** | Cocoyashi / Arlong Park | vs Arlong |

**Verified omitted as playable:** Romance Dawn, Shells Town, Syrup Village, Loguetown. Cutscene-only coverage of those omissions is **not stated in sources**.

---

## 4. What jah-piece should copy from Pirate Warriors

1. **One arc ≈ one authored stage spine**, expressed as open-world beats (not musou territory HUD).
2. **Force the right crewmate for signature duels** via C1-3 swap prompts (PW TE instinct without Free Log grinding).
3. **Lieutenant gauntlets before the tyrant** (Hatchan → Arlong; Alvida → Buggy; barricades → Kuro).
4. **Loguetown as escape theater** (rods, returning villains, Marine pressure).
5. **Usopp strategy as PLAYABLE defense**, not a lecture cutscene.
6. **Optional mastery flags** (no villager/ally KO) echoing Legend Diary without blocking spine.
7. **Ship fantasy PW underplays:** jah-piece must hard-unlock Going Merry at Syrup for the RM gate.

---

## 5. What jah-piece should avoid

1. Musou territory spam as the primary verb.
2. **Winning Mihawk** (PW3 TE / unclear mandatory duel; PW1 half-HP QTE). jah-piece: pure scripted loss.
3. Skipping Reverse Mountain (PW3 skips; we gate).
4. Skipping Syrup / Merry (PW1 skips).
5. Treating Nami’s join as Arlong Park, or delaying Nami playability to Alabasta (PW3 unlock pacing).
6. **Beating Smoker permanently at Loguetown** (PW3 does; we keep escape).
7. Inventing or over-asserting unofficial stage subtitle strings.

---

## 6. Translation into East Blue arc specs (applied)

| Arc | PW lesson applied |
| --- | --- |
| Syrup Village | Barricades PLAYABLE; Kuro C1-5; Merry hard unlock; Usopp join; Ashes unlock |
| Baratie | Naval/Krieg PLAYABLE; Sanji join; Mihawk **scripted loss**; Gin mercy |
| Arlong Park | Split duels + C1-3; villager mastery optional; Nami plea HYBRID; Arlong C1-5 |
| Loguetown | Escape theater; Smoker **unwinnable** (unlike PW3); Buggy+Alvida; Roger/Dragon CUTSCENE; `beat-lt-rm-teaser` |

---

## 7. Canon chapter ranges used (Fandom)

Verified 2026-12-28 against [Story Arcs](https://onepiece.fandom.com/wiki/Story_Arcs):

| Arc | Chapters | Episodes (optional) |
| --- | --- | --- |
| Syrup Village | 22–41 | 9–18 |
| Baratie | 42–68 | 19–30 |
| Arlong Park | 69–95 | 31–44 |
| Loguetown | 96–100 | 45, 48–53 |
| Reverse Mountain (gate teaser only) | 101–105 | — |

---

## 8. Unverified / partial checklist (do not assert)

- Official in-game status of PW3 subtitles “Captain Kuro of the Thousand Plans”, “The Don's Offer”, “The Legend Begins”, “Buggy the Clown”.
- Whether PW3 Mihawk duel is mandatory main-story or TE/Legend-only.
- Exact Loguetown main-objective order (Alvida/rods main vs TE).
- Whether PW3 story-join Nami and playable-unlock Nami differ by design (both attested; mechanism **unverified**).
- Full PW4 Treasure Log East Blue episode inventory; PW4 DLC East Blue.
- PW4 Alabasta exact stage count (5 vs “at least 6” disagreement).
- PW1 Arlong multi-phase flooded-rooftop detail (Query 5 vs Query 3 silence).

---

## 9. References

### NotebookLM

- Notebook id `40fd4dbb-c1b7-4a29-be73-22106142eaa9` — https://notebook.google.com/notebook/40fd4dbb-c1b7-4a29-be73-22106142eaa9
- Dump: `/cursor/stores/bot/research/pirate-warriors-notebooklm.md`

### Pirate Warriors (selected; full NotebookLM source table in bot dump)

- https://100percent.fandom.com/wiki/One_Piece:_Pirate_Warriors_3
- https://my-personal-wizard101.fandom.com/wiki/One_Piece_Pirate_Warriors_3_-_Treasure_Events
- https://my-personal-wizard101.fandom.com/wiki/One_Piece_Pirate_Warriors_3_-_Legends
- https://steamcommunity.com/sharedfiles/filedetails/?id=509795882
- https://gamefaqs.gamespot.com/ps4/834698-one-piece-pirate-warriors-3/faqs/72328
- https://gamefaqs.gamespot.com/ps3/641698-one-piece-pirate-warriors/faqs/65426
- https://gamefaqs.gamespot.com/pc/268803-one-piece-pirate-warriors-4/faqs/78239/dramatic-log
- https://gamefaqs.gamespot.com/pc/268803-one-piece-pirate-warriors-4/faqs/78239/1-alabasta-arc
- https://gamefaqs.gamespot.com/pc/268803-one-piece-pirate-warriors-4/faqs/78239/treasure-log
- https://gamefaqs.gamespot.com/pc/268803-one-piece-pirate-warriors-4/faqs/78239/character-unlocks
- https://koei.fandom.com/wiki/One_Piece:_Pirate_Warriors_3
- https://koei.fandom.com/wiki/One_Piece:_Pirate_Warriors_4
- https://koei.fandom.com/wiki/One_Piece:_Pirate_Warriors
- https://koei.fandom.com/wiki/Kuro
- https://koei.fandom.com/wiki/Buggy_the_Clown
- https://www.ign.com/articles/one-piece-pirate-warriors-4-review
- https://www.criticalhit.net/gaming/one-piece-pirate-warriors-3-character-and-costume-unlock-guide/
- https://tvtropes.org/pmwiki/pmwiki.php/VideoGame/OnePiecePirateWarriors
- https://onepiece.fandom.com/wiki/One_Piece:_Pirate_Warriors_3
- https://www.youtube.com/watch?v=KuyS0xjxd70 (Romance Dawn / Shells Town)
- https://www.youtube.com/watch?v=BfmPs0y244o (Orange Town)
- https://www.youtube.com/watch?v=HvPxlV_a7_0 (Loguetown)
- https://www.youtube.com/watch?v=UQYv7EA4z1g (PW1 longplay)
- https://www.truetrophies.com/t114442/lets-go-the-grand-line-trophy
- https://www.playstationtrophies.org/forum/topic/257304-one-piece-pirate-warriors-3-treasure-event-guide/
- https://asobigokoro.work/Game-strategy-site/one-piece-pirate-warriors-4-dramatic-log-all-stages/

### Canon

- https://onepiece.fandom.com/wiki/Story_Arcs
- https://onepiece.fandom.com/wiki/Syrup_Village_Arc
- https://onepiece.fandom.com/wiki/Baratie_Arc
- https://onepiece.fandom.com/wiki/Arlong_Park_Arc
- https://onepiece.fandom.com/wiki/Loguetown_Arc
- https://onepiece.fandom.com/wiki/Reverse_Mountain_Arc
- https://thelibraryofohara.com
- https://arlongpark.net

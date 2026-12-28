# Research: Pirate Warriors Arc Adaptation for jah-piece

**Track:** C2-1 ([#19](https://github.com/jachiike-madubuko/jah-piece/issues/19))  
**Purpose:** Verify how One Piece: Pirate Warriors compresses East Blue into playable stages, then translate that into open-world recommendations for jah-piece (D&D tactical + Black Flag naval + C1-5 boss overlay).  
**Date:** 2026-12-28  
**Status:** research complete for East Blue (Syrup Village → Loguetown)

---

## 1. Verification result: Pirate Warriors 4 and East Blue

**Finding (verified): Pirate Warriors 4’s Dramatic Log does not play East Blue as main story stages.**

| Claim | Result | Source |
| --- | --- | --- |
| PW4 Dramatic Log starts at Alabasta (after a Wano-era prologue) | **Verified** | [GameFAQs PW4 Dramatic Log](https://gamefaqs.gamespot.com/ps4/268804-one-piece-pirate-warriors-4/faqs/78239/dramatic-log); [GameFAQs PW4 Alabasta Arc](https://gamefaqs.gamespot.com/pc/268803-one-piece-pirate-warriors-4/faqs/78239/1-alabasta-arc); Japanese stage catalog listing Alabasta → Enies Lobby → Summit War → New World → Whole Cake → Wano ([asobigokoro.work](https://asobigokoro.work/Game-strategy-site/one-piece-pirate-warriors-4-dramatic-log-all-stages/)) |
| PW4 East Blue exists as Treasure Log difficulty rank (side content), not Dramatic Log | **Verified** | [GameFAQs PW4 Game Modes](https://gamefaqs.gamespot.com/pc/268803-one-piece-pirate-warriors-4/faqs/78239/game-modes); [GameFAQs PW4 East Blue Treasure Log](https://gamefaqs.gamespot.com/pc/268803-one-piece-pirate-warriors-4/faqs/78239/east-blue) |
| PW4 Treasure Log East Blue stage names (full list) | **Partial / not fully transcribed here** | GameFAQs East Blue page lists ranks and key/decisive episodes (e.g. “Moss-Head and curly Brows”, “I'm Not Letting You Get Away”, “The Greatest Evil of the East”) but this research pass did not inventory all 32 episode titles. Marked **unverified detail** for individual Treasure Log East Blue stage names beyond those cited on that page. |

**Implication for jah-piece:** Do not treat PW4 Dramatic Log as the East Blue adaptation model. Use **Pirate Warriors 3 Legend Log** (and PW1 where useful) for East Blue stage compression.

---

## 2. Pirate Warriors 3 — East Blue Legend Log (primary reference)

PW3 Legend Log covers East Blue from Romance Dawn through Loguetown as discrete stages, then jumps toward Drum / Arabasta. Reverse Mountain is **skipped** (called out in Story Differences on the Fandom page).

### 2.1 Stage list (verified names)

Sources: [One Piece Wiki — Pirate Warriors 3](https://onepiece.fandom.com/wiki/One_Piece:_Pirate_Warriors_3); [TrueTrophies Chapter 1 trophy note](https://www.truetrophies.com/t114442/lets-go-the-grand-line-trophy); [PlayStationTrophies Legend Log roadmap](https://www.playstationtrophies.org/game/one-piece-pirate-warriors-3/guide/).

| Order | Legend Log title (verified) | Canon arc | Notes |
| --- | --- | --- | --- |
| Prologue | **"ROMANCE DAWN"** | Romance Dawn / Shells Town | Trophy “We'll always be friends!!” = complete prologue |
| Ch.1 Ep.1 | **"Buggy the Clown"** | Orange Town | Nami introduction in PW framing |
| Ch.1 Ep.2 | **"Captain Kuro of the Thousand Plans"** | Syrup Village | Usopp introduction |
| Ch.1 Ep.3 | **"The Don's Offer"** | Baratie | Sanji introduction; Mihawk present |
| Ch.1 Ep.4 | **"Arlong Park"** | Arlong Park | Nami wound / liberation focus |
| Ch.1 Ep.5 | **"The Legend Begins"** | Loguetown | Escape / Grand Line departure framing |

Clearing Chapter 1 unlocks trophy “Let's go! The Grand Line!” ([TrueTrophies](https://www.truetrophies.com/t114442/lets-go-the-grand-line-trophy)).

**Skipped in PW3 (verified):** Reverse Mountain, Whisky Peak, Little Garden, Long Ring Long Land, Amazon Lily ([Fandom Story Differences](https://onepiece.fandom.com/wiki/One_Piece:_Pirate_Warriors_3)).

### 2.2 Compression pattern (how PW3 turns manga into a stage)

Across East Blue stages, PW3 repeatedly:

1. **Collapses an arc into one musou map** with territory capture, escort, and boss spawn gates.
2. **Makes signature crew moments playable by forcing character choice** (Treasure Events that require Zoro / Sanji / Usopp / Luffy).
3. **Puts lieutenant fights and the captain duel on the same map**, often with mid-stage scripted arrivals.
4. **Uses cutscenes / Treasure Events for emotional peaks** (Usopp vs Kuro bait, Sanji strategy, Arlong without allies fleeing).
5. **Treats Loguetown as escape theater**, not a pure win-the-town conquest (lightning rods, Buggy route, Alvida / Tashigi character gates).

Treasure Event details below are drawn from [PlayStationTrophies Treasure Event Guide](https://www.playstationtrophies.org/forum/topic/257304-one-piece-pirate-warriors-3-treasure-event-guide/) and [GameFAQs / Steam ports of Klikster’s guide](https://steamcommunity.com/sharedfiles/filedetails/?id=509795882). Stage **objectives** beyond Treasure Events are described at a high level in trophy guides; exact in-HUD mission strings for every sub-objective are **not fully verified** in this pass unless cited.

### 2.3 Syrup Village — `"Captain Kuro of the Thousand Plans"`

| Aspect | PW3 treatment | Playable vs cutscene |
| --- | --- | --- |
| Usopp barricade strategy | Protect barriers / defeat sapper while Usopp builds funnel walls | **Playable** objective + Treasure Event |
| Lead Kuro to Usopp | Herd Kuro toward NPC Usopp without finishing him early | **Playable** setup → **cutscene / TE** when they meet |
| Kuro duel | Defeat Kuro to clear stage | **Playable** boss |
| Villagers | Diary objective: clear without villagers fleeing | Soft fail condition, not a cutscene |
| Merry acquisition / Kaya gift | Not the mechanical focus of the stage (PW compresses ship fantasy lightly) | Mostly **off-stage / summary** relative to jah-piece needs |

**Crew unlock pacing:** Usopp becomes the arc’s narrative unlock; playable Usopp for the stage itself is limited in Legend Log (Treasure Event uses NPC Usopp). Free Log later expands character choice ([Game Modes / Free Log pattern in PW4 mirrors PW Free play](https://gamefaqs.gamespot.com/pc/268803-one-piece-pirate-warriors-4/faqs/78239/game-modes)).

### 2.4 Baratie — `"The Don's Offer"`

| Aspect | PW3 treatment | Playable vs cutscene |
| --- | --- | --- |
| Defend Baratie wharfs / territories | Hold Northwest / Central / Southwest Wharf | **Playable** |
| Stop Krieg’s first barrage | Rush South Shipwreck and defeat Krieg before MH5 opens | **Playable** (TE) |
| Sanji’s strategy | Capture while required territories stay intact | **Playable** → **cutscene / TE** |
| Mihawk | Locate and defeat Mihawk in a closed SE area after MH5 | **Playable duel** in PW3 (win condition for TE) |
| Gin / Fullbody | Present as stage noise / secondary fights; not always named TE targets | Mixed; many secondary names **compressed or omitted** (Fandom notes secondary antagonists often excluded) |

**Critical jah-piece deviation from PW3:** Canon Zoro vs Mihawk is a **scripted loss**. PW3 lets the player defeat Mihawk for a Treasure Event. jah-piece must **not** copy that win framing.

### 2.5 Arlong Park — `"Arlong Park"`

| Aspect | PW3 treatment | Playable vs cutscene |
| --- | --- | --- |
| Sanji opens with fish-man captains | Timed captain clear as Sanji | **Playable** (forces role) |
| Protect villagers | No major villager units flee | **Playable** failure condition |
| Hatchan twice as Zoro | Two Hatchan engagements before Arlong | **Playable** lieutenant duel (forces Zoro) |
| Reach Arlong with no Straw Hat fleeing | Escort / multi-member survival | **Playable** party-pressure (maps cleanly to C1-3 swap) |
| Arlong boss | Final clear target | **Playable** |

**Nami:** Emotional climax is framed around protecting the village / reaching Arlong without crew collapse. PW does not treat Arlong Park as Nami’s *join* event in the same way jah-piece has already locked Nami join at Orange Town.

### 2.6 Loguetown — `"The Legend Begins"`

| Aspect | PW3 treatment | Playable vs cutscene |
| --- | --- | --- |
| Zoro vs Tashigi | Required character fight for TE | **Playable** |
| Luffy vs Alvida | Alvida returns; defeat for TE | **Playable** mid-boss |
| Lightning rods vs Buggy | Destroy three rods to force Buggy’s long route | **Playable** chase / sabotage |
| Smoker | Present as Marine pressure in Loguetown / later Alabasta stages; Loguetown itself is escape-oriented | Mixed; full Smoker “win” is not the East Blue fantasy jah-piece wants |
| Roger platform / Dragon | Tone-setting for “beginnings and endings” | Primarily **cutscene / atmosphere** in musou framing |
| Reverse Mountain | **Skipped** in PW3 | N/A (jah-piece keeps RM as gate after Loguetown) |

### 2.7 Pirate Warriors 1 East Blue (secondary)

PW1 Main Log East Blue coverage (verified at location / episode level, not every HUD string):

| Episode (GameFAQs InfernoCrossing / board lists) | Locale | Boss framing |
| --- | --- | --- |
| Ep.1 “Buggy the Clown” | Orange Town | vs Buggy |
| Ep.2 “Pirate Fleet Commodore Don Krieg” | Baratie | vs Krieg |
| Ep.3 “The Monster from the Grand Line” | Cocoyashi / Arlong Park | vs Arlong |
| Then Drum… | — | Skips Syrup Village and Loguetown |

Sources: [GameFAQs PW1 walkthrough TOC](https://gamefaqs.gamespot.com/ps3/641698-one-piece-pirate-warriors/faqs/65426); [GameFAQs board episode list](https://gamefaqs.gamespot.com/boards/641698-one-piece-pirate-warriors/64125108); [Fandom / mirror location lists](https://one-piecewiki.com/wiki/one-piece-pirate-warriors/).

**Verified:** PW1 **skips Syrup Village and Loguetown**. Do not invent PW1 stage names for those arcs.

---

## 3. What jah-piece should copy from Pirate Warriors

1. **One arc ≈ one authored “stage spine,” not a musou map.** Keep PW’s beat compression (arrival → lieutenants → boss → depart), but express it as open-world story beats on remapped islands + sea, not territory capture HUD.
2. **Force the right crewmate for the right duel.** PW Treasure Events that require Zoro / Sanji / Usopp are the right instinct. In jah-piece, enforce via C1-3 swap prompts + role duel gates, not musou character-select screens.
3. **Lieutenant gauntlets before the tyrant.** Hatchan → Kuroobi/Chew → Arlong; Mohji/Cabaji → Buggy; Jango → Kuro. Keep these as playable mid-bosses.
4. **Loguetown as escape theater.** Copy PW’s sabotage / chase energy (rods, returning villains, Marine pressure). Do **not** make Smoker a normal win boss.
5. **Usopp strategy as a PLAYABLE plan beat.** Barricades / funnel / protect the liar’s plan is better as hybrid OW defense than a cutscene lecture.
6. **Diary-style optional mastery.** PW Legend Diary S-ranks can inspire optional “perfect clear” flags (no villager KO, no crewmate KO) without blocking main spine progress.
7. **Cut what PW cuts when budget is tight, but not our ship fantasy.** PW underplays Merry acquisition. jah-piece **must** make Going Merry a hard story/ship unlock at Syrup because Reverse Mountain depends on it.

---

## 4. What jah-piece should avoid

1. **Musou territory spam as the primary verb.** Our verbs are exploration, sailing, OW/TB combat, C1-5 bosses, naval battles.
2. **Winning the Mihawk fight.** PW3 TE “Defeat Mihawk” fights canon. jah-piece: scripted loss / HYBRID QTE that ends with Zoro scarred and standing.
3. **Skipping Reverse Mountain.** PW3 skips it; we need Loguetown → RM **gate** (soft level 12–14 placeholder, hard Merry + hull/sails, hard Loguetown story).
4. **Skipping Syrup / Merry.** PW1 skips Syrup; we cannot.
5. **Treating Nami’s join as Arlong Park.** Locked decision: Nami full join at Orange Town; Arlong Park is her personal arc.
6. **One-map-clears-all emotional weight.** Open world needs return visits, dual-layer islands, and side-story unlocks after canon clears.
7. **Inventing PW stage names.** Only use verified titles listed above.

---

## 5. Translation into East Blue arc specs (applied)

| Arc | PW lesson applied in `docs/product/arcs/` |
| --- | --- |
| Syrup Village | Usopp strategy PLAYABLE; Kuro C1-5; Merry hard unlock; Jango mid-boss; Ashes side story unlock |
| Baratie | Naval/Krieg galleon PLAYABLE; Sanji join; Mihawk **scripted loss**; Gin mercy beat |
| Arlong Park | Split duels + C1-3; villager protect optional mastery; Nami plea HYBRID; Arlong C1-5 |
| Loguetown | Escape theater; Smoker unwinnable; Buggy+Alvida return; Roger platform CUTSCENE; RM gate trigger |

---

## 6. Canon chapter ranges used (Fandom)

Verified 2026-12-28 against [Story Arcs](https://onepiece.fandom.com/wiki/Story_Arcs) and per-arc pages:

| Arc | Chapters | Episodes (optional) |
| --- | --- | --- |
| Syrup Village | 22–41 | 9–18 |
| Baratie | 42–68 | 19–30 |
| Arlong Park | 69–95 | 31–44 |
| Loguetown | 96–100 | 45, 48–53 |
| Reverse Mountain (gate only; out of full scope) | 101–105 | — |

Supporting analysis sites: [Library of Ohara](https://thelibraryofohara.com), [Arlong Park.net](https://arlongpark.net).

---

## 7. References

### Pirate Warriors

- https://onepiece.fandom.com/wiki/One_Piece:_Pirate_Warriors_3
- https://gamefaqs.gamespot.com/ps4/268804-one-piece-pirate-warriors-4/faqs/78239/dramatic-log
- https://gamefaqs.gamespot.com/pc/268803-one-piece-pirate-warriors-4/faqs/78239/1-alabasta-arc
- https://gamefaqs.gamespot.com/pc/268803-one-piece-pirate-warriors-4/faqs/78239/game-modes
- https://gamefaqs.gamespot.com/pc/268803-one-piece-pirate-warriors-4/faqs/78239/east-blue
- https://asobigokoro.work/Game-strategy-site/one-piece-pirate-warriors-4-dramatic-log-all-stages/
- https://www.truetrophies.com/t114442/lets-go-the-grand-line-trophy
- https://www.playstationtrophies.org/game/one-piece-pirate-warriors-3/guide/
- https://www.playstationtrophies.org/forum/topic/257304-one-piece-pirate-warriors-3-treasure-event-guide/
- https://steamcommunity.com/sharedfiles/filedetails/?id=509795882
- https://gamefaqs.gamespot.com/ps4/834698-one-piece-pirate-warriors-3/faqs/72328
- https://gamefaqs.gamespot.com/ps3/641698-one-piece-pirate-warriors/faqs/65426
- https://gamefaqs.gamespot.com/boards/641698-one-piece-pirate-warriors/64125108

### Canon

- https://onepiece.fandom.com/wiki/Story_Arcs
- https://onepiece.fandom.com/wiki/Syrup_Village_Arc
- https://onepiece.fandom.com/wiki/Baratie_Arc
- https://onepiece.fandom.com/wiki/Arlong_Park_Arc
- https://onepiece.fandom.com/wiki/Loguetown_Arc
- https://onepiece.fandom.com/wiki/Reverse_Mountain_Arc
- https://thelibraryofohara.com
- https://arlongpark.net

### Unverified / partial

- Full PW4 Treasure Log East Blue episode title inventory (only key/decisive titles sampled).
- Exact PW3 in-HUD mission string for every non-Treasure-Event sub-objective.
- Whether PW4 Treasure Log East Blue “Decisive Battle: The Greatest Evil of the East” maps 1:1 to Arlong (likely, but not confirmed beyond GameFAQs rank page wording).

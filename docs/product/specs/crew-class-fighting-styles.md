# C1-2: Distinct Crew Class Fighting Styles

**Cycle:** Cycle 1 (`C1-2`)  
**Issue:** [#2](https://github.com/jachiike-madubuko/jah-piece/issues/2)  
**Owner:** Jah-Piece Researcher  
**Scope:** Design and data-model specification only. No production `src/` changes in this cycle.  
**Status:** Depth spec for review before an isolated Proto slice and Google AI Studio handoff.  
**Revision:** Separates ship/crew `role` from combat `fightingStyle`; adds BG3 / D&D 5e 1-to-1 class mapping (Jah review on PR #3).

---

## 1. Executive Summary & Design Reasoning

### 1.1 Diagnosis: why roles feel the same today

Pillar 5 of `docs/product/roadmap.md` requires every crew member to feel mechanically distinct in combat, on the ship, and in exploration, with intentional crew swapping. The repo already has eight ship/crew roles in `src/data/crew.json` (`captain`, `swordsman`, `navigator`, `cook`, `shipwright`, `doctor`, `sniper`, `musician`), but combat identity collapses for three concrete reasons.

**Shared skill pool.** All crew draw from the same 11 entries in `src/data/powers.json`. Current overlaps:

| Power | Ship roles that share it |
| --- | --- |
| `pwr-iron-will` | captain, swordsman, shipwright |
| `pwr-foresight-step` | navigator, doctor, sniper |
| `pwr-rising-slash` | captain, swordsman |
| `pwr-broadside-sync` | captain, swordsman, navigator |
| `pwr-galley-tonic` | cook, doctor |
| `pwr-gale-palm` | captain, musician |

Only a few powers are flavored at all (`pwr-hull-breaker`, `pwr-pinpoint-shot`, `pwr-ember-kick`, `pwr-shanty-rally`). Even then, they sit in the same generic action/bonus shape: range, stamina cost, damage dice, optional status.

**Slot flattening in open-world combat.** `getFighterAttackSlots()` in `src/game/openWorldCombat.ts` maps skills by list order into J / K / L / I. Non-combo powers fill K then L; I falls back to the same `pwr-broadside-sync` Team Combo for anyone without a personal `crew-combo`. Swapping from Kaelen to Mira therefore often feels like a cosmetic HUD change, not a kit change.

**Turn-based parity without fighting-style verbs.** `combatEngine.ts` already supports action / bonus / reaction economy, cover, height advantage, AoE placement, and statuses (`burning`, `stunned`, `bolstered`, `guarded`, `bleeding`). It does not yet encode style resources, primer/detonator tags, or kit-gated targeting rules. `PowerData.requiredRole` exists in `src/data/schema.ts` but is unused by powers JSON, and there is no `fightingStyle` field at all.

**Mode handoff loss.** `store.setCombatMode()` currently tears down the live fight and restarts the encounter by ID. Cooldowns, buff timers, and positioning do not survive open-world ↔ turn-based switches. Distinct kits will feel brittle until a parity contract exists.

### 1.2 Critical design split: ship/crew role vs combat fighting style

Jah-Piece must stop treating “navigator” as both a roster job and a combat class.

| Concept | Field | Answers | Examples |
| --- | --- | --- | --- |
| **Ship / crew role** | `role: CrewRole` | What this person does on the ship, in exploration, story gates, and roster fantasy | `navigator`, `cook`, `shipwright` |
| **Combat fighting style** | `fightingStyle: FightingStyleId` | Which ClassKit they bring into open-world and turn-based combat | `weather-mage`, `hearth-striker`, `keel-bulwark` |

**Initial launch rule:** map the eight archetypes **1-to-1** via a default lookup (`ROLE_TO_DEFAULT_STYLE`) so existing crew records migrate cleanly.  
**Future rule:** recruits, Devil Fruit users, and custom builds may decouple them (a `navigator` who fights as `twin-tide-bladesman`, a `cook` who awakens a fruit and becomes `weather-mage`, and so on). Ship bonuses, story `requiredCrewRole` gates, and exploration hooks stay on `role`. Combat verbs, resources, and Team Combo tags stay on `fightingStyle`.

### 1.3 Design goal

Give each of the eight **default fighting styles** a closed signature kit with:

1. A unique combat verb (every 2–4 seconds in open-world; Action spend in turn-based).
2. A unique resource or cooldown rhythm.
3. A unique positioning / range job.
4. A unique Team Combo hook (Primer / Detonator / Enabler / Amplifier).
5. Dual-mode expression of the *same* kit in `openWorldCombat.ts` and `combatEngine.ts`.
6. A lightweight ship / exploration continuity note on the paired **role** (Pillar 5 continuity only; no naval/exploration redesign).

### 1.4 Core design principles

1. **Orthogonal identity.** `role` and `fightingStyle` are distinct data fields. Engines resolve combat from `fightingStyle` (falling back through `ROLE_TO_DEFAULT_STYLE[role]` for legacy rows).
2. **Zero core-loop overlap across fighting styles.** No two styles share the same primary verb, resource cadence, or default engagement band.
3. **One kit, two expressions.** Each ability has an open-world feel profile and a turn-based tactical profile.
4. **Four buttons stay learnable.** Open-world keeps J / K / L / I, authored per fighting style, not “first two skills in the array.”
5. **BG3 / 5e DNA, local rules.** Turn-based kits lean on Action / Bonus Action / Reaction, short-encounter resources, and status synergies, expressed through the repo’s existing d20 pipeline. Do not port full 5e spell lists.
6. **Synergy, not mandatory completeness.** Early parties of 1–4 clear content without a mandatory healer or tank style.
7. **Data-driven for Google AI Studio.** Prefer JSON kits + schema fields over `if (role === 'cook')` combat branches.
8. **Web performance budget.** Small resource scalars; reuse existing `OpenWorldVfxPulse` kinds and dice feed.

---

## 2. Reference Analysis (Tactical RPGs & Action Games)

### 2.1 Baldur’s Gate 3 / D&D 5e (primary class-identity reference)

See **§2.7** for the full 1-to-1 mapping table and how BG3/5e action economy strengthens both combat engines.

- **Takeaway:** Classes feel different because action economy + resource type + positioning create distinct decision trees, not because damage numbers differ.
- **Decision:** Each fighting style owns Action / Bonus / Reaction verbs, a short-encounter resource, and at least one status another style can amplify.

### 2.2 Divinity: Original Sin 2

- **Takeaway:** Surfaces and status combos make party composition expressive without forcing identical kits.
- **Decision:** Keep a small status set (`primed`, `marked`, `burning`, etc.) and detonator rules rather than a huge elemental matrix.

### 2.3 Into the Breach / XCOM

- **Takeaway:** Positioning jobs stick when each unit type owns a range band and a “wrong job” cost.
- **Decision:** Lock engagement bands on **fighting style** (melee / mid / skirmish / long / aura). Companion AI already approximates distance for sniper/navigator roles; style kits must reinforce the same idea for the player.

### 2.4 Fire Emblem / Yakuza: Like a Dragon

- **Takeaway:** Party fantasy sticks when jobs have exclusive verbs and a shared team-attack payoff.
- **Decision:** Role-favored weapons can stay on ship identity for now, but signature skills and Team Combos bind to `fightingStyle`.

### 2.5 One Piece: Pirate Warriors / Odyssey

- **Takeaway:** Straw Hat fantasy is “swap to the specialist whose verb solves this pack.”
- **Decision:** Crew swap changes dodge profile and attack silhouette via fighting style. Ship role can stay constant while style changes in future fruit builds.

### 2.6 Granblue Fantasy: Relink / Genshin / Hades

- **Takeaway:** Primer → detonator loops and cadence/risk posture differentiate casts without huge move lists.
- **Decision:** Combo tags on powers; cap each kit at basic + 2 signatures + 1 burst.

### 2.7 BG3 / D&D 5e 1-to-1 Class Mapping Table

**Scope note on accuracy.** Baldur’s Gate 3 ships **12 core classes**: Barbarian, Bard, Cleric, Druid, Fighter, Monk, Paladin, Ranger, Rogue, Sorcerer, Warlock, Wizard. **Artificer is tabletop D&D 5e (and some mods), not a core BG3 class.** This table assigns each ship/crew role a **non-overlapping core BG3 class** (plus a BG3 subclass where one exists). Where a 5e-only archetype adds useful flavor (for example Artificer for shipwright crafting fantasy), it is called out explicitly as **5e-only overlay**, not as the combat class the engines implement.

| Ship / Crew Role (`role`) | Default Fighting Style (`fightingStyle`) | BG3 / D&D 5e Class & Subclass inspiration | Core BG3 / 5e mechanical DNA | Open-world feel | Turn-based tactical translation |
| --- | --- | --- | --- | --- | --- |
| `captain` | **Gale Oathblade** (`gale-oathblade`) | **BG3 Paladin** — Oath of Vengeance (oath spells + Channel Oath; smite-style burst spend) | Action smites/strikes; Bonus for oath utility; Reaction opportunity / defensive options; aura-like ally support; short-encounter Channel resource | Mid-range commander who hits, then spends Will/Command Meter on Orders and a crew surge | Action strike or Gale Palm; Bonus Order; Burst spends meter like a smite/Channel window; Amplifies allies in range |
| `swordsman` | **Twin-Tide Bladesman** (`twin-tide-bladesman`) | **BG3 Fighter** — Battle Master (Superiority Dice; Riposte / Trip / Push maneuvers) | Action Attack(s); Bonus limited; **Reaction Riposte** is signature; Superiority Dice as per-encounter charges | Close duelist who answers hits and detonates marked openings | Bonus enters Riposte Stance; Reaction spends Focus Edge; Action Rising Slash / Twin Eclipse as detonator |
| `navigator` | **Weather Mage** (`weather-mage`) | **BG3 Sorcerer** — Storm Sorcery (Tempestuous magic / storm movement; metamagic-like reposition) | Action spell; Bonus metamagic or storm step; limited sorcery-point-like pips; zone control, not tanking | Skirmisher who drops squalls, then sidesteps with Foresight Step | Action Squall / Tempest zones; Bonus free move; Barometer pips ≈ sorcery points per encounter |
| `cook` | **Hearth Striker** (`hearth-striker`) | **BG3 Monk** — Way of the Open Hand (Flurry, mobility, martial “kicks”) | Action Attack; Bonus Flurry-like spend; Ki points per short rest / encounter; aggressive tempo into sustain | Heat-building kick fighter who converts pressure into meals | Action Ember Kick; Bonus Galley Tonic spends Heat; Burst Banquet when Hot (Ki-like spend) |
| `shipwright` | **Keel Bulwark** (`keel-bulwark`) | **BG3 Barbarian** — Wildheart (Bear-style damage resistance fantasy). **5e-only overlay:** Artificer flavor for crafting/ship repair fantasy — *not* a BG3 combat class | Rage/Brace as defensive resource; Action heavy hit; Bonus defensive; frontline positioning | Slow armored slam-and-hold frontliner who drops barricades | Bonus Brace Plate; Action Hull Breaker; Burst Drydock Barricade spawns cover; Brace Integrity ≈ Rage window |
| `doctor` | **Tide Mender** (`tide-mender`) | **BG3 Cleric** — Life Domain (Disciple of Life healing; Channel Divinity heal burst) | Action cantrip/attack or disrupt; Bonus heal; Channel Divinity as rare big heal; concentration-like care for allies | Mid-range triage specialist: cleanse, allocate heals, short surgical disrupt | Bonus Triage Dart (cleanse + heal); Action Nerve Pinch; Burst Field Surgery ≈ Channel Divinity |
| `sniper` | **Crow’s Nest Marksman** (`crows-nest-marksman`) | **BG3 Ranger** — Hunter (Colossus/Horde breakers) with **Hunter’s Mark**-style single-target focus (Ranger spell available in BG3) | Action bow/shot; Bonus Mark; concentration-like Mark upkeep; long-range positioning + height | Stillness builds Focus; Mark then charged Execution from elevation | Bonus Hunter’s Mark (`marked`); Action Pinpoint; Burst Gilded Execution auto-crit window with Mark + height |
| `musician` | **Shanty Weaver** (`shanty-weaver`) | **BG3 Bard** — College of Lore (Cutting Words / Magical Secrets fantasy) or Valor for martial light support; Bardic Inspiration as Amplify DNA | Action cantrip/control; Bonus Inspiration; short-rest Inspiration dice; aura support | Beat Track rhythm buffer who primes with Discordant Wave and amplifies the squad | Bonus Shanty (heal + Bolster ≈ Inspiration); Action sonic primer; Burst Crescendo scales with allies |

**Unused core BG3 classes (intentionally left free for future styles):** Druid, Rogue, Warlock, Wizard.  
**Unused as combat defaults:** Artificer (5e-only). May later inspire a non-default fighting style or shipwright exploration tools without becoming a ninth overlapping combat verb.

#### How BG3 / 5e DNA strengthens `jah-piece` engines

**Turn-based (`combatEngine.ts`).** The engine already mirrors 5e’s spine: Action / Bonus / Reaction flags on `Combatant`, d20 + modifiers, cover, height advantage, AoE placement, and timed statuses. Fighting styles should deepen that spine the way BG3 classes do:

- Spend **Action** on the style’s primary verb.
- Spend **Bonus** on setup (Mark, Brace, Order, Triage, Shanty, Riposte Stance, Foresight Step).
- Spend **Reaction** where the fantasy demands it (Bladesman Riposte first).
- Treat class resources as **per-encounter** (Superiority / Ki / Sorcery / Channel / Inspiration analogues), not infinite cooldowns pretending to be classes.
- Prefer **synergy statuses** over raw damage inflation (Mark → Execution, Primed → Detonate), the same way BG3 rewards wet + lightning or Hunter’s Mark uptime.

**Open-world (`openWorldCombat.ts`).** BG3 identity still maps if resources become meters/charges/stances and Action/Bonus/Reaction become J/K/L timing plus dodge i-frames:

- Action ≈ committed J / K presses with hit-shape geometry.
- Bonus ≈ L setups with shorter recovery.
- Reaction ≈ timed Riposte / guard windows against telegraphs.
- Short-rest resources ≈ fight-local meters that refill between encounters, not mid-combo full resets.
- Concentration-like Mark / Brace = exclusive or refreshable buffs with clear cancel rules on mode toggle.

This bridge keeps one `ClassKit` honest in both modes without inventing a second ruleset.

---

## 3. Dual-Mode Combat Architecture (Open-World ↔ Turn-Based Parity)

### 3.1 Shared kit object (keyed by fighting style)

Every **fighting style** owns one `ClassKit` consumed by both engines. Ship `role` does not own the kit.

- `basicAttack` → open-world **J**; turn-based weapon strike (existing path).
- `signatureA` / `signatureB` → open-world **K** / **L**; turn-based Action or Bonus per `actionType`.
- `burst` → open-world **I** (personal ultimate / authored Team Combo starter); turn-based expensive Action.
- `resource` → open-world meters/charges/timers; turn-based charges or per-encounter builds.
- `comboRole` → default Team Combo contribution tag for that style.

Resolution order at runtime:

1. If `crew.fightingStyle` is set → load that kit.  
2. Else → `ROLE_TO_DEFAULT_STYLE[crew.role]` → load that kit.  
3. Else → safe captain default (`gale-oathblade`) and log a data warning.

### 3.2 Open-world expression (`openWorldCombat.ts`)

| Concern | Fighting-style mapping |
| --- | --- |
| Aim / hitbox | `openWorld.hitShape`: `meleeArc`, `thrust`, `projectile`, `beam`, `aoePulse`, `cone`, `aura` |
| Dodge / guard / tempo | Style may bias dodge multipliers or grant brief `guardBuffTimer` / `bolsterBuffTimer` |
| Cooldowns | Per-slot seconds authored on each skill’s `openWorld.cooldownSeconds` |
| Class resource | `classResources: Record<crewId, ClassResourceRuntime>` on fight state |
| Team Combo | Standing allies + style tag conditions; no silent Twin Tide fallback for every kit |

### 3.3 Turn-based expression (`combatEngine.ts`)

| Concern | Fighting-style mapping |
| --- | --- |
| Action economy | `actionType` + optional `consumesReaction` |
| Range / AoE | Existing `range`, `aoeRadius`, cover, height |
| Dice | Existing d20 + `damageDice` + `scalingStat` |
| Status | Existing statuses plus `primed`, `marked`, `resonating`, `braced` |
| Movement job | Kits declare `engagementBand`; optional free reposition on Bonus |
| Class resource | `Combatant.classResource` |

`Combatant.role` may still store ship role for UI/boarding copy. Combat verbs resolve from `fightingStyle` / kit id copied onto the combatant.

### 3.4 State mapping contract (target behavior)

`setCombatMode` must stop restarting encounters cold. Target handoff:

| State | Open-world → Turn-based | Turn-based → Open-world |
| --- | --- | --- |
| HP / stamina | Copy combatant ↔ crew + enemies | Same |
| Positions | Snapshot XYZ into combatant positions | Place OW enemies at combatant XYZ |
| Statuses | `turnsLeft` ↔ `timeLeft` (1 turn ≈ 4.0s) | Inverse |
| Cooldowns | Seconds → `ceil(seconds / 4)` turns unavailable | Turns × 4s |
| Class resources | Preserve value/max (keyed by crewId + style id) | Preserve |
| Buff timers | Seconds → turns | Turns → seconds |
| Initiative | Fresh roll on OW→TB | N/A |
| Fighting style | Preserve on combatants | Preserve |

**Flee / reset:** Fleeing clears fight-local resources and cooldowns; keeps HP/stamina/inventory and both `role` and `fightingStyle` on the crew record.

### 3.5 Control continuity

- Open-world: J/K/L/I + dodge + crew swap 1–4 (existing). Slot labels come from active fighter’s **fighting style**.
- Turn-based: weapon / powers / move / dash / food; powers filtered from the active combatant’s **kit**, not a flat shared list.
- Swapping mid-OW fight recalculates dodge from the new fighter’s speed (already implemented) and swaps style HUD / resource widget.

---

## 4. Per-Style Combat Identity — All 8 Default Fighting Styles

Each subsection pairs the **default ship role** with its **default fighting style**. Combat text binds to the style. Ship/exploration notes bind to the role.

Shared notation: **OW** = open-world; **TB** = turn-based; combo hooks = **Primer / Detonator / Enabler / Amplifier**.

### 4.1 Role `captain` → Style **Gale Oathblade** (`gale-oathblade`)

**BG3 DNA:** Paladin (Oath of Vengeance) — smite/Channel spend + ally aura pressure.  
**Archetype & fantasy.** Mid-range field general. Wind-channeling striker who spends Will to reorder the fight, then cashes tempo into a crew-wide surge.

**Signature moveset**

| Slot | Name | OW feel | TB mechanics |
| --- | --- | --- | --- |
| Basic (J) | Cutlass Gale-Cut | Fast melee arc, short lunge | Weapon strike, Action, melee range |
| Sig A (K) | Gale Palm | Cyclone pulse; knocks light foes | Action, range 6.5, AoE 3.6, `2d6+4` (`powerMastery`), `stunned` |
| Sig B (L) | Order: Iron Horizon | Command shout; self Guarded + ally Bolster | Bonus, range 6, `guarded` self + `bolstered` ally |
| Burst (I) | Twin Tide Volley | Crew pincer + shockwave | Action, AoE 4.2, `3d6+5`, `burning`; full effect needs ≥1 ally; solo half-power |

**Resource.** **Command Meter (0–100).** Basics +8; Sig A +12; Sig B spends 25; Burst spends 100 (or 70 reduced). Per-encounter Channel/smite analogue.  
**Range.** Mid (3–7 m).  
**Team combo.** Enabler + Amplifier.  
**Role continuity (ship/exploration).** `shipBonus.morale`; Orders rhyme with deck leadership. Combat kit may later diverge if a captain recruits with a different `fightingStyle`.

### 4.2 Role `swordsman` → Style **Twin-Tide Bladesman** (`twin-tide-bladesman`)

**BG3 DNA:** Fighter (Battle Master) — Superiority Dice + Reaction Riposte.  
**Archetype & fantasy.** Close-range counter-assassin. Wins by reading one target and answering with a heavier blade string.

**Signature moveset**

| Slot | Name | OW feel | TB mechanics |
| --- | --- | --- | --- |
| Basic (J) | Twin Sabre String | 2-hit melee string | Weapon Action; crit may apply `bleeding` |
| Sig A (K) | Rising Slash | Upward crescent; gap-close | Action, range 3.4, `2d8+3` (`strength`), `bleeding` |
| Sig B (L) | Riposte Stance | Next connecting hit negated once + auto-counter | Bonus → `braced` + Reaction armed |
| Burst (I) | Twin Eclipse | Committed dash through primary | Action line thrust; consumes Riposte for crit 19–20 |

**Resource.** **Focus Edge (0–3 charges)** ≈ Superiority Dice. Riposte/crit generates 1; Burst spends 3.  
**Range.** Melee (0–3.5 m). Soft Burst penalty beyond 6 m.  
**Team combo.** Detonator (vs `primed`/`marked`); Primer via bleeding for Hearth Striker follow-ups.  
**Role continuity.** Boarding/cannon ship bonus; deck-duel fantasy.

### 4.3 Role `navigator` → Style **Weather Mage** (`weather-mage`)

**BG3 DNA:** Sorcerer (Storm Sorcery) — storm spells + tempestuous reposition.  
**Archetype & fantasy.** Pressure-front controller. Creates safe lanes, marks weather hazards, relocates tempo. Nami-like combat fantasy without binding “navigator” forever to this kit.

**Signature moveset**

| Slot | Name | OW feel | TB mechanics |
| --- | --- | --- | --- |
| Basic (J) | Staff Arc | Mid projectile bolt | Ranged Action, 8 m |
| Sig A (K) | Squall Bolt | Sky lightning on a point | Action, range 8.5, AoE 3.4, `2d6+3` (`powerMastery`), `stunned` |
| Sig B (L) | Foresight Step | Instant sidestep; brief Bolster | Bonus, self-move ≤4 m, `bolstered` |
| Burst (I) | Charted Tempest | Delayed storm zone | Action, hazard 5 m for 8s / 2 turns; enemies inside `primed` |

**Resource.** **Barometer (0–4 pips)** ≈ Sorcery Points. Sig A spends 1; Burst spends 3; Step free but CD-gated.  
**Range.** Skirmish (6–10 m). Sig A interrupted if enemy within 2 m.  
**Team combo.** Primer; Enabler via Step.  
**Role continuity.** Sailing-speed ship bonus; chart reading on the open sea. A future navigator recruit could ship as Weather Mage *or* another style.

### 4.4 Role `cook` → Style **Hearth Striker** (`hearth-striker`)

**BG3 DNA:** Monk (Open Hand) — Ki spend, kick tempo, Bonus martial burst.  
**Archetype & fantasy.** Aggressive sustain fighter. Kicks apply heat; meals convert pressure into recovery.

**Signature moveset**

| Slot | Name | OW feel | TB mechanics |
| --- | --- | --- | --- |
| Basic (J) | Pan-Iron Jab / Heel | Fast melee; builds Heat | Melee Action |
| Sig A (K) | Ember Kick | Spinning fiery kick | Action, range 3.0, `2d6+4` (`speed`), `burning` |
| Sig B (L) | Galley Tonic | Toss restorative flask | Bonus, range 5, heal 18 |
| Burst (I) | Banquet Break | Skillet shockwave; light ally heal | Action, AoE 3.5, `2d6+2` + heal 8; requires Heat ≥ 60 |

**Resource.** **Heat (0–100)** ≈ Ki aggressiveness. Basics +8; Ember +15; Tonic spends 20; Burst spends 60.  
**Range.** Melee brawler with brief Tonic disengage.  
**Team combo.** Primer (`burning`); Amplifier on Banquet.  
**Role continuity.** Meal healing ship bonus; exploration cooking. Distinct from Tide Mender: no cleanse identity; heal tied to Heat aggression.

### 4.5 Role `shipwright` → Style **Keel Bulwark** (`keel-bulwark`)

**BG3 DNA:** Barbarian (Wildheart) for combat brace/resist. **5e Artificer** is craft/ship fantasy overlay only (not a BG3 class).  
**Archetype & fantasy.** Armored frontliner and structure breaker. Creates cover, absorbs hits, cracks clusters.

**Signature moveset**

| Slot | Name | OW feel | TB mechanics |
| --- | --- | --- | --- |
| Basic (J) | Halberd Drive | Slow heavy melee | Heavy Action, range 3.6, `2d6+4` |
| Sig A (K) | Hull Breaker | Ground slam shockwave | Action, AoE 3.0, `2d8+5` (`strength`), `stunned` |
| Sig B (L) | Brace Plate | Raise guard; OW taunt nearest | Bonus, `guarded` + `braced` |
| Burst (I) | Drydock Barricade | Temporary cover / shield wall | Action; spawn cover (TB) or guard zone (OW); allies inside `guarded` |

**Resource.** **Brace Integrity (0–100)** ≈ Rage window. Damage taken while Braced converts to Integrity; Burst spends 80.  
**Range.** Frontline (0–4 m). Lowest mobility.  
**Team combo.** Enabler (cover); Amplifier for allies firing from Barricade.  
**Role continuity.** Hull ship bonus; mid-storm patching fantasy stays on the **role** even if a shipwright later fights as another style.

### 4.6 Role `doctor` → Style **Tide Mender** (`tide-mender`)

**BG3 DNA:** Cleric (Life Domain) — Bonus heals, Channel-like burst, ally-first decisions.  
**Archetype & fantasy.** Precision medic and disruptor. Removes pressure; surgical short-range disrupt. Does not steal Crow’s Nest long-range identity.

**Signature moveset**

| Slot | Name | OW feel | TB mechanics |
| --- | --- | --- | --- |
| Basic (J) | Scalpel Shot | Short flintlock poke | Ranged Action, range 6.5 |
| Sig A (K) | Triage Dart | HoT + cleanse one DoT | Bonus, range 7, heal 12 + remove `burning` or `bleeding` |
| Sig B (L) | Nerve Pinch | Short disrupt | Action, range 2.5, `1d6+2`, `stunned` |
| Burst (I) | Field Surgery Protocol | Channel big party heal + full cleanse | Action, heal pool 36 split; long OW channel cancellable |

**Resource.** **Triage Charges (0–3)** ≈ Channel / spell-slot heal budget. Sig A spends 1; Burst spends 3.  
**Range.** Mid support (4–7 m).  
**Team combo.** Enabler; Amplifier (`bolstered` after Surgery).  
**Role continuity.** Herb/yield ship bonus; field apothecary exploration.

### 4.7 Role `sniper` → Style **Crow’s Nest Marksman** (`crows-nest-marksman`)

**BG3 DNA:** Ranger (Hunter) + Hunter’s Mark concentration fantasy.  
**Archetype & fantasy.** Long-range finisher. Owns height and marks.

**Signature moveset**

| Slot | Name | OW feel | TB mechanics |
| --- | --- | --- | --- |
| Basic (J) | Flintlock Shot | Precise projectile; aim slows move | Ranged Action, range 9 |
| Sig A (K) | Pinpoint Shot | High-accuracy long shot | Action, range 10.5, `2d6+4` (`speed`); height dice apply |
| Sig B (L) | Hunter’s Mark | Apply `marked`; allies gain +hit | Bonus, range 12, `marked` 2 turns / 8s |
| Burst (I) | Gilded Execution | Charged shot; interruptible OW | Action, range 12, `3d8+4`; auto-crit if `marked` + height advantage |

**Resource.** **Focus (0–100).** Stillness / high ground builds; moving drains. Burst needs Focus ≥ 80. Concentration-like Mark: refreshing Mark on a new target clears the old one.  
**Range.** Backline (8–14 m). Accuracy soft-fail under 3 m.  
**Team combo.** Primer (Mark); Detonator (Execution).  
**Role continuity.** Cannon accuracy ship bonus; crow’s-nest callouts.

### 4.8 Role `musician` → Style **Shanty Weaver** (`shanty-weaver`)

**BG3 DNA:** Bard (College of Lore / Valor) — Inspiration Amplify + control cantrip.  
**Archetype & fantasy.** Rhythm buffer and control aura. Modest direct damage; wins by making the squad’s verbs louder.

**Signature moveset**

| Slot | Name | OW feel | TB mechanics |
| --- | --- | --- | --- |
| Basic (J) | Concertina Bash | Short melee tap; +1 Beat | Melee Action, low damage |
| Sig A (K) | Discordant Wave | Conical sonic shove | Action, cone ~6 m, `1d8+3` (`willpower`), `primed` |
| Sig B (L) | Horizon Shanty | Aura heal + Bolster | Bonus, range 8, heal 10 + `bolstered` |
| Burst (I) | Crescendo Chain | Team Combo conductor | Action/Combo; scales with allies; applies `resonating` |

**Resource.** **Beat Track (0–8)** ≈ Bardic Inspiration pool with decay if inactive. Wave +2; Shanty spends 3; Crescendo spends 6.  
**Range.** Mid aura (4–8 m). Must stay near allies.  
**Team combo.** Amplifier primary; Primer via Wave.  
**Role continuity.** Loyalty/morale ship bonus; shanties drive crew cohesion on deck.

### 4.9 Identity matrix (role ↔ style)

| `role` | Default `fightingStyle` | Verb | Resource | Band | Combo default | BG3 class |
| --- | --- | --- | --- | --- | --- | --- |
| captain | `gale-oathblade` | Command + mid burst | Command Meter | Mid | Enabler / Amplifier | Paladin |
| swordsman | `twin-tide-bladesman` | Duel / riposte | Focus Edge | Melee | Detonator | Fighter |
| navigator | `weather-mage` | Zone / relocate | Barometer | Skirmish | Primer | Sorcerer |
| cook | `hearth-striker` | Heat kick + meal | Heat | Melee | Primer / Amplifier | Monk |
| shipwright | `keel-bulwark` | Brace / break | Brace Integrity | Front | Enabler | Barbarian |
| doctor | `tide-mender` | Triage / cleanse | Triage Charges | Mid | Enabler / Amplifier | Cleric |
| sniper | `crows-nest-marksman` | Mark / execute | Focus | Long | Primer / Detonator | Ranger |
| musician | `shanty-weaver` | Aura / rhythm | Beat Track | Mid aura | Amplifier / Primer | Bard |

---

## 5. Team Combo & Synergy Matrix

Combos resolve by **fighting style tags**, not ship role. Early parties still work when defaults are 1-to-1 with roles.

### 5.1 Tag rules

- **Primer:** Applies `primed`, `marked`, `burning`, or `resonating`.
- **Detonator:** Extra die and/or +AoE vs primed/marked targets.
- **Enabler:** Movement, cover, cleanse, or hit-buff.
- **Amplifier:** Scales with ally count or prolongs buff windows.

Open-world **I** checks the active fighter’s **style burst/combo power** plus ally style tags within 12 m.

### 5.2 Concrete 2-style chains

| Chain | Trigger | OW payoff | TB payoff | Guardrail |
| --- | --- | --- | --- | --- |
| Weather Mage → Twin-Tide Bladesman | Squall/`primed` then Rising Slash / Twin Eclipse | Detonation bonus + stun extend | Extra die + easier hit | Cap +1 die |
| Crow’s Nest → Twin-Tide | Mark then Eclipse / Execution | High-roll window | Auto-crit needs Mark + height or Riposte | Mark unique |
| Hearth Striker → Shanty Weaver | Burning + Shanty | Hotter aura payoff | Heal + Bolster after DoT | Heat spend gates loops |
| Keel Bulwark → Crow’s Nest | Barricade then Pinpoint | Guarded charge window | Cover + height readable | Barricade long CD |
| Tide Mender → Gale Oathblade | Triage then Order | Safer Order cast | Bonus Order after Triage | Triage finite |
| Shanty Weaver → any Detonator | Discordant `primed` then Detonator I | Shared combo VFX | Resonating +hit | Beat decay |

### 5.3 Concrete 3-style chains

1. **Weather Mage Primer → Shanty Weaver Amplifier → Twin-Tide Detonator**  
2. **Keel Bulwark Enabler → Crow’s Nest Primer → Hearth Striker clear**  
3. **Tide Mender Enabler → Gale Oathblade Amplifier → Weather Mage Primer**

### 5.4 Anti-degenerate rules

1. Detonation bonus once per target per 4s / once per TB round.  
2. Hearth Striker heal spends Heat; Tide Mender heal spends Triage — never share one heal ID.  
3. Team Combo stamina +4 per ally beyond 2.  
4. Solo Gale Oathblade Burst usable at reduced power.  
5. Status list stays small.  
6. Future decoupled builds still use style tags; ship role never gates detonation math.

---

## 6. Data-Model & TypeScript Schema Specification

### 6.1 Grounding in current shapes

Extend, do not replace:

- `CrewMemberData.role` + `skills: string[]` in `src/data/schema.ts` / `crew.json`
- `PowerData` (+ unused `requiredRole`)
- `Combatant` in `combatEngine.ts`
- `OpenWorldFightState` + `getFighterAttackSlots()` in `openWorldCombat.ts`
- Store: `activeCrewId`, `combat`, `openWorldFight`, `combatMode`

### 6.2 New / extended types

```ts
/** Ship / crew roster job (exploration, ship bonus, story gates). */
export type CrewRole =
  | 'captain'
  | 'swordsman'
  | 'navigator'
  | 'cook'
  | 'shipwright'
  | 'doctor'
  | 'sniper'
  | 'musician'
  | 'helmsman';

/** Combat class / kit identity (open-world + turn-based). Orthogonal to CrewRole. */
export type FightingStyleId =
  | 'gale-oathblade'
  | 'twin-tide-bladesman'
  | 'weather-mage'
  | 'hearth-striker'
  | 'keel-bulwark'
  | 'tide-mender'
  | 'crows-nest-marksman'
  | 'shanty-weaver';

/** Launch defaults: 1-to-1 mapping for migration and missing fields. */
export const ROLE_TO_DEFAULT_STYLE: Record<Exclude<CrewRole, 'helmsman'>, FightingStyleId> = {
  captain: 'gale-oathblade',
  swordsman: 'twin-tide-bladesman',
  navigator: 'weather-mage',
  cook: 'hearth-striker',
  shipwright: 'keel-bulwark',
  doctor: 'tide-mender',
  sniper: 'crows-nest-marksman',
  musician: 'shanty-weaver',
};

export function resolveFightingStyle(member: {
  role: CrewRole;
  fightingStyle?: FightingStyleId;
}): FightingStyleId {
  if (member.fightingStyle) return member.fightingStyle;
  if (member.role !== 'helmsman' && ROLE_TO_DEFAULT_STYLE[member.role]) {
    return ROLE_TO_DEFAULT_STYLE[member.role];
  }
  return 'gale-oathblade';
}

export type ComboTag = 'primer' | 'detonator' | 'enabler' | 'amplifier';
export type EngagementBand = 'melee' | 'mid' | 'skirmish' | 'long' | 'aura';
export type ClassResourceKind = 'meter' | 'charges' | 'stance';

export interface ClassResourceDef {
  id: string;
  label: string;
  kind: ClassResourceKind;
  max: number;
  regenPerSecond?: number;
  regenPerTurn?: number;
  decayPerSecond?: number;
}

export type OpenWorldHitShape =
  | 'meleeArc'
  | 'thrust'
  | 'projectile'
  | 'beam'
  | 'aoePulse'
  | 'cone'
  | 'aura';

export interface OpenWorldPowerProfile {
  cooldownSeconds: number;
  hitShape: OpenWorldHitShape;
  dashDistance?: number;
  chargeSeconds?: number;
  resourceCost?: number;
  resourceGain?: number;
  vfxKind: 'slash' | 'energy' | 'dodge' | 'hit' | 'guard' | 'combo' | 'heal';
}

export interface TurnBasedPowerProfile {
  actionType: 'action' | 'bonus' | 'reaction';
  resourceCost?: number;
  resourceGain?: number;
  movementGranted?: number;
  spawnsCover?: boolean;
  placesZoneRadius?: number;
  placesZoneTurns?: number;
}

export interface PowerData {
  id: string;
  name: string;
  category: PowerCategory;
  actionType: 'action' | 'bonus' | 'reaction';
  range: number;
  staminaCost: number;
  damageDice: string;
  scalingStat: 'strength' | 'willpower' | 'powerMastery' | 'speed';
  statusEffect?: StatusEffectId;
  healAmount?: number;
  aoeRadius?: number;
  /** @deprecated Prefer requiredFightingStyle. Kept for one migration cycle. */
  requiredRole?: CrewRole;
  requiredFightingStyle?: FightingStyleId;
  description: string;
  comboTag?: ComboTag;
  kitSlot?: 'signatureA' | 'signatureB' | 'burst' | 'basicTechnique';
  openWorld?: OpenWorldPowerProfile;
  turnBased?: TurnBasedPowerProfile;
}

export type StatusEffectId =
  | 'burning'
  | 'stunned'
  | 'bolstered'
  | 'guarded'
  | 'bleeding'
  | 'primed'
  | 'marked'
  | 'resonating'
  | 'braced';

export interface ClassKitData {
  id: string; // e.g. 'kit-weather-mage'
  fightingStyle: FightingStyleId;
  displayName: string; // 'Weather Mage'
  bg3Inspiration: string; // documentation string
  engagementBand: EngagementBand;
  resource: ClassResourceDef;
  signaturePowerIds: [string, string, string];
  basicTechniquePowerId?: string;
  defaultComboTag: ComboTag;
  /** Default ship role that uses this kit at launch; not a hard runtime bind. */
  defaultShipRole: CrewRole;
  shipFantasyNote: string;
}

export interface CrewMemberData {
  id: string;
  name: string;
  epithet: string;
  role: CrewRole; // ship / roster / exploration job
  fightingStyle?: FightingStyleId; // combat kit; omit → ROLE_TO_DEFAULT_STYLE[role]
  recruited: boolean;
  homeIslandId: string;
  recruitCostGold: number;
  level: number;
  xp: number;
  loyalty: number;
  stats: CharacterStats;
  weaponId: string;
  skills: string[]; // power IDs; should match resolved kit signatures
  shipBonus: {
    label: string;
    stat: 'speed' | 'hull' | 'cannon' | 'yield' | 'heal' | 'morale';
    value: number;
  };
  appearance: {
    coatColor: string;
    accentColor: string;
    hatStyle: 'straw' | 'tricorn' | 'bandana' | 'goggles' | 'cap';
  };
  bio: string;
  autonomyProfile?: CrewAutonomyProfile;
}

export interface ClassResourceRuntime {
  id: string;
  value: number;
  max: number;
  stanceActive?: boolean;
  stanceTimeLeft?: number;
}

export interface Combatant {
  // ...existing fields...
  role?: string; // ship role for UI
  fightingStyle?: FightingStyleId;
  classKitId?: string;
  classResource?: ClassResourceRuntime;
}

export interface OpenWorldFightState {
  // ...existing fields...
  classResources?: Record<string, ClassResourceRuntime>;
  comboLockoutTimer?: number;
}
```

### 6.3 JSON layout & migration

Add `src/data/classKits.json` (implementation cycle), one kit per `FightingStyleId`.

Migration for existing `crew.json` rows:

1. Leave `role` unchanged (ship identity).  
2. Optionally write `fightingStyle` explicitly, or omit and rely on `ROLE_TO_DEFAULT_STYLE`.  
3. Replace overlapping `skills` with the default style’s signature power IDs.  
4. Set `requiredFightingStyle` on new powers; keep `requiredRole` as deprecated alias that maps through the default table for one cycle.  
5. Change `getFighterAttackSlots` to resolve via `resolveFightingStyle(fighter)` → kit slots.  
6. Story gates that check `requiredCrewRole` remain role-based; do not silently retarget them to fighting style.

### 6.4 Backwards compatibility

| Case | Strategy |
| --- | --- |
| Old save without `fightingStyle` | `resolveFightingStyle` via role default |
| Imported JSON missing `classKits` | Code defaults from `ROLE_TO_DEFAULT_STYLE` |
| Powers missing `openWorld` profile | Fall back to category cooldown helpers |
| Future decoupled recruit | Persist explicit `fightingStyle` ≠ default; ship bonus still from `role` |
| Mid-fight mode toggle before handoff lands | Keep restart behind flag until §3.4 ships |

### 6.5 Example kits (3 contrasting styles)

**Twin-Tide Bladesman**

```json
{
  "id": "kit-twin-tide-bladesman",
  "fightingStyle": "twin-tide-bladesman",
  "displayName": "Twin-Tide Bladesman",
  "bg3Inspiration": "BG3 Fighter (Battle Master) — Superiority Dice + Riposte",
  "engagementBand": "melee",
  "resource": {
    "id": "focus-edge",
    "label": "Focus Edge",
    "kind": "charges",
    "max": 3
  },
  "signaturePowerIds": [
    "pwr-rising-slash",
    "pwr-riposte-stance",
    "pwr-twin-eclipse"
  ],
  "defaultComboTag": "detonator",
  "defaultShipRole": "swordsman",
  "shipFantasyNote": "Boarding steel and cannon courage (role: swordsman)."
}
```

**Weather Mage**

```json
{
  "id": "kit-weather-mage",
  "fightingStyle": "weather-mage",
  "displayName": "Weather Mage",
  "bg3Inspiration": "BG3 Sorcerer (Storm Sorcery) — storm zones + tempestuous step",
  "engagementBand": "skirmish",
  "resource": {
    "id": "barometer",
    "label": "Barometer",
    "kind": "charges",
    "max": 4,
    "regenPerTurn": 1
  },
  "signaturePowerIds": [
    "pwr-squall-bolt",
    "pwr-foresight-step",
    "pwr-charted-tempest"
  ],
  "defaultComboTag": "primer",
  "defaultShipRole": "navigator",
  "shipFantasyNote": "Sailing speed and chart reading (role: navigator)."
}
```

**Shanty Weaver**

```json
{
  "id": "kit-shanty-weaver",
  "fightingStyle": "shanty-weaver",
  "displayName": "Shanty Weaver",
  "bg3Inspiration": "BG3 Bard (College of Lore/Valor) — Inspiration amplify + control",
  "engagementBand": "aura",
  "resource": {
    "id": "beat-track",
    "label": "Beats",
    "kind": "meter",
    "max": 8,
    "decayPerSecond": 0.35
  },
  "signaturePowerIds": [
    "pwr-discordant-wave",
    "pwr-shanty-rally",
    "pwr-crescendo-chain"
  ],
  "defaultComboTag": "amplifier",
  "defaultShipRole": "musician",
  "shipFantasyNote": "Morale shanties and loyalty gain (role: musician)."
}
```

**Example crew row after migration (still 1-to-1, fields distinct)**

```json
{
  "id": "mira-solis",
  "name": "Mira Solis",
  "role": "navigator",
  "fightingStyle": "weather-mage",
  "skills": ["pwr-squall-bolt", "pwr-foresight-step", "pwr-charted-tempest"]
}
```

**Future decouple example (not launch content)**

```json
{
  "id": "recruit-fruit-navigator",
  "role": "navigator",
  "fightingStyle": "twin-tide-bladesman",
  "bio": "Ship navigator whose Devil Fruit turned her into a bladesman in a fight."
}
```

---

## 7. Edge Cases, Failure Modes & Balance Guardrails

### 7.1 Early-game incomplete crew (party size 1–4)

- Every burst has a solo profile.  
- No early encounter hard-gates Tide Mender or Keel Bulwark.  
- Soft distinction: Hearth Striker heals via Heat; Tide Mender cleanses via Triage.  
- Feel-test recruitment: captain → swordsman/navigator → cook or doctor → specialist.

### 7.2 Active swap vs AI companions (open-world)

- Player kit = full style resource UI.  
- AI policy keys off **fighting style tags** (Enablers heal/cover; Detonators chase primed/marked; Primers open on elites). Ship role may still bias non-combat autonomy.  
- Swap does not refill meters.  
- KO handoff unchanged.

### 7.3 Mode transition edge cases

| Case | Spec behavior |
| --- | --- |
| Mid-cooldown | Convert via §3.4; never refresh |
| Mid-charge | Cancel; refund 50% resource; short CD |
| Mid-Riposte | Preserve as `braced` + reaction available |
| Flee | Clear fight-local resources; keep `role` + `fightingStyle` |
| Style mismatch on save | Re-resolve kit; clamp resource to new max |

### 7.4 React / Three.js / Zustand / AI Studio constraints

- Store resources on fight/combatant state.  
- Resolve kits by `fightingStyle`, never by hardcoding ship role in hit logic.  
- Reuse VFX pulse kinds.  
- Keep `resolveFightingStyle` pure and unit-tested.

### 7.5 Balance guardrails

- Single-target DPS ceiling: Twin-Tide ≥ Hearth Striker > Keel Bulwark.  
- Ranged DPS: Crow’s Nest > Weather Mage > Tide Mender basics.  
- Support: Tide Mender unique cleanse; Hearth Striker higher heal/sec when Hot.  
- Team Combo OW CD floor ~8–10s; TB burst about once per 2 rounds.  
- Decoupled future builds must not stack two Amplifiers into mandatory infinity; tag rules stay style-based.

---

## 8. Step-by-Step Implementation Plan

### Phase A — Schema & data

**Files:** `src/data/schema.ts`, `src/data/powers.json`, new `src/data/classKits.json`, `src/data/crew.json`, `src/data/database.ts`.  
**Work:** Add `FightingStyleId`, `fightingStyle?`, `ROLE_TO_DEFAULT_STYLE`, `resolveFightingStyle`; author eight kits; replace overlapping skills; set `requiredFightingStyle`.  
**Verify:** Seed DB loads; every default role resolves expected style; no two kits share signature IDs; omitting `fightingStyle` still resolves.

### Phase B — Store & runtime resources

**Files:** `src/game/store.ts` (and HUD consumers).  
**Work:** Persist class resources; initialize from resolved style; preserve across swap; save/load both fields.  
**Verify:** Legacy saves without `fightingStyle` behave as defaults; explicit style overrides role default.

### Phase C — Turn-based engine

**Files:** `src/game/combatEngine.ts`, `src/components/CombatHud.tsx`.  
**Work:** Copy `fightingStyle` + `classResource` onto `Combatant`; honor costs; new statuses; Barricade cover; Riposte reaction.  
**Verify:** Tests for style resolution, detonation once-per-round, Riposte, cleanse, navigator Bonus move.

### Phase D — Open-world combat

**Files:** `src/game/openWorldCombat.ts`, `src/scene/OceanWorld.tsx`, `src/components/GameHud.tsx`.  
**Work:** Kit-aware slots via fighting style; OW profiles; Team Combo tags; resources; charge skills.  
**Verify:** J/K/L/I differ by style; no universal Twin Tide fallback; AI uses style tags.

### Phase E — Mode handoff

**Files:** `src/game/store.ts` + converter helper.  
**Work:** Implement §3.4; stop cold restart.  
**Verify:** Toggle preserves HP, statuses, resources, and style id.

### Phase F — HUD / VFX / polish

**Files:** `GameHud.tsx`, `CombatHud.tsx`, Management drawers (show Role vs Style).  
**Work:** Resource meters; optional “Style” label beside role; pulse telegraphs.  
**Verify:** Mobile targets usable; drawers do not imply role == style forever.

---

## 9. Isolated Prototype Slice Recommendation (`Jah-Piece Proto`)

### 9.1 Recommended trio (fighting styles)

Low-fi arena with three **styles** (ship roles can display as their defaults for readability):

1. **Twin-Tide Bladesman** (default role: swordsman) — melee detonator / riposte  
2. **Crow’s Nest Marksman** (default role: sniper) — long primer-finisher / focus posture  
3. **Shanty Weaver** (default role: musician) — aura amplifier / beat decay  

Optional fourth toggle later: force one fighter to `role: navigator` + `fightingStyle: twin-tide-bladesman` to prove the fields are orthogonal without building full fruit systems.

### 9.2 Hypotheses

| ID | Hypothesis |
| --- | --- |
| H1 | Testers name the combat fantasy (duelist / marksman / buffer) from feel alone. |
| H2 | Crow’s Nest feels weak in melee and strong on high ground; Twin-Tide inverse. |
| H3 | Shanty Weaver alone clears slower but amplifies the other two. |
| H4 | J/K/L/I stay learnable when slot meanings follow style, not ship job title. |
| H5 | Beat decay and Focus stillness read without dense tutorial text. |
| H6 | (Optional) Showing “Navigator / Twin-Tide Bladesman” does not break player mental model. |

### 9.3 Controls & scenarios

- Flat arena + one elevated platform + three rushers + one ranged officer.  
- Hotkeys: J/K/L/I, dodge, swap 1–3.  
- Scenarios: each style solo; Twin-Tide + Crow’s Nest; full trio; optional decoupled label test.  
- Optional stub toggle to a simple TB board using the same style power IDs.

### 9.4 Pass / fail feel criteria

**Pass if:** blind labels match; trio clear beats best solo without a single mandatory rotation; Riposte and charged Execution produce intentional moments; optional decouple label does not imply the kit “is” the ship job.  
**Fail if:** kits differ only by numbers; Shanty Weaver is mandatory; slot confusion persists; resources invisible; UI collapses Role and Style into one word.

---

## 10. Google AI Studio Prompt Draft

> Finalize later as `docs/product/prompts/crew-class-fighting-styles-aistudio.md` after Proto.

```text
You are implementing Jah-Piece follow-up work: Distinct Crew Class Fighting Styles.

GOAL
Make combat kits distinct in BOTH open-world and turn-based modes. Separate ship/crew role from combat fighting style.

READ FIRST
- docs/product/specs/crew-class-fighting-styles.md (source of truth, including BG3/5e mapping)
- src/data/crew.json, powers.json, schema.ts
- src/game/openWorldCombat.ts, combatEngine.ts, store.ts

HARD RULES
- Keep CrewRole (ship/roster/exploration) and FightingStyleId (combat kit) as distinct fields.
- Launch defaults are 1-to-1 via ROLE_TO_DEFAULT_STYLE, but resolveFightingStyle must support future decoupling.
- Combat engines MUST key kits off fightingStyle, never if (role === 'navigator') for verbs.
- Story/ship gates that use requiredCrewRole stay on role.
- Artificer is 5e-only flavor for shipwright fantasy; combat style is Keel Bulwark (BG3 Barbarian Wildheart DNA).
- No naval/story redesign. No universal Twin Tide I-slot fallback.

DEFAULT STYLE MAP
- captain → gale-oathblade (BG3 Paladin / Oath of Vengeance DNA)
- swordsman → twin-tide-bladesman (BG3 Fighter / Battle Master)
- navigator → weather-mage (BG3 Sorcerer / Storm Sorcery)
- cook → hearth-striker (BG3 Monk / Open Hand)
- shipwright → keel-bulwark (BG3 Barbarian / Wildheart; Artificer 5e-only overlay)
- doctor → tide-mender (BG3 Cleric / Life)
- sniper → crows-nest-marksman (BG3 Ranger / Hunter + Mark)
- musician → shanty-weaver (BG3 Bard / Lore or Valor)

IMPLEMENTATION ORDER
1) Schema: FightingStyleId, fightingStyle?, ROLE_TO_DEFAULT_STYLE, resolveFightingStyle, classKits.json
2) Migrate skills to style signatures; requiredFightingStyle on powers
3) Runtime classResources on Combatant + OpenWorldFightState
4) Kit-aware slots + Team Combo tags
5) Mode handoff conversion (replace encounter restart)
6) HUD: show Role and Style as separate labels; resource meters

ACCEPTANCE
- Omitting fightingStyle resolves to role default.
- Explicit fightingStyle overrides role default.
- No two styles share signature power IDs.
- Solo bursts work reduced.
- Detonation once per target per round/4s.
- setCombatMode preserves HP and converts resources/cooldowns.
- Tests cover resolveFightingStyle, riposte, mark detonation, mode conversion.
```

---

## Appendix A — Current skill overlap snapshot (pre-change)

| Ship role | Current `skills` |
| --- | --- |
| captain | gale-palm, iron-will, rising-slash, broadside-sync |
| swordsman | rising-slash, iron-will, broadside-sync |
| navigator | squall-bolt, foresight-step, broadside-sync |
| cook | ember-kick, galley-tonic |
| shipwright | hull-breaker, iron-will |
| doctor | galley-tonic, foresight-step |
| sniper | pinpoint-shot, foresight-step |
| musician | shanty-rally, gale-palm |

## Appendix B — Traceability

| Spec section | Roadmap / issue / review link |
| --- | --- |
| Distinct combat kits both modes | Pillar 5; Phase 1; C1-2 / #2 |
| Role vs fighting style split | Jah review on PR #3 |
| BG3 / 5e 1-to-1 mapping | Jah review on PR #3; §2.7 |
| Proto before Studio | Cycle workflow §3 |
| Dual-mode contract | Supports later C1-1 / Phase 1 mode work |

---

_End of C1-2 depth specification._

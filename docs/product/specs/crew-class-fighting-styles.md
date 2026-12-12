# C1-2: Distinct Crew Class Fighting Styles

**Cycle:** Cycle 1 (`C1-2`)  
**Issue:** [#2](https://github.com/jachiike-madubuko/jah-piece/issues/2)  
**Owner:** Jah-Piece Researcher  
**Scope:** Design and data-model specification only. No production `src/` changes in this cycle.  
**Status:** Depth spec for review before an isolated Proto slice and Google AI Studio handoff.

---

## 1. Executive Summary & Design Reasoning

### 1.1 Diagnosis: why roles feel the same today

Pillar 5 of `docs/product/roadmap.md` requires every crew role to feel mechanically distinct in combat, on the ship, and in exploration, with intentional crew swapping. The repo already has eight roles in `src/data/crew.json` (`captain`, `swordsman`, `navigator`, `cook`, `shipwright`, `doctor`, `sniper`, `musician`), but combat identity collapses for three concrete reasons.

**Shared skill pool.** All roles draw from the same 11 entries in `src/data/powers.json`. Current overlaps:

| Power | Roles that share it |
| --- | --- |
| `pwr-iron-will` | captain, swordsman, shipwright |
| `pwr-foresight-step` | navigator, doctor, sniper |
| `pwr-rising-slash` | captain, swordsman |
| `pwr-broadside-sync` | captain, swordsman, navigator |
| `pwr-galley-tonic` | cook, doctor |
| `pwr-gale-palm` | captain, musician |

Only a few powers are role-flavored at all (`pwr-hull-breaker`, `pwr-pinpoint-shot`, `pwr-ember-kick`, `pwr-shanty-rally`). Even then, they sit in the same generic action/bonus shape: range, stamina cost, damage dice, optional status.

**Slot flattening in open-world combat.** `getFighterAttackSlots()` in `src/game/openWorldCombat.ts` maps skills by list order into J / K / L / I. Non-combo powers fill K then L; I falls back to the same `pwr-broadside-sync` Team Combo for anyone without a personal `crew-combo`. Swapping from Kaelen to Mira therefore often feels like a cosmetic HUD change, not a kit change.

**Turn-based parity without role verbs.** `combatEngine.ts` already supports action / bonus / reaction economy, cover, height advantage, AoE placement, and statuses (`burning`, `stunned`, `bolstered`, `guarded`, `bleeding`). It does not yet encode role resources, primer/detonator tags, or kit-gated targeting rules. `PowerData.requiredRole` exists in `src/data/schema.ts` but is unused by powers JSON.

**Mode handoff loss.** `store.setCombatMode()` currently tears down the live fight and restarts the encounter by ID. Cooldowns, buff timers, and positioning do not survive open-world ↔ turn-based switches. Distinct kits will feel brittle until a parity contract exists.

### 1.2 Design goal

Give each of the eight roles a **closed signature kit** with:

1. A unique combat verb (what you do every 2–4 seconds in open-world; what you spend your Action on in turn-based).
2. A unique resource or cooldown rhythm.
3. A unique positioning / range job.
4. A unique Team Combo hook (Primer / Detonator / Enabler / Amplifier).
5. Dual-mode expression of the *same* kit in `openWorldCombat.ts` and `combatEngine.ts`.
6. A lightweight ship / exploration continuity note that satisfies Pillar 5 without redesigning naval or exploration systems in this cycle.

### 1.3 Core design principles

1. **Zero core-loop overlap.** No two roles may share the same primary verb, resource cadence, or default engagement distance. Shared utility like “spend stamina” is fine; shared signature skills are not.
2. **One kit, two expressions.** Each ability has an open-world feel profile and a turn-based tactical profile. Numbers may differ; identity must not.
3. **Four buttons stay learnable.** Open-world keeps J / K / L / I. The meaning of those slots becomes role-authored (`basic`, `sigA`, `sigB`, `burstOrCombo`), not “first two skills in the array.”
4. **D&D grounding stays local.** Turn-based kits use the repo’s existing d20 / damage-dice / action-economy / cover / height / status pipeline. Do not invent a second ruleset.
5. **Synergy, not mandatory completeness.** Combos reward complementary roles; early parties of 1–4 must still clear content without a mandatory healer or tank.
6. **Data-driven for Google AI Studio.** Prefer JSON kits + schema fields over hardcoded `if (role === 'cook')` branches in engines. Engines consume tags and profiles.
7. **Web performance budget.** Class resources are small scalars and short status lists. Avoid per-frame particle systems keyed per skill; reuse existing `OpenWorldVfxPulse` kinds and turn-based dice feed.

---

## 2. Reference Analysis (Tactical RPGs & Action Games)

Each takeaway maps to a concrete `jah-piece` decision.

### 2.1 Baldur’s Gate 3 / Divinity: Original Sin 2

- **Takeaway:** Classes feel different because action economy + surface/status synergies create distinct decision trees, not because damage numbers differ.
- **Decision:** Every role kit includes at least one status or terrain-adjacent verb that another role can amplify. Turn-based powers keep `actionType: 'action' | 'bonus' | 'reaction'` and explicit targeting.

### 2.2 Into the Breach / XCOM

- **Takeaway:** Positioning jobs are clearer when each unit type owns a range band and a “wrong job” cost (snipers hate melee clusters; tanks hate open flanks).
- **Decision:** Lock default engagement bands per role (melee 0–4 m, mid 4–8 m, long 8–14 m). Open-world AI companions already approximate this for sniper/navigator vs melee; class kits must reinforce it in player controls too.

### 2.3 Fire Emblem / Yakuza: Like a Dragon

- **Takeaway:** Party fantasy sticks when roles have exclusive weapons *and* exclusive turn verbs, then share a team-attack payoff.
- **Decision:** Keep role-favored weapons (`wpn-twin-sabre`, `wpn-storm-staff`, `wpn-rivet-halberd`, etc.) and add role-exclusive skill IDs. Team Combos become authored chains, not a single shared `pwr-broadside-sync` fallback for everyone.

### 2.4 One Piece: Pirate Warriors / Odyssey

- **Takeaway:** Straw Hat fantasy is “swap to the specialist whose verb solves this pack,” with readable silhouette attacks.
- **Decision:** Crew swap (`[1]`–`[4]` already in `store.setActiveCrewMember`) must change dodge profile *and* attack silhouette. Burst skills should telegraph with distinct VFX kinds already in `OpenWorldVfxPulse` (`slash`, `energy`, `guard`, `heal`, `combo`).

### 2.5 Granblue Fantasy: Relink / Genshin Impact

- **Takeaway:** Elemental / primer → detonator loops create party skill without forcing rigid rotations every fight.
- **Decision:** Introduce lightweight combo tags (`primer`, `detonator`, `enabler`, `amplifier`) on powers. Detonators deal bonus damage or expanded AoE against primed targets; they remain useful without a primer.

### 2.6 Hades

- **Takeaway:** Distinct casts come from cast cadence and risk posture (dash-strike vs safe ranged vs aura sustain), not from a huge move list.
- **Decision:** Cap each kit at **basic + 2 signatures + 1 burst/ultimate**. Open-world cadence differs by resource (charges vs meter vs stance), so two melee roles still feel different under the same J/K/L/I layout.

---

## 3. Dual-Mode Combat Architecture (Open-World ↔ Turn-Based Parity)

### 3.1 Shared kit object

Every role owns one `ClassKit` consumed by both engines:

- `basicAttack` → open-world **J**; turn-based weapon strike (existing path).
- `signatureA` / `signatureB` → open-world **K** / **L**; turn-based Action or Bonus per `actionType`.
- `burst` → open-world **I** when used as personal ultimate *or* as authored Team Combo starter; turn-based expensive Action (often once per short fight window).
- `resource` → open-world meters/charges/timers; turn-based charges or “builds on hit / ends on rest.”
- `comboRole` → default Team Combo contribution tag for that fighter.

### 3.2 Open-world expression (`openWorldCombat.ts`)

| Concern | Class-kit mapping |
| --- | --- |
| Aim / hitbox | `openWorld.hitShape`: `meleeArc`, `thrust`, `projectile`, `beam`, `aoePulse`, `aura` with range + radius/angle |
| Dodge / guard / tempo | Role may bias dodge profile multipliers or grant brief `guardBuffTimer` / `bolsterBuffTimer` via skills (reuse existing fight timers) |
| Cooldowns | Per-slot seconds in `OpenWorldFightState.cooldowns`, authored on each skill’s `openWorld.cooldownSeconds` (replace category-only defaults in `getAbilityCooldownDuration` over time) |
| Class resource | New `classResources: Record<crewId, ClassResourceRuntime>` on fight state (or single active + AI companions) |
| Team Combo | Requires standing allies + tag conditions; no silent fallback to Twin Tide for every role |

### 3.3 Turn-based expression (`combatEngine.ts`)

| Concern | Class-kit mapping |
| --- | --- |
| Action economy | `actionType` + optional `consumesReaction` |
| Range / AoE | Existing `range`, `aoeRadius`, cover, height advantage |
| Dice | Existing d20 + `damageDice` + `scalingStat` |
| Status | Existing statuses plus a small additive set defined in §6 (`primed`, `marked`, `resonating`, `braced`) |
| Movement job | Kits declare preferred `engagementBand` and optional free reposition on skill (e.g. navigator Step as Bonus) |
| Class resource | Stored on `Combatant` as `classResource: { id, value, max }` |

### 3.4 State mapping contract (target behavior)

`setCombatMode` must stop restarting encounters cold. Target handoff:

| State | Open-world → Turn-based | Turn-based → Open-world |
| --- | --- | --- |
| HP / stamina | Copy combatant ↔ crew + enemies | Same |
| Positions | Snapshot enemy + player/companion XYZ into combatant positions | Place OW enemies at combatant XYZ |
| Statuses | `turnsLeft` ↔ `timeLeft` via conversion table (1 turn ≈ 4.0s default) | Inverse |
| Cooldowns | Slot CD seconds → “unavailable for N turns” (`ceil(seconds / 4)`) | Turns left × 4s |
| Class resources | Preserve numeric value and max | Preserve |
| Buff timers (`guard` / `bolster`) | Convert remaining seconds → turns | Convert turns → seconds |
| Initiative / turn index | Fresh initiative roll on OW→TB enter | N/A |
| Outcome | Preserve living sets; do not re-roll loot mid-fight | Same |

**Flee / reset:** Fleeing clears fight-local resources and cooldowns, keeps HP/stamina/inventory. Soft-reset (mode toggle while fleeing animation) treats the encounter as abandoned.

### 3.5 Control continuity

- Open-world: J/K/L/I + dodge + crew swap 1–4 (existing).
- Turn-based: weapon / powers / move / dash / food (existing HUD in `CombatHud.tsx`), with powers filtered from the active combatant’s kit rather than a flat shared list.
- Swapping mid-OW fight recalculates dodge from the new fighter’s speed (already implemented) and must also swap visible slot labels and class resource HUD.

---

## 4. Per-Role Combat Identity — All 8 Crew Roles

Shared notation:

- **OW** = open-world free-roam combat  
- **TB** = turn-based tactical combat  
- Combo hooks: **Primer / Detonator / Enabler / Amplifier**

### 4.1 Captain — Gale Commander

**Archetype & fantasy.** Mid-range field general. Wind-channeling striker who spends Will to reorder the fight, then cashes tempo into a crew-wide surge. One Piece captain fantasy: call the play, then hit the opening yourself.

**Signature moveset**

| Slot | Name | OW feel | TB mechanics |
| --- | --- | --- | --- |
| Basic (J) | Cutlass Gale-Cut | Fast melee arc, short lunge | Weapon strike, Action, melee range |
| Sig A (K) | Gale Palm | Cyclone pulse around captain; knocks light foes | Action, range 6.5, AoE 3.6, `2d6+4` (`powerMastery`), apply `stunned` on hit save fail (or current auto-apply until saves are added) |
| Sig B (L) | Order: Iron Horizon | Short command shout; grants self Guarded + nearby ally Bolster | Bonus, range 6, apply `guarded` to self and `bolstered` to one ally |
| Burst (I) | Twin Tide Volley (authored captain burst) | Crew pincer dash + wide shockwave | Action, high stamina, AoE 4.2, `3d6+5`, applies `burning`; requires ≥1 standing ally for full effect, half effect solo |

**Resource & cooldown.** **Command Meter (0–100).** Basics generate 8; Sig A generates 12; Sig B spends 25; Burst spends 100 or can be cast at 70 with reduced dice. OW: Burst gated by meter more than long CD. TB: meter persists across the captain’s turns within the encounter.

**Range / movement.** Mid fighter (3–7 m). Not the best pure duelist or pure backliner.

**Team combo.** **Enabler** (Order skills) and **Amplifier** (burst scales with allies). Primed targets hit by Volley gain +1 die.

**Pillar 5 ship/exploration hook.** Morale aura already exists (`shipBonus.morale`); combat Orders should feel like the same leadership muscle used on deck briefings.

### 4.2 Swordsman — Twin-Tide Duelist

**Archetype & fantasy.** Close-range counter-assassin. Wins by reading a single target and answering with a heavier blade string. Fantasy: Zoro-like commitment to the duel.

**Signature moveset**

| Slot | Name | OW feel | TB mechanics |
| --- | --- | --- | --- |
| Basic (J) | Twin Sabre String | 2-hit melee string; final hit small bleed chance | Weapon Action, melee, on crit apply `bleeding` |
| Sig A (K) | Rising Slash | Upward crescent; gap-close dash | Action, range 3.4, `2d8+3` (`strength`), `bleeding` |
| Sig B (L) | Riposte Stance | Enter stance: next enemy hit that connects is negated once and auto-counters | Bonus → gain `braced` + reaction armed; Reaction deals weapon dice on trigger |
| Burst (I) | Twin Eclipse | Long committed dash through primary target | Action, line thrust, high stamina, consumes Riposte if active for bonus crit range 19–20 |

**Resource & cooldown.** **Focus Edge (0–3 charges).** Successful Riposte or crit generates 1. Burst spends 3. OW dodge is slightly fewer charges than navigator/sniper; identity is timing Riposte, not perpetual i-frames.

**Range / movement.** Melee pocket (0–3.5 m). Soft penalty if casting Burst from >6 m (reduced dice).

**Team combo.** **Detonator** vs `primed` or `marked` single targets. **Primer** via bleeding strings for cook ignition follow-ups.

**Pillar 5 hook.** Boarding / cannon ship bonus already marks him as the ship’s sharp edge; Riposte should rhyme with deck dueling fantasy.

### 4.3 Navigator — Squall Cartographer

**Archetype & fantasy.** Pressure-front controller. Creates safe lanes, marks weather hazards, and relocates the party’s tempo. Fantasy: Nami-style battlefield reading.

**Signature moveset**

| Slot | Name | OW feel | TB mechanics |
| --- | --- | --- | --- |
| Basic (J) | Staff Arc | Mid projectile bolt | Ranged weapon Action, 8 m |
| Sig A (K) | Squall Bolt | Sky lightning on a point; ignores low cover visually | Action, range 8.5, AoE 3.4, `2d6+3` (`powerMastery`), `stunned` |
| Sig B (L) | Foresight Step | Instant sidestep / short teleport; brief Bolster | Bonus, self-move up to 4 m, apply `bolstered` |
| Burst (I) | Charted Tempest | Large delayed storm zone that slows enemy OW speed / TB movement | Action, place hazard zone 5 m radius lasting 8s / 2 turns; enemies inside are `primed` |

**Resource & cooldown.** **Barometer (0–4 pips).** Sig A spends 1; Burst spends 3; Foresight Step spends 0 but has OW CD ~5s / TB once per round. Pips regenerate 1 per 6s OW or start of navigator’s TB turn.

**Range / movement.** Skirmisher (6–10 m). AI already prefers distance for navigator; kit must punish standing in melee (Sig A interrupted if enemy within 2 m).

**Team combo.** **Primer** (Tempest / Squall). **Enabler** (Foresight Step on allies in a later extension; v1 self only to keep scope tight).

**Pillar 5 hook.** Sailing speed ship bonus; Barometer reading is the same skill used to call wind on the open sea.

### 4.4 Cook — Hearth Striker

**Archetype & fantasy.** Aggressive sustain fighter. Kicks apply heat, meals convert pressure into recovery. Fantasy: Sanji-like kicks + kitchen timing.

**Signature moveset**

| Slot | Name | OW feel | TB mechanics |
| --- | --- | --- | --- |
| Basic (J) | Pan-Iron Jab / Heel | Fast melee hit that builds Heat | Melee weapon Action (cutlass for now; future cook weapon optional) |
| Sig A (K) | Ember Kick | Spinning fiery kick | Action, range 3.0, `2d6+4` (`speed`), `burning` |
| Sig B (L) | Galley Tonic | Toss restorative flask to self or ally | Bonus, range 5, heal 18 (scales lightly with willpower later) |
| Burst (I) | Banquet Break | Slam skillet shockwave that heals allies lightly and scorches enemies | Action, AoE 3.5, damage `2d6+2` + heal allies 8; requires Heat ≥ 60 |

**Resource & cooldown.** **Heat (0–100).** Basics +8, Ember Kick +15, Tonic spends 20 (still usable at 0 with longer OW CD), Burst spends 60. Distinct from doctor: cook heals are tied to aggressive Heat generation.

**Range / movement.** Melee brawler with brief disengage on Tonic throw animation.

**Team combo.** **Primer** (`burning` / Heat mark). **Amplifier** (Banquet Break heals scale with standing allies).

**Pillar 5 hook.** Meal healing ship bonus; exploration cooking already exists — combat Tonic is the field version of the galley.

### 4.5 Shipwright — Keel Bulwark

**Archetype & fantasy.** Armored frontliner and structure breaker. Creates cover, absorbs hits, cracks clustered foes. Fantasy: Franky/Iceburg muscle with timber and iron.

**Signature moveset**

| Slot | Name | OW feel | TB mechanics |
| --- | --- | --- | --- |
| Basic (J) | Halberd Drive | Slow heavy melee; high poise | Heavy weapon Action, range 3.6, `2d6+4` |
| Sig A (K) | Hull Breaker | Ground slam shockwave | Action, AoE 3.0, `2d8+5` (`strength`), `stunned` |
| Sig B (L) | Brace Plate | Raise guard; reduce incoming damage and taunt nearest foe in OW | Bonus, self `guarded` + new `braced` (damage reduction layer) |
| Burst (I) | Drydock Barricade | Drop temporary cover prop / OW shield wall for 6s | Action, spawn cover point (TB) or guard zone (OW); allies inside gain `guarded` |

**Resource & cooldown.** **Brace Integrity (0–100).** Damage taken while Braced converts to Integrity; Burst spends 80. Sig B has short CD but drains stamina. Slow dodge recharge (speed-based profile already lower).

**Range / movement.** Frontline (0–4 m). Lowest mobility identity by design.

**Team combo.** **Enabler** (cover / Brace for allies). **Amplifier** when detonators fire from behind Barricade (+hit).

**Pillar 5 hook.** Hull ship bonus; Barricade is the battlefield echo of mid-storm patching.

### 4.6 Doctor — Tide Mender

**Archetype & fantasy.** Precision medic and disruptor. Removes pressure, punishes overextended enemies with surgical shots. Fantasy: Chopper/Law hybrid without stealing sniper’s long-range identity.

**Signature moveset**

| Slot | Name | OW feel | TB mechanics |
| --- | --- | --- | --- |
| Basic (J) | Scalpel Shot | Short flintlock poke (shorter than sniper) | Ranged Action, range 6.5 (not 9–10.5) |
| Sig A (K) | Triage Dart | Heal over time pulse on ally; cleanses one DoT | Bonus, range 7, heal 12 + remove `burning` or `bleeding` |
| Sig B (L) | Nerve Pinch | Melee/short disrupt that applies `stunned` briefly | Action, range 2.5, low damage `1d6+2`, `stunned` |
| Burst (I) | Field Surgery Protocol | Channel: big heal split across party, cleanses all party DoTs | Action, range 8, total heal pool 36 split among injured allies; long OW channel (cancellable by hit) |

**Resource & cooldown.** **Triage Charges (0–3).** Sig A spends 1; Burst spends 3; regenerate 1 per 10s OW or every other TB round. Distinct from cook: doctor cleanses and allocates heals without needing Heat aggression.

**Range / movement.** Mid support (4–7 m). Not a crow’s-nest sniper.

**Team combo.** **Enabler** (keep detonators alive). **Amplifier** (Surgery Protocol grants brief `bolstered` to healed allies).

**Pillar 5 hook.** Resource/herb yield ship bonus; triage is the same apothecary skill used while gathering.

### 4.7 Sniper — Crow’s Nest Marksman

**Archetype & fantasy.** Long-range finisher. Owns height and marks. Fantasy: Usopp/Yasopp patience and callouts.

**Signature moveset**

| Slot | Name | OW feel | TB mechanics |
| --- | --- | --- | --- |
| Basic (J) | Flintlock Shot | Precise projectile; move-speed penalty while aiming | Ranged Action, range 9 |
| Sig A (K) | Pinpoint Shot | High-accuracy long shot; strong from elevation | Action, range 10.5, `2d6+4` (`speed`); height advantage dice already in engine |
| Sig B (L) | Hunter’s Mark | Apply `marked` to a target; allies gain +hit vs marked | Bonus, range 12, apply `marked` (2 turns / 8s) |
| Burst (I) | Gilded Execution | Charged shot; massive single-target; interrupted if sniper takes heavy hit mid-charge OW | Action, range 12, `3d8+4`, auto-crit if target is `marked` and sniper has height advantage |

**Resource & cooldown.** **Focus (0–100).** Standing still / high ground builds Focus; moving drains it. Burst requires Focus ≥ 80. OW CD on Pinpoint ~4.5s; Mark ~7s.

**Range / movement.** Backline (8–14 m). Soft melee panic: Basics lose accuracy under 3 m.

**Team combo.** **Primer** via Mark. **Detonator** via Execution on marked/primed targets.

**Pillar 5 hook.** Cannon accuracy ship bonus; Mark callouts rhyme with crow’s-nest gunnery.

### 4.8 Musician — Shanty Weaver

**Archetype & fantasy.** Rhythm buffer and control aura. Does modest direct damage; wins by making the squad’s verbs louder. Fantasy: Brook/Nami-adjacent morale warfare via song.

**Signature moveset**

| Slot | Name | OW feel | TB mechanics |
| --- | --- | --- | --- |
| Basic (J) | Concertina Bash | Short melee tap that grants 1 Beat | Melee Action, low damage |
| Sig A (K) | Discordant Wave | Conical sonic shove | Action, cone ~6 m, `1d8+3` (`willpower`), apply `primed` |
| Sig B (L) | Horizon Shanty | Aura heal + Bolster on active fighter / nearby allies | Bonus, range 8, heal 10 + `bolstered` |
| Burst (I) | Crescendo Chain | Team Combo conductor: pulses based on nearby allies’ tags | Action/Combo, damage or heal scales with ally count; applies `resonating` |

**Resource & cooldown.** **Beat Track (0–8).** Basics +1; Wave +2; Shanty spends 3; Crescendo spends 6. Beats decay if musician does not act for 6s OW / misses a TB turn without using a skill.

**Range / movement.** Mid aura (4–8 m). Must stay near allies; pure backline camping starves Beat.

**Team combo.** **Amplifier** primary. **Primer** via Discordant Wave. Best glue for 3-role chains.

**Pillar 5 hook.** Loyalty/morale ship bonus; shanties already narratively drive crew cohesion.

### 4.9 Role identity matrix (quick scan)

| Role | Verb | Resource | Band | Combo default |
| --- | --- | --- | --- | --- |
| captain | Command + mid burst | Command Meter | Mid | Enabler / Amplifier |
| swordsman | Duel / riposte | Focus Edge | Melee | Detonator |
| navigator | Zone / relocate | Barometer | Skirmish | Primer |
| cook | Heat kick + meal | Heat | Melee | Primer / Amplifier |
| shipwright | Brace / break | Brace Integrity | Front | Enabler |
| doctor | Triage / cleanse | Triage Charges | Mid | Enabler / Amplifier |
| sniper | Mark / execute | Focus | Long | Primer / Detonator |
| musician | Aura / rhythm | Beat Track | Mid aura | Amplifier / Primer |

---

## 5. Team Combo & Synergy Matrix

### 5.1 Tag rules

- **Primer:** Applies `primed`, `marked`, `burning`, or `resonating`.
- **Detonator:** Extra die and/or +AoE radius vs primed/marked targets.
- **Enabler:** Movement, cover, cleanse, or hit-buff that makes another role’s verb safer.
- **Amplifier:** Scales with ally count or prolongs buff windows.

Team Combo input remains **I** in open-world, but resolution checks the **active fighter’s burst/combo power** plus **ally tags present within 12 m**, not a global fallback to `pwr-broadside-sync` for every kit.

### 5.2 Concrete 2-role chains

| Chain | Trigger | OW payoff | TB payoff | Guardrail |
| --- | --- | --- | --- | --- |
| Navigator → Swordsman | Squall/`primed` then Rising Slash / Twin Eclipse | Detonation bonus damage + brief stun extend | Extra damage die + easier hit vs lowered AC | Bonus caps at +1 die |
| Sniper → Swordsman | Mark then Eclipse / Execution | Guaranteed high-roll window | Auto-crit only if both Mark and height or Riposte | Mark unique; cannot stack forever |
| Cook → Musician | Burning + Shanty | Aura heal ticks hotter on burning foes’ killer | Heal + Bolster after DoT setup | Heat spend prevents infinite Shanty loops |
| Shipwright → Sniper | Barricade then Pinpoint | Sniper gains Guarded while charging | Cover + height stacking readable | Barricade CD long |
| Doctor → Captain | Cleanse/Triage then Order | Captain can Order without dying mid-cast | Bonus Action Order after Triage | Triage charges finite |
| Musician → Any Detonator | Discordant `primed` then Detonator I | Shared combo VFX; ally pincer | Resonating adds +hit | Beats decay; no AFK aura |

### 5.3 Concrete 3-role chains

1. **Navigator Primer → Musician Amplifier → Swordsman Detonator**  
   Tempest primes pack → Crescendo pulses → Twin Eclipse finishes elite.  
   *Guardrail:* Crescendo CD ~9s OW / once per 2 TB rounds.

2. **Shipwright Enabler → Sniper Primer → Cook Detonator-lite**  
   Barricade holds line → Mark prioritizes elite → Ember Kick / Banquet clears adds.  
   *Guardrail:* Barricade and Mark cannot both refresh from the same Bonus Action economy on one turn (different actors).

3. **Doctor Enabler → Captain Amplifier → Navigator Primer**  
   Surgery stabilizes → Twin Tide Volley → Charted Tempest locks survivors.  
   *Guardrail:* Surgery channel interrupted by stun; prevents immortal turtling.

### 5.4 Anti-degenerate rules

1. Detonation bonus triggers **once per target per 4s / once per TB round**.
2. Healing roles do not share the same heal ID; cook heal spends Heat, doctor heal spends Triage.
3. Team Combo stamina cost rises +4 per extra ally beyond 2 (already partially mirrored by ally dice bonuses).
4. Solo captain Burst remains usable at reduced power so early game is never soft-locked.
5. Status list stays small; do not add full elemental rock-paper-scissors.

---

## 6. Data-Model & TypeScript Schema Specification

### 6.1 Grounding in current shapes

Existing pillars to extend, not replace:

- `CrewMemberData.skills: string[]` (power IDs) in `src/data/schema.ts` / `crew.json`
- `PowerData` (`category`, `actionType`, `range`, `staminaCost`, `damageDice`, `scalingStat`, optional `statusEffect`, `healAmount`, `aoeRadius`, `requiredRole`)
- `Combatant` in `combatEngine.ts` (copies skills, stats, action flags, statuses with `turnsLeft`)
- `OpenWorldFightState` + `getFighterAttackSlots()` in `openWorldCombat.ts`
- `FighterAttackSlots` `{ jWeapon, kPower, lPower, iCombo }`
- Store fields: `activeCrewId`, `combat`, `openWorldFight`, `combatMode`

### 6.2 New / extended types

```ts
/** Combo contribution used by Team Combo resolution */
export type ComboTag = 'primer' | 'detonator' | 'enabler' | 'amplifier';

/** Preferred engagement distance for AI + HUD hints */
export type EngagementBand = 'melee' | 'mid' | 'skirmish' | 'long' | 'aura';

export type ClassResourceKind =
  | 'meter'      // 0..max numeric (Command, Heat, Focus, Brace, Beat)
  | 'charges'    // integer charges (Focus Edge, Triage, Barometer)
  | 'stance';     // boolean-ish with duration (Riposte)

export interface ClassResourceDef {
  id: string; // e.g. 'command-meter'
  label: string;
  kind: ClassResourceKind;
  max: number;
  /** OW: passive regen per second; TB: gain at start of owner turn */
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
  chargeSeconds?: number; // sniper execution, surgery channel
  resourceCost?: number;
  resourceGain?: number;
  vfxKind: 'slash' | 'energy' | 'dodge' | 'hit' | 'guard' | 'combo' | 'heal';
}

export interface TurnBasedPowerProfile {
  actionType: 'action' | 'bonus' | 'reaction';
  resourceCost?: number;
  resourceGain?: number;
  movementGranted?: number; // meters of free move (navigator step)
  spawnsCover?: boolean;
  placesZoneRadius?: number;
  placesZoneTurns?: number;
}

export interface PowerData {
  id: string;
  name: string;
  category: PowerCategory; // existing
  actionType: 'action' | 'bonus' | 'reaction'; // keep top-level for current engines
  range: number;
  staminaCost: number;
  damageDice: string;
  scalingStat: 'strength' | 'willpower' | 'powerMastery' | 'speed';
  statusEffect?: StatusEffectId;
  healAmount?: number;
  aoeRadius?: number;
  requiredRole?: CrewRole;
  description: string;
  // --- C1-2 additions ---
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
  // C1-2 additive statuses (keep minimal)
  | 'primed'
  | 'marked'
  | 'resonating'
  | 'braced';

export interface ClassKitData {
  id: string; // 'kit-captain'
  role: CrewRole;
  displayName: string;
  engagementBand: EngagementBand;
  resource: ClassResourceDef;
  /** Power IDs in slot order: signatureA, signatureB, burst */
  signaturePowerIds: [string, string, string];
  /** Optional technique that modifies basic attacks */
  basicTechniquePowerId?: string;
  defaultComboTag: ComboTag;
  shipFantasyNote: string; // documentation string; not necessarily runtime
}

export interface CrewMemberData {
  // ...existing fields...
  skills: string[]; // retained for back-compat; should match kit signatures
  classKitId?: string; // preferred pointer after migration
}

export interface ClassResourceRuntime {
  id: string;
  value: number;
  max: number;
  stanceActive?: boolean;
  stanceTimeLeft?: number;
}

// combatEngine Combatant addition
export interface Combatant {
  // ...existing...
  classResource?: ClassResourceRuntime;
}

// openWorldCombat fight addition
export interface OpenWorldFightState {
  // ...existing...
  classResources?: Record<string, ClassResourceRuntime>; // keyed by crewId
  comboLockoutTimer?: number; // anti-detonation spam
}
```

### 6.3 JSON layout

Add `src/data/classKits.json` (implementation cycle) referenced from the database loader beside `powers` / `crew`. During migration:

1. Keep legacy `skills` arrays populated with the new role-exclusive power IDs so current filters in `CombatHud` / `getFighterAttackSlots` still work.
2. Set `requiredRole` on every new signature power.
3. Retire or demote overlapping globals (`pwr-iron-will`, `pwr-foresight-step`, `pwr-broadside-sync` as universal skills). Prefer role-flavored replacements; keep old IDs as deprecated aliases that remap once if imported saves reference them.
4. Change `getFighterAttackSlots` (implementation cycle) to resolve via `classKitId` slots rather than `skills[0]`, `skills[1]`.

### 6.4 Backwards compatibility

| Case | Strategy |
| --- | --- |
| Old save with old skill IDs | On load, map role → new kit; replace `skills` with kit signatures; preserve HP/XP/loyalty/weapon |
| Imported JSON DB missing `classKits` | Derive kits from role defaults in code table |
| Powers missing `openWorld` profile | Fall back to current `getAbilityCooldownDuration(category)` |
| Unknown status in feed | Ignore gracefully |
| Mid-fight mode toggle before handoff lands | Keep today’s restart behavior behind a flag until §3.4 is implemented |

### 6.5 Example kits (3 contrasting roles)

**Swordsman kit JSON**

```json
{
  "id": "kit-swordsman",
  "role": "swordsman",
  "displayName": "Twin-Tide Duelist",
  "engagementBand": "melee",
  "resource": {
    "id": "focus-edge",
    "label": "Focus Edge",
    "kind": "charges",
    "max": 3,
    "regenPerTurn": 0
  },
  "signaturePowerIds": [
    "pwr-rising-slash",
    "pwr-riposte-stance",
    "pwr-twin-eclipse"
  ],
  "defaultComboTag": "detonator",
  "shipFantasyNote": "Boarding steel and cannon courage."
}
```

**Sniper kit JSON**

```json
{
  "id": "kit-sniper",
  "role": "sniper",
  "displayName": "Crow's Nest Marksman",
  "engagementBand": "long",
  "resource": {
    "id": "focus-meter",
    "label": "Focus",
    "kind": "meter",
    "max": 100,
    "regenPerSecond": 0,
    "decayPerSecond": 8
  },
  "signaturePowerIds": [
    "pwr-pinpoint-shot",
    "pwr-hunters-mark",
    "pwr-gilded-execution"
  ],
  "defaultComboTag": "primer",
  "shipFantasyNote": "Crow's-nest callouts and cannon accuracy."
}
```

**Musician kit JSON**

```json
{
  "id": "kit-musician",
  "role": "musician",
  "displayName": "Shanty Weaver",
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
  "shipFantasyNote": "Morale shanties and loyalty gain."
}
```

**Example new power (Riposte) sketch**

```json
{
  "id": "pwr-riposte-stance",
  "name": "Riposte Stance",
  "category": "weapon-technique",
  "actionType": "bonus",
  "range": 0,
  "staminaCost": 12,
  "damageDice": "0d0",
  "scalingStat": "strength",
  "statusEffect": "braced",
  "requiredRole": "swordsman",
  "kitSlot": "signatureB",
  "comboTag": "enabler",
  "description": "Enter a counter stance. The next hit is negated once and answered with a blade reaction.",
  "openWorld": {
    "cooldownSeconds": 7,
    "hitShape": "meleeArc",
    "resourceGain": 0,
    "vfxKind": "guard"
  },
  "turnBased": {
    "actionType": "bonus",
    "resourceGain": 0
  }
}
```

---

## 7. Edge Cases, Failure Modes & Balance Guardrails

### 7.1 Early-game incomplete crew (party size 1–4)

- Every burst has a **solo profile** (reduced dice / no pincer) so captain-only starts remain viable.
- No encounter in early islands should require `doctor` cleanse or `shipwright` Barricade as a hard gate.
- Soft roles: cook heal and doctor heal both work alone; cook is worse at cleanse, doctor is worse at AoE damage.
- Recruitment order recommendation for feel testing: captain → swordsman/navigator → cook or doctor → specialist.

### 7.2 Active swap vs AI companions (open-world)

- Player-controlled kit uses full resource UI and charge skills.
- AI companions use a simplified policy already sketched in `OceanWorld.tsx` (support roles heal, sniper/navigator keep distance). Extend policy with kit tags: Enablers prioritize low-HP allies; Detonators prioritize `primed`/`marked` enemies; Primers open on unprimed elites.
- On swap, previous fighter keeps their resource value; do not refill meters on swap (prevents exploit).
- KO handoff already blocks swapping to HP ≤ 0; resources freeze while KO’d.

### 7.3 Mode transition edge cases

| Case | Spec behavior |
| --- | --- |
| Mid-cooldown | Convert via §3.4 table; never refresh |
| Mid-charge (sniper / surgery) | Cancel charge; refund 50% resource; apply short CD |
| Mid-Riposte stance | Preserve as `braced` + reaction available in TB |
| Flee | Clear fight-local resources; keep HP |
| Boss telegraphs during toggle | Prefer delaying toggle until telegraph resolves, or convert telegraph to a TB hazard tile |

### 7.4 React / Three.js / Zustand / AI Studio constraints

- Store class resources on fight state / combatant, not in React component state.
- Reuse `OpenWorldVfxPulse` kinds; do not add per-role particle systems in the first implementation pass.
- Keep kit resolution pure functions (extend `getFighterAttackSlots`, add `getClassKit(role)`).
- Avoid doubling enemy AI complexity; companion AI reads tags, not bespoke behavior trees per crew member.
- Google AI Studio edits should be able to tune JSON kits without rewriting engine branches.

### 7.5 Balance guardrails (numeric intent)

- Melee DPS ceiling: swordsman ≥ cook > shipwright for single-target; shipwright leads survivability.
- Ranged DPS ceiling: sniper > navigator > doctor basics.
- Support throughput: doctor cleanse unique; cook raw heal/sec higher when Hot.
- Team Combo OW CD floor ~8–10s; TB burst once per 2 rounds typical.
- Status duration OW defaults 4–8s; TB 1–2 turns (matches current engine patterns).

---

## 8. Step-by-Step Implementation Plan

Dependency order for a later implementation cycle (not this docs PR):

### Phase A — Schema & data

**Files:** `src/data/schema.ts`, `src/data/powers.json`, new `src/data/classKits.json`, `src/data/crew.json`, `src/data/database.ts` (loader).  
**Work:** Add types/statuses; author eight kits; replace overlapping skills; set `requiredRole` + profiles.  
**Verify:** `rules.test.ts` seed DB loads; every recruited role resolves three signatures; no two kits share signature IDs.

### Phase B — Store & runtime resources

**Files:** `src/game/store.ts`, optionally `src/game/simState.ts`.  
**Work:** Persist `classResources` on OW fight; initialize on encounter start; preserve across crew swap; save/load mapping.  
**Verify:** Swap captain→swordsman does not refill meters; flee clears fight resources.

### Phase C — Turn-based engine

**Files:** `src/game/combatEngine.ts`, `src/components/CombatHud.tsx`.  
**Work:** Attach `classResource` to `Combatant`; honor resource costs; implement `primed`/`marked`/`resonating`/`braced` modifiers; cover spawn for Barricade; reaction Riposte.  
**Verify:** Unit tests for detonation once-per-round; Riposte reaction; doctor cleanse; navigator bonus move.

### Phase D — Open-world combat

**Files:** `src/game/openWorldCombat.ts`, `src/scene/OceanWorld.tsx`, `src/components/GameHud.tsx`.  
**Work:** Kit-aware `getFighterAttackSlots`; per-power OW profiles; Team Combo tag checks; resource gain/spend; charge skills.  
**Verify:** J/K/L/I labels differ per role; musician Beat decay; sniper Focus requires stillness; no universal Twin Tide fallback.

### Phase E — Mode handoff

**Files:** `src/game/store.ts` (`setCombatMode`), thin converter helper.  
**Work:** Implement §3.4 mapping; stop cold restart.  
**Verify:** Toggle mid-fight preserves HP, statuses, and resource values within conversion tolerance.

### Phase F — HUD / VFX / polish

**Files:** `GameHud.tsx`, `CombatHud.tsx`, minimal VFX pulses.  
**Work:** Resource meters per kit; combo telegraphs; accessibility-friendly slot text.  
**Verify:** Mobile touch targets still usable; no extra draw calls beyond pulse cap.

---

## 9. Isolated Prototype Slice Recommendation (`Jah-Piece Proto`)

### 9.1 Recommended trio

Build a **low-fi arena** with three kits only:

1. **Swordsman** (melee detonator / riposte timing)  
2. **Sniper** (long primer-finisher / focus posture)  
3. **Musician** (aura amplifier / beat decay)

These maximize contrast across range band, resource kind (charges vs stillness meter vs decaying rhythm), and solo vs support payoff, while staying cheap to mock without full eight-kit art.

*(Alternate if support heal must be validated earlier: swap Musician for Doctor. Prefer Musician first because Team Combo glue is the riskier new system.)*

### 9.2 Hypotheses

| ID | Hypothesis |
| --- | --- |
| H1 | Players can identify which kit they control within 10 seconds without reading names. |
| H2 | Sniper feels weak in melee and strong on high ground; swordsman feels the inverse. |
| H3 | Musician alone clears slower but makes swordsman/sniper combos noticeably stronger. |
| H4 | Four-button mapping remains learnable when slot meanings change per kit. |
| H5 | Beat decay and Focus stillness are readable without dense tutorial text. |

### 9.3 Controls & scenarios

- Flat arena + one elevated platform + three rushers + one ranged officer.
- Hotkeys identical: J/K/L/I, dodge, swap 1–3 between the trio.
- Scenarios: (A) swordsman only, (B) sniper only, (C) musician only, (D) swordsman+sniper, (E) full trio combo route.
- Optional toggle stub: freeze OW → simple TB chessboard using same power IDs.

### 9.4 Pass / fail feel criteria

**Pass if:**

- Blind testers correctly assign “duelist / marksman / buffer” labels after one fight each.
- Trio clear time is meaningfully faster than best solo clear without becoming a single mandatory rotation.
- No kit is strictly unused in the trio clear.
- Riposte and charged Execution produce at least one “I meant to do that” moment per fight.

**Fail if:**

- Kits are distinguished only by damage numbers.
- Musician is mandatory for non-trivial clears.
- Slot confusion causes repeated misfires after the second fight.
- Focus / Beat resources feel invisible or punitive without readable feedback.

---

## 10. Google AI Studio Prompt Draft

> **Note:** Jah-Piece PM should finalize this into `docs/product/prompts/crew-class-fighting-styles-aistudio.md` after Proto validation. Values below are intentional draft constraints for Studio.

```text
You are implementing Cycle 1 follow-up work for Jah-Piece (Azure Horizon): Distinct Crew Class Fighting Styles.

GOAL
Make each of the eight crew roles mechanically distinct in BOTH open-world combat and turn-based combat, using one shared ClassKit per role. Do not redesign story, naval systems, or exploration systems.

READ FIRST
- docs/product/specs/crew-class-fighting-styles.md (source of truth)
- src/data/crew.json, src/data/powers.json, src/data/schema.ts
- src/game/openWorldCombat.ts (getFighterAttackSlots, OpenWorldFightState, team combo)
- src/game/combatEngine.ts (Combatant, executeCombatAction, statuses)
- src/game/store.ts (setCombatMode, setActiveCrewMember, combatMode)

NON-GOALS
- No src changes to naval engines, escape redesign, or story beats.
- Do not keep the universal Twin Tide fallback for every role’s I slot.
- Do not soft-lock early game behind doctor or shipwright.

IMPLEMENTATION ORDER
1) Extend schema + add classKits.json + role-exclusive powers (requiredRole set).
2) Migrate crew.skills to kit signatures; preserve save compatibility mapping.
3) Runtime classResources on Combatant + OpenWorldFightState.
4) Kit-aware attack slot resolution; OW resource spend/gain; TB resource + new statuses.
5) Team Combo tag matrix (primer/detonator/enabler/amplifier) with anti-spam lockout.
6) Mode handoff conversion (cooldowns, statuses, resources, positions) replacing encounter restart.
7) HUD meters for active kit resource; reuse existing VFX pulse kinds.

ROLE VERBS (do not blur)
- captain: Command Meter, mid-range orders + crew surge
- swordsman: Focus Edge charges, riposte detonator
- navigator: Barometer pips, zone primer + foresight step
- cook: Heat meter, ember kicks + meal heal
- shipwright: Brace Integrity, slam + barricade enabler
- doctor: Triage charges, cleanse/heal allocation + short disrupt
- sniper: Focus meter from stillness/height, mark + execution
- musician: Beat Track, aura amplify + sonic primer

ACCEPTANCE CHECKS
- No two roles share signature power IDs.
- J/K/L/I come from kit slots, not skills array order alone.
- Solo bursts work at reduced power.
- Detonation bonus once per target per round/4s.
- setCombatMode mid-fight preserves HP and converts resources/cooldowns.
- Existing tests still pass; add focused tests for kit resolution, riposte reaction, mark detonation, and mode conversion.

Deliver a maintainable, data-driven change suitable for Google AI Studio iteration on JSON kits.
```

---

## Appendix A — Current skill overlap snapshot (pre-change)

| Role | Current `skills` |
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

| Spec section | Roadmap / issue link |
| --- | --- |
| Distinct roles both modes | Pillar 5; Phase 1; C1-2 |
| Proto before Studio | Cycle workflow §3; issue #2 Proto note |
| Dual-mode contract | Supports later C1-1 / Phase 1 mode work without waiting on it |
| Ship/exploration hooks | Pillar 5 continuity only; naval redesign out of scope |

---

_End of C1-2 depth specification._

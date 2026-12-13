# Google AI Studio Prompt: Distinct Crew Class Fighting Styles (Cycle 1, C1-2)

**How to use:** paste everything below the line into Google AI Studio with the current `main` branch of `jachiike-madubuko/jah-piece` loaded as project context. Source of truth for design intent: `docs/product/specs/crew-class-fighting-styles.md`. Issue: #2.

---

## ROLE AND GOAL

You are implementing a gameplay feature in Jah-Piece, a 3D React + Three.js + Zustand web game set in the One Piece world with D&D-style tactical combat and Black Flag-style naval combat.

**Goal:** make the eight crew members play distinctly in BOTH combat modes (open-world free-roam and turn-based tactical), by separating each crew member's ship/crew **role** from their combat **fighting style**, and giving each fighting style its own four-skill J / K / L / I kit, class resource, range band, and Team Combo job. Also add weapon-based melee strike geometry with a live floor preview, and a Free Aim / Target Lock system for ranged skills.

Read these first, in this order:
1. `docs/product/specs/crew-class-fighting-styles.md` (full design, BG3/5e mapping, schema, edge cases)
2. `src/data/schema.ts`, `src/data/crew.json`, `src/data/powers.json`, `src/data/weapons.json`, `src/data/database.ts`
3. `src/game/openWorldCombat.ts`, `src/game/combatEngine.ts`, `src/game/store.ts`, `src/game/input.ts`
4. `src/components/GameHud.tsx`, `src/components/CombatHud.tsx`, `src/components/ManagementDrawers.tsx`, `src/scene/OceanWorld.tsx`
5. Reference behavior only (do not import or edit): `prototypes/c1-2-crew-class-styles/js/kits.js` and `js/combatLogic.js`. They contain a verified, tested (133/133 `verify.mjs`) implementation of the kits, geometry, aiming, and handoff logic in plain JavaScript. Port the logic into TypeScript in `src/`. Prototype damage numbers are flat feel values; production uses the dice listed below through the existing d20 pipeline.

## CYCLE 1 LOCK-IN: COUPLED 1-TO-1 LAUNCH

Jah's decision for Cycle 1:
- Every crew member's `fightingStyle` is the default for their `role` via `ROLE_TO_DEFAULT_STYLE`. Write the explicit `fightingStyle` on all eight rows in `crew.json`.
- **No player-facing decouple, respec, or style-picker UI.** Do not port the prototype's Coupled/Decoupled toggle, 8x8 role/style pickers, Weapon Reach dropdown, or Wide/Narrow override. Those were test tools.
- **Keep the schema orthogonal anyway.** `role` (ship job, ship bonus, exploration, story gates) and `fightingStyle` (combat kit) stay two separate fields. Combat code must resolve everything from `fightingStyle` via `resolveFightingStyle()`, never from `if (role === 'cook')`. Story and ship gates that use `requiredCrewRole` stay on `role`.
- Build the small "role differs from default style" HUD badge now; it will simply never show in Cycle 1 content.

## FILES YOU MAY TOUCH

Existing (verified present on `main`):
- `src/data/schema.ts` (types, `ROLE_TO_DEFAULT_STYLE`, `resolveFightingStyle`, new fields)
- `src/data/crew.json` (add `fightingStyle`, replace overlapping `skills` with the style's signature power ids)
- `src/data/powers.json` (new/updated powers, `requiredFightingStyle`, `comboTag`, `kitSlot`, `openWorld`, `turnBased`)
- `src/data/weapons.json` (optional `reachClass`)
- `src/data/database.ts` (load class kits)
- `src/game/openWorldCombat.ts` (kit-aware `getFighterAttackSlots`, class resources, Team Combo, melee geometry hit test, ranged aiming, charge)
- `src/game/combatEngine.ts` (`Combatant` fields, resource costs, new statuses, Riposte reaction, cover spawn)
- `src/game/store.ts` (class resources state, aim mode, `setCombatMode` handoff, save/load)
- `src/game/input.ts` (aim toggle and target cycle bindings)
- `src/components/GameHud.tsx`, `src/components/CombatHud.tsx`, `src/components/ManagementDrawers.tsx` (resource bars, charge bar, metronome, Role vs Style labels)
- `src/scene/OceanWorld.tsx` (floor preview wedge, aim line and reticle, lock ring)
- `src/game/rules.test.ts` (add tests)

New files you should create:
- `src/data/classKits.json` (eight kits)
- `src/game/meleeStrike.ts` (the single geometry helper; see below)
- `src/game/modeHandoff.ts` (open-world and turn-based state conversion helper)

Do NOT edit: naval, escape, story, or ship systems (`navalEngine.ts`, `openSeaNavalEngine.ts`, `escapeEngine.ts`, `storyEngine.ts`, their HUDs and scene layers), `server/`, `functions/`, `drizzle/`, `prototypes/`, `docs/`.

## NON-NEGOTIABLE CONSTRAINTS

1. **Backwards-compatible saves.** Old saves (`PersistedSaveData` in `store.ts`, which embeds `db` with crew) must still load. If `fightingStyle` is missing, derive it via `resolveFightingStyle`. New runtime fields (class resources, aim mode) must default safely when absent. Clamp a restored resource to the kit's max. Do not bump or break the save format without a migration.
2. **Zero regressions to naval, escape, and story.** Do not change their behavior, balance, or UI. `R` is the naval aim hold while sailing and must keep working there. Existing story gates and ship bonuses stay on `role`.
3. **Section 3.4 `setCombatMode` state preservation is a hard dependency.** Today `setCombatMode` in `store.ts` clears `openWorldFight` or `combat` and restarts the encounter by id. Replace this with a conversion that preserves state (rules below). Distinct kits are not shippable without it.
4. Keep `role` and `fightingStyle` separate fields everywhere (data, runtime, UI labels).
5. Data-driven: kits live in JSON and are resolved by `fightingStyle`. No per-role combat branches. No universal "Twin Tide Volley" I-slot fallback for everyone: the I slot comes from the style's kit.
6. Performance: small scalars on existing fight state; reuse the existing `OpenWorldVfxPulse` kinds and the dice feed.
7. Do not port full 5e spell lists. Use the repo's existing d20 + dice pipeline.
8. TypeScript must compile cleanly and existing tests must pass.

## SCHEMA (target types)

```ts
export type CrewRole = 'captain' | 'swordsman' | 'navigator' | 'cook' | 'shipwright' | 'doctor' | 'sniper' | 'musician' | 'helmsman';

export type FightingStyleId =
  | 'gale-oathblade' | 'twin-tide-bladesman' | 'weather-mage' | 'hearth-striker'
  | 'keel-bulwark' | 'tide-mender' | 'crows-nest-marksman' | 'shanty-weaver';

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

export function resolveFightingStyle(m: { role: CrewRole; fightingStyle?: FightingStyleId }): FightingStyleId {
  if (m.fightingStyle) return m.fightingStyle;
  if (m.role !== 'helmsman' && ROLE_TO_DEFAULT_STYLE[m.role]) return ROLE_TO_DEFAULT_STYLE[m.role];
  return 'gale-oathblade'; // safe default; log a data warning
}

export type ComboTag = 'primer' | 'detonator' | 'enabler' | 'amplifier';
export type EngagementBand = 'melee' | 'mid' | 'skirmish' | 'long' | 'aura';
export type StatusEffectId = 'burning' | 'stunned' | 'bolstered' | 'guarded' | 'bleeding' | 'primed' | 'marked' | 'resonating' | 'braced';

// CrewMemberData gains: fightingStyle?: FightingStyleId   (role stays; ship bonus stays on role)
// PowerData gains: requiredFightingStyle?, comboTag?, kitSlot?, openWorld?, turnBased?
//   (requiredRole becomes deprecated alias, mapped through ROLE_TO_DEFAULT_STYLE)
// Combatant gains: fightingStyle?, classKitId?, classResource?
// OpenWorldFightState gains: classResources?: Record<crewId, ClassResourceRuntime>, comboLockouts?, aimMode?
// ClassKitData: { id, fightingStyle, displayName, bg3Inspiration, engagementBand, resource, slots{J,K,L,I}, defaultComboTag, defaultShipRole, shipFantasyNote }
// ClassResourceRuntime: { id, value, max, stanceActive?, stanceTimeLeft? }
```

## OPEN-WORLD MELEE: TWO-AXIS STRIKE GEOMETRY (`meleeProfile`)

Melee reach depends on the **weapon**, and hit width depends on the **motion**. Implement ONE pure helper module (`src/game/meleeStrike.ts`) exporting `resolveMeleeProfile(reachClass, strikeShape)` and `isInMeleeStrike(...)`. **Both the live floor preview and open-world hit detection must call this exact helper; never duplicate the numbers.**

Axis 1, weapon reach class (base radius, world units on the XZ plane): `hand` 1.6, `sword` 2.8, `staff` 3.6, `spear` 4.6.

Axis 2, strike shape: `wide` (Wide Arc: slash, swing, hook punch, haymaker) is 120 degrees with reach x1.00; `narrow` (Narrow Cone: pierce, stab, straight jab) is 36 degrees with reach x1.12.

Verified effective values (your tests must assert these):

| Weapon | Wide Arc | Narrow Cone |
| --- | --- | --- |
| hand | 1.60 / 120 deg | 1.79 / 36 deg |
| sword | 2.80 / 120 deg | 3.14 / 36 deg |
| staff | 3.60 / 120 deg | 4.03 / 36 deg |
| spear | 4.60 / 120 deg | 5.15 / 36 deg |

Hit test: target is hit if XZ distance <= reach + 0.05 and the angle between the attacker's facing and the direction to the target <= arc/2 + 0.02 rad. Distance under 0.05 always hits.

Authoring:
- Each melee power authors `openWorld.strikeShape` (`'wide'` | `'narrow'`). If omitted: `thrust` hit shape becomes narrow, `meleeArc` becomes wide.
- Weapon reach class comes from the fighter's equipped weapon (add optional `reachClass` to `WeaponData`; default it from the weapon's existing `range`). Seed pairings for the eight launch crew: Gale Oathblade sword, Twin-Tide Bladesman sword, Weather Mage staff, Hearth Striker hand, Keel Bulwark spear, Tide Mender hand, Shanty Weaver staff. Ranged styles do not use melee reach.
- Authored shapes: Cutlass Gale-Cut wide; Twin Sabre String wide; Rising Slash wide; Twin Eclipse narrow; Pan-Iron Jab narrow; Ember Kick wide; Banquet Break wide; Halberd Drive narrow; Hull Breaker wide; Nerve Pinch narrow; Concertina Bash wide.

**Live floor preview:** a translucent wedge on the ground in front of the active fighter, showing the exact reach and arc of the slot the player is about to use (show it for the J slot by default, and for K/L/I melee slots while that key is held or the slot is hovered). It must update when the active fighter, weapon, or slot changes.

**Hit detection:** replace the current distance-only melee target pick in `resolveOpenWorldPlayerAction`. In Target Lock, the locked enemy must still be inside the wedge to be hit unless the power has a `dashDistance` or the existing lunge brings it in. The existing "Z-Burst" lunge (about 15.5 m pull) applies only in Target Lock or when the power authors `dashDistance`. In Free Aim a melee press hits what is inside the wedge and does not auto-pull toward distant enemies.

## RANGED AIMING: FREE AIM VS TARGET LOCK

Applies to Crow's Nest Marksman, Weather Mage, Tide Mender projectiles, Shanty Weaver's Discordant Wave, and every ranged or projectile skill.

- **Free Aim:** cursor reticle plus an aim line from the attacker, clamped to the power's range. A target is hit when its distance to the aim segment is <= (beam half-width + 0.35) and its distance from the attacker is <= range + 0.75. Sort hits by closeness to the aim point.
- **Target Lock:** one locked enemy. A press hits only that enemy if it is within range + 0.75; with no lock, no hit and a visible "No lock" cue.
- **Per-power beam width:** author `openWorld.aim.beamHalfWidth` per ranged power. Starting values to tune: Flintlock Shot 0.5, Pinpoint Shot 0.35, Gilded Execution 0.6, Staff Arc 0.6, Scalpel Shot 0.5. (The prototype used one generous 0.85 for everything.) Area powers place their existing `aoeRadius` at the aim point or locked target.
- **Controls:** `R` toggles Free Aim and Target Lock (on foot, in an open-world fight only); `Q` / `E` cycle the locked target while Target Lock is on; clicking an enemy locks it.
- **Reuse the existing lock-on system.** `store.ts` already has `lockOnEnabled`, `lockedTargetId`, `lockedTargetLabel`, `toggleTargetLock`, `setLockOnEnabled`, and `cycleLockOnTarget`, plus HUD buttons. Treat `lockOnEnabled === true` as Target Lock and `false` as Free Aim. Do not build a parallel lock state.
- **Key conflicts to resolve:** today `Q` / `E` rotate the camera and `R` is the naval aim hold. Rule: `R` keeps its naval meaning while sailing and acts as the aim toggle only on foot in an open-world fight. `Q` / `E` cycle targets only while Target Lock is on during an open-world fight; otherwise they rotate the camera as before (camera also stays on `[` / `]` and mouse orbit). Do not break existing bindings anywhere else.
- HUD: show current aim mode, reticle and aim line in Free Aim, and a persistent ring plus name on the locked target.

## THE EIGHT COUPLED ROLES AND FIGHTING STYLES

Slots: **J** basic attack, **K** signature A, **L** signature B, **I** burst / Team Combo starter. Open-world cooldowns are seconds. In turn-based, J/K/L/I map to Action / Bonus / Reaction per the table. Dice are for production damage (use the existing d20 + dice pipeline); ranges are meters. BG3/5e inspiration is flavor and action-economy guidance, not a rules port.

### 1. captain to Gale Oathblade (`gale-oathblade`), BG3 Paladin (Oath of Vengeance)
- **Resource:** Command Meter 0-100 (meter). Basics +8, Gale Palm +12, Order spends 25, burst spends 100 (a reduced solo version spends 70 at reduced power).
- **Band:** mid (3-7 m). **Combo:** Enabler + Amplifier. Preferred weapon: sword.
- J **Cutlass Gale-Cut**: fast melee arc, wide, range 3.2, cd 0.35. TB: weapon Action.
- K **Gale Palm**: cyclone pulse, range 6.5, AoE 3.6, `2d6+4` (powerMastery), stunned, cd 2.8. TB Action.
- L **Order: Iron Horizon**: aura command, range 6, self guarded + ally bolstered, spends 25, cd 5.0. TB Bonus.
- I **Twin Tide Volley**: crew pincer + shockwave, AoE 4.2, `3d6+5`, burning, spends 100, cd 11. Full power needs at least one ally; solo is reduced.

### 2. swordsman to Twin-Tide Bladesman (`twin-tide-bladesman`), BG3 Fighter (Battle Master)
- **Resource:** Focus Edge 0-3 charges. Riposte and crits generate 1; burst spends 3.
- **Band:** melee (0-3.5 m). **Combo:** Detonator (vs primed/marked), Primer via bleeding. Preferred weapon: sword.
- J **Twin Sabre String**: 2-hit melee string, wide, cd 0.35; crit may apply bleeding.
- K **Rising Slash**: upward crescent with a 2.2 m gap-close dash, wide, range 3.4, `2d8+3` (strength), bleeding, cd 2.4. TB Action.
- L **Riposte Stance**: next connecting hit is negated once and auto-counters; applies braced for 6 s and arms the Reaction, cd 5.0. TB Bonus enters stance; the Reaction fires the counter.
- I **Twin Eclipse**: committed 4.0 m dash thrust, narrow, range 4.5, spends 3 Focus Edge, cd 10; consumes Riposte for crit on 19-20.

### 3. navigator to Weather Mage (`weather-mage`), BG3 Sorcerer (Storm Sorcery)
- **Resource:** Barometer 0-4 pips (charges), regen 1 per turn in TB. Squall Bolt spends 1; burst spends 3.
- **Band:** skirmish (6-10 m). Squall Bolt is interrupted if an enemy is within 2 m. **Combo:** Primer; Enabler via Step. Preferred weapon: staff.
- J **Staff Arc**: mid projectile, range 8, cd 0.5.
- K **Squall Bolt**: sky lightning on a point, range 8.5, AoE 3.4, `2d6+3` (powerMastery), stunned, spends 1, cd 2.6.
- L **Foresight Step**: instant 4.0 m sidestep, brief bolstered, cd 4.0. TB Bonus with up to 4 m free move.
- I **Charted Tempest**: delayed storm zone, range 9, AoE 5, zone lasts 8 s / 2 turns, enemies inside become primed, spends 3, cd 12.

### 4. cook to Hearth Striker (`hearth-striker`), BG3 Monk (Open Hand)
- **Resource:** Heat 0-100 (meter). Jab +8, Ember Kick +15; Tonic spends 20; burst spends 60 and needs Heat of at least 60.
- **Band:** melee brawler. **Combo:** Primer (burning), Amplifier on burst. Preferred weapon: hand.
- J **Pan-Iron Jab**: fast narrow jab, range 2.8, cd 0.32, +8 Heat.
- K **Ember Kick**: spinning fiery kick, wide, range 3.0, `2d6+4` (speed), burning, +15 Heat, cd 2.5.
- L **Galley Tonic**: thrown restorative flask, range 5, heal 18, spends 20 Heat, cd 5.0. TB Bonus. (No cleanse: that identity belongs to Tide Mender.)
- I **Banquet Break**: skillet shockwave, wide, AoE 3.5, `2d6+2` plus ally heal 8, spends 60, cd 10.

### 5. shipwright to Keel Bulwark (`keel-bulwark`), BG3 Barbarian (Wildheart). The 5e Artificer is flavor only, not a combat class.
- **Resource:** Brace Integrity 0-100 (meter). Damage taken while Braced converts into Integrity; burst spends 80.
- **Band:** frontline (0-4 m), lowest mobility. **Combo:** Enabler (cover), Amplifier for allies behind the barricade. Preferred weapon: spear.
- J **Halberd Drive**: slow heavy thrust, narrow, range 3.6, `2d6+4`, cd 0.55.
- K **Hull Breaker**: ground slam shockwave, wide, range 3.0, AoE 3.0, `2d8+5` (strength), stunned, cd 3.2.
- L **Brace Plate**: raise guard (guarded + braced), open-world taunts nearest enemy, cd 5.5. TB Bonus.
- I **Drydock Barricade**: range 4, spends 80, cd 12. TB spawns cover; open-world creates a guard zone. Allies inside are guarded.

### 6. doctor to Tide Mender (`tide-mender`), BG3 Cleric (Life Domain)
- **Resource:** Triage Charges 0-3. Triage Dart spends 1; burst spends 3.
- **Band:** mid support (4-7 m). **Combo:** Enabler; Amplifier (bolstered after Surgery). Preferred weapon: hand.
- J **Scalpel Shot**: short flintlock poke, range 6.5, cd 0.45.
- K **Triage Dart**: projectile heal 12 and **cleanse one burning or bleeding**, range 7, spends 1, cd 3.5. TB Bonus.
- L **Nerve Pinch**: short narrow jab disrupt, range 2.5, `1d6+2`, stunned, cd 3.0.
- I **Field Surgery Protocol**: channel with **1.4 s charge**, aura range 8, heal pool 36 split across the party plus full cleanse, spends 3, cd 14. Cancellable.

### 7. sniper to Crow's Nest Marksman (`crows-nest-marksman`), BG3 Ranger (Hunter) with Hunter's Mark
- **Resource:** Stillness Focus 0-100 (meter). Gains 18/s while still, +12/s more on high ground (y >= 2.25), drains 28/s while moving. Burst needs Focus >= 80 (spends 80).
- **Band:** long (8-14 m). Accuracy soft-fails inside 3 m (~melee). **Combo:** Primer (Mark), Detonator (Execution). Hunter's Mark is concentration-like: marking a new target clears the old mark. Preferred weapon: hand/flintlock.
- J **Flintlock Shot**: precise projectile, range 9, cd 0.55; aiming slows movement.
- K **Pinpoint Shot**: high-accuracy long shot, range 10.5, `2d6+4` (speed), height dice apply, cd 2.8.
- L **Hunter's Mark**: apply marked (8 s / 2 turns), allies gain +hit vs the target, range 12, cd 4.5. TB Bonus.
- I **Gilded Execution**: **1.2 s charged beam**, range 12, `3d8+4`, auto-crit if the target is marked AND the shooter has height advantage, spends 80, cd 12. Cancels on move.

### 8. musician to Shanty Weaver (`shanty-weaver`), BG3 Bard (College of Lore / Valor)
- **Resource:** Beat Track 0-8 (meter). Concertina Bash +1, Discordant Wave +2; Horizon Shanty spends 3; burst spends 6. Decays 0.35 per second after 0.6 s of inactivity.
- **Band:** mid aura (4-8 m); must stay near allies. **Combo:** Amplifier primary, Primer via Wave. Preferred weapon: staff.
- J **Concertina Bash**: short wide melee tap, range 2.8, cd 0.4, low damage.
- K **Discordant Wave**: conical sonic shove, range ~6, `1d8+3` (willpower), applies primed, +2 Beat, cd 3.0.
- L **Horizon Shanty**: aura heal 10 and bolstered, range 8, spends 3, cd 5.5. TB Bonus.
- I **Crescendo Chain**: Team Combo conductor, range 8, damage scaled by ally count, applies resonating, spends 6, cd 11. Damage scales with the number of allies in range.

Ensure no two styles share a signature power id. The old shared powers (iron-will, broadside-sync, galley-tonic sharing, etc.) must stop being the way kits are built. Keep legacy power ids loadable for old saves.

## TEAM COMBO: PRIMER, DETONATOR, ENABLER, AMPLIFIER

- **Primer** applies primed, marked, burning, or resonating. **Detonator** gets an extra die and/or larger AoE against primed or marked targets. **Enabler** gives movement, cover, cleanse, or a hit buff. **Amplifier** scales with ally count or prolongs buffs.
- Combos resolve by **fighting-style combo tags**, never by ship role. The open-world I slot checks the active fighter's burst plus ally style tags within 12 m.
- **Detonation lockout:** a target can be detonated once per 4.0 s in open-world and once per round in turn-based.
- **Player-priority window:** companion AI Detonators must not cash a target the player just primed or marked. After the player applies a primer, companion detonators wait about 2.5 s (tunable) before they may detonate that target; the player can detonate at any time.
- Cap detonation bonus at +1 die. Team Combo stamina +4 per ally beyond 2. Solo bursts must work at reduced power. Heals never share a power id between Hearth Striker (spends Heat) and Tide Mender (spends Triage).
- Key AI companion behavior off style tags: Enablers heal and cover, Detonators chase primed/marked targets, Primers open on elites.

## TURN-BASED TACTICAL RULES (BG3 / D&D 5e flavor on the existing engine)

- Use the existing d20 + modifier pipeline, cover, height advantage, AoE placement, and statuses in `combatEngine.ts`.
- **Action** for the style's primary verb; **Bonus** for setup (Mark, Brace, Order, Triage, Shanty, Riposte Stance, Foresight Step); **Reaction** where the fantasy demands it (Bladesman Riposte first).
- Class resources are per-encounter pools (Superiority, Ki, Sorcery, Channel, Inspiration analogues), not infinite cooldowns. Prefer synergy statuses (Mark to Execution, Primed to Detonate) over raw damage inflation.
- Powers in the turn-based menu come from the active combatant's kit, not a flat shared list. `Combatant.role` may still hold the ship role for UI; verbs resolve from `fightingStyle`.
- Add statuses `primed`, `marked`, `resonating`, `braced` with durations: burning 2, stunned 1, bolstered 2, guarded 2, bleeding 2, primed 2, marked 2, resonating 2, braced 2 turns (open-world: 8, 2, 8, 6, 8, 8, 8, 8, 6 seconds respectively).
- Scope note: the prototype's turn-based view only proved the handoff. In this cycle implement each kit's turn-based verbs through the existing engine (action economy, costs, statuses, cover spawn, Riposte reaction); do not redesign the turn-based UI.

## MODE HANDOFF (`setCombatMode` MUST PRESERVE STATE)

Create `src/game/modeHandoff.ts` with pure conversion functions and call them from `setCombatMode` in `store.ts`. Never restart the encounter cold.

| State | Open-world to Turn-based | Turn-based to Open-world |
| --- | --- | --- |
| HP / stamina | copy | copy |
| Positions | snapshot XYZ into combatant positions | place enemies at combatant XYZ |
| Statuses | seconds to turns, 1 turn = 4.0 s | turns x 4.0 s |
| Cooldowns | seconds to ceil(seconds / 4) turns | turns x 4 s |
| Class resources | preserve value and max, keyed by crew id + style id | preserve |
| Buff timers | seconds to turns | turns to seconds |
| Initiative | fresh roll | n/a |
| role and fightingStyle | preserve both | preserve both |

Edge cases: a mid-cooldown skill stays on cooldown (never refresh). A mid-charge is cancelled with a 50% resource refund (rounded down) and a 1.5 s short cooldown. A mid-Riposte keeps `braced` with the Reaction armed. Fleeing clears fight-local resources and cooldowns but keeps HP, stamina, inventory, `role`, and `fightingStyle`. Cancel any active charge on mode switch.

## HUD CONTRACTS

1. **Class resource bar** for the active fighter, styled by resource kind: segmented pips for charges (Focus Edge 3, Barometer 4, Triage 3), a filled bar for meters (Command Meter, Heat, Brace Integrity, Stillness Focus), a segmented 8-beat meter for Beat Track. Show the label and value. Swapping fighters swaps the widget; swapping never refills a meter.
2. **Charge bar** for Gilded Execution (1.2 s) and Field Surgery Protocol (1.4 s): visible above the active fighter and on the I slot while charging. Cancel on move (Gilded Execution), dodge, swap, or mode switch; refund 50% of cost and apply a 1.5 s cooldown.
3. **Beat metronome** for Shanty Weaver: pulse on each beat lost to decay, amber warning at 2 beats or fewer, readable without text.
4. **Slot labels** (J/K/L/I) come from the active fighter's fighting style kit and show cooldown, cost, and a ready state. No slot filled by array position.
5. **Role vs Style labels** shown separately in the active-fighter HUD and in the crew drawer (`ManagementDrawers.tsx`). A small mismatch badge appears only when role differs from the style's default ship role (never in Cycle 1 content).
6. **Aim HUD:** aim mode indicator, reticle plus aim line (Free Aim), lock ring and name (Target Lock).
7. **Melee floor preview** wedge as described above.
8. Mobile: tap targets remain usable; the resource bar and slot bar must not overlap existing controls.
9. Log lines must never print "undefined" (for example a buff with no duration); omit the clause when there is no duration.

## BALANCE GUARDRAILS

- Single-target DPS ceiling: Twin-Tide Bladesman >= Hearth Striker > Keel Bulwark. Ranged DPS: Crow's Nest > Weather Mage > Tide Mender basics. Tide Mender owns cleanse; Hearth Striker heals more per second only when Hot.
- Team Combo cooldown floor about 8-10 s in open-world; turn-based burst about once per 2 rounds.
- Solo Shanty Weaver must clear tier-1 encounters (at most 2 standard enemies, no elites). Do not hard-gate any early encounter on a Tide Mender or Keel Bulwark; early parties of 1-4 must clear content without a mandatory healer or tank.
- Swapping the active fighter recalculates dodge from the new fighter's speed (existing behavior) and swaps the style HUD and resource widget.

## VERIFICATION AND TEST CHECKLIST

Add or extend tests in `src/game/rules.test.ts` (and a new test file if cleaner) and run the existing suite. All of the following must pass:

Data and schema
- [ ] Omitting `fightingStyle` resolves to the role default via `resolveFightingStyle`; an explicit value overrides; unknown or `helmsman` resolves to `gale-oathblade` with a warning.
- [ ] All eight crew rows have explicit coupled `fightingStyle`; every default role resolves to its expected style.
- [ ] No two kits share a signature power id; each crew member's `skills` match their style's signature ids.
- [ ] An old save (no `fightingStyle`, no class resources) loads, plays, and re-saves without error.

Melee geometry
- [ ] The helper returns exactly: spear wide 4.60 / 120 deg, spear narrow 5.15 / 36 deg, hand wide 1.60 / 120 deg, hand narrow 1.79 / 36 deg (and the sword and staff values in the table).
- [ ] A target just inside the arc is hit; just outside the angle is missed; just beyond reach (> reach + 0.05) is missed; the floor preview wedge and the hit test use the same helper output (assert via the shared function, not duplicated constants).
- [ ] Jab-type skills (narrow) reach farther but hit a thinner cone than slash/haymaker skills (wide) with the same weapon.

Aiming
- [ ] Free Aim hits an enemy on the aim line within range and misses one off the line; Target Lock hits only the locked enemy and none without a lock.
- [ ] `R` toggles aim mode on foot in an open-world fight but still works as the naval aim hold while sailing; `Q` / `E` cycle targets only in Target Lock and still rotate the camera otherwise.

Kits and resources
- [ ] J/K/L/I resolve from the style's kit; no style shows the Twin Tide Volley fallback unless it is that style's kit.
- [ ] Riposte negates one hit and counters; Focus Edge gains and spends correctly (burst needs 3).
- [ ] Hunter's Mark applies one mark at a time; Gilded Execution auto-crits only with mark + height advantage; Stillness Focus gains while still, more on high ground, drains while moving.
- [ ] Beat Track decays only after 0.6 s inactivity at 0.35/s; metronome and warning render.
- [ ] Triage Dart cleanses burning or bleeding; Field Surgery charges 1.4 s and cancels cleanly.
- [ ] Detonation applies once per target per 4 s (open-world) / per round (turn-based); companion detonators respect the player-priority window.

Mode handoff
- [ ] Toggling open-world to turn-based to open-world mid-fight preserves HP, positions, statuses, cooldowns (converted), class resources, `role`, and `fightingStyle`; the encounter does not restart; an active charge is cancelled with a 50% refund and 1.5 s cooldown.

Regression
- [ ] Naval, escape, and story flows still work (existing tests pass; manually sail, dock, run an escape, and trigger a story gate that uses `requiredCrewRole`).
- [ ] TypeScript builds with no new errors; no console errors in a manual open-world fight and a turn-based fight with all eight crew.

## DELIVERABLE

Implement in the order below, keeping each step buildable:
1. Schema, `classKits.json`, `crew.json` migration, `powers.json` (data layer, no behavior change).
2. `meleeStrike.ts` plus tests, then wire hit detection and the floor preview.
3. Ranged aiming (reuse lock-on state) plus per-power beam widths.
4. Class resources in fight state and store, with save/load defaults.
5. Kit-aware slots, Team Combo tags, detonation lockout, player-priority window.
6. Turn-based expression through `combatEngine.ts`.
7. `modeHandoff.ts` and the `setCombatMode` rewrite.
8. HUD: resource bars, charge bar, Beat metronome, Role vs Style labels, aim HUD.
9. Tests and the checklist above.

When finished, summarize which files changed, any place you deviated from this prompt and why, and anything you could not verify.

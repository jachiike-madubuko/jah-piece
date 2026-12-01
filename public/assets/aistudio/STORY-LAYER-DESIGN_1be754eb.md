# Pirate RPG Story Layer Design

Story layer sits on schema v3. Data layer stores facts. Story layer decides sequence, pressure, choices, and outcomes.

Use original names and islands. Borrow structure only: saga, arc, island problem, crew bond, rival pressure, Navy pressure, ancient clue, route unlock.

## Core rule

Story is data, not code.

Content tables define sagas, arcs, beats, questlines, choices, and outcomes. Save tables store progress, relationships, reputation, rivalry, and island outcomes.

Code reads conditions. Code applies effects. Content authors add story without new engine code.

## Story stack

### Saga

Large chapter. Example jobs:

- Form crew.
- Enter dangerous sea.
- Challenge regional power.
- Chase ancient route.
- Face world-level threat.

Saga gates regions, bounty tiers, ship tiers, and crew roles.

### Arc

One island or island chain problem.

Arc template:

1. Arrival. Player learns local problem.
2. Bond. Player meets recruit, ally, rival, or Navy officer.
3. Pressure. Rival crew, Navy, faction, weather, or island ruler raises stakes.
4. Choice. Player picks ally, fight, sneak, bargain, liberate, occupy, or leave.
5. Test. Battle, trial, race, rescue, defense, or dialogue check.
6. Outcome. Island control, reputation, bounty, crew bond, route clue, ship upgrade, or skill unlock changes.
7. Departure. Next route opens, rival reacts, Navy escalates.

### Beat

Smallest story unit. Beat kinds:

- arrival
- meet
- rumor
- bond_event
- side_quest
- rival_clash
- navy_pressure
- choice
- battle
- rescue
- trial
- revelation
- departure

Beat has conditions and effects. Beat can point to quest, encounter, dialogue check, location, or choice.

### Questline

Ordered quest chain. Questline kinds:

- main_arc
- recruitment
- rival_crew
- navy_pursuit
- island_liberation
- island_alliance
- poneglyph_hunt
- ship_upgrade
- bounty_challenge
- training
- treasure_route

Questline requirements gate start. Questline effects change relationships, reputation, bounty, routes, skills, ship state, and island control.

## Main loop

Sail to island. Read local problem. Meet people. Take quests. Build bond. Trigger rival or Navy pressure. Make choice. Win test. Change island. Gain clue, crew, skill, ship part, or bounty. Sail onward with stronger pressure.

## Relationship model

Relationship has five scores:

- trust: will this person rely on player?
- respect: does this person rate player strength or honor?
- loyalty: will this person stay under pressure?
- rivalry: does this person want rematch or dominance?
- fear: does this person avoid player?

Static relationships define starting bonds. Save relationships store current scores.

Recruitment readiness uses:

- trust
- respect
- completed recruitment steps
- role need in crew
- faction stance
- bounty fit
- island outcome
- personal quest completion

Side quests raise trust or respect. Bad island outcomes lower trust. High bounty attracts some recruits and repels others.

## Rival crews

Rival crew is persistent. It has captain, members, home island, territory claim, rivalry score, and arc role.

Rival events:

- race for treasure
- ambush at sea
- island challenge
- crew duel
- temporary alliance
- revenge after defeat
- race to poneglyph clue

Rival state changes after wins, losses, alliances, and bounty gaps.

## Navy pressure

Bounty drives Navy pressure.

Bounty tiers unlock:

- patrol spawns
- officer encounters
- island lockdowns
- wanted poster events
- rival attention
- recruit fear or respect

Navy pressure must scale with player power. Low bounty gives freedom. High bounty gives danger, fame, and better rewards.

## Island outcomes

Island outcome kinds:

- liberated
- allied
- occupied
- tribute
- neutral
- navy_held
- abandoned

Outcome writes island control, faction reputation, territory flag, resource bonus, patrol level, recruit availability, and route access.

Liberation builds trust. Occupation builds fear and income. Alliance builds trade and safe docks. Tribute builds income and resentment risk.

## Poneglyph route system

Poneglyph gives clue fragments. Clue fragments unlock routes.

Route unlock needs:

- clue found
- reader or skill available
- arc outcome complete
- navigation tool ready
- rival race state checked

Route gate stays in v3 `route_gates`. Story layer adds clue requirements and arc requirements.

## Progression gates

Level, bounty, skills, and ship upgrades gate story in layers.

- Level gates combat difficulty.
- Bounty gates Navy and rival pressure.
- Skill unlocks gate trials, routes, dialogue, and combat options.
- Ship upgrades gate sea risk, cargo, crew size, and route distance.
- Crew roles gate navigation, repair, cooking, medicine, archaeology, and shipwright tasks.

Gate rule: one hard gate max per arc step. Other gates stay soft. Player always has a side path: train, recruit, upgrade, bargain, or explore.

## Schema additions

Story additions live in `schema-story-additions.sql`.

Tables added:

- `story_sagas`
- `story_arcs`
- `arc_islands`
- `story_beats`
- `beat_conditions`
- `beat_effects`
- `questlines`
- `questline_quests`
- `questline_requirements`
- `character_relationships`
- `save_relationships`
- `recruitment_arcs`
- `recruitment_steps`
- `rival_crews`
- `rival_crew_members`
- `save_rivalry_states`
- `bounty_escalation_tiers`
- `save_faction_reputation`
- `save_island_story_states`
- `arc_outcomes`
- `save_arc_outcomes`
- `story_choices`
- `choice_effects`
- `poneglyph_clues`
- `clue_requirements`
- `skill_unlock_rules`
- `ship_upgrade_requirements`
- `story_event_log`

## Build order

1. Add story tables.
2. Seed one saga.
3. Seed three arcs: starter island, rival island, Navy island.
4. Seed one recruitment arc.
5. Seed one rival crew.
6. Seed one poneglyph route gate.
7. Build questline runner.
8. Build relationship and reputation updates.
9. Build arc outcome writer.
10. Test save, reload, route unlock, recruitment, bounty escalation.

## Acceptance checks

- Player can finish one arc three ways: ally, liberate, occupy.
- Side quest raises recruitment readiness.
- Bounty tier changes Navy encounters.
- Poneglyph clue opens route only after reader requirement passes.
- Rival crew remembers win or loss.
- Island outcome changes control, reputation, and recruit availability.
- Save reload keeps arc phase, relationships, rivalry, and route state.

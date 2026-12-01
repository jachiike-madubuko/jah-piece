# Schema Cross-Check and Simulation

Scope: `schema-v3.sql`, `schema-story-additions.sql`, `schema-story-oda-additions.sql`.

## Static check result

- Total tables: 110.
- Duplicate tables: none.
- Missing FK targets: none.
- FK order issues: none in file order.
- Save tables found: 10.
- Story tables found: 25.

Verdict: schemas merge clean at table level. Runtime gaps remain.

## Simulation: one arc end to end

Test arc: player lands on island, meets recruit, splits crew, loses first fight, learns villain weakness, wins matched fights, liberates island, gains bounty, unlocks route.

Flow through tables:

1. `story_sagas` gives goal and enemy.
2. `story_arcs` gives island problem and resolution kind.
3. `arc_phases` orders land, explore, bond, split, first loss, flashback, regroup, fights, feast, world reaction, departure.
4. `story_beats` attach quests, encounters, dialogue checks, and locations to phases.
5. `questlines` group main and side quests.
6. `quests` and `quest_objectives` run task steps.
7. `encounters` and `combat_sessions` run fights.
8. `arc_fight_matchups` assign crew roles to enemy officers.
9. `character_wounds` and `dream_threads` explain recruit choice.
10. `save_relationships` tracks trust and respect.
11. `save_recruitment_states` tracks met, traveling, unofficial, official.
12. `arc_outcomes` writes island result.
13. `island_controls` stores current island control for save.
14. `save_faction_reputation` stores faction reaction.
15. `bounty_records` and `bounty_events` store bounty change.
16. `bounty_escalation_tiers` raises Navy pressure.
17. `poneglyph_clues` and `route_gates` unlock next route.
18. `story_event_log` records what happened.

Simulation result: path exists. Four runtime bridges need fixes.

## Gaps found

### Gap 1: no save state for beats

Story has beats and phases. Save has island phase only. Game cannot mark each beat complete, failed, or skipped.

Fix: add `save_beat_states`.

### Gap 2: no save state for questlines

Quests have objective state. Questlines have no progress state. Game cannot show active, complete, failed questline cleanly.

Fix: add `save_questline_states`.

### Gap 3: island phase enum conflicts with Oda phases

`save_island_story_states.phase` uses old phase names. `arc_phases.phase_kind` uses Oda phase names. Two phase systems will drift.

Fix: add `current_phase_id` FK to `arc_phases`. Keep old phase column as coarse display state only, or drop it in final merge.

### Gap 4: recruitment view mixes saves

`v_recruitment_readiness` joins relationships by recruit only. Multiple saves can mix into one readiness result.

Fix: rebuild view with `save_id`. Readiness belongs to one save.

### Gap 5: bounty delta has no character target

`arc_outcomes.bounty_delta` and `world_reaction_events.bounty_delta` store amount only. Bounty belongs to a character record.

Fix: add `bounty_character_id` to outcomes and `character_id` to world reactions.

### Gap 6: beats and phases duplicate kind

`story_beats.kind` and `arc_phases.phase_kind` overlap. Content authors may set conflicting values.

Fix: add `phase_id` to `story_beats`. Phase owns order and Oda stage. Beat owns concrete event.

### Gap 7: arc island boundary needs one primary island

`arc_islands` allows many islands. Oda arc boundary needs one landing island and one departure island. Saga handles multi-island goals.

Fix: add `primary_island_id` to `story_arcs`. Keep `arc_islands` for side locations only.

### Gap 8: polymorphic targets need registry

Conditions and effects use `target_id` text. Flexibility stays high. Safety stays low.

Fix: add `story_target_kinds` registry. App validation checks kind, table, and ID before save.

### Gap 9: ship upgrade requirements allow empty targets

Some requirement kinds can pass with no target. Content can create useless requirements.

Fix: add check constraint for target presence by kind.

### Gap 10: combat result needs story write-back rule

Combat ends in `combat_sessions`. Story beat completion needs explicit write-back.

Fix rule: combat result writes `save_beat_states`, `quest_objective_states`, and `story_event_log` in one transaction.

## Simplify rules for final merge

1. Data layer owns facts: islands, characters, items, ships, quests, encounters, combat.
2. Story layer owns order: sagas, arcs, phases, beats, questlines, outcomes.
3. Save layer owns progress: beat states, questline states, relationships, reputation, island control.
4. One phase system: `arc_phases` wins. Old island phase becomes display cache only.
5. One bounty home: `bounty_records` wins. Story outcomes request bounty change. Data layer writes record.
6. One island control home: `island_controls` wins. Story outcomes request control change.
7. Polymorphic targets stay, with registry validation.
8. Final merge folds Oda alter columns into base story tables. Patch files stay as history.

## Final merge order

1. `schema-v3.sql`
2. `schema-story-additions.sql`
3. `schema-story-oda-additions.sql`
4. `schema-merge-fixes.sql`

After seed data passes, fold all four into one `schema-v4.sql`.

# Pirate RPG Schema v3 Red Team

Source article: https://www.astera.com/type/blog/database-schema

## Article rules used

- A schema is the blueprint: tables, columns, types, keys, and constraints.
- Primary keys give each row identity. Foreign keys enforce relationships.
- Constraints protect data quality at the schema level.
- Normalization keeps one fact in one place, but excessive normalization creates join cost.
- Indexes belong on columns used by real query patterns.
- Naming, documentation, flexibility, and requirements come before table count.

## Verdict on v2

v2 is a good content sketch. It is not yet a strong database design.

Main failure: v2 mixes three jobs in one layer.

1. Static game content.
2. Save progress.
3. Runtime combat state.

That mix creates duplicate facts, weak references, and hidden rules in JSON.

## Red team findings

### 1. JSON carries relationships

v2 stores relationship data inside JSON fields: character skill IDs, island resource tags, encounter enemy IDs, quest rewards, quest unlocks, armor piece IDs, blueprint parts, and world flags.

Problem: the database cannot enforce those links. A typo becomes valid data. Queries become string searches. Deletes can orphan content.

v3 fix: move IDs and joins into tables. JSON remains only for effect payloads and import provenance.

### 2. Several references have no foreign key

v2 has loose references such as island dock location, recipe unlock quest, encounter reward table, placed build piece, territory tribute rule, and bounty news event.

Problem: the schema names relationships but does not enforce them.

v3 fix: add real foreign keys where the target table exists. Polymorphic targets stay explicit with target kind plus target ID, and those rows need application tests.

### 3. Character facts duplicate

v2 stores bounty on characters and again in bounty records. It stores stats and skill IDs as JSON on characters. Player saves also store bounty.

Problem: one fact has several homes. Updates can disagree.

v3 fix: character stats move to `character_stats`. Skills move to `character_skills`. Bounty lives in `bounty_records`. Save-specific level, HP, stamina, and status move to `save_characters`.

### 4. Static content and save state blur

v2 ships table mixes ship template data with runtime dock state. Crew membership mixes recruitment, party state, loyalty, and personal quest state. Island control and territory claims overlap.

Problem: content edits can damage save logic. Save logic can pollute content.

v3 fix: split templates from save instances. `ship_templates` defines ship types. `save_ships` stores owned ships. `territories` stores world claims. `island_controls` stores save-specific control.

### 5. Combat has content but no runtime model

v2 has encounters and conditions. It lacks combat sessions, combat units, unit conditions, surfaces in a fight, and an action log.

Problem: BG3-style combat cannot save, resume, replay, or debug cleanly.

v3 fix: add `combat_sessions`, `combat_units`, `combat_unit_conditions`, `combat_surfaces`, and `combat_action_log`. Combat units snapshot max HP and stamina on purpose. A fight must stay stable if content changes mid-fight.

### 6. World model is thinner than the design doc

The design doc names resource nodes, spawn points, landmarks, travel routes, ship upgrades, party state, combat units, surfaces, rest state, and navigation tools. v2 SQL omits several of those tables.

Problem: docs promise systems the database cannot store.

v3 fix: add resource nodes, spawn points, landmarks, route gates, navigation tools, ship upgrades, build pieces, surfaces, and save navigation state.

### 7. Constraints are too weak

v2 allows negative money, impossible tiers, invalid states, bad quantities, and duplicate names in places where duplicates break content.

Problem: bad seed data enters silently.

v3 fix: add checks for ranges, quantities, money, tiers, states, slots, and HP caps. Add unique rules for names, route pairs, party slots, active ship, and one active Devil Fruit per character.

### 8. Names hide meaning

v2 uses vague columns such as `type`, `count`, `range`, `text`, `size`, and `value`. Some names collide with SQL words or hide units.

Problem: queries read poorly. Units stay unclear.

v3 fix: use `kind`, `quantity`, `range_meters`, `objective_text`, `size_meters`, `value_berries`, and boolean names with `is_` or `has_`.

### 9. Indexes do not match MVP queries

v2 has no index plan. The MVP queries filter by island, location, faction, save, quest state, island control state, inventory item, and combat session.

Problem: the schema looks complete but does not support the app queries directly.

v3 fix: add indexes for the MVP query paths and two views: party state and island control summary.

## v3 design decisions

### Decision 1: relational core, JSON edge

Relational tables own identity, joins, state, money, quantities, and progress. JSON owns variable effect payloads and import provenance.

Reason: effects change shape by system. Relationships do not.

Tradeoff: more tables. Query code gets clearer. Bad links fail early.

### Decision 2: content IDs stay slugs, runtime IDs stay app-generated

Content IDs remain readable slugs: `island_starter`, `char_captain`, `item_iron_sword`. Runtime IDs use app-generated ULID text.

Reason: seed files stay readable. Save rows stay unique without seed collisions.

Tradeoff: the app must generate runtime IDs consistently.

### Decision 3: one fact, one home

Bounty lives in `bounty_records`. Character base stats live in `character_stats`. Save HP and level live in `save_characters`. Ship template stats live in `ship_templates`. Owned ship state lives in `save_ships`.

Reason: duplicate facts drift.

Tradeoff: read paths join more tables. Views cover common read paths.

### Decision 4: snapshot combat on purpose

Combat units copy max HP and max stamina at fight start.

Reason: combat needs stable rules during a session. Content edits must not rewrite a live fight.

Tradeoff: snapshots can differ from current content. That difference is intentional and visible.

### Decision 5: polymorphic targets stay narrow

Some targets span many entity kinds: quest objectives, route gates, recruitment requirements, quest unlocks. v3 keeps target kind plus target ID for those cases.

Reason: one FK column per target kind creates wide sparse tables.

Tradeoff: the database cannot enforce those targets. Tests must validate every target kind.

### Decision 6: constraints carry game rules

Checks enforce tiers, quantities, money, party slots, Devil Fruit uniqueness, active ship uniqueness, and HP caps.

Reason: seed data and save data need hard guardrails.

Tradeoff: content authors hit errors sooner. That is the point.

## What changed in schema-v3.sql

- Split content, save, and combat runtime tables.
- Added character stats, skills, abilities, Devil Fruit assignment, recruitment requirements.
- Added resource nodes, spawn points, landmarks, route gates, navigation tools.
- Added item tags, weapon techniques, armor pieces, recipe outputs, ship upgrades.
- Added quest rewards, quest unlocks, reward tables, encounter enemies.
- Added save characters, save ships, item instances, quest objective states, world flags.
- Added combat sessions, units, conditions, surfaces, and action log.
- Added checks, unique rules, foreign keys, indexes, and views.

## Migration path

1. Keep v2 files as reference.
2. Build v3 tables beside v2.
3. Move JSON ID lists into join tables.
4. Move character stats and skills out of JSON.
5. Move save progress into save tables.
6. Add combat runtime tables.
7. Run seed validation against FK, check, and unique rules.
8. Point AI Studio at v3 after seed data passes validation.

## Remaining risks

- Effect payloads still need a strict app-side schema per effect kind.
- Polymorphic targets need tests for every target kind.
- Content IDs need a naming rule before large imports.
- Combat snapshots need a clear rule for content patches during active saves.
- Save migration needs versioned transforms before public release.

-- ============================================================================
-- AZURE HORIZON: GRAND SEA CHRONICLES — UNIFIED SCHEMA V4 REFERENCE
-- Folded Blueprint: schema-v3 + story-additions + story-oda-additions + merge-fixes
-- ============================================================================
-- Architecture:
--   1. Content Layer (static definitions: regions, islands, characters, abilities,
--      story_sagas, story_arcs, arc_phases, story_beats, story_choices,
--      arc_antagonists, arc_fight_matchups, crew_split_groups, character_wounds,
--      dream_threads, foreshadow_threads, recruitment_arcs, rival_crews,
--      sea_routes, route_gates, poneglyph_clues, arc_outcomes, story_target_kinds)
--   2. Save & Runtime Layer (player_saves, save_beat_states, save_questline_states,
--      save_island_story_states, save_relationships, save_recruitment_states,
--      save_rivalry_states, save_faction_reputation, save_arc_outcomes,
--      world_flags, story_event_log)
--   3. Cross-Check Merge Fixes Applied:
--      - Polymorphic target validation registry (story_target_kinds)
--      - Single phase system (arc_phases -> save_island_story_states.current_phase_id)
--      - Save-scoped v_recruitment_readiness view
--      - Atomic combat write-back into save_beat_states, save_rivalry_states, story_event_log
-- ============================================================================

CREATE TABLE story_target_kinds (
  kind TEXT PRIMARY KEY,
  table_name TEXT NOT NULL,
  description TEXT
);

CREATE TABLE story_sagas (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  goal_kind TEXT NOT NULL CHECK (goal_kind IN ('form_crew','liberate_region','find_poneglyph','confront_emperor')),
  primary_enemy_faction_id TEXT,
  destination_island_id TEXT,
  theme TEXT NOT NULL,
  summary TEXT
);

CREATE TABLE story_arcs (
  id TEXT PRIMARY KEY,
  saga_id TEXT NOT NULL REFERENCES story_sagas(id),
  arc_order INT NOT NULL,
  title TEXT NOT NULL,
  primary_island_id TEXT NOT NULL,
  resolution_kind TEXT NOT NULL CHECK (resolution_kind IN ('liberation','rescue','alliance','escape')),
  moral_wound TEXT NOT NULL,
  villain_ideology TEXT NOT NULL,
  starts_on_landing BOOLEAN NOT NULL DEFAULT TRUE,
  ends_on_departure BOOLEAN NOT NULL DEFAULT TRUE,
  requires_crew_split BOOLEAN NOT NULL DEFAULT TRUE,
  requires_first_loss BOOLEAN NOT NULL DEFAULT TRUE,
  requires_feast BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE arc_phases (
  id TEXT PRIMARY KEY,
  arc_id TEXT NOT NULL REFERENCES story_arcs(id),
  phase_kind TEXT NOT NULL CHECK (phase_kind IN (
    'land','explore','meet_core_cast','learn_wound','bond',
    'villain_targets_crew','crew_split','first_loss','flashback',
    'regroup','parallel_fights','captain_fight','resolution',
    'feast','world_reaction','departure'
  )),
  phase_order INT NOT NULL,
  title TEXT NOT NULL,
  required BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE story_beats (
  id TEXT PRIMARY KEY,
  arc_id TEXT NOT NULL REFERENCES story_arcs(id),
  phase_id TEXT NOT NULL REFERENCES arc_phases(id),
  beat_order INT NOT NULL,
  title TEXT NOT NULL,
  location_island_id TEXT NOT NULL,
  encounter_id TEXT,
  allow_first_loss_advance BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE save_beat_states (
  save_id TEXT NOT NULL,
  beat_id TEXT NOT NULL REFERENCES story_beats(id),
  status TEXT NOT NULL CHECK (status IN ('locked','available','completed')),
  chosen_choice_id TEXT,
  completed_at TIMESTAMPTZ,
  PRIMARY KEY (save_id, beat_id)
);

CREATE TABLE save_island_story_states (
  save_id TEXT NOT NULL,
  island_id TEXT NOT NULL,
  arc_id TEXT NOT NULL REFERENCES story_arcs(id),
  current_phase_id TEXT NOT NULL REFERENCES arc_phases(id),
  status TEXT NOT NULL CHECK (status IN ('locked','active','resolved','departed')),
  outcome_id TEXT,
  PRIMARY KEY (save_id, island_id)
);

CREATE TABLE save_relationships (
  save_id TEXT NOT NULL,
  character_id TEXT NOT NULL,
  trust INT NOT NULL DEFAULT 20,
  respect INT NOT NULL DEFAULT 20,
  loyalty INT NOT NULL DEFAULT 20,
  rivalry INT NOT NULL DEFAULT 0,
  fear INT NOT NULL DEFAULT 0,
  PRIMARY KEY (save_id, character_id)
);

CREATE TABLE save_recruitment_states (
  save_id TEXT NOT NULL,
  character_id TEXT NOT NULL,
  join_state TEXT NOT NULL CHECK (join_state IN ('met','traveling','unofficial','official','refused','departed')),
  wound_resolved BOOLEAN NOT NULL DEFAULT FALSE,
  dream_aligned BOOLEAN NOT NULL DEFAULT FALSE,
  captain_choice_made BOOLEAN NOT NULL DEFAULT FALSE,
  PRIMARY KEY (save_id, character_id)
);

CREATE TABLE save_rivalry_states (
  save_id TEXT NOT NULL,
  rival_crew_id TEXT NOT NULL,
  rivalry_score INT NOT NULL DEFAULT 20,
  wins INT NOT NULL DEFAULT 0,
  losses INT NOT NULL DEFAULT 0,
  status TEXT NOT NULL CHECK (status IN ('unmet','skirmished','bitter_rivals','truce','defeated')),
  PRIMARY KEY (save_id, rival_crew_id)
);

CREATE TABLE story_event_log (
  id TEXT PRIMARY KEY,
  save_id TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  detail TEXT NOT NULL,
  arc_id TEXT
);

-- Save-scoped Recruitment Readiness View (Merge Fix #10)
CREATE VIEW v_recruitment_readiness AS
SELECT
  sr.save_id,
  sr.character_id,
  sr.join_state,
  sr.wound_resolved,
  sr.dream_aligned,
  rel.trust,
  rel.respect,
  CASE
    WHEN sr.wound_resolved AND rel.trust >= 45 AND rel.respect >= 40 THEN 'ready'
    WHEN sr.wound_resolved OR rel.trust >= 30 OR rel.respect >= 30 THEN 'close'
    ELSE 'not_ready'
  END AS readiness
FROM save_recruitment_states sr
JOIN save_relationships rel
  ON rel.save_id = sr.save_id AND rel.character_id = sr.character_id;

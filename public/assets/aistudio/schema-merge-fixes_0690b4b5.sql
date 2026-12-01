-- Merge fixes after schema-v3.sql, schema-story-additions.sql, schema-story-oda-additions.sql (Postgres)

create table save_beat_states (
  save_id text not null references player_saves(id) on delete cascade,
  beat_id text not null references story_beats(id) on delete restrict,
  state text not null default 'locked' check (state in ('locked','available','active','complete','failed','skipped')),
  completed_at timestamptz,
  primary key (save_id, beat_id)
);

create table save_questline_states (
  save_id text not null references player_saves(id) on delete cascade,
  questline_id text not null references questlines(id) on delete restrict,
  state text not null default 'locked' check (state in ('locked','available','active','complete','failed')),
  current_quest_id text references quests(id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (save_id, questline_id)
);

alter table save_island_story_states
  add column current_phase_id text references arc_phases(id) on delete set null;

alter table story_beats
  add column phase_id text references arc_phases(id) on delete set null;

alter table story_arcs
  add column primary_island_id text references islands(id) on delete set null;

alter table arc_outcomes
  add column bounty_character_id text references characters(id) on delete set null;

alter table world_reaction_events
  add column character_id text references characters(id) on delete set null;

create table story_target_kinds (
  kind text primary key,
  table_name text not null,
  id_column text not null default 'id',
  summary text not null default ''
);

insert into story_target_kinds (kind, table_name, summary) values
  ('quest', 'quests', 'Quest state or completion'),
  ('world_flag', 'world_flags', 'Save world flag'),
  ('relationship', 'save_relationships', 'Relationship score gate'),
  ('faction_reputation', 'save_faction_reputation', 'Faction reputation gate'),
  ('bounty', 'bounty_records', 'Character bounty gate'),
  ('item', 'items', 'Item possession gate'),
  ('ability', 'abilities', 'Ability unlock gate'),
  ('island_control', 'island_controls', 'Island control gate'),
  ('route_unlocked', 'sea_routes', 'Route unlock gate'),
  ('crew_role', 'save_characters', 'Crew role gate'),
  ('ship_upgrade', 'ship_upgrades', 'Ship upgrade gate'),
  ('arc_outcome', 'arc_outcomes', 'Arc outcome gate')
on conflict (kind) do nothing;

alter table ship_upgrade_requirements
  add constraint ship_upgrade_requirements_target_present check (
    (requirement_kind = 'item' and item_id is not null) or
    (requirement_kind = 'quest' and quest_id is not null) or
    (requirement_kind = 'berries' and berries > 0) or
    (requirement_kind in ('crew_role','arc_outcome','island_control') and target_id is not null)
  );

drop view if exists v_recruitment_readiness;

create view v_recruitment_readiness as
select
  sr.save_id,
  ra.character_id,
  c.name,
  ra.required_trust,
  ra.required_respect,
  sr.trust,
  sr.respect,
  sr.loyalty,
  srs.join_state,
  srs.wound_resolved,
  srs.dream_aligned,
  case
    when srs.wound_resolved and sr.trust >= ra.required_trust and sr.respect >= ra.required_respect then 'ready'
    when sr.trust >= ra.required_trust - 15 then 'close'
    else 'not_ready'
  end as readiness
from recruitment_arcs ra
join characters c on c.id = ra.character_id
left join save_relationships sr on sr.to_character_id = ra.character_id
left join save_recruitment_states srs on srs.save_id = sr.save_id and srs.character_id = ra.character_id;

create index idx_save_beat_states_save_state on save_beat_states(save_id, state);
create index idx_save_questline_states_save_state on save_questline_states(save_id, state);
create index idx_story_beats_phase on story_beats(phase_id);

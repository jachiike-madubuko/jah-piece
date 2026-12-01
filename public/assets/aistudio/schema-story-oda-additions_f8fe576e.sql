-- Oda pattern patch for story layer (Postgres)
-- Run after schema-v3.sql and schema-story-additions.sql.

alter table story_sagas
  add column goal_kind text not null default 'reach_destination' check (goal_kind in ('form_crew','reach_destination','defeat_enemy','rescue_ally','survive_war','claim_territory','learn_history')),
  add column primary_enemy_faction_id text references factions(id) on delete set null,
  add column primary_enemy_character_id text references characters(id) on delete set null,
  add column destination_island_id text references islands(id) on delete set null,
  add column theme text not null default '';

alter table story_arcs
  add column resolution_kind text not null default 'liberation' check (resolution_kind in ('liberation','rescue','escape','defeat','ambiguous','training')),
  add column moral_wound text not null default '',
  add column villain_ideology text not null default '',
  add column starts_on_landing boolean not null default true,
  add column ends_on_departure boolean not null default true,
  add column requires_crew_split boolean not null default true,
  add column requires_first_loss boolean not null default true,
  add column requires_feast boolean not null default true;

create table arc_phases (
  id text primary key,
  arc_id text not null references story_arcs(id) on delete cascade,
  phase_kind text not null check (phase_kind in ('land','explore','meet_core_cast','learn_wound','bond','villain_targets_crew','crew_split','first_loss','flashback','regroup','parallel_fights','captain_fight','resolution','feast','world_reaction','departure')),
  sort_order int not null check (sort_order > 0),
  beat_id text references story_beats(id) on delete set null,
  summary text not null default '',
  unique (arc_id, sort_order),
  unique (arc_id, phase_kind)
);

create table arc_antagonists (
  arc_id text not null references story_arcs(id) on delete cascade,
  character_id text not null references characters(id) on delete restrict,
  antagonist_role text not null check (antagonist_role in ('captain','officer','enforcer','decoy','hidden_ruler')),
  ideology text not null default '',
  system_kind text not null default '' check (system_kind in ('','tyranny','slavery','false_history','corruption','occupation','discrimination','war','control')),
  territory_island_id text references islands(id) on delete set null,
  primary key (arc_id, character_id)
);

create table arc_fight_matchups (
  arc_id text not null references story_arcs(id) on delete cascade,
  crew_character_id text not null references characters(id) on delete restrict,
  enemy_character_id text not null references characters(id) on delete restrict,
  matchup_kind text not null check (matchup_kind in ('captain','first_mate','role_counter','rival','rescue','support')),
  phase text not null default 'parallel_fights' check (phase in ('first_loss','parallel_fights','captain_fight','rescue')),
  sort_order int not null default 1 check (sort_order > 0),
  primary key (arc_id, crew_character_id, enemy_character_id, phase)
);

create table crew_split_groups (
  id text primary key,
  arc_id text not null references story_arcs(id) on delete cascade,
  name text not null,
  mission text not null default '',
  sort_order int not null default 1 check (sort_order > 0),
  unique (arc_id, sort_order)
);

create table crew_split_members (
  split_group_id text not null references crew_split_groups(id) on delete cascade,
  character_id text not null references characters(id) on delete restrict,
  split_role text not null check (split_role in ('leader','fighter','scout','support','captive','spy','guide')),
  primary key (split_group_id, character_id)
);

create table character_wounds (
  id text primary key,
  character_id text not null references characters(id) on delete cascade,
  wound_kind text not null check (wound_kind in ('loss','captivity','discrimination','false_history','broken_dream','betrayal','debt','curse','exile')),
  summary text not null default '',
  dream text not null default '',
  resolution_arc_id text references story_arcs(id) on delete set null,
  is_resolved_in_story boolean not null default false
);

create table dream_threads (
  id text primary key,
  character_id text not null references characters(id) on delete cascade,
  dream text not null,
  inherited_from_character_id text references characters(id) on delete set null,
  status text not null default 'open' check (status in ('open','blocked','achieved','changed','abandoned')),
  payoff_arc_id text references story_arcs(id) on delete set null
);

create table foreshadow_threads (
  id text primary key,
  planted_arc_id text not null references story_arcs(id) on delete restrict,
  payoff_arc_id text references story_arcs(id) on delete set null,
  clue_text text not null,
  status text not null default 'open' check (status in ('open','paid','abandoned')),
  related_character_id text references characters(id) on delete set null,
  related_island_id text references islands(id) on delete set null
);

create table world_reaction_events (
  id text primary key,
  arc_id text not null references story_arcs(id) on delete cascade,
  faction_id text references factions(id) on delete set null,
  reaction_kind text not null check (reaction_kind in ('bounty_poster','navy_order','rival_move','ally_message','news','territory_claim','public_celebration')),
  bounty_delta bigint not null default 0,
  summary text not null default ''
);

create table offscreen_events (
  id text primary key,
  saga_id text not null references story_sagas(id) on delete cascade,
  faction_id text references factions(id) on delete set null,
  character_id text references characters(id) on delete set null,
  event_kind text not null check (event_kind in ('rival_move','navy_order','ally_training','villain_plot','world_news','cover_story')),
  summary text not null default '',
  unlock_arc_id text references story_arcs(id) on delete set null,
  sort_order int not null default 1 check (sort_order > 0)
);

create table save_recruitment_states (
  save_id text not null references player_saves(id) on delete cascade,
  character_id text not null references characters(id) on delete restrict,
  join_state text not null default 'met' check (join_state in ('met','traveling','unofficial','official','refused','departed')),
  wound_resolved boolean not null default false,
  dream_aligned boolean not null default false,
  captain_choice_made boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (save_id, character_id)
);

create index idx_arc_phases_arc_order on arc_phases(arc_id, sort_order);
create index idx_arc_antagonists_arc_role on arc_antagonists(arc_id, antagonist_role);
create index idx_arc_fight_matchups_arc_phase on arc_fight_matchups(arc_id, phase, sort_order);
create index idx_foreshadow_status on foreshadow_threads(status);
create index idx_save_recruitment_join_state on save_recruitment_states(save_id, join_state);

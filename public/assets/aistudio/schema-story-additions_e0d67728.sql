-- Pirate RPG story layer additions for schema v3 (Postgres)
-- Run after schema-v3.sql.
-- Rule: story content defines sequence and outcomes. save tables store progress.

create table story_sagas (
  id text primary key,
  name text not null,
  sort_order int not null check (sort_order > 0),
  min_bounty bigint not null default 0 check (min_bounty >= 0),
  required_ship_tier int not null default 1 check (required_ship_tier > 0),
  summary text not null default '',
  unique (sort_order)
);

create table story_arcs (
  id text primary key,
  saga_id text not null references story_sagas(id) on delete restrict,
  name text not null,
  sort_order int not null check (sort_order > 0),
  arc_kind text not null check (arc_kind in ('origin','crew_gathering','island_liberation','rival_clash','navy_pursuit','ancient_clue','war','finale')),
  summary text not null default '',
  unique (saga_id, sort_order)
);

create table arc_islands (
  arc_id text not null references story_arcs(id) on delete cascade,
  island_id text not null references islands(id) on delete restrict,
  island_role text not null check (island_role in ('start','main','side','boss','departure','optional')),
  primary key (arc_id, island_id)
);

create table story_beats (
  id text primary key,
  arc_id text not null references story_arcs(id) on delete cascade,
  sort_order int not null check (sort_order > 0),
  kind text not null check (kind in ('arrival','meet','rumor','bond_event','side_quest','rival_clash','navy_pressure','choice','battle','rescue','trial','revelation','departure')),
  name text not null,
  location_id text references locations(id) on delete set null,
  quest_id text references quests(id) on delete set null,
  encounter_id text references encounters(id) on delete set null,
  dialogue_check_id text references dialogue_checks(id) on delete set null,
  sets_flag_key text,
  unique (arc_id, sort_order)
);

create table beat_conditions (
  beat_id text not null references story_beats(id) on delete cascade,
  condition_kind text not null check (condition_kind in ('quest_state','world_flag','relationship','faction_reputation','bounty','item','ability','island_control','route_unlocked','crew_role')),
  target_id text not null,
  amount int not null default 1,
  primary key (beat_id, condition_kind, target_id)
);

create table beat_effects (
  beat_id text not null references story_beats(id) on delete cascade,
  effect_kind text not null check (effect_kind in ('set_flag','relationship_delta','reputation_delta','bounty_delta','unlock_route','unlock_ability','island_control','start_questline','spawn_encounter')),
  target_id text not null,
  amount int not null default 0,
  flag_key text,
  primary key (beat_id, effect_kind, target_id)
);

create table questlines (
  id text primary key,
  arc_id text references story_arcs(id) on delete set null,
  name text not null,
  kind text not null check (kind in ('main_arc','recruitment','rival_crew','navy_pursuit','island_liberation','island_alliance','poneglyph_hunt','ship_upgrade','bounty_challenge','training','treasure_route')),
  giver_character_id text references characters(id) on delete set null,
  island_id text references islands(id) on delete set null,
  summary text not null default ''
);

create table questline_quests (
  questline_id text not null references questlines(id) on delete cascade,
  quest_id text not null references quests(id) on delete restrict,
  sort_order int not null check (sort_order > 0),
  is_optional boolean not null default false,
  primary key (questline_id, quest_id),
  unique (questline_id, sort_order)
);

create table questline_requirements (
  questline_id text not null references questlines(id) on delete cascade,
  requirement_kind text not null check (requirement_kind in ('quest','world_flag','relationship','faction_reputation','bounty','item','ability','crew_role','island_control','ship_upgrade')),
  target_id text not null,
  amount int not null default 1,
  primary key (questline_id, requirement_kind, target_id)
);

create table character_relationships (
  from_character_id text not null references characters(id) on delete cascade,
  to_character_id text not null references characters(id) on delete cascade,
  kind text not null check (kind in ('friend','rival','mentor','family','enemy','ally','neutral')),
  base_trust int not null default 0 check (base_trust between -100 and 100),
  base_respect int not null default 0 check (base_respect between -100 and 100),
  base_loyalty int not null default 0 check (base_loyalty between -100 and 100),
  base_rivalry int not null default 0 check (base_rivalry between 0 and 100),
  base_fear int not null default 0 check (base_fear between 0 and 100),
  primary key (from_character_id, to_character_id),
  check (from_character_id <> to_character_id)
);

create table save_relationships (
  save_id text not null references player_saves(id) on delete cascade,
  from_character_id text not null references characters(id) on delete restrict,
  to_character_id text not null references characters(id) on delete restrict,
  trust int not null default 0 check (trust between -100 and 100),
  respect int not null default 0 check (respect between -100 and 100),
  loyalty int not null default 0 check (loyalty between -100 and 100),
  rivalry int not null default 0 check (rivalry between 0 and 100),
  fear int not null default 0 check (fear between 0 and 100),
  last_event_key text,
  updated_at timestamptz not null default now(),
  primary key (save_id, from_character_id, to_character_id),
  check (from_character_id <> to_character_id)
);

create table recruitment_arcs (
  id text primary key,
  character_id text not null unique references characters(id) on delete cascade,
  questline_id text references questlines(id) on delete set null,
  required_trust int not null default 50 check (required_trust between -100 and 100),
  required_respect int not null default 30 check (required_respect between -100 and 100),
  bounty_min bigint check (bounty_min >= 0),
  bounty_max bigint check (bounty_max >= 0),
  required_role text,
  summary text not null default '',
  check (bounty_max is null or bounty_min is null or bounty_max >= bounty_min)
);

create table recruitment_steps (
  recruitment_arc_id text not null references recruitment_arcs(id) on delete cascade,
  quest_id text not null references quests(id) on delete restrict,
  sort_order int not null check (sort_order > 0),
  trust_delta int not null default 0 check (trust_delta between -100 and 100),
  respect_delta int not null default 0 check (respect_delta between -100 and 100),
  is_required boolean not null default true,
  primary key (recruitment_arc_id, quest_id),
  unique (recruitment_arc_id, sort_order)
);

create table rival_crews (
  id text primary key,
  name text not null unique,
  captain_character_id text not null references characters(id) on delete restrict,
  home_island_id text references islands(id) on delete set null,
  faction_id text references factions(id) on delete set null,
  power_tier int not null default 1 check (power_tier > 0),
  style text not null default ''
);

create table rival_crew_members (
  rival_crew_id text not null references rival_crews(id) on delete cascade,
  character_id text not null references characters(id) on delete restrict,
  crew_role text not null,
  primary key (rival_crew_id, character_id)
);

create table save_rivalry_states (
  save_id text not null references player_saves(id) on delete cascade,
  rival_crew_id text not null references rival_crews(id) on delete restrict,
  rivalry_score int not null default 0 check (rivalry_score between 0 and 100),
  wins int not null default 0 check (wins >= 0),
  losses int not null default 0 check (losses >= 0),
  state text not null default 'unknown' check (state in ('unknown','met','rival','ally','defeated','revenge')),
  last_arc_id text references story_arcs(id) on delete set null,
  primary key (save_id, rival_crew_id)
);

create table bounty_escalation_tiers (
  id text primary key,
  min_bounty bigint not null check (min_bounty >= 0),
  patrol_power int not null default 0 check (patrol_power >= 0),
  encounter_id text references encounters(id) on delete set null,
  officer_character_id text references characters(id) on delete set null,
  island_lockdown boolean not null default false,
  summary text not null default '',
  unique (min_bounty)
);

create table save_faction_reputation (
  save_id text not null references player_saves(id) on delete cascade,
  faction_id text not null references factions(id) on delete restrict,
  reputation int not null default 0 check (reputation between -100 and 100),
  updated_at timestamptz not null default now(),
  primary key (save_id, faction_id)
);

create table save_island_story_states (
  save_id text not null references player_saves(id) on delete cascade,
  island_id text not null references islands(id) on delete restrict,
  arc_id text references story_arcs(id) on delete set null,
  phase text not null default 'not_started' check (phase in ('not_started','arrival','bond','pressure','choice','test','outcome','departure','complete')),
  state text not null default 'locked' check (state in ('locked','available','active','complete','failed')),
  primary key (save_id, island_id)
);

create table arc_outcomes (
  id text primary key,
  arc_id text not null references story_arcs(id) on delete cascade,
  island_id text references islands(id) on delete set null,
  outcome_kind text not null check (outcome_kind in ('liberated','allied','occupied','tribute','neutral','navy_held','abandoned')),
  controller_faction_id text references factions(id) on delete set null,
  reputation_delta int not null default 0 check (reputation_delta between -100 and 100),
  bounty_delta bigint not null default 0,
  unlock_route_id text references sea_routes(id) on delete set null,
  summary text not null default ''
);

create table save_arc_outcomes (
  save_id text not null references player_saves(id) on delete cascade,
  arc_id text not null references story_arcs(id) on delete restrict,
  outcome_id text not null references arc_outcomes(id) on delete restrict,
  completed_at timestamptz not null default now(),
  primary key (save_id, arc_id)
);

create table story_choices (
  id text primary key,
  beat_id text not null references story_beats(id) on delete cascade,
  label text not null,
  sort_order int not null check (sort_order > 0),
  required_ability_id text references abilities(id) on delete set null,
  required_item_id text references items(id) on delete set null,
  unique (beat_id, sort_order)
);

create table choice_effects (
  choice_id text not null references story_choices(id) on delete cascade,
  effect_kind text not null check (effect_kind in ('set_flag','relationship_delta','reputation_delta','bounty_delta','island_control','unlock_route','start_questline','spawn_encounter','arc_outcome')),
  target_id text not null,
  amount int not null default 0,
  flag_key text,
  primary key (choice_id, effect_kind, target_id)
);

create table poneglyph_clues (
  id text primary key,
  poneglyph_id text not null references poneglyphs(id) on delete cascade,
  route_id text not null references sea_routes(id) on delete restrict,
  clue_order int not null check (clue_order > 0),
  required_arc_id text references story_arcs(id) on delete set null,
  summary text not null default '',
  unique (route_id, clue_order)
);

create table clue_requirements (
  clue_id text not null references poneglyph_clues(id) on delete cascade,
  requirement_kind text not null check (requirement_kind in ('crew_role','ability','item','quest','world_flag','arc_outcome')),
  target_id text not null,
  amount int not null default 1,
  primary key (clue_id, requirement_kind, target_id)
);

create table skill_unlock_rules (
  ability_id text not null references abilities(id) on delete cascade,
  unlock_kind text not null check (unlock_kind in ('level','quest','training','arc_outcome','item','relationship','bounty')),
  target_id text not null,
  amount int not null default 1,
  primary key (ability_id, unlock_kind, target_id)
);

create table ship_upgrade_requirements (
  ship_upgrade_id text not null references ship_upgrades(id) on delete cascade,
  requirement_kind text not null check (requirement_kind in ('item','quest','berries','crew_role','arc_outcome','island_control')),
  item_id text references items(id) on delete restrict,
  quest_id text references quests(id) on delete restrict,
  target_id text,
  quantity int not null default 1 check (quantity > 0),
  berries bigint not null default 0 check (berries >= 0),
  check (
    (requirement_kind = 'item' and item_id is not null) or
    (requirement_kind = 'quest' and quest_id is not null) or
    (requirement_kind in ('berries','crew_role','arc_outcome','island_control'))
  )
);

create table story_event_log (
  id text primary key,
  save_id text not null references player_saves(id) on delete cascade,
  arc_id text references story_arcs(id) on delete set null,
  beat_id text references story_beats(id) on delete set null,
  event_kind text not null,
  summary text not null default '',
  created_at timestamptz not null default now()
);

create index idx_story_beats_arc_order on story_beats(arc_id, sort_order);
create index idx_questlines_arc_kind on questlines(arc_id, kind);
create index idx_save_relationships_save_to on save_relationships(save_id, to_character_id);
create index idx_save_island_story_save_state on save_island_story_states(save_id, state);
create index idx_save_faction_reputation_save on save_faction_reputation(save_id, reputation);
create index idx_bounty_escalation_min on bounty_escalation_tiers(min_bounty);
create index idx_story_event_log_save_created on story_event_log(save_id, created_at desc);

create view v_recruitment_readiness as
select
  ra.character_id,
  c.name,
  ra.required_trust,
  ra.required_respect,
  sr.trust,
  sr.respect,
  sr.loyalty,
  case
    when sr.trust >= ra.required_trust and sr.respect >= ra.required_respect then 'ready'
    when sr.trust >= ra.required_trust - 15 then 'close'
    else 'not_ready'
  end as readiness
from recruitment_arcs ra
join characters c on c.id = ra.character_id
left join save_relationships sr on sr.to_character_id = ra.character_id;

-- Pirate RPG schema v3 (Postgres)
-- Design split: content tables = stable game data. save_* / runtime tables = player progress.
-- Content IDs: stable slugs (island_starter). Runtime IDs: app-generated ULID text.
-- jsonb rule: jsonb only for effect payloads and import provenance. IDs, joins, and queried state stay relational.

-- WORLD

create table regions (
  id text primary key,
  name text not null unique,
  sea text not null,
  danger_tier int not null default 1 check (danger_tier between 1 and 10),
  description text not null default '',
  map_x double precision not null default 0,
  map_y double precision not null default 0,
  is_active boolean not null default true
);

create table islands (
  id text primary key,
  region_id text not null references regions(id) on delete restrict,
  name text not null,
  biome text not null,
  danger_tier int not null default 1 check (danger_tier between 1 and 10),
  map_x double precision not null default 0,
  map_y double precision not null default 0,
  world_x double precision not null default 0,
  world_y double precision not null default 0,
  world_z double precision not null default 0,
  size_meters double precision not null default 100 check (size_meters > 0),
  dock_location_id text,
  starting_control text not null default 'neutral' check (starting_control in ('neutral','allied','contested','pirate_held','navy_held','liberated')),
  source_ref jsonb,
  is_active boolean not null default true,
  unique (region_id, name)
);

create table locations (
  id text primary key,
  island_id text not null references islands(id) on delete restrict,
  name text not null,
  kind text not null check (kind in ('dock','town','beach','forest','cave','ruin','camp','shop','arena','boss_gate','interior')),
  layer text not null default 'surface' check (layer in ('surface','sky','depths','undersea','interior')),
  x double precision not null default 0,
  y double precision not null default 0,
  z double precision not null default 0,
  radius_meters double precision not null default 10 check (radius_meters > 0),
  is_dock boolean not null default false,
  is_discoverable boolean not null default true,
  is_fast_travel boolean not null default false,
  unique (island_id, name)
);

alter table islands
  add constraint islands_dock_location_fk
  foreign key (dock_location_id) references locations(id) on delete set null;

create table sea_routes (
  id text primary key,
  from_island_id text not null references islands(id) on delete restrict,
  to_island_id text not null references islands(id) on delete restrict,
  route_kind text not null check (route_kind in ('coastal','grand_line','calm_belt','sky','undersea','secret')),
  magnetic_stability int not null default 50 check (magnetic_stability between 0 and 100),
  weather_risk int not null default 0 check (weather_risk between 0 and 100),
  sea_king_risk int not null default 0 check (sea_king_risk between 0 and 100),
  check (from_island_id <> to_island_id),
  unique (from_island_id, to_island_id, route_kind)
);

create table route_gates (
  route_id text not null references sea_routes(id) on delete cascade,
  gate_kind text not null check (gate_kind in ('quest','item','ability','faction_reputation','navigation_tool','world_flag')),
  target_id text not null,
  primary key (route_id, gate_kind, target_id)
);

create table resource_nodes (
  id text primary key,
  location_id text not null references locations(id) on delete restrict,
  item_id text not null,
  quantity int not null default 1 check (quantity > 0),
  respawn_hours int not null default 24 check (respawn_hours >= 0),
  x double precision not null default 0,
  y double precision not null default 0,
  z double precision not null default 0
);

create table spawn_points (
  id text primary key,
  location_id text not null references locations(id) on delete restrict,
  spawn_kind text not null check (spawn_kind in ('enemy','npc','animal','boss','patrol')),
  character_id text,
  quantity int not null default 1 check (quantity > 0),
  x double precision not null default 0,
  y double precision not null default 0,
  z double precision not null default 0
);

create table landmarks (
  id text primary key,
  location_id text not null references locations(id) on delete restrict,
  name text not null,
  kind text not null,
  description text not null default ''
);

create table poneglyphs (
  id text primary key,
  island_id text not null references islands(id) on delete restrict,
  location_id text references locations(id) on delete set null,
  kind text not null check (kind in ('historical','road','instructional')),
  route_clue text,
  reveals jsonb not null default '[]'
);

create table navigation_tools (
  id text primary key,
  name text not null,
  kind text not null check (kind in ('compass','log_pose','eternal_pose','triple_needle_log_pose','vivre_card')),
  locked_island_id text references islands(id) on delete set null,
  needle_count int not null default 1 check (needle_count > 0),
  set_time_hours int not null default 0 check (set_time_hours >= 0)
);

create table tribute_rules (
  id text primary key,
  name text not null,
  berries_per_week bigint not null default 0 check (berries_per_week >= 0),
  resource_share_pct int not null default 0 check (resource_share_pct between 0 and 100)
);

create table territories (
  island_id text primary key references islands(id) on delete restrict,
  protector_faction_id text not null,
  claim_kind text not null check (claim_kind in ('protection','occupation','alliance','tribute','hidden_support')),
  flag_state text not null default 'none' check (flag_state in ('none','raised','burned','contested')),
  deterrence int not null default 0 check (deterrence >= 0),
  tribute_rule_id text references tribute_rules(id) on delete set null,
  fleet_response int not null default 0 check (fleet_response >= 0)
);

-- PEOPLE AND POWERS

create table factions (
  id text primary key,
  name text not null unique,
  kind text not null check (kind in ('navy','pirates','civilians','merchants','rival_crew','island_guard','world_government')),
  base_island_id text references islands(id) on delete set null,
  hostility int not null default 0 check (hostility between -100 and 100),
  patrol_power int not null default 0 check (patrol_power >= 0)
);

alter table territories
  add constraint territories_protector_faction_fk
  foreign key (protector_faction_id) references factions(id) on delete restrict;

create table faction_relationships (
  faction_id text not null references factions(id) on delete cascade,
  other_faction_id text not null references factions(id) on delete cascade,
  stance int not null default 0 check (stance between -100 and 100),
  primary key (faction_id, other_faction_id),
  check (faction_id <> other_faction_id)
);

create table characters (
  id text primary key,
  name text not null,
  role text not null check (role in ('captain','swordsman','navigator','cook','shipwright','doctor','sniper','musician','archaeologist','enemy','civilian')),
  faction_id text not null references factions(id) on delete restrict,
  home_island_id text references islands(id) on delete set null,
  base_level int not null default 1 check (base_level > 0),
  source_ref jsonb,
  is_active boolean not null default true
);

create table character_stats (
  character_id text primary key references characters(id) on delete cascade,
  max_hp int not null check (max_hp > 0),
  max_stamina int not null check (max_stamina >= 0),
  strength int not null default 10 check (strength between 1 and 30),
  dexterity int not null default 10 check (dexterity between 1 and 30),
  constitution int not null default 10 check (constitution between 1 and 30),
  intelligence int not null default 10 check (intelligence between 1 and 30),
  wisdom int not null default 10 check (wisdom between 1 and 30),
  charisma int not null default 10 check (charisma between 1 and 30),
  speed int not null default 10 check (speed >= 0),
  defense int not null default 10 check (defense >= 0),
  willpower int not null default 10 check (willpower >= 0),
  power_mastery int not null default 0 check (power_mastery >= 0),
  luck int not null default 0,
  movement_meters double precision not null default 6 check (movement_meters > 0),
  initiative_bonus int not null default 0
);

create table skills (
  id text primary key,
  name text not null unique,
  ability text not null check (ability in ('strength','dexterity','constitution','intelligence','wisdom','charisma')),
  description text not null default ''
);

create table character_skills (
  character_id text not null references characters(id) on delete cascade,
  skill_id text not null references skills(id) on delete restrict,
  proficiency_rank int not null default 1 check (proficiency_rank between 0 and 3),
  primary key (character_id, skill_id)
);

create table abilities (
  id text primary key,
  name text not null,
  kind text not null check (kind in ('fruit_power','willpower_skill','weapon_technique','crew_combo','passive','haki_technique')),
  element text,
  rarity int not null default 1 check (rarity between 1 and 5),
  stamina_cost int not null default 0 check (stamina_cost >= 0),
  cooldown_turns int not null default 0 check (cooldown_turns >= 0),
  range_meters double precision not null default 1 check (range_meters >= 0),
  area_meters double precision not null default 0 check (area_meters >= 0),
  unlock_level int not null default 1 check (unlock_level > 0),
  effects jsonb not null default '[]',
  effect_schema_version int not null default 1 check (effect_schema_version > 0),
  source_ref jsonb
);

create table character_abilities (
  character_id text not null references characters(id) on delete cascade,
  ability_id text not null references abilities(id) on delete restrict,
  unlock_state text not null default 'known' check (unlock_state in ('known','locked','awakened')),
  primary key (character_id, ability_id)
);

create table devil_fruits (
  id text primary key,
  name text not null unique,
  category text not null check (category in ('paramecia','zoan','logia')),
  subtype text check (subtype in ('standard','ancient','mythical')),
  model text,
  element text,
  forms jsonb not null default '[]',
  awakening jsonb not null default '[]',
  weakness_tags jsonb not null default '[]',
  has_sea_weakness boolean not null default true,
  has_seastone_weakness boolean not null default true,
  is_unique_user boolean not null default true,
  allows_special_exception boolean not null default false,
  rebirth_rule text not null default 'reborn_on_death' check (rebirth_rule in ('reborn_on_death','stored','destroyed','unknown')),
  is_artificial boolean not null default false,
  source_ref jsonb
);

create table character_devil_fruits (
  character_id text not null references characters(id) on delete cascade,
  devil_fruit_id text not null references devil_fruits(id) on delete restrict,
  state text not null default 'eaten' check (state in ('eaten','stored','lost','awakened')),
  primary key (character_id, devil_fruit_id)
);

create unique index character_devil_fruits_one_active_fruit
  on character_devil_fruits (character_id)
  where state in ('eaten','awakened');

create table haki_profiles (
  character_id text primary key references characters(id) on delete cascade,
  observation int not null default 0 check (observation >= 0),
  armament int not null default 0 check (armament >= 0),
  conqueror int not null default 0 check (conqueror >= 0),
  has_future_sight boolean not null default false,
  has_emission boolean not null default false,
  has_internal_destruction boolean not null default false,
  has_conqueror_infusion boolean not null default false,
  haki_stamina int not null default 0 check (haki_stamina >= 0),
  training_xp int not null default 0 check (training_xp >= 0)
);

create table bounty_records (
  character_id text primary key references characters(id) on delete cascade,
  amount bigint not null default 0 check (amount >= 0),
  issuer_faction_id text not null references factions(id) on delete restrict,
  status text not null default 'active' check (status in ('active','frozen','withdrawn','inactive','unknown')),
  capture_terms text not null default 'dead_or_alive' check (capture_terms in ('dead_or_alive','alive_only','only_alive')),
  poster_state text not null default 'issued' check (poster_state in ('issued','updated','withdrawn')),
  threat_score int not null default 0 check (threat_score >= 0),
  knowledge_risk int not null default 0 check (knowledge_risk >= 0),
  association_risk int not null default 0 check (association_risk >= 0),
  last_reason text not null default ''
);

create table bounty_events (
  id text primary key,
  character_id text not null references characters(id) on delete cascade,
  old_amount bigint not null default 0 check (old_amount >= 0),
  new_amount bigint not null default 0 check (new_amount >= 0),
  reason text not null,
  witness_faction_id text references factions(id) on delete set null,
  news_event_key text,
  created_at timestamptz not null default now()
);

create table recruitment_requirements (
  character_id text not null references characters(id) on delete cascade,
  requirement_kind text not null check (requirement_kind in ('quest','item','ability','faction_reputation','bounty','world_flag','dialogue_check')),
  target_id text not null,
  amount int not null default 1 check (amount > 0),
  primary key (character_id, requirement_kind, target_id)
);

-- ITEMS, CRAFT, BUILD

create table items (
  id text primary key,
  name text not null,
  kind text not null check (kind in ('weapon','material','food','consumable','key_item','treasure','build_part','armor','tool')),
  rarity int not null default 1 check (rarity between 1 and 5),
  is_stackable boolean not null default true,
  value_berries bigint not null default 0 check (value_berries >= 0),
  weight_kg double precision not null default 0 check (weight_kg >= 0),
  effects jsonb not null default '[]',
  effect_schema_version int not null default 1 check (effect_schema_version > 0),
  source_ref jsonb,
  is_active boolean not null default true
);

alter table resource_nodes
  add constraint resource_nodes_item_fk
  foreign key (item_id) references items(id) on delete restrict;

alter table spawn_points
  add constraint spawn_points_character_fk
  foreign key (character_id) references characters(id) on delete set null;

create table item_tags (
  item_id text not null references items(id) on delete cascade,
  tag text not null,
  primary key (item_id, tag)
);

create table weapons (
  item_id text primary key references items(id) on delete cascade,
  damage_dice text not null,
  damage_kind text not null,
  range_meters double precision not null default 1 check (range_meters >= 0),
  hands int not null default 1 check (hands between 1 and 2),
  durability int not null default 100 check (durability > 0),
  fuse_slots int not null default 0 check (fuse_slots >= 0)
);

create table weapon_techniques (
  item_id text not null references weapons(item_id) on delete cascade,
  ability_id text not null references abilities(id) on delete restrict,
  primary key (item_id, ability_id)
);

create table armor_sets (
  id text primary key,
  name text not null unique,
  set_bonus jsonb not null default '[]',
  effect_schema_version int not null default 1 check (effect_schema_version > 0)
);

create table armor_set_pieces (
  armor_set_id text not null references armor_sets(id) on delete cascade,
  item_id text not null references items(id) on delete restrict,
  slot text not null check (slot in ('head','body','legs','feet','accessory')),
  primary key (armor_set_id, slot),
  unique (armor_set_id, item_id)
);

create table quests (
  id text primary key,
  name text not null,
  kind text not null check (kind in ('main','side','recruitment','faction','trial','repeatable')),
  giver_character_id text references characters(id) on delete set null,
  island_id text references islands(id) on delete set null,
  is_repeatable boolean not null default false,
  source_ref jsonb
);

create table recipes (
  id text primary key,
  name text not null,
  station text not null check (station in ('bench','cooking_pot','shipyard','build_menu','fusion_table')),
  unlock_quest_id text references quests(id) on delete set null,
  time_seconds int not null default 0 check (time_seconds >= 0)
);

create table recipe_inputs (
  recipe_id text not null references recipes(id) on delete cascade,
  item_id text not null references items(id) on delete restrict,
  quantity int not null default 1 check (quantity > 0),
  primary key (recipe_id, item_id)
);

create table recipe_outputs (
  recipe_id text not null references recipes(id) on delete cascade,
  item_id text not null references items(id) on delete restrict,
  quantity int not null default 1 check (quantity > 0),
  primary key (recipe_id, item_id)
);

create table ship_templates (
  id text primary key,
  name text not null,
  hull int not null default 100 check (hull > 0),
  speed double precision not null default 1 check (speed > 0),
  cargo_capacity int not null default 50 check (cargo_capacity >= 0),
  crew_capacity int not null default 4 check (crew_capacity > 0),
  cannons int not null default 0 check (cannons >= 0)
);

create table ship_upgrades (
  id text primary key,
  name text not null,
  slot text not null check (slot in ('hull','sail','cargo','cannons','crew','special')),
  effects jsonb not null default '[]',
  effect_schema_version int not null default 1 check (effect_schema_version > 0)
);

create table build_pieces (
  id text primary key,
  name text not null,
  kind text not null,
  health int not null default 100 check (health > 0),
  attach_points jsonb not null default '[]'
);

create table build_blueprints (
  id text primary key,
  name text not null,
  energy_cost int not null default 0 check (energy_cost >= 0),
  unlock_source text not null default ''
);

create table blueprint_parts (
  blueprint_id text not null references build_blueprints(id) on delete cascade,
  build_piece_id text not null references build_pieces(id) on delete restrict,
  quantity int not null default 1 check (quantity > 0),
  attach_rule jsonb not null default '{}',
  primary key (blueprint_id, build_piece_id)
);

create table devices (
  id text primary key,
  kind text not null check (kind in ('fan','wheel','rocket','steering_stick','light','cannon','battery','stabilizer')),
  energy_per_second double precision not null default 0 check (energy_per_second >= 0),
  attach_points jsonb not null default '[]',
  effects jsonb not null default '[]',
  effect_schema_version int not null default 1 check (effect_schema_version > 0)
);

create table fuse_rules (
  id text primary key,
  base_item_kind text not null,
  material_tag text not null,
  damage_bonus int not null default 0,
  durability_bonus int not null default 0,
  effect text not null default '',
  break_rule text not null default '',
  unique (base_item_kind, material_tag)
);

-- QUESTS AND COMBAT

create table quest_objectives (
  id text primary key,
  quest_id text not null references quests(id) on delete cascade,
  kind text not null check (kind in ('visit','gather','defeat','recruit','deliver','control_island','build','craft','escape_navy')),
  target_kind text not null check (target_kind in ('island','location','item','character','faction','quest','build_piece','world_flag')),
  target_id text not null,
  quantity int not null default 1 check (quantity > 0),
  objective_text text not null,
  sort_order int not null default 1 check (sort_order > 0),
  unique (quest_id, sort_order)
);

create table quest_rewards (
  quest_id text not null references quests(id) on delete cascade,
  reward_kind text not null check (reward_kind in ('berries','item','ability','xp','reputation','world_flag')),
  item_id text references items(id) on delete restrict,
  ability_id text references abilities(id) on delete restrict,
  faction_id text references factions(id) on delete restrict,
  amount bigint not null default 0 check (amount >= 0),
  flag_key text,
  check (
    (reward_kind = 'item' and item_id is not null and ability_id is null and faction_id is null) or
    (reward_kind = 'ability' and ability_id is not null and item_id is null and faction_id is null) or
    (reward_kind = 'reputation' and faction_id is not null and item_id is null and ability_id is null) or
    (reward_kind in ('berries','xp') and item_id is null and ability_id is null and faction_id is null) or
    (reward_kind = 'world_flag' and flag_key is not null and item_id is null and ability_id is null and faction_id is null)
  )
);

create table quest_unlocks (
  quest_id text not null references quests(id) on delete cascade,
  unlock_kind text not null check (unlock_kind in ('quest','island','location','recipe','ability','world_flag')),
  target_id text not null,
  primary key (quest_id, unlock_kind, target_id)
);

create table reward_tables (
  id text primary key,
  name text not null
);

create table reward_table_entries (
  reward_table_id text not null references reward_tables(id) on delete cascade,
  item_id text not null references items(id) on delete restrict,
  weight int not null default 1 check (weight > 0),
  min_quantity int not null default 1 check (min_quantity > 0),
  max_quantity int not null default 1 check (max_quantity >= min_quantity),
  primary key (reward_table_id, item_id)
);

create table encounters (
  id text primary key,
  name text not null,
  island_id text not null references islands(id) on delete restrict,
  location_id text not null references locations(id) on delete restrict,
  kind text not null check (kind in ('ambush','patrol','boss','arena','story','random')),
  reward_table_id text references reward_tables(id) on delete set null,
  terrain_tags jsonb not null default '[]',
  win_effects jsonb not null default '[]',
  lose_effects jsonb not null default '[]',
  effect_schema_version int not null default 1 check (effect_schema_version > 0)
);

create table encounter_enemies (
  encounter_id text not null references encounters(id) on delete cascade,
  character_id text not null references characters(id) on delete restrict,
  quantity int not null default 1 check (quantity > 0),
  spawn_group text not null default 'main',
  primary key (encounter_id, character_id, spawn_group)
);

create table conditions (
  id text primary key,
  name text not null unique,
  effects jsonb not null default '[]',
  effect_schema_version int not null default 1 check (effect_schema_version > 0),
  save_ability text check (save_ability in ('strength','dexterity','constitution','intelligence','wisdom','charisma')),
  save_dc int check (save_dc between 1 and 40)
);

create table surfaces (
  id text primary key,
  name text not null unique,
  kind text not null check (kind in ('water','oil','grease','fire','ice','poison','steam','electrified_water')),
  effects jsonb not null default '[]',
  effect_schema_version int not null default 1 check (effect_schema_version > 0)
);

create table dialogue_checks (
  id text primary key,
  ability text not null check (ability in ('strength','dexterity','constitution','intelligence','wisdom','charisma')),
  skill_id text references skills(id) on delete set null,
  dc int not null default 10 check (dc between 1 and 40),
  advantage_state text not null default 'normal' check (advantage_state in ('advantage','normal','disadvantage')),
  inspiration_allowed boolean not null default true,
  success_effects jsonb not null default '[]',
  failure_effects jsonb not null default '[]',
  effect_schema_version int not null default 1 check (effect_schema_version > 0)
);

create table trials (
  id text primary key,
  name text not null,
  layer text not null check (layer in ('surface','sky','depths','undersea','interior')),
  required_ability_id text references abilities(id) on delete set null,
  reward_ability_id text references abilities(id) on delete set null,
  puzzle_tags jsonb not null default '[]'
);

-- SAVE AND RUNTIME

create table player_saves (
  id text primary key,
  player_character_id text not null references characters(id) on delete restrict,
  current_island_id text not null references islands(id) on delete restrict,
  current_location_id text not null references locations(id) on delete restrict,
  berries bigint not null default 0 check (berries >= 0),
  schema_version int not null default 3 check (schema_version > 0),
  save_version int not null default 1 check (save_version > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table save_characters (
  save_id text not null references player_saves(id) on delete cascade,
  character_id text not null references characters(id) on delete restrict,
  level int not null default 1 check (level > 0),
  xp bigint not null default 0 check (xp >= 0),
  current_hp int not null check (current_hp >= 0),
  current_stamina int not null default 0 check (current_stamina >= 0),
  current_island_id text references islands(id) on delete set null,
  current_location_id text references locations(id) on delete set null,
  status text not null default 'available' check (status in ('available','injured','captured','missing','dead')),
  primary key (save_id, character_id)
);

create table crew_members (
  save_id text not null references player_saves(id) on delete cascade,
  character_id text not null references characters(id) on delete restrict,
  joined_at_island_id text not null references islands(id) on delete restrict,
  loyalty int not null default 50 check (loyalty between 0 and 100),
  morale int not null default 50 check (morale between 0 and 100),
  party_slot int check (party_slot between 1 and 8),
  ship_bonus jsonb not null default '{}',
  personal_quest_id text references quests(id) on delete set null,
  primary key (save_id, character_id),
  unique (save_id, party_slot)
);

create table save_ships (
  id text primary key,
  save_id text not null references player_saves(id) on delete cascade,
  ship_template_id text not null references ship_templates(id) on delete restrict,
  name text not null,
  hull int not null check (hull >= 0),
  docked_island_id text references islands(id) on delete set null,
  is_active boolean not null default true
);

create unique index save_ships_one_active_ship
  on save_ships (save_id)
  where is_active;

create table save_ship_upgrades (
  save_ship_id text not null references save_ships(id) on delete cascade,
  ship_upgrade_id text not null references ship_upgrades(id) on delete restrict,
  installed_at timestamptz not null default now(),
  primary key (save_ship_id, ship_upgrade_id)
);

create table island_controls (
  save_id text not null references player_saves(id) on delete cascade,
  island_id text not null references islands(id) on delete restrict,
  controller_faction_id text not null references factions(id) on delete restrict,
  state text not null check (state in ('neutral','allied','contested','pirate_held','navy_held','liberated')),
  reputation int not null default 0 check (reputation between -100 and 100),
  tax_rate double precision not null default 0 check (tax_rate between 0 and 1),
  patrol_level int not null default 0 check (patrol_level >= 0),
  resource_bonus double precision not null default 0 check (resource_bonus >= 0),
  last_changed_by_quest_id text references quests(id) on delete set null,
  primary key (save_id, island_id)
);

create table item_instances (
  id text primary key,
  save_id text not null references player_saves(id) on delete cascade,
  item_id text not null references items(id) on delete restrict,
  owner_character_id text references characters(id) on delete set null,
  quantity int not null default 1 check (quantity > 0),
  durability int check (durability >= 0),
  storage_kind text not null default 'inventory' check (storage_kind in ('inventory','ship_cargo','equipped','stored')),
  equipped_slot text check (equipped_slot in ('weapon','head','body','legs','feet','accessory')),
  fused_item_instance_id text references item_instances(id) on delete set null,
  bonus_effects jsonb not null default '[]',
  effect_schema_version int not null default 1 check (effect_schema_version > 0),
  check (storage_kind <> 'equipped' or equipped_slot is not null)
);

create table quest_states (
  save_id text not null references player_saves(id) on delete cascade,
  quest_id text not null references quests(id) on delete restrict,
  state text not null check (state in ('locked','available','active','completed','failed')),
  started_at timestamptz,
  completed_at timestamptz,
  primary key (save_id, quest_id)
);

create table quest_objective_states (
  save_id text not null references player_saves(id) on delete cascade,
  objective_id text not null references quest_objectives(id) on delete restrict,
  progress_quantity int not null default 0 check (progress_quantity >= 0),
  is_complete boolean not null default false,
  primary key (save_id, objective_id)
);

create table placed_builds (
  id text primary key,
  save_id text not null references player_saves(id) on delete cascade,
  build_piece_id text not null references build_pieces(id) on delete restrict,
  blueprint_id text references build_blueprints(id) on delete set null,
  device_id text references devices(id) on delete set null,
  island_id text not null references islands(id) on delete restrict,
  x double precision not null,
  y double precision not null,
  z double precision not null,
  rotation_y double precision not null default 0,
  health int not null default 100 check (health >= 0)
);

create table world_flags (
  save_id text not null references player_saves(id) on delete cascade,
  flag_key text not null,
  flag_value jsonb not null default 'true',
  updated_at timestamptz not null default now(),
  primary key (save_id, flag_key)
);

create table save_navigation_state (
  save_id text primary key references player_saves(id) on delete cascade,
  navigation_tool_id text references navigation_tools(id) on delete set null,
  recorded_island_id text references islands(id) on delete set null,
  set_at timestamptz,
  needle_targets jsonb not null default '[]'
);

create table combat_sessions (
  id text primary key,
  save_id text not null references player_saves(id) on delete cascade,
  encounter_id text not null references encounters(id) on delete restrict,
  state text not null default 'active' check (state in ('active','won','lost','fled')),
  round_number int not null default 1 check (round_number > 0),
  started_at timestamptz not null default now(),
  ended_at timestamptz
);

create table combat_units (
  id text primary key,
  combat_session_id text not null references combat_sessions(id) on delete cascade,
  character_id text not null references characters(id) on delete restrict,
  team text not null check (team in ('player','enemy','ally','neutral')),
  layer text not null default 'surface' check (layer in ('surface','sky','depths','undersea','interior')),
  x double precision not null default 0,
  y double precision not null default 0,
  z double precision not null default 0,
  initiative int not null default 0,
  max_hp_snapshot int not null check (max_hp_snapshot > 0),
  current_hp int not null check (current_hp >= 0),
  max_stamina_snapshot int not null check (max_stamina_snapshot >= 0),
  current_stamina int not null check (current_stamina >= 0),
  action_available boolean not null default true,
  bonus_action_available boolean not null default true,
  reaction_available boolean not null default true,
  concentration_ability_id text references abilities(id) on delete set null,
  check (current_hp <= max_hp_snapshot),
  check (current_stamina <= max_stamina_snapshot)
);

create table combat_unit_conditions (
  combat_unit_id text not null references combat_units(id) on delete cascade,
  condition_id text not null references conditions(id) on delete restrict,
  rounds_remaining int check (rounds_remaining >= 0),
  source_ability_id text references abilities(id) on delete set null,
  primary key (combat_unit_id, condition_id)
);

create table combat_surfaces (
  id text primary key,
  combat_session_id text not null references combat_sessions(id) on delete cascade,
  surface_id text not null references surfaces(id) on delete restrict,
  x double precision not null default 0,
  y double precision not null default 0,
  z double precision not null default 0,
  radius_meters double precision not null default 1 check (radius_meters > 0),
  rounds_remaining int check (rounds_remaining >= 0)
);

create table combat_action_log (
  id text primary key,
  combat_session_id text not null references combat_sessions(id) on delete cascade,
  actor_unit_id text references combat_units(id) on delete set null,
  action_kind text not null,
  ability_id text references abilities(id) on delete set null,
  target_unit_id text references combat_units(id) on delete set null,
  result jsonb not null default '{}',
  created_at timestamptz not null default now()
);

-- INDEXES FOR MVP QUERIES

create index idx_islands_region on islands(region_id);
create index idx_locations_island_kind on locations(island_id, kind);
create index idx_sea_routes_from on sea_routes(from_island_id);
create index idx_sea_routes_to on sea_routes(to_island_id);
create index idx_characters_faction on characters(faction_id);
create index idx_characters_home_island on characters(home_island_id);
create index idx_encounters_island_location on encounters(island_id, location_id);
create index idx_quests_island on quests(island_id);
create index idx_item_instances_save_item on item_instances(save_id, item_id);
create index idx_item_instances_owner on item_instances(owner_character_id);
create index idx_quest_states_save_state on quest_states(save_id, state);
create index idx_island_controls_save_state on island_controls(save_id, state);
create index idx_save_characters_save_status on save_characters(save_id, status);
create index idx_combat_units_session_team on combat_units(combat_session_id, team);
create index idx_bounty_records_status_amount on bounty_records(status, amount desc);

-- VIEWS

create view v_save_party as
select
  cm.save_id,
  cm.party_slot,
  cm.character_id,
  c.name,
  c.role,
  sc.level,
  sc.current_hp,
  sc.current_stamina,
  sc.status
from crew_members cm
join characters c on c.id = cm.character_id
join save_characters sc on sc.save_id = cm.save_id and sc.character_id = cm.character_id
where cm.party_slot is not null;

create view v_island_control_summary as
select
  ic.save_id,
  ic.island_id,
  i.name as island_name,
  ic.controller_faction_id,
  f.name as controller_name,
  ic.state,
  ic.reputation,
  ic.patrol_level
from island_controls ic
join islands i on i.id = ic.island_id
join factions f on f.id = ic.controller_faction_id;

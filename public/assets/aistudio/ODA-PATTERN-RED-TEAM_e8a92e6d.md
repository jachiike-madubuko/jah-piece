# Oda Pattern Red Team

Goal: check story layer against Oda arc structure. Keep game flexibility. Fix pattern gaps.

## Research pattern

- Arc boundary: crew lands on island. Crew leaves island. Arc ends.
- Saga boundary: shared goal or enemy across islands.
- Island rhythm: arrive, explore, meet core cast, learn oppression, bond, villain targets crew or friend, crew splits, first loss, regroup, parallel fights, captain fight, liberation, feast, world reaction, departure.
- Emotional core: island wound, ally dream, villain ideology, false history or unjust system.
- Long game: ending fixed in broad shape. Arcs weave toward ending. Blank spaces stay open for later payoff.
- World moves offscreen: factions react, rivals move, bounty posters update, old allies return.

## Red team verdict

Current story layer has right skeleton. It misses Oda-specific organs.

Skeleton kept:

- Saga, arc, beat, questline.
- Island outcomes.
- Relationships and recruitment.
- Rival crews and Navy pressure.
- Poneglyph route gates.
- Bounty, skill, ship gates.

Gaps found:

### 1. Arc boundary too loose

Current arcs have sort order. They lack hard landing and departure boundaries.

Fix: arc starts on landing. Arc ends on departure. Saga carries goal, enemy, destination, and theme.

### 2. Beat list misses Oda phases

Current beats cover arrival, bond, pressure, choice, test, outcome, departure.

Missing phases:

- explore local rules
- meet oppressed core cast
- villain targets crew or friend
- crew split
- first loss
- flashback or wound reveal
- regroup
- parallel role fights
- captain fight
- feast
- bounty and world reaction

Fix: add `arc_phases` with Oda phase kinds. Beats attach to phases.

### 3. Villain model too thin

Current rival and Navy systems track pressure. They do not model arc villain structure.

Oda arc villain needs:

- captain-tier antagonist
- officer-tier antagonists
- ideology
- system of oppression
- territory or institution
- matched fights against crew roles

Fix: add `arc_antagonists` and `arc_fight_matchups`.

### 4. Recruitment too meter-driven

Current recruitment uses trust and respect. Oda recruitment turns on wound, dream, and choice.

Recruit pattern:

- meet recruit in trouble
- learn wound or dream
- recruit travels unofficially or resists joining
- villain or system blocks dream
- crew proves freedom through action
- recruit chooses crew

Fix: add wounds, dream threads, and save recruitment states. Bond meter supports choice. Bond meter does not replace choice.

### 5. Crew split missing

Oda arcs split crew into groups. Each group learns one part of island truth. Each group fights matched enemy.

Fix: add crew split groups and members. Split groups gate beats, fights, and clues.

### 6. First loss missing

Oda climax often needs setback before win. Crew loses, learns rule, regroups, returns with new understanding or power.

Fix: add first-loss phase. First loss can unlock weakness clue, ally help, training beat, or new tactic.

### 7. Flashback and wound missing

Island emotion comes from backstory. Ally wound explains stakes. Villain history explains system.

Fix: add character wounds and dream threads. Flashback beat resolves wound or reveals villain rule.

### 8. Feast and world reaction missing

Oda arc ending includes release: feast, party, poster update, faction reaction, old ally movement.

Fix: add feast phase and world reaction events. Bounty changes after public outcome, not only after battle.

### 9. Occupation path fights theme

Current outcomes include occupy and tribute. Those paths can exist. They clash with freedom theme as heroic default.

Fix: keep occupy and tribute as dark branches. Dark branches raise fear, Navy pressure, recruit refusal, and future rebellion risk. Liberation and alliance stay core heroic paths.

### 10. Failure arcs missing

Some arcs end in rescue, escape, defeat, or ambiguous survival. Current outcomes lean win-state.

Fix: add arc resolution kinds: liberation, rescue, escape, defeat, ambiguous, training. Failure can unlock training, ally rescue, bounty spike, or route detour.

### 11. Foreshadowing needs storage

Oda pattern uses planted clues, blank spaces, cover-side world movement, and later payoff.

Fix: add foreshadow threads and offscreen events. Thread status stays open, paid, or abandoned. Payoff arc can stay null until content locks it.

## Revised Oda arc loop

1. Land.
2. Explore island rules.
3. Meet core cast.
4. Learn wound and oppression.
5. Bond through food, help, humor, or shared risk.
6. Villain targets crew or friend.
7. Crew splits.
8. First loss or setback.
9. Flashback reveals wound, dream, or villain rule.
10. Regroup with new truth.
11. Parallel role fights.
12. Captain fight.
13. Liberation, rescue, escape, or defeat.
14. Feast or quiet release.
15. Bounty, faction, rival, and world reaction.
16. Depart with crew, clue, power, ship change, or scar.

## Schema patch

New file: `schema-story-oda-additions.sql`.

Adds:

- saga goal, enemy, destination, theme fields
- arc resolution, wound, ideology, landing and departure fields
- arc phases
- arc antagonists
- arc fight matchups
- crew split groups and members
- character wounds
- dream threads
- foreshadow threads
- world reaction events
- offscreen events
- save recruitment states

## Acceptance checks

- Arc cannot complete before departure beat.
- Major arc has antagonist captain and officers.
- Major arc has crew split or explicit no-split reason.
- Major arc has wound reveal before climax.
- First loss unlocks new tactic, clue, ally, or power.
- Recruitment requires wound resolution plus bond threshold.
- Arc ending writes feast or quiet release, bounty reaction, faction reaction.
- Dark outcome raises fear and future pressure.
- Failure outcome can unlock training or detour route.

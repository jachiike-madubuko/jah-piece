# Structural Impact Log

**Track:** C2-1 ([#19](https://github.com/jachiike-madubuko/jah-piece/issues/19))  
**Rule:** Every arc addition or gating decision adds at least one row, even if the change is “none”. Mirror major rows into `docs/product/specs/story-arc-integration.md` §6 when the living doc is refreshed.

Focus columns: world map, systems, save schema, `modeTransition` / C1-1, boss / escape handoffs.

| Date | Arc or decision | World map | Systems | Save schema | Mode transitions | Boss / escape | Follow-up |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 2026-12-27 | Jah drops campaign / free-roam split | One open world; no mode-split regions | Title screen stays Set Sail + Arena + Continue; progress via level, ship, story missions | No `playMode`; one voyage save | No voyage-kind transition reasons | Unchanged | PR #24 closed; #19 rewritten; living doc in PR #23 |
| 2026-12-28 | Researcher recommendations for #19 Q1–Q3; tracking artifacts created | Propose East Blue canon spine; Suncrest as side-story space | Saga I demotion + gate numbers proposed | No schema change yet | RD explore/OW/boss/sail without new AppPhase | Morgan C1-5; Escape optional/light | Initial docs in PR #26 |
| 2026-12-28 | Jah decisions on Q1–Q5; first slice = RD + Orange Town | **Remap:** Foosha + Shells Town → `windward-cay` zones; Orange Town → `coralhaven-atoll`; no new island ids | Found-boat system (no early fixed ship name) → Merry → Sunny; Saga I unlocks after matching canon; beat copy uses **Jahffy**; level 12–14 / 32–38 marked **TENTATIVE PLACEHOLDER** | Combined arc flags; side-story unlock flags; found-boat state; dual-layer Windward canon vs Taxman's Tide | Combined slice modes: found-boat sail, OW, TB, two C1-5 bosses | Morgan Escape off; Buggy Escape off (scripted chase OK); Buggy Bara Bara cut-immunity + parts | Spec `romance-dawn-orange-town.md`; update PR #26 |

---

## How to add a row

1. Fill every column. Write `none` rather than leave blank.
2. Link the arc spec and child issue in Follow-up.
3. If the change invents a gate type, ship class, or save field, call that out in Systems and Save schema.
4. If boss entry/exit or Escape after victory changes, cite C1-5 / C1-1 sections in the arc spec.

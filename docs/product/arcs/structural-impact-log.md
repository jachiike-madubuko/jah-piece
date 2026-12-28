# Structural Impact Log

**Track:** C2-1 ([#19](https://github.com/jachiike-madubuko/jah-piece/issues/19))  
**Rule:** Every arc addition or gating decision adds at least one row, even if the change is “none”. Mirror major rows into `docs/product/specs/story-arc-integration.md` §6 when the living doc is refreshed.

Focus columns: world map, systems, save schema, `modeTransition` / C1-1, boss / escape handoffs.

| Date | Arc or decision | World map | Systems | Save schema | Mode transitions | Boss / escape | Follow-up |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 2026-12-27 | Jah drops campaign / free-roam split | One open world; no mode-split regions | Title screen stays Set Sail + Arena + Continue; progress via level, ship, story missions | No `playMode`; one voyage save | No voyage-kind transition reasons | Unchanged | PR #24 closed; #19 rewritten; living doc in PR #23 |
| 2026-12-28 | Researcher recommendations for #19 Q1–Q3; tracking artifacts created | Propose East Blue canon islands as main spine; Suncrest islands remain as side-story space | Recommend demoting Saga I to side stories; Reverse Mountain + New World gate numbers proposed | No schema change yet; Romance Dawn will need new saga/arc/beat ids + migration plan | Romance Dawn must enter OW combat, TB optional, boss overlay, sail, without new AppPhase | Morgan as first Marine boss under C1-5; Escape optional/light for Shells Town | This docs PR; first arc spec `romance-dawn.md` |
| 2026-12-28 | Romance Dawn spec (proposed first build) | Add Foosha / departure cove, Alvida islet, Shells Town Marine base (can remap or sit beside Windward Cay) | Tutorial for solo captain → first recruit (Zoro); Gomu already on Capt Jahffy | New saga or East Blue saga id; `arc-romance-dawn`; beat states; flags for Zoro recruit; migrate or parallel-run Saga I saves | Beats launch explore → OW skirmish → boss overlay → feast → sail via existing coordinator | Alvida = mid-boss/skirmish; Morgan = C1-5 boss (Marrow Bulwark-adjacent tyranny); post-Morgan Escape off by default (Marines celebrate) | Child issue TBD; prompt TBD |

---

## How to add a row

1. Fill every column. Write `none` rather than leave blank.
2. Link the arc spec and child issue in Follow-up.
3. If the change invents a gate type, ship class, or save field, call that out in Systems and Save schema.
4. If boss entry/exit or Escape after victory changes, cite C1-5 / C1-1 sections in the arc spec.

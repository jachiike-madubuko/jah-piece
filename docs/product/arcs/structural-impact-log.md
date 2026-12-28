# Structural Impact Log

**Track:** C2-1 ([#19](https://github.com/jachiike-madubuko/jah-piece/issues/19))  
**Rule:** Every arc addition or gating decision adds at least one row, even if the change is “none”. Mirror major rows into `docs/product/specs/story-arc-integration.md` §6 when the living doc is refreshed.

Focus columns: world map, systems, save schema, `modeTransition` / C1-1, boss / escape handoffs.

| Date | Arc or decision | World map | Systems | Save schema | Mode transitions | Boss / escape | Follow-up |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 2026-12-27 | Jah drops campaign / free-roam split | One open world; no mode-split regions | Title screen stays Set Sail + Arena + Continue; progress via level, ship, story missions | No `playMode`; one voyage save | No voyage-kind transition reasons | Unchanged | PR #24 closed; #19 rewritten; living doc in PR #23 |
| 2026-12-28 | Researcher recommendations for #19 Q1–Q3; tracking artifacts created | Propose East Blue canon spine; Suncrest as side-story space | Saga I demotion + gate numbers proposed | No schema change yet | RD explore/OW/boss/sail without new AppPhase | Morgan C1-5; Escape optional/light | Initial docs in PR #26 |
| 2026-12-28 | Jah decisions on Q1–Q5; first slice = RD + Orange Town | **Remap:** Foosha + Shells Town → `windward-cay`; Orange Town → `coralhaven-atoll` | Found boats → Merry → Sunny; Saga I unlocks; Jahffy; level bands TENTATIVE | Combined flags; found-boat state; dual-layer Windward | Found-boat sail, OW, TB, two C1-5 bosses | Morgan/Buggy Escape off; Buggy cut-immunity | Spec `romance-dawn-orange-town.md`; PR #26 |
| 2026-12-28 | §9.5 closed (Jah + PM) | none | Spend-only found-boat fittings (Jah); Nami full join at OT (Jah); Arlong Park = personal arc; one arc id `arc-romance-dawn-orange-town` with `p-rd-`/`p-ot-` (PM) | Recruitment complete for Nami at OT; no Merry bank fields | OW↔TB must carry `BuggyChopChopRuntime` | Buggy parts/HP/bind/reassembly timers as own boss-overlay fields (PM) | Final edit PR #26 |
| 2026-12-28 | East Blue arc specs SV→LT + PW research | **Remap:** Syrup → `saltspire-outpost`; Baratie = floating `venue-baratie` (no island id) + `cinderwake-reef` naval theater; Arlong → `coralhaven-atoll` dual-layer; Loguetown → `bastion-shoal`; sea `route-east-blue-rm` | New arc ids `arc-syrup-village`, `arc-baratie`, `arc-arlong-park`, `arc-loguetown`; phase/beat prefixes `p-sv`/`beat-sv`, `p-ba`/`beat-ba`, `p-ap`/`beat-ap`, `p-lt`/`beat-lt`; recruits `rec-usopp`, `rec-sanji`; vessel ladder `activeVesselKind` (`found_boat` \| `going_merry` \| `temp_boat`); boss runtimes `KuroShakushiRuntime`, `KriegArmadaRuntime`, `MihawkScriptedLossRuntime`, `ArlongFishmanRuntime`, `SmokerLogiaEscapeRuntime`; flags `vessel_going_merry_owned`, `ba_nami_absconded`, `nami_wound_resolved`, `east_blue_finale_complete`, `rm_story_gate_satisfied` | Extend `StorySaveState` / story.json with above ids/flags; no `playMode`; Merry clean grant (no found-boat bank) | Naval↔OW for Krieg; scripted-loss & escape overlays still via C1-1 `modeTransition` (no new AppPhase); C1-3 swap gates on AP lieutenants | Kuro/Krieg/Arlong C1-5 Escape off; Mihawk scripted loss (no kill); Smoker escape success (kill disabled); Buggy rematch may reuse chop-chop | Specs + research PR; child issues TBD; AI Studio prompts later |
| 2026-12-28 | Jah accepts EB defaults + NotebookLM PW revision | Confirms Coralhaven AP dual-layer + `venue-baratie` (no new ids) | Level ladder shape decided (RD 1–6 / OT 5–8 / SV 7–10 / Baratie 9–12 / AP+LT 11–14 / RM soft 12–14 TENTATIVE numbers); Mihawk pure scripted loss; `beat-lt-rm-teaser` closed | none | none new | Research: TE vs main objectives; PW3 subtitle claims downgraded; Smoker PW3-kill vs escape explained | PR #32 edit |

### New ids / fields asked (East Blue SV→LT)

| Kind | Ids / fields | Notes |
| --- | --- | --- |
| Arc ids | `arc-syrup-village`, `arc-baratie`, `arc-arlong-park`, `arc-loguetown` | One arc row each (unlike RD+OT combined slice) |
| Phase / beat prefixes | `p-sv-*` / `beat-sv-*`; `p-ba-*` / `beat-ba-*`; `p-ap-*` / `beat-ap-*`; `p-lt-*` / `beat-lt-*` | Follow RD/OT namespace style |
| Recruitment | `rec-usopp`, `rec-sanji` | Do not remap Orrin→Usopp or Tomas→Sanji |
| Vessel | `activeVesselKind`, `vessel_going_merry_owned`, `temp_boat` while Merry stolen, `merry_recovered_ap` | Found-boat fittings stay spend-only |
| Venue / route | `venue-baratie` (non-island POI), `route-east-blue-rm` | **No new island ids** |
| Boss runtimes | `KuroShakushiRuntime`, `KriegArmadaRuntime`, `MihawkScriptedLossRuntime`, `ArlongFishmanRuntime`, `SmokerLogiaEscapeRuntime` | Attach to C1-5 `BossEncounterRuntime` / special overlays; OW↔TB round-trip where handoff allowed |
| Saga I unlocks | Ashes after Syrup; Shatter after Loguetown | Taxman's already after RD+OT |
| Island dual-layers | Saltspire (Syrup vs Ashes); Coralhaven (OT vs Arlong); Bastion (Loguetown vs Shatter) | Same persistence ids |

---

## How to add a row

1. Fill every column. Write `none` rather than leave blank.
2. Link the arc spec and child issue in Follow-up.
3. If the change invents a gate type, ship class, or save field, call that out in Systems and Save schema.
4. If boss entry/exit or Escape after victory changes, cite C1-5 / C1-1 sections in the arc spec.

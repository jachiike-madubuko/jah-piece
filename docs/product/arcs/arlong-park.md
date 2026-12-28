# Arc Spec: Arlong Park (East Blue) — Nami’s Arc

**Track:** C2-1 ([#19](https://github.com/jachiike-madubuko/jah-piece/issues/19))  
**Status:** spec  
**Child issue:** TBD (PM opens after this docs pass)  
**AI Studio prompt:** `docs/product/prompts/arlong-park-aistudio.md` (not written in this pass)  
**Checklist basis:** `docs/product/arcs/checklist-template.md`  
**Contracts:** `mode-transition-contract.md` (C1-1), `boss-encounter-mode.md` (C1-5), `crew-swap-control.md` (C1-3), `crew-class-fighting-styles.md` (C1-2)  
**Depends on:** `baratie.md` (Sanji joined; Nami absconded with Merry)  
**Research:** `docs/product/arcs/research/pirate-warriors-arc-adaptation.md` (PW3 Ch.1 EP 4 **Arlong Park**; PW1 Ep.3 “The Monster from the Grand Line”)  
**Decided:** Beat copy captain = **Jahffy**. **Nami already fully joined at Orange Town.** This arc is her **backstory / plea / liberation**, not her join. Crew-split duel climax maps to **C1-3 swap + C1-5 boss**.

### Decisions (Dec 28, 2026) — Jah

- Level band: **11–14 TENTATIVE**.
- Island remap: **`coralhaven-atoll` dual-layer** after Orange Town (**not** Cinderwake). Cinderwake stays Baratie naval theater.
- Contrast with PW3: PW may “officially” join Nami here and delay her Free Log playability until Alabasta; jah-piece keeps OT full join + AP personal arc.

---

## 1. Canon summary

| Part | Saga | Chapters | Episodes (optional) | Fandom |
| --- | --- | --- | --- | --- |
| Arlong Park | East Blue | **69–95** | 31–44 | [Arlong Park Arc](https://onepiece.fandom.com/wiki/Arlong_Park_Arc) |

Ranges verified 2026-12-28 against [Story Arcs](https://onepiece.fandom.com/wiki/Story_Arcs).

**Summary (canon-close, Jahffy as captain):** The crew tracks Nami to **Cocoyashi Village** and **Arlong Park**. Nami has been mapping for Arlong under a blood bargain to buy back her village. Backstory: Bellemere, Nojiko, Genzo; Arlong’s conquest; Nezumi’s Marine corruption. Crew splits across Hatchan / Kuroobi / Chew while Jahffy is sealed, then freed. Nami’s breakdown (“Help me”) is the plea. Climax: party storming Arlong Park; Jahffy vs Arlong. Aftermath: village feast; Nami’s wound acknowledged as crew bond deepen (recruit already complete); first major bounty seed; Merry recovered. Textbook Oda-pattern arc.

---

## 2. Island remap (no new island ids)

Prefer dual-layering an existing island after Orange Town, matching Windward’s RD/side-story layering.

| Canon place | Existing island id | Zones | Notes |
| --- | --- | --- | --- |
| Cocoyashi Village | `coralhaven-atoll` | `ch-kettle-grove`, `ch-bazaar-ring` | Dual-layer after OT: village under fish-man tax, not Buggy’s circus. |
| Arlong Park complex | `coralhaven-atoll` | `ch-drydock-basin`, `ch-sun-pier` | Remap pier/drydock as Arlong’s tower/pool arena. |
| Gyoncorde / beach approaches | Coralhaven coastal | harbor edge | Hatchan water fights. |

**Presentation rule:** After OT complete, Coralhaven can show either “rebuilt Orange Town memory” free-roam dressing or Arlong tyranny dressing based on `arc-arlong-park` active flags. Flags must not clobber OT completion.

**Decided (Jah):** Coralhaven dual-layer. Cinderwake alternative closed.

---

## 3. Ship state

1. Enter with temp craft / pursuit boats if Merry still flagged stolen.
2. On locating Nami / Arlong docks, **recover Going Merry** (`beat-ap-merry-recovered`).
3. Merry fittings remain whatever they were post-Syrup (still no found-boat bank).
4. Depart on Merry with full East Blue party.

---

## 4. Deliberate deviations

| Topic | Canon | Game choice | Why |
| --- | --- | --- | --- |
| Nami “official join” | Often read at AP end | **Already joined at OT**; AP = personal arc | Jah locked |
| Geography | Cocoyashi / Arlong Park | `coralhaven-atoll` dual-layer | No new island ids |
| Nezumi | Full corruption beat | Compressed HYBRID | Budget |
| Momoo | Sea cow fight | Optional PLAYABLE mid | Flavor |
| PW3 Sanji/Zoro forced TEs | Character-select gates | C1-3 swap prompts + role duel tags | Fit our control model |
| Escape after Arlong | Village party | Escape **off** | Liberation tone |

---

## 5. Beat list (Oda-pattern → game)

| # | Oda-pattern slot | Canon beat | Game beat | Tag | Why | Locale | Modes | Combat |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | Arrival + mystery | Track Nami; enter Cocoyashi | `beat-ap-landfall` — fish-man tax signs; Genzo tension | PLAYABLE | Investigation | `ch-kettle-grove` | exploration | |
| 2 | Local tyrant reveal | Arlong Park tour / Nami as “member” | `beat-ap-arlong-reveal` — maps room; Nami cold shoulder | HYBRID | Reveal without join framing | pier / drydock | story + explore | |
| 3 | Crew split / setbacks | Crew captured / Momoo / first losses | `beat-ap-first-loss` — Hatchan skirmish; Jahffy locked in room | PLAYABLE | Setback | park | OW | mid |
| 4 | Backstory + plea | Bellemere; Nojiko; tattoo; “Help me” | `beat-ap-nami-plea` — flashback + present plea | CUTSCENE | Emotional core; do not skip | grove / beach | story / flashback | |
| 5 | Crew split / setbacks | Parallel lieutenants | `beat-ap-chew` — Usopp/Sanji ranged-kitchen pressure | PLAYABLE | Force swap (C1-3) | roofs / water | OW/TB | lt |
| 6 | Crew split / setbacks | Kuroobi | `beat-ap-kuroobi` — Sanji fish-man karate duel | PLAYABLE | Role duel | underwater/arena puddle | OW/TB | lt |
| 7 | Crew split / setbacks | Hatchan | `beat-ap-hatchan` — Zoro six-sword octopus duel | PLAYABLE | PW3 Hatchan-twice lesson → one solid duel + optional rematch wave | canals | OW/TB | lt |
| 8 | Crew split / setbacks | Nezumi raid | `beat-ap-nezumi` — Marine theft of Nami’s money | HYBRID | Short chase / QTE; sets rage | village | story ± OW | |
| 9 | Duel climax | Jahffy vs Arlong | `beat-ap-arlong-boss` — C1-5; Nami map assist / crew swap adds | PLAYABLE | Full boss; party pressure mastery optional | Arlong Park arena | boss overlay | Escape off |
| 10 | Party + departure | Feast; bond deepen; bounty seed; sail | `beat-ap-feast-depart` — Nami wound resolved flag; Merry recovered; leave Coralhaven | PLAYABLE | Liberation feast | grove → sea | story → sailing | |

### 5.2 Story data ids

**Arc id:** `arc-arlong-park`  
Phases: `p-ap-01` …  
Beats: `beat-ap-*`  
Do **not** complete `rec-nami` here (already complete at OT). Use `flag: nami_wound_resolved` / relationship deltas instead.

---

## 6. Gates

| Gate | Type | Soft/hard | Values | Notes |
| --- | --- | --- | --- | --- |
| Enter AP spine | story | hard | `ba_nami_absconded` + Baratie complete (or equivalent) | |
| Merry recovery | story | hard beat | Clears temp vessel | |
| Depart East Blue north | soft level | band 11–14 | Prep Loguetown | |

Suggested band: **levels 11–14** (TENTATIVE, Jah).

---

## 7. Crew / recruit

| Character | Role | When | Notes |
| --- | --- | --- | --- |
| Nami | navigator (already recruited) | plea / liberation | **Not** a join beat |
| Nojiko, Genzo, Bellemere (flashback) | NPCs | | |
| Arlong, Hatchan, Kuroobi, Chew, Nezumi | antagonists | | |
| Johnny / Yosaku | optional allies | | |

Active party for climax: Jahffy, Zoro, Nami, Usopp, Sanji (C1-3 Active Squad 4 + bench).

---

## 8. Bosses (C1-5)

### 8.1 Hatchan / Kuroobi / Chew — lieutenant gauntlet

- Each tagged for preferred crewmate (Zoro / Sanji / Usopp|Sanji).
- Mid-bosses; full C1-5 optional only if feel thin.
- PW3 lesson: make the right character’s duel **playable**, not cutscene-only.

### 8.2 Arlong — full C1-5

**Gimmick:** Fish-man strength; Kiribachi saw waves; nose-sword thrust; shattered floor → water hazard; Nami chart assist exposes weak windows.

| Rule | Spec |
| --- | --- |
| Entry | story; auto-lock |
| Archetype lean | Vane Titan scale + aquatic hazards |
| Phases | 1: room tyranny + mooks → 2: Kiribachi cones/waves (aerial clear) → 3: berserk; map table break; Nami assist bind |
| Arena | Arlong Park hall → broken pool |
| Crew swap | Encouraged; KO of active fighter swaps per C1-3; optional mastery: no Straw Hat KO (PW diary echo) |
| Ultimate | Player Ult on phase 3 expose |
| Flee | false |
| Escape | Off |

#### 8.2.1 `ArlongFishmanRuntime`

```ts
interface ArlongFishmanRuntime {
  kind: 'fishman_park';
  waterHazardDepth: number;
  kiribachiHeat: number;
  noseSwordUnbreakable: true;
  namiAssistBoundPartIds: string[]; // cartography pins / bind zones
  namiAssistRemainingSec: number;
  namiAssistRemainingTurns: number;
  villageMasteryNoAllyKo: boolean;
}
```

Handoff: preserve on OW↔TB; sec↔turns via 4.0 converter.

---

## 9. Controls / modes

| Segment | Modes |
| --- | --- |
| Cocoyashi investigate | exploration / story |
| Lieutenant gauntlet | OW/TB + C1-3 swap prompts |
| Nami plea | story / flashback |
| Arlong | boss overlay |
| Feast / depart | exploration → Merry sailing |

---

## 10. Reuse

| Asset | Reuse |
| --- | --- |
| `coralhaven-atoll` | High — dual-layer after OT |
| C1-3 swap | Critical for split duels |
| C1-5 telegraphs | Arlong waves |
| OT Nami recruit state | Already true; deepen relationship only |

---

## 11. Edge cases

1. Arrive without Baratie abscond flag: soft tip to Baratie; AP markers locked.
2. Nami KO during climax: auto-bench; plea flags still require `beat-ap-nami-plea` completion before boss.
3. Under-level attempt: allowed; fish-man lieutenants brutal.
4. Save mid-boss: clear exclusive blobs.
5. Dual-layer Coralhaven: OT complete + AP active + free-roam rebuilt town must not fight.
6. Player already sold/lost temp boat: story grants shore approach.

---

## 12. How the arc ends

1. Arlong defeated; Park falls; Cocoyashi free.
2. Nami wound resolved; crew bond feast (still already recruited).
3. Merry recovered; full party sails.
4. Flags: `arc-arlong-park` complete; `nami_wound_resolved`; bounty seed for Loguetown.
5. Next spine: **Loguetown**.

---

## 13. Mooks / lieutenants

| Id | Role |
| --- | --- |
| `mook-arlong-pirate` | Fish-man grunts |
| `lt-hatchan` | Zoro duel |
| `lt-kuroobi` | Sanji duel |
| `lt-chew` | Ranged pressure |
| `lt-nezumi` | Corrupt Marine HYBRID |
| `boss-arlong` | C1-5 |

---

## 14. Side-story unlocks

None new. Taxman's Tide already unlocked at OT; Ashes at Syrup. Shatter waits for Loguetown.

---

## 15. Rewards / levels (TENTATIVE)

- Band **11–14** (Jah, Dec 28, 2026).
- Navigator combat toys / climate tools upgrade.
- Relationship loyalty spike for Nami.
- First East Blue “wanted” poster beat seed.

---

## 16. State / data fields

| Field | Purpose |
| --- | --- |
| `arc-arlong-park`, `p-ap-*`, `beat-ap-*` | Story |
| `nami_wound_resolved` | Personal arc complete |
| `merry_recovered_ap` | Vessel restore |
| `ap_mastery_no_ally_ko` | Optional |
| `ArlongFishmanRuntime` | Boss overlay |

---

## 17. Phased implementation plan

1. Coralhaven dual-layer presentation (OT vs AP).
2. Landfall → reveal → first loss.
3. Nami plea flashback.
4. Lieutenant gauntlet with C1-3 gates.
5. Arlong C1-5 + runtime.
6. Feast, Merry recover, depart.
7. Prompt `arlong-park-aistudio.md`.

---

## 18. Google AI Studio prompt outline

Must include: `arc-arlong-park`; Jahffy; **Nami not a join**; plea beat mandatory; Hatchan/Kuroobi/Chew playable; Arlong C1-5 + runtime; C1-3 swap; Coralhaven dual-layer; Merry recover; Escape off.

---

## 19. Acceptance criteria

- [ ] AP plays on Coralhaven dual-layer; no new island id.
- [ ] Nami recruit state unchanged (already true); wound resolved flag sets.
- [ ] Split duels prompt correct crewmates.
- [ ] Arlong C1-5; runtime handoff safe.
- [ ] Merry recovered; feast → sail to Loguetown marker.
- [ ] One voyage save; title screen unchanged.

---

## 20. Sources

- https://onepiece.fandom.com/wiki/Arlong_Park_Arc
- https://onepiece.fandom.com/wiki/Story_Arcs
- https://onepiece.fandom.com/wiki/One_Piece:_Pirate_Warriors_3
- `docs/product/arcs/research/pirate-warriors-arc-adaptation.md`
- https://thelibraryofohara.com
- https://arlongpark.net

# Arc Spec: Syrup Village (East Blue)

**Track:** C2-1 ([#19](https://github.com/jachiike-madubuko/jah-piece/issues/19))  
**Status:** spec  
**Child issue:** TBD (PM opens after this docs pass)  
**AI Studio prompt:** `docs/product/prompts/syrup-village-aistudio.md` (not written in this pass)  
**Checklist basis:** `docs/product/arcs/checklist-template.md`  
**Contracts:** `mode-transition-contract.md` (C1-1), `boss-encounter-mode.md` (C1-5), `crew-swap-control.md` (C1-3), `crew-class-fighting-styles.md` (C1-2)  
**Depends on:** `romance-dawn-orange-town.md` complete (Jahffy + Zoro + Nami on found boats)  
**Research:** `docs/product/arcs/research/pirate-warriors-arc-adaptation.md` (PW3 Ch.1 EP 2 **Syrup Village**; guide/video subtitle “Captain Kuro of the Thousand Plans” **unverified** as official in-game title)  
**Decided:** Beat copy captain = **Jahffy**. Going Merry acquired here from **Kaya** (commissioned via butler **Merry**). Found-boat fittings do **not** bank into Merry.

### Decisions (Dec 28, 2026) — Jah

- Level band for this arc: **7–10 TENTATIVE** (ladder shape decided; numbers still placeholders).
- Other East Blue defaults that affect this file’s neighbors (Coralhaven AP, `venue-baratie`, Mihawk scripted loss, `beat-lt-rm-teaser`) are recorded in `story-arc-integration.md` §3.5 / `arc-tracker.md`.

---

## 1. Canon summary

| Part | Saga | Chapters | Episodes (optional) | Fandom |
| --- | --- | --- | --- | --- |
| Syrup Village | East Blue | **22–41** | 9–18 | [Syrup Village Arc](https://onepiece.fandom.com/wiki/Syrup_Village_Arc) |

Ranges verified 2026-12-28 against [Story Arcs](https://onepiece.fandom.com/wiki/Story_Arcs) and the per-arc page above.

**Summary (canon-close, Jahffy as captain):** Jahffy, Zoro, and Nami reach Syrup Village hunting a real ship. They meet Usopp (village liar, Yasopp’s son) and the Usopp Pirates (Tamanegi, Ninjin, Piiman). Kaya is the sick heir of the mansion; her butler “Klahadore” is Captain Kuro of the Black Cat Pirates in disguise. Kuro’s plan: inherit Kaya’s fortune, erase the village, retire. Jango hypnotizes, Nyaban Brothers (Buchu / Sham) open the beach fight, Kuro’s Shakushi claw assault is the climax. After victory, Kaya gifts the **Going Merry**, built for Usopp’s dream. Usopp joins as sniper. Completing this arc unlocks Saga I side story **Ashes of the Crimson Wake**.

---

## 2. Island remap (no new island ids)

| Canon place | Existing island id | Existing zone ids (primary) | Notes |
| --- | --- | --- | --- |
| Syrup Village harbor / approach | `saltspire-outpost` | `ss-frost-harbor` | Found-boat landfall; Usopp “pirate attack” gag. |
| Village streets / Usopp Pirates turf | `saltspire-outpost` | `ss-thermal-seam`, `ss-glacier-ridge` | Kids’ fort; liar tours; Kaya mansion approach. |
| Kaya’s mansion / butler wing | `saltspire-outpost` | `ss-sun-garrison` (interior presentation layer) | Klahadore reveal; night conspiracy. |
| Front beach / cliff path (Black Cat landing) | `saltspire-outpost` coastal play + harbor edge | `ss-frost-harbor` beach strip | Nyaban fight; Kuro duel arena. |

**Side-story dual layer:** After this arc, **Ashes of the Crimson Wake** continues on `saltspire-outpost` (+ `cinderwake-reef` as already authored). Canon Syrup flags and Ashes flags must not overwrite each other (same rule as Windward RD vs Taxman's Tide).

**Reuse note (~55%):** Ashes already has ambush, navigator charts wound, crew split, and Crimson Wake pressure. Syrup supplies the missing “village under a secret captain” spine; Ashes stays optional mastery / alternate wound after Syrup completes.

---

## 3. Ship progression (Merry unlock)

1. Arc starts on **found boats** (spend-only fittings still on the active found boat).
2. On `beat-sv-merry-gift`, grant vessel **`going-merry`** (first true named crew ship). Merry starts **clean**: no inherited found-boat fittings (Jah, §9.3).
3. Story/shipyard may grant starter Merry hull/sail packages separately; do not migrate found-boat upgrade rows.
4. If the active found boat was lost before landfall, story still grants Merry (edge case §11).
5. Reverse Mountain later still requires Merry + `upg-reinforced-hull` + `upg-storm-sails` (hard). Those upgrades become craftable/purchasable after Merry exists; not auto-granted here unless a story beat says so.

---

## 4. Deliberate deviations

| Topic | Canon | Game choice | Why |
| --- | --- | --- | --- |
| Protagonist name | Luffy | **Jahffy** | Locked |
| Geography ids | Syrup Village | Remap `saltspire-outpost` | No new island ids |
| Early ship → Merry | Merry gifted by Kaya | Same; fittings spend-only rule on prior boats | Locked ship ladder |
| Kuro “execution” backstory | Full fake-execution lore | Condensed story modal | Budget |
| PW3 Mihawk-style win framing | N/A here | Kuro is a normal winnable C1-5 | PW3 TE herd-Kuro-to-Usopp becomes HYBRID assist, not musou territory |
| Usopp join timing | After Merry gift / departure | Full recruit on `beat-sv-usopp-join` at feast/depart | Matches sniper role unlock |
| Nami | Temporary partner in some readings | Already **full crew** from OT | Locked |

---

## 5. Beat list (Oda-pattern → game)

Tag legend: **PLAYABLE** = player agency in OW/TB/sail/boss; **CUTSCENE** = authored playback / story modal with no combat agency; **HYBRID** = QTE, scripted in-engine fight, or guided objective with limited agency.

### 5.1 Syrup Village (ch. 22–41)

| # | Oda-pattern slot | Canon beat | Game beat | Tag | Why | Island remap | Modes (C1-1) | Combat |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | Arrival + mystery | Land; Usopp’s fake pirate alarm | `beat-sv-landfall` — found-boat docks; Usopp Pirates “ambush” gag | PLAYABLE | Teach village exploration + comedy combat optional | `ss-frost-harbor` | exploration | optional skirmish |
| 2 | Arrival + mystery | Meet Usopp; Yasopp link | `beat-sv-usopp-meet` — Jahffy recognizes Yasopp’s son | HYBRID | Dialogue + optional follow-Usopp tour | ridge / seam | story + exploration | |
| 3 | Local tyrant reveal | Klahadore / Kuro secret | `beat-sv-klahadore-wound` — mansion etiquette; Kaya bedridden; night eavesdrop | CUTSCENE / HYBRID | Reveal is story; player chooses sneak vs confront soft tip | `ss-sun-garrison` | story modal ± stealth explore | |
| 4 | Local tyrant reveal | Jango + Black Cat plan | `beat-sv-jango-reveal` — hypnosis demo on villagers / crew tip | PLAYABLE | Jango mid-encounter teaches CC hazard | harbor night | OW combat | mid-boss lite |
| 5 | Crew split / setbacks | Usopp alone; kids; beach prep | `beat-sv-usopp-plan` — build funnel barricades; assign crew posts (PW3 lesson) | PLAYABLE | PW3 barricade TE → OW defense objective | beach + ridge | exploration + OW | waves |
| 6 | Crew split / setbacks | Nyaban Brothers | `beat-sv-nyaban` — Buchu & Sham vs Zoro/Jahffy (swap encouraged) | PLAYABLE | Lieutenant pair before Kuro | beach | OW or TB | mid-boss pair |
| 7 | Backstory + plea | Usopp’s courage; Kaya letter / truth | `beat-sv-usopp-plea` — Usopp asks Jahffy to help save Kaya/village | CUTSCENE | Emotional lock before duel | mansion / beach | story modal | |
| 8 | Duel climax | Kuro Shakushi | `beat-sv-kuro-boss` — C1-5; Usopp assist window (herd/bind timing) | PLAYABLE | Full boss; PW herd-to-Usopp becomes assist telegraph | beach arena | boss overlay | Escape off |
| 9 | Party + departure | Merry gift; Usopp joins; feast | `beat-sv-merry-gift` — Kaya + butler Merry present Going Merry | CUTSCENE | Ship hard-gate source must be clear | drydock / harbor | story | |
| 10 | Party + departure | Set sail on Merry | `beat-sv-usopp-join` / `beat-sv-depart` — Usopp full recruit; sail on Merry; unlock Ashes | PLAYABLE | First Merry voyage tutorial | harbor → sea | exploration → sailing | |

### 5.2 Story data ids

**Arc id:** `arc-syrup-village`  
**Saga:** `saga-east-blue` when introduced.

| Segment | Phase ids | Beat ids | `order` |
| --- | --- | --- | --- |
| Syrup Village | `p-sv-01` … | `beat-sv-*` | contiguous after RD+OT |

Recruitment: `rec-usopp` completes on `beat-sv-usopp-join`. Do not remap `orrin-keel` or any existing sniper id to Usopp.

---

## 6. Gates in this arc

| Gate | Type | Soft/hard | Values | Notes |
| --- | --- | --- | --- | --- |
| Enter Syrup main beats | story | hard | `east_blue_slice_rd_ot_complete` (or RD+OT arc complete flag) | Under-level sail-to Saltspire allowed; story markers soft-tip |
| Found boat → Merry | ship + story | hard unlock | `beat-sv-merry-gift` | First named ship |
| Ashes of the Crimson Wake | story | hard unlock | Syrup arc complete | Same `saltspire-outpost` dual layer |
| Reverse Mountain (later) | level / ship / story | see living doc | Still locked; Merry now obtainable | Hull/sails still required later |

Suggested player band: **levels 7–10** (TENTATIVE, Jah). Kuro = third full East Blue C1-5 after Morgan/Buggy.

---

## 7. Crew / recruit

| Character | Role | When | Notes |
| --- | --- | --- | --- |
| Jahffy | captain | start | Beat copy “Jahffy” |
| Zoro | swordsman | already | Nyaban / Kuro assist |
| Nami | navigator | already | Charts; not the join beat |
| Usopp | sniper | `beat-sv-usopp-join` | New crew id; fightingStyle default sniper kit (C1-2) |
| Kaya, Merry (butler), Usopp Pirates kids | NPCs | | |
| Kuro / Jango / Nyaban | antagonists | | |

---

## 8. Bosses (C1-5)

### 8.1 Jango — mid-boss / hazard teacher

- Hypnosis cone telegraph; failed save = temporary control / slowed input.
- Not full three-phase C1-5 unless feel needs it.
- Flee allowed before Kuro night.

### 8.2 Nyaban Brothers (Buchu & Sham) — mid-boss pair

- Pair fight; stagger one to expose the other.
- Encourage C1-3 swap (Zoro melee pressure).

### 8.3 Captain Kuro — full C1-5

**Gimmick:** Shakushi (extreme speed claw rush) + “silent butler” feint + Usopp courage assist.

| Rule | Spec |
| --- | --- |
| Entry | `entrySource: 'story'`; auto-lock on |
| Archetype lean | Redwake Duelist mobility + new “Silent Claw” telegraph set |
| Phases | 1: measured claw cones + adds (Black Cats) → 2: Shakushi dash chains (ring/wave clears need aerial dodge per C1-5) → 3: gloves-off; brief invuln shout; Usopp binder/courage window exposes Kuro |
| Telegraphs | Cone claws; line dash; multi-image feint (only one real hitbox) |
| Arena | Beach semicircle; soft tether; cliff hazard optional |
| Ultimate Meter | Player Ult cinematic available phase 2+; Kuro phase-shift shout uses boss invuln window |
| Flee | `allowFlee: false` on final duel |
| Escape | Off (village celebration, not Marine chase) |
| Assist | Usopp PLAN success earlier shortens phase 2; optional “Kuro near Usopp” HYBRID echo of PW3 TE |

#### 8.3.1 `KuroShakushiRuntime` (PM) — required on boss overlay

```ts
interface KuroShakushiRuntime {
  kind: 'shakushi';
  /** True while Kuro is in unreadable dash chain. */
  dashActive: boolean;
  /** Which feint image is real; OW/TB must round-trip. */
  realImageIndex: number;
  imageCount: number;
  /** Hypnosis residue from Jango if still in arena. */
  hypnosisStacksOnParty: number;
  /** Usopp courage window remaining (sec / turns). */
  usoppAssistRemainingSec: number;
  usoppAssistRemainingTurns: number;
  glovesOff: boolean;
}
```

Handoff: preserve entire object on OW↔TB; map sec↔turns with `MODE_HANDOFF_SECONDS_PER_TURN` (4.0). Round-trip drop is a release blocker for this boss.

---

## 9. Controls / modes per beat

| Segment | Primary modes | Notes |
| --- | --- | --- |
| Landfall / Usopp meet | exploration, story | |
| Jango / barricades / Nyaban | OW / TB | crew swap |
| Kuro | boss overlay | aerial dodge for Shakushi waves |
| Merry gift / depart | story → sailing (Merry) | strip found-boat as active vessel |

---

## 10. Reuse of existing `story.json` / systems

| Asset | Reuse |
| --- | --- |
| Oda-pattern flags / storyEngine | High |
| `saltspire-outpost` zones | High — Syrup remap |
| Ashes of the Crimson Wake | Side story unlock after; ~55% thematic overlap (ambush / charts) |
| Redwake Duelist | Inform Kuro mobility |
| Found-boat → Merry vessel swap | New ship-state transition (docs ask; implement in AI Studio later) |
| `upg-reinforced-hull` / `upg-storm-sails` | Exist in `buildables.json`; craftable after Merry, not auto-complete RM gate |

---

## 11. Edge cases

1. Arrive at Saltspire before RD+OT complete: explore freely; Syrup story markers locked.
2. Under-level (below band 5): Kuro extreme difficulty allowed (soft level); story still runnable.
3. Found boat lost before Merry gift: still grant Merry; toast that fittings are gone.
4. Usopp KO during barricade plan: plan fails soft → harder Kuro phase 2; arc still completable.
5. Save mid-Kuro: no live boss persist; reload uncleared encounter.
6. Dual layer: Syrup flags vs Ashes flags on same island.
7. Player tries to sail Merry without Usopp join beat: soft-block depart until feast/join completes.

---

## 12. How the arc ends

1. Kuro defeated; Kaya safe; village stands.
2. **Going Merry** granted; active vessel = Merry (clean fittings).
3. **Usopp** fully recruited (`rec-usopp`).
4. Flags: `arc-syrup-village` complete; `vessel_going_merry_owned`; unlock **Ashes of the Crimson Wake**.
5. Next spine: **Baratie** (seek a cook; Merry sails).

---

## 13. Mooks / lieutenants

| Id (suggested) | Role |
| --- | --- |
| `mook-black-cat-grunt` | Beach waves |
| `lt-jango` | Hypnosis mid-boss |
| `lt-buchu` / `lt-sham` | Nyaban pair |
| `boss-kuro` | C1-5 |

---

## 14. Side-story unlocks

| Side story | Unlock when |
| --- | --- |
| Ashes of the Crimson Wake (`arc-saltspire-ashes`) | `arc-syrup-village` complete |

---

## 15. Rewards / levels (TENTATIVE)

- Band **7–10** (Jah, Dec 28, 2026).
- XP: Nyaban mid; Kuro boss payout > Buggy.
- Gold / materials toward first Merry-fit hull/sail crafts.
- Sniper kit tutorial rewards on Usopp join.

---

## 16. State / data fields

| Field / id | Purpose |
| --- | --- |
| `arc-syrup-village` | Arc row |
| `p-sv-*` / `beat-sv-*` | Phases / beats |
| `rec-usopp` | Recruitment arc |
| `flag: sv_usopp_plan_success` | Barricade mastery |
| `flag: vessel_going_merry_owned` | Ship hard-gate source |
| `activeVesselKind: 'found_boat' \| 'going_merry'` | Vessel ladder (ask in impact log) |
| `KuroShakushiRuntime` | Boss overlay fruit/gimmick fields |

---

## 17. Phased implementation plan

1. Remap presentation: Saltspire = Syrup Village; dual-layer vs Ashes.
2. Story ids `arc-syrup-village`, phases, beats, `rec-usopp`.
3. Barricade defense objective + Jango/Nyaban.
4. Kuro C1-5 + `KuroShakushiRuntime` handoff.
5. Merry vessel grant (clean) + Usopp recruit + Ashes unlock.
6. Prompt: `syrup-village-aistudio.md`.

---

## 18. Google AI Studio prompt outline

Path: `docs/product/prompts/syrup-village-aistudio.md`

Must include: arc id `arc-syrup-village` with `p-sv-`/`beat-sv-`; Saltspire remap; Jahffy naming; Usopp full join; Going Merry clean grant (no found-boat bank); Kuro C1-5 + Shakushi runtime; Ashes unlock; Escape off; acceptance for Merry sail tutorial.

---

## 19. Acceptance criteria

- [ ] Syrup plays on `saltspire-outpost` with no new island id.
- [ ] Usopp recruits; sniper swap works (C1-3).
- [ ] Kuro C1-5 clears; OW↔TB preserves `KuroShakushiRuntime`.
- [ ] Going Merry granted clean; found-boat fittings not migrated.
- [ ] Ashes side story unlocks; dual-layer flags safe.
- [ ] One voyage save; title screen unchanged.

---

## 20. Sources

- https://onepiece.fandom.com/wiki/Syrup_Village_Arc
- https://onepiece.fandom.com/wiki/Story_Arcs
- https://onepiece.fandom.com/wiki/One_Piece:_Pirate_Warriors_3
- `docs/product/arcs/research/pirate-warriors-arc-adaptation.md`
- https://thelibraryofohara.com
- https://arlongpark.net

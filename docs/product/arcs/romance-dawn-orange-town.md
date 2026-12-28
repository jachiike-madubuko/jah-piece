# Arc Spec: Romance Dawn + Orange Town (East Blue first slice)

**Track:** C2-1 ([#19](https://github.com/jachiike-madubuko/jah-piece/issues/19))  
**Status:** spec  
**Child issue:** TBD (PM opens after this docs pass)  
**AI Studio prompt:** `docs/product/prompts/romance-dawn-orange-town-aistudio.md` (not written in this pass)  
**Checklist basis:** `docs/product/arcs/checklist-template.md`  
**Contracts:** `mode-transition-contract.md` (C1-1), `boss-encounter-mode.md` (C1-5), `crew-swap-control.md` (C1-3), `crew-class-fighting-styles.md` (C1-2)  
**Decided:** 2026-12-28 (Jah). First build slice = Romance Dawn **and** Orange Town together. Player captain name in beat copy = **Jahffy**.

---

## 1. Canon summary

| Part | Saga | Chapters | Episodes (optional) | Fandom |
| --- | --- | --- | --- | --- |
| Romance Dawn | East Blue | **1–7** | 1–4 | [Romance Dawn Arc](https://onepiece.fandom.com/wiki/Romance_Dawn_Arc) |
| Orange Town | East Blue | **8–21** | 4–8 | [Orange Town Arc](https://onepiece.fandom.com/wiki/Orange_Town_Arc) |

Ranges verified 2026-12-28 against [Story Arcs](https://onepiece.fandom.com/wiki/Story_Arcs) and the per-arc pages above. Supporting: [Chapters and Volumes](https://onepiece.fandom.com/wiki/Chapters_and_Volumes).

**Combined summary (canon-close, Jahffy as captain):** Young Jahffy’s straw-hat / Gomu origin (condensed). He sets sail alone, frees Koby from Alvida, recruits Roronoa Zoro at Shells Town after defeating Captain Morgan. Lost at sea with Zoro, they reach Orange Town under Buggy the Clown. Jahffy meets Nami (thief / future navigator), fights Mohji & Richie and Cabaji (Zoro duel), then defeats Buggy. Nami partners up for now; the three leave on found boats toward the next East Blue stop. Completing this slice unlocks the Saga I side story **The Taxman's Tide**.

---

## 2. Island remap (no new island ids)

Foosha Village and Shells Town **remap existing Windward Cay** data. Orange Town remaps an existing island so the slice adds **zero new `islands.json` ids**. Display names / beat copy use canon place names; persistence stays on current ids.

| Canon place | Existing island id | Existing zone ids (primary) | Notes |
| --- | --- | --- | --- |
| Foosha Village / home cove | `windward-cay` | `wc-harbor-quay`, `wc-tavern-quarter` | Set Sail spawn; Makino/bar / departure pier. |
| Shells Town (harbor + Marine base) | `windward-cay` | `wc-beacon-heights`, `wc-amber-divide` | Parade ground / levy camp already Navy-coded; Morgan fight here. |
| Alvida islet / first landfall | `windward-cay` coastal play + open-sea encounter near Windward | Prefer sea encounter then brief shore on harbor quay edge | No new islet id for v1. |
| Orange Town | `coralhaven-atoll` | `ch-sun-pier`, `ch-bazaar-ring`, `ch-drydock-basin` | Distinct sail-to town after Shells Town; Buggy circus ship at pier. |

Side-story Taxman's Tide continues to use `windward-cay` after this slice; presentation must support dual layering (canon beat flags vs side-story beat flags on the same island).

---

## 3. Ship progression (found boats → Merry → Sunny)

**Rule:** Do not use a fixed early flagship name (no “Dawnbreaker” or any permanent named ship before Merry).

### 3.1 Found-boat system (spec level)

1. **Early East Blue (this slice and until Syrup Village).** The player sails a **found boat**: a small vessel from a pool (rowboat, stolen skiff, abandoned cutter, boat taken from defeated pirate crews). Boats are disposable and swappable.
2. **Acquisition.** Story beats and world events grant or replace the active found boat (e.g. Koby’s escape boat; a skiff after Alvida; a second small boat when leaving Orange Town with Nami so the party can sail as a trio on two hulls if desired).
3. **Stats.** Found boats share a weak hull/sail band: enough for East Blue coastal hops, soft-walled against open-sea hunter fleets and Reverse Mountain.
4. **UI.** Show a generic or rolled display name (“Found Skiff”, “Stolen Cutter”, “Alvida’s Dinghy”), never a permanent crew flagship label.
5. **Shipyard.** Hull/sail/cannon/boarding upgrades may apply to the *active* found boat as temporary fittings, or bank as “voyage fittings” that transfer to Merry when it is obtained. Prompt must pick one rule and keep it consistent; recommendation: **bank fittings → transfer to Merry** so Syrup Village still feels like a ship upgrade moment.
6. **Going Merry.** Hard unlock at **Syrup Village** (later arc). Becomes the first true named crew ship. Required (with hull/sail gates) for Reverse Mountain.
7. **Thousand Sunny.** Hard unlock at **Post-Enies Lobby**. Required with **coating** for the New World undersea crossing.

This slice ends still on found boats.

---

## 4. Deliberate deviations

| Topic | Canon | Game choice | Why |
| --- | --- | --- | --- |
| Protagonist name | Luffy | **Jahffy** in all beat copy | Jah decision 2026-12-28 |
| Shanks prologue | Full ch. 1 | Condensed story beat / optional cinematic | Tutorial budget; Gomu kit already live |
| Early ship | Rowboat then small boats | Found-boat pool (§3) | Jah decision; no fixed early name |
| Geography ids | Foosha / Shells / Orange Town | Remap Windward + Coralhaven (§2) | Jah decision; no new island ids |
| Nami join | Temporary partner after Buggy | Same; full navigator recruit later (Arlong Park) | Canon-close |
| Morgan Escape | None | Escape **off** | Marines celebrate |
| Buggy Escape | Town chases them out | Optional light Escape or scripted chase → sail; default **scripted depart**, not full Escape mode | Tone: comedy chase, not island pursuit |

---

## 5. Beat list (Oda-pattern → game)

Oda-pattern slots are **analysis consensus**, not Oda-stated. This slice runs the pattern twice: Morgan (Marine tyrant), then Buggy (pirate tyrant).

### 5.1 Romance Dawn (ch. 1–7)

| # | Oda-pattern slot | Canon beat | Game beat | Island remap | Modes (C1-1) | Combat |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Arrival + mystery | Set sail / whirlpool | `beat-rd-set-sail` — Jahffy leaves Foosha cove; Gomu tutorial | `windward-cay` harbor | exploration → found-boat sailing | optional Lord of the Coast hit |
| 2 | Local tyrant reveal | Alvida | `beat-rd-alvida-reveal` — meet Koby | Windward shore / sea | exploration + story modal | |
| 3 | Setback / skirmish | Alvida fight | `beat-rd-alvida-fight` | same | OW combat | mid-boss; flee OK |
| 4 | Arrival + mystery | Shells Town, Zoro on the cross | `beat-rd-shells-land` | `wc-beacon-heights` | exploration | |
| 5 | Local tyrant reveal | Morgan / Helmeppo | `beat-rd-morgan-wound` — Kuina flashback | same | story / flashback | |
| 6 | Crew split / setbacks | Base infiltrate; Koby shot | `beat-rd-base-infiltrate` | same | exploration ± combat | |
| 7 | Backstory + plea | Zoro joins | `beat-rd-zoro-oath` | same | story modal; enable crew swap | |
| 8 | Duel climax | vs Morgan | `beat-rd-morgan-boss` | same | C1-5 boss on OW | Escape off |
| 9 | Party + departure | Feast; sail with Zoro | `beat-rd-feast-depart` | tavern/harbor | exploration → found-boat sailing | |

### 5.2 Orange Town (ch. 8–21)

| # | Oda-pattern slot | Canon beat | Game beat | Island remap | Modes (C1-1) | Combat |
| --- | --- | --- | --- | --- | --- | --- |
| 10 | Arrival + mystery | Lost at sea; bird; Nami steals boats | `beat-ot-adrift` — starve gag; bird grab; meet Nami under fire | sea → `coralhaven-atoll` | sailing → exploration | grunt skirmish |
| 11 | Local tyrant reveal | Buggy rules Orange Town | `beat-ot-buggy-reveal` — cage betrayal beat; Bara Bara tease | Coralhaven pier/bazaar | story + exploration | |
| 12 | Crew split / setbacks | Cage; Mohji & Richie; pet shop | `beat-ot-mohji-richie` — Jahffy frees cage; defend Chouchou | `ch-bazaar-ring` | OW combat | mid-boss pair |
| 13 | Setback / parallel fight | Cabaji vs wounded Zoro | `beat-ot-cabaji` — Zoro duel (player can swap to Zoro) | pier plaza | OW or TB | role duel |
| 14 | Backstory + plea | Boodle; Nami’s map/gold motive | `beat-ot-boodle-nami` — mayor stand; Nami Grand Line map stake | story modal | | |
| 15 | Duel climax | Jahffy vs Buggy | `beat-ot-buggy-boss` — C1-5; Nami steals parts as phase assist | pier | boss overlay | Escape off (scripted chase OK) |
| 16 | Party + departure | Rebuild gift; sail as three | `beat-ot-depart` — leave treasure for town; Nami temporary partner; found boats | pier → sea | exploration → sailing | unlock Taxman's Tide side story |

**Suggested content ids:** saga `saga-east-blue` (or flag under existing saga until East Blue saga lands); arc `arc-romance-dawn-orange-town` (single arc id for the combined slice) **or** two arc ids chained with one child issue. Recommendation: **one arc id** for one prompt/build.

---

## 6. Gates in this slice

| Gate | Type | Soft/hard | Values | Notes |
| --- | --- | --- | --- | --- |
| Found-boat coastal band | ship | soft | Weak hull; Navy hunters / long ocean punish hard | Steers RD→OT path |
| Going Merry | ship + story | hard | Locked until Syrup Village | Not granted here |
| Reverse Mountain (later) | level / ship / story | see living doc | Level **12–14 TENTATIVE PLACEHOLDER**; Merry + hull/sails hard; Loguetown story hard | Out of slice; foreshadow only |
| Side story Taxman's Tide | story | hard unlock | Unlocks when `beat-ot-depart` completes | Same `windward-cay` map layer |

Suggested player band for this slice: **levels 1–6**. Morgan ~ first C1-5. Buggy ~ second C1-5, slightly harder, fruit gimmick.

---

## 7. Crew / recruit

| Character | Role | When | Notes |
| --- | --- | --- | --- |
| Jahffy | captain (Gomu) | start | Beat copy always “Jahffy” |
| Koby | ally NPC | RD | Never player recruit |
| Roronoa Zoro | swordsman | after `beat-rd-zoro-oath` | New crew id; do **not** remap `kaelen-voss` |
| Nami | navigator (partner) | after `beat-ot-depart` | Temporary partner / party member; full “joins the crew” flag can wait for Arlong Park if that keeps canon clearer |
| Boodle, Chouchou, Rika | NPCs | OT / RD | |

---

## 8. Bosses (C1-5)

### 8.1 Alvida — OW skirmish

Not full boss overlay. Teach Gomu. Flee allowed. No Escape.

### 8.2 Captain Morgan — first full C1-5 boss

- `entrySource: 'story'`; lock-on default.
- Archetype lean: Marrow Bulwark (axe tyranny).
- Phases: axe sweeps + Marine adds → plaza/statue hazard → optional Helmeppo hostage telegraph.
- `allowFlee: false` for story duel; retry on defeat.
- **Post-victory Escape: off.**

### 8.3 Mohji & Richie / Cabaji — mid bosses

OW (or TB for Cabaji duel). Not full three-phase C1-5 unless feel needs it.

### 8.4 Buggy the Clown — second full C1-5 boss

**Devil Fruit:** Bara Bara no Mi (Chop-Chop). Canon: body splits; **immune to cutting / swords**; parts fight independently; feet/hands/head can separate. ([Orange Town Arc](https://onepiece.fandom.com/wiki/Orange_Town_Arc))

**Boss overlay requirements (C1-5 consistent, no new AppPhase):**

| Rule | Spec |
| --- | --- |
| Entry | Story beat → boss overlay on OW; TB handoff allowed if fruit state survives handoff fields |
| Cut immunity | Zoro / sword hits deal **0 or heavily reduced** HP; still build stagger only if design wants “stun without cut kill”; UI telegraph: “Blades won’t finish him” |
| Gomu / blunt bias | Jahffy’s blunt/Gomu and non-cut kits deal full damage |
| Split parts | Phase 2+: detachable part adds (hands/feet/head) as sub-targets or roaming hitboxes; clearing parts is temporary |
| Nami assist | Scripted or player-triggered “steal parts / bind parts” window that exposes Buggy’s head+limbs cluster for a punish (maps Nami tying stolen parts) |
| Buggy Ball | Large AoE telegraph (ring/wave); readable windup |
| Shanks grudge beat | Optional mid-fight flashback shout; no gameplay lock |
| Flee | `allowFlee: false` on final duel |
| Escape | Off; after victory play comedy chase / town return → `beat-ot-depart` |
| Archetype lean | New “Chop-Chop Clown” preferred; interim: Redwake Duelist mobility + custom cut-immunity flag |

---

## 9. Controls / modes per beat

All changes through `modeTransition`. No new `AppPhase`.

| Segment | Primary modes | Notes |
| --- | --- | --- |
| RD sail / Alvida | found-boat sailing, exploration, OW | |
| Shells Town / Morgan | exploration, story, boss overlay | crew swap after Zoro |
| OT adrift / Nami | sailing → exploration | |
| Mohji / Cabaji | OW / TB | Zoro swap for Cabaji |
| Buggy | boss overlay | cut-immunity + parts |
| Depart | exploration → found-boat sailing | unlock side story flag |

---

## 10. Reuse of existing `story.json` / systems

| Asset | Reuse |
| --- | --- |
| Oda-pattern arc flags / `storyEngine` / beat modal | High |
| `windward-cay` zones | High — Foosha + Shells remap |
| `coralhaven-atoll` | High — Orange Town remap |
| Taxman's Tide content | Remains side story; unlock after this slice |
| Marrow Bulwark systems | Inform Morgan |
| Redwake / part-fight ideas | Weakly inform Buggy; Buggy needs fruit-specific rules |
| Found-boat vs current named ship strings | Docs/prompt must strip early flagship naming; implementation later |

---

## 11. Edge cases

1. Skip Alvida: soft wall / tip; Shells Town marker on Windward beacon heights.
2. Morgan or Buggy defeat: retry Phase 1; C1-5 HP policy.
3. Save mid-boss: no live fight persist; reload uncleared encounter.
4. Sail to Coralhaven before Zoro: block OT main beats until RD departure flag.
5. Dual layer on Windward: canon RD flags vs Taxman's Tide side story must not overwrite each other.
6. Zoro vs Buggy: cutting feedback must be obvious so players switch to Jahffy or use the Nami parts window.
7. Existing Saga I saves: keep progress; mark spine vs side-story availability via flags.

---

## 12. How the slice ends

1. Buggy defeated; Nami holds Grand Line map; temporary party of Jahffy, Zoro, Nami.
2. Found boats leave Coralhaven; treasure left for Orange Town rebuild (choice or auto beat).
3. Flags: `east_blue_slice_rd_ot_complete`, Nami partnered, Zoro recruited, found-boat sea unlocked toward Syrup Village marker.
4. **Unlock:** Saga I side story **The Taxman's Tide** on `windward-cay` (matching Q1 map: Shells Town tyranny + Orange Town liberation analogues).
5. Next main spine arc: **Syrup Village** (Going Merry unlock).

---

## 13. Phased implementation plan

1. Remap presentation: Windward = Foosha/Shells; Coralhaven = Orange Town; no new island ids.
2. Found-boat data model + strip early fixed ship name from new voyage flow (prompt/build; not this docs PR’s `src/`).
3. RD beats through Morgan + Zoro recruit + swap tutorial.
4. OT beats through Nami, Mohji/Cabaji, Buggy fruit boss.
5. Depart flags + Taxman's Tide side-story unlock.
6. Prompt: `romance-dawn-orange-town-aistudio.md`.

Optional Proto: Buggy cut-immunity + parts readability.

---

## 14. Google AI Studio prompt outline

Path: `docs/product/prompts/romance-dawn-orange-town-aistudio.md`

Must include: combined beat list; Windward/Coralhaven remap table; found-boat rules; Jahffy naming; Morgan + Buggy C1-5 (Bara Bara rules); Escape off after both bosses; Taxman's Tide unlock after depart; no campaign/free-roam split; acceptance checks for solo→Zoro→Nami partner flow.

---

## 15. Acceptance criteria

- [ ] New voyage: Jahffy alone on a found boat from Windward (Foosha remap).
- [ ] Zoro recruits at Shells Town remap; crew swap works.
- [ ] Morgan C1-5 clears; no Escape.
- [ ] Orange Town on Coralhaven; Nami introduced; Buggy C1-5 respects cut immunity and parts.
- [ ] Slice ends on found boats with Nami partnered; Taxman's Tide unlocks.
- [ ] No new island ids; no early fixed flagship name in new copy.
- [ ] One voyage save; title screen unchanged.

---

## 16. Sources

- https://onepiece.fandom.com/wiki/Romance_Dawn_Arc
- https://onepiece.fandom.com/wiki/Orange_Town_Arc
- https://onepiece.fandom.com/wiki/Story_Arcs
- https://onepiece.fandom.com/wiki/Chapters_and_Volumes
- https://onepiece.fandom.com/wiki/Bara_Bara_no_Mi (Buggy fruit; confirm mechanics against this page at prompt time)
- https://thelibraryofohara.com
- https://arlongpark.net
- https://www.reddit.com/r/OnePiece/wiki
- https://onepiece.fandom.com/wiki/SBS

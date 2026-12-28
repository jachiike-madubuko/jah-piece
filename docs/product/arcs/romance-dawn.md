# Arc Spec: Romance Dawn (East Blue)

**Track:** C2-1 ([#19](https://github.com/jachiike-madubuko/jah-piece/issues/19))  
**Status:** spec  
**Child issue:** TBD (PM opens after Jah accepts Q1/Q2)  
**AI Studio prompt:** `docs/product/prompts/romance-dawn-aistudio.md` (not written in this pass)  
**Checklist basis:** `docs/product/arcs/checklist-template.md`  
**Contracts:** `mode-transition-contract.md` (C1-1), `boss-encounter-mode.md` (C1-5), `crew-swap-control.md` (C1-3), `crew-class-fighting-styles.md` (C1-2)

---

## 1. Canon summary

**Saga:** East Blue  
**Chapters:** 1–7 (7 chapters)  
**Episodes (anime, optional):** 1–4  

**Verified source:** [Romance Dawn Arc — One Piece Wiki](https://onepiece.fandom.com/wiki/Romance_Dawn_Arc); range also listed on [Story Arcs](https://onepiece.fandom.com/wiki/Story_Arcs). Supporting: [Chapters and Volumes](https://onepiece.fandom.com/wiki/Chapters_and_Volumes).

**Summary (canon-close):** Young Luffy meets Shanks, eats the Gomu Gomu no Mi, and receives the straw hat. Ten years later he sets sail alone, defeats Alvida while freeing Koby, then goes to Shells Town. He recruits Roronoa Zoro after confronting the tyrannical Captain Morgan and Helmeppo. The arc ends with a two-person crew sailing toward the Grand Line dream, and Koby enlisting with the Marines.

**Why this is the first arc:** Matches Jah’s open-world “strength gates progression” model with a clean tutorial: crew of one, first recruit, first Marine boss, no ship-class gate yet. See living doc §9.2 recommendation.

---

## 2. Deliberate deviations

| Topic | Canon | Game choice | Why |
| --- | --- | --- | --- |
| Protagonist | Monkey D. Luffy | Capt Jahffy (existing Gomu kit) | Product already ships Jahffy + Gomu; keep brand continuity |
| Shanks prologue | Full ch. 1 flashback | Condensed story beat / optional cinematic, not a full playable decade | Tutorial budget; hat + fruit already implied by kit |
| Starting vessel | Tiny rowboat | Rowboat or dinghy sail mode; Dawnbreaker stays docked or locked until Syrup Village / Merry | Canon-close early voyage without skipping Merry beat later |
| Koby | Leaves for Marines | Same; Koby is ally NPC, not recruitable Straw Hat | Canon |
| Zoro | Joins as first mate / swordsman | Map onto existing swordsman role; prefer new `zoro`-style crew id over remapping Kaelen | Keeps Saga I Kaelen as side-story recruit |
| Morgan fight | Short manga climax | Full C1-5 boss overlay (2–3 phases) | Makes first Marine boss teach boss mode |
| Post-boss Escape | None | **Off** by default | Marines celebrate; Escape would fight the tone |
| World name | East Blue / Foosha / Shells Town | Canon place names in data; Suncrest islands remain for side stories | One world, two content layers |

---

## 3. Beat list (Oda-pattern → game)

Oda-pattern slots are **analysis consensus**, not Oda-stated. Romance Dawn is shorter than Arlong Park, so slots compress.

| # | Oda-pattern slot | Canon beat | Proposed game beat | Modes (C1-1) | Combat / boss |
| --- | --- | --- | --- | --- | --- |
| 1 | Arrival + mystery | Foosha / set sail / whirlpool → wash up near Alvida | `beat-rd-set-sail` — leave home cove in rowboat; tutorial move / Gomu basics | exploration → sailing (dinghy) | none or Lord of the Coast as optional tutorial hit |
| 2 | Local tyrant reveal (pirate) | Alvida’s crew / cabin boy Koby | `beat-rd-alvida-reveal` — meet Koby; learn Alvida rules the islet | exploration + story modal | |
| 3 | Setback / skirmish | Alvida fight | `beat-rd-alvida-fight` — OW skirmish (not full C1-5); Gomu no Pistol teach | open-world combat | mid-boss, flee allowed |
| 4 | Arrival + mystery (Marine town) | Shells Town, Zoro on the cross | `beat-rd-shells-land` — land; find Zoro; Rika / Helmeppo intro | exploration | |
| 5 | Local tyrant reveal (Marine) | Captain Morgan’s rule | `beat-rd-morgan-wound` — town tributes, Helmeppo lie, Kuina promise flashback | story modal / flashback | |
| 6 | Crew split / setbacks | Koby shot freeing Zoro; Luffy retrieves swords | `beat-rd-base-infiltrate` — stealth/infiltrate or combat path into base; get three swords | exploration ± OW/TB | first-loss tone without mandatory party wipe |
| 7 | Backstory + plea | Zoro joins to keep Kuina’s promise | `beat-rd-zoro-oath` — recruit Zoro (trust/respect or story auto-recruit) | story modal | crew swap tutorial cue (C1-3) after join |
| 8 | Duel climax | Luffy + Zoro vs Morgan | `beat-rd-morgan-boss` — C1-5 boss overlay | boss on OW (TB handoff allowed) | Captain Morgan; Helmeppo interrupt telegraph |
| 9 | Party + departure | Feast at Rika’s; salute; sail | `beat-rd-feast-depart` — feast, Koby enlists, two-man crew sails | exploration → sailing | no Escape |

**Suggested ids:** saga `saga-east-blue` (new) or temporary `saga-suncrest-horizon` child arcs until East Blue saga lands; arc `arc-romance-dawn`.

---

## 4. Gates

Romance Dawn introduces **no regional hard gates**. It teaches the gate language in UI copy only (“Grand Line later needs a real ship and a stronger crew”).

| Gate | Type | Soft/hard | Values | Notes |
| --- | --- | --- | --- | --- |
| Leave East Blue toward Reverse Mountain | — | — | not in this arc | Defined for later: level 12–14 soft, Merry+hull/sails hard, Loguetown story hard |
| Dinghy-only sea | ship | soft | Cannot take open-sea Navy hunter fleets far | Steers player toward Shells Town / next East Blue islands |
| Dawnbreaker / Merry lock | ship + story | hard until Syrup Village | Full caravel locked | Prevents skipping Merry |

Starting crew level today is ~2 (`crew.json`). Keep Romance Dawn in **levels 1–4**. Alvida ~level 3 encounter. Morgan boss tuned as first C1-5 fight (teach telegraphs), not a brick wall.

---

## 5. Crew / recruit

| Character | Role | Join rules | Systems |
| --- | --- | --- | --- |
| Capt Jahffy | captain (Gomu) | already present | Gomu tutorial beats |
| Koby | ally NPC | never joins player crew | relationship flags only |
| Roronoa Zoro | swordsman | joins after `beat-rd-zoro-oath` / Morgan path | new crew member + recruitment arc; C1-2 swordsman kit; C1-3 swap tutorial |

**Do not** remap `kaelen-voss` into Zoro. Kaelen stays available in Taxman’s Tide side story.

---

## 6. Bosses (C1-5 consistent)

### 6.1 Alvida

- **Kind:** skirmish / mid-boss, not full boss overlay.
- **Entry:** story beat → `startCombatEncounter` OW.
- **Exit:** victory advances beat; flee allowed; no Escape.
- **Purpose:** teach Gomu durability + basic OW combat.

### 6.2 Captain Morgan (arc boss)

- **Kind:** full C1-5 boss overlay; `entrySource: 'story'`.
- **Archetype lean:** Marrow Bulwark (tyranny, axe, armored posture) or a new “Axe Morgan” spec reusing Bulwark telegraphs.
- **Phases (proposal):** 1 axe sweeps / Marine adds; 2 statue/plaza hazard; optional Helmeppo hostage telegraph that Zoro or player can break.
- **Lock-on:** on by default (C1-5 §2.6).
- **Flee:** `allowFlee: false` for story duel (retry on defeat).
- **Post-victory Escape:** **disabled** for this beat.
- **Story writeback:** `applyStoryCombatOutcome` advances `beat-rd-morgan-boss`.

Zoro should be AI ally or swappable fighter during the duel (C1-3 manual tag-in if prototype accepted).

---

## 7. Controls / modes per beat

| Beat | Primary mode | Allowed transitions | Notes |
| --- | --- | --- | --- |
| set-sail | sailing (dinghy) | → exploration on landfall | Input flush on dock (C1-1) |
| alvida-reveal | exploration | → OW combat | |
| alvida-fight | open-world combat | → exploration | TB handoff optional |
| shells-land | exploration | → story modal | |
| morgan-wound | story modal / flashback | → exploration | |
| base-infiltrate | exploration ± combat | → story | No naval blob |
| zoro-oath | story modal | → exploration; enable crew swap | |
| morgan-boss | boss overlay on OW | victory → story feast; defeat → retry | No Escape; pause OK |
| feast-depart | exploration → sailing | end arc | Sets East Blue voyage flag |

All mode changes go through `modeTransition` coordinator; no new `AppPhase`.

---

## 8. Reuse of existing `story.json` content

| Existing asset | Reuse in Romance Dawn |
| --- | --- |
| Oda-pattern flags (`startsOnLanding`, split, first loss, feast, departure) | **High** — keep schema |
| `storyEngine` beat unlock / conditions / effects | **High** |
| `StoryBeatModal` / `CampaignDrawer` | **High** |
| Taxman’s Tide beats / Marrow | **Low as narrative** — demote to side story; Marrow Bulwark **systems** inform Morgan |
| Kaelen recruitment | **None for Zoro** — parallel pattern only |
| Route gates Windward→Saltspire | **None** — stay on side-story routes |
| Commander Vane boss | **Later** arcs / side story; not Morgan |

Estimate: **~70% engine reuse**, **~15% narrative reuse**, **~40% boss-lab reuse** (telegraphs, overlay, HUD).

---

## 9. Edge cases

1. **Player skips Alvida and sails away:** soft wall or empty ocean + tip; Shells Town marker remains.
2. **Defeat to Morgan:** retry from Phase 1; retain HP policy per C1-5 (default retain current HP).
3. **Flee Alvida:** allowed; beat stays incomplete; Koby dialogue reminds player.
4. **Save mid-boss:** existing rule — saves do not persist live fights; load restores exploration with uncleared encounter.
5. **Existing Saga I save:** migration flag `eastBlueSpine: false|true`; do not auto-wipe Suncrest progress; side stories remain completable.
6. **Crew of one before Zoro:** disable multi-crew UI affordances or show locked slots.
7. **Under-leveled later Reverse Mountain:** out of scope here; show foreshadowing only.

---

## 10. Map / content slice

Minimum playable geography:

1. **Home cove** (Foosha analogue) — title “Set Sail” spawns here for new voyages once spine is on.
2. **Alvida islet** — small combat space.
3. **Shells Town** — harbor + Marine base parade ground + restaurant feast.

Can temporarily skin or neighbor **Windward Cay** districts if art budget is tight, but data ids should be canon-facing (`foosha-cove`, `alvida-islet`, `shells-town`) so side-story Windward stays distinct.

---

## 11. Phased implementation plan

1. **Ids and schema** — `saga-east-blue`, `arc-romance-dawn`, beats, flags, recruitment for Zoro; save migration notes.
2. **Tutorial loop** — dinghy sail + Gomu basics + Alvida skirmish.
3. **Shells Town slice** — exploration, Helmeppo/Rika, infiltrate beat.
4. **Zoro recruit + crew swap tutorial**.
5. **Morgan C1-5 boss** + feast/depart; disable Escape on this path.
6. **Side-story hook** — Taxman’s Tide available as optional East Blue side content without blocking Orange Town.
7. **Prompt + AI Studio build** — PM writes `romance-dawn-aistudio.md`.

No Proto required unless dinghy sailing feel or Morgan telegraphs need a lab (optional).

---

## 12. Google AI Studio prompt outline

Path: `docs/product/prompts/romance-dawn-aistudio.md`

Must instruct the builder to:

1. Add Romance Dawn data only; do not delete Saga I; mark Saga I arcs as `sideStory: true` (or equivalent) if Jah approved Q1.
2. Implement beats in §3 with modeTransition reasons listed in §7.
3. Wire Morgan through C1-5 boss overlay; Escape off after victory.
4. Add Zoro crew member using swordsman kit; run C1-3 swap tutorial once.
5. Keep title screen single Set Sail / Continue / Arena.
6. Include acceptance checks: solo start, Alvida win, Zoro join, Morgan clear, feast, depart, save/load mid-arc, no `src/` policy violations from bots.

Must not instruct: campaign/free-roam split, dual saves, or remapping Kaelen to Zoro.

---

## 13. Acceptance criteria (for the child issue)

- [ ] New voyage can start Romance Dawn with a crew of one.
- [ ] Alvida skirmish completes and teaches Gomu OW basics.
- [ ] Zoro joins; crew swap is available afterward.
- [ ] Morgan uses boss overlay; defeat retries; Escape does not start.
- [ ] Feast + departure sets flags for Orange Town as next main beat.
- [ ] Saga I content still reachable as side stories (if Q1 accepted) or clearly parked.
- [ ] No title-screen mode split; one save voyage.
- [ ] Spec citations remain consistent with C1-1 and C1-5.

---

## 14. Sources

- https://onepiece.fandom.com/wiki/Romance_Dawn_Arc
- https://onepiece.fandom.com/wiki/Story_Arcs
- https://onepiece.fandom.com/wiki/Chapters_and_Volumes
- https://thelibraryofohara.com (structure / foreshadowing analysis; not chapter authority)
- https://arlongpark.net (pacing debates; not chapter authority)
- https://www.reddit.com/r/OnePiece/wiki (reread notes; not chapter authority)
- https://onepiece.fandom.com/wiki/SBS (creator statements when cited per beat)

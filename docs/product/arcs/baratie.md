# Arc Spec: Baratie (East Blue)

**Track:** C2-1 ([#19](https://github.com/jachiike-madubuko/jah-piece/issues/19))  
**Status:** spec  
**Child issue:** TBD (PM opens after this docs pass)  
**AI Studio prompt:** `docs/product/prompts/baratie-aistudio.md` (not written in this pass)  
**Checklist basis:** `docs/product/arcs/checklist-template.md`  
**Contracts:** `mode-transition-contract.md` (C1-1), `boss-encounter-mode.md` (C1-5), `crew-swap-control.md` (C1-3), `crew-class-fighting-styles.md` (C1-2)  
**Depends on:** `syrup-village.md` (Going Merry + Usopp)  
**Research:** `docs/product/arcs/research/pirate-warriors-arc-adaptation.md` (PW3 Ch.1 EP 3 **Baratie**; guide/video subtitle “The Don's Offer” **unverified** as official in-game title; PW1 Ep.2 Don Krieg)  
**Decided:** Beat copy captain = **Jahffy**. Sanji full join here. **Zoro vs Mihawk is a pure scripted loss** (do not copy PW3 “defeat Mihawk” TE / unclear-mandatory duel).

### Decisions (Dec 28, 2026) — Jah

- Level band: **9–12 TENTATIVE**.
- Baratie = floating **`venue-baratie`** POI, **no new island id** (Cinderwake = naval theater only).
- Mihawk = **pure scripted loss**; pattern count only paces the scar cutscene (no kill, no graded win). Whether PW3’s Mihawk duel is mandatory main-story remains **unverified**; jah-piece does not follow a win framing either way.

---

## 1. Canon summary

| Part | Saga | Chapters | Episodes (optional) | Fandom |
| --- | --- | --- | --- | --- |
| Baratie | East Blue | **42–68** | 19–30 | [Baratie Arc](https://onepiece.fandom.com/wiki/Baratie_Arc) |

Ranges verified 2026-12-28 against [Story Arcs](https://onepiece.fandom.com/wiki/Story_Arcs).

**Summary (canon-close, Jahffy as captain):** After Syrup, the crew seeks a cook. Johnny and Yosaku point them to the floating restaurant **Baratie**. Sanji cooks, fights, and carries a debt of gratitude to Zeff. Fullbody and Gin sketch the restaurant’s honor code. **Don Krieg** returns from the Grand Line shattered and tries to seize Baratie as a new flagship. Parallel lines: Jahffy vs Krieg (armor / MH5 / duel), Zoro vs **Dracule Mihawk** (Zoro loses, earns the scar, keeps his dream), Nami absconds with Merry toward her own wound (handoff into Arlong Park). Sanji joins after Zeff’s blessing. Naval content: Krieg’s galleon, MH5 gas, restaurant defense.

---

## 2. Island / venue remap (no new island ids)

Baratie is a **floating restaurant**, not a land kingdom. Prefer zero new island ids.

| Canon place | Existing id / venue | Zones / notes |
| --- | --- | --- |
| Baratie restaurant ship | **Floating venue** on East Blue sea routes (no new `islands.json` id) | Dockable POI: decks, galley, mast, customer pier. Persist as `venue-baratie` story/sea flag if needed (log in impact log; not an island). |
| Krieg fleet waters / galleon theater | `cinderwake-reef` coastal approach | `cw-glacier-dock`, `cw-obsidian-arch` — naval battle + boarding staging near reef without renaming the whole island “Baratie”. |
| Johnny / Yosaku meet | Open sea / Merry deck | Sailing beat before Baratie marker. |

If implementation needs a shore “resupply strip” for Baratie customers, use `cinderwake-reef` harbor presentation as “nearest charted spit,” never as Cocoyashi.

---

## 3. Ship / naval content

1. Crew arrives on **Going Merry**.
2. Major naval opportunity: **Krieg’s galleon** vs Merry + Baratie defense (Black Flag cadence: broadside, board, extinguish MH5 hazard).
3. Nami steals Merry mid-arc (`beat-ba-nami-abscond`) — story hard beat; party splits (Jahffy/Sanji hold Baratie; Zoro/Usopp pursue later into Arlong).
4. Post-arc: Merry recovered in Arlong Park spine (not here). If player somehow still has Merry docked at Baratie when Nami leaves, force the abscond flag anyway.
5. Upgrades: offer first meaningful Merry cannon/boarding crafts after Krieg (`upg-bronze-cannons` / `upg-grappling-ram` gated as rewards or unlocks — still not RM hull/sails auto-complete).

---

## 4. Deliberate deviations

| Topic | Canon | Game choice | Why |
| --- | --- | --- | --- |
| Protagonist | Luffy | **Jahffy** | Locked |
| Mihawk fight | Zoro loses | **HYBRID pure scripted loss** — cannot “win”; patterns pace cutscene only | Jah Dec 28; PW3 TE / unclear-mandatory duel refused |
| Fullbody / Gin | Full arcs | Compressed mid-beats | Budget |
| Baratie geography | Unique floating ship | Floating venue + Cinderwake naval theater | No new island id |
| Nami abscond | Steals Merry | Same; sets Arlong Park entry | Oda pattern crew split |
| Sanji join | After Zeff nod | Full cook recruit on depart | C1-2 cook / hearth-striker |

---

## 5. Beat list (Oda-pattern → game)

Tag legend: **PLAYABLE** / **CUTSCENE** / **HYBRID**.

| # | Oda-pattern slot | Canon beat | Game beat | Tag | Why | Locale | Modes | Combat |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | Arrival + mystery | Johnny/Yosaku; starve gag; find Baratie | `beat-ba-sea-meet` — chart floating restaurant | PLAYABLE | Sail fantasy on Merry | sea → Baratie POI | sailing → exploration | |
| 2 | Arrival + mystery | Meet Sanji / Zeff; dirty cook honor | `beat-ba-sanji-meet` — meal, debt, “not joining” refusal | HYBRID | Dialogue + optional kitchen help minigame | galley | story + explore | |
| 3 | Local tyrant reveal | Fullbody / restaurant rules | `beat-ba-fullbody` — duel etiquette skirmish | PLAYABLE | Teach restaurant combat rules | customer deck | OW | light |
| 4 | Local tyrant reveal | Krieg fleet arrives | `beat-ba-krieg-reveal` — galleon silhouette; MH5 tease | CUTSCENE | Scale moment | sea + decks | story | |
| 5 | Crew split / setbacks | Nami takes Merry | `beat-ba-nami-abscond` — night theft; chase denied for now | CUTSCENE | Personal wound foreshadow; split party | pier | story | |
| 6 | Crew split / setbacks | Defend Baratie wharfs | `beat-ba-wharf-defense` — hold decks vs Krieg pirates (PW3 wharf TE lesson) | PLAYABLE | Naval + OW defense | Baratie decks / near Cinderwake | OW + naval | waves |
| 7 | Crew split / setbacks | Gin mercy / Krieg cruelty | `beat-ba-gin` — Gin refusal to poison; player witnesses | HYBRID | Moral beat; optional protect Gin | decks | story ± skirmish | |
| 8 | Backstory + plea | Sanji / Zeff backstory | `beat-ba-zeff-flashback` — rock / limb / All Blue seed | CUTSCENE | Cook dream lock | story modal | | |
| 9 | Parallel duel | Zoro vs Mihawk | `beat-ba-mihawk` — **pure scripted loss**; scar; Zoro stands | HYBRID | Survive authored patterns only to arm scar cutscene; no kill reward | isolated deck / reef spit | boss overlay special | **Unwinnable** |
| 10 | Duel climax | Jahffy vs Don Krieg | `beat-ba-krieg-boss` — C1-5; armor break; MH5 arena hazard | PLAYABLE | Full boss + galleon artillery telegraphs | Baratie outer deck / boarded galleon | boss ± naval handoff rules | Escape off |
| 11 | Party + departure | Sanji joins; chase Nami | `beat-ba-sanji-join` — Zeff blessing; set course for Arlong waters | PLAYABLE | Cook recruit; temporary vessel if Merry stolen (story dinghy/allied boat until Merry recovered) | Baratie → sea | story → sailing | |

### 5.2 Story data ids

**Arc id:** `arc-baratie`  
Phases: `p-ba-01` …  
Beats: `beat-ba-*`  
Recruitment: `rec-sanji` on `beat-ba-sanji-join`.  
Flags: `ba_nami_absconded`, `ba_mihawk_loss_complete`, `ba_krieg_defeated`.

---

## 6. Gates

| Gate | Type | Soft/hard | Values | Notes |
| --- | --- | --- | --- | --- |
| Enter Baratie spine | story | hard | `arc-syrup-village` complete + Merry owned | Can sail Cinderwake early under soft level pain |
| Merry abscond | story | hard beat | Sets split for Arlong | Not a player “fail” |
| Leave for Arlong | story | hard | Krieg defeated + Sanji recruited (or staged ally) | |

Suggested band: **levels 9–12** (TENTATIVE, Jah).

---

## 7. Crew / recruit

| Character | Role | When | Notes |
| --- | --- | --- | --- |
| Sanji | cook | `beat-ba-sanji-join` | New id; hearth-striker default |
| Zeff, Patty, Carne | NPCs | | |
| Gin | rival/merciful NPC | | Not recruit |
| Fullbody | comic Marine | | |
| Don Krieg | boss | | |
| Mihawk | Warlord; scripted superior | | Not recruit; scar Zoro |

Party after depart: Jahffy, Zoro (scarred), Usopp, Sanji; Nami absent (abscond); Merry absent until Arlong recovery.

---

## 8. Bosses (C1-5)

### 8.1 Fullbody — OW skirmish

Comedy Marine. Flee OK.

### 8.2 Mihawk — scripted loss encounter (special)

| Rule | Spec |
| --- | --- |
| Entry | Story; lock-on on |
| Win condition | **None for player.** Reach staged HP floor / survive pattern count → forced loss cutscene |
| Player “success” | Trigger scar cutscene without soft-locking (dying early retries phase patterns) |
| UI | Explicit “Survive / Prove your will” not “Defeat Mihawk” |
| Patterns | `patternsRequired` only paces cutscene arming; surplus damage cannot kill |
| Ultimate Meter | Optional cinematic clash; still ends in Zoro loss |
| Flee | Disabled |
| Escape | Off |
| PW3 / PW1 | PW3 may treat Mihawk as TE/side duel (**mandatory? unverified**); PW1 ends ~50% HP + QTE. jah-piece: pure loss either way |

#### 8.2.1 `MihawkScriptedLossRuntime`

```ts
interface MihawkScriptedLossRuntime {
  kind: 'scripted_loss';
  patternsSurvived: number;
  patternsRequired: number;
  zoroHpFloor: number;
  scarCutsceneArmed: boolean;
  /** If true, coordinator refuses convert that would allow “kill Mihawk”. */
  suppressBossKillReward: true;
}
```

### 8.3 Don Krieg — full C1-5

**Gimmick:** Wootz armor durability → MH5 poison gas arena → spear/bombard artillery from galleon.

| Rule | Spec |
| --- | --- |
| Phases | 1: armored bulwark (Marrow lean) → 2: MH5 gas rings (stand clean air / Sanji assist) → 3: armor break; spear telegraphs; galleon broadside waves |
| Arena | Baratie outer ring + optional boarded galleon segment |
| Naval | Pre-boss or mid-phase naval exchange allowed if C1-1 naval↔OW contract preserved; else script galleon as arena hazard only |
| Flee | false |
| Escape | Off |
| Ultimate | Player Ult on armor-break window |

#### 8.3.1 `KriegArmadaRuntime`

```ts
interface KriegArmadaRuntime {
  kind: 'krieg_armada';
  armorIntegrity: number; // 0..100
  mh5GasActive: boolean;
  gasSafeWedgeAngle: number;
  galleonBarrageCooldownSec: number;
  galleonBarrageCooldownTurns: number;
  ginMercyTriggered: boolean;
}
```

---

## 9. Controls / modes

| Segment | Modes |
| --- | --- |
| Sail to Baratie | Merry sailing |
| Restaurant | exploration / OW |
| Wharf defense | OW + naval |
| Mihawk | special boss overlay (scripted loss) |
| Krieg | boss overlay ± naval hazards |
| Depart | sailing (temp craft if Merry stolen) |

---

## 10. Reuse

| Asset | Reuse |
| --- | --- |
| Merry sailing | High |
| Cinderwake coastal | Naval theater |
| Marrow Bulwark | Krieg armor phase |
| Naval battle systems | Krieg galleon |
| Ashes content | Remains side story on Saltspire/Cinderwake; do not conflate with Baratie flags |

---

## 11. Edge cases

1. Merry stolen: temp vessel rules; cannot climb Reverse Mountain without Merry recovered later.
2. Sanji missing/KO at join beat: story still grants recruit after Zeff modal; combat-incapacitated until rest.
3. Player tries to “beat” Mihawk with cheats/overlevel: clamp — scar cutscene still fires; no kill reward.
4. Under-level Krieg: allowed (soft); MH5 gas harsher.
5. Save mid-Krieg / mid-Mihawk: clear exclusive blobs on load.
6. Return to Baratie later: restaurant safe hub; Krieg fleet gone.

---

## 12. How the arc ends

1. Krieg defeated; Baratie saved; Gin spared.
2. Zoro scarred; Mihawk leaves.
3. **Sanji** recruited; Nami + Merry missing (`ba_nami_absconded`).
4. Course: Arlong Park / Cocoyashi waters.
5. Next spine: **Arlong Park**.

---

## 13. Mooks / lieutenants

| Id | Role |
| --- | --- |
| `mook-krieg-pirate` | Wharf waves |
| `lt-fullbody` | Etiquette duel |
| `lt-gin` | Scripted ally/foe |
| `boss-krieg` | C1-5 |
| `encounter-mihawk-loss` | Scripted loss |

---

## 14. Side-story unlocks

None new at Baratie clear. Ashes already unlocked at Syrup. Shatter waits for Loguetown.

---

## 15. Rewards / levels (TENTATIVE)

- Band **9–12** (Jah, Dec 28, 2026).
- Cook kit unlock; cannon/boarding craft unlocks.
- Zoro scar cosmetic / passive “will” flag (no stat break).

---

## 16. State / data fields

| Field | Purpose |
| --- | --- |
| `arc-baratie`, `p-ba-*`, `beat-ba-*` | Story |
| `rec-sanji` | Recruit |
| `ba_nami_absconded` | Split into Arlong |
| `ba_mihawk_loss_complete` | Scar gate |
| `venue-baratie` | Floating POI flag (if needed) |
| `MihawkScriptedLossRuntime`, `KriegArmadaRuntime` | Boss overlays |
| `activeVesselKind` may be `temp_boat` while Merry stolen | Edge |

---

## 17. Phased implementation plan

1. Floating Baratie POI + Cinderwake naval theater presentation.
2. Beats through Sanji meet, Fullbody, abscond.
3. Wharf defense + Gin.
4. Mihawk scripted loss runtime.
5. Krieg C1-5 + armada runtime.
6. Sanji recruit + depart toward Arlong.
7. Prompt `baratie-aistudio.md`.

---

## 18. Google AI Studio prompt outline

Must include: `arc-baratie`; Jahffy; Sanji join; **Mihawk unwinnable**; Krieg C1-5 + MH5; Merry abscond flag; no new island id; naval opportunity; Escape off.

---

## 19. Acceptance criteria

- [ ] Baratie reachable as floating venue; Krieg waters use Cinderwake without new island id.
- [ ] Mihawk cannot be “won”; scar cutscene always.
- [ ] Krieg C1-5 clears; runtimes survive OW↔TB if handoff allowed.
- [ ] Sanji recruited; Nami/Merry abscond flags set.
- [ ] One voyage save; title screen unchanged.

---

## 20. Sources

- https://onepiece.fandom.com/wiki/Baratie_Arc
- https://onepiece.fandom.com/wiki/Story_Arcs
- https://onepiece.fandom.com/wiki/One_Piece:_Pirate_Warriors_3
- `docs/product/arcs/research/pirate-warriors-arc-adaptation.md`
- https://thelibraryofohara.com
- https://arlongpark.net

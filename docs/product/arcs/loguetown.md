# Arc Spec: Loguetown (East Blue finale → Reverse Mountain gate)

**Track:** C2-1 ([#19](https://github.com/jachiike-madubuko/jah-piece/issues/19))  
**Status:** spec  
**Child issue:** TBD (PM opens after this docs pass)  
**AI Studio prompt:** `docs/product/prompts/loguetown-aistudio.md` (not written in this pass)  
**Checklist basis:** `docs/product/arcs/checklist-template.md`  
**Contracts:** `mode-transition-contract.md` (C1-1), `boss-encounter-mode.md` (C1-5), `crew-swap-control.md` (C1-3), `crew-class-fighting-styles.md` (C1-2)  
**Depends on:** `arlong-park.md` complete  
**Research:** `docs/product/arcs/research/pirate-warriors-arc-adaptation.md` (PW3 Ch.1 EP 5 **Loguetown**; guide/video subtitle “The Legend Begins” **unverified** as official in-game title; PW4 skips EB Dramatic Log; PW1 skips Loguetown)  
**Decided:** Beat copy captain = **Jahffy**. **Smoker is unwinnable / escape** (unlike PW3, where Smoker is a beatable stage boss). Buggy + Alvida return. Light Reverse Mountain / Laboon **teaser only** via **`beat-lt-rm-teaser`**; full Reverse Mountain arc is **out of scope**. Completing Loguetown unlocks **Shatter the Iron Sea-Gate** and satisfies the **story hard layer** of the Reverse Mountain gate.

### Decisions (Dec 28, 2026) — Jah

- Level band: **11–14 TENTATIVE** (late East Blue / RM approach window).
- Post-depart RM entry: **`beat-lt-rm-teaser`** gate modal on the north sea route (`route-east-blue-rm`) — decided, not optional framing.
- Smoker stays unwinnable escape even though PW3 lets the player defeat him (Logia teaching + departure fantasy).

---

## 1. Canon summary

| Part | Saga | Chapters | Episodes (optional) | Fandom |
| --- | --- | --- | --- | --- |
| Loguetown | East Blue | **96–100** | 45, 48–53 | [Loguetown Arc](https://onepiece.fandom.com/wiki/Loguetown_Arc) |
| Reverse Mountain (teaser only) | Arabasta entry | **101–105** | — | [Reverse Mountain Arc](https://onepiece.fandom.com/wiki/Reverse_Mountain_Arc) |

Ranges verified 2026-12-28 against [Story Arcs](https://onepiece.fandom.com/wiki/Story_Arcs).

**Summary (canon-close, Jahffy as captain):** Last East Blue stop: birthplace and execution place of Gold Roger. Crew resupplies; Jahffy stands on the execution platform; Dragon’s wind saves him. **Smoker** (Logia smoke) and **Tashigi** pressure the crew. **Buggy** and **Alvida** return for revenge. Escape to Merry; course locked to Reverse Mountain. Game treats RM approach as **gate theater** (Laboon silhouette / upward current warning), not the full Laboon/Crocus arc.

---

## 2. Island remap (no new island ids)

| Canon place | Existing island id | Zones | Notes |
| --- | --- | --- | --- |
| Loguetown harbor / markets | `bastion-shoal` | `bs-chain-basin`, `bs-west-quartermaster` | Resupply; Buggy chase streets. |
| Marine presence / Smoker HQ | `bastion-shoal` | `bs-east-garrison` | Seastone cage tease; Tashigi spar. |
| Execution platform / plaza | `bastion-shoal` | `bs-citadel-summit` | Roger speech echo; Jahffy platform beat; Dragon wind. |
| Reverse Mountain approach (teaser) | Open-sea route north of Bastion | sea marker `route-east-blue-rm` (route id; not island) | Soft level + hard ship + hard story checks. |

**Side-story reuse (~70%):** **Shatter the Iron Sea-Gate** already lives on Bastion with Commander Vane, citadel split, and sea-gate fantasy. After Loguetown, unlock Shatter as optional remixed Marine/gate mastery on the same island (dual-layer flags).

---

## 3. Ship / Reverse Mountain gate trigger

After Loguetown story complete:

| Layer | Soft/hard | Requirement |
| --- | --- | --- |
| Level | Soft | Crew average **12–14 TENTATIVE PLACEHOLDER** |
| Ship | Hard | **Going Merry** + `upg-reinforced-hull` + `upg-storm-sails` |
| Story | Hard | `arc-loguetown` complete |

Under-level: allow attempt with extreme current/Laboon-adjacent hazards. Under-ship or missing story: **block** climb (no found boat / no temp boat).

Full RM island gameplay, Crocus, and Laboon fight = **later arc** (`arc-reverse-mountain`, not this file).

---

## 4. Deliberate deviations

| Topic | Canon | Game choice | Why |
| --- | --- | --- | --- |
| Smoker | Escapes / unfinished | **Unwinnable encounter → escape success** | Matches Marine Logia fantasy; not a farmable kill |
| Dragon | Mysterious save | CUTSCENE wind assist | Keep mystery |
| Buggy / Alvida | Return | PLAYABLE mid-boss chase (PW3 TE lesson) | Returning villain payoff |
| Tashigi vs Zoro | Spar / confusion | PLAYABLE role duel (swap to Zoro) | PW3 TE |
| Kitetsu / Yubashiri | Shop beats | Optional PLAYABLE shopping / luck roll | Flavor |
| Reverse Mountain | Full arc after | **Teaser gate only** | Scope lock |
| PW3 lightning rods | Sabotage Buggy path | HYBRID street sabotage objectives | Escape theater |

---

## 5. Beat list (Oda-pattern → game)

Loguetown is short; pattern still applies once (Marine tyrant + returning pirates).

| # | Oda-pattern slot | Canon beat | Game beat | Tag | Why | Locale | Modes | Combat |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | Arrival + mystery | Enter Loguetown; bounty talk | `beat-lt-landfall` — markets; wanted poster of Jahffy | PLAYABLE | Hub fantasy | `bs-chain-basin` | exploration | |
| 2 | Arrival + mystery | Roger platform pilgrimage | `beat-lt-roger-platform` — stand where Roger died; vow | CUTSCENE | Tone: beginnings/endings | `bs-citadel-summit` | story | |
| 3 | Local tyrant reveal | Smoker / Tashigi | `beat-lt-smoker-reveal` — Logia smoke demo; seastone tip | HYBRID | Teach Logia rules without a kill | garrison streets | story + OW tip fight | |
| 4 | Crew split / setbacks | Shopping / Kitetsu | `beat-lt-kitetsu` — Zoro luck roll; Nami shopping | PLAYABLE | Optional gear | markets | exploration | |
| 5 | Crew split / setbacks | Alvida returns | `beat-lt-alvida` — force Jahffy duel (PW3 TE) | PLAYABLE | Returning mid-boss | south streets | OW | mid |
| 6 | Crew split / setbacks | Tashigi vs Zoro | `beat-lt-tashigi` — swap to Zoro | PLAYABLE | Swordsman mirror | plaza | OW/TB | mid |
| 7 | Crew split / setbacks | Buggy execution prank / rods | `beat-lt-buggy-chase` — sabotage rods/path; Buggy+Alvida duo pressure | PLAYABLE | PW3 rods lesson → street objectives | streets → pier | OW | mid |
| 8 | Backstory + plea | Platform capture; Dragon wind | `beat-lt-dragon-wind` — Jahffy on block; storm wind frees | CUTSCENE / HYBRID | Mystery save; brief QTE struggle OK | summit | story ± QTE | |
| 9 | Duel climax (escape) | Smoker | `beat-lt-smoker-escape` — **unwinnable**; reach Merry / storm cover | PLAYABLE | Escape success = win; Smoker HP not the goal | garrison → pier | boss overlay special + escape-adjacent | **Escape success** |
| 10 | Party + departure | Sail to Grand Line entrance | `beat-lt-depart` — course to RM; unlock Shatter; set RM gate story-true | PLAYABLE | East Blue finale | pier → sea | sailing | |
| 11 | Gate teaser | Reverse Mountain mouth / Laboon silhouette | `beat-lt-rm-teaser` — warning UI; gate checks | HYBRID | Not full RM arc | sea north | sailing / gate modal | |

### 5.2 Story data ids

**Arc id:** `arc-loguetown`  
Phases: `p-lt-01` …  
Beats: `beat-lt-*`  
Flags: `lt_smoker_escaped`, `east_blue_finale_complete`, `rm_story_gate_satisfied`.  
Route: `route-east-blue-rm` (reuse/extend sea route table; log if new).

---

## 6. Gates

| Gate | Type | Soft/hard | Values | Notes |
| --- | --- | --- | --- | --- |
| Enter Loguetown spine | story | hard | `arc-arlong-park` complete | Bastion explore early OK |
| Shatter side story | story | hard unlock | Loguetown complete | Dual-layer Bastion |
| Reverse Mountain climb | level soft / ship hard / story hard | 12–14 TENTATIVE; Merry+hull+sails; Loguetown done | Teaser beat enforces |

Suggested band: **levels 11–14** (TENTATIVE, Jah), ramping into RM soft gate **12–14**.

---

## 7. Crew / recruit

No new Straw Hat joins. Full party: Jahffy, Zoro, Nami, Usopp, Sanji.

| NPC / foe | Notes |
| --- | --- |
| Smoker | Unwinnable Logia |
| Tashigi | Zoro duel |
| Buggy, Alvida | Returning mid-bosses |
| Dragon | CUTSCENE only |
| Dadan? | Out of scope |
| Laboon | Silhouette teaser only |

---

## 8. Bosses / encounters

### 8.1 Alvida / Buggy — returning mid-bosses

- Alvida: PLAYABLE rematch (stronger than RD).
- Buggy: may reuse simplified `BuggyChopChopRuntime` (cut immunity) if fight is more than chase; otherwise chase-objective only.
- Duo pressure near pier OK.

### 8.2 Tashigi — role duel

- Mid-boss; encourage Zoro; not full C1-5.

### 8.3 Smoker — unwinnable escape encounter

| Rule | Spec |
| --- | --- |
| Entry | story; auto-lock |
| Win condition | Reach extract / survive timer / storm trigger — **not** Smoker HP 0 |
| Logia | Normal hits “phase through”; need special beat (water/oil/seastone toy) only to **stall**, not kill |
| UI | “Escape Smoker” objective |
| Ultimate | Optional clash cinematic that still fails to finish him |
| Flee | Reframed as success path |
| Post | Hands into Merry cast-off; do not start island Escape mode unless useful; prefer scripted depart |

#### 8.3.1 `SmokerLogiaEscapeRuntime`

```ts
interface SmokerLogiaEscapeRuntime {
  kind: 'smoker_escape';
  smokeFormActive: boolean;
  seastoneStunRemainingSec: number;
  seastoneStunRemainingTurns: number;
  extractProgress: number; // 0..1
  killDisabled: true;
  dragonWindArmed: boolean;
}
```

---

## 9. Controls / modes

| Segment | Modes |
| --- | --- |
| Hub / shopping | exploration |
| Returning villains | OW / TB |
| Platform / Dragon | story / HYBRID QTE |
| Smoker | special boss overlay → sail |
| RM teaser | sailing + gate modal |

---

## 10. Reuse

| Asset | Reuse |
| --- | --- |
| `bastion-shoal` | High — Loguetown remap |
| Shatter the Iron Sea-Gate | Unlock after; ~70% Marine/gate systems |
| Vane Titan / garrison fights | Inform Smoker pressure visually, not as Vane remap |
| Buggy chop-chop fields | Optional rematch |
| `upg-reinforced-hull`, `upg-storm-sails` | Hard RM ship layer (exist in `buildables.json`) |

---

## 11. Edge cases

1. Enter Bastion before Arlong complete: explore; Loguetown spine locked.
2. Attempt RM without Merry / upgrades: hard block + tip to shipyard.
3. Attempt RM under-level: warn + extreme difficulty currents.
4. Smoker “killed” by bug: clamp HP floor; still force escape success path.
5. Save mid-Smoker: clear exclusive blobs.
6. Dual-layer Bastion: Loguetown flags vs Shatter flags.
7. Party member KO: C1-3 backfill; extract still possible.

---

## 12. How the arc ends

1. Crew escapes Smoker; Dragon mystery stands.
2. Merry sails north; East Blue finale flags set.
3. **Shatter the Iron Sea-Gate** unlocks on Bastion dual-layer.
4. Reverse Mountain **story hard gate** satisfied; ship/level layers still apply.
5. Light Laboon / upward current teaser. Full RM = next arc (out of this PR’s per-arc build scope).

---

## 13. Mooks / lieutenants

| Id | Role |
| --- | --- |
| `mook-logue-marine` | Street pressure |
| `lt-tashigi` | Zoro duel |
| `lt-alvida-return` | Mid-boss |
| `lt-buggy-return` | Chase / mid-boss |
| `encounter-smoker-escape` | Unwinnable |

---

## 14. Side-story unlocks

| Side story | Unlock when |
| --- | --- |
| Shatter the Iron Sea-Gate (`arc-bastion-seagate`) | `arc-loguetown` complete |

---

## 15. Rewards / levels (TENTATIVE)

- Band **11–14** (Jah, Dec 28, 2026).
- Resupply discounts; Kitetsu luck weapon roll.
- Wanted poster update.
- RM gate UI unlocked.

---

## 16. State / data fields

| Field | Purpose |
| --- | --- |
| `arc-loguetown`, `p-lt-*`, `beat-lt-*` | Story |
| `east_blue_finale_complete` | Saga I East Blue spine done |
| `rm_story_gate_satisfied` | Story hard layer |
| `route-east-blue-rm` | Sea route / gate |
| `SmokerLogiaEscapeRuntime` | Escape encounter |
| Optional reuse `BuggyChopChopRuntime` | Rematch |

---

## 17. Phased implementation plan

1. Bastion presentation as Loguetown; dual-layer vs Shatter.
2. Landfall, Roger platform, shopping.
3. Alvida / Tashigi / Buggy chase objectives.
4. Dragon wind HYBRID.
5. Smoker escape runtime.
6. Depart + Shatter unlock + RM gate teaser checks.
7. Prompt `loguetown-aistudio.md`.

---

## 18. Google AI Studio prompt outline

Must include: `arc-loguetown`; Jahffy; Bastion remap; Smoker **unkillable escape**; Buggy+Alvida return; Tashigi Zoro duel; Dragon CUTSCENE; Shatter unlock; RM gate layers (soft 12–14 TENTATIVE, Merry+`upg-reinforced-hull`+`upg-storm-sails`, story hard); Laboon teaser only; no full RM arc.

---

## 19. Acceptance criteria

- [ ] Loguetown on `bastion-shoal` with no new island id.
- [ ] Smoker cannot be permanently defeated; escape succeeds.
- [ ] Returning villains playable; Tashigi prompts Zoro.
- [ ] Shatter unlocks; RM story gate true; ship/level layers enforced.
- [ ] RM teaser does not ship full Laboon/Crocus arc.
- [ ] One voyage save; title screen unchanged.

---

## 20. Sources

- https://onepiece.fandom.com/wiki/Loguetown_Arc
- https://onepiece.fandom.com/wiki/Reverse_Mountain_Arc
- https://onepiece.fandom.com/wiki/Story_Arcs
- https://onepiece.fandom.com/wiki/One_Piece:_Pirate_Warriors_3
- `docs/product/arcs/research/pirate-warriors-arc-adaptation.md`
- https://thelibraryofohara.com
- https://arlongpark.net

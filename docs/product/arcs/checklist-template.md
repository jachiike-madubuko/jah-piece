# Per-Arc Integration Checklist Template

**Track:** C2-1 Story Arc Integration ([#19](https://github.com/jachiike-madubuko/jah-piece/issues/19))  
**Living document:** `docs/product/specs/story-arc-integration.md`  
**Usage:** Copy this file to `docs/product/arcs/<arc-slug>.md` (or fill the filled sections of a new arc spec) before writing the Google AI Studio prompt. Update `arc-tracker.md` and `structural-impact-log.md` in the same PR or follow-up.

---

## Oda-pattern beat backbone (analysis consensus)

This is **not** an Oda-stated formula. It is a reread / structure consensus used as the default beat spine for canon-close arcs (Arlong Park is the textbook case). Label deviations explicitly.

1. **Arrival + mystery** — land or enter the locale; something is wrong or incomplete.
2. **Local tyrant reveal** — the power that owns the place (pirate, Marine, warlord, king) becomes clear.
3. **Crew split / setbacks** — party divides; ambush, first loss, or failed plan.
4. **Crewmate backstory + plea for help** — wound, dream, and ask that turns the fight personal.
5. **Duel climax** — captain (and/or role duel) vs the arc boss under C1-5 boss encounter rules.
6. **Party + departure** — feast, bounty or wanted poster beat, new member or alliance, set sail.

Existing Saga I arcs already encode a related shape (`startsOnLanding`, `requiresCrewSplit`, `requiresFirstLoss`, `requiresFeast`, `endsOnDeparture`). Prefer mapping canon beats onto that machinery rather than inventing a second story schema.

---

## Checklist

### Arc: \<canon arc name\> (\<saga\>)

- **Child issue:** #
- **Status:** not started | research | spec | prompt ready | in build | shipped
- **Spec:** `docs/product/arcs/<arc-slug>.md`
- **AI Studio prompt:** `docs/product/prompts/<arc-slug>-aistudio.md`
- **Canon chapter range:** ch. X–Y (cite [Story Arcs](https://onepiece.fandom.com/wiki/Story_Arcs); verify before shipping)
- **Canon episode range (optional):** ep. A–B
- **Sources cited:**

#### Canon summary

- 

#### Key beats kept (map each to game beat / `phaseKind`)

| # | Oda-pattern slot | Canon beat | Game beat id / title | Mode(s) (C1-1) | Notes |
| --- | --- | --- | --- | --- | --- |
| 1 | Arrival + mystery | | | exploration / sailing | |
| 2 | Local tyrant reveal | | | exploration / dialogue | |
| 3 | Crew split / setbacks | | | OW or TB combat | |
| 4 | Backstory + plea | | | story modal / flashback | |
| 5 | Duel climax | | | boss overlay (C1-5) | |
| 6 | Party + departure | | | exploration → sailing | |

#### Crew join

- Beat copy captain name: **Jahffy** (not Luffy), unless Jah revises:
- Who joins as a **full** crew member (Nami joins at Orange Town; Arlong Park is her personal arc, not join):
- Recruitment arc id / trust gates:
- Existing `story.json` recruitment reuse (do not silently remap Kaelen→Zoro or Mira→Nami):
- If combined multi-canon slice: single arc id + segment prefixes (`p-rd-` / `p-ot-`, etc.):

#### Boss

- Canon boss:
- Game antagonist / encounter id:
- C1-5 archetype mapping (Vane Titan / Redwake Duelist / Marrow Bulwark / new):
- Post-boss Escape? (yes/no, reason):

#### Gates introduced or changed

| Gate id | Type (level / ship / main story) | Soft or hard | Requirement | Unlocks |
| --- | --- | --- | --- | --- |
| | | | | |

#### Ship state

- Vessel stage: **found boat** (early East Blue; no fixed flagship name) / **Going Merry** / **Thousand Sunny** / other:
- Found-boat notes (if early): how acquired, display-name pool; fittings are **spend-only** (lost with the boat; never bank into Merry):
- Upgrades unlocked or required (`hull` / `sails` / `cannons` / `boarding` / coating):

#### Map regions

- Islands / districts added or **remapped** (prefer existing ids; Foosha/Shells → `windward-cay`, Orange Town → `coralhaven-atoll`):
- Sea routes added:
- Relation to existing Suncrest islands (Windward, Saltspire, Coralhaven, Cinderwake, Bastion):
- Side-story unlocks gated behind this arc? (Saga I mapping):

#### Systems touched

| System | Impact | Follow-up needed |
| --- | --- | --- |
| Combat (open-world and turn-based) | | |
| Crew and recruiting | | |
| Naval and ship upgrades | | |
| Boss mode (C1-5) | | |
| Mode transitions (C1-1) | | |
| Save data / `StorySaveState` | | |
| UI and menus | | |
| Difficulty and leveling | | |
| Map and world | | |

#### Deviations from canon (and why)

- 

#### Structural impact

- Entries added to `docs/product/arcs/structural-impact-log.md`:
- Save / schema migrations:

#### Reuse of existing Saga I content

- Beats / phases / antagonists / gates reusable as-is:
- Content to demote to side story:
- Content to retire or remap:

#### Edge cases

- Fail / flee / retry boss:
- Save mid-arc:
- Under-leveled early departure to next region:
- Crew swap (C1-3) during multi-member beats:

#### Phased implementation plan

1. Data / story ids
2. Map / island slice
3. Beats and recruitment
4. Boss and mode handoffs
5. Gates and save migration
6. Prompt + build

#### Google AI Studio prompt outline

- Path: `docs/product/prompts/<arc-slug>-aistudio.md`
- Must include: beat list, encounter ids, mode transition reasons, boss overlay, gates, migration notes, acceptance checks
- Must exclude: `src/` edits by bots; campaign/free-roam split language

#### Liberties taken (short list)

- 

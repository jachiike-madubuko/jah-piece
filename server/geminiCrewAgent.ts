/**
 * ============================================================================
 * SERVER-SIDE GEMINI CREW AUTONOMY AI AGENT (gemini-4-hydrogen)
 * ============================================================================
 * Dynamically evaluates and updates crew member personal objectives, side quest
 * twists, break-off desire, and interactive Captain-to-Crew tactical dialogue.
 *
 * Security & API Policy:
 *  - Runs strictly server-side using process.env.GEMINI_API_KEY.
 *  - Sets User-Agent: 'aistudio-build' per platform guidelines.
 *  - Uses structured JSON output (responseMimeType + responseSchema).
 *  - Never silently fabricates AI responses if the key is missing or Gemini errors.
 */

import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

export class GeminiAgentConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GeminiAgentConfigError';
  }
}

let cachedClient: GoogleGenAI | null = null;
let cachedKey: string | undefined;

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || !apiKey.trim()) {
    throw new GeminiAgentConfigError(
      'GEMINI_API_KEY is not configured on the server. Set GEMINI_API_KEY in the environment to run Gemini Crew Agents.',
    );
  }
  if (!cachedClient || cachedKey !== apiKey) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    cachedKey = apiKey;
  }
  return cachedClient;
}

export interface CrewEvaluateAgentInput {
  crewMember: {
    id: string;
    name: string;
    epithet: string;
    role: string;
    bio: string;
    loyalty: number;
  };
  autonomy: {
    motiveTrait: string;
    temptationTag: string;
    backstoryResolved: boolean;
    breakoffDesire: number;
    stealthDiscipline: number;
    currentObjective: string;
    personalQuestTitle: string;
    personalQuestGoal: string;
  };
  island: {
    id: string;
    name: string;
    seasonLabel: string;
    factionControl: string;
    zones: Array<{
      id: string;
      name: string;
      season: string;
      stealthRisk: string;
      temptationTags: string[];
    }>;
  };
  stealthCover: number;
  crewMainObjective: string;
}

export interface CrewTalkAgentInput extends CrewEvaluateAgentInput {
  captainMessage: string;
  proposedOrderType?: string;
  targetZoneId?: string;
  recentHistory?: Array<{ speaker: 'captain' | 'crew'; text: string }>;
}

const VALID_ORDERS = [
  'follow',
  'scout-zone',
  'gather-intel',
  'steal-loot',
  'personal-quest',
  'guard-ship',
  'hold-stealth',
];

const VALID_TRIGGERS = ['greed', 'personal-quest', 'loyalty-rift', 'steady'] as const;

function sanitizeEvaluation(
  parsed: Record<string, unknown>,
  input: CrewEvaluateAgentInput,
  zoneIds: string[],
) {
  const safeOrder =
    typeof parsed.preferredOrderType === 'string' && VALID_ORDERS.includes(parsed.preferredOrderType)
      ? parsed.preferredOrderType
      : 'personal-quest';
  const safeZone =
    typeof parsed.preferredZoneId === 'string' && zoneIds.includes(parsed.preferredZoneId)
      ? parsed.preferredZoneId
      : zoneIds[0] ?? '';
  const safeTrigger =
    typeof parsed.splitTriggerCategory === 'string' &&
    (VALID_TRIGGERS as readonly string[]).includes(parsed.splitTriggerCategory)
      ? (parsed.splitTriggerCategory as (typeof VALID_TRIGGERS)[number])
      : Boolean(parsed.wantsToBreakOff)
        ? input.autonomy.motiveTrait === 'greed'
          ? 'greed'
          : 'personal-quest'
        : 'steady';

  return {
    updatedObjective: String(parsed.updatedObjective ?? input.autonomy.currentObjective).slice(0, 220),
    personalQuestTitle: String(parsed.personalQuestTitle ?? input.autonomy.personalQuestTitle).slice(0, 90),
    personalQuestGoal: String(parsed.personalQuestGoal ?? input.autonomy.personalQuestGoal).slice(0, 220),
    breakoffDesireDelta: Math.max(-35, Math.min(35, Number(parsed.breakoffDesireDelta) || 0)),
    wantsToBreakOff: Boolean(parsed.wantsToBreakOff),
    preferredOrderType: safeOrder,
    preferredZoneId: safeZone,
    stealthRiskNote: String(parsed.stealthRiskNote ?? '').slice(0, 180),
    inCharacterQuote: String(parsed.inCharacterQuote ?? '').slice(0, 220),
    greedScore: Math.max(0, Math.min(100, Math.round(Number(parsed.greedScore) || 0))),
    loyaltyTension: Math.max(0, Math.min(100, Math.round(Number(parsed.loyaltyTension) || 0))),
    personalQuestUrgency: Math.max(0, Math.min(100, Math.round(Number(parsed.personalQuestUrgency) || 0))),
    splitTriggerCategory: safeTrigger,
    reasoning: String(parsed.reasoning ?? '').slice(0, 240),
  };
}

export async function evaluateCrewMemberAgent(input: CrewEvaluateAgentInput) {
  const ai = getGeminiClient();
  const zoneIds = input.island.zones.map((z) => z.id);

  const prompt = [
    `You are the autonomous RPG AI mind of pirate crewmate ${input.crewMember.name} ("${input.crewMember.epithet}", role: ${input.crewMember.role}).`,
    `Bio: ${input.crewMember.bio}`,
    `Motive trait: ${input.autonomy.motiveTrait} (tempted by: ${input.autonomy.temptationTag}).`,
    `Backstory side-quest resolved: ${input.autonomy.backstoryResolved ? 'YES (deeply loyal)' : 'NO (unfinished personal business—strong urge to break off if an opportunity appears!)'}.`,
    `Current Loyalty: ${input.crewMember.loyalty}/100. Current Break-Off Desire: ${input.autonomy.breakoffDesire}/100. Stealth Discipline: ${input.autonomy.stealthDiscipline}/100.`,
    `Current Personal Quest: "${input.autonomy.personalQuestTitle}" — ${input.autonomy.personalQuestGoal}`,
    `Current Island: ${input.island.name} (${input.island.seasonLabel}, control: ${input.island.factionControl}).`,
    `Island Districts: ${input.island.zones.map((z) => `${z.id} (${z.name}, season=${z.season}, stealthRisk=${z.stealthRisk}, temptations=${z.temptationTags.join('/')})`).join('; ')}`,
    `Party Stealth Cover: ${input.stealthCover}/100. Crew Main Objective: ${input.crewMainObjective}.`,
    ``,
    `Evaluate three specific psychological drivers (0-100 each):`,
    `1. greedScore: How strongly nearby gold, contraband, or plunder tempts them right now.`,
    `2. loyaltyTension: Friction with the Captain's orders or unresolved trust (higher when loyalty is low or backstory is unresolved).`,
    `3. personalQuestUrgency: How urgently their active personal side quest pulls them away on this island.`,
    `Choose splitTriggerCategory from [greed, personal-quest, loyalty-rift, steady].`,
    `If greedScore >= 70, personalQuestUrgency >= 72, or loyaltyTension >= 70 (especially with unresolved backstory and matching district temptations), strongly consider wantsToBreakOff=true (which may jeopardize party stealth!).`,
    `Return strict JSON matching the schema. Pick preferredZoneId only from [${zoneIds.join(', ')}] and preferredOrderType only from [${VALID_ORDERS.join(', ')}].`,
  ].join('\n');

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          updatedObjective: { type: Type.STRING },
          personalQuestTitle: { type: Type.STRING },
          personalQuestGoal: { type: Type.STRING },
          breakoffDesireDelta: { type: Type.INTEGER },
          wantsToBreakOff: { type: Type.BOOLEAN },
          preferredOrderType: { type: Type.STRING },
          preferredZoneId: { type: Type.STRING },
          stealthRiskNote: { type: Type.STRING },
          inCharacterQuote: { type: Type.STRING },
          greedScore: { type: Type.INTEGER },
          loyaltyTension: { type: Type.INTEGER },
          personalQuestUrgency: { type: Type.INTEGER },
          splitTriggerCategory: { type: Type.STRING },
          reasoning: { type: Type.STRING },
        },
        required: [
          'updatedObjective',
          'personalQuestTitle',
          'personalQuestGoal',
          'breakoffDesireDelta',
          'wantsToBreakOff',
          'preferredOrderType',
          'preferredZoneId',
          'stealthRiskNote',
          'inCharacterQuote',
          'greedScore',
          'loyaltyTension',
          'personalQuestUrgency',
          'splitTriggerCategory',
          'reasoning',
        ],
      },
    },
  });

  const rawText = response.text;
  if (!rawText) {
    throw new Error('Gemini Crew Agent returned an empty response.');
  }
  const parsed = JSON.parse(rawText) as Record<string, unknown>;
  return sanitizeEvaluation(parsed, input, zoneIds);
}

export async function evaluateCrewRosterAgent(input: {
  members: CrewEvaluateAgentInput[];
}) {
  const ai = getGeminiClient();
  if (input.members.length === 0) {
    return { evaluations: [] };
  }
  const first = input.members[0];
  const zoneIds = first.island.zones.map((z) => z.id);

  const rosterSummary = input.members
    .map((m) =>
      [
        `- crewId=${m.crewMember.id} | ${m.crewMember.name} ("${m.crewMember.epithet}", role=${m.crewMember.role})`,
        `  Motive=${m.autonomy.motiveTrait}, TemptedBy=${m.autonomy.temptationTag}, BackstoryResolved=${m.autonomy.backstoryResolved ? 'YES' : 'NO'}`,
        `  Loyalty=${m.crewMember.loyalty}/100, BreakOffDesire=${m.autonomy.breakoffDesire}/100, StealthDiscipline=${m.autonomy.stealthDiscipline}/100`,
        `  PersonalQuest="${m.autonomy.personalQuestTitle}" (${m.autonomy.personalQuestGoal})`,
        `  CurrentObjective="${m.autonomy.currentObjective}"`,
      ].join('\n'),
    )
    .join('\n');

  const prompt = [
    `You are the Crew Autonomy Director AI for a One Piece x Baldur's Gate 3 pirate RPG.`,
    `Island: ${first.island.name} (${first.island.seasonLabel}, control=${first.island.factionControl}).`,
    `Party Stealth Cover: ${first.stealthCover}/100. Crew Main Objective: ${first.crewMainObjective}.`,
    `Districts: ${first.island.zones.map((z) => `${z.id} (${z.name}, season=${z.season}, risk=${z.stealthRisk}, temptations=${z.temptationTags.join('/')})`).join('; ')}`,
    ``,
    `Evaluate EACH recruited crewmate below for greed (greedScore 0-100), loyalty friction (loyaltyTension 0-100), and active personal side-quest urgency (personalQuestUrgency 0-100).`,
    `Coordinate across the crew so it feels alive: greedy or unresolved-backstory crewmates tempted by nearby districts should be prime candidates for wantsToBreakOff=true (potentially jeopardizing stealth), while loyal/resolved crew hold steady unless their personal quest is right here.`,
    rosterSummary,
    ``,
    `Return one evaluation per crewId in evaluations[]. Use splitTriggerCategory from [greed, personal-quest, loyalty-rift, steady], preferredOrderType from [${VALID_ORDERS.join(', ')}], and preferredZoneId from [${zoneIds.join(', ')}].`,
  ].join('\n');

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          evaluations: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                crewId: { type: Type.STRING },
                updatedObjective: { type: Type.STRING },
                personalQuestTitle: { type: Type.STRING },
                personalQuestGoal: { type: Type.STRING },
                breakoffDesireDelta: { type: Type.INTEGER },
                wantsToBreakOff: { type: Type.BOOLEAN },
                preferredOrderType: { type: Type.STRING },
                preferredZoneId: { type: Type.STRING },
                stealthRiskNote: { type: Type.STRING },
                inCharacterQuote: { type: Type.STRING },
                greedScore: { type: Type.INTEGER },
                loyaltyTension: { type: Type.INTEGER },
                personalQuestUrgency: { type: Type.INTEGER },
                splitTriggerCategory: { type: Type.STRING },
                reasoning: { type: Type.STRING },
              },
              required: [
                'crewId',
                'updatedObjective',
                'personalQuestTitle',
                'personalQuestGoal',
                'breakoffDesireDelta',
                'wantsToBreakOff',
                'preferredOrderType',
                'preferredZoneId',
                'stealthRiskNote',
                'inCharacterQuote',
                'greedScore',
                'loyaltyTension',
                'personalQuestUrgency',
                'splitTriggerCategory',
                'reasoning',
              ],
            },
          },
        },
        required: ['evaluations'],
      },
    },
  });

  const rawText = response.text;
  if (!rawText) {
    throw new Error('Gemini Roster Agent returned an empty response.');
  }
  const parsed = JSON.parse(rawText) as { evaluations?: Array<Record<string, unknown>> };
  const rawList = Array.isArray(parsed.evaluations) ? parsed.evaluations : [];
  const memberById = new Map(input.members.map((m) => [m.crewMember.id, m]));

  const evaluations = rawList
    .map((entry) => {
      const crewId = String(entry.crewId ?? '');
      const memberInput = memberById.get(crewId);
      if (!memberInput) return null;
      return {
        crewId,
        ...sanitizeEvaluation(entry, memberInput, zoneIds),
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  return { evaluations };
}

export async function conductCaptainCrewDialogue(input: CrewTalkAgentInput) {
  const ai = getGeminiClient();
  const zoneIds = input.island.zones.map((z) => z.id);
  const historyText = (input.recentHistory ?? [])
    .slice(-4)
    .map((h) => `${h.speaker === 'captain' ? 'Captain Rowan' : input.crewMember.name}: ${h.text}`)
    .join('\n');

  const prompt = [
    `You are roleplaying pirate crewmate ${input.crewMember.name} ("${input.crewMember.epithet}", role: ${input.crewMember.role}) in a One Piece x Baldur's Gate 3 RPG.`,
    `Bio: ${input.crewMember.bio}`,
    `Motive: ${input.autonomy.motiveTrait} (tempted by: ${input.autonomy.temptationTag}).`,
    `Backstory resolved: ${input.autonomy.backstoryResolved ? 'YES' : 'NO (unresolved personal quest makes them independent & reluctant to obey orders that clash with their personal goal)'}.`,
    `Loyalty: ${input.crewMember.loyalty}/100. Break-Off Desire: ${input.autonomy.breakoffDesire}/100. Stealth Cover: ${input.stealthCover}/100.`,
    `Personal Quest: "${input.autonomy.personalQuestTitle}" — ${input.autonomy.personalQuestGoal}`,
    `Current Island: ${input.island.name} (${input.island.seasonLabel}).`,
    `Districts: ${input.island.zones.map((z) => `${z.id} (${z.name}, ${z.season}, risk=${z.stealthRisk})`).join('; ')}`,
    historyText ? `Recent conversation:\n${historyText}` : '',
    `Captain Rowan says: "${input.captainMessage}"`,
    input.proposedOrderType
      ? `Captain proposed field order: ${input.proposedOrderType} (target zone: ${input.targetZoneId || 'crewmate choice'}).`
      : 'No explicit order button clicked — respond naturally and recommend an order if Captain asked them to split off or hold position.',
    ``,
    `Respond in character (1-3 punchy sentences). Decide if they accept immediately (acceptedOrder=true) or push back requiring a D&D Persuasion check (acceptedOrder=false, persuasionDc between 10 and 16).`,
    `Pick recommendedOrderType only from [${VALID_ORDERS.join(', ')}] and recommendedZoneId only from [${zoneIds.join(', ')}].`,
  ]
    .filter(Boolean)
    .join('\n');

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          reply: { type: Type.STRING },
          acceptedOrder: { type: Type.BOOLEAN },
          persuasionDc: { type: Type.INTEGER },
          breakoffDesireDelta: { type: Type.INTEGER },
          loyaltyDelta: { type: Type.INTEGER },
          updatedObjective: { type: Type.STRING },
          recommendedOrderType: { type: Type.STRING },
          recommendedZoneId: { type: Type.STRING },
        },
        required: [
          'reply',
          'acceptedOrder',
          'persuasionDc',
          'breakoffDesireDelta',
          'loyaltyDelta',
          'updatedObjective',
          'recommendedOrderType',
          'recommendedZoneId',
        ],
      },
    },
  });

  const rawText = response.text;
  if (!rawText) {
    throw new Error('Gemini Crew Talk Agent returned an empty response.');
  }
  const parsed = JSON.parse(rawText) as Record<string, unknown>;
  const safeOrder =
    typeof parsed.recommendedOrderType === 'string' && VALID_ORDERS.includes(parsed.recommendedOrderType)
      ? parsed.recommendedOrderType
      : input.proposedOrderType && VALID_ORDERS.includes(input.proposedOrderType)
        ? input.proposedOrderType
        : 'follow';
  const safeZone =
    typeof parsed.recommendedZoneId === 'string' && zoneIds.includes(parsed.recommendedZoneId)
      ? parsed.recommendedZoneId
      : input.targetZoneId && zoneIds.includes(input.targetZoneId)
        ? input.targetZoneId
        : zoneIds[0] ?? '';

  return {
    reply: String(parsed.reply ?? '').slice(0, 360),
    acceptedOrder: Boolean(parsed.acceptedOrder),
    persuasionDc: Math.max(8, Math.min(18, Number(parsed.persuasionDc) || 12)),
    breakoffDesireDelta: Math.max(-30, Math.min(30, Number(parsed.breakoffDesireDelta) || 0)),
    loyaltyDelta: Math.max(-10, Math.min(12, Number(parsed.loyaltyDelta) || 0)),
    updatedObjective: String(parsed.updatedObjective ?? input.autonomy.currentObjective).slice(0, 220),
    recommendedOrderType: safeOrder,
    recommendedZoneId: safeZone,
  };
}

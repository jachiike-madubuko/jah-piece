export type StorySpeakerCrew = {
  id: string;
  name: string;
  role: string;
  recruited: boolean;
};

export type StorySpeakerPresence =
  | { kind: 'nobody' }
  | { kind: 'crewmate'; crewId: string }
  | { kind: 'waiting-recruit'; crewId: string }
  | { kind: 'stand-in'; speaker: string; crewId?: string };

/** Who stands at a story marker. Match speakers to crew by name; story.json has no crew IDs. */
export function resolveStorySpeaker(
  beat: { id: string; speaker: string },
  crew: StorySpeakerCrew[],
  activeCrewId: string,
): StorySpeakerPresence {
  const active = crew.find((c) => c.id === activeCrewId);
  const captain = crew.find((c) => c.role === 'captain');
  if (beat.speaker === active?.name || beat.speaker === captain?.name) {
    return { kind: 'nobody' };
  }

  const match = crew.find((c) => c.name === beat.speaker);
  if (match) {
    if (match.recruited) return { kind: 'crewmate', crewId: match.id };
    if (beat.id === 'beat-wc-flashback') return { kind: 'waiting-recruit', crewId: match.id };
    return { kind: 'stand-in', speaker: beat.speaker, crewId: match.id };
  }

  return { kind: 'stand-in', speaker: beat.speaker };
}

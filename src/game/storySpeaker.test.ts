import test from 'node:test';
import assert from 'node:assert/strict';
import { createSeedDatabase } from '../data/database';
import { resolveStorySpeaker } from './storySpeaker';

const db = createSeedDatabase();
const beats = db.story!.beats;

function crewWith(recruitedIds: string[]) {
  return db.crew.map((c) => ({ ...c, recruited: recruitedIds.includes(c.id) || c.role === 'captain' }));
}

const START = crewWith([]);
const WITH_KAELEN = crewWith(['kaelen-voss']);
const WITH_MIRA = crewWith(['mira-solis']);
const WITH_LYRA = crewWith(['lyra-chord']);

test('the captain, or whoever is being played, returns nobody', () => {
  const captainBeat = beats.find((b) => b.speaker === 'Capt Jahffy')!;
  assert.deepEqual(resolveStorySpeaker(captainBeat, START, 'capt-rowan'), { kind: 'nobody' });
  const kaelenBeat = beats.find((b) => b.id === 'beat-wc-meet-wound')!;
  assert.deepEqual(resolveStorySpeaker(kaelenBeat, WITH_KAELEN, 'kaelen-voss'), { kind: 'nobody' });
});

test('all 17 beats give the expected speaker body with Kaelen unrecruited', () => {
  const expected: Record<string, ReturnType<typeof resolveStorySpeaker>> = {
    'beat-wc-land': { kind: 'stand-in', speaker: 'Harbor Keeper Eldon' },
    'beat-wc-meet-wound': { kind: 'stand-in', speaker: 'Kaelen Voss', crewId: 'kaelen-voss' },
    'beat-wc-split-setback': { kind: 'stand-in', speaker: 'Levy Captain Marrow' },
    'beat-wc-flashback': { kind: 'waiting-recruit', crewId: 'kaelen-voss' },
    'beat-wc-captain-fight': { kind: 'nobody' },
    'beat-wc-resolution': { kind: 'stand-in', speaker: 'Harbor Keeper Eldon' },
    'beat-wc-feast-react': { kind: 'stand-in', speaker: 'Lyra Chord', crewId: 'lyra-chord' },
    'beat-wc-departure': { kind: 'nobody' },
    'beat-ss-land': { kind: 'stand-in', speaker: 'Mira Solis', crewId: 'mira-solis' },
    'beat-ss-split-ambush': { kind: 'stand-in', speaker: 'Captain Redwake' },
    'beat-ss-parallel-fight': { kind: 'nobody' },
    'beat-ss-resolution': { kind: 'stand-in', speaker: 'Mira Solis', crewId: 'mira-solis' },
    'beat-ss-departure': { kind: 'stand-in', speaker: 'Mira Solis', crewId: 'mira-solis' },
    'beat-bs-land-split': { kind: 'stand-in', speaker: 'Commander Vane' },
    'beat-bs-captain-fight': { kind: 'nobody' },
    'beat-bs-resolution-feast': { kind: 'nobody' },
    'beat-bs-departure': { kind: 'nobody' },
  };
  assert.equal(beats.length, 17);
  for (const beat of beats) {
    assert.deepEqual(resolveStorySpeaker(beat, START, 'capt-rowan'), expected[beat.id], beat.id);
  }
});

test('all 17 beats give the expected speaker body with Kaelen recruited', () => {
  const expected: Record<string, ReturnType<typeof resolveStorySpeaker>> = {
    'beat-wc-land': { kind: 'stand-in', speaker: 'Harbor Keeper Eldon' },
    'beat-wc-meet-wound': { kind: 'crewmate', crewId: 'kaelen-voss' },
    'beat-wc-split-setback': { kind: 'stand-in', speaker: 'Levy Captain Marrow' },
    'beat-wc-flashback': { kind: 'crewmate', crewId: 'kaelen-voss' },
    'beat-wc-captain-fight': { kind: 'nobody' },
    'beat-wc-resolution': { kind: 'stand-in', speaker: 'Harbor Keeper Eldon' },
    'beat-wc-feast-react': { kind: 'stand-in', speaker: 'Lyra Chord', crewId: 'lyra-chord' },
    'beat-wc-departure': { kind: 'nobody' },
    'beat-ss-land': { kind: 'stand-in', speaker: 'Mira Solis', crewId: 'mira-solis' },
    'beat-ss-split-ambush': { kind: 'stand-in', speaker: 'Captain Redwake' },
    'beat-ss-parallel-fight': { kind: 'nobody' },
    'beat-ss-resolution': { kind: 'stand-in', speaker: 'Mira Solis', crewId: 'mira-solis' },
    'beat-ss-departure': { kind: 'stand-in', speaker: 'Mira Solis', crewId: 'mira-solis' },
    'beat-bs-land-split': { kind: 'stand-in', speaker: 'Commander Vane' },
    'beat-bs-captain-fight': { kind: 'nobody' },
    'beat-bs-resolution-feast': { kind: 'nobody' },
    'beat-bs-departure': { kind: 'nobody' },
  };
  for (const beat of beats) {
    assert.deepEqual(resolveStorySpeaker(beat, WITH_KAELEN, 'capt-rowan'), expected[beat.id], beat.id);
  }
});

test('a recruited Mira or Lyra is held at the marker instead of a stand-in', () => {
  const mira = beats.find((b) => b.id === 'beat-ss-land')!;
  const lyra = beats.find((b) => b.id === 'beat-wc-feast-react')!;
  assert.deepEqual(resolveStorySpeaker(mira, WITH_MIRA, 'capt-rowan'), { kind: 'crewmate', crewId: 'mira-solis' });
  assert.deepEqual(resolveStorySpeaker(lyra, WITH_LYRA, 'capt-rowan'), { kind: 'crewmate', crewId: 'lyra-chord' });
});

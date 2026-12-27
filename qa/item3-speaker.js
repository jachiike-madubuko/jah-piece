// REQ-005: exactly one speaker body at the scene. Six beats have no body today.
const SIX = [
  'beat-wc-land',
  'beat-wc-resolution',
  'beat-wc-feast-react',
  'beat-ss-land',
  'beat-ss-resolution',
  'beat-ss-departure',
];

const forceBeat = (id) =>
  page.evaluate(async (id) => {
    const { useGameStore } = await __mod('/src/game/store.ts');
    const { getBeatWorldAnchor } = await __mod('/src/game/variations.ts');
    const { simWorld: w } = await __mod('/src/game/simState.ts');
    const s = useGameStore.getState();
    const beat = s.db.story.beats.find((b) => b.id === id);
    const beatStates = { ...s.story.beatStates };
    for (const b of s.db.story.beats) {
      beatStates[b.id] = {
        ...(beatStates[b.id] ?? { status: 'locked' }),
        status: b.id === id ? 'available' : b.order < beat.order && b.arcId === beat.arcId ? 'completed' : beatStates[b.id]?.status ?? 'locked',
      };
    }
    useGameStore.setState({
      story: { ...s.story, activeArcId: beat.arcId, beatStates },
      currentIslandId: beat.locationIslandId,
      unlockedIslands: [...new Set([...s.unlockedIslands, beat.locationIslandId])],
    });
    const a = getBeatWorldAnchor(useGameStore.getState().db, beat);
    w.playerPos.x = a.x;
    w.playerPos.z = a.z - 3.2;
    w.playerPos.y = 2;
    w.cameraYaw = 0;
    w.autoTriggerCooldown = 999;
    useGameStore.getState().closeStoryBeatModal();
    return a;
  }, id);

await qa.title();
await qa.startGame();
await qa.closeScene();
await page.evaluate(async () => {
  (await __mod('/src/game/simState.ts')).simWorld.autoTriggerCooldown = 999;
});

for (const id of SIX) {
  await forceBeat(id);
  await qa.wait(1200);
  await qa.closeScene();
  await qa.shot(`3-REQ-005-${id}`);
  qa.check(`${id} screenshot saved`, id, 'screenshot', true);
}

await page.evaluate(async () => {
  (await __mod('/src/game/store.ts')).useGameStore.getState().recruitCrewMember('kaelen-voss');
});
await forceBeat('beat-wc-flashback');
await qa.wait(600);
await qa.closeScene();
const held = await page.evaluate(async () => {
  const { simWorld: w } = await __mod('/src/game/simState.ts');
  const { getBeatWorldAnchor } = await __mod('/src/game/variations.ts');
  const s = (await __mod('/src/game/store.ts')).useGameStore.getState();
  const beat = s.db.story.beats.find((b) => b.id === 'beat-wc-flashback');
  const a = getBeatWorldAnchor(s.db, beat);
  const c = w.companions['kaelen-voss'];
  return c ? Math.hypot(c.x - a.x, c.z - a.z) : 99;
});
qa.check('Recruited Kaelen waits at the flashback marker', `${held.toFixed(1)} m`, 'within 1.5 m', held < 1.5);
await qa.shot('3-REQ-005-kaelen');

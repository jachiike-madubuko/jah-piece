// REQ-005: all 17 beats can be started with Triangle and finished. Campaign drawer still opens a beat.
await qa.title();
await qa.startGame();
await qa.closeScene();
await qa.wait(300);

const ids = await page.evaluate(async () => {
  const s = (await __mod('/src/game/store.ts')).useGameStore.getState();
  return s.db.story.beats.map((b) => b.id);
});

for (const id of ids) {
  if (id === 'beat-bs-land-split') {
    await page.evaluate(async () => {
      const { useGameStore } = await __mod('/src/game/store.ts');
      const s = useGameStore.getState();
      s.recruitCrewMember('mira-solis');
      s.decipherPoneglyph('clue-saltspire-cipher');
    });
    await qa.wait(200);
  }
  const opened = await page.evaluate(async (id) => {
    const { useGameStore } = await __mod('/src/game/store.ts');
    const { getBeatWorldAnchor } = await __mod('/src/game/variations.ts');
    const { getActiveStoryBeat } = await __mod('/src/game/storyEngine.ts');
    const { simWorld: w } = await __mod('/src/game/simState.ts');
    const s = useGameStore.getState();
    const beat = s.db.story.beats.find((b) => b.id === id);
    const active = getActiveStoryBeat(s.db, s.story);
    if (!active || active.id !== id) return { ok: false, reason: `active ${active?.id ?? 'none'}` };
    useGameStore.setState({
      currentIslandId: beat.locationIslandId,
      unlockedIslands: [...new Set([...s.unlockedIslands, beat.locationIslandId])],
      isSailing: false,
      phase: 'playing',
    });
    const a = getBeatWorldAnchor(s.db, beat);
    w.playerPos.x = a.x;
    w.playerPos.z = a.z - 2.4;
    w.playerPos.y = 2;
    return { ok: true };
  }, id);
  await qa.wait(450);
  await qa.press(BTN.TRIANGLE);
  await qa.wait(300);
  let scene = (await qa.state()).scene;
  if (scene !== id) {
    qa.check(`Start ${id}`, `${opened.reason ?? scene ?? 'none'}`, id, false);
    continue;
  }
  const finished = await page.evaluate(async (id) => {
    const { useGameStore } = await __mod('/src/game/store.ts');
    const s = useGameStore.getState();
    const beat = s.db.story.beats.find((b) => b.id === id);
    if (beat.encounterId && !s.clearedEncounters.includes(beat.encounterId)) {
      useGameStore.setState({ clearedEncounters: [...s.clearedEncounters, beat.encounterId] });
    }
    const fresh = useGameStore.getState();
    const choice = beat.choices.find((c) => c) ?? null;
    const ok = fresh.completeStoryBeat(id, choice?.id);
    return { ok, status: useGameStore.getState().story.beatStates[id]?.status };
  }, id);
  qa.check(`Finish ${id}`, `${finished.status}`, 'completed', finished.ok && finished.status === 'completed');
}

await page.evaluate(async () => {
  const { useGameStore } = await __mod('/src/game/store.ts');
  useGameStore.getState().resetNewVoyage();
  useGameStore.getState().startGame(true);
  useGameStore.getState().skipTutorial();
});
await qa.wait(600);
await qa.closeScene();
await page.evaluate(async () => {
  (await __mod('/src/game/store.ts')).useGameStore.getState().setActivePanel('story');
});
await qa.wait(300);
await page.getByTestId('campaign-play-next-beat-btn').click();
await qa.wait(300);
qa.check('Campaign drawer still opens a beat', (await qa.state()).scene ?? 'none', 'beat-wc-land', (await qa.state()).scene === 'beat-wc-land');

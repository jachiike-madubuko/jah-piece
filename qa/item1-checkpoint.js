// Checkpoint after item 1: pause and resume in exploration, sailing and a fight, and the game still gets its buttons.
const act = (name) =>
  page.evaluate(async (name) => {
    const s = (await __mod('/src/game/store.ts')).useGameStore.getState();
    if (name === 'sail') {
      // Boarding from an unfriendly island starts an escape instead, so put the player straight at the helm
      (await __mod('/src/game/store.ts')).useGameStore.setState({ isSailing: true });
    } else if (name === 'fight') s.startCombatEncounter(s.db.encounters[0].id);
    else s.startPvpMatch();
    return (await __mod('/src/game/store.ts')).useGameStore.getState().isSailing;
  }, name);
async function pauseAndResume(label) {
  const a = (await qa.state()).phase;
  await qa.press(BTN.OPTIONS);
  await qa.wait(250);
  const b = (await qa.state()).phase;
  await qa.press(BTN.OPTIONS);
  await qa.wait(250);
  const c = (await qa.state()).phase;
  qa.check(`${label}: Options pauses, then resumes`, `${a} > ${b} > ${c}`, 'playing > paused > playing', a === 'playing' && b === 'paused' && c === 'playing');
}
await qa.title();
await qa.startGame();
await qa.closeScene();
await qa.wait(300);
await pauseAndResume('Exploring');
const before = await qa.state();
await qa.stick(0, -1);
await qa.wait(600);
await qa.stick(0, 0);
const after = await qa.state();
qa.check('Exploring: the stick still walks', `${(after.walked - before.walked).toFixed(1)} m`, 'more than 1 m', after.walked - before.walked > 1);
qa.check('Ship boarded', await act('sail'), true, await page.evaluate(async () => (await __mod('/src/game/store.ts')).useGameStore.getState().isSailing));
await qa.wait(400);
await qa.closeScene();
await pauseAndResume('Sailing');
await page.evaluate(async () => (await __mod('/src/game/store.ts')).useGameStore.setState({ isSailing: false }));
await act('fight');
await qa.wait(900);
await qa.hold(BTN.CIRCLE, true);
const dodge = (await qa.state()).dashing;
await qa.hold(BTN.CIRCLE, false);
qa.check('Fight: Circle still dodges', dodge, true, dodge);
await pauseAndResume('Fight');
await act('arena');
await qa.wait(900);
await qa.press(BTN.OPTIONS);
await qa.wait(250);
const paused = (await qa.state()).phase;
await qa.press(BTN.CIRCLE);
await qa.wait(250);
qa.check('Battle Arena: Options pauses, Circle resumes', `${paused} > ${(await qa.state()).phase}`, 'paused > playing', paused === 'paused' && (await qa.state()).phase === 'playing');

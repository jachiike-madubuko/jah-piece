// REQ-001: the controller can operate and leave the Controls screen from every place that opens it.
// Parts: menus, arena. Runs both when no part is named.
const modalOpen = () => qa.has('controls-remapper-modal');
const store = (fn, arg) =>
  page.evaluate(async ([src, arg]) => {
    const { useGameStore } = await __mod('/src/game/store.ts');
    return (0, eval)(`(${src})`)(useGameStore.getState(), arg);
  }, [fn.toString(), arg]);

/** Opens Controls from `opener`, walks it with the controller, closes it with Circle, and checks focus and the screen beneath. */
async function visit(label, opener, expectFocusBack) {
  await page.getByTestId(opener).first().click();
  await qa.wait(300);
  const start = await qa.state();
  const seen = [];
  for (const b of [BTN.DOWN, BTN.DOWN, BTN.DOWN, BTN.DOWN, BTN.LEFT]) {
    await qa.press(b);
    seen.push((await qa.focus()).text);
  }
  await qa.stick(0, 1);
  await qa.wait(120);
  await qa.stick(0, 0);
  await qa.wait(80);
  seen.push((await qa.focus()).text);
  await qa.press(BTN.TRIANGLE);
  await qa.press(BTN.R2);
  await qa.press(BTN.OPTIONS);
  const stillOpen = await modalOpen();
  await qa.hold(BTN.CIRCLE, true);
  await qa.wait(300);
  const closed = !(await modalOpen());
  const end = await qa.state();
  await qa.hold(BTN.CIRCLE, false);
  await qa.wait(150);
  qa.check(`${label}: D-pad and stick move the highlight`, `${new Set(seen).size} spots`, '4 or more spots', new Set(seen).size >= 4);
  qa.check(`${label}: other buttons do not close it, Circle does`, `${stillOpen} / ${closed}`, 'true / true', stillOpen && closed);
  const walked = end.walked - start.walked;
  qa.check(
    `${label}: nothing underneath reacts`,
    `${start.phase} -> ${end.phase}, walked ${walked.toFixed(2)} m, dodged ${end.dashing}`,
    'same phase, 0 m, no dodge',
    start.phase === end.phase && walked === 0 && !end.dashing,
  );
  if (expectFocusBack) {
    const f = await qa.focus();
    qa.check(`${label}: highlight returns to the button that opened it`, f.testId ?? f.text ?? 'nothing', opener, f.testId === opener);
  }
}

await qa.title();
if (QA_PART !== 'arena') {
await visit('Title', 'title-controls-btn', true);

// X works on a control: leave with the Done button
await page.getByTestId('title-controls-btn').click();
await qa.wait(300);
await page.getByTestId('controls-close-btn').focus();
await qa.press(BTN.X);
qa.check('X activates the highlighted control', (await modalOpen()) ? 'still open' : 'Done closed it', 'Done closed it', !(await modalOpen()));

// Import box opens and backs out one level at a time
await page.getByTestId('title-controls-btn').click();
await qa.wait(300);
await page.getByTestId('controls-import-toggle-btn').focus();
await qa.press(BTN.X);
const importShown = await qa.has('controls-import-drawer');
await qa.press(BTN.CIRCLE);
const afterOne = [await qa.has('controls-import-drawer'), await modalOpen()];
await qa.press(BTN.CIRCLE);
qa.check('Circle backs out of Import, then out of Controls', JSON.stringify([importShown, ...afterOne, await modalOpen()]), '[true,false,true,false]',
  importShown && !afterOne[0] && afterOne[1] && !(await modalOpen()));

// Escape still works, one level at a time
await page.getByTestId('title-controls-btn').click();
await qa.wait(300);
await page.getByTestId('controls-import-toggle-btn').click();
await qa.wait(150);
await page.keyboard.press('Escape');
await qa.wait(150);
const esc1 = [await qa.has('controls-import-drawer'), await modalOpen()];
await page.keyboard.press('Escape');
await qa.wait(150);
qa.check('Escape does the same', JSON.stringify([...esc1, await modalOpen()]), '[false,true,false]', !esc1[0] && esc1[1] && !(await modalOpen()));

// Slate menu, opened with Options in the game
await qa.startGame();
await qa.closeScene();
await qa.wait(400);
await qa.press(BTN.OPTIONS);
await qa.wait(500);
if (!(await qa.has('pause-controls-btn'))) for (let i = 0; i < 4 && !(await qa.has('pause-controls-btn')); i++) await qa.press(BTN.R1);
await visit('Slate menu', 'pause-controls-btn', true);
await qa.press(BTN.OPTIONS);
await qa.wait(300);
qa.check('Slate menu: Options resumes the game', (await qa.state()).phase, 'playing', (await qa.state()).phase === 'playing');
}

// Battle Arena HUD and its pause screen
if (QA_PART !== 'menus') {
if (QA_PART) {
  await qa.startGame();
  await qa.closeScene();
  await qa.wait(400);
}
await store((s) => s.startPvpMatch());
await qa.wait(1200);
await visit('Arena HUD', 'pvp-hud-controls-btn', false);
await store((s) => s.pauseGame());
await qa.wait(400);
await visit('Arena pause', 'pause-controls-btn', true);
}

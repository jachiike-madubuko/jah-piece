// REQ-001 rebinding edges, REQ-002 debug UI removed, REQ-003 highlight always visible.
const label = (id) => page.getByTestId(id).innerText();
const at = async () => (await qa.focus()).testId;
await qa.title();
await page.getByTestId('title-controls-btn').click();
await qa.wait(300);

// --- 1.2 Recording a new button
const dodge = 'rebind-gp-dodge';
const original = await label(dodge);
await page.getByTestId(dodge).focus();
await qa.hold(BTN.X, true); // hold it, as a thumb does
await qa.wait(250);
const waiting = await label(dodge);
await qa.hold(BTN.X, false);
await qa.wait(150);
qa.check('X starts recording and is not recorded itself', waiting, 'Press PS5 button…', waiting.startsWith('Press PS5') && (await label(dodge)).startsWith('Press PS5'));
await qa.hold(BTN.L1, true);
await qa.wait(250);
const held = await at();
await qa.hold(BTN.L1, false);
await qa.wait(150);
qa.check('L1 is recorded', await label(dodge), 'L1', (await label(dodge)) === 'L1');
qa.check('Highlight is on the rebound row', `${held} / ${await at()}`, dodge, held === dodge && (await at()) === dodge);
await qa.press(BTN.X);
await qa.hold(BTN.CIRCLE, true);
await qa.wait(300);
await qa.hold(BTN.CIRCLE, false);
await qa.wait(150);
qa.check('Circle can be recorded without closing the screen', `${await label(dodge)}, open ${await qa.has('controls-remapper-modal')}`, `${original}, open true`,
  (await label(dodge)) === original && (await qa.has('controls-remapper-modal')));

// Keyboard column, entered by controller with no keyboard at hand
const kb = 'rebind-kb-dodge';
const key = await label(kb);
await page.getByTestId(kb).focus();
await qa.press(BTN.X);
const asking = await label(kb);
await qa.press(BTN.CIRCLE);
qa.check('Circle backs out of recording a key', `${asking} -> ${await label(kb)}, at ${await at()}`, `Press key… -> ${key}, at ${kb}`,
  asking === 'Press key…' && (await label(kb)) === key && (await at()) === kb && (await qa.has('controls-remapper-modal')));
await page.getByTestId(kb).click();
await qa.wait(100);
await page.keyboard.press('z');
await qa.wait(150);
qa.check('A key can still be recorded', await label(kb), 'Z', (await label(kb)) === 'Z');

// --- 1.3 Debug UI
const text = await page.getByTestId('controls-remapper-modal').innerText();
const leftovers = ['Debug', 'Press buttons to test', 'LS 0.0', 'RS 0.0', 'Diagnostics'].filter((s) => text.includes(s));
qa.check('No debugging UI', leftovers.join(', ') || 'none', 'none', leftovers.length === 0);
qa.check('Controller name shows', text.includes('DualSense Wireless Controller'), 'true', text.includes('DualSense Wireless Controller'));
await page.getByTestId('preset-btn-ps5_souls_tactical').click();
await qa.wait(100);
const souls = await label(dodge);
await page.getByTestId('controls-invert-y-btn').click();
await page.getByTestId('controls-deadzone-slider').fill('0.2');
const saved = await page.evaluate(async () => {
  const s = (await __mod('/src/game/input.ts')).inputController.getControlSettings();
  return { preset: s.presetId, invert: s.invertLookY, dead: s.stickDeadzone };
});
qa.check('Presets, invert and sliders still save', JSON.stringify({ souls, ...saved }), 'souls layout, inverted, 0.2', saved.invert && Math.abs(saved.dead - 0.2) < 0.011);
await qa.shot('1-REQ-002-connected');
await page.setViewportSize({ width: 390, height: 844 });
await qa.wait(200);
await qa.shot('1-REQ-002-phone');
await page.setViewportSize({ width: 964, height: 720 });
await page.getByTestId('controls-close-btn').click();
await qa.wait(200);

// --- 1.4 Highlight
const rings = () =>
  page.evaluate(() => [...document.querySelectorAll('button,select,input')].filter((e) => e.getBoundingClientRect().width > 0 && getComputedStyle(e).outlineStyle !== 'none' && parseFloat(getComputedStyle(e).outlineWidth) >= 2).length);
await page.mouse.click(700, 450);
await qa.press(BTN.RIGHT);
const n1 = await rings();
qa.check('Title: D-pad after a mouse click shows one ring', n1, 1, n1 === 1);
await page.getByTestId('title-controls-btn').click();
await qa.wait(200);
await page.getByTestId('controls-close-btn').click();
await qa.wait(200);
await qa.press(BTN.UP);
const n2 = await rings();
qa.check('Title: D-pad after closing Controls by mouse shows one ring', n2, 1, n2 === 1);
await qa.shot('1-REQ-003-ring');
await qa.startGame();
await qa.closeScene();
await qa.wait(300);
await qa.press(BTN.OPTIONS);
await qa.wait(500);
for (let i = 0; i < 4 && !(await qa.has('pause-controls-btn')); i++) await qa.press(BTN.R1);
await page.getByTestId('zelda-save-btn').click();
await qa.press(BTN.DOWN);
const n3 = await rings();
await page.mouse.move(300, 300);
await page.mouse.move(600, 400);
await qa.wait(150);
qa.check('Slate menu: one ring after a mouse click, and moving the mouse adds none', `${n3}, then ${await rings()}`, '1, then 1', n3 === 1 && (await rings()) === 1);
await qa.shot('1-REQ-003-slate');

// No controller: the pairing button must be offered
await page.evaluate(() => (navigator.getGamepads = () => [null, null, null, null]));
await qa.wait(300);
for (let i = 0; i < 4 && !(await qa.has('pause-controls-btn')); i++) {
  await page.keyboard.press('e');
  await qa.wait(200);
}
await page.getByTestId('pause-controls-btn').click();
await qa.wait(400);
qa.check('No controller: Connect PS5 is offered', await qa.has('controls-webhid-connect-btn'), 'true', await qa.has('controls-webhid-connect-btn'));
await qa.shot('1-REQ-002-no-controller');

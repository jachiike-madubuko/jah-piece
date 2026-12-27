// Pasted into the browser script by run.mjs, ahead of the check file. `page` is a Playwright page.
const BTN = { X: 0, CIRCLE: 1, SQUARE: 2, TRIANGLE: 3, L1: 4, R1: 5, L2: 6, R2: 7, OPTIONS: 9, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };
const qa = (() => {
  const rows = [];
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  const wait = (ms) => page.waitForTimeout(ms);
  const hold = (i, down) =>
    page.evaluate(([i, down]) => {
      window.__pad.buttons[i] = { pressed: down, touched: down, value: down ? 1 : 0 };
    }, [i, down]);
  return {
    rows,
    wait,
    hold,
    async press(i, ms = 120) {
      await hold(i, true);
      await wait(ms);
      await hold(i, false);
      await wait(120);
    },
    stick: (x, y, rx = 0, ry = 0) => page.evaluate((a) => void (window.__pad.axes = a), [x, y, rx, ry]),
    check(name, got, want, pass) {
      rows.push({ name, got: typeof got === 'string' ? got : JSON.stringify(got), want, pass: Boolean(pass) });
    },
    report: () => JSON.stringify({ rows, errors }),
    shot: (name) => page.screenshot({ path: `${QA_DIR}/${name}.png` }),
    has: async (testId) => (await page.getByTestId(testId).count()) > 0,
    /** Text of the focused control, and whether a focus ring is actually drawn on it. */
    focus: () =>
      page.evaluate(() => {
        const e = document.activeElement;
        const real = e && e !== document.body;
        return {
          text: real ? (e.getAttribute('aria-label') || e.textContent || '').trim().slice(0, 40) : null,
          testId: real ? e.dataset.testid ?? null : null,
          ring: Boolean(real && getComputedStyle(e).outlineStyle !== 'none' && parseFloat(getComputedStyle(e).outlineWidth) > 0),
        };
      }),
    /** Live game state. Works on the dev server only. */
    state: () =>
      page.evaluate(async () => {
        const { simWorld: w } = await import('/src/game/simState.ts');
        const { useGameStore } = await import('/src/game/store.ts');
        const s = useGameStore.getState();
        return {
          x: w.playerPos.x, y: w.playerPos.y, z: w.playerPos.z,
          vx: w.playerVel.x, vy: w.playerVel.y, vz: w.playerVel.z,
          grounded: w.playerGrounded, latched: w.gomuGrappleActive, latch: w.gomuGrappleAnchor,
          // Set only by the player's own input, so enemy knockback does not count
          walked: w.walkDistance, dashing: w.dodgeDashTimer > 0,
          scene: s.activeStoryBeatModalId, phase: s.phase, panel: s.activePanel, crew: s.activeCrewId,
        };
      }),
    /** Fresh page with no save and a connected fake DualSense. */
    async title({ controller = true } = {}) {
      await page.setViewportSize({ width: 964, height: 720 });
      await page.addInitScript((controller) => {
        const buttons = Array.from({ length: 18 }, () => ({ pressed: false, touched: false, value: 0 }));
        window.__pad = {
          id: 'DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)',
          index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons,
        };
        navigator.getGamepads = () => [controller ? window.__pad : null, null, null, null];
      }, controller);
      await page.goto(QA_URL);
      await page.evaluate(() => localStorage.clear());
      await page.reload();
      await page.getByTestId('title-controls-btn').waitFor();
      await wait(1200);
    },
    async startGame() {
      await page.getByRole('button', { name: 'Set Sail' }).click();
      await wait(1500);
      await page.evaluate(async () => {
        const { useGameStore } = await import('/src/game/store.ts');
        if (useGameStore.getState().tutorial.active) useGameStore.getState().skipTutorial();
      });
      await wait(300);
    },
    closeScene: () =>
      page.evaluate(async () => {
        const { useGameStore } = await import('/src/game/store.ts');
        if (useGameStore.getState().activeStoryBeatModalId) useGameStore.getState().closeStoryBeatModal();
      }),
    /** Puts the player `dist` metres from the current story marker. Returns the beat id. */
    standNearStory: (dist) =>
      page.evaluate(async (dist) => {
        const { simWorld: w } = await import('/src/game/simState.ts');
        const { useGameStore } = await import('/src/game/store.ts');
        const { getBeatWorldAnchor } = await import('/src/game/variations.ts');
        const { getActiveStoryBeat } = await import('/src/game/storyEngine.ts');
        const s = useGameStore.getState();
        const a = getBeatWorldAnchor(s.db, getActiveStoryBeat(s.db, s.story));
        w.playerPos.x = a.x;
        w.playerPos.z = a.z - dist;
        return a.beatId;
      }, dist),
  };
})();

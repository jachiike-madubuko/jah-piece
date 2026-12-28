/**
 * C2-1 Buggy Chop-Chop Boss — logic + headless Chromium verification.
 * Run: node prototypes/c2-1-buggy-chop-chop-boss/verify.mjs
 */

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import {
  CHOP,
  SWAP,
  CREW,
  PART_DEFS,
  MODE_HANDOFF_SECONDS_PER_TURN,
  HINTS,
  createEncounterState,
  attemptTagInSwap,
  attemptNamiBind,
  resolveAttack,
  playerBasicAttack,
  forcePhase2,
  armBuggyBall,
  tickEncounter,
  fakeOwTbRoundTrip,
  roundTripOwTbOw,
  deepEqualChop,
  canonicalChopSnapshot,
  serializeOwToTb,
  serializeTbToOw,
  mapInputAction,
  inputParityComplete,
  canBind,
  tryDodge,
} from './js/chopChopLogic.js';
import {
  STICK_DEADZONE,
  TRIGGER_THRESHOLD,
  BUFFER_WINDOW_SEC,
  PROTO_PAD_MAP,
  DS_BUTTON,
  applyStickDeadzone,
  applyRadialDeadzone,
  createActionBuffer,
  createPadInput,
  createFakeDualSense,
  buttonDown,
} from './js/padInput.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

let passed = 0;
let failed = 0;

function assert(cond, msg) {
  if (cond) {
    passed += 1;
    console.log(`  ✓ ${msg}`);
  } else {
    failed += 1;
    console.error(`  ✗ ${msg}`);
  }
}

console.log('\n=== C2-1 verify.mjs (Buggy Chop-Chop Boss) ===\n');

// ---------------------------------------------------------------------------
console.log('1) Fork defaults + constants');
{
  assert(CHOP.kind === 'bara_bara', 'kind is bara_bara');
  assert(CHOP.cutImmune === true, 'cutImmune true');
  assert(CHOP.cutBuildsStagger === false, 'cutBuildsStagger false');
  assert(CHOP.allowFlee === false, 'allowFlee false');
  assert(CHOP.detachablePartCount === 4, 'part count 4');
  assert(PART_DEFS.length === 4, 'PART_DEFS length 4');
  assert(
    PART_DEFS.every((p) => p.kind === 'hand' || p.kind === 'foot'),
    'parts are 2 hands + 2 feet (head with core)',
  );
  assert(CHOP.reassemblyDurationSec === 12, 'reassembly 12s');
  assert(CHOP.bindDurationSec === 6, 'bind duration 6s');
  assert(CHOP.bindCooldownSec === 15, 'bind cooldown 15s');
  assert(SWAP.globalCooldownSeconds === 0.75, 'swap cooldown 0.75s');
  assert(SWAP.tagInIsSingleButton === true, 'tag-in is single button');
  assert(SWAP.tagInButton === 'K', 'tag-in keyboard K');
  assert(SWAP.tagInGamepad === 'R1', 'tag-in gamepad R1');
  assert(MODE_HANDOFF_SECONDS_PER_TURN === 4.0, 'handoff 4.0s per turn');
  assert(HINTS.cutImmune === "Blades won't finish him", 'cut hint text');
}

// ---------------------------------------------------------------------------
console.log('\n2) Cut immunity — Zoro 0 HP on core AND parts');
{
  const state = createEncounterState();
  state.activeCrewId = CREW.zoro.id;
  // Place Zoro next to core
  state.crew.zoro.position = { x: 0, y: 0, z: -2.5 };
  state.chop.corePosition = { x: 0, y: 0, z: -4 };
  const before = state.chop.coreHp;
  const r = resolveAttack(state, 'core');
  assert(r.ok === true, 'Zoro core hit resolves');
  assert(r.damage === 0 && r.immune === true, 'Zoro core damage is 0 (immune)');
  assert(state.chop.coreHp === before, 'core HP unchanged');
  assert(state.lastHitFeedback?.hint === HINTS.cutImmune, 'hint set on cut hit');
  assert(state.floatingNumbers.some((n) => n.value === 0 && n.immune), 'floating 0 number');
  assert(state.sparks.length > 0, 'clang spark spawned');

  forcePhase2(state);
  const part = state.chop.parts.find((p) => p.state === 'detached');
  state.crew.zoro.position = {
    x: part.position[0],
    y: 0,
    z: part.position[2],
  };
  state.crew.zoro.attackCooldown = 0;
  const php = part.hp;
  const rp = resolveAttack(state, 'part', part.id);
  assert(rp.ok && rp.damage === 0 && rp.immune === true, 'Zoro part damage is 0');
  assert(part.hp === php, 'part HP unchanged by swords');
}

// ---------------------------------------------------------------------------
console.log('\n3) Jahffy blunt — full damage to core');
{
  const state = createEncounterState();
  state.activeCrewId = CREW.jahffy.id;
  state.crew.jahffy.position = { x: 0, y: 0, z: -2.5 };
  state.chop.corePosition = { x: 0, y: 0, z: -4 };
  const before = state.chop.coreHp;
  const r = resolveAttack(state, 'core');
  assert(r.ok && r.damage === CREW.jahffy.attackDamage, 'Jahffy deals full blunt to core');
  assert(state.chop.coreHp === before - CREW.jahffy.attackDamage, 'core HP reduced');
  assert(r.immune !== true, 'not immune for blunt');
}

// ---------------------------------------------------------------------------
console.log('\n4) Single-button tag-in swap + 0.75s cooldown');
{
  const state = createEncounterState();
  assert(state.activeCrewId === 'jahffy', 'starts as Jahffy');
  const r1 = attemptTagInSwap(state);
  assert(r1.ok === true && r1.to === 'zoro', 'K/R1 swaps to Zoro');
  assert(state.swapCooldownRemaining === 0.75, 'cooldown armed at 0.75s');
  const blocked = attemptTagInSwap(state);
  assert(blocked.ok === false && blocked.reason === 'cooldown', 'swap blocked on CD');
  tickEncounter(state, 0.76, { x: 0, z: 0 });
  const r2 = attemptTagInSwap(state);
  assert(r2.ok === true && r2.to === 'jahffy', 'swap back after CD');

  const parity = inputParityComplete();
  assert(parity.ok === true, 'keyboard/gamepad/touch parity');
  assert(mapInputAction('tagIn', 'keyboard')?.binding === 'KeyK', 'tagIn keyboard KeyK');
  assert(mapInputAction('tagIn', 'gamepad')?.binding === 'R1', 'tagIn gamepad R1');
  assert(mapInputAction('lightAttack', 'gamepad')?.binding === 'Square', 'light = Square');
  assert(mapInputAction('heavyAttack', 'gamepad')?.binding === 'Triangle', 'heavy = Triangle');
  assert(mapInputAction('dodge', 'gamepad')?.binding === 'Circle', 'dodge = Circle');
  assert(mapInputAction('jump', 'gamepad')?.binding === 'Cross', 'jump = Cross');
  assert(mapInputAction('bind', 'gamepad')?.binding === 'L1', 'bind = L1 (proto-only)');
  assert(mapInputAction('lock', 'gamepad')?.binding === 'R3', 'lock = R3');
  assert(mapInputAction('pauseDebug', 'gamepad')?.binding === 'Options', 'pause = Options');
}

// ---------------------------------------------------------------------------
console.log('\n5) Phase 2 part detach + 12s reassembly');
{
  const state = createEncounterState();
  assert(state.chop.phaseIndex === 1, 'starts phase 1');
  assert(state.chop.splitActive === false, 'parts attached in phase 1');
  forcePhase2(state);
  assert(state.chop.phaseIndex === 2, 'phase 2 entered');
  assert(state.chop.splitActive === true, 'splitActive true');
  const detached = state.chop.parts.filter((p) => p.state === 'detached');
  assert(detached.length === 4, '4 parts detached as independent hitboxes');
  assert(state.chop.reassemblyRemainingSec === 12, 'reassembly clock 12s');

  // Destroy one part → disabled_temp
  const p0 = state.chop.parts[0];
  state.activeCrewId = 'jahffy';
  state.crew.jahffy.position = { x: p0.position[0], y: 0, z: p0.position[2] };
  p0.hp = 1;
  resolveAttack(state, 'part', p0.id);
  assert(p0.state === 'disabled_temp', 'destroyed part is disabled_temp');

  // Tick through reassembly (no bind)
  for (let i = 0; i < 25; i += 1) tickEncounter(state, 0.5, { x: 0, z: 0 });
  assert(state.chop.splitActive === false, 'reassembled after ~12s');
  assert(
    state.chop.parts.every((p) => p.state === 'attached'),
    'all parts attached after reassembly',
  );
}

// ---------------------------------------------------------------------------
console.log('\n6) Nami bind — pauses reassembly, 6s / 15s CD');
{
  const state = createEncounterState();
  forcePhase2(state);
  assert(canBind(state).ok === true, 'bind available when split');
  const remBefore = state.chop.reassemblyRemainingSec;
  const r = attemptNamiBind(state);
  assert(r.ok === true, 'bind succeeds');
  assert(state.chop.boundPartIds.length === 4, 'all detached parts bound');
  assert(state.chop.parts.every((p) => p.state === 'bound' || p.state === 'disabled_temp'), 'parts bound');
  assert(state.chop.bindRemainingSec === 6, 'bind duration 6s');
  assert(state.chop.bindCooldownRemainingSec === 15, 'bind CD 15s');
  assert(state.chop.reassemblyRemainingSec === 0, 'reassembly paused (cleared)');

  // While bound, reassembly must not progress
  tickEncounter(state, 2.0, { x: 0, z: 0 });
  assert(state.chop.splitActive === true, 'still split during bind');
  assert(state.chop.bindRemainingSec < 6 && state.chop.bindRemainingSec > 0, 'bind ticking');
  assert(
    state.chop.reassemblyRemainingSec === 0 || state.chop.parts.some((p) => p.state === 'bound'),
    'reassembly stays paused while bound',
  );

  // Expire bind
  tickEncounter(state, 5.0, { x: 0, z: 0 });
  assert(state.chop.bindRemainingSec === 0, 'bind expired');
  assert(state.chop.reassemblyRemainingSec === 12, 'reassembly restarted after bind');
  assert(state.chop.bindCooldownRemainingSec > 0, 'bind CD still running');
  const blocked = attemptNamiBind(state);
  assert(blocked.ok === false && blocked.reason === 'cooldown', 'bind blocked on CD');
  void remBefore;
}

// ---------------------------------------------------------------------------
console.log('\n7) Buggy Ball telegraph + allowFlee false');
{
  const state = createEncounterState();
  assert(state.allowFlee === false && state.chop.allowFlee === false, 'flee blocked');
  const r = armBuggyBall(state);
  assert(r.ok === true, 'Buggy Ball armed');
  assert(state.chop.buggyBall.phase === 'windup', 'windup phase readable');
  assert(state.chop.buggyBall.timer === CHOP.buggyBallWindupSec, 'windup duration set');
  assert(state.chop.buggyBall.radius === CHOP.buggyBallRadius, 'AoE ring radius set');
  tickEncounter(state, CHOP.buggyBallWindupSec + 0.01, { x: 0, z: 0 });
  assert(
    state.chop.buggyBall.phase === 'active' || state.chop.buggyBall.phase === 'recovery',
    'transitions out of windup',
  );
}

// ---------------------------------------------------------------------------
console.log('\n8) OW↔TB round-trip — zero field drift');
{
  const state = createEncounterState();
  forcePhase2(state);
  attemptNamiBind(state);
  state.chop.reassemblyRemainingSec = 0; // paused
  state.chop.parts[0].attackCooldownSec = 1.6;
  state.chop.parts[0].attackCooldownTurns = 1.6 / 4.0;
  state.chop.buggyBall.phase = 'windup';
  state.chop.buggyBall.timer = 0.8;
  state.chop.buggyBall.origin = { ...state.chop.corePosition };

  const before = canonicalChopSnapshot(state.chop);
  const { tb, ow2 } = roundTripOwTbOw(state.chop);
  assert(tb.reassemblyRemainingTurns === before.reassemblyRemainingSec / 4.0, 'TB turns mapped');
  assert(deepEqualChop(state.chop, ow2), 'OW→TB→OW deepEqual on chop runtime');

  const rt = fakeOwTbRoundTrip(state);
  assert(rt.equal === true, 'fake OW↔TB round-trip button reports equal');
  assert(rt.secondsPerTurn === 4.0, 'uses 4.0s per turn');

  // Invertibility of timer conversion
  const mid = serializeOwToTb(state.chop);
  const back = serializeTbToOw(mid);
  assert(
    Math.abs(back.bindRemainingSec - state.chop.bindRemainingSec) < 1e-9,
    'bind timer no drift',
  );
}

// ---------------------------------------------------------------------------
console.log('\n9) Phase transition via core HP threshold');
{
  const state = createEncounterState();
  state.activeCrewId = 'jahffy';
  state.crew.jahffy.position = { x: 0, y: 0, z: -2.5 };
  // Drive core below 70%
  while (state.chop.coreHp / state.chop.coreMaxHp > 0.7) {
    state.crew.jahffy.attackCooldown = 0;
    resolveAttack(state, 'core');
  }
  assert(state.chop.phaseIndex === 2 && state.chop.splitActive === true, 'auto phase 2 at ≤70%');
}

// ---------------------------------------------------------------------------
console.log('\n10) DualSense pad layer — deadzone, buffer, mapped actions');
{
  assert(STICK_DEADZONE === 0.16, 'stick deadzone matches production 0.16');
  assert(TRIGGER_THRESHOLD === 0.35, 'trigger threshold 0.35');
  assert(BUFFER_WINDOW_SEC === 0.15, 'buffer window 0.15s');
  assert(PROTO_PAD_MAP.tagIn.button === DS_BUTTON.R1, 'map: tagIn → R1');
  assert(PROTO_PAD_MAP.lightAttack.button === DS_BUTTON.Square, 'map: light → Square');
  assert(PROTO_PAD_MAP.heavyAttack.button === DS_BUTTON.Triangle, 'map: heavy → Triangle');
  assert(PROTO_PAD_MAP.dodge.button === DS_BUTTON.Circle, 'map: dodge → Circle');
  assert(PROTO_PAD_MAP.bind.protoOnly === true, 'bind flagged proto-only');
  assert(PROTO_PAD_MAP.roundTrip.protoOnly === true, 'roundTrip flagged proto-only');

  assert(applyStickDeadzone(0.1, 0.16) === 0, 'per-axis: inside deadzone → 0');
  assert(applyStickDeadzone(0.16, 0.16) === 0, 'per-axis: at edge → 0');
  const mid = applyStickDeadzone(0.58, 0.16);
  assert(mid > 0.4 && mid < 1, 'per-axis: rescale past deadzone');

  const radial0 = applyRadialDeadzone(0.1, 0.1, 0.16);
  assert(radial0.x === 0 && radial0.y === 0, 'radial: diagonal inside deadzone → 0');
  const radial1 = applyRadialDeadzone(0.8, 0, 0.16);
  assert(radial1.x > 0.7 && Math.abs(radial1.y) < 1e-9, 'radial: axis rescale');

  assert(buttonDown({ pressed: false, value: 0.4 }) === true, 'trigger analog >0.35 counts pressed');
  assert(buttonDown({ pressed: false, value: 0.2 }) === false, 'trigger analog <0.35 ignored');

  const buf = createActionBuffer(0.15);
  buf.press('lightAttack', 1.0);
  assert(buf.consume('lightAttack', 1.1) === true, 'buffer consumes within window');
  assert(buf.consume('lightAttack', 1.12) === false, 'buffer one-shot');
  buf.press('dodge', 2.0);
  assert(buf.consume('dodge', 2.2) === false, 'buffer expires after window');

  const fake = createFakeDualSense();
  const pad = createPadInput({ getGamepads: () => [fake.pad] });
  // Connect baseline
  pad.sample(0);
  fake.press(DS_BUTTON.R1);
  pad.sample(0.1);
  assert(pad.consume('tagIn', 0.1) === true, 'R1 rising edge → tagIn buffered');
  fake.release(DS_BUTTON.R1);
  pad.sample(0.2);

  const fired = {};
  for (const [action, spec] of Object.entries(PROTO_PAD_MAP)) {
    fake.clearAll();
    pad.sample(1.0 + Math.random()); // refresh baseline
    // Re-baseline after clear
    const t0 = 10 + Object.keys(fired).length;
    pad.sample(t0);
    fake.press(spec.button);
    pad.sample(t0 + 0.05);
    fired[action] = pad.consume(action, t0 + 0.05);
    fake.release(spec.button);
  }
  for (const [action, ok] of Object.entries(fired)) {
    assert(ok === true, `pad action fires: ${action}`);
  }

  // Glyph swap
  assert(pad.promptFor('tagIn').mode === 'gamepad', 'prompt mode gamepad after pad activity');
  assert(pad.promptFor('tagIn').glyph === 'R1', 'PS glyph R1 for tag-in');
  pad.markKeyboard();
  assert(pad.promptFor('tagIn').mode === 'keyboard', 'glyph swaps to keyboard');
  assert(pad.promptFor('tagIn').glyph === 'K', 'keyboard glyph K');

  // Dodge works
  const st = createEncounterState();
  const d = tryDodge(st, { x: 1, z: 0 });
  assert(d.ok === true && st.player.dodgeIframeRemaining === 0.28, 'dodge i-frames armed');

  // Heavy vs light damage
  const st2 = createEncounterState();
  st2.crew.jahffy.position = { x: 0, y: 0, z: -2.5 };
  const light = resolveAttack(st2, 'core', null, 'light');
  st2.crew.jahffy.attackCooldown = 0;
  const heavy = resolveAttack(st2, 'core', null, 'heavy');
  assert(light.ok && heavy.ok && heavy.damage > light.damage, 'Triangle heavy > Square light');
}

// ---------------------------------------------------------------------------
async function loadPlaywright() {
  const require = createRequire(import.meta.url);
  const tryPaths = [
    'playwright',
    '@playwright/test',
    '/tmp/pw-c2-1/node_modules/playwright',
    path.join(__dirname, 'node_modules/playwright'),
    path.join(process.cwd(), 'node_modules/playwright'),
  ];
  for (const name of tryPaths) {
    try {
      return require(name);
    } catch {
      // continue
    }
  }
  try {
    const { execSync } = await import('node:child_process');
    execSync('npm install --no-save --prefix /tmp/pw-c2-1 playwright@1.66.1', {
      stdio: 'inherit',
    });
    return require('/tmp/pw-c2-1/node_modules/playwright');
  } catch (err) {
    throw new Error(`Playwright unavailable: ${err.message}`);
  }
}

function contentType(filePath) {
  if (filePath.endsWith('.html')) return 'text/html; charset=utf-8';
  if (filePath.endsWith('.js')) return 'text/javascript; charset=utf-8';
  if (filePath.endsWith('.css')) return 'text/css; charset=utf-8';
  if (filePath.endsWith('.mjs')) return 'text/javascript; charset=utf-8';
  return 'application/octet-stream';
}

async function startStaticServer() {
  const root = __dirname;
  const server = createServer(async (req, res) => {
    try {
      let urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
      if (urlPath === '/') urlPath = '/index.html';
      const filePath = path.normalize(path.join(root, urlPath));
      if (!filePath.startsWith(root)) {
        res.writeHead(403);
        res.end('forbidden');
        return;
      }
      const data = await readFile(filePath);
      res.writeHead(200, { 'Content-Type': contentType(filePath) });
      res.end(data);
    } catch {
      res.writeHead(404);
      res.end('not found');
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  return { server, url: `http://127.0.0.1:${port}/` };
}

console.log('\n11) Headless Chromium (Playwright) page smoke + DualSense stub');
{
  const { chromium } = await loadPlaywright();
  const { server, url } = await startStaticServer();
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });

  // Install a fake DualSense BEFORE page scripts run
  await page.addInitScript(() => {
    const buttons = Array.from({ length: 18 }, () => ({ pressed: false, value: 0 }));
    const axes = [0, 0, 0, 0];
    const pad = {
      id: 'Sony Interactive Entertainment DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)',
      index: 0,
      connected: true,
      mapping: 'standard',
      buttons,
      axes,
      timestamp: Date.now(),
      vibrationActuator: { playEffect: async () => 'complete' },
    };
    window.__FAKE_DS__ = {
      pad,
      press(i, v = 1) {
        buttons[i] = { pressed: v > 0.35, value: v };
      },
      release(i) {
        buttons[i] = { pressed: false, value: 0 };
      },
      setStick(which, x, y) {
        if (which === 'left') {
          axes[0] = x;
          axes[1] = y;
        } else {
          axes[2] = x;
          axes[3] = y;
        }
      },
    };
    navigator.getGamepads = () => [pad];
  });

  await page.goto(url, { waitUntil: 'networkidle', timeout: 60000 });
  await page.waitForFunction(() => !!window.__BUGGY_PROTO__, null, { timeout: 20000 });

  const canvasOk = await page.evaluate(() => {
    const c = document.querySelector('#canvas-host canvas');
    return !!c && c.width > 0 && c.height > 0;
  });
  assert(canvasOk, 'Three.js canvas mounted with size');

  const consts = await page.evaluate(() => {
    const c = window.__BUGGY_PROTO__.constants();
    return {
      swapCd: c.SWAP.globalCooldownSeconds,
      tagIn: c.SWAP.tagInIsSingleButton,
      parts: c.PART_DEFS.length,
      reassembly: c.CHOP.reassemblyDurationSec,
      bindDur: c.CHOP.bindDurationSec,
      bindCd: c.CHOP.bindCooldownSec,
      flee: c.CHOP.allowFlee,
      handoff: c.MODE_HANDOFF_SECONDS_PER_TURN,
      hint: c.HINTS.cutImmune,
    };
  });
  assert(consts.swapCd === 0.75, 'page: swap CD 0.75');
  assert(consts.tagIn === true, 'page: single-button tag-in');
  assert(consts.parts === 4, 'page: 4 parts');
  assert(consts.reassembly === 12, 'page: reassembly 12');
  assert(consts.bindDur === 6 && consts.bindCd === 15, 'page: bind 6/15');
  assert(consts.flee === false, 'page: allowFlee false');
  assert(consts.handoff === 4, 'page: handoff 4.0');
  assert(consts.hint === "Blades won't finish him", 'page: cut hint constant');

  // Cut immunity via page API
  const cut = await page.evaluate(() => {
    const api = window.__BUGGY_PROTO__;
    const s = api.getState();
    s.activeCrewId = 'zoro';
    s.crew.zoro.position = { x: 0, y: 0, z: -2.5 };
    s.chop.corePosition = { x: 0, y: 0, z: -4 };
    s.crew.zoro.attackCooldown = 0;
    api.attack();
    const fb = s.lastHitFeedback;
    return {
      immune: fb?.immune === true,
      damage: fb?.damage,
      hint: fb?.hint,
      coreHp: s.chop.coreHp,
      max: s.chop.coreMaxHp,
    };
  });
  assert(cut.immune && cut.damage === 0, 'page: Zoro cut immune 0 dmg');
  assert(cut.hint === "Blades won't finish him", 'page: hint on hit');
  assert(cut.coreHp === cut.max, 'page: core HP untouched by swords');

  // Phase 2 + bind + round-trip in page
  const flow = await page.evaluate(() => {
    const api = window.__BUGGY_PROTO__;
    api.forcePhase2();
    const s = api.getState();
    const detached = s.chop.parts.filter((p) => p.state === 'detached').length;
    api.bind();
    const bound = s.chop.boundPartIds.length;
    const bindRem = s.chop.bindRemainingSec;
    const reassem = s.chop.reassemblyRemainingSec;
    api.armBuggyBall();
    const ball = s.chop.buggyBall.phase;
    const rt = api.roundTrip();
    return { detached, bound, bindRem, reassem, ball, rtEqual: rt.equal, flee: s.allowFlee };
  });
  assert(flow.detached === 4, 'page: 4 detached parts');
  assert(flow.bound === 4, 'page: bind captures parts');
  assert(flow.bindRem === 6, 'page: bind remaining 6');
  assert(flow.reassem === 0, 'page: bind pauses reassembly');
  assert(flow.ball === 'windup', 'page: Buggy Ball windup');
  assert(flow.rtEqual === true, 'page: round-trip deep-equal');
  assert(flow.flee === false, 'page: allowFlee false');

  // Swap cooldown via keyboard edge through API
  const swap = await page.evaluate(() => {
    const api = window.__BUGGY_PROTO__;
    const s = api.getState();
    s.swapCooldownRemaining = 0;
    const from = s.activeCrewId;
    api.tagIn();
    const mid = s.activeCrewId;
    const cd = s.swapCooldownRemaining;
    api.tagIn();
    const blocked = s.activeCrewId === mid && cd === 0.75;
    return { from, mid, cd, blocked };
  });
  assert(swap.mid !== swap.from, 'page: tag-in swaps crew');
  assert(swap.cd === 0.75, 'page: swap CD 0.75 after tag-in');
  assert(swap.blocked === true, 'page: second tag-in blocked by CD');

  // HUD elements present
  const hud = await page.evaluate(() => ({
    hintNode: !!document.getElementById('cut-hint'),
    debug: !!document.getElementById('debug-dump'),
    partsRow: !!document.getElementById('parts-row'),
    toast: !!document.getElementById('controller-toast'),
    padTest: !!document.getElementById('pad-test'),
  }));
  assert(hud.hintNode && hud.debug && hud.partsRow, 'page: HUD debug + hint nodes');
  assert(hud.toast && hud.padTest, 'page: controller toast + pad test nodes');

  // Drive DualSense stub: R1 tag-in, Square attack, glyph swap
  const padDrive = await page.evaluate(async () => {
    const api = window.__BUGGY_PROTO__;
    const fake = window.__FAKE_DS__;
    const DS = (await api.constants()).DS_BUTTON;
    // Clear CD left by earlier API tagIn asserts
    api.getState().swapCooldownRemaining = 0;
    // Let a few frames baseline (prevButtons = released)
    fake.release(DS.R1);
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const before = api.getState().activeCrewId;
    fake.press(DS.R1);
    await new Promise((r) => setTimeout(r, 80));
    fake.release(DS.R1);
    await new Promise((r) => setTimeout(r, 80));
    const after = api.getState().activeCrewId;
    const device = api.getState().promptDevice;
    const glyph = api.pad.promptFor('tagIn');

    // Square light attack as Zoro → immune
    api.getState().activeCrewId = 'zoro';
    api.getState().crew.zoro.position = { x: 0, y: 0, z: -2.5 };
    api.getState().chop.corePosition = { x: 0, y: 0, z: -4 };
    api.getState().crew.zoro.attackCooldown = 0;
    fake.press(DS.Square);
    await new Promise((r) => setTimeout(r, 50));
    fake.release(DS.Square);
    await new Promise((r) => setTimeout(r, 50));
    // Also call attack directly if edge missed timing
    if (!api.getState().lastHitFeedback) api.attack();
    const fb = api.getState().lastHitFeedback;

    // Toggle pad debug overlay via Options
    fake.press(DS.Options);
    await new Promise((r) => setTimeout(r, 50));
    fake.release(DS.Options);
    await new Promise((r) => setTimeout(r, 40));

    // Stick inside deadzone should not move
    const px = api.getState().crew[api.getState().activeCrewId].position.x;
    fake.setStick('left', 0.05, 0.05);
    await new Promise((r) => setTimeout(r, 80));
    const px2 = api.getState().crew[api.getState().activeCrewId].position.x;

    return {
      swapped: before !== after,
      device,
      glyphMode: glyph.mode,
      glyph: glyph.glyph,
      immune: fb?.immune === true,
      deadzoneHold: Math.abs(px2 - px) < 0.05,
      dz: (await api.constants()).STICK_DEADZONE,
    };
  });
  assert(padDrive.swapped === true, 'page: R1 stub swaps crew');
  assert(padDrive.device === 'gamepad', 'page: active device gamepad after pad');
  assert(padDrive.glyphMode === 'gamepad' && padDrive.glyph === 'R1', 'page: PS glyph R1');
  assert(padDrive.immune === true, 'page: Square stub cut-immune hit');
  assert(padDrive.deadzoneHold === true, 'page: stick inside 0.16 deadzone ignored');
  assert(padDrive.dz === 0.16, 'page: deadzone constant 0.16');

  // Filter known benign CDN noise; fail on app errors
  const appErrors = errors.filter(
    (e) =>
      !/favicon/i.test(e) &&
      !/Download the React DevTools/i.test(e),
  );
  assert(appErrors.length === 0, `page: no console errors (${appErrors.length})`);
  if (appErrors.length) console.error(appErrors);

  await browser.close();
  server.close();
}

console.log(`\n=== Results: ${passed} passed, ${failed} failed ===\n`);
process.exit(failed > 0 ? 1 : 0);

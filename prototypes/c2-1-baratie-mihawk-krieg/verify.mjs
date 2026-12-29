/**
 * C2-1 Baratie Mihawk→Krieg — logic + headless Chromium verification.
 */

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  MIHAWK,
  KRIEG,
  SWAP,
  MODE_HANDOFF_SECONDS_PER_TURN,
  MAX_CONCURRENT_TELEGRAPHS,
  createEncounterState,
  attemptTagInSwap,
  resolveAttack,
  armNextMihawkPattern,
  tickEncounter,
  skipToKrieg,
  forceKriegPhase,
  sanjiKickCanister,
  fakeOwTbRoundTrip,
  roundTripOwTbOw,
  deepEqualRuntime,
  inputParityComplete,
  mapInputAction,
} from './js/baratieLogic.js';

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

console.log('\n=== C2-1 verify.mjs (Baratie Mihawk → Krieg) ===\n');

console.log('1) Spec constants');
{
  assert(MIHAWK.kind === 'scripted_loss', 'mihawk kind');
  assert(MIHAWK.encounterId === 'enc-ba-mihawk-loss', 'mihawk enc id');
  assert(MIHAWK.objective === 'Survive. Prove your will.', 'objective copy');
  assert(MIHAWK.hpFloorRatio === 0.9, '90% HP floor');
  assert(MIHAWK.patternsRequired === 4, '4 patterns');
  assert(MIHAWK.patternKinds.length === 4, '4 pattern kinds');
  assert(KRIEG.kind === 'krieg_armada', 'krieg kind');
  assert(KRIEG.encounterId === 'enc-ba-krieg-boss', 'krieg enc id');
  assert(KRIEG.coreMaxHp === 390, 'Krieg HP ~1.3× Kuro');
  assert(KRIEG.gasSafeWedgeAngle === 70, 'gas wedge 70°');
  assert(KRIEG.galleonBarrageCooldownSec === 14, 'barrage 14s');
  assert(MODE_HANDOFF_SECONDS_PER_TURN === 4.0, '4.0s/turn');
  assert(MAX_CONCURRENT_TELEGRAPHS === 2, 'telegraph cap');
  assert(SWAP.tagInIsSingleButton === true, 'single-button tag-in');
}

console.log('\n2) Mihawk — Zoro lock, HP floor, patterns → scar → Krieg');
{
  const state = createEncounterState();
  assert(state.activeCrewId === 'zoro', 'control starts on Zoro');
  assert(state.stage === 'mihawk', 'stage mihawk');
  const swap = attemptTagInSwap(state);
  assert(swap.ok === false && swap.reason === 'mihawk-zoro-only', 'swap locked in Mihawk');

  state.crew.zoro.position = { x: 0, y: 0, z: -3 };
  const floor = Math.ceil(MIHAWK.coreMaxHp * 0.9);
  // Smash until floor
  for (let i = 0; i < 40; i += 1) {
    state.crew.zoro.attackCooldown = 0;
    resolveAttack(state, 'heavy');
  }
  assert(state.mihawk.coreHp === floor, `HP clamped at floor ${floor}`);
  assert(state.taughtMihawkClamp === true, 'first clamp toast');

  // Survive 4 patterns via arm + tick through windup
  for (let i = 0; i < 4; i += 1) {
    state.mihawk.pattern.phase = 'idle';
    armNextMihawkPattern(state);
    assert(state.mihawk.pattern.phase === 'windup', `pattern ${i + 1} windup`);
    // Dodge away
    state.crew.zoro.position = { x: 15, y: 0, z: 15 };
    tickEncounter(state, MIHAWK.patternWindupSec + 0.05, { x: 0, z: 0 });
  }
  assert(state.mihawk.patternsSurvived >= 4, '4 patterns survived');
  assert(
    state.stage === 'scar' || state.ba_mihawk_loss_complete,
    'scar armed / loss complete',
  );
  // Finish scar
  if (state.stage === 'scar') tickEncounter(state, 3, { x: 0, z: 0 });
  assert(state.stage === 'krieg', 'flows into Krieg');
}

console.log('\n3) Krieg — armor, gas wedge, Sanji kick, barrage handoff');
{
  const state = createEncounterState();
  skipToKrieg(state);
  assert(state.stage === 'krieg', 'krieg stage');
  assert(state.krieg.armorIntegrity === 100, 'armor 100');
  state.crew.jahffy.position = { x: 0, y: 0, z: -2.5 };
  const hpBefore = state.krieg.coreHp;
  const armorBefore = state.krieg.armorIntegrity;
  resolveAttack(state, 'heavy');
  assert(state.krieg.armorIntegrity < armorBefore, 'armor reduced');
  assert(state.krieg.coreHp < hpBefore, 'HP reduced at 50% while armored');

  forceKriegPhase(state, 2);
  assert(state.krieg.mh5GasActive === true, 'gas active P2');
  assert(state.krieg.gasSafeWedgeAngle === 70, 'wedge 70');
  const kick = sanjiKickCanister(state);
  assert(kick.ok === true, 'Sanji kick ok');
  assert(state.krieg.gasSafeWedgeAngle === 110, 'wedge boosted 110');
  assert(state.krieg.sanjiKickRemainingSec === 8, 'kick lasts 8s');

  forceKriegPhase(state, 3);
  assert(state.krieg.phaseIndex === 3, 'phase 3');
  state.krieg.galleonBarrageCooldownSec = 1.5;
  state.krieg.corePosition = { x: 3.5, y: 0, z: -2 };
  const { tb, ow2 } = roundTripOwTbOw(state.krieg);
  assert(
    Math.abs(tb.galleonBarrageCooldownTurns - 1.5 / 4.0) < 1e-9,
    'barrage turns mapped',
  );
  assert(Math.abs(tb.gasSafeWedgeYaw - state.krieg.gasSafeWedgeYaw) < 1e-9, 'yaw kept');
  assert(deepEqualRuntime(state.krieg, ow2), 'Krieg OW→TB→OW deepEqual');
  assert(ow2.corePosition.x === 3.5, 'world position preserved');

  const rt = fakeOwTbRoundTrip(state);
  assert(rt.equal === true && rt.kind === 'krieg_armada', 'fake RT krieg');
}

console.log('\n4) Mihawk runtime handoff + input parity');
{
  const state = createEncounterState();
  state.mihawk.patternsSurvived = 2;
  state.mihawk.corePosition = { x: 1.25, y: 0, z: -4 };
  const { ow2 } = roundTripOwTbOw(state.mihawk);
  assert(deepEqualRuntime(state.mihawk, ow2), 'Mihawk round-trip');
  assert(ow2.patternsSurvived === 2, 'patternsSurvived preserved');
  assert(inputParityComplete().ok === true, 'input parity');
  assert(mapInputAction('tagIn', 'gamepad')?.binding === 'R1', 'R1 tag-in');
}

async function loadPlaywright() {
  const require = createRequire(import.meta.url);
  for (const name of [
    'playwright',
    '/tmp/pw-c2-1/node_modules/playwright',
    path.join(process.cwd(), 'node_modules/playwright'),
  ]) {
    try {
      return require(name);
    } catch {
      /* continue */
    }
  }
  const { execSync } = await import('node:child_process');
  execSync('npm install --no-save --prefix /tmp/pw-c2-1 playwright@1.66.1', {
    stdio: 'inherit',
  });
  return require('/tmp/pw-c2-1/node_modules/playwright');
}

function contentType(filePath) {
  if (filePath.endsWith('.html')) return 'text/html; charset=utf-8';
  if (filePath.endsWith('.js') || filePath.endsWith('.mjs')) {
    return 'text/javascript; charset=utf-8';
  }
  if (filePath.endsWith('.css')) return 'text/css; charset=utf-8';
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
  return { server, url: `http://127.0.0.1:${server.address().port}/` };
}

console.log('\n5) Headless Chromium page smoke');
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
  await page.goto(url, { waitUntil: 'networkidle', timeout: 60000 });
  await page.waitForFunction(() => !!window.__BARATIE_PROTO__, null, { timeout: 20000 });

  const canvasOk = await page.evaluate(() => {
    const c = document.querySelector('#canvas-host canvas');
    return !!c && c.width > 0;
  });
  assert(canvasOk, 'canvas mounted');

  const flow = await page.evaluate(() => {
    const api = window.__BARATIE_PROTO__;
    const c = api.constants();
    const s = api.getState();
    // Clamp test
    s.crew.zoro.position = { x: 0, y: 0, z: -3 };
    for (let i = 0; i < 30; i += 1) {
      s.crew.zoro.attackCooldown = 0;
      api.attack();
    }
    const floor = Math.ceil(c.MIHAWK.coreMaxHp * 0.9);
    api.skipKrieg();
    api.forcePhase2();
    api.sanjiKick();
    const wedge = s.krieg.gasSafeWedgeAngle;
    api.forcePhase3();
    const rt = api.roundTrip();
    return {
      objective: c.MIHAWK.objective,
      floorHp: s.mihawk.coreHp,
      floor,
      stage: s.stage,
      wedge,
      phase: s.krieg.phaseIndex,
      rtEqual: rt.equal,
      taught: s.taughtMihawkClamp,
    };
  });
  assert(flow.objective === 'Survive. Prove your will.', 'page objective');
  assert(flow.floorHp === flow.floor, 'page HP floor');
  assert(flow.taught === true, 'page clamp toast');
  assert(flow.stage === 'krieg', 'page skip to krieg');
  assert(flow.wedge === 110, 'page sanji kick wedge');
  assert(flow.phase === 3, 'page phase 3');
  assert(flow.rtEqual === true, 'page round-trip');

  const appErrors = errors.filter((e) => !/favicon/i.test(e));
  assert(appErrors.length === 0, `no console errors (${appErrors.length})`);
  if (appErrors.length) console.error(appErrors);

  await browser.close();
  server.close();
}

console.log(`\n=== Results: ${passed} passed, ${failed} failed ===\n`);
process.exit(failed > 0 ? 1 : 0);

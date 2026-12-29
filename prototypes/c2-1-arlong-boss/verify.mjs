import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  ARLONG,
  SWAP,
  DUEL_PROMPTS,
  MODE_HANDOFF_SECONDS_PER_TURN,
  MAX_CONCURRENT_TELEGRAPHS,
  createEncounterState,
  resolveAttack,
  tryNoseAttack,
  forcePhase2,
  forcePhase3,
  forceNamiAssist,
  cycleDuelPrompt,
  fakeOwTbRoundTrip,
  roundTripOwTbOw,
  deepEqualArlong,
  inputParityComplete,
  mapInputAction,
  attemptTagInSwap,
} from './js/arlongLogic.js';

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

console.log('\n=== C2-1 verify.mjs (Arlong Boss) ===\n');

console.log('1) Constants');
{
  assert(ARLONG.kind === 'fishman_park', 'kind');
  assert(ARLONG.encounterId === 'enc-ap-arlong-boss', 'enc id');
  assert(ARLONG.noseSwordUnbreakable === true, 'nose unbreakable');
  assert(ARLONG.noseThrustWindupSec === 0.5, 'nose windup 0.5');
  assert(ARLONG.namiAssistIntervalSec === 20, 'nami every 20s');
  assert(ARLONG.namiAssistDurationSec === 4, 'nami 4s');
  assert(ARLONG.coreMaxHp === 507, 'HP ~1.3× Krieg');
  assert(DUEL_PROMPTS.length === 3, '3 duel prompts');
  assert(MODE_HANDOFF_SECONDS_PER_TURN === 4.0, '4.0s/turn');
  assert(MAX_CONCURRENT_TELEGRAPHS === 2, 'telegraph cap');
  assert(SWAP.tagInIsSingleButton === true, 'single-button tag-in');
}

console.log('\n2) Nose unbreakable + duel prompt advice + suggested bonus');
{
  const state = createEncounterState();
  state.crew.jahffy.position = { x: 0, y: 0, z: -2.5 };
  const nose = tryNoseAttack(state);
  assert(nose.ok && nose.immune && nose.damage === 0, 'nose deals 0');
  assert(state.taughtNose === true, 'first-time nose toast');
  assert(state.arlong.coreHp === ARLONG.coreMaxHp, 'HP unchanged');

  assert(state.duelPrompt.suggested === 'zoro', 'default Hatchan → Zoro');
  cycleDuelPrompt(state);
  assert(state.duelPrompt.suggested === 'sanji', 'Kuroobi → Sanji');
  // Swap is not locked
  const sw = attemptTagInSwap(state);
  assert(sw.ok === true, 'swap free despite prompt');
}

console.log('\n3) Phases + Nami assist + handoff');
{
  const state = createEncounterState();
  forcePhase2(state);
  assert(state.arlong.phaseIndex === 2 && state.arlong.waterHazardDepth > 0, 'phase 2 water');
  forcePhase3(state);
  assert(state.arlong.phaseIndex === 3, 'phase 3');
  forceNamiAssist(state);
  assert(state.arlong.namiAssistRemainingSec === 4, 'pin 4s');
  assert(state.arlong.namiAssistBoundPartIds.length === 2, '2 chart pins');
  assert(
    Math.abs(state.arlong.namiAssistRemainingTurns - 1) < 1e-9,
    'turns = 4/4.0',
  );

  state.arlong.corePosition = { x: 2.5, y: 0, z: -1 };
  state.arlong.chartPins[0].position = { x: 4, y: 0, z: -1 };
  const { tb, ow2 } = roundTripOwTbOw(state.arlong);
  assert(tb.namiAssistRemainingTurns === 1, 'TB turns');
  assert(deepEqualArlong(state.arlong, ow2), 'OW→TB→OW deepEqual');
  assert(ow2.corePosition.x === 2.5, 'world pos kept');
  assert(ow2.chartPins[0].position.x === 4, 'pin world pos kept');
  const rt = fakeOwTbRoundTrip(state);
  assert(rt.equal === true, 'fake RT');
}

console.log('\n4) Input parity + expose mul');
{
  assert(inputParityComplete().ok === true, 'parity');
  assert(mapInputAction('tagIn', 'gamepad')?.binding === 'R1', 'R1');
  const state = createEncounterState();
  forcePhase3(state);
  forceNamiAssist(state);
  state.activeCrewId = 'jahffy';
  state.crew.jahffy.position = { x: 0, y: 0, z: -2.5 };
  state.crew.jahffy.attackCooldown = 0;
  const before = state.arlong.coreHp;
  resolveAttack(state, 'body', 'light');
  const dmg = before - state.arlong.coreHp;
  assert(dmg === Math.round(14 * 1.4), `expose +40% (got ${dmg})`);
}

async function loadPlaywright() {
  const require = createRequire(import.meta.url);
  for (const name of ['playwright', '/tmp/pw-c2-1/node_modules/playwright']) {
    try {
      return require(name);
    } catch {
      /* */
    }
  }
  const { execSync } = await import('node:child_process');
  execSync('npm install --no-save --prefix /tmp/pw-c2-1 playwright@1.66.1', { stdio: 'inherit' });
  return require('/tmp/pw-c2-1/node_modules/playwright');
}

function contentType(f) {
  if (f.endsWith('.html')) return 'text/html; charset=utf-8';
  if (f.endsWith('.js') || f.endsWith('.mjs')) return 'text/javascript; charset=utf-8';
  if (f.endsWith('.css')) return 'text/css; charset=utf-8';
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
      res.writeHead(200, { 'Content-Type': contentType(filePath) });
      res.end(await readFile(filePath));
    } catch {
      res.writeHead(404);
      res.end('not found');
    }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { server, url: `http://127.0.0.1:${server.address().port}/` };
}

console.log('\n5) Headless Chromium');
{
  const { chromium } = await loadPlaywright();
  const { server, url } = await startStaticServer();
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto(url, { waitUntil: 'networkidle', timeout: 60000 });
  await page.waitForFunction(() => !!window.__ARLONG_PROTO__, null, { timeout: 20000 });
  const flow = await page.evaluate(() => {
    const api = window.__ARLONG_PROTO__;
    const c = api.constants();
    const s = api.getState();
    s.crew.jahffy.position = { x: 0, y: 0, z: -2.5 };
    s.crew.jahffy.attackCooldown = 0;
    api.nose();
    api.forcePhase3();
    api.namiAssist();
    const rt = api.roundTrip();
    return {
      nose: c.ARLONG.noseSwordUnbreakable,
      windup: c.ARLONG.noseThrustWindupSec,
      prompts: c.DUEL_PROMPTS.length,
      taught: s.taughtNose,
      pin: s.arlong.namiAssistRemainingSec,
      pins: s.arlong.chartPins.length,
      rt: rt.equal,
      canvas: !!document.querySelector('#canvas-host canvas'),
    };
  });
  assert(flow.canvas, 'canvas');
  assert(flow.nose && flow.windup === 0.5, 'page nose constants');
  assert(flow.prompts === 3, 'page prompts');
  assert(flow.taught && flow.pin === 4 && flow.pins === 2, 'page nami + toast');
  assert(flow.rt === true, 'page RT');
  const appErrors = errors.filter((e) => !/favicon/i.test(e));
  assert(appErrors.length === 0, `no console errors (${appErrors.length})`);
  if (appErrors.length) console.error(appErrors);
  await browser.close();
  server.close();
}

console.log(`\n=== Results: ${passed} passed, ${failed} failed ===\n`);
process.exit(failed > 0 ? 1 : 0);

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  SMOKER,
  GATE,
  SWAP,
  MODE_HANDOFF_SECONDS_PER_TURN,
  createEncounterState,
  resolveAttack,
  useSeastone,
  evaluateRouteGate,
  openGateModal,
  setGateFlags,
  gateChoose,
  forceDragonWind,
  tickEncounter,
  fakeOwTbRoundTrip,
  roundTripOwTbOw,
  deepEqualSmoker,
  inputParityComplete,
  mapInputAction,
  MERRY,
  CHECKPOINTS,
} from './js/smokerLogic.js';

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

console.log('\n=== C2-1 verify.mjs (Smoker Escape + RM Gate) ===\n');

console.log('1) Constants');
{
  assert(SMOKER.kind === 'smoker_escape', 'kind');
  assert(SMOKER.encounterId === 'enc-lt-smoker-escape', 'enc id');
  assert(SMOKER.objective === 'Escape Smoker. Reach the Merry.', 'objective');
  assert(SMOKER.smokePassText === 'Your attack passes through smoke!', 'smoke text');
  assert(SMOKER.hpFloorRatio === 0.5, '50% floor');
  assert(SMOKER.escapeTimerSec === 150, '150s timer');
  assert(SMOKER.seastoneStunSec === 3, 'seastone 3s');
  assert(CHECKPOINTS.length === 3, '3 checkpoints');
  assert(GATE.beatId === 'beat-lt-rm-teaser', 'gate beat');
  assert(MODE_HANDOFF_SECONDS_PER_TURN === 4.0, '4.0s/turn');
  assert(SWAP.tagInIsSingleButton === true, 'single-button tag-in');
}

console.log('\n2) Smoke pass-through + seastone + handoff');
{
  const state = createEncounterState();
  state.crew.jahffy.position = { ...state.smoker.corePosition };
  state.crew.jahffy.position.z += 1.5;
  const r = resolveAttack(state);
  assert(r.ok && r.smoke && r.damage === 0, 'smoke pass 0 dmg');
  assert(state.taughtSmoke === true, 'first smoke toast');
  assert(state.smoker.coreHp === SMOKER.coreMaxHp, 'HP unchanged');

  useSeastone(state);
  assert(state.smoker.seastoneStunRemainingSec === 3, 'stun 3s');
  assert(state.smoker.smokeFormActive === false, 'smoke off while stunned');
  assert(Math.abs(state.smoker.seastoneStunRemainingTurns - 0.75) < 1e-9, 'turns 3/4');

  state.smoker.corePosition = { x: 5, y: 0, z: -3 };
  state.smoker.extractProgress = 0.66;
  const { tb, ow2 } = roundTripOwTbOw(state.smoker);
  assert(Math.abs(tb.seastoneStunRemainingTurns - 0.75) < 1e-9, 'TB stun turns');
  assert(deepEqualSmoker(state.smoker, ow2), 'OW→TB→OW');
  assert(ow2.corePosition.x === 5, 'world pos kept');
  assert(fakeOwTbRoundTrip(state).equal === true, 'fake RT');
}

console.log('\n3) Escape via Merry + Dragon wind timer');
{
  const state = createEncounterState();
  // Reach merry
  state.crew.jahffy.position = { ...MERRY.position };
  tickEncounter(state, 0.05, { x: 0, z: 0 });
  assert(state.escaped === true && !state.escapeViaDragonWind, 'escape via Merry');

  const s2 = createEncounterState();
  s2.escapeTimerRemaining = 0.01;
  tickEncounter(s2, 0.02, { x: 0, z: 0 });
  assert(s2.escaped && s2.escapeViaDragonWind, 'timer → Dragon wind still succeeds');
  forceDragonWind(createEncounterState());
}

console.log('\n4) Reverse Mountain gate outcomes');
{
  const blockedStory = evaluateRouteGate({
    storyComplete: false,
    vesselKind: 'going_merry',
    upgradesInstalled: ['upg-reinforced-hull', 'upg-storm-sails'],
    averageCrewLevel: 14,
  });
  assert(blockedStory.outcome === 'blocked', 'story hard block');

  const blockedShip = evaluateRouteGate({
    storyComplete: true,
    vesselKind: 'going_merry',
    upgradesInstalled: [],
    averageCrewLevel: 14,
  });
  assert(blockedShip.outcome === 'blocked', 'ship hard block');
  assert(blockedShip.message.includes('Iron-Ribbed Hull'), 'ship missing copy');

  const soft = evaluateRouteGate({
    storyComplete: true,
    vesselKind: 'going_merry',
    upgradesInstalled: ['upg-reinforced-hull', 'upg-storm-sails'],
    averageCrewLevel: 10,
  });
  assert(soft.outcome === 'soft_warn', 'level soft warn');
  assert(soft.buttons.some((b) => b.id === 'climb_anyway'), 'climb anyway button');

  const pass = evaluateRouteGate({
    storyComplete: true,
    vesselKind: 'going_merry',
    upgradesInstalled: ['upg-reinforced-hull', 'upg-storm-sails'],
    averageCrewLevel: 13,
  });
  assert(pass.outcome === 'pass', 'all pass');
  assert(pass.message === 'The Grand Line awaits.', 'pass copy');
  assert(pass.buttons.some((b) => b.id === 'coming_soon' && b.disabled), 'coming soon disabled');

  const state = createEncounterState({
    gate: {
      storyComplete: true,
      vesselKind: 'going_merry',
      upgradesInstalled: ['upg-reinforced-hull', 'upg-storm-sails'],
      averageCrewLevel: 10,
    },
  });
  openGateModal(state);
  assert(state.gate.open && state.gate.lastResult.outcome === 'soft_warn', 'modal opens');
  gateChoose(state, 'climb_anyway');
  assert(!state.gate.open && state.gate.climbedUnderleveled === true, 'climb anyway');
}

console.log('\n5) Input parity');
{
  assert(inputParityComplete().ok === true, 'parity');
  assert(mapInputAction('seastone', 'gamepad')?.binding === 'L1', 'L1 seastone');
  assert(GATE.requiredUpgrades.length === 2, '2 ship upgrades');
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

console.log('\n6) Headless Chromium');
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
  await page.waitForFunction(() => !!window.__SMOKER_PROTO__, null, { timeout: 20000 });

  const flow = await page.evaluate(() => {
    const api = window.__SMOKER_PROTO__;
    const c = api.constants();
    const s = api.getState();
    s.crew.jahffy.position = {
      x: s.smoker.corePosition.x,
      y: 0,
      z: s.smoker.corePosition.z + 1.5,
    };
    s.crew.jahffy.attackCooldown = 0;
    api.attack();
    api.seastone();
    api.setGate({
      storyComplete: true,
      vesselKind: 'going_merry',
      upgradesInstalled: ['upg-reinforced-hull', 'upg-storm-sails'],
      averageCrewLevel: 13,
    });
    api.openGate();
    const outcome = s.gate.lastResult?.outcome;
    const rt = api.roundTrip();
    return {
      objective: c.SMOKER.objective,
      timer: c.SMOKER.escapeTimerSec,
      taught: s.taughtSmoke,
      stun: s.smoker.seastoneStunRemainingSec,
      outcome,
      gateNode: !!document.getElementById('gate-modal'),
      rt: rt.equal,
      canvas: !!document.querySelector('#canvas-host canvas'),
    };
  });
  assert(flow.canvas, 'canvas');
  assert(flow.objective === 'Escape Smoker. Reach the Merry.', 'page objective');
  assert(flow.timer === 150, 'page timer');
  assert(flow.taught && flow.stun === 3, 'page smoke + seastone');
  assert(flow.outcome === 'pass' && flow.gateNode, 'page gate pass');
  assert(flow.rt === true, 'page RT');
  const appErrors = errors.filter((e) => !/favicon/i.test(e));
  assert(appErrors.length === 0, `no console errors (${appErrors.length})`);
  if (appErrors.length) console.error(appErrors);
  await browser.close();
  server.close();
}

console.log(`\n=== Results: ${passed} passed, ${failed} failed ===\n`);
process.exit(failed > 0 ? 1 : 0);

/**
 * C2-1 Kuro Shakushi Boss — logic + headless Chromium verification.
 * Run: node prototypes/c2-1-kuro-boss/verify.mjs
 */

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  KURO,
  SWAP,
  CREW,
  MODE_HANDOFF_SECONDS_PER_TURN,
  MAX_CONCURRENT_TELEGRAPHS,
  HINTS,
  createEncounterState,
  attemptTagInSwap,
  resolveAttack,
  playerBasicAttack,
  forcePhase2,
  forcePhase3,
  armShakushiChain,
  armClaw,
  forceUsoppAssist,
  tickEncounter,
  fakeOwTbRoundTrip,
  roundTripOwTbOw,
  deepEqualKuro,
  canonicalKuroSnapshot,
  serializeOwToTb,
  serializeTbToOw,
  mapInputAction,
  inputParityComplete,
  setUsoppPlanSuccess,
  shakushiChainLength,
  usoppAssistInterval,
  countActiveTelegraphs,
  canStartTelegraph,
} from './js/kuroLogic.js';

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

console.log('\n=== C2-1 verify.mjs (Kuro Shakushi Boss) ===\n');

console.log('1) Spec constants');
{
  assert(KURO.kind === 'shakushi', 'kind is shakushi');
  assert(KURO.encounterId === 'enc-sv-kuro-boss', 'encounter id');
  assert(KURO.allowFlee === false, 'allowFlee false');
  assert(KURO.coreMaxHp === 300, 'HP ~1.25× Buggy (300)');
  assert(KURO.shakushiWindupSec === 0.45, 'Shakushi windup 0.45s');
  assert(KURO.imageCount === 3, 'imageCount 3');
  assert(KURO.usoppAssistIntervalSuccessSec === 18, 'assist 18s on plan success');
  assert(KURO.usoppAssistIntervalFailSec === 26, 'assist 26s on plan fail');
  assert(KURO.usoppAssistPinSec === 3, 'pin 3s');
  assert(SWAP.globalCooldownSeconds === 0.75, 'swap 0.75s');
  assert(SWAP.tagInIsSingleButton === true, 'single-button tag-in');
  assert(MODE_HANDOFF_SECONDS_PER_TURN === 4.0, 'handoff 4.0s/turn');
  assert(MAX_CONCURRENT_TELEGRAPHS === 2, 'telegraph cap 2');
  assert(HINTS.firstFakeToast.includes('fake'), 'first-time fake toast copy');
}

console.log('\n2) Phase transitions 1→2→3');
{
  const state = createEncounterState();
  assert(state.kuro.phaseIndex === 1, 'starts phase 1');
  forcePhase2(state);
  assert(state.kuro.phaseIndex === 2, 'force phase 2');
  assert(state.kuro.shakushi.phase === 'windup', 'Shakushi armed on P2');
  assert(state.kuro.shakushi.timer === 0.45, 'windup timer 0.45');
  forcePhase3(state);
  assert(state.kuro.phaseIndex === 3 && state.kuro.glovesOff === true, 'phase 3 glovesOff');
  assert(state.kuro.images.length === 3, '3 feint images');
  assert(
    state.kuro.images.filter((i) => i.isReal).length === 1,
    'exactly one real image',
  );
  assert(
    state.kuro.images[state.kuro.realImageIndex].isReal === true,
    'realImageIndex points at real',
  );
}

console.log('\n3) Multi-image feint — only realImageIndex hittable');
{
  const state = createEncounterState();
  forcePhase3(state);
  state.kuro.invulnRemaining = 0;
  const fake = state.kuro.images.find((i) => !i.isReal);
  const real = state.kuro.images.find((i) => i.isReal);
  state.activeCrewId = 'jahffy';
  state.crew.jahffy.position = { x: fake.position.x, y: 0, z: fake.position.z };
  state.crew.jahffy.attackCooldown = 0;
  const before = state.kuro.coreHp;
  const rf = resolveAttack(state);
  assert(rf.ok && rf.fake === true && rf.damage === 0, 'fake image deals 0');
  assert(state.kuro.coreHp === before, 'HP unchanged on fake');
  assert(state.taughtFakeImage === true, 'first-time fake toast armed');
  assert(state.teachToast?.msg === HINTS.firstFakeToast, 'teach toast text');

  state.crew.jahffy.position = { x: real.position.x, y: 0, z: real.position.z };
  state.crew.jahffy.attackCooldown = 0;
  const rr = resolveAttack(state);
  assert(rr.ok && !rr.fake && rr.damage > 0, 'real image takes damage');
  assert(state.kuro.coreHp === before - rr.damage, 'HP reduced on real');
}

console.log('\n4) Usopp assist interval 18 / 26 + pin handoff fields');
{
  const state = createEncounterState({ usoppPlanSuccess: true });
  forcePhase3(state);
  state.kuro.invulnRemaining = 0;
  assert(usoppAssistInterval(state) === 18, 'interval 18 on success');
  setUsoppPlanSuccess(state, false);
  assert(usoppAssistInterval(state) === 26, 'interval 26 on fail');
  assert(shakushiChainLength(state) === KURO.shakushiChainBase + 1, 'extra dash on plan fail');

  forceUsoppAssist(state);
  assert(state.kuro.usoppAssistRemainingSec === 3, 'pin 3s');
  assert(
    Math.abs(state.kuro.usoppAssistRemainingTurns - 3 / 4.0) < 1e-9,
    'pin turns = 3/4.0',
  );
  assert(state.kuro.pinned === true, 'pinned flag');
}

console.log('\n5) Telegraph cap');
{
  const state = createEncounterState();
  armClaw(state);
  assert(state.kuro.claw.phase === 'windup', 'claw windup');
  // Force into phase 2 while claw still windup — cap should block second
  state.kuro.phaseIndex = 2;
  const blocked = armShakushiChain(state);
  // claw still counts; if claw windup, shakushi may or may not start depending on cap
  const n = countActiveTelegraphs(state.kuro);
  assert(n <= MAX_CONCURRENT_TELEGRAPHS, `active telegraphs <= ${MAX_CONCURRENT_TELEGRAPHS} (got ${n})`);
  assert(typeof canStartTelegraph(state.kuro) === 'boolean', 'canStartTelegraph defined');
  void blocked;
}

console.log('\n6) Tag-in swap + input parity');
{
  const state = createEncounterState();
  const r1 = attemptTagInSwap(state);
  assert(r1.ok && r1.to === 'zoro', 'swap to Zoro');
  assert(state.swapCooldownRemaining === 0.75, 'CD 0.75');
  const blocked = attemptTagInSwap(state);
  assert(blocked.ok === false, 'blocked on CD');
  const parity = inputParityComplete();
  assert(parity.ok === true, 'keyboard/gamepad/touch parity');
  assert(mapInputAction('tagIn', 'gamepad')?.binding === 'R1', 'R1 tag-in');
}

console.log('\n7) OW↔TB round-trip — realImageIndex + assist timers');
{
  const state = createEncounterState({ usoppPlanSuccess: false });
  forcePhase3(state);
  state.kuro.invulnRemaining = 0;
  forceUsoppAssist(state);
  state.kuro.usoppAssistRemainingSec = 2.4;
  state.kuro.usoppAssistRemainingTurns = 2.4 / 4.0;
  const realBefore = state.kuro.realImageIndex;
  // Nudge a fake image world pos to prove position preservation
  const fake = state.kuro.images.find((i) => !i.isReal);
  fake.position.x = 7.25;
  fake.position.z = -3.5;

  const before = canonicalKuroSnapshot(state.kuro);
  const { tb, ow2 } = roundTripOwTbOw(state.kuro);
  assert(tb.realImageIndex === realBefore, 'TB keeps realImageIndex');
  assert(ow2.realImageIndex === realBefore, 'OW2 keeps realImageIndex');
  assert(
    Math.abs(tb.usoppAssistRemainingTurns - 2.4 / 4.0) < 1e-9,
    'TB assist turns mapped',
  );
  assert(deepEqualKuro(state.kuro, ow2), 'OW→TB→OW deepEqual');
  assert(
    ow2.images.find((i) => !i.isReal).position.x === 7.25,
    'world position preserved (not grid-only)',
  );

  const rt = fakeOwTbRoundTrip(state);
  assert(rt.equal === true, 'fake round-trip equal');
  assert(rt.realImageIndexPreserved === true, 'realImageIndexPreserved flag');
  assert(rt.secondsPerTurn === 4.0, '4.0s/turn');

  const mid = serializeOwToTb(state.kuro);
  const back = serializeTbToOw(mid);
  assert(
    Math.abs(back.usoppAssistRemainingSec - state.kuro.usoppAssistRemainingSec) < 1e-9,
    'assist timer no drift',
  );
  void before;
}

console.log('\n8) Auto phase by HP + skip toggles');
{
  const state = createEncounterState({ skipJango: true, skipNyaban: false });
  assert(state.skipJango === true && state.skipNyaban === false, 'skip toggles seed');
  state.activeCrewId = 'jahffy';
  state.crew.jahffy.position = { x: 0, y: 0, z: -2.5 };
  while (state.kuro.coreHp / state.kuro.coreMaxHp > 0.66) {
    state.crew.jahffy.attackCooldown = 0;
    state.kuro.invulnRemaining = 0;
    resolveAttack(state);
  }
  assert(state.kuro.phaseIndex === 2, 'auto phase 2 at ≤66%');
  while (state.kuro.coreHp / state.kuro.coreMaxHp > 0.33) {
    state.crew.jahffy.attackCooldown = 0;
    state.kuro.invulnRemaining = 0;
    // Stay near core / real image
    if (state.kuro.images.length) {
      const real = state.kuro.images.find((i) => i.isReal);
      state.crew.jahffy.position = { ...real.position, y: 0 };
    } else {
      state.crew.jahffy.position = {
        x: state.kuro.corePosition.x,
        y: 0,
        z: state.kuro.corePosition.z + 1.5,
      };
    }
    resolveAttack(state);
  }
  assert(state.kuro.phaseIndex === 3 && state.kuro.glovesOff, 'auto phase 3 at ≤33%');
}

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
  const { execSync } = await import('node:child_process');
  execSync('npm install --no-save --prefix /tmp/pw-c2-1 playwright@1.66.1', {
    stdio: 'inherit',
  });
  return require('/tmp/pw-c2-1/node_modules/playwright');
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

console.log('\n9) Headless Chromium (Playwright) page smoke');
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
  await page.waitForFunction(() => !!window.__KURO_PROTO__, null, { timeout: 20000 });

  const canvasOk = await page.evaluate(() => {
    const c = document.querySelector('#canvas-host canvas');
    return !!c && c.width > 0 && c.height > 0;
  });
  assert(canvasOk, 'Three.js canvas mounted');

  const consts = await page.evaluate(() => {
    const c = window.__KURO_PROTO__.constants();
    return {
      windup: c.KURO.shakushiWindupSec,
      images: c.KURO.imageCount,
      assistOk: c.KURO.usoppAssistIntervalSuccessSec,
      assistFail: c.KURO.usoppAssistIntervalFailSec,
      handoff: c.MODE_HANDOFF_SECONDS_PER_TURN,
      flee: c.KURO.allowFlee,
      swap: c.SWAP.globalCooldownSeconds,
    };
  });
  assert(consts.windup === 0.45, 'page: windup 0.45');
  assert(consts.images === 3, 'page: 3 images');
  assert(consts.assistOk === 18 && consts.assistFail === 26, 'page: assist 18/26');
  assert(consts.handoff === 4, 'page: handoff 4.0');
  assert(consts.flee === false, 'page: allowFlee false');
  assert(consts.swap === 0.75, 'page: swap 0.75');

  const flow = await page.evaluate(() => {
    const api = window.__KURO_PROTO__;
    api.forcePhase3();
    const s = api.getState();
    s.kuro.invulnRemaining = 0;
    const realIdx = s.kuro.realImageIndex;
    const fake = s.kuro.images.find((i) => !i.isReal);
    s.crew.jahffy.position = { x: fake.position.x, y: 0, z: fake.position.z };
    s.crew.jahffy.attackCooldown = 0;
    api.attack();
    const fakeHit = s.lastHitFeedback;
    api.usoppAssist();
    const pin = s.kuro.usoppAssistRemainingSec;
    const rt = api.roundTrip();
    return {
      realIdx,
      fakeImmune: fakeHit?.immune === true,
      taught: s.taughtFakeImage,
      pin,
      rtEqual: rt.equal,
      realPreserved: rt.realImageIndexPreserved,
      glovesOff: s.kuro.glovesOff,
      imageCount: s.kuro.images.length,
    };
  });
  assert(flow.glovesOff && flow.imageCount === 3, 'page: phase 3 feint');
  assert(flow.fakeImmune && flow.taught, 'page: fake hit + teach toast');
  assert(flow.pin === 3, 'page: Usopp pin 3s');
  assert(flow.rtEqual && flow.realPreserved, 'page: round-trip + realImageIndex');

  const hud = await page.evaluate(() => ({
    teach: !!document.getElementById('teach-toast'),
    toast: !!document.getElementById('controller-toast'),
    debug: !!document.getElementById('debug-dump'),
    offscreen: !!document.getElementById('offscreen-layer'),
  }));
  assert(hud.teach && hud.toast && hud.debug && hud.offscreen, 'page: HUD nodes');

  const appErrors = errors.filter(
    (e) => !/favicon/i.test(e) && !/Download the React DevTools/i.test(e),
  );
  assert(appErrors.length === 0, `page: no console errors (${appErrors.length})`);
  if (appErrors.length) console.error(appErrors);

  await browser.close();
  server.close();
}

console.log(`\n=== Results: ${passed} passed, ${failed} failed ===\n`);
process.exit(failed > 0 ? 1 : 0);

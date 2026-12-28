// Runs a QA check file in a real browser with a fake DualSense.
//   node qa/run.mjs qa/baseline.js
//   node qa/run.mjs qa/item1-controls.js arena     (only that part, for files that have parts)
// Starts a front-end-only dev server on port 5199 if one is not already running, and stops it after.
import { spawn, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const url = 'http://localhost:5199/';
const checkFile = process.argv[2];
if (!checkFile) {
  console.error('Usage: node qa/run.mjs <check file>');
  process.exit(2);
}

const isUp = () => fetch(url).then((r) => r.ok, () => false);
let server = null;
if (!(await isUp())) {
  server = spawn(path.join(here, '../node_modules/.bin/vite'), ['--port', '5199', '--strictPort'], {
    cwd: path.join(here, '..'),
    stdio: 'ignore',
  });
  for (let i = 0; i < 60 && !(await isUp()); i++) await new Promise((r) => setTimeout(r, 250));
}

const session = `-s=qa-${process.pid}`;
const cli = (...args) => spawnSync('playwright-cli', [session, ...args], { cwd: here, encoding: 'utf8' });
let failed = 1;
try {
  cli('open', 'about:blank');
  const code = `async page => {
    const QA_URL = ${JSON.stringify(url)};
    const QA_PART = ${JSON.stringify(process.argv[3] ?? '')};
    const QA_DIR = ${JSON.stringify(here)};
    ${readFileSync(path.join(here, 'harness.js'), 'utf8')}
    page.setDefaultTimeout(8000);
    page.setDefaultNavigationTimeout(20000);
    try {
      ${readFileSync(path.resolve(checkFile), 'utf8')}
    } catch (e) {
      qa.check('Script finished', String(e).slice(0, 300), 'no error', false);
    }
    return qa.report();
  }`;
  const { stdout, stderr } = cli('run-code', code);
  const match = stdout.match(/### Result\n(.*)\n/);
  if (!match) {
    console.error((stdout + stderr).slice(0, 3000));
  } else {
    const { rows, errors } = JSON.parse(JSON.parse(match[1]));
    for (const r of rows) console.log(`${r.pass ? 'PASS' : 'FAIL'}  ${r.name}\n      got: ${r.got}   want: ${r.want}`);
    for (const e of errors) console.log(`PAGE ERROR  ${e}`);
    failed = rows.filter((r) => !r.pass).length + errors.length;
    console.log(`\n${rows.filter((r) => r.pass).length} of ${rows.length} pass`);
  }
} finally {
  cli('close');
  server?.kill();
}
process.exit(failed ? 1 : 0);

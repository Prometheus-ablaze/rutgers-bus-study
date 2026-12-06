/* Runs every automated check and prints one line each. Exit code 1 if any fails.
 *   node engine/checks/run_all.js
 * Run it before committing (AGENTS.md, rule 5). The raw-data check is separate, since a fresh clone has no raw data:
 *   .venv/Scripts/python engine/checks/check_raw.py */
const { spawnSync } = require('child_process');
const path = require('path');

const checks = [
  ['geo bundle vs story bundle', 'check_geo.js'],
  ['colour schemes (contrast)', 'check_palette.js'],
  ['bus spec vs engine capacity', 'check_spec.js'],
  ['wireframe models', 'test_models.mjs'],
  ['3D replay agrees with 2D map', 'test_parity.mjs'],
];
let failed = 0;
for (const [label, file] of checks) {
  const t = Date.now();
  const r = spawnSync(process.execPath, [path.join(__dirname, file)], { encoding: 'utf8' });
  const last = (r.stdout || '').trim().split('\n').pop();
  const ok = r.status === 0;
  if (!ok) failed++;
  console.log(`${ok ? 'pass' : 'FAIL'}  ${label.padEnd(30)} ${((Date.now() - t) / 1000).toFixed(1)} s  ${ok ? last : ''}`);
  if (!ok) console.log((r.stdout || '') + (r.stderr || ''));
}
console.log(failed ? `\n${failed} check(s) failed` : '\nall checks passed');
process.exit(failed ? 1 : 0);

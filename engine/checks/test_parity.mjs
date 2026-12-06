// Agreement test: the 3D view's replay.js must place every bus and every waiting crowd exactly where
// the 2D map (assets/web/story.js) does. The 2D functions are read out of story.js itself, so this keeps
// checking after either file changes. Usage: node engine/checks/test_parity.mjs
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';
import { buildReplay, busAt, waitingAt } from '../core/replay.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const P = require('../paths.js');   // engine/paths.js
const src = fs.readFileSync(path.join(here, '..', '..', 'assets', 'web', 'story.js'), 'utf8');
const grab = name => { const m = new RegExp(String.raw`function ${name}\([^)]*\) \{[\s\S]*?\r?\n  \}`).exec(src); if (!m) throw new Error('not found in story.js: ' + name); return m[0]; };
const R2 = {};
const make2D = new Function('R', `${grab('busAt')}\n${grab('waitingAt')}\nreturn { busAt, waitingAt };`);
const twoD = make2D(R2);

let fails = 0, checks = 0;
for (const [label, file] of [['class day', 'story_data.js'], ['finals day', 'finals_data.js']]) {
  const D = require(P.bundles(file));
  const rep = D.replay;
  const R = buildReplay(rep, 70);
  // the 2D model's structures, built the same way story.js loadReplay does
  const stopWait = rep.stops.map(() => []);
  for (const e of rep.ev) stopWait[e[1]].push([e[3], e[5]]);
  stopWait.forEach(a => a.sort((x, y) => x[0] - y[0]));
  R2.stopWait = stopWait;
  let busMismatch = 0, waitMismatch = 0, inService = 0;
  for (let t = 5.5 * 3600; t <= 27 * 3600; t += 97) {        // every 97 s: hits dwells and moves
    for (const v of R.vehicles) {
      const a = busAt(v, t), b = twoD.busAt({ ev: v.ev }, t);
      checks++;
      const same = (a === null && b === null) || (a && b && a.stop === b.stop && a.next === b.next && Math.abs(a.f - b.f) < 1e-9 && a.load === b.load);
      if (!same) { busMismatch++; if (busMismatch <= 3) console.log('FAIL', label, v.sign, t, a, b); }
      if (a) inService++;
    }
    for (let i = 0; i < rep.stops.length; i++) {
      checks++;
      if (waitingAt(R, i, t) !== twoD.waitingAt(i, t)) { waitMismatch++; if (waitMismatch <= 3) console.log('FAIL wait', label, i, t); }
    }
  }
  fails += busMismatch + waitMismatch;
  console.log(`${busMismatch || waitMismatch ? 'FAIL' : 'ok  '}  ${label}: ${R.vehicles.length} buses, ${busMismatch} bus and ${waitMismatch} queue mismatches (bus-in-service samples ${inService})`);
}
console.log(fails ? `\n${fails} mismatches in ${checks} checks` : `\nall ${checks} checks agree`);
process.exit(fails ? 1 : 0);

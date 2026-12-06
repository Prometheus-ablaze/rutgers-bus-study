/* Assembles the deployable site into dist/ (git-ignored; never edit it).
 *   node engine/build/site.js            build once
 *   node engine/build/site.js --watch    rebuild whenever a source file changes (for editing the look live)
 * The system comes from BUS_SYSTEM (default rutgers-nb). Then serve dist/ (port 8765) or deploy it:
 *   cd dist && vercel deploy --prod      (dist/.vercel, the project link, is kept between builds)
 *
 * dist/ has the layout the pages' relative URLs expect:
 *   dist/                index.html, story.js, ..., runner.html     <- assets/web/
 *                        engine.js, scenarios.js, worker.js         <- engine/core/
 *   dist/data/           the system's bundles                        <- data/systems/<system>/bundles/
 *   dist/ops/            the 3D view                                 <- assets/web/ops/
 *                        models.js, bus_spec.json                    <- assets/models/
 *                        palette.js, look.json                       <- assets/theme/
 *                        replay.js                                   <- engine/core/
 *   dist/vendor/three/   Three.js                                    <- assets/vendor/three/ */
const fs = require('fs');
const path = require('path');
const P = require('../paths.js');

const A = P.ASSETS, D = P.DIST;
const copies = [
  [path.join(A, 'web'), D],
  [path.join(P.CORE, 'engine.js'), path.join(D, 'engine.js')],
  [path.join(P.CORE, 'scenarios.js'), path.join(D, 'scenarios.js')],
  [path.join(P.CORE, 'worker.js'), path.join(D, 'worker.js')],
  [P.bundles(), path.join(D, 'data')],
  [path.join(A, 'models', 'models.js'), path.join(D, 'ops', 'models.js')],
  [path.join(A, 'models', 'bus_spec.json'), path.join(D, 'ops', 'bus_spec.json')],
  [path.join(A, 'theme', 'palette.js'), path.join(D, 'ops', 'palette.js')],
  [path.join(A, 'theme', 'look.json'), path.join(D, 'ops', 'look.json')],
  [path.join(P.CORE, 'replay.js'), path.join(D, 'ops', 'replay.js')],
  [path.join(A, 'vendor'), path.join(D, 'vendor')],
];

function build() {
  if (!fs.existsSync(P.bundles())) throw new Error(`No bundles for ${P.SYSTEM}: ${P.bundles()} is missing. Build them first (see AGENTS.md).`);
  fs.mkdirSync(D, { recursive: true });
  for (const e of fs.readdirSync(D)) if (e !== '.vercel') fs.rmSync(path.join(D, e), { recursive: true, force: true });
  let files = 0, bytes = 0;
  for (const [src, dst] of copies) {
    fs.cpSync(src, dst, { recursive: true, filter: (s) => !path.basename(s).startsWith('README') });
  }
  (function walk(d) {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (e.name === '.vercel') continue;
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p); else { files++; bytes += fs.statSync(p).size; }
    }
  })(D);
  console.log(`dist/ built for ${P.SYSTEM}: ${files} files, ${(bytes / 1e6).toFixed(1)} MB`);
}

build();

if (process.argv.includes('--watch')) {
  let timer = null;
  const again = () => { clearTimeout(timer); timer = setTimeout(() => { try { build(); } catch (e) { console.error(e.message); } }, 200); };
  for (const [src] of copies) fs.watch(src, { recursive: fs.statSync(src).isDirectory() }, again);
  console.log('watching assets/, engine/core/ and the bundles; Ctrl+C to stop');
}

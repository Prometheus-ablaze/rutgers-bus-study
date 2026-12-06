/* The only JavaScript module that knows where folders are (Node only; the site uses relative URLs inside dist/).
 *   const P = require('../paths.js');   P.bundles('rutgers_data.js'), P.runs('scenarios', 'baseline.json'), ...
 * Layout: see AGENTS.md and engine/paths.py (same names). The system defaults to rutgers-nb; set BUS_SYSTEM to change it. */
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const ALIASES = { rutgers: 'rutgers-nb' };
const SYSTEM = ALIASES[process.env.BUS_SYSTEM] || process.env.BUS_SYSTEM || 'rutgers-nb';
const SYSTEM_DIR = path.join(ROOT, 'data', 'systems', SYSTEM);
const sub = (name) => (...parts) => path.join(SYSTEM_DIR, name, ...parts);

module.exports = {
  ROOT,
  ENGINE: path.join(ROOT, 'engine'),
  CORE: path.join(ROOT, 'engine', 'core'),
  ASSETS: path.join(ROOT, 'assets'),
  DIST: path.join(ROOT, 'dist'),
  DOCS: path.join(ROOT, 'engine', 'docs'),
  SHOTS: path.join(ROOT, 'assets', 'shots'),
  SYSTEM,
  SYSTEM_DIR,
  raw: sub('raw'),
  inputs: sub('inputs'),
  observed: sub('observed'),
  runs: sub('runs'),
  metrics: sub('metrics'),
  bundles: sub('bundles'),
};

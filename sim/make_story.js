#!/usr/bin/env node
/* Builds sim/data/story_data.js for the story page (index.html):
 *   - one baseline run with the replay timeline (bus stop events, crowds, class arrivals per 5 min)
 *   - the summary of every scenario in sim/results/*.json (run `node sim/run.js --all` first)
 * Usage: node sim/make_story.js
 */
const fs = require('fs');
const path = require('path');
const RUSim = require('./engine.js');
const DATA = require('./data/rutgers_data.js');
const SCENARIOS = require('./scenarios.js');

const r = RUSim.run(DATA, { seed: 1, record: { timeline: true } });
const tl = r.timeline;
const pick = x => ({
  demand: x.demand, riders: x.riders, classes: x.classes, service: x.service, routes: x.routes,
  stops: x.stops, worstPassups: x.worstPassups, boardingsByHour: x.boardingsByHour,
});
const scen = {};
const dir = path.join(__dirname, 'results');
for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.json') && f !== 'optimize.json')) {
  const name = f.replace('.json', '');
  if (!SCENARIOS[name]) continue;
  scen[name] = Object.assign({ description: SCENARIOS[name].description }, pick(JSON.parse(fs.readFileSync(path.join(dir, f)))));
}
const out = {
  built: new Date().toISOString(),
  baseline: pick(r),
  replay: { vehicleRoutes: tl.vehicleRoutes, stops: tl.stops, ev: tl.vehicleEvents, classArrivals5min: tl.classArrivals5min },
  scenarios: scen,
};
const js = 'var STORY = ' + JSON.stringify(out) + ';\nif (typeof module !== "undefined") module.exports = STORY;\n';
fs.writeFileSync(path.join(__dirname, 'data', 'story_data.js'), js);
console.log(`story_data.js: ${(js.length / 1024).toFixed(0)} KB, ${tl.vehicleEvents.length} bus stop events, ${Object.keys(scen).length} scenarios`);

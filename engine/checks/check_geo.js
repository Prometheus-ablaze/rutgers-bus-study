#!/usr/bin/env node
// Sanity check for bundles/geo_data.js against bundles/story_data.js.
// Usage: node engine/checks/check_geo.js   (exit code 1 on any FAIL)
'use strict';

const path = require('path');

const P = require('../paths.js');   // engine/paths.js: the only place that knows folders
const STORY = require(P.bundles('story_data.js'));
const GEO = require(P.bundles('geo_data.js'));

const SNAP_LIMIT_M = 25;
const replay = STORY.replay;
const routeNames = [...new Set(replay.vehicleRoutes)];

// stop indices each route actually visits, from the ev rows
const vehicleRoute = replay.vehicleRoutes;
const visits = {};
for (const row of replay.ev) {
  const name = vehicleRoute[row[0]];
  if (!name) continue;
  (visits[name] = visits[name] || new Set()).add(row[1]);
}

const fails = [];
const lines = [];
const routeKeys = Object.keys(GEO.routes || {});

lines.push(`routes in vehicleRoutes: ${routeNames.length}`);
lines.push(`routes in geo_data: ${routeKeys.length}`);
lines.push(`stops in geo_data: ${GEO.stops.length} (STORY: ${replay.stops.length})`);
if (GEO.stops.length !== replay.stops.length) {
  fails.push('FAIL stop count mismatch between geo_data and STORY');
}

for (const name of routeNames) {
  const r = GEO.routes[name];
  if (!r) {
    fails.push(`FAIL route ${name} is in vehicleRoutes but missing from geo_data`);
    continue;
  }
  const snapVals = Object.entries(r.snap || {});
  let worst = null;
  for (const [si, d] of snapVals) {
    if (worst === null || d > worst.d) worst = { si: Number(si), d };
    if (d > SNAP_LIMIT_M) {
      fails.push(`FAIL route ${name} stop ${si} (${replay.stops[si].name}) snap ${d.toFixed(1)} m > ${SNAP_LIMIT_M} m`);
    }
  }
  const expected = [...(visits[name] || [])];
  const missingAt = expected.filter((si) => !(r.stopAt && String(si) in r.stopAt));
  for (const si of missingAt) {
    fails.push(`FAIL route ${name} stop ${si} (${replay.stops[si].name}) visited but has no stopAt entry`);
  }
  for (const sp of r.spurs || []) lines.push(`note: route ${name} stop ${sp.stop} (${sp.name}): the GTFS shape misses it by ${sp.metres} m; make_geo.py adds a spur to the stop`);
  const worstStr = worst ? `${worst.d.toFixed(1)} m (stop ${worst.si} ${replay.stops[worst.si].name})` : 'n/a';
  lines.push(
    `route ${name.padEnd(5)} shape length ${r.length.toFixed(1).padStart(8)} m  ` +
    `stops ${String(snapVals.length).padStart(2)}  worst snap ${worstStr}`
  );
}

for (const name of routeKeys) {
  if (!routeNames.includes(name)) {
    lines.push(`note: route ${name} in geo_data but not in vehicleRoutes`);
  }
}

console.log(lines.join('\n'));
if (fails.length) {
  console.log('');
  console.log(fails.join('\n'));
  console.log(`\n${fails.length} FAIL line(s)`);
  process.exitCode = 1;
} else {
  console.log('\nall checks passed');
}

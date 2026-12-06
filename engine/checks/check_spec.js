#!/usr/bin/env node
/* Sanity checks for bus_spec.json, so a shape edit can't produce an impossible bus.
   Usage: node engine/checks/check_spec.js   (exit code 1 on any failure) */
'use strict';
const S = require('../../assets/models/bus_spec.json');
const RUSim = require('../core/engine.js');

let fails = 0;
const line = (ok, msg) => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FAIL'}  ${msg}`); };
const overlap = (a0, a1, b0, b1) => a0 < b1 && b0 < a1;
const B = S.body, W = S.wheels, St = S.seats;

// capacity agrees with the simulation
const engineCap = RUSim.DEFAULTS.vehicle.capacity;
line(S.capacity.total === engineCap, `total capacity ${S.capacity.total} = engine capacity ${engineCap}`);
const groups = St.groups;
const seats = groups.reduce((n, g) => n + g.count, 0);
line(seats === S.capacity.seated, `seats drawn ${seats} (${groups.map(g => g.count).join(' + ')}) = seated capacity ${S.capacity.seated}`);

// each run of seats fits along the body, clear of the driver, the rear wall and (on the curb side) the doors
const hw = B.width / 2, wall = 0.08;
const span = g => g.side === 'rear' ? [g.from, g.from + St.seatDepth] : [g.from, g.from + g.count * St.seatWidth];
for (const g of groups) {
  const [x0, x1] = span(g);
  line(x0 >= 1.7 && x1 <= B.length - 0.3, `${g.name}: ${x0}–${x1.toFixed(2)} m between the driver area and the rear wall`);
  if (g.side === 'curb' || g.side === 'rear')
    for (const d of S.doors) line(!overlap(x0, x1, d.from, d.to), `${g.name} clear of the ${d.name} door (${d.from}–${d.to} m)`);
  if (g.side === 'rear') line(g.count * St.seatWidth <= B.width - 2 * wall, `${g.name}: ${g.count} seats fit across`);
}
// runs on the same side don't overlap; the rear bench doesn't overlap the side runs' seats
for (const side of ['street', 'curb']) {
  const runs = groups.filter(g => g.side === side).map(span).sort((p, q) => p[0] - q[0]);
  line(runs.every((r, i) => i === 0 || r[0] >= runs[i - 1][1]), `${side}-side seat runs don't overlap`);
}
const rear = groups.filter(g => g.side === 'rear').map(span);
const sideEnd = Math.max(...groups.filter(g => g.side !== 'rear').map(g => span(g)[1]));
line(rear.every(([x0]) => x0 >= sideEnd + (St.kneeRoom ?? 0.3)), 'rear bench behind the side seats, with knee room');

// the aisle between sideways seats (minus knee room on both sides) is wide enough to walk and stand in
const aisle = B.width - 2 * (wall + St.seatDepth + (St.kneeRoom ?? 0.3));
line(aisle >= 0.7, `aisle between knees ${aisle.toFixed(2)} m >= 0.7 m`);

// doors clear of wheel arches, inside the body
for (const d of S.doors) {
  line(d.from > 0 && d.to < B.length && d.to > d.from, `${d.name} door inside the body`);
  for (const ax of W.axles) {
    const a0 = ax - W.radius - W.archClearance, a1 = ax + W.radius + W.archClearance;
    line(!overlap(d.from, d.to, a0, a1), `${d.name} door clear of the wheel arch at ${ax} m`);
  }
}

// windows and heights make sense
const SW = S.sideWindows;
line(B.floorHeight < SW.beltLine && SW.beltLine < SW.top && SW.top < B.height, 'floor < belt line < window top < roof');
line(SW.start < SW.end && SW.end <= B.length, 'side windows inside the body');
line(W.radius * 2 < SW.beltLine + 0.2, 'wheels sit below the windows');
line(S.windscreen.top <= S.sign.centreY && S.sign.centreY < B.height, 'destination sign sits above the windscreen, below the roof');

// standing room for the rest of the riders (the same places the 3D view uses)
import('../../assets/models/models.js').then(({ standPlaces }) => {
  const standing = S.capacity.total - S.capacity.seated, spots = standPlaces(S).length;
  line(spots >= standing, `standing places ${spots} >= ${standing} standing riders`);
  console.log(fails ? `\n${fails} failed` : '\nall passed');
  process.exit(fails ? 1 : 0);
});

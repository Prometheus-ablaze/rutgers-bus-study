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
const seats = St.rowsAt.length * St.perRow[0] + St.rowsAt.length * St.perRow[1];
line(seats === S.capacity.seated, `seats drawn ${seats} = seated capacity ${S.capacity.seated}`);

// seats fit across the body
const across = (St.perRow[0] + St.perRow[1]) * St.seatWidth + St.aisleWidth;
line(across <= B.width - 0.2, `seat rows ${across.toFixed(2)} m wide fit inside ${B.width} m body with 0.1 m walls`);

// seats fit along the body, don't overlap each other, the doors or the driver
const rows = [...St.rowsAt].sort((a, b) => a - b);
line(rows.every((x, i) => i === 0 || x - rows[i - 1] >= St.seatDepth + 0.2), 'seat rows at least seat depth + 0.2 m apart');
line(rows[0] >= 1.8 && rows[rows.length - 1] + St.seatDepth <= B.length - 0.3, 'seats between the driver area and the rear wall');
for (const d of S.doors) {
  const hit = rows.filter(x => overlap(x, x + St.seatDepth, d.from, d.to));
  line(hit.length === 0, `no seat row in the ${d.name} door (${d.from}–${d.to} m)${hit.length ? ': rows at ' + hit.join(', ') : ''}`);
}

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

// standing room for the rest of the riders
const standing = S.capacity.total - S.capacity.seated;
const aisleSpots = Math.floor((rows[rows.length - 1] + St.seatDepth - rows[0]) / S.standing.spacing);
const doorSpots = S.doors.reduce((n, d) => n + Math.floor((d.to - d.from) / S.standing.spacing) * Math.floor((B.width - 0.2) / S.standing.spacing), 0);
line(aisleSpots + doorSpots >= standing, `standing spots ${aisleSpots} aisle + ${doorSpots} door areas >= ${standing} standing riders`);

console.log(fails ? `\n${fails} failed` : '\nall passed');
process.exit(fails ? 1 : 0);

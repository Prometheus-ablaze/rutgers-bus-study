// Node test for models.js. Run: node engine/checks/test_models.mjs
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { buildBus, buildPerson, buildDriver, buildStop, signText, signGlyphs } from '../../assets/models/models.js';

const dir = path.dirname(fileURLToPath(import.meta.url));
const spec = JSON.parse(fs.readFileSync(path.join(dir, '..', '..', 'assets', 'models', 'bus_spec.json'), 'utf8'));
let failed = 0;
const check = (name, cond, extra = '') => {
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${extra ? ' (' + extra + ')' : ''}`);
  if (!cond) failed++;
};

const { seated, total } = spec.capacity;
const tol = 0.15, L = spec.body.length, hw = spec.body.width / 2, H = spec.body.height;

for (const lod of [0, 1, 2]) {
  const bus = buildBus(spec, lod);
  check(`lod ${lod}: seatAnchors = capacity.seated`, bus.seatAnchors.length === seated, String(bus.seatAnchors.length));
  check(`lod ${lod}: standAnchors >= total - seated`, bus.standAnchors.length >= total - seated, String(bus.standAnchors.length));
  let bad = 0, multiple = true;
  for (const [name, arr] of Object.entries(bus.parts)) {
    if (arr.length % 6 !== 0) { multiple = false; console.log('  part not a multiple of 6:', name); }
    for (let i = 0; i < arr.length; i += 3) {
      const [x, y, z] = [arr[i], arr[i + 1], arr[i + 2]];
      if (x < -tol || x > L + tol || y < -tol || y > H + tol || z < -hw - tol || z > hw + tol) bad++;
    }
  }
  check(`lod ${lod}: every part length is a multiple of 6`, multiple);
  check(`lod ${lod}: all endpoints inside body box (+0.15 m)`, bad === 0, bad ? bad + ' outside' : '');
  const inDoor = bus.seatAnchors.filter(([x, , z]) => z > 0 && spec.doors.some((d) => x >= d.from && x <= d.to));
  check(`lod ${lod}: no seat anchor in a door x-range on the +z half`, inDoor.length === 0);
  check(`lod ${lod}: sign dots = dotsWide*dotsHigh`, bus.signDots.length === spec.sign.dotsWide * spec.sign.dotsHigh);
  check(`lod ${lod}: 4 wheel centres`, bus.wheelCentres.length === 4);
}
const b0 = buildBus(spec, 0);
check('lod 0: spokes = wheels * spokes per wheel', b0.parts.spokes.length / 6 === 4 * spec.wheels.spokes);
check(`lod 0: seats part has ${seated} seats x 24 edges`, b0.parts.seats.length / 6 === seated * 24);
check('buildDriver returns segments', buildDriver(spec).length > 0 && buildDriver(spec).length % 6 === 0);

const stop = buildStop();
check('buildStop queueAnchors >= 60', stop.queueAnchors.length >= 60, String(stop.queueAnchors.length));
check('buildStop parts multiples of 6', Object.values(stop.parts).every((a) => a.length > 0 && a.length % 6 === 0));

for (const pose of ['stand', 'sit', 'drive']) {
  const p = buildPerson(pose);
  check(`buildPerson('${pose}') multiple of 6`, p.length > 0 && p.length % 6 === 0);
}
const p = buildPerson('stand');
let lo = Infinity, hi = -Infinity;
for (let i = 1; i < p.length; i += 3) { lo = Math.min(lo, p[i]); hi = Math.max(hi, p[i]); }
check("buildPerson('stand') height 1.6-1.9 m", hi - lo >= 1.6 && hi - lo <= 1.9, (hi - lo).toFixed(2) + ' m');

check('signGlyphs has A-Z and 0-9', [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'].every((c) => signGlyphs[c] && signGlyphs[c].length === 7 && signGlyphs[c].every((r) => /^[01]{5}$/.test(r))));
check("signText('LX',20,7).fits", signText('LX', 20, 7).fits === true);
const rexb = signText('REXB', 20, 7);
check("signText('REXB',20,7) fits matches 4*6-1 <= 20", rexb.fits === (4 * 6 - 1 <= 20), 'fits=' + rexb.fits);
check("signText('LX') lights some dots, all in range", (() => { const s = signText('LX', 20, 7).lit; return s.size > 0 && [...s].every((i) => i >= 0 && i < 140); })());

console.log(failed ? `\n${failed} FAILED` : '\nall passed');
process.exit(failed ? 1 : 0);

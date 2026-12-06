// models.js: procedural wireframe models for the Ops view (bus, driver, people, bus stop, sign font).
// Pure JS, no THREE and no DOM. Every model is a flat list of line segments
// [x1,y1,z1, x2,y2,z2, ...] in metres. Only bus_spec.json decides the bus shape.
//
// Bus-local axes: x from the front bumper (0) back to the rear, y up from the road,
// z across with 0 on the centre line and +z the curb (door) side. The bus travels towards -x.
// People are built facing +x (or -x with facing = -1), y up, z sideways.

const TAU = Math.PI * 2;

// ---- small segment builder -------------------------------------------------
class Seg {
  constructor() { this.a = []; }
  line(p, q) { this.a.push(p[0], p[1], p[2], q[0], q[1], q[2]); return this; }
  poly(pts, closed) {
    for (let i = 0; i + 1 < pts.length; i++) this.line(pts[i], pts[i + 1]);
    if (closed && pts.length > 2) this.line(pts[pts.length - 1], pts[0]);
    return this;
  }
  // n-gon from fn(angle) -> point
  loop(n, fn, a0 = 0) {
    const pts = [];
    for (let i = 0; i < n; i++) pts.push(fn(a0 + (i / n) * TAU));
    return this.poly(pts, true);
  }
  box(x0, y0, z0, x1, y1, z1) {
    const c = (x, y, z) => [x, y, z];
    const b = [c(x0, y0, z0), c(x1, y0, z0), c(x1, y0, z1), c(x0, y0, z1)];
    const t = [c(x0, y1, z0), c(x1, y1, z0), c(x1, y1, z1), c(x0, y1, z1)];
    this.poly(b, true).poly(t, true);
    for (let i = 0; i < 4; i++) this.line(b[i], t[i]);
    return this;
  }
  rectXY(z, x0, x1, y0, y1) { return this.poly([[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], true); }
  rectYZ(x, y0, y1, z0, z1) { return this.poly([[x, y0, z0], [x, y0, z1], [x, y1, z1], [x, y1, z0]], true); }
}

// ---- 5x7 dot font ----------------------------------------------------------
export const signGlyphs = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01110', '10001', '10000', '10000', '10000', '10001', '01110'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01110', '10001', '10000', '10111', '10001', '10001', '01111'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['01110', '00100', '00100', '00100', '00100', '00100', '01110'],
  J: ['00111', '00010', '00010', '00010', '00010', '10010', '01100'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  Q: ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '11011', '10001'],
  X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
  0: ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  1: ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  2: ['01110', '10001', '00001', '00010', '00100', '01000', '11111'],
  3: ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  4: ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  5: ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  6: ['00110', '01000', '10000', '11110', '10001', '10001', '01110'],
  7: ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  8: ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  9: ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
  '-': ['00000', '00000', '00000', '11111', '00000', '00000', '00000'],
};

// Lit dot indices (row * dotsWide + col) for `text` on a dotsWide x dotsHigh matrix.
// Glyphs are 5 wide with a 1-dot gap, so n characters need n*6-1 columns.
// If that fits the text is centred; if not it is left-aligned and cut off at the edge (fits:false).
export function signText(text, dotsWide, dotsHigh) {
  const chars = String(text == null ? '' : text).toUpperCase().split('');
  const width = chars.length ? chars.length * 6 - 1 : 0;
  const fits = width <= dotsWide;
  const col0 = fits ? Math.floor((dotsWide - width) / 2) : 0;
  const row0 = Math.floor((dotsHigh - 7) / 2);
  const lit = new Set();
  chars.forEach((ch, k) => {
    const g = signGlyphs[ch] || signGlyphs[' '];
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 5; c++) {
        if (g[r][c] !== '1') continue;
        const cc = col0 + k * 6 + c, rr = row0 + r;
        if (cc >= 0 && cc < dotsWide && rr >= 0 && rr < dotsHigh) lit.add(rr * dotsWide + cc);
      }
    }
  });
  return { lit, fits, width };
}

// One short horizontal dash per dot (a dot at line-art scale). `indices` null = all dots.
// Used by the renderer for lit dots (pass the lit set) and off dots (pass the complement).
export function signDotSegments(signDots, dot, indices) {
  const out = [];
  const idx = indices || signDots.keys();
  for (const i of idx) {
    const d = signDots[i];
    out.push(d[0], d[1], d[2] - dot / 2, d[0], d[1], d[2] + dot / 2);
  }
  return out;
}

// ---- people ----------------------------------------------------------------
// buildPerson(pose, facing): minimal wireframe human, 1.75 m tall standing.
//   'stand': origin at the feet.
//   'sit' / 'drive': origin at the seat point (hip, on top of the cushion); feet 0.45 m below.
//   'drive' is 'sit' with both hands forward on a steering wheel (hands 0.47 m ahead, 0.38 m up, 0.19 m either side).
// facing = 1 looks along +x (default); -1 looks along -x (riders on the bus face the front, which is -x).
export function buildPerson(pose = 'stand', facing = 1) {
  const S = new Seg();
  const P = (f, u, s) => [facing * f, u, s]; // forward, up, side
  const sit = pose !== 'stand';
  const o = sit ? -0.92 : 0; // lowers head/torso so the hip sits at y = 0 when seated
  const hc = 1.65 + o, r = 0.1, sh = 1.42 + o, hip = 0.92 + o;
  // head: two crossed 8-gons (reads as a small sphere from any side)
  S.loop(8, (a) => P(r * Math.cos(a), hc + r * Math.sin(a), 0));
  S.loop(8, (a) => P(0, hc + r * Math.sin(a), r * Math.cos(a)));
  S.line(P(0, hc - r, 0), P(0, sh, 0)); // neck + spine
  S.line(P(0, sh, 0), P(0, hip, 0));
  S.poly([P(0, sh, -0.2), P(0, sh, 0.2), P(0, hip, 0.14), P(0, hip, -0.14)], true); // torso
  for (const s of [-1, 1]) {
    let elbow, hand;
    if (pose === 'drive') { elbow = P(0.2, 0.22, 0.26 * s); hand = P(0.47, 0.38, 0.19 * s); }
    else if (sit) { elbow = P(0.07, 0.24, 0.25 * s); hand = P(0.3, 0.08, 0.17 * s); }
    else { elbow = P(0.03, 1.12, 0.25 * s); hand = P(0.05, 0.86, 0.23 * s); }
    S.poly([P(0, sh, 0.2 * s), elbow, hand]);
    if (sit) {
      const k = P(0.42, 0.03, 0.11 * s), an = P(0.42, -0.42, 0.11 * s);
      S.poly([P(0, hip, 0.1 * s), k, an, P(0.56, -0.44, 0.11 * s)]);
      S.line(an, P(0.36, -0.44, 0.11 * s));
    } else {
      const an = P(0, 0.07, 0.11 * s);
      S.poly([P(0, hip, 0.1 * s), P(0.02, 0.48, 0.11 * s), an, P(0.15, 0, 0.11 * s)]);
      S.line(an, P(-0.05, 0, 0.11 * s));
    }
  }
  return S.a;
}

// Driver in bus-local coordinates: person in 'drive' pose, seat, steering wheel ring, dashboard line.
// Seat point near x = 0.9, on the -z (driver) side, facing the front (-x).
export function buildDriver(spec) {
  const fl = spec.body.floorHeight, sx = 0.95, sz = -0.7;
  const sy = fl + spec.seats.seatHeight; // top of the cushion
  const S = new Seg();
  const person = buildPerson('drive', -1);
  for (let i = 0; i < person.length; i += 3) S.a.push(person[i] + sx, person[i + 1] + sy, person[i + 2] + sz);
  // driver seat: cushion and back
  S.box(sx - 0.23, sy - 0.1, sz - 0.25, sx + 0.23, sy, sz + 0.25);
  S.box(sx + 0.17, sy, sz - 0.23, sx + 0.23, sy + 0.62, sz + 0.23);
  // steering wheel: ring tilted 35 degrees, centred where the hands are
  const c = [sx - 0.47, sy + 0.38, sz], rr = 0.19, tilt = 35 * Math.PI / 180;
  const u = [-Math.sin(tilt), Math.cos(tilt)];
  S.loop(12, (a) => [c[0] + rr * Math.sin(a) * u[0], c[1] + rr * Math.sin(a) * u[1], c[2] + rr * Math.cos(a)]);
  S.line(c, [c[0] - 0.22, c[1] - 0.3, c[2]]); // column down to the dash
  // dashboard line across the cab
  S.line([0.28, 0.9, -1.22], [0.28, 0.9, 1.22]);
  return S.a;
}

// ---- bus -------------------------------------------------------------------
// Body cross-section (y,z) as a closed loop: straight sides, rounded top corners, slight roof crown.
function bodyProfile(B, arcN) {
  const hw = B.width / 2, r = B.cornerRadius, yb = B.skirtHeight, yt = B.height - B.roofCrown;
  const pts = [[yb, -hw]]; // entries are [y, z]
  for (let i = 0; i <= arcN; i++) { const a = Math.PI - (i / arcN) * (Math.PI / 2); pts.push([yt - r + r * Math.sin(a), -hw + r + r * Math.cos(a)]); }
  pts.push([B.height, 0]);
  for (let i = 0; i <= arcN; i++) { const a = Math.PI / 2 - (i / arcN) * (Math.PI / 2); pts.push([yt - r + r * Math.sin(a), hw - r + r * Math.cos(a)]); }
  pts.push([yb, hw]);
  return pts;
}

// Side window panes: three before and three after the middle door, same on both sides.
function sidePanes(spec) {
  const SW = spec.sideWindows, mid = spec.doors.find((d) => d.name === 'middle');
  const segs = mid ? [[SW.start, mid.from - 0.15], [mid.to + 0.15, SW.end]] : [[SW.start, SW.end]];
  const per = SW.panesPerSide / segs.length, gap = SW.frame, panes = [];
  for (const [a, b] of segs) {
    const w = (b - a - gap * (per - 1)) / per;
    for (let i = 0; i < per; i++) panes.push([a + i * (w + gap), a + i * (w + gap) + w]);
  }
  return panes;
}

// Seat places from spec.seats.groups. Each group is a run of seats along one wall or a bench across the rear:
//   { side: 'street' | 'curb' | 'rear', facing: 'aisle' | 'front', from: x of the run's front edge (m), count }
// 'street'/'curb' runs with facing 'aisle' are sideways seats, back to the wall (as on Rutgers buses);
// facing 'front' turns a wall run into forward-facing single seats; 'rear' is a forward-facing bench against the rear wall.
// Returns one place per seat: centre (x, z), yaw for the seated figure (0 = faces the front, -x), cushion and back boxes
// [x0, x1, z0, z1] in plan, and the knee zone that standing riders keep clear of.
export function seatPlaces(spec) {
  const B = spec.body, SE = spec.seats, hw = B.width / 2, wall = 0.08, w = SE.seatWidth, d = SE.seatDepth, knee = SE.kneeRoom ?? 0.3;
  const out = [];
  for (const g of SE.groups) {
    for (let i = 0; i < g.count; i++) {
      if (g.side === 'rear') {
        const x0 = g.from, z = -(g.count * w) / 2 + w * (i + 0.5);
        out.push({ x: x0 + d * 0.45, z, yaw: 0, group: g.name, cushion: [x0, x0 + d, z - w / 2, z + w / 2], back: [x0 + d - 0.07, x0 + d, z - w / 2, z + w / 2], knee: [x0 - knee, x0, z - w / 2, z + w / 2] });
        continue;
      }
      const sgn = g.side === 'curb' ? 1 : -1, zw = sgn * (hw - wall), zi = sgn * (hw - wall - d);
      const x = g.from + w * (i + 0.5), [za, zb] = [Math.min(zw, zi), Math.max(zw, zi)];
      if (g.facing === 'front') {
        out.push({ x: g.from + d * 0.45 + i * (d + 0.3), z: (zw + zi) / 2, yaw: 0, group: g.name,
          cushion: [g.from + i * (d + 0.3), g.from + i * (d + 0.3) + d, za, zb], back: [g.from + i * (d + 0.3) + d - 0.07, g.from + i * (d + 0.3) + d, za, zb], knee: [g.from + i * (d + 0.3) - knee, g.from + i * (d + 0.3), za, zb] });
      } else {
        const zk = sgn * (hw - wall - d - knee);
        out.push({ x, z: sgn * (hw - wall - d * 0.6), yaw: -sgn * Math.PI / 2, group: g.name,
          cushion: [x - w / 2, x + w / 2, za, zb], back: sgn > 0 ? [x - w / 2, x + w / 2, zb - 0.07, zb] : [x - w / 2, x + w / 2, za, za + 0.07],
          knee: [x - w / 2, x + w / 2, Math.min(zi, zk), Math.max(zi, zk)] });
      }
    }
  }
  return out;
}

// Standing places: a grid at spec.standing.spacing over the free floor (not on a seat or in front of one, not in the
// driver's cab or the front door step), front to back, centre lanes first.
export function standPlaces(spec) {
  const B = spec.body, sp = spec.standing.spacing, hw = B.width / 2, places = seatPlaces(spec);
  const inBox = (x, z, [x0, x1, z0, z1]) => x > x0 - 0.05 && x < x1 + 0.05 && z > z0 - 0.05 && z < z1 + 0.05;
  const lanes = [];
  for (let z = sp / 2; z < hw - 0.25; z += sp) lanes.push(-z, z);
  const out = [];
  for (let x = 1.75; x < B.length - 0.45; x += sp) {
    for (const z of lanes) {
      if (places.some((p) => inBox(x, z, p.cushion) || inBox(x, z, p.knee))) continue;
      out.push([x, B.floorHeight, z]);
    }
  }
  return out.sort((p, q) => p[0] - q[0] || Math.abs(p[2]) - Math.abs(q[2]));
}

// buildBus(spec, lod): lod 0 full, 1 box + window grid + 12-gon wheels, 2 a single arrow.
// Anchors: seatAnchors are torso centres 0.3 m above the cushion top (subtract SIT_RISE to get the 'sit' origin);
// seatAnchors[i][3] is the yaw for the seated figure (rotate about y; 0 = facing the front).
// standAnchors are feet positions on the floor. Stand anchors run front to back.
export const SIT_RISE = 0.3;

export function buildBus(spec, lod = 0) {
  const B = spec.body, W = spec.wheels, SE = spec.seats, SG = spec.sign;
  const L = B.length, hw = B.width / 2, H = B.height, fl = B.floorHeight;
  const parts = { body: [], windows: [], doors: [], wheels: [], spokes: [], seats: [], driver: [], sign: [] };
  const sBody = new Seg(), sWin = new Seg(), sDoor = new Seg(), sWheel = new Seg(), sSpoke = new Seg(), sSeat = new Seg(), sSign = new Seg();

  // anchors (same at every lod)
  const seatAnchors = [];
  const places = seatPlaces(spec);
  for (const p of places) seatAnchors.push([p.x, fl + SE.seatHeight + SIT_RISE, p.z, p.yaw]); // [x, y, z, yaw of the seated figure]
  const standAnchors = standPlaces(spec);

  const wheelCentres = [];
  for (const ax of W.axles) for (const s of [-1, 1]) wheelCentres.push([ax, W.radius, s * W.track / 2]);
  const doorCentres = {};
  for (const d of spec.doors) doorCentres[d.name] = [(d.from + d.to) / 2, fl + 0.9, (d.side === 'curb' ? 1 : -1) * hw];

  // sign dots: row-major from the top-left as seen from the front (looking along +x, +z is to the right)
  const signDots = [], sx = 0.08;
  for (let r = 0; r < SG.dotsHigh; r++) {
    for (let c = 0; c < SG.dotsWide; c++) {
      signDots.push([sx, SG.centreY + ((SG.dotsHigh - 1) / 2 - r) * SG.pitch, (c - (SG.dotsWide - 1) / 2) * SG.pitch]);
    }
  }
  const out = { parts, seatAnchors, standAnchors, driverSeat: [0.95, fl + SE.seatHeight, -0.7], doorCentres, wheelCentres, signDots, size: { length: L, width: B.width, height: H } };

  if (lod >= 2) {
    // single arrow along the bus, pointing at the front (x = 0)
    const y = 1.6;
    sBody.line([0, y, 0], [L, y, 0]).line([0, y, 0], [1.6, y, 0.8]).line([0, y, 0], [1.6, y, -0.8]).line([L, y - 0.2, 0], [L, y + 0.2, 0]);
    parts.body = sBody.a;
    return out;
  }

  const full = lod === 0;
  // ---- body: front and rear rings joined by longitudinal edges ----
  const prof = bodyProfile(B, full ? 4 : 2); // entries are [y, z]
  const ring = (x) => prof.map(([y, z]) => [x, y, z]);
  sBody.poly(ring(0), true).poly(ring(L), true);
  for (const [y, z] of prof) sBody.line([0, y, z], [L, y, z]);
  // floor outline
  sBody.poly([[0.1, fl, -hw + 0.1], [L - 0.1, fl, -hw + 0.1], [L - 0.1, fl, hw - 0.1], [0.1, fl, hw - 0.1]], true);
  if (full) {
    // wheel arches (upper half circles on both sides) and headlights
    for (const [cx, cy, cz] of wheelCentres) {
      const sz = Math.sign(cz) * hw, ar = W.radius + W.archClearance, pts = [];
      for (let i = 0; i <= 10; i++) { const a = (i / 10) * Math.PI; pts.push([cx + ar * Math.cos(a), cy + ar * Math.sin(a), sz]); }
      sBody.poly(pts);
    }
    for (const s of [-1, 1]) sBody.rectYZ(0, 0.55, 0.7, s * 0.95 - 0.15, s * 0.95 + 0.15);
  }

  // ---- windows ----
  const WS = spec.windscreen, RW = spec.rearWindow, SW = spec.sideWindows;
  // windscreen: bottom edge at x = 0, top edge raked back by `rake`; centre mullion
  const wb = hw - 0.15, wt = hw - 0.3;
  sWin.poly([[0, WS.bottom, -wb], [0, WS.bottom, wb], [WS.rake, WS.top, wt], [WS.rake, WS.top, -wt]], true);
  sWin.line([0, WS.bottom, 0], [WS.rake, WS.top, 0]);
  sWin.rectYZ(L, RW.bottom, RW.top, -hw + 0.4, hw - 0.4);
  if (full) sWin.line([L, RW.bottom, 0], [L, RW.top, 0]);
  for (const s of [-1, 1]) {
    for (const [x0, x1] of sidePanes(spec)) {
      sWin.rectXY(s * hw, x0, x1, SW.beltLine, SW.top);
      if (full) { const f = SW.frame / 2; sWin.rectXY(s * hw, x0 + f, x1 - f, SW.beltLine + f, SW.top - f); }
    }
  }

  // ---- doors (curb side), full detail only ----
  if (full) {
    for (const d of spec.doors) {
      const s = d.side === 'curb' ? 1 : -1, lw = (d.to - d.from) / d.leaves;
      for (let i = 0; i < d.leaves; i++) {
        const x0 = d.from + i * lw + 0.01, x1 = d.from + (i + 1) * lw - 0.01;
        sDoor.rectXY(s * hw, x0, x1, fl, SW.top);
        sDoor.rectXY(s * hw, x0 + 0.06, x1 - 0.06, 0.9, SW.top - 0.1);
      }
    }
  }

  // ---- wheels: 16-gon tyres (two faces + rim) at lod 0, one 12-gon at lod 1; spokes separate ----
  const tw = 0.14;
  for (const [cx, cy, cz] of wheelCentres) {
    const circle = (rad, n, z) => sWheel.loop(n, (a) => [cx + rad * Math.cos(a), cy + rad * Math.sin(a), z]);
    if (full) {
      circle(W.radius, 16, cz - tw); circle(W.radius, 16, cz + tw); circle(0.3, 16, cz + Math.sign(cz) * tw);
      for (let i = 0; i < 16; i += 2) {
        const a = (i / 16) * TAU;
        sWheel.line([cx + W.radius * Math.cos(a), cy + W.radius * Math.sin(a), cz - tw], [cx + W.radius * Math.cos(a), cy + W.radius * Math.sin(a), cz + tw]);
      }
      // spokes at angle 0 around the wheel centre; 6 consecutive segments per wheel, in wheelCentres order
      for (let i = 0; i < W.spokes; i++) {
        const a = (i / W.spokes) * TAU;
        sSpoke.line([cx + 0.06 * Math.cos(a), cy + 0.06 * Math.sin(a), cz], [cx + 0.3 * Math.cos(a), cy + 0.3 * Math.sin(a), cz]);
      }
    } else circle(W.radius, 12, cz + Math.sign(cz) * tw);
  }

  // ---- seats: cushion and back as outline boxes ----
  if (full) {
    const top = fl + SE.seatHeight;
    for (const p of places) {
      const [a0, a1, b0, b1] = p.cushion, [c0, c1, e0, e1] = p.back, g = 0.02;
      sSeat.box(a0 + g, top - 0.1, b0 + g, a1 - g, top, b1 - g);
      sSeat.box(c0 + g, top, e0 + g, c1 - g, top + SE.backHeight, e1 - g);
    }
    parts.driver = buildDriver(spec);
    // sign housing (the dots themselves come from signDots)
    const m = 0.035, hy = (SG.dotsHigh - 1) / 2 * SG.pitch + m, hz = (SG.dotsWide - 1) / 2 * SG.pitch + m;
    sSign.rectYZ(sx, SG.centreY - hy, SG.centreY + hy, -hz, hz);
  }

  parts.body = sBody.a; parts.windows = sWin.a; parts.doors = sDoor.a; parts.wheels = sWheel.a;
  parts.spokes = sSpoke.a; parts.seats = sSeat.a; parts.sign = sSign.a;
  return out;
}

// ---- bus stop --------------------------------------------------------------
// Glass-free shelter ~4 m long (along x), 1.6 m deep, 2.5 m high. Origin at the curb centre, +z toward the road;
// the shelter stands behind the curb (z < 0). Queue anchors are feet positions on the pavement beside the shelter,
// rows of 10 along x, first row nearest the curb, front of each row nearest the shelter.
export function buildStop(opts = {}) {
  const len = opts.length || 4, dep = opts.depth || 1.6, h = opts.height || 2.5;
  const x0 = -len / 2, x1 = len / 2, zf = -0.3, zb = zf - dep, ov = 0.15, hb = 0.1;
  const shelter = new Seg(), sign = new Seg(), bench = new Seg(), curb = new Seg();
  // roof: slight fall toward the road, with overhang
  const rb = h, rf = h - 0.1;
  shelter.poly([[x0 - ov, rb, zb - ov], [x1 + ov, rb, zb - ov], [x1 + ov, rf, zf + ov], [x0 - ov, rf, zf + ov]], true);
  shelter.line([x0, rb, zb], [x0, rf - 0.03, zf]).line([x1, rb, zb], [x1, rf - 0.03, zf]); // roof beams
  // four posts
  for (const x of [x0, x1]) for (const z of [zb, zf]) shelter.line([x, hb, z], [x, z === zb ? rb : rf - 0.03, z]);
  // back panel frame: outline, mid rail, two uprights
  shelter.rectXY(zb, x0, x1, hb, rb - 0.05);
  shelter.line([x0, 1.1, zb], [x1, 1.1, zb]);
  for (const f of [1 / 3, 2 / 3]) shelter.line([x0 + len * f, hb, zb], [x0 + len * f, rb - 0.05, zb]);
  // side panels
  for (const x of [x0, x1]) { shelter.rectYZ(x, hb, rb - 0.1, zb, zf); shelter.line([x, 1.1, zb], [x, 1.1, zf]); }
  // bench: plank, back rail, legs
  const bz0 = zb + 0.15, bz1 = bz0 + 0.42;
  bench.box(-1.2, 0.42, bz0, 1.2, 0.47, bz1);
  bench.line([-1.2, 0.85, bz0], [1.2, 0.85, bz0]);
  for (const x of [-1.2, 1.2]) { bench.line([x, 0, bz0 + 0.05], [x, 0.42, bz0 + 0.05]); bench.line([x, 0, bz1 - 0.05], [x, 0.42, bz1 - 0.05]); bench.line([x, 0.47, bz0], [x, 0.85, bz0]); }
  // sign pole with a small square flag facing along the street
  const px = x1 + 0.8, pz = -0.4;
  sign.line([px, 0, pz], [px, h, pz]);
  sign.rectYZ(px, h - 0.4, h - 0.05, pz, pz + 0.35);
  sign.rectYZ(px, h - 0.33, h - 0.12, pz + 0.07, pz + 0.28);
  // curb: two edge lines and the kerb top
  curb.line([-6, 0, 0], [6, 0, 0]).line([-6, 0.15, 0], [6, 0.15, 0]).line([-6, 0.15, -0.25], [6, 0.15, -0.25]);
  for (let x = -6; x <= 6; x += 3) curb.line([x, 0, 0], [x, 0.15, 0]).line([x, 0.15, 0], [x, 0.15, -0.25]);
  // queue: 6 rows of 10
  const queueAnchors = [];
  for (let row = 0; row < 6; row++) for (let i = 0; i < 10; i++) queueAnchors.push([px + 0.7 + i * 0.5, 0, -0.55 - row * 0.6]);
  return { parts: { shelter: shelter.a, sign: sign.a, bench: bench.a, curb: curb.a }, queueAnchors };
}

/* The day (one screen: 3D replay, minimap, clock, player) and the charts and lab of "Why are trips late"
   (drawn when that tab is shown; analysis.js runs its sub-tabs). The lab runs the engine in worker.js. */
(function () {
  'use strict';
  const S = window.STORY;
  const $ = id => document.getElementById(id);
  const NS = 'http://www.w3.org/2000/svg';
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fmt = n => Math.round(n).toLocaleString('en-US');
  const pct = x => (x * 100).toFixed(1) + '%';
  const hourLabel = h => { const hh = ((h + 11) % 12) + 1; return hh + (h % 24 < 12 ? ' am' : ' pm'); };
  const clockParts = sec => {
    const m = Math.floor(sec / 60), h = Math.floor(m / 60) % 24, mm = m % 60;
    return [((h + 11) % 12 + 1) + ':' + String(mm).padStart(2, '0'), h < 12 ? 'am' : 'pm'];
  };
  const T0 = 6 * 3600, T1 = 24 * 3600, BIN = 300;
  const NAMES = {
    baseline: "Today's timetable",
    no_control: 'Drivers never wait at timepoints',
    headway_control: 'Even spacing at route starts',
    headway_control_timepoints: 'Even spacing at every timepoint',
    all_door_boarding: 'Board through both doors',
    lx_b_more: 'LX and B 25% more often',
    rex_more: 'REXB and REXL twice as often',
    passing_period_plus10: '10 more minutes between classes',
    livingston_busch_direct: 'New Livingston–Busch shuttle',
    diag_unlimited_capacity: 'Test: buses never fill up',
    diag_perfect_service: 'Test: perfect buses',
    attendance_100: 'Every student attends every class',
    no_other_riders: 'Only students going to class ride',
    housing_ignores_classes: 'Residents housed anywhere',
    demand_plus20: '20% more students',
  };
  const onTime = r => r.classes.tripsToClass - r.classes.lateTrips;

  function svg(tag, attrs, parent) {
    const el = document.createElementNS(NS, tag);
    for (const k in attrs) el.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(el);
    return el;
  }
  function title(el, text) { svg('title', {}, el).textContent = text; return el; }
  // bar with 4px rounded data-end, square at the baseline
  function barPath(x, y, w, h, dir) {
    const r = Math.min(4, Math.abs(dir === 'h' ? h : w) / 2, Math.abs(dir === 'h' ? w : h));
    if (dir === 'up') return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
    if (dir === 'down') return `M${x},${y}V${y + h - r}Q${x},${y + h} ${x + r},${y + h}H${x + w - r}Q${x + w},${y + h} ${x + w},${y + h - r}V${y}Z`;
    return `M${x},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h - r}Q${x + w},${y + h} ${x + w - r},${y + h}H${x}Z`;
  }

  /* ================================================================ replay model */
  let R = null;           // current replay
  let cap = 70;
  function loadReplay(rep, label, capacity) {
    cap = capacity || 70;
    const stops = rep.stops;
    const byVeh = {};
    for (const e of rep.ev) (byVeh[e[0]] = byVeh[e[0]] || []).push(e);
    const vehicles = Object.entries(byVeh).map(([v, evs]) => {
      evs.sort((a, b) => a[2] - b[2]);
      return { route: rep.vehicleRoutes[v], ev: evs };
    });
    const stopWait = stops.map(() => []);
    for (const e of rep.ev) stopWait[e[1]].push([e[3], e[5]]);
    stopWait.forEach(a => a.sort((x, y) => x[0] - y[0]));
    // segments drawn on the map: consecutive stops of the same bus, thickness = trips a day
    const seg = {};
    for (const v of vehicles) for (let i = 1; i < v.ev.length; i++) {
      const a = v.ev[i - 1][1], b = v.ev[i][1];
      if (a === b || v.ev[i][2] - v.ev[i - 1][3] > 1800) continue;
      const k = a < b ? a + '-' + b : b + '-' + a;
      seg[k] = (seg[k] || 0) + 1;
    }
    const nb = (T1 - T0) / BIN, on = new Array(nb).fill(0), late = new Array(nb).fill(0);
    for (const [b, [o, l]] of Object.entries(rep.classArrivals5min)) {
      const i = +b - T0 / BIN; if (i >= 0 && i < nb) { on[i] += o; late[i] += l; }
    }
    const cumOn = [0], cumLate = [0];
    for (let i = 0; i < nb; i++) { cumOn.push(cumOn[i] + on[i]); cumLate.push(cumLate[i] + late[i]); }
    const maxSeg = Math.max(1, ...Object.values(seg));
    const segList = Object.entries(seg).map(([k, n]) => { const [a, b] = k.split('-').map(Number); return [a, b, Math.sqrt(n / maxSeg)]; });
    R = { stops, vehicles, stopWait, segList, on, late, cumOn, cumLate, label };
    current = { rep, cap };
    if (ready3d) send3dReplay();
    $('replaySource').textContent = 'Showing: ' + label;
    $('replaySource').hidden = label === "today's timetable";
    fitMap(); drawScrub(); render();
  }

  function busAt(v, t) {
    const ev = v.ev;
    if (t < ev[0][2] || t > ev[ev.length - 1][3]) return null;
    let lo = 0, hi = ev.length - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (ev[m][2] <= t) lo = m; else hi = m - 1; }
    const e = ev[lo];
    if (t <= e[3] || lo === ev.length - 1) return { stop: e[1], f: 0, load: e[4] };
    const n = ev[lo + 1];
    if (n[2] - e[3] > 1800) return null; // out of service between blocks of trips
    return { stop: e[1], next: n[1], f: (t - e[3]) / Math.max(1, n[2] - e[3]), load: e[4] };
  }
  function waitingAt(i, t) {
    const a = R.stopWait[i];
    let lo = -1, hi = a.length - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (a[m][0] <= t) lo = m; else hi = m - 1; }
    if (lo < 0) return 0;
    if (t - a[lo][0] > 1800) return 0;
    return a[lo][1];
  }

  /* ================================================================ map */
  const canvas = $('map'), ctx = canvas.getContext('2d');
  let P = null; // projection
  function fitMap() {
    const box = canvas.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(box.width * dpr); canvas.height = Math.round(box.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const pts = R.stops.filter(s => s.campus !== 'Off-campus' || true);
    const lat0 = pts.reduce((a, s) => a + s.lat, 0) / pts.length, kx = Math.cos(lat0 * Math.PI / 180);
    const xs = pts.map(s => s.lon * kx), ys = pts.map(s => -s.lat);
    const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
    const mini = mode === '3d', pad = mini ? 24 : 56, foot = 0, W = box.width, H = box.height;
    if (!W || !H) { P = null; return; }
    // the full map keeps clear of the hero card on the left when there is room beside it
    const card = document.querySelector('.hero-text').getBoundingClientRect();
    const left = !mini && W - (card.right - box.left) > 420 ? Math.max(pad, card.right - box.left + 24) : pad;
    const sc = Math.min((W - left - pad) / (maxX - minX), (H - 2 * pad - foot) / (maxY - minY));
    const ox = left + (W - left - pad - sc * (maxX - minX)) / 2, oy = (H - foot - sc * (maxY - minY)) / 2;
    P = { W, H, mini, k: mini ? 0.75 : 1, xy: s => [ox + (s.lon * kx - minX) * sc, oy + (-s.lat - minY) * sc] };
    R.stops.forEach(s => { [s.x, s.y] = P.xy(s); });
    // campus label anchors
    const groups = {};
    R.stops.forEach(s => { if (s.campus && s.campus !== 'Off-campus') (groups[s.campus] = groups[s.campus] || []).push(s); });
    // full map: names above each campus; minimap: beside it, on the side with more room, so they never cover the network
    P.campus = Object.entries(groups).map(([c, ss]) => {
      const x = ss.reduce((a, s) => a + s.x, 0) / ss.length, y = Math.min(...ss.map(s => s.y));
      if (!mini) return { name: c, x, y: y - 26, align: 'center' };
      const cy = ss.reduce((a, s) => a + s.y, 0) / ss.length, left = x < W / 2;
      const x0 = Math.min(...ss.map(s => s.x)) - 10, x1 = Math.max(...ss.map(s => s.x)) + 10;
      return { name: c, x: left ? x0 : x1, x0, x1, y: cy + 5, align: left ? 'right' : 'left' };
    });
    drawStatic(dpr);
  }
  // the network, campus names and stops never change during a replay: draw them once per size into an offscreen layer
  let layer = null;
  function drawStatic(dpr) {
    layer = layer || document.createElement('canvas');
    layer.width = canvas.width; layer.height = canvas.height;
    const c = layer.getContext('2d'), k = P.k;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (P.mini) { c.fillStyle = '#ffffff'; c.fillRect(0, 0, P.W, P.H); }
    c.lineCap = 'round'; c.strokeStyle = P.mini ? '#a9b5c3' : '#c9d1db';
    for (const [a, b, w] of R.segList) {
      const A = R.stops[a], B = R.stops[b];
      c.lineWidth = k * (1.5 + 5 * w);
      c.beginPath(); c.moveTo(A.x, A.y); c.lineTo(B.x, B.y); c.stroke();
    }
    c.font = `600 ${P.mini ? 14 : 22}px "Barlow Condensed", sans-serif`; c.textAlign = 'center'; c.fillStyle = P.mini ? '#4a5568' : '#7a8699';
    c.strokeStyle = '#ffffff'; c.lineWidth = P.mini ? 4 : 6; c.lineJoin = 'round';
    // minimap: each name goes on its preferred side, else the other side, else is left out (never off the map, never on another name)
    const placed = [];
    for (const cp of P.campus) {
      if (P.mini) {
        const w = c.measureText(cp.name).width, h = 14;
        const sides = cp.align === 'left' ? [['left', cp.x1], ['right', cp.x0]] : [['right', cp.x0], ['left', cp.x1]];
        const fits = ([al, x]) => {
          const a = al === 'left' ? x : x - w, b = a + w;
          return a >= 2 && b <= P.W - 2 && !placed.some(p => a < p[1] && b > p[0] && cp.y - h < p[3] && cp.y > p[2]) && [a, b];
        };
        const side = sides.find(fits); if (!side) continue;
        const [a, b] = fits(side); placed.push([a, b, cp.y - h, cp.y]);
        cp.align = side[0]; cp.x = side[1];
      }
      c.textAlign = cp.align; c.strokeText(cp.name, cp.x, cp.y); c.fillText(cp.name, cp.x, cp.y);
    }
    c.fillStyle = '#fff'; c.strokeStyle = '#172033'; c.lineWidth = P.mini ? 1 : 1.5;
    for (const s of R.stops) { c.beginPath(); c.arc(s.x, s.y, P.mini ? 2.4 : 4, 0, Math.PI * 2); c.fill(); c.stroke(); }
  }
  function lerpColor(a, b, f) {
    const pa = [1, 3, 5].map(i => parseInt(a.substr(i, 2), 16)), pb = [1, 3, 5].map(i => parseInt(b.substr(i, 2), 16));
    return 'rgb(' + pa.map((x, i) => Math.round(x + (pb[i] - x) * f)).join(',') + ')';
  }
  let hoverStop = -1;
  const shownText = {};
  function setText(id, v) { if (shownText[id] !== v) { shownText[id] = v; $(id).textContent = v; } }
  function render() {
    if (!R) return;
    const t = state.t;
    if (P) draw2d(t);
    // clock + tallies
    const [c, ap] = clockParts(t);
    setText('clock', c); setText('ampm', ap);
    const fb = (t - T0) / BIN, i = Math.max(0, Math.min(R.on.length, Math.floor(fb))), fr = Math.max(0, Math.min(1, fb - i));
    const on = R.cumOn[i] + (i < R.on.length ? R.on[i] * fr : 0), late = R.cumLate[i] + (i < R.late.length ? R.late[i] * fr : 0);
    setText('nOn', fmt(on)); setText('nLate', fmt(late));
    movePlayhead();
    if (mode === '3d' && ready3d) post3d({ type: 'time', t });
  }
  function draw2d(t) {
    ctx.clearRect(0, 0, P.W, P.H);
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(layer, 0, 0); ctx.restore();
    // people left waiting
    ctx.fillStyle = 'rgba(232,89,12,0.14)'; ctx.strokeStyle = '#e8590c'; ctx.lineWidth = P.mini ? 1.4 : 2;
    ctx.font = '600 15px "Barlow Condensed", sans-serif'; ctx.textAlign = 'left';
    for (let i = 0; i < R.stops.length; i++) {
      const w = waitingAt(i, t); if (w <= 0) continue;
      const s = R.stops[i], r = P.mini ? Math.min(14, 3 + 0.45 * Math.sqrt(w)) : 6 + 2.2 * Math.sqrt(w);
      ctx.beginPath(); ctx.arc(s.x, s.y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      if (w >= 40 && !P.mini) { ctx.fillStyle = '#b43f00'; ctx.fillText(fmt(w) + ' waiting', s.x + r + 4, s.y + 5); ctx.fillStyle = 'rgba(232,89,12,0.14)'; }
    }
    if (hoverStop >= 0 && !P.mini) {
      const s = R.stops[hoverStop];
      ctx.fillStyle = '#fff'; ctx.strokeStyle = '#172033'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(s.x, s.y, 5.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    // buses: pale when empty, deep blue when full
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = P.mini ? 1.3 : 2;
    const br = P.mini ? 4.4 : 6.5;
    for (const v of R.vehicles) {
      const b = busAt(v, t); if (!b) continue;
      const A = R.stops[b.stop];
      let x = A.x, y = A.y;
      if (b.next !== undefined) { const B = R.stops[b.next]; x += (B.x - A.x) * b.f; y += (B.y - A.y) * b.f; }
      ctx.fillStyle = busColor(Math.min(1, b.load / cap));
      ctx.beginPath(); ctx.arc(x, y, br, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
  }
  const busColors = Array.from({ length: 11 }, (_, i) => lerpColor('#9cc6f5', '#0e3d7e', i / 10));
  const busColor = f => busColors[Math.round(f * 10)];
  canvas.addEventListener('pointermove', e => {
    if (!R || !P || P.mini) return;
    const b = canvas.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top;
    let best = -1, bd = 16;
    R.stops.forEach((s, i) => { const d = Math.hypot(s.x - x, s.y - y); if (d < bd) { bd = d; best = i; } });
    const tip = $('mapTip');
    if (best !== hoverStop) { hoverStop = best; if (!state.playing) render(); }
    if (best < 0) { tip.hidden = true; return; }
    const s = R.stops[best], st = (S.baseline.stops || []).find(z => z.stop === s.name);
    tip.innerHTML = `<b>${s.name}</b><br>${s.campus}` +
      `<br>${fmt(waitingAt(best, state.t))} left waiting after the last bus` +
      (st ? `<br>${fmt(st.boardings)} boardings a day, ${st.meanWaitMin} min average wait` : '');
    tip.hidden = false;
    tip.style.left = Math.min(x + 14, b.width - tip.offsetWidth - 8) + 'px';
    tip.style.top = Math.max(8, y - tip.offsetHeight - 10) + 'px';
  });
  canvas.addEventListener('pointerleave', () => { $('mapTip').hidden = true; hoverStop = -1; if (!state.playing) render(); });

  /* ================================================================ player + scrubber */
  const REAL = 0.0015; // speed factor for one simulated second per second (1x is 90 ms a minute)
  const state = { t: 7.5 * 3600, playing: false, speed: 20 * REAL, last: 0 };
  const SIM_SEC_PER_MS = 60 / 90; // 1x: one simulated minute every 90 ms, the day in about 100 s
  function tick(now) {
    if (!state.playing) return;
    const dt = Math.min(250, now - (state.last || now)); state.last = now;
    state.t += dt * SIM_SEC_PER_MS * state.speed;
    if (state.t >= T1) { state.t = T1; setPlaying(false); }
    render();
    if (state.playing) requestAnimationFrame(tick);
  }
  function setPlaying(p) {
    state.playing = p; state.last = 0;
    $('play').querySelector('use').setAttribute('href', p ? '#i-pause' : '#i-play');
    $('play').setAttribute('aria-label', p ? 'Pause' : 'Play');
    if (p) { if (state.t >= T1) state.t = T0; requestAnimationFrame(tick); }
  }
  $('play').addEventListener('click', () => setPlaying(!state.playing));
  function setSpeed(v) {
    state.speed = v;
    document.querySelectorAll('.chip[data-speed]').forEach(x => x.setAttribute('aria-pressed', String(Math.abs(+x.dataset.speed - v) < 1e-9)));
  }
  document.querySelectorAll('.chip[data-speed]').forEach(b => b.addEventListener('click', () => setSpeed(+b.dataset.speed)));

  /* ================================================================ 3D view in the map box */
  // ops/index.html?embed=1 in an iframe; this page's player drives its clock by postMessage.
  // The 2D canvas stays as the fallback (no WebGL 2) and behind the 2D switch.
  const wrap = document.querySelector('.map-wrap'), frame3d = $('map3d');
  const hasGL2 = (() => { try { return !!document.createElement('canvas').getContext('webgl2'); } catch (e) { return false; } })();
  let mode = '2d', ready3d = false, current = null;
  const pending3d = [];
  function post3d(m) {
    if (!ready3d) { if (m.type !== 'time') pending3d.push(m); return; }
    frame3d.contentWindow.postMessage(Object.assign({ ru: true }, m), location.origin);
  }
  function send3dReplay() {
    const base = current.rep === S.replay;
    post3d({ type: 'replay', day: base ? 'class' : 'custom', rep: base ? undefined : current.rep, cap: current.cap });
  }
  function setMode(m) {
    mode = m; wrap.dataset.mode = m; frame3d.hidden = m !== '3d';
    if (m === '3d' && !frame3d.getAttribute('src')) frame3d.src = 'ops/index.html?embed=1';
    $('back3d').hidden = m === '3d' || !hasGL2;
    $('mapTip').hidden = true;
    if (R) fitMap();
    render();
  }
  // the minimap opens the full 2D map; "Back to 3D" returns
  canvas.addEventListener('click', () => { if (mode === '3d') setMode('2d'); });
  $('back3d').addEventListener('click', () => setMode('3d'));
  addEventListener('keydown', e => { if (e.key === 'Escape' && mode === '2d' && hasGL2 && window.RUTabs && window.RUTabs.current() === 'story') setMode('3d'); });
  addEventListener('message', ev => {
    const m = ev.data;
    if (ev.origin !== location.origin || ev.source !== frame3d.contentWindow || !m || !m.ru) return;
    if (m.type === 'ready') {
      ready3d = true;
      if (current && current.rep !== S.replay) send3dReplay();
      pending3d.splice(0).forEach(post3d);
      render();
    } else if (m.type === 'nowebgl') setMode('2d');
  });

  // story moments: the chapters' "in 3D" buttons and the opening scene. The worst stop-hour for students
  // left behind comes from the run's own results, so the scenes follow the data if the timetable changes.
  const OPEN_T = 13.75 * 3600; // 1:45 pm: the opening scene (ops.js START_T matches)
  // the moments the "Watch" buttons open, all in the 3 pm rush
  const RUSH_T = 15 * 3600 + 38 * 60, STOP_T = 15 * 3600 + 45 * 60;
  // a bus that is full at time t, or fills at its next stop: first choice at the given stop, then anywhere
  function fullBusAt(t, stopName) {
    const rep = S.replay, by = {};
    for (const e of rep.ev) (by[e[0]] = by[e[0]] || []).push(e);
    const now = [], soon = [];
    for (const [v, ev] of Object.entries(by)) {
      let i = -1;
      for (let k = 0; k < ev.length; k++) if (ev[k][2] <= t) i = k;
      if (i < 0) continue;
      const e = ev[i], n = ev[i + 1];
      if (t > e[3] && (!n || n[2] - e[3] > 1800)) continue;          // out of service
      if (e[4] >= 70) now.push({ v: +v, at: rep.stops[e[1]].name === stopName ? 0 : 1, load: e[4] });
      else if (n && n[4] >= 70) soon.push({ v: +v, at: n[2] - t });
    }
    now.sort((a, b) => a.at - b.at);
    soon.sort((a, b) => a.at - b.at);
    return (now[0] || soon[0] || {}).v;
  }
  function moment(kind) {
    const worst = S.baseline.worstPassups[0];
    if (kind === 'open') return { t: OPEN_T, focus: { kind: 'crowd' } };
    if (kind === 'rush') return { t: RUSH_T, focus: { kind: 'overview' } };
    if (kind === 'stop') return { t: STOP_T, focus: { kind: 'stop', stop: worst.stop } };
    return { t: RUSH_T, focus: { kind: 'fullbus', stop: worst.stop, bus: fullBusAt(RUSH_T, worst.stop) } };
  }
  function playMoment(kind, autoplay = true) {
    const mo = moment(kind);
    if (current && current.rep !== S.replay) loadReplay(S.replay, "today's timetable", 70);
    state.t = Math.max(T0, Math.min(T1, mo.t));
    setSpeed(20 * REAL);
    if (hasGL2) { setMode('3d'); post3d(Object.assign({ type: 'focus', t: state.t }, mo.focus)); }
    render();
    if (autoplay) setPlaying(true);
  }

  // keep the map fitted when its box changes size (window resize, minimap <-> full map)
  new ResizeObserver(() => { if (R) { fitMap(); render(); } }).observe(canvas);

  const scrub = $('scrub');
  let SX = null;
  function drawScrub() {
    scrub.innerHTML = '';
    const W = scrub.clientWidth, H = 72, mid = 40, nb = R.on.length;
    const bw = W / nb, max = Math.max(...R.on, ...R.late.map(x => x * 1)) || 1;
    const up = (mid - 4) / max, down = (H - mid - 4) / max;
    SX = { W, bw, x: t => (t - T0) / (T1 - T0) * W, t: x => T0 + Math.max(0, Math.min(1, x / W)) * (T1 - T0) };
    const g = svg('g', {}, scrub);
    for (let i = 0; i < nb; i++) {
      const x = i * bw + 0.5, w = Math.max(1, bw - 1);
      if (R.on[i]) svg('path', { d: barPath(x, mid - 1 - R.on[i] * up, w, R.on[i] * up, 'up'), fill: '#257de0' }, g);
      if (R.late[i]) svg('path', { d: barPath(x, mid + 1, w, R.late[i] * down, 'down'), fill: '#e8590c' }, g);
    }
    svg('line', { x1: 0, x2: W, y1: mid, y2: mid, class: 'baseline', stroke: '#7a8699', 'stroke-width': 1 }, scrub);
    for (let h = 6; h <= 24; h += W < 560 ? 6 : 2) {
      const x = SX.x(h * 3600);
      const tx = svg('text', { x, y: H + 14, 'font-size': 14, fill: '#7a8699', 'text-anchor': h === 6 ? 'start' : h === 24 ? 'end' : 'middle', 'font-family': 'Barlow Condensed' }, scrub);
      tx.textContent = h === 24 ? 'midnight' : hourLabel(h);
    }
    scrub.setAttribute('height', H + 18); scrub.style.height = (H + 18) + 'px';
    SX.head = svg('line', { y1: 0, y2: H, stroke: '#172033', 'stroke-width': 2 }, scrub);
    movePlayhead();
  }
  function movePlayhead() {
    if (!SX) return;
    const x = SX.x(state.t);
    SX.head.setAttribute('x1', x); SX.head.setAttribute('x2', x);
    scrub.setAttribute('aria-valuenow', (state.t / 3600).toFixed(2));
    scrub.setAttribute('aria-valuetext', clockParts(state.t).join(' '));
  }
  let dragging = false;
  function scrubTo(e) {
    const b = scrub.getBoundingClientRect();
    state.t = SX.t(e.clientX - b.left); render();
  }
  scrub.addEventListener('pointerdown', e => { dragging = true; scrub.setPointerCapture(e.pointerId); scrubTo(e); });
  scrub.addEventListener('pointermove', e => {
    if (dragging) scrubTo(e);
    const b = scrub.getBoundingClientRect(), x = e.clientX - b.left, i = Math.floor(x / SX.bw);
    const tip = $('scrubTip');
    if (i < 0 || i >= R.on.length) { tip.hidden = true; return; }
    const t = T0 + i * BIN;
    tip.innerHTML = `<b>${clockParts(t).join(' ')}–${clockParts(t + BIN).join(' ')}</b><br>${fmt(R.on[i])} on time, ${fmt(R.late[i])} late`;
    tip.hidden = false;
    tip.style.left = Math.min(Math.max(0, x - tip.offsetWidth / 2), b.width - tip.offsetWidth) + 'px';
    tip.style.top = (-tip.offsetHeight - 6) + 'px';
  });
  scrub.addEventListener('pointerup', () => { dragging = false; });
  scrub.addEventListener('pointerleave', () => { $('scrubTip').hidden = true; });
  scrub.addEventListener('keydown', e => {
    const step = e.shiftKey ? 3600 : 300;
    if (e.key === 'ArrowRight') state.t = Math.min(T1, state.t + step);
    else if (e.key === 'ArrowLeft') state.t = Math.max(T0, state.t - step);
    else if (e.key === 'Home') state.t = T0;
    else if (e.key === 'End') state.t = T1;
    else return;
    e.preventDefault(); render();
  });

  /* ================================================================ chapter charts */
  const B = S.baseline, SC = S.scenarios;
  function chartBox(id, h) {
    const el = $(id); el.innerHTML = '';
    const W = el.clientWidth || 600;
    el.setAttribute('viewBox', `0 0 ${W} ${h}`); el.setAttribute('height', h);
    return { el, W, h };
  }
  function hbars(id, rows, color, opts) {
    const o = Object.assign({ labelW: 220, rowH: 34, valueFmt: fmt }, opts || {});
    const { el, W } = chartBox(id, rows.length * o.rowH + 8);
    const max = o.max || Math.max(...rows.map(r => r.v));
    const x0 = o.labelW, span = W - x0 - 70;
    rows.forEach((r, i) => {
      const y = i * o.rowH + 6, bh = o.rowH - 12;
      const lt = svg('text', { x: x0 - 10, y: y + bh / 2 + 5, 'text-anchor': 'end' }, el); lt.textContent = r.label;
      const w = Math.max(2, r.v / max * span);
      const bar = svg('path', { d: barPath(x0, y, w, bh, 'h'), fill: r.color || color }, el);
      title(bar, `${r.label}: ${o.valueFmt(r.v)}`);
      const vt = svg('text', { x: x0 + w + 8, y: y + bh / 2 + 5, class: 'value' }, el); vt.textContent = o.valueFmt(r.v);
    });
    svg('line', { x1: x0, x2: x0, y1: 0, y2: rows.length * o.rowH + 4, class: 'baseline', 'stroke-width': 1 }, el);
  }

  function drawWaves() {
    const rows = B.boardingsByHour.filter(r => r.hour >= 6 && r.hour <= 23);
    const { el, W, h } = chartBox('chartWaves', 260);
    const top = 24, base = h - 28, max = Math.max(...rows.map(r => r.boardings));
    const bw = W / rows.length;
    const ranked = rows.slice().sort((a, b) => b.boardings - a.boardings).slice(0, 3).map(r => r.hour);
    for (let y = 0; y <= max; y += 2000) {
      const yy = base - y / max * (base - top);
      svg('line', { x1: 0, x2: W, y1: yy, y2: yy, stroke: '#e3e8ee' }, el);
    }
    rows.forEach((r, i) => {
      const bh = r.boardings / max * (base - top), x = i * bw + 2, w = bw - 4;
      title(svg('path', { d: barPath(x, base - bh, w, bh, 'up'), fill: '#257de0' }, el), `${hourLabel(r.hour)}: ${fmt(r.boardings)} boardings`);
      if (ranked.includes(r.hour)) { const t = svg('text', { x: x + w / 2, y: base - bh - 6, 'text-anchor': 'middle', class: 'value' }, el); t.textContent = fmt(r.boardings); }
      if (r.hour % 2 === 1) { const t = svg('text', { x: x + w / 2, y: base + 18, 'text-anchor': 'middle' }, el); t.textContent = hourLabel(r.hour); }
    });
    svg('line', { x1: 0, x2: W, y1: base, y2: base, class: 'baseline' }, el);
    const tot = rows.reduce((a, r) => a + r.boardings, 0);
    const peaks = ranked.slice().sort((a, b) => a - b).map(hourLabel);
    $('wavesText').innerHTML = `Buses carry ${fmt(tot)} boardings in the simulated day, but not evenly. The busiest hours, ${peaks.slice(0, -1).join(', ')} and ${peaks[peaks.length - 1]}, are when classes let out. ` +
      `In those hours thousands of students leave buildings within the same few minutes and head for the same stops. Between the waves, buses run close to empty.`;
  }

  function drawBreaks() {
    const rows = B.worstPassups.slice(0, 8).map(p => ({ label: `${p.stop}, ${hourLabel(p.hour)}`, v: p.passups }));
    hbars('chartBreaks', rows, '#e8590c', { labelW: 270 });
    const r = B.riders, w = B.worstPassups[0];
    $('breaksText').innerHTML = `When a full bus pulls away, the students it couldn't take wait for the next one, and sometimes the one after that. Over the day that happens ${fmt(r.passups)} times, to ${fmt(r.ridersLeftBehind)} different trips. ` +
      `${fmt(r.abandonedToWalk)} trips end with the student giving up and walking. The worst spot is ${w.stop} around ${hourLabel(w.hour)}.`;
  }

  function drawMade() {
    const cap = SC.diag_unlimited_capacity, perf = SC.diag_perfect_service;
    const rows = [
      { label: "Today's timetable", v: B.classes.meanLatenessMin, color: '#e8590c' },
      cap && { label: 'If buses never filled up', v: cap.classes.meanLatenessMin, color: '#f09a6b' },
      perf && { label: '…and always kept to time', v: perf.classes.meanLatenessMin, color: '#f6c3a4' },
    ].filter(Boolean);
    hbars('chartMade', rows, '#e8590c', { labelW: 200, valueFmt: v => v.toFixed(1) + ' min' });
    const segs = Object.entries(B.classes.bySegment).map(([k, v]) => ({ label: k.replace('other campus', 'to another campus').replace('same campus', 'on the same campus').replace('gap <=35 min', '35 min or less between classes').replace('gap 36-60 min', '36–60 min between').replace('gap >60 min', 'over an hour between'), v: v.lateShare, n: v.trips }))
      .sort((a, b) => b.v - a.v);
    hbars('chartSeg', segs.map(s => ({ label: `${s.label} (${fmt(s.n)} trips)`, v: s.v })), '#e8590c', { labelW: 400, valueFmt: pct, max: 1 });
    const cross = B.classes.bySegment['other campus, gap <=35 min'];
    $('madeText').innerHTML = `${pct(B.classes.lateShare)} of trips to class arrive late in this model, by ${B.classes.meanLatenessMin.toFixed(0)} minutes on average. ` +
      (cap ? `Give every bus unlimited room and the average falls to ${cap.classes.meanLatenessMin.toFixed(0)} minutes: crowding is most of the delay. ` : '') +
      (perf ? `With perfect buses only ${pct(perf.classes.lateShare)} of trips would be late: Rutgers' registration system won't let students book back-to-back classes on different campuses without 30 to 40 minutes between them, so nearly all the lateness comes from the buses. ` : '') +
      (cross ? `The rule still allows 30-minute hops between Busch and Livingston and between College Ave and Downtown, and ${pct(cross.lateShare)} of those trips arrive late.` : '');
  }

  function drawFixes() {
    const keys = ['no_control', 'headway_control', 'headway_control_timepoints', 'all_door_boarding', 'lx_b_more', 'rex_more', 'passing_period_plus10', 'livingston_busch_direct'].filter(k => SC[k]);
    const base = SC.baseline || B;
    const pts = keys.map(k => ({ k, x: SC[k].service.vehicleHours - base.service.vehicleHours, y: onTime(SC[k]) - onTime(base) }));
    const { el, W, h } = chartBox('chartFixes', 380);
    const pad = { l: 64, r: 24, t: 20, b: 44 };
    const xs = pts.map(p => p.x).concat(0), ys = pts.map(p => p.y).concat(0);
    const xmin = Math.min(...xs) - 20, xmax = Math.max(...xs) + 20, ymin = Math.min(...ys) - 300, ymax = Math.max(...ys) + 300;
    const X = v => pad.l + (v - xmin) / (xmax - xmin) * (W - pad.l - pad.r), Y = v => h - pad.b - (v - ymin) / (ymax - ymin) * (h - pad.t - pad.b);
    const step = v => { const m = Math.pow(10, Math.floor(Math.log10(v))); return [1, 2, 5, 10].map(s => s * m).find(s => v / s <= 6); };
    const ys0 = step(ymax - ymin), xs0 = step(xmax - xmin);
    for (let v = Math.ceil(ymin / ys0) * ys0; v <= ymax; v += ys0) {
      svg('line', { x1: pad.l, x2: W - pad.r, y1: Y(v), y2: Y(v), stroke: v === 0 ? '#7a8699' : '#e3e8ee' }, el);
      const t = svg('text', { x: pad.l - 8, y: Y(v) + 5, 'text-anchor': 'end' }, el); t.textContent = (v > 0 ? '+' : '') + fmt(Math.abs(v) < 1e-9 ? 0 : v);
    }
    for (let v = Math.ceil(xmin / xs0) * xs0; v <= xmax; v += xs0) {
      svg('line', { x1: X(v), x2: X(v), y1: pad.t, y2: h - pad.b, stroke: v === 0 ? '#7a8699' : '#e3e8ee' }, el);
      const t = svg('text', { x: X(v), y: h - pad.b + 20, 'text-anchor': 'middle' }, el); t.textContent = (v > 0 ? '+' : '') + fmt(Math.abs(v) < 1e-9 ? 0 : v);
    }
    const xl = svg('text', { x: W - pad.r, y: h - 4, 'text-anchor': 'end' }, el); xl.textContent = 'extra bus-hours a day';
    const yl = svg('text', { x: pad.l, y: pad.t - 6 }, el); yl.textContent = 'more class trips on time';
    svg('circle', { cx: X(0), cy: Y(0), r: 6, fill: '#172033', stroke: '#fff', 'stroke-width': 2 }, el);
    const bl = svg('text', { x: X(0) + 10, y: Y(0) - 8 }, el); bl.textContent = "today's timetable";
    const tip = $('fixTip');
    pts.forEach(p => {
      const g = svg('g', { tabindex: 0, role: 'img', 'aria-label': `${NAMES[p.k]}: ${p.y >= 0 ? '+' : ''}${fmt(p.y)} on time, ${p.x >= 0 ? '+' : ''}${fmt(p.x)} bus-hours` }, el);
      svg('circle', { cx: X(p.x), cy: Y(p.y), r: 14, fill: 'transparent' }, g);
      svg('circle', { cx: X(p.x), cy: Y(p.y), r: 6, fill: '#257de0', stroke: '#fff', 'stroke-width': 2 }, g);
      const right = X(p.x) < W - 200;
      const t = svg('text', { x: X(p.x) + (right ? 10 : -10), y: Y(p.y) + 5, 'text-anchor': right ? 'start' : 'end' }, el); t.textContent = NAMES[p.k];
      const show = () => {
        const s = SC[p.k];
        tip.innerHTML = `<b>${NAMES[p.k]}</b><br>${p.y >= 0 ? '+' : ''}${fmt(p.y)} class trips on time<br>${p.x >= 0 ? '+' : ''}${fmt(p.x)} bus-hours, ${s.service.peakVehicles} buses at peak<br>average wait ${s.riders.meanWaitMin} min`;
        tip.hidden = false;
        tip.style.left = Math.min(X(p.x) + 12, W - tip.offsetWidth) + 'px'; tip.style.top = (Y(p.y) - tip.offsetHeight - 12) + 'px';
      };
      g.addEventListener('pointerenter', show); g.addEventListener('focus', show);
      g.addEventListener('pointerleave', () => { tip.hidden = true; }); g.addEventListener('blur', () => { tip.hidden = true; });
    });
    const best = pts.slice().sort((a, b) => b.y - a.y)[0];
    const cheap = pts.filter(p => p !== best && p.x < 20 && p.y > 100).sort((a, b) => b.y - a.y)[0];
    const costly = pts.filter(p => p.x >= 50).sort((a, b) => b.y - a.y)[0];
    $('fixesText').innerHTML = `Each change below was run through the same simulated day. ${NAMES[best.k]} gets the most extra students to class on time, ${fmt(best.y)} more trips, ` +
      (best.x > 10 ? `but adds ${fmt(best.x)} bus-hours every weekday. ` : 'without adding any buses. ') +
      (cheap ? `${NAMES[cheap.k]} adds ${fmt(cheap.y)} on-time trips, also at almost no cost. ` : '') +
      (costly ? `Adding service costs far more: ${NAMES[costly.k]} needs ${fmt(costly.x)} more bus-hours a day for ${costly.y > 0 ? fmt(costly.y) + ' more on-time trips' : 'no gain'}. ` : '') +
      (() => { const nc = pts.find(p => p.k === 'no_control'), hc = pts.find(p => p.k === 'headway_control'); return (nc && hc) ? `Rules for when drivers wait don't rescue the day: dropping the timetable waits costs ${fmt(-nc.y)} on-time trips, and holding buses to even spacing gains ${hc.y > 0 ? 'only ' + fmt(hc.y) : 'nothing'}. The trouble is room on the bus, not spacing.` : ''; })();
  }

  /* ================================================================ lab */
  const worker = new Worker('worker.js?t=' + Date.now());
  let jobId = 0, labTimer = null, lastLab = null;
  const routes = Object.keys(B.routes);
  const freqRows = $('freqRows');
  routes.forEach(r => {
    freqRows.insertAdjacentHTML('beforeend',
      `<label class="freq-row"><b>${r}</b><input type="range" min="0.5" max="2" step="0.25" value="1" data-route="${r}" aria-label="How often ${r} runs"><output>as now</output></label>`);
  });
  freqRows.addEventListener('input', e => {
    const i = e.target; if (!i.dataset.route) return;
    const m = +i.value;
    i.nextElementSibling.textContent = m === 1 ? 'as now' : (m > 1 ? '+' : '−') + Math.round(Math.abs(m - 1) * 100) + '%';
  });
  const preset = $('preset');
  Object.keys(NAMES).filter(k => SC[k] || k === 'baseline').forEach(k => preset.insertAdjacentHTML('beforeend', `<option value="${k}">${NAMES[k]}</option>`));
  const bindOut = (inp, out, f) => { const u = () => { $(out).textContent = f($(inp).value); }; $(inp).addEventListener('input', u); u(); };
  bindOut('cap', 'capOut', v => v);
  bindOut('pass', 'passOut', v => v === '0' ? 'none' : '+' + v + ' min');
  bindOut('att', 'attOut', v => v + '%');
  $('resetBtn').addEventListener('click', () => {
    $('labForm').reset();
    freqRows.querySelectorAll('input').forEach(i => { i.value = 1; i.dispatchEvent(new Event('input', { bubbles: true })); });
    ['cap', 'pass', 'att'].forEach(id => $(id).dispatchEvent(new Event('input')));
  });
  function labConfig() {
    const freq = {};
    freqRows.querySelectorAll('input').forEach(i => { if (+i.value !== 1) freq[i.dataset.route] = +i.value; });
    return { capacity: +$('cap').value, allDoor: $('allDoor').checked, rule: $('rule').value, freq, passingMin: +$('pass').value, attendance: +$('att').value };
  }
  function describe(L, presetKey) {
    const bits = [];
    if (presetKey !== 'baseline') bits.push(NAMES[presetKey]);
    if (L.capacity !== 70) bits.push(`${L.capacity} riders a bus`);
    if (L.allDoor) bits.push('both doors');
    if (L.rule !== 'preset') bits.push({ schedule: 'wait for timetable', headway: 'even spacing', none: 'never wait' }[L.rule]);
    for (const [r, m] of Object.entries(L.freq)) bits.push(`${r} ${m > 1 ? '+' : '−'}${Math.round(Math.abs(m - 1) * 100)}%`);
    if (L.passingMin) bits.push(`+${L.passingMin} min between classes`);
    if (L.attendance < 100) bits.push(`${L.attendance}% attendance`);
    return bits.length ? 'your day (' + bits.join(', ') + ')' : "today's timetable, rerun";
  }
  $('labForm').addEventListener('submit', e => {
    e.preventDefault();
    const L = labConfig(), p = preset.value, id = ++jobId, started = Date.now();
    $('runBtn').disabled = true;
    const st = $('labStatus');
    const upd = () => { st.innerHTML = `<span class="spinner" aria-hidden="true"></span>Running the day… ${Math.round((Date.now() - started) / 1000)} s`; };
    upd(); labTimer = setInterval(upd, 1000);
    worker.onmessage = ev => {
      if (ev.data.id !== id) return;
      clearInterval(labTimer); $('runBtn').disabled = false;
      if (!ev.data.ok) { st.textContent = 'The run stopped: ' + ev.data.error + '. Change the settings and run again.'; return; }
      st.textContent = `Finished in ${Math.round((Date.now() - started) / 1000)} s.`;
      lastLab = { r: ev.data.result, label: describe(L, p), cap: L.capacity };
      showDeltas(ev.data.result);
      $('replayBtn').hidden = !ev.data.result.timeline;
    };
    worker.postMessage({ id, preset: p, lab: L, timeline: true });
  });
  function showDeltas(r) {
    const items = [
      ['Class trips on time', onTime(r), onTime(B), v => fmt(v), +1],
      ['Class trips late', r.classes.lateShare, B.classes.lateShare, pct, -1, v => (v * 100).toFixed(1) + ' pts'],
      ['Average minutes late', r.classes.meanLatenessMin, B.classes.meanLatenessMin, v => v.toFixed(1), -1],
      ['Average wait at the stop', r.riders.meanWaitMin, B.riders.meanWaitMin, v => v.toFixed(1) + ' min', -1],
      ['Left behind by a full bus', r.riders.passups, B.riders.passups, fmt, -1],
      ['Gave up and walked', r.riders.abandonedToWalk, B.riders.abandonedToWalk, fmt, -1],
      ['Bus-hours a day', r.service.vehicleHours, B.service.vehicleHours, fmt, -1],
      ['Buses needed at peak', r.service.peakVehicles, B.service.peakVehicles, fmt, -1],
    ];
    $('deltas').innerHTML = items.map(([name, v, b, f, good, fd]) => {
      const d = v - b, rel = Math.abs(d) / Math.max(1e-9, Math.abs(b));
      const cls = rel < 0.005 ? 'same' : (d * good > 0 ? 'better' : 'worse');
      const sign = d > 0 ? '+' : d < 0 ? '−' : '';
      const word = cls === 'same' ? 'about the same' : (cls === 'better' ? 'better' : 'worse');
      return `<div class="delta"><div class="name">${name}</div><div class="val">${f(v)}</div><div class="chg ${cls}">${cls === 'same' ? '' : sign + (fd || f)(Math.abs(d)) + ', '}${word}</div></div>`;
    }).join('');
    $('labResult').hidden = false;
  }
  $('replayBtn').addEventListener('click', () => {
    if (!lastLab) return;
    const tl = lastLab.r.timeline;
    // the map lives on "The day": switch there first so it can measure itself
    location.hash = 'day'; $('day').scrollIntoView();
    setTimeout(() => window.RUStory.replay({ vehicleRoutes: tl.vehicleRoutes, stops: tl.stops, ev: tl.vehicleEvents, classArrivals5min: tl.classArrivals5min }, lastLab.label, lastLab.cap), 60);
  });

  /* ================================================================ boot */
  function drawCharts() { drawWaves(); drawBreaks(); drawMade(); drawFixes(); }
  loadReplay(S.replay, "today's timetable", 70);
  window.RUStory = {
    // other tabs can replay their own day on this map (e.g. the finals day)
    replay(rep, label, capacity, startSec) {
      loadReplay(rep, label, capacity || 70);
      if (hasGL2) { setMode('3d'); post3d({ type: 'focus', kind: 'overview', t: startSec || 7.5 * 3600 }); }
      state.t = startSec || 7.5 * 3600;
      fitMap(); drawScrub(); render();
      setPlaying(true);
    },
    drawCharts,
    // "Watch" buttons on the analysis tab: go to The day and play that moment
    watch(kind) { location.hash = 'day'; setTimeout(() => playMoment(kind, !reduceMotion), 60); },
  };
  const onStory = () => window.RUTabs && window.RUTabs.current() === 'story';
  document.addEventListener('viewshown', e => { if (e.detail.view === 'story') { measure(); fitMap(); drawScrub(); render(); } });
  let rz;
  addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { if (onStory()) { measure(); fitMap(); drawScrub(); render(); } }, 120); });
  function measure() { document.documentElement.style.setProperty('--nav-h', document.querySelector('.tabs').offsetHeight + 'px'); }
  measure();
  // the 3D view opens at the same time and day; coming back from it (?t=8:40) resumes here
  $('open3d').addEventListener('click', e => {
    const s = Math.round(state.t), day = /exam day/.test(R.label) ? 'finals' : 'class';
    e.currentTarget.href = `ops/index.html?day=${day}&t=${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}`;
  });
  {
    const cap = SC.diag_unlimited_capacity, b = B.classes, p = Math.round(b.lateShare * 100);
    $('finding').innerHTML = `<b>${p}%</b> of trips to class arrive late, by ${b.meanLatenessMin.toFixed(0)} minutes on average.` +
      (cap && cap.classes.meanLatenessMin < b.meanLatenessMin / 2 ? ' Most of that comes from full buses.' : '');
    $('whyLede').textContent = `In the simulated Wednesday ${p}% of trips to class arrive late. Each tab below looks at one part of why, and the last one at what would help.`;
  }
  const back = /^(\d{1,2}):(\d{2})$/.exec(new URLSearchParams(location.search).get('t') || '');
  if (back) {
    let s = +back[1] * 3600 + +back[2] * 60; if (s < 4 * 3600) s += 24 * 3600; state.t = Math.min(T1, Math.max(T0, s));
    if (hasGL2) setMode('3d');
    render(); if (!reduceMotion) setPlaying(true);
  } else playMoment('open', !reduceMotion);
})();

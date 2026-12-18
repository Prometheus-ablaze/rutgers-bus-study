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
  /* Ranges. BT holds many seeds of every headline figure (engine/analysis/run_batch.js): mid = median simulated day,
     lo/hi = the middle 90% of simulated days. Text rounds to what the model can tell apart: counts to 2 significant
     figures, shares to whole percents. */
  const BT = S.batch;
  const sig2 = n => { const a = Math.abs(n); if (a < 100) return Math.round(n); const p = 10 ** (Math.floor(Math.log10(a)) - 1); return Math.round(n / p) * p; };
  const approx = n => sig2(n).toLocaleString('en-US');
  const pct0 = x => Math.round(x * 100) + '%';
  const nSeeds = BT ? BT.seeds : 1;
  const across = `across ${nSeeds} simulated days`;
  // "29% (28–30%)" style; f formats one number; the range is dropped when it would read "29% (29–29%)"
  function withRange(b, f, sep) {
    if (!b) return '';
    const lo = f(b.lo), hi = f(b.hi), mid = f(b.mid);
    return lo === hi ? mid : `${mid}${sep || ' '}(${lo}–${hi})`;
  }
  const rangePct = b => { if (!b) return ''; const lo = Math.round(b.lo * 100), hi = Math.round(b.hi * 100); return lo === hi ? `${lo}%` : `${lo}–${hi}%`; };
  const rangeN = b => { if (!b) return ''; const lo = approx(b.lo), hi = approx(b.hi); return lo === hi ? lo : `${lo}–${hi}`; };
  const BB = BT && BT.baseline;                       // the baseline's ranges
  // The seed range is day-to-day chance only. The two assumptions that move the headline most are the share of
  // students who ride (shares that fit the real crowding about as well as the best one) and how early students
  // leave home (a mean margin of 2.5 to 10 minutes). Say how far each one moves the late share.
  const assumeText = (() => {
    const C = S.calibration;
    if (!BT || !BT.share || !BT.buffer || !C || !C.shares) return '';
    const best = C.shares.find(x => x.share === C.best);
    if (!best) return '';
    const ok = C.shares.filter(x => x.rmse <= best.rmse * 1.25).map(x => x.share);
    const sh = BT.share.filter(x => ok.some(o => Math.abs(o - x.share) < 1e-9)).map(x => x.lateShare.mid);
    const bf = BT.buffer.filter(x => x.spread && x.meanMin >= 2.5 && x.meanMin <= 10).map(x => x.lateShare.mid);
    if (sh.length < 2 || bf.length < 2) return '';
    const r = a => `${Math.round(Math.min(...a) * 100)}–${Math.round(Math.max(...a) * 100)}%`;
    return `That range covers only day-to-day chance. Two assumptions move it further: if ${Math.round(Math.min(...ok) * 100)}–${Math.round(Math.max(...ok) * 100)}% of students ride ` +
      `(the shares that fit the real crowding about equally well), ${r(sh)} of trips are late; if students leave home on average 2.5 to 10 minutes early instead of 5, ${r(bf)}. `;
  })();
  const fig = (k, fallback) => (BB && BB[k] ? BB[k].mid : fallback);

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
    // when the labels would take more than half the width (phones), each label goes above its bar
    const stack = o.labelW > ($(id).clientWidth || 600) * 0.62, lh = stack ? 22 : 0, rh = o.rowH + lh;
    const { el, W } = chartBox(id, rows.length * rh + 8);
    const max = o.max || Math.max(...rows.map(r => Math.max(r.v, r.hi || 0)));
    const x0 = stack ? 0 : o.labelW, span = W - x0 - (o.valueW || 70);
    rows.forEach((r, i) => {
      const y = i * rh + 6 + lh, bh = o.rowH - 12;
      const lt = stack ? svg('text', { x: 0, y: y - 6 }, el) : svg('text', { x: x0 - 10, y: y + bh / 2 + 5, 'text-anchor': 'end' }, el);
      lt.textContent = r.label;
      const w = Math.max(2, r.v / max * span);
      const bar = svg('path', { d: barPath(x0, y, w, bh, 'h'), fill: r.color || color }, el);
      title(bar, `${r.label}: ${o.valueFmt(r.v)}`);
      let tx = x0 + w + 8;
      if (r.lo != null && r.hi != null) {   // whisker: the middle 90% of simulated days
        const a = x0 + r.lo / max * span, b = x0 + r.hi / max * span, cy = y + bh / 2;
        svg('line', { x1: a, x2: b, y1: cy, y2: cy, class: 'whisker' }, el);
        svg('line', { x1: a, x2: a, y1: cy - 6, y2: cy + 6, class: 'whisker' }, el);
        svg('line', { x1: b, x2: b, y1: cy - 6, y2: cy + 6, class: 'whisker' }, el);
        tx = Math.max(tx, b + 8);
        title(bar, `${r.label}: ${o.valueFmt(r.v)}; middle 90% of simulated days ${o.valueFmt(r.lo)} to ${o.valueFmt(r.hi)}`);
      }
      const vt = svg('text', { x: tx, y: y + bh / 2 + 5, class: 'value' }, el); vt.textContent = o.valueFmt(r.v);
    });
    if (!stack) svg('line', { x1: x0, x2: x0, y1: 0, y2: rows.length * rh + 4, class: 'baseline', 'stroke-width': 1 }, el);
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
    const bd = BB && BB['riders.boardings'];
    $('wavesText').innerHTML = `Buses carry about ${bd ? `${approx(bd.mid)} boardings in a simulated day (${rangeN(bd)} ${across})` : `${approx(tot)} boardings in the simulated day`}, but not evenly. The busiest hours, ${peaks.slice(0, -1).join(', ')} and ${peaks[peaks.length - 1]}, are when classes let out. ` +
      `In those hours thousands of students leave buildings within the same few minutes and head for the same stops. Between the waves, buses run close to empty.`;
  }

  function drawBreaks() {
    const rows = B.worstPassups.slice(0, 8).map(p => ({ label: `${p.stop}, ${hourLabel(p.hour)}`, v: p.passups }));
    hbars('chartBreaks', rows, '#e8590c', { labelW: 270 });
    const r = B.riders, w = B.worstPassups[0];
    const n = (k, v) => approx(fig(k, v));
    $('breaksText').innerHTML = `When a full bus pulls away, the students it couldn't take wait for the next one, and sometimes the one after that. Over a simulated day that happens about ${n('riders.passups', r.passups)} times` +
      (BB ? ` (${rangeN(BB['riders.passups'])} ${across})` : '') + `, to about ${n('riders.ridersLeftBehind', r.ridersLeftBehind)} different trips. ` +
      `About ${n('riders.abandonedToWalk', r.abandonedToWalk)} trips end with the student giving up and walking. In the replayed day the worst spot is ${w.stop} around ${hourLabel(w.hour)}. ` +
      ((BB ? BB['riders.passups'].mid / BB['riders.boardings'].mid : r.passups / r.boardings) < 0.05
        ? `Against about ${approx(fig('riders.boardings', r.boardings))} boardings that is rare, and bunched at a few stops at the top of a few hours: with the share of students who actually ride, the buses mostly have room.`
        : `That is a large share of all boardings: crowding is a real part of the problem.`);
  }

  function drawMade() {
    const cap = SC.diag_unlimited_capacity, perf = SC.diag_perfect_service;
    const bs = k => BT && BT.scenarios[k];
    const lateMin = (sc, b) => (b ? { v: b.mid, lo: b.lo, hi: b.hi } : { v: sc.classes.meanLatenessMin });
    const rows = [
      Object.assign({ label: "Today's timetable", color: '#e8590c' }, lateMin(B, BB && BB['classes.meanLatenessMin'])),
      cap && Object.assign({ label: 'If buses never filled up', color: '#f09a6b' }, lateMin(cap, bs('diag_unlimited_capacity') && bs('diag_unlimited_capacity').meanLatenessMin)),
      perf && Object.assign({ label: '…and always kept to time', color: '#f6c3a4' }, lateMin(perf, bs('diag_perfect_service') && bs('diag_perfect_service').meanLatenessMin)),
    ].filter(Boolean);
    hbars('chartMade', rows, '#e8590c', { labelW: 440, valueW: 80, valueFmt: v => v.toFixed(0) + ' min' });
    // the two kinds of trip, apart: the first trip of the day (or after going home) and the hop between classes
    const K = BB ? BB.byKind : null, KS = B.classes.byKind;
    const kindRow = (k, label, color) => K && K[k]
      ? { label: `${label} (${approx(K[k].trips.mid)} trips)`, v: K[k].lateShare.mid, lo: K[k].lateShare.lo, hi: K[k].lateShare.hi, color }
      : KS && KS[k] && { label: `${label} (${approx(KS[k].trips)} trips)`, v: KS[k].lateShare, color };
    hbars('chartKind', [kindRow('fromHome', 'From home', '#e8590c'), kindRow('betweenClasses', 'Between classes', '#257de0')].filter(Boolean), '#e8590c', { labelW: 440, valueW: 60, valueFmt: pct0, max: 1 });
    const SEG = BB ? BB.bySegment : null;
    const segs = Object.entries(B.classes.bySegment).map(([k, v]) => {
      const b = SEG && SEG[k];
      return { label: k.replace('other campus', 'to another campus').replace('same campus', 'on the same campus').replace('gap <=35 min', '35 min or less between classes').replace('gap 36-60 min', '36–60 min between').replace('gap >60 min', 'over an hour between'),
        v: b ? b.lateShare.mid : v.lateShare, lo: b ? b.lateShare.lo : null, hi: b ? b.lateShare.hi : null, n: b ? b.trips.mid : v.trips };
    }).sort((a, b) => b.v - a.v);
    hbars('chartSeg', segs.map(s => ({ label: `${s.label} (${approx(s.n)} trips)`, v: s.v, lo: s.lo, hi: s.hi })), '#e8590c', { labelW: 440, valueW: 60, valueFmt: pct0, max: 1 });
    const cross = SEG ? SEG['other campus, gap <=35 min'] : null, crossS = B.classes.bySegment['other campus, gap <=35 min'];
    const ls = BB ? BB['classes.lateShare'] : null;
    const capB = bs('diag_unlimited_capacity'), perfB = bs('diag_perfect_service');
    $('madeText').innerHTML = (ls ? `About ${pct0(ls.mid)} of trips to class arrive late in this model (${rangePct(ls)} ${across}), ` : `${pct0(B.classes.lateShare)} of trips to class arrive late in this model, `) +
      `by about ${Math.round(fig('classes.meanLatenessMin', B.classes.meanLatenessMin))} minutes on average. ` +
      assumeText +
      (K ? `Nearly all of them are trips from home: <b>${pct0(K.fromHome.lateShare.mid)} of trips from home</b> arrive late (${rangePct(K.fromHome.lateShare)}), against <b>${pct0(K.betweenClasses.lateShare.mid)} of trips between classes</b> (${rangePct(K.betweenClasses.lateShare)}). ` +
        `How early students leave home is an assumption, so the next stop shows how much that number moves with it. ` : '') +
      (cap ? (capB && !capB.onTime.clear
        ? `Give every bus unlimited room and almost nothing changes (${capB.onTime.mid >= 0 ? '+' : '−'}${approx(Math.abs(capB.onTime.mid))} trips on time, within run-to-run noise): crowding is not why trips are late. `
        : `Give every bus unlimited room and the average falls to about ${Math.round(capB ? capB.meanLatenessMin.mid : cap.classes.meanLatenessMin)} minutes${capB ? `, with about ${approx(capB.onTime.mid)} more trips on time` : ''}. `) : '') +
      (perf ? `Make every bus keep exactly to its timetable as well, and only about ${pct0(perfB ? perfB.lateShareBand.mid : perf.classes.lateShare)} of trips would be late${perfB ? ` (about ${approx(perfB.onTime.mid)} more on time)` : ''}. ` +
        `Students plan around the timetable, so a bus that runs a few minutes late, or leaves early, is what makes them late. Rutgers' registration rule (30 to 40 minutes between classes on different campuses) protects most trips between classes; the trip from home has no such cushion. ` : '') +
      (cross || crossS ? `The rule still allows 30-minute hops between Busch and Livingston and between College Ave and Downtown, and ${cross ? `${pct0(cross.lateShare.mid)} (${rangePct(cross.lateShare)})` : pct0(crossS.lateShare)} of those trips arrive late.` : '');
  }

  /* How early students leave: the share late as the average margin changes (the sensitivity sweep), and by each
     student's own margin in the baseline */
  function drawLeave() {
    const sw = BT && BT.buffer;
    if (!sw || !sw.length) { $('leaveText').textContent = 'The margin sweep has not been run yet (engine/analysis/run_batch.js).'; return; }
    const pts = sw.filter(x => x.spread), fixed = sw.find(x => !x.spread);
    const { el, W, h } = chartBox('chartLeave', 330);
    const L = 52, Rr = 150, T = 16, Bm = 44;
    const xmax = Math.max(...pts.map(p => p.meanMin)), ymax = Math.min(1, Math.ceil(Math.max(...pts.map(p => p.fromHome.hi)) * 10) / 10 + 0.05);
    const X = v => L + v / xmax * (W - L - Rr), Y = v => T + (1 - v / ymax) * (h - T - Bm);
    for (let y = 0; y <= ymax + 1e-9; y += 0.1) {
      svg('line', { x1: L, x2: W - Rr, y1: Y(y), y2: Y(y), stroke: '#e3e8ee' }, el);
      const t = svg('text', { x: L - 8, y: Y(y) + 5, 'text-anchor': 'end', class: 'axis' }, el); t.textContent = Math.round(y * 100) + '%';
    }
    pts.forEach(p => { const t = svg('text', { x: X(p.meanMin), y: h - Bm + 22, 'text-anchor': 'middle', class: 'axis' }, el); t.textContent = p.meanMin + ' min'; });
    const ax = svg('text', { x: (L + W - Rr) / 2, y: h - 6, 'text-anchor': 'middle', class: 'axis' }, el); ax.textContent = 'how early students aim to arrive, on average';
    // the model's own setting
    svg('line', { x1: X(5), x2: X(5), y1: T, y2: h - Bm, class: 'leave-now' }, el);
    const nl = svg('text', { x: X(5) + 6, y: T + 12, class: 'axis' }, el); nl.textContent = 'the model';
    const series = [['fromHome', 'From home', '#e8590c'], ['lateShare', 'All trips to class', '#172033'], ['betweenClasses', 'Between classes', '#257de0']];
    for (const [k, name, col] of series) {
      const band = pts.map(p => `${X(p.meanMin)},${Y(p[k].hi)}`).concat(pts.slice().reverse().map(p => `${X(p.meanMin)},${Y(p[k].lo)}`));
      svg('polygon', { points: band.join(' '), fill: col, 'fill-opacity': 0.14 }, el);
      svg('polyline', { points: pts.map(p => `${X(p.meanMin)},${Y(p[k].mid)}`).join(' '), fill: 'none', stroke: col, 'stroke-width': 3 }, el);
      pts.forEach(p => title(svg('circle', { cx: X(p.meanMin), cy: Y(p[k].mid), r: 5, fill: col }, el), `${name}, ${p.meanMin} min early on average: ${pct0(p[k].mid)} late (${rangePct(p[k])} ${across})`));
      const last = pts[pts.length - 1], t = svg('text', { x: W - Rr + 10, y: Y(last[k].mid) + 5, class: 'value', fill: col }, el);
      t.textContent = name; t.style.fill = col;
    }
    if (fixed) {   // everyone exactly 5 minutes early: the model before students differed
      const c = svg('circle', { cx: X(5), cy: Y(fixed.lateShare.mid), r: 7, fill: '#fff', stroke: '#172033', 'stroke-width': 2.5 }, el);
      title(c, `Everyone exactly 5 min early: ${pct0(fixed.lateShare.mid)} late (${rangePct(fixed.lateShare)})`);
    }
    // by each student's own margin, in the baseline
    const BK = BB && BB.byBufferMin, lab = { '0-2': 'Under 2 min early', '2-5': '2–5 min', '5-10': '5–10 min', '10+': '10 min or more' };
    if (BK) hbars('chartBuf', ['0-2', '2-5', '5-10', '10+'].filter(k => BK[k]).map(k => ({ label: `${lab[k]} (${approx(BK[k].trips.mid)} trips)`, v: BK[k].lateShare.mid, lo: BK[k].lateShare.lo, hi: BK[k].lateShare.hi })),
      '#e8590c', { labelW: 300, valueW: 60, valueFmt: pct0, max: 1 });
    const at = m => pts.find(p => p.meanMin === m);
    const p0 = at(0), p5 = at(5), p10 = at(10);
    $('leaveText').innerHTML = `Each simulated student has a personal margin: how early they aim to reach class. Margins differ, 5 minutes on average, and students time their walk to catch the scheduled bus that gets them there by then. ` +
      `This one assumption moves the headline more than anything else: ` +
      (p0 ? `with no margin at all, ${pct0(p0.lateShare.mid)} of trips to class would be late; ` : '') +
      (p5 ? `at 5 minutes, ${pct0(p5.lateShare.mid)}; ` : '') +
      (p10 ? `at 10 minutes, ${pct0(p10.lateShare.mid)}. ` : '') +
      `Trips between classes hardly move, since students leave when the class before ends. ` +
      (fixed ? `Giving everyone exactly 5 minutes, as the model first did, gives ${pct0(fixed.lateShare.mid)} (the open circle). ` : '') +
      `Real students may also leave earlier after a bad day, which the model does not do, so read the headline as "if students leave this way".`;
  }

  /* Who rides: most students drive, so only a share of them use the buses. That share is fitted to how full the real
     buses are (chartFull); chartRides shows how the share late changes with it. */
  function drawRides() {
    const C = S.calibration, sw = BT && BT.share, me = sw && sw.find(x => x.model);
    if (C) {
      const { el, W, h } = chartBox('chartFull', 300);
      const L = 52, Rr = 20, T = 16, Bm = 40, H0 = 7, H1 = 22;
      const hrs = Object.keys(C.target).map(Number).filter(x => x >= H0 && x <= H1);
      const ymax = Math.ceil(Math.max(...hrs.map(x => Math.max(C.target[x], C.check[x], C.model.hourly[x].hi))) * 50) / 50 + 0.01;
      const X = v => L + (v - H0 + 0.5) / (H1 - H0 + 1) * (W - L - Rr), Y = v => T + (1 - v / ymax) * (h - T - Bm);
      for (let y = 0; y <= ymax + 1e-9; y += ymax > 0.1 ? 0.05 : 0.02) {
        svg('line', { x1: L, x2: W - Rr, y1: Y(y), y2: Y(y), stroke: '#e3e8ee' }, el);
        const t = svg('text', { x: L - 8, y: Y(y) + 5, 'text-anchor': 'end', class: 'axis' }, el); t.textContent = Math.round(y * 100) + '%';
      }
      hrs.filter(x => x % 3 === 1).forEach(x => { const t = svg('text', { x: X(x), y: h - Bm + 20, 'text-anchor': 'middle', class: 'axis' }, el); t.textContent = hourLabel(x); });
      const line = (get, attrs) => svg('polyline', Object.assign({ points: hrs.map(x => `${X(x)},${Y(get(x))}`).join(' '), fill: 'none', 'stroke-width': 3 }, attrs), el);
      svg('polygon', { points: hrs.map(x => `${X(x)},${Y(C.model.hourly[x].hi)}`).concat(hrs.slice().reverse().map(x => `${X(x)},${Y(C.model.hourly[x].lo)}`)).join(' '), fill: '#e8590c', 'fill-opacity': 0.15 }, el);
      line(x => C.model.hourly[x].mid, { stroke: '#e8590c' });
      line(x => C.check[x], { stroke: '#172033', 'stroke-dasharray': '5 5', 'stroke-width': 2 });
      line(x => C.target[x], { stroke: '#172033' });
      hrs.forEach(x => title(svg('circle', { cx: X(x), cy: Y(C.target[x]), r: 9, fill: 'transparent' }, el),
        `${hourLabel(x)}–${hourLabel(x + 1)}: real buses full ${(C.target[x] * 100).toFixed(1)}% of the time (Mon, Wed), ${(C.check[x] * 100).toFixed(1)}% (Tue, Thu); model ${(C.model.hourly[x].mid * 100).toFixed(1)}%`));
      const lab = (x, y, txt, col) => { const t = svg('text', { x, y, class: 'value' }, el); t.textContent = txt; t.style.fill = col; };
      lab(L + 8, T + 14, `real buses`, '#172033');
      lab(L + 8, T + 34, `model, ${Math.round(C.model.share * 100)}% ride`, '#e8590c');
    }
    if (sw && sw.length > 1) {
      const { el, W, h } = chartBox('chartRides', 330);
      const L = 52, Rr = 150, T = 16, Bm = 44;
      const ymax = Math.min(1, Math.ceil(Math.max(...sw.map(p => p.fromHome.hi)) * 10) / 10 + 0.05);
      const X = v => L + v * (W - L - Rr), Y = v => T + (1 - v / ymax) * (h - T - Bm);
      for (let y = 0; y <= ymax + 1e-9; y += 0.1) {
        svg('line', { x1: L, x2: W - Rr, y1: Y(y), y2: Y(y), stroke: '#e3e8ee' }, el);
        const t = svg('text', { x: L - 8, y: Y(y) + 5, 'text-anchor': 'end', class: 'axis' }, el); t.textContent = Math.round(y * 100) + '%';
      }
      [0, 0.25, 0.5, 0.75, 1].forEach(v => { const t = svg('text', { x: X(v), y: h - Bm + 22, 'text-anchor': 'middle', class: 'axis' }, el); t.textContent = Math.round(v * 100) + '%'; });
      const ax = svg('text', { x: (L + W - Rr) / 2, y: h - 6, 'text-anchor': 'middle', class: 'axis' }, el); ax.textContent = 'share of students who walk and ride (the rest drive)';
      if (me) { svg('line', { x1: X(me.share), x2: X(me.share), y1: T, y2: h - Bm, class: 'leave-now' }, el); const nl = svg('text', { x: X(me.share) + 6, y: T + 12, class: 'axis' }, el); nl.textContent = 'fits the real buses'; }
      for (const [k, name, col] of [['fromHome', 'From home', '#e8590c'], ['lateShare', 'All trips to class', '#172033'], ['betweenClasses', 'Between classes', '#257de0']]) {
        svg('polygon', { points: sw.map(p => `${X(p.share)},${Y(p[k].hi)}`).concat(sw.slice().reverse().map(p => `${X(p.share)},${Y(p[k].lo)}`)).join(' '), fill: col, 'fill-opacity': 0.14 }, el);
        svg('polyline', { points: sw.map(p => `${X(p.share)},${Y(p[k].mid)}`).join(' '), fill: 'none', stroke: col, 'stroke-width': 3 }, el);
        sw.forEach(p => title(svg('circle', { cx: X(p.share), cy: Y(p[k].mid), r: 5, fill: col }, el), `${name}, ${Math.round(p.share * 100)}% on foot or bus: ${pct0(p[k].mid)} late (${rangePct(p[k])} ${across})`));
        const last = sw[sw.length - 1], t = svg('text', { x: W - Rr + 10, y: Y(last[k].mid) + 5, class: 'value' }, el); t.textContent = name; t.style.fill = col;
      }
    }
    const all = sw && sw.find(x => x.share === 1);
    const C2 = S.calibration, real3 = C2 && C2.target[15], mod3 = C2 && C2.model.hourly[15].mid;
    $('ridesText').innerHTML = `Most Rutgers students drive, or live where they can walk to class, so the buses carry only part of the student body. No one publishes that share, so the model fits it: ` +
      (me ? `with <b>${Math.round(me.share * 100)}%</b> of students on foot or bus, the simulated buses are full about as often as the real ones` : `it is set so the simulated buses are full about as often as the real ones`) +
      (C2 ? ` (${(mod3 * 100).toFixed(1)}% of bus time full at 3 pm, against ${(real3 * 100).toFixed(1)}% on the real Monday and Wednesday, from TripShot's own "full" flag; if every student rode, buses would be full ${(C2.high.hourly[15].mid * 100).toFixed(0)}% of the time at 3 pm). Anything from ${Math.round((C2.best - 0.05) * 100)}% to ${Math.round((C2.best + 0.05) * 100)}% fits almost as well. ` : '. ') +
      ((ev => ev.length ? `One thing it misses: real buses also fill up in the evening (${hourLabel(ev[0])} to ${hourLabel(ev[ev.length - 1] + 1)}), when the model's are nearly empty; those riders are not going to class. ` : '')
        (C2 ? Object.keys(C2.target).map(Number).filter(x => x >= 18 && C2.target[x] > 0.01 && C2.target[x] > C2.model.hourly[x].hi + 0.005) : [])) +
      (all && me ? `If every student rode, ${pct0(all.lateShare.mid)} of trips to class would be late instead of ${pct0(me.lateShare.mid)}, and about ${approx(all.passups.mid)} riders a day would be left behind by full buses instead of ${approx(me.passups.mid)}. ` : '') +
      (me ? `The fitted model carries about ${approx(me.boardings.mid)} boardings a day. Rutgers has said its buses carry 50,000–65,000 riders a day, but that counts every rider and trip, not only students going to class; the gap is trips the model leaves out (staff, dining, gyms, the library, evening activity), so read the crowding figures as the rush to class, not the whole system. ` : '') +
      `The share is an effective number: it also soaks up anything else that makes the model's crowds too big or too sharp.`;
    const chk = [
      ['Buses on the road', 'Checked', 'The most buses out at once matches the real buses on every route (51 in all, 7–10 Dec).'],
      ['Spacing between buses', 'Checked', 'How uneven the gaps are falls inside the simulated range on 8 of 10 routes (Wed 9 Dec); see Headway variation.'],
      ['Time round each loop', 'Too fast', 'Real buses take longer than any simulated day on 5–6 of 10 routes. Late-running buses are the main cause of lateness here, so the model probably understates it.'],
      ['How full the buses are', 'Fitted', 'Matched by choosing the share of students who ride, so it is not an independent check.'],
      ['Riders a day', 'Short', me ? `About ${approx(me.boardings.mid)} boardings, against 50,000–65,000 published riders: trips not to class are mostly left out.` : 'Below published ridership: trips not to class are mostly left out.'],
      ['Arriving late to class', 'Not checkable', 'No real data on when students reach class exists. Every lateness figure is the model\'s.'],
    ];
    $('checksTable').innerHTML = '<thead><tr><th class="txt">What</th><th class="txt">Status</th><th class="txt">How</th></tr></thead><tbody>' +
      chk.map(([a, b, c]) => `<tr><td class="txt"><b>${a}</b></td><td class="txt">${b}</td><td class="txt">${c}</td></tr>`).join('') + '</tbody>';
  }

  function drawFixes() {
    // one row per change, ranked by students gained: gains run right of today's timetable, losses left. With the batch,
    // each bar is the median of the per-seed paired differences and the whisker their middle 90%; a change whose range
    // crosses zero is grey and labelled as no clear change. What each change costs in bus-hours sits at the right.
    const keys = ['no_control', 'headway_control', 'headway_control_timepoints', 'all_door_boarding', 'lx_b_more', 'rex_more', 'passing_period_plus10', 'livingston_busch_direct'].filter(k => SC[k] || (BT && BT.scenarios[k]));
    const base = SC.baseline || B;
    const pts = keys.map(k => {
      const b = BT && BT.scenarios[k];
      return b ? { k, x: b.vehicleHours.mid, y: b.onTime.mid, lo: b.onTime.lo, hi: b.onTime.hi, clear: b.onTime.clear }
               : { k, x: SC[k].service.vehicleHours - base.service.vehicleHours, y: onTime(SC[k]) - onTime(base), clear: true };
    }).sort((a, b) => b.y - a.y);
    const narrow = ($('chartFixes').clientWidth || 600) < 640;
    const rowH = narrow ? 62 : 46, top = 36;
    const { el, W, h } = chartBox('chartFixes', top + pts.length * rowH + 4);
    const labelW = narrow ? 0 : Math.min(290, W * 0.26), costW = narrow ? 0 : 190, valW = narrow ? 120 : 150;
    const lo = Math.min(0, ...pts.map(p => p.lo != null ? p.lo : p.y)), hi = Math.max(0, ...pts.map(p => p.hi != null ? p.hi : p.y));
    const X = v => labelW + valW + (v - lo) / (hi - lo) * (W - costW - labelW - 2 * valW);
    const zero = X(0);
    if (!narrow) svg('line', { x1: zero, x2: zero, y1: top - 8, y2: h, class: 'fx-zero' }, el);   // on phones names sit above the bars: the line is drawn per row
    const zl = svg('text', { x: narrow ? 0 : zero, y: top - 16, 'text-anchor': narrow ? 'start' : 'middle', class: 'fx-head' }, el); zl.textContent = narrow ? "against today's timetable" : "today's timetable";
    if (!narrow) { const cl = svg('text', { x: W, y: top - 16, 'text-anchor': 'end', class: 'fx-head' }, el); cl.textContent = 'extra bus-hours a day'; }
    const tip = $('fixTip');
    const signed = v => `${v >= 0 ? '+' : '−'}${approx(Math.abs(v))}`;
    pts.forEach((p, i) => {
      const y0 = top + i * rowH, cy = y0 + rowH - (narrow ? 20 : rowH / 2), bh = 18, gain = p.y >= 0;
      const free = Math.abs(p.x) < 5;
      const cost = free ? 'no extra buses' : `${p.x > 0 ? '+' : '−'}${fmt(Math.abs(p.x))}${narrow ? ' bus-hours' : ''}`;
      const rangeTxt = p.lo != null ? `, middle 90% of ${nSeeds} paired simulated days ${signed(p.lo)} to ${signed(p.hi)}` : '';
      const g = svg('g', { tabindex: 0, role: 'img', class: 'fx-row' + (p.clear ? '' : ' unclear'), 'aria-label': `${NAMES[p.k]}: ${p.clear ? signed(p.y) + ' class trips on time' : 'no clear change'}${rangeTxt}, ${free ? 'no extra buses' : cost + ' bus-hours a day'}` }, el);
      svg('rect', { x: 0, y: y0, width: W, height: rowH, class: 'fx-hit' }, g);
      if (i) svg('line', { x1: 0, x2: W, y1: y0, y2: y0, class: 'fx-rule' }, g);
      const lab = svg('text', { x: 0, y: narrow ? y0 + 20 : cy + 6, class: 'fx-name' }, g); lab.textContent = NAMES[p.k];
      const x1 = X(p.y), bw = Math.max(3, Math.abs(x1 - zero));
      if (narrow) svg('line', { x1: zero, x2: zero, y1: cy - bh / 2 - 6, y2: cy + bh / 2 + 6, class: 'fx-zero' }, g);
      svg('rect', { x: gain ? zero : zero - bw, y: cy - bh / 2, width: bw, height: bh, rx: 4, class: !p.clear ? 'fx-none' : gain ? 'fx-gain' : 'fx-loss' }, g);
      let vx = gain ? Math.max(zero + bw, p.hi != null ? X(p.hi) : 0) + 8 : Math.min(zero - bw, p.lo != null ? X(p.lo) : Infinity) - 8;
      if (p.lo != null) {
        const a = X(p.lo), b = X(p.hi);
        for (const [x1_, x2_, y1, y2] of [[a, b, cy, cy], [a, a, cy - 7, cy + 7], [b, b, cy - 7, cy + 7]]) svg('line', { x1: x1_, x2: x2_, y1, y2, class: 'whisker' }, g);
        if (!p.clear) vx = gain ? b + 8 : a - 8;
      }
      const v = svg('text', { x: vx, y: cy + 6, 'text-anchor': gain ? 'start' : 'end', class: 'fx-val' + (!p.clear ? ' none' : gain ? '' : ' loss') }, g);
      v.textContent = p.clear ? signed(p.y) : 'no clear change';
      const c = svg('text', { x: W, y: narrow ? y0 + 20 : cy + 6, 'text-anchor': 'end', class: 'fx-cost' + (free ? ' free' : '') }, g); c.textContent = cost;
      const show = () => {
        const s = SC[p.k];
        tip.innerHTML = `<b>${NAMES[p.k]}</b><br>` + (p.lo != null ? `${p.clear ? signed(p.y) : 'No clear change: ' + signed(p.y)} class trips on time; ${signed(p.lo)} to ${signed(p.hi)} on the middle 90% of ${nSeeds} paired simulated days<br>` : '') +
          (s ? `${s.service.peakVehicles} buses at the peak, average wait ${s.riders.meanWaitMin} min (seed 1)` : '');
        tip.hidden = false;
        tip.style.left = Math.max(0, Math.min(zero - tip.offsetWidth / 2, W - tip.offsetWidth)) + 'px'; tip.style.top = (y0 - tip.offsetHeight + 4) + 'px';
      };
      g.addEventListener('pointerenter', show); g.addEventListener('focus', show);
      g.addEventListener('pointerleave', () => { tip.hidden = true; }); g.addEventListener('blur', () => { tip.hidden = true; });
    });
    const clear = pts.filter(p => p.clear), best = clear[0], none = pts.filter(p => !p.clear);
    const hc = pts.find(p => p.k === 'headway_control');
    $('fixesText').textContent = (best ? `${NAMES[best.k]} helps most: about ${approx(best.y)} more trips to class on time${best.lo != null ? ` (${approx(best.lo)} to ${approx(best.hi)})` : ''}, ${Math.abs(best.x) < 5 ? 'with no extra buses' : `for ${fmt(best.x)} more bus-hours a day`}. ` : '') +
      (hc && !hc.clear ? 'Spacing the buses out evenly makes no clear difference: students plan around the timetable, so holding a bus for even gaps helps some riders and costs others. ' : '') +
      ((nc => nc && nc.clear && nc.y < 0 ? `Letting drivers leave timepoints early, instead of waiting for the timetable, clearly makes things worse (about ${approx(-nc.y)} fewer trips on time). ` : '')(pts.find(p => p.k === 'no_control'))) +
      (BT ? `Each change ran on the same ${nSeeds} simulated days as today's timetable, with the same students and the same traffic, so a bar is the change itself and not luck. ` +
        `Bars are the middle day, whiskers the middle 90%.` + (none.length ? ` ${(n => n.length > 1 ? n.slice(0, -1).join(', ') + ' and ' + n[n.length - 1] : n[0])(none.map(p => NAMES[p.k]))} cannot be told apart from no change (grey).` : '') : '');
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
  bindOut('bus', 'busOut', v => v + '%');
  $('resetBtn').addEventListener('click', () => {
    $('labForm').reset();
    freqRows.querySelectorAll('input').forEach(i => { i.value = 1; i.dispatchEvent(new Event('input', { bubbles: true })); });
    ['cap', 'pass', 'att', 'bus'].forEach(id => $(id).dispatchEvent(new Event('input')));
  });
  function labConfig() {
    const freq = {};
    freqRows.querySelectorAll('input').forEach(i => { if (+i.value !== 1) freq[i.dataset.route] = +i.value; });
    return { capacity: +$('cap').value, allDoor: $('allDoor').checked, rule: $('rule').value, freq, passingMin: +$('pass').value, attendance: +$('att').value, busUsers: +$('bus').value };
  }
  function describe(L, presetKey) {
    const bits = [];
    if (presetKey !== 'baseline') bits.push(NAMES[presetKey]);
    if (L.capacity !== 70) bits.push(`${L.capacity} riders a bus`);
    if (L.allDoor) bits.push('both doors');
    if (L.rule !== 'preset') bits.push({ schedule: 'wait for timetable', headway: 'even spacing', none: 'never wait' }[L.rule]);
    for (const [r, m] of Object.entries(L.freq)) bits.push(`${r} ${m > 1 ? '+' : '−'}${Math.round(Math.abs(m - 1) * 100)}%`);
    if (L.passingMin) bits.push(`+${L.passingMin} min between classes`);
    if (L.attendance !== 80) bits.push(`${L.attendance}% attendance`);
    if (L.busUsers !== Math.round(100 * B.demand.busUserShare)) bits.push(`${L.busUsers}% use the buses`);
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
    // with fewer students on the buses there are fewer trips to count, so a count of on-time trips would read as
    // "worse"; compare students instead, and leave the share late to tell the story
    const fewer = Math.abs(r.demand.busUserShare - B.demand.busUserShare) > 1e-6;
    const items = [
      fewer ? ['Students on foot or bus', r.demand.studentsWithClasses, B.demand.studentsWithClasses, v => fmt(v), 0]
            : ['Class trips on time', onTime(r), onTime(B), v => fmt(v), +1],
      ['Class trips late', r.classes.lateShare, B.classes.lateShare, pct, -1, v => (v * 100).toFixed(1) + ' pts'],
      ['Average minutes late', r.classes.meanLatenessMin, B.classes.meanLatenessMin, v => v.toFixed(1), -1],
      ['Average wait at the stop', r.riders.meanWaitMin, B.riders.meanWaitMin, v => v.toFixed(1) + ' min', -1],
      ['Left behind by a full bus', r.riders.passups, B.riders.passups, fmt, -1],
      ['Gave up and walked', r.riders.abandonedToWalk, B.riders.abandonedToWalk, fmt, -1],
      ['Bus-hours a day', r.service.vehicleHours, B.service.vehicleHours, fmt, -1],
      ['Buses needed at peak', r.service.peakVehicles, B.service.peakVehicles, fmt, -1],
    ];
    const noise = BT && BT.pairedNoiseOnTime;   // how far one paired run typically lands from the true change in on-time trips
    $('deltas').innerHTML = items.map(([name, v, b, f, good, fd], i) => {
      const d = v - b, rel = Math.abs(d) / Math.max(1e-9, Math.abs(b));
      const cls = (i === 0 && noise && !fewer ? Math.abs(d) < noise : rel < 0.005) ? 'same' : good === 0 ? 'neutral' : (d * good > 0 ? 'better' : 'worse');
      const sign = d > 0 ? '+' : d < 0 ? '−' : '';
      const word = cls === 'same' ? 'about the same' : cls === 'neutral' ? (d < 0 ? 'more drive' : 'fewer drive') : (cls === 'better' ? 'better' : 'worse');
      return `<div class="delta"><div class="name">${name}</div><div class="val">${f(v)}</div><div class="chg ${cls}">${cls === 'same' ? '' : sign + (fd || f)(Math.abs(d)) + ', '}${word}</div></div>`;
    }).join('');
    $('labNoise').textContent = `One simulated day (seed 1), against today's timetable on the same day, so both meet the same students and traffic.` +
      (noise ? ` Even so, one day is not enough to read small changes: a change of fewer than about ${approx(noise)} trips on time is within run-to-run noise, so it shows as "about the same".` : '');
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
  function drawCharts() { drawWaves(); drawBreaks(); drawMade(); drawRides(); drawLeave(); drawFixes(); }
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
    const ls = BB && BB['classes.lateShare'], K = BB && BB.byKind;
    $('whyLede').textContent = (ls
      ? `In the simulated Wednesday about ${pct0(ls.mid)} of trips to class arrive late (${rangePct(ls)} ${across}): ${pct0(K.fromHome.lateShare.mid)} of trips from home, ${pct0(K.betweenClasses.lateShare.mid)} of trips between classes. `
      : `In the simulated Wednesday ${pct0(B.classes.lateShare)} of trips to class arrive late. `) +
      assumeText + `Follow the line: each stop looks at one reason why, and the last one at what would help.`;
    // the landing counters replay one simulated day: say so, with the range in the badge's tooltip
    const badge = $('simBadge');
    if (badge) badge.title = `These counters replay one simulated Wednesday, not counts of real students. They count students who walk or ride the bus (${Math.round(100 * B.demand.busUserShare)}% of students, fitted to how full the real buses are); students who drive are left out.` +
      (ls ? ` Across ${nSeeds} simulated days, ${rangePct(ls)} of trips to class arrive late.` : '');
  }
  const back = /^(\d{1,2}):(\d{2})$/.exec(new URLSearchParams(location.search).get('t') || '');
  if (back) {
    let s = +back[1] * 3600 + +back[2] * 60; if (s < 4 * 3600) s += 24 * 3600; state.t = Math.min(T1, Math.max(T0, s));
    if (hasGL2) setMode('3d');
    render(); if (!reduceMotion) setPlaying(true);
  } else playMoment('open', !reduceMotion);
})();

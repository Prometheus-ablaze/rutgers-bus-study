/* "Try It Yourself" tab: small working versions of each part of the simulation. Numbers match engine.js DEFAULTS. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const NS = 'http://www.w3.org/2000/svg';
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const C = { ink: '#172033', ink2: '#4a5568', ink3: '#7a8699', rule: '#d5dbe3', road: '#b9c3cf', blue: '#257de0', deep: '#0e3d7e', light: '#b6d5f8', late: '#e8590c', lateText: '#b43f00', paper: '#f3f5f7' };
  const FONT = "'Barlow Condensed', 'Arial Narrow', sans-serif";
  // engine.js DEFAULTS
  const E = { doorSec: 4, boardSec: 2.5, alightSec: 1.5, capacity: 70, abandonMin: 25, bufferMin: 5, segmentCV: 0.24, headwayRatio: 0.85, maxHoldSec: 240 };

  function svg(tag, attrs, parent) {
    const el = document.createElementNS(NS, tag);
    for (const k in attrs) {
      // .chart text has CSS fill/size; inline style is needed to override it
      if (tag === 'text' && (k === 'fill' || k === 'font-size' || k === 'font-weight')) el.style.setProperty(k, k === 'font-size' ? attrs[k] + 'px' : attrs[k]);
      else el.setAttribute(k, attrs[k]);
    }
    if (parent) parent.appendChild(el);
    return el;
  }
  function slider(id, label, min, max, step, value, unit) {
    return `<label>${label} <output id="${id}Out">${value}${unit || ''}</output><input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${value}"></label>`;
  }
  function bindSlider(id, unit, fn, fmtV) {
    const el = $(id), out = $(id + 'Out');
    const upd = () => { out.textContent = (fmtV ? fmtV(+el.value) : el.value) + (unit || ''); fn(+el.value); };
    el.addEventListener('input', upd);
    return el;
  }
  function seg(id, options, value) {
    return `<div class="seg" role="group" id="${id}">${options.map(([v, l]) => `<button type="button" data-v="${v}" aria-pressed="${v === value}">${l}</button>`).join('')}</div>`;
  }
  function bindSeg(id, fn) {
    $(id).addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      $(id).querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
      fn(b.dataset.v);
    });
  }
  function normal(rng) { let u = 0, v = 0; while (!u) u = rng(); while (!v) v = rng(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
  function lognormal(rng, cv) { const s2 = Math.log(1 + cv * cv); return Math.exp(-s2 / 2 + Math.sqrt(s2) * normal(rng)); }
  function canvasFor(el, h) {
    const dpr = Math.min(2, devicePixelRatio || 1), w = el.parentNode.clientWidth - 48;
    el.width = Math.round(w * dpr); el.height = Math.round(h * dpr); el.style.height = h + 'px';
    const g = el.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { g, w, h };
  }
  // runs an animation only while its card is on screen and this tab is open
  function animator(card, step) {
    let raf = 0, last = 0, visible = false;
    const loop = now => {
      const dt = last ? Math.min(0.1, (now - last) / 1000) : 0; last = now;
      step(dt);
      raf = requestAnimationFrame(loop);
    };
    const sync = () => {
      const on = visible && window.RUTabs.current() === 'model' && !reduceMotion;
      if (on && !raf) { last = 0; raf = requestAnimationFrame(loop); }
      if (!on && raf) { cancelAnimationFrame(raf); raf = 0; }
      if (!on) step(0);
    };
    new IntersectionObserver(es => { visible = es[0].isIntersecting; sync(); }, { threshold: 0.15 }).observe(card);
    document.addEventListener('viewshown', sync);
    return { sync };
  }

  /* ================================================================ pipeline */
  function pipeline() {
    const steps = [
      ['m-bunch', 'The route', 'Running times vary; delays spread; drivers may wait'],
      ['m-day', 'Students', 'Real sections, majors and years; a home in a hall, off campus or a commuter lot'],
      ['m-trip', 'Each trip', 'Walk or bus, whichever is faster; aim to arrive about 5 minutes early'],
      ['m-stop', 'The stop', 'Queue, board if there is room, else wait or walk'],
      ['m-dwell', 'Boarding', 'Seconds per rider keep the bus at the stop'],
    ];
    $('pipeline').innerHTML = steps.map(([id, t, d]) => `<li><a href="#${id}"><b>${t}</b><span>${d}</span></a></li>`).join('');
    $('pipeline').addEventListener('click', e => {
      const a = e.target.closest('a'); if (!a) return;
      e.preventDefault();
      $(a.getAttribute('href').slice(1)).scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth' });
    });
  }

  /* ================================================================ 1. travel rule */
  function ruleSim() {
    const CAMPUS = ['College Ave', 'Busch', 'Livingston', 'Cook/Douglass', 'Downtown'];
    const opt = sel => CAMPUS.map(c => `<option${c === sel ? ' selected' : ''}>${c}</option>`).join('');
    $('ruleSim').innerHTML = `<div class="ctrls">
        <label>First class on <select id="ruleA">${opt('Livingston')}</select></label>
        <label>Next class on <select id="ruleB">${opt('College Ave')}</select></label>
        ${slider('ruleGap', 'Minutes between them', 0, 90, 5, 20, ' min')}
      </div>
      <svg id="ruleSvg" class="chart"></svg>
      <div class="verdict" id="ruleVerdict" aria-live="polite"></div>
      <p class="note">Before the simulation used this rule, 61% of its students' back-to-back pairs with 35 minutes or less between them were on different campuses. With the rule it is 16%. Those impossible pairs had been making the buses look worse than they are.</p>`;
    const need = (a, b) => {
      if (a === b) return 0;
      const pair = [a, b].sort().join('|');
      if (pair === 'College Ave|Downtown' || pair === 'Busch|Livingston') return 30;
      return 40;
    };
    const draw = () => {
      const a = $('ruleA').value, b = $('ruleB').value, gap = +$('ruleGap').value, req = need(a, b);
      const el = $('ruleSvg'), w = Math.max(300, el.parentNode.clientWidth - 48), h = 120;
      el.innerHTML = ''; el.setAttribute('viewBox', `0 0 ${w} ${h}`); el.setAttribute('height', h);
      // 10:20-11:40, then gap, then an 80-minute class; axis 10:00 to 14:30
      const t0 = 600, t1 = 870, X = m => 10 + (w - 20) * (m - t0) / (t1 - t0);
      const s1 = 620, e1 = 700, s2 = e1 + gap, e2 = s2 + 80, ok = gap >= req;
      const blk = (s, e, label, sub) => {
        svg('rect', { x: X(s), y: 30, width: X(e) - X(s), height: 44, rx: 8, fill: C.deep }, el);
        svg('text', { x: X(s) + 10, y: 50, fill: '#fff', 'font-weight': 600 }, el).textContent = label;
        svg('text', { x: X(s) + 10, y: 67, fill: C.light, 'font-size': 14 }, el).textContent = sub;
      };
      blk(s1, e1, a, '10:20–11:40');
      const hm = m => `${(Math.floor(m / 60) + 11) % 12 + 1}:${String(m % 60).padStart(2, '0')}`;
      // gap bracket and the required-gap marker
      if (req) {
        svg('rect', { x: X(e1), y: 30, width: X(e1 + req) - X(e1), height: 44, fill: ok ? '#e3effc' : '#fdeadf', rx: 4 }, el);
        svg('line', { x1: X(e1 + req), x2: X(e1 + req), y1: 22, y2: 82, stroke: ok ? C.blue : C.late, 'stroke-width': 2, 'stroke-dasharray': '4 3' }, el);
        svg('text', { x: X(e1 + req), y: 16, 'text-anchor': 'middle', fill: ok ? C.deep : C.lateText, 'font-size': 14 }, el).textContent = `needs ${req} min`;
      }
      blk(s2, e2, b, `${hm(s2)}–${hm(e2)}`);
      if (!ok) svg('rect', { x: X(s2), y: 30, width: X(e2) - X(s2), height: 44, rx: 8, fill: 'none', stroke: C.late, 'stroke-width': 3 }, el);
      svg('text', { x: (X(e1) + X(s2)) / 2, y: 100, 'text-anchor': 'middle', fill: C.ink2 }, el).textContent = gap ? `${gap} min` : 'no gap';
      for (let m = t0; m <= t1; m += 60) svg('text', { x: X(m), y: h - 2, 'text-anchor': 'middle', fill: C.ink3, 'font-size': 13 }, el).textContent = hm(m);
      const v = $('ruleVerdict');
      v.className = 'verdict ' + (ok ? 'ok' : 'no');
      v.textContent = a === b ? 'Allowed: same campus, so any gap works.'
        : ok ? `Allowed: ${a} to ${b} needs at least ${req} minutes.`
          : `Not allowed: ${a} to ${b} needs at least ${req} minutes. The simulation never gives a student this pair.`;
    };
    $('ruleA').addEventListener('change', draw); $('ruleB').addEventListener('change', draw);
    bindSlider('ruleGap', ' min', draw);
    return draw;
  }

  /* ================================================================ 2. one trip, 200 students */
  function tripSim() {
    $('tripSim').innerHTML = `<div class="ctrls">
        ${slider('tLeave', 'Leaves this long before class', 10, 50, 1, 25, ' min')}
        ${slider('tAccess', 'Walk to the stop', 1, 10, 1, 4, ' min')}
        ${slider('tHead', 'A bus every', 3, 20, 1, 8, ' min')}
        ${slider('tRide', 'Ride', 3, 25, 1, 10, ' min')}
        ${slider('tEgress', 'Walk from the stop to class', 1, 10, 1, 4, ' min')}
        ${slider('tFull', 'Chance a bus is too full to board', 0, 80, 5, 5, '%')}
        ${slider('tWalk', 'Walking the whole way takes', 10, 70, 1, 40, ' min')}
      </div>
      <svg id="tripSvg" class="chart"></svg>
      <div class="readout" id="tripRead" aria-live="polite"></div>
      <div class="actions"><button class="btn" id="tripAgain" type="button">Send 200 more students</button></div>
      <p class="note">In the full simulation, students leaving home time their walk to catch a particular scheduled bus. Between classes they leave when the class ends. Waits, rides and full buses come from the simulated buses, not from dice.</p>`;
    let seed = 1;
    const ids = ['tLeave', 'tAccess', 'tHead', 'tRide', 'tEgress', 'tFull', 'tWalk'];
    const P = () => Object.fromEntries(ids.map(i => [i, +$(i).value]));
    let anim = 0, startT = 0, dots = [];
    function run(animate) {
      const p = P();
      let s = seed;
      const rng = () => { s |= 0; s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
      const expectBus = p.tAccess + p.tHead / 2 + p.tRide + p.tEgress;
      const mode = expectBus < p.tWalk ? 'bus' : 'walk';
      dots = [];
      let waitSum = 0, gaveUp = 0;
      for (let i = 0; i < 200; i++) {
        let total, segs;
        if (mode === 'walk') {
          const wk = p.tWalk * lognormal(rng, 0.06);
          total = wk; segs = [['walk', wk]];
        } else {
          let wait = rng() * p.tHead;
          while (rng() < p.tFull / 100 && wait < E.abandonMin) wait += p.tHead * lognormal(rng, 0.2);
          if (wait >= E.abandonMin) {
            gaveUp++;
            const rest = p.tWalk * 0.85;                // walks the rest of the way from the stop
            total = p.tAccess + E.abandonMin + rest; segs = [['walk', p.tAccess], ['wait', E.abandonMin], ['walk', rest]];
            waitSum += E.abandonMin;
          } else {
            const ride = p.tRide * lognormal(rng, E.segmentCV);
            total = p.tAccess + wait + ride + p.tEgress; segs = [['walk', p.tAccess], ['wait', wait], ['ride', ride], ['walk', p.tEgress]];
            waitSum += wait;
          }
        }
        dots.push({ arr: total - p.tLeave, segs });
      }
      const late = dots.filter(d => d.arr > 0).length;
      const lateMin = dots.filter(d => d.arr > 0).reduce((a, d) => a + d.arr, 0) / Math.max(1, late);
      $('tripRead').innerHTML = `<span>Chose <b>${mode === 'bus' ? 'the bus' : 'to walk'}</b>(${mode === 'bus' ? `expected ${expectBus.toFixed(0)} min vs ${p.tWalk} walking` : `${p.tWalk} min vs about ${expectBus.toFixed(0)} by bus`})</span>
        <span class="ok"><b>${200 - late}</b>on time</span><span class="late"><b>${late}</b>late${late ? `, by ${lateMin.toFixed(0)} min on average` : ''}</span>` +
        (mode === 'bus' ? `<span><b>${(waitSum / 200).toFixed(1)}</b>min average wait</span>` : '') + (gaveUp ? `<span class="late"><b>${gaveUp}</b>gave up and walked</span>` : '');
      startT = performance.now();
      if (animate && !reduceMotion) { cancelAnimationFrame(anim); const f = () => { draw((performance.now() - startT) / 700); if (performance.now() - startT < 700) anim = requestAnimationFrame(f); }; f(); }
      else draw(1);
    }
    function draw(prog) {
      const p = P(), el = $('tripSvg'), w = Math.max(300, el.parentNode.clientWidth - 48);
      const h = 270, left = 10, right = 10;
      el.innerHTML = ''; el.setAttribute('viewBox', `0 0 ${w} ${h}`); el.setAttribute('height', h);
      const lo = -p.tLeave, hi = Math.max(15, Math.ceil(Math.max(...dots.map(d => d.arr)) / 5) * 5);
      const X = m => left + (w - left - right) * (m - lo) / (hi - lo);
      // example trip (the median student)
      const ex = [...dots].sort((a, b) => a.arr - b.arr)[100];
      const colors = { walk: C.ink3, wait: C.late, ride: C.blue };
      const names = { walk: 'walk', wait: 'wait', ride: 'ride' };
      svg('text', { x: left, y: 16, fill: C.ink2 }, el).textContent = 'A typical student:';
      [['walk', C.ink3], ['wait', C.late], ['ride', C.blue]].forEach(([k, c], i) => {
        svg('rect', { x: left + 118 + i * 62, y: 6, width: 12, height: 12, rx: 3, fill: c, opacity: k === 'walk' ? 0.55 : 1 }, el);
        svg('text', { x: left + 134 + i * 62, y: 16, fill: C.ink2, 'font-size': 14 }, el).textContent = k;
      });
      let t = lo;
      for (const [k, d] of ex.segs) {
        const x0 = X(t), x1 = X(t + d);
        svg('rect', { x: x0, y: 26, width: Math.max(1, x1 - x0 - 2), height: 22, rx: 5, fill: colors[k], opacity: k === 'walk' ? 0.55 : 1 }, el);
        if (x1 - x0 > 40) svg('text', { x: (x0 + x1) / 2, y: 42, 'text-anchor': 'middle', fill: '#fff', 'font-size': 14, 'font-weight': 600 }, el).textContent = `${names[k]} ${Math.round(d)}`;
        t += d;
      }
      // all 200 as a dot histogram of arrival minute
      const base = 230, top = 112, col = {}, cnt = {};
      dots.forEach(d => { const b = Math.round(d.arr); cnt[b] = (cnt[b] || 0) + 1; });
      const r = Math.max(1.5, Math.min(4, (base - top) / Math.max(...Object.values(cnt)) / 2 - 0.5));
      svg('text', { x: left, y: 76, fill: C.ink2 }, el).textContent = 'When each of the 200 reaches the classroom';
      const shown = Math.round(200 * Math.min(1, prog));
      dots.slice(0, shown).forEach(d => {
        const b = Math.round(d.arr);
        col[b] = (col[b] || 0) + 1;
        const y = base - (col[b] - 1) * (2 * r + 1) - r;
        svg('circle', { cx: X(b), cy: y, r, fill: d.arr > 0 ? C.late : C.blue }, el);
      });
      svg('line', { x1: X(lo), x2: X(hi), y1: base + 1, y2: base + 1, stroke: C.ink3 }, el);
      svg('line', { x1: X(0), x2: X(0), y1: 88, y2: base + 8, stroke: C.ink, 'stroke-width': 2 }, el);
      svg('text', { x: X(0) + 6, y: 100, fill: C.lateText, 'font-weight': 600 }, el).textContent = 'class starts: later is late →';
      svg('line', { x1: X(-E.bufferMin), x2: X(-E.bufferMin), y1: 88, y2: base, stroke: C.ink3, 'stroke-dasharray': '3 3' }, el);
      svg('text', { x: X(-E.bufferMin) - 6, y: 100, 'text-anchor': 'end', fill: C.ink3, 'font-size': 14 }, el).textContent = 'aim: 5 min early';
      for (let m = Math.ceil(lo / 5) * 5; m <= hi; m += 5) svg('text', { x: X(m), y: base + 22, 'text-anchor': 'middle', fill: C.ink3, 'font-size': 13 }, el).textContent = m === 0 ? '0' : (m > 0 ? '+' + m : '−' + -m);
      svg('text', { x: w - right, y: h - 4, 'text-anchor': 'end', fill: C.ink3, 'font-size': 13 }, el).textContent = 'minutes before (−) or after (+) class starts';
    }
    ids.forEach(i => bindSlider(i, i === 'tFull' ? '%' : ' min', () => run(false)));
    $('tripAgain').addEventListener('click', () => { seed++; run(true); });
    return () => run(false);
  }

  /* ================================================================ 3. the stop */
  function stopSim() {
    $('stopSim').innerHTML = `<div class="ctrls">
        ${slider('sRate', 'Students arriving each minute', 1, 30, 1, 12)}
        ${slider('sHead', 'A bus every', 3, 15, 1, 6, ' min')}
        ${slider('sFree', 'Room left when it arrives', 0, 70, 5, 30)}
      </div>
      <canvas id="stopCv" aria-label="Animated bus stop with a queue of students"></canvas>
      <div class="readout" id="stopRead" aria-live="off"></div>
      <div class="actions">${seg('stopSpeed', [['30', 'Slow'], ['90', 'Fast']], '90')}<button class="btn" id="stopReset" type="button">Reset</button></div>
      <p class="note">Blue dots wait; orange rings have watched at least one full bus leave without them. A bus arriving at The Yard at 3 pm usually has riders on board from earlier stops, which is why "room left" matters.</p>`;
    let st;
    const reset = () => { st = { t: 0, q: [], nextArr: 0, nextBus: 60, bus: null, passups: 0, served: 0, waitSum: 0, gaveUp: 0, id: 0, hist: [] }; };
    reset();
    let speed = 90;              // simulated seconds per real second
    let rngS = 7;
    const rng = () => { rngS = (rngS * 16807) % 2147483647; return rngS / 2147483647; };
    const cv = $('stopCv');
    let ctx = canvasFor(cv, 230);
    function step(dt) {
      const sim = dt * speed, rate = +$('sRate').value / 60, head = +$('sHead').value * 60;
      for (let k = 0; k < 4 && sim > 0; k++) advance(sim / 4, rate, head);
      draw();
    }
    function advance(sim, rate, head) {
      st.t += sim;
      while (st.nextArr <= st.t) { st.q.push({ id: st.id++, t: st.nextArr, missed: 0 }); st.nextArr += -Math.log(1 - rng()) / rate; }
      // give up after 25 minutes
      const keep = [];
      for (const p of st.q) { if (st.t - p.t > E.abandonMin * 60) st.gaveUp++; else keep.push(p); }
      st.q = keep;
      const b = st.bus;
      if (!b && st.t >= st.nextBus) {
        const free = Math.max(0, Math.min(E.capacity, Math.round(+$('sFree').value + (rng() - 0.5) * 16)));
        st.bus = { phase: 'in', x: 0, free, load: E.capacity - free, boarded: 0, t0: st.t };
      } else if (b) {
        if (b.phase === 'in') { b.x = Math.min(1, (st.t - b.t0) / 25); if (b.x >= 1) { b.phase = 'dwell'; b.t0 = st.t; const n = Math.min(b.free, st.q.length); b.toBoard = st.q.splice(0, n); b.dwell = E.doorSec + n * E.boardSec; } }
        else if (b.phase === 'dwell') {
          const k = Math.min(b.toBoard.length, Math.floor((st.t - b.t0 - E.doorSec / 2) / E.boardSec));
          while (b.boarded < k) { const p = b.toBoard[b.boarded++]; st.served++; st.waitSum += st.t - p.t; b.load++; }
          if (st.t - b.t0 >= b.dwell) {
            while (b.boarded < b.toBoard.length) { const p = b.toBoard[b.boarded++]; st.served++; st.waitSum += st.t - p.t; b.load++; }
            for (const p of st.q) if (p.t < b.t0) { p.missed++; st.passups++; }
            b.phase = 'out'; b.t0 = st.t;
          }
        } else if (b.phase === 'out') { b.x = 1 + (st.t - b.t0) / 25; if (b.x >= 2) { st.bus = null; st.nextBus = st.t + head * (0.8 + 0.4 * rng()); } }
      }
      if (!st.hist.length || st.t - st.hist[st.hist.length - 1][0] >= 20) { st.hist.push([st.t, st.q.length]); if (st.hist.length > 180) st.hist.shift(); }
    }
    function draw() {
      const { g, w, h } = ctx;
      g.clearRect(0, 0, w, h);
      g.font = `600 15px ${FONT}`; g.textBaseline = 'alphabetic';
      // road and stop
      const roadY = 70;
      g.fillStyle = '#e9edf2'; g.fillRect(0, roadY - 26, w, 52);
      const stopX = Math.min(w * 0.42, 300);
      g.fillStyle = C.ink; g.fillRect(stopX - 1, roadY + 30, 3, 40);
      g.beginPath(); g.arc(stopX, roadY + 28, 9, 0, 7); g.fill();
      g.fillStyle = '#fff'; g.font = `700 11px ${FONT}`; g.textAlign = 'center'; g.fillText('BUS', stopX, roadY + 32);
      // bus
      const b = st.bus;
      if (b) {
        const bw = 150, bx = b.x <= 1 ? -bw + (stopX + 40) * easeOut(b.x) : stopX + 40 - bw + (w + bw) * easeIn(b.x - 1);
        const f = b.load / E.capacity;
        g.fillStyle = lerp(C.light, C.deep, f);
        rr(g, bx, roadY - 20, bw, 40, 8); g.fill();
        g.fillStyle = f > 0.55 ? '#fff' : C.ink; g.font = `600 15px ${FONT}`; g.textAlign = 'center';
        g.fillText(`${b.load} / ${E.capacity}`, bx + bw / 2, roadY + 5);
        if (b.phase === 'dwell' && b.load >= E.capacity) { g.fillStyle = C.lateText; g.fillText('FULL', bx + bw / 2, roadY - 28); }
      }
      // queue: dots in rows, oldest nearest the stop
      const r = 5, gapD = 13, perRow = Math.max(6, Math.floor((w - stopX - 30) / gapD));
      st.q.forEach((p, i) => {
        const row = Math.floor(i / perRow), c = i % perRow;
        const x = stopX + 16 + c * gapD, y = roadY + 46 + row * gapD;
        if (y > h - 8) return;
        g.beginPath(); g.arc(x, y, r, 0, 7);
        g.fillStyle = p.missed ? '#fff' : C.blue; g.fill();
        if (p.missed) { g.lineWidth = 2.2; g.strokeStyle = C.late; g.stroke(); }
      });
      // queue-length trace on the left
      const tx = 10, tw = stopX - 40, ty = roadY + 40, th = h - ty - 10;
      g.textAlign = 'left'; g.fillStyle = C.ink2; g.font = `500 14px ${FONT}`;
      g.fillText('People waiting, last hour', tx, ty + 2);
      const maxQ = Math.max(20, ...st.hist.map(x => x[1]));
      g.strokeStyle = C.rule; g.lineWidth = 1; g.beginPath(); g.moveTo(tx, ty + th); g.lineTo(tx + tw, ty + th); g.stroke();
      if (st.hist.length > 1) {
        g.beginPath();
        st.hist.forEach(([, q], i) => { const x = tx + tw * i / 179, y = ty + th - (th - 14) * q / maxQ; i ? g.lineTo(x, y) : g.moveTo(x, y); });
        g.strokeStyle = C.blue; g.lineWidth = 2; g.stroke();
      }
      g.fillStyle = C.ink3; g.fillText(String(maxQ), tx + tw + 4, ty + 16);
      // clock
      const m = Math.floor(st.t / 60);
      g.fillStyle = C.ink; g.font = `700 22px ${FONT}`; g.textAlign = 'right';
      g.fillText(`${m} min`, w - 6, 24);
      $('stopRead').innerHTML = `<span><b>${st.q.length}</b>waiting now</span><span><b>${st.served}</b>boarded</span>` +
        `<span><b>${st.served ? (st.waitSum / st.served / 60).toFixed(1) : '0.0'}</b>min average wait</span>` +
        `<span class="late"><b>${st.passups}</b>times left behind</span><span class="late"><b>${st.gaveUp}</b>gave up and walked</span>`;
    }
    const easeOut = x => 1 - Math.pow(1 - x, 3), easeIn = x => x * x * x;
    function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
    function lerp(a, b, f) { const p = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16)); const A = p(a), B = p(b); return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * f)).join(',')})`; }
    ['sRate', 'sHead', 'sFree'].forEach(i => bindSlider(i, i === 'sHead' ? ' min' : '', () => {}));
    bindSeg('stopSpeed', v => { speed = +v; });
    $('stopReset').addEventListener('click', () => { reset(); draw(); });
    const a = animator($('stopSim'), step);
    return () => { ctx = canvasFor(cv, 230); draw(); a.sync(); };
  }

  /* ================================================================ 4. dwell */
  function dwellSim() {
    $('dwellSim').innerHTML = `<div class="ctrls">
        ${slider('dOn', 'People getting on', 0, 70, 1, 25)}
        ${slider('dOff', 'People getting off', 0, 70, 1, 10)}
        <label>Boarding through ${seg('dDoors', [['1', 'front door'], ['2', 'both doors']], '1')}</label>
      </div>
      <p class="formula" id="dForm"></p>
      <svg id="dwellSvg" class="chart"></svg>
      <p class="note" id="dNote"></p>`;
    let doors = 1;
    const draw = () => {
      const on = +$('dOn').value, off = +$('dOff').value;
      const board = on * E.boardSec / doors, alight = off * E.alightSec, move = Math.max(board, alight);
      const dwell = (on + off) ? E.doorSec + move : 0;
      $('dForm').innerHTML = `${E.doorSec} s doors + the longer of <b>${board.toFixed(0)} s</b> boarding (${on} × ${E.boardSec} s${doors === 2 ? ' ÷ 2 doors' : ''}) and <b>${alight.toFixed(0)} s</b> getting off (${off} × ${E.alightSec} s) = <b>${dwell.toFixed(0)} s</b>`;
      const el = $('dwellSvg'), w = Math.max(300, el.parentNode.clientWidth - 48), h = 130;
      el.innerHTML = ''; el.setAttribute('viewBox', `0 0 ${w} ${h}`); el.setAttribute('height', h);
      const maxS = E.doorSec + 70 * E.boardSec, X = s => 110 + (w - 170) * s / maxS;
      const row = (y, label, parts) => {
        svg('text', { x: 100, y: y + 19, 'text-anchor': 'end', fill: C.ink2 }, el).textContent = label;
        let s = 0;
        for (const [d, col] of parts) { if (d > 0) svg('rect', { x: X(s), y, width: Math.max(1, X(s + d) - X(s) - 1), height: 26, rx: 5, fill: col }, el); s += d; }
        svg('text', { x: X(s) + 8, y: y + 19, fill: C.ink, 'font-weight': 600 }, el).textContent = s >= 60 ? `${Math.floor(s / 60)} min ${Math.round(s % 60)} s` : `${Math.round(s)} s`;
      };
      row(10, 'Front door', [[(on + off) ? E.doorSec : 0, C.ink3], [Math.max(on * E.boardSec, alight), C.deep]]);
      row(48, 'Both doors', [[(on + off) ? E.doorSec : 0, C.ink3], [Math.max(on * E.boardSec / 2, alight), C.blue]]);
      for (let s = 0; s <= maxS; s += 30) svg('text', { x: X(s), y: h - 6, 'text-anchor': 'middle', fill: C.ink3, 'font-size': 13 }, el).textContent = s ? (s % 60 ? `${s / 60 | 0}:30` : `${s / 60} min`) : '0';
      const loop = 9 * (E.doorSec + 15 * E.boardSec);
      $('dNote').textContent = `A full load of 70 boarding at the front door holds the bus for ${Math.round((E.doorSec + 70 * E.boardSec) / 60 * 10) / 10} minutes. Across a 9-stop loop with 15 boarding at each stop, boarding adds about ${Math.round(loop / 60)} minutes. The timetable already includes the usual amount, so only the extra beyond the usual makes a bus late. The simulation measures the usual amount in a first pass.`;
    };
    bindSlider('dOn', '', draw); bindSlider('dOff', '', draw);
    bindSeg('dDoors', v => { doors = +v; draw(); });
    return draw;
  }

  /* ================================================================ 5. bunching on a loop */
  function bunchSim() {
    $('bunchSim').innerHTML = `<div class="ctrls">
        ${slider('bRate', 'Students arriving at each stop per minute', 0.5, 4, 0.5, 2)}
        <label>When drivers wait ${seg('bRule', [['none', 'Never'], ['schedule', 'For the timetable'], ['headway', 'For even spacing']], 'none')}</label>
      </div>
      <canvas id="bunchCv" aria-label="Animated loop route with six buses"></canvas>
      <div class="readout" id="bunchRead" aria-live="off"></div>
      <div class="actions"><button class="btn primary" id="bDelay" type="button">Delay one bus by 2 minutes</button><button class="btn" id="bReset" type="button">Reset</button>${seg('bSpeed', [['60', 'Slow'], ['180', 'Fast']], '180')}</div>
      <p class="note">Six buses on a 30-minute loop with 12 stops; two are timepoints (squares) where drivers may wait. Running time between stops varies by 10% here, to keep the toy readable; the full simulation uses the variation measured on the real buses (24% stop to stop, 9% per trip). "Spread" is how uneven the gaps are: 0 is perfectly even; at midday the busy real routes sit between about 0.6 and 0.9.</p>`;
    const NB = 6, NS_ = 12, RUN = 1800, TP = [0, 6];
    let rule = 'none', speed = 180, st, seedB = 3;
    const rng = () => { seedB = (seedB * 16807) % 2147483647; return seedB / 2147483647; };
    const segT = RUN / NS_;
    function plannedCycle() {
      const lam = +$('bRate').value / 60;
      const denom = Math.max(0.3, 1 - NS_ * E.boardSec * lam / NB);
      return (RUN + NS_ * E.doorSec) / denom;
    }
    function reset() {
      const cyc = plannedCycle();
      st = { t: 0, cyc, waiting: Array(NS_).fill(0), lastArr: Array(NS_).fill(0), buses: [], lastDep: {}, gapsHist: [] };
      for (let i = 0; i < NB; i++) {
        // spread evenly; bus i is i/NB of a loop ahead
        const pos = (NB - i) % NB * NS_ / NB;       // stop index it is heading from
        st.buses.push({ id: i, stop: pos, prog: 0, state: 'run', segDur: segT, until: 0, load: 20, sched0: -pos / NS_, laps: 0, delay: 0 });   // sched0: when (in loops) it was at stop 0
      }
      for (let s = 0; s < NS_; s++) st.waiting[s] = (+$('bRate').value / 60) * cyc / NB / 2;   // half a headway's arrivals
    }
    function busPos(b) { return (b.stop + (b.state === 'run' ? b.prog : 0)) / NS_; }
    function advance(dt) {
      st.t += dt;
      const lam = +$('bRate').value / 60;
      for (let s = 0; s < NS_; s++) st.waiting[s] += lam * dt;
      for (const b of st.buses) {
        if (b.delay > 0) { const d = Math.min(dt, b.delay); b.delay -= d; if (b.delay > 0) continue; }
        if (b.state === 'run') {
          b.prog += dt / b.segDur;
          if (b.prog >= 1) {
            b.stop = (b.stop + 1) % NS_; b.prog = 0;
            if (b.stop === 0) b.laps++;
            // arrive: alight a quarter, board who is waiting (up to capacity)
            const off = Math.round(b.load / 4);
            b.load -= off;
            const on = Math.min(Math.floor(st.waiting[b.stop]), E.capacity - b.load);
            st.waiting[b.stop] -= on; b.load += on;
            const dw = (on + off) ? E.doorSec + Math.max(on * E.boardSec, off * E.alightSec) : 0;
            b.state = 'dwell'; b.until = st.t + dw;
            if (TP.includes(b.stop)) {
              let hold = 0;
              if (rule === 'schedule') {
                const due = (b.sched0 + b.laps + b.stop / NS_) * st.cyc * 1.04;   // timetable with 4% recovery time
                hold = Math.max(0, due - (st.t + dw));
              } else if (rule === 'headway') {
                const prev = st.lastDep[b.stop];
                if (prev != null) hold = Math.max(0, E.headwayRatio * st.cyc / NB - (st.t + dw - prev));
              }
              b.until += Math.min(E.maxHoldSec, hold);
            }
          }
        } else if (st.t >= b.until) {
          if (TP.includes(b.stop)) st.lastDep[b.stop] = st.t;
          b.state = 'run'; b.segDur = segT * lognormal(rng, E.segmentCV);
        }
      }
    }
    function gaps() {
      const p = st.buses.map(busPos).sort((a, b) => a - b);
      return p.map((x, i) => ((i + 1 < p.length ? p[i + 1] : p[0] + 1) - x) * st.cyc / 60);
    }
    const cv = $('bunchCv');
    let ctx = canvasFor(cv, 300);
    function step(dt) {
      const sim = dt * speed;
      for (let k = 0; k < 8 && sim > 0; k++) advance(sim / 8);
      if (sim > 0 && (!st.gapsHist.length || st.t - st.gapsHist[st.gapsHist.length - 1].t > 30)) {
        const g = gaps(), m = g.reduce((a, x) => a + x, 0) / g.length, sd = Math.sqrt(g.reduce((a, x) => a + (x - m) ** 2, 0) / g.length);
        st.gapsHist.push({ t: st.t, cv: sd / m }); if (st.gapsHist.length > 240) st.gapsHist.shift();
      }
      draw();
    }
    function draw() {
      const { g, w, h } = ctx;
      g.clearRect(0, 0, w, h);
      const R = Math.min(h / 2 - 34, w * 0.22), cx = R + 40, cy = h / 2;
      // ring
      g.strokeStyle = C.road; g.lineWidth = 10; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.stroke();
      for (let s = 0; s < NS_; s++) {
        const a = -Math.PI / 2 + 2 * Math.PI * s / NS_, x = cx + Math.cos(a) * R, y = cy + Math.sin(a) * R;
        // waiting people as an outward bar
        const n = st.waiting[s], len = Math.min(30, n * 0.9);
        g.strokeStyle = C.late; g.lineWidth = 5; g.lineCap = 'round';
        if (len > 1) { g.beginPath(); g.moveTo(cx + Math.cos(a) * (R + 12), cy + Math.sin(a) * (R + 12)); g.lineTo(cx + Math.cos(a) * (R + 12 + len), cy + Math.sin(a) * (R + 12 + len)); g.stroke(); }
        g.fillStyle = '#fff'; g.strokeStyle = C.ink2; g.lineWidth = 2;
        if (TP.includes(s)) { g.fillRect(x - 6, y - 6, 12, 12); g.strokeRect(x - 6, y - 6, 12, 12); }
        else { g.beginPath(); g.arc(x, y, 4.5, 0, 7); g.fill(); g.stroke(); }
      }
      for (const b of st.buses) {
        const a = -Math.PI / 2 + 2 * Math.PI * busPos(b), x = cx + Math.cos(a) * R, y = cy + Math.sin(a) * R;
        g.beginPath(); g.arc(x, y, 11, 0, 7);
        const f = b.load / E.capacity;
        g.fillStyle = f > 0.98 ? C.ink : `rgb(${[182, 213, 248].map((v, i) => Math.round(v + ([14, 61, 126][i] - v) * f)).join(',')})`;
        g.fill(); g.lineWidth = 2.5; g.strokeStyle = b.delay > 0 ? C.late : '#fff'; g.stroke();
      }
      g.fillStyle = C.ink; g.font = `700 22px ${FONT}`; g.textAlign = 'center';
      g.fillText(`${Math.floor(st.t / 60)} min`, cx, cy + 8);
      // right: gaps between buses as bars, then spread over time
      const x0 = cx + R + 70, gw = w - x0 - 10;
      if (gw < 120) return;
      const gp = gaps(), ideal = st.cyc / NB / 60, maxG = Math.max(ideal * 2.2, ...gp);
      g.textAlign = 'left'; g.fillStyle = C.ink2; g.font = `500 15px ${FONT}`;
      g.fillText('Minutes between buses, in loop order', x0, 26);
      const bh = 110, by = 36, bwid = (gw - 56) / NB;
      gp.forEach((v, i) => {
        const hh = bh * v / maxG;
        g.fillStyle = v < ideal * 0.5 ? C.late : C.blue;
        rr(g, x0 + i * bwid + 3, by + bh - hh, bwid - 6, hh, Math.min(4, hh / 2)); g.fill();
        g.fillStyle = C.ink; g.font = `600 14px ${FONT}`; g.textAlign = 'center';
        g.fillText(v.toFixed(1), x0 + i * bwid + bwid / 2, by + bh - hh - 5);
      });
      const iy = by + bh - bh * ideal / maxG;
      g.setLineDash([4, 3]); g.strokeStyle = C.ink3; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x0, iy); g.lineTo(x0 + gw - 52, iy); g.stroke(); g.setLineDash([]);
      g.fillStyle = C.ink3; g.font = `500 13px ${FONT}`; g.textAlign = 'left'; g.fillText(`even ${ideal.toFixed(1)}`, x0 + gw - 48, iy + 4);
      // spread trace
      const ty = by + bh + 44, th = h - ty - 12;
      g.textAlign = 'left'; g.fillStyle = C.ink2; g.font = `500 15px ${FONT}`;
      g.fillText('Spread of the gaps over time', x0, ty - 8);
      g.strokeStyle = C.rule; g.lineWidth = 1; g.beginPath(); g.moveTo(x0, ty + th); g.lineTo(x0 + gw, ty + th); g.stroke();
      const hs = st.gapsHist;
      if (hs.length > 1) {
        g.beginPath();
        hs.forEach((p, i) => { const x = x0 + gw * i / 239, y = ty + th - th * Math.min(1.2, p.cv) / 1.2; i ? g.lineTo(x, y) : g.moveTo(x, y); });
        g.strokeStyle = C.blue; g.lineWidth = 2; g.stroke();
      }
      g.fillStyle = C.ink3; g.font = `500 13px ${FONT}`; g.textAlign = 'right'; g.fillText('1.2', x0 + gw, ty + 4); g.fillText('0', x0 + gw, ty + th - 3);
      const now = hs.length ? hs[hs.length - 1].cv : 0;
      const waitAvg = st.waiting.reduce((a, x) => a + x, 0);
      $('bunchRead').innerHTML = `<span class="${now > 0.5 ? 'late' : 'ok'}"><b>${now.toFixed(2)}</b>spread now</span><span><b>${Math.max(...gp).toFixed(1)}</b>min longest gap</span><span><b>${Math.round(waitAvg)}</b>people waiting on the loop</span>`;
    }
    function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.lineTo(x, y + h); g.lineTo(x, y + r); g.arcTo(x, y, x + r, y, r); g.closePath(); }
    reset();
    bindSlider('bRate', '', () => { st.cyc = plannedCycle(); });
    bindSeg('bRule', v => { rule = v; });
    bindSeg('bSpeed', v => { speed = +v; });
    $('bDelay').addEventListener('click', () => { st.buses[0].delay += 120; });
    $('bReset').addEventListener('click', () => { reset(); draw(); });
    const a = animator($('bunchSim'), step);
    return () => { ctx = canvasFor(cv, 300); draw(); a.sync(); };
  }

  /* ================================================================ parameter table */
  function params() {
    const rows = [
      ['Timetable', 'Every weekday trip on 10 routes, 9 Dec 2026', 'TripShot GTFS', 1],
      ['Students', '46,934, split by school using Fall 2023 headcounts', 'Rutgers by the numbers; Institutional Profile 2024', 1],
      ['Who rides', '25% of students walk and ride the bus; the rest drive and are left out', 'Fitted so the simulated buses are full as often as the real ones (TripShot, 7 and 9 Dec 2026)', 2],
      ['Classes', 'Real Fall 2026 sections that fit major, year and restrictions', 'Schedule of Classes API', 1],
      ['Travel rule', '40 min between campuses; 30 for College Ave–Downtown and Busch–Livingston', 'WebReg rule (Registrar FAQ)', 1],
      ['Residents', '16,000 in real halls, more often on their home campus (×3)', 'Residence Life; the ×3 is assumed', 0],
      ['Attendance', '80% of class meetings', 'Assumed', 0],
      ['Other riders', 'Trips not going to class (dining, staff): about 40% on top of the riding students\' class trips', 'Assumed', 0],
      ['Aim to arrive', '5 minutes before class on average; each student has their own margin (spread 0.8)', 'Assumed', 0],
      ['Walking', '1.3 m/s, paths 1.3× straight-line distance', 'Highway Capacity Manual; campus typical', 1],
      ['Bus size', '70 riders, crowded', 'Assumed (about 40 seated)', 0],
      ['Boarding time', '4 s doors + 2.5 s per boarding, 1.5 s per alighting', 'Transit Capacity and Quality of Service Manual', 1],
      ['Running time', 'Timetable times on average; 9% trip-to-trip and 24% stop-to-stop variation', 'Variation measured from TripShot bus positions, 7–10 Dec 2026; averages from the timetable', 1],
      ['Giving up', 'Walk after 25 minutes at a stop', 'Assumed', 0],
      ['Driver waiting', 'Not before timetable at timepoints (today\'s rule)', 'GTFS timepoints', 1],
    ];
    $('paramTable').innerHTML = '<thead><tr><th class="txt">Part</th><th class="txt">Value in the model</th><th class="txt">From</th><th></th></tr></thead><tbody>' +
      rows.map(([a, b, c, s]) => `<tr><td class="txt"><b>${a}</b></td><td class="txt">${b}</td><td class="txt">${c}</td><td><span class="tag ${['asm', 'src', 'cal'][s]}">${['assumed', 'sourced', 'fitted to data'][s]}</span></td></tr>`).join('') + '</tbody>';
  }

  let redraw = [];
  window.RUTabs.onShow('model', first => {
    if (first) { pipeline(); params(); redraw = [ruleSim(), tripSim(), stopSim(), dwellSim(), bunchSim()]; }
    redraw.forEach(f => f());
  });
  let rz;
  addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { if (window.RUTabs.current() === 'model') redraw.forEach(f => f()); }, 120); });
})();

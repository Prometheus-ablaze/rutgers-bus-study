/* "Why are trips late": the sub-tabs, and the two charts that compare the simulation with the real buses
   (headway variation, time-distance). Their data, data/analysis_data.js (built by engine/analysis/validate_sim.py),
   is loaded the first time one of them is opened. The other sub-tabs' charts are drawn by story.js (RUStory.drawCharts). */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const NS = 'http://www.w3.org/2000/svg';
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const SUBS = ['rush', 'full', 'made', 'rides', 'leave', 'headway', 'tsd', 'fixes'];
  const tabs = [...document.querySelectorAll('.subtabs [role="tab"]')];
  const svg = (tag, attrs, parent) => {
    const el = document.createElementNS(NS, tag);
    for (const k in attrs) el.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(el);
    return el;
  };
  const text = (parent, x, y, s, attrs) => { const t = svg('text', Object.assign({ x, y }, attrs || {}), parent); t.textContent = s; return t; };
  const hourLabel = h => { const hh = ((h + 11) % 12) + 1; return hh + (h % 24 < 12 ? ' am' : ' pm'); };
  const dayLabel = d => { const x = new Date(d + 'T12:00:00'); return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][x.getDay()] + ' ' + x.getDate() + ' ' + x.toLocaleDateString('en-US', { month: 'short' }); };
  function box(id, h) {
    const el = $(id); el.innerHTML = '';
    const W = el.clientWidth || 700;
    el.setAttribute('viewBox', `0 0 ${W} ${h}`); el.setAttribute('height', h);
    return { el, W, h };
  }

  /* ---------------------------------------------------------------- sub-tabs */
  let sub = null;
  function select(s) {
    sub = SUBS.includes(s) ? s : 'rush';
    const at = tabs.findIndex(t => t.dataset.sub === sub), bar = tabs[0].parentElement;
    tabs.forEach((t, i) => {
      const on = i === at;
      t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1;
      t.classList.toggle('passed', i < at);        // stops already passed on the route line
      $(t.getAttribute('aria-controls')).hidden = !on;
    });
    bar.style.setProperty('--at', at);             // the line fills up to the chosen stop
    bar.dataset.label = tabs[at].textContent;      // phones show only this stop's name
    draw();
  }
  function draw() {
    if (!window.RUTabs || window.RUTabs.current() !== 'why') return;
    if (sub === 'headway') withData(drawHeadway);
    else if (sub === 'tsd') withData(drawTsd);
    else if (window.RUStory) window.RUStory.drawCharts();
  }
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => { window.RUTabs.go('why', t.dataset.sub); toChart(); });
    t.addEventListener('keydown', e => {
      const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (!d) return;
      e.preventDefault();
      const n = tabs[(i + d + tabs.length) % tabs.length];
      n.focus(); window.RUTabs.go('why', n.dataset.sub); toChart();
    });
  });
  // a chosen chapter starts right under the tab bar, so its chart is on screen at once
  // (the time-distance diagram also does when its link is opened directly)
  let scrollAgain = false;   // the diagram's data may still be loading: scroll once more when it is drawn
  function toChart(retry = true) {
    scrollAgain = retry && sub === 'tsd';
    const panel = $('an-' + sub), bar = document.querySelector('.subbar');
    if (!panel || !bar) return;
    const nav = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--nav-h')) || 57;
    const y = panel.getBoundingClientRect().top + scrollY - nav - bar.offsetHeight;
    scrollTo(0, Math.max(0, y));   // a jump, not a glide: tabs are switched often
  }
  document.addEventListener('viewshown', e => {
    if (e.detail.view !== 'why') return;
    select(e.detail.sub);
    if (sub === 'tsd' && !e.detail.subOnly) requestAnimationFrame(() => toChart());
  });
  document.querySelectorAll('.watch[data-moment]').forEach(b => b.addEventListener('click', () => window.RUStory.watch(b.dataset.moment)));
  let rz;
  addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(draw, 120); });

  /* ---------------------------------------------------------------- data, loaded on first use */
  let loading = null;
  function withData(fn) {
    if (window.ANALYSIS) return fn(window.ANALYSIS);
    const cap = sub === 'tsd' ? $('tsdCap') : $('hwCap');
    cap.textContent = 'Loading the real-bus data…';
    loading = loading || new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = 'data/analysis_data.js?v=20261216a'; s.onload = res; s.onerror = rej;
      document.head.appendChild(s);
    });
    loading.then(() => draw(), () => { cap.textContent = 'The real-bus comparison is not built yet. Run engine/analysis/validate_sim.py, then rebuild the site.'; });
  }

  /* ---------------------------------------------------------------- headway variation */
  const MEASURES = [
    { k: 'headwayCV', label: 'How uneven', axis: 'gap spread (0 = perfectly even)', fmt: v => v.toFixed(2) },
    { k: 'bunchShare', label: 'Bunched', axis: 'share of gaps under half the usual gap', fmt: v => Math.round(v * 100) + '%' },
    { k: 'headwayMedian', label: 'Usual gap', axis: 'median minutes between buses', fmt: v => v.toFixed(1) + ' min' },
    { k: 'loopMedian', label: 'Time round the loop', axis: 'median minutes for one bus to come back', fmt: v => Math.round(v) + ' min' },
  ];
  let hwMeasure = 'headwayCV', hwRoute = 'LX';
  const segBtns = (host, items, cur, onPick) => {
    host.innerHTML = '';
    for (const it of items) {
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = it.label; b.setAttribute('aria-pressed', String(it.k === cur));
      b.addEventListener('click', () => onPick(it.k));
      host.appendChild(b);
    }
  };

  function drawHeadway(A) {
    const m = MEASURES.find(x => x.k === hwMeasure);
    segBtns($('hwMeasure'), MEASURES, hwMeasure, k => { hwMeasure = k; drawHeadway(A); });
    const routes = Object.keys(A.headway).sort();
    const days = Object.keys(A.days).sort();
    // on a phone the three legend keys don't fit on one line: stack them
    const narrow = $('chartHw').parentElement.clientWidth < 560;
    const rowH = 36, top = narrow ? 82 : 34, { el, W, h } = box('chartHw', top + routes.length * rowH + 30);
    const L = 64, Rp = 24;
    let lo = Infinity, hi = -Infinity;
    for (const r of routes) {
      const H = A.headway[r], s = H.sim[hwMeasure];
      if (s) { lo = Math.min(lo, s[0]); hi = Math.max(hi, s[2]); }
      for (const d of days) { const v = H.real[d] && H.real[d][hwMeasure]; if (v != null) { lo = Math.min(lo, v); hi = Math.max(hi, v); } }
    }
    const pad = (hi - lo) * 0.08 || 1; lo = Math.max(0, lo - pad); hi += pad;
    const X = v => L + (v - lo) / (hi - lo) * (W - L - Rp);
    // legend
    const lg = svg('g', { class: 'legend-row' }, el);
    const lx = narrow ? 0 : L, k2 = narrow ? [lx + 13, 36] : [L + 262, 12], k3 = narrow ? [lx + 13, 60] : [L + 392, 12];
    svg('rect', { x: lx, y: 6, width: 26, height: 12, rx: 6, class: 'hw-band' }, lg); text(lg, lx + 32, 17, 'simulated, 20 runs (middle 90%)');
    svg('circle', { cx: k2[0], cy: k2[1], r: 5.5, class: 'hw-mw' }, lg); text(lg, narrow ? lx + 32 : L + 272, k2[1] + 5, 'real Mon or Wed');
    svg('circle', { cx: k3[0], cy: k3[1], r: 5, class: 'hw-tt' }, lg); text(lg, narrow ? lx + 32 : L + 402, k3[1] + 5, 'real Tue or Thu');
    // grid
    const step = (() => { const span = hi - lo, m0 = Math.pow(10, Math.floor(Math.log10(span / 4))); return [1, 2, 5, 10].map(s => s * m0).find(s => span / s <= 6); })();
    const base = top + routes.length * rowH;
    for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) {
      svg('line', { x1: X(v), x2: X(v), y1: top - 4, y2: base, class: 'grid-l' }, el);
      text(el, X(v), base + 18, m.fmt(v), { 'text-anchor': 'middle' });
    }
    text(el, W - Rp, base + 34, m.axis, { 'text-anchor': 'end', class: 'axis-t' });
    const tip = $('hwTip');
    let inside = 0, counted = 0;
    routes.forEach((r, i) => {
      const H = A.headway[r], s = H.sim[hwMeasure], y = top + i * rowH + rowH / 2;
      const g = svg('g', { class: 'hw-row' + (r === hwRoute ? ' on' : ''), tabindex: 0, role: 'button', 'aria-label': `Route ${r}: show by hour` }, el);
      svg('rect', { x: 0, y: y - rowH / 2, width: W, height: rowH, class: 'hw-hit' }, g);
      text(g, 0, y + 5, r, { class: 'hw-route' });
      if (s) {
        svg('rect', { x: X(s[0]), y: y - 7, width: Math.max(4, X(s[2]) - X(s[0])), height: 14, rx: 7, class: 'hw-band' }, g);
        svg('line', { x1: X(s[1]), x2: X(s[1]), y1: y - 9, y2: y + 9, class: 'hw-med' }, g);
      }
      for (const d of days) {
        const v = H.real[d] && H.real[d][hwMeasure];
        if (v == null) continue;
        svg('circle', { cx: X(v), cy: y, r: A.days[d] === 'Mon/Wed' ? 5.5 : 5, class: A.days[d] === 'Mon/Wed' ? 'hw-mw' : 'hw-tt' }, g);
        if (d === A.simDate && s) { counted++; if (v >= s[0] && v <= s[2]) inside++; }
      }
      const show = () => {
        tip.innerHTML = `<b>Route ${r}</b><br>simulated ${s ? m.fmt(s[0]) + '–' + m.fmt(s[2]) : 'n/a'}` +
          days.map(d => H.real[d] && H.real[d][hwMeasure] != null ? `<br>${dayLabel(d)}: ${m.fmt(H.real[d][hwMeasure])}` : '').join('');
        tip.hidden = false;
        tip.style.left = Math.min(W - tip.offsetWidth, Math.max(0, X(s ? s[2] : lo) + 12)) + 'px'; tip.style.top = (y - tip.offsetHeight / 2) + 'px';
      };
      g.addEventListener('pointerenter', show); g.addEventListener('focus', show);
      g.addEventListener('pointerleave', () => { tip.hidden = true; }); g.addEventListener('blur', () => { tip.hidden = true; });
      const pick = () => { hwRoute = r; drawHeadway(A); };
      g.addEventListener('click', pick);
      g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } });
    });
    $('hwCap').textContent = `Midday (10 am to 4 pm) at each route's busiest stop. Click a route to see it hour by hour.`;
    $('hwText').innerHTML = `A timetable promises a bus every few minutes, but riders feel the gaps they actually get. When gaps are uneven, ` +
      `some students wait far longer than the timetable says, and students who planned around one bus miss their class. Each row compares the simulation with the real ` +
      `buses, logged every 30 seconds from the TripShot feed. On ${dayLabel(A.simDate)}, the day the simulation copies, ` +
      `<b>${inside} of ${counted}</b> routes fall inside the simulated range for this measure.`;
    drawHourly(A);
  }

  function drawHourly(A) {
    const routes = Object.keys(A.headway).sort();
    const host = $('hwRoutes'); host.innerHTML = '';
    for (const r of routes) {
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = r; b.setAttribute('aria-pressed', String(r === hwRoute));
      b.addEventListener('click', () => { hwRoute = r; drawHeadway(A); });
      host.appendChild(b);
    }
    const H = A.headway[hwRoute], [h0, h1] = A.hourly, n = h1 - h0;
    const { el, W, h } = box('chartHwHour', 240);
    const L = 44, Rp = 16, T = 14, Bm = 30;
    const vals = [];
    H.simHourly.forEach(x => { if (x) vals.push(x[2]); });
    for (const d in H.real) (H.real[d].hourlyCV || []).forEach(v => { if (v != null) vals.push(v); });
    const hi = Math.max(0.5, ...vals) * 1.08;
    const X = i => L + (i + 0.5) / n * (W - L - Rp), Y = v => h - Bm - v / hi * (h - Bm - T);
    for (let v = 0; v <= hi; v += hi > 1.6 ? 0.5 : 0.25) {
      svg('line', { x1: L, x2: W - Rp, y1: Y(v), y2: Y(v), class: v === 0 ? 'base-l' : 'grid-l' }, el);
      text(el, L - 8, Y(v) + 5, v.toFixed(2), { 'text-anchor': 'end' });
    }
    for (let i = 0; i < n; i += 2) text(el, X(i), h - 8, hourLabel(h0 + i), { 'text-anchor': 'middle' });
    // simulated band and median
    let top = '', bot = '', med = '';
    H.simHourly.forEach((x, i) => { if (!x) return; top += `${top ? 'L' : 'M'}${X(i)},${Y(x[2])}`; bot = `L${X(i)},${Y(x[0])}` + bot; med += `${med ? 'L' : 'M'}${X(i)},${Y(x[1])}`; });
    if (top) { svg('path', { d: top + bot + 'Z', class: 'hw-band' }, el); svg('path', { d: med, class: 'hw-medl' }, el); }
    const days = Object.keys(H.real).sort();
    for (const d of days) {
      const xs = H.real[d].hourlyCV || [];
      let p = '', down = false;
      xs.forEach((v, i) => { if (v == null) { down = false; return; } p += `${down ? 'L' : 'M'}${X(i)},${Y(v)}`; down = true; });
      if (p) svg('path', { d: p, class: A.days[d] === 'Mon/Wed' ? 'hw-mwl' : 'hw-ttl' }, el);
    }
    const tip = $('hwHourTip');
    svg('rect', { x: L, y: T, width: W - L - Rp, height: h - Bm - T, fill: 'transparent' }, el).addEventListener('pointermove', e => {
      const b = el.getBoundingClientRect(), i = Math.max(0, Math.min(n - 1, Math.floor((e.clientX - b.left - L) / (W - L - Rp) * n)));
      const s = H.simHourly[i];
      tip.innerHTML = `<b>${hourLabel(h0 + i)}–${hourLabel(h0 + i + 1)}, route ${hwRoute}</b>` + (s ? `<br>simulated ${s[0].toFixed(2)}–${s[2].toFixed(2)}` : '') +
        days.map(d => H.real[d].hourlyCV && H.real[d].hourlyCV[i] != null ? `<br>${dayLabel(d)}: ${H.real[d].hourlyCV[i].toFixed(2)}` : '').join('');
      tip.hidden = false;
      tip.style.left = Math.min(W - tip.offsetWidth, X(i) + 12) + 'px'; tip.style.top = '10px';
    });
    el.addEventListener('pointerleave', () => { tip.hidden = true; });
    $('hwHourCap').innerHTML = `Route ${hwRoute}, gap spread hour by hour at its busiest stop. ` +
      `Band: simulated, middle 90% of 20 runs. Solid lines: real Mon and Wed; thin blue: real Tue and Thu.`;
  }

  /* ---------------------------------------------------------------- time-distance */
  const WINDOWS = [{ k: '7', label: '7–10 am', a: 7, b: 10 }, { k: '10', label: '10 am–1 pm', a: 10, b: 13 }, { k: '13', label: '1–4 pm', a: 13, b: 16 },
    { k: '16', label: '4–7 pm', a: 16, b: 19 }, { k: '19', label: '7–11 pm', a: 19, b: 23 }, { k: 'all', label: 'All day', a: 6, b: 24 }];
  let tsdRoute = 'LX', tsdWin = '10', tsdBus = 0;
  $('tsdBus').addEventListener('input', e => { tsdBus = +e.target.value; withData(drawTsd); });

  function drawTsd(A) {
    const routes = Object.keys(A.tsd).sort();
    const host = $('tsdRoutes'); host.innerHTML = '';
    for (const r of routes) {
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = r; b.setAttribute('aria-pressed', String(r === tsdRoute));
      b.addEventListener('click', () => { tsdRoute = r; tsdBus = 0; withData(drawTsd); });
      host.appendChild(b);
    }
    segBtns($('tsdWindow'), WINDOWS, tsdWin, k => { tsdWin = k; withData(drawTsd); });
    const D = A.tsd[tsdRoute], win = WINDOWS.find(w => w.k === tsdWin);
    const nBus = Math.max(D.realBuses, D.simBuses);
    const slider = $('tsdBus');
    slider.max = nBus; if (tsdBus > nBus) tsdBus = 0; slider.value = tsdBus;
    slider.setAttribute('aria-valuetext', tsdBus ? `bus ${tsdBus}` : 'all buses');
    $('tsdBusOut').textContent = tsdBus ? `bus ${tsdBus} of ${nBus}` : 'all buses';

    const stops = D.stops, ns = stops.length - 1;
    const panelH = Math.max(200, Math.min(320, 34 * ns + 60)), gap = 46, L = Math.min(190, 40 + 7.2 * Math.max(...stops.map(s => Math.min(26, s.length)))), Rp = 16;
    const { el, W, h } = box('chartTsd', 26 + 2 * panelH + gap + 26);
    const t0 = win.a * 3600, t1 = win.b * 3600;
    const X = t => L + (t - t0) / (t1 - t0) * (W - L - Rp);
    const panels = [{ key: 'real', title: `Real buses, ${dayLabel(A.simDate)}`, y0: 26 }, { key: 'sim', title: 'Simulated, the same Wednesday', y0: 26 + panelH + gap }];
    const clipId = 'tsdclip';
    const defs = svg('defs', {}, el);
    panels.forEach((p, pi) => {
      const top = p.y0 + 8, bot = p.y0 + panelH - 22;
      const Y = y => bot - y / ns * (bot - top);
      text(el, 0, p.y0 - 6, p.title, { class: 'tsd-title' });
      stops.forEach((s, j) => {
        svg('line', { x1: L, x2: W - Rp, y1: Y(j), y2: Y(j), class: 'grid-l' }, el);
        text(el, L - 8, Y(j) + 5, s.length > 26 ? s.slice(0, 25) + '…' : s, { 'text-anchor': 'end', class: 'tsd-stop' });
      });
      const hstep = (win.b - win.a) > 6 ? 2 : 1;
      for (let hh = win.a; hh <= win.b; hh += hstep) {
        svg('line', { x1: X(hh * 3600), x2: X(hh * 3600), y1: top, y2: bot, class: 'grid-l' }, el);
        text(el, X(hh * 3600), bot + 18, hourLabel(hh % 24 === 0 ? 24 : hh).replace(/^12 am$/, 'midnight'), { 'text-anchor': hh === win.a ? 'start' : hh === win.b ? 'end' : 'middle' });
      }
      const cp = svg('clipPath', { id: clipId + pi }, defs);
      svg('rect', { x: L, y: top - 4, width: W - L - Rp, height: bot - top + 8 }, cp);
      const g = svg('g', { 'clip-path': `url(#${clipId + pi})` }, el);
      const sel = tsdBus - 1, lines = D[p.key];
      let selPaths = [];
      for (const ln of lines) {
        let d = '', prevIn = false;
        for (let i = 1; i < ln.length; i += 2) {
          const t = ln[i] * 6, nxt = ln[i + 2] !== undefined ? ln[i + 2] * 6 : t, prv = i > 1 ? ln[i - 2] * 6 : t;
          if (nxt < t0 || prv > t1) { prevIn = false; continue; }
          d += `${prevIn ? 'L' : 'M'}${X(t).toFixed(1)},${Y(ln[i + 1] / 100).toFixed(1)}`;
          prevIn = true;
        }
        if (!d) continue;
        if (ln[0] === sel) selPaths.push(d);
        else svg('path', { d, class: sel >= 0 ? 'tsd-l dim' : 'tsd-l' }, g);
      }
      for (const d of selPaths) svg('path', { d, class: 'tsd-l sel' }, g);
      if (sel >= 0 && !selPaths.length) text(el, W - Rp, p.y0 - 6, (p.key === 'real' ? D.realBuses : D.simBuses) < tsdBus ? 'this route used fewer buses' : 'not on the road in these hours', { 'text-anchor': 'end', class: 'tsd-note' });
    });
    $('tsdCap').textContent = `Each line is one bus on one trip round route ${tsdRoute}: up is further along the route, across is time. ` +
      `${D.realBuses} different real buses ran ${D.real.length} trips that day; the timetable splits ${D.sim.length} simulated trips into ${D.simBuses} blocks. ` +
      `A block is a piece of a day's work, not a bus (one bus can run several), so compare the most buses on the road at once, which matches the real buses route by route.`;
    if (scrollAgain) { scrollAgain = false; requestAnimationFrame(() => toChart(false)); }
    $('tsdText').textContent = 'Each line is one bus. Lines bunched together are buses running in a pack; a flat stretch is a bus waiting at a stop.';
  }

  /* ---------------------------------------------------------------- How I built it: still the illustration when motion is reduced */
  const art = $('builtArt');
  if (art && reduceMotion && art.pauseAnimations) art.pauseAnimations();
})();

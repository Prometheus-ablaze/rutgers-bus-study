/* "Finals week" tab: the simulated exam day (data/finals_data.js, from make_finals.js) and the comparison of real
   bus positions with the simulation and the timetable (data/compare_data.js, from engine/analysis/compare_rt.py). */
(function () {
  'use strict';
  const F = window.FINALS, K = window.COMPARE, S = window.SCHED;
  const $ = id => document.getElementById(id);
  const NS = 'http://www.w3.org/2000/svg';
  const fmt = n => Math.round(n).toLocaleString('en-US');
  const pct = x => (100 * x).toFixed(1) + '%';
  const C = { ink: '#172033', ink2: '#4a5568', ink3: '#7a8699', rule: '#d5dbe3', blue: '#257de0', deep: '#0e3d7e', light: '#b6d5f8', late: '#e8590c', lateText: '#b43f00' };
  const ROUTE_NAMES = { REXB: 'REX B', REXL: 'REX L' };
  const rn = r => ROUTE_NAMES[r] || r;
  const clock = sec => { const m = Math.round(sec / 60), h = Math.floor(m / 60) % 24, mm = m % 60; return ((h + 11) % 12 + 1) + ':' + String(mm).padStart(2, '0') + (h < 12 ? ' am' : ' pm'); };
  const hourLabel = h => { const hh = h % 24; return ((hh + 11) % 12 + 1) + (hh < 12 ? 'am' : 'pm'); };
  const dayName = iso => new Date(iso + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  function svg(tag, attrs, parent) {
    const el = document.createElementNS(NS, tag);
    for (const k in attrs) {
      if (tag === 'text' && (k === 'fill' || k === 'font-size' || k === 'font-weight')) el.style.setProperty(k, k === 'font-size' ? attrs[k] + 'px' : attrs[k]);
      else el.setAttribute(k, attrs[k]);
    }
    if (parent) parent.appendChild(el);
    return el;
  }
  function box(id, h) {
    const el = $(id), w = Math.max(280, el.parentNode.clientWidth);
    el.innerHTML = ''; el.setAttribute('viewBox', `0 0 ${w} ${h}`); el.setAttribute('height', h);
    return { el, w, h };
  }
  function tipAt(tip, host, evt, html) {
    tip.innerHTML = html; tip.hidden = false;
    const r = host.getBoundingClientRect(), tw = tip.offsetWidth;
    let x = evt.clientX - r.left + 14; if (x + tw > r.width) x = evt.clientX - r.left - tw - 14;
    tip.style.left = Math.max(0, x) + 'px'; tip.style.top = (evt.clientY - r.top - 40) + 'px';
  }
  const fin = F.finals, reg = F.regular, ex = F.buildStats.exams;
  /* Ranges over many simulated days (F.batch, from engine/analysis/run_batch.js): mid = median day, lo/hi = middle 90%.
     Counts round to 2 significant figures and shares to whole percents: the model can't tell finer apart. */
  const FB = F.batch && F.batch.finals, RB = F.batch && F.batch.regular, nSeeds = FB ? FB.seeds : 1;
  const sig2 = n => { const a = Math.abs(n); if (a < 100) return Math.round(n); const p = 10 ** (Math.floor(Math.log10(a)) - 1); return Math.round(n / p) * p; };
  const approx = n => sig2(n).toLocaleString('en-US');
  const pct0 = x => Math.round(100 * x) + '%';
  const mid = (b, k, v) => (b && b[k] ? b[k].mid : v);
  const rng = (b, k, f) => { if (!b || !b[k]) return ''; const lo = f(b[k].lo), hi = f(b[k].hi); return lo === hi ? '' : `${lo}–${hi}`; };

  /* ---------------------------------------------------------------- head */
  function head() {
    $('finLede').textContent = `Exams run from Tuesday 15 to Tuesday 22 December. The bus timetable published for those days is the ordinary weekday one; ` +
      `what changes is who travels, and when. This tab simulates the busiest exam day, ${dayName(F.date)}, on the same engine and students as the class day, ` +
      `then lines both simulations up against the real bus positions the logger is collecting.`;
    const k = [
      [fmt(ex.students_with_exam), 'students with an exam on 15 Dec'],
      [approx(mid(FB, 'classes.tripsToClass', fin.classes.tripsToClass)), 'trips to an exam (97% attend)'],
      [pct0(mid(FB, 'classes.lateShare', fin.classes.lateShare)), `arrive late (class day: ${pct0(mid(RB, 'classes.lateShare', reg.classes.lateShare))})`, rng(FB, 'classes.lateShare', x => Math.round(100 * x)) && rng(FB, 'classes.lateShare', x => Math.round(100 * x)) + '%'],
      [approx(mid(FB, 'riders.boardings', fin.riders.boardings)), `bus boardings (class day: ${approx(mid(RB, 'riders.boardings', reg.riders.boardings))})`, rng(FB, 'riders.boardings', approx)],
      [approx(mid(FB, 'riders.passups', fin.riders.passups)), `left behind by a full bus (class day: ${approx(mid(RB, 'riders.passups', reg.riders.passups))})`, rng(FB, 'riders.passups', approx)],
    ];
    $('finKpis').innerHTML = k.map(([v, t, r]) => `<div><dt>${t}${r ? `; ${nSeeds} simulated days: ${r}` : ''}</dt><dd>${v}</dd></div>`).join('');
  }

  /* ---------------------------------------------------------------- class bells vs exam bells */
  function drawBells() {
    const k0 = 2 * 6, k1 = 19 * 6;                   // 7 am to midnight (bins start at 5 am)
    const rows = [['Class day, Wed 9 Dec', F.starts10.regular, C.ink2], ['Exam day, Tue 15 Dec', F.starts10.finals, C.blue]];
    const rowH = 120, gap = 34, left = 44, right = 10;
    const { el, w } = box('finBells', rows.length * (rowH + gap) + 24);
    const bw = (w - left - right) / (k1 - k0);
    const max = Math.max(...rows.flatMap(r => r[1].slice(k0, k1)));
    rows.forEach(([name, a, col], ri) => {
      const y0 = ri * (rowH + gap) + 20;
      svg('text', { x: left, y: y0 - 6, fill: C.ink, 'font-weight': 600 }, el).textContent = name;
      svg('line', { x1: left, x2: w - right, y1: y0 + rowH, y2: y0 + rowH, stroke: C.rule }, el);
      svg('text', { x: left - 6, y: y0 + 12, 'text-anchor': 'end', fill: C.ink3, 'font-size': 13 }, el).textContent = (max / 1000).toFixed(0) + 'k';
      for (let k = k0; k < k1; k++) {
        const v = a[k]; if (!v) continue;
        const hgt = rowH * v / max;
        const r = svg('rect', { x: left + (k - k0) * bw + 0.5, y: y0 + rowH - hgt, width: Math.max(1, bw - 1), height: hgt, rx: Math.min(2, bw / 3), fill: col }, el);
        const t = (5 * 60 + k * 10) * 60;
        r.addEventListener('pointermove', e => tipAt($('finBellsTip'), el.parentNode, e, `<b>${name}</b><br>${clock(t)}–${clock(t + 600)}: ${fmt(v)} students due`));
        r.addEventListener('pointerleave', () => { $('finBellsTip').hidden = true; });
      }
    });
    const yb = rows.length * (rowH + gap) + 2;
    for (let h = 8; h < 24; h += 2) svg('text', { x: left + ((h - 5) * 6 - k0) * bw, y: yb + 14, 'text-anchor': 'middle', fill: C.ink3, 'font-size': 13 }, el).textContent = hourLabel(h);
    // text: top exam slots
    const a = F.starts10.finals, slots = a.map((v, k) => [v, (5 * 60 + k * 10) * 60]).sort((x, y) => y[0] - x[0]).slice(0, 4).sort((x, y) => x[1] - y[1]);
    const tot = a.reduce((s, x) => s + x, 0), regTot = F.starts10.regular.reduce((s, x) => s + x, 0);
    $('finBellsText').textContent = `On a class day students are due somewhere ${fmt(regTot)} times, at 7 bell times. On the exam day it is ${fmt(tot)} times, ` +
      `almost all at 4 exam starts: ${slots.map(x => clock(x[1])).join(', ')}. Exams last 3 hours, so the waves are further apart, ` +
      `so each wave has longer to clear. ${fmt(ex.conflict_moved)} exams that clashed with another exam the same student had were treated as moved to a make-up time.`;
  }

  /* ---------------------------------------------------------------- simulated day */
  function drawHours() {
    const { el, w } = box('finHours', 230);
    const left = 40, right = 70, top = 14, bot = 196;
    const hrs = []; for (let h = 6; h <= 23; h++) hrs.push(h);
    const val = (d, h) => ((d.boardingsByHour || []).find(x => x.hour === h) || {}).boardings || 0;
    const max = Math.max(...hrs.map(h => Math.max(val(reg, h), val(fin, h))));
    const X = h => left + (w - left - right) * (h - 6) / 17, Y = v => bot - (bot - top) * v / max;
    for (const v of [0, max / 2, max]) {
      svg('line', { x1: left, x2: w - right, y1: Y(v), y2: Y(v), stroke: C.rule }, el);
      svg('text', { x: left - 6, y: Y(v) + 5, 'text-anchor': 'end', fill: C.ink3, 'font-size': 13 }, el).textContent = v >= 1000 ? (v / 1000).toFixed(1) + 'k' : Math.round(v);
    }
    for (const [d, col, name] of [[reg, C.ink3, 'class day'], [fin, C.blue, 'exam day']]) {
      svg('path', { d: hrs.map((h, i) => (i ? 'L' : 'M') + X(h).toFixed(1) + ',' + Y(val(d, h)).toFixed(1)).join(''), fill: 'none', stroke: col, 'stroke-width': 2.5, 'stroke-linejoin': 'round' }, el);
      const lv = val(d, 23);
      svg('text', { x: X(23) + 6, y: Y(lv) + 5, fill: col === C.ink3 ? C.ink2 : C.deep, 'font-weight': 600, 'font-size': 14 }, el).textContent = name;
    }
    for (let h = 8; h <= 22; h += 2) svg('text', { x: X(h), y: bot + 20, 'text-anchor': 'middle', fill: C.ink3, 'font-size': 13 }, el).textContent = hourLabel(h);
    const hit = svg('rect', { x: left, y: top, width: w - left - right, height: bot - top, fill: 'transparent' }, el);
    hit.addEventListener('pointermove', e => {
      const r = el.getBoundingClientRect(), sx = (e.clientX - r.left) * (w / r.width);
      const h = Math.max(6, Math.min(23, Math.round(6 + 17 * (sx - left) / (w - left - right))));
      tipAt($('finHoursTip'), el.parentNode, e, `<b>${hourLabel(h)}–${hourLabel(h + 1)}</b><br>Exam day ${fmt(val(fin, h))}<br>Class day ${fmt(val(reg, h))}`);
    });
    hit.addEventListener('pointerleave', () => { $('finHoursTip').hidden = true; });
  }
  function dayText() {
    const seg = fin.classes.bySegment || {}, home = seg['from home'];
    const homeShare = mid(FB, 'classes.byKind.fromHome.lateShare', home && home.lateShare);
    $('finDayText').textContent = `With fewer than half the trips of a class day, the buses are much less crowded: about ${approx(mid(FB, 'riders.passups', fin.riders.passups))} times a student was left behind by a full bus, ` +
      `against about ${approx(mid(RB, 'riders.passups', reg.riders.passups))}. Still, about ${pct0(mid(FB, 'classes.lateShare', fin.classes.lateShare))} of exam trips arrive after the start` +
      (FB ? ` (${rng(FB, 'classes.lateShare', x => Math.round(100 * x))}% across ${nSeeds} simulated days)` : '') + '. ' +
      (homeShare != null ? `Nearly all exam trips start from home, and ${pct0(homeShare)} of those are late, although students aim to be 10 minutes early on average: they time their walk to one scheduled bus and do not learn from earlier days. ` : '') +
      `Real students probably leave earlier for a final, so treat this as an upper bound until the real data is in.`;
    // each cell: the median simulated day, and under it the middle 90% of days
    const one = v => v.toFixed(0);
    const rows = [
      ['Trips to a class or exam', 'classes.tripsToClass', reg.classes.tripsToClass, fin.classes.tripsToClass, approx],
      ['Arrive late', 'classes.lateShare', reg.classes.lateShare, fin.classes.lateShare, pct0],
      ['…of trips from home', 'classes.byKind.fromHome.lateShare', null, null, pct0],
      ['…of trips between classes', 'classes.byKind.betweenClasses.lateShare', null, null, pct0],
      ['Minutes late, if late', 'classes.meanLatenessMin', reg.classes.meanLatenessMin, fin.classes.meanLatenessMin, one],
      ['Bus boardings', 'riders.boardings', reg.riders.boardings, fin.riders.boardings, approx],
      ['Average wait at a stop (min)', 'riders.meanWaitMin', reg.riders.meanWaitMin, fin.riders.meanWaitMin, one],
      ['Left behind by a full bus', 'riders.passups', reg.riders.passups, fin.riders.passups, approx],
      ['Gave up and walked', 'riders.abandonedToWalk', reg.riders.abandonedToWalk, fin.riders.abandonedToWalk, approx],
      ['Buses on time at timepoints', 'service.otpOnTime', reg.service.otpAtTimepoints.onTime, fin.service.otpAtTimepoints.onTime, pct0],
      ['Bus-hours', 'service.vehicleHours', reg.service.vehicleHours, fin.service.vehicleHours, fmt],
    ].filter(r => r[2] != null || (FB && FB[r[1]]));
    const cell = (b, k, v, f) => { const m = mid(b, k, v); if (m == null) return ''; const r = rng(b, k, f); return `${f(m)}${r ? `<span class="range">${r}</span>` : ''}`; };
    $('finTable').innerHTML = `<thead><tr><th class="txt">Simulated${FB ? `: median of ${nSeeds} days, middle 90% below` : ''}</th><th>Class day, ${dayName(F.regularDate)}</th><th>Exam day, ${dayName(F.date)}</th></tr></thead><tbody>` +
      rows.map(([n, k, a, b, f]) => `<tr><td class="txt">${n}</td><td>${cell(RB, k, a, f)}</td><td><b>${cell(FB, k, b, f)}</b></td></tr>`).join('') + '</tbody>';
  }

  /* ---------------------------------------------------------------- real vs simulated */
  const usable = K.days.filter(d => d.actual);
  let sel = null;
  function pickDefault() {
    const pref = usable.filter(d => d.kind !== 'weekend');
    sel = (pref[pref.length - 1] || usable[usable.length - 1] || K.days[K.days.length - 1] || null);
  }
  function dayPicker() {
    $('finDayPick').innerHTML = K.days.map(d => `<button type="button" data-d="${d.date}" aria-pressed="${sel && d.date === sel.date}" title="${d.kind}">${dayName(d.date)}</button>`).join('');
    $('finDayPick').onclick = e => {
      const b = e.target.closest('button'); if (!b) return;
      sel = K.days.find(d => d.date === b.dataset.d);
      $('finDayPick').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
      drawReal();
    };
  }
  // timetable measures: the logged day's own timetable on a weekday, else the simulated day's
  function ttFor(r) {
    const own = sel && sel.kind !== 'weekend' && sel.timetable.routes[r];
    const sim = simFor(sel);
    return own || (sim && sim.timetable && sim.timetable.routes[r]) || null;
  }
  function simFor(d) { return K.sim[(d && d.compareTo) || 'regular'] || null; }
  function drawReal() {
    const weekdays = K.days.filter(d => d.kind === 'weekday' && d.actual).length, examDays = K.days.filter(d => d.kind === 'finals' && d.actual).length;
    $('finRealText').textContent = `The logger saves every bus's position about every 30 seconds. From those, the comparison finds each time a bus reached a stop, ` +
      `then measures the real buses, the simulated buses and the timetable the same way: how evenly buses are spaced, how long a round trip takes, and how many are on the road. ` +
      `Class weekdays (7–10 Dec) are compared with the class-day simulation; exam days (15–22 Dec) with the exam-day simulation.`;
    const sim = simFor(sel), kind = sel ? sel.kind : null;
    const kindTxt = { weekday: 'a weekday without exams, compared with the class-day simulation', finals: 'an exam day, compared with the exam-day simulation', weekend: 'a weekend: weekend routes only, so there is nothing to compare yet', reading: 'a reading day (no classes, no exams), so there is no simulation to compare it with' };
    $('finStatus').innerHTML = `Logged so far: <b>${K.days.length}</b> day${K.days.length === 1 ? '' : 's'} (${weekdays} class weekday${weekdays === 1 ? '' : 's'}, ${examDays} exam day${examDays === 1 ? '' : 's'}). ` +
      (sel ? `Showing <b>${dayName(sel.date)}</b>: ${kindTxt[kind] || kind}. ${fmt(sel.snapshots)} snapshots, ${sel.vehicles} buses, ${fmt(sel.events)} stop arrivals on the 10 weekday routes.` : '') +
      (!weekdays && !examDays ? ` <span class="pending">Real weekday data starts Monday 7 December; exam days start Tuesday 15 December.</span>` : '');
    drawSpread(sim);
    drawRoad(sim);
    drawAdh();
    drawCmpTable(sim);
  }
  function drawSpread(sim) {
    const routes = K.routes.filter(r => (sim && sim.routes[r]) || (sel && sel.actual && sel.actual.routes[r]));
    const rowH = 30, left = 60, right = 20, top = 34;
    const { el, w } = box('finSpread', top + rowH * routes.length + 30);
    const X = v => left + (w - left - right) * Math.min(1.3, v) / 1.3;
    // legend
    const leg = [['timetable', 'ring'], ['simulated', 'blue'], ['real', 'ink']];
    leg.forEach(([t, k], i) => {
      const x = left + i * 120;
      mark(el, k, x + 6, 14);
      svg('text', { x: x + 18, y: 19, fill: C.ink2, 'font-size': 14 }, el).textContent = t + (k === 'ink' && !(sel && sel.actual && sel.kind !== 'weekend') ? ' (waiting for data)' : '');
    });
    for (const v of [0, 0.25, 0.5, 0.75, 1, 1.25]) {
      svg('line', { x1: X(v), x2: X(v), y1: top - 6, y2: top + rowH * routes.length, stroke: C.rule }, el);
      svg('text', { x: X(v), y: top + rowH * routes.length + 18, 'text-anchor': 'middle', fill: C.ink3, 'font-size': 13 }, el).textContent = v;
    }
    routes.forEach((r, i) => {
      const y = top + i * rowH + rowH / 2;
      svg('text', { x: left - 10, y: y + 5, 'text-anchor': 'end', fill: C.ink, 'font-weight': 600 }, el).textContent = rn(r);
      const tt = ttFor(r), sm = sim && sim.routes[r], ac = sel && sel.kind !== 'weekend' && sel.actual && sel.actual.routes[r];
      const vals = [tt && tt.headwayCV, sm && sm.headwayCV, ac && ac.headwayCV].filter(v => v != null);
      if (vals.length > 1) svg('line', { x1: X(Math.min(...vals)), x2: X(Math.max(...vals)), y1: y, y2: y, stroke: C.rule, 'stroke-width': 3 }, el);
      const tip = [`<b>${rn(r)}</b>`];
      if (tt && tt.headwayCV != null) { mark(el, 'ring', X(tt.headwayCV), y); tip.push(`timetable ${tt.headwayCV} (every ${tt.headwayMedian} min)`); }
      if (sm && sm.headwayCV != null) { mark(el, 'blue', X(sm.headwayCV), y); tip.push(`simulated ${sm.headwayCV}`); }
      if (ac && ac.headwayCV != null) { mark(el, 'ink', X(ac.headwayCV), y); tip.push(`real ${ac.headwayCV}`); }
      const hit = svg('rect', { x: left, y: y - rowH / 2, width: w - left - right, height: rowH, fill: 'transparent' }, el);
      hit.addEventListener('pointermove', e => tipAt($('finSpreadTip'), el.parentNode, e, tip.join('<br>')));
      hit.addEventListener('pointerleave', () => { $('finSpreadTip').hidden = true; });
    });
  }
  function mark(el, kind, x, y) {
    if (kind === 'ring') svg('circle', { cx: x, cy: y, r: 6, fill: '#fff', stroke: C.ink3, 'stroke-width': 2 }, el);
    else if (kind === 'blue') svg('circle', { cx: x, cy: y, r: 6.5, fill: C.blue, stroke: '#fff', 'stroke-width': 1.5 }, el);
    else svg('rect', { x: x - 6, y: y - 6, width: 12, height: 12, transform: `rotate(45 ${x} ${y})`, fill: C.ink, stroke: '#fff', 'stroke-width': 1.5 }, el);
  }
  function drawRoad(sim) {
    const { el, w } = box('finRoad', 210);
    const left = 36, right = 90, top = 10, bot = 180, k0 = 6, k1 = 20 * 6;   // 6 am to 1 am
    const series = [['timetable', S.onRoad10, C.ink3, '4 3'], ['simulated', sim && sim.onRoad10, C.blue, ''],
      ['real', sel && sel.kind !== 'weekend' && sel.actual && sel.actual.onRoad10, C.ink, '']].filter(s => s[1]);
    const max = Math.max(10, ...series.flatMap(s => s[1].slice(k0, k1)));
    const X = k => left + (w - left - right) * (k - k0) / (k1 - k0), Y = v => bot - (bot - top) * v / max;
    for (const v of [0, Math.round(max / 2), max]) {
      svg('line', { x1: left, x2: w - right, y1: Y(v), y2: Y(v), stroke: C.rule }, el);
      svg('text', { x: left - 6, y: Y(v) + 5, 'text-anchor': 'end', fill: C.ink3, 'font-size': 13 }, el).textContent = v;
    }
    const used = [];
    series.forEach(([name, a, col, dash]) => {
      svg('path', { d: a.slice(k0, k1).map((v, i) => (i ? 'L' : 'M') + X(k0 + i).toFixed(1) + ',' + Y(v).toFixed(1)).join(''), fill: 'none', stroke: col, 'stroke-width': 2.2, 'stroke-dasharray': dash, 'stroke-linejoin': 'round' }, el);
      // label at the line's 2 pm value, nudged apart
      let ly = Y(a[(14 - 5) * 6]) + 5;
      for (const u of used) if (Math.abs(u - ly) < 16) ly = u + 16;
      used.push(ly);
      svg('text', { x: w - right + 6, y: ly, fill: col, 'font-weight': 600, 'font-size': 14 }, el).textContent = name;
    });
    for (let h = 8; h <= 24; h += 2) svg('text', { x: X((h - 5) * 6), y: bot + 20, 'text-anchor': 'middle', fill: C.ink3, 'font-size': 13 }, el).textContent = hourLabel(h);
  }
  function drawAdh() {
    const a = sel && sel.kind !== 'weekend' && sel.adherence;
    $('finAdhFig').hidden = !a;
    if (!a) return;
    const { el, w } = box('finAdh', 190);
    const left = 40, right = 10, top = 24, bot = 150, hist = a.hist, max = Math.max(...hist.map(x => x[1]));
    const bw = (w - left - right) / hist.length;
    hist.forEach(([m, n], i) => {
      const hgt = (bot - top) * n / max;
      svg('rect', { x: left + i * bw + 1, y: bot - hgt, width: bw - 2, height: hgt, rx: 2, fill: m > 5 ? C.late : m < -1 ? C.ink3 : C.blue }, el);
      if (m % 5 === 0) svg('text', { x: left + i * bw + bw / 2, y: bot + 18, 'text-anchor': 'middle', fill: C.ink3, 'font-size': 13 }, el).textContent = (m > 0 ? '+' : m < 0 ? '−' : '') + Math.abs(m) + (m === 20 ? '+' : '');
    });
    const t = a.timepoints || a.all;
    svg('text', { x: left, y: 14, fill: C.ink2, 'font-size': 14 }, el).textContent =
      `${pct(a.all.onTime)} within 1 min early to 5 min late · ${pct(a.all.early)} early · ${pct(a.all.late)} late · median ${a.all.medianMin} min` + (a.timepoints ? ` · at timepoints ${pct(t.onTime)} on time (simulated: ${pct((simFor(sel) ? (sel.compareTo === 'finals' ? fin : reg) : reg).service.otpAtTimepoints.onTime)})` : '');
  }
  function drawCmpTable(sim) {
    const ac = sel && sel.kind !== 'weekend' && sel.actual;
    const loop = Object.fromEntries(S.routes.map(r => [r.route, r.loopMin]));
    const cell = (v, suf) => v == null ? '<span style="color:#7a8699">–</span>' : v + (suf || '');
    const rows = K.routes.map(r => {
      const tt = ttFor(r) || {}, sm = sim && sim.routes[r] || {}, a = ac && ac.routes[r] || {};
      const late = sel && sel.adherence && sel.adherence.byRoute && sel.adherence.byRoute[r];
      return `<tr><td>${rn(r)}</td><td class="txt">${tt.refStop || sm.refStop || ''}</td>
        <td>${cell(tt.headwayMedian)}</td><td>${cell(sm.headwayMedian)}</td><td><b>${cell(a.headwayMedian)}</b></td>
        <td>${cell(sm.headwayCV)}</td><td><b>${cell(a.headwayCV)}</b></td>
        <td>${cell(loop[r])}</td><td>${cell(sm.loopMedian)}</td><td><b>${cell(a.loopMedian)}</b></td>
        <td><b>${cell(ac && late ? late.medianMin : null)}</b></td></tr>`;
    }).join('');
    $('finCmpTable').innerHTML = `<thead><tr><th>Route</th><th class="txt">Measured at</th><th>Every (min), timetable</th><th>simulated</th><th>real</th>
      <th>Spread, simulated</th><th>real</th><th>Round trip (min), timetable</th><th>simulated</th><th>real</th><th>Real: median min late</th></tr></thead><tbody>${rows}</tbody>`;
  }

  /* ---------------------------------------------------------------- method */
  function assumptions() {
    const rows = [
      ['Exam dates and times', 'Each section\'s "finalExam" in the Schedule of Classes (Fall 2026)', 1],
      ['Exam room', 'The building of the section\'s first class meeting. Exam rooms are not published, and big common exams often move', 0],
      ['Clashing exams', `${fmt(ex.conflict_moved)} were moved to a make-up time (the later one is dropped)`, 0],
      ['No dated exam', '"By arrangement", project, or no final: the student has no trip for it', 1],
      ['Attendance', '97% of exams', 0],
      ['Arrival aim', '10 minutes before the exam on average (5 before a class), each student with their own margin', 0],
      ['Other riders', '+10% of trips not going to an exam (library, dining, staff)', 0],
      ['Timetable', `TripShot GTFS for 15 Dec (${F.gtfs}): the regular Tuesday service`, 1],
      ['Everything else', 'As on the class day: homes, walking, bus size, boarding times, driver rules', 1],
    ];
    $('finAssume').innerHTML = '<thead><tr><th class="txt">Part</th><th class="txt">Exam day</th><th></th></tr></thead><tbody>' +
      rows.map(([a, b, s]) => `<tr><td class="txt"><b>${a}</b></td><td class="txt">${b}</td><td><span class="tag ${s ? 'src' : 'asm'}">${s ? 'sourced' : 'assumed'}</span></td></tr>`).join('') + '</tbody>';
  }

  $('finReplay').addEventListener('click', () => {
    location.hash = 'day';
    setTimeout(() => window.RUStory && window.RUStory.replay({ vehicleRoutes: F.replay.vehicleRoutes, stops: F.replay.stops, ev: F.replay.ev, classArrivals5min: F.replay.classArrivals5min }, 'the exam day, 15 Dec (simulated)', 70, 7.5 * 3600), 60);
  });

  function drawAll() { drawBells(); drawHours(); drawReal(); }
  window.RUTabs.onShow('finals', first => {
    if (first) { head(); dayText(); assumptions(); pickDefault(); dayPicker(); }
    drawAll();
  });
  let rz;
  addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { if (window.RUTabs.current() === 'finals') drawAll(); }, 120); });
})();

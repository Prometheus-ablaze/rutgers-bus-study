/* "The schedule" tab: the TripShot timetable and today's classes (data/schedule_data.js, built by make_schedule.js). */
(function () {
  'use strict';
  const S = window.SCHED, B = window.STORY && window.STORY.baseline;
  const $ = id => document.getElementById(id);
  const NS = 'http://www.w3.org/2000/svg';
  const fmt = n => Math.round(n).toLocaleString('en-US');
  const H0 = S.hours[0];
  const clock = sec => {
    const m = Math.round(sec / 60), h = Math.floor(m / 60), mm = m % 60, hh = h % 24;
    return ((hh + 11) % 12 + 1) + ':' + String(mm).padStart(2, '0') + (hh < 12 ? ' am' : ' pm');
  };
  const hourLabel = h => { const hh = h % 24; return ((hh + 11) % 12 + 1) + (hh < 12 ? 'am' : 'pm'); };
  const NAMES = {
    A: 'A', B: 'B', BL: 'BL', C: 'C', EE: 'EE', F: 'F', H: 'H', LX: 'LX', REXB: 'REX B', REXL: 'REX L',
  };
  const ABOUT = {   // from each route's stop list in the GTFS
    A: 'College Ave ⇄ Busch', B: 'Livingston ⇄ Busch', BL: 'Livingston ⇄ Busch, via both commuter lots',
    C: 'Around Busch from Stadium West Lot', EE: 'College Ave ⇄ Cook/Douglass, all stops',
    F: 'Cook/Douglass ⇄ College Ave, fewer stops', H: 'Busch ⇄ College Ave, the other way round from A',
    LX: 'College Ave ⇄ Livingston', REXB: 'Cook/Douglass ⇄ Busch', REXL: 'Cook/Douglass ⇄ Livingston',
  };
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
  function box(id, h) {
    const el = $(id), w = Math.max(280, el.parentNode.clientWidth - (el.parentNode.classList.contains('netfig') ? 16 : 0));
    el.innerHTML = ''; el.setAttribute('viewBox', `0 0 ${w} ${h}`); el.setAttribute('height', h);
    return { el, w, h };
  }
  function tipAt(tip, host, evt, html) {
    tip.innerHTML = html; tip.hidden = false;
    const r = host.getBoundingClientRect(), tw = tip.offsetWidth;
    let x = evt.clientX - r.left + 14; if (x + tw > r.width) x = evt.clientX - r.left - tw - 14;
    tip.style.left = Math.max(0, x) + 'px'; tip.style.top = (evt.clientY - r.top - 40) + 'px';
  }
  const routeByName = Object.fromEntries(S.routes.map(r => [r.route, r]));
  const simR = name => (B && B.routes && B.routes[name]) || null;
  let selected = 'LX';

  /* ---------------------------------------------------------------- KPIs and text */
  function kpis() {
    const trips = S.routes.reduce((a, r) => a + r.trips, 0);
    const peak = Math.max(...S.onRoad10);
    const first = Math.min(...S.routes.map(r => r.first)), last = Math.max(...S.routes.map(r => r.last));
    const items = [
      ['routes', S.routes.length], ['trips in the day', fmt(trips)], ['stops', S.stops.length],
      ['buses on the road at the busiest time', peak], ['first bus', clock(first)], ['last bus back', clock(last)],
    ];
    $('schedKpis').innerHTML = items.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
    const busiest = [...S.stops].sort((a, b) => b.departures - a.departures)[0];
    $('netText').textContent = `The buses link College Avenue, Busch, Livingston and Cook/Douglass, with a stop pair at the SoCam Apartments on route EE. Downtown has no stop of its own; the nearest are on College Ave. ` +
      `${busiest.name} is the busiest stop, with ${fmt(busiest.departures)} departures in the day on ${busiest.routes.length} routes. ` +
      `Pick a route to see its stops and how long it takes to go round.`;
    const lx = routeByName.LX, b = routeByName.B;
    const quiet = [...S.routes].sort((x, y) => y.peakHeadwayMin - x.peakHeadwayMin)[0];
    $('hoursText').textContent = `The busy pairs get the most service: LX (College Ave to Livingston) leaves every ${lx.peakHeadwayMin} minutes ` +
      `in the middle of the day and B (Livingston to Busch) every ${b.peakHeadwayMin}. ${NAMES[quiet.route]} runs every ${quiet.peakHeadwayMin}. ` +
      `Service is steady from about 8 am to 6 pm, then thins out into the evening.`;
    const c = S.classes, total = c.starts10.reduce((a, x) => a + x, 0);
    const top = c.topStartTimes.slice(0, 7), inTop = top.reduce((a, x) => a + x[1], 0);
    const peakIdx = c.starts10.indexOf(Math.max(...c.starts10));
    const peakT = H0 * 3600 + peakIdx * 600;
    const busesThen = S.onRoad10[peakIdx];
    $('bellsText').textContent = `Rutgers classes start at set times. ${Math.round(100 * inTop / total)}% of the ${fmt(total)} classes our students attend today start at one of 7 times, ` +
      `such as ${top.slice(0, 3).map(x => clock(x[0] * 60)).join(', ')}. In the 10 minutes before ${clock(peakT + 600)}, ${fmt(c.starts10[peakIdx])} students have a class starting, while ` +
      `${busesThen} buses are on the road. The bus supply is nearly flat; the demand comes in spikes. These counts are every student; only about a quarter of them ride the bus.`;
    const camp = Object.entries(c.byCampus).sort((a, b) => b[1] - a[1]);
    const hubs = S.meta.stats.hub_campus_counts;
    $('campusText').textContent = `${camp[0][0]} hosts the most student class visits today (${fmt(camp[0][1])}), then ${camp[1][0]} and ${camp[2][0]}. ` +
      `Each simulated student also has a home campus, where most of their week's classes meet: ${fmt(hubs.Busch)} students for Busch, ` +
      `${fmt(hubs['College Ave'])} for College Ave and ${fmt(hubs.Livingston)} for Livingston. Residents are more likely to live there.`;
  }

  /* ---------------------------------------------------------------- network map */
  function drawMap() {
    const { el, w } = box('netMap', 0);
    const h = Math.max(320, Math.min(520, w * 0.72));
    el.setAttribute('viewBox', `0 0 ${w} ${h}`); el.setAttribute('height', h);
    const lat0 = S.stops.reduce((a, s) => a + s.lat, 0) / S.stops.length, kx = Math.cos(lat0 * Math.PI / 180);
    const xs = S.stops.map(s => s.lon * kx), ys = S.stops.map(s => -s.lat);
    const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
    const pad = 36, sc = Math.min((w - 2 * pad) / (maxX - minX), (h - 2 * pad) / (maxY - minY));
    const ox = (w - sc * (maxX - minX)) / 2, oy = (h - sc * (maxY - minY)) / 2;
    const P = S.stops.map((s, i) => [ox + (xs[i] - minX) * sc, oy + (ys[i] - minY) * sc]);
    const path = r => r.stops.map((s, i) => (i ? 'L' : 'M') + P[s][0].toFixed(1) + ',' + P[s][1].toFixed(1)).join('');
    // campus labels at the centre of their stops
    const camps = {};
    S.stops.forEach((s, i) => { (camps[s.campus] = camps[s.campus] || []).push(P[i]); });
    const labels = () => { const gL = svg('g', { 'pointer-events': 'none' }, el);
    for (const [c, pts] of Object.entries(camps)) {
      if (c === 'Off-campus') continue;
      const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length, cy = Math.min(...pts.map(p => p[1])) - 18;
      const t = svg('text', { x: cx, y: Math.max(16, cy), 'text-anchor': 'middle', 'font-size': 17, 'font-weight': 600, fill: '#7a8699', stroke: '#fff', 'stroke-width': 4, 'paint-order': 'stroke' }, gL);
      t.textContent = c;
    } };
    const gR = svg('g', { fill: 'none', 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, el);
    for (const r of S.routes) if (r.route !== selected) svg('path', { d: path(r), stroke: '#b9c3cf', 'stroke-width': 2 }, gR);
    const sel = routeByName[selected];
    svg('path', { d: path(sel), stroke: '#fff', 'stroke-width': 9 }, gR);
    svg('path', { d: path(sel), stroke: '#257de0', 'stroke-width': 5 }, gR);
    const on = new Set(sel.stops);
    const gS = svg('g', {}, el);
    const tip = $('netTip'), host = el.parentNode;
    S.stops.forEach((s, i) => {
      const c = svg('circle', { cx: P[i][0], cy: P[i][1], r: on.has(i) ? 6 : 4, fill: on.has(i) ? '#0e3d7e' : '#fff', stroke: on.has(i) ? '#fff' : '#7a8699', 'stroke-width': 1.8, tabindex: 0, 'aria-label': s.name }, gS);
      const html = `<b>${s.name}</b><br>${s.campus} · ${fmt(s.departures)} departures<br>Routes ${s.routes.map(r => NAMES[r]).join(', ')}`;
      c.addEventListener('pointermove', e => tipAt(tip, host, e, html));
      c.addEventListener('pointerleave', () => { tip.hidden = true; });
      c.style.cursor = 'pointer';
    });
    labels();
    svg('text', { x: w - 10, y: h - 10, 'text-anchor': 'end', 'font-size': 13, fill: '#7a8699' }, el).textContent = 'Lines join stops in order, not the street path';
  }

  function picker() {
    $('routePick').innerHTML = S.routes.map(r => `<button type="button" data-r="${r.route}" aria-pressed="${r.route === selected}" title="${ABOUT[r.route] || ''}">${NAMES[r.route]}</button>`).join('');
    $('routePick').onclick = e => {
      const b = e.target.closest('button'); if (!b) return;
      selected = b.dataset.r;
      $('routePick').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
      drawMap(); drawCard();
    };
  }

  function drawCard() {
    const r = routeByName[selected], sim = simR(selected);
    const facts = [
      [r.trips, 'trips'], [r.peakBuses, 'buses on the road at the busiest time'], [r.peakHeadwayMin, 'min between buses, midday'],
      [r.loopMin, 'min to go round'], [clock(r.first) + '–' + clock(r.last), 'service'],
    ];
    if (sim) facts.push([fmt(sim.boardings), 'simulated boardings'], [fmt(sim.passups), 'times someone was left behind']);
    $('routeCard').innerHTML = `<h3>Route ${NAMES[r.route]} <small>${ABOUT[r.route] || ''}</small></h3>
      <p class="facts">${facts.map(([v, k]) => `<span><b>${v}</b>${k}</span>`).join('')}</p>
      <svg class="strip" id="strip"></svg>
      <p class="note">Minutes after leaving the first stop, from a typical trip. ${r.timepoints.some(Boolean) ? 'Filled stops are timepoints, where drivers must not leave early.' : 'This route has no timepoints in the timetable, so drivers wait only at the start of each trip.'}</p>`;
    const el = $('strip'), w = Math.max(300, el.parentNode.clientWidth - 48), h = 150;
    el.setAttribute('viewBox', `0 0 ${w} ${h}`); el.setAttribute('height', h);
    const n = r.stops.length, tot = r.stopMin[n - 1] || 1, x0 = 16, x1 = w - 60, y = 108;
    const X = m => x0 + (x1 - x0) * m / tot;
    svg('line', { x1: x0, x2: x1, y1: y, y2: y, stroke: '#257de0', 'stroke-width': 5, 'stroke-linecap': 'round' }, el);
    let lastX = -99;
    r.stops.forEach((si, k) => {
      const s = S.stops[si], x = X(r.stopMin[k]), tp = r.timepoints[k];
      svg('circle', { cx: x, cy: y, r: 6, fill: tp ? '#0e3d7e' : '#fff', stroke: tp ? '#fff' : '#0e3d7e', 'stroke-width': 2 }, el);
      svg('text', { x, y: y + 26, 'text-anchor': 'middle', 'font-weight': 600, fill: '#172033' }, el).textContent = r.stopMin[k];
      if (k === n - 1 && si === r.stops[0]) return;           // loop back to the start: label once
      const crowded = x - lastX < 14;
      const t = svg('text', { x: x + 2, y: y - 12, transform: `rotate(-32 ${x + 2} ${y - 12})`, fill: crowded ? '#7a8699' : '#4a5568' }, el);
      t.textContent = s.name.replace(/ \((NB|SB|EB|WB)\)$/, '').slice(0, 30);
      lastX = x;
    });
    svg('text', { x: x1 + 10, y: y + 26, 'font-size': 13, fill: '#7a8699' }, el).textContent = 'min';
  }

  /* ---------------------------------------------------------------- heatmap */
  function drawHeat() {
    let hFirst = 99, hLast = 0;
    S.routes.forEach(r => r.perHour.forEach((v, i) => { if (v) { hFirst = Math.min(hFirst, i); hLast = Math.max(hLast, i); } }));
    const cols = hLast - hFirst + 1, rowH = 30, top = 26, left = 58;
    const { el, w } = box('heat', top + rowH * S.routes.length + 8);
    const cw = (w - left) / cols, max = Math.max(...S.routes.flatMap(r => r.perHour));
    const lo = [238, 244, 252], hi = [14, 61, 126];
    const frac = v => 0.12 + 0.88 * Math.sqrt(v / max);
    const col = v => { if (!v) return '#f3f5f7'; const f = frac(v); return `rgb(${lo.map((a, i) => Math.round(a + (hi[i] - a) * f)).join(',')})`; };
    for (let c = 0; c < cols; c += 2) svg('text', { x: left + c * cw + cw / 2, y: 16, 'text-anchor': 'middle' }, el).textContent = hourLabel(H0 + hFirst + c);
    const tip = $('heatTip'), host = el.parentNode;
    S.routes.forEach((r, ri) => {
      const y = top + ri * rowH;
      svg('text', { x: left - 10, y: y + rowH / 2 + 5, 'text-anchor': 'end', class: 'value' }, el).textContent = NAMES[r.route];
      for (let c = 0; c < cols; c++) {
        const v = r.perHour[hFirst + c], fillC = col(v);
        const rect = svg('rect', { x: left + c * cw + 1, y: y + 1, width: Math.max(1, cw - 2), height: rowH - 2, rx: 4, fill: fillC }, el);
        if (v && cw > 22) svg('text', { x: left + c * cw + cw / 2, y: y + rowH / 2 + 5, 'text-anchor': 'middle', 'font-size': 13, fill: frac(v) > 0.5 ? '#fff' : '#172033', 'pointer-events': 'none' }, el).textContent = v;
        const hh = H0 + hFirst + c;
        rect.addEventListener('pointermove', e => tipAt(tip, host, e, `<b>${NAMES[r.route]}</b>, ${hourLabel(hh)}–${hourLabel(hh + 1)}<br>${v} trips${v ? `, about every ${Math.round(60 / v)} min` : ''}`));
        rect.addEventListener('pointerleave', () => { tip.hidden = true; });
      }
    });
  }

  /* ---------------------------------------------------------------- bells vs buses (two panels, one time axis) */
  function drawBells() {
    const c = S.classes, n = c.starts10.length;
    // show 7 am to midnight
    const k0 = (7 - H0) * 6, k1 = Math.min(n, (24 - H0) * 6);
    const left = 48, right = 12, topH = 170, gap = 34, botH = 90;
    const { el, w } = box('bells', 20 + topH + gap + botH + 30);
    const bw = (w - left - right) / (k1 - k0);
    const maxS = Math.max(...c.starts10.slice(k0, k1)), maxB = Math.max(...S.onRoad10);
    const y1 = 20, yb = y1 + topH + gap;
    svg('text', { x: left, y: y1 - 6 }, el).textContent = 'Students with a class starting';
    svg('text', { x: left + 6, y: yb - 10 }, el).textContent = 'Buses on the road';
    for (const v of [0, Math.round(maxS / 2 / 1000) * 1000, Math.floor(maxS / 1000) * 1000]) {
      const y = y1 + topH - topH * v / maxS;
      svg('line', { x1: left, x2: w - right, y1: y, y2: y, stroke: '#d5dbe3' }, el);
      svg('text', { x: left - 6, y: y + 5, 'text-anchor': 'end' }, el).textContent = v >= 1000 ? (v / 1000) + 'k' : v;
    }
    for (let k = k0; k < k1; k++) {
      const v = c.starts10[k]; if (!v) continue;
      const hgt = topH * v / maxS;
      svg('rect', { x: left + (k - k0) * bw + 0.5, y: y1 + topH - hgt, width: Math.max(1, bw - 1), height: hgt, rx: Math.min(2, bw / 3), fill: '#4a5568' }, el);
    }
    // buses area
    let d = `M${left},${yb + botH}`;
    for (let k = k0; k < k1; k++) d += `L${left + (k - k0) * bw},${yb + botH - botH * S.onRoad10[k] / maxB}L${left + (k - k0 + 1) * bw},${yb + botH - botH * S.onRoad10[k] / maxB}`;
    d += `L${left + (k1 - k0) * bw},${yb + botH}Z`;
    svg('path', { d, fill: '#b6d5f8', stroke: '#257de0', 'stroke-width': 2, 'stroke-linejoin': 'round' }, el);
    for (const v of [0, maxB]) {
      const y = yb + botH - botH * v / maxB;
      svg('text', { x: left - 6, y: y + 5, 'text-anchor': 'end' }, el).textContent = v;
    }
    for (let hh = 8; hh < 24; hh += 2) {
      const x = left + ((hh - H0) * 6 - k0) * bw;
      svg('line', { x1: x, x2: x, y1: yb + botH, y2: yb + botH + 5, stroke: '#7a8699' }, el);
      svg('text', { x, y: yb + botH + 22, 'text-anchor': 'middle' }, el).textContent = hourLabel(hh);
    }
    // hover band
    const tip = $('bellsTip'), host = el.parentNode;
    const hl = svg('rect', { x: 0, y: y1, width: bw, height: yb + botH - y1, fill: '#172033', opacity: 0, 'pointer-events': 'none' }, el);
    const hit = svg('rect', { x: left, y: y1, width: w - left - right, height: yb + botH - y1, fill: 'transparent' }, el);
    hit.addEventListener('pointermove', e => {
      const r = el.getBoundingClientRect(), sx = (e.clientX - r.left) * (w / r.width);
      const k = Math.max(k0, Math.min(k1 - 1, k0 + Math.floor((sx - left) / bw)));
      hl.setAttribute('x', left + (k - k0) * bw); hl.setAttribute('opacity', 0.08);
      const t = H0 * 3600 + k * 600;
      tipAt(tip, host, e, `<b>${clock(t)}–${clock(t + 600)}</b><br>${fmt(c.starts10[k])} students' classes start<br>${S.onRoad10[k]} buses on the road`);
    });
    hit.addEventListener('pointerleave', () => { tip.hidden = true; hl.setAttribute('opacity', 0); });
  }

  /* ---------------------------------------------------------------- campus bars */
  function drawCampus() {
    const rows = Object.entries(S.classes.byCampus).sort((a, b) => b[1] - a[1]);
    const rowH = 36, left = 118, right = 64;
    const { el, w } = box('campusBars', rows.length * rowH + 4);
    const max = rows[0][1];
    rows.forEach(([k, v], i) => {
      const y = i * rowH, bw = (w - left - right) * v / max;
      svg('text', { x: left - 10, y: y + 23, 'text-anchor': 'end' }, el).textContent = k;
      svg('path', { d: `M${left},${y + 6}H${left + bw - 4}Q${left + bw},${y + 6} ${left + bw},${y + 10}V${y + 26}Q${left + bw},${y + 30} ${left + bw - 4},${y + 30}H${left}Z`, fill: '#257de0' }, el);
      svg('text', { x: left + bw + 8, y: y + 23, class: 'value' }, el).textContent = fmt(v);
    });
  }

  /* ---------------------------------------------------------------- table */
  let sortKey = 'trips', sortDir = -1;
  function drawTable() {
    const cols = [
      ['route', 'Route', r => NAMES[r.route], 'txt'],
      ['about', 'Links', r => ABOUT[r.route] || '', 'txt'],
      ['trips', 'Trips', r => r.trips],
      ['peakBuses', 'Buses at the peak', r => r.peakBuses],
      ['peakHeadwayMin', 'Midday, every (min)', r => r.peakHeadwayMin],
      ['loopMin', 'Round trip (min)', r => r.loopMin],
      ['first', 'First', r => r.first, '', clock],
      ['last', 'Last', r => r.last, '', clock],
      ['boardings', 'Boardings (sim)', r => (simR(r.route) || {}).boardings, '', fmt],
      ['passups', 'Left behind (sim)', r => (simR(r.route) || {}).passups, '', fmt],
      ['cv', 'Spacing spread (sim)', r => (simR(r.route) || {}).headwayCV_peak, '', v => v == null ? '–' : v.toFixed(2)],
    ];
    const rows = [...S.routes].sort((a, b) => {
      const c = cols.find(x => x[0] === sortKey), va = c[2](a), vb = c[2](b);
      return (va > vb ? 1 : va < vb ? -1 : 0) * sortDir;
    });
    const t = $('routeTable');
    t.innerHTML = '<thead><tr>' + cols.map(c => `<th class="${c[3] || ''}" ${c[0] === sortKey ? `aria-sort="${sortDir > 0 ? 'ascending' : 'descending'}"` : ''}><button data-k="${c[0]}">${c[1]}</button></th>`).join('') + '</tr></thead><tbody>' +
      rows.map(r => '<tr>' + cols.map(c => { const v = c[2](r); return `<td class="${c[3] || ''}">${v == null ? '–' : (c[4] ? c[4](v) : v)}</td>`; }).join('') + '</tr>').join('') + '</tbody>';
    t.querySelectorAll('th button').forEach(b => b.addEventListener('click', () => {
      if (sortKey === b.dataset.k) sortDir = -sortDir; else { sortKey = b.dataset.k; sortDir = -1; }
      drawTable();
      t.querySelector(`th button[data-k="${sortKey}"]`).focus();
    }));
  }

  function drawAll() { drawMap(); drawCard(); drawHeat(); drawBells(); drawCampus(); }

  window.RUTabs.onShow('schedule', first => {
    if (first) {
      kpis(); picker(); drawTable();
      $('srcList').innerHTML = (S.meta.sources || []).map(s => `<li>${String(s).replace(/</g, '&lt;')}</li>`).join('') +
        '<li>Simulated columns: this project\'s simulation of the same day (see "Try It Yourself").</li>';
    }
    drawAll();
  });
  let rz;
  addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { if (window.RUTabs.current() === 'schedule') drawAll(); }, 120); });
})();

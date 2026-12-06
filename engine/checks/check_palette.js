#!/usr/bin/env node
/* Checks every Ops view colour scheme in palette.js.
   - text roles reach 4.5:1 against the background (WCAG AA)
   - geometry roles step away from the background in order (ember < rust < brick)
   - stress (hot) stands apart from normal service (signal) by at least 1.5:1, so "trouble" reads by brightness alone
   Usage: node engine/checks/check_palette.js   (exit code 1 on any failure) */
'use strict';
const P = require('../../assets/theme/palette.js');

const lum = hex => {
  const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map(x => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

let fails = 0;
const line = (ok, msg) => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FAIL'}  ${msg}`); };

for (const [name, s] of Object.entries(P.schemes)) {
  console.log(`\n${s.label} (${name})`);
  for (const r of P.textRoles) line(ratio(s[r], s.bg) >= 4.5, `${r} ${s[r]} on ${s.bg}: ${ratio(s[r], s.bg).toFixed(2)}:1, needs 4.5`);
  const g = P.geometryRoles.map(r => ratio(s[r], s.bg));
  line(g[0] > 1 && g[0] < g[1] && g[1] < g[2], `geometry steps ${P.geometryRoles.map((r, i) => `${r} ${g[i].toFixed(2)}`).join(', ')} increase`);
  const hs = ratio(s.hot, s.signal);
  line(hs >= 1.5, `hot vs signal ${hs.toFixed(2)}:1, needs 1.5`);
  line(ratio(s.signal, s.bg) >= 3, `signal on bg ${ratio(s.signal, s.bg).toFixed(2)}:1, needs 3 (large marks)`);
}
console.log(fails ? `\n${fails} failed` : '\nall passed');
process.exit(fails ? 1 : 0);

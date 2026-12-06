/* Colour schemes for the Ops view (docs/graphics_upgrade_plan.md, section 3).
   Roles: bg = background; ember, rust, brick = geometry only, never text;
   signal = buses in service, selected route, big numbers; signalText = red text;
   paper = HUD text; hot = stress (full, left behind, bunched) and the tracked bus core.
   Optional: halo = colour of the soft line under each close-up line (default signal); panel = HUD panel fill;
   light = a light background (no bloom, light HUD); rain = colour role for the opening glyph rain.
   engine/checks/check_palette.js checks every scheme. Change colours here only. */
(function (root, factory) {
  if (typeof module !== 'undefined') module.exports = factory();
  else root.OPS_PALETTE = factory();
})(this, function () {
  'use strict';
  return {
    textRoles: ['signalText', 'paper', 'hot'],
    geometryRoles: ['ember', 'rust', 'brick'],
    defaultScheme: 'blueprint',
    schemes: {
      // iteration 2 (your direction, 2026-12-05): white sheet, blue grid, black and red wireframes
      blueprint: {
        label: 'Blueprint',
        bg: '#ffffff', ember: '#d3e3f8', rust: '#86ade3', brick: '#262b33',
        signal: '#14171c', signalText: '#c8102e', paper: '#1c2129', hot: '#d7141e',
        halo: '#b9d2f4', panel: 'rgba(255,255,255,0.86)', light: true, rain: 'rust',
        bloom: false,
      },
      matrix: {
        label: 'Matrix',
        bg: '#000000', ember: '#062b10', rust: '#0b4a1c', brick: '#13722c',
        signal: '#00d43a', signalText: '#3dff7a', paper: '#b8ffc9', hot: '#f2fff5',
        bloom: true,
      },
      red: {
        label: 'Red',
        bg: '#000000', ember: '#3a0d0a', rust: '#5c1712', brick: '#8c2a22',
        signal: '#ff3b3b', signalText: '#ff5a4a', paper: '#ffc9c2', hot: '#ffe9e4',
        bloom: true,
      },
      amber: {
        label: 'Amber',
        bg: '#000000', ember: '#2e1f00', rust: '#4a3300', brick: '#7a5400',
        signal: '#ffb000', signalText: '#ffbf33', paper: '#ffe6b3', hot: '#fff6e0',
        bloom: true,
      },
      day: {
        label: 'Day plot',
        bg: '#f7f3ee', ember: '#e6dcd5', rust: '#d2b6ae', brick: '#b5736a',
        signal: '#9b1c14', signalText: '#9b1c14', paper: '#2b0d0a', hot: '#000000',
        bloom: false,
      },
    },
  };
});

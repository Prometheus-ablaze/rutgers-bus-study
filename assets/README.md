# assets/: everything you see

| Folder | What goes here | Never here |
|---|---|---|
| `web/` | The 2D site (`index.html`, `story.js`, `analysis.js`, `story.css`, `tabs.js`, `schedule.js`, `model.js`, `finals.js`, `runner.html`) and the 3D view in `web/ops/` (`index.html`, `ops.js`, `ops.css`, `bus_lab.html`, `bus_blueprint.html`) | Data; numbers about a campus |
| `models/` | Procedural wireframe models (`models.js`: bus, driver, riders, shelter) and the bus dimensions (`bus_spec.json`) | |
| `theme/` | Colour schemes (`palette.js`) and look settings: line widths, bloom, motion (`look.json`) | |
| `vendor/three/` | Three.js 0.187.0 (MIT), so the 3D view works offline | Edits: replace the whole version |
| `reference/` | Reference images for the 3D look | |
| `shots/` | Screenshot sets of the 3D view, one folder per iteration (`node engine/checks/shoot.mjs <name>`) | |

The site is not served from here. `node engine/build/site.js` copies `web/`, `models/`, `theme/`, `vendor/`, `engine/core/` and the system's bundles into `dist/` in the layout the pages expect:

```
dist/index.html, story.js, ... , engine.js, scenarios.js, worker.js
dist/data/<bundles>.js
dist/ops/index.html, ops.js, ops.css, models.js, replay.js, palette.js, look.json, bus_spec.json
dist/vendor/three/
```

So pages keep using relative URLs (`data/story_data.js`, `../vendor/three/...`). After editing anything here, rerun `site.js` (or keep `site.js --watch` running).

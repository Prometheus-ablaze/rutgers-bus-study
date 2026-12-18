# Rutgers bus study

A discrete-event simulation of the Rutgers–New Brunswick campus buses on one teaching Wednesday (9 Dec 2026) and one exam day, built from the real timetable, class schedule and campus geography. It comes with a 2D story site and a 3D wireframe replay, live at **https://rutgers-bus-study.vercel.app**, and a network study comparing Rutgers with eight other university bus systems.

The project is laid out as a frame that takes a transit system's data and produces the simulation, analysis and visuals. **Start with [AGENTS.md](AGENTS.md)**: it maps every folder, command and rule (it is written for AI models and new people alike).

## Quick start

Requirements: Node 20+, Python 3.12+.

```
python -m venv .venv
.venv/Scripts/python -m pip install -r requirements.txt   (macOS/Linux: .venv/bin/python)

node engine/checks/run_all.js            # every check (should end with "all checks passed")
node engine/build/site.js                # assemble the site into dist/
python -m http.server 8765 --directory dist
```

Open http://localhost:8765 (2D story) and http://localhost:8765/ops/ (3D view).

Everything above works on a fresh clone: the built bundles are committed. To rebuild them from raw data, download the raw files first: [engine/docs/guides/download_raw_data.md](engine/docs/guides/download_raw_data.md).

## Layout

| Folder | Holds |
|---|---|
| [`engine/`](engine/README.md) | The simulator, data adapters, build scripts, analysis, checks, the real-time logger, and all docs |
| [`data/`](data/README.md) | One folder per transit system: settings, raw downloads, inputs, observations, results, bundles |
| [`assets/`](assets/README.md) | The 2D site, the 3D view, wireframe models, colour schemes, Three.js, screenshots |
| `dist/` | Generated site (git-ignored), what Vercel serves |

## Common tasks

| Task | Command |
|---|---|
| Run scenarios | `node engine/analysis/run.js baseline rex_more` (or `--all`) |
| Rebuild the site's data after a run | `node engine/build/make_story.js` and `node engine/build/make_schedule.js` |
| Rebuild the engine bundle from raw data | `.venv/Scripts/python engine/build/build_data.py` |
| Deploy | `node engine/build/site.js`, then `cd dist` and `vercel deploy --prod` |

More: [engine/docs/guides/simulator.md](engine/docs/guides/simulator.md) (the simulator in detail), [engine/docs/guides/ops_view_workflow.md](engine/docs/guides/ops_view_workflow.md) (iterating the 3D look).

## Secrets

`.env` (copy `.env.example`) holds the Transitland API key and the real-time logger's address and token. It is git-ignored; never commit or share it.

## Licence

Copyright (c) 2026 Amlan Parhi. All rights reserved. No licence is granted to copy, change or reuse this work; see [LICENSE](LICENSE). Third-party data stays under its owners' terms.

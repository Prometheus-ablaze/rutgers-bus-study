# Reorganization plan: from a Rutgers study to a reusable bus-simulation frame

Status: phases 0–4 done on 2026-12-05 (see section 10). Decisions: mechanism folder `engine/`; comparison systems kept in `data/systems/`; large raw files git-ignored with a manifest and a download guide; phases 1–4 first.

## 1. The goal

Turn the project into a frame that takes a campus's data and produces the same simulation, analysis and visuals. It is organised in three places:

| Place | Holds | Rule |
|---|---|---|
| `assets/` | Everything you **see**: the 2D site, the 3D view, models, palettes, reference images, screenshots | Reads data only through built bundles; holds no numbers about any campus |
| `data/` | Everything the simulation **reads or writes**, one folder per transit system | No code; every file is listed in a catalogue with its schema and where it came from |
| `engine/` | How it **works** and how to **use** it: the simulator, the scripts that turn raw data into inputs, analysis, checks, data collection, and the instructions | No campus names, numbers or file paths written into the code |

It must also be **AI-friendly**: a language model opening the repo should be able to tell, from files alone, what each input is, where it goes, what shape it must have, which command builds what, and whether a new campus's data is complete.

## 2. How it is organised now, and what gets in the way

| Now | Problem |
|---|---|
| Data in five places: `data/raw`, `data/processed`, `outputs/`, `sim/data/`, `sim/results/`, plus `config/` | No single answer to "where is the input for X?" |
| `sim/` mixes the engine, data builders, built data, results, the 2D site and the 3D view | Visuals, data and mechanism can't be told apart |
| Built data is JavaScript globals (`var RUTGERS_DATA = {...}`, 1.9 MB) | The shape is only documented in code comments; nothing validates it |
| Rutgers is hardwired | Examples: the file name `rutgers_data.js`, campus names and the 30-minute WebReg rule in `model.js`, route names in `schedule.js`, resident counts in `engine.js`, the GTFS zip name in `make_geo.py` |
| Instructions are in three READMEs and several docs | No entry point for a person or an AI |
| Each script writes its own hardcoded paths | Moving anything breaks things silently |

What the engine actually consumes today is one bundle with six sections, which makes a natural data contract:

| Section | Size | Content |
|---|---|---|
| `meta` | 2 KB | parameters, sources, build stats |
| `network` | 330 KB | stops, trips (stop times), vehicle blocks, walking links |
| `buildings` | 14 KB | 111 class buildings: name, lat/lon, campus |
| `halls` | 15 KB | 141 residence halls with floor area |
| `offcampus` | 11 KB | 275 weighted off-campus home points |
| `students` | 1.6 MB | 46,934 synthetic students: home and weekly sections |

## 3. Target layout

```
rutgers-bus-study/                      (folder name can stay; the frame is what changes)
├── AGENTS.md                           the map for any AI or new person: what is where, rules, commands (one page)
├── README.md                           human quick start: install, build, view, deploy
│
├── engine/                             MECHANISM + INSTRUCTIONS
│   ├── core/                           the simulator, campus-agnostic
│   │   ├── engine.js                   discrete-event simulation (from sim/)
│   │   ├── replay.js                   shared time model (from sim/ops/)
│   │   ├── scenario_base.js            generic scenario knobs (capacity, headway scale, dwell, holding rule)
│   │   └── worker.js                   browser worker wrapper
│   ├── adapters/                       raw data → standard inputs (one per data type, any campus)
│   │   ├── gtfs/                       fetch_gtfs.py, gtfs_io.py, profile_gtfs.py → network.json, shapes.json
│   │   ├── places/                     campus_geometry.py, buildings, halls, off-campus → campuses.geojson, places.json
│   │   ├── demand/                     class schedule (Rutgers SOC adapter now) → students.json.gz
│   │   └── realtime/                   fetch_rt_logs.py → observed/positions/
│   ├── build/                          standard inputs → bundles for the site and the 3D view
│   │   ├── bundle.py                   validate inputs, write the engine bundle (was build_data.py)
│   │   ├── story.js, schedule.js, finals.js, geo.py   (were make_*.js / make_geo.py)
│   │   └── site.js                     assemble the deployable site into dist/
│   ├── analysis/                       run.js (scenarios CLI), optimize.js, network_metrics.py, compare_rt.py
│   ├── checks/                         schema validation, check_geo, check_palette, check_spec, test_models, test_parity
│   ├── collectors/rt-logger/           the Cloudflare worker that logs live positions
│   ├── schemas/                        JSON Schema for every data contract (section 4)
│   ├── paths.py, paths.js              the only place that knows folder paths
│   ├── pipeline.yaml                   every step: command, inputs, outputs (section 5)
│   └── docs/
│       ├── guides/                     how to: add a new system, run a scenario, rebuild the site, deploy, iterate the 3D look
│       ├── contracts.md                the data contracts in plain language, generated from schemas/
│       ├── design/                     plans: graphics, realism, occupancy, traffic, field checks, this plan
│       ├── logs/                       ops_view_log.md, decision log
│       └── research/                   reports/ and research_notes/
│
├── data/                               DATA, one folder per transit system
│   ├── catalog.json                    every dataset: path, schema, producer step, consumers, source, licence, last built
│   └── systems/
│       ├── rutgers-nb/
│       │   ├── system.yaml             feeds, analysis date, campuses, hub, passing period, travel rule, residents, capacity …
│       │   ├── labels.yaml             display text: route names and descriptions, campus names, notes for the story
│       │   ├── raw/                    downloads exactly as fetched (gtfs, soc, buildings, osm); large files git-ignored, with a manifest
│       │   ├── inputs/                 standard, schema-checked: network.json, shapes.json, campuses.geojson,
│       │   │                           stops_campus.csv, places.json, students.json.gz
│       │   ├── observed/               reality for validation: positions/<date>.csv.gz, stop_events.csv.gz
│       │   ├── runs/                   results: scenarios/<name>.json, optimize.json, sim_stop_events_*.csv
│       │   ├── metrics/                network-study outputs (metric CSVs, GTFS profile)
│       │   └── bundles/                GENERATED for the site: engine bundle, story, schedule, finals, geo, compare
│       └── unitrans-davis/, umich/, ncsu-wolfline/, …   the comparison systems: system.yaml + raw/ + metrics/
│
└── assets/                             VISUALS
    ├── web/                            the site's own files
    │   ├── index.html, story.css, story.js, tabs.js, schedule.js, model.js, finals.js, runner.html
    │   └── ops/                        3D view: index.html, ops.js, ops.css, bus_lab.html, bus_blueprint.html
    ├── models/                         models.js (procedural wireframes), bus_spec.json
    ├── theme/                          palette.js, look.json
    ├── vendor/three/                   Three.js 0.187.0
    ├── reference/                      reference images (was docs/ref)
    └── shots/                          screenshot sets (was docs/ops_shots)

dist/                                   GENERATED, git-ignored: assets/web + engine/core + one system's bundles = what Vercel serves
```

Decisions inside this layout:
- **The site is assembled, not edited in place.** `engine/build/site.js` copies `assets/web`, `assets/models`, `assets/theme`, `assets/vendor`, `engine/core` and `data/systems/<system>/bundles` into `dist/`. Vercel deploys `dist/`. Picking another system is one argument: `--system unitrans-davis`.
- **Raw stays raw.** Adapters never edit `raw/`. Everything under `inputs/` is rebuilt from `raw/` plus `system.yaml`.
- **Comparison systems keep their place.** They get the same folder shape, even if only `raw/` and `metrics/` are filled today.

## 4. Data contracts (the heart of "AI-friendly")

Each standard input gets a JSON Schema in `engine/schemas/`. Every field has a description, a unit and an example, so a model can map unfamiliar data onto it.

| Contract | Required? | Minimum content | Typical source |
|---|---|---|---|
| `system.yaml` | yes | name, timezone, analysis date, campus list, bus capacity, passing period, cross-campus travel rule | written by hand, or by an AI from the campus website |
| `network.json` | yes | stops (id, name, lat, lon, campus), trips (route, stop times in seconds after midnight), blocks (bus per trip) | any GTFS feed, through `adapters/gtfs` |
| `campuses.geojson` | yes | one polygon per campus | OpenStreetMap, through `adapters/places` |
| `places.json` | yes | class buildings and residence halls (lat, lon, campus, size); off-campus home points with weights | OSM, campus building lists |
| `students.json.gz` | yes, or generated | each student's home and weekly class list (building, day, start, end) | class schedule plus enrolment; or the generator from headcount and buildings when no schedule exists |
| `shapes.json` | for the 3D view | route polylines in metres, stop positions along them | GTFS shapes |
| `observed/positions` | for validation | vehicle, lat, lon, timestamp, trip, stop status | GTFS-Realtime, through the logger |
| `labels.yaml` | optional | display names and short texts | written by hand |

Conventions applied everywhere: snake_case fields; units in names (`_sec`, `_m`, `_min`); WGS84 lat/lon in inputs and metres only in derived geometry; times are seconds after midnight of the service day (they can pass 24:00); ids are strings.

Every generated file starts with a header line or `_generated` field naming the command that made it and the inputs' hashes. Rule in AGENTS.md: never edit a generated file; change its input and rebuild.

## 5. Workflow: one command line, one pipeline file

`engine/pipeline.yaml` lists each step once:

```yaml
- step: network
  run: python -m engine.adapters.gtfs build {system}
  reads: [raw/gtfs/*.zip, system.yaml]
  writes: [inputs/network.json, inputs/shapes.json]
  schema: [network, shapes]
- step: bundle
  run: python engine/build/bundle.py {system}
  reads: [inputs/*]
  writes: [bundles/engine.json]
...
```

A single entry point reads that file:

| Command | Does |
|---|---|
| `./bus status rutgers-nb` | shows each input: present, valid, stale or missing, and which step fixes it |
| `./bus build rutgers-nb [step]` | runs the steps whose inputs changed |
| `./bus run rutgers-nb baseline lx_more` | scenarios, same as `sim/run.js` today |
| `./bus check` | schemas, geo, palette, spec, models, parity |
| `./bus site rutgers-nb` | assembles `dist/`; `./bus deploy` runs `vercel deploy --prod` |
| `./bus new <system>` | creates the folder from a template with a checklist of what to gather |

`./bus status` is what makes the frame AI-friendly in practice. An AI asked to "make this work for UC Davis" runs it, reads the list of missing or invalid inputs and their schemas, finds or reshapes the data, and runs it again until everything is green.

## 6. Making the engine campus-agnostic

Rutgers-specific values move out of code into `system.yaml` or `labels.yaml`:

| Where now | What | Moves to |
|---|---|---|
| `engine.js` | residents 16,000, commuter-lot shares, attendance 80%, other riders 10% | `system.yaml: demand` |
| `model.js` | campus list, the 30/40-minute WebReg rule, its campus pairs | `system.yaml: campuses, travel_rule` |
| `schedule.js` | route names and descriptions | `labels.yaml: routes` |
| `story.js`, `schedule.js`, `model.js` | prose naming Busch, Livingston, Rutgers | `labels.yaml: text`, or written from the data |
| `scenarios.js` | REXB/REXL, LBX shuttle stops | `data/systems/rutgers-nb/scenarios.yaml`; generic knobs stay in `engine/core` |
| `build_data.py` | SOC API, school headcounts, residence-life numbers | `adapters/demand/rutgers_soc.py` (the Rutgers adapter) plus `system.yaml` |
| `make_geo.py` | the GTFS zip name | `system.yaml: static_feed`, through `paths` |

A check (`checks/no_hardcoding`) greps `engine/` and `assets/` for campus and route names from every `system.yaml`, so hardcoding can't creep back.

## 7. Migration, in phases that keep everything working

Every phase ends with the same proof that nothing changed. The proof is recorded before phase 1 starts:
- `run.js --all --seeds 3` summaries, byte-identical;
- `test_parity` agreeing on all 177,156 checks;
- every other check passing;
- the 2D and 3D sites loading with no console errors;
- the iteration 2 screenshot set taken again and matching by eye.

Files move with `git mv` so their history follows them.

| Phase | Work | Proof it's done | Effort |
|---|---|---|---|
| 0. Baseline | Record the proof above; tag the commit `pre-reorg` | Tag exists, baseline files saved | ½ hour |
| 1. Skeleton and map | Create the three folders, AGENTS.md, a README in each folder ("what goes here, what never goes here"), and `paths.py` / `paths.js` | AGENTS.md answers "where is X" for every current file | ½ day |
| 2. Data | Move `config/`, `data/`, `outputs/`, `sim/data`, `sim/results` into `data/systems/rutgers-nb/` and the comparators' folders; point every script at `paths`; start `catalog.json` | Proof matches; no script names a folder directly | 1 day |
| 3. Engine | Move the code into `engine/` (core, adapters, build, analysis, checks, collectors); move the docs into `engine/docs/` | Proof matches; every command in the docs still works | 1 day |
| 4. Assets and site build | Move visuals to `assets/`; write `build/site.js`; repoint Vercel at `dist/` | Live site matches the current one; screenshots match | 1 day |
| 5. Contracts | Write the schemas; turn the JS-global bundles into JSON loaded with `fetch` (site and Node); add schema validation to `./bus check` | All inputs validate; proof matches | 2 days |
| 6. Pipeline and CLI | `pipeline.yaml`, the `./bus` command, `status` with staleness from file hashes, `new` with a template | `./bus status rutgers-nb` is all green; a full rebuild from `raw/` reproduces the proof | 2 days |
| 7. De-Rutgers | Move hardcoded values to `system.yaml` and `labels.yaml`; add the no-hardcoding check | The check passes; the proof matches | 2–3 days |
| 8. Prove it on a second campus | Run `./bus new unitrans-davis` (its GTFS is already downloaded) and let an AI fill it using only AGENTS.md, the schemas and `./bus status`, with demand from the generator | The Davis network builds, the simulation runs, and the 3D view shows Davis buses; the gaps found go into the guide | 2–3 days |

Total: about 2–2.5 weeks of sessions. Phases 1–4 alone (about 3½ days) already give the three-place layout. Phases 5–8 make it a true frame.

## 8. What makes it AI-friendly (checklist)

- [ ] One root `AGENTS.md`: the map, the three places, the rules (never edit generated files, never hardcode a campus, run `./bus check` before committing), and the five commands.
- [ ] A short README in every folder: purpose, what goes in, what never goes in, and which step writes it.
- [ ] JSON Schemas with descriptions, units and examples, plus `contracts.md` generated from them.
- [ ] `catalog.json`: every dataset with source, licence, producer, consumers and date, so "where does X come from?" is one lookup.
- [ ] `pipeline.yaml`: the full dependency graph in one readable file.
- [ ] `./bus status`: names exactly what is missing or invalid.
- [ ] Generated files marked with the command that made them.
- [ ] Predictable names: one system id (`rutgers-nb`) used in every path; snake_case; units in field names.
- [ ] Small files where possible (students split or gzipped), so a model can open inputs without overflowing.
- [ ] Guides written as numbered steps with the exact commands, including "add a new system" with a worked example (phase 8).

## 9. Decisions for you before starting

1. **Folder name for the mechanism:** `engine/` as above, or another name (`sim/`, `core/`)?
2. **Comparison systems:** keep them as systems in `data/systems/` (recommended, since the frame should handle them) or archive them?
3. **Large raw files** (20 MB of GTFS zips, 3 MB OSM): keep them git-ignored with a manifest and re-download command (recommended), or commit them?
4. **Bundles as JSON** (phase 5): this ends opening the 2D site straight from disk (`file://`), so it would always need the local server or Vercel. That's recommended, since both already work that way.
5. **Scope now:** phases 1–4 (the three-place layout) first and decide on 5–8 after, or the whole plan?

## 10. What was done (phases 0–4, 2026-12-05)

- Phase 0: baseline recorded (all scenarios rerun, every check, hashes of every bundle); git tag `pre-reorg`.
- Phase 1: `AGENTS.md`, a README in `engine/`, `data/`, `assets/`; `engine/paths.py` and `engine/paths.js`.
- Phase 2: `config/`, `data/raw`, `data/processed`, `outputs/`, `sim/data`, `sim/results` moved into `data/systems/<system>/` and `data/comparison/`. `config/systems.yaml` split into one `system.yaml` per system (comments kept); the pinned Rutgers GTFS zip moved from code into `system.yaml: gtfs_zip`. Raw downloads stay git-ignored; each system has `raw/manifest.json` (size, SHA-256, source, command), checked by `engine/checks/check_raw.py`; how to download them: `engine/docs/guides/download_raw_data.md`.
- Phase 3: code moved into `engine/core`, `adapters`, `build`, `analysis`, `checks`, `collectors`; docs into `engine/docs/{guides,design,logs,research}`. No script names a folder any more except through `paths`.
- Phase 4: visuals into `assets/`; `engine/build/site.js` assembles `dist/`, which Vercel serves.

Differences from the layout in section 3, kept on purpose to change less at once: build scripts keep their names (`build_data.py`, `make_*.js`, `make_geo.py`, not `bundle.py`, `story.js`, ...); bundles are still JavaScript globals with their old file names (phase 5); `scenario_base.js` is not split out of `scenarios.js` (phase 7); `adapters/demand/` is empty, the class-schedule adapter still lives in `build_data.py` (phase 7); there is no `catalog.json` yet: the raw manifests plus `data/README.md` cover "where does X come from" for now (phase 5).

Proof: see `engine/docs/logs/reorganization_log.md`.

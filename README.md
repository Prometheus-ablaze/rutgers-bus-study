# Rutgers Bus Network Study

Compares the Rutgers–New Brunswick bus network with 3–5 similar university systems, using 8 metrics computed by the same code for every system. The full plan is in `../Rutgers Bus Network Study — Context & Code Task Plan.docx`.

## Setup

1. Copy `.env.example` to `.env` and paste your Transitland API key. `.env` is git-ignored.
2. Feed downloads (T2) need only the Python standard library:

```
python src/fetch_gtfs.py check
python src/fetch_gtfs.py download f-rutgers~nj
python src/fetch_gtfs.py rt-urls f-rutgers~nj~rt
python src/fetch_gtfs.py search "Chapel Hill"
```

3. Later steps need `pip install -r requirements.txt` in a virtual environment. Use Python 3.12: some geo libraries may not have Python 3.15 builds yet. Reach (T11, r5py) also needs Java 21.

## Layout

| Path | Contents |
|---|---|
| `config/systems.yaml` | Each system's feed ids, hub point and passing period |
| `config/campuses/` | Campus polygons and hub buffers (T4) |
| `data/raw/gtfs/` | Static GTFS zips plus `download_log.jsonl` (T2) |
| `data/raw/rt/` | Daily real-time Parquet logs (T6) |
| `data/raw/osm/`, `data/raw/soc/` | OSM buildings (T8), class schedule (T10) |
| `src/` | One script per task, named in the plan |
| `outputs/metrics/`, `outputs/figures/` | One CSV per metric; maps and poster |

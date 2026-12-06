"""The only Python module that knows where folders are. Every script gets its paths from here.

    from paths import ROOT, system_dir, raw, inputs, observed, runs, metrics, bundles, system_config

Layout (see AGENTS.md):
    data/systems/<system>/system.yaml     settings for one transit system
    data/systems/<system>/raw/            downloads exactly as fetched (large files git-ignored)
    data/systems/<system>/inputs/         standard inputs built from raw/ (campus areas, stop campuses)
    data/systems/<system>/observed/       reality for validation (real-time positions, real stop events)
    data/systems/<system>/runs/           simulation results
    data/systems/<system>/metrics/        network-study outputs
    data/systems/<system>/bundles/        generated files the site loads

The system defaults to rutgers-nb; set BUS_SYSTEM to work on another one.
"""
from __future__ import annotations

import os
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ENGINE = ROOT / "engine"
DATA = ROOT / "data"
SYSTEMS = DATA / "systems"
ASSETS = ROOT / "assets"
DIST = ROOT / "dist"
ENV_FILE = ROOT / ".env"          # secrets (Transitland key, logger token); never print or commit

ALIASES = {"rutgers": "rutgers-nb"}   # the short key older commands and output file names use
DEFAULT_SYSTEM = os.environ.get("BUS_SYSTEM", "rutgers-nb")


def system_id(system: str | None = None) -> str:
    s = system or DEFAULT_SYSTEM
    return ALIASES.get(s, s)


def system_dir(system: str | None = None) -> Path:
    return SYSTEMS / system_id(system)


def _sub(name: str):
    def f(system: str | None = None, *parts: str) -> Path:
        return system_dir(system).joinpath(name, *parts)
    f.__name__ = name
    f.__doc__ = f"data/systems/<system>/{name}/<parts...>"
    return f


raw = _sub("raw")
inputs = _sub("inputs")
observed = _sub("observed")
runs = _sub("runs")
metrics = _sub("metrics")
bundles = _sub("bundles")


def all_systems() -> list[str]:
    return sorted(p.parent.name for p in SYSTEMS.glob("*/system.yaml"))


def system_config(system: str | None = None) -> dict:
    import yaml
    return yaml.safe_load((system_dir(system) / "system.yaml").read_text(encoding="utf-8"))


def find_gtfs_zips(safe_feed: str) -> list[Path]:
    """Every downloaded zip of one feed, in any system's raw/gtfs/ (file names start with the feed id)."""
    return list(SYSTEMS.glob(f"*/raw/gtfs/{safe_feed}_*.zip"))


def system_for_feed(feed_id: str) -> str | None:
    """The system whose system.yaml lists this static feed."""
    for s in all_systems():
        if system_config(s).get("static_feed") == feed_id:
            return s
    return None

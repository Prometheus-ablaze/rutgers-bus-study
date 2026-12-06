"""Compares each system's raw/ folder with its raw/manifest.json (the files the project was built from).

    .venv/Scripts/python engine/checks/check_raw.py               every system
    .venv/Scripts/python engine/checks/check_raw.py rutgers-nb    one system
    .venv/Scripts/python engine/checks/check_raw.py --update rutgers-nb
        record files now on disk into the manifest (new files get source "unknown": fill it in by hand)

Prints ok / MISSING / DIFFERENT per file, and lists files on disk the manifest doesn't know.
How to get missing files: engine/docs/guides/download_raw_data.md. Exit code 1 if a required file is missing.
"""
from __future__ import annotations

import hashlib
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import paths  # noqa: E402

SKIP = {"manifest.json", "download_log.jsonl"}


def sha256(p: Path) -> str:
    h = hashlib.sha256()
    with p.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def on_disk(raw: Path) -> dict[str, Path]:
    return {p.relative_to(raw).as_posix(): p for p in raw.rglob("*") if p.is_file() and p.name not in SKIP}


def check(system: str) -> int:
    raw = paths.raw(system)
    mf = raw / "manifest.json"
    if not mf.exists():
        print(f"{system}: no raw/manifest.json")
        return 0
    files = json.loads(mf.read_text(encoding="utf-8"))["files"]
    disk = on_disk(raw)
    missing_required = 0
    print(f"{system}")
    for rel, e in files.items():
        need = "required" if e.get("required_for") else "optional"
        p = disk.pop(rel, None)
        if p is None:
            state = "MISSING"
            missing_required += bool(e.get("required_for"))
        elif p.stat().st_size != e["bytes"] or sha256(p) != e["sha256"]:
            state = "DIFFERENT"
        else:
            state = "ok"
        extra = f"  needed for: {', '.join(e['required_for'])}" if e.get("required_for") and state != "ok" else ""
        print(f"  {state:9} {need:8} {rel}{extra}")
    for rel in disk:
        print(f"  {'EXTRA':9} {'':8} {rel}  (not in manifest; --update records it)")
    return missing_required


def update(system: str) -> None:
    raw = paths.raw(system)
    mf = raw / "manifest.json"
    doc = json.loads(mf.read_text(encoding="utf-8")) if mf.exists() else {"system": paths.system_id(system), "files": {}}
    for rel, p in sorted(on_disk(raw).items()):
        e = doc["files"].setdefault(rel, {"source": "unknown", "fetched_by": "unknown", "required_for": []})
        e["bytes"], e["sha256"] = p.stat().st_size, sha256(p)
    mf.write_text(json.dumps(doc, indent=1) + "\n", encoding="utf-8")
    print(f"wrote {mf.relative_to(paths.ROOT).as_posix()} ({len(doc['files'])} files)")


if __name__ == "__main__":
    args = sys.argv[1:]
    if args[:1] == ["--update"]:
        for s in args[1:] or paths.all_systems():
            update(s)
        sys.exit(0)
    bad = sum(check(s) for s in (args or paths.all_systems()))
    print(f"\n{bad} required file(s) missing" if bad else "\nno required file missing")
    sys.exit(1 if bad else 0)

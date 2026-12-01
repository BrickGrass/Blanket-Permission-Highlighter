import argparse
import json
import shutil
import os
import time
from datetime import datetime
from pathlib import Path

VALID_TARGETS = ["chrome", "firefox", "opera"]
ROOT = Path(__file__).parent
SRC_DIR = ROOT / "src"


def parse_args():
    parser = argparse.ArgumentParser(description="Build browser extension packages.")
    parser.add_argument("target", choices=(*VALID_TARGETS, "all"),
                        help="Target browser to build (or 'all' for both)")
    parser.add_argument("-w", "--watch", action="store_true",
                        help="Rebuild automatically when files in src/ change")

    return parser.parse_args()

def build(target: str) -> None:
    out_dir = ROOT / "dist" / target

    if out_dir.exists():
        shutil.rmtree(out_dir)

    shutil.copytree(SRC_DIR, out_dir)

    base_manifest = json.loads((SRC_DIR / "manifest.base.json").read_text("utf-8"))
    target_manifest = json.loads((SRC_DIR / f"manifest.{target}.json").read_text("utf-8"))

    merged = {**base_manifest, **target_manifest}
    (out_dir / "manifest.json").write_text(
        json.dumps(merged, indent=2) + "\n",
        encoding="utf-8")

    for fragment in out_dir.glob("manifest.*.json"):
        fragment.unlink()

    timestamp = datetime.now().strftime("%H:%M:%S")
    print(f"[{timestamp}] Built {target} -> dist/{target}")


def get_src_snapshot() -> dict[Path, float]:
    """Return a mapping of file paths to last-modified timestamps."""
    files = list(SRC_DIR.rglob("*")) + list(ROOT.glob("manifest.*.json"))
    return {p: p.stat().st_mtime for p in files if p.is_file()}


def watch(targets: list[str]) -> None:
    print(f"Watching {SRC_DIR}/ for {', '.join(targets)} changes (Ctrl+C to stop)...")
    last_snapshot = get_src_snapshot()

    try:
        while True:
            time.sleep(0.5)
            current_snapshot = get_src_snapshot()
            if current_snapshot != last_snapshot:
                last_snapshot = current_snapshot
                for target in targets:
                    build(target)
    except KeyboardInterrupt:
        print("\nStopped watching.")

def main():
    args = parse_args()

    targets = VALID_TARGETS if args.target == "all" else [args.target]

    for target in targets:
        build(target)

    if args.watch:
        watch(targets)


if __name__ == "__main__":
    main()
#!/usr/bin/env python3
"""Assemble the single-file 日序.html from src/ sources.

Usage:
  python tools/build.py            # write 01-日序/日序.html
  python tools/build.py --out build/日序.html
  python tools/build.py --check    # build to a temp file and syntax-check JS with node
"""
from __future__ import annotations

import argparse
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
APP_DIR = ROOT
SRC = APP_DIR / "src"
PWA_SRC = SRC / "pwa"


def read(path: Path) -> str:
    return path.read_text(encoding="utf-8")


def build_html() -> str:
    template = read(SRC / "index.template.html")
    css_files = sorted(SRC.glob("*.css"))
    if (SRC / "css").exists():
        css_files += sorted((SRC / "css").glob("*.css"))
    js_files = sorted((SRC / "js").glob("*.js"))
    if not css_files:
        raise SystemExit("no CSS sources found under src/")
    if not js_files:
        raise SystemExit("no JS sources found under src/js/")

    css = "\n\n".join(p.read_text(encoding="utf-8").strip("\n") for p in css_files)
    js = "\n\n".join(p.read_text(encoding="utf-8").strip("\n") for p in js_files)
    # Keep the assembled script self-contained inside one IIFE.
    js = "(function(){\n  'use strict';\n\n" + js + "\n})();"
    # Inline safety: these sequences would prematurely close their HTML tags.
    css = css.replace("</style", "<\\/style")
    js = js.replace("</script", "<\\/script")
    html = template.replace("/*__STYLES__*/", css).replace("/*__APP_JS__*/", js)
    if "/*__STYLES__*/" in html or "/*__APP_JS__*/" in html:
        raise SystemExit("template placeholders were not replaced")
    return html


def find_node() -> str | None:
    node = shutil.which("node")
    if not node:
        # The workspace's bundled runtime may be present even if node is not on PATH.
        candidates = [
            Path(r"C:\Users\Z\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe"),
        ]
        node = next((str(p) for p in candidates if p.exists()), None)
    return node


def check_js(script: str) -> bool:
    node = find_node()
    if not node:
        print("node not found; skipped JS syntax check", file=sys.stderr)
        return True
    # Keep the check file inside the project so sandboxed runs never need OS temp.
    f = ROOT / ".build-check.js"
    f.write_text(script, encoding="utf-8")
    try:
        r = subprocess.run([node, "--check", str(f)], capture_output=True, text=True)
    finally:
        try:
            f.unlink()
        except OSError:
            pass
    if r.returncode != 0:
        print(r.stderr, file=sys.stderr)
        return False
    return True


def copy_pwa_assets(out_dir: Path) -> None:
    """Copy static PWA files (manifest, service worker, icons) beside the built HTML."""
    if not PWA_SRC.exists():
        return
    shutil.copytree(PWA_SRC, out_dir, dirs_exist_ok=True)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=str(APP_DIR / "日序.html"))
    ap.add_argument("--check", action="store_true")
    args = ap.parse_args()
    html = build_html()
    out = Path(args.out)
    if not out.is_absolute():
        out = APP_DIR / out
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(html, encoding="utf-8", newline="\n")
    copy_pwa_assets(out.parent)
    print(f"built {out} ({out.stat().st_size} bytes)")
    if args.check:
        m = re.search(r"<script>\n(.*?)\n</script>", html, re.S)
        if not m:
            print("built HTML has no inline app script", file=sys.stderr)
            return 1
        if not check_js(m.group(1)):
            return 1
        print("JS syntax OK")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

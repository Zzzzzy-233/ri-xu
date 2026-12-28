#!/usr/bin/env python3
"""Static checks for the generated 日序 single-file app."""
from __future__ import annotations

import re
import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))
import build  # noqa: E402


def main() -> int:
    html = build.build_html()
    checks = []
    checks.append(("template placeholders replaced", "/*__STYLES__*/" not in html and "/*__APP_JS__*/" not in html))
    checks.append(("one inline style block", len(re.findall(r"<style[^>]*>", html)) == 1))
    checks.append(("one inline app script", len(re.findall(r"<script>", html)) == 1))
    checks.append(("unified phone seed", "rixuStateSeed" in html and "stateSeed.id='rixuStateSeed'" in html))
    checks.append(("schema version 5", re.search(r"SCHEMA_VERSION\s*=\s*5", html) is not None))
    checks.append(("state merge path", "mergeStates(collectState(),remote.raw)" in html and "mergeStates(collectState(),remoteRaw)" in html))
    checks.append(("no direct legacy localStorage API", len(re.findall(r"localStorage\.(getItem|setItem|removeItem)", html)) <= 1))
    checks.append(("PWA manifest linked", '<link rel="manifest" href="manifest.webmanifest">' in html))
    checks.append(("PWA service worker registration", "serviceWorker.register('./sw.js'" in html))
    checks.append(("PWA install UI", 'id="installBtn"' in html and 'id="pwaInstallRow"' in html))
    manifest_path = build.PWA_SRC / "manifest.webmanifest"
    sw_path = build.PWA_SRC / "sw.js"
    try:
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
        checks.append(("PWA manifest", manifest.get("start_url") == "./日序.html" and manifest.get("display") == "standalone" and len(manifest.get("icons", [])) >= 3))
        icon_ok = all((build.PWA_SRC / icon["src"]).exists() for icon in manifest.get("icons", []))
    except Exception:
        icon_ok = False
        checks.append(("PWA manifest", False))
    checks.append(("PWA icons present", icon_ok))
    checks.append(("PWA service worker present", sw_path.exists()))
    if sw_path.exists():
        sw_text = sw_path.read_text(encoding="utf-8")
        checks.append(("PWA SW caches app shell", "日序.html" in sw_text and "notificationclick" in sw_text and "fetch" in sw_text))
        checks.append(("PWA SW syntax", build.check_js(sw_text)))
    script = re.search(r"<script>\n(.*?)\n</script>", html, re.S)
    checks.append(("inline script extractable", script is not None))
    if script:
        checks.append(("JS syntax", build.check_js(script.group(1))))
    node = build.find_node()
    if node:
        core_test = ROOT / "tests" / "core.test.js"
        result = subprocess.run([node, str(core_test)], capture_output=True, text=True)
        checks.append(("core logic tests", result.returncode == 0))
    else:
        print("SKIP  core logic tests (node not found)")
    failed = [name for name, ok in checks if not ok]
    for name, ok in checks:
        print(("PASS" if ok else "FAIL") + "  " + name)
    return 1 if failed else 0


if __name__ == "__main__":
    raise SystemExit(main())

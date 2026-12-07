"""Register the two local download tools and refresh asset URLs."""

from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import json

root = Path(__file__).resolve().parent / "dist"
catalog = root / "toolspace-catalog.json"
entries = json.loads(catalog.read_text(encoding="utf-8"))
new = [
    {"name": "YouTube Video Downloader", "category": "Social", "href": "/tools/youtube-video-downloader/", "description": "Save a YouTube video or Short from its link using the local helper.", "icon": "/tool-marks/youtube-video-downloader.svg"},
    {"name": "Instagram Post & Reel Downloader", "category": "Social", "href": "/tools/instagram-post-downloader/", "description": "Save media from a public Instagram post or reel link using the local helper.", "icon": "/tool-marks/instagram-post-downloader.svg"},
]
known = {entry["href"] for entry in entries}
entries.extend(entry for entry in new if entry["href"] not in known)
entries.sort(key=lambda entry: entry["name"].casefold())
catalog.write_text(json.dumps(entries, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

files = [root / "toolspace-local.js", root / "sw.js", *root.rglob("*.html")]
def update(path):
    data = path.read_bytes()
    changed = data.replace(b"toolspace-local.js?v=21", b"toolspace-local.js?v=22").replace(b"toolspace-local.css?v=21", b"toolspace-local.css?v=22")
    if changed != data:
        path.write_bytes(changed)
        return 1
    return 0

with ThreadPoolExecutor(max_workers=8) as pool:
    print(f"Updated {sum(pool.map(update, files))} asset references; {len(entries)} catalog tools")

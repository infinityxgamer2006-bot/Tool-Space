"""Local Toolspace preview server and link downloader."""

from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit
import base64
import json
import os
import re
import sys
import tempfile
import zipfile

import yt_dlp


ROOT = Path(__file__).resolve().parent / "dist"
HOSTS = {
    "youtube": {"youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be"},
    "instagram": {"instagram.com", "www.instagram.com"},
}
MAX_BYTES = 150 * 1024 * 1024


class Handler(SimpleHTTPRequestHandler):
    extensions_map = {
        **SimpleHTTPRequestHandler.extensions_map,
        ".css": "text/css; charset=utf-8",
        ".html": "text/html; charset=utf-8",
        ".js": "text/javascript; charset=utf-8",
        ".json": "application/json; charset=utf-8",
        ".mjs": "text/javascript; charset=utf-8",
        ".svg": "image/svg+xml",
        ".txt": "text/plain; charset=utf-8",
        ".wasm": "application/wasm",
        ".webmanifest": "application/manifest+json",
        ".woff2": "font/woff2",
    }

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def log_message(self, format, *args):
        # A detached Windows preview has no reliable stderr stream.
        pass

    def do_GET(self):
        if self.path == "/healthz":
            self._send_healthz(head_only=False)
            return
        super().do_GET()

    def do_HEAD(self):
        if self.path == "/healthz":
            self._send_healthz(head_only=True)
            return
        super().do_HEAD()

    def _send_healthz(self, head_only):
        body = b"ok\n"
        self.send_response(200)
        self.send_header("Content-Type", "text/plain; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        if not head_only:
            self.wfile.write(body)

    def do_POST(self):
        if self.path != "/api/download":
            self.send_error(404)
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if not 0 < length <= 4096:
                raise ValueError("Enter a valid media link.")
            request = json.loads(self.rfile.read(length))
            platform = request.get("platform")
            url = request.get("url", "").strip()
            parsed = urlsplit(url)
            if platform not in HOSTS or parsed.scheme != "https" or parsed.hostname not in HOSTS[platform] or parsed.username or parsed.password:
                raise ValueError("Paste a valid YouTube or Instagram link for this tool.")
            if platform == "instagram" and not re.match(r"^/(?:p|reel|reels|tv)/[A-Za-z0-9_-]+/?$", parsed.path):
                raise ValueError("Use a link to an Instagram post or reel.")
            if platform == "youtube" and not (parsed.hostname == "youtu.be" or parsed.path.startswith(("/watch", "/shorts/", "/live/"))):
                raise ValueError("Use a link to a YouTube video or Short.")
            self.download_media(url, platform)
        except (ValueError, json.JSONDecodeError) as error:
            self.respond_error(400, str(error))
        except Exception as error:
            print(f"Download failed: {error}", flush=True)
            self.respond_error(422, self._friendly_download_error(error))

    @staticmethod
    def _friendly_download_error(error):
        msg = str(error).lower()
        if "not a bot" in msg or "sign in to confirm" in msg or "login required" in msg or "cookies" in msg or "rate-limit" in msg:
            return "This download was temporarily rate-limited by the platform. Please try again in a few minutes."
        if "js challenge" in msg or "javascript runtime" in msg or "ejs" in msg:
            return "Video extraction is temporarily unavailable. Please try again shortly."
        return "This link could not be downloaded. It may be private, restricted, or temporarily unavailable."

    def do_OPTIONS(self):
        if self.path != "/api/download":
            self.send_error(404)
            return
        self.send_response(204)
        self.send_header("Access-Control-Allow-Methods", "POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()

    def end_headers(self):
        if self.path == "/api/download":
            origin = self.headers.get("Origin")
            allowed_origin = os.environ.get("ALLOWED_ORIGIN")
            if allowed_origin:
                self.send_header("Access-Control-Allow-Origin", allowed_origin)
            elif origin in {"http://127.0.0.1:19766", "http://localhost:19766"}:
                self.send_header("Access-Control-Allow-Origin", origin)
                self.send_header("Vary", "Origin")
            self.send_header("Access-Control-Expose-Headers", "Content-Disposition")
        super().end_headers()

    def respond_error(self, status, message):
        body = json.dumps({"error": message}).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def download_media(self, url, platform):
        with tempfile.TemporaryDirectory(prefix="toolspace-") as directory:
            media_dir = Path(directory) / "media"
            media_dir.mkdir()
            options = {
                "outtmpl": str(media_dir / "%(title).80s-%(id)s.%(ext)s"),
                "format": "bestvideo[ext=mp4][height<=720]+bestaudio[ext=m4a]/best[ext=mp4][height<=720]/best[height<=720]/best",
                "merge_output_format": "mp4",
                "noplaylist": platform == "youtube",
                "playlistend": 10,
                "max_filesize": MAX_BYTES,
                "quiet": True,
                "no_warnings": True,
                "restrictfilenames": True,
                "socket_timeout": 20,
                "js_runtimes": {"deno": {}, "node": {}},
            }
            if pot_url := os.environ.get("YTDLP_POT_URL", "").strip():
                options["extractor_args"] = {
                    "youtubepot-bgutilhttp": {"base_url": [pot_url]},
                    "youtube": {"player_client": ["mweb", "web", "tv"]},
                }
            if proxy := os.environ.get("YTDLP_PROXY", "").strip():
                options["proxy"] = proxy
            if cookies_raw := os.environ.get("YTDLP_COOKIES", "").strip():
                cookies_path = Path(directory) / "cookies.txt"
                cookies_path.write_text(cookies_raw, encoding="utf-8")
                options["cookiefile"] = str(cookies_path)
            elif cookies_b64 := os.environ.get("YTDLP_COOKIES_B64", "").strip():
                cookies_path = Path(directory) / "cookies.txt"
                cookies_path.write_bytes(base64.b64decode(cookies_b64))
                options["cookiefile"] = str(cookies_path)
            elif cookies_file := os.environ.get("YTDLP_COOKIES_FILE", "").strip():
                options["cookiefile"] = cookies_file

            with yt_dlp.YoutubeDL(options) as client:
                client.download([url])
            files = [file for file in media_dir.iterdir() if file.is_file() and not file.name.endswith(('.part', '.ytdl'))]
            if not files:
                raise ValueError("No downloadable media was found at this link.")
            if sum(file.stat().st_size for file in files) > MAX_BYTES:
                raise ValueError("This download exceeds the 150 MB local limit.")
            if len(files) == 1:
                result = files[0]
                filename = result.name
                content_type = "application/octet-stream"
            else:
                result = Path(directory) / "instagram-post.zip"
                with zipfile.ZipFile(result, "w", zipfile.ZIP_DEFLATED) as archive:
                    for file in files:
                        archive.write(file, file.name)
                filename = result.name
                content_type = "application/zip"
            self.send_response(200)
            self.send_header("Content-Type", content_type)
            self.send_header("Content-Length", str(result.stat().st_size))
            self.send_header("Content-Disposition", f'attachment; filename="{filename}"')
            self.end_headers()
            with result.open("rb") as source:
                while chunk := source.read(1024 * 1024):
                    self.wfile.write(chunk)


if __name__ == "__main__":
    host = os.environ.get("HOST") or ("0.0.0.0" if "PORT" in os.environ else "127.0.0.1")
    port = int(sys.argv[1]) if len(sys.argv) > 1 else int(os.environ.get("PORT", "19766"))
    print(f"Toolspace helper available at http://{host}:{port}", flush=True)
    ThreadingHTTPServer((host, port), Handler).serve_forever()

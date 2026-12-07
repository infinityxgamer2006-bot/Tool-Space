# Toolspace link download tools

The YouTube and Instagram pages need the Toolspace Python server because a static file server cannot fetch media from those platforms directly.

To run the site and download tools together:

```powershell
python -m pip install -r requirements-toolspace.txt
python toolspace_server.py 19766
```

Open `http://127.0.0.1:19766/tools/youtube-video-downloader/` or `http://127.0.0.1:19766/tools/instagram-post-downloader/`. The server accepts supported platform links and saves the resulting file through the browser. Instagram posts with multiple files are packaged as a ZIP.

A static host such as GitHub Pages cannot run this Python server, so these two download forms require a backend if the site is deployed there.

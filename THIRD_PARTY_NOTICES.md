# Third-party runtime notices

Animation Studio's Story Bible, shared N+1 keyframe workflow and scene prompt structure are adapted from [Muse-animated-short-film](https://github.com/sonlovinbot/Muse-animated-short-film). The application implements its own Electron UI, persistence, job management and rendering; it does not execute that repository's scripts or claim its first/last-frame tooling is available through the Muse adapter.

MIT License

Copyright (c) 2026 Đặng Hữu Sơn (sonlovinbot)

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

Electron (MIT), React (MIT), Vite (MIT), better-sqlite3 (MIT), sharp (Apache-2.0), libvips (LGPL-2.1-or-later), Zod (MIT), Lucide (ISC), Manrope and Be Vietnam Pro fonts (SIL OFL 1.1). Package license files are distributed with their runtime packages where applicable.

Optional Muse local companion vendors muse2api (MIT), copyright 2026 MUSE2API Authors, from https://github.com/czg86389-hub/muse2api at commit b84ecba0e3e09bd77175ea49151a590c2b8d2c63. Its license is included at muse-local/upstream/LICENSE. The Windows wrapper, admin UI and Chromium/CDP hardening differ from upstream; see muse-local/UPSTREAM.md. The one-click path bundles CPython 3.13.7 (PSF license) and pinned Python dependencies using PyInstaller 6.20.0 (GPL with bootloader exception). License texts are included in muse-runtime/_internal/licenses. The advanced manual launcher downloads dependencies into a separate virtual environment. This experimental proxy is not an official Meta/Muse API or affiliated with its service provider.

FFmpeg and FFprobe binaries from ffmpeg-static / ffprobe-static are redistributed unmodified. These Windows builds include GPL codecs (including libx264); the binaries are GPL licensed, not assumed LGPL. Preserve the accompanying licenses and source/build references. See https://ffmpeg.org/legal.html and https://github.com/eugeneware/ffmpeg-static and https://github.com/descriptinc/ffmpeg-ffprobe-static for build/source information. A distributor must fulfill the applicable source provision obligations before public distribution. This project has not received a legal redistribution audit or code-signing certificate.

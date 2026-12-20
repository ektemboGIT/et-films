<p align="center"><img src="web/icon-512.png" width="120" alt="ET Films logo"></p>

# ET Films

**My own streaming app, built on the Stremio addon protocol.** A dark, poster-led, installable web app (PWA) plus my own addon back end, running on Cloudflare's edge. It serves only open-licensed films.

**Live app:** https://et-films.pages.dev · **My addon:** https://open-films-addon.edsontembo0771.workers.dev/manifest.json

| Part | What it is | Hosting |
|---|---|---|
| [`web/`](web/) | Single-page PWA: home screen, details sheet, HTML5 player, "+ Addon" | Cloudflare Pages |
| [`worker/`](worker/) | Dependency-free Stremio addon: manifest, catalog, meta, stream | Cloudflare Workers |

Both deploy automatically on every push to `main` (Cloudflare's GitHub integration).

---

## How it works

```
 iPhone / PC browser
 ┌──────────────────────────────┐      GET /manifest.json            ┌─────────────────────────────┐
 │ ET Films PWA (et-films.      │ ───────────────────────────────▶  │ Open Films addon            │
 │ pages.dev)                   │      GET /catalog/movie/…json      │ (Cloudflare Worker)         │
 │  • service worker (offline)  │ ◀───────────────────────────────  │  JSON + CORS headers        │
 │  • <video playsinline>       │      GET /stream/movie/<id>.json   └─────────────────────────────┘
 └──────────────┬───────────────┘
                │ HTTPS range requests (video bytes never touch my servers)
                ▼
        archive.org (.mp4)
```

### 1. The Stremio addon protocol

An addon is just **an HTTP server that answers a few GET routes with JSON**. No SDK, database or persistent connection. URLs follow `/{resource}/{type}/{id}.json`:

| Route | Returns | Used for |
|---|---|---|
| `/manifest.json` | id, name, `resources`, `types`, `catalogs`, `idPrefixes` | What the addon can do (read once, at install) |
| `/catalog/movie/openfilms.json` | `{ metas: [...] }`: id, name, **poster** | A row of poster tiles |
| `/meta/movie/openfilms:sintel.json` | `{ meta: {...} }`: description, background, runtime, genres | The details page |
| `/stream/movie/openfilms:sintel.json` | `{ streams: [...] }`: `url` **or** `infoHash` + `fileIdx` | The playable sources |

`idPrefixes: ["openfilms:"]` tells clients to ask this addon only about its own ids. Because the protocol is open, the **"+ Addon"** button works with *any* Stremio addon's manifest URL: the app reads its `catalogs` and draws them as new rows.

### 2. CORS

The app (`et-films.pages.dev`) and the addon (`…workers.dev`) are different **origins**. By default a browser blocks JavaScript from reading responses from another origin. The Worker opts in by sending `Access-Control-Allow-Origin: *` on every response, and answers `OPTIONS` preflight requests with `204`. That is also how Stremio's own web app (`web.stremio.com`) can use any addon.

### 3. Direct vs torrent streams (the teaching point)

Every film has two streams on purpose:

- **Direct**: a plain `https://…mp4` URL. The `<video>` element fetches it with HTTP **range requests** (`Accept-Ranges: bytes`), so it can seek without downloading everything. Plays everywhere, including iPhone Safari, inline thanks to `playsinline`.
- **Torrent**: only an `infoHash` (SHA-1 of the torrent's `info` dictionary) plus `fileIdx` (which file inside the torrent is the video). Browsers can't speak BitTorrent. Stremio's desktop/Android apps run a local **streaming server** that joins the swarm and re-serves the file over HTTP. iOS has no such server, so ET Films shows **"Needs streaming server"**: the same reason Stremio on iPhone says *"Streaming server is not available"*.

The addon never touches video bytes. It only hands out **pointers**, and the client decides what it can play.

### 4. PWA: manifest + service worker

- **`manifest.webmanifest`**: name, icons, `display: standalone` and theme colours. This is what makes Chrome/Edge show an **Install** prompt (the app catches `beforeinstallprompt` to show its own Install button), and what iOS uses for **Share → Add to Home Screen** (plus the 180 px `apple-touch-icon.png`).
- **`sw.js`**: a service worker caches the app shell (`etfilms-vN`), so the app opens instantly and works offline. It is network-first for the app's own files and never intercepts addon calls or video. Bumping `CACHE` on each release makes installed copies update.

---

## Project structure

```
web/
  index.html            The whole app: markup, styles, and the addon-protocol client
  sw.js                 Service worker (app-shell cache)
  manifest.webmanifest  PWA manifest
  icon.svg              Logo source (vector); PNG icons are rendered from it
worker/
  src/index.js          Router + protocol (manifest/catalog/meta/stream), CORS, install page
  src/films.js          Catalog data: verified URLs, posters, infoHashes, licenses
  test/worker.test.js   Route tests (node --test)
  wrangler.toml         Worker config
```

## Run locally

```bash
cd worker
npm test              # 6 test groups, no dependencies
npx wrangler dev      # addon at http://localhost:8787/manifest.json
```

For the front end, serve `web/` with any static server (`npx serve web`). Leave `ADDON_URL` blank in `web/index.html` to use the built-in film list.

## Content and licenses

Only legal, open-licensed or public-domain content.

- *Big Buck Bunny* (2008), *Sintel* (2010), *Tears of Steel* (2012): © Blender Foundation, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/), www.blender.org.
- Video files hosted by the [Internet Archive](https://archive.org). Torrents are the official [WebTorrent](https://webtorrent.io/free-torrents) demo torrents. Big Buck Bunny poster via Wikimedia Commons.
- Code: [MIT](LICENSE).

## Roadmap

- [x] Real posters and background art from the addon's `meta`
- [ ] More public-domain films, auto-loaded from the Internet Archive API
- [ ] Search (Stremio `search` extra on the catalog)
- [ ] "Continue watching" row (playback position in `localStorage`)
- [ ] Optional Stremio account login to show my library

---

## Resume / LinkedIn blurb

> **ET Films: personal streaming app on the Stremio addon protocol** · [et-films.pages.dev](https://et-films.pages.dev) · [GitHub](https://github.com/ektemboGIT/et-films)
>
> Built an installable, iPhone-first streaming web app (PWA) and its back end from scratch. The back end is a dependency-free Stremio addon running as a Cloudflare Worker that serves catalog, metadata and stream JSON with CORS. The front end is vanilla JS: it consumes any Stremio addon by manifest URL, plays HTTPS streams inline with HTML5 video, and caches its shell with a service worker for offline start. It deliberately contrasts direct HTTPS streams with BitTorrent infoHash streams to show why the latter need a streaming server (unavailable on iOS). CI/CD through Cloudflare's GitHub integration, with route tests on Node's built-in test runner. Open-licensed content only.
>
> *Skills: JavaScript, HTTP/REST & CORS, Cloudflare Workers & Pages, PWAs/service workers, HTML5 video, CI/CD, Git/GitHub.*

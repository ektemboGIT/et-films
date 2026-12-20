// Open Films: a dependency-free Stremio addon running as a Cloudflare Worker.
//
// A Stremio addon is just an HTTP server that answers a few GET routes with JSON:
//   /manifest.json                     what the addon is and what it can do
//   /catalog/{type}/{catalogId}.json   lists of items (the rows on Stremio's Board/Discover)
//   /meta/{type}/{id}.json             details for one item (the details page)
//   /stream/{type}/{id}.json           playable sources for one item
// Stremio clients (desktop, Android, web.stremio.com) fetch these from the browser,
// so every response needs CORS headers.

import { FILMS, findFilm } from './films.js';
import { isArchiveId, searchArchive, getArchiveMeta, getArchiveStreams } from './archive.js';

const CATALOG_ID = 'openfilms';
const ARCHIVE_CATALOG_ID = 'archive-classics';
const ID_PREFIX = 'openfilms:';

const MANIFEST = {
  id: 'org.openfilms.addon',
  version: '1.1.0',
  name: 'Open Films',
  description:
    'Open-licensed films only: Blender Foundation open movies (CC BY, with Direct and BitTorrent streams) ' +
    'and thousands of public-domain classics from the Internet Archive. Searchable.',
  logo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/c/c5/Big_buck_bunny_poster_big.jpg/250px-Big_buck_bunny_poster_big.jpg',
  resources: ['catalog', 'meta', 'stream'],
  types: ['movie'],
  // Only ask us for meta/streams of ids we own. Without this, Stremio would call
  // /stream for every movie the user opens (IMDb ids like tt1254207).
  idPrefixes: [ID_PREFIX],
  // `extra` declares optional catalog arguments. Clients send them as an extra
  // path segment: /catalog/movie/archive-classics/search=nosferatu&skip=50.json
  catalogs: [
    { type: 'movie', id: CATALOG_ID, name: 'Open Films', extra: [{ name: 'search' }] },
    { type: 'movie', id: ARCHIVE_CATALOG_ID, name: 'Public Domain Classics', extra: [{ name: 'search' }, { name: 'skip' }] },
  ],
  behaviorHints: { configurable: false, configurationRequired: false },
};

// Public trackers plus DHT, so the streaming server can find peers for the torrents.
const TRACKERS = [
  'tracker:udp://tracker.opentrackr.org:1337/announce',
  'tracker:udp://tracker.openbittorrent.com:6969/announce',
  'tracker:udp://explodie.org:6969/announce',
];

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
  'Access-Control-Allow-Headers': '*',
};

function json(data, { status = 200, maxAge = 3600 } = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': `public, max-age=${maxAge}`,
      ...CORS_HEADERS,
    },
  });
}

function notFound(message = 'Not found') {
  return json({ error: message }, { status: 404, maxAge: 60 });
}

// Catalog entries are "meta previews": just enough to draw a poster tile.
function toMetaPreview(film) {
  return {
    id: film.id,
    type: 'movie',
    name: film.name,
    poster: film.poster,
    posterShape: 'poster',
    releaseInfo: String(film.year),
    description: film.description,
  };
}

// The full meta object powers the details page.
function toMeta(film) {
  return {
    ...toMetaPreview(film),
    background: film.poster,
    runtime: film.runtime,
    genres: film.genres,
    director: film.director,
    description: `${film.description}\n\n${film.license}`,
  };
}

function toStreams(film) {
  return [
    {
      // 1) Direct: a plain HTTPS URL. Any player can open it, including the
      //    iPhone browser, because no Stremio streaming server is involved.
      name: 'Open Films\nDirect',
      title: `Direct HTTPS · ${film.direct.label}\nInternet Archive`,
      url: film.direct.url,
    },
    {
      // 2) Torrent: only an infoHash. Stremio hands this to its local streaming
      //    server, which joins the swarm and re-serves the file over HTTP. Where that
      //    server doesn't run (iPhone, plain web), playback fails with
      //    "Streaming server is not available".
      name: 'Open Films\nTorrent',
      title: `BitTorrent · ${film.torrent.label}\nNeeds Stremio's streaming server`,
      infoHash: film.torrent.infoHash,
      fileIdx: film.torrent.fileIdx,
      sources: [...TRACKERS, `dht:${film.torrent.infoHash}`],
    },
  ];
}

// "/meta/movie/openfilms%3Asintel.json" -> "openfilms:sintel"
function idFromSegment(segment) {
  try {
    return decodeURIComponent(segment.replace(/\.json$/, ''));
  } catch {
    return null;
  }
}

function landingPage(origin) {
  const manifestUrl = `${origin}/manifest.json`;
  const webInstall = `https://web.stremio.com/#/addons?addon=${encodeURIComponent(manifestUrl)}`;
  const appInstall = manifestUrl.replace(/^https?:/, 'stremio:');
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Open Films · Stremio addon</title>
<style>
  body{font:16px/1.5 system-ui,sans-serif;background:#0d0d12;color:#eee;margin:0;padding:24px;max-width:640px}
  a.btn{display:block;text-align:center;padding:14px;margin:12px 0;border-radius:12px;background:#7b5bf5;color:#fff;text-decoration:none;font-weight:600}
  a.alt{background:#2a2a35}
  code{word-break:break-all;background:#1c1c24;padding:2px 6px;border-radius:6px}
</style></head><body>
<h1>Open Films</h1>
<p>${MANIFEST.description}</p>
<a class="btn" href="${webInstall}">Install in Stremio Web</a>
<a class="btn alt" href="${appInstall}">Install in the Stremio app</a>
<p>Manifest URL: <code>${manifestUrl}</code></p>
<p>Films: ${FILMS.map((f) => f.name).join(', ')}.</p>
</body></html>`;
  return new Response(html, {
    headers: { 'Content-Type': 'text/html; charset=utf-8', ...CORS_HEADERS },
  });
}

export async function handleRequest(request) {
  if (request.method === 'OPTIONS') {
    // CORS preflight: the browser asks "may I call you?" before some requests.
    return new Response(null, { status: 204, headers: { ...CORS_HEADERS, 'Access-Control-Max-Age': '86400' } });
  }
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return json({ error: 'Method not allowed' }, { status: 405, maxAge: 0 });
  }

  const url = new URL(request.url);
  const parts = url.pathname.split('/').filter(Boolean);

  if (parts.length === 0) return landingPage(url.origin);
  if (parts.length === 1 && parts[0] === 'manifest.json') return json(MANIFEST);

  const [resource, type, rawId] = parts;
  if (parts.length < 3 || type !== 'movie') return notFound();

  if (resource === 'catalog') {
    // Extra args arrive as a 4th path segment: "search=the%20kid&skip=50.json".
    const catalogId = rawId.replace(/\.json$/, '');
    const extra = new URLSearchParams(parts[3] ? parts[3].replace(/\.json$/, '') : '');
    const search = (extra.get('search') || '').trim();
    const skip = Math.max(0, Number(extra.get('skip')) || 0);

    if (catalogId === CATALOG_ID) {
      // Small fixed list: filter by name, and there is never a second page.
      const q = search.toLowerCase();
      const films = q ? FILMS.filter((f) => f.name.toLowerCase().includes(q)) : FILMS;
      return json({ metas: skip > 0 ? [] : films.map(toMetaPreview) });
    }
    if (catalogId === ARCHIVE_CATALOG_ID) {
      try {
        return json({ metas: await searchArchive({ search, skip }) }, { maxAge: 6 * 3600 });
      } catch {
        return json({ metas: [], error: 'Internet Archive unavailable' }, { status: 502, maxAge: 60 });
      }
    }
    return notFound('Unknown catalog');
  }

  if (resource === 'meta' || resource === 'stream') {
    const id = idFromSegment(rawId);

    if (id && isArchiveId(id)) {
      try {
        if (resource === 'stream') return json({ streams: await getArchiveStreams(id) }, { maxAge: 6 * 3600 });
        const meta = await getArchiveMeta(id);
        return meta ? json({ meta }, { maxAge: 6 * 3600 }) : notFound('Unknown id');
      } catch {
        return json({ error: 'Internet Archive unavailable' }, { status: 502, maxAge: 60 });
      }
    }

    const film = id && findFilm(id);
    if (!film) {
      // For streams, an empty list is the polite "nothing here" answer.
      return resource === 'stream' ? json({ streams: [] }, { maxAge: 60 }) : notFound('Unknown id');
    }
    return resource === 'meta' ? json({ meta: toMeta(film) }) : json({ streams: toStreams(film) });
  }

  return notFound();
}

export default {
  fetch: handleRequest,
};

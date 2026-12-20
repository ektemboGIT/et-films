// Open Films — a learning Stremio addon running on Cloudflare Workers.
// No SDK, no dependencies: the Stremio addon protocol is just JSON over HTTP,
// so we answer four kinds of URL ourselves:
//   /manifest.json
//   /catalog/movie/openfilms.json
//   /meta/movie/<id>.json
//   /stream/movie/<id>.json

const FILMS = [
  {
    id: "openfilm:bigbuckbunny",
    name: "Big Buck Bunny",
    year: 2008,
    description: "Blender Foundation short. A giant rabbit gets revenge on three bullies. (CC BY 3.0)",
    infoHash: "dd8255ecdc7ca55fb0bbf81323d87062db1f6d1c",
    url: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4",
  },
  {
    id: "openfilm:sintel",
    name: "Sintel",
    year: 2010,
    description: "Blender Foundation short. A girl searches for her baby dragon. (CC BY 3.0)",
    infoHash: "08ada5a7a6183aae1e09d831df6748d566095a10",
    url: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/Sintel.mp4",
  },
  {
    id: "openfilm:tearsofsteel",
    name: "Tears of Steel",
    year: 2012,
    description: "Blender Foundation sci-fi short filmed in Amsterdam. (CC BY 3.0)",
    infoHash: "209c8226b299b308beaf2b9cd3fb49212dbd13ec",
    url: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/TearsOfSteel.mp4",
  },
];

const MANIFEST = {
  id: "community.openfilms.learning",
  version: "1.0.0",
  name: "Open Films (learning)",
  description: "Open-licensed Blender films, served as both direct HTTP and torrent streams.",
  resources: ["catalog", "meta", "stream"],
  types: ["movie"],
  idPrefixes: ["openfilm:"],
  catalogs: [{ type: "movie", id: "openfilms", name: "Open Films" }],
};

// Stremio Web runs on another domain, so the browser needs CORS headers to read our JSON.
function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers": "*",
      "Cache-Control": "max-age=3600",
    },
  });
}

function toMeta(f) {
  return { id: f.id, type: "movie", name: f.name, releaseInfo: String(f.year), description: f.description };
}

export default {
  async fetch(request) {
    if (request.method === "OPTIONS") return json({});

    const path = decodeURIComponent(new URL(request.url).pathname);

    if (path === "/" || path === "/manifest.json") return json(MANIFEST);

    // e.g. /stream/movie/openfilm:sintel.json  ->  resource=stream, type=movie, id=openfilm:sintel
    const m = path.match(/^\/(catalog|meta|stream)\/([^/]+)\/([^/]+?)(?:\/[^/]*)?\.json$/);
    if (!m) return json({ error: "not found" }, 404);
    const [, resource, type, id] = m;
    if (type !== "movie") return json({ metas: [], meta: null, streams: [] });

    if (resource === "catalog") {
      return json({ metas: id === "openfilms" ? FILMS.map(toMeta) : [] });
    }

    const film = FILMS.find((f) => f.id === id);

    if (resource === "meta") return json({ meta: film ? toMeta(film) : null });

    // resource === "stream"
    if (!film) return json({ streams: [] });
    return json({
      streams: [
        { name: "Direct", title: `${film.name} — HTTP (works on iPhone)`, url: film.url },
        { name: "Torrent", title: `${film.name} — BitTorrent (needs streaming server)`, infoHash: film.infoHash },
      ],
    });
  },
};

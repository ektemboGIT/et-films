# ET Films

My own streaming front end (web/, a PWA) on the Stremio addon protocol, with my own addon (worker/, a Cloudflare Worker) serving open-licensed Blender films.

- web/: deploy to Cloudflare Pages
- worker/: deploy to Cloudflare Workers, then paste its manifest URL into ADDON_URL in web/index.html

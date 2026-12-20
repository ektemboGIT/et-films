// Route tests for the Open Films addon. Run with: npm test (inside worker/)
// The Worker only uses web-standard APIs, so Node can call its fetch handler directly.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/index.js';
import { FILMS } from '../src/films.js';

const BASE = 'https://open-films-addon.example.workers.dev';

async function call(path, method = 'GET') {
  const res = await worker.fetch(new Request(BASE + path, { method }));
  const text = await res.text();
  let body = null;
  try { body = JSON.parse(text); } catch { /* HTML or empty */ }
  return { res, body, text };
}

test('manifest describes the addon and has CORS', async () => {
  const { res, body } = await call('/manifest.json');
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('access-control-allow-origin'), '*');
  assert.deepEqual(body.resources, ['catalog', 'meta', 'stream']);
  assert.deepEqual(body.idPrefixes, ['openfilms:']);
  assert.equal(body.catalogs[0].id, 'openfilms');
});

test('catalog lists every film with a poster', async () => {
  const { body } = await call('/catalog/movie/openfilms.json');
  assert.equal(body.metas.length, FILMS.length);
  for (const m of body.metas) {
    assert.match(m.id, /^openfilms:/);
    assert.match(m.poster, /^https:\/\//);
  }
});

test('catalog pagination and unknown catalogs', async () => {
  assert.deepEqual((await call('/catalog/movie/openfilms/skip=100.json')).body.metas, []);
  assert.equal((await call('/catalog/movie/nope.json')).res.status, 404);
});

test('meta and streams work with raw and URL-encoded ids', async () => {
  for (const film of FILMS) {
    for (const id of [film.id, encodeURIComponent(film.id)]) {
      const meta = (await call(`/meta/movie/${id}.json`)).body.meta;
      assert.equal(meta.name, film.name);
      assert.ok(meta.background);

      const [direct, torrent] = (await call(`/stream/movie/${id}.json`)).body.streams;
      assert.match(direct.url, /^https:\/\/.+\.mp4$/);
      assert.match(torrent.infoHash, /^[0-9a-f]{40}$/);
      assert.ok(Number.isInteger(torrent.fileIdx));
    }
  }
});

test('unknown ids: empty stream list, 404 meta', async () => {
  assert.deepEqual((await call('/stream/movie/tt1254207.json')).body.streams, []);
  assert.equal((await call('/meta/movie/openfilms:nope.json')).res.status, 404);
});

test('CORS preflight, landing page, method guard', async () => {
  const pre = (await call('/manifest.json', 'OPTIONS')).res;
  assert.equal(pre.status, 204);
  assert.equal(pre.headers.get('access-control-allow-origin'), '*');

  const home = await call('/');
  assert.match(home.res.headers.get('content-type'), /^text\/html/);
  assert.ok(home.text.includes('web.stremio.com/#/addons?addon='));

  assert.equal((await call('/manifest.json', 'POST')).res.status, 405);
});

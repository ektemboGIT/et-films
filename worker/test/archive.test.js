// Internet Archive catalog tests. archive.org is replaced by a fake fetch,
// so these run offline and check exactly what the Worker asks for.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/index.js';
import { pickVideoFiles } from '../src/archive.js';

const BASE = 'https://open-films-addon.example.workers.dev';
const realFetch = globalThis.fetch;
let requested;

const ITEMS = {
  his_girl_friday: {
    metadata: { title: 'His Girl Friday', year: '1940', runtime: '1:31:44', creator: 'Howard Hawks',
      description: 'Hilarious <b>romantic</b> comedy.', subject: 'comedy; screwball',
      licenseurl: 'http://creativecommons.org/licenses/publicdomain/' },
    files: [
      { name: 'his_girl_friday.mpeg', format: 'MPEG2' },
      { name: 'his_girl_friday.mp4', format: 'h.264', width: '640', height: '480', size: '575000000' },
      { name: 'his_girl_friday_512kb.mp4', format: '512Kb MPEG4', width: '320', height: '240', size: '401000000' },
    ],
  },
  all_rights_reserved: {
    metadata: { title: 'Not open', licenseurl: '' },
    files: [{ name: 'x.mp4', format: 'h.264' }],
  },
};

beforeEach(() => {
  requested = [];
  globalThis.fetch = async (url) => {
    const u = new URL(String(url));
    requested.push(u);
    if (u.pathname === '/advancedsearch.php') {
      return Response.json({ response: { docs: [{ identifier: 'his_girl_friday', title: 'His Girl Friday', year: '1940' }] } });
    }
    const id = decodeURIComponent(u.pathname.replace('/metadata/', ''));
    return ITEMS[id] ? Response.json(ITEMS[id]) : Response.json({});
  };
});
afterEach(() => { globalThis.fetch = realFetch; });

async function get(path) {
  const res = await worker.fetch(new Request(BASE + path));
  return { res, body: await res.json() };
}

test('manifest advertises both catalogs with search', async () => {
  const { body } = await get('/manifest.json');
  const ids = body.catalogs.map((c) => c.id);
  assert.deepEqual(ids, ['openfilms', 'archive-classics']);
  assert.ok(body.catalogs.every((c) => c.extra.some((e) => e.name === 'search')));
});

test('archive catalog maps search results to meta previews', async () => {
  const { body } = await get('/catalog/movie/archive-classics.json');
  assert.deepEqual(body.metas[0], {
    id: 'openfilms:ia:his_girl_friday', type: 'movie', name: 'His Girl Friday',
    poster: 'https://archive.org/services/img/his_girl_friday', posterShape: 'poster', releaseInfo: '1940',
  });
  const q = requested[0].searchParams.get('q');
  assert.match(q, /collection:\(feature_films\)/);
  assert.match(q, /licenseurl:\*publicdomain\*/);
});

test('search and skip become a safe, paged archive query', async () => {
  await get('/catalog/movie/archive-classics/search=girl%20fri%22day)&skip=50.json');
  const params = requested[0].searchParams;
  assert.equal(params.get('page'), '2');
  assert.match(params.get('q'), /title:\(girl\*\) AND title:\(fri\*\) AND title:\(day\*\)/);
  assert.doesNotMatch(params.get('q'), /["]/);
});

test('Blender catalog supports search too', async () => {
  const { body } = await get('/catalog/movie/openfilms/search=sintel.json');
  assert.deepEqual(body.metas.map((m) => m.name), ['Sintel']);
});

test('archive meta: cleaned description, license, year', async () => {
  const { body } = await get('/meta/movie/openfilms:ia:his_girl_friday.json');
  assert.equal(body.meta.name, 'His Girl Friday');
  assert.equal(body.meta.releaseInfo, '1940');
  assert.deepEqual(body.meta.director, ['Howard Hawks']);
  assert.match(body.meta.description, /^Hilarious romantic comedy\./);
  assert.match(body.meta.description, /Public domain/);
});

test('archive streams: H.264 first, data saver second', async () => {
  const { body } = await get('/stream/movie/openfilms%3Aia%3Ahis_girl_friday.json');
  assert.equal(body.streams.length, 2);
  assert.equal(body.streams[0].url, 'https://archive.org/download/his_girl_friday/his_girl_friday.mp4');
  assert.match(body.streams[0].title, /Best quality · 640×480 MP4/);
  assert.match(body.streams[1].title, /Data saver/);
});

test('items without an open license are refused', async () => {
  assert.equal((await get('/meta/movie/openfilms:ia:all_rights_reserved.json')).res.status, 404);
  assert.deepEqual((await get('/stream/movie/openfilms:ia:all_rights_reserved.json')).body.streams, []);
});

test('upstream failure returns 502, not a crash', async () => {
  globalThis.fetch = async () => new Response('nope', { status: 503 });
  const { res, body } = await get('/catalog/movie/archive-classics.json');
  assert.equal(res.status, 502);
  assert.deepEqual(body.metas, []);
});

test('pickVideoFiles prefers H.264 and falls back to any mp4', () => {
  assert.equal(pickVideoFiles([{ name: 'a.mp4', format: 'MPEG4' }])[0].file.name, 'a.mp4');
  assert.deepEqual(pickVideoFiles([{ name: 'a.ogv', format: 'Ogg Video' }]), []);
});

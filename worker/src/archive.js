// Internet Archive source: public-domain and Creative Commons feature films.
//
// Two public Internet Archive APIs, no key needed:
//   advancedsearch.php      search the collection   -> catalog rows + search
//   /metadata/<identifier>  one item's details/files -> meta + streams
//
// Only items in the curated `feature_films` collection whose license field is
// public domain or Creative Commons are used. (The license is the uploader's
// declaration on archive.org.)

export const ARCHIVE_PREFIX = 'openfilms:ia:';
export const PAGE_SIZE = 50;

const LICENSE_FILTER =
  'collection:(feature_films) AND mediatype:(movies) AND (licenseurl:*publicdomain* OR licenseurl:*creativecommons*)';

// Workers' `cf` option caches upstream responses at Cloudflare's edge
// (ignored outside Workers, e.g. in Node tests).
const EDGE_CACHE = { cf: { cacheTtl: 6 * 3600, cacheEverything: true } };

export const archiveId = (identifier) => ARCHIVE_PREFIX + identifier;
export const isArchiveId = (id) => id.startsWith(ARCHIVE_PREFIX);
const identifierOf = (id) => id.slice(ARCHIVE_PREFIX.length);

const thumb = (identifier) => `https://archive.org/services/img/${encodeURIComponent(identifier)}`;
const fileUrl = (identifier, name) =>
  `https://archive.org/download/${encodeURIComponent(identifier)}/${name.split('/').map(encodeURIComponent).join('/')}`;

// Search terms are user input: keep letters, digits and spaces, so they can't
// change the meaning of the Lucene query.
function sanitizeSearch(text) {
  return String(text || '').replace(/[^\p{L}\p{N}\s]/gu, ' ').trim().split(/\s+/).filter(Boolean).slice(0, 8);
}

function first(value) {
  return Array.isArray(value) ? value[0] : value;
}

function cleanText(html, max = 600) {
  const text = String(first(html) || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return text.length > max ? `${text.slice(0, max).replace(/\s+\S*$/, '')}…` : text;
}

function yearOf(doc) {
  const y = first(doc.year) || String(first(doc.date) || '').slice(0, 4);
  return /^\d{4}$/.test(String(y)) ? String(y) : undefined;
}

function licenseLabel(url = '') {
  if (/publicdomain/.test(url)) return 'Public domain';
  const m = url.match(/licenses\/([a-z-]+)\/([\d.]+)/);
  return m ? `CC ${m[1].toUpperCase()} ${m[2]}` : 'Open license';
}

export function toArchivePreview(doc) {
  return {
    id: archiveId(doc.identifier),
    type: 'movie',
    name: cleanText(doc.title, 120),
    poster: thumb(doc.identifier),
    posterShape: 'poster',
    releaseInfo: yearOf(doc),
  };
}

export async function searchArchive({ search, skip = 0 } = {}, fetchImpl = fetch) {
  const terms = sanitizeSearch(search);
  const q = terms.length ? `(${LICENSE_FILTER}) AND (${terms.map((t) => `title:(${t}*)`).join(' AND ')})` : LICENSE_FILTER;
  const params = new URLSearchParams({ q, rows: String(PAGE_SIZE), page: String(Math.floor(skip / PAGE_SIZE) + 1), output: 'json' });
  for (const f of ['identifier', 'title', 'year', 'date']) params.append('fl[]', f);
  params.append('sort[]', 'downloads desc');

  const res = await fetchImpl(`https://archive.org/advancedsearch.php?${params}`, EDGE_CACHE);
  if (!res.ok) throw new Error(`archive.org search failed: ${res.status}`);
  const data = await res.json();
  return (data.response?.docs || []).map(toArchivePreview);
}

async function getItem(id, fetchImpl) {
  const res = await fetchImpl(`https://archive.org/metadata/${encodeURIComponent(identifierOf(id))}`, EDGE_CACHE);
  if (!res.ok) return null;
  const item = await res.json();
  // Refuse anything that isn't openly licensed, even if asked for directly.
  const license = String(first(item?.metadata?.licenseurl) || '');
  if (!item?.metadata || !/publicdomain|creativecommons/.test(license)) return null;
  return item;
}

// Pick browser-friendly MP4s: archive.org's own H.264 derivative first,
// then its 512Kb MPEG4 (also H.264) as a data saver, else the original .mp4.
export function pickVideoFiles(files = []) {
  const mp4 = files.filter((f) => /\.(mp4|m4v)$/i.test(f.name));
  const best = mp4.find((f) => f.format === 'h.264') || mp4.find((f) => f.format === 'MPEG4') || mp4.find((f) => f.format !== '512Kb MPEG4');
  const saver = mp4.find((f) => f.format === '512Kb MPEG4');
  return [best && { file: best, label: 'Best quality' }, saver && saver !== best && { file: saver, label: 'Data saver' }].filter(Boolean);
}

export async function getArchiveMeta(id, fetchImpl = fetch) {
  const item = await getItem(id, fetchImpl);
  if (!item) return null;
  const md = item.metadata;
  const identifier = identifierOf(id);
  const license = licenseLabel(String(first(md.licenseurl)));
  return {
    id,
    type: 'movie',
    name: cleanText(md.title, 120),
    poster: thumb(identifier),
    background: thumb(identifier),
    posterShape: 'poster',
    releaseInfo: yearOf(md),
    runtime: first(md.runtime) || undefined,
    director: md.creator ? [cleanText(md.creator, 80)] : undefined,
    genres: (Array.isArray(md.subject) ? md.subject : String(md.subject || '').split(';'))
      .map((s) => String(s).trim()).filter(Boolean).slice(0, 4),
    description: `${cleanText(md.description)}\n\n${license} · via the Internet Archive (archive.org/details/${identifier})`,
  };
}

export async function getArchiveStreams(id, fetchImpl = fetch) {
  const item = await getItem(id, fetchImpl);
  if (!item) return [];
  const identifier = identifierOf(id);
  return pickVideoFiles(item.files).map(({ file, label }) => ({
    name: 'Internet Archive\nDirect',
    title: `${label} · ${file.width && file.height ? `${file.width}×${file.height} ` : ''}MP4` +
      (file.size ? ` · ${Math.round(Number(file.size) / 1048576)} MB` : ''),
    url: fileUrl(identifier, file.name),
  }));
}

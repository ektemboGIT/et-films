// The catalog: open-licensed films only.
//
// Every URL and infoHash below was checked against its source:
// - Direct MP4s and two posters come from the Internet Archive (archive.org/metadata/<item>).
// - The Big Buck Bunny poster comes from Wikimedia Commons (CC BY 3.0).
// - infoHashes are the SHA-1 of the `info` dictionary of the official WebTorrent
//   demo torrents (webtorrent.io/torrents/*.torrent); fileIdx points at the video file.

const BLENDER_CREDIT = 'CC BY 3.0, Blender Foundation (www.blender.org)';

export const FILMS = [
  {
    id: 'openfilms:big-buck-bunny',
    name: 'Big Buck Bunny',
    year: 2008,
    runtime: '10 min',
    director: ['Sacha Goedegebure'],
    genres: ['Animation', 'Comedy', 'Short'],
    description:
      'A gentle giant of a rabbit finds his peaceful forest day ruined by three bullying rodents, and decides it is time for payback. ' +
      'Blender Foundation\'s second open movie, "Project Peach".',
    license: BLENDER_CREDIT,
    poster:
      'https://upload.wikimedia.org/wikipedia/commons/thumb/c/c5/Big_buck_bunny_poster_big.jpg/500px-Big_buck_bunny_poster_big.jpg',
    direct: {
      url: 'https://archive.org/download/BigBuckBunny_124/Content/big_buck_bunny_720p_surround.mp4',
      label: '720p MP4',
    },
    torrent: { infoHash: 'dd8255ecdc7ca55fb0bbf81323d87062db1f6d1c', fileIdx: 1, label: 'MP4' },
  },
  {
    id: 'openfilms:sintel',
    name: 'Sintel',
    year: 2010,
    runtime: '15 min',
    director: ['Colin Levy'],
    genres: ['Animation', 'Fantasy', 'Short'],
    description:
      'A lonely young woman searches a harsh world for the baby dragon she once rescued and raised. ' +
      'Blender Foundation\'s third open movie, "Project Durian".',
    license: BLENDER_CREDIT,
    poster: 'https://archive.org/download/Sintel/Poster.jpg',
    direct: {
      url: 'https://archive.org/download/Sintel/sintel-2048-stereo.mp4',
      label: '2K MP4',
    },
    torrent: { infoHash: '08ada5a7a6183aae1e09d831df6748d566095a10', fileIdx: 5, label: 'MP4' },
  },
  {
    id: 'openfilms:tears-of-steel',
    name: 'Tears of Steel',
    year: 2012,
    runtime: '12 min',
    director: ['Ian Hubert'],
    genres: ['Sci-Fi', 'Short'],
    description:
      'In a future Amsterdam, a group of warriors and scientists stage a desperate last stand against robots, ' +
      'by reliving the moment that broke one of them. Blender Foundation\'s live-action/VFX open movie, "Project Mango".',
    license: BLENDER_CREDIT,
    poster: 'https://archive.org/download/Tears-of-Steel/tos-poster.jpg',
    direct: {
      url: 'https://archive.org/download/Tears-of-Steel/tears_of_steel_720p.mp4',
      label: '720p MP4',
    },
    torrent: { infoHash: '209c8226b299b308beaf2b9cd3fb49212dbd13ec', fileIdx: 8, label: 'WebM' },
  },
];

export function findFilm(id) {
  return FILMS.find((film) => film.id === id) || null;
}

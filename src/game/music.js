// Licensed background-music catalog for STOP THE EXPRESS: Expreso del Roca.
// Every track is an edited (trimmed, faded and loudness-normalised) CC BY 4.0 recording.
// Full attribution, source links and change notes live in CREDITS.md and
// public/audio/music/CREDITS.txt. Playback logic lives in music-player.js.

export function midiToFreq(midi) {
  return 440 * 2 ** ((midi - 69) / 12);
}

export const MUSIC_TRACKS = {
  'del-rio-bravo': {
    file: 'del-rio-bravo.mp3',
    title: 'Del Rio Bravo',
    artist: 'Kevin MacLeod',
    license: 'CC BY 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
    source: 'https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1900031',
    bpm: 120,
    duration: '3:20',
    instrumentation: 'Acordeón, marimba, bajo y percusión',
  },
  'tango-de-manzana': {
    file: 'tango-de-manzana.mp3',
    title: 'Tango de Manzana',
    artist: 'Kevin MacLeod',
    license: 'CC BY 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
    source: 'https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1100404',
    bpm: 127,
    duration: '3:01',
    instrumentation: 'Acordeón, violín, flauta, piano, bajo y batería',
  },
  'no-frills-comparsa': {
    file: 'no-frills-comparsa.mp3',
    title: 'No Frills Comparsa',
    artist: 'Kevin MacLeod',
    license: 'CC BY 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
    source: 'https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1100285',
    bpm: 115,
    duration: '2:38',
    instrumentation: 'Saxos, trompeta, flauta, piano, guitarra, bajo y batería',
  },
  'notanico-merengue': {
    file: 'notanico-merengue.mp3',
    title: 'Notanico Merengue',
    artist: 'Kevin MacLeod',
    license: 'CC BY 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
    source: 'https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1100130',
    bpm: 120,
    duration: '2:58',
    instrumentation: 'Metales, piano, guitarra, bajo y percusión',
  },
  wepa: {
    file: 'wepa.mp3',
    title: 'Wepa',
    artist: 'Kevin MacLeod',
    license: 'CC BY 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
    source: 'https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1700020',
    bpm: 120,
    duration: '3:13',
    instrumentation: 'Cuerdas, bajo y batería',
  },
  'torchlight-tango': {
    file: 'torchlight-tango.mp3',
    title: 'Torchlight Tango Main Theme',
    artist: 'Jesse Spillane',
    album: 'The Laundry Cycle',
    license: 'CC BY 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
    source: 'https://freemusicarchive.org/music/Jesse_Spillane/The_Laundry_Cycle/Jesse_Spillane_-_The_Laundry_Cycle_-_04_Torchlight_Tango_Main_Theme/',
    bpm: 141,
    duration: '3:17',
    instrumentation: 'Tango instrumental de rock electrónico',
  },
  'peppy-pepe': {
    file: 'peppy-pepe.mp3',
    title: 'Peppy Pepe',
    artist: 'Kevin MacLeod',
    license: 'CC BY 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
    source: 'https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1100115',
    bpm: 124,
    duration: '2:37',
    instrumentation: 'Percusión latina y solo de trombón',
  },
  'duet-musette': {
    file: 'duet-musette.mp3',
    title: 'Duet Musette',
    artist: 'Kevin MacLeod',
    license: 'CC BY 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
    source: 'https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1100250',
    bpm: 60,
    duration: '2:19',
    instrumentation: 'Acordeón y violín',
  },
};

// Each mode owns a playlist. Entering a mode rotates through its list, so a
// second service (or a second visit to the menu) does not replay the same song.
export const MUSIC_PLAYLISTS = {
  menu: ['del-rio-bravo', 'tango-de-manzana'],
  roof: ['tango-de-manzana', 'no-frills-comparsa', 'del-rio-bravo'],
  interior: ['notanico-merengue', 'wepa', 'no-frills-comparsa'],
  engine: ['torchlight-tango', 'wepa'],
  victory: ['peppy-pepe', 'no-frills-comparsa'],
  gameover: ['duet-musette'],
};

export const MUSIC_MODE_NAMES = Object.keys(MUSIC_PLAYLISTS);

/**
 * Resolve an `audio/music/<file>` URL against any deployment base
 * ("/", "./", "/subfolder/", "https://cdn.example/game/").
 */
export function resolveTrackUrl(trackId, baseUrl = './') {
  const track = MUSIC_TRACKS[trackId];
  if (!track) throw new Error(`Unknown music track: ${trackId}`);
  const raw = String(baseUrl ?? './').trim() || './';
  const base = raw.replace(/\/+$/, '');
  return `${base}/audio/music/${track.file}`;
}

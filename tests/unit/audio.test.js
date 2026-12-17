import { afterEach, describe, expect, it, vi } from 'vitest';
import { readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  MUSIC_MODE_NAMES,
  MUSIC_PLAYLISTS,
  MUSIC_TRACKS,
  midiToFreq,
  resolveTrackUrl,
} from '../../src/game/music.js';
import { MusicPlayer } from '../../src/game/music-player.js';
import { AudioEngine } from '../../src/game/audio.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const MUSIC_DIR = path.join(ROOT, 'public/audio/music');

class FakeParam {
  constructor(value = 0) {
    this.value = value;
    this.calls = [];
  }
  cancelScheduledValues(t) {
    this.calls.push(['cancel', t]);
  }
  setValueAtTime(v, t) {
    this.value = v;
    this.calls.push(['set', v, t]);
  }
  linearRampToValueAtTime(v, t) {
    this.value = v;
    this.calls.push(['ramp', v, t]);
  }
  setTargetAtTime(v, t, c) {
    this.calls.push(['target', v, t, c]);
  }
}

class FakeGainNode {
  constructor() {
    this.gain = new FakeParam(1);
    this.connected = [];
  }
  connect(dest) {
    this.connected.push(dest);
    return dest;
  }
}

function makeFakeAudio() {
  const elements = [];
  const factory = () => {
    const listeners = {};
    const el = {
      src: '',
      preload: '',
      loop: false,
      volume: 1,
      paused: true,
      ended: false,
      currentTime: 0,
      duration: 180,
      playCount: 0,
      pauseCount: 0,
      play() {
        el.playCount += 1;
        el.paused = false;
        return Promise.resolve();
      },
      pause() {
        el.pauseCount += 1;
        el.paused = true;
      },
      addEventListener(type, fn) {
        (listeners[type] ||= []).push(fn);
      },
      emit(type) {
        for (const fn of listeners[type] || []) fn({ type, target: el });
      },
    };
    elements.push(el);
    return el;
  };
  return { factory, elements };
}

function makeFakeCtx() {
  const ctx = {
    currentTime: 0,
    gains: [],
    createGain() {
      const g = new FakeGainNode();
      ctx.gains.push(g);
      return g;
    },
  };
  return ctx;
}

function setup(opts = {}) {
  const ctx = makeFakeCtx();
  const destination = new FakeGainNode();
  const { factory, elements } = makeFakeAudio();
  const player = new MusicPlayer({
    ctx,
    destination,
    baseUrl: './',
    audioFactory: factory,
    crossfade: 2,
    fadeIn: 1,
    fadeOut: 1.5,
    ...opts,
  });
  return { ctx, destination, elements, player };
}

describe('music catalog', () => {
  it('ships eight complete, attributed CC BY 4.0 MP3 tracks', () => {
    const ids = Object.keys(MUSIC_TRACKS);
    expect(ids).toHaveLength(8);
    expect(new Set(ids).size).toBe(8);
    const used = new Set(Object.values(MUSIC_PLAYLISTS).flat());
    for (const id of ids) {
      const track = MUSIC_TRACKS[id];
      expect(track.file).toBe(`${id}.mp3`);
      expect(track.title.length).toBeGreaterThan(2);
      expect(track.artist.length).toBeGreaterThan(2);
      expect(track.license).toBe('CC BY 4.0');
      expect(track.licenseUrl).toMatch(/^https:\/\/creativecommons\.org\/licenses\/by\/4\.0\/?$/);
      expect(track.source).toMatch(/^https:\/\//);
      expect(track.instrumentation.length).toBeGreaterThan(5);
      expect(typeof track.bpm).toBe('number');
      expect(track.bpm).toBeGreaterThanOrEqual(60);
      expect(track.bpm).toBeLessThanOrEqual(160);
      expect(used.has(id)).toBe(true);
      // Real audio file is present and substantial (never a placeholder/beep).
      const file = path.join(MUSIC_DIR, track.file);
      const st = statSync(file);
      expect(st.isFile()).toBe(true);
      expect(st.size).toBeGreaterThan(500_000);
    }
  });

  it('has a non-empty playlist for every game mode and no stray files', () => {
    for (const mode of ['menu', 'roof', 'interior', 'engine', 'victory', 'gameover']) {
      expect(MUSIC_MODE_NAMES).toContain(mode);
      expect(MUSIC_PLAYLISTS[mode].length).toBeGreaterThanOrEqual(1);
      for (const id of MUSIC_PLAYLISTS[mode]) expect(MUSIC_TRACKS[id]).toBeTruthy();
    }
    // At least three songs rotate through the action modes so gameplay does not hinge on one loop.
    expect(MUSIC_PLAYLISTS.roof.length).toBeGreaterThanOrEqual(2);
    expect(MUSIC_PLAYLISTS.interior.length).toBeGreaterThanOrEqual(2);
    expect(MUSIC_PLAYLISTS.engine.length).toBeGreaterThanOrEqual(2);
    // A single track (the ending) cannot be repeated back-to-back inside a playlist.
    for (const list of Object.values(MUSIC_PLAYLISTS)) {
      expect(new Set(list).size).toBe(list.length);
    }
    const filesOnDisk = readdirSync(MUSIC_DIR).filter((f) => f.endsWith('.mp3')).sort();
    const expected = Object.values(MUSIC_TRACKS)
      .map((t) => t.file)
      .sort();
    expect(filesOnDisk).toEqual(expected);
  });

  it('resolves track URLs for every deployment base and rejects unknown ids', () => {
    expect(resolveTrackUrl('wepa', './')).toBe('./audio/music/wepa.mp3');
    expect(resolveTrackUrl('wepa', '/')).toBe('/audio/music/wepa.mp3');
    expect(resolveTrackUrl('wepa', '/juegos/roca/')).toBe('/juegos/roca/audio/music/wepa.mp3');
    expect(resolveTrackUrl('wepa', '')).toBe('./audio/music/wepa.mp3');
    expect(resolveTrackUrl('duet-musette')).toBe('./audio/music/duet-musette.mp3');
    expect(() => resolveTrackUrl('no-existe', './')).toThrow(/Unknown music track/);
  });

  it('keeps the MIDI helper used by the synthesised SFX', () => {
    expect(midiToFreq(69)).toBeCloseTo(440, 5);
    expect(midiToFreq(57)).toBeCloseTo(220, 5);
    expect(midiToFreq(81)).toBeCloseTo(880, 5);
  });
});

describe('MusicPlayer', () => {
  it('starts the first song of the mode playlist and fades it in', () => {
    const { ctx, elements, player } = setup();
    player.setMode('menu');
    expect(player.currentTrackId).toBe('del-rio-bravo');
    expect(player.currentTrack.title).toBe('Del Rio Bravo');
    expect(elements[0].src).toBe('./audio/music/del-rio-bravo.mp3');
    expect(elements[0].playCount).toBe(1);
    expect(elements[0].paused).toBe(false);
    expect(elements[0].loop).toBe(false);
    const ramp = player.decks[0].gain.gain.calls.find((c) => c[0] === 'ramp');
    expect(ramp).toEqual(['ramp', 1, ctx.currentTime + 1]);
  });

  it('treats repeated calls for the same mode as a no-op (duplicate hooks never restart the song)', () => {
    const { ctx, elements, player } = setup();
    player.setMode('menu');
    ctx.currentTime = 12;
    player.setMode('menu', { energy: 1.2 });
    player.setMode('menu');
    expect(elements[0].playCount).toBe(1);
    expect(player.currentTrackId).toBe('del-rio-bravo');
  });

  it('crossfades to the other deck when the stage changes', () => {
    const { ctx, elements, player } = setup();
    player.setMode('menu');
    ctx.currentTime = 20;
    player.setMode('roof');
    expect(player.currentTrackId).toBe('tango-de-manzana');
    expect(elements[1].src).toBe('./audio/music/tango-de-manzana.mp3');
    expect(elements[1].playCount).toBe(1);
    // Outgoing deck ramps to silence over fadeOut; incoming deck ramps up.
    const outEnd = player.decks[0].end;
    expect(outEnd).toBeCloseTo(20 + 1.5, 5);
    expect(player.decks[0].to).toBeLessThan(0.001);
    expect(player.decks[1].to).toBe(1);
    expect(player.current).toBe(1);
  });

  it('rotates a playlist each time its mode is entered', () => {
    const { player } = setup();
    player.setMode('roof');
    expect(player.currentTrackId).toBe('tango-de-manzana');
    player.setMode('interior');
    expect(player.currentTrackId).toBe('notanico-merengue');
    player.setMode('roof');
    expect(player.currentTrackId).toBe('no-frills-comparsa');
    player.setMode('victory');
    expect(player.currentTrackId).toBe('peppy-pepe');
    player.setMode('roof');
    expect(player.currentTrackId).toBe('del-rio-bravo');
    player.setMode('roof');
    // Same mode right after is a no-op, so it does not skip the rotation.
    expect(player.currentTrackId).toBe('del-rio-bravo');
  });

  it('keeps a shared song playing seamlessly when the next mode picks the same track', () => {
    const { ctx, elements, player } = setup();
    player.setMode('menu'); // del-rio-bravo, menu counter -> 1
    player.setMode('roof'); // tango-de-manzana, roof counter -> 1
    const tangoDeck = player.current;
    const elapsedBefore = elements[tangoDeck].currentTime;
    const playsBefore = elements[tangoDeck].playCount;
    ctx.currentTime = 30;
    player.setMode('menu'); // menu candidate is tango, already on deck: no restart, no switch
    expect(player.currentTrackId).toBe('tango-de-manzana');
    expect(player.current).toBe(tangoDeck);
    expect(elements[tangoDeck].playCount).toBe(playsBefore);
    expect(elements[tangoDeck].currentTime).toBe(elapsedBefore);
    expect(elements[0].playCount + elements[1].playCount).toBe(2); // only menu + roof ever started
    // Menu rotation still advanced: the next menu visit queues del-rio-bravo again.
    player.setMode('interior');
    player.setMode('menu');
    expect(player.currentTrackId).toBe('del-rio-bravo');
  });

  it('crossfades to the next playlist track when the current one is about to end', () => {
    const { ctx, elements, player } = setup();
    player.setMode('roof');
    const first = elements[0];
    first.duration = 180;
    ctx.currentTime = 100;
    first.currentTime = 170; // 10 s left: no transition yet
    first.emit('timeupdate');
    expect(player.currentTrackId).toBe('tango-de-manzana');
    ctx.currentTime = 106;
    first.currentTime = 178.5; // 1.5 s left: crossfade begins
    first.emit('timeupdate');
    expect(player.currentTrackId).toBe('no-frills-comparsa');
    expect(elements[1].playCount).toBe(1);
    expect(player.decks[0].to).toBeLessThan(0.001);
    // Events from the outgoing deck are ignored from now on.
    first.currentTime = 179.9;
    first.emit('timeupdate');
    first.ended = true;
    first.emit('ended');
    expect(player.currentTrackId).toBe('no-frills-comparsa');
    expect(elements[1].playCount).toBe(1);
  });

  it('advances once on ended if timeupdate never fired before the song finished', () => {
    const { elements, player } = setup();
    player.setMode('roof');
    elements[0].ended = true;
    elements[0].emit('ended');
    expect(player.currentTrackId).toBe('no-frills-comparsa');
    expect(elements[1].playCount).toBe(1);
  });

  it('loops a single-track playlist natively instead of rotating to another song', () => {
    const { elements, player } = setup();
    player.setMode('gameover');
    expect(player.currentTrackId).toBe('duet-musette');
    expect(elements[0].loop).toBe(true);
    elements[0].duration = 139;
    elements[0].currentTime = 138;
    elements[0].emit('timeupdate');
    expect(player.currentTrackId).toBe('duet-musette');
    expect(elements[0].playCount).toBe(1);
    expect(elements[1].playCount).toBe(0);
  });

  it('pauses every deck and resumes the active one exactly where it stopped', () => {
    const { player } = setup();
    player.setMode('menu');
    const active = player.decks[player.current].el;
    player.setPaused(true);
    player.setPaused(true); // idempotent
    expect(active.paused).toBe(true);
    expect(player.paused).toBe(true);
    player.setMode('roof'); // changed while paused: must not start playback yet
    expect(player.currentTrackId).toBe('tango-de-manzana');
    expect(player.decks[player.current].el.paused).toBe(true);
    expect(player.decks[player.current].el.playCount).toBe(0);
    player.setPaused(false);
    expect(player.decks[player.current].el.paused).toBe(false);
    expect(player.decks[player.current].el.playCount).toBe(1);
    expect(player.currentTrackId).toBe('tango-de-manzana');
  });

  it('falls back to the next track on media errors and fails quiet when the whole playlist is broken', () => {
    const { elements, player } = setup();
    player.setMode('engine');
    expect(player.currentTrackId).toBe('torchlight-tango');
    elements[0].emit('error');
    expect(player.currentTrackId).toBe('wepa');
    expect(elements[1].playCount).toBe(1);
    elements[1].emit('error');
    expect(player.currentTrackId).toBeNull();
    expect(player.currentTrack).toBeNull();
    // Nothing else gets scheduled once the playlist is exhausted.
    expect(elements[1].playCount).toBe(1);
  });

  it('ignores unknown modes and stops cleanly on null', () => {
    const { ctx, player } = setup();
    player.setMode('no-existe');
    expect(player.currentTrackId).toBeNull();
    player.setMode('menu');
    expect(player.currentTrackId).toBe('del-rio-bravo');
    player.setMode(null);
    expect(player.currentTrackId).toBeNull();
    ctx.currentTime = 10;
    player.resume();
    expect(player.current).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// AudioEngine <-> MusicPlayer integration with fake browser audio APIs
// ---------------------------------------------------------------------------
class FakeAudioContext {
  constructor() {
    this.currentTime = 0;
    this.sampleRate = 44100;
    this.state = 'running';
    this.destination = {};
    this.gains = [];
    this.sources = [];
  }
  createGain() {
    const g = new FakeGainNode();
    this.gains.push(g);
    return g;
  }
  createDynamicsCompressor() {
    return {
      threshold: { value: 0 },
      knee: { value: 0 },
      ratio: { value: 0 },
      attack: { value: 0 },
      release: { value: 0 },
      connect() {},
    };
  }
  createBuffer(channels, length) {
    const data = Array.from({ length: channels }, () => new Float32Array(length));
    return { getChannelData: (i) => data[i] };
  }
  createMediaElementSource(el) {
    const source = { el, connected: [], connect(d) { this.connected.push(d); } };
    this.sources.push(source);
    return source;
  }
  resume() {
    this.state = 'running';
    return Promise.resolve();
  }
}

describe('AudioEngine music integration', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('queues the menu playlist before unlock and starts it on the first user gesture', () => {
    const { factory, elements } = makeFakeAudio();
    vi.stubGlobal('Audio', function FakeAudio() {
      return factory();
    });
    vi.stubGlobal('window', { AudioContext: FakeAudioContext });
    const engine = new AudioEngine({ baseUrl: './' });
    engine.setVolumes({ music: 0.45, sfx: 0.7 });
    engine.setMode('menu');
    expect(engine.ctx).toBeNull();
    expect(engine.pendingMode).toBe('menu');
    expect(elements).toHaveLength(0);

    engine.unlock();
    expect(engine.unlocked).toBe(true);
    expect(elements).toHaveLength(2); // two crossfade decks
    expect(engine.music.currentTrackId).toBe('del-rio-bravo');
    const active = engine.music.decks[engine.music.current].el;
    expect(active.src).toBe('./audio/music/del-rio-bravo.mp3');
    expect(active.paused).toBe(false);
    // Decks are routed through the music mix bus (not straight to the speakers).
    expect(engine.ctx.sources).toHaveLength(2);
    expect(engine.ctx.sources[0].connected[0]).toBe(engine.music.decks[0].gain);
    // Music volume slider drives the music bus.
    const targetCall = engine.musicBus.gain.calls.find((c) => c[0] === 'target');
    expect(targetCall[1]).toBe(0.45);
  });

  it('pauses/resumes music via pause-gain and deck state, and switches modes live', () => {
    const { factory, elements } = makeFakeAudio();
    vi.stubGlobal('Audio', function FakeAudio() {
      return factory();
    });
    vi.stubGlobal('window', { AudioContext: FakeAudioContext });
    const engine = new AudioEngine({ baseUrl: './' });
    engine.setMode('menu');
    engine.unlock();
    engine.setVolumes({ music: 0.6 });
    const first = engine.music.decks[engine.music.current].el;
    engine.setMusicPaused(true);
    expect(first.paused).toBe(true);
    expect(engine.musicPause.gain.calls.at(-1)[1]).toBe(0);
    engine.setMusicPaused(false);
    expect(first.paused).toBe(false);
    expect(engine.musicPause.gain.calls.at(-1)[1]).toBe(1);

    engine.setMode('roof', { energy: 1.1 });
    expect(engine.music.currentTrackId).toBe('tango-de-manzana');
    engine.setMode('stage-inexistente');
    expect(engine.mode).toBeNull();
    expect(engine.music.currentTrackId).toBeNull();
    // No deck is left marked as wanting playback after an invalid mode.
    engine.unlock();
    expect(engine.music.currentTrackId).toBeNull();
  });

  it('keeps synthesised SFX working without throwing when the graph is live', () => {
    const { factory } = makeFakeAudio();
    vi.stubGlobal('Audio', function FakeAudio() {
      return factory();
    });
    vi.stubGlobal('window', { AudioContext: FakeAudioContext });
    const engine = new AudioEngine({ baseUrl: './' });
    engine.setMode('menu');
    engine.unlock();
    expect(() => engine.sfx('jump')).not.toThrow();
    expect(() => engine.sfx('enemyHit', { method: 'kick', combo: 3 })).not.toThrow();
    expect(() => engine.sfx('ui')).not.toThrow();
  });
});

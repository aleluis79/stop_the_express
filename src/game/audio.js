// Game audio: licensed MP3 soundtrack (HTMLAudioElement -> Web Audio buses) plus
// fully synthesised Web Audio sound effects. Music catalog: music.js; playback: music-player.js.
import { MUSIC_PLAYLISTS, midiToFreq } from './music.js';
import { MusicPlayer } from './music-player.js';

const clamp01 = (v) => Math.max(0, Math.min(1, Number(v) || 0));
const DEFAULT_BASE_URL =
  (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.BASE_URL) || './';

export class AudioEngine {
  constructor({ baseUrl = DEFAULT_BASE_URL } = {}) {
    this.ctx = null;
    this.mode = null;
    this.pendingMode = null;
    this.music = null;
    this._baseUrl = baseUrl;
    this._energy = 1;
    this.volumes = { music: 0.6, sfx: 0.8 };
    this._paused = false;
    this._unlockHandler = null;
  }

  get unlocked() {
    return Boolean(this.ctx);
  }

  setVolumes({ music, sfx } = {}) {
    if (music !== undefined) this.volumes.music = clamp01(music);
    if (sfx !== undefined) this.volumes.sfx = clamp01(sfx);
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.musicBus.gain.setTargetAtTime(this.volumes.music, t, 0.04);
    this.sfxBus.gain.setTargetAtTime(this.volumes.sfx, t, 0.03);
  }

  /** Must be called after a user gesture. */
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      this.music?.resume();
      return this.ctx;
    }
    const AC = typeof window !== 'undefined' ? window.AudioContext || window.webkitAudioContext : null;
    if (!AC) return null;
    try {
      this.ctx = new AC();
    } catch {
      this.ctx = null;
      return null;
    }
    this._buildGraph();
    this.setVolumes(this.volumes);
    this.music.setPaused(this._paused);
    if (this.pendingMode) {
      const m = this.pendingMode;
      this.pendingMode = null;
      this.music.setMode(m, { energy: this._energy });
    }
    return this.ctx;
  }

  attachUnlock(target = window) {
    if (!target || this._unlockHandler) return;
    this._unlockHandler = () => {
      this.unlock();
    };
    target.addEventListener('pointerdown', this._unlockHandler, { passive: true });
    target.addEventListener('keydown', this._unlockHandler);
  }

  _buildGraph() {
    const ctx = this.ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0.9;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.knee.value = 18;
    comp.ratio.value = 3.5;
    comp.attack.value = 0.005;
    comp.release.value = 0.18;
    this.master.connect(comp);
    comp.connect(ctx.destination);

    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = this.volumes.music;
    this.musicBus.connect(this.master);

    this.musicPause = ctx.createGain();
    this.musicPause.gain.value = 1;
    this.musicPause.connect(this.musicBus);

    this.musicMix = ctx.createGain();
    this.musicMix.gain.value = 1;
    this.musicMix.connect(this.musicPause);

    this.sfxBus = ctx.createGain();
    this.sfxBus.gain.value = this.volumes.sfx;
    this.sfxBus.connect(this.master);

    // noise buffer for SFX (jumps, hits, brake hiss, horn...)
    const nb = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = nb.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    this.noiseBuf = nb;

    // Background music: two HTMLAudioElement decks routed through musicMix.
    this.music = new MusicPlayer({ ctx, destination: this.musicMix, baseUrl: this._baseUrl });
  }

  setMusicPaused(paused) {
    this._paused = Boolean(paused);
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.musicPause.gain.setTargetAtTime(this._paused ? 0 : 1, t, 0.03);
    this.music?.setPaused(this._paused);
  }

  /**
   * Select the playlist for a game mode ('menu', 'roof', 'interior', 'engine',
   * 'victory', 'gameover', or null to stop). `energy` is accepted for call-site
   * compatibility; track rotation, not tempo, now provides the escalation.
   */
  setMode(mode, { energy = 1 } = {}) {
    this._energy = Math.max(1, Number(energy) || 1);
    const next = mode && MUSIC_PLAYLISTS[mode] ? mode : null;
    this.mode = next;
    if (!this.ctx || !this.music) {
      this.pendingMode = next;
      return;
    }
    this.music.setMode(next, { energy: this._energy });
  }

  // ------------------------------------------------------------------ low-level voices
  _toneAt(t, { freq, freqEnd, type = 'sine', dur = 0.15, vol = 0.15, attack = 0.005, pan = 0, bus = 'sfx', detune = 0, filter = 0, q = 0.8, dest = null }) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freq), t);
    if (freqEnd) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t + dur);
    if (detune) osc.detune.value = detune;
    let node = osc;
    if (filter) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(filter, t);
      f.Q.value = q;
      node.connect(f);
      node = f;
    }
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(Math.max(0.0002, vol), t + Math.min(attack, dur * 0.5));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    node.connect(g);
    let out = g;
    if (pan && ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      p.pan.setValueAtTime(pan, t);
      g.connect(p);
      out = p;
    }
    const target = dest ?? (bus === 'music' ? this.musicMix : this.sfxBus);
    out.connect(target);
    osc.start(t);
    osc.stop(t + dur + 0.04);
  }

  _noiseAt(t, { dur = 0.15, vol = 0.1, type = 'bandpass', freq = 900, freqEnd = null, q = 1, pan = 0, bus = 'sfx', attack = 0.003, dest = null }) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(freq, t);
    if (freqEnd) f.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(Math.max(0.0002, vol), t + Math.min(attack, dur * 0.5));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f);
    f.connect(g);
    let out = g;
    if (pan && ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      p.pan.setValueAtTime(pan, t);
      g.connect(p);
      out = p;
    }
    const target = dest ?? (bus === 'music' ? this.musicMix : this.sfxBus);
    out.connect(target);
    src.start(t);
    src.stop(t + dur + 0.04);
  }

  // ------------------------------------------------------------------ SFX
  _sfx(name, opts = {}) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + 0.012;
    const T = (o, delay = 0) => this._toneAt(t0 + delay, o);
    const N = (o, delay = 0) => this._noiseAt(t0 + delay, o);

    switch (name) {
      case 'jump':
        T({ freq: 330, freqEnd: 640, type: 'triangle', dur: 0.16, vol: 0.14 });
        T({ freq: 660, freqEnd: 1280, type: 'square', dur: 0.1, vol: 0.035 });
        break;
      case 'land':
        T({ freq: 120, freqEnd: 52, type: 'sine', dur: 0.11, vol: 0.2 });
        N({ dur: 0.07, vol: 0.09, freq: 300, q: 0.8 });
        break;
      case 'kick':
        N({ dur: 0.15, vol: 0.16, freq: 1400, freqEnd: 380, q: 1.1 });
        T({ freq: 320, freqEnd: 130, type: 'sawtooth', dur: 0.12, vol: 0.06 });
        break;
      case 'enemyHit': {
        const combo = opts.combo ?? 1;
        T({ freq: 190, freqEnd: 62, type: 'sine', dur: 0.17, vol: 0.27 });
        N({ dur: 0.12, vol: 0.16, freq: 1900, freqEnd: 500, q: 0.8 });
        const base = 520 + Math.min(combo, 10) * 32;
        T({ freq: base, freqEnd: base * 1.5, type: 'square', dur: 0.08, vol: 0.055 }, 0.03);
        if (opts.method === 'stomp') T({ freq: 580, freqEnd: 880, type: 'triangle', dur: 0.14, vol: 0.09 }, 0.04);
        break;
      }
      case 'pickup': {
        const combo = Math.min(8, opts.combo ?? 1);
        const root = 740 * Math.pow(2, (combo - 1) / 12);
        if (opts.kind === 'mate') {
          T({ freq: 260, freqEnd: 520, type: 'sine', dur: 0.16, vol: 0.12 });
          T({ freq: 520, freqEnd: 760, type: 'triangle', dur: 0.15, vol: 0.1 }, 0.07);
          T({ freq: 1040, freqEnd: 1320, type: 'sine', dur: 0.2, vol: 0.055 }, 0.13);
          N({ dur: 0.1, vol: 0.035, type: 'highpass', freq: 5200 }, 0.15);
        } else {
          T({ freq: root, freqEnd: root * 1.01, type: 'triangle', dur: 0.085, vol: 0.12 });
          T({ freq: root * 1.5, type: 'triangle', dur: 0.11, vol: 0.1 }, 0.055);
          T({ freq: root * 2, type: 'sine', dur: 0.13, vol: 0.06 }, 0.1);
        }
        break;
      }
      case 'key': {
        const notes = [72, 76, 79, 83, 84, 88];
        notes.forEach((n, i) => {
          T({ freq: midiToFreq(n), type: 'triangle', dur: i === notes.length - 1 ? 0.42 : 0.15, vol: 0.12 }, i * 0.075);
          T({ freq: midiToFreq(n) * 2, type: 'sine', dur: 0.16, vol: 0.04 }, i * 0.075);
        });
        break;
      }
      case 'birdCatch':
        T({ freq: 1500, freqEnd: 2450, type: 'sine', dur: 0.09, vol: 0.1 });
        T({ freq: 1700, freqEnd: 2650, type: 'sine', dur: 0.09, vol: 0.09 }, 0.1);
        N({ dur: 0.11, vol: 0.06, freq: 2900, q: 1.2 }, 0.02);
        break;
      case 'birdRelease':
        T({ freq: 520, freqEnd: 1700, type: 'triangle', dur: 0.22, vol: 0.12 });
        T({ freq: 1900, freqEnd: 2700, type: 'sine', dur: 0.1, vol: 0.08 }, 0.16);
        N({ dur: 0.26, vol: 0.07, freq: 900, freqEnd: 3200, q: 1.1 });
        break;
      case 'birdHit':
        T({ freq: 1700, freqEnd: 950, type: 'sine', dur: 0.1, vol: 0.08 });
        T({ freq: 150, freqEnd: 60, type: 'sine', dur: 0.15, vol: 0.22 });
        break;
      case 'windup':
        N({ dur: 0.07, vol: 0.06, freq: 2400, q: 2 });
        T({ freq: 880, type: 'square', dur: 0.05, vol: 0.035 });
        break;
      case 'bridgeWarn':
        T({ freq: 932, freqEnd: 698, type: 'square', dur: 0.11, vol: 0.045, filter: 1900 });
        T({ freq: 932, freqEnd: 698, type: 'square', dur: 0.11, vol: 0.045, filter: 1900 }, 0.15);
        T({ freq: 1245, type: 'triangle', dur: 0.14, vol: 0.06 }, 0.3);
        break;
      case 'throw':
        N({ dur: 0.17, vol: 0.11, freq: 450, freqEnd: 1700, q: 1.4, pan: opts.pan ?? 0 });
        break;
      case 'playerHit':
        T({ freq: 520, freqEnd: 140, type: 'sawtooth', dur: 0.28, vol: 0.13 });
        T({ freq: 145, freqEnd: 56, type: 'sine', dur: 0.24, vol: 0.26 });
        N({ dur: 0.16, vol: 0.14, freq: 700, q: 0.8 });
        break;
      case 'fall':
        T({ freq: 960, freqEnd: 160, type: 'sine', dur: 0.42, vol: 0.15 });
        T({ freq: 120, freqEnd: 48, type: 'sine', dur: 0.16, vol: 0.2 }, 0.34);
        break;
      case 'respawn':
        T({ freq: 440, type: 'triangle', dur: 0.1, vol: 0.1 });
        T({ freq: 660, type: 'triangle', dur: 0.1, vol: 0.1 }, 0.08);
        T({ freq: 880, type: 'triangle', dur: 0.2, vol: 0.1 }, 0.16);
        break;
      case 'ghost':
        T({ freq: 680, freqEnd: 300, type: 'sawtooth', dur: 0.42, vol: 0.06, filter: 1100 });
        T({ freq: 720, freqEnd: 280, type: 'sine', dur: 0.45, vol: 0.09 });
        N({ dur: 0.32, vol: 0.05, freq: 480, q: 3 });
        break;
      case 'strapGrab':
        T({ freq: 1180, type: 'triangle', dur: 0.1, vol: 0.11 });
        T({ freq: 1760, type: 'sine', dur: 0.16, vol: 0.08 }, 0.02);
        N({ dur: 0.05, vol: 0.06, type: 'highpass', freq: 4500 });
        break;
      case 'strapRelease':
        T({ freq: 1500, type: 'triangle', dur: 0.07, vol: 0.08 });
        T({ freq: 880, type: 'sine', dur: 0.1, vol: 0.06 }, 0.03);
        break;
      case 'needKey':
        T({ freq: 170, type: 'square', dur: 0.11, vol: 0.07, filter: 900 });
        T({ freq: 140, type: 'square', dur: 0.14, vol: 0.07, filter: 900 }, 0.15);
        break;
      case 'brake':
        N({ dur: 1.25, vol: 0.2, type: 'highpass', freq: 2800, q: 0.6, attack: 0.02 });
        T({ freq: 96, type: 'sine', dur: 0.45, vol: 0.26 });
        N({ dur: 0.2, vol: 0.14, freq: 900, q: 1.5 }, 0.02);
        break;
      case 'horn': {
        for (const [f, v] of [
          [233, 0.12],
          [293, 0.085],
          [349, 0.06],
        ]) {
          T({ freq: f, type: 'sawtooth', dur: opts.dur ?? 0.9, vol: v, attack: 0.06, filter: 1400, detune: -6 });
          T({ freq: f * 1.004, type: 'triangle', dur: opts.dur ?? 0.9, vol: v * 0.9, attack: 0.08 });
        }
        break;
      }
      case 'go':
        T({ freq: 440, type: 'triangle', dur: 0.12, vol: 0.1 });
        T({ freq: 660, type: 'triangle', dur: 0.2, vol: 0.1 }, 0.1);
        break;
      case 'combo': {
        const count = Math.max(2, opts.count ?? 2);
        for (let i = 0; i < Math.min(5, count); i++) {
          const f = 520 * Math.pow(2, (i * 2 + count) / 12);
          T({ freq: f, type: 'square', dur: 0.1, vol: 0.055, filter: 2200 }, i * 0.045);
          T({ freq: f * 2, type: 'triangle', dur: 0.12, vol: 0.065 }, i * 0.045);
        }
        break;
      }
      case 'medal':
        [84, 88, 91, 96].forEach((n, i) => T({ freq: midiToFreq(n), type: 'triangle', dur: 0.3, vol: 0.1 }, i * 0.1));
        break;
      case 'win': {
        const melody = [72, 76, 79, 84, 88, 84, 88, 91];
        const rhythm = [0, 0.14, 0.28, 0.42, 0.64, 0.84, 0.98, 1.2];
        melody.forEach((n, i) => {
          T({ freq: midiToFreq(n), type: 'triangle', dur: i === melody.length - 1 ? 0.9 : 0.25, vol: 0.15 }, rhythm[i]);
          T({ freq: midiToFreq(n - 12), type: 'sawtooth', dur: 0.24, vol: 0.045, filter: 1600 }, rhythm[i]);
        });
        [48, 52, 55].forEach((n) => T({ freq: midiToFreq(n), type: 'triangle', dur: 1.5, vol: 0.09, attack: 0.08 }, 1.2));
        break;
      }
      case 'gameover': {
        [69, 67, 65, 64, 62].forEach((n, i) => {
          T({ freq: midiToFreq(n), type: 'sawtooth', dur: 0.34, vol: 0.085, filter: 1200 }, i * 0.22);
          T({ freq: midiToFreq(n), type: 'triangle', dur: 0.38, vol: 0.11 }, i * 0.22);
        });
        break;
      }
      case 'ui':
        T({ freq: 880, type: 'triangle', dur: 0.045, vol: 0.055 });
        break;
      case 'uiConfirm':
        T({ freq: 660, type: 'triangle', dur: 0.08, vol: 0.085 });
        T({ freq: 990, type: 'triangle', dur: 0.13, vol: 0.085 }, 0.07);
        break;
      case 'uiBack':
        T({ freq: 420, type: 'triangle', dur: 0.09, vol: 0.07 });
        break;
      case 'tick':
        T({ freq: 1320, type: 'square', dur: 0.025, vol: 0.03 });
        break;
      default:
        break;
    }
  }

  sfx(name, opts = {}) {
    if (!this.ctx) return;
    try {
      this._sfx(name, opts);
    } catch {
      /* audio must never break gameplay */
    }
  }
}

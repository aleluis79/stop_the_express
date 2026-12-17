// Playlist-based background music engine built on HTMLAudioElement + Web Audio.
// Two decks allow crossfades between modes and between songs; per-mode rotation
// keeps long sessions from repeating a single loop. Pure enough to unit-test
// with a fake AudioContext and fake audio elements.
import { MUSIC_PLAYLISTS, MUSIC_TRACKS, resolveTrackUrl } from './music.js';

const MIN_GAIN = 0.0001;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class MusicPlayer {
  constructor({
    ctx,
    destination,
    baseUrl = './',
    audioFactory,
    crossfade = 2.0,
    fadeIn = 1.1,
    fadeOut = 1.6,
    now,
  } = {}) {
    if (!ctx || !destination) throw new Error('MusicPlayer needs an AudioContext and a destination node');
    this.ctx = ctx;
    this.destination = destination;
    this.baseUrl = baseUrl;
    this.crossfade = Math.max(0.2, Number(crossfade) || 2.0);
    this.fadeIn = Math.max(0, Number(fadeIn) || 0);
    this.fadeOut = Math.max(0.05, Number(fadeOut) || 0.05);
    this._now = typeof now === 'function' ? now : () => this.ctx.currentTime;
    this._makeAudio = audioFactory || (() => new Audio());
    this.mode = null;
    this.current = null;
    this.paused = false;
    this._wantPlaying = false;
    this._counters = {};
    this._failStreak = 0;
    this.decks = [this._buildDeck(0), this._buildDeck(1)];
  }

  get currentTrackId() {
    const deck = this.current == null ? null : this.decks[this.current];
    return deck?.trackId ?? null;
  }

  get currentTrack() {
    const id = this.currentTrackId;
    return id ? MUSIC_TRACKS[id] ?? null : null;
  }

  _buildDeck(index) {
    const el = this._makeAudio();
    try {
      el.preload = 'auto';
      el.loop = false;
    } catch {
      /* fake or restricted media elements */
    }
    const gain = this.ctx.createGain();
    gain.gain.value = MIN_GAIN;
    gain.connect(this.destination);
    let source = null;
    if (typeof this.ctx.createMediaElementSource === 'function') {
      try {
        source = this.ctx.createMediaElementSource(el);
        source.connect(gain);
      } catch {
        source = null;
      }
    }
    // Without MediaElementSource (very old browsers), fall back to el.volume.
    const deck = {
      el,
      gain,
      source,
      direct: !source,
      trackId: null,
      from: MIN_GAIN,
      to: MIN_GAIN,
      start: 0,
      end: 0,
    };
    el.addEventListener('timeupdate', () => this._onTimeUpdate(index));
    el.addEventListener('ended', () => this._onEnded(index));
    el.addEventListener('error', () => this._onError(index));
    el.addEventListener('playing', () => this._onPlaying(index));
    return deck;
  }

  // ------------------------------------------------------------------ gain automation
  _levelAt(deck, now) {
    if (deck.end <= deck.start || now >= deck.end) return deck.to;
    if (now <= deck.start) return deck.from;
    return deck.from + (deck.to - deck.from) * ((now - deck.start) / (deck.end - deck.start));
  }

  _ramp(deck, to, seconds, now = this._now()) {
    const from = clamp(this._levelAt(deck, now), MIN_GAIN, 1);
    const target = clamp(to, MIN_GAIN, 1);
    const dur = Math.max(0, Number(seconds) || 0);
    const g = deck.gain.gain;
    try {
      g.cancelScheduledValues(now);
      g.setValueAtTime(from, now);
      if (dur > 0.005) g.linearRampToValueAtTime(target, now + dur);
      else g.setValueAtTime(target, now);
    } catch {
      g.value = target;
    }
    deck.from = from;
    deck.to = target;
    deck.start = now;
    deck.end = now + (dur > 0.005 ? dur : 0);
    if (deck.direct) {
      try {
        deck.el.volume = clamp(target, 0, 1);
      } catch {
        /* ignore */
      }
    }
  }

  _play(deck) {
    if (!deck?.el) return;
    try {
      const p = deck.el.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch {
      /* playback must never break gameplay */
    }
  }

  // ------------------------------------------------------------------ playlist selection
  _pickForMode(mode, { avoidId = null } = {}) {
    const list = MUSIC_PLAYLISTS[mode];
    if (!list || !list.length) return null;
    let idx = (this._counters[mode] || 0) % list.length;
    if (avoidId && list.length > 1) {
      for (let tries = 0; tries < list.length && list[idx] === avoidId; tries++) {
        idx = (idx + 1) % list.length;
      }
    }
    this._counters[mode] = (idx + 1) % list.length;
    return list[idx];
  }

  _startTrack(trackId, { fadeOutTime, fadeInTime } = {}) {
    if (!trackId || !MUSIC_TRACKS[trackId]) return false;
    const list = (this.mode && MUSIC_PLAYLISTS[this.mode]) || [];
    const oldIndex = this.current;
    const nextIndex = oldIndex === 0 ? 1 : 0;
    const oldDeck = oldIndex == null ? null : this.decks[oldIndex];
    const deck = this.decks[nextIndex];
    const now = this._now();

    if (oldDeck && oldDeck !== deck) {
      this._ramp(oldDeck, MIN_GAIN, fadeOutTime ?? this.fadeOut, now);
    }

    deck.trackId = trackId;
    try {
      deck.el.loop = list.length <= 1;
    } catch {
      /* ignore */
    }
    deck.el.src = resolveTrackUrl(trackId, this.baseUrl);
    try {
      deck.el.currentTime = 0;
    } catch {
      /* some browsers throw before metadata is loaded */
    }
    deck.from = MIN_GAIN;
    deck.to = MIN_GAIN;
    deck.start = now;
    deck.end = now;
    const g = deck.gain.gain;
    try {
      g.cancelScheduledValues(now);
      g.setValueAtTime(MIN_GAIN, now);
    } catch {
      g.value = MIN_GAIN;
    }
    this.current = nextIndex;
    this._ramp(deck, 1, fadeInTime ?? this.fadeIn, now);
    if (!this.paused) this._play(deck);
    return true;
  }

  _advance({ fadeOutTime, fadeInTime } = {}) {
    if (!this.mode) return;
    const list = MUSIC_PLAYLISTS[this.mode];
    if (!list || list.length <= 1) return;
    const nextId = this._pickForMode(this.mode, { avoidId: this.currentTrackId });
    if (!nextId) return;
    this._startTrack(nextId, {
      fadeOutTime: fadeOutTime ?? this.fadeOut,
      fadeInTime: fadeInTime ?? this.fadeIn,
    });
  }

  // ------------------------------------------------------------------ public controls
  /**
   * Switch to a mode's playlist. Repeating the current mode is a no-op so that
   * duplicate call sites (e.g. sim event + screen change) never restart the song.
   */
  setMode(mode, { energy } = {}) {
    if (energy !== undefined) this.energy = Math.max(1, Number(energy) || 1);
    if (!mode) {
      this.stop();
      return;
    }
    const list = MUSIC_PLAYLISTS[mode];
    if (!list || !list.length) return;
    if (this.mode === mode) {
      if (this.current == null && this._wantPlaying) {
        const id = this._pickForMode(mode);
        if (id) this._startTrack(id);
      }
      return;
    }
    this.mode = mode;
    this._wantPlaying = true;
    this._failStreak = 0;

    const currentDeck = this.current == null ? null : this.decks[this.current];
    const canContinue = Boolean(
      currentDeck && currentDeck.trackId && currentDeck.el.src && !currentDeck.el.ended,
    );
    const currentId = canContinue ? currentDeck.trackId : null;
    const nextId = this._pickForMode(mode);
    if (!nextId) return;
    if (canContinue && nextId === currentId) {
      // Shared song already on deck: keep it playing instead of restarting from 0.
      this._ramp(currentDeck, 1, 0.4, this._now());
      if (!this.paused && currentDeck.el.paused) this._play(currentDeck);
      return;
    }
    this._startTrack(nextId);
  }

  setPaused(paused) {
    const p = Boolean(paused);
    if (this.paused === p) return;
    this.paused = p;
    if (p) {
      for (const deck of this.decks) {
        if (deck.el && !deck.el.paused) {
          try {
            deck.el.pause();
          } catch {
            /* ignore */
          }
        }
      }
    } else {
      this.resume();
    }
  }

  /** Resume playback if a gesture unblocked audio and a track should be playing. */
  resume() {
    if (this.paused || !this._wantPlaying) return;
    const deck = this.current == null ? null : this.decks[this.current];
    if (deck && deck.trackId && deck.el.paused) this._play(deck);
  }

  stop({ fade = this.fadeOut } = {}) {
    this.mode = null;
    this._wantPlaying = false;
    if (this.current != null) {
      this._ramp(this.decks[this.current], MIN_GAIN, fade, this._now());
      this.current = null;
    }
  }

  // ------------------------------------------------------------------ media events
  _onPlaying(index) {
    if (index === this.current) this._failStreak = 0;
  }

  _onTimeUpdate(index) {
    if (index !== this.current || !this.mode || this.paused) return;
    const list = MUSIC_PLAYLISTS[this.mode];
    if (!list || list.length <= 1) return;
    const el = this.decks[index].el;
    const duration = Number(el.duration);
    const time = Number(el.currentTime) || 0;
    if (!Number.isFinite(duration) || duration <= 0) return;
    const remaining = duration - time;
    if (remaining > 0.05 && remaining <= this.crossfade) {
      this._advance({
        fadeOutTime: Math.max(0.25, remaining),
        fadeInTime: Math.min(this.fadeIn, 1.0),
      });
    }
  }

  _onEnded(index) {
    if (index !== this.current || !this.mode) return;
    const list = MUSIC_PLAYLISTS[this.mode];
    if (!list || !list.length) return;
    if (list.length === 1) {
      // Fallback in case the browser did not honour loop on a single-track list.
      this._startTrack(list[0], { fadeOutTime: 0, fadeInTime: 0.5 });
      return;
    }
    this._advance({ fadeOutTime: 0, fadeInTime: 0.6 });
  }

  _onError(index) {
    if (index !== this.current || !this.mode) return;
    const list = MUSIC_PLAYLISTS[this.mode];
    if (!list || !list.length) return;
    this._failStreak += 1;
    if (this._failStreak >= list.length) {
      // The whole playlist failed (offline, blocked or missing files): fail quiet.
      this._wantPlaying = false;
      this._ramp(this.decks[index], MIN_GAIN, 0.2, this._now());
      this.current = null;
      return;
    }
    const nextId = this._pickForMode(this.mode, { avoidId: this.decks[index].trackId });
    if (nextId) this._startTrack(nextId, { fadeOutTime: 0, fadeInTime: 0.4 });
  }
}

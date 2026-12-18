// Local persistence for settings, records and medals. Storage is injectable for tests.
import { SAVE_KEY, DIFFICULTY_ORDER, MEDALS } from './constants.js';

export { SAVE_KEY };

const VALID_QUALITY = new Set(['auto', 'alta', 'baja']);
const VALID_MEDALS = new Set(MEDALS.map((m) => m.id));

export function defaultSaveData() {
  return {
    version: 1,
    settings: {
      music: 0.6,
      sfx: 0.8,
      reduceShake: false,
      reduceFlash: false,
      quality: 'auto',
    },
    best: {
      aprendiz: { score: 0, time: 0, services: 0 },
      guarda: { score: 0, time: 0, services: 0 },
      sinfrenos: { score: 0, time: 0, services: 0 },
    },
    stats: { runs: 0, cleared: 0, totalScore: 0, totalChoripanes: 0 },
    medals: [],
    lastDifficulty: 'guarda',
  };
}

const clamp01 = (v) => Math.min(1, Math.max(0, Number.isFinite(Number(v)) ? Number(v) : 0));
const nonNeg = (v) => Math.max(0, Number.isFinite(Number(v)) ? Number(v) : 0);

function sanitize(raw) {
  const base = defaultSaveData();
  if (!raw || typeof raw !== 'object') return base;

  const settings = { ...base.settings, ...(raw.settings && typeof raw.settings === 'object' ? raw.settings : {}) };
  settings.music = clamp01(settings.music ?? base.settings.music);
  settings.sfx = clamp01(settings.sfx ?? base.settings.sfx);
  settings.reduceShake = Boolean(settings.reduceShake);
  settings.reduceFlash = Boolean(settings.reduceFlash);
  if (!VALID_QUALITY.has(settings.quality)) settings.quality = base.settings.quality;

  const best = {};
  for (const id of DIFFICULTY_ORDER) {
    const b = raw.best?.[id] ?? {};
    best[id] = { score: nonNeg(b.score), time: nonNeg(b.time), services: nonNeg(b.services) };
  }

  // Migrate saves from the old medialunas counter.
  const rawStats = raw.stats && typeof raw.stats === 'object' ? { ...raw.stats } : {};
  if (rawStats.totalChoripanes === undefined && rawStats.totalMedialunas !== undefined) {
    rawStats.totalChoripanes = rawStats.totalMedialunas;
  }
  delete rawStats.totalMedialunas;
  const stats = { ...base.stats, ...rawStats };
  for (const k of Object.keys(base.stats)) stats[k] = nonNeg(stats[k]);

  const medals = Array.isArray(raw.medals) ? [...new Set(raw.medals.filter((m) => VALID_MEDALS.has(m)))] : [];
  const lastDifficulty = DIFFICULTY_ORDER.includes(raw.lastDifficulty) ? raw.lastDifficulty : 'guarda';

  return { version: 1, settings, best, stats, medals, lastDifficulty };
}

export function createSave(storage) {
  const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
  let data;

  try {
    const raw = store?.getItem(SAVE_KEY);
    data = raw ? sanitize(JSON.parse(raw)) : defaultSaveData();
  } catch {
    data = defaultSaveData();
  }

  const persist = () => {
    try {
      store?.setItem(SAVE_KEY, JSON.stringify(data));
    } catch {
      /* storage can be unavailable in private mode; keep the in-memory save */
    }
  };

  return {
    data,
    persist,
    updateSettings(patch = {}) {
      data.settings = sanitize({ ...data, settings: { ...data.settings, ...patch } }).settings;
      if (patch.difficulty && DIFFICULTY_ORDER.includes(patch.difficulty)) {
        data.lastDifficulty = patch.difficulty;
      }
      persist();
      return data.settings;
    },
    setDifficulty(id) {
      if (DIFFICULTY_ORDER.includes(id)) {
        data.lastDifficulty = id;
        persist();
      }
    },
    recordRun({ difficulty = data.lastDifficulty, score = 0, time = 0, cleared = false, choripanes = 0, scoreFactor = 1 } = {}) {
      const id = DIFFICULTY_ORDER.includes(difficulty) ? difficulty : 'guarda';
      const prev = data.best[id];
      const newBest = score > prev.score;
      const newTime = Boolean(cleared && time > 0 && (prev.time === 0 || time < prev.time));
      if (newBest) prev.score = score;
      if (newTime) prev.time = time;
      if (cleared) prev.services += 1;

      data.stats.runs += 1;
      data.stats.totalScore += Math.max(0, score);
      data.stats.totalChoripanes += Math.max(0, choripanes);
      if (cleared) data.stats.cleared += 1;
      data.lastDifficulty = id;
      void scoreFactor;

      persist();
      return { newBest, newTime, cleared: Boolean(cleared), best: { ...prev } };
    },
    unlockMedals(ids = []) {
      const fresh = [];
      for (const id of ids) {
        if (VALID_MEDALS.has(id) && !data.medals.includes(id)) {
          data.medals.push(id);
          fresh.push(id);
        }
      }
      if (fresh.length) persist();
      return fresh;
    },
    recordChoripanes(count = 0) {
      data.stats.totalChoripanes = nonNeg((data.stats.totalChoripanes ?? 0) + count);
      persist();
    },
  };
}

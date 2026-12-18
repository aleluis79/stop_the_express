import { describe, expect, it } from 'vitest';
import { createSave, defaultSaveData, SAVE_KEY } from '../../src/game/save.js';

function memoryStorage(initial = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => data.set(k, String(v)),
    removeItem: (k) => data.delete(k),
    dump: () => Object.fromEntries(data),
  };
}

describe('save system', () => {
  it('creates a fresh save when storage is empty', () => {
    const save = createSave(memoryStorage());
    expect(save.data.version).toBe(1);
    expect(save.data.settings.music).toBeGreaterThan(0);
    expect(save.data.best.guarda).toEqual({ score: 0, time: 0, services: 0 });
    expect(save.data.medals).toEqual([]);
  });

  it('recovers from corrupt JSON instead of throwing', () => {
    const storage = memoryStorage({ [SAVE_KEY]: '{not json' });
    const save = createSave(storage);
    expect(save.data).toEqual(defaultSaveData());
  });

  it('merges partial/older data over defaults', () => {
    const storage = memoryStorage({
      [SAVE_KEY]: JSON.stringify({ version: 1, settings: { music: 0.2 }, best: { guarda: { score: 900 } }, medals: ['primer-servicio'] }),
    });
    const save = createSave(storage);
    expect(save.data.settings.music).toBe(0.2);
    expect(save.data.settings.sfx).toBeGreaterThan(0);
    expect(save.data.best.guarda.score).toBe(900);
    expect(save.data.best.guarda.time).toBe(0);
    expect(save.data.medals).toEqual(['primer-servicio']);
  });

  it('migrates the legacy totalMedialunas counter to totalChoripanes', () => {
    const storage = memoryStorage({
      [SAVE_KEY]: JSON.stringify({ version: 1, stats: { runs: 2, totalMedialunas: 42 } }),
    });
    const save = createSave(storage);
    expect(save.data.stats.runs).toBe(2);
    expect(save.data.stats.totalChoripanes).toBe(42);
    expect(save.data.stats.totalMedialunas).toBeUndefined();
  });

  it('persists settings and clamps volume values', () => {
    const storage = memoryStorage();
    const save = createSave(storage);
    save.updateSettings({ music: 2, sfx: -3, reduceShake: true, quality: 'baja' });
    expect(save.data.settings.music).toBe(1);
    expect(save.data.settings.sfx).toBe(0);
    expect(save.data.settings.reduceShake).toBe(true);
    expect(save.data.settings.quality).toBe('baja');
    const reloaded = createSave(storage);
    expect(reloaded.data.settings.reduceShake).toBe(true);
    expect(reloaded.data.settings.quality).toBe('baja');
  });

  it('only records a new best score/time and never lowers a record', () => {
    const save = createSave(memoryStorage());
    expect(save.recordRun({ difficulty: 'guarda', score: 1200, time: 90, cleared: false })).toMatchObject({ newBest: true, cleared: false });
    expect(save.data.best.guarda.score).toBe(1200);
    expect(save.recordRun({ difficulty: 'guarda', score: 800, time: 100, cleared: false })).toMatchObject({ newBest: false });
    expect(save.data.best.guarda.score).toBe(1200);
    expect(save.recordRun({ difficulty: 'guarda', score: 1400, time: 80, cleared: true })).toMatchObject({ newBest: true, cleared: true });
    expect(save.data.best.guarda).toEqual({ score: 1400, time: 80, services: 1 });
    expect(save.data.stats.runs).toBe(3);
  });

  it('unlocks medals once and reports newly unlocked ones', () => {
    const save = createSave(memoryStorage());
    expect(save.unlockMedals(['primer-servicio', 'combo-x5'])).toEqual(['primer-servicio', 'combo-x5']);
    expect(save.unlockMedals(['primer-servicio', 'sin-rasguno'])).toEqual(['sin-rasguno']);
    expect(save.data.medals).toEqual(['primer-servicio', 'combo-x5', 'sin-rasguno']);
  });
});

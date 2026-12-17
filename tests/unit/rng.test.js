import { describe, expect, it } from 'vitest';
import { Rng, hashSeed, makeRng } from '../../src/game/rng.js';

describe('seeded RNG', () => {
  it('is deterministic for the same seed', () => {
    const a = new Rng(12345);
    const b = new Rng(12345);
    const seqA = Array.from({ length: 20 }, () => a.next());
    const seqB = Array.from({ length: 20 }, () => b.next());
    expect(seqA).toEqual(seqB);
  });

  it('produces different streams for different seeds', () => {
    const a = Array.from({ length: 10 }, () => makeRng(1).next());
    const b = Array.from({ length: 10 }, () => makeRng(2).next());
    expect(a).not.toEqual(b);
    expect(new Rng(1).next()).not.toBe(new Rng(2).next());
  });

  it('keeps next() in [0, 1) and range/float helpers inside bounds', () => {
    const rng = new Rng(99);
    for (let i = 0; i < 500; i++) {
      const v = rng.next();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
      expect(rng.range(2, 5)).toBeGreaterThanOrEqual(2);
      expect(rng.range(2, 5)).toBeLessThanOrEqual(5);
      const n = rng.int(3, 7);
      expect(Number.isInteger(n)).toBe(true);
      expect(n).toBeGreaterThanOrEqual(3);
      expect(n).toBeLessThanOrEqual(7);
      expect([10, 20, 30]).toContain(rng.pick([10, 20, 30]));
    }
  });

  it('hashes string seeds deterministically and distinctly', () => {
    expect(hashSeed('guarda')).toBe(hashSeed('guarda'));
    expect(hashSeed('guarda')).not.toBe(hashSeed('sin-frenos'));
    expect(Number.isInteger(hashSeed('ramal-roca'))).toBe(true);
  });

  it('shuffle returns a deterministic permutation without mutating the input', () => {
    const source = [1, 2, 3, 4, 5, 6];
    const once = new Rng(7).shuffle(source);
    const twice = new Rng(7).shuffle(source);
    expect(once).toEqual(twice);
    expect(once).not.toBe(source);
    expect([...once].sort()).toEqual(source);
    expect(source).toEqual([1, 2, 3, 4, 5, 6]);
  });
});

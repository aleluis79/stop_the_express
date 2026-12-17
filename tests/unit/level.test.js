import { describe, expect, it } from 'vitest';
import {
  CAR_LEN,
  CAR_GAP,
  PITCH,
  ROOF_CARS,
  INTERIOR_CARS,
  ROOF_Y,
  FLOOR_Y,
  PLAYER_HALF_W,
  JUMP_V,
  GRAVITY,
  MOVE_SPEED,
  DIFFICULTIES,
  roofCarStart,
  roofCarEnd,
  roofPlatformAt,
  globalProgressAt,
} from '../../src/game/constants.js';
import { generateLevel, countEnemies, countPickups } from '../../src/game/level.js';

const jumpDistance = MOVE_SPEED * ((2 * JUMP_V) / GRAVITY);

describe('level generator', () => {
  it('is deterministic per seed and differs between seeds', () => {
    const a = generateLevel({ seed: 42, difficulty: 'guarda', round: 1 });
    const b = generateLevel({ seed: 42, difficulty: 'guarda', round: 1 });
    const c = generateLevel({ seed: 43, difficulty: 'guarda', round: 1 });
    expect(a).toEqual(b);
    expect(a).not.toEqual(c);
  });

  it('builds 10 roof cars, 10 interior cars and an engine cab', () => {
    const level = generateLevel({ seed: 7, difficulty: 'guarda', round: 1 });
    expect(level.roof.cars).toHaveLength(ROOF_CARS);
    expect(level.interior.cars).toHaveLength(INTERIOR_CARS);
    expect(level.roof.platforms).toHaveLength(ROOF_CARS);
    expect(level.interior.exitX).toBeLessThan(level.interior.startX);
    expect(level.engine.brakeX).toBeLessThan(level.engine.keyX);
    expect(level.engine.entryX).toBeGreaterThan(level.engine.keyX);
  });

  it('keeps every roof gap comfortably jumpable', () => {
    expect(jumpDistance).toBeGreaterThan(CAR_GAP + PLAYER_HALF_W * 2 + 2);
    for (let k = 0; k < ROOF_CARS - 1; k++) {
      const gap = roofCarEnd(k) - roofCarStart(k + 1);
      expect(gap).toBeCloseTo(CAR_GAP, 6);
      expect(gap + PLAYER_HALF_W * 2).toBeLessThan(jumpDistance - 1.5);
      expect(roofPlatformAt(roofCarStart(k) - 1)).toBe(k);
      expect(roofPlatformAt(roofCarEnd(k) + 1)).toBe(k);
    }
    expect(roofPlatformAt(roofCarEnd(0) - 0.2)).toBe(-1);
  });

  it('keeps bridges out of static level geometry (they are traveling world hazards)', () => {
    for (const difficulty of Object.keys(DIFFICULTIES)) {
      for (let round = 1; round <= 3; round++) {
        const level = generateLevel({ seed: 100 + round, difficulty, round });
        expect(level.roof.gantries).toBeUndefined();
      }
    }
  });

  it('keeps roof pickups on top of a carriage roof (or on the jump arc over a gap)', () => {
    for (const difficulty of Object.keys(DIFFICULTIES)) {
      const level = generateLevel({ seed: 9, difficulty, round: 1 });
      for (const p of level.roof.pickups) {
        if (p.overGap) continue;
        expect(roofPlatformAt(p.x), `${p.kind} at x=${p.x}`).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it('places every pickup on the route and at a reachable height', () => {
    const level = generateLevel({ seed: 5, difficulty: 'guarda', round: 1 });
    for (const p of level.roof.pickups) {
      expect(p.x).toBeLessThan(4);
      expect(p.x).toBeGreaterThan(level.roof.exitX - 1);
      expect(p.y).toBeGreaterThanOrEqual(ROOF_Y + 0.5);
      expect(p.y).toBeLessThanOrEqual(ROOF_Y + 2.7);
    }
    for (const p of level.interior.pickups) {
      expect(p.x).toBeLessThan(1);
      expect(p.x).toBeGreaterThan(level.interior.exitX - 1);
      expect(p.y).toBeGreaterThanOrEqual(FLOOR_Y + 0.5);
      expect(p.y).toBeLessThanOrEqual(FLOOR_Y + 2.7);
    }
  });

  it('spawns throws, straps, ghosts and carts for the normal service', () => {
    const level = generateLevel({ seed: 11, difficulty: 'guarda', round: 1 });
    expect(level.roof.enemies.filter((e) => e.type === 'roofThrower').length).toBeGreaterThanOrEqual(9);
    expect(level.roof.spawns.filter((s) => s.type === 'roofChaser').length).toBeGreaterThanOrEqual(3);
    expect(level.roof.birdEvents.length).toBeGreaterThanOrEqual(2);
    expect(level.interior.straps.length).toBeGreaterThanOrEqual(INTERIOR_CARS * 3);
    expect(level.interior.ghosts.length).toBe(INTERIOR_CARS);
    expect(level.interior.carts.length).toBeGreaterThanOrEqual(5);
    expect(level.interior.spawns.length).toBeGreaterThanOrEqual(10);
    for (let k = 0; k < INTERIOR_CARS; k++) {
      const straps = level.interior.straps.filter((s) => roofPlatformAtInterior(s.x, k));
      expect(straps.length).toBeGreaterThanOrEqual(3);
    }
  });

  it('applies difficulty and round pressure in a sane monotonic way', () => {
    const easy = generateLevel({ seed: 77, difficulty: 'aprendiz', round: 1 });
    const normal = generateLevel({ seed: 77, difficulty: 'guarda', round: 1 });
    const hard = generateLevel({ seed: 77, difficulty: 'sinfrenos', round: 1 });
    expect(countEnemies(easy)).toBeLessThan(countEnemies(normal));
    expect(countEnemies(normal)).toBeLessThan(countEnemies(hard));
    expect(easy.interior.ghosts.length).toBeLessThan(normal.interior.ghosts.length);
    expect(hard.interior.ghosts.length).toBeGreaterThanOrEqual(normal.interior.ghosts.length);
    expect(hard.roundScale).toBeGreaterThan(normal.roundScale);
    expect(normal.roundScale).toBeGreaterThan(easy.roundScale);

    const round1 = generateLevel({ seed: 77, difficulty: 'guarda', round: 1 });
    const round3 = generateLevel({ seed: 77, difficulty: 'guarda', round: 3 });
    expect(round3.roundScale).toBeGreaterThan(round1.roundScale);
    expect(countEnemies(round3)).toBeGreaterThanOrEqual(countEnemies(round1));
    expect(countPickups(round3)).toBeGreaterThan(20);
  });

  it('keeps any two luggage carts in one carriage far enough apart to clear them one jump at a time', () => {
    for (const difficulty of Object.keys(DIFFICULTIES)) {
      for (let round = 1; round <= 4; round++) {
        const level = generateLevel({ seed: 31 + round, difficulty, round });
        const byCar = new Map();
        for (const c of level.interior.carts) {
          if (!byCar.has(c.car)) byCar.set(c.car, []);
          byCar.get(c.car).push(c.x);
        }
        for (const xs of byCar.values()) {
          xs.sort((a, b) => b - a);
          for (let i = 1; i < xs.length; i++) expect(xs[i - 1] - xs[i]).toBeGreaterThanOrEqual(6.0);
        }
      }
    }
  });

  it('keeps the key inside the bolt patrol and the brake outside it', () => {
    const level = generateLevel({ seed: 3, difficulty: 'guarda', round: 1 });
    const { key, brakeX, bolt, minX, maxX } = level.engine;
    expect(key.x).toBeLessThan(bolt.maxX);
    expect(key.x).toBeGreaterThan(bolt.minX);
    expect(brakeX).toBeLessThan(bolt.minX);
    expect(brakeX).toBeGreaterThan(minX);
    expect(maxX).toBeGreaterThan(bolt.maxX);
  });

  it('maps local x to a continuous global route progress', () => {
    expect(globalProgressAt('roof', 0, 1)).toBe(0);
    expect(globalProgressAt('roof', -(9 * PITCH + CAR_LEN), 1)).toBeGreaterThan(0.4);
    expect(globalProgressAt('interior', 0, 1)).toBeGreaterThanOrEqual(0.44);
    expect(globalProgressAt('interior', -(9 * PITCH + CAR_LEN), 1)).toBeGreaterThan(0.85);
    expect(globalProgressAt('engine', 0, 1)).toBeGreaterThan(0.9);
    expect(globalProgressAt('engine', 0, 1)).toBeLessThanOrEqual(1);
  });
});

function roofPlatformAtInterior(x, k) {
  return x <= -k * PITCH && x >= -(k * PITCH + CAR_LEN);
}

import { describe, expect, it } from 'vitest';
import {
  TRAVEL_SPEED,
  copiesForLayer,
  layerOrigin,
  trainSpeedFor,
  wrap,
} from '../../src/render/travel.js';

describe('traveling scenery math', () => {
  it('wraps values into [0, period) for positive and negative inputs', () => {
    expect(wrap(5, 10)).toBeCloseTo(5);
    expect(wrap(-5, 10)).toBeCloseTo(5);
    expect(wrap(-15, 10)).toBeCloseTo(5);
    expect(wrap(25, 10)).toBeCloseTo(5);
    expect(wrap(3, 0)).toBe(0);
    expect(wrap(-0.0001, 1)).toBeCloseTo(0.9999, 6);
  });

  it('allocates enough copies so periodic tiles always cover the whole camera window', () => {
    const layers = [
      [50, 42],
      [96, 38],
      [104, 42],
      [116, 42],
      [132, 64],
      [148, 66],
      [168, 54],
      [208, 56],
      [236, 46],
    ];
    for (const [period, half] of layers) {
      const copies = copiesForLayer(period, half);
      for (let travel = 0; travel < period * 2; travel += period / 7) {
        for (const camX of [-380, -123.4, 0, 8.5, 26]) {
          const origin = layerOrigin(camX, travel, period, half);
          // covered on both sides of the camera window, with no gap when tiles wrap around
          expect(origin).toBeLessThanOrEqual(camX - half + 1e-9);
          expect(origin + copies * period).toBeGreaterThanOrEqual(camX + half - 1e-9);
        }
      }
    }
  });

  it('moves the scenery right (+x) as travel accumulates', () => {
    const period = 100;
    const half = 50;
    const originAt = (travel, camX = 0) => layerOrigin(camX, travel, period, half);
    // 1 world unit of travel advances the layer origin by +1 while inside a tile phase
    expect(originAt(1) - originAt(0)).toBeCloseTo(1, 6);
    expect(originAt(20) - originAt(10)).toBeCloseTo(10, 6);
    // wrapping jumps back by exactly one tile period, which is visually identical
    let wrapJump = null;
    for (let t = 0; t <= period; t += 0.25) {
      const delta = originAt(t + 0.25) - originAt(t);
      if (delta < 0) {
        wrapJump = delta;
        break;
      }
    }
    expect(wrapJump).toBeCloseTo(0.25 - period, 6);
    // the pattern is periodic in travel
    expect(originAt(37 + period)).toBeCloseTo(originAt(37), 6);
    expect(originAt(137)).toBeCloseTo(originAt(37), 6);
  });

  it('keeps the world fixed in world space while the camera runs left (physics check)', () => {
    // camera moving left by d (running toward the locomotive) makes static scenery appear
    // to slide right on screen by d, on top of the +travel streaming.
    const period = 132;
    const half = 64;
    const travel = 10;
    const camBefore = 0;
    const camAfter = -2; // camera moved left 2 units
    const originBefore = layerOrigin(camBefore, travel, period, half);
    const originAfter = layerOrigin(camAfter, travel, period, half);
    // Same tile phase -> no wrap jump here, so world origin is unchanged and only the camera moved.
    expect(originAfter).toBeCloseTo(originBefore, 6);
    const screenOffsetBefore = originBefore - camBefore;
    const screenOffsetAfter = originAfter - camAfter;
    expect(screenOffsetAfter - screenOffsetBefore).toBeCloseTo(2, 6);
  });

  it('uses a non-zero speed while the train is travelling and stops it at victory', () => {
    expect(TRAVEL_SPEED.attract).toBeGreaterThan(5);
    expect(TRAVEL_SPEED.playing).toBeGreaterThan(TRAVEL_SPEED.attract);
    expect(TRAVEL_SPEED.stopped).toBe(0);
    expect(trainSpeedFor('playing')).toBe(TRAVEL_SPEED.playing);
    expect(trainSpeedFor('transition')).toBe(TRAVEL_SPEED.playing);
    expect(trainSpeedFor('won')).toBe(0);
    expect(trainSpeedFor('gameover')).toBeGreaterThan(0);
    expect(trainSpeedFor('attract')).toBe(TRAVEL_SPEED.attract);
    expect(trainSpeedFor('paused')).toBe(TRAVEL_SPEED.attract);
  });

  it('simulates 60 s of travel with the layer coverage never breaking', () => {
    const dt = 1 / 60;
    const layers = [
      { period: 50, half: 42 },
      { period: 236, half: 46 },
      { period: 208, half: 56 },
    ];
    let travel = 0;
    for (let frame = 0; frame < 60 * 60; frame++) {
      travel += dt * TRAVEL_SPEED.playing;
      const camX = 6 - 7.5 * dt * frame; // camera running left along the roofs
      for (const l of layers) {
        const copies = copiesForLayer(l.period, l.half);
        const origin = layerOrigin(camX, travel, l.period, l.half);
        expect(origin).toBeLessThanOrEqual(camX - l.half + 1e-9);
        expect(origin + copies * l.period).toBeGreaterThanOrEqual(camX + l.half - 1e-9);
      }
    }
  });
});

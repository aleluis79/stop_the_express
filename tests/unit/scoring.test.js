import { describe, expect, it } from 'vitest';
import { computeMedals, gradeForRun, formatScore, regionLabel } from '../../src/game/scoring.js';
import { MEDALS } from '../../src/game/constants.js';

const baseRun = {
  difficulty: 'guarda',
  round: 1,
  cleared: true,
  score: 4200,
  elapsed: 150,
  damageTaken: 0,
  maxCombo: 3,
  birdDoubleKills: 0,
  servicesCleared: 1,
  perfect: false,
};

describe('scoring helpers', () => {
  it('formats scores with Argentine thousands dots', () => {
    expect(formatScore(0)).toBe('000000');
    expect(formatScore(1234)).toBe('001.234');
    expect(formatScore(1234567)).toBe('1.234.567');
  });

  it('awards the expected medals for a clean first service', () => {
    const medals = computeMedals({ ...baseRun, birdDoubleKills: 1 });
    expect(medals).toContain('primer-servicio');
    expect(medals).toContain('sin-rasguno');
    expect(medals).toContain('chimango-doble');
    expect(medals).not.toContain('combo-x5');
    expect(medals).not.toContain('rey-del-roca');
    expect(medals.every((id) => MEDALS.some((m) => m.id === id))).toBe(true);
  });

  it('unlocks combo, score and hard-mode medals when earned', () => {
    const medals = computeMedals({ ...baseRun, score: 10000, maxCombo: 5, birdDoubleKills: 2 });
    expect(medals).toEqual(expect.arrayContaining(['combo-x5', 'rey-del-roca', 'chimango-doble']));
    const hard = computeMedals({ ...baseRun, difficulty: 'sinfrenos', score: 6400, servicesCleared: 2, round: 2 });
    expect(hard).toContain('sin-frenos');
    expect(hard).toContain('servicio-doble');
  });

  it('gives no medals when the run was not cleared', () => {
    expect(computeMedals({ ...baseRun, cleared: false, difficulty: 'sinfrenos', score: 12000, maxCombo: 5 })).toEqual([]);
  });

  it('assigns a grade from score, time and damage', () => {
    expect(gradeForRun({ cleared: false }).id).toBe('ausente');
    const s = gradeForRun({ cleared: true, difficulty: 'guarda', score: 6000, elapsed: 120, damageTaken: 0 });
    expect(s.id).toBe('leyenda');
    expect(s.label).toMatch(/Guarda/i);
    const low = gradeForRun({ cleared: true, difficulty: 'guarda', score: 1200, elapsed: 400, damageTaken: 4 });
    expect(low.id).not.toBe('leyenda');
  });

  it('labels the route region by progress', () => {
    expect(regionLabel(0)).toMatch(/Constitución/);
    expect(regionLabel(0.3)).toMatch(/Pampa|Brandsen|Chascomús/);
    expect(regionLabel(0.99)).toMatch(/Mar del Plata/);
  });
});

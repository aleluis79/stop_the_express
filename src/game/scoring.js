// Pure helpers for run summaries, medals and HUD formatting.
import { MEDALS, STATIONS } from './constants.js';

export function formatScore(value) {
  const n = Math.max(0, Math.round(Number.isFinite(Number(value)) ? Number(value) : 0));
  if (n === 0) return '000000';
  const digits = String(n);
  const padded = digits.length < 6 ? digits.padStart(6, '0') : digits;
  return padded.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

export function formatTime(seconds) {
  const s = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  const m = Math.floor(s / 60);
  return `${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export function computeMedals(run = {}) {
  const {
    difficulty = 'guarda',
    round = 1,
    cleared = false,
    score = 0,
    damageTaken = 0,
    maxCombo = 0,
    birdDoubleKills = 0,
    servicesCleared = 0,
    perfect = false,
  } = run;
  if (!cleared) return [];

  const earned = new Set();
  if (servicesCleared >= 1 || round >= 1) earned.add('primer-servicio');
  if (damageTaken === 0 || perfect) earned.add('sin-rasguno');
  if (maxCombo >= 5) earned.add('combo-x5');
  if (birdDoubleKills >= 1) earned.add('chimango-doble');
  if (score >= 10000) earned.add('rey-del-roca');
  if (servicesCleared >= 2) earned.add('servicio-doble');
  if (difficulty === 'sinfrenos') earned.add('sin-frenos');
  return MEDALS.map((m) => m.id).filter((id) => earned.has(id));
}

export function gradeForRun(run = {}) {
  const { cleared = false, score = 0, elapsed = 999, damageTaken = 99 } = run;
  if (!cleared) {
    return {
      id: 'ausente',
      label: 'Servicio incompleto',
      desc: 'El expreso siguió viaje. Volvé a subir y probá otro recorrido.',
    };
  }
  const performance = score + Math.max(0, 240 - elapsed) * 12 + Math.max(0, 3 - damageTaken) * 450;
  if (score >= 5000 && damageTaken === 0 && elapsed <= 180) {
    return {
      id: 'leyenda',
      label: 'Leyenda del Guarda',
      desc: 'Servicio impecable: ni un rasguño y el tren frenado a tiempo.',
    };
  }
  if (performance >= 5600) {
    return {
      id: 'guarda-estrella',
      label: 'Guarda estrella',
      desc: 'Llegaste a Mar del Plata con oficio y buen puntaje.',
    };
  }
  return {
    id: 'guarda',
    label: 'Guarda del Roca',
    desc: 'El expreso se detuvo. La costa te espera para el próximo servicio.',
  };
}

const REGIONS = [
  { max: 0.055, label: 'Constitución · km 0' },
  { max: 0.27, label: 'Pampa bonaerense · Brandsen–Chascomús' },
  { max: 0.52, label: 'Pampa del Salado · Dolores' },
  { max: 0.78, label: 'Campos de Maipú · rumbo al sudeste' },
  { max: 0.93, label: 'Vivoratá · costa atlántica' },
  { max: 1.01, label: 'Mar del Plata · Terminal Ferroautomotora' },
];

export function regionLabel(progress) {
  const p = Math.max(0, Math.min(1, Number(progress) || 0));
  return REGIONS.find((r) => p < r.max)?.label ?? REGIONS[REGIONS.length - 1].label;
}

/** Station most recently passed and the next one ahead. */
export function stationAt(progress) {
  const p = Math.max(0, Math.min(1, Number(progress) || 0));
  let current = STATIONS[0];
  let next = STATIONS[STATIONS.length - 1];
  for (let i = 0; i < STATIONS.length; i++) {
    if (STATIONS[i].p <= p) current = STATIONS[i];
    if (STATIONS[i].p > p) {
      next = STATIONS[i];
      break;
    }
  }
  return { current, next };
}

export function comboMultiplier(combo) {
  return Math.max(1, Math.min(5, 1 + Math.floor(Math.max(0, combo) / 2)));
}

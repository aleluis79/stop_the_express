// Shared design constants for STOP THE EXPRESS: Expreso del Roca.
// Everything here is engine-agnostic so the simulation can run in Node tests.

export const GAME = {
  title: 'STOP THE EXPRESS',
  subtitle: 'EXPRESO DEL ROCA',
  route: 'Constitución → Mar del Plata',
  operator: 'Trenes Argentinos · FCG Roca',
  service: 305,
  branch: 'Ramal Constitución – Mar del Plata – Miramar',
};

// ---------------------------------------------------------------- world scale
export const ROOF_CARS = 10;
export const INTERIOR_CARS = 10;
export const CAR_LEN = 20;
export const CAR_GAP = 2.3;
export const PITCH = CAR_LEN + CAR_GAP;
export const ROOF_Y = 4.5;
export const FLOOR_Y = 1.4;
export const ROOF_TOTAL_LEN = (ROOF_CARS - 1) * PITCH + CAR_LEN;
export const ROOF_START_X = 8.0; // rear observation deck on the last coach
export const ROOF_EXIT_X = -ROOF_TOTAL_LEN + 2.4; // hatch on car 10
export const INTERIOR_TOTAL_LEN = (INTERIOR_CARS - 1) * PITCH + CAR_LEN;
export const INTERIOR_EXIT_X = -INTERIOR_TOTAL_LEN + 2.4;
export const INTERIOR_START_X = 0.9;
export const INTERIOR_MAX_X = 2.4;

export function roofCarStart(k) {
  return -k * PITCH;
}
export function roofCarEnd(k) {
  return -(k * PITCH + CAR_LEN);
}
/** Rear edge of the gameplay surface of roof car k (car 0 adds the rear observation deck). */
export function roofPlatformStart(k) {
  return k === 0 ? ROOF_START_X : roofCarStart(k);
}
/** Returns the car index under a roof x coordinate, or -1 if it is over a gap. */
export function roofPlatformAt(x) {
  for (let k = 0; k < ROOF_CARS; k++) {
    if (x <= roofPlatformStart(k) + 1e-9 && x >= roofCarEnd(k) - 1e-9) return k;
  }
  return -1;
}

// ---------------------------------------------------------------- player feel
export const PLAYER_HALF_W = 0.38;
export const PLAYER_HEIGHT = 1.55;
export const PLAYER_DUCK_HEIGHT = 0.92;
export const PLAYER_START_X = 2.0;
export const MOVE_SPEED = 8.4;
export const BACK_SPEED = 7.8;
export const CROUCH_SPEED = 4.6;
export const MOVE_ACCEL = 200;
export const JUMP_V = 12.4;
export const GRAVITY = 34;
export const MAX_FALL = 28;
export const COYOTE_TIME = 0.1;
export const JUMP_BUFFER = 0.12;
export const KNOCKBACK_TIME = 0.28;
export const COMBO_TIME = 5.0;
export const COMBO_MAX_MULT = 5;

// ---------------------------------------------------------------- roof hazards
export const GANTRY_BOTTOM = ROOF_Y + 1.12; // 5.62: clears a duck (5.42), clips a runner (6.05)
export const GANTRY_HALF_W = 1.45;
// World units per second that the train (and therefore the scenery and passing bridges) travels.
export const TRAIN_SPEED = 14;
// Overpasses are world objects streaming over the train. `period` is the world distance between
// consecutive bridges, `warnLead` how far ahead of a bridge its warning sign travels, and
// `firstRel` the position of the first bridge relative to the starting player (negative = ahead).
export const BRIDGE_TUNING = {
  aprendiz: { period: 110, warnLead: 68, firstRel: -86 },
  guarda: { period: 98, warnLead: 60, firstRel: -80 },
  sinfrenos: { period: 86, warnLead: 54, firstRel: -72 },
};

// ---------------------------------------------------------------- interior
export const STRAP_BAR_Y = 4.95;
export const HANG_Y = 2.62; // feet height while hanging from a strap
export const HANG_REACH = 0.95;
export const HANG_REGRAB = 0.32;
export const GHOST_BASE_Y = 4.05;
export const GHOST_AMP_Y = 0.25;
export const GHOST_HALF_W = 0.55;
export const GHOST_HALF_H = 0.5;
export const CART_HEIGHT = 0.8;
export const CART_HALF_W = 0.65;

// ---------------------------------------------------------------- combat
export const ENEMY_HALF_W = 0.42;
export const ENEMY_HEIGHT = 1.55;
export const ENEMY_SPEED = 2.5;
export const KICK_TIME = 0.2;
export const KICK_REACH = 1.8;
export const KICK_HEIGHT = 1.75;
export const STOMP_BOUNCE = 8.8;
export const PROJECTILE_SPEED = 7.4;
export const PROJECTILE_RADIUS = 0.24;
export const PROJECTILE_HIGH_OFFSET = 1.35;
export const PROJECTILE_LOW_OFFSET = 0.42;
export const THROW_RANGE_MIN = 3.2;
export const THROW_RANGE_MAX = 15.5;
export const THROW_WINDUP = 0.38;
export const BIRD_SPEED = 2.2;
export const BIRD_CATCH_REACH = 2.65;
export const RELEASED_BIRD_SPEED = 12.5;
export const RELEASED_BIRD_HITS = 2;
export const PICKUP_RADIUS = 0.92;

export const SCORE = {
  medialuna: 50,
  mate: 150,
  kick: 100,
  stomp: 150,
  birdHit: 100,
  key: 300,
  perfect: 1000,
  timePerSecond: 6,
  timePar: 300,
};

// ---------------------------------------------------------------- engine finale
export const ENGINE = {
  entryX: 1.6,
  maxX: 2.6,
  minX: -17.8,
  keyX: -8.4,
  brakeX: -15.2,
  keyY: FLOOR_Y + 2.2,
  bolt: { minX: -12.4, maxX: -3.2, speed: 4.4, radius: 0.55, baseY: 0.58, amp: 1.72, freq: 3.1, phase: 0.6 },
};

// ---------------------------------------------------------------- progression
export const STAGE_PROGRESS = {
  roofStart: 0.0,
  roofEnd: 0.45,
  interiorEnd: 0.92,
  engineEnd: 1.0,
};

/** Maps a local x in a stage to global route progress (0 = Constitución, 1 = Mar del Plata). */
export function globalProgressAt(stage, x, _round = 1) {
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  if (stage === 'roof') {
    const local = clamp(-x / ROOF_TOTAL_LEN, 0, 1);
    return STAGE_PROGRESS.roofStart + (STAGE_PROGRESS.roofEnd - STAGE_PROGRESS.roofStart) * local;
  }
  if (stage === 'interior') {
    const local = clamp(-x / INTERIOR_TOTAL_LEN, 0, 1);
    return STAGE_PROGRESS.roofEnd + (STAGE_PROGRESS.interiorEnd - STAGE_PROGRESS.roofEnd) * local;
  }
  const span = ENGINE.entryX - ENGINE.brakeX;
  const local = clamp((ENGINE.entryX - x) / span, 0, 1);
  return STAGE_PROGRESS.interiorEnd + (STAGE_PROGRESS.engineEnd - STAGE_PROGRESS.interiorEnd) * local;
}

export const DIFFICULTIES = {
  aprendiz: {
    id: 'aprendiz',
    name: 'Aprendiz',
    tagline: 'Viaje de prueba',
    blurb: '5 vidas, menos Rojos y espectros solo en los últimos vagones.',
    hearts: 5,
    enemySpeed: 0.82,
    projectileSpeed: 0.84,
    chaserFactor: 0.78,
    invuln: 1.9,
    roundScale: 0.9,
    scoreFactor: 1,
    accent: '#6ec5ff',
  },
  guarda: {
    id: 'guarda',
    name: 'Guarda',
    tagline: 'Servicio 305',
    blurb: '3 vidas, la experiencia pensada para sentir el expreso como en 1983.',
    hearts: 3,
    enemySpeed: 1,
    projectileSpeed: 1,
    chaserFactor: 0.9,
    invuln: 1.4,
    roundScale: 1,
    scoreFactor: 1,
    accent: '#ffcf4a',
  },
  sinfrenos: {
    id: 'sinfrenos',
    name: 'Sin frenos',
    tagline: 'Modo difícil',
    blurb: '3 vidas, Rojos más rápidos y numerosos, más espectros y menos margen.',
    hearts: 3,
    enemySpeed: 1.12,
    projectileSpeed: 1.1,
    chaserFactor: 0.9,
    invuln: 1.0,
    roundScale: 1.1,
    scoreFactor: 1,
    accent: '#ff6b5e',
  },
};

export const DIFFICULTY_ORDER = ['aprendiz', 'guarda', 'sinfrenos'];

// Main stations of the Constitución – Mar del Plata – Miramar branch, mapped to HUD progress.
export const STATIONS = [
  { name: 'Constitución', p: 0.0, km: 0 },
  { name: 'Temperley', p: 0.07, km: 16 },
  { name: 'Brandsen', p: 0.15, km: 48 },
  { name: 'Chascomús', p: 0.23, km: 86 },
  { name: 'Lezama', p: 0.29, km: 112 },
  { name: 'Castelli', p: 0.35, km: 137 },
  { name: 'Sevigné', p: 0.41, km: 158 },
  { name: 'Dolores', p: 0.48, km: 185 },
  { name: 'Gral. Guido', p: 0.55, km: 215 },
  { name: 'Maipú', p: 0.63, km: 249 },
  { name: 'Las Armas', p: 0.7, km: 273 },
  { name: 'Pirán', p: 0.76, km: 294 },
  { name: 'Vidal', p: 0.82, km: 321 },
  { name: 'Vivoratá', p: 0.88, km: 344 },
  { name: 'Mar del Plata', p: 0.96, km: 381 },
];

export const MEDALS = [
  { id: 'primer-servicio', name: 'Primer servicio', desc: 'Frenaste el Expreso 305 y llegaste a Mar del Plata.' },
  { id: 'sin-rasguno', name: 'Sin un rasguño', desc: 'Completaste un servicio sin perder ninguna vida.' },
  { id: 'combo-x5', name: 'Taquígrafo del Roca', desc: 'Alcanzaste un combo x5.' },
  { id: 'chimango-doble', name: 'Chimango certero', desc: 'Un chimango despejó a dos Rojos de un viaje.' },
  { id: 'rey-del-roca', name: 'Rey del Roca', desc: 'Sumaste 10.000 puntos o más.' },
  { id: 'servicio-doble', name: 'Doble servicio', desc: 'Encadenaste dos servicios seguidos sin bajarte del tren.' },
  { id: 'sin-frenos', name: 'Sin frenos', desc: 'Completaste el servicio en dificultad Sin frenos.' },
];

export const MEDAL_BY_ID = Object.fromEntries(MEDALS.map((m) => [m.id, m]));

export const STAGE_LABELS = {
  roof: 'TECHOS',
  interior: 'INTERIOR',
  engine: 'LOCOMOTORA',
};

export const SAVE_KEY = 'ste-roca-save-v1';

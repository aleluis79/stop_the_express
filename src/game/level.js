// Deterministic level generator for the 10 roof cars, 10 interior cars and the locomotive cab.
import {
  ROOF_CARS,
  INTERIOR_CARS,
  CAR_LEN,
  CAR_GAP,
  PITCH,
  ROOF_Y,
  FLOOR_Y,
  ROOF_EXIT_X,
  INTERIOR_EXIT_X,
  INTERIOR_START_X,
  PLAYER_START_X,
  CART_HEIGHT,
  CART_HALF_W,
  GHOST_BASE_Y,
  ENGINE,
  DIFFICULTIES,
  STRAP_BAR_Y,
  roofCarStart,
  roofPlatformStart,
} from './constants.js';
import { Rng, hashSeed } from './rng.js';

const r2 = (v) => Math.round(v * 100) / 100;
const TAU = Math.PI * 2;

const MATE_CARS = {
  aprendiz: [3, 6, 9],
  guarda: [4, 8],
  sinfrenos: [5, 9],
};

const ROOF_THROWER_CARS = {
  aprendiz: [2, 3, 4, 5, 6, 7, 8, 9],
  guarda: [1, 2, 3, 4, 5, 6, 7, 8, 9],
  sinfrenos: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
};
const ROOF_EXTRA_THROWERS = {
  aprendiz: [],
  guarda: [5, 8],
  sinfrenos: [3, 5, 7, 9],
};

const ROOF_CHASER_CARS = {
  aprendiz: [2, 5, 8],
  guarda: [1, 3, 5, 7, 8],
  sinfrenos: [1, 2, 4, 5, 6, 7, 8, 9],
};

const ROOF_BIRD_CARS = {
  aprendiz: [0, 4, 7],
  guarda: [0, 3, 6, 8],
  sinfrenos: [1, 3, 5, 7, 9],
};

const INTERIOR_CART_CARS = {
  aprendiz: [2, 4, 6, 8],
  guarda: [1, 2, 3, 4, 5, 6, 7, 8, 9],
  sinfrenos: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
};
const INTERIOR_EXTRA_CARTS = {
  aprendiz: [],
  guarda: [5, 8],
  sinfrenos: [2, 4, 5, 6, 8, 9],
};

const INTERIOR_BIRD_CARS = {
  aprendiz: [[4, 4.2], [8, 6.0]],
  guarda: [[2, 4.2], [6, 5.2]],
  sinfrenos: [[1, 4.2], [4, 5.2], [7, 5.2]],
};

// spaced 6.4 units apart: one full jump clears a cart and still leaves room before the next one
const CART_SLOTS = [3.8, 10.2, 16.6];

/** Grid scan moving left from `start` to `end`; returns runs of x not blocked by `blocked`. */
function freeIntervals(start, end, blocked, step = 0.25) {
  const out = [];
  let runStart = null;
  let last = null;
  for (let x = start; x >= end - 1e-9; x -= step) {
    if (!blocked(x)) {
      if (runStart === null) runStart = x;
      last = x;
    } else if (runStart !== null) {
      out.push({ a: runStart, b: last, width: runStart - last });
      runStart = null;
      last = null;
    }
  }
  if (runStart !== null) out.push({ a: runStart, b: last, width: runStart - last });
  return out;
}

function pickFreeX(start, end, blocked, rng, margin = 0, prefer = 'rng') {
  const intervals = freeIntervals(start, end, (x) => blocked(x, margin), 0.2).filter((iv) => iv.width >= 0.4);
  if (!intervals.length) return null;
  if (prefer === 'longest') {
    const iv = intervals.reduce((a, b) => (b.width > a.width ? b : a));
    return (iv.a + iv.b) / 2;
  }
  const iv = rng.pick(intervals);
  return rng.range(iv.a, iv.b);
}

function buildRoofPickups(rng, diffId) {
  const pickups = [];
  let id = 0;
  const add = (kind, x, y, extra = {}) => {
    pickups.push({ id: `rp${id++}`, kind, x: r2(x), y: r2(y), collected: false, ...extra });
  };

  // 1. Every gap has a little arc of medialunas that rewards a confident jump.
  for (let k = 0; k < ROOF_CARS - 1; k++) {
    const gapCenter = roofCarStart(k) - CAR_LEN - CAR_GAP / 2;
    add('medialuna', gapCenter - 0.85, ROOF_Y + 1.9, { overGap: true });
    add('medialuna', gapCenter, ROOF_Y + 2.45, { overGap: true });
    add('medialuna', gapCenter + 0.85, ROOF_Y + 1.9, { overGap: true });
  }

  // 2. One pattern per carriage roof (bridges are world objects that travel over the train now,
  //    so pickups no longer need to dodge static gantries).
  for (let k = 0; k < ROOF_CARS; k++) {
    const start = roofPlatformStart(k);
    const a = start - 17.1;
    const b = start - 3.1;
    const width = b - a;
    const center = (a + b) / 2;
    if (width >= 4.8 && rng.chance(0.62)) {
      const spacing = Math.min(1.3, (width - 0.8) / 4);
      const heights = [1.45, 2.0, 2.35, 2.0, 1.45];
      for (let i = 0; i < 5; i++) add('medialuna', center + (i - 2) * spacing, ROOF_Y + heights[i]);
    } else {
      const count = 4;
      for (let i = 0; i < count; i++) add('medialuna', center + (i - (count - 1) / 2) * 1.05, ROOF_Y + 0.78);
    }
  }

  // 3. A mate per selected carriage, hovering over a jump arc in the middle of the roof.
  for (const k of MATE_CARS[diffId]) {
    const start = roofPlatformStart(k);
    const x = pickFreeX(start - 3.3, start - 16.8, () => false, rng, 2.05, 'longest');
    if (x !== null) add('mate', x, ROOF_Y + 2.32, { car: k });
  }

  return pickups;
}

function buildInteriorPickups(carts, rng, diffId) {
  const pickups = [];
  let id = 0;
  const add = (kind, x, y, extra = {}) => {
    pickups.push({ id: `ip${id++}`, kind, x: r2(x), y: r2(y), collected: false, ...extra });
  };
  const blockedByCart = (x, margin) => carts.some((c) => Math.abs(x - c.x) < c.halfW + margin);

  for (let k = 0; k < INTERIOR_CARS; k++) {
    const start = roofCarStart(k);
    const intervals = freeIntervals(start - 3.0, start - 17.2, (x) => blockedByCart(x, 1.25), 0.25).filter((iv) => iv.width >= 1.7);
    let madeArc = false;
    for (const iv of intervals) {
      const center = (iv.a + iv.b) / 2;
      if (!madeArc && iv.width >= 4.8 && rng.chance(0.55)) {
        const spacing = Math.min(1.25, (iv.width - 0.8) / 4);
        const heights = [1.45, 1.95, 2.3, 1.95, 1.45];
        for (let i = 0; i < 5; i++) add('medialuna', center + (i - 2) * spacing, FLOOR_Y + heights[i]);
        madeArc = true;
      } else if (iv.width >= 1.8) {
        const count = Math.max(2, Math.min(4, Math.floor(iv.width / 1.05)));
        for (let i = 0; i < count; i++) {
          add('medialuna', center + (i - (count - 1) / 2) * 1.05, FLOOR_Y + 0.78);
        }
      }
    }
  }

  for (const k of MATE_CARS[diffId]) {
    const start = roofCarStart(k);
    const x = pickFreeX(start - 3.2, start - 17.0, (px, margin) => blockedByCart(px, margin), rng, 1.3, 'longest');
    if (x !== null) add('mate', x, FLOOR_Y + 2.28, { car: k });
  }
  return pickups;
}

function buildRoofThrowers(diffId, rng) {
  const enemies = [];
  const baseCars = ROOF_THROWER_CARS[diffId];
  const extras = ROOF_EXTRA_THROWERS[diffId];
  let id = 0;
  for (let k = 0; k < ROOF_CARS; k++) {
    const count = (baseCars.includes(k) ? 1 : 0) + (extras.includes(k) ? 1 : 0);
    if (!count) continue;
    const start = roofCarStart(k);
    const placed = [];
    for (let n = 0; n < count; n++) {
      const blocked = (x) => placed.some((p) => Math.abs(p - x) < 2.9);
      let x = null;
      for (let attempt = 0; attempt < 50 && x === null; attempt++) {
        const candidate = start - rng.range(4.8, 17.1);
        if (!blocked(candidate)) x = candidate;
      }
      if (x === null) {
        // Guaranteed fallback: any free spot far enough from the previous thrower.
        x = start - (placed.length ? 16.0 : 12.0);
        if (placed.some((p) => Math.abs(p - x) < 2.5)) x = start - 10.5;
      }
      placed.push(x);
      enemies.push({
        id: `rt${id++}`,
        type: 'roofThrower',
        kind: 'roofThrower',
        x: r2(x),
        y: ROOF_Y,
        car: k,
        variant: rng.int(0, 1),
        firstKind: rng.chance(0.5) ? 'high' : 'low',
        initialCooldown: r2(rng.range(1.0, 1.8)),
        triggerX: r2(x + 15.5),
      });
    }
  }
  return enemies;
}

function buildStrapGeometry() {
  const straps = [];
  let id = 0;
  for (let k = 0; k < INTERIOR_CARS; k++) {
    const start = roofCarStart(k);
    for (let i = 0; i < 4; i++) {
      straps.push({ id: `s${id++}`, x: r2(start - (2.8 + i * 4.6)), car: k, barY: STRAP_BAR_Y });
    }
  }
  return straps;
}

function buildGhosts(diffId, rng, round) {
  const ghosts = [];
  let id = 0;
  const push = (car, baseX, amp, speed, phase, lane = 0) => {
    ghosts.push({
      id: `gh${id++}`,
      car,
      lane,
      baseX: r2(baseX),
      amp: r2(amp),
      speed: r2(speed * (1 + 0.04 * Math.min(4, round - 1))),
      phase: r2(phase),
      baseY: GHOST_BASE_Y,
    });
  };
  const cars = diffId === 'aprendiz' ? [3, 4, 5, 6, 7, 8, 9] : Array.from({ length: INTERIOR_CARS }, (_, k) => k);
  for (const k of cars) {
    const start = roofCarStart(k);
    push(k, start - 10, rng.range(2.4, 3.1), rng.range(0.82, 1.08), rng.range(0, TAU), 0);
    if (diffId === 'sinfrenos' && k >= 5) {
      push(k, start - (k % 2 === 0 ? 5.2 : 14.8), rng.range(1.5, 2.0), rng.range(1.0, 1.25), rng.range(0, TAU), 1);
    }
  }
  return ghosts;
}

function buildCarts(diffId, rng, round) {
  const carts = [];
  let id = 0;
  const base = INTERIOR_CART_CARS[diffId];
  const extras = INTERIOR_EXTRA_CARTS[diffId];
  for (let k = 0; k < INTERIOR_CARS; k++) {
    let count = (base.includes(k) ? 1 : 0) + (extras.includes(k) ? 1 : 0);
    if (round >= 2 && diffId !== 'aprendiz' && [1, 7].includes(k) && count < 2) count += 1;
    if (round >= 3 && diffId === 'sinfrenos' && [3, 6].includes(k) && count < 2) count += 1;
    if (!count) continue;
    const slots = rng.shuffle(CART_SLOTS);
    const start = roofCarStart(k);
    const picked = slots.slice(0, Math.min(count, 3));
    if (k === 0) {
      // Never put a cart at the very entrance of the first carriage.
      const idx = picked.indexOf(3.8);
      if (idx >= 0) picked[idx] = 10.2;
    }
    const unique = [...new Set(picked)].slice(0, count);
    for (const slot of unique) {
      carts.push({
        id: `c${id++}`,
        car: k,
        x: r2(start - slot),
        y: FLOOR_Y,
        halfW: CART_HALF_W,
        height: CART_HEIGHT,
      });
    }
  }
  return carts.sort((a, b) => b.x - a.x);
}

function buildInteriorSpawns(diffId, rng, round) {
  const out = [];
  let id = 0;
  const add = (car, offset, dir, delayBase = 0) => {
    const triggerX = r2(roofCarStart(car) - offset);
    if (triggerX <= INTERIOR_EXIT_X + 6) return;
    out.push({
      id: `is${id++}`,
      type: dir === 'behind' ? 'interiorChaser' : 'interiorWalker',
      kind: dir === 'behind' ? 'interiorChaser' : 'interiorWalker',
      dir,
      car,
      triggerX,
      initialCooldown: r2(rng.range(0.9, 1.5) + delayBase),
      variant: rng.int(0, 1),
      spawned: false,
    });
  };

  if (diffId === 'aprendiz') {
    for (let k = 1; k <= 8; k++) add(k, 3.0, 'front');
    add(4, 11.0, 'front', 0.4);
    add(7, 11.0, 'front', 0.4);
    add(3, 7.5, 'behind', 0.3);
    add(6, 7.5, 'behind', 0.3);
  } else if (diffId === 'guarda') {
    add(0, 7.0, 'front', 0.2);
    for (let k = 1; k <= 8; k++) add(k, 2.8, 'front');
    add(2, 12.0, 'front', 0.4);
    add(5, 12.0, 'front', 0.4);
    add(8, 12.0, 'front', 0.4);
    add(3, 8.0, 'behind', 0.3);
    add(6, 8.0, 'behind', 0.3);
    add(8, 8.5, 'behind', 0.5);
    if (round >= 2) {
      add(1, 16.0, 'front', 0.4);
      add(6, 16.0, 'front', 0.4);
    }
    if (round >= 3) {
      add(3, 16.0, 'front', 0.4);
      add(8, 16.0, 'front', 0.4);
    }
  } else {
    add(0, 5.5, 'front', 0.2);
    add(0, 12.5, 'front', 0.5);
    for (let k = 1; k <= 8; k++) {
      add(k, 2.8, 'front');
      add(k, 12.0, 'front', 0.4);
    }
    add(3, 17.0, 'front', 0.5);
    add(6, 17.0, 'front', 0.5);
    add(2, 7.5, 'behind', 0.3);
    add(4, 7.5, 'behind', 0.3);
    add(5, 14.0, 'behind', 0.5);
    add(6, 7.5, 'behind', 0.3);
    add(8, 7.5, 'behind', 0.5);
    if (round >= 2) {
      add(1, 16.5, 'front', 0.5);
      add(7, 16.5, 'front', 0.5);
    }
  }
  return out.sort((a, b) => b.triggerX - a.triggerX);
}

export function generateLevel({ seed = 305, difficulty = 'guarda', round = 1 } = {}) {
  const diffId = DIFFICULTIES[difficulty] ? difficulty : 'guarda';
  const diff = DIFFICULTIES[diffId];
  const safeRound = Math.max(1, Math.floor(round));
  const numericSeed = (Number(seed) >>> 0) || hashSeed(`${diffId}:${safeRound}`);
  const rng = new Rng((numericSeed ^ hashSeed(diffId) ^ Math.imul(safeRound, 0x9e3779b1)) >>> 0);
  const roundScale = r2(diff.roundScale + 0.08 * (safeRound - 1));

  // ------------------------------------------------------------------ roof
  const roofCars = Array.from({ length: ROOF_CARS }, (_, k) => ({
    index: k,
    start: roofPlatformStart(k),
    end: roofCarStart(k) - CAR_LEN,
    bodyStart: roofCarStart(k),
    center: roofCarStart(k) - CAR_LEN / 2,
    length: CAR_LEN,
  }));
  const roofPickups = buildRoofPickups(rng, diffId);
  const roofThrowers = buildRoofThrowers(diffId, rng);

  const roofChaserCars = [...ROOF_CHASER_CARS[diffId]];
  if (safeRound >= 2 && !roofChaserCars.includes(9)) roofChaserCars.push(9);
  if (safeRound >= 3 && diffId === 'guarda') roofChaserCars.push(4, 9);
  const roofSpawns = [...new Set(roofChaserCars)]
    .sort((a, b) => a - b)
    .map((car, i) => ({
      id: `rs${i}`,
      type: 'roofChaser',
      kind: 'roofChaser',
      dir: 'behind',
      car,
      triggerX: r2(roofCarStart(car) - 4.5),
      initialCooldown: r2(rng.range(1.0, 1.8)),
      variant: rng.int(0, 1),
      spawned: false,
    }));

  const roofBirdEvents = ROOF_BIRD_CARS[diffId].map((car, i) => ({
    id: `rb${i}`,
    car,
    triggerX: r2(roofCarStart(car) - (car === 0 ? 2.3 : 4.5)),
    spawned: false,
  }));

  const checkpoints = roofCars.map((c) => ({
    car: c.index,
    x: c.index === 0 ? PLAYER_START_X : r2(c.start - 2.6),
  }));

  const roof = {
    cars: roofCars,
    platforms: roofCars.map((c) => ({ index: c.index, start: roofPlatformStart(c.index), end: c.end })),
    startX: PLAYER_START_X,
    exitX: ROOF_EXIT_X,
    roofY: ROOF_Y,
    checkpoints,
    enemies: roofThrowers,
    spawns: roofSpawns,
    birdEvents: roofBirdEvents,
    pickups: roofPickups,
  };

  // -------------------------------------------------------------- interior
  const interiorCars = Array.from({ length: INTERIOR_CARS }, (_, k) => ({
    index: k,
    start: roofCarStart(k),
    end: roofCarStart(k) - PITCH + CAR_GAP,
    center: roofCarStart(k) - PITCH / 2,
    length: PITCH,
  }));
  const straps = buildStrapGeometry();
  const ghosts = buildGhosts(diffId, rng, safeRound);
  const carts = buildCarts(diffId, rng, safeRound);
  const interiorPickups = buildInteriorPickups(carts, rng, diffId);
  const interiorSpawns = buildInteriorSpawns(diffId, rng, safeRound);
  const interiorBirdEvents = INTERIOR_BIRD_CARS[diffId].map(([car, offset], i) => ({
    id: `ib${i}`,
    car,
    triggerX: r2(roofCarStart(car) - offset),
    spawned: false,
  }));

  const interior = {
    cars: interiorCars,
    startX: INTERIOR_START_X,
    exitX: INTERIOR_EXIT_X,
    floorY: FLOOR_Y,
    straps,
    ghosts,
    carts,
    pickups: interiorPickups,
    spawns: interiorSpawns,
    birdEvents: interiorBirdEvents,
  };

  // ---------------------------------------------------------------- engine
  const engine = {
    entryX: ENGINE.entryX,
    maxX: ENGINE.maxX,
    minX: ENGINE.minX,
    keyX: ENGINE.keyX,
    keyY: ENGINE.keyY,
    brakeX: ENGINE.brakeX,
    floorY: FLOOR_Y,
    bolt: { ...ENGINE.bolt, phase: r2(rng.range(0, TAU)) },
    key: { x: ENGINE.keyX, y: ENGINE.keyY, collected: false },
  };

  return {
    seed: numericSeed,
    difficulty: diffId,
    round: safeRound,
    roundScale,
    roof,
    interior,
    engine,
  };
}

export function countEnemies(level) {
  return (
    level.roof.enemies.length +
    level.roof.spawns.length +
    level.interior.spawns.length +
    level.interior.ghosts.length
  );
}

export function countPickups(level) {
  return level.roof.pickups.length + level.interior.pickups.length;
}

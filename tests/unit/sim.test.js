import { beforeEach, describe, expect, it } from 'vitest';
import { GameSim } from '../../src/game/sim.js';
import {
  ROOF_Y,
  FLOOR_Y,
  ROOF_CARS,
  INTERIOR_CARS,
  roofCarEnd,
  roofCarStart,
  HANG_Y,
  MOVE_SPEED,
  DIFFICULTIES,
  ENGINE,
  TRAIN_SPEED,
  BRIDGE_TUNING,
} from '../../src/game/constants.js';

const NONE = Object.freeze({ left: false, right: false, up: false, down: false, action: false });
const IN = (over = {}) => ({ ...NONE, ...over });
const DT = 1 / 60;

function run(sim, frames, input = NONE) {
  for (let i = 0; i < frames; i++) sim.step(DT, input);
}

function pulse(sim, key, extra = {}) {
  sim.step(DT, IN({ ...extra, [key]: true }));
  sim.step(DT, IN(extra));
}

function clearThreats(sim) {
  sim.enemies.length = 0;
  sim.projectiles.length = 0;
  sim.level.roof.spawns.length = 0;
  sim.level.interior.spawns.length = 0;
  sim.level.roof.birdEvents.length = 0;
  sim.level.interior.birdEvents.length = 0;
  sim.bird = null;
  sim.releasedBird = null;
}

function placeRoof(sim, x, y = ROOF_Y) {
  Object.assign(sim.player, { x, y, vx: 0, vy: 0, grounded: true, ducking: false, hanging: false, invuln: 0 });
}

function makeSim(overrides = {}) {
  return new GameSim({ difficulty: 'guarda', seed: 11, round: 1, ...overrides });
}

describe('GameSim — roof stage', () => {
  let sim;
  beforeEach(() => {
    sim = makeSim();
    clearThreats(sim);
  });

  it('starts a fresh service on the last carriage roof', () => {
    expect(sim.stage).toBe('roof');
    expect(sim.status).toBe('playing');
    expect(sim.hearts).toBe(DIFFICULTIES.guarda.hearts);
    expect(sim.player.y).toBeCloseTo(ROOF_Y, 5);
    expect(sim.player.x).toBeGreaterThan(0);
    expect(sim.score).toBe(0);
    expect(sim.level.roof.cars).toHaveLength(ROOF_CARS);
  });

  it('moves left and right at walking speed, facing the direction of travel', () => {
    const x0 = sim.player.x;
    run(sim, 30, IN({ left: true }));
    expect(sim.player.x).toBeLessThan(x0 - 3);
    expect(sim.player.facing).toBe(-1);
    const x1 = sim.player.x;
    run(sim, 20, IN({ right: true }));
    expect(sim.player.x).toBeGreaterThan(x1 + 1.5);
    expect(sim.player.facing).toBe(1);
  });

  it('jumps on a fresh press, respects variable height and cannot double-jump while held', () => {
    sim.step(DT, IN({ up: true }));
    expect(sim.player.grounded).toBe(false);
    expect(sim.player.vy).toBeGreaterThan(0);
    const startY = sim.player.y;
    run(sim, 12, IN({ up: true }));
    const apexHold = sim.player.y;
    expect(apexHold).toBeGreaterThan(startY + 1);

    let maxY = sim.player.y;
    let landed = false;
    for (let i = 0; i < 90; i++) {
      sim.step(DT, IN({ up: true }));
      maxY = Math.max(maxY, sim.player.y);
      if (sim.player.grounded) {
        landed = true;
        break;
      }
    }
    expect(landed).toBe(true);
    expect(sim.player.y).toBeCloseTo(ROOF_Y, 5);
    expect(maxY).toBeGreaterThan(startY);
    let bounced = false;
    for (let i = 0; i < 10; i++) {
      sim.step(DT, IN({ up: true }));
      if (!sim.player.grounded) bounced = true;
    }
    expect(bounced).toBe(false);
  });

  it('a held jump does not auto-bounce after landing', () => {
    sim.step(DT, IN({ up: true }));
    run(sim, 100, IN({ up: true }));
    expect(sim.player.grounded).toBe(true);
    expect(sim.player.y).toBeCloseTo(ROOF_Y, 5);
  });

  it('pressing jump while duck is held still launches a full jump instead of fast-falling', () => {
    sim.step(DT, IN({ up: true, down: true }));
    expect(sim.player.grounded).toBe(false);
    run(sim, 10, IN({ up: true, down: true }));
    expect(sim.player.y).toBeGreaterThan(ROOF_Y + 1.2);
    expect(sim.player.vy).toBeGreaterThan(0);
  });

  it('clears the first gap with a well-timed jump and advances the checkpoint', () => {
    let prevUp = false;
    for (let i = 0; i < 420; i++) {
      const edge = roofCarEnd(0);
      const wantJump = sim.player.grounded && sim.player.x <= edge + 1.55;
      const up = wantJump && !prevUp;
      sim.step(DT, IN({ left: true, up }));
      prevUp = up;
      if (sim.checkpoint.car >= 1) break;
    }
    expect(sim.checkpoint.car).toBeGreaterThanOrEqual(1);
    expect(sim.player.x).toBeLessThan(roofCarEnd(0));
    expect(sim.hearts).toBe(DIFFICULTIES.guarda.hearts);
  });

  it('falling into a gap costs a heart and respawns at the last safe carriage', () => {
    const hearts0 = sim.hearts;
    let fell = false;
    for (let i = 0; i < 420; i++) {
      sim.step(DT, IN({ left: true }));
      if (sim.hearts < hearts0) {
        fell = true;
        break;
      }
    }
    expect(fell).toBe(true);
    expect(sim.hearts).toBe(hearts0 - 1);
    expect(sim.player.x).toBeGreaterThan(roofCarEnd(0));
    expect(sim.player.y).toBeCloseTo(ROOF_Y, 5);
    expect(sim.player.invuln).toBeGreaterThan(0);
    expect(sim.falls).toBe(1);
  });

  it('ends the run when the last heart is lost in a gap', () => {
    sim.hearts = 1;
    run(sim, 420, IN({ left: true }));
    expect(sim.status).toBe('gameover');
    expect(sim.hearts).toBe(0);
  });

  it('streams low bridges over the train on the train clock (not glued to the roofs)', () => {
    const bs0 = sim.bridgeState();
    expect(bs0).toBeTruthy();
    expect(bs0.period).toBe(BRIDGE_TUNING.guarda.period);
    expect(bs0.warnLead).toBe(BRIDGE_TUNING.guarda.warnLead);
    expect(bs0.nextRel).toBeCloseTo(BRIDGE_TUNING.guarda.firstRel, 1);
    expect(bs0.clock).toBe(0);
    // the advance warning board travels ahead of the bridge, closer to the runner
    expect(bs0.signRel).toBeCloseTo(bs0.nextRel + BRIDGE_TUNING.guarda.warnLead, 5);
    expect(bs0.signRel).toBeGreaterThan(bs0.nextRel);
    expect(bs0.signRel).toBeLessThan(0);
    // after one second of travel the whole bridge sequence has moved TRAIN_SPEED units toward/past the runner
    run(sim, 60, NONE);
    const bs1 = sim.bridgeState();
    expect(bs1.nextRel - bs0.nextRel).toBeCloseTo(TRAIN_SPEED, 1);
    expect(bs1.clock).toBeCloseTo(TRAIN_SPEED, 5);
    expect(bs1.signRel - bs0.signRel).toBeCloseTo(TRAIN_SPEED, 1);
    // other stages have no bridges
    sim.beginStage('interior');
    expect(sim.bridgeState()).toBeNull();
  });

  it('a passing bridge hurts a standing runner but a ducking runner clears it unharmed', () => {
    // Guarda: first bridge sits 80 units ahead of the starting runner and closes at 14 u/s.
    // Start 10 units before it passes so the whole pass happens inside one second.
    sim.bridgeClock = 70;
    const hearts0 = sim.hearts;
    run(sim, 60, NONE);
    expect(sim.hearts).toBe(hearts0 - 1);
    expect(sim.events.some((e) => e.type === 'playerHit' && e.source === 'gantry')).toBe(true);

    const sim2 = makeSim();
    clearThreats(sim2);
    sim2.bridgeClock = 70;
    run(sim2, 60, IN({ down: true }));
    expect(sim2.hearts).toBe(hearts0);
    expect(sim2.player.ducking).toBe(true);
    expect(sim2.events.some((e) => e.type === 'playerHit')).toBe(false);
  });

  it('announces an approaching bridge, then clears the warning once it has passed', () => {
    const w0 = sim.bridgeState();
    expect(w0.warning).toBe(false);
    expect(w0.danger).toBe(false);
    run(sim, 30, NONE); // 0.5 s: the upcoming bridge enters the warning window
    const w1 = sim.bridgeState();
    expect(w1.warning).toBe(true);
    expect(w1.danger).toBe(false);
    expect(w1.signRel).toBeCloseTo(-13, 0); // its advance board is just ahead of the runner
    run(sim, 330, IN({ down: true })); // 5.5 s more: the bridge passes overhead and leaves
    const w2 = sim.bridgeState();
    expect(w2.warning).toBe(false);
    expect(w2.danger).toBe(false);
    expect(w2.nextRel).toBeLessThan(-60); // the next bridge is still far ahead
    expect(w2.signRel).toBeGreaterThan(w2.nextRel);
    expect(w2.signRel).toBeLessThan(0);
    expect(sim.hearts).toBe(DIFFICULTIES.guarda.hearts);
  });

  it('holds enemy fire while a low bridge approaches/passes, then resumes once clear', () => {
    placeRoof(sim, 2.0);
    sim.bridgeClock = 71; // nearest bridge 9 units ahead → inside the hold-fire window
    sim.addEnemy('roofThrower', sim.player.x - 7, 1, { initialCooldown: 0 });
    sim.projectiles.length = 0;
    sim.events.length = 0;
    run(sim, 40, IN({ down: true })); // 0.67 s: bridge reaches overhead, gate still closed
    expect(sim.events.some((e) => e.type === 'enemyWindup')).toBe(false);
    expect(sim.projectiles).toHaveLength(0);
    expect(sim.player.ducking).toBe(true);
    expect(sim.hearts).toBe(DIFFICULTIES.guarda.hearts);
    // keep ducking until the bridge has fully passed and the gate opens again
    run(sim, 80, IN({ down: true }));
    expect(sim.events.some((e) => e.type === 'enemyWindup')).toBe(true);
    expect(sim.projectiles.length).toBeGreaterThanOrEqual(1);
  });

  it('clears nuts in flight and cancels windups when a bridge enters its hold window', () => {
    placeRoof(sim, 2.0);
    // Guarda: the hold window opens once the nearest bridge is within 1.45 + 24 = 25.45 units
    // (raw = clock - 80, so just before clock 54.55).
    sim.bridgeClock = 54.3;
    const enemy = sim.addEnemy('roofThrower', sim.player.x - 9, 1, { initialCooldown: 0 });
    enemy.state = 'windup';
    enemy.windup = 0.25;
    enemy.pendingKind = 'low';
    sim.projectiles.push({ x: sim.player.x - 6, y: ROOF_Y + 0.42, vx: 7.4, vy: 0, kind: 'low', radius: 0.24, life: 4, owner: enemy.id });
    sim.events.length = 0;
    run(sim, 5, IN({ down: true }));
    expect(sim._nearestBridgeRel()).toBeGreaterThan(-(1.45 + 24));
    expect(sim.projectiles).toHaveLength(0);
    expect(enemy.state).toBe('idle');
    expect(sim.events.some((e) => e.type === 'throw' || e.type === 'enemyWindup')).toBe(false);
    // More frames under the hold window: no new nut is launched.
    run(sim, 30, IN({ down: true }));
    expect(sim.projectiles).toHaveLength(0);
    expect(sim.hearts).toBe(DIFFICULTIES.guarda.hearts);
  });

  it('tunes bridge spacing and warning lead per difficulty and tightens them in later rounds', () => {
    const easy = new GameSim({ difficulty: 'aprendiz', seed: 5, round: 1 });
    const normal = new GameSim({ difficulty: 'guarda', seed: 5, round: 1 });
    const hard = new GameSim({ difficulty: 'sinfrenos', seed: 5, round: 1 });
    expect(easy.bridgePeriod).toBeGreaterThan(normal.bridgePeriod);
    expect(normal.bridgePeriod).toBeGreaterThan(hard.bridgePeriod);
    expect(easy.bridgeWarnLead).toBeGreaterThan(normal.bridgeWarnLead);
    expect(normal.bridgeWarnLead).toBeGreaterThan(hard.bridgeWarnLead);
    const round3 = new GameSim({ difficulty: 'guarda', seed: 5, round: 3 });
    expect(round3.bridgePeriod).toBeLessThan(normal.bridgePeriod);
    expect(round3.bridgeWarnLead).toBeLessThan(normal.bridgeWarnLead);
    for (const s of [easy, normal, hard, round3]) {
      const bs = s.bridgeState();
      // every bridge still has its warning board ahead of it before the first pass
      expect(bs.signRel).toBeGreaterThan(bs.nextRel);
      expect(bs.signRel).toBeLessThan(0);
    }
    // a new service resets the bridge clock so its first bridge starts far ahead again
    run(normal, 240, IN({ down: true }));
    expect(normal.bridgeState().clock).toBeGreaterThan(40);
    normal.nextService();
    expect(normal.bridgeState().clock).toBe(0);
    expect(normal.bridgeState().nextRel).toBeLessThan(-60);
  });

  it('freezes the bridge clock when the run is won or lost', () => {
    sim.status = 'won';
    const c0 = sim.bridgeClock;
    run(sim, 60, NONE);
    expect(sim.bridgeClock).toBe(c0);
  });

  it('kicks a nearby enemy off the train and scores with a combo', () => {
    const enemy = sim.addEnemy('roofThrower', sim.player.x - 1.2, 1, { initialCooldown: 99 });
    pulse(sim, 'action');
    expect(enemy.state).toBe('flying');
    expect(sim.enemiesDefeated).toBe(1);
    expect(sim.score).toBeGreaterThanOrEqual(100);
    expect(sim.combo).toBe(1);
    expect(sim.events.some((e) => e.type === 'enemyHit' && e.method === 'kick')).toBe(true);
  });

  it('stomping an enemy from above knocks them out and bounces the player', () => {
    const enemy = sim.addEnemy('roofThrower', sim.player.x - 0.1, 1, { initialCooldown: 99 });
    Object.assign(sim.player, { y: ROOF_Y + 1.42, vy: -4, grounded: false });
    sim.step(DT, NONE);
    expect(enemy.state).toBe('flying');
    expect(sim.player.vy).toBeGreaterThan(2);
    expect(sim.score).toBeGreaterThanOrEqual(150);
    expect(sim.events.some((e) => e.type === 'enemyHit' && e.method === 'stomp')).toBe(true);
  });

  it('high projectiles hit a standing player, are ducked, and do not hit twice during invulnerability', () => {
    const hx = sim.player.x;
    sim.projectiles.push({ x: hx - 0.1, y: ROOF_Y + 1.35, vx: 0, vy: 0, kind: 'high', radius: 0.24, life: 2 });
    sim.step(DT, IN({ down: true }));
    expect(sim.player.ducking).toBe(true);
    expect(sim.hearts).toBe(DIFFICULTIES.guarda.hearts);
    sim.projectiles.length = 0;

    sim.step(DT, NONE);
    sim.projectiles.push({ x: hx - 0.1, y: ROOF_Y + 1.35, vx: 0, vy: 0, kind: 'high', radius: 0.24, life: 2 });
    sim.step(DT, NONE);
    expect(sim.hearts).toBe(DIFFICULTIES.guarda.hearts - 1);
    expect(sim.projectiles).toHaveLength(0);
    expect(sim.player.invuln).toBeGreaterThan(0);

    sim.projectiles.push({ x: hx - 0.1, y: ROOF_Y + 1.35, vx: 0, vy: 0, kind: 'high', radius: 0.24, life: 2 });
    sim.step(DT, NONE);
    expect(sim.hearts).toBe(DIFFICULTIES.guarda.hearts - 1);
  });

  it('low projectiles hit a standing runner but miss a player who jumped over them', () => {
    const hx = sim.player.x;
    sim.projectiles.push({ x: hx - 0.05, y: ROOF_Y + 0.42, vx: 0, vy: 0, kind: 'low', radius: 0.22, life: 2 });
    sim.step(DT, NONE);
    expect(sim.hearts).toBe(DIFFICULTIES.guarda.hearts - 1);

    const sim2 = makeSim();
    clearThreats(sim2);
    sim2.player.y = ROOF_Y + 1.1;
    sim2.player.grounded = false;
    sim2.player.vy = 2;
    sim2.projectiles.push({ x: sim2.player.x - 0.05, y: ROOF_Y + 0.42, vx: 0, vy: 0, kind: 'low', radius: 0.22, life: 2 });
    sim2.step(DT, NONE);
    expect(sim2.hearts).toBe(DIFFICULTIES.guarda.hearts);
  });

  it('kicks an enemy in body range instead of catching a passing chimango', () => {
    const enemy = sim.addEnemy('roofThrower', sim.player.x - 1.1, 1, { initialCooldown: 99 });
    sim.bird = { x: sim.player.x - 0.5, y: ROOF_Y + 2.0, vx: 0, phase: 0, active: true };
    pulse(sim, 'action');
    expect(enemy.state).toBe('flying');
    expect(sim.hasBird).toBe(false);
    expect(sim.bird).toBeTruthy();
    expect(sim.birdsCaught).toBe(0);
  });

  it('kicks an enemy in body range instead of releasing a carried chimango', () => {
    sim.hasBird = true;
    const enemy = sim.addEnemy('roofThrower', sim.player.x - 1.1, 1, { initialCooldown: 99 });
    pulse(sim, 'action');
    expect(enemy.state).toBe('flying');
    expect(sim.hasBird).toBe(true);
    expect(sim.releasedBird).toBeNull();
    expect(sim.events.some((e) => e.type === 'enemyHit' && e.method === 'kick')).toBe(true);
  });

  it('catches a chimango and releases it to knock out at most two enemies', () => {
    sim.bird = { x: sim.player.x - 0.6, y: ROOF_Y + 2.0, vx: 0, phase: 0, active: true };
    pulse(sim, 'action');
    expect(sim.hasBird).toBe(true);
    expect(sim.bird).toBeNull();
    expect(sim.birdsCaught).toBe(1);

    const foe = (x, id) =>
      Object.assign(Object.create(null), {
        id,
        kind: 'roofThrower',
        active: true,
        state: 'idle',
        x,
        y: ROOF_Y,
        vx: 0,
        vy: 0,
        spin: 0,
        dir: 1,
        speed: 0,
        throwTimer: 99,
        windup: 0,
        flyTimer: 0,
        hitCooldown: 0,
        standX: x,
      });
    const e1 = foe(sim.player.x - 3.0, 901);
    const e2 = foe(sim.player.x - 5.2, 902);
    const e3 = foe(sim.player.x - 7.4, 903);
    sim.enemies.push(e1, e2, e3);
    pulse(sim, 'action');
    expect(sim.hasBird).toBe(false);
    expect(sim.releasedBird).toBeTruthy();
    expect(sim.birdsReleased).toBe(1);
    run(sim, 60, NONE);
    expect(e1.state).toBe('flying');
    expect(e2.state).toBe('flying');
    expect(e3.state).toBe('idle');
    expect(sim.enemiesDefeated).toBe(2);
    expect(sim.releasedBird).toBeNull();
  });

  it('releases the chimango toward the direction the guard is facing', () => {
    const foe = (x, id) =>
      Object.assign(Object.create(null), {
        id,
        kind: 'roofThrower',
        active: true,
        state: 'idle',
        x,
        y: ROOF_Y,
        vx: 0,
        vy: 0,
        spin: 0,
        dir: 1,
        speed: 0,
        throwTimer: 99,
        windup: 0,
        flyTimer: 0,
        hitCooldown: 0,
        standX: x,
      });
    const px = sim.player.x;
    sim.hasBird = true;
    sim.player.facing = 1;
    const behind = foe(px + 3.0, 911);
    const ahead = foe(px - 3.0, 912);
    sim.enemies.push(behind, ahead);
    pulse(sim, 'action');
    expect(sim.releasedBird.vx).toBeGreaterThan(0);
    expect(sim.releasedBird.x).toBeGreaterThan(px);
    run(sim, 60, NONE);
    expect(behind.state).toBe('flying');
    expect(ahead.state).toBe('idle');
  });

  it('collects choripanes, builds a combo multiplier, heals with a mate and lets the combo expire', () => {
    const [p1, p2] = sim.pickups.filter((p) => p.kind === 'choripan');
    Object.assign(p1, { x: sim.player.x, y: ROOF_Y + 0.8, collected: false });
    Object.assign(p2, { x: 20, y: ROOF_Y + 0.8, collected: false });
    sim.step(DT, NONE);
    expect(p1.collected).toBe(true);
    expect(sim.score).toBe(50);
    expect(sim.combo).toBe(1);
    expect(sim.multiplier).toBe(1);

    Object.assign(p2, { x: sim.player.x, y: ROOF_Y + 0.8, collected: false });
    sim.step(DT, NONE);
    expect(p2.collected).toBe(true);
    expect(sim.score).toBe(150);
    expect(sim.combo).toBe(2);
    expect(sim.multiplier).toBe(2);

    const mate = sim.pickups.find((p) => p.kind === 'mate');
    expect(mate).toBeTruthy();
    sim.hearts = sim.maxHearts - 1;
    Object.assign(mate, { x: sim.player.x, y: ROOF_Y + 0.8, collected: false });
    const before = sim.score;
    sim.step(DT, NONE);
    expect(sim.hearts).toBe(sim.maxHearts);
    expect(sim.score).toBeGreaterThan(before);

    run(sim, 65, NONE); // wait until no accidental pickups matter
    const comboBefore = sim.combo;
    sim.comboTimer = 0.01;
    run(sim, 2, NONE);
    expect(sim.combo).toBe(0);
    expect(sim.multiplier).toBe(1);
    expect(comboBefore).toBeGreaterThanOrEqual(2);
  });

  it('enters the train when reaching the end of the roofs', () => {
    placeRoof(sim, sim.level.roof.exitX - 0.3);
    sim.step(DT, NONE);
    expect(sim.status).toBe('transition');
    expect(sim.transition.to).toBe('interior');
    run(sim, Math.ceil(sim.transition.duration / DT) + 3, NONE);
    expect(sim.stage).toBe('interior');
    expect(sim.status).toBe('playing');
    expect(sim.player.y).toBeCloseTo(FLOOR_Y, 5);
    expect(sim.events.some((e) => e.type === 'stageEntered' && e.stage === 'interior')).toBe(true);
  });
});

describe('GameSim — interior stage', () => {
  let sim;
  beforeEach(() => {
    sim = makeSim();
    clearThreats(sim);
    sim.beginStage('interior');
    clearThreats(sim);
  });

  it('enters the first carriage with straps, ghosts and walkable floor', () => {
    expect(sim.stage).toBe('interior');
    expect(sim.player.y).toBeCloseTo(FLOOR_Y, 5);
    expect(sim.level.interior.straps.length).toBeGreaterThan(20);
    expect(sim.ghosts.length).toBeGreaterThan(0);
  });

  it('grabs a strap with C (not E), hangs safely above floor enemies and drops on jump', () => {
    const strap = sim.level.interior.straps.find((s) => s.x < -1);
    Object.assign(sim.player, { x: strap.x + 0.2, y: FLOOR_Y, grounded: true, invuln: 0 });
    pulse(sim, 'action');
    expect(sim.player.hanging).toBe(false);
    pulse(sim, 'strap');
    expect(sim.player.hanging).toBe(true);
    expect(sim.player.y).toBeCloseTo(HANG_Y, 5);
    expect(sim.player.x).toBeCloseTo(strap.x, 5);

    const enemy = sim.addEnemy('walker', strap.x - 0.3, 1);
    enemy.speed = 0;
    enemy.throwTimer = 99;
    const hearts0 = sim.hearts;
    run(sim, 20, IN({ left: true }));
    expect(sim.player.x).toBeCloseTo(strap.x, 5);
    expect(sim.hearts).toBe(hearts0);

    enemy.active = false;
    sim.step(DT, IN({ up: true }));
    sim.step(DT, NONE);
    expect(sim.player.hanging).toBe(false);
    run(sim, 60, NONE);
    expect(sim.player.grounded).toBe(true);
    expect(sim.player.y).toBeCloseTo(FLOOR_Y, 5);
  });

  it('red spectres guard the straps: they ignore runners and jumpers but knock a hanging player down', () => {
    const ghost = sim.ghosts[0];
    Object.assign(sim.player, { x: -6, y: FLOOR_Y, grounded: true, invuln: 0 });
    Object.assign(ghost, { baseX: sim.player.x, amp: 0, baseY: 4.05, speed: 1, phase: 0 });
    run(sim, 10, NONE);
    expect(sim.hearts).toBe(DIFFICULTIES.guarda.hearts);

    // jumping over a luggage cart through a spectre is safe: they only hunt players on the straps
    Object.assign(sim.player, { x: -6, y: FLOOR_Y + 1.6, vy: 1, grounded: false, hanging: false, invuln: 0 });
    sim.step(DT, NONE);
    expect(sim.hearts).toBe(DIFFICULTIES.guarda.hearts);

    const strap = sim.level.interior.straps.find((s) => s.x < -1);
    Object.assign(sim.player, { x: strap.x, y: FLOOR_Y, vy: 0, grounded: true, invuln: 0 });
    pulse(sim, 'strap');
    expect(sim.player.hanging).toBe(true);
    Object.assign(ghost, { baseX: strap.x, amp: 0, baseY: 4.05, speed: 1, phase: 0 });
    sim.step(DT, NONE);
    expect(sim.player.hanging).toBe(false);
    expect(sim.hearts).toBe(DIFFICULTIES.guarda.hearts - 1);
    expect(sim.player.invuln).toBeGreaterThan(0);
  });

  it('low luggage carts block a runner but can be jumped over', () => {
    const cart = sim.level.interior.carts[0];
    sim.carts = [cart];
    Object.assign(sim.player, { x: cart.x + 2.6, y: FLOOR_Y, vx: 0, vy: 0, grounded: true, invuln: 0 });
    const hearts0 = sim.hearts;
    run(sim, 70, IN({ left: true }));
    expect(sim.hearts).toBe(hearts0 - 1);

    const sim2 = makeSim();
    clearThreats(sim2);
    sim2.beginStage('interior');
    clearThreats(sim2);
    sim2.carts = [cart];
    Object.assign(sim2.player, { x: cart.x + 3.3, y: FLOOR_Y, vx: 0, vy: 0, grounded: true, invuln: 0 });
    let prevUp = false;
    for (let i = 0; i < 110; i++) {
      const wantJump = sim2.player.grounded && sim2.player.y <= FLOOR_Y + 0.02 && sim2.player.x <= cart.x + 2.45;
      const up = wantJump && !prevUp;
      sim2.step(DT, IN({ left: true, up }));
      prevUp = up;
      if (sim2.player.x < cart.x - 2) break;
    }
    expect(sim2.hearts).toBe(hearts0);
    expect(sim2.player.x).toBeLessThan(cart.x - 1);
  });

  it('interior high projectiles are dodged by ducking and hit a standing player', () => {
    const px = sim.player.x;
    sim.projectiles.push({ x: px - 0.05, y: FLOOR_Y + 1.3, vx: 0, vy: 0, kind: 'high', radius: 0.22, life: 2 });
    sim.step(DT, IN({ down: true }));
    expect(sim.hearts).toBe(DIFFICULTIES.guarda.hearts);
    sim.projectiles.length = 0;
    sim.step(DT, NONE);

    sim.projectiles.push({ x: px - 0.05, y: FLOOR_Y + 1.3, vx: 0, vy: 0, kind: 'high', radius: 0.22, life: 2 });
    sim.step(DT, NONE);
    expect(sim.hearts).toBe(DIFFICULTIES.guarda.hearts - 1);
  });

  it('while hanging, projectiles pass harmlessly and only ghosts can strike the player', () => {
    const strap = sim.level.interior.straps.find((s) => s.x < -1);
    Object.assign(sim.player, { x: strap.x + 0.2, y: FLOOR_Y, vx: 0, vy: 0, grounded: true, invuln: 0 });
    pulse(sim, 'strap');
    expect(sim.player.hanging).toBe(true);
    const hearts0 = sim.hearts;
    const px = sim.player.x;
    sim.projectiles.push({ x: px, y: HANG_Y + 0.8, vx: 0, vy: 0, kind: 'high', radius: 0.3, life: 2 });
    sim.projectiles.push({ x: px, y: FLOOR_Y + 1.3, vx: 0, vy: 0, kind: 'low', radius: 0.3, life: 2 });
    run(sim, 3, NONE);
    expect(sim.hearts).toBe(hearts0);
    expect(sim.player.hanging).toBe(true);

    const ghost = sim.ghosts[0];
    Object.assign(ghost, { baseX: px, amp: 0, baseY: 4.05, speed: 1, phase: 0 });
    sim.step(DT, NONE);
    expect(sim.player.hanging).toBe(false);
    expect(sim.hearts).toBe(hearts0 - 1);
  });

  it('front walkers approach, wind up and throw at the player', () => {
    const enemy = sim.addEnemy('walker', -8, 1);
    enemy.throwTimer = 0.05;
    enemy.windup = 0;
    sim.projectiles.length = 0;
    run(sim, 60, NONE);
    expect(sim.projectiles.length).toBeGreaterThanOrEqual(1);
    expect(['high', 'low']).toContain(sim.projectiles[0].kind);
  });

  it('spaces enemy throws so two Rojos cannot wind up overlapping projectiles', () => {
    const a = sim.addEnemy('walker', -7.5, 1);
    const b = sim.addEnemy('walker', -9.5, 1);
    a.throwTimer = 0;
    b.throwTimer = 0;
    sim.projectiles.length = 0;
    sim.events.length = 0;
    run(sim, 150, NONE);
    const throws = sim.events.filter((e) => e.type === 'throw' && Number.isFinite(e.at));
    expect(throws.length).toBeGreaterThanOrEqual(2);
    for (let i = 1; i < throws.length; i++) {
      expect(throws[i].at - throws[i - 1].at).toBeGreaterThanOrEqual(0.55);
    }
  });

  it('never sends two incoming projectiles at the player at the same time', () => {
    const a = sim.addEnemy('walker', -11, 1);
    const b = sim.addEnemy('walker', -13.5, 1);
    a.throwTimer = 0;
    b.throwTimer = 0;
    sim.projectiles.length = 0;
    let maxIncoming = 0;
    for (let i = 0; i < 300; i++) {
      sim.step(DT, NONE);
      const p = sim.player;
      const incoming = sim.projectiles.filter((q) => {
        const aheadOrNear = q.vx > 0 ? q.x < p.x + 1.0 : q.x > p.x - 1.0;
        return aheadOrNear && Math.abs(q.x - p.x) < 15;
      }).length;
      maxIncoming = Math.max(maxIncoming, incoming);
    }
    expect(maxIncoming).toBeLessThanOrEqual(1);
    expect(sim.events.filter((e) => e.type === 'throw').length).toBeGreaterThanOrEqual(2);
  });

  it('reaches the locomotive cab at the end of the carriages', () => {
    Object.assign(sim.player, { x: sim.level.interior.exitX - 0.2, y: FLOOR_Y, grounded: true, invuln: 2 });
    sim.step(DT, NONE);
    expect(sim.status).toBe('transition');
    expect(sim.transition.to).toBe('engine');
    run(sim, Math.ceil(sim.transition.duration / DT) + 3, NONE);
    expect(sim.stage).toBe('engine');
    expect(sim.status).toBe('playing');
    expect(sim.player.y).toBeCloseTo(FLOOR_Y, 5);
    expect(sim.player.x).toBeCloseTo(ENGINE.entryX, 4);
  });
});

describe('GameSim — locomotive cab and progression', () => {
  let sim;
  beforeEach(() => {
    sim = makeSim();
    sim.beginStage('engine');
  });

  it('will not stop the train without the key, but picks up the key and pulls the brake with it', () => {
    Object.assign(sim.player, { x: ENGINE.brakeX + 0.5, y: FLOOR_Y, grounded: true, invuln: 0 });
    pulse(sim, 'action');
    expect(sim.status).toBe('playing');
    expect(sim.hasKey).toBe(false);
    expect(sim.events.some((e) => e.type === 'needKey')).toBe(true);

    sim.bolt.active = false;
    Object.assign(sim.player, { x: ENGINE.keyX, y: FLOOR_Y, vx: 0, vy: 0, grounded: true });
    sim.step(DT, IN({ up: true }));
    run(sim, 45, IN({ up: true }));
    expect(sim.hasKey).toBe(true);
    expect(sim.key.collected).toBe(true);
    expect(sim.score).toBeGreaterThanOrEqual(300);

    Object.assign(sim.player, { x: ENGINE.brakeX + 0.5, y: FLOOR_Y, grounded: true, vx: 0, vy: 0 });
    run(sim, 3, NONE);
    pulse(sim, 'action');
    expect(sim.status).toBe('won');
    expect(sim.lastBonus).toBeTruthy();
    expect(sim.lastBonus.perfect).toBeGreaterThanOrEqual(0);
    expect(sim.lastBonus.time).toBeGreaterThanOrEqual(0);
    expect(sim.events.some((e) => e.type === 'win')).toBe(true);
  });

  it('the bouncing bolt hurts when it intersects the player', () => {
    sim.hearts = 2;
    sim.player.invuln = 0;
    let hit = false;
    for (let i = 0; i < 180 && !hit; i++) {
      Object.assign(sim.player, { x: sim.bolt.x, y: FLOOR_Y, vx: 0, vy: 0, grounded: true, hanging: false });
      sim.step(DT, NONE);
      if (sim.hearts < 2) hit = true;
    }
    expect(hit).toBe(true);
  });

  it('awards time and no-damage bonuses on victory and computes medals', () => {
    sim.bolt.active = false;
    sim.hasKey = true;
    sim.elapsed = 80;
    sim.damageTaken = 0;
    Object.assign(sim.player, { x: ENGINE.brakeX + 0.5, y: FLOOR_Y, grounded: true });
    pulse(sim, 'action');
    expect(sim.status).toBe('won');
    expect(sim.lastBonus.time).toBeGreaterThan(500);
    expect(sim.lastBonus.perfect).toBe(1000);
    expect(sim.medals).toContain('primer-servicio');
    expect(sim.medals).toContain('sin-rasguno');
  });

  it('nextService loops back to the roofs with a fresh, harder level while carrying the score', () => {
    sim.bolt.active = false;
    sim.hasKey = true;
    sim.score = 2500;
    sim.elapsed = 90;
    Object.assign(sim.player, { x: ENGINE.brakeX + 0.5, y: FLOOR_Y, grounded: true });
    pulse(sim, 'action');
    expect(sim.status).toBe('won');
    const finalScore = sim.score;
    const oldSeed = sim.level.seed;
    sim.nextService();
    expect(sim.round).toBe(2);
    expect(sim.stage).toBe('roof');
    expect(sim.status).toBe('playing');
    expect(sim.score).toBe(finalScore);
    expect(sim.hearts).toBe(sim.maxHearts);
    expect(sim.elapsed).toBe(0);
    expect(sim.level.seed).not.toBe(oldSeed);
    expect(sim.level.roundScale).toBeGreaterThan(1);
    expect(sim.hasKey).toBe(false);
  });

  it('replays identically for the same seed and inputs', () => {
    const make = () => {
      const s = makeSim({ seed: 321 });
      clearThreats(s);
      for (let i = 0; i < 360; i++) {
        const t = i % 90;
        s.step(DT, IN({ left: true, right: t > 70, up: t % 41 === 0, down: t > 50 && t < 60, action: t % 37 === 0 }));
      }
      return JSON.stringify({
        x: s.player.x,
        y: s.player.y,
        vx: s.player.vx,
        vy: s.player.vy,
        score: s.score,
        hearts: s.hearts,
        combo: s.combo,
        elapsed: s.elapsed,
        checkpoint: s.checkpoint,
      });
    };
    expect(make()).toBe(make());
  });
});

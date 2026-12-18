// Deterministic, render-free game simulation. The Three.js view and audio only read its state and events.
import {
  ROOF_Y,
  FLOOR_Y,
  PLAYER_HALF_W,
  PLAYER_HEIGHT,
  PLAYER_DUCK_HEIGHT,
  MOVE_SPEED,
  BACK_SPEED,
  CROUCH_SPEED,
  MOVE_ACCEL,
  JUMP_V,
  GRAVITY,
  MAX_FALL,
  COYOTE_TIME,
  JUMP_BUFFER,
  KNOCKBACK_TIME,
  COMBO_TIME,
  HANG_Y,
  HANG_REACH,
  HANG_REGRAB,
  GHOST_AMP_Y,
  GHOST_HALF_W,
  GHOST_HALF_H,
  ENEMY_HALF_W,
  ENEMY_HEIGHT,
  ENEMY_SPEED,
  KICK_TIME,
  KICK_REACH,
  KICK_HEIGHT,
  STOMP_BOUNCE,
  PROJECTILE_SPEED,
  PROJECTILE_RADIUS,
  PROJECTILE_HIGH_OFFSET,
  PROJECTILE_LOW_OFFSET,
  THROW_RANGE_MIN,
  THROW_RANGE_MAX,
  THROW_WINDUP,
  BIRD_SPEED,
  BIRD_CATCH_REACH,
  RELEASED_BIRD_SPEED,
  RELEASED_BIRD_HITS,
  PICKUP_RADIUS,
  SCORE,
  ENGINE,
  DIFFICULTIES,
  ROOF_START_X,
  INTERIOR_MAX_X,
  TRAIN_SPEED,
  GANTRY_BOTTOM,
  GANTRY_HALF_W,
  BRIDGE_TUNING,
  roofPlatformAt,
} from './constants.js';
import { generateLevel } from './level.js';
import { comboMultiplier, computeMedals } from './scoring.js';

const NONE = Object.freeze({ left: false, right: false, up: false, down: false, action: false, strap: false });
const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const moveToward = (v, target, maxDelta) => {
  if (v < target) return Math.min(target, v + maxDelta);
  if (v > target) return Math.max(target, v - maxDelta);
  return target;
};
const wrapPositive = (v, period) => ((v % period) + period) % period;
const wrapNearest = (v, period) => wrapPositive(v + period / 2, period) - period / 2;

export class GameSim {
  constructor({ difficulty = 'guarda', seed = 305, round = 1, score = 0, servicesCleared = 0, carried = {} } = {}) {
    this.difficulty = DIFFICULTIES[difficulty] ? difficulty : 'guarda';
    this.diff = DIFFICULTIES[this.difficulty];
    this.seedInput = seed;
    this.round = Math.max(1, Math.floor(round));
    this.score = Math.max(0, Math.floor(score));
    this.servicesCleared = servicesCleared;
    this.flags = {};

    this.hearts = this.diff.hearts;
    this.maxHearts = this.diff.hearts;
    this.elapsed = 0;
    this.totalElapsed = carried.totalElapsed ?? 0;
    this.stageTime = 0;

    this.combo = 0;
    this.comboTimer = 0;
    this.multiplier = 1;
    this.maxCombo = carried.maxCombo ?? 1;

    this.enemiesDefeated = carried.enemiesDefeated ?? 0;
    this.birdsCaught = carried.birdsCaught ?? 0;
    this.birdsReleased = carried.birdsReleased ?? 0;
    this.birdDoubleKills = carried.birdDoubleKills ?? 0;
    this.choripanes = carried.choripanes ?? carried.medialunas ?? 0;
    this.mates = carried.mates ?? 0;
    this.pickupsCollected = carried.pickupsCollected ?? 0;
    this.damageTaken = carried.damageTaken ?? 0;
    this.damageThisService = 0;
    this.falls = carried.falls ?? 0;

    this.hasBird = false;
    this.hasKey = false;
    this.throwGate = 0;
    this.events = [];
    this.prevInput = { ...NONE };
    this.lastBonus = null;
    this.medals = [];
    this.status = 'playing';
    this.stage = 'roof';
    this.transition = null;
    this._enemySeq = 0;

    // Roof bridges are periodic world objects (not fixed level geometry): see _configureRoofBridges.
    this.bridgePeriod = BRIDGE_TUNING.guarda.period;
    this.bridgeWarnLead = BRIDGE_TUNING.guarda.warnLead;
    this.bridgeFirstWorld = 0;
    this.bridgeClock = 0;

    this.level = generateLevel({ seed: this.seedInput, difficulty: this.difficulty, round: this.round });
    this.player = this._makePlayer();
    this.beginStage('roof', { initial: true });
  }

  // ------------------------------------------------------------------ events
  _emit(type, data = {}) {
    this.events.push({ type, ...data });
    if (this.events.length > 500) this.events.splice(0, this.events.length - 500);
  }

  takeEvents() {
    const out = this.events;
    this.events = [];
    return out;
  }

  // ------------------------------------------------------------------ setup
  _makePlayer() {
    return {
      x: ROOF_Y,
      y: ROOF_Y,
      vx: 0,
      vy: 0,
      facing: -1,
      grounded: true,
      ducking: false,
      hanging: false,
      strapId: null,
      invuln: 0,
      coyote: COYOTE_TIME,
      jumpBuffer: 0,
      kickTimer: 0,
      knockbackTimer: 0,
      regrabTimer: 0,
      airTime: 0,
      isJumping: false,
    };
  }

  beginStage(stage, { initial = false } = {}) {
    this.stage = stage;
    this.stageTime = 0;
    this.status = 'playing';
    this.transition = null;
    this.throwGate = 0.25;
    this._bridgeHoldPrev = false;
    this.enemies = [];
    this.projectiles = [];
    this.ghosts = [];
    this.carts = [];
    this.straps = [];
    this.spawns = [];
    this.birdEvents = [];
    this.pickups = [];
    this.bird = null;
    this.releasedBird = null;
    this.key = null;
    this.bolt = null;
    this.brake = null;
    this.prevInput = { ...NONE };

    const p = this._makePlayer();
    this.player = p;

    if (stage === 'roof') {
      p.x = this.level.roof.startX;
      p.y = ROOF_Y;
      p.grounded = true;
      this.checkpoint = { car: 0, x: this.level.roof.startX };
      this._configureRoofBridges();
      for (const t of this.level.roof.enemies) {
        this.addEnemy('roofThrower', t.x, 1, {
          id: t.id,
          active: false,
          triggerX: t.triggerX,
          initialCooldown: t.initialCooldown,
          variant: t.variant,
          firstKind: t.firstKind,
          car: t.car,
          y: ROOF_Y,
        });
      }
      this.spawns = this.level.roof.spawns.map((s) => ({ ...s, spawned: false }));
      this.birdEvents = this.level.roof.birdEvents.map((e) => ({ ...e, spawned: false }));
      this.pickups = this.level.roof.pickups.map((pu) => ({ ...pu, collected: false }));
    } else if (stage === 'interior') {
      p.x = this.level.interior.startX;
      p.y = FLOOR_Y;
      p.grounded = true;
      this.straps = this.level.interior.straps.map((s) => ({ ...s }));
      this.ghosts = this.level.interior.ghosts.map((g) => ({ ...g, x: g.baseX, y: g.baseY }));
      this.carts = this.level.interior.carts.map((c) => ({ ...c }));
      this.spawns = this.level.interior.spawns.map((s) => ({ ...s, spawned: false }));
      this.birdEvents = this.level.interior.birdEvents.map((e) => ({ ...e, spawned: false }));
      this.pickups = this.level.interior.pickups.map((pu) => ({ ...pu, collected: false }));
    } else if (stage === 'engine') {
      p.x = this.level.engine.entryX;
      p.y = FLOOR_Y;
      p.grounded = true;
      this.hasBird = false;
      this.hasKey = false;
      this.key = { ...this.level.engine.key, collected: false, bob: 0 };
      this.bolt = { ...this.level.engine.bolt, active: true, x: 0, y: 0, spin: 0 };
      this.brake = { x: this.level.engine.brakeX, pulled: false };
      this._updateBolt(0);
    }

    if (!initial) this._emit('stageEntered', { stage, round: this.round });
  }

  addEnemy(kind, x, dir = 1, opts = {}) {
    const normalized = kind === 'interiorWalker' ? 'walker' : kind === 'chaser' ? 'interiorChaser' : kind;
    const isRoof = normalized === 'roofThrower' || normalized === 'roofChaser';
    const roundScale = this.level.roundScale;
    let baseSpeed = 0;
    if (normalized === 'walker') baseSpeed = ENEMY_SPEED * this.diff.enemySpeed * roundScale;
    else if (normalized === 'roofChaser' || normalized === 'interiorChaser') {
      baseSpeed = MOVE_SPEED * this.diff.chaserFactor * roundScale;
    }
    const variant = opts.variant ?? 0;
    const firstKind = opts.firstKind ?? (variant ? 'low' : 'high');
    const enemy = {
      id: opts.id ?? `en${this._enemySeq++}`,
      kind: normalized,
      active: opts.active ?? true,
      spawned: opts.active === false ? false : true,
      state: 'idle',
      x,
      y: opts.y ?? (isRoof ? ROOF_Y : FLOOR_Y),
      vx: 0,
      vy: 0,
      dir,
      facing: dir,
      speed: baseSpeed,
      baseSpeed,
      throwTimer: opts.initialCooldown ?? 1.1,
      windup: 0,
      pendingKind: firstKind,
      throwKind: firstKind,
      variant,
      triggerX: opts.triggerX ?? -Infinity,
      flyTimer: 0,
      spin: 0,
      spinRate: 0,
      grounded: true,
      car: opts.car ?? 0,
    };
    if (normalized === 'roofThrower') {
      enemy.speed = 0;
      enemy.baseSpeed = 0;
      enemy.dir = 1;
      enemy.facing = 1;
    }
    this.enemies.push(enemy);
    return enemy;
  }

  // ------------------------------------------------------------------ main tick
  step(dt = 1 / 60, input = NONE) {
    if (!(dt > 0)) return;
    const prev = this.prevInput;
    const pressed = {
      jump: Boolean(input.up) && !prev.up,
      action: Boolean(input.action) && !prev.action,
      strap: Boolean(input.strap) && !prev.strap,
      down: Boolean(input.down) && !prev.down,
    };
    this.prevInput = { ...NONE, ...input };

    if (this.status === 'transition') {
      this.transition.timer -= dt;
      if (this.transition.timer <= 0) this._finishTransition();
      return;
    }
    if (this.status !== 'playing') return;

    this.elapsed += dt;
    this.stageTime += dt;
    if (this.stage === 'roof') {
      this.bridgeClock += dt * TRAIN_SPEED;
      // As a bridge enters its warning/hold window, any nut still in flight is cleared and Rojos
      // hold their fire until it has passed: a bridge is always solved by ducking alone.
      const hold = this._playerUnderGantry();
      if (hold && !this._bridgeHoldPrev) this.projectiles.length = 0;
      this._bridgeHoldPrev = hold;
    }

    const p = this.player;
    p.invuln = Math.max(0, p.invuln - dt);
    p.kickTimer = Math.max(0, p.kickTimer - dt);
    p.knockbackTimer = Math.max(0, p.knockbackTimer - dt);
    p.regrabTimer = Math.max(0, p.regrabTimer - dt);
    p.jumpBuffer = Math.max(0, p.jumpBuffer - dt);
    p.coyote = Math.max(0, p.coyote - dt);
    this.throwGate = Math.max(0, this.throwGate - dt);

    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.comboTimer = 0;
        this.combo = 0;
        this.multiplier = 1;
      }
    }

    if (this.stage === 'engine') this._updateBolt(dt);

    this._handleAction(pressed);
    this._updatePlayer(dt, input, pressed);
    if (this.status !== 'playing') return;

    this._updateSpawns();
    this._updateBirdEvents();
    this._updateBird(dt);
    this._updateEnemies(dt);
    if (this.status !== 'playing') return;

    this._updateProjectiles(dt);
    if (this.status !== 'playing') return;

    this._updateReleasedBird(dt);
    this._updateGhosts();
    if (this.status !== 'playing') return;

    this._updatePickups();
    this._updateEngineInteractions(pressed);
    if (this.status !== 'playing') return;

    this._checkExits();
  }

  // ------------------------------------------------------------------ actions
  _handleAction(pressed) {
    const p = this.player;
    // C is the dedicated strap key inside the carriages: it only grabs a nearby strap.
    if (pressed.strap && !pressed.action) {
      if (this.stage === 'interior' && !p.hanging) {
        const strap = this._nearestStrap(p.x);
        if (strap) this._grabStrap(strap);
      }
      return;
    }
    if (!pressed.action) return;
    // E is context sensitive. A Rojo in body range always gets kicked first, even if we carry a bird
    // or one is flying past; only with nobody in range do we release/catch a chimango.
    if (this._enemyInKickRange()) {
      p.kickTimer = KICK_TIME;
      this._emit('kick', { x: p.x, y: p.y, facing: p.facing });
      return;
    }
    if (this.hasBird && this.stage !== 'engine') {
      const y = this.stage === 'roof' ? ROOF_Y + 0.95 : FLOOR_Y + 1.0;
      const dir = p.facing >= 0 ? 1 : -1;
      const x = p.x + dir * 0.45;
      this.hasBird = false;
      this.birdsReleased += 1;
      this.releasedBird = { x, y, vx: dir * RELEASED_BIRD_SPEED, dir, hits: 0, age: 0 };
      this._emit('birdRelease', { x, y, dir });
      return;
    }
    if (this.bird && this.bird.active) {
      const by = this.bird.y ?? p.y + 1.2;
      const cy = p.y + (p.ducking ? 0.6 : 1.2);
      if (Math.abs(this.bird.x - p.x) <= BIRD_CATCH_REACH && Math.abs(by - cy) <= 2.3) {
        this.bird = null;
        this.hasBird = true;
        this.birdsCaught += 1;
        this._emit('birdCatch', { x: p.x, y: by });
        return;
      }
    }
    // Touch/gamepad send action + strap together; keep the original context-sensitive strap fallback.
    if (pressed.strap && this.stage === 'interior' && !p.hanging) {
      const strap = this._nearestStrap(p.x);
      if (strap) {
        this._grabStrap(strap);
        return;
      }
    }
    p.kickTimer = KICK_TIME;
    this._emit('kick', { x: p.x, y: p.y, facing: p.facing });
  }

  _enemyInKickRange() {
    const p = this.player;
    const cy1 = p.y + (p.ducking ? PLAYER_DUCK_HEIGHT : PLAYER_HEIGHT) / 2;
    for (const e of this.enemies) {
      if (!e.active || e.state === 'flying') continue;
      const dx = Math.abs(e.x - p.x);
      const cy2 = e.y + ENEMY_HEIGHT / 2;
      if (dx <= KICK_REACH + ENEMY_HALF_W * 0.3 && Math.abs(cy1 - cy2) <= KICK_HEIGHT) return true;
    }
    return false;
  }

  _grabStrap(strap) {
    const p = this.player;
    p.hanging = true;
    p.strapId = strap.id;
    p.x = strap.x;
    p.y = HANG_Y;
    p.vx = 0;
    p.vy = 0;
    p.grounded = false;
    p.ducking = false;
    p.isJumping = false;
    p.coyote = 0;
    p.airTime = 0;
    p.jumpBuffer = 0;
    this._emit('strapGrab', { x: p.x, y: p.y, strapId: strap.id });
  }

  _bumpCombo() {
    this.combo += 1;
    this.comboTimer = COMBO_TIME;
    this.multiplier = comboMultiplier(this.combo);
    this.maxCombo = Math.max(this.maxCombo, this.multiplier);
  }

  // ------------------------------------------------------------------ player
  _nearestStrap(x) {
    let best = null;
    let bestD = Infinity;
    for (const s of this.straps) {
      const d = Math.abs(s.x - x);
      if (d <= HANG_REACH && d < bestD) {
        bestD = d;
        best = s;
      }
    }
    return best;
  }

  _groundAt(x) {
    if (this.stage === 'roof') return roofPlatformAt(x) >= 0 ? ROOF_Y : null;
    if (this.stage === 'interior') {
      let g = FLOOR_Y;
      for (const c of this.carts) {
        if (Math.abs(x - c.x) <= c.halfW + 0.2) g = Math.max(g, c.y + c.height);
      }
      return g;
    }
    if (x < ENGINE.minX - 0.35 || x > ENGINE.maxX + 0.35) return null;
    return FLOOR_Y;
  }

  _updatePlayer(dt, input, pressed) {
    const p = this.player;
    const roof = this.stage === 'roof';
    const interior = this.stage === 'interior';

    if (p.hanging) {
      const strap = this.straps.find((s) => s.id === p.strapId);
      if (!strap) {
        p.hanging = false;
        p.strapId = null;
      } else {
        p.x = strap.x;
        p.y = HANG_Y;
        p.vx = 0;
        p.vy = 0;
        p.grounded = false;
        p.ducking = false;
        p.isJumping = false;
        if (pressed.jump || pressed.down) {
          p.hanging = false;
          p.strapId = null;
          p.regrabTimer = HANG_REGRAB;
          p.knockbackTimer = 0;
          this._emit('strapRelease', { x: p.x, y: p.y });
        }
        return;
      }
    }

    if (p.grounded) p.coyote = COYOTE_TIME;
    if (pressed.jump) p.jumpBuffer = JUMP_BUFFER;

    const canControl = p.knockbackTimer <= 0;
    if (p.jumpBuffer > 0 && (p.grounded || p.coyote > 0) && canControl) {
      p.vy = JUMP_V;
      p.grounded = false;
      p.coyote = 0;
      p.jumpBuffer = 0;
      p.isJumping = true;
      p.ducking = false;
      p.airTime = 0;
      this._emit('jump', { x: p.x, y: p.y });
    }
    // Releasing jump early cuts the arc, but even a tap clears a carriage gap comfortably.
    if (p.isJumping && !input.up && p.vy > 8.6) p.vy = 8.6;

    let target = 0;
    if (canControl) {
      if (input.left && !input.right) target = -MOVE_SPEED;
      else if (input.right && !input.left) target = BACK_SPEED;

      if (p.grounded && input.down) {
        p.ducking = true;
        if (target < 0) target = -CROUCH_SPEED;
        else if (target > 0) target = CROUCH_SPEED * 0.8;
        else target = 0;
      } else {
        p.ducking = false;
      }
      if (target < 0) p.facing = -1;
      else if (target > 0) p.facing = 1;
    }

    if (!canControl) {
      p.ducking = false;
      p.vx -= p.vx * Math.min(1, 2.2 * dt);
    } else {
      p.vx = moveToward(p.vx, target, MOVE_ACCEL * dt);
    }

    // fast-fall only when not rising from a jump; pressing jump with duck held must still launch cleanly
    if (!p.grounded && input.down && !p.hanging && canControl && !p.isJumping) p.vy -= 30 * dt;

    p.x += p.vx * dt;
    if (roof) p.x = Math.min(p.x, ROOF_START_X - PLAYER_HALF_W);
    else if (interior) p.x = Math.min(p.x, INTERIOR_MAX_X);
    else p.x = clamp(p.x, ENGINE.minX, ENGINE.maxX);

    if (p.grounded) {
      const g = this._groundAt(p.x);
      if (g === null || g < p.y - 0.06) {
        p.grounded = false;
        p.isJumping = false;
        p.ducking = false;
      } else if (Math.abs(g - p.y) <= 0.06) {
        p.y = g;
      }
    } else {
      const prevY = p.y;
      p.vy = Math.max(-MAX_FALL, p.vy - GRAVITY * dt);
      p.y += p.vy * dt;
      p.airTime += dt;
      if (p.vy <= 0) {
        const g = this._groundAt(p.x);
        if (g !== null && prevY >= g - 0.07 && p.y <= g + 0.02) {
          p.y = g;
          p.vy = 0;
          p.grounded = true;
          p.isJumping = false;
          p.coyote = COYOTE_TIME;
          p.ducking = canControl && Boolean(input.down);
          const air = p.airTime;
          p.airTime = 0;
          this._onLand(air, roof, input);
        }
      }
    }

    if (p.grounded && canControl) p.ducking = Boolean(input.down);
    if (!p.grounded) p.ducking = false;

    if (roof && p.y < ROOF_Y - 1.15) {
      this._fallInGap();
      return;
    }
    if (roof) this._checkBridges();
    if (interior) this._checkCartSides();
    if (p.invuln > 0 || this.status !== 'playing') return;
  }

  _onLand(air, roof, input) {
    const p = this.player;
    if (air > 0.1) {
      this._emit('land', { x: p.x, y: p.y, air, hard: air > 0.5, roof });
      if (roof) {
        const car = roofPlatformAt(p.x);
        if (car >= 0 && car > this.checkpoint.car) {
          this.checkpoint = { car, x: this.level.roof.checkpoints[car].x };
          this._emit('checkpoint', { car, x: this.checkpoint.x });
        }
      }
    }
    p.ducking = Boolean(input?.down);
  }

  // ------------------------------------------------------------------ roof bridges (traveling world)
  _configureRoofBridges() {
    const base = BRIDGE_TUNING[this.difficulty] ?? BRIDGE_TUNING.guarda;
    const extra = Math.max(0, Math.min(2, this.round - 1));
    this.bridgePeriod = base.period - extra * 4;
    this.bridgeWarnLead = base.warnLead - extra * 2;
    const firstRel = base.firstRel + extra * 2;
    this.bridgeFirstWorld = this.level.roof.startX + firstRel;
    this.bridgeClock = 0;
  }

  /** Relative x of the bridge copy closest to the player (negative = approaching from ahead/left). */
  _nearestBridgeRel() {
    const P = this.bridgePeriod;
    const raw = this.bridgeFirstWorld + this.bridgeClock - this.player.x;
    return wrapNearest(raw, P);
  }

  /**
   * Snapshot used by the HUD, the autopilot and tests. `nextRel` is the next bridge *ahead* of the
   * player (always <= 0), `signRel` its advance warning board; `nearestRel` is the closest copy
   * (negative while approaching, 0 right overhead, positive just after passing).
   */
  bridgeState() {
    if (this.stage !== 'roof') return null;
    const P = this.bridgePeriod;
    const raw = this.bridgeFirstWorld + this.bridgeClock - this.player.x;
    const nextRel = wrapPositive(raw, P) - P;
    const nearestRel = wrapNearest(raw, P);
    const absNearest = Math.abs(nearestRel);
    return {
      nextRel,
      nearestRel,
      signRel: nextRel + this.bridgeWarnLead,
      warnLead: this.bridgeWarnLead,
      period: P,
      halfW: GANTRY_HALF_W,
      clock: this.bridgeClock,
      under: absNearest < GANTRY_HALF_W + 0.25,
      danger: absNearest < GANTRY_HALF_W + 1.35,
      warning: nextRel > -(this.bridgeWarnLead + 14) && nextRel < -(GANTRY_HALF_W + 0.15),
    };
  }

  _checkBridges() {
    const p = this.player;
    if (p.invuln > 0) return;
    const h = p.ducking ? PLAYER_DUCK_HEIGHT : PLAYER_HEIGHT;
    const rel = this._nearestBridgeRel();
    if (Math.abs(rel) < GANTRY_HALF_W + 0.22 && p.y + h > GANTRY_BOTTOM + 0.015 && p.y < GANTRY_BOTTOM + 0.3) {
      if (this._damagePlayer('gantry')) {
        const bridgeX = p.x + rel;
        p.x = Math.min(ROOF_START_X - PLAYER_HALF_W, bridgeX + GANTRY_HALF_W + PLAYER_HALF_W + 0.15);
        p.y = Math.max(p.y, ROOF_Y);
        p.vx = 4.2;
        p.vy = 3.2;
        p.grounded = false;
        p.ducking = false;
        p.isJumping = false;
        p.knockbackTimer = KNOCKBACK_TIME;
      }
    }
  }

  _checkCartSides() {
    const p = this.player;
    if (p.invuln > 0) return;
    for (const c of this.carts) {
      const top = c.y + c.height;
      if (Math.abs(p.x - c.x) < c.halfW + PLAYER_HALF_W && p.y < top - 0.28 && p.y + PLAYER_HEIGHT > c.y + 0.2) {
        if (this._damagePlayer('cart')) {
          p.x = c.x + c.halfW + PLAYER_HALF_W + 0.12;
          p.y = Math.max(p.y, FLOOR_Y);
          p.vx = 3.4;
          p.vy = 2.6;
          p.grounded = false;
          p.ducking = false;
          p.isJumping = false;
          p.knockbackTimer = KNOCKBACK_TIME;
        }
        break;
      }
    }
  }

  _fallInGap() {
    this.falls += 1;
    this._damagePlayer('fall');
    if (this.status !== 'playing') return;
    const p = this.player;
    p.x = this.checkpoint.x;
    p.y = ROOF_Y;
    p.vx = 0;
    p.vy = 0;
    p.grounded = true;
    p.ducking = false;
    p.hanging = false;
    p.strapId = null;
    p.isJumping = false;
    p.airTime = 0;
    p.jumpBuffer = 0;
    p.knockbackTimer = 0;
    p.kickTimer = 0;
    p.regrabTimer = 0;
    p.invuln = Math.max(this.diff.invuln, 1.5);
    p.facing = -1;
    this.projectiles.length = 0;
    this._emit('respawn', { x: p.x, y: p.y, checkpoint: this.checkpoint.car });
  }

  _damagePlayer(source) {
    const p = this.player;
    if (this.status !== 'playing' || p.invuln > 0) return false;
    this.hearts = Math.max(0, this.hearts - 1);
    this.damageTaken += 1;
    this.damageThisService += 1;
    this.combo = 0;
    this.comboTimer = 0;
    this.multiplier = 1;
    p.invuln = this.diff.invuln;
    this._emit('playerHit', { source, x: p.x, y: p.y, hearts: this.hearts, invuln: p.invuln });
    if (this.hearts <= 0) {
      this._gameOver();
      return true;
    }
    return true;
  }

  _gameOver() {
    if (this.status === 'gameover') return;
    this.status = 'gameover';
    this.player.hanging = false;
    this.player.ducking = false;
    this._emit('gameover', {
      score: this.score,
      round: this.round,
      stage: this.stage,
      elapsed: this.elapsed,
      enemiesDefeated: this.enemiesDefeated,
      choripanes: this.choripanes,
    });
  }

  // ------------------------------------------------------------------ spawns & birds
  _updateSpawns() {
    const p = this.player;
    for (const e of this.enemies) {
      if (e.kind === 'roofThrower' && !e.active && !e.spawned && p.x <= e.triggerX) {
        e.active = true;
        e.spawned = true;
        this._emit('enemySpawn', { kind: e.kind, x: e.x, y: e.y, dir: e.dir });
      }
    }
    for (const s of this.spawns) {
      if (s.spawned || p.x > s.triggerX) continue;
      s.spawned = true;
      let x;
      let dir = 1;
      let kind;
      if (s.type === 'roofChaser') {
        kind = 'roofChaser';
        dir = -1;
        x = Math.min(p.x + 10.5, ROOF_START_X - 1.1);
      } else if (s.dir === 'behind') {
        kind = 'interiorChaser';
        dir = -1;
        x = Math.min(p.x + 12.0, INTERIOR_MAX_X - 0.2);
      } else {
        kind = 'walker';
        dir = 1;
        x = Math.max(p.x - 13.0, this.level.interior.exitX + 0.8);
      }
      const e = this.addEnemy(kind, x, dir, {
        initialCooldown: s.initialCooldown,
        variant: s.variant,
        firstKind: s.variant ? 'low' : 'high',
        car: s.car,
      });
      this._emit('enemySpawn', { kind, x, y: e.y, dir });
    }
  }

  _updateBirdEvents() {
    const p = this.player;
    for (const ev of this.birdEvents) {
      if (ev.spawned || p.x > ev.triggerX) continue;
      ev.spawned = true;
      if (this.bird) continue;
      const baseY = (this.stage === 'roof' ? ROOF_Y : FLOOR_Y) + 2.05;
      this.bird = {
        x: p.x - 11.5,
        y: baseY,
        baseY,
        vx: BIRD_SPEED,
        phase: (ev.car ?? 0) * 1.3 + 0.7,
        active: true,
      };
      this._emit('birdSpawn', { x: this.bird.x, y: baseY });
    }
  }

  _updateBird(dt) {
    const b = this.bird;
    if (!b || !b.active) return;
    b.phase = (b.phase ?? 0) + dt * 3.2;
    b.x += (b.vx ?? BIRD_SPEED) * dt;
    const base = b.baseY ?? b.y ?? this.player.y + 2.05;
    b.y = base + 0.28 * Math.sin(b.phase);
    if (b.x > this.player.x + 12.5) {
      this.bird = null;
      this._emit('birdMissed', {});
    }
  }

  // ------------------------------------------------------------------ enemies
  _updateEnemies(dt) {
    const p = this.player;
    const roof = this.stage === 'roof';
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (!e.active) continue;

      if (e.state === 'flying') {
        e.flyTimer -= dt;
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        e.vy -= GRAVITY * 0.78 * dt;
        e.spin += e.spinRate * dt;
        if (e.flyTimer <= 0 || e.y < (roof ? ROOF_Y : FLOOR_Y) - 9) this.enemies.splice(i, 1);
        continue;
      }

      if (e.kind === 'roofChaser') {
        if (e.grounded) {
          e.y = ROOF_Y;
          if (roofPlatformAt(e.x - 0.82) < 0) {
            e.vy = 11.2;
            e.grounded = false;
          } else {
            e.x -= e.speed * dt;
          }
        } else {
          e.x -= e.speed * dt;
          e.vy -= GRAVITY * dt;
          e.y += e.vy * dt;
          if (e.vy <= 0) {
            const g = roofPlatformAt(e.x);
            if (g >= 0 && e.y <= ROOF_Y + 0.02 && e.y >= ROOF_Y - 0.6) {
              e.y = ROOF_Y;
              e.vy = 0;
              e.grounded = true;
            }
          }
          if (e.y < ROOF_Y - 9) {
            this.enemies.splice(i, 1);
            continue;
          }
        }
        e.y = e.grounded ? ROOF_Y : e.y;
        e.facing = -1;
        if (e.x < this.level.roof.exitX - 6 || e.x < p.x - 16) {
          this.enemies.splice(i, 1);
          continue;
        }
      } else if (e.kind === 'interiorChaser') {
        e.x -= e.speed * dt;
        e.y = FLOOR_Y;
        e.facing = -1;
        if (e.x < p.x - 10.5) {
          this.enemies.splice(i, 1);
          continue;
        }
      } else if (e.kind === 'walker') {
        e.x += e.speed * dt;
        e.y = FLOOR_Y;
        e.facing = 1;
        if (e.x > p.x + 11.5 || e.x > INTERIOR_MAX_X + 1.5) {
          this.enemies.splice(i, 1);
          continue;
        }
      } else {
        e.y = ROOF_Y;
        e.facing = p.x >= e.x ? 1 : -1;
      }

      const dx = p.x - e.x;
      const vert = Math.abs(p.y + 0.8 - (e.y + 0.8));
      const inRange = Math.abs(dx) <= THROW_RANGE_MAX && Math.abs(dx) >= THROW_RANGE_MIN && vert < 2.2;

      if (e.state === 'idle') {
        e.throwTimer -= dt;
        // fairness gates: one throw at a time, only while the runner is not mid-air, and never while a
        // previous projectile is still incoming — so a single duck or jump is always a valid answer.
        if (
          e.throwTimer <= 0 &&
          inRange &&
          this.throwGate <= 0 &&
          (p.grounded || p.hanging) &&
          !this._hasIncomingProjectile() &&
          !this._playerUnderGantry()
        ) {
          e.state = 'windup';
          e.windup = THROW_WINDUP;
          e.pendingKind = e.throwKind || 'high';
          e.facing = dx >= 0 ? 1 : -1;
          this.throwGate = THROW_WINDUP + 0.26;
          this._emit('enemyWindup', { id: e.id, x: e.x, y: e.y, kind: e.pendingKind, facing: e.facing });
        }
      } else if (e.state === 'windup') {
        if (this._playerUnderGantry()) {
          // A bridge is about to pass overhead: abort the windup so nothing reaches a ducking runner.
          e.state = 'idle';
          e.windup = 0;
          e.throwTimer = Math.max(e.throwTimer, 0.45);
        } else {
          e.windup -= dt;
          if (e.windup <= 0) {
            const dir = dx >= 0 ? 1 : -1;
            const kind = e.pendingKind || 'high';
            const off = kind === 'high' ? PROJECTILE_HIGH_OFFSET : PROJECTILE_LOW_OFFSET;
            this.projectiles.push({
              x: e.x + dir * 0.55,
              y: e.y + off,
              vx: dir * PROJECTILE_SPEED * this.diff.projectileSpeed * this.level.roundScale,
              vy: 0,
              kind,
              radius: PROJECTILE_RADIUS,
              life: 4,
              owner: e.id,
            });
            e.state = 'idle';
            e.throwTimer = (1.75 + (e.variant ? 0.25 : 0)) / Math.max(0.75, this.level.roundScale);
            e.throwKind = kind === 'high' ? 'low' : 'high';
            this._emit('throw', { id: e.id, x: e.x, y: e.y, kind, dir, at: this.elapsed });
          }
        }
      }

      this._enemyVsPlayer(e);
    }
  }

  /**
   * Rojos hold their fire while a low bridge is approaching, overhead or just passing, so a bridge
   * is always solved by ducking alone. The window starts well before the bridge (and cancels any
   * windup already in progress), leaving no nut able to reach a ducking runner under the beam.
   */
  _playerUnderGantry() {
    if (this.stage !== 'roof') return false;
    const rel = this._nearestBridgeRel();
    return rel > -(GANTRY_HALF_W + 24) && rel < GANTRY_HALF_W + 0.9;
  }

  _hasIncomingProjectile() {
    const px = this.player.x;
    for (const q of this.projectiles) {
      const d = q.x - px;
      if (q.vx > 0 && d > -16 && d < 1.2) return true;
      if (q.vx < 0 && d < 16 && d > -1.2) return true;
    }
    return false;
  }

  _enemyVsPlayer(e) {
    const p = this.player;

    if (p.kickTimer > 0) {
      const dx = Math.abs(e.x - p.x);
      const cy1 = p.y + (p.ducking ? PLAYER_DUCK_HEIGHT : PLAYER_HEIGHT) / 2;
      const cy2 = e.y + ENEMY_HEIGHT / 2;
      if (dx <= KICK_REACH + ENEMY_HALF_W * 0.3 && Math.abs(cy1 - cy2) <= KICK_HEIGHT) {
        this._knockOutEnemy(e, 'kick');
        return true;
      }
    }

    if (!p.grounded && !p.hanging && p.vy < -1.5) {
      const dx = Math.abs(e.x - p.x);
      const top = e.y + ENEMY_HEIGHT;
      if (dx <= ENEMY_HALF_W + PLAYER_HALF_W + 0.22 && p.y <= top + 0.25 && p.y >= top - 0.5) {
        this._knockOutEnemy(e, 'stomp');
        p.vy = STOMP_BOUNCE;
        p.grounded = false;
        p.y = Math.max(p.y, top + 0.02);
        p.isJumping = false;
        p.ducking = false;
        p.airTime = 0;
        this._emit('stomp', { x: e.x, y: top });
        return true;
      }
    }

    if (p.invuln <= 0 && !p.hanging) {
      const h = p.ducking ? PLAYER_DUCK_HEIGHT : PLAYER_HEIGHT;
      if (
        Math.abs(e.x - p.x) < ENEMY_HALF_W + PLAYER_HALF_W - 0.06 &&
        p.y < e.y + ENEMY_HEIGHT - 0.15 &&
        p.y + h > e.y + 0.25
      ) {
        if (this._damagePlayer('enemy')) {
          const away = p.x >= e.x ? 1 : -1;
          p.vx = away * 4.2;
          p.vy = 2.8;
          p.grounded = false;
          p.ducking = false;
          p.isJumping = false;
          p.knockbackTimer = KNOCKBACK_TIME;
        }
        return true;
      }
    }
    return false;
  }

  _awardCombat(method) {
    this.enemiesDefeated += 1;
    this._bumpCombo();
    const base = method === 'stomp' ? SCORE.stomp : method === 'bird' ? SCORE.birdHit : SCORE.kick;
    const points = base * this.multiplier;
    this.score += points;
    return points;
  }

  _knockOutEnemy(e, method) {
    if (e.state === 'flying') return;
    const p = this.player;
    e.state = 'flying';
    e.windup = 0;
    e.flyTimer = 1.15;
    e.grounded = false;
    let dir = e.x <= p.x ? -1 : 1;
    if (method === 'bird') {
      const birdVx = this.releasedBird?.vx ?? -RELEASED_BIRD_SPEED;
      dir = birdVx >= 0 ? 1 : -1;
      e.vx = dir * (Math.abs(birdVx) * 0.45 + 1.5);
      e.vy = 5.5;
    } else if (method === 'stomp') {
      e.vx = (p.facing || -1) * 2.5;
      e.vy = 5.8;
    } else {
      e.vx = dir * 5.2;
      e.vy = 6.8;
    }
    e.spinRate = dir * 12;
    const points = this._awardCombat(method);
    this._emit('enemyHit', {
      id: e.id,
      kind: e.kind,
      method,
      x: e.x,
      y: e.y + 0.8,
      points,
      combo: this.combo,
      multiplier: this.multiplier,
    });
  }

  // ------------------------------------------------------------------ projectiles & released bird
  _updateProjectiles(dt) {
    const p = this.player;
    const h = p.hanging ? PLAYER_HEIGHT : p.ducking ? PLAYER_DUCK_HEIGHT : PLAYER_HEIGHT;
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const q = this.projectiles[i];
      q.x += q.vx * dt;
      q.y += (q.vy || 0) * dt;
      q.life -= dt;
      if (q.life <= 0 || Math.abs(q.x - p.x) > 26) {
        this.projectiles.splice(i, 1);
        continue;
      }
      // Hanging from a strap leaves the player out of reach of every thrown nut; only ghosts can strike.
      if (p.hanging) continue;
      const cx = clamp(q.x, p.x - PLAYER_HALF_W, p.x + PLAYER_HALF_W);
      const cy = clamp(q.y, p.y, p.y + h);
      const dx = q.x - cx;
      const dy = q.y - cy;
      const r = q.radius ?? PROJECTILE_RADIUS;
      if (dx * dx + dy * dy <= r * r) {
        this.projectiles.splice(i, 1);
        if (p.invuln <= 0 && this.status === 'playing') {
          const away = q.x >= p.x ? -1 : 1;
          if (this._damagePlayer('projectile')) {
            p.vx = away * 3.2;
            p.vy = 2.4;
            p.grounded = false;
            p.ducking = false;
            p.isJumping = false;
            p.knockbackTimer = KNOCKBACK_TIME;
          }
        }
      }
    }
  }

  _updateReleasedBird(dt) {
    const b = this.releasedBird;
    if (!b) return;
    b.x += b.vx * dt;
    b.age += dt;
    const limit = this.stage === 'roof' ? this.level.roof.exitX - 3 : this.level.interior.exitX - 3;
    const rightLimit = this.stage === 'roof' ? ROOF_START_X + 3 : INTERIOR_MAX_X + 8;
    if (b.age > 3.2 || b.hits >= RELEASED_BIRD_HITS || b.x < limit || b.x > rightLimit || Math.abs(b.x - this.player.x) > 36) {
      this.releasedBird = null;
      return;
    }
    for (const e of this.enemies) {
      if (!e.active || e.state === 'flying') continue;
      if (Math.abs(e.x - b.x) <= 0.95 && Math.abs(e.y + 0.85 - b.y) <= 1.35) {
        this._knockOutEnemy(e, 'bird');
        b.hits += 1;
        this._emit('birdHit', { hits: b.hits, x: e.x, y: b.y });
        if (b.hits >= 2) {
          this.birdDoubleKills += 1;
          this._emit('birdDouble', { x: e.x, y: b.y });
        }
        if (b.hits >= RELEASED_BIRD_HITS) {
          this.releasedBird = null;
          b.age = 999;
        }
        break;
      }
    }
  }

  // ------------------------------------------------------------------ ghosts, pickups, engine
  _updateGhosts() {
    if (this.stage !== 'interior') return;
    const p = this.player;
    for (const gh of this.ghosts) {
      gh.x = gh.baseX + gh.amp * Math.sin(this.stageTime * gh.speed + gh.phase);
      gh.y = gh.baseY + GHOST_AMP_Y * Math.sin(this.stageTime * 1.85 + gh.phase * 1.3);
    }
    // Spectres guard the overhead straps: they only strike a player who is hanging (or brushing right through them)
    if (p.invuln > 0) return;
    const h = PLAYER_HEIGHT;
    const onStraps = p.hanging;
    if (!onStraps) return;
    for (const gh of this.ghosts) {
      if (
        Math.abs(gh.x - p.x) < GHOST_HALF_W + PLAYER_HALF_W &&
        p.y < gh.y + GHOST_HALF_H &&
        p.y + h > gh.y - GHOST_HALF_H
      ) {
        p.hanging = false;
        p.strapId = null;
        p.regrabTimer = HANG_REGRAB;
        p.vy = 0;
        this._damagePlayer('ghost');
        this._emit('ghostTouch', { x: gh.x, y: gh.y });
        break;
      }
    }
  }

  _updatePickups() {
    const p = this.player;
    const h = p.hanging ? PLAYER_HEIGHT : p.ducking ? PLAYER_DUCK_HEIGHT : PLAYER_HEIGHT;
    const cy = p.y + h / 2;
    for (const pu of this.pickups) {
      if (pu.collected) continue;
      const dx = pu.x - p.x;
      const dy = pu.y - cy;
      if (dx * dx + dy * dy > PICKUP_RADIUS * PICKUP_RADIUS) continue;
      pu.collected = true;
      this._bumpCombo();
      let points;
      if (pu.kind === 'mate') {
        const healed = this.hearts < this.maxHearts;
        if (healed) this.hearts += 1;
        this.mates += 1;
        points = SCORE.mate * this.multiplier;
        this._emit('pickup', { kind: 'mate', x: pu.x, y: pu.y, points, combo: this.combo, multiplier: this.multiplier, healed });
      } else {
        this.choripanes += 1;
        points = SCORE.choripan * this.multiplier;
        this._emit('pickup', { kind: 'choripan', x: pu.x, y: pu.y, points, combo: this.combo, multiplier: this.multiplier });
      }
      this.pickupsCollected += 1;
      this.score += points;
    }
  }

  _updateBolt(dt) {
    if (!this.bolt) return;
    const b = this.bolt;
    const span = b.maxX - b.minX;
    const cycle = span * 2;
    const raw = (((this.stageTime * b.speed + b.phase) % cycle) + cycle) % cycle;
    const tri = raw < span ? raw : cycle - raw;
    b.x = b.maxX - tri;
    b.y = FLOOR_Y + b.baseY + Math.abs(Math.sin(this.stageTime * b.freq + b.phase)) * b.amp;
    b.spin += dt * 9;
  }

  _updateEngineInteractions(pressed) {
    if (this.stage !== 'engine') return;
    const p = this.player;
    const h = p.ducking ? PLAYER_DUCK_HEIGHT : PLAYER_HEIGHT;
    const cy = p.y + h / 2;

    if (this.key && !this.key.collected) {
      const dx = this.key.x - p.x;
      const dy = this.key.y - cy;
      if (dx * dx + dy * dy <= 1.0) {
        this.key.collected = true;
        this.hasKey = true;
        this.score += SCORE.key;
        this._emit('keyCollected', { x: this.key.x, y: this.key.y, points: SCORE.key });
      }
    }

    if (this.bolt && this.bolt.active && p.invuln <= 0) {
      const cx = clamp(this.bolt.x, p.x - PLAYER_HALF_W, p.x + PLAYER_HALF_W);
      const cy2 = clamp(this.bolt.y, p.y, p.y + h);
      const dx = this.bolt.x - cx;
      const dy = this.bolt.y - cy2;
      if (dx * dx + dy * dy <= this.bolt.radius * this.bolt.radius) {
        if (this._damagePlayer('bolt')) {
          const away = p.x >= this.bolt.x ? 1 : -1;
          p.vx = away * 4.0;
          p.vy = 3.4;
          p.grounded = false;
          p.ducking = false;
          p.isJumping = false;
          p.knockbackTimer = KNOCKBACK_TIME;
        }
      }
    }

    if (pressed.action && this.brake && Math.abs(p.x - this.brake.x) <= 1.75 && p.y <= FLOOR_Y + 1.3) {
      if (this.hasKey) this._win();
      else this._emit('needKey', { x: this.brake.x, y: p.y });
    }
  }

  _win() {
    if (this.status !== 'playing') return;
    this.status = 'won';
    if (this.brake) this.brake.pulled = true;
    const time = Math.max(0, Math.round((SCORE.timePar - this.elapsed) * SCORE.timePerSecond));
    const noDamage = this.damageThisService === 0;
    const perfect = noDamage ? SCORE.perfect : 0;
    const beforeBonus = this.score;
    this.score += time + perfect;
    this.servicesCleared += 1;
    this.lastBonus = { base: beforeBonus, time, perfect, total: this.score };
    this.medals = computeMedals({
      difficulty: this.difficulty,
      round: this.round,
      cleared: true,
      score: this.score,
      elapsed: this.elapsed,
      damageTaken: this.damageTaken,
      maxCombo: this.maxCombo,
      birdDoubleKills: this.birdDoubleKills,
      servicesCleared: this.servicesCleared,
      perfect: noDamage,
    });
    this._emit('win', {
      score: this.score,
      bonus: { ...this.lastBonus },
      medals: [...this.medals],
      round: this.round,
      stage: this.stage,
      elapsed: this.elapsed,
    });
  }

  // ------------------------------------------------------------------ stage flow
  _checkExits() {
    if (this.status !== 'playing') return;
    const p = this.player;
    if (this.stage === 'roof' && p.grounded && p.x <= this.level.roof.exitX) {
      this._startTransition('interior', 1.15);
    } else if (this.stage === 'interior' && p.x <= this.level.interior.exitX && p.y <= FLOOR_Y + 0.6) {
      this._startTransition('engine', 1.15);
    }
  }

  _startTransition(to, duration) {
    if (this.status !== 'playing') return;
    this.status = 'transition';
    this.transition = { from: this.stage, to, timer: duration, duration };
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.ducking = false;
    this._emit('transition', { from: this.stage, to, duration });
  }

  _finishTransition() {
    if (!this.transition) return;
    const to = this.transition.to;
    this.transition = null;
    this.beginStage(to);
    this.player.invuln = 0.9;
  }

  /** After a win, keep the score and board a new, slightly harder service on the same difficulty. */
  nextService() {
    this.totalElapsed += this.elapsed;
    this.elapsed = 0;
    this.damageThisService = 0;
    this.hearts = this.maxHearts;
    this.hasKey = false;
    this.hasBird = false;
    this.combo = 0;
    this.comboTimer = 0;
    this.multiplier = 1;
    this.lastBonus = null;
    this.medals = [];
    this.round += 1;
    const newSeed = (this.level.seed + 104729 + this.round * 7919) >>> 0;
    this.level = generateLevel({ seed: newSeed, difficulty: this.difficulty, round: this.round });
    this._emit('serviceStart', { round: this.round, seed: newSeed });
    this.beginStage('roof');
  }

  /** Snapshot used by HUD, tests and save records. */
  summary() {
    return {
      difficulty: this.difficulty,
      round: this.round,
      cleared: this.status === 'won',
      finished: this.status === 'won' || this.status === 'gameover',
      score: this.score,
      hearts: this.hearts,
      maxHearts: this.maxHearts,
      elapsed: this.elapsed,
      totalElapsed: this.totalElapsed + this.elapsed,
      combo: this.combo,
      multiplier: this.multiplier,
      maxCombo: this.maxCombo,
      enemiesDefeated: this.enemiesDefeated,
      choripanes: this.choripanes,
      mates: this.mates,
      pickupsCollected: this.pickupsCollected,
      birdsCaught: this.birdsCaught,
      birdsReleased: this.birdsReleased,
      birdDoubleKills: this.birdDoubleKills,
      damageTaken: this.damageTaken,
      falls: this.falls,
      servicesCleared: this.servicesCleared,
      stage: this.stage,
      bonus: this.lastBonus ? { ...this.lastBonus } : null,
      medals: [...this.medals],
      relativeProgress: 0,
    };
  }
}

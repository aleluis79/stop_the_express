/**
 * In-page autopilot for the browser playtest.
 * It only READS `window.__STE__.state.sim` and drives the game through synthetic KeyboardEvents
 * on `window`, exactly the path used by the real InputController (no state is mutated).
 * The test script passes this function to page.evaluate, so it must be fully self-contained.
 */
export async function autoPlay({ maxMs = 180000, trace = false } = {}) {
  const keyState = new Set();
  const fire = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true, cancelable: true }));
  const down = (code) => {
    if (!keyState.has(code)) {
      keyState.add(code);
      fire('keydown', code);
    }
  };
  const up = (code) => {
    if (keyState.has(code)) {
      keyState.delete(code);
      fire('keyup', code);
    }
  };
  const releaseAll = () => {
    for (const c of [...keyState]) up(c);
  };
  const releaseAt = new Map();
  const readyAt = new Map();
  const now = () => performance.now();
  const pulse = (code, dur = 80, cool = 60) => {
    const t = now();
    if (t < (readyAt.get(code) ?? 0)) return false;
    down(code);
    releaseAt.set(code, t + dur);
    readyAt.set(code, t + dur + cool);
    return true;
  };

  releaseAll();
  const t0 = now();
  const log = [];
  let lastHearts = null;
  let lastStage = null;
  let kickLock = 0;
  let stillJump = false;
  let hopStartedAt = 0;
  let hopAirborne = false;
  let finished = null;
  const tr = [];

  while (now() - t0 < maxMs) {
    await new Promise((r) => setTimeout(r, 16));
    const t = now();
    for (const [code, at] of [...releaseAt]) {
      if (t >= at) {
        up(code);
        releaseAt.delete(code);
      }
    }
    const ste = window.__STE__;
    const s = ste?.state?.sim;
    if (!s) continue;
    if (ste.state.screen === 'victory' || ste.state.screen === 'gameover') {
      finished = {
        screen: ste.state.screen,
        stage: s.stage,
        status: s.status,
        elapsedMs: Math.round(now() - t0),
        hearts: s.hearts,
        score: s.score,
        round: s.round,
        servicesCleared: s.servicesCleared,
        elapsed: +s.elapsed.toFixed(2),
        enemiesDefeated: s.enemiesDefeated,
        log: [...log],
        ...(trace ? { trace: tr } : {}),
      };
      break;
    }
    if (s.hearts !== lastHearts) {
      log.push(`hearts=${s.hearts} stage=${s.stage} x=${s.player.x.toFixed(1)}`);
      lastHearts = s.hearts;
    }
    if (s.stage !== lastStage) {
      log.push(`stage=${s.stage} x=${s.player.x.toFixed(1)} hearts=${s.hearts}`);
      lastStage = s.stage;
    }
    const p = s.player;
    if (s.status !== 'playing') {
      down('ArrowLeft');
      continue;
    }

    const stage = s.stage;
    const px = p.x;
    const py = p.y;
    const grounded = p.grounded;
    const floor = stage === 'roof' ? 4.5 : 1.4;
    let wantLeft = true;
    let wantRight = false;
    let wantDown = false;
    let jumpNow = false;

    const enemies = s.enemies.filter((e) => e.active && e.state !== 'flying');
    const nearEnemy = enemies.filter((e) => Math.abs(e.y - p.y) < 1.6).sort((a, b) => Math.abs(a.x - px) - Math.abs(b.x - px))[0];
    const enemyDist = nearEnemy ? Math.abs(nearEnemy.x - px) : 99;
    const enemyAhead = nearEnemy && nearEnemy.x < px;

    // Release a grabbed strap: hold Down so the end-of-loop handler cannot cancel the press.
    const dropStrap = Boolean(p.hanging);

    if (stage === 'roof') {
      // Roof bridges are traveling world objects: `nearestRel` runs from negative (approaching
      // from ahead) through 0 (overhead) to positive (just passed).
      const bs = s.bridgeState?.() ?? null;
      const nearestBridge = bs ? bs.nearestRel : 99;
      const bridgeSoon = Boolean(bs && nearestBridge > -(bs.halfW + 27) && nearestBridge < bs.halfW + 0.9);
      const bridgeUnder = Boolean(bs && nearestBridge > -(bs.halfW + 2.4) && nearestBridge < bs.halfW + 0.9);
      const plats = s.level.roof.platforms;
      const plat = plats.find((pl) => px <= pl.start && px >= pl.end);
      const distToEdge = plat && plat.index < 9 ? px - plat.end : 99;

      // Threat lanes stay active until the nut is fully past the player's body (not just its centre).
      const inLane = (q, ahead, behind) => (q.vx > 0 ? q.x < px + behind && px - q.x < ahead : q.x > px - behind && q.x - px < ahead);
      // Duck high nuts until they are fully past; jump low nuts late (near apex) so the hop clears them.
      // Timing scales with the actual nut speed so slower/faster difficulties stay in the safe arc.
      const nutSpeed = 7.4 * (s.diff?.projectileSpeed ?? 1) * (s.level?.roundScale ?? 1);
      const lowAhead = 0.62 + 0.48 * nutSpeed;
      const highThreat = s.projectiles.find((q) => q.kind === 'high' && inLane(q, 5.5, 1.8));
      const lowThreat = s.projectiles.find((q) => q.kind === 'low' && inLane(q, lowAhead, 1.9));
      // Wider look-ahead so the bot never leaps a gap with a nut already on its way (jump airtime ≈ 0.8 s).
      const incomingSoon = s.projectiles.some((q) => inLane(q, q.kind === 'low' ? 14 : 16, 1.8));
      // A close enemy winding up is about to launch a point-blank nut: do not leap into it. Farther
      // windups never block a leap (their nut takes longer than the cooldown, so waiting cannot deadlock).
      const enemyWindingNear = enemies.some((e) => e.state === 'windup' && Math.abs(e.x - px) < 11.5);
      const dangerDuck = Boolean(highThreat);
      const mustWait = bridgeSoon || incomingSoon || dangerDuck || Boolean(lowThreat) || enemyWindingNear;
      // Gaps are handled early: wait safely before the lip while a bridge/nut/windup resolves.
      const gapZone = distToEdge < 7.6;
      const atLip = distToEdge < 1.9 && distToEdge > -0.2;

      if (dangerDuck || bridgeSoon) wantDown = true;

      if (enemyDist <= 2.35 && now() > kickLock) {
        if (pulse('KeyE', 70, 60)) kickLock = now() + 60;
      }
      if (enemyDist > 2.8 && !dangerDuck) {
        if (s.hasBird && enemyAhead && px - nearEnemy.x < 9 && px - nearEnemy.x > 2.8) pulse('KeyE', 60, 120);
        else if (s.bird && s.bird.active && !s.hasBird) {
          const dx = Math.abs(s.bird.x - px);
          const dy = Math.abs(s.bird.y - (py + 1.2));
          if (dx <= 2.3 && dy <= 2.4) pulse('KeyE', 70, 140);
        }
      }

      if (gapZone && mustWait) {
        // Hold before the gap; deal with the threat, then leap once clear.
        if (distToEdge > 0.35) wantLeft = false;
        if (lowThreat && !dangerDuck && !bridgeSoon && grounded && !stillJump) {
          if (atLip) {
            // Right at the lip: a running jump clears the gap and the low nut together.
            wantLeft = true;
            jumpNow = true;
          } else {
            // Far enough from the lip: hop straight up (holding position) and let the nut pass under.
            jumpNow = true;
            stillJump = true;
            hopStartedAt = t;
            hopAirborne = false;
          }
        }
        if (bridgeSoon && !bridgeUnder && distToEdge < 1.2) wantLeft = false;
      } else {
        // Clear road (or safe gap): dodge low nuts on the move and leap gaps at the edge.
        if (lowThreat && !dangerDuck && !bridgeSoon && grounded && !stillJump) jumpNow = true;
        if (distToEdge < 1.65 && distToEdge > -0.2 && grounded && !wantDown && !stillJump) jumpNow = true;
      }

      if (jumpNow) pulse('Space', 330, 100);
      if (stillJump) {
        if (!grounded) hopAirborne = true;
        else if (hopAirborne || t - hopStartedAt > 160) {
          stillJump = false;
          hopAirborne = false;
        }
        if (stillJump) wantLeft = false;
      }
    } else if (stage === 'interior') {
      const cart = s.carts
        .filter((c) => c.x < px && px - c.x < 3.8)
        .sort((a, b) => b.x - a.x)[0];
      const cartDist = cart ? px - cart.x : 99;

      const threats = s.projectiles.filter((q) => (q.vx > 0 ? q.x < px && px - q.x < 5.0 : q.x > px && q.x - px < 5.0));
      const highThreat = threats.find((q) => q.kind === 'high');
      const lowThreat = threats.find((q) => q.kind === 'low');
      const dangerDuck = Boolean(highThreat);
      // Don't leap a cart while a walker is closing in: stop, let it come into kick range and kick it.
      const stopForEnemy = enemyAhead && enemyDist < 3.2;
      if (dangerDuck) {
        wantDown = true;
        if (cart && cartDist < 3.0) wantLeft = false;
      }
      if (stopForEnemy) wantLeft = false;
      if (lowThreat && !dangerDuck && grounded) jumpNow = true;

      if (enemyDist <= 2.05 && now() > kickLock) {
        if (pulse('KeyE', 70, 70)) kickLock = now() + 70;
      }
      if (enemyDist > 3.2 && !dangerDuck) {
        if (s.hasBird && enemyAhead && px - nearEnemy.x < 9 && px - nearEnemy.x > 3.2) pulse('KeyE', 60, 120);
        else if (s.bird && s.bird.active && !s.hasBird && !p.hanging) {
          const dx = Math.abs(s.bird.x - px);
          const dy = Math.abs(s.bird.y - (py + 1.2));
          if (dx <= 2.3 && dy <= 2.4) pulse('KeyE', 70, 140);
        }
      }

      if (cart && cartDist <= 2.45 && grounded && !wantDown && !stopForEnemy && enemyDist > 2.6) jumpNow = true;
      if (jumpNow) pulse('Space', 330, 100);
    } else if (stage === 'engine') {
      const keyX = -8.4;
      const brakeX = -15.2;
      if (!s.hasKey) {
        if (px > keyX + 0.25) {
          wantLeft = true;
          if (px - keyX <= 0.5 && grounded) pulse('Space', 360, 80);
        } else if (px > keyX - 1.0) {
          if (grounded) {
            pulse('Space', 360, 80);
            wantLeft = px > keyX + 0.15;
          }
        } else {
          wantLeft = false;
          wantRight = true;
          if (px >= keyX + 0.1) {
            wantRight = false;
            if (grounded) pulse('Space', 360, 80);
          }
        }
      } else {
        if (px > brakeX + 0.55) wantLeft = true;
        else if (px < brakeX - 0.55) {
          wantLeft = false;
          wantRight = true;
        }
        if (Math.abs(px - brakeX) <= 1.5 && grounded) pulse('KeyE', 90, 120);
      }
    }

    if (dropStrap) {
      wantDown = true;
      wantLeft = false;
      wantRight = false;
    }
    if (wantLeft) {
      down('ArrowLeft');
      up('ArrowRight');
    } else if (wantRight) {
      down('ArrowRight');
      up('ArrowLeft');
    } else {
      up('ArrowLeft');
      up('ArrowRight');
    }
    if (wantDown) down('ArrowDown');
    else up('ArrowDown');
    if (trace) {
      const bsT = s.bridgeState?.();
      tr.push(`${s.elapsed.toFixed(2)} x=${px.toFixed(1)} h=${(py - 1.4).toFixed(2)} hp=${s.hearts} g=${grounded ? 1 : 0} d=${p.ducking ? 1 : 0} wd=${wantDown ? 1 : 0} j=${jumpNow ? 1 : 0} br=${bsT ? bsT.nearestRel.toFixed(1) : '-'} kk=${now() < kickLock ? 1 : 0} e=${nearEnemy ? `${nearEnemy.kind.slice(0, 5)}:${(nearEnemy.x - px).toFixed(1)}` : '-'} pr=${s.projectiles.filter((q) => Math.abs(q.x - px) < 7).map((q) => `${q.kind[0]}${q.vx > 0 ? '>' : '<'}${(q.x - px).toFixed(1)}`).join(' ')} keys=${[...keyState].join(',')}`);
      if (tr.length > 6000) tr.shift();
    }
    void floor;
  }
  releaseAll();
  const simAtEnd = window.__STE__.state.sim;
  return (
    finished ?? {
      screen: window.__STE__.state.screen,
      stage: simAtEnd?.stage,
      status: simAtEnd?.status,
      hearts: simAtEnd?.hearts,
      score: simAtEnd?.score,
      x: simAtEnd?.player?.x,
      hanging: simAtEnd?.player?.hanging,
      timeout: true,
      log,
      ...(trace ? { trace: tr } : {}),
    }
  );
}

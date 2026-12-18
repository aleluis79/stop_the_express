#!/usr/bin/env node
/**
 * End-to-end browser playtest for STOP THE EXPRESS: Expreso del Roca.
 *
 * - Boots its own Vite dev server (needed for the read-only __STE__ test hook; the hook is
 *   compiled out of production builds).
 * - Drives the real UI and keyboard with Playwright, then runs the in-page autopilot for a
 *   full three-stage service through the same KeyboardEvent path as a human player.
 * - Exercises pause/restart, records, medals, the next-service loop, a real game over and
 *   mobile layouts (landscape + portrait touch controls).
 * - Saves screenshots + report.json under tests/e2e/artifacts/.
 *
 * Env:
 *   STE_URL=http://...     reuse an already running dev server instead of spawning Vite
 *   STE_SOFTWARE=1         launch Chrome with SwiftShader instead of the hardware GL backend
 *   PLAYTEST_CHANNEL=chrome|msedge|chromium
 */
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { autoPlay } from './bot.js';
import { formatScore } from '../../src/game/scoring.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const ART = path.join(ROOT, 'tests/e2e/artifacts');
const PORT = Number(process.env.STE_PORT || 4173);
const BASE = process.env.STE_URL || `http://127.0.0.1:${PORT}/`;
const CHANNEL = process.env.PLAYTEST_CHANNEL || 'chrome';
const SOFTWARE = process.env.STE_SOFTWARE === '1';

const results = [];
let failed = 0;
function check(name, cond, detail = '') {
  results.push({ name, ok: Boolean(cond), detail: cond ? '' : String(detail) });
  if (cond) console.log(`  ok   ${name}`);
  else {
    failed += 1;
    console.error(`  FAIL ${name}${detail ? ` — ${detail}` : ''}`);
  }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitForServer(url, timeoutMs = 25000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const r = await fetch(url);
      if (r.ok) return true;
    } catch {
      /* keep polling */
    }
    await sleep(250);
  }
  return false;
}

function watchPage(page, label, bag) {
  page.on('pageerror', (e) => bag.push(`[${label}] pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') bag.push(`[${label}] console.error: ${m.text().slice(0, 300)}`);
  });
  page.on('response', (r) => {
    if (/\/audio\/music\/[^/]+\.mp3(\?|$)/.test(r.url()) && r.status() >= 400) {
      bag.push(`[${label}] audio HTTP ${r.status()}: ${r.url()}`);
    }
  });
}

async function snap(page, name) {
  await page.screenshot({ path: path.join(ART, name) });
}

async function stateOf(page) {
  return page.evaluate(() => {
    const s = window.__STE__;
    const sim = s?.state?.sim;
    return {
      screen: s?.state?.screen,
      modal: s?.state?.modal,
      difficulty: s?.state?.difficulty,
      sim: sim
        ? {
            stage: sim.stage,
            status: sim.status,
            x: sim.player.x,
            y: sim.player.y,
            vx: sim.player.vx,
            vy: sim.player.vy,
            grounded: sim.player.grounded,
            ducking: sim.player.ducking,
            hanging: sim.player.hanging,
            score: sim.score,
            combo: sim.combo,
            multiplier: sim.multiplier,
            hearts: sim.hearts,
            maxHearts: sim.maxHearts,
            elapsed: sim.elapsed,
            round: sim.round,
            servicesCleared: sim.servicesCleared,
            enemiesDefeated: sim.enemiesDefeated,
            hasKey: sim.hasKey,
            levelSeed: sim.level.seed,
          }
        : null,
    };
  });
}

async function waitState(page, predicate, arg, timeout = 15000) {
  await page.waitForFunction(predicate, arg, { timeout, polling: 33 });
}

async function musicOf(page) {
  return page.evaluate(() => {
    const a = window.__STE__?.audio;
    const m = a?.music;
    const d = m && m.current != null ? m.decks[m.current] : null;
    const el = d?.el;
    return a && m
      ? {
          unlocked: a.unlocked,
          ctxState: a.ctx?.state ?? null,
          mode: m.mode,
          track: m.currentTrackId,
          title: m.currentTrack?.title ?? null,
          artist: m.currentTrack?.artist ?? null,
          paused: Boolean(m.paused),
          playing: Boolean(el && !el.paused && !el.ended),
          time: el ? Number(el.currentTime.toFixed(2)) : 0,
          duration: el && Number.isFinite(el.duration) ? Number(el.duration.toFixed(2)) : 0,
          readyState: el?.readyState ?? 0,
          error: el?.error ? el.error.code : null,
          src: el?.currentSrc || el?.src || '',
          loop: Boolean(el?.loop),
        }
      : null;
  });
}

async function waitMusic(page, trackId = null, minTime = 0.25, timeout = 6000) {
  try {
    await page.waitForFunction(
      ({ trackId, minTime }) => {
        const m = window.__STE__?.audio?.music;
        const d = m && m.current != null ? m.decks[m.current] : null;
        const el = d?.el;
        return Boolean(
          m &&
            m.mode &&
            (!trackId || m.currentTrackId === trackId) &&
            el &&
            !el.paused &&
            !el.ended &&
            !el.error &&
            el.readyState >= 2 &&
            el.currentTime >= minTime,
        );
      },
      { trackId, minTime },
      { timeout, polling: 60 },
    );
    return true;
  } catch {
    return false;
  }
}

async function main() {
  await rm(ART, { recursive: true, force: true });
  await mkdir(ART, { recursive: true });

  let server = null;
  let serverLog = '';
  if (!process.env.STE_URL) {
    server = spawn('pnpm', ['exec', 'vite', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort', '--bypass-lock'], {
      cwd: ROOT,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, FORCE_COLOR: '0' },
    });
    server.stdout.on('data', (d) => (serverLog += d.toString()));
    server.stderr.on('data', (d) => (serverLog += d.toString()));
    const ready = await waitForServer(BASE);
    if (!ready) {
      console.error('Vite dev server did not start:', serverLog.slice(-1200));
      process.exit(2);
    }
  }

  const args = SOFTWARE
    ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--disable-gpu-sandbox', '--no-sandbox']
    : ['--use-gl=angle', '--use-angle=gl', '--ignore-gpu-blocklist', '--enable-gpu', '--no-sandbox'];
  const browser = await chromium.launch({ channel: CHANNEL, headless: true, args });
  const errors = [];
  const url = `${BASE}${BASE.includes('?') ? '&' : '?'}e2e=${Date.now()}`;

  try {
    // ================================================================ desktop flow
    console.log('\n▶ Desktop 1440×900: boot, menu, modals, real inputs, full service');
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    watchPage(page, 'desktop', errors);
    await page.goto(url, { waitUntil: 'load' });
    await waitState(page, () => window.__STE__?.state?.screen === 'menu', null, 20000);
    await waitState(page, () => document.getElementById('screen-loading').hidden === true, null, 6000);

    // --- menu / boot
    check('menu is visible after loading', await page.locator('#screen-menu').isVisible());
    check('title heading renders', (await page.locator('.game-title').innerText()).replace(/\s+/g, ' ').trim() === 'STOP THE EXPRESS');
    check('three difficulty buttons are present', (await page.locator('[data-difficulty]').count()) === 3);
    check('WebGL scene is alive (frames advancing)', await page.evaluate(async () => { const v = window.__STE__.view; const t0 = v.time; await new Promise((r) => setTimeout(r, 350)); return v.time > t0 + 0.1 && !!v.renderer.getContext(); }));
    const attractMove = await page.evaluate(async () => {
      const rt = window.__STE__.view.runtime;
      const travel0 = rt.travel;
      const spin0 = rt.trainSpin;
      const layer = rt.travelLayers[0];
      const p0 = layer.group.position.x;
      await new Promise((r) => setTimeout(r, 320));
      return {
        dTravel: rt.travel - travel0,
        dSpin: Math.abs(rt.trainSpin - spin0),
        dLayer: Math.abs(layer.group.position.x - p0),
        speed: rt.trainSpeed,
        layers: rt.travelLayers.length,
      };
    });
    check(
      'attract scene keeps the express rolling (scenery and wheels advance while the guard idles)',
      attractMove.dTravel > 2.5 && attractMove.dSpin > 2.5 && attractMove.dLayer > 0.5 && attractMove.speed > 8 && attractMove.layers >= 10,
      JSON.stringify(attractMove),
    );
    await sleep(650);
    await snap(page, '01-menu.png');

    // --- how to play modal
    await page.click('#btn-howto');
    await waitState(page, () => window.__STE__.state.modal === 'howto' && !document.getElementById('screen-howto').hidden);
    check('how-to modal opens with the guard manual', (await page.locator('#howto-title').innerText()).includes('CÓMO PARAR EL EXPRESO'));
    await sleep(380);
    await snap(page, '02-howto.png');
    const menuTrackOk = await waitMusic(page, 'del-rio-bravo', 0.2);
    const menuMusic = await musicOf(page);
    check(
      'first gesture unlocks audio and starts the licensed menu MP3',
      menuTrackOk && menuMusic.mode === 'menu' && menuMusic.artist === 'Kevin MacLeod' && /\/audio\/music\/del-rio-bravo\.mp3$/.test(menuMusic.src) && menuMusic.duration > 60 && menuMusic.ctxState === 'running',
      JSON.stringify(menuMusic),
    );
    await page.keyboard.press('Escape');
    await waitState(page, () => window.__STE__.state.modal === null && document.getElementById('screen-howto').hidden);
    await sleep(80);
    check('closing a modal restores focus to the trigger', (await page.evaluate(() => document.activeElement?.id)) === 'btn-howto');

    // --- settings modal
    await page.click('#btn-settings');
    await waitState(page, () => window.__STE__.state.modal === 'settings' && !document.getElementById('screen-settings').hidden);
    await page.locator('#set-music').fill('35');
    await page.locator('#set-shake').check();
    await page.selectOption('#set-quality', 'baja');
    check('settings update the live save', await page.evaluate(() => { const s = window.__STE__.save.data.settings; return s.music === 0.35 && s.reduceShake === true && s.quality === 'baja'; }));
    check('lowering quality switches the renderer to its performance path', await page.evaluate(() => window.__STE__.view.quality === 'baja' && window.__STE__.view.useBloom === false));
    await sleep(380);
    await snap(page, '03-settings.png');
    // restore defaults through the same controls
    await page.locator('#set-music').fill('60');
    await page.locator('#set-shake').uncheck();
    await page.selectOption('#set-quality', 'auto');
    await page.click('#screen-settings [data-close-modal].btn-primary');
    await waitState(page, () => window.__STE__.state.modal === null);
    check('quality returns to auto/high on this GPU', await page.evaluate(() => window.__STE__.view.quality === 'alta'));

    // --- records modal (empty)
    await page.click('#btn-records');
    await waitState(page, () => window.__STE__.state.modal === 'records');
    check('records shows three difficulty cards', (await page.locator('#record-cards .record-card').count()) === 3);
    check('records shows seven medals, none unlocked yet', (await page.locator('#records-medals .medal-row').count()) === 7 && (await page.locator('#records-medals .medal-row.unlocked').count()) === 0);
    await sleep(380);
    await snap(page, '04-records-empty.png');
    await page.keyboard.press('Escape');
    await waitState(page, () => window.__STE__.state.modal === null);

    // --- difficulty picker
    await page.click('[data-difficulty="aprendiz"]');
    check('difficulty picker switches to Aprendiz and persists it', await page.evaluate(() => window.__STE__.state.difficulty === 'aprendiz' && window.__STE__.save.data.lastDifficulty === 'aprendiz'));
    check('difficulty blurb updates', (await page.locator('#difficulty-blurb').innerText()).includes('5 vidas'));
    await page.click('[data-difficulty="guarda"]');
    check('difficulty picker returns to Guarda', await page.evaluate(() => window.__STE__.state.difficulty === 'guarda'));

    // --- start a run with real clicks/keys
    await page.click('#btn-start');
    await waitState(page, () => window.__STE__.state.screen === 'playing' && window.__STE__.state.sim?.stage === 'roof');
    check('start button launches the Guarda service', await page.evaluate(() => { const s = window.__STE__.state.sim; return s.hearts === 3 && s.score === 0 && s.round === 1 && s.stage === 'roof'; }));
    check('audio unlocks on the start gesture', await page.evaluate(() => window.__STE__.audio.unlocked === true));
    check('HUD replaces the menu', (await page.locator('#hud').isVisible()) && (await page.locator('#screen-menu').isHidden()));
    await sleep(1600);
    await snap(page, '05-roof-start.png');
    const roofTrackOk = await waitMusic(page, 'tango-de-manzana', 0.4);
    const roofMusic = await musicOf(page);
    check(
      'starting the service crossfades to the roof playlist and the MP3 really advances',
      roofTrackOk && roofMusic.mode === 'roof' && /\/audio\/music\/tango-de-manzana\.mp3$/.test(roofMusic.src) && roofMusic.time > 0.4 && roofMusic.readyState >= 2,
      JSON.stringify(roofMusic),
    );
    const idleMove = await page.evaluate(async () => {
      const v = window.__STE__.view;
      const rt = v.runtime;
      const sim = window.__STE__.state.sim;
      const x0 = sim.player.x;
      const travel0 = rt.travel;
      const spin0 = rt.trainSpin;
      const bridgeClock0 = sim.bridgeClock;
      const camY0 = v.camera.position.y;
      const ballast0 = rt.ballastTex?.offset?.x ?? 0;
      const layer = rt.travelLayers[0];
      const p0 = layer.group.position.x;
      await new Promise((r) => setTimeout(r, 420));
      return {
        dTravel: rt.travel - travel0,
        dSpin: Math.abs(rt.trainSpin - spin0),
        dBridgeClock: sim.bridgeClock - bridgeClock0,
        dLayer: Math.abs(layer.group.position.x - p0),
        dBallast: Math.abs((rt.ballastTex?.offset?.x ?? 0) - ballast0),
        dx: Math.abs(sim.player.x - x0),
        camDrift: Math.abs(v.camera.position.y - camY0),
        speed: rt.trainSpeed,
        layers: rt.travelLayers.length,
        stationBoard: rt.stationBoards?.current ?? -1,
      };
    });
    check(
      'train is in motion even when the player is idle (scenery streams, wheels turn, ballast scrolls)',
      idleMove.dTravel > 3.5 && idleMove.dSpin > 3.5 && idleMove.dLayer > 1 && idleMove.dBallast > 0.001 && idleMove.dx < 0.05 && idleMove.speed > 8 && idleMove.layers >= 10 && idleMove.stationBoard >= 1,
      JSON.stringify(idleMove),
    );
    check(
      'the camera stays vertically steady while the train runs (no screen up/down bob)',
      idleMove.camDrift < 0.02,
      `camera y drift ${idleMove.camDrift.toFixed(4)} over 420 ms`,
    );
    await waitState(page, () => window.__STE__.state.sim.bridgeState?.()?.warning === true, null, 4000);
    const bridgeInfo = await page.evaluate(() => {
      const sim = window.__STE__.state.sim;
      const bs = sim.bridgeState();
      const v = window.__STE__.view;
      const layer = v.runtime.travelLayers.find((l) => l.clock === 'bridge');
      return {
        warning: bs.warning,
        nextRel: bs.nextRel,
        signRel: bs.signRel,
        warnLead: bs.warnLead,
        clock: bs.clock,
        hint: document.getElementById('hud-hint').textContent,
        bridgeLayers: v.runtime.travelLayers.filter((l) => l.clock === 'bridge').length,
        children: layer?.group.children.length ?? 0,
      };
    });
    check(
      'approaching bridge is announced in the HUD and rendered as a traveling sign + bridge layer',
      bridgeInfo.warning &&
        bridgeInfo.signRel > bridgeInfo.nextRel &&
        Math.abs(bridgeInfo.signRel - bridgeInfo.nextRel - bridgeInfo.warnLead) < 0.01 &&
        bridgeInfo.clock > 0 &&
        /puente/i.test(bridgeInfo.hint) &&
        bridgeInfo.bridgeLayers === 1 &&
        bridgeInfo.children >= 6,
      JSON.stringify(bridgeInfo),
    );

    // real keyboard: run left and jump
    const beforeMove = await stateOf(page);
    await page.keyboard.down('ArrowLeft');
    await sleep(240);
    await page.keyboard.down('Space');
    let jumpOk = true;
    try {
      await waitState(page, () => window.__STE__.state.sim.player.y > 4.5 + 0.7, null, 1500);
    } catch {
      jumpOk = false;
    }
    await sleep(120);
    await page.keyboard.up('Space');
    await sleep(520);
    await page.keyboard.up('ArrowLeft');
    await sleep(180);
    const afterMove = await stateOf(page);
    check('holding ArrowLeft runs toward the locomotive', afterMove.sim.x < beforeMove.sim.x - 3.2, `x ${beforeMove.sim.x.toFixed(2)} → ${afterMove.sim.x.toFixed(2)}`);
    check('Space jumps with a real key press (and variable height holds)', jumpOk);
    check('choripanes collected while running update score/combo/HUD', afterMove.sim.score > 0 && (await page.locator('#hud-score').innerText()) !== '000000', `score=${afterMove.sim.score}`);
    await waitState(page, () => window.__STE__.state.sim.player.grounded === true, null, 2500);

    // real keyboard: duck
    await page.keyboard.down('ArrowDown');
    let duckOk = true;
    try {
      await waitState(page, () => window.__STE__.state.sim.player.ducking === true, null, 1200);
    } catch {
      duckOk = false;
    }
    await page.keyboard.up('ArrowDown');
    await sleep(120);
    check('S / ArrowDown ducks on the roof', duckOk && (await stateOf(page)).sim.ducking === false);

    // real keyboard: pause / resume
    const e0 = (await stateOf(page)).sim.elapsed;
    await page.keyboard.press('Escape');
    await waitState(page, () => window.__STE__.state.screen === 'paused');
    check('Esc opens the pause card', (await page.locator('#screen-pause').isVisible()) && (await page.locator('#pause-title').innerText()).includes('PAUSA EN EL ANDÉN'));
    await sleep(380);
    const ePaused = (await stateOf(page)).sim.elapsed;
    check('simulation time freezes while paused', Math.abs(ePaused - e0) < 0.08, `Δ=${(ePaused - e0).toFixed(3)}s`);
    const musicAtPause = await musicOf(page);
    await sleep(260);
    const musicStillPaused = await musicOf(page);
    check(
      'pausing freezes the music deck (no silent catch-up)',
      musicAtPause.paused && musicAtPause.playing === false && Math.abs(musicStillPaused.time - musicAtPause.time) < 0.03,
      `${musicAtPause.time}s → ${musicStillPaused.time}s playing=${musicAtPause.playing}`,
    );
    await snap(page, '06-pause.png');
    await page.keyboard.press('Escape');
    await waitState(page, () => window.__STE__.state.screen === 'playing');
    await sleep(360);
    const eResumed = (await stateOf(page)).sim.elapsed;
    check('Esc resumes and simulation advances again', eResumed > ePaused + 0.1, `Δ=${(eResumed - ePaused).toFixed(3)}s`);
    const musicResumed = await musicOf(page);
    check(
      'resuming continues the same song exactly where it paused',
      musicResumed.mode === 'roof' && musicResumed.track === 'tango-de-manzana' && musicResumed.playing && musicResumed.time > musicStillPaused.time + 0.12,
      JSON.stringify({ before: musicStillPaused.time, after: musicResumed.time, playing: musicResumed.playing }),
    );

    // pause via HUD button, then restart service through the real button
    await page.click('#btn-pause');
    await waitState(page, () => window.__STE__.state.screen === 'paused');
    await page.click('#btn-pause-restart');
    await waitState(page, () => window.__STE__.state.screen === 'playing' && window.__STE__.state.sim.score === 0 && window.__STE__.state.sim.elapsed < 0.8);
    check('Restart service from pause resets the run', await page.evaluate(() => { const s = window.__STE__.state.sim; return s.round === 1 && s.stage === 'roof' && s.hearts === 3 && s.score === 0 && s.checkpoint.car === 0; }));
    await sleep(250);

    // --- full service with the in-page autopilot (same key events as a player)
    console.log('  … running the autopilot through roof → interior → locomotive');
    await page.evaluate(() => {
      window.__musicJourney = { tracks: [], modes: [] };
      clearInterval(window.__musicRecorder);
      window.__musicRecorder = setInterval(() => {
        const m = window.__STE__.audio?.music;
        const j = window.__musicJourney;
        if (!m) return;
        if (m.mode && j.modes[j.modes.length - 1] !== m.mode) j.modes.push(m.mode);
        if (m.currentTrackId && j.tracks[j.tracks.length - 1] !== m.currentTrackId) j.tracks.push(m.currentTrackId);
      }, 50);
    });
    const bot = await page.evaluate(autoPlay, { maxMs: 180000 });
    check('autopilot reaches the victory screen', bot.screen === 'victory' && bot.status === 'won' && bot.stage === 'engine', JSON.stringify(bot));
    check('victory keeps at least one heart and a meaningful score', bot.hearts >= 1 && bot.score >= 1000 && bot.servicesCleared === 1, JSON.stringify(bot));
    check('autopilot finished in a sensible arcade length', bot.elapsedMs > 20000 && bot.elapsedMs < 150000, `${bot.elapsedMs} ms`);
    await waitState(page, () => window.__STE__.state.screen === 'victory' && !document.getElementById('screen-victory').hidden);
    const vic = await stateOf(page);
    check('victory overlay shows the big win title', (await page.locator('#victory-title').innerText()).includes('TREN DETENIDO'));
    check('victory total matches the simulation score', (await page.locator('#victory-total').innerText()) === formatScore(vic.sim.score), `${await page.locator('#victory-total').innerText()} vs ${formatScore(vic.sim.score)}`);
    check('victory lists at least one earned medal and a grade', (await page.locator('#victory-medals .medal-pill').count()) >= 1 && (await page.locator('#victory-grade-label').innerText()).length > 3);
    await sleep(450);
    await snap(page, '07-victory.png');
    const journey = await page.evaluate(() => {
      clearInterval(window.__musicRecorder);
      return window.__musicJourney;
    });
    const trackSeq = ['tango-de-manzana', 'notanico-merengue', 'torchlight-tango', 'peppy-pepe'];
    const modeSeq = ['roof', 'interior', 'engine', 'victory'];
    const trackPos = trackSeq.map((id) => journey.tracks.indexOf(id));
    const modePos = modeSeq.map((id) => journey.modes.indexOf(id));
    const journeyOrdered =
      trackPos.every((p, i) => p >= 0 && (i === 0 || p > trackPos[i - 1])) &&
      modePos.every((p, i) => p >= 0 && (i === 0 || p > modePos[i - 1]));
    const victoryTrackOk = await waitMusic(page, 'peppy-pepe', 0.15);
    const victoryMusic = await musicOf(page);
    check(
      'music follows the three stages and lands on the victory playlist (with real playback)',
      journeyOrdered && victoryTrackOk && victoryMusic.mode === 'victory' && victoryMusic.track === 'peppy-pepe' && victoryMusic.duration > 60 && victoryMusic.playing,
      JSON.stringify({ journey, victoryMusic }),
    );
    await sleep(900);
    await snap(page, '08-victory-toast.png');
    const brakeStop = await page.evaluate(async () => {
      const rt = window.__STE__.view.runtime;
      const t0 = rt.travel;
      const layer = rt.travelLayers[0];
      const p0 = layer.group.position.x;
      await new Promise((r) => setTimeout(r, 350));
      return { speed: rt.trainSpeed, advance: rt.travel - t0, layerAdvance: Math.abs(layer.group.position.x - p0) };
    });
    check(
      'pulling the emergency brake coasts the train and its scenery to a stop',
      brakeStop.speed < 1.5 && brakeStop.advance < 0.8 && brakeStop.layerAdvance < 1.5,
      JSON.stringify(brakeStop),
    );

    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('ste-roca-save-v1')));
    check('localStorage persisted the new best score', saved.best.guarda.score === vic.sim.score && saved.best.guarda.services >= 1, JSON.stringify(saved.best.guarda));
    check('localStorage persisted unlocked medals', saved.medals.includes('primer-servicio') && saved.medals.length >= 1, JSON.stringify(saved.medals));
    check('localStorage persisted run stats and time', saved.stats.runs >= 1 && saved.stats.cleared >= 1 && saved.best.guarda.time > 0, JSON.stringify(saved.stats));

    // --- next service loop
    const prevScore = vic.sim.score;
    await page.click('#btn-next-service');
    await waitState(page, () => window.__STE__.state.screen === 'playing' && window.__STE__.state.sim.round === 2);
    await sleep(680);
    const next = await stateOf(page);
    check('Siguiente servicio starts round 2 on the roofs', next.sim.stage === 'roof' && next.sim.round === 2 && next.sim.hearts === 3 && next.sim.status === 'playing');
    check('next service carries the score and a new harder seed', next.sim.score >= prevScore && next.sim.levelSeed !== vic.sim.levelSeed, `score ${next.sim.score}, seed ${next.sim.levelSeed}`);
    check('HUD updates to Servicio 306', (await page.locator('#hud-service').innerText()) === '306');
    check('stage banner announces SERVICIO 306', (await page.locator('#banner-kicker').innerText()).includes('306'));
    check('3D world rebuilt for the new service', await page.evaluate(() => window.__STE__.view.mode === 'play' && window.__STE__.view.levelRef === window.__STE__.state.sim.level && window.__STE__.view.stage === 'roof'));
    const nextTrackOk = await waitMusic(page, 'no-frills-comparsa', 0.15);
    const nextMusic = await musicOf(page);
    check(
      'second service rotates the roof playlist (no repeated Tango de Manzana)',
      nextTrackOk && nextMusic.mode === 'roof' && nextMusic.track === 'no-frills-comparsa' && nextMusic.playing,
      JSON.stringify(nextMusic),
    );
    await snap(page, '09-service-306.png');

    // --- pause -> back to menu
    await page.click('#btn-pause');
    await waitState(page, () => window.__STE__.state.screen === 'paused');
    await page.click('#btn-pause-menu');
    await waitState(page, () => window.__STE__.state.screen === 'menu' && window.__STE__.state.sim === null);
    await waitState(page, () => document.getElementById('screen-menu').hidden === false);
    await sleep(450);
    check('Volver al andén returns to a live attract scene', await page.evaluate(() => window.__STE__.view.mode === 'attract' && window.__STE__.state.screen === 'menu'));
    check('menu shows the new record for Guarda', (await page.locator('#menu-best').innerText()) === formatScore(vic.sim.score), await page.locator('#menu-best').innerText());
    const menuBackTrackOk = await waitMusic(page, 'tango-de-manzana', 0.15);
    const menuBackMusic = await musicOf(page);
    check(
      'returning to the menu switches to the second menu song',
      menuBackTrackOk && menuBackMusic.mode === 'menu' && menuBackMusic.track === 'tango-de-manzana' && menuBackMusic.playing,
      JSON.stringify(menuBackMusic),
    );
    await snap(page, '10-menu-after-record.png');

    // records modal reflects progress
    await page.click('#btn-records');
    await waitState(page, () => window.__STE__.state.modal === 'records');
    check('records modal shows the Guarda record card highlighted', (await page.locator('#record-cards .record-best-diff .record-score').innerText()) === formatScore(vic.sim.score));
    check('records modal shows unlocked medals', (await page.locator('#records-medals .medal-row.unlocked').count()) === saved.medals.length && (await page.locator('#medals-count').innerText()).startsWith(`${saved.medals.length}/7`));
    await sleep(380);
    await snap(page, '11-records-after.png');
    await page.keyboard.press('Escape');
    await waitState(page, () => window.__STE__.state.modal === null);

    // --- game over + retry (real input: hold left and never jump)
    await page.click('#btn-start');
    await waitState(page, () => window.__STE__.state.screen === 'playing' && window.__STE__.state.sim?.round === 1 && window.__STE__.state.sim?.stage === 'roof');
    const fall = await page.evaluate(async () => {
      const fire = (type) => window.dispatchEvent(new KeyboardEvent(type, { code: 'ArrowLeft', bubbles: true, cancelable: true }));
      fire('keydown');
      const t0 = performance.now();
      while (performance.now() - t0 < 35000) {
        await new Promise((r) => setTimeout(r, 50));
        if (window.__STE__.state.screen === 'gameover') break;
      }
      fire('keyup');
      await new Promise((r) => setTimeout(r, 60));
      const s = window.__STE__.state.sim;
      return { screen: window.__STE__.state.screen, hearts: s.hearts, falls: s.falls, status: s.status };
    });
    check('running blindly without jumping or ducking ends the service', fall.screen === 'gameover' && fall.hearts === 0 && fall.status === 'gameover' && fall.falls >= 1, JSON.stringify(fall));
    await waitState(page, () => !document.getElementById('screen-gameover').hidden);
    await sleep(420);
    check('game over card explains the failure', (await page.locator('#gameover-title').innerText()).includes('EL EXPRESO SE ESCAPÓ'));
    check('game over keeps the saved record intact', await page.evaluate((best) => JSON.parse(localStorage.getItem('ste-roca-save-v1')).best.guarda.score === best, vic.sim.score));
    const gameoverTrackOk = await waitMusic(page, 'duet-musette', 0.15);
    const gameoverMusic = await musicOf(page);
    check(
      'game over switches to the single looping accordion track',
      gameoverTrackOk && gameoverMusic.mode === 'gameover' && gameoverMusic.track === 'duet-musette' && gameoverMusic.playing && gameoverMusic.loop === true,
      JSON.stringify(gameoverMusic),
    );
    await snap(page, '12-gameover.png');
    const runsBeforeRetry = await page.evaluate(() => JSON.parse(localStorage.getItem('ste-roca-save-v1')).stats.runs);
    await page.click('#btn-retry');
    await waitState(page, () => window.__STE__.state.screen === 'playing' && window.__STE__.state.sim?.score === 0 && window.__STE__.state.sim?.elapsed < 0.8);
    const retry = await stateOf(page);
    check('Reintentar servicio starts a clean run in the same difficulty', retry.sim.hearts === 3 && retry.sim.round === 1 && retry.sim.stage === 'roof' && retry.sim.score === 0);
    check('retry recorded the failed attempt once', await page.evaluate((runs) => JSON.parse(localStorage.getItem('ste-roca-save-v1')).stats.runs === runs, runsBeforeRetry));
    await snap(page, '13-retry-fresh.png');
    const interiorRear = await page.evaluate(() => {
      window.__STE__.debugGoStage('interior');
      const rt = window.__STE__.view.runtime;
      // Player may walk back to INTERIOR_MAX_X (2.4); the camera then sees ~9 units further right.
      return { floorEnd: rt.interiorRearFloorX ?? 0, wallEnd: rt.interiorRearWallX ?? 0, need: 2.4 + 8.5 };
    });
    check(
      'interior cutaway continues behind the player (carriage rear is drawn, no void)',
      interiorRear.floorEnd >= interiorRear.need && interiorRear.wallEnd >= interiorRear.need,
      JSON.stringify(interiorRear),
    );
    await page.click('#btn-pause');
    await waitState(page, () => window.__STE__.state.screen === 'paused');
    await page.click('#btn-pause-menu');
    await waitState(page, () => window.__STE__.state.screen === 'menu' && window.__STE__.state.sim === null);

    check('desktop flow produced no page or console errors', errors.length === 0, errors.slice(0, 5).join(' | '));
    await ctx.close();

    // ================================================================ laptop 1024×600
    console.log('\n▶ Laptop 1024×600: menu, run, pause');
    const lctx = await browser.newContext({ viewport: { width: 1024, height: 600 } });
    const lp = await lctx.newPage();
    watchPage(lp, 'laptop', errors);
    await lp.goto(url, { waitUntil: 'load' });
    await waitState(lp, () => window.__STE__?.state?.screen === 'menu', null, 20000);
    await waitState(lp, () => document.getElementById('screen-loading').hidden === true, null, 6000);
    check('laptop menu fits without horizontal overflow', await lp.evaluate(() => document.documentElement.scrollWidth <= innerWidth && innerHeight >= 600));
    check('laptop start button is fully inside the viewport', await lp.evaluate(() => { const r = document.getElementById('btn-start').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth; }));
    await sleep(650);
    await snap(lp, '14-laptop-menu.png');
    await lp.click('#btn-start');
    await waitState(lp, () => window.__STE__.state.screen === 'playing');
    await sleep(600);
    await lp.keyboard.press('Escape');
    await waitState(lp, () => window.__STE__.state.screen === 'paused');
    await sleep(360);
    check('laptop pause card is visible and fits', (await lp.locator('#screen-pause').isVisible()) && (await lp.evaluate(() => document.querySelector('.pause-card').getBoundingClientRect().bottom <= innerHeight)));
    await snap(lp, '15-laptop-pause.png');
    await lp.click('#btn-pause-menu');
    await waitState(lp, () => window.__STE__.state.screen === 'menu');
    await lctx.close();

    // ================================================================ mobile landscape (touch)
    console.log('\n▶ Mobile landscape 844×390 (touch): menu, touch controls, pause');
    const mctx = await browser.newContext({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    const mp = await mctx.newPage();
    watchPage(mp, 'mobile-landscape', errors);
    await mp.goto(url, { waitUntil: 'load' });
    await waitState(mp, () => window.__STE__?.state?.screen === 'menu', null, 20000);
    await waitState(mp, () => document.getElementById('screen-loading').hidden === true, null, 6000);
    await sleep(450);
    check('touch device gets touch-mode and no horizontal overflow', await mp.evaluate(() => document.body.classList.contains('touch-mode') && document.documentElement.scrollWidth <= innerWidth));
    check('landscape menu keeps the 3D scene visible beside the panel', await mp.evaluate(() => { const r = document.querySelector('.menu-panel').getBoundingClientRect(); return r.width <= innerWidth * 0.72; }));
    await snap(mp, '16-mobile-landscape-menu.png');
    await mp.tap('#btn-start');
    await waitState(mp, () => window.__STE__.state.screen === 'playing');
    await sleep(700);
    check('touch controls appear and keyboard legend is hidden', await mp.evaluate(() => getComputedStyle(document.getElementById('touch-controls')).display === 'flex' && getComputedStyle(document.querySelector('.hud-keys')).display === 'none'));
    const touchMusicOk = await waitMusic(mp, 'tango-de-manzana', 0.15);
    const touchMusic = await musicOf(mp);
    check('touch start unlocks the licensed music too', touchMusicOk && touchMusic.mode === 'roof' && touchMusic.track === 'tango-de-manzana' && touchMusic.playing, JSON.stringify(touchMusic));
    const touchMove = await mp.evaluate(async () => {
      const btn = document.querySelector('[data-touch="left"]');
      const fire = (type) => btn.dispatchEvent(new PointerEvent(type, { pointerId: 7, pointerType: 'touch', isPrimary: true, bubbles: true, cancelable: true, button: 0 }));
      const x0 = window.__STE__.state.sim.player.x;
      fire('pointerdown');
      await new Promise((r) => setTimeout(r, 520));
      fire('pointerup');
      await new Promise((r) => setTimeout(r, 80));
      return { dx: window.__STE__.state.sim.player.x - x0, pressed: btn.classList.contains('pressed') };
    });
    check('holding the on-screen ◀ button runs left', touchMove.dx < -1.8 && touchMove.pressed === false, JSON.stringify(touchMove));
    check('pressing the on-screen SALTAR button jumps', await mp.evaluate(async () => {
      const btn = document.querySelector('[data-touch="jump"]');
      const fire = (type) => btn.dispatchEvent(new PointerEvent(type, { pointerId: 8, pointerType: 'touch', isPrimary: true, bubbles: true, cancelable: true, button: 0 }));
      fire('pointerdown');
      await new Promise((r) => setTimeout(r, 230));
      const airborne = !window.__STE__.state.sim.player.grounded && window.__STE__.state.sim.player.y > 4.5 + 0.4;
      fire('pointerup');
      await new Promise((r) => setTimeout(r, 700));
      return airborne;
    }));
    await sleep(400);
    await snap(mp, '17-mobile-landscape-play.png');
    await mp.tap('#btn-pause');
    await waitState(mp, () => window.__STE__.state.screen === 'paused');
    await sleep(360);
    check('touch controls hide while paused and the pause card fits', await mp.evaluate(() => getComputedStyle(document.getElementById('touch-controls')).display === 'none' && document.getElementById('screen-pause').getBoundingClientRect().width <= innerWidth && document.querySelector('#pause-title').textContent.length > 0) && (await mp.locator('.pause-card').isVisible()));
    await snap(mp, '18-mobile-landscape-pause.png');
    await mp.tap('#btn-pause-menu');
    await waitState(mp, () => window.__STE__.state.screen === 'menu');
    await mctx.close();

    // ================================================================ mobile portrait
    console.log('\n▶ Mobile portrait 390×844 (touch): layout, HUD overlap, touch controls');
    const pctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    const pp = await pctx.newPage();
    watchPage(pp, 'mobile-portrait', errors);
    await pp.goto(url, { waitUntil: 'load' });
    await waitState(pp, () => window.__STE__?.state?.screen === 'menu', null, 20000);
    await waitState(pp, () => document.getElementById('screen-loading').hidden === true, null, 6000);
    await sleep(450);
    check('portrait menu has no horizontal overflow and Start is visible', await pp.evaluate(() => { const r = document.getElementById('btn-start').getBoundingClientRect(); return document.documentElement.scrollWidth <= innerWidth && r.top >= 0 && r.bottom <= innerHeight && r.width > 200; }));
    await snap(pp, '19-mobile-portrait-menu.png');
    await pp.tap('#btn-start');
    await waitState(pp, () => window.__STE__.state.screen === 'playing');
    await sleep(650);
    const hudLayout = await pp.evaluate(() => {
      const s = document.getElementById('hud-service').getBoundingClientRect();
      const st = document.querySelector('.hud-stats').getBoundingClientRect();
      const route = document.querySelector('.hud-route').getBoundingClientRect();
      return { overlap: s.right > st.left + 1, routeOk: route.left >= 0 && route.right <= innerWidth, statsOk: st.right <= innerWidth, overflowX: document.documentElement.scrollWidth > innerWidth, touch: getComputedStyle(document.getElementById('touch-controls')).display };
    });
    check('portrait HUD cards do not overlap or overflow', !hudLayout.overlap && hudLayout.routeOk && hudLayout.statsOk && !hudLayout.overflowX, JSON.stringify(hudLayout));
    check('portrait shows touch controls and the rotate suggestion', hudLayout.touch === 'flex' && (await pp.locator('#rotate-hint').isVisible()));
    await snap(pp, '20-mobile-portrait-play.png');
    const touchPortrait = await pp.evaluate(async () => {
      const btn = document.querySelector('[data-touch="action"]');
      const fire = (type) => btn.dispatchEvent(new PointerEvent(type, { pointerId: 9, pointerType: 'touch', isPrimary: true, bubbles: true, cancelable: true, button: 0 }));
      const x0 = window.__STE__.state.sim.player.x;
      const left = document.querySelector('[data-touch="left"]');
      const lf = (type) => left.dispatchEvent(new PointerEvent(type, { pointerId: 10, pointerType: 'touch', isPrimary: true, bubbles: true, cancelable: true, button: 0 }));
      lf('pointerdown');
      fire('pointerdown');
      await new Promise((r) => setTimeout(r, 140));
      fire('pointerup');
      await new Promise((r) => setTimeout(r, 480));
      lf('pointerup');
      return window.__STE__.state.sim.player.x - x0;
    });
    check('portrait touch buttons work together (move + action)', touchPortrait < -1.5, `${touchPortrait}`);
    await pctx.close();

    check('no page or console errors across all flows', errors.length === 0, errors.slice(0, 8).join(' | '));
  } catch (err) {
    failed += 1;
    console.error('\nE2E run crashed:', err?.stack || err);
    if (errors.length) console.error('Captured browser errors:', errors.slice(0, 8));
    results.push({ name: 'e2e run completed', ok: false, detail: String(err?.message || err) });
  } finally {
    await browser.close().catch(() => {});
    if (server) {
      server.kill('SIGTERM');
      await sleep(250);
      if (!server.killed) server.kill('SIGKILL');
    }
  }

  const report = {
    when: new Date().toISOString(),
    browser: CHANNEL,
    backend: SOFTWARE ? 'swiftshader' : 'angle-gl',
    passed: results.filter((r) => r.ok).length,
    failed,
    results,
    errors,
  };
  await writeFile(path.join(ART, 'report.json'), JSON.stringify(report, null, 2));
  console.log(`\n${failed === 0 ? '✅' : '❌'} E2E playtest: ${report.passed} passed, ${failed} failed — artifacts in tests/e2e/artifacts/`);
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error(err);
  process.exit(2);
});

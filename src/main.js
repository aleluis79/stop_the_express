import '@fontsource/bungee/latin-400.css';
import '@fontsource-variable/archivo/index.css';
import * as THREE from 'three';
import { GameSim } from './game/sim.js';
import { GameView } from './render/world.js';
import { PixelFX } from './render/fx.js';
import { AudioEngine } from './game/audio.js';
import { createSave } from './game/save.js';
import { InputController, GAME_KEYS } from './game/input.js';
import {
  GAME,
  DIFFICULTIES,
  DIFFICULTY_ORDER,
  STATIONS,
  MEDAL_BY_ID,
  STAGE_LABELS,
  FLOOR_Y,
  ENGINE,
  STRAP_BAR_Y,
  HANG_REACH,
  BIRD_CATCH_REACH,
  PITCH,
  ROOF_CARS,
  INTERIOR_CARS,
  COMBO_TIME,
  globalProgressAt,
} from './game/constants.js';
import { formatScore, formatTime, gradeForRun, regionLabel, stationAt } from './game/scoring.js';

const $ = (id) => document.getElementById(id);
const FIXED_DT = 1 / 60;
const REDUCED_MOTION = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const easeOut = (t) => 1 - (1 - t) * (1 - t);

const els = {};
const state = {
  screen: 'loading',
  modal: null,
  modalReturnFocus: null,
  sim: null,
  difficulty: 'guarda',
  accumulator: 0,
  hitStop: 0,
  victoryTimer: 0,
  gameoverTimer: 0,
  lastMultiplier: 1,
  displayScore: 0,
  prevHearts: null,
  lastHint: '',
  bannerTimer: 0,
  toastTimer: 0,
  runs: 0,
  flashHintTimer: 0,
  lastStage: 'roof',
  finalised: false,
  bridgeWarned: false,
  fpsSmooth: 60,
};

let view = null;
let fx = null;
let audio = null;
let save = null;
let input = null;
let timer = null;

const HEART_SVG = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-7.2-4.5-9.6-8.6C.7 9.2 2.3 5.4 5.9 4.6c2.1-.5 4.2.4 5.4 2.2 1.2-1.8 3.3-2.7 5.4-2.2 3.6.8 5.2 4.6 3.5 7.8C19.2 16.5 12 21 12 21z" fill="#e3483f" stroke="#071326" stroke-width="2" stroke-linejoin="round"/><path d="M7.6 8.2c-.8.5-1.3 1.4-1.1 2.4" fill="none" stroke="#ffb3a8" stroke-width="1.6" stroke-linecap="round"/></svg>`;

// ============================================================================
// boot
// ============================================================================
async function init() {
  cacheEls();
  try {
    await Promise.allSettled([
      document.fonts.load('400 24px "Bungee"'),
      document.fonts.load('700 20px "Archivo Variable"'),
      document.fonts.load('800 20px "Archivo Variable"'),
    ]);
    await document.fonts.ready;
  } catch {
    /* fall back to system fonts if the Font Loading API is unavailable */
  }

  save = createSave();
  state.difficulty = save.data.lastDifficulty;
  audio = new AudioEngine();
  audio.setVolumes({ music: save.data.settings.music, sfx: save.data.settings.sfx });
  audio.setMode('menu');
  audio.attachUnlock(window);
  input = new InputController(window);

  setupHearts();
  setupTicks();
  bindUI();

  try {
    view = new GameView({ canvas: els.gameCanvas, quality: save.data.settings.quality });
  } catch (err) {
    showFatal(err);
    console.error(err);
    return;
  }
  fx = new PixelFX(els.fxCanvas, els.transitionCanvas);
  applySettingsToRuntime();
  view.showAttract(GAME.service, state.difficulty);
  renderMenu();
  syncSettingsUI();

  timer = new THREE.Timer();
  timer.connect(document);
  view.renderer.setAnimationLoop(loop);

  state.screen = 'menu';
  els.app.dataset.screen = 'menu';
  renderMenu();
  window.setTimeout(() => {
    if (state.screen === 'menu') els.screenLoading.hidden = true;
  }, 420);
  els.screenMenu.hidden = false;
  // if the loading screen is still fading, keep menu underneath; expose debug hooks for dev/QA only
  if (import.meta.env.DEV) {
    window.__STE__ = {
      get state() {
        return state;
      },
      get view() {
        return view;
      },
      get fx() {
        return fx;
      },
      get audio() {
        return audio;
      },
      get save() {
        return save;
      },
      get input() {
        return input;
      },
      startRun,
      goMenu,
      pauseGame,
      resumeGame,
      debugGoStage,
    };
  }
}

function cacheEls() {
  const ids = [
    'app', 'hud', 'game-canvas', 'fx-canvas', 'transition-canvas', 'hurt-flash', 'popups', 'world-prompt', 'threat',
    'hud-service', 'hud-stage', 'hud-car', 'hud-region', 'hud-next', 'route-fill', 'route-ticks', 'route-train',
    'hud-hearts', 'hud-score', 'hud-combo', 'hud-combo-x', 'hud-combo-bar', 'hud-difficulty', 'hud-time', 'hud-round',
    'hud-hint', 'chip-bird', 'chip-bird-text', 'chip-key', 'chip-key-text', 'btn-pause',
    'stage-banner', 'banner-kicker', 'banner-title', 'banner-sub', 'toast', 'sr-status', 'rotate-hint',
    'screen-loading', 'loading-copy', 'screen-menu', 'screen-pause', 'screen-victory', 'screen-gameover',
    'screen-howto', 'screen-settings', 'screen-records',
    'difficulty-picker', 'difficulty-tagline', 'difficulty-blurb', 'menu-best', 'menu-best-diff', 'btn-start',
    'btn-howto', 'btn-settings', 'btn-records', 'btn-resume', 'btn-pause-restart', 'btn-pause-howto', 'btn-pause-settings', 'btn-pause-menu',
    'pause-score', 'pause-stage', 'pause-time',
    'victory-kicker', 'victory-grade-label', 'victory-grade-desc', 'victory-best', 'victory-base', 'victory-time-bonus', 'victory-perfect-bonus',
    'victory-total', 'victory-time', 'victory-enemies', 'victory-choripanes', 'victory-combo', 'victory-hearts', 'victory-round',
    'victory-medals', 'btn-next-service', 'btn-victory-menu',
    'gameover-sub', 'gameover-grade-label', 'gameover-grade-desc', 'gameover-best', 'gameover-score', 'gameover-best-label',
    'gameover-best-score', 'gameover-stage', 'gameover-enemies', 'gameover-choripanes', 'gameover-time', 'btn-retry', 'btn-gameover-menu',
    'set-music', 'set-music-out', 'set-sfx', 'set-sfx-out', 'set-shake', 'set-flash', 'set-fullscreen', 'set-fullscreen-note', 'set-quality',
    'record-cards', 'records-medals', 'medals-count', 'touch-controls', 'loading-train',
  ];
  for (const id of ids) els[toCamel(id)] = $(id);
}
function toCamel(id) {
  return id.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
}

function showFatal(err) {
  els.loadingCopy.textContent = `No pudimos iniciar el motor 3D (${err?.message ?? 'WebGL no disponible'}). Probá con Chrome, Edge o Firefox actualizado y la aceleración por hardware activada.`;
  els.loadingCopy.classList.add('error');
}

// ============================================================================
// static UI setup
// ============================================================================
function setupHearts() {
  els.hudHearts.innerHTML = '';
  for (let i = 0; i < 5; i++) {
    const s = document.createElement('span');
    s.className = 'heart';
    s.innerHTML = HEART_SVG;
    els.hudHearts.appendChild(s);
  }
}
function heartEls() {
  return Array.from(els.hudHearts.children);
}

function setupTicks() {
  els.routeTicks.innerHTML = '';
  for (const st of STATIONS) {
    if (st.p <= 0.015 || st.p >= 0.985) continue;
    const tick = document.createElement('span');
    tick.className = 'route-tick';
    tick.style.left = `${st.p * 100}%`;
    tick.dataset.p = String(st.p);
    tick.title = st.name;
    els.routeTicks.appendChild(tick);
  }
}

function bindUI() {
  // menu
  els.btnStart.addEventListener('click', () => {
    audio.unlock();
    audio.sfx('uiConfirm');
    startRun();
  });
  els.btnHowto.addEventListener('click', () => openModal('howto'));
  els.btnSettings.addEventListener('click', () => openModal('settings'));
  els.btnRecords.addEventListener('click', () => openModal('records'));
  els.difficultyPicker.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-difficulty]');
    if (!btn) return;
    selectDifficulty(btn.dataset.difficulty, true);
  });
  // on-screen arrows for difficulty radio group
  els.difficultyPicker.addEventListener('keydown', (e) => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
    e.preventDefault();
    const i = DIFFICULTY_ORDER.indexOf(state.difficulty);
    const dir = e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 1;
    selectDifficulty(DIFFICULTY_ORDER[(i + dir + DIFFICULTY_ORDER.length) % DIFFICULTY_ORDER.length], true);
    els.difficultyPicker.querySelector('[aria-checked="true"]')?.focus();
  });

  // hud / pause
  els.btnPause.addEventListener('click', () => pauseGame(false));
  els.btnResume.addEventListener('click', resumeGame);
  els.btnPauseRestart.addEventListener('click', () => {
    audio.sfx('uiConfirm');
    startRun();
  });
  els.btnPauseHowto.addEventListener('click', () => openModal('howto'));
  els.btnPauseSettings.addEventListener('click', () => openModal('settings'));
  els.btnPauseMenu.addEventListener('click', () => goMenu());

  // results
  els.btnNextService.addEventListener('click', nextService);
  els.btnVictoryMenu.addEventListener('click', goMenu);
  els.btnRetry.addEventListener('click', () => {
    audio.sfx('uiConfirm');
    startRun();
  });
  els.btnGameoverMenu.addEventListener('click', goMenu);

  // modals
  document.querySelectorAll('[data-close-modal]').forEach((b) => b.addEventListener('click', closeModal));
  for (const name of ['howto', 'settings', 'records']) {
    const screen = $(`screen-${name}`);
    screen.addEventListener('pointerdown', (e) => {
      if (e.target === screen) closeModal();
    });
  }

  // settings controls
  els.setMusic.addEventListener('input', () => {
    const v = Number(els.setMusic.value) / 100;
    els.setMusicOut.textContent = `${els.setMusic.value}%`;
    save.updateSettings({ music: v });
    audio.setVolumes({ music: v });
  });
  els.setMusic.addEventListener('change', () => audio.sfx('tick'));
  els.setSfx.addEventListener('input', () => {
    const v = Number(els.setSfx.value) / 100;
    els.setSfxOut.textContent = `${els.setSfx.value}%`;
    save.updateSettings({ sfx: v });
    audio.setVolumes({ sfx: v });
  });
  els.setSfx.addEventListener('change', () => audio.sfx('tick'));
  els.setShake.addEventListener('change', () => {
    save.updateSettings({ reduceShake: els.setShake.checked });
    applySettingsToRuntime();
    audio.sfx('ui');
  });
  els.setFlash.addEventListener('change', () => {
    save.updateSettings({ reduceFlash: els.setFlash.checked });
    applySettingsToRuntime();
    audio.sfx('ui');
  });
  els.setFullscreen.addEventListener('change', () => {
    audio.sfx('ui');
    setFullscreen(els.setFullscreen.checked);
  });
  document.addEventListener('fullscreenchange', syncFullscreenUI);
  document.addEventListener('webkitfullscreenchange', syncFullscreenUI);
  els.setQuality.addEventListener('change', () => {
    save.updateSettings({ quality: els.setQuality.value });
    applySettingsToRuntime();
    audio.sfx('ui');
  });

  // keyboard shortcuts (Esc / P) & pause on blur
  window.addEventListener('keydown', onKeyDown, true);
  window.addEventListener('blur', () => {
    input?.reset();
    if (state.screen === 'playing' && state.sim && ['playing', 'transition'].includes(state.sim.status)) pauseGame(true);
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state.screen === 'playing' && state.sim && ['playing', 'transition'].includes(state.sim.status)) pauseGame(true);
  });

  // touch detection + buttons
  const coarse = (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) || (navigator.maxTouchPoints > 0 && 'ontouchstart' in window);
  if (coarse) document.body.classList.add('touch-mode');
  window.addEventListener(
    'touchstart',
    () => {
      document.body.classList.add('touch-mode');
    },
    { passive: true, once: true },
  );
  document.querySelectorAll('[data-touch]').forEach((btn) => {
    const key = btn.dataset.touch;
    const down = (e) => {
      e.preventDefault();
      audio.unlock();
      btn.classList.add('pressed');
      input.setTouch(key, true);
      try {
        btn.setPointerCapture(e.pointerId);
      } catch {
        /* pointer capture can fail on older browsers */
      }
    };
    const up = (e) => {
      if (e) e.preventDefault();
      btn.classList.remove('pressed');
      input.setTouch(key, false);
    };
    btn.addEventListener('pointerdown', down);
    btn.addEventListener('pointerup', up);
    btn.addEventListener('pointercancel', up);
    btn.addEventListener('lostpointercapture', up);
    btn.addEventListener('contextmenu', (e) => e.preventDefault());
  });
}

function effectiveReduceMotion() {
  return REDUCED_MOTION;
}

function fullscreenSupported() {
  const root = document.documentElement;
  const enabled = document.fullscreenEnabled ?? document.webkitFullscreenEnabled;
  return Boolean(root && (root.requestFullscreen || root.webkitRequestFullscreen) && enabled !== false);
}

function isFullscreen() {
  return Boolean(document.fullscreenElement || document.webkitFullscreenElement);
}

function syncFullscreenUI() {
  if (!els.setFullscreen) return;
  const supported = fullscreenSupported();
  els.setFullscreen.disabled = !supported;
  els.setFullscreen.checked = isFullscreen();
  if (els.setFullscreenNote) {
    els.setFullscreenNote.textContent = supported ? 'Ocupá toda la pantalla · atajo F' : 'No disponible en este navegador';
  }
}

async function setFullscreen(enabled) {
  const root = document.documentElement;
  if (!fullscreenSupported()) {
    syncFullscreenUI();
    return;
  }
  try {
    if (enabled) {
      if (!isFullscreen()) {
        if (root.requestFullscreen) await root.requestFullscreen();
        else await root.webkitRequestFullscreen();
      }
    } else if (isFullscreen()) {
      if (document.exitFullscreen) await document.exitFullscreen();
      else await document.webkitExitFullscreen();
    }
  } catch {
    /* the browser can reject the request without a user gesture or on some embeds */
  }
  syncFullscreenUI();
}

function applySettingsToRuntime() {
  if (!save || !view) return;
  const s = save.data.settings;
  audio.setVolumes({ music: s.music, sfx: s.sfx });
  view.setQuality(s.quality);
  view.setReduceShake(Boolean(s.reduceShake || effectiveReduceMotion()));
  els.app.classList.toggle('reduce-flash', Boolean(s.reduceFlash || effectiveReduceMotion()));
}

function syncSettingsUI() {
  if (!save) return;
  const s = save.data.settings;
  els.setMusic.value = String(Math.round(s.music * 100));
  els.setMusicOut.textContent = `${Math.round(s.music * 100)}%`;
  els.setSfx.value = String(Math.round(s.sfx * 100));
  els.setSfxOut.textContent = `${Math.round(s.sfx * 100)}%`;
  els.setShake.checked = Boolean(s.reduceShake);
  els.setFlash.checked = Boolean(s.reduceFlash);
  els.setQuality.value = s.quality;
  syncFullscreenUI();
}

// ============================================================================
// menu, modals & records
// ============================================================================
function selectDifficulty(id, withSound = false) {
  if (!DIFFICULTIES[id]) return;
  state.difficulty = id;
  save.setDifficulty(id);
  renderMenu();
  if (withSound) audio.sfx('ui');
}

function renderMenu() {
  const diff = DIFFICULTIES[state.difficulty];
  els.difficultyPicker.querySelectorAll('[data-difficulty]').forEach((btn) => {
    btn.setAttribute('aria-checked', btn.dataset.difficulty === state.difficulty ? 'true' : 'false');
  });
  els.difficultyTagline.textContent = diff.tagline;
  els.difficultyBlurb.textContent = diff.blurb;
  const best = save.data.best[state.difficulty];
  els.menuBestDiff.textContent = diff.name;
  els.menuBest.textContent = formatScore(best.score);
}

function openModal(name) {
  if (!['howto', 'settings', 'records'].includes(name)) return;
  if (state.screen === 'victory' || state.screen === 'gameover') return;
  state.modalReturnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  state.modal = name;
  for (const n of ['howto', 'settings', 'records']) $(`screen-${n}`).hidden = n !== name;
  if (name === 'records') renderRecords();
  if (name === 'settings') syncSettingsUI();
  const screen = $(`screen-${name}`);
  screen.hidden = false;
  screen.scrollTop = 0;
  audio.sfx('ui');
  window.setTimeout(() => {
    const target = screen.querySelector('.btn-primary') || screen.querySelector('.modal-close');
    target?.focus({ preventScroll: true });
  }, 30);
}

function closeModal() {
  if (!state.modal) return;
  const name = state.modal;
  $(`screen-${name}`).hidden = true;
  state.modal = null;
  audio.sfx('uiBack');
  const back = state.modalReturnFocus;
  state.modalReturnFocus = null;
  if (back && document.contains(back) && back.offsetParent !== null) {
    window.setTimeout(() => back.focus({ preventScroll: true }), 20);
  } else if (state.screen === 'paused') {
    window.setTimeout(() => els.btnResume.focus({ preventScroll: true }), 20);
  } else if (state.screen === 'menu') {
    window.setTimeout(() => els.btnStart.focus({ preventScroll: true }), 20);
  }
}

function renderRecords() {
  const best = save.data.best;
  els.recordCards.innerHTML = DIFFICULTY_ORDER.map((id) => {
    const d = DIFFICULTIES[id];
    const b = best[id];
    const active = id === save.data.lastDifficulty;
    return `<div class="record-card ${active ? 'record-best-diff' : ''}">
      <div class="record-name"><span>${d.name}</span>${active ? '<span class="record-badge">Tu servicio</span>' : ''}</div>
      <div class="record-score">${formatScore(b.score)}</div>
      <div class="record-meta">
        <strong>${d.tagline}</strong><br/>
        Mejor tiempo: <strong>${b.time > 0 ? formatTime(b.time) : '—'}</strong> · Servicios completados: <strong>${b.services}</strong><br/>
        ${d.blurb}
      </div>
    </div>`;
  }).join('');
  const owned = new Set(save.data.medals);
  els.medalsCount.textContent = `${owned.size}/${Object.keys(MEDAL_BY_ID).length}`;
  els.recordsMedals.innerHTML = Object.values(MEDAL_BY_ID)
    .map((m) => {
      const unlocked = owned.has(m.id);
      return `<div class="medal-row ${unlocked ? 'unlocked' : ''}">
        <span class="medal-ico">${unlocked ? '★' : '·'}</span>
        <span class="medal-info"><b>${m.name}</b><small>${m.desc}</small></span>
      </div>`;
    })
    .join('');
}

// ============================================================================
// run lifecycle
// ============================================================================
function makeSeed() {
  state.runs += 1;
  const t = Date.now() & 0x7fffffff;
  const r = Math.floor(Math.random() * 0x7fffffff);
  return ((t ^ Math.imul(state.runs, 2654435761) ^ r) >>> 0) || 305;
}

function hideAllScreens() {
  for (const el of [els.screenMenu, els.screenPause, els.screenVictory, els.screenGameover, els.screenHowto, els.screenSettings, els.screenRecords]) {
    if (el) el.hidden = true;
  }
  state.modal = null;
}

function showHud(show) {
  els.hud.hidden = !show;
  els.hud.setAttribute('aria-hidden', show ? 'false' : 'true');
}

function startRun() {
  audio.unlock();
  audio.sfx('uiConfirm');
  save.setDifficulty(state.difficulty);
  const seed = makeSeed();
  const sim = new GameSim({ difficulty: state.difficulty, seed, round: 1 });
  state.sim = sim;
  resetRunUiState();
  hideAllScreens();
  hideToast();
  showHud(true);
  state.screen = 'playing';
  els.app.dataset.screen = 'playing';
  fx.clear();
  hidePrompt();
  clearPopups();
  view.sync(sim, 0.016);
  audio.setMusicPaused(false);
  audio.setMode('roof', { energy: 1 });
  updateHud(0.016, true);
  showBannerForStage('roof', sim.round, true);
  audio.sfx('go');
}

function resetRunUiState() {
  state.accumulator = 0;
  state.hitStop = 0;
  state.victoryTimer = 0;
  state.gameoverTimer = 0;
  state.lastMultiplier = 1;
  state.displayScore = state.sim?.score ?? 0;
  state.prevHearts = state.sim?.hearts ?? null;
  state.lastHint = '';
  state.flashHintTimer = 0;
  state.finalised = false;
  state.lastStage = state.sim?.stage ?? 'roof';
  state.bridgeWarned = false;
}

function nextService() {
  if (!state.sim || state.sim.status !== 'won') return;
  audio.unlock();
  audio.sfx('uiConfirm');
  state.sim.nextService();
  resetRunUiState();
  hideAllScreens();
  hideToast();
  showHud(true);
  state.screen = 'playing';
  els.app.dataset.screen = 'playing';
  fx.clear();
  hidePrompt();
  clearPopups();
  view.sync(state.sim, 0.016);
  audio.setMusicPaused(false);
  audio.setMode('roof', { energy: 1 + 0.05 * (state.sim.round - 1) });
  updateHud(0.016, true);
  showBannerForStage('roof', state.sim.round, false);
  audio.sfx('go');
}

function goMenu() {
  audio.unlock();
  audio.setMusicPaused(false);
  audio.setMode('menu');
  audio.sfx('uiBack');
  state.screen = 'menu';
  state.sim = null;
  els.app.dataset.screen = 'menu';
  hideAllScreens();
  hideToast();
  els.screenMenu.hidden = false;
  showHud(false);
  hidePrompt();
  hideThreat();
  clearPopups();
  fx.clear();
  input.reset();
  view.showAttract(GAME.service, state.difficulty);
  renderMenu();
}

function pauseGame(auto = false) {
  if (state.screen !== 'playing' || !state.sim) return;
  if (!['playing', 'transition'].includes(state.sim.status)) return;
  state.screen = 'paused';
  els.app.dataset.screen = 'paused';
  els.pauseScore.textContent = formatScore(state.sim.score);
  els.pauseStage.textContent = STAGE_LABELS[state.sim.stage];
  els.pauseTime.textContent = formatTime(state.sim.elapsed);
  hidePrompt();
  els.screenPause.hidden = false;
  audio.setMusicPaused(true);
  if (!auto) audio.sfx('ui');
  input.reset();
  window.setTimeout(() => els.btnResume.focus({ preventScroll: true }), 40);
}

function resumeGame() {
  if (state.screen !== 'paused' || state.modal) return;
  els.screenPause.hidden = true;
  state.screen = 'playing';
  els.app.dataset.screen = 'playing';
  state.accumulator = 0;
  audio.setMusicPaused(false);
  audio.sfx('uiConfirm');
  input.reset();
  hidePrompt();
}

function showVictory() {
  if (state.screen !== 'playing' || !state.sim) return;
  const sim = state.sim;
  const summary = sim.summary();
  const beforeBest = save.data.best[sim.difficulty].score;
  const rec = save.recordRun({
    difficulty: sim.difficulty,
    score: sim.score,
    time: sim.elapsed,
    cleared: true,
    choripanes: sim.choripanes,
  });
  const newMedals = save.unlockMedals(sim.medals);
  const grade = gradeForRun({
    cleared: true,
    score: sim.score,
    elapsed: sim.elapsed,
    damageTaken: sim.damageThisService,
  });
  const serviceNo = GAME.service + sim.round - 1;
  els.victoryKicker.textContent = `SERVICIO ${serviceNo} COMPLETADO`;
  els.victoryGradeLabel.textContent = grade.label;
  els.victoryGradeDesc.textContent = grade.desc;
  els.victoryBest.hidden = !rec.newBest;
  els.victoryBase.textContent = formatScore(sim.lastBonus?.base ?? summary.score);
  els.victoryTimeBonus.textContent = `+${formatScore(sim.lastBonus?.time ?? 0)}`;
  els.victoryPerfectBonus.textContent = `+${formatScore(sim.lastBonus?.perfect ?? 0)}`;
  els.victoryTotal.textContent = formatScore(sim.score);
  els.victoryTime.textContent = formatTime(sim.elapsed);
  els.victoryEnemies.textContent = String(sim.enemiesDefeated);
  els.victoryChoripanes.textContent = String(sim.choripanes);
  els.victoryCombo.textContent = `x${sim.maxCombo}`;
  els.victoryHearts.textContent = `${sim.hearts}/${sim.maxHearts}`;
  els.victoryRound.textContent = String(serviceNo);
  els.victoryMedals.innerHTML = sim.medals
    .map((id) => {
      const m = MEDAL_BY_ID[id];
      if (!m) return '';
      return `<span class="medal-pill"><i>★</i>${m.name}${newMedals.includes(id) ? '<span class="new-tag">¡NUEVA!</span>' : ''}</span>`;
    })
    .join('');
  if (newMedals.length && rec.newBest) showToast(`¡Nuevo récord y ${newMedals.length} medalla${newMedals.length > 1 ? 's' : ''} nueva${newMedals.length > 1 ? 's' : ''}!`, 'gold', 2600);
  els.btnNextService.textContent = `Siguiente servicio · ${GAME.service + sim.round} ▶`;

  state.screen = 'victory';
  els.app.dataset.screen = 'victory';
  hidePrompt();
  showHud(false);
  clearPopups();
  els.screenVictory.hidden = false;
  audio.setMusicPaused(false);
  audio.setMode('victory', { energy: 1 });
  audio.sfx('win');
  view.addTrauma(0.15);
  fx.spawn('confetti', { seed: 11 });
  window.setTimeout(() => {
    if (state.screen === 'victory') fx.spawn('confetti', { seed: 23 });
  }, 700);
  window.setTimeout(() => {
    if (state.screen === 'victory') els.btnNextService.focus({ preventScroll: true });
  }, 60);
  void beforeBest;
}

function showGameOver() {
  if (state.screen !== 'playing' || !state.sim) return;
  const sim = state.sim;
  const rec = save.recordRun({
    difficulty: sim.difficulty,
    score: sim.score,
    time: sim.elapsed,
    cleared: false,
    choripanes: sim.choripanes,
  });
  const grade = gradeForRun({ cleared: false });
  const diff = DIFFICULTIES[sim.difficulty];
  els.gameoverGradeLabel.textContent = grade.label;
  els.gameoverGradeDesc.textContent = grade.desc;
  els.gameoverBest.hidden = !rec.newBest || sim.score <= 0;
  els.gameoverScore.textContent = formatScore(sim.score);
  els.gameoverBestLabel.textContent = diff.name;
  els.gameoverBestScore.textContent = formatScore(save.data.best[sim.difficulty].score);
  els.gameoverStage.textContent = `${STAGE_LABELS[sim.stage]} · ${stageDetail(sim)}`;
  els.gameoverEnemies.textContent = String(sim.enemiesDefeated);
  els.gameoverChoripanes.textContent = String(sim.choripanes);
  els.gameoverTime.textContent = formatTime(sim.elapsed);
  els.gameoverSub.textContent =
    sim.stage === 'roof'
      ? 'Los Rojos siguen viaje por los techos. El Roca te espera para el próximo intento.'
      : sim.stage === 'interior'
        ? 'Te faltó poco para llegar a la locomotora. Los vagones no perdonan dos veces.'
        : 'La llave estaba ahí nomás. Agarrate del freno y probá de nuevo.';

  state.screen = 'gameover';
  els.app.dataset.screen = 'gameover';
  hidePrompt();
  showHud(false);
  clearPopups();
  els.screenGameover.hidden = false;
  audio.setMusicPaused(false);
  audio.setMode('gameover', { energy: 1 });
  window.setTimeout(() => {
    if (state.screen === 'gameover') els.btnRetry.focus({ preventScroll: true });
  }, 60);
}

// ============================================================================
// HUD helpers
// ============================================================================
function stageDetail(sim) {
  const p = sim.player;
  if (sim.stage === 'roof') {
    const car = clamp(sim.checkpoint?.car ?? 0, 0, ROOF_CARS - 1);
    return `Coche ${ROOF_CARS - car}/10`;
  }
  if (sim.stage === 'interior') {
    const idx = clamp(Math.floor(-p.x / PITCH + 0.0001), 0, INTERIOR_CARS - 1);
    return `Coche ${String(idx + 1).padStart(2, '0')}/10`;
  }
  return sim.hasKey ? 'Con llave' : 'Sin llave';
}

function nearestStrap(sim) {
  const p = sim.player;
  let best = null;
  let bestD = Infinity;
  for (const s of sim.straps) {
    const d = Math.abs(s.x - p.x);
    if (d < bestD && d <= HANG_REACH) {
      bestD = d;
      best = s;
    }
  }
  return best;
}

function hintForSim(sim) {
  const p = sim.player;
  if (sim.status === 'transition') return 'Entrando al tren…';
  if (sim.stage === 'roof') {
    const bs = sim.bridgeState?.();
    if (bs?.danger) return p.ducking ? '¡Puente bajo! Seguí agachado hasta pasarlo' : '¡Puente bajo! Mantené S para agacharte';
    if (bs?.warning) return '¡Viene un puente! Preparate para agacharte con S';
    if (sim.hasBird) return 'E: lanzá el chimango por el techo';
    if (sim.bird && sim.bird.active) return 'E cuando pase cerca: atrapá el chimango';
    if (p.x < sim.level.roof.exitX + 10) return '¡Escotilla adelante! Entrá al tren';
    return 'Pasá los puentes con S · pateá Rojos con E · saltá sobre ellos';
  }
  if (sim.stage === 'interior') {
    if (sim.hasBird) return 'E: lanzá el chimango por el vagón';
    if (p.hanging) return 'Colgado: las tuercas no te hacen nada, solo los espectros pueden tocarte · Espacio o S para soltarte';
    if (sim.bird && sim.bird.active) return 'E cuando pase cerca: atrapá el chimango';
    const strap = nearestStrap(sim);
    const enemyNear = typeof sim._enemyInKickRange === 'function' ? sim._enemyInKickRange() : false;
    if (strap && !enemyNear) return 'C junto a la argolla: colgarse · cuidado con los espectros rojos';
    return 'S: agacharse · saltá las tuercas bajas · E: patear Rojos · C: colgarse';
  }
  if (sim.stage === 'engine') {
    if (!sim.hasKey) return 'Saltá y agarrá la llave dorada · esquivá el perno saltarín';
    if (Math.abs(p.x - ENGINE.brakeX) < 2.6) return '¡E para tirar del freno de emergencia!';
    return '¡Tenés la llave! Llegá al freno rojo y pulsá E';
  }
  return '';
}

function updateHud(dt = 0.016, force = false) {
  const sim = state.sim;
  if (!sim) return;
  const p = sim.player;
  const progress = clamp(globalProgressAt(sim.stage, p.x, sim.round), 0, 1);
  const diff = DIFFICULTIES[sim.difficulty];

  els.hudService.textContent = String(GAME.service + sim.round - 1);
  els.hudStage.textContent = STAGE_LABELS[sim.stage] ?? sim.stage.toUpperCase();
  els.hudCar.textContent = stageDetail(sim);
  els.hudDifficulty.textContent = diff.name.toUpperCase();
  els.hudTime.textContent = formatTime(sim.elapsed);
  els.hudRound.textContent = `TANDA ${sim.round}`;
  els.hudRegion.textContent = regionLabel(progress);

  // route
  const pct = `${(progress * 100).toFixed(2)}%`;
  if (els.routeFill.style.width !== pct) {
    els.routeFill.style.width = pct;
    els.routeTrain.style.left = pct;
  }
  const { next } = stationAt(progress);
  const nextText = progress >= 0.95 ? '¡Llegando a Mar del Plata!' : `Próxima: ${next.name}`;
  if (els.hudNext.textContent !== nextText) els.hudNext.textContent = nextText;
  els.routeTicks.querySelectorAll('.route-tick').forEach((tick) => {
    tick.classList.toggle('passed', Number(tick.dataset.p) <= progress + 0.004);
  });

  // hearts
  const hearts = heartEls();
  for (let i = 0; i < hearts.length; i++) {
    const visible = i < sim.maxHearts;
    hearts[i].style.display = visible ? '' : 'none';
    hearts[i].classList.toggle('lost', i >= sim.hearts);
  }
  if (state.prevHearts !== null && state.prevHearts !== sim.hearts) {
    if (sim.hearts < state.prevHearts) {
      const lost = hearts[Math.min(hearts.length - 1, sim.hearts)];
      if (lost) {
        lost.classList.remove('beat');
        void lost.offsetWidth;
        lost.classList.add('beat');
      }
    } else if (sim.hearts > state.prevHearts) {
      const gained = hearts[Math.min(hearts.length - 1, sim.hearts - 1)];
      if (gained) {
        gained.classList.remove('gain');
        void gained.offsetWidth;
        gained.classList.add('gain');
      }
    }
    state.prevHearts = sim.hearts;
  } else if (state.prevHearts === null) {
    state.prevHearts = sim.hearts;
  }

  // score counter
  const target = sim.score;
  if (force || Math.abs(target - state.displayScore) < 0.6) state.displayScore = target;
  else {
    state.displayScore += (target - state.displayScore) * Math.min(1, dt * 11 + 0.05);
    if (Math.abs(target - state.displayScore) < 0.6) state.displayScore = target;
  }
  els.hudScore.textContent = formatScore(Math.round(state.displayScore));

  // combo
  const mult = sim.multiplier;
  els.hudComboX.textContent = `x${mult}`;
  els.hudCombo.classList.toggle('active', sim.combo > 0);
  els.hudCombo.classList.toggle('hot', mult >= 3 && sim.combo > 0);
  els.hudComboBar.style.width = `${clamp(sim.comboTimer / COMBO_TIME, 0, 1) * 100}%`;

  // power chips
  els.chipBird.hidden = sim.stage === 'engine';
  els.chipBird.classList.toggle('active', Boolean(sim.hasBird));
  els.chipBirdText.textContent = sim.hasBird ? 'en mano · E para lanzar' : sim.bird?.active ? '¡cerca! E para atrapar' : 'buscá uno';
  const showKey = sim.stage === 'engine';
  els.chipKey.hidden = !showKey;
  els.chipKey.classList.toggle('active', Boolean(sim.hasKey));
  els.chipKeyText.textContent = sim.hasKey ? 'en mano · buscá el freno' : 'saltá y agarrala';

  // approaching bridge: flash a warning (and beep once) as its advance sign comes into view
  if (sim.stage === 'roof' && sim.status === 'playing') {
    const bs = sim.bridgeState?.();
    const warnOn = Boolean(bs && bs.warning && !sim.player.ducking);
    if (warnOn && !state.bridgeWarned) {
      flashHint('¡Viene un puente! Agachate con S', 1700);
      audio.sfx('bridgeWarn');
    }
    state.bridgeWarned = warnOn;
  } else {
    state.bridgeWarned = false;
  }

  // contextual hint
  let hint = hintForSim(sim);
  if (state.flashHintTimer > 0) {
    state.flashHintTimer -= dt;
    if (state.flashHintTimer > 0) hint = state.flashHint;
  }
  if (hint !== state.lastHint) {
    state.lastHint = hint;
    els.hudHint.textContent = hint;
  }
}

function updatePrompt() {
  const sim = state.sim;
  if (!sim || state.screen !== 'playing' || sim.status !== 'playing') {
    hidePrompt();
    return;
  }
  const p = sim.player;
  let world = null;
  let label = '';
  if (sim.stage === 'interior' && !p.hanging && !sim.hasBird) {
    const strap = nearestStrap(sim);
    const enemyNear = typeof sim._enemyInKickRange === 'function' ? sim._enemyInKickRange() : false;
    if (strap && !enemyNear) {
      world = { x: strap.x, y: STRAP_BAR_Y - 0.15, z: 0.06 };
      label = 'COLGARSE';
    }
  }
  if (!label && sim.bird && sim.bird.active && !sim.hasBird) {
    const dx = Math.abs(sim.bird.x - p.x);
    const dy = Math.abs(sim.bird.y - (p.y + 1.2));
    if (dx <= BIRD_CATCH_REACH + 0.6 && dy <= 2.7) {
      world = { x: sim.bird.x, y: sim.bird.y + 0.55, z: 0.35 };
      label = 'ATRAPAR CHIMANGO';
    }
  }
  if (!label && sim.stage === 'engine' && sim.hasKey && Math.abs(p.x - ENGINE.brakeX) <= 2.6 && p.y <= FLOOR_Y + 1.3) {
    world = { x: ENGINE.brakeX, y: FLOOR_Y + 2.45, z: 0 };
    label = 'FRENAR EL TREN';
  }
  if (!label || !world) {
    hidePrompt();
    return;
  }
  const s = view.project(world.x, world.y, world.z);
  if (!s.visible) {
    hidePrompt();
    return;
  }
  const x = clamp(s.x, 86, view.width - 86);
  const y = clamp(s.y, 98, view.height - 96);
  els.worldPrompt.hidden = false;
  els.worldPrompt.style.left = `${Math.round(x)}px`;
  els.worldPrompt.style.top = `${Math.round(y)}px`;
  const keyEl = els.worldPrompt.querySelector('.keycap');
  const keyLabel = label === 'COLGARSE' ? 'C' : 'E';
  if (keyEl.textContent !== keyLabel) keyEl.textContent = keyLabel;
  const labelEl = els.worldPrompt.querySelector('.prompt-label');
  if (labelEl.textContent !== label) labelEl.textContent = label;
}

function hidePrompt() {
  if (els.worldPrompt) els.worldPrompt.hidden = true;
}

function updateThreat() {
  const sim = state.sim;
  if (!sim || state.screen !== 'playing' || sim.status !== 'playing') {
    hideThreat();
    return;
  }
  const p = sim.player;
  const chaser = sim.enemies.find(
    (e) =>
      e.active &&
      e.state !== 'flying' &&
      (e.kind === 'roofChaser' || e.kind === 'interiorChaser') &&
      e.x > p.x + 6.1 &&
      e.x - p.x < 13.5,
  );
  if (chaser) els.threat.hidden = false;
  else hideThreat();
}
function hideThreat() {
  if (els.threat) els.threat.hidden = true;
}

function clearPopups() {
  els.popups.innerHTML = '';
}

function showBannerForStage(stage, round, initial = false) {
  const data =
    stage === 'roof'
      ? {
          kicker: `SERVICIO ${GAME.service + round - 1}`,
          title: 'TECHOS',
          sub: round === 1 ? 'Cruz\u00e1 los 10 coches, esquiv\u00e1 puentes y Rojos.' : 'M\u00e1s Rojos y m\u00e1s r\u00e1pido: el Roca no perdona.',
        }
      : stage === 'interior'
        ? {
            kicker: 'TRAMO 2 DE 3',
            title: 'INTERIOR',
            sub: 'C en las argollas para colgarte. Cuidado con los espectros rojos.',
          }
        : {
            kicker: 'TRAMO FINAL',
            title: 'LOCOMOTORA',
            sub: 'Esquiv\u00e1 el perno, agarr\u00e1 la llave dorada y tir\u00e1 del freno.',
          };
  els.bannerKicker.textContent = data.kicker;
  els.bannerTitle.textContent = data.title;
  els.bannerSub.textContent = data.sub;
  els.stageBanner.classList.remove('show');
  void els.stageBanner.offsetWidth;
  els.stageBanner.classList.add('show');
  window.clearTimeout(state.bannerTimer);
  state.bannerTimer = window.setTimeout(() => els.stageBanner.classList.remove('show'), 3600);
  void initial;
}

function showToast(text, tone = '', ms = 2400) {
  els.toast.textContent = text;
  els.toast.className = `toast ${tone}`.trim();
  els.toast.hidden = false;
  window.clearTimeout(state.toastTimer);
  state.toastTimer = window.setTimeout(() => {
    els.toast.hidden = true;
  }, ms);
}

function hideToast() {
  window.clearTimeout(state.toastTimer);
  if (els.toast) els.toast.hidden = true;
}

function spawnPopup(x, y, text, cls = '') {
  const el = document.createElement('div');
  el.className = `score-pop ${cls}`.trim();
  el.textContent = text;
  el.style.left = `${Math.round(clamp(x, 36, view.width - 36))}px`;
  el.style.top = `${Math.round(clamp(y, 72, view.height - 48))}px`;
  els.popups.appendChild(el);
  el.addEventListener('animationend', () => el.remove(), { once: true });
  window.setTimeout(() => el.remove(), 1500);
  while (els.popups.childElementCount > 16) els.popups.firstElementChild?.remove();
}

function popupAtWorld(x, y, z, text, cls = '') {
  const s = view.project(x, y, z);
  if (!s.visible) return;
  spawnPopup(s.x, s.y, text, cls);
}

function fxPointAtWorld(x, y, z) {
  const s = view.project(x, y, z);
  return { x: (s.x / view.width) * 480, y: (s.y / view.height) * 270, visible: s.visible };
}

function spawnFxAtWorld(kind, x, y, z, opts = {}) {
  const p = fxPointAtWorld(x, y, z);
  if (!p.visible && kind !== 'confetti') return null;
  return fx.spawn(kind, p.x, p.y, opts);
}

function triggerHurtFlash() {
  if (els.app.classList.contains('reduce-flash')) return;
  els.hurtFlash.classList.remove('flash');
  void els.hurtFlash.offsetWidth;
  els.hurtFlash.classList.add('flash');
}

function flashHint(text, ms = 1600) {
  state.flashHint = text;
  state.flashHintTimer = ms / 1000;
  state.lastHint = '';
  els.hudHint.classList.remove('flash');
  void els.hudHint.offsetWidth;
  els.hudHint.classList.add('flash');
}

// ============================================================================
// simulation events -> feedback
// ============================================================================
function handleSimEvents(events) {
  const sim = state.sim;
  if (import.meta.env.DEV) {
    window.__steEvents = window.__steEvents || [];
    for (const ev of events) window.__steEvents.push({ ...ev, at: +sim.elapsed.toFixed(2), x: ev.x ?? +(sim.player.x.toFixed(2)) });
    if (window.__steEvents.length > 500) window.__steEvents.splice(0, window.__steEvents.length - 500);
  }
  for (const ev of events) {
    view.onSimEvent(ev);
    switch (ev.type) {
      case 'jump':
        audio.sfx('jump');
        break;
      case 'land':
        audio.sfx('land');
        if (ev.hard) view.addTrauma(0.14);
        else view.addTrauma(0.04);
        break;
      case 'kick':
        audio.sfx('kick');
        break;
      case 'enemyHit': {
        const isBird = ev.method === 'bird';
        spawnFxAtWorld(isBird ? 'hit' : 'crit', ev.x, ev.y, 0.3, { seed: (sim.elapsed * 37) & 0xff, flip: ev.method === 'kick' && ev.x > sim.player.x });
        popupAtWorld(ev.x, ev.y + 0.8, 0.3, `+${ev.points}`, ev.multiplier >= 3 ? 'big' : '');
        audio.sfx(isBird ? 'birdHit' : 'enemyHit', { method: ev.method, combo: ev.combo });
        view.addTrauma(ev.method === 'stomp' ? 0.38 : 0.28);
        state.hitStop = Math.max(state.hitStop, isBird ? 0.035 : 0.055);
        break;
      }
      case 'stomp':
        // handled by enemyHit; just a tiny dust kick
        view.addTrauma(0.08);
        break;
      case 'pickup': {
        spawnFxAtWorld('collect', ev.x, ev.y, 0.25, { pickupKind: ev.kind, seed: (sim.elapsed * 53) & 0xff });
        if (ev.kind === 'mate') {
          popupAtWorld(ev.x, ev.y + 0.6, 0.25, ev.healed ? `+${ev.points} ♥` : `+${ev.points}`, 'celeste');
          audio.sfx('pickup', { kind: 'mate', combo: ev.combo });
        } else {
          popupAtWorld(ev.x, ev.y + 0.6, 0.25, `+${ev.points}`, ev.multiplier >= 3 ? 'big' : '');
          audio.sfx('pickup', { kind: 'choripan', combo: ev.combo });
        }
        view.addTrauma(0.05);
        break;
      }
      case 'keyCollected':
        spawnFxAtWorld('collect', ev.x, ev.y, 0.3, { pickupKind: 'key', seed: 17 });
        popupAtWorld(ev.x, ev.y + 0.8, 0.3, '¡LLAVE! +300', 'big');
        audio.sfx('key');
        view.addTrauma(0.16);
        break;
      case 'birdCatch':
        popupAtWorld(ev.x, ev.y + 1.4, 0.3, '¡CHIMANGO!', 'celeste big');
        audio.sfx('birdCatch');
        view.addTrauma(0.08);
        break;
      case 'birdRelease':
        audio.sfx('birdRelease');
        break;
      case 'birdDouble':
        popupAtWorld(ev.x, ev.y + 0.8, 0.3, '¡CHIMANGO DOBLE!', 'celeste big');
        audio.sfx('medal');
        break;
      case 'enemyWindup':
        audio.sfx('windup');
        break;
      case 'throw':
        audio.sfx('throw', { pan: clamp((ev.x - sim.player.x) / 12, -0.7, 0.7) });
        break;
      case 'strapGrab':
        audio.sfx('strapGrab');
        break;
      case 'strapRelease':
        audio.sfx('strapRelease');
        break;
      case 'playerHit': {
        if (ev.source === 'fall') audio.sfx('fall');
        else if (ev.source === 'ghost') audio.sfx('ghost');
        else audio.sfx('playerHit');
        triggerHurtFlash();
        view.addTrauma(ev.source === 'fall' ? 0.55 : 0.7);
        state.hitStop = Math.max(state.hitStop, 0.085);
        break;
      }
      case 'respawn':
        audio.sfx('respawn');
        break;
      case 'needKey':
        audio.sfx('needKey');
        popupAtWorld(ev.x, ev.y + 2.2, 0.2, '¡FALTA LA LLAVE!', 'red big');
        flashHint('Falta la llave dorada: saltá y agarrala antes de frenar', 2200);
        break;
      case 'ghostTouch':
        break;
      case 'checkpoint':
        break;
      case 'transition':
        fx.transition((sim.round * 17 + (ev.to === 'interior' ? 3 : 9)) >>> 0);
        view.addTrauma(0.1);
        hidePrompt();
        break;
      case 'stageEntered':
        state.lastStage = ev.stage;
        // 'roof' is also emitted when a new service begins: map each stage to its own playlist.
        audio.setMode(ev.stage, { energy: 1 + 0.04 * (sim.round - 1) });
        showBannerForStage(ev.stage, sim.round, false);
        hidePrompt();
        break;
      case 'win':
        audio.sfx('brake');
        audio.sfx('horn', { dur: 1.15 });
        view.addTrauma(0.5);
        state.hitStop = Math.max(state.hitStop, 0.09);
        state.victoryTimer = 1.75;
        hidePrompt();
        hideThreat();
        break;
      case 'gameover':
        audio.sfx('gameover');
        audio.setMode('gameover', { energy: 1 });
        view.addTrauma(0.35);
        state.gameoverTimer = 1.2;
        hidePrompt();
        hideThreat();
        break;
      default:
        break;
    }
  }
  // combo milestone celebration
  if (sim.combo === 0) {
    state.lastMultiplier = 1;
  } else if (sim.multiplier > state.lastMultiplier) {
    state.lastMultiplier = sim.multiplier;
    if (sim.multiplier >= 2) {
      audio.sfx('combo', { count: sim.multiplier });
      if (sim.multiplier >= 5) {
        // the big pixel-art combo card is reserved for the max x5 milestone
        fx.spawn('combo', { count: 5, label: 'COMBO' });
      } else {
        els.hudCombo.classList.remove('pop');
        void els.hudCombo.offsetWidth;
        els.hudCombo.classList.add('pop');
      }
    }
  } else if (sim.multiplier < state.lastMultiplier) {
    state.lastMultiplier = sim.multiplier;
  }
}

// ============================================================================
// frame loop
// ============================================================================
function loop() {
  if (!view) return;
  timer.update();
  const dt = Math.min(Math.max(timer.getDelta(), 0), 0.1);
  state.fpsSmooth = 1 / Math.max(dt, 0.001);

  if (state.screen === 'menu' || state.screen === 'loading') {
    view.syncAttract(dt);
  } else if (state.sim) {
    if (state.screen === 'playing') {
      if (state.hitStop > 0) {
        state.hitStop = Math.max(0, state.hitStop - dt);
      } else if (state.sim.status === 'playing' || state.sim.status === 'transition') {
        state.accumulator = Math.min(state.accumulator + dt, 0.12);
        const actions = input.poll();
        let steps = 0;
        while (state.accumulator >= FIXED_DT && steps < 6) {
          state.sim.step(FIXED_DT, actions);
          state.accumulator -= FIXED_DT;
          steps += 1;
        }
        const events = state.sim.takeEvents();
        if (events.length) handleSimEvents(events);
      } else {
        // status is won/gameover: drain any remaining events (normally already handled)
        const events = state.sim.takeEvents();
        if (events.length) handleSimEvents(events);
      }
      view.sync(state.sim, dt);
      updateHud(dt);
      updatePrompt();
      updateThreat();
      updatePendingOverlay(dt);
    } else if (state.screen === 'paused' || state.screen === 'victory' || state.screen === 'gameover') {
      view.sync(state.sim, dt);
    }
  }

  fx.update(dt);
  view.render();
}

function updatePendingOverlay(dt) {
  const sim = state.sim;
  if (!sim) return;
  if (sim.status === 'won' && state.screen === 'playing') {
    state.victoryTimer -= dt;
    if (state.victoryTimer <= 0) showVictory();
  } else if (sim.status === 'gameover' && state.screen === 'playing') {
    state.gameoverTimer -= dt;
    if (state.gameoverTimer <= 0) showGameOver();
  }
}

// ============================================================================
// keyboard shortcuts
// ============================================================================
function onKeyDown(e) {
  if (e.code === 'Escape') {
    if (state.modal) {
      e.preventDefault();
      closeModal();
      return;
    }
    if (state.screen === 'playing') {
      e.preventDefault();
      pauseGame(false);
      return;
    }
    if (state.screen === 'paused') {
      e.preventDefault();
      resumeGame();
      return;
    }
    return;
  }
  if (e.code === 'KeyP' && !state.modal) {
    if (state.screen === 'playing') {
      e.preventDefault();
      pauseGame(false);
      return;
    }
    if (state.screen === 'paused') {
      e.preventDefault();
      resumeGame();
      return;
    }
  }
  if (state.modal) return;
  if (e.code === 'KeyF' && !e.repeat) {
    if (fullscreenSupported()) {
      e.preventDefault();
      setFullscreen(!isFullscreen());
    }
    return;
  }
  if (state.screen === 'playing' && GAME_KEYS.has(e.code)) {
    e.preventDefault();
  }
}

// ============================================================================
// dev-only QA helper: jump straight to a stage for visual review (never used by tests to fake a playthrough)
// ============================================================================
function debugGoStage(stage) {
  if (!import.meta.env.DEV) return;
  audio.unlock();
  const sim = new GameSim({ difficulty: state.difficulty, seed: 20260305, round: 1 });
  if (stage !== 'roof') {
    sim.beginStage(stage);
    if (stage === 'interior') {
      sim.player.x = -9.2;
      sim.player.y = FLOOR_Y;
      sim.spawns = sim.spawns.filter((s) => s.triggerX < sim.player.x - 2);
      sim.birdEvents = [];
    } else {
      sim.player.x = -13.4;
      sim.player.y = FLOOR_Y;
    }
  }
  state.sim = sim;
  resetRunUiState();
  hideAllScreens();
  showHud(true);
  state.screen = 'playing';
  els.app.dataset.screen = 'playing';
  fx.clear();
  hidePrompt();
  clearPopups();
  view.sync(sim, 0.016);
  audio.setMusicPaused(false);
  audio.setMode(stage === 'roof' ? 'roof' : stage, { energy: 1 });
  updateHud(0.016, true);
  showBannerForStage(stage, sim.round, true);
}

document.addEventListener('DOMContentLoaded', init, { once: true });
if (document.readyState !== 'loading') {
  // in case the module loads after DOMContentLoaded
  queueMicrotask(() => {
    if (!save) init();
  });
}

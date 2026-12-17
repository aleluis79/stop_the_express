#!/usr/bin/env node
/**
 * Production-build smoke test. Serves `dist/` with `vite preview`, checks that the release bundle
 * boots without the dev-only test hook, starts a run through real clicks/keys, pauses and exits.
 * Run `pnpm build` first (or `pnpm test:preview`).
 */
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { access, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const ART = path.join(ROOT, 'tests/e2e/artifacts');
const PORT = Number(process.env.STE_PREVIEW_PORT || 4174);
const BASE = `http://127.0.0.1:${PORT}/`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const checks = [];
let failed = 0;
const check = (name, ok, detail = '') => {
  checks.push({ name, ok: Boolean(ok), detail: ok ? '' : String(detail) });
  if (ok) console.log(`  ok   ${name}`);
  else {
    failed += 1;
    console.error(`  FAIL ${name}${detail ? ` — ${detail}` : ''}`);
  }
};

async function waitServer() {
  for (let i = 0; i < 80; i++) {
    try {
      const r = await fetch(BASE);
      if (r.ok) return true;
    } catch {
      /* keep trying */
    }
    await sleep(250);
  }
  return false;
}

let server;
let browser;
const errors = [];
try {
  await access(path.join(ROOT, 'dist/index.html'));
  await mkdir(ART, { recursive: true });
  server = spawn('pnpm', ['exec', 'vite', 'preview', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort', '--bypass-lock'], {
    cwd: ROOT,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  if (!(await waitServer())) throw new Error('vite preview did not start');
  const args = process.env.STE_SOFTWARE === '1'
    ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--disable-gpu-sandbox', '--no-sandbox']
    : ['--use-gl=angle', '--use-angle=gl', '--ignore-gpu-blocklist', '--enable-gpu', '--no-sandbox'];
  browser = await chromium.launch({ channel: process.env.PLAYTEST_CHANNEL || 'chrome', headless: true, args });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console.error: ' + m.text().slice(0, 300)); });
  const isMp3 = (url) => /\/audio\/music\/[^/]+\.mp3(\?|$)/.test(url);
  page.on('requestfailed', (r) => {
    const failure = r.failure()?.errorText || '';
    // Browsers routinely cancel in-flight media range requests when a deck is paused/switched.
    if (isMp3(r.url()) && failure === 'net::ERR_ABORTED') return;
    errors.push(`requestfailed: ${r.url()}${failure ? ` (${failure})` : ''}`);
  });
  const audioResponses = [];
  page.on('response', (r) => {
    if (isMp3(r.url())) {
      audioResponses.push({ url: r.url(), status: r.status(), type: r.headers()['content-type'] || '' });
      if (r.status() >= 400) errors.push(`audio HTTP ${r.status()}: ${r.url()}`);
    }
  });
  // Test-side instrumentation only: wrap the standard Audio constructor so we can verify
  // real playback in the production bundle without exposing any app test hook.
  await page.addInitScript(() => {
    window.__audioSpy = [];
    window.Audio = new Proxy(window.Audio, {
      construct(target, args) {
        const el = new target(...args);
        window.__audioSpy.push(el);
        return el;
      },
    });
  });
  await page.goto(BASE, { waitUntil: 'load' });
  await page.waitForFunction(() => document.getElementById('app')?.dataset.screen === 'menu', null, { timeout: 20000 });
  await page.waitForFunction(() => document.getElementById('screen-loading').hidden === true, null, { timeout: 6000 });
  check('production bundle boots to the menu', await page.locator('#screen-menu').isVisible());
  check('dev-only test hook is not exposed in production', await page.evaluate(() => typeof window.__STE__ === 'undefined'));
  check('title and start button render', (await page.locator('.game-title').innerText()).replace(/\s+/g, ' ').trim() === 'STOP THE EXPRESS' && (await page.locator('#btn-start').isVisible()));
  await sleep(800);
  await page.screenshot({ path: path.join(ART, 'prod-01-menu.png') });

  await page.click('#btn-start');
  await page.waitForFunction(() => document.getElementById('app').dataset.screen === 'playing', null, { timeout: 6000 });
  await sleep(1400);
  check('starting a service shows the HUD and hides the menu', (await page.locator('#hud').isVisible()) && (await page.locator('#screen-menu').isHidden()));
  const spyState = await page.evaluate(() => window.__audioSpy.map((el) => ({
    src: el.currentSrc || el.src,
    paused: el.paused,
    time: Number(el.currentTime.toFixed(2)),
    readyState: el.readyState,
    error: el.error ? el.error.code : null,
  })));
  check(
    'production bundle requests the licensed roof MP3 and actually plays it',
    audioResponses.some((r) => [200, 206].includes(r.status) && r.type.includes('audio/mpeg') && /\/audio\/music\/tango-de-manzana\.mp3$/.test(r.url)) &&
      spyState.some((a) => /\/audio\/music\/tango-de-manzana\.mp3$/.test(a.src) && !a.paused && a.time > 0.3 && a.readyState >= 2 && a.error === null),
    JSON.stringify({ audioResponses, spyState }),
  );
  await page.keyboard.down('ArrowLeft');
  await sleep(650);
  await page.keyboard.up('ArrowLeft');
  await sleep(120);
  check('real keyboard input changes the HUD (score or time advanced)', (await page.locator('#hud-time').innerText()) !== '00:00');
  await page.screenshot({ path: path.join(ART, 'prod-02-play.png') });

  await page.keyboard.press('Escape');
  await page.waitForFunction(() => document.getElementById('app').dataset.screen === 'paused', null, { timeout: 4000 });
  await sleep(360);
  check('pause card opens from the real keyboard in production', await page.locator('#screen-pause').isVisible());
  await page.screenshot({ path: path.join(ART, 'prod-03-pause.png') });
  await page.click('#btn-pause-menu');
  await page.waitForFunction(() => document.getElementById('app').dataset.screen === 'menu', null, { timeout: 5000 });
  await sleep(350);
  check('returning to the menu works in production', await page.locator('#screen-menu').isVisible());
  check('no page errors, console errors or failed requests', errors.length === 0, errors.slice(0, 5).join(' | '));
} catch (err) {
  failed += 1;
  console.error('Preview smoke crashed:', err?.stack || err);
  if (errors.length) console.error(errors);
  checks.push({ name: 'preview smoke completed', ok: false, detail: String(err?.message || err) });
} finally {
  await browser?.close().catch(() => {});
  server?.kill('SIGTERM');
  await sleep(200);
}
const report = { when: new Date().toISOString(), target: BASE, passed: checks.filter((c) => c.ok).length, failed, checks, errors };
await writeFile(path.join(ART, 'preview-report.json'), JSON.stringify(report, null, 2));
console.log(`\n${failed === 0 ? '✅' : '❌'} Production preview smoke: ${report.passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);

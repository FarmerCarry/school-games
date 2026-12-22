#!/usr/bin/env node
/*
 * Browser regression tests for build caching, offline loading, updates, scope isolation,
 * migration from shared legacy caches, and the emergency switch.
 *
 *   node tools/test-offline.mjs
 *   node tools/test-offline.mjs --scopes-only  # focus on migration and isolation
 *
 * Builds and changes only a disposable copy under the OS temporary directory. The
 * checkout and any existing _site/ build remain untouched, even when a check fails.
 */
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { launchChromium } from './browser.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WORK = fs.mkdtempSync(path.join(os.tmpdir(), 'school-games-offline-'));
const SOURCE = path.join(WORK, 'source');
const BASE = '/school-games/';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const mounts = new Map();
const hits = [];
let stalePath = null;
// A cache between the PCs and the site that still hands out an old sw.js at its plain address.
let staleWorker = null;
let browser;
const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://localhost');
  hits.push(u.pathname + u.search);
  // A page outside every worker's scope can inspect registrations during forced
  // navigation by the kill switch without losing its JavaScript execution context.
  if (u.pathname === '/inspect/') {
    res.writeHead(200, { 'content-type': 'text/html' });
    res.end('<!doctype html><title>Offline test inspector</title>');
    return;
  }
  const base = [...mounts.keys()].sort((a, b) => b.length - a.length).find(p => u.pathname.startsWith(p));
  if (!base) { res.writeHead(404); res.end(); return; }
  let rel = decodeURIComponent(u.pathname.slice(base.length)) || 'index.html';
  if (rel.endsWith('/')) rel += 'index.html';
  const root = mounts.get(base);
  const fp = path.resolve(root, rel);
  if (!fp.startsWith(root + path.sep)) { res.writeHead(403); res.end(); return; }
  if (staleWorker && u.pathname === base + 'sw.js' && !u.search) {
    res.writeHead(200, { 'content-type': 'text/javascript', 'cache-control': 'no-store' });
    res.end(staleWorker);
    return;
  }
  if (u.pathname === stalePath) {
    res.writeHead(200, { 'content-type': MIME[path.extname(fp)] || 'text/plain' });
    res.end('old content from a stale server');
    return;
  }
  fs.readFile(fp, (err, data) => {
    if (err) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'content-type': MIME[path.extname(fp)] || 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(data);
  });
});

function check(condition, message) {
  assert.ok(condition, message);
  console.log('✓ ' + message);
}
function build(name, ...args) {
  execFileSync(process.execPath, [path.join(SOURCE, 'tools/build.mjs'), ...args], { cwd: SOURCE, encoding: 'utf8' });
  const dir = path.join(WORK, name);
  fs.cpSync(path.join(SOURCE, '_site'), dir, { recursive: true });
  const sw = fs.readFileSync(path.join(dir, 'sw.js'), 'utf8');
  const version = sw.match(/VERSION = "([0-9a-f]+)"/)?.[1];
  const files = JSON.parse(sw.match(/(?:FILES|OWN_FILES) = (\{.*\}|\[.*\]);/)[1]);
  return { dir, version, files, count: Object.keys(files).length };
}
const cachePrefix = scope => 'sg-v2-' + encodeURIComponent(scope) + '|';
const cacheName = scope => cachePrefix(scope) + 'store';
const cacheKey = (scope, file, hash) => new URL(file, scope).href + '?sg=' + hash;
async function state(inspector, scope, countNames = []) {
  return inspector.evaluate(async ({ scope, countNames }) => {
    const reg = await navigator.serviceWorker.getRegistration(scope);
    const names = (await caches.keys()).filter(name => name.startsWith('sg-'));
    const counts = {};
    const keys = {};
    // Opening a deleted cache recreates it. Cleanup observers must only list
    // names; count entries only in the specific caches expected to remain live.
    for (const name of countNames) {
      if (names.includes(name)) {
        const list = (await (await caches.open(name)).keys()).map(req => req.url);
        counts[name] = list.length;
        keys[name] = list;
      }
    }
    return { active: reg?.scope === scope && !!reg.active, caches: names, counts, keys };
  }, { scope, countNames });
}
async function waitFor(predicate, message, timeout = 30000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    if (await predicate()) return;
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error('Timed out: ' + message);
}
async function installed(inspector, scope, build) {
  const name = cacheName(scope);
  const expected = Object.entries(build.files).map(([file, hash]) => cacheKey(scope, file, hash)).sort();
  await waitFor(async () => {
    const s = await state(inspector, scope, [name]);
    if (!s.active || s.counts[name] !== build.count) return false;
    const actual = [...(s.keys[name] || [])].sort();
    return actual.length === expected.length && actual.every((url, i) => url === expected[i]);
  }, 'install ' + scope);
}
async function update(inspector, scope) {
  // Observe the worker's terminal install state from the stable inspector so an
  // idle application tab auto-reloading into the new version never destroys this context.
  return inspector.evaluate(async scope => {
    const registration = await navigator.serviceWorker.getRegistration(scope);
    let worker = registration.installing;
    const found = () => { worker = registration.installing; };
    registration.addEventListener('updatefound', found);
    try { await registration.update(); worker ||= registration.installing; }
    finally { registration.removeEventListener('updatefound', found); }
    if (!worker) return registration.active?.state;
    return new Promise(resolve => {
      const changed = () => {
        if (['activated', 'redundant'].includes(worker.state)) resolve(worker.state);
      };
      worker.addEventListener('statechange', changed);
      changed();
    });
  }, scope);
}
async function offlineReload(context, pages) {
  await context.setOffline(true);
  try {
    for (const page of pages) {
      await page.reload({ waitUntil: 'load' });
      assert.ok(await page.locator('#app .tile img').count() > 20, 'offline portal tiles');
    }
  } finally { await context.setOffline(false); }
}
async function openOfflineGame(page, slug) {
  const url = new URL('games/' + slug + '/index.html', page.url()).href;
  const [frame, response] = await Promise.all([
    page.waitForEvent('framenavigated', { predicate: frame => frame.parentFrame() === page.mainFrame() && frame.url() === url }),
    page.waitForResponse(response => response.url() === url && response.request().resourceType() === 'document'),
    page.evaluate(slug => { location.hash = '#/play/' + slug; }, slug)
  ]);
  assert.equal(response.status(), 200, slug + ' returns a successful document response');
  assert.ok(response.fromServiceWorker(), slug + ' document comes from the offline worker');
  await frame.waitForLoadState('load');
  assert.ok(await frame.locator('canvas, .sg-overlay, button').count() > 0, slug + ' initializes its game document');
  if (slug === 'tic-tac-toe') {
    await frame.waitForFunction(() => window.__game?.mode === 'title', undefined, { polling: 50 });
    await frame.evaluate(() => document.getElementById('duo').click());
    await page.keyboard.press('Digit1');
    await page.keyboard.press('Digit2');
    assert.deepEqual(await frame.evaluate(() => __game.state.board.slice(0, 2)), [1, 2], '3D board takes both turns offline');
    await frame.evaluate(() => {
      document.getElementById('btnPause').click();
      document.getElementById('home').click();
      document.querySelector('.original').click();
    });
    await frame.waitForURL('**/classic.html');
    await frame.locator('#localButton').click();
    await frame.locator('#gameBoard [data-move="0"]').click();
    await frame.locator('#gameBoard [data-move="1"]').click();
    assert.equal(await frame.locator('#gameBoard').getAttribute('data-moves'), '2', slug + ' takes both local turns from cache');
    assert.equal(await frame.locator('#boardApp').getAttribute('data-mode'), 'local', slug + ' shared-PC play works entirely from cache');
    await frame.locator('#leaveMatch').click();
    await frame.locator('#pcButton').click();
    await frame.locator('#gameBoard [data-move="3"]').click();
    // This suite deliberately disables iframe animation frames; the board's AI
    // uses a timer, so observe it with timer polling rather than Playwright's RAF.
    await frame.waitForFunction(() => document.getElementById('gameBoard').dataset.moves === '2', undefined, { polling: 50 });
    assert.equal(await frame.locator('#boardApp').getAttribute('data-mode'), 'computer', slug + ' computer opponent plays entirely from cache');
  }
}
async function kill(inspector, page, scope, killBuild) {
  const base = new URL(scope).pathname;
  mounts.set(base, killBuild.dir);
  const navigated = page.waitForEvent('framenavigated', { predicate: frame => frame === page.mainFrame() && !frame.url().includes('#') });
  navigated.catch(() => {});
  // Updating from the stable inspector avoids the kill switch's forced navigation
  // interrupting the evaluate call on a controlled application page.
  await inspector.evaluate(async scope => {
    const registration = await navigator.serviceWorker.getRegistration(scope);
    await registration.update();
  }, scope);
  await waitFor(async () => {
    const s = await state(inspector, scope);
    return !s.active && !s.caches.some(name => name.startsWith(cachePrefix(scope)));
  }, 'kill switch ' + scope);
  await navigated;
  await page.waitForLoadState('load');
}

try {
  for (const dir of ['games', 'js', 'css', 'shared', 'lib', 'icons', 'tools/lib']) {
    fs.cpSync(path.join(REPO, dir), path.join(SOURCE, dir), { recursive: true });
  }
  for (const file of ['index.html', 'manifest.webmanifest', 'favicon.svg', 'tools/build.mjs']) {
    fs.copyFileSync(path.join(REPO, file), path.join(SOURCE, file));
  }
  fs.symlinkSync(path.join(REPO, 'node_modules'), path.join(SOURCE, 'node_modules'), process.platform === 'win32' ? 'junction' : 'dir');
  const v1 = build('v1');
  const repeat = build('v1-repeat');
  check(v1.version === repeat.version && fs.readFileSync(path.join(v1.dir, 'index.html')).equals(fs.readFileSync(path.join(repeat.dir, 'index.html'))) && fs.readFileSync(path.join(v1.dir, 'sw.js')).equals(fs.readFileSync(path.join(repeat.dir, 'sw.js'))), 'unchanged builds have identical page metadata and verified worker bytes');
  const gameFile = path.join(SOURCE, 'games/merge-2048/index.html');
  const original = fs.readFileSync(gameFile, 'utf8');
  fs.writeFileSync(gameFile, original.replace('</body>', '<!-- offline update regression -->\n</body>'));
  const v2 = build('v2');
  fs.writeFileSync(gameFile, original.replace('</body>', '<!-- stale update regression -->\n</body>'));
  const v3 = build('v3');
  const portalFile = path.join(SOURCE, 'index.html');
  fs.writeFileSync(portalFile, fs.readFileSync(portalFile, 'utf8').replace('</body>', '<!-- portal update after cache loss -->\n</body>'));
  const v4 = build('v4');
  const killBuild = build('kill', '--kill-sw');
  // Git can check source text out as CRLF on Windows; generated bytes stay LF.
  assert.equal(fs.readFileSync(path.join(REPO, 'sw.js'), 'utf8').replace(/\r\n/g, '\n'), fs.readFileSync(path.join(killBuild.dir, 'sw.js'), 'utf8').replace(/\r\n/g, '\n'), 'root kill switch matches its generator');

  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  browser = await launchChromium({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await context.addInitScript(() => {
    if (window === window.top) return;
    // This suite checks offline resources and script initialization. Continuous 3D
    // rendering is covered by the game smoke tests and can starve iframe load events
    // when several SwiftShader browser suites share a CPU. Defer game animation
    // frames while keeping normal scripts, resource loads, timers, and portal behavior.
    let nextFrame = 0;
    window.requestAnimationFrame = () => ++nextFrame;
    window.cancelAnimationFrame = () => {};
  });
  const inspector = await context.newPage();
  await inspector.goto(origin + '/inspect/');
  // Reproduce a worker deleting a cache between the observer's names snapshot
  // and its next operation. Reading lifecycle state must not recreate that cache.
  const observerScope = origin + '/inspect/';
  const observerCache = cachePrefix(observerScope) + 'observer-regression';
  await inspector.evaluate(async name => {
    const cache = await caches.open(name);
    await cache.put('/inspect/asset', new Response('fixture'));
    const originalKeys = caches.keys.bind(caches);
    caches.keys = async () => {
      const names = await originalKeys();
      await caches.delete(name);
      caches.keys = originalKeys;
      return names;
    };
  }, observerCache);
  await state(inspector, observerScope);
  check(!(await state(inspector, observerScope)).caches.includes(observerCache), 'cleanup observation never recreates a deleted cache');
  if (!process.argv.includes('--scopes-only')) {
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    mounts.set(BASE, v1.dir);
    await page.goto(origin + BASE, { waitUntil: 'load' });
    await installed(inspector, origin + BASE, v1);
    check(true, `first visit stores all ${v1.count} files`);
    check(fs.existsSync(path.join(v1.dir, 'school-games-offline.zip')) && !Object.hasOwn(v1.files, 'school-games-offline.zip') &&
      !hits.some(hit => hit.includes('school-games-offline.zip')), 'the offline cache never downloads the offline ZIP');
    await page.waitForFunction(() => document.getElementById('offlineStatus')?.dataset.state === 'ready');
    check(true, 'portal announces readiness only after verifying the complete cache');
    check(await page.evaluate(version => window.SG_OFFLINE_VERSION === version && !document.getElementById('offlineUpdate'), v1.version), 'genuine first install has matching page/worker identity and no manual update banner');
    await page.evaluate(() => { window.unchangedSentinel = 'same-doc'; window.dispatchEvent(new Event('focus')); });
    await page.waitForFunction(() => document.getElementById('offlineStatus').dataset.state === 'ready' && !document.getElementById('offlineRetry').disabled);
    check(await page.evaluate(() => window.unchangedSentinel === 'same-doc'), 'unchanged verified worker does not reload');
    // A registered worker is insufficient: an evicted file invalidates the UI
    // readiness claim even while the current portal remains open and usable.
    await context.setOffline(true);
    await inspector.evaluate(async ({ name, url }) => {
      await (await caches.open(name)).delete(url);
    }, { name: cacheName(origin + BASE), url: cacheKey(origin + BASE, 'games/merge-2048/index.html', v1.files['games/merge-2048/index.html']) });
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await page.waitForFunction(() => document.getElementById('offlineStatus')?.dataset.state === 'unavailable');
    assert.equal(await page.locator('#offlineRetry').isVisible(), true, 'incomplete cache offers a retry');
    await context.setOffline(false);
    await page.waitForFunction(() => document.getElementById('offlineStatus')?.dataset.state === 'ready');
    check(true, 'cache eviction removes readiness and reconnect repairs it');
    await offlineReload(context, [page]);
    await context.setOffline(true);
    for (const slug of ['rail-rush', 'merge-2048', 'road-hopper', 'block-world', 'skybound-golf', 'tic-tac-toe']) {
      await openOfflineGame(page, slug);
      check(true, 'offline game loads: ' + slug);
    }
    await page.evaluate(() => { location.hash = '#/'; });
    await context.setOffline(false);

    // Clearing CacheStorage alone does not unregister a worker or cause an
    // unchanged sw.js to install again. An online visit must repair every file.
    await inspector.evaluate(name => caches.delete(name), cacheName(origin + BASE));
    check((await state(inspector, origin + BASE)).active, 'cache loss leaves the existing worker registered');
    await page.reload({ waitUntil: 'load' });
    await installed(inspector, origin + BASE, v1);
    await offlineReload(context, [page]);
    await context.setOffline(true);
    await openOfflineGame(page, 'word-garden');
    await page.evaluate(() => { location.hash = '#/'; });
    await context.setOffline(false);
    check(true, 'online cache repair restores the portal and an unvisited game for offline use');

    // A surviving worker must not serve or cache bytes from another version
    // when a missing resource is fetched from a stale or newly deployed server.
    const missingGame = origin + BASE + 'games/merge-2048/index.html';
    const missingKey = cacheKey(origin + BASE, 'games/merge-2048/index.html', v1.files['games/merge-2048/index.html']);
    await inspector.evaluate(async ({ name, url }) => {
      await (await caches.open(name)).delete(url);
    }, { name: cacheName(origin + BASE), url: missingKey });
    stalePath = BASE + 'games/merge-2048/index.html';
    const servedStale = await page.evaluate(async url => {
      try { await fetch(url); return true; } catch { return false; }
    }, missingGame);
    check(!servedStale, 'cache repair rejects stale network bytes instead of serving a mixed version');
    const cachedStale = await inspector.evaluate(async ({ name, url }) => {
      return !!(await (await caches.open(name)).match(url));
    }, { name: cacheName(origin + BASE), url: missingKey });
    check(!cachedStale, 'rejected repair bytes never enter the active cache');
    stalePath = null;
    check(await page.evaluate(async url => (await fetch(url)).ok, missingGame), 'a failed cache repair can retry with verified server bytes');
    await installed(inspector, origin + BASE, v1);

    const otherTab = await context.newPage();
    await otherTab.goto(origin + BASE);
    await otherTab.evaluate(() => { window.updateTabSentinel = 'idle-home-tab'; });
    await openOfflineGame(page, 'tic-tac-toe');
    const liveGame = page.frames().find(frame => frame.url().includes('/games/tic-tac-toe/'));
    await liveGame.evaluate(() => { window.updateGameSentinel = 'same-game'; });
    await page.evaluate(() => { window.updateTabSentinel = 'playing-tab'; });
    mounts.set(BASE, v2.dir);
    hits.length = 0;
    await update(inspector, origin + BASE);
    await installed(inspector, origin + BASE, v2);
    const downloads = hits.filter(url => url.includes('?sg='));
    check(downloads.length === 2 && downloads.some(url => url.startsWith(BASE + 'games/merge-2048/index.html?')) && downloads.some(url => url.startsWith(BASE + 'index.html?')), 'update downloads only the changed game and portal build identity');
    const afterV2 = await state(inspector, origin + BASE, [cacheName(origin + BASE)]);
    const v2Keys = new Set(afterV2.keys[cacheName(origin + BASE)] || []);
    check(
      afterV2.caches.filter(n => n.startsWith(cachePrefix(origin + BASE))).length === 1 &&
      !v2Keys.has(cacheKey(origin + BASE, 'games/merge-2048/index.html', v1.files['games/merge-2048/index.html'])) &&
      !v2Keys.has(cacheKey(origin + BASE, 'index.html', v1.files['index.html'])) &&
      v2Keys.has(cacheKey(origin + BASE, 'games/merge-2048/index.html', v2.files['games/merge-2048/index.html'])) &&
      v2Keys.has(cacheKey(origin + BASE, 'index.html', v2.files['index.html'])),
      'update prunes obsolete v1 keys from the single scoped store and retains v2 keys'
    );
    await otherTab.waitForFunction(version => window.SG_OFFLINE_VERSION === version && document.getElementById('offlineStatus')?.dataset.state === 'ready', v2.version);
    check(await otherTab.evaluate(() => !window.updateTabSentinel), 'idle home tab reloads automatically into the verified upgrade');
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    check(await page.evaluate(version => window.SG_OFFLINE_VERSION === version && window.updateTabSentinel === 'playing-tab', v1.version) &&
      await liveGame.evaluate(() => window.updateGameSentinel === 'same-game' && document.getElementById('gameBoard').dataset.moves === '2'),
      'completed worker upgrade preserves the active game without reloading mid-session');
    await context.setOffline(true);
    try {
      await Promise.all([page.waitForEvent('load'), page.locator('#backGames').click()]);
      await page.waitForFunction(() => document.getElementById('offlineStatus')?.dataset.state === 'ready');
      check(await page.evaluate(version => window.SG_OFFLINE_VERSION === version && !window.updateTabSentinel, v2.version), 'leaving the game automatically reloads into the verified upgrade even while offline');
    } finally { await context.setOffline(false); }
    await otherTab.close();

    mounts.set(BASE, v3.dir);
    stalePath = BASE + 'games/merge-2048/index.html';
    check(await update(inspector, origin + BASE) === 'redundant', 'stale server bytes cause the new worker to fail installation');
    const afterStale = await state(inspector, origin + BASE, [cacheName(origin + BASE)]);
    const afterStaleKeys = [...(afterStale.keys[cacheName(origin + BASE)] || [])].sort();
    const expectedV2Keys = Object.entries(v2.files).map(([file, h]) => cacheKey(origin + BASE, file, h)).sort();
    check(
      afterStaleKeys.length === expectedV2Keys.length &&
      afterStaleKeys.every((url, i) => url === expectedV2Keys[i]) &&
      !afterStaleKeys.includes(cacheKey(origin + BASE, 'index.html', v3.files['index.html'])) &&
      !afterStaleKeys.includes(cacheKey(origin + BASE, 'games/merge-2048/index.html', v3.files['games/merge-2048/index.html'])),
      'failed update rolls back its partial keys and retains the previous complete version'
    );
    await page.evaluate(() => { window.failedUpgradeSentinel = 'same-doc'; window.dispatchEvent(new Event('focus')); });
    await page.waitForFunction(() => document.getElementById('offlineStatus').dataset.state === 'ready' && !document.getElementById('offlineRetry').disabled);
    check(await page.evaluate(version => window.SG_OFFLINE_VERSION === version && window.failedUpgradeSentinel === 'same-doc', v2.version), 'failed upgrade never reloads into the incomplete version');
    stalePath = null;

    // A cache on the way keeps serving the old sw.js. The portal asks the site's own
    // version.json (through its worker), finds v3, and fetches the worker at a new address.
    // An open game is never reloaded: the «new version» button waits for the round to end.
    // Reload and start the game while offline with staleWorker in place, then reconnect:
    // coming online looks at the site at once while the round is open, and must not find
    // the new worker at the plain address.
    staleWorker = fs.readFileSync(path.join(v2.dir, 'sw.js'));
    await context.setOffline(true);
    let roundFrame;
    try {
      await page.reload({ waitUntil: 'load' });
      assert.ok(await page.locator('#app .tile img').count() > 20, 'offline portal tiles');
      await page.waitForFunction(() => document.getElementById('offlineStatus')?.dataset.state === 'ready');
      await page.goto(origin + BASE + '#/play/tic-tac-toe', { waitUntil: 'load' });
      await page.waitForFunction(() => document.querySelector('#stage iframe') && !document.querySelector('#stage iframe').hasAttribute('inert'));
      roundFrame = page.frames().find(frame => frame.url().includes('/games/tic-tac-toe/'));
      await roundFrame.evaluate(() => parent.postMessage({ type: 'sg:round', version: 1, phase: 'start', result: '' }, location.origin));
      await page.evaluate(() => { window.promptSentinel = 'same-doc'; });
    } finally { await context.setOffline(false); }
    // A document reloaded while CDP offline starts with navigator.onLine === true,
    // so lifting setOffline(false) does not emit window's online event in Chromium.
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    const round = open => roundFrame.evaluate(open => parent.postMessage({ type: 'sg:round', version: 1, phase: open ? 'start' : 'end', result: '' }, location.origin), open);
    await waitFor(() => inspector.evaluate(async ({ scope, url }) => {
      const reg = await navigator.serviceWorker.getRegistration(scope);
      return reg?.active?.scriptURL === url;
    }, { scope: origin + BASE, url: origin + BASE + 'sw.js?v=' + v3.version }), 'install from the versioned worker address');
    await installed(inspector, origin + BASE, v3);
    check(hits.some(hit => hit.startsWith(BASE + 'version.json?r=')), 'the worker asks the site for version.json past every cache');
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await page.waitForTimeout(500);
    check(await page.evaluate(version => window.SG_OFFLINE_VERSION === version && window.promptSentinel === 'same-doc' &&
      document.getElementById('updateNote').hidden, v2.version), 'a stale sw.js is bypassed and the new version waits while a round is played');
    await round(false);
    await page.waitForFunction(() => !document.getElementById('updateNote').hidden && document.getElementById('updateNote').closest('#playBar'));
    check(true, 'between rounds the game bar offers the new version');
    await round(true);
    await page.waitForFunction(() => document.getElementById('updateNote').hidden);
    await round(false);
    await page.waitForFunction(() => !document.getElementById('updateNote').hidden);
    await Promise.all([page.waitForEvent('load'), page.locator('#updateNote').click()]);
    await page.waitForFunction(() => document.querySelector('#stage iframe') && document.getElementById('offlineStatus')?.dataset.state === 'ready');
    check(await page.evaluate(version => window.SG_OFFLINE_VERSION === version && !window.promptSentinel && location.hash === '#/play/tic-tac-toe' &&
      document.getElementById('updateNote').hidden, v3.version), 'a tap reloads into the new version and reopens the same game');
    staleWorker = null;
    await Promise.all([
      page.waitForEvent('framenavigated', { predicate: frame => frame === page.mainFrame() }),
      page.evaluate(() => { location.hash = '#/'; })
    ]);
    await page.waitForFunction(() => document.body.className === 'route-home' && !document.querySelector('#stage iframe'));

    await kill(inspector, page, origin + BASE, killBuild);
    check(await page.evaluate(() => !navigator.serviceWorker.controller), 'kill switch unregisters its worker, reloads hash routes, and removes its scoped cache');
    check(errors.length === 0, 'offline game initialization and updates have no page errors: ' + errors.join(' | '));

    // A cleared old cache must also recover after deployment changed the portal
    // itself. A rejected navigation cannot run the page's registration script.
    const recoveryBase = '/cache-loss-update/', recoveryScope = origin + recoveryBase;
    mounts.set(recoveryBase, v1.dir);
    const recoveryPage = await context.newPage();
    await recoveryPage.goto(recoveryScope);
    await installed(inspector, recoveryScope, v1);
    mounts.set(recoveryBase, v4.dir);
    await inspector.evaluate(name => caches.delete(name), cacheName(recoveryScope));
    // The old worker may reject this navigation while the replacement installs.
    // Its failed-fetch path must request that update without help from the page.
    await recoveryPage.reload({ waitUntil: 'load' }).catch(() => {});
    await installed(inspector, recoveryScope, v4);
    await context.setOffline(true);
    try {
      await recoveryPage.goto(recoveryScope, { waitUntil: 'load' });
      check((await recoveryPage.content()).includes('portal update after cache loss'), 'cache loss with a newer server recovers to its complete portal version');
      await openOfflineGame(recoveryPage, 'merge-2048');
    } finally { await context.setOffline(false); }
    check(true, 'the replacement version works offline after the old cache and server bytes are gone');
    await recoveryPage.close();
  }

  // Same-origin deployments must stay independent even when their build hashes match.
  // '-' survives encodeURIComponent, so a namespace delimiter of '-' would make
  // this child cache look like one of the parent's old versions during cleanup.
  const scopeA = origin + '/a/', scopeB = origin + '/a/-child/';
  mounts.set('/a/', v1.dir); mounts.set('/a/-child/', v1.dir);
  const a = await context.newPage(), b = await context.newPage();
  await a.goto(scopeA); await installed(inspector, scopeA, v1);
  await b.goto(scopeB); await installed(inspector, scopeB, v1);
  await offlineReload(context, [a, b]);
  const both = await state(inspector, scopeA, [cacheName(scopeA), cacheName(scopeB)]);
  check(both.counts[cacheName(scopeA)] === v1.count && both.counts[cacheName(scopeB)] === v1.count, 'same-version mounts have independent complete offline caches');
  mounts.set('/a/-child/', v2.dir);
  await update(inspector, scopeB); await installed(inspector, scopeB, v2);
  await b.waitForFunction(version => window.SG_OFFLINE_VERSION === version && document.getElementById('offlineStatus')?.dataset.state === 'ready', v2.version);
  await offlineReload(context, [a, b]);
  check((await state(inspector, scopeA, [cacheName(scopeA)])).counts[cacheName(scopeA)] === v1.count, 'updating one mount preserves the other mount offline');
  mounts.set('/a/', v2.dir);
  await update(inspector, scopeA); await installed(inspector, scopeA, v2);
  await a.waitForFunction(version => window.SG_OFFLINE_VERSION === version && document.getElementById('offlineStatus')?.dataset.state === 'ready', v2.version);
  await offlineReload(context, [a, b]);
  check((await state(inspector, scopeB, [cacheName(scopeB)])).counts[cacheName(scopeB)] === v2.count, 'updating a parent mount preserves its hyphen-prefixed child offline');
  await kill(inspector, a, scopeA, killBuild);
  await offlineReload(context, [b]);
  check((await state(inspector, scopeB, [cacheName(scopeB)])).counts[cacheName(scopeB)] === v2.count, 'killing one mount preserves the other mount offline');

  // Old cache names contained only a build hash. Seed one shared legacy cache with
  // two nested scopes and prove migration/cleanup never consume the other mount.
  const legacyA = origin + '/legacy/', legacyB = origin + '/legacy/child/';
  mounts.set('/legacy/', v1.dir); mounts.set('/legacy/child/', v1.dir);
  const legacyName = 'sg-' + v1.version;
  async function seedLegacy(corrupt = false) {
    await inspector.evaluate(async ({ name, scopes, files, corrupt }) => {
      const cache = await caches.open(name);
      for (const scope of scopes) {
        for (const [file, hash] of Object.entries(files)) {
          const url = new URL(file, scope).href;
          const response = await fetch(url);
          const headers = new Headers(response.headers);
          headers.set('x-sg-hash', hash);
          const body = corrupt && scope === scopes[0] && file === 'games/merge-2048/index.html'
            ? 'corrupted legacy bytes with an unchanged hash header' : await response.arrayBuffer();
          await cache.put(url, new Response(body, { headers }));
        }
      }
    }, { name: legacyName, scopes: [legacyA, legacyB], files: v1.files, corrupt });
  }
  await seedLegacy(true);
  hits.length = 0;
  const legacyPageA = await context.newPage();
  await legacyPageA.goto(legacyA); await installed(inspector, legacyA, v1);
  await waitFor(async () => (await state(inspector, legacyA, [legacyName])).counts[legacyName] === v1.count, 'legacy cleanup preserves nested scope');
  const migratedDownloads = hits.filter(url => url.includes('?sg='));
  check(migratedDownloads.length === 1 && migratedDownloads[0].startsWith('/legacy/games/merge-2048/index.html?'), 'legacy migration reuses verified bytes and refetches a corrupt entry');
  check((await state(inspector, legacyA, [legacyName])).counts[legacyName] === v1.count, 'legacy migration preserves every nested deployment entry');
  const legacyPageB = await context.newPage();
  await legacyPageB.goto(legacyB); await installed(inspector, legacyB, v1);
  await waitFor(async () => !(await state(inspector, legacyB)).caches.includes(legacyName), 'empty legacy cache removed');
  await offlineReload(context, [legacyPageA, legacyPageB]);
  check(true, 'both migrated deployments work offline and the empty legacy cache is removed');

  await seedLegacy();
  await kill(inspector, legacyPageA, legacyA, killBuild);
  const legacyRemainder = await inspector.evaluate(async name => (await (await caches.open(name)).keys()).map(request => request.url), legacyName);
  check(legacyRemainder.length === v1.count && legacyRemainder.every(url => url.startsWith(legacyB)), 'kill switch removes only its exact legacy file URLs');
  await offlineReload(context, [legacyPageB]);
  check(true, 'nested deployment stays offline after its parent deployment is killed');
  console.log('\nAll offline regression checks passed.');
} finally {
  if (browser) await browser.close();
  await new Promise(resolve => server.close(resolve));
  fs.rmSync(WORK, { recursive: true, force: true });
}

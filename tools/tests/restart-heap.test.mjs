import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChromium } from '../browser.mjs';
import { startTestServer } from '../test-server.mjs';
import { clickControl } from '../ui-input.mjs';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const root = process.env.SG_ROOT ? path.resolve(repo, process.env.SG_ROOT) : repo;
const MAX_HEAP_GROW_MB = 1.5;

let browser, server;

before(async () => {
  server = await startTestServer(root);
  browser = await launchChromium({ args: ['--enable-precise-memory-info', '--js-flags=--expose-gc'] });
});

after(async () => {
  await browser?.close();
  await server?.close();
});

async function openTrackedPage(t, slug) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' });
  await context.addInitScript(() => {
    const tracker = window.__restartHeap = {
      intervals: new Set(),
      timers: new Set(),
      canvases: 0,
      winListeners: 0,
      docListeners: 0
    };
    const origSI = window.setInterval, origCI = window.clearInterval;
    window.setInterval = function (...a) { const id = origSI.apply(this, a); tracker.intervals.add(id); return id; };
    window.clearInterval = function (id) { tracker.intervals.delete(id); return origCI.call(this, id); };
    const origST = window.setTimeout, origCT = window.clearTimeout;
    window.setTimeout = function (fn, ms, ...rest) {
      const id = origST.call(this, (...args) => {
        tracker.timers.delete(id);
        return typeof fn === 'function' ? fn(...args) : undefined;
      }, ms, ...rest);
      tracker.timers.add(id);
      return id;
    };
    window.clearTimeout = function (id) { tracker.timers.delete(id); return origCT.call(this, id); };
    const origAdd = EventTarget.prototype.addEventListener;
    const origRem = EventTarget.prototype.removeEventListener;
    EventTarget.prototype.addEventListener = function (...a) {
      if (this === window) tracker.winListeners++;
      if (this === document) tracker.docListeners++;
      return origAdd.apply(this, a);
    };
    EventTarget.prototype.removeEventListener = function (...a) {
      if (this === window) tracker.winListeners--;
      if (this === document) tracker.docListeners--;
      return origRem.apply(this, a);
    };
    const origCreate = Document.prototype.createElement;
    Document.prototype.createElement = function (tag, ...a) {
      if (String(tag).toLowerCase() === 'canvas') tracker.canvases++;
      return origCreate.call(this, tag, ...a);
    };
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const cdp = await context.newCDPSession(page);
  await cdp.send('Performance.enable');
  await cdp.send('HeapProfiler.enable');
  t.after(async () => {
    await context.close();
    assert.deepEqual(errors, [], `${slug} produced uncaught page errors`);
  });
  await page.goto(`${server.origin}/games/${slug}/${['drift-king','road-hopper','keyboard-obby'].includes(slug) ? 'index' : 'classic'}.html`, { waitUntil: 'load' });
  return { page, cdp };
}

async function measure(page, cdp) {
  await cdp.send('HeapProfiler.collectGarbage');
  await page.evaluate(() => { window.gc?.(); window.gc?.(); });
  await page.waitForTimeout(30);
  await cdp.send('HeapProfiler.collectGarbage');
  await page.evaluate(() => window.gc?.());
  const metrics = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(m => [m.name, m.value]));
  const snap = await page.evaluate(() => ({
    heapBytes: performance.memory?.usedJSHeapSize || 0,
    domNodes: document.getElementsByTagName('*').length,
    intervals: window.__restartHeap.intervals.size,
    timers: window.__restartHeap.timers.size,
    canvases: window.__restartHeap.canvases,
    winListeners: window.__restartHeap.winListeners,
    docListeners: window.__restartHeap.docListeners
  }));
  return {
    ...snap,
    heapMB: snap.heapBytes / 1048576,
    cdpNodes: metrics.Nodes || 0,
    cdpListeners: metrics.JSEventListeners || 0
  };
}

function assertBounded(slug, warmup, final, { maxExtraListeners = 4 } = {}) {
  const heapGrowMB = final.heapMB - warmup.heapMB;
  assert.ok(heapGrowMB < MAX_HEAP_GROW_MB, `${slug}: net JS heap grew ${heapGrowMB.toFixed(3)} MB across 8 restarts after warmup (limit ${MAX_HEAP_GROW_MB} MB)`);
  assert.equal(final.domNodes - warmup.domNodes, 0, `${slug}: DOM node count grew (${warmup.domNodes} -> ${final.domNodes})`);
  assert.ok(final.cdpNodes - warmup.cdpNodes <= 0, `${slug}: CDP Nodes grew (${warmup.cdpNodes} -> ${final.cdpNodes})`);
  assert.equal(final.canvases - warmup.canvases, 0, `${slug}: created extra canvases across restarts (${warmup.canvases} -> ${final.canvases})`);
  assert.equal(final.winListeners - warmup.winListeners, 0, `${slug}: leaked window listeners (${warmup.winListeners} -> ${final.winListeners})`);
  assert.equal(final.docListeners - warmup.docListeners, 0, `${slug}: leaked document listeners (${warmup.docListeners} -> ${final.docListeners})`);
  assert.ok(final.cdpListeners - warmup.cdpListeners <= maxExtraListeners, `${slug}: CDP listener count grew (${warmup.cdpListeners} -> ${final.cdpListeners})`);
  assert.equal(final.intervals, 0, `${slug}: active setInterval left running during play (${final.intervals})`);
}

test('tic-tac-toe keeps bounded DOM, listeners, timers, and JS heap across 10 real UI restarts', async t => {
  const { page, cdp } = await openTrackedPage(t, 'tic-tac-toe');
  await clickControl(page, '#localButton');
  let warmup, final;
  for (let r = 1; r <= 10; r++) {
    for (const move of [0, 3, 1, 4, 2]) await page.click(`[data-move="${move}"]`).catch(() => {});
    await page.waitForFunction(() => document.getElementById('gameBoard')?.dataset.winner !== '0', null, { timeout: 5000 });
    await clickControl(page, '#rematchButton');
    await page.waitForFunction(() => document.getElementById('gameBoard')?.dataset.moves === '0', null, { timeout: 5000 });
    if (r === 2 || r === 10) {
      // A reset clears the board before the cell transitions and win banner
      // finish. Compare both heaps at rest, after Chromium releases old marks.
      await page.evaluate(() => Promise.all(document.getAnimations()
        .filter(a => Number.isFinite(a.effect.getComputedTiming().endTime))
        .map(a => a.finished.catch(() => {}))));
      if (r === 2) warmup = await measure(page, cdp);
      else final = await measure(page, cdp);
    }
  }
  assertBounded('tic-tac-toe', warmup, final);
});

// Drift King draws nothing while its Pause or Game Over card stands still, and on CI the
// page then gets neither animation frames nor steady timers, so waits that poll inside the
// page (locator.waitFor, waitForFunction) can stall. These poll from the test instead.
async function until(page, fn, arg, what, timeout = 7000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    if (await page.evaluate(fn, arg)) return;
    await new Promise(resolve => setTimeout(resolve, 60));
  }
  const why = await page.evaluate(() => ({ mode: window.__game?.mode, visibility: document.visibilityState, focus: document.hasFocus() }));
  throw new Error(`${what} did not happen: ${JSON.stringify(why)}`);
}
async function clickStill(page, selector) {
  const ready = sel => {
    const el = document.querySelector(sel);
    if (!el || el.closest('[hidden]') || el.disabled) return false;
    const box = el.getBoundingClientRect();
    if (!box.width || !box.height) return false;
    // a tall card scrolls: bring the button into view first
    if (box.top < 0 || box.bottom > innerHeight || box.left < 0 || box.right > innerWidth) { el.scrollIntoView({ block: 'center', inline: 'center' }); return false; }
    const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
    return hit === el || el.contains(hit);
  };
  await until(page, ready, selector, selector + ' clickable');
  const box = await page.evaluate(sel => { const r = document.querySelector(sel).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, selector);
  await page.mouse.click(box.x, box.y);
}
const modeIs = (page, mode, timeout) => until(page, m => window.__game?.mode === m, mode, 'mode ' + mode, timeout);

test('drift-king keeps bounded DOM, canvases, timers, listeners, and JS heap across 10 real UI restarts', async t => {
  const { page, cdp } = await openTrackedPage(t, 'drift-king');
  await clickControl(page, '#btnPlay');
  await modeIs(page, 'play');
  let warmup, final;
  for (let r = 1; r <= 10; r++) {
    if (r % 2 === 1) {
      const end = await page.evaluate(() => {
        for (let i = 0; i < 600 && window.__game.mode !== 'over'; i++) window.__game.debug.stepN(1);
        const g = window.__game, c = g.car;
        return { mode: g.mode, car: c.state, progress: c.progress, focus: document.hasFocus(), visibility: document.visibilityState };
      });
      if (end.mode !== 'over') await modeIs(page, 'over').catch(error => { throw new Error(`drift-king run ${r} did not end: after 600 frames ${JSON.stringify(end)}`, { cause: error }); });
      await clickStill(page, '#btnAgain');
    } else {
      await clickControl(page, '#btnPause');
      await modeIs(page, 'paused');
      await clickStill(page, '#btnRestart');
    }
    await modeIs(page, 'play');
    if (r === 2) warmup = await measure(page, cdp);
    if (r === 10) final = await measure(page, cdp);
  }
  assertBounded('drift-king', warmup, final);
});

test('candy-rope keeps bounded DOM, canvases, timers, listeners, and JS heap across 10 real UI restarts', async t => {
  const { page, cdp } = await openTrackedPage(t, 'candy-rope');
  await page.waitForFunction(() => window.__game?.info().state === 'play', null, { timeout: 5000 });
  let warmup, final;
  for (let r = 1; r <= 10; r++) {
    await page.waitForFunction(() => {
      const i = window.__game.info();
      return i.state !== 'play' || (i.world && i.world.frame >= 1);
    }, null, { timeout: 7000 });
    await page.evaluate(() => {
      const rope = window.__game.world()?.ropes.find(x => x.alive);
      if (rope) {
        const pt = rope.pts[Math.floor(rope.pts.length / 2)];
        window.__game.swipe(pt.x - 60, pt.y, pt.x + 60, pt.y);
      }
    });
    if (r % 2 === 1) {
      await clickControl(page, '#bPause');
      await page.waitForFunction(() => window.__game.info().state === 'pause', null, { timeout: 5000 });
      await clickControl(page, '#pRestart');
    } else {
      await clickControl(page, '#bRestart');
    }
    await page.waitForFunction(() => window.__game.info().state === 'play' && window.__game.info().world.stars === 0, null, { timeout: 5000 });
    if (r === 2) warmup = await measure(page, cdp);
    if (r === 10) final = await measure(page, cdp);
  }
  assertBounded('candy-rope', warmup, final);
  assert.equal(final.timers, 0, `candy-rope: active timers after restart (${final.timers})`);
});

import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChromium } from '../browser.mjs';
import { startTestServer } from '../test-server.mjs';
import { clickControl } from '../ui-input.mjs';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const root = process.env.SG_ROOT ? path.resolve(repo, process.env.SG_ROOT) : repo;
const KEY = 'sg:moto-madness:save';
let browser, server, origin;

before(async () => {
  server = await startTestServer(root);
  origin = server.origin;
  browser = await launchChromium();
});
after(async () => {
  if (browser) await browser.close();
  await server?.close();
});

// Opens Moto Madness with the frame loop under test control: __game.step(n) advances it,
// and __loop.update / __loop.render run one frame of the real loop.
async function game(t, initialSave) {
  const context = await browser.newContext(), page = await context.newPage(), errors = [];
  page.on('pageerror', error => errors.push(error.message));
  t.after(async () => { await context.close(); assert.deepEqual(errors, []); });
  await page.addInitScript(([key, value]) => {
    if (value && !sessionStorage.getItem('seeded')) { localStorage.setItem(key, value); sessionStorage.setItem('seeded', '1'); }
    let kit;
    Object.defineProperty(window, 'Kit', { configurable: true, get: () => kit, set(v) {
      kit = v;
      kit.loop = (update, render) => { window.__loop = { update, render }; return { stop() {} }; };
    } });
  }, [KEY, initialSave ? JSON.stringify(initialSave) : null]);
  await page.goto(`${origin}/games/moto-madness/`);
  await page.waitForFunction(() => window.__game && __game.state === 'title');
  return page;
}

// Puts the rider just before the line and steps until the run is over.
async function crossLine(page, flips = 0) {
  await page.evaluate(n => {
    __game.world.flips = n;
    __game.finish();
    for (let i = 0; i < 120 && !__game.world.finished; i++) __game.step(1, { gas: true });
  }, flips);
  assert.equal(await page.evaluate(() => __game.world.finished), true);
}

test('Moto Madness saves a finished run at the line, even when R restarts before the results', async t => {
  const page = await game(t);
  await page.evaluate(() => __game.start(0));
  await crossLine(page, 2);
  await page.keyboard.press('KeyR');
  const kept = await page.evaluate(key => ({
    state: __game.state, started: __game.world.started, stars: __game.save.stars[0], best: __game.save.best[0],
    flips: __game.save.flips, stored: JSON.parse(localStorage.getItem(key)), ghost: localStorage.getItem('sg:moto-madness:ghost0'),
    racing: JSON.stringify(__game.ghost)
  }), KEY);
  assert.equal(kept.state, 'play');
  assert.equal(kept.started, false, 'R starts a fresh run');
  assert.ok(kept.stars > 0 && kept.best > 0, 'stars and best time are kept');
  assert.equal(kept.flips, 2);
  assert.deepEqual([kept.stored.stars[0], kept.stored.best[0], kept.stored.flips], [kept.stars, kept.best, 2]);
  assert.ok(kept.ghost, 'the new best run is saved as the ghost');
  assert.equal(kept.racing, JSON.stringify(JSON.parse(kept.ghost).d), 'the restarted run races the new best');

  // the results panel after a normal finish shows the run without counting its flips twice
  await crossLine(page);
  await page.evaluate(() => __game.step(120));
  assert.equal(await page.evaluate(() => __game.state), 'complete');
  assert.equal(await page.evaluate(() => __game.save.flips), 2);
  assert.equal(await page.locator('#complete').isVisible(), true);
});

// Throws the bike over the line in the air, one back flip already turned, so it lands past the line.
async function flipOverLine(page, level) {
  await page.evaluate(i => {
    __game.start(i);
    const w = __game.world, x = w.level.finishX - 60;
    w.placeBike(x, w.groundAt(x, -1e9, true) - 240, 0);
    w.bike.vx = 300; w.started = true; w.time = 20;
    for (let f = 0; f < 10 && w.grounded; f++) __game.step(1, { gas: true });
    w.takeoffA = w.bike.a + 2 * Math.PI;
    for (let f = 0; f < 120 && !w.finished; f++) __game.step(1, { gas: true });
  }, level);
  assert.deepEqual(await page.evaluate(() => [__game.world.finished, __game.world.grounded]), [true, false], 'crossed the line in the air');
}

test('Moto Madness takes a flip landed past the line off the saved time and the results', async t => {
  const page = await game(t);
  await flipOverLine(page, 0);
  const atLine = await page.evaluate(() => __game.world.finalTime);
  await page.evaluate(() => __game.step(120));
  const run = await page.evaluate(() => ({
    state: __game.state, flips: __game.world.flips, time: __game.world.finalTime, best: __game.save.best[0], saved: __game.save.flips
  }));
  assert.equal(run.state, 'complete');
  assert.equal(run.flips, 1, 'the flip counts');
  assert.ok(Math.abs(run.time - (atLine - 1)) < 1e-9, `it saved a second (${atLine} -> ${run.time})`);
  assert.equal(run.best, Math.round(run.time * 100) / 100, 'the best time is the time with the flip off');
  assert.equal(run.saved, 1);
  assert.equal(await page.locator('#cTime').textContent(), '0:' + (Math.round(run.time * 10) / 10).toFixed(1));
  assert.match(await page.locator('#cInfo').textContent(), /الشقلبات: 1 \(وفّرت 1 ث\)/);

  // R while the bike is still in the air past the line keeps the run as it stands
  await flipOverLine(page, 1);
  await page.keyboard.press('KeyR');
  const kept = await page.evaluate(() => ({ started: __game.world.started, stars: __game.save.stars[1], best: __game.save.best[1] }));
  assert.equal(kept.started, false, 'R starts a fresh run');
  assert.ok(kept.stars > 0 && kept.best > 0, `stars and best time are kept (${JSON.stringify(kept)})`);

  // so does the automatic pause (window blur) there, then the pause menu's level list
  await flipOverLine(page, 2);
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  assert.equal(await page.evaluate(() => __game.state), 'paused');
  await page.click('#btnPauseLevels');
  const left = await page.evaluate(() => ({ state: __game.state, stars: __game.save.stars[2], best: __game.save.best[2] }));
  assert.equal(left.state, 'levels');
  assert.ok(left.stars > 0 && left.best > 0, `a pause before the results keeps the run (${JSON.stringify(left)})`);
});

test('Moto Madness keeps the engine silent under the results when the gas is held over the line', async t => {
  const page = await game(t);
  await page.evaluate(() => {
    window.engineLog = [];
    for (const name of ['engine', 'silence']) {
      const real = MMA[name];
      MMA[name] = function () { engineLog.push(name + ':' + __game.state); return real.apply(this, arguments); };
    }
    __game.start(0);
  });
  await crossLine(page);
  const log = await page.evaluate(() => {
    for (let i = 0; i < 300 && __game.state === 'play'; i++) __game.step(1, { gas: true });
    __game.step(30, { gas: true }); // still holding the throttle under the results
    return engineLog;
  });
  assert.equal(await page.evaluate(() => __game.state), 'complete');
  assert.deepEqual(log.filter(call => call.startsWith('engine:') && call !== 'engine:play'), [], 'the engine is only driven during play');
  assert.equal(log.at(-1), 'silence:complete', 'the results silence the engine and nothing turns it back on');
});

test('Moto Madness shows a retry warning when progress cannot be saved, and keeps the stars', async t => {
  const page = await game(t);
  await page.evaluate(key => {
    window.realSetItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (k === key) throw new DOMException('full', 'QuotaExceededError');
      return window.realSetItem.call(this, k, v);
    };
    __game.start(0);
  }, KEY);
  await crossLine(page);
  await page.evaluate(() => __game.step(120));
  assert.equal(await page.evaluate(() => __game.state), 'complete');
  assert.equal(await page.locator('.sg-save-status[data-state="failed"]').isVisible(), true);
  assert.equal(await page.evaluate(key => localStorage.getItem(key), KEY), null);
  const stars = await page.evaluate(() => __game.save.stars[0]);
  assert.ok(stars > 0, 'the stars stay earned while saving fails');
  await page.evaluate(() => { Storage.prototype.setItem = window.realSetItem; });
  await page.locator('.sg-save-status button').click();
  assert.equal(await page.locator('.sg-save-status[data-state="saved"]').isVisible(), true);
  assert.equal(await page.evaluate(key => JSON.parse(localStorage.getItem(key)).stars[0], KEY), stars);
});

test('Moto Madness only offers a ghost race when the ghost could be saved', async t => {
  const page = await game(t);
  await page.evaluate(() => {
    localStorage.setItem('sg:moto-madness:ghost0', JSON.stringify({ d: [150, -44, 0, 160, -44, 0] })); // an older run
    window.realSetItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (k === 'sg:moto-madness:ghost0') throw new DOMException('full', 'QuotaExceededError');
      return window.realSetItem.call(this, k, v);
    };
    __game.start(0);
  });
  assert.ok(await page.evaluate(() => __game.ghost), 'the older ghost is raced first');
  await crossLine(page);
  await page.evaluate(() => __game.step(120));
  assert.equal(await page.evaluate(() => __game.state), 'complete');
  assert.doesNotMatch(await page.locator('#cBest').textContent(), /👻/);
  const after = await page.evaluate(key => ({
    ghost: __game.ghost, stored: localStorage.getItem('sg:moto-madness:ghost0'), stars: JSON.parse(localStorage.getItem(key)).stars[0]
  }), KEY);
  assert.deepEqual([after.ghost, after.stored], [null, null], 'the older, slower ghost is dropped');
  assert.ok(after.stars > 0, 'progress is still saved');
});

test('Moto Madness keeps its paused frame and repaints it only when needed', async t => {
  const page = await game(t);
  await page.evaluate(() => {
    let paints = 0;
    const fill = CanvasRenderingContext2D.prototype.fillRect;
    CanvasRenderingContext2D.prototype.fillRect = function (x, y, w, h) {
      if (this.canvas.id === 'game' && x === 0 && y === 0 && w === 1280 && h === 720) paints++; // the sky
      return fill.apply(this, arguments);
    };
    window.frames = n => { paints = 0; for (let i = 0; i < n; i++) { __loop.update(1 / 60); __loop.render(0); } return paints; };
    __game.start(0);
  });
  assert.equal(await page.evaluate(() => frames(3)), 3, 'a running game paints every frame');
  await page.keyboard.press('KeyP');
  assert.equal(await page.evaluate(() => __game.state), 'paused');
  assert.doesNotMatch(await page.locator('#pause').textContent(), /الموسيقى/, 'the pause panel has no music switch');
  assert.equal(await page.evaluate(() => frames(20)), 1, 'pausing paints the scene once, then keeps it');
  await page.setViewportSize({ width: 1000, height: 600 });
  await page.evaluate(() => new Promise(requestAnimationFrame));
  assert.equal(await page.evaluate(() => frames(5)), 1, 'a resize repaints the paused scene once');
  // A GPU reset wipes the canvas and its scale; the cached backdrop canvases are painted again.
  const reset = await page.evaluate(() => {
    const canvas = document.getElementById('game'), ctx = canvas.getContext('2d'), scale = ctx.getTransform().a;
    let made = 0;
    const create = document.createElement.bind(document);
    document.createElement = (name, opts) => { if (String(name).toLowerCase() === 'canvas') made++; return create(name, opts); };
    canvas.width = canvas.width;
    canvas.dispatchEvent(new Event('contextrestored'));
    return { paints: frames(5), made, scale, after: ctx.getTransform().a };
  });
  assert.equal(reset.paints, 1, 'a restored canvas repaints the paused scene once');
  assert.ok(reset.made > 0, 'the backdrop layers are painted again');
  assert.equal(reset.after, reset.scale, 'the canvas scale is restored');
  await page.keyboard.press('KeyP');
  assert.equal(await page.evaluate(() => __game.state), 'play');
  assert.equal(await page.evaluate(() => frames(3)), 3, 'a resumed game paints every frame');
});

test('Moto Madness opens the garage with a corrupt saved paint or suit', async t => {
  const page = await game(t, { stars: [3], best: [20], paint: 99, suit: -2, flips: 1 });
  await page.keyboard.press('KeyG');
  assert.equal(await page.evaluate(() => __game.state), 'garage');
  assert.equal(await page.locator('#garage').isVisible(), true);
  assert.equal(await page.locator('#paintName').textContent(), 'الصاروخ الأحمر');
  assert.equal(await page.locator('#suitName').textContent(), 'الكلاسيكية');
});

test('Moto Madness btnPlay launches 1-1 directly, #btnLevels opens the grid, and returning saves offer #btnResumeNext', async t => {
  const fresh = await game(t);
  assert.equal(await fresh.locator('#btnResumeNext').isVisible(), false, 'fresh save hides Resume pill');
  assert.equal(await fresh.locator('#btnLevels').isVisible(), true, 'secondary Levels button is visible');
  await clickControl(fresh, '#btnLevels');
  assert.equal(await fresh.evaluate(() => __game.state), 'levels');
  await clickControl(fresh, '#btnLvBack');
  assert.equal(await fresh.evaluate(() => __game.state), 'title');
  await clickControl(fresh, '#btnPlay');
  assert.deepEqual(await fresh.evaluate(() => [__game.state, __game.level]), ['play', 0], 'btnPlay launches w1-1 directly');

  const returning = await game(t, { stars: [3], best: [18.5], paint: 0, suit: 0, flips: 1 });
  assert.equal(await returning.locator('#btnResumeNext').isVisible(), true, 'returning save shows Resume pill');
  assert.match(await returning.locator('#btnResumeNext').textContent(), /تابع 1-2/);
  await clickControl(returning, '#btnResumeNext');
  assert.deepEqual(await returning.evaluate(() => [__game.state, __game.level]), ['play', 1], 'Resume pill jumps directly to next unlocked level');
});

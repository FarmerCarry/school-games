// منحدر النيون in real Chromium: a paused scene drawn once (and again only for a resize or a
// restored context), the first slope with its coach, a crash and the checkpoint, the finish
// and its stars, steering by keys and by holding a side of the screen, the endless run with
// three lives, balls, the old save, a full disk, shaders linked at boot, and no errors or
// network requests.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChromium } from '../browser.mjs';
import { startTestServer } from '../test-server.mjs';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const root = process.env.SG_ROOT ? path.resolve(repo, process.env.SG_ROOT) : repo;
let browser, server;
before(async () => { server = await startTestServer(root); browser = await launchChromium(); });
after(async () => { await browser?.close(); await server?.close(); });

const KEY = 'sg:neon-slope:save';
const SAVE = (stars = [], extra = {}) => ({ v: 2, stars: Array.from({ length: 12 }, (_, i) => stars[i] || 0), big: Array(12).fill(0), best: 0, gems: 0, ball: 'neon', coach: true, ...extra });

// The game with its loop stepped by hand (performance.now with it), WebGL clears of #gl
// counted, shader links counted, Kit.dda results and round outcomes recorded, and a storage
// that can be told to fail.
async function game(t, { save, reducedMotion = 'no-preference' } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 960, height: 540 }, reducedMotion });
  const errors = [], requests = [];
  ctx.on('page', page => {
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  });
  ctx.on('request', r => { if (!r.url().startsWith(server.origin + '/')) requests.push(r.url()); });
  t.after(async () => { await ctx.close(); assert.deepEqual(errors, [], 'no errors'); assert.deepEqual(requests, [], 'no network requests'); });
  await ctx.addInitScript(({ save, KEY }) => {
    if (location.protocol !== 'http:') return;
    if (!sessionStorage.getItem('ns-seeded')) {
      sessionStorage.setItem('ns-seeded', '1');
      if (save !== undefined) localStorage.setItem(KEY, JSON.stringify(save));
    }
    let kit, game, now = 1000;
    Object.defineProperty(performance, 'now', { value: () => now });
    const ns = window.ns = { results: [], log: [], failSave: false, paints: 0, links: 0, bootLinks: -1, resized: false };
    addEventListener('resize', () => { ns.resized = true; });
    Object.defineProperty(window, 'Kit', { configurable: true, get: () => kit, set(value) {
      kit = value;
      kit.loop = (update, render) => {
        ns.step = (n = 1) => { for (let i = 0; i < n; i++) { now += 1000 / 60; update(1 / 60); render(0); } };
        ns.count = n => { ns.paints = 0; ns.step(n); return ns.paints; };
        return { stop() {} };
      };
      const make = kit.dda;
      kit.dda = (slug, opts) => {
        const control = make.call(kit, slug, Object.assign({}, opts, { start: 0.3 }));
        const result = control.result;
        control.result = outcome => { ns.results.push(outcome); return result.call(control, outcome); };
        return control;
      };
      const { round, end, tutorial } = kit.stats;
      let open = false;
      kit.stats.round = function (id) { if (open) ns.log.push('quit'); open = true; ns.log.push('round:' + id); return round.apply(this, arguments); };
      kit.stats.end = function (r) { if (open) ns.log.push(r); open = false; return end.apply(this, arguments); };
      kit.stats.tutorial = function (s) { ns.log.push('tutorial:' + s); return tutorial.apply(this, arguments); };
    } });
    Object.defineProperty(window, '__game', { configurable: true, get: () => game, set(value) { ns.bootLinks = ns.links; game = value; } });
    for (const type of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) {
      if (!type) continue;
      const clear = type.prototype.clear, link = type.prototype.linkProgram;
      type.prototype.clear = function () { if (this.canvas.id === 'gl') ns.paints++; return clear.apply(this, arguments); };
      type.prototype.linkProgram = function () { ns.links++; return link.apply(this, arguments); };
    }
    // Reads the last drawn frame back; call it in the same task that drew the frame.
    ns.hash = () => {
      const c = document.getElementById('gl'), gl = c.getContext('webgl2') || c.getContext('webgl');
      const px = new Uint8Array(gl.drawingBufferWidth * gl.drawingBufferHeight * 4);
      gl.readPixels(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight, gl.RGBA, gl.UNSIGNED_BYTE, px);
      let h = 0;
      for (let i = 0; i < px.length; i += 7) h = (h * 31 + px[i]) | 0;
      return h;
    };
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key) {
      if (key === KEY && window.ns && window.ns.failSave) throw new DOMException('Full storage fixture', 'QuotaExceededError');
      return write.apply(this, arguments);
    };
  }, { save, KEY });
  const page = await ctx.newPage();
  await page.goto(`${server.origin}/games/neon-slope/`);
  await page.waitForFunction(() => window.__game && window.ns.step);
  return page;
}
const state = page => page.evaluate(() => __game.state);
const step = (page, n = 1) => page.evaluate(n => ns.step(n), n);
const stored = page => page.evaluate(KEY => JSON.parse(localStorage.getItem(KEY)), KEY);
const log = page => page.evaluate(() => ns.log);
// Steps frame by frame (inside the page) until fn() holds.
async function until(page, fn, max = 3600) {
  const ok = await page.evaluate(([src, max]) => {
    const fn = (0, eval)('(' + src + ')');
    for (let i = 0; i < max; i++) { if (fn()) return true; ns.step(1); }
    return fn();
  }, [fn.toString(), max]);
  if (!ok) assert.fail('timed out waiting for ' + fn);
}
// Puts a red block a few rows ahead in the ball's column.
// A red block in the ball's column (and its neighbours, for a ball near a column's edge);
// the tiles on the way there are made plain, so the coach's first warning is the block,
// not a hole or a ramp before it.
const blockAhead = (page, rows = 5) => page.evaluate(rows => {
  const r = __game.run(), c = NS.colOf(r.x), i0 = Math.floor(r.d / NS.TL), i = i0 + rows;
  const cols = [c - 1, c, c + 1].filter(k => k >= 0 && k < NS.COLS);
  for (let k = i0; k < i; k++) {
    const row = r.b.rows[k];
    for (const col of cols) row.mask |= 1 << col;
    row.gap = false; row.ramp = 0; row.pad = 0; row.blocks = null;
  }
  r.b.rows[i].blocks = cols;
  return i;
}, rows);

test('a paused scene is drawn once, and again only for a resize or a restored context', async t => {
  const page = await game(t);
  await page.locator('#btnPlay').click();
  assert.equal(await page.evaluate(() => ns.count(60)), 60, 'play draws every frame');
  await page.keyboard.down('ArrowRight');
  await step(page, 10);
  await page.keyboard.up('ArrowRight');
  await page.locator('#btnPause').click();
  const dist = (await state(page)).dist;
  assert.equal((await state(page)).mode, 'paused');
  assert.equal(await page.evaluate(() => ns.count(1)), 1, 'pausing draws the scene once');
  assert.equal(await page.evaluate(() => ns.count(120)), 0, 'a settled pause draws nothing');
  await page.setViewportSize({ width: 1000, height: 600 });
  await page.waitForFunction(() => ns.resized, null, { polling: 50 });
  const [drawn, shown] = await page.evaluate(() => [ns.count(30), ns.hash()]);
  assert.equal(drawn, 1, 'a resize redraws once');
  await page.evaluate(() => dispatchEvent(new Event('resize')));
  assert.deepEqual(await page.evaluate(() => [ns.count(1), ns.hash()]), [1, shown], 'a paused redraw shows the very same frame');
  await page.evaluate(() => new Promise(resolve => {
    const canvas = document.getElementById('gl'), gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    const lose = gl.getExtension('WEBGL_lose_context');
    canvas.addEventListener('webglcontextlost', () => setTimeout(() => lose.restoreContext(), 0), { once: true });
    canvas.addEventListener('webglcontextrestored', () => setTimeout(resolve, 0), { once: true });
    lose.loseContext();
  }));
  assert.equal(await page.evaluate(() => ns.count(30)), 1, 'a restored context redraws once');
  assert.equal(await page.evaluate(() => ns.count(60)), 0);
  assert.equal((await state(page)).dist, dist);
  await page.locator('#btnResume').click();
  assert.equal(await page.evaluate(() => ns.count(60)), 60);
  assert.ok((await state(page)).dist > dist);
});

test('the first slope: the coach, a crash back to the checkpoint, and the finish with stars', async t => {
  const page = await game(t);
  assert.match(await page.locator('#playLabel').textContent(), /1-1/);
  assert.equal(await page.locator('#btnEndless').isDisabled(), true);
  await page.locator('#btnPlay').click();
  let s = await state(page);
  assert.equal(s.id, 'w1-1');
  assert.equal(s.coach, 1);
  assert.match(s.hint, /←/, 'the coach names the keys');
  assert.deepEqual(await log(page), ['tutorial:start', 'round:w1-1']);
  await page.keyboard.down('ArrowLeft');
  await step(page, 8);
  await page.keyboard.up('ArrowLeft');
  s = await state(page);
  assert.ok(s.x < -0.5, 'the left arrow steers left');
  assert.equal(await page.locator('#hint').isVisible(), false);
  // a red block in the ball's way: the coach warns, the crash sends it back to the start
  await until(page, () => __game.state.grounded && __game.run().d > 20, 600);
  await blockAhead(page, 6);
  await step(page, 2);
  assert.match((await state(page)).hint, /الأحمر/);
  await until(page, () => __game.state.crashes > 0, 300);
  assert.equal((await state(page)).dead, true);
  assert.match(await page.locator('#pop').textContent(), /الأحمر/);
  await until(page, () => !__game.state.dead, 120);
  s = await state(page);
  assert.equal(s.checkpoint, 0);
  assert.ok(s.dist < 2, 'back at the start');
  assert.equal(s.mode, 'play', 'no game over');
  // through the first checkpoint, then on to the finish
  await page.evaluate(() => { __game.god = true; });
  await until(page, () => __game.state.checkpoint > 0, 60 * 40);
  assert.match(await page.locator('#pop').textContent(), /حفظ/);
  assert.equal(await page.locator('#prog u.past').count(), 1);
  await until(page, () => __game.state.mode === 'over', 60 * 60);
  s = await state(page);
  assert.equal(s.stars, 2, 'the finish and at most one crash');
  assert.deepEqual((await log(page)).slice(-2), ['win', 'tutorial:done']);
  assert.equal(await page.locator('#overStars .on').count(), 2);
  assert.match(await page.locator('#overNews').textContent(), /الكبيرة/);
  assert.deepEqual(await page.evaluate(() => ns.results), [0.8]);
  const save = await stored(page);
  assert.equal(save.stars[0], 2);
  assert.equal(save.coach, true);
  await page.locator('#btnNext').click();
  assert.equal((await state(page)).id, 'w1-2');
  assert.equal((await state(page)).coach, 0);
});

test('holding the left or the right of the screen steers, and letting go stops', async t => {
  const page = await game(t, { save: SAVE([1]) });
  await page.locator('#btnPlay').click();
  await step(page, 30);
  await page.mouse.move(900, 300);
  await page.mouse.down();
  await step(page, 12);
  assert.ok((await state(page)).x > 0.8, 'the right side steers right');
  await page.mouse.up();
  const x = (await state(page)).x;
  await step(page, 30);
  assert.ok(Math.abs((await state(page)).x - x) < 0.8);
  await page.mouse.move(60, 300);
  await page.mouse.down();
  await step(page, 24);
  await page.mouse.up();
  assert.ok((await state(page)).x < x - 0.8, 'the left side steers left');
});

test('pause, Escape, restart and the map close the round as a quit', async t => {
  const page = await game(t, { save: SAVE([3, 3, 3]) });
  await page.locator('#btnPlay').click();
  await step(page, 60);
  await page.keyboard.press('Escape');
  assert.equal((await state(page)).mode, 'paused');
  await page.keyboard.press('Escape');
  assert.equal((await state(page)).mode, 'play');
  await page.locator('#btnPause').click();
  await page.locator('#btnRestart').click();
  assert.ok((await state(page)).dist < 1);
  await page.locator('#btnPause').click();
  await page.locator('#btnMenu').click();
  assert.equal(await page.locator('#map').isVisible(), true);
  assert.deepEqual(await log(page), ['round:w2-1', 'quit', 'round:w2-1', 'quit']);
  assert.equal(await page.locator('#zones [data-slope]:not([disabled])').count(), 4);
  await page.locator('#zones [data-slope="2"]').click();
  assert.equal((await state(page)).id, 'w1-3');
});

test('the endless run has three lives and keeps the best distance', async t => {
  const page = await game(t, { save: SAVE([3, 2, 1]) });
  assert.equal(await page.locator('#btnEndless').isDisabled(), false);
  await page.locator('#btnEndless').click();
  let s = await state(page);
  assert.equal(s.id, 'endless');
  assert.equal(s.lives, 3);
  assert.equal(await page.locator('#livesBox').isVisible(), true);
  assert.equal(await page.locator('#bigBox').isVisible(), false);
  await step(page, 120);
  for (let k = 0; k < 3; k++) {
    await until(page, () => !__game.state.dead && __game.state.grounded, 200);
    await blockAhead(page, 5);
    await until(page, () => __game.state.dead || __game.state.mode === 'over' || __game.run().over, 300);
  }
  await until(page, () => __game.state.mode === 'over', 200);
  s = await state(page);
  assert.equal(s.lives, 0);
  assert.equal(await page.locator('#overTitle').textContent(), 'رقم قياسي جديد! 🏆');
  assert.deepEqual((await log(page)).slice(-1), ['end']);
  assert.ok((await stored(page)).best > 10);
  assert.deepEqual(await page.evaluate(() => ns.results), [], 'the endless run leaves the difficulty alone');
});

test('balls open with stars; the old save keeps its gems and best distance', async t => {
  const page = await game(t, { save: SAVE([3, 3, 3, 1]) });
  assert.equal(await page.locator('#ballNew').isVisible(), true);
  await page.locator('#btnBalls').click();
  assert.equal(await page.locator('#ballList [data-ball]:not([disabled])').count(), 3, '10 stars open three balls');
  await page.locator('#ballList [data-ball="lime"]').click();
  assert.equal((await stored(page)).ball, 'lime');
  await page.locator('#ballsBack').click();
  assert.equal(await page.locator('#ballNew').isVisible(), false);
  const old = await game(t, { save: { v: 1, best: 1834, gems: 420, owned: ['neon', 'lava'], skin: 'lava', runs: 12 } });
  const s = await old.evaluate(() => __game.save);
  assert.equal(s.gems, 420);
  assert.equal(s.best, 1834);
  assert.equal(s.coach, true);
  assert.equal(await old.locator('#btnEndless').isDisabled(), false);
  assert.match(await old.locator('#titleBest').textContent(), /1834/);
});

test('a full disk shows a warning that a retry clears', async t => {
  const page = await game(t, { save: SAVE([3, 3, 3]) });
  await page.evaluate(() => { ns.failSave = true; });
  await page.locator('#btnPlay').click();
  await page.evaluate(() => { __game.god = true; const r = __game.run(); r.d = r.len - 30; });
  await until(page, () => __game.state.mode === 'over', 600);
  assert.equal(await page.locator('.sg-save-status').isVisible(), true);
  await page.evaluate(() => { ns.failSave = false; });
  await page.locator('.sg-save-status button').click();
  assert.equal(await page.locator('.sg-save-status').getAttribute('data-state'), 'saved');
  assert.ok((await stored(page)).stars[3] > 0);
});

test('reduced motion: still pop-ups, no sparks or trail', async t => {
  const page = await game(t, { save: SAVE([1]), reducedMotion: 'reduce' });
  await page.locator('#btnPlay').click();
  assert.equal(await page.evaluate(() => getComputedStyle(document.getElementById('pop')).animationName), 'ns-pop-still');
  await step(page, 60);
  await page.evaluate(() => { const r = __game.run(), i = Math.floor(r.d / NS.TL) + 3; r.b.gems.push({ row: i, x: r.x, y: 0.6, big: true }); });
  await step(page, 40);
  assert.equal((await state(page)).big, 1);
  assert.equal(await page.evaluate(() => __game.sparks), 0);
});

test('every shader links during boot, not when ramps, pads, sparks or the finish first appear', async t => {
  const page = await game(t, { save: SAVE([3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3]) });
  const boot = await page.evaluate(() => ns.bootLinks);
  assert.ok(boot > 0);
  await page.evaluate(() => { __game.god = true; __game.start(11); });
  await step(page, 60 * 20);
  await page.evaluate(() => { const r = __game.run(); r.d = r.len - 20; });
  await until(page, () => __game.state.mode === 'over', 600);
  await page.evaluate(() => __game.start(0, 'endless'));
  await step(page, 60 * 3);
  assert.equal(await page.evaluate(() => ns.links), boot);
});

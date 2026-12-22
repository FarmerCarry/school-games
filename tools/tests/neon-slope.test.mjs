// منحدر النيون in real Chromium: a paused scene drawn once (and again only for a resize or a
// restored context), the first slope with its coach, a crash back to the gate, the finish and
// its stars, steering and jumping by keys and by the screen, the Neon Run with its shield,
// balls, the old saves, a full disk, reduced motion, shaders linked at boot, and no errors or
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
const SAVE = (stars = [], extra = {}) => ({ v: 3, stars: Array.from({ length: 15 }, (_, i) => stars[i] || 0), big: Array(15).fill(0), best: 0, gems: 0, ball: 'neon', coach: true, jumpCoach: true, ...extra });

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
  await page.goto(`${server.origin}/games/neon-slope/classic.html`);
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
// Plain tiles for the next rows, then a wall of red blocks across the slope `rows` ahead.
const wallAhead = (page, rows = 6) => page.evaluate(rows => {
  const r = __game.run(), i0 = Math.floor(r.d / NS.TL), i = i0 + rows;
  for (let k = i0; k <= i; k++) Object.assign(NS.rowAt(r, k), { m: 127, bl: [], mv: null, lz: null, ramp: 0, boost: 0, hole: false, big: -1 });
  NS.rowAt(r, i).bl = [0, 1, 2, 3, 4, 5, 6].map(c => ({ c, h: NS.TALL_H, low: false }));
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

test('the first slope: the coach, a crash back to the gate, and the finish with stars', async t => {
  const page = await game(t);
  assert.match(await page.locator('#playLabel').textContent(), /1-1/);
  assert.equal(await page.locator('#btnEndless').isDisabled(), true);
  await page.keyboard.press('Enter');
  let s = await state(page);
  assert.equal(s.mode, 'play', 'Enter plays');
  assert.equal(s.id, 'w1-1');
  assert.equal(s.coach, 1);
  assert.match(s.hint, /←/, 'the coach names the keys');
  assert.deepEqual(await log(page), ['tutorial:start', 'round:w1-1']);
  await page.keyboard.down('ArrowLeft');
  await step(page, 8);
  await page.keyboard.up('ArrowLeft');
  s = await state(page);
  assert.ok(s.x < -0.5, 'the left arrow steers left');
  await step(page, 2);
  assert.match((await state(page)).hint, /الجواهر/, 'then it asks for gems');
  // four gems in the ball's column end the coach
  await page.evaluate(() => { const r = __game.run(), i = Math.floor(r.d / NS.TL); for (let k = i + 2; k < i + 8; k++) NS.rowAt(r, k).gem |= 1 << NS.colOf(r.x); });
  await until(page, () => __game.state.coach === 0, 240);
  assert.equal((await log(page)).at(-1), 'tutorial:done');
  assert.equal((await stored(page)).coach, true);
  // a wall: the crash costs no run, the ball comes back at the last gate
  await wallAhead(page, 6);
  await until(page, () => __game.state.crashes > 0, 300);
  assert.equal((await state(page)).dead, true);
  assert.match(await page.locator('#pop').textContent(), /اصطدام/);
  await until(page, () => !__game.state.dead, 120);
  s = await state(page);
  assert.equal(s.checkpoint, 0);
  assert.ok(s.dist < 2, 'back at the start');
  assert.equal(s.mode, 'play', 'no game over');
  // through a gate, then on to the finish
  await page.evaluate(() => { __game.god = true; });
  await until(page, () => __game.state.checkpoint > 0, 60 * 40);
  assert.match(await page.locator('#pop2').textContent(), /حفظ/);
  await until(page, () => __game.state.mode === 'over', 60 * 60);
  s = await state(page);
  assert.equal(s.stars, s.big === 3 ? 3 : 2, 'the finish and at most one crash');
  assert.equal((await log(page)).at(-1), 'win');
  assert.equal(await page.locator('#overStars .on').count(), s.stars);
  assert.match(await page.locator('#overNews').textContent(), /المنحدر التالي/);
  assert.deepEqual(await page.evaluate(() => ns.results), [0.75]);
  assert.equal((await stored(page)).stars[0], s.stars);
  await page.keyboard.press('Enter');
  assert.equal((await state(page)).mode, 'over', 'a key does nothing for the first half second');
  await step(page, 40);
  await page.keyboard.press('Enter');
  s = await state(page);
  assert.equal(s.id, 'w1-2', 'Enter goes on to the next slope');
  assert.equal(s.coach, 0);
});

test('a jump hint before the first thing to jump, and Space jumps', async t => {
  const page = await game(t, { save: SAVE([1], { jumpCoach: false }) });
  await page.locator('#btnPlay').click();
  await step(page, 20);
  await page.evaluate(() => { const r = __game.run(), i = Math.floor(r.d / NS.TL) + 7; NS.rowAt(r, i).bl = [{ c: NS.colOf(r.x), h: NS.LOW_H, low: true }]; });
  await step(page, 2);
  assert.match((await state(page)).hint, /اقفز/);
  await page.keyboard.press('Space');
  await step(page, 2);
  assert.equal((await state(page)).jumps, 1);
  assert.equal((await state(page)).hint, '');
  assert.equal((await page.evaluate(() => __game.save)).jumpCoach, true);
  await page.keyboard.press('KeyR');
  assert.ok((await state(page)).dist < 1, 'R starts the slope again');
});

test('holding the left or the right of the screen steers; a tap in the middle jumps', async t => {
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
  await until(page, () => __game.state.grounded, 120);
  const jumps = (await state(page)).jumps;
  await page.mouse.click(480, 300);
  await step(page, 2);
  assert.equal((await state(page)).jumps, jumps + 1);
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
  assert.equal(await page.locator('#zones [data-slope]').count(), 15);
  await page.locator('#zones [data-slope="2"]').click();
  assert.equal((await state(page)).id, 'w1-3');
});

test('the Neon Run: a score, a shield that saves one crash, and a best kept', async t => {
  const page = await game(t, { save: SAVE([3, 2, 1]) });
  assert.equal(await page.locator('#btnEndless').isDisabled(), false);
  await page.locator('#btnEndless').click();
  let s = await state(page);
  assert.equal(s.id, 'endless');
  assert.equal(await page.locator('#scoreBox').isVisible(), true);
  assert.equal(await page.locator('#bigBox').isVisible(), false);
  assert.equal(await page.locator('#prog').isVisible(), false);
  await step(page, 120);
  await page.evaluate(() => { __game.run().shield = true; });
  await step(page, 2);
  assert.equal(await page.locator('#shieldBox').isVisible(), true);
  await wallAhead(page, 6);
  await until(page, () => !__game.state.shield, 300);
  assert.match(await page.locator('#pop').textContent(), /الدرع/);
  s = await state(page);
  assert.equal(s.mode, 'play');
  assert.equal(s.over, false);
  await step(page, 120);
  await wallAhead(page, 6);
  await until(page, () => __game.state.mode === 'over', 400);
  s = await state(page);
  assert.equal(await page.locator('#overTitle').textContent(), 'رقم جديد! 🏆');
  assert.equal((await log(page)).at(-1), 'end');
  assert.ok((await stored(page)).best > 30);
  assert.equal(await page.evaluate(() => ns.results.length), 1, 'the run has its own difficulty');
  await step(page, 40);
  await page.keyboard.press('KeyR');
  assert.equal((await state(page)).id, 'endless', 'R runs again');
});

test('balls open with stars; the old saves keep their stars, gems and best distance', async t => {
  const page = await game(t, { save: SAVE([3, 3, 3, 1]) });
  assert.equal(await page.locator('#ballNew').isVisible(), true);
  await page.locator('#btnBalls').click();
  assert.equal(await page.locator('#ballList [data-ball]:not([disabled])').count(), 3, '10 stars open three balls');
  await page.locator('#ballList [data-ball="lime"]').click();
  assert.equal((await stored(page)).ball, 'lime');
  await page.locator('#ballsBack').click();
  assert.equal(await page.locator('#ballNew').isVisible(), false);
  const v2 = await game(t, { save: { v: 2, stars: [3, 3, 2, 1, 0, 0, 0, 0, 0, 0, 0, 0], big: Array(12).fill(1), best: 640, gems: 99, ball: 'sun', coach: true } });
  const s2 = await v2.evaluate(() => __game.save);
  assert.deepEqual(s2.stars.slice(0, 5), [3, 3, 2, 1, 0]);
  assert.equal(s2.stars.length, 15);
  assert.equal(s2.ball, 'sun');
  assert.match(await v2.locator('#playLabel').textContent(), /2-2/);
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

test('reduced motion: still pop-ups, no sparks, no trail, no shake', async t => {
  const page = await game(t, { save: SAVE([1]), reducedMotion: 'reduce' });
  await page.locator('#btnPlay').click();
  assert.equal(await page.evaluate(() => getComputedStyle(document.getElementById('pop')).animationName), 'ns-pop-still');
  await step(page, 60);
  await page.evaluate(() => { const r = __game.run(), i = Math.floor(r.d / NS.TL) + 3; for (let k = i - 1; k <= i + 1; k++) Object.assign(NS.rowAt(r, k), { m: 127, bl: [], mv: null, lz: null, hole: false, ramp: 0 }); NS.rowAt(r, i).big = NS.colOf(r.x); });
  await step(page, 40);
  assert.equal((await state(page)).big, 1);
  assert.equal(await page.evaluate(() => __game.sparks), 0);
});

test('every shader links during boot, not when lasers, movers, sparks, shields or the finish first appear', async t => {
  const page = await game(t, { save: SAVE(Array(14).fill(3)) });
  const boot = await page.evaluate(() => ns.bootLinks);
  assert.ok(boot > 0);
  await page.evaluate(() => { __game.god = true; __game.start(13); });
  await step(page, 60 * 20);
  await page.evaluate(() => { const r = __game.run(); r.d = r.len - 20; });
  await until(page, () => __game.state.mode === 'over', 600);
  await page.evaluate(() => { __game.start(0, 'endless'); __game.run().shield = true; });
  await step(page, 60 * 3);
  assert.equal(await page.evaluate(() => ns.links), boot);
});

// عدّاء السكة in real Chromium: the first route with its coach, a bump and the step aside, the
// station and its stars, pause and restart, keys and swipes, the rocket handcar rush, the
// endless run with its shield, shirts and old saves, a full disk, reduced motion, shaders
// linked at boot, and no errors or network requests.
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

const KEY = 'sg:rail-rush:save';
const SAVE = (stars = [], extra = {}) => ({ v: 3, stars: Array.from({ length: 15 }, (_, i) => stars[i] || 0), tickets: Array(15).fill(0), best: 0, coins: 0, skin: 'orange', coach: true, ...extra });

// The game with its loop stepped by hand (and performance.now with it), every Kit.dda
// result and round outcome recorded, shader links counted, and a storage that can fail.
async function game(t, { save, reducedMotion = 'no-preference', dda = 0.3 } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 960, height: 540 }, reducedMotion });
  const errors = [], requests = [];
  ctx.on('page', page => {
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  });
  ctx.on('request', r => { if (!r.url().startsWith(server.origin + '/')) requests.push(r.url()); });
  t.after(async () => { await ctx.close(); assert.deepEqual(errors, [], 'no errors'); assert.deepEqual(requests, [], 'no network requests'); });
  await ctx.addInitScript(({ save, dda, KEY }) => {
    if (location.protocol !== 'http:') return;
    if (!sessionStorage.getItem('rr-seeded')) {
      sessionStorage.setItem('rr-seeded', '1');
      if (save !== undefined) localStorage.setItem(KEY, JSON.stringify(save));
    }
    let kit, game, now = 1000;
    Object.defineProperty(performance, 'now', { value: () => now });
    const rr = window.rr = { results: [], log: [], failSave: false, links: 0, bootLinks: -1 };
    Object.defineProperty(window, 'Kit', { configurable: true, get: () => kit, set(value) {
      kit = value;
      kit.loop = (update, render) => {
        rr.step = (n = 1) => { for (let i = 0; i < n; i++) { now += 1000 / 60; update(1 / 60); render(0); } };
        return { stop() {} };
      };
      const make = kit.dda;
      kit.dda = (slug, opts) => {
        const control = make.call(kit, slug, Object.assign({}, opts, { start: dda }));
        const result = control.result;
        control.result = outcome => { rr.results.push(outcome); return result.call(control, outcome); };
        return control;
      };
      const { round, end, tutorial } = kit.stats;
      let open = false;
      kit.stats.round = function (id) { if (open) rr.log.push('quit'); open = true; rr.log.push('round:' + id); return round.apply(this, arguments); };
      kit.stats.end = function (r) { if (open) rr.log.push(r); open = false; return end.apply(this, arguments); };
      kit.stats.tutorial = function (s) { rr.log.push('tutorial:' + s); return tutorial.apply(this, arguments); };
    } });
    Object.defineProperty(window, '__game', { configurable: true, get: () => game, set(value) { rr.bootLinks = rr.links; game = value; } });
    for (const type of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) {
      if (!type) continue;
      const link = type.prototype.linkProgram;
      type.prototype.linkProgram = function () { rr.links++; return link.apply(this, arguments); };
    }
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key) {
      if (key === KEY && window.rr && window.rr.failSave) throw new DOMException('Full storage fixture', 'QuotaExceededError');
      return write.apply(this, arguments);
    };
  }, { save, dda, KEY });
  const page = await ctx.newPage();
  await page.goto(`${server.origin}/games/rail-rush/classic.html`);
  await page.waitForFunction(() => window.__game && window.rr.step);
  return page;
}
const state = page => page.evaluate(() => __game.state);
const step = (page, n = 1) => page.evaluate(n => rr.step(n), n);
const stored = page => page.evaluate(KEY => JSON.parse(localStorage.getItem(KEY)), KEY);
const log = page => page.evaluate(() => rr.log);
// Steps frame by frame (inside the page) until fn() holds.
async function until(page, fn, max = 3600) {
  const ok = await page.evaluate(([src, max]) => {
    const fn = (0, eval)('(' + src + ')');
    for (let i = 0; i < max; i++) { if (fn()) return true; rr.step(1); }
    return fn();
  }, [fn.toString(), max]);
  if (!ok) assert.fail('timed out waiting for ' + fn);
}
// Clears the track ahead of the runner and puts one obstacle in its lane.
const put = (page, k, ahead = 14) => page.evaluate(([k, ahead]) => __game.put(k, ahead).z0, [k, ahead]);

test('the first route: the coach names the move, a bump trips the runner, the station gives stars', async t => {
  const page = await game(t);
  assert.match(await page.locator('#playLabel').textContent(), /1-1/);
  assert.equal(await page.locator('#endlessBtn').isDisabled(), true);
  await page.keyboard.press('Enter');
  let s = await state(page);
  assert.equal(s.mode, 'play');
  assert.equal(s.id, 'w1-1');
  assert.equal(s.coach, 1);
  assert.deepEqual(await log(page), ['tutorial:start', 'round:w1-1']);
  // crates in the runner's lane: the coach asks for another lane, and a lane change ends it
  await put(page, 'block', 20);
  await until(page, () => /المسار/.test(__game.state.hint), 200);
  await page.keyboard.press('ArrowLeft');
  await step(page, 2);
  assert.equal((await state(page)).hint, '');
  await step(page, 120);
  // a barrier: the coach says jump, and the jump clears it
  await put(page, 'low', 20);
  await until(page, () => /اقفز/.test(__game.state.hint), 200);
  await until(page, () => { const r = __game.run(), it = r.items.find(i => i.k === 'low' && !i.gone && i.z0 > r.dist); return !it || it.z0 - r.dist < r.speed * 0.2; }, 200);
  await page.keyboard.press('ArrowUp');
  await step(page, 60);
  assert.equal((await state(page)).hits, 0);
  // a crate in the way: a bump, a tip, and the run goes on
  await put(page, 'block', 12);
  await until(page, () => __game.state.hits > 0, 200);
  s = await state(page);
  assert.equal(s.mode, 'play');
  assert.match(await page.locator('#pop').textContent(), /اصطدام/);
  assert.match(s.hint, /المسار/);
  // on to the station
  await page.evaluate(() => { __game.god = true; });
  await until(page, () => __game.state.mode === 'over', 60 * 60);
  s = await state(page);
  assert.equal(s.stars, s.tickets === 3 ? 3 : 2, 'one bump still gives the second star');
  assert.deepEqual((await log(page)).slice(-2), ['win', 'tutorial:done']);
  assert.equal(await page.locator('#overStars .on').count(), s.stars);
  assert.match(await page.locator('#overNews').textContent(), /الطريق التالي/);
  assert.deepEqual(await page.evaluate(() => rr.results), [0.75]);
  const save = await stored(page);
  assert.equal(save.stars[0], s.stars);
  assert.equal(save.coach, true);
  await page.keyboard.press('Enter');
  assert.equal((await state(page)).mode, 'over', 'a key does nothing for the first half second');
  await step(page, 40);
  await page.keyboard.press('Enter');
  s = await state(page);
  assert.equal(s.id, 'w1-2');
  assert.equal(s.coach, 0);
});

test('arrows, WASD, swipes and a tap move the runner', async t => {
  const page = await game(t, { save: SAVE([1]) });
  await page.locator('#playBtn').click();
  await page.evaluate(() => { const r = __game.run(); r.items.length = 0; r.meter = -1e9; });
  await page.keyboard.press('ArrowLeft');
  assert.equal((await state(page)).lane, 0);
  await page.keyboard.press('KeyD');
  await page.keyboard.press('ArrowRight');
  assert.equal((await state(page)).lane, 2);
  await page.keyboard.press('Space');
  assert.equal((await state(page)).air, true);
  await step(page, 50);
  await page.keyboard.press('ArrowDown');
  assert.equal((await state(page)).slide, true);
  await step(page, 50);
  const swipe = async (dx, dy) => { await page.mouse.move(480, 300); await page.mouse.down(); await page.mouse.move(480 + dx, 300 + dy, { steps: 4 }); await page.mouse.up(); };
  await swipe(-120, 0);
  assert.equal((await state(page)).lane, 1);
  await swipe(0, 120);
  assert.equal((await state(page)).slide, true);
  await step(page, 50);
  await page.mouse.click(480, 300);
  assert.equal((await state(page)).air, true, 'a tap jumps');
  await step(page, 60);
  await page.keyboard.press('KeyR');
  assert.ok((await state(page)).dist < 1, 'R runs the route again');
});

test('pause, Escape, restart and leaving close the round as a quit', async t => {
  const page = await game(t, { save: SAVE([3, 3, 3]) });
  await page.locator('#playBtn').click();
  await step(page, 60);
  await page.keyboard.press('Escape');
  assert.equal((await state(page)).mode, 'pause');
  const d = (await state(page)).dist;
  await step(page, 60);
  assert.equal((await state(page)).dist, d, 'the pause freezes the run');
  await page.keyboard.press('Escape');
  assert.equal((await state(page)).mode, 'play');
  await page.locator('#pauseBtn').click();
  await page.locator('#restartBtn').click();
  assert.ok((await state(page)).dist < 1);
  await page.locator('#pauseBtn').click();
  await page.locator('#menuBtn').click();
  assert.equal(await page.locator('#map').isVisible(), true);
  assert.deepEqual(await log(page), ['round:w2-1', 'quit', 'round:w2-1', 'quit']);
  assert.equal(await page.locator('#towns [data-route]').count(), 15);
  assert.equal(await page.locator('#towns [data-route]:not([disabled])').count(), 4);
  await page.locator('#towns [data-route="2"]').click();
  assert.equal((await state(page)).id, 'w1-3');
});

test('a full rush meter launches the handcar over the crates', async t => {
  const page = await game(t, { save: SAVE([1]) });
  await page.locator('#playBtn').click();
  await step(page, 30);
  await page.evaluate(() => { const r = __game.run(); r.meter = 89; r.items.push({ k: 'coin', lane: r.lane, z0: r.dist + 4, z1: r.dist + 4, y: 0.9 }); r.items.sort((a, b) => a.z0 - b.z0); });
  await until(page, () => __game.state.rush, 120);
  assert.match(await page.locator('#pop').textContent(), /صاروخ/);
  assert.equal(await page.evaluate(() => document.body.classList.contains('rushing')), true);
  await put(page, 'block', 30);
  await step(page, 120);
  assert.equal((await state(page)).hits, 0);
  assert.ok((await state(page)).y > 4);
  await until(page, () => !__game.state.rush, 400);
  assert.equal(await page.evaluate(() => document.body.classList.contains('rushing')), false);
});

test('the endless run opens after 1-3: a shield saves one bump, the next ends it, the best is kept', async t => {
  const page = await game(t, { save: SAVE([3, 2, 1]) });
  assert.equal(await page.locator('#endlessBtn').isDisabled(), false);
  await page.locator('#endlessBtn').click();
  let s = await state(page);
  assert.equal(s.id, 'endless');
  assert.equal(await page.locator('#scoreBox').isVisible(), true);
  assert.equal(await page.locator('#prog').isVisible(), false);
  assert.equal(await page.locator('#ticketBox').isVisible(), false);
  await page.evaluate(() => { __game.god = true; });
  await step(page, 240);
  await page.evaluate(() => { __game.god = false; const r = __game.run(); r.shield = true; r.meter = -1e9; });
  await step(page, 2);
  assert.equal(await page.locator('#shieldBox').isVisible(), true);
  await put(page, 'block', 10);
  await until(page, () => !__game.state.shield, 200);
  assert.match(await page.locator('#pop').textContent(), /الدرع/);
  assert.equal((await state(page)).mode, 'play');
  await step(page, 120);
  await put(page, 'block', 10);
  await until(page, () => __game.state.mode === 'over', 300);
  assert.equal(await page.locator('#overTitle').textContent(), 'رقم قياسي جديد! 🏆');
  assert.equal((await log(page)).at(-1), 'end');
  assert.ok((await stored(page)).best > 30);
  assert.equal(await page.evaluate(() => rr.results.length), 1);
  await step(page, 40);
  await page.keyboard.press('KeyR');
  assert.equal((await state(page)).id, 'endless');
});

test('shirts open with stars; the old saves keep their stars and coins', async t => {
  const page = await game(t, { save: SAVE([3, 3, 3, 1]) });
  assert.equal(await page.locator('#skinNew').isVisible(), true);
  await page.locator('#skinBtn').click();
  assert.equal(await page.locator('#skinList [data-skin]:not([disabled])').count(), 3, '10 stars open three shirts');
  await page.locator('#skinList [data-skin="green"]').click();
  assert.equal((await stored(page)).skin, 'green');
  await page.locator('#skinsBack').click();
  assert.equal(await page.locator('#skinNew').isVisible(), false);
  const v2 = await game(t, { save: { v: 2, stars: [3, 3, 2, 1, 0, 0, 0, 0, 0, 0, 0, 0], tickets: Array(12).fill(1), best: 640, coins: 99, skin: 'blue', coach: true } });
  const s2 = await v2.evaluate(() => __game.save);
  assert.deepEqual(s2.stars.slice(0, 5), [3, 3, 2, 1, 0]);
  assert.equal(s2.stars.length, 15);
  assert.equal(s2.skin, 'blue');
  assert.match(await v2.locator('#playLabel').textContent(), /2-2/);
  assert.equal(await v2.locator('#endlessBtn').isDisabled(), false);
  const old = await game(t, { save: { coins: 420, tutorialDone: true } });
  const s1 = await old.evaluate(() => __game.save);
  assert.equal(s1.coins, 420);
  assert.equal(s1.coach, true);
});

test('a full disk shows a warning that a retry clears', async t => {
  const page = await game(t, { save: SAVE([3, 3, 3]) });
  await page.evaluate(() => { rr.failSave = true; });
  await page.locator('#playBtn').click();
  await page.evaluate(() => { __game.god = true; const r = __game.run(); r.dist = r.len - 20; });
  await until(page, () => __game.state.mode === 'over', 600);
  assert.equal(await page.locator('.sg-save-status').isVisible(), true);
  await page.evaluate(() => { rr.failSave = false; });
  await page.locator('.sg-save-status button').click();
  assert.equal(await page.locator('.sg-save-status').getAttribute('data-state'), 'saved');
  assert.ok((await stored(page)).stars[3] > 0);
});

test('reduced motion keeps pop-ups readable and skips the sparks and the shake', async t => {
  const page = await game(t, { save: SAVE([1]), reducedMotion: 'reduce' });
  await page.locator('#playBtn').click();
  assert.equal(await page.evaluate(() => getComputedStyle(document.getElementById('pop')).animationName), 'rr-pop-still');
  await step(page, 30);
  await put(page, 'block', 10);
  await until(page, () => __game.state.hits > 0, 200);
  assert.equal(await page.evaluate(() => __game.sparks), 0);
});

test('every shader links during boot, not when trains, ramps, the handcar or shields first appear', async t => {
  const page = await game(t, { save: SAVE(Array(14).fill(3)) });
  const boot = await page.evaluate(() => rr.bootLinks);
  assert.ok(boot > 0);
  await page.evaluate(() => { __game.god = true; __game.start(13); });
  await step(page, 60 * 15);
  await page.evaluate(() => { const r = __game.run(); r.meter = 89; r.items.push({ k: 'coin', lane: r.lane, z0: r.dist + 3, z1: r.dist + 3, y: 0.9 }); r.items.sort((a, b) => a.z0 - b.z0); });
  await step(page, 60 * 3);
  await page.evaluate(() => { const r = __game.run(); r.dist = r.len - 20; });
  await until(page, () => __game.state.mode === 'over', 600);
  await page.evaluate(() => { __game.start(0, 'endless'); __game.run().shield = true; });
  await step(page, 60 * 3);
  assert.equal(await page.evaluate(() => rr.links), boot);
});

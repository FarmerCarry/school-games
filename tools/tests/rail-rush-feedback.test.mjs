// عدّاء السكة in real Chromium: the first route with its coach, hearts and the step aside,
// a route won (stars, the next route, the map) and lost, pause and restart, swipes, the
// endless run, shirts, a full disk, reduced motion, shaders linked at boot, and no errors
// or network requests.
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
const SAVE = (stars = [], extra = {}) => ({ v: 2, stars: Array.from({ length: 12 }, (_, i) => stars[i] || 0), tickets: Array(12).fill(0), best: 0, coins: 0, skin: 'orange', coach: true, ...extra });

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
  await page.goto(`${server.origin}/games/rail-rush/`);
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
// Clears the track ahead of the runner and puts one obstacle there.
const put = (page, k, ahead = 14) => page.evaluate(([k, ahead]) => { const it = __game.put(k, ahead); return it.z0; }, [k, ahead]);
const clearAhead = page => page.evaluate(() => { const r = __game.run(); for (const it of r.items) if (it.z0 > r.dist - 2 && it.k !== 'coin') it.gone = true; });

test('the first route: a coach names the key for each obstacle, a hit costs one heart, the station gives stars', async t => {
  const page = await game(t);
  assert.equal(await page.locator('#title').isVisible(), true);
  assert.match(await page.locator('#playLabel').textContent(), /1-1/);
  assert.equal(await page.locator('#endlessBtn').isDisabled(), true, 'the endless run waits for town 1');
  await page.locator('#playBtn').click();
  let s = await state(page);
  assert.equal(s.mode, 'play');
  assert.equal(s.id, 'w1-1');
  assert.equal(s.coach, 1);
  assert.equal(s.hearts, 3);
  assert.deepEqual(await log(page), ['tutorial:start', 'round:w1-1']);
  assert.equal(await page.locator('#hint').isVisible(), false, 'nothing to say on an empty track');
  // a barrier: the coach says jump, and a jump clears it
  await clearAhead(page);
  await put(page, 'barrier', 14);
  await step(page, 6);
  assert.match(await page.locator('#hint').textContent(), /اقفز/);
  assert.equal(await page.locator('#hint').isVisible(), true);
  await until(page, () => { const r = __game.run(), b = r.items.find(it => it.k === 'barrier' && !it.gone); return b.z0 - r.dist < 3; }, 300);
  await page.keyboard.press('ArrowUp');
  await step(page, 2);
  assert.equal(await page.locator('#hint').isVisible(), false, 'the hint goes once the key is pressed');
  await step(page, 60);
  assert.equal((await state(page)).hits, 0);
  // a block: the coach says change lane; running into it costs a heart and steps aside
  await put(page, 'block', 12);
  await step(page, 4);
  assert.match(await page.locator('#hint').textContent(), /المسار/);
  const lane = (await state(page)).lane;
  await until(page, () => __game.state.hits > 0, 300);
  s = await state(page);
  assert.equal(s.hearts, 2);
  assert.notEqual(s.lane, lane, 'stepped aside');
  assert.equal(await page.locator('#hearts .off').count(), 1);
  assert.match(await page.locator('#pop').textContent(), /المسار/);
  // run on to the station without trouble
  await page.evaluate(() => { __game.god = true; });
  await until(page, () => __game.state.mode === 'over', 60 * 60);
  s = await state(page);
  assert.equal(s.stars, 2, 'a star for the station and one for a single hit');
  assert.deepEqual((await log(page)).slice(-2), ['win', 'tutorial:done']);
  assert.equal(await page.locator('#overStars .on').count(), 2);
  assert.match(await page.locator('#overNews').textContent(), /تذاكر|التذاكر/);
  assert.equal(await page.locator('#nextBtn').isVisible(), true);
  const save = await stored(page);
  assert.equal(save.stars[0], 2);
  assert.equal(save.coach, true);
  assert.deepEqual(await page.evaluate(() => rr.results), [0.8]);
  // the next route, and the title now offers it
  await page.locator('#nextBtn').click();
  assert.equal((await state(page)).id, 'w1-2');
  assert.equal((await state(page)).coach, 0, 'the coach only rides along once');
});

test('three hits end the run with a kind word, and trying again starts fresh', async t => {
  const page = await game(t, { save: SAVE([1]) });
  await page.locator('#playBtn').click();
  assert.equal((await state(page)).id, 'w1-2');
  for (let i = 0; i < 3; i++) {
    await clearAhead(page);
    await put(page, 'barrier', 12);
    await page.evaluate(i => { rr.want = i + 1; }, i);
    await until(page, () => __game.state.hits >= rr.want, 400);
    if (i < 2) await step(page, 110);
  }
  await until(page, () => __game.state.mode === 'over', 200);
  assert.equal(await page.locator('#overTitle').textContent(), 'كدت تصل! 💪');
  assert.match(await page.locator('#overNews').textContent(), /%/);
  assert.equal(await page.locator('#nextBtn').isVisible(), false);
  assert.deepEqual((await log(page)).slice(-1), ['lose']);
  assert.ok((await page.evaluate(() => rr.results))[0] <= 0.3);
  await page.keyboard.press('KeyR');
  // the result screen ignores keys for a moment; then R runs again
  await step(page, 40);
  await page.keyboard.press('KeyR');
  const s = await state(page);
  assert.equal(s.mode, 'play');
  assert.equal(s.hearts, 3);
  assert.ok(s.dist < 2);
});

test('pause freezes the run, Escape resumes, restart and the map close the round as a quit', async t => {
  const page = await game(t, { save: SAVE([3, 3, 3]) });
  await page.locator('#playBtn').click();
  await step(page, 60);
  await page.locator('#pauseBtn').click();
  const d = (await state(page)).dist;
  await step(page, 60);
  assert.equal((await state(page)).mode, 'pause');
  assert.equal((await state(page)).dist, d);
  await page.keyboard.press('Escape');
  await step(page, 30);
  assert.ok((await state(page)).dist > d);
  await page.keyboard.press('KeyP');
  await page.locator('#restartBtn').click();
  assert.ok((await state(page)).dist < 1);
  await page.locator('#pauseBtn').click();
  await page.locator('#menuBtn').click();
  assert.equal(await page.locator('#map').isVisible(), true);
  assert.deepEqual(await log(page), ['round:w2-1', 'quit', 'round:w2-1', 'quit']);
  // the map: three starred routes and the fourth open, the rest locked
  assert.equal(await page.locator('#towns [data-route]:not([disabled])').count(), 4);
  await page.locator('#towns [data-route="1"]').click();
  assert.equal((await state(page)).id, 'w1-2');
});

test('arrows, WASD and swipes steer; a tap jumps', async t => {
  const page = await game(t, { save: SAVE([1]) });
  await page.locator('#playBtn').click();
  await clearAhead(page);
  await page.keyboard.press('ArrowLeft');
  await step(page, 10);
  assert.equal((await state(page)).lane, -1);
  await page.keyboard.press('KeyD');
  await page.keyboard.press('ArrowRight');
  await step(page, 10);
  assert.equal((await state(page)).lane, 1);
  await page.keyboard.press('KeyW');
  await step(page, 6);
  assert.equal((await state(page)).air, true);
  await step(page, 40);
  await page.keyboard.press('KeyS');
  await step(page, 2);
  assert.equal((await state(page)).slide, true);
  await step(page, 60);
  const box = await page.locator('#gl').boundingBox();
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.move(cx - 120, cy + 6, { steps: 4 });
  await page.mouse.up();
  await step(page, 10);
  assert.equal((await state(page)).lane, 0, 'a swipe to the left');
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.up();
  await step(page, 4);
  assert.equal((await state(page)).air, true, 'a tap jumps');
});

test('the endless run opens after town 1, ends when the hearts are gone and keeps the best distance', async t => {
  const page = await game(t, { save: SAVE([3, 2, 1]) });
  assert.equal(await page.locator('#endlessBtn').isDisabled(), false);
  await page.locator('#endlessBtn').click();
  let s = await state(page);
  assert.equal(s.id, 'endless');
  assert.equal(await page.locator('#ticketBox').isVisible(), false);
  await step(page, 240);
  await page.evaluate(() => { const r = __game.run(); r.hearts = 1; });
  await clearAhead(page);
  await put(page, 'block', 10);
  await until(page, () => __game.state.mode === 'over', 600);
  s = await state(page);
  assert.ok(s.dist > 20);
  assert.equal(await page.locator('#overTitle').textContent(), 'رقم قياسي جديد! 🏆');
  assert.match(await page.locator('#oA').textContent(), /م$/);
  assert.deepEqual((await log(page)).slice(-1), ['end']);
  assert.equal((await stored(page)).best, Math.floor(s.dist));
  assert.deepEqual(await page.evaluate(() => rr.results), [], 'the endless run leaves the difficulty alone');
  await page.locator('#overMap').click();
  assert.equal(await page.locator('#title').isVisible(), true);
  assert.match(await page.locator('#titleBest').textContent(), new RegExp(String(Math.floor(s.dist))));
});

test('shirts open with stars and the choice is saved', async t => {
  const page = await game(t, { save: SAVE([3, 3, 2, 2]) });
  assert.equal(await page.locator('#skinNew').isVisible(), true, 'a dot says a new shirt waits');
  await page.locator('#skinBtn').click();
  assert.equal(await page.locator('#skinList [data-skin]:not([disabled])').count(), 3, '10 stars open orange, blue and green');
  await page.locator('#skinList [data-skin="green"]').click();
  assert.equal((await stored(page)).skin, 'green');
  assert.equal((await state(page)).skin, 'green');
  await page.locator('#skinsBack').click();
  assert.equal(await page.locator('#skinNew').isVisible(), false, 'seen now');
});

test('a full disk shows a warning that a retry clears', async t => {
  const page = await game(t, { save: SAVE([3, 3, 3]) });
  await page.evaluate(() => { rr.failSave = true; });
  await page.locator('#playBtn').click();
  await page.evaluate(() => { __game.god = true; });
  await until(page, () => __game.state.mode === 'over', 60 * 80);
  assert.equal(await page.locator('.sg-save-status').isVisible(), true);
  await page.evaluate(() => { rr.failSave = false; });
  await page.locator('.sg-save-status button').click();
  assert.equal(await page.locator('.sg-save-status').getAttribute('data-state'), 'saved');
  assert.equal(await page.locator('.sg-save-status button').isVisible(), false);
  assert.ok((await stored(page)).stars[3] > 0);
});

test('reduced motion keeps pop-ups readable and skips the sparks', async t => {
  const page = await game(t, { save: SAVE([1]), reducedMotion: 'reduce' });
  await page.locator('#playBtn').click();
  const pop = await page.evaluate(() => { const el = document.getElementById('pop'), cs = getComputedStyle(el); return { text: el.textContent, show: el.classList.contains('show'), animation: cs.animationName }; });
  assert.equal(pop.show, true);
  assert.equal(pop.text, 'إلى المحطة! 🚉');
  assert.equal(pop.animation, 'rr-pop-still', 'it stays still and readable, then fades');
  await step(page, 30);
  await clearAhead(page);
  await page.evaluate(() => { const r = __game.run(); r.items.push({ k: 'ticket', lane: r.lane, z0: r.dist + 6, z1: r.dist + 6, y: 1 }); r.items.sort((a, b) => a.z0 - b.z0); r.next = 0; });
  await step(page, 60);
  assert.equal((await state(page)).tickets, 1);
  assert.equal(await page.locator('#tickets .tk:not(.off)').count(), 1);
  assert.equal(await page.evaluate(() => __game.sparks), 0, 'no sparks');
});

test('every shader links during boot, not when trains, ramps, sparks or screens first appear', async t => {
  const page = await game(t, { save: SAVE([3, 3, 3, 3, 3, 3, 3, 3, 3]) });
  const boot = await page.evaluate(() => rr.bootLinks);
  assert.ok(boot > 0);
  await page.evaluate(() => __game.start(9));
  await page.evaluate(() => { __game.god = true; });
  await step(page, 60 * 20);
  await page.locator('#pauseBtn').click();
  await step(page, 5);
  await page.keyboard.press('Escape');
  await page.evaluate(() => __game.start(0, 'endless'));
  await step(page, 60 * 5);
  assert.equal(await page.evaluate(() => rr.links), boot);
});

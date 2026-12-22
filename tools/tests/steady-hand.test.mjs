// سلك الشرارة in real Chromium: the real mouse picks the spark up by touching it (no button)
// and walks it along the wire; a wall touch costs a battery cell and bounces the spark to the
// middle, an empty battery sends it to the last lantern; leaving the picture lets go safely;
// a whole wire to the lamp with stars, time, bolts and the gold-time crown; pause and restart;
// the arrow keys; the map and the spark colours; Wire Rush; saves (and a full disk, and the
// old saves), a new class at a shared PC, and no errors or network requests at any point.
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

const KEY = 'sg:steady-hand:save';
const SAVE = (open = 0, extra = {}) => ({ v: 3, stars: Array.from({ length: 30 }, (_, i) => (i < open ? 2 : 0)), bolts: [], best: [], crown: [], skin: 'sun', coach: true, last: 0, rush: 0, ...extra });

// The game with its frame loop stepped by hand, every Kit.dda result recorded, every round
// outcome logged, and a storage that can be told to fail.
async function game(t, { save, dda = 0.3, lastTs, size = [1280, 720] } = {}) {
  const ctx = await browser.newContext({ viewport: { width: size[0], height: size[1] }, reducedMotion: 'reduce' });
  const errors = [], requests = [];
  ctx.on('page', page => {
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  });
  ctx.on('request', r => { if (!r.url().startsWith(server.origin + '/')) requests.push(r.url()); });
  t.after(async () => { await ctx.close(); assert.deepEqual(errors, [], 'no errors'); assert.deepEqual(requests, [], 'no network requests'); });
  await ctx.addInitScript(({ save, dda, lastTs, KEY }) => {
    if (location.protocol !== 'http:') return;
    if (!sessionStorage.getItem('sh-seeded')) {
      sessionStorage.setItem('sh-seeded', '1');
      if (save !== undefined) localStorage.setItem(KEY, JSON.stringify(save));
      if (lastTs !== undefined) localStorage.setItem('sg:steady-hand:lastTs', JSON.stringify(lastTs));
    }
    let kit;
    const sh = window.sh = { results: [], log: [], failSave: false };
    Object.defineProperty(window, 'Kit', { configurable: true, get: () => kit, set(value) {
      kit = value;
      kit.loop = (update, render) => {
        sh.step = (n = 1, paint = true) => { for (let i = 0; i < n; i++) { update(1 / 60); if (paint) render(0); } };
        return { stop() {} };
      };
      const make = kit.dda;
      kit.dda = (slug, opts) => {
        const control = make.call(kit, slug, Object.assign({}, opts, { start: dda }));
        const result = control.result;
        control.result = outcome => { sh.results.push(outcome); return result.call(control, outcome); };
        return control;
      };
      const { round, end } = kit.stats;
      let open = false;
      kit.stats.round = function (id) { if (open) sh.log.push('quit'); open = true; sh.log.push('round:' + id); return round.apply(this, arguments); };
      kit.stats.end = function (r) { if (open) sh.log.push(r); open = false; return end.apply(this, arguments); };
    } });
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key) {
      if (key === KEY && window.sh && window.sh.failSave) throw new DOMException('Full storage fixture', 'QuotaExceededError');
      return write.apply(this, arguments);
    };
  }, { save, dda, lastTs, KEY });
  const page = await ctx.newPage();
  await page.goto(`${server.origin}/games/steady-hand/classic.html`);
  await page.waitForFunction(() => window.__game && window.sh.step);
  return page;
}
const state = page => page.evaluate(() => __game.state);
const step = (page, n = 1) => page.evaluate(n => sh.step(n), n);
const stored = page => page.evaluate(KEY => JSON.parse(localStorage.getItem(KEY)), KEY);
const log = page => page.evaluate(() => sh.log);
const pagePoint = (page, x, y) => page.evaluate(([x, y]) => __game.point(x, y), [x, y]);
// Moves the real mouse along the centre line from arc length a to b, a frame every few moves.
async function along(page, a, b, gap = 10, per = 2) {
  const pts = await page.evaluate(([a, b, gap]) => {
    const out = [];
    for (let s = a; s <= b; s += gap) { const p = __game.at(s); out.push(__game.point(p.x, p.y)); }
    return out;
  }, [a, b, gap]);
  for (let i = 0; i < pts.length; i++) {
    await page.mouse.move(pts[i].x, pts[i].y);
    if (i % per === per - 1 || i === pts.length - 1) await step(page);
  }
}
async function onSpark(page) {
  const sp = (await state(page)).spark, p = await pagePoint(page, sp.x, sp.y);
  await page.mouse.move(p.x, p.y);
  await step(page);
}

// Pushes the real mouse out through the wall next to the spark until it touches.
async function touchWall(page) {
  const out = await page.evaluate(() => { const w = __game.world(), a = __game.at(w.s), p = SH.at(w.L, w.s); return __game.point(a.x + p.nx * (w.L.hw + 40), a.y + p.ny * (w.L.hw + 40)); });
  const before = (await state(page)).touches;
  await page.mouse.move(out.x, out.y, { steps: 4 });
  for (let i = 0; i < 10 && (await state(page)).touches === before; i++) await step(page);
}
const toCard = async (page, id) => { for (let i = 0; i < 60 && (await state(page)).screen !== id; i++) await step(page, 5); };

test('the title waits; Play goes straight to wire 1-1 on a first visit; the coach shows the way; the spark waits for the mouse', async t => {
  const page = await game(t);
  assert.equal((await state(page)).screen, 'title');
  assert.equal(await page.locator('#btnRush').isDisabled(), true, 'Wire Rush opens after 1-3');
  await page.mouse.move(640, 650);
  await step(page, 60);
  assert.equal((await state(page)).screen, 'title', 'moving the mouse does not start');
  await page.locator('#btnPlay').click();
  let s = await state(page);
  assert.deepEqual([s.screen, s.id, s.coach, s.atStart, s.cells], ['play', '1-1', 1, true, 3]);
  assert.deepEqual(await log(page), ['round:L1']);
  assert.ok(s.spark.x > 1000, 'the spark starts on the right');
  await step(page, 120);
  s = await state(page);
  assert.equal(s.atStart, true, 'nothing moves the spark by itself');
  assert.equal(s.clock, 0, 'the clock waits for the first touch');
  await onSpark(page);
  s = await state(page);
  assert.equal(s.held, true, 'touching the spark picks it up, no button needed');
  assert.equal(s.coach, 2, 'the coach now points to the lamp');
  const from = s.best;
  await along(page, from, from + 400);
  s = await state(page);
  assert.ok(s.best > from + 350 && s.touches === 0, 'it follows the mouse along the wire');
  assert.ok(s.cp >= 1, 'a lantern lit');
  assert.ok(s.clock > 0, 'the clock runs');
  assert.equal(s.coach, 0, 'the first lantern ends the coach');
  assert.equal((await stored(page)).coach, true);
});

test('touching an edge: bzzt, one battery cell, the spark bounces to the middle; an empty battery sends it to the lantern', async t => {
  const page = await game(t, { save: SAVE(0) });
  await page.locator('#btnPlay').click();
  await onSpark(page);
  await along(page, 0, 380);
  let s = await state(page);
  const cp = s.cp, best = s.best;
  assert.ok(cp >= 1);
  await touchWall(page);
  s = await state(page);
  assert.deepEqual([s.touches, s.cells], [1, 2]);
  await step(page, 40);
  s = await state(page);
  assert.equal(s.wait, true, 'it waits to be picked up again');
  assert.ok(s.best >= best - 1 && Math.abs(s.spark.x - (await page.evaluate(() => __game.world().x))) < 1);
  const mid = await page.evaluate(() => { const w = __game.world(); return SH.nearest(w.L, w.x, w.y, w.i, 8).d; });
  assert.ok(mid < 1, 'right in the middle of the tube, not sent back');
  for (const n of [2, 3]) {
    await step(page, 40);
    await onSpark(page);
    await step(page, 40);
    await touchWall(page);
    assert.equal((await state(page)).touches, n);
  }
  await step(page, 50);
  s = await state(page);
  assert.equal(s.wait, true);
  assert.equal(s.cells, 3, 'a full battery again');
  const lantern = await page.evaluate(cp => __game.world().L.cps[cp], cp);
  assert.ok(Math.hypot(s.spark.x - lantern.x, s.spark.y - lantern.y) < 1, 'at the last lantern');
  await onSpark(page);
  assert.equal((await state(page)).held, true);
});

test('leaving the game picture or rushing far ahead lets go safely, right where the spark is', async t => {
  const page = await game(t, { save: SAVE(0) });
  await page.locator('#btnPlay').click();
  await onSpark(page);
  await along(page, 0, 200);
  let s = await state(page);
  const at = s.spark;
  await page.mouse.move(5, 5);
  await step(page, 5);
  s = await state(page);
  assert.equal(s.wait, true);
  assert.equal(s.touches, 0);
  assert.deepEqual(s.spark, at);
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await step(page);
  assert.equal((await state(page)).screen, 'pause', 'a lost focus pauses');
});

test('a whole wire: the lamp lights; stars, time, bolts and the crown are saved; Enter plays the next wire, R this one again', async t => {
  const page = await game(t, { save: SAVE(0) });
  await page.locator('#btnPlay').click();
  const len = await page.evaluate(() => __game.world().L.len);
  await onSpark(page);
  await along(page, 0, len + 10);
  let s = await state(page);
  assert.equal(s.done, true);
  assert.deepEqual(await log(page), ['round:L1', 'win'], 'the win counts the moment the lamp lights');
  const saved = await stored(page);
  assert.equal(saved.stars[0], 3);
  assert.ok(saved.best[0] > 0 && saved.best[0] === Math.round(s.clock * 10) / 10);
  assert.equal(saved.crown[0], s.clock <= s.par, 'the crown for beating the gold time');
  await toCard(page, 'result');
  s = await state(page);
  assert.equal(s.screen, 'result');
  assert.equal(await page.locator('#resStars .on').count(), 3);
  assert.equal(await page.locator('#resTouch').textContent(), '0');
  assert.match(await page.locator('#resBolts').textContent(), /^[0-3]\/3$/);
  assert.equal(await page.locator('#resCrown').evaluate(e => e.classList.contains('won')), s.crown);
  assert.deepEqual(await page.evaluate(() => sh.results), [1]);
  await page.keyboard.press('Enter');
  assert.equal((await state(page)).screen, 'result', 'Enter waits a moment so a held key cannot skip the card');
  await step(page, 40);
  await page.keyboard.press('KeyR');
  assert.deepEqual([(await state(page)).screen, (await state(page)).id], ['play', '1-1']);
  await page.keyboard.press('Escape');
  await page.locator('#btnHome').click();
  assert.equal((await state(page)).screen, 'map');
  await page.locator('[data-level="1"]').click();
  assert.equal((await state(page)).id, '1-2');
});

test('P, Esc and the button pause; moving parts freeze; Resume, and Restart puts the spark back at the start', async t => {
  const page = await game(t, { save: SAVE(12) });
  await page.locator('#btnMap').click();
  await page.locator('[data-level="12"]').click();
  assert.equal((await state(page)).id, '3-1');
  await onSpark(page);
  await along(page, 0, 120);
  await page.keyboard.press('KeyP');
  let s = await state(page);
  assert.equal(s.screen, 'pause');
  assert.equal(s.wait, true, 'pausing lets go of the spark');
  const frozen = s.time;
  await step(page, 60);
  assert.equal((await state(page)).time, frozen, 'nothing moves while paused');
  await page.keyboard.press('Escape');
  assert.equal((await state(page)).screen, 'play');
  await page.locator('#btnPause').click();
  await page.locator('#btnRestart').click();
  s = await state(page);
  assert.deepEqual([s.screen, s.atStart, s.touches, s.cells], ['play', true, 0, 3]);
  assert.deepEqual(await log(page), ['round:L13', 'quit', 'round:L13']);
});

test('the arrow keys walk the spark too', async t => {
  const page = await game(t, { save: SAVE(0) });
  await page.locator('#btnPlay').click();
  const x0 = (await state(page)).spark.x;
  await page.keyboard.down('ArrowLeft');
  await step(page, 40);
  await page.keyboard.up('ArrowLeft');
  const s = await state(page);
  assert.ok(s.spark.x < x0 - 100, 'moved left, along the first wire');
  assert.equal(s.held, true);
  assert.ok(s.dragged > 100);
});

test('the map opens beaten wires only; spark colours open with stars and the spark wears the pick', async t => {
  const page = await game(t, { save: SAVE(5) }); // 10 stars
  assert.equal(await page.locator('#skinsNew').isVisible(), true);
  await page.locator('#btnMap').click();
  assert.equal(await page.locator('[data-level]:not([disabled])').count(), 6);
  await page.keyboard.press('Escape');
  await page.locator('#btnSkins').click();
  assert.equal(await page.locator('.skin:not([disabled])').count(), 2);
  await page.locator('[data-skin="mint"]').click();
  assert.equal((await stored(page)).skin, 'mint');
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#skinsNew').isVisible(), false);
});

test('Wire Rush: opens after 1-3, waits for the spark, scrolls by itself, ends after three touches; R races again', async t => {
  const page = await game(t, { save: SAVE(3) });
  assert.equal(await page.locator('#btnRush').isDisabled(), false);
  await page.locator('#btnRush').click();
  let s = await state(page);
  assert.deepEqual([s.screen, s.mode, s.id, s.rush.mode], ['play', 'rush', 'rush', 'ready']);
  assert.deepEqual(await log(page), ['round:rush']);
  await step(page, 60);
  assert.equal((await state(page)).rush.cam, 0, 'it waits for the spark');
  await onSpark(page);
  s = await state(page);
  assert.equal(s.rush.mode, 'run');
  // follow the wire with the real mouse for a few seconds
  for (let k = 0; k < 30; k++) {
    const p = await page.evaluate(() => { const r = __game.rushWorld(), w = SH.wire(r, SH.rushD(r, r.x)); return __game.point(r.x, w.y); });
    await page.mouse.move(p.x, p.y);
    await step(page, 6);
  }
  s = await state(page);
  assert.ok(s.rush.cam > 300 && s.rush.metres > 5 && s.touches === 0, JSON.stringify(s.rush));
  assert.ok(s.dragged > 0);
  // let go of the mouse: the wire runs away
  await page.mouse.move(5, 5);
  // only the last frame is painted: software rendering on a slow CI machine makes each one costly
  await page.evaluate(() => { for (let i = 0; i < 1600 && !__game.state.rush.over; i++) sh.step(1, false); sh.step(1); });
  s = await state(page);
  assert.equal(s.rush.over, true);
  assert.deepEqual(await log(page), ['round:rush', 'end']);
  await toCard(page, 'over');
  assert.equal((await state(page)).screen, 'over');
  assert.equal(await page.locator('#overScore').textContent(), String(s.rush.score));
  assert.equal((await stored(page)).rush, s.rush.score);
  await step(page, 40);
  await page.keyboard.press('KeyR');
  s = await state(page);
  assert.deepEqual([s.screen, s.mode, s.rush.mode], ['play', 'rush', 'ready']);
});

test('saves come back after a reload; a full disk warns and Retry writes it; a new class starts from 1-1; old saves keep their stars', async t => {
  const page = await game(t, { save: SAVE(3, { last: 3 }) });
  assert.equal(await page.locator('#playLabel').textContent(), 'المرحلة 1-4');
  await page.evaluate(() => { sh.failSave = true; });
  await page.locator('#btnPlay').click();
  const len = await page.evaluate(() => __game.world().L.len);
  await onSpark(page);
  await along(page, 0, len + 10);
  assert.equal(await page.locator('.sg-save-status').isVisible(), true);
  await page.evaluate(() => { sh.failSave = false; });
  await page.locator('.sg-save-status button').click();
  assert.equal((await stored(page)).stars[3], 3);
  await page.reload();
  await page.waitForFunction(() => window.__game && window.sh.step);
  assert.equal(await page.locator('#playLabel').textContent(), 'المرحلة 1-5');
  // a PC whose last save is from before this class period plays from the first wire
  const fresh = await game(t, { save: SAVE(8), lastTs: 1 });
  await fresh.evaluate(() => Kit.period.mark(Date.now()));
  await fresh.reload();
  await fresh.waitForFunction(() => window.__game && window.sh.step);
  assert.equal(await fresh.locator('#playLabel').textContent(), 'المرحلة 1-1');
  assert.equal((await fresh.evaluate(KEY => JSON.parse(localStorage.getItem(KEY)), KEY)).stars[7], 2, 'the stars stay');
  // a save from before this rebuild keeps its stars and colour
  const old = await game(t, { save: { v: 2, stars: Array.from({ length: 30 }, (_, i) => (i < 7 ? 3 : 0)), flies: [1], best: [9.9], skin: 'mint', coach: true, last: 6 } });
  assert.equal(await old.locator('#titleStars').textContent(), '21⭐');
  assert.equal(await old.locator('#btnRush').isDisabled(), false);
  assert.equal((await old.evaluate(() => __game.save)).skin, 'mint');
});

test('the game picture fits a small screen and a touch screen picks the spark up with a finger', async t => {
  const page = await game(t, { save: SAVE(0), size: [800, 450] });
  await page.locator('#btnPlay').click();
  const sp = (await state(page)).spark, p = await pagePoint(page, sp.x, sp.y);
  assert.ok(p.x > 0 && p.x < 800 && p.y > 0 && p.y < 450);
  await page.evaluate(({ x, y }) => {
    const c = document.getElementById('game'), o = { pointerType: 'touch', clientX: x, clientY: y, bubbles: true, buttons: 1, pressure: 0.5 };
    c.dispatchEvent(new PointerEvent('pointerdown', o));
    c.dispatchEvent(new PointerEvent('pointermove', o));
  }, p);
  await step(page);
  assert.equal((await state(page)).held, true);
  await page.evaluate(({ x, y }) => document.getElementById('game').dispatchEvent(new PointerEvent('pointerup', { pointerType: 'touch', clientX: x, clientY: y, bubbles: true })), p);
  await step(page);
  assert.equal((await state(page)).held, false, 'lifting the finger lets go');
});

// ابحث وكبّر in real Chromium: the lens follows the real mouse and the wheel zooms it; a click
// under the lens finds a thing (it flies to the tray), a look-alike or an empty spot is a
// miss; a whole round wins at once and the card waits a moment; pause freezes the moving
// things; hints recharge; the arrow keys and Space play too; the map, the sticker album,
// saves (and a full disk), a new class at a shared PC, and no errors or network requests.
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

const KEY = 'sg:seek-zoom:save';
const SAVE = (open = 0, extra = {}) => ({ v: 2, stars: Array.from({ length: 16 }, (_, i) => (i < open ? 2 : 0)), best: [], coach: true, stickers: [], ...extra });

// The game with its frame loop stepped by hand, every Kit.dda result recorded, every round
// outcome logged, and a storage that can be told to fail.
async function game(t, { save, dda = 0.3, lastTs } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce' });
  const errors = [], requests = [];
  ctx.on('page', page => {
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  });
  ctx.on('request', r => { if (!r.url().startsWith(server.origin + '/')) requests.push(r.url()); });
  t.after(async () => { await ctx.close(); assert.deepEqual(errors, [], 'no errors'); assert.deepEqual(requests, [], 'no network requests'); });
  await ctx.addInitScript(({ save, dda, lastTs, KEY }) => {
    if (location.protocol !== 'http:') return;
    if (!sessionStorage.getItem('sz-seeded')) {
      sessionStorage.setItem('sz-seeded', '1');
      if (save !== undefined) localStorage.setItem(KEY, JSON.stringify(save));
      if (lastTs !== undefined) localStorage.setItem('sg:seek-zoom:lastTs', JSON.stringify(lastTs));
    }
    let kit;
    const sz = window.sz = { results: [], log: [], failSave: false };
    Object.defineProperty(window, 'Kit', { configurable: true, get: () => kit, set(value) {
      kit = value;
      kit.loop = (update, render) => {
        sz.step = (n = 1) => { for (let i = 0; i < n; i++) { update(1 / 60); render(0); } };
        return { stop() {} };
      };
      const make = kit.dda;
      kit.dda = (slug, opts) => {
        const control = make.call(kit, slug, Object.assign({}, opts, { start: dda }));
        const result = control.result;
        control.result = outcome => { sz.results.push(outcome); return result.call(control, outcome); };
        return control;
      };
      const { round, end } = kit.stats;
      let open = false;
      kit.stats.round = function (id) { if (open) sz.log.push('quit'); open = true; sz.log.push('round:' + id); return round.apply(this, arguments); };
      kit.stats.end = function (r) { if (open) sz.log.push(r); open = false; return end.apply(this, arguments); };
    } });
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key) {
      if (key === KEY && window.sz && window.sz.failSave) throw new DOMException('Full storage fixture', 'QuotaExceededError');
      return write.apply(this, arguments);
    };
  }, { save, dda, lastTs, KEY });
  const page = await ctx.newPage();
  await page.goto(`${server.origin}/games/seek-zoom/`);
  await page.waitForFunction(() => window.__game && window.sz.step);
  return page;
}
const state = page => page.evaluate(() => __game.state);
const step = (page, n = 1) => page.evaluate(n => sz.step(n), n);
const stored = page => page.evaluate(KEY => JSON.parse(localStorage.getItem(KEY)), KEY);
const log = page => page.evaluate(() => sz.log);
const toPage = (page, x, y) => page.evaluate(([x, y]) => __game.point(x, y), [x, y]);
// Moves the real mouse onto target i (where it is now) and clicks.
async function find(page, i) {
  const t = await page.evaluate(i => __game.target(i), i);
  const p = await toPage(page, t.x, t.y);
  await page.mouse.move(p.x, p.y, { steps: 2 });
  await page.mouse.down(); await page.mouse.up();
  await step(page);
}
async function findAll(page) {
  const n = (await state(page)).total;
  for (let i = 0; i < n; i++) if (!(await page.evaluate(i => __game.target(i).got, i))) await find(page, i);
}

test('the title waits; Play opens round 1-1 on a first visit with the coach; the lens follows the mouse and the wheel zooms', async t => {
  const page = await game(t);
  assert.equal((await state(page)).screen, 'title');
  await page.mouse.move(400, 600);
  await page.mouse.wheel(0, -100);
  await step(page, 30);
  assert.equal((await state(page)).screen, 'title', 'the mouse does not start a round');
  await page.locator('#btnPlay').click();
  let s = await state(page);
  assert.deepEqual([s.screen, s.id, s.coach, s.total, s.found, s.lens.z], ['play', '1-1', 1, 4, 0, s.zmin]);
  assert.deepEqual(await log(page), ['round:w1-1']);
  await step(page, 60);
  const still = (await state(page)).lens;
  assert.deepEqual((await state(page)).lens, still, 'the lens waits for the player');
  const p = await toPage(page, 300, 250);
  await page.mouse.move(p.x, p.y, { steps: 4 });
  await step(page);
  s = await state(page);
  assert.deepEqual([s.lens.x, s.lens.y], [300, 250]);
  assert.equal(s.coach, 2, 'after looking around, the coach says to click');
  await page.mouse.wheel(0, -100); await step(page);
  await page.mouse.wheel(0, -100); await step(page);
  assert.equal((await state(page)).lens.z, 2.8);
  for (let i = 0; i < 6; i++) { await page.mouse.wheel(0, -100); await step(page); }
  assert.equal((await state(page)).lens.z, s.zmax, 'no further than the most');
  await page.keyboard.press('Minus');
  assert.equal((await state(page)).lens.z, 2.8, 'the - key zooms out');
  const low = await toPage(page, 640, 700);
  await page.mouse.move(low.x, low.y);
  assert.equal((await state(page)).lens.y, 720 - 112, 'the lens stays above the tray');
  await find(page, 0);
  s = await state(page);
  assert.deepEqual([s.found, s.wrong, s.coach], [1, 0, 0], 'the first find ends the coach');
  assert.equal((await stored(page)).coach, true);
});

test('a look-alike or an empty spot is a miss; a whole round wins at once; Enter waits, then plays the next round', async t => {
  const page = await game(t, { save: SAVE(1) });
  await page.locator('#btnMap').click();
  await page.locator('[data-round="1"]').click();
  let s = await state(page);
  assert.deepEqual([s.id, s.total], ['1-2', 5]);
  const twin = await page.evaluate(() => { const w = __game.world(); return w.decoys.find(d => w.targets.some(t => t.kind === d.kind)); });
  const tp = await toPage(page, twin.x, twin.y);
  await page.mouse.click(tp.x, tp.y); await step(page);
  const empty = await page.evaluate(() => {
    const w = __game.world();
    for (let y = 100; y < 600; y += 7) for (let x = 20; x < 1260; x += 7)
      if ([...w.decoys, ...w.targets].every(o => Math.hypot(o.x - x, o.y - y) > o.r + 30)) return { x, y };
  });
  const ep = await toPage(page, empty.x, empty.y);
  await page.mouse.click(ep.x, ep.y); await step(page);
  s = await state(page);
  assert.deepEqual([s.found, s.wrong, s.moves], [0, 2, 2]);
  await findAll(page);
  s = await state(page);
  assert.equal(s.done, true);
  assert.equal(s.stars, 3, 'two misses still give three stars');
  assert.deepEqual(await log(page), ['round:w1-2', 'win'], 'the win counts the moment the last thing is found');
  const saved = await stored(page);
  assert.equal(saved.stars[1], 3);
  assert.equal(saved.stickers.length, 5, 'every thing found is a sticker');
  assert.deepEqual(await page.evaluate(() => sz.results), [1]);
  for (let i = 0; i < 40 && (await state(page)).screen !== 'result'; i++) await step(page, 5);
  assert.equal((await state(page)).screen, 'result');
  assert.equal(await page.locator('#resStars .on').count(), 3);
  assert.equal(await page.locator('#resWrong').textContent(), '2');
  assert.equal(await page.locator('#resNews').isVisible(), true);
  await page.keyboard.press('Enter');
  assert.equal((await state(page)).screen, 'result', 'Enter waits a moment so a held key cannot skip the card');
  await step(page, 40); // the card waits 0.6 s of game time
  await page.keyboard.press('Enter');
  s = await state(page);
  assert.deepEqual([s.screen, s.id], ['play', '1-3']);
});

test('P, Esc and the button pause; time and moving things freeze; Restart is a fresh round at the lowest zoom', async t => {
  const page = await game(t, { save: SAVE(3) });
  await page.locator('#btnMap').click();
  await page.locator('[data-round="3"]').click();
  let s = await state(page);
  assert.equal(s.id, '1-4');
  assert.ok(s.movers.length >= 1, 'round 4 has moving things');
  await step(page, 30);
  const moved = (await state(page)).movers;
  assert.notDeepEqual(moved, s.movers, 'they move');
  await find(page, 0);
  await page.mouse.wheel(0, -100); await step(page);
  await page.keyboard.press('KeyP');
  s = await state(page);
  assert.equal(s.screen, 'pause');
  await step(page, 60);
  const after = await state(page);
  assert.deepEqual([after.time, after.movers], [s.time, s.movers], 'nothing moves while paused');
  await page.keyboard.press('Escape');
  assert.equal((await state(page)).screen, 'play');
  await page.locator('#btnPause').click();
  await page.locator('#btnRestart').click();
  s = await state(page);
  assert.deepEqual([s.screen, s.found, s.moves, s.lens.z, s.time], ['play', 0, 0, s.zmin, 0]);
  assert.deepEqual(await log(page), ['round:w1-4', 'quit', 'round:w1-4']);
});

test('hints recharge: the bulb fills, H draws a circle round a thing still to find, then it fills again', async t => {
  const page = await game(t, { save: SAVE(2) });
  await page.locator('#btnMap').click();
  await page.locator('[data-round="2"]').click();
  assert.equal((await state(page)).hintReady, false);
  assert.equal(await page.locator('#btnHint').isDisabled(), true);
  await page.keyboard.press('KeyH');
  assert.equal((await state(page)).hint, null, 'not ready yet');
  await step(page, 5 * 60 + 2);
  assert.equal((await state(page)).hintReady, true);
  await page.locator('#btnHint').click();
  const s = await state(page);
  assert.equal(s.hints, 1);
  const t0 = await page.evaluate(i => __game.target(i), s.hint.index);
  assert.ok(Math.hypot(t0.x - s.hint.x, t0.y - s.hint.y) + t0.r <= s.hint.r + 0.5, 'the circle holds it');
  assert.equal(s.hintReady, false);
  await step(page, 4 * 60 + 5);
  assert.equal((await state(page)).hint, null, 'the circle fades');
  await find(page, s.hint.index);
  assert.equal((await state(page)).found, 1);
});

test('the arrow keys move the lens and Space looks under it', async t => {
  const page = await game(t, { save: SAVE(0) });
  await page.locator('#btnPlay').click();
  const x0 = (await state(page)).lens.x;
  await page.keyboard.down('ArrowRight');
  await step(page, 30);
  await page.keyboard.up('ArrowRight');
  let s = await state(page);
  assert.ok(s.lens.x > x0 + 150, 'moved right');
  // steer onto the first thing with the keys
  for (let k = 0; k < 400; k++) {
    s = await state(page);
    const t0 = await page.evaluate(() => __game.target(0));
    const dx = t0.x - s.lens.x, dy = t0.y - s.lens.y;
    if (Math.abs(dx) < 8 && Math.abs(dy) < 8) break;
    const keys = [];
    if (dx > 7) keys.push('ArrowRight'); else if (dx < -7) keys.push('ArrowLeft');
    if (dy > 7) keys.push('ArrowDown'); else if (dy < -7) keys.push('ArrowUp');
    for (const key of keys) await page.keyboard.down(key);
    await step(page);
    for (const key of keys) await page.keyboard.up(key);
  }
  await page.keyboard.press('Space');
  s = await state(page);
  assert.deepEqual([s.found, s.wrong], [1, 0]);
});

test('the map opens rounds one by one; the album shows the stickers found and the new ones', async t => {
  const page = await game(t, { save: SAVE(5, { stickers: ['cat', 'fish', 'rocket'] }) });
  assert.equal(await page.locator('#titleStickers').textContent(), '3/27');
  assert.equal(await page.locator('#albumNew').isVisible(), true);
  await page.locator('#btnMap').click();
  assert.equal(await page.locator('[data-round]:not([disabled])').count(), 6);
  await page.keyboard.press('Escape');
  await page.locator('#btnAlbum').click();
  assert.equal(await page.locator('#album canvas').count(), 27);
  assert.equal(await page.locator('#album canvas.new').count(), 3);
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#albumNew').isVisible(), false, 'seen');
});

test('saves come back after a reload; a full disk warns and Retry writes it; a new class starts from 1-1', async t => {
  const page = await game(t, { save: SAVE(2) });
  assert.equal(await page.locator('#playLabel').textContent(), 'الحديقة \u20661-3\u2069');
  await page.evaluate(() => { sz.failSave = true; });
  await page.locator('#btnPlay').click();
  await findAll(page);
  assert.equal(await page.locator('.sg-save-status').isVisible(), true);
  await page.evaluate(() => { sz.failSave = false; });
  await page.locator('.sg-save-status button').click();
  assert.ok((await stored(page)).stars[2] >= 1);
  await page.reload();
  await page.waitForFunction(() => window.__game && window.sz.step);
  assert.equal(await page.locator('#playLabel').textContent(), 'الحديقة \u20661-4\u2069');
  const fresh = await game(t, { save: SAVE(8), lastTs: 1 });
  await fresh.evaluate(() => Kit.period.mark(Date.now()));
  await fresh.reload();
  await fresh.waitForFunction(() => window.__game && window.sz.step);
  assert.equal(await fresh.locator('#playLabel').textContent(), 'الحديقة \u20661-1\u2069');
  assert.equal((await fresh.evaluate(KEY => JSON.parse(localStorage.getItem(KEY)), KEY)).stars[7], 2, 'the stars stay');
});

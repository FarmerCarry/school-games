// سلك الشرارة in real Chromium: the real mouse picks the spark up by touching it (no button),
// walks it along the wire, a wall touch sends it back to the lantern, leaving the picture
// lets go safely, a whole level to the lamp, pause and restart, the arrow keys, the map and
// the spark colours, saves (and a full disk), a new class at a shared PC, and no errors or
// network requests at any point.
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
const SAVE = (open = 0, extra = {}) => ({ v: 2, stars: Array.from({ length: 30 }, (_, i) => (i < open ? 2 : 0)), flies: [], best: [], skin: 'sun', coach: true, last: 0, ...extra });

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
        sh.step = (n = 1) => { for (let i = 0; i < n; i++) { update(1 / 60); render(0); } };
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
  await page.goto(`${server.origin}/games/steady-hand/`);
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

test('the title waits; Play goes straight to wire 1-1 on a first visit; the coach shows the way; the spark waits for the mouse', async t => {
  const page = await game(t);
  assert.equal((await state(page)).screen, 'title');
  await page.mouse.move(640, 650);
  await step(page, 60);
  assert.equal((await state(page)).screen, 'title', 'moving the mouse does not start');
  await page.locator('#btnPlay').click();
  let s = await state(page);
  assert.deepEqual([s.screen, s.id, s.coach, s.atStart], ['play', '1-1', 1, true]);
  assert.deepEqual(await log(page), ['round:L1']);
  await step(page, 120);
  s = await state(page);
  assert.equal(s.atStart, true, 'nothing moves the spark by itself');
  await onSpark(page);
  s = await state(page);
  assert.equal(s.held, true, 'touching the spark picks it up, no button needed');
  assert.equal(s.coach, 2, 'the coach now points to the lamp');
  const from = s.best;
  await along(page, from, from + 400);
  s = await state(page);
  assert.ok(s.best > from + 350 && s.touches === 0, 'it follows the mouse along the wire');
  assert.ok(s.cp >= 1, 'a lantern lit');
  assert.equal(s.coach, 0, 'the first lantern ends the coach');
  assert.equal((await stored(page)).coach, true);
});

test('touching an edge: bzzt, and the spark flies back to the last lantern to be picked up again', async t => {
  const page = await game(t, { save: SAVE(0) });
  await page.locator('#btnPlay').click();
  await onSpark(page);
  await along(page, 0, 380);
  let s = await state(page);
  const cp = s.cp;
  assert.ok(cp >= 1);
  const out = await page.evaluate(() => { const w = __game.world(), a = __game.at(w.s); return __game.point(a.x, a.y + w.L.hw + 40); });
  await page.mouse.move(out.x, out.y, { steps: 4 });
  await step(page, 8);
  s = await state(page);
  assert.equal(s.touches, 1);
  await step(page, 50);
  s = await state(page);
  assert.equal(s.wait, true, 'back, waiting');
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
  await page.mouse.move(5, 5); // over the page outside the picture's track, far away
  await step(page, 5);
  s = await state(page);
  assert.equal(s.wait, true);
  assert.equal(s.touches, 0);
  assert.deepEqual(s.spark, at);
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await step(page);
  assert.equal((await state(page)).screen, 'pause', 'a lost focus pauses');
});

test('a whole level: the lamp lights, stars, time and fireflies are saved; Enter plays the next level, R this one again', async t => {
  const page = await game(t, { save: SAVE(0) });
  await page.locator('#btnPlay').click();
  const len = await page.evaluate(() => __game.world().L.len);
  await onSpark(page);
  await along(page, 0, len + 10);
  let s = await state(page);
  assert.equal(s.done, true);
  assert.deepEqual(await log(page), ['round:L1', 'win'], 'the win counts the moment the lamp lights');
  assert.equal((await stored(page)).stars[0], 3);
  for (let i = 0; i < 40 && (await state(page)).screen !== 'result'; i++) await step(page, 5);
  s = await state(page);
  assert.equal(s.screen, 'result');
  assert.equal(await page.locator('#resStars .on').count(), 3);
  assert.equal(await page.locator('#resTouch').textContent(), '0');
  assert.deepEqual(await page.evaluate(() => sh.results), [1]);
  await page.keyboard.press('Enter');
  assert.equal((await state(page)).screen, 'result', 'Enter waits a moment so a held key cannot skip the card');
  await step(page, 40); // the card waits 0.6 s of game time
  await page.keyboard.press('KeyR');
  assert.deepEqual([(await state(page)).screen, (await state(page)).id], ['play', '1-1']);
  await page.keyboard.press('Escape');
  await page.locator('#btnHome').click();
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
  assert.deepEqual([s.screen, s.atStart, s.touches], ['play', true, 0]);
  assert.deepEqual(await log(page), ['round:L13', 'quit', 'round:L13']);
});

test('the arrow keys walk the spark too', async t => {
  const page = await game(t, { save: SAVE(0) });
  await page.locator('#btnPlay').click();
  const x0 = (await state(page)).spark.x;
  await page.keyboard.down('ArrowRight');
  await step(page, 40);
  await page.keyboard.up('ArrowRight');
  const s = await state(page);
  assert.ok(s.spark.x > x0 + 100, 'moved right');
  assert.equal(s.held, true);
});

test('the map opens beaten levels only; spark colours open with stars and the spark wears the pick', async t => {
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

test('saves come back after a reload; a full disk warns and Retry writes it; a new class starts from 1-1', async t => {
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
});

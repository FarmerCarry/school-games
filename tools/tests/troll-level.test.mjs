// المراحل الماكرة in real Chromium: the coach and a first level won with the keyboard, a trick
// death, the hint on the second one and the skip after five, pause / restart / the level map,
// saves (a full disk, the old game's save, a new class), a still screen that draws nothing,
// levels from every world won in the page, the on-screen buttons, and no errors or network.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { launchChromium } from '../browser.mjs';
import { startTestServer } from '../test-server.mjs';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const root = process.env.SG_ROOT ? path.resolve(repo, process.env.SG_ROOT) : repo;
// The recorded solutions (a dev file the page itself does not load).
const SOLUTIONS = (() => {
  const ctx = { SL: {} };
  vm.runInNewContext(fs.readFileSync(path.join(repo, 'games/troll-level/solutions.js'), 'utf8'), Object.assign(ctx, { window: ctx }));
  return ctx.SL.SOLUTIONS;
})();
let browser, server;
before(async () => { server = await startTestServer(root); browser = await launchChromium(); });
after(async () => { await browser?.close(); await server?.close(); });

const KEY = 'sg:troll-level:save';
const SAVE = (stars = [], extra = {}) => ({ v: 2, stars: Array.from({ length: 30 }, (_, i) => stars[i] || 0), coach: true, ...extra });

// The game with its frame loop stepped by hand, every Kit.dda result recorded, every round
// outcome logged, the drawing on the game canvas counted, and a storage that can fail.
async function game(t, { save, old, dda = 0.5, lastTs, touch = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce', hasTouch: touch });
  const errors = [], requests = [];
  ctx.on('page', page => {
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  });
  ctx.on('request', r => { if (!r.url().startsWith(server.origin + '/')) requests.push(r.url()); });
  t.after(async () => { await ctx.close(); assert.deepEqual(errors, [], 'no errors'); assert.deepEqual(requests, [], 'no network requests'); });
  await ctx.addInitScript(({ save, old, dda, lastTs, KEY }) => {
    if (location.protocol !== 'http:') return;
    if (!sessionStorage.getItem('sl-seeded')) {
      sessionStorage.setItem('sl-seeded', '1');
      if (save !== undefined) localStorage.setItem(KEY, JSON.stringify(save));
      if (old) for (const k in old) localStorage.setItem('sg:troll-level:' + k, JSON.stringify(old[k]));
      if (lastTs !== undefined) localStorage.setItem('sg:troll-level:lastTs', JSON.stringify(lastTs));
    }
    let kit;
    const sl = window.sl = { results: [], log: [], failSave: false, draws: 0 };
    Object.defineProperty(window, 'Kit', { configurable: true, get: () => kit, set(value) {
      kit = value;
      kit.loop = (update, render) => {
        sl.step = (n = 1) => { for (let i = 0; i < n; i++) { update(1 / 60); render(0); } };
        return { stop() {} };
      };
      const make = kit.dda;
      kit.dda = (slug, opts) => {
        const control = make.call(kit, slug, Object.assign({}, opts, { start: dda }));
        const result = control.result;
        control.result = outcome => { sl.results.push(outcome); return result.call(control, outcome); };
        return control;
      };
      const { round, end } = kit.stats;
      let open = false;
      kit.stats.round = function (id) { if (open) sl.log.push('quit'); open = true; sl.log.push('round:' + id); return round.apply(this, arguments); };
      kit.stats.end = function (r) { if (open) sl.log.push(r); open = false; return end.apply(this, arguments); };
    } });
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key) {
      if (key === KEY && window.sl && window.sl.failSave) throw new DOMException('Full storage fixture', 'QuotaExceededError');
      return write.apply(this, arguments);
    };
    const proto = CanvasRenderingContext2D.prototype;
    for (const m of ['drawImage', 'fillRect', 'fillText']) {
      const f = proto[m];
      proto[m] = function () { if (this.canvas && this.canvas.id === 'cv') sl.draws++; return f.apply(this, arguments); };
    }
  }, { save, old, dda, lastTs, KEY });
  const page = await ctx.newPage();
  await page.goto(`${server.origin}/games/troll-level/`);
  await page.waitForFunction(() => window.__game && window.sl.step);
  return page;
}
const state = page => page.evaluate(() => __game.state);
const player = page => page.evaluate(() => __game.player);
const step = (page, n = 1) => page.evaluate(n => sl.step(n), n);
const stored = page => page.evaluate(KEY => JSON.parse(localStorage.getItem(KEY)), KEY);
const log = page => page.evaluate(() => sl.log);
async function until(page, fn, max = 900) {
  for (let i = 0; i < max; i += 5) {
    if (await page.evaluate(fn)) return;
    await step(page, 5);
  }
  assert.fail('timed out waiting for ' + fn);
}
// Plays a recorded solution with real key presses (L/R/J held for so many frames).
const KEYS = { L: 'ArrowLeft', R: 'ArrowRight', J: 'ArrowUp' };
async function play(page, solution, watch) {
  const held = new Set();
  for (const tok of solution.trim().split(/\s+/)) {
    const [, keys, n] = /^([LRJN]+)(\d+)$/.exec(tok);
    const want = new Set([...keys].map(k => KEYS[k]).filter(Boolean));
    for (const k of [...held]) if (!want.has(k)) { await page.keyboard.up(k); held.delete(k); }
    for (const k of want) if (!held.has(k)) { await page.keyboard.down(k); held.add(k); }
    await step(page, +n);
    if (watch) await watch();
  }
  for (const k of held) await page.keyboard.up(k);
}

test('the coach walks a first-timer through 1-1, won with the keyboard for three stars', async t => {
  const page = await game(t);
  assert.equal(await page.evaluate(() => __game.mode), 'title');
  assert.match(await page.locator('#play-label').textContent(), /1-1/);
  await page.keyboard.press('Enter');
  let s = await state(page);
  assert.equal(s.mode, 'play');
  assert.equal(s.id, '1-1');
  assert.equal(s.coach, 1, 'the coach is on for a first-timer');
  assert.deepEqual(await log(page), ['round:w1-1']);
  await play(page, SOLUTIONS['1-1']);
  s = await state(page);
  assert.equal(s.won, true);
  assert.equal(s.coin, true);
  assert.equal(s.coachStep, 3, 'ran, went far and jumped');
  assert.deepEqual(await log(page), ['round:w1-1', 'win']);
  assert.deepEqual(await page.evaluate(() => sl.results), [1]);
  await until(page, () => __game.mode === 'win');
  s = await state(page);
  assert.equal(s.stars, 3);
  assert.match(await page.locator('#w-title').textContent(), /مذهل/);
  assert.equal(await page.locator('#w-r2').getAttribute('class'), 'ok');
  const saved = await stored(page);
  assert.equal(saved.stars[0], 3);
  assert.equal(saved.coins[0], true);
  assert.equal(saved.coach, true);
  assert.equal(saved.best[0], 0);
  await page.locator('#btn-next').click();
  s = await state(page);
  assert.equal(s.id, '1-2');
  assert.equal(s.coach, 0);
  assert.deepEqual(await log(page), ['round:w1-1', 'win', 'round:w1-2']);
});

test('a trick death sends the player back, the second one shows a hint, five offer the skip', async t => {
  const page = await game(t, { save: SAVE([3, 3]) });
  await page.evaluate(() => __game.start(2));
  let s = await state(page);
  assert.equal(s.id, '1-3');
  const start = await player(page);
  await page.keyboard.down('ArrowRight');
  await until(page, () => __game.state.deaths === 1, 300);
  await page.keyboard.up('ArrowRight');
  assert.equal((await player(page)).dead, true);
  assert.ok((await state(page)).fired > 0, 'the hidden spikes popped up');
  await until(page, () => !__game.player.dead, 120);
  const back = await player(page);
  assert.equal(back.x, start.x);
  assert.equal((await state(page)).fired, 0, 'the trick waits again');
  assert.equal((await state(page)).hint, '', 'no hint after one death');
  await page.keyboard.down('ArrowRight');
  await until(page, () => __game.state.deaths === 2, 300);
  s = await state(page);
  assert.match(s.hint, /💡/, 'the second death by the same trick shows a hint');
  assert.equal(s.skip, false);
  assert.equal(await page.locator('#btnSkipHud').isHidden(), true);
  await until(page, () => __game.state.deaths === 5, 900);
  await page.keyboard.up('ArrowRight');
  await step(page, 1);
  assert.equal((await state(page)).skip, true);
  assert.equal(await page.locator('#btnSkipHud').isVisible(), true);
  await page.keyboard.press('KeyS');
  s = await state(page);
  assert.equal(s.id, '1-4');
  assert.equal(s.deaths, 0);
  const saved = await stored(page);
  assert.equal(saved.skipped[2], true);
  assert.equal(saved.deaths, 5);
  assert.deepEqual(await page.evaluate(() => sl.results), [0.1]);
  assert.deepEqual(await log(page), ['round:w1-3', 'quit', 'round:w1-4']);
  await page.keyboard.press('Escape');
  await page.locator('#btn-p-levels').click();
  assert.match(await page.locator('#worlds .lvl').nth(2).textContent(), /⏭/, 'the map shows the skip');
  assert.equal(await page.locator('#worlds .lvl').nth(3).isDisabled(), false, 'the next level is open');
});

test('pause, resume, restart and the level map; a quit is logged once', async t => {
  const page = await game(t, { save: SAVE() });
  await page.locator('#btn-play').click();
  await page.keyboard.down('ArrowRight');
  await step(page, 20);
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(() => __game.mode), 'pause');
  assert.match(await page.locator('#p-info').textContent(), /1-1/);
  const x = (await player(page)).x;
  await step(page, 30);
  assert.equal((await player(page)).x, x, 'nothing moves while paused');
  await page.keyboard.up('ArrowRight');
  await page.keyboard.press('KeyP');
  assert.equal(await page.evaluate(() => __game.mode), 'play');
  await step(page, 10);
  assert.ok((await player(page)).vx < 100, 'the arrow let go while paused is not stuck');
  await page.keyboard.press('Escape');
  await page.locator('#btn-restart').click();
  assert.equal(await page.evaluate(() => __game.mode), 'play');
  assert.ok((await player(page)).x < x, 'back at the start');
  await page.keyboard.press('KeyR');
  assert.deepEqual(await log(page), ['round:w1-1', 'quit', 'round:w1-1', 'quit', 'round:w1-1']);
  await page.locator('#btn-pause').click();
  await page.locator('#btn-p-levels').click();
  assert.equal(await page.evaluate(() => __game.mode), 'select');
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(() => __game.mode), 'title');
  assert.deepEqual(await log(page), ['round:w1-1', 'quit', 'round:w1-1', 'quit', 'round:w1-1', 'quit']);
  assert.deepEqual(await page.evaluate(() => sl.results), [], 'a quit is not a lost level');
});

test('saves: a full disk warns and Retry writes it; the old game keeps its skins; a new class starts at 1-1', async t => {
  const page = await game(t, { save: SAVE() });
  await page.evaluate(() => { sl.failSave = true; });
  await page.locator('#btn-play').click();
  await play(page, SOLUTIONS['1-1']);
  await until(page, () => __game.mode === 'win');
  assert.equal(await page.locator('.sg-save-status').isVisible(), true);
  await page.evaluate(() => { sl.failSave = false; });
  await page.locator('.sg-save-status button').click();
  assert.equal((await stored(page)).stars[0], 3);

  // the old game: 24 stars across its levels, the cat worn
  const old = await game(t, { old: { stars: [3, 3, 3, 3, 3, 3, 3, 2, 1], skin: 'cat', total: 40 } });
  const s = await old.evaluate(() => __game.save);
  assert.deepEqual(s.kept, ['blob', 'party', 'shades', 'cat']);
  assert.equal(s.skin, 'cat');
  assert.equal(s.coach, true, 'no coach for an old player');
  assert.equal(s.deaths, 40);
  assert.equal(s.stars.reduce((a, b) => a + b, 0), 0, 'the new levels start unplayed');
  assert.match(await old.locator('#play-label').textContent(), /1-1/);
  await old.locator('#btn-skins').click();
  assert.equal(await old.locator('#skins .skin').nth(3).isDisabled(), false, 'the cat is still open');
  assert.equal(await old.locator('#skins .skin').nth(4).isDisabled(), true, 'the ninja is not');

  // a new class period on a shared PC: Play starts at 1-1, Continue offers the old place
  const fresh = await game(t, { save: SAVE([3, 3, 3]), lastTs: 1 });
  assert.match(await fresh.locator('#play-label').textContent(), /1-4/);
  await fresh.evaluate(() => Kit.period.mark(Date.now()));
  await fresh.reload();
  await fresh.waitForFunction(() => window.__game && window.sl.step);
  assert.match(await fresh.locator('#play-label').textContent(), /1-1/);
  assert.equal(await fresh.locator('#btnResumeLevel').isVisible(), true);
  assert.match(await fresh.locator('#btnResumeLevel').textContent(), /1-4/);
  await fresh.locator('#btnResumeLevel').click();
  assert.equal((await state(fresh)).id, '1-4');
  assert.equal((await fresh.evaluate(KEY => JSON.parse(localStorage.getItem(KEY)), KEY)).stars[2], 3, 'the stars stay');
});

test('a still screen draws nothing until the window changes size', async t => {
  const page = await game(t, { save: SAVE() });
  await page.locator('#btn-play').click();
  await step(page, 5);
  await page.keyboard.press('Escape');
  await step(page, 2);
  await page.evaluate(() => { sl.draws = 0; });
  await step(page, 30);
  assert.equal(await page.evaluate(() => sl.draws), 0, 'the pause screen is not redrawn');
  await page.setViewportSize({ width: 1000, height: 600 });
  await page.waitForFunction(() => { sl.step(1); return sl.draws > 0; });
  await page.locator('#btn-p-levels').click();
  await step(page, 2);
  await page.evaluate(() => { sl.draws = 0; });
  await step(page, 30);
  assert.equal(await page.evaluate(() => sl.draws), 0, 'nor the level map');
});

test('a level from every world is won in the page; on the moon the player walks on the ceiling', async t => {
  const page = await game(t, { save: SAVE() });
  for (const id of ['2-3', '3-6', '4-5', '5-2', '5-6']) {
    const i = await page.evaluate(id => SL.LEVELS.findIndex(l => l.id === id), id);
    await page.evaluate(i => __game.start(i), i);
    const gravs = new Set();
    await play(page, SOLUTIONS[id], async () => { const p = await player(page); if (p) gravs.add(p.grav); });
    const s = await state(page);
    assert.equal(s.won, true, id + ' won');
    assert.equal(s.coin, true, id + ' with the star coin');
    assert.equal(s.deaths, 0, id + ' without a death');
    if (id[0] === '5') assert.ok(gravs.has(-1), id + ' flips');
    await until(page, () => __game.mode === 'win' || __game.mode === 'end');
  }
  assert.equal(await page.evaluate(() => __game.mode), 'end', 'the last level ends the game');
  assert.match(await page.locator('#e-stars').textContent(), /15\/90/);
});

test('touch: the on-screen buttons appear after a touch, run, jump and let go on pause', async t => {
  const page = await game(t, { save: SAVE(), touch: true });
  await page.locator('#btn-play').click();
  assert.equal(await page.locator('#t-jump').isHidden(), true, 'no buttons for a mouse');
  await page.touchscreen.tap(640, 300);
  assert.equal(await page.locator('#t-jump').isVisible(), true);
  await step(page, 30);
  const x0 = (await player(page)).x;
  await page.locator('#t-right').dispatchEvent('pointerdown', { pointerType: 'touch', pointerId: 7, isPrimary: true });
  await step(page, 30);
  assert.ok((await player(page)).x > x0 + 60, 'runs right');
  await page.locator('#t-jump').dispatchEvent('pointerdown', { pointerType: 'touch', pointerId: 8, isPrimary: false });
  await step(page, 4);
  assert.ok((await player(page)).vy < 0, 'jumps');
  await page.locator('#t-jump').dispatchEvent('pointerup', { pointerType: 'touch', pointerId: 8 });
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#t-right').getAttribute('class'), 'tbtn', 'a pause lets go of the button');
  assert.equal(await page.locator('#t-jump').isHidden(), true);
  await page.keyboard.press('Escape');
  await step(page, 60);
  assert.equal((await player(page)).vx, 0, 'not still running');
});

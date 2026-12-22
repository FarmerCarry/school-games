// المراحل الماكرة in real Chromium: the coach and a first level won with the keyboard and the
// prank for three stars; tricks that kill, the glasses after two, the hint after three and the skip
// after six; pause / restart / the level map; saves (a full disk, the 30-level save, the first
// version's save, a new class); a still screen that draws nothing; a level from every world won in
// the page up to the end; the on-screen buttons; and no errors or network.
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
// The recorded runs (a dev file the page itself does not load), by level id: [door run, prank run].
const RUNS = (() => {
  const ctx = {};
  ctx.window = ctx;
  vm.createContext(ctx);
  for (const f of ['engine.js', 'levels.js', 'solutions.js']) vm.runInContext(fs.readFileSync(path.join(repo, 'games/troll-level', f), 'utf8'), ctx);
  const out = {};
  ctx.SL.LEVELS.forEach((l, i) => { out[l.id] = ctx.SL.RUNS[i]; });
  return out;
})();
let browser, server;
before(async () => { server = await startTestServer(root); browser = await launchChromium(); });
after(async () => { await browser?.close(); await server?.close(); });

const KEY = 'sg:troll-level:save';
const SAVE = (stars = [], extra = {}) => ({ v: 3, stars: Array.from({ length: 24 }, (_, i) => stars[i] || 0), best: Array(24).fill(-1), coach: true, ...extra });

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
  await page.goto(`${server.origin}/games/troll-level/classic.html`);
  await page.waitForFunction(() => window.__game && window.sl.step);
  return page;
}
const state = page => page.evaluate(() => __game.state);
const player = page => page.evaluate(() => __game.player);
const step = (page, n = 1) => page.evaluate(n => sl.step(n), n);
const stored = page => page.evaluate(KEY => JSON.parse(localStorage.getItem(KEY)), KEY);
const log = page => page.evaluate(() => sl.log);
async function until(page, fn, max = 1800) {
  for (let i = 0; i < max; i += 5) {
    if (await page.evaluate(fn)) return;
    await step(page, 5);
  }
  assert.fail('timed out waiting for ' + fn);
}
// Plays a recorded run ("frames keys" steps: r right, l left, j jump) with real key presses.
const KEYS = { r: 'ArrowRight', l: 'ArrowLeft', j: 'ArrowUp' };
async function play(page, run) {
  const held = new Set();
  for (const tok of run.trim().split(/\s+/)) {
    const [, n, keys] = /^(\d+)([rlj]*)$/.exec(tok);
    const want = new Set([...keys].map(k => KEYS[k]));
    for (const k of [...held]) if (!want.has(k)) { await page.keyboard.up(k); held.delete(k); }
    for (const k of want) if (!held.has(k)) { await page.keyboard.down(k); held.add(k); }
    await step(page, +n);
  }
  for (const k of held) await page.keyboard.up(k);
}

test('the coach walks a first-timer through 1-1, won with the keyboard and the prank for three stars', async t => {
  const page = await game(t);
  assert.equal(await page.evaluate(() => __game.mode), 'title');
  assert.match(await page.locator('#play-label').textContent(), /1-1/);
  await page.keyboard.press('Enter');
  let s = await state(page);
  assert.equal(s.mode, 'play');
  assert.equal(s.id, '1-1');
  assert.equal(s.coach, true, 'the coach is on for a first-timer');
  assert.deepEqual(await log(page), ['round:L1-1']);
  await play(page, RUNS['1-1'][1]);
  s = await state(page);
  assert.equal(s.won, true);
  assert.equal(s.pranked, true);
  assert.equal(s.troll, 'wet', 'the troll got the bucket');
  assert.equal(s.coachStep, 2, 'walked and jumped');
  assert.deepEqual(await log(page), ['round:L1-1', 'win']);
  assert.deepEqual(await page.evaluate(() => sl.results), [1]);
  await until(page, () => __game.mode === 'win');
  s = await state(page);
  assert.equal(s.stars, 3);
  assert.match(await page.locator('#w-title').textContent(), /مقلب كامل/);
  for (const id of ['#w-r1', '#w-r2', '#w-r3']) assert.equal(await page.locator(id).getAttribute('class'), 'ok', id);
  const saved = await stored(page);
  assert.equal(saved.v, 3);
  assert.equal(saved.stars[0], 3);
  assert.equal(saved.coach, true);
  assert.equal(saved.best[0], 0);
  assert.equal(saved.pranks, 1);
  await page.keyboard.press('Enter');
  assert.equal((await state(page)).mode, 'win', 'Enter waits a moment before the next level');
  await step(page, 40);
  await page.keyboard.press('Enter');
  s = await state(page);
  assert.equal(s.id, '1-2');
  assert.equal(s.coach, false);
  assert.deepEqual(await log(page), ['round:L1-1', 'win', 'round:L1-2']);
});

test('tricks kill and send the hero back; glasses after two, the hint after three, the skip after six', async t => {
  const page = await game(t, { save: SAVE([3]) });
  await page.locator('#btn-play').click();
  assert.equal((await state(page)).id, '1-2');
  await page.keyboard.down('ArrowRight');
  await until(page, () => __game.state.deaths >= 1);
  let s = await state(page);
  assert.equal(s.troll, 'laugh', 'the troll laughs');
  assert.ok(s.bubble, 'and says something');
  await until(page, () => __game.state.deaths >= 2);
  await page.keyboard.up('ArrowRight');
  await until(page, () => !__game.player.dead);
  s = await state(page);
  assert.equal(s.canPeek, true);
  assert.equal(s.hint, false);
  await page.keyboard.down('ArrowDown');
  await page.keyboard.down('ArrowRight');
  const x0 = (await player(page)).x;
  await step(page, 30);
  assert.equal((await state(page)).peek, true, 'the glasses are on');
  assert.equal((await player(page)).x, x0, 'the hero stands still to look');
  await page.keyboard.up('ArrowDown');
  await until(page, () => __game.state.deaths >= 3);
  assert.equal((await state(page)).hint, true, 'the hint after three');
  assert.equal(await page.locator('#btn-skip-hud').isHidden(), true);
  await until(page, () => __game.state.deaths >= 6);
  await page.keyboard.up('ArrowRight');
  assert.equal(await page.locator('#btn-skip-hud').isVisible(), true, 'the skip after six');
  await page.keyboard.press('KeyK');
  s = await state(page);
  assert.equal(s.id, '1-3');
  assert.deepEqual(await log(page), ['round:L1-2', 'quit', 'round:L1-3']);
  assert.deepEqual(await page.evaluate(() => sl.results), [0.1]);
  const saved = await stored(page);
  assert.deepEqual(saved.skips, [1]);
  assert.equal(saved.stars[1], 0);
  assert.ok(saved.deaths >= 6);
});

test('pause, resume, restart and the level map; a quit is logged once', async t => {
  const page = await game(t, { save: SAVE([3, 2]) });
  await page.locator('#btn-play').click();
  assert.equal((await state(page)).id, '1-3');
  await page.keyboard.down('ArrowRight');
  await step(page, 30);
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(() => __game.mode), 'pause');
  await page.keyboard.up('ArrowRight');
  const x = (await player(page)).x;
  await step(page, 30);
  assert.equal((await player(page)).x, x, 'nothing moves in a pause');
  await page.keyboard.press('KeyP');
  assert.equal(await page.evaluate(() => __game.mode), 'play');
  await page.keyboard.press('KeyR');
  assert.ok((await player(page)).x < x, 'R starts the level again');
  await page.keyboard.press('Escape');
  await page.locator('#btn-p-levels').click();
  assert.equal(await page.evaluate(() => __game.mode), 'select');
  assert.deepEqual(await log(page), ['round:L1-3', 'quit', 'round:L1-3', 'quit']);
  assert.equal(await page.locator('#worlds .lvl').count(), 24);
  assert.equal(await page.locator('#worlds .lvl:not([disabled])').count(), 3, 'two won and the next');
  assert.equal(await page.locator('#worlds .lvl.next').count(), 1);
  await page.locator('#worlds .lvl').nth(1).click();
  assert.equal((await state(page)).id, '1-2');
  await page.keyboard.press('Escape');
  await page.locator('#btn-restart').click();
  assert.equal(await page.evaluate(() => __game.mode), 'play');
  assert.deepEqual((await log(page)).slice(-2), ['quit', 'round:L1-2']);
});

test('saves: a full disk warns and Retry writes it; older saves keep their characters; a new class starts at 1-1', async t => {
  const page = await game(t, { save: SAVE() });
  await page.evaluate(() => { sl.failSave = true; });
  await page.locator('#btn-play').click();
  await play(page, RUNS['1-1'][0]);
  await until(page, () => __game.mode === 'win');
  assert.equal(await page.locator('.sg-save-status').isVisible(), true);
  await page.evaluate(() => { sl.failSave = false; });
  await page.locator('.sg-save-status button').click();
  assert.equal((await stored(page)).stars[0], 2);

  // the 30-level game: 15 stars (the cool one open), the last levels' stars beyond the new 24
  const v2 = await game(t, { save: { v: 2, stars: [3, 3, ...Array(23).fill(0), 3, 3, 3], skin: 'shades', coach: true, deaths: 9 } });
  let s = await v2.evaluate(() => __game.save);
  assert.equal(s.v, 3);
  assert.equal(s.stars.reduce((a, b) => a + b, 0), 6);
  assert.deepEqual(s.kept, ['blob', 'party', 'shades']);
  assert.equal(s.skin, 'shades');
  assert.match(await v2.locator('#play-label').textContent(), /1-3/);
  await v2.locator('#btn-skins').click();
  assert.equal(await v2.locator('#skins .skin').nth(2).isDisabled(), false, 'the cool one is still open');
  assert.equal(await v2.locator('#skins .skin').nth(3).isDisabled(), true, 'the cat is not');

  // the first version: star counts only
  const v1 = await game(t, { old: { stars: [3, 3, 3, 3, 3, 3, 3, 2, 1], skin: 'cat', total: 40 } });
  s = await v1.evaluate(() => __game.save);
  assert.deepEqual(s.kept, ['blob', 'party', 'shades', 'cat']);
  assert.equal(s.skin, 'cat');
  assert.equal(s.coach, true, 'no coach for an old player');
  assert.equal(s.deaths, 40);

  // a new class period on a shared PC: Play starts at 1-1, Continue offers the old place
  const fresh = await game(t, { save: SAVE([3, 3, 3]), lastTs: 1 });
  assert.match(await fresh.locator('#play-label').textContent(), /1-4/);
  await fresh.evaluate(() => Kit.period.mark(Date.now()));
  await fresh.reload();
  await fresh.waitForFunction(() => window.__game && window.sl.step);
  assert.match(await fresh.locator('#play-label').textContent(), /1-1/);
  assert.equal(await fresh.locator('#btn-resume-level').isVisible(), true);
  assert.match(await fresh.locator('#btn-resume-level').textContent(), /1-4/);
  await fresh.locator('#btn-resume-level').click();
  assert.equal((await state(fresh)).id, '1-4');
  assert.equal((await stored(fresh)).stars[2], 3, 'the stars stay');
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

test('a level from every world is won in the page, and the last one ends the game', async t => {
  const page = await game(t, { save: SAVE() });
  for (const id of ['1-4', '2-4', '3-2', '4-3', '4-6']) {
    const i = await page.evaluate(id => SL.LEVELS.findIndex(l => l.id === id), id);
    await page.evaluate(i => __game.start(i), i);
    await play(page, RUNS[id][0]);
    const s = await state(page);
    assert.equal(s.won, true, id + ' won');
    assert.equal(s.deaths, 0, id + ' without a death');
    await until(page, () => __game.mode === 'win' || __game.mode === 'end');
  }
  assert.equal(await page.evaluate(() => __game.mode), 'end', 'the last level ends the game');
  const total = (await stored(page)).stars.reduce((a, b) => a + b, 0);
  assert.ok(total >= 10);
  assert.match(await page.locator('#e-stars').textContent(), new RegExp(total + '/72'));
  assert.equal((await stored(page)).done, true);
});

test('touch: the on-screen buttons appear after a touch, run, jump, look, and let go on pause', async t => {
  const page = await game(t, { save: SAVE([3]), touch: true });
  await page.locator('#btn-play').click();
  assert.equal(await page.locator('#t-jump').isHidden(), true, 'no buttons for a mouse');
  await page.touchscreen.tap(640, 300);
  assert.equal(await page.locator('#t-jump').isVisible(), true);
  assert.equal(await page.locator('#t-peek').isHidden(), true, 'no glasses yet');
  await step(page, 30);
  const x0 = (await player(page)).x;
  await page.locator('#t-right').dispatchEvent('pointerdown', { pointerType: 'touch', pointerId: 7, isPrimary: true });
  await step(page, 30);
  assert.ok((await player(page)).x > x0 + 60, 'runs right');
  await page.locator('#t-jump').dispatchEvent('pointerdown', { pointerType: 'touch', pointerId: 8, isPrimary: false });
  await step(page, 2);
  assert.ok((await player(page)).vy < 0, 'jumps');
  await page.locator('#t-jump').dispatchEvent('pointerup', { pointerType: 'touch', pointerId: 8 });
  await until(page, () => __game.state.deaths >= 2);
  assert.equal(await page.locator('#t-peek').isVisible(), true, 'the glasses after two tricks');
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#t-right').getAttribute('class'), 'tbtn', 'a pause lets go of the button');
  assert.equal(await page.locator('#t-jump').isHidden(), true);
  await page.keyboard.press('Escape');
  await step(page, 60);
  assert.equal((await player(page)).vx, 0, 'not still running');
});

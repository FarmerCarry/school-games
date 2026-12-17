// مغامرة الكيبورد in real Chromium: the real keys hop زرّور (F first, a held key hops once),
// wrong keys only wobble him, a whole level ends on Enter, pause stops the race wave, the
// map, colours and the legend switch, saves (and a full disk), a new class at a shared PC,
// and no errors or network requests.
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

const KEY = 'sg:keyboard-obby:save';
const SAVE = (open = 0, extra = {}) => ({ v: 2, stars: Array.from({ length: 30 }, (_, i) => (i < open ? 2 : 0)), best: [], coins: 0, skin: 'pink', coach: true, legend: 'ar', ...extra });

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
    if (!sessionStorage.getItem('ko-seeded')) {
      sessionStorage.setItem('ko-seeded', '1');
      if (save !== undefined) localStorage.setItem(KEY, JSON.stringify(save));
      if (lastTs !== undefined) localStorage.setItem('sg:keyboard-obby:lastTs', JSON.stringify(lastTs));
    }
    let kit;
    const ko = window.ko = { results: [], log: [], failSave: false };
    Object.defineProperty(window, 'Kit', { configurable: true, get: () => kit, set(value) {
      kit = value;
      kit.loop = (update, render) => {
        ko.step = (n = 1) => { for (let i = 0; i < n; i++) { update(1 / 60); render(0); } };
        return { stop() {} };
      };
      const make = kit.dda;
      kit.dda = (slug, opts) => {
        const control = make.call(kit, slug, Object.assign({}, opts, { start: dda }));
        const result = control.result;
        control.result = outcome => { ko.results.push(outcome); return result.call(control, outcome); };
        return control;
      };
      const { round, end } = kit.stats;
      let open = false;
      kit.stats.round = function (id) { if (open) ko.log.push('quit'); open = true; ko.log.push('round:' + id); return round.apply(this, arguments); };
      kit.stats.end = function (r) { if (open) ko.log.push(r); open = false; return end.apply(this, arguments); };
    } });
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key) {
      if (key === KEY && window.ko && window.ko.failSave) throw new DOMException('Full storage fixture', 'QuotaExceededError');
      return write.apply(this, arguments);
    };
  }, { save, dda, lastTs, KEY });
  const page = await ctx.newPage();
  await page.goto(`${server.origin}/games/keyboard-obby/`);
  await page.waitForFunction(() => window.__game && window.ko.step);
  return page;
}
const state = page => page.evaluate(() => __game.state);
const step = (page, n = 1) => page.evaluate(n => ko.step(n), n);
const stored = page => page.evaluate(KEY => JSON.parse(localStorage.getItem(KEY)), KEY);
const log = page => page.evaluate(() => ko.log);
async function hopAll(page, gap = 10) {
  for (let i = 0; i < 80; i++) {
    const s = await state(page);
    if (s.done || !s.target) return;
    await page.keyboard.press(s.target);
    await step(page, gap);
  }
}

test('the title waits; Play opens 1-1 with the coach on F; F hops, a wrong key only wobbles, Shift does nothing', async t => {
  const page = await game(t);
  await page.keyboard.press('KeyF');
  await step(page, 20);
  assert.equal((await state(page)).screen, 'title');
  await page.locator('#btnPlay').click();
  let s = await state(page);
  assert.deepEqual([s.screen, s.id, s.target, s.coach, s.hops, s.started], ['play', 'w1l1', 'KeyF', 1, 0, false]);
  assert.deepEqual(await log(page), ['round:w1-1']);
  await step(page, 120);
  assert.equal((await state(page)).hops, 0, 'nothing hops by itself');
  await page.keyboard.press('ShiftLeft');
  await page.keyboard.press('KeyQ');
  s = await state(page);
  assert.deepEqual([s.hops, s.wrong, s.help], [0, 1, 1]);
  await page.keyboard.down('KeyF');
  await step(page, 20);
  s = await state(page);
  assert.deepEqual([s.hops, s.next, s.started, s.coach], [1, 1, true, 0], 'one hop, the coach is done');
  await page.keyboard.press('KeyF');
  await page.keyboard.up('KeyF');
  assert.equal((await state(page)).hops, 1, 'a held key hops once');
  assert.equal(s.hero.on, 'KeyF');
  assert.equal((await stored(page)).coach, true);
});

test('a whole level: Enter at the end, the win counts at once, the card waits a moment, Enter plays the next level', async t => {
  const page = await game(t, { save: SAVE(0) });
  await page.locator('#btnPlay').click();
  await hopAll(page);
  let s = await state(page);
  assert.equal(s.done, true);
  assert.equal(s.stars, 3);
  assert.deepEqual(await log(page), ['round:w1-1', 'win']);
  assert.deepEqual(await page.evaluate(() => ko.results), [1]);
  const saved = await stored(page);
  assert.equal(saved.stars[0], 3);
  assert.equal(saved.coins, s.coins);
  for (let i = 0; i < 40 && (await state(page)).screen !== 'result'; i++) await step(page, 5);
  assert.equal((await state(page)).screen, 'result');
  assert.equal(await page.locator('#resStars .on').count(), 3);
  await page.keyboard.press('Enter');
  assert.equal((await state(page)).screen, 'result', 'Enter waits a moment');
  await step(page, 40); // the card waits 0.6 s of game time
  await page.keyboard.press('Enter');
  s = await state(page);
  assert.deepEqual([s.screen, s.id], ['play', 'w1l2']);
});

test('Esc and the button pause; time and the race wave stop; Restart begins again', async t => {
  const page = await game(t, { save: SAVE(5) });
  await page.locator('#btnMap').click();
  await page.locator('[data-level="5"]').click();
  let s = await state(page);
  assert.deepEqual([s.id, s.race], ['w1l6', true]);
  await page.keyboard.press(s.target);
  await step(page, 120);
  s = await state(page);
  assert.ok(s.jelly > -4, 'the wave rolls after the first hop');
  await page.keyboard.press('Escape');
  s = await state(page);
  assert.equal(s.screen, 'pause');
  await step(page, 60);
  const after = await state(page);
  assert.deepEqual([after.time, after.jelly], [s.time, s.jelly]);
  await page.keyboard.press('Escape');
  assert.equal((await state(page)).screen, 'play');
  await page.locator('#btnPause').click();
  await page.locator('#btnRestart').click();
  s = await state(page);
  assert.deepEqual([s.screen, s.hops, s.next, s.started, s.jelly], ['play', 0, 0, false, -4]);
  assert.deepEqual(await log(page), ['round:w1-6', 'quit', 'round:w1-6']);
});

test('the map opens levels one by one; coins open colours for زرّور; the legend switch', async t => {
  const page = await game(t, { save: SAVE(3, { coins: 55 }) });
  assert.equal(await page.locator('#skinsNew').isVisible(), true);
  await page.locator('#btnMap').click();
  assert.equal(await page.locator('[data-level]:not([disabled])').count(), 4);
  await page.keyboard.press('Escape');
  await page.locator('#btnSkins').click();
  assert.equal(await page.locator('.skin:not([disabled])').count(), 3);
  await page.locator('[data-skin="sky"]').click();
  assert.equal((await stored(page)).skin, 'sky');
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#skinsNew').isVisible(), false);
  await page.locator('#btnLegend').click();
  assert.equal((await stored(page)).legend, 'en');
});

test('saves come back after a reload; a full disk warns and Retry writes it; a new class starts from 1-1', async t => {
  const page = await game(t, { save: SAVE(2) });
  assert.match(await page.locator('#playLabel').textContent(), /1-3/);
  await page.evaluate(() => { ko.failSave = true; });
  await page.locator('#btnPlay').click();
  await hopAll(page);
  assert.equal(await page.locator('.sg-save-status').isVisible(), true);
  await page.evaluate(() => { ko.failSave = false; });
  await page.locator('.sg-save-status button').click();
  assert.equal((await stored(page)).stars[2], 3);
  await page.reload();
  await page.waitForFunction(() => window.__game && window.ko.step);
  assert.match(await page.locator('#playLabel').textContent(), /1-4/);
  const fresh = await game(t, { save: SAVE(8), lastTs: 1 });
  await fresh.evaluate(() => Kit.period.mark(Date.now()));
  await fresh.reload();
  await fresh.waitForFunction(() => window.__game && window.ko.step);
  assert.match(await fresh.locator('#playLabel').textContent(), /1-1/);
  assert.equal((await fresh.evaluate(KEY => JSON.parse(localStorage.getItem(KEY)), KEY)).stars[7], 2, 'the stars stay');
});

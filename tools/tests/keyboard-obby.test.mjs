// مغامرة الكيبورد in real Chromium: the title waits; Play opens 1-1 with the coach on F; real keys
// make زرّور jump (a held key once), wrong keys make him stumble and Shift does nothing; a whole
// course ends on Enter with stars by time; a race lost to the lava; Lava Rush; pause stops the
// clock; the map, colours and the legend switch; saves (the 30-level save, a full disk, a new
// class); and no errors or network requests.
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
const SAVE = (open = 0, extra = {}) => ({ v: 3, stars: Array.from({ length: 30 }, (_, i) => (i < open ? 2 : 0)), best: [], coins: 0, skin: 'pink', coach: true, legend: 'ar', ...extra });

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
// Presses each shown key `gap` frames after it shows, until the course ends.
async function pressAll(page, gap = 10) {
  for (let i = 0; i < 200; i++) {
    const s = await state(page);
    if (s.done || s.screen !== 'play') return;
    if (s.target) await page.keyboard.press(s.target === 'Enter' ? 'Enter' : s.target);
    await step(page, gap);
  }
}

test('the title waits; Play opens 1-1 with the coach on F; F runs, a wrong key stumbles, Shift does nothing', async t => {
  const page = await game(t);
  await step(page, 120);
  let s = await state(page);
  assert.equal(s.screen, 'title');
  assert.deepEqual(await log(page), [], 'no round on the title');
  await page.keyboard.press('Enter');
  s = await state(page);
  assert.equal(s.screen, 'play');
  assert.equal(s.id, 'w1l1');
  assert.equal(s.target, 'KeyF');
  assert.equal(s.coach, 1);
  assert.deepEqual(await log(page), ['round:w1-1']);
  await step(page, 60);
  assert.equal((await state(page)).time, 0, 'the clock waits for the first key');
  await page.keyboard.press('ShiftLeft');
  assert.equal((await state(page)).wrong, 0);
  await page.keyboard.press('KeyQ');
  s = await state(page);
  assert.equal(s.wrong, 1);
  assert.equal(s.mode, 'stun');
  assert.equal(s.help, 1, 'the finger helper after a wrong key');
  await step(page, 30);
  await page.keyboard.down('KeyF');
  await step(page, 30);
  await page.keyboard.up('KeyF');
  s = await state(page);
  assert.equal(s.hops, 1, 'a held key counts once');
  assert.equal(s.started, true);
  assert.ok(s.time > 0);
  assert.ok(s.hero.x > 70, 'he runs');
  assert.equal(s.coach, 2);
});

test('a whole course: early keys for coins and speed, Enter at the gate, stars by time, the card waits, Enter plays on', async t => {
  const page = await game(t, { save: SAVE(0) });
  await page.locator('#btnPlay').click();
  await pressAll(page, 8);
  let s = await state(page);
  assert.equal(s.done, true);
  assert.equal(s.coins, s.count, 'never stopped: a coin at every obstacle');
  assert.deepEqual(await log(page), ['round:w1-1', 'win']);
  assert.deepEqual(await page.evaluate(() => ko.results), [1]);
  await step(page, 90);
  s = await state(page);
  assert.equal(s.screen, 'result');
  assert.equal(s.stars, 3);
  const saved = await stored(page);
  assert.equal(saved.v, 3);
  assert.equal(saved.stars[0], 3);
  assert.ok(saved.best[0] > 5 && saved.best[0] < s.gold + 0.1);
  assert.equal(saved.coins, s.count);
  await page.keyboard.press('Enter');
  assert.equal((await state(page)).screen, 'result', 'Enter waits a moment');
  await step(page, 40);
  await page.keyboard.press('Enter');
  s = await state(page);
  assert.equal(s.id, 'w1l2');
  assert.deepEqual(await log(page), ['round:w1-1', 'win', 'round:w1-2']);
  // a ghost of the best time from now on: replaying 1-1 shows the best on the card
  await page.evaluate(() => __game.start(0));
  await page.keyboard.press('KeyF');
  await step(page, 30);
  assert.ok(await page.evaluate(() => __game.save.best[0] > 0));
});

test('a race the lava wins; Esc pauses the clock and the lava; Restart begins again', async t => {
  const page = await game(t, { save: SAVE(5), dda: 0.6 });
  await page.locator('#btnPlay').click();
  let s = await state(page);
  assert.equal(s.id, 'w1l6');
  assert.equal(s.race, true);
  await page.keyboard.press(s.target);
  await step(page, 60);
  await page.keyboard.press('Escape');
  assert.equal((await state(page)).screen, 'pause');
  const before = await state(page);
  await step(page, 300);
  const paused = await state(page);
  assert.equal(paused.time, before.time, 'time stops');
  assert.equal(paused.jelly, before.jelly, 'the lava stops');
  await page.keyboard.press('Escape');
  await step(page, 60 * 30);
  s = await state(page);
  assert.equal(s.caught, true, 'waiting lets the lava catch him');
  assert.deepEqual(await log(page), ['round:w1-6', 'lose']);
  await step(page, 120);
  assert.equal((await state(page)).screen, 'result');
  assert.equal(await page.locator('#resNext').isHidden(), true);
  assert.match(await page.locator('#resTitle').textContent(), /الحمم/);
  await page.locator('#resAgain').click();
  s = await state(page);
  assert.equal(s.id, 'w1l6');
  assert.equal(s.hops, 0);
  assert.equal(s.started, false);
  await page.keyboard.press('Escape');
  await page.locator('#btnRestart').click();
  s = await state(page);
  assert.equal(s.screen, 'play');
  assert.deepEqual((await log(page)).slice(-3), ['round:w1-6', 'quit', 'round:w1-6']);
});

test('Lava Rush opens after the first race: keys from the levels won, a score to beat', async t => {
  const page = await game(t, { save: SAVE(6) });
  assert.equal(await page.locator('#btnRush').isVisible(), true);
  await page.locator('#btnRush').click();
  let s = await state(page);
  assert.equal(s.rush, true);
  assert.equal(s.id, 'rush');
  for (let i = 0; i < 80 && (await state(page)).passed < 8; i++) { const k = (await state(page)).target; if (k) await page.keyboard.press(k); await step(page, 10); }
  s = await state(page);
  assert.ok(s.passed >= 8);
  for (let i = 0; i < 60 && !(await state(page)).caught; i++) await step(page, 30);
  s = await state(page);
  assert.equal(s.caught, true);
  assert.deepEqual(await log(page), ['round:rush', 'end']);
  await step(page, 90);
  assert.match(await page.locator('#resTitle').textContent(), /سباق الحمم|رقم قياسي/);
  assert.equal((await stored(page)).rush, s.passed);
  await page.keyboard.press('KeyR');
  assert.equal((await state(page)).screen, 'result', 'R waits a moment too');
  await step(page, 40);
  await page.keyboard.press('KeyR');
  assert.equal((await state(page)).rush, true, 'R plays Lava Rush again');
  const locked = await game(t, { save: SAVE(5) });
  assert.equal(await locked.locator('#btnRush').isHidden(), true);
});

test('the map opens levels one by one; coins open colours for زرّور; the legend switch', async t => {
  const page = await game(t, { save: SAVE(3, { coins: 55 }) });
  await page.locator('#btnMap').click();
  assert.equal(await page.locator('#worlds .lvl').count(), 30);
  assert.equal(await page.locator('#worlds .lvl:not([disabled])').count(), 4);
  assert.equal(await page.locator('#worlds .lvl.race').count(), 5);
  await page.locator('#worlds .lvl').nth(2).click();
  assert.equal((await state(page)).id, 'w1l3');
  await page.keyboard.press('Escape');
  await page.locator('#btnHome').click();
  await page.locator('#mapBack').click();
  await page.locator('#btnSkins').click();
  assert.equal(await page.locator('#skins .skin:not([disabled])').count(), 3, 'pink, mint and sky');
  await page.locator('#skins [data-skin="sky"]').click();
  assert.equal((await stored(page)).skin, 'sky');
  await page.locator('#skinsBack').click();
  assert.equal(await page.locator('#btnLegend').getAttribute('aria-pressed'), 'false');
  await page.locator('#btnLegend').click();
  assert.equal((await stored(page)).legend, 'en');
  assert.equal(await page.locator('#btnLegend').getAttribute('aria-pressed'), 'true');
});

test('saves: the 30-level save keeps its stars and coins; a full disk warns and Retry writes; a new class starts at 1-1', async t => {
  const v2 = await game(t, { save: { v: 2, stars: [3, 2, 1], best: [10, 12, 15], coins: 25, skin: 'mint', coach: true } });
  let s = await v2.evaluate(() => __game.save);
  assert.deepEqual(s.stars.slice(0, 4), [3, 2, 1, 0]);
  assert.equal(s.coins, 25);
  assert.equal(s.skin, 'mint');
  assert.deepEqual(s.best.slice(0, 3), [0, 0, 0]);
  assert.match(await v2.locator('#playLabel').textContent(), /1-4/);

  const page = await game(t, { save: SAVE(0) });
  await page.evaluate(() => { ko.failSave = true; });
  await page.locator('#btnPlay').click();
  await pressAll(page, 8);
  await step(page, 120);
  assert.equal(await page.locator('.sg-save-status').isVisible(), true);
  await page.evaluate(() => { ko.failSave = false; });
  await page.locator('.sg-save-status button').click();
  assert.equal((await stored(page)).stars[0], 3);

  const fresh = await game(t, { save: SAVE(3), lastTs: 1 });
  assert.match(await fresh.locator('#playLabel').textContent(), /1-4/);
  await fresh.evaluate(() => Kit.period.mark(Date.now()));
  await fresh.reload();
  await fresh.waitForFunction(() => window.__game && window.ko.step);
  assert.match(await fresh.locator('#playLabel').textContent(), /1-1/);
  s = await fresh.evaluate(() => __game.save);
  assert.equal(s.stars[2], 2, 'the stars stay');
});

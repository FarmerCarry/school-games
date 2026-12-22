// برج السندويش in real Chromium: Enter starts the lunch rush with its first-time coach,
// nothing drops by itself, Space and clicks drop, P pauses and freezes the tower, R starts
// over, three sandwiches are built and eaten for a won level with its stars (kept across a
// reload), leaving during the chomp keeps the win, a lost level says so and R tries again,
// To the Moon keeps its best and its own difficulty, the two-player keys and halves, the
// level map and the eaters, the older 12-level save, a full disk, numbers isolated inside
// Arabic canvas text, and no errors or network requests at any point.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChromium } from '../browser.mjs';
import { startTestServer } from '../test-server.mjs';
import { openClassicGame, step, state, log, stored, tap, stepUntil } from '../lib/game-harness.mjs';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const root = process.env.SG_ROOT ? path.resolve(repo, process.env.SG_ROOT) : repo;
let browser, server;
before(async () => { server = await startTestServer(root); browser = await launchChromium(); });
after(async () => { await browser?.close(); await server?.close(); });

const KEY = 'sg:sandwich-tower:save';
const SAVE = (stars = [], extra = {}) => ({ v: 3, stars: Array.from({ length: 20 }, (_, i) => stars[i] || 0), best: 0, eater: 'monster', coach: true, seen: 1, fed: 0, ...extra });
const open = (t, opts = {}) => openClassicGame(t, { browser, server }, 'sandwich-tower', opts);
// Steps n frames and paints only the last one: waiting does not need every frame drawn, and
// software rendering on a slow CI machine makes each painted frame cost tens of milliseconds.
const settle = (page, n) => page.evaluate(n => { h.step(n - 1, false); h.step(1); }, n);
// Waits until the claw holds a piece that can drop, aims it dx from the middle of the top
// piece and presses the key; then lets it land. paint draws every frame on the way.
async function drop(page, dx = 0, key = 'Space', tower = 0, paint = false) {
  const ready = await page.evaluate(([tower, paint]) => {
    for (let i = 0; i < 600; i++) {
      const w = __game.world(), t = w && w.towers[tower];
      if (t && w.phase === 'play' && t.hanging && t.rest <= 0 && !t.falling && t.rebuildT <= 0) { h.render(); return true; }
      h.step(1, paint);
    }
    return false;
  }, [tower, paint]);
  assert.ok(ready, 'the claw holds a piece');
  await page.evaluate(([dx, tower]) => __game.aimAt(dx, tower), [dx, tower]);
  await tap(page, key, 1);
  if (paint) await step(page, 30); else await settle(page, 30);
}
async function winLevel(page) {
  for (let i = 0; i < 80 && (await state(page)).screen === 'play'; i++) {
    const s = await state(page);
    if (s.phase === 'play' && s.hanging) await drop(page, 0); else await settle(page, 10);
  }
  await stepUntil(page, () => __game.state.screen === 'result', 300, 1);
}

test('Enter starts level 1 with the coach; nothing drops alone; Space drops; P freezes the tower; R starts over', async t => {
  const page = await open(t);
  assert.equal(await page.isVisible('#scrTitle'), true);
  await tap(page, 'Enter');
  let s = await state(page);
  assert.deepEqual([s.screen, s.mode, s.level, s.coach, s.hanging], ['play', 'level', 1, true, 'bread']);
  assert.match(s.banner, /سندويشات/);
  assert.deepEqual(await page.evaluate(() => h.tutorial), ['start']);
  await settle(page, 180);
  s = await state(page);
  assert.equal(s.drops, 0, 'nothing drops by itself');
  await drop(page, 0);
  s = await state(page);
  assert.deepEqual([s.drops, s.height, s.perfects], [1, 1, 1]);
  await tap(page, 'KeyP');
  assert.equal((await state(page)).screen, 'pause');
  const frozen = await state(page);
  await step(page, 90);
  const still = await state(page);
  assert.deepEqual([still.t, still.x, still.drops], [frozen.t, frozen.x, frozen.drops], 'paused means frozen');
  await tap(page, 'Space');
  assert.equal((await state(page)).screen, 'play');
  await tap(page, 'KeyR');
  s = await state(page);
  assert.deepEqual([s.screen, s.drops, s.height], ['play', 0, 0]);
  assert.deepEqual(await log(page), ['round:L1', 'quit', 'round:L1']);
});

test('a won level: three sandwiches built and eaten, stars, the next level, and progress that survives a reload', async t => {
  const page = await open(t);
  await page.click('#btnPlay');
  await drop(page, 0);
  await drop(page, 0);
  await drop(page, 0);
  let s = await state(page);
  assert.equal(s.phase, 'serve', 'the bun lands and the eater eats');
  await settle(page, 100);
  s = await state(page);
  assert.deepEqual([s.phase, s.served, s.hanging, s.height], ['play', 1, 'bread', 0]);
  await winLevel(page);
  s = await state(page);
  assert.equal(s.screen, 'result');
  assert.equal(await page.textContent('#resHeight'), '3/3');
  assert.equal(await page.locator('#resStars i.on').count(), 3);
  assert.match(await page.textContent('#resNews'), /المرحلة 2/);
  assert.deepEqual(await log(page), ['round:L1', 'win']);
  assert.deepEqual(await page.evaluate(() => h.tutorial), ['start', 'done']);
  const saved = await stored(page, KEY);
  assert.deepEqual([saved.stars[0], saved.coach, saved.fed], [3, true, 3]);
  await tap(page, 'Enter');
  assert.equal((await state(page)).screen, 'result', 'the card ignores keys for a moment');
  await step(page, 40);
  await tap(page, 'Enter');
  s = await state(page);
  assert.deepEqual([s.screen, s.level, s.coach], ['play', 2, false]);
  await page.reload();
  await page.waitForFunction(() => window.__game && window.h);
  assert.equal(await page.textContent('#playLabel'), 'المرحلة 2');
  assert.match(await page.textContent('#titleStars'), /^3/);
});

test('leaving during the chomp keeps the win; a lost level says so and R tries again; mouse clicks drop', async t => {
  const page = await open(t, { storage: { [KEY]: SAVE([3, 3, 3]) } });
  await page.click('#btnLevels');
  await page.click('[data-level="4"]');
  for (let i = 0; i < 3; i++) {
    const s = await state(page);
    for (let k = 0; k < s.size; k++) await drop(page, 0);
    if (i < 2) await stepUntil(page, () => __game.state.phase === 'play', 200);
  }
  assert.equal((await state(page)).phase, 'serve');
  assert.deepEqual(await log(page), ['round:L4', 'win'], 'the win counts the moment the last bun lands');
  await page.click('#btnPause');
  await page.click('#btnHome');
  assert.deepEqual(await log(page), ['round:L4', 'win'], 'leaving does not turn it into a quit');
  assert.equal((await stored(page, KEY)).stars[3], 3);
  await page.click('#btnPlay');
  assert.equal((await state(page)).level, 5);
  // a click on the canvas drops too
  await stepUntil(page, () => { const t = __game.world().towers[0]; return t.rest <= 0 && !!t.hanging; }, 100);
  await page.evaluate(() => __game.aimAt(0));
  const p = await page.evaluate(() => __game.point(640, 300));
  await page.mouse.click(p.x, p.y);
  await step(page, 30);
  assert.equal((await state(page)).drops, 1);
  for (let i = 0; i < 3; i++) await drop(page, 240);
  await settle(page, 80);
  let s = await state(page);
  assert.equal(s.screen, 'result');
  assert.match(await page.textContent('#resTitle'), /أوبس/);
  assert.equal(await page.isVisible('#resTip'), true);
  assert.equal(await page.isVisible('#btnNext'), false);
  await step(page, 40);
  await tap(page, 'KeyR');
  s = await state(page);
  assert.deepEqual([s.screen, s.level, s.drops], ['play', 5, 0]);
  assert.deepEqual((await log(page)).slice(2), ['round:L5', 'lose', 'round:L5']);
  const results = await page.evaluate(() => h.results);
  assert.equal(results.length, 2);
  assert.ok(results[0] > 0.9 && results[1] === 0, 'a three-star win and a lost first sandwich feed the difficulty: ' + results);
});

test('To the Moon: the tower grows until the hearts run out, then the eater eats it; the best is kept', async t => {
  const page = await open(t, { storage: { [KEY]: SAVE([], { best: 3 }) } });
  await page.click('#btnEndless');
  let s = await state(page);
  assert.deepEqual([s.mode, s.size], ['endless', 0]);
  for (let i = 0; i < 6; i++) await drop(page, 0);
  assert.equal((await state(page)).height, 6);
  for (let i = 0; i < 3; i++) await drop(page, 250);
  s = await state(page);
  assert.deepEqual([s.hearts, s.phase], [0, 'serve']);
  await settle(page, 200);
  assert.equal((await state(page)).screen, 'result');
  assert.match(await page.textContent('#resTitle'), /رقم قياسي/);
  assert.equal(await page.textContent('#resHeight'), '6');
  assert.equal((await stored(page, KEY)).best, 6);
  assert.deepEqual(await log(page), ['round:endless', 'end']);
  assert.deepEqual(await page.evaluate(() => h.results), [0.2]);
  await page.click('#btnMenu');
  assert.equal(await page.textContent('#titleBest'), '6');
});

test('two players: S and Space drop the left tower, ↓ and Enter the right, clicks by half; R does not restart a race', async t => {
  const page = await open(t);
  await page.click('#btnDuo');
  const towers = () => page.evaluate(() => __game.world().towers.map(t => t.drops));
  await drop(page, 0, 'KeyS', 0);
  await drop(page, 0, 'ArrowDown', 1);
  await drop(page, 0, 'Space', 0);
  await drop(page, 0, 'Enter', 1);
  assert.deepEqual(await towers(), [2, 2]);
  await tap(page, 'KeyR');
  assert.deepEqual(await towers(), [2, 2], 'R is next to the left player\'s keys');
  await stepUntil(page, () => __game.world().towers.every(t => t.hanging && t.rest <= 0), 100);
  for (const [x, i] of [[300, 0], [980, 1]]) {
    await page.evaluate(i => __game.aimAt(0, i), i);
    const p = await page.evaluate(x => __game.point(x, 400), x);
    await page.mouse.click(p.x, p.y);
    await step(page, 2);
  }
  assert.deepEqual(await towers(), [3, 3]);
  await step(page, 30);
  for (let i = 0; i < 7; i++) await drop(page, 0, 'KeyW', 0);
  await settle(page, 200);
  assert.equal((await state(page)).screen, 'result');
  assert.match(await page.textContent('#resTitle'), /الأول/);
  assert.deepEqual(await log(page), ['round:duo', 'end']);
});

test('the level map opens beaten levels only, in 4 worlds; eaters unlock with stars and can be picked', async t => {
  const page = await open(t, { storage: { [KEY]: SAVE([3, 3, 2, 3, 3]) } });
  await page.click('#btnLevels');
  assert.equal(await page.locator('.world').count(), 4);
  assert.equal(await page.locator('.lvl:not([disabled])').count(), 6);
  assert.match(await page.textContent('.world:nth-child(2) h3'), /ريح/);
  await tap(page, 'Escape');
  assert.equal(await page.isVisible('#scrTitle'), true);
  assert.equal(await page.isVisible('#eatersNew'), true, 'a new eater is waiting');
  await page.click('#btnEaters');
  assert.equal(await page.locator('.eater:not([disabled])').count(), 2);
  await page.click('[data-eater="dog"]');
  assert.equal((await stored(page, KEY)).eater, 'dog');
  assert.equal((await stored(page, KEY)).seen, 2);
  await page.click('#eatersBack');
  assert.equal(await page.isVisible('#eatersNew'), false);
});

test('the older 12-level save keeps its stars in the same worlds, and a full disk warns without stopping play', async t => {
  const old = { v: 2, stars: [3, 3, 3, 3, 2, 2, 0, 0, 0, 0, 0, 0], best: 11, eater: 'dog', coach: true, seen: 2 };
  const page = await open(t, { storage: { [KEY]: old } });
  assert.equal(await page.textContent('#titleBest'), '11');
  assert.match(await page.textContent('#titleStars'), /^16/);
  await page.click('#btnLevels');
  assert.equal(await page.locator('.lvl:not([disabled])').count(), 8, 'levels 1-4, 6, 7 and the next ones open');
  await page.click('[data-level="7"]');
  await page.evaluate(() => { h.failSave = true; });
  await winLevel(page);
  assert.equal((await state(page)).screen, 'result');
  assert.equal(await page.isVisible('.sg-save-status'), true, 'the save warning shows');
  await page.evaluate(() => { h.failSave = false; });
  await page.click('.sg-save-status button');
  const saved = await stored(page, KEY);
  assert.deepEqual([saved.v, saved.stars[6], saved.stars[0], saved.eater], [3, 3, 3, 'dog']);
});

test('numbers inside Arabic canvas text are isolated; banners name the twist and the specials', async t => {
  const page = await open(t, { storage: { [KEY]: SAVE([3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3]) } });
  await page.evaluate(() => {
    const texts = window.texts = [];
    const fill = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (s) { texts.push(String(s)); return fill.apply(this, arguments); };
  });
  await page.click('#btnLevels');
  await page.click('[data-level="11"]');
  assert.match((await state(page)).banner, /الصحن يتحرك/);
  for (let i = 0; i < 3; i++) await drop(page, 0, 'Space', 0, true);
  await page.evaluate(() => { const t = __game.world().towers[0]; t.hanging = 'jelly'; });
  await step(page, 2);
  assert.match((await state(page)).banner, /جيلي/);
  for (let i = 0; i < 6; i++) await drop(page, 0, 'Space', 0, true);
  const bad = await page.evaluate(() => window.texts.filter(s => /[\u0600-\u06FF]/.test(s) && /[0-9]/.test(s) && !/\u2066/.test(s)));
  assert.deepEqual(bad, []);
});

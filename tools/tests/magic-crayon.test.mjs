// القلم السحري in real Chromium: Enter opens 1-1 with its coach; a bridge drawn with the mouse
// carries the truck to the flag with all three stars; Enter plays the next level; a crash puts
// the truck back with the drawing kept and two crashes offer the hint; crayon keys, undo by Z
// and right-click, R; pause, restart and the menu; the level map and the trucks; old saves and
// a full disk; no errors.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChromium } from '../browser.mjs';
import { startTestServer } from '../test-server.mjs';
import { openClassicGame, step, log, stored, stepUntil, tap } from '../lib/game-harness.mjs';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const root = process.env.SG_ROOT ? path.resolve(repo, process.env.SG_ROOT) : repo;
const env = {};
before(async () => { env.server = await startTestServer(root); env.browser = await launchChromium(); });
after(async () => { await env.browser?.close(); await env.server?.close(); });
const KEY = 'sg:magic-crayon:save';
const st = page => page.evaluate(() => __game.state);
const open = (t, opts = {}) => openClassicGame(t, env, 'magic-crayon', { failKey: KEY, ...opts });

// Draws a line with the mouse through world points [x, y, x, y, ...].
async function draw(page, pts, button = 'left') {
  const at = (x, y) => page.evaluate(([x, y]) => __game.toScreen(x, y), [x, y]);
  let p = await at(pts[0], pts[1]);
  await page.mouse.move(p.x, p.y);
  await page.mouse.down({ button });
  for (let i = 2; i < pts.length; i += 2) {
    const a = await at(pts[i - 2], pts[i - 1]), b = await at(pts[i], pts[i + 1]);
    for (let k = 1; k <= 8; k++) await page.mouse.move(a.x + (b.x - a.x) * k / 8, a.y + (b.y - a.y) * k / 8);
  }
  await page.mouse.up({ button });
  await step(page, 1);
}

test('Enter opens 1-1 with its coach; a bridge drawn with the mouse wins with three stars; Enter plays 1-2', async t => {
  const page = await open(t);
  assert.equal((await st(page)).screen, 'title');
  await step(page, 30);
  await tap(page, 'Enter');
  let s = await st(page);
  assert.deepEqual([s.screen, s.id, s.rolling, s.strokes], ['play', 'w1-1', false, 0]);
  assert.deepEqual(await log(page), ['round:w1-1']);
  assert.deepEqual(await page.evaluate(() => h.tutorial), ['start']);
  assert.match(await page.textContent('#tip'), /ارسم/, 'the coach says what to do');
  assert.equal(await page.isVisible('#crayons'), false, 'one crayon on the first levels');
  await step(page, 60);
  assert.equal((await st(page)).rolling, false, 'the truck waits for Go');
  await draw(page, [11.2, 11.9, 18.8, 11.9]);
  s = await st(page);
  assert.equal(s.strokes, 1);
  assert.ok(s.inkUsed > 6 && s.inkUsed < 9, 'ink used: ' + s.inkUsed);
  assert.ok(await page.evaluate(() => document.getElementById('inkFill').style.width !== '100%'));
  await tap(page, 'Space');
  assert.equal((await st(page)).rolling, true);
  await stepUntil(page, () => __game.state.screen === 'win', 900, 10);
  s = await st(page);
  assert.deepEqual([s.done, s.got], [true, 3]);
  assert.deepEqual(await log(page), ['round:w1-1', 'win']);
  assert.deepEqual(await page.evaluate(() => h.tutorial), ['start', 'done']);
  assert.equal(await page.locator('#wStars i.on').count(), 3);
  assert.equal((await stored(page, KEY)).stars[0], 3);
  await tap(page, 'Enter');
  s = await st(page);
  assert.deepEqual([s.screen, s.id, s.strokes], ['play', 'w1-2', 0]);
  assert.deepEqual(await log(page), ['round:w1-1', 'win', 'round:w1-2']);
});

test('a crash puts the truck back with the drawing kept; two crashes offer the hint; Space stops a run', async t => {
  const page = await open(t);
  await tap(page, 'Enter');
  await draw(page, [11.2, 11.9, 13.5, 11.9]);
  await tap(page, 'Space');
  await stepUntil(page, () => __game.state.crash === 'fall', 600, 10);
  assert.equal(await page.isVisible('#banner'), true);
  await stepUntil(page, () => !__game.state.rolling, 120, 5);
  let s = await st(page);
  assert.deepEqual([s.screen, s.strokes, s.crashes, s.crash], ['play', 1, 1, '']);
  assert.ok(s.truck[0] < 4, 'back at the start');
  assert.equal(await page.isVisible('#btnHint'), false);
  await tap(page, 'Space');
  await stepUntil(page, () => __game.state.crashes === 2, 600, 10);
  assert.equal(await page.isVisible('#btnHint'), true, 'two crashes: the hint is offered');
  await tap(page, 'KeyH');
  assert.equal((await st(page)).hint, true);
  assert.deepEqual(await page.evaluate(() => h.results), [0, 0], 'each crash tells Kit.dda');
  // Space while driving brings the truck straight back
  await stepUntil(page, () => !__game.state.rolling, 120, 5);
  await tap(page, 'Space');
  await step(page, 20);
  await tap(page, 'Space');
  s = await st(page);
  assert.deepEqual([s.rolling, s.strokes], [false, 1]);
  assert.deepEqual(await log(page), ['round:w1-1'], 'crashes do not end the round');
});

test('crayon keys, undo by Z and right-click, Clear, and R starts the level over', async t => {
  const save = { v: 4, stars: [3, 3, 3, 3, 3, ...Array(19).fill(0)], truck: 0, coach: false };
  const page = await open(t, { storage: { [KEY]: save } });
  await tap(page, 'Enter');
  let s = await st(page);
  assert.equal(s.id, 'w1-6', 'Play goes to the first level not yet won');
  assert.equal(await page.isVisible('#crayons'), true);
  assert.equal(await page.isVisible('.cr[data-k="2"]'), false, 'the bounce crayon comes later');
  await tap(page, 'Digit2');
  assert.equal((await st(page)).crayon, 1);
  await tap(page, 'Digit3');
  assert.equal((await st(page)).crayon, 1, 'no third crayon here');
  await page.click('.cr[data-k="0"]');
  assert.equal((await st(page)).crayon, 0);
  await draw(page, [6, 8, 9, 8]);
  await draw(page, [6, 6, 9, 6]);
  await draw(page, [6, 4, 9, 4]);
  assert.equal((await st(page)).strokes, 3);
  await tap(page, 'KeyZ');
  assert.equal((await st(page)).strokes, 2);
  const p = await page.evaluate(() => __game.toScreen(16, 6));
  await page.mouse.click(p.x, p.y, { button: 'right' });
  await step(page, 1);
  assert.equal((await st(page)).strokes, 1);
  await page.click('#btnClear');
  assert.deepEqual([(await st(page)).strokes, (await st(page)).inkUsed], [0, 0]);
  await draw(page, [6, 8, 9, 8]);
  await tap(page, 'KeyR');
  s = await st(page);
  assert.deepEqual([s.id, s.strokes], ['w1-6', 0]);
  assert.deepEqual(await log(page), ['round:w1-6', 'quit', 'round:w1-6']);
});

test('P, Esc and the button pause; the truck freezes; Resume; Restart; the menu ends the round', async t => {
  const page = await open(t);
  await tap(page, 'Enter');
  await page.evaluate(() => __game.solve());
  await tap(page, 'Space');
  await step(page, 30);
  await tap(page, 'KeyP');
  let s = await st(page);
  assert.equal(s.screen, 'pause');
  await step(page, 60);
  assert.deepEqual((await st(page)).truck, s.truck, 'nothing moves in a pause');
  await tap(page, 'Escape');
  assert.equal((await st(page)).screen, 'play');
  await page.click('#btnPause');
  assert.equal((await st(page)).screen, 'pause');
  await page.click('#btnResume');
  await tap(page, 'Escape');
  await page.click('#btnRestart');
  s = await st(page);
  assert.deepEqual([s.screen, s.strokes, s.rolling], ['play', 0, false]);
  await tap(page, 'KeyP');
  await page.click('#btnMenu');
  assert.equal((await st(page)).screen, 'title');
  assert.deepEqual(await log(page), ['round:w1-1', 'quit', 'round:w1-1', 'quit']);
});

test('the level map opens won levels and the next; trucks open with stars and the truck is kept', async t => {
  const page = await open(t);
  await page.click('#btnLevels');
  assert.equal((await st(page)).screen, 'levels');
  assert.equal(await page.locator('#lGrid .lv:not([disabled])').count(), 1, 'only 1-1 at first');
  await page.click('#lBack');
  await page.evaluate(() => __game.give(15));
  await page.click('#btnLevels');
  assert.equal(await page.locator('#lGrid .lv:not([disabled])').count(), 6);
  await page.locator('#lTabs .tab').nth(1).click();
  assert.equal(await page.locator('#lGrid .lv:not([disabled])').count(), 1, '15 stars open world 2');
  await page.locator('#lGrid .lv').first().click();
  assert.equal((await st(page)).id, 'w2-1');
  await tap(page, 'Escape');
  await page.click('#btnMenu');
  assert.equal(await page.isVisible('#truckDot'), true, 'new trucks to look at');
  await page.click('#btnTrucks');
  assert.equal(await page.locator('#kGrid .tk.locked').count(), 4);
  await page.locator('#kGrid .tk').nth(3).click();
  assert.equal((await stored(page, KEY)).truck, 3);
  await page.locator('#kGrid .tk').nth(7).click();
  assert.equal((await stored(page, KEY)).truck, 3, 'a locked truck stays locked');
  await page.click('#kBack');
  assert.equal(await page.isVisible('#truckDot'), false);
});

test('an old save keeps its stars and truck; a full disk warns and Retry saves; reload keeps the stars', async t => {
  const old = { v: 3, stars: [3, 2, 1, 3, 3, 3, 3, 1], skin: 1, coins: 30, bestLevel: 7 };
  const page = await open(t, { storage: { [KEY]: old } });
  let s = await st(page);
  assert.equal(s.total, 19);
  assert.equal(await page.textContent('#tStars'), '19');
  await page.evaluate(() => { h.failSave = true; });
  await tap(page, 'Enter');
  assert.equal((await st(page)).id, 'w1-8', 'the first old level not won');
  await page.evaluate(() => __game.solve());
  await tap(page, 'Space');
  await stepUntil(page, () => __game.state.screen === 'win', 900, 10);
  assert.equal(await page.isVisible('.sg-save-status'), true, 'a full disk is shown');
  await page.evaluate(() => { h.failSave = false; });
  await page.click('.sg-save-status button');
  const saved = await stored(page, KEY);
  assert.deepEqual([saved.v, saved.stars[7], saved.stars[8], saved.truck], [4, 3, 1, 1]);
  await page.reload();
  await page.waitForFunction(() => window.__game);
  assert.equal((await st(page)).total, 22);
});

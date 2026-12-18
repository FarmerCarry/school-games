// ملك الانزلاق in real Chromium: one button from the title, the first-run coach, a fall and one key
// to play again, the mouse as the button, pause and restart, the garage with cars from the old
// game's save, the ghost of the best run, and a full disk, with no errors and no network.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChromium } from '../browser.mjs';
import { startTestServer } from '../test-server.mjs';
import { openGame, step, state, log, stored, stepUntil, tap } from '../lib/game-harness.mjs';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const root = process.env.SG_ROOT ? path.resolve(repo, process.env.SG_ROOT) : repo;
const env = {};
before(async () => { env.server = await startTestServer(root); env.browser = await launchChromium(); });
after(async () => { await env.browser?.close(); await env.server?.close(); });
const KEY = 'sg:drift-king:save';
const OLD = { best: 120, runs: 4, coach: true, v: 2, owned: ['red'], car: 'red', coins: 0, done: [] };

test('Space starts a run, the coach shows at the first corner, no input falls off and Space plays again', async t => {
  const page = await openGame(t, env, 'drift-king', { dda: 0.3 });
  assert.equal(await page.evaluate(() => __game.mode), 'title');
  await tap(page, 'Space');
  assert.equal(await page.evaluate(() => __game.mode), 'play');
  assert.deepEqual(await log(page), ['round:run']);
  assert.deepEqual(await page.evaluate(() => h.tutorial), ['start']);
  await stepUntil(page, () => !document.getElementById('coach').hidden, 300, 2);
  assert.match(await page.textContent('#coach'), /اضغط/);
  // nobody presses, so the car flies off at the corner
  await stepUntil(page, () => __game.mode === 'over', 600, 10);
  assert.deepEqual(await log(page), ['round:run', 'end']);
  assert.equal((await page.evaluate(() => h.results)).length, 1, 'one difficulty result per run');
  let saved = await stored(page, KEY);
  assert.equal(saved.runs, 1);
  assert.equal(saved.coach, false, 'the coach stays until a corner is taken');
  // the results card ignores Space for a moment, so a held button cannot skip it
  await tap(page, 'Space', 1);
  assert.equal(await page.evaluate(() => __game.mode), 'over');
  await step(page, 30);
  await tap(page, 'Space');
  assert.equal(await page.evaluate(() => __game.mode), 'play');
  assert.deepEqual(await log(page), ['round:run', 'end', 'round:run']);
});

test('the steady driver takes perfect corners, scores, collects coins and teaches the coach', async t => {
  const page = await openGame(t, env, 'drift-king', { dda: 0.3 });
  await page.click('#btnPlay');
  await page.evaluate(() => __game.pilot(true));
  await step(page, 600);
  const s = await state(page);
  assert.equal(s.mode, 'play');
  assert.ok(s.perfects >= 5, `perfect corners: ${s.perfects}`);
  assert.ok(s.score > s.progress, 'bonus points for perfect corners');
  assert.ok(s.coins > 0);
  assert.equal(await page.isVisible('#combo'), true, 'the combo or turbo pill shows');
  assert.deepEqual(await page.evaluate(() => h.tutorial), ['start', 'done']);
  assert.equal((await stored(page, KEY)).coach, true);
  await page.evaluate(() => __game.pilot(false));
  await stepUntil(page, () => __game.mode === 'over', 900, 10);
  const saved = await stored(page, KEY);
  assert.ok(saved.best >= s.score && saved.bestDist > 20);
  assert.ok(saved.coins >= s.coins, 'run coins are banked');
  const ghost = await stored(page, 'sg:drift-king:ghost');
  assert.ok(ghost.p.length > 50, 'the best run is kept as a ghost');
  assert.match(await page.textContent('#oScore'), /\d/);
  assert.equal(await page.isVisible('#oNew'), true, 'a new record');
});

test('holding the mouse on the road is the button', async t => {
  const page = await openGame(t, env, 'drift-king', { storage: { [KEY]: OLD } });
  await page.click('#btnPlay');
  await step(page, 2);
  const head = (await page.evaluate(() => __game.car.head));
  await page.mouse.move(640, 500); await page.mouse.down();
  await step(page, 12);
  assert.ok(await page.evaluate(() => __game.car.turning > 0.5), 'the car turns while the mouse is down');
  await page.mouse.up();
  await step(page, 30);
  assert.notEqual(await page.evaluate(() => __game.car.head), head);
});

test('P pauses and keeps the car still, R restarts and the open run counts as a quit', async t => {
  const page = await openGame(t, env, 'drift-king', { storage: { [KEY]: OLD } });
  await tap(page, 'Enter');
  await page.evaluate(() => __game.pilot(true));
  await step(page, 90);
  await tap(page, 'KeyP');
  assert.equal(await page.evaluate(() => __game.mode), 'paused');
  const p = await page.evaluate(() => __game.car.progress);
  await step(page, 60);
  assert.equal(await page.evaluate(() => __game.car.progress), p, 'a paused run does not move');
  await tap(page, 'KeyR');
  assert.equal(await page.evaluate(() => __game.mode), 'play');
  assert.ok(await page.evaluate(() => __game.car.progress < 1));
  assert.deepEqual(await log(page), ['round:run', 'quit', 'round:run']);
  await tap(page, 'Escape');
  assert.equal(await page.evaluate(() => __game.mode), 'paused');
  await page.click('#btnMenu');
  assert.equal(await page.evaluate(() => __game.mode), 'title');
  assert.deepEqual(await log(page), ['round:run', 'quit', 'round:run', 'quit']);
});

test('the old game\'s save keeps its record and cars, the garage sells cars, and a full disk warns', async t => {
  const page = await openGame(t, env, 'drift-king', { storage: { [KEY]: { v: 1, best: 420, bestDist: 300, coins: 100, gems: 10, owned: ['red', 'duck'], car: 'duck', runs: 30, done: [] } } });
  assert.match(await page.textContent('#tBest'), /420/);
  assert.match(await page.textContent('#tCoins'), /150/);
  assert.equal(await page.isVisible('#garageDot'), true, 'a car can be bought');
  await page.click('#btnGarage');
  assert.equal(await page.evaluate(() => __game.mode), 'garage');
  assert.equal(await page.locator('#cars .car').count(), 12);
  assert.equal(await page.getAttribute('#cars .car.on', 'data-id'), 'duck');
  await page.click('.car[data-id="taxi"]');
  let saved = await stored(page, KEY);
  assert.equal(saved.v, 2);
  assert.equal(saved.coins, 90);
  assert.equal(saved.car, 'taxi');
  assert.deepEqual(saved.owned, ['red', 'duck', 'taxi']);
  assert.equal(saved.bestDist, 0);
  await page.click('.car[data-id="king"]');
  assert.equal((await stored(page, KEY)).car, 'taxi', 'too dear: nothing changes');
  await page.evaluate(() => { h.failSave = true; });
  await page.click('.car[data-id="duck"]');
  assert.equal(await page.isVisible('.sg-save-status'), true, 'the save warning shows');
  await page.evaluate(() => { h.failSave = false; });
  await page.click('.sg-save-status button');
  saved = await stored(page, KEY);
  assert.equal(saved.car, 'duck', 'the retry wrote the change kept in memory');
  await tap(page, 'Escape');
  assert.equal(await page.evaluate(() => __game.mode), 'title');
});

test('missions finished in a run pay coins and the next ones show', async t => {
  const page = await openGame(t, env, 'drift-king', { storage: { [KEY]: OLD }, dda: 0.2 });
  await page.click('#btnPlay');
  await page.evaluate(() => __game.pilot(true));
  await stepUntil(page, () => __game.state.score >= 150, 2400, 30);
  await page.evaluate(() => __game.pilot(false));
  await stepUntil(page, () => __game.mode === 'over', 900, 10);
  const saved = await stored(page, KEY);
  assert.ok(saved.done.includes('s150'), 'the 150-point mission is done');
  assert.ok(saved.done.includes('p3'), 'three perfect corners in a row is done');
  assert.ok(saved.coins >= 55, 'mission rewards are paid');
  await page.click('#btnOverMenu');
  assert.doesNotMatch(await page.textContent('#tMissions'), /150 نقطة/);
});

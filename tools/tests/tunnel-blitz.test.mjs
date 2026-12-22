// نفق السرعة in real Chromium: start from the title, steer with the keys and the mouse, the
// first-time coach, crash and play again with one key, pause and restart, warp starts from a
// zone already reached, the shop, saves from the old game and a full disk, with no errors.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChromium } from '../browser.mjs';
import { startTestServer } from '../test-server.mjs';
import { openClassicGame, step, state, log, stored, stepUntil, tap } from '../lib/game-harness.mjs';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const root = process.env.SG_ROOT ? path.resolve(repo, process.env.SG_ROOT) : repo;
const env = {};
before(async () => { env.server = await startTestServer(root); env.browser = await launchChromium(); });
after(async () => { await env.browser?.close(); await env.server?.close(); });
const KEY = 'sg:tunnel-blitz:save';

test('Enter starts a run, the arrows spin the tunnel, the coach goes away, a crash and Space play again', async t => {
  const page = await openClassicGame(t, env, 'tunnel-blitz', { dda: 0.3 });
  assert.equal((await state(page)).screen, 'title');
  await tap(page, 'Enter');
  let s = await state(page);
  assert.equal(s.screen, 'play');
  assert.deepEqual(await log(page), ['round:endless']);
  assert.equal(await page.isVisible('#coach'), true, 'a first run shows the coach');
  const rot = s.rot;
  await page.keyboard.down('ArrowRight'); await step(page, 50); await page.keyboard.up('ArrowRight');
  s = await state(page);
  assert.notEqual(s.rot, rot, 'the arrow spins the tunnel');
  assert.equal(await page.isVisible('#coach'), false, 'steering dismisses the coach');
  assert.deepEqual(await page.evaluate(() => h.tutorial), ['start', 'done']);
  // flying straight on ends the run
  await stepUntil(page, () => __game.state.screen === 'over', 4000, 30);
  assert.deepEqual(await log(page), ['round:endless', 'end']);
  assert.equal((await page.evaluate(() => h.results)).length, 1, 'one difficulty result per run');
  const saved = await stored(page, KEY);
  assert.equal(saved.runs, 1);
  assert.ok(saved.best > 0);
  assert.equal(saved.coach, true);
  await tap(page, 'Space');
  assert.equal((await state(page)).screen, 'play');
  assert.deepEqual(await log(page), ['round:endless', 'end', 'round:endless']);
});

test('the mouse held on one side steers that way', async t => {
  const page = await openClassicGame(t, env, 'tunnel-blitz', { storage: { [KEY]: { runs: 3, coach: true } } });
  await page.click('#playBtn');
  await step(page, 2);
  const a = (await state(page)).rot;
  await page.mouse.move(1100, 400); await page.mouse.down();
  await step(page, 20);
  assert.equal((await state(page)).steer, 1, 'right half steers right');
  await page.mouse.up(); await page.mouse.move(150, 400); await page.mouse.down();
  await step(page, 5);
  assert.equal((await state(page)).steer, -1, 'left half steers left');
  await page.mouse.up();
  assert.notEqual((await state(page)).rot, a);
});

test('P pauses and keeps the run still, R restarts and the open run counts as a quit', async t => {
  const page = await openClassicGame(t, env, 'tunnel-blitz', { storage: { [KEY]: { runs: 3, coach: true } } });
  await tap(page, 'Enter');
  await page.evaluate(() => __game.invincible(true));
  await step(page, 60);
  await tap(page, 'KeyP');
  const s = await state(page);
  assert.equal(s.screen, 'pause');
  await step(page, 60);
  assert.equal((await state(page)).D, s.D, 'a paused run does not move');
  await tap(page, 'KeyR');
  assert.equal((await state(page)).screen, 'play');
  assert.ok((await state(page)).D < 2);
  assert.deepEqual(await log(page), ['round:endless', 'quit', 'round:endless']);
});

test('old saves keep their record and ships, and a reached zone can be the start', async t => {
  const page = await openClassicGame(t, env, 'tunnel-blitz', { storage: { [KEY]: { best: 500, bestZone: 4, orbs: 150, ships: ['blitz', 'bee'], tunnels: ['grid'], ship: 'bee', tunnel: 'grid', runs: 8, mdone: [1, 1, 1] } } });
  assert.match(await page.textContent('#tBest'), /500/);
  assert.equal(await page.locator('#warpList button').count(), 4);
  await page.click('#warpList button[data-zone="3"]');
  await page.click('#playBtn');
  await step(page, 3);
  const s = await state(page);
  assert.equal(s.zone, 3);
  assert.equal(s.from, 3);
  assert.deepEqual(await log(page), ['round:z3']);
  await page.evaluate(() => __game.invincible(true));
  await step(page, 120);
  assert.ok((await state(page)).score > 0);
});

test('the shop sells a ship for orbs, and a full disk warns without losing progress', async t => {
  const page = await openClassicGame(t, env, 'tunnel-blitz', { storage: { [KEY]: { orbs: 100, runs: 2, coach: true } } });
  await page.click('#shopBtn');
  await page.click('.item[data-id="bubble"]');
  let saved = await stored(page, KEY);
  assert.equal(saved.orbs, 20);
  assert.equal(saved.ship, 'bubble');
  assert.deepEqual(saved.ships, ['blitz', 'bubble']);
  await page.click('.item[data-id="manta"]');
  assert.equal((await stored(page, KEY)).ship, 'bubble', 'too dear: nothing changes');
  await page.evaluate(() => { h.failSave = true; });
  await page.click('.item[data-id="blitz"]');
  assert.equal(await page.isVisible('.sg-save-status'), true, 'the save warning shows');
  await page.evaluate(() => { h.failSave = false; });
  await page.click('.sg-save-status button');
  saved = await stored(page, KEY);
  assert.equal(saved.ship, 'blitz', 'the retry wrote the change kept in memory');
});

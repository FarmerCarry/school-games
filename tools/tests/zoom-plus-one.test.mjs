// زوووم +1 in real Chromium: Enter starts, holding ↑ runs (+1 per keycap row), ← → change
// lanes, the perfect jump on the ramp's green tip, a cleared stage, a bloop that still pays,
// pause, the mouse, the shop, rebirth, old saves and a full disk, with no errors.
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
const KEY = 'sg:zoom-plus-one:save';
const st = page => page.evaluate(() => __game.state);
const open = (t, opts = {}) => openClassicGame(t, env, 'zoom-plus-one', opts);

test('Enter starts; holding ↑ runs and every new keycap row is +1; ← → change lanes; Esc pauses and freezes the road', async t => {
  const page = await open(t);
  assert.equal((await st(page)).screen, 'title');
  await tap(page, 'Enter');
  let s = await st(page);
  assert.equal(s.screen, 'play');
  assert.deepEqual(await log(page), ['round:st1']);
  assert.deepEqual(await page.evaluate(() => h.tutorial), ['start']);
  assert.equal(await page.isVisible('#coach'), true, 'the first run explains how to run');
  await page.keyboard.down('ArrowUp'); await step(page, 90);
  s = await st(page);
  assert.ok(s.z > 3, 'running');
  assert.ok(s.steps >= 5 && s.speed >= s.steps);
  await page.keyboard.up('ArrowUp'); await step(page, 40);
  const still = await st(page);
  await step(page, 20);
  assert.equal((await st(page)).z, still.z, 'letting go stops the runner');
  await tap(page, 'ArrowLeft');
  assert.equal((await st(page)).lane, 1);
  await tap(page, 'ArrowRight'); await tap(page, 'ArrowRight');
  assert.equal((await st(page)).lane, 3);
  await tap(page, 'Escape');
  assert.equal((await st(page)).screen, 'pause');
  const frozen = await st(page);
  await page.keyboard.down('ArrowUp'); await step(page, 30); await page.keyboard.up('ArrowUp');
  assert.equal((await st(page)).z, frozen.z, 'nothing moves while paused');
  await page.click('#btnResume');
  assert.equal((await st(page)).screen, 'play');
  await page.click('#btnPause');
  await page.click('#btnRestart');
  s = await st(page);
  assert.ok(s.screen === 'play' && s.z < 0, 'restart puts the runner back on the start pad');
  assert.deepEqual(await log(page), ['round:st1', 'quit', 'round:st1']);
});

test('stage 1 is won on the first run: trophies, the island, stage 2 and a save that survives a reload', async t => {
  const page = await open(t);
  await tap(page, 'Enter');
  await page.keyboard.down('ArrowUp');
  await stepUntil(page, () => __game.state.clears === 1, 1500, 10);
  await page.keyboard.up('ArrowUp');
  const s = await st(page);
  assert.equal(s.stage, 2);
  assert.ok(s.wins >= 5, 'the stage reward');
  assert.deepEqual((await log(page)).slice(0, 2), ['round:st1', 'win']);
  assert.match(await page.textContent('#banner'), /الجزيرة/);
  assert.deepEqual(await page.evaluate(() => h.tutorial), ['start', 'done']);
  await stepUntil(page, () => __game.state.phase === 'run', 200, 10);
  assert.deepEqual((await log(page)).slice(0, 3), ['round:st1', 'win', 'round:st2']);
  const saved = await stored(page, KEY);
  assert.equal(saved.stage, 2);
  assert.equal(saved.coach, true);
  await page.reload();
  await page.waitForFunction(() => window.__game && window.h);
  assert.equal(await page.textContent('#tStage'), '2');
});

test('short of the need: a bloop pays for the rings passed, the same stage again, the speed kept; letting go on the tip is a perfect jump', async t => {
  const page = await open(t, { storage: { [KEY]: { stage: 4, speed: 300, best: 4, wins: 0, coach: true } } });
  await tap(page, 'Enter');
  await page.evaluate(() => __game.toRamp());
  await page.keyboard.down('ArrowUp');
  await stepUntil(page, () => __game.state.phase === 'fall', 400, 5);
  await page.keyboard.up('ArrowUp');
  let s = await st(page);
  assert.equal(s.stage, 4);
  assert.ok(s.frac > 0.25 && s.frac < 1);
  assert.ok(s.wins > 0, 'the rings passed pay trophies');
  assert.equal(s.perfect, false);
  assert.match(await page.textContent('#banner'), /%/);
  const speed = s.speed;
  await stepUntil(page, () => __game.state.phase === 'run' && __game.state.z < 0, 200, 5);
  assert.equal((await st(page)).speed, speed, 'the speed is kept');
  assert.deepEqual(await log(page), ['round:st4', 'lose', 'round:st4']);
  // now let go on the green tip
  await page.evaluate(() => __game.toRamp());
  await page.keyboard.down('ArrowUp');
  await stepUntil(page, () => __game.state.phase === 'run' && __game.state.z > __game.state.rows + 2.6, 200, 1);
  assert.equal(await page.textContent('#coach'), 'اترك الآن! ⭐');
  await page.keyboard.up('ArrowUp');
  await step(page, 2);
  s = await st(page);
  assert.equal(s.phase, 'fly');
  assert.equal(s.perfect, true);
  assert.equal(s.perfects, 1);
});

test('the mouse: holding the button on the road runs and the pointer picks the lane', async t => {
  const page = await open(t);
  await page.click('#btnPlay');
  const box = await page.evaluate(() => { const r = document.getElementById('game').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
  await page.mouse.move(box.x + box.w * 0.15, box.y + box.h * 0.75);
  await page.mouse.down();
  await step(page, 60);
  let s = await st(page);
  assert.ok(s.z > 0, 'holding the mouse runs');
  assert.ok(s.lane <= 1, 'the pointer on the left picks a left lane');
  await page.mouse.move(box.x + box.w * 0.85, box.y + box.h * 0.75, { steps: 2 });
  await step(page, 30);
  s = await st(page);
  assert.ok(s.lane >= 3, 'and on the right a right lane');
  await page.mouse.up();
  await step(page, 40);
  const z = (await st(page)).z;
  await step(page, 20);
  assert.equal((await st(page)).z, z, 'letting go stops');
});

test('the shop: shoes and ×2 trophies cost trophies, runners are bought and worn; a rebirth from stage 11', async t => {
  const page = await open(t, { storage: { [KEY]: { stage: 11, best: 11, speed: 5000, wins: 100, coach: true } } });
  assert.equal(await page.isVisible('#shopDot'), true, 'the shop badge says something is affordable');
  await page.click('#btnShop');
  assert.equal((await st(page)).screen, 'shop');
  await page.click('.up[data-item="shoes"]');
  assert.equal((await st(page)).shoes, 1);
  assert.equal((await st(page)).wins, 94);
  await page.click('.up[data-item="winx"]');
  assert.equal((await st(page)).winx, 1);
  await page.click('.runner[data-item="skin:8"]');
  assert.equal((await st(page)).skin, 0, 'too expensive');
  assert.match(await page.textContent('#shopMsg'), /تحتاج/);
  await page.click('.runner[data-item="skin:1"]');
  assert.equal((await st(page)).skin, 1);
  assert.equal((await stored(page, KEY)).skins[1], true);
  await page.click('#btnShopDone');
  assert.equal(await page.isVisible('#btnRebirth'), true);
  await page.click('#btnRebirth');
  await page.click('#btnRebirthGo');
  const s = await st(page);
  assert.deepEqual([s.screen, s.stage, s.speed, s.rebirths], ['title', 1, 0, 1]);
  await page.click('#btnPlay');
  await page.keyboard.down('ArrowUp'); await step(page, 60); await page.keyboard.up('ArrowUp');
  const r = await st(page);
  assert.equal(r.speed % 2, 0, 'every step now counts double');
});

test('a save that fails says so and the game keeps going; Retry saves once storage works', async t => {
  const page = await open(t, { failKey: KEY });
  await page.evaluate(() => { h.failSave = true; });
  await tap(page, 'Enter');
  await page.keyboard.down('ArrowUp');
  await stepUntil(page, () => __game.state.clears === 1, 1500, 10);
  await page.keyboard.up('ArrowUp');
  assert.equal(await page.isVisible('.sg-save-status'), true);
  assert.equal(await stored(page, KEY), null);
  await page.evaluate(() => { h.failSave = false; });
  await page.click('.sg-save-status button');
  assert.equal((await stored(page, KEY)).stage, 2);
});

// قفزة الإيقاع in real Chromium: Play from the title, the first-song coach, a crash and the instant
// retry, a finished song opening the next, practice checkpoints, pause and restart, the endless
// remix, Bloop's colours, and saves from the old game, with no errors and no network.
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
const KEY = 'sg:beat-dash:save';
const PLAYED = { v: 2, tut: true, attempts: 5, unlocked: 1 };

test('Space plays the first song, the coach shows at the first thorn, a crash retries by itself', async t => {
  const page = await openClassicGame(t, env, 'beat-dash', { dda: 0.3 });
  assert.equal(await page.evaluate(() => __game.scene), 'title');
  await tap(page, 'Space');
  let s = await state(page);
  assert.equal(s.scene, 'play'); assert.equal(s.level, 'first-jump'); assert.equal(s.attempt, 1);
  assert.deepEqual(await log(page), ['round:first-jump']);
  assert.deepEqual(await page.evaluate(() => h.tutorial), ['start']);
  await stepUntil(page, () => !document.getElementById('coach').hidden, 400, 2);
  await stepUntil(page, () => __game.state.dead, 200, 2);
  assert.deepEqual(await log(page), ['round:first-jump', 'lose']);
  assert.equal((await page.evaluate(() => h.results)).length, 1);
  assert.ok((await stored(page, KEY)).best['first-jump'] > 0, 'the best percent is saved');
  await step(page, 40);
  s = await state(page);
  assert.equal(s.attempt, 2, 'a new attempt starts by itself');
  assert.equal(s.dead, false);
  assert.ok(s.x < 1);
  assert.deepEqual(await log(page), ['round:first-jump', 'lose', 'round:first-jump']);
});

test('a finished song opens the next one, and Space plays it', async t => {
  const page = await openClassicGame(t, env, 'beat-dash', { storage: { [KEY]: PLAYED } });
  await page.click('#b-play');
  await page.evaluate(() => __game.bot(true));
  await stepUntil(page, () => __game.scene === 'win', 2400, 30);
  assert.deepEqual(await log(page), ['round:first-jump', 'win']);
  const saved = await stored(page, KEY);
  assert.equal(saved.done['first-jump'], true);
  assert.equal(saved.best['first-jump'], 100);
  assert.match(await page.textContent('#wNews'), /درجات النيون/);
  await step(page, 40);
  await tap(page, 'Space');
  assert.equal((await state(page)).level, 'neon-steps');
  await page.evaluate(() => __game.bot(false));
  await tap(page, 'Escape');
  await page.click('#b-menu');
  assert.equal(await page.evaluate(() => __game.scene), 'levels');
  assert.equal(await page.locator('.lv.locked').count(), 4, 'two songs open, four locked');
});

test('practice respawns at a checkpoint and keeps one round open', async t => {
  const page = await openClassicGame(t, env, 'beat-dash', { storage: { [KEY]: PLAYED } });
  await page.click('#b-levels');
  await page.check('#b-practice');
  await page.click('.lv[data-i="0"]');
  let s = await state(page);
  assert.equal(s.practice, true);
  assert.deepEqual(await log(page), ['round:first-jump:practice']);
  await page.evaluate(() => __game.bot(true));
  await stepUntil(page, () => __game.state.checkpoints >= 3, 1800, 30);
  await page.evaluate(() => __game.bot(false));
  await stepUntil(page, () => __game.state.dead, 600, 2);
  const deadX = (await state(page)).x;
  await step(page, 40);
  s = await state(page);
  assert.equal(s.dead, false);
  assert.ok(s.x > 10 && s.x < deadX, `back at a checkpoint (${s.x.toFixed(1)}), not the start`);
  assert.deepEqual(await log(page), ['round:first-jump:practice'], 'a practice death does not end the round');
  assert.equal((await stored(page, KEY)).best['first-jump'] || 0, 0, 'practice does not set a best');
});

test('P pauses and keeps Bloop still, R restarts, the menu closes the round', async t => {
  const page = await openClassicGame(t, env, 'beat-dash', { storage: { [KEY]: PLAYED } });
  await page.evaluate(() => __game.start(0));
  await page.evaluate(() => __game.bot(true));
  await step(page, 120);
  await tap(page, 'KeyP');
  const s = await state(page);
  assert.equal(s.paused, true);
  assert.equal(await page.isVisible('#scr-pause'), true);
  await step(page, 60);
  assert.equal((await state(page)).x, s.x);
  await tap(page, 'KeyR');
  assert.equal((await state(page)).paused, false);
  assert.ok((await state(page)).x < 1);
  assert.deepEqual(await log(page), ['round:first-jump', 'quit', 'round:first-jump']);
  await tap(page, 'Escape');
  await page.click('#b-resume');
  assert.equal((await state(page)).paused, false);
  await tap(page, 'Escape');
  await page.click('#b-menu');
  assert.equal(await page.evaluate(() => __game.scene), 'levels');
  assert.deepEqual(await log(page), ['round:first-jump', 'quit', 'round:first-jump', 'quit']);
});

test('the endless remix scores beats and keeps the best', async t => {
  const page = await openClassicGame(t, env, 'beat-dash', { storage: { [KEY]: PLAYED }, dda: 0.2 });
  await page.click('#b-endless');
  await page.evaluate(() => __game.bot(true));
  await step(page, 600);
  let s = await state(page);
  assert.equal(s.endless, true);
  assert.ok(s.score > 10, `scored ${s.score}`);
  await page.evaluate(() => __game.bot(false));
  await stepUntil(page, () => __game.state.dead, 900, 5);
  assert.deepEqual((await log(page)).slice(0, 2), ['round:endless', 'lose']);
  const saved = await stored(page, KEY);
  assert.ok(saved.endless >= s.score);
  await page.evaluate(a => { window.lastAttempt = a; }, s.attempt);
  await stepUntil(page, () => __game.state.attempt > window.lastAttempt && !__game.state.dead, 200, 2);
  assert.ok((await state(page)).x < 2, 'a fresh remix starts by itself');
});

test('the old game\'s finished songs stay open, colours unlock with stars, and a full disk warns', async t => {
  const page = await openClassicGame(t, env, 'beat-dash', { storage: {
    'sg:beat-dash:done': { 'first-song': true, 'neon-steps': true }, 'sg:beat-dash:total': { attempts: 300, jumps: 2000 }, 'sg:beat-dash:tut': 1
  } });
  await page.click('#b-levels');
  assert.equal(await page.locator('.lv.locked').count(), 3, 'three songs open');
  await page.click('.lv[data-i="5"]', { force: true });
  assert.equal(await page.evaluate(() => __game.scene), 'levels', 'a locked song does not start');
  await page.click('#b-lv-back');
  await page.click('#b-skins');
  assert.equal(await page.locator('#skList .sk.locked').count(), 6, 'no stars yet: two colours to pick from');
  await page.click('#skList .sk[data-id="berry"]');
  let saved = await stored(page, KEY);
  assert.equal(saved.skin, 'berry');
  assert.equal(saved.attempts, 300);
  await page.click('#hatList .sk[data-id="crown"]', { force: true });
  assert.equal((await stored(page, KEY)).hat, 'none', 'a locked hat is not picked');
  await page.evaluate(() => { h.failSave = true; });
  await page.click('#skList .sk[data-id="bloop"]');
  assert.equal(await page.isVisible('.sg-save-status'), true, 'the save warning shows');
  await page.evaluate(() => { h.failSave = false; });
  await page.click('.sg-save-status button');
  saved = await stored(page, KEY);
  assert.equal(saved.skin, 'bloop', 'the retry wrote the change kept in memory');
});

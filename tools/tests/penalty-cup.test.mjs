// كأس الترجيح in real Chromium: Enter starts the first cup match; a perfect strike in the top
// corner scores; reading the kicker and diving late saves (golden when very late); a won match
// gives stars, coins and the next team; a lost one gives none; pause, restart and the menu;
// the striker challenge, two players on one keyboard, the gloves shop, the mouse, old saves
// and a full disk, with no errors.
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
const KEY = 'sg:penalty-cup:save_v1';
const st = page => page.evaluate(() => __game.state);
const open = (t, opts = {}) => openClassicGame(t, env, 'penalty-cup', { failKey: KEY, ...opts });

async function shoot(page, x, y) {
  await stepUntil(page, () => __game.state.phase === 'aim', 600, 5);
  await page.evaluate(([x, y]) => { __game.setAim(x, y); __game.perfectSoon(); }, [x, y]);
  await tap(page, 'Space');
  await stepUntil(page, () => __game.state.phase === 'result', 200, 2);
  return st(page);
}
const goal = page => shoot(page, 0.75, 0.85);
const miss = page => shoot(page, 0, 1.15);
// keep: gloves on the ball and a dive `late` frames into the flight (or none)
async function keep(page, { save = true, late = 20 } = {}) {
  await stepUntil(page, () => __game.state.phase === 'kflight', 600, 2);
  await page.evaluate(save => {
    const k = __game.state.kick;
    if (save) __game.gloveToKick(); else __game.gloveTo(k.x > 0 ? -1 : 1, k.y > 0.5 ? 0 : 1);
  }, save);
  if (late != null) { await step(page, late); await tap(page, 'Space', 1); }
  await stepUntil(page, () => __game.state.phase === 'result', 200, 2);
  return st(page);
}

test('Enter starts the first cup match; the aim sweeps by itself; a perfect top-corner strike scores', async t => {
  const page = await open(t);
  assert.equal((await st(page)).screen, 'title');
  await tap(page, 'Enter');
  let s = await st(page);
  assert.deepEqual([s.screen, s.mode, s.phase, s.turnRole], ['play', 'cup', 'intro', 'shoot']);
  assert.deepEqual(await log(page), ['round:c1']);
  assert.deepEqual(await page.evaluate(() => h.tutorial), ['start']);
  await stepUntil(page, () => __game.state.phase === 'aim', 200, 5);
  const a = (await st(page)).aim; await step(page, 30);
  assert.notDeepEqual((await st(page)).aim, a, 'the aim drifts until the child aims');
  assert.equal(await page.isVisible('#prompt kbd'), true, 'the first shot explains the keys');
  s = await goal(page);
  assert.deepEqual([s.last, s.you, s.shots], ['goal', 1, 1]);
  assert.ok(s.score >= 200, 'a perfect corner goal pays extra');
  assert.equal(await page.locator('#dotsYou i.g').count(), 1);
  assert.ok(s.fire > 0, 'goals fill the fire meter');
});

test('keeping: the gloves on the ball and a late dive save; a very late dive is golden; the wrong side lets it in', async t => {
  const page = await open(t);
  await tap(page, 'Enter');
  await goal(page);
  await stepUntil(page, () => __game.state.phase === 'tell', 300, 5);
  assert.equal((await st(page)).turnRole, 'keep');
  assert.match(await page.textContent('#turn'), /احرس/);
  let s = await keep(page, { late: 20 });
  assert.equal(s.last, 'save');
  assert.deepEqual(await page.evaluate(() => h.tutorial), ['start', 'done']);
  await goal(page);
  s = await keep(page, { late: 30 });
  assert.deepEqual([s.last, s.golden], ['save', true]);
  await goal(page);
  s = await keep(page, { save: false, late: null });
  assert.equal(s.last, 'goal');
  assert.deepEqual([s.you, s.them], [3, 1]);
});

test('a won match gives stars and coins, opens the next team, and Enter plays it', async t => {
  const page = await open(t);
  await tap(page, 'Enter');
  for (let i = 0; i < 3; i++) { await goal(page); await keep(page); }
  await stepUntil(page, () => __game.state.screen === 'over', 200, 5);
  const s = await st(page);
  assert.deepEqual([s.done, s.winner], [true, 'you']);
  assert.deepEqual(await log(page), ['round:c1', 'win']);
  assert.equal(await page.isVisible('#btnNext'), true);
  assert.match(await page.textContent('#oTitle'), /فزت/);
  const save = await stored(page, KEY);
  assert.equal(save.unlocked, 1);
  assert.ok(save.stars[0] >= 1 && save.coins > 10);
  assert.ok(save.bestScore >= s.score);
  await step(page, 30);
  await tap(page, 'Enter');
  assert.deepEqual(await log(page), ['round:c1', 'win', 'round:c2']);
  assert.match(await page.textContent('#nThem'), /قراصنة/);
});

test('a lost match gives no stars and keeps the next team locked; Again replays the same team', async t => {
  const page = await open(t);
  await tap(page, 'Enter');
  for (let i = 0; i < 3; i++) {
    await miss(page);
    if ((await st(page)).done) break;
    await keep(page, { save: false, late: null });
  }
  await stepUntil(page, () => __game.state.screen === 'over', 200, 5);
  assert.deepEqual(await log(page), ['round:c1', 'lose']);
  assert.equal(await page.isVisible('#btnNext'), false);
  const save = await stored(page, KEY);
  assert.deepEqual([save.unlocked, save.stars[0]], [0, 0]);
  await page.click('#btnAgain');
  assert.deepEqual(await log(page), ['round:c1', 'lose', 'round:c1']);
});

test('Esc pauses and freezes the match; P resumes; Restart starts it over; the menu logs a quit once', async t => {
  const page = await open(t);
  await tap(page, 'Enter');
  await goal(page);
  await tap(page, 'Escape');
  let s = await st(page);
  assert.equal(s.screen, 'pause');
  await step(page, 60);
  assert.equal((await st(page)).time, s.time, 'nothing moves while paused');
  await tap(page, 'KeyP');
  assert.equal((await st(page)).screen, 'play');
  await tap(page, 'Escape');
  await page.click('#btnRestart');
  s = await st(page);
  assert.deepEqual([s.screen, s.shots, s.actions, s.score, s.you], ['play', 0, 0, 0, 0]);
  await tap(page, 'Escape');
  await page.click('#btnMenu');
  assert.equal((await st(page)).screen, 'title');
  assert.deepEqual(await log(page), ['round:c1', 'quit', 'round:c1', 'quit']);
});

test('the striker challenge counts goals until three misses and keeps the best streak', async t => {
  const page = await open(t);
  await page.click('#btnStriker');
  assert.deepEqual(await log(page), ['round:endless']);
  for (let i = 0; i < 3; i++) await goal(page);
  for (let i = 0; i < 3; i++) await miss(page);
  await stepUntil(page, () => __game.state.screen === 'over', 200, 5);
  assert.deepEqual(await log(page), ['round:endless', 'end']);
  assert.equal(await page.textContent('#oScore'), '3');
  assert.equal((await stored(page, KEY)).bestStreak, 3);
});

test('two players on one keyboard pick in secret: the same zone is saved, another column scores', async t => {
  const page = await open(t);
  await page.click('#btnDuo');
  assert.deepEqual(await log(page), ['round:duo']);
  await stepUntil(page, () => __game.state.phase === 'pick', 200, 5);
  // player 1 shoots: A moves the pick left, Space locks; player 2 keeps: Enter locks the middle
  await tap(page, 'KeyA'); await tap(page, 'Space');
  assert.equal((await st(page)).phase, 'pick', 'one lock is not enough');
  await tap(page, 'Enter');
  await stepUntil(page, () => __game.state.phase === 'result', 200, 2);
  assert.deepEqual([(await st(page)).last, (await st(page)).you], ['goal', 1]);
  await stepUntil(page, () => __game.state.phase === 'pick', 300, 5);
  assert.equal((await st(page)).turnRole, 'keep');
  // player 2 shoots (arrows + Enter), player 1 keeps the same zone (Space)
  await tap(page, 'ArrowRight'); await tap(page, 'Enter');
  await tap(page, 'KeyD'); await tap(page, 'Space');
  await stepUntil(page, () => __game.state.phase === 'result', 200, 2);
  assert.deepEqual([(await st(page)).last, (await st(page)).them], ['save', 0]);
});

test('the gloves shop: too few coins says so; coins buy and wear a glove that the save remembers', async t => {
  const page = await open(t);
  await page.click('#btnShop');
  await page.click('.gl[data-id="tiger"]');
  assert.match(await page.textContent('#shopMsg'), /عملات/);
  await page.evaluate(() => __game.give(100));
  await page.click('.gl[data-id="tiger"]');
  assert.equal(await page.getAttribute('.gl[data-id="tiger"]', 'aria-pressed'), 'true');
  const save = await stored(page, KEY);
  assert.deepEqual([save.coins, save.equippedGlove, save.ownedGloves.tiger], [40, 'tiger', true]);
  await page.click('#btnShopBack');
  assert.equal((await st(page)).screen, 'title');
});

test('the mouse: moving aims, a click on the field kicks; the cup map plays an open team', async t => {
  const page = await open(t, { storage: { [KEY]: { unlocked: 2, stars: [3, 1, 0, 0, 0], coins: 50, tutDone: true } } });
  assert.equal(await page.textContent('#tStars'), '4');
  await page.click('#btnCup');
  assert.equal(await page.locator('.team.locked').count(), 2);
  await page.click('.team[data-i="1"]');
  assert.deepEqual(await log(page), ['round:c2']);
  await stepUntil(page, () => __game.state.phase === 'aim', 200, 5);
  const box = await page.locator('#game').boundingBox();
  const sx = box.width / 1280, sy = box.height / 720;
  await page.mouse.move(box.x + (640 + 0.6 * 290) * sx, box.y + (420 - 0.7 * 270) * sy);
  await step(page, 2);
  const aim = (await st(page)).aim;
  assert.ok(Math.abs(aim.x - 0.6) < 0.05 && Math.abs(aim.y - 0.7) < 0.05, JSON.stringify(aim));
  await page.mouse.down(); await step(page, 1); await page.mouse.up();
  assert.equal((await st(page)).shots, 1);
});

test('old saves keep their stars; a damaged save starts fresh; a full disk warns and Retry saves', async t => {
  const page = await open(t, { storage: { [KEY]: '{oops' } });
  assert.equal(await page.textContent('#tStars'), '0');
  await page.evaluate(() => { h.failSave = true; });
  await page.click('#btnStriker');
  await miss(page); await miss(page); await miss(page);
  await stepUntil(page, () => __game.state.screen === 'over', 200, 5);
  assert.equal(await page.isVisible('.sg-save-status'), true);
  await page.evaluate(() => { h.failSave = false; });
  await page.click('.sg-save-status button');
  assert.ok(await stored(page, KEY));
});

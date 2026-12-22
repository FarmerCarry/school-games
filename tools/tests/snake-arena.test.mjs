// ساحة الثعابين in real Chromium: start from the title, steer with the keys, boost, pop a bot,
// pause and restart, crash and play again with one key, records and unlocks saved once (also
// when the page is left mid-run), the skins screen, old saves and a full disk, with no errors.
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
const STATS = 'sg:snake-arena:stats';
const open = (t, opts = {}) => openClassicGame(t, env, 'snake-arena', { failKey: STATS, ...opts });

test('Enter starts a run; the arrows steer, Space boosts, popping a bot counts, a crash and Space play again', async t => {
  const page = await open(t, { dda: 0.3 });
  assert.equal(await state(page), 'title');
  await tap(page, 'Enter');
  assert.equal(await state(page), 'play');
  assert.deepEqual(await log(page), ['round:endless']);
  assert.deepEqual(await page.evaluate(() => h.tutorial), ['start'], 'a first game starts the tutorial');
  assert.equal(await page.isVisible('#coach'), true);
  await page.evaluate(() => __game.god(9999));
  const a0 = (await page.evaluate(() => __game.player)).ang;
  await page.keyboard.down('ArrowRight'); await step(page, 20); await page.keyboard.up('ArrowRight');
  const p1 = await page.evaluate(() => __game.player);
  assert.equal(await page.evaluate(() => __game.kb), true, 'the arrows switch to key steering');
  assert.notEqual(p1.ang, a0, 'the arrow turned the snake');
  await page.evaluate(() => __game.setMass(80));
  await page.keyboard.down('Space'); await step(page, 30);
  const boosted = await page.evaluate(() => __game.player);
  await page.keyboard.up('Space');
  assert.equal(boosted.boosting, true);
  assert.ok(boosted.len < 80, 'boosting spends length');
  // a bot steered into the player's body pops and counts as the player's kill
  await page.evaluate(() => __game.trapBot());
  await stepUntil(page, () => __game.player.kills === 1, 120, 5);
  assert.match(await page.textContent('#toast'), /فرقعت/);
  assert.equal(await page.textContent('#hKills'), '1');
  assert.ok(await page.locator('#board li.you').count() === 1, 'the player is on the leaderboard');
  // a crash: dying, then the card, then Space plays again
  await page.evaluate(() => __game.killPlayer());
  await step(page, 1);
  assert.equal(await state(page), 'dying');
  await stepUntil(page, () => __game.state === 'over', 200, 10);
  assert.deepEqual(await log(page), ['round:endless', 'end']);
  assert.equal((await page.evaluate(() => h.results)).length, 1, 'one difficulty result per run');
  const saved = await stored(page, STATS);
  assert.equal(saved.games, 1);
  assert.equal(saved.totalKills, 1);
  assert.equal(saved.bestKills, 1);
  assert.ok(saved.bestLen >= 80, 'the peak length is the record, not the length at the crash');
  assert.equal(await page.textContent('#oKills'), '1');
  await tap(page, 'Space');
  assert.equal(await state(page), 'over', 'a key held from the crash does not skip the card');
  await step(page, 30);
  await tap(page, 'Space');
  assert.equal(await state(page), 'play');
  assert.deepEqual(await log(page), ['round:endless', 'end', 'round:endless']);
  assert.equal((await page.evaluate(() => __game.player)).len, 10, 'a fresh snake');
});

test('the mouse steers once it moves and holding the button boosts', async t => {
  const page = await open(t);
  await page.click('#btnPlay');
  await page.evaluate(() => __game.god(9999));
  const a0 = (await page.evaluate(() => __game.player)).ang;
  await step(page, 20);
  assert.ok(Math.abs((await page.evaluate(() => __game.player)).ang - a0) < 0.01, 'a resting mouse does not steer');
  const p = await page.evaluate(() => __game.player);
  // point the mouse straight below the snake's head on screen
  const target = await page.evaluate(() => { const r = document.getElementById('cv').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height * 0.9 }; });
  await page.mouse.move(target.x, target.y, { steps: 3 });
  await step(page, 60);
  const p2 = await page.evaluate(() => __game.player);
  assert.ok(p2.y > p.y + 50 || Math.sin(p2.ang) > 0.8, 'the snake heads toward the pointer');
  await page.evaluate(() => __game.setMass(60));
  await page.mouse.down(); await step(page, 10);
  assert.equal((await page.evaluate(() => __game.player)).boosting, true);
  await page.mouse.up(); await step(page, 2);
  assert.equal((await page.evaluate(() => __game.player)).boosting, false);
});

test('P pauses and freezes the arena, R restarts as a quit, the menu quits, a short run is not a game', async t => {
  const page = await open(t);
  await page.click('#btnPlay');
  await page.evaluate(() => __game.god(9999));
  await step(page, 30);
  await tap(page, 'KeyP');
  assert.equal(await state(page), 'paused');
  assert.equal(await page.isVisible('#pause'), true);
  const before = await page.evaluate(() => [__game.player.x, __game.player.y, __game.info().time]);
  await step(page, 60);
  assert.deepEqual(await page.evaluate(() => [__game.player.x, __game.player.y, __game.info().time]), before, 'nothing moves while paused');
  await tap(page, 'KeyP');
  assert.equal(await state(page), 'play');
  await tap(page, 'KeyR');
  assert.equal(await state(page), 'play');
  assert.deepEqual(await log(page), ['round:endless', 'quit', 'round:endless']);
  await page.click('#btnPause');
  await page.click('#btnMenu');
  assert.equal(await state(page), 'title');
  assert.deepEqual(await log(page), ['round:endless', 'quit', 'round:endless', 'quit']);
  assert.equal(await stored(page, STATS), null, 'runs left within seconds are not saved as games');
});

test('leaving the page mid-run keeps the progress once; the crash adds only what came after', async t => {
  const page = await open(t);
  await page.click('#btnPlay');
  await page.evaluate(() => __game.god(9999));
  await page.evaluate(() => __game.setMass(150));
  await step(page, 120);
  await page.evaluate(() => __game.trapBot());
  await stepUntil(page, () => __game.player.kills === 1, 120, 5);
  await page.evaluate(() => { dispatchEvent(new Event('pagehide')); dispatchEvent(new Event('pagehide')); });
  let saved = await stored(page, STATS);
  assert.equal(saved.totalKills, 1, 'the checkpoint counts the kill once');
  assert.ok(saved.bestLen >= 150);
  assert.equal(saved.games, 0, 'a checkpoint is not a finished game');
  await page.evaluate(() => __game.trapBot());
  await stepUntil(page, () => __game.player.kills === 2, 120, 5);
  await page.evaluate(() => __game.killPlayer());
  await stepUntil(page, () => __game.state === 'over', 200, 10);
  saved = await stored(page, STATS);
  assert.equal(saved.totalKills, 2);
  assert.equal(saved.bestKills, 2);
  assert.equal(saved.games, 1);
});

test('records unlock skins; locked ones say how to get them; the choice and old saves are kept', async t => {
  const page = await open(t, { storage: {
    // a save from the old game: the same stats, skin and name keys
    [STATS]: { bestLen: 260, totalKills: 4, bestKills: 2, games: 6, totalFood: 900, bestTime: 80, bestRank: 3, powerups: 1, top1Time: 0 },
    'sg:snake-arena:skin': '"grape"', 'sg:snake-arena:eyes': '"happy"', 'sg:snake-arena:name': '"صاروخ"'
  } });
  assert.equal(await page.textContent('#tBest'), '260');
  assert.equal(await page.textContent('#tName'), 'صاروخ');
  assert.deepEqual(await page.evaluate(() => __game.prefs), { skin: 'grape', eyes: 'happy', name: 'صاروخ' });
  await page.click('#btnSkins');
  assert.equal(await state(page), 'skins');
  await page.click('#skinGrid .sk[data-id="tiger"]');
  assert.match(await page.textContent('#sReq'), /🔒/, 'a locked skin shows its requirement');
  assert.equal((await page.evaluate(() => __game.prefs)).skin, 'grape');
  await page.click('#skinGrid .sk[data-id="candy"]');
  assert.equal((await page.evaluate(() => __game.prefs)).skin, 'candy');
  assert.equal(await stored(page, 'sg:snake-arena:skin'), 'candy');
  await page.click('#btnSkinsDone');
  assert.equal(await state(page), 'title');
  // reaching a record mid-run announces the new look and the card lists it
  await page.click('#btnPlay');
  await page.evaluate(() => { __game.god(9999); __game.setMass(520); });
  await step(page, 5);
  assert.match(await page.textContent('#toast'), /شكل جديد/);
  await page.evaluate(() => __game.killPlayer());
  await stepUntil(page, () => __game.state === 'over', 200, 10);
  assert.equal(await page.isVisible('#oUnlock'), true);
  assert.equal(await page.isVisible('#oNew'), true, 'a new best length');
  assert.equal((await stored(page, STATS)).games, 7);
});

test('a full disk shows a warning with a retry, and the retry saves the run', async t => {
  const page = await open(t);
  await page.click('#btnPlay');
  await page.evaluate(() => { h.failSave = true; __game.god(9999); __game.setMass(90); });
  await step(page, 360);
  await page.evaluate(() => __game.killPlayer());
  await stepUntil(page, () => __game.state === 'over', 200, 10);
  assert.equal(await page.isVisible('.sg-save-status'), true);
  assert.equal(await stored(page, STATS), null);
  await page.evaluate(() => { h.failSave = false; });
  await page.click('.sg-save-status button');
  assert.equal((await stored(page, STATS)).games, 1);
  assert.equal(await page.getAttribute('.sg-save-status', 'data-state'), 'saved');
});

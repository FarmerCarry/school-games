// عبور الطريق in real Chromium: Enter starts a run; holding ↑ hops on row by row; arrows,
// trees and a click; a car ends the run and Space plays again; pause and restart; the hawk;
// power-ups; missions, the prize machine and the characters; old saves and a full disk.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChromium } from '../browser.mjs';
import { startTestServer } from '../test-server.mjs';
import { openGame, step, log, stored, stepUntil, tap } from '../lib/game-harness.mjs';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const root = process.env.SG_ROOT ? path.resolve(repo, process.env.SG_ROOT) : repo;
const env = {};
before(async () => { env.server = await startTestServer(root); env.browser = await launchChromium(); });
after(async () => { await env.browser?.close(); await env.server?.close(); });
const KEY = 'sg:road-hopper:save';
const st = page => page.evaluate(() => __game.state);
const open = (t, opts = {}) => openGame(t, env, 'road-hopper', { failKey: KEY, ...opts });
// make the next row(s) safe grass so a hop forward is certain
const grassAhead = (page, n = 1) => page.evaluate(n => { for (let i = 1; i <= n; i++) __game.lane('grass', i); }, n);
async function die(page) {
  await page.evaluate(() => { const w = __game.world(); RH.die(w, 'car'); });
  await stepUntil(page, () => __game.state.screen === 'over', 200, 5);
}

test('Enter starts a run; holding ↑ hops on row by row and the score follows; the first run coaches', async t => {
  const page = await open(t);
  assert.equal((await st(page)).screen, 'title');
  await tap(page, 'Enter');
  assert.equal((await st(page)).screen, 'play');
  assert.deepEqual(await log(page), ['round:endless']);
  assert.deepEqual(await page.evaluate(() => h.tutorial), ['start']);
  assert.equal(await page.isVisible('#hint'), true);
  await grassAhead(page, 4);
  await page.keyboard.down('ArrowUp');
  await step(page, 40);
  await page.keyboard.up('ArrowUp');
  await step(page, 10);
  const s = await st(page);
  assert.ok(s.row >= 3, `held ↑ kept hopping (${s.row})`);
  assert.equal(s.score, s.row);
  assert.equal(await page.textContent('#hScore'), String(s.score));
});

test('← → ↓ hop sideways and back; a tree blocks; a click above the hero hops forward', async t => {
  const page = await open(t);
  await tap(page, 'Enter');
  await grassAhead(page, 2);
  await tap(page, 'ArrowUp'); await step(page, 10);
  await tap(page, 'ArrowRight'); await step(page, 10);
  assert.equal((await st(page)).x, 1);
  await tap(page, 'ArrowLeft'); await step(page, 10);
  await tap(page, 'ArrowLeft'); await step(page, 10);
  assert.equal((await st(page)).x, -1);
  await tap(page, 'ArrowDown'); await step(page, 10);
  assert.deepEqual([(await st(page)).row, (await st(page)).score], [0, 1], 'going back keeps the best row');
  await page.evaluate(() => { const r = __game.lane('grass', 1); r.block[-1] = 'tree'; });
  await tap(page, 'ArrowUp'); await step(page, 10);
  assert.equal((await st(page)).row, 0, 'the tree is in the way');
  await page.evaluate(() => { __game.lane('grass', 1); });
  const box = await page.locator('#game').boundingBox();
  await page.mouse.click(box.x + box.width / 2 + (-1 * 96) * box.width / 1280, box.y + 150 * box.height / 720);
  await step(page, 10);
  assert.equal((await st(page)).row, 1);
});

test('a car ends the run with its reason; the round logs the score; Space plays again at once', async t => {
  const page = await open(t);
  await tap(page, 'Enter');
  await grassAhead(page, 2);
  await tap(page, 'ArrowUp'); await step(page, 10);
  await tap(page, 'ArrowUp'); await step(page, 10);
  await page.evaluate(() => __game.lane('road', 1));
  await tap(page, 'ArrowUp');
  await stepUntil(page, () => __game.state.dead === 'car', 600, 5);
  await stepUntil(page, () => __game.state.screen === 'over', 200, 5);
  assert.match(await page.textContent('#oReason'), /سيارة/);
  assert.equal(await page.textContent('#oScore'), '3');
  assert.deepEqual(await log(page), ['round:endless', 'end']);
  assert.equal((await stored(page, KEY)).best, 3);
  await step(page, 30);
  await tap(page, 'Space');
  assert.deepEqual(await log(page), ['round:endless', 'end', 'round:endless']);
  const s = await st(page);
  assert.deepEqual([s.screen, s.score, s.dead], ['play', 0, null]);
});

test('Esc pauses and freezes the road; P resumes; Restart counts the open run as a quit; the menu too', async t => {
  const page = await open(t);
  await tap(page, 'Enter');
  await step(page, 30);
  await tap(page, 'Escape');
  const s = await st(page);
  assert.equal(s.screen, 'pause');
  await step(page, 60);
  assert.equal((await st(page)).t, s.t);
  await tap(page, 'KeyP');
  assert.equal((await st(page)).screen, 'play');
  await tap(page, 'Escape');
  await page.click('#btnRestart');
  await tap(page, 'Escape');
  await page.click('#btnMenu');
  assert.equal((await st(page)).screen, 'title');
  assert.deepEqual(await log(page), ['round:endless', 'quit', 'round:endless', 'quit']);
});

test('on a phone only missions scroll and the three pause actions remain tappable', async t => {
  const page = await open(t, { viewport: { width: 362, height: 204 } });
  await tap(page, 'Enter');
  await page.click('#btnPause');
  const actions = () => page.locator('#scrPause button').evaluateAll(buttons => buttons.map(button => {
    const { x, y, width, height, right, bottom } = button.getBoundingClientRect();
    return x >= 0 && y >= 0 && right <= innerWidth && bottom <= innerHeight && height >= 44 &&
      document.elementFromPoint(x + width / 2, y + height / 2) === button;
  }));
  assert.deepEqual(await actions(), [true, true, true]);
  await page.focus('#pMissions');
  await page.keyboard.press('End');
  await page.waitForFunction(() => document.querySelector('#pMissions').scrollTop > 0);
  assert.deepEqual(await actions(), [true, true, true]);
  await page.click('#btnResume');
  assert.equal((await st(page)).screen, 'play');
  await page.click('#btnPause');
  await page.click('#btnRestart');
  assert.equal((await st(page)).screen, 'play');
  await page.click('#btnPause');
  await page.click('#btnMenu');
  assert.equal((await st(page)).screen, 'title');
});

test('the narrowest portal frame fits Play, rewards, character selection and replay', async t => {
  const save = { v: 2, owned: ['chick'], sel: 'chick', coins: 220, stats: { games: 2 }, tipRuns: 1 };
  const page = await open(t, { viewport: { width: 292, height: 164 }, storage: { [KEY]: save } });
  await page.evaluate(() => document.fonts.ready);
  const check = async ids => {
    for (const id of ids) {
      assert.equal(await page.locator('#' + id).evaluate(el => {
        const { x, y, width, height, right, bottom } = el.getBoundingClientRect();
        const target = document.elementFromPoint(x + width / 2, y + height / 2);
        return x >= 0 && y >= 0 && right <= innerWidth && bottom <= innerHeight && el.contains(target);
      }), true, id);
    }
  };
  await check(['btnPlay', 'cPrev', 'cNext', 'btnChars', 'btnMachine', 'tGift']);
  await page.click('#btnChars');
  await check(['cBack']);
  await page.click('#cBack');
  await page.click('#btnMachine');
  await check(['mPull', 'mBack']);
  await page.click('#mPull');
  assert.equal((await stored(page, KEY)).coins, 120);
  await page.click('#mBack');
  await page.click('#btnPlay');
  await die(page);
  await check(['btnAgain', 'oGift', 'oMachine', 'oChars', 'oMenu']);
  await page.click('#btnAgain');
  assert.equal((await st(page)).screen, 'play');
});

test('standing still: the hawk warning shows, then the hawk takes the hero', async t => {
  const page = await open(t);
  await tap(page, 'Enter');
  await page.evaluate(() => __game.idle(5.5));
  await step(page, 2);
  assert.equal(await page.isVisible('#warn'), true);
  await stepUntil(page, () => __game.state.screen === 'over', 400, 10);
  assert.match(await page.textContent('#oReason'), /الصقر/);
});

test('power-ups: the shield saves the hero from a car once; the rocket flies it far ahead', async t => {
  const page = await open(t);
  await tap(page, 'Enter');
  await page.evaluate(() => __game.place('shield', 1));
  await tap(page, 'ArrowUp'); await step(page, 10);
  assert.equal((await st(page)).shield, true);
  await page.evaluate(() => __game.lane('road', 1));
  await tap(page, 'ArrowUp');
  await stepUntil(page, () => !__game.state.shield, 600, 5);
  assert.equal((await st(page)).dead, null, 'the shield took the hit');
  const before = (await st(page)).row;
  await page.evaluate(() => { __game.place('rocket', 1); });
  // step off the road first, onto the rocket's row
  await page.evaluate(() => { const w = __game.world(); w.hero.shield = true; });
  await tap(page, 'ArrowUp');
  await stepUntil(page, () => !__game.state.rocket && __game.state.row > 5, 300, 5);
  assert.ok((await st(page)).row >= before + 1 + 8);
});

test('missions pay coins; the prize machine trades 100 coins for a new character that the save keeps', async t => {
  const page = await open(t, { storage: { [KEY]: { v: 2, best: 5, coins: 90, owned: ['chick'], sel: 'chick', missions: [{ t: 'score', n: 2, p: 0, rw: 25 }], stats: { games: 3 }, tipRuns: 3, giftAt: Date.now() } } });
  await tap(page, 'Enter');
  await grassAhead(page, 3);
  for (let i = 0; i < 3; i++) { await tap(page, 'ArrowUp'); await step(page, 10); }
  await die(page);
  assert.match(await page.textContent('#oMissions'), /✅/);
  let save = await stored(page, KEY);
  assert.equal(save.coins, 115);
  assert.equal(save.missions.length, 3, 'a new mission takes its place');
  assert.equal(await page.isVisible('#oMachine'), true);
  await page.click('#oMachine');
  await page.click('#mPull');
  save = await stored(page, KEY);
  assert.deepEqual([save.coins, save.owned.length], [15, 2]);
  assert.notEqual(save.sel, 'chick', 'the new character is picked');
  assert.match(await page.textContent('#mMsg'), /انضمّ/);
  await page.click('#mBack');
  await page.click('#oChars');
  assert.equal(await page.locator('.ch:not(.locked)').count(), 2);
  await page.click('.ch[data-id="chick"]');
  assert.equal((await stored(page, KEY)).sel, 'chick');
});

test('the title: ← → change the character; the old game\'s save keeps its record, coins and characters', async t => {
  const page = await open(t, { storage: { [KEY]: { v: 1, best: 64, coins: 120, owned: ['chick', 'frog', 'cat'], sel: 'frog', stats: { games: 5, splash: 2 } } } });
  assert.equal(await page.textContent('#tBest'), '64');
  assert.equal(await page.textContent('#tCount'), '3/16');
  assert.equal(await page.textContent('#cpName'), 'الضفدع');
  await tap(page, 'ArrowLeft');
  assert.equal((await stored(page, KEY)).sel, 'cat');
  assert.equal(await page.isVisible('#machDot'), true, 'enough coins for the machine');
});

test('the gold chick comes with a 100-row run; a full disk warns and Retry saves', async t => {
  const page = await open(t, { storage: { [KEY]: { v: 2, best: 99, tipRuns: 3 } } });
  await page.evaluate(() => { h.failSave = true; });
  await tap(page, 'Enter');
  await page.evaluate(() => { const w = __game.world(); w.best = 100; });
  await die(page);
  assert.match(await page.textContent('#oUnlock'), /الكتكوت الذهبي/);
  assert.equal(await page.isVisible('.sg-save-status'), true);
  assert.equal((await stored(page, KEY)).best, 99);
  await page.evaluate(() => { h.failSave = false; });
  await page.click('.sg-save-status button');
  const save = await stored(page, KEY);
  assert.equal(save.best, 100);
  assert.ok(save.owned.includes('gold'));
});

// Sandwich Tower in real Chromium: real keys and clicks drop the pieces, pause freezes the
// tower, a won level shows its stars and opens the next one, leaving during the chomp keeps
// the win, a lost level and «إلى القمر» reach their results, the two-player keys and halves,
// the level map and eaters, saves that survive a reload or fail, and no errors or network
// requests at any point.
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

const KEY = 'sg:sandwich-tower:save';
const beaten = (n, stars = 2) => ({ v: 2, stars: Array.from({ length: 12 }, (_, i) => (i < n ? stars : 0)), best: 0, eater: 'monster', coach: true });
// The game with its frame loop stepped by hand, and storage that can be made to fail.
async function game(t, { save, failSave = false } = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce' });
  const page = await context.newPage(), errors = [], requests = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  context.on('request', r => { if (!r.url().startsWith(server.origin + '/')) requests.push(r.url()); });
  t.after(async () => { await context.close(); assert.deepEqual(errors, [], 'no errors'); assert.deepEqual(requests, [], 'no network requests'); });
  await page.addInitScript(({ save, failSave, KEY }) => {
    if (!sessionStorage.getItem('st-seeded')) {
      sessionStorage.setItem('st-seeded', '1');
      if (save !== undefined) localStorage.setItem(KEY, JSON.stringify(save));
    }
    let kit;
    const zp = window.zp = { failSave, log: [], texts: [] };
    Object.defineProperty(window, 'Kit', { configurable: true, get: () => kit, set(value) {
      kit = value;
      // the outcomes Kit records: an end (or a new round) closes the open round, if one is open
      const { round, end } = kit.stats;
      let open = false;
      kit.stats.round = function () { if (open) zp.log.push('quit'); open = true; return round.apply(this, arguments); };
      kit.stats.end = function (r) { if (open) zp.log.push(r); open = false; return end.apply(this, arguments); };
      kit.loop = (update, render) => {
        zp.step = (n = 1) => { for (let i = 0; i < n; i++) update(1 / 60); render(0); };
        zp.run = (n = 1) => { for (let i = 0; i < n; i++) update(1 / 60); };
        zp.paint = () => render(0);
        return { stop() {} };
      };
    } });
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key) {
      if (String(key) === KEY && window.zp.failSave) throw new DOMException('Storage fixture', 'QuotaExceededError');
      return write.apply(this, arguments);
    };
  }, { save, failSave, KEY });
  await page.goto(`${server.origin}/games/sandwich-tower/`);
  await page.waitForFunction(() => window.__game && window.zp.step);
  await page.evaluate(() => document.fonts.ready);
  return page;
}
const state = page => page.evaluate(() => __game.state);
const stored = page => page.evaluate(KEY => JSON.parse(localStorage.getItem(KEY)), KEY);
const log = page => page.evaluate(() => zp.log);
async function until(page, cond, max = 3600) {
  return page.evaluate(({ cond, max }) => {
    const ok = new Function('s', 'w', 'return (' + cond + ');');
    try {
      for (let i = 0; i < max; i += 2) { if (ok(__game.state, __game.world())) return true; zp.run(2); }
      return ok(__game.state, __game.world());
    } finally { zp.paint(); }
  }, { cond, max });
}
// Waits for tower i's next hanging piece and moves the crane so that it would land off px
// from the tower top, so the following real key press decides a known landing.
async function aim(page, off, i = 0) {
  const ok = await page.evaluate(({ off, i }) => {
    const w = __game.world(), t = w.towers[i];
    const ready = () => w.phase === 'play' && t.hanging && t.rest <= 0 && !t.falling && t.rebuildT <= 0;
    for (let n = 0; n < 900 && !ready() && w.phase === 'play'; n++) zp.run(1);
    if (!ready()) return false;
    t.crane.x += ST.top(t).x + off - ST.landingX(w, i);
    return true;
  }, { off, i });
  assert.ok(ok, 'a piece hangs from the crane');
}
// Lets the dropped piece land.
async function settle(page, i = 0) {
  await page.evaluate(i => { const t = __game.world().towers[i]; for (let n = 0; n < 600 && t.falling; n++) zp.run(1); zp.paint(); }, i);
}
async function dropWith(page, key, off = 0, i = 0) { await aim(page, off, i); await page.keyboard.press(key); await settle(page, i); }
async function clickAt(page, x, y) { const p = await page.evaluate(([x, y]) => __game.point(x, y), [x, y]); await page.mouse.click(p.x, p.y); }

test('Enter starts level 1; the hint; nothing drops alone; Space drops; P pauses and freezes the tower; restart empties it', async t => {
  const page = await game(t);
  let s = await state(page);
  assert.equal(s.screen, 'title');
  await page.keyboard.press('F2');
  await clickAt(page, 640, 690);
  assert.equal((await state(page)).screen, 'title', 'other keys and the title canvas do not start');
  await page.keyboard.press('Enter');
  s = await state(page);
  assert.deepEqual([s.screen, s.mode, s.level, s.coach], ['play', 'level', 1, true], 'a first-time player gets the hint');
  await page.evaluate(() => zp.step(240));
  s = await state(page);
  assert.equal(s.drops, 0, 'nothing drops without input');
  assert.equal(s.height, 0);
  await dropWith(page, 'Space', 0);
  s = await state(page);
  assert.deepEqual([s.drops, s.height, s.perfects], [1, 1, 1]);
  assert.equal(s.coach, false, 'a perfect landing ends the hint');
  assert.equal((await stored(page)).coach, true);
  await page.evaluate(() => zp.step(20));
  await page.keyboard.press('KeyP');
  s = await state(page);
  assert.equal(s.screen, 'pause');
  assert.equal(await page.locator('#scrPause').isVisible(), true);
  const frozen = JSON.stringify([s.t, s.x, s.drops, s.height]);
  await page.keyboard.down('ArrowDown');
  await clickAt(page, 640, 120);
  await page.evaluate(() => zp.step(60));
  await page.keyboard.up('ArrowDown');
  s = await state(page);
  assert.equal(JSON.stringify([s.t, s.x, s.drops, s.height]), frozen, 'paused: nothing moves');
  await page.keyboard.press('Space');
  assert.equal((await state(page)).screen, 'play', 'Space resumes');
  await page.evaluate(() => zp.step(30));
  assert.notEqual((await state(page)).t, JSON.parse(frozen)[0], 'resumed');
  await page.keyboard.press('Escape');
  await page.click('#btnRestart');
  s = await state(page);
  assert.deepEqual([s.screen, s.level, s.drops, s.height], ['play', 1, 0, 0]);
  assert.deepEqual(await log(page), ['quit'], 'a restart counts the old try as a quit');
});

test('a won level: the bun, the chomp, three stars, the next level, and progress that survives a reload', async t => {
  const page = await game(t);
  await page.click('#btnPlay');
  const goal = await page.evaluate(() => __game.world().info.target);
  for (let k = 0; k < goal; k++) await dropWith(page, k % 2 ? 'Space' : 'ArrowDown', 0);
  let s = await state(page);
  assert.equal(s.height, goal);
  assert.equal(s.phase, 'bun');
  assert.deepEqual(await log(page), ['win'], 'the win counts the moment the bun lands');
  assert.ok(await until(page, 's.phase === "chomp"', 120));
  assert.ok(await until(page, 's.screen === "result"', 60 * 4));
  await page.keyboard.press('Space');
  await page.keyboard.press('Enter');
  assert.equal((await state(page)).screen, 'result', 'keys still held from the last drop cannot skip the card');
  assert.equal(await page.locator('#resStars .on').count(), 3);
  assert.equal(await page.locator('#btnNext').isVisible(), true);
  assert.equal(await page.locator('#resNews').textContent(), 'فُتحت المرحلة 2!');
  assert.equal((await stored(page)).stars[0], 3);
  await page.evaluate(() => zp.run(40)); // the card waits 0.6 s of game time
  await page.keyboard.press('Enter');
  s = await state(page);
  assert.deepEqual([s.screen, s.level, s.drops], ['play', 2, 0]);
  await page.reload();
  await page.waitForFunction(() => window.__game && window.zp.step);
  assert.equal(await page.locator('#playLabel').textContent(), 'المرحلة 2');
  assert.equal(await page.locator('#titleStars').textContent(), '3⭐');
});

test('leaving during the chomp or the lost pause keeps the outcome; endless keeps its best and its own DDA', async t => {
  const page = await game(t, { save: beaten(1, 3) });
  const tries = id => page.evaluate(id => ((JSON.parse(localStorage.getItem('sg:sandwich-tower:dda')) || {})[id] || [0, 0])[1], id);
  await page.click('#btnPlay');
  let s = await state(page);
  assert.equal(s.level, 2, 'Play goes to the next unbeaten level');
  const goal = await page.evaluate(() => __game.world().info.target);
  for (let k = 0; k < goal; k++) await dropWith(page, 'Space', 0);
  assert.ok(await until(page, 's.phase === "chomp"', 120));
  await page.keyboard.press('Escape');
  await page.click('#btnHome');
  s = await state(page);
  assert.equal(s.screen, 'title');
  assert.equal((await stored(page)).stars[1], 3, 'Home during the chomp keeps the stars');
  assert.equal((await stored(page)).eater, 'dog', 'six stars: the dog is worn');
  assert.deepEqual(await log(page), ['win']);
  assert.equal(await tries('main'), 1);

  await page.click('#btnEndless');
  for (let k = 0; k < 2; k++) await dropWith(page, 'Space', 0);
  for (let k = 0; k < 3; k++) await dropWith(page, 'Space', -260);
  assert.equal((await state(page)).phase, 'bun', 'the eater still comes for the tower');
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  assert.equal((await state(page)).screen, 'pause', 'auto-paused');
  await page.click('#btnRestart');
  s = await state(page);
  assert.deepEqual([s.screen, s.mode, s.drops], ['play', 'endless', 0]);
  assert.equal((await stored(page)).best, 2, 'Restart during the chomp keeps the best height');
  assert.deepEqual(await log(page), ['win', 'end']);
  assert.equal(await tries('main'), 1, 'endless does not touch the level DDA');
  assert.equal(await tries('endless'), 1);
  await page.keyboard.press('Escape');
  await page.click('#btnHome');
  assert.deepEqual(await log(page), ['win', 'end', 'quit'], 'a round with no outcome yet is a quit');

  await page.locator('#btnLevels').click();
  await page.locator('[data-level="3"]').click();
  for (let k = 0; k < 3; k++) await dropWith(page, 'Space', 260);
  assert.equal((await state(page)).phase, 'lost');
  await page.keyboard.press('Escape');
  await page.click('#btnHome');
  assert.deepEqual(await log(page), ['win', 'end', 'quit', 'lose']);
  assert.equal(await tries('main'), 2);
});

test('mouse clicks drop too; a lost level shows أوبس! and R tries it again', async t => {
  const page = await game(t, { save: beaten(2) });
  await page.click('#btnPlay');
  let s = await state(page);
  assert.deepEqual([s.level, s.hearts], [3, 3]);
  await aim(page, 0);
  await clickAt(page, 640, 420);
  await settle(page);
  assert.equal((await state(page)).drops, 1, 'a click on the play field drops');
  await dropWith(page, 'Space', 260);
  assert.equal((await state(page)).hearts, 2, 'a tumble costs a heart');
  await dropWith(page, 'Space', -260);
  await dropWith(page, 'Space', 260);
  s = await state(page);
  assert.deepEqual([s.hearts, s.phase], [0, 'lost']);
  assert.ok(await until(page, 's.screen === "result"', 200));
  assert.equal(await page.locator('#resTitle').textContent(), 'أوبس! 🥪');
  assert.equal(await page.locator('#resStars .on').count(), 0);
  assert.equal(await page.locator('#btnNext').isVisible(), false);
  await page.evaluate(() => zp.run(40)); // the card waits 0.6 s of game time
  await page.keyboard.press('KeyR');
  s = await state(page);
  assert.deepEqual([s.screen, s.level, s.drops, s.hearts], ['play', 3, 0, 3]);
});

test('two players: S and Space for the left tower, ↓ and Enter for the right, clicks by half', async t => {
  const page = await game(t, { save: beaten(0) });
  await page.click('#btnDuo');
  assert.equal((await state(page)).mode, 'duo');
  const drops = () => page.evaluate(() => __game.world().towers.map(t => t.drops));
  await page.evaluate(() => zp.step(120));
  assert.deepEqual(await drops(), [0, 0], 'nothing drops alone');
  await dropWith(page, 'KeyS', 0, 0);
  await dropWith(page, 'ArrowDown', 0, 1);
  assert.deepEqual(await drops(), [1, 1]);
  await dropWith(page, 'Space', 0, 0);
  await dropWith(page, 'Enter', 0, 1);
  assert.deepEqual(await drops(), [2, 2]);
  await aim(page, 0, 1);
  await clickAt(page, 1000, 400);
  await settle(page, 1);
  await aim(page, 0, 0);
  await clickAt(page, 200, 400);
  await settle(page, 0);
  assert.deepEqual(await drops(), [3, 3], 'each half of the screen is one player');
  const goal = await page.evaluate(() => ST.DUO_TARGET);
  for (let k = 3; k < goal; k++) await dropWith(page, 'KeyS', 0, 0);
  assert.equal(await page.evaluate(() => __game.world().winner), 0);
  assert.ok(await until(page, 's.screen === "result"', 60 * 5));
  assert.equal(await page.locator('#resTitle').textContent(), 'فاز اللاعب الأول! 🏆');
  assert.deepEqual(await log(page), ['end']);
});

test('the level map opens beaten levels only; eaters unlock with stars and can be picked', async t => {
  const page = await game(t, { save: beaten(3) }); // six stars: the dog
  assert.equal(await page.locator('#eatersNew').isVisible(), true, 'a new eater is waiting');
  await page.click('#btnLevels');
  assert.equal((await state(page)).screen, 'levels');
  assert.equal(await page.locator('[data-level]:not([disabled])').count(), 4);
  assert.equal(await page.locator('[data-level="5"]').isDisabled(), true);
  await page.keyboard.press('Escape');
  await page.click('#btnEaters');
  assert.equal((await state(page)).screen, 'eaters');
  assert.equal(await page.locator('.eater').count(), 5);
  assert.equal(await page.locator('.eater').nth(2).isDisabled(), true, 'the dino needs more stars');
  await page.locator('.eater').nth(1).click();
  assert.equal((await stored(page)).eater, 'dog');
  await page.keyboard.press('Escape');
  assert.equal((await state(page)).screen, 'title');
  assert.equal(await page.locator('#eatersNew').isVisible(), false);
});

test('a save that fails says so and the game keeps going; Retry saves once storage works', async t => {
  const page = await game(t, { failSave: true });
  await page.click('#btnPlay');
  await dropWith(page, 'Space', 0);
  assert.equal(await page.locator('.sg-save-status').isVisible(), true);
  assert.equal(await stored(page), null);
  await dropWith(page, 'Space', 0);
  assert.equal((await state(page)).height, 2, 'still playable');
  await page.evaluate(() => { zp.failSave = false; });
  await page.locator('.sg-save-status button').click();
  assert.equal((await stored(page)).coach, true);
});

test('the first-time hint draws during play only; numbers in Arabic text are isolated', async t => {
  const page = await game(t);
  await page.click('#btnPlay');
  const drawn = () => page.evaluate(() => {
    const texts = [], fill = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (s) { texts.push(String(s)); return fill.apply(this, arguments); };
    try { zp.paint(); } finally { CanvasRenderingContext2D.prototype.fillText = fill; }
    return texts;
  });
  let texts = await drawn();
  assert.ok(texts.some(s => s.includes('الظل') || s.includes('انقر')), 'the hint draws during play');
  assert.ok(texts.includes('🥪 \u20660 / 6\u2069'), 'the goal counter is an LTR isolate: ' + texts.join('|'));
  await page.keyboard.press('Escape');
  texts = await drawn();
  assert.ok(!texts.some(s => s.includes('الظل') || s.includes('انقر')), 'the hint hides while paused');
});

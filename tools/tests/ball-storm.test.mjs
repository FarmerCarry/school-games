// Ball Storm in real Chromium with the frame loop stepped by hand: the title (Enter, Space
// and #btnPlay start; a canvas click or a stray key does not), real keys and the mouse move
// the paddle and launch, a click or Space lets a charged storm go, pause freezes the try and
// resume goes on without yanking the paddle, R restarts, a cleared and a lost level both reach
// the result card (keys mashed as it comes up skip nothing), progress survives a reload, a save
// from the first game keeps its stars, the level map, the skins, the endless lock and a round
// of it, a failing save shows its retry badge, the title demo stays small, and no errors or
// network requests.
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

const KEY = 'sg:ball-storm:save';
const v2 = stars => ({ v: 2, stars: Array.from({ length: 18 }, (_, i) => stars[i] || 0), best: Array(18).fill(0), endless: 0, ball: 0, paddle: 0, coach: false, storm: 3 });
// The game with its frame loop stepped by hand, and storage that can be made to fail.
async function game(t, { save, failSave = false, reduced = true, viewport = { width: 1280, height: 720 } } = {}) {
  const context = await browser.newContext({ viewport, reducedMotion: reduced ? 'reduce' : 'no-preference' });
  const page = await context.newPage(), errors = [], requests = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  context.on('request', r => { if (!r.url().startsWith(server.origin + '/')) requests.push(r.url()); });
  t.after(async () => { await context.close(); assert.deepEqual(errors, [], 'no errors'); assert.deepEqual(requests, [], 'no network requests'); });
  await page.addInitScript(({ save, failSave, KEY }) => {
    if (!sessionStorage.getItem('bs-seeded')) {
      sessionStorage.setItem('bs-seeded', '1');
      if (save !== undefined) localStorage.setItem(KEY, JSON.stringify(save));
    }
    let kit;
    const bs = window.bs = { failSave };
    Object.defineProperty(window, 'Kit', { configurable: true, get: () => kit, set(value) {
      kit = value;
      kit.loop = (update, render) => {
        bs.step = (n = 1) => { for (let i = 0; i < n; i++) update(1 / 60); render(0); };
        bs.run = (n = 1) => { for (let i = 0; i < n; i++) update(1 / 60); };
        return { stop() {} };
      };
    } });
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key) {
      if (String(key) === KEY && window.bs.failSave) throw new DOMException('Storage fixture', 'QuotaExceededError');
      return write.apply(this, arguments);
    };
  }, { save, failSave, KEY });
  await page.goto(`${server.origin}/games/ball-storm/classic.html`);
  await page.waitForFunction(() => window.__game && window.bs.step);
  await page.evaluate(() => document.fonts.ready);
  return page;
}
const state = page => page.evaluate(() => __game.state);
const stored = page => page.evaluate(KEY => JSON.parse(localStorage.getItem(KEY)), KEY);
const step = (page, n) => page.evaluate(n => bs.step(n), n);
async function mouseTo(page, x, y) {
  const p = await page.evaluate(([x, y]) => __game.point(x, y), [x, y]);
  await page.mouse.move(p.x, p.y);
}
// Clears (or loses) the level and waits for the result card.
async function finish(page, how = 'win') {
  await page.evaluate(how => (how === 'win' ? __game.win() : __game.lose()), how);
  await step(page, 2);
  const s = await state(page);
  assert.equal(s.phase, how === 'win' ? 'clear' : 'over');
  await step(page, 70);
  assert.equal((await state(page)).screen, 'result');
}

test('the title: a canvas click and stray keys do nothing, Enter starts level 1 with the first tip', async t => {
  const page = await game(t);
  assert.equal((await state(page)).screen, 'title');
  assert.equal(await page.locator('#scrTitle').isVisible(), true);
  assert.equal(await page.locator('#tLevel').textContent(), '1');
  await page.mouse.click(3, 3);
  await page.evaluate(() => document.getElementById('game').focus());
  for (const k of ['KeyX', 'ArrowLeft', 'KeyP', 'Escape', 'KeyR']) await page.keyboard.press(k);
  await step(page, 30);
  assert.equal((await state(page)).screen, 'title', 'still on the title');
  await page.keyboard.press('Enter');
  await step(page, 1);
  const s = await state(page);
  assert.equal(s.screen, 'play');
  assert.equal(s.mode, 'level');
  assert.equal(s.level, 1);
  assert.equal(s.launched, false);
  assert.equal(s.bubbles, 3, 'the first world gives an extra bubble');
  assert.equal(s.coach, 0, 'the first tip is up');
  assert.equal(await page.locator('#btnPause').isVisible(), true);
  assert.equal(await page.locator('#scrTitle').isVisible(), false);
});

test('#btnPlay starts too, and a pointer resting where Play was clicked does not steer', async t => {
  const page = await game(t);
  await page.click('#btnPlay');
  await step(page, 60);
  const s = await state(page);
  assert.equal(s.screen, 'play');
  assert.equal(s.mouse, false);
  assert.equal(s.paddle, 640, 'the paddle waits in the middle');
  assert.equal(s.launched, false);
});

test('real input: keys and the mouse move the paddle, Space launches, the ball pops bricks, a click lets the storm go', async t => {
  const page = await game(t, { save: v2([2]) });
  await page.keyboard.press('Space');
  await step(page, 1);
  assert.equal((await state(page)).screen, 'play', 'Space starts too');
  await page.keyboard.down('ArrowRight');
  await step(page, 20);
  await page.keyboard.up('ArrowRight');
  let s = await state(page);
  assert.ok(s.paddle > 900, 'right arrow: ' + s.paddle);
  assert.equal(s.bx, s.paddle, 'the ball rides on the paddle');
  await page.keyboard.down('KeyA');
  await step(page, 10);
  await page.keyboard.up('KeyA');
  assert.ok((await state(page)).paddle < s.paddle - 100, 'A moves left');
  await mouseTo(page, 300, 500);
  await step(page, 30);
  s = await state(page);
  assert.equal(s.mouse, true);
  assert.ok(Math.abs(s.paddle - 300) < 3, 'the paddle follows the mouse: ' + s.paddle);
  await mouseTo(page, 640, 500);
  await step(page, 30);
  await page.keyboard.press('Space');
  await step(page, 2);
  s = await state(page);
  assert.equal(s.launched, true);
  assert.ok(s.by < 640, 'the ball flies up');
  const bricks = s.bricks;
  // the bubble floor keeps the ball in play while the paddle waits under the picture
  for (let i = 0; i < 40 && (await state(page)).bricks === bricks; i++) { await page.evaluate(() => { __game.world.bubbles = 9; }); await step(page, 30); }
  assert.ok((await state(page)).bricks < bricks, 'a brick popped');
  // the storm: not before it is charged, then a click turns every ball into three
  s = await state(page);
  await page.evaluate(() => { __game.world.storm = 0; });
  let p = await page.evaluate(() => __game.point(640, 400));
  await page.mouse.click(p.x, p.y);
  await step(page, 1);
  const n = (await state(page)).balls;
  await page.evaluate(() => __game.charge());
  p = await page.evaluate(() => __game.point(640, 400));
  await page.mouse.click(p.x, p.y);
  await step(page, 1);
  s = await state(page);
  assert.equal(s.balls, n * 3, 'every ball became three');
  assert.equal(s.storm, 0);
  // Space does it too
  await page.evaluate(() => __game.charge());
  await page.keyboard.press('Space');
  await step(page, 1);
  assert.equal((await state(page)).balls, n * 9);
});

test('pause freezes the try, resume goes on without yanking the paddle, and R restarts', async t => {
  const page = await game(t, { save: v2([2]) });
  await page.click('#btnPlay');
  await mouseTo(page, 900, 500);
  await step(page, 20);
  await page.keyboard.press('Space');
  await step(page, 40);
  const before = await state(page);
  assert.ok(Math.abs(before.paddle - 900) < 3);
  // the pause button is at the top-left corner: the mouse passes over the field on the way
  await mouseTo(page, 60, 300);
  const pb = await page.locator('#btnPause').boundingBox();
  await page.mouse.click(pb.x + pb.width / 2, pb.y + pb.height / 2);
  let s = await state(page);
  assert.equal(s.screen, 'pause');
  const frozen = await state(page);
  await step(page, 60);
  s = await state(page);
  assert.deepEqual([s.t, s.bx, s.by, s.bricks], [frozen.t, frozen.bx, frozen.by, frozen.bricks], 'nothing moves while paused');
  await page.click('#btnResume');
  await step(page, 20);
  s = await state(page);
  assert.equal(s.screen, 'play');
  assert.equal(s.mouse, false, 'the mouse steers again only once it moves');
  assert.ok(s.t > frozen.t);
  assert.ok(Math.abs(s.paddle - frozen.paddle) < 3, `the paddle stays put: ${frozen.paddle} → ${s.paddle}`);
  // P pauses and P goes on; Escape too
  await page.keyboard.press('KeyP');
  await step(page, 1);
  assert.equal((await state(page)).screen, 'pause');
  await page.keyboard.press('KeyP');
  await step(page, 1);
  assert.equal((await state(page)).screen, 'play');
  await page.keyboard.press('Escape');
  await step(page, 1);
  assert.equal((await state(page)).screen, 'pause');
  await page.click('#btnRestart');
  await step(page, 1);
  s = await state(page);
  assert.deepEqual([s.screen, s.launched], ['play', false]);
  assert.ok(s.t < 0.1);
  await step(page, 30);
  await page.keyboard.press('KeyR');
  await step(page, 1);
  assert.ok((await state(page)).t < 0.1, 'R restarts');
});

test('a cleared level: stars, a new best, keys mashed as the card comes up skip nothing, Enter plays the next one, and it all survives a reload', async t => {
  const page = await game(t);
  await page.keyboard.press('Enter');
  await step(page, 1);
  await page.keyboard.press('Space');
  await step(page, 30);
  await page.evaluate(() => { __game.world.score = 120; __game.win(); });
  await step(page, 2);
  assert.equal((await state(page)).phase, 'clear');
  // mash keys while the card comes up
  for (let i = 0; i < 8; i++) { await page.keyboard.press(['Enter', 'Space', 'KeyR'][i % 3]); await step(page, 10); }
  let s = await state(page);
  assert.equal(s.screen, 'result', 'the card stays up');
  assert.equal(s.level, 1);
  assert.equal(await page.locator('#resTitle').textContent(), 'مذهل!');
  assert.equal(await page.locator('#resStars i.on').count(), 3);
  assert.equal(await page.locator('#resBest').isVisible(), true);
  assert.equal(await page.locator('#btnNext').isVisible(), true);
  const saved = await stored(page);
  assert.equal(saved.v, 2);
  assert.equal(saved.stars[0], 3);
  assert.equal(saved.coach, false, 'the first-try tips are done');
  await step(page, 50);
  await page.keyboard.press('Enter');
  await step(page, 1);
  s = await state(page);
  assert.deepEqual([s.screen, s.level, s.coach], ['play', 2, -1], 'Enter plays level 2, with no tips');
  await page.reload();
  await page.waitForFunction(() => window.__game && window.bs.step);
  s = await state(page);
  assert.equal(s.total, 3);
  assert.equal(await page.locator('#tLevel').textContent(), '2');
  assert.equal(await page.locator('#tStars').textContent(), '3');
});

test('a lost level: no stars, a tip, and R or Enter plays it again; Escape goes to the title', async t => {
  const page = await game(t, { save: v2([2, 2]) });
  await page.keyboard.press('Enter');
  await step(page, 1);
  assert.equal((await state(page)).level, 3);
  await finish(page, 'lose');
  assert.equal(await page.locator('#resTitle').textContent(), 'نفدت الكرات!');
  assert.equal(await page.locator('#resStars').isVisible(), false);
  assert.equal(await page.locator('#btnNext').isVisible(), false);
  assert.match(await page.locator('#resNews').textContent(), /العاصفة/);
  assert.equal((await stored(page)).stars[2], 0);
  await step(page, 50);
  await page.keyboard.press('KeyR');
  await step(page, 1);
  assert.deepEqual([(await state(page)).screen, (await state(page)).level], ['play', 3]);
  await finish(page, 'lose');
  await step(page, 50);
  await page.keyboard.press('Enter');
  await step(page, 1);
  assert.equal((await state(page)).level, 3, 'Enter with no next level plays again');
  await finish(page, 'lose');
  await step(page, 50);
  await page.keyboard.press('Escape');
  await step(page, 1);
  assert.equal((await state(page)).screen, 'title');
});

test('a save from the first game keeps its stars; the map shows them and opens the new sixth picture', async t => {
  const old = { v: 1, stars: [3, 3, 2, 1, 3, 2, 2, 0, 0, 0, 0, 0, 0, 0, 0], best: Array(15).fill(500), endless: 40, ball: 1, paddle: 0, coach: true, storm: 20, seen: 1 };
  const page = await game(t, { save: old });
  let s = await state(page);
  assert.equal(s.total, 16);
  assert.equal(await page.locator('#tLevel').textContent(), '6', 'the next level is the new sixth one');
  await page.click('#btnLevels');
  assert.equal((await state(page)).screen, 'levels');
  const lv = page.locator('#worlds .lv');
  assert.equal(await lv.count(), 18);
  assert.equal(await lv.nth(5).isDisabled(), false);
  assert.equal(await lv.nth(6).isDisabled(), false, 'the old world-2 level 1 stays open');
  assert.equal(await lv.nth(8).isDisabled(), false, 'the one after the last old star opens');
  assert.equal(await lv.nth(9).isDisabled(), true);
  await lv.nth(7).click();
  await step(page, 1);
  s = await state(page);
  assert.deepEqual([s.screen, s.level], ['play', 8]);
  assert.equal(s.coach, -1, 'an old player gets no tips');
});

test('the level map and skins: locked ones do nothing, a skin saves, Escape and Back go home', async t => {
  const page = await game(t, { save: v2([3, 3, 1]) });
  await page.click('#btnLevels');
  const lv = page.locator('#worlds .lv');
  assert.equal(await lv.nth(4).isDisabled(), true);
  await lv.nth(4).click({ force: true });
  assert.equal((await state(page)).screen, 'levels');
  await page.keyboard.press('Escape');
  await step(page, 1);
  assert.equal((await state(page)).screen, 'title');
  await page.click('#btnSkins');
  assert.equal((await state(page)).screen, 'skins');
  const balls = page.locator('#skBalls .skin');
  assert.equal(await balls.count(), 6);
  assert.equal(await balls.nth(1).isDisabled(), false, '7 stars open the golden ball');
  assert.equal(await balls.nth(2).isDisabled(), true);
  await balls.nth(1).click();
  assert.equal((await stored(page)).ball, 1);
  assert.equal(await balls.nth(1).evaluate(b => b.classList.contains('on')), true);
  await page.click('#kBack');
  assert.equal((await state(page)).screen, 'title');
});

test('the endless storm: locked under 8 stars, then a round that ends on the wall or a miss and keeps its best', async t => {
  let page = await game(t, { save: v2([3, 3, 1]) });
  assert.equal(await page.locator('#endLock').isVisible(), true);
  await page.click('#btnEndless');
  await step(page, 1);
  assert.equal((await state(page)).screen, 'title', 'locked');
  page = await game(t, { save: v2([3, 3, 2]) });
  assert.equal(await page.locator('#endLock').isVisible(), false);
  await page.click('#btnEndless');
  await step(page, 1);
  let s = await state(page);
  assert.deepEqual([s.screen, s.mode], ['play', 'endless']);
  assert.ok(s.bricks > 40);
  await page.keyboard.press('Space');
  await page.evaluate(() => { __game.world.popped = 57; });
  await finish(page, 'lose');
  assert.equal(await page.locator('#resTitle').textContent(), 'انتهت العاصفة!');
  assert.equal(await page.locator('#resScore').textContent(), '57');
  assert.equal(await page.locator('#resBest').isVisible(), true);
  assert.equal((await stored(page)).endless, 57);
  await step(page, 50);
  await page.keyboard.press('KeyR');
  await step(page, 1);
  assert.equal((await state(page)).mode, 'endless', 'R plays endless again');
});

test('a save that fails says so and the game keeps going; Retry saves once storage works', async t => {
  const page = await game(t, { failSave: true });
  await page.click('#btnPlay');
  await finish(page, 'win');
  assert.equal(await page.locator('.sg-save-status').isVisible(), true);
  assert.equal(await stored(page), null);
  await page.evaluate(() => { bs.failSave = false; });
  await page.locator('.sg-save-status button').click();
  assert.equal((await stored(page)).stars[0] > 0, true, 'saved after Retry');
});

test('the title demo plays a small storm behind the menu and never grows past 60 balls', async t => {
  const page = await game(t, { reduced: false });
  const n = await page.evaluate(() => {
    const d = __game.demo;
    let most = 0;
    for (let i = 0; i < 10; i++) { d.storm = d.stormNeed; d.caps.push({ x: d.px, y: BS.F.PY - 8, kind: 'x3', t: 0 }); bs.step(3); most = Math.max(most, d.n); }
    return most;
  });
  assert.ok(n > 3 && n <= 60, 'demo balls: ' + n);
  assert.equal((await state(page)).screen, 'title');
});

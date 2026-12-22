import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChromium } from '../browser.mjs';
import { startTestServer } from '../test-server.mjs';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const root = process.env.SG_ROOT ? path.resolve(repo, process.env.SG_ROOT) : repo;
let browser, server;

before(async () => {
  server = await startTestServer(root);
  browser = await launchChromium();
});
after(async () => {
  await browser?.close();
  await server?.close();
});

async function game(t, entries = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' });
  const page = await context.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  t.after(async () => { await context.close(); assert.deepEqual(errors, []); });
  await page.addInitScript(entries => {
    for (const [key, value] of Object.entries(entries)) localStorage.setItem('sg:tank-splat:' + key, JSON.stringify(value));
    let kit, update, render;
    const runtime = window.runtime = { failKeys: [], layerDraws: 0, rounds: [], ends: [], dashes: 0 };
    runtime.step = seconds => { for (let i = 0; i < Math.round(seconds * 60); i++) update(1 / 60); };
    runtime.draw = count => { for (let i = 0; i < count; i++) render(0); };
    Object.defineProperty(window, 'Kit', { configurable: true, get: () => kit, set(value) {
      kit = value;
      kit.loop = (u, r) => { update = u; render = r; return { stop() {} }; };
      const origRound = kit.stats.round, origEnd = kit.stats.end;
      kit.stats.round = id => { runtime.rounds.push(id); return origRound(id); };
      kit.stats.end = (res, sc) => { runtime.ends.push([res, sc]); return origEnd(res, sc); };
    } });
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key) {
      if (runtime.failKeys.includes(key)) throw new DOMException('Full storage fixture', 'QuotaExceededError');
      return write.apply(this, arguments);
    };
    const proto = CanvasRenderingContext2D.prototype, drawImage = proto.drawImage, setLineDash = proto.setLineDash;
    proto.drawImage = function (img) {
      if (this.canvas.id === 'cv' && img && img.width >= 400) runtime.layerDraws++;
      return drawImage.apply(this, arguments);
    };
    proto.setLineDash = function (dash) {
      if (this.canvas.id === 'cv' && dash.length > 0) runtime.dashes++;
      return setLineDash.apply(this, arguments);
    };
  }, entries);
  await page.goto(`${server.origin}/games/tank-splat/classic.html`);
  await page.waitForFunction(() => window.__game && window.runtime);
  return page;
}

const stored = (page, key) => page.evaluate(key => Kit.store('tank-splat').get(key, null), key);
const saveState = page => page.evaluate(() => {
  const panel = document.querySelector('.sg-save-status');
  return panel && !panel.hidden ? panel.getAttribute('data-state') : 'hidden';
});

test('zero-friction live Stage 1 boot defers Kit.stats.round until first move/click, supports 1-hand Mouse-Steer and Keyboard', async t => {
  const page = await game(t);
  const boot = await page.evaluate(() => ({
    st: __game.state(),
    rounds: runtime.rounds.slice()
  }));
  assert.equal(boot.st.screen, 'play', 'boots straight into live Stage 1');
  assert.equal(boot.st.roundActive, false, 'waits quietly until player acts');
  assert.deepEqual(boot.rounds, [], 'no ghost round on idle load');
  assert.equal(boot.st.p1.hp, 2, 'Stage 1 grants forgiving 2-HP shield');

  // 1-Hand Mouse-Steer: moving cursor right & down drives tank toward cursor + Left-Click fires!
  const mouseRes = await page.evaluate(() => {
    const cv = document.getElementById('cv');
    const before = __game.state();
    cv.dispatchEvent(new PointerEvent('pointermove', { clientX: before.p1.x, clientY: before.p1.y, bubbles: true }));
    cv.dispatchEvent(new PointerEvent('pointermove', { clientX: before.p1.x + 240, clientY: before.p1.y + 90, bubbles: true }));
    cv.dispatchEvent(new PointerEvent('pointerdown', { clientX: before.p1.x + 240, clientY: before.p1.y + 90, button: 0, bubbles: true }));
    runtime.step(0.35);
    window.dispatchEvent(new PointerEvent('pointerup', { button: 0 }));
    return { before, after: __game.state(), rounds: runtime.rounds.slice() };
  });
  assert.equal(mouseRes.after.roundActive, true);
  assert.deepEqual(mouseRes.rounds, ['stage1'], 'deferred Kit.stats.round fires once on first input');
  assert.ok(mouseRes.after.p1.x > mouseRes.before.p1.x + 35, 'tank drives smoothly toward mouse cursor');
  assert.ok(mouseRes.after.p1.y > mouseRes.before.p1.y + 10, 'tank steers toward cursor Y');
  assert.ok(mouseRes.after.balls >= 1, 'Left-Click blasts paintball');

  // Keyboard fallback: ArrowLeft + Space drives left & fires!
  const kbRes = await page.evaluate(() => {
    const before = __game.state();
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowLeft' }));
    runtime.step(0.3);
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'ArrowLeft' }));
    return { before, after: __game.state() };
  });
  assert.ok(kbRes.after.p1.x < kbRes.before.p1.x - 30, 'keyboard fallback drives smoothly');
});

test('aim guide renders on Stage 1, own paintball bounces safely (no self-ricochet), and 2P Local Duel works in 1 click', async t => {
  const page = await game(t);
  const stageCheck = await page.evaluate(() => {
    runtime.dashes = 0; runtime.draw(1);
    const guideDrawn = runtime.dashes > 0;
    const eng = __game.engine(), p1 = eng.tanks[0];
    p1.hp = 1;
    eng.roundActive = true;
    // Shoot player's own bounced ball straight back at player
    eng.balls.push({
      id: 999, owner: p1, slot: 0, x: p1.x + 34, y: p1.y, vx: -400, vy: 0, r: 10,
      giant: false, bounces: 1, maxBounces: 1, age: 0.6, life: 3, sq: 0, dead: false
    });
    runtime.step(0.2);
    return { guideDrawn, aliveAfterOwnShot: p1.alive, scores: __game.state().scores };
  });
  assert.equal(stageCheck.guideDrawn, true, 'aim bounce guide drawn on Stage 1');
  assert.equal(stageCheck.aliveAfterOwnShot, true, 'ZERO self-ricochet damage');

  // 1-Click 2P Local Duel right from HUD!
  const duoRes = await page.evaluate(() => {
    document.getElementById('btn2p').click();
    const s0 = __game.state();
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyD' }));
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowLeft' }));
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }));
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Enter' }));
    runtime.step(0.3);
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyD' }));
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'ArrowLeft' }));
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' }));
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Enter' }));
    return { s0, s1: __game.state(), rounds: runtime.rounds.slice() };
  });
  assert.equal(duoRes.s0.duo, true);
  assert.ok(duoRes.s1.p1.x > duoRes.s0.p1.x + 30, '2P P1 drives with WASD');
  assert.ok(duoRes.s1.p2.x < duoRes.s0.p2.x - 30, '2P P2 drives with Arrows');
  assert.ok(duoRes.s1.balls >= 2, '2P both players blast paintballs');
  assert.ok(duoRes.rounds.includes('duo'), '2P emits duo round id');
});

test('first to 3 splats wins stage, saves coins and stars, and logs Kit.stats.end win', async t => {
  const page = await game(t);
  const res = await page.evaluate(() => {
    __game.start(0);
    const eng = __game.engine(), p1 = eng.tanks[0], bot = eng.tanks[1];
    for (let i = 0; i < 3; i++) {
      bot.alive = true; bot.invuln = 0; bot.hp = 1;
      eng.balls.push({
        id: 700 + i, owner: p1, slot: 0, x: bot.x - 28, y: bot.y, vx: 420, vy: 0, r: 10,
        giant: false, bounces: 0, maxBounces: 1, age: 0.1, life: 2, sq: 0, dead: false
      });
      runtime.step(0.15);
    }
    return {
      st: __game.state(),
      resultVisible: !document.getElementById('scr-result').hidden,
      ends: runtime.ends.slice()
    };
  });
  assert.equal(res.st.screen, 'result');
  assert.equal(res.st.won, true);
  assert.equal(res.resultVisible, true);
  assert.equal(res.ends[0][0], 'win');
  assert.ok(await stored(page, 'coins') > 0, 'match coins saved');
  assert.equal((await stored(page, 'stars'))[0], 3, '3 stars saved for Stage 1 clean sweep');
});

test('failed shop purchase warns, preserves old coins, and saves everything on retry', async t => {
  const page = await game(t, { coins: 100 });
  await page.evaluate(() => __game.show('shop'));
  await page.evaluate(() => { runtime.failKeys = ['sg:tank-splat:hats']; });
  await page.locator('#itemsGrid .item').nth(1).click(); // party hat, 30 coins
  assert.equal(await saveState(page), 'failed');
  assert.equal(await stored(page, 'coins'), 100, 'coins not saved without the item');
  assert.equal(await stored(page, 'hats'), null);

  await page.evaluate(() => { runtime.failKeys = []; });
  await page.locator('.sg-save-status button').click();
  assert.equal(await saveState(page), 'saved');
  assert.equal(await stored(page, 'coins'), 70);
  assert.deepEqual(await stored(page, 'hats'), [0, 1]);
  assert.equal((await stored(page, 'equip'))[0].hat, 1);
});

test('paused match keeps its last frame until resize, context restore, or resume', async t => {
  const page = await game(t);
  const draws = n => page.evaluate(n => { runtime.layerDraws = 0; runtime.draw(n); return runtime.layerDraws; }, n);
  assert.equal(await draws(2), 4, 'two cached layers per playing frame');

  await page.locator('#pauseBtn').click();
  assert.equal(await page.evaluate(() => __game.state().screen), 'pause');
  assert.equal(await draws(1), 2, 'one paint when entering pause');
  assert.equal(await draws(10), 0, 'settled pause skips redraws');

  await page.setViewportSize({ width: 960, height: 540 });
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(resolve)));
  assert.equal(await draws(3), 2, 'redrawn once after resize');

  await page.evaluate(() => document.getElementById('cv').dispatchEvent(new Event('contextrestored')));
  assert.equal(await draws(3), 2, 'redrawn once after context restore');

  await page.locator('#btnResume').click();
  assert.equal(await draws(2), 4, 'every frame again after resuming');
});

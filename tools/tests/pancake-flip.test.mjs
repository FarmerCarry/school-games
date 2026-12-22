// Pancake Flip (فطائر السماء) — Browser integration test in real Chromium:
// zero-title live kitchen boot, deferred Kit.stats.round() until first move/tap,
// Mouse X + Arrow Bear plate movement, Tap-to-Flip maple-syrup multipliers, 10-pancake stage clear,
// pause freeze, restart, stage selector, pan shop, & Kit.period fresh-period L1 reset.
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

const KEY = 'sg:pancake-flip:save1';

async function openGame(t, { save, periodStart } = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce' });
  const page = await context.newPage();
  const errors = [], requests = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  context.on('request', r => { if (!r.url().startsWith(server.origin + '/')) requests.push(r.url()); });
  t.after(async () => {
    await context.close();
    assert.deepEqual(errors, [], 'no browser errors');
    assert.deepEqual(requests, [], 'no external requests');
  });
  await page.addInitScript(({ save, periodStart, KEY }) => {
    if (!sessionStorage.getItem('pf-seeded')) {
      sessionStorage.setItem('pf-seeded', '1');
      if (save !== undefined) localStorage.setItem(KEY, JSON.stringify(save));
      if (periodStart !== undefined) localStorage.setItem('sg:site:periodStart', JSON.stringify(periodStart));
    }
    let kit;
    const h = window.__pfTest = { statsLog: [] };
    Object.defineProperty(window, 'Kit', {
      configurable: true,
      get: () => kit,
      set(val) {
        kit = val;
        kit.loop = (update, render) => {
          h.step = (n = 1) => { for (let i = 0; i < n; i++) update(1 / 60); render(0); };
          return { stop() {} };
        };
        for (const k of ['round', 'end', 'tutorial']) {
          const orig = kit.stats[k];
          kit.stats[k] = function (arg) { h.statsLog.push(k + ':' + arg); return orig.apply(this, arguments); };
        }
      }
    });
  }, { save, periodStart, KEY });
  await page.goto(`${server.origin}/games/pancake-flip/classic.html`);
  await page.waitForFunction(() => window.__game && window.__pfTest.step);
  return page;
}

const state = page => page.evaluate(() => __game.state);
const step = (page, n = 1) => page.evaluate(k => __pfTest.step(k), n);
const statsLog = page => page.evaluate(() => __pfTest.statsLog.slice());
const stored = page => page.evaluate(k => JSON.parse(localStorage.getItem(k)), KEY);

test('zero-title kitchen boot waits silently until first move/tap; Mouse X & Space flip work; pause freezes & restart resets', async t => {
  const page = await openGame(t);
  let s = await state(page);
  assert.deepEqual([s.screen, s.phase, s.waiting, s.order, s.stacked, s.targetStack, s.actions], ['play', 'ready', true, 1, 0, 10, 0]);
  assert.deepEqual(await statsLog(page), ['tutorial:start'], 'defers Kit.stats.round() until first move/tap');

  // Top-left (3, 3) unlock click and F2 stay waiting & silent
  await page.keyboard.press('F2');
  await page.mouse.click(3, 3);
  await step(page, 25);
  assert.equal((await state(page)).waiting, true);
  assert.deepEqual(await statsLog(page), ['tutorial:start']);

  // Move Bear right with ArrowRight -> starts Stage 1 immediately and glides right!
  const x0 = (await state(page)).bearX;
  await page.keyboard.down('ArrowRight');
  await step(page, 18);
  await page.keyboard.up('ArrowRight');
  s = await state(page);
  assert.equal(s.waiting, false);
  assert.ok(s.bearX > x0 + 60, 'Bear slides right with ArrowRight');
  assert.deepEqual(await statsLog(page), ['tutorial:start', 'round:L1', 'tutorial:done']);

  // Mouse X inside kitchen glides Bear left smoothly
  const leftPt = await page.evaluate(() => __game.point(380, 420));
  await page.mouse.move(leftPt.x, leftPt.y, { steps: 3 });
  await step(page, 25);
  assert.ok((await state(page)).bearX < x0, 'Bear follows Mouse X');

  // Pause freezes simulation
  await page.click('#btnPause');
  s = await state(page);
  assert.equal(s.screen, 'pause');
  const frozen = JSON.stringify([s.time, s.timeLeft, s.score, s.bearX]);
  await step(page, 35);
  assert.equal(JSON.stringify([(await state(page)).time, (await state(page)).timeLeft, (await state(page)).score, (await state(page)).bearX]), frozen);

  // Restart returns cleanly to waiting ready kitchen
  await page.click('#btnRestart');
  s = await state(page);
  assert.deepEqual([s.screen, s.phase, s.waiting, s.actions, s.score, s.stacked], ['play', 'ready', true, 0, 0, 0]);
});

test('Tap-to-Flip raises maple syrup multiplier, 10-pancake stack wins stage, Pan Shop & Kit.period L1 reset work', async t => {
  const seedSave = { v: 2, coins: 100, unlockedOrder: 3, currentOrder: 3, stars: [3, 2, 0, 0, 0, 0, 0, 0, 0, 0], bestScore: 2000, bestEndless: 0, bestStack: 10, pans: [0], pan: 0, ordersDone: 2, periodTs: 1000 };
  const page = await openGame(t, { save: seedSave, periodStart: 5000 });
  assert.equal((await state(page)).order, 1, 'fresh Kit.period defaults to Stage 1');

  // Open Pan Shop & buy Starlight Pan (cost 40)
  await page.click('#btnShop');
  assert.equal((await state(page)).screen, 'shop');
  await page.locator('.pan-card[data-pan="1"]').click();
  assert.equal((await stored(page)).pan, 1);
  assert.equal((await stored(page)).coins, 60);
  await page.click('#btnShopBack');

  // Open Stage Selector & pick Stage 2
  await page.click('#btnLevels');
  await page.locator('#levelsGrid .lvl-btn').nth(1).click();
  assert.deepEqual([(await state(page)).screen, (await state(page)).order], ['play', 2]);

  // Seed 9 stacked pancakes + Space Tap-to-Flip boosts syrupMult -> then land 10th pancake for Stage Clear!
  await page.evaluate(() => {
    const w = __game.world;
    w.falling = [];
    for (let i = 0; i < 9; i++) w.stack.push({ kind: 'classic', golden: false, offsetX: 0, squashX: 1, squashY: 1 });
    w.stacked = 9;
  });
  await page.keyboard.press('Space');
  await step(page, 2);
  assert.equal((await state(page)).syrupMult, 2, 'Tap-to-Flip raises golden maple-syrup multiplier');

  // Land 2 pancakes cleanly onto stack (to replace bounced top + reach 10/10!)
  await page.evaluate(() => {
    const w = __game.world;
    w.falling = [];
    w.stack.push({ kind: 'classic', golden: true, offsetX: 0, squashX: 1, squashY: 1 });
    w.stacked = 9;
    const topY = window.PF.stackTopY(w);
    w.falling.push({
      id: 999, kind: 'maple', x: w.bear.x, y: topY - 4, vx: 0, vy: 260, r: 46,
      rot: 0, vrot: 0, squashX: 1, squashY: 1, flipped: false, golden: true, fromStack: false, ringHit: {}, trail: []
    });
  });
  await step(page, 60);
  assert.equal((await state(page)).screen, 'result');
  assert.equal((await state(page)).won, true);
  assert.equal((await state(page)).stacked, 10);
  assert.ok((await stored(page)).stars[1] >= 2);
});

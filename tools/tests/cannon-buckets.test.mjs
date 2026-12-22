// Cannon Buckets (مدفع الكرات) — Browser integration test in real Chromium:
// zero-title live cannon boot, deferred Kit.stats.round() until first shot, rapid-fire hold
// streaming, HUD stage selector, endless mode, ball shop, pause freeze, restart, & Kit.period reset.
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

const KEY = 'sg:cannon-buckets:save';

async function openGame(t, { save, periodStart, failSave = false } = {}) {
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
  await page.addInitScript(({ save, periodStart, failSave, KEY }) => {
    if (!sessionStorage.getItem('cb-seeded')) {
      sessionStorage.setItem('cb-seeded', '1');
      if (save !== undefined) localStorage.setItem(KEY, JSON.stringify(save));
      if (periodStart !== undefined) localStorage.setItem('sg:site:periodStart', JSON.stringify(periodStart));
    }
    let kit;
    const h = window.__cbTest = { failSave, statsLog: [] };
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
    const origSet = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k) {
      if (String(k) === KEY && window.__cbTest.failSave) throw new DOMException('Quota', 'QuotaExceededError');
      return origSet.apply(this, arguments);
    };
  }, { save, periodStart, failSave, KEY });
  await page.goto(`${server.origin}/games/cannon-buckets/classic.html`);
  await page.waitForFunction(() => window.__game && window.__cbTest.step);
  return page;
}

const state = page => page.evaluate(() => __game.state);
const step = (page, n = 1) => page.evaluate(k => __cbTest.step(k), n);
const statsLog = page => page.evaluate(() => __cbTest.statsLog.slice());
const stored = page => page.evaluate(k => JSON.parse(localStorage.getItem(k)), KEY);

test('zero-title boot waits silently until first shot; hold Space streams rapid-fire balls; pause freezes & restart resets', async t => {
  const page = await openGame(t);
  let s = await state(page);
  assert.deepEqual([s.screen, s.phase, s.waiting, s.stage, s.time, s.actions, s.balls], ['play', 'ready', true, 1, 0, 0, 0]);
  assert.deepEqual(await statsLog(page), ['tutorial:start'], 'defers Kit.stats.round() until first shot');

  // Top-left unlock click (3, 3) & F2 do not start round or fire cannon
  await page.keyboard.press('F2');
  await page.mouse.click(3, 3);
  await step(page, 25);
  s = await state(page);
  assert.equal(s.waiting, true);
  assert.equal(s.shotsFired, 0);
  assert.deepEqual(await statsLog(page), ['tutorial:start']);

  // Hold Space for 65 frames (~1.08s) -> starts round & streams multiple rainbow balls!
  await page.keyboard.down('Space');
  await step(page, 65);
  await page.keyboard.up('Space');
  s = await state(page);
  assert.equal(s.waiting, false);
  assert.equal(s.phase, 'play');
  assert.ok(s.shotsFired >= 3, `rapid-fire streamed >=3 shots, got ${s.shotsFired}`);
  assert.ok(s.balls >= 1);
  assert.deepEqual(await statsLog(page), ['tutorial:start', 'round:L1', 'tutorial:done']);

  // Pause freezes simulation completely
  await page.click('#btnPause');
  s = await state(page);
  assert.equal(s.screen, 'pause');
  const frozen = JSON.stringify([s.time, s.timeLeft, s.score, s.actions]);
  await step(page, 40);
  assert.equal(JSON.stringify([(await state(page)).time, (await state(page)).timeLeft, (await state(page)).score, (await state(page)).actions]), frozen);

  // Restart returns cleanly to waiting ready state
  await page.click('#btnRestart');
  s = await state(page);
  assert.deepEqual([s.screen, s.phase, s.waiting, s.actions, s.score, s.time], ['play', 'ready', true, 0, 0, 0]);
});

test('HUD stage selector, endless toggle, shop purchase, stage win, and Kit.period fresh-period L1 reset', async t => {
  const seedSave = { v: 2, coins: 80, unlocked: 3, stars: [3, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], styles: [0], style: 0, bestScore: 2000, bestEndless: 0, bestWave: 0, clears: 2, periodTs: 1000 };
  // Fresh school period (periodStart > save.periodTs) defaults starting stage cleanly to Stage 1!
  const page = await openGame(t, { save: seedSave, periodStart: 5000 });
  assert.equal((await state(page)).stage, 1, 'fresh Kit.period starts on Stage 1');

  // Open HUD stage selector & pick Stage 2
  await page.click('#btnLevels');
  assert.equal((await state(page)).screen, 'levels');
  await page.locator('#levelsGrid .lvl-btn').nth(1).click();
  assert.deepEqual([(await state(page)).screen, (await state(page)).stage], ['play', 2]);

  // Open Shop & buy Strawberry ball (cost 35)
  await page.click('#btnShop');
  assert.equal((await state(page)).screen, 'shop');
  await page.locator('.shop-card[data-style="1"]').click();
  assert.equal((await stored(page)).style, 1);
  assert.equal((await stored(page)).coins, 45);
  await page.click('#btnShopBack');
  assert.equal((await state(page)).screen, 'play');

  // Fire inside arena with Mouse, hit target score, expire timer -> Result overlay + stars saved
  const pt = await page.evaluate(() => __game.point(640, 420));
  await page.mouse.click(pt.x, pt.y);
  await step(page, 4);
  await page.evaluate(() => { __game.world.score = __game.world.targetScore * 2; __game.world.timeLeft = 0.01; });
  await step(page, 4);
  assert.equal((await state(page)).screen, 'result');
  assert.equal(await page.locator('#resStars').textContent(), '★★★');
  assert.equal((await stored(page)).stars[1], 3);

  // Endless toggle from HUD works cleanly
  await page.click('#btnAgain');
  await page.click('#btnEndless');
  assert.deepEqual([(await state(page)).screen, (await state(page)).mode], ['play', 'endless']);
});

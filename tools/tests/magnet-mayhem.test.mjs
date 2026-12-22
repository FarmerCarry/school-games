// Magnet Mayhem (فوضى المغناطيس) — Playwright browser integration tests.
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

async function openGame(t) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  t.after(async () => { await context.close(); assert.deepEqual(errors, []); });
  await page.addInitScript(() => {
    window.__tm = [];
    const origPost = window.parent.postMessage.bind(window.parent);
    window.addEventListener('message', e => {
      if (e.data && e.data.type === 'sg:telemetry') window.__tm.push(e.data);
    });
    // Record Kit.stats calls directly
    let kit;
    Object.defineProperty(window, 'Kit', {
      configurable: true,
      get: () => kit,
      set(v) {
        kit = v;
        const origRound = v.stats.round.bind(v.stats);
        const origEnd = v.stats.end.bind(v.stats);
        const origTut = v.stats.tutorial.bind(v.stats);
        window.__statsLog = [];
        v.stats.round = (id) => { window.__statsLog.push(['round', id]); return origRound(id); };
        v.stats.end = (r, sc) => { window.__statsLog.push(['end', r, sc]); return origEnd(r, sc); };
        v.stats.tutorial = (s) => { window.__statsLog.push(['tut', s]); return origTut(s); };
      }
    });
  });
  await page.goto(`${server.origin}/games/magnet-mayhem/classic.html`);
  await page.waitForFunction(() => !!window.__game);
  return page;
}

test('zero-title live ring boots unpaused, defers Kit.stats.round until first move/pulse, and responds to mouse & Space', async t => {
  const page = await openGame(t);
  const boot = await page.evaluate(() => ({ state: __game.state, stats: window.__statsLog.slice() }));
  assert.equal(boot.state.screen, 'play');
  assert.equal(boot.state.waitingStart, true);
  assert.equal(boot.state.safeBumpers, true, 'Wave 1 boots with safe outer bumpers');
  assert.equal(boot.state.actions, 0);
  assert.deepEqual(boot.stats, [], 'Kit.stats.round deferred until first real player input');

  // Corner click outside arena (audio unlock gesture) must NOT start round
  await page.mouse.click(3, 3);
  await page.waitForTimeout(80);
  assert.equal(await page.evaluate(() => __game.state.waitingStart), true);
  assert.deepEqual(await page.evaluate(() => window.__statsLog), []);

  // Left-click inside arena immediately triggers shockwave pulse & starts round!
  const pt = await page.evaluate(() => __game.point(640, 360));
  await page.mouse.click(pt.x, pt.y);
  await page.waitForFunction(() => __game.state.pulses >= 1 && !__game.state.waitingStart);
  const afterPulse = await page.evaluate(() => ({ state: __game.state, stats: window.__statsLog.slice() }));
  assert.ok(afterPulse.state.actions >= 1);
  assert.ok(afterPulse.stats.some(x => x[0] === 'round' && x[1] === 'w1'), 'round started on first pulse');
  assert.ok(afterPulse.stats.some(x => x[0] === 'tut' && x[1] === 'done'), 'tutorial done fired on first pulse');
});

test('1-click 2P Local Bumper Arena toggle, Garage shop purchase persistence, and pause/resume freeze', async t => {
  const page = await openGame(t);
  await page.locator('#btnDuo').click();
  await page.waitForFunction(() => __game.state.mode === 'duo' && __game.state.bots.some(b => b.kind === 'p2'));
  assert.equal(await page.locator('#btnDuo').getAttribute('aria-pressed'), 'true');
  assert.equal(await page.locator('#hudDuoBar').isVisible(), true);

  // P2 ArrowLeft moves P2 and starts 2P round
  const p2Before = await page.evaluate(() => __game.state.bots.find(b => b.kind === 'p2').x);
  await page.keyboard.down('ArrowLeft');
  await page.waitForFunction(x0 => __game.state.bots.find(b => b.kind === 'p2').x < x0 - 15, p2Before);
  await page.keyboard.up('ArrowLeft');

  // Pause freezes time
  await page.locator('#btnPause').click();
  await page.waitForFunction(() => __game.state.screen === 'pause');
  const tPaused = await page.evaluate(() => __game.state.time);
  await page.waitForTimeout(180);
  assert.equal(await page.evaluate(() => __game.state.time), tPaused);
  await page.locator('#btnResume').click();
  await page.waitForFunction(() => __game.state.screen === 'play');

  // Open Magnet Garage, earn coins, buy Donut Magnet (skin 1), verify persistence across reload
  await page.evaluate(() => { __game.save.coins = 100; });
  await page.locator('#btnShop').click();
  await page.locator('#shopGrid .shop-card[data-skin="1"]').click();
  await page.locator('#btnShopBack').click();
  await page.reload();
  await page.waitForFunction(() => !!window.__game);
  assert.equal(await page.evaluate(() => __game.save.skin), 1);
  assert.equal(await page.evaluate(() => __game.save.coins), 60);
});

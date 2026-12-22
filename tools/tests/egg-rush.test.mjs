// Egg Rush 3D (سباق البيض — Sports-Day Obstacle Relay): browser gameplay checks
// (zero-title instant Track 1 boot, deferred round start, 1-hand steering & jump,
// 1-click 2P local split-screen relay, HUD map/skins, pause/restart, Kit.gfx maxDpr<=1.25).
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChromium } from '../browser.mjs';
import { startTestServer } from '../test-server.mjs';
import { clickControl } from '../ui-input.mjs';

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

test('Egg Rush 3D browser: zero-title Track 1 boot, 1-hand steer/jump, pause/restart, 1-click 2P relay, map & skins', async () => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push(e.message));
  try {
    await page.goto(`${server.origin}/games/egg-rush/classic.html`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => !!window.__game && window.__game.state.screen === 'play', null, { timeout: 30000 });

    // Zero-title boot starts directly on Track 1-1 waiting silently until first input
    const boot = await page.evaluate(() => window.__game.state);
    assert.equal(boot.screen, 'play');
    assert.equal(boot.phase, 'ready');
    assert.equal(boot.pendingRound, true);
    assert.equal(boot.id, 'w1-1');
    assert.equal(boot.p1.s, 0);

    // ArrowRight launches the race immediately and steers right
    const x0 = boot.p1.x;
    await page.keyboard.down('ArrowRight');
    await page.waitForFunction(oldX => window.__game.state.phase === 'race' && window.__game.state.p1.x > oldX + 0.15, x0, { timeout: 15000 });
    await page.keyboard.up('ArrowRight');
    assert.equal(await page.evaluate(() => window.__game.state.pendingRound), false, 'first input starts telemetry round');

    // ArrowUp jumps in 1P (no 3-control overload!)
    const j0 = await page.evaluate(() => window.__game.state.p1.jumps);
    await page.keyboard.press('ArrowUp');
    await page.waitForFunction(j => window.__game.state.p1.jumps > j, j0, { timeout: 10000 });

    // Mouse-X steering moves p1 smoothly and left-click hops
    const pLeft = await page.evaluate(() => window.__game.point(220, 360));
    const pMid = await page.evaluate(() => window.__game.point(640, 360));
    const xBeforeMouse = await page.evaluate(() => window.__game.state.p1.x);
    await page.mouse.move(pMid.x, pMid.y);
    await page.mouse.move(pLeft.x, pLeft.y, { steps: 6 });
    await page.waitForFunction(oldX => window.__game.state.p1.x < oldX - 0.15, xBeforeMouse, { timeout: 15000 });
    const jumpsBefore = await page.evaluate(() => window.__game.state.p1.jumps);
    await page.mouse.click(pLeft.x, pLeft.y);
    await page.waitForFunction(j => window.__game.state.p1.jumps > j, jumpsBefore, { timeout: 10000 });

    // Pause freezes race time, resume continues, restart resets distance
    await clickControl(page, '#btnPause');
    await page.waitForFunction(() => window.__game.state.screen === 'pause');
    const tPaused = await page.evaluate(() => window.__game.state.time);
    await page.waitForTimeout(200);
    assert.equal(await page.evaluate(() => window.__game.state.time), tPaused, 'time freezes while paused');
    await clickControl(page, '#btnResume');
    await page.waitForFunction(() => window.__game.state.screen === 'play');
    await clickControl(page, '#btnPause');
    await page.waitForFunction(() => window.__game.state.screen === 'pause');
    await clickControl(page, '#btnRestart');
    await page.waitForFunction(() => window.__game.state.screen === 'play' && window.__game.state.p1.s < 5);

    // HUD Map and Skins accessible in 1 click
    await clickControl(page, '#btnSkins');
    await page.waitForFunction(() => window.__game.state.screen === 'skins');
    await clickControl(page, '#skinsBack');
    await page.waitForFunction(() => window.__game.state.screen === 'play');
    await clickControl(page, '#btnMap');
    await page.waitForFunction(() => window.__game.state.screen === 'map');
    await clickControl(page, '#mapBack');
    await page.waitForFunction(() => window.__game.state.screen === 'play');

    // 1-click HUD 2P local side-by-side relay (A/D+W vs Arrows)
    await clickControl(page, '#btnDuo');
    await page.waitForFunction(() => window.__game.state.screen === 'play' && window.__game.state.humans === 2 && !!window.__game.state.p2);
    const p1x0 = await page.evaluate(() => window.__game.state.p1.x);
    const p2x0 = await page.evaluate(() => window.__game.state.p2.x);
    await page.keyboard.down('KeyA');
    await page.keyboard.down('ArrowRight');
    await page.waitForFunction(([a, b]) => window.__game.state.p1.x < a - 0.1 && window.__game.state.p2.x > b + 0.1, [p1x0, p2x0], { timeout: 15000 });
    await page.keyboard.up('KeyA');
    await page.keyboard.up('ArrowRight');

    assert.deepEqual(errors, [], `unexpected browser errors: ${errors.join('; ')}`);
  } finally {
    await ctx.close();
  }
});

test('Egg Rush 3D Kit.gfx caps maxDpr at 1.25 on HiDPI displays', async () => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 });
  await ctx.addInitScript(() => {
    for (const Ctor of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) {
      if (!Ctor || !Ctor.prototype) continue;
      const orig = Ctor.prototype.getParameter;
      Ctor.prototype.getParameter = function (p) {
        if (p === 0x1f01 || p === 0x9246) return 'ANGLE (Intel, UHD 620)';
        return orig.call(this, p);
      };
    }
  });
  const page = await ctx.newPage();
  try {
    await page.goto(`${server.origin}/games/egg-rush/classic.html`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => !!window.__game, null, { timeout: 30000 });
    const perf = await page.evaluate(() => window.__game.perfInfo());
    assert.equal(perf.maxDpr, 1.25);
    assert.ok(perf.pixelRatio <= 1.25 + 0.01, 'DPR capped at 1.25: ' + perf.pixelRatio);
  } finally {
    await ctx.close();
  }
});

// Free Kick Stars 3D — P0 WebGL performance & pacer regression tests in Chromium.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChromium } from '../browser.mjs';
import { startTestServer } from '../test-server.mjs';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const root = process.env.SG_ROOT ? path.resolve(repo, process.env.SG_ROOT) : repo;
let server, browser, origin;

before(async () => {
  server = await startTestServer(root);
  origin = server.origin;
  browser = await launchChromium();
});

after(async () => {
  await browser?.close();
  await server?.close();
});

async function openFreeKick(t, { hardware = false, dpr = 1, query = '' } = {}) {
  const ctx = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    deviceScaleFactor: dpr,
    serviceWorkers: 'block'
  });
  t.after(() => ctx.close());
  if (hardware) {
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
  }
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  t.after(() => assert.deepEqual(errors, [], 'no browser/console errors'));
  await page.goto(`${origin}/games/free-kick/${query}`);
  await page.waitForFunction(() => window.__game && typeof window.__game.perfInfo === 'function' && window.__game.perfInfo().pixelRatio > 0, null, { timeout: 15000 });
  return page;
}

test('Free Kick caps maxDpr at 1.25 on HiDPI displays and scales smoothly into Kit.gfx light mode', async t => {
  const page = await openFreeKick(t, { hardware: true, dpr: 2, query: '?gfxauto' });
  const full = await page.evaluate(() => ({
    ...__game.perfInfo(),
    canvasW: document.getElementById('game').width
  }));
  assert.equal(full.light, false, 'hardware GPU starts in full mode');
  assert.equal(full.maxDpr, 1.25, 'renderer advertises 1.25 maxDpr cap');
  assert.ok(full.pixelRatio <= 1.25 && full.pixelRatio >= 1.2, `HiDPI pixelRatio capped at 1.25 (got ${full.pixelRatio})`);
  assert.ok(full.canvasW <= 1280 * 1.25 + 2, `backing store respects 1.25 cap (${full.canvasW})`);

  // Slow frames trigger Kit.gfx light mode automatically and shrink pixelRatio cleanly
  await page.locator('#btnPlay').click();
  await page.waitForFunction(() => __game.state.screen === 'play');
  await page.evaluate(() => {
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'F13' }));
    for (let i = 0; i < 240; i++) window.Kit.stats.frame(30);
  });
  await page.waitForTimeout(250);
  const light = await page.evaluate(() => ({
    ...__game.perfInfo(),
    canvasW: document.getElementById('game').width
  }));
  assert.equal(light.light, true, 'Kit.gfx switches Free Kick to light mode on slow frames');
  assert.ok(light.pixelRatio <= 0.75 + 0.01, `light mode drops pixelRatio to <= 0.75 (got ${light.pixelRatio})`);
  assert.ok(light.canvasW < full.canvasW * 0.7, `light mode cuts backing store width (${full.canvasW} -> ${light.canvasW})`);
});

test('Free Kick allows pacer throttling during static aiming and wakes immediately on aim/drag/flight', async t => {
  const page = await openFreeKick(t, { hardware: false, dpr: 1 });
  const initInfo = await page.evaluate(() => __game.perfInfo());
  assert.equal(initInfo.pacerActive, true, 'Kit.webgl.pacer is active on software WebGL');
  assert.equal(initInfo.playing, false, 'title attract is paced (playing=false)');

  // Start Cup round -> after initial static settle, static aiming must NOT force playing=true
  await page.locator('#btnPlay').click();
  await page.waitForFunction(() => __game.state.screen === 'play');
  await page.waitForTimeout(380);
  const idleAim = await page.evaluate(() => __game.perfInfo());
  assert.equal(idleAim.playing, false, 'static aiming allows Kit.webgl.pacer throttling (playing=false)');

  // Moving the pointer over the goal wakes active rendering immediately
  await page.mouse.move(740, 320, { steps: 3 });
  await page.waitForFunction(() => __game.perfInfo().playing === true, null, { timeout: 3000 });
  assert.equal((await page.evaluate(() => __game.perfInfo())).playing, true, 'aim movement immediately enables active rendering');

  // Holding Space to charge and releasing to kick keeps playing=true through charge and flight
  await page.keyboard.down('Space');
  await page.waitForFunction(() => __game.state.charging === true && __game.perfInfo().playing === true, null, { timeout: 3000 });
  await page.keyboard.up('Space');
  await page.waitForFunction(() => __game.state.shots >= 1 && __game.perfInfo().playing === true, null, { timeout: 3000 });
});

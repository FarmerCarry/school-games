import assert from 'node:assert/strict';
import { before, after, test } from 'node:test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChromium } from '../browser.mjs';
import { startTestServer } from '../test-server.mjs';
import { installGolfHarness } from '../golf-harness.mjs';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const KEY = 'sg:skybound-golf:save_v4';
let browser, server;

before(async () => {
  server = await startTestServer(process.env.SG_ROOT ? path.resolve(repo, process.env.SG_ROOT) : repo);
  browser = await launchChromium();
});

after(async () => {
  await browser?.close();
  await server?.close();
});

async function openGame(t, { viewport = { width: 1100, height: 620 }, reducedMotion = 'no-preference', save = null, rawSaveKey = KEY } = {}) {
  const context = await browser.newContext({ viewport, reducedMotion, serviceWorkers: 'block' });
  await context.addInitScript(installGolfHarness, { manual: true });
  if (save) {
    await context.addInitScript(([key, value]) => {
      if (!sessionStorage.getItem('seeded')) {
        sessionStorage.setItem('seeded', '1');
        localStorage.setItem(key, value);
      }
    }, [rawSaveKey, JSON.stringify(save)]);
  }
  const page = await context.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  t.after(async () => { await context.close(); assert.deepEqual(errors, [], 'no page errors'); });
  await page.goto(server.origin + '/games/skybound-golf/classic.html');
  await page.waitForFunction(() => window.__game && window.golfTick);
  assert.equal(await page.evaluate(() => __game.phase), 'aim', 'boots directly onto live Hole 1 aiming');
  return page;
}

const phase = page => page.evaluate(() => __game.phase);
const saved = page => page.evaluate(key => JSON.parse(localStorage.getItem(key)), KEY);

async function playShotToSettle(page, yaw, power, waitFrames = 0) {
  await page.evaluate(([y, p, w]) => {
    for (let i = 0; i < w; i++) golfTick(1 / 60);
    __game.shoot(y, p);
    for (let i = 0; i < 1200 && __game.phase === 'rolling'; i++) golfTick(1 / 60);
    golfRender();
  }, [yaw, power, waitFrames]);
}

test('Golf: finished hole saves once on cup capture and survives reload, hole picker and restart', async t => {
  for (const exit of ['reload', 'holes', 'restart']) {
    const page = await openGame(t);
    await playShotToSettle(page, 0, 0.76);
    assert.equal(await phase(page), 'holed');
    const done = await saved(page);
    assert.equal(await page.evaluate(() => golfProbe.saves), 1, 'saved exactly once on cup capture');
    assert.ok(done && done.v === 4 && done.coins > 0 && done.bestStrokes['1'] === 1 && done.bestStars['1'] === 3);

    if (exit !== 'reload') {
      await page.evaluate(() => advanceGolfFrames(90));
      assert.equal(await page.locator('#result-content').isVisible(), true);
      if (exit === 'holes') {
        await page.locator('#result-holes').click();
        assert.equal(await page.locator('#holes-content').isVisible(), true);
        await page.locator('#holes-grid [data-hole="0"]').click();
      } else {
        await page.locator('#retry-hole').click();
      }
      assert.equal(await phase(page), 'aim');
      assert.equal(await page.evaluate(() => golfProbe.saves), 1, 'no duplicate save on exit');
    }

    await page.reload();
    await page.waitForFunction(() => window.__game && window.golfTick);
    assert.deepEqual(await saved(page), done, `${exit}: saved progress survives reload`);
    assert.equal(await page.evaluate(() => golfProbe.saves), 0, 'reload does not re-award hole');
    await page.close();
  }
});

test('Golf: result modal auto-opens, fits 1100x620 and 390x844 with zero overflow, and Hole 9 opens scorecard', async t => {
  const page = await openGame(t, { viewport: { width: 1100, height: 620 } });
  await playShotToSettle(page, 0, 0.76);
  await page.evaluate(() => advanceGolfFrames(30));
  assert.equal(await page.locator('#result-content').isVisible(), false, 'brief cup celebration shows first');
  await page.evaluate(() => advanceGolfFrames(60));
  assert.equal(await page.locator('#result-content').isVisible(), true, 'result modal auto-opens');

  const checkFit = async label => {
    const fit = await page.evaluate(() => {
      const panel = document.getElementById('panel');
      const pr = panel.getBoundingClientRect();
      const btns = [...document.querySelectorAll('#result-content .acts button')].map(b => {
        const r = b.getBoundingClientRect();
        return {
          id: b.id,
          ok: r.width > 0 && r.left >= pr.left - 1 && r.right <= pr.right + 1 &&
            r.top >= pr.top - 1 && r.bottom <= pr.bottom + 1 &&
            r.left >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1
        };
      });
      return {
        panelInside: pr.left >= -1 && pr.right <= innerWidth + 1 && pr.top >= -1 && pr.bottom <= innerHeight + 1,
        noOverflowX: panel.scrollWidth <= panel.clientWidth + 2,
        noOverflowY: panel.scrollHeight <= panel.clientHeight + 2,
        btns
      };
    });
    assert.equal(fit.panelInside, true, `${label}: panel inside viewport`);
    assert.equal(fit.noOverflowX, true, `${label}: no horizontal overflow`);
    assert.equal(fit.noOverflowY, true, `${label}: no vertical overflow`);
    assert.ok(fit.btns.every(b => b.ok), `${label}: all action buttons fit cleanly: ${JSON.stringify(fit.btns)}`);
  };

  await checkFit('1100x620');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => advanceGolfFrames(2));
  await checkFit('390x844');

  // Complete Hole 9 and open 9-hole scorecard
  await page.setViewportSize({ width: 1100, height: 620 });
  await page.evaluate(() => { __game.selectHole(8); advanceGolfFrames(2); });
  if (await phase(page) === 'intro') {
    await page.locator('#game').click({ position: { x: 400, y: 300 } });
    await page.evaluate(() => advanceGolfFrames(2));
  }
  await playShotToSettle(page, 0, 0.60);
  // Wait for moving laser gate to open (independent of DDA gateScale), then finish Hole 9
  await page.evaluate(() => {
    const hole = GolfPhysics.HOLES[8];
    for (let attempt = 0; attempt < 4 && __game.phase !== 'holed'; attempt++) {
      const b = __game.ball;
      const yaw = Math.atan2(hole.cup.z - b.z, hole.cup.x - b.x);
      const dist = Math.hypot(hole.cup.x - b.x, hole.cup.z - b.z);
      const pwr = dist > 14 ? 0.68 : Math.min(0.55, Math.max(0.22, dist / 22));
      for (let w = 0; w < 240; w++) {
        const traj = GolfPhysics.predictTrajectory({
          hole, ball: { ...b }, holeTime: w / 60, dda: { cupScale: 1, previewScale: 1, gateScale: 1 }, collectedStars: []
        }, yaw, pwr, 40);
        if (!traj || traj.points.length > 8) break;
        golfTick(1 / 60);
      }
      __game.shoot(yaw, pwr);
      for (let i = 0; i < 1200 && __game.phase === 'rolling'; i++) golfTick(1 / 60);
    }
    golfRender();
  });
  assert.equal(await phase(page), 'holed');
  await page.evaluate(() => advanceGolfFrames(90));
  assert.equal(await page.locator('#result-content').isVisible(), true);
  await page.locator('#next-hole').click();
  assert.equal(await phase(page), 'scorecard');
  assert.equal(await page.locator('#scorecard-content').isVisible(), true);
  assert.equal(await page.locator('#scorecard-body tr').count(), 9, 'scorecard shows all 9 holes');
});

test('Golf: all 5 3D ball skins unlock, equip and persist across reload', async t => {
  const page = await openGame(t, {
    save: { v: 4, coins: 2000, skin: 'classic', skins: ['classic'], bestStrokes: {}, bestStars: {}, collectedStars: {}, completedHoles: 0 }
  });
  await page.locator('#open-skins').click();
  const skins = await page.locator('#skins-grid [data-skin]').evaluateAll(els => els.map(e => e.dataset.skin));
  assert.deepEqual(skins, ['classic', 'fireball', 'disco', 'planet', 'star']);

  await page.locator('#skins-grid [data-skin="fireball"]').click();
  await page.locator('#skins-grid [data-skin="planet"]').click();
  assert.equal(await page.evaluate(() => __game.save.skin), 'planet');
  await page.reload();
  await page.waitForFunction(() => window.__game && window.golfTick);
  assert.equal(await page.evaluate(() => __game.save.skin), 'planet');
  const st = await saved(page);
  assert.ok(st.skins.includes('fireball') && st.skins.includes('planet'));
});

test('Golf: failed save reports Arabic status banner and Retry commits progress', async t => {
  const page = await openGame(t);
  await page.evaluate(() => {
    const orig = Storage.prototype.setItem;
    window.failSaves = true;
    Storage.prototype.setItem = function (k, v) {
      if (window.failSaves && String(k).includes('skybound-golf:save_v4')) throw new Error('quota');
      return orig.call(this, k, v);
    };
  });
  await playShotToSettle(page, 0, 0.76);
  assert.equal(await phase(page), 'holed');
  assert.equal(await page.locator('.sg-save-status').isVisible(), true, 'save warning banner is visible');
  assert.equal(await saved(page), null);

  await page.evaluate(() => { window.failSaves = false; });
  await page.locator('.sg-save-status button').click();
  assert.equal((await saved(page)).bestStrokes['1'], 1, 'retry writes kept progress');
  assert.equal(await page.locator('.sg-save-status button').isVisible(), false);
});

test('Golf: browser 60 Hz bank shot matches pure GolfPhysics deterministically', async t => {
  const page = await openGame(t);
  await page.evaluate(() => { __game.selectHole(1); advanceGolfFrames(2); });
  if (await phase(page) === 'intro') {
    await page.locator('#game').click({ position: { x: 400, y: 300 } });
    await page.evaluate(() => advanceGolfFrames(2));
  }
  const res = await page.evaluate(() => {
    __game.shoot(0, 0.78);
    for (let i = 0; i < 1200 && __game.phase === 'rolling'; i++) golfTick(1 / 60);
    const expected = GolfPhysics.createHoleState(1);
    GolfPhysics.shoot(expected, 0, 0.78);
    for (let i = 0; i < 1200 && expected.phase === 'rolling'; i++) GolfPhysics.step(expected, 1 / 60);
    return {
      actual: { x: __game.ball.x, y: __game.ball.y, z: __game.ball.z, strokes: __game.strokes, phase: __game.phase },
      expected: { x: expected.ball.x, y: expected.ball.y, z: expected.ball.z, strokes: expected.strokes, phase: expected.phase }
    };
  });
  assert.deepEqual(res.actual, res.expected, 'browser 60 Hz bank shot matches pure GolfPhysics');
});

test('Golf: reduced motion disables hit-stop and responds to live preference changes on paused frame', async t => {
  const page = await openGame(t, { reducedMotion: 'reduce' });
  const xAfterOneFrame = await page.evaluate(() => {
    __game.shoot(0, 0.95);
    const x0 = __game.ball.x;
    golfTick(1 / 60);
    return __game.ball.x - x0;
  });
  assert.ok(xAfterOneFrame > 0, 'no hit-stop freezes ball in reduced motion');
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#pause-content').isVisible(), true);

  const drawsBefore = await page.evaluate(() => {
    golfRender(); golfRender();
    return golfProbe.draws;
  });
  await page.evaluate(() => {
    Kit.motion.setPreference('full');
    golfRender(); golfRender();
  });
  const drawsAfter = await page.evaluate(() => golfProbe.draws);
  assert.equal(drawsAfter - drawsBefore, 1, 'paused motion toggle repaints once and settles');
});

test('Golf: incompatible legacy v3 save resets cleanly to v4 without error', async t => {
  const page = await openGame(t, { save: { v: 3, coins: 999, bestDist: 500, upgrades: { power: 8 } } });
  assert.equal(await page.locator('#hud-coins').textContent(), '0');
  const s = await page.evaluate(() => __game.save);
  assert.equal(s.v, 4);
  assert.equal(s.coins, 0);
  assert.equal(s.completedHoles, 0);
});

test('Golf: coach hint shows on Hole 1 shot 1 of every fresh page load even with shared-PC completed saves', async t => {
  const page = await openGame(t, {
    save: { v: 4, coins: 150, skin: 'classic', skins: ['classic'], bestStrokes: { '1': 1, '2': 2 }, bestStars: { '1': 3, '2': 3 }, collectedStars: {}, completedHoles: 2 }
  });
  assert.equal(await page.locator('#coach-hint').isVisible(), true, 'fresh page load shows coach hint even when prior student completed Hole 1');
  assert.equal(await page.evaluate(() => __game.coachVisible), true);
  assert.equal(await page.evaluate(() => __game.roundOpen), false, 'no ghost round before first player input');

  // After shot 1, coach hint disappears cleanly and round opens
  await page.evaluate(() => { __game.shoot(0, 0.45); advanceGolfFrames(4); });
  assert.equal(await page.locator('#coach-hint').isVisible(), false, 'coach hint hides after shot 1');
  assert.equal(await page.evaluate(() => __game.roundOpen), true, 'shot opens telemetry round');
});

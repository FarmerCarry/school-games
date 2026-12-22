// Crab Volley (طائرة السلطعون) — 1-Button Beach Bounce browser test.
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

async function open(t) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  t.after(async () => {
    await context.close();
    assert.deepEqual(errors, []);
  });
  await page.addInitScript(() => {
    let kit;
    const cv = window.cv = { stats: [] };
    Object.defineProperty(window, 'Kit', {
      configurable: true,
      get: () => kit,
      set(value) {
        kit = value;
        kit.loop = () => ({ running: true, stop() {} });
        for (const name of ['round', 'end']) {
          const call = kit.stats[name];
          kit.stats[name] = function (...args) {
            cv.stats.push([name, ...args]);
            return call.apply(this, args);
          };
        }
      }
    });
  });
  await page.goto(`${server.origin}/games/crab-volley/classic.html`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__game && window.CV);
  return page;
}

test('zero-title live serve boots silently without ghost rounds, and first input starts solo match', async t => {
  const page = await open(t);
  const res = await page.evaluate(() => {
    const init = { screen: __game.state.screen, phase: __game.state.phase, roundOpen: __game.roundOpen, rival: __game.state.rival };
    // Top-left (3,3) click stays ignored
    document.getElementById('game').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, clientX: 3, clientY: 3 }));
    __game.step(60);
    const afterIdle = { phase: __game.state.phase, time: __game.state.time, roundOpen: __game.roundOpen, stats: cv.stats.slice() };

    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowRight' }));
    __game.step(12);
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'ArrowRight' }));
    const afterMove = { phase: __game.state.phase, actions: __game.state.actions, roundOpen: __game.roundOpen, stats: cv.stats.slice() };
    return { init, afterIdle, afterMove };
  });

  assert.deepEqual(res.init, { screen: 'play', phase: 'ready', roundOpen: false, rival: 'mini_crab' });
  assert.equal(res.afterIdle.phase, 'ready');
  assert.equal(res.afterIdle.time, 0);
  assert.deepEqual(res.afterIdle.stats, [], 'no ghost round before first move/hit');
  assert.equal(res.afterMove.phase, 'play');
  assert.ok(res.afterMove.actions > 0);
  assert.deepEqual(res.afterMove.stats, [['round', 'solo']]);
});

test('1-Button Click Jump-Spike, 1-Click 2P Local Beach Duel, pause freeze, and restart work', async t => {
  const page = await open(t);
  const res = await page.evaluate(() => {
    const pt = __game.point(320, 400);
    document.getElementById('game').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, clientX: pt.x, clientY: pt.y }));
    __game.step(4);
    const clickJumped = !__game.world.crabs[0].grounded;

    document.getElementById('btnDuo').click();
    const duoMode = __game.state.mode;
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowUp' }));
    __game.step(4);
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'ArrowUp' }));
    const p2Jumped = !__game.world.crabs[1].grounded;

    document.getElementById('btnPause').click();
    const t0 = __game.state.time;
    __game.step(30);
    const frozen = __game.state.screen === 'pause' && __game.state.time === t0;

    document.getElementById('btnRestart').click();
    const reset = __game.state.screen === 'play' && __game.state.actions === 0 && __game.state.score === 0;
    return { clickJumped, duoMode, p2Jumped, frozen, reset };
  });

  assert.equal(res.clickJumped, true, '1-button click triggers Jump-Spike');
  assert.equal(res.duoMode, 'duo', '1-click #btnDuo enters 2P Beach Duel');
  assert.equal(res.p2Jumped, true, 'P2 ArrowUp triggers P2 Jump-Spike');
  assert.equal(res.frozen, true, 'pause freezes match');
  assert.equal(res.reset, true, 'restart resets match cleanly');
});

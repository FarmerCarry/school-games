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
    let kit, update, render;
    const bb = window.bb = { stats: [], failSave: false };
    bb.step = (n = 1) => { for (let i = 0; i < n; i++) { update(1 / 60); render(0); } };
    bb.tap = code => { bb.down(code); bb.up(code); };
    bb.down = code => window.dispatchEvent(new KeyboardEvent('keydown', { code }));
    bb.up = code => window.dispatchEvent(new KeyboardEvent('keyup', { code }));
    Object.defineProperty(window, 'Kit', {
      configurable: true,
      get: () => kit,
      set(value) {
        kit = value;
        kit.loop = (u, r) => { update = u; render = r; return { running: true, stop() {} }; };
        for (const name of ['round', 'end']) {
          const call = kit.stats[name];
          kit.stats[name] = function (...args) {
            bb.stats.push([name, ...args]);
            return call.apply(this, args);
          };
        }
      }
    });
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key) {
      if (bb.failSave && key === 'sg:balloon-blast:save') {
        throw new DOMException('Full storage fixture', 'QuotaExceededError');
      }
      return write.apply(this, arguments);
    };
  });
  await page.goto(`${server.origin}/games/balloon-blast/classic.html`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__game && window.BBData && window.BBEngine && window.BBAI);
  return page;
}

test('zero-title live Stage 1 boots ready without ghost rounds, and top-left click stays silent', async t => {
  const page = await open(t);
  const res = await page.evaluate(() => {
    const before = { screen: __game.screen, paused: __game.paused, started: __game.world.started, roundOpen: __game.roundOpen };
    // Simulate zero-bgm unlock click in top-left corner (3, 3) outside arena
    const cv = document.getElementById('game');
    cv.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, clientX: 3, clientY: 3 }));
    bb.step(90);
    return {
      before,
      after: { screen: __game.screen, started: __game.world.started, t: __game.info().t, roundOpen: __game.roundOpen },
      stats: bb.stats
    };
  });
  assert.deepEqual(res.before, { screen: 'play', paused: false, started: false, roundOpen: false });
  assert.equal(res.after.screen, 'play');
  assert.equal(res.after.started, false);
  assert.equal(res.after.t, 0);
  assert.equal(res.after.roundOpen, false);
  assert.deepEqual(res.stats, [], 'no ghost round logged before first move/throw');
});

test('first ArrowRight moves P1 & starts telemetry, Space throws 3 tiles forward, and win logs result', async t => {
  const page = await open(t);
  const res = await page.evaluate(() => {
    const startPx = __game.info().px;
    const p1 = __game.world.players[0];
    const selfMercy = p1.selfMercy;

    bb.down('ArrowRight');
    bb.step(24);
    bb.up('ArrowRight');
    const movedPx = __game.info().px;

    const pCell = BBEngine.cellOf(__game.world.players[0]);
    bb.tap('Space');
    bb.step(2);
    const b = __game.world.balloons[0];
    const lobTarget = b && b.lob ? { tc: b.lob.tc, tr: b.lob.tr } : null;

    __game.winRound(0);
    bb.step(2);
    return {
      startPx, movedPx, selfMercy, pCell, lobTarget,
      screen: __game.screen, stats: bb.stats
    };
  });

  assert.equal(res.selfMercy, true, 'Stage 1 grants self-splash immunity');
  assert.ok(res.movedPx - res.startPx > 40, `expected px increase > 40, got ${res.movedPx - res.startPx}`);
  assert.ok(res.lobTarget && res.lobTarget.tc > res.pCell.c, 'Space throws water balloon forward away from player feet');
  assert.equal(res.screen, 'over');
  assert.equal(res.stats.length, 2);
  assert.deepEqual(res.stats[0], ['round', 'stage-1']);
  assert.equal(res.stats[1][0], 'end');
  assert.equal(res.stats[1][1], 'win');
});

test('clicking inside arena throws directly toward cursor, and 1-click #btn2P launches 2P Local Battle', async t => {
  const page = await open(t);
  const res = await page.evaluate(() => {
    const cv = document.getElementById('game'), rect = cv.getBoundingClientRect();
    const ox = (1280 - BBData.COLS * BBData.TILE) / 2, oy = 92;
    // Click 3 tiles right of spawn (4, 1)
    const cx = rect.left + (ox + 4.5 * BBData.TILE) * (rect.width / 1280);
    const cy = rect.top + (oy + 1.5 * BBData.TILE) * (rect.height / 720);
    cv.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, clientX: cx, clientY: cy }));
    bb.step(2);
    const clickThrown = __game.world.balloons.length;

    document.getElementById('btn2P').click();
    const duoHumans = __game.world.players.filter(p => !p.cpu).length;
    const duoStarted = __game.world.started;
    bb.down('KeyD');
    bb.step(12);
    bb.up('KeyD');
    const p1Moved = __game.world.players[0].x > BBEngine.center(1) + 10;
    return { clickThrown, duoHumans, duoStarted, p1Moved, duoFlag: __game.info().duo };
  });

  assert.equal(res.clickThrown, 1, 'arena click throws a water balloon');
  assert.equal(res.duoHumans, 2, '1-click #btn2P spawns 2 human players');
  assert.equal(res.duoStarted, false, '2P match also defers start until input');
  assert.equal(res.p1Moved, true, 'P1 moves with WASD in 2P mode');
  assert.equal(res.duoFlag, true);
});

test('pause freezes time, restart resets to fresh Stage 1 waiting state, and save failure retries', async t => {
  const page = await open(t);
  const res = await page.evaluate(() => {
    __game.setTime(4.2);
    bb.step(4);
    const t0 = __game.info().t;

    document.getElementById('pauseBtn').click();
    const paused = __game.paused && __game.screen === 'play';
    bb.step(45);
    const tFrozen = __game.info().t;

    document.getElementById('bResume').click();
    bb.step(10);
    const resumed = !__game.paused && __game.info().t > tFrozen;

    bb.tap('KeyP');
    bb.step(1);
    document.getElementById('bRestart').click();
    const fresh = __game.screen === 'play' && !__game.paused && !__game.world.started && __game.world.round === 1 && __game.scores[0] === 0;

    bb.failSave = true;
    __game.winRound(0);
    bb.step(2);
    const panel = document.querySelector('.sg-save-status');
    const failedState = { shown: !panel.hidden, state: panel.dataset.state };
    bb.failSave = false;
    panel.querySelector('button').click();

    return { paused, frozenOk: tFrozen === t0, resumed, fresh, failedState, savedState: panel.dataset.state };
  });

  assert.equal(res.paused, true);
  assert.equal(res.frozenOk, true);
  assert.equal(res.resumed, true);
  assert.equal(res.fresh, true);
  assert.deepEqual(res.failedState, { shown: true, state: 'failed' });
  assert.equal(res.savedState, 'saved');
});

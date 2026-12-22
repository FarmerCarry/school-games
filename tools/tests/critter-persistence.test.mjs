// Critter Mart (سوق الحيوانات) — Playwright persistence, Diner Rush gameplay & lifecycle tests.
import assert from 'node:assert/strict';
import { before, after, test } from 'node:test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChromium } from '../browser.mjs';
import { startTestServer } from '../test-server.mjs';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const root = process.env.SG_ROOT ? path.resolve(repo, process.env.SG_ROOT) : repo;
let browser, server, origin;

before(async () => {
  server = await startTestServer(root);
  origin = server.origin;
  browser = await launchChromium();
});
after(async () => {
  if (browser) await browser.close();
  await server?.close();
});

async function gamePage(t, save = null, meta = null, init) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  t.after(async () => { await context.close(); assert.deepEqual(errors, []); });
  await page.addInitScript(({ save, meta }) => {
    if (!sessionStorage.getItem('critterFixture')) {
      if (save !== null) localStorage.setItem('sg:critter-mart:save', JSON.stringify(save));
      if (meta !== null) localStorage.setItem('sg:critter-mart:meta', JSON.stringify(meta));
      sessionStorage.setItem('critterFixture', '1');
    }
    let kit;
    Object.defineProperty(window, 'Kit', {
      configurable: true,
      get: () => kit,
      set(value) {
        kit = value;
        window.__statsLog = [];
        const r0 = value.stats.round.bind(value.stats);
        const t0 = value.stats.tutorial.bind(value.stats);
        value.stats.round = id => { window.__statsLog.push(['round', id]); return r0(id); };
        value.stats.tutorial = s => { window.__statsLog.push(['tut', s]); return t0(s); };
        kit.loop = (update, render) => {
          window.stepGame = (count = 1) => { for (let i = 0; i < count; i++) { update(1 / 60); if (render) render(0); } };
          return { stop() {} };
        };
      }
    });
  }, { save, meta });
  if (init) await page.addInitScript(init);
  await page.goto(origin + '/games/critter-mart/classic.html');
  await page.waitForFunction(() => window.__game && window.stepGame);
  return page;
}

test('zero-title counter boots live, defers Kit.stats.round until first serve/key, and serves via click & 1-5 keys', async t => {
  const page = await gamePage(t);
  const boot = await page.evaluate(() => ({ state: __game.state(), stats: window.__statsLog.slice() }));
  assert.equal(boot.state.mode, 'play');
  assert.equal(boot.state.waitingStart, true);
  assert.equal(boot.state.stage, 1);
  assert.equal(boot.state.served, 0);
  assert.deepEqual(boot.stats, [], 'Kit.stats.round is deferred until first serve/key');

  // Press Digit1 -> serves apple to first seated critter immediately and launches Stage 1!
  await page.keyboard.press('Digit1');
  await page.evaluate(() => stepGame(10));
  const afterKey = await page.evaluate(() => ({ state: __game.state(), stats: window.__statsLog.slice() }));
  assert.equal(afterKey.state.waitingStart, false);
  assert.equal(afterKey.state.served, 1);
  assert.ok(afterKey.state.coinsEarned > 0);
  assert.ok(afterKey.stats.some(x => x[0] === 'round' && x[1] === 'stage1'));
  assert.ok(afterKey.stats.some(x => x[0] === 'tut' && x[1] === 'done'));

  // Clicking the second tray (milk) serves the second seated critter!
  const tray2 = await page.evaluate(() => {
    const tr = __game.world.trays[1];
    return __game.point(tr.cx, tr.cy);
  });
  await page.mouse.click(tray2.x, tray2.y);
  await page.evaluate(() => stepGame(10));
  assert.equal((await page.evaluate(() => __game.state().served)), 2);
});

test('a denied save retains earned coins and purchases until retry can persist them', async t => {
  const page = await gamePage(t, { v: 2, coins: 300, stage: 1, bestStage: 2, up: {}, decor: {}, stats: { earned: 300, served: 10, play: 60 }, last: Date.now() });
  const previous = await page.evaluate(() => localStorage.getItem('sg:critter-mart:save'));
  await page.evaluate(() => {
    window.restoreStorage = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === 'sg:critter-mart:save') throw new DOMException('blocked', 'SecurityError');
      return window.restoreStorage.call(this, key, value);
    };
  });
  await page.locator('#shopBtn').click();
  await page.locator('[data-upg="patience"]').click();
  const bought = await page.evaluate(() => ({ coins: __game.S().coins, up: structuredClone(__game.S().up) }));
  assert.equal(bought.up.patience, 1);
  assert.equal(await page.evaluate(() => localStorage.getItem('sg:critter-mart:save')), previous);
  assert.equal(await page.locator('.sg-save-status[data-state="failed"]').isVisible(), true);

  await page.evaluate(() => { Storage.prototype.setItem = window.restoreStorage; });
  await page.locator('.sg-save-status button').click();
  assert.equal(await page.locator('.sg-save-status[data-state="failed"]').count(), 0);
  await page.reload();
  await page.waitForFunction(() => window.__game);
  assert.deepEqual(await page.evaluate(() => ({ coins: __game.S().coins, up: __game.S().up })), bought);
});

test('denied metadata writes keep their warning until metadata recovers and legacy music flag is dropped', async t => {
  const page = await gamePage(
    t,
    { v: 2, coins: 100, stage: 3, bestStage: 7, up: {}, decor: {}, stats: { earned: 100, served: 20, play: 120 }, last: Date.now() },
    { hat: 'cap', maxLvl: 7, music: true, best: 0 },
    () => {
      window.restoreStorage = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key, value) {
        if (key === 'sg:critter-mart:meta') throw new DOMException('blocked', 'SecurityError');
        return window.restoreStorage.call(this, key, value);
      };
    }
  );
  // No music switch exists in pause menu
  await page.evaluate(() => { __game.pause(); });
  assert.equal(await page.locator('#musicBtn').count(), 0);
  assert.equal(await page.locator('#pause button', { hasText: 'الموسيقى' }).count(), 0);
  await page.evaluate(() => { __game.resume(); });

  await page.locator('#shopBtn').click();
  await page.locator('#hats [data-hat="crown"]').click();
  assert.equal(await page.locator('.sg-save-status[data-state="failed"]').isVisible(), true);
  await page.evaluate(() => { Storage.prototype.setItem = window.restoreStorage; });
  await page.locator('.sg-save-status button').click();
  assert.equal(await page.locator('.sg-save-status[data-state="failed"]').count(), 0);
  assert.deepEqual(await page.evaluate(() => Kit.store('critter-mart').get('meta')), { hat: 'crown', maxLvl: 7, best: 0 });
});

test('corrupted save/meta load cleanly and fresh school period boots Stage 1 while preserving coins & decor', async t => {
  const page = await gamePage(t, { v: 2, coins: 220, stage: 5, bestStage: 5, decor: { plants: true }, stats: { earned: 220, served: 30, play: 100 }, last: Date.now() - 60000 }, 5, () => {
    localStorage.setItem('sg:site:periodStart', String(Date.now()));
  });
  const s = await page.evaluate(() => ({ state: __game.state(), save: __game.S(), meta: __game.meta() }));
  assert.equal(s.state.mode, 'play');
  assert.equal(s.state.stage, 1, 'fresh period boots on Stage 1 for new student');
  assert.equal(s.save.coins, 220, 'coins preserved across period boundary');
  assert.equal(s.save.decor.plants, true, 'decorations preserved across period boundary');
  assert.deepEqual(s.meta, { hat: 'none', maxLvl: 1, best: 0 }, 'corrupted numeric meta recovers safely');
});

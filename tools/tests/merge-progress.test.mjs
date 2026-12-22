// Candy Merge Blitz (merge-2048) browser progression, Candy Hammer, swipe, pause-freeze, and persistence tests.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChromium } from '../browser.mjs';
import { startTestServer } from '../test-server.mjs';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const site = process.env.SG_ROOT ? path.resolve(repo, process.env.SG_ROOT) : repo;
let server, browser, origin;

before(async () => {
  server = await startTestServer(site);
  origin = server.origin;
  browser = await launchChromium();
});

after(async () => {
  if (browser) await browser.close();
  await server?.close();
});

async function gamePage(t, ...inits) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  t.after(() => context.close());
  for (const init of inits) await context.addInitScript(init);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  t.after(() => assert.deepEqual(errors, [], 'game should not throw browser errors'));
  await page.goto(origin + '/games/merge-2048/classic.html');
  await page.waitForFunction(() => !!window.__game);
  return page;
}

const state = page => page.evaluate(() => window.__game.state());
const awaitScreen = (page, screen) =>
  page.waitForFunction(value => window.__game.state().screen === value, screen, { timeout: 15000 });

const manualFrames = () => {
  const callbacks = [];
  let time = 0;
  window.requestAnimationFrame = callback => callbacks.push(callback);
  window.runFrames = count => {
    for (let i = 0; i < count; i++) { time += 1000 / 60; callbacks.splice(0).forEach(callback => callback(time)); }
  };
};

test('Zero-title instant boot onto Stage 1 (goal 64), deferred Kit.stats.round(), Stage 1 win -> Stage 2 (128) & debounced save', async t => {
  const page = await gamePage(t, () => {
    let kit;
    window.mStats = [];
    Object.defineProperty(window, 'Kit', {
      configurable: true,
      get: () => kit,
      set(v) {
        kit = v;
        for (const fn of ['round', 'end', 'tutorial']) {
          const orig = kit.stats[fn];
          kit.stats[fn] = function (...args) { window.mStats.push([fn, ...args]); return orig.apply(this, args); };
        }
      }
    });
  });

  // Boots straight onto live playable Stage 1 board with goal = 64 and zero premature round start!
  const boot = await state(page);
  assert.equal(boot.screen, 'play');
  assert.equal(boot.stage, 1);
  assert.equal(boot.goal, 64);
  assert.equal(boot.roundStarted, false);
  assert.equal(await page.evaluate(() => window.mStats.filter(e => e[0] === 'round').length), 0);

  // Crafting 64 via ArrowLeft starts round 'st1' and triggers Stage 1 Victory!
  await page.evaluate(() => window.__game.nearWin());
  await page.keyboard.press('ArrowLeft');
  await awaitScreen(page, 'win');
  assert.equal(await page.locator('#winNum').textContent(), '64');
  const events = await page.evaluate(() => window.mStats);
  assert.ok(events.some(e => e[0] === 'round' && e[1] === 'st1'), 'first move starts st1 round');
  assert.ok(events.some(e => e[0] === 'end' && e[1] === 'win' && e[2] >= 64), 'Stage 1 win logs Kit.stats.end("win", score)');

  // Clicking Next Goal (#btnKeep) keeps the SAME board, advances goal to 128, and awards +1 Candy Hammer!
  await page.locator('#btnKeep').click();
  await awaitScreen(page, 'play');
  const st2 = await state(page);
  assert.equal(st2.stage, 2);
  assert.equal(st2.goal, 128);
  assert.equal(st2.max, 64, 'board is preserved on Next Goal');
  assert.ok(st2.hammers >= 1, 'Stage 1 win grants +1 bonus Candy Hammer');
  assert.equal(await page.locator('#goalTxt').textContent(), '128');

  // Rapid moves debounce localStorage writes
  const syncWrites = await page.evaluate(() => {
    let writes = 0;
    const orig = Storage.prototype.setItem;
    Storage.prototype.setItem = function () { writes++; return orig.apply(this, arguments); };
    try {
      window.__game.set([2, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
      writes = 0;
      window.__game.move(3);
      window.__game.move(2);
      window.__game.move(1);
      window.__game.move(0);
      return writes;
    } finally {
      Storage.prototype.setItem = orig;
    }
  });
  assert.equal(syncWrites, 0, 'rapid moves debounce localStorage writes');
});

test('Candy Hammer charges on merges, smashes lowest clutter tile on H/Space, and smashes clicked tile in Aim mode', async t => {
  const page = await gamePage(t);
  await page.evaluate(() => {
    window.__game.set([
      2, 2, 4, 4,
      8, 8, 16, 16,
      2, 2, 0, 0,
      0, 0, 0, 0
    ]);
  });
  // Mouse drag swipe Left triggers 5 merges -> charges Candy Hammer!
  await page.mouse.move(740, 360);
  await page.mouse.down();
  await page.mouse.move(560, 360, { steps: 6 });
  await page.mouse.up();
  const charged = await state(page);
  assert.ok(charged.hammers >= 1, '5 merges via mouse swipe charge Candy Hammer: ' + JSON.stringify(charged));

  // Press H -> auto-smashes lowest clutter tile!
  await page.evaluate(() => window.__game.set([64, 32, 16, 2, 8, 4, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], { hammers: 2 }));
  await page.keyboard.press('KeyH');
  const afterH = await state(page);
  assert.equal(afterH.hammers, 1);
  assert.equal(afterH.values[3], 0, 'H key auto-smashes lowest tile (2 at index 3)');

  // Click #btnHammer -> enters aim mode, then click cell (0, 1) (value 32) to smash it directly!
  await page.locator('#btnHammer').click();
  assert.equal((await state(page)).hammerAim, true);
  // Board is at BX=335, BY=56, BS=610; col 1 center is ~568, row 0 center is ~142
  await page.mouse.click(568, 142);
  const afterClick = await state(page);
  assert.equal(afterClick.hammerAim, false);
  assert.equal(afterClick.hammers, 0);
  assert.equal(afterClick.values[1], 0, 'clicking target tile in Hammer Aim mode smashes that exact tile');
});

test('A failed write shows Kit.saveStatus warning until Retry stores the board, and corrupt best recovers safely', async t => {
  const page = await gamePage(t, () => {
    localStorage.setItem('sg:merge-2048:best', '5');
    localStorage.setItem('sg:merge-2048:bt', '"x"');
  });
  assert.equal((await state(page)).best[4], 0);

  await page.evaluate(() => {
    window.__game.set([2, 2, 4, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    Storage.prototype.realSetItem = Storage.prototype.setItem;
    Storage.prototype.setItem = () => { throw new Error('quota'); };
    window.__game.move(3);
  });
  const panel = page.locator('.sg-save-status');
  await page.waitForFunction(() => document.querySelector('.sg-save-status')?.getAttribute('data-state') === 'failed', null, { timeout: 5000 });
  assert.equal(await panel.isVisible(), true);

  await page.evaluate(() => { Storage.prototype.setItem = Storage.prototype.realSetItem; });
  await panel.locator('button').click();
  assert.equal(await panel.getAttribute('data-state'), 'saved');
  const saved = await state(page);
  assert.equal(saved.screen, 'play');

  // Reloading shows non-blocking #btnResumeSaved pill to resume saved board while booting fresh
  await page.reload();
  await page.waitForFunction(() => !!window.__game);
  assert.equal(await page.locator('#btnResumeSaved').isVisible(), true);
  await page.locator('#btnResumeSaved').click();
  const restored = await state(page);
  assert.deepEqual(restored.values, saved.values);
  assert.equal(restored.score, saved.score);
});

test('A paused board draws once settled, freezes at 0 paints, redraws on resize/restore/theme, and resumes effects', async t => {
  const page = await gamePage(t, manualFrames);
  const result = await page.evaluate(() => {
    let n = 0, tiles = [];
    const art = new Map(), drawTile = window.M2048.drawTile, draw = CanvasRenderingContext2D.prototype.drawImage;
    window.M2048.drawTile = function (c, theme, v) { art.set(c.canvas, v); return drawTile.apply(this, arguments); };
    CanvasRenderingContext2D.prototype.drawImage = function (image) {
      if (this.canvas.id === 'game') { n++; if (art.has(image)) tiles.push(art.get(image)); }
      return draw.apply(this, arguments);
    };
    const frames = count => { n = 0; tiles = []; runFrames(count); return n; };
    window.__game.set([2, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    window.__game.move(3);
    document.getElementById('btnPause').click();
    const first = frames(1), shown = JSON.stringify(tiles.sort());
    const board = JSON.stringify(window.__game.state().values.filter(Boolean).sort());
    const idle = frames(30), parts = window.__game.state().parts;
    dispatchEvent(new Event('resize'));
    const resized = frames(1), resizedIdle = frames(30);
    document.getElementById('game').dispatchEvent(new Event('contextrestored'));
    const restored = frames(1), restoredIdle = frames(30);
    document.getElementById('btnTheme').click();
    const themed = frames(1), themedIdle = frames(30), theme = window.__game.state().theme;
    document.getElementById('btnResume').click();
    const playing = [frames(1), frames(10)];
    return {
      first: first > 0, settled: shown === board, idle, parts,
      resized: resized > 0, resizedIdle, restored: restored > 0, restoredIdle,
      themed: themed > 0, themedIdle, theme, playing: playing.every(count => count > 0), burst: window.__game.state().parts > 0
    };
  });
  assert.deepEqual(result, {
    first: true, settled: true, idle: 0, parts: 0,
    resized: true, resizedIdle: 0, restored: true, restoredIdle: 0,
    themed: true, themedIdle: 0, theme: 'berry', playing: true, burst: true
  });
});

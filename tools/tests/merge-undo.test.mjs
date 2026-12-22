// Candy Merge Blitz (merge-2048) undo, focus management, restart confirmation, and game-over rescue tests.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChromium } from '../browser.mjs';
import { waitForGameClock } from '../page-wait.mjs';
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

async function gamePage(t) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  t.after(() => context.close());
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

async function afterScheduledResult(page, label) {
  await waitForGameClock(page, 0.55, label);
}

test('Repeated Undo clears a pending Stage Win when the winning move is undone too', async t => {
  const page = await gamePage(t);
  await page.evaluate(() => {
    window.__game.nearWin();
    window.__game.move(3); // 32 + 32 -> 64 (schedules win)
    window.__game.move(0);
    window.__game.undo();
    window.__game.undo();
  });
  await afterScheduledResult(page, 'undo clears the scheduled stage win');
  const restored = await state(page);
  assert.equal(restored.screen, 'play');
  assert.equal(restored.max, 32);
  assert.equal(restored.won, false);
  assert.equal(restored.undos, 1);
  assert.equal(restored.hist, 0);
  await page.evaluate(() => window.__game.move(3));
  await awaitScreen(page, 'win');
});

test('Pending Stage Win survives reload via #btnResumeSaved and stops repeating after Next Goal (#btnKeep)', async t => {
  const page = await gamePage(t);
  const winning = await page.evaluate(() => {
    window.__game.nearWin();
    window.__game.move(3);
    const previous = window.__game.state();
    window.__game.move(0);
    window.__game.undo();
    window.__game.pause();
    return previous;
  });
  await page.reload();
  await page.waitForFunction(() => !!window.__game);
  await page.locator('#btnResumeSaved').click();
  await awaitScreen(page, 'win');
  assert.deepEqual((await state(page)).values, winning.values);

  await page.locator('#btnKeep').click();
  await awaitScreen(page, 'play');
  assert.equal((await state(page)).goal, 128);

  await page.reload();
  await page.waitForFunction(() => !!window.__game);
  await page.locator('#btnResumeSaved').click();
  await afterScheduledResult(page, 'acknowledged Stage 1 win stays dismissed after reload');
  const acknowledged = await state(page);
  assert.equal(acknowledged.screen, 'play');
  assert.equal(acknowledged.stage, 2);
  assert.equal(acknowledged.goal, 128);
});

test('Pointer Undo returns focus to the board so the next arrow immediately merges tiles', async t => {
  const page = await gamePage(t);
  await page.evaluate(() => {
    window.__game.set([2, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    window.__game.move(3);
  });
  await page.locator('#btnUndo').click();
  assert.equal((await state(page)).score, 0);
  assert.equal(await page.evaluate(() => document.activeElement.id), 'game');
  await page.keyboard.press('ArrowLeft');
  const moved = await state(page);
  assert.equal(moved.score, 4);
  assert.equal(moved.max, 4);
  assert.equal(moved.hist, 1);
});

async function makeThreeMoves(page) {
  await page.evaluate(() => {
    window.__game.set([2, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 8, 0, 0, 0]);
    window.__game.move(3);
    window.__game.move(0);
    window.__game.move(1);
  });
}

function movingArrow(values) {
  const n = Math.sqrt(values.length);
  for (const [key, dr, dc] of [['ArrowDown', 1, 0], ['ArrowUp', -1, 0], ['ArrowLeft', 0, -1], ['ArrowRight', 0, 1]]) {
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      const v = values[r * n + c], tr = r + dr, tc = c + dc;
      if (!v || tr < 0 || tr >= n || tc < 0 || tc >= n) continue;
      const next = values[tr * n + tc];
      if (!next || next === v) return key;
    }
  }
  throw new Error(`no arrow moves this board: ${values.join()}`);
}

test('Pointer restart confirmation returns board focus, resists double-click/held-Enter, and requires second activation', async t => {
  const page = await gamePage(t);
  await makeThreeMoves(page);
  const previous = await state(page);
  await page.locator('#btnRestart').click();
  assert.deepEqual((await state(page)).values, previous.values);
  assert.equal(await page.locator('#btnRestart').evaluate(button => button.classList.contains('warn')), true);
  assert.equal(await page.evaluate(() => document.activeElement.id), 'game');
  await page.keyboard.press(movingArrow(previous.values));
  assert.notDeepEqual((await state(page)).values, previous.values);

  // Double-click only asks
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  const beforeDbl = await state(page);
  const box = await page.locator('#btnRestart').boundingBox();
  await page.mouse.dblclick(box.x + box.width / 2, box.y + box.height / 2);
  assert.deepEqual((await state(page)).values, beforeDbl.values, 'board survives double-click');
  assert.equal(await page.locator('#btnRestart.warn').count(), 1);

  // Held Enter on Undo spends one undo; held Enter on Restart only asks; separate Enter confirms!
  const hold = async id => {
    await page.locator('#' + id).focus();
    for (let i = 0; i < 5; i++) await page.keyboard.down('Enter');
    await page.keyboard.up('Enter');
  };
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await hold('btnUndo');
  const undone = await state(page);
  assert.equal(undone.undos, 2, 'held Enter spends only one undo');
  await hold('btnRestart');
  assert.deepEqual((await state(page)).values, undone.values, 'board survives held Enter');
  assert.equal(await page.locator('#btnRestart.warn').count(), 1);
  await page.keyboard.press('Enter');
  const restarted = await state(page);
  assert.deepEqual([restarted.score, restarted.hist, restarted.undos], [0, 0, 3]);
});

test('Game Over can be rescued cleanly via Undo or Candy Hammer', async t => {
  const page = await gamePage(t);
  await page.evaluate(() => {
    window.__game.set([0, 2, 0, 0, 0, 0, 4, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    window.__game.move(3);
    window.__game.forceOver();
  });
  await awaitScreen(page, 'over');
  await page.evaluate(() => window.__game.undo());
  assert.equal((await state(page)).screen, 'play');

  // Also test Candy Hammer rescue directly from Game Over!
  await page.evaluate(() => {
    window.__game.set([2, 4, 2, 4, 4, 2, 4, 2, 2, 4, 2, 4, 4, 2, 4, 2], { hammers: 1 });
    window.__game.forceOver();
  });
  await awaitScreen(page, 'over');
  assert.equal(await page.locator('#btnOverHammer').isVisible(), true);
  await page.locator('#btnOverHammer').click();
  const rescued = await state(page);
  assert.equal(rescued.screen, 'play');
  assert.equal(rescued.hammers, 0);
  assert.ok(rescued.values.includes(0), 'Candy Hammer clears a cell so board is playable again');
});

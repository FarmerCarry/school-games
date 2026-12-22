// Block World — Vertical Mine Drop & Blast browser input & gameplay loop tests in real Chromium:
// Zero-title direct boot into Shaft 1, deferred Kit.stats.round() until first move/drill,
// Keyboard + Mouse Hold-Drag drilling, Space & Right-Click & TNT pill chain blasts,
// Bottom Treasure Chest Victory Card + 1-click Upgrades + Shaft 2 progression, and Creative mode pill!
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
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

async function openMine(t) {
  const context = await browser.newContext({ viewport: { width: 1100, height: 620 } });
  const page = await context.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  t.after(async () => { await context.close(); assert.deepEqual(errors, []); });
  await page.addInitScript(() => {
    let kit;
    window.__bwStats = [];
    Object.defineProperty(window, 'Kit', {
      configurable: true,
      get: () => kit,
      set(value) {
        kit = value;
        kit.loop = (u, r) => {
          window.stepGame = (n = 1) => { for (let i = 0; i < n; i++) { u(1 / 60); if (r) r(0); } };
          return { stop() {} };
        };
        for (const fn of ['round', 'end', 'tutorial']) {
          const orig = kit.stats[fn];
          kit.stats[fn] = function (...args) {
            window.__bwStats.push([fn, ...args]);
            return orig.apply(this, args);
          };
        }
      }
    });
  });
  await page.goto(`${origin}/games/block-world/classic.html`);
  await page.waitForFunction(() => window.__game && window.stepGame);
  return page;
}

test('boots straight into live Shaft 1 (zero title gate), defers Kit.stats.round() until first input, drills & blasts TNT', async t => {
  const page = await openMine(t);
  await page.evaluate(() => stepGame(6));
  const boot = await page.evaluate(() => ({
    mode: __game.G.mode,
    stage: __game.G.stage,
    roundStarted: __game.G.roundStarted,
    rounds: window.__bwStats.filter(e => e[0] === 'round').length
  }));
  assert.deepEqual(boot, { mode: 'play', stage: 1, roundStarted: false, rounds: 0 }, 'zero-title direct boot defers Kit.stats.round() until first move/drill');
  assert.ok(await page.locator('#tntBtn').isVisible());

  // Hold ArrowDown -> starts round, drills straight down through grass/dirt into starter TNT barrel chain!
  await page.keyboard.down('ArrowDown');
  await page.evaluate(() => stepGame(150));
  await page.keyboard.up('ArrowDown');
  const afterDig = await page.evaluate(() => ({
    y: __game.player.y,
    broken: __game.G.world.blocksBroken,
    blasts: __game.G.world.blasts,
    gems: __game.G.world.gemsRun,
    rounds: window.__bwStats.filter(e => e[0] === 'round')
  }));
  assert.ok(afterDig.rounds.some(r => r[1] === 'shaft-1'), 'first drill logs Kit.stats.round("shaft-1")');
  assert.ok(afterDig.y > 5.0 && afterDig.broken >= 3, 'ArrowDown drills downward into shaft: ' + JSON.stringify(afterDig));
  assert.ok(afterDig.blasts >= 1, 'drilling into starter TNT triggers chain blast');

  // Press Space -> drops Chain-Reaction TNT and blows open cavern!
  const beforeBlasts = afterDig.blasts;
  await page.keyboard.press('Space');
  await page.evaluate(() => stepGame(60));
  assert.ok(await page.evaluate(() => __game.G.world.blasts) > beforeBlasts, 'Space drops & detonates TNT');

  // Hold Left-Click drag below miner -> mouse drilling works 1-handed!
  const beforeMouseBroken = await page.evaluate(() => __game.G.world.blocksBroken);
  const box = await page.locator('#game').boundingBox();
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.72);
  await page.mouse.down({ button: 'left' });
  await page.evaluate(() => stepGame(90));
  await page.mouse.up({ button: 'left' });
  assert.ok(await page.evaluate(() => __game.G.world.blocksBroken) > beforeMouseBroken, 'holding Left-Click drills straight toward cursor');
});

test('cracking open bottom Treasure Chest logs win, shows 1-click Upgrades, and launches Shaft 2', async t => {
  const page = await openMine(t);
  await page.keyboard.press('ArrowDown');
  await page.evaluate(() => {
    stepGame(4);
    const w = __game.G.world;
    w.gemsRun = 120;
    w.p.x = w.chest.x;
    w.p.y = w.chest.y - 0.5;
    stepGame(8);
  });
  assert.equal(await page.evaluate(() => __game.G.mode), 'result');
  assert.ok(await page.locator('#result').isVisible());
  assert.ok(await page.locator('#upgradeGrid .up-card[data-upgrade="tnt"]').isVisible());

  const winLogs = await page.evaluate(() => window.__bwStats.filter(e => e[0] === 'end' && e[1] === 'win'));
  assert.ok(winLogs.length >= 1, 'Treasure Chest win logs Kit.stats.end("win", score)');

  const beforeLv = await page.evaluate(() => __game.saveData.upgrades.tnt);
  await page.locator('#upgradeGrid .up-card[data-upgrade="tnt"]').click();
  const afterUp = await page.evaluate(() => ({
    lv: __game.saveData.upgrades.tnt,
    stored: JSON.parse(localStorage.getItem('sg:block-world:save')).upgrades.tnt
  }));
  assert.equal(afterUp.lv, beforeLv + 1, '1-click upgrade on Result Card upgrades TNT');
  assert.equal(afterUp.stored, beforeLv + 1, 'upgrade persists to localStorage');

  // 1-click Next Shaft launches Shaft 2 immediately with upgraded TNT!
  await page.locator('#againBtn').click();
  await page.evaluate(() => stepGame(2));
  assert.equal(await page.evaluate(() => __game.G.mode), 'play');
  assert.equal(await page.evaluate(() => __game.G.stage), 2);
  assert.equal(await page.evaluate(() => __game.G.world.stats.tntMax), 4, 'upgraded Mega-TNT applies immediately in Shaft 2');
});

test('non-blocking HUD mode pill toggles Creative Build Sandbox, pause/resume & mute work cleanly', async t => {
  const page = await openMine(t);
  await page.locator('#modeFree').click();
  await page.evaluate(() => stepGame(2));
  assert.equal(await page.evaluate(() => __game.G.gm), 'free');
  assert.equal(await page.evaluate(() => __game.G.world.freeMode), true);
  assert.ok(await page.locator('#sandboxBar').isVisible(), '4-block quick-build bar visible in Creative Sandbox');

  await page.keyboard.press('Digit3');
  await page.evaluate(() => stepGame(2));
  assert.equal(await page.evaluate(() => __game.G.world.selBlock), 2, 'Digit3 selects Crystal block');

  // Switch back to Shaft mode seamlessly
  await page.locator('#modeSurv').click();
  await page.evaluate(() => stepGame(2));
  assert.equal(await page.evaluate(() => __game.G.world.freeMode), false);

  // Pause via Escape & resume via #resumeBtn, plus Mute via M
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(() => __game.G.mode), 'pause');
  await page.locator('#resumeBtn').click();
  assert.equal(await page.evaluate(() => __game.G.mode), 'play');
  await page.keyboard.press('KeyM');
  assert.equal(await page.evaluate(() => Kit.audio.muted), true);
});

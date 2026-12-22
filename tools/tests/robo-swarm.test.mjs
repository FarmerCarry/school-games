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

async function openGame(t, { saved } = {}) {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    reducedMotion: 'no-preference'
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  t.after(async () => {
    await context.close();
    assert.deepEqual(errors, []);
  });

  await page.addInitScript((rawSaved) => {
    if (rawSaved !== undefined) localStorage.setItem('sg:robo-swarm:save', rawSaved);
    let kit;
    const rs = (window.rs = { stats: [], hits: 0, misses: 0, failSave: false });
    Object.defineProperty(window, 'Kit', {
      configurable: true,
      get: () => kit,
      set(value) {
        kit = value;
        kit.loop = (update, render) => {
          rs.step = (n = 1) => {
            for (let i = 0; i < n; i++) {
              update(1 / 60);
              render(0);
            }
          };
          return { stop() {} };
        };
        for (const fnName of ['round', 'end', 'tutorial']) {
          const orig = kit.stats[fnName];
          kit.stats[fnName] = function (...args) {
            rs.stats.push([fnName, ...args]);
            return orig.apply(this, args);
          };
        }
        const origHit = kit.track.hit;
        kit.track.hit = function (...args) {
          rs.hits++;
          return origHit.apply(this, args);
        };
        const origMiss = kit.track.miss;
        kit.track.miss = function (...args) {
          rs.misses++;
          return origMiss.apply(this, args);
        };
      }
    });
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key) {
      if (key === 'sg:robo-swarm:save' && rs.failSave) {
        throw new DOMException('Full storage fixture', 'QuotaExceededError');
      }
      return write.apply(this, arguments);
    };
  }, saved);

  await page.goto(`${server.origin}/games/robo-swarm/classic.html`);
  await page.waitForFunction(() => window.__game && window.rs?.step);
  await page.evaluate(() => rs.step(1));
  return page;
}

test('zero-title Wave 1 boot renders 100% Arabic HUD, 3 starter bots, and defers Kit.stats.round until first move', async (t) => {
  const page = await openGame(t);
  const boot = await page.evaluate(() => ({
    state: __game.state,
    paused: __game.paused,
    started: __game.run.started,
    bots: __game.run.enemies.length,
    hearts: __game.run.mechs[0].maxHp,
    rounds: rs.stats.filter((s) => s[0] === 'round').length
  }));
  assert.deepEqual(boot, { state: 'play', paused: false, started: false, bots: 3, hearts: 6, rounds: 0 });

  // Top-left unlock click (3, 3) stays idle & never starts a ghost round
  await page.mouse.click(3, 3);
  await page.evaluate(() => rs.step(20));
  assert.equal(await page.evaluate(() => __game.run.started), false);
  assert.equal(await page.evaluate(() => rs.stats.filter((s) => s[0] === 'round').length), 0);

  // Zero English words outside .sg-key badges
  const leakedLatin = await page.evaluate(() => {
    const clone = document.body.cloneNode(true);
    clone.querySelectorAll('.sg-key, script, style').forEach((el) => el.remove());
    return clone.textContent.match(/[A-Za-z]+/g) || [];
  });
  assert.deepEqual(leakedLatin, []);

  // Arena cycle chip switches across all 3 unlocked arenas
  await page.locator('#btnArenaCycle').click();
  assert.equal(await page.evaluate(() => __game.run.arena.id), 'magma');
  await page.locator('#btnArenaCycle').click();
  assert.equal(await page.evaluate(() => __game.run.arena.id), 'orbit');
});

test('1-hand mouse follow, Left-Click/Space Blast Shield, and ~8s 1-click upgrade cards work smoothly', async (t) => {
  const page = await openGame(t);

  // ArrowRight kicks off round & moves mech right
  const px0 = await page.evaluate(() => __game.px);
  await page.keyboard.down('ArrowRight');
  await page.evaluate(() => rs.step(14));
  await page.keyboard.up('ArrowRight');
  assert.ok((await page.evaluate(() => __game.px)) > px0 + 40);
  assert.deepEqual(
    await page.evaluate(() => rs.stats.filter((s) => s[0] === 'round').map((s) => s[1])),
    ['spark_1p']
  );

  // Mouse pointer move steers smoothly upward
  const py0 = await page.evaluate(() => __game.py);
  await page.mouse.move(640, 140);
  await page.evaluate(() => rs.step(18));
  assert.ok((await page.evaluate(() => __game.py)) < py0 - 30, 'mouse follow steers upward');

  // Left-Click triggers radial Blast Shield knockback!
  await page.mouse.click(640, 260);
  await page.evaluate(() => rs.step(2));
  assert.ok((await page.evaluate(() => __game.run.mechs[0].shieldCd)) > 0.5, 'left-click triggers Blast Shield');

  // Space also triggers Blast Shield
  await page.evaluate(() => { __game.run.mechs[0].shieldCd = 0; __game.run.mechs[0].shieldT = 0; });
  await page.keyboard.press('Space');
  await page.evaluate(() => rs.step(2));
  assert.ok((await page.evaluate(() => __game.run.mechs[0].shieldCd)) > 0.5, 'Space triggers Blast Shield');

  // Advance combat until Level 2 upgrade cards pop within ~8s
  const leveled = await page.evaluate(() => {
    for (let i = 0; i < 480; i++) {
      __game.run.mechs[0].invuln = 1;
      rs.step(1);
      if (__game.state === 'upgrade') return { t: __game.t, choices: __game.run.pendingChoices.length };
    }
    return null;
  });
  assert.ok(leveled && leveled.t <= 8.5, `upgrade card should pop within ~8s, got ${JSON.stringify(leveled)}`);
  assert.equal(leveled.choices, 3);
  assert.equal(await page.locator('#scrUpgrade').isVisible(), true);

  // 1-click picks the first upgrade card and resumes play immediately
  await page.locator('#upCards .rs-card').first().click();
  await page.evaluate(() => rs.step(2));
  assert.equal(await page.evaluate(() => __game.state), 'play');
  assert.equal(await page.evaluate(() => __game.run.upgradesPicked), 1);
});

test('defeating King Robot wins with stars & coins, and losing all hearts records lose', async (t) => {
  const page = await openGame(t);
  await page.keyboard.down('ArrowRight');
  await page.evaluate(() => rs.step(4));
  await page.keyboard.up('ArrowRight');

  await page.evaluate(() => {
    __game.run.t = 54.98;
    rs.step(3);
    const boss = __game.run.enemies.find((e) => e.kind === 5);
    window.RSEngine.damageEnemy(__game.run, boss, boss.hp + 100, 0, 0);
    rs.step(1);
  });

  const winInfo = await page.evaluate(() => ({
    state: __game.state,
    coins: __game.save.coins,
    resultHidden: document.getElementById('scrResult').hidden,
    title: document.getElementById('resTitle').textContent,
    ends: rs.stats.filter((s) => s[0] === 'end'),
    hits: rs.hits
  }));
  assert.equal(winInfo.state, 'win');
  assert.equal(winInfo.resultHidden, false);
  assert.equal(winInfo.title, 'انتصار ساحق!');
  assert.ok(winInfo.coins >= 40);
  assert.ok(winInfo.hits >= 1);
  assert.equal(winInfo.ends[0][1], 'win');

  // Play again, kick off round, and lose all hearts -> 'over' + 'lose'
  await page.locator('#btnAgain').click();
  await page.keyboard.down('ArrowRight');
  await page.evaluate(() => rs.step(4));
  await page.keyboard.up('ArrowRight');
  await page.evaluate(() => {
    const m = __game.run.mechs[0];
    while (m.alive) {
      m.invuln = 0; m.shieldT = 0;
      window.RSEngine.hurtMech(__game.run, m);
    }
    rs.step(1);
  });
  const loseInfo = await page.evaluate(() => ({
    state: __game.state,
    misses: rs.misses,
    ends: rs.stats.filter((s) => s[0] === 'end')
  }));
  assert.equal(loseInfo.state, 'over');
  assert.ok(loseInfo.misses >= 3);
  assert.equal(loseInfo.ends[1][1], 'lose');
});

test('1-click HUD 2P Co-op toggle supports independent WASD vs Arrows controls and 1.5s partner revive', async (t) => {
  const page = await openGame(t);
  await page.locator('#btn2pToggle').click();
  assert.equal(await page.evaluate(() => __game.run.players), 2);

  const startPos = await page.evaluate(() => ({
    p1x: __game.run.mechs[0].x,
    p2x: __game.run.mechs[1].x
  }));

  await page.keyboard.down('KeyA');
  await page.keyboard.down('ArrowRight');
  await page.evaluate(() => rs.step(14));
  await page.keyboard.up('KeyA');
  await page.keyboard.up('ArrowRight');

  const moved = await page.evaluate(() => ({
    p1x: __game.run.mechs[0].x,
    p2x: __game.run.mechs[1].x,
    rounds: rs.stats.filter((s) => s[0] === 'round').map((s) => s[1])
  }));
  assert.ok(moved.p1x < startPos.p1x - 30);
  assert.ok(moved.p2x > startPos.p2x + 30);
  assert.deepEqual(moved.rounds, ['spark_2p']);

  const revived = await page.evaluate(() => {
    const [p1, p2] = __game.run.mechs;
    __game.run.enemies.length = 0;
    while (p2.alive) { p2.invuln = 0; window.RSEngine.hurtMech(__game.run, p2); }
    const stillPlaying = __game.state === 'play' && !p2.alive;
    p1.x = p2.x + 15; p1.y = p2.y;
    for (let i = 0; i < 100; i++) {
      __game.run.enemies.length = 0;
      rs.step(1);
      if (p2.alive) break;
    }
    return { stillPlaying, p2Alive: p2.alive, revives: __game.run.revives };
  });
  assert.deepEqual(revived, { stillPlaying: true, p2Alive: true, revives: 1 });
});

test('Mech Garage unlocks & equips skins, retries failed saves, and handles damaged save data', async (t) => {
  const page = await openGame(t, { saved: JSON.stringify({ coins: 120, equipped: 0, skins: [1, 0, 0, 0, 0] }) });
  await page.locator('#btnGarageHud').click();
  assert.equal(await page.locator('#scrGarage').isVisible(), true);

  await page.locator('#skinList .rs-skin').nth(1).locator('button').click();
  const afterBuy = await page.evaluate(() => ({
    coins: __game.save.coins,
    equipped: __game.save.equipped,
    skins: __game.save.skins,
    stored: JSON.parse(localStorage.getItem('sg:robo-swarm:save'))
  }));
  assert.equal(afterBuy.coins, 70);
  assert.equal(afterBuy.equipped, 1);
  assert.equal(afterBuy.skins[1], 1);
  await page.locator('#btnGarageBack').click();
  assert.equal(await page.evaluate(() => __game.state), 'play');

  // Start round and simulate storage failure on end -> retry recovers save
  await page.keyboard.down('ArrowRight');
  await page.evaluate(() => rs.step(4));
  await page.keyboard.up('ArrowRight');
  await page.evaluate(() => {
    localStorage.removeItem('sg:robo-swarm:save');
    rs.failSave = true;
    const m = __game.run.mechs[0];
    while (m.alive) { m.invuln = 0; window.RSEngine.hurtMech(__game.run, m); }
    rs.step(1);
  });
  const status = page.locator('.sg-save-status');
  assert.equal(await status.getAttribute('data-state'), 'failed');
  await page.evaluate(() => { rs.failSave = false; });
  await status.locator('button').click();
  assert.equal(await status.getAttribute('data-state'), 'saved');
  assert.ok(await page.evaluate(() => JSON.parse(localStorage.getItem('sg:robo-swarm:save')).coins > 70));

  // Damaged save boots straight into live Wave 1 cleanly
  const damagedPage = await openGame(t, { saved: '{"coins":"bad","equipped":99,"skins":"invalid"}' });
  assert.equal(await damagedPage.evaluate(() => __game.state), 'play');
});

test('pause freezes time completely, restart resets cleanly, and sprite baking stays cached', async (t) => {
  const page = await openGame(t);
  await page.keyboard.down('ArrowRight');
  await page.evaluate(() => rs.step(20));
  await page.keyboard.up('ArrowRight');
  const tBeforePause = await page.evaluate(() => __game.t);
  assert.ok(tBeforePause > 0.25);

  await page.keyboard.press('KeyP');
  await page.evaluate(() => rs.step(1));
  assert.equal(await page.evaluate(() => __game.state), 'pause');
  await page.evaluate(() => rs.step(40));
  assert.equal(await page.evaluate(() => __game.t), tBeforePause, 'simulation freezes when paused');

  await page.locator('#btnResume').click();
  await page.evaluate(() => rs.step(10));
  assert.ok((await page.evaluate(() => __game.t)) > tBeforePause);

  await page.locator('#btnPause').click();
  await page.locator('#btnRestart').click();
  await page.evaluate(() => rs.step(2));
  assert.equal(await page.evaluate(() => __game.state), 'play');
  assert.equal(await page.evaluate(() => __game.t), 0);

  // Sprite cache creates 0 new offscreen canvases during steady gameplay
  const canvasAllocs = await page.evaluate(() => {
    __game.run.started = true;
    for (let k = 0; k < 5; k++) window.RSEngine.spawnEnemy(__game.run, k, 500 + k * 40, 400);
    __game.run.mechs[0].lv[4] = 1;
    rs.step(25);
    let created = 0;
    const orig = Document.prototype.createElement;
    Document.prototype.createElement = function (tag) {
      if (String(tag).toLowerCase() === 'canvas') created++;
      return orig.apply(this, arguments);
    };
    try {
      rs.step(60);
    } finally {
      Document.prototype.createElement = orig;
    }
    return created;
  });
  assert.equal(canvasAllocs, 0, `expected 0 offscreen canvas allocations in steady play, got ${canvasAllocs}`);
});

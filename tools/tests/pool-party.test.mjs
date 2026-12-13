import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChromium } from '../browser.mjs';
import { startTestServer } from '../test-server.mjs';
import { clickControl } from '../ui-input.mjs';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const root = process.env.SG_ROOT ? path.resolve(repo, process.env.SG_ROOT) : repo;
let browser, server, origin;

before(async () => {
  server = await startTestServer(root);
  origin = server.origin;
  browser = await launchChromium();
});
after(async () => {
  await browser?.close();
  await server?.close();
});

// 1280x720 makes page pixels equal the game's logical pixels. The loop is stepped
// by hand so pointer events can land between two updates, as they do in Chrome.
// stepGame only updates; play(n) also draws, and `paints` counts drawn frames.
async function game(t, saved = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' });
  const page = await context.newPage(), errors = [];
  page.on('pageerror', error => errors.push(error.message));
  t.after(async () => { await context.close(); assert.deepEqual(errors, []); });
  await page.addInitScript(saved => {
    for (const [key, value] of Object.entries(saved)) {
      const name = 'sg:pool-party:' + key;
      if (localStorage.getItem(name) === null) localStorage.setItem(name, JSON.stringify(value));
    }
    let kit;
    window.paints = 0;
    window.restorable = [];
    Object.defineProperty(window, 'Kit', { configurable: true, get: () => kit, set(value) {
      kit = value;
      kit.loop = (update, render) => {
        window.stepGame = (n = 1) => { for (let i = 0; i < n; i++) update(1 / 60); };
        window.play = (n = 1) => { for (let i = 0; i < n; i++) { update(1 / 60); render(0); } };
        return { stop() {} };
      };
    } });
    const fill = CanvasRenderingContext2D.prototype.fillRect;
    CanvasRenderingContext2D.prototype.fillRect = function (x, y, w, h) {
      if (this.canvas.id === 'game' && this.fillStyle === '#130c33' && x === 0 && y === 0 && w === 1280 && h === 720) window.paints++;
      return fill.apply(this, arguments);
    };
    const listen = HTMLCanvasElement.prototype.addEventListener;
    HTMLCanvasElement.prototype.addEventListener = function (type) {
      if (type === 'contextrestored') window.restorable.push(this);
      return listen.apply(this, arguments);
    };
  }, saved);
  await page.goto(`${origin}/games/pool-party/`);
  await page.waitForFunction(() => window.__game && window.stepGame);
  return page;
}

async function startCpuMatch(page) {
  await page.keyboard.press('Enter');
  await page.evaluate(() => stepGame(2));
  assert.equal(await page.evaluate(() => __game.screen), 'game');
}

test('a pull that arrives in the same frame as the press keeps the aim the guide showed', async t => {
  const page = await game(t);
  await page.evaluate(() => { __game.trick(0); stepGame(2); });
  const [, cx, cy] = await page.evaluate(() => __game.balls().find(b => b[0] === 0));
  const preset = await page.evaluate(() => __game.aim);
  const hover = { x: cx + Math.cos(preset) * 200, y: cy + Math.sin(preset) * 200 };
  await page.mouse.move(hover.x, hover.y);
  await page.evaluate(() => stepGame(1));
  const shown = await page.evaluate(() => __game.aim);

  await page.mouse.down();
  await page.mouse.move(hover.x - 60, hover.y + 45);
  await page.evaluate(() => stepGame(1));
  assert.equal(await page.evaluate(() => __game.aim), shown, 'the first pull must not re-aim the shot');
  assert.ok(Math.abs(await page.evaluate(() => __game.power) - 0.3) < 1e-6, 'power is measured from the press point');

  await page.mouse.move(hover.x - 120, hover.y + 90);
  await page.mouse.up();
  await page.evaluate(() => stepGame(1));
  assert.deepEqual(await page.evaluate(() => [__game.phase, __game.aim]), ['strike', shown]);
});

test('pressing on the cue ball in hand and dragging at once moves the ball', async t => {
  const page = await game(t);
  await startCpuMatch(page);
  assert.equal(await page.evaluate(() => __game.inHand), true);
  const [, cx, cy] = await page.evaluate(() => __game.balls().find(b => b[0] === 0));
  await page.mouse.move(cx, cy);
  await page.evaluate(() => stepGame(1));
  await page.mouse.down();
  await page.mouse.move(cx - 40, cy + 30);
  await page.evaluate(() => stepGame(1));
  await page.mouse.up();
  await page.evaluate(() => stepGame(1));
  assert.deepEqual(await page.evaluate(() => __game.balls().find(b => b[0] === 0)), [0, cx - 40, cy + 30]);
  assert.deepEqual(await page.evaluate(() => [__game.phase, __game.inHand, __game.power]), ['aim', true, 0]);
});

test('the hard CPU still plans and shoots when updates run without drawn frames', async t => {
  const page = await game(t);
  for (const key of ['ArrowLeft', 'ArrowLeft']) { await page.keyboard.press(key); await page.evaluate(() => stepGame(1)); }
  assert.equal(await page.evaluate(() => __game.save.opp), 'hard');
  await startCpuMatch(page);
  await page.evaluate(() => __game.shoot(0.05));
  const updates = await page.evaluate(() => {
    for (let i = 1; i <= 3600; i++) {
      stepGame(1);
      if (__game.turn === 1 && (__game.phase === 'strike' || __game.phase === 'rolling')) return i;
    }
    return -1;
  });
  assert.ok(updates > 0, 'the CPU took its shot');
});

function blockWrites(page, pattern) {
  return page.evaluate(source => {
    const blocked = new RegExp(source);
    window.restoreStorage = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (blocked.test(key)) throw new DOMException('Storage is full', 'QuotaExceededError');
      return window.restoreStorage.call(this, key, value);
    };
  }, pattern);
}
const stored = (page, key) => page.evaluate(k => JSON.parse(localStorage.getItem('sg:pool-party:' + k)), key);

test('a failed match save warns, keeps earlier progress and saves on retry', async t => {
  const page = await game(t);
  await startCpuMatch(page);
  await blockWrites(page, '^sg:pool-party:');
  await page.evaluate(() => __game.win(0));
  const status = page.locator('.sg-save-status');
  assert.equal(await status.getAttribute('data-state'), 'failed');
  assert.equal(await status.isVisible(), true);
  assert.equal(await stored(page, 'coins'), null, 'nothing was written');
  const earned = await page.evaluate(() => __game.save);
  assert.equal(earned.coins, 140);

  await status.locator('button').click();
  assert.equal(await status.getAttribute('data-state'), 'failed', 'a retry that also fails keeps the warning');
  await page.evaluate(() => { Storage.prototype.setItem = window.restoreStorage; });
  await status.locator('button').click();
  assert.equal(await status.getAttribute('data-state'), 'saved');
  await page.reload();
  await page.waitForFunction(() => window.__game);
  assert.deepEqual(await page.evaluate(() => __game.save), earned);
});

test('a purchase whose item cannot be saved does not store the lower coin total', async t => {
  const page = await game(t);
  await page.evaluate(() => __game.coins(100));
  await clickControl(page, '#btnShop');
  await blockWrites(page, '^sg:pool-party:owned$');
  const candy = page.locator('#shopCues .item').nth(1);
  await candy.click();
  assert.equal(await page.evaluate(() => __game.save.coins), 40, 'the purchase still works for this session');
  assert.equal(await page.locator('.sg-save-status').getAttribute('data-state'), 'failed');
  assert.equal(await stored(page, 'coins'), 100);
  assert.deepEqual(await stored(page, 'owned'), { cues: ['classic'], felts: ['green'] });

  await page.evaluate(() => { Storage.prototype.setItem = window.restoreStorage; });
  await page.locator('.sg-save-status button').click();
  assert.equal(await stored(page, 'coins'), 40);
  assert.deepEqual((await stored(page, 'owned')).cues, ['classic', 'candy']);
});

test('a save that fails at the coins keeps the first-win bonus for a later win', async t => {
  const page = await game(t);
  await startCpuMatch(page);
  await blockWrites(page, '^sg:pool-party:coins$');
  await page.evaluate(() => __game.win(0));
  assert.equal(await page.locator('.sg-save-status').getAttribute('data-state'), 'failed');
  assert.equal(await stored(page, 'coins'), null);
  assert.equal(await stored(page, 'wins'), null, 'the win that gates the bonus is not stored without its coins');

  await page.reload();
  await page.waitForFunction(() => window.__game && window.stepGame);
  await startCpuMatch(page);
  await page.evaluate(() => __game.win(0));
  assert.equal(await stored(page, 'coins'), 140, 'the next first win pays the reward and the bonus');
  assert.deepEqual(await stored(page, 'wins'), { easy: 1, medium: 0, hard: 0 });
});

test('a double-click on Menu shows the title instead of starting the match under it', async t => {
  const page = await game(t);
  const doubleClick = async selector => {
    const button = page.locator(selector);
    await button.waitFor({ state: 'visible', timeout: 5000 });
    assert.equal(await button.isEnabled(), true, `${selector} must be enabled`);
    // The over and pause panels scale in from their center, so القائمة moves until
    // that entrance ends. A double-click sampled then misses and the match stays up.
    assert.equal(await page.evaluate(sel => {
      const button = document.querySelector(sel);
      const panel = button.closest('.panel');
      for (const node of [panel, button]) {
        if (!node) continue;
        for (const animation of node.getAnimations({ subtree: true })) {
          if (animation.effect.getComputedTiming().endTime !== Infinity) animation.finish();
        }
      }
      const box = button.getBoundingClientRect();
      const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
      return box.width > 0 && box.height > 0 && (hit === button || button.contains(hit));
    }, selector), true, `${selector} can take the click`);
    const box = await button.boundingBox();
    await page.mouse.dblclick(box.x + box.width / 2, box.y + box.height / 2);
  };
  await startCpuMatch(page);
  await page.evaluate(() => { __game.win(0); stepGame(90); });
  assert.equal(await page.evaluate(() => __game.screen), 'over');
  await doubleClick('#oMenu');
  assert.deepEqual(await page.evaluate(() => [__game.screen, __game.kind]), ['title', 'demo'], 'from the match-over screen');
  await startCpuMatch(page);
  await page.keyboard.press('Escape');
  await page.evaluate(() => stepGame(1));
  await doubleClick('#pMenu');
  assert.deepEqual(await page.evaluate(() => [__game.screen, __game.kind]), ['title', 'demo'], 'from the pause menu');
  await clickControl(page, '#btnPlay');
  assert.deepEqual(await page.evaluate(() => [__game.screen, __game.kind]), ['game', 'cpu'], 'a single click still plays');
});

test('picking an opponent writes only that setting until a save has failed', async t => {
  const page = await game(t);
  await page.evaluate(() => {
    window.writes = [];
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key) { writes.push(key.replace('sg:pool-party:', '')); return write.apply(this, arguments); };
  });
  await page.keyboard.press('ArrowLeft');
  await page.evaluate(() => stepGame(1));
  assert.deepEqual(await page.evaluate(() => writes.splice(0)), ['opp'], 'an older tab cannot overwrite coins by picking an opponent');

  await blockWrites(page, '^sg:pool-party:');
  await page.keyboard.press('ArrowLeft');
  await page.evaluate(() => stepGame(1));
  const status = page.locator('.sg-save-status');
  assert.equal(await status.getAttribute('data-state'), 'failed');
  assert.ok((await status.boundingBox()).y < 40, 'on the title the warning sits at the top, clear of the how-to-play row');
  await page.evaluate(() => { Storage.prototype.setItem = window.restoreStorage; writes.length = 0; });
  await page.keyboard.press('ArrowLeft');
  await page.evaluate(() => stepGame(1));
  assert.equal(await status.getAttribute('data-state'), 'saved');
  const written = await page.evaluate(() => writes);
  assert.deepEqual(written.slice(0, 4), ['owned', 'cue', 'felt', 'coins'], 'after a failure the whole save is written, items first');
  assert.ok(written.includes('opp') && written.includes('wins'));
});

test('a paused game draws once, then only after a resize or a canvas restore', async t => {
  const page = await game(t);
  await startCpuMatch(page);
  await page.evaluate(() => play(10));
  await page.keyboard.press('KeyP');
  const paused = await page.evaluate(() => {
    paints = 0; play(30);
    return { screen: __game.screen, paints };
  });
  assert.deepEqual(paused, { screen: 'pause', paints: 1 });

  await page.setViewportSize({ width: 1000, height: 600 });
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(resolve)));
  assert.equal(await page.evaluate(() => { paints = 0; play(20); return paints; }), 1, 'resize redraws once');

  const restored = await page.evaluate(() => {
    const canvas = document.getElementById('game'), ctx = canvas.getContext('2d');
    canvas.width = canvas.width; // a restored 2D context has lost its pixels and drawing state
    canvas.dispatchEvent(new Event('contextrestored'));
    paints = 0; play(20);
    const main = { paints, scale: ctx.getTransform().a };
    // the cached table layer is an offscreen canvas with its own restore event
    let tables = 0;
    const renderTable = PoolArt.renderTable;
    PoolArt.renderTable = function () { tables++; return renderTable.apply(this, arguments); };
    restorable.filter(c => c !== canvas).forEach(c => c.dispatchEvent(new Event('contextrestored')));
    paints = 0; play(20);
    return { main, table: { paints, tables } };
  });
  assert.deepEqual(restored, { main: { paints: 1, scale: 1000 / 1280 }, table: { paints: 1, tables: 1 } });

  await page.keyboard.press('KeyP');
  assert.deepEqual(await page.evaluate(() => { paints = 0; play(10); return [__game.screen, paints]; }), ['game', 10]);
});

// Use the actual spin control, mouse aim and power-bar drag. Only the game clock
// is stepped; no debug shot, forced win, aim setter or direct state edit is used.
async function positionShot(page, { target, power, spin }) {
  await page.mouse.move(1204, 330 - spin * 52 * .78);
  await page.mouse.down();
  await page.evaluate(() => stepGame(1));
  await page.mouse.up();
  await page.evaluate(() => stepGame(1));
  await page.mouse.move(target[0], target[1]);
  await page.evaluate(() => stepGame(1));
  await page.mouse.move(84, 245);
  await page.mouse.down();
  await page.evaluate(() => stepGame(1));
  await page.mouse.move(84, 245 + power * 350 * .8);
  await page.evaluate(() => stepGame(1));
  assert.ok(Math.abs(await page.evaluate(() => __game.power) - power) < .005);
  await page.mouse.up();
  await page.evaluate(() => stepGame(1));
  assert.equal(await page.evaluate(() => __game.phase), 'strike');
  return page.evaluate(() => {
    for (let i = 0; i < 1200; i++) {
      stepGame(1);
      if (__game.phase === 'won' || __game.phase === 'fail') { play(1); return __game.phase; }
    }
    return __game.phase;
  });
}

test('both position puzzles are solvable through normal controls and save append-only progress once', async t => {
  const oldStars = Array(10).fill(3);
  const page = await game(t, { stars: oldStars, coins: 450 });
  await clickControl(page, '#btnTrick');
  const cards = page.locator('#lvgrid .lvl');
  assert.equal(await cards.count(), 12);
  assert.equal(await page.locator('#lvStars').textContent(), '30/36');
  assert.equal(await cards.nth(10).getAttribute('class'), 'lvl');
  assert.match(await cards.nth(11).getAttribute('class'), /locked/);
  await cards.nth(10).click();
  await page.evaluate(() => stepGame(2));
  assert.equal(await positionShot(page, { target: [900, 450], power: .43, spin: -.95 }), 'won');
  await page.evaluate(() => play(100));
  assert.equal(await page.evaluate(() => __game.screen), 'done');
  assert.match(await page.locator('#dBadges').textContent(), /أوقفت البيضاء داخل الدائرة/);
  assert.deepEqual(await page.evaluate(() => __game.save.stars), [...oldStars, 3]);
  assert.equal(await stored(page, 'coins'), 495);
  await clickControl(page, '#dNext');
  await page.evaluate(() => stepGame(2));
  assert.equal(await page.evaluate(() => __game.level), 11);
  assert.equal(await positionShot(page, { target: [380, 450], power: .4, spin: .7 }), 'won');
  await page.evaluate(() => play(100));
  assert.deepEqual(await page.evaluate(() => __game.save.stars), [...oldStars, 3, 3]);
  assert.equal(await stored(page, 'coins'), 540);
  assert.equal(await page.locator('#dNext').isVisible(), false, 'the final puzzle has no nonexistent next level');
  await clickControl(page, '#dRetry');
  await page.evaluate(() => stepGame(2));
  assert.equal(await positionShot(page, { target: [380, 450], power: .4, spin: .7 }), 'won');
  assert.equal(await stored(page, 'coins'), 540, 'replaying earned stars must not mint more coins');
  await page.reload();
  await page.waitForFunction(() => window.__game);
  assert.deepEqual(await page.evaluate(() => __game.save.stars), [...oldStars, 3, 3]);
  assert.equal(await page.evaluate(() => __game.save.coins), 540);
});

test('potting without position explains the miss and leaves progress locked', async t => {
  const page = await game(t, { stars: Array(10).fill(3), coins: 450 });
  await clickControl(page, '#btnTrick');
  await page.locator('#lvgrid .lvl').nth(10).click();
  await page.evaluate(() => stepGame(2));
  assert.equal(await positionShot(page, { target: [900, 450], power: .43, spin: 0 }), 'fail');
  const drawn = await page.evaluate(() => {
    const texts = [], ctx = document.getElementById('game').getContext('2d'), original = ctx.fillText;
    ctx.fillText = function (text, ...args) { texts.push(text); return original.call(this, text, ...args); };
    try { play(1); } finally { ctx.fillText = original; }
    return texts.join('\n');
  });
  assert.match(drawn, /دخلت الكرة! لكن مركز البيضاء خارج الدائرة/);
  assert.equal(await page.evaluate(() => __game.balls().some(b => b[0] === 1)), false, 'the object ball was potted');
  assert.deepEqual(await page.evaluate(() => __game.save.stars), Array(10).fill(3));
  assert.equal(await stored(page, 'coins'), 450);
});

test('an old thirty-star save retains galaxy felt selection after new puzzles are added', async t => {
  const page = await game(t, { stars: Array(10).fill(3), coins: 450 });
  await clickControl(page, '#btnShop');
  const galaxy = page.locator('#shopFelts .item').last();
  assert.equal(await galaxy.locator('.pr').textContent(), 'استخدم');
  await galaxy.click();
  assert.equal(await page.evaluate(() => __game.save.felt), 'galaxy');
  assert.equal(await stored(page, 'felt'), 'galaxy');
  assert.equal(await stored(page, 'coins'), 450);
  await page.reload();
  await page.waitForFunction(() => window.__game);
  assert.equal(await page.evaluate(() => __game.save.felt), 'galaxy');
  await clickControl(page, '#btnShop');
  assert.equal(await page.locator('#shopFelts .item').last().locator('.pr').textContent(), 'مُختار ✓');
});

test('an 8 potted on the break is respotted clear of a cue ball resting on the foot spot', async t => {
  const page = await game(t);
  await startCpuMatch(page);
  const gap = await page.evaluate(() => {
    const P = PoolPhysics, shoot = P.shoot;
    let st = null;
    // the break pots the 8 and leaves the cue ball on the foot spot, the rest along the bottom cushion
    P.shoot = function (state) {
      shoot.apply(this, arguments);
      P.shoot = shoot; st = state;
      state.balls.forEach((b, i) => {
        b.vx = b.vy = b.wx = b.wy = 0;
        if (b.n === 0) { b.x = P.FOOT_X; b.y = P.CY; } else if (b.n === 8) b.on = false;
        else { b.x = P.TX0 + 80 + i * 30; b.y = P.TY1 - 40; }
      });
      state.shot.first = 1;
      state.shot.pots.push({ n: 8, pocket: 0, cush: 0 });
    };
    __game.shoot(0.5);
    for (let i = 0; i < 30 && (!st || __game.phase === 'strike' || __game.phase === 'rolling'); i++) stepGame(1);
    const cue = P.ball(st, 0), eight = P.ball(st, 8);
    return { phase: __game.phase, on: eight.on, cueOnSpot: cue.x === P.FOOT_X && cue.y === P.CY, gap: Math.hypot(eight.x - cue.x, eight.y - cue.y) };
  });
  assert.deepEqual([gap.phase, gap.on, gap.cueOnSpot], ['cpu', true, true], 'the shot ended and the 8 is back on the table');
  assert.ok(gap.gap >= 2 * 12, `the 8 must not overlap the cue ball: ${gap.gap.toFixed(1)} px apart`);
});

test('quick 3-ball recess rack is default (with #btnRack toggle to full 8-ball), vs-hard AI is softened, and short click shows pull-back cue', async t => {
  const page = await game(t);
  await startCpuMatch(page);
  const easy = await page.evaluate(() => ({
    ai: { noise: PoolAI.LEVELS.easy.noise, mistake: PoolAI.LEVELS.easy.mistake, simTop: PoolAI.LEVELS.easy.simTop },
    mediumNoise: PoolAI.LEVELS.medium.noise,
    hard: { noise: PoolAI.LEVELS.hard.noise, mistake: PoolAI.LEVELS.hard.mistake },
    balls: __game.balls().map(b => b[0]).sort((a, b) => a - b)
  }));
  assert.deepEqual(easy.ai, { noise: 0.11, mistake: 0.55, simTop: 1 });
  assert.ok(easy.hard.mistake >= 0.14 && easy.hard.mistake <= 0.25, `vs-hard mistake softened (got ${easy.hard.mistake})`);
  assert.ok(easy.hard.noise >= 0.008 && easy.hard.noise < easy.mediumNoise, `vs-hard noise widened cleanly (got ${easy.hard.noise})`);
  assert.deepEqual(easy.balls, [0, 1, 2, 3, 8, 9, 10, 11], 'default quick recess rack deals 3 balls per side + 8-ball + cue');

  // Short (<7.5px) click on the table shows the pull-back visual cue instead of silently aborting
  await page.evaluate(() => stepGame(2));
  await page.mouse.move(640, 360);
  await page.mouse.down();
  await page.evaluate(() => stepGame(1));
  await page.mouse.up();
  const drawn = await page.evaluate(() => {
    const texts = [], ctx = document.getElementById('game').getContext('2d'), original = ctx.fillText;
    ctx.fillText = function (text, ...args) { texts.push(text); return original.call(this, text, ...args); };
    try { play(2); } finally { ctx.fillText = original; }
    return texts.join('\n');
  });
  assert.match(drawn, /اسحب للخلف ثم اترك/);

  // Medium CPU uses 3-ball quick recess rack by default, and #btnRack toggles to full 15-ball (16 total) 8-ball rack
  await clickControl(page, '#pauseBtn');
  await clickControl(page, '#pMenu');
  await page.locator('#opps .opp').nth(1).click();
  await clickControl(page, '#btnPlay');
  await page.evaluate(() => stepGame(2));
  assert.equal(await page.evaluate(() => __game.balls().length), 8, 'medium uses 3-ball quick rack by default');

  await clickControl(page, '#pauseBtn');
  await clickControl(page, '#pMenu');
  await clickControl(page, '#btnRack');
  assert.equal(await stored(page, 'rack'), 'full', '#btnRack toggles and persists full 8-ball mode');
  await clickControl(page, '#btnPlay');
  await page.evaluate(() => stepGame(2));
  assert.equal(await page.evaluate(() => __game.balls().length), 16, 'full 8-ball toggle deals all 15 object balls + cue');
});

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

async function blob(t, viewport = { width: 960, height: 540 }, seed = 0) {
  const context = await browser.newContext({ viewport, serviceWorkers: 'block' });
  const page = await context.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  t.after(async () => { await context.close(); assert.deepEqual(errors, []); });
  await page.addInitScript(seed => {
    if (seed) Math.random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
    let kit, update, render;
    const runtime = window.runtime = { paints: 0, failSave: false, canvases: [], rounds: [], ends: [] };
    runtime.step = count => { for (let i = 0; i < count; i++) { update(1 / 60); render(0); } };
    runtime.render = () => render(0);
    const create = Document.prototype.createElement;
    Document.prototype.createElement = function (name) {
      const el = create.apply(this, arguments);
      if (String(name).toLowerCase() === 'canvas') runtime.canvases.push(el);
      return el;
    };
    Object.defineProperty(window, 'Kit', { configurable: true, get: () => kit, set(value) {
      kit = value;
      kit.loop = (u, r) => { update = u; render = r; return { stop() {} }; };
      const origRound = kit.stats.round, origEnd = kit.stats.end;
      kit.stats.round = id => { runtime.rounds.push(id); return origRound(id); };
      kit.stats.end = (res, sc) => { runtime.ends.push([res, sc]); return origEnd(res, sc); };
    } });
    const fill = CanvasRenderingContext2D.prototype.fillRect;
    CanvasRenderingContext2D.prototype.fillRect = function (x, y, w, h) {
      if (this.canvas.id === 'c' && x === 0 && y === 0 && w === 1280 && h === 720) runtime.paints++;
      return fill.apply(this, arguments);
    };
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key) {
      if (runtime.failSave && key.startsWith('sg:blob-battle:')) throw new DOMException('Full storage fixture', 'QuotaExceededError');
      return write.apply(this, arguments);
    };
  }, seed);
  await page.goto(`${server.origin}/games/blob-battle/classic.html`);
  await page.waitForFunction(() => window.__game);
  await page.evaluate(async () => { await document.fonts.ready; await new Promise(resolve => setTimeout(resolve, 0)); });
  return page;
}

const paintsOver = (page, frames) => page.evaluate(n => { runtime.paints = 0; runtime.step(n); return runtime.paints; }, frames);

test('Blob Battle boots into live sandbox with deferred Kit.stats.round and auto-starts on first input', async t => {
  const page = await blob(t, { width: 1280, height: 720 }, 20261212);
  const boot = await page.evaluate(() => ({
    info: __game.info(),
    rounds: runtime.rounds.slice(),
    sandboxVisible: !document.getElementById('sandboxBar').hidden
  }));
  assert.equal(boot.info.state, 'play', 'boots directly into live play sandbox');
  assert.equal(boot.info.roundActive, false, 'round waits for first real player action');
  assert.deepEqual(boot.rounds, [], 'no ghost Kit.stats.round on idle boot');
  assert.equal(boot.sandboxVisible, true, 'non-blocking quick-start bar visible');

  // Pressing ArrowRight auto-starts the 60s match & moves slime right!
  const afterKey = await page.evaluate(() => {
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowRight' }));
    runtime.step(20);
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'ArrowRight' }));
    return {
      info: __game.info(),
      rounds: runtime.rounds.slice(),
      sandboxHidden: document.getElementById('sandboxBar').hidden
    };
  });
  assert.equal(afterKey.info.roundActive, true);
  assert.deepEqual(afterKey.rounds, ['arena1'], 'deferred Kit.stats.round fires once on first input');
  assert.equal(afterKey.sandboxHidden, true);
  assert.ok(afterKey.info.player.x > boot.info.player.x + 40, 'ArrowRight steers slime right');
});

test('Blob Battle Left-Click and Space trigger Dash-Bite, forgiving bumper shield works, and Crown Victory logs win', async t => {
  const page = await blob(t, { width: 1280, height: 720 }, 20261128);
  const res = await page.evaluate(() => {
    document.getElementById('btnPlay').click();
    runtime.step(2);
    // Left-Click on canvas triggers Dash-Bite!
    const cv = document.getElementById('c');
    cv.dispatchEvent(new PointerEvent('pointerdown', { clientX: 800, clientY: 360, button: 0, bubbles: true }));
    runtime.step(2);
    const afterClick = __game.info();

    // Wait out cooldown and trigger Space Dash-Bite
    runtime.step(60);
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }));
    runtime.step(2);
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' }));
    const afterSpace = __game.info();

    // Forgiving bumper knockback: giant bot overlaps player -> loses 25% mass & gains ~2s invuln (stays alive!)
    // Isolate from unrelated pellets/stars/bots, prior dash velocity, or hitstop so the bump math is deterministic.
    const eng = __game.engine();
    Kit.hitstop.reset();
    __game.setMass(100);
    eng.player.x = 800; eng.player.y = 800;
    eng.player.vx = 0; eng.player.vy = 0; eng.player.bx = 0; eng.player.by = 0;
    eng.player.dashT = 0; eng.player.invuln = 0;
    eng.blobs.length = 0; eng.rainbow = null;
    for (const pel of eng.pellets) {
      if (Math.hypot(pel.x - 800, pel.y - 800) < 300) { pel.x = 120; pel.y = 120; }
    }
    const bot = eng.slimes.find(s => s.isBot && s.alive);
    for (const s of eng.slimes) {
      if (s.isBot && s !== bot) { s.x = 120; s.y = 120; s.vx = 0; s.vy = 0; s.bx = 0; s.by = 0; }
    }
    bot.m = 250; bot.r = BB_ENGINE.radius(250);
    bot.vx = 0; bot.vy = 0; bot.bx = 0; bot.by = 0;
    bot.x = eng.player.x + 12; bot.y = eng.player.y;
    runtime.step(2);
    const afterBump = __game.info();

    // Early Crown Victory at goal mass while rank #1
    __game.setMass(500);
    runtime.step(2);
    const afterCrown = {
      info: __game.info(),
      overVisible: !document.getElementById('scrOver').hidden,
      ends: runtime.ends.slice()
    };
    return { afterClick, afterSpace, afterBump, afterCrown };
  });

  assert.ok(res.afterClick.dashT > 0 && res.afterClick.dashCd > 0, 'Left-Click triggers forward Dash-Bite');
  assert.ok(res.afterSpace.dashT > 0, 'Space triggers forward Dash-Bite');
  assert.equal(res.afterBump.alive, true, 'bigger slime bump never instant-kills player');
  assert.ok(res.afterBump.mass < 100 && res.afterBump.mass >= 70, 'pops ~25% mass');
  assert.ok(res.afterBump.invuln >= 1.7, 'grants 2s sparkly invulnerability');
  assert.equal(res.afterCrown.info.state, 'over');
  assert.equal(res.afterCrown.info.won, true);
  assert.equal(res.afterCrown.overVisible, true);
  assert.equal(res.afterCrown.ends[0][0], 'win');
});

test('Blob Battle draws its "+4" / "+15" eat popups LTR and Arabic HUD RTL', async t => {
  const page = await blob(t, undefined, 20261023);
  const drawn = await page.evaluate(() => {
    document.getElementById('btnPlay').click(); runtime.step(2);
    const seen = [], fill = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (s) {
      if (this.canvas.id === 'c') seen.push([String(s), this.direction]);
      return fill.apply(this, arguments);
    };
    __game.setMass(300); runtime.step(4);
    CanvasRenderingContext2D.prototype.fillText = fill;
    return seen;
  });
  const plus = drawn.filter(([s]) => /^\+\d+$/.test(s));
  assert.ok(plus.length > 0, 'an eat popup is drawn');
  assert.deepEqual([...new Set(plus.map(([, dir]) => dir))], ['ltr'], 'plus numbers render LTR');
  assert.ok(drawn.some(([s, dir]) => /[\u0600-\u06FF]/.test(s) && dir === 'rtl'), 'Arabic text runs RTL');
});

test('Blob Battle draws a paused scene once, redraws on resize/context restore, and repaints pellet sheet', async t => {
  const page = await blob(t);
  await page.evaluate(() => { document.getElementById('btnPlay').click(); runtime.step(30); });
  assert.equal(await page.evaluate(() => __game.info().state), 'play');
  assert.equal(await paintsOver(page, 20), 20, 'live play paints every frame');

  await page.evaluate(() => document.getElementById('pauseBtn').click());
  assert.equal(await page.evaluate(() => __game.info().state), 'pause');
  assert.equal(await paintsOver(page, 20), 1, 'pausing paints frozen scene once');
  assert.equal(await paintsOver(page, 60), 0, 'settled pause performs no scene paints');

  await page.setViewportSize({ width: 1000, height: 600 });
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(resolve)));
  assert.equal(await paintsOver(page, 20), 1, 'resize repaints paused scene once');
  assert.equal(await paintsOver(page, 40), 0);

  const restored = await page.evaluate(() => {
    const canvas = document.getElementById('c'), ctx = canvas.getContext('2d');
    const sheet = runtime.canvases.find(c => !c.isConnected && c.width === 544 && c.height === 144);
    sheet.width = sheet.width; // wipe sprite sheet
    sheet.dispatchEvent(new Event('contextrestored'));
    runtime.paints = 0; runtime.step(10);
    const sheetPixels = sheet.getContext('2d').getImageData(0, 0, sheet.width, sheet.height).data;
    const sheetRestored = sheetPixels.some((v, i) => i % 4 === 3 && v > 0);
    canvas.width = canvas.width;
    canvas.dispatchEvent(new Event('contextrestored'));
    runtime.paints = 0; runtime.step(10);
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    return { sheetRestored, paints: runtime.paints, visible: pixels.some((v, i) => i % 4 === 3 && v > 0) };
  });
  assert.equal(restored.sheetRestored, true, 'pellet sprite canvas repaints after GPU reset');
  assert.equal(restored.paints, 1, 'context restore repaints paused scene once');
  assert.equal(restored.visible, true);

  const before = await page.evaluate(() => __game.info().T);
  await page.evaluate(() => document.getElementById('btnResume').click());
  assert.equal(await paintsOver(page, 20), 20, 'resuming paints every frame again');
  assert.ok(await page.evaluate(() => __game.info().T) > before);
});

test('Blob Battle warns about failed saves, keeps them queued, and clears warning after retry', async t => {
  const page = await blob(t);
  const panel = () => page.evaluate(() => {
    const el = document.querySelector('.sg-save-status');
    return el && !el.hidden ? el.getAttribute('data-state') : 'hidden';
  });
  assert.equal(await panel(), 'hidden');
  await page.evaluate(() => { localStorage.removeItem('sg:blob-battle:skin'); runtime.failSave = true; document.getElementById('skNext').click(); });
  assert.equal(await panel(), 'failed', 'failed skin write shows warning');
  await page.evaluate(() => { document.getElementById('btnPlay').click(); runtime.step(10); document.getElementById('pauseBtn').click(); });
  assert.equal(await panel(), 'failed');
  assert.equal(await page.evaluate(() => localStorage.getItem('sg:blob-battle:skin')), null);

  await page.evaluate(() => { runtime.failSave = false; document.querySelector('.sg-save-status button').click(); });
  assert.equal(await panel(), 'saved', 'successful retry confirms save');
  const saved = await page.evaluate(() => ({
    skin: JSON.parse(localStorage.getItem('sg:blob-battle:skin')),
    rounds: typeof JSON.parse(localStorage.getItem('sg:blob-battle:stats')).rounds
  }));
  assert.equal(typeof saved.skin, 'string');
  assert.equal(saved.rounds, 'number');
});

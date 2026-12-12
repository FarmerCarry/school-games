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

// Opens Paint Grab with a seeded Math.random, its game loop captured (each test steps frames
// explicitly) and font readiness held until runtime.releaseFonts().
async function paintGrab(t) {
  const context = await browser.newContext({ viewport: { width: 640, height: 360 }, serviceWorkers: 'block' });
  const page = await context.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  t.after(async () => { await context.close(); assert.deepEqual(errors, []); });
  await page.addInitScript(() => {
    let kit, update, render, seed = 20261007, releaseFonts;
    Math.random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
    const runtime = window.runtime = { paints: 0, canvases: new Set() };
    runtime.step = n => { for (let i = 0; i < n; i++) { update(1 / 60); render(0); } };
    const fontsReady = new Promise(resolve => { releaseFonts = resolve; });
    Object.defineProperty(document.fonts, 'ready', { get: () => fontsReady });
    runtime.releaseFonts = () => releaseFonts(document.fonts);
    Object.defineProperty(window, 'Kit', { configurable: true, get: () => kit, set(value) {
      kit = value;
      kit.loop = (u, r) => { update = u; render = r; return { stop() {} }; };
    } });
    // counts the floor fill that starts every frame (the capture/death flash is translucent)
    const fill = CanvasRenderingContext2D.prototype.fillRect;
    CanvasRenderingContext2D.prototype.fillRect = function (x, y, w, h) {
      if (this.canvas.id === 'game' && this.globalAlpha === 1 && x === 0 && y === 0 && w === 1280 && h === 720) runtime.paints++;
      return fill.apply(this, arguments);
    };
    // Software canvases: the test reads pixels back, and a GPU read-back under SwiftShader is slow.
    // Context loss is simulated below, so every canvas is also recorded.
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, options) {
      runtime.canvases.add(this);
      return getContext.call(this, type, { ...options, willReadFrequently: true });
    };
  });
  await page.goto(`${server.origin}/games/paint-grab/`);
  await page.waitForFunction(() => window.__game && window.runtime.step);
  return page;
}

test('Paint Grab freezes a paused round and paints it once, then only after resize, context restore or late fonts', async t => {
  const page = await paintGrab(t);
  const paused = await page.evaluate(() => {
    document.getElementById('bPlay').click();
    // a big square of land, revealed before the pause (the reveal wave takes 0.6 s)
    __game.grab(12); runtime.step(40);
    document.getElementById('bPause').click();
    const at = { time: __game.time(), x: __game.player.x };
    runtime.paints = 0; runtime.step(60);
    return { state: __game.state, paints: runtime.paints, at, now: { time: __game.time(), x: __game.player.x } };
  });
  assert.deepEqual(paused, { state: 'pause', paints: 1, at: paused.at, now: paused.at }, 'the paused scene is drawn once and nothing moves');

  await page.setViewportSize({ width: 800, height: 450 });
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(resolve)));
  const resized = await page.evaluate(() => { runtime.paints = 0; runtime.step(10); return runtime.paints; });
  assert.equal(resized, 1, 'a resize repaints the paused scene once');

  // A GPU reset blanks every canvas, the cached territory and floor textures included.
  const restored = await page.evaluate(() => {
    const canvas = document.getElementById('game'), ctx = canvas.getContext('2d');
    const image = () => ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    const shown = image();
    runtime.canvases.forEach(c => { c.width = c.width; });
    runtime.canvases.forEach(c => c.dispatchEvent(new Event('contextrestored')));
    runtime.paints = 0; runtime.step(10);
    const paints = runtime.paints, again = image();
    let differ = 0;
    for (let i = 0; i < shown.length; i += 4) if (shown[i] !== again[i] || shown[i + 1] !== again[i + 1] || shown[i + 2] !== again[i + 2]) differ++;
    runtime.paints = 0; runtime.step(10);
    return { paints, differ, settled: runtime.paints };
  });
  assert.deepEqual(restored, { paints: 1, differ: 0, settled: 0 }, 'the restored scene, territory included, matches the paused frame');

  const fonts = await page.evaluate(async () => {
    runtime.releaseFonts();
    await new Promise(resolve => setTimeout(resolve, 0));
    runtime.paints = 0; runtime.step(10);
    const paints = runtime.paints;
    runtime.paints = 0; runtime.step(10);
    return { paints, settled: runtime.paints };
  });
  assert.deepEqual(fonts, { paints: 1, settled: 0 }, 'late fonts repaint the paused scene once');

  const resumed = await page.evaluate(() => {
    const time = __game.time();
    document.getElementById('bResume').click();
    runtime.paints = 0; runtime.step(5);
    return { state: __game.state, paints: runtime.paints, ticking: __game.time() < time };
  });
  assert.deepEqual(resumed, { state: 'play', paints: 5, ticking: true }, 'play repaints every frame again');
});

test('Paint Grab keeps bots off a rainbow player\'s pink and coral and spreads look-alike bot colours', async t => {
  const page = await paintGrab(t);
  const { rounds, title } = await page.evaluate(() => {
    const pairs = [[0, 6], [2, 8], [4, 9], [5, 11], [1, 10]], rounds = [];
    const look = bots => ({ bots: bots.length, distinct: new Set(bots).size, pinkOrCoral: bots.some(c => c === 0 || c === 6), nearPairs: pairs.filter(([a, b]) => bots.includes(a) && bots.includes(b)).length });
    for (const skin of [0, 12]) {
      __game.save.skin.c = skin;
      for (let i = 0; i < 15; i++) {
        document.getElementById('bRestart').click();
        rounds.push({ skin, ...look(__game.botColors()) });
      }
    }
    document.getElementById('bMenu').click();
    return { rounds, title: look(__game.botColors()) };
  });
  // 8 bots share 10 allowed colours in 6 look-alike groups, so exactly 2 near pairs are unavoidable
  for (const r of rounds) assert.deepEqual(r, { skin: r.skin, bots: 8, distinct: 8, pinkOrCoral: false, nearPairs: 2 });
  // the title's 9 bots use all 12 colours (7 groups), so again only 2 near pairs
  assert.deepEqual({ ...title, pinkOrCoral: undefined }, { bots: 9, distinct: 9, pinkOrCoral: undefined, nearPairs: 2 });
});

test('Paint Grab saves a star the moment it is announced, and the result still shows it as new', async t => {
  const page = await paintGrab(t);
  const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem('sg:paint-grab:save') || 'null'));
  await page.evaluate(() => { document.getElementById('bPlay').click(); runtime.step(2); __game.grab(30); runtime.step(2); });
  assert.equal(await page.evaluate(() => __game.state), 'play');
  assert.equal((await stored()).stars[0][0], 1, 'the first star goal is saved during the round');
  await page.keyboard.press('KeyP');
  await page.evaluate(() => { runtime.step(1); document.getElementById('bRestart').click(); runtime.step(2); });
  assert.equal(await page.evaluate(() => __game.state), 'play');
  assert.equal((await stored()).stars[0][0], 1, 'a restart keeps it');

  const ended = await paintGrab(t);
  const shown = await ended.evaluate(() => {
    document.getElementById('bPlay').click(); runtime.step(2);
    __game.grab(30); runtime.step(2); __game.die();
    for (let i = 0; i < 400 && __game.state !== 'over'; i++) runtime.step(1);
    const first = document.querySelector('#scr-over .ostar svg');
    return { state: __game.state, delay: first && first.style.animationDelay };
  });
  assert.deepEqual(shown, { state: 'over', delay: '0.5s' }, 'the result pops the star won mid-round as new');
});

test('Paint Grab keeps the best area and kills of a round left from the pause screen', async t => {
  for (const exit of ['bMenu', 'bRestart', 'KeyR']) {
    const page = await paintGrab(t);
    await page.evaluate(() => {
      document.getElementById('bPlay').click(); runtime.step(2);
      __game.grab(22); __game.player.kills = 2; runtime.step(2);
      window.dispatchEvent(new Event('blur')); runtime.step(1); // the automatic pause when the window loses focus
    });
    assert.equal(await page.evaluate(() => __game.state), 'pause');
    if (exit === 'KeyR') await page.keyboard.press('KeyR');
    else await page.evaluate(id => document.getElementById(id).click(), exit);
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('sg:paint-grab:save')));
    assert.deepEqual({ best: saved.best, arena: saved.bestA[0], kills: saved.kills, rounds: saved.rounds },
      { best: 9, arena: 9, kills: 2, rounds: 0 }, `${exit} keeps the 9% and 2 kills (rounds count only when a round ends)`);
  }
});

test('Paint Grab Wave 2: 80s match, Top-3 / 2-star win even on death, and 28px mouse hijack threshold', async t => {
  const page = await paintGrab(t);
  const res = await page.evaluate(() => {
    const ends = [];
    const origEnd = Kit.stats.end.bind(Kit.stats);
    Kit.stats.end = function (outcome, score) { ends.push([outcome, score]); return origEnd(outcome, score); };
    const matchTime = PG.MATCH_TIME;
    document.getElementById('bPlay').click();
    runtime.step(2);
    const startTime = Math.round(__game.time());
    // Small mouse drift (<28px) must not hijack steering
    const cv = document.getElementById('game'), r = cv.getBoundingClientRect();
    const tBefore = __game.player.target;
    cv.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: r.left + r.width / 2 + 6, clientY: r.top + r.height / 2 }));
    runtime.step(2);
    const tAfterSmall = __game.player.target;
    // Grab large land (Top-3 & 2+ stars) and die: must still report 'win'
    __game.grab(35);
    runtime.step(2);
    __game.die();
    for (let i = 0; i < 400 && __game.state !== 'over'; i++) runtime.step(1);
    return { matchTime, startTime, keptTarget: tAfterSmall === tBefore, state: __game.state, ends };
  });
  assert.equal(res.matchTime, 80);
  assert.equal(res.startTime, 80);
  assert.equal(res.keptTarget, true, 'small mouse move (<28px) does not hijack steering');
  assert.equal(res.state, 'over');
  assert.equal(res.ends[0][0], 'win', 'Top-3 / 2-star finish counts as win without requiring zero deaths');
});

test('Paint Grab Wave 3: 1 automatic respawn preserves peak % with brief invuln, and 1+ star counts as win', async t => {
  const page = await paintGrab(t);
  const res = await page.evaluate(() => {
    const ends = [];
    const origEnd = Kit.stats.end.bind(Kit.stats);
    Kit.stats.end = function (outcome, score) { ends.push([outcome, score]); return origEnd(outcome, score); };
    document.getElementById('bPlay').click();
    runtime.step(2);
    const startRespawns = __game.respawns;
    // Grab ~5% territory (1 star on Arena 1: goals [4, 9])
    __game.grab(16);
    runtime.step(2);
    const peakBefore = __game.player.maxCells;
    // Hit #1 (bypass trail shield to test automatic respawn)
    __game.player.shield = false;
    __game.world.pending.push({ v: __game.player.id, k: 0, r: 'self' });
    __game.world.resolve();
    runtime.step(1);
    const afterFirstHit = {
      state: __game.state,
      alive: __game.player.alive,
      respawns: __game.respawns,
      invuln: __game.player.invuln,
      peakPreserved: __game.player.maxCells >= peakBefore
    };
    // Immediate hit during invuln is ignored
    __game.world.pending.push({ v: __game.player.id, k: 0, r: 'self' });
    __game.world.resolve();
    runtime.step(1);
    const protectedByInvuln = __game.state === 'play' && __game.player.alive;
    // Give 4 bots larger territory than player so player finishes outside Top 3 (only 1 star: peak ~5% >= 4%, < 9%)
    for (let i = 2; i <= 5; i++) {
      const bot = __game.world.agents[i];
      if (bot) bot.cells = 3000;
    }
    // Let invuln expire then trigger hit #2 -> match ends, and 1 star counts as 'win'
    __game.player.invuln = 0;
    __game.world.pending.push({ v: __game.player.id, k: 0, r: 'self' });
    __game.world.resolve();
    for (let i = 0; i < 400 && __game.state !== 'over'; i++) runtime.step(1);
    return {
      startRespawns,
      afterFirstHit,
      protectedByInvuln,
      finalState: __game.state,
      rank: __game.ending && __game.ending.rank,
      ends
    };
  });
  assert.equal(res.startRespawns, 1);
  assert.equal(res.afterFirstHit.state, 'play', 'first hit respawns inside 80s match');
  assert.equal(res.afterFirstHit.alive, true);
  assert.equal(res.afterFirstHit.respawns, 0);
  assert.ok(res.afterFirstHit.invuln > 2.0, 'respawn grants brief invulnerability');
  assert.equal(res.afterFirstHit.peakPreserved, true, 'respawn preserves peak painted %');
  assert.equal(res.protectedByInvuln, true, 'invuln prevents immediate re-kill');
  assert.equal(res.finalState, 'over');
  assert.ok(res.rank > 3, `expected rank > 3 to isolate 1-star win rule, got ${res.rank}`);
  assert.equal(res.ends[0][0], 'win', 'earning 1+ star counts as win even outside Top-3');
});

// Frog Pinball (One-Tap Arcade Frog Pinball) in real Chromium:
// Zero-title live boot straight onto glowing swamp table (deferring Kit.stats.round until first
// launch/flip; top-left unlock click stays silent), Left-Click & Space fire BOTH flippers
// simultaneously (plus ←/→, A/D, and optional split-half click toggle), Stages 1-4 Lily-Pad
// Drain Guard, 5-bumper 3-Ball Frog Multiball, pause/restart, results, level map, shop, save & retry.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChromium } from '../browser.mjs';
import { startTestServer } from '../test-server.mjs';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const root = process.env.SG_ROOT ? path.resolve(repo, process.env.SG_ROOT) : repo;
let browser, server;
before(async () => { server = await startTestServer(root); browser = await launchChromium(); });
after(async () => { await browser?.close(); await server?.close(); });

const KEY = 'sg:frog-pinball:save';
async function game(t, { save, failSave = false, reduced = true } = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, reducedMotion: reduced ? 'reduce' : 'no-preference' });
  const page = await context.newPage(), errors = [], requests = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  context.on('request', r => { if (!r.url().startsWith(server.origin + '/')) requests.push(r.url()); });
  t.after(async () => { await context.close(); assert.deepEqual(errors, [], 'no errors'); assert.deepEqual(requests, [], 'no network requests'); });
  await page.addInitScript(({ save, failSave, KEY }) => {
    if (!sessionStorage.getItem('fp-seeded')) {
      sessionStorage.setItem('fp-seeded', '1');
      if (save !== undefined) localStorage.setItem(KEY, JSON.stringify(save));
    }
    let kit;
    const fp = window.fp = { failSave, rt: [], cues: 0, stats: [] };
    Object.defineProperty(window, 'Kit', { configurable: true, get: () => kit, set(value) {
      kit = value;
      const { react, cue } = kit.track;
      kit.track.react = function (ms) { fp.rt.push(ms); return react.apply(this, arguments); };
      kit.track.cue = function () { fp.cues++; return cue.apply(this, arguments); };
      for (const name of ['round', 'end']) {
        const call = kit.stats[name];
        kit.stats[name] = function (...args) { fp.stats.push([name, ...args]); return call.apply(this, args); };
      }
      kit.loop = (update, render) => {
        fp.step = (n = 1) => { for (let i = 0; i < n; i++) update(1 / 60); render(0); };
        fp.run = (n = 1) => { for (let i = 0; i < n; i++) update(1 / 60); };
        fp.paint = () => render(0);
        return { stop() {} };
      };
    } });
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key) {
      if (String(key) === KEY && window.fp.failSave) throw new DOMException('Storage fixture', 'QuotaExceededError');
      return write.apply(this, arguments);
    };
  }, { save, failSave, KEY });
  await page.goto(`${server.origin}/games/frog-pinball/classic.html`);
  await page.waitForFunction(() => window.__game && window.fp.step);
  await page.evaluate(() => document.fonts.ready);
  return page;
}
const state = page => page.evaluate(() => __game.state);
const stored = page => page.evaluate(KEY => JSON.parse(localStorage.getItem(KEY)), KEY);
const ddaSaved = page => page.evaluate(() => JSON.parse(localStorage.getItem('sg:frog-pinball:dda') || '{}'));
const step = (page, n) => page.evaluate(n => fp.step(n), n);
async function until(page, cond, max = 3600) {
  return page.evaluate(({ cond, max }) => {
    const ok = new Function('s', 'return (' + cond + ');');
    try {
      for (let i = 0; i < max; i += 3) { if (ok(__game.state)) return true; fp.run(3); }
      return ok(__game.state);
    } finally { fp.paint(); }
  }, { cond, max });
}
async function winByBumper(page) {
  await page.evaluate(() => {
    const w = __game.world, b = FP.mainBall(w), c = FP.TABLE.bumpers[2];
    w.bumps = w.L.goal - 1;
    b.st = 'live'; b.x = c[0]; b.y = c[1] - 60; b.vx = 0; b.vy = 100;
  });
}
async function drain(page) {
  await page.evaluate(() => {
    const w = __game.world, b = w.balls.find(q => q.st === 'live') || FP.mainBall(w);
    w.saveT = 0; w.saveFor = 0;
    b.st = 'live'; b.x = 261; b.y = 712; b.vx = 0; b.vy = 500;
  });
}

test('zero-title live boot defers telemetry until first input, Space & Left-Click fire BOTH flippers, and pause/restart work', async t => {
  const page = await game(t);
  let s = await state(page);
  assert.equal(s.screen, 'play', 'boots straight onto live table');
  assert.equal(s.level, 1);
  assert.equal(s.hasPost, true, 'Stage 1 has center Lily-Pad Drain Guard');
  assert.equal(s.waitInput, true, 'waits silently for first input');
  assert.equal(s.roundOpen, false, 'defers Kit.stats.round until first input');

  // Top-left (3,3) unlock click stays ignored and silent with zero ghost rounds
  await page.mouse.click(3, 3);
  await step(page, 90);
  s = await state(page);
  assert.equal(s.waitInput, true);
  assert.equal(s.t, 0);
  assert.deepEqual(await page.evaluate(() => fp.stats), [], 'no ghost round before input');

  // Left/Right precision keys still work independently
  await page.keyboard.down('ArrowLeft');
  await step(page, 8);
  s = await state(page);
  assert.ok(s.flipL < 0, 'ArrowLeft fires left flipper');
  assert.equal(s.flipR, 0.52);
  assert.equal(s.roundOpen, true, 'first flip opens telemetry round');
  await page.keyboard.up('ArrowLeft');

  await page.keyboard.down('KeyD');
  await step(page, 8);
  s = await state(page);
  assert.equal(s.flipL, 0.52);
  assert.ok(s.flipR < 0, 'D fires right flipper');
  await page.keyboard.up('KeyD');

  // Space launches waiting ball, then Space fires BOTH flippers simultaneously once live!
  await page.keyboard.press('Space');
  await step(page, 30);
  s = await state(page);
  assert.equal(s.launched, true, 'Space launches waiting ball');

  await page.keyboard.down('Space');
  await step(page, 8);
  s = await state(page);
  assert.ok(s.flipL < 0 && s.flipR < 0, 'Space fires BOTH flippers simultaneously when ball is live');
  await page.keyboard.up('Space');
  await step(page, 8);

  // Left-Click on table ALSO fires BOTH flippers simultaneously by default!
  const mid = await page.evaluate(() => __game.point(640, 420));
  await page.mouse.move(mid.x, mid.y);
  await page.mouse.down();
  await step(page, 8);
  s = await state(page);
  assert.ok(s.flipL < 0 && s.flipR < 0, 'Left-Click fires BOTH flippers simultaneously by default');
  await page.mouse.up();
  await step(page, 8);

  // Optional Split-Click mode for precision pros (#btnFlipMode)
  await page.click('#btnFlipMode');
  assert.equal((await state(page)).flipMode, 'split');
  const leftSide = await page.evaluate(() => __game.point(480, 420));
  await page.mouse.move(leftSide.x, leftSide.y);
  await page.mouse.down();
  await step(page, 8);
  s = await state(page);
  assert.ok(s.flipL < 0 && s.flipR === 0.52, 'split mode left half fires left flipper');
  await page.mouse.up();
  await step(page, 8);
  const rightSide = await page.evaluate(() => __game.point(780, 420));
  await page.mouse.move(rightSide.x, rightSide.y);
  await page.mouse.down();
  await step(page, 8);
  s = await state(page);
  assert.ok(s.flipR < 0 && s.flipL === 0.52, 'split mode right half fires right flipper');
  await page.mouse.up();

  // Pause freezes table, Restart resets cleanly
  await page.keyboard.press('KeyP');
  s = await state(page);
  assert.equal(s.screen, 'pause');
  const frozen = JSON.stringify([s.t, s.bx, s.by, s.score, s.flipL]);
  await page.keyboard.down('ArrowLeft');
  await step(page, 45);
  await page.keyboard.up('ArrowLeft');
  s = await state(page);
  assert.equal(JSON.stringify([s.t, s.bx, s.by, s.score, s.flipL]), frozen, 'paused: nothing moves');

  await page.click('#btnRestart');
  s = await state(page);
  assert.equal(s.screen, 'play');
  assert.equal(s.score, 0);
  assert.equal(s.t, 0);
  assert.equal(s.waitInput, true);
});

test('5 bumper hits unleash wild 3-Ball Frog Multiball, and winning records stars & reload', async t => {
  const page = await game(t);
  await page.keyboard.press('Space');
  await step(page, 30);

  // Drop ball on bumper 5 times -> triggers 3-ball Frog Multiball!
  for (let i = 0; i < 5; i++) {
    await page.evaluate(() => {
      const w = __game.world, b = FP.mainBall(w), c = FP.TABLE.bumpers[2];
      w.bumpers[2].cd = 0;
      b.st = 'live'; b.x = c[0]; b.y = c[1] - 45; b.vx = 0; b.vy = 260;
    });
    await step(page, 10);
  }
  await step(page, 45);
  let s = await state(page);
  assert.ok(s.multis >= 1, '5 bumper hits triggered Frog Multiball');
  assert.ok(s.live >= 2, `multiball spawned extra balls (live=${s.live})`);

  // Finish Stage 1 mission
  await winByBumper(page);
  assert.ok(await until(page, 's.over === "win"', 120));
  assert.ok(await until(page, 's.screen === "result"', 60 * 4));
  s = await state(page);
  assert.equal(s.result, 'win');
  const on = await page.locator('#resStars svg.on').count();
  assert.ok(on >= 1 && on <= 3);
  const saved = await stored(page);
  assert.equal(saved.stars[0], on);

  await step(page, 40);
  await page.keyboard.press('Enter');
  assert.equal((await state(page)).level, 2);

  await page.reload();
  await page.waitForFunction(() => window.__game && window.fp.step);
  assert.equal((await state(page)).screen, 'play');
  assert.equal((await state(page)).level, 2);
});

test('Stage 4 keeps Lily-Pad Drain Guard, lost level & free play update separate DDAs, and shop/levels drawers work', async t => {
  const page = await game(t, { save: { v: 1, stars: [3, 3, 1, 0, 0, 0, 0, 0, 0, 0], best: [9000, 8000, 7000, 0, 0, 0, 0, 0, 0, 0], skin: 0, theme: 0, coach: true, seen: 0 } });
  let s = await state(page);
  assert.equal(s.level, 4);
  assert.equal(s.hasPost, true, 'Stage 4 keeps bouncy center Lily-Pad Drain Guard');

  // Open Shop directly from HUD drawer, pick eyeball skin & night pond
  await page.click('#btnShop');
  assert.equal((await state(page)).screen, 'shop');
  await page.click('#skinGrid button:nth-child(3)');
  await page.click('#themeGrid button:nth-child(2)');
  assert.deepEqual([(await state(page)).skin, (await state(page)).theme], [2, 1]);
  await page.keyboard.press('Escape');
  assert.equal((await state(page)).screen, 'play');

  // Drain 3 balls on Stage 4 -> loss updates main DDA
  await page.keyboard.press('Space');
  for (let i = 0; i < 3; i++) {
    assert.ok(await until(page, 's.launched && s.live > 0', 60 * 6));
    await step(page, 15);
    await drain(page);
    assert.ok(await until(page, `s.drains === ${i + 1}`, 120));
  }
  assert.ok(await until(page, 's.screen === "result"', 60 * 3));
  assert.equal((await state(page)).result, 'lose');
  const main = (await ddaSaved(page)).main;
  assert.ok(Array.isArray(main) && main[1] === 1);

  // Switch to Free Play from Level Map drawer
  await page.click('#btnMenu');
  assert.equal((await state(page)).screen, 'levels');
  await page.click('#levelGrid button:nth-child(10)');
  assert.equal((await state(page)).level, 10);
  await page.keyboard.press('Space');
  for (let i = 0; i < 3; i++) {
    assert.ok(await until(page, 's.launched && s.live > 0', 60 * 6));
    await page.evaluate(() => { __game.world.score += 1234; });
    await drain(page);
    assert.ok(await until(page, `s.drains === ${i + 1}`, 120));
  }
  assert.ok(await until(page, 's.screen === "result"', 60 * 3));
  assert.equal((await state(page)).result, 'end');
  const dda = await ddaSaved(page);
  assert.deepEqual(dda.main, main, 'free play leaves missions DDA alone');
  assert.equal(dda.free[1], 1);
});

test('failed save reports status cleanly and Retry saves once storage recovers', async t => {
  const page = await game(t, { failSave: true });
  await page.keyboard.press('Space');
  await step(page, 40);
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('.sg-save-status').isVisible(), true);
  assert.equal(await stored(page), null);
  await page.evaluate(() => { fp.failSave = false; });
  await page.locator('.sg-save-status button').click();
  assert.notEqual(await stored(page), null);
});

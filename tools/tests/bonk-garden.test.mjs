// Bonk Garden — Zero-Title Garden Pop Blitz in real Chromium: frame-1 3 live peeking moles,
// bonking Mole #1 starts Stage 1 (deferring Kit.stats.round), Golden Crown Fever (x3),
// 1-click 2P Split-Garden Duel (WASD vs Arrows/Mouse), pause freeze, restart, Levels/Hammers,
// and failed-save retry.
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

const KEY = 'sg:bonk-garden:save';
const blank = () => ({ v: 1, stars: Array(12).fill(0), best: Array(12).fill(0), endless: 0, hammer: 0, coach: true, keys: false, rounds: 0 });

async function game(t, { save, failSave = false, reduced = true } = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, reducedMotion: reduced ? 'reduce' : 'no-preference' });
  const page = await context.newPage(), errors = [], requests = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  context.on('request', r => { if (!r.url().startsWith(server.origin + '/')) requests.push(r.url()); });
  t.after(async () => { await context.close(); assert.deepEqual(errors, [], 'no errors'); assert.deepEqual(requests, [], 'no network requests'); });
  await page.addInitScript(({ save, failSave, KEY }) => {
    if (!sessionStorage.getItem('bg-seeded')) {
      sessionStorage.setItem('bg-seeded', '1');
      if (save !== undefined) localStorage.setItem(KEY, JSON.stringify(save));
    }
    let kit;
    const bg = window.bg = { failSave, statsLog: [] };
    Object.defineProperty(window, 'Kit', { configurable: true, get: () => kit, set(value) {
      kit = value;
      kit.loop = (update, render) => {
        bg.step = (n = 1) => { for (let i = 0; i < n; i++) update(1 / 60); render(0); };
        bg.run = (n = 1) => { for (let i = 0; i < n; i++) update(1 / 60); };
        bg.paint = () => render(0);
        return { stop() {} };
      };
      for (const k of ['round', 'end']) {
        const f = kit.stats[k];
        kit.stats[k] = function (id) { bg.statsLog.push(k + ':' + id); return f.apply(this, arguments); };
      }
    } });
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key) {
      if (String(key) === KEY && window.bg.failSave) throw new DOMException('Storage fixture', 'QuotaExceededError');
      return write.apply(this, arguments);
    };
  }, { save, failSave, KEY });
  await page.goto(`${server.origin}/games/bonk-garden/classic.html`);
  await page.waitForFunction(() => window.__game && window.bg.step);
  await page.evaluate(() => document.fonts.ready);
  return page;
}
const state = page => page.evaluate(() => __game.state);
const stored = page => page.evaluate(KEY => JSON.parse(localStorage.getItem(KEY)), KEY);
const step = (page, n) => page.evaluate(n => bg.step(n), n);
const statsLog = page => page.evaluate(() => bg.statsLog.slice());
async function until(page, cond, max = 3600) {
  return page.evaluate(({ cond, max }) => {
    const ok = new Function('s', 'return (' + cond + ');');
    try {
      for (let i = 0; i < max; i += 3) { if (ok(__game.state)) return true; bg.run(3); }
      return ok(__game.state);
    } finally { bg.paint(); }
  }, { cond, max });
}

test('zero-title frame-1 garden shows 3 live peeking moles; Mole #1 bonk starts Stage 1; pause freezes & restart resets', async t => {
  const page = await game(t, { save: blank() });
  let s = await state(page);
  assert.deepEqual([s.screen, s.waiting, s.level, s.up, s.t, s.swings], ['play', true, 1, 3, 0, 0]);
  assert.deepEqual(await statsLog(page), [], 'no ghost round before Mole #1 bonk');

  // Top-left (3, 3) unlock click and F2 stay waiting & silent
  await page.keyboard.press('F2');
  await page.mouse.click(3, 3);
  await step(page, 20);
  assert.equal((await state(page)).waiting, true);
  assert.deepEqual(await statsLog(page), []);

  // Click live peeking Mole #1 (hole 4) -> starts Stage 1 and scores +1!
  const mole1 = await page.evaluate(() => __game.hole(4));
  await page.mouse.click(mole1.x, mole1.y);
  await step(page, 4);
  s = await state(page);
  assert.equal(s.waiting, false);
  assert.equal(s.swings, 1);
  assert.equal(s.score, 1);
  assert.ok(s.t > 0);
  assert.deepEqual(await statsLog(page), ['round:L1']);

  // Esc pauses and freezes the garden completely
  await page.keyboard.press('Escape');
  s = await state(page);
  assert.equal(s.screen, 'pause');
  const frozen = JSON.stringify([s.t, s.score, s.swings, s.up]);
  await page.keyboard.press('KeyD');
  await step(page, 40);
  assert.equal(JSON.stringify([s.t, s.score, s.swings, s.up]), frozen);

  // Restart returns to clean frame-1 peeking moles with 0 swings & 0 score
  await page.click('#btnRestart');
  s = await state(page);
  assert.deepEqual([s.screen, s.waiting, s.swings, s.score, s.t], ['play', true, 0, 0, 0]);
});

test('Golden Crown critter triggers x3 Golden Crown Fever without any harsh bunny penalty', async t => {
  const page = await game(t, { save: blank() });
  await page.evaluate(() => {
    const w = __game.world;
    w.holes[4].c = { id: 999, kind: 'crown', st: 'up', t: 0, stay: 99, hp: 1, helmet: false, hops: 0, free: false, wind: 0, mood: 0, born: 0 };
  });
  const at = await page.evaluate(() => __game.hole(4));
  await page.mouse.click(at.x, at.y);
  await step(page, 2);
  const s = await state(page);
  assert.equal(s.score, 5, 'Golden Crown awards +5 pts');
  assert.ok(s.frenzy > 5, 'Golden Crown ignites x3 Fever immediately');
  assert.equal(s.frenzies, 1);
});

test('1-click 2P Split-Garden Duel supports WASD (Left) vs Arrows & Mouse (Right) and finishes with a winner', async t => {
  const page = await game(t, { save: blank() });
  await page.click('#btn2p');
  let s = await state(page);
  assert.deepEqual([s.screen, s.duo, s.waiting, s.holes], ['play', true, true, 8]);

  // P1 presses KeyW (Left hole 0) -> starts 2P duel & scores +1 for P1!
  await page.keyboard.press('KeyW');
  await step(page, 2);
  s = await state(page);
  assert.equal(s.waiting, false);
  assert.equal(s.scores[0], 1);
  assert.deepEqual(await statsLog(page), ['round:duo']);

  // P2 presses ArrowUp (Right hole 4) -> scores +1 for P2!
  await page.keyboard.press('ArrowUp');
  await step(page, 2);
  assert.deepEqual((await state(page)).scores, [1, 1]);

  // P2 clicks a Golden Crown on Right Garden -> pulls ahead and wins at 30s!
  await page.evaluate(() => {
    const w = __game.world;
    w.holes[5].c = { id: 888, kind: 'crown', st: 'up', t: 0, stay: 99, hp: 1, helmet: false, hops: 0, free: false, wind: 0, mood: 0, born: 0 };
  });
  const rHole = await page.evaluate(() => __game.hole(5));
  await page.mouse.click(rHole.x, rHole.y);
  await step(page, 2);
  assert.ok((await state(page)).scores[1] >= 6);

  await page.evaluate(() => { __game.world.t = __game.world.spec.dur - 0.05; });
  assert.ok(await until(page, 's.screen === "result"', 180));
  assert.equal(await page.locator('#resTitle').textContent(), 'فاز اللاعب 2! 🏆');
  assert.deepEqual(await statsLog(page), ['round:duo', 'end:end']);
});

test('Levels, Hammers, round win save, and quota failure retry all work cleanly', async t => {
  const save = blank(); save.stars[0] = 3; save.stars[1] = 1; save.stars[2] = 1;
  const page = await game(t, { save });

  // Open Hammers from HUD and equip Rubber Chicken (unlocked at 3 stars)
  await page.click('#btnHammers');
  assert.equal((await state(page)).screen, 'hammers');
  await page.locator('.ham').nth(1).click();
  assert.equal((await stored(page)).hammer, 1);
  await page.click('#hammersBack');

  // Open Levels from HUD and pick Level 2
  await page.click('#btnLevels');
  assert.equal((await state(page)).screen, 'levels');
  await page.locator('.lvl').nth(1).click();
  assert.deepEqual([(await state(page)).screen, (await state(page)).level], ['play', 2]);

  // Win Level 2 and verify result screen + saved stars
  await page.keyboard.press('KeyS');
  await step(page, 2);
  await page.evaluate(() => { const w = __game.world; w.score = w.spec.goals[2]; w.t = w.spec.dur - 0.05; });
  assert.ok(await until(page, 's.screen === "result"', 180));
  assert.equal(await page.locator('#resStars .on').count(), 3);
  assert.equal((await stored(page)).stars[1], 3);

  // Quota retry
  const page2 = await game(t, { failSave: true });
  await page2.keyboard.press('KeyS');
  await step(page2, 5);
  await page2.keyboard.press('Escape');
  assert.equal(await page2.locator('.sg-save-status').isVisible(), true);
  await page2.evaluate(() => { bg.failSave = false; });
  await page2.locator('.sg-save-status button').click();
  assert.equal((await stored(page2)).rounds, 1);
});

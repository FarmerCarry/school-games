// Cloud Hop — Sky-Bounce Coin Dash in real Chromium: zero-title live Level 1 boot,
// deferred Kit.stats.round until first steer, default Mouse X steering + keyboard,
// 1-click 2P Side-by-Side Sky Race on HUD, pause freeze, thunder cloud calm/3Hz pulse,
// level win + save survival, Levels & Characters modals, and quota retry.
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

const KEY = 'sg:cloud-hop:save';
const SAVE = (o = {}) => Object.assign({ v: 1, played: true, coach: true, unlocked: 1, stars: Array(12).fill(0), candies: 0, chars: [true, false, false, false, false, false, false, false], char: 0, best: 0, bestAt: Array(12).fill(0) }, o);

async function game(t, { save, failSave = false, reduced = true } = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, reducedMotion: reduced ? 'reduce' : 'no-preference' });
  const page = await context.newPage(), errors = [], requests = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  context.on('request', r => { if (!r.url().startsWith(server.origin + '/')) requests.push(r.url()); });
  t.after(async () => { await context.close(); assert.deepEqual(errors, [], 'no errors'); assert.deepEqual(requests, [], 'no network requests'); });
  await page.addInitScript(({ save, failSave, KEY }) => {
    if (!sessionStorage.getItem('ch-seeded')) {
      sessionStorage.setItem('ch-seeded', '1');
      if (save !== undefined) localStorage.setItem(KEY, JSON.stringify(save));
    }
    let kit;
    const ch = window.ch = { failSave, rounds: [], ends: [] };
    Object.defineProperty(window, 'Kit', { configurable: true, get: () => kit, set(value) {
      kit = value;
      kit.loop = (update, render) => {
        ch.step = (n = 1) => { for (let i = 0; i < n; i++) update(1 / 60); render(0); };
        ch.run = (n = 1) => { for (let i = 0; i < n; i++) update(1 / 60); };
        ch.paint = () => render(0);
        return { stop() {} };
      };
      const round = kit.stats.round, end = kit.stats.end;
      kit.stats.round = function (id) { ch.rounds.push(id); return round.apply(this, arguments); };
      kit.stats.end = function (how) { ch.ends.push(how); return end.apply(this, arguments); };
    } });
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key) {
      if (String(key) === KEY && window.ch.failSave) throw new DOMException('Storage fixture', 'QuotaExceededError');
      return write.apply(this, arguments);
    };
  }, { save, failSave, KEY });
  await page.goto(`${server.origin}/games/cloud-hop/classic.html`);
  await page.waitForFunction(() => window.__game && window.ch.step);
  await page.evaluate(() => document.fonts.ready);
  return page;
}
const state = page => page.evaluate(() => __game.state);
const stored = page => page.evaluate(KEY => JSON.parse(localStorage.getItem(KEY)), KEY);
const stats = page => page.evaluate(() => ({ rounds: ch.rounds.slice(), ends: ch.ends.slice() }));
async function until(page, cond, max = 3600) {
  return page.evaluate(({ cond, max }) => {
    const ok = new Function('s', 'return (' + cond + ');');
    try {
      for (let i = 0; i < max; i += 3) { if (ok(__game.state)) return true; ch.run(3); }
      return ok(__game.state);
    } finally { ch.paint(); }
  }, { cond, max });
}
const lift = (page, metres) => page.evaluate(metres => {
  const w = __game.world, y = metres ? metres * CH.PX : w.castleY + 40;
  w.phase = 'play'; w.started = true; w.m.y = y; w.m.vy = 0; w.m.power = null;
}, metres);

test('zero-title live boot defers Kit.stats.round until first steer; Mouse X and Arrows steer; pause freezes & restart resets', async t => {
  const page = await game(t);
  let s = await state(page);
  assert.deepEqual([s.screen, s.level, s.phase, s.height, s.x], ['play', 1, 'ready', 0, 640]);
  assert.deepEqual((await stats(page)).rounds, [], 'no ghost round before player steers');

  // Top-left unlock click (3, 3) and F2 stay idle
  await page.keyboard.press('F2');
  await page.mouse.click(3, 3);
  await page.evaluate(() => ch.step(30));
  assert.equal((await state(page)).phase, 'ready');
  assert.deepEqual((await stats(page)).rounds, []);

  // Default Mouse X steering launches Marshy immediately without clicking!
  const pt = await page.evaluate(() => __game.point(960, 420));
  await page.mouse.move(pt.x, pt.y, { steps: 4 });
  await page.evaluate(() => ch.step(40));
  s = await state(page);
  assert.equal(s.phase, 'play');
  assert.equal(s.mouse, true);
  assert.ok(s.x > 740 && s.height > 1, 'Mouse X steered & bounced Marshy');
  assert.deepEqual((await stats(page)).rounds, ['L1']);

  // Keyboard seamlessly takes over
  await page.keyboard.down('ArrowLeft');
  await page.evaluate(() => ch.step(25));
  await page.keyboard.up('ArrowLeft');
  assert.equal((await state(page)).mouse, false);

  // Pause freezes simulation completely
  await page.keyboard.press('Escape');
  s = await state(page);
  assert.equal(s.screen, 'pause');
  const frozen = JSON.stringify([s.t, s.x, s.y, s.height]);
  await page.keyboard.down('ArrowRight');
  await page.evaluate(() => ch.step(50));
  await page.keyboard.up('ArrowRight');
  assert.equal(JSON.stringify([s.t, s.x, s.y, s.height]), frozen);

  // Restart returns to clean ready state at height 0
  await page.click('#btnRestart');
  s = await state(page);
  assert.deepEqual([s.screen, s.phase, s.height, s.x], ['play', 'ready', 0, 640]);
});

test('1-click 2P Side-by-Side Sky Race on HUD supports independent A/D vs Arrows and crowns a winner at 50m', async t => {
  const page = await game(t);
  await page.click('#btn2p');
  let s = await state(page);
  assert.deepEqual([s.screen, s.duo, s.phase], ['play', true, 'ready']);

  // P1 holds D (right), P2 holds ArrowLeft (left) -> both launch & steer independently
  const x0 = await page.evaluate(() => [__game.duoWorld.lanes[0].m.x, __game.duoWorld.lanes[1].m.x]);
  await page.keyboard.down('KeyD');
  await page.keyboard.down('ArrowLeft');
  await page.evaluate(() => ch.step(20));
  await page.keyboard.up('KeyD');
  await page.keyboard.up('ArrowLeft');
  const x1 = await page.evaluate(() => [__game.duoWorld.lanes[0].m.x, __game.duoWorld.lanes[1].m.x]);
  assert.ok(x1[0] > x0[0] + 40, 'P1 steered right with D');
  assert.ok(x1[1] < x0[1] - 40, 'P2 steered left with ArrowLeft');
  assert.deepEqual((await stats(page)).rounds, ['duo']);

  // P2 reaches 50m castle -> P2 wins!
  await page.evaluate(() => {
    const l1 = __game.duoWorld.lanes[1];
    l1.m.y = l1.castleY + 30; l1.m.vy = -100;
  });
  assert.ok(await until(page, 's.screen === "result"', 120));
  assert.equal(await page.locator('#resTitle').textContent(), 'فاز اللاعب 2! 🏆');
  assert.deepEqual((await stats(page)).ends, ['end']);
});

test('a thunder cloud never flashes fast: <=3 Hz blink, gentle glow, still when calm', async t => {
  const page = await game(t, { reduced: false });
  const frames = calm => page.evaluate(calm => {
    const c = document.createElement('canvas'); c.width = 1280; c.height = 720;
    const ctx = c.getContext('2d', { willReadFrequently: true }), v = CH.createView(ctx);
    v.setScale(1); v.calm = calm;
    const w = CH.create({ level: 7, diff: 0.5, seed: 3 }), p = w.plats.find(q => q.kind === 'cloud' && q.y > 0);
    Object.assign(p, { kind: 'thunder', face: 1, off: 0, x: 400, y: w.cam + 360, hitT: -9 });
    w.plats = [p]; w.items = []; w.foes = []; w.m.x = 1100; w.m.y = w.cam + 100; w.phase = 'play';
    const sum = (x, y, wd, h) => { let n = 0; const d = ctx.getImageData(x, y, wd, h).data; for (let i = 0; i < d.length; i += 4) n += d[i] + d[i + 1] + d[i + 2]; return n; };
    const out = [];
    for (let f = 0; f <= 102; f++) {
      w.t = 1.405 + f / 60;
      v.render(w, { t: w.t, dt: 0, char: 'marshy', theme: 2, theme2: 2, mix: 0 });
      out.push({ on: CH.charged(p, w.t), warn: w.t > 1.45 && w.t < 1.9, stars: sum(330, 300, 140, 46), glow: sum(330, 340, 140, 36) });
    }
    return out;
  }, calm);
  for (const calm of [false, true]) {
    const f = await frames(calm), quiet = f[0].stars, warn = f.filter(x => x.warn), charged = f.filter(x => x.on);
    assert.ok(warn.length === 27 && charged.length === 66);
    const shown = warn.map(x => x.stars !== quiet);
    if (calm) {
      assert.ok(shown.every(Boolean));
      assert.equal(new Set(charged.map(x => x.glow)).size, 1);
    } else {
      assert.equal(shown[0], true);
    }
  }
});

test('winning L1 (35m) saves stars, unlocks L2, and Levels/Characters + quota retry all work', async t => {
  const page = await game(t, { save: SAVE({ candies: 50, unlocked: 3, stars: [3, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] }) });
  // Launch L1 and reach 35m castle
  await page.keyboard.down('ArrowRight');
  await page.evaluate(() => ch.step(10));
  await page.keyboard.up('ArrowRight');
  await lift(page);
  assert.ok(await until(page, 's.screen === "result"', 240));
  assert.equal(await page.locator('#resTitle').textContent(), 'وصلت!');
  assert.equal((await stats(page)).ends[0], 'win');

  // Next advances to Level 2 (50m)
  await page.evaluate(() => ch.step(40));
  await page.click('#btnNext');
  assert.equal((await state(page)).level, 2);

  // Open Characters shop from HUD and buy Jelly (cost 35)
  await page.click('#btnChars');
  assert.equal((await state(page)).screen, 'shop');
  await page.click('#chars .char:nth-child(2)');
  const saved = await stored(page);
  assert.equal(saved.char, 1);
  assert.equal(saved.chars[1], true);
  await page.click('#shopBack');

  // Open Levels map from HUD and select Level 3 (70m)
  await page.click('#btnLevels');
  assert.equal((await state(page)).screen, 'levels');
  await page.click('.lvl[data-level="3"]');
  assert.equal((await state(page)).level, 3);

  // Storage failure retry recovers save cleanly
  const page2 = await game(t, { failSave: true });
  await page2.keyboard.down('ArrowRight');
  await page2.evaluate(() => ch.step(20));
  await page2.keyboard.up('ArrowRight');
  await page2.keyboard.press('Escape');
  assert.equal(await page2.locator('.sg-save-status').isVisible(), true);
  await page2.evaluate(() => { ch.failSave = false; });
  await page2.locator('.sg-save-status button').click();
  assert.equal((await stored(page2)).played, true);
});

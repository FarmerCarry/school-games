// Desk Karts 3D (3-Lane Desk Dash Kart) Playwright Chromium browser tests.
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

const SAVE = (extra = {}) => ({
  v: 4,
  coins: 0,
  bestScore: 0,
  body: 0,
  paint: 0,
  bodies: [1, 0, 0, 0],
  paints: [1, 1, 0, 0, 0, 0],
  tracks: Array.from({ length: 3 }, () => ({ stars: 0, bestScore: 0, bestTime: 0, bestPlace: 0 })),
  ...extra
});

async function openGame(t, { save, dda = 0.20, reducedMotion = 'reduce', size = [1280, 720] } = {}) {
  const ctx = await browser.newContext({ viewport: { width: size[0], height: size[1] }, reducedMotion });
  const errors = [], requests = [];
  ctx.on('page', page => {
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  });
  ctx.on('request', r => { if (!r.url().startsWith(server.origin + '/')) requests.push(r.url()); });
  t.after(async () => {
    await ctx.close();
    assert.deepEqual(errors, [], 'no console or page errors');
    assert.deepEqual(requests, [], 'no external network requests');
  });

  await ctx.addInitScript(({ save, dda }) => {
    if (location.protocol !== 'http:') return;
    if (!sessionStorage.getItem('dk4-seeded')) {
      sessionStorage.setItem('dk4-seeded', '1');
      if (save !== undefined) {
        localStorage.setItem('sg:desk-karts:save4', typeof save === 'string' ? save : JSON.stringify(save));
      }
    }
    let kit;
    const dk = window.dk = { rounds: [], ends: [], results: [], failSave: false, audioStarts: 0 };
    const origStart = window.AudioScheduledSourceNode && window.AudioScheduledSourceNode.prototype.start;
    if (origStart) {
      window.AudioScheduledSourceNode.prototype.start = function () {
        dk.audioStarts++;
        return origStart.apply(this, arguments);
      };
    }
    Object.defineProperty(window, 'Kit', {
      configurable: true,
      get: () => kit,
      set(value) {
        kit = value;
        kit.loop = (update, render) => {
          dk.step = (n = 1) => { for (let i = 0; i < n; i++) { update(1 / 60); render(0); } };
          dk.run = (n = 1) => { for (let i = 0; i < n; i++) update(1 / 60); render(0); };
          dk.sim = (n = 1) => { for (let i = 0; i < n; i++) update(1 / 60); };
          return { stop() {} };
        };
        const make = kit.dda;
        kit.dda = (slug, opts) => {
          const control = make.call(kit, slug, Object.assign({}, opts, { start: dda }));
          const origResult = control.result;
          control.result = outcome => { dk.results.push(outcome); return origResult.call(control, outcome); };
          return control;
        };
        const origRound = kit.stats.round, origEnd = kit.stats.end;
        kit.stats.round = id => { dk.rounds.push(id); return origRound.call(kit.stats, id); };
        kit.stats.end = function (outcome, score) {
          dk.ends.push({ outcome, score, argc: arguments.length });
          return origEnd.apply(kit.stats, arguments);
        };
      }
    });
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key) {
      if (key === 'sg:desk-karts:save4' && window.dk && window.dk.failSave) {
        throw new DOMException('Full storage fixture', 'QuotaExceededError');
      }
      return write.apply(this, arguments);
    };
  }, { save, dda });

  const page = await ctx.newPage();
  await page.goto(`${server.origin}/games/desk-karts/classic.html`, { timeout: 90000 });
  await page.waitForFunction(() => window.__game && window.dk && window.dk.step, null, { timeout: 25000 });
  return page;
}

const state = page => page.evaluate(() => __game.state);
const step = (page, n = 1) => page.evaluate(n => dk.step(n), n);
const run = (page, n = 1) => page.evaluate(n => dk.run(n), n);
const stored = page => page.evaluate(() => {
  const raw = localStorage.getItem('sg:desk-karts:save4');
  return raw ? JSON.parse(raw) : null;
});

test('zero-title instant Track 1 launch, deferred round, 3-lane switching, auto-drift, pause freeze (0 redraws) & restart', async t => {
  const page = await openGame(t, { size: [1100, 620] });

  const boot = await page.evaluate(() => ({
    st: __game.state,
    rounds: dk.rounds,
    audio: dk.audioStarts,
    scrollX: document.documentElement.scrollWidth <= window.innerWidth,
    scrollY: document.documentElement.scrollHeight <= window.innerHeight
  }));
  assert.equal(boot.st.screen, 'play');
  assert.equal(boot.st.id, '1-1');
  assert.equal(boot.st.started, false);
  assert.equal(boot.st.p1Dist, 0);
  assert.equal(boot.st.laps, 1);
  assert.deepEqual(boot.rounds, [], 'no ghost round before input');
  assert.equal(boot.audio, 0, 'zero idle audio on starting grid');
  assert.equal(boot.scrollX && boot.scrollY, true, 'fits 1100x620 with zero scrollbars');

  // Top-left (3, 3) unlock click & F2 do NOT launch race
  await page.keyboard.press('F2');
  await page.mouse.click(3, 3);
  await step(page, 10);
  assert.equal((await state(page)).started, false);
  assert.deepEqual(await page.evaluate(() => dk.rounds), []);

  // ArrowRight switches lane & launches race + deferred Kit.stats.round('t1-1')!
  await page.keyboard.press('ArrowRight');
  await run(page, 20);
  let st = await state(page);
  assert.equal(st.started, true);
  assert.equal(st.lane, 1);
  assert.ok(st.p1Dist > 3);
  assert.deepEqual(await page.evaluate(() => dk.rounds), ['t1-1']);

  // Space triggers Turbo Dash when item slot empty
  await page.keyboard.press('Space');
  await run(page, 6);
  st = await state(page);
  assert.ok(st.karts[0].boostT > 0.2, 'Space triggers Turbo Dash');

  // Auto-drift engages automatically on sweeping corner without Shift!
  let sawAutoDrift = false;
  for (let i = 0; i < 45; i++) {
    await run(page, 15);
    if ((await state(page)).karts[0].drifting) { sawAutoDrift = true; break; }
  }
  assert.equal(sawAutoDrift, true, 'auto-drift engages smoothly around curves');

  // Pause freezes simulation, stops redraws, and stays silent
  await page.click('#btnPause');
  await step(page, 2);
  const pausedA = await state(page);
  const a0 = await page.evaluate(() => dk.audioStarts);
  assert.equal(pausedA.screen, 'pause');
  await step(page, 40);
  const pausedB = await state(page);
  assert.equal(pausedB.worldTime, pausedA.worldTime, 'worldTime frozen');
  assert.equal(pausedB.p1Dist, pausedA.p1Dist, 'p1Dist frozen');
  assert.equal(pausedB.draws, pausedA.draws, 'zero redundant redraws while paused');
  assert.equal(await page.evaluate(() => dk.audioStarts), a0, 'zero audio while paused');

  // Restart resets cleanly to starting grid
  await page.click('#btnRestart');
  await step(page, 4);
  const r = await state(page);
  assert.equal(r.screen, 'play');
  assert.equal(r.started, false);
  assert.equal(r.p1Dist, 0);
  assert.equal(r.lane, 0);
});

test('full 1-lap sprint records stars, coins, DDA result & Kit.stats.end and persists across reload', async t => {
  const page = await openGame(t, { save: SAVE({ coins: 20 }), dda: 0.15 });
  await page.keyboard.press('Space');
  await run(page, 4);

  // Fast-forward cleanly across the 1-lap sprint avoiding erasers
  await page.evaluate(() => {
    const w = __game.world, E = window.DeskKartsEngine;
    for (let f = 0; f < 60 * 42 && !w.finished; f++) {
      const k = w.karts[0];
      let targetLane = k.lane;
      for (const er of w.erasers) {
        const ds = E.wrapDelta(er.s - k.s, w.L.len);
        if (ds > 2 && ds < 18 && er.lane === k.lane) targetLane = k.lane === 0 ? 1 : 0;
      }
      if (targetLane !== k.lane) {
        window.dispatchEvent(new KeyboardEvent('keydown', { code: targetLane > k.lane ? 'ArrowRight' : 'ArrowLeft' }));
      }
      if (k.item || k.dashCd <= 0) {
        window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }));
      }
      dk.sim(4);
    }
    dk.run(1);
  });

  const st = await state(page);
  assert.equal(st.screen, 'result');
  assert.equal(st.finished, true);
  assert.ok(st.save.coins > 20, 'earned coins');
  assert.ok(st.save.tracks[0].stars >= 1, 'earned track stars');

  const tele = await page.evaluate(() => ({ results: dk.results, ends: dk.ends }));
  assert.equal(tele.results.length, 1, 'reported 1 DDA outcome');
  assert.equal(tele.ends[tele.ends.length - 1].outcome, 'win');

  const savedBefore = await stored(page);
  assert.equal(savedBefore.v, 4);
  assert.ok(savedBefore.bestScore > 0);

  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => window.__game && window.dk.step, null, { timeout: 25000 });
  const afterReload = await state(page);
  assert.equal(afterReload.save.coins, savedBefore.coins);
  assert.equal(afterReload.save.bestScore, savedBefore.bestScore);
});

test('non-blocking HUD track tabs switch all 3 worlds, 1-click 2P same-camera duel works, and garage quota retry recovers', async t => {
  const page = await openGame(t, { save: SAVE({ coins: 120 }) });

  // Switch directly to Track 3 via HUD tab
  await page.locator('.tab-btn[data-track="2"]').click();
  await step(page, 4);
  assert.equal((await state(page)).id, '1-3');

  // Garage quota failure & retry recovery
  await page.click('#btnGarage');
  await page.evaluate(() => { dk.failSave = true; });
  await page.locator('#bodyGrid .shop-item').nth(1).click();
  await page.waitForSelector('.sg-save-status:not([hidden])');
  await page.evaluate(() => { dk.failSave = false; });
  await page.locator('.sg-save-status button').click();
  const savedAfter = await stored(page);
  assert.equal(savedAfter.body, 1);
  assert.equal(savedAfter.coins, 70);
  await page.click('#btnGarageBack');

  // 1-click 2P toggle in HUD: same-camera 3D follow with P1 (A/D + W) & P2 (Arrows + Up)
  await page.click('#btnDuo');
  await step(page, 4);
  let st = await state(page);
  assert.equal(st.duo, true);
  assert.equal(st.cam.singleCam, true, '2P uses crisp single follow camera');

  await page.keyboard.press('KeyD');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('KeyW');
  await page.keyboard.press('ArrowUp');
  await run(page, 20);
  st = await state(page);
  assert.equal(st.started, true);
  assert.equal(st.karts[0].lane, 0, 'P1 shifted from -1 to 0 with D');
  assert.equal(st.karts[1].lane, 0, 'P2 shifted from +1 to 0 with ArrowLeft');
  assert.ok(st.karts[0].boostT > 0 && st.karts[1].boostT > 0, 'both players triggered action boosts');
});

test('caps DPR <= 1.25 via Kit.gfx and fails gracefully with Kit.fail(..., "webgl") when WebGL is unavailable', async t => {
  // 1) DPR cap check at 2x display scale
  const dprCtx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 });
  t.after(() => dprCtx.close());
  const dprPage = await dprCtx.newPage();
  await dprPage.goto(`${server.origin}/games/desk-karts/classic.html?hq`, { waitUntil: 'load' });
  await dprPage.waitForFunction(() => !!window.__game, null, { timeout: 25000 });
  const cw = await dprPage.evaluate(() => document.getElementById('scene').width);
  assert.ok(cw <= 1280 * 1.25 + 2, `WebGL backing width respects <= 1.25 DPR cap (got ${cw})`);

  // 2) Graceful WebGL unavailability fallback
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  t.after(() => ctx.close());
  const page = await ctx.newPage();
  await page.addInitScript(() => {
    const orig = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type) {
      if (type && /webgl/i.test(type)) return null;
      return orig.apply(this, arguments);
    };
    let kit;
    window.__sgFails = [];
    Object.defineProperty(window, 'Kit', {
      configurable: true,
      get: () => kit,
      set(v) {
        kit = v;
        const origFail = kit.fail;
        kit.fail = (err, kind) => {
          window.__sgFails.push({ err: String(err), kind });
          return origFail.call(kit, err, kind);
        };
      }
    });
  });
  await page.goto(`${server.origin}/games/desk-karts/classic.html`, { waitUntil: 'load' });
  await page.waitForFunction(() => !document.getElementById('scrError').hidden, null, { timeout: 10000 });
  const res = await page.evaluate(() => ({
    errVisible: !document.getElementById('scrError').hidden,
    hudHidden: document.getElementById('hud').hidden,
    fails: window.__sgFails
  }));
  assert.equal(res.errVisible, true, 'shows Arabic WebGL fallback screen');
  assert.equal(res.hudHidden, true, 'hides HUD on WebGL failure');
  assert.ok(res.fails.some(f => f.kind === 'webgl'), 'reports webgl kind to Kit.fail');
});


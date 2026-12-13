import assert from 'node:assert/strict';
import fs from 'node:fs';
import { after, before, test } from 'node:test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChromium } from '../browser.mjs';
import { startTestServer } from '../test-server.mjs';
import { clickControl } from '../ui-input.mjs';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const root = process.env.SG_ROOT ? path.resolve(repo, process.env.SG_ROOT) : repo;
const solutionsSource = fs.readFileSync(path.join(repo, 'games/troll-level/solutions.js'), 'utf8');
let browser, server;

before(async () => {
  server = await startTestServer(root);
  browser = await launchChromium();
});
after(async () => {
  if (browser) await browser.close();
  await server?.close();
});

// The game's loop is stepped by hand (update + render), so the checks do not
// depend on how fast the software renderer draws frames. stepGame(n, true)
// renders only the last of the n frames.
async function game(t, options = {}) {
  const context = await browser.newContext({ viewport: { width: 1366, height: 768 }, ...options });
  const page = await context.newPage(), errors = [];
  page.on('pageerror', error => errors.push(error.message));
  t.after(async () => { await context.close(); assert.deepEqual(errors, []); });
  await page.addInitScript(solutionsSource);
  await page.addInitScript(() => {
    let kit;
    Object.defineProperty(window, 'Kit', { configurable: true, get: () => kit, set(value) {
      kit = value;
      kit.loop = (update, render) => {
        window.stepGame = (n = 1, drawLast = false) => {
          for (let i = 0; i < n; i++) { update(1 / 60); if (!drawLast || i === n - 1) render(0); }
        };
        return { stop() {} };
      };
    } });
  });
  await page.goto(`${server.origin}/games/troll-level/`);
  await page.waitForFunction(() => window.__game && window.stepGame);
  return page;
}
const where = page => page.evaluate(() => `${__game.mode}:${__game.level}`);

test('Continue moves on past a skipped level instead of sending the player back', async t => {
  const page = await game(t);
  await clickControl(page, '#btn-play');
  assert.equal(await where(page), 'play:0');
  await page.evaluate(() => __game.setDeaths(10));
  await clickControl(page, '#btn-pause');
  await page.locator('#btn-skip').click();
  assert.equal(await where(page), 'play:1');
  await clickControl(page, '#btn-pause');
  await page.locator('#btn-p-menu').click();
  await page.reload();
  await page.waitForFunction(() => window.__game && window.stepGame);
  await clickControl(page, '#btn-play');
  assert.equal(await where(page), 'play:1', 'the skipped level stays in the level select');
});

test('saves from before the new worlds continue into them, and the new levels play through to the end', async t => {
  const page = await game(t);
  // A save from each earlier size of the game: back then the last level was the last to unlock.
  const oldSave = n => page.evaluate(n => {
    const set = (key, value) => localStorage.setItem('sg:troll-level:' + key, JSON.stringify(value));
    set('best', Array(n).fill(0)); set('stars', Array(n).fill(3)); set('unl', n - 1); set('last', n - 1); set('ended', true);
  }, n);
  // A player part-way through the old 30 levels keeps those stars and is not pushed into the new worlds.
  await page.evaluate(() => {
    const set = (key, value) => localStorage.setItem('sg:troll-level:' + key, JSON.stringify(value));
    const best = Array(30).fill(null), stars = Array(30).fill(null);
    for (let i = 0; i < 8; i++) { best[i] = i; stars[i] = i % 3 + 1; }
    set('best', best); set('stars', stars); set('unl', 9); set('last', 7); set('total', 42); set('skin', 'blob');
  });
  await page.reload();
  await page.waitForFunction(() => window.__game && window.stepGame);
  assert.deepEqual(await page.evaluate(() => [__game.save.unl, __game.save.last, __game.save.total, __game.save.best.slice(0, 10), __game.save.stars.slice(0, 10)]),
    [9, 7, 42, [0, 1, 2, 3, 4, 5, 6, 7, null, null], [1, 2, 3, 1, 2, 3, 1, 2, null, null]],
    'a half-finished 30-level save keeps its progress');
  assert.equal(await page.locator('#t-levels').textContent(), '8/100');
  assert.equal(await page.locator('#t-stars').textContent(), '15');
  for (const n of [24, 30]) {
    await oldSave(n);
    await page.reload();
    await page.waitForFunction(() => window.__game && window.stepGame);
    assert.equal(await page.evaluate(() => __game.save.unl), n, `beating level ${n} unlocks level ${n + 1}`);
    assert.equal(await page.locator('#t-levels').textContent(), `${n}/100`);
    assert.equal(await page.locator('#t-stars-max').textContent(), '/300');
    assert.equal(await page.locator('#btn-play').textContent(), 'تابع!');
    await clickControl(page, '#btn-play');
    assert.equal(await where(page), `play:${n}`, `Continue opens level ${n + 1}`);
  }
  // Each level from the space world onward is won through the real game loop (sounds, HUD and traps included).
  for (let i = 24; i < 100; i++) {
    await page.evaluate(i => { __game.start(i); __game.solve(); }, i);
    await page.evaluate(() => { for (let f = 0; f < 40 && __game.mode === 'play'; f++) stepGame(50, true); });
    assert.equal(await where(page), `win:${i}`, `level ${i + 1} is won by its recorded solution`);
  }
  assert.equal(await page.locator('#w-lvl').textContent(), 'عالم الملك الماكر · المرحلة 100');
  // The win panel scales in over 0.3s from its center, so النهاية! moves until that
  // entrance ends. On a loaded runner the animation stays pending until a frame is
  // drawn; sampling the button then misses it and the match stays on win.
  const next = page.locator('#btn-next');
  await next.waitFor({ state: 'visible', timeout: 5000 });
  assert.equal(await next.isEnabled(), true, '#btn-next must be enabled');
  assert.equal(await page.evaluate(() => {
    const animations = document.querySelector('#scr-win .panel').getAnimations();
    animations.forEach(animation => animation.finish());
    const button = document.getElementById('btn-next');
    const box = button.getBoundingClientRect();
    const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
    return animations.every(animation => animation.effect.getComputedTiming().endTime !== Infinity)
      && box.width > 0 && box.height > 0 && (hit === button || button.contains(hit));
  }), true, 'the win panel entrance has finished and النهاية! can take the click');
  await clickControl(page, '#btn-next');
  assert.equal(await page.evaluate(() => __game.mode), 'end');
  assert.equal(await page.locator('#e-stars').textContent(), '300/300');
  // Finish this finite entrance animation before sampling the button's center. Waiting for it
  // timed out on a loaded CI runner: it stays pending until the compositor draws a frame.
  assert.equal(await page.evaluate(() => {
    const animations = document.querySelector('#scr-end .panel').getAnimations();
    animations.forEach(animation => animation.finish());
    return animations.every(animation => animation.effect.getComputedTiming().endTime !== Infinity);
  }), true, 'the end panel has only finite entrance animations');
  await clickControl(page, '#btn-e-levels');
  assert.equal(await page.locator('#worlds .wrow').count(), 12);
  assert.equal(await page.locator('#worlds .lv:not(.locked)').count(), 100);
});

test('denied saves warn, keep progress in memory and clear only after a full retry', async t => {
  const page = await game(t);
  await page.evaluate(() => {
    window.restoreStorage = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key.startsWith('sg:troll-level:')) throw new DOMException('full', 'QuotaExceededError');
      return window.restoreStorage.call(this, key, value);
    };
  });
  await clickControl(page, '#btn-play');
  const [top, bottom] = await page.evaluate(() => {
    const box = document.querySelector('.sg-save-status').getBoundingClientRect();
    const cv = document.getElementById('cv').getBoundingClientRect(), s = cv.width / 1280;
    return [(box.top - cv.top) / s, (box.bottom - cv.top) / s];
  });
  assert.ok(top > 56 && bottom < 120, `while playing, the warning waits on the ceiling under the HUD, clear of the hint bar (${top}-${bottom})`);
  for (const [width, height] of [[1100, 620], [900, 520]]) {
    await page.setViewportSize({ width, height });
    const gap = await page.evaluate(() => document.querySelector('.sg-save-status').getBoundingClientRect().top
      - document.getElementById('btn-pause').getBoundingClientRect().bottom);
    assert.ok(gap >= 3, `the warning stays clear of the pause button at ${width}x${height} (${gap})`);
  }
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.evaluate(() => { __game.win(); stepGame(120); });
  assert.equal(await page.evaluate(() => __game.mode), 'win');
  assert.equal(await page.locator('.sg-save-status[data-state="failed"]').isVisible(), true);
  assert.equal(await page.evaluate(() => localStorage.getItem('sg:troll-level:unl')), null);
  assert.equal(await page.evaluate(() => __game.save.unl), 1);
  await page.locator('.sg-save-status button').click();
  assert.equal(await page.locator('.sg-save-status[data-state="failed"]').isVisible(), true);
  await page.evaluate(() => { Storage.prototype.setItem = window.restoreStorage; });
  await page.locator('.sg-save-status button').click();
  assert.equal(await page.locator('.sg-save-status[data-state="saved"]').isVisible(), true);
  await page.reload();
  await page.waitForFunction(() => window.__game && window.stepGame);
  assert.deepEqual(await page.evaluate(() => [__game.save.unl, __game.save.stars[0]]), [1, 3]);
});

test('a level is saved when the door is reached, before the win panel opens, and the title demo saves nothing', async t => {
  const page = await game(t);
  const saved = () => page.evaluate(() => ['best', 'stars', 'unl'].map(k => JSON.parse(localStorage.getItem('sg:troll-level:' + k))));
  await page.evaluate(() => {
    // The attract demo on the title reaches its own door after about 9 s.
    for (let f = 0; f < 900; f++) stepGame(1, true);
  });
  assert.deepEqual(await page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('sg:troll-level:'))), []);
  assert.deepEqual(await page.evaluate(() => [__game.mode, __game.save.unl, __game.save.stars[0] || 0]), ['title', 0, 0], 'the demo wins nothing');
  await page.evaluate(() => { __game.start(0); stepGame(150); __game.win(); });
  await page.evaluate(() => { for (let f = 0; f < 120 && __game.player.state !== 'win'; f++) stepGame(1); });
  assert.equal(await page.evaluate(() => __game.mode), 'play', 'the win panel waits 0.9 s');
  const atDoor = await saved();
  assert.deepEqual([atDoor[0][0], atDoor[1][0], atDoor[2]], [0, 3, 1], 'the stars and the next level are stored at the door');
  await page.evaluate(() => stepGame(60));
  assert.equal(await page.evaluate(() => __game.mode), 'win');
  assert.deepEqual([await page.locator('#w-best').textContent(), await page.locator('#w-newbest').isHidden()], ['0', true]);
  assert.deepEqual(await saved(), atDoor, 'the panel only shows the stored result');
});

test('a settled pause stops redrawing until a resize, and reduced motion skips the flash', async t => {
  const page = await game(t);
  await page.evaluate(() => {
    window.draws = 0; window.flashes = 0;
    const ctx = document.getElementById('cv').getContext('2d'), draw = ctx.drawImage, fill = ctx.fillRect;
    ctx.drawImage = function (image) {
      if (image && image.width === 640 && image.height === 360) window.draws++;
      return draw.apply(this, arguments);
    };
    ctx.fillRect = function (x, y, w, h) {
      if (w === 1280 && h === 720 && this.fillStyle === '#ffffff') window.flashes++;
      return fill.apply(this, arguments);
    };
  });
  await clickControl(page, '#btn-play');
  await page.evaluate(() => stepGame(240)); // the intro card and level message finish
  await clickControl(page, '#btn-pause');
  const [paused, later] = await page.evaluate(() => { stepGame(5); const a = draws; stepGame(60); return [a, draws]; });
  assert.ok(paused > 0);
  assert.equal(later, paused, 'a still paused scene is not redrawn every frame');
  await page.setViewportSize({ width: 1100, height: 620 });
  const redrawn = await page.evaluate(() => {
    window.dispatchEvent(new Event('resize'));
    const a = draws; stepGame(10); return draws - a;
  });
  assert.equal(redrawn, 1, 'a resize repaints the paused scene once');
  // The pause panel scales in over 300ms, and a click during that pop can miss the
  // button. Finish the pop here: with nothing else drawing (stepGame replaces the game's
  // own loop), headless Chromium can hold the animation unstarted for seconds.
  await page.evaluate(() => {
    for (const el of document.querySelectorAll('#scr-pause, #scr-pause *')) {
      for (const animation of el.getAnimations()) {
        const timing = animation.effect && animation.effect.getComputedTiming();
        if (timing && timing.iterations !== Infinity) animation.finish();
      }
    }
  });
  await clickControl(page, '#btn-resume');
  assert.equal(await page.evaluate(() => { const a = draws; stepGame(3); return draws - a; }), 3);

  async function dieOnce() {
    await page.keyboard.down('ArrowRight');
    await page.evaluate(() => { for (let i = 0; i < 900 && __game.deaths < 1; i++) stepGame(1); stepGame(2); });
    await page.keyboard.up('ArrowRight');
    assert.equal(await page.evaluate(() => __game.deaths), 1);
  }
  await page.evaluate(() => { Kit.motion.setPreference('reduce'); __game.start(0); });
  await dieOnce();
  assert.equal(await page.evaluate(() => flashes), 0, 'no full-screen flash with reduced motion');
  await page.evaluate(() => { Kit.motion.setPreference('full'); __game.start(0); });
  await dieOnce();
  assert.ok(await page.evaluate(() => flashes) > 0, 'full motion keeps the death flash');
});

test('the baked level canvas is rebaked when its context comes back', async t => {
  const page = await game(t);
  const alpha = await page.evaluate(() => {
    const ctx = document.getElementById('cv').getContext('2d'), draw = ctx.drawImage;
    ctx.drawImage = function (image) {
      if (image && image.width >= 600 && image.height >= 300) window.baked = image;
      return draw.apply(this, arguments);
    };
    __game.start(0); stepGame(1);
    // staticC holds the baked solid tiles (sky is drawn separately from Art.backdrop), so sample the solid floor.
    const floor = () => baked.getContext('2d').getImageData(baked.width >> 1, baked.height - 8, 1, 1).data[3];
    // A same-size width write no longer blanks the bitmap. Shrinking it does,
    // which is the blank a lost context comes back with. The restore handler
    // must paint the level plate again at its real size.
    baked.width = baked.width - 1;
    const lost = floor();
    baked.dispatchEvent(new Event('contextrestored')); stepGame(1);
    return [lost, floor()];
  });
  assert.deepEqual(alpha, [0, 255], 'the level background is painted again');
});

test('after a mouse click on a pause-panel button, P still pauses and resumes and Enter does not click it again', async t => {
  const page = await game(t);
  await clickControl(page, '#btn-play');
  await clickControl(page, '#btn-pause');
  assert.equal(await page.evaluate(() => __game.mode), 'pause');
  await page.evaluate(() => stepGame(10)); // past the short guard after pausing
  // Every pause-panel button leaves the panel (there is no music toggle any more), so the
  // restart button stands in for them: a mouse click must give the keyboard back.
  await page.locator('#btn-restart').click();
  assert.equal(await page.evaluate(() => __game.mode), 'play');
  assert.notEqual(await page.evaluate(() => document.activeElement?.id), 'btn-restart', 'the clicked button gives focus back');
  await page.keyboard.down('ArrowRight');
  await page.evaluate(() => stepGame(30));
  await page.keyboard.up('ArrowRight');
  const moved = await page.evaluate(() => __game.player.x);
  await page.keyboard.press('p');
  await page.evaluate(() => stepGame(1));
  assert.equal(await page.evaluate(() => __game.mode), 'pause', 'P reaches the game after the mouse click');
  await page.evaluate(() => stepGame(10));
  await page.keyboard.press('Enter');
  assert.equal(await page.evaluate(() => __game.player.x), moved, 'Enter does not click the restart button again');
  await page.keyboard.press('p');
  await page.evaluate(() => stepGame(1));
  assert.equal(await page.evaluate(() => __game.mode), 'play');
});

test('Shared-PC fresh period defaults Play to L1 without erasing progress and offers 1-click Resume LX pill', async t => {
  const page = await game(t);
  await page.evaluate(() => {
    const now = Date.now();
    const set = (k, v) => localStorage.setItem('sg:troll-level:' + k, JSON.stringify(v));
    set('best', [0, 0, 1, 0]);
    set('stars', [3, 3, 2, 3]);
    set('unl', 4);
    set('last', 4);
    localStorage.setItem('sg:site:periodStart', String(now));
    localStorage.setItem('sg:troll-level:lastTs', String(now - 3600_000));
  });
  await page.reload();
  await page.waitForFunction(() => window.__game && window.stepGame);
  const titlePill = page.locator('#btnResumeLevel');
  assert.ok(await titlePill.isVisible(), 'Resume LX pill shown on title after fresh period');
  assert.equal((await titlePill.textContent()).trim(), 'تابع المرحلة 5');

  // Play defaults to L1 (index 0) while keeping unlocked levels & HUD Resume pill
  await clickControl(page, '#btn-play');
  assert.equal(await where(page), 'play:0', 'Play starts at L1 on fresh period');
  assert.equal(await page.evaluate(() => __game.save.unl), 4, 'unlocked levels preserved');
  const hudPill = page.locator('#hudResume');
  assert.ok(await hudPill.isVisible(), 'HUD Resume pill visible in L1');
  assert.equal((await hudPill.textContent()).trim(), 'تابع المرحلة 5');

  // 1-click Resume jumps straight to Level 5 (index 4)
  await hudPill.click();
  assert.equal(await where(page), 'play:4', 'Resume pill jumps straight to Level 5');
  assert.equal(await hudPill.isVisible(), false);

  // Same-period reload resumes Level 5 directly without Resume pill
  await page.reload();
  await page.waitForFunction(() => window.__game && window.stepGame);
  assert.equal(await titlePill.isVisible(), false);
  await clickControl(page, '#btn-play');
  assert.equal(await where(page), 'play:4', 'same-period reload resumes saved level directly');
});


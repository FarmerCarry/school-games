import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChromium } from '../browser.mjs';
import { startTestServer } from '../test-server.mjs';
import { clickControl } from '../ui-input.mjs';

const repo = fileURLToPath(new URL('../../', import.meta.url));
let browser, server;
before(async () => {
  server = await startTestServer(path.resolve(repo, process.env.SG_ROOT || '.'));
  browser = await launchChromium();
});
after(async () => {
  await browser?.close();
  await server?.close();
});
async function open(t, slug, options = {}, query = '') {
  const page = await browser.newPage({ viewport: { width: 960, height: 540 }, ...options });
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  t.after(async () => {
    await page.close();
    assert.deepEqual(errors, []);
  });
  await page.goto(server.origin + '/games/' + slug + '/' + query);
  await page.waitForFunction(() => window.__game?.mode === 'title');
  assert.ok(
    await page.evaluate(() => {
      const world = document.querySelector('#world');
      return !!(world.getContext('webgl2') || world.getContext('webgl'));
    })
  );
  return page;
}
test('idle puzzles and a waiting serve sleep and repaint for keyboard input, announcements, resize and resume', async t => {
  for (const slug of ['word-garden', 'merge-2048', 'block-burst', 'ball-storm', 'magic-crayon', 'candy-rope',
    'tic-tac-toe', 'balloon-blast', 'cloud-hop', 'frog-pinball']) {
    const page = await open(t, slug, { reducedMotion: 'reduce' });
    await page.evaluate(() => {
      const world = document.querySelector('#world');
      const gl = world.getContext('webgl2') || world.getContext('webgl');
      const clear = gl.clear.bind(gl);
      window.colourClears = 0;
      gl.clear = mask => {
        if (mask & gl.COLOR_BUFFER_BIT) window.colourClears++;
        clear(mask);
      };
    });
    await clickControl(page, '#btnPlay');
    const notice = page.locator('#notice');
    await page.waitForFunction(() => __game.state.elapsed > 1 && document.querySelector('#notice').textContent);
    assert.equal(await notice.getAttribute('aria-atomic'), 'true');
    const initial = await notice.textContent();
    const draws = () => page.evaluate(() => window.colourClears);
    const repaint = before => page.waitForFunction(n => window.colourClears > n, before);
    const idle = await draws();
    await page.waitForTimeout(360);
    assert.equal(await draws(), idle, slug + ' holds a static frame');
    if (slug === 'ball-storm') {
      await page.keyboard.down('ArrowLeft');
      await page.waitForFunction(() => __game.state.x < -0.1);
      await page.keyboard.up('ArrowLeft');
    } else if (slug === 'frog-pinball') {
      await page.keyboard.press('Space');
      await page.waitForFunction(() => __game.state.rolling && __game.state.done > 0);
    } else if (slug === 'cloud-hop') {
      await page.keyboard.press('Space');
      await page.waitForFunction(() => __game.state.done === 1 && document.querySelector('#notice').textContent.includes('النجوم 1'));
    } else if (slug === 'balloon-blast') {
      await page.keyboard.press('Space');
      await page.waitForFunction(() => __game.state.placed === 1 && document.getElementById('notice').textContent.includes('الحمراء'));
    } else if (slug === 'tic-tac-toe') {
      await page.keyboard.press('ArrowRight');
      await page.waitForFunction(() => document.getElementById('notice').textContent.includes('العمود 2'));
      await page.keyboard.press('Enter');
      await page.waitForFunction(() => __game.state.moves === 2 && document.getElementById('notice').textContent.includes('دور إكس'));
      await page.keyboard.press('Enter');
      await page.waitForFunction(() => document.getElementById('notice').textContent.includes('مشغول'));
      const blocked = await draws();
      await page.waitForFunction(() => !document.getElementById('notice').textContent.includes('مشغول'));
      await repaint(blocked);
      assert.equal(await page.evaluate(() => __game.state.moves), 2);
    } else {
      await page.keyboard.press('ArrowLeft');
      if (slug === 'merge-2048') await page.keyboard.press('ArrowRight');
    }
    await repaint(idle);
    if (slug !== 'ball-storm') assert.notEqual(await notice.textContent(), initial);
    if (slug === 'word-garden') {
      assert.match(await notice.textContent(), /الخيار 1/);
      const beforeHint = await draws();
      await page.waitForFunction(() => document.querySelector('#notice').textContent.includes('النحلة'));
      await repaint(beforeHint);
    } else if (slug === 'merge-2048') {
      await page.keyboard.press('z');
      await page.waitForFunction(() => document.querySelector('#notice').textContent.endsWith('2'));
      await page.waitForTimeout(1100);
    }
    const sized = await draws();
    await page.setViewportSize({ width: 768, height: 432 });
    await repaint(sized);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => __game.mode === 'paused');
    const paused = await draws();
    await clickControl(page, '#btnResume');
    await repaint(paused);
    await page.waitForFunction(() => document.querySelector('#notice')?.textContent === __game.state.announcement);
    if (slug === 'ball-storm') {
      const beforeLaunch = await draws();
      await page.keyboard.press('Space');
      await page.waitForFunction(() => __game.state.launches === 1 && document.querySelector('#notice').textContent.includes('انطلقت'));
      await repaint(beforeLaunch);
    }
  }
});

test('stars survive a reload, continue opens the next stage and the original is still available', async (t) => {
  const page = await open(t, 'candy-rope');
  await clickControl(page, '#btnPlay');
  await page.keyboard.press('Space');
  await page.waitForFunction(() => __game.mode === 'result');
  assert.equal(await page.locator('.rating').getAttribute('aria-label'), '3 نجوم');
  await clickControl(page, '#next');
  assert.equal(await page.evaluate(() => __game.state.level), 2);
  await page.reload();
  await page.waitForFunction(() => window.__game?.mode === 'title');
  assert.equal(await page.evaluate(() => __game.level), 2);
  await clickControl(page, '#map');
  assert.match(await page.locator('#level0').getAttribute('aria-label'), /3 نجوم/);
  await clickControl(page, '#level5');
  assert.equal(await page.evaluate(() => __game.state.level), 6);
  await page.keyboard.press('Escape');
  await clickControl(page, '#home');
  await page.locator('.original').click();
  await page.waitForURL('**/classic.html');
  await page.waitForFunction(() => typeof window.__game?.info === 'function');
});
test('two-player racing gives arrows to the second player and restores the full viewport for solo', async (t) => {
  const page = await open(t, 'egg-rush', { viewport: { width: 850, height: 480 } }, '?hq');
  await page.evaluate(() => {
    const canvas = document.querySelector('#world');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    const viewport = gl.viewport.bind(gl);
    gl.viewport = (x, y, w, h) => {
      if (x > 0) window.rightView = [x, y, w, h];
      viewport(x, y, w, h);
    };
  });
  await clickControl(page, '#duo');
  await page.keyboard.down('ArrowUp');
  await page.waitForFunction(() => __game.state.racers[1].travel > 4);
  await page.keyboard.up('ArrowUp');
  const [first, second] = await page.evaluate(() => __game.state.racers.map(a => a.travel));
  assert.ok(second > first);
  const rightView = await page.evaluate(() => {
    const canvas = document.querySelector('#world');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    const [x, y, w, h] = window.rightView;
    return x === Math.floor(gl.drawingBufferWidth / 2) && x + w === gl.drawingBufferWidth &&
      y === 0 && h === gl.drawingBufferHeight;
  });
  assert.ok(rightView, 'both views together cover the drawing buffer');
  await page.keyboard.press('Escape');
  await clickControl(page, '#home');
  await clickControl(page, '#btnPlay');
  await page.waitForFunction(() => __game.mode === 'play' && __game.state.elapsed > 0.2);
  const state = await page.evaluate(() => {
    const canvas = document.querySelector('#world');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    const [x, y, w, h] = gl.getParameter(gl.VIEWPORT);
    return {
      solo: __game.state.racers.length === 1,
      clipped: gl.isEnabled(gl.SCISSOR_TEST),
      full: !x && !y && w === gl.drawingBufferWidth && h === gl.drawingBufferHeight
    };
  });
  assert.deepEqual(state, { solo: true, clipped: false, full: true });
});
test('dragging a bridge on the actual scene gets the truck across the gap', async (t) => {
  const page = await open(t, 'magic-crayon');
  await clickControl(page, '#btnPlay');
  const [from, to] = await page.evaluate(() => [-5, 5].map((x) => window.__game.project(x, 0, 0)));
  await page.mouse.move(...from);
  await page.mouse.down();
  await page.mouse.move(...to, { steps: 8 });
  await page.mouse.up();
  assert.equal(await page.evaluate(() => __game.state.strokes), 1);
  await page.keyboard.press('Space');
  await page.waitForFunction(() => __game.mode === 'result');
  assert.equal(await page.locator('#next').count(), 1);
});
test('all three seats can move out of their spawn independently in a local match', async (t) => {
  const page = await open(t, 'tank-splat');
  await clickControl(page, '#trio');
  const x = () => page.evaluate(() => __game.state.people.map((p) => p.x));
  const initial = await x();
  for (const key of ['KeyD', 'ArrowLeft', 'KeyJ']) await page.keyboard.down(key);
  await page.waitForFunction(
    (start) => __game.state.people.every((p, i) => Math.abs(p.x - start[i]) > 0.28),
    initial
  );
  for (const key of ['KeyD', 'ArrowLeft', 'KeyJ']) await page.keyboard.up(key);
  const moved = await x();
  assert.ok(moved[0] > initial[0] && moved[1] < initial[1] && moved[2] < initial[2]);
});

test('the menu continues an earned stage and the picker, pause and resume work from the keyboard', async (t) => {
  const page = await open(t, 'candy-rope');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Space');
  await page.waitForFunction(() => __game.mode === 'result');
  await clickControl(page, '#home');
  assert.equal(await page.evaluate(() => __game.level), 2);
  assert.match(await page.locator('#btnPlay').innerText(), /2/);
  await clickControl(page, '#map');
  const focused = () => page.evaluate(() => document.activeElement.id);
  assert.equal(await focused(), 'level1');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowRight');
  assert.equal(await focused(), 'level5');
  await page.keyboard.press('Enter');
  assert.equal(await page.evaluate(() => __game.state.level), 6);
  await page.keyboard.press('Escape');
  assert.equal(await focused(), 'dialogTitle');
  assert.ok(await page.locator('.key-guide kbd').count());
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(() => __game.mode), 'play');
});

test('a lost WebGL context pauses a round and restoration leaves it ready for explicit resume', async (t) => {
  const page = await open(t, 'cloud-hop');
  await clickControl(page, '#btnPlay');
  const supported = await page.evaluate(() => {
    const world = document.querySelector('#world');
    const gl = world.getContext('webgl2') || world.getContext('webgl');
    const loss = gl.getExtension('WEBGL_lose_context');
    if (!loss) return false;
    world.addEventListener(
      'webglcontextlost',
      () => {
        setTimeout(() => loss.restoreContext(), 100);
      },
      { once: true }
    );
    world.addEventListener(
      'webglcontextrestored',
      () => {
        window.restored = true;
      },
      { once: true }
    );
    loss.loseContext();
    return true;
  });
  if (!supported) return t.skip('WEBGL_lose_context unavailable');
  await page.waitForFunction(() => window.restored, null, { timeout: 6000 });
  assert.equal(await page.evaluate(() => __game.mode), 'paused');
  const elapsed = await page.evaluate(() => __game.state.elapsed);
  await clickControl(page, '#btnResume');
  await page.waitForFunction((start) => __game.state.elapsed > start && __game.mode === 'play', elapsed);
  await page.keyboard.press('Space');
  await page.waitForFunction(() => __game.state.y > 0.25);
});

test('tapping the first three Cloud Hop rings on a tablet earns all center bonuses', async (t) => {
  const page = await open(t, 'cloud-hop', { hasTouch: true, viewport: { width: 800, height: 450 } });
  await page.tap('#btnPlay');
  for (let i = 1; i <= 3; i++) {
    const [x, y] = await page.evaluate((i) => {
      const pos = __game.project(Math.sin(i * 1.3) * (i === 1 ? 1.15 : 1.98), i * 0.48, -4 * i);
      return [pos[0] * innerWidth / 960, pos[1] * innerHeight / 540];
    }, i);
    await page.touchscreen.tap(x, y);
    await page.waitForFunction((i) => __game.state.done === i || __game.state.life < 3, i);
    assert.equal(await page.evaluate(() => __game.state.life), 3);
  }
  assert.equal(await page.evaluate(() => __game.state.score), 78);
});

test('a weak tablet kick hits the wall and a cancelled touch never shoots', async (t) => {
  const page = await open(t, 'free-kick', { hasTouch: true, viewport: { width: 800, height: 450 } });
  await page.tap('#btnPlay');
  await page.waitForFunction(() => __game.state.elapsed > 0.1);
  const point = await page.evaluate(() => {
    const [x, y] = __game.project(0, 0.6, -6);
    return { x: x * innerWidth / 960, y: y * innerHeight / 540 };
  });
  const session = await page.context().newCDPSession(page);
  await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
  await page.waitForFunction(() => __game.state.charge > 0.2);
  await session.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
  await page.waitForFunction(() => __game.state.charge === 0);
  assert.equal(await page.evaluate(() => __game.state.shots), 0);
  await page.touchscreen.tap(point.x, point.y);
  await page.waitForFunction(() => __game.state.outcome === 'wall');
  assert.deepEqual(await page.evaluate(() => [__game.state.shots, __game.state.life]), [1, 3]);
});

test('Egg Rush jumps on a tap and ends its sprint on touch release', async (t) => {
  const page = await open(t, 'egg-rush', { hasTouch: true, viewport: { width: 800, height: 450 } });
  await page.tap('#btnPlay');
  const session = await page.context().newCDPSession(page);
  await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 400, y: 310 }] });
  await page.waitForFunction(() => __game.state.racers[0].h > 0.5);
  await page.waitForFunction(() => __game.state.racers[0].speed > 11.1);
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForFunction(() => !__game.state.racers[0].sprinting && !__game.state.racers[0].h);
  await page.touchscreen.tap(400, 310);
  await page.waitForFunction(() => __game.state.racers[0].h > 0.5);
});

async function tabletRound(t, slug) {
  const page = await open(t, slug, { hasTouch: true, viewport: { width: 800, height: 450 } });
  const session = await page.context().newCDPSession(page);
  const touch = (type, x, y) => session.send('Input.dispatchTouchEvent', {
    type: 'touch' + type, touchPoints: x == null ? [] : [{ x, y }]
  });
  await page.tap('#btnPlay');
  await page.waitForFunction(() => __game.state.elapsed > 0.1);
  return { page, touch };
}

test('small game frames accept taps outside the visible pause and sound discs', async (t) => {
  // The smallest embedded stage in a 320px portal is 292 by 164.
  const page = await open(t, 'merge-2048', { hasTouch: true, viewport: { width: 292, height: 164 } });
  await page.tap('#btnPlay');
  await page.waitForSelector('#btnPause');
  const muted = await page.evaluate(() => Kit.audio.muted);
  await page.touchscreen.tap(257, 33);
  await page.waitForFunction(value => Kit.audio.muted !== value, muted);
  await page.touchscreen.tap(35, 33);
  await page.waitForFunction(() => __game.mode === 'paused');
  assert.equal(await page.evaluate(() => __game.state.moves), 0);
  await page.tap('#btnResume');
  await page.waitForFunction(() => __game.mode === 'play');
});

test('Paint Tanks touch drag and cancellation do not fire, a tap fires once', async (t) => {
  const { page, touch } = await tabletRound(t, 'tank-splat');
  await touch('Start', 400, 250);
  await touch('Move', 510, 250);
  await page.waitForFunction(() => __game.state.people[0].x > 1);
  await touch('End');
  await touch('Start', 420, 230);
  await touch('Cancel');
  assert.equal(await page.evaluate(() => __game.state.fired), 0);
  await page.touchscreen.tap(100, 180);
  await page.waitForFunction(() => __game.state.fired === 1);
});

test('a Desk Karts drift charges turbo without using the collected plane', async t => {
  const { page, touch } = await tabletRound(t, 'desk-karts');
  await page.waitForFunction(() => __game.state.racers[0].ammo === 1);
  await touch('Start', 400, 190);
  await touch('Move', 604, 300);
  await page.waitForFunction(() => __game.state.racers[0].energy > 0.3);
  await touch('End');
  await page.waitForFunction(() => __game.state.racers[0].boost > 0);
  assert.equal(await page.evaluate(() => __game.state.racers[0].ammo), 1);
  await page.touchscreen.tap(400, 300);
  assert.equal(await page.evaluate(() => __game.state.racers[0].ammo), 0);
});

test('Neon Slope separates steering drags from jump taps', async (t) => {
  const { page, touch } = await tabletRound(t, 'neon-slope');
  await page.touchscreen.tap(130, 309);
  await page.waitForFunction(() => __game.state.racers[0].h > 0.5);
  assert.equal(await page.evaluate(() => __game.state.racers[0].x), 0);
  await page.waitForFunction(() => !__game.state.racers[0].h);
  await touch('Start', 400, 300);
  await touch('Move', 560, 300);
  await page.waitForFunction(() => __game.state.racers[0].x > 0.65);
  await touch('End');
  assert.equal(await page.evaluate(() => __game.state.racers[0].h), 0);
});

test('Neon Slope can jump while steering, change direction and cancel both fingers', async t => {
  const page = await open(t, 'neon-slope', { hasTouch: true, reducedMotion: 'reduce' });
  const touch = await multiTouch(page);
  await page.tap('#btnPlay');
  await touch('Start', [480, 320]);
  await touch('Move', [657, 320]);
  await page.waitForFunction(() => __game.state.racers[0].x > 1);
  await touch('Start', [657, 320], [210, 377]);
  await page.waitForFunction(() => __game.state.racers[0].h > 0.5);
  assert.ok(await page.evaluate(() => __game.state.racers[0].x > 1));
  await touch('Move', [295, 320], [210, 377]);
  await page.waitForFunction(() => __game.state.racers[0].x < 0);
  await touch('Cancel');
  await page.waitForFunction(() => !__game.state.racers[0].h);
  await page.touchscreen.tap(480, 300);
  await page.waitForFunction(() => __game.state.racers[0].h > 0.5);
});

test('Neon Slope shows existing star records and validates ring counts on its map', async t => {
  const page = await open(t, 'neon-slope');
  await page.evaluate(() => localStorage.setItem('sg:neon-slope:arcade', JSON.stringify([
    { best: 917, stars: 2 }, { rings: 2 }, { rings: -1 }, { rings: 80 }, { rings: '2' }
  ])));
  await page.reload();
  await clickControl(page, '#map');
  assert.equal(await page.locator('#level0').getAttribute('title'), 'الأفضل 917');
  assert.match(await page.locator('#level1').getAttribute('aria-label'), /الحلقات 2 من 3/);
  assert.deepEqual(await page.locator('.level').evaluateAll(rows =>
    rows.map(row => row.querySelectorAll('.earned').length)), [0, 2, 0, 3, 0, 0]);
});

test('Dino swipes switch lanes and slide without jumping on touch down', async (t) => {
  const { page, touch } = await tabletRound(t, 'dino-3d');
  await touch('Start', 400, 200);
  await touch('Move', 545, 200);
  await touch('End');
  await page.waitForFunction(() => __game.state.racers[0].lane === 1);
  assert.equal(await page.evaluate(() => __game.state.racers[0].h), 0);
  await touch('Start', 400, 200);
  await touch('Move', 400, 301);
  await touch('End');
  await page.waitForFunction(() => __game.state.racers[0].slide > 0);
  await page.touchscreen.tap(400, 285);
  await page.waitForFunction(() => __game.state.racers[0].h > 0.5);
});

test('releasing Zooom on a tablet carries the runner through the jump', async (t) => {
  const { page, touch } = await tabletRound(t, 'zoom-plus-one');
  await touch('Start', 400, 320);
  await page.waitForFunction(() => __game.state.distance >= 9);
  const start = await page.evaluate(() => __game.state.distance);
  await touch('End');
  await page.waitForFunction(() => __game.state.racers[0].h > 0.5);
  await page.waitForFunction(() => !__game.state.racers[0].h);
  assert.ok(await page.evaluate(() => __game.state.distance) > start + 6);
  await page.waitForFunction(() => __game.state.racers[0].speed < 0.5);
});

test('a long dig and a cancelled touch both preserve the Block World blast', async (t) => {
  const { page, touch } = await tabletRound(t, 'block-world');
  await touch('Start', 680, 225);
  await page.waitForFunction(() => __game.state.x > 10.6);
  await touch('End');
  assert.ok(await page.evaluate(() => __game.state.broken > 0));
  await touch('Start', 325, 260);
  await touch('Cancel');
  assert.equal(await page.evaluate(() => __game.state.blast), 0);
  await page.touchscreen.tap(400, 310);
  await page.waitForFunction(() => __game.state.blast > 0);
});

test('timed reduced-motion boards keep the clock and Arabic notices current while resting', async t => {
  for (const slug of ['steady-hand', 'seek-zoom']) {
    const page = await open(t, slug, { hasTouch: true, reducedMotion: 'reduce' });
    await page.evaluate(() => {
      const canvas = document.querySelector('#world');
      const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
      const clear = gl.clear.bind(gl);
      window.ticks = [];
      gl.clear = mask => {
        if (mask & gl.COLOR_BUFFER_BIT && window.__game?.mode === 'play')
          ticks.push(Math.ceil(__game.state.time));
        clear(mask);
      };
    });
    await page.tap('#btnPlay');
    await page.waitForFunction(() => __game.state.elapsed > 1.2 && document.querySelector('#notice')?.textContent);
    const initial = await page.locator('#notice').textContent();
    await page.evaluate(() => { ticks.length = 0; });
    await page.waitForFunction(() => __game.state.elapsed > 3.4);
    const ticks = await page.evaluate(() => window.ticks);
    const start = slug === 'steady-hand' ? 60 : 49;
    assert.ok(ticks.includes(start - 2) && ticks.includes(start - 3), slug + ' repaints the clock');
    assert.ok(ticks.length < 8, slug + ' skips redundant frames');
    if (slug === 'steady-hand') {
      await page.touchscreen.tap(850, 483);
      await page.waitForFunction(() => __game.state.precision && document.querySelector('#notice').textContent.includes('بطيئة'));
    } else {
      await page.keyboard.press('h');
      await page.waitForFunction(() => document.querySelector('#notice').textContent.includes('العمود'));
    }
    assert.notEqual(await page.locator('#notice').textContent(), initial);
  }
});

test('a zoomed tray follows a touch drag without counting an answer', async (t) => {
  const { page, touch } = await tabletRound(t, 'seek-zoom');
  const centre = () => page.evaluate(() => __game.project(0, 0.78, 0)[0]);
  const start = await centre();
  await page.touchscreen.tap(94, 365);
  await page.waitForFunction((x) => __game.project(0, 0.78, 0)[0] > x + 50, start);
  const zoomed = await centre();
  await touch('Start', 470, 230);
  await touch('Move', 354, 230);
  await touch('End');
  await page.waitForFunction((x) => __game.project(0, 0.78, 0)[0] < x - 90, zoomed);
  assert.deepEqual(await page.evaluate(() => [__game.state.done, __game.state.errors]), [0, 0]);
  await page.touchscreen.tap(94, 365);
  await page.waitForFunction(() => __game.state.zoom === 1);
});

test('a Steady Hand touch stops on lift or cancel, and Shift gives finer control', async (t) => {
  const { page, touch } = await tabletRound(t, 'steady-hand');
  const state = () => page.evaluate(() => __game.state);
  for (const end of ['End', 'Cancel']) {
    const [x, y] = await page.evaluate(() => {
      const { x, z } = __game.state;
      return __game.project(x, 0.46, z).map(v => v * 800 / 960);
    });
    const start = (await state()).x;
    await touch('Start', x, y);
    await touch('Move', x + 62, y);
    await page.waitForFunction(v => __game.state.x > v + 0.08, start);
    await touch(end);
    const stop = await state();
    await page.waitForFunction(v => __game.state.elapsed > v + 0.24, stop.elapsed);
    assert.equal((await state()).x, stop.x);
  }
  await page.keyboard.down('Shift');
  const before = await state();
  await page.keyboard.down('ArrowRight');
  await page.waitForFunction(v => __game.state.x > v + 0.2, before.x);
  await page.keyboard.up('ArrowRight');
  await page.keyboard.up('Shift');
  const after = await state();
  assert.ok(after.x > before.x && (after.x - before.x) / (after.elapsed - before.elapsed) < 2);
  assert.equal(after.errors, 0);
});

test('an early tap cancels a cast and the next Lucky Lake touch can land a fish', async (t) => {
  const { page } = await tabletRound(t, 'lucky-lake');
  const tap = () => page.touchscreen.tap(539, 227);
  await tap();
  await tap();
  assert.equal(await page.evaluate(() => __game.state.rods[0].t), 0);
  await tap();
  await page.waitForFunction(() => __game.state.rods[0].bite > 0);
  await tap();
  assert.deepEqual(await page.evaluate(() => {
    const s = __game.state;
    return [s.done, s.errors, s.rods[0].index];
  }), [1, 0, -1]);
});

test('Beat Dash clears consecutive rows with a tap and a key on the gold tiles', async (t) => {
  const { page } = await tabletRound(t, 'beat-dash');
  await page.waitForFunction(() => __game.state.distance >= 9.75);
  await page.touchscreen.tap(400, 225);
  await page.waitForFunction(() => __game.state.distance >= 19.75);
  await page.keyboard.press('Space');
  await page.waitForFunction(() => __game.state.done >= 2);
  assert.deepEqual(await page.evaluate(() => {
    const { jumps, life, errors } = __game.state;
    return [jumps, life, errors];
  }), [2, 4, 0]);
});

test('Dino collects all three eggs in a row and shows a single combined award', async t => {
  const page = await open(t, 'dino-3d', { reducedMotion: 'reduce' });
  await page.evaluate(() => {
    const ctx = document.querySelector('canvas:not(#world)').getContext('2d');
    const fill = ctx.fillText.bind(ctx), clear = ctx.clearRect.bind(ctx);
    let current;
    window.awards = [];
    ctx.clearRect = (...args) => {
      current = [];
      awards.push(current);
      clear(...args);
    };
    ctx.fillText = (value, ...args) => {
      if (/^\+\d+$/.test(value)) current.push(value);
      fill(value, ...args);
    };
  });
  await clickControl(page, '#btnPlay');
  await page.waitForFunction(() => __game.state.score >= 18 && awards.some(row => row.includes('+18')));
  assert.equal(await page.evaluate(() => Math.max(...awards.map(row => row.length))), 1);
});

test('Rail Rush swipes jump, slide and switch tracks on a tablet', async (t) => {
  const { page, touch } = await tabletRound(t, 'rail-rush');
  const swipe = async (dx, dy) => {
    await touch('Start', 400, 225);
    await touch('Move', 400 + dx, 225 + dy);
    await touch('End');
  };
  await swipe(0, -95);
  await page.waitForFunction(() => __game.state.racers[0].h > 0.2);
  await swipe(0, 95);
  await page.waitForFunction(() => __game.state.racers[0].slide > 0 && !__game.state.racers[0].h);
  await swipe(-90, 0);
  await page.waitForFunction(() => __game.state.racers[0].x < -1.5);
  assert.equal(await page.evaluate(() => __game.state.racers[0].lane), -1);
});

test('Block Burst can preview, cancel a touch, and place entirely by keyboard', async (t) => {
  const { page, touch } = await tabletRound(t, 'block-burst');
  const moves = () => page.evaluate(() => __game.state.moves);
  await touch('Start', 309, 223);
  await touch('Move', 255, 255);
  assert.equal(await moves(), 0);
  await touch('Cancel');
  assert.equal(await moves(), 0);
  await page.keyboard.press('Digit2');
  const start = await page.evaluate(() => __game.state.cursor.x);
  await page.keyboard.press('ArrowRight');
  assert.deepEqual(await page.evaluate(() => [__game.state.selected, __game.state.cursor.x]), [1, start + 1]);
  await page.keyboard.press('Enter');
  assert.equal(await moves(), 1);
  await page.keyboard.press('KeyH');
  await page.keyboard.press('Space');
  assert.equal(await moves(), 2);
});

test('Block Burst lets a touch user preview and confirm a hint without dragging', async t => {
  const { page } = await tabletRound(t, 'block-burst');
  await page.touchscreen.tap(606, 62);
  await page.waitForFunction(() => __game.state.cursor.visible && document.querySelector('#notice').textContent.includes('تلميح'));
  const at = await page.evaluate(() => {
    const { hand, selected, cursor } = __game.state;
    const [x, y] = hand[selected].shape.at(-1);
    return __game.project(cursor.x + x - 5.5, 0.46, cursor.y + y - 3.5).map(v => v * 5 / 6);
  });
  assert.equal(await page.evaluate(() => __game.state.moves), 0);
  await page.touchscreen.tap(...at);
  await page.waitForFunction(() => __game.state.moves === 1 && !__game.state.cursor.visible);
});

test('Ball Storm touch drag previews the serve, releases from that spot and respects cancellation', async (t) => {
  const { page, touch } = await tabletRound(t, 'ball-storm');
  await touch('Start', 236, 322);
  await touch('Move', 559, 352);
  assert.ok(await page.evaluate(() => __game.state.x > 1 && !__game.state.balls.length));
  await touch('Cancel');
  assert.equal(await page.evaluate(() => __game.state.launches), 0);
  await touch('Start', 241, 334);
  await touch('Move', 529, 342);
  await touch('End');
  await page.waitForFunction(() => __game.state.launches === 1);
  assert.ok(await page.evaluate(() => __game.state.balls[0]?.vx < 0 && __game.state.x > 1));
});

test('Chaos Island drag steers without jumping and the jump pad works independently', async (t) => {
  const { page, touch } = await tabletRound(t, 'chaos-island');
  await touch('Start', 400, 245);
  await touch('Move', 620, 245);
  await page.waitForFunction(() => __game.state.people[0].x > 1);
  await touch('End');
  assert.equal(await page.evaluate(() => __game.state.jumps), 0);
  await touch('Start', 730, 403);
  await page.waitForFunction(() => __game.state.jumps === 1);
  await touch('End');
});

async function multiTouch(page) {
  const session = await page.context().newCDPSession(page);
  return (type, ...points) => session.send('Input.dispatchTouchEvent', {
    type: 'touch' + type, touchPoints: points.map(([x, y], id) => ({ id, x, y }))
  });
}

test('two contacts work together on the pinball table and on opposite sides of the lake', async t => {
  for (const slug of ['frog-pinball', 'lucky-lake']) {
    const page = await open(t, slug, { hasTouch: true, reducedMotion: 'reduce' });
    const touch = await multiTouch(page);
    const duo = slug === 'lucky-lake';
    await page.tap(duo ? '#duo' : '#btnPlay');
    await page.waitForFunction(() => __game.state.elapsed > 0.1);
    if (!duo) {
      await touch('Start', [144, 425], [816, 425]);
      await touch('End');
      assert.equal(await page.evaluate(() => __game.state.flips), 2);
    } else {
      const [left, right] = await page.evaluate(() => [-5, 5].map(x => __game.project(x, 0.16, 0)));
      await touch('Start', right, left);
      await touch('End');
      assert.deepEqual(await page.evaluate(() => __game.state.rods.map(r => [r.casts, Math.round(r.x)])), [[1, -5], [1, 5]]);
      await page.touchscreen.tap(...left);
      assert.deepEqual(await page.evaluate(() => __game.state.rods.map(r => !!r.t)), [false, true]);
      await page.waitForFunction(() => __game.state.rods[1].bite > 0);
      await page.touchscreen.tap(...right);
      assert.equal(await page.evaluate(() => __game.state.status), '0 - 1');
    }
  }
});

test('a second finger can dash, boost or build without cancelling an ongoing drag or shot', async t => {
  for (const slug of ['blob-battle', 'paper-glider', 'cake-guards']) {
    const page = await open(t, slug, { hasTouch: true, reducedMotion: 'reduce' });
    const touch = await multiTouch(page);
    await page.tap('#btnPlay');
    await page.waitForFunction(() => __game.state.elapsed > 0.1);
    if (slug === 'cake-guards') {
      const tower = await page.evaluate(() => __game.project(0, 0.36, -2.21));
      await touch('Start', [829, 472]);
      await touch('Start', [829, 472], tower);
      await page.waitForFunction(() => __game.state.shots >= 2);
      assert.equal(await page.evaluate(() => __game.state.spots[1].power), 1);
    } else {
      await touch('Start', [440, 270]);
      await touch('Move', [628, 270]);
      await page.waitForFunction(() => __game.state.x > 0.25);
      await touch('Start', [628, 270], [836, 460]);
      await page.waitForFunction(() => __game.state.dashes === 1 || __game.state.boosting && __game.state.fuel < 0.97);
      await touch('Move', [160, 270], [836, 460]);
      await page.waitForFunction(() => __game.state.x < 0);
    }
    await touch('Cancel');
    const counters = () => page.evaluate(() => {
      const s = __game.state;
      return [s.shots, s.dashes, s.fuel];
    });
    await page.waitForFunction(() => !__game.state.boosting);
    const after = await counters();
    await page.waitForTimeout(430);
    assert.deepEqual(await counters(), after);
    assert.ok(await page.locator('#notice').textContent());
  }
});

test('two-player football accepts a touch shot, an independent save and a cancelled charge', async t => {
  for (const slug of ['free-kick', 'penalty-cup']) {
    const page = await open(t, slug, { hasTouch: true, reducedMotion: 'reduce' });
    const touch = await multiTouch(page);
    await page.tap('#duo');
    await page.waitForFunction(() => __game.state.elapsed > 0.1);
    const target = await page.evaluate(() => __game.project(-3.55, 3.3, -6));
    if (slug === 'free-kick') {
      await touch('Start', target);
      await page.waitForFunction(() => __game.state.charge > 0.1);
      await touch('Cancel');
      assert.equal(await page.evaluate(() => __game.state.charge), 0);
      await touch('Start', [480, 270]);
      await touch('Move', target);
      await page.waitForFunction(() => __game.state.charge > 0.62 && __game.state.charge < 0.81);
      await touch('End');
    } else await page.touchscreen.tap(...target);
    await page.waitForFunction(() => document.querySelector('#notice').textContent.includes('اللاعب 2'));
    assert.equal(await page.evaluate(() => __game.state.shots), 0);
    await page.touchscreen.tap(...target);
    await page.waitForFunction(() => __game.state.status === '0 - 1');
    assert.equal(await page.evaluate(() => __game.state.shots), 1);
    await page.waitForFunction(() => document.querySelector('#notice').textContent.includes('اللاعب 1'));
  }
});

test('two players can steer and jump or fire at once, and both chefs can flip together', async t => {
  for (const slug of ['crab-volley', 'magnet-mayhem', 'recess-kitchen']) {
    const page = await open(t, slug, { hasTouch: true });
    const touch = await multiTouch(page);
    await page.tap('#duo');
    await page.waitForFunction(() => __game.state.elapsed > 0.1);
    await touch('Start', [211, 270], [750, 270]);
    if (slug !== 'recess-kitchen') {
      const left = [330, 270], right = [625, 270];
      await touch('Move', left, right);
      await page.waitForFunction(() => {
        const { team, people } = __game.state, [a, b] = team || people;
        const start = team ? 4 : 2.55;
        return a.x > -start + 0.12 && b.x < start - 0.12;
      });
      const pad = slug === 'crab-volley' ? 90 : 186;
      await touch('Start', left, right, [pad, 480], [960 - pad, 480]);
    }
    await touch('Cancel');
    assert.equal(await page.evaluate(() => __game.state.rings ?? __game.state.flips), 2);
  }
});

test('shared screens accept two drops and four concurrent duck controls', async t => {
  for (const slug of ['sandwich-tower', 'balloon-blast']) {
    const page = await open(t, slug, { hasTouch: true });
    const touch = await multiTouch(page);
    await page.tap('#duo');
    await page.waitForFunction(() => __game.state.elapsed > 0.1);
    await touch('Start', [211, 280], [739, 280]);
    if (slug === 'sandwich-tower') {
      await touch('End');
      assert.equal(await page.evaluate(() => __game.state.drops), 2);
    } else {
      await touch('Move', [321, 280], [629, 280]);
      await page.waitForFunction(() => __game.state.people[0].x > -1.4 && __game.state.people[1].x < 1.4);
      await touch('Start', [321, 280], [629, 280], [83, 487], [880, 487]);
      await touch('End');
      await touch('Start', [237, 488], [723, 488]);
      await touch('End');
      assert.deepEqual(await page.evaluate(() => [__game.state.placed, __game.state.kicks]), [2, 2]);
    }
  }
});

test('Snake Arena can accelerate mid-drag and release both contacts without a stray burst', async t => {
  const page = await open(t, 'snake-arena', { hasTouch: true });
  const touch = await multiTouch(page);
  await page.tap('#btnPlay');
  await touch('Start', [480, 270]);
  await touch('Move', [599, 151]);
  await page.waitForFunction(() => __game.state.angle > 0 && !__game.state.boosting);
  await touch('Start', [599, 151], [180, 430]);
  await page.waitForFunction(() => __game.state.boosting && __game.state.energy < 1);
  await touch('Cancel');
  await page.waitForFunction(() => !__game.state.boosting);
  assert.ok(await page.evaluate(() => __game.state.angle > 0));
});

test('Chaos Island accepts a second finger mid-drag and both jump pads during local co-op', async t => {
  for (const duo of [false, true]) {
    const page = await open(t, 'chaos-island', { hasTouch: true });
    const touch = await multiTouch(page);
    await page.tap(duo ? '#duo' : '#btnPlay');
    await page.waitForFunction(() => __game.state.elapsed > 0.1);
    if (duo) {
      await touch('Start', [80, 483]);
      await touch('Start', [80, 483], [881, 483]);
      await page.waitForFunction(() => __game.state.people.every(a => a.y > 0));
    } else {
      await touch('Start', [480, 300]);
      await touch('Move', [680, 300]);
      await page.waitForFunction(() => __game.state.people[0].x > 0.5);
      await touch('Start', [680, 300], [881, 483]);
      await page.waitForFunction(() => __game.state.people[0].y > 0 && __game.state.people[0].x > 1);
    }
    await touch('End');
    assert.equal(await page.evaluate(() => __game.state.jumps), duo ? 2 : 1);
  }
});

test('Splat Strike touch control pad moves, jumps and arms without firing at the buttons', async (t) => {
  const { page, touch } = await tabletRound(t, 'splat-strike');
  await touch('Start', 400, 420);
  await touch('Move', 530, 420);
  await page.waitForFunction(() => __game.state.x > 0.5);
  await touch('End');
  await page.touchscreen.tap(733, 402);
  await page.touchscreen.tap(88, 397);
  assert.ok(await page.evaluate(() => __game.state.armed && !__game.state.fired));
  const [x, y] = await page.evaluate(() => {
    const bot = __game.state.bots[1];
    return __game.project(bot.x, 1, bot.z);
  });
  await page.touchscreen.tap(x * 800 / 960, y * 450 / 540);
  await page.waitForFunction(() => __game.state.done > 0);
  assert.ok(await page.evaluate(() => !__game.state.armed && __game.state.bomb > 0));
});

test('a winning market tap cannot also press the newly revealed replay button', async t => {
  const page = await open(t, 'critter-mart', {
    hasTouch: true, isMobile: true, viewport: { width: 800, height: 450 }
  });
  // Serve the dish whose position coincides with Replay on this viewport.
  await page.evaluate(() => {
    const randInt = Kit.randInt;
    Kit.randInt = (lo, hi) => lo === 0 && hi === 4 ? 3 : randInt(lo, hi);
  });
  await page.tap('#btnPlay');
  for (let i = 0; i < 9; i++) {
    await page.keyboard.press('Digit4');
    await page.waitForFunction(i => __game.state.done === i && __game.state.elapsed > __game.state.last + 0.23, i + 1);
  }
  await page.touchscreen.tap(539, 329);
  assert.equal(await page.evaluate(() => __game.mode), 'result');
  assert.equal(await page.locator('.rating').getAttribute('aria-label'), '3 نجوم');
  await page.tap('#again');
  await page.waitForFunction(() => __game.mode === 'play' && __game.state.done === 0);
});

test('one fast swipe cuts the crossed rope even with no intermediate touch samples', async t => {
  const { page, touch } = await tabletRound(t, 'candy-rope');
  const [left, middle] = await page.evaluate(() =>
    [-4.4, 0].map(x => __game.project(x, 6, 0).map(v => v * 800 / 960)));
  await touch('Start', ...left);
  await touch('Move', ...middle);
  await touch('End');
  assert.equal(await page.evaluate(() => __game.state.cuts), 1);
  await page.keyboard.press('ArrowRight');
  assert.equal(await page.evaluate(() => __game.state.cuts), 2);
});

test('a cancelled cannon drag costs no shot and releasing a new aim fires once', async t => {
  const { page, touch } = await tabletRound(t, 'cannon-buckets');
  const shots = () => page.evaluate(() => __game.state.shots);
  await touch('Start', 310, 230);
  await touch('Move', 514, 235);
  await touch('Cancel');
  assert.equal(await shots(), 0);
  await touch('Start', 492, 195);
  await touch('Move', 405, 148);
  assert.equal(await shots(), 0);
  await touch('End');
  assert.equal(await shots(), 1);
});

test('a cancelled crayon stroke disappears and stopping keeps the truck on the bridge', async t => {
  const { page, touch } = await tabletRound(t, 'magic-crayon');
  const [from, to] = await page.evaluate(() =>
    [-5, 5].map(x => __game.project(x, 0, 0).map(v => v * 800 / 960)));
  await touch('Start', ...from);
  await touch('Move', ...to);
  await touch('Cancel');
  await page.waitForFunction(() => __game.state.strokes === 0);
  await touch('Start', ...from);
  await touch('Move', ...to);
  await touch('End');
  await page.keyboard.press('Space');
  await page.waitForFunction(() => __game.state.x > -4.4);
  await page.keyboard.press('Space');
  const x = await page.evaluate(() => __game.state.x);
  assert.ok(x > -4.4);
  await page.waitForTimeout(150);
  assert.equal(await page.evaluate(() => __game.state.x), x);
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => __game.mode === 'result');
  assert.ok(await page.locator('#next').isVisible());
});

test('glider steering starts at the point of contact and a cancelled thrust releases the engine', async t => {
  const { page, touch } = await tabletRound(t, 'paper-glider');
  await touch('Start', 697, 384);
  await page.waitForFunction(() => __game.state.boosting && __game.state.fuel < 0.96);
  const [x, y] = await page.evaluate(() => [__game.state.x, __game.state.y]);
  assert.equal(x, 0);
  assert.equal(y, 3.65);
  await touch('Move', 595, 293);
  await page.waitForFunction(() => __game.state.x < -0.4 && __game.state.y > 4);
  await touch('Cancel');
  await page.waitForFunction(() => !__game.state.boosting);
});

test('pancake charge survives other key releases and cancellation spends no flip', async t => {
  const { page, touch } = await tabletRound(t, 'pancake-flip');
  await touch('Start', 360, 285);
  await page.waitForFunction(() => __game.state.power > 0.1);
  await page.keyboard.press('ArrowUp');
  assert.equal(await page.evaluate(() => __game.state.holding), true);
  await touch('Cancel');
  assert.deepEqual(await page.evaluate(() => [__game.state.holding, __game.state.power, __game.state.flips]), [false, 0, 0]);
  await page.keyboard.down('Space');
  await page.waitForFunction(() => __game.state.power > (__game.state.low + __game.state.high) / 2 - 0.04);
  await page.keyboard.up('Space');
  await page.waitForFunction(() => !__game.state.flying);
  assert.deepEqual(await page.evaluate(() => [__game.state.done, __game.state.flips]), [1, 1]);
});

for (const [slug, counter] of [['blob-battle', 'dashes'], ['magnet-mayhem', 'rings']]) {
  test(slug + ' separates a tap from steering, dragging back and cancelling', async t => {
    const { page, touch } = await tabletRound(t, slug);
    const actions = () => page.evaluate(key => __game.state[key], counter);
    await touch('Start', 400, 230);
    await touch('Move', 534, 242);
    await page.waitForFunction(() => (__game.state.people?.[0] ?? __game.state).x > 0.16);
    await touch('Move', 400, 230);
    await touch('End');
    assert.equal(await actions(), 0);
    await touch('Start', 350, 240);
    await touch('Cancel');
    assert.equal(await actions(), 0);
    await page.touchscreen.tap(430, 220);
    assert.equal(await actions(), 1);
  });
}

test('local magnet players can both score with independent keyboard controls', async t => {
  const page = await open(t, 'magnet-mayhem');
  await clickControl(page, '#duo');
  for (const [player, move, fire] of [[0, 'd', 'Space'], [1, 'ArrowLeft', 'Enter']]) {
    await page.waitForFunction(i => !__game.state.people[i].cool, player);
    await page.keyboard.down(move);
    await page.waitForFunction(i => Math.abs(__game.state.people[i].x) < 0.9, player);
    await page.keyboard.up(move);
    await page.keyboard.press(fire);
    await page.waitForFunction(i => __game.state.people[i].points > 0, player);
  }
  assert.deepEqual(await page.evaluate(() => __game.state.people.map(a => a.points)), [1, 1]);
});

test('stage ratings announce the Arabic singular, dual, plural and unearned states once', async t => {
  const page = await open(t, 'pancake-flip');
  await page.evaluate(() => localStorage.setItem('sg:pancake-flip:arcade', JSON.stringify([1, 2, 3].map(stars => ({ stars })))));
  await page.reload();
  await clickControl(page, '#map');
  assert.deepEqual(await page.locator('.level').evaluateAll(buttons => buttons.slice(0, 4).map(b => b.ariaLabel)), [
    'المرحلة 1، نجمة واحدة', 'المرحلة 2، نجمتان', 'المرحلة 3، 3 نجوم', 'المرحلة 4، بلا نجوم'
  ]);
  assert.equal(await page.locator('.level canvas[aria-hidden=true]').count(), 6);
});

test('volley drags steer the crab, cancellation stops and release carries a jump', async t => {
  const { page, touch } = await tabletRound(t, 'crab-volley');
  await touch('Start', 255, 274);
  await touch('Move', 329, 274);
  await page.waitForFunction(() => __game.state.team[0].x > -3.68);
  await touch('Cancel');
  assert.equal(await page.evaluate(() => __game.state.flips), 0);
  await touch('Start', 310, 280);
  await touch('Move', 151, 280);
  await page.waitForFunction(() => __game.state.team[0].x < -4);
  const x = await page.evaluate(() => __game.state.team[0].x);
  await touch('End');
  await page.waitForFunction(pos => __game.state.team[0].x < pos - 0.2 && __game.state.team[0].y > 0, x);
  assert.equal(await page.evaluate(() => __game.state.flips), 1);
});

test('each chef can jump by tapping their own half of a local kitchen match', async t => {
  const page = await open(t, 'recess-kitchen', { hasTouch: true });
  await page.tap('#duo');
  await page.touchscreen.tap(734, 290);
  await page.waitForFunction(() => __game.state.team[1].y > 0);
  assert.equal(await page.evaluate(() => __game.state.team[0].y), 0);
  await page.touchscreen.tap(203, 289);
  await page.waitForFunction(() => __game.state.team[0].y > 0);
  assert.equal(await page.evaluate(() => __game.state.flips), 2);
});

test('Egg Rush taps jump without veering and a horizontal drag steers until released', async t => {
  const { page, touch } = await tabletRound(t, 'egg-rush');
  await page.touchscreen.tap(670, 265);
  await page.waitForFunction(() => __game.state.racers[0].h > 1);
  assert.equal(await page.evaluate(() => __game.state.racers[0].x), 0);
  await touch('Start', 620, 265);
  await touch('Move', 232, 265);
  await page.waitForFunction(() => __game.state.racers[0].x < -0.5);
  await touch('End');
  await page.waitForFunction(() => !__game.state.racers[0].sprinting);
});

test('Cake Guards lets touch players build and upgrade without shooting through a tower', async t => {
  const { page, touch } = await tabletRound(t, 'cake-guards');
  await page.touchscreen.tap(400, 155);
  await touch('Start', 400, 119);
  await page.waitForFunction(() => __game.state.spots[1].power === 2);
  await page.waitForFunction(() => __game.state.elapsed > 0.8);
  assert.equal(await page.evaluate(() => __game.state.shots), 0);
  await touch('End');
  await page.touchscreen.tap(176, 199);
  assert.equal(await page.evaluate(() => __game.state.shots), 1);
});

test('Robo Swarm separates drag steering from a directional tap and resets on cancellation', async t => {
  const { page, touch } = await tabletRound(t, 'robo-swarm');
  await touch('Start', 399, 253);
  await touch('Move', 565, 261);
  await page.waitForFunction(() => __game.state.people[0].x > 1);
  await touch('Cancel');
  assert.equal(await page.evaluate(() => __game.state.dashes), 0);
  await page.touchscreen.tap(112, 251);
  await page.waitForFunction(() => __game.state.people[0].vx < -1);
  assert.equal(await page.evaluate(() => __game.state.dashes), 1);
});

test('Skybound Golf cancels a touch and sinks a real drag from the tee', async t => {
  const { page, touch } = await tabletRound(t, 'skybound-golf');
  for (const type of ['Cancel', 'End']) {
    await touch('Start', 400, 318);
    await touch('Move', 378, 405);
    await page.waitForFunction(() => __game.state.charge > 0.66);
    await touch(type);
    if (type === 'Cancel') assert.equal(await page.evaluate(() => __game.state.strokes), 0);
  }
  await page.waitForFunction(() => __game.mode === 'result');
  assert.equal(await page.evaluate(() => __game.state.score), 320);
});

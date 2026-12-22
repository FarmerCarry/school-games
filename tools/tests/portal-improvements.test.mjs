import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { launchChromium } from '../browser.mjs';
import { startTestServer } from '../test-server.mjs';
import { clickControl } from '../ui-input.mjs';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const root = process.env.SG_ROOT ? path.resolve(repo, process.env.SG_ROOT) : repo;
let browser, server, origin;
before(async () => {
  server = await startTestServer(root);
  origin = server.origin;
});
after(async () => { await browser?.close(); await server?.close(); });
async function pageFor(t, options = {}) {
  if (!browser) browser = await launchChromium();
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block', ...options });
  t.after(() => context.close());
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  t.after(() => assert.deepEqual(errors, [], 'no uncaught browser errors'));
  return page;
}
async function openGame(page, slug = 'snake-arena') {
  await page.goto(`${origin}/#/play/${slug}`);
  await page.waitForFunction(() => document.querySelector('#stage')?.getAttribute('aria-busy') === 'false' && document.querySelector('#stageMsg').hidden);
  return page.frames().find(frame => frame.url().includes(`/games/${slug}/`));
}
function contrast(a, b) {
  const lum = hex => {
    const c = hex.map(value => { value /= 255; return value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4; });
    return .2126 * c[0] + .7152 * c[1] + .0722 * c[2];
  };
  const x = lum(a), y = lum(b);
  return (Math.max(x, y) + .05) / (Math.min(x, y) + .05);
}
const rgb = value => value.match(/[\d.]+/g).slice(0, 3).map(Number);

async function mockCompletedUpdate(page) {
  await page.addInitScript(() => {
    window.SG_OFFLINE_BUILD = true;
    window.SG_OFFLINE_VERSION = 'open-page';
    const mock = window.offlineUpdateTest = { hold: false, pending: [] };
    const active = new EventTarget(); active.state = 'activated';
    active.postMessage = (request, ports) => {
      const reply = () => ports[0].postMessage({ type: 'sg:offline-status', id: request.id,
        ready: true, count: 3, total: 3, version: 'completed-next-build' });
      if (mock.hold) mock.pending.push(reply); else reply();
    };
    const owner = Object.assign(new EventTarget(), { active, installing: null, waiting: null, update: async () => {} });
    Object.defineProperty(navigator, 'serviceWorker', { configurable: true,
      value: Object.assign(new EventTarget(), { controller: active, register: async () => owner }) });
  });
}

test('verified update waits through real game menus, play, pause and search focus, then auto-reloads on return', async t => {
  const page = await pageFor(t);
  await mockCompletedUpdate(page);
  await page.clock.install();
  const frame = await openGame(page);
  await page.evaluate(() => { window.portalLiveSentinel = 'same-portal-doc'; });
  await frame.evaluate(() => { window.updateProgress = 'same-live-game'; });
  assert.equal(await page.evaluate(() => SGUpdateSafe()), false, 'title/menu still owns the iframe session');
  assert.equal(await page.locator('#offlineUpdate').count(), 0, 'manual update banner is gone');
  await clickControl(frame, '#btnPlay');
  await frame.waitForFunction(() => __game.mode === 'play');
  assert.equal(await page.evaluate(() => window.portalLiveSentinel), 'same-portal-doc');
  await frame.locator('#btnPause').click();
  await frame.waitForFunction(() => __game.mode === 'paused');
  assert.equal(await page.evaluate(() => SGUpdateSafe()), false, 'paused match is not a safe refresh');
  assert.equal(await frame.evaluate(() => window.updateProgress), 'same-live-game');
  await Promise.all([
    page.waitForEvent('load'),
    page.locator('#backGames').click()
  ]);
  assert.equal(await page.evaluate(() => window.portalLiveSentinel), undefined, 'closing the game auto-reloads into the verified build');
  assert.equal(await page.evaluate(() => sessionStorage.getItem('sg:offline:reloaded')), 'completed-next-build');
  assert.equal(await page.evaluate(() => SGUpdateSafe()), true);
});

test('refresh verification cannot discard a game launched while the status reply is pending', async t => {
  const page = await pageFor(t);
  await mockCompletedUpdate(page);
  const frame0 = await openGame(page);
  assert.ok(frame0);
  await page.evaluate(() => { window.offlineUpdateTest.hold = true; window.refreshRaceSentinel = 'same-document'; });
  await page.locator('#backGames').click();
  await page.waitForFunction(() => offlineUpdateTest.pending.length > 0);
  assert.equal(await page.evaluate(() => {
    location.hash = '#/play/snake-arena';
    return SGUpdateSafe();
  }), false, 'pending play route is unsafe even before hashchange renders it');
  await page.waitForFunction(() => document.querySelector('#stage')?.getAttribute('aria-busy') === 'false');
  const frame = page.frames().find(frame => frame.url().includes('/games/snake-arena/'));
  await frame.evaluate(() => { window.updateProgress = 'preserved-after-await'; });
  await page.evaluate(() => offlineUpdateTest.pending.splice(0).forEach(reply => reply()));
  await page.waitForTimeout(100);
  assert.equal(await page.evaluate(() => refreshRaceSentinel), 'same-document');
  assert.equal(await frame.evaluate(() => window.updateProgress), 'preserved-after-await');
  await page.evaluate(() => { window.offlineUpdateTest.hold = false; });
  await Promise.all([
    page.waitForEvent('load'),
    page.locator('#backGames').click()
  ]);
  assert.equal(await page.evaluate(() => window.refreshRaceSentinel), undefined, 'safe close later reloads cleanly');
});

test('storefront shelves, bento hero, hover hearts, roulette surprise, and quick filters work cleanly', async t => {
  // Fresh PC (no recent history): no game is marked as the beginner starter, so no starter banner.
  const fresh = await pageFor(t);
  await fresh.goto(origin);
  await fresh.locator('.bento-grid .tile').first().waitFor();
  assert.equal(await fresh.locator('#app a.starter').count(), 0, 'no starter banner without a starter game');
  assert.equal(await fresh.locator('.bento-grid .tile').count(), 9, 'bento hero displays 1 flagship + 8 flanking S-tier tiles');
  assert.equal(await fresh.locator('.bento-grid .tile.hero-tile').first().getAttribute('data-slug'), 'tunnel-blitz');
  assert.equal(await fresh.locator('.catalog-grid .tile').first().getAttribute('data-slug'), 'tunnel-blitz', 'starter is never duplicated as tile #1');
  assert.equal(await fresh.locator('.new-grid .tile').count(), 9, 'new shelf highlights the 9 brand-new games');
  assert.ok(await fresh.locator('.friends-grid .tile').count() >= 6, '2-player shelf appears on home');

  // Hover-heart button toggles favorite without navigating and updates the nav badge + home shelf.
  await fresh.locator('.bento-grid .tile-fav[data-fav-slug="drift-king"]').click({ force: true });
  assert.equal(await fresh.evaluate(() => location.hash), '', 'hearting a home tile stays on home');
  assert.equal(await fresh.locator('#chips a[href="#/favorites"] .chip-cnt').textContent(), '1');
  assert.equal(await fresh.locator('#homeFavsWrap .favorites-grid .tile[data-slug="drift-king"]').count(), 1);

  // Returning PC (has recent history): starter banner hides; recent & favorites shelves appear cleanly,
  // and hidden catalog entries stay excluded from shelves and Surprise.
  const page = await pageFor(t);
  await page.addInitScript(() => {
    localStorage.setItem('sg:site:recent', '["lucky-lake","hidden-dud-fixture"]');
    localStorage.setItem('sg:site:favs', '["drift-king","hidden-dud-fixture"]');
    let storedGames;
    Object.defineProperty(window, 'GAMES', {
      configurable: true,
      get() { return storedGames; },
      set(arr) {
        storedGames = arr;
        if (Array.isArray(arr) && !arr.some(g => g && g.slug === 'hidden-dud-fixture')) {
          arr.push({
            slug: 'hidden-dud-fixture', roundMinutes: [1, 2], inputStyle: 'mixed',
            title: 'لعبة مخفية', en: 'Hidden Fixture', cats: ['arcade'], players: '1',
            color: '#888888', hidden: true, blurb: 'اختبار مخفي',
            controls: [{ keys: ['انقر'], action: 'العب' }]
          });
        }
      }
    });
  });
  await page.goto(origin);
  assert.equal(await page.locator('#app > a.starter').count(), 0, 'starter banner hides once the PC has play history');
  assert.deepEqual(await page.locator('.recent-grid .tile').evaluateAll(tiles => tiles.map(tile => tile.dataset.slug)), ['lucky-lake'], 'hidden duds stay out of recent shelf');
  assert.deepEqual(await page.locator('#homeFavsWrap .favorites-grid .tile').evaluateAll(tiles => tiles.map(tile => tile.dataset.slug)), ['drift-king'], 'hidden duds stay out of favorites shelf');
  assert.equal(await page.locator('.catalog-grid .tile[data-slug="critter-mart"]').count(), 1, 'rebuilt critter-mart is visible in the catalog');
  await page.locator('#chips a[href="#/favorites"]').click();
  await page.waitForFunction(() => document.body.className === 'route-favorites');
  assert.deepEqual(await page.locator('.favorites-grid .tile').evaluateAll(tiles => tiles.map(tile => tile.dataset.slug)), ['drift-king']);

  for (const [id, inNav, heading] of [['hot', true, 'الأكثر حماسًا'], ['friends', true, 'العب مع صديق'], ['simple', true, 'زر واحد'], ['short', false, 'جولة قصيرة']]) {
    if (inNav) await page.locator(`#chips a[href="#/quick/${id}"]`).click();
    else await page.goto(`${origin}/#/quick/${id}`);
    await page.waitForFunction(([id, heading]) => location.hash === `#/quick/${id}` && document.body.className === 'route-quick' && document.querySelector('#app h1')?.textContent === heading, [id, heading]);
    const slugs = await page.locator('#app .tile').evaluateAll(tiles => tiles.map(tile => tile.dataset.slug));
    const expected = await page.evaluate(id => {
      const visible = window.GAMES.filter(g => !g.hidden);
      if (id === 'hot') return visible.filter(g => g.hot).sort((a, b) => a.hot - b.hot).map(g => g.slug);
      return visible.filter(game => id === 'short' ? game.roundMinutes && game.roundMinutes[1] <= 3 : id === 'simple' ? game.inputStyle === 'one-button' : /[2-9]/.test(game.players)).map(game => game.slug);
    }, id);
    assert.deepEqual(slugs, expected, id);
    if (id === 'friends') assert.ok(slugs.includes('lucky-lake'));
  }

  // Roulette Surprise modal previews before navigating and excludes hidden/starter/recent.
  await page.locator('#logo').click();
  await page.waitForFunction(() => document.body.className === 'route-home');
  await page.locator('#surprise').click();
  await page.locator('#surprisePlay:not([disabled])').waitFor();
  const picked = await page.locator('#surprisePlay').getAttribute('data-slug');
  assert.ok(picked && picked !== 'lucky-lake', 'surprise excludes recent');
  assert.equal(await page.evaluate(s => !!GAMES.find(g => g.slug === s && !g.hidden), picked), true, 'surprise excludes hidden duds');
  assert.equal(await page.evaluate(() => document.body.className), 'route-home', 'modal preview does not mount iframe prematurely');
  await page.locator('#surprisePlay').click();
  await page.waitForFunction(s => location.hash === '#/play/' + s, picked);
});

test('clicking mute or heart during play never blurs or pauses the active game', async t => {
  const page = await pageFor(t);
  const frame = await openGame(page, 'snake-arena');
  await clickControl(frame, '#btnPlay');
  await frame.waitForFunction(() => __game.mode === 'play');
  await page.locator('#muteBtn').click();
  await page.locator('#favBtn').click();
  await page.waitForTimeout(120);
  assert.equal(await frame.evaluate(() => __game.mode), 'play', 'mute and heart keep gameplay unpaused');
  assert.equal(await page.locator('.side-next-grid .tile').count(), 3, '3-tile play-next rail is visible beside stage');
});

test('return to games restores the clicked section, keyboard focus, and scroll', async t => {
  // A fresh profile gains the «تابع اللعب» row above the list on return, which
  // moves every tile down; a known player's list keeps its layout and exact scroll.
  for (const recent of [null, '["snake-arena"]']) {
    const page = await pageFor(t);
    if (recent) await page.addInitScript(value => localStorage.setItem('sg:site:recent', value), recent);
    await page.goto(origin);
    const tile = page.locator('#app > section').last().locator('.tile[data-slug="snake-arena"]');
    await tile.scrollIntoViewIfNeeded();
    await tile.focus();
    const before = await tile.evaluate(el => ({ scroll: scrollY, heading: el.closest('section').querySelector('h2').textContent }));
    await tile.press('Enter');
    await page.locator('#backGames').waitFor();
    await page.locator('#backGames').click();
    await page.waitForFunction(() => document.body.className === 'route-home');
    const after = await page.evaluate(() => {
      const el = document.activeElement, box = el.getBoundingClientRect();
      return { scroll: scrollY, slug: el.dataset.slug, heading: el.closest('section')?.querySelector('h2')?.textContent,
        top: box.top, bottom: box.bottom, header: document.querySelector('.topbar').getBoundingClientRect().bottom };
    });
    assert.equal(after.slug, 'snake-arena');
    assert.equal(after.heading, before.heading);
    assert.ok(after.top >= after.header && after.bottom <= 900, `focused tile on screen (recent ${recent}): ${after.top}-${after.bottom}`);
    if (recent) assert.ok(Math.abs(after.scroll - before.scroll) <= 2, `scroll ${before.scroll} -> ${after.scroll}`);
    assert.equal(await page.evaluate(() => document.activeElement.getAttribute('tabindex')), null, 'restored tile remains in the natural tab order');
  }
});

test('iframe load and foreign messages cannot fake readiness; timeout offers a working retry', async t => {
  const page = await pageFor(t);
  await page.clock.install();
  let requests = 0;
  await page.route('**/games/snake-arena/index.html', route => {
    requests++;
    return route.fulfill({ contentType: 'text/html', body: `<body><script>window.initialized=true;${requests > 1 ? "parent.postMessage({type:'sg:ready',version:1}, location.origin);" : ''}</script></body>` });
  });
  await page.goto(`${origin}/#/play/snake-arena`);
  const frame = page.frames().find(item => item.url().includes('/games/snake-arena/'));
  await frame.waitForFunction(() => window.initialized);
  assert.equal(await page.locator('#stage').getAttribute('aria-busy'), 'true', 'HTML load is not readiness');
  await page.evaluate(() => window.postMessage({ type: 'sg:ready', version: 1 }, location.origin));
  assert.equal(await page.locator('#stage').getAttribute('aria-busy'), 'true', 'wrong source window is rejected');
  await page.clock.fastForward(20001);
  assert.equal(await page.locator('#stageMsg').isVisible(), true);
  assert.match(await page.locator('#stageMsg').innerText(), /تعذّر تشغيل/);
  await page.locator('#gameRetry').click();
  await page.waitForFunction(() => document.querySelector('#stage').getAttribute('aria-busy') === 'false' && document.querySelector('#stageMsg').hidden);
  assert.equal(requests, 2);
});

test('phone frames keep the loading hint and both retry actions inside the player', async t => {
  const page = await pageFor(t, { viewport: { width: 320, height: 640 }, hasTouch: true, isMobile: true });
  await page.clock.install();
  let requests = 0;
  await page.route('**/games/rail-rush/index.html', route => {
    requests++;
    return route.fulfill({ contentType: 'text/html', body: requests === 1 ? '<title>Waiting</title>' :
      "<script>parent.postMessage({type:'sg:ready',version:1}, location.origin)</script>" });
  });
  await page.goto(origin + '/#/play/rail-rush');
  await page.locator('.stage-cue .keys').waitFor();
  await page.evaluate(() => document.fonts.ready);
  const fits = async selector => {
    for (const viewport of [{ width: 568, height: 320 }, { width: 320, height: 640 }]) {
      await page.setViewportSize(viewport);
      const outside = await page.locator(selector).evaluateAll(els => {
        const stage = document.querySelector('#stage').getBoundingClientRect();
        return els.filter(el => {
          const box = el.getBoundingClientRect();
          return !box.height || box.top < stage.top || box.bottom > stage.bottom ||
            box.left < stage.left || box.right > stage.right;
        }).map(el => el.className);
      });
      assert.deepEqual(outside, [], 'visible at ' + viewport.width);
    }
  };
  await fits('.stage-thumb,.stage-load-title,.stage-cue,.stage-cue-act,.stage-cue .kc');
  await page.clock.fastForward(20001);
  await page.locator('#stageMsg').waitFor();
  assert.equal(await page.locator('.stage-actions .pbtn').count(), 2);
  await fits('#stageMsg b,#stageMsg span,.stage-actions .pbtn');
  await page.tap('#gameRetry');
  await page.waitForFunction(() => document.querySelector('#stage')?.getAttribute('aria-busy') === 'false' && document.querySelector('#stageMsg').hidden);
  assert.equal(requests, 2);
});

test('a runtime failure disposes the game and rejects stale messages before retrying', async t => {
  const page = await pageFor(t);
  await page.clock.install();
  let requests = 0;
  await page.route('**/games/snake-arena/index.html', route => {
    requests++;
    return route.fulfill({ contentType: 'text/html', body: '<script>setInterval(function(){parent.runtimeTicks=(parent.runtimeTicks||0)+1},10);parent.postMessage({type:"sg:ready",version:1},location.origin)</script>' });
  });
  const frame = await openGame(page);
  await page.clock.fastForward(50);
  await page.evaluate(() => { window.failedWindow = document.querySelector('#stage iframe').contentWindow; });
  await frame.evaluate(() => parent.postMessage({ type: 'sg:error', version: 1, message: 'runtime failure' }, location.origin));
  await page.locator('#stageMsg').waitFor({ state: 'visible' });
  assert.equal(await page.locator('#stage iframe').count(), 0);
  const ticks = await page.evaluate(() => window.runtimeTicks);
  await page.clock.fastForward(1000);
  assert.equal(await page.evaluate(() => window.runtimeTicks), ticks, 'failed game timers have stopped');
  await page.locator('#gameRetry').click();
  await page.waitForFunction(() => document.querySelector('#stage').getAttribute('aria-busy') === 'false' && document.querySelector('#stageMsg').hidden);
  await page.evaluate(() => window.dispatchEvent(new MessageEvent('message', { source: window.failedWindow, origin: location.origin, data: { type: 'sg:error', version: 1 } })));
  assert.equal(await page.locator('#stageMsg').isVisible(), false, 'the removed game cannot fail its replacement');
  assert.equal(await page.locator('#stage iframe').count(), 1);
  assert.equal(requests, 2);
});

test('the portal sound button mutes a game opened from a folder, where it has its own storage', async t => {
  const page = await pageFor(t);
  // Browsers differ in file:// storage scoping. Force per-path preference keys so the
  // game cannot read the portal's stored mute and must follow the portal's message.
  await page.addInitScript(() => {
    const get = Storage.prototype.getItem, set = Storage.prototype.setItem;
    const scoped = key => /^sg:site:(muted|motion)$/.test(key) ? location.pathname + ':' + key : key;
    Storage.prototype.getItem = function (key) { return get.call(this, scoped(key)); };
    Storage.prototype.setItem = function (key, value) { return set.call(this, scoped(key), value); };
  });
  await page.goto(pathToFileURL(path.join(root, 'index.html')).href + '#/play/snake-arena');
  await page.waitForFunction(() => document.querySelector('#stage').getAttribute('aria-busy') === 'false' && document.querySelector('#stageMsg').hidden);
  const frame = page.frames().find(item => item.url().includes('/games/snake-arena/'));
  assert.equal(await frame.evaluate(() => Kit.audio.muted), false);
  await page.locator('#muteBtn').click();
  await frame.waitForFunction(() => Kit.audio.muted);
  assert.equal(await page.locator('#muteBtn').getAttribute('aria-pressed'), 'true');
  await page.locator('#muteBtn').click();
  await frame.waitForFunction(() => !Kit.audio.muted);
});

test('selected and hovered category chips and fullscreen controls meet normal text contrast', async t => {
  const page = await pageFor(t);
  await page.goto(origin);
  const colors = await page.locator('#chips .chip').evaluateAll(chips => chips.map(chip => ({ color: getComputedStyle(chip).getPropertyValue('--cc').trim(), text: chip.textContent })));
  for (const item of colors) {
    const channels = item.color.slice(1).match(/../g).map(value => parseInt(value, 16));
    assert.ok(contrast(channels, [255, 255, 255]) >= 4.5, item.text + ': ' + contrast(channels, [255, 255, 255]));
  }
  await openGame(page);
  for (const hover of [false, true]) {
    if (hover) await page.locator('#fsBtn').hover();
    // Sample at the end of the CSS transition, not its intermediate colors.
    await page.locator('#fsBtn').evaluate(el => el.getAnimations().forEach(animation => animation.finish()));
    const colors = await page.locator('#fsBtn').evaluate(el => ({ foreground: getComputedStyle(el).color, background: getComputedStyle(el).backgroundColor }));
    assert.ok(contrast(rgb(colors.foreground), rgb(colors.background)) >= 4.5, JSON.stringify(colors));
  }
});

test('leaving portal fullscreen pauses the still-visible game', async t => {
  const page = await pageFor(t);
  const frame = await openGame(page);
  await page.locator('#fsBtn').click();
  await page.waitForFunction(() => document.fullscreenElement === document.querySelector('#stage'));
  await page.waitForFunction(() => {
    const iframe = document.querySelector('#stage iframe');
    return iframe.clientWidth === innerWidth && iframe.clientHeight === innerHeight && iframe.contentWindow.innerWidth === innerWidth && iframe.contentWindow.innerHeight === innerHeight;
  });
  await clickControl(frame, '#btnPlay');
  await frame.waitForFunction(() => window.__game.mode === 'play');
  await page.evaluate(() => document.exitFullscreen());
  await frame.waitForFunction(() => window.__game.mode === 'paused');
  const snapshot = () => ({ time: window.__game.state.elapsed, player: [window.__game.state.x, window.__game.state.z] });
  const frozen = await frame.evaluate(snapshot);
  await page.waitForTimeout(250);
  assert.deepEqual(await frame.evaluate(snapshot), frozen);
});

test('portal metadata preserves board controls at classroom laptop height and numeric ranges read left-to-right', async t => {
  const page = await pageFor(t);
  await page.setViewportSize({ width: 1280, height: 720 });
  const frame = await openGame(page, 'tic-tac-toe');
  await page.evaluate(() => document.fonts.ready);
  await frame.evaluate(() => document.fonts.ready);
  await frame.locator('.original').click();
  await frame.locator('#localButton').click();
  await frame.locator('#gameBoard [data-move="0"]').click();
  const geometry = () => page.evaluate(() => ({
    width: document.querySelector('#stage').getBoundingClientRect().width,
    bottom: document.querySelector('#playBar').getBoundingClientRect().bottom,
    height: innerHeight
  }));
  const initial = await geometry();
  assert.ok(initial.bottom <= initial.height, `play bar ends at ${initial.bottom}, beyond ${initial.height}px viewport`);
  const controls = await frame.locator('.match-actions button:visible').evaluateAll(buttons => buttons.map(button => {
    const box = button.getBoundingClientRect();
    return { id: button.id, top: box.top, bottom: box.bottom, left: box.left, right: box.right, width: innerWidth, height: innerHeight };
  }));
  assert.ok(controls.length >= 2, 'pause and change-mode controls are present during play');
  for (const control of controls) {
    assert.ok(control.top >= 0 && control.bottom <= control.height && control.left >= 0 && control.right <= control.width, `${control.id} is clipped: ${JSON.stringify(control)}`);
  }
  // Repeated layout requests at the same viewport must converge to the same
  // frame width, rather than alternate at the play bar's wrapping breakpoint.
  for (let i = 0; i < 4; i++) {
    await page.evaluate(() => window.dispatchEvent(new Event('resize')));
    // The handler also performs a trailing fit after its 120ms debounce.
    // Measure after that pass, not only the immediate resize callback.
    await page.waitForTimeout(150);
    const next = await geometry();
    assert.ok(Math.abs(next.width - initial.width) <= 1, `frame width oscillated: ${initial.width} -> ${next.width}`);
    assert.ok(next.bottom <= next.height, `resized play bar ends at ${next.bottom}`);
  }
  const range = await page.locator('.pb-meta .players').filter({ hasText: 'حوالي' }).evaluate(label => {
    const node = label.firstChild, match = /\d+–\d+/.exec(node.textContent);
    const index = match.index, end = index + match[0].length;
    const first = document.createRange(), last = document.createRange();
    first.setStart(node, index); first.setEnd(node, index + 1);
    last.setStart(node, end - 1); last.setEnd(node, end);
    return { first: first.getBoundingClientRect().x, last: last.getBoundingClientRect().x };
  });
  assert.ok(range.first < range.last, `duration range is visually reversed: ${JSON.stringify(range)}`);
});

test('minute counts agree with their number in round estimates', async t => {
  const page = await pageFor(t);
  await page.goto(origin);
  const tip = slug => page.locator(`#app .tile[data-slug="${slug}"]`).first().getAttribute('title');
  // 3-10 take دقائق, 11 and above دقيقة; a range agrees with its last number.
  assert.match(await tip('lucky-lake'), /⁦3–10⁩ دقائق للجولة/);
  assert.match(await tip('merge-2048'), /⁦5–15⁩ دقيقة للجولة/);
  for (const slug of ['chaos-island', 'seek-zoom', 'steady-hand'])
    assert.match(await tip(slug), /دقيقة أو أقل للجولة/);
});

test('SSG home hydrates in place without replacing bento hero nodes, deep links clear sg-nonhome, and sg:error forwards sub', async t => {
  const page = await pageFor(t);
  await page.addInitScript(() => {
    window.__ssgProbe = { hadSsg: false, heroImgBefore: null, bentoBefore: null, sawNonhome: false };
    new MutationObserver(() => {
      if (!window.__ssgProbe.hadSsg) {
        const app = document.getElementById('app');
        if (app && app.getAttribute('data-ssg') === 'home') {
          window.__ssgProbe.hadSsg = true;
          window.__ssgProbe.bentoBefore = app.querySelector('.bento-sec');
          window.__ssgProbe.heroImgBefore = app.querySelector('.bento-grid .hero-tile img');
        }
      }
      if (document.documentElement && document.documentElement.classList.contains('sg-nonhome')) window.__ssgProbe.sawNonhome = true;
    }).observe(document, { childList: true, subtree: true, attributes: true });
  });
  await page.goto(origin);
  await page.waitForFunction(() => document.querySelectorAll('.catalog-grid .tile').length > 20);
  const homeState = await page.evaluate(() => ({
    hadSsg: window.__ssgProbe.hadSsg,
    hasDataSsgAfter: document.getElementById('app').hasAttribute('data-ssg'),
    hasNonhomeAfter: document.documentElement.classList.contains('sg-nonhome'),
    sameBento: !window.__ssgProbe.hadSsg || window.__ssgProbe.bentoBefore === document.querySelector('.bento-sec'),
    sameHeroImg: !window.__ssgProbe.hadSsg || window.__ssgProbe.heroImgBefore === document.querySelector('.bento-grid .hero-tile img'),
    heroSrc: document.querySelector('.bento-grid .hero-tile img')?.getAttribute('src') || '',
    tier2Src: document.querySelector('.catalog-grid .tile[data-slug="snake-arena"] img')?.getAttribute('data-src') ||
      document.querySelector('.catalog-grid .tile[data-slug="snake-arena"] img')?.getAttribute('src') || '',
    deferred: document.querySelectorAll('.catalog-grid img[data-src]:not([src])').length
  }));
  assert.equal(homeState.hasDataSsgAfter, false, 'data-ssg is removed after hydration');
  assert.equal(homeState.hasNonhomeAfter, false, 'sg-nonhome is cleared on home');
  assert.ok(homeState.deferred > 0, 'below-fold tiles wait for the viewport before requesting artwork');
  assert.equal(homeState.sameBento, true, 'SSG hydration preserves .bento-sec DOM node in place');
  assert.equal(homeState.sameHeroImg, true, 'SSG hydration preserves decoded hero <img> in place');
  if (homeState.hadSsg) {
    assert.ok(homeState.heroSrc.startsWith('data:image/svg+xml,'), 'Tier-1 hero thumbnail is inlined');
    assert.equal(homeState.tier2Src, 'games/snake-arena/thumb.svg', 'Tier-2 thumbnail loads from external thumb.svg');
  }

  // Verify IntersectionObserver upgrades approaching Tier-2 lazy thumbnails to eager.
  await page.locator('.catalog-grid .tile[data-slug="snake-arena"]').scrollIntoViewIfNeeded();
  await page.waitForFunction(() => {
    const img = document.querySelector('.catalog-grid .tile[data-slug="snake-arena"] img');
    return img && img.getAttribute('loading') === 'eager' && img.getAttribute('src') === 'games/snake-arena/thumb.svg' && img.complete && img.naturalWidth > 0;
  });

  // Deep link to a category clears sg-nonhome and renders cleanly.
  const deep = await pageFor(t);
  await deep.goto(`${origin}/#/c/speed`);
  await deep.waitForFunction(() => document.body.className === 'route-cat' && document.querySelectorAll('#app .tile').length > 0);
  assert.equal(await deep.evaluate(() => document.documentElement.classList.contains('sg-nonhome')), false);
  assert.equal(await deep.evaluate(() => document.getElementById('app').hasAttribute('data-ssg')), false);

  // Verify sg:error forwards normalized error subcategory to SGTelemetry.fail(kind, sub).
  const errPage = await pageFor(t);
  await errPage.addInitScript(() => {
    window.__tmFails = [];
    const orig = window.SGTelemetry;
    Object.defineProperty(window, 'SGTelemetry', {
      configurable: true,
      get() { return this.__sgTm; },
      set(v) {
        this.__sgTm = Object.assign({}, v, { fail(kind, sub) { window.__tmFails.push([kind, sub]); } });
      }
    });
    if (orig) window.SGTelemetry = orig;
  });
  await errPage.route('**/games/snake-arena/index.html', route => route.fulfill({
    contentType: 'text/html',
    body: '<script>parent.postMessage({type:"sg:ready",version:1},location.origin)</script>'
  }));
  const frame = await openGame(errPage, 'snake-arena');
  await frame.evaluate(() => parent.postMessage({ type: 'sg:error', version: 1, sub: 'webgl' }, location.origin));
  await errPage.locator('#stageMsg').waitFor({ state: 'visible' });
  assert.deepEqual(await errPage.evaluate(() => window.__tmFails), [['x', 'webgl']]);
});

test('home DOM diet omits dead .fb nodes and inline image handlers, lazily creates .fb on error, and hydrates Surprise blurb', async t => {
  const page = await pageFor(t);
  await page.route('**/games/snake-arena/thumb.svg', route => route.abort());
  await page.goto(origin);
  await page.waitForFunction(() => document.querySelectorAll('.catalog-grid .tile').length > 20);
  await page.waitForFunction(() => document.querySelector('.bento-grid .hero-tile')?.classList.contains('loaded'));
  assert.equal(await page.locator('#app img[onload], #app img[onerror], #surpriseModal img[onerror]').count(), 0, 'no inline onload/onerror attributes on portal images');
  assert.equal(await page.locator('.bento-grid .tile .fb').count(), 0, 'loaded bento tiles mount zero dead .fb nodes');

  // Scroll broken Tier-2 thumbnail into view -> capture-phase error listener adds .noimg and creates .fb lazily.
  const brokenTile = page.locator('.catalog-grid .tile[data-slug="snake-arena"]');
  await brokenTile.scrollIntoViewIfNeeded();
  await page.waitForFunction(() => {
    const tile = document.querySelector('.catalog-grid .tile[data-slug="snake-arena"]');
    return tile && tile.classList.contains('noimg') && !tile.querySelector('img') && !!tile.querySelector('.fb .fb-title');
  });
  const fbInfo = await brokenTile.evaluate(tile => ({
    emoji: tile.querySelector('.fb-emoji')?.textContent || '',
    title: tile.querySelector('.fb-title')?.textContent || '',
    fbs: tile.style.getPropertyValue('--fbs')
  }));
  assert.ok(fbInfo.emoji.length > 0, 'lazy fallback includes category emoji');
  assert.equal(fbInfo.title, 'ساحة الثعابين', 'lazy fallback includes game title');
  assert.match(fbInfo.fbs, /cqw$/, 'lazy fallback computes --fbs sizing on error only');

  // Opening Surprise modal lazily populates .roulette-blurb from catalog-details.js in built mode.
  await page.locator('#surprise').click();
  await page.locator('#surprisePlay:not([disabled])').waitFor();
  await page.waitForFunction(() => (document.querySelector('#surpriseModal .roulette-blurb')?.textContent || '').trim().length > 0);
  assert.ok((await page.locator('#surpriseModal .roulette-blurb').textContent()).trim().length > 0, 'Surprise modal shows game blurb');
});

test('Bento Hero re-ranking, Play-Next v2 (2P boost + zero session ping-pong), and 15s 0-round Stage Rescue card', async t => {
  const page = await pageFor(t);
  await page.goto(origin);
  const bentoSlugs = await page.locator('.bento-grid .tile').evaluateAll(els => els.map(e => e.dataset.slug));
  assert.deepEqual(bentoSlugs, [
    'tunnel-blitz', 'penalty-cup', 'seek-zoom', 'splat-strike',
    'road-hopper', 'word-garden', 'drift-king', 'free-kick', 'magic-crayon'
  ], 'top-9 Bento Hero reflects data-verified high-retention stars');
  for (const demoted of ['skybound-golf']) {
    assert.equal(bentoSlugs.includes(demoted), false, `${demoted} demoted out of Bento Hero`);
  }

  // Play-Next v2: 2P continuity + strict exclusion of session-played games (zero A -> B -> A ping-pong).
  await openGame(page, 'penalty-cup');
  const railA = await page.locator('.side-next-grid .tile').evaluateAll(els => els.map(e => e.dataset.slug));
  assert.equal(railA.length, 3);
  assert.equal(railA.includes('penalty-cup'), false);
  const railA2p = await page.evaluate(slugs => slugs.filter(s => /[2-9]/.test(GAMES.find(g => g.slug === s).players)).length, railA);
  assert.ok(railA2p >= 2, '2P sports game boosts 2P games in Play-Next rail: ' + JSON.stringify(railA));

  // Navigate A -> B via Play-Next rail: A must be strictly excluded from B's rail and recommendations.
  const nextSlug = railA[0];
  await page.locator(`.side-next-grid .tile[data-slug="${nextSlug}"]`).click();
  await page.waitForFunction(s => {
    const f = document.querySelector('#stage iframe');
    return location.hash === '#/play/' + s && f && f.src.includes('/games/' + s + '/') && document.querySelector('#stage')?.getAttribute('aria-busy') === 'false';
  }, nextSlug);
  const railB = await page.locator('.side-next-grid .tile').evaluateAll(els => els.map(e => e.dataset.slug));
  assert.equal(railB.includes('penalty-cup'), false, 'sessionPlayed strictly prevents A -> B -> A ping-pong');
  assert.equal(railB.includes(nextSlug), false);

  // 0-Round Stage Rescue Card: appears after 15s idle with 0 rounds, never steals focus, hides when a round starts.
  const rescue = await pageFor(t);
  await rescue.clock.install();
  await rescue.route('**/games/snake-arena/index.html', route => route.fulfill({
    contentType: 'text/html',
    body: '<script>parent.postMessage({type:"sg:ready",version:1},location.origin)</script>'
  }));
  const frame = await openGame(rescue, 'snake-arena');
  await rescue.clock.fastForward(14000);
  assert.equal(await rescue.locator('#nextCard').isVisible(), false, 'rescue card waits full 15s');
  await rescue.clock.fastForward(1500);
  await rescue.locator('#nextCard.show.next-rescue').waitFor();
  assert.match(await rescue.locator('#nextCard').innerText(), /جرّب لعبة أخرى/);
  assert.notEqual(await rescue.evaluate(() => !!document.activeElement?.closest?.('#nextCard')), true, 'rescue card never steals focus');
  // Starting a round immediately hides the rescue card.
  await frame.evaluate(() => parent.postMessage({ type: 'sg:round', version: 1, phase: 'start', result: '' }, location.origin));
  await rescue.waitForFunction(() => document.querySelector('#nextCard').hidden);
});

test('Surprise Modal v2 (70% Hidden Gems + 3 filter pills), New Student chip, 25-min period reset, and .tile-fav opacity', async t => {
  const page = await pageFor(t);
  await page.addInitScript(() => {
    localStorage.setItem('sg:site:recent', '["lucky-lake"]');
    localStorage.setItem('sg:site:favs', '["drift-king"]');
    localStorage.setItem('sg:snake-arena:stars', '12');
  });
  await page.goto(origin);

  // Resting opacity of .tile-fav is 0.35 unfavorited, 0.8 when favorited (.on) once SSG hydration transition settles.
  await page.waitForFunction(() => {
    const rest = document.querySelector('.bento-grid .tile-fav[data-fav-slug="tunnel-blitz"]');
    const fav = document.querySelector('.bento-grid .tile-fav[data-fav-slug="drift-king"]');
    return rest && fav && fav.classList.contains('on') && Math.abs(parseFloat(getComputedStyle(fav).opacity) - 0.8) < 0.02;
  }, null, { timeout: 3000 });
  const opacities = await page.evaluate(() => ({
    rest: parseFloat(getComputedStyle(document.querySelector('.bento-grid .tile-fav[data-fav-slug="tunnel-blitz"]')).opacity),
    fav: parseFloat(getComputedStyle(document.querySelector('.bento-grid .tile-fav[data-fav-slug="drift-king"]')).opacity)
  }));
  assert.ok(Math.abs(opacities.rest - 0.35) < 0.02, 'unfavorited .tile-fav resting opacity is 0.35: ' + opacities.rest);
  assert.ok(Math.abs(opacities.fav - 0.8) < 0.02, 'favorited .tile-fav resting opacity is 0.8: ' + opacities.fav);

  // Returning PC within the same period keeps its recent shelf; no starter game means no starter strip.
  await page.locator('.recent-grid .tile[data-slug="lucky-lake"]').waitFor();
  assert.equal(await page.locator('#app a.starter').count(), 0, 'no starter banner or strip without a starter game');

  // Surprise Modal v2: 70% Hidden Gems excludes hot 1..6 and filter pills tailor picks.
  await page.evaluate(() => { Math.random = () => 0.1; });
  await page.locator('#surprise').click();
  await page.locator('#surprisePlay:not([disabled])').waitFor();
  assert.equal(await page.locator('#surpriseModal .roulette-pill').count(), 3, '3 filter pills inside Surprise modal');
  const gemSlug = await page.locator('#surprisePlay').getAttribute('data-slug');
  assert.equal(await page.evaluate(s => {
    const g = GAMES.find(x => x.slug === s);
    return !!g && !g.hidden && !g.starter && !(typeof g.hot === 'number' && g.hot <= 6);
  }, gemSlug), true, '70% Hidden Gems bucket excludes top-6 Bento hero: ' + gemSlug);

  await page.locator('#surpriseModal .roulette-pill[data-sfilter="friends"]').click();
  await page.locator('#surprisePlay:not([disabled])').waitFor();
  const friendSlug = await page.locator('#surprisePlay').getAttribute('data-slug');
  assert.equal(await page.evaluate(s => /[2-9]/.test(GAMES.find(x => x.slug === s).players), friendSlug), true, '2P pill picks a 2P game: ' + friendSlug);

  await page.locator('#surpriseModal .roulette-pill[data-sfilter="short"]').click();
  await page.locator('#surprisePlay:not([disabled])').waitFor();
  const shortSlug = await page.locator('#surprisePlay').getAttribute('data-slug');
  assert.equal(await page.evaluate(s => {
    const g = GAMES.find(x => x.slug === s);
    return Array.isArray(g.roundMinutes) && g.roundMinutes[1] <= 3;
  }, shortSlug), true, 'short pill picks a <=3m quick-round game: ' + shortSlug);
  await page.locator('#surpriseClose').click();

  // Clicking New Student clears recent, stamps periodStart, preserves favs & stars, and drops the recent shelf.
  await page.locator('#newStudentBtn').click();
  await page.waitForFunction(() => !document.querySelector('.recent-grid') && Number(localStorage.getItem('sg:site:periodStart') || '0') > 0);
  const afterNs = await page.evaluate(() => ({
    recent: JSON.parse(localStorage.getItem('sg:site:recent') || '[]'),
    favs: JSON.parse(localStorage.getItem('sg:site:favs') || '[]'),
    stars: localStorage.getItem('sg:snake-arena:stars'),
    periodStart: Number(localStorage.getItem('sg:site:periodStart') || '0')
  }));
  assert.deepEqual(afterNs.recent, [], 'New Student clears recent shelf');
  assert.deepEqual(afterNs.favs, ['drift-king'], 'New Student preserves favorites');
  assert.equal(afterNs.stars, '12', 'New Student never wipes stars/cosmetics');
  assert.ok(afterNs.periodStart > 0, 'New Student stamps sg:site:periodStart');

  // 25-minute Kuwait school period gap automatically triggers fresh period boundary on next load.
  const p2 = await pageFor(t);
  await p2.addInitScript(() => {
    localStorage.setItem('sg:site:recent', '["lucky-lake","drift-king"]');
    localStorage.setItem('sg:site:lastActive', String(Date.now() - 26 * 60 * 1000));
  });
  await p2.goto(origin);
  await p2.locator('.bento-grid .tile').first().waitFor();
  await p2.waitForFunction(() => !document.querySelector('.recent-grid') && Number(localStorage.getItem('sg:site:periodStart') || '0') > 0);
  const afterGap = await p2.evaluate(() => ({
    recent: JSON.parse(localStorage.getItem('sg:site:recent') || '[]'),
    periodStart: Number(localStorage.getItem('sg:site:periodStart') || '0')
  }));
  assert.deepEqual(afterGap.recent, [], '25-min period gap clears stale recent shelf');
  assert.ok(afterGap.periodStart > 0, '25-min period gap stamps fresh periodStart');
});



test('arrow keys follow the RTL grid and the wide hero without hijacking a favorite button', async t => {
  const page = await pageFor(t);
  await page.goto(origin);
  const tiles = page.locator('.bento-grid .tile');
  await tiles.first().focus();
  await page.keyboard.press('ArrowLeft');
  assert.equal(await tiles.nth(1).evaluate(tile => document.activeElement === tile), true);
  await page.keyboard.press('ArrowRight');
  assert.equal(await tiles.first().evaluate(tile => document.activeElement === tile), true);
  const favorites = page.locator('.bento-grid .tile-fav');
  await favorites.first().focus();
  await page.keyboard.press('ArrowLeft');
  assert.equal(await favorites.first().evaluate(btn => document.activeElement === btn), true);
  const catalog = page.locator('.catalog-grid .tile');
  await catalog.first().focus();
  await page.keyboard.press('ArrowDown');
  const next = await page.evaluate(() => document.activeElement.dataset.slug);
  assert.ok(next && next !== await catalog.first().getAttribute('data-slug'));
  await page.waitForFunction(() => document.activeElement.querySelector('img')?.naturalWidth > 0);
});

test('touch hearts stay clear of badges at phone width and tapping them never launches a game', async t => {
  const page = await pageFor(t, { hasTouch: true, isMobile: true, viewport: { width: 320, height: 844 } });
  await page.goto(origin);
  const hearts = page.locator('.bento-grid .tile-fav');
  await hearts.first().waitFor();
  await page.evaluate(() => document.fonts.ready);
  const clear = await hearts.evaluateAll(buttons => buttons.every(button => {
    const rect = button.getBoundingClientRect();
    const badges = button.parentElement.querySelectorAll('.badge');
    return rect.width >= 44 && rect.height >= 44 && Array.from(badges).every(badge => {
      const b = badge.getBoundingClientRect();
      return b.right <= rect.left || b.top >= rect.bottom;
    });
  }));
  assert.ok(clear);
  await hearts.first().tap({ position: { x: 5, y: 22 } });
  assert.equal(await hearts.first().getAttribute('aria-pressed'), 'true');
  assert.ok(await page.locator('body.route-home').count());
  await page.reload();
  assert.equal(await hearts.first().getAttribute('aria-pressed'), 'true');
});

test('removing favorites keeps the next heart in focus and offers the home link when empty', async t => {
  const page = await pageFor(t, { viewport: { width: 960, height: 540 } });
  await page.goto(origin);
  await page.waitForSelector('.catalog-grid .tile');
  await page.evaluate(() => {
    const slugs = Array.from(document.querySelectorAll('.catalog-grid .tile'), tile => tile.dataset.slug);
    localStorage.setItem('sg:site:favs', JSON.stringify(slugs));
  });
  await page.locator('#chips a[href="#/favorites"]').click();
  const buttons = page.locator('.favorites-grid .tile-fav');
  const current = buttons.nth(29);
  await current.focus();
  await current.evaluate(button => button.scrollIntoView({ block: 'center' }));
  const before = await page.evaluate(() => scrollY);
  assert.ok(before > 0);
  const next = await buttons.nth(30).getAttribute('data-fav-slug');
  await page.keyboard.press('Space');
  assert.equal(await page.evaluate(() => document.activeElement.dataset.favSlug), next);
  assert.ok(Math.abs(await page.evaluate(() => scrollY) - before) <= 1);
  await page.evaluate(() => localStorage.setItem('sg:site:favs', JSON.stringify(['road-hopper'])));
  await page.reload();
  await buttons.first().focus();
  await page.keyboard.press('Enter');
  assert.equal(await page.locator('#app .empty .big-btn').evaluate(a => document.activeElement === a), true);
});

test('on a narrow display without IntersectionObserver the catalog still loads and opens games', async t => {
  const page = await pageFor(t);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => { window.IntersectionObserver = undefined; });
  await page.goto(origin);
  const game = page.locator('.catalog-grid .tile[data-slug="cloud-hop"]');
  await game.scrollIntoViewIfNeeded();
  await page.waitForFunction(() => document.querySelector('.catalog-grid .tile[data-slug="cloud-hop"] img')?.naturalWidth > 0);
  assert.equal(await page.locator('.grid img[data-src]').count(), 0);
  await game.click();
  await page.waitForFunction(() => document.querySelector('#stage')?.getAttribute('aria-busy') === 'false');
  await page.frameLocator('#stage iframe').locator('#btnPlay').click();
  await page.frameLocator('#stage iframe').locator('#btnPause').waitFor();
});

test('jumping to the last phone catalog row loads its artwork without changing the page height', async t => {
  const page = await pageFor(t);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(origin);
  const last = page.locator('.catalog-grid .tile').last();
  await last.waitFor({ state: 'attached' });
  await page.evaluate(() => document.fonts.ready);
  const initial = await page.evaluate(() => document.body.scrollHeight);
  await last.focus();
  await page.waitForFunction(() => {
    const tile = document.activeElement;
    const bounds = tile.getBoundingClientRect();
    return bounds.top < innerHeight && bounds.bottom > 0 && tile.querySelector('img')?.naturalWidth > 0;
  });
  assert.equal(await page.evaluate(() => document.body.scrollHeight), initial);
  const lastCard = last.locator('..');
  await lastCard.locator('.tile-fav').click();
  assert.equal(await lastCard.locator('.tile-fav').getAttribute('aria-pressed'), 'true');
  const favorite = page.locator('.favorites-grid .tile').first();
  await favorite.focus();
  await page.waitForFunction(() => document.activeElement.querySelector('img')?.naturalWidth > 0);
  assert.equal(await favorite.getAttribute('data-slug'), await last.getAttribute('data-slug'));
});

test('compact Arabic titles and touch targets fit alongside an available offline update', async t => {
  const page = await pageFor(t, {
    viewport: { width: 320, height: 680 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce'
  });
  await openGame(page, 'dino-3d');
  await page.evaluate(() => document.fonts.ready);
  for (const [width, height] of [[320, 680], [390, 844], [568, 320], [800, 450]]) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const problems = await page.evaluate(() => {
      const bar = document.querySelector('.play-bar');
      const note = document.querySelector('#updateNote');
      // Simulate the verified-worker offer without reloading the active game.
      bar.insertBefore(note, bar.querySelector('.pb-btns'));
      const title = bar.querySelector('.pb-title');
      const issues = [];
      for (const show of [false, true]) {
        note.hidden = !show;
        bar.classList.toggle('has-update', show);
        if (title.scrollWidth > title.clientWidth + 1 || title.scrollHeight > title.clientHeight + 1 ||
            title.clientWidth < 1) issues.push('title clipped');
        const rect = bar.getBoundingClientRect();
        if (rect.left < -1 || rect.right > innerWidth + 1 || rect.bottom > innerHeight + 1 ||
            bar.scrollWidth > bar.clientWidth + 1) issues.push('toolbar overflow');
        for (const target of bar.querySelectorAll('.pbtn, .update-note:not([hidden])')) {
          if (target.offsetWidth < 44 || target.offsetHeight < 44) issues.push('small target ' + target.id);
        }
      }
      note.hidden = true;
      bar.classList.remove('has-update');
      return issues;
    });
    assert.deepEqual(problems, [], 'toolbar at width ' + width);
  }
});

test('a narrow RTL category strip reveals deep links and follows the keyboard across its separator', async t => {
  const page = await pageFor(t, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await page.goto(origin + '/#/c/skills');
  await page.waitForSelector('#chips a.on');
  await page.evaluate(() => document.fonts.ready);
  const visibleLink = selector => page.locator('#chips a' + selector).evaluate(el => {
    const rect = el.getBoundingClientRect();
    return rect.left >= 0 && rect.right <= innerWidth ? el.hash : 'clipped';
  });
  assert.equal(await visibleLink('.on'), '#/c/skills');
  await page.locator('#chips a').first().focus();
  for (const [key, href] of [
    ['ArrowLeft', '#/quick/hot'], ['End', '#/quick/simple'], ['ArrowRight', '#/favorites'], ['Home', '#/']
  ]) {
    await page.keyboard.press(key);
    assert.equal(await visibleLink(':focus'), href);
  }
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  await page.waitForSelector('.route-quick .chip-toggle.on');
  assert.equal(await visibleLink('.on'), '#/');
  assert.equal(await page.evaluate(() => scrollY), 0);
});

test('vertical arrows reach adjacent shelves and Home and End reach the ends of a game grid', async t => {
  const page = await pageFor(t);
  await page.goto(origin);
  const featured = page.locator('.bento-grid .tile');
  await featured.last().focus();
  await page.keyboard.press('ArrowDown');
  assert.ok(await page.evaluate(() => document.activeElement.matches('.new-grid a.tile')));
  await page.keyboard.press('ArrowUp');
  assert.ok(await page.evaluate(() => document.activeElement.matches('.bento-grid a.tile')));
  const catalog = page.locator('.catalog-grid a.tile');
  await catalog.first().focus();
  await page.keyboard.press('End');
  assert.ok(await catalog.last().evaluate(a => document.activeElement === a));
  await page.waitForFunction(() => document.activeElement.querySelector('img')?.naturalWidth > 0);
  await page.keyboard.press('Home');
  assert.ok(await catalog.first().evaluate(a => document.activeElement === a));
  await page.keyboard.press('ArrowUp');
  assert.ok(await page.evaluate(() => document.activeElement.matches('.friends-grid a.tile')));
  await page.keyboard.press('ArrowDown');
  assert.ok(await page.evaluate(() => document.activeElement.matches('.catalog-grid a.tile')));
});

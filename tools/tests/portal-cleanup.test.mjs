import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChromium } from '../browser.mjs';
import { animationFrames, fontsReady } from '../page-wait.mjs';
import { startTestServer } from '../test-server.mjs';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const root = process.env.SG_ROOT ? path.resolve(repo, process.env.SG_ROOT) : repo;
const base = '/school-games/';
let browser, server, url;

before(async () => {
  server = await startTestServer(root, { base });
  url = server.origin + base;
  browser = await launchChromium();
});

after(async () => {
  await browser?.close();
  await server?.close();
});

async function newPage(t, options = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block', ...options });
  t.after(() => context.close());
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  t.after(() => assert.deepEqual(errors, [], 'no uncaught browser errors'));
  return page;
}

async function slugs(page, selector = '#app .tile') {
  return page.locator(selector).evaluateAll(tiles => tiles.map(tile => tile.dataset.slug));
}

test('the web portal preloads both bold fonts once under its deployment path', async t => {
  const page = await newPage(t);
  const requests = [];
  page.on('request', req => {
    if (req.url().endsWith('-700-normal.woff2')) requests.push(req.url());
  });
  await page.goto(url);
  await fontsReady(page);
  const expected = ['baloo-bhaijaan-2-arabic', 'fredoka-latin'].map(name => url + 'shared/fonts/' + name + '-700-normal.woff2');
  const preloads = page.locator('link[rel="preload"][as="font"][crossorigin="anonymous"]');
  assert.deepEqual(await preloads.evaluateAll(links => links.map(link => link.href).sort()), expected);
  assert.deepEqual(requests.sort(), expected);
});

test('catalog logo settles after its entrance and stays still with reduced motion', async t => {
  const page = await newPage(t);
  await page.goto(url);
  const parts = page.locator('#logo .logo-word, #logo .logo-spark path');
  await parts.first().waitFor();
  const running = () => parts.evaluateAll(nodes => nodes.flatMap(node =>
    node.getAnimations().filter(a => a.playState === 'running').map(a => a.animationName)));
  assert.equal(await parts.count(), 3);
  await parts.evaluateAll(nodes => nodes.forEach(node => {
    for (const motion of node.getAnimations()) motion.finish();
  }));
  assert.deepEqual(await running(), []);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.reload();
  await parts.first().waitFor();
  assert.ok(await parts.evaluateAll(nodes => nodes.every(node => getComputedStyle(node).animationName === 'none')));
});

test('arrow keys connect the selected category to its games, including short landscape viewports', async t => {
  const page = await newPage(t);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 568, height: 320 });
  await page.goto(url);
  const first = page.locator('#app .tile-wrap > a.tile').first();
  const category = page.locator('#chips a.on');
  await fontsReady(page);
  await category.focus();
  await page.keyboard.press('Shift+ArrowDown');
  assert.ok(await category.evaluate(el => el === document.activeElement));
  for (const target of ['#/', '#/c/skills']) {
    if (target !== '#/') {
      await page.locator('#chips a[href="#/c/skills"]').focus();
      await page.keyboard.press('Enter');
      await page.waitForSelector('#chips a.on[href="#/c/skills"]');
    }
    await page.keyboard.press('ArrowDown');
    await animationFrames(page, 2);
    assert.ok(await first.evaluate(el => {
      const rect = el.getBoundingClientRect();
      return el === document.activeElement && rect.top >= document.querySelector('.topbar').getBoundingClientRect().bottom &&
        rect.bottom <= innerHeight;
    }));
    await page.keyboard.press('ArrowUp');
    assert.equal(await category.getAttribute('href'), target);
    assert.ok(await category.evaluate(el => el === document.activeElement));
  }
});

test('category chips replace the search box, and old search links open the home page', async t => {
  const page = await newPage(t);
  await page.goto(url + '#/search/pool');
  await page.waitForFunction(() => document.body.className === 'route-home');
  assert.equal(await page.locator('#q, #searchForm, .search').count(), 0, 'no search box');
  assert.ok(await page.locator('#chips a.chip[href^="#/c/"]').count() >= 4, 'consolidated category chips are shown');
  assert.equal(await page.locator('#quickFilters').count(), 0, 'single-row nav replaces second quick-filters bar');
  await page.locator('#chips a.chip[href="#/c/speed"]').click();
  await page.waitForFunction(() => document.body.className === 'route-cat');
  assert.ok((await slugs(page)).includes('penalty-cup'), 'grouped speed chip lists sports/speed games');
  await page.goto(url + '#/c/sports');
  await page.waitForFunction(() => document.body.className === 'route-cat');
  assert.ok((await slugs(page)).includes('penalty-cup'), 'direct catalog category links remain supported');
});

test('featured games lead the catalog in their stay-time rank without duplicating starter or showing hidden duds', async t => {
  const page = await newPage(t);
  await page.goto(url);
  const order = await slugs(page, '.catalog-grid .tile');
  const ranked = await page.evaluate(() => GAMES.filter(g => !g.hidden && typeof g.hot === 'number').sort((a, b) => a.hot - b.hot).map(g => g.slug));
  const hidden = await page.evaluate(() => GAMES.filter(g => g.hidden).map(g => g.slug));
  assert.ok(ranked.length >= 6, 'ranked featured games');
  assert.deepEqual(order.slice(0, ranked.length), ranked, 'featured games lead the catalog by rank without duplicating starter at tile #1');
  for (const slug of hidden) assert.equal(order.includes(slug), false, 'hidden game excluded from catalog: ' + slug);
});

test('a round end offers one play-next game that hides when the next round starts', async t => {
  const page = await newPage(t);
  await page.goto(url + '#/play/tunnel-blitz');
  await page.waitForFunction(() => !document.querySelector('#stage').classList.contains('loading'), null, { timeout: 20000 });
  const kit = 'document.querySelector("#stage iframe").contentWindow.Kit';
  assert.equal(await page.isVisible('#nextCard'), false, 'no card before a round ends');
  await page.evaluate(`${kit}.stats.round('a'); ${kit}.stats.end('lose', 1)`);
  await page.waitForSelector('#nextCard.show');
  const pick = await page.getAttribute('#nextCard .next-go', 'data-next');
  assert.ok(pick && pick !== 'tunnel-blitz', 'another game is offered');
  assert.equal(await page.evaluate(s => {
    const cur = GAMES.find(g => g.slug === 'tunnel-blitz');
    const g = GAMES.find(x => x.slug === s);
    return !!g && !g.hidden && !g.starter && (g.cats.some(c => cur.cats.includes(c)) || g.inputStyle === cur.inputStyle || !!g.hot);
  }, pick), true, 'the pick is a visible, non-starter, genre/input/quality-matched game');
  assert.notEqual(await page.evaluate(() => document.activeElement && document.activeElement.closest && document.activeElement.closest('#nextCard')), true, 'the card does not take focus');
  await page.evaluate(`${kit}.stats.round('b')`);
  await page.waitForFunction(() => document.querySelector('#nextCard').hidden);
  // A round that restarts at once never shows the card.
  await page.evaluate(`${kit}.stats.end('lose'); ${kit}.stats.round('c')`);
  await page.waitForTimeout(1500);
  assert.equal(await page.isVisible('#nextCard'), false, 'a quick restart shows no card');
  // ✕ hides it for the rest of the visit.
  await page.evaluate(`${kit}.stats.end('lose')`);
  await page.waitForSelector('#nextCard.show');
  await page.locator('#nextCard .next-x').click();
  await page.evaluate(`${kit}.stats.round('d'); ${kit}.stats.end('win')`);
  await page.waitForTimeout(1500);
  assert.equal(await page.isVisible('#nextCard'), false, 'closed for this visit');
  // The card opens the game it offers.
  await page.click('#restartBtn');
  await page.waitForFunction(() => !document.querySelector('#stage').classList.contains('loading'), null, { timeout: 20000 });
  await page.evaluate(`${kit}.stats.round('e'); ${kit}.stats.end('lose')`);
  await page.waitForTimeout(1500);
  assert.equal(await page.isVisible('#nextCard'), false, 'a restart keeps the visit closed');
  await page.goto(url + '#/play/beat-dash');
  await page.waitForFunction(() => !document.querySelector('#stage').classList.contains('loading'), null, { timeout: 20000 });
  await page.evaluate(`${kit}.stats.round('a'); ${kit}.stats.end('lose')`);
  await page.waitForSelector('#nextCard.show');
  const next = await page.getAttribute('#nextCard .next-go', 'data-next');
  assert.notEqual(next, 'tunnel-blitz', 'a game played just now is not offered again');
  await page.click('#nextCard .next-go');
  await page.waitForFunction(s => location.hash === '#/play/' + s, next);
});

test('a play-next suggestion leaves the game and toolbar free for touch at every size', async t => {
  const page = await newPage(t, { hasTouch: true, viewport: { width: 320, height: 568 }, reducedMotion: 'reduce' });
  await page.goto(url + '#/play/road-hopper');
  const game = page.frameLocator('#stage iframe');
  for (const id of ['btnPlay', 'btnPause', 'btnMenu']) await game.locator('#' + id).tap();
  await page.waitForSelector('#nextCard.show');
  await game.locator('#btnChars').tap();
  for (const [width, height] of [[320, 568], [390, 844], [844, 390], [768, 1024], [1280, 720]]) {
    await page.setViewportSize({ width, height });
    await animationFrames(page, 2, 'stage toolbar at ' + width);
    const rect = selector => page.locator(selector).boundingBox();
    const [bar, next, close] = await Promise.all(['#playBar', '#nextCard', '.next-x'].map(rect));
    assert.ok(next.y >= bar.y + bar.height, 'suggestion stays below the toolbar');
    assert.ok(next.x >= 0 && next.x + next.width <= width);
    assert.ok(close.width >= 44 && close.height >= 44);
  }
  await page.setViewportSize({ width: 320, height: 568 });
  await game.locator('#cBack').tap();
  await game.locator('#btnPlay').tap();
  await page.waitForSelector('#nextCard', { state: 'hidden' });
});

test('desktop and narrow grids retain DOM order, visible cards and RTL reading order', async t => {
  const page = await newPage(t);
  await page.goto(url);
  await fontsReady(page, 'portal catalog fonts');
  await page.evaluate(() => {
    window.savedTiles = Array.from(document.querySelectorAll('.catalog-grid .tile'));
  });
  const original = await slugs(page);
  for (const width of [1280, 390, 900, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await animationFrames(page, 2, `catalog layout at ${width}px`);
    const layout = await page.locator('.catalog-grid .tile').evaluateAll(tiles => tiles.map(tile => {
      const rect = tile.getBoundingClientRect(), style = getComputedStyle(tile);
      return { x: rect.x, y: rect.y, width: rect.width, height: rect.height, display: style.display, visibility: style.visibility };
    }));
    assert.deepEqual(await slugs(page), original, `DOM order at ${width}px`);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, `no page-wide horizontal overflow at ${width}px`);
    assert.equal(await page.evaluate(() => window.savedTiles.every((tile, index) => tile === document.querySelectorAll('.catalog-grid .tile')[index])), true, 'resize retains the same tile elements');
    for (let i = 0; i < layout.length; i++) {
      const tile = layout[i], previous = layout[i - 1];
      assert.ok(tile.width > 0 && tile.height > 0 && tile.display !== 'none' && tile.visibility !== 'hidden', `card ${i} remains visible at ${width}px`);
      assert.ok(tile.x >= -1 && tile.x + tile.width <= width + 1, `card ${i} fits the viewport at ${width}px`);
      if (previous) {
        assert.ok(tile.y >= previous.y - 1, 'DOM order never moves to an earlier visual row');
        if (Math.abs(tile.y - previous.y) < 1) assert.ok(tile.x < previous.x, 'each visual row reads right to left in DOM order');
      }
    }
  }
});

test('play keeps controls visible, offers keyboard-operable help and limits recommendations', async t => {
  const page = await newPage(t);
  await page.goto(url + '#/play/tic-tac-toe');
  await page.waitForFunction(() => {
    const stage = document.querySelector('#stage'), frame = stage?.querySelector('iframe');
    return stage && !stage.classList.contains('loading') && frame?.contentWindow?.Kit && frame.contentDocument.readyState === 'complete' &&
      document.querySelectorAll('.controls .ctl-list li').length > 0;
  });
  const help = page.locator('details.help');
  assert.equal(await help.getAttribute('open'), null, 'long help starts collapsed');
  assert.equal(await page.locator('.controls .ctl-list').isVisible(), true);
  assert.equal(await page.locator('.controls .exit-hint').isVisible(), true);
  assert.match(await page.locator('.controls .exit-hint').innerText(), /Shift \+ Tab/);
  const game = await page.evaluate(() => window.GAMES.find(game => game.slug === 'tic-tac-toe'));
  await help.locator('summary').focus();
  await page.keyboard.press('Enter');
  assert.equal(await help.evaluate(element => element.open), true, 'Enter opens help');
  assert.ok((await help.innerText()).includes(game.blurb));
  assert.ok((await help.innerText()).includes(game.tip));
  await page.keyboard.press('Space');
  assert.equal(await help.evaluate(element => element.open), false, 'Space closes help without sending focus to the game');
  assert.equal(await help.locator('summary').evaluate(element => document.activeElement === element), true);
  assert.equal(await page.locator('.controls .ctl-list').isVisible(), true, 'collapsing help preserves essential controls');
  const rail = await slugs(page, '.side-next-grid .tile');
  assert.equal(rail.length, 3, '3-tile play-next rail is visible beside controls');
  assert.equal(rail.includes('tic-tac-toe'), false);
  const recommended = await slugs(page, '.recommendations .tile');
  assert.equal(recommended.length, 6);
  assert.equal(new Set(recommended).size, recommended.length);
  assert.equal(recommended.includes('tic-tac-toe'), false);
  assert.equal(await page.locator('.stage-loading svg').evaluate(element => getComputedStyle(element).animationName), 'none', 'loaded games do not keep the hidden spinner running');
});

test('phone loading cues and control guides lead with touch while keeping keyboard-only guidance', async t => {
  const page = await newPage(t, { hasTouch: true, isMobile: true, viewport: { width: 320, height: 640 } });
  const first = page.locator('#ctlList li:first-child .keys');
  await page.goto(url + '#/play/rail-rush');
  await first.waitFor();
  assert.match(await first.innerText(), /اسحب/);
  assert.equal(await page.locator('.stage-cue .keys').textContent(), await first.textContent());
  assert.match(await page.locator('.pb-meta').innerText(), /اللمس أو لوحة المفاتيح/);
  assert.match(await page.locator('.exit-hint').innerText(), /ملء الشاشة/);
  await page.locator('#stage').evaluate(stage => {
    stage.requestFullscreen = stage.webkitRequestFullscreen = undefined;
  });
  await page.tap('#fsBtn');
  assert.match(await page.locator('#toast').innerText(), /تدوير جهازك/);
  assert.equal(await page.locator('#ctlList li').count(), 4);
  assert.ok(await page.locator('#ctlList').getByRole('img', { name: 'سهم اليسار' }).isVisible());
  await page.goto(url + '#/play/road-hopper');
  await page.waitForFunction(() => document.querySelector('#ctlList li .keys')?.textContent.includes('المس'));
  assert.equal(await first.locator('.kc').count(), 1);
  await page.goto(url + '#/play/ball-storm');
  await page.waitForFunction(() => document.querySelector('#ctlList li .keys')?.textContent.includes('اسحب'));
  assert.deepEqual(await first.locator('.kc').allTextContents(), ['👆اسحب', '←', '→']);
  const [gesture, left, right] = await first.locator('.kc').evaluateAll(keys => keys.map(k => k.getBoundingClientRect().x));
  assert.ok(left < right && right < gesture, 'the gesture leads on the right of the Arabic guide');
  assert.equal(await page.locator('.stage-cue .keys').textContent(), await first.textContent());
  await page.goto(url + '#/play/keyboard-obby');
  await page.waitForFunction(() => document.querySelector('#ctlList li .keys')?.textContent.includes('الحروف'));
  assert.doesNotMatch(await page.locator('.pb-meta').innerText(), /اللمس/);
  assert.match(await page.locator('.exit-hint').innerText(), /Shift \+ Tab/);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
});

test('the Arabic control guide names the arrows and keeps the expanded toggle in view', async t => {
  const page = await newPage(t);
  await page.setViewportSize({ width: 390, height: 560 });
  await page.goto(url + '#/play/desk-karts');
  const more = page.locator('#ctlMore');
  await more.waitFor({ state: 'visible' });
  assert.equal(await more.getAttribute('aria-controls'), 'ctlList');
  assert.ok((await more.boundingBox()).height >= 44);
  for (const name of ['سهم اليسار', 'سهم اليمين', 'سهم الأعلى', 'سهم الأسفل']) {
    assert.equal(await page.locator('#ctlList').getByRole('img', { name, exact: true }).count(), 1);
  }
  await page.keyboard.press('Tab');
  await more.focus();
  await more.evaluate(button => button.scrollIntoView({ block: 'end', behavior: 'instant' }));
  await page.keyboard.press('Enter');
  assert.equal(await more.getAttribute('aria-expanded'), 'true');
  assert.equal(await page.locator('.ctl-extra:visible').count(), 2);
  await page.waitForFunction(() => document.querySelector('#ctlMore').getBoundingClientRect().bottom <= innerHeight + 1);
  assert.ok(await more.evaluate(button => button === document.activeElement));
  await page.keyboard.press('Space');
  assert.equal(await more.getAttribute('aria-expanded'), 'false');
  assert.equal(await page.locator('.ctl-extra:visible').count(), 0);
});

test('the compact play bar has a visible outlined heart and persists its pressed state', async t => {
  const page = await newPage(t);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(url + '#/play/egg-rush');
  const button = page.locator('#favBtn');
  const check = async on => {
    await button.waitFor();
    assert.equal(await button.getAttribute('aria-pressed'), String(on));
    const heart = await button.locator('svg.heart').evaluate(svg => {
      const style = getComputedStyle(svg);
      return [style.stroke, style.fill, style.color, svg.getBoundingClientRect().width];
    });
    assert.equal(heart[0], heart[2]);
    assert.equal(heart[1], on ? heart[2] : 'none');
    assert.ok(heart[3] >= 18);
  };
  await check(false);
  const title = await button.getAttribute('aria-label');
  await button.click();
  await check(true);
  assert.notEqual(await button.getAttribute('aria-label'), title);
  await page.reload();
  await check(true);
  await button.focus();
  await page.keyboard.press('Space');
  await check(false);
  assert.equal(await button.getAttribute('aria-label'), title);
});

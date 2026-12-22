import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import path from 'node:path';
import { launchChromium } from '../browser.mjs';
import { startTestServer } from '../test-server.mjs';
import { fileURLToPath } from 'node:url';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const root = process.env.SG_ROOT ? path.resolve(repo, process.env.SG_ROOT) : repo;
const base = '/school-games/';
let browser, server, origin;

before(async () => {
  server = await startTestServer(root, { base });
  origin = server.origin;
  browser = await launchChromium();
});

after(async () => {
  await browser?.close();
  await server?.close();
});

async function newPage(t) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' });
  t.after(() => context.close());
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  t.after(() => assert.deepEqual(errors, [], 'no uncaught browser errors'));
  return page;
}

async function openGame(page, slug) {
  await page.goto(`${origin}${base}#/play/${slug}`);
  await page.waitForFunction(s => {
    const frame = document.querySelector('#stage iframe');
    return frame && !frame.hasAttribute('inert') && frame.contentWindow?.Kit && frame.contentDocument.readyState === 'complete' && frame.src.includes(`/games/${s}/`);
  }, slug);
  const game = page.frames().find(frame => frame.url().endsWith(`/games/${slug}/index.html`));
  if (slug === 'splat-strike' || slug === 'skybound-golf') {
    await game.locator('.original').click();
    await game.waitForURL('**/classic.html');
    await game.waitForFunction(() => !!window.__game);
  }
  return game;
}

test('favorites remain consistent during failed saves and persist after recovery', async t => {
  const page = await newPage(t);
  await page.goto(`${origin}${base}`);
  await page.evaluate(() => localStorage.setItem('sg:site:favs', JSON.stringify(['lucky-lake'])));
  await openGame(page, 'snake-arena');
  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === 'sg:site:favs') throw new DOMException('Storage is full', 'QuotaExceededError');
      return original.call(this, key, value);
    };
    window.restoreFavoriteStorage = () => { Storage.prototype.setItem = original; };
  });
  const favorite = page.locator('#favBtn');
  await favorite.click();
  assert.equal(await favorite.getAttribute('aria-pressed'), 'true');
  assert.match(await page.locator('#toast').textContent(), /تعذّر الحفظ/, 'failed saves explain that the change is temporary');
  assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('sg:site:favs'))), ['lucky-lake'], 'a failed write leaves previous favorites intact');
  await favorite.click();
  assert.equal(await favorite.getAttribute('aria-pressed'), 'false', 'a second click removes the temporary favorite');
  await favorite.click();
  await page.locator('#logo').click();
  await page.locator('#chips a[href="#/favorites"]').click();
  const favorites = page.locator('.favorites-grid');
  await favorites.locator('.tile[data-slug="snake-arena"]').waitFor();
  assert.equal(await favorites.locator('.tile').count(), 2, 'favorites filter includes both saved and temporary favorites');
  await favorites.locator('.tile[data-slug="snake-arena"]').click();
  await page.waitForFunction(() => document.querySelector('#stage iframe')?.contentWindow?.Kit);
  assert.equal(await favorite.getAttribute('aria-pressed'), 'true', 'temporary state survives portal navigation');
  await favorite.click();
  assert.equal(await favorite.getAttribute('aria-pressed'), 'false');
  await page.evaluate(() => window.restoreFavoriteStorage());
  await favorite.click();
  assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('sg:site:favs'))), ['snake-arena', 'lucky-lake'], 'a later successful write persists the current state');
  assert.doesNotMatch(await page.locator('#toast').textContent(), /تعذّر الحفظ/);
  await page.reload();
  assert.equal(await favorite.getAttribute('aria-pressed'), 'true', 'successfully saved favorites survive reload');
});

test('category navigation transfers focus to its heading', async t => {
  const page = await newPage(t);
  await page.goto(`${origin}${base}`);
  const category = page.locator('#chips a[href^="#/c/"]').first();
  const destination = await category.getAttribute('href');
  await category.focus();
  await page.keyboard.press('Enter');
  await page.waitForFunction(hash => location.hash === hash && document.body.className === 'route-cat', destination);
  assert.equal(await page.evaluate(() => document.activeElement === document.querySelector('#app h1')), true, 'the category heading receives focus after its navigation link is replaced');
  await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(() => document.activeElement === document.querySelector('#app .tile')), true, 'Tab continues into the category games');
});

test('inherited object names show the missing-route page', async t => {
  const page = await newPage(t);
  for (const route of ['play/__proto__', 'play/constructor', 'play/toString', 'c/__proto__', 'c/constructor']) {
    await page.goto(`${origin}${base}#/${route}`);
    await page.locator('#app .empty .big-btn').waitFor();
    assert.equal(await page.locator('#stage iframe').count(), 0, route);
    assert.match(await page.locator('#app .empty').innerText(), /لم نجد|مختبئة/, route);
  }
});

test('the controls guide returns keyboard focus to the same paused round', async t => {
  const page = await newPage(t);
  await page.setViewportSize({ width: 390, height: 720 });
  const frame = await openGame(page, 'word-garden');
  await frame.locator('#btnPlay').click();
  await page.keyboard.press('ArrowLeft');
  await frame.waitForFunction(() => __game.state.cursor === 0);
  await page.keyboard.press('Shift+Tab');
  await page.waitForFunction(() => document.activeElement.id === 'favBtn');
  await frame.waitForFunction(() => __game.mode === 'paused');
  const back = page.getByRole('button', { name: 'العودة إلى اللعبة', exact: true });
  for (let i = 0; i < 12 && !(await back.evaluate(b => b === document.activeElement)); i++) {
    await page.keyboard.press('Tab');
  }
  assert.ok(await back.evaluate(b => b === document.activeElement), 'reachable by Tab from the play bar');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.activeElement === document.querySelector('#stage iframe'));
  assert.equal(await frame.evaluate(() => __game.mode), 'paused');
  await page.keyboard.press('Escape');
  await frame.waitForFunction(() => __game.mode === 'play');
  await page.keyboard.press('ArrowLeft');
  await frame.waitForFunction(() => __game.state.cursor === 1);
  assert.equal(await frame.evaluate(() => __game.state.tries), 0);
});

test('Splat Strike retains its Tab scoreboard and Shift+Tab can leave play', async t => {
  const page = await newPage(t);
  // Exercise the supported drag-to-look fallback without depending on an OS
  // pointer-lock grant in the headless test runner.
  await page.addInitScript(() => { HTMLCanvasElement.prototype.requestPointerLock = undefined; });
  const frame = await openGame(page, 'splat-strike');
  await frame.evaluate(() => {
    window.__game.start({ skipCountdown: true });
    window.__game.god = true;
    window.__game.botsFrozen = true;
    document.querySelector('canvas').focus();
  });
  await page.keyboard.down('Tab');
  await frame.locator('#board').waitFor({ state: 'visible' });
  assert.equal(await frame.evaluate(() => document.activeElement.tagName), 'CANVAS');
  await page.keyboard.up('Tab');
  await frame.locator('#board').waitFor({ state: 'hidden' });
  await page.keyboard.press('Shift+Tab');
  await page.waitForFunction(() => document.activeElement.id === 'favBtn');
  assert.notEqual(await page.evaluate(() => document.activeElement.tagName), 'IFRAME');
  assert.equal(await frame.evaluate(() => window.__game.state.paused), true);
});

test('instant-play games (skybound-golf) stay unpaused and playable when opened in the portal', async t => {
  const page = await newPage(t);

  // Skybound Golf boots straight into live Hole 1 aiming without getting auto-paused by portal focus handoff.
  const sg = await openGame(page, 'skybound-golf');
  await page.waitForTimeout(300);
  const sgState = await sg.evaluate(() => ({
    phase: window.__game.state.phase,
    paused: window.__game.state.paused,
    modalHidden: document.getElementById('modal')?.hidden,
    pauseHidden: document.getElementById('pause-content')?.hidden
  }));
  assert.equal(sgState.phase, 'aim', 'skybound-golf stays in live aim phase after portal boot');
  assert.equal(sgState.paused, false, 'skybound-golf is not auto-paused on portal boot');
  assert.equal(sgState.modalHidden, true, 'skybound-golf modal stays hidden on portal boot');
  assert.equal(sgState.pauseHidden, true, 'skybound-golf pause panel stays hidden on portal boot');
});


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
  return page.frames().find(frame => frame.url().endsWith(`/games/${slug}/index.html`));
}

test('favorites remain consistent during failed saves and persist after recovery', async t => {
  const page = await newPage(t);
  await page.goto(`${origin}${base}`);
  await page.evaluate(() => localStorage.setItem('sg:site:favs', JSON.stringify(['pool-party'])));
  await openGame(page, 'air-hockey');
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
  assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('sg:site:favs'))), ['pool-party'], 'a failed write leaves previous favorites intact');
  await favorite.click();
  assert.equal(await favorite.getAttribute('aria-pressed'), 'false', 'a second click removes the temporary favorite');
  await favorite.click();
  await page.locator('#logo').click();
  await page.locator('#chips a[href="#/favorites"]').click();
  const favorites = page.locator('.favorites-grid');
  await favorites.locator('.tile[data-slug="air-hockey"]').waitFor();
  assert.equal(await favorites.locator('.tile').count(), 2, 'favorites filter includes both saved and temporary favorites');
  await favorites.locator('.tile[data-slug="air-hockey"]').click();
  await page.waitForFunction(() => document.querySelector('#stage iframe')?.contentWindow?.Kit);
  assert.equal(await favorite.getAttribute('aria-pressed'), 'true', 'temporary state survives portal navigation');
  await favorite.click();
  assert.equal(await favorite.getAttribute('aria-pressed'), 'false');
  await page.evaluate(() => window.restoreFavoriteStorage());
  await favorite.click();
  assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('sg:site:favs'))), ['air-hockey', 'pool-party'], 'a later successful write persists the current state');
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

test('typing game: letters reach the clouds, Shift+Tab returns to the portal, codes and Tab keep working', async t => {
  const page = await newPage(t);
  const frame = await openGame(page, 'typing-test');
  const state = () => frame.evaluate(() => window.__game.state);
  await frame.locator('[data-lang="en"]').click();
  await frame.locator('.pebble.next').click();
  await frame.waitForFunction(() => window.__game.state.screen === 'play' && !!window.__game.state.next);
  await page.keyboard.type(await frame.evaluate(() => window.__game.state.next));
  assert.equal((await state()).keys, 1, 'a letter typed in the portal reaches the cloud');

  await page.keyboard.press('Shift+Tab');
  await page.waitForFunction(() => document.activeElement.id === 'favBtn');
  assert.equal((await state()).screen, 'pause', 'leaving the game for the portal pauses it');
  await frame.locator('#btnResume').focus();
  await page.keyboard.press('Enter');
  await frame.waitForFunction(() => window.__game.state.screen === 'play');
  assert.equal((await state()).keys, 1, 'Enter on Resume resumes the same level');

  // From the title, the class challenge takes a code typed on the keyboard.
  await frame.locator('#btnPause').click();
  await frame.locator('#btnMap').click();
  await frame.locator('#mapHome').click();
  await frame.locator('#btnClass').click();
  const code = await frame.evaluate(() => window.__game.engine.makeCode(1, 123));
  await page.keyboard.type(code);
  await page.keyboard.press('Enter');
  await frame.waitForFunction(() => window.__game.state.screen === 'test');
  assert.equal((await state()).code, code, 'typing a code then Enter starts that challenge');

  // From the pause menu, the ordinary Tab order leads out of the game.
  await frame.evaluate(() => document.activeElement && document.activeElement.blur());
  await page.keyboard.press('Escape');
  await frame.waitForFunction(() => window.__game.state.screen === 'pause');
  let escaped = false;
  for (let i = 0; i < 30; i++) {
    await page.keyboard.press('Tab');
    if (await page.evaluate(() => document.activeElement.tagName !== 'IFRAME')) { escaped = true; break; }
  }
  assert.ok(escaped, 'the pause menu provides a keyboard path out of the iframe');
});

test('Fire and Ice retains solo Tab switching and Shift+Tab can leave play', async t => {
  const page = await newPage(t);
  const frame = await openGame(page, 'fire-and-ice');
  await frame.evaluate(() => {
    window.__game.solo(true);
    window.__game.load(1);
    document.querySelector('canvas').focus();
  });
  const before = await frame.evaluate(() => ({ active: window.__game.activeHero, ice: window.__game.world.ice.x }));
  assert.equal(before.active, 'fire', 'solo starts controlling fire');
  await page.keyboard.press('Tab');
  assert.equal(await frame.evaluate(() => document.activeElement.tagName), 'CANVAS');
  await frame.waitForFunction(() => window.__game.activeHero === 'ice');
  await page.keyboard.down('ArrowRight');
  await frame.waitForFunction(x => window.__game.world.ice.x > x + 1, before.ice);
  await page.keyboard.up('ArrowRight');
  await page.keyboard.press('Shift+Tab');
  await page.waitForFunction(() => document.activeElement.id === 'favBtn');
  assert.notEqual(await page.evaluate(() => document.activeElement.tagName), 'IFRAME');
  assert.equal(await frame.evaluate(() => window.__game.mode), 'paused');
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

test('instant-play games (bubble-bop and skybound-golf) stay unpaused and playable when opened in the portal', async t => {
  const page = await newPage(t);

  // 1) Bubble Bop boots straight into live W1-L1 without getting auto-paused by portal focus handoff or duplicate sg:ready.
  const bb = await openGame(page, 'bubble-bop');
  await page.waitForTimeout(300);
  const bbState = await bb.evaluate(() => ({
    screen: window.__game.state.screen,
    pauseHidden: document.getElementById('scrPause')?.hidden
  }));
  assert.equal(bbState.screen, 'play', 'bubble-bop stays in live play after portal boot');
  assert.equal(bbState.pauseHidden, true, 'bubble-bop pause overlay stays hidden on portal boot');

  // 2) Skybound Golf boots straight into live Hole 1 aiming without getting auto-paused by portal focus handoff.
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


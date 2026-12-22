import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChromium } from '../browser.mjs';
import { startTestServer } from '../test-server.mjs';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const root = process.env.SG_ROOT ? path.resolve(repo, process.env.SG_ROOT) : repo;
let server, browser, origin;

before(async () => {
  server = await startTestServer(root);
  origin = server.origin;
  browser = await launchChromium();
});

after(async () => {
  await browser?.close();
  await server?.close();
});

async function gamePage(t, slug) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' });
  t.after(() => context.close());
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  t.after(() => assert.deepEqual(errors, [], 'no uncaught browser errors'));
  await page.goto(`${origin}/games/${slug}/classic.html`);
  await page.waitForFunction(() => window.__game && window.Kit);
  return page;
}

async function settle(page) {
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
}

async function activate(page, selector, key) {
  await page.locator(selector).focus();
  await page.keyboard.press(key, { delay: 60 });
  await settle(page);
}

for (const key of ['Space']) {
  test(`Snake Arena and Troll Level allow native ${key} on menu buttons`, async t => {
    const snake = await gamePage(t, 'snake-arena');
    await activate(snake, '#btnSkins', key);
    assert.equal(await snake.evaluate(() => window.__game.state), 'skins');
    const troll = await gamePage(t, 'troll-level');
    await activate(troll, '#btn-levels', key);
    assert.equal(await troll.evaluate(() => window.__game.mode), 'select');
  });
}

test('editable controls, browser chords and keys handled by UI stay out of gameplay', async t => {
  const page = await gamePage(t, 'snake-arena');
  await page.evaluate(() => {
    const input = document.createElement('input');
    input.id = 'keyboard-fixture';
    document.body.appendChild(input);
    input.focus();
  });
  await page.keyboard.type('my name');
  await page.keyboard.press('Home');
  await page.keyboard.type('a ');
  assert.equal(await page.locator('#keyboard-fixture').inputValue(), 'a my name');
  assert.equal(await page.evaluate(() => Kit.audio.muted), false, 'typing M must not mute the game');
  await page.keyboard.press('Enter');
  await settle(page);
  assert.equal(await page.evaluate(() => window.__game.state), 'title');
  await page.keyboard.down('ArrowRight');
  assert.equal(await page.evaluate(() => Kit.keys.down('ArrowRight')), false);
  await page.keyboard.up('ArrowRight');

  await page.locator('#cv').focus();
  await page.keyboard.press('Control+Space');
  await page.keyboard.press('Control+m');
  await settle(page);
  assert.equal(await page.evaluate(() => window.__game.state), 'title');
  assert.equal(await page.evaluate(() => Kit.audio.muted), false);
  await page.evaluate(() => window.addEventListener('keydown', e => {
    if (e.code === 'Space') e.preventDefault();
  }, { capture: true, once: true }));
  await page.keyboard.press('Space');
  await settle(page);
  assert.equal(await page.evaluate(() => window.__game.state), 'title', 'UI handled key must not also start a match');
  await page.keyboard.press('Space');
  await page.waitForFunction(() => window.__game.state === 'play', null, { timeout: 2000 }).catch(() => {});
  assert.equal(await page.evaluate(() => window.__game.state), 'play', 'Kit scroll blocking still permits game-owned Space');
});

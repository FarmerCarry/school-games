import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { launchChromium } from '../browser.mjs';
import { startTestServer } from '../test-server.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const root = path.resolve(repo, process.env.SG_ROOT || '.');
const now = Date.UTC(2026, 0, 2);
let browser, server, base;

before(async () => {
  server = await startTestServer(root);
  base = server.origin;
  browser = await launchChromium();
});

after(async () => {
  await browser?.close();
  await server?.close();
});

async function newPage(t, slug, save) {
  const context = await browser.newContext({ serviceWorkers: 'block' });
  t.after(() => context.close());
  // Gameplay advances explicitly in these tests; wall-clock absence advances independently.
  await context.addInitScript(() => {
    window.requestAnimationFrame = () => 0;
    const realNow = Date.now;
    Date.now = () => Number(localStorage.getItem('sports-test-time')) || realNow();
  });
  const page = await context.newPage();
  await page.goto(base);
  await page.evaluate(({ slug, save, now }) => {
    localStorage.setItem('sports-test-time', String(now));
    if (save) localStorage.setItem(`sg:${slug}:save`, JSON.stringify(save));
  }, { slug, save, now });
  await page.goto(`${base}/games/${slug}/classic.html`);
  return page;
}

async function returnAfter(page, slug, seconds) {
  // Leave at the current time; advance the clock while the game is actually closed.
  await page.goto(base);
  await page.evaluate(seconds => {
    localStorage.setItem('sports-test-time', String(Number(localStorage.getItem('sports-test-time')) + seconds * 1000));
  }, seconds);
  await page.goto(`${base}/games/${slug}/classic.html`);
}

test('Critter Mart preserves unclaimed offline earnings and collects later absences exactly once', async t => {
  const page = await newPage(t, 'critter-mart', {
    v: 1, coins: 0, tut: 2, rate: 10, last: now - 3600000
  });
  const start = () => page.evaluate(() => document.getElementById('playBtn').click());
  const state = () => page.evaluate(() => ({
    mode: __game.mode, balance: __game.S().coins, earned: __game.S().stats.earned,
    pending: __game.S().pendingOffline,
    savedPending: JSON.parse(localStorage.getItem('sg:critter-mart:save')).pendingOffline
  }));
  await start();
  const initial = await state();
  assert.deepEqual(initial, { mode: 'welcome', balance: 0, earned: 0, pending: 4320, savedPending: 4320 });
  await page.reload(); await start();
  assert.deepEqual(await state(), initial);
  await returnAfter(page, 'critter-mart', 3600); await start();
  assert.deepEqual(await state(), { ...initial, pending: 8640, savedPending: 8640 });
  await page.evaluate(() => {
    document.getElementById('collectBtn').click();
    document.getElementById('collectBtn').click();
  });
  const collected = { mode: 'play', balance: 8640, earned: 8640, pending: 0, savedPending: 0 };
  assert.deepEqual(await state(), collected);
  await page.reload(); await start();
  assert.deepEqual(await state(), collected);
});

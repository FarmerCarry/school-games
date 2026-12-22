// حديقة الكلمات in real Chromium: a language button starts the next level at once; the right
// rising bubble is picked by its key (an Arabic word on a PC set to English too) or by the
// mouse; a wrong bubble fades; the bee and the glow help a stuck child; a whole level wins the
// moment its last word blooms; the letter race; Esc pauses (P is a letter) and M types m; Restart;
// the map with a tab per language; saves (and a full disk), a new class at a shared PC, and no
// errors or network requests.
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

const KEY = 'sg:word-garden:save';
const stars = open => Array.from({ length: 30 }, (_, i) => (i < open ? 2 : 0));
const SAVE = (ar = 0, en = 0, extra = {}) => ({ v: 3, ar: { stars: stars(ar), best: [] }, en: { stars: stars(en), best: [] }, flowers: 12, coach: true, lang: 'ar', ...extra });

// The game with its frame loop stepped by hand, every Kit.dda result recorded, every round
// outcome logged, and a storage that can be told to fail.
async function game(t, { save, dda = 0.3, lastTs } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce' });
  const errors = [], requests = [];
  ctx.on('page', page => {
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  });
  ctx.on('request', r => { if (!r.url().startsWith(server.origin + '/')) requests.push(r.url()); });
  t.after(async () => { await ctx.close(); assert.deepEqual(errors, [], 'no errors'); assert.deepEqual(requests, [], 'no network requests'); });
  await ctx.addInitScript(({ save, dda, lastTs, KEY }) => {
    if (location.protocol !== 'http:') return;
    if (!sessionStorage.getItem('wg-seeded')) {
      sessionStorage.setItem('wg-seeded', '1');
      if (save !== undefined) localStorage.setItem(KEY, JSON.stringify(save));
      if (lastTs !== undefined) localStorage.setItem('sg:word-garden:lastTs', JSON.stringify(lastTs));
    }
    let kit;
    const wg = window.wg = { results: [], log: [], failSave: false };
    Object.defineProperty(window, 'Kit', { configurable: true, get: () => kit, set(value) {
      kit = value;
      kit.loop = (update, render) => {
        wg.step = (n = 1) => { for (let i = 0; i < n; i++) { update(1 / 60); render(0); } };
        return { stop() {} };
      };
      const make = kit.dda;
      kit.dda = (slug, opts) => {
        const control = make.call(kit, slug, Object.assign({}, opts, { start: dda }));
        const result = control.result;
        control.result = outcome => { wg.results.push(outcome); return result.call(control, outcome); };
        return control;
      };
      const { round, end } = kit.stats;
      let open = false;
      kit.stats.round = function (id) { if (open) wg.log.push('quit'); open = true; wg.log.push('round:' + id); return round.apply(this, arguments); };
      kit.stats.end = function (r) { if (open) wg.log.push(r); open = false; return end.apply(this, arguments); };
    } });
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key) {
      if (key === KEY && window.wg && window.wg.failSave) throw new DOMException('Full storage fixture', 'QuotaExceededError');
      return write.apply(this, arguments);
    };
  }, { save, dda, lastTs, KEY });
  const page = await ctx.newPage();
  await page.goto(`${server.origin}/games/word-garden/classic.html`);
  await page.waitForFunction(() => window.__game && window.wg.step);
  return page;
}
const state = page => page.evaluate(() => __game.state);
const step = (page, n = 1) => page.evaluate(n => wg.step(n), n);
const stored = page => page.evaluate(KEY => JSON.parse(localStorage.getItem(KEY)), KEY);
const log = page => page.evaluate(() => wg.log);
// Clicks bubble i (by the real mouse) and steps a frame.
async function clickBubble(page, pick) {
  const p = await page.evaluate(pick => {
    const L = __game.level(), i = L.bubbles.findIndex(b => !b.gone && (pick === 'right' ? b.ok : !b.ok));
    const b = __game.bubble(i);
    return __game.point(b.x, b.y);
  }, pick);
  await page.mouse.click(p.x, p.y);
  await step(page);
}
// Plays the rest of the level with the right keys (waiting out each bloom).
async function typeAll(page) {
  for (let i = 0; i < 300; i++) {
    const s = await state(page);
    if (s.over) return;
    if (!s.need) { await step(page, 10); continue; }
    await page.keyboard.press(s.need);
    await step(page);
  }
}

test('the title waits; English starts level 1-1 at once with the coach; only a bubble letter counts; the right key fills the gap', async t => {
  const page = await game(t);
  assert.equal((await state(page)).screen, 'title');
  await page.keyboard.press('KeyA');
  await step(page, 20);
  assert.equal((await state(page)).screen, 'title');
  await page.locator('[data-lang="en"]').click();
  let s = await state(page);
  assert.deepEqual([s.screen, s.lang, s.id, s.coach, s.mode, s.words, s.score], ['play', 'en', '1-1', 1, 'first', 6, 0]);
  assert.deepEqual(await log(page), ['round:en:w1-1']);
  const notThere = 'abcdefghijklmnopqrstuvwxyz'.split('').find(ch => !s.bubbles.includes(ch) && ch !== 'm');
  await page.keyboard.press('Key' + notThere.toUpperCase());
  assert.deepEqual([(await state(page)).keys, (await state(page)).errors], [0, 0], 'a letter with no bubble does nothing');
  if (!s.bubbles.includes('m')) {
    const muted = await page.evaluate(() => document.querySelector('.sg-mute').getAttribute('aria-pressed'));
    await page.keyboard.press('KeyM');
    assert.equal(await page.evaluate(() => document.querySelector('.sg-mute').getAttribute('aria-pressed')), muted, 'M is a letter here, not the mute key');
  }
  await step(page, 30);
  await page.keyboard.press(s.need);
  s = await state(page);
  assert.deepEqual([s.keys, s.errors, s.done, s.coach, s.score], [1, 0, 1, 0, 45], 'one quick letter fills a level-1 word: 15 + a clean word 30');
  assert.equal((await stored(page)).coach, true);
  assert.equal(s.need, '', 'the word blooms before the next one');
  await step(page, 60);
  s = await state(page);
  assert.equal(s.item, 1);
  assert.ok(s.need);
});

test('Arabic on a PC set to English, and the mouse on a rising bubble: a wrong bubble fades, a whole level wins at once, Enter waits then plays on', async t => {
  const page = await game(t, { save: SAVE(0, 0) });
  await page.locator('[data-lang="ar"]').click();
  let s = await state(page);
  assert.deepEqual([s.lang, s.id], ['ar', '1-1']);
  await page.keyboard.press(s.need); // a Latin key event, typed on the Arabic key
  s = await state(page);
  assert.deepEqual([s.done, s.errors], [1, 0], 'the physical key types its Arabic letter');
  await step(page, 60);
  const y0 = await page.evaluate(() => __game.bubble(0).y);
  await step(page, 60);
  assert.ok(y0 - (await page.evaluate(() => __game.bubble(0).y)) > 20, 'the bubbles float up');
  await clickBubble(page, 'wrong');
  s = await state(page);
  assert.deepEqual([s.errors, s.gone, s.keys, s.combo], [1, 1, 2, 0]);
  await clickBubble(page, 'right');
  await step(page, 60);
  for (let i = 0; i < 10 && !(await state(page)).over; i++) { await clickBubble(page, 'right'); await step(page, 60); }
  s = await state(page);
  assert.equal(s.over, true);
  assert.equal(s.stars, 2);
  assert.deepEqual(await log(page), ['round:ar:w1-1', 'win'], 'the win counts the moment the last word is done');
  assert.deepEqual(await page.evaluate(() => wg.results), [0.65]);
  const saved = await stored(page);
  assert.deepEqual([saved.ar.stars[0], saved.flowers, saved.lang], [2, 18, 'ar']);
  for (let i = 0; i < 40 && (await state(page)).screen !== 'result'; i++) await step(page, 5);
  assert.equal((await state(page)).screen, 'result');
  assert.equal(await page.locator('#resStars .on').count(), 2);
  assert.equal(await page.locator('#resErr').textContent(), '1');
  assert.equal(await page.locator('#resScore').textContent(), String(s.score));
  await page.keyboard.press('Enter');
  assert.equal((await state(page)).screen, 'result', 'Enter waits a moment so a held key cannot skip the card');
  await step(page, 40);
  await page.keyboard.press('Enter');
  s = await state(page);
  assert.deepEqual([s.screen, s.id, s.mode], ['play', '1-2', 'last']);
});

test('a stuck child: after four quiet seconds the right bubble glows and the bee flies to it; after eight the gap shows the letter', async t => {
  const page = await game(t, { save: SAVE(1, 0) });
  await page.locator('[data-lang="ar"]').click();
  await step(page, 60 * 3);
  assert.deepEqual([(await state(page)).nudge, (await state(page)).ghost], [false, false]);
  await step(page, 70);
  assert.equal((await state(page)).nudge, true);
  await step(page, 120);
  const d = await page.evaluate(() => { const s = __game.state, b = __game.bubble(__game.right()); return Math.hypot(s.bee.x - b.x, s.bee.y - Math.max(110, b.y - 40)); });
  assert.ok(d < 120, 'the bee flies to the right bubble: ' + d);
  await step(page, 60 * 4);
  let s = await state(page);
  assert.deepEqual([s.nudge, s.ghost, s.keys], [true, true, 0], 'waiting never picks');
  await page.keyboard.press(s.need);
  s = await state(page);
  assert.deepEqual([s.done, s.nudge, s.ghost], [1, false, false]);
});

test('the letter race: the clock runs down, words add time, the best is kept, and Enter races again', async t => {
  const page = await game(t, { save: SAVE(3, 0, { rush: { ar: 0, en: 0 } }) });
  assert.equal(await page.locator('#rushBest').textContent(), 'عربي');
  await page.locator('#btnRush').click();
  let s = await state(page);
  assert.deepEqual([s.screen, s.rush, s.id, s.left, s.lang], ['play', true, 'rush', 50, 'ar']);
  assert.deepEqual(await log(page), ['round:ar:rush']);
  await step(page, 60);
  for (let w = 0; w < 3; w++) {
    while ((await state(page)).need) await page.keyboard.press((await state(page)).need);
    await step(page, 60);
  }
  s = await state(page);
  assert.equal(s.done, 3);
  assert.ok(Math.abs(s.left - (50 - 4 + 6)) < 0.2, 'three words add six seconds: ' + s.left);
  await step(page, 60 * 53);
  s = await state(page);
  assert.equal(s.over, true);
  assert.deepEqual(await log(page), ['round:ar:rush', 'end']);
  for (let i = 0; i < 40 && (await state(page)).screen !== 'result'; i++) await step(page, 5);
  assert.equal(await page.locator('#resStars').isVisible(), false, 'no stars in a race');
  assert.equal(await page.locator('#resTime').textContent(), '3');
  assert.equal(await page.locator('#resScore').textContent(), String(s.score));
  const saved = await stored(page);
  assert.deepEqual([saved.rush.ar, saved.flowers], [s.score, 15]);
  await step(page, 40);
  await page.keyboard.press('Enter');
  s = await state(page);
  assert.deepEqual([s.screen, s.rush, s.done, s.left], ['play', true, 0, 50]);
  await page.keyboard.press('Escape');
  await page.locator('#btnHome').click();
  assert.match(await page.locator('#mapRushBest').textContent(), /🏆/);
});

test('Esc and the button pause (P is a letter); time stops; Restart begins the level again', async t => {
  const page = await game(t, { save: SAVE(0, 3) });
  await page.locator('[data-lang="en"]').click();
  let s = await state(page);
  assert.equal(s.id, '1-4');
  assert.equal(s.mode, 'two');
  await page.keyboard.press(s.need);
  await step(page, 30);
  await page.keyboard.press('KeyP');
  assert.equal((await state(page)).screen, 'play', 'P types p');
  await page.keyboard.press('Escape');
  s = await state(page);
  assert.equal(s.screen, 'pause');
  const y = await page.evaluate(() => __game.bubble(0).y);
  await step(page, 60);
  assert.equal((await state(page)).t, s.t, 'nothing moves while paused');
  assert.equal(await page.evaluate(() => __game.bubble(0).y), y);
  await page.keyboard.press('Escape');
  assert.equal((await state(page)).screen, 'play');
  await page.locator('#btnPause').click();
  await page.locator('#btnRestart').click();
  s = await state(page);
  assert.deepEqual([s.screen, s.keys, s.done, s.item, s.errors, s.score], ['play', 0, 0, 0, 0, 0]);
  assert.deepEqual(await log(page), ['round:en:w1-4', 'quit', 'round:en:w1-4']);
});

test('the map: a tab per language, levels open one by one, the next one is marked', async t => {
  const page = await game(t, { save: SAVE(7, 1) });
  await page.locator('#btnMap').click();
  assert.equal(await page.locator('#mapAr.on').count(), 1);
  assert.equal(await page.locator('.lvl-btn:not([disabled])').count(), 8);
  assert.equal(await page.locator('.lvl-btn.next').getAttribute('data-level'), '7');
  await page.locator('#mapEn').click();
  assert.equal(await page.locator('.lvl-btn:not([disabled])').count(), 2);
  await page.locator('[data-level="1"]').click();
  const s = await state(page);
  assert.deepEqual([s.lang, s.id], ['en', '1-2']);
  await page.keyboard.press('Escape');
  await page.locator('#btnHome').click();
  assert.equal((await state(page)).screen, 'map');
  assert.deepEqual(await log(page), ['round:en:w1-2', 'quit']);
});

test('saves come back after a reload; a full disk warns and Retry writes it; a new class starts from 1-1', async t => {
  const page = await game(t, { save: SAVE(2, 0) });
  assert.equal(await page.locator('#nextAr').textContent(), 'المرحلة \u20661-3\u2069');
  await page.evaluate(() => { wg.failSave = true; });
  await page.locator('[data-lang="ar"]').click();
  await typeAll(page);
  assert.equal(await page.locator('.sg-save-status').isVisible(), true);
  await page.evaluate(() => { wg.failSave = false; });
  await page.locator('.sg-save-status button').click();
  assert.equal((await stored(page)).ar.stars[2], 3);
  await page.reload();
  await page.waitForFunction(() => window.__game && window.wg.step);
  assert.equal(await page.locator('#nextAr').textContent(), 'المرحلة \u20661-4\u2069');
  assert.equal(await page.locator('#titleFlowers').textContent(), '18');
  const fresh = await game(t, { save: SAVE(8, 4), lastTs: 1 });
  await fresh.evaluate(() => Kit.period.mark(Date.now()));
  await fresh.reload();
  await fresh.waitForFunction(() => window.__game && window.wg.step);
  assert.equal(await fresh.locator('#nextAr').textContent(), 'المرحلة \u20661-1\u2069');
  assert.equal(await fresh.locator('#nextEn').textContent(), 'المرحلة \u20661-1\u2069');
  assert.equal((await fresh.evaluate(KEY => JSON.parse(localStorage.getItem(KEY)), KEY)).ar.stars[7], 2, 'the stars stay');
});

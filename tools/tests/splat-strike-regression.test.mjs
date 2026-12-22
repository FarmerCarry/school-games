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

// The game's Kit.loop is captured so each test drives exact frames; WebGL clears and draws on the
// game canvas are counted as "GL work". Pointer lock is removed so play uses drag-to-look.
async function game(t, { viewport = { width: 960, height: 540 }, init } = {}) {
  const context = await browser.newContext({ viewport });
  const page = await context.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  t.after(async () => { await context.close(); assert.deepEqual(errors, []); });
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.requestPointerLock = undefined;
    let kit, update, render;
    const runtime = window.runtime = { gl: 0, rounds: [], tuts: [] };
    runtime.step = count => { for (let i = 0; i < count; i++) { update(1 / 60); render(1); } };
    Object.defineProperty(window, 'Kit', { configurable: true, get: () => kit, set(value) {
      kit = value;
      kit.loop = (u, r) => { update = u; render = r; return { stop() {} }; };
      const { round, end, tutorial } = kit.stats;
      kit.stats.round = id => { runtime.rounds.push(['round', id]); return round(id); };
      kit.stats.end = (r, s) => { runtime.rounds.push(['end', r, s]); return end(r, s); };
      kit.stats.tutorial = s => { runtime.tuts.push(s); return tutorial(s); };
    } });
    for (const type of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) {
      if (!type) continue;
      for (const name of ['clear', 'drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
        const native = type.prototype[name];
        if (!native) continue;
        type.prototype[name] = function () { if (this.canvas.id === 'gl') runtime.gl++; return native.apply(this, arguments); };
      }
    }
  });
  if (init) await page.addInitScript(init);
  await page.goto(`${server.origin}/games/splat-strike/classic.html`);
  await page.waitForFunction(() => window.__game);
  return page;
}
const glWork = (page, frames) => page.evaluate(n => { runtime.gl = 0; runtime.step(n); return runtime.gl; }, frames);
const state = page => page.evaluate(() => __game.state);

test('Splat Strike: the title waits for Play, a match counts down, moves, paints and pauses', async t => {
  const page = await game(t);
  await page.evaluate(() => runtime.step(30));
  await page.mouse.click(3, 3);
  await page.evaluate(() => runtime.step(10));
  assert.equal((await state(page)).ui, 'title', 'a click on the title does not start a match');
  assert.ok((await state(page)).demo, 'a paint fight plays behind the title');
  await page.locator('#playBtn').click();
  let s = await state(page);
  assert.deepEqual([s.ui, s.demo, s.mode, s.map, s.countdown], ['play', false, 'ffa', 'playground', 3]);
  assert.deepEqual(await page.evaluate(() => runtime.rounds), [['round', 'ffa:playground']]);
  assert.deepEqual(await page.evaluate(() => runtime.tuts), ['start'], 'a first match starts the tips');
  await page.evaluate(() => { __game.god = true; __game.botsFrozen = true; runtime.step(90); });
  assert.equal((await state(page)).matchT, 0, 'nothing moves during the countdown');
  await page.evaluate(() => runtime.step(100));
  assert.equal((await state(page)).countdown, 0);
  const before = (await state(page)).player;
  await page.keyboard.down('KeyW');
  await page.evaluate(() => runtime.step(30));
  await page.keyboard.up('KeyW');
  const moved = (await state(page)).player;
  assert.ok(Math.hypot(moved.x - before.x, moved.z - before.z) > 1.5, 'W walks forward');
  // F fires paint; the blobs land and leave splats
  await page.keyboard.down('KeyF');
  await page.evaluate(() => runtime.step(40));
  await page.keyboard.up('KeyF');
  await page.evaluate(() => runtime.step(90));
  s = await state(page);
  assert.ok(s.player.shots >= 3, `fired ${s.player.shots}`);
  assert.ok(s.decals >= 3, `splats ${s.decals}`);
  // drag to look (no pointer lock here)
  const box = await page.locator('#gl').boundingBox();
  await page.mouse.move(box.x + 400, box.y + 300);
  await page.mouse.down();
  await page.mouse.move(box.x + 520, box.y + 300, { steps: 4 });
  await page.mouse.up();
  assert.ok(Math.abs((await state(page)).player.yaw - s.player.yaw) > 0.1, 'dragging turns you');
  await page.keyboard.press('KeyP');
  await page.evaluate(() => runtime.step(2));
  assert.equal((await state(page)).paused, true);
  assert.equal(await page.locator('#pause').isVisible(), true);
});

test('Splat Strike keeps its paused frame, redraws after a resize or from settings, and resumes', async t => {
  const page = await game(t);
  await page.evaluate(() => { __game.start({ skipCountdown: true }); __game.god = true; __game.botsFrozen = true; runtime.step(30); __game.pause(); });
  const matchT = await page.evaluate(() => __game.state.matchT);
  assert.ok(await glWork(page, 1) > 0, 'the first paused frame draws the scene once');
  assert.equal(await glWork(page, 120), 0, 'a settled pause does no WebGL work');
  await page.setViewportSize({ width: 1000, height: 600 });
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(resolve)));
  const frames = await page.evaluate(() => __game.perf.frames);
  assert.ok(await glWork(page, 30) > 0, 'a resize (which clears the canvas) draws the paused scene again');
  assert.equal(await page.evaluate(f => __game.perf.frames - f, frames), 1, 'only one frame is drawn after the resize');
  assert.equal(await glWork(page, 60), 0);
  // the settings panel opened from pause keeps drawing so a field-of-view change shows at once
  await page.evaluate(() => document.getElementById('pSetBtn').click());
  const open = await page.evaluate(() => { const f = __game.perf.frames; runtime.step(10); return __game.perf.frames - f; });
  assert.equal(open, 10);
  await page.evaluate(() => document.getElementById('sBack').click());
  assert.equal(await page.locator('#pause').isVisible(), true, 'back to the pause panel');
  assert.ok(await glWork(page, 1) > 0);
  assert.equal(await glWork(page, 60), 0, 'back on the pause panel the frame is kept again');
  assert.equal(await page.evaluate(() => __game.state.matchT), matchT, 'the match clock stays frozen');
  await page.evaluate(() => __game.resume());
  const resumed = await page.evaluate(() => { const f = __game.perf.frames; runtime.step(60); return __game.perf.frames - f; });
  assert.equal(resumed, 60);
  assert.ok(await page.evaluate(m => !__game.state.paused && __game.state.matchT > m, matchT));
});

test('Splat Strike: a splat completes the tips, the end reports the round and moves the difficulty', async t => {
  const page = await game(t);
  const res = await page.evaluate(() => {
    __game.start({ skipCountdown: true, seed: 3 }); __game.god = true; __game.botsFrozen = true;
    const W = __game.world, p = W.player, bot = W.ents[1];
    const skill = W.skill;
    // a bot right in front of you, low on paint (a fixed match seed keeps cover out of the way)
    bot.x = p.x - Math.sin(p.yaw) * 5; bot.z = p.z - Math.cos(p.yaw) * 5; bot.hp = 20; bot.shield = 0;
    __game.aimAt(0); __game.trigger(true); runtime.step(40); __game.trigger(false);
    const afterSplat = { kills: p.kills, tuts: runtime.tuts.slice(), feed: document.getElementById('feed').textContent };
    p.kills = 9; W.ents.slice(1).forEach(e => { e.kills = 0; });
    __game.endNow(); runtime.step(5);
    const over = { over: W.over, result: W.result, place: W.place, rounds: runtime.rounds.slice() };
    for (let i = 0; i < 200 && __game.state.ui !== 'over'; i++) runtime.step(1);
    __game.start({ skipCountdown: true });
    return { skill, afterSplat, over, ui: runtime.rounds.length, nextSkill: __game.world.skill, saved: JSON.parse(localStorage.getItem('sg:splat-strike:data')) };
  });
  assert.equal(res.afterSplat.kills, 1);
  assert.deepEqual(res.afterSplat.tuts, ['start', 'done'], 'the first splat completes the tips');
  assert.match(res.afterSplat.feed, /أنت/);
  assert.deepEqual([res.over.over, res.over.result, res.over.place], [true, 'win', 1]);
  assert.deepEqual(res.over.rounds, [['round', 'ffa:playground'], ['end', 'win', 9]]);
  assert.ok(res.nextSkill > res.skill, `a win makes the bots sharper (${res.skill} -> ${res.nextSkill})`);
  assert.deepEqual([res.saved.matches, res.saved.wins, res.saved.coach], [1, 1, false]);
  assert.ok(res.saved.coins > 0);
});

test('Splat Strike: team mode, map choice, the Tab scoreboard and a quit back to the menu', async t => {
  const page = await game(t);
  await page.locator('#modeSeg [data-v="team"]').click();
  await page.locator('#mapSeg [data-v="2"]').click();
  assert.equal(await page.evaluate(() => __game.state.map), 'factory', 'the arena behind the title follows the choice');
  await page.evaluate(() => { document.activeElement.blur(); runtime.step(2); });
  await page.keyboard.press('Enter');
  await page.evaluate(() => runtime.step(1));
  const s = await state(page);
  assert.deepEqual([s.ui, s.mode, s.map, s.bots.length], ['play', 'team', 'factory', 7]);
  assert.equal(s.bots.filter(b => b.team === 0).length, 3, 'three mates on your side');
  await page.evaluate(() => { __game.god = true; __game.botsFrozen = true; runtime.step(200); document.getElementById('gl').focus(); });
  assert.match(await page.locator('#scorebar').innerText(), /20/);
  await page.keyboard.down('Tab');
  await page.evaluate(() => runtime.step(2));
  assert.equal(await page.locator('#board').isVisible(), true);
  assert.equal(await page.locator('#board tr').count(), 9);
  await page.keyboard.up('Tab');
  await page.evaluate(() => runtime.step(2));
  assert.equal(await page.locator('#board').isVisible(), false);
  await page.evaluate(() => { __game.pause(); document.getElementById('pMenuBtn').click(); runtime.step(2); });
  assert.equal((await state(page)).ui, 'title');
  assert.deepEqual((await page.evaluate(() => runtime.rounds)).map(r => r[0] + ':' + r[1]), ['round:team:factory', 'end:quit']);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('sg:splat-strike:data')));
  assert.deepEqual([saved.mode, saved.map], ['team', 2], 'the choice is remembered');
});

test('Splat Strike shows the save warning when a write is refused and its retry saves the same progress', async t => {
  const page = await game(t, { init: () => {
    const write = Storage.prototype.setItem;
    window.blockSave = false;
    Storage.prototype.setItem = function (key) {
      if (window.blockSave && key === 'sg:splat-strike:data') throw new DOMException('Full storage fixture', 'QuotaExceededError');
      return write.apply(this, arguments);
    };
  } });
  const status = () => page.evaluate(() => { const el = document.querySelector('.sg-save-status'); return { hidden: el.hidden, state: el.getAttribute('data-state') }; });
  await page.evaluate(() => __game.give(10));
  assert.deepEqual(await status(), { hidden: true, state: null }, 'a normal save shows nothing');
  const coins = await page.evaluate(() => { window.blockSave = true; return __game.give(25); });
  assert.deepEqual(await status(), { hidden: false, state: 'failed' });
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('sg:splat-strike:data')).coins), coins - 25, 'the old save is untouched');
  await page.evaluate(() => { window.blockSave = false; document.querySelector('.sg-save-status button').click(); });
  assert.equal((await status()).state, 'saved');
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('sg:splat-strike:data')).coins), coins, 'the retry writes the coins kept in memory');
});

test('Splat Strike locker: a double-click only tries a locked item on and a later click buys it', async t => {
  const page = await game(t);
  const coins = await page.evaluate(() => __game.give(500));
  await page.locator('#lockerBtn').click();
  const id = await page.locator('#lGrid .card.locked').first().getAttribute('data-id');
  const card = page.locator(`#lGrid .card[data-id="${id}"]`);
  const saved = () => page.evaluate(() => { const d = JSON.parse(localStorage.getItem('sg:splat-strike:data')); return { coins: d.coins, owned: d.ownC, color: d.color }; });
  await card.dblclick();
  const tried = await saved();
  assert.equal(tried.coins, coins, 'the double-click spends nothing');
  assert.ok(!tried.owned.includes(id) && tried.color !== id, `${id} is not bought`);
  assert.match(await card.getAttribute('class'), /\bsel\b/, 'the item is being tried on');
  await card.click();
  const bought = await saved();
  assert.ok(bought.coins < coins && bought.owned.includes(id) && bought.color === id, `a separate click buys and wears ${id}`);
});

test('Splat Strike results show the experience gained in Arabic with the number kept left to right', async t => {
  const page = await game(t);
  const xp = await page.evaluate(() => {
    __game.start({ skipCountdown: true }); __game.god = true; __game.botsFrozen = true; runtime.step(5); __game.endNow();
    const el = document.getElementById('oXpT');
    for (let i = 0; i < 600 && !el.textContent; i++) runtime.step(1);
    return el.textContent;
  });
  assert.match(xp, /^⁦\+\d+⁩ خبرة$/);
  for (const sel of ['#oTitle', '#oSub', '#oList', '.oreward']) assert.doesNotMatch(await page.locator(sel).innerText(), /[A-Za-z]/, `no English in ${sel}`);
  await page.keyboard.press('Enter');
  assert.equal((await state(page)).ui, 'over', 'Enter right away does not skip the results');
  await page.waitForTimeout(650);
  await page.keyboard.press('KeyR');
  await page.evaluate(() => runtime.step(1));
  assert.equal((await state(page)).ui, 'play', 'R plays again');
});

test('Splat Strike keeps the old save: coins, level, unlocks and settings', async t => {
  const page = await game(t, { init: () => {
    localStorage.setItem('sg:splat-strike:data', JSON.stringify({ coins: 412, xp: 30, level: 6, ownC: ['pink', 'sky', 'grape'], ownH: ['none', 'cap', 'bow'], ownS: ['dots'],
      color: 'grape', hat: 'bow', skin: 'dots', wpn: 1, bestSplats: 17, bestStreak: 6, matches: 44, wins: 12, mode: 'ffa', map: 1, diff: 2, set: { sens: 1.6, fov: 88, inv: false, qual: 'high' } }));
  } });
  const r = await page.evaluate(() => ({ coins: document.getElementById('tCoins').textContent, level: document.getElementById('tLevel').textContent, map: __game.state.map,
    color: __game.save.color, hat: __game.save.hat, fov: __game.save.set.fov, records: document.getElementById('records').textContent }));
  assert.deepEqual([r.coins, r.level, r.map, r.color, r.hat, r.fov], ['412', '6', 'snowfort', 'grape', 'bow', 88]);
  assert.match(r.records, /17/);
});

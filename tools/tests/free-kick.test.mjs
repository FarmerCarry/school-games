// ركلة البطولة in real Chromium: aim with the mouse or the arrows, hold and let go in the
// green zone, pause cancels a charge, restart, a whole stage won and lost, Sudden Death (locked
// until 1-1, three balls), the two-player match, the map and the balls, saves (a full disk, the
// first game's save, a new class) and no errors or network requests.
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

const KEY = 'sg:free-kick:save';
const SAVE = (stars = [], extra = {}) => ({ v: 3, stars: Array.from({ length: 15 }, (_, i) => stars[i] || 0), best: Array(15).fill(0), coach: true, ball: 'classic', duoWins: [0, 0], sudden: 0, ...extra });

// The game with its frame loop stepped by hand, every Kit.dda result recorded, every round
// outcome logged, and a storage that can be told to fail.
async function game(t, { save, old, dda = 0.3, lastTs } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce' });
  const errors = [], requests = [];
  ctx.on('page', page => {
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  });
  ctx.on('request', r => { if (!r.url().startsWith(server.origin + '/')) requests.push(r.url()); });
  t.after(async () => { await ctx.close(); assert.deepEqual(errors, [], 'no errors'); assert.deepEqual(requests, [], 'no network requests'); });
  await ctx.addInitScript(({ save, old, dda, lastTs, KEY }) => {
    if (location.protocol !== 'http:') return;
    if (!sessionStorage.getItem('fk-seeded')) {
      sessionStorage.setItem('fk-seeded', '1');
      if (save !== undefined) localStorage.setItem(KEY, JSON.stringify(save));
      if (old !== undefined) localStorage.setItem('sg:free-kick:save_v1', JSON.stringify(old));
      if (lastTs !== undefined) localStorage.setItem('sg:free-kick:lastTs', JSON.stringify(lastTs));
    }
    let kit;
    const fk = window.fk = { results: [], log: [], failSave: false };
    Object.defineProperty(window, 'Kit', { configurable: true, get: () => kit, set(value) {
      kit = value;
      kit.loop = (update, render) => {
        fk.step = (n = 1) => { for (let i = 0; i < n; i++) { update(1 / 60); render(0); } };
        return { stop() {} };
      };
      const make = kit.dda;
      kit.dda = (slug, opts) => {
        const control = make.call(kit, slug, Object.assign({}, opts, { start: dda }));
        const result = control.result;
        control.result = outcome => { fk.results.push(outcome); return result.call(control, outcome); };
        return control;
      };
      const { round, end } = kit.stats;
      let open = false;
      kit.stats.round = function (id) { if (open) fk.log.push('quit'); open = true; fk.log.push('round:' + id); return round.apply(this, arguments); };
      kit.stats.end = function (r) { if (open) fk.log.push(r); open = false; return end.apply(this, arguments); };
    } });
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key) {
      if (key === KEY && window.fk && window.fk.failSave) throw new DOMException('Full storage fixture', 'QuotaExceededError');
      return write.apply(this, arguments);
    };
  }, { save, old, dda, lastTs, KEY });
  const page = await ctx.newPage();
  await page.goto(`${server.origin}/games/free-kick/classic.html`);
  await page.waitForFunction(() => window.__game && window.fk.step);
  return page;
}
const state = page => page.evaluate(() => __game.state);
const step = (page, n = 1) => page.evaluate(n => fk.step(n), n);
const stored = page => page.evaluate(KEY => JSON.parse(localStorage.getItem(KEY)), KEY);
const log = page => page.evaluate(() => fk.log);
async function until(page, fn, max = 900) {
  for (let i = 0; i < max; i += 5) {
    if (await page.evaluate(fn)) return;
    await step(page, 5);
  }
  assert.fail('timed out waiting for ' + fn);
}
// A kick by the meter itself at the perfect power, then the flight and the outcome. side
// 'away' aims at the top corner away from a guessing keeper.
async function kick(page, x, y) {
  await until(page, () => __game.state.phase === 'aim' || __game.state.over);
  await page.evaluate(([x, y]) => {
    const st = __game.world();
    if (st.over) return;
    if (x === 'away') x = (st.keeper.guessed ? -st.keeper.lean : (st.kick % 2 ? 1 : -1)) * 2.9;
    FK.setAim(st, x, y); FK.charge(st, true); st.power = FK.SWEET; FK.charge(st, false);
  }, [x, y]);
  await until(page, () => __game.state.phase !== 'fly');
  return (await state(page)).outcome;
}

test('aim with the mouse, hold to charge, let go in the green zone; the next kick comes from a new spot', async t => {
  const page = await game(t, { save: SAVE() });
  assert.equal((await state(page)).screen, 'title');
  assert.match(await page.locator('#playLabel').textContent(), /1-1/);
  assert.equal(await page.locator('#btnSudden').isDisabled(), true, 'Sudden Death waits for 1-1');
  await page.locator('#btnPlay').click();
  let s = await state(page);
  assert.equal(s.screen, 'play');
  assert.equal(s.id, 'w1-1');
  assert.equal(s.phase, 'aim');
  assert.deepEqual(await log(page), ['round:w1-1']);
  const p = await page.evaluate(() => __game.goalPoint(2.5, 1.6));
  await page.mouse.move(p.x, p.y);
  s = await state(page);
  assert.ok(Math.abs(s.aimX - 2.5) < 0.05 && Math.abs(s.aimY - 1.6) < 0.05, 'the aim is where the mouse is: ' + s.aimX + ',' + s.aimY);
  assert.ok(s.actions > 0);
  const before = s.actions;
  await page.mouse.down();
  await step(page, 2);
  s = await state(page);
  assert.equal(s.charging, true);
  assert.equal(s.actions, before + 1);
  assert.ok(s.power > 0);
  await until(page, () => Math.abs(__game.state.power - FK.SWEET) < __game.state.zone / 2, 200);
  await page.mouse.up();
  s = await state(page);
  assert.equal(s.shots, 1);
  assert.equal(s.charging, false);
  assert.equal(s.phase, 'fly');
  const ball0 = s.ball;
  await until(page, () => __game.state.phase === 'done');
  assert.notEqual((await state(page)).outcome, '');
  await until(page, () => __game.state.phase === 'aim');
  s = await state(page);
  assert.equal(s.kick, 1);
  assert.notDeepEqual([s.ball.x, s.ball.z], [ball0.x, ball0.z], 'a new spot');
});

test('arrows aim and Space kicks; a pause cancels a charge; R and Restart begin the stage again', async t => {
  const page = await game(t, { save: SAVE() });
  await page.keyboard.press('Enter');
  let s = await state(page);
  assert.equal(s.screen, 'play');
  const x0 = s.aimX;
  await page.keyboard.down('ArrowRight');
  await step(page, 30);
  await page.keyboard.up('ArrowRight');
  s = await state(page);
  assert.ok(s.aimX > x0 + 1, 'the aim moves right: ' + x0 + ' → ' + s.aimX);
  await page.keyboard.down('Space');
  await step(page, 10);
  assert.equal((await state(page)).charging, true);
  await page.keyboard.press('Escape');
  s = await state(page);
  assert.equal(s.screen, 'pause');
  assert.equal(s.charging, false, 'the charge is dropped');
  await page.keyboard.up('Space');
  await step(page, 30);
  assert.equal((await state(page)).shots, 0, 'letting go while paused does not kick');
  await page.keyboard.press('Escape');
  assert.equal((await state(page)).screen, 'play');
  await page.keyboard.down('Space');
  await step(page, 20);
  await page.keyboard.up('Space');
  s = await state(page);
  assert.equal(s.shots, 1);
  await page.keyboard.press('KeyR');
  s = await state(page);
  assert.deepEqual([s.screen, s.actions, s.shots, s.score, s.kick], ['play', 0, 0, 0, 0]);
  await page.locator('#btnPause').click();
  await page.locator('#btnRestart').click();
  s = await state(page);
  assert.equal(s.screen, 'play');
  assert.deepEqual([s.actions, s.shots, s.score, s.kick], [0, 0, 0, 0]);
  assert.deepEqual(await log(page), ['round:w1-1', 'quit', 'round:w1-1', 'quit', 'round:w1-1']);
});

test('a whole stage: five kicks, top corners for bonus points, stars saved, the next stage and Sudden Death open', async t => {
  const page = await game(t, { save: SAVE() });
  await page.locator('#btnPlay').click();
  const outcomes = [];
  for (let k = 0; k < 5; k++) outcomes.push(await kick(page, 'away', 2.0));
  assert.deepEqual(outcomes, ['goal', 'goal', 'goal', 'goal', 'goal']);
  let s = await state(page);
  assert.equal(s.goals, 5);
  assert.equal(s.corners, 5);
  assert.equal(s.score, 10);
  await until(page, () => __game.state.screen === 'result');
  s = await state(page);
  assert.equal(s.stars, 3);
  assert.deepEqual(await log(page), ['round:w1-1', 'win']);
  assert.deepEqual(await page.evaluate(() => fk.results), [1]);
  assert.equal(await page.locator('#resStars i.on').count(), 3);
  assert.equal(await page.locator('#resGoals').textContent(), '5/5');
  assert.equal(await page.locator('#resPoints').textContent(), '10');
  assert.match(await page.locator('#resNews').textContent(), /بلا توقف/);
  assert.equal(await page.locator('#resNext').isVisible(), true);
  const saved = await stored(page);
  assert.equal(saved.stars[0], 3);
  assert.equal(saved.best[0], 10);
  await step(page, 40); // the card waits 0.6 s of game time
  await page.keyboard.press('Enter');
  s = await state(page);
  assert.equal(s.id, 'w1-2');
  assert.equal(s.need, 3);
});

test('a lost stage: no stars, no next stage, a tip, and the same stage again', async t => {
  const page = await game(t, { save: SAVE([2]) });
  await page.locator('#btnPlay').click();
  assert.equal((await state(page)).id, 'w1-2');
  const misses = [];
  for (let k = 0; k < 5; k++) misses.push(await kick(page, 9, 1.2));
  assert.deepEqual(misses, ['wide', 'wide', 'wide', 'wide', 'wide']);
  await until(page, () => __game.state.screen === 'result');
  assert.deepEqual(await log(page), ['round:w1-2', 'lose']);
  assert.deepEqual(await page.evaluate(() => fk.results), [0]);
  assert.equal(await page.locator('#resNext').isVisible(), false);
  assert.equal(await page.locator('#resStars i.on').count(), 0);
  assert.match(await page.locator('#resNews').textContent(), /💡/);
  assert.equal((await stored(page)).stars[1], 0);
  await page.locator('#resAgain').click();
  const s = await state(page);
  assert.equal(s.id, 'w1-2');
  assert.equal(s.shots, 0);
});

// Same perfect corner kick, with the random ring clear of the ball or on its path.
// Pin just the course seed so both scores and saved records are checked every run.
for (const [seed, points] of [[1, 2], [37, 3]]) {
  test(`Sudden Death: three balls, misses cost one, a ${points}-point record is saved`, async t => {
    const page = await game(t, { save: SAVE([1]) });
    assert.equal(await page.locator('#btnSudden').isDisabled(), false);
    await page.evaluate(seed => {
      const create = FK.createEndless;
      FK.createEndless = dial => create(dial, seed);
    }, seed);
    await page.locator('#btnSudden').click();
    let s = await state(page);
    assert.deepEqual([s.mode, s.id, s.balls], ['sudden', 'sudden', 3]);
    assert.equal(await kick(page, 'away', 2.0), 'goal');
    s = await state(page);
    assert.deepEqual([s.goals, s.corners, s.rings], [1, 1, points - 2]);
    assert.equal(s.score, points, 'goal + top corner + any ring hit');
    for (let k = 0; k < 3; k++) await kick(page, 9, 1.2);
    await until(page, () => __game.state.screen === 'result');
    s = await state(page);
    assert.deepEqual([s.goals, s.balls, s.over], [1, 0, true]);
    assert.deepEqual(await log(page), ['round:sudden', 'end']);
    assert.deepEqual(await page.evaluate(() => fk.results), [0.1]);
    assert.equal(await page.locator('#resStars').isVisible(), false);
    assert.equal(await page.locator('#resPoints').textContent(), String(points));
    assert.equal((await stored(page)).sudden, points);
    await page.locator('#resMap').click();
    assert.equal((await state(page)).screen, 'title');
    assert.match(await page.locator('#suddenLabel').textContent(), new RegExp(String(points)));
  });
}

test('two players take turns for ten kicks and the winner is named', async t => {
  const page = await game(t, { save: SAVE() });
  await page.locator('#btnDuo').click();
  let s = await state(page);
  assert.equal(s.mode, 'duo');
  assert.equal(s.id, 'duo');
  for (let k = 0; k < 10; k++) await kick(page, k % 2 ? 9 : 'away', k % 2 ? 1 : 2.0);
  await until(page, () => __game.state.screen === 'result');
  s = await state(page);
  assert.equal(s.duo[1], 0);
  assert.ok(s.duo[0] >= 4, 'player 1 scores: ' + s.duo[0]);
  assert.match(await page.locator('#resTitle').textContent(), /1/);
  assert.equal(await page.locator('#resStars').isVisible(), false);
  assert.deepEqual(await log(page), ['round:duo', 'end']);
  assert.deepEqual((await stored(page)).duoWins, [1, 0]);
  assert.deepEqual(await page.evaluate(() => fk.results), [], 'a friendly match does not change the difficulty');
  await page.locator('#resMap').click();
  assert.equal((await state(page)).screen, 'title');
});

test('the map opens stages one by one; stars open balls; the chosen ball is saved', async t => {
  const page = await game(t, { save: SAVE([3, 3]) });
  assert.equal(await page.locator('#ballsNew').isVisible(), true, 'a new ball to see');
  await page.locator('#btnMap').click();
  assert.equal(await page.locator('[data-stage]:not([disabled])').count(), 3);
  await page.locator('[data-stage="2"]').click();
  assert.equal((await state(page)).id, 'w1-3');
  await page.keyboard.press('Escape');
  await page.locator('#btnHome').click();
  assert.equal((await state(page)).screen, 'map');
  assert.deepEqual((await log(page)).slice(-1), ['quit']);
  await page.keyboard.press('Escape');
  await page.locator('#btnBalls').click();
  assert.equal(await page.locator('[data-ball]:not([disabled])').count(), 2);
  await page.locator('[data-ball="sun"]').click();
  assert.equal((await stored(page)).ball, 'sun');
  assert.equal((await state(page)).ballSkin, 'sun');
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#ballsNew').isVisible(), false);
});

test('saves: a full disk warns and Retry writes it; the first game\'s save keeps its stars; a new class starts at 1-1', async t => {
  const page = await game(t, { save: SAVE() });
  await page.evaluate(() => { fk.failSave = true; });
  await page.locator('#btnPlay').click();
  for (let k = 0; k < 5; k++) await kick(page, 'away', 2.0);
  await until(page, () => __game.state.screen === 'result');
  assert.equal(await page.locator('.sg-save-status').isVisible(), true);
  await page.evaluate(() => { fk.failSave = false; });
  await page.locator('.sg-save-status button').click();
  assert.ok((await stored(page)).stars[0] > 0);
  const old = await game(t, { old: { unlocked: 4, stars: [3, 2, 1, 1, 0], coins: 50, tutDone: true } });
  assert.match(await old.locator('#playLabel').textContent(), /2-2/);
  assert.equal((await old.evaluate(() => __game.save)).coach, true);
  const v2 = await game(t, { save: { v: 2, stars: [3, 3, 1], coach: true, ball: 'sun', duoWins: [2, 1] } });
  const s2 = await v2.evaluate(() => __game.save);
  assert.deepEqual([s2.stars.slice(0, 3), s2.ball, s2.duoWins, s2.sudden], [[3, 3, 1], 'sun', [2, 1], 0]);
  assert.equal(await v2.locator('#btnSudden').isDisabled(), false, 'Sudden Death is open for an old player');
  const fresh = await game(t, { save: SAVE([3, 3, 3, 3]), lastTs: 1 });
  await fresh.evaluate(() => Kit.period.mark(Date.now()));
  await fresh.reload();
  await fresh.waitForFunction(() => window.__game && window.fk.step);
  assert.match(await fresh.locator('#playLabel').textContent(), /1-1/);
  assert.equal((await fresh.evaluate(KEY => JSON.parse(localStorage.getItem(KEY)), KEY)).stars[3], 3, 'the stars stay');
});

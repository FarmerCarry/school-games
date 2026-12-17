// إكس أو in real Chromium: the cup boots live against the first opponent, a won match gives
// stars, opens the next opponent and new mark shapes, the map shows progress, the learner hints,
// the vanishing and 4×4 boards, the play statistics round ids, and saves that are corrupt or fail.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChromium } from '../browser.mjs';
import { startTestServer } from '../test-server.mjs';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const root = process.env.SG_ROOT ? path.resolve(repo, process.env.SG_ROOT) : repo;
const KEY = 'sg:tic-tac-toe:cup';
let browser, server;
before(async () => { server = await startTestServer(root); browser = await launchChromium(); });
after(async () => { await browser?.close(); await server?.close(); });

// prefer: the squares a scripted opponent takes first (it never takes a win or blocks).
async function open(t, { save, failSave = false, prefer = [5, 7, 3, 8, 6, 4, 2, 1, 0] } = {}) {
  const context = await browser.newContext({ viewport: { width: 1100, height: 620 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
  const page = await context.newPage(), errors = [], requests = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  context.on('request', r => { if (!r.url().startsWith(server.origin + '/')) requests.push(r.url()); });
  t.after(async () => { await context.close(); assert.deepEqual(errors, [], 'no errors'); assert.deepEqual(requests, [], 'no network'); });
  await page.addInitScript(({ save, failSave, KEY, prefer }) => {
    if (save !== undefined) localStorage.setItem(KEY, typeof save === 'string' ? save : JSON.stringify(save));
    const log = window.tlog = [];
    let kit, ttt;
    Object.defineProperty(window, 'Kit', { configurable: true, get: () => kit, set(v) {
      kit = v;
      const { round, end } = kit.stats;
      kit.stats.round = function (id) { log.push('round:' + id); return round.apply(this, arguments); };
      kit.stats.end = function (r) { log.push('end:' + r); return end.apply(this, arguments); };
    } });
    Object.defineProperty(window, 'TTT', { configurable: true, get: () => ttt, set(v) {
      ttt = v;
      window.realBot = v.botMove;
      v.botMove = s => { for (const i of prefer) if (s.cells[i] === 0) return i; return v.legal(s)[0]; };
    } });
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key) {
      if (failSave && String(key) === KEY) throw new DOMException('fixture', 'QuotaExceededError');
      return write.apply(this, arguments);
    };
  }, { save, failSave, KEY, prefer });
  await page.goto(`${server.origin}/games/tic-tac-toe/`);
  await page.waitForFunction(() => document.getElementById('boardApp').dataset.mode === 'computer' && window.__game);
  return page;
}
const state = page => page.evaluate(() => window.__game.state);
const moves = (page, n) => page.waitForFunction(n => document.getElementById('gameBoard').dataset.moves === String(n), n);
// The child takes the top row; the scripted opponent answers in between.
async function winRound(page) {
  for (const m of [0, 1, 2]) {
    await page.locator(`#gameBoard [data-move="${m}"]:enabled`).waitFor();
    await page.click(`#gameBoard [data-move="${m}"]`);
  }
  await page.waitForFunction(() => document.getElementById('gameBoard').dataset.winner === '1');
}

test('boots live against the first opponent and counts a round only from the first move', async t => {
  const page = await open(t);
  const s = await state(page);
  assert.equal(s.mode, 'computer');
  assert.equal(s.bot, 0);
  assert.equal(s.board, 'classic');
  assert.equal(await page.locator('#gameBoard [data-move]:enabled').count(), 9);
  assert.match(await page.locator('#nameTwo').innerText(), /كتكوت/);
  assert.deepEqual(await page.evaluate(() => window.tlog), [], 'opening the game is not a round');
  await page.click('#gameBoard [data-move="4"]');
  await moves(page, 2);
  assert.deepEqual(await page.evaluate(() => window.tlog), ['round:cpu-chick']);
  assert.equal(await page.locator('#gameBoard .one').count(), 1);
  assert.equal(await page.locator('#gameBoard .two').count(), 1);
});

test('a won match of three rounds gives stars, opens the next opponent and a new mark shape', async t => {
  const page = await open(t);
  await winRound(page);
  assert.equal(await page.locator('#pipsOne i.on').count(), 1);
  assert.match(await page.locator('#turnLine').innerText(), /ربحت الجولة/);
  assert.equal(await page.locator('#nextBotButton').isVisible(), false);
  await page.click('#rematchButton');
  await moves(page, 1); // the opponent starts the second round
  await winRound(page);
  await page.click('#rematchButton');
  await moves(page, 0);
  await winRound(page);
  const s = await state(page);
  assert.deepEqual(s.match, { one: 3, two: 0, over: true, round: 3 });
  assert.deepEqual(s.stars, [3, 0, 0, 0, 0, 0], 'a 3-0 match is three stars');
  assert.equal(await page.locator('#banner').isVisible(), true);
  assert.match(await page.locator('#banner').innerText(), /هزمت كتكوت/);
  assert.match(await page.locator('#banner').innerText(), /نجوم/, 'the new shape is announced');
  assert.equal(await page.locator('#starCount').innerText(), '3');
  assert.deepEqual((await page.evaluate(k => JSON.parse(localStorage.getItem(k)), KEY)).stars, [3, 0, 0, 0, 0, 0]);
  assert.deepEqual(await page.evaluate(() => window.tlog), ['round:cpu-chick', 'end:win', 'round:cpu-chick', 'end:win', 'round:cpu-chick', 'end:win']);
  await page.click('#nextBotButton');
  const next = await state(page);
  assert.equal(next.bot, 1);
  assert.deepEqual(next.match, { one: 0, two: 0, over: false, round: 1 });
  assert.match(await page.locator('#nameTwo').innerText(), /ميمي/);
});

test('the map shows stars and locks, opens an opponent and changes the mark shape', async t => {
  const page = await open(t, { save: { stars: [3, 2, 0, 0, 0, 0], skin: 'xo', rounds: 6 } });
  assert.equal((await state(page)).bot, 2, 'boots against the next unbeaten opponent');
  assert.equal((await state(page)).board, 'big');
  assert.equal(await page.locator('#gameBoard [data-move]').count(), 16);
  await page.click('#leaveMatch');
  assert.equal(await page.locator('#boardApp').getAttribute('data-mode'), 'menu');
  assert.equal(await page.locator('#cupLayer').isVisible(), true);
  assert.equal(await page.locator('[data-bot="0"] .st').innerText(), '★★★');
  assert.equal(await page.locator('[data-bot="1"] .st').innerText(), '★★☆');
  assert.equal(await page.locator('[data-bot="3"]').isDisabled(), true, 'the fourth opponent is still locked');
  assert.equal(await page.locator('[data-skin="star"]').isDisabled(), false);
  assert.equal(await page.locator('[data-skin="fruit"]').isDisabled(), true);
  await page.click('[data-skin="star"]');
  assert.equal(await page.evaluate(k => JSON.parse(localStorage.getItem(k)).skin, KEY), 'star');
  await page.click('[data-bot="1"]');
  assert.equal((await state(page)).bot, 1);
  await page.click('#gameBoard [data-move="4"]');
  await moves(page, 2);
  assert.equal(await page.locator('#gameBoard .one path.blob').count(), 1, 'the star shape is on the board');
});

test('the first opponents point at the danger square and the winning square', async t => {
  const page = await open(t, { prefer: [3, 4, 6, 7, 8] });
  await page.click('#gameBoard [data-move="0"]');
  await moves(page, 2);
  await page.click('#gameBoard [data-move="1"]');
  await moves(page, 4);
  // The child has 0 and 1 (a win at 2); the opponent has 3 and 4 (a threat at 5).
  assert.equal(await page.locator('#gameBoard .hint-win').getAttribute('data-move'), '2');
  assert.equal(await page.locator('#gameBoard .hint').count(), 0, 'the win is shown before the block');
  assert.match(await page.locator('#turnLine').innerText(), /تستطيع الفوز/);
});

test('the vanishing board removes the oldest mark and the 4×4 board wins with three', async t => {
  const page = await open(t);
  await page.click('#leaveMatch');
  await page.click('[data-local-board="vanish"]');
  assert.equal(await page.locator('#boardApp').getAttribute('data-mode'), 'local');
  for (const [i, m] of [0, 4, 8, 2, 6, 3].entries()) { await page.click(`#gameBoard [data-move="${m}"]`); await moves(page, i + 1); }
  assert.equal(await page.locator('#gameBoard [data-move="0"]').getAttribute('class').then(c => /fading/.test(c)), true, 'the oldest mark fades before it goes');
  await page.click('#gameBoard [data-move="1"]');
  await moves(page, 7);
  assert.deepEqual((await state(page)).cells.slice(0, 3), [0, 1, 2], 'mark 0 vanished as mark 1 arrived');
  await page.click('#leaveMatch');
  await page.click('[data-local-board="big"]');
  assert.equal(await page.locator('#gameBoard [data-move]').count(), 16);
  for (const m of [0, 4, 1, 5, 2]) await page.click(`#gameBoard [data-move="${m}"]`);
  await page.waitForFunction(() => document.getElementById('gameBoard').dataset.winner === '1');
  assert.equal(await page.locator('#gameBoard .winning').count(), 3);
  assert.match(await page.locator('#turnLine').innerText(), /الأول/);
  assert.deepEqual(await page.evaluate(() => window.tlog), ['round:local-vanish', 'end:quit', 'round:local-big', 'end:end']);
});

test('a corrupt save is ignored and a failed save keeps the game going with a retry', async t => {
  const page = await open(t, { save: '{"stars":"lots","skin":"crown"' });
  const s = await state(page);
  assert.deepEqual(s.stars, [0, 0, 0, 0, 0, 0]);
  assert.equal(s.skin, 'xo');
  const failing = await open(t, { failSave: true });
  await winRound(failing);
  await failing.locator('.sg-save-status').waitFor({ state: 'visible' });
  await failing.click('#rematchButton');
  await moves(failing, 1);
  assert.equal(await failing.locator('#gameBoard [data-move]:enabled').count(), 8, 'play continues after a failed save');
});

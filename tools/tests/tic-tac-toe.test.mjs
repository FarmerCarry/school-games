// إكس أو in real Chromium with the frame loop stepped by hand and a scripted computer: it opens
// live against the first opponent, clicks and keys place marks, the computer waits its turn,
// pause freezes it, a won match gives stars, opens the next opponent and is saved (the result
// shows on the page itself: banner, turn line, next-opponent and rematch buttons), a lost match
// offers another go, the first opponents show hints, the map (locked opponents, a friend on the
// vanishing board, mark sets), the magic board, the speed challenge's clock and best, a save from
// the first cup, a failing save, the round ids, and no errors or network requests.
// The shared board checks (tools/test-board-games.mjs) cover the page ids this game shares with
// the site's board contract: #gameBoard, [data-move], #pcButton, #localButton, #leaveMatch...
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

const v2 = stars => ({ v: 2, stars: Array.from({ length: 12 }, (_, i) => stars[i] || 0), skin: 'xo', rounds: 0, streak: 0, kept: [], hints: true });
// prefer: the squares the scripted computer takes first (it never looks for wins or blocks).
async function open(t, { save, failSave = false, prefer = [5, 7, 3, 8, 6, 4, 2, 1, 0, 9, 10, 11, 12, 13, 14, 15] } = {}) {
  const context = await browser.newContext({ viewport: { width: 1100, height: 620 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
  const page = await context.newPage(), errors = [], requests = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  context.on('request', r => { if (!r.url().startsWith(server.origin + '/')) requests.push(r.url()); });
  t.after(async () => { await context.close(); assert.deepEqual(errors, [], 'no errors'); assert.deepEqual(requests, [], 'no network'); });
  await page.addInitScript(({ save, failSave, KEY, prefer }) => {
    if (save !== undefined && !sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem(KEY, JSON.stringify(save)); }
    const log = window.tlog = [];
    let kit, ttt;
    const ctl = window.ctl = { prefer };
    Object.defineProperty(window, 'Kit', { configurable: true, get: () => kit, set(v) {
      kit = v;
      const { round, end } = kit.stats;
      kit.stats.round = function (id) { log.push('round:' + id); return round.apply(this, arguments); };
      kit.stats.end = function (r) { log.push('end:' + r); return end.apply(this, arguments); };
      kit.loop = update => { ctl.step = (n = 1) => { for (let i = 0; i < n; i++) update(1 / 60); }; return { stop() {} }; };
    } });
    Object.defineProperty(window, 'TTT', { configurable: true, get: () => ttt, set(v) {
      ttt = v;
      v.botMove = s => { for (const i of ctl.prefer) if (s.cells[i] === 0) return i; return v.legal(s)[0]; };
    } });
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key) {
      if (failSave && window.ctl.failSave !== false && String(key) === KEY) throw new DOMException('fixture', 'QuotaExceededError');
      return write.apply(this, arguments);
    };
  }, { save, failSave, KEY, prefer });
  // the computer thinks on a timer: the page clock stands still until a test lets it run
  await page.clock.install();
  await page.goto(`${server.origin}/games/tic-tac-toe/classic.html`);
  await page.waitForFunction(() => window.__game && window.ctl.step);
  await page.clock.pauseAt(Date.now() + 60_000);
  return page;
}
const state = page => page.evaluate(() => __game.state);
const step = (page, n = 1) => page.evaluate(n => ctl.step(n), n);
const stored = page => page.evaluate(KEY => JSON.parse(localStorage.getItem(KEY)), KEY);
async function cell(page, i) { await page.click(`#gameBoard [data-move="${i}"]`); await step(page, 1); }
// Waits out the computer's think (0.45-0.8 s on its timer).
const botTurn = async page => { await page.clock.runFor(900); await step(page, 2); };
// The child takes the top row while the scripted computer plays 5, 7.
async function winRound(page) {
  for (const m of [0, 1]) { await cell(page, m); await botTurn(page); }
  await cell(page, 2);
  assert.equal((await state(page)).winner, 1);
}

test('it opens live against the chick: a click places an X, the computer answers after a moment', async t => {
  const page = await open(t);
  let s = await state(page);
  assert.deepEqual([s.mode, s.screen, s.bot, s.board, s.turn, s.moves], ['computer', 'play', 0, 'classic', 1, 0]);
  assert.equal(await page.locator('#boardApp').getAttribute('data-mode'), 'computer');
  assert.equal(await page.locator('#gameBoard .cell:enabled').count(), 9);
  assert.match(await page.locator('#turnLine').textContent(), /دورك/);
  assert.equal(await page.locator('#nameTwo').textContent(), 'كتكوت');
  await cell(page, 4);
  s = await state(page);
  assert.equal(s.cells[4], 1);
  assert.equal(s.thinking, true, 'the chick thinks for a moment');
  assert.equal(await page.locator('#gameBoard .cell:enabled').count(), 0, 'no clicks while it thinks');
  assert.match(await page.locator('#turnLine').textContent(), /يفكر/);
  await page.click('#gameBoard [data-move="0"]', { force: true }); await step(page);
  assert.equal((await state(page)).moves, 1, 'a click during its turn does nothing');
  await botTurn(page);
  s = await state(page);
  assert.deepEqual([s.moves, s.cells[5], s.turn, s.thinking], [2, 2, 1, false]);
  assert.equal(await page.locator('#gameBoard').getAttribute('data-moves'), '2');
  assert.deepEqual(await page.evaluate(() => tlog), ['round:chick:classic']);
});

test('keys: arrows move between squares and Space places, digits place, P pauses and freezes the computer, R restarts', async t => {
  const page = await open(t);
  await page.locator('#gameBoard').focus();
  await page.keyboard.press('ArrowRight'); await step(page);
  assert.equal(await page.evaluate(() => document.activeElement.dataset.move), '4', 'the first arrow lands in the middle');
  await page.keyboard.press('ArrowRight'); await step(page);
  await page.keyboard.press('ArrowUp'); await step(page);
  assert.equal(await page.evaluate(() => document.activeElement.dataset.move), '2', 'right then up: the top-right square (the board reads left to right)');
  await page.keyboard.press('Space'); await step(page);
  let s = await state(page);
  assert.equal(s.cells[2], 1);
  assert.equal(await page.evaluate(() => document.activeElement.id), 'gameBoard', 'the keys stay on the board after the square is taken');
  await page.keyboard.press('KeyP'); await step(page);
  s = await state(page);
  assert.equal(s.screen, 'pause');
  assert.equal(await page.locator('#pauseLayer').isVisible(), true);
  await page.clock.runFor(3000); await step(page, 120);
  assert.equal((await state(page)).moves, 1, 'the computer waits while paused');
  await page.keyboard.press('KeyP'); await step(page);
  assert.equal((await state(page)).screen, 'play');
  await botTurn(page);
  assert.equal((await state(page)).moves, 2);
  await page.keyboard.press('Digit1'); await step(page);
  assert.equal((await state(page)).cells[0], 1, '1 is the top-left square');
  await botTurn(page);
  // clicking a square keeps the keys working
  await cell(page, 6);
  await page.keyboard.press('Escape'); await step(page);
  assert.equal((await state(page)).screen, 'pause', 'Escape pauses after a click');
  await page.click('#restartRound'); await step(page);
  s = await state(page);
  assert.deepEqual([s.screen, s.moves], ['play', 0]);
  await cell(page, 4);
  await page.keyboard.press('KeyR'); await step(page);
  assert.equal((await state(page)).moves, 0, 'R starts the round again');
  assert.deepEqual(await page.evaluate(() => tlog.filter(x => x.startsWith('end'))), ['end:quit', 'end:quit']);
});

test('a won match: the top row twice gives three stars, opens the turtle, is saved, and Enter plays it', async t => {
  const page = await open(t);
  await winRound(page);
  assert.match(await page.locator('#banner').textContent(), /فزت/);
  let s = await state(page);
  assert.deepEqual([s.wins, s.done], [[1, 0], '']);
  assert.equal(await page.locator('#rematchButton').isVisible(), true, 'the next round waits for the child');
  assert.match(await page.locator('#rematchButton').textContent(), /الجولة التالية/);
  assert.equal(await page.locator('#gameBoard .cell:enabled').count(), 0, 'a finished board is locked');
  await page.keyboard.press('Space'); await step(page);
  s = await state(page);
  assert.deepEqual([s.rounds, s.moves, s.turn], [1, 0, 2], 'the computer starts the second round');
  await botTurn(page);
  // the computer took 5; take the top row again (it answers 7 then 3)
  for (const m of [0, 1]) { await cell(page, m); await botTurn(page); }
  await cell(page, 2);
  s = await state(page);
  assert.deepEqual([s.wins, s.done], [[2, 0], 'won']);
  assert.match(await page.locator('#turnLine').textContent(), /فزت على كتكوت/);
  assert.match(await page.locator('#turnLine').textContent(), /سلحفاة/, 'the news names the next opponent');
  assert.equal(await page.locator('#nextBotButton').isVisible(), true);
  assert.match(await page.locator('#rematchButton').textContent(), /مباراة جديدة/);
  assert.equal(await page.locator('#starCount').textContent(), '3');
  const saved = await stored(page);
  assert.equal(saved.v, 2);
  assert.equal(saved.stars[0], 3);
  await page.keyboard.press('Enter'); await step(page);
  s = await state(page);
  assert.deepEqual([s.screen, s.bot, s.wins, s.done], ['play', 1, [0, 0], '']);
  assert.equal(await page.locator('#nameTwo').textContent(), 'سلحفاة');
  assert.equal(await page.locator('#nextBotButton').isVisible(), false);
  await page.reload();
  await page.waitForFunction(() => window.__game && window.ctl.step);
  s = await state(page);
  assert.equal(s.bot, 1, 'the next visit starts at the turtle');
  assert.equal(s.stars, 3);
  assert.deepEqual(await page.evaluate(() => tlog), [], 'a round counts from its first mark');
  await cell(page, 4);
  assert.deepEqual(await page.evaluate(() => tlog), ['round:turtle:classic']);
});

test('a lost match: the computer takes two rounds, no stars, and R plays it again', async t => {
  const page = await open(t, { prefer: [6, 7, 8, 3, 4, 5, 0, 1, 2] });
  for (let r = 0; r < 2; r++) {
    if ((await state(page)).turn === 2) await botTurn(page);
    for (const m of [0, 1]) { await cell(page, m); await botTurn(page); }
    const s = await state(page);
    if (!s.winner) { await cell(page, 4); await botTurn(page); }
    assert.equal((await state(page)).winner, 2, 'the computer made the bottom row');
    if (r === 0) { await page.click('#rematchButton'); await step(page); }
  }
  const s = await state(page);
  assert.equal(s.done, 'lost');
  assert.match(await page.locator('#turnLine').textContent(), /فاز بالمباراة/);
  assert.equal(await page.locator('#nextBotButton').isVisible(), false);
  assert.match(await page.locator('#rematchButton').textContent(), /مباراة جديدة/);
  assert.equal((await stored(page)).stars[0], 0, 'no stars for a lost match');
  assert.deepEqual(await page.evaluate(() => tlog.filter(x => x.startsWith('end'))), ['end:lose', 'end:lose']);
  await page.keyboard.press('KeyR'); await step(page);
  const again = await state(page);
  assert.deepEqual([again.screen, again.bot, again.wins, again.done], ['play', 0, [0, 0], '']);
});

test('hints: the chick and the turtle light the square that wins or blocks after a moment', async t => {
  const page = await open(t);
  await cell(page, 0); await botTurn(page);
  await cell(page, 1); await botTurn(page);
  let s = await state(page);
  assert.equal(s.hint, -1, 'not at once');
  await step(page, 100);
  s = await state(page);
  assert.equal(s.hint, 2);
  assert.equal(await page.locator('#gameBoard .cell.hint').count(), 1);
  assert.match(await page.locator('#turnLine').textContent(), /تفوز/);
  // later opponents give no hints
  const late = await open(t, { save: v2([3, 3, 3]) });
  assert.equal((await state(late)).bot, 3);
  await cell(late, 0); await botTurn(late);
  await cell(late, 1); await botTurn(late);
  await step(late, 200);
  assert.equal((await state(late)).hint, -1);
});

test('the map: locked opponents stay shut, a friend plays the vanishing board by turns, and mark sets follow the stars', async t => {
  const page = await open(t, { save: v2([3, 2]) });
  await page.click('#leaveMatch'); await step(page);
  assert.equal((await state(page)).screen, 'map');
  assert.equal(await page.locator('#boardApp').getAttribute('data-mode'), 'menu');
  const foes = page.locator('#lands .foe');
  assert.equal(await foes.count(), 12);
  assert.equal(await foes.nth(2).isDisabled(), false);
  assert.equal(await foes.nth(3).isDisabled(), true);
  const skins = page.locator('#skinRow .skin');
  assert.equal(await skins.nth(1).isDisabled(), false, '5 stars open the stars and moons');
  assert.equal(await skins.nth(2).isDisabled(), true);
  await skins.nth(1).click();
  assert.equal((await stored(page)).skin, 'star');
  await page.click('[data-local="vanish"]'); await step(page);
  let s = await state(page);
  assert.deepEqual([s.mode, s.board, s.screen, s.turn], ['local', 'vanish', 'play', 1]);
  assert.equal(await page.locator('#boardApp').getAttribute('data-mode'), 'local');
  assert.equal(await page.locator('#nameOne').textContent(), 'اللاعب الأول');
  for (const [m, seat] of [[0, 1], [4, 2], [1, 1], [8, 2], [6, 1], [7, 2]]) {
    assert.equal((await state(page)).turn, seat);
    await cell(page, m);
  }
  s = await state(page);
  assert.equal(s.thinking, false, 'no computer in friend mode');
  assert.equal(s.fading, 0, 'player 1\'s oldest mark fades next');
  assert.equal(await page.locator('#gameBoard .cell.fading').count(), 1);
  assert.match(await page.locator('#gameBoard [data-move="0"]').innerHTML(), /⭐/, 'the chosen marks');
  await cell(page, 5);
  s = await state(page);
  assert.equal(s.cells[0], 0, 'it faded');
  assert.deepEqual(await page.evaluate(() => tlog.filter(x => x.startsWith('round'))), ['round:local:vanish'], 'the crab round was never touched, so it is not counted');
  await page.click('#leaveMatch'); await step(page);
  await page.keyboard.press('Escape'); await step(page);
  assert.equal((await state(page)).screen, 'play', 'Escape closes the map back to a round');
  assert.equal(await page.locator('#boardApp').getAttribute('data-mode'), 'local');
});

test('the magic board: a star gives another turn and a bomb wipes the computer\'s marks next to it', async t => {
  const page = await open(t, { save: v2([3, 3, 3, 3, 3, 3, 3, 3]) });
  assert.equal((await state(page)).bot, 8);
  assert.equal((await state(page)).board, 'magic');
  assert.equal(await page.locator('#gameBoard .cell').count(), 16);
  await page.evaluate(() => { const r = __game.round; r.magic.fill(0); r.magic[5] = 1; r.magic[10] = 2; });
  await cell(page, 5);
  let s = await state(page);
  assert.deepEqual([s.turn, s.thinking], [1, false], 'the star: play again');
  await cell(page, 0);
  await page.evaluate(() => { ctl.prefer = [9, 11, 14, 6]; });
  await botTurn(page);
  await cell(page, 15); await botTurn(page);
  s = await state(page);
  assert.deepEqual([s.cells[9], s.cells[11]], [2, 2]);
  await cell(page, 10);
  s = await state(page);
  assert.deepEqual([s.cells[9], s.cells[11], s.cells[14], s.cells[10]], [0, 0, 0, 1], 'boom');
});

test('the speed challenge: the clock places a mark when it runs out, a loss ends it and the best is kept', async t => {
  const page = await open(t, { prefer: [6, 7, 8, 3, 4, 5, 0, 1, 2] });
  await page.click('#leaveMatch'); await step(page);
  await page.click('#speedButton'); await step(page);
  let s = await state(page);
  assert.deepEqual([s.mode, s.board, s.streak], ['speed', 'classic', 0]);
  assert.equal(await page.locator('#clock').isVisible(), true);
  assert.ok(s.clock > 3.9 && s.clock <= 4, 'four seconds a move: ' + s.clock);
  await step(page, 250);
  s = await state(page);
  assert.equal(s.moves >= 1, true, 'time ran out: a mark was placed for the child');
  assert.equal(s.cells.filter(c => c === 1).length, 1);
  // win one: the top row
  await page.evaluate(() => __game.setCells([1, 1, 0, 0, 0, 0, 2, 2, 0], 1));
  await cell(page, 2);
  assert.equal((await state(page)).streak, 1);
  assert.equal(await page.locator('#rematchButton').isVisible(), false, 'a won speed round runs straight on');
  await step(page, 80);
  s = await state(page);
  assert.deepEqual([s.screen, s.moves, s.streak], ['play', 0, 1]);
  // lose one
  if (s.turn === 2) await botTurn(page);
  await page.evaluate(() => __game.setCells([1, 1, 0, 0, 0, 0, 2, 2, 0], 2));
  await botTurn(page);
  s = await state(page);
  assert.deepEqual([s.winner, s.done], [2, 'speed']);
  assert.match(await page.locator('#turnLine').textContent(), /سلسلة: 1/);
  assert.match(await page.locator('#rematchButton').textContent(), /حاول مرة أخرى/);
  assert.equal((await stored(page)).streak, 1);
  await page.keyboard.press('KeyR'); await step(page);
  s = await state(page);
  assert.deepEqual([s.mode, s.streak, s.moves, s.done], ['speed', 0, 0, '']);
});

test('a save from the first cup keeps its stars and its marks; a broken save starts fresh', async t => {
  const page = await open(t, { save: { stars: [3, 3, 2, 0, 0, 0], skin: 'heart', rounds: 12 } });
  let s = await state(page);
  assert.equal(s.stars, 8);
  assert.equal(s.skin, 'heart');
  assert.equal(s.bot, 1, 'the first opponent not yet beaten');
  await page.click('#leaveMatch'); await step(page);
  assert.equal(await page.locator('#lands .foe').nth(5).isDisabled(), false, 'the old robot became the owl, still open');
  const broken = await open(t, { save: 'not json at all' });
  s = await state(broken);
  assert.deepEqual([s.stars, s.bot, s.skin], [0, 0, 'xo']);
});

test('a failing save shows its retry badge and the game goes on; Retry saves once storage works', async t => {
  const page = await open(t, { failSave: true });
  await winRound(page);
  await page.keyboard.press('Space'); await step(page);
  await botTurn(page);
  for (const m of [0, 1]) { await cell(page, m); await botTurn(page); }
  await cell(page, 2);
  assert.equal((await state(page)).done, 'won');
  assert.equal(await page.locator('.sg-save-status').isVisible(), true);
  assert.equal(await stored(page), null);
  await page.evaluate(() => { ctl.failSave = false; });
  await page.locator('.sg-save-status button').click();
  assert.equal((await stored(page)).stars[0], 3);
});

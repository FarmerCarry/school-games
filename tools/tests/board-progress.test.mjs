// Browser checks for the board games' computer levels, level choice during and after a round, session score,
// saved wins against the computer, win celebration and failed-save warning.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChromium } from '../browser.mjs';
import { startTestServer } from '../test-server.mjs';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const root = process.env.SG_ROOT ? path.resolve(repo, process.env.SG_ROOT) : repo;
const KEY = 'sg:tic-tac-toe:progress';
let browser, server, origin;

before(async () => {
  server = await startTestServer(root);
  origin = server.origin;
  browser = await launchChromium();
});
after(async () => {
  if (browser) await browser.close();
  await server?.close();
});

async function openBoard(t, { reducedMotion = 'reduce', init, game = 'tic-tac-toe' } = {}) {
  const context = await browser.newContext({ viewport: { width: 1100, height: 620 }, serviceWorkers: 'block', reducedMotion });
  const page = await context.newPage(), errors = [];
  page.on('pageerror', error => errors.push(error.message));
  t.after(async () => { await context.close(); assert.deepEqual(errors, []); });
  if (init) await page.addInitScript(init);
  await page.goto(`${origin}/games/${game}/`);
  await page.waitForFunction(() => document.getElementById('boardApp').dataset.mode === 'computer');
  return page;
}
const moves = (page, count) => page.waitForFunction(count => document.getElementById('gameBoard').dataset.moves === String(count), count);
const pressed = page => page.locator('[data-level][aria-pressed="true"]').getAttribute('data-level');
const saved = page => page.evaluate(key => JSON.parse(localStorage.getItem(key)), KEY);
const marked = (page, mark) => page.locator(`[data-level].${mark}`).evaluateAll(buttons => buttons.map(button => button.dataset.level));
// Confetti removes itself after 1.5 s, so record it as it appears instead of
// counting it after several awaits on a slow runner.
const watchConfetti = page => page.evaluate(() => {
  window.confettiSeen = { pieces: 0, inBoard: false };
  window.confettiWatch?.disconnect();
  window.confettiWatch = new MutationObserver(() => {
    const seen = window.confettiSeen;
    seen.pieces = Math.max(seen.pieces, document.querySelectorAll('.board-wrap .confetti i').length);
    seen.inBoard ||= !!document.querySelector('#gameBoard .confetti');
  });
  window.confettiWatch.observe(document.body, { childList: true, subtree: true });
});
const confettiSeen = page => page.evaluate(() => window.confettiSeen);
// Controls whose centre and inner corners are covered by something else, such as the save warning.
const covered = (page, ids) => page.evaluate(ids => ids.filter(id => {
  const node = document.getElementById(id);
  node.scrollIntoView({ block: 'nearest' });
  const r = node.getBoundingClientRect(), inset = 4;
  const points = node.matches('button') ? [[r.left + inset, r.top + inset], [r.right - inset, r.top + inset], [r.left + inset, r.bottom - inset], [r.right - inset, r.bottom - inset]] : [];
  points.push([(r.left + r.right) / 2, (r.top + r.bottom) / 2]);
  return points.some(([x, y]) => { const hit = document.elementFromPoint(x, y); return !hit || !(hit === node || node.contains(hit)); });
}), ids);
async function play(page, list) {
  for (const move of list) {
    const before = Number(await page.locator('#gameBoard').getAttribute('data-moves'));
    await page.locator(`#gameBoard [data-move="${move}"]`).click();
    await page.waitForFunction(before => {
      const board = document.getElementById('gameBoard');
      return board.dataset.winner !== '0' || board.dataset.draw === 'true' ||
        (Number(board.dataset.moves) >= before + 1 && board.querySelector('[data-move]:enabled'));
    }, before);
  }
}

test('the computer starts on easy, remembers the chosen level and ignores corrupt progress', async t => {
  const page = await openBoard(t);
  await page.locator('#pcButton').click();
  await moves(page, 0);
  assert.equal(await page.locator('#boardApp').getAttribute('data-mode'), 'computer');
  assert.equal(await pressed(page), 'easy');
  await page.locator('[data-level="medium"]').click();
  assert.equal(await pressed(page), 'medium');
  assert.equal((await saved(page)).level, 'medium');
  await page.reload();
  await page.locator('#pcButton').click();
  assert.equal(await pressed(page), 'medium');

  await page.evaluate(key => localStorage.setItem(key, JSON.stringify({ level: 'expert', wins: { easy: -2, medium: '3', hard: 1.5 } })), KEY);
  await page.reload();
  await page.locator('#pcButton').click();
  assert.equal(await pressed(page), 'easy');
  assert.equal(await page.locator('#levelTally').textContent(), 'انتصاراتك: سهل 0 · متوسط 0 · صعب 0');
});

test('wins against the computer score once, are saved and suggest the next level', async t => {
  // With this fixed random value the easy computer never blocks, so 0, 1, 2 wins.
  const page = await openBoard(t, { init: () => { Math.random = () => 0.99; } });
  await page.locator('#pcButton').click();
  await play(page, [0, 1, 2]);
  assert.equal(await page.locator('#gameBoard').getAttribute('data-winner'), '1');
  assert.equal(await page.locator('#turnLine').textContent(), 'جديد! هزمت الكمبيوتر السهل!');
  assert.deepEqual([await page.locator('#score1').textContent(), await page.locator('#score2').textContent()], ['1', '0']);
  assert.deepEqual((await saved(page)).wins, { easy: 1, medium: 0, hard: 0 });
  assert.equal(await page.locator('[data-level="easy"]').evaluate(button => button.classList.contains('won')), true);

  await page.locator('#rematchButton').click();
  await moves(page, 1);
  await play(page, [0, 1, 2]);
  assert.equal(await page.locator('#gameBoard').getAttribute('data-winner'), '1');
  assert.equal(await page.locator('#turnLine').textContent(), 'فزت! أحسنت اللعب!');
  assert.equal(await page.locator('#boardHint').textContent(), 'جاهز لتحدي المستوى المتوسط؟');
  assert.equal(await page.locator('#score1').textContent(), '2');
  assert.deepEqual((await saved(page)).wins, { easy: 2, medium: 0, hard: 0 });
  // Taking up the challenge on the finished screen keeps the result until the rematch.
  await page.locator('[data-level="medium"]').click();
  assert.equal(await page.locator('#gameBoard').getAttribute('data-winner'), '1');
  assert.equal(await page.locator('#turnLine').textContent(), 'فزت! أحسنت اللعب!');
  assert.equal(await page.locator('#boardHint').textContent(), 'تبدأ أنت الجولة التالية.', 'the challenge hint gives way once medium waits');
  await page.locator('#rematchButton').click();
  await moves(page, 0);
  assert.deepEqual([await pressed(page), await marked(page, 'pending')], ['medium', []]);

  await page.reload();
  await page.locator('#pcButton').click();
  assert.equal(await page.locator('#score1').textContent(), '0');
  assert.match(await page.locator('#levelTally').textContent(), /سهل 2/);
});

test('the session score counts both players, resets with the mode and celebrates with confetti', async t => {
  const page = await openBoard(t, { reducedMotion: 'no-preference' });
  await page.locator('#localButton').click();
  await watchConfetti(page);
  await play(page, [0, 3, 1, 4, 2]);
  assert.equal(await page.locator('#score1').textContent(), '1');
  assert.deepEqual(await confettiSeen(page), { pieces: 24, inBoard: false }, 'a burst of confetti outside the board');
  await page.locator('#rematchButton').click();
  assert.equal(await page.locator('.confetti').count(), 0, 'a new round clears the confetti');
  await play(page, [0, 3, 1, 4, 2]);
  assert.equal(await page.locator('#gameBoard').getAttribute('data-winner'), '2');
  assert.deepEqual([await page.locator('#score1').textContent(), await page.locator('#score2').textContent()], ['1', '1']);
  await page.locator('#leaveMatch').click();
  await page.locator('#localButton').click();
  assert.deepEqual([await page.locator('#score1').textContent(), await page.locator('#score2').textContent()], ['0', '0']);

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await watchConfetti(page);
  await play(page, [0, 3, 1, 4, 2]);
  assert.equal(await page.locator('#score1').textContent(), '1');
  assert.equal((await confettiSeen(page)).pieces, 0, 'reduced motion skips confetti');
});

test('a double-click on Play again or Pause does not also press the button that slides under it', async t => {
  const status = page => page.evaluate(() => [boardApp.dataset.mode, boardApp.dataset.paused, gameBoard.dataset.moves, score1.textContent]);
  for (const game of ['tic-tac-toe', 'connect-four']) {
    const page = await openBoard(t, { game });
    await page.locator('#localButton').click();
    await play(page, game === 'tic-tac-toe' ? [0, 3, 1, 4, 2] : [0, 1, 0, 1, 0, 1, 0]);
    const again = await page.locator('#rematchButton').boundingBox();
    await page.mouse.dblclick(again.x + again.width / 2, again.y + again.height / 2);
    assert.deepEqual(await status(page), ['local', 'false', '0', '1'], `${game}: the new round starts unpaused`);
    assert.ok(await page.evaluate(() => gameBoard.contains(document.activeElement)), `${game}: focus stays on the board`);
    await play(page, [4]);
    // Once Pause hides, Change mode re-centres over the left part of it.
    const pauseBox = await page.locator('#pauseButton').boundingBox();
    const slid = await page.evaluate(() => {
      pauseButton.hidden = true; const box = leaveMatch.getBoundingClientRect(); pauseButton.hidden = false;
      return { left: box.left, right: box.right };
    });
    const x = Math.max(pauseBox.x, slid.left) + 4;
    assert.ok(x < Math.min(pauseBox.x + pauseBox.width, slid.right), `${game}: Change mode slides under Pause`);
    await page.mouse.dblclick(x, pauseBox.y + pauseBox.height / 2);
    assert.deepEqual(await status(page), ['local', 'true', '1', '1'], `${game}: paused, with the round and score kept`);
    await page.keyboard.press('Enter');
    assert.deepEqual(await status(page), ['local', 'false', '1', '1'], `${game}: Enter still resumes the round`);
  }
});

test('a double-click on a Connect 4 column with reduced motion drops one disc, not the other player\'s too', async t => {
  const page = await openBoard(t, { game: 'connect-four' });
  await page.locator('#localButton').click();
  const column = async move => {
    const box = await page.locator(`#gameBoard [data-move="${move}"]`).boundingBox();
    return [box.x + box.width / 2, box.y + box.height * 0.8];
  };
  await page.mouse.dblclick(...await column(3));
  assert.deepEqual(await page.evaluate(() => [gameBoard.dataset.moves, gameBoard.dataset.turn]), ['1', '2']);
  // The other player's own click right after still plays.
  await page.mouse.click(...await column(4));
  assert.deepEqual(await page.evaluate(() => [gameBoard.dataset.moves, gameBoard.dataset.turn]), ['2', '1']);
});

test('a level picked mid-round starts with the next round and keeps the session score', async t => {
  const page = await openBoard(t, { init: () => { Math.random = () => 0.99; } });
  await page.locator('#pcButton').click();
  await play(page, [0]);
  await page.locator('[data-level="hard"]').click();
  assert.equal(await pressed(page), 'hard');
  assert.equal((await saved(page)).level, 'hard');
  assert.equal(await page.locator('#modeDescription').textContent(), 'يبدأ «صعب» في الجولة التالية.');
  // Small frames hide that note, so the buttons alone show which level is still being played.
  assert.deepEqual([await marked(page, 'pending'), await marked(page, 'playing')], [['hard'], ['easy']]);
  assert.equal(await page.locator('#gameBoard').getAttribute('data-moves'), '2', 'the round continues');
  // The easy computer never blocks with this random value; the hard one would.
  await play(page, [1, 2]);
  assert.equal(await page.locator('#gameBoard').getAttribute('data-winner'), '1', 'the round finishes on easy');
  assert.deepEqual((await saved(page)).wins, { easy: 1, medium: 0, hard: 0 }, 'the win counts for the level played');
  await page.locator('#rematchButton').click();
  await moves(page, 1);
  assert.equal(await page.locator('#gameBoard [data-move="4"]').evaluate(cell => cell.classList.contains('two')), true, 'the hard computer opens in the centre');
  assert.equal(await page.locator('#modeDescription').textContent(), 'اختر مستوى الكمبيوتر:');
  assert.deepEqual(await marked(page, 'playing'), []);
  await page.locator('[data-level="medium"]').click();
  assert.equal(await pressed(page), 'medium');
  await moves(page, 0);
  assert.equal(await page.locator('#score1').textContent(), '1', 'an untouched round restarts on the new level and keeps the score');
});

test('a level picked while the winning disc falls or after it lands waits, so the win still celebrates', async t => {
  const page = await openBoard(t, { game: 'connect-four', init: () => { Math.random = () => 0.99; } });
  await page.locator('#pcButton').click();
  await play(page, [0, 0, 0]);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await watchConfetti(page);
  const falling = await page.evaluate(() => {
    document.querySelector('#gameBoard [data-move="0"]').click();
    document.querySelector('[data-level="medium"]').click();
    return document.querySelectorAll('#gameBoard .dropping').length;
  });
  assert.equal(falling, 1, 'the level was picked mid-fall');
  await page.waitForFunction(() => window.confettiSeen.pieces === 24);
  assert.equal(await page.locator('#gameBoard').getAttribute('data-winner'), '1');
  assert.equal(await pressed(page), 'medium');
  assert.equal(await page.locator('#modeDescription').textContent(), 'يبدأ «متوسط» في الجولة التالية.');
  // The note stays on one line in every side-menu width, so the level buttons do not jump under the cursor.
  for (const [width, height] of [[1100, 620], [960, 540], [692, 388]]) {
    await page.setViewportSize({ width, height });
    assert.equal(await page.locator('#modeDescription').evaluate(note => note.offsetHeight < parseFloat(getComputedStyle(note).lineHeight) * 1.5), true, `one line at ${width}x${height}`);
  }
  // A level picked after the disc has landed waits as well.
  await page.locator('[data-level="hard"]').click();
  assert.equal(await page.locator('#gameBoard').getAttribute('data-winner'), '1');
  assert.equal(await page.locator('#turnLine').textContent(), 'جديد! هزمت الكمبيوتر السهل!');
  assert.deepEqual([await marked(page, 'pending'), await marked(page, 'playing')], [['hard'], ['easy']]);
});

test('the failed-save warning leaves the match controls and turn line clear', async t => {
  for (const game of ['tic-tac-toe', 'connect-four']) {
    const page = await openBoard(t, {
      game,
      init: () => {
        Math.random = () => 0.99;
        Storage.prototype.setItem = function () { throw new DOMException('blocked', 'SecurityError'); };
      }
    });
    const sizes = [[1366, 768], [1100, 620], [692, 388], [535, 300], [390, 844]];
    await page.locator('#pcButton').click();
    await page.locator('[data-level="medium"]').click();
    assert.equal(await page.locator('.sg-save-status[data-state="failed"]').isVisible(), true);
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height });
      assert.deepEqual(await covered(page, ['pauseButton', 'leaveMatch', 'turnLine', 'soundButton']), [], `${game} ${width}x${height} during a round`);
    }
    await page.setViewportSize({ width: 1100, height: 620 });
    await page.locator('[data-level="easy"]').click();
    await play(page, game === 'tic-tac-toe' ? [0, 1, 2] : [0, 0, 0, 0]);
    assert.equal(await page.locator('#gameBoard').getAttribute('data-winner'), '1');
    assert.equal(await page.locator('.sg-save-status[data-state="failed"]').isVisible(), true);
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height });
      assert.deepEqual(await covered(page, ['rematchButton', 'leaveMatch', 'turnLine']), [], `${game} ${width}x${height} after a win`);
    }
    await page.locator('#rematchButton').click();
    await moves(page, 1);
  }
});

test('a failed progress save keeps the earlier record and recovers on retry', async t => {
  const page = await openBoard(t, {
    init: () => {
      const key = 'sg:tic-tac-toe:progress';
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({ level: 'easy', wins: { easy: 1, medium: 0, hard: 0 } }));
    }
  });
  const before = await page.evaluate(key => localStorage.getItem(key), KEY);
  await page.evaluate(key => {
    window.restoreStorage = Storage.prototype.setItem;
    Storage.prototype.setItem = function (name, value) {
      if (name === key) throw new DOMException('blocked', 'SecurityError');
      return window.restoreStorage.call(this, name, value);
    };
  }, KEY);
  await page.locator('#pcButton').click();
  await page.locator('[data-level="hard"]').click();
  assert.equal(await pressed(page), 'hard');
  assert.equal(await page.locator('.sg-save-status[data-state="failed"]').isVisible(), true);
  assert.equal(await page.evaluate(key => localStorage.getItem(key), KEY), before);
  await page.evaluate(() => { Storage.prototype.setItem = window.restoreStorage; });
  await page.locator('.sg-save-status button').click();
  assert.equal(await page.locator('.sg-save-status[data-state="saved"]').isVisible(), true);
  assert.deepEqual(await saved(page), { level: 'hard', wins: { easy: 1, medium: 0, hard: 0 } });
});

test('Robot Rival personas render expressive SVG badges and react when thinking or defeated', async t => {
  const page = await openBoard(t, { init: () => { Math.random = () => 0.99; } });
  await page.locator('#pcButton').click();
  assert.equal(await page.locator('#seat1Avatar svg').count(), 1);
  assert.equal(await page.locator('#seat2Avatar svg').count(), 1);
  assert.equal(await page.locator('#seat2Name').textContent(), 'روبوت نعسان');
  assert.equal(await page.locator('#seat2Avatar').getAttribute('data-persona'), 'easy');

  await page.locator('[data-level="medium"]').click();
  assert.equal(await page.locator('#rivalName').textContent(), 'روبوت مشاغب');
  assert.equal(await page.locator('#seat2Name').textContent(), 'روبوت مشاغب');

  await page.locator('[data-level="hard"]').click();
  assert.equal(await page.locator('#rivalName').textContent(), 'البروفيسور الآلي');
  assert.equal(await page.locator('#seat2Name').textContent(), 'البروفيسور الآلي');

  await page.locator('[data-level="easy"]').click();
  await page.locator('#gameBoard [data-move="0"]').click();
  assert.equal(await page.locator('#seat2Avatar').getAttribute('data-mood'), 'thinking');
  await moves(page, 2);
  await play(page, [1, 2]);
  assert.equal(await page.locator('#gameBoard').getAttribute('data-winner'), '1');
  assert.equal(await page.locator('#seat1Avatar').getAttribute('data-mood'), 'happy');
  assert.equal(await page.locator('#seat2Avatar').getAttribute('data-mood'), 'shocked');
  assert.equal(await page.locator('#winBeam').isVisible(), true);
});

test('Twist mode supports Vanishing XO and Power-Disc Connect 4 while keeping Classic as default', async t => {
  // 1. Vanishing XO in browser
  const xo = await openBoard(t, { game: 'tic-tac-toe' });
  assert.equal(await xo.locator('#boardApp').getAttribute('data-variant'), 'classic');
  await xo.locator('[data-variant="twist"]').click();
  assert.equal(await xo.locator('#boardApp').getAttribute('data-variant'), 'twist');
  await xo.locator('#localButton').click();
  for (const mv of [0, 3, 1, 4, 7, 6]) {
    const prev = Number(await xo.locator('#gameBoard').getAttribute('data-moves'));
    await xo.locator(`#gameBoard [data-move="${mv}"]`).click();
    await moves(xo, prev + 1);
  }
  // Cell 0 is P1's oldest mark and must pulse as vanishing!
  assert.equal(await xo.locator('#gameBoard [data-move="0"]').evaluate(el => el.classList.contains('vanishing')), true);
  await xo.locator('#gameBoard [data-move="2"]').click();
  await moves(xo, 7);
  assert.equal(await xo.locator('#gameBoard .one').count(), 3, 'P1 still has at most 3 marks on board');
  assert.equal(await xo.locator('#gameBoard [data-move="0"]').isEnabled(), true, 'vanished cell becomes playable again');

  // 2. Power-Disc Connect 4 in browser
  const c4 = await openBoard(t, { game: 'connect-four' });
  assert.equal(await c4.locator('#boardApp').getAttribute('data-variant'), 'classic');
  await c4.locator('[data-variant="twist"]').click();
  await c4.locator('#localButton').click();
  assert.equal(await c4.locator('#powerBar').isVisible(), true);
  // Fill column 0 with 6 alternating discs so P2 sits on top at index 0.
  for (let i = 0; i < 6; i++) {
    await c4.locator('#gameBoard [data-move="0"]').click();
    await moves(c4, i + 1);
  }
  assert.equal(await c4.locator('#gameBoard [data-move="0"]').isEnabled(), false, 'full column locked for normal disc');
  // Toggle Anvil via keyboard shortcut Q — column 0 becomes playable to crush top enemy disc!
  await c4.keyboard.press('KeyQ');
  assert.equal(await c4.locator('#powerAnvil').getAttribute('aria-pressed'), 'true');
  assert.equal(await c4.locator('#gameBoard [data-move="0"]').isEnabled(), true, 'Anvil unlocks enemy-topped full column');
  await c4.locator('#gameBoard [data-move="0"]').click();
  await moves(c4, 7);
  assert.equal(await c4.locator('#anvilCount').textContent(), '1', 'now displays P2 remaining anvil count');
  assert.equal(await c4.locator('#gameBoard [data-cell="0"]').evaluate(el => el.classList.contains('one')), true, 'Anvil replaced top disc with P1');
});


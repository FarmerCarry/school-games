import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChromium } from '../browser.mjs';
import { startTestServer } from '../test-server.mjs';
import { installGolfHarness } from '../golf-harness.mjs';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const root = process.env.SG_ROOT ? path.resolve(repo, process.env.SG_ROOT) : repo;
const sharedRoot = process.env.SG_SHARED_ROOT ? path.resolve(repo, process.env.SG_SHARED_ROOT) : root;
const SAVE_KEY = 'sg:skybound-golf:save_v4';
let browser, server, origin;

before(async () => {
  server = await startTestServer(root, {
    pages: {
      '/golf-parent': `<!doctype html><html><body>
        <button id="before">Before game</button>
        <iframe name="golf" title="Golf" src="/games/skybound-golf/classic.html" style="display:block;width:1280px;height:720px"></iframe>
        <button id="after">After game</button>
        <script>addEventListener('message', e => {
          const frame = document.querySelector('iframe');
          if (e.source === frame.contentWindow && e.data === 'sg:focus-portal') document.getElementById('before').focus();
        });</script></body></html>`
    },
    mounts: { '/shared/': path.join(sharedRoot, 'shared') }
  });
  origin = server.origin;
  browser = await launchChromium();
});

after(async () => {
  await browser?.close();
  await server?.close();
});

async function game(t) {
  const context = await browser.newContext({ viewport: { width: 1360, height: 920 }, serviceWorkers: 'block' });
  const page = await context.newPage(), errors = [];
  page.on('pageerror', error => errors.push(error.message));
  t.after(async () => { await context.close(); assert.deepEqual(errors, [], 'no browser errors'); });
  await page.addInitScript(installGolfHarness, { manual: false });
  await page.goto(`${origin}/golf-parent`);
  const frame = page.frame({ name: 'golf' });
  await frame.waitForFunction(() => window.__game && window.golfTick);
  return { page, frame };
}

async function manualGame(t, save = null) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' });
  await context.addInitScript(installGolfHarness, { manual: true });
  if (save) await context.addInitScript(([k, s]) => localStorage.setItem(k, s), [SAVE_KEY, JSON.stringify(save)]);
  const page = await context.newPage(), errors = [];
  page.on('pageerror', error => errors.push(error.message));
  t.after(async () => { await context.close(); assert.deepEqual(errors, [], 'no browser errors'); });
  await page.goto(`${origin}/games/skybound-golf/classic.html`);
  await page.waitForFunction(() => window.__game && window.golfTick);
  assert.equal(await page.evaluate(() => __game.phase), 'aim', 'boots directly onto live Hole 1 aiming with zero title/intro lockout');
  assert.equal(await page.evaluate(() => __game.holeIndex), 0);
  assert.equal(await page.locator('#shot-bar').isVisible(), true);
  return page;
}

const phase = target => target.evaluate(() => __game.phase);
const ballPos = target => target.evaluate(() => ({ x: __game.ball.x, y: __game.ball.y, z: __game.ball.z, vx: __game.ball.vx }));

async function startRolling(page, frame) {
  assert.equal(await phase(frame), 'aim', 'ready to swing on frame 1');
  await frame.locator('#game').focus();
  await page.keyboard.down('Space');
  await page.waitForTimeout(260);
  await page.keyboard.up('Space');
  await frame.waitForFunction(() => __game.phase === 'rolling' && __game.ball && __game.ball.x > 0.1);
}

async function activate(page, frame, selector, key) {
  await frame.locator(selector).focus();
  await page.keyboard.press(key);
}

test('Golf lifecycle pauses are idempotent and never steal focus back from the parent', async t => {
  const { page, frame } = await game(t);
  await startRolling(page, frame);
  await page.locator('#after').click();
  assert.equal(await frame.locator('#pause-content').isVisible(), true);
  assert.equal(await page.evaluate(() => document.activeElement.id), 'after');
  const frozen = await ballPos(frame);
  await page.waitForTimeout(240);
  assert.deepEqual(await ballPos(frame), frozen, 'ball freezes after iframe blur');

  await frame.locator('#resume').focus();
  await page.locator('#before').click();
  assert.equal(await frame.locator('#pause-content').isVisible(), true);
  assert.equal(await page.evaluate(() => document.activeElement.id), 'before');
  await frame.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    document.dispatchEvent(new Event('visibilitychange'));
    delete document.hidden;
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.waitForTimeout(240);
  assert.deepEqual(await ballPos(frame), frozen, 'visibility events never resume automatically');
  await frame.locator('#resume').click();
  await frame.waitForFunction(x => __game.ball && (__game.ball.x !== x || __game.phase !== 'rolling'), frozen.x);
});

test('Golf manually paused rolling ball remains paused when focus leaves and returns, and P resumes', async t => {
  const { page, frame } = await game(t);
  await startRolling(page, frame);
  await frame.locator('#game').focus();
  await page.keyboard.press('KeyP');
  const frozen = await ballPos(frame);
  await page.locator('#after').click();
  await frame.locator('#resume').focus();
  await page.waitForTimeout(240);
  assert.deepEqual(await ballPos(frame), frozen);
  assert.equal(await frame.locator('#pause-content').isVisible(), true);
  await page.keyboard.press('KeyP');
  assert.equal(await frame.locator('#modal').isVisible(), false, 'P resumes even with Resume focused');
  await frame.waitForFunction(x => __game.ball && (__game.ball.x !== x || __game.phase !== 'rolling'), frozen.x);
});

test('Golf Shift+Tab leaves iframe back to portal and pauses cleanly', async t => {
  const { page, frame } = await game(t);
  await startRolling(page, frame);
  await frame.locator('#game').focus();
  await page.keyboard.press('Shift+Tab');
  await page.waitForFunction(() => document.activeElement.id === 'before');
  assert.equal(await frame.locator('#pause-content').isVisible(), true);
  assert.equal(await phase(frame), 'rolling');
});

test('Golf ignores browser modifier chords and IME composition in every phase', async t => {
  const page = await manualGame(t);
  await page.locator('#game').focus();
  const keys = ['Control+Space', 'Alt+Space', 'Meta+Space'];
  for (const key of keys) {
    await page.keyboard.press(key);
    assert.equal(await phase(page), 'aim', `${key} must not charge or shoot`);
    assert.equal(await page.evaluate(() => __game.power), 0);
  }
  await page.evaluate(() => document.getElementById('game').dispatchEvent(new KeyboardEvent('keydown', {
    code: 'Space', key: ' ', bubbles: true, cancelable: true, isComposing: true
  })));
  assert.equal(await phase(page), 'aim');
  assert.equal(await page.evaluate(() => __game.power), 0, 'IME composition never charges shot');

  // Holes 2-9 have a skippable intro: modifier chords never skip it, Space does
  await page.evaluate(() => { __game.selectHole(1); advanceGolfFrames(2); });
  assert.equal(await phase(page), 'intro');
  for (const key of keys) {
    await page.keyboard.press(key);
    assert.equal(await phase(page), 'intro', `${key} must not skip intro`);
  }
  await page.keyboard.press('Space');
  assert.equal(await phase(page), 'aim');
});

test('Golf supports both forward drag toward flag and slingshot pull, deadzone/right-click/Esc cancel, and V/R', async t => {
  const page = await manualGame(t);

  // Deadzone (<14px) cancels cleanly
  await page.mouse.move(640, 360);
  await page.mouse.down();
  await page.mouse.move(645, 366, { steps: 3 });
  await page.mouse.up();
  await page.evaluate(() => advanceGolfFrames(2));
  assert.equal(await phase(page), 'aim');
  assert.equal(await page.evaluate(() => __game.strokes), 0, 'deadzone release never shoots');

  // Pull back then return inside deadzone cancels cleanly
  await page.mouse.move(640, 360);
  await page.mouse.down();
  await page.mouse.move(640, 460, { steps: 4 });
  assert.ok(await page.evaluate(() => __game.power > 0.4), 'dragging back charges power');
  await page.mouse.move(642, 364, { steps: 4 });
  await page.mouse.up();
  assert.equal(await phase(page), 'aim');
  assert.equal(await page.evaluate(() => __game.strokes), 0, 'returning to deadzone cancels cleanly');

  // Right-click during active drag cancels without firing
  await page.mouse.move(640, 360);
  await page.mouse.down();
  await page.mouse.move(640, 460, { steps: 4 });
  await page.mouse.down({ button: 'right' });
  await page.mouse.up({ button: 'right' });
  await page.mouse.up();
  assert.equal(await phase(page), 'aim');
  assert.equal(await page.evaluate(() => __game.strokes), 0, 'right-click cancels drag cleanly');

  // Esc during active drag cancels without opening pause modal
  await page.mouse.move(640, 360);
  await page.mouse.down();
  await page.mouse.move(640, 465, { steps: 4 });
  await page.keyboard.press('Escape');
  await page.mouse.up();
  assert.equal(await phase(page), 'aim');
  assert.equal(await page.evaluate(() => __game.strokes), 0, 'Esc cancels drag cleanly');
  assert.equal(await page.locator('#modal').isVisible(), false, 'Esc canceling drag does not open pause');

  // V toggles bird-eye overview
  assert.equal(await page.evaluate(() => __game.overview), false);
  await page.keyboard.press('KeyV');
  assert.equal(await page.evaluate(() => __game.overview), true, 'V toggles overview on');
  await page.keyboard.press('KeyV');
  assert.equal(await page.evaluate(() => __game.overview), false, 'V toggles overview off');

  // Intuitive forward drag UP-and-right toward flag aims forward-right (never flips 180° backward!)
  await page.mouse.move(640, 420);
  await page.mouse.down();
  await page.mouse.move(680, 300, { steps: 6 });
  const fwdSnap = await page.evaluate(() => ({ power: __game.power, yaw: __game.aimYaw, mode: __game.dragMode }));
  assert.equal(fwdSnap.mode, 'forward', 'dragging up locks forward-aim mode');
  assert.ok(fwdSnap.power > 0.6, 'forward drag builds power');
  assert.ok(fwdSnap.yaw > 0.15 && fwdSnap.yaw < 0.8, `dragging up-right aims forward-right (${fwdSnap.yaw})`);
  await page.mouse.up();
  await page.evaluate(() => advanceGolfFrames(10));
  assert.equal(await phase(page), 'rolling');
  assert.equal(await page.evaluate(() => __game.strokes), 1);
  assert.ok(await page.evaluate(() => __game.ball.x > 0.5), 'forward drag launches ball toward the flag');

  // R retries hole immediately into aim (zero intro lockout)
  await page.keyboard.press('KeyR');
  await page.evaluate(() => advanceGolfFrames(2));
  assert.equal(await phase(page), 'aim');
  assert.equal(await page.evaluate(() => __game.strokes), 0, 'R resets strokes to 0');

  // Classic slingshot pull back-and-left also aims forward-right and shoots on release
  await page.mouse.move(640, 360);
  await page.mouse.down();
  await page.mouse.move(600, 480, { steps: 6 });
  const dragSnap = await page.evaluate(() => ({ power: __game.power, yaw: __game.aimYaw, mode: __game.dragMode }));
  assert.equal(dragSnap.mode, 'pull', 'pulling down locks slingshot mode');
  assert.ok(dragSnap.power > 0.6, 'slingshot drag builds power');
  assert.ok(dragSnap.yaw > 0.15, 'pulling down-left aims right');
  await page.mouse.up();
  await page.evaluate(() => advanceGolfFrames(10));
  assert.equal(await phase(page), 'rolling');
  assert.equal(await page.evaluate(() => __game.strokes), 1);
  assert.ok(await page.evaluate(() => __game.ball.x > 0.5), 'slingshot shot launches ball forward');
});

test('Golf keyboard aiming, Shift precision, Space/Enter & 1-button Swing bar, Esc cancel, and Q/E orbit work', async t => {
  const page = await manualGame(t);
  await page.locator('#game').focus();

  const yaw0 = await page.evaluate(() => __game.aimYaw);
  await page.keyboard.down('ArrowRight');
  await page.evaluate(() => advanceGolfFrames(18));
  await page.keyboard.up('ArrowRight');
  const yawNormal = await page.evaluate(() => __game.aimYaw);
  const deltaNormal = yawNormal - yaw0;
  assert.ok(deltaNormal > 0.3, 'ArrowRight rotates aim clockwise');

  await page.keyboard.down('ShiftLeft');
  await page.keyboard.down('ArrowRight');
  await page.evaluate(() => advanceGolfFrames(18));
  await page.keyboard.up('ArrowRight');
  await page.keyboard.up('ShiftLeft');
  const deltaShift = (await page.evaluate(() => __game.aimYaw)) - yawNormal;
  assert.ok(deltaShift > 0.05 && deltaShift < deltaNormal * 0.5, 'Shift enables slower precision aim');

  // A rotates left
  const beforeA = await page.evaluate(() => __game.aimYaw);
  await page.keyboard.down('KeyA');
  await page.evaluate(() => advanceGolfFrames(12));
  await page.keyboard.up('KeyA');
  assert.ok((await page.evaluate(() => __game.aimYaw)) < beforeA - 0.1, 'A rotates aim counter-clockwise');

  // Q/E orbit camera without altering aim or firing
  const yawBeforeOrbit = await page.evaluate(() => __game.aimYaw);
  await page.keyboard.down('KeyQ');
  await page.evaluate(() => advanceGolfFrames(10));
  await page.keyboard.up('KeyQ');
  await page.keyboard.down('KeyE');
  await page.evaluate(() => advanceGolfFrames(10));
  await page.keyboard.up('KeyE');
  assert.equal(await page.evaluate(() => __game.aimYaw), yawBeforeOrbit, 'Q/E orbit does not disturb aim');

  // Hold Space, then Esc cancels charge cleanly without firing or pausing
  await page.keyboard.down('Space');
  await page.evaluate(() => advanceGolfFrames(20));
  assert.ok(await page.evaluate(() => __game.power > 0.2), 'holding Space charges power');
  await page.keyboard.press('Escape');
  await page.keyboard.up('Space');
  await page.evaluate(() => advanceGolfFrames(4));
  assert.equal(await phase(page), 'aim');
  assert.equal(await page.evaluate(() => __game.strokes), 0, 'Esc cancels keyboard charge without firing');
  assert.equal(await page.locator('#modal').isVisible(), false, 'Esc canceling charge does not pause');

  // 1-button Swing button: tap once starts oscillating power bar, tap again launches cleanly
  await page.evaluate(() => __game.setAim(0));
  const box = await page.locator('#swing-btn').boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await page.evaluate(() => advanceGolfFrames(24));
  assert.ok(await page.evaluate(() => __game.power > 0.35), 'tapping Swing button sweeps power meter');
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await page.evaluate(() => advanceGolfFrames(8));
  assert.equal(await phase(page), 'rolling');
  assert.equal(await page.evaluate(() => __game.strokes), 1, 'second tap on Swing button fires shot');

  // Reset and verify Hold Enter and release fires shot
  await page.keyboard.press('KeyR');
  await page.evaluate(() => { advanceGolfFrames(2); __game.setAim(0); });
  await page.keyboard.down('Enter');
  await page.evaluate(() => advanceGolfFrames(28));
  assert.ok(await page.evaluate(() => __game.power > 0.35), 'holding Enter charges power');
  await page.keyboard.up('Enter');
  await page.evaluate(() => advanceGolfFrames(8));
  assert.equal(await phase(page), 'rolling');
  assert.equal(await page.evaluate(() => __game.strokes), 1);
});

test('Golf native Space activates HUD Holes/Skins/Pause once and preserves Result shortcuts', async t => {
  const { page, frame } = await game(t);
  assert.equal(await phase(frame), 'aim', 'starts in live Hole 1 aiming with HUD Holes/Skins visible');

  await activate(page, frame, '#open-holes', 'Space');
  assert.equal(await frame.locator('#holes-content').isVisible(), true);
  assert.equal(await frame.locator('#holes-grid [data-hole]').count(), 9, 'all 9 holes shown in picker');
  await page.keyboard.press('Escape');
  assert.equal(await frame.locator('#modal').isVisible(), false);

  await activate(page, frame, '#open-skins', 'Space');
  assert.equal(await frame.locator('#skins-content').isVisible(), true);
  await page.keyboard.press('Escape');
  assert.equal(await frame.locator('#modal').isVisible(), false);

  await activate(page, frame, '#pause', 'Space');
  assert.equal(await frame.locator('#pause-content').isVisible(), true);
  await page.keyboard.press('Escape');
  assert.equal(await frame.locator('#modal').isVisible(), false);

  // Sink Hole 1 deterministically and verify R retries from result screen
  await frame.evaluate(() => __game.shoot(0, 0.76));
  await frame.waitForFunction(() => !document.getElementById('result-content').hidden, null, { timeout: 25000 });
  assert.equal(await frame.locator('#result-content').isVisible(), true);

  await page.keyboard.press('KeyR');
  await frame.waitForFunction(() => __game.phase === 'aim' && __game.strokes === 0 && document.getElementById('modal').hidden);
});

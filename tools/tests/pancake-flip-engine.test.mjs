// Pancake Flip (فطائر السماء) — Auto-Catch Sky Pancake Stacker pure Node engine & contract tests.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const gameDir = path.join(repo, 'games/pancake-flip');
const enginePath = path.join(gameDir, 'engine.js');
const PF = require(enginePath);

test('engine.js is pure: zero DOM, zero Kit, zero Math.random, zero localStorage, zero fetch', () => {
  const src = fs.readFileSync(enginePath, 'utf8');
  assert.doesNotMatch(src, /\bMath\.random\s*\(/);
  assert.doesNotMatch(src, /\bKit\s*\./);
  assert.doesNotMatch(src, /\bdocument\s*\./);
  assert.doesNotMatch(src, /\blocalStorage\b/);
  assert.doesNotMatch(src, /\bfetch\s*\(/);
});

test('has 10 snappy 25-30s stages with 10-pancake goal and 6 Arabic unlockable pans', () => {
  assert.equal(PF.ORDERS.length, 10);
  assert.equal(PF.TARGET_STACK, 10);
  for (const ord of PF.ORDERS) {
    assert.equal(ord.targetStack, 10, `order ${ord.id} targets 10-pancake stack`);
    assert.ok(ord.dur >= 25 && ord.dur <= 30, `order ${ord.id} duration ${ord.dur}s in 25-30s range`);
  }
  assert.equal(PF.PANS.length, 6);
  assert.equal(PF.PANS[0].cost, 0);
  assert.deepEqual(PF.PANS.map(p => p.name), [
    'المقلاة الكلاسيكية', 'مقلاة النجوم', 'مقلاة الفراولة',
    'مقلاة التنين', 'مقلاة قوس قزح', 'المقلاة الذهبية'
  ]);
});

test('determinism: identical seed, dda, and move/flip inputs produce identical states', () => {
  const runOnce = () => {
    const w = PF.create({ mode: 'order', order: 2, dda: 0.35, seed: 8888 });
    for (let f = 0; f < 220; f++) {
      PF.step(w, 1 / 60, { moveDir: f < 40 ? 1 : f < 90 ? -1 : 0, flip: f === 15 || f === 120 });
    }
    return PF.publicState(w, 'play');
  };
  assert.deepEqual(runOnce(), runOnce());
});

test('zero-title waitStart stays ready until first move or flip; Mouse X & Arrows move Bear plate', () => {
  const w = PF.create({ mode: 'order', order: 1, seed: 102, waitStart: true });
  assert.equal(w.phase, 'ready');
  assert.equal(w.waiting, true);
  assert.equal(w.time, 0);
  assert.equal(w.actions, 0);
  assert.equal(w.falling.length, 1, 'starter pancake hovers on frame 1');

  for (let i = 0; i < 40; i++) PF.step(w, 1 / 60, {});
  assert.equal(w.waiting, true);
  assert.equal(w.time, 0);
  assert.equal(w.actions, 0);

  // Moving right wakes the round and slides Bear Chef smoothly
  const x0 = w.bear.x;
  const evs = PF.step(w, 1 / 60, { moveDir: 1 });
  assert.ok(evs.some(e => e.type === 'roundStart'), 'first move starts round');
  assert.equal(w.waiting, false);
  assert.ok(w.bear.x > x0, 'Bear moves right');
  assert.equal(w.actions, 1);

  // Mouse X steering tracks smoothly to targetX
  const wMouse = PF.create({ mode: 'order', order: 1, seed: 103, waitStart: true });
  for (let i = 0; i < 20; i++) PF.step(wMouse, 1 / 60, { targetX: 900, mouseMoved: i === 0 });
  assert.equal(wMouse.waiting, false);
  assert.ok(wMouse.bear.x > 800, `Bear tracked Mouse X (${wMouse.bear.x})`);
});

test('forgiving sticky-syrup landing catches pancakes cleanly and completes 10-pancake stage', () => {
  const w = PF.create({ mode: 'order', order: 1, dda: 0.0, seed: 505, waitStart: false });
  w.falling = [];
  for (let n = 1; n <= 10; n++) {
    const topY = PF.stackTopY(w);
    // Test forgiving sticky-syrup off-center landing on pancake #1!
    const xOff = n === 1 ? (w.plateHalfW * 0.72) : 0;
    w.falling.push({
      id: 100 + n, kind: n === 3 ? 'maple' : 'classic',
      x: w.bear.x + xOff, y: topY - 4, vx: 0, vy: 260, r: 46,
      rot: 0, vrot: 0, squashX: 1, squashY: 1, flipped: false,
      golden: n === 3, fromStack: false, ringHit: {}, trail: []
    });
    const evs = PF.step(w, 1 / 60, {});
    const catchEv = evs.find(e => e.type === 'catch');
    assert.ok(catchEv, `pancake ${n} caught onto stack`);
    if (n === 1) assert.equal(catchEv.sticky, true, 'off-center catch triggers forgiving sticky-syrup landing');
    assert.equal(w.stacked, n);
    if (n === 10) {
      assert.ok(evs.some(e => e.type === 'towerComplete'), '10th pancake completes tower');
      assert.equal(w.phase, 'celebrate');
    }
  }
  // Finish celebration beat -> win!
  let ended = null;
  for (let f = 0; f < 60; f++) {
    const evs = PF.step(w, 1 / 60, {});
    const e = evs.find(ev => ev.type === 'roundEnd');
    if (e) { ended = e.result; break; }
  }
  assert.ok(ended && ended.won === true && ended.stacked === 10);
  assert.ok(ended.stars >= 1 && ended.stars <= 3);
  assert.ok(ended.coins >= w.orderReward);
});

test('Tap-to-Flip bounces top of stack skyward for Golden Maple-Syrup multipliers and Chef Fever', () => {
  const w = PF.create({ mode: 'order', order: 1, seed: 303, waitStart: false });
  w.falling = [];
  w.stack.push({ kind: 'classic', golden: false, offsetX: 0, squashX: 1, squashY: 1 });
  w.stacked = 1;

  // Tap-to-Flip launches stack top skyward and raises syrupMult!
  const ev1 = PF.step(w, 1 / 60, { flip: true });
  assert.ok(ev1.some(e => e.type === 'flip' && e.mode === 'stackBounce'));
  assert.equal(w.syrupMult, 2);
  assert.equal(w.falling.length, 1);
  assert.ok(w.falling[0].vy < -500 && w.falling[0].golden === true);

  // Passing through a floating Maple Syrup sky ring boosts syrupMult to x3 and ignites Chef Fever!
  const ring = w.skyRings[0];
  w.falling[0].x = ring.x;
  w.falling[0].y = ring.y;
  const ev2 = PF.step(w, 1 / 60, {});
  assert.ok(ev2.some(e => e.type === 'ring'), 'ring bonus triggered');
  assert.equal(w.syrupMult, 3);
  assert.ok(ev2.some(e => e.type === 'fever'), 'x3 syrup triggers Chef Fever');
  assert.ok(w.feverT > 5);
});

test('missed pancake pops Safety Toaster without wiping hard-earned pancake stack', () => {
  const w = PF.create({ mode: 'order', order: 1, seed: 707, waitStart: false });
  w.stack.push({ kind: 'classic', golden: false, offsetX: 0, squashX: 1, squashY: 1 });
  w.stack.push({ kind: 'classic', golden: false, offsetX: 0, squashX: 1, squashY: 1 });
  w.stacked = 2;
  w.falling = [{
    id: 99, kind: 'classic', x: 1050, y: PF.COUNTER_Y + 32, vx: 0, vy: 280, r: 46,
    rot: 0, vrot: 0, squashX: 1, squashY: 1, flipped: false, golden: false, fromStack: false, ringHit: {}, trail: []
  }];
  const evs = PF.step(w, 1 / 60, {});
  assert.ok(evs.some(e => e.type === 'miss'));
  assert.ok(w.toaster.popT > 0);
  assert.equal(w.stacked, 2, 'stack is preserved on miss');
  assert.equal(w.over, false);
});

test('DDA tunes plate width, catch width, and drop cadence', () => {
  const easy = PF.create({ mode: 'order', order: 4, dda: 0.0, seed: 808 });
  const hard = PF.create({ mode: 'order', order: 4, dda: 1.0, seed: 808 });
  assert.ok(easy.plateHalfW > hard.plateHalfW, 'easy has wider bear plate');
  assert.ok(easy.catchHalfW > hard.catchHalfW, 'easy has wider sticky catch zone');
  assert.ok(easy.dropCadence > hard.dropCadence, 'easy has calmer drop cadence');
  assert.ok(easy.fallSpeed < hard.fallSpeed, 'easy falls gentler');
});

test('save loader migrates v1 saves cleanly and supports Pan Shop + Order progression', () => {
  const s = PF.loadSave({ v: 1, coins: 120, unlockedOrder: 3, currentOrder: 2, pans: [0, 1], pan: 1 });
  assert.equal(s.v, PF.SAVE_VERSION);
  assert.equal(s.coins, 120);
  assert.equal(s.unlockedOrder, 3);
  assert.equal(s.pan, 1);

  assert.equal(PF.buyItem(s, 2), 'buy'); // Strawberry pan costs 90
  assert.equal(s.coins, 30);
  assert.equal(s.pan, 2);
  assert.equal(PF.buyItem(s, 5), 'poor');
  assert.equal(PF.buyItem(s, 0), 'equip');
  assert.equal(PF.buyItem(s, 99), 'invalid');

  PF.applyResult(s, { mode: 'order', order: 3, won: true, stars: 3, score: 2600, coins: 65, stacked: 10 });
  assert.equal(s.unlockedOrder, 4);
  assert.equal(s.stars[2], 3);
  assert.equal(s.coins, 95);
});

test('static files obey platform contracts: RTL, classic scripts, zero blur, clean thumb.svg', () => {
  const html = fs.readFileSync(path.join(gameDir, 'classic.html'), 'utf8');
  assert.match(html, /<html\s+lang="ar"\s+dir="rtl">/);
  assert.doesNotMatch(html, /type="module"|fetch\s*\(/);
  for (const id of [
    'game', 'hud', 'btnLevels', 'btnEndless', 'btnShop', 'btnPause',
    'scrLevels', 'scrPause', 'btnResume', 'btnRestart',
    'scrResult', 'btnAgain', 'btnResShop', 'scrShop', 'btnShopBack'
  ]) {
    assert.ok(html.includes(`id="${id}"`), `classic.html contains #${id}`);
  }

  const css = fs.readFileSync(path.join(gameDir, 'style.css'), 'utf8');
  assert.doesNotMatch(css, /backdrop-filter/i);
  assert.match(css, /prefers-reduced-motion:\s*no-preference/);

  const art = fs.readFileSync(path.join(gameDir, 'art.js'), 'utf8');
  assert.match(art, /alpha:\s*false/);
  assert.match(art, /#1c2250/);
  assert.match(art, /ctx\.direction\s*=\s*'rtl'/);
  assert.doesNotMatch(art, /getImageData|toDataURL/);

  const svgBytes = fs.readFileSync(path.join(gameDir, 'thumb.svg'));
  assert.ok(svgBytes.length < 12000);
  const svg = new TextDecoder('utf-8', { fatal: true }).decode(svgBytes);
  assert.match(svg, /viewBox="0 0 400 400"/);
  assert.doesNotMatch(svg, /<text\b|<filter\b|<feGaussianBlur\b|<feDropShadow\b/i);
});

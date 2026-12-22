// Critter Mart (سوق الحيوانات) — Pure Node engine & contract tests for 30-Second Critter Diner Rush.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const gameDir = path.join(repo, 'games/critter-mart');
const dataPath = path.join(gameDir, 'data.js');
const enginePath = path.join(gameDir, 'engine.js');
const D = require(dataPath);
const E = require(enginePath);

test('data.js and engine.js are pure: zero DOM, zero Kit, zero Math.random, zero storage/network', () => {
  for (const p of [dataPath, enginePath]) {
    const src = fs.readFileSync(p, 'utf8');
    assert.doesNotMatch(src, /\bMath\.random\s*\(/);
    assert.doesNotMatch(src, /\bKit\s*\./);
    assert.doesNotMatch(src, /\bdocument\s*\./);
    assert.doesNotMatch(src, /\blocalStorage\b/);
    assert.doesNotMatch(src, /\bfetch\s*\(/);
  }
});

test('static asset & contract checks: RTL HTML, zero-blur CSS, 60fps art.js, clean thumb.svg', () => {
  const html = fs.readFileSync(path.join(gameDir, 'classic.html'), 'utf8');
  assert.match(html, /<html\s+lang="ar"\s+dir="rtl">/);
  assert.doesNotMatch(html, /type\s*=\s*["']module["']/i);
  for (const id of ['game', 'hud', 'playBtn', 'pauseBtn', 'pause', 'resumeBtn', 'restartBtn', 'confirm', 'yesBtn', 'noBtn', 'welcome', 'collectBtn', 'result', 'shop']) {
    assert.ok(html.includes(`id="${id}"`), `classic.html contains #${id}`);
  }
  const css = fs.readFileSync(path.join(gameDir, 'style.css'), 'utf8');
  assert.doesNotMatch(css, /backdrop-filter\s*:/i);

  const art = fs.readFileSync(path.join(gameDir, 'art.js'), 'utf8');
  assert.match(art, /getContext\s*\(\s*'2d'\s*,\s*\{\s*alpha:\s*false\s*\}\s*\)/);
  assert.match(art, /fillRect\s*\(\s*0\s*,\s*0\s*,\s*CM\.W\s*,\s*CM\.H\s*\)/);
  assert.doesNotMatch(art, /\b(?:getImageData|toDataURL)\s*\(/);

  const thumb = fs.readFileSync(path.join(gameDir, 'thumb.svg'), 'utf8');
  assert.ok(Buffer.byteLength(thumb, 'utf8') < 12 * 1024);
});

test('5 clear snacks and progressive 30-second stages (3 -> 4 -> 5 snacks, 3 -> 4 seats)', () => {
  assert.deepEqual(D.SNACKS.map(s => s.id), ['apple', 'milk', 'cupcake', 'pizza', 'strawberry']);
  assert.equal(D.stageSpec(1).time, 30);
  assert.equal(D.stageSpec(1).snacks, 3);
  assert.equal(D.stageSpec(1).seats, 3);
  assert.equal(D.stageSpec(2).snacks, 4);
  assert.equal(D.stageSpec(3).snacks, 5);
  assert.equal(D.stageSpec(3).seats, 4);
});

test('determinism & zero-title waitingStart keep clock frozen until first serve or cursor move', () => {
  const run = () => {
    const w = E.create({ stage: 1, seed: 4242, dda: 0.3, waitStart: true });
    for (let i = 0; i < 60; i++) E.step(w, 1 / 60);
    assert.equal(w.time, 0);
    assert.equal(w.actions, 0);
    E.serveSnack(w, 0, null, []);
    for (let i = 0; i < 120; i++) E.step(w, 1 / 60);
    return E.publicState(w, 'play', E.defaultSave());
  };
  assert.deepEqual(run(), run());
});

test('serving matching snacks ignites Combo Fever x3, refills patience, and gentle misses never deduct coins', () => {
  const w = E.create({ stage: 1, seed: 99, dda: 0.25, waitStart: true });
  assert.equal(w.seats[0].guest.snackIdx, 0, 'first seated critter requests apple on frame 1');
  assert.equal(w.seats[1].guest.snackIdx, 1, 'second seated critter requests milk on frame 1');

  const evs = [];
  const r1 = E.serveSnack(w, 0, null, evs);
  assert.equal(r1.ok, true);
  assert.equal(w.waitingStart, false, 'serving first critter launches Stage 1');
  assert.ok(evs.some(e => e.type === 'roundStart'));
  assert.ok(evs.some(e => e.type === 'serve'));

  // Wrong tray never deducts coins
  const coinsBefore = w.coinsEarned;
  const wrong = E.serveSnack(w, 2, null, []);
  assert.equal(wrong.ok, false);
  assert.equal(w.coinsEarned, coinsBefore, 'gentle wrong tap never subtracts coins');
  assert.equal(w.streak, 0);

  // Serve 5 consecutive matching orders to trigger Combo Fever x3!
  let feverHit = false;
  for (let n = 0; n < 8 && !feverHit; n++) {
    for (let f = 0; f < 45; f++) E.step(w, 1 / 60);
    const waiting = w.seats.find(s => s.guest && (s.guest.state === 'wait' || s.guest.state === 'enter'));
    if (waiting) {
      const res = E.serveSnack(w, waiting.guest.snackIdx, waiting.idx, []);
      if (res.feverStarted) feverHit = true;
    }
  }
  assert.equal(feverHit, true, 'serving streak ignites Combo Fever');
  assert.ok(w.feverT > 0);
});

test('DDA tunes critter patience and stage completion awards stars & unlocks next stage', () => {
  const easy = E.create({ stage: 1, seed: 7, dda: 0.05, waitStart: false });
  const hard = E.create({ stage: 1, seed: 7, dda: 0.95, waitStart: false });
  assert.ok(easy.seats[0].guest.maxPatience > hard.seats[0].guest.maxPatience, 'low DDA gives longer critter patience');

  const w = E.create({ stage: 1, seed: 7, dda: 0.25, waitStart: false, stageTime: 0.05 });
  w.served = 9; // >= 1.45x of goal 6 -> 3 stars!
  w.score = 1200;
  const evs = E.step(w, 0.05);
  assert.equal(w.over, true);
  assert.equal(w.won, true);
  assert.equal(w.stars, 3);
  assert.ok(evs.some(e => e.type === 'stageEnd'));

  const save = E.defaultSave();
  const meta = E.loadMeta(null);
  E.applyResult(save, meta, w.result);
  assert.equal(save.stage, 2);
  assert.equal(meta.maxLvl, 2);
  assert.ok(save.coins > 0);
});

test('upgrades, visual decorations, and offline earnings formula work cleanly', () => {
  const save = E.loadSave({ v: 1, coins: 500, rate: 10, last: 1000 });
  assert.equal(E.offlineEarnings(save, 1000 + 3600 * 1000), 4320);

  assert.equal(E.buyUpgrade(save, 'patience'), 'buy');
  assert.equal(save.up.patience, 1);
  assert.equal(E.buyUpgrade(save, 'helper'), 'buy');
  assert.equal(save.up.helper, 1);
  assert.equal(E.offlineEarnings(save, 1000 + 3600 * 1000), 14400, 'helper boosts away rate to 0.40');

  assert.equal(E.buyDecor(save, 'plants'), 'buy');
  assert.equal(save.decor.plants, true);
  assert.equal(E.buyDecor(save, 'plants'), 'owned');
  assert.ok(E.decorBonus(save.decor) > 0);
});

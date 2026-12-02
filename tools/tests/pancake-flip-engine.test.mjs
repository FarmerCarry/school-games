// Pancake Flip (فطائر السماء) — Pure Node engine & static contract tests.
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

test('has 12 Diner Orders and 6 unlockable pans with exact Arabic names', () => {
  assert.equal(PF.ORDERS.length, 12);
  for (let i = 1; i < PF.ORDERS.length; i++) {
    assert.ok(PF.ORDERS[i].goalAlt > PF.ORDERS[i - 1].goalAlt, `order ${i + 1} climbs higher`);
  }
  assert.equal(PF.PANS.length, 6);
  assert.equal(PF.PANS[0].cost, 0);
  assert.deepEqual(
    PF.PANS.map(p => p.name),
    [
      'المقلاة الكلاسيكية',
      'مقلاة النجوم',
      'مقلاة الفراولة',
      'مقلاة التنين',
      'مقلاة قوس قزح',
      'المقلاة الذهبية'
    ]
  );
});

test('determinism: identical seed, dda, and 1-button inputs yield identical states', () => {
  const runOnce = () => {
    const w = PF.create({ mode: 'order', order: 3, dda: 0.4, seed: 8888 });
    for (let f = 0; f < 220; f++) {
      const held = (f >= 10 && f < 46) || (f >= 120 && f < 155);
      PF.step(w, 1 / 60, { held });
    }
    return PF.publicState(w, 'play');
  };
  assert.deepEqual(runOnce(), runOnce());
});

test('time and actions contract: demo keeps time=0 & actions=0; play increments actions only on real player press', () => {
  const demo = PF.create({ demo: true, seed: 101 });
  for (let i = 0; i < 120; i++) PF.step(demo, 1 / 60, {});
  assert.equal(demo.time, 0, 'demo time stays 0');
  assert.equal(demo.actions, 0, 'demo actions stays 0');
  assert.ok(demo.animTime > 1.5, 'demo animates visually');

  const w = PF.create({ mode: 'order', order: 1, seed: 102 });
  assert.equal(w.time, 0);
  assert.equal(w.score, 0);
  assert.equal(w.actions, 0);
  // Stepping with zero input advances time but NEVER actions
  for (let i = 0; i < 30; i++) PF.step(w, 1 / 60, {});
  assert.ok(w.time > 0.45);
  assert.equal(w.actions, 0, 'gravity/timers never increment actions');

  // Quick single-frame press+release increments actions and launches pancake
  PF.step(w, 1 / 60, { held: false, press: true, release: true });
  assert.equal(w.actions, 1);
  assert.equal(w.pancake.state, 'air');
  assert.ok(w.pancake.vy > 500);
});

test('hold to charge & release in sweet spot 3 times triggers Chef Fever with x2 score/coins', () => {
  const w = PF.create({ mode: 'order', order: 2, dda: 0.3, seed: 303 });
  const targetCharge = (w.sweetLo + w.sweetHi) * 0.5;
  let feverFired = false;

  for (let flip = 0; flip < 3; flip++) {
    // Reset pancake cleanly to ready on pan for deterministic consecutive sweet flips
    w.pancake.state = 'ready';
    w.pancake.alt = 0;
    w.pancake.vy = 0;
    // Press and hold until charge enters sweet spot
    PF.step(w, 1 / 60, { held: true, press: true });
    let guard = 0;
    while (w.pancake.charge < targetCharge && guard++ < 120) {
      PF.step(w, 1 / 60, { held: true });
    }
    assert.ok(w.pan.bend > 10, 'pan bends while charging');
    const evs = PF.step(w, 1 / 60, { held: false, release: true });
    const flipEv = evs.find(e => e.type === 'flip');
    assert.ok(flipEv && flipEv.sweet, `flip ${flip + 1} hit sweet spot`);
    if (evs.some(e => e.type === 'fever')) feverFired = true;
  }

  assert.equal(w.sweetStreak, 3);
  assert.equal(feverFired, true, '3 sweet-spot flips trigger Chef Fever');
  assert.ok(w.feverT >= PF.FEVER_DURATION - 0.1);
  const st = PF.publicState(w, 'play');
  assert.equal(st.fever, true);
});

test('sky pickups work cleanly: honey ring, strawberry booster, butter pad, and whipped-cream trampoline', () => {
  const w = PF.create({ mode: 'order', order: 4, seed: 404 });
  w.pancake.state = 'air';
  w.pancake.vy = 200;
  w.pancake.vrot = 8;

  // Honey ring
  const honey = w.items.find(it => it.kind === 'honey');
  assert.ok(honey);
  w.pancake.x = honey.x;
  w.pancake.alt = honey.alt;
  const s0 = w.score, c0 = w.coins;
  let evs = PF.step(w, 1 / 60, {});
  assert.ok(evs.some(e => e.type === 'honey'));
  assert.ok(w.score > s0 && w.coins > c0);

  // Strawberry booster
  const berry = w.items.find(it => it.kind === 'berry');
  assert.ok(berry);
  w.pancake.x = berry.x;
  w.pancake.alt = berry.alt;
  w.pancake.vy = 100;
  evs = PF.step(w, 1 / 60, {});
  assert.ok(evs.some(e => e.type === 'berry'));
  assert.ok(w.pancake.vy >= 800, 'strawberry gives upward sky boost');

  // Butter pad
  const butter = w.items.find(it => it.kind === 'butter');
  assert.ok(butter);
  w.pancake.x = butter.x;
  w.pancake.alt = butter.alt;
  w.pancake.vrot = 9;
  evs = PF.step(w, 1 / 60, {});
  assert.ok(evs.some(e => e.type === 'butter'));
  assert.equal(w.pancake.buttered, true);
  assert.ok(w.pancake.vrot > 12, 'butter speeds up spin');

  // Whipped-cream trampoline
  const cream = w.items.find(it => it.kind === 'cream');
  assert.ok(cream);
  w.pancake.x = cream.x;
  w.pancake.alt = cream.alt;
  w.pancake.vy = -300;
  evs = PF.step(w, 1 / 60, {});
  assert.ok(evs.some(e => e.type === 'cream'));
  assert.ok(w.pancake.vy >= 800, 'whipped-cream trampoline bounces skyward');
});

test('landing on Giant Bear Chef royal plate stacks pancakes and completes Diner Order', () => {
  const w = PF.create({ mode: 'order', order: 1, seed: 505 });
  assert.equal(w.targetStack, 2);

  // First pancake: short of spins triggers friendly bear nudge!
  w.pancake.state = 'air';
  w.pancake.x = w.bear.x;
  w.pancake.alt = w.goalAlt;
  w.pancake.vy = 20;
  w.pancake.airFlips = 0;
  let evs = PF.step(w, 1 / 60, {});
  assert.ok(evs.some(e => e.type === 'bearNudge'), 'bear nudges when spins short');
  assert.equal(w.stacked, 0);

  // Now meet required spins for pancake #1 and #2
  for (let n = 1; n <= 2; n++) {
    w.pancake.state = 'air';
    w.pancake.x = w.bear.x;
    w.pancake.alt = w.goalAlt;
    w.pancake.vy = 100;
    w.pancake.airFlips = w.reqSpins + 1;
    evs = PF.step(w, 1 / 60, {});
    assert.ok(evs.some(e => e.type === 'serve'), `pancake ${n} served on Bear plate`);
    assert.equal(w.stacked, n);
    // Advance through 0.75s celebration beat
    let ended = false;
    for (let f = 0; f < 55; f++) {
      const se = PF.step(w, 1 / 60, {});
      if (se.some(e => e.type === 'roundEnd')) ended = true;
    }
    if (n === 1) {
      assert.equal(w.over, false);
      assert.equal(w.pancake.state, 'ready');
    } else {
      assert.equal(ended, true);
      assert.equal(w.over, true);
      assert.equal(w.won, true);
      assert.ok(w.result.score > 400);
      assert.ok(w.result.coins >= w.orderReward);
    }
  }
});

test('Endless Sky-Stack raises Bear plate higher after each stacked pancake', () => {
  const w = PF.create({ mode: 'endless', seed: 606 });
  const startGoal = w.goalAlt;
  w.pancake.state = 'air';
  w.pancake.x = w.bear.x;
  w.pancake.alt = w.goalAlt;
  w.pancake.vy = 80;
  w.pancake.airFlips = w.reqSpins;
  PF.step(w, 1 / 60, {});
  assert.equal(w.stacked, 1);
  for (let f = 0; f < 55; f++) PF.step(w, 1 / 60, {});
  assert.equal(w.over, false, 'endless continues after stacking');
  assert.ok(w.goalAlt > startGoal, 'Bear plate floats higher');
  assert.equal(w.pancake.state, 'ready');
});

test('Safety Toaster rescues first 2 misses and 3rd miss ends round', () => {
  const w = PF.create({ mode: 'order', order: 2, seed: 707 });
  assert.equal(w.lives, 3);

  for (let miss = 1; miss <= 3; miss++) {
    w.pancake.state = 'air';
    w.pan.x = 250;
    w.pancake.x = 1000; // Far outside catch radius
    w.pancake.alt = 2;
    w.pancake.vy = -400;
    const evs = PF.step(w, 1 / 60, {});
    assert.ok(evs.some(e => e.type === 'miss'));
    assert.equal(w.lives, 3 - miss);
    if (miss < 3) {
      assert.equal(w.pancake.state, 'rescue', 'toaster launches rescue arc');
      assert.ok(w.toaster.popT > 0);
      for (let f = 0; f < 50; f++) PF.step(w, 1 / 60, {});
      assert.equal(w.pancake.state, 'ready', 'pancake lands back on pan after rescue');
      assert.equal(w.over, false);
    } else {
      assert.equal(w.over, true);
      assert.equal(w.won, false);
      assert.ok(evs.some(e => e.type === 'roundEnd'));
    }
  }
});

test('DDA scales sweet-spot width, catch magnet radius, and sky breeze', () => {
  const easy = PF.create({ mode: 'order', order: 6, dda: 0.0, seed: 808 });
  const hard = PF.create({ mode: 'order', order: 6, dda: 1.0, seed: 808 });
  assert.ok((easy.sweetHi - easy.sweetLo) > (hard.sweetHi - hard.sweetLo), 'beginner has wider sweet spot');
  assert.ok(easy.catchHalfW > hard.catchHalfW, 'beginner has wider catch magnet');
  assert.ok(easy.breeze < hard.breeze, 'beginner has gentler breeze');
});

test('save loader, Pan Shop buyItem, and applyResult handle progression and corruption cleanly', () => {
  const clean = PF.loadSave({ v: 99, coins: 9999 });
  assert.equal(clean.v, PF.SAVE_VERSION);
  assert.equal(clean.coins, 0);
  assert.equal(clean.unlockedOrder, 1);
  assert.deepEqual(clean.pans, [0]);

  // Apply an Order 1 win
  PF.applyResult(clean, { mode: 'order', order: 1, won: true, score: 850, coins: 65, stacked: 2 });
  assert.equal(clean.coins, 65);
  assert.equal(clean.unlockedOrder, 2);
  assert.equal(clean.currentOrder, 2);
  assert.equal(clean.bestScore, 850);

  // Buy Starlight Pan (cost 40)
  assert.equal(PF.buyItem(clean, 1), 'buy');
  assert.equal(clean.coins, 25);
  assert.equal(clean.pan, 1);
  assert.equal(PF.buyItem(clean, 5), 'poor'); // Golden pan costs 380
  assert.equal(PF.buyItem(clean, 0), 'equip');
  assert.equal(clean.pan, 0);
  assert.equal(PF.buyItem(clean, 99), 'invalid');

  // Apply Endless result
  PF.applyResult(clean, { mode: 'endless', order: 1, won: false, score: 1420, coins: 40, stacked: 5 });
  assert.equal(clean.bestEndless, 1420);
  assert.equal(clean.bestStack, 5);
  assert.equal(clean.bestScore, 1420);

  const roundtrip = PF.loadSave(JSON.parse(JSON.stringify(clean)));
  assert.deepEqual(roundtrip, clean);
});

test('static files obey platform contracts: RTL, classic scripts, zero blur, clean thumb.svg', () => {
  const html = fs.readFileSync(path.join(gameDir, 'index.html'), 'utf8');
  assert.match(html, /<html\s+lang="ar"\s+dir="rtl">/);
  assert.doesNotMatch(html, /type="module"|fetch\s*\(/);
  for (const id of [
    'game', 'scrTitle', 'btnPlay', 'btnEndless', 'btnShop', 'hud', 'btnPause',
    'scrPause', 'btnResume', 'btnRestart', 'btnHome', 'scrResult',
    'btnAgain', 'btnResShop', 'btnResHome', 'scrShop', 'btnShopBack'
  ]) {
    assert.ok(html.includes(`id="${id}"`), `index.html contains #${id}`);
  }

  const css = fs.readFileSync(path.join(gameDir, 'style.css'), 'utf8');
  assert.doesNotMatch(css, /backdrop-filter/i, 'no backdrop-filter over canvas');

  const art = fs.readFileSync(path.join(gameDir, 'art.js'), 'utf8');
  assert.match(art, /alpha:\s*false/, 'cached backdrop uses { alpha: false }');
  assert.match(art, /#1c2250/, 'uses #1c2250 dark-ink outline');
  assert.match(art, /ctx\.direction\s*=\s*'rtl'/, 'sets RTL text direction on canvas');
  assert.doesNotMatch(art, /getImageData|toDataURL/, 'no GPU readbacks');

  const svgBytes = fs.readFileSync(path.join(gameDir, 'thumb.svg'));
  assert.ok(svgBytes.length < 12000, `thumb.svg under 12 KB (${svgBytes.length} bytes)`);
  const svg = new TextDecoder('utf-8', { fatal: true }).decode(svgBytes);
  assert.match(svg, /viewBox="0 0 400 400"/);
  assert.doesNotMatch(svg, /<text\b|<filter\b|<feGaussianBlur\b|<feDropShadow\b/i);
});

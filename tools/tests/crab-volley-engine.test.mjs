// Crab Volley (طائرة السلطعون) — 1-Button Beach Bounce pure Node engine tests.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const enginePath = path.join(repo, 'games/crab-volley/engine.js');
const CV = require(enginePath);

test('engine.js is pure: zero DOM, zero Kit, zero Math.random, zero storage/fetch', () => {
  const src = fs.readFileSync(enginePath, 'utf8');
  assert.doesNotMatch(src, /\bMath\.random\s*\(/);
  assert.doesNotMatch(src, /\bKit\s*\./);
  assert.doesNotMatch(src, /\bdocument\s*\./);
  assert.doesNotMatch(src, /\blocalStorage\b/);
  assert.doesNotMatch(src, /\bfetch\s*\(/);
});

test('first-to-5 points, large forgiving beach ball, sluggish Rival #1 (speed=210, react=0.55), 4 twists & 6 shop items', () => {
  assert.equal(CV.WIN_POINTS, 5);
  assert.equal(CV.ACTIVE_TWISTS.length, 4);
  assert.equal(CV.RIVALS.length, 5);
  assert.equal(CV.RIVALS[0].id, 'mini_crab');
  assert.equal(CV.RIVALS[0].speed, 210);
  assert.equal(CV.RIVALS[0].react, 0.55);
  assert.equal(CV.RIVALS[0].predict, 0);
  assert.equal(CV.SHOP_ITEMS.length, 6);
  const w = CV.create({ seed: 10 });
  assert.ok(w.ball.r >= 44, `large forgiving beach ball default (r=${w.ball.r})`);
});

test('auto-lob cleanly sends ball upward and over the bamboo net on passive claw contact', () => {
  const w = CV.create({ duo: false, seed: 42 });
  const c0 = w.crabs[0];
  c0.x = 280;
  w.ball.x = c0.x + 8;
  w.ball.y = c0.y - c0.r - w.ball.r + 6;
  w.ball.vx = -120; // even incoming backwards momentum gets cleanly auto-lobbed forward over net!
  w.ball.vy = 220;

  let hit = false;
  for (let i = 0; i < 4; i++) {
    const evs = CV.step(w, 1 / 60, {});
    if (evs.some(e => e.type === 'hit' && e.side === 0)) hit = true;
  }
  assert.equal(hit, true, 'passive claw contact registers hit');
  assert.ok(w.ball.vx > 200, `auto-lob drives ball cleanly toward opponent side (vx=${w.ball.vx})`);
  assert.ok(w.ball.vy < -350, `auto-lob lifts ball cleanly upward (vy=${w.ball.vy})`);
  assert.ok(w.ball.landX > CV.NET_X, `auto-lob clears bamboo net onto opponent court (landX=${w.ball.landX})`);
});

test('1-Button Jump-Spike Slam leaps airborne WITH snapping claws and slams ball over net', () => {
  const w = CV.create({ duo: false, seed: 555 });
  const c0 = w.crabs[0];
  c0.x = 460;
  w.ball.x = c0.x + 48;
  w.ball.y = c0.y - 70;
  w.ball.vx = 0;
  w.ball.vy = 40;

  let jumped = false, spiked = false;
  for (let i = 0; i < 12; i++) {
    const evs = CV.step(w, 1 / 60, { p1Move: 1, p1SpikePress: i === 0 });
    if (evs.some(e => e.type === 'jump' && e.side === 0)) jumped = true;
    if (evs.some(e => e.type === 'spike' && e.side === 0)) spiked = true;
  }
  assert.equal(jumped, true, '1-button spike leaps grounded crab airborne');
  assert.equal(spiked, true, '1-button jump-spike slams nearby ball');
  assert.ok(w.ball.vx > 250 && w.ball.landX > CV.NET_X, 'jump-spike rockets across bamboo net');
});

test('waitStart holds ready serve silently at time=0 until first human input', () => {
  const w = CV.create({ duo: false, waitStart: true, seed: 101 });
  assert.equal(w.phase, 'ready');
  for (let i = 0; i < 120; i++) {
    const evs = CV.step(w, 1 / 60, {});
    assert.equal(evs.length, 0, 'no events while waiting for first input');
  }
  assert.equal(w.time, 0, 'match timer does not drain while ready');
  assert.equal(w.actions, 0);

  CV.step(w, 1 / 60, { p1Move: 1 });
  assert.equal(w.phase, 'play', 'first move drops serve into play');
  assert.equal(w.actions, 1);
});

test('sluggish Rival #1 lets a simple moving player score joyful goals quickly', () => {
  let goalsScored = 0;
  for (let seed = 1; seed <= 8; seed++) {
    const w = CV.create({ duo: false, dda: 0.1, seed });
    for (let f = 0; f < 60 * 18 && !w.over; f++) {
      const target = w.ball.x < CV.NET_X ? w.ball.landX - 18 : 300;
      const dx = target - w.crabs[0].x;
      const move = Math.abs(dx) > 14 ? Math.sign(dx) : 0;
      const close = Math.abs(w.ball.x - w.crabs[0].x) < 110 && w.ball.y > 300 && w.ball.x < CV.NET_X;
      CV.step(w, 1 / 60, { p1Move: move, p1SpikePress: close && f % 25 === 0 });
    }
    goalsScored += w.points[0];
  }
  assert.ok(goalsScored >= 16, `simple player scored ${goalsScored} goals across 8 short bouts vs mini_crab`);
});

test('first-to-5 wins immediately, 2-point Beach Rally Twists fire, and tie enters Golden Point sudden death', () => {
  const w = CV.create({ duo: false, seed: 77, winPoints: 5 });
  w.points = [1, 0];
  w.ball.x = CV.NET_X + 260;
  w.ball.y = CV.FLOOR_Y - w.ball.r + 2;
  w.ball.vy = 200;
  const evs = CV.step(w, 1 / 60, {});
  assert.equal(w.points[0], 2);
  assert.ok(CV.ACTIVE_TWISTS.some(t => t.id === w.nextTwist), `picked twist ${w.nextTwist}`);

  // First to 5 wins immediately
  const w5 = CV.create({ duo: false, seed: 41, winPoints: 5 });
  w5.points = [4, 2];
  w5.ball.x = CV.NET_X + 240;
  w5.ball.y = CV.FLOOR_Y - w5.ball.r + 2;
  w5.ball.vy = 200;
  const ev5 = CV.step(w5, 1 / 60, {});
  assert.equal(w5.over, true);
  assert.equal(w5.winner, 0);
  assert.ok(ev5.some(e => e.type === 'matchEnd' && e.result.won && e.result.score === 5));

  // Tie at 0s -> Golden Point sudden death
  const wTie = CV.create({ duo: false, seed: 43 });
  wTie.points = [2, 2];
  wTie.timeLeft = 0.01;
  const evSd = CV.step(wTie, 1 / 60, {});
  assert.ok(evSd.some(e => e.type === 'suddenDeath'));
  assert.equal(wTie.suddenDeath, true);
  assert.equal(wTie.over, false);
});

test('DDA maps smoothly across all 5 sea-creature rivals and Beach Shop save/buy works', () => {
  const rivals = [0.05, 0.25, 0.5, 0.72, 0.95].map(d => CV.rivalForDda(d));
  assert.deepEqual(rivals.map(r => r.id), ['mini_crab', 'octopus', 'turtle', 'shark', 'coral_king']);
  for (let i = 1; i < rivals.length; i++) {
    assert.ok(rivals[i].speed > rivals[i - 1].speed);
    assert.ok(rivals[i].react < rivals[i - 1].react);
  }
  const fresh = CV.loadSave({ v: 99, shells: 9999 });
  assert.equal(fresh.shells, 0);
  fresh.shells = 60;
  assert.equal(CV.buyItem(fresh, 1), 'buy');
  assert.equal(fresh.shells, 35);
  assert.equal(fresh.style, 1);
});

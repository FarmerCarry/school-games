// Crab Volley (طائرة السلطعون) pure Node engine tests.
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

test('exposes all 4 Beach Rally Twists, 5 Sea-Creature Rivals, and 6 Beach Shop styles', () => {
  assert.equal(CV.ACTIVE_TWISTS.length, 4);
  for (const id of ['giant_ball', 'bubble_float', 'golden_x2', 'starfish_bounce']) {
    assert.ok(CV.ACTIVE_TWISTS.some(t => t.id === id), `includes twist ${id}`);
  }
  assert.equal(CV.RIVALS.length, 5);
  assert.deepEqual(
    CV.RIVALS.map(r => r.name),
    ['السلطعون الصغير', 'الأخطبوط النطّاط', 'السلحفاة السريعة', 'القرش الضاحك', 'ملك المرجان']
  );
  assert.equal(CV.SHOP_ITEMS.length, 6);
  assert.equal(CV.SHOP_ITEMS[0].cost, 0);
  assert.deepEqual(
    CV.SHOP_ITEMS.map(i => i.name),
    ['الصدفة الحمراء', 'نظارة الشمس', 'قبعة القرصان', 'تاج المرجان', 'خوذة الفضاء', 'السلطعون الذهبي']
  );
});

test('determinism: identical seed, dda, and inputs yield identical publicState', () => {
  const runOnce = () => {
    const w = CV.create({ duo: false, dda: 0.42, seed: 9001 });
    for (let f = 0; f < 240; f++) {
      CV.step(w, 1 / 60, {
        p1Move: f % 60 < 20 ? 1 : (f % 60 < 40 ? -1 : 0),
        p1Jump: f % 45 === 10,
        p1Spike: f % 50 === 22
      });
    }
    return CV.publicState(w, 'play');
  };
  assert.deepEqual(runOnce(), runOnce());
});

test('actions stay 0 without human input (AI & ball never increment actions), and demo keeps time at 0', () => {
  const demo = CV.create({ demo: true, seed: 101 });
  for (let i = 0; i < 180; i++) CV.step(demo, 1 / 60, { p1Move: 1, p1JumpPress: true });
  assert.equal(demo.time, 0, 'demo mode does not advance match time');
  assert.equal(demo.actions, 0, 'demo mode does not increment actions');

  const solo = CV.create({ demo: false, duo: false, dda: 0.6, seed: 202 });
  for (let i = 0; i < 180; i++) CV.step(solo, 1 / 60, {});
  assert.ok(solo.time > 2.5, 'active solo match advances time');
  assert.equal(solo.actions, 0, 'AI and ball physics never increment actions');

  // Now apply real P1 move, jump, and spike
  const startX = solo.crabs[0].x;
  CV.step(solo, 1 / 60, { p1Move: 1 });
  assert.equal(solo.actions, 1, 'holding move increments actions');
  for (let i = 0; i < 12; i++) CV.step(solo, 1 / 60, { p1Move: 1 });
  assert.ok(solo.crabs[0].x > startX + 20, 'P1 crab moves right on input');

  const beforeJump = solo.actions;
  CV.step(solo, 1 / 60, { p1JumpPress: true });
  assert.equal(solo.actions, beforeJump + 1, 'jump press increments actions');
  assert.equal(solo.crabs[0].grounded, false, 'P1 crab leaps into the air');

  const beforeSpike = solo.actions;
  CV.step(solo, 1 / 60, { p1SpikePress: true });
  assert.equal(solo.actions, beforeSpike + 1, 'claw spike press increments actions');
});

test('Claw Spike drives ball cleanly over the bamboo net into opponent court', () => {
  const w = CV.create({ duo: false, seed: 555 });
  const c0 = w.crabs[0];
  c0.x = 460;
  c0.y = CV.NET_TOP + 10;
  c0.grounded = false;
  w.ball.x = c0.x + 54;
  w.ball.y = c0.y - 24;
  w.ball.vx = 0;
  w.ball.vy = 20;

  let spiked = false;
  for (let i = 0; i < 6; i++) {
    const evs = CV.step(w, 1 / 60, { p1Move: 1, p1SpikePress: i === 0 });
    if (evs.some(e => e.type === 'spike' && e.side === 0)) spiked = true;
  }
  assert.equal(spiked, true, 'P1 claw spike connects with nearby ball');
  assert.ok(w.ball.vx > 250, `spiked ball rockets across net (vx=${w.ball.vx})`);
  assert.equal(w.ball.spiked, true);
  assert.ok(w.crabs[0].spikes >= 1);
  assert.ok(w.ball.landX > CV.NET_X, `predicted landing shadow is on opponent court (landX=${w.ball.landX})`);
});

test('crabs stay within their half-court bounds and ball bounces off net without stalling', () => {
  const w = CV.create({ duo: true, seed: 303 });
  for (let i = 0; i < 90; i++) {
    CV.step(w, 1 / 60, { p1Move: 1, p2Move: -1 });
  }
  assert.ok(w.crabs[0].x + w.crabs[0].r <= CV.NET_X - CV.NET_W * 0.5, 'P1 cannot cross bamboo net');
  assert.ok(w.crabs[1].x - w.crabs[1].r >= CV.NET_X + CV.NET_W * 0.5, 'P2 cannot cross bamboo net');

  // Drop ball dead-center onto bamboo top cap in a fresh active rally -> anti-stall nudges it off!
  const wn = CV.create({ duo: true, seed: 304 });
  wn.ball.x = CV.NET_X;
  wn.ball.y = CV.NET_TOP - wn.ball.r + 2;
  wn.ball.vx = 0;
  wn.ball.vy = 140;
  const evs = CV.step(wn, 1 / 60, {});
  assert.ok(evs.some(e => e.type === 'net'), 'net collision event fires');
  assert.ok(Math.abs(wn.ball.vx) >= 85, `anti-stall pushes ball horizontally (vx=${wn.ball.vx})`);
});

test('scoring every 2 total points triggers a Beach Rally Twist on next serve', () => {
  const w = CV.create({ duo: false, seed: 77, winPoints: 7 });
  w.points = [1, 0]; // Next point makes total = 2 -> triggers a Beach Rally Twist!
  w.ball.x = CV.NET_X + 260;
  w.ball.y = CV.FLOOR_Y - w.ball.r + 2;
  w.ball.vy = 200;

  const evs = CV.step(w, 1 / 60, {});
  const ptEv = evs.find(e => e.type === 'point');
  assert.ok(ptEv, 'point event fires');
  assert.equal(ptEv.scorer, 0);
  assert.equal(w.points[0], 2);
  assert.equal(w.phase, 'point');
  assert.ok(CV.ACTIVE_TWISTS.some(t => t.id === w.nextTwist), `picked twist ${w.nextTwist}`);

  // Advance through 1.15s celebration break to next serve
  let served = null;
  for (let i = 0; i < 85; i++) {
    const se = CV.step(w, 1 / 60, {});
    served = se.find(e => e.type === 'serve') || served;
  }
  assert.ok(served, 'serve fires after point celebration');
  assert.equal(w.phase, 'play');
  assert.equal(w.twist, served.twist);
  assert.notEqual(w.twist, 'normal');
});

test('every Beach Rally Twist modifies physics and scoring cleanly', () => {
  const wGiant = CV.create({ twist: 'giant_ball', seed: 11 });
  assert.ok(wGiant.ball.r >= 50, 'giant_ball increases ball radius');

  const wBubble = CV.create({ twist: 'bubble_float', seed: 12 });
  assert.equal(wBubble.ball.kind, 'bubble');
  assert.ok(wBubble.params.ballGrav < 400, 'bubble_float lowers gravity');

  const wStar = CV.create({ twist: 'starfish_bounce', seed: 13 });
  assert.equal(wStar.ball.kind, 'starfish');
  assert.ok(wStar.params.rest > 1.0, 'starfish_bounce has extra bouncy restitution');

  const wGold = CV.create({ twist: 'golden_x2', seed: 14, winPoints: 7 });
  assert.equal(wGold.ball.golden, true);
  wGold.ball.x = CV.NET_X + 220;
  wGold.ball.y = CV.FLOOR_Y - wGold.ball.r + 2;
  wGold.ball.vy = 220;
  CV.step(wGold, 1 / 60, {});
  assert.equal(wGold.points[0], 2, 'golden_x2 pearl awards 2 points');
});

test('first-to-7 wins immediately, clock expiry awards leader, and tie enters Golden Point sudden death', () => {
  // First to 7
  const w7 = CV.create({ duo: false, seed: 41, winPoints: 7 });
  w7.points = [6, 3];
  w7.ball.x = CV.NET_X + 240;
  w7.ball.y = CV.FLOOR_Y - w7.ball.r + 2;
  w7.ball.vy = 200;
  const ev7 = CV.step(w7, 1 / 60, {});
  assert.equal(w7.over, true);
  assert.equal(w7.winner, 0);
  const end7 = ev7.find(e => e.type === 'matchEnd');
  assert.ok(end7 && end7.result.won && end7.result.score === 7 && end7.result.shells > 0);

  // Leader wins at 60s expiry
  const wClock = CV.create({ duo: false, seed: 42 });
  wClock.points = [4, 2];
  wClock.timeLeft = 0.01;
  const evC = CV.step(wClock, 1 / 60, {});
  assert.equal(wClock.over, true);
  assert.equal(wClock.winner, 0);
  assert.ok(evC.some(e => e.type === 'matchEnd'));

  // Tie at 0s -> Golden Point sudden death
  const wTie = CV.create({ duo: false, seed: 43 });
  wTie.points = [3, 3];
  wTie.timeLeft = 0.01;
  const evSd = CV.step(wTie, 1 / 60, {});
  assert.ok(evSd.some(e => e.type === 'suddenDeath'));
  assert.equal(wTie.suddenDeath, true);
  assert.equal(wTie.over, false);

  // Next point immediately decides sudden death
  wTie.ball.x = CV.NET_X + 240;
  wTie.ball.y = CV.FLOOR_Y - wTie.ball.r + 2;
  wTie.ball.vy = 200;
  CV.step(wTie, 1 / 60, {});
  assert.equal(wTie.over, true);
  assert.equal(wTie.winner, 0);
});

test('DDA maps smoothly across all 5 sea-creature rivals with increasing difficulty', () => {
  const levels = [0.05, 0.25, 0.5, 0.72, 0.95];
  const rivals = levels.map(d => CV.rivalForDda(d));
  assert.deepEqual(rivals.map(r => r.id), ['mini_crab', 'octopus', 'turtle', 'shark', 'coral_king']);
  for (let i = 1; i < rivals.length; i++) {
    assert.ok(rivals[i].speed > rivals[i - 1].speed, 'rival speed increases with DDA tier');
    assert.ok(rivals[i].spike > rivals[i - 1].spike, 'rival spike frequency increases with DDA tier');
  }
});

test('save loader, Beach Shop buyItem, and applyResult work cleanly', () => {
  const fresh = CV.loadSave({ v: 99, shells: 9999 });
  assert.equal(fresh.v, CV.SAVE_VERSION);
  assert.equal(fresh.shells, 0);
  assert.deepEqual(fresh.items, [0]);
  assert.equal(fresh.style, 0);

  fresh.shells = 60;
  assert.equal(CV.buyItem(fresh, 1), 'buy'); // Sunglasses cost 25
  assert.equal(fresh.shells, 35);
  assert.equal(fresh.style, 1);
  assert.equal(CV.buyItem(fresh, 5), 'poor'); // Golden Crab costs 190
  assert.equal(CV.buyItem(fresh, 0), 'equip');
  assert.equal(fresh.style, 0);
  assert.equal(CV.buyItem(fresh, 99), 'invalid');

  CV.applyResult(fresh, { won: true, winner: 0, points: [7, 4], score: 7, shells: 80, duo: false });
  assert.equal(fresh.wins, 1);
  assert.equal(fresh.bestPoints, 7);
  assert.equal(fresh.shells, 115);

  CV.applyResult(fresh, { won: false, winner: 1, points: [5, 7], score: 5, shells: 40, duo: true });
  assert.equal(fresh.duoWins[1], 1);
  assert.equal(fresh.shells, 130); // duo awards flat +15 shells

  const roundtrip = CV.loadSave(JSON.parse(JSON.stringify(fresh)));
  assert.equal(roundtrip.shells, 130);
  assert.equal(roundtrip.wins, 1);
  assert.ok(roundtrip.items.includes(1));
});

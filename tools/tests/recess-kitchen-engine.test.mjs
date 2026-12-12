// Recess Kitchen (Snack Pong Slam) pure Node engine tests.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const enginePath = path.join(repo, 'games/recess-kitchen/engine.js');
const RK = require(enginePath);

test('engine.js is pure: zero DOM, zero Kit, zero Math.random, zero localStorage', () => {
  const src = fs.readFileSync(enginePath, 'utf8');
  assert.doesNotMatch(src, /\bMath\.random\s*\(/);
  assert.doesNotMatch(src, /\bKit\b/);
  assert.doesNotMatch(src, /\bdocument\s*\./);
  assert.doesNotMatch(src, /\blocalStorage\b/);
});

test('has first-to-3 pacing, all 5 silly chaos modifiers, and 6 chef hats', () => {
  assert.equal(RK.WIN_GOALS, 3);
  assert.equal(RK.HATS.length, 6);
  assert.equal(RK.HATS[0].cost, 0);
  const ids = RK.ROULETTE_MODS.map(m => m.id);
  for (const id of ['giant_donut', 'double_snack', 'bouncy_trays', 'speed_sauce', 'golden_x2']) {
    assert.ok(ids.includes(id), `includes chaos modifier ${id}`);
  }
});

test('determinism: identical seed and inputs yield identical simulation state', () => {
  const runOnce = () => {
    const w = RK.create({ duo: true, seed: 4242 });
    for (let f = 0; f < 240; f++) {
      RK.step(w, 1 / 60, {
        p1Dir: f % 60 < 30 ? 1 : -1,
        p2Dir: f % 50 < 25 ? -1 : 1,
        p1FlipPress: f % 40 === 5,
        p2FlipPress: f % 45 === 10
      });
    }
    return RK.publicState(w, 'play');
  };
  assert.deepEqual(runOnce(), runOnce());
});

test('ready-to-serve state waits silently for first input, then launches snack cleanly', () => {
  const w = RK.create({ duo: false, seed: 101 });
  assert.equal(w.phase, 'ready');
  assert.equal(w.atStart, true);
  // Idle stepping keeps phase ready and emits zero events
  for (let i = 0; i < 60; i++) {
    const evs = RK.step(w, 1 / 60, {});
    assert.equal(evs.length, 0);
  }
  assert.equal(w.phase, 'ready');
  assert.equal(w.time, 0);

  // First directional or mouse move launches serve!
  const startEvs = RK.step(w, 1 / 60, { p1Dir: 1 });
  assert.equal(w.phase, 'play');
  assert.equal(w.atStart, false);
  assert.ok(startEvs.some(e => e.type === 'serve'));
  assert.ok(w.paddles[0].x > RK.MID_X, 'direct keyboard slide moves spatula immediately');
  assert.ok(w.snacks[0].vy > 200, 'opening serve glides cleanly toward P1');
});

test('direct Mouse X tracking and upward Flip-Shot slam launch snack toward rival goal (zero own-goals)', () => {
  const w = RK.create({ duo: false, seed: 777, waitStart: false });
  const p0 = w.paddles[0];
  // Direct Mouse X tracking
  for (let i = 0; i < 15; i++) RK.step(w, 1 / 60, { p1TargetX: 820 });
  assert.ok(Math.abs(p0.x - 820) < 12, `Mouse X tracks cleanly (${p0.x})`);

  // Place snack in front of P1 spatula and tap Flip-Shot!
  const s = w.snacks[0];
  s.x = p0.x + 12;
  s.y = p0.y - 45;
  s.vx = 0;
  s.vy = 200;
  s.hitCd = 0;

  const evs = RK.step(w, 1 / 60, { p1FlipPress: true });
  assert.ok(evs.some(e => e.type === 'slam' && e.side === 0), 'Flip-Shot slams nearby snack');
  assert.ok(s.vy < -600, `slam fires snack powerfully upward toward rival goal (vy=${s.vy})`);
  assert.ok(s.z > 0 && s.vz > 0, 'slam triggers aerial flip-hop');
  assert.equal(s.slam, true);
  assert.ok(w.humanFlips >= 1 && w.humanSlams >= 1);
});

test('all chaos modifiers alter physics cleanly (giant_donut, double_snack, bouncy_trays, speed_sauce, golden_x2)', () => {
  const wDonut = RK.create({ mod: 'giant_donut', seed: 12, waitStart: false });
  assert.equal(wDonut.snacks[0].kind, 'donut');
  assert.ok(wDonut.snacks[0].r >= 46);

  const wDouble = RK.create({ mod: 'double_snack', seed: 13, waitStart: false });
  assert.equal(wDouble.snacks.length, 2);

  const wTrays = RK.create({ mod: 'bouncy_trays', seed: 14, waitStart: false });
  assert.equal(wTrays.trays.length, 2);
  // Bounce snack off left cafeteria tray
  const tr = wTrays.trays[0];
  wTrays.snacks[0].x = tr.x + tr.r + 5;
  wTrays.snacks[0].y = tr.y;
  wTrays.snacks[0].vx = -200;
  wTrays.snacks[0].vy = -200;
  const tEvs = RK.step(wTrays, 1 / 60, {});
  assert.ok(tEvs.some(e => e.type === 'tray'), 'bouncy tray ricochets snack');
  assert.ok(tr.pop > 0.5);

  const wSpicy = RK.create({ mod: 'speed_sauce', seed: 15, waitStart: false });
  assert.equal(wSpicy.params.spicy, true);
  assert.ok(wSpicy.params.speedMul > 1.2);

  const wGold = RK.create({ mod: 'golden_x2', seed: 16, waitStart: false });
  assert.equal(wGold.snacks[0].golden, true);
  wGold.snacks[0].x = RK.MID_X;
  wGold.snacks[0].y = RK.TABLE_T - 10;
  wGold.snacks[0].vy = -300;
  RK.step(wGold, 1 / 60, {});
  assert.equal(wGold.goals[0], 2, 'golden_x2 scores 2 goals');
});

test('scoring triggers Chaos Roulette, first-to-3 ends match, and tie at 0s triggers sudden death', () => {
  const w = RK.create({ duo: false, seed: 55, waitStart: false });
  w.snacks[0].x = RK.MID_X;
  w.snacks[0].y = RK.TABLE_T - 10;
  w.snacks[0].vy = -300;
  const gEvs = RK.step(w, 1 / 60, {});
  assert.ok(gEvs.some(e => e.type === 'goal' && e.scorer === 0));
  assert.equal(w.goals[0], 1);
  assert.equal(w.phase, 'goal');

  // Advance through roulette break to next serve
  let served = false;
  for (let i = 0; i < 80; i++) {
    if (RK.step(w, 1 / 60, {}).some(e => e.type === 'serve')) served = true;
  }
  assert.equal(served, true);
  assert.equal(w.phase, 'play');

  // 3rd goal ends match immediately
  w.goals[0] = 2;
  w.snacks[0].x = RK.MID_X;
  w.snacks[0].y = RK.TABLE_T - 10;
  w.snacks[0].vy = -300;
  const winEvs = RK.step(w, 1 / 60, {});
  assert.equal(w.over, true);
  assert.equal(w.winner, 0);
  const endEv = winEvs.find(e => e.type === 'matchEnd');
  assert.ok(endEv && endEv.result.won && endEv.result.score === 3);

  // Tie at 0s enters sudden death
  const wt = RK.create({ duo: false, seed: 56, waitStart: false });
  wt.goals = [1, 1];
  wt.timeLeft = 0.01;
  const sdEvs = RK.step(wt, 1 / 60, {});
  assert.ok(sdEvs.some(e => e.type === 'suddenDeath'));
  assert.equal(wt.suddenDeath, true);
  assert.equal(wt.over, false);
});

test('DDA tunes rival CPU speed and reaction cadence, and save/hats persist cleanly', () => {
  const wEasy = RK.create({ duo: false, dda: 0.0, seed: 90, waitStart: false });
  const wHard = RK.create({ duo: false, dda: 1.0, seed: 90, waitStart: false });
  // Put snack far right moving up
  wEasy.snacks[0].x = wHard.snacks[0].x = RK.TABLE_R - 80;
  wEasy.snacks[0].y = wHard.snacks[0].y = RK.MID_Y;
  wEasy.snacks[0].vx = wHard.snacks[0].vx = 120;
  wEasy.snacks[0].vy = wHard.snacks[0].vy = -400;
  for (let i = 0; i < 20; i++) {
    RK.step(wEasy, 1 / 60, {});
    RK.step(wHard, 1 / 60, {});
  }
  assert.ok(wHard.paddles[1].x > wEasy.paddles[1].x, 'high-DDA rival slides faster to intercept');

  const save = RK.loadSave({ v: 3, coins: 999 });
  assert.equal(save.v, RK.SAVE_VERSION);
  assert.equal(save.coins, 0);
  save.coins = 60;
  assert.equal(RK.buyHat(save, 1), 'buy');
  assert.equal(save.coins, 35);
  assert.equal(RK.buyHat(save, 5), 'poor');
  const roundtrip = RK.loadSave(JSON.parse(JSON.stringify(save)));
  assert.equal(roundtrip.hat, 1);
  assert.equal(roundtrip.coins, 35);
});

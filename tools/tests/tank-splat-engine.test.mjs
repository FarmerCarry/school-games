import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

function loadEngine() {
  const sandbox = { window: {}, Math, Number, Array, Object, isFinite };
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(repo, 'games/tank-splat/engine.js'), 'utf8'), sandbox);
  return sandbox.window.TS_ENGINE;
}

const E = loadEngine();

test('creates 6 open toy-block stages plus 2P duel with unobstructed P1 opening lane', () => {
  assert.equal(E.STAGES.length, 6);
  for (let i = 0; i < E.STAGES.length; i++) {
    const st = E.create({ stageIdx: i, rng: 100 + i, roundActive: true });
    assert.equal(st.target, 3, `stage ${i + 1} is snappy first-to-3`);
    assert.equal(st.selfDamage, false, `stage ${i + 1} disables self-ricochet damage`);
    if (i <= 2) assert.equal(st.tanks[0].hp, 2, `stage ${i + 1} grants forgiving 2-HP shield`);
    // Verify P1 can drive straight right cleanly without snagging on any wall
    const x0 = st.tanks[0].x;
    for (let f = 0; f < 25; f++) E.step(st, 1 / 60, { p1: { mode: 'kb', mx: 1, my: 0 } });
    assert.ok(st.tanks[0].x > x0 + 60, `stage ${i + 1} has wide open lane right of P1`);
  }

  const duo = E.create({ duo: true, rng: 5, roundActive: true });
  assert.equal(duo.duo, true);
  assert.equal(duo.tanks.length, 2);
  assert.equal(duo.tanks[0].human, true);
  assert.equal(duo.tanks[1].human, true);
});

test('1P Mouse-Steer drives smoothly toward cursor, auto-aims turret, and pivots cleanly in deadzone', () => {
  const st = E.create({ stageIdx: 0, rng: 7, roundActive: true, noBots: true });
  const p1 = st.tanks[0];
  const x0 = p1.x, y0 = p1.y;

  // Move mouse down-right from tank -> drives & aims down-right!
  for (let i = 0; i < 30; i++) E.step(st, 1 / 60, { p1: { mode: 'mouse', tx: x0 + 220, ty: y0 + 140 } });
  assert.ok(p1.x > x0 + 60 && p1.y > y0 + 35, 'tank drives smoothly toward cursor');
  const wantA = Math.atan2(y0 + 140 - p1.y, x0 + 220 - p1.x);
  assert.ok(Math.abs(p1.a - wantA) < 0.25, 'turret auto-aims toward cursor');

  // Cursor inside deadzone (< 24px): tank holds position while pivoting turret
  const hx = p1.x, hy = p1.y;
  for (let i = 0; i < 20; i++) E.step(st, 1 / 60, { p1: { mode: 'mouse', tx: hx, ty: hy - 14 } });
  assert.ok(Math.hypot(p1.x - hx, p1.y - hy) < 1, 'deadzone stops jittery movement');
  assert.ok(p1.a < -0.8, 'turret pivots upward inside deadzone');
});

test('2P local duel controls P1 and P2 independently with 8-way driving and firing', () => {
  const st = E.create({ duo: true, rng: 19, roundActive: true });
  const [p1, p2] = st.tanks;
  const x1 = p1.x, x2 = p2.x;
  E.step(st, 1 / 60, { p1: { mode: 'kb', mx: 1, my: 0, fire: true }, p2: { mode: 'kb', mx: -1, my: 0, fire: true } });
  for (let i = 0; i < 20; i++) {
    E.step(st, 1 / 60, { p1: { mode: 'kb', mx: 1, my: 0 }, p2: { mode: 'kb', mx: -1, my: 0 } });
  }
  assert.ok(p1.x > x1 + 50, 'P1 moves right');
  assert.ok(p2.x < x2 - 50, 'P2 moves left');
  assert.ok(st.balls.length >= 2, 'both players fire independently');
});

test('own ricochet paintball bounces harmlessly with boing (ZERO self-ricochet suicide)', () => {
  const st = E.create({ stageIdx: 0, rng: 33, roundActive: true, noBots: true });
  const p1 = st.tanks[0];
  p1.hp = 1; // even at 1 HP, own shot must never splat!
  st.balls.push({
    id: 999, owner: p1, slot: p1.slot,
    x: p1.x + 36, y: p1.y, vx: -400, vy: 0, r: E.BALL_R, giant: false,
    bounces: 1, maxBounces: 1, age: 0.6, life: 3, sq: 0, dead: false
  });
  p1.activeBalls = 1;

  let sawBoing = false;
  for (let i = 0; i < 15; i++) {
    const evs = E.step(st, 1 / 60, {});
    if (evs.some(e => e.type === 'boing')) sawBoing = true;
  }
  assert.equal(p1.alive, true, 'own paintball never splats player on safe stages');
  assert.equal(sawBoing, true, 'safe deflection emits boing event');
});

test('1-ricochet paintball bounces once off wall and pops on second impact', () => {
  const st = E.create({ stageIdx: 0, rng: 44, roundActive: true, noBots: true });
  const p1 = st.tanks[0];
  p1.x = st.arena.x + 90; p1.y = st.arena.y + 90; p1.a = Math.PI; // shoot straight left into arena wall
  E.fireTank(st, p1);
  let bounces = 0, popped = false;
  for (let i = 0; i < 240; i++) {
    const evs = E.step(st, 1 / 60, {});
    bounces += evs.filter(e => e.type === 'bounce').length;
    if (evs.some(e => e.type === 'ballPop')) popped = true;
  }
  assert.equal(bounces, 1, 'Stage 1 paintball performs clean 1-ricochet bounce');
  assert.equal(popped, true, 'ball pops cleanly after exceeding maxBounces');
});

test('destructible paint crate shatters into collectible power-up, barrel explodes, and boost pad speeds tank', () => {
  const st = E.create({ stageIdx: 0, rng: 51, roundActive: true, noBots: true });
  const p1 = st.tanks[0];
  const cr = st.crates[0];
  // Shoot crate
  st.balls.push({
    id: 501, owner: p1, slot: 0, x: cr.x - 45, y: cr.y, vx: 420, vy: 0, r: 10,
    giant: false, bounces: 0, maxBounces: 1, age: 0.1, life: 2, sq: 0, dead: false
  });
  for (let i = 0; i < 12; i++) E.step(st, 1 / 60, {});
  assert.equal(cr.alive, false, 'crate shatters on paintball impact');
  assert.equal(st.pickups.length, 1, 'shattered crate drops power-up pickup');

  // Drive onto pickup
  p1.x = st.pickups[0].x; p1.y = st.pickups[0].y;
  const pickEvs = E.step(st, 1 / 60, {});
  assert.ok(pickEvs.some(e => e.type === 'pickup'), 'tank collects dropped power-up');

  // Boost pad
  const pad = st.pads[0];
  p1.x = pad.x; p1.y = pad.y;
  const padEvs = E.step(st, 1 / 60, {});
  assert.ok(padEvs.some(e => e.type === 'boost') && p1.speedT > 2, 'boost pad grants speed burst');

  // Barrel explosion
  const br = st.barrels[0];
  st.balls.push({
    id: 502, owner: p1, slot: 0, x: br.x - 36, y: br.y, vx: 420, vy: 0, r: 10,
    giant: false, bounces: 0, maxBounces: 1, age: 0.1, life: 2, sq: 0, dead: false
  });
  let boomed = false;
  for (let i = 0; i < 12; i++) if (E.step(st, 1 / 60, {}).some(e => e.type === 'barrelBoom')) boomed = true;
  assert.equal(boomed, true);
  assert.equal(br.alive, false);
});

test('2-HP shield absorbs first enemy hit and first to 3 splats wins stage with stars and coins', () => {
  const st = E.create({ stageIdx: 0, rng: 71, roundActive: true });
  const [p1, bot] = st.tanks;
  assert.equal(p1.hp, 2);

  // Enemy hits P1 once -> armor absorbs!
  E.damageTank(st, p1, bot, p1.x, p1.y);
  assert.equal(p1.alive, true);
  assert.equal(p1.hp, 1);
  assert.ok(p1.invuln > 0.9);

  // P1 splats bot 3 times -> clean match win with 3 stars!
  for (let s = 0; s < 3; s++) {
    bot.alive = true; bot.invuln = 0; bot.hp = 1;
    E.damageTank(st, bot, p1, bot.x, bot.y);
  }
  assert.equal(st.over, true);
  assert.equal(st.won, true);
  assert.equal(st.winner, p1);
  assert.equal(st.stars, 3, 'clean 3-0 win awards 3 stars');
  assert.ok(st.coins >= 40, 'awards splat + match bonus coins');
});

test('bots stay completely quiet while roundActive is false', () => {
  const st = E.create({ stageIdx: 0, rng: 88, roundActive: false });
  for (let i = 0; i < 180; i++) E.step(st, 1 / 60, {});
  assert.equal(st.balls.length, 0, 'bots never fire before player activates round');
});

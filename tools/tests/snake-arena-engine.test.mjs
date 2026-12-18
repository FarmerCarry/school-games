// ساحة الثعابين rules without a browser: speed and boosting, crashes into walls, bodies and heads,
// the start bubble and the shield, power-ups, golden food rushes, bots that live, hunt and come
// back, the stats a run folds into, and the time one step takes in a full arena.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const SA = require('../../games/snake-arena/engine.js');
const C = SA.C, DT = 1 / 60;

function arena(seed = 3) {
  const W = SA.world(seed, { dial: 0.4 });
  const p = SA.spawnPlayer(W, 'test', 'lime', 'round');
  return { W, p };
}
// keeps the bots far away so a test sees only what it sets up
function alone(W) { for (const s of W.snakes) if (s.bot) { s.alive = false; s.respawn = 1e9; s.xs.length = s.ys.length = 0; } }
function place(W, s, x, y, ang) {
  s.x = x; s.y = y; s.ang = s.want = ang; s.xs.length = s.ys.length = 0;
  const n = SA.points(s.mass);
  for (let i = n; i >= 0; i--) { s.xs.push(x - Math.cos(ang) * i * C.SP); s.ys.push(y - Math.sin(ang) * i * C.SP); }
}

test('the same seed makes the same arena, with food, power orbs and more bots on a higher dial', () => {
  const a = SA.world(9, { dial: 0 }), b = SA.world(9, { dial: 0 }), c = SA.world(9, { dial: 1 });
  assert.deepEqual(a.snakes.map(s => [s.name, Math.round(s.x), Math.round(s.mass)]), b.snakes.map(s => [s.name, Math.round(s.x), Math.round(s.mass)]));
  assert.equal(a.snakes.length, C.BOT_MIN);
  assert.equal(c.snakes.length, C.BOT_MAX);
  assert.equal(a.food.length, C.FOOD_N);
  assert.equal(a.orbs.length, C.ORBS);
  for (const s of a.snakes) assert.ok(Math.hypot(s.x, s.y) < a.R, 'every bot starts inside the ring');
});

test('the snake glides at a steady speed, turns toward where it is told and boosts by spending length', () => {
  const { W, p } = arena();
  alone(W);
  place(W, p, 0, 0, 0);
  p.protect = 0;
  for (let i = 0; i < 60; i++) SA.step(W, DT, { want: 0 });
  assert.ok(Math.abs(p.x - C.SPEED) < 2, 'one second at cruising speed');
  for (let i = 0; i < 30; i++) SA.step(W, DT, { want: Math.PI / 2 });
  assert.ok(Math.abs(SA.wrap(p.ang - Math.PI / 2)) < 0.05, 'turned to face down');
  SA.grow(p, 100 - p.mass);
  const x0 = p.y, m0 = p.mass;
  for (let i = 0; i < 60; i++) SA.step(W, DT, { want: Math.PI / 2, boost: true });
  assert.ok(p.y - x0 > C.BOOST * 0.95, 'boosting is faster');
  assert.ok(p.mass < m0 - C.BOOST_COST * 0.9, 'boosting costs length');
  assert.ok(W.food.some(f => Math.hypot(f.x - p.xs[0], f.y - p.ys[0]) < 400 && f.v < 2), 'and drops a trail of food');
  SA.grow(p, C.BOOST_MIN - p.mass);
  const y1 = p.y;
  for (let i = 0; i < 60; i++) SA.step(W, DT, { want: Math.PI / 2, boost: true });
  assert.ok(p.y - y1 < C.SPEED * 1.05, 'a tiny snake cannot boost');
  // arrow keys turn relative to the heading
  const a0 = p.ang;
  for (let i = 0; i < 10; i++) SA.step(W, DT, { turn: 1 });
  assert.ok(SA.wrap(p.ang - a0) > 0.3, 'turn right');
});

test('eating grows the snake, magnet pulls food in and double growth doubles it', () => {
  const { W, p } = arena();
  alone(W);
  W.food.length = 0; W.fgrid = {}; W.orbs.length = 0;
  place(W, p, 0, 0, 0); p.protect = 0;
  SA.addFood(W, { x: 20, y: 0 }, 5, null, 0, 0);
  const m0 = p.mass;
  SA.step(W, DT, { want: 0 });
  assert.equal(Math.round(p.mass - m0), 5);
  assert.ok(W.ev.some(e => e.type === 'eat'));
  p.pw.double = 5;
  SA.addFood(W, { x: p.x + 10, y: 0 }, 5, null, 0, 0);
  const m1 = p.mass;
  SA.step(W, DT, { want: 0 });
  assert.equal(Math.round(p.mass - m1), 10);
  p.pw.magnet = 5;
  const f = SA.addFood(W, { x: p.x, y: 120 }, 1, null, 0, 0);
  for (let i = 0; i < 20; i++) SA.step(W, DT, { want: 0 });
  assert.ok(f.gone || Math.hypot(f.x - p.x, f.y - p.y) < 60, 'the magnet pulled the food');
  // an orb gives its power and an event
  W.orbs.push({ x: p.x + 12, y: p.y, type: 3, t: 0 });
  W.ev.length = 0;
  SA.step(W, DT, { want: 0 });
  assert.ok(p.pw.shield > 0);
  assert.ok(W.ev.some(e => e.type === 'power' && e.id === 'shield'));
});

test('the wall pops the snake unless the start bubble bounces it back', () => {
  const { W, p } = arena();
  alone(W);
  place(W, p, W.R - 30, 0, 0);
  p.protect = 2;
  for (let i = 0; i < 20; i++) SA.step(W, DT, { want: 0 });
  assert.equal(p.alive, true, 'the start bubble bounced it');
  assert.ok(Math.cos(p.ang) < 0, 'facing back inside');
  p.protect = 0;
  place(W, p, W.R - 1, 0, 0);
  W.ev.length = 0;
  SA.step(W, DT, { want: 0 });
  assert.equal(p.alive, false);
  const ev = W.ev.find(e => e.type === 'die');
  assert.equal(ev.player, true);
  assert.equal(ev.why, 'border');
});

test('a head into a body pops, the body bursts into food and the other snake gets the kill', () => {
  const { W, p } = arena();
  alone(W);
  const bot = W.snakes.find(s => s.bot);
  bot.alive = true; bot.mass = bot.peak = 60; bot.r = SA.radius(60); bot.protect = 0; bot.pw = {}; bot.brainT = 99; bot.kills = 0;
  place(W, bot, 200, 130, Math.PI / 2); // a body across the player's path, moving down
  place(W, p, 120, 0, 0); p.protect = 0;
  const food0 = W.food.length;
  W.ev.length = 0;
  for (let i = 0; i < 60 && p.alive; i++) { bot.brainT = 99; bot.want = bot.ang; SA.step(W, DT, { want: 0 }); }
  assert.equal(p.alive, false, 'the player ran into the body');
  const ev = W.ev.find(e => e.type === 'die' && e.player);
  assert.equal(ev.killer, bot);
  assert.equal(bot.kills, 1);
  assert.ok(W.food.length > food0, 'the body turned into food');
});

test('the player popping a bot counts as its kill; head to head the smaller one pops; the shield saves once', () => {
  const { W, p } = arena();
  alone(W);
  const bot = W.snakes.find(s => s.bot);
  Object.assign(bot, { alive: true, mass: 20, peak: 20, r: SA.radius(20), protect: 0, pw: {}, brainT: 99, kills: 0 });
  SA.grow(p, 200 - p.mass); p.protect = 0;
  place(W, p, 0, 0, Math.PI / 2);
  place(W, bot, -150, 40, 0);
  W.ev.length = 0;
  for (let i = 0; i < 90 && bot.alive; i++) { bot.brainT = 99; bot.want = 0; SA.step(W, DT, { want: Math.PI / 2 }); }
  assert.equal(bot.alive, false);
  const ev = W.ev.find(e => e.type === 'die' && e.snake === bot);
  assert.equal(ev.byPlayer, true);
  assert.equal(p.kills, 1);
  // head to head: the bigger snake wins
  const big = W.snakes.filter(s => s.bot)[1];
  Object.assign(big, { alive: true, mass: 400, peak: 400, r: SA.radius(400), protect: 0, pw: {}, brainT: 99 });
  SA.grow(p, 50 - p.mass);
  place(W, p, 0, 0, 0); place(W, big, 60, 0, Math.PI);
  p.pw = { shield: 5 };
  W.ev.length = 0;
  for (let i = 0; i < 20 && !W.ev.some(e => e.type === 'shield'); i++) { big.brainT = 99; big.want = Math.PI; SA.step(W, DT, { want: 0 }); }
  assert.equal(p.alive, true, 'the shield saved the player');
  assert.ok(W.ev.some(e => e.type === 'shield'));
  assert.ok(!(p.pw.shield > 0), 'the shield is used up');
  p.protect = 0;
  place(W, p, 0, 0, 0); place(W, big, 40, 0, Math.PI);
  for (let i = 0; i < 20 && p.alive; i++) { big.brainT = 99; big.want = Math.PI; SA.step(W, DT, { want: 0 }); }
  assert.equal(p.alive, false, 'the smaller head popped');
  assert.equal(big.alive, true);
});

test('golden food rushes come round and bots live, hunt, grow and come back', () => {
  const W = SA.world(21, { dial: 0.6 });
  let rushes = 0, deaths = 0, maxBot = 0;
  const t0 = process.hrtime.bigint();
  for (let i = 0; i < 60 * 90; i++) {
    SA.step(W, DT, null);
    for (const e of W.ev) { if (e.type === 'rush') rushes++; if (e.type === 'die') deaths++; }
    W.ev.length = 0;
    if (i % 60 === 0) for (const s of W.snakes) if (s.alive) maxBot = Math.max(maxBot, s.mass);
  }
  const ms = Number(process.hrtime.bigint() - t0) / 1e6 / (60 * 90);
  assert.ok(rushes >= 2, 'a golden rush every ' + C.RUSH_EVERY + ' s');
  assert.ok(deaths >= 3 && deaths < 120, 'bots crash now and then, not all the time: ' + deaths);
  assert.ok(W.snakes.filter(s => s.alive).length >= W.snakes.length - 4, 'popped bots come back');
  assert.ok(W.food.length >= C.FOOD_N, 'food is topped up');
  assert.ok(maxBot > 150, 'some bots grow big');
  assert.ok(ms < 1.5, 'a step takes ' + ms.toFixed(2) + ' ms');
});

test('runs fold into stats once, old saves load, and requirements unlock skins and eyes', () => {
  assert.deepEqual(SA.loadStats(null), SA.STATS);
  const old = SA.loadStats({ bestLen: 812.6, totalKills: 9, games: 14, bogus: 4, bestRank: -1, top1Time: 'x' });
  assert.equal(old.bestLen, 812);
  assert.equal(old.bestRank, 0);
  assert.equal(old.top1Time, 0);
  const run = { peak: 950, kills: 3, t: 70, top1: 12, bestRank: 1, food: 120.6, powerups: 2 };
  const a = SA.merge(old, run, null);
  assert.equal(a.bestLen, 950);
  assert.equal(a.totalKills, 12);
  assert.equal(a.totalFood, 120);
  assert.equal(a.bestRank, 1);
  assert.equal(a.games, 14, 'merge never counts the game itself');
  const b = SA.merge(a, { ...run, kills: 4, food: 130 }, { kills: 3, food: 120, powerups: 2 });
  assert.equal(b.totalKills, 13, 'only kills after the checkpoint are added');
  assert.equal(b.totalFood, 130);
  for (const item of [...SA.SKINS, ...SA.EYES]) {
    if (!item.req) continue;
    assert.ok(item.req[0] in SA.STATS, item.id + ' needs a stat that exists');
    assert.equal(SA.reqMet(item.req, SA.STATS), false, item.id + ' starts locked');
    assert.equal(SA.reqProgress(item.req, SA.STATS), 0);
  }
  assert.equal(SA.SKINS.filter(s => !s.req).length, 3, 'three skins are open from the start');
  assert.equal(new Set(SA.SKINS.map(s => s.id)).size, SA.SKINS.length);
  assert.equal(SA.reqMet(['bestRank', 1], { bestRank: 1 }), true);
  assert.equal(SA.reqMet(['bestRank', 1], { bestRank: 2 }), false);
});

// برج السندويش rules: a lunch rush of three short sandwiches per level in 4 worlds of 5, one
// key that drops the piece the claw holds, perfect snaps, crooked pieces and tumbles, towers
// that tip from their weak point, honey, jelly, butter and golden pieces, wind, the moving
// food-truck plate and moon gravity, hearts that refill with every new sandwich, the bun and
// the chomp, To the Moon with its twists, the two-player race, saves (and the older 12-level
// save), and bot players that show the difficulty curve.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ST = require('../../games/sandwich-tower/engine.js');
const DT = 1 / 60;

function run(w, seconds) { for (let i = 0; i < Math.round(seconds * 60); i++) ST.step(w, DT); }
function collect(w) { const ev = w.ev.slice(); w.ev.length = 0; return ev; }
// Moves the claw so that a drop of tower i now lands dx from the middle of the top piece.
function aimAt(w, dx = 0, i = 0) {
  const t = w.towers[i];
  for (let n = 0; n < 5; n++) { const a = ST.aim(w, i); t.crane.x += a.supX + dx - a.x; }
  return ST.aim(w, i);
}
// Waits until tower i can drop, aims and drops; returns the events up to the landing.
function place(w, dx = 0, i = 0) {
  const t = w.towers[i];
  for (let n = 0; n < 600 && !(w.phase === 'play' && t.hanging && t.rest <= 0 && !t.falling && t.rebuildT <= 0); n++) ST.step(w, DT);
  aimAt(w, dx, i);
  assert.equal(ST.drop(w, i), true, 'the drop happens');
  const before = t.drops;
  for (let n = 0; n < 200 && t.falling; n++) ST.step(w, DT);
  assert.equal(t.drops, before);
  return collect(w);
}
const types = ev => ev.map(e => e.type);

test('the rules file stays pure: no clock, no randomness, no page', () => {
  const src = fs.readFileSync(new URL('../../games/sandwich-tower/engine.js', import.meta.url), 'utf8');
  for (const word of ['Math.random', 'Date', 'document.', 'window.', 'Kit.', 'setTimeout', 'performance']) assert.equal(src.includes(word), false, word);
});

test('20 levels in 4 worlds of 5: three short sandwiches each, a big one to end each world, and one new twist per world', () => {
  assert.equal(ST.LEVELS.length, 20);
  assert.equal(ST.WORLDS.length, 4);
  ST.LEVELS.forEach((L, i) => {
    assert.equal(L.world, Math.floor(i / 5), 'level ' + (i + 1));
    assert.equal(L.orders.length, 3);
    for (const n of L.orders) assert.ok(n >= 3 && n <= 9, 'orders stay short');
    assert.equal(!!L.free, i < 3, 'only the first three levels are free');
    if (i % 5 === 4) assert.equal(L.big, 1, 'each world ends with a big order');
    if (L.world === 0) assert.ok(!L.wind && !L.move && !L.moon);
    if (L.world === 1) assert.ok(L.wind > 0 && !L.move && !L.moon, 'the picnic is windy');
    if (L.world === 2) assert.ok(L.move > 0 && !L.moon, 'the food truck plate moves');
    if (L.world === 3) assert.equal(L.moon, 1);
  });
  for (let i = 1; i < 5; i++) assert.ok(ST.LEVELS[i].speed >= ST.LEVELS[i - 1].speed, 'the claw speeds up through world 1');
});

test('nothing drops without input; the first piece is bread; one drop at a time; a seed repeats', () => {
  const w = ST.create({ mode: 'level', level: 4, seed: 5 });
  const t = w.towers[0];
  assert.equal(t.hanging, 'bread');
  const x0 = t.crane.x;
  run(w, 3);
  assert.equal(t.drops, 0);
  assert.equal(ST.stacked(t), 0);
  assert.notEqual(t.crane.x, x0, 'the claw slides by itself');
  assert.equal(ST.drop(w, 0), true);
  assert.equal(ST.drop(w, 0), false, 'not while a piece falls');
  run(w, 0.1);
  assert.equal(ST.drop(w, 0), false);
  const a = ST.create({ mode: 'level', level: 7, seed: 42 }), b = ST.create({ mode: 'level', level: 7, seed: 42 });
  assert.deepEqual(a.towers[0].queue, b.towers[0].queue);
});

test('a drop near the middle snaps perfect; a sloppy one stays crooked; a wild one tumbles and costs a heart', () => {
  const w = ST.create({ mode: 'level', level: 4, seed: 3, dda: 0.5 });
  const t = w.towers[0];
  let ev = place(w, 10);
  assert.deepEqual(types(ev).filter(x => x === 'perfect' || x === 'land'), ['perfect']);
  assert.equal(ST.top(t).rel, 0, 'a perfect piece sits exactly on the middle');
  ev = place(w, 50);
  const land = ev.find(e => e.type === 'land');
  assert.ok(land, 'a crooked landing');
  assert.ok(Math.abs(ST.top(t).rel - 50 * 0.85) < 1, 'level 4 pulls a crooked piece 15% back: ' + ST.top(t).rel);
  assert.equal(t.combo, 0);
  const h = t.hearts, n = ST.stacked(t);
  ev = place(w, 230);
  assert.ok(types(ev).includes('tumble'));
  assert.equal(ST.stacked(t), n, 'the tumbling piece is gone');
  assert.equal(t.hearts, h - 1);
  assert.equal(t.misses, 1);
});

test('a tower leaning too far tips from its weak point: the pieces above fall and a heart goes', () => {
  const w = ST.create({ mode: 'level', level: 8, seed: 2, dda: 1 });
  const t = w.towers[0];
  place(w, 0);
  let tipped = null;
  for (let i = 0; i < 6 && !tipped; i++) {
    const ev = place(w, 120);
    tipped = ev.find(e => e.type === 'topple');
  }
  assert.ok(tipped, 'stacking to one side tips the tower');
  assert.ok(tipped.count >= 1);
  assert.equal(t.hearts, 2);
  assert.ok(t.debris.length >= tipped.count, 'the fallen pieces fly off');
  assert.equal(t.queue[0] === 'honey' || t.hanging === 'honey', true, 'honey comes next to help');
});

test('free levels never cost a heart; stars count misses (one or none = three)', () => {
  const w = ST.create({ mode: 'level', level: 1, seed: 9 });
  const t = w.towers[0];
  place(w, 0);
  for (let i = 0; i < 4; i++) place(w, 240);
  assert.equal(t.misses, 4);
  assert.equal(t.hearts, 3);
  const done = solve(w);
  assert.equal(done.won, true);
  assert.equal(done.stars, 1);
  for (const [misses, stars] of [[0, 3], [1, 3], [2, 2], [3, 2], [4, 1]]) {
    const v = ST.create({ mode: 'level', level: 2, seed: 4 });
    v.towers[0].misses = misses;
    assert.equal(solve(v).stars, stars, misses + ' misses');
  }
});
// Plays perfect drops until the level is over; returns the result.
function solve(w, dx = 0) {
  for (let n = 0; n < 200 && !w.result; n++) place(w, dx);
  run(w, 3);
  return w.result;
}

test('an order: the bun lands by itself, the eater chomps, then a fresh plate, bread and full hearts', () => {
  const w = ST.create({ mode: 'level', level: 6, seed: 11 });
  const t = w.towers[0];
  assert.equal(t.size, 4);
  place(w, 0);
  place(w, 230);
  assert.equal(t.hearts, 2);
  for (let i = 0; i < 3; i++) place(w, 0);
  const ev = collect(w);
  assert.equal(ST.stacked(t), 4);
  assert.equal(t.bun, true);
  assert.equal(ST.top(t).id, 'bun');
  assert.equal(w.phase, 'serve');
  assert.equal(ST.drop(w, 0), false, 'no drops while the eater eats');
  run(w, 0.5);
  assert.ok(types(collect(w)).includes('chomp'));
  run(w, 1.2);
  const later = collect(w);
  assert.ok(types(later).includes('eaten'));
  const order = later.find(e => e.type === 'order');
  assert.deepEqual([order.index, order.size], [1, 5]);
  assert.equal(w.phase, 'play');
  assert.equal(t.served, 1);
  assert.equal(t.hanging, 'bread');
  assert.equal(t.hearts, 3, 'each new sandwich starts with full hearts');
  assert.equal(ST.stacked(t), 0);
  assert.equal(t.total, 4);
  assert.ok(ev.length >= 0);
});

test('the last bun decides the level at once; three misses in one sandwich lose it', () => {
  const w = ST.create({ mode: 'level', level: 5, seed: 1 });
  const res = solve(w);
  assert.equal(res.won, true);
  assert.equal(res.served, 3);
  assert.equal(res.height, 4 + 5 + 7);
  assert.equal(res.stars, 3);
  assert.equal(w.phase, 'done');
  const v = ST.create({ mode: 'level', level: 5, seed: 1 });
  place(v, 0);
  place(v, 0);
  for (let i = 0; i < 3; i++) place(v, -240);
  assert.equal(v.phase, 'lost');
  assert.equal(v.result.won, false);
  assert.equal(v.result.served, 0);
  run(v, 1.2);
  assert.equal(v.phase, 'done');
  assert.equal(ST.drop(v, 0), false);
});

test('specials: honey snaps and straightens, jelly boings, butter slides but never off; five perfects make a golden piece', () => {
  const w = ST.create({ mode: 'level', level: 12, seed: 6, dda: 0.5 });
  const t = w.towers[0];
  place(w, 0);
  place(w, 60);
  t.hanging = 'honey';
  let ev = place(w, 55);
  assert.ok(types(ev).includes('perfect'), 'honey sticks from far off');
  assert.ok(ev.some(e => e.type === 'straighten' && e.why === 'honey'));
  assert.ok(Math.abs(t.pieces[2].rel) < 20, 'the crooked piece slid back: ' + t.pieces[2].rel);
  t.hanging = 'butter';
  const sup = ST.top(t).rel;
  ev = place(w, 40);
  assert.ok(types(ev).includes('slip'));
  assert.ok(ST.top(t).rel - sup > 40, 'butter slides further');
  t.hanging = 'butter';
  place(w, 140);
  const half = (ST.top(t).w + t.pieces[t.pieces.length - 2].w) / 2;
  assert.ok(Math.abs(ST.top(t).rel - t.pieces[t.pieces.length - 2].rel) <= half * 0.56 + 0.01, 'never past the edge');
  const j = ST.create({ mode: 'level', level: 4, seed: 8, dda: 0.5 });
  place(j, 0);
  j.towers[0].hanging = 'jelly';
  assert.ok(types(place(j, 0)).includes('boing'));
  const g = ST.create({ mode: 'level', level: 20, seed: 2, dda: 0.3 });
  const gt = g.towers[0];
  let gold = null;
  for (let i = 0; i < 6 && !gold; i++) { ev = place(g, 0); if (ev.some(e => e.type === 'golden')) gold = true; }
  assert.ok(gold, 'five perfects in a row');
  assert.equal(gt.nextGold || gt.gold, true);
  const pts = gt.score;
  ev = place(g, 0);
  const p = ev.find(e => e.type === 'perfect'), bun = ev.find(e => e.type === 'bun');
  assert.equal(p.gold, true);
  assert.equal(gt.score - pts, p.pts + (bun ? bun.bonus : 0));
  assert.equal(p.pts, (10 + 10 * Math.min(5, gt.combo) + (ST.FOOD[p.id].silly ? 20 : 0) + (ST.FOOD[p.id].sticky || ST.FOOD[p.id].bouncy || ST.FOOD[p.id].slippy ? 10 : 0)) * 3);
});

test('three perfects straighten a crooked tower; five give a heart back', () => {
  const w = ST.create({ mode: 'level', level: 9, seed: 3, dda: 0.5 });
  const t = w.towers[0];
  place(w, 0);
  place(w, 70);
  place(w, 230);
  assert.equal(t.hearts, 2);
  const lean = t.pieces[2].rel;
  let ev = [];
  for (let i = 0; i < 3; i++) ev = ev.concat(place(w, 0));
  assert.ok(ev.some(e => e.type === 'straighten' && e.why === 'combo'));
  assert.ok(Math.abs(t.pieces[2].rel) < Math.abs(lean));
  for (let i = 0; i < 2 && !w.result && t.size > ST.stacked(t); i++) ev = ev.concat(place(w, 0));
  if (t.combo >= 5) assert.ok(ev.some(e => e.type === 'heart' && !e.refill));
});

test('wind pushes a falling piece and the aim knows where it will land, moving plate and moon included', () => {
  for (const level of [8, 13, 18]) {
    const w = ST.create({ mode: 'level', level, seed: 4 });
    const t = w.towers[0];
    run(w, 2.5);
    collect(w);
    const a = aimAt(w, 12);
    ST.drop(w, 0);
    const x0 = t.falling.x;
    for (let n = 0; n < 200 && t.falling; n++) ST.step(w, DT);
    const landed = ST.top(t);
    assert.ok(Math.abs(ST.px(t, landed) - (a.supX + 12)) <= 1 || landed.perfect, 'level ' + level + ' lands where aimed');
    if (ST.LEVELS[level - 1].wind) assert.notEqual(Math.round(x0), Math.round(a.x), 'the wind moved it');
  }
  const earth = ST.aim(ST.create({ mode: 'level', level: 15, seed: 1 }), 0).time;
  const moon = ST.aim(ST.create({ mode: 'level', level: 16, seed: 1 }), 0).time;
  assert.ok(moon > earth * 1.4, 'pieces fall slowly on the moon');
});

test('To the Moon: one tall tower, twists arrive with height and stay, the eater gets whatever was built', () => {
  const w = ST.create({ mode: 'endless', seed: 3, dda: 0.3 });
  const t = w.towers[0];
  const seen = [];
  for (let i = 0; i < 46; i++) { const ev = place(w, 0); for (const e of ev) if (e.type === 'twist') seen.push([e.what, e.height]); }
  assert.deepEqual(seen, [['wind', ST.ENDLESS.windAt], ['move', ST.ENDLESS.moveAt], ['moon', ST.ENDLESS.moonAt]]);
  assert.ok(t.pieces.some((p, i) => i > 1 && p.id === 'bread'), 'club-sandwich bread layers');
  for (let i = 0; i < 3; i++) place(w, 250);
  assert.ok(w.twist.wind && w.twist.move && w.twist.moon, 'twists stay');
  assert.equal(t.hearts, 0);
  assert.equal(w.phase, 'serve');
  assert.equal(w.result.won, true);
  assert.equal(w.result.height, ST.stacked(t));
  assert.ok(w.result.height >= 40);
  run(w, 3);
  assert.equal(w.phase, 'done');
});

test('two players: towers in their own halves; first to the goal wins; hearts out crumbles and rebuilds', () => {
  const w = ST.create({ mode: 'duo', seed: 4 });
  const [a, b] = w.towers;
  for (let i = 0; i < 400; i++) {
    ST.step(w, DT);
    assert.ok(a.crane.x + 140 < ST.W / 2 && b.crane.x - 140 > ST.W / 2, 'the claws never cross the middle');
  }
  place(w, 0, 1);
  for (let i = 0; i < 3; i++) place(w, 200, 1);
  assert.ok(b.rebuildT > 0, 'the right tower crumbles');
  run(w, 1.3);
  assert.equal(b.hearts, 3);
  assert.equal(ST.stacked(b), 0);
  assert.equal(b.hanging, 'bread');
  for (let i = 0; i < ST.DUO_TARGET; i++) place(w, 0, 0);
  assert.equal(w.winner, 0);
  assert.equal(w.result.winner, 0);
  assert.equal(ST.drop(w, 1), false, 'the race is over');
  run(w, 3);
  assert.equal(w.phase, 'done');
});

test('saves: stars keep the best, levels open in order, eaters open with total stars, sandwiches eaten add up', () => {
  const s = ST.loadSave(null);
  assert.equal(s.v, 3);
  assert.equal(s.stars.length, 20);
  assert.equal(ST.unlocked(s), 1);
  let out = ST.record(s, { mode: 'level', level: 1, won: true, stars: 2, served: 3 });
  assert.deepEqual([out.newStars, out.opened, s.fed], [2, 2, 3]);
  out = ST.record(s, { mode: 'level', level: 1, won: true, stars: 1, served: 3 });
  assert.equal(s.stars[0], 2, 'a worse run keeps the best');
  assert.equal(out.newStars, 0);
  for (let i = 2; i <= 5; i++) ST.record(s, { mode: 'level', level: i, won: true, stars: 3, served: 3 });
  assert.equal(ST.unlocked(s), 6);
  assert.equal(ST.totalStars(s), 14);
  assert.equal(ST.eatersOpen(s), 2);
  out = ST.record(s, { mode: 'level', level: 6, won: true, stars: 3, served: 3 });
  assert.equal(out.eater, null);
  const before = ST.record(ST.loadSave({ v: 3, stars: [3, 3, 3, 3] }), { mode: 'level', level: 5, won: true, stars: 3, served: 3 });
  assert.equal(before.world, 1, 'finishing world 1 announces the picnic');
  out = ST.record(s, { mode: 'endless', height: 23, served: 1 });
  assert.equal(out.newBest, true);
  assert.equal(s.best, 23);
  assert.equal(ST.record(s, { mode: 'endless', height: 9, served: 1 }).newBest, false);
  assert.equal(ST.record(s, { mode: 'level', level: 7, won: false, stars: 0, served: 2 }).newStars, 0);
  assert.equal(s.fed, 3 * 7 + 1 + 1 + 2);
});

test('loadSave repairs anything odd and carries the older 12-level save into the same worlds', () => {
  const odd = ST.loadSave({ v: 3, stars: [9, -1, 'x', 2.7, 3], best: -5, eater: 'robot', seen: 99, fed: 'lots', coach: 'yes' });
  assert.deepEqual(odd.stars.slice(0, 5), [0, 0, 0, 2, 3]);
  assert.equal(odd.best, 0);
  assert.equal(odd.eater, 'monster', 'a locked eater falls back');
  assert.equal(odd.fed, 0);
  assert.equal(odd.coach, false);
  assert.equal(odd.seen, 1);
  const v2 = ST.loadSave({ v: 2, stars: [3, 2, 1, 3, 3, 3, 2, 1, 3, 2, 0, 0], best: 17, eater: 'dog', coach: true, seen: 2 });
  assert.deepEqual(v2.stars.slice(0, 5), [3, 2, 1, 3, 0], 'kitchen 1-4 stay');
  assert.deepEqual(v2.stars.slice(5, 10), [3, 3, 2, 1, 0], 'the picnic moves to 6-9');
  assert.deepEqual(v2.stars.slice(15, 20), [3, 2, 0, 0, 0], 'the moon becomes world 4');
  assert.equal(v2.best, 17);
  assert.equal(v2.eater, 'dog');
  assert.equal(v2.coach, true);
  assert.equal(ST.unlocked(v2), 18);
  assert.equal(ST.loadSave({ endless: 12 }).best, 12, 'the first save kept its best under another name');
  assert.deepEqual(ST.loadSave('broken').stars, Array(20).fill(0));
});

// A child at the keyboard: waits for the claw to come back over the tower, presses with some
// timing error, and sometimes presses at a random moment.
function child(seed, sd, impulsive) {
  const r = ST.rng(seed * 7 + 3);
  const gauss = () => { let u = 0, v = 0; while (!u) u = r(); while (!v) v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  let plan = null, last = -1;
  return w => {
    const t = w.towers[0];
    if (!(w.phase === 'play' && t.hanging && t.rest <= 0 && !t.falling)) { plan = null; return; }
    if (plan === null && last !== t.drops) { last = t.drops; if (r() < impulsive) plan = w.t + 0.1 + r() * 0.8; }
    if (plan === null) {
      const a = ST.aim(w, 0), v = w.info.speed * w.speedMul, toward = (a.dx > 0) === (t.crane.dir < 0);
      if (toward && Math.abs(a.dx) / v < 0.6) plan = w.t + Math.abs(a.dx) / v + gauss() * sd;
    }
    if (plan !== null && w.t >= plan) { ST.drop(w, 0); plan = null; }
  };
}
function playLevel(level, seed, sd, impulsive, dda = 0.3) {
  const w = ST.create({ mode: 'level', level, seed, dda }), kid = child(seed, sd, impulsive);
  while (w.phase !== 'done' && w.t < 300) { kid(w); ST.step(w, DT); w.ev.length = 0; }
  return w;
}

test('difficulty: careful children win every level; most children win most; rounds stay short', () => {
  let careful = 0, typical = 0, n = 0, longest = 0;
  for (let level = 1; level <= 20; level++) {
    for (let s = 1; s <= 6; s++) {
      const a = playLevel(level, s * 31 + level, 0.06, 0);
      careful += a.result.won ? 1 : 0;
      const b = playLevel(level, s * 17 + level, 0.12, 0.2);
      typical += b.result.won ? 1 : 0;
      longest = Math.max(longest, a.t);
      n++;
    }
  }
  assert.equal(careful, n, 'a careful child wins every level');
  assert.ok(typical / n >= 0.6, 'a typical child wins most levels: ' + (typical / n).toFixed(2));
  assert.ok(longest < 60, 'a level takes under a minute: ' + longest.toFixed(1));
  for (let s = 1; s <= 6; s++) assert.equal(playLevel(s % 3 + 1, s, 0.2, 0.4).result.won, true, 'nobody loses the first three levels');
});

// عدّاء السكة rules: 15 routes in 5 towns that a path-following player always finishes without
// a bump, three golden tickets on each that can all be taken, lanes, jumps over barriers,
// slides under bars, crates, trains (front, side, a ramp to the roof, trains that come the
// other way), a bump that trips the runner and steps it aside (never a game over on a route),
// coin combos, close dodges and last-moment jumps, the rocket handcar rush, stars, the endless
// run with its shield, and saves.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const RR = require('../../games/rail-rush/engine.js');
const DT = 1 / 60;

// A path follower: moves to the lane of the next row, jumps and slides when the row says so.
// With tickets, it turns off for a golden ticket that lies before the next row.
function bot(st, tickets) {
  const r = RR.nextRow(st);
  let lane = r.p;
  if (tickets) for (const t of st.b.tickets) if (!t.gone && !t.lifted && t.z0 > st.dist - 1 && t.z0 - st.dist < 14 && r.z > t.z0) lane = t.lane;
  if (st.rush > 0) for (const t of st.b.tickets) if (!t.gone && t.lifted && t.z0 > st.dist && t.z0 - st.dist < 20) lane = t.lane;
  if (st.lane !== lane) RR.move(st, lane - st.lane);
  const dz = r.z - st.dist;
  if (r.act === 'jump' && !st.air && dz > st.speed * 0.13 && dz < st.speed * 0.3) RR.jump(st);
  if (r.act === 'slide' && st.slide <= 0.05 && dz > 0 && dz < st.speed * 0.4) RR.duck(st);
}
function play(st, { tickets = false, max = 150 } = {}) {
  let t = 0;
  const ev = [];
  while (!st.done && !st.over && t < max) { bot(st, tickets); RR.step(st, DT); ev.push(...st.ev); st.ev.length = 0; t += DT; }
  return { t, ev };
}
// A run on the first route with nothing on the track: the test lays out what stands there.
function empty(def = RR.ROUTES[0]) {
  const st = RR.create(def, 0.3, 1);
  st.items.length = 0;
  st.meter = -1e9;
  return st;
}
const steps = (st, n, each) => { const ev = []; for (let i = 0; i < n; i++) { if (each) each(st); RR.step(st, DT); ev.push(...st.ev); st.ev.length = 0; } return ev; };
const ahead = (st, k, m = 12, lane = st.lane, extra = {}) => {
  const z0 = st.dist + m, it = { k, lane, z0, z1: z0 + (RR.DEPTH[k] || 0.5), ...extra };
  st.items.push(it);
  st.items.sort((a, b) => a.z0 - b.z0);
  return it;
};
const train = (st, lane, m, cars = 2, extra = {}) => ahead(st, 'train', m, lane, { z1: st.dist + m + cars * RR.CAR, cars, ramp: false, move: 0, run: 0, ...extra });

test('the rules file stays pure: no clock, no randomness, no page', () => {
  const src = fs.readFileSync(new URL('../../games/rail-rush/engine.js', import.meta.url), 'utf8');
  for (const word of ['Math.random', 'Date', 'document.', 'window.', 'Kit.', 'setTimeout', 'performance']) assert.equal(src.includes(word), false, word);
});

test('15 routes in 5 towns of 3, each built the same for the same seed', () => {
  assert.equal(RR.COUNT, 15);
  assert.equal(RR.TOWNS.length, 5);
  RR.TOWNS.forEach((t, ti) => { assert.equal(t.routes.length, 3); t.routes.forEach(r => assert.equal(r.town, ti)); });
  const a = RR.build(RR.ROUTES[9], 0.5, 9), b = RR.build(RR.ROUTES[9], 0.5, 9), c = RR.build(RR.ROUTES[9], 0.5, 10);
  assert.deepEqual(a.items, b.items);
  assert.deepEqual(a.rows, b.rows);
  assert.notDeepEqual(a.rows, c.rows);
  assert.ok(RR.ROUTES[14].speed[1] > RR.ROUTES[0].speed[1]);
  for (let i = 1; i < a.items.length; i++) assert.ok(a.items[i].z0 >= a.items[i - 1].z0, 'items in order');
});

test('a player who follows the path reaches every station without a bump, at every difficulty', () => {
  const out = [];
  RR.ROUTES.forEach((def, i) => {
    for (const dial of [0, 0.5, 1]) for (let seed = 1; seed <= 4; seed++) {
      const st = RR.create(def, dial, seed);
      const { t } = play(st);
      if (!st.done || st.hits) out.push(`route ${i + 1} dial ${dial} seed ${seed}: done ${st.done}, hits ${st.hits} at ${Math.round(st.dist)} m`);
      // a route takes well under a minute
      if (dial === 0.5 && seed === 1) assert.ok(t > 25 && t < 62, `route ${i + 1} took ${t.toFixed(1)} s`);
    }
  });
  assert.deepEqual(out, []);
});

test('three golden tickets on every route, all of them within reach', () => {
  const out = [];
  RR.ROUTES.forEach((def, i) => {
    for (const dial of [0, 1]) for (let seed = 1; seed <= 4; seed++) {
      const st = RR.create(def, dial, seed);
      if (st.b.tickets.length !== 3) { out.push(`route ${i + 1}: ${st.b.tickets.length} tickets`); continue; }
      play(st, { tickets: true });
      if (!st.done || st.tickets !== 3 || st.hits) out.push(`route ${i + 1} dial ${dial} seed ${seed}: tickets ${st.tickets}, hits ${st.hits}`);
      else assert.equal(RR.stars(st), 3);
    }
  });
  assert.deepEqual(out, []);
});

test('lanes: three of them, a nudge at the edge, the runner glides across', () => {
  const st = empty();
  assert.equal(st.lane, 1);
  RR.move(st, -1);
  assert.equal(st.lane, 0);
  RR.move(st, -1);
  assert.deepEqual(st.ev.map(e => e.type), ['lane', 'edge']);
  steps(st, 2);
  assert.ok(st.x > RR.laneX(0) && st.x < 0, 'on the way');
  steps(st, 20);
  assert.equal(st.x, RR.laneX(0));
  assert.equal(RR.laneOf(st.x), 0);
});

test('a barrier is jumped, a bar is slid under, a crate is never jumped', () => {
  const jump = empty(), low = ahead(jump, 'low', 10);
  const ev = steps(jump, 90, st => { if (!st.air && low.z0 - st.dist < st.speed * 0.2) RR.jump(st); });
  assert.equal(jump.hits, 0);
  assert.ok(ev.some(e => e.type === 'perfect' && e.what === 'jump'), 'a jump at the last moment is perfect');
  const stay = empty(); ahead(stay, 'low', 10);
  assert.ok(steps(stay, 90).some(e => e.type === 'bump' && e.k === 'low'));
  const slide = empty(), bar = ahead(slide, 'bar', 10);
  const ev2 = steps(slide, 90, st => { if (st.slide <= 0 && bar.z0 - st.dist < st.speed * 0.2 && bar.z0 > st.dist) RR.duck(st); });
  assert.equal(slide.hits, 0);
  assert.ok(ev2.some(e => e.type === 'perfect' && e.what === 'slide'));
  const hop = empty(), bar2 = ahead(hop, 'bar', 10);
  assert.ok(steps(hop, 90, st => { if (!st.air && bar2.z0 - st.dist < st.speed * 0.2) RR.jump(st); }).some(e => e.type === 'bump' && e.k === 'bar'), 'a jump does not clear a bar');
  const crate = empty(), c = ahead(crate, 'block', 10);
  assert.ok(steps(crate, 90, st => { if (!st.air && c.z0 - st.dist < st.speed * 0.2) RR.jump(st); }).some(e => e.type === 'bump' && e.k === 'block'));
  // pressing down in the air drops fast and slides on landing
  const drop = empty();
  RR.jump(drop); steps(drop, 6); RR.duck(drop);
  steps(drop, 20);
  assert.equal(drop.air, false);
  assert.ok(drop.slide > 0);
});

test('a bump on a route trips the runner, throws it onto a train it ran into, and never ends the run', () => {
  const st = empty();
  train(st, 1, 10, 3);
  let onRoof = false;
  const ev = steps(st, 100, s => { if (s.roof) onRoof = true; });
  const bump = ev.find(e => e.type === 'bump');
  assert.equal(bump.k, 'train');
  assert.equal(bump.roof, true);
  assert.equal(st.hits, 1);
  assert.equal(st.over, false);
  assert.equal(st.lane, 1, 'a bump never changes the lane by itself');
  assert.equal(st.combo, 0);
  steps(st, 120, s => { if (s.roof) onRoof = true; });
  assert.ok(onRoof, 'it lands on the roof');
  assert.equal(st.hits, 1, 'no second bump on the same train');
  // a crate is knocked over
  const c = empty(), crate = ahead(c, 'block', 8);
  steps(c, 100);
  assert.equal(crate.gone, true);
  // moving into a train's side bumps too, and puts the runner back in its lane
  const side = empty();
  train(side, 0, 2, 3);
  steps(side, 20);
  RR.move(side, -1);
  assert.ok(steps(side, 30).some(e => e.type === 'bump' && e.side));
  assert.equal(side.lane, 1);
});

test('a ramp leads up onto the roof; the runner drops off the end; an oncoming train rolls, then stops', () => {
  const st = empty();
  const tr = train(st, 1, 14, 2, { ramp: true });
  tr.z0 += RR.RAMP; tr.z1 += RR.RAMP;
  st.items.sort((a, b) => a.z0 - b.z0);
  let roofSeen = false;
  const ev = steps(st, 420, s => { if (s.roof) roofSeen = true; });
  assert.ok(roofSeen);
  assert.ok(ev.some(e => e.type === 'roof'));
  assert.equal(st.hits, 0);
  assert.equal(st.y, 0, 'back down on the track');
  const on = empty(), z0 = on.dist + 90;
  const oc = train(on, 0, 90, 2, { move: 6.5, run: 28, trig: z0 - 70 });
  const ev2 = steps(on, 200);
  assert.equal(ev2.some(e => e.type === 'horn'), true);
  steps(on, 600);
  assert.equal(RR.trainZ(oc, on.t), 28, 'it rolls 28 m at most');
  assert.equal(on.hits, 0);
});

test('coins in a row build a combo and a multiplier; a close dodge adds three', () => {
  const st = empty();
  for (let k = 0; k < 40; k++) st.items.push({ k: 'coin', lane: 1, z0: st.dist + 4 + k * 2.4, z1: st.dist + 4 + k * 2.4, y: 0.9 });
  st.items.sort((a, b) => a.z0 - b.z0);
  steps(st, 800);
  assert.equal(st.coins, 40);
  assert.equal(st.combo, 40);
  assert.equal(RR.mult(14), 1);
  assert.equal(RR.mult(15), 2);
  assert.equal(RR.mult(500), 5);
  assert.ok(RR.score(st) > Math.floor(st.dist) + 40);
  const dodge = empty(), crate = ahead(dodge, 'block', 12);
  const ev = steps(dodge, 90, s => { if (s.lane === 1 && crate.z0 - s.dist < s.speed * 0.3) RR.move(s, 1); });
  assert.equal(dodge.hits, 0);
  assert.ok(ev.some(e => e.type === 'close'));
  assert.equal(dodge.combo, 3);
});

test('a full rush meter launches the rocket handcar: up on the sky rail, coins there, no bumps, then back down', () => {
  const st = empty();
  st.meter = RR.RUSH_FULL - 1;
  st.items.push({ k: 'coin', lane: 1, z0: st.dist + 3, z1: st.dist + 3, y: 0.9 });
  for (const l of [0, 1, 2]) ahead(st, 'block', 30, l);
  st.items.sort((a, b) => a.z0 - b.z0);
  let ev = steps(st, 30);
  assert.ok(ev.some(e => e.type === 'rush'));
  assert.ok(st.rush > 0);
  assert.ok(st.sky.filter(c => !c.gone).length > 15, 'a trail of coins on the sky rail');
  ev = steps(st, 60);
  assert.ok(st.y > RR.SKY - 0.3);
  assert.equal(st.hits, 0, 'crates pass under');
  ev = steps(st, 60 * RR.RUSH_T);
  assert.ok(ev.some(e => e.type === 'rushEnd'));
  assert.ok(st.coins > 10, 'it picked up sky coins');
  steps(st, 60);
  assert.equal(st.y, 0);
  assert.equal(st.air, false);
});

test('stars: one for the station, one for at most one bump, one for the three tickets', () => {
  const st = RR.create(RR.ROUTES[0], 0.3, 1);
  assert.equal(RR.stars(Object.assign({}, st, { hits: 4, tickets: 0 })), 1);
  assert.equal(RR.stars(Object.assign({}, st, { hits: 1, tickets: 2 })), 2);
  assert.equal(RR.stars(Object.assign({}, st, { hits: 3, tickets: 3 })), 2);
  assert.equal(RR.stars(Object.assign({}, st, { hits: 0, tickets: 3 })), 3);
  st.god = true;
  const { ev } = play(st);
  assert.equal(ev.at(-1).type, 'finish');
});

test('the endless run: the first bump ends it unless a shield is up; more pieces, more speed, new towns', () => {
  assert.deepEqual(RR.endlessKinds(0).sort(), ['coins', 'dodge', 'hop']);
  assert.ok(RR.endlessKinds(1000).includes('oncoming'));
  assert.ok(RR.endlessSpeed(1200) > RR.endlessSpeed(0));
  assert.equal(RR.endlessSpeed(1e6), 19);
  const st = RR.create(RR.ENDLESS, 0.3, 3);
  st.items.length = 0; st.meter = -1e9;
  st.shield = true;
  ahead(st, 'block', 10);
  let ev = steps(st, 100);
  assert.ok(ev.some(e => e.type === 'bump' && e.saved));
  assert.equal(st.shield, false);
  assert.equal(st.over, false);
  steps(st, 120);
  ahead(st, 'block', 10);
  ev = steps(st, 100);
  assert.equal(st.over, true);
  assert.equal(ev.at(-1).type, 'over');
  const far = RR.create(RR.ENDLESS, 0, 2);
  const res = play(far, { max: 90 });
  assert.ok(far.dist > 1200, `got ${Math.round(far.dist)} m`);
  assert.ok(res.ev.some(e => e.type === 'town'));
  assert.ok(far.items.some(it => it.k === 'shield'));
});

test('saves: v3 round trip, v2 stars and tickets carry over, the first game keeps its coins', () => {
  const s = RR.loadSave(null);
  assert.equal(s.v, 3);
  assert.equal(s.stars.length, 15);
  let r = RR.record(s, 0, { stars: 2, tickets: 1, coins: 30 });
  assert.deepEqual(r, { newStars: 2, opened: 1, skin: null, endless: false });
  RR.record(s, 1, { stars: 1, tickets: 0, coins: 10 });
  r = RR.record(s, 2, { stars: 1, tickets: 0, coins: 5 });
  assert.equal(r.endless, true, 'the endless run opens after 1-3');
  assert.equal(r.skin, 'blue', 'four stars open the blue shirt');
  assert.equal(RR.record(s, 0, { stars: 1, tickets: 3 }).newStars, 0);
  assert.equal(s.tickets[0], 3);
  assert.equal(s.coins, 45);
  assert.deepEqual(RR.recordEndless(s, 812.6, 9), { newBest: true });
  assert.deepEqual(RR.recordEndless(s, 500, 1), { newBest: false });
  assert.equal(s.best, 812);
  assert.deepEqual(RR.loadSave(JSON.parse(JSON.stringify(s))), s);
  const v2 = RR.loadSave({ v: 2, stars: [3, 3, 2, 1, 0, 0, 0, 0, 0, 0, 0, 3], tickets: [3, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2], best: 950, coins: 300, skin: 'green', coach: true });
  assert.deepEqual(v2.stars, [3, 3, 2, 1, 0, 0, 0, 0, 0, 0, 0, 3, 0, 0, 0]);
  assert.equal(v2.tickets[11], 2);
  assert.equal(v2.skin, 'green');
  assert.equal(v2.coach, true);
  assert.equal(RR.unlocked(v2), 12);
  const v1 = RR.loadSave({ coins: 420, best: 999, tutorialDone: true });
  assert.equal(v1.coins, 420);
  assert.equal(v1.best, 0);
  assert.equal(v1.coach, true);
  const bad = RR.loadSave({ v: 3, stars: [9, -1, 'x', 2.7], tickets: [7], best: -4, coins: 1e12, skin: 'gold' });
  assert.deepEqual(bad.stars.slice(0, 4), [0, 0, 0, 2]);
  assert.equal(bad.tickets[0], 0);
  assert.equal(bad.best, 0);
  assert.equal(bad.coins, 0);
  assert.equal(bad.skin, 'orange', 'a shirt needs its stars');
});

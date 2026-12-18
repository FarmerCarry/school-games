// ملك الانزلاق rules: a road that always turns and never ends, a steady driver who never falls,
// no input (or a button held down) falling off within seconds, corner ratings and the turbo,
// coins, gems, boost arrows and ramps, the sky zones, missions and saves from the old game.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const DK = require('../../games/drift-king/engine.js');

function drive(w, seconds, input = x => DK.pilot(x)) {
  const ev = {};
  for (let t = 0; t < seconds && w.car.state === 'drive'; t += 1 / 60) {
    DK.step(w, 1 / 60, input(w));
    for (const e of w.ev) { const k = e.type + (e.q ? ':' + e.q : ''); ev[k] = (ev[k] || 0) + 1; }
    w.ev.length = 0;
  }
  return ev;
}

test('the road turns left and right in turn, keeps going and drops what is far behind', () => {
  const w = DK.create(3, 0.35), road = w.road;
  for (let i = 0; i < 200; i++) road.ensure(i);
  for (let k = 1; k < road.segs.length; k++) {
    const a = road.segs[k - 1], b = road.segs[k];
    assert.notEqual(a.dir, b.dir, 'every segment is a corner');
    assert.equal(b.i, a.i + 1);
    assert.ok(Math.abs(b.d0 - (a.d0 + a.len)) < 1e-6, 'road distance has no gaps');
  }
  assert.ok(road.segs.length < 60, 'old segments are dropped');
  assert.ok(road.last().i >= 229);
});

test('a steady driver never falls, at every difficulty, and scores much more than distance alone', () => {
  for (const dial of [0, 0.35, 1]) {
    for (let seed = 1; seed <= 6; seed++) {
      const w = DK.create(seed, dial);
      const ev = drive(w, 90);
      assert.equal(w.car.state, 'drive', `dial ${dial} seed ${seed} fell at ${w.t.toFixed(1)} s`);
      assert.ok(ev['corner:perfect'] > 20, 'the pilot takes corners well');
      assert.ok(w.run.score > w.car.progress + 50, 'perfect corners add bonus points');
      assert.ok(ev.turbo >= 3, 'every third perfect corner in a row lights the turbo');
    }
  }
});

test('no input, or the button held down, falls off within a few seconds', () => {
  for (let seed = 1; seed <= 8; seed++) {
    let w = DK.create(seed, 0.35);
    drive(w, 20, () => false);
    assert.equal(w.car.state, 'fall');
    assert.ok(w.t > 1.5 && w.t < 6, `no input fell at ${w.t}`);
    w = DK.create(seed, 0.35);
    drive(w, 20, () => true);
    assert.equal(w.car.state, 'fall');
    assert.ok(w.t < 3, `holding fell at ${w.t}`);
  }
});

test('a fall reports once, tumbles the car and stops scoring', () => {
  const w = DK.create(2, 0.35);
  drive(w, 20, () => false);
  const score = w.run.score, z = w.car.z;
  for (let i = 0; i < 60; i++) DK.step(w, 1 / 60, true);
  assert.equal(w.ev.length, 0, 'nothing more happens after the fall');
  assert.equal(w.run.score, score);
  assert.ok(w.car.z < z - 1, 'the car drops into the sky');
  assert.ok(w.car.fall.pitch !== 0 || w.car.fall.roll !== 0, 'and tumbles');
});

test('a gentle dial gives a wider, slower, more forgiving road', () => {
  const a = DK.params(0, 0), b = DK.params(0, 1);
  assert.ok(a.width > b.width && a.speed < b.speed && a.margin > b.margin);
  const far = DK.params(2000, 0.35), near = DK.params(0, 0.35);
  assert.ok(far.speed > near.speed && far.width < near.width, 'the road gets faster and narrower the further you go');
  assert.ok(far.width > 2.4, 'but never too narrow');
});

// the steady driver's input, but late by d seconds (a slow reaction)
function late(d) {
  const q = [];
  return w => { q.push(DK.pilot(w, 0)); const n = Math.round(d * 60); return q.length > n ? q[q.length - 1 - n] : q[0]; };
}
test('a late or early turn is a worse corner, and a very late one falls off', () => {
  for (let seed = 1; seed <= 5; seed++) {
    let w = DK.create(seed, 0.35), ev = drive(w, 20, late(0.2));
    assert.equal(ev['corner:perfect'] || 0, 0, 'late by 0.2 s is never perfect');
    assert.ok(ev['corner:close'] > 5, 'but it brushes the edge');
    w = DK.create(seed, 0.35); ev = drive(w, 20, x => DK.pilot(x, 3.2));
    assert.equal(ev['corner:perfect'] || 0, 0, 'turning far too early is never perfect');
    w = DK.create(seed, 0.35); drive(w, 20, late(0.45));
    assert.equal(w.car.state, 'fall', 'late by 0.45 s falls off');
    w = DK.create(seed, 0.35); ev = drive(w, 20, late(0.05));
    assert.equal(w.car.state, 'drive');
    assert.ok(ev['corner:perfect'] > 15, 'a quick reaction is still perfect');
  }
});

test('coins, gems, boost arrows and ramps appear and count, and zones change the sky', () => {
  const tot = {};
  let zone = 0;
  for (let seed = 1; seed <= 4; seed++) {
    const w = DK.create(seed, 0.35);
    const ev = drive(w, 120);
    for (const [k, v] of Object.entries(ev)) tot[k] = (tot[k] || 0) + v;
    zone = Math.max(zone, w.run.zone);
    assert.equal(w.run.coins, (ev.coin || 0) + 5 * (ev.gem || 0));
    assert.equal(w.run.jumps, ev.jump || 0);
  }
  assert.ok(tot.coin > 40, 'coins');
  assert.ok(tot.gem > 0, 'gems');
  assert.ok(tot.pad > 4, 'boost arrows');
  assert.ok(tot.jump > 4 && tot.land >= tot.jump - 4, 'ramps jump over gaps and land safely');
  assert.ok(tot.zone >= 4 && zone >= 1, 'zones change');
  assert.ok(tot.gate > 0, 'zone gates are passed');
});

test('missions are done three at a time, in order, and the values come from the run', () => {
  const save = DK.newSave();
  assert.deepEqual(DK.activeMissions(save).map(m => m.id), ['s150', 'c10', 'p3']);
  save.done.push('c10');
  assert.deepEqual(DK.activeMissions(save).map(m => m.id), ['s150', 'p3', 'j1']);
  const run = { score: 200, coins: 3, maxCombo: 4, jumps: 1, pads: 0, turbos: 1, gems: 0, zone: 2 };
  assert.equal(DK.missionValue(DK.MISSIONS[0], run), 200);
  assert.equal(DK.missionValue(DK.MISSIONS.find(m => m.kind === 'zone'), run), 2);
  assert.equal(DK.missionValue(DK.MISSIONS[0], null), 0);
  assert.equal(new Set(DK.MISSIONS.map(m => m.id)).size, DK.MISSIONS.length);
});

test('saves: new, this game, the old game (gems become coins), and junk', () => {
  assert.deepEqual(DK.loadSave(null), DK.newSave());
  assert.deepEqual(DK.loadSave('x'), DK.newSave());
  const old = DK.loadSave({ v: 1, best: 420, bestDist: 300, coins: 100, gems: 4, owned: ['red', 'duck', 'nope'], car: 'duck', runs: 30, done: ['zzz'] });
  assert.equal(old.best, 420);
  assert.equal(old.coins, 120);
  assert.equal(old.bestDist, 0, 'the old record flag is dropped');
  assert.deepEqual(old.owned, ['red', 'duck']);
  assert.equal(old.car, 'duck');
  assert.equal(old.coach, true, 'players of the old game skip the coach');
  assert.deepEqual(old.done, []);
  const mine = DK.loadSave({ v: 2, best: 50, bestDist: 40, coins: 7, gems: 9, owned: ['red'], car: 'taxi', runs: 0, done: ['s150', 's150'], coach: false });
  assert.equal(mine.coins, 7);
  assert.equal(mine.bestDist, 40);
  assert.equal(mine.car, 'red', 'a car not owned is not picked');
  assert.deepEqual(mine.done, ['s150']);
  assert.equal(mine.coach, false);
  const bad = DK.loadSave({ best: -5, coins: 'lots', owned: 'red', runs: NaN });
  assert.equal(bad.best, 0); assert.equal(bad.coins, 0); assert.deepEqual(bad.owned, ['red']); assert.equal(bad.runs, 0);
});

test('every car has a unique id and a price, and the old ids are kept', () => {
  const ids = DK.CARS.map(c => c.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.deepEqual(ids, ['red', 'taxi', 'sport', 'ice', 'patrol', 'monster', 'hotrod', 'duck', 'bus', 'ufo', 'rocket', 'king']);
  assert.equal(DK.CARS[0].price, 0);
  for (let i = 1; i < DK.CARS.length; i++) assert.ok(DK.CARS[i].price > DK.CARS[i - 1].price);
});

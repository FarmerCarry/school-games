// عدّاء السكة rules: jump barriers, slide under bars, change lane round blocks and trains,
// run up a ramp onto a roof, trains that come the other way, three hearts (a hit steps the
// runner aside), three golden tickets on every route, stars, the endless run, every route
// finishable by a simple player, and saves.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const RR = require('../../games/rail-rush/engine.js');

// A run with no rows of its own: the test lays out what stands on the track.
function bare(items = [], def = RR.ROUTES[0]) {
  const st = RR.create(def, 0.3, 1);
  st.items.length = 0;
  for (const it of items) st.items.push(Object.assign({ z1: it.z0 + (it.k === 'train' ? (it.cars || 1) * RR.CAR : 0.5), cars: 1, move: 0 }, it));
  st.items.sort((a, b) => a.z0 - b.z0);
  st.b.items = st.items;
  return st;
}
function run(st, seconds, each) {
  const evs = [];
  for (let f = 0; f < seconds * 60 && !st.done && !st.over; f++) { if (each) each(st); RR.step(st, 1 / 60); evs.push(...st.ev); st.ev.length = 0; }
  return evs;
}
const until = (st, z) => { for (let f = 0; f < 60 * 400 && st.dist < z; f++) { RR.step(st, 1 / 60); st.ev.length = 0; } };

// A simple player: looks a little ahead, jumps barriers, slides under bars, changes lane
// round blocks and trains (or keeps to a lane with a ramp), and minds oncoming trains.
function bot(st) {
  const z = st.dist, look = st.speed * 0.6 + 3;
  const rampAhead = lane => st.items.some(it => it.k === 'ramp' && it.lane === lane && !it.gone && it.z1 > z && it.z0 < z + look + 8);
  const danger = lane => {
    for (let i = st.next; i < st.items.length; i++) {
      const it = st.items[i];
      if (it.z0 > z + look + 30) break;
      if (it.gone || it.lane !== lane) continue;
      if (it.k === 'train' && it.rolling) return it;
      if (it.z0 > z + look + 6) continue;
      if (['barrier', 'bar', 'block', 'train'].includes(it.k) && it.z1 > z - 0.5 && it.z0 < z + look) {
        if (it.k === 'train' && !it.move && ((st.y >= RR.TRAIN_H - 0.3 && st.lane === lane) || rampAhead(lane))) continue;
        return it;
      }
    }
    return null;
  };
  const d = danger(st.lane);
  if (!d) return;
  if (d.k === 'barrier' && d.z0 - z < st.speed * 0.32 + 0.5) { RR.jump(st); return; }
  if (d.k === 'bar' && d.z0 - z < st.speed * 0.3 + 0.5) { if (st.slide <= 0.1) RR.duck(st); return; }
  if (d.k === 'block' || d.k === 'train') {
    const order = [-1, 0, 1].filter(l => l !== st.lane).sort((a, b) => Math.abs(a - st.lane) - Math.abs(b - st.lane));
    for (const to of order) if (!danger(to)) { RR.move(st, Math.sign(to - st.lane)); return; }
    for (const to of order) { const dd = danger(to); if (dd && (dd.k === 'barrier' || dd.k === 'bar')) { RR.move(st, Math.sign(to - st.lane)); return; } }
  }
}

test('twelve routes in four towns, short at first, each the same for the same seed', () => {
  assert.equal(RR.COUNT, 12);
  assert.equal(RR.TOWNS.length, 4);
  assert.ok(RR.ROUTES[0].len <= 360, 'the first route takes well under a minute');
  for (let i = 1; i < RR.COUNT; i++) if (i % RR.PER) assert.ok(RR.ROUTES[i].len > RR.ROUTES[i - 1].len, 'routes grow longer in a town');
  assert.ok(RR.ROUTES[RR.COUNT - 1].len > RR.ROUTES[RR.PER - 1].len, 'the big city is the longest');
  const a = RR.build(RR.ROUTES[4], 0.3, 7).items.map(it => it.k + it.lane + it.z0.toFixed(2));
  const b = RR.build(RR.ROUTES[4], 0.3, 7).items.map(it => it.k + it.lane + it.z0.toFixed(2));
  assert.deepEqual(a, b);
  assert.notDeepEqual(a, RR.build(RR.ROUTES[4], 0.3, 8).items.map(it => it.k + it.lane + it.z0.toFixed(2)));
  // the first town brings things in one at a time: no trains on 1-1, no bars before 1-3
  const kinds = i => new Set(RR.build(RR.ROUTES[i], 0.3, 3).items.map(it => it.k));
  assert.equal(kinds(0).has('train'), false);
  assert.equal(kinds(1).has('bar'), false);
  assert.ok(kinds(3).has('ramp'), 'the harbour brings ramps');
});

test('every route holds three golden tickets and starts with time to get going', () => {
  for (const dial of [0, 0.3, 0.8, 1]) for (let seed = 1; seed <= 25; seed++) RR.ROUTES.forEach((def, i) => {
    const items = RR.build(def, dial, seed).items;
    assert.equal(items.filter(it => it.k === 'ticket').length, 3, `route ${i + 1} seed ${seed}`);
    const first = items.find(it => ['barrier', 'bar', 'block', 'train'].includes(it.k));
    assert.ok(first.z0 >= 40, 'the first obstacle stands at least 40 m out');
    assert.ok(items.every(it => !def.len || it.z0 < def.len), 'nothing stands past the station');
  });
});

test('jump over a barrier, slide under a bar; running into either costs a heart', () => {
  let st = bare([{ k: 'barrier', lane: 0, z0: 30 }]);
  run(st, 6, s => { if (s.dist > 30 - s.speed * 0.32 && !s.air && s.dist < 30) RR.jump(s); });
  assert.equal(st.hits, 0, 'jumped over');
  st = bare([{ k: 'barrier', lane: 0, z0: 30 }]);
  let evs = run(st, 6);
  assert.equal(st.hits, 1);
  assert.equal(st.hearts, RR.HEARTS - 1);
  assert.ok(evs.some(e => e.type === 'hit' && e.k === 'barrier'));
  st = bare([{ k: 'bar', lane: 0, z0: 30 }]);
  run(st, 6, s => { if (s.dist > 30 - s.speed * 0.3 && s.slide <= 0 && s.dist < 30) RR.duck(s); });
  assert.equal(st.hits, 0, 'slid under');
  st = bare([{ k: 'bar', lane: 0, z0: 30 }]);
  run(st, 6);
  assert.equal(st.hits, 1);
  // a jump over a bar hits it too: the bar is for sliding
  st = bare([{ k: 'bar', lane: 0, z0: 30 }]);
  run(st, 6, s => { if (s.dist > 29 && s.dist < 30 && !s.air) RR.jump(s); });
  assert.equal(st.hits, 1);
});

test('a hit gives a moment to recover: no second hit, a slower runner, a step aside from a train', () => {
  const st = bare([{ k: 'train', lane: 0, z0: 30, cars: 2 }, { k: 'barrier', lane: 0, z0: 31 }]);
  const evs = run(st, 4);
  const hit = evs.find(e => e.type === 'hit');
  assert.equal(hit.k, 'train');
  assert.notEqual(st.lane, 0, 'stepped aside to a free lane');
  assert.equal(st.hits, 1, 'the barrier behind it did not count');
  assert.equal(st.over, false);
});

test('three hits end the run; a shield takes one; the god flag takes none', () => {
  let st = bare([30, 80, 130].map(z => ({ k: 'barrier', lane: 0, z0: z })));
  let evs = run(st, 30);
  assert.equal(st.over, true);
  assert.equal(st.hearts, 0);
  assert.ok(evs.some(e => e.type === 'over'));
  st = bare([{ k: 'shield', lane: 0, z0: 20, y: 1 }, { k: 'barrier', lane: 0, z0: 40 }]);
  evs = run(st, 8);
  assert.ok(evs.some(e => e.type === 'power' && e.k === 'shield'));
  assert.ok(evs.some(e => e.type === 'shield'));
  assert.equal(st.hits, 0);
  st = bare([30, 80, 130].map(z => ({ k: 'barrier', lane: 0, z0: z })));
  st.god = true;
  run(st, 30);
  assert.equal(st.hits, 0);
});

test('change lane round a block; a train beside the runner blocks a lane change', () => {
  let st = bare([{ k: 'block', lane: 0, z0: 30 }]);
  run(st, 0.5);
  assert.equal(RR.move(st, 1), true);
  run(st, 6);
  assert.equal(st.hits, 0);
  st = bare([{ k: 'train', lane: 1, z0: 10, cars: 3 }]);
  until(st, 20);
  st.ev.length = 0;
  assert.equal(RR.move(st, 1), false);
  assert.equal(st.ev[0].type, 'bump');
  assert.equal(st.lane, 0);
  assert.equal(RR.move(st, -1), true);
  st.ev.length = 0;
  assert.equal(RR.move(st, -1), false, 'no lane past the edge');
  assert.equal(st.ev[0].type, 'edge');
});

test('a ramp carries the runner up onto the roof of a train and off its far end', () => {
  const st = bare([{ k: 'ramp', lane: 0, z0: 30 - RR.RAMP, z1: 30 }, { k: 'train', lane: 0, z0: 30, cars: 2 }]);
  until(st, 31);
  assert.ok(st.y > RR.TRAIN_H - 0.2, 'on the roof');
  run(st, 1.5);
  assert.equal(st.hits, 0);
  until(st, 30 + 2 * RR.CAR + 6);
  assert.ok(st.y < 0.01, 'back on the track');
  assert.equal(st.hits, 0);
});

test('a train coming the other way starts rolling when the runner is near and hits even from the side', () => {
  const st = bare([{ k: 'train', lane: 0, z0: 120, cars: 2, move: 6.5 }]);
  run(st, 1);
  assert.equal(st.items[0].rolling, undefined, 'it waits while far away');
  const z = st.items[0].z0;
  until(st, 60);
  assert.equal(st.items[0].rolling, true);
  assert.ok(st.items[0].z0 < z, 'it rolls towards the runner');
  run(st, 6);
  assert.equal(st.hits, 1);
  const safe = bare([{ k: 'train', lane: 0, z0: 120, cars: 2, move: 6.5 }]);
  until(safe, 60);
  RR.move(safe, 1);
  run(safe, 8);
  assert.equal(safe.hits, 0, 'a lane change dodges it');
});

test('coins, tickets and a magnet that pulls coins from the next lane', () => {
  const st = bare([{ k: 'coin', lane: 0, z0: 20, y: 0.9 }, { k: 'ticket', lane: 0, z0: 25, y: 1 }, { k: 'magnet', lane: 0, z0: 30, y: 1 },
    { k: 'coin', lane: 1, z0: 50, y: 0.9 }, { k: 'coin', lane: -1, z0: 52, y: 0.9 }, { k: 'coin', lane: 1, z0: 200, y: 0.9 }]);
  const evs = run(st, 8);
  assert.equal(st.tickets, 1);
  assert.ok(evs.some(e => e.type === 'power' && e.k === 'magnet'));
  assert.equal(st.coins, 3, 'the magnet pulled both side coins; the last one came after it ran out');
});

test('the station gives a star, one more for at most one hit and one for all three tickets', () => {
  const st = bare([], RR.ROUTES[0]);
  const evs = run(st, 60);
  const fin = evs.find(e => e.type === 'finish');
  assert.ok(st.done);
  assert.equal(fin.stars, 2);
  assert.equal(RR.stars({ hits: 2, tickets: 3 }), 2);
  assert.equal(RR.stars({ hits: 1, tickets: 3 }), 3);
  assert.equal(RR.stars({ hits: 5, tickets: 0 }), 1);
});

test('speed grows along a route, a little more for a strong player', () => {
  const slow = bare([], RR.ROUTES[2]), fast = RR.create(RR.ROUTES[2], 1, 1);
  fast.items.length = 0;
  run(slow, 2);
  const early = slow.speed;
  until(slow, RR.ROUTES[2].len - 10);
  assert.ok(slow.speed > early + 1);
  run(fast, 2);
  assert.ok(fast.speed > early);
});

test('the endless run keeps building track ahead and gets faster', () => {
  const st = RR.create(RR.ENDLESS, 0.3, 5);
  st.god = true;
  const s0 = st.speed;
  until(st, 2000);
  assert.ok(st.items.some(it => it.z0 > 2100), 'track ahead');
  assert.ok(st.speed > s0 + 4);
  assert.equal(st.done, false);
});

test('a simple player reaches the station on every route, at either end of the difficulty dial', () => {
  for (const dial of [0.3, 0.8]) RR.ROUTES.forEach((def, i) => {
    let hits = 0;
    for (let seed = 1; seed <= 5; seed++) {
      const st = RR.create(def, dial, seed);
      for (let f = 0; f < 60 * 200 && !st.done && !st.over; f++) { bot(st); RR.step(st, 1 / 60); st.ev.length = 0; }
      assert.ok(st.done, `route ${i + 1} dial ${dial} seed ${seed}: ${st.over ? 'out of hearts' : 'stuck'} at ${st.dist.toFixed(0)} m`);
      hits += st.hits;
    }
    assert.ok(hits / 5 <= 1, `route ${i + 1}: ${hits / 5} hits a run`);
  });
});

test('saves: junk is ignored, the old coins are kept, skins open with stars, the endless run opens after town 1', () => {
  const blank = RR.loadSave(null);
  assert.equal(blank.v, 2);
  assert.equal(blank.stars.length, RR.COUNT);
  assert.equal(RR.loadSave({ coins: 512, best: 4000, tutorialDone: true }).coins, 512);
  assert.equal(RR.loadSave({ coins: 512, best: 4000, tutorialDone: true }).coach, true);
  assert.equal(RR.loadSave({ coins: 512 }).best, 0, 'the old score was not metres');
  const junk = RR.loadSave({ v: 2, stars: [9, -1, 'x', 2], skin: 'gold', best: -5, coins: 1e12 });
  assert.deepEqual(junk.stars.slice(0, 4), [0, 0, 0, 2]);
  assert.equal(junk.skin, 'orange', 'gold needs 34 stars');
  assert.equal(junk.best, 0);
  const s = RR.loadSave(null);
  assert.equal(RR.unlocked(s), 0);
  assert.equal(RR.endlessOpen(s), false);
  let out = RR.record(s, 0, { stars: 3, tickets: 3, coins: 30 });
  assert.equal(out.opened, 1);
  assert.equal(out.newStars, 3);
  out = RR.record(s, 1, { stars: 1, tickets: 0, coins: 10 });
  assert.equal(out.skin, 'blue', 'four stars open the blue shirt');
  out = RR.record(s, 1, { stars: 2, tickets: 1, coins: 10 });
  assert.equal(out.newStars, 1);
  assert.equal(out.skin, null);
  assert.equal(s.coins, 50);
  out = RR.record(s, 2, { stars: 1, tickets: 0, coins: 0 });
  assert.equal(RR.endlessOpen(s), true);
  assert.equal(RR.recordEndless(s, 812.7, 40).newBest, true);
  assert.equal(s.best, 812);
  assert.equal(RR.recordEndless(s, 300, 0).newBest, false);
  const again = RR.loadSave(JSON.parse(JSON.stringify(Object.assign(s, { skin: 'blue' }))));
  assert.equal(again.skin, 'blue');
  assert.equal(RR.totalStars(again), 6);
});

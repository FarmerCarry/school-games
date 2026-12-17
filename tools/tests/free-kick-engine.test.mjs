// ركلة البطولة rules: aim, the green power zone, steering in the air, the wall (and the
// jumping wall a ground shot rolls under), the keeper, wind, golden rings, stars from points,
// every stage winnable by a simple player, the two-player match, and saves.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const FK = require('../../games/free-kick/engine.js');

// One kick from one spot of a stage: aim, power, steering from a given flight time.
function shot(def, { spot = 0, x, y, power = FK.SWEET, spin = 0, from = 0, dial = 0.3, seed = 1, wind } = {}) {
  const d = Object.assign({}, def, { spots: [def.spots[spot]] });
  if (wind !== undefined) d.wind = wind;
  const st = FK.create(d, dial, seed);
  if (wind !== undefined && wind) st.wind = wind;
  FK.setAim(st, x, y);
  FK.kick(st, power);
  for (let i = 0; i < 600 && st.phase === 'fly'; i++) { if (st.ball.t >= from) FK.setSpin(st, spin); FK.step(st, 1 / 60); }
  return st;
}
const open = (over) => Object.assign({ spots: [[20, 0]], wall: 0, keeper: 0, need: 1, wind: 0, jump: false, targets: [], moving: false }, over);

test('fifteen stages in five stadiums, spots beyond the wall, and stars that can all be reached', () => {
  assert.equal(FK.COUNT, 15);
  assert.equal(FK.STADIUMS.length * FK.PER, FK.COUNT);
  for (const def of [...FK.STAGES, FK.DUO]) {
    assert.equal(def.spots.length, FK.kicks(def));
    for (const [dist, side] of def.spots) { assert.ok(dist >= 16 && dist <= 27, 'distance ' + dist); assert.ok(Math.abs(side) <= 7); }
    for (const [x, y] of def.targets) { assert.ok(Math.abs(x) < FK.GW - 0.4 && y > 0.4 && y < FK.GH - 0.3, 'ring inside the goal'); }
  }
  for (const def of FK.STAGES) {
    const t = FK.thresholds(def);
    assert.ok(t[0] < t[1] && t[1] < t[2], 'three different star marks');
    assert.ok(t[2] <= FK.KICKS + def.targets.length, 'three stars can be reached');
  }
  // keepers get better and the features come one stadium at a time
  assert.ok(FK.STAGES[0].keeper < FK.STAGES[14].keeper);
  assert.equal(FK.STAGES.slice(0, 6).some(d => d.wind || d.jump || d.moving), false);
  assert.ok(FK.STAGES[6].wind && FK.STAGES[9].jump && FK.STAGES[12].moving);
});

test('a kick in the green zone goes where it was aimed; too soft or too hard does not', () => {
  const st = shot(open(), { x: 2.4, y: 1.5 });
  assert.equal(st.outcome.kind, 'goal');
  assert.ok(Math.abs(st.outcome.x - 2.4) < 0.1, 'on target sideways: ' + st.outcome.x);
  assert.ok(Math.abs(st.outcome.y - 1.5) < 0.05, 'on target in height: ' + st.outcome.y);
  const near = shot(open(), { x: 2.4, y: 1.5, power: FK.SWEET + 0.1 });
  assert.ok(near.outcome.y > 1.5 && near.outcome.y < 1.9, 'a little strong is a little high: ' + near.outcome.y);
  assert.ok(FK.inZone(st, FK.SWEET) && !FK.inZone(st, 0.2) && !FK.inZone(st, 0.98));
  // the zone is wider for a beginner
  assert.ok(FK.create(open(), 0, 1).zone > FK.create(open(), 1, 1).zone);
  assert.equal(shot(open(), { x: 1, y: 2.0, power: 1 }).outcome.kind, 'over');
  const soft = shot(open({ wall: 4 }), { x: 0, y: 1.6, power: 0.15 });
  assert.ok(['wall', 'short'].includes(soft.outcome.kind), 'a soft kick drops: ' + soft.outcome.kind);
});

test('the power meter rises and falls while held, and letting go kicks with that power', () => {
  const st = FK.create(open(), 0.3, 1);
  assert.equal(FK.charge(st, true), true);
  assert.equal(st.charging, true);
  for (let i = 0; i < 30; i++) FK.step(st, 1 / 60);
  const up = st.power;
  assert.ok(up > 0.4 && up < 0.6, 'rising: ' + up);
  for (let i = 0; i < 45; i++) FK.step(st, 1 / 60);
  assert.ok(st.power < 1 && st.pdir === -1, 'bounces back down');
  FK.charge(st, false);
  assert.equal(st.phase, 'fly');
  assert.equal(st.shots, 1);
  assert.equal(st.charging, false);
  assert.equal(FK.charge(st, true), false, 'no second kick in flight');
});

test('steering in the air bends the ball; it bends more late in the flight (a banana kick)', () => {
  const straight = shot(open(), { x: 0, y: 1.2 }).outcome.x;
  const right = shot(open(), { x: 0, y: 1.2, spin: 1 }).outcome.x;
  const left = shot(open(), { x: 0, y: 1.2, spin: -1 }).outcome.x;
  assert.ok(right > straight + 1 && left < straight - 1, `bends both ways: ${left} ${straight} ${right}`);
  const early = shot(open(), { x: 0, y: 1.2, spin: 1, from: 0 }).ball;
  assert.ok(early.x > 0);
});

test('the wall blocks a low straight kick; over it, around it, or (when it jumps) under it', () => {
  const def = FK.STAGES[4];
  const through = shot(def, { spot: 2, x: 0, y: 1.0 });
  assert.equal(through.outcome.kind, 'wall');
  assert.ok(through.outcome.z < -5, 'stopped at the wall');
  assert.notEqual(shot(def, { spot: 2, x: 2.6, y: 2.15 }).outcome.kind, 'wall', 'over the wall');
  assert.equal(shot(Object.assign({}, def, { keeper: 0 }), { spot: 2, x: 4.6, y: 1.4, spin: -1 }).outcome.kind, 'goal', 'around the wall');
  // a still wall stops a ground shot; a jumping wall lets it roll under and blocks the high one
  const still = Object.assign({}, FK.STAGES[9], { jump: false, keeper: 0 }), jump = Object.assign({}, FK.STAGES[9], { keeper: 0 });
  assert.equal(shot(still, { x: 0.8, y: 0.3 }).outcome.kind, 'wall');
  assert.equal(shot(still, { x: 2.2, y: 0.3 }).outcome.kind, 'wall');
  assert.equal(shot(jump, { x: 2.2, y: 0.3 }).outcome.kind, 'goal');
  assert.equal(shot(jump, { x: 0.8, y: 2.1 }).outcome.kind, 'wall');
  assert.equal(FK.ground(Object.assign(FK.create(jump, 0.3, 1), { aim: { x: 0, y: 0.3 } })), true);
});

test('the keeper saves the kick he can reach and not the far corner', () => {
  const def = open({ keeper: 0.6 });
  assert.equal(shot(def, { x: 0.2, y: 1.0, seed: 3 }).outcome.kind, 'save');
  let corner = 0;
  for (let seed = 1; seed <= 10; seed++) if (shot(open({ keeper: 0.2 }), { x: 3.1, y: 1.6, seed }).outcome.kind === 'goal') corner++;
  assert.ok(corner >= 8, 'far corner beats a weak keeper: ' + corner);
  // he dives for the line he read: a late bend can beat even a good keeper
  let straight = 0, bent = 0;
  for (let seed = 1; seed <= 12; seed++) {
    if (shot(open({ keeper: 0.8 }), { x: -1.5, y: 1.2, seed }).outcome.kind === 'goal') straight++;
    if (shot(open({ keeper: 0.8 }), { x: -1.5, y: 1.2, spin: 1, from: 0.5, seed }).outcome.kind === 'goal') bent++;
  }
  assert.ok(bent > straight, `bend ${bent} > straight ${straight}`);
});

test('wind pushes the ball, and the dotted guide shows it', () => {
  const calm = shot(open(), { x: 0, y: 1.4 }).outcome.x;
  const windy = shot(open({ wind: 4 }), { x: 0, y: 1.4, wind: 4 }).outcome.x;
  assert.ok(windy > calm + 0.5, `wind to the right: ${calm} → ${windy}`);
  const st = FK.create(open({ wind: 4 }), 0.3, 1);
  st.wind = 4;
  FK.setAim(st, 0, 1.4);
  const g = FK.guide(st, FK.SWEET, 20, 1);
  assert.ok(Math.abs(g[g.length - 1].x - windy) < 0.1, 'the guide ends where the ball goes');
  assert.ok(Math.abs(g[0].z - st.ball.z) < 1e-9);
});

test('rings: a goal through a ring is a bonus point and the ring is gone; five kicks make a stage', () => {
  const st = FK.create(Object.assign({}, FK.STAGES[0], { keeper: 0 }), 0.3, 5);
  const evs = [];
  for (let k = 0; k < 5; k++) {
    const ring = st.tx.find(t => !t.hit);
    FK.setAim(st, ring ? ring.x : 2.5, ring ? ring.y : 1.2);
    FK.kick(st, FK.SWEET);
    for (let i = 0; i < 600 && st.phase !== 'aim' && st.phase !== 'over'; i++) { FK.step(st, 1 / 60); evs.push(...st.ev.splice(0)); }
  }
  assert.equal(st.over, true);
  assert.equal(st.goals, 5);
  assert.equal(st.targets, 2);
  assert.equal(st.points, 7);
  assert.equal(FK.stars(st), 3);
  assert.ok(st.tx.every(t => t.hit));
  assert.deepEqual(evs.filter(e => e.type === 'outcome').map(e => e.target >= 0), [true, true, false, false, false]);
  assert.equal(evs.filter(e => e.type === 'next').length, 4);
  assert.deepEqual(evs.at(-1), { type: 'over', won: true, goals: 5, points: 7, stars: 3 });
  // too few goals: no stars at all, however many points
  const lost = FK.create(FK.STAGES[1], 0.3, 1);
  Object.assign(lost, { goals: 2, points: 4 });
  assert.equal(FK.stars(lost), 0);
});

test('every stage can be won by a player who learns the tricks, from every spot', () => {
  for (let si = 0; si < FK.COUNT; si++) {
    const def = FK.STAGES[si];
    let solvable = 0;
    def.spots.forEach((_, spot) => {
      const tries = [];
      for (const x of [-3, -2.4, 2.4, 3]) for (const y of [0.3, 1.2, 1.9, 2.15]) tries.push({ x, y });
      for (const x of [-5, -4.3, 4.3, 5]) for (const y of [0.3, 1.4, 2.0]) tries.push({ x, y, spin: -Math.sign(x) });
      let best = 0;
      for (const t of tries) {
        let goals = 0;
        for (let seed = 1; seed <= 4; seed++) if (shot(def, { spot, seed: seed + spot * 7, dial: 0.5, ...t }).outcome.kind === 'goal') goals++;
        best = Math.max(best, goals);
      }
      if (best >= 3) solvable++;
    });
    assert.ok(solvable >= def.need + 1, `stage ${si + 1}: ${solvable} of 5 spots have a kick that scores most of the time`);
  }
});

test('the same seed gives the same wind and the same kick', () => {
  const a = FK.create(FK.STAGES[8], 0.4, 77), b = FK.create(FK.STAGES[8], 0.4, 77);
  assert.equal(a.wind, b.wind);
  assert.ok(Math.abs(a.wind) > 0);
  assert.deepEqual(shot(FK.STAGES[8], { x: 2, y: 1.8, seed: 9 }).outcome, shot(FK.STAGES[8], { x: 2, y: 1.8, seed: 9 }).outcome);
});

test('two players: ten kicks in turn from the same spots, no rings', () => {
  assert.equal(FK.kicks(FK.DUO), 10);
  assert.equal(FK.DUO.targets.length, 0);
  for (let i = 0; i < 10; i += 2) assert.deepEqual(FK.DUO.spots[i], FK.DUO.spots[i + 1]);
  const st = FK.create(FK.DUO, 0.35, 3);
  for (let k = 0; k < 10; k++) { FK.setAim(st, 9, 1); FK.kick(st, FK.SWEET); for (let i = 0; i < 600 && st.phase !== 'aim' && st.phase !== 'over'; i++) FK.step(st, 1 / 60); }
  assert.equal(st.over, true);
  assert.equal(st.shots, 10);
});

test('saves: junk is cleaned, stars unlock stages and balls, and the old save carries over', () => {
  const s = FK.loadSave({ stars: [3, 2, 9, -1, 'x', 1.7], coach: true, ball: 'rainbow', duoWins: [2, 'a'] });
  assert.deepEqual(s.stars.slice(0, 6), [3, 2, 0, 0, 0, 1]);
  assert.equal(s.stars.length, 15);
  assert.equal(s.ball, 'classic', 'a locked ball is not kept');
  assert.deepEqual(s.duoWins, [2, 0]);
  assert.equal(s.coach, true);
  assert.equal(FK.unlocked(FK.loadSave(null)), 0);
  assert.equal(FK.unlocked(s), 6);
  const f = FK.loadSave(null);
  let r = FK.record(f, 0, 2);
  assert.deepEqual(r, { newStars: 2, opened: 1, ball: null });
  r = FK.record(f, 0, 1);
  assert.equal(r.newStars, 0);
  assert.equal(f.stars[0], 2);
  for (let i = 1; i < 2; i++) r = FK.record(f, i, 3);
  assert.deepEqual(r, { newStars: 3, opened: 2, ball: null });
  f.stars[2] = 0;
  r = FK.record(f, 2, 1);
  assert.equal(r.ball, 'sun', '6 stars open the sun ball');
  assert.equal(FK.loadSave(Object.assign({}, f, { ball: 'sun' })).ball, 'sun');
  assert.equal(FK.loadSave('nope').stars.length, 15);
});

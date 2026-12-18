// ركلة البطولة rules: the green power zone, kicks that bend round the wall by themselves,
// ground shots under a jumping wall, a keeper per stadium (the guesser leans before the kick),
// wind, golden rings and top corners, stars from points, every kick of every stage has a way
// in, Sudden Death with its streak multiplier, the two-player match, and saves.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const FK = require('../../games/free-kick/engine.js');
const DT = 1 / 60;

const open = (over) => Object.assign({ spots: [[20, 0]], wall: 0, skill: 0, need: 1, wind: 0, jump: false, rings: [], moving: false }, over);
// One kick: aim, a power, then the flight to its outcome.
function shot(def, x, y, { power = FK.SWEET, seed = 1, stadium = FK.STADIUMS[0], wind } = {}) {
  const st = FK.create(def, 0.3, seed, { stadium });
  if (wind !== undefined) st.wind = wind;
  FK.setAim(st, x, y);
  FK.kick(st, power);
  for (let i = 0; i < 600 && st.phase === 'fly'; i++) FK.step(st, DT);
  return st;
}
// A kick in a running stage (by the meter), then on to the next kick.
function kickOn(st, x, y, power = FK.SWEET) {
  FK.setAim(st, x, y);
  FK.charge(st, true);
  st.power = power;
  FK.charge(st, false);
  for (let i = 0; i < 600 && st.phase === 'fly'; i++) FK.step(st, DT);
  const o = st.outcome;
  for (let i = 0; i < 600 && st.phase === 'done'; i++) FK.step(st, DT);
  return o;
}

test('the engine is pure: no clock, no randomness, no page', () => {
  const src = fs.readFileSync(new URL('../../games/free-kick/engine.js', import.meta.url), 'utf8');
  for (const bad of ['Math.random', 'Date', 'document.', 'window.', 'Kit.', 'setTimeout', 'performance']) assert.equal(src.includes(bad), false, bad);
});

test('fifteen stages in five stadiums with a keeper each; the features come one stadium at a time', () => {
  assert.equal(FK.COUNT, 15);
  assert.equal(FK.STADIUMS.length * FK.PER, FK.COUNT);
  for (const def of [...FK.STAGES, FK.DUO]) {
    assert.equal(def.spots.length, FK.kicks(def));
    for (const [dist, side] of def.spots) { assert.ok(dist >= 16 && dist <= 25, 'distance ' + dist); assert.ok(Math.abs(side) <= 6); }
    for (const [x, y] of def.rings) assert.ok(Math.abs(x) < FK.GW - 0.4 && y > 0.3 && y < FK.GH - 0.3, 'ring inside the goal');
  }
  for (const def of FK.STAGES) {
    const t = FK.thresholds(def);
    assert.ok(t[0] < t[1] && t[1] < t[2], 'three different star marks');
    assert.ok(t[2] <= FK.KICKS * 2 + def.rings.length, 'three stars can be reached');
  }
  for (const S of FK.STADIUMS) { assert.ok(S.name && S.keeperName && S.kit); assert.ok(S.keeper.react > 0 && S.keeper.speed > 0 && S.keeper.reach > 0); }
  assert.ok(FK.STADIUMS[1].keeper.guess > 0.5, 'the second keeper guesses');
  assert.ok(FK.STADIUMS[4].keeper.react < FK.STADIUMS[0].keeper.react && FK.STADIUMS[4].keeper.speed > FK.STADIUMS[0].keeper.speed, 'the champion is quicker');
  assert.ok(FK.STAGES[0].skill < FK.STAGES[14].skill);
  assert.equal(FK.STAGES.slice(0, 6).some(d => d.wind || d.jump || d.moving), false);
  assert.ok(FK.STAGES[6].wind && FK.STAGES[9].jump && FK.STAGES[12].moving);
  assert.equal(FK.stadiumOf(0), FK.STADIUMS[0]);
  assert.equal(FK.stadiumOf(14), FK.STADIUMS[4]);
});

test('the meter: hold to fill it, it swings back from full, let go to kick with what it shows', () => {
  const st = FK.create(open(), 0.3, 1, { stadium: FK.STADIUMS[0] });
  assert.equal(st.phase, 'aim');
  assert.equal(FK.charge(st, false), false, 'no kick without a charge');
  assert.equal(FK.charge(st, true), true);
  assert.equal(st.phase, 'charge');
  let top = 0;
  for (let i = 0; i < 120; i++) { FK.step(st, DT); top = Math.max(top, st.power); }
  assert.equal(top, 1, 'it fills up');
  assert.ok(st.power < 1, 'and comes back down');
  const p = st.power;
  assert.equal(FK.charge(st, false), true);
  assert.equal(st.phase, 'fly');
  assert.equal(st.shots, 1);
  assert.equal(st.lastPower, p);
  // an easier dial means a wider green zone and a slower meter
  const easy = FK.create(open(), 0, 1, { stadium: FK.STADIUMS[0] }), hard = FK.create(open(), 1, 1, { stadium: FK.STADIUMS[0] });
  assert.ok(easy.zone > hard.zone && easy.pspeed < hard.pspeed);
  assert.ok(FK.inZone(st, FK.SWEET) && !FK.inZone(st, FK.SWEET + 0.3));
});

test('the power: green goes where you aimed; too strong flies over; too soft never gets there', () => {
  const corner = shot(open(), 2.9, 2.0);
  assert.equal(corner.outcome.kind, 'goal');
  assert.ok(Math.abs(corner.outcome.x - 2.9) < 0.15 && Math.abs(corner.outcome.y - 2.0) < 0.15, 'lands on the aim');
  assert.equal(corner.outcome.corner, true, 'a top corner');
  assert.equal(corner.points, 2, 'goal + corner');
  assert.equal(shot(open(), 2.9, 2.0, { power: 1 }).outcome.kind, 'over');
  assert.notEqual(shot(open(), 2.9, 0.4, { power: 0.05 }).outcome.kind, 'goal');
  assert.equal(shot(open(), 0, 1.0).outcome.kind, 'save', 'straight at the keeper');
  assert.ok(['wide', 'post'].includes(shot(open(), 4.4, 1.0).outcome.kind));
});

test('the kick bends round the wall by itself, and the dotted guide shows the real path', () => {
  const def = open({ wall: 4 });
  const st = FK.create(def, 0.3, 1, { stadium: FK.STADIUMS[0] });
  FK.setAim(st, 2.9, 2.0);
  const guide = FK.guide(st, 12, 1);
  assert.notEqual(FK.curl(st), 0, 'a curl to get round the wall');
  const s = shot(def, 2.9, 2.0);
  assert.equal(s.outcome.kind, 'goal');
  assert.ok(Math.abs(guide.at(-1).x - s.outcome.x) < 0.15 && Math.abs(guide.at(-1).y - s.outcome.y) < 0.15, 'the guide ends where the ball crosses');
  // with no wall in the way it flies straight
  const free = FK.create(open(), 0.3, 1, { stadium: FK.STADIUMS[0] });
  FK.setAim(free, 2.9, 2.0);
  assert.equal(FK.curl(free), 0);
  // a low kick at the middle of the wall hits it
  assert.equal(shot(def, 0.3, 0.8).outcome.kind, 'wall');
});

test('aimed at the bottom it is a ground shot that rolls under a jumping wall', () => {
  const st = shot(open({ spots: [[19, 0]] }), -3, 0.3);
  assert.equal(st.outcome.kind, 'goal');
  assert.ok(Math.abs(st.outcome.x + 3) < 0.1 && st.outcome.y < 0.2, 'along the grass to the aim');
  const def = open({ spots: [[19, 0]], wall: 4 });
  assert.equal(shot(def, 0.6, 0.3).outcome.kind, 'wall', 'a standing wall blocks it');
  assert.notEqual(shot(Object.assign({}, def, { jump: true }), 0.6, 0.3).outcome.kind, 'wall', 'under the jumping wall');
  // and the guide of a ground shot stays on the grass
  const g = FK.create(open(), 0.3, 1, { stadium: FK.STADIUMS[0] });
  FK.setAim(g, 2, 0.3);
  assert.ok(FK.guide(g, 10, 1).every(p => p.y <= FK.R + 1e-9));
});

test('the guessing keeper leans before the kick: the other side scores, his side does not', () => {
  let n = 0, other = 0, his = 0;
  for (let seed = 1; seed <= 60; seed++) {
    const opts = { seed, stadium: FK.STADIUMS[1] }, def = open({ skill: 0.5 });
    const st = FK.create(def, 0.3, seed, { stadium: FK.STADIUMS[1] });
    if (!st.keeper.guessed) continue;
    n++;
    for (let i = 0; i < 30; i++) FK.step(st, DT);
    assert.equal(Math.sign(st.keeper.dive), st.keeper.lean, 'the lean shows while you aim');
    if (shot(def, -st.keeper.lean * 2.6, 1.0, opts).outcome.kind === 'goal') other++;
    if (shot(def, st.keeper.lean * 2.6, 1.0, opts).outcome.kind === 'goal') his++;
  }
  assert.ok(n > 30, 'he guesses most of the time');
  assert.ok(other > n * 0.9, 'the other side scores: ' + other + '/' + n);
  assert.ok(his < n * 0.2, 'his side is saved: ' + his + '/' + n);
});

test('wind pushes the ball sideways; the guide shows it', () => {
  const calm = shot(open(), 1.5, 1.2, { wind: 0 }), right = shot(open(), 1.5, 1.2, { wind: 3 }), left = shot(open(), 1.5, 1.2, { wind: -3 });
  assert.ok(right.outcome.x > calm.outcome.x + 1, 'pushed right');
  assert.ok(left.outcome.x < calm.outcome.x - 1, 'pushed left');
  const st = FK.create(open(), 0.3, 1, { stadium: FK.STADIUMS[0] });
  st.wind = 3;
  FK.setAim(st, 1.5, 1.2);
  assert.ok(Math.abs(FK.guide(st, 10, 1).at(-1).x - right.outcome.x) < 0.15);
  // a windy stage always blows enough to notice
  for (let seed = 1; seed < 20; seed++) assert.ok(Math.abs(FK.create(FK.STAGES[6], 0.3, seed, { stadium: FK.STADIUMS[2] }).wind) >= FK.STAGES[6].wind * 0.4 - 1e-9);
});

test('a golden ring is a bonus point once; moving rings move', () => {
  const def = open({ rings: [[-2.6, 1.6]] });
  const st = shot(def, -2.6, 1.6);
  assert.equal(st.outcome.kind, 'goal');
  assert.equal(st.rings, 1);
  assert.equal(st.points, 2);
  assert.equal(st.tx[0].hit, true);
  const m = FK.create(FK.STAGES[12], 0.3, 1, { stadium: FK.STADIUMS[4] });
  const x0 = m.tx[0].x;
  for (let i = 0; i < 40; i++) FK.step(m, DT);
  assert.notEqual(m.tx[0].x, x0);
});

test('every kick of every stage has a way in, and the stages get harder', () => {
  const AIMS = [[-3.1, 2.1], [3.1, 2.1], [-3.0, 0.5], [3.0, 0.5], [-2.0, 1.5], [2.0, 1.5], [0, 2.1], [-1.2, 0.3], [1.2, 0.3]];
  const scored = [];
  FK.STAGES.forEach((def, i) => {
    let ways = 0;
    for (let k = 0; k < FK.kicks(def); k++) {
      let good = 0;
      for (const [x, y] of AIMS) {
        const st = FK.create(def, 0.3, 3, { stadium: FK.stadiumOf(i) });
        for (let j = 0; j < k; j++) kickOn(st, 0, 5);
        if (kickOn(st, x, y).kind === 'goal') good++;
      }
      assert.ok(good > 0, 'stage ' + (i + 1) + ' kick ' + (k + 1) + ' has a scoring aim');
      ways += good;
    }
    scored.push(ways);
  });
  assert.ok(scored[0] > scored[14] * 2, 'the last stage leaves fewer ways in: ' + scored.join(','));
});

test('stars come from points once the stage is won', () => {
  const def = FK.STAGES[0];
  const st = FK.create(def, 0.3, 1, { stadium: FK.STADIUMS[0] });
  for (let k = 0; k < 5; k++) kickOn(st, k % 2 ? 2.9 : -2.9, 2.0);
  assert.equal(st.over, true);
  assert.equal(st.won, true);
  assert.ok(st.goals >= def.need);
  assert.equal(FK.stars(st), 3, 'top corners and rings for three stars: ' + st.points);
  const lost = FK.create(def, 0.3, 1, { stadium: FK.STADIUMS[0] });
  for (let k = 0; k < 5; k++) kickOn(lost, 0, 1.0);
  assert.equal(lost.over, true);
  assert.equal(lost.won, false);
  assert.equal(FK.stars(lost), 0);
  // the same seed plays out the same
  const a = FK.create(FK.STAGES[8], 0.5, 7, { stadium: FK.STADIUMS[2] }), b = FK.create(FK.STAGES[8], 0.5, 7, { stadium: FK.STADIUMS[2] });
  for (let k = 0; k < 5; k++) { kickOn(a, -2.5, 1.2); kickOn(b, -2.5, 1.2); }
  assert.deepEqual(Array.from(a.log), Array.from(b.log));
});

test('Sudden Death: three balls, a miss costs one, goals in a row multiply, the kicks get harder', () => {
  assert.deepEqual([0, 1, 2, 3, 5, 6, 8, 9, 20].map(FK.mult), [1, 1, 1, 2, 2, 3, 3, 4, 4]);
  const st = FK.createEndless(0.3, 5);
  assert.equal(st.balls, 3);
  assert.equal(st.endless, true);
  const wall0 = st.def.wall, stadium0 = st.stadium;
  // a good player: away from a guessing keeper, otherwise a top corner, against the wind
  let guard = 0;
  while (!st.over && guard++ < 200) {
    const side = st.keeper.guessed ? -st.keeper.lean : (guard % 2 ? 1 : -1);
    const before = st.points, o = kickOn(st, side * 3.0 - st.wind * 0.45, 2.0);
    if (o.kind === 'goal') { assert.equal(st.points - before, o.points); assert.equal(o.mult, FK.mult(st.streak - 1)); }
  }
  assert.equal(st.over, true);
  assert.ok(st.goals >= 6, 'a good player keeps going: ' + st.goals);
  assert.ok(st.bestStreak >= 3 && st.points > st.goals, 'the streak multiplied the points');
  assert.ok(st.def.wall > wall0 && st.stadium !== stadium0, 'harder after many goals');
  // three misses end it
  const miss = FK.createEndless(0.3, 9);
  for (let k = 0; k < 3; k++) kickOn(miss, 0, 6);
  assert.equal(miss.balls, 0);
  assert.equal(miss.over, true);
  assert.equal(FK.stars(miss), 0);
});

test('two friends: ten kicks in turn from the same spots, goals counted for each', () => {
  const st = FK.create(FK.DUO, 0.3, 2, { stadium: FK.STADIUMS[0] });
  assert.deepEqual(Array.from(st.duo), [0, 0]);
  for (let k = 0; k < 10; k++) {
    assert.deepEqual(st.spot, { x: FK.DUO.spots[k][1], z: -FK.DUO.spots[k][0] });
    kickOn(st, k < 4 ? -2.9 : 0, k < 4 ? 2.0 : 1.0);
  }
  assert.equal(st.over, true);
  assert.equal(st.duo[0] + st.duo[1], st.goals);
  assert.ok(st.duo[0] >= 2 && st.duo[1] >= 2, 'both scored their corners: ' + st.duo);
  assert.equal(st.points, 0);
  assert.equal(FK.stars(st), 0);
});

test('saves: junk is ignored, an older save keeps its stars, ball and wins, records open things', () => {
  const blank = FK.loadSave(null);
  assert.equal(blank.v, 3);
  assert.equal(blank.stars.length, 15);
  assert.deepEqual(FK.loadSave('nope'), blank);
  const v2 = FK.loadSave({ v: 2, stars: [3, 3, 9, -1, 'x'], best: [40], coach: true, ball: 'sun', duoWins: [4, 'a'], sudden: 12 });
  assert.deepEqual(v2.stars.slice(0, 5), [3, 3, 0, 0, 0]);
  assert.equal(v2.best[0], 0, 'points from the old rules are not kept');
  assert.equal(v2.coach, true);
  assert.equal(v2.ball, 'sun');
  assert.deepEqual(v2.duoWins, [4, 0]);
  assert.equal(v2.sudden, 12);
  assert.equal(FK.loadSave({ stars: [1], ball: 'rainbow' }).ball, 'classic', 'a ball needs its stars');
  const s = FK.loadSave(null);
  assert.equal(FK.unlocked(s), 0);
  assert.equal(FK.suddenOpen(s), false);
  let r = FK.record(s, 0, 2, 5);
  assert.equal(r.newStars, 2);
  assert.equal(r.opened, 1);
  assert.equal(r.sudden, true);
  assert.equal(FK.suddenOpen(s), true);
  r = FK.record(s, 0, 1, 3);
  assert.equal(r.newStars, 0, 'fewer stars do not replace more');
  assert.equal(s.best[0], 5);
  for (let i = 1; i < 3; i++) r = FK.record(s, i, 2, 3);
  assert.equal(r.ball, 'sun', 'six stars open the sun ball');
  assert.equal(FK.recordSudden(s, 8), true);
  assert.equal(FK.recordSudden(s, 3), false);
  assert.equal(s.sudden, 8);
});

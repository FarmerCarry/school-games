// القلم السحري rules in Node: every level's drawing wins with all three stars and an empty page
// does not; crayon lines (bridge, turbo, bounce) do what they say; drawing is cut where it may
// not go and stops when the ink runs out; undo; crashes; the moving bar waits for the truck;
// saves (v4 and old v3) and what opens when.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const file = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../games/magic-crayon/engine.js');
const MC = require(file);
const L = MC.LEVELS;

test('the engine is pure: no page, no randomness, no Kit', () => {
  const src = readFileSync(file, 'utf8');
  for (const word of ['Math.random', 'document.', 'window.', 'Kit.']) assert.equal(src.includes(word), false, word);
});

test('24 levels in three worlds of 8, ids w1-1 to w3-8, the moon lighter', () => {
  assert.equal(L.length, 24);
  assert.deepEqual([L[0].id, L[7].id, L[8].id, L[23].id], ['w1-1', 'w1-8', 'w2-1', 'w3-8']);
  assert.ok(L.slice(16).every(lv => lv.grav < 1) && L.slice(0, 16).every(lv => lv.grav === 1));
  for (const lv of L) {
    assert.equal(lv.stars.length, 3, lv.id);
    assert.ok(lv.sol.every(s => s.k < lv.crayons), lv.id + ' solves with the crayons it offers');
  }
  assert.ok(L.slice(0, 5).every(lv => lv.crayons === 1), 'the first levels teach the bridge alone');
});

test('every level: its drawing wins with all three stars; an empty page does not win', () => {
  for (const lv of L) {
    const r = MC.run(lv, lv.sol, 30);
    assert.equal(r.win, true, lv.id + ' solution: ' + r.crash);
    assert.equal(r.stars, 3, lv.id + ' stars');
    assert.ok(r.t < 8, lv.id + ' a run is short');
    assert.ok(r.ink <= MC.inkFor(lv, 4), lv.id + ' even the tightest ink fits the drawing');
    const none = MC.run(lv, [], 45);
    assert.equal(none.win, false, lv.id + ' needs a drawing');
    assert.ok(none.crash, lv.id + ' an empty page ends in a crash, not a wait');
  }
});

test('bridge, turbo and bounce lines', () => {
  const lv = L[0];
  // a bridge over the gap carries the truck; turbo makes it fast; bounce throws it up
  const flat = MC.run(lv, [{ k: 0, p: [11.4, 12, 18.6, 12] }]);
  assert.equal(flat.win, true);
  const w = MC.create(lv);
  MC.addStroke(w, 1, [5, 12, 11, 12]);
  MC.addStroke(w, 0, [11.4, 12, 18.6, 12]);
  MC.go(w);
  let top = 0, turbo = false;
  for (let i = 0; i < 120; i++) { MC.step(w, 1 / 60); top = Math.max(top, w.truck.vx); turbo ||= w.ev.some(e => e.type === 'turbo'); w.ev.length = 0; }
  assert.ok(turbo && top > 12, 'turbo speeds the truck up: ' + top);
  const b = MC.create(lv);
  MC.addStroke(b, 2, [6, 12, 9, 12]);
  MC.go(b);
  let high = 99, bounce = false;
  for (let i = 0; i < 90; i++) { MC.step(b, 1 / 60); high = Math.min(high, b.truck.y); bounce ||= b.ev.some(e => e.type === 'bounce'); b.ev.length = 0; }
  assert.ok(bounce && high < 9, 'a bounce line throws the truck up: ' + high);
});

test('drawing: cut near the truck and in no-crayon zones; the ink runs out; undo and clear', () => {
  const lv = L[18]; // a no-crayon zone from x 13 to 19
  const w = MC.create(lv);
  assert.equal(MC.canDraw(w, w.truck.x + 0.5, w.truck.y), false, 'not on the truck');
  assert.equal(MC.canDraw(w, 15, 10), false, 'not in the striped zone');
  assert.equal(MC.canDraw(w, 10, 10), true);
  const pieces = MC.addStroke(w, 0, [10, 10, 22, 10]);
  assert.equal(pieces.length, 2, 'a line across the zone is cut in two');
  assert.ok(pieces[0].at(-2) > 12 && pieces[0].at(-2) <= 13 && pieces[1][0] >= 19 && pieces[1][0] < 20, JSON.stringify(pieces.map(p => [p[0], p.at(-2)])));
  assert.ok(w.ink > 4.5 && w.ink < 6.1, 'only the drawn parts use ink: ' + w.ink);
  const before = w.segs.length;
  assert.equal(MC.undo(w), true);
  assert.equal(w.strokes.length, 1);
  assert.ok(w.segs.length < before);
  MC.clear(w);
  assert.deepEqual([w.strokes.length, w.ink], [0, 0]);
  // the ink budget stops a long line
  const v = MC.create(L[0]);
  MC.addStroke(v, 0, [6, 6, 26, 6], 5);
  assert.ok(v.ink > 4.6 && v.ink <= 5, 'stops at the budget: ' + v.ink);
  assert.deepEqual(MC.addStroke(v, 0, [6, 8, 9, 8], 5), [], 'nothing more once it is spent');
  assert.equal(MC.inkFor(L[0], 0) > MC.inkFor(L[0], 4), true, 'children who need it get more ink');
});

test('crashes: spikes, falling, a truck that goes nowhere; reset keeps the drawing', () => {
  const spikes = MC.run(L[9], []);
  assert.equal(spikes.crash, 'spike');
  const fall = MC.run(L[0], []);
  assert.equal(fall.crash, 'fall');
  const stuck = MC.run(L[2], []);
  assert.equal(stuck.crash, 'stuck');
  const w = MC.create(L[0]);
  MC.addStroke(w, 0, [11.4, 12, 14, 12]);
  MC.go(w);
  for (let i = 0; i < 600 && !w.crash; i++) MC.step(w, 1 / 60);
  assert.equal(w.crash, 'fall');
  MC.reset(w);
  assert.deepEqual([w.crash, w.go, w.strokes.length, w.got], ['', false, 1, 0]);
  assert.deepEqual([w.truck.x, w.truck.y], L[0].start);
});

test('the truck waits until Go; the moving bar starts with it', () => {
  const lv = L[19];
  const w = MC.create(lv);
  const x0 = w.truck.x, bar = w.movers[0].x1;
  for (let i = 0; i < 120; i++) MC.step(w, 1 / 60);
  assert.ok(Math.abs(w.truck.x - x0) < 0.05, 'no Go: the truck stays');
  assert.equal(w.movers[0].x1, bar, 'and the bar waits');
  assert.equal(MC.go(w), true);
  assert.equal(MC.go(w), false);
  for (let i = 0; i < 60; i++) MC.step(w, 1 / 60);
  assert.ok(w.truck.x > x0 + 4 && w.movers[0].x1 > bar);
});

test('saves: v4 round trip; an old v3 save keeps its stars (7 a world) and truck; damage is ignored', () => {
  const s = MC.newSave();
  assert.deepEqual([s.v, s.stars.length, s.truck, s.coach], [4, 24, 0, true]);
  s.stars[0] = 3; s.stars[1] = 2; s.truck = 1; s.coach = false;
  assert.deepEqual(MC.loadSave(JSON.parse(JSON.stringify(s))), s);
  const old = { v: 3, stars: [3, 3, 2, 1, 0, 0, 0, 3, 1, 0, 0, 0, 0, 0, 2], skin: 2, coins: 40, bestLevel: 8 };
  const v = MC.loadSave(old);
  assert.deepEqual(v.stars.slice(0, 9), [3, 3, 2, 1, 0, 0, 0, 0, 3]);
  assert.equal(v.stars[9], 1);
  assert.equal(v.stars[16], 2, 'old world 3, stage 1 is new 3-1');
  assert.equal(MC.total(v), 15);
  assert.equal(v.truck, 2, 'the old truck when its stars allow it');
  assert.equal(v.coach, false);
  assert.deepEqual(MC.loadSave({ v: 4, stars: 'x', truck: 99 }).truck, 0);
  assert.deepEqual(MC.loadSave(null), MC.newSave());
  assert.deepEqual(MC.loadSave({ v: 9 }), MC.newSave());
});

test('what opens: the next level after a win, a world by stars too, trucks by stars', () => {
  const s = MC.newSave();
  assert.equal(MC.isOpen(s, 0), true);
  assert.equal(MC.isOpen(s, 1), false);
  assert.equal(MC.next(s), 0);
  s.stars[0] = 1;
  assert.equal(MC.isOpen(s, 1), true);
  assert.equal(MC.next(s), 1);
  assert.equal(MC.isOpen(s, 8), false);
  for (let i = 0; i < 4; i++) s.stars[i] = 3;
  s.stars[4] = 0;
  assert.equal(MC.total(s), 12);
  assert.equal(MC.isOpen(s, 8), true, '10 stars open world 2');
  assert.equal(MC.isOpen(s, 9), false);
  assert.equal(MC.truckOpen(s, 2), true);
  assert.equal(MC.truckOpen(s, 3), false);
  s.stars.fill(3);
  assert.equal(MC.next(s), 0, 'all done: back to the start');
  assert.equal(MC.truckOpen(s, 7), true);
});

// قفزة الإيقاع rules: every chunk of the library and every song can be cleared even with the
// strictest timing, every hidden note can be reached, jumping, rings, pads, balloon flight and
// speed portals work, the endless remix keeps going, and saves from the old game keep levels open.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const BD = require('../../games/beat-dash/engine.js');
const { LIB, GROUPS, LEVELS } = require('../../games/beat-dash/levels.js');
const STRICT = BD.forgiving(1);

// A full search: every tick the button is either down or up; states that look the same are merged.
function key(s) {
  const glide = s.mode === 'glide';
  return [Math.round(s.y * (glide ? 8 : 40)), Math.round(s.vy * (glide ? 1.5 : 6)), s.mode, +s.ground, +s.prev, +(s.buf > 0), +!!s.jumped,
    Math.min(s.air, 40), Object.keys(s.used).length, s.coins.length, s.tier].join('|');
}
function solve(L, opt = STRICT, { cap = 140, need = null } = {}) {
  let beam = [BD.start(L)];
  for (let t = 0; t < 6000; t++) {
    const next = new Map();
    for (const b of beam) for (const h of [false, true]) {
      const s = BD.clone(b); s.ev = null; BD.tick(L, s, h, opt);
      if (s.dead || (need && s.x > need.x && !s.coins.includes(need.idx))) continue;
      if (s.won || (need && s.x > need.x + 12)) return { ok: true, t };
      const k = key(s); if (!next.has(k)) next.set(k, s);
    }
    if (!next.size) return { ok: false, x: beam[0].x };
    beam = [...next.values()];
    if (beam.length > cap) { beam.sort((a, b) => a.y - b.y || a.vy - b.vy); const st = beam.length / cap; beam = Array.from({ length: cap }, (_, i) => beam[Math.floor(i * st)]); }
  }
  return { ok: false };
}
function run(L, input, ticks = 3000, opt = STRICT) {
  const s = BD.start(L), ev = [];
  for (let i = 0; i < ticks && !s.dead && !s.won; i++) { BD.tick(L, s, input(s, i), opt); ev.push(...s.ev); s.ev.length = 0; }
  return { s, ev };
}

test('every chunk can be cleared at every speed it can meet', () => {
  for (const [name, rows] of Object.entries(LIB)) {
    if (name[0] === 'g') {
      if (name === 'gIn' || name === 'gOut') continue;
      assert.ok(solve(BD.build({ speed: 1, parts: ['gIn', name, 'gOut'] }, LIB), STRICT, { cap: 400 }).ok, name);
      continue;
    }
    for (const sp of name === 'thorn3' ? [1, 3] : [0, 1, 3]) {
      assert.ok(solve(BD.build({ speed: sp, parts: [rows, 'run8'] }, LIB), STRICT, { cap: 260 }).ok, `${name} at speed ${sp}`);
    }
  }
});

test('every song can be cleared with the strictest timing, and lasts about half a minute', () => {
  for (const def of LEVELS) {
    const L = BD.build(def, LIB), r = solve(L);
    assert.ok(r.ok, `${def.id} fails near x=${r.x}`);
    assert.ok(r.t / 60 > 22 && r.t / 60 < 36, `${def.id} lasts ${(r.t / 60).toFixed(1)} s`);
    assert.equal(L.coins, 3, `${def.id} hides three notes`);
    assert.equal(L.end % 4, 0, 'songs end on a beat');
  }
});

test('every hidden note can be reached and left alive', () => {
  for (const def of LEVELS) {
    const L = BD.build(def, LIB);
    for (const o of L.objs.filter(o => o.t === 'coin')) assert.ok(solve(L, STRICT, { cap: 170, need: { x: o.c + 1.5, idx: o.idx } }).ok, `${def.id} note ${o.idx}`);
  }
});

test('no input crashes at the first thorn, and a jump clears it', () => {
  const L = BD.build(LEVELS[0], LIB), thorn = L.objs.find(o => o.t === 'thorn');
  const idle = run(L, () => false);
  assert.ok(idle.s.dead);
  assert.ok(Math.abs(idle.s.x - thorn.c) < 1.5, 'it dies at the thorn');
  assert.ok(idle.ev.some(e => e.type === 'die' && e.why === 'thorn'));
  const jump = run(L, s => s.x > thorn.c - 2.2 && s.x < thorn.c - 1.6, 600);
  assert.ok(jump.s.x > thorn.c + 3 || !jump.s.dead, 'one well-timed press clears it');
  assert.ok(jump.ev.some(e => e.type === 'jump'));
});

test('holding the button jumps again on every landing; a ring needs a fresh press', () => {
  let L = BD.build({ speed: 1, parts: ['run8', 'run8'] }, LIB);
  const held = run(L, () => true, 120);
  assert.ok(held.ev.filter(e => e.type === 'jump').length >= 3);
  L = BD.build({ speed: 1, parts: ['ringPit', 'run8'] }, LIB);
  const ring = L.objs.find(o => o.t === 'ring');
  // jump at the pit's edge and keep holding: no fresh press, so the ring does nothing
  const noTap = run(L, s => s.x > 8.6, 400);
  assert.ok(!noTap.ev.some(e => e.type === 'ring') && noTap.s.dead);
  // jump, let go, press again inside the ring
  const tap = run(L, s => (s.x > 8.6 && s.x < 9.3) || (Math.hypot(s.x + 0.4 - ring.c - 0.5, s.y + 0.4 - ring.r - 0.5) < 0.9), 400);
  assert.ok(tap.ev.some(e => e.type === 'ring'), 'a press inside the ring jumps again');
});

test('pads launch, balloons float while held and sink when let go, speed portals change the pace', () => {
  let L = BD.build({ speed: 1, parts: ['pad', 'run8'] }, LIB);
  let r = run(L, () => false, 200);
  assert.ok(r.ev.some(e => e.type === 'pad'));
  L = BD.build({ speed: 1, parts: ['gIn', 'run8', 'run8', 'gOut', 'run8'] }, LIB);
  const ys = [];
  r = run(L, (s, i) => { if (s.mode === 'glide') ys.push(s.y); return s.mode === 'glide' && ys.length < 40; }, 400);
  assert.ok(r.ev.some(e => e.type === 'mode' && e.mode === 'glide') && r.ev.some(e => e.type === 'mode' && e.mode === 'run'));
  assert.ok(Math.max(...ys) > 3, 'holding floats up');
  assert.ok(ys[ys.length - 1] < 1, 'letting go sinks back down');
  assert.ok(Math.max(...ys) <= BD.PHYS.CEIL - BD.PHYS.H + 1e-6, 'the ceiling stops it');
  L = BD.build({ speed: 1, parts: ['run8', '3', 'run8'] }, LIB);
  r = run(L, () => false, 300);
  assert.ok(r.ev.some(e => e.type === 'speed' && e.tier === 2));
  assert.equal(r.s.tier, 2);
});

test('easier settings shrink thorns and widen the press window', () => {
  const easy = BD.forgiving(0), hard = BD.forgiving(1);
  assert.ok(easy.f > hard.f && easy.buf > hard.buf && easy.coyote > hard.coyote);
});

test('the endless remix keeps adding beats and its first stretch can be cleared', () => {
  const L = BD.newLevel({ id: 'endless', speed: 1, endless: true });
  BD.addChunk(L, LIB.run8);
  const R = BD.rng(42);
  while ((L.picks || 0) < 60) BD.extend(L, LIB, GROUPS, R, 0.4);
  assert.ok(L.len > 300);
  assert.ok(L.objs.some(o => o.t === 'speed' && o.tier === 2), 'the pace steps up');
  L.end = L.len - 8;
  assert.ok(solve(L, STRICT, { cap: 300 }).ok, 'sixty chunks in a row');
  for (const g of GROUPS) for (const n of g) assert.ok(LIB[n], n);
});

test('saves: new, this game, the old game, and junk', () => {
  const ids = LEVELS.map(d => d.id);
  assert.deepEqual(BD.loadSave(null, null, ids), BD.newSave());
  const mine = BD.loadSave({ v: 2, best: { 'first-jump': 64, nope: 50 }, done: { 'first-jump': true }, coins: { 'first-jump': [0, 2, 2, 7] }, unlocked: 3, endless: 41, attempts: 9, skin: 'lime', hat: 'cap', tut: true, seen: 4 }, null, ids);
  assert.deepEqual(mine.best, { 'first-jump': 64 });
  assert.deepEqual(mine.coins['first-jump'], [0, 2]);
  assert.equal(mine.unlocked, 3); assert.equal(mine.endless, 41); assert.equal(mine.skin, 'lime'); assert.equal(mine.tut, true); assert.equal(mine.seen, 4);
  const old = BD.loadSave(null, { done: { 'first-song': true, 'neon-steps': true, 'pulse-road': false }, total: { attempts: 120, jumps: 900 }, tut: 1 }, ids);
  assert.equal(old.unlocked, 3, 'two old songs finished keep three songs open');
  assert.equal(old.attempts, 120);
  assert.equal(old.tut, true);
  const junk = BD.loadSave({ v: 2, best: 'x', unlocked: 99, endless: -4 }, null, ids);
  assert.deepEqual(junk.best, {}); assert.equal(junk.unlocked, ids.length); assert.equal(junk.endless, 0);
});

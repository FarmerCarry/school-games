// سلك الشرارة's pure engine in Node: five worlds of six one-screen wires that run from the
// right of the picture to the lamp on the left, stay on screen and never run into themselves;
// a careful bot lights every lamp with no touch, slow or quick, easy or hard, and a quick one
// beats every gold time; the spark waits to be picked up, follows, lets go when the pointer
// rushes off and cannot jump a wall; a touch costs one battery cell and bounces the spark to
// the middle, an empty battery sends it to the last lantern, lanterns fill the battery;
// gates, orbs, breathing walls, keys, bolts; Wire Rush; saves (and the old v2 saves).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { test } from 'node:test';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const src = f => readFileSync(path.join(repo, 'games/steady-hand', f), 'utf8');
const context = {};
vm.createContext(context);
for (const f of ['levels.js', 'engine.js']) vm.runInContext(src(f), context, { filename: f });
const SH = context.SH;
const DT = 1 / 60;
const build = (i, level = 0.3) => SH.build(SH.LEVELS[i], SH.params(level));
const pt = (L, s, u = 0) => { const a = SH.at(L, s); return { x: a.x + a.nx * u, y: a.y + a.ny * u }; };
const run = (w, seconds, input) => { for (let i = 0; i < seconds * 60; i++) SH.step(w, DT, typeof input === 'function' ? input(w) : input); };
const events = w => { const e = w.ev.slice(); w.ev.length = 0; return e; };
const types = w => events(w).map(e => e.type);
// Picks the spark up where it is and walks it along the middle line to arc length s.
function walkTo(w, s, v = 150) {
  for (let n = 0; n < 4000 && w.s < s - 1 && !w.done && w.state !== 'bounce' && w.state !== 'home'; n++) {
    const p = pt(w.L, Math.min(s, w.s + v * DT));
    SH.step(w, DT, { x: p.x, y: p.y, inside: true });
  }
}

// A careful player: walks the middle line at v px/s; waits before gates and orbs until a
// straight pass (on a side lane for orbs) is safe all the way through, with a little room.
function zones(L) {
  const z = [];
  L.gates.forEach(g => z.push({ s0: g.s - SH.R - 14, s1: g.s + SH.R + 14, orb: null }));
  L.orbs.forEach(o => z.push({ s0: o.s - SH.R - SH.ORB_R - 6, s1: o.s + SH.R + SH.ORB_R + 6, orb: o }));
  return z.sort((a, b) => a.s0 - b.s0);
}
function safe(w, s0, u, v, z) {
  const t0 = w.t;
  try {
    for (let tau = 0, s = s0; s <= z.s1 + 6; tau += DT, s += v * DT) {
      w.t = t0 + tau;
      const p = pt(w.L, s, u);
      if (SH.hit(w, p.x, p.y, SH.at(w.L, s).i).why) return false;
      if (z.orb) { const o = SH.orbPos(w.L, z.orb, w.t); if (Math.hypot(o.x - p.x, o.y - p.y) < SH.R + SH.ORB_R + 6) return false; }
    }
    return true;
  } finally { w.t = t0; }
}
function bot(L, v, maxT = 200) {
  const w = SH.create(L), Z = zones(L);
  let u = 0, commit = null;
  for (let n = 0; n < maxT * 60 && !w.done; n++) {
    let target = w.s + v * DT;
    const z = Z.find(z => z.s1 > w.s);
    if (z && commit !== z && w.s + v * DT >= z.s0 - 8) {
      const hw = SH.halfWidth(L, z.s0, w.t), lanes = z.orb ? [0.5 * hw, -0.5 * hw] : [0];
      if (lanes.some(c => Math.abs(c - u) < 1 && safe(w, w.s, c, v, z))) commit = z;
      else {
        target = w.s;
        if (z.orb) { const o = SH.orbPos(L, z.orb, w.t), want = -Math.sign(o.u || 1) * 0.5 * hw; u += Math.sign(want - u) * Math.min(Math.abs(want - u), 120 * DT); }
      }
    } else if ((!z || w.s < z.s0 - 30) && (!commit || w.s > commit.s1)) u -= Math.sign(u) * Math.min(Math.abs(u), 120 * DT);
    const p = pt(L, target, u);
    SH.step(w, DT, { x: p.x, y: p.y, inside: true });
    w.ev.length = 0;
  }
  return w;
}

test('the engine is pure: no Kit, no page, no timers, no randomness of its own', () => {
  for (const f of ['engine.js', 'levels.js']) {
    const code = src(f);
    for (const bad of ['Math.random', 'Date', 'document.', 'window.', 'Kit.', 'setTimeout', 'performance.']) assert.ok(!code.includes(bad), `${f} uses ${bad}`);
  }
});

test('five worlds of six wires, each with an Arabic name, from the right of the picture to the left', () => {
  assert.equal(SH.WORLDS.length, 5);
  assert.equal(SH.LEVELS.length, 30);
  SH.LEVELS.forEach((def, i) => {
    assert.match(def.name, /[\u0600-\u06ff]/, 'level ' + (i + 1));
    const L = build(i);
    assert.ok(L.start.x > 1000, 'starts on the right: ' + (i + 1));
    assert.equal(L.bolts.length, 3);
    assert.ok(L.cps.length >= 3, 'lanterns on ' + (i + 1));
  });
  // the worlds teach one new thing each
  const kinds = w => SH.LEVELS.slice(w * 6, w * 6 + 6);
  assert.ok(kinds(0).every(d => !d.gates && !d.orbs && !d.pulse));
  assert.ok(kinds(1).every(d => d.line && !d.gates && !d.orbs));
  assert.ok(kinds(2).every(d => d.gates && !d.orbs && !d.pulse));
  assert.ok(kinds(3).every(d => d.orbs && !d.pulse));
  assert.ok(kinds(4).every(d => d.pulse));
});

test('every wire stays on screen below the top bar and never runs into itself, even at its widest', () => {
  SH.LEVELS.forEach((def, i) => {
    for (const d of [0, 0.3, 1]) {
      const L = build(i, d);
      for (let k = 0; k < L.n; k++) {
        assert.ok(L.xs[k] - L.hw >= 0 && L.xs[k] + L.hw <= SH.W, `x of ${i + 1} at ${d}`);
        assert.ok(L.ys[k] - L.hw >= SH.TOP && L.ys[k] + L.hw <= SH.H, `y of ${i + 1} at ${d}`);
      }
      for (let a = 0; a < L.n; a += 3) for (let b = a + 3; b < L.n; b += 3) {
        if (L.ss[b] - L.ss[a] < Math.PI * L.hw * 1.6) continue;
        assert.ok(Math.hypot(L.xs[a] - L.xs[b], L.ys[a] - L.ys[b]) >= 2 * L.hw + 8, `wire ${i + 1} runs into itself at ${d}`);
      }
    }
  });
});

test('every wire is solvable: a careful bot lights the lamp with no touch, slow or quick, easy or hard', () => {
  SH.LEVELS.forEach((def, i) => {
    for (const [d, v] of [[0, 120], [0.3, 120], [0.3, 240], [1, 120], [1, 160], [1, 240]]) {
      const w = bot(build(i, d), v);
      assert.ok(w.done, `wire ${i + 1} at ${d}, ${v} px/s`);
      assert.equal(w.touches, 0, `wire ${i + 1} at ${d}, ${v} px/s touched`);
    }
  });
});

test('wires are short and a quick, careful hand beats every gold time', () => {
  let world1 = 0;
  SH.LEVELS.forEach((def, i) => {
    const L = build(i), quick = bot(L, 240), slow = bot(L, 120);
    assert.ok(quick.clock <= L.par, `wire ${i + 1}: ${quick.clock.toFixed(1)} s against ${L.par}`);
    assert.ok(slow.clock < 26, `wire ${i + 1} takes a slow hand ${slow.clock.toFixed(1)} s`);
    if (i < 6) world1 += slow.clock;
  });
  assert.ok(world1 < 90, 'world 1 for a slow, careful hand: ' + world1.toFixed(1));
});

test('the difficulty: harder means narrower tubes, faster parts, fewer lanterns and a smaller battery on the easiest', () => {
  const easy = build(14, 0), hard = build(14, 1);
  assert.ok(easy.hw > hard.hw + 15);
  assert.ok(easy.gates[0].period > hard.gates[0].period * 1.3);
  assert.ok(easy.cps.length > hard.cps.length);
  assert.equal(easy.cells, 4);
  assert.equal(build(0, 0.3).cells, 3);
});

test('the spark waits until the pointer touches it, then follows; a rushing pointer lets go safely', () => {
  const L = build(0), w = SH.create(L);
  run(w, 1, { x: L.start.x - 200, y: L.start.y, inside: true });
  assert.equal(w.state, 'wait', 'a pointer far away does not pick it up');
  assert.equal(w.dragged, 0);
  run(w, 0.1, { x: L.start.x - 20, y: L.start.y, inside: true });
  assert.equal(w.state, 'held');
  assert.ok(types(w).includes('grab'));
  walkTo(w, 300);
  assert.ok(w.s > 290 && w.touches === 0 && w.dragged > 250);
  const here = { x: w.x, y: w.y }, far = pt(L, w.s + 300);
  SH.step(w, DT, { x: far.x, y: far.y, inside: true });
  assert.equal(w.state, 'wait', 'a pointer that rushes far ahead lets go');
  assert.deepEqual({ x: w.x, y: w.y }, here, 'and the spark stays where it was');
  run(w, 2, { x: far.x, y: far.y, inside: true });
  assert.equal(w.touches, 0, 'a waiting spark is safe');
  // leaving the picture lets go too
  run(w, 0.1, { x: here.x, y: here.y, inside: true });
  assert.equal(w.state, 'held');
  SH.step(w, DT, { inside: false });
  assert.equal(w.state, 'wait');
});

test('a quick move towards the next row of the snake is caught on the wall or lets go, never jumps', () => {
  const L = build(5, 1), w = SH.create(L);
  run(w, 0.1, { x: L.start.x, y: L.start.y, inside: true });
  walkTo(w, 500);
  const below = { x: w.x, y: w.y + 205 };   // the middle of the next row
  for (let k = 0; k < 30; k++) SH.step(w, DT, { x: below.x, y: below.y, inside: true });
  assert.ok(w.s < 700, 'still on the first row: ' + w.s);
  assert.ok(w.touches === 1 || w.state === 'wait');
});

test('a touch costs a battery cell and bounces the spark to the middle; an empty battery sends it home', () => {
  const L = build(0), w = SH.create(L);
  run(w, 0.1, { x: L.start.x, y: L.start.y, inside: true });
  walkTo(w, L.cps[1].s + 30);
  assert.equal(w.cp, 1);
  events(w);
  const a = SH.at(L, w.s), out = { x: a.x + a.nx * (L.hw + 30), y: a.y + a.ny * (L.hw + 30) };
  for (let k = 0; k < 20 && w.state === 'held'; k++) SH.step(w, DT, { x: out.x, y: out.y, inside: true });
  let ev = events(w);
  assert.equal(w.state, 'bounce');
  assert.deepEqual([w.touches, w.cells], [1, 2]);
  assert.equal(ev.find(e => e.type === 'zap').why, 'wall');
  run(w, 0.6, { x: out.x, y: out.y, inside: true });
  assert.equal(w.state, 'wait', 'the spark waits to be picked up again');
  const mid = SH.nearest(L, w.x, w.y, w.i, 8);
  assert.ok(mid.d < 1, 'in the middle of the tube');
  assert.ok(w.s > L.cps[1].s, 'not sent back');
  // just picked up again: a moment to steer away without another touch
  run(w, 0.1, { x: w.x, y: w.y, inside: true });
  assert.ok(w.grace > 0);
  // two more touches empty the battery
  for (let n = 0; n < 2; n++) {
    run(w, 0.6, { x: w.x, y: w.y, inside: true });
    for (let k = 0; k < 40 && w.state === 'held'; k++) SH.step(w, DT, { x: out.x, y: out.y, inside: true });
    run(w, n ? 0 : 0.6, { x: out.x, y: out.y, inside: true });
  }
  ev = events(w);
  assert.equal(w.touches, 3);
  assert.ok(ev.some(e => e.type === 'empty'));
  assert.equal(w.state, 'home');
  run(w, 0.7, {});
  assert.equal(w.state, 'wait');
  assert.deepEqual([w.x, w.y], [L.cps[1].x, L.cps[1].y], 'back at the last lantern');
  assert.equal(w.cells, L.cells, 'with a full battery');
});

test('lanterns light in order and fill the battery; stars count touches; the lamp lights with the time and crown', () => {
  const L = build(2), w = SH.create(L);
  run(w, 0.1, { x: L.start.x, y: L.start.y, inside: true });
  w.cells = 1;
  walkTo(w, L.cps[1].s + 5);
  const lit = events(w).filter(e => e.type === 'lantern');
  assert.deepEqual(Array.from(lit, e => e.cp), [1]);
  assert.equal(lit[0].recharge, true);
  assert.equal(w.cells, L.cells);
  walkTo(w, L.len, 260);
  assert.ok(w.done);
  const win = events(w).find(e => e.type === 'win');
  assert.deepEqual([win.touches, win.stars], [0, 3]);
  assert.equal(win.crown, w.clock <= L.par);
  assert.deepEqual([0, 1, 2, 3, 5].map(SH.stars), [3, 2, 2, 1, 1]);
});

test('bolts sit off the middle line, away from gates and orbs, and are collected on the way', () => {
  SH.LEVELS.forEach((def, i) => {
    const L = build(i);
    L.bolts.forEach(b => {
      assert.ok(Math.abs(b.off) > 0.3);
      L.gates.forEach(g => assert.ok(Math.abs(g.s - b.s) >= 60, 'bolt on a gate in ' + (i + 1)));
      L.orbs.forEach(o => assert.ok(Math.abs(o.s - b.s) >= 60, 'bolt on an orb in ' + (i + 1)));
    });
  });
  const L = build(0), w = SH.create(L), b = L.bolts[0];
  run(w, 0.1, { x: L.start.x, y: L.start.y, inside: true });
  walkTo(w, b.s - 40);
  for (let k = 0; k < 60 && !w.bolts[0]; k++) SH.step(w, DT, { x: b.x, y: b.y, inside: true });
  assert.equal(w.bolts[0], true);
  assert.equal(events(w).find(e => e.type === 'bolt').got, 1);
});

test('a shut gate touches a held spark; an open one lets it through; orbs touch on contact', () => {
  const L = build(12), g = L.gates[0], w = SH.create(L);
  run(w, 0.1, { x: L.start.x, y: L.start.y, inside: true });
  walkTo(w, g.s - 30);
  // wait for the gate to be fully shut, then stand in it
  while (SH.gateShut(g, w.t) < 1) SH.step(w, DT, { x: w.x, y: w.y, inside: true });
  events(w);
  const inGate = pt(L, g.s);
  for (let k = 0; k < 30 && w.state === 'held'; k++) SH.step(w, DT, { x: inGate.x, y: inGate.y, inside: true });
  assert.equal(events(w).find(e => e.type === 'zap').why, 'gate');
  // open: the same place is safe
  const w2 = SH.create(L);
  while (SH.gateShut(g, w2.t) > 0 || ((w2.t / g.period + g.phase) % 1) > g.open * 0.3) w2.t += DT;
  assert.equal(SH.hit(w2, inGate.x, inGate.y, SH.at(L, g.s).i).why, '');
  // orbs
  const O = build(18), w3 = SH.create(O), o = SH.orbPos(O, O.orbs[0], 0);
  assert.equal(SH.hit(w3, o.x, o.y, SH.at(O, O.orbs[0].s).i).why, 'orb');
});

test('breathing walls squeeze in but always leave a safe middle lane', () => {
  SH.LEVELS.forEach((def, i) => {
    const L = build(i, 1);
    L.pulses.forEach(q => {
      for (let t = 0; t < 6; t += 0.05) {
        const hw = SH.halfWidth(L, (q.s0 + q.s1) / 2, t);
        assert.ok(hw >= SH.R + 12 && hw <= L.hw);
      }
      let min = L.hw;
      for (let t = 0; t < 6; t += 0.05) min = Math.min(min, SH.halfWidth(L, (q.s0 + q.s1) / 2, t));
      assert.ok(min < L.hw * 0.75, 'it really breathes in ' + (i + 1));
    });
  });
});

test('the arrow keys move the spark too, and the pointer can take it back by touching it', () => {
  const L = build(0), w = SH.create(L);
  run(w, 0.5, { kx: -1, ky: 0 });
  assert.equal(w.state, 'held');
  assert.ok(w.x < L.start.x - 100 && w.dragged > 100, 'left walks along the first wire');
  run(w, 0.2, { x: 50, y: 700, inside: true });
  assert.equal(w.state, 'held', 'a pointer elsewhere does not drop a spark held by the keys');
  run(w, 0.1, { x: w.x, y: w.y, inside: true });
  run(w, 0.2, { x: w.x - 20, y: w.y, inside: true });
  assert.equal(w.viaKeys, false, 'the pointer took it');
});

test('Wire Rush: waits for the pointer, then scrolls by itself, faster and narrower, and keeps a pilot alive', () => {
  const r = SH.rush(SH.params(0.3), 5);
  for (let k = 0; k < 120; k++) SH.rushStep(r, DT, { x: 100, y: 100, inside: true });
  assert.equal(r.mode, 'ready');
  assert.equal(r.cam, 0, 'nothing moves before the spark is picked up');
  SH.rushStep(r, DT, { x: r.x, y: r.y, inside: true });
  assert.equal(r.mode, 'run');
  const w0 = SH.wire(r, 1000).hw;
  let n = 0;
  const pilot = () => ({ x: 760, y: SH.wire(r, SH.rushD(r, 760)).y, inside: true });
  for (; n < 40 * 60 && !r.over; n++) SH.rushStep(r, DT, pilot());
  assert.ok(n >= 25 * 60, 'a pilot on the middle line lasts a while: ' + (n / 60).toFixed(1));
  assert.ok(r.v > r.v0 + 40, 'faster');
  assert.ok(SH.wire(r, 6000).hw < w0 - 10, 'narrower');
  assert.ok(r.metres > 100);
  // no hands: the wire runs away and the run ends soon
  const idle = SH.rush(SH.params(0.3), 9);
  SH.rushStep(idle, DT, { x: idle.x, y: idle.y, inside: true });
  let m = 0;
  for (; m < 60 * 60 && !idle.over; m++) SH.rushStep(idle, DT, {});
  assert.ok(idle.over && m < 30 * 60, 'without hands the run ends: ' + (m / 60).toFixed(1));
  assert.equal(idle.touches, 3);
});

test('Wire Rush: a touch costs a cell, then the walls hold the spark for a moment; bolts count five', () => {
  const r = SH.rush(SH.params(0.3), 2);
  SH.rushStep(r, DT, { x: r.x, y: r.y, inside: true });
  for (let k = 0; k < 20 && !r.touches; k++) SH.rushStep(r, DT, { x: r.x, y: 120, inside: true });
  assert.equal(r.cells, 2);
  for (let k = 0; k < 30; k++) SH.rushStep(r, DT, { x: r.x, y: 120, inside: true });
  assert.equal(r.touches, 1, 'held in, no second touch while flashing');
  const wv = SH.wire(r, SH.rushD(r, r.x));
  assert.ok(Math.abs(r.y - wv.y) < wv.hw, 'inside the tube');
  r.bolts = 2;
  assert.equal(SH.rushScore(r), r.metres + 10);
  // rush gates always leave a gap on the other side
  const view = SH.rushView(r);
  view.items.filter(i => i.kind === 'gate').forEach(g => assert.ok(g.shut <= 0.6));
});

test('saves: a fresh save, damaged saves load as playable ones, old saves keep their stars, skins open with stars', () => {
  const fresh = SH.loadSave(null);
  assert.equal(fresh.v, 3);
  assert.equal(fresh.stars.length, 30);
  assert.equal(SH.unlocked(fresh), 0);
  assert.equal(SH.rushOpen(fresh), false);
  for (const bad of ['x', 7, [], { stars: 'no' }, { stars: [9, -1, 'a'], best: [-4], skin: 'gold', last: 99, rush: -5 }]) {
    const s = SH.loadSave(bad);
    assert.equal(s.stars.length, 30);
    assert.ok(s.stars.every(n => n >= 0 && n <= 3));
    assert.equal(s.skin, 'sun');
    assert.equal(s.rush, 0);
  }
  // an old v2 save (the wires before this rebuild)
  const old = SH.loadSave({ v: 2, stars: Array.from({ length: 30 }, (_, i) => (i < 12 ? 3 : 0)), flies: [2, 2], best: [3.3, 4.4], skin: 'pink', coach: true, last: 11 });
  assert.equal(SH.totalStars(old), 36);
  assert.equal(old.skin, 'pink', 'colours earned stay');
  assert.deepEqual([old.coach, old.last, old.best[0], old.bolts[0]], [true, 11, 0, 0], 'times and bolts of the old wires are not carried over');
  assert.equal(SH.unlocked(old), 12);
  assert.equal(SH.rushOpen(old), true);
  // record
  const s = SH.loadSave(null);
  let news = SH.record(s, 0, { stars: 3, bolts: 1, time: 9.4, crown: false });
  assert.deepEqual([news.newStars, news.opened, news.newBest, s.best[0]], [3, 1, false, 9.4]);
  news = SH.record(s, 0, { stars: 1, bolts: 3, time: 6.1, crown: true });
  assert.deepEqual([news.newStars, news.newBest, news.crown, s.stars[0], s.bolts[0], s.crown[0]], [0, true, true, 3, 3, true]);
  SH.record(s, 1, { stars: 3, bolts: 0, time: 9, crown: false });
  news = SH.record(s, 2, { stars: 3, bolts: 0, time: 9, crown: false });
  assert.equal(news.rush, true, 'finishing 1-3 opens Wire Rush');
  assert.equal(news.skin && news.skin.id, 'mint', 'nine stars open the mint spark');
  assert.equal(SH.recordRush(s, 50), true);
  assert.equal(SH.recordRush(s, 40), false);
  const back = SH.loadSave(JSON.parse(JSON.stringify(s)));
  assert.deepEqual([back.stars[0], back.bolts[0], back.best[0], back.crown[0], back.rush], [3, 3, 6.1, true, 50]);
});

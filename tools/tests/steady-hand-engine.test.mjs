// سلك الشرارة's pure engine in Node: five worlds of six tracks that stay on screen, bend gently
// and never run into themselves; a bot on the centre line (waiting for gates and orbs) lights
// every lamp with no touch, slow or quick, easy or hard; the spark waits to be picked up,
// follows the pointer, lets go when the pointer rushes off, and cannot jump a wall; touches
// send it back to the last lantern; gates, orbs and breathing walls; keys; fireflies; saves.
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

// A careful player: walks the centre line at v px/s; waits before gates and orbs until a
// straight pass (on a side lane for orbs) is safe all the way through.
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

test('the engine is pure: no Kit, no page, no timers, no randomness', () => {
  for (const f of ['engine.js', 'levels.js']) {
    const code = src(f).replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
    assert.doesNotMatch(code, /Math\.random|document\.|Kit\.|setTimeout|setInterval|localStorage|requestAnimationFrame|Date\.now/, f);
  }
});

test('five worlds of six levels, each with an Arabic name and sensible parts', () => {
  assert.equal(SH.WORLDS.length, 5);
  assert.equal(SH.LEVELS.length, 30);
  for (const def of SH.LEVELS) {
    assert.match(def.name, /[\u0600-\u06ff]/);
    assert.ok(def.w >= 44 && def.w <= 60, def.name);
    for (const g of def.gates || []) assert.ok(g[0] > 0.05 && g[0] < 0.95 && g[2] >= 2, def.name);
    for (const o of def.orbs || []) assert.ok(o[0] > 0.05 && o[0] < 0.95 && o[1] >= 2, def.name);
    for (const f of def.flies || []) assert.ok(Math.abs(f[1]) <= 0.6, def.name);
  }
  // worlds teach one idea each before mixing them
  const has = (k, from, to) => SH.LEVELS.slice(from, to).some(d => d[k]);
  assert.ok(!has('gates', 0, 12) && !has('orbs', 0, 18) && !has('pulse', 0, 24), 'new ideas arrive world by world');
  assert.ok(SH.LEVELS.slice(12, 18).every(d => d.gates) && SH.LEVELS.slice(18, 24).every(d => d.orbs) && SH.LEVELS.slice(24).every(d => d.pulse));
});

test('every track stays on screen below the top bar, bends gently and never runs into itself, even at its widest', () => {
  SH.LEVELS.forEach((def, i) => {
    for (const level of [0, 1]) {
      const L = build(i, level), hw = L.hw;
      for (let k = 0; k < L.n; k++) {
        assert.ok(L.xs[k] >= hw + 6 && L.xs[k] <= SH.W - hw - 6 && L.ys[k] >= SH.TOP + hw + 6 && L.ys[k] <= SH.H - hw - 6, `${def.name} on screen`);
      }
      for (let k = 3; k < L.n - 3; k += 2) {
        const [ax, ay, bx, by, cx, cy] = [L.xs[k - 3], L.ys[k - 3], L.xs[k], L.ys[k], L.xs[k + 3], L.ys[k + 3]];
        const area = Math.abs((bx - ax) * (cy - ay) - (by - ay) * (cx - ax)) / 2;
        const r = area < 1e-6 ? Infinity : Math.hypot(bx - ax, by - ay) * Math.hypot(cx - bx, cy - by) * Math.hypot(cx - ax, cy - ay) / (4 * area);
        assert.ok(r >= hw * 1.05, `${def.name}: a bend of radius ${r.toFixed(0)} at half-width ${hw}`);
      }
      for (let a = 0; a < L.n; a += 3) for (let b = a + 3; b < L.n; b += 3) {
        const d = Math.hypot(L.xs[a] - L.xs[b], L.ys[a] - L.ys[b]);
        assert.ok(!(d < 2 * hw + 14 && L.ss[b] - L.ss[a] > 1.7 * d + 10), `${def.name}: two parts of the track touch`);
      }
    }
  });
});

test('every level is solvable: a careful bot lights the lamp with no touch, slow or quick, easy or hard', () => {
  SH.LEVELS.forEach((def, i) => {
    for (const level of [0, 1]) for (const v of [110, 320]) {
      const w = bot(build(i, level), v);
      assert.ok(w.done, `${def.name} (difficulty ${level}, ${v} px/s) finished`);
      assert.equal(w.touches, 0, `${def.name} (difficulty ${level}, ${v} px/s) with no touch`);
    }
  });
});

test('levels are short: a slow careful hand finishes world 1 in under half a minute', () => {
  for (let i = 0; i < 6; i++) assert.ok(bot(build(i, 0), 110).t < 30, SH.LEVELS[i].name);
});

test('the difficulty: harder means narrower tracks, faster parts and fewer lanterns', () => {
  const easy = build(15, 0), hard = build(15, 1);
  assert.ok(easy.hw > hard.hw);
  assert.ok(easy.gates[0].period > hard.gates[0].period);
  assert.ok(build(2, 0).cps.length > build(2, 1).cps.length);
  assert.ok(build(0, 0).cps.length >= 4, 'even the first wire has lanterns');
});

test('the spark waits until the pointer touches it, then follows; a rushing pointer lets go safely', () => {
  const L = build(0), w = SH.create(L);
  run(w, 1, { x: L.start.x + 120, y: L.start.y, inside: true });
  assert.equal(w.state, 'wait', 'a pointer elsewhere does not pull the spark');
  assert.equal(w.dragged, 0);
  run(w, 0.1, { x: L.start.x + 10, y: L.start.y, inside: true });
  assert.equal(w.state, 'held');
  assert.ok(events(w).some(e => e.type === 'grab'));
  const p = pt(L, 120);
  run(w, 0.5, { x: p.x, y: p.y, inside: true });
  assert.ok(Math.hypot(w.x - p.x, w.y - p.y) < 1, 'it follows the pointer');
  assert.ok(w.dragged > 100);
  const far = pt(L, 500);
  run(w, 0.1, { x: far.x, y: far.y, inside: true });
  assert.equal(w.state, 'wait', 'a pointer far ahead lets go');
  assert.equal(w.touches, 0, 'safely');
  assert.ok(w.s < 200, 'the spark stays where it was');
  run(w, 0.1, { x: w.x, y: w.y, inside: true });
  assert.equal(w.state, 'held');
  run(w, 0.1, { x: w.x, y: w.y, inside: false });
  assert.equal(w.state, 'wait', 'leaving the picture lets go');
  SH.step(w, DT, { x: w.x, y: w.y, inside: true });
  SH.drop(w, 'focus');
  assert.equal(w.state, 'wait');
});

test('a quick move towards the next row of the snake is caught on the wall or lets go, never jumps', () => {
  const L = build(5, 1), w = SH.create(L);
  for (let s = 0; s < 400; s += 4) { const p = pt(L, s); SH.step(w, DT, { x: p.x, y: p.y, inside: true }); }
  assert.equal(w.touches, 0);
  const before = w.best;
  // the row below is 210 px away: too far to follow, so the spark is let go, safe
  SH.step(w, DT, { x: w.x, y: w.y + 210, inside: true });
  assert.equal(w.state, 'wait');
  assert.equal(w.touches, 0);
  // picked up again and pulled 160 px down: the wall in between touches it
  SH.step(w, DT, { x: w.x, y: w.y, inside: true });
  run(w, 0.3, { x: w.x, y: w.y + 160, inside: true });
  assert.equal(w.touches, 1);
  assert.ok(w.best <= before + 1, 'no progress was skipped');
});

test('a touch sends the spark back to the last lantern; lanterns light in order', () => {
  const L = build(2, 0.3), w = SH.create(L);
  const target = L.cps[2].s + 30;
  for (let s = 0; s <= target; s += 4) { const p = pt(L, s); SH.step(w, DT, { x: p.x, y: p.y, inside: true }); }
  const lit = Array.from(events(w).filter(e => e.type === 'lantern'), e => e.cp);
  assert.deepEqual(lit, [1, 2]);
  const a = SH.at(L, w.s);
  run(w, 0.2, { x: a.x + a.nx * (L.hw + 30), y: a.y + a.ny * (L.hw + 30), inside: true });
  assert.equal(w.touches, 1);
  run(w, 0.8, { x: -100, y: -100, inside: false });
  assert.equal(w.state, 'wait');
  assert.ok(Math.hypot(w.x - L.cps[2].x, w.y - L.cps[2].y) < 0.5, 'back at lantern 2');
  assert.ok(events(w).some(e => e.type === 'zap' && e.why === 'wall'));
});

test('stars count touches; the lamp lights at the end; fireflies are collected on the way', () => {
  assert.deepEqual([0, 1, 2, 3, 9].map(SH.stars), [3, 2, 2, 1, 1]);
  const L = build(0), w = SH.create(L);
  for (let s = 0; s <= L.len + 4 && !w.done; s += 4) {
    const near = L.flies.find(f => Math.abs(f.s - s) < 40);
    const p = near ? { x: near.x, y: near.y } : pt(L, s);
    SH.step(w, DT, { x: p.x, y: p.y, inside: true });
  }
  assert.ok(w.done);
  const ev = events(w);
  assert.ok(ev.some(e => e.type === 'fly'));
  assert.deepEqual(Array.from(ev.filter(e => e.type === 'win'), e => e.stars), [3]);
  assert.ok(w.flies.every(Boolean));
});

test('a shut gate touches a held spark; an open one lets it through; orbs touch on contact', () => {
  const L = build(12, 0.3), g = L.gates[0];
  const w = SH.create(L);
  const shutAt = [...Array(400).keys()].map(k => k / 60).find(t => SH.gateShut(g, t) === 1);
  const openAt = [...Array(400).keys()].map(k => k / 60).find(t => SH.gateShut(g, t) === 0);
  const a = SH.at(L, g.s);
  w.t = shutAt;
  assert.equal(SH.hit(w, a.x, a.y, a.i).why, 'gate');
  w.t = openAt;
  assert.equal(SH.hit(w, a.x, a.y, a.i).why, '');
  const L2 = build(18, 0.3), w2 = SH.create(L2), o = SH.orbPos(L2, L2.orbs[0], 0);
  assert.equal(SH.hit(w2, o.x, o.y, SH.at(L2, L2.orbs[0].s).i).why, 'orb');
  const other = SH.at(L2, L2.orbs[0].s);
  const side = other.nx * -Math.sign(o.u || 1) * L2.hw * 0.5, side2 = other.ny * -Math.sign(o.u || 1) * L2.hw * 0.5;
  if (Math.abs(o.u) > L2.hw * 0.4) assert.equal(SH.hit(w2, other.x + side, other.y + side2, other.i).why, '', 'the far lane is clear');
});

test('breathing walls squeeze in but always leave a safe middle lane', () => {
  for (let i = 24; i < 30; i++) {
    const L = build(i, 1);
    for (const q of L.pulses) for (let t = 0; t < 5; t += 0.05) for (let s = q.s0; s <= q.s1; s += 20) {
      assert.ok(SH.halfWidth(L, s, t) >= SH.R + 12, SH.LEVELS[i].name);
    }
    const q = L.pulses[0];
    const widths = [...Array(60).keys()].map(k => SH.halfWidth(L, (q.s0 + q.s1) / 2, k / 20));
    assert.ok(Math.min(...widths) < L.hw * 0.75, 'they really squeeze');
  }
});

test('the arrow keys move the spark too, and the pointer can take it back by touching it', () => {
  const L = build(0), w = SH.create(L);
  run(w, 0.5, { kx: 1, ky: 0, inside: false });
  assert.equal(w.state, 'held');
  assert.ok(w.x > L.start.x + 100, 'right moves right');
  run(w, 0.3, { x: w.x + 100, y: w.y, inside: true });
  assert.ok(w.state === 'held' && w.x < L.start.x + 160, 'a pointer elsewhere does not pull a key-held spark');
  run(w, 0.1, { x: w.x, y: w.y, inside: true });
  const x0 = w.x;
  run(w, 0.3, { x: x0 + 60, y: w.y, inside: true });
  assert.ok(w.x > x0 + 50, 'the pointer took it over');
});

test('saves: a fresh save, damaged saves load as playable ones, stars and best times are kept, skins open with stars', () => {
  const s = SH.loadSave(null);
  assert.equal(s.stars.length, 30);
  assert.equal(SH.unlocked(s), 0);
  const junk = SH.loadSave({ stars: [5, 2, 'x', -1], flies: [99], best: [-3, 12.34], skin: 'rainbow', coach: 1, last: 99 });
  assert.deepEqual([...junk.stars.slice(0, 4)], [0, 2, 0, 0]);
  assert.equal(junk.flies[0], 0);
  assert.equal(junk.best[1], 12.3);
  assert.equal(junk.skin, 'sun', 'a locked skin is not worn');
  assert.equal(junk.coach, false);
  assert.equal(junk.last, 0);
  let out = SH.record(s, 0, { stars: 2, flies: 1, time: 9.04 });
  assert.equal(out.opened, 1);
  assert.equal(s.best[0], 9);
  out = SH.record(s, 0, { stars: 1, flies: 0, time: 7.5 });
  assert.equal(s.stars[0], 2, 'a worse try never lowers the stars');
  assert.equal(s.flies[0], 1);
  assert.equal(out.newBest, true);
  assert.equal(s.best[0], 7.5);
  for (let i = 1; i < 4; i++) SH.record(s, i, { stars: 3, flies: 0, time: 10 });
  assert.equal(SH.totalStars(s), 11);
  assert.equal(SH.skinOpen(s, 'mint'), true);
  assert.equal(SH.skinOpen(s, 'pink'), false);
});

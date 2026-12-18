// منحدر النيون rules: 15 slopes in 5 zones that a path-following player always finishes, three
// star crystals on each that can all be reached, steering, jumps (with a jump buffer and a
// little coyote time), red blocks, holes, hurdles, ramps, boost arrows, moving blocks and
// blinking lasers, gem combos and close passes, a crash that sends the ball back to the last
// gate (never a game over on a slope), stars, the endless Neon Run with shields, and saves.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const NS = require('../../games/neon-slope/engine.js');
const DT = 1 / 60;

// A path follower: steers to the path a little ahead and jumps before anything on the path
// that needs a jump (never just before a ramp, which throws it up anyway).
function bot(st) {
  const TL = NS.TL, i = Math.floor(st.d / TL);
  const look = Math.max(1, Math.round(st.vz * 0.16 / TL));
  const dx = NS.colX(NS.pathAt(st, i + look)) - st.x;
  NS.steer(st, Math.abs(dx) < 0.15 ? 0 : dx);
  const ahead = st.d + st.vz * 0.22;
  for (let k = i; k <= Math.floor((ahead + 1) / TL); k++) {
    const r = NS.rowAt(st, k);
    if (!r) continue;
    const pc = NS.pathAt(st, k), zc = k * TL + TL / 2;
    if (zc < st.d) continue;
    if (r.ramp) break;
    const need = r.hole || r.bl.some(q => q.low && q.c === pc) || !!r.lz;
    if (need && zc - st.d < st.vz * 0.2 + 1.0) { NS.jump(st); break; }
  }
}
// The same player, turning off the path for a star crystal six rows ahead.
function starBot(st) {
  bot(st);
  const i = Math.floor(st.d / NS.TL);
  for (const bi of st.b.bigs) {
    if (bi - i <= 6 && bi - i >= -1 && !st.bigs.includes(bi)) {
      const dx = NS.colX(st.b.rows[bi].big) - st.x;
      NS.steer(st, Math.abs(dx) < 0.15 ? 0 : dx);
    }
  }
}
function play(st, who = bot, max = 150) {
  let t = 0;
  const ev = [];
  while (!st.done && !st.over && t < max) { who(st); NS.step(st, DT); ev.push(...st.ev); st.ev.length = 0; t += DT; }
  return { t, ev };
}
// A run on the first slope whose next rows are plain tiles, for one rule at a time.
function flat(def = NS.SLOPES[0], rows = 80) {
  const st = NS.create(def, 0.3, 1);
  for (let i = 0; i < rows; i++) Object.assign(st.b.rows[i], { m: 127, bl: [], mv: null, lz: null, gem: 0, air: [], big: -1, boost: 0, ramp: 0, gate: 0, shield: -1, hole: false });
  st.x = 0;
  return st;
}
const rowAhead = (st, rows) => Math.floor(st.d / NS.TL) + rows;
const steps = (st, n) => { const ev = []; for (let i = 0; i < n; i++) { NS.step(st, DT); ev.push(...st.ev); st.ev.length = 0; } return ev; };

test('the rules file stays pure: no clock, no randomness, no page', () => {
  const src = fs.readFileSync(new URL('../../games/neon-slope/engine.js', import.meta.url), 'utf8');
  for (const word of ['Math.random', 'Date', 'document.', 'window.', 'Kit.', 'setTimeout', 'performance']) assert.equal(src.includes(word), false, word);
});

test('15 slopes in 5 zones of 3, each built the same for the same seed', () => {
  assert.equal(NS.COUNT, 15);
  assert.equal(NS.ZONES.length, 5);
  NS.ZONES.forEach((z, zi) => { assert.equal(z.slopes.length, 3); assert.ok(z.name); z.slopes.forEach(s => assert.equal(s.zone, zi)); });
  const a = NS.build(NS.SLOPES[7], 0.5, 9), b = NS.build(NS.SLOPES[7], 0.5, 9), c = NS.build(NS.SLOPES[7], 0.5, 10);
  assert.deepEqual(a.rows, b.rows);
  assert.deepEqual(a.path, b.path);
  assert.notDeepEqual(a.path, c.path);
  // later slopes are longer and faster
  assert.ok(NS.SLOPES[14].rows > NS.SLOPES[0].rows);
  assert.ok(NS.SLOPES[14].speed[1] > NS.SLOPES[0].speed[1]);
});

test('a player who follows the path finishes every slope without a crash, at every difficulty', () => {
  const out = [];
  NS.SLOPES.forEach((def, s) => {
    for (const dial of [0, 0.5, 1]) for (let seed = 1; seed <= 4; seed++) {
      const st = NS.create(def, dial, seed);
      const { t } = play(st);
      if (!st.done || st.crashes) out.push(`slope ${s + 1} dial ${dial} seed ${seed}: done ${st.done}, crashes ${st.crashes} at ${Math.round(st.d)} m`);
      // a slope takes about half a minute
      if (dial === 0.5 && seed === 1) assert.ok(t > 18 && t < 60, `slope ${s + 1} took ${t.toFixed(1)} s`);
    }
  });
  assert.deepEqual(out, []);
});

test('every slope has three star crystals, and a player can take all three without a crash', () => {
  const out = [];
  NS.SLOPES.forEach((def, s) => {
    for (const dial of [0, 1]) for (let seed = 1; seed <= 3; seed++) {
      const st = NS.create(def, dial, seed);
      if (st.b.bigs.length !== 3) { out.push(`slope ${s + 1}: ${st.b.bigs.length} crystals`); continue; }
      st.b.bigs.forEach(i => assert.notEqual(st.b.rows[i].big, st.b.path[i], 'a crystal is off the path'));
      play(st, starBot);
      if (!st.done || st.big !== 3 || st.crashes) out.push(`slope ${s + 1} dial ${dial} seed ${seed}: big ${st.big}, crashes ${st.crashes}`);
      else assert.equal(NS.stars(st), 3);
    }
  });
  assert.deepEqual(out, []);
});

test('steering moves the ball sideways and the rails stop it at the edge', () => {
  const st = flat();
  NS.steer(st, 1);
  steps(st, 10);
  assert.ok(st.x > 0.8, 'steers right');
  steps(st, 120);
  assert.ok(Math.abs(st.x - (NS.HALF - NS.R)) < 1e-9, 'held by the right rail');
  NS.steer(st, 0);
  const x = st.x;
  steps(st, 30);
  assert.ok(Math.abs(st.x - x) < 0.01, 'letting go stops');
  NS.steer(st, -1);
  steps(st, 30);
  assert.ok(st.x < x - 2);
});

test('a jump clears a low hurdle; a pressed jump just before landing still counts', () => {
  const st = flat();
  const i = rowAhead(st, 6);
  st.b.rows[i].bl = [{ c: 3, h: NS.LOW_H, low: true }];
  const zc = i * NS.TL + NS.TL / 2;
  while (zc - st.d > st.vz * 0.2 + 0.6) steps(st, 1);
  NS.jump(st);
  const ev = steps(st, 60);
  assert.equal(st.crashes, 0);
  assert.ok(ev.some(e => e.type === 'jump') && ev.some(e => e.type === 'land'));
  // without a jump the same hurdle is a crash
  const st2 = flat();
  st2.b.rows[rowAhead(st2, 6)].bl = [{ c: 3, h: NS.LOW_H, low: true }];
  assert.ok(steps(st2, 90).some(e => e.type === 'crash' && e.why === 'block'));
  // the jump buffer: pressed in the air a moment before landing, the ball jumps again
  const st3 = flat();
  NS.jump(st3);
  steps(st3, 1);
  let n = 0;
  while (!st3.grounded && n++ < 200) { if (st3.vy < 0 && st3.y < 0.5) NS.jump(st3); steps(st3, 1); }
  steps(st3, 4);
  assert.equal(st3.jumps, 2);
});

test('a red block sends the ball back to the last gate with a moment of ghosting, never a game over', () => {
  const st = flat();
  st.cp = 4;
  st.b.path[4] = 3;
  const i = rowAhead(st, 6);
  st.b.rows[i].bl = [{ c: 3, h: NS.TALL_H, low: false }];
  let ev = [];
  for (let n = 0; n < 300 && !ev.some(e => e.type === 'respawn'); n++) ev = ev.concat(steps(st, 1));
  assert.ok(ev.some(e => e.type === 'crash' && e.why === 'block'));
  assert.equal(st.crashes, 1);
  assert.equal(st.over, false);
  assert.equal(st.dead, 0);
  assert.equal(ev.at(-1).row, 4);
  assert.equal(Math.floor(st.d / NS.TL), 4, 'back at the gate');
  assert.ok(st.ghost > 1);
  assert.equal(st.combo, 0);
});

test('a hole drops the ball; a ramp throws it over a gap; a boost arrow speeds it up', () => {
  const st = flat();
  const i = rowAhead(st, 5);
  st.b.rows[i].hole = true; st.b.rows[i].m = 0;
  st.b.rows[i + 1].hole = true; st.b.rows[i + 1].m = 0;
  assert.ok(steps(st, 120).some(e => e.type === 'crash' && e.why === 'fall'));
  const st2 = flat();
  const j = rowAhead(st2, 5);
  st2.b.rows[j].ramp = 127;
  for (let k = 1; k <= 3; k++) Object.assign(st2.b.rows[j + k], { hole: true, m: 0 });
  const ev = steps(st2, 120);
  assert.ok(ev.some(e => e.type === 'ramp'));
  assert.equal(st2.crashes, 0, 'the ramp clears three missing rows');
  const st3 = flat();
  steps(st3, 60);
  const v = st3.vz;
  st3.b.rows[rowAhead(st3, 2)].boost = 127;
  const ev3 = steps(st3, 50);
  assert.ok(ev3.some(e => e.type === 'boost'));
  assert.ok(st3.vz > v + 2);
});

test('a laser hurts only while it is on; a moving block hurts where it is', () => {
  const on = flat(), i = rowAhead(on, 6);
  on.b.rows[i].lz = { per: 100, ph: 0, on: 1 };
  assert.ok(steps(on, 120).some(e => e.why === 'laser'));
  const off = flat(), j = rowAhead(off, 6);
  off.b.rows[j].lz = { per: 100, ph: 0.5, on: 0.1 };
  steps(off, 120);
  assert.equal(off.crashes, 0);
  // the warning grows just before the laser comes on
  assert.equal(NS.laserWarn({ per: 2, ph: 0, on: 0.5 }, 0.5), 0);
  assert.ok(NS.laserWarn({ per: 2, ph: 0, on: 0.5 }, 1.95) > 0.5);
  const mv = flat(), k = rowAhead(mv, 6);
  mv.b.rows[k].mv = { a: 3, b: 3, per: 2, ph: 0, h: NS.TALL_H };
  assert.ok(steps(mv, 120).some(e => e.why === 'block'));
  const away = flat(), m = rowAhead(away, 6);
  away.b.rows[m].mv = { a: 0, b: 0, per: 2, ph: 0, h: NS.TALL_H };
  steps(away, 120);
  assert.equal(away.crashes, 0);
});

test('gems in a row build a combo and a multiplier; a close pass adds two; a crash resets it', () => {
  const st = flat();
  for (let r = 0; r < 40; r++) st.b.rows[rowAhead(st, 2) + r].gem = 1 << 3;
  const ev = steps(st, 500);
  assert.ok(st.gems >= 30);
  assert.equal(st.combo, st.gems);
  assert.equal(NS.mult(7), 1);
  assert.equal(NS.mult(8), 2);
  assert.equal(NS.mult(100), 5);
  assert.ok(ev.some(e => e.type === 'gem' && e.mult >= 4));
  assert.ok(NS.score(st) > Math.floor(st.d) + st.gems);
  const near = flat(), i = rowAhead(near, 6);
  near.b.rows[i].bl = [{ c: 4, h: NS.TALL_H, low: false }];
  near.x = NS.colX(3) + 0.3;
  steps(near, 120);
  assert.equal(near.crashes, 0);
  assert.equal(near.close, 1);
  assert.equal(near.combo, 2);
  near.b.rows[rowAhead(near, 4)].bl = [0, 1, 2, 3, 4, 5, 6].map(c => ({ c, h: NS.TALL_H, low: false }));
  steps(near, 120);
  assert.equal(near.combo, 0);
});

test('stars: one for the finish, one for the three crystals, one for at most one crash', () => {
  const st = NS.create(NS.SLOPES[0], 0.3, 1);
  assert.equal(NS.stars(Object.assign({}, st, { big: 0, crashes: 5 })), 1);
  assert.equal(NS.stars(Object.assign({}, st, { big: 3, crashes: 5 })), 2);
  assert.equal(NS.stars(Object.assign({}, st, { big: 2, crashes: 1 })), 2);
  assert.equal(NS.stars(Object.assign({}, st, { big: 3, crashes: 0 })), 3);
  // gates every so often, and the finish ends the slope
  assert.ok(st.b.gates.length >= 2);
  st.god = true;
  const { ev } = play(st, () => {});
  assert.equal(st.done, true);
  assert.ok(ev.some(e => e.type === 'gate'));
  assert.equal(ev.at(-1).type, 'finish');
});

test('the endless run: one ball, shields that save one crash, new pieces and zones as it goes', () => {
  assert.deepEqual(NS.endlessKinds(0).sort(), ['blocks', 'holes', 'run']);
  assert.ok(NS.endlessKinds(1000).includes('lasers'));
  assert.ok(NS.endlessSpeed(1500) > NS.endlessSpeed(0));
  assert.equal(NS.endlessSpeed(1e6), 24);
  const st = NS.create(NS.ENDLESS, 0.3, 4);
  assert.equal(st.endless, true);
  assert.equal(st.len, 0);
  st.shield = true;
  const i = rowAhead(st, 6), p = NS.pathAt(st, i);
  st.b.rows[i].bl = [0, 1, 2, 3, 4, 5, 6].map(c => ({ c, h: NS.TALL_H, low: false }));
  st.x = NS.colX(p);
  let ev = [];
  for (let n = 0; n < 60 && !ev.some(e => e.type === 'saved'); n++) { NS.steer(st, 0); ev = ev.concat(steps(st, 1)); }
  assert.ok(ev.some(e => e.type === 'saved'));
  assert.equal(st.shield, false);
  assert.equal(st.over, false);
  // a second crash with no shield ends the run
  const j = rowAhead(st, 12);
  st.b.rows[j].bl = [0, 1, 2, 3, 4, 5, 6].map(c => ({ c, h: NS.TALL_H, low: false }));
  ev = steps(st, 120);
  assert.equal(st.over, true);
  assert.equal(ev.at(-1).type, 'over');
  // a good player gets far; the zone changes every 500 m; shields lie on the way
  const far = NS.create(NS.ENDLESS, 0, 2);
  const res = play(far, bot, 120);
  assert.ok(far.d > 1200, `got ${Math.round(far.d)} m`);
  assert.ok(res.ev.some(e => e.type === 'zone'));
  assert.ok(far.b.rows.some(r => r.shield >= 0));
});

test('saves: v3 round trip, v2 slopes and crystals carry over, the first game keeps gems and best', () => {
  const s = NS.loadSave(null);
  assert.equal(s.v, 3);
  assert.equal(s.stars.length, 15);
  assert.equal(NS.endlessOpen(s), false);
  let r = NS.record(s, 0, { stars: 2, big: 1, gems: 30 });
  assert.deepEqual(r, { newStars: 2, opened: 1, ball: null, endless: false });
  NS.record(s, 1, { stars: 1, big: 0, gems: 10 });
  r = NS.record(s, 2, { stars: 1, big: 0, gems: 5 });
  assert.equal(r.endless, true, 'the Neon Run opens after slope 1-3');
  assert.equal(r.ball, 'sun', 'four stars open the sun ball');
  assert.equal(NS.record(s, 0, { stars: 1, big: 3 }).newStars, 0, 'a worse run keeps the stars');
  assert.equal(s.big[0], 3);
  assert.equal(s.gems, 45);
  assert.deepEqual(NS.recordEndless(s, 812.6, 9), { newBest: true });
  assert.deepEqual(NS.recordEndless(s, 500, 1), { newBest: false });
  assert.equal(s.best, 812);
  assert.deepEqual(NS.loadSave(JSON.parse(JSON.stringify(s))), s);
  const v2 = NS.loadSave({ v: 2, stars: [3, 3, 2, 1, 0, 0, 0, 0, 0, 0, 0, 3], big: [3, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2], best: 950, gems: 300, ball: 'lime', coach: true });
  assert.deepEqual(v2.stars, [3, 3, 2, 1, 0, 0, 0, 0, 0, 0, 0, 3, 0, 0, 0]);
  assert.equal(v2.big[11], 2);
  assert.equal(v2.ball, 'lime');
  assert.equal(v2.coach, true);
  assert.equal(NS.unlocked(v2), 12);
  const v1 = NS.loadSave({ v: 1, best: 1834, gems: 420, owned: ['neon', 'lava'], skin: 'lava', runs: 12 });
  assert.equal(v1.best, 1834);
  assert.equal(v1.gems, 420);
  assert.equal(v1.coach, true);
  assert.equal(v1.ball, 'neon');
  assert.equal(NS.endlessOpen(v1), true);
  const bad = NS.loadSave({ v: 3, stars: [9, -1, 'x', 2.7], big: [7], best: -4, gems: 1e12, ball: 'prism' });
  assert.deepEqual(bad.stars.slice(0, 4), [0, 0, 0, 2]);
  assert.equal(bad.big[0], 0);
  assert.equal(bad.best, 0);
  assert.equal(bad.gems, 0);
  assert.equal(bad.ball, 'neon', 'a ball needs its stars');
});

// منحدر النيون rules: steering, red blocks and falls that send the ball back to the last
// checkpoint (no game over on a slope), ramps over gaps, yellow pads over walls, strips and
// bridges, moving blocks, rails on the first slopes, gems and big gems, stars, the endless
// run with three lives, every slope finishable by a planning player, and saves.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const NS = require('../../games/neon-slope/engine.js');

// A planning player: looks about two seconds ahead and steers to a column it can reach.
function makeBot(NS) {
  return function bot(st) {
    if (st.dead > 0) { NS.steer(st, 0); return; }
    const TL = NS.TL, i = Math.floor(st.d / TL), H = 14, C = NS.COLS;
    const safe = (k, c) => {
      const r = NS.rowAt(st, k);
      if (!r) return true;
      if (r.gap) { for (let j = k - 1; j >= k - 4; j--) { const q = NS.rowAt(st, j); if (q && q.ramp) return ((q.ramp >> c) & 1) === 1 || true; if (q && !q.gap) break; } return false; }
      if (!((r.mask >> c) & 1)) return false;
      if (r.blocks && r.blocks.includes(c)) {
        if (r.wall) { for (let j = k - 1; j >= k - 3; j--) { const q = NS.rowAt(st, j); if (q && q.pad && ((q.pad >> c) & 1)) return true; } }
        return false;
      }
      const t = st.t + ((k + 0.5) * TL - st.d) / Math.max(1, st.vz);
      for (const m of st.b.movers) if (m.row === k) { for (const dt of [-0.25, 0, 0.25]) if (Math.abs(NS.moverCol(m, t + dt) - c) < 0.95) return false; }
      return true;
    };
    // ramps and pads: the row before a gap must be the ramp's columns; a wall's row needs a pad two rows before
    const ok = [];
    for (let k = 0; k <= H; k++) { ok.push([]); for (let c = 0; c < C; c++) ok[k].push(safe(i + k, c)); }
    // gap rows: the columns are free in the air, but the ramp row before must be one of its columns
    for (let k = 1; k <= H; k++) { const r = NS.rowAt(st, i + k), q = NS.rowAt(st, i + k - 1); if (r && r.gap && q && q.ramp) for (let c = 0; c < C; c++) if (!((q.ramp >> c) & 1)) ok[k - 1][c] = false; }
    for (let k = 1; k <= H; k++) { const r = NS.rowAt(st, i + k); if (r && r.wall) for (let c = 0; c < C; c++) if (ok[k][c]) { for (let j = 1; j <= 3; j++) { if (k - j < 0) continue; const q = NS.rowAt(st, i + k - j); if (q && q.pad) { for (let cc = 0; cc < C; cc++) if (!((q.pad >> cc) & 1)) ok[k - j][cc] = false; } } } }
    // a column shift takes two rows: the ball is in both columns on the row between
    const best = ok.map(r => r.slice());
    const okk = (k, c) => c >= 0 && c < C && k <= H && ok[k][c];
    const bb = (k, c) => c >= 0 && c < C && (k > H ? true : best[k][c]);
    // a shift of one column takes about two rows
    const rps = 2;
    const shift = (k, c, d) => { for (let j = 1; j < rps; j++) if (!okk(k + j, c) || !okk(k + j, c + d)) return false; return bb(k + rps, c + d) && (k + rps > H || okk(k + rps, c + d)); };
    for (let k = H - 1; k >= 0; k--) for (let c = 0; c < C; c++) best[k][c] = ok[k][c] && (bb(k + 1, c) && okk(k + 1, c) || [-1, 1].some(d => shift(k, c, d)));
    const cur = NS.colOf(st.x);
    const opts = [];
    if (okk(1, cur) && bb(1, cur)) opts.push(cur);
    for (const d of [-1, 1]) if (shift(0, cur, d)) opts.push(cur + d);
    let tgt = cur, bestScore = -1e9;
    for (const c of opts.length ? opts : [cur - 1, cur, cur + 1].filter(c => c >= 0 && c < C)) {
      let score = c === cur ? 1 : 0;
      // how much room the plan keeps: count the good columns two and four rows on
      for (const k of [2, 4, 6]) for (const d of [-1, 0, 1]) if (bb(k, c + d) && okk(k, c + d)) score += 0.3;
      for (const g of st.b.gems) if (!g.gone && g.row > i && g.row < i + 6 && Math.abs(NS.colOf(g.x) - c) < 0.6 && g.y < 1.5) score += g.big ? 3 : 0.5;
      if (score > bestScore) { bestScore = score; tgt = c; }
    }
    const dx = NS.colX(tgt) - st.x;
    NS.steer(st, Math.abs(dx) < 0.12 || (Math.abs(dx) < 0.6 && Math.sign(st.vx) === Math.sign(dx) && Math.abs(st.vx) > Math.abs(dx) * 6) ? 0 : Math.sign(dx));
  };
}
const bot = makeBot(NS);

// A run on a course the test lays out: rows of '.' tiles, ' ' holes, '#' blocks, '/' ramps,
// '^' pads; 'C' at the end of a row marks a checkpoint.
function course(lines, def = NS.SLOPES[0]) {
  const st = NS.create(def, 0.3, 1);
  const rows = lines.map(line => {
    let mask = 0, ramp = 0, pad = 0; const blocks = [];
    for (let c = 0; c < 9; c++) {
      const ch = line[c] || ' ';
      if (ch !== ' ') mask |= 1 << c;
      if (ch === '#') blocks.push(c);
      if (ch === '/') ramp |= 1 << c;
      if (ch === '^') pad |= 1 << c;
    }
    return { mask, blocks: blocks.length ? blocks : null, ramp, pad, rails: false, cp: line[9] === 'C', pc: 4, gap: mask === 0, wall: blocks.length === 9 };
  });
  st.b.rows = rows; st.b.movers = []; st.b.gems = []; st.b.cps = rows.map((r, i) => r.cp ? i : -1).filter(i => i >= 0);
  st.b.finish = rows.length - 2; st.len = st.b.finish * NS.TL;
  return st;
}
function roll(st, seconds, each) {
  const evs = [];
  for (let f = 0; f < seconds * 60 && !st.done && !st.over; f++) { if (each) each(st); NS.step(st, 1 / 60); evs.push(...st.ev); st.ev.length = 0; }
  return evs;
}
const flat = n => Array(n).fill('.........');

test('twelve slopes in four zones, each the same for the same seed, longer as they go', () => {
  assert.equal(NS.COUNT, 12);
  assert.equal(NS.ZONES.length, 4);
  for (let i = 1; i < NS.COUNT; i++) if (i % NS.PER) assert.ok(NS.SLOPES[i].len > NS.SLOPES[i - 1].len);
  const key = b => b.rows.map(r => r.mask + ':' + (r.blocks || []).join(',')).join('|');
  assert.equal(key(NS.build(NS.SLOPES[5], 0.3, 9)), key(NS.build(NS.SLOPES[5], 0.3, 9)));
  assert.notEqual(key(NS.build(NS.SLOPES[5], 0.3, 9)), key(NS.build(NS.SLOPES[5], 0.3, 10)));
  assert.ok(NS.SLOPES.slice(0, 3).every(s => s.rails), 'the first zone has rails on its paths');
  assert.ok(NS.SLOPES.slice(3).every(s => !s.rails));
});

test('every slope has two checkpoints, three big gems and a clear start', () => {
  for (const dial of [0, 0.3, 0.8, 1]) for (let seed = 1; seed <= 15; seed++) NS.SLOPES.forEach((def, i) => {
    const b = NS.build(def, dial, seed);
    assert.equal(b.gems.filter(g => g.big).length, 3, `slope ${i + 1} seed ${seed}`);
    assert.ok(b.cps.length >= 3, 'the start and two checkpoints');
    for (const cp of b.cps) for (let k = cp; k < cp + 3; k++) assert.equal(b.rows[k].blocks, null, 'a checkpoint is clear ground');
    assert.ok(b.rows.slice(0, 7).every(r => r.mask === 511 && !r.blocks), 'a flat start');
    assert.ok(b.finish * NS.TL >= def.len - 20);
  });
});

test('steering moves the ball quickly and it stops when the key is let go', () => {
  const st = course(flat(80));
  roll(st, 0.3, s => NS.steer(s, 1));
  assert.ok(st.x > 0.8);
  const x = st.x;
  roll(st, 0.6, s => NS.steer(s, 0));
  assert.ok(st.x - x < 0.8, 'it stops within half a tile');
});

test('a red block or a fall sends the ball back to the last checkpoint, with no game over', () => {
  const st = course([...flat(10), '.........C', ...flat(6), '....#....', ...flat(20)]);
  let evs = [];
  for (let f = 0; f < 600 && !evs.some(e => e.type === 'crash'); f++) { NS.step(st, 1 / 60); evs.push(...st.ev); st.ev.length = 0; }
  const crash = evs.find(e => e.type === 'crash');
  assert.equal(crash.why, 'block');
  assert.equal(st.crashes, 1);
  assert.equal(st.over, false);
  evs = [];
  for (let f = 0; f < 90 && !evs.some(e => e.type === 'respawn'); f++) { NS.step(st, 1 / 60); evs.push(...st.ev); st.ev.length = 0; }
  assert.ok(evs.some(e => e.type === 'respawn'));
  assert.equal(Math.floor(st.d / NS.TL), 10, 'back at the checkpoint');
  roll(st, 0.35, s => NS.steer(s, 1));
  roll(st, 6, s => NS.steer(s, 0));
  assert.equal(st.crashes, 1, 'steered round it the second time');
  assert.ok(st.done);
  const fall = course([...flat(10), '...   ...', '...   ...', ...flat(20)]);
  evs = roll(fall, 6);
  assert.equal(evs.find(e => e.type === 'crash').why, 'fall');
});

test('a ramp carries the ball over a gap; rolling off the side of it does not', () => {
  const st = course([...flat(10), '..../....', '         ', '         ', ...flat(20)]);
  const evs = roll(st, 5);
  assert.ok(evs.some(e => e.type === 'launch' && e.how === 'ramp'));
  assert.ok(evs.some(e => e.type === 'land'));
  assert.equal(st.crashes, 0);
  const off = course([...flat(10), '..../....', '         ', '         ', ...flat(20)]);
  off.x = NS.colX(1);
  roll(off, 3);
  assert.equal(off.crashes, 1);
});

test('a yellow pad throws the ball over a red wall', () => {
  const st = course([...flat(10), '^^^^^^^^^', '.........', '#########', ...flat(20)]);
  const evs = roll(st, 5);
  assert.ok(evs.some(e => e.type === 'launch' && e.how === 'pad'));
  assert.equal(st.crashes, 0);
  const miss = course([...flat(10), '^^^^.^^^^', '.........', '#########', ...flat(20)]);
  roll(miss, 3);
  assert.equal(miss.crashes, 1, 'no pad, no jump');
});

test('rails on the first slopes keep the ball on a narrow path', () => {
  const st = course([...flat(6), ...Array(30).fill('...... ...'.slice(0, 9).replace(/./g, (c, i) => i >= 3 && i <= 5 ? '.' : ' ')), ...flat(10)]);
  st.b.rows.forEach(r => { r.rails = true; });
  roll(st, 5, s => NS.steer(s, 1));
  assert.equal(st.crashes, 0);
  const no = course([...flat(6), ...Array(30).fill('   ...   '), ...flat(10)]);
  roll(no, 5, s => NS.steer(s, 1));
  assert.ok(no.crashes > 0, 'without rails the ball rolls off');
});

test('moving blocks slide across the row and hit whatever is in their way', () => {
  const st = course(flat(60));
  st.b.movers.push({ row: 20, a: 0, b: 8, period: 2, phase: 0 });
  assert.equal(NS.moverCol(st.b.movers[0], 0), 0);
  assert.equal(Math.round(NS.moverCol(st.b.movers[0], 1)), 8);
  // time the ball to meet it
  st.b.movers[0].phase = 0.5 - ((20.5 * NS.TL - st.d) / st.vz) / 2;
  const evs = roll(st, 5);
  assert.ok(evs.some(e => e.type === 'crash' && e.why === 'mover') || st.crashes > 0);
});

test('gems and big gems, and three stars: the finish, at most one crash, all big gems', () => {
  const st = course(flat(60));
  st.b.gems.push({ row: 12, x: 0, y: 0.6, big: false }, { row: 16, x: 0, y: 0.6, big: true }, { row: 20, x: 3.2, y: 0.6, big: false });
  const evs = roll(st, 15);
  assert.equal(st.gems, 1);
  assert.equal(st.big, 1);
  const fin = evs.find(e => e.type === 'finish');
  assert.equal(fin.stars, 2);
  assert.equal(NS.stars({ crashes: 1, big: 3 }), 3);
  assert.equal(NS.stars({ crashes: 2, big: 3 }), 2);
  assert.equal(NS.stars({ crashes: 9, big: 0 }), 1);
});

test('the endless run builds on, changes zone every 400 m, and ends after three crashes', () => {
  const st = NS.create(NS.ENDLESS, 0.3, 3);
  st.god = true;
  for (let f = 0; f < 60 * 120 && st.d < 900; f++) { NS.step(st, 1 / 60); st.ev.length = 0; }
  assert.ok(st.d >= 900);
  assert.ok(st.b.rows.length * NS.TL > st.d + 200);
  assert.equal(NS.zoneAt(st), 2);
  st.god = false;
  let over = null;
  for (let k = 0; k < 3 && !over; k++) {
    const i = Math.floor(st.d / NS.TL) + 4;
    st.b.rows[i].blocks = [NS.colOf(st.x)];
    const evs = roll(st, 3);
    over = evs.find(e => e.type === 'over');
  }
  assert.ok(over);
  assert.equal(st.lives, 0);
  assert.ok(st.far >= 900, 'the score is the furthest point, not where the last crash sent the ball');
  assert.ok(st.far > st.d);
});

test('a planning player finishes every slope, at a low and a high difficulty', () => {
  for (const dial of [0.3, 0.5]) NS.SLOPES.forEach((def, i) => {
    let crashes = 0;
    for (let seed = 1; seed <= 4; seed++) {
      const st = NS.create(def, dial, seed);
      for (let f = 0; f < 60 * 240 && !st.done; f++) { bot(st); NS.step(st, 1 / 60); st.ev.length = 0; }
      assert.ok(st.done, `slope ${i + 1} dial ${dial} seed ${seed} stuck at ${st.d.toFixed(0)} m`);
      assert.ok(st.t < 100, `slope ${i + 1} takes ${st.t.toFixed(0)} s`);
      crashes += st.crashes;
    }
    assert.ok(crashes / 4 <= 1.5, `slope ${i + 1}: ${crashes / 4} crashes a run`);
  });
});

test('saves: junk is ignored, the old gems and best distance are kept, balls open with stars', () => {
  const blank = NS.loadSave(null);
  assert.equal(blank.v, 2);
  assert.equal(blank.stars.length, NS.COUNT);
  const old = NS.loadSave({ v: 1, best: 1834, gems: 420, owned: ['neon', 'lava'], runs: 7 });
  assert.equal(old.best, 1834);
  assert.equal(old.gems, 420);
  assert.equal(old.coach, true);
  assert.equal(NS.endlessOpen(old), true, 'a best distance opens the endless run');
  const junk = NS.loadSave({ v: 2, stars: [5, -1, 2], ball: 'prism', gems: -4 });
  assert.deepEqual(junk.stars.slice(0, 3), [0, 0, 2]);
  assert.equal(junk.ball, 'neon');
  assert.equal(junk.gems, 0);
  const s = NS.loadSave(null);
  assert.equal(NS.endlessOpen(s), false);
  let out = NS.record(s, 0, { stars: 3, big: 3, gems: 40 });
  assert.equal(out.opened, 1);
  out = NS.record(s, 1, { stars: 1, big: 0, gems: 10 });
  assert.equal(out.ball, 'sun');
  NS.record(s, 2, { stars: 2, big: 1, gems: 0 });
  assert.equal(NS.endlessOpen(s), true);
  assert.equal(s.gems, 50);
  assert.equal(NS.recordEndless(s, 640.9, 12).newBest, true);
  assert.equal(s.best, 640);
  const again = NS.loadSave(JSON.parse(JSON.stringify(Object.assign(s, { ball: 'sun' }))));
  assert.equal(again.ball, 'sun');
});

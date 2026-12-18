// Ball Storm's pure engine in Node: the 18 level pictures, serving, the paddle angle, bricks
// (jelly, tough, steel, TNT, gems), rings that copy a ball once, the storm, capsules, the
// bubble floor, stars, the endless storm (fading balls, rows that end the round), saves from
// both versions of the game, unlocks, and scripted players: a good one clears every level and
// a sloppy one clears level 1 at the easiest settings.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { test } from 'node:test';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const dir = path.join(repo, 'games/ball-storm');
const sources = ['levels.js', 'engine.js'].map(f => [f, readFileSync(path.join(dir, f), 'utf8')]);
const context = { Math, Float32Array, Uint8Array };
vm.createContext(context);
for (const [f, src] of sources) vm.runInContext(src, context, { filename: f });
const BS = context.BS;
const { F, T } = BS;
const DT = 1 / 60;
const EASY = { speed: 360, paddle: 215, drop: 0.08, bubbles: 4 };
const MID = { speed: 430, paddle: 190, drop: 0.06, bubbles: 2 };
const cell = (c, r) => r * F.COLS + c;
const centre = i => { const [x, y] = BS.cellRect(i); return { x: x + F.CW / 2, y: y + F.CH / 2 }; };

// An empty field with one ball in play, placed by hand. Four jellies in the top corner keep the
// level from being cleared (and the last-bricks homing off); unkeep() takes them away.
const KEEP = [16, 17, 18, 19];
function bare(extra = {}) {
  const w = BS.create(0, Object.assign({ seed: 3 }, MID, extra));
  w.kind.fill(0); w.hp.fill(0); w.left = 0; w.gates.length = 0;
  KEEP.forEach(i => brick(w, i));
  BS.step(w, DT, { launch: true });
  place(w, 0, 640, 400, 0, -1);
  w.ev.length = 0;
  return w;
}
function unkeep(w) { for (const i of KEEP) { w.kind[i] = 0; w.left--; } }
function place(w, i, x, y, dx, dy) { const l = Math.hypot(dx, dy); w.x[i] = x; w.y[i] = y; w.dx[i] = dx / l; w.dy[i] = dy / l; w.gate[i] = 0; }
function brick(w, i, kind = T.JELLY, hp = 1) { w.kind[i] = kind; w.hp[i] = hp; w.col[i] = 2; w.gem[i] = 0; if (kind !== T.STEEL) w.left++; return i; }
function run(w, frames, input = () => ({})) {
  const ev = [];
  for (let k = 0; k < frames && w.phase !== 'clear' && w.phase !== 'over'; k++) { BS.step(w, DT, input(w)); ev.push(...w.ev); }
  return ev;
}
const count = (ev, type) => ev.filter(e => e.type === type).length;

// Where the lowest falling ball will cross the paddle line (walls folded in).
function landing(w) {
  let best = -1, by = -1;
  for (let i = 0; i < w.n; i++) if (w.dy[i] > 0 && w.y[i] > by) { by = w.y[i]; best = i; }
  if (best < 0) return null;
  const sp = BS.speed(w), t = Math.max(0, (F.PY - w.y[best]) / (sp * w.dy[best]));
  let x = w.x[best] + w.dx[best] * sp * t;
  while (x < F.L || x > F.R) x = x < F.L ? 2 * F.L - x : 2 * F.R - x;
  return x;
}
// A player that reacts every few frames and misses by up to `err` px (seeded, so repeatable).
function player(err, every, seed) {
  const rnd = BS.rng(seed);
  let target = 640, k = 0;
  return w => {
    if (k++ % every === 0) { const x = landing(w); if (x != null) target = x + (rnd() - 0.5) * 2 * err; }
    return { target, launch: true, storm: w.storm >= w.stormNeed && w.n < 40 };
  };
}

test('the engine and the level file never touch the page, the clock or Math.random', () => {
  for (const [f, src] of sources) for (const word of ['Math.random', 'document.', 'window.', 'Kit.', 'Date.', 'performance.']) assert.equal(src.includes(word), false, `${f} uses ${word}`);
});

test('18 level pictures in 3 worlds: rows of one length that fit the field, known letters, rings that copy', () => {
  assert.equal(BS.WORLDS.length, 3);
  assert.equal(BS.LEVELS.length, 18);
  const names = new Set();
  BS.LEVELS.forEach((lv, i) => {
    names.add(lv.name);
    const wd = lv.rows[0].length;
    assert.ok(wd <= F.COLS && lv.rows.length <= 9, `level ${i + 1} fits`);
    for (const row of lv.rows) {
      assert.equal(row.length, wd, `level ${i + 1}: every row has the same length`);
      assert.match(row, /^[.roygcbvpwknROYGCBVPWKN#t*3+]+$/, `level ${i + 1}: ${row}`);
    }
    for (const g of lv.gates) {
      assert.ok(g[2] === 2 || g[2] === 3, 'a ring makes 2 or 3');
      assert.ok(g[0] - g[3] - F.GATE_R >= F.L && g[0] + g[3] + F.GATE_R <= F.R, `level ${i + 1}: a ring sways inside the walls`);
      assert.ok(g[1] > F.TOP + F.GATE_R && g[1] < F.PY - 60, `level ${i + 1}: a ring sits well above the paddle`);
    }
    assert.ok(lv.speed >= 0.75 && lv.speed <= 1.1);
    const info = BS.info(i);
    assert.ok(info.hits >= 25, `level ${i + 1} has a real picture: ${info.hits}`);
    assert.ok(info.par > 20 && info.storm >= 14);
    const w = BS.create(i, { seed: 1 });
    assert.ok(w.left > 0 && w.left <= info.hits);
  });
  assert.equal(names.size, 18, 'every level has its own name');
  assert.equal(BS.LEVELS[0].gates.length, 0, 'level 1 is plain: no rings yet');
  assert.ok(BS.LEVELS.slice(1).every(lv => lv.gates.length > 0), 'every other level has a ring');
  assert.ok(BS.LEVELS[0].speed < BS.LEVELS[17].speed, 'the balls speed up through the worlds');
});

test('serving: the ball rides the paddle, Space launches it, and it goes by itself after a few seconds', () => {
  let w = BS.create(0, Object.assign({ seed: 2 }, MID));
  assert.equal(w.phase, 'serve');
  run(w, 30, () => ({ dir: 1 }));
  assert.ok(w.px > 640 + 200, 'keys move the paddle');
  assert.equal(w.x[0], w.px, 'the ball rides along');
  assert.equal(w.y[0], F.PY - F.RAD);
  BS.step(w, DT, { launch: true });
  assert.equal(w.phase, 'play');
  assert.ok(w.dy[0] < -0.8, 'it flies up');
  assert.ok(w.ev.some(e => e.type === 'launch' && !e.auto));
  w = BS.create(0, Object.assign({ seed: 2 }, MID));
  const ev = run(w, Math.ceil(F.SERVE_T * 60) + 2);
  assert.equal(w.phase, 'play', 'an idle player still gets a ball');
  assert.ok(ev.some(e => e.type === 'launch' && e.auto));
});

test('the paddle: the mouse target is followed fast but not instantly, and the walls stop it', () => {
  const w = BS.create(0, Object.assign({ seed: 2 }, MID));
  BS.step(w, DT, { target: 1000 });
  assert.ok(w.px > 640 && w.px < 1000);
  run(w, 30, () => ({ target: 5000 }));
  assert.equal(w.px, F.R - BS.paddleW(w) / 2);
  run(w, 60, () => ({ dir: -1 }));
  assert.equal(w.px, F.L + BS.paddleW(w) / 2);
});

test('where the ball lands on the paddle sets its angle', () => {
  const angle = off => {
    const w = bare();
    place(w, 0, w.px + off, F.PY - 30, 0, 1);
    run(w, 10);
    return w.dx[0];
  };
  assert.ok(Math.abs(angle(0)) < 0.05, 'the middle sends it straight up');
  assert.ok(angle(70) > 0.5, 'the right end sends it right');
  assert.ok(angle(-70) < -0.5, 'the left end sends it left');
  const w = bare();
  place(w, 0, w.px, F.PY - 30, 0, 1);
  const ev = run(w, 10);
  assert.ok(w.dy[0] < 0 && count(ev, 'paddle') === 1);
});

test('bricks: jelly pops in one hit, tough in two, steel never, and a fast ball never skips one', () => {
  const w = bare();
  const a = brick(w, cell(10, 5)), b = brick(w, cell(4, 5), T.JELLY, 2), s = brick(w, cell(16, 5), T.STEEL);
  for (const [i, hits] of [[a, 1], [b, 2]]) {
    for (let k = 0; k < hits; k++) {
      const c = centre(i);
      place(w, 0, c.x, c.y + 90, 0, -1);
      run(w, 30);
    }
    assert.equal(w.kind[i], T.EMPTY, `brick ${i} popped after ${hits}`);
  }
  const c = centre(s);
  place(w, 0, c.x, c.y + 90, 0, -1);
  const ev = run(w, 30);
  assert.equal(w.kind[s], T.STEEL);
  assert.ok(count(ev, 'steel') >= 1);
  // a ball four times faster than the fastest level still stops at a one-row steel wall
  const fast = bare({ speed: 2000, bubbles: 999 });
  for (let col = 0; col < F.COLS; col++) brick(fast, cell(col, 6), T.STEEL);
  let top = 1e9;
  for (let k = 0; k < 40; k++) {
    place(fast, 0, 100 + k * 27, F.PY - 40, (k % 7) - 3, -6);
    for (let f = 0; f < 40; f++) { BS.step(fast, DT, {}); top = Math.min(top, fast.y[0]); }
  }
  assert.equal(fast.phase, 'play');
  assert.ok(top > F.GY + 7 * F.CH, 'no ball got past the wall: ' + top);
});

test('TNT pops the bricks around it, and a chain of TNT keeps going; the level clears when only steel is left', () => {
  const w = bare();
  unkeep(w);
  const t1 = brick(w, cell(8, 4), T.TNT), t2 = brick(w, cell(9, 4), T.TNT);
  const around = [cell(7, 3), cell(8, 3), cell(10, 5), cell(10, 3)].map(i => brick(w, i, T.JELLY, 2));
  brick(w, cell(12, 4), T.STEEL);
  const c = centre(t1);
  place(w, 0, c.x, c.y + 80, 0, -1);
  const ev = run(w, 40);
  assert.equal(count(ev, 'boom'), 2, 'both TNT went off');
  for (const i of [t1, t2, ...around]) assert.equal(w.kind[i], T.EMPTY);
  assert.equal(w.kind[cell(12, 4)], T.STEEL, 'steel stays');
  assert.equal(w.phase, 'clear');
  assert.ok(ev.some(e => e.type === 'pop' && e.chain >= 1), 'chained pops are marked');
});

test('a ring copies a ball once on its way through, never again on the way back', () => {
  const w = bare();
  w.gates.push({ id: 1, bit: 1, cx: 640, x: 640, y: 450, k: 3, range: 0, sp: 0, ph: 0 });
  place(w, 0, 640, 560, 0, -1);
  let ev = run(w, 30);
  assert.equal(w.n, 3, 'one ball became three');
  assert.equal(count(ev, 'gate'), 1);
  assert.ok(Array.from(w.gate.slice(0, 3)).every(b => b & 1), 'the copies remember the ring too');
  for (let i = 0; i < w.n; i++) place(w, i, 640 + (i - 1) * 4, 400, 0, 1), w.gate[i] = 1;
  ev = run(w, 15);
  assert.equal(count(ev, 'gate'), 0, 'falling back through it copies nothing');
  assert.equal(w.n, 3);
});

test('the storm: charged by pops and catches, it turns every ball into three and starts again', () => {
  const w = bare();
  w.stormNeed = 14;
  assert.equal(BS.storm(w), 0, 'not before it is charged');
  w.storm = w.stormNeed;
  place(w, 0, 640, 300, 0.3, -1);
  BS.step(w, DT, { storm: true });
  assert.equal(w.n, 3);
  assert.equal(w.storm, 0);
  assert.ok(w.ev.some(e => e.type === 'storm' && e.n === 3));
  w.storm = w.stormNeed;
  BS.step(w, DT, { storm: true });
  assert.equal(w.n, 9, 'every ball triples again');
  // catching the ball while there are only a few charges it
  const v = bare();
  v.storm = 0;
  place(v, 0, v.px, F.PY - 30, 0, 1);
  run(v, 10);
  assert.equal(v.storm, 2);
  // popping charges it, and says so once when full
  const p = bare();
  for (let c = 0; c < 20; c++) brick(p, cell(c, 2));
  p.storm = p.stormNeed - 1;
  const c = centre(cell(10, 2));
  place(p, 0, c.x, c.y + 60, 0, -1);
  const ev = run(p, 20);
  assert.equal(p.storm, p.stormNeed);
  assert.equal(count(ev, 'stormReady'), 1);
});

test('balls never pass the cap, however many storms and rings', () => {
  const w = bare();
  for (let k = 0; k < 8; k++) { w.storm = w.stormNeed; BS.storm(w); }
  assert.equal(w.n, F.CAP);
  assert.equal(w.maxBalls, F.CAP);
});

test('capsules drift to the paddle and do what they say', () => {
  const catchOne = (kind, setup) => {
    const w = bare();
      setup?.(w);
    place(w, 0, 640, 200, 0.2, -1);
    w.caps.push({ x: w.px + 120, y: 500, kind, t: 0 });
    const ev = run(w, 120);
    assert.ok(ev.some(e => e.type === 'catch' && e.kind === kind), kind + ' caught although it fell off to the side');
    return w;
  };
  assert.equal(catchOne('x3').n, 3);
  assert.equal(catchOne('plus').n, 9);
  assert.ok(catchOne('wide').wide > 10);
  assert.ok(BS.paddleW(catchOne('wide')) > 1.5 * MID.paddle);
  assert.ok(catchOne('fire').fire > 5);
  const slow = catchOne('slow');
  assert.ok(BS.speed(slow) < slow.base * 0.8);
  assert.equal(catchOne('bubble').bubbles, MID.bubbles + 1);
  assert.equal(catchOne('bubble', w => { w.bubbles = 6; }).bubbles, 6, 'six bubbles at most');
  // a missed capsule is just gone
  const w = bare();
  w.caps.push({ x: 100, y: 600, kind: 'x3', t: 0 });
  w.px = 1100;
  const ev = run(w, 60, () => ({ target: 1150 }));
  assert.equal(count(ev, 'missed'), 1);
  assert.equal(w.caps.length, 0);
  // gems always drop: x3, +8, or a surprise
  const g = bare({ drop: 0 });
  const gem = brick(g, cell(10, 5), T.GEM); g.gem[gem] = 1;
  const c = centre(gem);
  place(g, 0, c.x, c.y + 60, 0, -1);
  const ge = run(g, 20);
  assert.ok(ge.some(e => e.type === 'capsule' && e.kind === 'x3'));
});

test('fire balls go straight through bricks; the bubble floor throws the last ball back up', () => {
  const w = bare();
  for (let r = 2; r < 6; r++) brick(w, cell(10, r));
  w.fire = 5;
  const c = centre(cell(10, 5));
  place(w, 0, c.x, c.y + 60, 0, -1);
  run(w, 40);
  for (let r = 2; r < 6; r++) assert.equal(w.kind[cell(10, r)], T.EMPTY, 'a fire ball does not bounce');
  const b = bare({ bubbles: 1 });
  place(b, 0, 200, F.FLOOR - 20, 0, 1);
  b.px = 1100;
  let ev = run(b, 30, () => ({ target: 1100 }));
  assert.equal(count(ev, 'bubble'), 1);
  assert.equal(b.bubbles, 0);
  assert.ok(b.dy[0] < 0, 'bounced up');
  assert.equal(b.phase, 'play');
  place(b, 0, 200, F.FLOOR - 20, 0, 1);
  ev = run(b, 60, () => ({ target: 1100 }));
  assert.equal(b.phase, 'over', 'no bubbles left: the ball is gone and the try is over');
  assert.equal(count(ev, 'over'), 1);
  // with two balls in play the floor does not save the first one to fall
  const two = bare({ bubbles: 3 });
  two.n = 2;
  place(two, 0, 200, F.FLOOR - 20, 0, 1);
  place(two, 1, 640, 300, 0.3, -1);
  two.px = 1100;
  ev = run(two, 30, () => ({ target: 1100 }));
  assert.equal(count(ev, 'lost'), 1);
  assert.equal(two.bubbles, 3);
});

test('stars: one for the picture, one for beating the time, one for using at most one bubble', () => {
  const clearAt = (t, used) => {
    const w = bare({ bubbles: 3 });
    unkeep(w);
    const i = brick(w, cell(10, 5));
    w.t = t; w.bubbles = 3 - used;
    const c = centre(i);
    place(w, 0, c.x, c.y + 60, 0, -1);
    run(w, 20);
    assert.equal(w.phase, 'clear');
    return w.stars;
  };
  const par = BS.create(0, { seed: 1 }).par;
  assert.equal(clearAt(1, 0), 3);
  assert.equal(clearAt(1, 1), 3);
  assert.equal(clearAt(1, 2), 2);
  assert.equal(clearAt(par + 5, 0), 2);
  assert.equal(clearAt(par + 5, 3), 1);
});

test('a good player clears every level, and most with three stars', () => {
  let three = 0;
  for (let i = 0; i < BS.LEVELS.length; i++) {
    const w = BS.create(i, Object.assign({ seed: 7 + i }, MID));
    run(w, 60 * 240, player(25, 3, 11 + i));
    assert.equal(w.phase, 'clear', `level ${i + 1} (${BS.LEVELS[i].name}) cleared, ${w.left} left at ${w.t.toFixed(0)} s`);
    assert.ok(w.t < 150, `level ${i + 1} took ${w.t.toFixed(0)} s`);
    if (w.stars === 3) three++;
  }
  assert.ok(three >= 10, 'three stars on ' + three);
});

test('a sloppy player clears level 1 at the easiest settings, in well under a minute', () => {
  for (const seed of [1, 2, 3]) {
    const w = BS.create(0, Object.assign({ seed }, EASY));
    run(w, 60 * 120, player(110, 20, seed));
    assert.equal(w.phase, 'clear', 'seed ' + seed);
    assert.ok(w.t < 60, `seed ${seed}: ${w.t.toFixed(0)} s`);
  }
});

test('the endless storm: rows slide in faster and faster, extra balls fade, and a full bottom row ends it', () => {
  const w = BS.create(-1, Object.assign({ seed: 4 }, MID));
  assert.equal(w.endless, true);
  assert.ok(w.left > 40, 'it starts with a few rows');
  // fading: copies last a few seconds; the last ball never fades
  BS.step(w, DT, { launch: true });
  w.storm = w.stormNeed;
  const need = w.stormNeed;
  BS.storm(w);
  assert.equal(w.n, 3);
  assert.equal(w.stormNeed, need + 4, 'each storm takes longer to charge');
  for (let i = 0; i < w.n; i++) place(w, i, 300 + i * 300, 600, 0.1, -1);
  w.life.fill(0.05, 0, 3);
  const ev = run(w, 10, () => ({ target: 640 }));
  assert.equal(count(ev, 'fizz'), 2);
  assert.equal(w.n, 1, 'one ball stays');
  // never more than the endless cap
  for (let k = 0; k < 6; k++) { w.storm = w.stormNeed; BS.storm(w); }
  assert.equal(w.n, F.ENDLESS_CAP);
  // an idle player: the rows come down and end the round within a few minutes
  const idle = BS.create(-1, Object.assign({ seed: 5 }, MID, { bubbles: 0 }));
  idle.bubbles = 99;   // the ball never falls out: only the wall can end it
  let rows = 0, gaps = [], last = 0;
  for (let k = 0; k < 60 * 300 && idle.phase !== 'over'; k++) {
    BS.step(idle, DT, { target: 640 });
    if (idle.ev.some(e => e.type === 'row')) { rows++; gaps.push(idle.t - last); last = idle.t; }
  }
  assert.equal(idle.phase, 'over');
  assert.ok(rows >= 3 && idle.t < 200, `${rows} rows, ${idle.t.toFixed(0)} s`);
  assert.ok(gaps[gaps.length - 1] < gaps[0], 'rows come faster');
  // a good player lasts a while, but not forever
  const good = BS.create(-1, Object.assign({ seed: 6 }, MID));
  run(good, 60 * 400, player(25, 3, 6));
  assert.equal(good.phase, 'over');
  assert.ok(good.t > 40 && good.t < 360, good.t.toFixed(0) + ' s');
  assert.ok(good.popped > 100);
});

test('saves: a new one, a broken one, and a save from the first game keep every star in the right picture', () => {
  const fresh = BS.newSave();
  assert.deepEqual({ ...fresh, stars: [...fresh.stars], best: [...fresh.best] }, { v: 2, stars: Array(18).fill(0), best: Array(18).fill(0), endless: 0, ball: 0, paddle: 0, coach: true, storm: 1 });
  for (const junk of [null, 7, 'x', [], { stars: 'no', best: {}, endless: -5, storm: 1e9, ball: 99, paddle: -1 }]) {
    const s = BS.loadSave(junk);
    assert.equal(s.stars.length, 18);
    assert.equal(BS.total(s), 0);
    assert.equal(s.endless, 0);
    assert.equal(s.ball, 0);
    assert.equal(s.paddle, 0);
    assert.ok(s.storm >= 1 && s.storm <= F.CAP);
  }
  // the first game: 15 levels in worlds of 5
  const old = { v: 1, stars: Array.from({ length: 15 }, (_, j) => 1 + (j % 3)), best: Array.from({ length: 15 }, (_, j) => 100 * (j + 1)), endless: 77, ball: 1, paddle: 1, coach: true, storm: 40, seen: 3 };
  const s = BS.loadSave(old);
  assert.equal(BS.total(s), old.stars.reduce((a, b) => a + b, 0), 'every star kept');
  for (let j = 0; j < 15; j++) {
    const to = Math.floor(j / 5) * 6 + (j % 5);
    assert.equal(s.stars[to], old.stars[j]);
    assert.equal(s.best[to], old.best[j]);
  }
  assert.deepEqual([s.stars[5], s.stars[11], s.stars[17]], [0, 0, 0], 'the new sixth picture of each world waits');
  assert.equal(s.endless, 77);
  assert.equal(s.storm, 40);
  assert.equal(s.coach, false, 'a player with stars skips the first-try tips');
  for (let i = 0; i < 18; i++) assert.equal(BS.isOpen(s, i), true, `level ${i + 1} is open for an old player`);
  assert.equal(BS.next(s), 5, 'the next level is the new one');
  // a v2 save round-trips
  const again = BS.loadSave(JSON.parse(JSON.stringify(s)));
  assert.deepEqual([...again.stars], [...s.stars]);
  assert.equal(again.coach, false);
});

test('unlocks: levels one after another, the endless storm at 8 stars, skins by stars', () => {
  const s = BS.newSave();
  assert.equal(BS.isOpen(s, 0), true);
  assert.equal(BS.isOpen(s, 1), false);
  assert.equal(BS.endlessOpen(s), false);
  assert.equal(BS.owns(s, 'ball', 1), false);
  const win = (i, stars, score = 500, maxBalls = 12) => {
    const w = BS.create(i, { seed: 1 });
    w.phase = 'clear'; w.stars = stars; w.score = score; w.maxBalls = maxBalls;
    return BS.record(s, w);
  };
  let r = win(0, 2);
  assert.deepEqual([r.stars, r.newStars, r.best, r.opened], [2, 2, true, 1]);
  assert.equal(BS.isOpen(s, 1), true);
  r = win(0, 1, 300);
  assert.deepEqual([r.newStars, r.best], [0, false], 'a worse try keeps the stars and the best');
  assert.equal(s.stars[0], 2);
  win(1, 3); r = win(2, 3, 500, 80);
  assert.equal(BS.total(s), 8);
  assert.deepEqual([...r.unlocks], ['ذهبية'], 'the golden ball opens at 6 stars');
  assert.equal(BS.owns(s, 'ball', 1), true);
  assert.equal(BS.endlessOpen(s), true);
  assert.equal(s.storm, 80, 'the biggest storm is kept');
  // a lost try changes no stars; an endless round keeps its best
  const lost = BS.create(3, { seed: 1 }); lost.phase = 'over';
  assert.equal(BS.record(s, lost).stars, 0);
  assert.equal(s.stars[3], 0);
  const e = BS.create(-1, { seed: 1 }); e.phase = 'over'; e.popped = 321;
  assert.equal(BS.record(s, e).best, true);
  assert.equal(s.endless, 321);
  e.popped = 100;
  assert.equal(BS.record(s, e).best, false);
});

test('the same seed and the same input give the same try', () => {
  const a = BS.create(4, Object.assign({ seed: 9 }, MID)), b = BS.create(4, Object.assign({ seed: 9 }, MID));
  run(a, 1200, player(40, 4, 2)); run(b, 1200, player(40, 4, 2));
  assert.deepEqual([a.t, a.n, a.left, a.score, a.px], [b.t, b.n, b.left, b.score, b.px]);
});

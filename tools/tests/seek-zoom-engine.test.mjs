// ابحث وكبّر's pure rules in Node: four places of four rounds whose things to find always sit
// in the picture, apart and never covered, with no exact copy in the crowd; the first rounds
// are big and calm, later ones busier, smaller and moving; clicks find, miss or hit a
// look-alike; the lens rim warms up near a thing; a hint circle always holds one; stars;
// the sticker album and saves.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { test } from 'node:test';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const context = {};
vm.createContext(context);
vm.runInContext(readFileSync(path.join(repo, 'games/seek-zoom/engine.js'), 'utf8'), context, { filename: 'engine.js' });
const SZ = context.SZ;
const plain = v => JSON.parse(JSON.stringify(v));
const ARABIC = /^[\u0600-\u06ff ]+$/;
const LEVELS = [0, 0.5, 1];
const SEEDS = [1, 2, 3, 77, 4242, 99991];
function* rounds() {
  for (let p = 0; p < SZ.SCENES.length; p++) for (let r = 0; r < SZ.ROUNDS; r++) for (const lv of LEVELS) for (const seed of SEEDS) yield [p, r, lv, seed, SZ.create(p, r, lv, seed)];
}
const events = w => { const e = w.ev.slice(); w.ev.length = 0; return e; };
const at = (w, i) => SZ.pos(w.targets[i], w.t);

test('four places with Arabic names, four rounds each, and 27 different things for the album', () => {
  assert.equal(SZ.SCENES.length, 4);
  assert.equal(SZ.ROUNDS, 4);
  assert.equal(SZ.COUNT, 16);
  for (const s of SZ.SCENES) {
    assert.match(s.name, ARABIC);
    assert.equal(new Set(s.kinds).size, s.kinds.length, s.id + ': no kind twice');
    assert.ok(s.kinds.length >= 6);
    for (const k of s.kinds) assert.ok(SZ.KINDS.includes(k));
  }
  assert.equal(SZ.KINDS.length, 27);
  assert.equal(new Set(SZ.KINDS).size, 27);
  assert.equal(SZ.COLORS.length, SZ.COLOR_NAMES.length);
  for (const n of SZ.COLOR_NAMES) assert.match(n, ARABIC);
});

test('every round, at every difficulty: the things to find sit inside the picture, apart, uncovered and unique', () => {
  let n = 0;
  for (const [p, r, lv, seed, w] of rounds()) {
    const where = `${p}-${r} level ${lv} seed ${seed}`;
    assert.equal(w.targets.length, r === 0 ? 4 : 5, where);
    assert.equal(new Set(w.targets.map(t => t.kind)).size, w.targets.length, where + ': each thing to find is a different kind');
    for (const t of w.targets) {
      assert.ok(SZ.SCENES[p].kinds.includes(t.kind), where);
      const ax = t.move ? t.move.ax : 0, ay = t.move ? t.move.ay : 0;
      assert.ok(t.x - ax - t.r >= 0 && t.x + ax + t.r <= SZ.W, where + ': inside left and right');
      assert.ok(t.y - ay - t.r >= SZ.TOP && t.y + ay + t.r <= SZ.H - SZ.TRAY, where + ': below the bar and above the tray');
      for (const d of w.decoys) {
        assert.ok(!(d.kind === t.kind && d.color === t.color), where + ': no exact copy in the crowd');
        if (!t.move) assert.ok(Math.hypot(d.x - t.x, d.y - t.y) >= (d.r + t.r) * 0.85, where + ': nothing covers a thing to find');
      }
    }
    for (let i = 0; i < w.targets.length; i++) for (let j = i + 1; j < w.targets.length; j++) {
      const a = w.targets[i], b = w.targets[j];
      if (!a.move && !b.move) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > a.r + b.r + 10, where + ': things to find stay apart');
    }
    for (const d of w.decoys) assert.ok(d.x >= 0 && d.x <= SZ.W && d.y >= SZ.TOP && d.y <= SZ.H - SZ.TRAY, where + ': crowd in the picture');
    const alike = w.decoys.filter(d => w.targets.some(t => t.kind === d.kind)).length;
    if (r === 0) assert.equal(alike, 0, where + ': the first round has no look-alikes');
    if (r === 1) assert.ok(alike >= 1 && alike <= 4, where + ': round 2 has a few look-alikes, placed on purpose');
    const movers = w.targets.filter(t => t.move).length;
    if (r < 2) assert.equal(movers, 0, where + ': nothing moves in the first two rounds');
    else assert.ok(movers <= (r === 3 ? 2 : 1), where);
    n++;
  }
  assert.equal(n, 16 * LEVELS.length * SEEDS.length);
});

test('later rounds are busier and smaller, the difficulty dial adds to that, and a seed always gives the same round', () => {
  const avg = (r, lv, f) => SEEDS.reduce((a, s) => a + f(SZ.create(0, r, lv, s)), 0) / SEEDS.length;
  for (let r = 1; r < 4; r++) {
    assert.ok(avg(r, 0.5, w => w.decoys.length) > avg(r - 1, 0.5, w => w.decoys.length), 'busier at round ' + (r + 1));
    assert.ok(SZ.spec(0, r, 0.5).size < SZ.spec(0, r - 1, 0.5).size, 'smaller at round ' + (r + 1));
  }
  assert.ok(SZ.spec(0, 2, 1).size < SZ.spec(0, 2, 0).size);
  assert.ok(SZ.spec(0, 2, 1).decoys > SZ.spec(0, 2, 0).decoys);
  assert.ok(SZ.spec(0, 0, 0).size >= 25, 'the first round is big');
  assert.deepEqual(plain(SZ.create(2, 3, 0.4, 555)), plain(SZ.create(2, 3, 0.4, 555)));
  assert.notDeepEqual(plain(SZ.create(2, 3, 0.4, 555).targets), plain(SZ.create(2, 3, 0.4, 556).targets));
});

test('clicks: right on a thing finds it once, a look-alike says so, anything else misses; all found ends the round', () => {
  const w = SZ.create(0, 1, 0.5, 9);
  const twin = w.decoys.find(d => w.targets.some(t => t.kind === d.kind));
  assert.ok(twin);
  assert.equal(SZ.click(w, twin.x, twin.y).type, 'twin');
  assert.equal(SZ.click(w, 3, SZ.H - 3).type, 'wrong');
  let p = at(w, 0);
  assert.equal(SZ.click(w, p.x + w.targets[0].r * 0.8, p.y).type, 'found', 'a click near the edge still counts');
  assert.equal(SZ.click(w, p.x, p.y).type, 'wrong', 'a found thing is gone');
  assert.deepEqual([w.found, w.wrong, w.clicks], [1, 3, 4]);
  for (let i = 1; i < w.targets.length; i++) { p = at(w, i); SZ.click(w, p.x, p.y); }
  assert.equal(w.done, true);
  const done = events(w).find(e => e.type === 'done');
  assert.ok(done);
  assert.equal(done.stars, SZ.stars(w));
  assert.equal(SZ.click(w, p.x, p.y).type, 'none', 'nothing after the end');
  assert.equal(w.clicks, 4 + w.targets.length - 1);
});

test('moving things move, and are found where they are now', () => {
  const w = SZ.create(1, 3, 0.8, 31);
  const i = w.targets.findIndex(t => t.move);
  assert.ok(i >= 0, 'round 4 has something moving');
  const a = at(w, i);
  for (let k = 0; k < 90; k++) SZ.step(w, 1 / 60);
  const b = at(w, i);
  assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > 10, 'it moved');
  if (Math.hypot(a.x - b.x, a.y - b.y) > w.targets[i].r + 8) assert.notEqual(SZ.click(w, a.x, a.y).type, 'found');
  assert.equal(SZ.click(w, b.x, b.y).type, 'found');
  const t = w.t;
  w.done = true; SZ.step(w, 1); assert.equal(w.t, t, 'time stops at the end');
});

test('the rim is hot on top of a thing still to find and cold far away; found things no longer warm it', () => {
  const w = SZ.create(0, 0, 0.3, 5);
  const p = at(w, 0);
  assert.equal(SZ.heat(w, p.x, p.y), 1);
  const far = { x: p.x < 640 ? 1270 : 10, y: p.y < 350 ? 600 : 80 };
  assert.ok(SZ.heat(w, far.x, far.y) < SZ.heat(w, p.x + 120, p.y));
  for (let i = 0; i < w.targets.length; i++) { const q = at(w, i); SZ.click(w, q.x, q.y); }
  assert.equal(SZ.heat(w, p.x, p.y), 0);
});

test('a hint circle always holds a whole thing still to find, near the lens; hints are counted', () => {
  for (const [p, r, lv, seed, w] of rounds()) {
    if (seed > 4) continue;
    const h = SZ.hint(w, 640, 340);
    const t = w.targets[h.index], q = at(w, h.index);
    assert.equal(t.got, false);
    assert.ok(Math.hypot(q.x - h.x, q.y - h.y) + t.r <= h.r + 0.01, `${p}-${r}: inside the circle`);
    assert.ok(h.r <= 160, 'not the whole picture');
    const d = Math.hypot(q.x - 640, q.y - 340);
    for (const o of w.targets) assert.ok(o.got || Math.hypot(SZ.pos(o, w.t).x - 640, SZ.pos(o, w.t).y - 340) >= d - 0.01, 'the nearest one');
    assert.equal(w.hints, 1);
  }
  const w = SZ.create(0, 0, 0, 1);
  for (let i = 0; i < 4; i++) { const q = at(w, i); SZ.click(w, q.x, q.y); }
  assert.equal(SZ.hint(w, 0, 0), null);
});

test('stars: few wrong clicks and hints give three', () => {
  const w = { wrong: 0, hints: 0 };
  const s = (wrong, hints) => SZ.stars(Object.assign(w, { wrong, hints }));
  assert.equal(s(0, 0), 3); assert.equal(s(2, 1), 3);
  assert.equal(s(3, 0), 2); assert.equal(s(0, 2), 2); assert.equal(s(5, 3), 2);
  assert.equal(s(6, 0), 1); assert.equal(s(0, 4), 1);
});

test('saves: anything odd loads as a clean save; rounds open one by one; best times and new stickers come back', () => {
  for (const raw of [null, 'x', 7, [], { stars: 'no' }, { stars: [9, -1, 2.5, 'a'], best: [-3, 1e9, 12.34], stickers: ['cat', 'cat', 'zzz', 5, 'rocket'], coach: 'yes' }]) {
    const s = SZ.loadSave(raw);
    assert.equal(s.v, 2);
    assert.equal(s.stars.length, 16);
    for (const st of s.stars) assert.ok(Number.isInteger(st) && st >= 0 && st <= 3);
    for (const b of s.best) assert.ok(b >= 0 && b < 3600);
    for (const k of s.stickers) assert.ok(SZ.KINDS.includes(k));
    assert.equal(new Set(s.stickers).size, s.stickers.length);
    assert.equal(s.coach, false);
  }
  const s = SZ.loadSave({ stars: [0, 0, 2.5], best: [0, 0, 12.34], stickers: ['cat', 'zzz', 'rocket'], coach: true });
  assert.deepEqual(plain(s.stars.slice(0, 3)), [0, 0, 2]);
  assert.equal(s.best[2], 12.3);
  assert.deepEqual(plain(s.stickers), ['cat', 'rocket']);
  assert.equal(s.coach, true);

  const save = SZ.loadSave(null);
  assert.equal(SZ.unlocked(save), 0);
  let out = SZ.record(save, 0, { stars: 2, time: 30 }, ['cat', 'ball', 'nope']);
  assert.deepEqual(plain(out), { newStars: 2, newBest: false, opened: 1, stickers: ['cat', 'ball'] });
  out = SZ.record(save, 0, { stars: 1, time: 20 }, ['cat']);
  assert.deepEqual(plain(out), { newStars: 0, newBest: true, opened: -1, stickers: [] });
  assert.deepEqual([save.stars[0], save.best[0]], [2, 20]);
  for (let i = 1; i < 16; i++) SZ.record(save, i, { stars: 3, time: 10 }, []);
  assert.equal(SZ.unlocked(save), 15);
  assert.equal(SZ.totalStars(save), 2 + 45);
  assert.deepEqual(plain(SZ.loadSave(plain(save))), plain(save), 'a save survives a round trip');
});

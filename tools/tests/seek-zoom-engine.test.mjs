// ابحث وكبّر's pure rules in Node: four places of five rounds whose things to find always sit
// in the picture, apart and never covered, with no exact copy in the crowd; the first rounds
// are big and calm, later ones busier, smaller and moving; the things are asked for one at a
// time; quick finds score more and build a run that lights the super lens; misses; the lens
// rim warms up near the wanted thing; help rings always hold it; stars; the quick hunt; the
// sticker album and saves (the first rebuild's saves still load).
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

test('four places with Arabic names, five rounds each, and 27 different things for the album', () => {
  assert.equal(SZ.SCENES.length, 4);
  assert.equal(SZ.ROUNDS, 5);
  assert.equal(SZ.COUNT, 20);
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
    assert.equal(w.targets.length, r === 0 ? 5 : 6, where);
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
    else assert.ok(alike >= 1, where + ': later rounds have look-alikes');
    const movers = w.targets.filter(t => t.move).length;
    if (r < 2) assert.equal(movers, 0, where + ': nothing moves in the first two rounds');
    else assert.ok(movers >= 1 && movers <= SZ.spec(p, r, lv).movers, where);
    n++;
  }
  assert.equal(n, 20 * LEVELS.length * SEEDS.length);
});

test('later rounds are busier and smaller, the difficulty dial adds to that, and a seed always gives the same round', () => {
  const avg = (r, lv, f) => SEEDS.reduce((a, s) => a + f(SZ.create(0, r, lv, s)), 0) / SEEDS.length;
  for (let r = 1; r < SZ.ROUNDS; r++) {
    assert.ok(avg(r, 0.5, w => w.decoys.length) > avg(r - 1, 0.5, w => w.decoys.length), 'busier at round ' + (r + 1));
    assert.ok(SZ.spec(0, r, 0.5).size < SZ.spec(0, r - 1, 0.5).size, 'smaller at round ' + (r + 1));
  }
  assert.ok(SZ.spec(0, 2, 1).size < SZ.spec(0, 2, 0).size);
  assert.ok(SZ.spec(0, 2, 1).decoys > SZ.spec(0, 2, 0).decoys);
  assert.ok(SZ.spec(0, 0, 0).size >= 25, 'the first round is big');
  assert.deepEqual(plain(SZ.create(2, 3, 0.4, 555)), plain(SZ.create(2, 3, 0.4, 555)));
  assert.notDeepEqual(plain(SZ.create(2, 3, 0.4, 555).targets), plain(SZ.create(2, 3, 0.4, 556).targets));
});

test('one thing at a time: a quick find scores 100, a slow one less, a run multiplies; a miss breaks the run and costs a second', () => {
  const w = SZ.create(0, 1, 0.5, 9);
  assert.equal(SZ.wanted(w), w.targets[0]);
  SZ.step(w, 1);
  let r = SZ.click(w, at(w, 0).x, at(w, 0).y);
  assert.deepEqual([r.type, r.wanted, r.base, r.pts, r.combo, r.quick], ['found', true, 100, 100, 1, true]);
  assert.equal(SZ.wanted(w), w.targets[1], 'the next thing is asked for');
  assert.equal(w.wt, 0);
  SZ.step(w, 2);
  r = SZ.click(w, at(w, 1).x, at(w, 1).y);
  assert.deepEqual([r.base, r.combo, r.pts], [100, 2, 150], 'a run of two: ×1.5');
  SZ.step(w, 9);
  assert.equal(w.combo, 0, 'too slow: the run is over');
  r = SZ.click(w, at(w, 2).x, at(w, 2).y);
  assert.ok(r.base < 100 && r.base >= 30, 'a slow find scores less: ' + r.base);
  assert.equal(r.combo, 1);
  events(w);
  const empty = (() => {
    for (let y = 100; y < 600; y += 7) for (let x = 20; x < 1260; x += 7)
      if ([...w.decoys, ...w.targets].every(o => Math.hypot(o.x - x, o.y - y) > o.r + 30)) return { x, y };
  })();
  const wt = w.wt;
  r = SZ.click(w, empty.x, empty.y);
  assert.equal(r.type, 'wrong');
  assert.deepEqual([w.wrong, w.combo, w.wt], [1, 0, wt + 1]);
  const want = SZ.wanted(w), twin = w.decoys.find(d => d.kind === want.kind);
  if (twin) assert.equal(SZ.click(w, twin.x, twin.y).type, 'twin', 'a look-alike of the wanted thing says so');
  // something further down the list counts too, and the wanted thing stays wanted
  const later = w.targets.length - 1;
  r = SZ.click(w, at(w, later).x, at(w, later).y);
  assert.deepEqual([r.type, r.wanted, r.base], ['found', false, 60]);
  assert.equal(SZ.wanted(w), want);
  assert.equal(SZ.click(w, at(w, later).x, at(w, later).y).type, 'wrong', 'a found thing cannot be found again');
  while (!w.done) SZ.click(w, at(w, w.cur).x, at(w, w.cur).y);
  const ev = events(w), done = ev.find(e => e.type === 'done');
  assert.ok(done);
  assert.deepEqual([done.score, done.found], [w.score, w.targets.length]);
  assert.equal(SZ.click(w, 600, 300).type, 'none', 'nothing after the end');
});

test('three quick finds in a row light the super lens for a few seconds', () => {
  const w = SZ.create(1, 2, 0.3, 4);
  for (let i = 0; i < 3; i++) { SZ.step(w, 0.5); SZ.click(w, at(w, w.cur).x, at(w, w.cur).y); }
  const ev = events(w);
  assert.ok(ev.some(e => e.type === 'super'));
  assert.equal(w.superT, SZ.SUPER_T);
  assert.equal(w.score, 100 + 150 + 200);
  for (let i = 0; i < 60 * SZ.SUPER_T + 2; i++) SZ.step(w, 1 / 60);
  assert.equal(w.superT, 0);
  assert.ok(events(w).some(e => e.type === 'superEnd'));
});

test('nobody stays lost: a big ring after a few seconds, a small one later, both round the wanted thing; the hint button asks at once', () => {
  for (const [p, r, lv, seed, w] of rounds()) {
    if (seed > 3) continue;
    assert.equal(SZ.ring(w), null);
    for (let i = 0; i < SZ.HELP[0] * 60 + 2; i++) SZ.step(w, 1 / 60);
    let g = SZ.ring(w), t = at(w, w.cur), T = w.targets[w.cur];
    assert.equal(g.level, 1);
    assert.ok(Math.hypot(t.x - g.x, t.y - g.y) + T.r <= g.r + 0.5, `${p}-${r}: the big ring holds it`);
    for (let i = 0; i < (SZ.HELP[1] - SZ.HELP[0]) * 60; i++) SZ.step(w, 1 / 60);
    g = SZ.ring(w); t = at(w, w.cur);
    assert.equal(g.level, 2);
    assert.ok(g.r < 120);
    assert.ok(Math.hypot(t.x - g.x, t.y - g.y) + T.r <= g.r + 0.5, `${p}-${r}: the small ring holds it`);
    assert.deepEqual(Array.from(events(w), e => e.type).filter(x => x === 'help').length, 2);
  }
  const w = SZ.create(0, 0, 0.3, 3);
  const g = SZ.hint(w);
  assert.equal(g.level, 2);
  assert.deepEqual([w.hints, w.help], [1, 2]);
  assert.equal(SZ.hint(w), null, 'no second hint for the same thing');
  const r = SZ.click(w, at(w, 0).x, at(w, 0).y);
  assert.equal(r.base, 30, 'a find with a hint scores the least');
  assert.deepEqual([w.help, SZ.ring(w)], [0, null], 'the next thing starts without help');
});

test('moving things move, and are found where they are now', () => {
  const w = SZ.create(1, 4, 0.5, 21);
  const i = w.targets.findIndex(t => t.move);
  assert.ok(i >= 0);
  const p0 = at(w, i);
  SZ.step(w, 1.3);
  const p1 = at(w, i);
  assert.ok(Math.hypot(p1.x - p0.x, p1.y - p0.y) > 5);
  assert.equal(SZ.click(w, p0.x + (p0.x - p1.x) * 4, p0.y + (p0.y - p1.y) * 4).type === 'found' && w.targets[i].got, false);
  w.targets.forEach(t => { if (!t.move) t.got = true; });
  w.cur = i;
  const r = SZ.click(w, p1.x, p1.y);
  assert.equal(r.type, 'found');
  assert.equal(r.index, i);
});

test('the rim is hot over the wanted thing and cold far away; the other things do not warm it', () => {
  const w = SZ.create(0, 1, 0.3, 5);
  const t0 = at(w, 0), t1 = at(w, 1);
  assert.equal(SZ.heat(w, t0.x, t0.y), 1);
  const far = { x: t0.x < 640 ? 1250 : 30, y: t0.y < 340 ? 590 : 90 };
  assert.ok(SZ.heat(w, far.x, far.y) < 0.2);
  assert.ok(SZ.heat(w, t1.x, t1.y) < SZ.heat(w, t0.x, t0.y));
  SZ.click(w, t0.x, t0.y);
  assert.equal(SZ.heat(w, t1.x, t1.y), 1, 'the next thing warms it now');
});

test('stars come from how quickly the things were found', () => {
  const play = wait => {
    const w = SZ.create(2, 1, 0.3, 8);
    while (!w.done) { SZ.step(w, wait); SZ.click(w, at(w, w.cur).x, at(w, w.cur).y); }
    return w;
  };
  assert.equal(SZ.stars(play(2)), 3);
  assert.equal(SZ.stars(play(7)), 2);
  assert.equal(SZ.stars(play(12)), 1);
  assert.equal(play(2).ev.at(-1).stars, 3);
});

test('the quick hunt: pages of three through the open places, each find adds time, and it ends when the clock runs out', () => {
  const w = SZ.createHunt(2, 0.3, 17);
  assert.deepEqual([w.hunt, w.left, w.targets.length, w.place], [true, SZ.HUNT.start, SZ.HUNT.per, 0]);
  const places = [w.place];
  for (let k = 0; k < 9; k++) {
    const left = w.left;
    SZ.click(w, at(w, w.cur).x, at(w, w.cur).y);
    assert.equal(w.left, Math.min(SZ.HUNT.max, left + SZ.HUNT.perFind));
    if (w.page === places.length) places.push(w.place);
  }
  assert.equal(w.page, 3);
  assert.deepEqual(places, [0, 1, 0, 1], 'it moves through the open places');
  assert.equal(events(w).filter(e => e.type === 'page').length, 3);
  assert.equal(w.found, 9);
  for (let i = 0; i < 60 * 80 && !w.done; i++) SZ.step(w, 1 / 60);
  assert.equal(w.done, true);
  assert.equal(w.left, 0);
  const done = events(w).find(e => e.type === 'done');
  assert.deepEqual([done.hunt, done.found, done.score, done.stars], [true, 9, w.score, 0]);
  w.left = SZ.HUNT.max; w.done = false;
  SZ.click(w, at(w, w.cur).x, at(w, w.cur).y);
  assert.equal(w.left, SZ.HUNT.max, 'the clock holds at most ' + SZ.HUNT.max + ' seconds');
});

test('saves: anything odd loads as a clean save; the first rebuild\'s rounds keep their stars; rounds open one by one; best scores, the hunt and stickers come back', () => {
  for (const raw of [null, 7, 'x', [], { stars: 'no' }, { stars: [9, -1, 2.5, 'x'], best: [-3, 1e9], score: [-1], hunt: -4, coach: 'yes', stickers: ['nope', 3] }]) {
    const s = SZ.loadSave(raw);
    assert.equal(s.v, 3);
    assert.equal(s.stars.length, 20);
    for (const st of s.stars) assert.ok(Number.isInteger(st) && st >= 0 && st <= 3);
    for (const b of s.best) assert.ok(b >= 0 && b < 3600);
    assert.deepEqual([s.coach, plain(s.stickers), s.hunt], [false, [], 0]);
  }
  const v2 = SZ.loadSave({ v: 2, stars: [3, 2, 1, 1, 2, 0, 0, 0, 0, 0, 0, 0, 3], best: [20.04], coach: true, stickers: ['cat', 'cat', 'fish'] });
  assert.deepEqual(plain(v2.stars.slice(0, 6)), [3, 2, 1, 1, 0, 2], 'place 2 starts at round 6 now');
  assert.equal(v2.stars[15], 3, 'place 4 round 1');
  assert.deepEqual([v2.best[0], v2.coach, plain(v2.stickers)], [20, true, ['cat', 'fish']]);
  const s = SZ.loadSave(null);
  assert.deepEqual([SZ.unlocked(s), SZ.placesOpen(s), SZ.huntOpen(s)], [0, 1, false]);
  let out = SZ.record(s, 0, { stars: 2, time: 30, score: 400 }, ['cat', 'duck']);
  assert.deepEqual(plain(out), { newStars: 2, newBest: false, newScore: false, opened: 1, stickers: ['cat', 'duck'] });
  out = SZ.record(s, 0, { stars: 3, time: 20, score: 700 }, ['cat']);
  assert.deepEqual(plain(out), { newStars: 1, newBest: true, newScore: true, opened: -1, stickers: [] });
  assert.deepEqual([SZ.totalStars(s), s.score[0], SZ.huntOpen(s)], [3, 700, true]);
  for (let i = 1; i < 5; i++) SZ.record(s, i, { stars: 1, time: 50, score: 100 }, []);
  assert.deepEqual([SZ.unlocked(s), SZ.placesOpen(s)], [5, 2]);
  assert.deepEqual(plain(SZ.recordHunt(s, { score: 900 }, ['fish'])), { newBest: true, best: 900, stickers: ['fish'] });
  assert.deepEqual(plain(SZ.recordHunt(s, { score: 500 }, [])), { newBest: false, best: 900, stickers: [] });
  assert.deepEqual(plain(SZ.loadSave(plain(s))), plain(s), 'a save survives a round trip');
});

test('the engine is pure: no clock, no randomness of its own, no page', () => {
  const src = readFileSync(path.join(repo, 'games/seek-zoom/engine.js'), 'utf8');
  for (const bad of ['Math.random', 'Date', 'document.', 'window.', 'Kit.', 'setTimeout', 'performance']) assert.ok(!src.includes(bad), bad);
});

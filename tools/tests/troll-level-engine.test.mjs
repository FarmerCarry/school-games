// المراحل الماكرة rules: 24 levels in 4 worlds, each won by its recorded run without a death and
// with the prank, while holding right never wins; what kills (spikes, pits, fake doors, crushers),
// the flag that brings the hero back with every trick armed again but remembered, ghost platforms,
// the three stars, and the save (the 30-level save and the first one, broken saves, skins, skips).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../games/troll-level');
function load() {
  const ctx = { console };
  ctx.window = ctx;
  vm.createContext(ctx);
  for (const f of ['engine.js', 'levels.js', 'solutions.js']) vm.runInContext(fs.readFileSync(path.join(dir, f), 'utf8'), ctx, { filename: f });
  return ctx.SL;
}
const SL = load();
const plain = v => JSON.parse(JSON.stringify(v));
const byId = id => SL.LEVELS.find(l => l.id === id);
// Plays frames ({ l, r, j }) and returns the world and every event with its frame.
function play(def, frames, { limit = 3600, after = 0 } = {}) {
  const w = SL.create(def), events = [];
  for (let f = 0; f < limit && w.phase !== 'won'; f++) {
    const inp = f < frames.length ? frames[f] : (after ? frames[frames.length - 1] : {});
    if (f >= frames.length && !after) break;
    SL.step(w, inp).forEach(e => events.push({ ...e, f }));
  }
  return { w, events };
}
const hold = (keys, n) => Array.from({ length: n }, () => keys);
// a small test level: ground along row 15 (minus gaps), then single tiles
function room(put, { gaps = [], tricks = [], groups = {} } = {}) {
  const g = Array.from({ length: SL.ROWS }, (_, r) => Array.from({ length: SL.COLS }, (_, c) => r >= 15 && !gaps.includes(c) ? '#' : '.'));
  put.forEach(([ch, c, r]) => { g[r][c] = ch; });
  return { name: 'test', world: 0, map: g.map(r => r.join('')), tricks, groups, troll: [5, 3], hint: 'x' };
}

test('24 levels in 4 worlds of 6: named 1-1 .. 4-6, screen-sized maps with one start and one door', () => {
  assert.equal(SL.WORLDS.length, 4);
  assert.equal(SL.LEVELS.length, 24);
  SL.LEVELS.forEach((lv, i) => {
    assert.equal(lv.id, `${Math.floor(i / 6) + 1}-${i % 6 + 1}`);
    assert.equal(lv.world, Math.floor(i / 6));
    assert.ok(lv.name && lv.hint && lv.troll, lv.id + ' has a name, a hint and a troll spot');
    assert.equal(lv.map.length, SL.ROWS);
    lv.map.forEach((row, y) => assert.equal(row.length, SL.COLS, `${lv.id} row ${y}`));
    const all = lv.map.join('');
    assert.equal(all.split('P').length - 1, 1, lv.id + ' one start');
    assert.equal(all.split('D').length - 1, 1, lv.id + ' one door');
    assert.equal(all.split('B').length - 1, 1, lv.id + ' one prank button');
    assert.ok(lv.tricks.length >= 1, lv.id + ' has a trick');
  });
  SL.WORLDS.forEach(w => assert.ok(w.name && w.color && w.sky.length === 2 && w.ground && w.top));
});

test('every level is won by its recorded run without a death, and with the prank; holding right never wins', () => {
  SL.LEVELS.forEach((lv, i) => {
    const door = play(lv, SL.unpack(SL.RUNS[i][0]), { after: 0 });
    assert.equal(door.w.phase, 'won', lv.id + ' door run wins');
    assert.equal(door.w.deaths, 0, lv.id + ' door run falls for nothing');
    assert.ok(SL.starsFor(door.w) >= 2, lv.id + ' door run: the door and few tricks');
    const prank = play(lv, SL.unpack(SL.RUNS[i][1]));
    assert.ok(prank.w.phase === 'won' && prank.w.pranked && prank.w.deaths === 0, lv.id + ' prank run');
    assert.equal(SL.starsFor(prank.w), 3);
    assert.ok(prank.events.some(e => e.t === 'prank'));
    const right = play(lv, hold({ r: true }, 60 * 25));
    assert.notEqual(right.w.phase, 'won', lv.id + ' is not won by holding right');
    const both = play(lv, hold({ r: true, j: true }, 60 * 25));
    assert.notEqual(both.w.phase, 'won', lv.id + ' is not won by holding right and jump');
  });
});

test('the runs meet every kind of trick: doors that run, falling and hidden things, ghosts, springs, flags', () => {
  const seen = new Set();
  SL.LEVELS.forEach((lv, i) => SL.RUNS[i].forEach(run => play(lv, SL.unpack(run)).events.forEach(e => seen.add(e.t))));
  for (const t of ['jump', 'land', 'bonk', 'trick', 'say', 'door', 'drop', 'thud', 'reveal', 'fake-floor', 'flag', 'spring', 'prank', 'win']) assert.ok(seen.has(t), t);
  const causes = new Set();
  SL.LEVELS.forEach(lv => play(lv, hold({ r: true }, 60 * 25)).events.forEach(e => { if (e.t === 'die') causes.add(e.by); }));
  assert.deepEqual([...causes].sort(), ['crush', 'fake', 'pit', 'spike']);
});

test('the same keys always play the same way', () => {
  const lv = byId('4-3'), frames = SL.unpack(SL.RUNS[20][1]);
  const a = play(lv, frames), b = play(lv, frames);
  assert.deepEqual(plain(a.w.pl), plain(b.w.pl));
  assert.equal(a.events.length, b.events.length);
  assert.equal(a.w.t, b.w.t);
});

test('a fake door bites and is remembered; a death costs a moment and starts again from the start', () => {
  const lv = room([['P', 2, 14], ['E', 6, 14], ['D', 14, 14]]);
  const { w, events } = play(lv, hold({ r: true }, 60));
  const die = events.find(e => e.t === 'die');
  assert.equal(die.by, 'fake');
  assert.equal(w.fakeSeen[0], true);
  assert.equal(w.phase, 'dead');
  for (let f = 0; f < 40; f++) SL.step(w, {});
  assert.equal(w.phase, 'play');
  assert.equal(w.deaths, 1);
  assert.equal(w.pl.x, 2 * SL.T + (SL.T - SL.PW) / 2);
  assert.equal(w.fakeSeen[0], true, 'the bite marks stay');
  // the real door wins (jump over the fake one)
  const ok = play(lv, [...hold({ r: true }, 6), ...hold({ r: true, j: true }, 20), ...hold({ r: true }, 80)]);
  assert.equal(ok.w.phase, 'won');
  assert.equal(ok.w.deaths, 0);
});

test('a flag brings the hero back there with tricks armed again; a seen trick stays seen; pits and spikes kill', () => {
  const lv = room([['P', 2, 14], ['F', 5, 14], ['a', 10, 14], ['D', 25, 14]], {
    groups: { a: { kind: 'spike', dir: '^', hidden: true } },
    tricks: [{ when: { x: [8, 9] }, act: [['show', 'a']], say: 'boo' }]
  });
  const w = SL.create(lv), events = [];
  for (let f = 0; f < 300 && w.phase === 'play'; f++) events.push(...SL.step(w, { r: true }));
  assert.ok(events.some(e => e.t === 'flag' && e.i === 0));
  assert.ok(events.some(e => e.t === 'say' && e.text === 'boo'));
  assert.equal(events.find(e => e.t === 'die').by, 'spike');
  for (let f = 0; f < 40; f++) SL.step(w, {});
  assert.equal(w.cp, 0);
  assert.equal(w.pl.x, 5 * SL.T + (SL.T - SL.PW) / 2, 'back at the flag');
  assert.equal(w.g.a.on, false, 'the trick is armed again');
  assert.equal(w.seen[0], true, 'and still marked as seen');
  const pit = room([['P', 2, 14], ['D', 25, 14]], { gaps: [8, 9, 10] });
  assert.equal(play(pit, hold({ r: true }, 200)).events.find(e => e.t === 'die').by, 'pit');
});

test('a ghost platform is solid before it is seen, and stays seen once bumped', () => {
  const lv = byId('1-3');
  const { w, events } = play(lv, SL.unpack(SL.RUNS[2][0]));
  assert.equal(w.phase, 'won');
  assert.ok(events.some(e => e.t === 'reveal' && e.id === 'a'));
  assert.equal(w.revealed.a, true);
  SL.reset(w);
  assert.equal(w.g.a.ghost, false, 'a revealed ghost stays visible after a reset');
});

test('stars: the door, few tricks fallen for (dda may allow more), and the prank', () => {
  const w = SL.create(byId('1-1'));
  assert.equal(SL.starsFor(w), 0, 'nothing before the door');
  w.phase = 'won';
  w.deaths = 0; assert.equal(SL.starsFor(w), 2);
  w.deaths = SL.FEW + 1; assert.equal(SL.starsFor(w), 1);
  assert.equal(SL.starsFor(w, SL.FEW + 1), 2, 'a kinder limit');
  w.pranked = true; assert.equal(SL.starsFor(w), 2);
  w.deaths = 0; assert.equal(SL.starsFor(w), 3);
});

test('saves: fresh, broken, the 30-level save (first 24 levels and every character it had), skins, skips', () => {
  const fresh = SL.loadSave(null);
  assert.equal(fresh.v, 3);
  assert.equal(fresh.stars.length, 24);
  assert.equal(fresh.skin, 'blob');
  assert.equal(SL.unlocked(fresh), 0);
  assert.equal(SL.nextUp(fresh), 0);
  for (const bad of ['x', 7, [], { stars: 'no', skin: 'dragon', kept: 'all', deaths: -3 }]) {
    const s = SL.loadSave(bad);
    assert.equal(s.skin, 'blob');
    assert.equal(SL.totalStars(s), 0);
    assert.equal(s.deaths, 0);
  }
  // the 30-level game: 30 levels of 3 stars = 90, so every character stays open
  const old = SL.loadSave({ v: 2, stars: Array(30).fill(3), skin: 'gold', deaths: 12, pranks: 0 });
  assert.equal(SL.totalStars(old), 72, 'the first 24 levels keep their stars');
  assert.ok(old.kept.includes('gold') && old.kept.includes('astro'));
  assert.equal(old.skin, 'gold');
  assert.equal(old.deaths, 12);
  const few = SL.loadSave({ v: 2, stars: [3, 3, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 3, 3, 3], skin: 'shades' });
  assert.equal(SL.totalStars(few), 6);
  assert.ok(few.kept.includes('shades'), '15 old stars had opened the cool one');
  assert.equal(few.skin, 'shades');
  assert.ok(SL.skinOpen(few, 'party') && SL.skinOpen(few, 'shades') && !SL.skinOpen(few, 'cat'));
  // the first version passed through the game: characters kept by name
  const v1 = SL.loadSave({ kept: ['blob', 'party', 'cat'], skin: 'cat', coach: true, deaths: 4 });
  assert.equal(v1.skin, 'cat');
  assert.equal(v1.coach, true);
  // record: first win, a new character, a new world
  const s = SL.loadSave(null);
  for (let i = 0; i < 5; i++) SL.record(s, i, 1, 2);
  let news = SL.record(s, 5, 3, 0);
  assert.equal(news.first, true);
  assert.equal(news.world, 1, 'world 2 opens');
  assert.equal(news.skin.id, 'party', '8 stars open the party hat');
  news = SL.record(s, 5, 2, 4);
  assert.equal(news.better, false);
  assert.equal(s.stars[5], 3);
  assert.equal(s.best[5], 0);
  // skipping a level opens the next one and leaves the skipped one starless
  SL.skip(s, 6);
  assert.equal(SL.unlocked(s), 7);
  assert.equal(SL.nextUp(s), 7);
  const again = SL.loadSave(plain(s));
  assert.deepEqual(plain(again.skips), [6]);
  assert.equal(SL.unlocked(again), 7);
  SL.record(s, 23, 1, 9);
  assert.equal(s.done, true);
});

test('the rules stay away from the page, the clock and chance', () => {
  for (const f of ['engine.js', 'levels.js']) {
    const src = fs.readFileSync(path.join(dir, f), 'utf8');
    for (const word of ['Math.random', 'document.', 'window.', 'Kit.', 'Date.']) assert.ok(!src.includes(word), `${f} uses ${word}`);
  }
});

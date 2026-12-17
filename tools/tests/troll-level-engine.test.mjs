// المراحل الماكرة rules: 30 levels in 5 worlds, each won with the star coin by its recorded
// solution at every difficulty while holding right (or right and jump) never wins, deaths
// counted by what caused them, the flag that brings the player back with every trick reset,
// gravity pads, the stars, and the save (old fields, a broken save, skins, worlds, skips).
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
// values made in the vm (another realm) compared as plain data
const plain = v => JSON.parse(JSON.stringify(v));
const byId = id => SL.LEVELS.find(l => l.id === id);
// Runs inputs (a solution string) and returns the state and every event.
function run(def, input, { dial = 0.5, extra = 0 } = {}) {
  const st = SL.create(def, dial), events = [];
  const frames = SL.parseInput(input), none = { l: false, r: false, j: false };
  for (let f = 0; f < frames.length + extra; f++) {
    SL.step(st, frames[f] || none);
    events.push(...st.ev.map(e => ({ ...e, f })));
    st.ev.length = 0;
  }
  return { st, events };
}

test('30 levels in 5 worlds of 6, every map the size of the screen with one start and one door', () => {
  assert.equal(SL.WORLDS.length, 5);
  assert.equal(SL.LEVELS.length, 30);
  assert.equal(SL.PER, 6);
  const ids = new Set();
  SL.LEVELS.forEach((lv, i) => {
    assert.equal(lv.id, `${Math.floor(i / 6) + 1}-${i % 6 + 1}`);
    assert.ok(!ids.has(lv.id)); ids.add(lv.id);
    assert.equal(lv.world, Math.floor(i / 6));
    assert.ok(lv.name && lv.hint, lv.id + ' has a name and a hint');
    assert.equal(lv.map.length, SL.ROWS, lv.id + ' rows');
    lv.map.forEach((row, y) => assert.equal(row.length, SL.COLS, `${lv.id} row ${y}`));
    const all = lv.map.join('');
    assert.equal(all.split('P').length - 1, 1, lv.id + ' one start');
    assert.equal(all.split('D').length - 1, 1, lv.id + ' one door');
    assert.equal(all.split('C').length - 1, 1, lv.id + ' one star coin');
    const p = SL.parse(lv);
    assert.ok(p.start && p.door, lv.id + ' parses');
  });
  SL.WORLDS.forEach(w => assert.ok(w.name && w.theme && w.color && w.idea));
});

test('every level is won with the star coin by its solution at every difficulty; holding right never wins', () => {
  for (const lv of SL.LEVELS) {
    const sol = SL.SOLUTIONS[lv.id];
    assert.ok(sol, lv.id + ' has a solution');
    for (const dial of [0, 0.5, 1]) {
      const r = SL.simulate(lv, sol, { dial });
      assert.equal(r.result, 'win', `${lv.id} at ${dial}: ${JSON.stringify(r)}`);
      assert.equal(r.coin, true, `${lv.id} at ${dial} takes the coin`);
    }
    for (const naive of ['R900', 'RJ900']) assert.notEqual(SL.simulate(lv, naive, { dial: 0 }).result, 'win', `${lv.id}: ${naive} is not enough`);
  }
});

test('levels are short: every solution takes under 25 seconds', () => {
  for (const lv of SL.LEVELS) {
    const r = SL.simulate(lv, SL.SOLUTIONS[lv.id], { dial: 0.5 });
    assert.ok(r.seconds < 25, `${lv.id} takes ${r.seconds} s`);
  }
});

test('a trick death is counted by its cause and the same cause twice is told apart', () => {
  const lv = byId('1-3');
  const { st, events } = run(lv, 'R80 N60 R80', { extra: 40 });
  const deaths = events.filter(e => e.type === 'die');
  assert.ok(deaths.length >= 2, 'two deaths');
  assert.equal(deaths[0].src, 's');
  assert.equal(deaths[0].n, 1);
  assert.equal(deaths[1].src, 's');
  assert.equal(deaths[1].n, 2);
  assert.equal(st.deaths, deaths.length);
  assert.ok(events.some(e => e.type === 'respawn'));
  assert.ok(st.seen.s, 'the hidden spikes are marked as seen');
});

test('a flag brings the player back there with every trick reset; the star coin stays taken', () => {
  const lv = SL.LEVELS.find(l => l.map.join('').includes('F') && (l.tricks || []).length);
  const frames = SL.parseInput(SL.SOLUTIONS[lv.id]);
  const st = SL.create(lv, 0.5);
  let flagAt = -1;
  for (let f = 0; f < frames.length && flagAt < 0; f++) {
    SL.step(st, frames[f]);
    if (st.ev.some(e => e.type === 'flag')) flagAt = f;
    st.ev.length = 0;
  }
  assert.ok(flagAt >= 0, lv.id + ' reaches its flag');
  const cp = { ...st.cp };
  const coin = st.coin;
  st.y = SL.H + 100; // into the pit
  SL.step(st, { l: false, r: false, j: false });
  assert.ok(st.ev.some(e => e.type === 'die' && e.cause === 'fall'));
  st.ev.length = 0;
  for (let i = 0; i < 60 && st.dead > 0; i++) SL.step(st, { l: false, r: false, j: false });
  assert.equal(st.dead, 0);
  assert.equal(st.x, cp.x);
  assert.equal(st.y, cp.y);
  assert.ok(st.fired.every(f => !f), 'the tricks wait again');
  assert.equal(st.coin, coin);
  assert.equal(st.deaths, 1);
  // Restart begins at the start again (the deaths stay)
  SL.restart(st);
  const start = SL.parse(lv).start;
  assert.equal(st.x, start.x);
  assert.equal(st.cp, null);
  assert.equal(st.deaths, 1);
});

test('the gravity pads of world 5 flip the player onto the ceiling', () => {
  const lv = byId('5-1');
  const frames = SL.parseInput(SL.SOLUTIONS[lv.id]);
  const st = SL.create(lv, 0.5);
  const gravs = new Set();
  for (const f of frames) { SL.step(st, f); gravs.add(st.grav); st.ev.length = 0; if (st.won) break; }
  assert.ok(gravs.has(-1) && gravs.has(1), 'both ways up');
});

test('stars: one for the door, one for the star coin, one for 3 deaths or fewer; god mode does not die', () => {
  const st = SL.create(byId('1-1'), 0.5);
  assert.equal(SL.stars(st), 2);
  st.coin = true; assert.equal(SL.stars(st), 3);
  st.deaths = 4; assert.equal(SL.stars(st), 2);
  st.coin = false; assert.equal(SL.stars(st), 1);
  const g = SL.create(byId('1-3'), 0.5, { god: true });
  for (const f of SL.parseInput('R120')) SL.step(g, f);
  assert.equal(g.deaths, 0);
});

test('parseInput reads held keys and frame counts', () => {
  const f = plain(SL.parseInput('R2 RJ1 N1 L1 junk'));
  assert.equal(f.length, 5);
  assert.deepEqual(f[0], { l: false, r: true, j: false });
  assert.deepEqual(f[2], { l: false, r: true, j: true });
  assert.deepEqual(f[3], { l: false, r: false, j: false });
  assert.deepEqual(f[4], { l: true, r: false, j: false });
});

test('saves: a broken save is cleaned, skins open by stars or are kept from the old game', () => {
  const blank = SL.loadSave(null);
  assert.equal(blank.v, 2);
  assert.equal(blank.stars.length, 30);
  assert.equal(blank.skin, 'blob');
  assert.equal(SL.unlocked(blank), 0);
  const junk = plain(SL.loadSave({ stars: [9, -2, 'x', 2.7], skipped: [true, true, false, true], skin: 'ninja', best: [-1, 3], coach: 1, deaths: 'lots', kept: ['cat', 'nope'] }));
  assert.deepEqual(junk.stars.slice(0, 4), [3, 0, 0, 2]);
  assert.deepEqual(junk.skipped.slice(0, 4), [false, true, false, false], 'a won level is not also skipped');
  assert.deepEqual(junk.best.slice(0, 2), [null, 3]);
  assert.equal(junk.skin, 'blob', 'a locked skin is not worn');
  assert.equal(junk.coach, true);
  assert.equal(junk.deaths, 0);
  assert.deepEqual(junk.kept, ['cat']);
  assert.equal(SL.skinOpen(junk, 'cat'), true, 'kept from the old game');
  assert.equal(SL.skinOpen(junk, 'party'), false, '5 stars < 6');
  assert.equal(SL.unlocked(junk), 4);
});

test('a win records the best and says when a skin or a world opens; a skip opens the next level', () => {
  const s = SL.loadSave(null);
  let news = SL.record(s, 0, { stars: 3, coin: true, deaths: 0 });
  assert.equal(news.first, true);
  assert.equal(news.skin, null);
  for (let i = 1; i < 5; i++) SL.record(s, i, { stars: 1, coin: false, deaths: 5 });
  assert.equal(SL.totalStars(s), 7);
  assert.equal(SL.skinOpen(s, 'party'), true);
  news = SL.record(s, 5, { stars: 3, coin: true, deaths: 1 });
  assert.equal(news.world, 1, 'world 2 opens');
  assert.equal(SL.unlocked(s), 6);
  news = SL.record(s, 0, { stars: 1, coin: false, deaths: 9 });
  assert.equal(news.first, false);
  assert.equal(news.better, false);
  assert.equal(s.stars[0], 3);
  assert.equal(s.best[0], 0);
  SL.skip(s, 6, 7);
  assert.equal(s.skipped[6], true);
  assert.equal(SL.unlocked(s), 7);
  SL.skip(s, 0, 1);
  assert.equal(s.skipped[0], false, 'a won level is never marked skipped');
  // a skin crossed by a win is news
  const t = SL.loadSave({ stars: [3, 2] });
  news = SL.record(t, 2, { stars: 1, coin: false, deaths: 9 });
  assert.equal(news.skin, 'party');
});

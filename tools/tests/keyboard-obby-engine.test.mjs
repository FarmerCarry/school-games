// مغامرة الكيبورد's pure rules in Node: the school keyboard table, five worlds of six levels
// that add a key or two at a time (F and J first), paths that come back to the new keys and
// end on the big Enter, hops and wrong keys, the finger helper, the race wave that only costs
// a star, stars, coins, colours and saves.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { test } from 'node:test';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const context = {};
vm.createContext(context);
vm.runInContext(readFileSync(path.join(repo, 'games/keyboard-obby/engine.js'), 'utf8'), context, { filename: 'engine.js' });
const KO = context.KO;
const plain = v => JSON.parse(JSON.stringify(v));
const play = (run, wait = 0.5) => { let n = 0; while (!run.done && n++ < 500) { KO.step(run, wait); KO.press(run, KO.target(run)); } return run; };

test('the school keyboard: five rows of 15 units, every key the game asks for has a finger and both legends', () => {
  for (let r = 0; r < 5; r++) assert.equal(KO.KEYS.filter(k => k.row === r).reduce((a, k) => a + k.w, 0), 15, 'row ' + r);
  assert.equal(new Set(KO.KEYS.map(k => k.code)).size, KO.KEYS.length);
  assert.deepEqual([KO.KEY.KeyF.ar, KO.KEY.KeyJ.ar, KO.KEY.Semicolon.ar, KO.KEY.BracketLeft.ar], ['ب', 'ت', 'ك', 'ج']);
  assert.ok(KO.KEY.KeyF.bump && KO.KEY.KeyJ.bump && !KO.KEY.KeyD.bump, 'the bumps');
  assert.ok(KO.KEY.KeyF.finger < 4 && KO.KEY.KeyJ.finger >= 4, 'F left hand, J right hand');
  assert.equal(KO.FINGERS.length, 9);
});

test('worlds add keys a level at a time; every level uses only keys already taught, starting with a new one', () => {
  assert.equal(KO.COUNT, 30);
  const taught = new Set();
  for (let i = 0; i < KO.COUNT; i++) {
    const K = KO.keysOf(i), lv = KO.WORLDS[Math.floor(i / 6)].levels[i % 6];
    lv.add.filter(Boolean).forEach(c => taught.add(c));
    for (const c of K.pool) assert.ok(taught.has(c), `${i}: ${c} was taught`);
    for (const c of K.pool) { assert.ok(KO.KEY[c], c); assert.ok(KO.KEY[c].finger >= 0, c); }
    assert.equal(K.race, i % 6 === 5, 'the last level of a world is a race');
    for (const seed of [1, 2, 3]) {
      const run = KO.create(i, 0.5, seed);
      assert.equal(run.path.at(-1), 'Enter', 'the path ends on Enter');
      if (K.fresh.length) assert.equal(run.path[0], K.fresh[0], 'it starts on a new key');
      for (let n = 1; n < run.path.length; n++) assert.notEqual(run.path[n], run.path[n - 1], 'never the same key twice in a row');
      if (K.fresh.length) assert.ok(run.path.filter(c => K.fresh.includes(c)).length >= run.path.length * 0.3, `${i}: new keys come back often`);
    }
  }
  assert.equal(KO.create(0, 0.3, 77).path[0], 'KeyF', 'level 1-1 always starts with F');
  assert.deepEqual(plain(KO.keysOf(0).pool), ['KeyF', 'KeyJ', 'Space']);
});

test('the glowing key hops, any other key only wobbles, modifier keys do nothing; Enter finishes', () => {
  const run = KO.create(0, 0.3, 4);
  assert.equal(KO.press(run, 'ShiftLeft'), 'none');
  assert.equal(KO.press(run, 'KeyQ'), 'wrong');
  assert.equal(KO.helpLevel(run), 1);
  assert.equal(KO.press(run, 'KeyZ'), 'wrong');
  assert.equal(KO.helpLevel(run), 2, 'two misses show the finger');
  assert.deepEqual([run.hops, run.next, run.wrong, run.started], [0, 0, 2, false]);
  assert.equal(KO.press(run, 'KeyF'), 'hop');
  assert.deepEqual([run.hops, run.next, run.started, KO.helpLevel(run)], [1, 1, true, 0]);
  const ev = run.ev.splice(0);
  assert.deepEqual(Array.from(ev, e => e.type), ['wrong', 'wrong', 'hop']);
  play(run);
  assert.equal(run.done, true);
  assert.equal(run.ev.at(-1).type, 'done');
  assert.equal(KO.press(run, 'KeyF'), 'none', 'nothing after the end');
  const quiet = KO.create(1, 0.3, 4);
  KO.step(quiet, 4.1);
  assert.equal(KO.helpLevel(quiet), 2, 'a long wait shows the finger too');
});

test('quick hops build a combo; coins on the way; stars by wrong keys', () => {
  const run = KO.create(2, 0.3, 9);
  for (let i = 0; i < 6; i++) { KO.step(run, 0.3); KO.press(run, KO.target(run)); }
  assert.equal(run.combo, 5, 'the first hop starts it, five quick ones follow');
  KO.step(run, 2); KO.press(run, KO.target(run));
  assert.equal(run.combo, 0, 'a slow hop resets it');
  play(run);
  assert.equal(run.got, Object.keys(run.coins).length);
  assert.ok(run.got >= 3);
  const s = w => KO.stars({ wrong: w, slimed: 0 });
  assert.deepEqual([s(0), s(2), s(3), s(6), s(7)], [3, 3, 2, 2, 1]);
  assert.equal(KO.stars({ wrong: 0, slimed: 1 }), 2);
  assert.equal(KO.stars({ wrong: 9, slimed: 3 }), 1, 'never below one star');
});

test('the race wave starts with the first hop, slimes a slow hopper (a star less) and falls back; quick hoppers stay ahead', () => {
  const slow = KO.create(5, 0.5, 3);
  assert.ok(slow.S.race && slow.S.wave > 0);
  KO.step(slow, 30);
  assert.equal(slow.slimed, 0, 'nothing before the first hop');
  KO.press(slow, KO.target(slow));
  for (let i = 0; i < 60 * 12; i++) KO.step(slow, 1 / 60);
  assert.ok(slow.slimed >= 1);
  assert.ok(slow.wave < slow.next, 'it fell back');
  assert.ok(slow.ev.some(e => e.type === 'slime'));
  const quick = play(KO.create(5, 0.5, 3), 0.6);
  assert.equal(quick.slimed, 0);
  assert.equal(KO.stars(quick), 3);
  const calm = KO.create(4, 0.5, 3);
  KO.press(calm, KO.target(calm)); KO.step(calm, 60);
  assert.equal(calm.slimed, 0, 'no wave outside races');
});

test('the dial makes paths longer and the wave quicker', () => {
  assert.ok(KO.spec(3, 1).hops > KO.spec(3, 0).hops);
  assert.ok(KO.spec(11, 1).wave > KO.spec(11, 0).wave);
  assert.equal(KO.spec(3, 1).wave, 0);
});

test('saves: anything odd loads clean; levels open one by one; coins open colours', () => {
  for (const raw of [null, 7, 'x', [], { stars: [9, -1, 2.5], best: [-1, 1e9, 4.44], coins: -3, skin: 'rainbow', coach: 1, legend: 'fr' }]) {
    const s = KO.loadSave(raw);
    assert.equal(s.stars.length, 30);
    for (const st of s.stars) assert.ok(Number.isInteger(st) && st >= 0 && st <= 3);
    assert.deepEqual([s.coins, s.skin, s.coach, s.legend], [0, 'pink', false, 'ar']);
  }
  const s = KO.loadSave(null);
  let out = KO.record(s, 0, { stars: 2, time: 20, coins: 12 });
  assert.deepEqual(plain(out), { newStars: 2, newBest: false, opened: 1, skin: null });
  out = KO.record(s, 0, { stars: 3, time: 15, coins: 10 });
  assert.deepEqual(plain(out), { newStars: 1, newBest: true, opened: -1, skin: 'mint' });
  assert.deepEqual([s.coins, KO.totalStars(s), KO.unlocked(s)], [22, 3, 1]);
  assert.equal(KO.loadSave({ ...plain(s), skin: 'mint' }).skin, 'mint');
  assert.equal(KO.loadSave({ ...plain(s), skin: 'rainbow' }).skin, 'pink', 'a colour not yet earned is not worn');
  assert.deepEqual(plain(KO.loadSave(plain(s))), plain(s));
});

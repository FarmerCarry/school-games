// مغامرة الكيبورد's rules in Node: the school keyboard table, five worlds of six levels that add a
// key or two at a time (F and J first), courses that come back to the new keys and end on the big
// Enter gate, early keys that keep the hero running (flow coins, combo speed), late keys that make
// him wait, wrong keys that make him stumble, the finger helper, par and gold times, the race lava,
// Lava Rush, and saves (the 30-level v2 save keeps its stars, coins and colour).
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
// A player who presses each shown key `delay` seconds after it appears.
function bot(r, delay, { wrongEach = 0, limit = 60 * 400 } = {}) {
  let wait = 0, k = 0, events = [];
  for (let f = 0; f < limit && !r.done; f++) {
    const t = KO.target(r);
    if (t) {
      if (wait >= delay) {
        if (wrongEach && ++k % wrongEach === 0) { KO.press(r, t.key === 'KeyQ' ? 'KeyZ' : 'KeyQ'); events.push(...r.ev); }
        KO.press(r, t.key); events.push(...r.ev); wait = 0;
      } else wait += KO.DT;
    }
    events.push(...KO.step(r));
  }
  return { r, events };
}

test('the school keyboard: five rows of 15 units, every key the game asks for has a finger and both legends', () => {
  for (let r = 0; r < 5; r++) assert.equal(KO.KEYS.filter(k => k.row === r).reduce((a, k) => a + k.w, 0), 15, 'row ' + r);
  assert.equal(new Set(KO.KEYS.map(k => k.code)).size, KO.KEYS.length);
  assert.deepEqual([KO.KEY.KeyF.ar, KO.KEY.KeyJ.ar, KO.KEY.Semicolon.ar, KO.KEY.BracketLeft.ar], ['ب', 'ت', 'ك', 'ج']);
  assert.ok(KO.KEY.KeyF.bump && KO.KEY.KeyJ.bump && !KO.KEY.KeyD.bump, 'the bumps');
  assert.ok(KO.KEY.KeyF.finger < 4 && KO.KEY.KeyJ.finger >= 4, 'F left hand, J right hand');
  assert.equal(KO.FINGERS.length, 9);
});

test('30 courses: each starts on its new key, uses only taught keys, comes back to new ones, and ends on Enter', () => {
  assert.equal(KO.COUNT, 30);
  const taught = new Set();
  for (let i = 0; i < KO.COUNT; i++) {
    const K = KO.keysOf(i);
    K.fresh.forEach(k => taught.add(k));
    const r = KO.create(i, 0.5, 7 + i);
    const keys = r.obs.map(o => o.key);
    assert.equal(keys[keys.length - 1], 'Enter', i + ' ends on Enter');
    assert.equal(r.obs[r.obs.length - 1].kind, 'gate');
    if (K.fresh.length) {
      assert.equal(keys[0], K.fresh[0], i + ' starts on its new key');
      assert.ok(keys.filter(k => K.fresh.includes(k)).length >= 3, i + ' comes back to the new keys');
    }
    keys.slice(0, -1).forEach(k => assert.ok(taught.has(k), `${i}: ${k} was taught`));
    for (let j = 1; j < keys.length; j++) assert.notEqual(keys[j], keys[j - 1], i + ' never the same key twice in a row');
    assert.equal(K.race, i % KO.PER === KO.PER - 1);
    r.obs.forEach((o, j) => { assert.ok(o.land > o.edge && (j === 0 || o.edge > r.obs[j - 1].land)); assert.ok(o.h1 >= 0 && o.h1 <= 2); });
  }
  const a = plain(KO.create(3, 0.5, 42).obs), b = plain(KO.create(3, 0.5, 42).obs);
  assert.deepEqual(a, b, 'the same seed builds the same course');
});

test('an early key keeps him running (a coin and more speed); a late one makes him wait; the clock starts on the first key', () => {
  const quick = bot(KO.create(0, 0.3, 5), 0.3);
  assert.equal(quick.r.done, true);
  assert.equal(quick.r.stops, 0, 'never waited');
  assert.equal(quick.r.coins, quick.r.obs.length, 'a flow coin at every obstacle');
  assert.equal(quick.r.combo, quick.r.obs.length);
  assert.equal(KO.stars(quick.r), 3);
  assert.ok(KO.speed(quick.r) > KO.V * 1.4, 'running faster at the end');
  const slow = bot(KO.create(0, 0.3, 5), 4);
  assert.equal(slow.r.done, true);
  assert.ok(slow.r.stops >= slow.r.obs.length - 1, 'waited at the edges');
  assert.ok(slow.r.coins <= 1);
  assert.ok(slow.r.t > quick.r.t + 15);
  assert.equal(KO.stars(slow.r), 1, 'a slow finish is still a finish');
  const r = KO.create(0, 0.3, 5);
  for (let f = 0; f < 120; f++) KO.step(r);
  assert.equal(r.t, 0, 'nothing counts before the first key');
  assert.equal(r.mode, 'ready');
  assert.equal(KO.target(r).key, 'KeyF');
});

test('wrong keys make him stumble and break the combo; keys never asked do nothing; Numpad Enter is Enter', () => {
  const r = KO.create(0, 0.3, 5);
  assert.equal(KO.press(r, 'ShiftLeft'), 'idle');
  assert.equal(KO.press(r, 'Tab'), 'idle');
  assert.equal(KO.press(r, 'KeyQ'), 'wrong');
  assert.equal(r.mode, 'stun');
  assert.equal(r.wrong, 1);
  assert.equal(KO.helpLevel(r), 1, 'one wrong key shows the finger');
  KO.press(r, 'KeyZ');
  assert.equal(KO.helpLevel(r), 2, 'two show the arrow too');
  assert.equal(KO.press(r, 'KeyF'), 'ok');
  assert.equal(KO.helpLevel(r), 0);
  const withWrong = bot(KO.create(0, 0.3, 5), 0.3, { wrongEach: 2 });
  const clean = bot(KO.create(0, 0.3, 5), 0.3);
  assert.ok(withWrong.r.wrong >= 4);
  assert.ok(withWrong.r.t > clean.r.t, 'stumbles cost time');
  assert.ok(withWrong.r.bestCombo < clean.r.bestCombo);
  const end = KO.create(0, 0.3, 5);
  end.obs.slice(0, -1).forEach(o => { o.q = true; o.flow = true; });
  end.next = end.obs.length - 1; end.x = end.obs[end.next].edge - 100; end.mode = 'run'; end.started = true;
  KO.step(end);
  assert.equal(KO.press(end, 'NumpadEnter'), 'ok');
  for (let f = 0; f < 120 && !end.done; f++) KO.step(end);
  assert.equal(end.done, true);
});

test('help: the finger after two quiet seconds, the arrow after four', () => {
  const r = KO.create(0, 0.3, 5);
  for (let f = 0; f < 121; f++) KO.step(r);
  assert.equal(KO.helpLevel(r), 1);
  for (let f = 0; f < 121; f++) KO.step(r);
  assert.equal(KO.helpLevel(r), 2);
});

test('par and gold: Kit.dda makes them tighter; the stars follow the time', () => {
  const easy = KO.create(8, 0, 3), hard = KO.create(8, 1, 3);
  assert.ok(easy.par > easy.gold && hard.par > hard.gold);
  assert.ok(hard.obs.length > easy.obs.length, 'longer courses at a higher level');
  const r = KO.create(8, 0.5, 3);
  r.done = true;
  r.t = r.gold; assert.equal(KO.stars(r), 3);
  r.t = r.par; assert.equal(KO.stars(r), 2);
  r.t = r.par + 1; assert.equal(KO.stars(r), 1);
  r.caught = true; assert.equal(KO.stars(r), 0);
});

test('races: the lava rolls once the first key is pressed and catches a hero who waits too long', () => {
  const fast = bot(KO.create(5, 0.2, 9), 0.5);
  assert.equal(fast.r.caught, false);
  assert.equal(fast.r.done, true);
  const r = KO.create(5, 0.2, 9);
  for (let f = 0; f < 600; f++) KO.step(r);
  assert.equal(r.lava, r.x0 - 820, 'no lava before the first key');
  const slow = bot(KO.create(29, 0.5, 9), 5);
  assert.equal(slow.r.caught, true);
  assert.ok(slow.events.some(e => e.t === 'caught'));
  assert.equal(KO.stars(slow.r), 0);
  assert.equal(KO.create(4, 0.5, 9).S.race, false, 'only the last level of a world is a race');
});

test('Lava Rush: keys from the levels won, the lava ever faster and never far behind, so every run ends', () => {
  const s = KO.loadSave({ v: 3, stars: [3, 2, 1, 1, 1, 1] });
  assert.equal(KO.rushOpen(s), true);
  assert.equal(KO.rushOpen(KO.loadSave(null)), false);
  const pool = KO.rushPool(s);
  assert.deepEqual([...pool].sort(), ['KeyA', 'KeyD', 'KeyF', 'KeyG', 'KeyH', 'KeyJ', 'KeyK', 'KeyL', 'KeyS', 'Semicolon', 'Space'].sort());
  for (const delay of [0.3, 1.5, 3]) {
    const { r } = bot(KO.createRush(pool, 0.3, 4), delay);
    assert.equal(r.caught, true, delay + ' ends');
    r.obs.forEach(o => assert.ok(pool.includes(o.key)));
  }
  const best = bot(KO.createRush(pool, 0.3, 4), 0.3).r.passed, slow = bot(KO.createRush(pool, 0.3, 4), 3).r.passed;
  assert.ok(best > slow * 2, `quick keys go further (${best} vs ${slow})`);
  assert.ok(best < 120, 'and still end in a minute or two');
});

test('saves: fresh, broken, the v2 save (stars, coins and colour stay; times start over), records and colours', () => {
  const fresh = KO.loadSave(null);
  assert.equal(fresh.v, 3);
  assert.equal(fresh.stars.length, 30);
  assert.equal(fresh.skin, 'pink');
  for (const bad of ['x', 3, [], { stars: 'no', coins: -5, skin: 'gold', best: [-1] }]) {
    const s = KO.loadSave(bad);
    assert.equal(KO.totalStars(s), 0);
    assert.equal(s.coins, 0);
    assert.equal(s.skin, 'pink');
  }
  const v2 = KO.loadSave({ v: 2, stars: [3, 3, 2, 1], best: [12.3, 20, 18, 30], coins: 60, skin: 'sky', coach: true, legend: 'en' });
  assert.deepEqual(plain(v2.stars.slice(0, 5)), [3, 3, 2, 1, 0]);
  assert.equal(v2.coins, 60);
  assert.equal(v2.skin, 'sky');
  assert.equal(v2.legend, 'en');
  assert.equal(v2.coach, true);
  assert.deepEqual(plain(v2.best.slice(0, 4)), [0, 0, 0, 0], 'old times were for another game');
  assert.equal(KO.unlocked(v2), 4);
  const s = KO.loadSave(null);
  let out = KO.record(s, 0, { stars: 2, time: 20.04, coins: 15 });
  assert.equal(out.firstBest, true);
  assert.equal(s.best[0], 20);
  assert.equal(out.opened, 1);
  out = KO.record(s, 0, { stars: 3, time: 15.55, coins: 10 });
  assert.equal(out.newBest, true);
  assert.equal(out.newStars, 1);
  assert.equal(out.skin, 'mint', '25 coins open the mint colour');
  assert.equal(s.best[0], 15.6);
  out = KO.record(s, 0, { stars: 0, time: 5, coins: 0 });
  assert.equal(s.best[0], 15.6, 'a lost race is not a time');
  const back = KO.loadSave(plain(s));
  assert.equal(back.best[0], 15.6);
  assert.equal(back.skin, 'pink');
  out = KO.recordRush(s, 30, 30);
  assert.equal(out.newBest, true);
  assert.equal(KO.loadSave(plain(s)).rush, 30);
  assert.equal(KO.recordRush(s, 12, 0).newBest, false);
});

test('the rules stay away from the page, the clock and chance', () => {
  const src = readFileSync(path.join(repo, 'games/keyboard-obby/engine.js'), 'utf8');
  for (const word of ['Math.random', 'document.', 'window.', 'Kit.', 'Date.']) assert.ok(!src.includes(word), word);
});

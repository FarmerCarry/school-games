// زوووم +1 rules without a browser: +gain per new keycap row, gates, golden keys, bonks, the
// ramp and its perfect tip, jumps that pay per ring, clearing to the next island, the shop,
// rebirth, old saves, roads that always leave a way through, and the pace of a whole climb.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ZP = require('../../games/zoom-plus-one/engine.js');
const DT = 1 / 60;
const run = (w, n, inp = { run: true }) => { const ev = []; for (let i = 0; i < n; i++) { ZP.step(w, DT, typeof inp === 'function' ? inp(w) : inp); ev.push(...w.ev); w.ev.length = 0; } return ev; };
// a road with nothing on it
function bare(w) { w.spec.obs = []; w.spec.picks = []; w.spec.gates = []; return w; }

test('the engine is pure: no DOM, no Kit, no timers, no Math.random', () => {
  const src = fs.readFileSync(new URL('../../games/zoom-plus-one/engine.js', import.meta.url), 'utf8');
  for (const bad of ['document', 'window.', 'Kit.', 'setTimeout', 'Math.random', 'localStorage']) assert.ok(!src.includes(bad), bad);
});

test('numbers grow: needs, rewards, run speed, shoes and their prices; needs read nicely', () => {
  for (let n = 1; n < 30; n++) {
    assert.ok(ZP.need(n + 1) > ZP.need(n));
    assert.ok(ZP.reward(n + 1) > ZP.reward(n));
    const s = String(ZP.need(n)); if (s.length > 2) assert.match(s, /^\d\d0*$/);
  }
  assert.equal(ZP.need(1), 40);
  for (let L = 0; L < ZP.SHOES_MAX; L++) { assert.ok(ZP.shoesGain(L + 1) > ZP.shoesGain(L)); assert.ok(ZP.shoesCost(L + 1) > ZP.shoesCost(L)); }
  assert.ok(ZP.vmax(0) > 5 && ZP.vmax(100) > ZP.vmax(10) && ZP.vmax(1e12) <= 32);
  assert.equal(ZP.jumpPay(5, 0.2), 0);
  assert.ok(ZP.jumpPay(5, 0.3) > 0 && ZP.jumpPay(5, 0.6) > ZP.jumpPay(5, 0.3) && ZP.jumpPay(5, 0.8) > ZP.jumpPay(5, 0.6));
  assert.ok(ZP.jumpPay(5, 0.99) < ZP.jumpPay(5, 1));
});

test('every new keycap row adds the step gain once; doubled in turbo; the speed sets the run speed', () => {
  const s = ZP.newSave(), w = bare(ZP.create(s, 0.4));
  let ev = run(w, 60);
  const steps = ev.filter(e => e.type === 'step');
  assert.equal(s.speed, steps.length);
  assert.equal(new Set(steps.map(e => e.row)).size, steps.length, 'each row counts once');
  run(w, 40, { run: false });
  const before = s.speed;
  run(w, 30, { run: false });
  assert.equal(s.speed, before, 'standing still adds nothing');
  w.turbo = 5;
  ev = run(w, 20);
  for (const e of ev.filter(e => e.type === 'step')) assert.equal(e.gain, 2);
  s.shoes = 3; s.rebirths = 1;
  assert.equal(ZP.stepGain(s), ZP.shoesGain(3) * 2);
});

test('gates pay what the lane under the runner shows; golden keys add five steps; a chest pays trophies', () => {
  const s = ZP.newSave(), w = ZP.create(s, 0.4);
  bare(w);
  w.spec.gates = [{ row: 8, lanes: [{ k: 'add', v: 3 }, { k: 'add', v: 8 }, { k: 'turbo' }, { k: 'cup', v: 4 }, { k: 'add', v: 5 }] }];
  w.spec.picks = [{ row: 14, lane: 1, kind: 'gold' }, { row: 20, lane: 1, kind: 'chest' }];
  let ev = run(w, 200, w2 => ({ run: true, lane: 1 }));
  const gate = ev.find(e => e.type === 'gate');
  assert.equal(gate.kind, 'add');
  assert.equal(gate.gain, 8);
  assert.equal(ev.filter(e => e.type === 'gold')[0].gain, ZP.GOLD);
  assert.ok(ev.some(e => e.type === 'chest'));
  assert.ok(s.wins > 0);
  // the turbo lane
  const s2 = ZP.newSave(), w2 = bare(ZP.create(s2, 0.4));
  w2.spec.gates = [{ row: 8, lanes: [{ k: 'add', v: 3 }, { k: 'add', v: 8 }, { k: 'turbo' }, { k: 'cup', v: 4 }, { k: 'add', v: 5 }] }];
  ev = run(w2, 150);
  assert.ok(ev.some(e => e.type === 'gate' && e.kind === 'turbo'));
  assert.ok(w2.turbo > 0);
  // every stage's gates offer five different things
  for (let n = 1; n < 12; n++) for (const G of ZP.stage(n, 0.5).gates) {
    assert.equal(G.lanes.length, 5);
    assert.equal(new Set(G.lanes.map(o => o.k + o.v)).size, 5);
  }
});

test('a bonk stuns the runner and knocks off a little speed (ten steps at most)', () => {
  const s = ZP.newSave(), w = bare(ZP.create(s, 0.4));
  s.speed = 1000;
  w.spec.obs = [{ row: 10, lane: 2, kind: 'duck' }];
  const ev = run(w, 120);
  const b = ev.find(e => e.type === 'bonk');
  assert.ok(b);
  assert.equal(b.lost, 10);
  assert.ok(ev.filter(e => e.type === 'bonk').length === 1, 'the same duck bonks once');
});

test('the ramp: letting go on the green tip is a perfect jump; holding on is a normal one', () => {
  const jump = perfect => {
    const s = ZP.newSave(), w = bare(ZP.create(s, 0.4));
    s.speed = 0;
    w.z = w.spec.rows - 3; w.maxRow = w.spec.rows - 1; w.v = 8;
    const ev = run(w, 120, w2 => ({ run: !(perfect && ZP.onTip(w2)) }));
    return { launch: ev.find(e => e.type === 'launch'), s, w };
  };
  const a = jump(false), b = jump(true);
  assert.equal(a.launch.perfect, false);
  assert.equal(b.launch.perfect, true);
  assert.equal(b.s.perfects, 1);
  // letting go early (before the tip) is no perfect jump
  const s = ZP.newSave(), w = bare(ZP.create(s, 0.4));
  s.speed = 30;
  w.z = w.spec.rows + 0.2; w.maxRow = w.spec.rows - 1; w.v = 8;
  ZP.step(w, DT, { run: true });
  const ev = run(w, 120, { run: false });
  const l = ev.find(e => e.type === 'launch');
  assert.equal(l.perfect, false);
  assert.equal(l.early, true);
  assert.ok(Math.abs(l.frac - 30 / 40) < 0.01, 'the jump reaches speed / need of the gap');
});

test('with the need the runner lands on the next island; short of it a jump pays for its rings and the stage starts again, speed kept', () => {
  const s = ZP.newSave(), w = bare(ZP.create(s, 0.4));
  s.speed = 39;
  w.z = w.spec.rows - 1; w.maxRow = w.spec.rows - 1; w.v = 8;
  let ev = [];
  for (let i = 0; i < 400 && !ev.some(e => e.type === 'respawn'); i++) { ZP.step(w, DT, { run: true }); ev.push(...w.ev); w.ev.length = 0; }
  const fall = ev.find(e => e.type === 'fall');
  assert.ok(fall && fall.frac > 0.9);
  assert.equal(fall.wins, ZP.jumpPay(1, fall.frac));
  assert.equal(fall.record, true);
  assert.ok(s.far > 0.9);
  assert.ok(ev.some(e => e.type === 'respawn'));
  assert.equal(s.stage, 1);
  assert.equal(s.speed, 39);
  assert.ok(w.z < 0 && w.phase === 'run');
  // a perfect jump from 39 reaches the island (39 × 1.25 > 40)
  w.z = w.spec.rows - 1; w.maxRow = w.spec.rows - 1; w.v = 8;
  ev = run(w, 300, w2 => ({ run: !ZP.onTip(w2) }));
  const clear = ev.find(e => e.type === 'clear');
  assert.ok(clear, 'cleared');
  assert.equal(clear.wins, ZP.reward(1));
  assert.equal(s.stage, 2);
  assert.equal(s.far, 0, 'a new stage starts with no best jump');
  assert.ok(ev.some(e => e.type === 'next'));
  assert.equal(w.spec.n, 2);
});

test('the shop: shoes, the trophy multiplier and runners cost trophies; a rebirth starts over stronger', () => {
  const s = ZP.newSave();
  assert.equal(ZP.buy(s, 'shoes'), false);
  s.wins = 1000;
  assert.equal(ZP.buy(s, 'shoes'), true);
  assert.equal(s.shoes, 1);
  assert.equal(s.wins, 1000 - 6);
  assert.equal(ZP.buy(s, 'winx'), true);
  assert.equal(ZP.winMult(s), 2);
  assert.equal(ZP.buy(s, 'skin:2'), true);
  assert.equal(s.skin, 2);
  assert.equal(ZP.buy(s, 'skin:0'), true, 'an owned runner is free to wear');
  assert.equal(s.skin, 0);
  assert.equal(ZP.buy(s, 'skin:8'), false);
  assert.equal(ZP.rebirth(s), false);
  s.stage = 11; s.speed = 99999;
  assert.equal(ZP.rebirth(s), true);
  assert.deepEqual([s.stage, s.speed, s.rebirths, ZP.stepMult(s)], [1, 0, 1, 2]);
});

test('saves: odd values fall back, owned runners stay owned, and the old game\'s save loads', () => {
  const s = ZP.loadSave({ v: 1, speed: 812.5, stage: 7, best: 9, wins: 120, totalWins: 400, shoes: 4, winx: 2, rebirths: 1,
    skins: [true, true, false, true], skin: 3, steps: 5000, coach: true });
  assert.deepEqual([s.speed, s.stage, s.best, s.wins, s.shoes, s.winx, s.rebirths, s.skin, s.coach], [812.5, 7, 9, 120, 4, 2, 1, 3, true]);
  assert.deepEqual(s.skins.slice(0, 4), [true, true, false, true]);
  assert.equal(s.far, 0);
  const bad = ZP.loadSave({ speed: -5, stage: 'x', skins: 'no', skin: 5, winx: 99, far: 7 });
  assert.deepEqual([bad.speed, bad.stage, bad.skin, bad.winx, bad.far], [0, 1, 0, 0, 0]);
  assert.deepEqual(ZP.loadSave(null), ZP.newSave());
  assert.deepEqual(ZP.loadSave([1, 2]), ZP.newSave());
});

test('every stage\'s road is the same each time and always leaves a free lane', () => {
  for (let n = 1; n <= 30; n++) for (const busy of [0, 0.5, 1]) {
    const a = ZP.stage(n, busy), b = ZP.stage(n, busy);
    assert.deepEqual(a, b);
    const rows = {};
    for (const o of a.obs) (rows[o.row] ||= []).push(o);
    for (const list of Object.values(rows)) {
      const blocked = new Set();
      for (const o of list) { if (o.kind === 'cube') { blocked.add(o.lane - 1); blocked.add(o.lane); blocked.add(o.lane + 1); } else blocked.add(o.lane); }
      let free = 0;
      for (let l = 0; l < ZP.LANES; l++) if (!blocked.has(l)) free++;
      assert.ok(free >= 2, `stage ${n} busy ${busy}: lanes free`);
      assert.ok(list.filter(o => o.kind === 'cube').length <= 1);
    }
    for (const G of a.gates) for (const o of a.obs) assert.ok(Math.abs(o.row - G.row) > 2, 'no duck right at a gate');
  }
});

test('pace: a pilot that buys shoes wins stage 1 on its first run and climbs to stage 11 in a few dozen tries', () => {
  const s = ZP.newSave(), w = ZP.create(s, 0.4);
  let tries = 0, firstClear = 0, t = 0;
  while (s.stage < 11 && tries < 200) {
    let done = false;
    while (!done) {
      ZP.step(w, DT, ZP.pilot(w, { perfect: tries % 2 === 0 })); t += DT;
      for (const e of w.ev) if (e.type === 'fall' || e.type === 'clear') { done = true; tries++; if (e.type === 'clear' && !firstClear) firstClear = tries; }
      w.ev.length = 0;
    }
    run(w, 90, {});
    let bought = true;
    while (bought) {
      const sc = ZP.price(s, 'shoes'), wc = ZP.price(s, 'winx');
      bought = wc && wc <= sc * 1.5 && s.wins >= wc ? ZP.buy(s, 'winx') : sc && s.wins >= sc ? ZP.buy(s, 'shoes') : false;
    }
  }
  assert.equal(firstClear, 1, 'stage 1 on the first run');
  assert.equal(s.stage, 11);
  assert.ok(tries >= 20 && tries <= 90, 'tries to stage 11: ' + tries);
  assert.ok(t / tries > 4 && t / tries < 16, 'a try lasts a few seconds: ' + (t / tries).toFixed(1));
});

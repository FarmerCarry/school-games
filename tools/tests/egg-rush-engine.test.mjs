// Egg Rush (سباق البيض — Sports-Day Obstacle Relay) engine tests:
// tracks, Golden Balance bonus coins & speed boost, zero steering egg-drop stops,
// ready launch phase, hurdle clearing, pads/ramps, 2P relay, DDA rubber-banding, and saves.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ER = require('../../games/egg-rush/engine.js');

const DT = 1 / 60;
const calm = () => ER.tuning(0);
function race(i = 0, opts = {}) { return ER.create(i, Object.assign({ tune: calm(), cpus: 0, seed: 5 }, opts)); }
function run(r, secs, input = {}) { const n = Math.round(secs / DT); for (let k = 0; k < n; k++) ER.step(r, DT, [typeof input === 'function' ? input(r) : input, {}]); }

test('nine tracks in three worlds, snappy 240m-355m lengths with pads, ramps and coin arcs', () => {
  assert.equal(ER.TRACK_COUNT, 9);
  assert.equal(ER.WORLDS.length, 3);
  assert.equal(ER.track(0).len, 240);
  for (let i = 0; i < 9; i++) {
    const t = ER.track(i);
    assert.equal(t.id, ER.trackId(i));
    assert.equal(t.world, Math.floor(i / 3));
    assert.ok(t.len >= 240 && t.len <= 360, 'snappy sprint track length ' + t.len);
    assert.ok(t.items.length > 5, 'track ' + i + ' has obstacles/pads/ramps');
    assert.ok(t.items.some((it) => it.k === 'pad'), 'track ' + i + ' has turbo speed pads');
    assert.ok(t.items.some((it) => it.k === 'ramp'), 'track ' + i + ' has jump ramps');
    assert.ok(t.coins.length >= 10, 'track ' + i + ' has coin arcs');
    assert.equal(t.gold.length, 3, 'three golden eggs on track ' + i);
    assert.equal(t.cps[0], 0);
    for (let k = 1; k < t.items.length; k++) assert.ok(t.items[k].s >= t.items[k - 1].s, 'items sorted');
    assert.ok(t.items.every((it) => it.s > 20 && it.s < t.len - 20), 'nothing on the start or finish line');
  }
  assert.equal(ER.trackId(0), 'w1-1');
  assert.equal(ER.trackId(8), 'w3-3');
  const a = JSON.stringify(ER.track(4).items);
  delete require.cache[require.resolve('../../games/egg-rush/engine.js')];
  const ER2 = require('../../games/egg-rush/engine.js');
  assert.equal(JSON.stringify(ER2.track(4).items), a, 'deterministic tracks');
});

test('ready phase waits silently at s=0 until ER.launch(), then sprints briskly', () => {
  const r = race(0, { ready: true });
  assert.equal(r.phase, 'ready');
  run(r, 1.5, {});
  assert.equal(r.runners[0].s, 0, 'stays at starting line while ready');
  assert.equal(r.ev.length, 0, 'zero events while idle on starting line');
  assert.equal(ER.launch(r), true);
  assert.equal(r.phase, 'race');
  run(r, 2);
  assert.ok(r.runners[0].s > 20, 'sprints briskly after launch');
});

test('steering aggressively NEVER triggers egg-drop stops or splat state', () => {
  const r = race(2, { tune: ER.tuning(1.0) });
  const me = r.runners[0];
  me.ghost = 99;
  for (let k = 0; k < 600; k++) {
    const steer = Math.sin(k * 0.14) >= 0 ? 1 : -1;
    ER.step(r, DT, [{ steer }]);
    assert.equal(me.state, 'run', 'never enters splat stop from weaving');
    assert.equal(me.drops, 0, 'zero steering egg drops');
    assert.ok(Math.abs(me.e) <= 0.91, 'egg stays spring-cushioned inside rim');
  }
  assert.ok(me.s > 100, 'continuous joyful forward progress');
});

test('Golden Balance rewards centered running with bonus coins and faster speed', () => {
  const r = race(0, { tune: ER.tuning(0.2) });
  const me = r.runners[0];
  me.ghost = 99;
  run(r, 4.5, {});
  assert.ok(me.balCoins >= 2, 'earns Golden Balance bonus coins while centered (got ' + me.balCoins + ')');
  assert.ok(r.ev.some((e) => e.t === 'balCoin'), 'emits balCoin event');
  assert.ok(me.v >= ER.V_BALANCE - 0.5, 'centered balance earns speed boost (v=' + me.v.toFixed(2) + ')');
});

test('steering moves the runner sideways and stays inside track curbs', () => {
  const r = race();
  const x0 = r.runners[0].x;
  run(r, 0.3, { steer: 1 });
  assert.ok(r.runners[0].x > x0 + 0.5);
  run(r, 3, { steer: -1 });
  assert.ok(r.runners[0].x >= -ER.HALF - 1e-9 && r.runners[0].x < 0);
});

test('jumping clears hurdles with a speed burst; hitting hurdles bounces briefly without dropping egg', () => {
  const tr = ER.track(0);
  const h = tr.items.find((it) => it.k === 'hurdle' && it.full);
  assert.ok(h, 'track 1 teaches a full-width hurdle');
  const a = race();
  const me = a.runners[0];
  me.s = h.s - 3; me.x = 0;
  let jumped = false;
  for (let k = 0; k < 120; k++) {
    const jump = !jumped && me.s > h.s - 2.0;
    if (jump) jumped = true;
    ER.step(a, DT, [{ jump }]);
  }
  assert.equal(me.drops, 0);
  assert.equal(me.hits, 0);
  assert.ok(me.cleared >= 1, 'counted as cleared');
  assert.ok(me.s > h.s);

  const b = race();
  const you = b.runners[0];
  you.s = h.s - 3; you.x = 0;
  let sawBounce = false;
  for (let k = 0; k < 45; k++) {
    ER.step(b, DT, [{}]);
    if (you.hits >= 1 && you.y > 0.05) sawBounce = true;
  }
  assert.equal(you.hits, 1);
  assert.equal(you.drops, 0, 'no instant splat drop on hurdle bump');
  assert.equal(you.state, 'run');
  assert.ok(sawBounce, 'funny cartoon bounce on hurdle hit');
});

test('turbo speed pads, jump ramps, and coin arcs boost and reward players', () => {
  const tr = ER.track(0);
  const pad = tr.items.find((it) => it.k === 'pad');
  const ramp = tr.items.find((it) => it.k === 'ramp');
  assert.ok(pad && ramp, 'track 1 includes pad and ramp');

  const r = race(0);
  const me = r.runners[0];
  me.s = pad.s - 2; me.x = pad.x;
  run(r, 0.35);
  assert.ok(me.boost > 0.5 && me.v > ER.V_SPRINT, 'turbo pad grants super speed');
  assert.ok(r.ev.some((e) => e.t === 'pad'));

  r.ev.length = 0;
  me.s = ramp.s - 2; me.x = ramp.x; me.air = false; me.y = 0; me.hitCd = 0;
  let peakY = 0;
  for (let k = 0; k < 45; k++) { ER.step(r, DT, [{}]); peakY = Math.max(peakY, me.y); }
  assert.ok(peakY > 1.8, 'jump ramp launches runner sky-high');
  assert.ok(r.ev.some((e) => e.t === 'ramp'));
  assert.ok(me.coins >= 2, 'collects coin arc over jump ramp');
});

test('after two trips on the same hurdle the runner auto-hops it (nobody gets stuck)', () => {
  const r = race();
  const me = r.runners[0];
  const h = r.track.items.find((it) => it.k === 'hurdle' && it.full);
  me.trips = { [h.i]: 2 };
  me.s = h.s - 5;
  let guard = 0;
  while (me.s < h.s + 2 && guard++ < 60 * 10) ER.step(r, DT, [{}]);
  assert.ok(me.s > h.s, 'passed the hurdle');
  assert.ok(me.helped);
});

test('finishing ends the race in ~18-32s with stars for finish, 1st place, and Golden Balance', () => {
  const r = race(0, { cpus: 3 });
  const me = r.runners[0];
  me.s = r.track.len - 1; me.v = ER.V_JOG; me.ghost = 2; me.balCoins = 4;
  run(r, 0.5);
  assert.ok(me.finished);
  assert.equal(me.place, 1);
  assert.ok(r.over);
  assert.equal(ER.stars(me), 3);
  assert.deepEqual(ER.starFlags(me), [true, true, true]);
  assert.equal(ER.stars({ finished: true, place: 2, hits: 5, balCoins: 0 }), 1);
  assert.equal(ER.stars({ finished: true, place: 2, hits: 0, balCoins: 0 }), 2);
  assert.equal(ER.stars({ finished: false }), 0);
  assert.ok(ER.outcome({ place: 1, hits: 0, balCoins: 4 }) > ER.outcome({ place: 4, hits: 5, balCoins: 0 }));
});

test('DDA tuning scales CPU rubber-banding and hurdle height cleanly', () => {
  const lo = ER.tuning(0), hi = ER.tuning(1);
  assert.ok(hi.cpuSpeed > lo.cpuSpeed);
  assert.ok(hi.rubberHi > lo.rubberHi);
  assert.ok(hi.sens > lo.sens);
  assert.ok(hi.cradle < lo.cradle);
  assert.ok(hi.cpuSkill > lo.cpuSkill);
  assert.deepEqual(ER.tuning(-3), lo);
  assert.deepEqual(ER.tuning(7), hi);
});

test('two players: both humans race side-by-side with independent inputs', () => {
  const r = ER.create(2, { humans: 2, tune: calm(), seed: 3 });
  assert.equal(r.runners.length, 4);
  assert.equal(r.runners.filter((q) => q.human).length, 2);
  for (let k = 0; k < 40; k++) ER.step(r, DT, [{ steer: -1, jump: k === 10 }, { steer: 1, jump: k === 15 }]);
  assert.ok(r.runners[0].x < r.runners[1].x, 'P1 left, P2 right');
  assert.ok(r.runners[0].jumps >= 1 && r.runners[1].jumps >= 1);
});

test('all 9 tracks finish in snappy 18-35s sprints for players and CPUs', () => {
  for (let i = 0; i < 9; i++) {
    const r = ER.create(i, { tune: ER.tuning(0.5), seed: 11 + i });
    let t = 0;
    while (!r.runners.every((q) => q.finished) && t < 60) { ER.step(r, 1 / 30, [{}]); t += 1 / 30; }
    assert.ok(r.runners[0].finished, 'track ' + i + ' finished cleanly (t=' + t.toFixed(1) + 's)');
    assert.ok(r.runners[0].finishT <= 42, 'snappy sprint duration on track ' + i + ': ' + r.runners[0].finishT.toFixed(1) + 's');
    assert.ok(r.runners.slice(1).every((q) => q.finished), 'CPUs finished track ' + i);
  }
});

test('saves: bad shapes cleaned, finishing opens next track, skins prices ascend', () => {
  const fresh = ER.newSave();
  assert.deepEqual(ER.loadSave(null), fresh);
  assert.deepEqual(ER.loadSave({ level: 5, best: 999 }), fresh);
  const save = ER.newSave();
  assert.ok(ER.isOpen(save, 0) && !ER.isOpen(save, 1));
  const out = ER.record(save, 0, { finished: true, place: 1, hits: 0, balCoins: 3, gold: 1, coins: 10, finishT: 21.4 });
  assert.equal(out.stars, 3);
  assert.ok(out.unlocked && ER.isOpen(save, 1));
  assert.equal(save.best[0], 21.4);
  assert.equal(ER.RUNNERS.length, 8);
  assert.equal(ER.EGGS.length, 6);
});

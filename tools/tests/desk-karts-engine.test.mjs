// Desk Karts 3D (3-Lane Desk Dash Kart) pure Node engine tests.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const enginePath = path.join(repo, 'games/desk-karts/engine.js');
const engineSource = fs.readFileSync(enginePath, 'utf8');
const require = createRequire(import.meta.url);
const DK = require(enginePath);

const DT = 1 / 60;
const ARABIC = /^[\u0600-\u06FF0-9\s!·\-]+$/;

function step(w, inputs = []) {
  w.ev.length = 0;
  DK.step(w, DT, inputs);
  return w.ev.slice();
}

test('engine is pure UMD: works in Node and browser sandbox, zero Kit/DOM/timers/Math.random/localStorage', () => {
  assert.ok(DK && DK.buildTrack && DK.create && DK.step);
  const sandbox = { window: {} };
  vm.runInNewContext(engineSource, sandbox);
  assert.ok(sandbox.window.DeskKartsEngine && sandbox.window.DeskKartsEngine.TRACKS.length === 3);

  assert.doesNotMatch(engineSource, /\bKit\b/);
  const stripped = engineSource.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
  assert.doesNotMatch(stripped, /\bdocument\b|setTimeout|setInterval|requestAnimationFrame|Math\.random|localStorage/);
});

test('3 colorful school-desk worlds with 100% Arabic labels, 1-lap sprints, and zero self-intersection', () => {
  assert.equal(DK.TRACKS.length, 3);
  assert.equal(DK.LAPS, 1);
  assert.deepEqual(DK.LANES, [-1, 0, 1]);
  for (const b of DK.BODIES) assert.match(b.name, ARABIC);
  for (const p of DK.PAINTS) assert.match(p.name, ARABIC);
  for (const it of Object.values(DK.ITEMS)) assert.match(it.name, ARABIC);

  for (let idx = 0; idx < DK.TRACKS.length; idx++) {
    const L = DK.buildTrack(idx);
    assert.equal(L.id, `1-${idx + 1}`);
    assert.match(L.name, ARABIC);
    assert.ok(L.len > 700, `${L.id} length reasonable (${L.len.toFixed(1)})`);
    assert.ok(L.boosts.length >= 6);
    assert.ok(L.ramps.length >= 2);
    assert.ok(L.erasers.length >= 5);
    assert.ok(L.itemSpawns.length >= 12);

    const N = L.samples.length;
    const minClear = L.hw * 2 + 8;
    for (let i = 0; i < N; i += 2) {
      for (let j = i + 26; j < N; j += 2) {
        if (Math.min(j - i, N - (j - i)) < 26) continue;
        const d = Math.hypot(L.samples[i].x - L.samples[j].x, L.samples[i].z - L.samples[j].z);
        assert.ok(d >= minClear, `${L.id} non-overlapping clearance ${d.toFixed(1)} >= ${minClear}`);
      }
    }
  }
});

test('starting grid holds p1Dist===0 silently until first real input; 3-lane switching and empty-slot turbo dash work', () => {
  const w = DK.create({ track: 0, seed: 77 });
  assert.equal(w.started, false);
  assert.equal(w.p1Dist, 0);
  assert.equal(w.time, 0);
  for (let i = 0; i < 60; i++) {
    const ev = step(w, []);
    assert.equal(ev.length, 0, 'zero events while waiting on starting grid');
  }
  assert.equal(w.started, false);
  assert.equal(w.p1Dist, 0);

  // Lane right launches immediately & shifts lane 0 -> 1
  const goEv = step(w, [{ laneDelta: 1 }]);
  assert.equal(w.started, true);
  assert.ok(goEv.some(e => e.type === 'go'));
  assert.equal(w.karts[0].lane, 1);
  assert.equal(w.laneSwitches, 1);

  // Action with empty slot triggers short Turbo Dash!
  const dashEv = step(w, [{ action: true }]);
  assert.ok(dashEv.some(e => e.type === 'dash' && e.kart === 0), 'empty-slot action fires Turbo Dash');
  assert.ok(w.karts[0].boostT > 0.4 && w.karts[0].dashCd > 1.5);
});

test('Auto-Drift automatically builds sparks around sweeping curves and pops Corner Exit Mini-Turbo without Shift', () => {
  const w = DK.create({ track: 0, seed: 55 });
  step(w, [{ start: true }]);
  let sawDrift = false, sawCharge = false, sawBoost = false;
  for (let i = 0; i < 60 * 18; i++) {
    const ev = step(w, [{}]);
    if (w.karts[0].drifting) sawDrift = true;
    if (ev.some(e => e.type === 'driftCharge' && e.kart === 0)) sawCharge = true;
    if (ev.some(e => e.type === 'driftBoost' && e.kart === 0)) sawBoost = true;
  }
  assert.ok(sawDrift && sawCharge && sawBoost, 'auto-drift engages, charges sparks, and triggers mini-turbo automatically');
});

test('homing paper-plane tracks rival ahead; textbook jump ramps, erasers, ink spills & shields all work', () => {
  const w = DK.create({ track: 0, seed: 123 });
  w.started = true;
  const p1 = w.karts[0], rival = w.karts[1];

  // Homing paper-plane locks onto rival ahead
  p1.s = 20; p1.dist = 20; p1.lane = -1; p1.off = -DK.LANE_W;
  rival.s = 40; rival.dist = 40; rival.lane = 1; rival.off = DK.LANE_W; rival.shieldT = 0; rival.invulnT = 0;
  w.karts[2].dist = 2; w.karts[3].dist = 2;
  p1.item = 'plane';
  const fireEv = step(w, [{ action: true }]);
  assert.ok(fireEv.some(e => e.type === 'planeFire' && e.kart === 0));
  let hit = false;
  for (let i = 0; i < 120 && !hit; i++) {
    if (step(w, [{}]).some(e => e.type === 'missileHit' && e.attacker === 0)) hit = true;
  }
  assert.equal(hit, true, 'homing paper-plane curves across lanes and strikes rival');

  // Jump ramp launches kart airborne
  const rm = w.L.ramps[0];
  p1.s = rm.s; p1.lane = rm.lane; p1.off = rm.off; p1.airborne = false; p1.y = 0;
  const jEv = step(w, [{}]);
  assert.ok(jEv.some(e => e.type === 'jump' && e.kart === 0) && p1.airborne);

  // Shield protects against ink spill
  p1.item = 'shield'; p1.airborne = false; p1.y = 0; p1.invulnT = 0; p1.spinT = 0;
  step(w, [{ action: true }]);
  assert.ok(p1.shieldT > 4.0);
  const ik = w.inks[0];
  p1.s = ik.s; p1.lane = ik.lane; p1.off = DK.LANE_OFFS[ik.lane + 1]; p1.x = ik.x; p1.z = ik.z;
  p1.airborne = false; p1.y = 0; p1.vy = 0;
  const shEv = step(w, [{}]);
  assert.ok(shEv.some(e => e.type === 'shieldBlock' && e.kart === 0));
  assert.equal(p1.spinT, 0);
});

test('all 3 tracks finish cleanly in ~25-36s 1-lap sprints and forgiving DDA (0.78) is winnable', () => {
  for (let t = 0; t < DK.TRACKS.length; t++) {
    const w = DK.create({ track: t, aiPace: 0.78, seed: 300 + t });
    let summary = null;
    for (let f = 0; f < 60 * 45 && !w.finished; f++) {
      // Simple smart lane switching to dodge obstacles ahead & dash on cooldown
      const k = w.karts[0];
      let targetLane = k.lane;
      for (const er of w.erasers) {
        const ds = DK.wrapDelta(er.s - k.s, w.L.len);
        if (ds > 2 && ds < 18 && er.lane === k.lane) targetLane = k.lane === 0 ? 1 : 0;
      }
      const ev = step(w, [{ start: f === 0, targetLane, action: !!k.item || k.dashCd <= 0 }]);
      const over = ev.find(e => e.type === 'raceOver');
      if (over) summary = over.summary;
    }
    assert.ok(w.finished && summary, `track ${DK.TRACKS[t].id} finished`);
    assert.ok(summary.time >= 20 && summary.time <= 40, `crisp sprint time (${summary.time}s)`);
    assert.equal(summary.place, 1, `forgiving DDA lets active player win ${DK.TRACKS[t].id}`);
    assert.equal(summary.stars, 3);
  }
});

test('2P same-camera tether keeps both players together and v4 garage save persists cleanly', () => {
  const w = DK.create({ track: 0, duo: true, seed: 88 });
  step(w, [{ start: true }, {}]);
  w.karts[0].dist += 30;
  w.karts[0].s = DK.wrapS(w.L.len, w.karts[0].dist);
  const ev = step(w, [{}, {}]);
  assert.ok(ev.some(e => e.type === 'warp' && e.kart === 1), 'trailing 2P kart warps cleanly into same camera');
  assert.ok(Math.abs(w.karts[0].dist - w.karts[1].dist) < 12);

  const migrated = DK.loadSave({ v: 3, coins: 999 });
  assert.equal(migrated.v, 4);
  assert.equal(migrated.coins, 0);
  assert.equal(migrated.tracks.length, 3);
  migrated.coins = 100;
  assert.equal(DK.buyBody(migrated, 1), true);
  assert.equal(migrated.coins, 50);
  assert.equal(DK.buyPaint(migrated, 2), true);
  assert.equal(migrated.coins, 20);
  const meta = DK.applyResult(migrated, 0, { place: 1, stars: 3, score: 1600, coinsEarned: 60, time: 30.2 });
  assert.equal(meta.newBest, true);
  assert.deepEqual(DK.loadSave(JSON.parse(JSON.stringify(migrated))), migrated);
});

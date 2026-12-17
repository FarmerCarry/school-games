// نفق السرعة rules: zones that speed up forever, rows the ship can always reach in time,
// a gentle start, close calls and Overdrive, the shield, the magnet and the golden boost,
// warp starts, missions, and saves from the old game.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const TB = require('../../games/tunnel-blitz/engine.js');

function fly(st, seconds, steer = s => TB.pilot(s)) {
  const ev = {};
  for (let t = 0; t < seconds && st.alive; t += 1 / 60) {
    TB.step(st, 1 / 60, steer(st));
    for (const e of st.ev) ev[e.type] = (ev[e.type] || 0) + 1;
    st.ev.length = 0;
  }
  return ev;
}

test('zones speed up, follow each other without gaps, and never run out', () => {
  for (let k = 1; k < 40; k++) {
    const a = TB.zone(k), b = TB.zone(k + 1);
    assert.equal(b.start, a.start + a.len);
    assert.ok(b.v >= a.v);
    assert.equal(a.len, a.v * TB.ZONE_S);
  }
  assert.equal(TB.zone(1).v, 16);
  assert.ok(TB.zone(1500).v <= 46);
  assert.equal(TB.zoneAt(TB.zone(7).start + 1), 7);
});

test('every row can be reached: a steady pilot flies two minutes at every difficulty', () => {
  for (const dial of [0, 0.5, 1]) {
    for (let seed = 1; seed <= 6; seed++) {
      const st = TB.create({ seed, dial });
      st.shield = false;
      fly(st, 120, s => { s.shield = false; return TB.pilot(s); });
      assert.ok(st.zone >= 8, `dial ${dial} seed ${seed} reached zone ${st.zone}`);
    }
  }
});

test('the start is gentle, and flying straight ahead soon ends the run', () => {
  let total = 0;
  for (let seed = 1; seed <= 10; seed++) {
    const st = TB.create({ seed });
    fly(st, 3, () => 0);
    assert.ok(st.alive, 'nobody crashes in the first three seconds');
    fly(st, 60, () => 0);
    assert.equal(st.alive, false, 'a ship that never steers crashes');
    total += st.t;
  }
  assert.ok(total / 10 < 20, 'without steering a run lasts ' + (total / 10).toFixed(1) + ' s');
});

test('the dial widens the gaps for beginners', () => {
  const easy = TB.params(3, 0), hard = TB.params(3, 1);
  assert.ok(easy.gapW > hard.gapW);
  assert.ok(easy.rowT > hard.rowT);
  assert.ok(easy.react > hard.react);
});

test('three close calls light Overdrive, which smashes rows and doubles orbs', () => {
  const st = TB.create({ seed: 3 });
  st.rows.length = 0; st.items.length = 0;
  const row = (d, a0, a1) => st.rows.push({ d, len: 0.7, a0, a1, rIn: 0.2, spin: 0, swing: 0, phase: 0, row: d, alt: false, kind: 'block', minGap: 9, done: false, smashed: 0 });
  const th = TB.shipAngle(st);
  // three rows whose edge passes just beside the ship
  for (let i = 0; i < 3; i++) row(st.D + 4 + i * 4, th + TB.HIT + 0.1, th + 2);
  st.gen.d = st.D + 1e6; // no more rows
  const ev = fly(st, 1.5, () => 0);
  assert.equal(ev.close, 3);
  assert.equal(ev.over, 1);
  assert.ok(st.overT > 0);
  assert.equal(st.bonus, 15);
  // a row straight ahead is smashed, not a crash
  row(st.D + 3, th - 0.5, th + 0.5);
  st.items.push({ d: st.D + 3.5, a: th, kind: 'orb', taken: false });
  const ev2 = fly(st, 0.6, () => 0);
  assert.ok(st.alive);
  assert.equal(ev2.smash, 1);
  assert.equal(st.orbs, 2, 'orbs count double');
});

test('a shield saves one crash; the magnet pulls orbs; the golden arrow boosts', () => {
  const st = TB.create({ seed: 4 });
  st.rows.length = 0; st.items.length = 0; st.gen.d = st.D + 1e6;
  const th = TB.shipAngle(st);
  st.items.push({ d: st.D + 2, a: th, kind: 'shield', taken: false });
  fly(st, 0.3, () => 0);
  assert.ok(st.shield);
  st.rows.push({ d: st.D + 3, len: 0.7, a0: th - 0.4, a1: th + 0.4, rIn: 0.2, spin: 0, swing: 0, phase: 0, row: 99, alt: false, kind: 'block', minGap: 9, done: false, smashed: 0 });
  const ev = fly(st, 0.6, () => 0);
  assert.ok(st.alive);
  assert.equal(ev.shieldBreak, 1);
  assert.equal(st.shield, false);
  st.items.push({ d: st.D + 2, a: th, kind: 'magnet', taken: false });
  fly(st, 0.3, () => 0);
  assert.ok(st.magnetT > 0);
  st.items.push({ d: st.D + 6, a: th + 0.8, kind: 'orb', taken: false });
  fly(st, 0.8, () => 0);
  assert.equal(st.orbs, 1, 'the magnet pulled an orb from beside the ship');
  const b0 = st.bonus;
  st.items.push({ d: st.D + 2, a: TB.shipAngle(st), kind: 'boost', taken: false });
  fly(st, 0.3, () => 0);
  assert.equal(st.bonus, b0 + 30);
  assert.ok(st.boostT > 0);
});

test('a warp start begins at the zone and counts metres from there', () => {
  const st = TB.create({ seed: 5, zone: 4 });
  assert.equal(st.zone, 4);
  assert.equal(st.D, TB.zone(4).start);
  fly(st, 2);
  assert.ok(st.score > 0 && st.score < 120, 'score ' + st.score);
});

test('saves from the old game keep the record, orbs, ships, tunnels and missions', () => {
  const s = TB.loadSave({ best: 777, bestZone: 6, orbs: 321, ships: ['blitz', 'bee', 'nope'], tunnels: ['grid', 'lava'], ship: 'bee', tunnel: 'lava', mdone: [1, 1, 0, 1], runs: 9 });
  assert.equal(s.best, 777); assert.equal(s.bestZone, 6); assert.equal(s.orbs, 321);
  assert.deepEqual(s.ships, ['blitz', 'bee']); assert.deepEqual(s.styles, ['grid', 'lava']);
  assert.equal(s.ship, 'bee'); assert.equal(s.style, 'lava');
  assert.equal(s.coach, true, 'old players skip the coach');
  assert.deepEqual(TB.activeMissions(s), [2, 4, 5]);
  const bad = TB.loadSave({ best: -3, orbs: 'x', ship: 'gold', ships: 'all' });
  assert.equal(bad.best, 0); assert.equal(bad.orbs, 0); assert.equal(bad.ship, 'blitz');
  assert.deepEqual(TB.loadSave(null), TB.newSave());
});

test('missions read the run and the save', () => {
  const s = TB.newSave();
  const m = k => TB.MISSIONS.find(x => x.kind === k);
  assert.equal(TB.missionValue(m('dist'), s, { score: 250 }), 250);
  assert.equal(TB.missionValue(m('zone'), Object.assign(s, { bestZone: 3 }), { zone: 2 }), 3);
  assert.equal(TB.missionValue(m('over'), s, { overs: 2 }), 2);
  assert.ok(TB.MISSIONS.every(x => x.reward > 0 && x.n > 0));
});

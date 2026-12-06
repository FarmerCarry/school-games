'use strict';
const assert = require('node:assert/strict');
const P = require('./physics.js');

function runShot(state, yaw, power, waitSec = 0) {
  const events = [];
  if (waitSec > 0) {
    const waitFrames = Math.round(waitSec * 60);
    for (let i = 0; i < waitFrames; i++) P.step(state, P.FIXED_DT);
  }
  const strikeEv = P.shoot(state, yaw, power);
  assert(strikeEv.length === 1 && strikeEv[0].type === 'strike', 'shoot emits strike event');
  events.push(...strikeEv);

  let frames = 0;
  while (state.phase === 'rolling' && frames++ < 1200) {
    const ev = P.step(state, P.FIXED_DT);
    events.push(...ev);
    const b = state.ball;
    assert(Number.isFinite(b.x) && Number.isFinite(b.y) && Number.isFinite(b.z), 'ball position stays finite');
    assert(Number.isFinite(b.vx) && Number.isFinite(b.vy) && Number.isFinite(b.vz), 'ball velocity stays finite');
  }

  assert(state.phase !== 'rolling', 'every shot terminates');
  assert(state.strokeTime <= P.MAX_STROKE_TIME + 0.1, 'shot terminates within max stroke time');
  return events;
}

function playScript(holeIdx, shots, opts) {
  const state = P.createHoleState(holeIdx, opts);
  const allEvents = [];
  for (const [yawSpec, power, waitSec] of shots) {
    if (state.phase === 'holed') break;
    const yaw = yawSpec === 'cup'
      ? Math.atan2(state.hole.cup.z - state.ball.z, state.hole.cup.x - state.ball.x)
      : yawSpec;
    allEvents.push(...runShot(state, yaw, power, waitSec || 0));
  }
  return { state, events: allEvents };
}

/* 1. Course data & schema integrity across all 9 holes */
assert.equal(P.HOLES.length, 9, 'exactly 9 handcrafted holes');
assert.equal(P.SKINS.length, 5, 'exactly 5 ball skins');
assert(P.TOTAL_PAR >= 27 && P.TOTAL_PAR <= 29, 'total par in 27..29: ' + P.TOTAL_PAR);

for (let i = 0; i < P.HOLES.length; i++) {
  const h = P.HOLES[i];
  assert.equal(h.id, i + 1, 'sequential hole id');
  assert(P.ZONES[h.zone], 'valid zone on hole ' + h.id);
  assert.equal(h.maxStrokes, h.par + 4, 'maxStrokes = par + 4 on hole ' + h.id);
  assert.equal(h.stars.length, 3, '3 collectible stars on hole ' + h.id);
  assert.equal(new Set(h.stars.map(s => s.id)).size, 3, 'unique star ids on hole ' + h.id);

  const gTee = P.sampleGround(h, h.tee.x, h.tee.z, h.tee.y + 0.5);
  const gCup = P.sampleGround(h, h.cup.x, h.cup.z, h.cup.y + 0.5);
  assert(gTee && gTee.surface !== 'water', 'tee sits on solid deck on hole ' + h.id);
  assert(gCup && gCup.surface === 'green', 'cup sits on green deck on hole ' + h.id);
  assert(h.tee.x >= h.bounds.minX && h.tee.x <= h.bounds.maxX && h.tee.z >= h.bounds.minZ && h.tee.z <= h.bounds.maxZ, 'tee within bounds');
  assert(h.cup.x >= h.bounds.minX && h.cup.x <= h.bounds.maxX && h.cup.z >= h.bounds.minZ && h.cup.z <= h.bounds.maxZ, 'cup within bounds');
}

/* 2. Every single one of the 9 holes is deterministically solvable in <= par */
const SOLUTIONS = [
  { idx: 0, shots: [[0, 0.76]] },                                // H1: Par 2 -> HIO (1)
  { idx: 1, shots: [[0, 0.90]] },                                // H2: Par 3 -> 45° golden bank HIO (1)
  { idx: 2, shots: [[0, 0.95]] },                                // H3: Par 3 -> Uphill ridge HIO (1)
  { idx: 3, shots: [[-0.22, 0.58], ['cup', 0.35]] },             // H4: Par 3 -> Safe cloud boost Birdie (2)
  { idx: 4, shots: [[0, 0.85, 0], ['cup', 0.30]] },              // H5: Par 3 -> Windmill bridge Birdie (2)
  { idx: 5, shots: [[0.30, 0.62], ['cup', 0.35]] },              // H6: Par 4 -> Express right Eagle (2)
  { idx: 6, shots: [[0, 0.70]] },                                // H7: Par 3 -> Aurora ice double-bank HIO (1)
  { idx: 7, shots: [[-0.20, 0.78], ['cup', 0.52]] },             // H8: Par 3 -> Low-G ramp + UFO Birdie (2)
  { idx: 8, shots: [[0, 0.60], [0, 0.68, 0.5]] }                 // H9: Par 4 -> Space jump + gate + crater Eagle (2)
];

const holeSummary = [];
for (const sol of SOLUTIONS) {
  const a = playScript(sol.idx, sol.shots);
  const b = playScript(sol.idx, sol.shots);
  assert.equal(a.state.phase, 'holed', `Hole ${sol.idx + 1} must be holed`);
  assert.equal(a.state.ball.inCup, true, `Hole ${sol.idx + 1} ball enters cup`);
  assert(!a.state.maxedOut, `Hole ${sol.idx + 1} not maxed out`);
  assert(a.state.strokes <= a.state.hole.par, `Hole ${sol.idx + 1} solved in <= par (${a.state.strokes}/${a.state.hole.par})`);
  assert.deepEqual(b.state.ball, a.state.ball, `Hole ${sol.idx + 1} strictly deterministic`);
  assert.deepEqual(b.state.result, a.state.result, `Hole ${sol.idx + 1} result deterministic`);
  assert(a.state.result.stars >= 2 && a.state.result.coins > 0 && a.state.result.scorePoints >= 100, 'valid hole reward');
  holeSummary.push({ hole: sol.idx + 1, strokes: a.state.strokes, par: a.state.hole.par, stars: a.state.collectedStars.length });
}

/* 3. Wall bank reflection (H2) */
{
  const { state, events } = playScript(1, [[0, 0.78]]);
  assert(events.some(e => e.type === 'wall' && e.mat === 'gold'), 'H2 hits golden bank wall');
  assert(state.ball.z > 5.0, '45° golden wall redirects +X shot cleanly down +Z');
}

/* 4. Slope rollback (H3 uphill ramp rolls backward!) */
{
  const st = P.createHoleState(2);
  P.shoot(st, 0, 0.75);
  let sawRollback = false;
  let f = 0;
  while (st.phase === 'rolling' && f++ < 900) {
    P.step(st, P.FIXED_DT);
    if (st.ball.vx < -0.5) sawRollback = true;
  }
  assert(sawRollback, 'under-hit uphill shot genuinely rolls backward down slope');
  assert.equal(st.phase, 'aim', 'rollback shot settles cleanly');
}

/* 5. Sand heavy drag vs Fairway */
{
  const stSand = P.createHoleState(2);
  stSand.ball.x = 4.2; stSand.ball.z = -2.9; stSand.ball.y = P.BALL_R;
  const evSand = runShot(stSand, 0, 0.50);
  const sandDist = stSand.ball.x - 4.2;

  const stTurf = P.createHoleState(2);
  stTurf.ball.x = 0; stTurf.ball.z = 0; stTurf.ball.y = P.BALL_R;
  runShot(stTurf, 0, 0.50);
  const turfDist = stTurf.ball.x;

  assert(evSand.some(e => e.type === 'sand'), 'sand entry emits sand event');
  assert(sandDist < turfDist * 0.60, `sand drags much harder than fairway (${sandDist.toFixed(2)} vs ${turfDist.toFixed(2)})`);
}

/* 6. Ice ultra-low friction (H7 double bank reaches cup with moderate power) */
{
  const { state, events } = playScript(6, [[0, 0.70]]);
  assert(events.filter(e => e.type === 'wall').length >= 2, 'H7 glides across ice through two banks');
  assert.equal(state.collectedStars.length, 3, 'H7 collects all 3 stars on double-bank line');
  assert.equal(state.ball.inCup, true, 'H7 sinks double-bank hole-in-one');
}

/* 7. Boost pad airborne jump across sky void (H4) */
{
  const st = P.createHoleState(3);
  P.shoot(st, 0.10, 0.58);
  let sawBoost = false, sawAirOverVoid = false;
  let f = 0;
  while (st.phase === 'rolling' && f++ < 900) {
    const ev = P.step(st, P.FIXED_DT);
    if (ev.some(e => e.type === 'boost')) sawBoost = true;
    if (!st.ball.grounded && P.sampleGround(st.hole, st.ball.x, st.ball.z, st.ball.y) === null) {
      sawAirOverVoid = true;
    }
  }
  assert(sawBoost, 'H4 boost pad triggers');
  assert(sawAirOverVoid, 'H4 ball flies airborne across sky void');
  assert(st.ball.x > 17.5, 'H4 ball lands on Island 2');
}

/* 8. UFO Radial Bumper bounce + Low-G ramp jump (H8) */
{
  const st = P.createHoleState(7);
  const ev = runShot(st, 0, 0.82);
  assert(ev.some(e => e.type === 'bumper' && e.kind === 'ufo'), 'H8 hits UFO radial bumper');
  assert.equal(st.oobCount, 0, 'H8 UFO rebound stays safely on deck');
}

/* 9. Moving Windmill Gate deterministic blocking vs passing (H5) */
{
  const blocked = playScript(4, [[0, 0.82, 0.8]]);
  assert(blocked.events.some(e => e.type === 'gate' && e.kind === 'windmill'), 'H5 gate blocks closed timing');
  const clear = playScript(4, [[0, 0.82, 0.0]]);
  assert(!clear.events.some(e => e.type === 'gate'), 'H5 open timing passes bridge cleanly');
  const pSlow = P.getGatePos(P.HOLES[4].gates[0], 1.0, 0.8);
  const pFast = P.getGatePos(P.HOLES[4].gates[0], 1.0, 1.2);
  assert.notEqual(pSlow.z, pFast.z, 'getGatePos responds to gateScale');
}

/* 10. Water OOB & Fall OOB penalty (+1 stroke & clean lastSafe restore) */
{
  /* Water OOB on H5 */
  const stW = P.createHoleState(4);
  stW.ball.x = 8.5; stW.ball.z = 2.8; stW.ball.y = P.BALL_R;
  const evW = runShot(stW, 0, 0.40);
  assert(evW.some(e => e.type === 'oob' && e.reason === 'water'), 'water emits oob:water');
  assert.equal(stW.strokes, 2, 'water adds +1 penalty stroke');
  assert.equal(stW.oobCount, 1, 'tracks oobCount');
  assert.equal(stW.phase, 'aim', 'restores to aim phase');
  assert.equal(stW.ball.x, 8.5, 'restores ball to lastSafe X');

  /* Void Fall OOB on H4 */
  const stF = P.createHoleState(3);
  const evF = runShot(stF, 0.28, 0.72); // Aimed cleanly past boost pads off the cliff edge
  assert(evF.some(e => e.type === 'oob' && e.reason === 'fall'), 'sky void emits oob:fall');
  assert.equal(stF.strokes, 2, 'void fall adds +1 penalty stroke');
  assert.equal(stF.ball.x, stF.hole.tee.x, 'restores ball to tee lastSafe');
}

/* 11. High-speed Lip-Out vs Forgiving Cup Capture */
{
  const stFast = P.createHoleState(0);
  stFast.ball.x = 14.5; stFast.ball.z = 0.12; stFast.ball.y = 0.01 + P.BALL_R;
  const evFast = runShot(stFast, 0, 0.92);
  assert(evFast.some(e => e.type === 'lipout'), 'over-hit cup shot triggers lip-out');
  assert.equal(stFast.ball.inCup, false, 'lip-out does not drop into cup');

  const stSoft = P.createHoleState(0);
  stSoft.ball.x = 14.5; stSoft.ball.z = 0.12; stSoft.ball.y = 0.01 + P.BALL_R;
  const evSoft = runShot(stSoft, 0, 0.36);
  assert(evSoft.some(e => e.type === 'cup'), 'controlled putt captures cup');
  assert.equal(stSoft.ball.inCup, true, 'ball sits in cup');
}

/* 12. maxStrokes anti-softlock */
{
  const stMax = P.createHoleState(0);
  while (stMax.phase === 'aim') {
    runShot(stMax, Math.PI, 0.15); // tiny shots away from cup
  }
  assert.equal(stMax.phase, 'holed', 'reaches holed cleanly at maxStrokes');
  assert.equal(stMax.maxedOut, true, 'marks maxedOut');
  assert.equal(stMax.strokes, stMax.hole.maxStrokes, 'stops exactly at maxStrokes');
  assert.equal(stMax.result.stars, 0, 'maxedOut awards 0 stars');
}

/* 13. predictTrajectory accuracy & zero side effects + DDA previewScale */
{
  const st = P.createHoleState(1);
  const before = JSON.stringify({ ball: st.ball, holeTime: st.holeTime, strokes: st.strokes, stars: st.collectedStars });
  const pred = P.predictTrajectory(st, 0, 0.90, 28);
  const after = JSON.stringify({ ball: st.ball, holeTime: st.holeTime, strokes: st.strokes, stars: st.collectedStars });
  assert.equal(after, before, 'predictTrajectory never mutates state');
  assert(pred.points.length >= 8, 'predictTrajectory produces dotted path');
  assert.equal(pred.bounced, true, 'H2 preview detects golden wall bank');
  assert(pred.landing && typeof pred.landing.surface === 'string', 'predictTrajectory returns landing');

  const stEasy = P.createHoleState(0, { dda: { previewScale: 1.25 } });
  const stHard = P.createHoleState(0, { dda: { previewScale: 0.70 } });
  assert(P.predictTrajectory(stEasy, 0, 0.75, 24).points.length > P.predictTrajectory(stHard, 0, 0.75, 24).points.length, 'DDA previewScale adjusts arc length');
}

/* 14. Save sanitization & Skin economy */
{
  const legacyV3 = P.sanitizeSave({ v: 3, coins: 9999, bestDist: 2000, upgrades: { power: 10 }, skin: 'star' });
  assert.deepEqual(legacyV3, P.defaultSave(), 'legacy v3 save resets cleanly to v4');

  const dirty = P.sanitizeSave({
    v: P.VERSION,
    coins: -42,
    skin: 'hacked',
    skins: ['fireball', 'bogus', 'fireball'],
    bestStrokes: { '1': 1, '2': 99, '9': 3, '99': 2 },
    bestStars: { '1': 5, '9': -1 },
    collectedStars: { '1': ['h1s1', 'h1s1', 'fake'] }
  });
  assert.equal(dirty.coins, 0);
  assert.equal(dirty.skin, 'classic');
  assert.deepEqual(dirty.skins, ['classic', 'fireball']);
  assert.deepEqual(dirty.bestStrokes, { '1': 1, '9': 3 });
  assert.deepEqual(dirty.bestStars, { '1': 3, '9': 0 });
  assert.deepEqual(dirty.collectedStars, { '1': ['h1s1'] });
  assert.equal(dirty.completedHoles, 2);
  assert.deepEqual(P.sanitizeSave(dirty), dirty, 'sanitizeSave is idempotent');

  const poor = P.buySkin(P.defaultSave(), 'fireball');
  assert.equal(poor.ok, false);
  assert.equal(poor.reason, 'coins');

  const richSave = Object.assign(P.defaultSave(), { coins: 200 });
  const bought = P.buySkin(richSave, 'fireball');
  assert.equal(bought.ok, true);
  assert.equal(bought.save.coins, 80);
  assert.equal(bought.save.skin, 'fireball');
  assert.equal(richSave.coins, 200, 'buySkin does not mutate input');

  const badSel = P.selectSkin(bought.save, 'star');
  assert.equal(badSel.ok, false);
  const okSel = P.selectSkin(bought.save, 'classic');
  assert.equal(okSel.ok, true);
  assert.equal(okSel.save.skin, 'classic');
}

console.log(JSON.stringify({
  status: 'PASS',
  holes: P.HOLES.length,
  totalPar: P.TOTAL_PAR,
  solved: holeSummary
}));

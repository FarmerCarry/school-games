import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const E = require('../../games/penalty-cup/engine.js');

const ARABIC_INDIC_DIGITS = /[\u0660-\u0669\u06F0-\u06F9]/;

function stepUntil(sim, predicate, maxSeconds = 6.0, dt = 1 / 60) {
  const events = [];
  const maxSteps = Math.ceil(maxSeconds / dt);
  for (let i = 0; i < maxSteps; i++) {
    const st = sim.step(dt);
    events.push(...sim.drainEvents());
    if (predicate(st, events)) return { state: st, events };
  }
  return { state: sim.getState(), events };
}

function stepThroughKeepTurn(sim, opts = {}) {
  const { moveToBall = true, triggerParry = false, missOffset = 0, parryOffset = 0 } = opts;
  const collected = [];
  const dt = 1 / 60;
  let parried = false;
  for (let i = 0; i < 400; i++) {
    const st = sim.step(dt);
    collected.push(...sim.drainEvents());
    if (st.phase === 'telegraph') {
      if (moveToBall) {
        sim.setGloves({
          gx: E.clamp(st.telegraph.shownGx + parryOffset, -1.08, 1.08),
          gy: E.clamp(st.telegraph.shownGy, 0.06, 1.05)
        });
      } else {
        const awayX = st.telegraph.shownGx >= 0 ? -0.95 : 0.95;
        sim.setGloves({ gx: awayX + missOffset, gy: 0.12 });
      }
    } else if (st.phase === 'flight' && st.turnRole === 'keep') {
      if (moveToBall && triggerParry && !parried && st.ball.z <= 0.30) {
        sim.parry();
        parried = true;
      }
    } else if (st.phase === 'aim' || st.phase === 'over') {
      return { state: st, events: collected };
    }
  }
  return { state: sim.getState(), events: collected };
}

test('PenaltyCupEngine exports ZONES, 5 ROUNDS, 6 GLOVE_SKINS, helpers, and Western-digit Arabic strings', () => {
  assert.equal(globalThis.PenaltyCupEngine, E);
  assert.equal(E.ZONES.length, 6);
  const expectedCoords = [
    [-0.78, 0.78],
    [0, 0.78],
    [0.78, 0.78],
    [-0.78, 0.24],
    [0, 0.24],
    [0.78, 0.24]
  ];
  for (let z = 0; z < 6; z++) {
    const c = E.zoneToCoord(z);
    assert.equal(c.gx, expectedCoords[z][0]);
    assert.equal(c.gy, expectedCoords[z][1]);
    assert.equal(E.coordToZone(c.gx, c.gy), z);
    assert.doesNotMatch(E.ZONES[z].label, ARABIC_INDIC_DIGITS);
  }

  assert.equal(E.ROUNDS.length, 5);
  assert.deepEqual(E.ROUNDS.map(r => r.id), ['c1', 'c2', 'c3', 'c4', 'c5']);
  assert.deepEqual(E.ROUNDS.map(r => r.mascot), ['tiger', 'pirate', 'ninja', 'mech', 'king']);
  assert.deepEqual(E.ROUNDS.map(r => r.theme), ['school', 'harbor', 'dojo', 'neon', 'final']);
  for (const r of E.ROUNDS) {
    assert.doesNotMatch(r.stageLabel, ARABIC_INDIC_DIGITS);
    assert.doesNotMatch(r.teamName, ARABIC_INDIC_DIGITS);
    assert.equal(r.starThresholds.length, 3);
    assert.ok(r.starThresholds[0] < r.starThresholds[1] && r.starThresholds[1] < r.starThresholds[2]);
  }

  assert.equal(E.GLOVE_SKINS.length, 6);
  assert.deepEqual(E.GLOVE_SKINS.map(g => g.id), ['classic', 'tiger', 'cyber', 'frost', 'lava', 'royal']);
  assert.deepEqual(E.GLOVE_SKINS.map(g => g.cost), [0, 60, 120, 180, 260, 360]);
  for (const g of E.GLOVE_SKINS) {
    assert.doesNotMatch(g.name, ARABIC_INDIC_DIGITS);
    assert.equal(g.colors.length, 3);
  }
});

test('getState exposes the complete locked contract shape', () => {
  const sim = E.create({ seed: 100 });
  const st = sim.startCup(0);
  const topKeys = [
    'mode', 'roundId', 'roundIndex', 'stageLabel', 'teamName', 'mascot', 'theme',
    'turnRole', 'phase', 'time', 'flipAnim', 'score', 'streak', 'bestStreak',
    'superMeter', 'lives', 'maxLives', 'stars', 'starThresholds', 'shots', 'goals',
    'saves', 'goldenCatches', 'coinsCollected', 'shootout', 'aim', 'gloves',
    'telegraph', 'ball', 'keeper', 'striker', 'netHit', 'duo'
  ];
  for (const k of topKeys) {
    assert.ok(k in st, `missing state key ${k}`);
  }
  assert.equal(st.mode, 'cup');
  assert.equal(st.roundId, 'c1');
  assert.equal(st.turnRole, 'strike');
  assert.equal(st.phase, 'aim');
  assert.equal(st.shootout.maxRegulation, 5);
  assert.equal(st.ball.z, 1.0);
  assert.equal(st.duo.active, false);
});

test('timingRing oscillates smoothly during charge, detects sweetSpot <= 0.28, and DDA rescues near-post shots', () => {
  const sim = E.create({ seed: 101 });
  sim.startCup(0);
  sim.setAim({ zone: 2, charging: true });
  assert.equal(sim.getState().aim.timingRing, 1.0);

  // Step ~0.525s (half of 1.05s cycle) -> timingRing approaches 0.0 and sweetSpot is true
  for (let i = 0; i < 31; i++) sim.step(1 / 60);
  const mid = sim.getState().aim;
  assert.ok(mid.timingRing <= 0.28, `timingRing reaches sweet spot at half-cycle (got ${mid.timingRing})`);
  assert.equal(mid.sweetSpot, true);

  // Step another ~0.525s -> timingRing returns near 1.0 and sweetSpot is false
  for (let i = 0; i < 32; i++) sim.step(1 / 60);
  const endCyc = sim.getState().aim;
  assert.ok(endCyc.timingRing >= 0.85, `timingRing returns toward 1.0 after full cycle (got ${endCyc.timingRing})`);
  assert.equal(endCyc.sweetSpot, false);

  // Quick-tap strike without charging still fires cleanly
  const quickSim = E.create({ seed: 102 });
  quickSim.startCup(0);
  const res = quickSim.strike({ zone: 0 });
  assert.equal(res.ok, true);
  assert.equal(res.sweetSpot, false);
  assert.ok(res.speedKmh >= 90);
  assert.equal(quickSim.getState().shots, 1);

  // DDA assist rescues a slightly wide shot (gx = 1.07 -> pulled inside 1.0)
  const noAssist = E.create({ seed: 103 });
  noAssist.startCup(0, { assist: 0 });
  noAssist.strike({ gx: 1.07, gy: 0.72, sweetSpot: false });
  const noAssistEvs = stepUntil(noAssist, st => st.phase === 'celebrate').events;
  assert.ok(noAssistEvs.some(e => e.type === 'postHit'), 'without assist, gx=1.07 hits the post');

  const highAssist = E.create({ seed: 103 });
  highAssist.startCup(0, { assist: 0.9 });
  highAssist.strike({ gx: 1.07, gy: 0.72, sweetSpot: true });
  const assistEvs = stepUntil(highAssist, st => st.phase === 'celebrate').events;
  assert.equal(assistEvs.some(e => e.type === 'postHit'), false, 'high DDA assist rescues near-post shot cleanly');
});

test('postHit, crossbar hit, wide/over miss, and inner sweetSpot post-kiss behave per normalized coordinates', () => {
  // Post clang out (gx = 1.05, sweetSpot = false)
  const postSim = E.create({ seed: 201 });
  postSim.startCup(0);
  postSim.strike({ gx: 1.05, gy: 0.55, sweetSpot: false });
  const postRes = stepUntil(postSim, st => st.phase === 'celebrate');
  const postEv = postRes.events.find(e => e.type === 'postHit');
  assert.ok(postEv && postEv.part === 'right');
  assert.ok(postRes.events.some(e => e.type === 'miss' && e.reason === 'post'));
  assert.equal(postRes.state.ball.hitPost, true);

  // Crossbar clang out (gy = 1.06)
  const barSim = E.create({ seed: 202 });
  barSim.startCup(0);
  barSim.strike({ gx: 0.35, gy: 1.06, sweetSpot: false });
  const barRes = stepUntil(barSim, st => st.phase === 'celebrate');
  assert.ok(barRes.events.some(e => e.type === 'postHit' && e.part === 'crossbar'));
  assert.ok(barRes.events.some(e => e.type === 'miss' && e.reason === 'post'));

  // Wide miss (gx = 1.15)
  const wideSim = E.create({ seed: 203 });
  wideSim.startCup(0);
  wideSim.strike({ gx: 1.15, gy: 0.5, sweetSpot: false });
  const wideRes = stepUntil(wideSim, st => st.phase === 'celebrate');
  assert.ok(wideRes.events.some(e => e.type === 'miss' && e.reason === 'wide'));

  // Over miss (gy = 1.15)
  const overSim = E.create({ seed: 204 });
  overSim.startCup(0);
  overSim.strike({ gx: 0.2, gy: 1.15, sweetSpot: false });
  const overRes = stepUntil(overSim, st => st.phase === 'celebrate');
  assert.ok(overRes.events.some(e => e.type === 'miss' && e.reason === 'over'));

  // Inner sweetSpot post-kiss goal (gx = 1.02, sweetSpot = true)
  const kissSim = E.create({ seed: 205 });
  kissSim.startCup(0);
  kissSim.strike({ gx: 1.02, gy: 0.78, sweetSpot: true });
  const kissRes = stepUntil(kissSim, st => st.phase === 'celebrate');
  assert.ok(kissRes.events.some(e => e.type === 'postHit'));
  assert.ok(kissRes.events.some(e => e.type === 'goal' && e.postKiss === true));
});

test('Panenka chip floats at 62 km/h, fools diving keeper into dizzy state, and is caught if keeper stays center', () => {
  // Diving keeper gets fooled and turns dizzy
  const sim = E.create({ seed: 301 });
  sim.startCup(0);
  const res = sim.strike({ zone: 2, style: 'panenka', keeperDive: true });
  assert.equal(res.ok, true);
  assert.equal(res.style, 'panenka');
  assert.equal(res.speedKmh, 62);
  const after = stepUntil(sim, st => st.phase === 'celebrate');
  const goal = after.events.find(e => e.type === 'goal');
  assert.ok(goal, 'Panenka scores against a diving keeper');
  assert.equal(goal.panenka, true);
  assert.equal(after.state.keeper.state, 'dizzy', 'diving keeper enters dizzy state when fooled by Panenka');
  assert.doesNotMatch(goal.label, ARABIC_INDIC_DIGITS);

  // Center-staying keeper catches Panenka cleanly
  const simCaught = E.create({ seed: 302 });
  simCaught.startCup(0);
  simCaught.strike({ zone: 1, style: 'panenka', keeperDive: false });
  const caught = stepUntil(simCaught, st => st.phase === 'celebrate');
  assert.ok(caught.events.some(e => e.type === 'save'), 'keeper staying center catches the Panenka');
  assert.equal(caught.events.some(e => e.type === 'goal'), false);
});

test('Super Thunder shot requires superMeter >= 100, consumes meter, fires at 148 km/h, and is unsaveable on frame', () => {
  const sim = E.create({ seed: 401 });
  sim.startCup(4); // Hardest boss (c5, king)

  // Cannot arm super before superMeter reaches 100
  sim.setAim({ style: 'super' });
  assert.equal(sim.getState().aim.style, 'power');

  // Build superMeter to 100 via Golden Catches + goals in Survival
  const surv = E.create({ seed: 402 });
  surv.startSurvival();
  let superReadyFired = false;
  for (let turn = 0; turn < 8 && surv.getState().superMeter < 100; turn++) {
    if (surv.getState().turnRole === 'strike') {
      surv.strike({ zone: 0, sweetSpot: true });
      const r = stepUntil(surv, st => st.turnRole === 'keep' || st.phase === 'over');
      if (r.events.some(e => e.type === 'superReady')) superReadyFired = true;
    } else {
      const r = stepThroughKeepTurn(surv, { moveToBall: true, triggerParry: true });
      if (r.events.some(e => e.type === 'superReady')) superReadyFired = true;
    }
  }
  assert.equal(surv.getState().superMeter, 100, 'superMeter fills to 100');
  assert.equal(superReadyFired, true, 'superReady event emitted upon hitting 100');

  // Advance to a strike turn if currently in keep
  if (surv.getState().turnRole === 'keep') {
    stepThroughKeepTurn(surv, { moveToBall: true, triggerParry: true });
  }
  surv.setAim({ zone: 4, style: 'super' }); // even right down the middle!
  assert.equal(surv.getState().aim.style, 'super');
  const superRes = surv.strike();
  assert.equal(superRes.ok, true);
  assert.equal(superRes.style, 'super');
  assert.equal(superRes.speedKmh, 148);
  assert.equal(surv.getState().superMeter, 0, 'Super Thunder consumes superMeter');

  const res = stepUntil(surv, st => st.phase === 'celebrate');
  const goal = res.events.find(e => e.type === 'goal');
  assert.ok(goal, 'Super Thunder is unsaveable on frame even down center');
  assert.equal(goal.superShot, true);
  assert.equal(goal.speedKmh, 148);
});

test('Keep mode runs ready -> telegraph -> flight with flipAnim, and c5 boss executes feint switch at 62%', () => {
  // Check flipAnim and feint switch across c5 keep turns
  let sawFeint = false;
  let sawFlip = false;

  for (let s = 0; s < 12 && !sawFeint; s++) {
    const sim = E.create({ seed: 500 + s });
    sim.startCup(4); // c5 feintRate = 0.58
    sim.strike({ zone: 0, sweetSpot: true });
    stepUntil(sim, st => st.turnRole === 'keep');

    let initialShown = null;
    const dt = 1 / 60;
    for (let i = 0; i < 200; i++) {
      const st = sim.step(dt);
      const evs = sim.drainEvents();
      if (st.flipAnim > 0.2 && st.flipAnim < 0.99) sawFlip = true;
      if (st.phase === 'telegraph' && !initialShown) {
        initialShown = { gx: st.telegraph.shownGx, gy: st.telegraph.shownGy, feinting: st.telegraph.feinting };
      }
      const feintEv = evs.find(e => e.type === 'feint');
      if (feintEv) {
        sawFeint = true;
        assert.equal(st.telegraph.feintSwitched, true);
        assert.ok(st.telegraph.progress >= 0.62, 'feint switches at >= 62% telegraph progress');
        assert.ok(st.striker.feintFlash > 0.5);
        assert.notEqual(st.telegraph.shownGx, initialShown.gx);
        break;
      }
      if (st.phase === 'flight') break;
    }
  }

  assert.equal(sawFlip, true, 'flipAnim smoothly interpolates toward 1 on keep turn');
  assert.equal(sawFeint, true, 'high-tier boss emits feint and switches telegraph target at 62%');
});

test('parry window/cooldown distinguishes Parry Save (+100, +30 super) from Golden Catch (+140, +45 super, +8 coins)', () => {
  // 1. Parry Save: gloves within reachR (0.34) but > 0.16 away and NO parry()
  const parrySim = E.create({ seed: 601 });
  parrySim.startCup(0); // c1 has feintRate = 0, chipRate = 0
  parrySim.strike({ gx: 1.15, gy: 0.5 }); // miss cleanly so score & superMeter stay 0
  stepUntil(parrySim, st => st.turnRole === 'keep');

  // Verify parry cooldown mechanics during ready phase
  assert.equal(parrySim.parry(), true);
  assert.equal(parrySim.parry(), false, 'parry respects 0.32s cooldown');
  assert.ok(parrySim.getState().gloves.parryTimer > 0.2);

  // Let parry expire before ball arrives (ready 0.35s + telegraph ~1.0s >> 0.22s)
  const parryTurn = stepThroughKeepTurn(parrySim, { moveToBall: true, triggerParry: false, parryOffset: 0.24 });
  const parrySave = parryTurn.events.find(e => e.type === 'save');
  assert.ok(parrySave, 'gloves at 0.24 offset make a Parry Save within reachR=0.34');
  assert.equal(parrySave.goldenCatch, false);
  assert.equal(parrySave.points, 100);
  assert.equal(parrySave.coins, 0);
  assert.equal(parrySim.getState().superMeter, 30);
  assert.equal(parrySim.getState().goldenCatches, 0);

  // 2. Golden Catch via timed parry() even at 0.38 offset (within 0.34 + 0.09 = 0.43!)
  const goldSim = E.create({ seed: 601 });
  goldSim.startCup(0);
  goldSim.strike({ gx: 1.15, gy: 0.5 });
  stepUntil(goldSim, st => st.turnRole === 'keep');

  const dt = 1 / 60;
  let goldEv = null;
  let parried = false;
  for (let i = 0; i < 260; i++) {
    const st = goldSim.step(dt);
    const evs = goldSim.drainEvents();
    if (st.phase === 'telegraph') {
      goldSim.setGloves({
        gx: E.clamp(st.telegraph.shownGx + 0.38, -1.08, 1.08),
        gy: st.telegraph.shownGy
      });
    }
    if (st.phase === 'flight' && !parried && st.ball.z <= 0.28) {
      assert.equal(goldSim.parry(), true);
      parried = true;
    }
    goldEv = evs.find(e => e.type === 'save') || goldEv;
    if (goldEv) {
      assert.equal(goldSim.getState().ball.stuckInGloves, true, 'Golden Catch sticks ball in gloves');
      break;
    }
  }
  assert.ok(goldEv, 'timed parry extends reachR to 0.43 and produces Golden Catch');
  assert.equal(goldEv.goldenCatch, true);
  assert.equal(goldEv.points, 140);
  assert.equal(goldEv.coins, 8);
  assert.equal(goldSim.getState().superMeter, 45);
  assert.equal(goldSim.getState().goldenCatches, 1);
  assert.equal(goldSim.getState().coinsCollected, 8);
});

test('Cup mode enforces official FIFA Early Clinch (3-0) and rewards win stars and coins', () => {
  const sim = E.create({ seed: 701 });
  sim.startCup(0, { aiScale: 0.65, assist: 0.5 });

  let roundEnd = null;
  for (let stepIdx = 0; stepIdx < 10 && !roundEnd; stepIdx++) {
    const st = sim.getState();
    if (st.turnRole === 'strike') {
      sim.strike({ zone: stepIdx % 2 === 0 ? 0 : 2, sweetSpot: true });
      const res = stepUntil(sim, s => s.turnRole === 'keep' || s.phase === 'over');
      roundEnd = res.events.find(e => e.type === 'roundEnd') || roundEnd;
    } else {
      const res = stepThroughKeepTurn(sim, { moveToBall: true, triggerParry: true });
      roundEnd = res.events.find(e => e.type === 'roundEnd') || roundEnd;
    }
  }

  assert.ok(roundEnd, 'Cup ends early on clinch');
  assert.equal(roundEnd.outcome, 'win');
  assert.equal(roundEnd.winner, 0);
  assert.equal(roundEnd.clinched, true, '3-0 lead after 3 pairs triggers FIFA early clinch');
  assert.ok(sim.getState().shootout.p1Kicks <= 4, 'clinches before completing all 5 kicks');
  assert.ok(roundEnd.stars >= 2);
  assert.ok(roundEnd.coinsEarned >= 60, 'Cup win awards generous coins toward glove unlocks');
});

test('Cup mode handles loss (0 stars, outcome lose) and Sudden Death with equal kicks', () => {
  // 1. Clean 0-3 early clinch loss
  const loseSim = E.create({ seed: 801 });
  loseSim.startCup(0);
  let loseEnd = null;
  for (let i = 0; i < 10 && !loseEnd; i++) {
    if (loseSim.getState().turnRole === 'strike') {
      loseSim.strike({ gx: 1.15, gy: 0.5 }); // miss intentionally
      const r = stepUntil(loseSim, s => s.turnRole === 'keep' || s.phase === 'over');
      loseEnd = r.events.find(e => e.type === 'roundEnd') || loseEnd;
    } else {
      const r = stepThroughKeepTurn(loseSim, { moveToBall: false }); // concede intentionally
      loseEnd = r.events.find(e => e.type === 'roundEnd') || loseEnd;
    }
  }
  assert.ok(loseEnd);
  assert.equal(loseEnd.outcome, 'lose');
  assert.equal(loseEnd.winner, 1);
  assert.equal(loseEnd.stars, 0);
  assert.equal(loseEnd.clinched, true);

  // 2. Tied 0-0 after 5 regulation pairs -> enters Sudden Death, requires equal kicks
  const sdSim = E.create({ seed: 802 });
  sdSim.startCup(0);
  for (let pair = 0; pair < 5; pair++) {
    sdSim.strike({ gx: 1.15, gy: 0.5 }); // P1 misses
    stepUntil(sdSim, s => s.turnRole === 'keep');
    stepThroughKeepTurn(sdSim, { moveToBall: true, triggerParry: true }); // P2 saved
  }
  assert.equal(sdSim.getState().phase, 'aim', '0-0 after 5 pairs enters sudden death instead of ending');
  assert.equal(sdSim.getState().shootout.suddenDeath, true);
  assert.equal(sdSim.getState().shootout.p1Kicks, 5);
  assert.equal(sdSim.getState().shootout.p2Kicks, 5);

  // Pair 6: P1 scores -> match MUST NOT end until P2 takes kick 6!
  sdSim.strike({ zone: 2, sweetSpot: true });
  const afterP1 = stepUntil(sdSim, s => s.turnRole === 'keep' || s.phase === 'over');
  assert.equal(afterP1.events.some(e => e.type === 'roundEnd'), false, 'Sudden Death waits for equal kicks');
  assert.equal(sdSim.getState().turnRole, 'keep');

  // P2 is saved -> now P1 leads 1-0 with equal 6-6 kicks -> win!
  const afterP2 = stepThroughKeepTurn(sdSim, { moveToBall: true, triggerParry: true });
  const sdEnd = afterP2.events.find(e => e.type === 'roundEnd');
  assert.ok(sdEnd, 'Sudden Death resolves once equal kicks break tie');
  assert.equal(sdEnd.outcome, 'win');
  assert.equal(sdEnd.winner, 0);
  assert.equal(sdEnd.suddenDeath, true);
});

test('Survival mode starts with 3 hearts, only loses hearts on keep goals, heals +1 on 3-streak, and ends at 0 lives', () => {
  const sim = E.create({ seed: 901 });
  const init = sim.startSurvival({ aiScale: 0.65, assist: 0.6 });
  assert.equal(init.mode, 'endless');
  assert.equal(init.lives, 3);
  assert.equal(init.maxLives, 3);

  // Missing in strike resets streak without losing a heart
  sim.strike({ gx: 1.15, gy: 0.5 });
  stepUntil(sim, s => s.turnRole === 'keep');
  assert.equal(sim.getState().lives, 3, 'strike miss does not cost a Survival heart');

  // Concede 1 goal in keep -> lives drop 3 -> 2
  stepThroughKeepTurn(sim, { moveToBall: false });
  assert.equal(sim.getState().lives, 2, 'conceding in keep costs 1 heart');

  // Chain 3 consecutive goals/saves -> heals 2 -> 3 and emits heartHeal!
  let healed = false;
  for (let t = 0; t < 6 && !healed; t++) {
    if (sim.getState().turnRole === 'strike') {
      sim.strike({ zone: t % 2 === 0 ? 0 : 2, sweetSpot: true });
      const r = stepUntil(sim, s => s.turnRole === 'keep' || s.phase === 'over');
      if (r.events.some(e => e.type === 'heartHeal')) healed = true;
    } else {
      const r = stepThroughKeepTurn(sim, { moveToBall: true, triggerParry: true });
      if (r.events.some(e => e.type === 'heartHeal')) healed = true;
    }
  }
  assert.equal(healed, true, '3-streak heals +1 heart and emits heartHeal');
  assert.equal(sim.getState().lives, 3);

  // Concede 3 goals in keep -> lives drop 3 -> 2 -> 1 -> 0 -> roundEnd (outcome: 'end')
  let endEv = null;
  for (let t = 0; t < 12 && !endEv; t++) {
    if (sim.getState().turnRole === 'strike') {
      sim.strike({ gx: 1.15, gy: 0.5 });
      const r = stepUntil(sim, s => s.turnRole === 'keep' || s.phase === 'over');
      endEv = r.events.find(e => e.type === 'roundEnd') || endEv;
    } else {
      const r = stepThroughKeepTurn(sim, { moveToBall: false });
      endEv = r.events.find(e => e.type === 'roundEnd') || endEv;
    }
  }
  assert.ok(endEv, 'Survival emits roundEnd at 0 lives');
  assert.equal(endEv.outcome, 'end');
  assert.equal(sim.getState().lives, 0);
  assert.equal(sim.getState().phase, 'over');
});

test('2P Duo mode runs turn-based aim + live keeper dive during runup/flight, handles Panenka vs dive, and swaps roles', () => {
  const sim = E.create({ seed: 1001 });
  const d0 = sim.startDuo();
  assert.equal(d0.mode, 'duo');
  assert.equal(d0.phase, 'aim', 'turn-based 2P starts directly in readable aim phase');
  assert.equal(d0.shootout.maxRegulation, 3, 'snappy first-to-3 kicks regulation in 2P');
  assert.equal(d0.duo.active, true);
  assert.equal(d0.duo.shooter, 0);
  assert.equal(d0.duo.keeper, 1);
  assert.equal(d0.duo.revealed, true);
  assert.equal(d0.duo.keeperLane, 0);

  // Kick 1: P1 aims top-left (zone 0) and shoots; P2 reacts LIVE during runup/flight and dives left (-1) -> SAVE!
  sim.setAim({ zone: 0 });
  assert.equal(sim.strike({ zone: 0 }).ok, true);
  assert.equal(sim.getState().phase, 'runup');
  sim.setDuoKeeper({ lane: -1 });
  assert.equal(sim.getState().duo.keeperLane, -1);
  assert.equal(sim.getState().duo.keeperDived, true);
  const kick1 = stepUntil(sim, s => s.phase === 'aim' || s.phase === 'over');
  assert.ok(kick1.events.some(e => e.type === 'save'), 'matching live keeper dive produces a save');
  assert.equal(sim.getState().duo.shooter, 1, 'roles swap after kick 1');
  assert.equal(sim.getState().duo.keeper, 0);

  // Kick 2: P2 chips a Panenka while P1 dives right (+1) -> goal + dizzy!
  sim.setDuoKeeper({ lane: 1 });
  assert.equal(sim.strike({ zone: 1, style: 'panenka' }).ok, true);
  const kick2 = stepUntil(sim, s => s.phase === 'celebrate');
  assert.ok(kick2.events.some(e => e.type === 'goal' && e.panenka === true));
  assert.equal(kick2.state.keeper.state, 'dizzy');
  stepUntil(sim, s => s.phase === 'aim');

  // Kick 3: P1 shoots top-right (+1) while P2 dives left (-1) -> GOAL!
  assert.equal(sim.getState().duo.shooter, 0);
  sim.setDuoKeeper({ lane: -1 });
  assert.equal(sim.strike({ zone: 2 }).ok, true);
  const kick3 = stepUntil(sim, s => s.phase === 'celebrate');
  assert.ok(kick3.events.some(e => e.type === 'goal'), 'shooting opposite the keeper dive scores');
});

test('2P Duo mode resolves 3-kick regulation clinch, sudden death after 3-3 tie, and pair-12 tiebreak cap', () => {
  // 1. Snappy first-to-3 kicks clinch (2-0 after 2 pairs clinches immediately!)
  const clinchSim = E.create({ seed: 1003 });
  clinchSim.startDuo();
  let clinchEnd = null;
  for (let k = 0; k < 6 && !clinchEnd; k++) {
    const st = clinchSim.getState();
    if (st.duo.shooter === 0) {
      clinchSim.setDuoKeeper({ lane: -1 });
      clinchSim.strike({ zone: 2 }); // P1 scores right vs left dive
    } else {
      clinchSim.setDuoKeeper({ lane: -1 });
      clinchSim.strike({ zone: 0 }); // P2 saved left vs left dive
    }
    const r = stepUntil(clinchSim, s => s.phase === 'aim' || s.phase === 'over');
    clinchEnd = r.events.find(e => e.type === 'roundEnd') || clinchEnd;
  }
  assert.ok(clinchEnd, '2-0 after 2 pairs clinches a 3-kick shootout');
  assert.equal(clinchEnd.winner, 0);
  assert.equal(clinchEnd.clinched, true);
  assert.equal(clinchSim.getState().shootout.p1Kicks, 2);
  assert.equal(clinchSim.getState().shootout.p2Kicks, 2);

  // 2. Tied 0-0 after 3 regulation pairs -> enters Sudden Death, caps cleanly at pair 12
  const sim = E.create({ seed: 1002 });
  sim.startDuo();

  let endEv = null;
  for (let kick = 0; kick < 24 && !endEv; kick++) {
    sim.setDuoKeeper({ lane: -1 });
    sim.strike({ zone: 0 });
    const r = stepUntil(sim, s => s.phase === 'aim' || s.phase === 'over');
    endEv = r.events.find(e => e.type === 'roundEnd') || endEv;
    if (kick === 5) {
      assert.equal(sim.getState().shootout.suddenDeath, true, 'enters sudden death after 3-3 tie');
      assert.equal(endEv, null);
    }
  }
  assert.ok(endEv, 'tiebreaker cap resolves cleanly at pair 12 without hanging');
  assert.equal(endEv.outcome, 'end');
  assert.equal(sim.getState().shootout.p1Kicks, 12);
  assert.equal(sim.getState().shootout.p2Kicks, 12);
  assert.equal(sim.getState().phase, 'over');
});

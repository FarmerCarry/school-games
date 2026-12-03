import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const E = require('../../games/free-kick/engine.js');

const ARABIC_INDIC_DIGITS = /[\u0660-\u0669\u06F0-\u06F9]/;

function stepUntilKickSettles(sim, maxSeconds = 4.0) {
  const collected = [];
  const dt = 1 / 60;
  const maxSteps = Math.ceil(maxSeconds / dt);
  for (let i = 0; i < maxSteps; i++) {
    const st = sim.step(dt);
    collected.push(...sim.drainEvents());
    if (st.phase === 'aim' || st.phase === 'over') break;
  }
  return collected;
}

function stepUntilPhase(sim, targetPhase, maxSeconds = 4.0) {
  const collected = [];
  const dt = 1 / 60;
  const maxSteps = Math.ceil(maxSeconds / dt);
  for (let i = 0; i < maxSteps; i++) {
    const st = sim.step(dt);
    collected.push(...sim.drainEvents());
    if (st.phase === targetPhase) break;
  }
  return collected;
}

test('FreeKickEngine attaches to globalThis and exports valid GOAL, 5 WORLDS, 15 LEVELS, and 6 BALL_SKINS', () => {
  assert.equal(globalThis.FreeKickEngine, E);
  assert.deepEqual(E.GOAL, {
    halfW: 3.66,
    height: 2.44,
    depth: 2.2,
    postR: 0.09,
    ballR: 0.24
  });

  assert.equal(E.WORLDS.length, 5);
  assert.deepEqual(E.WORLDS.map(w => w.theme), ['school', 'park', 'sunset', 'neon', 'final']);
  for (let i = 0; i < 5; i++) {
    assert.equal(E.WORLDS[i].id, i);
    assert.ok(E.WORLDS[i].name.length > 0);
    assert.doesNotMatch(E.WORLDS[i].name, ARABIC_INDIC_DIGITS);
  }

  assert.equal(E.BALL_SKINS.length, 6);
  assert.deepEqual(E.BALL_SKINS.map(s => s.id), ['classic', 'gold', 'neon', 'melon', 'dragon', 'galaxy']);
  assert.deepEqual(E.BALL_SKINS.map(s => s.cost), [0, 60, 120, 180, 260, 360]);
  for (const skin of E.BALL_SKINS) {
    assert.ok(skin.name.length > 0);
    assert.doesNotMatch(skin.name, ARABIC_INDIC_DIGITS);
    assert.equal(skin.colors.length, 3);
    for (const c of skin.colors) assert.match(c, /^#[0-9a-fA-F]{6}$/);
    assert.equal(skin.fx, skin.id);
  }

  assert.equal(E.LEVELS.length, 15);
  assert.equal(E.LEVELS[0].id, 'w1-1');
  assert.equal(E.LEVELS[14].id, 'w5-3');
  assert.equal(E.LEVELS[0].wall.length, 0, 'w1-1 must have no defender wall for welcoming onboarding');

  E.LEVELS.forEach((lvl, idx) => {
    assert.equal(lvl.index, idx);
    assert.equal(lvl.world, Math.floor(idx / 3));
    assert.equal(lvl.stage, (idx % 3) + 1);
    assert.match(lvl.id, /^w[1-5]-[1-3]$/);
    assert.doesNotMatch(lvl.id, /\d{3}/, 'round IDs must never contain 3 digits in a row');
    assert.ok(lvl.title.length > 0);
    assert.doesNotMatch(lvl.title, ARABIC_INDIC_DIGITS);
    assert.equal(lvl.kicks, 5);
    assert.equal(lvl.starThresholds.length, 3);
    assert.ok(
      lvl.starThresholds[0] < lvl.starThresholds[1] && lvl.starThresholds[1] < lvl.starThresholds[2],
      `ascending star thresholds on ${lvl.id}`
    );
    assert.ok(lvl.spot.z >= 17 && lvl.spot.z <= 25);
    assert.ok(Math.abs(lvl.spot.x) <= 4.5);
    assert.ok(lvl.targets.length >= 2);
    for (const w of lvl.wall) {
      assert.ok(['still', 'jump', 'slide', 'shield'].includes(w.behavior));
      assert.ok(w.width > 0 && w.height > 0);
    }
  });
});

test('previewArc matches real ball flight curve direction for left/right Magnus spin and lateral wind', () => {
  const sim = E.create({ seed: 101 });

  // Right vs Left Magnus spin on zero-wind stage (w1-1)
  sim.startCup(0);
  sim.setAim({ yaw: 0, loft: 1.4, spin: 0, power: 0.8 });
  const straightArc = sim.previewArc(24);
  assert.equal(straightArc.length, 24);
  const straightEndX = straightArc[straightArc.length - 1].x;
  assert.ok(Math.abs(straightEndX) < 0.05, 'zero spin + zero wind aims straight to yaw=0');

  sim.setAim({ yaw: 0, loft: 1.4, spin: 0.85, power: 0.8 });
  const rightArc = sim.previewArc(24);
  const rightPredX = rightArc[rightArc.length - 1].x;
  assert.ok(rightPredX > 1.2, 'positive Magnus spin curves trajectory significantly right (+x)');

  const resR = sim.shoot();
  assert.equal(resR.ok, true);
  const evsR = stepUntilPhase(sim, 'celebrate');
  const goalR = evsR.find(e => e.type === 'goal');
  assert.ok(goalR, 'right-curving shot scores');
  assert.equal(goalR.curveGoal, true, 'high spin registers curveGoal bonus');
  assert.ok(Math.abs(goalR.x - rightPredX) < 0.08, `previewArc end x (${rightPredX}) matches real goal x (${goalR.x})`);

  // Advance to kick 2 and test negative (left) Magnus spin
  stepUntilKickSettles(sim);
  sim.setAim({ yaw: 0, loft: 1.4, spin: -0.85, power: 0.8 });
  const leftArc = sim.previewArc(24);
  const leftPredX = leftArc[leftArc.length - 1].x;
  assert.ok(leftPredX < -1.2, 'negative Magnus spin curves trajectory significantly left (-x)');
  sim.shoot();
  const evsL = stepUntilPhase(sim, 'celebrate');
  const goalL = evsL.find(e => e.type === 'goal');
  assert.ok(goalL, 'left-curving shot scores');
  assert.ok(Math.abs(goalL.x - leftPredX) < 0.08, `previewArc end x (${leftPredX}) matches real goal x (${goalL.x})`);

  // Test wind drift on windy stage (w3-1 has positive wind, w4-3 has negative wind)
  const simPosWind = E.create({ seed: 102 });
  simPosWind.startCup(6); // wind > 0
  const stPos = simPosWind.getState();
  assert.ok(stPos.wind > 1.0);
  simPosWind.setAim({ yaw: 0, loft: 1.5, spin: 0, power: 0.75 });
  const posWindEnd = simPosWind.previewArc(24).at(-1);
  assert.ok(posWindEnd.x > 0.35, 'positive wind drifts previewArc to +x');

  const simNegWind = E.create({ seed: 102 });
  simNegWind.startCup(11); // wind < 0
  const stNeg = simNegWind.getState();
  assert.ok(stNeg.wind < -1.0);
  simNegWind.setAim({ yaw: 0, loft: 1.5, spin: 0, power: 0.75 });
  const negWindEnd = simNegWind.previewArc(24).at(-1);
  assert.ok(negWindEnd.x < -0.35, 'negative wind drifts previewArc to -x');
});

test('nudgeFlightSpin applies subtle mid-air aftertouch capped at ±0.25 only within first 0.35s', () => {
  const sim = E.create({ seed: 202 });
  sim.startCup(0);
  sim.shoot({ yaw: 0, loft: 1.5, spin: 0.2, power: 0.75 });
  sim.drainEvents();

  for (let i = 0; i < 15; i++) {
    sim.nudgeFlightSpin(1.0, 1 / 60);
    sim.step(1 / 60);
  }
  const midSpin = sim.getState().ball.spin;
  assert.ok(midSpin > 0.4 && midSpin <= 0.450001, `aftertouch caps at +0.25 over baseSpin=0.2 (got ${midSpin})`);

  // Step past 0.35s total flight time (already at 0.25s, step another 0.15s -> 0.40s)
  for (let i = 0; i < 10; i++) sim.step(1 / 60);
  const spinAt040 = sim.getState().ball.spin;
  sim.nudgeFlightSpin(-1.0, 0.1);
  assert.equal(sim.getState().ball.spin, spinAt040, 'aftertouch ignored after 0.35s flight window');
});

test('straight goal, top-bin corner bonus, target bullseye ring, and dynamic netHit deformation work cleanly', () => {
  const sim = E.create({ seed: 303 });
  sim.startCup(0);

  // Top-right corner (|x| > 2.35 && y > 1.55)
  sim.shoot({ yaw: 2.85, loft: 1.95, spin: 0, power: 0.88 });
  const evs = stepUntilPhase(sim, 'celebrate');
  const kickEv = evs.find(e => e.type === 'kick');
  const goalEv = evs.find(e => e.type === 'goal');
  assert.ok(kickEv);
  assert.ok(goalEv, 'corner shot scores a goal');
  assert.equal(goalEv.topBin, true, 'upper-90 corner registers topBin bonus');
  assert.doesNotMatch(goalEv.label, ARABIC_INDIC_DIGITS);

  // Step slightly into celebrate so ball slams back net and ages netHit
  sim.step(0.15);
  const st = sim.getState();
  assert.equal(st.goals, 1);
  assert.equal(st.shots, 1);
  assert.equal(st.netHit.active, true, 'netHit activates on goal');
  assert.ok(st.netHit.strength > 0.3);
  assert.ok(st.netHit.age > 0);

  // Advance to next kick and hit bullseye target at (-2.45, 1.35) on w1-1
  stepUntilKickSettles(sim);
  sim.shoot({ yaw: -2.45, loft: 1.35, spin: 0, power: 0.85 });
  const evs2 = stepUntilKickSettles(sim);
  const targetEv = evs2.find(e => e.type === 'target');
  const goalEv2 = evs2.find(e => e.type === 'goal');
  assert.ok(targetEv, 'shot through target ring emits target event');
  assert.equal(targetEv.bullseye, true, 'center hit triggers bullseye bonus');
  assert.ok(targetEv.points >= 130);
  assert.ok(goalEv2, 'shot through corner target also scores goal');
});

test('goalpost and crossbar cylinder collisions clang away on outer hits and kiss-in on inner edge', () => {
  const sim = E.create({ seed: 404 });

  // Outer right post clang (post center is at x = +3.75)
  sim.startCup(0);
  sim.shoot({ yaw: 3.74, loft: 1.2, spin: 0, power: 0.85 });
  const evsRightClang = stepUntilKickSettles(sim);
  const rightPost = evsRightClang.find(e => e.type === 'postHit');
  assert.ok(rightPost, 'hitting right goalpost emits postHit');
  assert.equal(rightPost.part, 'right');
  assert.equal(evsRightClang.some(e => e.type === 'goal'), false, 'outer post hit clangs away without scoring');

  // Outer left post clang (post center at x = -3.75)
  sim.shoot({ yaw: -3.74, loft: 1.2, spin: 0, power: 0.85 });
  const evsLeftClang = stepUntilKickSettles(sim);
  const leftPost = evsLeftClang.find(e => e.type === 'postHit');
  assert.ok(leftPost, 'hitting left goalpost emits postHit');
  assert.equal(leftPost.part, 'left');
  assert.equal(evsLeftClang.some(e => e.type === 'goal'), false);

  // Crossbar clang (crossbar center at y = 2.53)
  sim.shoot({ yaw: 1.8, loft: 2.54, spin: 0, power: 0.85 });
  const evsBar = stepUntilKickSettles(sim);
  const barHit = evsBar.find(e => e.type === 'postHit');
  assert.ok(barHit, 'hitting crossbar emits postHit');
  assert.equal(barHit.part, 'crossbar');
  assert.equal(evsBar.some(e => e.type === 'goal'), false, 'top/front crossbar clang bounces out');

  // Inner corner post kiss-in ("هدف من القائم!") — grazes inner face at x ≈ 3.51
  sim.shoot({ yaw: 3.51, loft: 1.25, spin: 0, power: 0.88 });
  const evsKiss = stepUntilKickSettles(sim);
  const kissPost = evsKiss.find(e => e.type === 'postHit' && e.part === 'right');
  const kissGoal = evsKiss.find(e => e.type === 'goal');
  assert.ok(kissPost, 'grazing inner post emits postHit');
  assert.ok(kissGoal, 'inner post kiss deflects inward for a dramatic goal');
  assert.equal(kissGoal.postKiss, true);
});

test('defender wall blocks normal shots, while Fire Ball smashes defenders aside and still scores', () => {
  const sim = E.create({ seed: 505 });
  // Stage 1 (w1-2) has 1 still defender directly on the line from spot (-1.4, 18.2) to (0, 0)
  sim.startCup(1);
  const st0 = sim.getState();
  assert.equal(st0.wall.length, 1);

  // 1. Normal ball straight at defender (yaw = 0, loft = 1.0) gets blocked by wall
  sim.shoot({ yaw: 0, loft: 1.0, spin: 0, power: 0.8 });
  const blockedEvs = stepUntilKickSettles(sim);
  const wallBlock = blockedEvs.find(e => e.type === 'wallHit');
  assert.ok(wallBlock, 'shot into defender emits wallHit');
  assert.equal(wallBlock.smashed, false, 'normal ball does not smash wall');
  assert.equal(blockedEvs.some(e => e.type === 'goal'), false, 'blocked shot does not score');

  // 2. Score 3 consecutive corner goals around the wall to activate Fire Ball!
  for (let k = 0; k < 3; k++) {
    sim.shoot({ yaw: 2.8, loft: 1.85, spin: 0, power: 0.88 });
    const gEvs = stepUntilKickSettles(sim);
    assert.ok(gEvs.some(e => e.type === 'goal'), `corner shot ${k + 1} scores`);
    if (k === 2) {
      assert.ok(gEvs.some(e => e.type === 'fireballOn'), '3rd consecutive goal triggers fireballOn event');
    }
  }
  assert.equal(sim.getState().fireBall, true, 'fireBall active at streak >= 3');

  // 3. Fire Ball shot along the exact same line (yaw = -2.4? Wait: aim through defender AND away from keeper!)
  // Spot is (-1.4, 18.2), defender is at (-0.79, 10.19). Line through (-1.4, 18.2) and (-0.79, 10.19) hits z=0 at x ≈ 0,
  // or with spin = 0.75 it hits the defender at z=10.19 (x ≈ -0.6) and curves right past the keeper into the net!
  sim.shoot({ yaw: -0.25, loft: 1.15, spin: 0.75, power: 0.92 });
  const smashEvs = stepUntilKickSettles(sim);
  const wallSmash = smashEvs.find(e => e.type === 'wallHit');
  assert.ok(wallSmash, 'Fire Ball hits defender wall');
  assert.equal(wallSmash.smashed, true, 'Fire Ball smashes defender aside');
  assert.ok(smashEvs.some(e => e.type === 'goal'), 'Fire Ball continues past smashed defender to score!');
});

test('goalkeeper AI saves shots aimed at keeper, and every Cup stage 0..14 can be beaten cleanly', () => {
  const sim = E.create({ seed: 606 });
  sim.startCup(0);

  // Shoot gently right into the keeper's chest at center goal
  sim.shoot({ yaw: 0.1, loft: 1.0, spin: 0, power: 0.55 });
  const saveEvs = stepUntilKickSettles(sim);
  const saveEv = saveEvs.find(e => e.type === 'save');
  assert.ok(saveEv, 'shot aimed directly at keeper is saved');
  assert.equal(saveEvs.some(e => e.type === 'goal'), false);

  // Verify every single handcrafted Cup stage (w1-1 through w5-3) has clean winning banana/corner shots!
  for (let idx = 0; idx < E.LEVELS.length; idx++) {
    const wComp = -E.LEVELS[idx].wind * 0.38;
    const candidateShots = [
      { yaw: E.clamp(2.85 + wComp, -4.5, 4.5), loft: 1.92, spin: 0, power: 0.92 },
      { yaw: E.clamp(-2.85 + wComp, -4.5, 4.5), loft: 1.92, spin: 0, power: 0.92 },
      { yaw: E.clamp(4.2 + wComp, -4.5, 4.5), loft: 1.92, spin: -0.85, power: 0.92 },
      { yaw: E.clamp(-4.2 + wComp, -4.5, 4.5), loft: 1.92, spin: 0.85, power: 0.92 },
      { yaw: E.clamp(0.85 + wComp, -4.5, 4.5), loft: 1.95, spin: 0.82, power: 0.92 },
      { yaw: E.clamp(-0.85 + wComp, -4.5, 4.5), loft: 1.95, spin: -0.82, power: 0.92 }
    ];
    let winningShot = null;
    for (const cand of candidateShots) {
      const probe = E.create({ seed: 700 + idx });
      probe.startCup(idx);
      probe.shoot(cand);
      const evs = stepUntilKickSettles(probe);
      if (evs.some(e => e.type === 'goal')) {
        winningShot = cand;
        break;
      }
    }
    assert.ok(winningShot, `Cup stage ${E.LEVELS[idx].id} must have a reliable skill shot that beats wall + wind + keeper`);
  }
});

test('Cup round progression calculates 0..3 stars, win/lose outcome, coinsEarned, and DDA assist magnetism', () => {
  // 1. 5-goal Cup sweep -> 3 stars, outcome 'win', generous coins
  const winSim = E.create({ seed: 801 });
  winSim.startCup(0);
  let roundEnd = null;
  for (let k = 0; k < 5; k++) {
    winSim.shoot({ yaw: k % 2 === 0 ? 2.75 : -2.75, loft: 1.85, spin: 0, power: 0.88 });
    const evs = stepUntilKickSettles(winSim);
    roundEnd = evs.find(e => e.type === 'roundEnd') || roundEnd;
  }
  assert.equal(winSim.getState().phase, 'over');
  assert.ok(roundEnd, 'emits roundEnd after 5th Cup kick');
  assert.equal(roundEnd.outcome, 'win');
  assert.equal(roundEnd.stars, 3);
  assert.ok(roundEnd.coinsEarned >= 60, '3-star sweep earns enough coins for first ball unlock');
  assert.equal(roundEnd.p1Goals, 5);
  assert.equal(roundEnd.levelIndex, 0);

  // 2. 0-goal Cup round -> 0 stars, outcome 'lose'
  const loseSim = E.create({ seed: 802 });
  loseSim.startCup(0);
  let loseEnd = null;
  for (let k = 0; k < 5; k++) {
    loseSim.shoot({ yaw: 4.55, loft: 2.9, spin: 0.9, power: 0.8 }); // way wide right
    const evs = stepUntilKickSettles(loseSim);
    loseEnd = evs.find(e => e.type === 'roundEnd') || loseEnd;
  }
  assert.ok(loseEnd);
  assert.equal(loseEnd.outcome, 'lose');
  assert.equal(loseEnd.stars, 0);
  assert.equal(loseEnd.p1Goals, 0);

  // 3. DDA assist magnetism rescues a slightly wide shot (yaw = 3.82) into a goal when assist is high
  const noAssist = E.create({ seed: 803 });
  noAssist.startCup(0, { assist: 0 });
  noAssist.shoot({ yaw: 3.82, loft: 1.4, spin: 0, power: 0.85 });
  assert.equal(stepUntilKickSettles(noAssist).some(e => e.type === 'goal'), false);

  const highAssist = E.create({ seed: 803 });
  highAssist.startCup(0, { assist: 0.9 });
  highAssist.shoot({ yaw: 3.82, loft: 1.4, spin: 0, power: 0.85 });
  assert.equal(stepUntilKickSettles(highAssist).some(e => e.type === 'goal'), true, 'DDA assist rescues near-post kid shot');
});

test('Endless mode starts with 3 lives, activates Fire Ball at 3-streak, and ends with outcome "end" at 0 lives', () => {
  const sim = E.create({ seed: 901 });
  const init = sim.startEndless();
  assert.equal(init.mode, 'endless');
  assert.equal(init.lives, 3);
  assert.equal(init.maxLives, 3);

  // Score 3 goals in a row (compute aim from previewArc or direct corners on early endless kicks)
  for (let k = 0; k < 3; k++) {
    // Adjust yaw to compensate wind and hit open right top corner
    const st = sim.getState();
    const windComp = -st.wind * 0.35;
    sim.shoot({ yaw: 2.8 + windComp, loft: 1.9, spin: 0, power: 0.92 });
    const evs = stepUntilKickSettles(sim);
    assert.ok(evs.some(e => e.type === 'goal'), `endless goal ${k + 1}`);
  }
  assert.equal(sim.getState().streak, 3);
  assert.equal(sim.getState().fireBall, true);
  assert.equal(sim.getState().lives, 3);

  // Miss 3 times -> lives drop 3 -> 2 -> 1 -> 0 -> roundEnd (outcome: 'end')
  let endEv = null;
  for (let m = 0; m < 3; m++) {
    sim.shoot({ yaw: 4.6, loft: 3.1, spin: 1.0, power: 0.9 });
    const evs = stepUntilKickSettles(sim);
    endEv = evs.find(e => e.type === 'roundEnd') || endEv;
    assert.equal(sim.getState().lives, 2 - m);
    assert.equal(sim.getState().fireBall, false, 'missing resets Fire Ball');
    assert.equal(sim.getState().streak, 0, 'missing resets streak');
  }
  assert.equal(sim.getState().phase, 'over');
  assert.ok(endEv, 'Endless mode emits roundEnd at 0 lives');
  assert.equal(endEv.outcome, 'end');
  assert.equal(endEv.p1Goals, 3);
  assert.ok(endEv.coinsEarned > 0);
});

test('2P Duo mode alternates shooter/keeper, supports human keeper dive saves, and resolves sudden death ties', () => {
  // 1. Human keeper save in Duo mode
  const saveDuo = E.create({ seed: 1001 });
  const d0 = saveDuo.startDuo();
  assert.equal(d0.mode, 'duo');
  assert.equal(d0.duo.shooter, 0);
  assert.equal(d0.duo.keeper, 1);
  assert.equal(d0.totalKicks, 10);

  // P1 shoots right side (yaw = 1.65, loft = 1.35), P2 human keeper moves right & dives right-high!
  saveDuo.setKeeperInput(1, null);
  saveDuo.step(0.12);
  saveDuo.shoot({ yaw: 1.65, loft: 1.35, spin: 0, power: 0.72 });
  saveDuo.setKeeperInput(1, { side: 1, high: true });
  const duoSaveEvs = stepUntilKickSettles(saveDuo);
  assert.ok(duoSaveEvs.some(e => e.type === 'save'), 'human keeper diving to the shot side makes a save');
  // Roles swap on kick 1!
  assert.equal(saveDuo.getState().duo.shooter, 1);
  assert.equal(saveDuo.getState().duo.keeper, 0);

  // 2. Tied 5-5 after 10 kicks -> enters Sudden Death, does NOT end after P1 scores kick 10 until P2 also kicks!
  const sdSim = E.create({ seed: 1002 });
  sdSim.startDuo();

  function takeDuoKick(shouldScore) {
    const st = sdSim.getState();
    // Move human keeper out of the way to opposite corner when we want a clean goal
    sdSim.setKeeperInput(shouldScore ? -1 : 0, shouldScore ? { side: -1, high: false } : null);
    if (shouldScore) {
      const windComp = -st.wind * 0.35;
      sdSim.shoot({ yaw: E.clamp(2.75 + windComp, -3.2, 3.2), loft: 1.95, spin: 0, power: 0.92 });
    } else {
      sdSim.shoot({ yaw: 4.6, loft: 3.1, spin: 1.0, power: 0.9 });
    }
    return stepUntilKickSettles(sdSim);
  }

  // All 10 regulation kicks score (5-5 tie!)
  for (let i = 0; i < 10; i++) {
    const expectedShooter = i % 2;
    assert.equal(sdSim.getState().duo.shooter, expectedShooter);
    const evs = takeDuoKick(true);
    if (i < 9) {
      assert.equal(sdSim.getState().phase, 'aim');
    } else {
      // After kick 9 (5-5 tie), must enter sudden death instead of ending!
      assert.equal(evs.some(e => e.type === 'roundEnd'), false, 'tied 5-5 enters sudden death instead of ending');
      assert.equal(sdSim.getState().phase, 'aim');
      assert.equal(sdSim.getState().duo.suddenDeath, true);
      assert.equal(sdSim.getState().duo.p1Goals, 5);
      assert.equal(sdSim.getState().duo.p2Goals, 5);
      assert.equal(sdSim.getState().totalKicks, 12);
    }
  }

  // Kick 10 (Sudden Death pair 1, P1 scores -> 6-5): match MUST continue so P2 gets equal kicks!
  const sdP1Evs = takeDuoKick(true);
  assert.equal(sdP1Evs.some(e => e.type === 'roundEnd'), false, 'P2 must get equal sudden death kick');
  assert.equal(sdSim.getState().duo.shooter, 1);
  assert.equal(sdSim.getState().duo.p1Goals, 6);
  assert.equal(sdSim.getState().duo.p2Goals, 5);

  // Kick 11 (Sudden Death pair 1, P2 misses -> 6-5 with equal 6 kicks each): match ends!
  const sdP2Evs = takeDuoKick(false);
  const duoEnd = sdP2Evs.find(e => e.type === 'roundEnd');
  assert.ok(duoEnd, 'sudden death resolves once equal kicks break the tie');
  assert.equal(duoEnd.outcome, 'end');
  assert.equal(duoEnd.p1Goals, 6);
  assert.equal(duoEnd.p2Goals, 5);
  assert.equal(duoEnd.winner, 0);
  assert.equal(sdSim.getState().phase, 'over');
});

test('aimForTarget solves curved Magnus shots within <0.05m without mutating sim.aim while preserving real wind drift', () => {
  const sim = E.create({ seed: 1101 });
  sim.startCup(0); // zero wind
  sim.setAim({ yaw: 0.33, loft: 1.11, spin: -0.22, power: 0.64, charging: false });
  const beforeAim = { ...sim.getState().aim };

  const cases = [
    { lvl: 0, tx: 2.45, ty: 1.55, spin: -0.8, power: 0.82 },
    { lvl: 0, tx: -2.4, ty: 1.75, spin: 0.85, power: 0.78 },
    { lvl: 1, tx: 2.5, ty: 1.65, spin: -0.75, power: 0.85 },
    { lvl: 2, tx: -2.2, ty: 1.8, spin: 0.7, power: 0.6 }
  ];

  // Check purity on initial stage before switching levels
  const pureSol = sim.aimForTarget(2.45, 1.55, -0.8, 0.82);
  assert.deepEqual(sim.getState().aim, beforeAim, 'aimForTarget must not mutate sim.aim');
  assert.ok(pureSol.yaw >= -4.6 && pureSol.yaw <= 4.6);
  assert.ok(pureSol.loft >= 0.25 && pureSol.loft <= 3.15);

  for (const c of cases) {
    sim.startCup(c.lvl);
    const sol = sim.aimForTarget(c.tx, c.ty, c.spin, c.power);
    assert.ok(sol.yaw >= -4.6 && sol.yaw <= 4.6, 'solved yaw stays clamped in [-4.6, 4.6]');
    assert.ok(sol.loft >= 0.25 && sol.loft <= 3.15, 'solved loft stays clamped in [0.25, 3.15]');
    sim.setAim({ yaw: sol.yaw, loft: sol.loft, spin: c.spin, power: c.power });
    const end = sim.previewArc(24).at(-1);
    const err = Math.hypot(end.x - c.tx, end.y - c.ty);
    assert.ok(err < 0.05, `aimForTarget converges within 0.05m for lvl=${c.lvl} spin=${c.spin} (got ${err.toFixed(4)}m)`);
  }

  // Clamping on extreme out-of-range targets
  sim.startCup(0);
  const clampedHigh = sim.aimForTarget(8.0, 5.0, -1.0, 0.7);
  assert.equal(clampedHigh.yaw, 4.6);
  assert.equal(clampedHigh.loft, 3.15);
  const clampedLow = sim.aimForTarget(-8.0, -1.0, 1.0, 0.7);
  assert.equal(clampedLow.yaw, -4.6);
  assert.equal(clampedLow.loft, 0.25);

  // Windy stage (w3-1, positive wind): solver uses 0 wind so previewArc visibly shows real crosswind drift
  sim.startCup(6);
  const windyState = sim.getState();
  assert.ok(windyState.wind > 1.0);
  const windySol = sim.aimForTarget(0, 1.5, 0, 0.78);
  sim.setAim({ yaw: windySol.yaw, loft: windySol.loft, spin: 0, power: 0.78 });
  const windyEnd = sim.previewArc(24).at(-1);
  assert.ok(windyEnd.x > 0.3, `crosswind remains visible in previewArc (got end.x=${windyEnd.x.toFixed(3)})`);
});

test('sweetSpot power strike boosts launch speed +4%, adds +0.18 topspin, reports speedKmh, and adds +25 goal bonus', () => {
  // Compare identical shots with sweetSpot: false vs sweetSpot: true at power=0.82
  const baseSim = E.create({ seed: 1201 });
  baseSim.startCup(0);
  baseSim.setAim({ yaw: 2.55, loft: 1.75, spin: 0, power: 0.82, charging: true });
  const baseRes = baseSim.shoot({ sweetSpot: false });
  const baseEvs = stepUntilKickSettles(baseSim);
  const baseKick = baseEvs.find(e => e.type === 'kick');
  const baseGoal = baseEvs.find(e => e.type === 'goal');
  assert.equal(baseRes.ok, true);
  assert.equal(baseKick.sweetSpot, false, 'explicit sweetSpot: false overrides charging window');
  assert.equal(baseKick.speedKmh, Math.round(baseKick.speed * 3.9));
  assert.ok(baseGoal, 'baseline shot scores');
  assert.equal(baseGoal.sweetSpot, false);
  assert.equal(baseGoal.speedKmh, baseKick.speedKmh);

  const sweetSim = E.create({ seed: 1201 });
  sweetSim.startCup(0);
  sweetSim.setAim({ yaw: 2.55, loft: 1.75, spin: 0, power: 0.82, charging: true });
  const sweetRes = sweetSim.shoot(); // charging=true + power in [0.72, 0.90] -> default sweetSpot=true
  const sweetBallAfterKick = sweetSim.getState().ball;
  const sweetEvs = stepUntilKickSettles(sweetSim);
  const sweetKick = sweetEvs.find(e => e.type === 'kick');
  const sweetGoal = sweetEvs.find(e => e.type === 'goal');
  assert.equal(sweetRes.ok, true);
  assert.equal(sweetKick.sweetSpot, true, 'charging inside [0.72, 0.90] triggers sweetSpot by default');
  assert.ok(Math.abs(sweetKick.speed / baseKick.speed - 1.04) < 0.002, 'sweetSpot boosts launch speed by +4%');
  assert.equal(sweetKick.speedKmh, Math.round(sweetKick.speed * 3.9));
  assert.ok(sweetKick.speedKmh > baseKick.speedKmh, 'sweetSpot increases speedKmh');
  const expectedBaseTopSpin = (0.82 - 0.72) * 0.85;
  assert.ok(
    Math.abs(sweetBallAfterKick.topSpin - (expectedBaseTopSpin + 0.18)) < 1e-6,
    'sweetSpot adds +0.18 extra topspin dip'
  );
  assert.ok(sweetGoal, 'sweetSpot shot scores');
  assert.equal(sweetGoal.sweetSpot, true);
  assert.equal(sweetGoal.speedKmh, sweetKick.speedKmh);
  assert.equal(sweetGoal.points, baseGoal.points + 25, 'sweetSpot adds +25 bonus points on goal');
  assert.doesNotMatch(sweetGoal.label, ARABIC_INDIC_DIGITS);

  // Explicit sweetSpot: true outside [0.72, 0.90] stays false
  const lowSim = E.create({ seed: 1202 });
  lowSim.startCup(0);
  lowSim.shoot({ yaw: 2.4, loft: 1.5, spin: 0, power: 0.68, sweetSpot: true });
  const lowKick = lowSim.drainEvents().find(e => e.type === 'kick');
  assert.equal(lowKick.sweetSpot, false, 'power < 0.72 never triggers sweetSpot');

  const highSim = E.create({ seed: 1203 });
  highSim.startCup(0);
  highSim.setAim({ yaw: 2.4, loft: 1.5, spin: 0, power: 0.95, charging: true });
  highSim.shoot();
  const highKick = highSim.drainEvents().find(e => e.type === 'kick');
  assert.equal(highKick.sweetSpot, false, 'power > 0.90 never triggers sweetSpot');
});

test('floating 3D corridor coins spawn cleanly in Cup/Endless (not Duo), animate phase, collect on flight, and add to roundEnd.coinsEarned', () => {
  const sim = E.create({ seed: 1301 });

  // Duo mode has zero corridor coins
  const duoState = sim.startDuo();
  assert.deepEqual(duoState.coins, [], 'Duo mode spawns no corridor coins');

  // Endless mode spawns 1-2 coins in valid corridor bounds
  const endState = sim.startEndless();
  assert.ok(endState.coins.length >= 1 && endState.coins.length <= 2);
  for (const c of endState.coins) {
    assert.equal(c.r, 0.44);
    assert.equal(c.collected, false);
    assert.ok(Math.abs(c.x) >= 1.6 && Math.abs(c.x) <= 2.9);
    assert.ok(c.y >= 1.25 && c.y <= 1.95);
    assert.equal(c.z, E.clamp(endState.spot.z * 0.46, 8.0, 11.0));
  }

  // Every Cup stage 0..14 spawns 1-2 coins clear of sim.wall
  for (let i = 0; i < E.LEVELS.length; i++) {
    const st = sim.startCup(i);
    assert.ok(st.coins.length >= 1 && st.coins.length <= 2, `Cup stage ${i} spawns 1-2 coins`);
    for (const c of st.coins) {
      assert.equal(c.r, 0.44);
      assert.equal(c.collected, false);
      assert.equal(c.z, E.clamp(st.spot.z * 0.46, 8.0, 11.0));
      assert.ok(Math.abs(c.x) >= 1.6 && Math.abs(c.x) <= 2.9);
      assert.ok(c.y >= 1.25 && c.y <= 1.95);
      for (const w of st.wall) {
        const slidePad = w.behavior === 'slide' ? 0.72 : 0;
        const clearance = Math.abs(c.x - w.baseX) - (w.width * 0.5 + slidePad + c.r);
        assert.ok(clearance >= 0, `coin on stage ${i} is clear of defender ${w.index}`);
      }
    }
  }

  // Verify phase animation in aim phase + coin collection + roundEnd.coinsEarned inclusion
  const coinSim = E.create({ seed: 1302 });
  const initSt = coinSim.startCup(0);
  const coin0 = initSt.coins[0];
  const initialPhase = coin0.phase;
  coinSim.step(0.25);
  assert.ok(coinSim.getState().coins[0].phase > initialPhase, 'coin phase advances smoothly in updateTargetsAndWall');

  // Aim straight through coin0's (x, y, z) on w1-1 (spot is (0, 0, 17.5))
  const tFrac = (initSt.spot.z - coin0.z) / initSt.spot.z;
  const yawThroughCoin = E.clamp(coin0.x / tFrac, -4.5, 4.5);
  // Find a loft that passes right through coin0.y at coin0.z using previewArc
  let bestLoft = 1.4;
  let bestDist = Infinity;
  for (let loft = 0.6; loft <= 2.2; loft += 0.1) {
    coinSim.setAim({ yaw: yawThroughCoin, loft, spin: 0, power: 0.85 });
    const arc = coinSim.previewArc(40);
    let minD = Infinity;
    for (const p of arc) {
      const d = Math.hypot(p.x - coin0.x, p.y - coin0.y, p.z - coin0.z);
      if (d < minD) minD = d;
    }
    if (minD < bestDist) {
      bestDist = minD;
      bestLoft = loft;
    }
  }
  assert.ok(bestDist < 0.35, `found trajectory through corridor coin (minDist=${bestDist.toFixed(3)})`);

  coinSim.shoot({ yaw: yawThroughCoin, loft: bestLoft, spin: 0, power: 0.85 });
  const evs1 = stepUntilPhase(coinSim, 'celebrate');
  const coinEv = evs1.find(e => e.type === 'coin');
  assert.ok(coinEv, 'flying through corridor coin emits coin event');
  assert.equal(coinEv.index, coin0.index);
  assert.equal(coinEv.coins, 5);
  assert.equal(coinEv.points, 35);
  assert.equal(coinSim.getState().coins[coin0.index].collected, true, 'collected flag flips true on hit');
  assert.equal(coinSim.getState().coinsCollected, 5);
  assert.ok(coinSim.getState().score >= 35, 'coin adds +35 to score');

  // Finish remaining 4 kicks with clean misses (high wide left/right away from coins) and check roundEnd.coinsEarned
  stepUntilKickSettles(coinSim);
  let cupEnd = null;
  for (let k = 1; k < 5; k++) {
    coinSim.shoot({ yaw: 4.6, loft: 3.1, spin: 1.0, power: 0.9 });
    const evs = stepUntilKickSettles(coinSim);
    cupEnd = evs.find(e => e.type === 'roundEnd') || cupEnd;
  }
  assert.ok(cupEnd, 'Cup ends after 5 kicks');
  const stEnd = coinSim.getState();
  const expectedBaseCoins = stEnd.goals * 8 + cupEnd.stars * 10 + Math.floor(stEnd.score / 120);
  assert.equal(
    cupEnd.coinsEarned,
    expectedBaseCoins + stEnd.coinsCollected,
    'roundEnd.coinsEarned includes sim.coinsCollected'
  );
  assert.ok(stEnd.coinsCollected >= 5);
});

test('3D kicker state transitions cleanly across ready, charge, kick, celebrate, sad, and 2P Duo teams', () => {
  const sim = E.create({ seed: 1401 });
  const st0 = sim.startCup(1); // spot (-1.4, 18.2)
  assert.equal(st0.kicker.x, st0.spot.x - 0.86);
  assert.equal(st0.kicker.y, 0);
  assert.equal(st0.kicker.z, st0.spot.z + 0.98);
  assert.equal(st0.kicker.rotY, -0.48);
  assert.equal(st0.kicker.state, 'ready');
  assert.equal(st0.kicker.anim, 0);
  assert.equal(st0.kicker.team, 0);

  // Charging in 'aim'
  sim.setAim({ power: 0.675, charging: true });
  const stCharge = sim.getState();
  assert.equal(stCharge.kicker.state, 'charge');
  assert.ok(Math.abs(stCharge.kicker.anim - 0.5) < 1e-6, 'charge anim maps (power - 0.35) / 0.65');

  // Flight -> 'kick' with anim = clamp(flightTime / 0.34, 0, 1)
  sim.shoot({ yaw: 2.8, loft: 1.85, spin: 0, power: 0.88 });
  const stKick0 = sim.getState();
  assert.equal(stKick0.kicker.state, 'kick');
  assert.equal(stKick0.kicker.anim, 0);

  sim.step(0.085);
  sim.step(0.085);
  const stKickMid = sim.getState();
  assert.equal(stKickMid.phase, 'flight');
  assert.equal(stKickMid.kicker.state, 'kick');
  assert.ok(Math.abs(stKickMid.kicker.anim - 0.5) < 0.02, 'kick anim advances smoothly over 0.34s');

  // Celebrate after goal -> 'celebrate'
  stepUntilPhase(sim, 'celebrate');
  const stGoalCel = sim.getState();
  assert.equal(stGoalCel.kicker.state, 'celebrate');
  assert.ok(stGoalCel.kicker.anim >= 0 && stGoalCel.kicker.anim <= 1);

  // Advance to next kick and miss -> 'sad'
  stepUntilKickSettles(sim);
  assert.equal(sim.getState().kicker.state, 'ready');
  sim.shoot({ yaw: 4.6, loft: 3.1, spin: 1.0, power: 0.9 });
  stepUntilPhase(sim, 'celebrate');
  const stMissCel = sim.getState();
  assert.equal(stMissCel.kicker.state, 'sad');
  assert.ok(stMissCel.kicker.anim >= 0 && stMissCel.kicker.anim <= 1);

  // 2P Duo team alternates between 0 and 1
  const duoSim = E.create({ seed: 1402 });
  assert.equal(duoSim.startDuo().kicker.team, 0);
  duoSim.shoot({ yaw: 4.6, loft: 3.1, spin: 1.0, power: 0.9 });
  stepUntilKickSettles(duoSim);
  assert.equal(duoSim.getState().kicker.team, 1);
});

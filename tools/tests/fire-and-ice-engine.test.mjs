import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

function loadEngine() {
  const ctx = { console, Math, Object, Array, JSON, Error, Uint8Array, isFinite };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  for (const file of ['engine.js', 'levels.js']) {
    vm.runInContext(fs.readFileSync(path.join(repo, 'games/fire-and-ice', file), 'utf8'), ctx, { filename: file });
  }
  return ctx.FI;
}

function stepN(FI, w, inp, n) {
  for (let i = 0; i < n; i++) {
    FI.step(w, inp, 1 / 60);
    w.events.length = 0;
  }
}

test('Fire & Ice grants coyote jump grace at flush liquid edges without allowing pool-walking or pogoing', () => {
  const FI = loadEngine();
  const T = FI.T;
  const def = {
    name: 'coyote-pool',
    map: [
      '########################',
      '#......................#',
      '#......................#',
      '#......................#',
      '#......................#',
      '#I.F...................#',
      '##########GG############'
    ]
  };

  // Run right until Fire's feet have fully stepped off stone (col 9) onto goo (col 10), then jump 3 frames later.
  const wJump = FI.build(def, 0);
  let crossed = 0;
  while (crossed < 3 && wJump.state === 'play') {
    stepN(FI, wJump, { fire: { l: false, r: true, j: false }, ice: { l: false, r: false, j: false } }, 1);
    if (wJump.fire.x + 3 >= 10 * T) crossed++;
  }
  assert.equal(wJump.state, 'play', 'stepping just past the stone rim gives a brief coyote window');
  for (let f = 0; f < 45 && wJump.state === 'play'; f++) {
    stepN(FI, wJump, { fire: { l: false, r: true, j: f < 20 }, ice: { l: false, r: false, j: false } }, 1);
    if (wJump.fire.x >= 12.5 * T && wJump.fire.grounded) break;
  }
  assert.equal(wJump.state, 'play', 'late coyote jump rescues the hero from the pool edge');
  assert.ok(wJump.fire.x >= 12 * T && wJump.fire.grounded, 'lands safely on the far stone bank');

  // Safe-edge foothold: overhanging the pool with part of the foot still on stone never kills.
  const wEdge = FI.build(def, 0);
  wEdge.ice.x = 10 * T - wEdge.ice.w + 6;
  stepN(FI, wEdge, { fire: { l: false, r: false, j: false }, ice: { l: false, r: false, j: false } }, 30);
  assert.equal(wEdge.state, 'play', 'standing on the stone edge with toes overhanging goo is safe');

  // Sprinting straight through a 2-tile deadly pool without jumping still kills.
  const wSprint = FI.build(def, 0);
  stepN(FI, wSprint, { fire: { l: false, r: true, j: false }, ice: { l: false, r: false, j: false } }, 90);
  assert.equal(wSprint.state, 'dead', 'cannot run across a 2-tile deadly pool without jumping');

  // Falling from mid-air into goo kills immediately even if jump is mashed.
  const wFall = FI.build(def, 0);
  wFall.fire.x = 10.6 * T;
  wFall.fire.y = 4.2 * T;
  wFall.fire.grounded = false;
  wFall.fire.onStone = false;
  wFall.fire.poolGraceT = 0;
  for (let f = 0; f < 60 && wFall.state === 'play'; f++) {
    stepN(FI, wFall, { fire: { l: false, r: false, j: f % 2 === 0 }, ice: { l: false, r: false, j: false } }, 1);
  }
  assert.equal(wFall.state, 'dead', 'falling into a goo lake cannot pogo-jump out');
});

test('Fire & Ice buffers early jump presses and distinguishes quick taps from held jumps', () => {
  const FI = loadEngine();
  const T = FI.T;
  const def = {
    name: 'tap-and-buffer',
    map: [
      '############################',
      '#..........................#',
      '#..........................#',
      '#..........................#',
      '#..........................#',
      '#I.F.......................#',
      '##########GGG###############'
    ]
  };

  // A 7-frame quick tap at running speed clears a 3-tile pool while staying lower than a held jump.
  const wTap = FI.build(def, 0);
  wTap.fire.x = 9.0 * T;
  wTap.fire.vx = FI.PH.speed;
  const startY = wTap.fire.y;
  let tapApex = startY;
  for (let f = 0; f < 55; f++) {
    stepN(FI, wTap, { fire: { l: false, r: true, j: f < 7 }, ice: { l: false, r: false, j: false } }, 1);
    tapApex = Math.min(tapApex, wTap.fire.y);
  }
  assert.equal(wTap.state, 'play', 'a quick tap at running speed clears a 3-tile pool');
  assert.ok(wTap.fire.x >= 13 * T, 'landed cleanly past the 3-tile pool');

  const wHold = FI.build(def, 0);
  wHold.fire.x = 3 * T;
  let holdApex = startY;
  for (let f = 0; f < 50; f++) {
    stepN(FI, wHold, { fire: { l: false, r: false, j: f < 24 }, ice: { l: false, r: false, j: false } }, 1);
    holdApex = Math.min(holdApex, wHold.fire.y);
  }
  assert.ok(startY - tapApex < startY - holdApex - 10, 'holding jump rises noticeably higher than a short tap');

  // Buffered press ~8 frames before landing triggers immediately on touchdown.
  const wBuf = FI.build(def, 0);
  stepN(FI, wBuf, { fire: { l: false, r: false, j: true }, ice: { l: false, r: false, j: false } }, 1);
  stepN(FI, wBuf, { fire: { l: false, r: false, j: false }, ice: { l: false, r: false, j: false } }, 1);
  while (!(wBuf.fire.vy > 0 && wBuf.fire.y >= startY - 40)) {
    stepN(FI, wBuf, { fire: { l: false, r: false, j: false }, ice: { l: false, r: false, j: false } }, 1);
  }
  assert.equal(wBuf.fire.grounded, false, 'still airborne when pressing jump early');
  stepN(FI, wBuf, { fire: { l: false, r: false, j: true }, ice: { l: false, r: false, j: false } }, 1);
  let relaunched = false;
  for (let f = 0; f < 14; f++) {
    stepN(FI, wBuf, { fire: { l: false, r: false, j: false }, ice: { l: false, r: false, j: false } }, 1);
    if (wBuf.fire.vy < -300) relaunched = true;
  }
  assert.equal(relaunched, true, 'early buffered jump triggers upon touchdown');
});

test('Fire & Ice forgives ceiling corners and ledge lips while keeping Level 5 crate-cliff puzzle intact', () => {
  const FI = loadEngine();
  const T = FI.T;
  const def = {
    name: 'corners',
    map: [
      '##################',
      '#................#',
      '#................#',
      '#...####..####...#',
      '#................#',
      '#.......IF.......#',
      '##################'
    ]
  };

  // Ceiling corner nudge
  const wCeil = FI.build(def, 0);
  wCeil.fire.x = 8 * T - 4;
  wCeil.fire.y = 4 * T + 2;
  wCeil.fire.vy = -440;
  wCeil.fire.grounded = false;
  stepN(FI, wCeil, { fire: { l: false, r: false, j: true }, ice: { l: false, r: false, j: false } }, 4);
  assert.ok(wCeil.fire.vy < -250 && wCeil.fire.y < 4 * T, 'nudges past ceiling corner without bonking');

  // Ledge step-up
  const wLedge = FI.build(def, 0);
  wLedge.fire.x = 10 * T - wLedge.fire.w;
  wLedge.fire.y = 3 * T - wLedge.fire.h + 5;
  wLedge.fire.vx = FI.PH.speed;
  wLedge.fire.vy = 110;
  wLedge.fire.grounded = false;
  stepN(FI, wLedge, { fire: { l: false, r: true, j: false }, ice: { l: false, r: false, j: false } }, 4);
  assert.equal(wLedge.fire.y + wLedge.fire.h, 3 * T, 'steps up 5 px onto ledge top');
  assert.ok(wLedge.fire.x > 10 * T - wLedge.fire.w, 'keeps moving forward onto ledge');

  // Puzzle invariant: Level 5's 3-tile sheer right cliff (row 13..15 cols 22+) cannot be scaled without the crate!
  for (let jf = 1; jf <= 45; jf++) {
    const w5 = FI.build(FI.LEVELS[4], 4);
    w5.boxes.length = 0;
    w5.fire.x = 16 * T;
    for (let f = 1; f <= 85; f++) {
      stepN(FI, w5, { fire: { l: false, r: true, j: f >= jf && f < jf + 26 }, ice: { l: false, r: false, j: false } }, 1);
      assert.ok(!(w5.fire.y + w5.fire.h <= 13 * T && w5.fire.x >= 22 * T && w5.fire.grounded), '3-tile cliff cannot be climbed without crate');
    }
  }
});

test('Fire & Ice channels, levers, crate-weighted buttons, win stars and save v2 helpers work deterministically', () => {
  const FI = loadEngine();
  const T = FI.T;

  // Level 4 paired buttons: standing on button activates channel 0; leaving deactivates it
  const w4 = FI.build(FI.LEVELS[3], 3);
  const bt0 = w4.buttons[0];
  w4.fire.x = bt0.x;
  w4.fire.y = bt0.y + bt0.h - w4.fire.h;
  stepN(FI, w4, { fire: { l: false, r: false, j: false }, ice: { l: false, r: false, j: false } }, 2);
  assert.equal(w4.channels[0], true, 'button presses activate linked channel');
  w4.fire.x = 2 * T;
  stepN(FI, w4, { fire: { l: false, r: false, j: false }, ice: { l: false, r: false, j: false } }, 2);
  assert.equal(w4.channels[0], false, 'releasing all buttons deactivates linked channel');

  // Stars calculation: 1 clear + 1 all gems + 1 par time
  const w1 = FI.build(FI.LEVELS[0], 0);
  w1.state = 'won';
  w1.t = w1.par + 5;
  assert.equal(FI.starsFor(w1).stars, 1, 'clear alone awards 1 star');
  w1.gemsGot.fire = w1.gemsTotal.fire;
  w1.gemsGot.ice = w1.gemsTotal.ice;
  assert.equal(FI.starsFor(w1).stars, 2, 'clear + all gems awards 2 stars');
  w1.t = w1.par - 3;
  assert.equal(FI.starsFor(w1).stars, 3, 'clear + all gems + par time awards 3 stars');

  // Save v2 sanitization & old-save reset
  const resetOld = FI.sanitizeSave({ v: 1, unlocked: 12, best: { 0: { stars: 3, time: 10 } } });
  assert.equal(resetOld.v, 2);
  assert.equal(resetOld.unlocked, 1, 'old v1 saves cleanly reset to fresh v2 save');
  assert.equal(resetOld.solo, false, 'fresh default save starts in 2P mode');
  assert.equal(FI.sanitizeSave({ v: 2, solo: true }).solo, true, 'explicit solo save stays 1P');
  assert.equal(FI.sanitizeSave({ v: 2, solo: false }).solo, false, 'explicit duo save stays 2P');
  assert.equal(FI.totalStars(resetOld), 0);

  const valid = FI.sanitizeSave({
    v: 2,
    unlocked: 99,
    solo: true,
    hat: 'crown',
    best: { 0: { stars: 3, time: 11.4 }, 1: { stars: 3, time: 15.2 } }
  });
  assert.equal(valid.unlocked, FI.LEVELS.length, 'unlocked clamped to level count');
  assert.equal(valid.hat, 'crown', 'hat allowed once star requirement (6★) is met');
  assert.equal(FI.sanitizeSave({ v: 2, unlocked: 2, hat: 'star', best: {} }).hat, 'none', 'locked hat rejected');

  // Time formatting edge cases
  assert.equal(FI.formatTime(9.96), '0:10.0');
  assert.equal(FI.formatTime(59.96), '1:00.0');
  assert.equal(FI.formatTime(0), '0:00.0');
});

test('levels 1 to 8 gently return a fallen hero to the last stone; levels 9 to 15 still end the level', () => {
  const FI = loadEngine();
  assert.equal(FI.LEVELS.slice(0, 8).every(d => d.gentle), true, 'levels 1 to 8 are gentle (including L6-L8)');
  assert.equal(FI.LEVELS.slice(8).some(d => d.gentle), false, 'levels 9 to 15 are not gentle');

  // Level 6: Fire walks straight into the water pit -> gentle respawn back to stone, level continues.
  const w6 = FI.build(FI.LEVELS[5], 5), seen6 = [];
  for (let f = 0; f < 240; f++) {
    FI.step(w6, { fire: { l: false, r: true, j: false }, ice: { l: false, r: false, j: false } }, 1 / 60);
    seen6.push(...w6.events.map(e => e.t)); w6.events.length = 0;
  }
  assert.equal(w6.state, 'play', 'Level 6 keeps going after hazard fall');
  assert.ok(seen6.includes('respawn') && !seen6.includes('dead'), `Level 6 gently respawns (${[...new Set(seen6)]})`);
  assert.equal(w6.fire.alive, true);

  // Level 9 (non-gentle): walking into goo still ends the level.
  const w9 = FI.build(FI.LEVELS[8], 8);
  for (let f = 0; f < 240 && w9.state === 'play'; f++) {
    stepN(FI, w9, { fire: { l: false, r: true, j: false }, ice: { l: false, r: false, j: false } }, 1);
  }
  assert.equal(w9.state, 'dead', 'Level 9 still ends on hazard fall');
});

test('1P Auto-Follow Buddy AI follows safely over jumpable pools, stops before wide hazards, holds switches, and clears Level 1', () => {
  const FI = loadEngine();
  const T = FI.T;

  // 1. Level 1: control ONLY Fire (zero swaps) — Buddy Ice jumps lava, climbs stairs, collects gems, enters Ice door!
  const w1 = FI.build(FI.LEVELS[0], 0);
  const steps = [
    { t: 'rjmp', take: 16, land: 20, hold: 22 },
    { t: 'go', col: 24 },
    { t: 'jmp', col: 26, hold: 22 },
    { t: 'jmp', col: 24, hold: 22 },
    { t: 'door' }
  ];
  let si = 0, st = {}, iceRespawns = 0;
  for (let f = 0; f < 60 * 15 && w1.state === 'play'; f++) {
    const fInp = { l: false, r: false, j: false };
    const h = w1.fire, cx = h.x + h.w / 2;
    if (si < steps.length) {
      const c = steps[si];
      let done = false;
      if (c.t === 'rjmp') {
        const tx = (c.take + 0.5) * T, lx = (c.land + 0.5) * T;
        if (!st.launched) { fInp.r = true; if (cx >= tx - 4 && h.grounded) { fInp.j = true; st.launched = true; st.air = 0; } }
        else { st.air++; if (st.air < c.hold) fInp.j = true; if (lx - cx > 4) fInp.r = true; else if (lx - cx < -4) fInp.l = true; done = st.air >= 6 && h.grounded && Math.abs(lx - cx) <= 12; }
      } else if (c.t === 'go' || c.t === 'door') {
        const tx = c.t === 'door' ? w1.doors.fire.x + w1.doors.fire.w / 2 : (c.col + 0.5) * T;
        if (tx - cx > 3) fInp.r = true; else if (tx - cx < -3) fInp.l = true;
        done = Math.abs(tx - cx) <= 4;
      } else if (c.t === 'jmp') {
        const tx = (c.col + 0.5) * T;
        if (!st.launched) { if (h.grounded) { fInp.j = true; st.launched = true; st.air = 0; } }
        else { st.air++; if (st.air < c.hold) fInp.j = true; }
        if (tx - cx > 4) fInp.r = true; else if (tx - cx < -4) fInp.l = true;
        done = st.launched && st.air >= 6 && h.grounded && Math.abs(tx - cx) <= 12;
      }
      if (done) { si++; st = {}; }
    }
    const iInp = FI.buddyInput(w1, 'fire');
    FI.step(w1, { fire: fInp, ice: iInp }, 1 / 60);
    for (const e of w1.events) if (e.t === 'respawn' && e.kind === 'ice') iceRespawns++;
    w1.events.length = 0;
  }
  assert.equal(w1.state, 'won', 'Buddy AI clears Level 1 cleanly alongside Fire without a single hero swap');
  assert.equal(iceRespawns, 0, 'Buddy AI never falls into lava on Level 1');
  assert.equal(w1.gemsGot.ice, w1.gemsTotal.ice, 'Buddy AI collects Ice gems along the path');

  // 2. Level 3 (non-gentle): Fire crosses 6-tile lava pool, Buddy Ice MUST stop safely on stone bank.
  const w3 = FI.build({ ...FI.LEVELS[2], gentle: false }, 2);
  for (let f = 0; f < 60 * 5 && w3.state === 'play'; f++) {
    const fInp = { l: false, r: w3.fire.x < 16 * T, j: false };
    FI.step(w3, { fire: fInp, ice: FI.buddyInput(w3, 'fire') }, 1 / 60);
    w3.events.length = 0;
  }
  assert.equal(w3.state, 'play', 'Buddy AI stops safely before wide 6-tile deadly lava pool');
  assert.equal(w3.ice.alive, true);
  assert.ok(w3.ice.x < 9 * T, 'Buddy Ice remains on stone bank before lava');

  // 3. Level 4: Buddy Ice steps onto the nearby companion switch (col 8) and extends the bridge for Fire.
  const w4 = FI.build(FI.LEVELS[3], 3);
  for (let f = 0; f < 60 * 4 && w4.state === 'play'; f++) {
    const fInp = { l: false, r: w4.fire.x < 9.2 * T, j: false };
    FI.step(w4, { fire: fInp, ice: FI.buddyInput(w4, 'fire') }, 1 / 60);
    w4.events.length = 0;
  }
  assert.equal(w4.channels[0], true, 'Buddy AI activates companion switch channel 0');
  assert.ok(w4.platforms[0].prog >= 0.95, 'Companion bridge extends across goo for Fire');
});

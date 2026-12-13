import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

function loadEngine() {
  const sandbox = { window: {}, Math, Number, Array, Object, isFinite };
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(repo, 'games/blob-battle/engine.js'), 'utf8'), sandbox);
  return sandbox.window.BB_ENGINE;
}

const E = loadEngine();

test('creates tight 1600x1600 arena with welcoming pellet ring and triple-sized candies', () => {
  const st = E.create({ arenaIdx: 0, rng: 42 });
  assert.equal(st.ws, 1600);
  assert.equal(st.timeLeft, 60);
  assert.equal(st.roundActive, false);
  assert.equal(st.player.m, 40);
  assert.equal(st.player.x, 800);
  assert.equal(st.player.y, 800);
  assert.equal(st.bumpers.length, 4);

  const nearPlayer = st.pellets.filter(p => Math.hypot(p.x - 800, p.y - 800) < 90);
  assert.ok(nearPlayer.length >= 10, 'welcoming pellet ring surrounds spawn');
  const belowPlayer = st.pellets.find(p => Math.abs(p.x - 800) < 8 && p.y > 800 && p.y < 870);
  assert.ok(belowPlayer, 'pellet directly below spawn for instant downward chomp');
  assert.ok(st.pellets.some(p => p.kind === 'normal' && p.r >= 15 && p.val >= 4), 'triple-sized normal pellets');
  assert.ok(st.pellets.some(p => p.kind === 'star' && p.r >= 24 && p.val >= 15), 'Mega-Candy stars');
});

test('idle pre-round sandbox keeps timer paused and player stationary until roundActive', () => {
  const st = E.create({ arenaIdx: 0, rng: 123, roundActive: false });
  const x0 = st.player.x, y0 = st.player.y;
  for (let i = 0; i < 120; i++) E.step(st, 1 / 60, { hasTarget: true, targetX: 200, targetY: 200 });
  assert.equal(st.timeLeft, 60, 'timer does not tick before roundActive');
  assert.equal(st.player.m, 40, 'idle sandbox does not consume pellets');
  assert.ok(Math.hypot(st.player.x - x0, st.player.y - y0) < 2, 'player stays calmly centered');
});

test('mouse glide and keyboard movement smoothly steer slime and eat pellets', () => {
  const st = E.create({ arenaIdx: 0, rng: 7, roundActive: true, noBots: true });
  // Mouse glide up-left
  for (let i = 0; i < 30; i++) E.step(st, 1 / 60, { hasTarget: true, targetX: 300, targetY: 300 });
  assert.ok(st.player.x < 720 && st.player.y < 720, 'mouse target glides slime up-left');
  assert.ok(st.player.m > 40, 'gliding into welcoming ring eats pellets immediately');

  // Keyboard move right
  const xBefore = st.player.x;
  for (let i = 0; i < 30; i++) E.step(st, 1 / 60, { moveX: 1, moveY: 0 });
  assert.ok(st.player.x > xBefore + 80, 'keyboard direction steers slime briskly right');
});

test('Dash-Bite bursts forward, respects cooldown, and pops/chomps smaller or equal bots', () => {
  const st = E.create({ arenaIdx: 0, rng: 99, roundActive: true, noBots: true });
  st.player.invuln = 0;
  // Add a target bot right in front of the player (equal-ish mass 42 vs player 40!)
  const bot = {
    ...st.player, id: 999, isBot: true, name: 'بطبوط', colorIdx: 2,
    x: st.player.x + 85, y: st.player.y, m: 42, r: E.radius(42), dr: E.radius(42),
    alive: true, invuln: 0, dashT: 0, dashCd: 0, vx: 0, vy: 0, bx: 0, by: 0,
    tx: st.player.x + 85, ty: st.player.y, aiT: 99
  };
  st.slimes.push(bot);

  const dashed = E.triggerDash(st, st.player, 1, 0);
  assert.equal(dashed, true);
  assert.ok(st.player.dashT > 0 && st.player.dashCd > 0);
  assert.equal(E.triggerDash(st, st.player, 1, 0), false, 'dash respects cooldown');

  let sawChomp = false;
  for (let i = 0; i < 20; i++) {
    const evs = E.step(st, 1 / 60, { moveX: 1, moveY: 0 });
    if (evs.some(e => e.type === 'chomp' || e.type === 'bite')) sawChomp = true;
  }
  assert.equal(sawChomp, true, 'Dash-Bite chomps/bites rival bot in front');
  assert.ok(st.player.m > 50, 'player gains bonus mass from Dash-Bite');
});

test('forgiving bumper knockback pops ~25% mass and grants 2.0s invulnerability instead of instant death', () => {
  const st = E.create({ arenaIdx: 0, rng: 55, roundActive: true, noBots: true });
  st.pellets.length = 0;
  st.player.m = 100;
  st.player.r = E.radius(100);
  st.player.invuln = 0;

  // Place a giant bot overlapping player
  const giant = {
    ...st.player, id: 777, isBot: true, name: 'زلابية', colorIdx: 3,
    x: st.player.x + 20, y: st.player.y, m: 240, r: E.radius(240), dr: E.radius(240),
    alive: true, invuln: 0, dashT: 0, dashCd: 0, vx: 0, vy: 0, bx: 0, by: 0,
    tx: st.player.x, ty: st.player.y, aiT: 99
  };
  st.slimes.push(giant);

  const evs = E.step(st, 1 / 60, {});
  const bump = evs.find(e => e.type === 'playerBump');
  assert.ok(bump, 'bigger slime triggers forgiving playerBump');
  assert.equal(st.player.alive, true, 'player is NEVER one-shot killed');
  assert.equal(st.over, false, 'match continues after bumper knockback');
  assert.equal(bump.loss, 25, 'pops off 25% mass');
  assert.equal(st.player.m, 75, 'mass reduced by 25%');
  assert.ok(st.player.invuln >= 1.9, 'grants ~2.0s invulnerability shield');
  assert.equal(st.blobs.length, 4, 'scatters 4 reclaimable jelly drops');

  // Repeated overlap during invulnerability causes zero additional loss
  giant.x = st.player.x + 10; giant.y = st.player.y;
  const evs2 = E.step(st, 1 / 60, {});
  assert.equal(evs2.some(e => e.type === 'playerBump'), false, 'shield prevents chain-bumps');
  assert.equal(st.player.m, 75);
});

test('early Crown Victory triggers at arena goal when rank #1, and 60s timer ends match cleanly', () => {
  const st = E.create({ arenaIdx: 0, rng: 11, roundActive: true });
  st.player.m = st.arena.goal + 10;
  st.player.r = E.radius(st.player.m);
  const evs = E.step(st, 1 / 60, {});
  assert.equal(st.over, true);
  assert.equal(st.won, true);
  assert.equal(st.endReason, 'crown');
  assert.equal(st.stars, 3);
  assert.ok(evs.some(e => e.type === 'matchEnd' && e.reason === 'crown'));

  // Timer expiry test
  const st2 = E.create({ arenaIdx: 0, rng: 12, roundActive: true, matchTime: 1.0 });
  st2.player.m = 210; st2.player.peakMass = 210;
  for (let i = 0; i < 80 && !st2.over; i++) E.step(st2, 1 / 60, {});
  assert.equal(st2.over, true);
  assert.equal(st2.endReason, 'time');
  assert.equal(st2.won, true);
});

test('bouncy arena walls and DDA bot mass cap work as designed', () => {
  const st = E.create({ arenaIdx: 0, rng: 21, roundActive: true, dda: { botMaxRatio: 1.15 } });
  const bot = st.slimes.find(s => s.isBot);
  bot.m = 400; // far above 1.15 * player(40)
  for (let i = 0; i < 60; i++) E.step(st, 1 / 60, {});
  assert.ok(bot.m < 400, 'DDA mass ceiling gently pulls oversized bots back toward fair range');

  // Wall bounce
  st.player.x = 10; st.player.vx = -300;
  const evs = E.step(st, 1 / 60, { moveX: -1, moveY: 0 });
  assert.ok(st.player.x >= st.player.r * 0.8, 'player kept inside arena');
  assert.ok(st.player.bx > 0, 'bouncy wall pushes slime back inside');
  assert.ok(evs.some(e => e.type === 'wallBounce'));
});

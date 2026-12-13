import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { performance } from 'node:perf_hooks';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

const require = createRequire(import.meta.url);
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

const RSData = require('../../games/robo-swarm/data.js');
const RSEngine = require('../../games/robo-swarm/engine.js');

test('dual Node exports & browser globals work cleanly with Arabic-only labels and >=240px magnet', () => {
  assert.ok(RSData && RSEngine);
  assert.equal(RSData.arenas.length, 3);
  assert.equal(RSData.difficulties.length, 3);
  assert.equal(RSData.upgrades.length, 5);
  assert.equal(RSData.skins.length, 5);
  assert.ok(RSData.MAGNET_BASE >= 240, 'giant >=240px magnetic bolt vacuum');
  for (const d of RSData.difficulties) assert.ok(d.magnetBase >= 240, `${d.id} magnet >= 240px`);

  const browserCtx = { window: {} };
  vm.createContext(browserCtx);
  for (const f of ['data.js', 'engine.js']) {
    const src = readFileSync(path.join(repo, 'games/robo-swarm', f), 'utf8');
    assert.ok(!/\bKit\b/.test(src), `${f} must not reference Kit`);
    assert.ok(!/\bdocument\b|\blocalStorage\b|\bMath\.random\b/.test(src), `${f} must stay pure`);
    vm.runInContext(src, browserCtx, { filename: f });
  }
  assert.ok(browserCtx.window.RSData);
  assert.ok(browserCtx.window.RSEngine);

  for (const u of RSData.upgrades) {
    assert.ok(!/[A-Za-z]/.test(u.name), `upgrade name must be Arabic: ${u.name}`);
    assert.ok(!/[A-Za-z]/.test(u.popup), `upgrade popup must be Arabic: ${u.popup}`);
  }
});

test('Wave 1 opens with 3 friendly slow starter bots and defers combat until first player input', () => {
  const run = RSEngine.createRun({ arena: 'spark', difficulty: 'easy', players: 1, seed: 10 });
  assert.equal(run.started, false);
  assert.equal(run.enemies.length, 3, 'opens with 3 friendly slow starter bots, not 8-bot encirclement');

  // Idle frames before input keep clock at 0 and produce zero events/shots
  for (let i = 0; i < 60; i++) RSEngine.step(run, 1 / 60, [{}]);
  assert.equal(run.started, false);
  assert.equal(run.t, 0);
  assert.equal(run.shots.length, 0);
  assert.equal(run.events.length, 0);

  // First directional or mouse input starts live combat immediately
  const startX = run.mechs[0].x;
  for (let i = 0; i < 15; i++) RSEngine.step(run, 1 / 60, [{ x: 1, y: 0 }]);
  assert.equal(run.started, true);
  assert.ok(run.mechs[0].x > startX + 60);

  // 1-hand mouse follow steers smoothly toward pointer and keyboard overrides immediately
  const beforeMouseY = run.mechs[0].y;
  for (let i = 0; i < 20; i++) {
    RSEngine.step(run, 1 / 60, [{ x: 0, y: 0, mouse: true, tx: run.mechs[0].x, ty: beforeMouseY - 220 }]);
  }
  assert.ok(run.mechs[0].y < beforeMouseY - 50, 'mech glides smoothly toward pointer');

  const xBeforeOverride = run.mechs[0].x;
  for (let i = 0; i < 12; i++) {
    RSEngine.step(run, 1 / 60, [{ x: -1, y: 0, mouse: true, tx: xBeforeOverride + 400, ty: run.mechs[0].y }]);
  }
  assert.ok(run.mechs[0].x < xBeforeOverride - 40, 'keyboard overrides mouse immediately');
});

test('radial Blast Shield pushes nearby bots far back, clears enemy shots, and grants brief invuln', () => {
  const run = RSEngine.createRun({ arena: 'spark', difficulty: 'easy', players: 1, seed: 22, started: true, opening: false });
  const p = run.mechs[0];
  const bot = RSEngine.spawnEnemy(run, 0, p.x + 80, p.y);
  const botStartX = bot.x;
  const botStartHp = bot.hp;

  RSEngine.step(run, 1 / 60, [{ x: 0, y: 0, shield: 1 }]);
  assert.ok(p.shieldCd > 1.0, 'Blast Shield enters cooldown');
  assert.ok(p.invuln > 0.4, 'Blast Shield grants brief invulnerability');
  assert.equal(run.shieldsUsed, 1);
  assert.ok(bot.x > botStartX + 70 || bot.hp <= 0, 'radial Blast Shield knocks nearby bot far back');
  assert.ok(bot.hp < botStartHp, 'Blast Shield damages nearby bot');
});

test('giant 240px bolt vacuum triggers first 1-click upgrade card within ~8 seconds and equips SAW/ZAP/MISSILES/DUCK TORNADO', () => {
  const run = RSEngine.createRun({ arena: 'spark', difficulty: 'easy', players: 1, seed: 33, started: true });
  let leveledAt = -1;
  // Simple gentle player movement toward bolts/arena center for up to 10s
  for (let i = 0; i < 600; i++) {
    const ang = i * 0.03;
    RSEngine.step(run, 1 / 60, [{ x: Math.cos(ang) * 0.4, y: Math.sin(ang) * 0.4 }]);
    if (run.pendingChoices) { leveledAt = run.t; break; }
  }
  assert.ok(leveledAt > 0 && leveledAt <= 8.5, `expected first upgrade card within ~8s, got ${leveledAt.toFixed(2)}s`);
  assert.equal(run.pendingChoices.length, 3, 'offers 3 exciting 1-click upgrade cards');
  assert.ok(run.pendingChoices.every((k) => k >= 1 && k <= 4), 'first upgrade offers signature toys (SAW/MISSILES/ZAP/DUCK)');

  // Picking Duck Tornado equips level 1 and spawns swirling rubber ducks
  run.pendingChoices = [1, 3, 4];
  assert.equal(RSEngine.pickUpgrade(run, 4), true);
  assert.equal(run.pendingChoices, null);
  assert.equal(run.mechs[0].lv[4], 1);
  assert.ok(run.ducks.length >= 2, 'Duck Tornado spawns swirling rubber ducks');

  // Verify SAW, MISSILES, ZAP all upgrade and function in combat
  for (const k of [1, 2, 3]) {
    run.pendingChoices = [k];
    RSEngine.pickUpgrade(run, k);
    assert.equal(run.mechs[0].lv[k], 1);
  }
  RSEngine.spawnEnemy(run, 2, run.mechs[0].x + 170, run.mechs[0].y + 20);
  RSEngine.spawnEnemy(run, 3, run.mechs[0].x - 160, run.mechs[0].y - 30);
  const killsBefore = run.kills;
  for (let i = 0; i < 90; i++) {
    if (run.pendingChoices) RSEngine.pickUpgrade(run, run.pendingChoices[0]);
    RSEngine.step(run, 1 / 60, [{ x: 0, y: 0 }]);
  }
  assert.ok(run.kills > killsBefore || run.shots.some((s) => s.kind === 1), 'upgraded weapons tear through bots');
});

test('snappy 55s wave rush spawns King Robot with weak-point crits and victory', () => {
  const run = RSEngine.createRun({ arena: 'magma', difficulty: 'hero', players: 1, seed: 77, started: true });
  assert.equal(run.wave, 1);

  run.t = 17.98; RSEngine.step(run, 0.04, [{}]); assert.equal(run.wave, 2);
  run.t = 37.98; RSEngine.step(run, 0.04, [{}]); assert.equal(run.wave, 3);
  run.t = 54.98; RSEngine.step(run, 0.04, [{}]); assert.equal(run.wave, 4);
  assert.equal(run.bossSpawned, true, 'King Robot spawns at 55s');

  const boss = run.enemies.find((e) => e.kind === 5);
  assert.ok(boss, 'King Robot entity present');

  let sawWeak = false;
  for (let i = 0; i < 300; i++) {
    run.mechs[0].invuln = 1;
    if (run.pendingChoices) RSEngine.pickUpgrade(run, run.pendingChoices[0]);
    RSEngine.step(run, 1 / 60, [{}]);
    if (boss.weakOpen) { sawWeak = true; break; }
  }
  assert.equal(sawWeak, true, 'King Robot exposes 2x weak point');

  const hpBeforeCrit = boss.hp;
  RSEngine.damageEnemy(run, boss, 50, 0, 0);
  assert.equal(hpBeforeCrit - boss.hp, 100, 'weak point deals 2x critical damage');

  boss.weakOpen = false;
  RSEngine.damageEnemy(run, boss, Math.ceil(boss.hp - boss.maxHp * 0.45), 0, 0);
  assert.equal(boss.phase2, true, 'hero difficulty triggers Boss Phase 2');

  RSEngine.damageEnemy(run, boss, boss.hp + 50, 0, 0);
  assert.equal(run.bossDefeated, true);
  assert.equal(run.state, 'win');
  assert.ok(run.stars >= 1 && run.stars <= 3);
});

test('2P co-op hologram ring revives fallen partner in 1.5s and loses only when both mechs fall', () => {
  const run = RSEngine.createRun({ arena: 'orbit', difficulty: 'normal', players: 2, seed: 55, started: true });
  const [p1, p2] = run.mechs;

  while (p2.alive) { p2.invuln = 0; RSEngine.hurtMech(run, p2); }
  assert.equal(p2.alive, false);
  assert.equal(run.state, 'play', 'round continues while P1 stands');

  p1.x = p2.x + 20; p1.y = p2.y;
  run.enemies.length = 0;
  for (let i = 0; i < 100; i++) {
    RSEngine.step(run, 1 / 60, [{}, {}]);
    run.enemies.length = 0;
    if (p2.alive) break;
  }
  assert.equal(p2.alive, true, 'P2 revived in 1.5s');
  assert.equal(run.revives, 1);

  while (p1.alive) { p1.invuln = 0; RSEngine.hurtMech(run, p1); }
  while (p2.alive) { p2.invuln = 0; RSEngine.hurtMech(run, p2); }
  assert.equal(run.state, 'over');
});

test('DDA scaling, orbit warp pad, and 75-second crowded simulation stay fast for slow lab PCs', () => {
  const easy = RSEngine.createRun({ difficulty: 'easy', ddaMul: 0.80, arena: 'spark', started: true });
  const hard = RSEngine.createRun({ difficulty: 'hero', ddaMul: 1.22, arena: 'orbit', started: true });
  const eEasy = RSEngine.spawnEnemy(easy, 2, 400, 400);
  const eHard = RSEngine.spawnEnemy(hard, 2, 400, 400);
  assert.ok(eHard.maxHp > eEasy.maxHp);
  assert.ok(eHard.speed > eEasy.speed);

  const warp0 = hard.arena.warps[0], warp1 = hard.arena.warps[1];
  hard.mechs[0].x = warp0.x; hard.mechs[0].y = warp0.y;
  RSEngine.step(hard, 1 / 60, [{}]);
  assert.ok(Math.hypot(hard.mechs[0].x - warp1.x, hard.mechs[0].y - warp1.y) < 30, 'warp pad teleports mech');

  const perfRun = RSEngine.createRun({ difficulty: 'hero', arena: 'spark', players: 2, seed: 99, started: true });
  const t0 = performance.now();
  for (let i = 0; i < 75 * 60; i++) {
    perfRun.mechs[0].invuln = 1; perfRun.mechs[1].invuln = 1;
    if (perfRun.pendingChoices) RSEngine.pickUpgrade(perfRun, perfRun.pendingChoices[0]);
    const ang = i * 0.04;
    RSEngine.step(perfRun, 1 / 60, [
      { x: Math.cos(ang), y: Math.sin(ang), shield: i % 120 === 0 ? 1 : 0 },
      { x: -Math.sin(ang), y: Math.cos(ang), shield: i % 150 === 0 ? 1 : 0 }
    ]);
    if (perfRun.state !== 'play') break;
  }
  const elapsedMs = performance.now() - t0;
  assert.ok(elapsedMs < 800, `75s simulation took ${elapsedMs.toFixed(1)}ms (expected < 800ms)`);
});

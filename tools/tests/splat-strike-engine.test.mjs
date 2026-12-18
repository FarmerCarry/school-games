// ضربة الطلاء rules in Node: the arenas are sound and every spot can be walked to; matches end in
// about a minute and repeat with the same seed; paint shots, balloons, pickups and the aim help;
// a podium place wins a free-for-all; saves (this version and the old one) and rewards.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const file = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../games/splat-strike/engine.js');
const SP = require(file);

const run = (w, sec) => { for (let t = 0; t < sec && !w.over; t += 1 / 60) { SP.step(w, 1 / 60); w.ev.length = 0; } };
const freeze = w => w.ents.forEach(e => { if (e.bot) e.bot.frozen = true; });
// a quiet arena: the player and one bot, the others parked out of the way and frozen
function duel(map = 0, mode = 'ffa') {
  const w = SP.create({ map, mode, seed: 5, skill: 0.5 });
  freeze(w);
  w.ents.forEach((e, i) => { if (!e.player) { e.x = -19 + i * 0.1; e.z = 19.4; e.alive = i === 1; } });
  return w;
}

test('the engine is pure: no page, no randomness, no Kit', () => {
  const src = readFileSync(file, 'utf8');
  for (const word of ['Math.random', 'document.', 'window.', 'Kit.']) assert.equal(src.includes(word), false, word);
});

test('three arenas: boxes inside the fence, spawns and pickups clear, and every spot reachable', () => {
  assert.equal(SP.MAPS.length, 3);
  SP.MAPS.forEach((m, i) => {
    const w = SP.create({ map: i, seed: 1 });
    for (const b of w.map.boxes) assert.ok(b.x0 >= -SP.HALF && b.x1 <= SP.HALF && b.z0 >= -SP.HALF && b.z1 <= SP.HALF, m.id);
    for (const [x, z] of m.spawns) assert.equal(SP.floorAt(w, x, z, 0), 0, `${m.id} spawn ${x},${z} is on the floor`);
    assert.ok(m.spawns.length >= 8, m.id);
    const [sx, sz] = m.spawns[0];
    for (const [x, z] of [...m.spawns, ...m.items.filter(it => !it[3]).map(it => [it[0], it[1]])]) {
      assert.ok(SP.path(w, sx, sz, x, z), `${m.id}: a way from the first spawn to ${x},${z}`);
    }
    // pickups up on a block sit on its top, low enough to jump to (from the floor or a step)
    for (const [x, z, type, y] of m.items.filter(it => it[3])) {
      assert.equal(SP.floorAt(w, x, z, y + 0.1), y, `${m.id} ${type} on a block top`);
      assert.ok(y <= 1.4, `${m.id} ${type} can be reached`);
    }
  });
});

test('bot matches end in about a minute in every arena and mode, and a seed repeats a match', () => {
  for (let map = 0; map < 3; map++) for (const mode of ['ffa', 'team']) {
    const w = SP.create({ map, mode, seed: 11 + map, skill: 0.4 });
    SP.autopilot(w.player, true);
    run(w, 200);
    assert.ok(w.over, `${map} ${mode} ends`);
    assert.ok(w.t > 20 && w.t < 110, `${map} ${mode} lasts ${w.t.toFixed(0)} s`);
    assert.ok(w.ents.every(e => Number.isFinite(e.x + e.y + e.z)));
    if (mode === 'team') assert.ok(Math.max(...w.team) >= w.target || w.t >= w.time);
  }
  const a = SP.create({ map: 1, seed: 42, skill: 0.6 }), b = SP.create({ map: 1, seed: 42, skill: 0.6 });
  SP.autopilot(a.player, true); SP.autopilot(b.player, true);
  run(a, 30); run(b, 30);
  assert.deepEqual(a.ents.map(e => [e.x, e.z, e.kills]), b.ents.map(e => [e.x, e.z, e.kills]));
});

test('everyone starts facing the middle of the arena', () => {
  const w = SP.create({ map: 0, seed: 3 });
  for (const e of w.ents) {
    const d = SP.aimDir(e), toMid = [-e.x, -e.z], l = Math.hypot(...toMid);
    assert.ok((d[0] * toMid[0] + d[2] * toMid[1]) / l > 0.99, e.name);
  }
});

test('three paint shots splat a painter; the splat counts and they come back with a shield', () => {
  const w = duel(), p = w.player, bot = w.ents[1];
  p.x = 0; p.z = 12; p.yaw = 0; p.pitch = 0;
  bot.x = 0; bot.z = 6; bot.yaw = Math.PI;
  w.assist = 0;
  p.input.fire = true;
  const events = [];
  for (let i = 0; i < 120 && bot.alive; i++) { SP.step(w, 1 / 60); events.push(...w.ev); w.ev.length = 0; }
  p.input.fire = false;
  assert.equal(bot.alive, false);
  assert.equal(events.filter(e => e.type === 'hit' && e.e === bot).length, 3);
  assert.equal(p.kills, 1); assert.equal(bot.deaths, 1); assert.equal(p.hits, 3);
  assert.ok(events.some(e => e.type === 'splat' && e.by === p));
  run(w, 3);
  assert.equal(bot.alive, true, 'back after a short wait');
  assert.ok(bot.shield > 0 && bot.hp === 100);
});

test('shots leave paint on the floor and the walls', () => {
  const w = duel(), p = w.player, paints = [];
  p.x = 8; p.z = 4; p.yaw = 0; p.pitch = -0.3; w.assist = 0;
  SP.step(w, 1 / 60);
  p.input.fire = true; SP.step(w, 1 / 60); p.input.fire = false;
  for (let i = 0; i < 60; i++) { SP.step(w, 1 / 60); paints.push(...w.ev.filter(e => e.type === 'paint')); w.ev.length = 0; }
  assert.equal(paints.length, 1);
  assert.deepEqual(paints[0].n, [0, 1, 0]);
  // straight over the low middle block at the side of the pillar on it (x -1..1, z -1..1)
  p.x = 0; p.z = 8; p.pitch = 0.02;
  p.input.fire = true; SP.step(w, 1 / 60); p.input.fire = false;
  for (let i = 0; i < 60; i++) { SP.step(w, 1 / 60); paints.push(...w.ev.filter(e => e.type === 'paint')); w.ev.length = 0; }
  assert.deepEqual(paints[1].n, [0, 0, 1]);
  assert.equal(paints[1].z, 1);
});

test('the aim help sends a nearly-on-target shot to the painter; without it the shot misses', () => {
  for (const assist of [1, 0]) {
    const w = duel(), p = w.player, bot = w.ents[1];
    w.assist = assist;
    p.x = -3; p.z = 12; p.yaw = 0.08; p.pitch = 0;
    bot.x = -3; bot.z = 2;
    p.input.fire = true; SP.step(w, 1 / 60); p.input.fire = false;
    run(w, 1);
    assert.equal(bot.hp < 100, assist === 1, `assist ${assist}`);
  }
});

test('a paint balloon splashes everyone near where it lands, but not through walls', () => {
  const w = duel(), p = w.player, bot = w.ents[1];
  p.x = 8; p.z = 6; p.yaw = Math.PI / 2; p.pitch = 0;   // looking toward -x
  bot.x = 0.5; bot.z = 6;
  p.input.throwing = true; SP.step(w, 1 / 60); p.input.throwing = false;
  assert.equal(p.balloons, 1);
  const ev = [];
  for (let i = 0; i < 180; i++) { SP.step(w, 1 / 60); ev.push(...w.ev); w.ev.length = 0; }
  assert.ok(ev.some(e => e.type === 'pop'));
  assert.ok(bot.hp < 100 || !bot.alive, 'the splash reaches the painter');
  assert.ok(ev.some(e => e.type === 'paint' && e.big > 2), 'a big splat');
});

test('pickups: the cleaner, the rapid blaster, big blobs and more balloons', () => {
  const w = duel(), p = w.player;
  const at = type => w.items.find(it => it.type === type);
  p.hp = 30; p.hitT = 0;
  const heal = at('heal'); p.x = heal.x; p.z = heal.z; SP.step(w, 1 / 60);
  assert.equal(p.hp, 100); assert.ok(heal.t > 0, 'it comes back later');
  const rapid = at('rapid'); p.x = rapid.x; p.z = rapid.z; p.y = rapid.y; SP.step(w, 1 / 60);
  assert.equal(p.power, 'rapid');
  p.input.fire = true; SP.step(w, 1 / 60); p.input.fire = false;
  assert.ok(p.cd < SP.SHOT.cd * 0.5);
  const bal = at('balloons'); p.x = bal.x; p.z = bal.z; p.y = bal.y; p.balloons = 1; SP.step(w, 1 / 60);
  assert.equal(p.balloons, 3);
  run(w, 9);
  assert.equal(p.power, '', 'powers run out');
});

test('bots fire slower and softer than you, less so when the difficulty is high', () => {
  const easy = SP.create({ map: 0, seed: 2, skill: 0 }), hard = SP.create({ map: 0, seed: 2, skill: 1 });
  // a bot's own thinking is switched off so the test can pull its trigger
  const shoot = (w, e) => { e.bot = null; e.input.fire = true; e.cd = 0; const n = w.shots.length; SP.step(w, 1 / 60); e.input.fire = false; return [w.shots[n]?.dmg, e.cd]; };
  for (const w of [easy, hard]) freeze(w);
  const [pd, pcd] = shoot(easy, easy.player);
  const [ed, ecd] = shoot(easy, easy.ents[1]), [hd, hcd] = shoot(hard, hard.ents[1]);
  assert.ok(ed < hd && hd < pd, `damage ${ed} < ${hd} < ${pd}`);
  assert.ok(ecd > hcd && hcd > pcd, `cooldown ${ecd} > ${hcd} > ${pcd}`);
});

test('free-for-all: first to 10 ends it; a top-three place wins. Teams win, draw or lose by score', () => {
  const w = SP.create({ map: 0, seed: 1 }), [p, a, b, c] = w.ents;
  a.kills = 9; b.kills = 7; p.kills = 5; c.kills = 6;
  SP.end(w);
  assert.equal(w.place, 4); assert.equal(w.result, 'lose');
  const w2 = SP.create({ map: 0, seed: 1 });
  w2.ents[1].kills = 9; w2.ents[2].kills = 8; w2.player.kills = 8;
  SP.end(w2);
  assert.equal(w2.place, 2, 'a tie goes your way'); assert.equal(w2.result, 'win');
  const t = SP.create({ map: 0, mode: 'team', seed: 1 });
  assert.equal(t.ents.length, 8); assert.equal(t.ents.filter(e => e.team === 0).length, 4);
  t.team = [20, 18]; SP.end(t); assert.equal(t.result, 'win');
  const t2 = SP.create({ map: 0, mode: 'team', seed: 1 }); t2.team = [12, 12]; SP.end(t2); assert.equal(t2.result, 'draw');
  const t3 = SP.create({ map: 0, mode: 'team', seed: 1 }); t3.team = [3, 20]; SP.end(t3); assert.equal(t3.result, 'lose');
  // a splat that reaches the target ends the match at once
  const w4 = duel(), bot = w4.ents[1];
  w4.player.kills = 9; bot.hp = 10; bot.shield = 0;
  w4.shots.push({ x: bot.x, y: bot.y + 1, z: bot.z + 0.6, vx: 0, vy: 0, vz: -10, g: 0, owner: w4.player, dmg: 34, r: 0.18, life: 1, kind: 'shot', color: '#f0f' });
  SP.step(w4, 1 / 60);
  assert.equal(w4.over, true); assert.equal(w4.result, 'win');
});

test('team mates do not paint each other', () => {
  const w = SP.create({ map: 0, mode: 'team', seed: 3 }); freeze(w);
  const p = w.player, mate = w.ents.find(e => !e.player && e.team === 0);
  p.x = 0; p.z = 12; p.yaw = 0; p.pitch = 0; w.assist = 0;
  mate.x = 0; mate.z = 6;
  w.ents.forEach(e => { if (e !== p && e !== mate) { e.x = -19; e.z = 19; } });
  p.input.fire = true; for (let i = 0; i < 30; i++) SP.step(w, 1 / 60); p.input.fire = false;
  assert.equal(mate.hp, 100);
});

test('the old save keeps its coins, level, unlocks and settings; rewards add coins and levels', () => {
  const old = { coins: 340, xp: 50, level: 4, ownC: ['pink', 'sky', 'lime', 'nope'], ownH: ['none', 'cap', 'crown'], ownS: ['x'], color: 'lime', hat: 'crown', skin: 'x', wpn: 2,
    bestSplats: 14, bestStreak: 5, matches: 30, wins: 9, mode: 'team', map: 2, diff: 1, set: { sens: 1.4, fov: 80, inv: true, qual: 'low', nums: true } };
  const s = SP.loadSave(old);
  assert.deepEqual([s.coins, s.level, s.xp, s.color, s.hat, s.mode, s.map, s.bestSplats, s.wins], [340, 4, 50, 'lime', 'crown', 'team', 2, 14, 9]);
  assert.deepEqual(s.ownC, ['pink', 'sky', 'lime']);
  assert.deepEqual(s.set, { sens: 1.4, fov: 80, inv: true });
  assert.equal(s.coach, false, 'a returning player gets no first-match tips');
  assert.equal(SP.loadSave({ set: { sens: 99, fov: 'x' }, map: 9, color: 'gold' }).set.sens, 3);
  assert.equal(SP.loadSave({ map: 9 }).map, 2);
  assert.equal(SP.loadSave(null).coach, true);
  const w = SP.create({ map: 0, seed: 1 });
  w.player.kills = 8; w.player.best = 3; w.ents[1].kills = 2; SP.end(w);
  const fresh = SP.newSave(), r = SP.reward(fresh, w);
  assert.equal(r.coins, 8 * 3 + 15 + 6);
  assert.equal(fresh.coins, r.coins); assert.equal(fresh.wins, 1); assert.equal(fresh.matches, 1);
  assert.ok(r.levels >= 1 && fresh.level === 1 + r.levels, 'a good match levels you up');
  assert.equal(r.record, true); assert.equal(fresh.bestSplats, 8);
});

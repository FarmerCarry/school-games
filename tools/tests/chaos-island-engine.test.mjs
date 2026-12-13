// Deterministic pure-engine tests for Chaos Island (جزيرة الفوضى — Treasure Drop Dash).
// Runs in Node with zero browser/DOM/Kit dependencies.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const E = require(path.join(repo, 'games/chaos-island/engine.js'));

const IDLE = [{ moveX: 0, jumpPressed: false, jumpDown: false, downPressed: false }];

function stepN(world, n, inputFn) {
  const events = [];
  for (let i = 0; i < n; i++) {
    const inp = typeof inputFn === 'function' ? inputFn(world, i) : inputFn;
    events.push(...E.step(world, 1 / 60, inp));
  }
  return events;
}

test('determinism: identical seeds and inputs produce bit-identical state', () => {
  const runOnce = () => {
    const w = E.create({ seed: 98765, tier: 3 });
    stepN(w, 60 * 16, (_, f) => [{
      moveX: f % 120 < 60 ? 1 : -1,
      jumpPressed: f % 55 === 0,
      jumpDown: f % 55 < 10,
      downPressed: false
    }]);
    return {
      t: Math.round(w.t * 100),
      disaster: w.disaster,
      disasterState: w.disasterState,
      actors: w.actors.map(a => [Math.round(a.x * 1e4), Math.round(a.y * 1e4), a.stars, a.score])
    };
  };
  assert.deepEqual(runOnce(), runOnce());
});

test('ready phase waits silently with visible stars & crown until E.launch()', () => {
  const w = E.create({ seed: 111, ready: true });
  assert.equal(w.phase, 'ready');
  assert.ok(w.coins.some(c => c.kind === 'star'), 'golden stars visible on boot');
  assert.ok(w.coins.some(c => c.kind === 'crown'), 'rainbow crown visible on boot');
  const evs = stepN(w, 120, IDLE);
  assert.equal(evs.length, 0, 'zero events while idle in ready phase');
  assert.equal(w.t, 0, 'clock stays frozen at 45s until launch');
  assert.equal(E.launch(w), true);
  assert.equal(w.phase, 'scramble');
});

test('coyote time, jump buffer, drop-through, bouncy drum, and star/crown collection work', () => {
  const w = E.create({ seed: 101 });
  const p = w.actors[0];

  // Jump buffer
  p.x = -3.6; p.y = 1.2; p.ground = false; p.vy = -8;
  stepN(w, 1, [{ moveX: 0, jumpPressed: true, jumpDown: true, downPressed: false }]);
  stepN(w, 12, [{ moveX: 0, jumpPressed: false, jumpDown: true, downPressed: false }]);
  assert.ok(p.vy > 4 || p.y > 0.9, 'buffered jump fires on landing');

  // Coyote time
  p.x = -7.0; p.y = 1.65; p.ground = true; p.platId = 'crate_w1'; p.vy = 0; p.vx = 6.5;
  stepN(w, 4, [{ moveX: 1, jumpPressed: false, jumpDown: false, downPressed: false }]);
  assert.equal(p.ground, false);
  stepN(w, 1, [{ moveX: 1, jumpPressed: true, jumpDown: true, downPressed: false }]);
  assert.ok(p.vy > 10, 'coyote jump fires after leaving ledge');

  // Drop-through one-way platform
  p.x = -3.0; p.y = 3.0; p.ground = true; p.platId = 'bridge'; p.vy = 0;
  stepN(w, 1, [{ moveX: 0, jumpPressed: false, jumpDown: false, downPressed: true }]);
  stepN(w, 12, IDLE);
  assert.ok(p.y < 2.8, 'down drops through one-way bridge');

  // Bouncy drum
  p.x = E.DRUM.x; p.y = E.GROUND_Y + 0.1; p.vy = -2; p.ground = false;
  const evs = stepN(w, 3, IDLE);
  assert.ok(evs.some(e => e.type === 'bounce'), 'drum emits bounce event');
  assert.ok(p.vy > 14, 'drum launches player strongly upward');

  // Rainbow crown collection awards +5 stars
  const crown = w.coins.find(c => c.kind === 'crown' && !c.taken);
  assert.ok(crown, 'rainbow crown available');
  const s0 = p.stars;
  p.x = crown.x; p.y = crown.y - 0.5;
  const cevs = stepN(w, 2, IDLE);
  assert.ok(cevs.some(e => e.type === 'crown' && e.isHuman), 'crown pickup emits crown event');
  assert.ok(p.stars >= s0 + 5, 'rainbow crown grants +5 stars');
});

test('all 4 clear telegraphed disasters (flood, meteor, wind, coconuts) sweep smoothly and spill stars on bonk', () => {
  for (const id of ['flood', 'meteor', 'wind', 'coconuts']) {
    const w = E.create({ seed: 44, schedule: [id], tier: 3 });
    w.nextDisasterAt = 0.2;
    w.actors[0].stars = 6;
    const evs = stepN(w, 60 * 12, IDLE);
    assert.ok(evs.some(e => e.type === 'disasterWarn' && e.disaster === id), `${id} warns clearly`);
    assert.ok(evs.some(e => e.type === 'disasterStart' && e.disaster === id), `${id} starts sweep`);
    assert.ok(evs.some(e => e.type === 'disasterEnd' && e.disaster === id), `${id} ends cleanly`);
    assert.equal(w.actors[0].alive, true, `${id}: bonks spill stars instead of permanent KO`);
  }
});

test('45-second scramble finishes cleanly; active player beats Tier 1 bots and earns stars & coins', () => {
  const w = E.create({ seed: 777, tier: 1 });
  const evs = stepN(w, 60 * 46, world => [E.planCoach(world, world.actors[0], 1.0)]);
  assert.equal(w.finished, true, '45s scramble finishes cleanly');
  assert.ok(evs.some(e => e.type === 'fever'), 'final 10s Treasure Fever triggers');
  assert.equal(w.result.humanMoved, true);
  assert.ok(w.actors[0].stars >= 10, 'active player collects lots of stars (' + w.actors[0].stars + ')');
  assert.ok(w.result.stars >= 2, 'active player earns >= 2 stars');
  assert.ok(w.result.coins > 0 && w.result.score > 0);
});

test('standing still NEVER earns stars or wins across 10 seeds', () => {
  for (let seed = 1; seed <= 10; seed++) {
    const w = E.create({ seed: seed * 97, tier: 1 });
    stepN(w, 60 * 46, IDLE);
    assert.equal(w.finished, true);
    assert.equal(w.actors[0].walk, 0, 'idle player walk stays 0');
    assert.equal(w.result.humanMoved, false);
    assert.equal(w.result.stars, 0);
    assert.equal(w.result.won, false);
    assert.equal(w.result.ddaOutcome, 0);
  }
});

test('2P local mode tracks both human players independently and selects a winner', () => {
  const w = E.create({ seed: 808, duo: true, tier: 2 });
  assert.equal(w.actors.filter(a => a.isHuman).length, 2);
  stepN(w, 60 * 46, world => [E.planCoach(world, world.actors[0], 1.0), IDLE[0]]);
  assert.equal(w.finished, true);
  assert.equal(w.result.duo, true);
  assert.equal(w.result.winner, 'p1', 'active P1 out-collects idle P2');
  assert.ok(w.actors[0].walk > 50);
  assert.equal(w.actors[1].walk, 0);
});

test('DDA tunes bot speed/skill and telegraph window cleanly', () => {
  const lo = E.difficultyParams(1, 0), hi = E.difficultyParams(5, 1);
  assert.ok(hi.botSkill > lo.botSkill);
  assert.ok(hi.botSpeed > lo.botSpeed);
  assert.ok(hi.telegraph < lo.telegraph);
});

test('save validation resets old versions and buyOrEquip handles purchases', () => {
  const fresh = E.loadSave({ v: 4, coins: 9999 });
  assert.equal(fresh.v, E.SAVE_VERSION);
  assert.equal(fresh.coins, 0);

  const valid = E.loadSave({ v: E.SAVE_VERSION, coins: 100, bestScore: 450, bestStars: 3, color: 0, hat: 0 });
  assert.equal(E.buyOrEquip(valid, 'hat', 7), 'poor');
  assert.equal(E.buyOrEquip(valid, 'hat', 3), 'buy');
  assert.equal(valid.coins, 45);
  assert.equal(valid.hat, 3);
  assert.equal(E.buyOrEquip(valid, 'hat', 3), 'equip');
});

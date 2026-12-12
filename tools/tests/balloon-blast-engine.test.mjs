import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { test } from 'node:test';

const require = createRequire(import.meta.url);
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const gameDir = path.join(repo, 'games/balloon-blast');

const BBData = require(path.join(gameDir, 'data.js'));
const BBEngine = require(path.join(gameDir, 'engine.js'));
const BBAI = require(path.join(gameDir, 'ai.js'));

const IDLE = { x: 0, y: 0, throw: false, drop: false, kick: false };

function clearArena(w) {
  for (let r = 1; r < BBEngine.ROWS - 1; r++) {
    for (let c = 1; c < BBEngine.COLS - 1; c++) {
      BBEngine.setTile(w, c, r, BBEngine.EMPTY);
    }
  }
  w.pipes = [];
}

test('dual browser global and CommonJS exports work cleanly with 13x9 grid and 30s arena constants', () => {
  const ctx = vm.createContext({ window: {} });
  ctx.globalThis = ctx;
  for (const f of ['data.js', 'engine.js', 'ai.js']) {
    vm.runInContext(readFileSync(path.join(gameDir, f), 'utf8'), ctx, { filename: f });
  }
  assert.ok(ctx.window.BBData && ctx.window.BBEngine && ctx.window.BBAI);
  assert.equal(BBData.COLS, 13);
  assert.equal(BBData.ROWS, 9);
  assert.equal(BBData.ROUND_TIME, 30);
  assert.equal(BBData.TOSS_DIST, 3);
  assert.equal(BBData.POWERUPS.length, 6);
  assert.equal(BBData.STAGES.length, 6);
  assert.equal(BBData.SKINS.length, 4);
});

test('all stages and generated arenas keep (1,1), (2,1), (3,1) walkable and stay idle until first human action', () => {
  for (const diff of ['easy', 'normal', 'hero']) {
    for (let seed = 1; seed <= 25; seed++) {
      const w = BBEngine.newMatch({ seed, diff });
      assert.equal(w.round, 1);
      assert.equal(w.phase, 'play');
      assert.equal(w.started, false);
      assert.equal(BBEngine.tile(w, 1, 1), BBEngine.EMPTY);
      assert.equal(BBEngine.tile(w, 2, 1), BBEngine.EMPTY);
      assert.equal(BBEngine.tile(w, 3, 1), BBEngine.EMPTY);
    }
  }

  for (const stage of BBData.STAGES) {
    assert.equal(stage.grid.length, 9, `${stage.id} has 9 rows`);
    assert.ok(stage.grid.every(r => r.length === 13), `${stage.id} has 13 cols`);
    const w = BBEngine.newStage({ stage, seed: 7 });
    assert.equal(BBEngine.solid(BBEngine.tile(w, 1, 1)), false, `${stage.id} (1,1) walkable`);
    assert.equal(BBEngine.solid(BBEngine.tile(w, 2, 1)), false, `${stage.id} (2,1) walkable`);
    assert.equal(BBEngine.solid(BBEngine.tile(w, 3, 1)), false, `${stage.id} (3,1) walkable`);
    // Idle frames before human input keep time at 0 and emit zero events
    for (let i = 0; i < 60; i++) BBEngine.step(w, 1 / 60, BBAI.inputs(w));
    assert.equal(w.time, 0, `${stage.id} clock stays paused before first human action`);
    assert.equal(w.events.length, 0, `${stage.id} stays silent before first human action`);
  }
});

test('direct Water-Balloon Toss throws 3 tiles forward over crates and never drops at player feet', () => {
  const w = BBEngine.newStage({ stage: 's1', seed: 5, started: true });
  clearArena(w);
  const p1 = BBEngine.put(w, 0, 2, 3, 0, 0);
  p1.face = 1; // Facing right
  // Place a crate 2 tiles ahead (4,3) and verify balloon arcs 3 tiles forward to (5,3)
  BBEngine.setTile(w, 4, 3, BBEngine.CRATE);

  assert.equal(BBEngine.tryToss(w, p1), true);
  assert.equal(w.balloons.length, 1);
  const b = w.balloons[0];
  assert.ok(b.lob, 'thrown balloon travels in an arc');
  assert.equal(b.lob.tc, 5, 'lands 3 tiles forward (col 2 + 3 = 5), never at feet col 2');
  assert.equal(b.lob.tr, 3);

  // Advance past lob duration -> balloon lands at (5,3) and splashes crate at (4,3)
  for (let i = 0; i < 95; i++) BBEngine.step(w, 1 / 60, w.players.map(() => IDLE));
  assert.equal(BBEngine.tile(w, 4, 3), BBEngine.EMPTY, 'splashed crate destroyed');

  // Cursor-aimed throw directly at a crate within 3 tiles lands on crate & smashes it quickly
  BBEngine.setTile(w, 2, 5, BBEngine.CRATE);
  p1.tossCd = 0;
  assert.equal(BBEngine.tryToss(w, p1, 2, 5), true);
  const b2 = w.balloons[w.balloons.length - 1];
  assert.equal(b2.lob.tc, 2);
  assert.equal(b2.lob.tr, 5);
  for (let i = 0; i < 35; i++) BBEngine.step(w, 1 / 60, w.players.map(() => IDLE));
  assert.equal(BBEngine.tile(w, 2, 5), BBEngine.EMPTY, 'direct crate throw lands & pops swiftly');
});

test('player is 100% immune to own splash on Easy and Stages 1-3, eliminating self-KOs', () => {
  for (const stageId of ['s1', 's2', 's3']) {
    const w = BBEngine.newStage({ stage: stageId, diff: 'hero', seed: 11, started: true });
    clearArena(w);
    const p1 = BBEngine.put(w, 0, 4, 4, 0, 0);
    assert.equal(p1.selfMercy, true, `${stageId} grants self-splash immunity even on hero`);
    const prevShield = p1.shield;
    BBEngine.addBalloon(w, { c: 4, r: 4, fuse: 0, range: 2, owner: 0, team: 0 });
    BBEngine.step(w, 1 / 60, w.players.map(() => IDLE));
    assert.equal(p1.state, 'play', `${stageId} player survives own splash`);
    assert.equal(p1.shield, prevShield, `${stageId} own splash spares shield too`);
    assert.ok(w.events.some(e => e.t === 'mercy' && e.id === 0), 'mercy event emitted');
  }

  // Easy difficulty also grants self-splash immunity even on Stage 4
  const easyS4 = BBEngine.newStage({ stage: 's4', diff: 'easy', seed: 12, started: true });
  assert.equal(easyS4.players[0].selfMercy, true);
});

test('keyboard ArrowRight and 1-hand mouse-steer move P1 cleanly without snagging', () => {
  const w = BBEngine.newStage({ stage: 's1', seed: 3 });
  const p1 = w.players[0];
  const startX = p1.x;
  const goRight = [{ x: 1, y: 0, throw: false, drop: false, kick: false }, IDLE, IDLE, IDLE];
  for (let i = 0; i < 20; i++) BBEngine.step(w, 1 / 60, goRight);
  assert.equal(w.started, true, 'first keyboard move starts the round');
  assert.ok(p1.x - startX > 40, `expected px increase > 40, got ${p1.x - startX}`);

  // Mouse-steer smoothly pulls player toward pointer and stops near sweet throw range
  const w2 = BBEngine.newStage({ stage: 's1', seed: 4 });
  clearArena(w2);
  const p = BBEngine.put(w2, 0, 2, 4, 0, 0);
  const tx = BBEngine.center(6), ty = BBEngine.center(4);
  for (let i = 0; i < 45; i++) {
    BBEngine.step(w2, 1 / 60, [{ x: 0, y: 0, pointerX: tx, pointerY: ty, throw: false, drop: false, kick: false }, IDLE, IDLE, IDLE]);
  }
  assert.equal(w2.started, true, 'mouse-steer starts the round');
  assert.ok(p.x > BBEngine.center(4), `mouse-steer moved hero right toward target (x=${p.x})`);
});

test('30s snappy arena round completes cleanly on KO or timer expiry, and 2P battle has 2 humans', () => {
  // Instant KO victory when all rivals are bubbled
  const w = BBEngine.newStage({ stage: 's1', seed: 8, started: true });
  clearArena(w);
  BBEngine.put(w, 0, 1, 1, 0, 0);
  for (let i = 1; i < w.players.length; i++) BBEngine.put(w, i, 6, 4, 0, 0);
  BBEngine.addBalloon(w, { c: 5, r: 4, fuse: 0.02, range: 2, owner: 0, team: 0 });
  for (let i = 0; i < 5; i++) BBEngine.step(w, 1 / 60, w.players.map(() => IDLE));
  assert.equal(w.phase, 'won');
  assert.equal(w.outcome, 'win');
  assert.ok(w.events.some(e => e.t === 'ko' && e.bubbled), 'rivals trapped in bubbles');

  // 30s timer completion
  const wt = BBEngine.newMatch({ seed: 9, duo: true, started: true });
  assert.equal(wt.roundTime, 30);
  assert.equal(wt.players.filter(p => !p.cpu).length, 2, '2P match has 2 human players');
  wt.players[0].score = 150;
  wt.time = 29.98;
  BBEngine.step(wt, 0.05, wt.players.map(() => IDLE));
  assert.equal(wt.phase, 'end');
  assert.equal(wt.winner, 0);
});

test('AI tosses water balloons, flees splashes, and completes bot matches reliably', () => {
  let totalThrows = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const mw = BBEngine.newMatch({
      seed, diff: 'hero', started: true,
      players: [0, 1, 2, 3].map(i => ({ cpu: true, team: i, tier: 4, skin: BBData.SKINS[i].id }))
    });
    let steps = 0;
    while (mw.phase === 'play' && steps++ < 500) BBEngine.step(mw, 0.1, BBAI.inputs(mw));
    assert.equal(mw.phase, 'end', `30s bot match seed ${seed} finished cleanly`);
    totalThrows += mw.botThrows;
  }
  assert.ok(totalThrows > 30, `bots actively tossed water balloons (${totalThrows})`);
});

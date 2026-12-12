// Candy Merge Blitz (games/merge-2048/engine.js) pure Node unit tests:
// Stage Blitz goals (64->128->256->512->1024->2048->4096), Candy Hammer charge & smash,
// combo streak 4/8 spawns, DDA starter/charge scaling, undo snapshots, and save round-trip.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const sandbox = { window: {}, Math, Date, Number, Array, Object, String, isFinite };
sandbox.globalThis = sandbox.window;
vm.runInNewContext(fs.readFileSync(path.join(repo, 'games/merge-2048/engine.js'), 'utf8'), sandbox);
const E = sandbox.window.M2048Engine;

function seqRng(vals) {
  let i = 0;
  return () => vals[i++ % vals.length];
}

test('Stage Blitz goals progress 64 -> 128 -> 256 -> 512 -> 1024 -> 2048 -> 4096 and Stage 1 wins at 64', () => {
  assert.deepEqual([...E.STAGES], [64, 128, 256, 512, 1024, 2048]);
  assert.equal(E.goalForStage(1), 64);
  assert.equal(E.goalForStage(2), 128);
  assert.equal(E.goalForStage(6), 2048);
  assert.equal(E.goalForStage(7), 4096);

  const st = E.createState({
    stage: 1,
    grid: [32, 32, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
  });
  const r = E.slide(st, 3, seqRng([0.9])); // Slide left: 32 + 32 -> 64!
  assert.equal(r.moved, true);
  assert.equal(r.gained, 64);
  assert.equal(r.stageWon, 64);
  assert.equal(st.stageCleared, true);
  assert.equal(st.grid[0], 64);

  // Advancing keeps the exact board, advances goal to 128, and awards +1 bonus Candy Hammer!
  const beforeHammers = st.hammers;
  const nextGoal = E.advanceStage(st);
  assert.equal(nextGoal, 128);
  assert.equal(st.stage, 2);
  assert.equal(st.stageCleared, false);
  assert.equal(st.grid[0], 64, 'board is preserved when advancing to Stage 2');
  assert.equal(st.hammers, beforeHammers + 1, 'winning a stage awards +1 bonus Candy Hammer');
});

test('Candy Hammer charges every 5 merges (default DDA), auto-smashes lowest isolated clutter tile, and supports targeted smash', () => {
  const st = E.createState({
    ddaLevel: 0.5, // default hammerCost = 5
    grid: [
      2, 2, 4, 4,
      8, 8, 16, 16,
      32, 32, 0, 0,
      0, 0, 0, 0
    ]
  });
  assert.equal(st.hammerCost, 5);
  assert.equal(st.hammers, 0);

  // One left slide triggers 5 merges simultaneously -> earns 1 full Candy Hammer!
  const r = E.slide(st, 3, seqRng([0.9]));
  assert.equal(r.merges.length, 5);
  assert.equal(r.hammerEarned, 1);
  assert.equal(st.hammers, 1);

  // Place an isolated 2 clutter tile next to a mergeable pair of 4s; auto-target prefers the isolated 2!
  st.grid = [
    4, 4, 16, 32,
    8, 64, 2, 16,
    0, 0, 0, 0,
    0, 0, 0, 0
  ];
  const pick = E.pickHammerTarget(st.grid, 4);
  assert.equal(pick, 6, 'auto-hammer targets isolated lowest tile (2 at idx 6)');
  const hit = E.useHammer(st, null);
  assert.equal(hit.ok, true);
  assert.equal(hit.idx, 6);
  assert.equal(hit.v, 2);
  assert.equal(st.grid[6], 0);
  assert.equal(st.hammers, 0);

  // Targeted hammer smashes exact chosen cell
  st.hammers = 1;
  const hit2 = E.useHammer(st, 2);
  assert.equal(hit2.ok, true);
  assert.equal(hit2.idx, 2);
  assert.equal(hit2.v, 16);
  assert.equal(st.grid[2], 0);
});

test('Combo streaks boost spawns to 4 (streak >= 2) and 8 (streak >= 4), and DDA scales starter generosity & hammer charge', () => {
  const easy = E.ddaParams(0.1);
  const hard = E.ddaParams(0.9);
  assert.ok(easy.hammerCost < hard.hammerCost, 'easier DDA charges Candy Hammer in fewer merges');
  assert.ok(easy.starterPair[0] >= hard.starterPair[0], 'easier DDA starts with higher starter tile');
  assert.ok(easy.bonus4Chance > hard.bonus4Chance);

  const st = E.createState({ ddaLevel: 0.5, grid: [2, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] });
  st.streak = 1;
  const r2 = E.slide(st, 3, seqRng([0.99])); // streak becomes 2 -> spawns 4!
  assert.equal(st.streak, 2);
  assert.equal(r2.spawn.v, 4, 'streak >= 2 guarantees 4 spawn');

  st.grid = [4, 4, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  st.streak = 3;
  const r4 = E.slide(st, 3, seqRng([0.99])); // streak becomes 4 -> spawns 8!
  assert.equal(st.streak, 4);
  assert.equal(r4.spawn.v, 8, 'streak >= 4 spawns 8 donut bonus');
});

test('Undo restores grid, score, streak, stage & hammers cleanly, and serialize/restore round-trips including legacy saves', () => {
  const st = E.createState({ stage: 1, grid: [32, 32, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] });
  E.slide(st, 3, seqRng([0.9]));
  assert.equal(st.stageCleared, true);
  assert.equal(st.score, 64);

  assert.equal(E.undo(st), true);
  assert.equal(st.stageCleared, false);
  assert.equal(st.score, 0);
  assert.equal(st.grid[0], 32);
  assert.equal(st.grid[1], 32);
  assert.equal(st.undos, 2);

  const ser = E.serialize(st);
  const restored = E.restore(ser, 0.35);
  assert.deepEqual(restored.grid, st.grid);
  assert.equal(restored.undos, 2);
  assert.equal(restored.stage, 1);

  // Legacy pre-rework save format (v, s, u, w, k, m) loads cleanly
  const legacy = E.restore({
    v: [2048, 4, 2, 4, 4, 2, 4, 2, 2, 4, 2, 4, 4, 2, 4, 2],
    s: 2048, u: 3, h: [], w: true, k: false, m: 12
  }, 0.35);
  assert.ok(legacy);
  assert.equal(legacy.stageCleared, true);
  assert.equal(E.maxTile(legacy.grid), 2048);
});

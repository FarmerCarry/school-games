// Block World — Vertical Mine Drop & Blast (games/block-world/{data,world}.js) pure unit tests:
// 15x40 vertical gravity shaft, 5 strata, starter surface + starter TNT cluster,
// downward & cursor-guided 1-hand drilling, chain-reaction TNT, Glowing Treasure Chest win (1-3 stars),
// Kit.dda rock/gem/TNT scaling, 1-click upgrades, Creative Sandbox, and compact RLE save.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const sandbox = { window: {}, Math, Date, Number, Array, Object, String, Uint8Array, Float32Array, isFinite };
sandbox.globalThis = sandbox.window;
vm.runInNewContext(fs.readFileSync(path.join(repo, 'games/block-world/data.js'), 'utf8'), sandbox);
vm.runInNewContext(fs.readFileSync(path.join(repo, 'games/block-world/world.js'), 'utf8'), sandbox);
const BW = sandbox.window.BW;
const DT = 1 / 60;

test('vertical 15x40 shaft has chunky 52px tiles, 5 strata, surface launch pad, and glowing bottom Treasure Chest', () => {
  assert.equal(BW.W, 15);
  assert.equal(BW.H, 40);
  assert.ok(BW.TS >= 44, 'chunky tile size for school monitors: ' + BW.TS);
  assert.equal(BW.STRATA.length, 5);

  const w = BW.createWorld({ seed: 1337, stage: 1 });
  assert.equal(w.stage, 1);
  assert.ok(w.p.y >= 3 && w.p.y < 4, 'miner boots on sunny surface launch pad');
  assert.equal(w.get(7, 4), BW.T.GRASS, 'row 4 is diggable grass directly under miner');
  assert.equal(w.get(7, 6), BW.T.TNT_BARREL, 'tempting starter TNT barrel sits right beneath surface');
  assert.ok(w.chest.y >= 37 && w.chest.y < 39, 'Glowing Treasure Chest sits at bottom vault');
  assert.equal(w.chest.open, false);
  const tgt = BW.activeTarget(w);
  assert.equal(tgt.kind, 'chest');
  assert.ok(tgt.dist >= 30, 'chest distance signposted clearly: ' + tgt.dist);
});

test('surface pad and bottom treasure vault stay cleanly carved across 200 seeds', () => {
  for (let seed = 1; seed <= 200; seed++) {
    const w = BW.createWorld({ seed: seed * 9973, stage: (seed % 5) + 1 });
    // Bedrock border intact
    for (let y = 0; y < BW.H; y++) {
      assert.equal(w.get(0, y), BW.T.BEDROCK);
      assert.equal(w.get(BW.W - 1, y), BW.T.BEDROCK);
    }
    for (let x = 0; x < BW.W; x++) assert.equal(w.get(x, BW.H - 1), BW.T.BEDROCK);
    // Surface grass & clear vault room around chest
    assert.equal(w.get(7, 4), BW.T.GRASS);
    for (let vy = 35; vy <= 38; vy++) {
      for (let vx = 4; vx <= 10; vx++) {
        assert.equal(w.get(vx, vy), BW.T.AIR, `seed ${seed}: vault air clear at (${vx},${vy})`);
      }
    }
    for (let i = 0; i < 20; i++) BW.step(w, DT, {});
    assert.equal(w.p.ground, true, `seed ${seed}: miner grounded cleanly on surface`);
  }
});

test('holding Down or Mouse-Steer drills straight down through strata and triggers starter TNT chain', () => {
  const w = BW.createWorld({ seed: 2026, stage: 1 });
  const startY = w.p.y;
  let booms = 0, chains = 0;
  for (let i = 0; i < 160; i++) {
    BW.step(w, DT, { down: true });
    for (const ev of w.ev) {
      if (ev.t === 'boom') booms++;
      if (ev.t === 'tntChain') chains++;
    }
    w.ev.length = 0;
  }
  assert.ok(w.p.y > startY + 2.5, 'miner drops deeper down the vertical shaft: ' + w.p.y);
  assert.ok(w.depth > 0.06, 'depth gauge advances downward: ' + w.depth);
  assert.ok(w.blocksBroken >= 3, 'blocks drilled cleanly: ' + w.blocksBroken);
  assert.ok(chains >= 1 && booms >= 1, 'drilling starter barrel chains TNT explosion cleanly');

  // Cursor-directed mouse drilling toward an adjacent gold block
  const w2 = BW.createWorld({ seed: 2027, stage: 1 });
  w2.set(8, 3, BW.T.GOLD);
  let brokeGold = false;
  for (let i = 0; i < 90; i++) {
    BW.step(w2, DT, { steer: { x: 8.5, y: 3.5 } });
    if (w2.get(8, 3) === BW.T.AIR) brokeGold = true;
    w2.ev.length = 0;
  }
  assert.equal(brokeGold, true, 'holding mouse toward adjacent gold drills straight through it');
  assert.ok(w2.gemsRun > 0, 'drilled gold drops magnetized gems');
});

test('TNT blasts cavern, chains buried barrels, pops slimes, and never kills player', () => {
  const w = BW.createWorld({ seed: 77, stage: 2 });
  const cx = 7, cy = 18;
  for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) w.set(cx + dx, cy + dy, BW.T.GOLD);
  w.set(cx + 1, cy, BW.T.TNT_BARREL);
  w.p.x = cx + 0.5; w.p.y = cy + 0.5;
  w.slimes[0].x = cx + 1.1; w.slimes[0].y = cy + 0.5; w.slimes[0].alive = true;

  assert.equal(BW.plantTNT(w, cx, cy), true);
  let booms = 0, chains = 0, slimePopped = false;
  for (let i = 0; i < 90; i++) {
    BW.step(w, DT, {});
    for (const ev of w.ev) {
      if (ev.t === 'boom') booms++;
      if (ev.t === 'tntChain') chains++;
      if (ev.t === 'slimePop') slimePopped = true;
    }
    w.ev.length = 0;
  }
  assert.equal(chains, 1, 'buried TNT barrel chains cleanly');
  assert.equal(booms, 2, 'initial TNT + chained barrel both detonate');
  assert.equal(slimePopped, true, 'nearby slime pops into gem shower');
  assert.equal(w.get(cx - 1, cy), BW.T.AIR);
  assert.equal(w.get(cx, cy + 1), BW.T.AIR);
  assert.equal(w.done, false, 'own TNT never kills player');
});

test('reaching Glowing Treasure Chest at bottom wins with 1-3 par-time stars and chest gem bonus', () => {
  const w = BW.createWorld({ seed: 555, stage: 1 });
  w.p.x = w.chest.x;
  w.p.y = w.chest.y - 0.5;
  BW.step(w, DT, {});
  const winEv = w.ev.find(e => e.t === 'win');
  assert.ok(winEv, 'touching chest emits win event');
  assert.equal(w.chest.open, true);
  assert.equal(w.done, true);
  assert.equal(w.won, true);
  assert.equal(winEv.stars, 3, 'fast shaft clear awards 3 stars');
  assert.ok(winEv.chestGems >= 100 && w.gemsRun >= winEv.chestGems);
  assert.equal(BW.computeStars(1, 20, 50), 3);
  assert.equal(BW.computeStars(1, 35, 50), 2);
  assert.equal(BW.computeStars(1, 90, 50), 1);
});

test('DDA cleanly scales rock hardness, gem density, and TNT radius; upgrades & Creative Sandbox + RLE round-trip <1.5KB', () => {
  const easy = BW.statsForUpgrades(null, 0.0);
  const hard = BW.statsForUpgrades(null, 1.0);
  assert.ok(easy.rockHardness < hard.rockHardness, 'higher DDA makes rocks tougher');
  assert.ok(easy.gemDensity > hard.gemDensity, 'lower DDA adds more gem clusters');
  assert.ok(easy.tntRadius > hard.tntRadius, 'lower DDA grants wider TNT blast radius');

  const save = BW.freshSave();
  save.gems = 500;
  const s1 = BW.statsForUpgrades(save.upgrades, 0.35);
  assert.equal(BW.buyUpgrade(save, 'tnt'), true);
  assert.equal(BW.buyUpgrade(save, 'drill'), true);
  assert.equal(BW.buyUpgrade(save, 'magnet'), true);
  assert.equal(BW.buyUpgrade(save, 'jetpack'), true);
  const s2 = BW.statsForUpgrades(save.upgrades, 0.35);
  assert.ok(s2.tntRadius > s1.tntRadius);
  assert.ok(s2.drillPower > s1.drillPower);
  assert.ok(s2.magnetRadius > s1.magnetRadius);
  assert.ok(s2.jetAccel > s1.jetAccel);

  // Creative Sandbox block placement + non-ending chest fireworks
  const fw = BW.createWorld({ seed: 99, freeMode: true });
  const px = 4, py = 3;
  fw.set(px, py, BW.T.AIR);
  fw.selBlock = 2; // Crystal
  assert.equal(BW.placeSandboxBlock(fw, px, py), true);
  assert.equal(fw.get(px, py), BW.T.CRYSTAL_BLK);

  // Compact RLE serialize + restore
  const ser = fw.serialize();
  const bytes = JSON.stringify(ser).length;
  assert.ok(bytes < 1500, '15x40 RLE serialized shaft stays super compact: ' + bytes);
  const restored = BW.restoreWorld(ser, save.upgrades, 0.35);
  assert.equal(restored.get(px, py), BW.T.CRYSTAL_BLK);
});

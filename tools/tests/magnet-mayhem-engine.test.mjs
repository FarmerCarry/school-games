// Magnet Mayhem (فوضى المغناطيس) pure Node engine & contract tests.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const gameDir = path.join(repo, 'games/magnet-mayhem');
const enginePath = path.join(gameDir, 'engine.js');
const MM = require(enginePath);

test('engine.js is pure: zero DOM, zero Kit, zero Math.random, zero storage/network', () => {
  const src = fs.readFileSync(enginePath, 'utf8');
  assert.doesNotMatch(src, /\bMath\.random\s*\(/);
  assert.doesNotMatch(src, /\bKit\s*\./);
  assert.doesNotMatch(src, /\bdocument\s*\./);
  assert.doesNotMatch(src, /\blocalStorage\b/);
  assert.doesNotMatch(src, /\bfetch\s*\(/);
});

test('static asset & contract checks: RTL HTML, uniform IDs, zero-blur CSS, clean thumb.svg, 60fps art.js', () => {
  const html = fs.readFileSync(path.join(gameDir, 'index.html'), 'utf8');
  assert.match(html, /<html\s+lang="ar"\s+dir="rtl">/);
  assert.doesNotMatch(html, /type\s*=\s*["']module["']/i);
  for (const id of [
    'game', 'scrTitle', 'btnPlay', 'btnDuo', 'btnShop', 'hud', 'btnPause',
    'scrPause', 'btnResume', 'btnRestart', 'btnHome', 'scrResult',
    'btnAgain', 'btnResShop', 'btnResHome', 'scrShop', 'btnShopBack'
  ]) {
    assert.ok(html.includes(`id="${id}"`), `index.html contains #${id}`);
  }

  const css = fs.readFileSync(path.join(gameDir, 'style.css'), 'utf8');
  assert.doesNotMatch(css, /backdrop-filter\s*:/i);

  const art = fs.readFileSync(path.join(gameDir, 'art.js'), 'utf8');
  assert.match(art, /getContext\s*\(\s*'2d'\s*,\s*\{\s*alpha:\s*false\s*\}\s*\)/);
  assert.doesNotMatch(art, /\b(?:getImageData|toDataURL)\s*\(/);

  const thumbPath = path.join(gameDir, 'thumb.svg');
  const thumb = fs.readFileSync(thumbPath, 'utf8');
  const thumbBytes = Buffer.byteLength(thumb, 'utf8');
  assert.ok(thumbBytes < 12 * 1024, `thumb.svg size ${thumbBytes} < 12 KB`);
  assert.match(thumb, /viewBox="0 0 400 400"/);
  assert.doesNotMatch(thumb, /<text\b/i, 'thumb.svg has zero <text> tags');
});

test('has all 6 Arabic Magnet Garage bots with exact names and cost 0 starter', () => {
  assert.equal(MM.SHOP_ITEMS.length, 6);
  assert.equal(MM.SHOP_ITEMS[0].cost, 0);
  const names = MM.SHOP_ITEMS.map(x => x.name);
  assert.deepEqual(names, [
    'مغناطيس البرق',
    'مغناطيس الدونات',
    'السلطعون الآلي',
    'التاج الذهبي',
    'مغناطيس الفضاء',
    'مغناطيس قوس قزح'
  ]);
});

test('determinism: identical seed and inputs yield identical publicState', () => {
  const run = () => {
    const w = MM.create({ duo: false, seed: 9001, dda: 0.4 });
    for (let f = 0; f < 180; f++) {
      MM.step(w, 1 / 60, {
        p1x: f < 60 ? 1 : -0.5,
        p1y: f % 40 < 20 ? 0.6 : -0.6,
        p1Attract: f % 50 < 25
      });
    }
    return MM.publicState(w, 'play');
  };
  assert.deepEqual(run(), run());
});

test('time & actions contract: demo keeps time=0 and actions=0; idle play keeps actions=0; real input increments actions', () => {
  const demo = MM.create({ demo: true, seed: 123 });
  for (let i = 0; i < 90; i++) MM.step(demo, 1 / 60, { p1x: 1, p1Attract: true });
  const ds = MM.publicState(demo, 'title');
  assert.equal(ds.time, 0);
  assert.equal(ds.actions, 0);

  const play = MM.create({ demo: false, seed: 123 });
  const x0 = play.bots[0].x;
  for (let i = 0; i < 30; i++) MM.step(play, 1 / 60, {});
  assert.ok(play.time > 0.4, 'play time advances without input');
  assert.equal(play.actions, 0, 'bots and timers never increment actions');

  for (let i = 0; i < 15; i++) MM.step(play, 1 / 60, { p1x: 1 });
  assert.equal(play.actions, 15, 'player movement increments actions');
  assert.ok(play.bots[0].x > x0 + 20, 'player bot moves right on p1x=1');
});

test('attract pulls bolts & golden gears into orbit, and polarity-snap repel blasts them into rivals', () => {
  const w = MM.create({ duo: false, seed: 555, dda: 0.25 });
  const p1 = w.bots[0];
  p1.x = 560; p1.y = 360; p1.vx = 0; p1.vy = 0;

  // Place a rival clearly to the right of P1 and clear other bots out of the way
  const rival = w.bots[1];
  rival.x = 700; rival.y = 360; rival.vx = 0; rival.vy = 0; rival.invulnT = 0;
  if (w.bots[2]) { w.bots[2].x = 240; w.bots[2].y = 200; }

  // Place a golden gear and a steel bolt right beside P1
  w.items = [];
  MM.spawnItem(w, 'gear', 610, 360, null);
  MM.spawnItem(w, 'bolt', 520, 360, null);

  // Hold attract for 18 frames -> both snap into P1's orbital shield
  let gearScored = false;
  for (let i = 0; i < 18; i++) {
    const evs = MM.step(w, 1 / 60, { p1Attract: true });
    if (evs.some(e => e.type === 'gear')) gearScored = true;
  }
  assert.equal(gearScored, true, 'attracting golden gear emits gear event');
  assert.ok(p1.orbitCount >= 2, `P1 has orbiting items (${p1.orbitCount})`);
  assert.ok(w.score >= 30, 'golden gear awards score');

  // Release attract -> polarity-snap repel fires items and bonks the rival!
  let repelled = false;
  let bonked = false;
  for (let i = 0; i < 20; i++) {
    const evs = MM.step(w, 1 / 60, { p1Attract: false });
    if (evs.some(e => e.type === 'repel')) repelled = true;
    if (evs.some(e => e.type === 'bonk' && e.by === 0)) bonked = true;
  }
  assert.equal(repelled, true, 'releasing attract emits repel event');
  assert.equal(bonked, true, 'repelled metal or shockwave bonks nearby rival');
  assert.ok(rival.vx > 150, `rival received strong rightward knockback (vx=${rival.vx})`);
});

test('overcharge battery & corner pit ring-out KO work cleanly', () => {
  const w = MM.create({ duo: false, seed: 303 });
  const p1 = w.bots[0];
  p1.x = 640; p1.y = 360; p1.vx = 0; p1.vy = 0;
  w.items = [];
  MM.spawnItem(w, 'battery', 655, 360, null);

  let overEv = false;
  for (let i = 0; i < 6; i++) {
    const evs = MM.step(w, 1 / 60, { p1Attract: true });
    if (evs.some(e => e.type === 'overcharge')) overEv = true;
  }
  assert.equal(overEv, true, 'battery triggers overcharge');
  assert.ok(p1.overchargeT > 5, 'overcharge timer active');

  // Knock a rival into the top-left corner pit for instant ring-out KO!
  const rival = w.bots[1];
  const pit = MM.PITS[0];
  rival.x = pit.x + 12;
  rival.y = pit.y + 12;
  rival.stunT = 0.6;
  rival.invulnT = 0;
  rival.lastHitBy = 0;
  rival.lastHitT = 2.0;

  const evs = MM.step(w, 1 / 60, {});
  const ko = evs.find(e => e.type === 'ko' && e.pit === true);
  assert.ok(ko, 'rival knocked into corner pit triggers ring-out KO');
  assert.equal(w.kos, 1);
  assert.ok(w.score >= 180);
});

test('wave 5 spawns Giant Boss Magnet and defeating it awards victory bonus', () => {
  const w = MM.create({ duo: false, seed: 707, dda: 0.3 });
  w.timeLeft = 14; // Past 44s elapsed -> triggers Wave 5!
  let bossSpawned = false;
  for (let i = 0; i < 4; i++) {
    const evs = MM.step(w, 1 / 60, {});
    if (evs.some(e => e.type === 'bossSpawn')) bossSpawned = true;
  }
  assert.equal(w.wave, 5);
  assert.equal(bossSpawned, true);
  assert.equal(w.bossActive, true);

  const boss = w.bots.find(b => b.kind === 'boss');
  assert.ok(boss, 'Giant Boss Magnet is in bots list');
  boss.x = MM.PITS[1].x;
  boss.y = MM.PITS[1].y;
  boss.stunT = 0.5;
  boss.invulnT = 0;
  boss.lastHitBy = 0;
  boss.lastHitT = 3.0;

  const evs = MM.step(w, 1 / 60, {});
  assert.ok(evs.some(e => e.type === 'ko' && e.boss === true), 'Boss KO event emitted');
  assert.equal(w.bossDefeated, true);
  assert.ok(w.score >= 500, 'Boss KO awards >= 500 points');
});

test('2P couch duo spawns P1, P2, 2 mini-bots and ends immediately at 5 KOs', () => {
  const w = MM.create({ duo: true, seed: 808 });
  assert.equal(w.bots.filter(b => b.kind === 'p1').length, 1);
  assert.equal(w.bots.filter(b => b.kind === 'p2').length, 1);
  assert.equal(w.bots.filter(b => b.kind === 'rival').length, 2);

  // Give P1 4 KOs, then knock P2 into a pit for the 5th winning KO
  w.duoKos = [4, 2];
  const p2 = w.bots.find(b => b.kind === 'p2');
  p2.x = MM.PITS[3].x;
  p2.y = MM.PITS[3].y;
  p2.stunT = 0.6;
  p2.invulnT = 0;
  p2.lastHitBy = 0;
  p2.lastHitT = 2.0;

  const evs = MM.step(w, 1 / 60, {});
  assert.equal(w.over, true);
  assert.equal(w.winner, 0);
  assert.equal(w.duoKos[0], 5);
  const endEv = evs.find(e => e.type === 'matchEnd');
  assert.ok(endEv && endEv.result.duo === true && endEv.result.winner === 0);
});

test('save loader, applyResult, and Magnet Garage shop buy/equip logic', () => {
  const fresh = MM.loadSave({ v: 999, coins: 5000 });
  assert.equal(fresh.v, MM.SAVE_VERSION);
  assert.equal(fresh.coins, 0);
  assert.deepEqual(fresh.owned, [0]);
  assert.equal(fresh.skin, 0);

  MM.applyResult(fresh, { duo: false, won: true, winner: 0, score: 650, coins: 95 });
  assert.equal(fresh.coins, 95);
  assert.equal(fresh.wins, 1);
  assert.equal(fresh.bestScore, 650);

  assert.equal(MM.buyItem(fresh, 1), 'buy'); // costs 40
  assert.equal(fresh.coins, 55);
  assert.equal(fresh.skin, 1);
  assert.equal(MM.buyItem(fresh, 5), 'poor'); // costs 260
  assert.equal(MM.buyItem(fresh, 0), 'equip');
  assert.equal(fresh.skin, 0);
  assert.equal(MM.buyItem(fresh, 99), 'invalid');

  const rt = MM.loadSave(JSON.parse(JSON.stringify(fresh)));
  assert.equal(rt.coins, 55);
  assert.ok(rt.owned.includes(1));
  assert.equal(rt.bestScore, 650);
});

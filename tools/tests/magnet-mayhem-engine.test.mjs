// Magnet Mayhem (فوضى المغناطيس) — Pure Node engine & contract tests for 1-Click Magnetic Bumper Sumo.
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

test('static asset & contract checks: zero-title RTL HTML, zero-blur CSS, clean thumb.svg, 60fps art.js', () => {
  const html = fs.readFileSync(path.join(gameDir, 'classic.html'), 'utf8');
  assert.match(html, /<html\s+lang="ar"\s+dir="rtl">/);
  assert.doesNotMatch(html, /type\s*=\s*["']module["']/i);
  assert.doesNotMatch(html, /id="scrTitle"/, 'zero-title boot removes blocking title overlay');
  for (const id of [
    'game', 'hud', 'btnDuo', 'btnShop', 'btnPause',
    'scrPause', 'btnResume', 'btnRestart', 'btnPauseDuo',
    'scrResult', 'btnNextWave', 'btnAgain', 'btnResDuo', 'btnResShop',
    'scrShop', 'btnShopBack'
  ]) {
    assert.ok(html.includes(`id="${id}"`), `classic.html contains #${id}`);
  }

  const css = fs.readFileSync(path.join(gameDir, 'style.css'), 'utf8');
  assert.doesNotMatch(css, /backdrop-filter\s*:/i);

  const art = fs.readFileSync(path.join(gameDir, 'art.js'), 'utf8');
  assert.match(art, /getContext\s*\(\s*'2d'\s*,\s*\{\s*alpha:\s*false\s*\}\s*\)/);
  assert.doesNotMatch(art, /\b(?:getImageData|toDataURL)\s*\(/);

  const thumb = fs.readFileSync(path.join(gameDir, 'thumb.svg'), 'utf8');
  const thumbBytes = Buffer.byteLength(thumb, 'utf8');
  assert.ok(thumbBytes < 12 * 1024, `thumb.svg size ${thumbBytes} < 12 KB`);
  assert.match(thumb, /viewBox="0 0 400 400"/);
  assert.doesNotMatch(thumb, /<text\b/i, 'thumb.svg has zero <text> tags');
});

test('has all 6 Arabic Magnet Garage bots with exact names and cost 0 starter', () => {
  assert.equal(MM.SHOP_ITEMS.length, 6);
  assert.equal(MM.SHOP_ITEMS[0].cost, 0);
  assert.deepEqual(MM.SHOP_ITEMS.map(x => x.name), [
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
    const w = MM.create({ duo: false, wave: 1, seed: 9001, dda: 0.35, waitStart: false });
    for (let f = 0; f < 180; f++) {
      MM.step(w, 1 / 60, {
        p1x: f < 60 ? 1 : -0.5,
        p1y: f % 40 < 20 ? 0.6 : -0.6,
        p1Pulse: f % 45 === 10
      });
    }
    return MM.publicState(w, 'play');
  };
  assert.deepEqual(run(), run());
});

test('zero-title waitingStart keeps time=0 and actions=0 until first real move or pulse', () => {
  const w = MM.create({ duo: false, wave: 1, seed: 123, waitStart: true });
  assert.equal(w.waitingStart, true);
  for (let i = 0; i < 60; i++) MM.step(w, 1 / 60, {});
  assert.equal(w.time, 0, 'idle wait never advances match clock');
  assert.equal(w.actions, 0, 'idle wait never increments actions');

  const x0 = w.bots[0].x;
  let started = false;
  for (let i = 0; i < 15; i++) {
    const evs = MM.step(w, 1 / 60, { p1x: 1 });
    if (evs.some(e => e.type === 'roundStart')) started = true;
  }
  assert.equal(started, true, 'first move emits roundStart');
  assert.equal(w.waitingStart, false);
  assert.equal(w.actions, 15);
  assert.ok(w.time > 0.2);
  assert.ok(w.bots[0].x > x0 + 20, 'player bot moves right immediately');
});

test('Waves 1-2 shield player with safe outer bumpers (zero self-KO) while blasting rivals over the glowing edge', () => {
  for (const wave of [1, 2]) {
    const w = MM.create({ duo: false, wave, seed: 404, dda: 0.25, waitStart: false });
    assert.equal(w.safeBumpers, true, `Wave ${wave} enables safe player bumpers`);
    assert.equal(w.pitsOpen, false, `Wave ${wave} disables self-KO corner pits`);

    // Slam player straight into corner pit coordinates with high velocity: player must bounce safely!
    const p1 = w.bots[0];
    const corner = MM.PITS[0];
    p1.x = corner.x - 40;
    p1.y = corner.y - 40;
    p1.vx = -650;
    p1.vy = -650;
    p1.invulnT = 0;
    const evs = MM.step(w, 1 / 60, {});
    assert.equal(evs.some(e => e.type === 'playerKO'), false, `Wave ${wave} never self-KOs player in corners`);
    assert.equal(p1.respawnT, 0, 'player stays alive in ring');
    assert.ok(p1.vx > 0 && p1.vy > 0, 'safe outer bumper bounces player cleanly inward');
  }

  // Meanwhile, blasting a rival bot with 1-Click Shockwave flings it right over the glowing edge for a Ring-Out KO!
  const w1 = MM.create({ duo: false, wave: 1, seed: 515, dda: 0.2, waitStart: false });
  const p1 = w1.bots[0];
  const rival = w1.bots[1];
  p1.x = MM.ARENA.x + MM.ARENA.w - 220;
  p1.y = 360;
  p1.vx = 0; p1.vy = 0;
  rival.x = MM.ARENA.x + MM.ARENA.w - 115;
  rival.y = 360;
  rival.vx = 0; rival.vy = 0;
  rival.invulnT = 0;

  let pulsed = false, ringOutKO = false;
  for (let i = 0; i < 35; i++) {
    const evs = MM.step(w1, 1 / 60, { p1Pulse: i === 0 });
    if (evs.some(e => e.type === 'pulse')) pulsed = true;
    if (evs.some(e => e.type === 'ko' && e.ringOut === true)) ringOutKO = true;
  }
  assert.equal(pulsed, true, '1-click pulse fires immediately without hold/release');
  assert.equal(ringOutKO, true, 'rival flung over glowing edge triggers Ring-Out KO');
  assert.equal(w1.kos, 1);
  assert.ok(w1.score >= 180);
});

test('auto-magnet vacuum collects coins & bolts automatically and 1-click pulse fires bolts at rivals', () => {
  const w = MM.create({ duo: false, wave: 1, seed: 606, dda: 0.25, waitStart: false });
  const p1 = w.bots[0];
  p1.x = 560; p1.y = 360; p1.vx = 0; p1.vy = 0;
  const rival = w.bots[1];
  rival.x = 760; rival.y = 360; rival.vx = 0; rival.vy = 0; rival.invulnT = 0;
  w.items = [];
  MM.spawnItem(w, 'coin', 600, 360, null);
  MM.spawnItem(w, 'bolt', 525, 360, null);

  let gotCoin = false;
  for (let i = 0; i < 12; i++) {
    const evs = MM.step(w, 1 / 60, {});
    if (evs.some(e => e.type === 'coin')) gotCoin = true;
  }
  assert.equal(gotCoin, true, 'auto-magnet vacuum collects nearby magnetic coins without holding a button');
  assert.ok(p1.orbitCount >= 1, 'auto-magnet pulls nearby steel bolt into orbital ring');

  let bonked = false;
  for (let i = 0; i < 25; i++) {
    const evs = MM.step(w, 1 / 60, { p1Pulse: i === 0 });
    if (evs.some(e => e.type === 'bonk' && e.by === 0)) bonked = true;
  }
  assert.equal(bonked, true, '1-click pulse fires orbiting bolt into rival');
  assert.ok(rival.vx > 200, 'rival receives chunky rightward knockback');
});

test('Wave 3 spawns Giant Boss Magnet and defeating it immediately wins the crisp 35s wave', () => {
  const w = MM.create({ duo: false, wave: 3, seed: 707, dda: 0.3, waitStart: false });
  assert.equal(w.timeLeft, 35);
  assert.equal(w.pitsOpen, true);
  assert.equal(w.bossActive, true);
  const boss = w.bots.find(b => b.kind === 'boss');
  assert.ok(boss, 'Giant Boss Magnet spawns on Wave 3');

  boss.x = MM.PITS[1].x;
  boss.y = MM.PITS[1].y;
  boss.stunT = 0.6;
  boss.invulnT = 0;
  boss.lastHitBy = 0;
  boss.lastHitT = 3.0;

  const evs = MM.step(w, 1 / 60, {});
  assert.ok(evs.some(e => e.type === 'ko' && e.boss === true), 'Boss KO event emitted');
  assert.equal(w.bossDefeated, true);
  assert.equal(w.over, true, 'defeating Boss finishes Wave 3 immediately with victory');
  assert.equal(w.result.won, true);
  assert.ok(w.score >= 500);
});

test('DDA scales rival bot weight/mass, speed, and knockback', () => {
  const easy = MM.create({ duo: false, wave: 1, seed: 100, dda: 0.05, waitStart: false });
  const hard = MM.create({ duo: false, wave: 1, seed: 100, dda: 0.95, waitStart: false });
  assert.ok(easy.bots[1].mass < hard.bots[1].mass, 'low DDA makes rivals lighter to fling');
  assert.ok(easy.bots[1].speedMul < hard.bots[1].speedMul, 'low DDA makes rivals slower');
});

test('2P local bumper arena spawns P1, P2, 2 mini-bots and ends immediately at 5 KOs', () => {
  const w = MM.create({ duo: true, seed: 808, waitStart: false });
  assert.equal(w.timeLeft, MM.DUO_TIME);
  assert.equal(w.bots.filter(b => b.kind === 'p1').length, 1);
  assert.equal(w.bots.filter(b => b.kind === 'p2').length, 1);
  assert.equal(w.bots.filter(b => b.kind === 'rival').length, 2);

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

  MM.applyResult(fresh, { duo: false, won: true, winner: 0, wave: 1, score: 650, coins: 95 });
  assert.equal(fresh.coins, 95);
  assert.equal(fresh.wins, 1);
  assert.equal(fresh.bestScore, 650);
  assert.equal(fresh.bestWave, 2);

  assert.equal(MM.buyItem(fresh, 1), 'buy');
  assert.equal(fresh.coins, 55);
  assert.equal(fresh.skin, 1);
  assert.equal(MM.buyItem(fresh, 5), 'poor');
  assert.equal(MM.buyItem(fresh, 0), 'equip');
  assert.equal(fresh.skin, 0);
  assert.equal(MM.buyItem(fresh, 99), 'invalid');

  const rt = MM.loadSave(JSON.parse(JSON.stringify(fresh)));
  assert.equal(rt.coins, 55);
  assert.ok(rt.owned.includes(1));
  assert.equal(rt.bestScore, 650);
});

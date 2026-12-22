// Cannon Buckets (مدفع الكرات) — Rapid-Fire Multi-Ball Peg Party pure Node engine & contract tests.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const gameDir = path.join(repo, 'games/cannon-buckets');
const enginePath = path.join(gameDir, 'engine.js');
const CB = require(enginePath);

test('engine.js is pure: zero DOM, zero Kit, zero Math.random, zero storage/network', () => {
  const src = fs.readFileSync(enginePath, 'utf8');
  assert.doesNotMatch(src, /\bMath\.random\s*\(/);
  assert.doesNotMatch(src, /\bKit\s*\./);
  assert.doesNotMatch(src, /\bdocument\s*\./);
  assert.doesNotMatch(src, /\blocalStorage\b/);
  assert.doesNotMatch(src, /\bfetch\s*\(/);
  assert.doesNotMatch(src, /\bXMLHttpRequest\b/);
});

test('has 12 rapid-fire 30s stages with moving x2/x3 gates, sliding bonus buckets, and 6 Arabic ball styles', () => {
  assert.equal(CB.STAGES.length, 12);
  assert.equal(CB.STAGE_DURATION, 30);
  assert.equal(CB.FIRE_INTERVAL, 0.45);
  assert.equal(CB.BALL_STYLES.length, 6);
  assert.equal(CB.BALL_STYLES[0].cost, 0);
  const expectedNames = ['كرة التوت', 'كرة الفراولة', 'كرة النجوم', 'كرة الضفدع', 'كرة المجرة', 'الكرة الذهبية'];
  assert.deepEqual(CB.BALL_STYLES.map(s => s.name), expectedNames);

  assert.ok(CB.STAGES.some(s => (s.gates || []).some(g => g.mult === 2 && g.moveAmp > 0)), 'has moving x2 gates');
  assert.ok(CB.STAGES.some(s => (s.gates || []).some(g => g.mult === 3 && g.moveAmp > 0)), 'has moving x3 gates');
  assert.ok(CB.STAGES.some(s => s.buckets.some(b => b.mult >= 3 && b.moveAmp > 0)), 'has sliding golden x3 bonus buckets');
  assert.ok(CB.STAGES.some(s => (s.mills || []).length > 0), 'has windmills');
  assert.ok(CB.STAGES.some(s => (s.springs || []).length > 0), 'has spring paddles');
  assert.ok(CB.STAGES.some(s => (s.portals || []).length > 0), 'has teleport hoops');
  for (let i = 0; i < CB.STAGES.length; i++) {
    const st = CB.STAGES[i];
    assert.equal(st.dur, 30, `stage ${i + 1} is 30s`);
    assert.ok(st.buckets.length >= 2 && st.buckets.length <= 3, `stage ${i + 1} has 2-3 buckets`);
    assert.ok((st.gates || []).length >= 1, `stage ${i + 1} has at least 1 multiplier gate`);
  }
});

test('determinism: identical seed and rapid-fire inputs produce identical states', () => {
  const runOnce = () => {
    const w = CB.create({ stage: 2, seed: 4242, dda: 0.3 });
    for (let f = 0; f < 180; f++) {
      CB.step(w, 1 / 60, { aimDir: f < 30 ? 1 : f < 70 ? -1 : 0, firing: f >= 10 });
    }
    return CB.publicState(w, 'play');
  };
  assert.deepEqual(runOnce(), runOnce());
});

test('zero-title waitStart keeps timer paused until first shot, then streams rainbow balls every 0.45s while held', () => {
  const w = CB.create({ stage: 1, seed: 101, waitStart: true });
  assert.equal(w.phase, 'ready');
  assert.equal(w.waiting, true);
  assert.equal(w.time, 0);
  assert.equal(w.timeLeft, 30);

  // Idle frames animate contraptions without starting timer or incrementing actions
  const gx0 = w.gates[0].x;
  for (let i = 0; i < 60; i++) CB.step(w, 1 / 60, {});
  assert.equal(w.waiting, true);
  assert.equal(w.time, 0);
  assert.equal(w.timeLeft, 30);
  assert.equal(w.actions, 0);
  assert.notEqual(w.gates[0].x, gx0, 'moving multiplier gate glides smoothly while waiting');

  // Aiming moves cannon on frame 1 without firing roundStart
  const a0 = w.angle;
  CB.step(w, 1 / 60, { aimDir: 1 });
  assert.ok(w.angle > a0, 'cannon aims smoothly before first shot');
  assert.equal(w.waiting, true);

  // Holding fire starts the round immediately and streams balls every 0.45s!
  let started = false;
  let fireCount = 0;
  for (let i = 0; i < 90; i++) { // 1.5s hold -> shots at t=0, 0.45, 0.90, 1.35 => 4 shots!
    const evs = CB.step(w, 1 / 60, { firing: true });
    if (evs.some(e => e.type === 'roundStart')) started = true;
    fireCount += evs.filter(e => e.type === 'fire').length;
  }
  assert.equal(started, true, 'first shot emits roundStart');
  assert.equal(w.waiting, false);
  assert.equal(w.phase, 'play');
  assert.ok(fireCount >= 3 && fireCount <= 4, `expected 3-4 rapid-fire shots in 1.5s, got ${fireCount}`);
  assert.ok(w.time > 1.4 && w.timeLeft < 28.7);
});

test('DDA tunes bucket width, target score, and preview arc length', () => {
  const easy = CB.create({ stage: 1, dda: 0.0, seed: 11 });
  const hard = CB.create({ stage: 1, dda: 1.0, seed: 11 });
  assert.ok(easy.buckets[0].w > hard.buckets[0].w, `easy bucket (${easy.buckets[0].w}) > hard (${hard.buckets[0].w})`);
  assert.ok(easy.targetScore < hard.targetScore, `easy target (${easy.targetScore}) < hard (${hard.targetScore})`);
  assert.ok(CB.previewArc(easy).length > CB.previewArc(hard).length, 'easy gets longer preview arc');
});

test('moving x2 and x3 multiplier gates clone balls once without infinite re-cloning', () => {
  const w = CB.create({ stage: 2, seed: 77, waitStart: false });
  const g2 = w.gates.find(g => g.mult === 2);
  const g3 = w.gates.find(g => g.mult === 3);
  assert.ok(g2 && g3);

  w.balls = [{
    id: 1, x: g2.x, y: g2.y - 4, vx: 20, vy: 280, r: CB.BALL_R, rot: 0, vrot: 0,
    squashX: 1, squashY: 1, age: 0, stallT: 0, portalCd: 0, usedGates: {}, color: '#ff5c7a', val: 1, fever: false, trail: []
  }];
  const ev2 = CB.step(w, 1 / 60, {});
  assert.ok(ev2.some(e => e.type === 'gate' && e.mult === 2));
  assert.equal(w.balls.length, 2, 'x2 gate doubles ball');
  assert.equal(CB.step(w, 1 / 60, {}).filter(e => e.type === 'gate').length, 0, 'no re-cloning in same x2 gate');

  // Now test x3 gate -> triples 1 ball into 3!
  w.balls = [{
    id: 10, x: g3.x, y: g3.y - 4, vx: 10, vy: 280, r: CB.BALL_R, rot: 0, vrot: 0,
    squashX: 1, squashY: 1, age: 0, stallT: 0, portalCd: 0, usedGates: {}, color: '#33b5ff', val: 1, fever: false, trail: []
  }];
  const ev3 = CB.step(w, 1 / 60, {});
  assert.ok(ev3.some(e => e.type === 'gate' && e.mult === 3));
  assert.equal(w.balls.length, 3, 'x3 gate triples ball into 3 rainbow balls');
});

test('peg combo hits ignite Fever Explosion (x2 score + faster fire cadence) and sliding buckets award multiplied points', () => {
  const w = CB.create({ stage: 1, seed: 55, waitStart: false });
  const peg = w.pegs[0];
  let blast = null;
  for (let hit = 0; hit < CB.FEVER_HITS; hit++) {
    w.balls = [{
      id: 100 + hit, x: peg.x, y: peg.y - peg.r - CB.BALL_R + 3, vx: 0, vy: 320,
      r: CB.BALL_R, rot: 0, vrot: 0, squashX: 1, squashY: 1, age: 0, stallT: 0,
      portalCd: 0, usedGates: {}, color: '#ffd23f', val: 1, fever: false, trail: []
    }];
    const evs = CB.step(w, 1 / 60, {});
    const fb = evs.find(e => e.type === 'feverBlast');
    if (fb) blast = fb;
  }
  assert.ok(blast && blast.bonus >= 100, '10 peg hits ignite Peg-Combo Fever Explosion');
  assert.ok(w.feverT > 5, 'fever timer active');
  assert.equal(w.feverCount, 1);

  // Drop ball into golden x3 bucket during Fever -> 60 * 3 * 2 = 360 pts!
  const goldBkt = w.buckets.find(b => b.mult === 3);
  const sBefore = w.score;
  w.balls = [{
    id: 500, x: goldBkt.x, y: goldBkt.y - 10, vx: 0, vy: 220,
    r: CB.BALL_R, rot: 0, vrot: 0, squashX: 1, squashY: 1, age: 0, stallT: 0,
    portalCd: 0, usedGates: {}, color: '#3ddc84', val: 1, fever: true, trail: []
  }];
  const bEvs = CB.step(w, 1 / 60, {});
  const catchEv = bEvs.find(e => e.type === 'bucket');
  assert.ok(catchEv && catchEv.pts === 360, `expected 360 fever x3 bucket pts, got ${catchEv?.pts}`);
  assert.equal(w.score, sBefore + 360);
});

test('30s stage buzzer finishes round with 1-3 stars on reaching targetScore, and endless advances waves', () => {
  const w = CB.create({ stage: 1, seed: 123, waitStart: false });
  w.score = w.targetScore * 2;
  w.timeLeft = 0.01;
  const evs = CB.step(w, 1 / 60, {});
  const end = evs.find(e => e.type === 'roundEnd');
  assert.ok(end && end.result.won === true && end.result.stars === 3);
  assert.ok(end.result.coins >= 40);

  // Endless mode advances wave when reaching waveGoal
  const we = CB.create({ mode: 'endless', seed: 404, waitStart: false });
  we.score = we.waveGoal + 50;
  const wEvs = CB.step(we, 1 / 60, {});
  assert.ok(wEvs.some(e => e.type === 'nextWave'), 'endless advances to wave 2');
  assert.equal(we.wave, 2);
  assert.equal(we.over, false);
});

test('save loader upgrades v1 saves cleanly and supports shop purchase & stage unlock', () => {
  const legacy = CB.loadSave({ v: 1, coins: 100, unlocked: 3, stars: [3, 2, 0], styles: [0, 1], style: 1 });
  assert.equal(legacy.v, CB.SAVE_VERSION);
  assert.equal(legacy.coins, 100);
  assert.equal(legacy.unlocked, 3);
  assert.equal(legacy.style, 1);

  assert.equal(CB.buyItem(legacy, 2), 'buy'); // Star ball costs 75
  assert.equal(legacy.coins, 25);
  assert.equal(legacy.style, 2);
  assert.equal(CB.buyItem(legacy, 5), 'poor');
  assert.equal(CB.buyItem(legacy, 0), 'equip');
  assert.equal(CB.buyItem(legacy, 99), 'invalid');

  CB.applyResult(legacy, { won: true, mode: 'stage', stage: 3, stars: 3, score: 2500, coins: 50 });
  assert.equal(legacy.unlocked, 4);
  assert.equal(legacy.stars[2], 3);
  assert.equal(CB.totalStars(legacy), 8);
});

test('owned files satisfy HTML/CSS/art/SVG platform guardrails', () => {
  const html = fs.readFileSync(path.join(gameDir, 'classic.html'), 'utf8');
  assert.match(html, /<html lang="ar" dir="rtl">/);
  assert.doesNotMatch(html, /type="module"/i);
  assert.doesNotMatch(html, /https?:\/\//i);
  for (const id of ['game', 'hud', 'btnLevels', 'btnEndless', 'btnShop', 'btnPause', 'scrLevels', 'scrPause', 'btnResume', 'btnRestart', 'scrResult', 'btnAgain', 'btnResShop', 'scrShop', 'btnShopBack']) {
    assert.ok(html.includes(`id="${id}"`), `classic.html contains #${id}`);
  }

  const css = fs.readFileSync(path.join(gameDir, 'style.css'), 'utf8');
  assert.doesNotMatch(css, /backdrop-filter/i);
  assert.match(css, /prefers-reduced-motion:\s*no-preference/);

  const art = fs.readFileSync(path.join(gameDir, 'art.js'), 'utf8');
  assert.match(art, /alpha:\s*false/);
  assert.match(art, /#1c2250/);
  assert.match(art, /ctx\.direction\s*=\s*'rtl'/);
  assert.doesNotMatch(art, /\b(getImageData|toDataURL|setLineDash)\s*\(/);

  const svg = fs.readFileSync(path.join(gameDir, 'thumb.svg'), 'utf8');
  assert.match(svg, /viewBox="0 0 400 400"/);
  assert.doesNotMatch(svg, /<text[\s>]/i);
  assert.ok(Buffer.byteLength(svg, 'utf8') < 12 * 1024);
});

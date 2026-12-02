// Cannon Buckets (مدفع الكرات) pure Node engine & contract tests.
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

test('has 18 handcrafted contraption stages and all 6 Arabic ball styles', () => {
  assert.equal(CB.STAGES.length, 18);
  assert.equal(CB.BALL_STYLES.length, 6);
  assert.equal(CB.BALL_STYLES[0].cost, 0);
  const expectedNames = ['كرة التوت', 'كرة الفراولة', 'كرة النجوم', 'كرة الضفدع', 'كرة المجرة', 'الكرة الذهبية'];
  assert.deepEqual(CB.BALL_STYLES.map(s => s.name), expectedNames);

  // Verify all contraption types appear across the 18 stages
  assert.ok(CB.STAGES.some(s => (s.mills || []).length > 0), 'stages include windmills');
  assert.ok(CB.STAGES.some(s => (s.gates || []).length > 0), 'stages include x2 clone gates');
  assert.ok(CB.STAGES.some(s => (s.portals || []).length > 0), 'stages include teleport hoops');
  assert.ok(CB.STAGES.some(s => (s.springs || []).length > 0), 'stages include spring paddles');
  assert.ok(CB.STAGES.some(s => s.buckets.some(b => b.moveAmp > 0)), 'stages include moving buckets');
  for (let i = 0; i < CB.STAGES.length; i++) {
    const st = CB.STAGES[i];
    assert.ok(st.buckets.length >= 1 && st.buckets.length <= 3, `stage ${i + 1} has 1-3 buckets`);
    assert.ok(st.shots >= 5, `stage ${i + 1} has generous shots`);
  }
});

test('determinism: identical seed and inputs produce identical states', () => {
  const runOnce = () => {
    const w = CB.create({ stage: 5, seed: 4242, dda: 0.35 });
    for (let f = 0; f < 180; f++) {
      CB.step(w, 1 / 60, { aimDir: f < 25 ? 1 : f < 40 ? -1 : 0, fire: f === 26 || f === 95 });
    }
    return CB.publicState(w, 'play');
  };
  assert.deepEqual(runOnce(), runOnce());
});

test('actions stay 0 during idle play & demo, and increment only on real aim/fire input', () => {
  // Stage 14 has a spinning windmill and 2 moving buckets
  const wIdle = CB.create({ stage: 14, seed: 101 });
  for (let i = 0; i < 90; i++) CB.step(wIdle, 1 / 60, {});
  assert.equal(wIdle.actions, 0, 'idle windmills/buckets/timers never increment actions');
  assert.ok(wIdle.time > 1.4, 'time advances in play');

  // Demo mode never increments actions or play time
  const wDemo = CB.create({ demo: true, stage: 1, seed: 202 });
  for (let i = 0; i < 150; i++) CB.step(wDemo, 1 / 60, {});
  assert.equal(wDemo.actions, 0, 'demo attract never increments actions');
  assert.equal(wDemo.time, 0, 'demo attract keeps play time at 0');

  // Real keyboard aim & fire increment actions
  const wPlay = CB.create({ stage: 1, seed: 303 });
  const a0 = wPlay.angle;
  CB.step(wPlay, 1 / 60, { aimDir: 1 });
  assert.ok(wPlay.angle > a0, 'aimDir=1 aims cannon right');
  assert.equal(wPlay.actions, 1);

  const shotsBefore = wPlay.shotsLeft;
  const evs = CB.step(wPlay, 1 / 60, { fire: true });
  assert.ok(evs.some(e => e.type === 'fire'), 'fire event emitted');
  assert.equal(wPlay.shotsLeft, shotsBefore - 1);
  assert.equal(wPlay.actions, 2);
});

test('DDA extends preview arc and widens bucket mouths for beginners', () => {
  const wEasy = CB.create({ stage: 1, dda: 0.0, seed: 11 });
  const wHard = CB.create({ stage: 1, dda: 1.0, seed: 11 });
  const arcEasy = CB.previewArc(wEasy);
  const arcHard = CB.previewArc(wHard);
  assert.ok(arcEasy.length > arcHard.length, `easy arc (${arcEasy.length}) > hard arc (${arcHard.length})`);
  assert.ok(wEasy.buckets[0].w > wHard.buckets[0].w, `easy bucket (${wEasy.buckets[0].w}) > hard bucket (${wHard.buckets[0].w})`);
});

test('burst firing spawns balls that bounce on pegs and collect golden stars', () => {
  const w = CB.create({ stage: 1, seed: 55 });
  const evs0 = CB.step(w, 1 / 60, { fire: true });
  let spawned = evs0.filter(e => e.type === 'popBall').length;
  for (let i = 0; i < 25; i++) {
    const evs = CB.step(w, 1 / 60, {});
    spawned += evs.filter(e => e.type === 'popBall').length;
  }
  assert.equal(spawned, w.burstSize, 'full burst spawns burstSize balls');
  assert.ok(w.balls.length >= 1);

  // Place a ball right onto a peg and verify bounce + combo + score
  const peg = w.pegs[0];
  w.balls = [{
    id: 999, x: peg.x, y: peg.y - peg.r - CB.BALL_R + 3,
    vx: 0, vy: 320, r: CB.BALL_R, rot: 0, vrot: 0,
    squashX: 1, squashY: 1, age: 0, stallT: 0, portalCd: 0, usedGates: {}, cloned: false, trail: []
  }];
  const pegEvs = CB.step(w, 1 / 60, {});
  assert.ok(pegEvs.some(e => e.type === 'peg'), 'peg collision emits peg event');
  assert.ok(w.combo >= 1 && w.score > 0);

  // Place a ball on a golden star and verify collection
  const st = w.stars[0];
  w.balls[0].x = st.x;
  w.balls[0].y = st.y;
  const starEvs = CB.step(w, 1 / 60, {});
  assert.ok(starEvs.some(e => e.type === 'star'), 'star collection emits star event');
  assert.equal(st.got, true);
  assert.equal(w.starsGot, 1);
});

test('x2 clone gate duplicates ball once per gate without infinite re-cloning', () => {
  const w = CB.create({ stage: 5, seed: 77 });
  const gate = w.gates[0];
  w.balls = [{
    id: 1, x: gate.x, y: gate.y - 4,
    vx: 20, vy: 280, r: CB.BALL_R, rot: 0, vrot: 0,
    squashX: 1, squashY: 1, age: 0, stallT: 0, portalCd: 0, usedGates: {}, cloned: false, trail: []
  }];
  const evs1 = CB.step(w, 1 / 60, {});
  assert.ok(evs1.some(e => e.type === 'clone'), 'clone event fired');
  assert.equal(w.balls.length, 2, 'ball duplicated into 2 balls');

  // Next frame inside gate should NOT re-clone either ball
  const evs2 = CB.step(w, 1 / 60, {});
  assert.equal(evs2.filter(e => e.type === 'clone').length, 0, 'no re-cloning on same gate');
  assert.equal(w.balls.length, 2);
});

test('teleport hoop warps ball to paired exit with cooldown', () => {
  const w = CB.create({ stage: 7, seed: 88 });
  const pr = w.portals[0];
  w.balls = [{
    id: 1, x: pr.ax, y: pr.ay,
    vx: 100, vy: 260, r: CB.BALL_R, rot: 0, vrot: 0,
    squashX: 1, squashY: 1, age: 0, stallT: 0, portalCd: 0, usedGates: {}, cloned: false, trail: []
  }];
  const evs = CB.step(w, 1 / 60, {});
  assert.ok(evs.some(e => e.type === 'portal'), 'portal event emitted');
  assert.ok(Math.hypot(w.balls[0].x - pr.bx, w.balls[0].y - pr.by) < 35, 'ball warped to exit hoop B');
  assert.ok(w.balls[0].portalCd > 0.3, 'portal cooldown prevents immediate bounce-back');
});

test('spring paddle and windmill deflect balls with events', () => {
  const wSp = CB.create({ stage: 6, seed: 90 });
  const sp = wSp.springs[0];
  wSp.balls = [{
    id: 1, x: sp.x, y: sp.y - 16,
    vx: 0, vy: 360, r: CB.BALL_R, rot: 0, vrot: 0,
    squashX: 1, squashY: 1, age: 0, stallT: 0, portalCd: 0, usedGates: {}, cloned: false, trail: []
  }];
  const spEvs = CB.step(wSp, 1 / 60, {});
  assert.ok(spEvs.some(e => e.type === 'spring'), 'spring bounce emits spring event');
  assert.ok(wSp.balls[0].vy < -200, 'spring launches ball upward');

  const wMill = CB.create({ stage: 4, seed: 91 });
  const m = wMill.mills[0];
  m.angle = 0; // horizontal blade extending along +x
  wMill.balls = [{
    id: 2, x: m.x + 55, y: m.y - 18,
    vx: 0, vy: 340, r: CB.BALL_R, rot: 0, vrot: 0,
    squashX: 1, squashY: 1, age: 0, stallT: 0, portalCd: 0, usedGates: {}, cloned: false, trail: []
  }];
  const mEvs = CB.step(wMill, 1 / 60, {});
  assert.ok(mEvs.some(e => e.type === 'mill'), 'windmill blade emits mill event');
});

test('filling all Monster Buckets wins stage with stars; running out of shots loses gracefully', () => {
  const w = CB.create({ stage: 1, seed: 123 });
  const bkt = w.buckets[0];
  // Drop exact needed balls directly into the bucket mouth
  for (let i = 0; i < bkt.need; i++) {
    w.balls.push({
      id: 50 + i, x: bkt.x, y: bkt.y - 10,
      vx: 0, vy: 220, r: CB.BALL_R, rot: 0, vrot: 0,
      squashX: 1, squashY: 1, age: 0, stallT: 0, portalCd: 0, usedGates: {}, cloned: false, trail: []
    });
  }
  let cleared = false, ended = null;
  for (let f = 0; f < 60; f++) {
    const evs = CB.step(w, 1 / 60, {});
    if (evs.some(e => e.type === 'stageClear')) cleared = true;
    const endEv = evs.find(e => e.type === 'roundEnd');
    if (endEv) { ended = endEv.result; break; }
  }
  assert.equal(cleared, true, 'stageClear fired when bucket filled');
  assert.ok(ended && ended.won === true, 'roundEnd reports win');
  assert.ok(ended.stars >= 1 && ended.stars <= 3, `awarded valid stars (${ended.stars})`);
  assert.ok(ended.coins > 0 && ended.score > 0);

  // Losing gracefully when shotsLeft = 0 and no balls remain
  const wLose = CB.create({ stage: 1, seed: 124 });
  wLose.shotsLeft = 0;
  wLose.balls = [];
  const loseEvs = CB.step(wLose, 1 / 60, {});
  const loseEnd = loseEvs.find(e => e.type === 'roundEnd');
  assert.ok(loseEnd && loseEnd.result.won === false, 'ends as loss when out of shots');
  assert.ok(loseEnd.result.coins >= 6, 'awards consolation coins so kids keep progressing');
});

test('endless mode advances waves on bucket fill and ends cleanly out of shots', () => {
  const w = CB.create({ mode: 'endless', seed: 404 });
  assert.equal(w.mode, 'endless');
  assert.equal(w.wave, 1);
  for (const bkt of w.buckets) {
    for (let i = 0; i < bkt.need; i++) {
      w.balls.push({
        id: 200 + bkt.id * 20 + i, x: bkt.x, y: bkt.y - 10,
        vx: 0, vy: 240, r: CB.BALL_R, rot: 0, vrot: 0,
        squashX: 1, squashY: 1, age: 0, stallT: 0, portalCd: 0, usedGates: {}, cloned: false, trail: []
      });
    }
  }
  let nextWave = false;
  for (let f = 0; f < 75; f++) {
    const evs = CB.step(w, 1 / 60, {});
    if (evs.some(e => e.type === 'nextWave')) { nextWave = true; break; }
  }
  assert.equal(nextWave, true, 'endless advances to wave 2');
  assert.equal(w.wave, 2);
  assert.equal(w.over, false);
});

test('save persistence, stage unlock, and ball style shop buyItem work cleanly', () => {
  const s = CB.loadSave({ v: 999, coins: 9999 }); // invalid version falls back safely
  assert.equal(s.v, CB.SAVE_VERSION);
  assert.equal(s.coins, 0);
  assert.equal(s.unlocked, 1);
  assert.deepEqual(s.styles, [0]);

  CB.applyResult(s, { won: true, mode: 'stage', stage: 1, stars: 3, score: 1200, coins: 60 });
  assert.equal(s.coins, 60);
  assert.equal(s.unlocked, 2);
  assert.equal(s.stars[0], 3);
  assert.equal(CB.totalStars(s), 3);

  assert.equal(CB.buyItem(s, 1), 'buy'); // Strawberry costs 35
  assert.equal(s.coins, 25);
  assert.equal(s.style, 1);
  assert.equal(CB.buyItem(s, 5), 'poor'); // Golden costs 275
  assert.equal(CB.buyItem(s, 0), 'equip');
  assert.equal(s.style, 0);
  assert.equal(CB.buyItem(s, 99), 'invalid');

  const rt = CB.loadSave(JSON.parse(JSON.stringify(s)));
  assert.equal(rt.coins, 25);
  assert.equal(rt.unlocked, 2);
  assert.ok(rt.styles.includes(1));
});

test('owned files satisfy HTML/CSS/art/SVG platform guardrails', () => {
  const html = fs.readFileSync(path.join(gameDir, 'index.html'), 'utf8');
  assert.match(html, /<html lang="ar" dir="rtl">/);
  assert.doesNotMatch(html, /type="module"/i);
  assert.doesNotMatch(html, /https?:\/\//i);
  for (const id of ['game', 'scrTitle', 'btnPlay', 'btnShop', 'hud', 'btnPause', 'scrPause', 'btnResume', 'btnRestart', 'btnHome', 'scrResult', 'btnAgain', 'btnResShop', 'btnResHome', 'scrShop', 'btnShopBack']) {
    assert.ok(html.includes(`id="${id}"`), `index.html contains #${id}`);
  }

  const css = fs.readFileSync(path.join(gameDir, 'style.css'), 'utf8');
  assert.doesNotMatch(css, /backdrop-filter/i);
  assert.match(css, /prefers-reduced-motion:\s*no-preference/);

  const art = fs.readFileSync(path.join(gameDir, 'art.js'), 'utf8');
  assert.match(art, /alpha:\s*false/);
  assert.match(art, /#1c2250/);
  assert.match(art, /ctx\.direction\s*=\s*'rtl'/);
  assert.doesNotMatch(art, /\b(getImageData|toDataURL)\b/);

  const svg = fs.readFileSync(path.join(gameDir, 'thumb.svg'), 'utf8');
  assert.match(svg, /viewBox="0 0 400 400"/);
  assert.doesNotMatch(svg, /<text[\s>]/i);
  assert.ok(Buffer.byteLength(svg, 'utf8') < 12 * 1024, 'thumb.svg is under 12 KB');
});

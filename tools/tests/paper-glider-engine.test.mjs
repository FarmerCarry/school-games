// Paper Glider (طائرة الفصل) pure Node engine & contract tests.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const gameDir = path.join(repo, 'games/paper-glider');
const enginePath = path.join(gameDir, 'engine.js');
const PG = require(enginePath);

test('engine.js is pure: zero DOM, zero Kit, zero Math.random, zero storage/network', () => {
  const src = fs.readFileSync(enginePath, 'utf8');
  assert.doesNotMatch(src, /\bMath\.random\s*\(/);
  assert.doesNotMatch(src, /\bKit\s*\./);
  assert.doesNotMatch(src, /\bdocument\s*\./);
  assert.doesNotMatch(src, /\blocalStorage\b/);
  assert.doesNotMatch(src, /\bfetch\s*\(/);
});

test('defines 4 connected school zones, 3 5-tier upgrades, and 6 craft skins', () => {
  assert.equal(PG.ZONES.length, 4);
  assert.deepEqual(PG.ZONES.map(z => z.id), ['classroom', 'hallway', 'gym', 'playground']);
  assert.equal(PG.UPGRADES.length, 3);
  for (const u of PG.UPGRADES) {
    assert.equal(u.costs.length, 5, `${u.id} has 5 upgrade tiers`);
  }
  assert.equal(PG.SKINS.length, 6);
  assert.equal(PG.SKINS[0].cost, 0);
  for (let i = 1; i < PG.SKINS.length; i++) {
    assert.ok(PG.SKINS[i].cost > PG.SKINS[i - 1].cost, `skin ${i} cost ascends`);
  }
});

test('determinism: identical seed, upgrades, dda and inputs yield identical states', () => {
  const runOnce = () => {
    const w = PG.create({ seed: 4242, dda: 0.35, upgrades: { launch: 2, wings: 1, boost: 2 }, skin: 3 });
    for (let f = 0; f < 240; f++) {
      PG.step(w, 1 / 60, {
        dive: f >= 10 && f < 45,
        up: f >= 55 && f < 95,
        boost: f >= 110 && f < 145
      });
    }
    return PG.publicState(w, 'play');
  };
  assert.deepEqual(runOnce(), runOnce());
});

test('initial state starts at score 0 / time 0 / actions 0 and actions only increment on real play input', () => {
  const w = PG.create({ seed: 101 });
  const init = PG.publicState(w, 'play');
  assert.equal(init.score, 0);
  assert.equal(init.time, 0);
  assert.equal(init.actions, 0);

  // Flight without input advances time & distance, NEVER actions!
  for (let f = 0; f < 60; f++) PG.step(w, 1 / 60, {});
  const passive = PG.publicState(w, 'play');
  assert.ok(passive.time > 0.9, 'time advances in play');
  assert.ok(passive.score > 5, 'glider flies forward immediately');
  assert.equal(passive.actions, 0, 'actions never increments without player input');

  // Holding ArrowUp / Space increments actions immediately
  PG.step(w, 1 / 60, { up: true });
  assert.equal(w.actions, 1, 'pull-up edge increments actions');
  PG.step(w, 1 / 60, { up: false, boost: true });
  assert.equal(w.actions, 2, 'boost edge increments actions');

  // Demo attract flight never increments actions or play time
  const demo = PG.create({ demo: true, seed: 202 });
  for (let f = 0; f < 120; f++) PG.step(demo, 1 / 60, { up: true, boost: true });
  assert.equal(demo.actions, 0);
  assert.equal(demo.time, 0);
});

test('swoop dive builds speed, pull-up climbs, and paper-booster burns fuel to accelerate', () => {
  const wDive = PG.create({ seed: 303 });
  const wUp = PG.create({ seed: 303 });
  const wBoost = PG.create({ seed: 303 });

  for (let f = 0; f < 30; f++) {
    PG.step(wDive, 1 / 60, { dive: true });
    PG.step(wUp, 1 / 60, { up: true });
    PG.step(wBoost, 1 / 60, { boost: true });
  }
  assert.ok(wDive.plane.angle > 0.2, 'dive pitches nose downward');
  assert.ok(wUp.plane.angle < -0.35, 'pull-up pitches nose upward');
  assert.ok(wUp.plane.y < wDive.plane.y, 'pull-up climbs higher than dive');
  assert.ok(wBoost.plane.speed > wUp.plane.speed + 120, 'paper-booster strongly accelerates speed');
  assert.ok(wBoost.plane.fuel < wBoost.plane.maxFuel, 'paper-booster consumes fuel');
  assert.equal(wBoost.plane.boosting, true);
});

test('star hoops, updraft fans, rubber erasers, balloons, and soft hazard bumps work cleanly', () => {
  const w = PG.create({ seed: 505 });
  w.items = [
    { id: 901, type: 'hoop', x: w.plane.x + 10, y: w.plane.y, r: 58, got: false, cued: false, phase: 0 }
  ];
  w.plane.fuel = 40;
  const beforeSpeed = w.plane.speed;
  const hoopEvs = PG.step(w, 1 / 60, {});
  assert.ok(hoopEvs.some(e => e.type === 'hoop'), 'threading star hoop fires hoop event');
  assert.equal(w.hoops, 1);
  assert.equal(w.combo, 1);
  assert.ok(w.coinsRun >= 5);
  assert.ok(w.plane.speed > beforeSpeed + 80);
  assert.ok(w.plane.fuel > 60, 'hoop recharges boost fuel');

  // Updraft fan lifts plane & recharges fuel
  w.items = [{ id: 902, type: 'fan', x: w.plane.x + 8, y: PG.FLOOR_Y, w: 100, h: 420, zone: 0, phase: 0 }];
  w.plane.y = 420;
  w.plane.fuel = 50;
  const fanEvs = PG.step(w, 1 / 60, {});
  assert.ok(fanEvs.some(e => e.type === 'updraft'), 'fan column fires updraft event');
  assert.equal(w.plane.inUpdraft, true);
  assert.ok(w.plane.fuel > 50);

  // Rubber eraser bounce
  w.items = [{ id: 903, type: 'bumper', style: 'eraser', x: w.plane.x + 8, y: PG.FLOOR_Y - 32, w: 94, h: 34, squash: 0, cd: 0 }];
  w.plane.y = PG.FLOOR_Y - 40;
  const bounceEvs = PG.step(w, 1 / 60, {});
  assert.ok(bounceEvs.some(e => e.type === 'bounce' && e.style === 'eraser'), 'eraser triggers bounce event');
  assert.ok(w.plane.angle < -0.35, 'bounce launches plane upward');

  // Soft hazard bump slows gently & resets combo without insta-death
  w.plane.invuln = 0;
  w.hazards = [{ id: 904, kind: 'books', x: w.plane.x + 8, y: w.plane.y, w: 66, h: 110, hit: false, phase: 0 }];
  const spdPreBump = w.plane.speed;
  const bumpEvs = PG.step(w, 1 / 60, {});
  assert.ok(bumpEvs.some(e => e.type === 'bump'), 'soft hazard fires bump event');
  assert.ok(w.plane.speed < spdPreBump, 'bump slows plane gently');
  assert.equal(w.combo, 0);
  assert.equal(w.over, false, 'soft hazard does not insta-kill');
});

test('zone transitions fire cleanly across all 4 zones and gentle landing finishes flight', () => {
  const w = PG.create({ seed: 606 });
  w.hazards = [];
  w.items = [];
  // Jump to hallway boundary
  w.plane.x = PG.START_X + 180 * PG.PX_PER_M + 10;
  let evs = PG.step(w, 1 / 60, {});
  assert.ok(evs.some(e => e.type === 'zone' && e.zone === 1));
  assert.equal(w.zone, 1);

  // Jump to playground boundary
  w.plane.x = PG.START_X + 620 * PG.PX_PER_M + 10;
  evs = PG.step(w, 1 / 60, {});
  assert.ok(evs.some(e => e.type === 'zone' && e.zone === 3));
  assert.equal(w.zone, 3);
  assert.equal(w.bestZone, 3);

  // Low airspeed touchdown triggers gentle landing slide and flightEnd
  w.plane.y = PG.FLOOR_Y - 12;
  w.plane.speed = 140;
  w.plane.angle = 0.25;
  w.skims = 2;
  let endEv = null;
  for (let i = 0; i < 120 && !w.over; i++) {
    const stepEvs = PG.step(w, 1 / 60, {});
    endEv = stepEvs.find(e => e.type === 'flightEnd') || endEv;
  }
  assert.equal(w.over, true);
  assert.ok(endEv && endEv.result.distance >= 620);
  assert.ok(endEv.result.coins >= 12);
});

test('upgrades measurably improve launch speed, fuel tank, and flight range', () => {
  const w0 = PG.create({ seed: 707, upgrades: { launch: 0, wings: 0, boost: 0 } });
  const w5 = PG.create({ seed: 707, upgrades: { launch: 5, wings: 5, boost: 5 } });
  assert.ok(w5.plane.speed > w0.plane.speed + 200);
  assert.ok(w5.plane.maxFuel > w0.plane.maxFuel + 100);

  for (let i = 0; i < 600 && !w0.over; i++) PG.step(w0, 1 / 60, { boost: i < 90 });
  for (let i = 0; i < 600 && !w5.over; i++) PG.step(w5, 1 / 60, { boost: i < 150 });
  assert.ok(w5.distance > w0.distance + 80, `tier 5 glides farther (${w5.distance} vs ${w0.distance})`);
});

test('persistent workshop save buys upgrades & skins, applies results, and tracks nextGoal', () => {
  const s = PG.loadSave({ v: 99, coins: 999 });
  assert.equal(s.v, PG.SAVE_VERSION);
  assert.equal(s.coins, 0);
  assert.deepEqual(s.upgrades, { launch: 0, wings: 0, boost: 0 });
  assert.deepEqual(s.skins, [0]);

  const res = { distance: 145, score: 145, coins: 85, zone: 1 };
  PG.applyResult(s, res);
  assert.equal(res.isNewBest, true);
  assert.equal(s.bestDist, 145);
  assert.equal(s.bestZone, 1);
  assert.equal(s.coins, 85);

  assert.equal(PG.buyUpgrade(s, 'launch'), 'buy'); // costs 20 -> 65 left
  assert.equal(s.upgrades.launch, 1);
  assert.equal(s.coins, 65);
  assert.equal(PG.buyUpgrade(s, 'nope'), 'invalid');

  assert.equal(PG.buySkin(s, 1), 'buy'); // costs 30 -> 35 left
  assert.equal(s.skin, 1);
  assert.equal(s.coins, 35);
  assert.equal(PG.buySkin(s, 5), 'poor'); // costs 250
  assert.equal(PG.buySkin(s, 0), 'equip');
  assert.equal(s.skin, 0);

  const goal = PG.nextGoal(s);
  assert.ok(goal && goal.cost === 20, 'nextGoal finds cheapest remaining upgrade');

  const roundtrip = PG.loadSave(JSON.parse(JSON.stringify(s)));
  assert.equal(roundtrip.coins, 35);
  assert.equal(roundtrip.upgrades.launch, 1);
  assert.ok(roundtrip.skins.includes(1));
});

test('static contract: uniform DOM IDs, zero-text thumb.svg <12KB, cached alpha:false canvas, no blur/module', () => {
  const html = fs.readFileSync(path.join(gameDir, 'classic.html'), 'utf8');
  const css = fs.readFileSync(path.join(gameDir, 'style.css'), 'utf8');
  const art = fs.readFileSync(path.join(gameDir, 'art.js'), 'utf8');
  const svg = fs.readFileSync(path.join(gameDir, 'thumb.svg'), 'utf8');

  assert.match(html, /<html lang="ar" dir="rtl">/);
  assert.doesNotMatch(html, /type="module"/);
  for (const id of [
    'game', 'scrTitle', 'btnPlay', 'btnShop', 'hud', 'btnPause',
    'scrPause', 'btnResume', 'btnRestart', 'btnHome',
    'scrResult', 'btnAgain', 'btnResShop', 'btnResHome',
    'scrShop', 'btnShopBack'
  ]) {
    assert.ok(html.includes(`id="${id}"`), `classic.html contains #${id}`);
  }

  assert.doesNotMatch(css, /backdrop-filter/i);
  assert.match(css, /prefers-reduced-motion:\s*no-preference/);

  assert.match(art, /alpha:\s*false/);
  const drawBody = art.slice(art.indexOf('function draw(ctx'));
  assert.doesNotMatch(drawBody, /createLinearGradient|createRadialGradient|getImageData|toDataURL/);

  assert.match(svg, /viewBox="0 0 400 400"/);
  assert.doesNotMatch(svg, /<text\b/i);
  assert.ok(Buffer.byteLength(svg, 'utf8') < 12 * 1024, 'thumb.svg is under 12 KB');
});

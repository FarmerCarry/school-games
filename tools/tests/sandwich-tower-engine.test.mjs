// Sandwich Tower's pure engine in Node: the crane and drops, perfect snaps and crooked
// landings, tumbles and topples that cost hearts (never on levels 1 and 2), straightening and
// hearts back after perfect streaks, the bun and the chomp, stars, saves and eater unlocks,
// wind and the landing shadow, «إلى القمر», the two-player race, and every level's difficulty
// for scripted players.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { test } from 'node:test';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const source = readFileSync(path.join(repo, 'games/sandwich-tower/engine.js'), 'utf8');
const context = {};
vm.createContext(context);
vm.runInContext(source, context, { filename: 'engine.js' });
const ST = context.ST;
const DT = 1 / 60;

function stepUntil(w, pred = () => false, seconds = 30) {
  const events = [];
  for (let i = 0; i < seconds * 60; i++) {
    ST.step(w, DT);
    events.push(...w.ev); w.ev.length = 0;
    if (pred(w, events)) break;
  }
  return events;
}
const ready = (w, i = 0) => { const t = w.towers[i]; return w.phase === 'play' && !!t.hanging && t.rest <= 0 && !t.falling && t.rebuildT <= 0; };
// Waits for the next piece, moves the crane so it lands off px from the tower top, drops it.
function dropAt(w, off, i = 0) {
  stepUntil(w, () => ready(w, i) || w.phase !== 'play');
  assert.ok(ready(w, i), 'a piece hangs from the crane');
  const t = w.towers[i];
  t.crane.x += ST.top(t).x + off - ST.landingX(w, i);
  assert.equal(ST.drop(w, i), true);
  return stepUntil(w, () => !t.falling);
}
// A scripted player: aims each piece at a normal-distributed offset of sigma px.
function play(opts, sigma, seed = 1) {
  const w = ST.create(Object.assign({ mode: 'level', level: 1, seed }, opts));
  const r = ST.rng(seed * 7 + 3);
  const gauss = () => { let u = 0; for (let i = 0; i < 6; i++) u += r(); return (u - 3) / Math.sqrt(0.5); };
  let aim = null;
  for (let i = 0; i < 400 * 60 && w.phase !== 'done'; i++) {
    if (ready(w)) {
      if (aim === null) aim = gauss() * sigma;
      if (Math.abs(ST.landingX(w, 0) - ST.top(w.towers[0]).x - aim) < 8) { ST.drop(w, 0); aim = null; }
    }
    ST.step(w, DT); w.ev.length = 0;
  }
  return w.result;
}
const rate = (opts, sigma, n = 60) => {
  let won = 0;
  for (let s = 1; s <= n; s++) if (play(opts, sigma, s)?.won) won++;
  return won / n;
};

test('the engine is pure: no DOM, no Kit, no timers, no Math.random', () => {
  const code = source.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
  assert.doesNotMatch(code, /Math\.random|document\.|Kit\.|setTimeout|setInterval|localStorage|requestAnimationFrame|Date\.now|window\./);
});

test('twelve levels in three worlds that get taller and faster; levels 1 and 2 are free', () => {
  assert.equal(ST.LEVELS.length, 12);
  assert.deepEqual([...new Set(Array.from(ST.LEVELS, l => l.world))], [0, 1, 2]);
  for (let i = 1; i < 12; i++) {
    assert.ok(ST.LEVELS[i].target >= ST.LEVELS[i - 1].target, 'targets never shrink');
    assert.ok(ST.LEVELS[i].speed > ST.LEVELS[i - 1].speed, 'each level is faster');
  }
  assert.deepEqual(Array.from(ST.LEVELS, l => !!l.free), [true, true, false, false, false, false, false, false, false, false, false, false]);
  assert.ok(ST.LEVELS.slice(0, 5).every(l => !l.wind), 'no wind in the first five levels');
  assert.ok(ST.LEVELS.slice(8).every(l => l.moon), 'world 3 has moon gravity');
});

test('nothing drops without input; one drop at a time; the first piece is bread; a seed repeats', () => {
  const w = ST.create({ mode: 'level', level: 3, seed: 5 });
  assert.equal(w.towers[0].hanging, 'bread');
  stepUntil(w, () => false, 5);
  assert.equal(w.towers[0].drops, 0);
  assert.equal(ST.stacked(w.towers[0]), 0);
  assert.equal(ST.drop(w, 0), true);
  assert.equal(ST.drop(w, 0), false, 'no second drop while one falls');
  const a = ST.create({ mode: 'level', level: 4, seed: 9 }), b = ST.create({ mode: 'level', level: 4, seed: 9 });
  assert.deepEqual([a.towers[0].hanging, ...a.towers[0].queue], [b.towers[0].hanging, ...b.towers[0].queue]);
});

test('a drop near the middle snaps perfect; a sloppy one stays crooked; a wild one tumbles', () => {
  const w = ST.create({ mode: 'level', level: 5, seed: 2, dda: 0.5 });
  const t = w.towers[0];
  let ev = dropAt(w, w.perfectR - 2);
  const p = ev.find(e => e.type === 'perfect');
  assert.ok(p, 'perfect');
  assert.equal(ST.top(t).x, t.pieces[0].x, 'snapped to the middle');
  assert.equal(t.combo, 1);
  ev = dropAt(w, 60);
  assert.ok(ev.find(e => e.type === 'land'), 'landed crooked');
  assert.ok(Math.abs(ST.top(t).off - 60) < 2, 'stays where it fell');
  assert.equal(t.combo, 0, 'the streak breaks');
  assert.equal(t.hearts, 3);
  ev = dropAt(w, 230);
  assert.ok(ev.find(e => e.type === 'miss' && e.why === 'tumble'));
  assert.equal(t.hearts, 2, 'a tumble costs a heart');
  assert.equal(ST.stacked(t), 2, 'the tower below stays');
  const easy = ST.create({ mode: 'level', level: 1, seed: 2, dda: 0.5 });
  dropAt(easy, 80);
  assert.ok(Math.abs(ST.top(easy.towers[0]).off - 40) < 2, 'level 1 pulls a crooked piece halfway back');
});

test('a tower that leans too far topples from the weak point and costs a heart', () => {
  const w = ST.create({ mode: 'level', level: 5, seed: 3, dda: 0.5 });
  const t = w.towers[0];
  dropAt(w, 0); dropAt(w, 0);
  let ev = [];
  for (let i = 0; i < 4 && !ev.some(e => e.type === 'topple'); i++) ev = dropAt(w, 100);
  const top = ev.find(e => e.type === 'topple');
  assert.ok(top, 'the leaning part falls');
  assert.ok(top.count >= 1);
  assert.equal(t.hearts, 2);
  assert.ok(ST.stacked(t) >= 1 && t.pieces[1].id === 'bread', 'the straight bottom stays');
  assert.ok(t.debris.length > 0, 'the fallen pieces fly off');
});

test('levels 1 and 2 never cost a heart, but misses still cost stars', () => {
  const w = ST.create({ mode: 'level', level: 1, seed: 4, dda: 0.5 });
  const t = w.towers[0];
  for (let i = 0; i < 5; i++) {
    const ev = dropAt(w, -240);
    assert.ok(ev.find(e => e.type === 'miss' && e.free));
  }
  assert.equal(t.hearts, 3);
  assert.equal(w.phase, 'play');
  while (w.phase === 'play') dropAt(w, 0);
  stepUntil(w, () => w.phase === 'done', 10);
  assert.equal(w.result.won, true);
  assert.equal(w.result.stars, 1);
});

test('three perfects straighten the tower; five give a heart back', () => {
  const w = ST.create({ mode: 'level', level: 6, seed: 6, dda: 0.5 });
  const t = w.towers[0];
  dropAt(w, 60);
  dropAt(w, 230);
  assert.equal(t.hearts, 2);
  const before = Math.abs(t.pieces[1].off);
  const ev = [];
  for (let i = 0; i < 5; i++) ev.push(...dropAt(w, 0));
  assert.ok(ev.some(e => e.type === 'straighten'));
  assert.ok(Math.abs(t.pieces[1].off) < before, 'the crooked piece slid back');
  assert.ok(ev.some(e => e.type === 'heart'));
  assert.equal(t.hearts, 3);
});

test('reaching the goal drops the bun, the eater chomps, and stars count misses', () => {
  const w = ST.create({ mode: 'level', level: 3, seed: 8, dda: 0.5 });
  const t = w.towers[0];
  const ev = [];
  dropAt(w, 230);
  while (w.phase === 'play') ev.push(...dropAt(w, 0));
  assert.equal(ST.stacked(t), ST.LEVELS[2].target);
  assert.equal(t.bun, true);
  assert.equal(ST.top(t).id, 'bun');
  ev.push(...stepUntil(w, () => w.phase === 'done', 10));
  const order = ev.map(e => e.type).filter(x => ['bun', 'chomp', 'done'].includes(x));
  assert.deepEqual(order, ['bun', 'chomp', 'done']);
  assert.equal(w.result.won, true);
  assert.equal(w.result.stars, 2, 'one miss: two stars');
  assert.equal(w.result.height, ST.LEVELS[2].target);
  assert.ok(w.result.score > 0);
});

test('three lost hearts end the level; «إلى القمر» feeds the eater whatever was built', () => {
  const w = ST.create({ mode: 'level', level: 4, seed: 1 });
  for (let i = 0; i < 3; i++) dropAt(w, 240);
  assert.equal(w.phase, 'lost');
  stepUntil(w, () => w.phase === 'done', 5);
  assert.equal(w.result.won, false);
  assert.equal(w.result.stars, 0);
  const e = ST.create({ mode: 'endless', seed: 1 });
  for (let i = 0; i < 4; i++) dropAt(e, 0);
  for (let i = 0; i < 3; i++) dropAt(e, 240);
  assert.equal(e.phase, 'bun', 'the eater still comes');
  stepUntil(e, () => e.phase === 'done', 5);
  assert.equal(e.result.height, 4);
  assert.ok(e.result.score > 0);
});

test('wind pushes falling pieces and the shadow shows where they will land', () => {
  const w = ST.create({ mode: 'level', level: 8, seed: 3, dda: 0.5 });
  stepUntil(w, () => w.wind !== 0 && w.windT > 1 && ready(w));
  const t = w.towers[0], craneX = t.crane.x, guess = ST.landingX(w, 0);
  assert.ok(Math.abs(guess - craneX) > 10, 'the wind moves the landing spot');
  assert.equal(Math.sign(guess - craneX), Math.sign(w.wind));
  ST.drop(w, 0);
  let landed = null;
  stepUntil(w, (_, ev) => { const e = ev.find(x => x.type === 'land' || x.type === 'perfect' || x.type === 'miss'); if (e) landed = e; return !!e; });
  assert.ok(landed);
  if (landed.type === 'land') assert.ok(Math.abs(landed.x - guess) < 4, 'landed where the shadow said');
});

test('saves: stars keep the best, levels open in order, eaters open with total stars', () => {
  const s = ST.loadSave(null);
  assert.equal(ST.unlocked(s), 1);
  assert.equal(s.eater, 'monster');
  let news = ST.record(s, { mode: 'level', level: 1, won: true, stars: 2, height: 6 });
  assert.equal(news.newStars, 2);
  assert.equal(news.opened, 2);
  news = ST.record(s, { mode: 'level', level: 1, won: true, stars: 1, height: 6 });
  assert.equal(s.stars[0], 2, 'a worse run never lowers stars');
  assert.equal(news.opened, 0);
  ST.record(s, { mode: 'level', level: 2, won: true, stars: 3 });
  ST.record(s, { mode: 'level', level: 3, won: true, stars: 1 });
  assert.equal(ST.totalStars(s), 6);
  assert.equal(ST.eaterOpen(s, 'dog'), true);
  assert.equal(ST.eaterOpen(s, 'dino'), false);
  news = ST.record(s, { mode: 'endless', won: false, stars: 0, height: 12 });
  assert.equal(news.newBest, true);
  assert.equal(s.best, 12);
  assert.equal(ST.record(s, { mode: 'endless', won: false, stars: 0, height: 9 }).newBest, false);
});

test('loadSave repairs anything odd and keeps the stars of the older save', () => {
  const junk = ST.loadSave({ stars: [9, -1, 'x', 2.7, 3], best: -5, eater: 'robot', coach: 'yes' });
  assert.deepEqual([...junk.stars.slice(0, 5)], [0, 0, 0, 2, 3]);
  assert.equal(junk.best, 0);
  assert.equal(junk.eater, 'monster', 'a locked eater is not worn');
  assert.equal(junk.coach, false);
  const old = ST.loadSave({ v: 1, stars: [3, 2, 1], best: [0, 0], endless: 17, eater: 0, seen: 1, coach: true });
  assert.deepEqual([...old.stars.slice(0, 4)], [3, 2, 1, 0]);
  assert.equal(old.best, 17);
  assert.equal(old.coach, true);
  assert.equal(ST.loadSave('nonsense').stars.length, 12);
});

test('two players: two towers that never cross the middle; first to the goal wins; hearts out rebuilds', () => {
  const w = ST.create({ mode: 'duo', seed: 4 });
  assert.equal(w.towers.length, 2);
  const [a, b] = w.towers;
  for (let i = 0; i < 400; i++) {
    ST.step(w, DT); w.ev.length = 0;
    assert.ok(a.crane.x + ST.FOOD.lettuce.w / 2 < ST.W / 2 + 0.5 && b.crane.x - ST.FOOD.lettuce.w / 2 > ST.W / 2 - 0.5, 'pieces stay on their side');
  }
  for (let i = 0; i < 3; i++) dropAt(w, 240, 1);
  assert.equal(w.phase, 'play');
  assert.ok(b.rebuildT > 0, 'the right tower crumbles and starts again');
  stepUntil(w, () => b.rebuildT <= 0);
  assert.equal(b.hearts, 3);
  while (w.phase === 'play') dropAt(w, 0, 0);
  assert.equal(w.winner, 0);
  stepUntil(w, () => w.phase === 'done', 10);
  assert.equal(w.result.winner, 0);
  assert.equal(ST.stacked(a), ST.DUO_TARGET);
});

test('difficulty: careful players win every level; average players win most; beginners finish world 1', () => {
  for (let level = 1; level <= 12; level++) {
    for (const dda of [0, 1]) assert.ok(rate({ level, dda }, 20, 12) >= 0.9, `careful player, level ${level}, dda ${dda}`);
  }
  assert.ok(rate({ level: 1, dda: 0.35 }, 70, 30) >= 0.95, 'level 1 is always finished');
  assert.ok(rate({ level: 2, dda: 0.35 }, 70, 30) >= 0.95, 'level 2 is always finished');
  const mid = [3, 6, 9, 12].map(level => rate({ level, dda: 0.35 }, 45, 40));
  assert.ok(mid[0] >= 0.85 && mid[3] >= 0.5, 'average player: ' + mid);
  assert.ok(mid[0] >= mid[3], 'later levels are harder');
  const easy = ST.create({ mode: 'level', level: 8, dda: 0 }), hard = ST.create({ mode: 'level', level: 8, dda: 1 });
  assert.ok(easy.speedMul < hard.speedMul && easy.perfectR > hard.perfectR, 'the difficulty dial slows the crane and widens the perfect zone');
});

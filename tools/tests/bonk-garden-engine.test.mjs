// Bonk Garden — Zero-Title Garden Pop Blitz pure engine tests: 3 live peeking moles on frame 1,
// zero bunny penalties, Golden Crown Fever (x3), snappy 25-30s blitz stages, 2P Split-Garden Duel
// (WASD vs Arrows/Mouse), DDA pop-speed pacing, helmets, socks, pies, endless hearts, and saves.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { test } from 'node:test';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const source = readFileSync(path.join(repo, 'games/bonk-garden/engine.js'), 'utf8');
const context = { window: {} };
vm.createContext(context);
vm.runInContext(source, context, { filename: 'engine.js' });
const BG = context.window.BG;
const DT = 1 / 60;
const plain = v => JSON.parse(JSON.stringify(v));

function run(w, seconds, each = () => {}) {
  const events = [];
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    BG.step(w, DT);
    each(w);
    events.push(...w.ev); w.ev.length = 0;
  }
  return events;
}
function still(level = 1, d = 0.30) {
  const w = BG.create({ level, d, seed: 7 });
  w.spec.gap = 1e6; w.spawnT = -1e6;
  return w;
}
function put(w, i, kind, extra = {}) {
  const k = BG.KINDS[kind];
  w.holes[i].c = Object.assign({ id: w.nextId++, kind, st: 'up', t: 0, stay: 5, hp: k.hp, helmet: kind === 'helmet', hops: k.hops || 0, free: false, wind: 0, mood: 0, born: w.t }, extra);
  return w.holes[i].c;
}
function swing(w, i) { const ok = BG.swing(w, i); const ev = w.ev.slice(); w.ev.length = 0; return { ok, ev }; }

test('the engine is pure: no DOM, no Kit, no timers, no Math.random, no Date', () => {
  const code = source.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
  assert.doesNotMatch(code, /Math\.random|document\.|Kit\.|setTimeout|setInterval|localStorage|requestAnimationFrame|Date\.now|new Date/);
});

test('12 snackable 25-30s blitz levels with zero harsh bunny penalty and Golden Crown Fever spawns', () => {
  assert.equal(BG.LEVELS_N, 12);
  assert.equal('bunny' in BG.KINDS, false, 'harsh bunny penalty removed');
  assert.ok(BG.KINDS.crown && BG.KINDS.crown.crown === true, 'Golden Crown critter exists');
  assert.equal(BG.FEVER_MULT, 3, 'Golden Crown Fever awards x3 points');

  for (let n = 1; n <= 12; n++) {
    const s = BG.level(n, 0.30);
    assert.ok(s.dur >= 25 && s.dur <= 30, `L${n} snappy blitz duration (${s.dur}s)`);
    assert.ok(!s.kinds.some(k => k[0] === 'bunny'), `L${n} has zero bunny penalties`);
    assert.ok(s.kinds.some(k => k[0] === 'crown'), `L${n} features Golden Crown Fever critters`);
  }
  // DDA scaling: d=0 slower & calmer than d=1; L1 ignores DDA
  for (let n = 2; n <= 12; n++) {
    const e = BG.level(n, 0), h = BG.level(n, 1);
    assert.ok(e.stay > h.stay && e.gap > h.gap);
  }
  assert.deepEqual(plain(BG.level(1, 0)), plain(BG.level(1, 1)), 'Stage 1 stays gentle at every DDA level');
});

test('waitStart renders 3 live peeking moles on frame 1; timer stays 0 until Mole #1 bonk starts Stage 1', () => {
  const w = BG.create({ level: 1, d: 0.3, seed: 5, waitStart: true });
  assert.equal(w.waiting, true);
  assert.equal(w.up, 3, '3 live peeking moles on frame 1');
  assert.ok(BG.bonkable(w.holes[4].c), 'middle hole (KeyS) has a live peeking mole');

  // Idle frames keep t = 0 and produce zero events
  const idle = run(w, 2);
  assert.deepEqual(idle, []);
  assert.equal(w.t, 0);

  // Bonking Mole #1 immediately starts Stage 1 and scores +1
  const r = swing(w, 4);
  assert.equal(r.ok, true);
  assert.equal(w.waiting, false);
  assert.equal(w.started, true);
  assert.equal(w.score, 1);
  assert.ok(r.ev.some(e => e.type === 'started'));
  assert.ok(r.ev.some(e => e.type === 'bonk'));
  run(w, 1);
  assert.ok(w.t > 0.9, 'timer ticks normally once Mole #1 is bonked');
});

test('bonking a Golden Crown critter scores +5 and immediately ignites x3 Golden Crown Fever with giant neighbor bonks', () => {
  const w = still(1);
  put(w, 4, 'crown');
  const r = swing(w, 4);
  assert.equal(r.ok, true);
  assert.equal(w.score, 5);
  assert.equal(w.frenzy, BG.FRENZY);
  assert.equal(w.frenzies, 1);
  assert.ok(r.ev.some(e => e.type === 'frenzy'));

  // During Fever, every hole pops and swinging bonks neighbors at x3 multiplier!
  run(w, DT);
  assert.equal(w.holes.filter(h => h.c).length, 9);
  put(w, 4, 'potato');
  const nb = BG.neighbours(w, 4);
  for (const n of nb) put(w, n, 'potato');
  const before = w.score;
  swing(w, 4);
  assert.equal(w.score - before, (1 + nb.length) * BG.FEVER_MULT, 'x3 Golden Crown Fever multiplier on hole + neighbors');
});

test('2P Split-Garden Duel maps WASD (Left) vs Arrows (Right), spawns mirrored critters, and crowns higher scorer', () => {
  const w = BG.create({ duo: true, seed: 42, waitStart: true });
  assert.equal(w.spec.duo, true);
  assert.equal(w.holes.length, 8);
  assert.deepEqual(plain(w.holes.slice(0, 4).map(h => h.code)), ['KeyW', 'KeyA', 'KeyS', 'KeyD']);
  assert.deepEqual(plain(w.holes.slice(4, 8).map(h => h.code)), ['ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight']);
  assert.ok(w.holes.slice(0, 4).every(h => h.side === 0 && h.x < 640));
  assert.ok(w.holes.slice(4, 8).every(h => h.side === 1 && h.x > 640));

  // P1 bonks Left hole 0 (W), P2 bonks Right hole 4 (ArrowUp)
  swing(w, 0);
  swing(w, 4);
  assert.deepEqual(plain(w.scores), [1, 1]);

  // P2 hits a Golden Crown on Right side -> P2 gets +5 & Fever on side 1 only!
  put(w, 5, 'crown');
  swing(w, 5);
  assert.equal(w.scores[1], 6);
  assert.ok(w.fevers[1] > 0 && w.fevers[0] === 0);

  // Advance to 30s end -> P2 wins!
  run(w, BG.DUO_DUR + BG.OVER + 0.2);
  assert.equal(w.phase, 'done');
  assert.equal(w.winner, 1);
});

test('helmet 2-hit, sock hop, pie splat, double-click forgiveness, endless hearts, and saves work cleanly', () => {
  const w = still(2);
  const c = put(w, 3, 'helmet');
  assert.equal(swing(w, 3).ev[0].type, 'clank');
  assert.equal(c.helmet, false);
  assert.equal(swing(w, 3).ev[0].type, 'bonk');
  assert.equal(w.score, 3);

  // Double-click on squashed critter never counts as whiff
  w.spec.whiffBreaks = true; w.combo = 5;
  put(w, 1, 'potato'); swing(w, 1);
  const again = swing(w, 1);
  assert.equal(again.ev[0].type, 'again');
  assert.equal(w.whiffs, 0);
  assert.equal(w.combo, 6);

  // Sock hops twice
  const sw = still(6); put(sw, 0, 'sock', { stay: 0.25 });
  assert.equal(run(sw, 2.5).filter(e => e.type === 'hop').length, 2);

  // Pie splats if ignored
  const pw = still(8); put(pw, 2, 'pie', { stay: 0.8 });
  assert.ok(run(pw, 1.2).some(e => e.type === 'pie'));

  // Endless 3 hearts
  const ew = still(0);
  assert.equal(ew.hearts, 3);
  put(ew, 0, 'potato', { stay: 0.1 }); put(ew, 1, 'potato', { stay: 0.1 }); put(ew, 2, 'potato', { stay: 0.1 });
  assert.ok(run(ew, 0.5).some(e => e.type === 'out'));
  assert.equal(ew.hearts, 0);

  // Save repair & hammer unlock
  const s = BG.loadSave({ stars: [3, 'x', -1], hammer: 7 });
  assert.equal(s.hammer, 0);
  assert.equal(BG.hammerOpen(s, 1), true);
});

test('scripted players win every level (and slow 5yo wins Stage 1 reliably)', () => {
  const GOOD = { react: 0.42, travel: 0.24, cadence: 0.22, whiff: 0.05 };
  const SLOW = { react: 1.2, travel: 1.0, cadence: 0.6, whiff: 0.25 };
  function playBot(level, d, seed, P) {
    const w = BG.create({ level, d, seed }), r = BG.rng(seed * 31 + 7), seen = new Map();
    let busy = 0, target = null, hx = 640, hy = 470;
    while (w.phase !== 'done' && w.t < 60) {
      BG.step(w, DT); w.ev.length = 0;
      const now = w.t + w.pt;
      w.holes.forEach((h, i) => { if (h.c && !seen.has(h.c.id + ':' + i)) seen.set(h.c.id + ':' + i, now); });
      if (now >= busy) {
        let best = -1, bestT = 1e9;
        w.holes.forEach((h, i) => {
          if (!BG.bonkable(h.c) || now - seen.get(h.c.id + ':' + i) < P.react) return;
          const pri = seen.get(h.c.id + ':' + i) - (h.c.kind === 'crown' ? 2 : 0);
          if (pri < bestT) { bestT = pri; best = i; }
        });
        if (best >= 0) {
          const h = w.holes[best], travel = P.travel * Math.min(2, Math.hypot(h.x - hx, h.y - hy) / 230);
          target = { i: best, at: now + travel };
          busy = now + travel + P.cadence * (0.8 + r() * 0.4);
          hx = h.x; hy = h.y;
        }
      }
      if (target && now >= target.at) { BG.swing(w, r() < P.whiff ? (target.i + 1) % w.holes.length : target.i); target = null; }
    }
    return w;
  }
  for (let n = 1; n <= 12; n++) {
    const w = playBot(n, 0.35, 3, GOOD);
    assert.ok(w.stars >= 1, `good player wins L${n}: ${w.score} >= ${w.spec.goals[0]}`);
  }
  let slowWins = 0;
  for (let seed = 1; seed <= 40; seed++) if (playBot(1, 1, seed, SLOW).stars >= 1) slowWins++;
  assert.ok(slowWins >= 38, `slow 5yo wins L1: ${slowWins}/40`);
});

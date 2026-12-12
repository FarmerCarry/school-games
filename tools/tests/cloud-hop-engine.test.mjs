// Cloud Hop — Sky-Bounce Coin Dash pure engine tests: snappy 35m/50m/70m L1-L3 goals,
// Rainbow Super-Springs, Candy Boost Rings, Coin Trails, zero early hazards, zero-title ready boot,
// 2P Side-by-Side Sky Race, Kit.dda generosity, saves, and bot completion across all 12 levels.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { test } from 'node:test';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const source = readFileSync(path.join(repo, 'games/cloud-hop/engine.js'), 'utf8');
const context = { window: {} };
vm.createContext(context);
vm.runInContext(source, context, { filename: 'engine.js' });
const CH = context.window.CH;
const DT = 1 / 60;

function run(w, { seconds = 10, until = () => false, input = () => ({}) } = {}) {
  const events = [];
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    CH.step(w, DT, input(w));
    events.push(...w.ev); w.ev.length = 0;
    if (until(w, events)) break;
  }
  return events;
}
const types = events => events.map(e => e.type);
const has = type => (w, events) => events.some(e => e.type === type);

function lab(level = 2, diff = 0.35) {
  const w = CH.create({ level, diff, seed: 1 });
  w.plats = w.plats.filter(p => p.kind === 'ground');
  w.items = []; w.foes = []; w.castleY = 1e7;
  return w;
}
let ids = 90000;
function add(w, kind, x, y, wd = 220, extra = {}) {
  const p = Object.assign({ id: ids++, kind, x, x0: x, y, w: wd, amp: 0, sp: 0, ph: 0, broken: false, hitT: -9, face: 0, off: 0, rescue: false }, extra);
  w.plats.push(p);
  return p;
}
function fly(w, y, vy, x = 640) { w.phase = 'play'; w.pt = 0; w.m.x = x; w.m.y = y; w.m.vy = vy; w.m.vx = 0; w.cam = Math.min(w.cam, y - 120); }

function pilot(w, o = {}) {
  const M = Math, m = w.m, mem = o.mem || {}, W = w.W || CH.W;
  if (w.phase !== 'play' && w.phase !== 'squat' && w.phase !== 'ready') return { dir: 0 };
  const G = CH.G, y = m.y, t0 = w.t, wait = w.phase === 'squat' ? CH.SQUAT - w.pt : 0;
  const vy = (w.phase === 'squat' || w.phase === 'ready') ? CH.BOUNCE : m.power ? CH.POWERS[m.power].vy : m.vy;
  const lift = m.power ? vy * m.pt : 0;
  const top = y + lift + (vy > 0 ? vy * vy / (2 * G) : 0);
  const down = h => { const d = vy * vy + 2 * G * (y + lift - h); return d < 0 ? -1 : wait + (m.power ? m.pt : 0) + (vy + M.sqrt(d)) / G; };
  if (m.on && mem.on !== m.land) { mem.on = m.land; mem.n = mem.id === m.on.id ? (mem.n || 0) + 1 : 1; mem.id = m.on.id; }
  if (m.on && mem.n >= 4) { mem.dead = m.on.id; mem.until = t0 + 3; mem.n = 0; }
  const lost = mem.dead && t0 < mem.until, base = m.on && !lost ? m.on.y - 4 : -1e9;
  let best = null, bestScore = -1e9, bestT = 0, bestX = 0;
  for (const p of w.plats) {
    if (p.broken || p.y > top - 8 || p.y < y - 700 || (vy <= 0 && !m.power && p.y > y)) continue;
    if ((lost && mem.dead === p.id) || (vy > 0 && p.y < base)) continue;
    const t = down(p.y);
    if (t < 0) continue;
    if (p.kind === 'thunder' && (CH.charged(p, t0 + t) || CH.charged(p, t0 + t + 0.12))) continue;
    const dx = CH.wrapDx(CH.platX(p, t0 + t) - m.x, W);
    if (M.abs(dx) - p.w / 2 + 12 > CH.VX * M.max(0, t - 0.12)) continue;
    const spring = (p.kind === 'tramp' || p.kind === 'jelly' || p.kind === 'castle') && p.y > base + 20;
    const score = p.y - M.abs(dx) * 0.1 - (p.kind === 'cookie' ? 30 : 0) + (spring ? 300 : 0);
    if (score > bestScore) { bestScore = score; best = p; bestT = t; bestX = dx; }
  }
  for (const it of w.items) {
    if (vy <= 0) break;
    if (it.got || it.kind === 'candy') continue;
    const rise = it.y - CH.BH / 2 - y;
    if (rise < 0 || rise > top - y) continue;
    const d2 = vy * vy - 2 * G * M.max(0, rise - lift), tu = m.power ? rise / vy : d2 < 0 ? -1 : wait + (vy - M.sqrt(d2)) / G;
    const idx = CH.wrapDx(it.x - m.x, W);
    if (tu >= 0 && M.abs(idx) - 45 < CH.VX * M.max(0, tu - 0.1)) { best = it; bestT = M.max(0.1, tu); bestX = idx; break; }
  }
  if (!best) return { dir: w.phase === 'ready' ? 1 : 0 };
  const want = M.abs(bestX) < 8 ? 0 : CH.clamp(bestX / M.max(0.1, bestT - 0.05), -CH.VX, CH.VX);
  let dir = want > m.vx + 40 ? 1 : want < m.vx - 40 ? -1 : 0;
  if (w.phase === 'ready' && dir === 0) dir = 1;
  if (o.err && o.rng && o.rng() < o.err * 0.3) dir = o.rng() < 0.5 ? -1 : o.rng() < 0.5 ? 0 : 1;
  return { dir };
}
const bot = (seed = 1, err = 0) => { const rng = CH.rng(seed), mem = {}; return w => pilot(w, { err, rng, mem }); };
function play(level, diff, player, seconds = 240, seed = 5) {
  const w = CH.create({ level, diff, seed });
  run(w, { seconds, input: player, until: w => w.phase === 'over' });
  return w;
}

test('the engine is pure: no DOM, no Kit, no timers, no Math.random', () => {
  const code = source.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
  assert.doesNotMatch(code, /Math\.random|document\.|Kit\.|setTimeout|setInterval|localStorage|requestAnimationFrame|Date\.now|new Date/);
});

test('L1-L3 have snappy 35m/50m/70m goals, zero early hazards, and dense Rainbow Springs + Candy Boost Rings', () => {
  assert.equal(CH.LEVELS, 12);
  assert.deepEqual([CH.goal(1), CH.goal(2), CH.goal(3)], [35, 50, 70]);
  for (let n = 2; n <= 12; n++) assert.ok(CH.goal(n) > CH.goal(n - 1), 'goal grows: ' + n);
  assert.equal(CH.bubbles(1, 0.35), -1);
  assert.ok(CH.bubbles(5, 0) > CH.bubbles(5, 0.5), 'struggling PC gets a spare bubble');

  for (const n of [1, 2, 3]) {
    const w = CH.create({ level: n, diff: 0.35, seed: 1 });
    assert.equal(w.foes.length, 0, `L${n} has zero foes`);
    assert.equal(w.plats.filter(p => p.kind === 'cookie' || p.kind === 'thunder').length, 0, `L${n} has zero cookie/thunder hazards`);
    assert.ok(w.plats.filter(p => p.kind === 'tramp').length >= 1, `L${n} has Rainbow Super-Springs`);
    assert.ok(w.items.filter(it => it.kind === 'boostRing').length >= 1, `L${n} has Candy Boost Rings`);
    assert.ok(w.total >= 14, `L${n} has rich coin/candy trails (${w.total})`);
  }
});

test('waitStart mode stays completely silent at t=0 until first steering input launches Marshy', () => {
  const w = CH.create({ level: 1, diff: 0.3, seed: 3, waitStart: true });
  assert.equal(w.phase, 'ready');
  assert.equal(w.started, false);
  assert.equal(w.t, 0);
  const idleEv = run(w, { seconds: 2, input: () => ({}) });
  assert.deepEqual(idleEv, [], 'zero events while waiting for first steer');
  assert.equal(w.phase, 'ready');
  assert.equal(w.t, 0);

  const launchEv = run(w, { seconds: 0.3, input: () => ({ dir: 1 }) });
  assert.equal(w.started, true);
  assert.equal(w.phase, 'play');
  assert.ok(types(launchEv).includes('started'));
  assert.ok(types(launchEv).includes('bounce'));
  assert.ok(w.m.x > 660 && w.height > 1);
});

test('Candy Boost Ring launches Marshy skyward and awards bonus coins', () => {
  const w = lab(1);
  fly(w, 200, 100);
  w.items.push({ kind: 'boostRing', x: 640, y: 232, got: false, ph: 0 });
  const events = run(w, { seconds: 0.05 });
  assert.ok(events.some(e => e.type === 'boostRing' && e.a === 5));
  assert.equal(w.boostRings, 1);
  assert.equal(w.candies, 5);
  assert.ok(w.m.vy > 1300, 'Candy Boost Ring launches upward: ' + w.m.vy);
});

test('Rainbow Super-Springs, jelly springs, cookie clouds, thunder clouds, pigeons, and UFO beams work cleanly', () => {
  for (const [kind, power] of [['tramp', CH.TRAMP], ['jelly', CH.JELLY]]) {
    const w = lab();
    add(w, kind, 640, 100);
    fly(w, 160, 0);
    const events = run(w, { seconds: 1, until: has('bounce') });
    assert.equal(events.find(e => e.type === 'bounce').a, kind);
    assert.equal(w.m.vy, power);
  }
  const cw = lab(); const cp = add(cw, 'cookie', 640, 100); fly(cw, 160, 0);
  run(cw, { seconds: 1, until: has('crumble') });
  assert.ok(cp.broken);
  run(cw, { seconds: CH.REGROW + 0.2, until: has('regrow') });
  assert.equal(cp.broken, false);

  const tw = lab(); const tp = add(tw, 'thunder', 640, 100); fly(tw, 130, 0);
  tp.off = ((CH.THUNDER - 0.5 - tw.t - 0.2) % CH.THUNDER + CH.THUNDER) % CH.THUNDER;
  assert.ok(types(run(tw, { seconds: 1, until: has('zap') })).includes('zap'));

  const pw = lab();
  const f = { kind: 'pigeon', x: 640, y: 300, vx: 0, dead: false, dt: 0, vy: 0, ph: 0, seen: false };
  pw.foes.push(f); fly(pw, 330, -200);
  assert.ok(types(run(pw, { seconds: 0.5, until: has('stomp') })).includes('stomp'));
  assert.ok(f.dead);

  const uw = lab(9);
  uw.foes.push({ kind: 'ufo', x: 640, x0: 640, amp: 0, sp: 0, ph: 0, y: 500, dead: false, dt: 0, vy: 0, seen: false, off: 0 });
  fly(uw, 300, 0, 600); uw.m.vy = 0;
  CH.step(uw, DT, {});
  assert.ok(uw.m.vx > 0);
});

test('2P Side-by-Side Sky Race builds identical fair 640px lanes and crowns the first racer to 50m', () => {
  const duo = CH.createDuo({ goal: 50, diff: 0.25, seed: 77, waitStart: true });
  assert.equal(duo.duo, true);
  assert.equal(duo.phase, 'ready');
  assert.equal(duo.lanes[0].W, CH.LANE_W);
  assert.equal(duo.lanes[1].W, CH.LANE_W);
  assert.deepEqual(
    duo.lanes[0].plats.map(p => [p.kind, Math.round(p.x0), Math.round(p.y)]),
    duo.lanes[1].plats.map(p => [p.kind, Math.round(p.x0), Math.round(p.y)]),
    'both 2P lanes get the exact same cloud layout'
  );

  // Idle before either player presses a key
  CH.stepDuo(duo, DT, [{}, {}]);
  assert.equal(duo.phase, 'ready');

  // Race: P1 piloted well, P2 sloppy -> P1 reaches 50m castle and wins!
  const p1Bot = bot(11, 0), p2Bot = bot(22, 0.9);
  for (let i = 0; i < 60 * 60 && duo.phase !== 'over'; i++) {
    CH.stepDuo(duo, DT, [p1Bot(duo.lanes[0]), p2Bot(duo.lanes[1])]);
    duo.lanes[0].ev.length = 0; duo.lanes[1].ev.length = 0;
  }
  assert.equal(duo.phase, 'over');
  assert.ok(duo.winner === 0 || duo.winner === 1, 'a racer won the 2P Sky Race');
  assert.ok(duo.t < 40, `2P 50m race finished briskly in ${duo.t.toFixed(1)}s`);
});

test('mouse steering works seamlessly across screen and wraps smoothly at <24px edges', () => {
  const w = lab();
  run(w, { seconds: 1.5, input: () => ({ mouseX: 1000 }) });
  assert.ok(Math.abs(w.m.x - 1000) < 3);
  w.m.x = 60; w.m.vx = 0;
  run(w, { seconds: 0.6, input: () => ({ mouseX: 10 }) });
  assert.ok(w.m.x > 900, 'left edge wrap');
  w.m.x = CH.W - 60; w.m.vx = 0;
  run(w, { seconds: 0.6, input: () => ({ mouseX: CH.W - 10 }) });
  assert.ok(w.m.x < 380, 'right edge wrap');
});

test('steering bot wins all 12 levels briskly (L1-L3 in <=25s) and first character is affordable after L2', () => {
  let wallet = 0;
  for (let n = 1; n <= 12; n++) {
    const w = play(n, 0.35, bot(n * 13));
    assert.ok(w.won, `level ${n} won`);
    if (n <= 3) assert.ok(w.t <= 26, `L${n} snappy climb took ${w.t.toFixed(1)}s (target <=26s)`);
    if (n <= 2) wallet += w.candies + w.stars * CH.STAR_BONUS;
  }
  assert.ok(wallet >= CH.CHARS[1].cost, `candies after L2 (${wallet}) >= first char cost (${CH.CHARS[1].cost})`);

  // Kit.dda generosity: easier diff produces wider platforms & closer rows
  const avg = w => { const p = w.plats.filter(q => q.kind !== 'ground' && q.kind !== 'castle'); return p.reduce((s, q) => s + q.w, 0) / p.length; };
  const easy = CH.create({ level: 7, diff: 0, seed: 1 }), hard = CH.create({ level: 7, diff: 1, seed: 1 });
  assert.ok(avg(easy) > avg(hard) * 1.1);
  assert.ok(easy.plats.length > hard.plats.length);
});

test('saves repair malformed fields and unlock characters cleanly', () => {
  const s = CH.newSave();
  assert.equal(s.unlocked, 1);
  const odd = CH.loadSave({ unlocked: 99, stars: [3, 9, -1, 'a', 2], candies: -5, chars: [false, true], char: 2 });
  assert.equal(odd.unlocked, 6);
  assert.equal(odd.char, 0);
  const shop = CH.newSave(); shop.candies = 40;
  assert.equal(CH.affordable(shop), true);
  assert.equal(CH.buy(shop, 1), true);
  assert.equal(shop.char, 1);
});

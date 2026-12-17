/*
 * Level checker for المراحل الماكرة (a developer tool, not loaded by the game).
 *   node games/troll-level/verify.js               -> replay every level's recorded solution
 *   node games/troll-level/verify.js 1-4 map       -> print a level's map
 *   node games/troll-level/verify.js 1-4 trace "R60 RJ20"   -> where a custom input ends
 *   node games/troll-level/verify.js 1-4 solve     -> search for a solution that takes the star coin
 * Every recorded solution must reach the door with the star coin, at the hardest and the
 * easiest difficulty, and just holding right (with or without jumping) must not win: every
 * level really has a trick.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const dir = __dirname;
const ctx = { console, Math, Object, JSON };
ctx.globalThis = ctx;
vm.createContext(ctx);
// The game's own rule scripts in page order (not the drawing or the screens).
const scripts = [...fs.readFileSync(path.join(dir, 'index.html'), 'utf8').matchAll(/<script src="([^"]+)"/g)]
  .map(m => m[1]).filter(f => !f.includes('/') && !['art.js', 'game.js'].includes(f)).concat('solutions.js');
// (solutions.js is for this tool and the tests only: the page does not load it)
scripts.forEach(f => vm.runInContext(fs.readFileSync(path.join(dir, f), 'utf8'), ctx, { filename: f }));
const SL = ctx.SL, LV = SL.LEVELS, SOL = SL.SOLUTIONS || {};
const byId = id => LV.find(l => l.id === id) || LV[+id - 1];

/* ------------------------------------------------------------ a beam search for solutions */
// Distances (in tiles) to a target tile through everything that is not ground.
function field(lv, tx, ty) {
  const p = SL.parse(lv), d = new Array(SL.COLS * SL.ROWS).fill(1e9), q = [];
  const open = (x, y) => x >= 0 && y >= 0 && x < SL.COLS && y < SL.ROWS && p.tiles[y * SL.COLS + x] !== 1;
  if (!open(tx, ty)) return d;
  d[ty * SL.COLS + tx] = 0; q.push([tx, ty]);
  while (q.length) {
    const [x, y] = q.shift(), v = d[y * SL.COLS + x];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (open(nx, ny) && d[ny * SL.COLS + nx] > v + 1) { d[ny * SL.COLS + nx] = v + 1; q.push([nx, ny]); }
    }
  }
  return d;
}
function solve(lv, opts = {}) {
  const ACTS = [{ r: 1 }, { r: 1, j: 1 }, {}, { l: 1 }, { l: 1, j: 1 }, { j: 1 }].map(a => ({ l: !!a.l, r: !!a.r, j: !!a.j }));
  const NAMES = ['R', 'RJ', 'N', 'L', 'LJ', 'J'], CH = opts.chunk || 6, BEAM = opts.beam || 600, DEPTH = opts.depth || 450;
  const fields = new Map();
  // waypoints first (a level's `via`, for paths the greedy search cannot see), then the coin
  const via = lv.via || [];
  const target = st => {
    if ((st._via || 0) < via.length) return via[st._via || 0];
    if (!st.coin && st.coinAt) return [Math.floor(st.coinAt.x / SL.T), Math.floor(st.coinAt.y / SL.T)];
    return [Math.floor((st.door.x + 20) / SL.T), Math.floor((st.door.y + 60) / SL.T)];
  };
  const score = st => {
    const [tx, ty] = target(st), key = tx + ',' + ty;
    if (!fields.has(key)) fields.set(key, field(lv, tx, ty));
    const f = fields.get(key), cx = Math.floor((st.x + SL.PW / 2) / SL.T), cy = Math.floor((st.y + SL.PH / 2) / SL.T);
    const d = cx >= 0 && cy >= 0 && cx < SL.COLS && cy < SL.ROWS ? f[cy * SL.COLS + cx] : 1e9;
    return (st._via || 0) * 3000 + (st.coin ? 0 : -5000) - Math.min(d, 999) * 10 - Math.abs(st.x + SL.PW / 2 - (tx + 0.5) * SL.T) / SL.T * 0.5 + st.fired.filter(Boolean).length * 60;
  };
  const keyOf = st => [st._via || 0, Math.round(st.x / 5), Math.round(st.y / 5), Math.round(st.vx / 50), Math.round(st.vy / 100), st.ground ? 1 : 0, st.grav,
    st.coin ? 1 : 0, st.fired.map(b => b ? 1 : 0).join(''), st.pending.length, Math.round(st.door.x / 10), Math.round(st.door.y / 10),
    st.groups.map(g => g.gone ? 'x' : g.hidden ? 'h' : Math.round(g.ox / 8) + ':' + Math.round(g.oy / 8)).join('|'), st.flagsOn.join('')].join(',');
  let beam = [{ st: SL.create(lv, opts.dial == null ? 1 : opts.dial), path: [] }];
  for (let depth = 0; depth < DEPTH; depth++) {
    const next = new Map();
    for (const node of beam) {
      for (let a = 0; a < ACTS.length; a++) {
        const st = SL.clone(node.st);
        let dead = false, won = false;
        for (let f = 0; f < CH && !dead && !won; f++) {
          SL.step(st, ACTS[a]);
          for (const e of st.ev) { if (e.type === 'die') dead = true; if (e.type === 'win') won = true; }
          st.ev.length = 0;
        }
        if (dead) continue;
        const v = st._via || 0;
        if (v < via.length && Math.abs((st.x + SL.PW / 2) / SL.T - via[v][0] - 0.5) < 1.2 && Math.abs((st.y + SL.PH / 2) / SL.T - via[v][1] - 0.5) < 1.2) st._via = v + 1;
        const path = node.path.concat(a);
        if (won && (st.coin || opts.noCoin)) return compress(path, NAMES, CH);
        if (won) continue;
        const k = keyOf(st);
        const sc = score(st);
        const old = next.get(k);
        if (!old || old.sc < sc) next.set(k, { st, path, sc });
      }
    }
    // keep the beam varied: at most a few states per tile (and tricks fired), so it does not
    // all crowd onto one doomed spot near the target
    const per = new Map();
    beam = [];
    for (const n of [...next.values()].sort((a, b) => b.sc - a.sc)) {
      const cell = Math.floor((n.st.x + 12) / 40) + ',' + Math.floor((n.st.y + 16) / 40) + ',' + n.st.fired.join('') + n.st.coin;
      const c = per.get(cell) || 0;
      if (c >= 8) continue;
      per.set(cell, c + 1);
      beam.push(n);
      if (beam.length >= BEAM) break;
    }
    if (!beam.length) return null;
    if (opts.log && depth % 20 === 0) console.log('depth', depth, 'best', beam[0].sc.toFixed(1), 'at', ((beam[0].st.x + 12) / 40).toFixed(1), ((beam[0].st.y + 16) / 40).toFixed(1));
  }
  return null;
}
function compress(path, names, ch) {
  const out = [];
  for (const a of path) {
    const n = names[a], last = out[out.length - 1];
    // two jump chunks in a row are one long jump (held), so they merge into one token
    if (last && last.n === n) last.c += ch; else out.push({ n, c: ch });
  }
  return out.map(t => t.n + t.c).join(' ');
}

/* ------------------------------------------------------------ the commands */
const args = process.argv.slice(2);
if (args[1] === 'map') {
  const m = byId(args[0]).map;
  console.log('    ' + Array.from({ length: 32 }, (_, i) => (i % 10)).join(''));
  m.forEach((r, i) => console.log(String(i).padStart(2) + '  ' + r));
  process.exit(0);
}
if (args[1] === 'trace') {
  console.log(JSON.stringify(SL.simulate(byId(args[0]), args[2], { dial: args[3] == null ? 1 : +args[3] })));
  process.exit(0);
}
if (args[1] === 'events') {
  // what happens along a solution (or a custom input): tricks, flags, coin, deaths, the door
  const lv = byId(args[0]), st = SL.create(lv, 1), frames = SL.parseInput(args[2] || SOL[lv.id]);
  for (let f = 0; f < frames.length + 30 && !st.won; f++) {
    SL.step(st, frames[f] || {});
    for (const e of st.ev) if (!['jump', 'land', 'bump', 'moved'].includes(e.type)) console.log(st.t.toFixed(2), e.type, JSON.stringify(e), 'at', ((st.x + 12) / 40).toFixed(1), ((st.y + 16) / 40).toFixed(1));
    st.ev.length = 0;
  }
  process.exit(0);
}
if (args[1] === 'solve') {
  const lv = byId(args[0]), t0 = Date.now();
  const sol = solve(lv, { beam: +(args[2] || 600), log: true, noCoin: args[3] === 'nocoin' });
  console.log(sol ? 'SOLUTION ' + lv.id + ': ' + sol : 'NO SOLUTION', ((Date.now() - t0) / 1000).toFixed(1) + 's');
  if (sol) for (const dial of [0, 1]) console.log('  dial', dial, JSON.stringify(SL.simulate(lv, sol, { dial })));
  process.exit(sol ? 0 : 1);
}
let bad = 0;
const only = args[0] === 'only' ? args[1] : null;
LV.forEach(lv => {
  if (only && !lv.id.startsWith(only)) return;
  const sol = SOL[lv.id], problems = [];
  if (!sol) problems.push('no solution');
  else for (const dial of [0, 1]) {
    const r = SL.simulate(lv, sol, { dial });
    if (r.result !== 'win') problems.push(`dial ${dial}: ${r.result} ${r.cause || ''} @${(r.x || 0).toFixed(1)},${(r.y || 0).toFixed(1)}`);
    else if (!r.coin) problems.push(`dial ${dial}: won without the star coin`);
  }
  for (const naive of ['R900', 'RJ900']) {
    const r = SL.simulate(lv, naive, { extra: 0 });
    if (r.result === 'win') problems.push('holding ' + naive.slice(0, -3) + ' wins');
  }
  const r = sol ? SL.simulate(lv, sol) : {};
  if (problems.length) bad += problems.length;
  console.log(`${lv.id.padEnd(5)} ${lv.name.padEnd(18)} ${problems.length ? 'PROBLEM: ' + problems.join('; ') : 'win ' + r.seconds + 's'}`);
});
console.log(bad ? `\n${bad} PROBLEM(S)` : '\nALL LEVELS BEATABLE');
process.exit(bad ? 1 : 0);

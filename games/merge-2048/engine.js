/* Candy Merge Blitz (دمج 2048) — pure deterministic board & stage simulation engine.
 * Zero DOM, zero Canvas, zero Kit calls — runs identically in browser & Node tests! */
(function (root) {
  'use strict';

  var N = 4;
  var STAGES = [64, 128, 256, 512, 1024, 2048];
  var MAX_HAMMERS = 3;
  var MAX_UNDOS = 3;
  var DR = [-1, 0, 1, 0]; // 0: up, 1: right, 2: down, 3: left
  var DC = [0, 1, 0, -1];

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

  function goalForStage(stage) {
    var s = Math.max(1, stage | 0);
    if (s <= STAGES.length) return STAGES[s - 1];
    return 2048 * Math.pow(2, s - STAGES.length);
  }

  function stageForGoal(goal) {
    for (var i = 0; i < STAGES.length; i++) if (STAGES[i] >= goal) return i + 1;
    var extra = Math.max(1, Math.round(Math.log(Math.max(2048, goal) / 2048) / Math.LN2));
    return STAGES.length + extra;
  }

  // Kit.dda level (0..1) tunes starter tile generosity & Candy Hammer charge speed!
  function ddaParams(ddaLevel) {
    var d = clamp(typeof ddaLevel === 'number' && isFinite(ddaLevel) ? ddaLevel : 0.35, 0, 1);
    return {
      ddaLevel: d,
      hammerCost: d < 0.32 ? 4 : d > 0.72 ? 6 : 5, // 5 merges default; 4 easy -> 6 expert
      starterPair: d < 0.28 ? [4, 4] : d < 0.65 ? [4, 2] : [2, 2],
      bonus4Chance: 0.28 - d * 0.18,
      streak4At: 2,
      streak8At: 4
    };
  }

  function validGrid(vals, size) {
    size = size || N;
    if (!Array.isArray(vals) || vals.length !== size * size) return false;
    for (var i = 0; i < vals.length; i++) {
      var x = vals[i];
      if (x !== 0 && !(x >= 2 && x <= 1048576 && (x & (x - 1)) === 0)) return false;
    }
    return true;
  }

  function maxTile(grid) {
    var m = 0;
    for (var i = 0; i < grid.length; i++) if (grid[i] > m) m = grid[i];
    return m;
  }

  function countTiles(grid) {
    var c = 0;
    for (var i = 0; i < grid.length; i++) if (grid[i] > 0) c++;
    return c;
  }

  function empties(grid) {
    var out = [];
    for (var i = 0; i < grid.length; i++) if (!grid[i]) out.push(i);
    return out;
  }

  function canMove(grid, size) {
    size = size || N;
    for (var r = 0; r < size; r++) {
      for (var c = 0; c < size; c++) {
        var v = grid[r * size + c];
        if (!v) return true;
        if (c + 1 < size && grid[r * size + c + 1] === v) return true;
        if (r + 1 < size && grid[(r + 1) * size + c] === v) return true;
      }
    }
    return false;
  }

  function spawnValue(state, mergesCount, rng) {
    var p = state.params;
    if (state.streak >= p.streak8At) return 8;
    if (state.streak >= p.streak4At || mergesCount >= 2) return 4;
    return rng() < p.bonus4Chance ? 4 : 2;
  }

  function spawnTile(state, val, rng) {
    rng = rng || Math.random;
    var empty = empties(state.grid);
    if (!empty.length) return null;
    var idx = empty[Math.floor(rng() * empty.length)];
    var v = val || 2;
    state.grid[idx] = v;
    return { idx: idx, r: (idx / state.N) | 0, c: idx % state.N, v: v };
  }

  function createState(opts) {
    opts = opts || {};
    var rng = opts.rng || Math.random;
    var size = clamp((opts.N | 0) || N, 3, 6);
    var stage = Math.max(1, (opts.stage | 0) || 1);
    var params = ddaParams(opts.ddaLevel);
    var grid = new Array(size * size);
    for (var i = 0; i < grid.length; i++) grid[i] = 0;

    var state = {
      N: size,
      grid: grid,
      stage: stage,
      goal: goalForStage(stage),
      stageCleared: false,
      score: 0,
      moves: 0,
      mergesTotal: 0,
      streak: 0,
      bestStreak: 0,
      hammerCost: params.hammerCost,
      hammerProg: 0,
      hammers: 0,
      undos: MAX_UNDOS,
      hist: [],
      params: params
    };

    if (validGrid(opts.grid, size)) {
      for (var j = 0; j < grid.length; j++) state.grid[j] = opts.grid[j];
    } else {
      // Spawn 2 generous starter tiles (guaranteed 2 distinct cells)
      spawnTile(state, params.starterPair[0], rng);
      spawnTile(state, params.starterPair[1], rng);
    }
    return state;
  }

  function snapshot(state) {
    return {
      grid: state.grid.slice(),
      score: state.score,
      streak: state.streak,
      hammerProg: state.hammerProg,
      hammers: state.hammers,
      stage: state.stage,
      stageCleared: state.stageCleared
    };
  }

  function pushHist(state, snap) {
    state.hist.push(snap);
    if (state.hist.length > MAX_UNDOS) state.hist.shift();
  }

  function order(size, d) {
    var out = [];
    for (var i = 0; i < size; i++) out.push(d === 1 ? size - 1 - i : i);
    return out;
  }

  function slide(state, dir, rng) {
    rng = rng || Math.random;
    var size = state.N;
    var dr = DR[dir], dc = DC[dir];
    if (dr == null || dc == null) return { moved: false, gained: 0, merges: [], moves: [], spawn: null, hammerEarned: 0, stageWon: null, combo: 0, over: !canMove(state.grid, size) };

    var before = snapshot(state);
    var work = [];
    for (var i = 0; i < size * size; i++) {
      var v = state.grid[i];
      work.push(v ? { v: v, r: (i / size) | 0, c: i % size, fr: (i / size) | 0, fc: i % size } : null);
    }

    var merged = new Array(size * size);
    var merges = [];
    var moves = [];
    var moved = false;
    var gained = 0;
    var rs = order(size, dr), cs = order(size, dc);

    for (var a = 0; a < size; a++) {
      for (var b = 0; b < size; b++) {
        var r = rs[a], c = cs[b];
        var tile = work[r * size + c];
        if (!tile) continue;
        var nr = r, nc = c, didMerge = false;
        for (;;) {
          var tr = nr + dr, tc = nc + dc;
          if (tr < 0 || tr >= size || tc < 0 || tc >= size) break;
          var other = work[tr * size + tc];
          if (!other) { nr = tr; nc = tc; continue; }
          if (other.v === tile.v && !merged[tr * size + tc]) {
            work[r * size + c] = null;
            var nv = tile.v * 2;
            var nt = { v: nv, r: tr, c: tc, fr: tr, fc: tc };
            work[tr * size + tc] = nt;
            merged[tr * size + tc] = true;
            gained += nv;
            merges.push({ r: tr, c: tc, v: nv, fromA: [r, c], fromB: [other.fr, other.fc], baseV: tile.v });
            moved = true;
            didMerge = true;
          }
          break;
        }
        if (didMerge) continue;
        if (nr !== r || nc !== c) {
          work[r * size + c] = null;
          work[nr * size + nc] = tile;
          tile.r = nr; tile.c = nc;
          moves.push({ fr: r, fc: c, r: nr, c: nc, v: tile.v });
          moved = true;
        }
      }
    }

    if (!moved) {
      return { moved: false, gained: 0, merges: [], moves: [], spawn: null, hammerEarned: 0, stageWon: null, combo: state.streak, over: !canMove(state.grid, size) };
    }

    // Commit new board & push undo snapshot
    pushHist(state, before);
    for (var k = 0; k < size * size; k++) state.grid[k] = work[k] ? work[k].v : 0;
    state.moves++;
    state.score += gained;

    var hammerEarned = 0;
    if (merges.length > 0) {
      state.streak++;
      if (state.streak > state.bestStreak) state.bestStreak = state.streak;
      state.mergesTotal += merges.length;
      state.hammerProg += merges.length;
      while (state.hammerProg >= state.hammerCost) {
        state.hammerProg -= state.hammerCost;
        if (state.hammers < MAX_HAMMERS) {
          state.hammers++;
          hammerEarned++;
        } else {
          state.hammerProg = 0;
          break;
        }
      }
    } else {
      state.streak = 0;
    }

    // Spawn new candy tile (boosted to 4 or 8 during joyful merge streaks!)
    var sv = spawnValue(state, merges.length, rng);
    var spawn = spawnTile(state, sv, rng);

    // Check fast Stage Blitz goal (Stage 1 = 64, Stage 2 = 128, ..., Stage 6 = 2048!)
    var mx = maxTile(state.grid);
    var stageWon = null;
    if (mx >= state.goal && !state.stageCleared) {
      state.stageCleared = true;
      stageWon = state.goal;
    }

    var over = !canMove(state.grid, size);
    return {
      moved: true,
      gained: gained,
      merges: merges,
      moves: moves,
      spawn: spawn,
      hammerEarned: hammerEarned,
      stageWon: stageWon,
      combo: state.streak,
      over: over
    };
  }

  function advanceStage(state) {
    var mx = maxTile(state.grid);
    var next = state.stage + 1;
    while (goalForStage(next) <= mx) next++;
    state.stage = next;
    state.goal = goalForStage(next);
    state.stageCleared = false;
    // Reward advancing with +1 bonus Candy Hammer (up to max 3)!
    if (state.hammers < MAX_HAMMERS) state.hammers++;
    return state.goal;
  }

  // Smart auto-target for 1-click Candy Hammer: smashes the lowest stubborn clutter tile (preferring isolated tiles!).
  function pickHammerTarget(grid, size) {
    size = size || N;
    var bestIdx = -1;
    var bestRank = Infinity;
    for (var i = 0; i < grid.length; i++) {
      var v = grid[i];
      if (!v) continue;
      var r = (i / size) | 0, c = i % size;
      var sameNeighbor = false;
      if (r > 0 && grid[(r - 1) * size + c] === v) sameNeighbor = true;
      if (r + 1 < size && grid[(r + 1) * size + c] === v) sameNeighbor = true;
      if (c > 0 && grid[r * size + c - 1] === v) sameNeighbor = true;
      if (c + 1 < size && grid[r * size + c + 1] === v) sameNeighbor = true;
      // Strongly prefer smashing lowest isolated tile (clutter!) over a tile ready to merge
      var rank = v * (sameNeighbor ? 4 : 1);
      if (rank < bestRank) {
        bestRank = rank;
        bestIdx = i;
      }
    }
    return bestIdx;
  }

  function useHammer(state, targetIdx) {
    if (state.hammers <= 0) return { ok: false, reason: 'empty' };
    if (countTiles(state.grid) < 2) return { ok: false, reason: 'few' };
    var idx = (typeof targetIdx === 'number' && targetIdx >= 0 && targetIdx < state.grid.length && state.grid[targetIdx] > 0)
      ? targetIdx
      : pickHammerTarget(state.grid, state.N);
    if (idx < 0 || !state.grid[idx]) return { ok: false, reason: 'none' };

    pushHist(state, snapshot(state));
    var val = state.grid[idx];
    state.grid[idx] = 0;
    state.hammers--;
    state.moves++;
    return { ok: true, idx: idx, r: (idx / state.N) | 0, c: idx % state.N, v: val };
  }

  function undo(state) {
    if (state.undos <= 0 || !state.hist.length) return false;
    var h = state.hist.pop();
    state.undos--;
    state.grid = h.grid.slice();
    state.score = h.score;
    state.streak = h.streak;
    state.hammerProg = h.hammerProg;
    state.hammers = h.hammers;
    state.stage = h.stage;
    state.goal = goalForStage(h.stage);
    state.stageCleared = h.stageCleared;
    return true;
  }

  function serialize(state) {
    return {
      v: state.grid.slice(),
      N: state.N,
      s: state.score,
      st: state.stage,
      sc: state.stageCleared ? 1 : 0,
      u: state.undos,
      hm: state.hammers,
      hp: state.hammerProg,
      sr: state.streak,
      m: state.moves,
      mt: state.mergesTotal,
      h: state.hist.slice(-MAX_UNDOS).map(function (snap) {
        return { v: snap.grid.slice(), s: snap.score, st: snap.stage, sc: snap.stageCleared ? 1 : 0, hm: snap.hammers, hp: snap.hammerProg, sr: snap.streak };
      })
    };
  }

  function restore(raw, ddaLevel) {
    if (!raw || typeof raw !== 'object') return null;
    var size = clamp((raw.N | 0) || N, 3, 6);
    if (!validGrid(raw.v, size)) return null;
    var stage = Math.max(1, (raw.st | 0) || 1);
    var st = createState({ N: size, stage: stage, ddaLevel: ddaLevel, grid: raw.v });
    st.score = Math.max(0, Number(raw.s) || 0);
    st.undos = clamp(typeof raw.u === 'number' ? raw.u | 0 : MAX_UNDOS, 0, MAX_UNDOS);
    st.hammers = clamp(typeof raw.hm === 'number' ? raw.hm | 0 : 0, 0, MAX_HAMMERS);
    st.hammerProg = clamp(typeof raw.hp === 'number' ? raw.hp | 0 : 0, 0, st.hammerCost - 1);
    st.streak = Math.max(0, (raw.sr | 0) || 0);
    st.moves = Math.max(0, (raw.m | 0) || 0);
    st.mergesTotal = Math.max(0, (raw.mt | 0) || 0);
    // Support legacy saved boards (raw.w / raw.k) gracefully!
    var mx = maxTile(st.grid);
    if (typeof raw.sc === 'number') {
      st.stageCleared = !!raw.sc;
    } else if (raw.k) {
      while (goalForStage(st.stage) <= mx) st.stage++;
      st.goal = goalForStage(st.stage);
      st.stageCleared = false;
    } else {
      st.stageCleared = !!raw.w || mx >= st.goal;
    }
    if (Array.isArray(raw.h)) {
      st.hist = [];
      for (var i = 0; i < raw.h.length; i++) {
        var rh = raw.h[i];
        if (rh && validGrid(rh.v, size)) {
          st.hist.push({
            grid: rh.v.slice(),
            score: Math.max(0, Number(rh.s) || 0),
            stage: Math.max(1, (rh.st | 0) || st.stage),
            stageCleared: !!rh.sc,
            hammers: clamp(typeof rh.hm === 'number' ? rh.hm | 0 : st.hammers, 0, MAX_HAMMERS),
            hammerProg: clamp(typeof rh.hp === 'number' ? rh.hp | 0 : 0, 0, st.hammerCost - 1),
            streak: Math.max(0, (rh.sr | 0) || 0)
          });
        }
      }
      if (st.hist.length > MAX_UNDOS) st.hist = st.hist.slice(-MAX_UNDOS);
    }
    return st;
  }

  root.M2048Engine = {
    N: N,
    STAGES: STAGES,
    MAX_HAMMERS: MAX_HAMMERS,
    MAX_UNDOS: MAX_UNDOS,
    DR: DR,
    DC: DC,
    goalForStage: goalForStage,
    stageForGoal: stageForGoal,
    ddaParams: ddaParams,
    validGrid: validGrid,
    maxTile: maxTile,
    countTiles: countTiles,
    canMove: canMove,
    createState: createState,
    slide: slide,
    advanceStage: advanceStage,
    pickHammerTarget: pickHammerTarget,
    useHammer: useHammer,
    undo: undo,
    serialize: serialize,
    restore: restore
  };
})(typeof window !== 'undefined' ? window : globalThis);

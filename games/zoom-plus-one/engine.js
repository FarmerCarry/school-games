/* زوووم +1 — the rules, with no drawing, no page and only its own seeded random numbers.
 *
 * A runner on a road of giant keycaps. Every new keycap row it steps on adds the step gain
 * to its speed number (+1 at first), and the number sets how fast it runs. Gates across the
 * road offer a pick of five bonuses, golden keys add ten steps, a rainbow key doubles every
 * step for a while, and rubber ducks and jelly cubes knock a little speed off.
 * Each stage ends at a space-bar ramp over a jelly sea. Letting go of the run key on the
 * green tip of the ramp is a perfect jump (+25%). The jump flies as far as the speed reaches
 * of the stage's need: every ring passed in the sea pays trophies, and the full need lands
 * on the next island. A short jump bloops into the jelly and the stage starts again, speed
 * kept. Trophies buy bouncier shoes (more speed per step), a trophy multiplier and runners;
 * from stage 11 a rebirth starts over at stage 1 with a bigger step multiplier for good.
 *
 * One keycap is 1 wide (a lane) and 1 deep (a row). z is the runner's row in the stage:
 * the start pad is rows -PAD..0, keys are rows 0..rows-1, then the ramp, the sea, the island.
 */
(function (root) {
  'use strict';
  var ZP = {}, M = Math;
  ZP.LANES = 5;
  ZP.PAD = 6;
  ZP.SPAWN = -3;
  ZP.RAMP = 4;         // rows of space-bar ramp
  ZP.TIP = 0.55;       // the green tip: the ramp's last 45%
  ZP.PERFECT = 1.25;   // jump bonus for letting go on the tip
  ZP.FLY = 1.5;
  ZP.SPLASH = 1.2;
  ZP.LAND = 1.1;
  ZP.BONK = 0.5;
  ZP.TURBO = 6;
  ZP.MAX_STAGE = 99;
  ZP.REBIRTH_AT = 11;
  ZP.RINGS = [0.25, 0.5, 0.75];
  ZP.GATE_ADDS = [3, 5, 8, 12]; // gate bonuses, in steps
  ZP.GOLD = 5;                  // a golden key, in steps

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  // two significant digits from 100 up: 25, 44, 77, 130, 240, 410 …
  function nice(n) {
    if (n < 100) return M.round(n);
    var p = M.pow(10, M.floor(M.log(n) / M.LN10) - 1);
    return M.round(n / p) * p;
  }
  ZP.nice = nice;
  ZP.rows = function (n) { return 40 + 5 * M.min(n, 12) + 2 * M.max(0, M.min(n, 40) - 12); };
  ZP.need = function (n) { return n <= 10 ? nice(40 * M.pow(2.5, n - 1)) : nice(40 * M.pow(2.5, 9) * M.pow(2.2, n - 10)); };
  ZP.reward = function (n) { return M.round(3 + 1.5 * n + 0.4 * n * n); };
  ZP.gap = function (n) { return 10 + M.min(10, n); };
  // run speed in rows per second for a speed number: quick at once, then slower growth
  ZP.vmax = function (speed) { return M.min(32, 5.5 + 2.3 * M.log(1 + M.max(0, speed) / 10) / M.LN2); };
  // trophies a jump reaching `frac` of the need pays (rings at a quarter, half, three quarters)
  ZP.jumpPay = function (n, frac) {
    if (frac >= 1) return ZP.reward(n);
    var rings = 0;
    for (var i = 0; i < ZP.RINGS.length; i++) if (frac >= ZP.RINGS[i]) rings++;
    return rings ? M.max(1, M.round(ZP.reward(n) * [0, 0.1, 0.22, 0.38][rings])) : 0;
  };

  ZP.shoesGain = function (L) { return L <= 2 ? L + 1 : M.round(3 * M.pow(1.48, L - 2)); };
  ZP.shoesCost = function (L) { return L === 0 ? 6 : L === 1 ? 12 : nice(12 * M.pow(1.65, L - 1)); };
  ZP.SHOES_MAX = 30;
  ZP.WINX = [1, 2, 3, 5, 8, 12, 20];
  ZP.winxCost = function (L) { return L + 1 < ZP.WINX.length ? nice(25 * M.pow(4, L)) : 0; };
  ZP.stepMult = function (save) { return 1 + save.rebirths; };
  ZP.stepGain = function (save) { return ZP.shoesGain(save.shoes) * ZP.stepMult(save); };
  ZP.winMult = function (save) { return ZP.WINX[save.winx]; };
  ZP.canRebirth = function (save) { return save.stage >= ZP.REBIRTH_AT; };

  // the runners (same ids and order as before, so owned ones stay owned)
  ZP.SKINS = [
    { id: 'toast', name: 'خبزوز', cost: 0 },
    { id: 'potato', name: 'بطاطوس', cost: 10 },
    { id: 'duck', name: 'بطّوط', cost: 30 },
    { id: 'pickle', name: 'مخلّلو', cost: 80 },
    { id: 'orange', name: 'برتقول', cost: 200 },
    { id: 'cupcake', name: 'كبكوك', cost: 450 },
    { id: 'banana', name: 'موزوز', cost: 900 },
    { id: 'jelly', name: 'جيلوو', cost: 1800 },
    { id: 'toaster', name: 'المحمصة الذهبية', cost: 4000 }
  ];
  ZP.THEMES = 6;
  ZP.theme = function (n) { return M.floor((n - 1) / 2) % ZP.THEMES; };

  /* ------------------------------------------------------------ saves */
  ZP.newSave = function () {
    return { v: 2, speed: 0, stage: 1, best: 1, wins: 0, totalWins: 0, shoes: 0, winx: 0, rebirths: 0,
      skins: [true, false, false, false, false, false, false, false, false], skin: 0, steps: 0, coach: false,
      far: 0, perfects: 0, jumps: 0 };
  };
  function int(v, lo, hi, d) { return typeof v === 'number' && v === v && v >= lo && v <= hi ? M.floor(v) : d; }
  function num(v, d) { return typeof v === 'number' && v === v && v >= 0 && v < 1e300 ? v : d; }
  // anything odd in a stored save (also one from the old game) falls back to the fresh value
  ZP.loadSave = function (raw) {
    var s = ZP.newSave();
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return s;
    s.speed = num(raw.speed, 0);
    s.stage = int(raw.stage, 1, ZP.MAX_STAGE, 1);
    s.best = M.max(s.stage, int(raw.best, 1, ZP.MAX_STAGE, 1));
    s.wins = num(raw.wins, 0);
    s.totalWins = M.max(s.wins, num(raw.totalWins, 0));
    s.shoes = int(raw.shoes, 0, ZP.SHOES_MAX, 0);
    s.winx = int(raw.winx, 0, ZP.WINX.length - 1, 0);
    s.rebirths = int(raw.rebirths, 0, 999, 0);
    if (Array.isArray(raw.skins)) for (var i = 1; i < s.skins.length; i++) s.skins[i] = raw.skins[i] === true;
    s.skin = int(raw.skin, 0, ZP.SKINS.length - 1, 0);
    if (!s.skins[s.skin]) s.skin = 0;
    s.steps = num(raw.steps, 0);
    s.coach = raw.coach === true;
    s.far = typeof raw.far === 'number' && raw.far >= 0 && raw.far < 1 ? raw.far : 0;
    s.perfects = int(raw.perfects, 0, 1e9, 0);
    s.jumps = int(raw.jumps, 0, 1e9, 0);
    return s;
  };

  /* ------------------------------------------------------------ shop */
  ZP.price = function (save, item) {
    if (item === 'shoes') return save.shoes < ZP.SHOES_MAX ? ZP.shoesCost(save.shoes) : 0;
    if (item === 'winx') return ZP.winxCost(save.winx);
    var m = /^skin:(\d+)$/.exec(item);
    if (m && ZP.SKINS[+m[1]]) return save.skins[+m[1]] ? 0 : ZP.SKINS[+m[1]].cost;
    return 0;
  };
  // buys (or, for an owned runner, wears) an item; true when it worked
  ZP.buy = function (save, item) {
    var m = /^skin:(\d+)$/.exec(item);
    if (m) {
      var i = +m[1];
      if (!ZP.SKINS[i]) return false;
      if (!save.skins[i]) {
        if (save.wins < ZP.SKINS[i].cost) return false;
        save.wins -= ZP.SKINS[i].cost; save.skins[i] = true;
      }
      save.skin = i;
      return true;
    }
    if (item === 'shoes') {
      if (save.shoes >= ZP.SHOES_MAX || save.wins < ZP.shoesCost(save.shoes)) return false;
      save.wins -= ZP.shoesCost(save.shoes); save.shoes++;
      return true;
    }
    if (item === 'winx') {
      var w = ZP.winxCost(save.winx);
      if (!w || save.wins < w) return false;
      save.wins -= w; save.winx++;
      return true;
    }
    return false;
  };
  ZP.rebirth = function (save) {
    if (!ZP.canRebirth(save)) return false;
    save.rebirths++; save.speed = 0; save.stage = 1; save.far = 0;
    return true;
  };

  /* ------------------------------------------------------------ stages */
  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = M.imul(t ^ (t >>> 15), t | 1);
      t ^= t + M.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  ZP.rng = rng;
  // a gate's five lanes: step bonuses of different sizes, a rainbow turbo, a trophy bag
  function gateLanes(r, n) {
    var A = ZP.GATE_ADDS;
    var opts = [{ k: 'add', v: A[0] }, { k: 'add', v: A[1] }, { k: 'add', v: A[2] }, { k: 'turbo' }, { k: 'cup', v: M.max(1, M.round(ZP.reward(n) * 0.15)) }];
    if (n >= 4 && r() < 0.5) opts[0] = { k: 'add', v: A[3] };
    for (var i = opts.length - 1; i > 0; i--) { var j = M.floor(r() * (i + 1)), t = opts[i]; opts[i] = opts[j]; opts[j] = t; }
    return opts;
  }
  // busy 0..1 (from the difficulty dial) sets how many ducks and how lively the jelly cubes are. The same
  // stage and busy make the same road; every obstacle row leaves two neighbouring lanes free.
  ZP.stage = function (n, busy) {
    busy = clamp(typeof busy === 'number' && busy === busy ? busy : 0.4, 0, 1);
    var r = rng(n * 7919 + 13), rows = ZP.rows(n), obs = [], picks = [], gates = [];
    // gates every ~22 rows from row 14
    var gateRows = {};
    for (var g = 14; g < rows - 10; g += 20 + M.floor(r() * 6)) { gates.push({ row: g, lanes: gateLanes(r, n) }); gateRows[g] = 1; }
    function nearGate(row, d) { for (var q = row - d; q <= row + d; q++) if (gateRows[q]) return true; return false; }
    var space = M.round(13 - 6 * busy - M.min(3, n * 0.25));
    for (var row = n === 1 ? 9 : 7; row < rows - 5; row += space + M.floor(r() * 4)) {
      if (nearGate(row, 2)) continue;
      var lane = M.floor(r() * ZP.LANES);
      if (n >= 3 && r() < 0.25 + 0.35 * busy) obs.push({ row: row, lane: clamp(lane, 1, 3), kind: 'cube', amp: 1, sp: 1.2 + 1.6 * busy + r() * 0.6, ph: r() * 6.283 });
      else {
        obs.push({ row: row, lane: lane, kind: 'duck' });
        if (busy > 0.45 && n >= 2 && r() < busy * 0.6) {
          var other = (lane + 2 + M.floor(r() * 2)) % ZP.LANES;
          if (M.abs(other - lane) >= 2) obs.push({ row: row, lane: other, kind: 'duck' });
        }
      }
    }
    var golds = 3 + M.min(4, M.floor(n / 2));
    for (var k = 0; k < golds; k++) {
      var at = 5 + M.floor(r() * (rows - 10)), clash = nearGate(at, 1);
      for (var o = 0; o < obs.length; o++) if (M.abs(obs[o].row - at) < 2) clash = true;
      if (!clash) picks.push({ row: at, lane: M.floor(r() * ZP.LANES), kind: 'gold' });
    }
    if (n % 3 === 0) picks.push({ row: rows - 3, lane: 2, kind: 'chest' });
    return { n: n, rows: rows, need: ZP.need(n), reward: ZP.reward(n), gap: ZP.gap(n), theme: ZP.theme(n), obs: obs, picks: picks, gates: gates, busy: busy };
  };

  /* ------------------------------------------------------------ the world */
  ZP.create = function (save, busy) {
    var w = { save: save, busy: busy, spec: null, ev: [], t: 0, steps: 0, golds: 0, bonks: 0, falls: 0, clears: 0, gates: 0, perfects: 0 };
    start(w, save.stage);
    return w;
  };
  function start(w, n) {
    w.spec = ZP.stage(n, w.busy);
    w.z = ZP.SPAWN; w.x = 2; w.lane = 2; w.v = 0; w.y = 0;
    w.phase = 'run'; w.pt = 0; w.at = 0; w.maxRow = -1; w.turbo = 0;
    w.ok = false; w.frac = 0; w.power = 0; w.perfect = false; w.early = false; w.pay = 0; w.held = false;
    w.hit = {}; w.got = {}; w.gated = {}; w.tryGain = 0;
  }
  ZP.retry = function (w, busy) {
    if (typeof busy === 'number') w.busy = busy;
    start(w, w.save.stage);
  };
  ZP.cubeX = function (o, at) { return o.lane + o.amp * M.sin(o.ph + o.sp * at); };
  ZP.rampEnd = function (spec) { return spec.rows + ZP.RAMP; };
  ZP.island = function (spec) { return ZP.rampEnd(spec) + spec.gap; };
  ZP.onRamp = function (w) { return w.z >= w.spec.rows && w.z < ZP.rampEnd(w.spec); };
  ZP.onTip = function (w) { return w.z >= w.spec.rows + ZP.RAMP * ZP.TIP && w.z < ZP.rampEnd(w.spec); };

  function emit(w, e) { w.ev.push(e); }
  function addSpeed(w, gain) { w.save.speed += gain; w.tryGain += gain; }
  function launch(w) {
    var s = w.save, sp = w.spec;
    w.power = s.speed / sp.need * (w.perfect ? ZP.PERFECT : 1);
    w.ok = w.power >= 1;
    w.frac = w.ok ? 1 : clamp(w.power, 0.05, 0.97);
    w.phase = 'fly'; w.pt = 0; w.fromZ = w.z; w.fromX = w.x;
    s.jumps++;
    if (w.perfect) { s.perfects++; w.perfects++; }
    emit(w, { type: 'launch', ok: w.ok, frac: w.frac, perfect: w.perfect, early: w.early });
  }

  // input: { run: held, dir: -1/0/1 (a lane step this frame), lane: a lane to go to or null }
  ZP.step = function (w, dt, input) {
    input = input || {};
    var s = w.save, sp = w.spec;
    w.t += dt; w.pt += dt;
    if (w.turbo > 0) w.turbo = M.max(0, w.turbo - dt);
    var wasHeld = w.held;
    w.held = !!input.run;

    if (w.phase === 'run' || w.phase === 'bonk') {
      w.at += dt;
      if (!ZP.onRamp(w)) {
        if (input.dir) w.lane = clamp(w.lane + input.dir, 0, ZP.LANES - 1);
        if (typeof input.lane === 'number' && input.lane === input.lane) w.lane = clamp(M.round(input.lane), 0, ZP.LANES - 1);
      }
      var dx = w.lane - w.x, mv = 10 * dt;
      w.x = M.abs(dx) <= mv ? w.lane : w.x + (dx > 0 ? mv : -mv);
    }
    if (w.phase === 'bonk') {
      w.v = 0;
      if (w.pt >= ZP.BONK) { w.phase = 'run'; w.pt = 0; }
      return w;
    }
    if (w.phase === 'run') {
      var ramp = ZP.onRamp(w);
      if (ramp) {
        // on the ramp the runner keeps going; letting go on the green tip is a perfect jump
        if (wasHeld && !w.held) {
          if (ZP.onTip(w)) { w.perfect = true; launch(w); return w; }
          w.early = true;
        }
        w.v = M.max(w.v, 4);
      } else {
        var top = ZP.vmax(s.speed) * (w.turbo > 0 ? 1.15 : 1);
        var want = input.run ? top : 0;
        w.v = want > w.v ? M.min(want, w.v + 16 * dt) : M.max(want, w.v - 22 * dt);
      }
      w.z += w.v * dt;
      var row = M.floor(w.z);
      while (w.maxRow < row && w.maxRow < sp.rows - 1) {
        w.maxRow++;
        var gain = ZP.stepGain(s) * (w.turbo > 0 ? 2 : 1);
        addSpeed(w, gain);
        s.steps++; w.steps++;
        emit(w, { type: 'step', row: w.maxRow, lane: M.round(w.x), gain: gain });
      }
      var lane = M.round(w.x);
      for (var gi = 0; gi < sp.gates.length; gi++) {
        var G = sp.gates[gi];
        if (w.gated[gi] || w.z < G.row + 0.5) continue;
        w.gated[gi] = true; w.gates++;
        var opt = G.lanes[lane];
        if (opt.k === 'add') { var add = opt.v * ZP.stepGain(s) * (w.turbo > 0 ? 2 : 1); addSpeed(w, add); emit(w, { type: 'gate', kind: 'add', gain: add, lane: lane, row: G.row }); }
        else if (opt.k === 'turbo') { w.turbo = ZP.TURBO; emit(w, { type: 'gate', kind: 'turbo', lane: lane, row: G.row }); }
        else { var c = opt.v * ZP.winMult(s); s.wins += c; s.totalWins += c; emit(w, { type: 'gate', kind: 'cup', wins: c, lane: lane, row: G.row }); }
      }
      for (var i = 0; i < sp.picks.length; i++) {
        var p = sp.picks[i];
        if (w.got[i] || M.abs(w.z - p.row - 0.5) > 0.6 || M.abs(w.x - p.lane) > 0.6) continue;
        w.got[i] = true;
        if (p.kind === 'gold') { var gg = ZP.stepGain(s) * ZP.GOLD; addSpeed(w, gg); w.golds++; emit(w, { type: 'gold', gain: gg, lane: p.lane, row: p.row }); }
        else if (p.kind === 'chest') {
          var cc = M.max(1, M.round(sp.reward * 0.5)) * ZP.winMult(s);
          s.wins += cc; s.totalWins += cc;
          emit(w, { type: 'chest', wins: cc, lane: p.lane, row: p.row });
        }
      }
      for (var j = 0; j < sp.obs.length; j++) {
        var o = sp.obs[j];
        if (w.hit[j] || M.abs(w.z - o.row - 0.5) > 0.55) continue;
        var ox = o.kind === 'cube' ? ZP.cubeX(o, w.at) : o.lane;
        if (M.abs(w.x - ox) > 0.62) continue;
        w.hit[j] = true;
        var lost = M.floor(M.min(s.speed * 0.08, ZP.stepGain(s) * 10));
        s.speed -= lost;
        w.bonks++;
        w.phase = 'bonk'; w.pt = 0; w.v = 0; w.z = M.max(ZP.SPAWN, o.row - 0.2);
        emit(w, { type: 'bonk', idx: j, lost: lost, kind: o.kind, lane: M.round(w.x) });
        return w;
      }
      if (!ramp && ZP.onRamp(w)) emit(w, { type: 'ramp' });
      if (w.z >= ZP.rampEnd(sp)) launch(w);
      return w;
    }
    if (w.phase === 'fly') {
      var f = M.min(1, w.pt / ZP.FLY);
      var land = w.ok ? ZP.island(sp) + 2 : ZP.rampEnd(sp) + sp.gap * w.frac;
      w.z = w.fromZ + (land - w.fromZ) * f;
      w.x = w.fromX + (2 - w.fromX) * f;
      var H = 2 + 3 * M.min(1.3, w.power);
      w.y = 0.8 + 4 * H * f * (1 - f) - (w.ok ? 0.8 * f : 3 * f * f);
      if (f >= 1) {
        w.pt = 0;
        if (w.ok) {
          var won = sp.reward * ZP.winMult(s);
          s.wins += won; s.totalWins += won; w.clears++; w.pay = won;
          s.stage = M.min(ZP.MAX_STAGE, s.stage + 1);
          s.best = M.max(s.best, s.stage);
          s.far = 0;
          w.phase = 'land'; w.y = 0;
          emit(w, { type: 'clear', stage: sp.n, wins: won, next: s.stage, perfect: w.perfect });
        } else {
          var pay = ZP.jumpPay(sp.n, w.frac) * ZP.winMult(s), record = w.frac > s.far;
          s.wins += pay; s.totalWins += pay; w.pay = pay;
          if (record) s.far = w.frac;
          w.phase = 'fall'; w.falls++;
          emit(w, { type: 'fall', stage: sp.n, frac: w.frac, wins: pay, short: M.max(1, M.ceil(sp.need - s.speed)), record: record, perfect: w.perfect });
        }
      }
      return w;
    }
    if (w.phase === 'fall') {
      w.y = -2.4 - 0.4 * M.sin(w.pt * 9) * M.max(0, 1 - w.pt);
      if (w.pt >= ZP.SPLASH) { start(w, s.stage); emit(w, { type: 'respawn', stage: s.stage }); }
      return w;
    }
    if (w.phase === 'land') {
      if (w.pt >= ZP.LAND) {
        start(w, s.stage);
        w.v = ZP.vmax(s.speed) * 0.5;
        emit(w, { type: 'next', stage: s.stage });
      }
    }
    return w;
  };

  // a simple player for tests and balance: holds run, takes the best gate lane, dodges,
  // grabs golden keys, lets go on the tip when it is told to
  ZP.pilot = function (w, opt) {
    opt = opt || {};
    var sp = w.spec, z = w.z, lane = w.lane, best = lane, i;
    for (i = 0; i < sp.gates.length; i++) {
      var G = sp.gates[i];
      if (!w.gated[i] && G.row - z < 14 && G.row - z > 0) {
        var bv = -1;
        for (var l = 0; l < ZP.LANES; l++) { var o = G.lanes[l], v = o.k === 'add' ? o.v : o.k === 'turbo' ? 12 : 6; if (v > bv) { bv = v; best = l; } }
        lane = best; break;
      }
    }
    for (i = 0; i < sp.picks.length; i++) {
      var p = sp.picks[i];
      if (!w.got[i] && p.row - z < 6 && p.row - z > 0 && opt.greedy !== false) { lane = p.lane; break; }
    }
    var blocked = function (L) {
      for (var j = 0; j < sp.obs.length; j++) {
        var ob = sp.obs[j];
        if (w.hit[j] || ob.row - z > 4 || ob.row - z < -0.5) continue;
        var ox = ob.kind === 'cube' ? ZP.cubeX(ob, w.at + (ob.row - z) / M.max(4, w.v)) : ob.lane;
        if (M.abs(ox - L) < 1.3) return true;
      }
      return false;
    };
    if (blocked(lane)) {
      for (var d = 1; d < ZP.LANES; d++) {
        if (lane - d >= 0 && !blocked(lane - d)) { lane -= d; break; }
        if (lane + d < ZP.LANES && !blocked(lane + d)) { lane += d; break; }
      }
    }
    var run = true;
    if (opt.perfect && ZP.onTip(w) && w.z > w.spec.rows + ZP.RAMP * 0.8) run = false;
    return { run: run, lane: lane };
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = ZP;
  else root.ZP = ZP;
})(this);

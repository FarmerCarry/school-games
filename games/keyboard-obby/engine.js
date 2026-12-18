/* مغامرة الكيبورد — the rules (no page, no clock, no chance: every course is seeded).
 * زرّور the jelly cube runs by himself along an obby of floating blocks over lava. Every
 * obstacle carries a key from the real keyboard: press it and he jumps the gap, bounces off the
 * pad, climbs the wall, slides under the spinning bar or rides the zipline. Press it before he
 * reaches the edge and he never stops (a flow coin, and a little more speed); press it late and he
 * waits at the edge; a wrong key makes him stumble. The time is the score: beat the par for a
 * second star and the gold time for a third, and beat your own best. Each level teaches one or
 * two new keys (home row first, the F and J bumps, then the top row, the bottom row, the digits
 * and the Arabic-only keys); the last level of a world is a race with the lava behind you, and
 * Lava Rush is the endless race. Exposes KO (a global, and module.exports for Node). */
(function (root) {
  'use strict';
  var KO = root.KO = root.KO || {};
  var M = Math;
  KO.W = 1280; KO.H = 720; KO.DT = 1 / 60;
  var V = 260, ARM = 560, STUN = 0.3, LEAD = 820, START = 230;
  KO.V = V; KO.ARM = ARM;

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function r1(v) { return M.round(v * 10) / 10; }
  function rng(seed) {
    var s = seed >>> 0;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0;
      var t = M.imul(s ^ (s >>> 15), 1 | s);
      t = (t + M.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  KO.rng = rng;

  /* ------------------------------------------------------------ the keyboard */
  // The school's Dell keyboard (Windows Arabic 101), row by row as printed:
  // [code, Latin, Arabic, finger (0..3 left pinky..index, 4..7 right index..pinky, 8 thumb, -1 never asked), width].
  var ROWS = [
    [['Backquote', '`', 'ذ', 0], ['Digit1', '1', '١', 0], ['Digit2', '2', '٢', 1], ['Digit3', '3', '٣', 2], ['Digit4', '4', '٤', 3], ['Digit5', '5', '٥', 3],
      ['Digit6', '6', '٦', 4], ['Digit7', '7', '٧', 4], ['Digit8', '8', '٨', 5], ['Digit9', '9', '٩', 6], ['Digit0', '0', '٠', 7], ['Minus', '-', '', -1],
      ['Equal', '=', '', -1], ['Backspace', '⌫', '', -1, 2]],
    [['Tab', 'Tab', '', -1, 1.5], ['KeyQ', 'Q', 'ض', 0], ['KeyW', 'W', 'ص', 1], ['KeyE', 'E', 'ث', 2], ['KeyR', 'R', 'ق', 3], ['KeyT', 'T', 'ف', 3],
      ['KeyY', 'Y', 'غ', 4], ['KeyU', 'U', 'ع', 4], ['KeyI', 'I', 'ه', 5], ['KeyO', 'O', 'خ', 6], ['KeyP', 'P', 'ح', 7], ['BracketLeft', '[', 'ج', 7],
      ['BracketRight', ']', 'د', 7], ['Backslash', '\\', '', -1, 1.5]],
    [['CapsLock', 'Caps', '', -1, 1.75], ['KeyA', 'A', 'ش', 0], ['KeyS', 'S', 'س', 1], ['KeyD', 'D', 'ي', 2], ['KeyF', 'F', 'ب', 3], ['KeyG', 'G', 'ل', 3],
      ['KeyH', 'H', 'ا', 4], ['KeyJ', 'J', 'ت', 4], ['KeyK', 'K', 'ن', 5], ['KeyL', 'L', 'م', 6], ['Semicolon', ';', 'ك', 7], ['Quote', '\'', 'ط', 7],
      ['Enter', 'Enter', '', 7, 2.25]],
    [['ShiftLeft', 'Shift', '', -1, 2.25], ['KeyZ', 'Z', 'ئ', 0], ['KeyX', 'X', 'ء', 1], ['KeyC', 'C', 'ؤ', 2], ['KeyV', 'V', 'ر', 3], ['KeyB', 'B', 'لا', 3],
      ['KeyN', 'N', 'ى', 4], ['KeyM', 'M', 'ة', 4], ['Comma', ',', 'و', 5], ['Period', '.', 'ز', 6], ['Slash', '/', 'ظ', 7], ['ShiftRight', 'Shift', '', -1, 2.75]],
    [['ControlLeft', 'Ctrl', '', -1, 1.5], ['AltLeft', 'Alt', '', -1, 1.5], ['Space', 'Space', 'مسافة', 8, 7.5], ['AltRight', 'Alt', '', -1, 1.5], ['ControlRight', 'Ctrl', '', -1, 3]]
  ];
  KO.KEYS = []; KO.KEY = {};
  ROWS.forEach(function (row, r) {
    var x = 0;
    row.forEach(function (k) {
      var w = k[4] || 1, key = { code: k[0], lat: k[1], ar: k[2], finger: k[3], row: r, x: x, w: w, cx: x + w / 2, i: KO.KEYS.length, bump: k[0] === 'KeyF' || k[0] === 'KeyJ' };
      KO.KEYS.push(key); KO.KEY[key.code] = key; x += w;
    });
  });
  KO.COLS = 15; KO.ROWS = 5;
  KO.FINGERS = ['خنصر اليسرى', 'بنصر اليسرى', 'وسطى اليسرى', 'سبّابة اليسرى', 'سبّابة اليمنى', 'وسطى اليمنى', 'بنصر اليمنى', 'خنصر اليمنى', 'الإبهام'];

  /* ------------------------------------------------------------ worlds and levels */
  // Each level adds keys (the first one starts the path); the last level of a world mixes the
  // world's keys (and some from before) as a race against the jelly wave.
  function L(add, name) { return { add: add.split(' '), name: name }; }
  KO.WORLDS = [
    { name: 'صف البيت', color: '#ffd23f', levels: [L('KeyF KeyJ Space', 'F و J'), L('KeyD KeyK', 'D و K'), L('KeyS KeyL', 'S و L'), L('KeyA Semicolon', 'A و ك'), L('KeyG KeyH', 'G و H'), L('', 'سباق البيت')] },
    { name: 'الصف العلوي', color: '#74c0fc', levels: [L('KeyE KeyI', 'E و I'), L('KeyR KeyU', 'R و U'), L('KeyW KeyO', 'W و O'), L('KeyQ KeyP', 'Q و P'), L('KeyT KeyY', 'T و Y'), L('', 'سباق العلوي')] },
    { name: 'الصف السفلي', color: '#8ce99a', levels: [L('KeyV KeyM', 'V و M'), L('KeyC Comma', 'C و و'), L('KeyX Period', 'X و ز'), L('KeyZ Slash', 'Z و ظ'), L('KeyB KeyN', 'B و N'), L('', 'سباق السفلي')] },
    { name: 'الأرقام', color: '#ffa94d', levels: [L('Digit4 Digit7', '4 و 7'), L('Digit3 Digit8', '3 و 8'), L('Digit2 Digit9', '2 و 9'), L('Digit1 Digit0', '1 و 0'), L('Digit5 Digit6', '5 و 6'), L('', 'سباق الأرقام')] },
    { name: 'كل المفاتيح', color: '#d0bfff', levels: [L('BracketLeft Quote', 'ج و ط'), L('BracketRight Backquote', 'د و ذ'), L('', 'الحروف كلها'), L('', 'الحروف والأرقام'), L('', 'الأصابع العشرة'), L('', 'السباق الكبير')] }
  ];
  KO.PER = 6;
  KO.COUNT = KO.WORLDS.length * KO.PER;
  var HOME = 'KeyA KeyS KeyD KeyF KeyG KeyH KeyJ KeyK KeyL Semicolon'.split(' ');
  // The keys a level may ask for, and its new keys.
  KO.keysOf = function (idx) {
    var w = Math.floor(idx / KO.PER), l = idx % KO.PER, known = [];
    for (var i = 0; i <= idx; i++) { var a = KO.WORLDS[Math.floor(i / KO.PER)].levels[i % KO.PER].add; for (var j = 0; j < a.length; j++) if (a[j] && known.indexOf(a[j]) < 0) known.push(a[j]); }
    var lv = KO.WORLDS[w].levels[l], fresh = lv.add.filter(Boolean);
    var worldKeys = [];
    KO.WORLDS[w].levels.forEach(function (x) { x.add.forEach(function (c) { if (c) worldKeys.push(c); }); });
    var pool;
    if (fresh.length) pool = known.filter(function (c) { return worldKeys.indexOf(c) >= 0 || HOME.indexOf(c) >= 0 || c === 'Space'; });
    else pool = known.slice();
    if (w === 4 && l === 2) pool = known.filter(function (c) { return /^Key|Semicolon|Comma|Period|Slash|Quote|Bracket|Backquote/.test(c); });
    return { pool: pool, fresh: fresh, race: l === KO.PER - 1 };
  };

  /* ------------------------------------------------------------ a course */
  // How each obstacle carries the hero: the distance, the time, and the ground after it (in steps).
  var KINDS = {
    gap: { span: 170, dur: 0.5, rise: 0 },
    pad: { span: 240, dur: 0.66, rise: -1 },
    wall: { span: 110, dur: 0.46, rise: 1 },
    bar: { span: 210, dur: 0.5, rise: 0 },
    zip: { span: 340, dur: 0.72, rise: 0 },
    gate: { span: 150, dur: 0.5, rise: 0 }
  };
  KO.KINDS = KINDS;
  var WORLD_KINDS = [['gap', 'pad', 'gap'], ['gap', 'pad', 'wall'], ['gap', 'wall', 'bar', 'pad'], ['gap', 'wall', 'bar', 'zip', 'pad'], ['gap', 'pad', 'wall', 'bar', 'zip']];
  KO.spec = function (idx, dial) {
    var d = clamp(dial == null ? 0.3 : dial, 0, 1), w = M.floor(idx / KO.PER), K = KO.keysOf(idx);
    return {
      idx: idx, world: w, level: idx % KO.PER, pool: K.pool, fresh: K.fresh, race: K.race, endless: false, dial: d,
      n: M.round(8 + w + d * 3 + (K.race ? 4 : 0)), freshShare: K.fresh.length ? 0.45 : 0, kinds: WORLD_KINDS[w],
      // the lava in px/s (races only)
      lava: K.race ? V * (0.42 + 0.05 * w + 0.3 * d) : 0
    };
  };
  // the next obstacle after the last one (or the first)
  function lay(r, key, kind) {
    var last = r.obs[r.obs.length - 1], h = last ? last.h1 : 0;
    if (kind === 'wall' && h >= 2) kind = 'gap';
    if (kind === 'pad' && h === 0 && r.rand() < 0.5) kind = 'gap';
    var K = KINDS[kind], edge = (last ? last.land : r.x0) + (last ? 230 + M.floor(r.rand() * 110) : START);
    var o = { i: r.obs.length, key: key, kind: kind, edge: edge, land: edge + K.span, dur: K.dur, h0: h, h1: clamp(h + K.rise, 0, 2),
      fresh: r.S.fresh.indexOf(key) >= 0, armed: false, q: false, flow: false, done: false };
    r.obs.push(o);
    return o;
  }
  function pickKey(r, prev, lastNew, n) {
    var S = r.S, pick, tries = 0;
    do {
      if (S.fresh.length && (r.rand() < S.freshShare || n - lastNew > 3)) pick = S.fresh[M.floor(r.rand() * S.fresh.length)];
      else pick = S.pool[M.floor(r.rand() * S.pool.length)];
    } while (pick === prev && tries++ < 50);
    return pick;
  }
  function fresh(S, seed) {
    return { S: S, rand: rng(seed), obs: [], next: 0, x0: 70, x: 70, h: 0, mode: 'ready', after: 'ready', t: 0, started: false,
      moveT: 0, stunT: 0, waitT: 0, wrongHere: 0, combo: 0, bestCombo: 0, coins: 0, hits: 0, wrong: 0, stops: 0, passed: 0,
      done: false, caught: false, lava: 70 - LEAD, par: 0, gold: 0, ev: [] };
  }
  KO.create = function (idx, dial, seed) {
    var S = KO.spec(idx, dial), r = fresh(S, seed || idx * 7 + 3), prev = null, lastNew = 0;
    for (var n = 0; n < S.n; n++) {
      var key = n === 0 && S.fresh.length ? S.fresh[0] : pickKey(r, prev, lastNew, n);
      if (S.fresh.indexOf(key) >= 0) lastNew = n;
      lay(r, key, n === 0 ? 'gap' : S.kinds[M.floor(r.rand() * S.kinds.length)]);
      prev = key;
    }
    lay(r, 'Enter', 'gate');                           // the finish: the big key
    // par and gold: running time with no waits, plus a little time to find each key
    var base = 0, from = r.x0;
    r.obs.forEach(function (o) { base += (o.edge - from) / V + o.dur; from = o.land; });
    var a1 = lerp(1.3, 0.6, S.dial), a2 = lerp(0.25, 0.05, S.dial), par = base, gold = base;
    r.obs.forEach(function (o) { par += a1 + (o.fresh ? 0.4 : 0); gold += a2; });
    r.par = r1(par); r.gold = r1(gold);
    arm(r);
    return r;
  };
  // Lava Rush: endless, keys from everything learned so far, the lava ever faster
  KO.createRush = function (pool, dial, seed) {
    var S = { idx: -1, world: -1, level: -1, pool: pool.slice(), fresh: [], race: true, endless: true, dial: clamp(dial == null ? 0.3 : dial, 0, 1),
      n: 0, freshShare: 0, kinds: WORLD_KINDS[4], lava: 0 };
    var r = fresh(S, seed || 99);
    extend(r);
    arm(r);
    return r;
  };
  function extend(r) {
    while (r.obs.length - r.next < 6) {
      var last = r.obs[r.obs.length - 1];
      lay(r, pickKey(r, last ? last.key : null, 0, 0), r.obs.length === 0 ? 'gap' : r.S.kinds[M.floor(r.rand() * r.S.kinds.length)]);
    }
  }
  function lavaSpeed(r) {
    if (!r.S.endless) return r.S.lava;
    return V * M.min(1.9, 0.5 + 0.15 * r.S.dial + 0.025 * r.passed);
  }
  KO.lavaSpeed = lavaSpeed;
  function speed(r) { return V * (1 + 0.06 * M.min(r.combo, 8)); }
  KO.speed = speed;
  function arm(r) {
    for (var i = r.next; i < M.min(r.obs.length, r.next + 2); i++) {
      var o = r.obs[i];
      if (!o.armed && r.x >= o.edge - ARM) { o.armed = true; r.ev.push({ t: 'arm', i: o.i, key: o.key }); }
    }
  }

  // The key to press now: the next obstacle not yet answered (or the one after, during a move).
  KO.target = function (r) {
    if (r.done) return null;
    for (var i = r.next; i <= r.next + 1 && i < r.obs.length; i++) {
      var o = r.obs[i];
      if (!o.q) return o.armed ? o : null;
    }
    return null;
  };
  // A key press: 'ok' for the key the next obstacle shows, 'wrong' for another key the game teaches,
  // 'idle' for keys it never asks for (Shift, Tab...) or when no key is shown.
  KO.press = function (r, code) {
    var o = KO.target(r);
    if (!o) return 'idle';
    if (code === 'NumpadEnter') code = 'Enter';
    if (code === o.key) {
      o.q = true;
      o.flow = !(r.mode === 'wait' || (r.mode === 'stun' && r.after === 'wait'));
      r.hits++; r.wrongHere = 0;
      if (!r.started) { r.started = true; r.ev.push({ t: 'go' }); }
      r.ev.push({ t: 'ok', i: o.i, key: code, flow: o.flow, early: r.mode === 'run' || r.mode === 'move' || r.mode === 'ready' });
      return 'ok';
    }
    var k = KO.KEY[code];
    if (!k || (k.finger < 0 && code !== 'Enter')) return 'idle';
    r.wrong++; r.wrongHere++; r.combo = 0;
    if (r.mode !== 'move' && r.mode !== 'stun') { r.after = r.mode; r.mode = 'stun'; r.stunT = STUN; }
    r.ev.push({ t: 'wrong', key: code, want: o.key });
    return 'wrong';
  };
  function startMove(r, o) {
    r.mode = 'move'; r.moveT = 0; r.x = o.edge; r.waitT = 0;
    r.ev.push({ t: 'move', i: o.i, kind: o.kind });
  }
  function land(r, o) {
    r.x = o.land; r.h = o.h1; o.done = true; r.passed++;
    if (o.flow) { r.combo++; r.coins++; r.bestCombo = M.max(r.bestCombo, r.combo); }
    r.next++;
    r.ev.push({ t: 'land', i: o.i, kind: o.kind, flow: o.flow, combo: r.combo });
    if (!r.S.endless && r.next >= r.obs.length) {
      r.done = true; r.mode = 'done';
      r.ev.push({ t: 'finish', time: r1(r.t), stars: KO.stars(r) });
      return;
    }
    r.mode = 'run';
  }
  KO.step = function (r, dt) {
    r.ev = [];
    if (r.done) return r.ev;
    dt = dt || KO.DT;
    if (r.started) r.t += dt;
    var o = r.obs[r.next];
    if (r.mode === 'ready') { r.waitT += dt; if (o.q) { r.mode = 'run'; r.waitT = 0; } }
    else if (r.mode === 'wait') { r.waitT += dt; if (o.q) startMove(r, o); }
    else if (r.mode === 'stun') { r.stunT -= dt; if (r.after !== 'run') r.waitT += dt; if (r.stunT <= 0) r.mode = r.after; }
    else if (r.mode === 'run') {
      r.x += speed(r) * dt;
      if (r.x >= o.edge) {
        if (o.q) startMove(r, o);
        else { r.x = o.edge; r.mode = 'wait'; r.combo = 0; r.stops++; r.ev.push({ t: 'wait', i: o.i }); }
      }
    } else if (r.mode === 'move') {
      r.moveT += dt;
      var p = M.min(1, r.moveT / o.dur);
      r.x = o.edge + (o.land - o.edge) * p;
      if (p >= 1) land(r, o);
    }
    if (r.done) return r.ev;
    if (r.S.endless) extend(r);
    arm(r);
    if (r.S.race && r.started) {
      r.lava += lavaSpeed(r) * dt;
      if (r.S.endless) r.lava = M.max(r.lava, r.x - 900);   // Lava Rush: never far behind
      if (r.lava >= r.x - 6) { r.done = true; r.caught = true; r.mode = 'caught'; r.ev.push({ t: 'caught', passed: r.passed }); }
    }
    return r.ev;
  };
  // the hero's height above his runway during a move (px), for the drawing
  KO.moveY = function (r) {
    if (r.mode !== 'move') return 0;
    var o = r.obs[r.next], p = M.min(1, r.moveT / o.dur), up = (o.h1 - o.h0) * KO.STEP;
    if (o.kind === 'bar') return -6;
    if (o.kind === 'zip') return 70 * M.sin(p * M.PI) * 0.4 + up * p;
    var top = o.kind === 'pad' ? 230 : o.kind === 'wall' ? 60 + M.max(0, up) : 110;
    return 4 * top * p * (1 - p) + up * p;
  };
  KO.STEP = 70;
  // After two quiet seconds or one wrong key the game shows the finger; after four, an arrow too.
  KO.helpLevel = function (r) {
    if (r.done || !KO.target(r)) return 0;
    var quiet = r.mode === 'wait' || r.mode === 'ready' || (r.mode === 'stun' && r.after !== 'run') ? r.waitT : 0;
    return r.wrongHere >= 2 || quiet >= 4 ? 2 : r.wrongHere >= 1 || quiet >= 2 ? 1 : 0;
  };
  KO.stars = function (r) {
    if (!r.done || r.caught || r.S.endless) return 0;
    return 1 + (r.t <= r.par ? 1 : 0) + (r.t <= r.gold ? 1 : 0);
  };

  /* ------------------------------------------------------------ saves */
  KO.SKINS = [
    { id: 'pink', need: 0, color: '#ff6fae' }, { id: 'mint', need: 20, color: '#5be3a6' }, { id: 'sky', need: 50, color: '#5bc0ff' },
    { id: 'sun', need: 90, color: '#ffc93c' }, { id: 'grape', need: 140, color: '#9f7aea' }, { id: 'rainbow', need: 200, color: 'rainbow' }
  ];
  function blank() { var a = []; for (var i = 0; i < KO.COUNT; i++) a.push(0); return a; }
  // v3. The v2 game had the same 30 levels and keys: its stars and coins carry over; its times
  // were for another game, so the best times start empty.
  KO.loadSave = function (raw) {
    var s = { v: 3, stars: blank(), best: blank(), coins: 0, skin: 'pink', coach: false, legend: 'ar', rush: 0 };
    if (!raw || typeof raw !== 'object') return s;
    for (var i = 0; i < KO.COUNT; i++) {
      var st = raw.stars && raw.stars[i], b = raw.best && raw.best[i];
      if (typeof st === 'number' && st >= 0 && st <= 3) s.stars[i] = M.floor(st);
      if (raw.v === 3 && typeof b === 'number' && b > 0 && b < 3600) s.best[i] = r1(b);
    }
    if (typeof raw.coins === 'number' && raw.coins > 0 && raw.coins < 1e6) s.coins = M.floor(raw.coins);
    if (KO.SKINS.some(function (k) { return k.id === raw.skin && k.need <= s.coins; })) s.skin = raw.skin;
    if (raw.coach === true) s.coach = true;
    if (raw.legend === 'en') s.legend = 'en';
    if (raw.v === 3 && typeof raw.rush === 'number' && raw.rush > 0 && raw.rush < 1e5) s.rush = M.floor(raw.rush);
    return s;
  };
  KO.unlocked = function (s) { var k = 0; for (var i = 0; i < KO.COUNT; i++) if (s.stars[i] > 0) k = i + 1; return M.min(KO.COUNT - 1, k); };
  KO.totalStars = function (s) { return s.stars.reduce(function (a, b) { return a + b; }, 0); };
  KO.rushOpen = function (s) { return s.stars[KO.PER - 1] > 0; };
  // every key of the levels won so far
  KO.rushPool = function (s) {
    var out = [];
    for (var i = 0; i < KO.COUNT; i++) if (s.stars[i] > 0) KO.keysOf(i).pool.concat(KO.keysOf(i).fresh).forEach(function (c) { if (out.indexOf(c) < 0) out.push(c); });
    return out;
  };
  KO.record = function (s, idx, res) {
    var before = KO.unlocked(s), coinsBefore = s.coins, out = { newStars: 0, newBest: false, firstBest: false, opened: -1, skin: null };
    if (res.stars > s.stars[idx]) { out.newStars = res.stars - s.stars[idx]; s.stars[idx] = res.stars; }
    if (res.stars > 0 && (!s.best[idx] || res.time < s.best[idx])) { out.newBest = !!s.best[idx]; out.firstBest = !s.best[idx]; s.best[idx] = r1(res.time); }
    s.coins += res.coins || 0;
    KO.SKINS.forEach(function (k) { if (k.need > coinsBefore && k.need <= s.coins) out.skin = k.id; });
    if (KO.unlocked(s) > before) out.opened = KO.unlocked(s);
    return out;
  };
  KO.recordRush = function (s, score, coins) {
    var coinsBefore = s.coins, out = { newBest: score > s.rush, skin: null };
    if (score > s.rush) s.rush = score;
    s.coins += coins || 0;
    KO.SKINS.forEach(function (k) { if (k.need > coinsBefore && k.need <= s.coins) out.skin = k.id; });
    return out;
  };

  if (typeof module === 'object' && module.exports) module.exports = KO;
})(typeof globalThis !== 'undefined' ? globalThis : this);

/* مغامرة الكيبورد — the pure rules (no DOM, no Kit, no Math.random: every path is seeded).
 * زرّور the jelly hops across a giant copy of the school's keyboard: press the key that glows
 * and he hops onto it. Each level teaches one or two new keys (home row first, the F and J
 * bumps, then the top row, the bottom row, the digits and the Arabic-only keys) and its path
 * keeps coming back to them; the last level of a world is a race with a slow jelly wave.
 * There is no losing: a wrong key only wobbles him, and the wave only costs a star.
 * Exposes window.KO (and module.exports for Node). */
(function (root) {
  'use strict';
  var KO = root.KO = root.KO || {};
  KO.W = 1280; KO.H = 720;

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function rng(seed) {
    var s = seed >>> 0;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0;
      var t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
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

  /* ------------------------------------------------------------ a level */
  KO.spec = function (idx, dial) {
    var d = clamp(dial == null ? 0.3 : dial, 0, 1), w = Math.floor(idx / KO.PER), K = KO.keysOf(idx);
    return {
      idx: idx, world: w, level: idx % KO.PER, pool: K.pool, fresh: K.fresh, race: K.race,
      hops: Math.round(14 + w * 1.5 + d * 4 + (K.race ? 4 : 0)),
      freshShare: K.fresh.length ? 0.45 : 0,
      // the race wave in hops per second, and how far behind it starts
      wave: K.race ? 0.45 + w * 0.08 + d * 0.35 : 0, lead: 4
    };
  };
  KO.create = function (idx, dial, seed) {
    var S = KO.spec(idx, dial), rand = rng(seed || idx * 7 + 3), path = [];
    var start = S.fresh.length ? S.fresh[0] : S.pool[0];
    path.push(start);
    var lastNew = 0;
    for (var n = 1; n < S.hops; n++) {
      var prev = path[n - 1], pick, tries = 0;
      do {
        if (S.fresh.length && (rand() < S.freshShare || n - lastNew > 3)) pick = S.fresh[Math.floor(rand() * S.fresh.length)];
        else pick = S.pool[Math.floor(rand() * S.pool.length)];
      } while ((pick === prev || (pick === 'Space' && prev === 'Space')) && tries++ < 50);
      if (S.fresh.indexOf(pick) >= 0) lastNew = n;
      path.push(pick);
    }
    path.push('Enter');                               // the big finish key
    var coins = {};
    for (var c = 2; c < path.length - 1; c += 3 + Math.floor(rand() * 2)) coins[c] = true;
    return { S: S, path: path, next: 0, hops: 0, wrong: 0, wrongHere: 0, t: 0, idle: 0, started: false, done: false,
      wave: -S.lead, slimed: 0, coins: coins, got: 0, combo: 0, best: 0, last: -1, ev: [] };
  };
  KO.target = function (run) { return run.done ? null : run.path[run.next]; };
  // A key press: 'hop' onto the glowing key, 'wrong' for another key on the keyboard, 'none'
  // for keys the game never asks for (Shift, Ctrl...) or after the end.
  KO.press = function (run, code) {
    if (run.done) return 'none';
    var k = KO.KEY[code];
    if (!k || k.finger < 0) return 'none';
    var want = run.path[run.next];
    if (code === want) {
      var from = run.next > 0 ? run.path[run.next - 1] : null, quick = run.started && run.idle < 1.2;
      run.started = true;
      run.hops++; run.next++;
      run.combo = quick ? run.combo + 1 : 0; run.best = Math.max(run.best, run.combo);
      var coin = !!run.coins[run.next - 1];
      if (coin) run.got++;
      run.ev.push({ type: 'hop', code: code, from: from, index: run.next - 1, coin: coin, combo: run.combo, missed: run.wrongHere });
      run.idle = 0; run.wrongHere = 0;
      if (run.next >= run.path.length) {
        run.done = true;
        run.ev.push({ type: 'done', stars: KO.stars(run), time: run.t, wrong: run.wrong, coins: run.got });
      }
      return 'hop';
    }
    run.wrong++; run.wrongHere++; run.combo = 0;
    run.ev.push({ type: 'wrong', code: code, want: want, misses: run.wrongHere });
    return 'wrong';
  };
  // After a few quiet seconds or two wrong keys the game shows which finger and where.
  KO.helpLevel = function (run) { return run.done ? 0 : run.wrongHere >= 2 || run.idle >= 4 ? 2 : run.wrongHere >= 1 || run.idle >= 2 ? 1 : 0; };
  KO.step = function (run, dt) {
    if (run.done) return;
    run.t += dt;
    run.idle += dt;
    // The race wave starts with the first hop and rolls along the path; when it reaches
    // زرّور he gets slimed (a star less) and it falls back.
    if (run.S.race && run.started) {
      run.wave += run.S.wave * dt;
      if (run.wave >= run.next - 0.2) {
        run.slimed++;
        run.wave = run.next - run.S.lead;
        run.ev.push({ type: 'slime', count: run.slimed });
      }
    }
  };
  KO.stars = function (run) {
    var s = run.wrong <= 2 ? 3 : run.wrong <= 6 ? 2 : 1;
    return Math.max(1, s - Math.min(2, run.slimed));
  };

  /* ------------------------------------------------------------ looks and saves */
  KO.SKINS = [
    { id: 'pink', need: 0, color: '#ff6fae' }, { id: 'mint', need: 20, color: '#5be3a6' }, { id: 'sky', need: 50, color: '#5bc0ff' },
    { id: 'sun', need: 90, color: '#ffc93c' }, { id: 'grape', need: 140, color: '#9f7aea' }, { id: 'rainbow', need: 200, color: 'rainbow' }
  ];
  function blank() { var a = []; for (var i = 0; i < KO.COUNT; i++) a.push(0); return a; }
  KO.loadSave = function (raw) {
    var s = { v: 2, stars: blank(), best: blank(), coins: 0, skin: 'pink', coach: false, legend: 'ar' };
    if (!raw || typeof raw !== 'object') return s;
    for (var i = 0; i < KO.COUNT; i++) {
      var st = raw.stars && raw.stars[i], b = raw.best && raw.best[i];
      if (typeof st === 'number' && st >= 0 && st <= 3) s.stars[i] = Math.floor(st);
      if (typeof b === 'number' && b > 0 && b < 3600) s.best[i] = Math.round(b * 10) / 10;
    }
    if (typeof raw.coins === 'number' && raw.coins > 0 && raw.coins < 1e6) s.coins = Math.floor(raw.coins);
    if (KO.SKINS.some(function (k) { return k.id === raw.skin && k.need <= s.coins; })) s.skin = raw.skin;
    if (raw.coach === true) s.coach = true;
    if (raw.legend === 'en') s.legend = 'en';
    return s;
  };
  KO.unlocked = function (s) { var k = 0; for (var i = 0; i < KO.COUNT; i++) if (s.stars[i] > 0) k = i + 1; return Math.min(KO.COUNT - 1, k); };
  KO.totalStars = function (s) { return s.stars.reduce(function (a, b) { return a + b; }, 0); };
  KO.record = function (s, idx, res) {
    var before = KO.unlocked(s), coinsBefore = s.coins, out = { newStars: 0, newBest: false, opened: -1, skin: null };
    if (res.stars > s.stars[idx]) { out.newStars = res.stars - s.stars[idx]; s.stars[idx] = res.stars; }
    if (!s.best[idx] || res.time < s.best[idx]) { out.newBest = !!s.best[idx]; s.best[idx] = Math.round(res.time * 10) / 10; }
    s.coins += res.coins || 0;
    KO.SKINS.forEach(function (k) { if (k.need > coinsBefore && k.need <= s.coins) out.skin = k.id; });
    if (KO.unlocked(s) > before) out.opened = KO.unlocked(s);
    return out;
  };

  if (typeof module === 'object' && module.exports) module.exports = KO;
})(typeof window !== 'undefined' ? window : this);

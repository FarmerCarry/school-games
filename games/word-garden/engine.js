/* حديقة الكلمات — the pure rules (no DOM, no Kit, no Math.random: every level is seeded).
 * A level is five words (four phrases in world 5). Each word shows its picture and the word
 * with one or more letters missing; the missing letter floats in a few big bubbles. A click
 * on a bubble, or the key that types its letter, fills the gap; a full word blooms a flower.
 * Six levels per world teach one step at a time: the first letter, any letter, two letters,
 * spelling the whole word from bubbles, look-alike letters, and spelling with a trick
 * bubble. Exposes window.WG (and module.exports for Node). */
(function (root) {
  'use strict';
  var WG = root.WG = root.WG || {};
  WG.W = 1280; WG.H = 720;
  WG.WORLDS = 5; WG.LEVELS = 6; WG.LANGS = ['ar', 'en'];
  WG.COUNT = WG.WORLDS * WG.LEVELS;
  WG.MODES = ['first', 'one', 'two', 'spell', 'twoSimilar', 'spellTrick'];
  WG.BLOOM = 0.9;      // seconds a finished word blooms before the next one
  WG.NUDGE = 6;        // seconds without a pick before the right bubble wiggles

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
  function shuffle(a, rand) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rand() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  WG.rng = rng;

  /* ------------------------------------------------------------ letters and keys */
  // The school keyboard's letter keys (Windows Arabic 101): code → [Latin, Arabic, Arabic+Shift].
  var KEYS = {
    KeyQ: ['q', 'ض'], KeyW: ['w', 'ص'], KeyE: ['e', 'ث'], KeyR: ['r', 'ق'], KeyT: ['t', 'ف'], KeyY: ['y', 'غ', 'إ'], KeyU: ['u', 'ع'],
    KeyI: ['i', 'ه'], KeyO: ['o', 'خ'], KeyP: ['p', 'ح'], BracketLeft: ['', 'ج'], BracketRight: ['', 'د'],
    KeyA: ['a', 'ش'], KeyS: ['s', 'س'], KeyD: ['d', 'ي'], KeyF: ['f', 'ب'], KeyG: ['g', 'ل'], KeyH: ['h', 'ا', 'أ'], KeyJ: ['j', 'ت'],
    KeyK: ['k', 'ن'], KeyL: ['l', 'م'], Semicolon: ['', 'ك'], Quote: ['', 'ط'],
    KeyZ: ['z', 'ئ'], KeyX: ['x', 'ء'], KeyC: ['c', 'ؤ'], KeyV: ['v', 'ر'], KeyB: ['b', 'لا', 'لآ'], KeyN: ['n', 'ى', 'آ'], KeyM: ['m', 'ة'],
    Comma: ['', 'و'], Period: ['', 'ز'], Slash: ['', 'ظ'], Backquote: ['', 'ذ']
  };
  WG.KEYS = KEYS;
  var ALPHA = { ar: 'ابتثجحخدذرزسشصضطظعغفقكلمنهوي', en: 'abcdefghijklmnopqrstuvwxyz' };
  // Letters a child mixes up, for the look-alike levels.
  var SIMILAR = {
    ar: ['بتثني', 'جحخ', 'دذ', 'رز', 'سش', 'صض', 'طظ', 'عغ', 'فق', 'كل', 'هة', 'مو'],
    en: ['bdpq', 'mnu', 'vwy', 'ilj', 'ceo', 'hkn', 'ft', 'gq', 'sz', 'ar']
  };
  function isAr(c) { var n = c ? c.charCodeAt(0) : 0; return n >= 0x0600 && n <= 0x06FF; }
  WG.isArabic = isAr;
  // Hamza forms, taa marbuta and alef maqsura count as their plain letters; case never matters.
  function norm(c) {
    if (c === 'أ' || c === 'إ' || c === 'آ' || c === 'ٱ') return 'ا';
    if (c === 'ة') return 'ه';
    if (c === 'ى') return 'ي';
    return String(c).toLowerCase();
  }
  WG.norm = norm;
  WG.same = function (a, b) { return !!a && !!b && norm(a) === norm(b); };
  // The key (and Shift) that types a letter in a language, or null.
  WG.keyFor = function (ch, lang) {
    for (var code in KEYS) {
      var k = KEYS[code];
      if (lang === 'en' ? k[0] === String(ch).toLowerCase() : k[1] === ch) return { code: code, shift: false };
    }
    if (lang === 'ar') for (var c2 in KEYS) if (KEYS[c2][2] === ch) return { code: c2, shift: true };
    if (lang === 'ar' && norm(ch) !== ch) return WG.keyFor(norm(ch) === 'ه' ? 'ة' : norm(ch) === 'ي' ? 'ى' : norm(ch), lang);
    return null;
  };
  // The letters one key press may mean: what the PC typed and what that physical key prints
  // in the word's language (a PC left in English still types Arabic words, and the other way).
  WG.keyLetters = function (ev, lang) {
    var out = [], k = ev && typeof ev.key === 'string' && ev.key.length === 1 ? ev.key : '';
    if (k && k !== ' ') out.push(k);
    var row = ev && KEYS[ev.code];
    if (row) {
      var m = lang === 'en' ? row[0] : (ev.shift && row[2] ? row[2] : row[1]);
      if (m && m.length === 1 && out.indexOf(m) < 0) out.push(m);
      if (lang === 'ar' && ev.shift && row[1].length === 1 && out.indexOf(row[1]) < 0) out.push(row[1]);
    }
    return out;
  };
  // Arabic joining: letter a connects on to the letter b that follows it.
  var RIGHT_ONLY = 'اأإآٱدذرزوؤةى';
  function dual(c) { return !!c && c >= 'ؠ' && c <= 'ي' && c !== 'ء' && RIGHT_ONLY.indexOf(c) < 0; }
  WG.joins = function (a, b) { return dual(a) && !!b && b !== ' ' && isAr(b) && b !== 'ء'; };

  /* ------------------------------------------------------------ words */
  var cachePool = {};
  // The words of a world: { easy: [...], hard: [...] } with { text, pic, mod }.
  WG.pool = function (lang, world) {
    var key = lang + world;
    if (cachePool[key]) return cachePool[key];
    var src = (root.WG_WORDS && root.WG_WORDS[lang] || [])[world] || '', halves = src.split('||');
    function parse(s) {
      return (s || '').split('|').map(function (e) { return e.trim(); }).filter(Boolean).map(function (e) {
        var p = e.split('='), pic = (p[1] || '').trim().split('.');
        return { text: p[0].trim(), pic: pic[0], mod: pic[1] || '' };
      });
    }
    return (cachePool[key] = { easy: parse(halves[0]), hard: parse(halves[1]) });
  };
  // Letters that may go missing: plain letters with a key of their own (no hamza seats, no
  // space), and never one half of «لا» (its two letters share one key and one shape).
  WG.fillable = function (text, i, lang) {
    var c = text[i];
    if (!c || c === ' ') return false;
    if (lang === 'en') return /[a-z]/i.test(c);
    if ('أإآءؤئٱ'.indexOf(c) >= 0) return false;
    if (c === 'ل' && /[اأإآ]/.test(text[i + 1] || '')) return false;
    if (/[اأإآ]/.test(c) && text[i - 1] === 'ل') return false;
    return ALPHA.ar.indexOf(c) >= 0 || c === 'ة' || c === 'ى';
  };
  function letters(text, lang) { var out = []; for (var i = 0; i < text.length; i++) if (WG.fillable(text, i, lang)) out.push(i); return out; }
  WG.letters = letters;

  /* ------------------------------------------------------------ a level */
  // What a level asks, from its place on the map and the difficulty dial (0 easy .. 1 hard).
  WG.plan = function (lang, world, level, dial) {
    var d = clamp(dial == null ? 0.3 : dial, 0, 1), mode = WG.MODES[clamp(level | 0, 0, 5)];
    if (world === 4 && (mode === 'spell' || mode === 'spellTrick')) mode = mode === 'spell' ? 'two' : 'twoSimilar';
    return {
      lang: lang === 'en' ? 'en' : 'ar', world: clamp(world | 0, 0, 4), level: clamp(level | 0, 0, 5), mode: mode,
      count: world === 4 ? 4 : 5,
      choices: mode === 'first' && d < 0.5 ? 3 : d > 0.65 ? 4 : 3,
      similar: mode === 'twoSimilar' || mode === 'spellTrick' || d > 0.75,
      hardShare: clamp((level / 5) * 0.6 + d * 0.4, 0, 0.9)
    };
  };
  function gapsFor(text, mode, lang, rand) {
    var L = letters(text, lang);
    if (!L.length) return [];
    if (mode === 'first') return [L[0]];
    if (mode === 'one') return [L[Math.floor(rand() * L.length)]];
    if (mode === 'spell' || mode === 'spellTrick') return L.length <= 6 ? L.slice() : gapsFor(text, 'two', lang, rand);
    if (L.length < 3) return [L[L.length - 1]];
    var a = Math.floor(rand() * L.length), b;
    do b = Math.floor(rand() * L.length); while (b === a);
    return [Math.min(L[a], L[b]), Math.max(L[a], L[b])];
  }
  WG.makeItem = function (entry, mode, lang, rand) {
    var gaps = gapsFor(entry.text, mode, lang, rand || rng(1));
    return { text: entry.text, pic: entry.pic, mod: entry.mod || '', gaps: gaps, filled: 0, wrong: 0 };
  };
  WG.create = function (plan, seed, items) {
    var rand = rng(seed || 1);
    if (!items) {
      var P = WG.pool(plan.lang, plan.world), hard = Math.round(plan.count * plan.hardShare);
      var e = shuffle(P.easy.slice(), rand).slice(0, plan.count - hard), h = shuffle(P.hard.slice(), rand).slice(0, hard);
      var list = shuffle(e.concat(h), rand);
      while (list.length < plan.count) list.push(P.easy[list.length % P.easy.length]);
      items = list.map(function (en) { return WG.makeItem(en, plan.mode, plan.lang, rand); });
    }
    var lv = { plan: plan, items: items, i: 0, t: 0, keys: 0, errors: 0, done: 0, idle: 0, bloom: 0, over: false, stars: 0, rand: rand, ev: [], bubbles: [] };
    deal(lv);
    return lv;
  };
  WG.item = function (lv) { return lv.items[lv.i] || null; };
  // The letter the current gap wants, or ''.
  WG.want = function (lv) { var it = WG.item(lv); return it && it.filled < it.gaps.length ? it.text[it.gaps[it.filled]] : ''; };
  WG.need = function (lv) { var w = WG.want(lv); return w && !lv.bloom && !lv.over ? WG.keyFor(w, lv.plan.lang) : null; };

  // Fresh bubbles for the current gap: the right letter and look-alike or random others; in
  // the spelling levels every letter still to place, plus a trick one.
  function deal(lv) {
    var it = WG.item(lv), P = lv.plan, lang = P.lang, rand = lv.rand;
    lv.bubbles = []; lv.idle = 0; lv.misses = 0;
    if (!it || it.filled >= it.gaps.length) return;
    var want = it.text[it.gaps[it.filled]], set = [], seen = {};
    function add(ch, ok) { var n = norm(ch); if (seen[n]) return false; seen[n] = 1; set.push({ ch: ch, ok: ok }); return true; }
    add(want, true);
    var spell = P.mode === 'spell' || P.mode === 'spellTrick';
    if (spell && it.gaps.length > 1) {
      for (var g = it.filled + 1; g < it.gaps.length; g++) add(it.text[it.gaps[g]], false);
      if (P.mode === 'spellTrick' || set.length < 3) addDecoys(1 + (set.length < 3 ? 3 - set.length - 1 : 0));
    } else addDecoys(P.choices - 1);
    function addDecoys(n) {
      var pool = '';
      if (P.similar) SIMILAR[lang].forEach(function (grp) { if (grp.indexOf(norm(want)) >= 0) pool += grp; });
      var tries = 0;
      while (n > 0 && tries++ < 200) {
        var src = pool && tries < 40 ? pool : ALPHA[lang], ch = src[Math.floor(rand() * src.length)];
        if (add(ch, false)) n--;
      }
    }
    lv.bubbles = shuffle(set, rand).map(function (b, i) { return { ch: b.ch, ok: b.ok, id: i, gone: false }; });
  }

  // Picks a bubble by its letter. Returns 'right', 'wrong' or 'none' (no such bubble).
  WG.pick = function (lv, ch) {
    if (lv.over || lv.bloom > 0) return 'none';
    var it = WG.item(lv);
    if (!it) return 'none';
    var b = null;
    for (var i = 0; i < lv.bubbles.length; i++) if (!lv.bubbles[i].gone && WG.same(lv.bubbles[i].ch, ch)) { b = lv.bubbles[i]; break; }
    if (!b) return 'none';
    lv.keys++; lv.idle = 0;
    var want = WG.want(lv);
    if (WG.same(b.ch, want)) {
      it.filled++;
      lv.ev.push({ type: 'right', item: lv.i, gap: it.gaps[it.filled - 1], ch: want, bubble: b.id });
      if (it.filled >= it.gaps.length) {
        lv.done++;
        lv.bloom = WG.BLOOM;
        lv.ev.push({ type: 'word', item: lv.i, clean: it.wrong === 0, text: it.text });
        if (lv.done >= lv.items.length) {
          lv.over = true;
          lv.stars = WG.stars(lv.errors, lv.items.length);
          lv.ev.push({ type: 'over', stars: lv.stars, errors: lv.errors, time: lv.t });
        }
      } else deal(lv);
      return 'right';
    }
    b.gone = true;
    it.wrong++; lv.errors++; lv.misses++;
    lv.ev.push({ type: 'wrong', item: lv.i, ch: b.ch, bubble: b.id, misses: lv.misses });
    return 'wrong';
  };
  // A key press picks the bubble whose letter it types; other keys do nothing.
  WG.press = function (lv, ev) {
    var c = WG.keyLetters(ev, lv.plan.lang);
    for (var i = 0; i < c.length; i++) {
      for (var j = 0; j < lv.bubbles.length; j++) if (!lv.bubbles[j].gone && WG.same(lv.bubbles[j].ch, c[i])) return WG.pick(lv, lv.bubbles[j].ch);
    }
    return 'none';
  };
  WG.clickBubble = function (lv, id) {
    for (var i = 0; i < lv.bubbles.length; i++) if (lv.bubbles[i].id === id && !lv.bubbles[i].gone) return WG.pick(lv, lv.bubbles[i].ch);
    return 'none';
  };
  // After a pause with no pick (or two wrong picks) the right bubble shows itself.
  WG.nudge = function (lv) { return !lv.over && !lv.bloom && (lv.idle >= WG.NUDGE || lv.misses >= 2); };
  WG.step = function (lv, dt) {
    if (lv.over) { if (lv.bloom > 0) lv.bloom = Math.max(0, lv.bloom - dt); return; }
    lv.t += dt;
    if (lv.bloom > 0) {
      lv.bloom -= dt;
      if (lv.bloom <= 0) { lv.bloom = 0; lv.i++; deal(lv); lv.ev.push({ type: 'next', item: lv.i }); }
      return;
    }
    lv.idle += dt;
  };
  WG.stars = function (errors, words) { return errors === 0 ? 3 : errors <= Math.max(2, Math.floor((words || 5) / 2)) ? 2 : 1; };

  /* ------------------------------------------------------------ saves */
  function blank() { var a = []; for (var i = 0; i < WG.COUNT; i++) a.push(0); return a; }
  WG.loadSave = function (raw) {
    var s = { v: 2, ar: { stars: blank(), best: blank() }, en: { stars: blank(), best: blank() }, flowers: 0, coach: false, lang: 'ar' };
    if (!raw || typeof raw !== 'object') return s;
    WG.LANGS.forEach(function (L) {
      var r = raw[L];
      if (!r || typeof r !== 'object') return;
      for (var i = 0; i < WG.COUNT; i++) {
        var st = r.stars && r.stars[i], b = r.best && r.best[i];
        if (typeof st === 'number' && st >= 0 && st <= 3) s[L].stars[i] = Math.floor(st);
        if (typeof b === 'number' && b > 0 && b < 3600) s[L].best[i] = Math.round(b * 10) / 10;
      }
    });
    if (typeof raw.flowers === 'number' && raw.flowers > 0 && raw.flowers < 1e6) s.flowers = Math.floor(raw.flowers);
    if (raw.coach === true) s.coach = true;
    if (raw.lang === 'en') s.lang = 'en';
    return s;
  };
  WG.unlocked = function (s, lang) { var k = 0, st = s[lang].stars; for (var i = 0; i < WG.COUNT; i++) if (st[i] > 0) k = i + 1; return Math.min(WG.COUNT - 1, k); };
  WG.totalStars = function (s, lang) { return s[lang].stars.reduce(function (a, b) { return a + b; }, 0); };
  WG.record = function (s, lang, idx, res) {
    var L = s[lang], before = WG.unlocked(s, lang), out = { newStars: 0, newBest: false, opened: -1 };
    if (res.stars > L.stars[idx]) { out.newStars = res.stars - L.stars[idx]; L.stars[idx] = res.stars; }
    if (!L.best[idx] || res.time < L.best[idx]) { out.newBest = !!L.best[idx]; L.best[idx] = Math.round(res.time * 10) / 10; }
    s.flowers += res.words || 0;
    s.lang = lang;
    if (WG.unlocked(s, lang) > before) out.opened = WG.unlocked(s, lang);
    return out;
  };

  if (typeof module === 'object' && module.exports) module.exports = WG;
})(typeof window !== 'undefined' ? window : this);

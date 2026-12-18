// حديقة الكلمات's pure rules in Node (engine.js with words.js and pics.js's picture table):
// the word lists and their pictures, which letters may go missing, the school keyboard
// (a PC left in the other language still works), the six kinds of level, rising bubbles that
// always hold exactly one right letter, whole levels played by key at every difficulty, the
// score (quick answers and runs), wrong picks, the nudge and the ghost letter, the letter
// race against the clock, stars and saves (the first rebuild's saves still load).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { test } from 'node:test';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const sandbox = { window: {} };
vm.createContext(sandbox);
// pics.js only defines drawing functions while it loads (it never touches the page).
for (const f of ['words.js', 'engine.js', 'pics.js']) vm.runInContext(readFileSync(path.join(repo, 'games/word-garden', f), 'utf8'), sandbox, { filename: f });
const WG = sandbox.window.WG, WORDS = sandbox.window.WG_WORDS, A = WG.art;
const plain = v => JSON.parse(JSON.stringify(v));
const LANGS = ['ar', 'en'];
const all = (lang, w) => { const p = WG.pool(lang, w); return [...p.easy, ...p.hard]; };
const keyOf = (lv) => { const k = WG.need(lv); return { key: '', code: k.code, shift: k.shift }; };

test('five worlds of words per language, each with a picture, no repeats, and always something to fill', () => {
  const used = new Set();
  for (const lang of LANGS) {
    assert.equal(WORDS[lang].length, 5);
    const seen = new Set();
    for (let w = 0; w < 5; w++) {
      const p = WG.pool(lang, w);
      assert.ok(p.easy.length >= 8 && p.hard.length >= 5, `${lang} world ${w + 1} has easy and harder words`);
      for (const e of all(lang, w)) {
        assert.ok(A.hasPic(e.pic), `the picture «${e.pic}» of «${e.text}» exists`);
        assert.ok(!seen.has(e.text), `«${e.text}» only once`);
        seen.add(e.text); used.add(e.pic);
        assert.ok(WG.letters(e.text, lang).length >= 2, `«${e.text}» has letters that can go missing`);
        for (const i of WG.letters(e.text, lang)) assert.ok(WG.keyFor(e.text[i], lang), `a key types «${e.text[i]}» of «${e.text}»`);
        if (lang === 'ar') assert.match(e.text, /^[\u0621-\u064a ]+$/, 'plain Arabic letters only');
        else assert.match(e.text, /^[a-z ]+$/);
        if (w < 4) assert.ok(WORDS.themes[WORDS.worldThemes[w]].split(' ').includes(e.pic), `«${e.text}» fits its world`);
        else assert.ok(e.text.includes(' '), 'world 5 is two words');
      }
    }
  }
  assert.deepEqual(Object.keys(A.PICS).filter(id => !used.has(id)), [], 'no picture is drawn for nothing');
});

test('letters that never go missing: hamza seats, spaces and the two halves of «لا»', () => {
  const miss = (t, lang = 'ar') => Array.from(WG.letters(t, lang), i => t[i]).join('');
  assert.equal(miss('أسد'), 'سد');
  assert.equal(miss('سلاحف'), 'سحف', 'ل before ا and that ا stay');
  assert.equal(miss('كرة حمراء'), 'كرةحمرا');
  assert.equal(miss('red ball', 'en'), 'redball');
});

test('the school keyboard: every Arabic letter has its key, and a key means its letter whatever language the PC types', () => {
  assert.deepEqual(plain(WG.keyFor('ق', 'ar')), { code: 'KeyR', shift: false });
  assert.deepEqual(plain(WG.keyFor('أ', 'ar')), { code: 'KeyH', shift: true });
  assert.deepEqual(plain(WG.keyFor('ة', 'ar')), { code: 'KeyM', shift: false });
  assert.deepEqual(plain(WG.keyFor('c', 'en')), { code: 'KeyC', shift: false });
  for (const ch of 'ابتثجحخدذرزسشصضطظعغفقكلمنهويةى') assert.ok(WG.keyFor(ch, 'ar'), ch);
  assert.ok(Array.from(WG.keyLetters({ key: 'r', code: 'KeyR' }, 'ar')).includes('ق'), 'a PC set to English still types ق');
  assert.ok(Array.from(WG.keyLetters({ key: 'ق', code: 'KeyR' }, 'en')).includes('r'), 'a PC set to Arabic still types r');
  assert.ok(Array.from(WG.keyLetters({ key: 'َ', code: 'KeyQ', shift: true }, 'ar')).includes('ض'), 'Shift held by mistake still types the letter');
  assert.ok(WG.same('أ', 'ا') && WG.same('ة', 'ه') && WG.same('ى', 'ي') && WG.same('C', 'c'));
  assert.ok(!WG.same('ب', 'ت'));
});

test('six kinds of level: first letter, last letter, any letter, two letters, look-alikes, the whole word', () => {
  const kinds = [0, 1, 2, 3, 4, 5].map(l => WG.plan('en', 0, l, 0.3).mode);
  assert.deepEqual(kinds, ['first', 'last', 'one', 'two', 'similar', 'spell']);
  assert.equal(WG.plan('ar', 4, 5, 0.3).mode, 'two', 'phrases are not spelled letter by letter');
  assert.equal(WG.plan('ar', 4, 0, 0.3).count, 5);
  assert.equal(WG.plan('ar', 0, 0, 0.3).count, 6);
  assert.ok(WG.plan('en', 0, 2, 0.9).choices > WG.plan('en', 0, 2, 0.1).choices, 'the dial adds a bubble');
  assert.ok(WG.plan('en', 0, 2, 0.9).hardShare > WG.plan('en', 0, 2, 0.1).hardShare, 'and harder words');
  assert.ok(WG.plan('en', 0, 2, 0.9).rise > WG.plan('en', 0, 2, 0.1).rise, 'and faster bubbles');
  assert.equal(WG.plan('en', 0, 4, 0.3).similar, true, 'look-alike levels offer look-alike letters');
  const first = WG.create(WG.plan('en', 0, 0, 0.2), 5);
  for (const it of first.items) assert.deepEqual(plain(it.gaps), [WG.letters(it.text, 'en')[0]], 'level 1 hides the first letter');
  const last = WG.create(WG.plan('ar', 0, 1, 0.2), 5);
  for (const it of last.items) assert.deepEqual(plain(it.gaps), [WG.letters(it.text, 'ar').at(-1)], 'level 2 hides the last letter');
  const sp = WG.create(WG.plan('ar', 1, 5, 0.2), 5);
  for (const it of sp.items) assert.ok(it.gaps.length === WG.letters(it.text, 'ar').length || it.gaps.length <= 2);
});

test('every level of both languages at every difficulty, by key: one right bubble each time, and the level ends with three stars', () => {
  let levels = 0;
  for (const lang of LANGS) for (let w = 0; w < 5; w++) for (let l = 0; l < 6; l++) for (const d of [0, 0.5, 1]) {
    const lv = WG.create(WG.plan(lang, w, l, d), 1 + w * 31 + l * 7 + d * 10), where = `${lang} ${w + 1}-${l + 1} at ${d}`;
    let guard = 0;
    while (!lv.over && guard++ < 400) {
      if (lv.bloom) { WG.step(lv, 0.25); continue; }
      const want = WG.want(lv), rights = lv.bubbles.filter(b => WG.same(b.ch, want));
      assert.equal(rights.length, 1, where + ': exactly one bubble has the letter');
      assert.ok(lv.bubbles.length >= 2 && lv.bubbles.length <= 7, where);
      assert.equal(new Set(lv.bubbles.map(b => WG.norm(b.ch))).size, lv.bubbles.length, where + ': no two bubbles alike');
      for (const b of lv.bubbles) assert.ok(b.y >= WG.TOP && b.y <= WG.BOTTOM && b.x > 40 && b.x < WG.W - 40, where + ': bubbles stay on their lanes');
      WG.step(lv, 0.4);
      assert.equal(WG.press(lv, keyOf(lv)), 'right', where);
    }
    assert.equal(lv.over, true, where);
    assert.equal(lv.stars, 3);
    assert.equal(lv.done, lv.items.length);
    assert.equal(lv.errors, 0);
    levels++;
  }
  assert.equal(levels, 2 * 5 * 6 * 3);
});

test('bubbles rise up the side lanes, the one under the pointer slows down, and those that leave the top come back from below', () => {
  const lv = WG.create(WG.plan('en', 0, 2, 0.5), 11);
  const lanes = new Set(lv.bubbles.map(b => b.lane));
  assert.equal(lanes.size, lv.bubbles.length, 'each bubble has a lane of its own');
  for (const b of lv.bubbles) assert.ok(b.x < 420 || b.x > 860, 'clear of the picture and the word');
  const [a, b] = lv.bubbles, ya = a.y, yb = b.y;
  lv.hover = a.id;
  WG.step(lv, 1);
  assert.ok(Math.abs(yb - b.y - lv.plan.rise) < 0.01, 'a bubble rises at the level speed');
  assert.ok(Math.abs(ya - a.y - lv.plan.rise * 0.2) < 0.01, 'the hovered bubble barely moves');
  lv.hover = -1;
  for (let i = 0; i < 60 * 30; i++) WG.step(lv, 1 / 60);
  for (const c of lv.bubbles) {
    assert.ok(c.y >= WG.TOP && c.y <= WG.BOTTOM, 'it wrapped round');
    assert.ok(Math.abs(c.x - WG.LANES[c.lane]) <= 14.01, 'and sways only a little');
  }
  assert.equal(lv.keys, 0, 'nothing is picked by waiting');
});

test('the score: quick answers and unbroken runs score more; a wrong pick breaks the run; a clean word earns a bonus', () => {
  const items = ['cat', 'dog', 'sun'].map(t => WG.makeItem({ text: t, pic: 'x' }, 'first', 'en'));
  const lv = WG.create(WG.plan('en', 0, 0, 0.3), 3, items);
  WG.step(lv, 1);
  WG.press(lv, keyOf(lv));
  let ev = lv.ev.splice(0);
  assert.deepEqual(Array.from(ev, e => e.type), ['right', 'word']);
  assert.deepEqual([ev[0].fast, ev[0].pts, ev[1].bonus], [true, 15, 30], 'quick: 10 + 5, and a clean word +30');
  for (let i = 0; i < 60; i++) WG.step(lv, 1 / 60);
  WG.step(lv, 4);
  WG.press(lv, keyOf(lv));
  ev = lv.ev.splice(0);
  assert.deepEqual([ev[1].fast, ev[1].combo, ev[1].pts], [false, 2, 12], 'slow, but the run of 2 adds 2');
  for (let i = 0; i < 60; i++) WG.step(lv, 1 / 60);
  const bad = lv.bubbles.find(b => !b.ok);
  WG.clickBubble(lv, bad.id);
  assert.equal(lv.combo, 0, 'a wrong pick breaks the run');
  WG.press(lv, keyOf(lv));
  ev = lv.ev.splice(0);
  assert.deepEqual(Array.from(ev, e => e.type), ['next', 'wrong', 'right', 'word', 'over']);
  assert.equal(ev[3].clean, false);
  assert.equal(ev[3].bonus, 20);
  assert.equal(lv.score, 15 + 30 + 12 + 30 + ev[2].pts + 20);
  assert.equal(lv.bestCombo, 2);
});

test('a wrong pick fades that bubble and counts; two wrong picks or four quiet seconds nudge the right one; eight show the letter', () => {
  const lv = WG.create(WG.plan('en', 0, 2, 0.9), 3);
  const wrong = lv.bubbles.filter(b => !b.ok);
  assert.ok(wrong.length >= 2);
  assert.equal(WG.nudge(lv), false);
  assert.equal(WG.clickBubble(lv, wrong[0].id), 'wrong');
  assert.equal(lv.bubbles.find(b => b.id === wrong[0].id).gone, true);
  assert.equal(WG.clickBubble(lv, wrong[0].id), 'none', 'a faded bubble cannot be picked again');
  assert.equal(WG.press(lv, { key: '1', code: 'Digit1' }), 'none', 'a key with no bubble does nothing');
  assert.deepEqual([lv.errors, lv.keys], [1, 1]);
  assert.equal(WG.clickBubble(lv, wrong[1].id), 'wrong');
  assert.equal(WG.nudge(lv), true, 'two misses nudge');
  assert.deepEqual(Array.from(lv.ev.splice(0), e => e.type), ['wrong', 'wrong']);
  const fresh = WG.create(WG.plan('en', 0, 0, 0.3), 4);
  for (let i = 0; i < 60 * 4 + 2; i++) WG.step(fresh, 1 / 60);
  assert.deepEqual([WG.nudge(fresh), WG.ghost(fresh)], [true, false], 'four quiet seconds nudge');
  for (let i = 0; i < 60 * 4; i++) WG.step(fresh, 1 / 60);
  assert.equal(WG.ghost(fresh), true, 'eight show the letter faintly');
  // finish one word: it blooms, input waits, then the next word comes with new bubbles
  WG.press(fresh, keyOf(fresh));
  assert.ok(fresh.bloom > 0);
  assert.equal(WG.need(fresh), null, 'no key is wanted while the word blooms');
  assert.equal(WG.pick(fresh, 'a'), 'none');
  for (let i = 0; i < 60; i++) WG.step(fresh, 1 / 60);
  assert.equal(fresh.i, 1);
  assert.ok(fresh.ev.some(e => e.type === 'next'));
  assert.deepEqual([WG.nudge(fresh), WG.ghost(fresh)], [false, false]);
});

test('spelling keeps the bubbles of the letters still to place where they are', () => {
  const lv = WG.create(WG.plan('en', 0, 5, 0.3), 8, [WG.makeItem({ text: 'cake', pic: 'x' }, 'spell', 'en')]);
  assert.deepEqual(plain(WG.item(lv).gaps), [0, 1, 2, 3]);
  assert.equal(lv.bubbles.length, 5, 'every letter and one trick letter');
  WG.step(lv, 0.5);
  const before = Object.fromEntries(lv.bubbles.map(b => [b.ch, [b.id, b.y, b.lane]]));
  WG.press(lv, keyOf(lv));
  for (const b of lv.bubbles) if ('ake'.includes(b.ch)) assert.deepEqual([b.id, b.y, b.lane], before[b.ch], b.ch + ' stays put');
  assert.equal(lv.bubbles.filter(b => 'ake'.includes(b.ch)).length, 3);
  assert.equal(lv.bubbles.some(b => b.ch === 'c'), false, 'the placed letter is gone');
  const ks = 'ake'.split('').map(() => { const r = WG.press(lv, keyOf(lv)); return r; });
  assert.deepEqual(ks, ['right', 'right', 'right']);
  assert.equal(lv.over, true);
});

test('the letter race: the clock runs down, each word adds two seconds, the gaps get harder, and the race ends when time is up', () => {
  const lv = WG.createRush('ar', 2, 21, 0.4);
  assert.deepEqual([lv.plan.rush, lv.left, lv.items.length], [true, WG.RUSH.start, 1]);
  const modes = [];
  for (let n = 0; n < 12; n++) {
    const it = WG.item(lv);
    modes.push(it.gaps.length === 1 && it.gaps[0] === WG.letters(it.text, 'ar')[0] ? 'first' : it.gaps.length);
    const before = lv.left;
    while (WG.item(lv).filled < WG.item(lv).gaps.length) assert.equal(WG.press(lv, keyOf(lv)), 'right');
    assert.ok(Math.abs(lv.left - before - WG.RUSH.perWord) < 1e-9, 'a word adds time');
    for (let i = 0; i < 60; i++) WG.step(lv, 1 / 60);
  }
  assert.deepEqual(modes.slice(0, 4), ['first', 'first', 'first', 'first'], 'it starts with first letters');
  assert.equal(modes[11], 2, 'and ends with two letters');
  const words = new Set(lv.items.map(i => i.text));
  assert.ok(words.size >= 11, 'words do not repeat soon');
  for (const it of lv.items) assert.ok([0, 1].some(w => WG.pool('ar', w).easy.concat(WG.pool('ar', w).hard).some(e => e.text === it.text)), 'only open worlds');
  lv.left = 50;
  WG.pick(lv, '');
  for (let i = 0; i < 60 * 60 && !lv.over; i++) WG.step(lv, 1 / 60);
  assert.equal(lv.over, true);
  assert.equal(lv.left, 0);
  const over = lv.ev.find(e => e.type === 'over');
  assert.deepEqual([over.words, over.stars, over.score], [12, 0, lv.score]);
  lv.left = 98; lv.over = false;
  WG.press(lv, keyOf(lv));
  while (WG.item(lv).filled < WG.item(lv).gaps.length) WG.press(lv, keyOf(lv));
  assert.equal(lv.left, WG.RUSH.max, 'the clock holds at most 99 seconds');
});

test('stars: no mistakes three, a few two, more one; the events of a level', () => {
  assert.equal(WG.stars(0, 6), 3); assert.equal(WG.stars(3, 6), 2); assert.equal(WG.stars(4, 6), 1); assert.equal(WG.stars(2, 4), 2);
  const lv = WG.create(WG.plan('ar', 0, 0, 0.3), 9, [WG.makeItem({ text: 'قطة', pic: 'cat' }, 'first', 'ar'), WG.makeItem({ text: 'كلب', pic: 'dog' }, 'first', 'ar')]);
  const bad = lv.bubbles.find(b => !b.ok);
  WG.clickBubble(lv, bad.id);
  WG.press(lv, { key: 'r', code: 'KeyR' });
  assert.equal(lv.bloom > 0, true);
  for (let i = 0; i < 60; i++) WG.step(lv, 1 / 60);
  WG.press(lv, { key: ';', code: 'Semicolon' });
  assert.equal(lv.over, true);
  assert.deepEqual(Array.from(lv.ev, e => e.type), ['wrong', 'right', 'word', 'next', 'right', 'word', 'over']);
  const over = lv.ev.at(-1);
  assert.deepEqual([over.stars, over.errors, over.words], [2, 1, 2]);
});

test('saves: anything odd loads clean; the first rebuild\'s saves carry over; each language opens level by level; the race keeps its best', () => {
  for (const raw of [null, 3, 'x', [], { ar: 'no' }, { ar: { stars: [9, -1, 2.5, 'a'], best: [-1, 1e9, 3.14] }, rush: { ar: -3, en: 'x' }, flowers: -5, coach: 'yes', lang: 'fr' }]) {
    const s = WG.loadSave(raw);
    assert.equal(s.v, 3);
    for (const L of LANGS) {
      assert.equal(s[L].stars.length, 30);
      for (const st of s[L].stars) assert.ok(Number.isInteger(st) && st >= 0 && st <= 3);
      for (const b of s[L].best) assert.ok(b >= 0 && b < 3600);
      assert.equal(s.rush[L], 0);
    }
    assert.equal(s.flowers, 0); assert.equal(s.coach, false); assert.equal(s.lang, 'ar');
  }
  const v2 = WG.loadSave({ v: 2, ar: { stars: [3, 2, 1], best: [12.34, 20] }, en: { stars: [1] }, flowers: 40, coach: true, lang: 'en' });
  assert.deepEqual([plain(v2.ar.stars.slice(0, 4)), v2.ar.best[0], v2.en.stars[0], v2.flowers, v2.coach, v2.lang], [[3, 2, 1, 0], 12.3, 1, 40, true, 'en']);
  assert.equal(WG.unlocked(v2, 'ar'), 3);
  const s = WG.loadSave(null);
  assert.equal(WG.unlocked(s, 'en'), 0);
  assert.equal(WG.rushWorlds(s, 'en'), 1);
  let out = WG.record(s, 'en', 0, { stars: 2, time: 30, words: 6 });
  assert.deepEqual(plain(out), { newStars: 2, newBest: false, opened: 1 });
  out = WG.record(s, 'en', 0, { stars: 3, time: 20, words: 6 });
  assert.deepEqual(plain(out), { newStars: 1, newBest: true, opened: -1 });
  assert.deepEqual([s.flowers, s.lang, WG.unlocked(s, 'ar'), WG.totalStars(s, 'en')], [12, 'en', 0, 3]);
  for (let i = 1; i < 7; i++) WG.record(s, 'en', i, { stars: 1, time: 30, words: 6 });
  assert.equal(WG.rushWorlds(s, 'en'), 2, 'the race uses every world with a level open');
  assert.deepEqual(plain(WG.recordRush(s, 'en', { score: 300, words: 9 })), { newBest: true, best: 300 });
  assert.deepEqual(plain(WG.recordRush(s, 'en', { score: 200, words: 7 })), { newBest: false, best: 300 });
  assert.deepEqual([s.rush.en, s.rush.ar, s.flowers], [300, 0, 12 + 36 + 16]);
  assert.deepEqual(plain(WG.loadSave(plain(s))), plain(s), 'a save survives a round trip');
});

test('the engine is pure: no clock, no randomness of its own, no page', () => {
  const src = readFileSync(path.join(repo, 'games/word-garden/engine.js'), 'utf8');
  for (const bad of ['Math.random', 'Date', 'document.', 'window.', 'Kit.', 'setTimeout', 'performance']) assert.ok(!src.includes(bad), bad);
  const a = WG.create(WG.plan('ar', 2, 3, 0.5), 77), b = WG.create(WG.plan('ar', 2, 3, 0.5), 77);
  assert.deepEqual(plain(a.items), plain(b.items), 'the same seed deals the same level');
});

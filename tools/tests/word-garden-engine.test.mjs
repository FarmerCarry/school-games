// حديقة الكلمات's pure rules in Node (engine.js with words.js and pics.js's picture table):
// the word lists and their pictures, which letters may go missing, the school keyboard
// (a PC left in the other language still works), the six kinds of level, bubbles that always
// hold exactly one right letter, whole levels played by key and by click at every
// difficulty, wrong picks, the nudge, stars and saves.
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

test('six kinds of level: first letter, any letter, two letters, spelling, look-alikes, spelling with a trick', () => {
  const kinds = [0, 1, 2, 3, 4, 5].map(l => WG.plan('en', 0, l, 0.3).mode);
  assert.deepEqual(kinds, ['first', 'one', 'two', 'spell', 'twoSimilar', 'spellTrick']);
  assert.equal(WG.plan('ar', 4, 3, 0.3).mode, 'two', 'phrases are not spelled letter by letter');
  assert.equal(WG.plan('ar', 4, 0, 0.3).count, 4);
  assert.equal(WG.plan('ar', 0, 0, 0.3).count, 5);
  assert.ok(WG.plan('en', 0, 1, 0.9).choices > WG.plan('en', 0, 1, 0.1).choices, 'the dial adds a bubble');
  assert.ok(WG.plan('en', 0, 1, 0.9).hardShare > WG.plan('en', 0, 1, 0.1).hardShare, 'and harder words');
  const lv = WG.create(WG.plan('en', 0, 0, 0.2), 5);
  for (const it of lv.items) assert.deepEqual(plain(it.gaps), [WG.letters(it.text, 'en')[0]], 'level 1 hides the first letter');
  const sp = WG.create(WG.plan('ar', 1, 3, 0.2), 5);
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

test('a wrong pick fades that bubble and counts; two wrong picks or a long wait nudge the right one; a wait blooms the word', () => {
  const lv = WG.create(WG.plan('en', 0, 1, 0.9), 3);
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
  const ev = lv.ev.splice(0);
  assert.deepEqual(Array.from(ev, e => e.type), ['wrong', 'wrong']);
  const fresh = WG.create(WG.plan('en', 0, 0, 0.3), 4);
  for (let i = 0; i < 60 * 6 + 2; i++) WG.step(fresh, 1 / 60);
  assert.equal(WG.nudge(fresh), true, 'six quiet seconds nudge');
  // finish one word: it blooms, input waits, then the next word comes with new bubbles
  while (WG.item(fresh).filled < WG.item(fresh).gaps.length) WG.press(fresh, keyOf(fresh));
  assert.ok(fresh.bloom > 0);
  assert.equal(WG.need(fresh), null, 'no key is wanted while the word blooms');
  assert.equal(WG.pick(fresh, 'a'), 'none');
  for (let i = 0; i < 60; i++) WG.step(fresh, 1 / 60);
  assert.equal(fresh.i, 1);
  assert.ok(fresh.ev.some(e => e.type === 'next'));
  assert.equal(WG.nudge(fresh), false);
});

test('stars: no mistakes three, a few two, more one; the events of a level', () => {
  assert.equal(WG.stars(0, 5), 3); assert.equal(WG.stars(2, 5), 2); assert.equal(WG.stars(3, 5), 1); assert.equal(WG.stars(2, 4), 2);
  const lv = WG.create(WG.plan('ar', 0, 0, 0.3), 9, [WG.makeItem({ text: 'قطة', pic: 'cat' }, 'first', 'ar'), WG.makeItem({ text: 'كلب', pic: 'dog' }, 'first', 'ar')]);
  const bad = lv.bubbles.find(b => !b.ok);
  WG.clickBubble(lv, bad.id);
  WG.press(lv, { key: 'r', code: 'KeyR' });
  assert.equal(lv.bloom > 0, true);
  for (let i = 0; i < 60; i++) WG.step(lv, 1 / 60);
  WG.press(lv, { key: ';', code: 'Semicolon' });
  assert.equal(lv.over, true);
  const types = Array.from(lv.ev, e => e.type);
  assert.deepEqual(types, ['wrong', 'right', 'word', 'next', 'right', 'word', 'over']);
  const over = lv.ev.at(-1);
  assert.deepEqual([over.stars, over.errors], [2, 1]);
});

test('saves: anything odd loads clean; each language opens level by level; flowers add up', () => {
  for (const raw of [null, 3, 'x', [], { ar: 'no' }, { ar: { stars: [9, -1, 2.5, 'a'], best: [-1, 1e9, 3.14] }, flowers: -5, coach: 'yes', lang: 'fr' }]) {
    const s = WG.loadSave(raw);
    assert.equal(s.v, 2);
    for (const L of LANGS) {
      assert.equal(s[L].stars.length, 30);
      for (const st of s[L].stars) assert.ok(Number.isInteger(st) && st >= 0 && st <= 3);
      for (const b of s[L].best) assert.ok(b >= 0 && b < 3600);
    }
    assert.equal(s.flowers, 0); assert.equal(s.coach, false); assert.equal(s.lang, 'ar');
  }
  const s = WG.loadSave(null);
  assert.equal(WG.unlocked(s, 'en'), 0);
  let out = WG.record(s, 'en', 0, { stars: 2, time: 30, words: 5 });
  assert.deepEqual(plain(out), { newStars: 2, newBest: false, opened: 1 });
  out = WG.record(s, 'en', 0, { stars: 3, time: 20, words: 5 });
  assert.deepEqual(plain(out), { newStars: 1, newBest: true, opened: -1 });
  assert.deepEqual([s.flowers, s.lang, WG.unlocked(s, 'ar'), WG.totalStars(s, 'en')], [10, 'en', 0, 3]);
  assert.deepEqual(plain(WG.loadSave(plain(s))), plain(s), 'a save survives a round trip');
});

'use strict';
Arcade(
  {
    slug: 'word-garden',
    bg: 'garden',
    hero: 'bee',
    prop: 'apple',
    tag: 'اختر الحرف الناقص من الكلمة',
    keys: '[الحروف] أو [1–5] للاختيار · [←] [→] ثم [مسافة]',
    typing: true
  },
  ({ s, dist, clamp, D, text, label, gain, hurt, reduced }) => {
    // The last field gives a nonvisual clue without spelling the answer.
    const items = Kit.shuffle([
      ['تفاحة', 'apple', 'فاكهة حمراء تنمو على الشجر'],
      ['قطة', 'cat', 'حيوان يقول مياو'],
      ['دب', 'bear', 'حيوان كبير كثيف الفراء يحب العسل'],
      ['بيضة', 'egg', 'لها قشرة وفي داخلها صفار'],
      ['جزرة', 'carrot', 'خضرة برتقالية يحبها الأرنب'],
      ['ضفدع', 'frog', 'يقفز وينقنق قرب البركة'],
      ['بطة', 'duck', 'طائر يسبح وله منقار عريض'],
      ['سمكة', 'fish', 'تسبح وتتنفس بالخياشيم'],
      ['نحلة', 'bee', 'حشرة تصنع العسل'],
      ['نجمة', 'star', 'تلمع في السماء ليلًا'],
      ['حليب', 'milk', 'شراب أبيض من البقرة'],
      ['كعكة', 'cake', 'حلوى نضع فوقها الشموع'],
      ['جبنة', 'cheese', 'طعام من الحليب يحبه الفأر'],
      ['شاحنة', 'truck', 'مركبة كبيرة لنقل البضائع'],
      ['كرة', 'ball', 'لعبة مستديرة نركلها بالقدم'],
      ['طائرة', 'plane', 'تنقل المسافرين في الجو بجناحين'],
      ['صاروخ', 'rocket', 'ينطلق إلى الفضاء'],
      ['أرنب', 'bunny', 'حيوان يقفز وله أذنان طويلتان'],
      ['حلوى', 'candy', 'قطعة سكرية في غلاف ملون']
    ]);
    s.goal = 5 + s.level;
    s.life = 4;
    s.noHint = true;
    s.tries = 0;
    const english = s.level > 3, blank = english ? '_' : '□';
    const letters = english ? 'abcdefghijklmnopqrstuvwxyz' : 'ابتثجحخدذرزسشصضطظعغفقكلمنهوي';
    let hintAt, picks, solved = 0, hinted;
    function next() {
      const [word, id, clue] = items[s.done];
      s.item = id;
      const value = english ? id : word;
      const index = Kit.randInt(0, value.length - 1);
      s.answer = value[index];
      s.word = value.slice(0, index) + blank + value.slice(index + 1);
      picks = s.choices = Kit.shuffle([
        s.answer,
        ...Kit.shuffle([...letters].filter(k => k !== s.answer)).slice(0, s.level > 2 ? 4 : 2)
      ]);
      s.cursor = -1;
      hintAt = s.elapsed + 5;
      hinted = false;
      const spelling = [...s.word].map(k => k === blank ? 'فراغ' : k).join('، ');
      s.announcement = (english ? 'بالإنجليزية. ' : 'بالعربية. ') + clue + '. ' + spelling + '. ' +
        picks.map((ch, i) => (i + 1) + ' ' + ch).join('، ');
    }
    next();
    function choose(ch) {
      if (solved || !ch) return;
      s.tries++;
      if (ch === s.answer) {
        s.word = s.word.replace(blank, ch);
        solved = 0.68;
        s.announcement = 'أحسنت! ' + s.word;
        gain(480, 211, 1, s.elapsed < hintAt ? 25 : 10);
      } else {
        hurt(480, 234, 'جرّب حرفًا آخر');
        hintAt = s.elapsed;
      }
    }
    const x = i => (i - (picks.length - 1) / 2) * (english ? 2.39 : -2.39);
    function garden() {
      D.cyl(0, 0.16, -2, 4.12, 0.85, 3.8, '#b55b38');
      D.cyl(0, 0.68, -2, 4.39, 0.32, 4.39, '#f9ae55');
      D.cyl(0, 0.89, -2, 3.98, 0.15, 3.98, '#a9de45');
      for (const side of [-1, 1]) {
        for (let n = 0; n < 2; n++) {
          const px = side * (4.96 + 3.25 * n), pz = -6.3 + n * 1.84;
          D.box(px, 1.2, pz, 0.59, 2.78, 0.59, '#a05d47');
          D.hill(px, 3.1, pz, 3.26, 2.95, 3.12, '#29b76b');
          for (let j = -1; j <= 1; j++)
            D.jewel(px + j * 0.91, 2.91 + 0.66 * Math.cos(4 * j), pz + 1.36, 0.39, 0.43, 0.4, '#ff5d49');
        }
        for (let i = 0; i < 11; i++) {
          const p = (i + 0.5) * 1.08 * side;
          D.box(p, 0.76, -8, 0.89, 1.76, 0.21, '#fff4c9');
          D.box(p, 1.55, -8, 0.63, 0.64, 0.2, '#fff4c9', 0, Math.PI / 4);
        }
        for (let j = -1; j <= 2; j++) {
          D.hill((4 + j) * side, 0, -4.3, 2.26, 1.51, 2.18, j % 2 ? '#68c930' : '#56be46');
          for (let n = -1; n <= 1; n++)
            D.jewel((4 + j + n * 0.24) * side, 0.7 + n * 0.08, -3.84, 0.25, 0.28, 0.23, n ? '#fffcdf' : '#ffc62f');
        }
      }
      D.box(0, 0.9, -8.26, 24, 0.28, 0.24, '#ebab62');
      D.glow(0, -0.07, 0, 45, 0.12, 28, '#b0e75a');
      D.glow(0, -0.15, -13.4, 45, 1, 3, '#7bcc55');
      D.glow(0, 6.1, -14.6, 46, 14, 0.3, '#72d9f9');
    }
    return {
      step(dt) {
        if (solved) {
          solved = Math.max(0, solved - dt);
          if (!solved && s.done < s.goal) next();
        } else if (!hinted && s.elapsed >= hintAt) {
          hinted = true;
          s.announcement = 'النحلة عند الخيار ' + (1 + picks.indexOf(s.answer)) + '، ' + s.answer;
        }
      },
      key(k, letter) {
        if (solved) return;
        if (/^(Digit|Numpad)[1-5]$/.test(k)) choose(picks[+k.at(-1) - 1]);
        else if (k === 'ArrowRight' || k === 'ArrowLeft') {
          const dx = (k === 'ArrowRight') === english ? 1 : -1;
          s.cursor = s.cursor < 0 ? 0 : (s.cursor + dx + picks.length) % picks.length;
          s.announcement = 'الخيار ' + (s.cursor + 1) + '، ' + picks[s.cursor];
        } else if (k === 'Space' || k === 'Enter') choose(picks[s.cursor]);
        else if (letter?.length === 1) {
          const ch = letter.toLowerCase();
          // A mismatched keyboard layout is not a wrong answer.
          if (letters.includes(ch) || ch === s.answer) choose(ch);
        }
      },
      down(u, v) {
        let closest = -1, best = 75;
        for (let i = 0; i < picks.length; i++) {
          const [a, b] = D.project(x(i), 1.27, 2.4);
          const d = dist(u, v, a, clamp(v, b, b + 79));
          if (d < best) { closest = i; best = d; }
        }
        choose(picks[closest]);
      },
      // Keep drawing until the timed combo badge has disappeared.
      resting() { return reduced() && (s.combo < 3 || s.elapsed - s.last >= 1.5); },
      draw() {
        D.eye(0, 5.4, 11.53, 0, 1.96, 0, 42);
        D.scenery(garden, garden, true);
        const t = reduced() ? 0 : s.elapsed;
        D.shadow(0, -2, 3.44, 0.97);
        D.toy(s.item, 0, 2.51, -2, 2.62, Math.sin(t) * 0.44, t);
        label(s.word, 480, 96, 39, solved ? '#b4fc4e' : '#fff', 300);
        picks.forEach((ch, i) => {
          const hint = ch === s.answer && (solved || hinted);
          const X = x(i), Z = 2.4;
          const [u, v] = D.project(X, 1.27, Z);
          D.shadow(X, Z, 2.12);
          D.cyl(X, 0.28, Z, 1.45, 0.56, 1.01, '#e66636');
          D.cyl(X, 0.59, Z, 1.54, 0.22, 1.54, '#ffaa5a');
          D.ball(X, 1.27, Z, 1.79, 1.75, 1.4, hint ? '#adf54b' : '#21b5ff');
          if (s.cursor === i) D.ring(X, 1.27, Z, 2.35, 2.26, 0.79, '#ffdd0a', 0, 0, -0.39);
          text(ch, u, v, 48);
          label(i + 1, u, v + 79, 22, s.cursor === i ? '#ffdf25' : '#fff', 53);
          if (hint) D.toy('bee', X, 2.68 + Math.sin(t * 4) * 0.09, Z, 1.01, 0, t * 18);
        });
      }
    };
  }
);

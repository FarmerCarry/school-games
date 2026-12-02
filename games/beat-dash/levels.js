/*
 * Beat Dash — hand-made levels. See engine.js for the character legend.
 * Rows are written top row first; the last row sits on the ground.
 * '|' is only a ruler: one group of 4 cells = one beat at normal speed.
 */
(function (root) {
  'use strict';
  var LV = [];
  function rx(s) { return s.replace(/~(\d+)(.)/g, function (_, n, c) { return c.repeat(+n); }); }

  // Rocket tunnel from hand-placed control points [[col, centreY], ...].
  // gap = free height, top = ceiling row. extras = [[col, row, char], ...]
  function tunnel(w, pts, gap, top, extras) {
    var grid = [], r, c, los = [], his = [];
    for (r = 0; r <= top; r++) { grid.push([]); for (c = 0; c < w; c++) grid[r].push('.'); }
    for (c = 0; c < w; c++) {
      var k = 0;
      while (k < pts.length - 2 && pts[k + 1][0] <= c) k++;
      var a = pts[k], b = pts[k + 1], t = Math.max(0, Math.min(1, (c - a[0]) / (b[0] - a[0])));
      var y = a[1] + (b[1] - a[1]) * t, g = typeof gap === 'function' ? gap(c) : gap;
      var lo = Math.round(y - g / 2), hi = Math.round(y + g / 2);
      for (r = 0; r < lo; r++) grid[r][c] = '#';
      for (r = Math.max(hi, 0); r <= top; r++) grid[r][c] = '#';
      los[c] = lo; his[c] = hi;
    }
    // extras: row may be a number, 'f' (on the floor), 'c' (under the ceiling) or 'f+2' style offsets
    (extras || []).forEach(function (e) {
      var row = e[1];
      if (typeof row === 'string') {
        var base = row[0] === 'f' ? los[e[0]] : row[0] === 'm' ? Math.floor((los[e[0]] + his[e[0]]) / 2) : his[e[0]] - 1;
        row = base + (row.length > 1 ? +row.slice(1) : 0);
      }
      grid[row][e[0]] = e[2];
    });
    var rows = [];
    for (r = top; r >= 0; r--) rows.push(grid[r].join(''));
    return rows;
  }

  /* ============================================ 0. FIRST SONG (very easy) */
  LV.push({
    id: 'first-song', name: 'أغنيتي الأولى', diff: 'سهل جدًا', face: 'starter', bpm: 128,
    // always played at 80% (an easy 102 bpm), and the difficulty slows it to 60% at most
    pace: 0.8, slowest: 0.75,
    flags: [0.15, 0.5, 0.75],
    theme: { bg1: '#160b4f', bg2: '#5c24bd', ground1: '#2e1582', ground2: '#12063a', line: '#3df2ff',
      block: '#211060', blockLine: '#3df2ff', spike: '#ff4fa3', accent: '#ffe14d', deco: '#ff5ad1' },
    song: { root: 60, scale: 'major', prog: [0, 3, 4, 0], chill: true },
    tutorial: [{ x: 18, text: 'اقفز الآن!' }, { x: 34, text: 'مرة أخرى!' }, { x: 50, text: 'اقفز فوق المكعب!' }],
    signs: [{ x: 9.8, y: 3.9, text: 'اضغط مسافة أو انقر لتقفز!', col: '#3df2ff' },
            { x: 80, y: 3.4, text: 'الأعلام تحفظ مكانك!', col: '#ffe14d' }],
    chunks: [
      // brisk intro (~2.6s) with glowing collectible star & first spike visible right at launch!
      ['~11.*~4.'],
      // the tutorial: a spike, another spike, a low block to hop onto
      ['..^~15.^~15.##~12.'],
      // single spikes four beats apart
      ['~18.^~15.^~13.'],
      // a star over a spike: jump on the beat to take it
      ['~10.*~21.',
       '~32.',
       '~10.^~21.'],
      // a long step to run along (the star sits on it), then a spike after it
      ['~13.*~30.',
       '~6.~16#~12.^~9.'],
      // two little steps with a rest between them
      ['..##~14.##~12.'],
      // finale, then a run-out to the gate
      ['..^~15.^~15.^~29.']
    ]
  });

  /* ================================================== 1. NEON STEPS (easy) */
  LV.push({
    id: 'neon-steps', name: 'درجات النيون', diff: 'سهل', face: 'easy', bpm: 135,
    flags: [0.15, 0.35, 0.55, 0.75],
    theme: { bg1: '#1a0b5e', bg2: '#3b1bb3', ground1: '#2a1a8a', ground2: '#150a4a', line: '#7cf3ff',
      block: '#150b45', blockLine: '#7cf3ff', spike: '#ff5ad1', accent: '#ff5ad1', deco: '#6b4dff' },
    song: { root: 57, scale: 'major', prog: [0, 4, 5, 3] },
    // The first level is for the youngest players: a long run-up, every jump from the ground
    // and on the beat with at least a quarter of a second to press, no double spikes, pads
    // that need no ring, and short enough (37 s) to clear in one go. Checked by
    // tools/tests/beat-dash-engine.test.mjs. The star on the high road is free; the other two
    // need the ring and a jump on top of the pyramid.
    // tutorial: the first three things to jump over (the game slows down and points at the
    // spot to press until the player has done all three once; see game.js "tutorial").
    tutorial: [{ x: 42, text: 'اقفز الآن!' }, { x: 54, text: 'مرة أخرى!' }, { x: 66, text: 'اقفز فوق المكعب!' }],
    signs: [{ x: 7, y: 3.6, text: 'اضغط مسافة أو انقر لتقفز!', col: '#7cf3ff' },
            { x: 152, y: 6.9, text: 'المنصة الصفراء تطيّرك لأعلى!', col: '#ffe14d' },
            { x: 153, y: 5.8, text: 'المس الحلقة واضغط لنجمة!', col: '#ffe14d' }],
    chunks: [
      // intro: a long run-up (about 5 s) to read the sign and get ready
      ['~40.'],
      // the tutorial: a spike, another spike, a low block to hop onto
      ['..^~11.^~11.~8#~14.'],
      // single spikes, two beats apart
      ['..^~7.^~7.^~13.'],
      // two steps up, then fall down
      ['~14.~6#~12.',
       '~6.~14#~12.'],
      // first jump pad onto a wall (it lands you on top by itself); tap the ring for a star
      ['~10.*~21.',
       '~32.',
       '~8.o~23.',
       '~32.',
       '~32.',
       '~10.~4#~18.',
       '~6.Y...~4#~8.^~9.'],
      // pyramid, two beats a step (jump at the top for a star)
      ['~18.*~17.',
       '~36.',
       '~36.',
       '~14.~8#~14.',
       '~6.~24#~6.'],
      // the pad takes you to a high road with a star (jump over the pad to stay low)
      ['~18.*~29.',
       '~9.~17#~22.',
       '~48.',
       '~6.Y~27.^~13.'],
      // finale, then a run-out to the gate
      ['..^~7.^~15.^~7.^~29.']
    ]
  });

  /* ================================================ 2. PULSE ROAD (normal) */
  LV.push({
    id: 'pulse-road', name: 'طريق النبض', diff: 'متوسط', face: 'normal', bpm: 150,
    // the difficulty slows this course to 70% at most (see BD.forgivingAt): no try on it was won
    // in November, most crashing on its first spikes, so it starts later and with single spikes
    slowest: 0.7,
    theme: { bg1: '#04264d', bg2: '#0b6aa8', ground1: '#0a4f86', ground2: '#032040', line: '#ffe14d',
      block: '#06223f', blockLine: '#ffe14d', spike: '#ff8a2a', accent: '#ffe14d', deco: '#1d8fd6' },
    song: { root: 55, scale: 'minor', prog: [0, 5, 2, 6] },
    signs: [{ x: 100, y: 5.5, text: 'أشواك في السقف؟ لا تقفز!', col: '#ffe14d' },
            { x: 152, y: 6.5, text: 'اضغط عند الحلقة الوردية لقفزة صغيرة', col: '#ff9be6' }],
    chunks: [
      ['~40.'],
      ['..^~11.^~11.^~7.^~7.^^~8.'],
      // steps with a spike on top
      ['~22.^~17.',
       '~16.~12#~12.',
       '~8.~20#~12.',
       '~4.~24#~6.^~5.'],
      // ceiling spikes tunnel
      ['~6.~24#~6.',
       '~6.~5v...~7v...~6v~6.',
       '~36.',
       '~36.'],
      // a pad onto a wall (it lifts the cube on top by itself), pink orb hops (or plain jumps)
      ['~48.',
       '~48.',
       '....|....|..##|....|....|....|.p..|....|..p.|....|....|....',
       '~10.##~36.',
       '~10.##~36.',
       '~7.Y..##~8.~4#.^^.~6#^^.~5#~6.'],
      // slab stepping stones over mini spikes
      ['~44.',
       '~14.==..==~24.',
       '~6.==..==~10.==..==~16.',
       '~4.~26,~4.,...,,~4.'],
      // speed up! (5 cells per beat)
      ['~70.',
       '3~69.',
       '~33.~5#~32.',
       '~7.^^^~7.^~4.^~9.~6#~4^~5.^^~8.^^^~10.'],
      // optional orb over a fast triple: tap it for a star
      ['~40.',
       '~10.*~29.',
       '~40.',
       '~7.o~32.',
       '~40.',
       '~7.^^^~12.^^~8.^~4.^..'],
      // slow down
      ['~32.',
       '2~31.',
       '~14.~10#~8.',
       '~10.##..^~11.^~5.'],
      // tap the ring to take the high road (with a star)
      ['~16.^...*~4.^~22.',
       '~11.~20#~17.',
       '~8.o~39.',
       '~48.',
       '~8.^~5.^^~6.^~5.^^~18.'],
      // orb staircase up to a tower
      ['~40.',
       '~7.o~32.',
       '~12.~12#~16.',
       '~5.o~6.~12#~16.',
       '~12.~12#~16.',
       '~4.~8^~12#~10.^~5.'],
      // pink hops with the last star
      ['~40.',
       '~18.*~21.',
       '~40.',
       '....|..p.|....|..p.|....|..p.|....|....|....|....',
       '~40.',
       '..###~5^###~5^###~5^~4#~10.'],
      // finale
      ['..^...^...^^~6.^...^^~6.~6#~6.^...^^~24.']
    ]
  });

  /* =============================================== 3. GRAVITY JAM (hard) */
  var CEIL = '~48#';
  LV.push({
    id: 'gravity-jam', name: 'الجاذبية المقلوبة', diff: 'صعب', face: 'hard', bpm: 140,
    slowest: 0.8, // the difficulty slows this course to 80% at most (see BD.forgivingAt)
    theme: { bg1: '#3a0a2e', bg2: '#8a1a4a', ground1: '#6a1240', ground2: '#2a0418', line: '#5dffb0',
      block: '#2a0620', blockLine: '#5dffb0', spike: '#ffe14d', accent: '#5dffb0', deco: '#c02a6e' },
    song: { root: 58, scale: 'minor', prog: [0, 3, 4, 3] },
    signs: [{ x: 58, y: 3.4, text: 'البوابة البرتقالية = امشِ على السقف!', col: '#ffb300' },
            { x: 116, y: 3.4, text: 'المنصات والحلقات الزرقاء تقلبك أيضًا!', col: '#4dc3ff' }],
    chunks: [
      ['~20.'],
      ['~14.##~24.',
       '..^~7.~6#..^^~6.^...^~9.'],
      // first gravity corridor
      [CEIL,
       '~10.v~7.vv~10.v~17.',
       '~34.N~13.',
       '~48.',
       '~48.',
       '..G~45.',
       '~42.^...^^'],
      // blue pads
      [CEIL,
       '~14.v~5.v...*~5.B~17.',
       '~48.',
       '~48.',
       '~48.',
       '~48.',
       '~6.B~31.^~9.'],
      // blue orb zigzag
      [CEIL,
       '~17.~8v~23.',
       '~48.',
       '~13.b~34.',
       '~6.b~41.',
       '~48.',
       '~8.~6^~16.^~7.^^~8.'],
      // flip flop with blocks
      [CEIL,
       '~10.~4#~20.v~13.',
       '~22.N~25.',
       '~48.',
       '~48.',
       '..G~27.G~17.',
       '~14.^~11.##~20.'],
      [CEIL,
       '~6.vv~26.v~13.',
       '~14.N~15.G~17.',
       '~48.',
       '~48.',
       '~48.',
       '~22.^~25.'],
      // blue orb chain with a star on the ground under the ceiling spikes
      [CEIL,
       '~8.~16v~24.',
       '~48.',
       '~4.b~43.',
       '~48.',
       '~22.*~25.',
       'N~13.^~11.^~7.^~13.'],
      // cube bit
      ['~22.##~24.',
       '~14.~10#~24.',
       '..^...~18#..^^~6.^...^~9.'],
      // double portals frenzy
      [CEIL,
       '~6.v~15.v~15.v~9.',
       '~10.N~15.N~21.',
       '~48.',
       '~48.',
       'G~13.G~15.G~11.N~5.',
       '~18.^~27.^.'],
      // last star: optional blue orb up to the ceiling
      [CEIL,
       '~14.*~7.B~25.',
       '~48.',
       '~48.',
       '~6.b~41.',
       '~48.',
       '~6.^~7.^^~10.^~7.^^~12.'],
      ['..^~7.^^~6.^...^~33.']
    ]
  });

  /* =============================================== 4. ROCKET RAVE (harder) */
  LV.push({
    id: 'rocket-rave', name: 'حفلة الصواريخ', diff: 'أصعب', face: 'harder', bpm: 160,
    slowest: 0.8, // the difficulty slows this course to 80% at most (see BD.forgivingAt)
    theme: { bg1: '#0a1f14', bg2: '#127a4a', ground1: '#0f5a36', ground2: '#03200f', line: '#ff5ad1',
      block: '#06261a', blockLine: '#ff5ad1', spike: '#ffe14d', accent: '#ff5ad1', deco: '#1fae6a' },
    song: { root: 57, scale: 'dorian', prog: [0, 6, 3, 4] },
    signs: [{ x: 52, y: 4.6, text: 'صاروخ! اضغط مطولًا لتطير، واترك لتنزل', col: '#ff9be6' }],
    chunks: [
      ['~20.'],
      // cube warm-up
      ['~48.',
       '~14.o~33.',
       '~48.',
       '~10.##~18.##~16.',
       '..^...^^..##~8^~6.~6#..^...^^~8.'],
      // rocket 1: a friendly wavy tunnel
      tunnel(136, [[0, 2.5], [10, 2.5], [22, 4.5], [34, 4.5], [46, 2.5], [56, 2.5], [70, 5.5], [80, 5.5], [94, 3], [104, 3], [116, 5], [124, 2.5], [136, 2.5]], 6, 9,
        [[2, 1, 'R'], [26, 'c', '*'], [60, 'f', '^'], [61, 'f', '^'], [88, 'c', 'v'], [89, 'c', 'v'], [130, 1, 'C'], [130, 4, 'C']]),
      // cube with speed
      ['~56.',
       '~26.o~29.',
       '~56.',
       '~56.',
       '~18.~6#~32.',
       '..^...Y...^~7.~6#.~6^~7.^~7.^^~8.'],
      ['~50.',
       '3~49.',
       '~13.~5#~32.',
       '~7.^^^~12.^^~8.^^^~15.'],
      ['~24.',
       '2~23.',
       '~24.',
       '~6.^~7.^^~8.'],
      // rocket 2: tighter, with spikes
      tunnel(156, [[0, 2.5], [8, 2.5], [18, 5], [28, 5], [38, 2.5], [46, 2.5], [56, 6], [64, 6], [74, 3], [82, 3], [92, 6], [100, 6], [112, 3.5], [120, 5.5], [130, 3.5], [140, 3.5], [148, 2.5], [156, 2.5]],
        function (c) { return c < 12 || c > 144 ? 6 : 5; }, 9,
        [[2, 1, 'R'], [42, 'f', '^'], [43, 'f', '^'], [52, 'c', 'v'], [53, 'c', 'v'], [67, 'f', '^'], [86, 'c', 'v'], [96, 'c', '*'], [104, 'f', '^'], [105, 'f', '^'], [150, 1, 'C'], [150, 4, 'C']]),
      ['~8.'],
      // cube finale (tap the second ring for the last star)
      ['~23.*~36.',
       '~21.o~38.',
       '~60.',
       '~60.',
       '~19.o~40.',
       '~60.',
       '~60.',
       '~12.~4#~8.~10#~26.',
       '..^...^^..~6#..~6^~10#~4.^...^...^^~12.']
    ]
  });

  /* ================================================ 5. STAR STORM (insane) */
  LV.push({
    id: 'star-storm', name: 'عاصفة النجوم', diff: 'جنوني', face: 'insane', bpm: 170,
    slowest: 0.8, // the difficulty slows this course to 80% at most (see BD.forgivingAt)
    theme: { bg1: '#12002e', bg2: '#4a00a8', ground1: '#3a0a8a', ground2: '#10002a', line: '#ffdd00',
      block: '#140033', blockLine: '#00f0ff', spike: '#ff3b8d', accent: '#ffdd00', deco: '#7a2cff' },
    song: { root: 60, scale: 'minor', prog: [0, 5, 3, 4] },
    signs: [{ x: 176, y: 5, text: 'صاروخ مقلوب: التحكم ينعكس!', col: '#ffb300' }],
    chunks: [
      ['~20.'],
      // fast rhythm
      ['~26.##~24.',
       '..^...^^~6.^~7.~6#..^^~6.^...^...^^~4.'],
      // pad onto a tower; the ring above is a detour to a star
      ['~10.*~37.',
       '~48.',
       '~8.o~39.',
       '~48.',
       '~10.~12#~26.',
       '~10.~12#~26.',
       '~6.Y.^^~12#...^^~7.^~7.^^~4.'],
      // gravity cube
      [CEIL,
       '~10.v~7.vv~6.v~21.',
       '~34.N~13.',
       '~48.',
       '~30.b~17.',
       '..G~45.',
       '~18.^~19.^^~8.'],
      // gravity rocket
      tunnel(132, [[0, 3], [10, 3], [20, 5], [30, 5], [40, 3], [50, 3], [60, 5], [70, 5], [80, 3], [90, 3], [100, 5], [112, 4], [124, 3], [132, 3]], 6, 9,
        [[2, 1, 'R'], [34, 3, 'G'], [34, 6, 'G'], [66, 'c', '*'], [86, 1, 'N'], [86, 4, 'N'], [48, 'f', '^'], [49, 'f', '^'], [96, 'c', 'v'], [97, 'c', 'v'], [126, 1, 'C'], [126, 4, 'C']]),
      // very fast!
      ['~60.',
       '4~59.',
       '~60.',
       '~8.^~5.^^~10.^~5.^^^~9.^^~14.'],
      ['~16.',
       '2~15.',
       '~16.',
       '~16.'],
      // flip corridor: blue pads and blue rings
      [CEIL,
       '~10.v~5.vv~12.B~17.',
       '~48.',
       '~48.',
       '~48.',
       '~48.',
       '~6.B~31.^~9.'],
      [CEIL,
       '~17.~8v~23.',
       '~48.',
       '~13.b~34.',
       '~6.b~41.',
       '~48.',
       '~8.~6^~16.^~7.^^~8.'],
      // last climb (jump at the top for the last star)
      ['~22.*~25.',
       '~48.',
       '~48.',
       '~16.~12#~20.',
       '~12.~16#~20.',
       '~8.~20#~20.',
       '~4.~24#~10.^~9.'],
      ['..^...^^~6.^...^^~36.']
    ]
  });

  LV.forEach(function (lv) { lv.chunks = lv.chunks.map(function (ch) { return ch.map(rx); }); });
  root.BD_LEVELS = LV;
})(typeof window !== 'undefined' ? window : globalThis);

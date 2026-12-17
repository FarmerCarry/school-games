/* قفزة الإيقاع — the chunk library (one beat = 4 cells) and the six songs built from it.
 * The endless remix draws chunks from GROUPS by difficulty. tools/tests/beat-dash-engine.test.mjs
 * proves every chunk and every song can be cleared. */
(function (root) {
  'use strict';
  var LIB = {
    run4: ['....', '===='],
    run8: ['........', '========'],
    // easy
    thorn: ['..^.', '===='],
    thornL: ['^...', '===='],
    block: ['..#.', '===='],
    wall2: ['..##', '===='],
    pit2: ['....', '=..='],
    pad: ['.Y......', '========'],
    small: ['.,..', '===='],
    // medium
    thorn2: ['..^^', '===='],
    pit3: ['........', '==...==='],
    stairs: ['......##', '...#####', '========'],
    steps: ['....##..', '..####..', '========'],
    padWall: ['......##', '......##', '.Y....##', '========'],
    ringPit: ['....o...', '........', '........', '=......='],
    bridge: ['..####..', '==....=='],
    duck: ['vvvv', '....', '===='],
    thornBlock: ['...#^...', '========'],
    // hard
    thorn3: ['.^^^', '===='],
    island: ['....#...', '==.....='],
    ringRing: ['...o....o...', '............', '............', '==.........='],
    padHigh: ['.....###....', '............', '.Y.^^^^^^...', '============'],
    tower: ['........##..', '.....#####..', '..########..', '============'],
    roof: ['....vvvv....', '............', '............', '..##....##..', '============'],
    // balloon parts (hold to float); always G ... J
    gIn: ['........', '........', '........', '........', '........', '........', '........', '........', 'G.......', '========'],
    gGate: ['....##..', '....##..', '....##..', '........', '........', '........', '....##..', '....##..', '....##..', '========'],
    gLow: ['....##..', '....##..', '....##..', '....##..', '....##..', '........', '........', '........', '........', '========'],
    gHigh: ['........', '........', '........', '........', '....##..', '....##..', '....##..', '....##..', '....##..', '========'],
    gWave: ['.##..........##.', '.##..........##.', '.##..........##.', '.##..........##.', '.......##.......', '.......##.......', '.......##.......', '.......##.......', '.......##.......', '================'],
    gOut: ['........', '........', '........', '........', '........', '........', '........', '........', 'J.......', '========']
  };
  var GROUPS = [
    ['thorn', 'thornL', 'block', 'wall2', 'pit2', 'pad', 'small'],
    ['thorn2', 'pit3', 'stairs', 'steps', 'padWall', 'ringPit', 'bridge', 'duck', 'thornBlock'],
    ['thorn3', 'island', 'ringRing', 'padHigh', 'tower', 'roof'],
    ['thorn3', 'ringRing', 'padHigh', 'roof']
  ];
  // c = a hidden note: three per song, each a little off the easy path
  var LEVELS = [
    { id: 'first-jump', name: 'أول قفزة', diff: 'سهل جدًا', speed: 0, colors: ['#3b1d8f', '#ff4fd8', '#38f0ff'],
      parts: ['run8', 'thorn', 'run8', 'run4', 'thorn', 'run8', 'block', 'run8', ['..c.', '....', '..#.', '===='], 'run8', 'pit2', 'run8',
        'thorn', 'run8', 'pad', 'run4', 'thornL', 'run8', ['....', '..c.', '....', '....', '.Y..', '===='], 'run8', 'wall2', 'run8', 'small', 'run4',
        'thorn', 'run8', 'block', 'run4', 'pit2', 'run8', ['..c.', '....', '..^.', '===='], 'run8', 'thorn', 'run4', 'thorn', 'run8'] },
    { id: 'neon-steps', name: 'درجات النيون', diff: 'سهل', speed: 1, colors: ['#10215c', '#38f0ff', '#ffd23f'],
      parts: ['run8', 'thorn', 'run4', 'block', 'run4', 'stairs', 'run8', 'thorn2', 'run4', 'pit2', 'run4', ['......c.', '......##', '...#####', '========'], 'run8',
        'steps', 'run4', 'thorn', 'run4', 'padWall', 'run8', 'bridge', 'run4', 'thornBlock', 'run8', ['..c.', '....', '..^^', '===='], 'run4',
        'pit3', 'run4', 'block', 'run4', 'wall2', 'run8', 'stairs', 'run4', 'thorn2', 'run4', ['....c...', '........', '==...==='], 'run8', 'thorn', 'run8'] },
    { id: 'pulse-road', name: 'طريق النبض', diff: 'متوسط', speed: 1, colors: ['#2a0b4a', '#ff8a3d', '#ff4fd8'],
      parts: ['run8', 'thorn2', 'run4', 'ringPit', 'run4', 'pit3', 'run4', 'duck', 'run4', 'thorn', 'run4', ['....o...', '....c...', '........', '=......='], 'run8',
        '3', 'thornBlock', 'run4', 'steps', 'run4', 'thorn2', 'run4', 'island', 'run4', 'padWall', 'run8', 'duck', 'run4', 'thorn2', 'run4',
        ['.....c......', '.....###....', '............', '.Y.^^^^^^...', '============'], 'run8', '2', 'ringPit', 'run4', 'bridge', 'run4', 'thorn3', 'run4', 'pit3', 'run4',
        ['vv..', '..c.', '....', '===='], 'run8', 'thorn', 'run8'] },
    { id: 'balloon-jam', name: 'حفلة المنطاد', diff: 'متوسط', speed: 1, colors: ['#08304a', '#4be08a', '#ffd23f'],
      parts: ['run8', 'thorn', 'run4', 'block', 'run4', 'gIn', 'gGate', 'gLow', 'gHigh', ['........', '........', '........', '........', '........', '........', '....c...', '........', '........', '========'], 'gGate', 'gOut', 'run8',
        'thorn2', 'run4', 'pit3', 'run4', 'stairs', 'run8', 'gIn', 'gWave', 'gGate', 'gHigh', 'gLow',
        ['....##..', '....##..', '....##..', '....##..', '....##..', '........', '........', '........', '....c...', '========'], 'gOut', 'run8',
        'thorn', 'run4', 'ringPit', 'run4', ['..c.', '....', '..##', '===='], 'run8', 'thorn2', 'run8'] },
    { id: 'rocket-rave', name: 'حفلة الصواريخ', diff: 'صعب', speed: 2, colors: ['#1a0838', '#ff4f8f', '#38f0ff'],
      parts: ['run8', 'thorn', 'run4', 'thorn2', 'run4', 'island', 'run4', 'ringRing', 'run4', 'duck', 'run4', 'tower', 'run4', ['..c.', '....', '..^^', '===='], 'run8',
        'gIn', 'gGate', 'gWave', ['........', '........', '........', '....c...', '....##..', '....##..', '....##..', '....##..', '....##..', '========'], 'gLow', 'gOut', 'run4',
        'padHigh', 'run4', 'roof', 'run4', 'thorn3', 'run4', 'pit3', 'run4', 'thornBlock', 'run4', 'ringPit', 'run4',
        ['.......c....', '....o.......', '............', '............', '==.........='], 'run8', 'thorn2', 'run8'] },
    { id: 'star-storm', name: 'عاصفة النجوم', diff: 'جنوني', speed: 2, colors: ['#05051f', '#ffd23f', '#b44dff'],
      parts: ['run8', 'thorn3', 'run4', 'ringRing', 'run4', 'tower', 'run4', 'roof', 'run4', '4', 'thorn2', 'run4', 'island', 'run4', ['....', '..c.', '..^^', '===='], 'run4',
        'padHigh', 'run4', 'duck', 'run4', 'thorn3', 'run4', '3', 'gIn', 'gWave', 'gGate', 'gWave', ['....##..', '....##..', '....##..', '....##..', '....##..', '........', '........', '........', '....c...', '========'], 'gHigh', 'gOut', 'run4',
        '4', 'ringPit', 'run4', 'thorn3', 'run4', 'tower', 'run4', 'island', 'run4', ['....vvvv....', '......c.....', '............', '..##....##..', '============'], 'run4', 'thorn2', 'run8'] }
  ];
  // '1'..'4' as a part is a speed portal on its own
  ['1', '2', '3', '4'].forEach(function (d) { LIB[d] = ['....', '.' + d + '..', '....', '====']; });
  var out = { LIB: LIB, GROUPS: GROUPS, LEVELS: LEVELS };
  if (typeof module !== 'undefined' && module.exports) module.exports = out;
  else root.BD_LEVELS = out;
})(this);

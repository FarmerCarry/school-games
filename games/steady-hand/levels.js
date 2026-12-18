/* سلك الشرارة — the wires: five worlds of six, each one screen long, from the right of the
 * picture (the spark's start) to the sleeping lamp on the left. Picture 1280×720, top bar 92.
 *   w      half-width of the tube before the difficulty dial scales it
 *   p      points of the centre line; line: 1 joins straight legs with round corners
 *   gates  [where 0..1, side ±1, seconds per cycle, phase, open share]
 *   orbs   [where 0..1, seconds per swing, phase]
 *   pulse  [from, to, how far the walls breathe in, seconds per breath, phase]
 * Three bolts are placed on every wire by the engine. */
(function (root) {
  'use strict';
  var SH = root.SH = root.SH || {};

  function wave(y0, amp, waves, x0, x1) {
    var out = [], n = 14;
    x0 = x0 || 1170; x1 = x1 || 110;
    for (var i = 0; i <= n; i++) out.push([Math.round(x0 + (x1 - x0) * i / n), Math.round(y0 + amp * Math.sin(i / n * waves * Math.PI * 2))]);
    return out;
  }
  var STRAIGHT = [[1170, 420], [880, 395], [590, 440], [300, 400], [110, 420]];
  var HILL = [[1170, 590], [960, 575], [790, 330], [500, 330], [330, 575], [110, 590]];
  var BACK = [[1150, 235], [570, 235], [295, 290], [210, 420], [295, 550], [570, 605], [1150, 605]];
  var ZIG = [[1170, 300], [910, 585], [650, 255], [390, 585], [110, 320]];
  var SQUARES = [[1150, 630], [1150, 255], [810, 255], [810, 560], [470, 560], [470, 255], [130, 255], [130, 630]];
  var SNAKE = [[1170, 200], [300, 200], [300, 410], [980, 410], [980, 620], [110, 620]];

  SH.WORLDS = [
    { name: 'البداية', color: '#3df0ff', deep: '#0b6cff', bg0: '#0b1748', bg1: '#140a3a' },
    { name: 'التعرّج', color: '#8dff5a', deep: '#14b85a', bg0: '#082e33', bg1: '#0c1a3c' },
    { name: 'البوابات', color: '#ffb02e', deep: '#ff5a2e', bg0: '#2e1236', bg1: '#140c34' },
    { name: 'الكرات', color: '#ff6b9d', deep: '#c81d77', bg0: '#2d0c2e', bg1: '#120d3b' },
    { name: 'النبض', color: '#c59bff', deep: '#7a4dff', bg0: '#1a0b3b', bg1: '#081838' }
  ];
  SH.PER = 6;
  SH.LEVELS = [
    // البداية: wide, gentle wires to learn on
    { name: 'أول سلك', w: 64, p: [[1170, 410], [930, 370], [650, 440], [380, 380], [110, 410]] },
    { name: 'التلّة', w: 60, p: HILL },
    { name: 'الرجوع', w: 58, p: BACK },
    { name: 'الموجة', w: 56, p: wave(410, 150, 2) },
    { name: 'الدرج', w: 54, line: 1, round: 120, p: [[1170, 220], [860, 220], [700, 410], [520, 410], [380, 600], [110, 600]] },
    { name: 'الأفعى', w: 52, line: 1, round: 100, p: SNAKE },
    // التعرّج: straight legs and sharp corners
    { name: 'زيكزاك', w: 50, line: 1, p: ZIG },
    { name: 'المربعات', w: 48, line: 1, p: SQUARES },
    { name: 'السلّم', w: 46, line: 1, round: 70, p: [[1170, 185], [980, 185], [980, 335], [780, 335], [780, 485], [580, 485], [580, 630], [110, 630]] },
    { name: 'البرق', w: 46, line: 1, round: 90, p: [[1170, 195], [640, 195], [790, 420], [380, 420], [530, 640], [110, 640]] },
    { name: 'الحرف', w: 45, line: 1, p: [[1170, 400], [950, 400], [950, 200], [650, 200], [650, 620], [360, 620], [360, 400], [110, 400]] },
    { name: 'العاصفة', w: 44, line: 1, round: 80, p: [[1170, 215], [950, 600], [760, 215], [620, 470], [480, 215], [270, 600], [110, 390]] },
    // البوابات: bars slide across the tube; wait for the gap
    { name: 'البوابة', w: 54, p: STRAIGHT, gates: [[0.5, 1, 3.0, 0, 0.55]] },
    { name: 'بابان', w: 52, p: [[1170, 590], [930, 545], [650, 345], [380, 295], [110, 250]], gates: [[0.33, -1, 3, 0.3, 0.5], [0.7, 1, 3, 0.75, 0.5]] },
    { name: 'الممرّ', w: 50, p: BACK, gates: [[0.22, 1, 2.8, 0.1, 0.5], [0.8, -1, 2.8, 0.6, 0.5]] },
    { name: 'الأسنان', w: 48, line: 1, p: [[1170, 250], [650, 250], [650, 590], [110, 590]], gates: [[0.2, 1, 2.6, 0, 0.5], [0.52, -1, 2.6, 0.5, 0.5], [0.82, 1, 2.6, 0.2, 0.5]] },
    { name: 'الحرّاس', w: 48, p: wave(410, 140, 2), gates: [[0.28, 1, 2.6, 0.2, 0.5], [0.6, -1, 2.6, 0.7, 0.5], [0.88, 1, 2.4, 0.4, 0.5]] },
    { name: 'القلعة', w: 46, line: 1, p: SQUARES, gates: [[0.16, 1, 2.6, 0, 0.5], [0.42, -1, 2.6, 0.4, 0.5], [0.62, 1, 2.6, 0.8, 0.5], [0.86, -1, 2.4, 0.3, 0.5]] },
    // الكرات: shock orbs swing across the tube; slip past on the other side
    { name: 'الكرة', w: 58, p: STRAIGHT, orbs: [[0.5, 3.2, 0]] },
    { name: 'كرتان', w: 56, p: HILL, orbs: [[0.36, 3, 0.25], [0.66, 3, 0.75]] },
    { name: 'الدوّامة', w: 54, p: BACK, orbs: [[0.22, 2.8, 0], [0.5, 2.8, 0.5], [0.8, 2.6, 0.2]] },
    { name: 'الزوايا', w: 52, line: 1, p: ZIG, orbs: [[0.13, 2.6, 0], [0.5, 2.6, 0.4], [0.87, 2.6, 0.7]] },
    { name: 'المطر', w: 52, p: wave(410, 130, 1.5), orbs: [[0.18, 2.6, 0], [0.4, 2.6, 0.3], [0.62, 2.4, 0.6], [0.84, 2.4, 0.1]] },
    { name: 'كرات وبوابات', w: 50, line: 1, round: 100, p: SNAKE, orbs: [[0.15, 2.6, 0], [0.55, 2.6, 0.5]], gates: [[0.35, 1, 2.6, 0.3, 0.5], [0.85, -1, 2.6, 0.6, 0.5]] },
    // النبض: walls that breathe in and out, then everything at once
    { name: 'النفَس', w: 58, p: STRAIGHT, pulse: [[0.32, 0.68, 0.45, 2.6, 0]] },
    { name: 'القلب', w: 56, p: HILL, pulse: [[0.15, 0.4, 0.5, 2.4, 0], [0.6, 0.85, 0.5, 2.4, 0.5]] },
    { name: 'الموج', w: 54, p: wave(410, 140, 2), pulse: [[0.1, 0.3, 0.5, 2.2, 0.2], [0.7, 0.9, 0.5, 2.2, 0.7]], orbs: [[0.5, 2.8, 0]] },
    { name: 'المضخّة', w: 52, line: 1, p: ZIG, pulse: [[0.05, 0.3, 0.5, 2.2, 0], [0.7, 0.95, 0.5, 2.2, 0.5]], gates: [[0.5, 1, 2.6, 0.2, 0.5]] },
    { name: 'المتاهة', w: 50, line: 1, p: SQUARES, pulse: [[0.04, 0.2, 0.5, 2.2, 0], [0.75, 0.95, 0.5, 2.2, 0.4]], orbs: [[0.33, 2.6, 0.3]], gates: [[0.55, -1, 2.6, 0.5, 0.5]] },
    { name: 'المصباح الكبير', w: 50, line: 1, round: 100, p: SNAKE, pulse: [[0.03, 0.14, 0.45, 2.2, 0]], orbs: [[0.28, 2.6, 0.2], [0.7, 2.6, 0.6]], gates: [[0.48, -1, 2.6, 0.1, 0.5], [0.9, 1, 2.4, 0.6, 0.5]] }
  ];
})(typeof globalThis !== 'undefined' ? globalThis : this);

/* القلم السحري — the rules, with no drawing and no page: a monster truck on a sheet of
 * paper, lines drawn with three crayons (bridge, turbo, bounce), 24 levels in three worlds,
 * stars, ink, trucks and the save. One rigid truck body with five round colliders (two wheels,
 * three for the body) against line segments, a few small steps per frame. Every level comes
 * with a drawing that solves it (the hint, and the tests run it). y points down. UMD. */
(function (root) {
  'use strict';
  var MC = {};
  var M = Math;
  var W = 32, H = 18, G = 26, STEPS = 4, SR = 0.14;
  var DRIVE = 7.5, TURBO = 16, BOUNCE_V = 15, MAXV = 32;
  MC.W = W; MC.H = H; MC.G = G; MC.SR = SR; MC.DRIVE = DRIVE;

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  MC.clamp = clamp;

  /* ------------------------------------------------------------ crayons and trucks */
  MC.CRAYONS = [
    { id: 0, key: '1', name: 'جسر', color: '#2f80ed', light: '#9cc8ff', tip: 'خط صلب تمشي عليه الشاحنة' },
    { id: 1, key: '2', name: 'تيربو', color: '#ff7a1a', light: '#ffd08a', tip: 'خط يدفع الشاحنة بسرعة كبيرة' },
    { id: 2, key: '3', name: 'نابض', color: '#21c063', light: '#a6f0c2', tip: 'خط يقذف الشاحنة إلى الأعلى' }
  ];
  MC.TRUCKS = [
    { id: 0, name: 'الصاروخ الأحمر', body: '#ff3b4e', cab: '#ff8a7a', trim: '#ffd23f', need: 0 },
    { id: 1, name: 'الموجة الزرقاء', body: '#1e96fc', cab: '#7fd0ff', trim: '#ffffff', need: 4 },
    { id: 2, name: 'النحلة', body: '#ffc300', cab: '#ffe38a', trim: '#3a2a10', need: 9 },
    { id: 3, name: 'الضفدع', body: '#38c958', cab: '#a5f0a0', trim: '#ffe14d', need: 15 },
    { id: 4, name: 'الحلوى', body: '#ff5ca8', cab: '#ffb3d6', trim: '#48e0e7', need: 24 },
    { id: 5, name: 'المجرّة', body: '#7b4dff', cab: '#b9a3ff', trim: '#2df5ff', need: 34 },
    { id: 6, name: 'الحمار الوحشي', body: '#f4f4f4', cab: '#ffffff', trim: '#222222', need: 46 },
    { id: 7, name: 'التنين الذهبي', body: '#e8a800', cab: '#ffd75e', trim: '#c2185b', need: 60 }
  ];
  MC.WORLDS = [
    { id: 0, name: 'مرج الكرّاسة', paper: '#fffdf4', line: '#c9e3ff', ground: '#7ccf62', dirt: '#b9875a', sky: '#e8f7ff', g: 1 },
    { id: 1, name: 'وادي الحلوى', paper: '#fff6fb', line: '#ffd3e8', ground: '#ff8fc0', dirt: '#b46a9a', sky: '#fff0f8', g: 1 },
    { id: 2, name: 'سطح القمر', paper: '#f3f1ff', line: '#d9d3ff', ground: '#9aa3c7', dirt: '#626a91', sky: '#1d1b3a', g: 0.62 }
  ];

  /* ------------------------------------------------------------ levels
   * g: ground lines [x, y, x, y, ...], filled down to the bottom of the page; a line that
   * starts with 'c' is a closed block (filled inside). s: spike lines. pads: pre-drawn crayon
   * lines {k, p}. movers: floating bars {x, y, len, dx, dy, T}. fans: [x, y, w, h, push].
   * no: rectangles where crayons do not draw. sol: a drawing that wins with all 3 stars.
   * crayons: how many crayons the level offers (1: bridge, 2: +turbo, 3: +bounce). */
  var L = [
    // ---------------- world 1: bridges, then the turbo crayon
    { name: 'الجسر الأول', crayons: 1, start: [3, 11.4], flag: [28.5, 12],
      g: [[0, 12, 12, 12], [18, 12, 32, 12]], stars: [[14, 10.6], [16, 10.6], [24, 10.6]],
      sol: [{ k: 0, p: [11.4, 12, 18.6, 12] }], tip: 'ارسم خطًّا فوق الحفرة ثم اضغط انطلق!' },
    { name: 'الجسر المائل', crayons: 1, start: [3, 7.4], flag: [28.5, 14],
      g: [[0, 8, 10, 8], [20, 14, 32, 14]], stars: [[13, 8.7], [17, 11], [24, 12.6]],
      sol: [{ k: 0, p: [9.4, 8, 14, 10, 20.6, 14] }], tip: 'الخط المائل ينزل بالشاحنة بلطف.' },
    { name: 'الدرجة', crayons: 1, start: [3, 13.4], flag: [28.5, 9],
      g: [[0, 14, 14, 14, 14, 9, 32, 9]], stars: [[9, 12.6], [12.6, 10.3], [22, 7.6]],
      sol: [{ k: 0, p: [6.5, 14, 14.2, 9] }], tip: 'الشاحنة لا تصعد الحائط… ارسم منحدرًا!' },
    { name: 'الحفرتان', crayons: 1, start: [3, 11.4], flag: [29, 12],
      g: [[0, 12, 8, 12], [13, 12, 18, 12], [23, 12, 32, 12]], stars: [[10.5, 10.6], [15.5, 10.6], [20.5, 10.6]],
      sol: [{ k: 0, p: [7.4, 12, 13.6, 12] }, { k: 0, p: [17.4, 12, 23.6, 12] }] },
    { name: 'الوادي العميق', crayons: 1, start: [3, 9.4], flag: [29, 10],
      g: [[0, 10, 9, 10, 11, 16, 21, 16, 23, 10, 32, 10]], stars: [[12, 8.6], [16, 8.6], [20, 8.6]],
      sol: [{ k: 0, p: [8.4, 10, 16, 10, 23.6, 10] }], tip: 'جسر طويل… أو انزل واصعد إن استطعت!' },
    { name: 'تيربو!', crayons: 2, start: [3, 11.4], flag: [29, 12],
      g: [[0, 12, 12, 12, 14, 10.8], [22, 12, 32, 12]], stars: [[15.5, 9], [18.5, 9], [25, 10.8]],
      sol: [{ k: 1, p: [5, 12, 11.8, 12] }], tip: 'خط التيربو البرتقالي يقذف الشاحنة فوق الحفرة!' },
    { name: 'التلّة العالية', crayons: 2, start: [3, 13.4], flag: [29, 9],
      g: [[0, 14, 10, 14, 17, 8, 21, 8], [23.5, 9, 32, 9]], stars: [[12, 11], [17.5, 6.3], [22.5, 4.6]],
      sol: [{ k: 1, p: [4.5, 14, 10, 14] }] },
    { name: 'القفزة الكبرى', crayons: 2, start: [3, 9.4], flag: [29.5, 13],
      g: [[0, 10, 9, 10, 11, 9], [21, 13, 32, 13]], stars: [[12.5, 7.6], [15, 8.6], [23, 11.6]],
      sol: [{ k: 1, p: [4.5, 10, 9, 10] }] },
    // ---------------- world 2: the bounce crayon, spikes, pads already drawn
    { name: 'النابض', crayons: 3, start: [3, 11.4], flag: [29, 8.5],
      g: [[0, 12, 15, 12, 15, 8.5, 32, 8.5]], stars: [[11.5, 8], [14.8, 5.8], [22, 6.8]],
      sol: [{ k: 2, p: [10.5, 12, 13, 12] }], tip: 'الخط الأخضر يقفز بالشاحنة إلى الأعلى!' },
    { name: 'حذار الأشواك', crayons: 3, start: [3, 11.4], flag: [29, 12],
      g: [[0, 12, 11, 12, 11, 14, 21, 14, 21, 12, 32, 12]], s: [[11.2, 13.9, 20.8, 13.9]], stars: [[13, 10.6], [16, 10.6], [19, 10.6]],
      sol: [{ k: 0, p: [10.4, 12, 21.6, 12] }], tip: 'لا تلمس الأشواك الحمراء!' },
    { name: 'السلّم', crayons: 3, start: [3, 13.4], flag: [29, 5],
      g: [[0, 14, 12, 14, 12, 10, 20, 10, 20, 6, 32, 6]], stars: [[11, 9], [19, 5.4], [24, 3.4]],
      sol: [{ k: 2, p: [8.5, 14, 11.6, 14] }, { k: 2, p: [16.5, 10, 19.6, 10] }] },
    { name: 'بركة الحلوى', crayons: 3, start: [3, 9.4], flag: [29, 10],
      g: [[0, 10, 8, 10, 8, 16, 21, 16, 21, 10, 32, 10]], s: [[8.2, 15.8, 20.8, 15.8]], stars: [[11.5, 10], [15.9, 8], [19, 7]],
      pads: [{ k: 2, p: [13.5, 13, 16.5, 13] }],
      sol: [{ k: 0, p: [7.4, 10, 13.6, 13] }], tip: 'انزل بجسر إلى النابض الأخضر.' },
    { name: 'النفق', crayons: 3, start: [3, 11.4], flag: [29, 12],
      g: [[0, 12, 10, 12], [22, 12, 32, 12], ['c', 12, 0, 20, 0, 20, 8, 12, 8]], s: [[12.2, 8.1, 19.8, 8.1]], stars: [[12, 10.6], [16, 10.6], [20, 10.6]],
      sol: [{ k: 0, p: [9.4, 12, 22.6, 12] }], tip: 'السقف فيه أشواك، فلا تقفز عاليًا!' },
    { name: 'الحائط', crayons: 3, start: [3, 13.4], flag: [29, 14],
      g: [[0, 14, 32, 14], ['c', 15, 10.5, 17, 10.5, 17, 14, 15, 14]], stars: [[11.5, 9.6], [14.8, 7.6], [24, 12.4]],
      sol: [{ k: 2, p: [10.5, 14, 13, 14] }] },
    { name: 'التيربو الجاهز', crayons: 3, start: [3, 11.4], flag: [29.5, 12],
      g: [[0, 12, 14, 12], [23, 12, 32, 12]], s: [[14.5, 17.6, 22.5, 17.6]], stars: [[16, 9.3], [19, 9.2], [26.5, 10.8]],
      pads: [{ k: 1, p: [5, 12, 9, 12] }],
      sol: [{ k: 0, p: [10.5, 12, 14.4, 10.6] }], tip: 'التيربو جاهز… لكن أين المنحدر؟' },
    { name: 'القفز المزدوج', crayons: 3, start: [3, 13.4], flag: [29.5, 6.5],
      g: [[0, 14, 14, 14, 14, 10, 23, 10, 23, 6.5, 32, 6.5]], stars: [[11.8, 8.6], [18, 7], [21, 4.6]],
      sol: [{ k: 2, p: [9.5, 14, 12.5, 14] }, { k: 2, p: [18, 10, 21, 10] }] },
    // ---------------- world 3: the moon (low gravity), moving bars, fans, no-crayon zones
    { name: 'قفزة القمر', crayons: 3, start: [3, 11.4], flag: [29, 12],
      g: [[0, 12, 11, 12, 13, 11], [21, 12, 32, 12]], stars: [[15.5, 8.6], [19, 8.3], [25, 10.6]],
      sol: [{ k: 1, p: [5, 12, 10.8, 12] }], tip: 'الجاذبية خفيفة على القمر، فالقفزات أطول!' },
    { name: 'المروحة', crayons: 3, start: [3, 13.4], flag: [29, 6],
      g: [[0, 14, 13, 14], [19, 14, 20, 14, 20, 6.5, 32, 6.5]], fans: [[13, 6, 6, 8, 46]], stars: [[16, 10], [18.8, 5.5], [24, 5.4]],
      sol: [{ k: 0, p: [12.4, 14, 19.6, 14] }], tip: 'هواء المروحة يرفع الشاحنة. ارسم جسرًا تحته!' },
    { name: 'لا رسم هنا', crayons: 3, start: [3, 11.4], flag: [29, 12],
      g: [[0, 12, 11, 12], [21, 12, 32, 12]], no: [[13, 0, 6, 18]], stars: [[11.5, 6.6], [15, 6.1], [17.6, 7.8]],
      sol: [{ k: 2, p: [7.6, 12, 10.6, 12] }, { k: 0, p: [19, 12.2, 21.6, 12] }], tip: 'لا تعمل الأقلام في المنطقة المخططة.' },
    { name: 'العارضة المتحركة', crayons: 3, start: [3, 11.4], flag: [29, 12],
      g: [[0, 12, 9, 12], [23, 12, 32, 12]], movers: [{ x: 11, y: 12, len: 4, dx: 6, dy: 0, T: 5 }], stars: [[13, 10.6], [16, 10.6], [20, 10.6]],
      sol: [{ k: 0, p: [8.4, 12, 13, 12] }, { k: 0, p: [17, 12, 23.6, 12] }] },
    { name: 'برج الفضاء', crayons: 3, start: [3, 13.4], flag: [29, 7],
      g: [[0, 14, 32, 14], ['c', 20, 7, 32, 7, 32, 14, 20, 14]], stars: [[11.5, 9.8], [17, 6.6], [25, 5.2]],
      sol: [{ k: 2, p: [10, 14, 13, 14] }, { k: 0, p: [14.5, 9.6, 20.4, 7] }], tip: 'اقفز بالنابض، ثم التقط الشاحنة بمنحدر في الهواء!' },
    { name: 'حقل الأشواك', crayons: 3, start: [3, 11.4], flag: [29, 12],
      g: [[0, 12, 8, 12, 8, 16, 24, 16, 24, 12, 32, 12]], s: [[8.2, 15.8, 23.8, 15.8]], no: [[12, 8, 5, 10]], stars: [[10.5, 8.8], [14.5, 9], [21, 10.6]],
      sol: [{ k: 1, p: [4.5, 12, 8.8, 10.6] }, { k: 0, p: [17.2, 12.6, 24.6, 12] }] },
    { name: 'الجزيرة الطائرة', crayons: 3, start: [3, 11.4], flag: [29.5, 11],
      g: [[0, 12, 9, 12], ['c', 14, 8.5, 19, 8.5, 19, 9.5, 14, 9.5], [24, 11, 32, 11]], s: [[9.2, 17.6, 23.8, 17.6]], stars: [[9.5, 6.3], [13.5, 6.3], [22.5, 8]],
      sol: [{ k: 2, p: [6, 12, 8.8, 12] }, { k: 0, p: [18.6, 8.5, 24.6, 11] }] },
    { name: 'الرحلة الأخيرة', crayons: 3, start: [3, 9.4], flag: [30, 8],
      g: [[0, 10, 7, 10], [12, 14, 15, 14], [26, 8.5, 32, 8.5]], s: [[7.2, 17.6, 25.8, 17.6]], fans: [[17, 4, 4, 12, 40]], stars: [[9.5, 9.6], [19.6, 11.6], [24.3, 9.3]],
      sol: [{ k: 0, p: [6.4, 10, 12.6, 14] }, { k: 0, p: [14.4, 14, 22, 14, 26.6, 8.5] }] }
  ];
  L.forEach(function (lv, i) {
    lv.i = i; lv.world = M.floor(i / 8); lv.stage = i % 8 + 1; lv.id = 'w' + (lv.world + 1) + '-' + lv.stage;
    lv.grav = MC.WORLDS[lv.world].g;
    lv.s = lv.s || []; lv.pads = lv.pads || []; lv.movers = lv.movers || []; lv.fans = lv.fans || []; lv.no = lv.no || [];
    lv.refInk = 0;
    lv.sol.forEach(function (st) { lv.refInk += polyLen(st.p); });
  });
  MC.LEVELS = L;
  MC.PER_WORLD = 8;

  function polyLen(p) { var s = 0; for (var i = 2; i < p.length; i += 2) s += M.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]); return s; }
  MC.polyLen = polyLen;
  // The ink a level gives: the solving drawing and some room, more for children who need it.
  MC.INK = [1.9, 1.7, 1.55, 1.45, 1.35];
  MC.inkFor = function (lv, tier) { return M.ceil(lv.refInk * MC.INK[clamp(tier | 0, 0, 4)] + 3); };

  /* ------------------------------------------------------------ a world */
  // Static segments: [x1, y1, x2, y2, kind] with kind 'g' ground, 's' spike, 0/1/2 crayon.
  function segsOf(p, kind, closed, out) {
    for (var i = 2; i < p.length; i += 2) out.push({ x1: p[i - 2], y1: p[i - 1], x2: p[i], y2: p[i + 1], k: kind });
    if (closed && p.length > 4) out.push({ x1: p[p.length - 2], y1: p[p.length - 1], x2: p[0], y2: p[1], k: kind });
    return out;
  }
  MC.create = function (lv) {
    var w = { lv: lv, t: 0, go: false, goT: 0, segs: [], strokes: [], ink: 0, ev: [],
      stars: lv.stars.map(function (s) { return { x: s[0], y: s[1], got: false }; }), got: 0,
      movers: lv.movers.map(function (m) { return { m: m, x1: m.x, y1: m.y, x2: m.x + m.len, y2: m.y, vx: 0, vy: 0 }; }),
      truck: null, done: false, crash: '', stillT: 0, flipT: 0, boost: 0, air: 0, maxAir: 0, landT: 0, contacts: 0 };
    lv.g.forEach(function (p) {
      if (p[0] === 'c') return segsOf(p.slice(1), 'g', true, w.segs);
      // ground is filled down to the bottom of the page: its two ends are walls
      var n = p.length;
      segsOf([p[0], H + 6].concat(p, [p[n - 2], H + 6]), 'g', false, w.segs);
    });
    lv.s.forEach(function (p) { segsOf(p, 's', false, w.segs); });
    lv.pads.forEach(function (pd) { segsOf(pd.p, pd.k, false, w.segs); });
    MC.reset(w);
    return w;
  };
  // Truck colliders in its own frame: two wheels, then the body and the cab.
  var COL = [{ x: -0.78, y: 0.42, r: 0.44, wheel: true }, { x: 0.78, y: 0.42, r: 0.44, wheel: true },
    { x: -0.6, y: -0.12, r: 0.4 }, { x: 0.6, y: -0.12, r: 0.4 }, { x: 0.05, y: -0.55, r: 0.36, cab: true }];
  MC.COL = COL;
  var MASS = 1, INERT = 0.55;
  // The truck goes back to the start; the drawing stays.
  MC.reset = function (w) {
    var s = w.lv.start;
    w.truck = { x: s[0], y: s[1], a: 0, vx: 0, vy: 0, va: 0, spin: 0 };
    w.go = false; w.goT = 0; w.done = false; w.crash = ''; w.bestX = s[0]; w.progT = 0; w.stillT = 0; w.flipT = 0; w.boost = 0; w.air = 0; w.maxAir = 0;
    w.stars.forEach(function (st) { st.got = false; }); w.got = 0;
    w.t = 0; w.ev.length = 0;
    moveMovers(w, 0);
  };
  MC.go = function (w) { if (!w.go && !w.done && !w.crash) { w.go = true; w.goT = 0; w.ev.push({ type: 'go' }); return true; } return false; };

  /* ------------------------------------------------------------ drawing */
  function inRect(x, y, r) { return x >= r[0] && x <= r[0] + r[2] && y >= r[1] && y <= r[1] + r[3]; }
  // Can a crayon draw at (x, y)? Not off the page, not in a no-crayon zone, not on the truck.
  MC.canDraw = function (w, x, y) {
    if (x < 0.2 || x > W - 0.2 || y < 0.2 || y > H - 0.2) return false;
    for (var i = 0; i < w.lv.no.length; i++) if (inRect(x, y, w.lv.no[i])) return false;
    var tr = w.truck;
    if (M.hypot(x - tr.x, y - tr.y) < 1.7) return false;
    return true;
  };
  // A finished line: thinned out, cut where it may not draw, and limited by the ink left.
  // Returns the pieces added (each a flat [x, y, ...] list), or [] when nothing could be drawn.
  MC.addStroke = function (w, k, raw, budget) {
    var pieces = [], cur = [], left = budget == null ? Infinity : budget - w.ink, lx = null, ly = null;
    // fill in long jumps between points, so a cut only takes away the bit that may not draw
    var pts = raw.slice(0, 2);
    for (var r = 2; r < raw.length; r += 2) {
      var ax = raw[r - 2], ay = raw[r - 1], bx = raw[r], by = raw[r + 1], n = M.ceil(M.hypot(bx - ax, by - ay) / 0.3);
      for (var q = 1; q <= n; q++) pts.push(ax + (bx - ax) * q / n, ay + (by - ay) * q / n);
    }
    function cut() { if (cur.length >= 4) pieces.push(cur); cur = []; lx = ly = null; }
    for (var i = 0; i < pts.length; i += 2) {
      var x = pts[i], y = pts[i + 1];
      if (!MC.canDraw(w, x, y)) { cut(); continue; }
      if (lx !== null) {
        var d = M.hypot(x - lx, y - ly);
        if (d < 0.3 && i < pts.length - 2) continue;
        if (d > left) { if (left > 0.3) { var f = left / d; cur.push(lx + (x - lx) * f, ly + (y - ly) * f); left = 0; } cut(); break; }
        left -= d;
      }
      cur.push(x, y); lx = x; ly = y;
    }
    cut();
    var added = [];
    pieces.forEach(function (p) {
      var len = polyLen(p);
      if (len < 0.25) return;
      var st = { k: k, p: p, len: len, from: w.segs.length };
      segsOf(p, k, false, w.segs);
      st.to = w.segs.length;
      w.strokes.push(st); w.ink += len; added.push(p);
    });
    return added;
  };
  MC.undo = function (w) {
    var st = w.strokes.pop();
    if (!st) return false;
    w.segs.splice(st.from, st.to - st.from);
    w.ink = M.max(0, w.ink - st.len);
    return true;
  };
  MC.clear = function (w) { while (MC.undo(w)) { /* every line */ } w.ink = 0; };

  /* ------------------------------------------------------------ physics */
  function moveMovers(w, t) {
    for (var i = 0; i < w.movers.length; i++) {
      var o = w.movers[i], m = o.m, ph = (t / m.T) * M.PI * 2, s = 0.5 - 0.5 * M.cos(ph), ds = 0.5 * M.sin(ph) * M.PI * 2 / m.T;
      o.x1 = m.x + m.dx * s; o.y1 = m.y + m.dy * s; o.x2 = o.x1 + m.len; o.y2 = o.y1;
      o.vx = m.dx * ds; o.vy = m.dy * ds;
    }
  }
  MC.moverAt = function (m, t) { var s = 0.5 - 0.5 * M.cos((t / m.T) * M.PI * 2); return { x: m.x + m.dx * s, y: m.y + m.dy * s }; };
  // The closest point of segment s to (px, py): [qx, qy, t].
  function closest(s, px, py) {
    var dx = s.x2 - s.x1, dy = s.y2 - s.y1, l2 = dx * dx + dy * dy, t = l2 ? ((px - s.x1) * dx + (py - s.y1) * dy) / l2 : 0;
    t = clamp(t, 0, 1);
    return [s.x1 + dx * t, s.y1 + dy * t];
  }
  MC.closest = closest;
  function world(tr, c) { var co = M.cos(tr.a), si = M.sin(tr.a); return [tr.x + c.x * co - c.y * si, tr.y + c.x * si + c.y * co]; }
  MC.colliderAt = world;
  var FWD = [0, 0];

  function contact(w, tr, c, s, svx, svy, h, info) {
    var p = world(tr, c), q = closest(s, p[0], p[1]), dx = p[0] - q[0], dy = p[1] - q[1], d = M.hypot(dx, dy), rr = c.r + (s.k === 'g' || s.k === 's' ? 0 : SR);
    if (d >= rr || d < 1e-6) return false;
    if (s.k === 's') { info.spike = true; return true; }
    var nx = dx / d, ny = dy / d, depth = rr - d;
    // a crayon line or bar is one-sided only by its ends: push out and stop the fall
    tr.x += nx * depth * 0.9; tr.y += ny * depth * 0.9;
    var rx = (c.wheel ? p[0] : q[0] + nx * 0) - tr.x, ry = (c.wheel ? p[1] : q[1]) - tr.y;
    // velocity of the touching point, relative to the line under it
    var cx = q[0] - tr.x, cy = q[1] - tr.y;
    var vx = tr.vx - tr.va * cy - svx, vy = tr.vy + tr.va * cx - svy, vn = vx * nx + vy * ny;
    var cn = cx * ny - cy * nx, kn = 1 / MASS + cn * cn / INERT, jn = 0;
    if (vn < 0) {
      var e = s.k === 2 ? 0.2 : 0.05;
      jn = -(1 + e) * vn / kn;
      tr.vx += jn * nx / MASS; tr.vy += jn * ny / MASS; tr.va += cn * jn / INERT;
    }
    if (s.k === 2) {
      // a bounce line throws the truck off its face (not off its rounded ends), and on forward
      var fx = -(s.y2 - s.y1), fy = s.x2 - s.x1, fl = M.hypot(fx, fy) || 1;
      fx /= fl; fy /= fl;
      if (fx * nx + fy * ny < 0) { fx = -fx; fy = -fy; }
      if (fy < -0.3) {
        var out = tr.vx * fx + tr.vy * fy, want = BOUNCE_V * M.sqrt(w.lv.grav);
        if (out < want) { tr.vx += fx * (want - out); tr.vy += fy * (want - out); info.bounce = true; }
        var fw = M.cos(tr.a) >= 0 ? 1 : -1;
        if (tr.vx * fw < DRIVE) tr.vx = fw * DRIVE;
      }
    }
    // along the line: wheels drive (or brake), the body slides
    var tx = -ny, ty = nx;
    if (tx * FWD[0] + ty * FWD[1] < 0) { tx = -tx; ty = -ty; }
    var vt = vx * tx + vy * ty, target, mu;
    if (c.wheel) {
      // the wheel pushes at the truck's middle, so a hard start does not flip it over
      var kt = 1 / MASS;
      var drive = w.go && !w.done ? (w.boost > 0 ? TURBO : DRIVE) : 0;
      if (s.k === 1 && w.go) { w.boost = 0.75; info.turbo = true; drive = TURBO; }
      var steep = ny > -0.35; // a wall or a ceiling: the wheel cannot climb it
      target = steep ? vt : drive;
      mu = w.go ? 1.3 : 2;
      var lim = mu * M.max(jn, MASS * G * w.lv.grav * h * 0.5), jt = clamp((target - vt) / kt, -lim, lim);
      if (!w.go) jt = clamp(-vt / kt, -lim, lim);
      tr.vx += jt * tx / MASS; tr.vy += jt * ty / MASS;
      info.wheels++;
      if (ny < -0.35) info.ground++;
    } else {
      var kt2 = 1 / MASS + (cx * ty - cy * tx) * (cx * ty - cy * tx) / INERT, lim2 = 0.5 * M.max(jn, 0), jt2 = clamp(-vt / kt2, -lim2, lim2);
      tr.vx += jt2 * tx / MASS; tr.vy += jt2 * ty / MASS; tr.va += (cx * ty - cy * tx) * jt2 / INERT;
      info.body++;
      if (c.cab) info.cab = true;
    }
    return true;
  }

  function substep(w, h) {
    var tr = w.truck, lv = w.lv, gr = G * lv.grav;
    tr.vy += gr * h;
    for (var f = 0; f < lv.fans.length; f++) {
      var fa = lv.fans[f];
      if (inRect(tr.x, tr.y, fa)) tr.vy -= fa[4] * lv.grav * h;
    }
    tr.va *= 1 - 0.6 * h;
    var sp = M.hypot(tr.vx, tr.vy);
    if (sp > MAXV) { tr.vx *= MAXV / sp; tr.vy *= MAXV / sp; }
    tr.x += tr.vx * h; tr.y += tr.vy * h; tr.a += tr.va * h;
    FWD[0] = M.cos(tr.a); FWD[1] = M.sin(tr.a);
    var info = { wheels: 0, ground: 0, body: 0, cab: false, spike: false, bounce: false, turbo: false };
    for (var it = 0; it < 2; it++) {
      for (var ci = 0; ci < COL.length; ci++) {
        var c = COL[ci], p = world(tr, c), reach = c.r + SR + 0.05;
        for (var si = 0; si < w.segs.length; si++) {
          var s = w.segs[si];
          if (p[0] + reach < M.min(s.x1, s.x2) || p[0] - reach > M.max(s.x1, s.x2) || p[1] + reach < M.min(s.y1, s.y2) || p[1] - reach > M.max(s.y1, s.y2)) continue;
          contact(w, tr, c, s, 0, 0, h, info);
        }
        for (var mi = 0; mi < w.movers.length; mi++) {
          var mo = w.movers[mi];
          contact(w, tr, c, { x1: mo.x1, y1: mo.y1, x2: mo.x2, y2: mo.y2, k: 0 }, mo.vx, mo.vy, h, info);
        }
      }
    }
    // in the air (or up on one wheel) the truck turns gently back level, like a cat
    if (info.wheels < 2 * 2 && !info.cab) {
      var a = M.atan2(M.sin(tr.a), M.cos(tr.a));
      tr.va += (-a * 7 - tr.va * 2.2) * h;
    }
    return info;
  }

  // One frame (dt seconds). Events in w.ev: go, star, turbo, bounce, land, crash, win.
  MC.step = function (w, dt) {
    if (w.done || w.crash) { w.t += dt; return; }
    var h = dt / STEPS, tr = w.truck, info, any = { wheels: 0, ground: 0, body: 0, cab: false, spike: false, bounce: false, turbo: false };
    for (var i = 0; i < STEPS; i++) {
      w.t += h;
      if (w.go) w.goT += h;
      moveMovers(w, w.goT);
      info = substep(w, h);
      any.wheels += info.wheels; any.ground += info.ground; any.body += info.body;
      any.cab = any.cab || info.cab; any.spike = any.spike || info.spike; any.bounce = any.bounce || info.bounce; any.turbo = any.turbo || info.turbo;
      if (w.boost > 0) w.boost -= h;
    }
    w.contacts = any.wheels;
    if (any.turbo && !w.turboOn) w.ev.push({ type: 'turbo' });
    w.turboOn = any.turbo;
    if (any.bounce) w.ev.push({ type: 'bounce' });
    if (any.ground) {
      if (w.air > 0.45) w.ev.push({ type: 'land', air: w.air });
      w.air = 0;
    } else if (w.go) { w.air += dt; if (w.air > w.maxAir) w.maxAir = w.air; }
    // stars
    for (var s = 0; s < w.stars.length; s++) {
      var st = w.stars[s];
      if (!st.got && M.hypot(st.x - tr.x, st.y - tr.y) < 1.25) { st.got = true; w.got++; w.ev.push({ type: 'star', i: s, x: st.x, y: st.y }); }
    }
    if (!w.go) return;
    var up = M.cos(tr.a);
    if (any.spike) return crash(w, 'spike');
    if (tr.y > H + 2 || tr.x < -3 || tr.x > W + 3) return crash(w, 'fall');
    if (up < -0.2 && (any.body || any.cab)) { w.flipT += dt; if (w.flipT > 0.5) return crash(w, 'flip'); } else w.flipT = 0;
    if (M.hypot(tr.vx, tr.vy) < 0.5 && w.goT > 1) { w.stillT += dt; if (w.stillT > 2.2) return crash(w, 'stuck'); } else w.stillT = 0;
    // no headway for a while (bobbing in a fan, rocking in a hole): try again
    if (tr.x > w.bestX + 0.5) { w.bestX = tr.x; w.progT = 0; } else if ((w.progT += dt) > 4) return crash(w, 'stuck');
    if (w.goT > 40) return crash(w, 'stuck');
    var fl = w.lv.flag;
    if (M.abs(tr.x - fl[0]) < 1.3 && tr.y > fl[1] - 3.5 && tr.y < fl[1] + 0.6) { w.done = true; w.ev.push({ type: 'win', stars: w.got }); }
  };
  function crash(w, why) { w.crash = why; w.ev.push({ type: 'crash', why: why }); }

  // Runs a drawing from the start: { win, stars, t, crash } (the tests and the level check).
  MC.run = function (lv, strokes, maxT) {
    var w = MC.create(lv);
    strokes.forEach(function (st) { MC.addStroke(w, st.k, st.p, null); });
    MC.go(w);
    var dt = 1 / 60, t = 0;
    maxT = maxT || 30;
    while (t < maxT && !w.done && !w.crash) { MC.step(w, dt); t += dt; }
    return { win: w.done, stars: w.got, t: t, crash: w.crash, ink: w.ink, w: w };
  };

  /* ------------------------------------------------------------ saves */
  // v4: stars per level, the truck, the coach. A v3 save (21 levels, 7 a world) carries its
  // stars to the same world and stage and keeps its truck.
  MC.newSave = function () { return { v: 4, stars: L.map(function () { return 0; }), truck: 0, coach: true, wins: 0, crayon: 0, seenTrucks: 1 }; };
  MC.loadSave = function (raw) {
    var s = MC.newSave();
    if (!raw || typeof raw !== 'object') return s;
    if (raw.v === 4) {
      if (Array.isArray(raw.stars)) for (var i = 0; i < L.length; i++) s.stars[i] = clamp(raw.stars[i] | 0, 0, 3);
      s.truck = clamp(raw.truck | 0, 0, MC.TRUCKS.length - 1);
      s.coach = raw.coach !== false;
      s.wins = M.max(0, raw.wins | 0);
      s.crayon = clamp(raw.crayon | 0, 0, 2);
      s.seenTrucks = clamp(raw.seenTrucks | 0, 1, MC.TRUCKS.length);
    } else if (raw.v === 3) {
      if (Array.isArray(raw.stars)) for (var j = 0; j < 21; j++) {
        var n = clamp(raw.stars[j] | 0, 0, 3);
        if (n) s.stars[M.floor(j / 7) * 8 + (j % 7)] = n;
      }
      s.truck = clamp(raw.skin | 0, 0, 5);
      s.coach = !MC.total(s);
    } else return s;
    if (!MC.truckOpen(s, s.truck)) s.truck = 0;
    return s;
  };
  MC.total = function (s) { var n = 0; for (var i = 0; i < s.stars.length; i++) n += s.stars[i] | 0; return n; };
  MC.truckOpen = function (s, i) { var t = MC.TRUCKS[i]; return !!t && MC.total(s) >= t.need; };
  // A level is open when the one before it is beaten; a world opens with enough stars too.
  MC.WORLD_NEED = [0, 10, 24];
  MC.isOpen = function (s, i) {
    if (i <= 0) return true;
    if (i >= L.length) return false;
    if (s.stars[i - 1] > 0) return true;
    return i % 8 === 0 && MC.total(s) >= MC.WORLD_NEED[i / 8];
  };
  MC.next = function (s) {
    for (var i = 0; i < L.length; i++) if (!s.stars[i] && MC.isOpen(s, i)) return i;
    for (var j = 0; j < L.length; j++) if (s.stars[j] < 3 && MC.isOpen(s, j)) return j;
    return 0;
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = MC;
  else root.MagicCrayon = MC;
})(this);

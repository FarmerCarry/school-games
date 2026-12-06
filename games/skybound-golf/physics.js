/* Skybound Golf (ضربة إلى الفضاء) — Pure deterministic 3D floating-island golf physics,
 * 9 handcrafted sky-to-space holes, skins & save sanitization. Zero DOM, zero external APIs. */
(function (root) {
  'use strict';

  var M = Math;
  var VERSION = 4;
  var SAVE_KEY = 'save_v4';
  var BALL_R = 0.28;
  var CUP_R = 0.60;
  var MAX_POWER_SPEED = 22;
  var FIXED_DT = 1 / 60;
  var MAX_STROKE_TIME = 14;

  var ZONES = {
    meadow: { id:'meadow', nameAr:'المرج الطائر', gravity:22, skyTop:'#2498ff', skyMid:'#68cbff', skyBot:'#dcf4ff', fogColor:0xaee6ff, fogNear:48, fogFar:135, accent:0xffd22e, cliffTop:0xc97b42, cliffBot:0x7a4224 },
    clouds: { id:'clouds', nameAr:'جزر الغيوم', gravity:22, skyTop:'#2a62e6', skyMid:'#62b4ff', skyBot:'#ffe4c4', fogColor:0xc8e4ff, fogNear:52, fogFar:145, accent:0x52e8ff, cliffTop:0xe6effc, cliffBot:0x8ea9d4 },
    space: { id:'space', nameAr:'الشفق والفضاء', gravity:14, skyTop:'#06081d', skyMid:'#181854', skyBot:'#2e2278', fogColor:0x161448, fogNear:58, fogFar:165, accent:0x45ffcb, cliffTop:0x5c4799, cliffBot:0x24194d }
  };

  var SKINS = [
    { id:'classic', nameAr:'الكلاسيكية', cost:0, primary:0xffffff, secondary:0xffd22e, trail:0xfff3b0 },
    { id:'fireball', nameAr:'كرة اللهب', cost:120, primary:0xff521b, secondary:0xffd83b, trail:0xff8433 },
    { id:'disco', nameAr:'كرة الديسكو', cost:260, primary:0x3ef2ff, secondary:0xff52d9, trail:0xb678ff },
    { id:'planet', nameAr:'الكوكب الصغير', cost:420, primary:0x299dff, secondary:0x4be87c, trail:0x7ae8ff },
    { id:'star', nameAr:'النجمة الذهبية', cost:600, primary:0xffd524, secondary:0xfff8b8, trail:0xffe45c }
  ];

  var SURF = {
    fairway: { drag:.38, coulomb:2.8, restit:.44, bounceKeep:.86, prio:1 },
    green: { drag:.30, coulomb:2.2, restit:.36, bounceKeep:.88, prio:4 },
    rough: { drag:.65, coulomb:5.0, restit:.30, bounceKeep:.74, prio:2 },
    sand: { drag:1.6, coulomb:11.5, restit:.18, bounceKeep:.56, prio:5 },
    ice: { drag:.09, coulomb:.72, restit:.42, bounceKeep:.96, prio:4 },
    ramp: { drag:.24, coulomb:1.8, restit:.38, bounceKeep:.92, prio:3 },
    water: { drag:2.0, coulomb:12.0, restit:.10, bounceKeep:.40, prio:6 }
  };

  var SURF_NAMES = ['fairway', 'green', 'rough', 'sand', 'ice', 'ramp', 'water'];
  var WALL_MATS = ['wood', 'gold', 'stone', 'neon'];
  var WALL_REST = [0.80, 0.92, 0.74, 0.90];
  var PROP_KINDS = ['pine', 'tree', 'cloudPuff', 'crystal', 'rock', 'ring'];

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function finite(v, fb) { return typeof v === 'number' && isFinite(v) ? v : fb; }

  function mkHole(id, zone, nameAr, hintAr, par, oobY, tee, cup, bnd, rawD, rawW, defMat, extras, rawS, rawP) {
    var decks = [], walls = [], stars = [], props = [], bps = [], bms = [], gts = [], i, a;
    for (i = 0; i < rawD.length; i++) {
      a = rawD[i];
      decks.push({ x: a[0], z: a[1], w: a[2], d: a[3], y: a[4] || 0, surface: SURF_NAMES[a[5] || 0], slopeX: a[6] || 0, slopeZ: a[7] || 0, thickness: a[8] != null ? a[8] : 1.6 });
    }
    for (i = 0; i < rawW.length; i++) {
      a = rawW[i];
      var mi = a[5] != null ? a[5] : defMat;
      walls.push({ x1: a[0], z1: a[1], x2: a[2], z2: a[3], y: a[4] || 0, mat: WALL_MATS[mi], h: a[6] != null ? a[6] : 0.75, thickness: a[7] != null ? a[7] : 0.45, restitution: a[8] != null ? a[8] : WALL_REST[mi] });
    }
    if (extras && extras.bp) {
      for (i = 0; i < extras.bp.length; i++) {
        a = extras.bp[i];
        bps.push({ x: a[0], y: a[1], z: a[2], w: a[3], d: a[4], dirX: a[5], dirZ: a[6], speed: a[7], liftY: a[8] });
      }
    }
    if (extras && extras.bm) {
      for (i = 0; i < extras.bm.length; i++) {
        a = extras.bm[i];
        bms.push({ id: 'h' + id + 'b' + (i + 1), x: a[0], y: a[1], z: a[2], r: a[3], h: a[4], bounce: a[5], kind: a[6] });
      }
    }
    if (extras && extras.gt) {
      for (i = 0; i < extras.gt.length; i++) {
        a = extras.gt[i];
        gts.push({ id: 'h' + id + 'g' + (i + 1), x: a[0], y: a[1], z: a[2], w: a[3], h: a[4], d: a[5], axisX: a[6], axisZ: a[7], amp: a[8], speed: a[9], phase: a[10], kind: a[11] });
      }
    }
    for (i = 0; i < rawS.length; i++) {
      a = rawS[i];
      stars.push({ id: 'h' + id + 's' + (i + 1), x: a[0], y: a[1], z: a[2] });
    }
    for (i = 0; i < rawP.length; i++) {
      a = rawP[i];
      props.push({ kind: PROP_KINDS[a[0]], x: a[1], y: a[2], z: a[3], scale: a[4] || 1 });
    }
    return {
      id: id, zone: zone, nameAr: nameAr, hintAr: hintAr, par: par,
      maxStrokes: par + 4, gravity: ZONES[zone].gravity, oobY: oobY,
      tee: { x: tee[0], y: tee[1], z: tee[2] },
      cup: { x: cup[0], y: cup[1], z: cup[2] },
      defaultYaw: 0,
      bounds: { minX: bnd[0], maxX: bnd[1], minZ: bnd[2], maxZ: bnd[3] },
      decks: decks, walls: walls, boostPads: bps, bumpers: bms, gates: gts, stars: stars, props: props
    };
  }

  /* 9 Handcrafted Holes: surf 0=fairway 1=green 2=rough 3=sand 4=ice 5=ramp 6=water; mat 0=wood 1=gold 2=stone 3=neon; prop 0=pine 1=tree 2=cloudPuff 3=crystal 4=rock 5=ring */
  var HOLES = [
    mkHole(1,'meadow','ضربة البداية','اسحب للخلف وصوّب مباشرة نحو العلم!',2,-4.5,[0,0,0],[18,.01,0],[-4,22,-5,5],
      [[9,0,24,7.2],[7,0,4,5.4,.22,0,.11,0,.7],[11,0,4,5.4,.22,0,-.11,0,.7],[17.5,0,6.2,6.4,.01,1,0,0,.2]],
      [[-3,-3.6,-3,3.6],[-3,-3.6,19.2,-3.6],[-3,3.6,19.2,3.6],[19.2,-3.6,21,-1.8,0,1],[19.2,3.6,21,1.8,0,1],[21,-1.8,21,1.8]],0,null,
      [[5.5,.48,0],[9,.86,0],[14.8,.45,-2]],
      [[0,3.5,0,-5.4,1.05],[1,12.5,0,-5.6,1.15],[0,22.8,0,-3.2,1.1],[1,22.6,0,3.5,1],[0,8.5,0,5.5,.95],[2,10,-3.6,-9,1.5]]),
    mkHole(2,'meadow','زاوية الارتداد','استفد من الحائط الذهبي للارتداد نحو الحفرة!',3,-4.5,[0,0,0],[12.5,.01,13.5],[-4,17,-5,18],
      [[6.5,0,18,6.2],[12.5,9.75,6.2,13.5],[12.5,13.2,5.6,5.8,.01,1,0,0,.2]],
      [[-2.5,-3.1,-2.5,3.1],[-2.5,-3.1,9.4,-3.1],[-2.5,3.1,9.4,3.1],[9.4,-3.1,15.6,3.1,0,1,.85,.5,.94],[15.6,3.1,15.6,16.5],[9.4,3.1,9.4,16.5],[9.4,16.5,15.6,16.5]],0,null,
      [[7,.45,0],[12.5,.45,5],[12.5,.45,9.8]],
      [[1,4.5,0,-5.2,1.1],[0,15.2,0,-3.2,1.15],[0,17.5,0,9,1.05],[1,6.8,0,8.5,1.1],[4,6.5,0,13.5,1],[2,3,-3.8,10,1.6]]),
    mkHole(3,'meadow','تلة الرمال','تجنّب الرمال واضرب بقوة لصعود التلة!',3,-4.5,[0,0,0],[24.8,1.81,0],[-4,29,-6,6],
      [[3.5,0,12,8.2],[7.2,-2.9,4,2.2,.01,3,0,0,.2],[7.2,2.9,4,2.2,.01,3,0,0,.2],[12.5,0,6,6.2,.9,0,.3,0,1.8],[21.5,0,12,9,1.8,0,0,0,2.2],[19.6,-3.1,4.2,2.4,1.81,3,0,0,.2],[19.6,3.1,4.2,2.4,1.81,3,0,0,.2],[24.6,0,5.4,6.2,1.81,1,0,0,.2]],
      [[-2.5,-4.1,-2.5,4.1],[-2.5,-4.1,9.5,-4.1],[-2.5,4.1,9.5,4.1],[9.5,-4.1,9.5,-3.1],[9.5,4.1,9.5,3.1],[9.5,-3.1,15.5,-3.1,0,0,2.55],[9.5,3.1,15.5,3.1,0,0,2.55],[15.5,-4.5,15.5,-3.1,1.8],[15.5,4.5,15.5,3.1,1.8],[15.5,-4.5,27.5,-4.5,1.8],[15.5,4.5,27.5,4.5,1.8],[27.5,-4.5,27.5,4.5,1.8,1]],0,
      {bm:[[18.6,1.8,-1.55,.72,.9,1.28,'mushroom'],[18.6,1.8,1.55,.72,.9,1.28,'mushroom']]},
      [[12.5,1.35,0],[18.6,2.25,0],[22.8,2.25,-2.4]],
      [[0,4,0,-5.8,1.1],[1,13,.9,-5.4,1.1],[0,24.5,1.8,-6.2,1.15],[1,24.5,1.8,6.2,1.05],[4,29.2,1.8,0,1.1],[2,14,-3.5,9,1.7]]),
    mkHole(4,'clouds','قفزة الغيوم','استخدم منصة القفز لعبور الفجوة بين الجزيرتين!',3,-5,[0,0,0],[27.2,.41,0],[-4,33,-6,6],
      [[4.5,0,14,9],[24.5,0,14,10,.4],[26.8,0,7,7.6,.41,1,0,0,.2]],
      [[-2.5,-4.5,-2.5,4.5],[-2.5,-4.5,11.5,-4.5],[-2.5,4.5,11.5,4.5],[17.5,-5,31.5,-5,.4],[17.5,5,31.5,5,.4],[31.5,-5,31.5,5,.4,1]],2,
      {bp:[[9.6,0,-2.2,3,3.2,1,.04,12.4,9.6],[9.8,0,1,2.6,2.4,1,-.055,12.6,9.4]]},
      [[14.5,2,-1.4],[15.2,2.2,.6],[24,.85,2.6]],
      [[2,14.5,-2.2,-5.5,1.8],[2,15,-2.5,5.8,1.7],[1,4.5,0,-6.2,1],[0,26.5,.4,-6.8,1.1],[0,26.5,.4,6.8,1],[5,14.8,2.3,.6,1.15]]),
    mkHole(5,'clouds','بوابة الطاحونة','انتظر فتح البوابة أو اسلك الطريق الجانبي الآمن!',3,-5,[0,0,0],[25,.01,0],[-4,30,-9,6],
      [[3.5,0,12,8.6],[13.5,0,8.2,8.6,-.25,6,0,0,1.3],[13.5,0,8.6,3.4,.02,0,0,0,.4],[6.8,-5.6,5,3.2],[13.5,-6.4,16.4,3.4],[20.2,-5.6,5,3.2],[23,0,11.2,8.6],[24.6,0,6.4,6.6,.01,1,0,0,.2]],
      [[-2.5,-4.3,-2.5,4.3],[-2.5,-4.3,4.3,-4.3],[-2.5,4.3,28.6,4.3],[4.3,-4.3,4.3,-6.5],[4.3,-6.5,6,-8.1,0,1],[6,-8.1,21,-8.1],[21,-8.1,22.7,-6.5,0,1],[22.7,-6.5,22.7,-4.3],[22.7,-4.3,28.6,-4.3],[9.3,-4.7,17.7,-4.7],[28.6,-4.3,28.6,4.3,0,1]],2,
      {gt:[[13.5,.02,0,.85,1.5,1.7,0,1,2.35,1.65,0,'windmill']]},
      [[15.8,.48,0],[13.5,.45,-6.4],[21.8,.45,2.2]],
      [[2,13.5,-2.8,7.5,1.8],[0,2.5,0,-6.2,1],[1,25,0,-6.4,1.05],[0,25,0,6.2,1.05],[2,13.5,-2.8,-10.5,1.6]]),
    mkHole(6,'clouds','مسار الجزر المزدوج','طريق سريع بالقفز يمينًا أو مسار آمن يسارًا!',4,-5.5,[0,0,0],[32,1.21,1.4],[-4,37,-12,7],
      [[4.5,0,14,10],[9,-7.6,6.8,5.6],[19,-8,15,5.4],[19,-6.6,4.2,2,.01,3,0,0,.2],[26.5,-3.5,5.4,4,.6,0,0,.3,1.5],[19.8,3,7.6,5.4,.6,0,0,0,1.8],[24.6,2.4,2.4,4.8,.9,0,.25,0,1.8],[30.8,1.5,10.8,8.8,1.2,0,0,0,2],[31.6,1.5,6.4,6.4,1.21,1,0,0,.2]],
      [[-2.5,-5,-2.5,5],[-2.5,-5,5.6,-5],[-2.5,5,11.5,5],[5.6,-5,5.6,-8.8],[5.6,-8.8,7.2,-10.7,0,1],[7.2,-10.7,27.6,-10.7],[27.6,-10.7,29.2,-8.9,0,1],[29.2,-8.9,29.2,-2.9,0,2,2],[12.4,-5.3,23.8,-5.3],[16,5.7,23.6,5.7,.6],[25.4,-2.9,36.2,-2.9,1.2],[25.4,5.9,36.2,5.9,1.2],[36.2,-2.9,36.2,5.9,1.2,1]],2,
      {bp:[[9.8,0,3,2.8,2.8,1,0,12.6,9.2]],bm:[[21.8,.6,4.3,.85,.9,1.28,'cloud']]},
      [[14,2.1,3],[19,.45,-9.3],[27.8,1.65,1.4]],
      [[2,14,-2.4,.5,1.9],[2,22,-2.6,8.5,1.7],[0,19,0,-12.4,1.1],[1,34.5,1.2,-4.8,1.05],[5,14,2.1,3,1.1]]),
    mkHole(7,'space','منزلق الشفق','الجليد الفضائي أملس جدًا — ضربة خفيفة ترتد مرتين!',3,-5.5,[0,0,0],[2.2,.01,10],[-4,20,-5,15],
      [[1.5,0,7,6.2],[11.5,0,13,6.2,0,4],[15,6.5,6.2,13.2,0,4],[7.5,10,15,6.2,0,4],[2.4,10,5.8,5.8,.01,1,0,0,.2]],
      [[-2,-3.1,-2,3.1],[-2,-3.1,12,-3.1],[-2,3.1,11.9,3.1],[12,-3.1,18.1,3,0,1,.85,.5,.94],[18.1,3,18.1,7],[18.1,7,12,13.1,0,1,.85,.5,.94],[11.9,3.1,11.9,6.9],[11.9,6.9,-.5,6.9],[12,13.1,-.5,13.1],[-.5,6.9,-.5,13.1]],3,null,
      [[9.5,.45,0],[15,.45,5.2],[8.2,.45,10]],
      [[3,6.5,0,-4.8,1.2],[3,19.6,0,5,1.3],[3,5.5,0,5,1.1],[4,-2.2,0,10,1.2],[5,15,1.4,5.2,1.1]]),
    mkHole(8,'space','ملعب الصحون الطائرة','اقفز بالجاذبية المنخفضة وتجاوز الصحون الطائرة!',3,-5.5,[0,0,0],[26.2,.41,0],[-4,32,-8,8],
      [[3,0,10,8],[9.5,0,3,7,.54,5,.36,0,1.5],[21.4,0,17.6,12,.4,0,0,0,1.8],[26.4,0,6.6,6.8,.41,1,0,0,.2]],
      [[-2,-4,-2,4],[-2,-4,8,-4],[-2,4,8,4],[12.6,-6,28,-6,.4],[12.6,6,28,6,.4],[28,-6,30.2,-3.5,.4,1],[28,6,30.2,3.5,.4,1],[30.2,-3.5,30.2,3.5,.4]],3,
      {bm:[[20.4,.4,-2.9,.92,1,1.22,'ufo'],[20.4,.4,2.9,.92,1,1.22,'ufo'],[23.2,.4,0,.82,1,1.22,'ufo']]},
      [[11.9,1.95,0],[21,.85,-4.2],[21,.85,4.2]],
      [[3,4,0,-5.8,1.2],[3,23,.4,-7.6,1.3],[3,23,.4,7.6,1.25],[4,31.8,.4,0,1.3],[5,11.9,2,0,1.2]]),
    mkHole(9,'space','فوهة القمر الكبرى','اقفز عبر الفضاء، اعبر بوابة الليزر واهبط في الفوهة!',4,-6,[0,0,0],[41.8,.21,0],[-4,49,-7,7],
      [[4,0,12,8.6],[23.5,0,13,10,.6,0,0,0,1.8],[32.75,0,6,4.4,.6,0,0,0,1.2],[32.75,-3.4,6,2.4,.6,4,0,0,1.2],[32.75,3.4,6,2.4,.6,4,0,0,1.2],[36.75,0,2.5,6.2,.4,0,-.16],[46.25,0,2.5,6.2,.4,0,.16],[41.5,-4.35,7,2.5,.4,0,0,-.16],[41.5,4.35,7,2.5,.4,0,0,.16],[36.75,-4.35,2.5,2.5,.6],[36.75,4.35,2.5,2.5,.6],[46.25,-4.35,2.5,2.5,.6],[46.25,4.35,2.5,2.5,.6],[41.5,0,7,6.2,.2,1]],
      [[-2,-4.3,-2,4.3],[-2,-4.3,10,-4.3],[-2,4.3,10,4.3],[17,-5,30,-5,.6],[17,5,30,5,.6],[30,-4.6,35.5,-4.6,.6],[30,4.6,35.5,4.6,.6],[35.5,-4.6,38,-5.6,.6,1],[35.5,4.6,38,5.6,.6,1],[38,-5.6,45,-5.6,.6],[38,5.6,45,5.6,.6],[45,-5.6,47.5,-3.1,.6,1],[45,5.6,47.5,3.1,.6,1],[47.5,-3.1,47.5,3.1,.6,1]],3,
      {bp:[[8.2,0,0,3,4.4,1,0,10.8,8.4]],gt:[[29,.6,0,.75,1.5,2.1,0,1,2.5,1.55,.6,'laser']]},
      [[14.5,2.8,0],[32.5,1.05,-3.4],[41.5,.85,3.8]],
      [[5,14.5,2.8,0,1.35],[3,22,.6,-6.8,1.3],[3,22,.6,6.8,1.2],[4,49,.6,-3.2,1.4],[4,49,.6,3.2,1.25]])
  ];

  var TOTAL_PAR = 0, SKIN_MAP = {};
  for (var hp = 0; hp < HOLES.length; hp++) TOTAL_PAR += HOLES[hp].par;
  for (var sm = 0; sm < SKINS.length; sm++) SKIN_MAP[SKINS[sm].id] = SKINS[sm];

  function defaultSave() {
    return { v: VERSION, coins: 0, skin: 'classic', skins: ['classic'], bestStrokes: {}, bestStars: {}, collectedStars: {}, completedHoles: 0 };
  }

  function sanitizeSave(raw) {
    var s = defaultSave();
    if (!raw || typeof raw !== 'object' || raw.v !== VERSION) return s;
    s.coins = M.max(0, M.floor(finite(Number(raw.coins), 0)));
    var owned = { classic: true }, i, k, done = 0;
    if (Array.isArray(raw.skins)) for (i = 0; i < raw.skins.length; i++) if (SKIN_MAP[raw.skins[i]]) owned[raw.skins[i]] = true;
    s.skins = Object.keys(owned);
    s.skin = SKIN_MAP[raw.skin] && owned[raw.skin] ? raw.skin : 'classic';
    var rb = raw.bestStrokes && typeof raw.bestStrokes === 'object' ? raw.bestStrokes : {};
    var rs = raw.bestStars && typeof raw.bestStars === 'object' ? raw.bestStars : {};
    var rc = raw.collectedStars && typeof raw.collectedStars === 'object' ? raw.collectedStars : {};
    for (var h = 0; h < HOLES.length; h++) {
      var hole = HOLES[h], key = String(hole.id);
      if (rb[key] != null) {
        var bs = M.floor(finite(Number(rb[key]), 0));
        if (bs >= 1 && bs <= hole.maxStrokes) { s.bestStrokes[key] = bs; done++; }
      }
      if (rs[key] != null) {
        var sv = clamp(M.floor(finite(Number(rs[key]), 0)), 0, 3);
        if (sv > 0 || s.bestStrokes[key] != null) s.bestStars[key] = sv;
      }
      if (Array.isArray(rc[key])) {
        var valid = {}, seen = {}, list = [];
        for (k = 0; k < hole.stars.length; k++) valid[hole.stars[k].id] = true;
        for (k = 0; k < rc[key].length; k++) if (valid[rc[key][k]] && !seen[rc[key][k]]) { seen[rc[key][k]] = true; list.push(rc[key][k]); }
        if (list.length) s.collectedStars[key] = list;
      }
    }
    s.completedHoles = done;
    return s;
  }

  function buySkin(save, skinId) {
    var cur = sanitizeSave(save), sk = SKIN_MAP[skinId];
    if (!sk) return { ok: false, save: cur, reason: 'invalid' };
    if (cur.skins.indexOf(skinId) !== -1) { cur.skin = skinId; return { ok: true, save: cur }; }
    if (cur.coins < sk.cost) return { ok: false, save: cur, reason: 'coins' };
    cur.coins -= sk.cost; cur.skins.push(skinId); cur.skin = skinId;
    return { ok: true, save: cur };
  }

  function selectSkin(save, skinId) {
    var cur = sanitizeSave(save);
    if (!SKIN_MAP[skinId] || cur.skins.indexOf(skinId) === -1) return { ok: false, save: cur };
    cur.skin = skinId;
    return { ok: true, save: cur };
  }

  function deckY(d, px, pz) { return d.y + (d.slopeX || 0) * (px - d.x) + (d.slopeZ || 0) * (pz - d.z); }

  function sampleGround(hole, x, z, refY) {
    var decks = hole.decks, hasRef = typeof refY === 'number' && isFinite(refY), best = null, bestY = -1e9, bestPrio = -1;
    for (var i = 0; i < decks.length; i++) {
      var d = decks[i];
      if (M.abs(x - d.x) > d.w * 0.5 || M.abs(z - d.z) > d.d * 0.5) continue;
      var gy = deckY(d, x, z);
      if (hasRef && gy > refY + 0.55) continue;
      var prio = SURF[d.surface] ? SURF[d.surface].prio : 1;
      if (!best || gy > bestY + 0.035 || (M.abs(gy - bestY) <= 0.035 && prio >= bestPrio)) { best = d; bestY = gy; bestPrio = prio; }
    }
    return best ? { deck: best, y: bestY, surface: best.surface, slopeX: best.slopeX || 0, slopeZ: best.slopeZ || 0 } : null;
  }

  function getGatePos(gate, holeTime, gateScale) {
    var off = M.sin(finite(holeTime, 0) * gate.speed * clamp(finite(gateScale, 1), 0.5, 1.5) + (gate.phase || 0)) * gate.amp;
    return { x: gate.x + (gate.axisX || 0) * off, y: gate.y, z: gate.z + (gate.axisZ || 0) * off };
  }

  function powerToSpeed(power) {
    var p = clamp(finite(power, 0), 0, 1);
    return p <= 0.02 ? 0 : M.max(1.4, M.pow(p, 1.35) * MAX_POWER_SPEED);
  }

  function scoreHole(strokes, par, starsCollected, maxedOut) {
    var s = M.max(1, M.floor(finite(strokes, par))), p = M.max(1, M.floor(finite(par, 3)));
    var sc = clamp(M.floor(finite(starsCollected, 0)), 0, 3), diff = s - p;
    var row = maxedOut ? ['double','أكملت الحفرة!',0,10]
      : s === 1 ? ['hio','ضربة واحدة خرافية!',3,75]
      : diff <= -2 ? ['eagle','نسر رائع!',3,60]
      : diff === -1 ? ['birdie','عصفور ممتاز!',3,45]
      : diff === 0 ? ['par','على المعدل!',2,30]
      : diff === 1 ? ['bogey','قريب جدًا!',1,20]
      : ['double','أكملت الحفرة!',1,15];
    return {
      strokes: s, par: p, diff: diff, medal: row[0], labelAr: row[1], stars: row[2],
      coins: row[3] + sc * (maxedOut ? 8 : 12),
      scorePoints: maxedOut ? 50 + sc * 25 : M.max(100, (p - s + 4) * 150 + sc * 50 + (s === 1 ? 300 : 0))
    };
  }

  /* ------------------------------------------------ Simulation State */
  function createHoleState(holeIndex, opts) {
    var idx = clamp(M.floor(finite(holeIndex, 0)), 0, HOLES.length - 1);
    var hole = HOLES[idx], rd = opts && opts.dda && typeof opts.dda === 'object' ? opts.dda : {};
    var g0 = sampleGround(hole, hole.tee.x, hole.tee.z, hole.tee.y + 0.5);
    var y0 = (g0 ? g0.y : hole.tee.y) + BALL_R;
    return {
      holeIndex: idx, holeId: hole.id, hole: hole, phase: 'aim',
      strokes: 0, holeTime: 0, strokeTime: 0, restTimer: 0,
      ball: { x: hole.tee.x, y: y0, z: hole.tee.z, vx: 0, vy: 0, vz: 0, r: BALL_R, spinX: 0, spinY: 0, spinZ: 0, grounded: true, surface: g0 ? g0.surface : 'fairway', inCup: false, lipoutCooldown: 0 },
      lastSafe: { x: hole.tee.x, y: y0, z: hole.tee.z },
      aimYaw: hole.defaultYaw, power: 0, collectedStars: [], oobCount: 0, maxedOut: false, result: null,
      dda: { cupScale: clamp(finite(rd.cupScale, 1), 0.85, 1.2), previewScale: clamp(finite(rd.previewScale, 1), 0.65, 1.3), gateScale: clamp(finite(rd.gateScale, 1), 0.72, 1.25) },
      _padCd: [], _wallSfxCd: 0
    };
  }

  function shoot(state, yaw, power) {
    if (!state || state.phase !== 'aim') return [];
    var p = clamp(finite(power, 0), 0, 1), speed = powerToSpeed(p);
    if (speed <= 0) return [];
    var a = finite(yaw, state.aimYaw), b = state.ball;
    state.lastSafe = { x: b.x, y: b.y, z: b.z };
    state.aimYaw = a; state.power = p;
    state.strokes++; state.strokeTime = 0; state.restTimer = 0; state.phase = 'rolling';
    b.vx = M.cos(a) * speed; b.vz = M.sin(a) * speed;
    var g = sampleGround(state.hole, b.x, b.z, b.y);
    b.vy = g ? b.vx * g.slopeX + b.vz * g.slopeZ : 0;
    b.grounded = !!g; b.lipoutCooldown = 0;
    state._padCd = []; state._wallSfxCd = 0;
    return [{ type: 'strike', x: b.x, y: b.y, z: b.z, power: p, speed: speed }];
  }

  function resolveWall(b, w, ev, emitW) {
    var ht = (w.thickness || 0.45) * 0.5, wy = w.y || 0, wh = w.h != null ? w.h : 0.75;
    if (b.y + BALL_R <= wy - 0.12 || b.y - BALL_R >= wy + wh) return false;
    var abx = w.x2 - w.x1, abz = w.z2 - w.z1, l2 = abx * abx + abz * abz;
    if (l2 < 1e-8) return false;
    var t = clamp(((b.x - w.x1) * abx + (b.z - w.z1) * abz) / l2, 0, 1);
    var px = w.x1 + abx * t, pz = w.z1 + abz * t, dx = b.x - px, dz = b.z - pz, dist = M.hypot(dx, dz), minD = BALL_R + ht;
    if (dist >= minD) return false;
    var nx = dist > 1e-6 ? dx / dist : -abz / M.sqrt(l2), nz = dist > 1e-6 ? dz / dist : abx / M.sqrt(l2);
    b.x = px + nx * (minD + 1e-4); b.z = pz + nz * (minD + 1e-4);
    var vn = b.vx * nx + b.vz * nz;
    if (vn < 0) {
      var r = w.restitution != null ? w.restitution : 0.8;
      b.vx -= (1 + r) * vn * nx; b.vz -= (1 + r) * vn * nz;
      if (emitW && ev && -vn > 0.45) ev.push({ type: 'wall', x: b.x, y: b.y, z: b.z, mat: w.mat, impact: -vn });
      return true;
    }
    return false;
  }

  function resolveBumper(b, bmp, ev) {
    var by = bmp.y || 0, bh = bmp.h != null ? bmp.h : 1;
    if (b.y + BALL_R <= by - 0.12 || b.y - BALL_R >= by + bh) return false;
    var dx = b.x - bmp.x, dz = b.z - bmp.z, dist = M.hypot(dx, dz), minD = bmp.r + BALL_R;
    if (dist >= minD) return false;
    var nx = dist > 1e-6 ? dx / dist : 1, nz = dist > 1e-6 ? dz / dist : 0;
    b.x = bmp.x + nx * (minD + 1e-4); b.z = bmp.z + nz * (minD + 1e-4);
    var vn = b.vx * nx + b.vz * nz, bnc = bmp.bounce || 1.3;
    if (vn < 0) { b.vx -= (1 + bnc) * vn * nx; b.vz -= (1 + bnc) * vn * nz; }
    else { b.vx += nx * 5.5; b.vz += nz * 5.5; }
    var spd = M.hypot(b.vx, b.vz);
    if (spd < 6.5) { b.vx = nx * 6.5; b.vz = nz * 6.5; }
    else if (spd > 20.5) { var s = 20.5 / spd; b.vx *= s; b.vz *= s; }
    if (ev) ev.push({ type: 'bumper', id: bmp.id, kind: bmp.kind, x: bmp.x, y: by, z: bmp.z, impact: M.abs(vn) + 4 });
    return true;
  }

  function resolveGate(b, g, pos, ev) {
    var gy = pos.y, gh = g.h != null ? g.h : 1.5;
    if (b.y + BALL_R <= gy - 0.12 || b.y - BALL_R >= gy + gh) return false;
    var hw = g.w * 0.5, hd = g.d * 0.5;
    var cx = clamp(b.x, pos.x - hw, pos.x + hw), cz = clamp(b.z, pos.z - hd, pos.z + hd);
    var dx = b.x - cx, dz = b.z - cz, dist = M.hypot(dx, dz);
    if (dist >= BALL_R) return false;
    var nx, nz, pen;
    if (dist > 1e-6) { nx = dx / dist; nz = dz / dist; pen = BALL_R - dist; }
    else {
      var ox = hw - M.abs(b.x - pos.x), oz = hd - M.abs(b.z - pos.z);
      if (ox < oz) { nx = b.x >= pos.x ? 1 : -1; nz = 0; pen = ox + BALL_R; }
      else { nx = 0; nz = b.z >= pos.z ? 1 : -1; pen = oz + BALL_R; }
    }
    b.x += nx * (pen + 1e-4); b.z += nz * (pen + 1e-4);
    var vn = b.vx * nx + b.vz * nz;
    if (vn < 0) { b.vx -= 1.72 * vn * nx; b.vz -= 1.72 * vn * nz; }
    else { b.vx += nx * 2.4; b.vz += nz * 2.4; }
    if (ev) ev.push({ type: 'gate', id: g.id, kind: g.kind, x: pos.x, y: gy, z: pos.z, impact: M.abs(vn) + 2 });
    return true;
  }

  function resolveDeckSides(b, hole) {
    for (var i = 0; i < hole.decks.length; i++) {
      var d = hole.decks[i];
      if (d.surface === 'water' || d.thickness <= 0.35) continue;
      var cx = clamp(b.x, d.x - d.w * 0.5, d.x + d.w * 0.5), cz = clamp(b.z, d.z - d.d * 0.5, d.z + d.d * 0.5);
      var dx = b.x - cx, dz = b.z - cz, dist = M.hypot(dx, dz);
      if (dist <= 1e-6 || dist >= BALL_R) continue;
      var topY = deckY(d, cx, cz);
      if (b.y >= topY - 0.12 || b.y <= topY - d.thickness) continue;
      var nx = dx / dist, nz = dz / dist;
      b.x = cx + nx * (BALL_R + 1e-4); b.z = cz + nz * (BALL_R + 1e-4);
      var vn = b.vx * nx + b.vz * nz;
      if (vn < 0) { b.vx -= 1.55 * vn * nx; b.vz -= 1.55 * vn * nz; }
    }
  }

  function stepSub(hole, b, dda, holeTime, dt, padCd, ctx, ev) {
    var gAcc = hole.gravity || 22, i;
    if (b.lipoutCooldown > 0) b.lipoutCooldown = M.max(0, b.lipoutCooldown - dt);
    for (i = 0; i < padCd.length; i++) if (padCd[i] > 0) padCd[i] = M.max(0, padCd[i] - dt);

    var prevY = b.y, prevG = b.grounded ? sampleGround(hole, b.x, b.z, b.y) : null;
    var prevSurf = prevG ? prevG.surface : b.surface;

    if (b.grounded && prevG) {
      var sf = SURF[prevG.surface] || SURF.fairway, sx = prevG.slopeX, sz = prevG.slopeZ, den = 1 + sx * sx + sz * sz;
      b.vx += (-0.78 * gAcc * sx / den) * dt; b.vz += (-0.78 * gAcc * sz / den) * dt;
      var spd = M.hypot(b.vx, b.vz);
      if (spd > 1e-5) {
        var dec = (sf.drag * spd + sf.coulomb) * dt;
        if (dec >= spd) { b.vx = 0; b.vz = 0; }
        else { var k = (spd - dec) / spd; b.vx *= k; b.vz *= k; }
      }
      b.x += b.vx * dt; b.z += b.vz * dt; b.vy = b.vx * sx + b.vz * sz;
    } else {
      b.grounded = false; b.vy -= gAcc * dt;
      var ad = M.max(0.95, 1 - 0.04 * dt);
      b.vx *= ad; b.vz *= ad; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
    }

    var g = sampleGround(hole, b.x, b.z, b.grounded ? prevY : M.max(prevY, b.y));
    if (b.grounded) {
      if (!g) {
        b.grounded = false;
        if (prevSurf === 'ramp' && b.vy > 0.8) b.vy = M.max(b.vy * 1.15, 3.2);
      } else {
        var ty = g.y + BALL_R, drop = prevY - ty;
        if (prevSurf === 'ramp' && g.surface !== 'ramp' && b.vy > 1.2 && drop >= -0.05) {
          b.grounded = false; b.vy = M.max(b.vy * 1.15, 3.2); b.y = prevY + b.vy * dt;
        } else if (drop > 0.22) {
          b.grounded = false; b.y = prevY + b.vy * dt;
        } else {
          b.y = ty; b.surface = g.surface; b.vy = b.vx * g.slopeX + b.vz * g.slopeZ;
          if (g.surface === 'sand' && prevSurf !== 'sand' && ev) ev.push({ type: 'sand', x: b.x, y: b.y, z: b.z });
          if (g.surface === 'water') return { oob: 'water' };
        }
      }
    } else if (g && b.y - BALL_R <= g.y && prevY - BALL_R >= g.y - 0.35 && b.vy <= 0.5) {
      if (g.surface === 'water') { b.y = g.y + BALL_R; return { oob: 'water' }; }
      b.y = g.y + BALL_R; b.surface = g.surface;
      var lsf = SURF[g.surface] || SURF.fairway, imp = -b.vy;
      if (g.surface === 'sand' && ev) ev.push({ type: 'sand', x: b.x, y: b.y, z: b.z });
      if (imp > 2.2) { b.vy = imp * lsf.restit; b.vx *= lsf.bounceKeep; b.vz *= lsf.bounceKeep; }
      else { b.grounded = true; b.vy = b.vx * g.slopeX + b.vz * g.slopeZ; }
    } else {
      resolveDeckSides(b, hole);
    }

    var emitW = ctx.wallSfxCd <= 0;
    for (i = 0; i < hole.walls.length; i++) {
      if (resolveWall(b, hole.walls[i], ev, emitW)) { ctx.bounced = true; if (emitW) { ctx.wallSfxCd = 0.045; emitW = false; } }
    }
    for (i = 0; i < hole.bumpers.length; i++) if (resolveBumper(b, hole.bumpers[i], ev)) ctx.bounced = true;
    for (i = 0; i < hole.gates.length; i++) {
      var gObj = hole.gates[i];
      if (resolveGate(b, gObj, getGatePos(gObj, holeTime, dda.gateScale), ev)) ctx.bounced = true;
    }
    for (i = 0; i < hole.boostPads.length; i++) {
      if (padCd[i] > 0) continue;
      var pad = hole.boostPads[i];
      if (M.abs(b.x - pad.x) <= pad.w * 0.5 && M.abs(b.z - pad.z) <= pad.d * 0.5 && M.abs((b.y - BALL_R) - pad.y) <= 0.55) {
        var dl = M.hypot(pad.dirX, pad.dirZ) || 1, ux = pad.dirX / dl, uz = pad.dirZ / dl;
        var px = -uz, pz = ux, sv = clamp((b.vx * px + b.vz * pz) * 0.25, -2, 2);
        b.vx = ux * pad.speed + px * sv; b.vz = uz * pad.speed + pz * sv;
        if (pad.liftY > 0) { b.vy = pad.liftY; b.grounded = false; }
        padCd[i] = 0.35;
        if (ev) ev.push({ type: 'boost', x: pad.x, y: pad.y, z: pad.z, liftY: pad.liftY });
      }
    }

    b.spinX = b.vz / BALL_R; b.spinZ = -b.vx / BALL_R; b.spinY *= M.max(0, 1 - 2 * dt);

    var cup = hole.cup;
    if (M.abs((b.y - BALL_R) - cup.y) <= 0.45) {
      var cdx = cup.x - b.x, cdz = cup.z - b.z, cd = M.hypot(cdx, cdz);
      var cupR = CUP_R * dda.cupScale, maxCap = 8.4 * dda.cupScale, hSpd = M.hypot(b.vx, b.vz);
      if (cd < cupR * 1.18 && cd > 1e-4 && hSpd < maxCap * 1.08 && b.lipoutCooldown <= 0) {
        var pull = (1 - cd / (cupR * 1.18)) * 13.5 * dt;
        b.vx += (cdx / cd) * pull; b.vz += (cdz / cd) * pull;
      }
      if (cd <= cupR * 0.88 && b.lipoutCooldown <= 0) {
        if (hSpd <= maxCap) {
          b.x = cup.x; b.y = cup.y - 0.16; b.z = cup.z;
          b.vx = b.vy = b.vz = 0; b.grounded = true; b.inCup = true;
          return { cup: true };
        }
        var ang = M.atan2(b.vz, b.vx), defl = (cdx * b.vz - cdz * b.vx >= 0 ? 1 : -1) * 0.28;
        b.vx = M.cos(ang + defl) * hSpd * 0.72; b.vz = M.sin(ang + defl) * hSpd * 0.72;
        b.vy = M.max(b.vy, 1); b.grounded = false; b.lipoutCooldown = 0.35;
        if (ev) ev.push({ type: 'lipout', x: cup.x, y: cup.y, z: cup.z, speed: hSpd });
      }
    }
    return b.y < hole.oobY ? { oob: 'fall' } : null;
  }

  function finishStroke(state, events, isOob, oobReason) {
    var hole = state.hole, b = state.ball;
    if (isOob) {
      state.oobCount++; state.strokes++;
      events.push({ type: 'oob', reason: oobReason, x: b.x, y: b.y, z: b.z });
      b.x = state.lastSafe.x; b.y = state.lastSafe.y; b.z = state.lastSafe.z;
    }
    var g = sampleGround(hole, b.x, b.z, b.y + 0.3);
    if (!isOob && g) b.y = g.y + BALL_R;
    b.vx = b.vy = b.vz = 0; b.grounded = true;
    b.surface = g ? g.surface : 'fairway';
    state.strokeTime = 0; state.restTimer = 0;
    if (state.strokes >= hole.maxStrokes) {
      state.maxedOut = true; state.phase = 'holed';
      state.result = scoreHole(state.strokes, hole.par, state.collectedStars.length, true);
      events.push({ type: 'stop', x: b.x, y: b.y, z: b.z, maxedOut: true });
    } else {
      state.phase = 'aim';
      if (!isOob) {
        state.aimYaw = M.atan2(hole.cup.z - b.z, hole.cup.x - b.x);
        events.push({ type: 'stop', x: b.x, y: b.y, z: b.z, maxedOut: false });
      }
    }
  }

  function step(st, dt) {
    if (!st) return [];
    var stepDt = clamp(finite(dt, FIXED_DT), 0.001, 0.05);
    st.holeTime += stepDt;
    if (st.phase !== 'rolling') return [];

    var hole = st.hole, b = st.ball, ev = [];
    st.strokeTime += stepDt;
    var nSub = clamp(M.max(M.ceil(stepDt * 120), M.ceil((M.max(M.hypot(b.vx, b.vy, b.vz), 8) * stepDt) / (0.30 * BALL_R))), 1, 16);
    var subDt = stepDt / nSub, ctx = { wallSfxCd: st._wallSfxCd || 0, bounced: false };

    for (var s = 0; s < nSub; s++) {
      if (ctx.wallSfxCd > 0) ctx.wallSfxCd = M.max(0, ctx.wallSfxCd - subDt);
      var out = stepSub(hole, b, st.dda, st.holeTime - stepDt + (s + 1) * subDt, subDt, st._padCd, ctx, ev);

      for (var si = 0; si < hole.stars.length; si++) {
        var o = hole.stars[si];
        if (st.collectedStars.indexOf(o.id) === -1 && M.hypot(b.x - o.x, b.y - o.y, b.z - o.z) <= 0.95) {
          st.collectedStars.push(o.id);
          ev.push({ type: 'star', id: o.id, x: o.x, y: o.y, z: o.z, count: st.collectedStars.length });
        }
      }
      if (out && out.cup) {
        st.phase = 'holed';
        st.result = scoreHole(st.strokes, hole.par, st.collectedStars.length, false);
        ev.push({ type: 'cup', x: hole.cup.x, y: hole.cup.y, z: hole.cup.z, result: st.result });
        break;
      }
      if (out && out.oob) { finishStroke(st, ev, true, out.oob); break; }

      if (b.grounded) {
        var cg = sampleGround(hole, b.x, b.z, b.y);
        var sf = cg && SURF[cg.surface] ? SURF[cg.surface] : SURF.fairway;
        var slAcc = cg ? 0.78 * (hole.gravity || 22) * M.hypot(cg.slopeX, cg.slopeZ) : 0;
        var hSpd = M.hypot(b.vx, b.vz);
        st.restTimer = (hSpd < 0.14 && slAcc < sf.coulomb * 0.95) ? st.restTimer + (hSpd < 0.04 ? subDt * 3 : subDt) : 0;
      } else { st.restTimer = 0; }

      if (st.restTimer >= 0.22 || st.strokeTime >= MAX_STROKE_TIME) {
        var gEnd = sampleGround(hole, b.x, b.z, b.y + 0.3), bad = !gEnd || gEnd.surface === 'water';
        finishStroke(st, ev, bad, gEnd ? 'water' : 'fall');
        if (bad && !st.maxedOut) ev.push({ type: 'stop', x: b.x, y: b.y, z: b.z, maxedOut: false });
        break;
      }
    }
    st._wallSfxCd = ctx.wallSfxCd;
    return ev;
  }

  function predictTrajectory(st, yaw, power, maxPoints) {
    if (!st) return { points: [], bounced: false, landing: null };
    var speed = powerToSpeed(clamp(finite(power, 0), 0, 1));
    if (speed <= 0) return { points: [], bounced: false, landing: null };
    var hole = st.hole, a = finite(yaw, st.aimYaw);
    var capPts = clamp(M.round(finite(maxPoints, 24) * (st.dda ? st.dda.previewScale : 1)), 8, 40);
    var b = { x: st.ball.x, y: st.ball.y, z: st.ball.z, vx: M.cos(a) * speed, vy: 0, vz: M.sin(a) * speed, r: BALL_R, spinX: 0, spinY: 0, spinZ: 0, grounded: true, surface: st.ball.surface, inCup: false, lipoutCooldown: 0 };
    var g0 = sampleGround(hole, b.x, b.z, b.y);
    b.vy = g0 ? b.vx * g0.slopeX + b.vz * g0.slopeZ : 0; b.grounded = !!g0;

    var padCd = [], ctx = { wallSfxCd: 0, bounced: false };
    var pts = [{ x: b.x, y: b.y, z: b.z }], land = null, postB = 0, wasAir = false;
    var simT = st.holeTime, subDt = 1 / 120, lx = b.x, ly = b.y, lz = b.z;

    for (var i = 0; i < 260 && pts.length < capPts; i++) {
      simT += subDt;
      var out = stepSub(hole, b, st.dda, simT, subDt, padCd, ctx, null);
      if (!b.grounded) wasAir = true;
      else if (wasAir && !land) { land = { x: b.x, y: b.y - BALL_R, z: b.z, surface: b.surface }; wasAir = false; }
      if (M.hypot(b.x - lx, b.y - ly, b.z - lz) >= 0.48) {
        pts.push({ x: b.x, y: b.y, z: b.z }); lx = b.x; ly = b.y; lz = b.z;
        if (ctx.bounced && ++postB >= 7) break;
      }
      if (out && out.cup) { pts.push({ x: hole.cup.x, y: hole.cup.y + 0.05, z: hole.cup.z }); land = { x: hole.cup.x, y: hole.cup.y, z: hole.cup.z, surface: 'green' }; break; }
      if (out && out.oob) { land = { x: b.x, y: b.y - BALL_R, z: b.z, surface: out.oob === 'water' ? 'water' : 'void' }; break; }
      if (b.grounded && M.hypot(b.vx, b.vz) < 0.25) { land = { x: b.x, y: b.y - BALL_R, z: b.z, surface: b.surface }; break; }
    }
    if (!land && pts.length) {
      var lp = pts[pts.length - 1], lg = sampleGround(hole, lp.x, lp.z, lp.y);
      land = { x: lp.x, y: lg ? lg.y : lp.y - BALL_R, z: lp.z, surface: lg ? lg.surface : 'void' };
    }
    return { points: pts, bounced: ctx.bounced, landing: land };
  }

  var GolfPhysics = {
    VERSION:VERSION, SAVE_KEY:SAVE_KEY, BALL_R:BALL_R, CUP_R:CUP_R, MAX_POWER_SPEED:MAX_POWER_SPEED,
    FIXED_DT:FIXED_DT, MAX_STROKE_TIME:MAX_STROKE_TIME, TOTAL_PAR:TOTAL_PAR, ZONES:ZONES, SKINS:SKINS, HOLES:HOLES,
    clamp:clamp, lerp:lerp, defaultSave:defaultSave, sanitizeSave:sanitizeSave, buySkin:buySkin, selectSkin:selectSkin,
    sampleGround:sampleGround, getGatePos:getGatePos, powerToSpeed:powerToSpeed, createHoleState:createHoleState,
    shoot:shoot, step:step, predictTrajectory:predictTrajectory, scoreHole:scoreHole
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = GolfPhysics;
  if (typeof root !== 'undefined') root.GolfPhysics = GolfPhysics;
})(typeof window !== 'undefined' ? window : globalThis);

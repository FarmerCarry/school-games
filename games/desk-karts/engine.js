/* Desk Karts 3D (سباق المكاتب) — Pure deterministic 3-Lane Desk Dash Kart engine.
 * UMD export (module.exports in Node, window.DeskKartsEngine in browser).
 * Zero DOM, zero timers, zero Math.random, zero external runtime dependencies. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.DeskKartsEngine = factory();
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this), function () {
  'use strict';

  var LAPS = 1;
  var LANES = [-1, 0, 1];
  var LANE_W = 4.1;
  var LANE_OFFS = [-LANE_W, 0, LANE_W];
  var ROAD_HW = 6.9;
  var KART_R = 1.25;
  var FIXED_DT = 1 / 60;
  var SAMPLES = 240;

  var CRUISE_SPEED = 22.5;
  var BOOST_SPEED = 33.5;
  var ROCKET_SPEED = 38.5;
  var DASH_SPEED = 30.5;
  var DASH_DUR = 0.58;
  var DASH_CD = 2.4;
  var ACCEL = 38.0;
  var GRAVITY = 28.0;
  var SAVE_VERSION = 4;

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function wrapAngle(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }
  function wrapS(len, s) {
    s = s % len;
    return s < 0 ? s + len : s;
  }
  function wrapDelta(ds, len) {
    if (ds > len * 0.5) ds -= len;
    if (ds < -len * 0.5) ds += len;
    return ds;
  }

  function makeRng(seed) {
    var s = (seed >>> 0) || 1337;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0;
      var t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* --------------------------------------------------------------- Catalogs */
  var ITEMS = {
    plane:  { id: 'plane',  name: 'طائرة ورقية',  icon: '✈️', color: 0xff3d7f },
    shell:  { id: 'shell',  name: 'ممحاة خارقة',  icon: '💥', color: 0x29e3ff },
    rocket: { id: 'rocket', name: 'صاروخ التيربو', icon: '🚀', color: 0xff5a36 },
    shield: { id: 'shield', name: 'درع المطاط',   icon: '🛡️', color: 0x38e890 }
  };

  var BODIES = [
    { id: 0, name: 'الممحاة السريعة', cost: 0,   tag: 'classic' },
    { id: 1, name: 'صاروخ القلم',    cost: 50,  tag: 'rocket' },
    { id: 2, name: 'باص المدرسة',    cost: 100, tag: 'bus' },
    { id: 3, name: 'البطل الخارق',   cost: 160, tag: 'buggy' }
  ];

  var PAINTS = [
    { id: 0, name: 'أحمر ناري',     cost: 0,  hex: 0xff4252, css: '#ff4252', trim: 0xffd54f },
    { id: 1, name: 'أزرق سماوي',    cost: 0,  hex: 0x22a7ff, css: '#22a7ff', trim: 0xffffff },
    { id: 2, name: 'أصفر ذهبي',     cost: 30, hex: 0xffc400, css: '#ffc400', trim: 0x2a314a },
    { id: 3, name: 'أخضر نيون',     cost: 45, hex: 0x28d96c, css: '#28d96c', trim: 0xfff176 },
    { id: 4, name: 'بنفسجي ملكي',   cost: 70, hex: 0x9b51ff, css: '#9b51ff', trim: 0x64ffda },
    { id: 5, name: 'برتقالي تيربو', cost: 90, hex: 0xff7722, css: '#ff7722', trim: 0xfff59d }
  ];

  var BOT_PRESETS = [
    { name: 'زيكو',  body: 1, hex: 0xffc400, trim: 0x2a314a, helmet: 0x22a7ff },
    { name: 'ميمي',  body: 2, hex: 0x28d96c, trim: 0xffffff, helmet: 0xff6b9d },
    { name: 'بومبو', body: 3, hex: 0x9b51ff, trim: 0xffd54f, helmet: 0xff9f1c }
  ];

  /* --------------------------------------------------------------- 3 Colorful School-Desk Worlds */
  // Sweeping ~900-unit circuits for crisp 30–35s 1-lap sprints with generous curve radii & auto-drift bends!
  var TRACKS = [
    {
      id: '1-1', name: 'مكتب الحساب', shortName: 'الحساب', theme: 'math', hw: ROAD_HW,
      deskColor: 0xd99b58, matColor: 0xfcf8ec, roadColor: 0x456290, curbA: 0xff5252, curbB: 0xffffff, skyColor: 0x8cd8ff,
      pts: [
        [-68, 72], [0, 76], [76, 72], [134, 48], [142, -16],
        [106, -74], [32, -62], [-28, -80], [-108, -68], [-142, -14], [-128, 52]
      ],
      boosts: [
        { u: 0.08, lane: 0 }, { u: 0.24, lane: 1 }, { u: 0.44, lane: -1 },
        { u: 0.63, lane: 0 }, { u: 0.82, lane: 1 }, { u: 0.93, lane: 0 }
      ],
      ramps: [{ u: 0.34, lane: 0 }, { u: 0.74, lane: 0 }],
      erasers: [
        { u: 0.16, lane: -1 }, { u: 0.29, lane: 1 }, { u: 0.49, lane: 0 },
        { u: 0.68, lane: -1 }, { u: 0.86, lane: 1 }
      ],
      inks: [
        { u: 0.40, lane: 1 }, { u: 0.58, lane: -1 }, { u: 0.79, lane: 0 }
      ],
      itemRows: [0.12, 0.37, 0.60, 0.83],
      coinLines: [
        { u: 0.06, lane: 0, count: 4 }, { u: 0.22, lane: 1, count: 4 },
        { u: 0.45, lane: -1, count: 4 }, { u: 0.73, lane: 0, count: 4 },
        { u: 0.91, lane: 0, count: 4 }
      ]
    },
    {
      id: '1-2', name: 'طاولة الرسم', shortName: 'الرسم', theme: 'art', hw: ROAD_HW,
      deskColor: 0xe5b071, matColor: 0x2eb88c, roadColor: 0x248c6c, curbA: 0xffca28, curbB: 0xffffff, skyColor: 0x9ce4ff,
      pts: [
        [-72, 76], [4, 78], [84, 74], [144, 42], [136, -34],
        [86, -84], [22, -46], [-44, -84], [-116, -68], [-146, -6], [-134, 56]
      ],
      boosts: [
        { u: 0.09, lane: -1 }, { u: 0.26, lane: 0 }, { u: 0.47, lane: 1 },
        { u: 0.66, lane: -1 }, { u: 0.84, lane: 0 }, { u: 0.94, lane: 1 }
      ],
      ramps: [{ u: 0.21, lane: 0 }, { u: 0.55, lane: 0 }, { u: 0.80, lane: -1 }],
      erasers: [
        { u: 0.14, lane: 1 }, { u: 0.32, lane: -1 }, { u: 0.44, lane: 0 },
        { u: 0.62, lane: 1 }, { u: 0.74, lane: -1 }, { u: 0.89, lane: 0 }
      ],
      inks: [
        { u: 0.29, lane: 1 }, { u: 0.51, lane: -1 }, { u: 0.70, lane: 0 }, { u: 0.86, lane: 1 }
      ],
      itemRows: [0.11, 0.35, 0.58, 0.82],
      coinLines: [
        { u: 0.07, lane: -1, count: 4 }, { u: 0.21, lane: 0, count: 4 },
        { u: 0.47, lane: 1, count: 4 }, { u: 0.66, lane: -1, count: 4 },
        { u: 0.92, lane: 1, count: 4 }
      ]
    },
    {
      id: '1-3', name: 'منضدة العلوم', shortName: 'العلوم', theme: 'science', hw: ROAD_HW,
      deskColor: 0xd0c9bc, matColor: 0x2d78bf, roadColor: 0x275796, curbA: 0x4de6b8, curbB: 0xffffff, skyColor: 0xa2dcff,
      pts: [
        [-78, 80], [6, 82], [92, 76], [148, 36], [142, -38],
        [92, -88], [26, -50], [-28, -90], [-108, -76], [-150, -14], [-138, 58]
      ],
      boosts: [
        { u: 0.08, lane: 1 }, { u: 0.23, lane: -1 }, { u: 0.42, lane: 0 },
        { u: 0.60, lane: 1 }, { u: 0.76, lane: -1 }, { u: 0.92, lane: 0 }
      ],
      ramps: [{ u: 0.19, lane: 0 }, { u: 0.50, lane: 1 }, { u: 0.78, lane: 0 }],
      erasers: [
        { u: 0.13, lane: 0 }, { u: 0.28, lane: 1 }, { u: 0.39, lane: -1 },
        { u: 0.56, lane: 0 }, { u: 0.68, lane: 1 }, { u: 0.85, lane: -1 }
      ],
      inks: [
        { u: 0.25, lane: 0 }, { u: 0.46, lane: 1 }, { u: 0.64, lane: -1 }, { u: 0.89, lane: 1 }
      ],
      itemRows: [0.10, 0.33, 0.55, 0.79],
      coinLines: [
        { u: 0.06, lane: 1, count: 4 }, { u: 0.23, lane: -1, count: 4 },
        { u: 0.42, lane: 0, count: 4 }, { u: 0.60, lane: 1, count: 4 },
        { u: 0.90, lane: 0, count: 4 }
      ]
    }
  ];

  /* --------------------------------------------------------------- Catmull-Rom Track Builder */
  function catmull(p0, p1, p2, p3, t) {
    var t2 = t * t, t3 = t2 * t;
    return 0.5 * (
      (2 * p1) +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3
    );
  }

  var trackCache = {};

  function buildTrack(idx) {
    idx = clamp(idx | 0, 0, TRACKS.length - 1);
    if (trackCache[idx]) return trackCache[idx];
    var def = TRACKS[idx];
    var pts = def.pts;
    var M = pts.length;

    // Dense raw polyline
    var raw = [];
    var sub = 28;
    for (var i = 0; i < M; i++) {
      var p0 = pts[(i - 1 + M) % M];
      var p1 = pts[i];
      var p2 = pts[(i + 1) % M];
      var p3 = pts[(i + 2) % M];
      for (var k = 0; k < sub; k++) {
        var t = k / sub;
        raw.push({
          x: catmull(p0[0], p1[0], p2[0], p3[0], t),
          z: catmull(p0[1], p1[1], p2[1], p3[1], t)
        });
      }
    }

    var cum = [0];
    var total = 0;
    for (i = 1; i <= raw.length; i++) {
      var a = raw[i - 1], b = raw[i % raw.length];
      total += Math.hypot(b.x - a.x, b.z - a.z);
      cum.push(total);
    }

    // Even arc-length resampling
    var samples = [];
    var ri = 0;
    var minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
    for (i = 0; i < SAMPLES; i++) {
      var target = (i / SAMPLES) * total;
      while (ri < raw.length - 1 && cum[ri + 1] < target) ri++;
      var seg = Math.max(1e-6, cum[ri + 1] - cum[ri]);
      var f = (target - cum[ri]) / seg;
      var ra = raw[ri], rb = raw[(ri + 1) % raw.length];
      var x = lerp(ra.x, rb.x, f);
      var z = lerp(ra.z, rb.z, f);
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
      samples.push({ idx: i, s: target, x: x, z: z, tx: 1, tz: 0, nx: 0, nz: 1, ang: 0, curv: 0 });
    }

    // Tangents, right-hand normals (tx, tz) -> right normal (-tz, tx), and signed curvature for Auto-Drift!
    for (i = 0; i < SAMPLES; i++) {
      var prev = samples[(i - 1 + SAMPLES) % SAMPLES];
      var next = samples[(i + 1) % SAMPLES];
      var dx = next.x - prev.x, dz = next.z - prev.z;
      var d = Math.hypot(dx, dz) || 1;
      var tx = dx / d, tz = dz / d;
      samples[i].tx = tx;
      samples[i].tz = tz;
      samples[i].nx = -tz;
      samples[i].nz = tx;
      samples[i].ang = Math.atan2(tz, tx);
    }
    var segLen = total / SAMPLES;
    for (i = 0; i < SAMPLES; i++) {
      var pA = samples[(i - 3 + SAMPLES) % SAMPLES];
      var pB = samples[(i + 3) % SAMPLES];
      var dAng = wrapAngle(pB.ang - pA.ang);
      samples[i].curv = dAng / (segLen * 6);
    }

    var L = {
      index: idx,
      id: def.id,
      name: def.name,
      shortName: def.shortName,
      theme: def.theme,
      hw: def.hw,
      deskColor: def.deskColor,
      matColor: def.matColor,
      roadColor: def.roadColor,
      curbA: def.curbA,
      curbB: def.curbB,
      skyColor: def.skyColor,
      len: total,
      segLen: segLen,
      samples: samples,
      bounds: { minX: minX, maxX: maxX, minZ: minZ, maxZ: maxZ },
      boosts: [],
      ramps: [],
      erasers: [],
      inks: [],
      itemSpawns: [],
      coinSpawns: []
    };

    function place(u, lane) {
      var sp = sampleAt(L, u * L.len);
      var off = LANE_OFFS[lane + 1];
      return {
        s: sp.s, u: u, lane: lane, off: off,
        x: sp.x + sp.nx * off, z: sp.z + sp.nz * off,
        tx: sp.tx, tz: sp.tz, nx: sp.nx, nz: sp.nz, ang: sp.ang
      };
    }

    for (i = 0; i < def.boosts.length; i++) L.boosts.push(place(def.boosts[i].u, def.boosts[i].lane));
    for (i = 0; i < def.ramps.length; i++) L.ramps.push(place(def.ramps[i].u, def.ramps[i].lane));
    for (i = 0; i < def.erasers.length; i++) {
      var er = place(def.erasers[i].u, def.erasers[i].lane);
      er.r = 1.65;
      L.erasers.push(er);
    }
    for (i = 0; i < def.inks.length; i++) {
      var ik = place(def.inks[i].u, def.inks[i].lane);
      ik.r = 2.05;
      L.inks.push(ik);
    }
    for (i = 0; i < def.itemRows.length; i++) {
      for (var li = -1; li <= 1; li++) L.itemSpawns.push(place(def.itemRows[i], li));
    }
    for (i = 0; i < def.coinLines.length; i++) {
      var cl = def.coinLines[i];
      for (var ci = 0; ci < cl.count; ci++) {
        var cu = (cl.u + (ci * 6.0) / L.len) % 1;
        L.coinSpawns.push(place(cu, cl.lane));
      }
    }

    trackCache[idx] = L;
    return L;
  }

  function sampleAt(L, s) {
    s = wrapS(L.len, s);
    var fIdx = (s / L.len) * L.samples.length;
    var i0 = Math.floor(fIdx) % L.samples.length;
    var i1 = (i0 + 1) % L.samples.length;
    var t = fIdx - Math.floor(fIdx);
    var a = L.samples[i0], b = L.samples[i1];
    var tx = lerp(a.tx, b.tx, t), tz = lerp(a.tz, b.tz, t);
    var tl = Math.hypot(tx, tz) || 1;
    tx /= tl; tz /= tl;
    return {
      idx: i0, s: s,
      x: lerp(a.x, b.x, t), z: lerp(a.z, b.z, t),
      tx: tx, tz: tz, nx: -tz, nz: tx,
      ang: Math.atan2(tz, tx),
      curv: lerp(a.curv, b.curv, t)
    };
  }

  /* --------------------------------------------------------------- World Creation */
  function create(opts) {
    opts = opts || {};
    var trackIdx = clamp((opts.track | 0), 0, TRACKS.length - 1);
    var L = buildTrack(trackIdx);
    var duo = !!opts.duo;
    var aiPace = clamp(opts.aiPace != null ? opts.aiPace : 0.86, 0.70, 1.12);
    var p1Body = clamp((opts.body | 0), 0, BODIES.length - 1);
    var p1Paint = clamp((opts.paint | 0), 0, PAINTS.length - 1);
    var rng = makeRng(opts.seed || 1337);

    var karts = [];
    // Starting grid: crisp side-by-side formation at start line
    var startSpecs = duo
      ? [
          { lane: -1, sOff: 0,    human: true,  name: 'اللاعب 1', body: p1Body, paint: PAINTS[p1Paint], helmet: 0xffffff },
          { lane: 1,  sOff: 0,    human: true,  name: 'اللاعب 2', body: 0,      paint: PAINTS[1],       helmet: 0xffd54f },
          { lane: 0,  sOff: -5.2, human: false, name: BOT_PRESETS[0].name, body: BOT_PRESETS[0].body, paint: BOT_PRESETS[0], helmet: BOT_PRESETS[0].helmet },
          { lane: -1, sOff: -9.5, human: false, name: BOT_PRESETS[1].name, body: BOT_PRESETS[1].body, paint: BOT_PRESETS[1], helmet: BOT_PRESETS[1].helmet }
        ]
      : [
          { lane: 0,  sOff: 0,    human: true,  name: 'أنت',              body: p1Body, paint: PAINTS[p1Paint], helmet: 0xffffff },
          { lane: -1, sOff: -3.5, human: false, name: BOT_PRESETS[0].name, body: BOT_PRESETS[0].body, paint: BOT_PRESETS[0], helmet: BOT_PRESETS[0].helmet },
          { lane: 1,  sOff: -3.5, human: false, name: BOT_PRESETS[1].name, body: BOT_PRESETS[1].body, paint: BOT_PRESETS[1], helmet: BOT_PRESETS[1].helmet },
          { lane: 0,  sOff: -7.5, human: false, name: BOT_PRESETS[2].name, body: BOT_PRESETS[2].body, paint: BOT_PRESETS[2], helmet: BOT_PRESETS[2].helmet }
        ];

    for (var i = 0; i < 4; i++) {
      var st = startSpecs[i];
      var s0 = wrapS(L.len, st.sOff);
      var sp = sampleAt(L, s0);
      var off0 = LANE_OFFS[st.lane + 1];
      karts.push({
        id: i,
        name: st.name,
        human: st.human,
        body: st.body,
        color: st.paint.hex,
        trim: st.paint.trim,
        helmet: st.helmet,
        s: s0,
        dist: st.sOff,
        lane: st.lane,
        off: off0,
        x: sp.x + sp.nx * off0,
        y: 0,
        z: sp.z + sp.nz * off0,
        vy: 0,
        airborne: false,
        ang: sp.ang,
        speed: 0,
        wheelSpin: 0,
        leanVis: 0,
        drifting: false,
        driftDir: 0,
        driftT: 0,
        driftStage: 0,
        boostT: 0,
        rocketT: 0,
        shieldT: 0,
        spinT: 0,
        invulnT: 0,
        dashCd: 0,
        item: null,
        coins: 0,
        hitsLanded: 0,
        place: i + 1,
        lap: 0,
        finished: false,
        finishTime: 0,
        botPace: 0.94 + (i % 3) * 0.045,
        botThink: 0.25 + i * 0.12
      });
    }

    var erasers = L.erasers.map(function (e, idx) {
      return { id: idx, s: e.s, lane: e.lane, x: e.x, z: e.z, r: e.r, squash: 0 };
    });
    var inks = L.inks.map(function (ik, idx) {
      return { id: idx, s: ik.s, lane: ik.lane, x: ik.x, z: ik.z, r: ik.r };
    });
    var itemBoxes = L.itemSpawns.map(function (ib, idx) {
      return { id: idx, s: ib.s, lane: ib.lane, x: ib.x, z: ib.z, active: true, respawnT: 0 };
    });
    var coins = L.coinSpawns.map(function (cn, idx) {
      return { id: idx, s: cn.s, lane: cn.lane, x: cn.x, z: cn.z, active: true };
    });

    return {
      L: L,
      id: L.id,
      trackIdx: trackIdx,
      duo: duo,
      aiPace: aiPace,
      rng: rng,
      worldTime: 0,
      time: 0,
      started: false,
      finished: false,
      p1Dist: 0,
      laneSwitches: 0,
      actionsUsed: 0,
      nextProjId: 1,
      karts: karts,
      erasers: erasers,
      inks: inks,
      itemBoxes: itemBoxes,
      coins: coins,
      projectiles: [],
      ev: []
    };
  }

  function pickItem(w, k) {
    // Leader gets shield/shell/plane; trailing karts get rocket/plane!
    var r = w.rng();
    if (k.place === 1) {
      return r < 0.36 ? 'shield' : (r < 0.68 ? 'shell' : 'plane');
    }
    if (k.place >= 3) {
      return r < 0.42 ? 'rocket' : (r < 0.78 ? 'plane' : 'shell');
    }
    return r < 0.34 ? 'plane' : (r < 0.64 ? 'rocket' : (r < 0.84 ? 'shell' : 'shield'));
  }

  function useItemOrDash(w, k) {
    if (k.finished || k.spinT > 0) return false;

    if (!k.item) {
      if (k.dashCd > 0) return false;
      k.dashCd = DASH_CD;
      k.boostT = Math.max(k.boostT, DASH_DUR);
      k.speed = Math.max(k.speed, DASH_SPEED);
      if (k.human) w.actionsUsed++;
      w.ev.push({ type: 'dash', kart: k.id, x: k.x, z: k.z });
      return true;
    }

    var it = k.item;
    k.item = null;
    if (k.human) w.actionsUsed++;

    if (it === 'rocket') {
      k.rocketT = 1.65;
      k.boostT = Math.max(k.boostT, 1.65);
      k.invulnT = Math.max(k.invulnT, 1.65);
      k.speed = Math.max(k.speed, ROCKET_SPEED);
      w.ev.push({ type: 'rocket', kart: k.id, x: k.x, z: k.z });
      return true;
    }

    if (it === 'shield') {
      k.shieldT = 5.5;
      w.ev.push({ type: 'shield', kart: k.id, x: k.x, z: k.z });
      return true;
    }

    if (it === 'plane' || it === 'shell') {
      // Find nearest rival ahead for Homing Paper Plane!
      var targetId = -1, bestAhead = 1e9;
      if (it === 'plane') {
        for (var i = 0; i < w.karts.length; i++) {
          var rk = w.karts[i];
          if (rk.id === k.id || rk.finished) continue;
          var ahead = rk.dist - k.dist;
          if (ahead > 1.5 && ahead < 130 && ahead < bestAhead) {
            bestAhead = ahead;
            targetId = rk.id;
          }
        }
      }
      var sp = sampleAt(w.L, k.s + 2.5);
      w.projectiles.push({
        id: w.nextProjId++,
        kind: it,
        owner: k.id,
        targetId: targetId,
        s: wrapS(w.L.len, k.s + 2.6),
        dist: k.dist + 2.6,
        off: k.off,
        x: sp.x + sp.nx * k.off,
        y: 1.15,
        z: sp.z + sp.nz * k.off,
        ang: sp.ang,
        speed: it === 'plane' ? 62 : 58,
        life: 3.4
      });
      w.ev.push({ type: it === 'plane' ? 'planeFire' : 'shellFire', kart: k.id, x: k.x, z: k.z });
      return true;
    }
    return false;
  }

  function stepBotLane(w, k, dt) {
    k.botThink -= dt;
    if (k.botThink > 0) return;
    k.botThink = lerp(0.55, 0.22, clamp((w.aiPace - 0.78) / 0.28, 0, 1)) * (0.85 + w.rng() * 0.35);

    // Score each of the 3 lanes ahead (avoid erasers/ink, seek boosts/boxes!)
    var scores = [0, 0, 0];
    var lookMin = 3, lookMax = 30;
    for (var ei = 0; ei < w.erasers.length; ei++) {
      var er = w.erasers[ei];
      var ds = wrapDelta(er.s - k.s, w.L.len);
      if (ds > lookMin && ds < lookMax) scores[er.lane + 1] -= 5.0;
    }
    for (var ii = 0; ii < w.inks.length; ii++) {
      var ik = w.inks[ii];
      var dsi = wrapDelta(ik.s - k.s, w.L.len);
      if (dsi > lookMin && dsi < lookMax) scores[ik.lane + 1] -= 3.5;
    }
    for (var bi = 0; bi < w.L.boosts.length; bi++) {
      var bs = w.L.boosts[bi];
      var dsb = wrapDelta(bs.s - k.s, w.L.len);
      if (dsb > lookMin && dsb < lookMax) scores[bs.lane + 1] += 3.0;
    }
    if (!k.item) {
      for (var xi = 0; xi < w.itemBoxes.length; xi++) {
        var ib = w.itemBoxes[xi];
        if (!ib.active) continue;
        var dsv = wrapDelta(ib.s - k.s, w.L.len);
        if (dsv > lookMin && dsv < lookMax) scores[ib.lane + 1] += 2.2;
      }
    }

    // Small preference for staying in current lane to look natural
    scores[k.lane + 1] += 0.6;
    var bestLane = k.lane;
    var bestSc = scores[k.lane + 1];
    for (var l = -1; l <= 1; l++) {
      var noisy = scores[l + 1] + (w.rng() - 0.5) * 1.4;
      if (noisy > bestSc) { bestSc = noisy; bestLane = l; }
    }
    if (bestLane !== k.lane) {
      k.lane = clamp(k.lane + (bestLane > k.lane ? 1 : -1), -1, 1);
    }
    if (k.item && w.rng() < 0.35) {
      useItemOrDash(w, k);
    }
  }

  function stepProjectiles(w, dt) {
    for (var i = w.projectiles.length - 1; i >= 0; i--) {
      var pr = w.projectiles[i];
      pr.life -= dt;
      if (pr.life <= 0) { w.projectiles.splice(i, 1); continue; }

      var stepDist = pr.speed * dt;
      pr.dist += stepDist;
      pr.s = wrapS(w.L.len, pr.s + stepDist);
      var sp = sampleAt(w.L, pr.s);

      // Homing paper plane smoothly tracks its target kart's lane offset!
      if (pr.kind === 'plane' && pr.targetId >= 0) {
        var tk = w.karts[pr.targetId];
        if (tk && !tk.finished) {
          pr.off = lerp(pr.off, tk.off, clamp(dt * 8.5, 0, 1));
        }
      }

      pr.x = sp.x + sp.nx * pr.off;
      pr.z = sp.z + sp.nz * pr.off;
      pr.ang = sp.ang;

      // Check collision with rival karts
      var hit = false;
      for (var ki = 0; ki < w.karts.length; ki++) {
        var k = w.karts[ki];
        if (k.id === pr.owner || k.finished) continue;
        var d = Math.hypot(k.x - pr.x, k.z - pr.z);
        if (d < KART_R + 1.45) {
          hit = true;
          if (k.shieldT > 0) {
            k.shieldT = 0;
            w.ev.push({ type: 'shieldBlock', kart: k.id, attacker: pr.owner, x: k.x, z: k.z });
          } else if (k.invulnT <= 0) {
            k.spinT = 0.72;
            k.invulnT = 1.45;
            k.speed *= 0.52;
            k.vy = 7.5;
            k.airborne = true;
            w.karts[pr.owner].hitsLanded++;
            w.ev.push({ type: 'missileHit', kart: k.id, attacker: pr.owner, kind: pr.kind, x: k.x, z: k.z });
          }
          break;
        }
      }
      if (hit) w.projectiles.splice(i, 1);
    }
  }

  function updatePlaces(w) {
    var order = w.karts.slice().sort(function (a, b) {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.dist - a.dist;
    });
    for (var i = 0; i < order.length; i++) order[i].place = i + 1;
  }

  function buildSummary(w) {
    var p1 = w.karts[0];
    var p2 = w.karts[1];
    if (w.duo) {
      var winner = p1.place <= p2.place ? 0 : 1;
      var coins = 25 + p1.coins * 2 + p2.coins * 2;
      return {
        duo: true,
        winner: winner,
        winnerName: winner === 0 ? 'اللاعب 1' : 'اللاعب 2',
        place: Math.min(p1.place, p2.place),
        stars: 3,
        score: 500 + (p1.coins + p2.coins) * 20,
        coinsEarned: coins,
        time: Math.round(w.time * 10) / 10,
        outcome: 0.5
      };
    }
    var place = p1.place;
    var stars = place === 1 ? 3 : (place === 2 ? 2 : (place === 3 ? 1 : 0));
    var score = (5 - place) * 300 + p1.coins * 25 + p1.hitsLanded * 100 + Math.max(0, Math.round((45 - w.time) * 15));
    var coinsEarned = 18 + stars * 14 + p1.coins * 2;
    var outcome = place === 1 ? 1.0 : (place === 2 ? 0.72 : (place === 3 ? 0.42 : 0.12));
    return {
      duo: false,
      place: place,
      stars: stars,
      score: score,
      coinsEarned: coinsEarned,
      time: Math.round(w.time * 10) / 10,
      outcome: outcome
    };
  }

  function step(w, dt, inputs) {
    dt = clamp(dt || 0, 0, 0.05);
    inputs = inputs || [];
    w.worldTime += dt;
    if (w.finished) return w.ev;

    var p1In = inputs[0] || {};
    var p2In = inputs[1] || {};

    // Check first real input on starting grid (zero-title instant launch!)
    if (!w.started) {
      var p1Start = (p1In.laneDelta && p1In.laneDelta !== 0) ||
        (p1In.targetLane != null && p1In.targetLane !== w.karts[0].lane) ||
        !!p1In.action || !!p1In.start;
      var p2Start = w.duo && ((p2In.laneDelta && p2In.laneDelta !== 0) || !!p2In.action || !!p2In.start);

      if (!p1Start && !p2Start) return w.ev;

      w.started = true;
      for (var li0 = 0; li0 < w.karts.length; li0++) w.karts[li0].speed = 6.5;
      w.ev.push({ type: 'go', kart: 0, x: w.karts[0].x, z: w.karts[0].z });
    }

    w.time += dt;

    // Update eraser squash decay & item box respawns
    for (var ei = 0; ei < w.erasers.length; ei++) {
      w.erasers[ei].squash = Math.max(0, w.erasers[ei].squash - dt * 3.8);
    }
    for (var bi = 0; bi < w.itemBoxes.length; bi++) {
      var ib = w.itemBoxes[bi];
      if (!ib.active) {
        ib.respawnT -= dt;
        if (ib.respawnT <= 0) ib.active = true;
      }
    }

    var p1DistNow = w.karts[0].dist;

    for (var ki = 0; ki < w.karts.length; ki++) {
      var k = w.karts[ki];
      var inp = ki === 0 ? p1In : (w.duo && ki === 1 ? p2In : null);

      k.boostT = Math.max(0, k.boostT - dt);
      k.rocketT = Math.max(0, k.rocketT - dt);
      k.shieldT = Math.max(0, k.shieldT - dt);
      k.spinT = Math.max(0, k.spinT - dt);
      k.invulnT = Math.max(0, k.invulnT - dt);
      k.dashCd = Math.max(0, k.dashCd - dt);

      // 1) Lane Switching (Human 1-hand slot switch OR AI lane navigation)
      if (!k.finished) {
        if (k.human && inp) {
          var prevLane = k.lane;
          if (inp.laneDelta) {
            k.lane = clamp(k.lane + (inp.laneDelta > 0 ? 1 : -1), -1, 1);
          } else if (inp.targetLane != null && inp.targetLane >= -1 && inp.targetLane <= 1) {
            k.lane = inp.targetLane | 0;
          }
          if (k.lane !== prevLane) {
            if (ki === 0) w.laneSwitches++;
            w.ev.push({ type: 'lane', kart: k.id, lane: k.lane, x: k.x, z: k.z });
          }
          if (inp.action) {
            useItemOrDash(w, k);
          }
        } else if (!k.human) {
          stepBotLane(w, k, dt);
        }
      }

      // Smooth spring lateral interpolation into target lane slot
      var targetOff = LANE_OFFS[k.lane + 1];
      var offDiff = targetOff - k.off;
      var latStep = clamp(offDiff * 13.5, -24, 24) * dt;
      k.off += latStep;
      k.leanVis = lerp(k.leanVis, clamp(offDiff * 0.35, -1, 1), clamp(dt * 12, 0, 1));

      // 2) Auto-Drift around sweeping corners!
      var spCur = sampleAt(w.L, k.s);
      var absCurv = Math.abs(spCur.curv);
      var inCurve = absCurv > 0.011 && !k.airborne && !k.finished && k.spinT <= 0 && k.speed > 14;
      if (inCurve) {
        k.drifting = true;
        k.driftDir = spCur.curv >= 0 ? 1 : -1;
        k.driftT += dt;
        var nextStage = k.driftT > 0.95 ? 2 : (k.driftT > 0.35 ? 1 : 0);
        if (nextStage > k.driftStage) {
          k.driftStage = nextStage;
          w.ev.push({ type: 'driftCharge', kart: k.id, stage: nextStage, x: k.x, z: k.z });
        }
      } else {
        if (k.drifting && k.driftStage >= 1 && !k.finished) {
          var dur = k.driftStage === 2 ? 1.15 : 0.72;
          k.boostT = Math.max(k.boostT, dur);
          w.ev.push({ type: 'driftBoost', kart: k.id, stage: k.driftStage, x: k.x, z: k.z });
        }
        k.drifting = false;
        k.driftDir = 0;
        k.driftT = 0;
        k.driftStage = 0;
      }

      // 3) Forward Speed & DDA Rubber-Banding
      var wantSpeed = CRUISE_SPEED;
      if (!k.human) {
        var gap = p1DistNow - k.dist; // Positive if bot is behind P1
        var rubber = clamp(gap * 0.0045, -0.10, 0.14);
        wantSpeed = CRUISE_SPEED * clamp(w.aiPace * k.botPace + rubber, 0.68, 1.14);
      }
      if (k.rocketT > 0) wantSpeed = ROCKET_SPEED;
      else if (k.boostT > 0) wantSpeed = Math.max(wantSpeed, BOOST_SPEED);
      if (k.spinT > 0) wantSpeed *= 0.45;
      if (k.finished) wantSpeed = CRUISE_SPEED * 0.55;

      var acc = wantSpeed > k.speed ? ACCEL : 34;
      if (k.speed < wantSpeed) k.speed = Math.min(wantSpeed, k.speed + acc * dt);
      else k.speed = Math.max(wantSpeed, k.speed - acc * dt);

      // Advance along spline
      var ds = k.speed * dt;
      k.dist += ds;
      k.s = wrapS(w.L.len, k.s + ds);
      k.wheelSpin += ds * 1.4;

      // Vertical jump physics
      if (k.airborne) {
        k.vy -= GRAVITY * dt;
        k.y += k.vy * dt;
        if (k.y <= 0) {
          k.y = 0;
          k.vy = 0;
          k.airborne = false;
          w.ev.push({ type: 'land', kart: k.id, x: k.x, z: k.z });
        }
      }

      var spNew = sampleAt(w.L, k.s);
      k.x = spNew.x + spNew.nx * k.off;
      k.z = spNew.z + spNew.nz * k.off;
      k.ang = spNew.ang;

      if (k.finished) continue;

      // 4) Track Features: Boost Pads, Ramps, Coins, ? Item Boxes, Erasers, Ink
      for (var bsi = 0; bsi < w.L.boosts.length; bsi++) {
        var bp = w.L.boosts[bsi];
        if (!k.airborne && Math.abs(wrapDelta(k.s - bp.s, w.L.len)) < 3.4 && Math.abs(k.off - bp.off) < 2.2) {
          if (k.boostT < 0.75) {
            k.boostT = 1.05;
            k.speed = Math.max(k.speed, BOOST_SPEED);
            w.ev.push({ type: 'boost', kart: k.id, x: k.x, z: k.z });
          }
        }
      }

      for (var rmi = 0; rmi < w.L.ramps.length; rmi++) {
        var rm = w.L.ramps[rmi];
        if (!k.airborne && Math.abs(wrapDelta(k.s - rm.s, w.L.len)) < 3.5 && Math.abs(k.off - rm.off) < 2.4) {
          k.airborne = true;
          k.vy = 13.8;
          k.y = 0.25;
          k.boostT = Math.max(k.boostT, 0.85);
          w.ev.push({ type: 'jump', kart: k.id, x: k.x, z: k.z });
        }
      }

      for (var cni = 0; cni < w.coins.length; cni++) {
        var cn = w.coins[cni];
        if (!cn.active) continue;
        if (Math.hypot(k.x - cn.x, k.z - cn.z) < 2.45) {
          cn.active = false;
          k.coins++;
          w.ev.push({ type: 'coin', kart: k.id, x: cn.x, z: cn.z });
        }
      }

      for (var ibi = 0; ibi < w.itemBoxes.length; ibi++) {
        var box = w.itemBoxes[ibi];
        if (!box.active) continue;
        if (Math.hypot(k.x - box.x, k.z - box.z) < 2.55) {
          box.active = false;
          box.respawnT = 4.0;
          if (!k.item) {
            k.item = pickItem(w, k);
            w.ev.push({ type: 'pickup', kart: k.id, item: k.item, x: box.x, z: box.z });
          }
        }
      }

      if (!k.airborne && k.invulnT <= 0) {
        for (var eri = 0; eri < w.erasers.length; eri++) {
          var er = w.erasers[eri];
          if (Math.hypot(k.x - er.x, k.z - er.z) < er.r + KART_R * 0.72) {
            er.squash = 1.0;
            if (k.shieldT > 0) {
              k.shieldT = 0;
              k.invulnT = 0.8;
              w.ev.push({ type: 'shieldBlock', kart: k.id, x: k.x, z: k.z });
            } else {
              k.speed *= 0.68;
              k.invulnT = 0.9;
              k.vy = 6.2;
              k.airborne = true;
              // Playfully bounce to an adjacent open lane!
              k.lane = k.lane === 0 ? 1 : 0;
              w.ev.push({ type: 'eraser', kart: k.id, x: er.x, z: er.z });
            }
            break;
          }
        }
      }

      if (!k.airborne && k.invulnT <= 0 && k.spinT <= 0) {
        for (var iki = 0; iki < w.inks.length; iki++) {
          var ik = w.inks[iki];
          if (Math.hypot(k.x - ik.x, k.z - ik.z) < ik.r + KART_R * 0.55) {
            if (k.shieldT > 0) {
              k.shieldT = 0;
              k.invulnT = 0.9;
              w.ev.push({ type: 'shieldBlock', kart: k.id, x: k.x, z: k.z });
            } else {
              k.spinT = 0.52;
              k.invulnT = 1.1;
              k.speed *= 0.62;
              w.ev.push({ type: 'inkHit', kart: k.id, x: ik.x, z: ik.z });
            }
            break;
          }
        }
      }

      // 5) Finish Line check (1 fast lap sprint!)
      if (k.dist >= w.L.len * LAPS) {
        k.finished = true;
        k.lap = LAPS;
        k.finishTime = w.time;
      }
    }

    // Same-camera 2P smart tether: if one player falls > 22 units behind, pull smoothly into view!
    if (w.duo && !w.karts[0].finished && !w.karts[1].finished) {
      var diff2P = w.karts[0].dist - w.karts[1].dist;
      if (Math.abs(diff2P) > 22) {
        var leader = diff2P > 0 ? w.karts[0] : w.karts[1];
        var trailer = diff2P > 0 ? w.karts[1] : w.karts[0];
        trailer.dist = leader.dist - 9;
        trailer.s = wrapS(w.L.len, trailer.dist);
        var tsp = sampleAt(w.L, trailer.s);
        trailer.x = tsp.x + tsp.nx * trailer.off;
        trailer.z = tsp.z + tsp.nz * trailer.off;
        trailer.ang = tsp.ang;
        trailer.speed = Math.max(trailer.speed, CRUISE_SPEED * 1.15);
        trailer.boostT = Math.max(trailer.boostT, 0.8);
        trailer.invulnT = Math.max(trailer.invulnT, 1.0);
        w.ev.push({ type: 'warp', kart: trailer.id, x: trailer.x, z: trailer.z });
      }
    }

    stepProjectiles(w, dt);
    updatePlaces(w);
    w.p1Dist = Math.max(0, w.karts[0].dist);

    // Race ends as soon as P1 (or either human in 2P) crosses finish line!
    var done = w.duo ? (w.karts[0].finished || w.karts[1].finished) : w.karts[0].finished;
    if (done) {
      w.finished = true;
      w.ev.push({ type: 'raceOver', summary: buildSummary(w) });
    }

    return w.ev;
  }

  /* --------------------------------------------------------------- Save Schema (v4) */
  function defaultSave() {
    return {
      v: SAVE_VERSION,
      coins: 0,
      bestScore: 0,
      body: 0,
      paint: 0,
      bodies: [1, 0, 0, 0],
      paints: [1, 1, 0, 0, 0, 0],
      tracks: TRACKS.map(function () { return { stars: 0, bestScore: 0, bestTime: 0, bestPlace: 0 }; })
    };
  }

  function loadSave(raw) {
    var d = defaultSave();
    if (!raw || typeof raw !== 'object' || raw.v !== SAVE_VERSION) return d;
    d.coins = clamp((raw.coins | 0), 0, 999999);
    d.bestScore = clamp((raw.bestScore | 0), 0, 999999);
    if (Array.isArray(raw.bodies)) {
      for (var i = 0; i < BODIES.length; i++) d.bodies[i] = i === 0 || raw.bodies[i] ? 1 : 0;
    }
    if (Array.isArray(raw.paints)) {
      for (var j = 0; j < PAINTS.length; j++) d.paints[j] = j < 2 || raw.paints[j] ? 1 : 0;
    }
    var b = raw.body | 0;
    d.body = (b >= 0 && b < BODIES.length && d.bodies[b]) ? b : 0;
    var p = raw.paint | 0;
    d.paint = (p >= 0 && p < PAINTS.length && d.paints[p]) ? p : 0;
    if (Array.isArray(raw.tracks)) {
      for (var t = 0; t < TRACKS.length; t++) {
        var tr = raw.tracks[t];
        if (tr && typeof tr === 'object') {
          d.tracks[t] = {
            stars: clamp(tr.stars | 0, 0, 3),
            bestScore: clamp(tr.bestScore | 0, 0, 999999),
            bestTime: tr.bestTime > 0 ? Math.round(tr.bestTime * 10) / 10 : 0,
            bestPlace: clamp(tr.bestPlace | 0, 0, 4)
          };
        }
      }
    }
    return d;
  }

  function totalStars(save) {
    var n = 0;
    for (var i = 0; i < save.tracks.length; i++) n += save.tracks[i].stars | 0;
    return n;
  }

  function buyBody(save, idx) {
    if (idx < 0 || idx >= BODIES.length) return false;
    if (save.bodies[idx]) { save.body = idx; return true; }
    if (save.coins < BODIES[idx].cost) return false;
    save.coins -= BODIES[idx].cost;
    save.bodies[idx] = 1;
    save.body = idx;
    return true;
  }

  function buyPaint(save, idx) {
    if (idx < 0 || idx >= PAINTS.length) return false;
    if (save.paints[idx]) { save.paint = idx; return true; }
    if (save.coins < PAINTS[idx].cost) return false;
    save.coins -= PAINTS[idx].cost;
    save.paints[idx] = 1;
    save.paint = idx;
    return true;
  }

  function applyResult(save, trackIdx, summary) {
    var newBest = false;
    save.coins = clamp((save.coins | 0) + (summary.coinsEarned | 0), 0, 999999);
    if (summary.score > save.bestScore) {
      save.bestScore = summary.score;
      newBest = true;
    }
    var tr = save.tracks[trackIdx];
    if (tr) {
      if (summary.stars > tr.stars) tr.stars = summary.stars;
      if (summary.score > tr.bestScore) tr.bestScore = summary.score;
      if (summary.place > 0 && (!tr.bestPlace || summary.place < tr.bestPlace)) tr.bestPlace = summary.place;
      if (summary.time > 0 && (!tr.bestTime || summary.time < tr.bestTime)) tr.bestTime = summary.time;
    }
    return { newBest: newBest };
  }

  return {
    LAPS: LAPS,
    LANES: LANES,
    LANE_W: LANE_W,
    LANE_OFFS: LANE_OFFS,
    ROAD_HW: ROAD_HW,
    KART_R: KART_R,
    FIXED_DT: FIXED_DT,
    CRUISE_SPEED: CRUISE_SPEED,
    BOOST_SPEED: BOOST_SPEED,
    SAVE_VERSION: SAVE_VERSION,
    ITEMS: ITEMS,
    BODIES: BODIES,
    PAINTS: PAINTS,
    TRACKS: TRACKS,
    clamp: clamp,
    lerp: lerp,
    wrapAngle: wrapAngle,
    wrapS: wrapS,
    wrapDelta: wrapDelta,
    buildTrack: buildTrack,
    sampleAt: sampleAt,
    create: create,
    step: step,
    defaultSave: defaultSave,
    loadSave: loadSave,
    totalStars: totalStars,
    buyBody: buyBody,
    buyPaint: buyPaint,
    applyResult: applyResult
  };
});

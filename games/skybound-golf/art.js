/* Skybound Golf (ضربة إلى الفضاء) — Three.js Floating Sky-Island 3D Renderer.
 * Classic IIFE exposing window.SkyboundArt.createView(canvas, opts).
 * Three.js r159 + Kit.webgl guardrails (< 30 draw calls, zero per-frame GC). */
(function () {
  'use strict';

  var M = Math, PI = M.PI, TAU = PI * 2;
  var sin = M.sin, cos = M.cos, abs = M.abs, min = M.min, max = M.max, sqrt = M.sqrt, exp = M.exp, atan2 = M.atan2, hypot = M.hypot;

  // Per-zone visual extras (sky/fog/cliffs come from GolfPhysics.ZONES):
  // [horizonHex, hemiSky, hemiGnd, sunCol, sunI, sx,sz, rimCol, rimI, fairA,fairB, grnA,grnB, rough,lip, islTint]
  var ZV = {
    meadow: ['#fff7d4', 0xfffef5, 0x4cc764, 0xfff5d6, 1.72, 26, 22, 0x80ecff, 0.55, 0x38dd6d, 0x29c65c, 0x62f58d, 0x4ee67c, 0x1a944a, 0x1d8a44, 0xffffff],
    clouds: ['#ffe494', 0xfff2dc, 0xe89264, 0xffd996, 1.85, -30, -24, 0xffe480, 0.68, 0x3ce07d, 0x2bc76b, 0x6ef79c, 0x58e88a, 0x1c945c, 0x228c5c, 0xffe6cc],
    space:  ['#0e3c6b', 0xa6e8ff, 0x2e1a66, 0xe0f2ff, 1.55, 22, 20, 0x48ffd0, 0.85, 0x22cc96, 0x18b082, 0x48f5b8, 0x34e0a3, 0x146e6b, 0x187a78, 0x8b82e0]
  };
  var WALLS = { wood: [0xc97b3e, 0xffe5b8, 0x6b3a1c], gold: [0xf2b71d, 0xfff6a8, 0xa36208], stone: [0xcbd5e1, 0xf8fafc, 0x64748b], neon: [0x1f2563, 0x38f6ff, 0x10133a] };
  var SKINS = { classic: [0xfff2a8, '#ffd84a', 0, 0], fireball: [0xff6e24, '#ff6e24', 0x7a1c00, 0.45], disco: [0xb870ff, '#ff52d9', 0x1e1042, 0.3], planet: [0x5ce6ff, '#5ce6ff', 0x0c2e54, 0.22], star: [0xffe44d, '#ffe44d', 0x6e4a00, 0.4] };
  var BIAS = { rough: 0, fairway: 0.006, ramp: 0.01, green: 0.014, ice: 0.016, sand: 0.018, water: 0.014 };
  var CONF = [0xff4757, 0xffd32a, 0x2ed573, 0x38f6ff, 0xff6bd6, 0xffffff], GOLD = [0xffe44d, 0xffffff, 0xffaa44], CYAN = [0x38f6ff, 0xffe44d, 0xffffff];
  var VFX = {
    wall:   [10, GOLD, 4.5, 2.6, 0.4, 0.78, 12, 0.55, 0.22, 0xffe44d, 1.8],
    gate:   [10, [0xff52d9, 0x4ef6ff, 0xffffff], 4.5, 2.6, 0.4, 0.78, 12, 0.55, 0.22, 0xff52d9, 1.8],
    bumper: [18, CONF, 6.5, 4.8, 0.58, 1, 12, 0.95, 0.45, 0xffd426, 3.4],
    boost:  [18, CYAN, 7, 4.5, 0.55, 0.95, 8, 0.7, 0.32, 0x38f6ff, 3.6],
    sand:   [10, [0xfae08c, 0xe5c165, 0xfff5cc], 2.6, 2.4, 0.48, 0.85, 10, 0, 0, 0, 0],
    star:   [16, GOLD, 5.8, 4.4, 0.65, 1, 6, 0, 0, 0xffe44d, 2.8],
    lipout: [12, CYAN, 4.2, 3.2, 0.45, 0.8, 12, 0, 0.28, 0xffffff, 2],
    cup:    [34, CONF, 7.2, 8.8, 1.15, 1.15, 11, 0, 0.42, 0xffe44d, 4.6]
  };

  function createView(canvas, opts) {
    opts = opts || {};
    var T = window.THREE, Kit = window.Kit;
    if (!T || !T.WebGLRenderer || !Kit || !Kit.webgl) throw new Error('WebGL runtime unavailable');

    var clamp = Kit.clamp, lerp = Kit.lerp;
    var dampV = function (v, x, y, z, l, dt) { var k = 1 - exp(-l * dt); v.x += (x - v.x) * k; v.y += (y - v.y) * k; v.z += (z - v.z) * k; };
    var BoxG = T.BoxGeometry, SphG = T.SphereGeometry, TorG = T.TorusGeometry, OctG = T.OctahedronGeometry, RingG = T.RingGeometry;
    var BufG = T.BufferGeometry, BufA = T.BufferAttribute, BasicM = T.MeshBasicMaterial, LambM = T.MeshLambertMaterial, PhongM = T.MeshPhongMaterial;

    var wgl = Kit.webgl.createRenderer(canvas, { max: 1.5, softRatio: 0.75, lightScale: 0.75, antialias: false, srgb: true, gfx: opts.gfx, light: opts.light, powerPreference: 'high-performance' });
    if (!wgl || !wgl.renderer) throw new Error('WebGL renderer unavailable');

    var renderer = wgl.renderer, software = !!wgl.software, lightMode = !!wgl.light, reducedMotion = !!opts.reducedMotion;
    renderer.shadowMap.enabled = false;
    var pace = Kit.webgl.pacer(renderer, { software: software });
    var scene = new T.Scene(), fog = new T.Fog(0xbcecff, 48, 175); scene.fog = fog;
    var camera = new T.PerspectiveCamera(44, 16 / 9, 0.25, 260), camPos = new T.Vector3(0, 12, 16), camLook = new T.Vector3();

    var _c = new T.Color(), _v1 = new T.Vector3(), _v2 = new T.Vector3(), _prj = new T.Vector3(), _rO = new T.Vector3(), _rD = new T.Vector3();
    var _m4 = new T.Matrix4(), _q = new T.Quaternion(), _q2 = new T.Quaternion(), _eu = new T.Euler();

    var viewW = canvas.clientWidth || window.innerWidth || 1280, viewH = canvas.clientHeight || window.innerHeight || 720;
    var rect = { left: 0, top: 0, width: viewW, height: viewH };
    function refreshRect() {
      var r = canvas.getBoundingClientRect ? canvas.getBoundingClientRect() : null, ok = r && r.width > 0 && r.height > 0;
      rect.left = ok ? r.left : 0; rect.top = ok ? r.top : 0; rect.width = ok ? r.width : viewW; rect.height = ok ? r.height : viewH;
    }

    var permG = [], permM = [], permT = [], holeG = [], holeM = [];
    function trG(g, h) { (h ? holeG : permG).push(g); return g; }
    function trM(m, h) { (h ? holeM : permM).push(m); return m; }
    function drop(a) { for (var i = 0; i < a.length; i++) a[i].dispose(); a.length = 0; }
    function bMat(c, op, ex, h) {
      var o = { color: c };
      if (op != null && op < 1) { o.transparent = true; o.opacity = op; o.depthWrite = false; }
      if (ex) for (var k in ex) o[k] = ex[k];
      return trM(new BasicM(o), h);
    }
    function lMat(em, emI, ex) {
      var o = { vertexColors: true };
      if (em) { o.emissive = em; o.emissiveIntensity = emI || 0.4; }
      if (ex) for (var k in ex) o[k] = ex[k];
      return trM(new LambM(o));
    }
    function mkGeo(pos, nor, col, uv, h) {
      var g = new BufG();
      g.setAttribute('position', new BufA(new Float32Array(pos), 3));
      if (nor) g.setAttribute('normal', new BufA(new Float32Array(nor), 3));
      if (col) g.setAttribute('color', new BufA(new Float32Array(col), 3));
      if (uv) g.setAttribute('uv', new BufA(new Float32Array(uv), 2));
      g.computeBoundingSphere(); return trG(g, h);
    }
    function mkTex(w, h, fn, rep) {
      var c = document.createElement('canvas'); c.width = w; c.height = h;
      var g = c.getContext('2d');
      if (g && fn) fn(g, function (x, y, rw, rh, col) { g.fillStyle = col; g.fillRect(x, y, rw, rh); }, function (x, y, rad, col) { g.fillStyle = col; g.beginPath(); g.arc(x, y, rad, 0, TAU); g.fill(); });
      var tx = new T.CanvasTexture(c); permT.push(tx);
      if (rep) tx.wrapS = tx.wrapT = T.RepeatWrapping;
      if (T.SRGBColorSpace && tx.colorSpace !== undefined) tx.colorSpace = T.SRGBColorSpace;
      return tx;
    }
    function mkInst(g, m, cap) { var im = new T.InstancedMesh(g, m, cap); im.frustumCulled = false; im.count = 0; im.visible = false; scene.add(im); return im; }
    function setI(m, i, x, y, z, s, rx, ry, rz) { _eu.set(rx || 0, ry || 0, rz || 0); _q.setFromEuler(_eu); _v1.set(x, y, z); _v2.set(s, s, s); m.setMatrixAt(i, _m4.compose(_v1, _q, _v2)); }
    function setCnt(m, n) { var c = Kit.webgl.shrinkCount(m, n); m.visible = c > 0; return c; }

    var U = { b: new BoxG(1, 1, 1), c: new T.CylinderGeometry(1, 1, 1, 8), s: new SphG(1, 10, 8), k: new T.ConeGeometry(1, 1, 8), i: new T.IcosahedronGeometry(1, 1), o: new OctG(1, 0), d: new T.DodecahedronGeometry(1, 0), t: new TorG(1, 0.11, 6, 18) };
    for (var uk in U) permG.push(U[uk]);

    function merge(specs, h) {
      var list = [], tot = 0, i, j, k;
      for (i = 0; i < specs.length; i++) {
        var s = specs[i], src = U[s[0]], g = src.index ? src.toNonIndexed() : src.clone(), sx = s[5] != null ? s[5] : 1;
        _eu.set(s[8] || 0, s[9] || 0, s[10] || 0); _q.setFromEuler(_eu); _v1.set(s[2] || 0, s[3] || 0, s[4] || 0); _v2.set(sx, s[6] != null ? s[6] : sx, s[7] != null ? s[7] : sx);
        g.applyMatrix4(_m4.compose(_v1, _q, _v2)); list.push([g, s[1]]); tot += g.attributes.position.count;
      }
      var pos = new Float32Array(tot * 3), nor = new Float32Array(tot * 3), col = new Float32Array(tot * 3), off = 0;
      for (j = 0; j < list.length; j++) {
        var g2 = list[j][0], ga = g2.attributes, cnt = ga.position.count;
        pos.set(ga.position.array, off * 3); if (ga.normal) nor.set(ga.normal.array, off * 3);
        _c.setHex(list[j][1] != null ? list[j][1] : 0xffffff);
        for (k = 0; k < cnt; k++) { var o = (off + k) * 3; col[o] = _c.r; col[o + 1] = _c.g; col[o + 2] = _c.b; }
        g2.dispose(); off += cnt;
      }
      return mkGeo(pos, nor, col, null, h);
    }

    function triBuf() {
      var pos = [], nor = [], col = [];
      function tri(ax, ay, az, bx, by, bz, cx, cy, cz, hex) {
        var ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az;
        var nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, nl = hypot(nx, ny, nz) || 1;
        nx /= nl; ny /= nl; nz /= nl; _c.setHex(hex);
        pos.push(ax, ay, az, bx, by, bz, cx, cy, cz); nor.push(nx, ny, nz, nx, ny, nz, nx, ny, nz); col.push(_c.r, _c.g, _c.b, _c.r, _c.g, _c.b, _c.r, _c.g, _c.b);
      }
      function quad(ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz, hex) { tri(ax, ay, az, bx, by, bz, cx, cy, cz, hex); tri(ax, ay, az, cx, cy, cz, dx, dy, dz, hex); }
      function qXZ(x0, x1, z0, z1, yF, dy, hex) { quad(x0, yF(x0, z0) + dy, z0, x0, yF(x0, z1) + dy, z1, x1, yF(x1, z1) + dy, z1, x1, yF(x1, z0) + dy, z0, hex); }
      function walls4(x0, x1, z0, z1, ix0, ix1, iz0, iz1, yF, dA, dB, cA, cB, flip) {
        var c2 = cB != null ? cB : cA;
        function sd(a, b, c, d, e, f, g, h, col) {
          if (flip) quad(a, yF(a, b) + dA, b, g, yF(g, h) + dA, h, e, yF(e, f) + dB, f, c, yF(c, d) + dB, d, col);
          else quad(a, yF(a, b) + dA, b, c, yF(c, d) + dB, d, e, yF(e, f) + dB, f, g, yF(g, h) + dA, h, col);
        }
        sd(x0, z1, ix0, iz1, ix1, iz1, x1, z1, cA); sd(x1, z0, ix1, iz0, ix0, iz0, x0, z0, c2);
        sd(x0, z0, ix0, iz0, ix0, iz1, x0, z1, cA); sd(x1, z1, ix1, iz1, ix1, iz0, x1, z0, c2);
      }
      return { tri: tri, quad: quad, qXZ: qXZ, walls4: walls4, toGeo: function (h) { return mkGeo(pos, nor, col, null, h); }, get empty() { return !pos.length; } };
    }

    /* ---- Lights, 4-Stop Sky & Shared Materials ---- */
    var hemiL = new T.HemisphereLight(0xfffef5, 0x4cc764, 1.32), sunL = new T.DirectionalLight(0xfff5d6, 1.72), rimL = new T.DirectionalLight(0x80ecff, 0.55);
    scene.add(hemiL, sunL, rimL);
    var skyTex = mkTex(4, 128), skyCtx = skyTex.image.getContext('2d'); scene.background = skyTex;
    var matVC = lMat(), matGlow = trM(new BasicM({ vertexColors: true }));
    var matIce = trM(new PhongM({ vertexColors: true, shininess: 85, specular: 0xdcfaff, emissive: 0x0c3452, emissiveIntensity: 0.25 }));
    var matWater = trM(new PhongM({ vertexColors: true, shininess: 95, specular: 0xffffff, emissive: 0x06486e, emissiveIntensity: 0.3, transparent: true, opacity: 0.9 }));
    var boostTex = mkTex(64, 64, function (g, R) {
      R(0, 0, 64, 64, '#0d4e85'); g.lineCap = g.lineJoin = 'round';
      for (var i = 0; i < 2; i++) {
        var y = i * 32 + 18;
        g.strokeStyle = '#38f6ff'; g.lineWidth = 7; g.beginPath(); g.moveTo(10, y + 8); g.lineTo(32, y - 8); g.lineTo(54, y + 8); g.stroke();
        g.strokeStyle = '#fff59d'; g.lineWidth = 3; g.stroke();
      }
      R(0, 0, 4, 64, '#ffd426'); R(60, 0, 4, 64, '#ffd426');
    }, true);
    var matBoost = bMat(0xffffff, 1, { map: boostTex, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });

    /* ---- 5 Dimpled 3D Golf Ball Skins + Contrast Halo ---- */
    var skinMats = {};
    for (var skId in SKINS) (function (id) {
      var tx = mkTex(64, 64, function (g, R, C) {
        if (id === 'fireball') { R(0, 0, 64, 64, '#e63912'); R(0, 0, 64, 24, '#ff981a'); R(0, 0, 64, 10, '#fff27a'); }
        else if (id === 'disco') { var p = ['#38f6ff', '#ff52d9', '#ffe44d', '#6bff88', '#a875ff', '#fff']; for (var y = 0; y < 8; y++) for (var x = 0; x < 8; x++) R(x * 8 + 1, y * 8 + 1, 7, 7, p[(x * 3 + y * 5) % 6]); }
        else if (id === 'planet') { R(0, 0, 64, 64, '#1e90ff'); C(18, 24, 12, '#3ee076'); C(48, 40, 11, '#3ee076'); R(0, 0, 64, 6, 'rgba(255,255,255,0.65)'); R(0, 58, 64, 6, 'rgba(255,255,255,0.65)'); }
        else if (id === 'star') { R(0, 0, 64, 64, '#ffd426'); R(0, 0, 64, 22, '#fff5a8'); for (var s = 0; s < 4; s++) { var sx = 8 + s * 16, sy = (s & 1) ? 22 : 42; R(sx - 5, sy - 1.5, 10, 3, '#fff'); R(sx - 1.5, sy - 5, 3, 10, '#fff'); } }
        else { R(0, 0, 64, 64, '#fcfdff'); R(0, 29, 64, 6, '#ffd426'); R(0, 28, 64, 1, '#1b2654'); R(0, 35, 64, 1, '#1b2654'); }
        for (var dy = 4; dy < 64; dy += 8) for (var dx = 4 + (((dy / 8) & 1) * 4); dx < 64; dx += 8) C(dx, dy, 1.5, id === 'classic' ? 'rgba(130,152,188,0.38)' : 'rgba(12,18,44,0.2)');
      });
      skinMats[id] = trM(new PhongM({ map: tx, shininess: id === 'disco' ? 110 : 72, specular: 0xffffff, emissive: SKINS[id][2], emissiveIntensity: SKINS[id][3] }));
    })(skId);

    var ballGroup = new T.Group(), ballMesh = new T.Mesh(trG(new SphG(0.28, 16, 12)), skinMats.classic);
    var planetRing = new T.Mesh(trG(new TorG(0.42, 0.055, 6, 18)), bMat(0xffe14d)); planetRing.rotation.set(1.15, 0.25, 0); planetRing.visible = false;
    var haloTex = mkTex(64, 64, function (g, R) {
      var gr = g.createRadialGradient(32, 32, 16, 32, 32, 31);
      gr.addColorStop(0, 'rgba(12,18,48,0)'); gr.addColorStop(0.62, 'rgba(12,18,48,0.5)'); gr.addColorStop(0.76, 'rgba(255,255,255,0.75)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      R(0, 0, 64, 64, gr);
    });
    var haloMat = trM(new T.SpriteMaterial({ map: haloTex, color: 0xffd84a, transparent: true, opacity: 0.72, depthWrite: false }));
    var ballHalo = new T.Sprite(haloMat); ballGroup.add(ballMesh, planetRing, ballHalo); scene.add(ballGroup);
    var activeSkin = 'classic';
    function setBallSkin(id) { if (!skinMats[id]) id = 'classic'; activeSkin = id; ballMesh.material = skinMats[id]; planetRing.visible = id === 'planet'; haloMat.color.set(SKINS[id][1]); }

    /* ---- Shadows, Drop-Line, Aiming Arc & Smart Cup/Flag ---- */
    var shadows = Kit.webgl.blobShadowPool(scene, 44, { opacity: 0.44, yOffset: 0.028, renderOrder: 2 });
    var dropPos = new Float32Array(6), dropGeo = mkGeo(dropPos), dropAttr = dropGeo.attributes.position;
    var dropLine = new T.LineSegments(dropGeo, trM(new T.LineBasicMaterial({ color: 0xfff7b8, transparent: true, opacity: 0.78 }))); dropLine.frustumCulled = false; dropLine.visible = false;
    var drG = trG(new RingG(0.22, 0.34, 16)); drG.rotateX(-PI / 2);
    var dropRing = new T.Mesh(drG, bMat(0xfff59d, 0.75, { side: T.DoubleSide })); dropRing.visible = false; scene.add(dropLine, dropRing);

    var aimArrow = new T.Mesh(merge([['b', 0xffe44d, 0.56, 0.06, 0, 0.64, 0.08, 0.14], ['k', 0xfff57a, 1.06, 0.06, 0, 0.28, 0.6, 0.28, 0, 0, -PI / 2]]), matGlow); aimArrow.visible = false; scene.add(aimArrow);
    var ARC_CAP = 32, arcMat = bMat(0x42e8ff), arcInst = mkInst(trG(new SphG(0.115, 8, 6)), arcMat, ARC_CAP);
    var lOG = trG(new RingG(0.32, 0.5, 20)); lOG.rotateX(-PI / 2);
    var landMat = bMat(0xffe44d, 0.9, { side: T.DoubleSide }), landRing = new T.Mesh(lOG, landMat); landRing.visible = false; scene.add(landRing);

    var cupGroup = new T.Group(), cDG = trG(new T.CircleGeometry(0.65, 22)), cGG = trG(new RingG(0.74, 0.9, 22)); cDG.rotateX(-PI / 2); cGG.rotateX(-PI / 2);
    var cupDisc = new T.Mesh(cDG, bMat(0xffffff, 1, { map: mkTex(64, 64, function (g, R, C) { C(32, 32, 31, '#fff'); C(32, 32, 26, '#23305e'); C(32, 35, 21, '#070b1a'); }), transparent: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -3 })); cupDisc.position.y = 0.026;
    var cupGlow = new T.Mesh(cGG, bMat(0xffe44d, 0.55, { side: T.DoubleSide })); cupGlow.position.y = 0.028;

    var flagGroup = new T.Group(), flagPoleMat = lMat(0, 0, { transparent: true, opacity: 1 });
    flagGroup.add(new T.Mesh(merge([['c', 0xffffff, 0, 1.65, 0, 0.05, 3.3, 0.05], ['s', 0xffd426, 0, 3.34, 0, 0.11]]), flagPoleMat));
    var fGeo = trG(new T.PlaneGeometry(1.45, 0.78, 3, 1)), fA = fGeo.attributes.position;
    for (var fi = 0; fi < fA.count; fi++) { var fx = fA.getX(fi) + 0.725; fA.setX(fi, fx); fA.setY(fi, fA.getY(fi) * (1 - (fx / 1.45) * 0.85)); }
    var flagClothMat = trM(new LambM({ color: 0xff3b4e, side: T.DoubleSide, transparent: true, opacity: 1 }));
    var flagCloth = new T.Mesh(fGeo, flagClothMat); flagCloth.position.set(0.03, 2.76, 0); flagGroup.rotation.y = 0.38;
    flagGroup.add(flagCloth); cupGroup.add(cupDisc, cupGlow, flagGroup); scene.add(cupGroup);

    /* ---- Instanced Props (Mini Sky-Island Pods!), Stars & Sky Backdrops ---- */
    var PROP_CAP = 32, cloudGeo = merge([['i', 0xffffff, 0, 0, 0, 1.3, 0.78, 0.92], ['i', 0xf4f8ff, -1, -0.14, 0.15, 0.9, 0.58, 0.74], ['i', 0xf4f8ff, 1, -0.1, -0.1, 0.86, 0.56, 0.72]]);
    var pod = function (tC, bC, r, ex) { return [['c', tC, 0, -0.16, 0, r, 0.32, r], ['k', bC, 0, -0.9, 0, r * 0.94, 1.2, r * 0.94, PI]].concat(ex); };
    var propInsts = {
      pine: mkInst(merge(pod(0x32cc62, 0xa6663d, 1.15, [['c', 0x8f552e, 0, 0.55, 0, 0.22, 1.15, 0.22], ['k', 0x1d9646, 0, 1.5, 0, 1.12, 1.45, 1.12], ['k', 0x3ce066, 0, 2.45, 0, 0.78, 1.3, 0.78, 0, 0.5]])), matVC, PROP_CAP),
      tree: mkInst(merge(pod(0x38d66b, 0xa6663d, 1.18, [['c', 0x995c34, 0, 0.6, 0, 0.24, 1.2, 0.24], ['i', 0x36c75a, 0, 1.85, 0, 0.98], ['i', 0x5ce66f, 0.52, 2.15, 0.25, 0.64]])), matVC, PROP_CAP),
      cloudPuff: mkInst(cloudGeo, lMat(0xd8ecff, 0.42), PROP_CAP),
      crystal: mkInst(merge(pod(0x34286e, 0x22184a, 0.95, [['o', 0x52f2ff, 0, 0.95, 0, 0.42, 1.05, 0.42, 0, 0.2, 0.08], ['o', 0xd06bff, 0.4, 0.56, 0.2, 0.28, 0.68, 0.28, 0.18, 0.8, -0.35]])), lMat(0x264e7a, 0.48), PROP_CAP),
      rock: mkInst(merge(pod(0x7b8ea8, 0x56647a, 1.05, [['d', 0x9aa8bd, 0, 0.42, 0, 0.86, 0.6, 0.74, 0.2, 0.4]])), matVC, PROP_CAP),
      ring: mkInst(merge([['t', 0xffd426, 0, 0, 0, 1.22]]), matGlow, PROP_CAP)
    };
    var starInst = mkInst(merge([['o', 0xffe44d, 0, 0, 0, 0.46, 0.46, 0.25], ['o', 0xffc01a, 0, 0, 0, 0.4, 0.4, 0.25, 0, 0, PI / 4]]), lMat(0x996500, 0.55), 12);

    var BG_CLOUDS = 20, bgCloudMat = lMat(0xdceeff, 0.52), bgCloudInst = mkInst(cloudGeo, bgCloudMat, BG_CLOUDS), bgCloudSeeds = [];
    for (var ci = 0; ci < BG_CLOUDS; ci++) { var ca = (ci / BG_CLOUDS) * TAU + (ci % 3) * 0.22, cr = 26 + (ci % 5) * 14; bgCloudSeeds.push([cos(ca) * cr, -7.5 + ((ci * 7) % 15) * 1.15 - (ci < 10 ? 5.5 : -7.5), sin(ca) * cr, 2 + (ci % 4) * 0.95, ci * 1.37]); }
    var DIST_ISL = 8, distIslMat = lMat(), distIslInst = mkInst(merge([['c', 0x52d478, 0, 0, 0, 3, 0.7, 3], ['k', 0xaa7452, 0, -2.15, 0, 2.8, 3.6, 2.8, PI]]), distIslMat, DIST_ISL);

    var sunGroup = new T.Mesh(trG(new SphG(5.2, 12, 10)), bMat(0xfff08a, 1, { fog: false }));
    var sunSp = new T.Sprite(trM(new T.SpriteMaterial({ map: haloTex, color: 0xffe484, transparent: true, opacity: 0.45, blending: T.AdditiveBlending, depthWrite: false, fog: false })));
    sunSp.scale.set(20, 20, 1); sunGroup.add(sunSp); scene.add(sunGroup);

    var SP_STARS = 44, spaceStarInst = mkInst(trG(new OctG(0.65, 0)), bMat(0xfff4c2, 1, { fog: false }), SP_STARS), spSeeds = [];
    for (var sti = 0; sti < SP_STARS; sti++) { var sa = (sti / SP_STARS) * TAU * 3.1, sr = 60 + (sti % 4) * 12; spSeeds.push([cos(sa) * sr, -10 + ((sti * 17) % 44), sin(sa) * sr, 0.7 + (sti % 3) * 0.42, sti * 0.9]); }

    var aG = trG(new T.PlaneGeometry(140, 22, 10, 1)), ap = aG.attributes.position;
    for (var vi = 0; vi < ap.count; vi++) { var ax = ap.getX(vi); ap.setY(vi, ap.getY(vi) + sin(ax * 0.055) * 5); ap.setZ(vi, cos(ax * 0.04) * 12); }
    var auroraMesh = new T.Mesh(aG, bMat(0x42ffb8, 0.28, { side: T.DoubleSide, blending: T.AdditiveBlending, fog: false })); auroraMesh.rotation.y = -PI / 2; auroraMesh.visible = false; scene.add(auroraMesh);
    var planetMesh = new T.Mesh(merge([['i', 0xff8254, 0, 0, 0, 8.5], ['t', 0xffe48f, 0, 0, 0, 13.4, 13.4, 13.4, 1.22, 0.25]]), lMat(0x3a1c54, 0.45, { fog: false })); planetMesh.visible = false; scene.add(planetMesh);

    /* ---- Pooled Trail, Particles & Shockwaves ---- */
    var TRAIL_CAP = 24, trailInst = mkInst(trG(new SphG(0.16, 7, 5)), bMat(0xffffff, 0.72), TRAIL_CAP), trailPts = [];
    var PART_CAP = 120, partInst = mkInst(trG(new T.IcosahedronGeometry(0.14, 0)), bMat(0xffffff), PART_CAP), parts = [], partCur = 0;
    for (var pi = 0; pi < PART_CAP; pi++) parts.push({ l: 0, m: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, g: 14, s: 1, c: 0xffffff });
    function burst(x, y, z, n, cols, spd, up, life, sz, grav) {
      if (reducedMotion) return;
      for (var k = 0, lim = lightMode ? max(4, (n * 0.6) | 0) : n; k < lim; k++) {
        var p = parts[partCur]; partCur = (partCur + 1) % PART_CAP;
        var a = (k / lim) * TAU + (M.random() - 0.5) * 0.5, sp = spd * (0.45 + M.random() * 0.65);
        p.x = x; p.y = y; p.z = z; p.vx = cos(a) * sp; p.vz = sin(a) * sp; p.vy = up * (0.55 + M.random() * 0.65);
        p.l = p.m = life * (0.7 + M.random() * 0.45); p.g = grav != null ? grav : 14; p.s = sz * (0.65 + M.random() * 0.65); p.c = cols[k % cols.length];
      }
    }
    var SHOCK_CAP = 5, shocks = [], shockCur = 0, shockG = trG(new TorG(0.5, 0.065, 6, 18)); shockG.rotateX(PI / 2);
    for (var shi = 0; shi < SHOCK_CAP; shi++) { var smat = bMat(0xffe44d, 0), sm = new T.Mesh(shockG, smat); sm.visible = false; scene.add(sm); shocks.push({ m: sm, mat: smat, l: 0, mx: 0.4, s1: 3.4 }); }
    function shock(x, y, z, hex, s1) {
      if (reducedMotion || !hex) return;
      var sw = shocks[shockCur]; shockCur = (shockCur + 1) % SHOCK_CAP;
      sw.m.position.set(x, y + 0.08, z); sw.mat.color.setHex(hex); sw.l = sw.mx = 0.4; sw.s1 = s1 || 3.4; sw.m.scale.setScalar(0.35); sw.m.visible = true;
    }

    /* ---- Hole Builder & Zone Switcher ---- */
    var holeGroup = new T.Group(); scene.add(holeGroup);
    var curHole = null, hc = { x: 0, y: 0, z: 0, sx: 16, sz: 16 }, bumpers = [], gates = [], activeZone = 'meadow';
    var shakeT = 0, squash = 0, boostTrail = 0, flagLift = 0, rollQ = new T.Quaternion(), lastBX = 0, lastBZ = 0, hasLastB = false;

    function clearHole() { while (holeGroup.children.length) holeGroup.remove(holeGroup.children[0]); drop(holeG); drop(holeM); bumpers.length = gates.length = 0; }
    function applyZone(id) {
      id = ZV[id] ? id : 'meadow'; activeZone = id;
      var z = ZV[id], pz = (window.GolfPhysics && window.GolfPhysics.ZONES && window.GolfPhysics.ZONES[id]) || { skyTop: '#2498ff', skyMid: '#68cbff', skyBot: '#dcf4ff', fogColor: 0xaee6ff, fogNear: 48, fogFar: 155 }, isSp = id === 'space';
      if (skyCtx) { var gr = skyCtx.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, pz.skyTop); gr.addColorStop(0.45, pz.skyMid); gr.addColorStop(0.8, pz.skyBot); gr.addColorStop(1, z[0]); skyCtx.fillStyle = gr; skyCtx.fillRect(0, 0, 4, 128); skyTex.needsUpdate = true; }
      fog.color.setHex(pz.fogColor); fog.near = pz.fogNear || 48; fog.far = pz.fogFar || 165;
      hemiL.color.setHex(z[1]); hemiL.groundColor.setHex(z[2]);
      sunL.color.setHex(z[3]); sunL.intensity = z[4]; sunL.position.set(z[5], isSp ? 36 : id === 'clouds' ? 26 : 42, z[6]);
      rimL.color.setHex(z[7]); rimL.intensity = z[8]; rimL.position.set(-z[5], 18, -z[6]);
      bgCloudMat.color.setHex(id === 'clouds' ? 0xfff3e0 : 0xffffff); bgCloudMat.emissive.setHex(id === 'clouds' ? 0xffc79e : 0xdcf0ff);
      distIslMat.color.setHex(z[15]);
      sunGroup.visible = bgCloudInst.visible = !isSp; spaceStarInst.visible = planetMesh.visible = auroraMesh.visible = isSp;
      var islN = lightMode ? 0 : DIST_ISL;
      for (var i = 0; i < islN; i++) { var a = (i / islN) * TAU + 0.45, r = 34 + (i % 3) * 14; setI(distIslInst, i, hc.x + cos(a) * r, hc.y - 4.5 + (i % 3) * 2.8, hc.z + sin(a) * r, 0.85 + (i % 3) * 0.45, 0, a); }
      setCnt(distIslInst, islN);
    }

    function buildDeck(sb, gb, ib, wb, dk, z, clT, clB) {
      var x = dk.x, zc = dk.z, hw = dk.w * 0.5, hd = dk.d * 0.5, sx = dk.slopeX || 0, sz = dk.slopeZ || 0;
      var surf = dk.surface || 'fairway', bias = BIAS[surf] != null ? BIAS[surf] : 0.006, thick = dk.thickness != null ? dk.thickness : 1.6;
      var yAt = function (px, pz) { return dk.y + sx * (px - x) + sz * (pz - zc) + bias; };
      var x0 = x - hw, x1 = x + hw, z0 = zc - hd, z1 = zc + hd;

      if (surf === 'fairway' || surf === 'ramp' || surf === 'green' || surf === 'ice') {
        var axF = dk.w >= dk.d, cnt = max(surf === 'green' || surf === 'ice' ? 2 : 1, M.round((axF ? dk.w : dk.d) / (surf === 'green' ? 1.6 : 2.2)));
        var cA = surf === 'green' ? z[11] : surf === 'ice' ? 0xbef8ff : z[9], cB = surf === 'green' ? z[12] : surf === 'ice' ? 0x90f0ff : z[10], tb = surf === 'ice' ? ib : sb;
        for (var s = 0; s < cnt; s++) tb.qXZ(axF ? lerp(x0, x1, s / cnt) : x0, axF ? lerp(x0, x1, (s + 1) / cnt) : x1, axF ? z0 : lerp(z0, z1, s / cnt), axF ? z1 : lerp(z0, z1, (s + 1) / cnt), yAt, 0, (s & 1) ? cB : cA);
        if (surf === 'ramp') {
          for (var ch = -1; ch <= 1; ch += 2) gb.qXZ(x + ch * 0.7 - 0.14, x + ch * 0.7 + 0.14, z0 + 0.5, z1 - 0.5, yAt, 0.02, 0xffe44d);
        }
      } else if (surf === 'sand' || surf === 'water') {
        var r = min(0.3, hw * 0.24, hd * 0.24), ix0 = x0 + r, ix1 = x1 - r, iz0 = z0 + r, iz1 = z1 - r;
        if (surf === 'sand') { sb.qXZ(ix0, ix1, iz0, iz1, yAt, -0.05, 0xfbe08a); sb.walls4(x0, x1, z0, z1, ix0, ix1, iz0, iz1, yAt, 0.015, -0.05, 0xd9a843, 0xd9a843, true); }
        else { sb.walls4(x0, x1, z0, z1, ix0, ix1, iz0, iz1, yAt, 0.012, 0.012, 0xd8f8ff, 0xd8f8ff, true); sb.qXZ(ix0, ix1, iz0, iz1, yAt, -0.14, 0x0b7bb5); wb.qXZ(ix0, ix1, iz0, iz1, yAt, -0.02, 0x22ccff); }
      } else sb.qXZ(x0, x1, z0, z1, yAt, 0, z[13]);

      if (thick <= 0.25) return;
      var lipH = min(0.32, thick * 0.32), lipC = surf === 'ice' ? 0x58c2e8 : surf === 'water' ? 0x5a7fa6 : z[14];
      var bx0 = x - hw * 0.74, bx1 = x + hw * 0.74, bz0 = zc - hd * 0.74, bz1 = zc + hd * 0.74;
      sb.walls4(x0, x1, z0, z1, x0, x1, z0, z1, yAt, 0, -lipH, lipC);
      sb.walls4(x0, x1, z0, z1, bx0, bx1, bz0, bz1, yAt, -lipH, -thick, clT, clB);
      var by00 = yAt(x0, z0) - thick, by01 = yAt(x0, z1) - thick, by11 = yAt(x1, z1) - thick, by10 = yAt(x1, z0) - thick;
      if (dk.w * dk.d >= 20 && thick >= 1) {
        var ky = (by00 + by01 + by11 + by10) * 0.25 - clamp(sqrt(dk.w * dk.d) * 0.16, 1, 2.6);
        sb.tri(bx0, by01, bz1, x, ky, zc, bx1, by11, bz1, clB); sb.tri(bx1, by10, bz0, x, ky, zc, bx0, by00, bz0, clB);
        sb.tri(bx0, by00, bz0, x, ky, zc, bx0, by01, bz1, clT); sb.tri(bx1, by11, bz1, x, ky, zc, bx1, by10, bz0, clB);
      } else sb.quad(bx0, by00, bz0, bx1, by10, bz0, bx1, by11, bz1, bx0, by01, bz1, clB);
    }

    function addBumper(bmp) {
      var r = bmp.r || 0.9, h = bmp.h || 1, sp = bmp.kind === 'ufo'
        ? [['c', 0xd8e4f5, 0, h * 0.56, 0, r * 0.96, h * 0.28, r * 0.96], ['c', 0x6b45ff, 0, h * 0.26, 0, r * 0.72, h * 0.3, r * 0.72], ['s', 0x4ef6ff, 0, h * 0.72, 0, r * 0.55, h * 0.36, r * 0.55], ['t', 0xff52d9, 0, h * 0.45, 0, r * 0.96, r * 0.96, r * 0.96, PI / 2]]
        : bmp.kind === 'cloud'
          ? [['c', 0xffe066, 0, h * 0.2, 0, r * 0.72, h * 0.38, r * 0.72], ['i', 0xffffff, 0, h * 0.62, 0, r * 0.78, r * 0.5, r * 0.78], ['i', 0xf0f6ff, r * 0.42, h * 0.52, r * 0.2, r * 0.45], ['t', 0x52e8ff, 0, h * 0.36, 0, r * 0.92, r * 0.92, r * 0.92, PI / 2]]
          : [['c', 0xfff0d4, 0, h * 0.24, 0, r * 0.5, h * 0.52, r * 0.5], ['s', 0xff4258, 0, h * 0.52, 0, r, h * 0.46, r], ['t', 0xffd426, 0, h * 0.5, 0, r * 0.96, r * 0.96, r * 0.96, PI / 2], ['s', 0xffffff, r * 0.5, h * 0.74, r * 0.3, r * 0.2], ['s', 0xffffff, -r * 0.5, h * 0.74, -r * 0.3, r * 0.2]];
      var m = new T.Mesh(merge(sp, true), matVC); m.position.set(bmp.x, (bmp.y || 0) - 0.1, bmp.z); holeGroup.add(m);
      bumpers.push({ id: bmp.id, x: bmp.x, z: bmp.z, m: m, pop: 0 });
    }

    function addGate(gt) {
      var g = new T.Group(), w = gt.w || 2, h = gt.h || 1.2, d = gt.d || 0.45, blades = null;
      if (gt.kind === 'laser') {
        var wx = w >= d;
        g.add(new T.Mesh(merge([['c', 0xd0ddef, wx ? -w * 0.5 : 0, h * 0.6, wx ? 0 : -d * 0.5, 0.2, h + 0.3, 0.2], ['c', 0xd0ddef, wx ? w * 0.5 : 0, h * 0.6, wx ? 0 : d * 0.5, 0.2, h + 0.3, 0.2], ['b', 0x3b4880, 0, h + 0.22, 0, wx ? w + 0.3 : 0.22, 0.18, wx ? 0.22 : d + 0.3]], true), matVC));
        var bm = new T.Mesh(trG(new BoxG(wx ? w : max(0.16, w * 0.55), h * 0.72, wx ? max(0.16, d * 0.55) : d), true), bMat(0xff45c4, 0.78, null, true));
        bm.position.y = h * 0.48; g.add(bm);
      } else {
        g.add(new T.Mesh(merge([['b', 0xff4f5e, 0, h * 0.5, 0, w, h, d], ['b', 0xffffff, 0, h * 0.5, 0, w + 0.06, h * 0.26, d + 0.06], ['b', 0xffd426, 0, h + 0.08, 0, w + 0.16, 0.16, d + 0.14]], true), matVC));
        blades = new T.Mesh(merge([['b', 0xffe44d, 0, 0, 0, 0.08, 0.2, 1.65], ['b', 0xffffff, 0, 0, 0, 0.08, 1.65, 0.2]], true), matVC);
        blades.position.set(-w * 0.56, h + 0.55, 0); g.add(blades);
      }
      g.position.set(gt.x, (gt.y || 0) - 0.06, gt.z); holeGroup.add(g); gates.push({ gt: gt, g: g, blades: blades });
    }

    function loadHole(holeDef) {
      if (!holeDef) return;
      clearHole(); curHole = holeDef; hasLastB = false; flagLift = 0; rollQ.identity();
      var decks = holeDef.decks || [], walls = holeDef.walls || [], pads = holeDef.boostPads || [], bmps = holeDef.bumpers || [], gts = holeDef.gates || [], props = holeDef.props || [];
      var tee = holeDef.tee || { x: 0, y: 0, z: 0 }, cup = holeDef.cup || { x: 10, y: 0, z: 0 }, b = holeDef.bounds || { minX: min(tee.x, cup.x) - 4, maxX: max(tee.x, cup.x) + 4, minZ: min(tee.z, cup.z) - 4, maxZ: max(tee.z, cup.z) + 4 };
      hc.x = (b.minX + b.maxX) * 0.5; hc.y = (tee.y + cup.y) * 0.5; hc.z = (b.minZ + b.maxZ) * 0.5; hc.sx = max(6, b.maxX - b.minX); hc.sz = max(6, b.maxZ - b.minZ);
      var zId = ZV[holeDef.zone] ? holeDef.zone : 'meadow', pz = (window.GolfPhysics && window.GolfPhysics.ZONES && window.GolfPhysics.ZONES[zId]) || {};
      applyZone(zId);

      var sb = triBuf(), gb = triBuf(), ib = triBuf(), wb = triBuf();
      for (var di = 0; di < decks.length; di++) buildDeck(sb, gb, ib, wb, decks[di], ZV[zId], pz.cliffTop || 0xc97b42, pz.cliffBot || 0x7a4224);

      var wp = [];
      for (var wi = 0; wi < walls.length; wi++) {
        var wl = walls[wi], dx = wl.x2 - wl.x1, dz = wl.z2 - wl.z1, len = hypot(dx, dz); if (len < 0.05) continue;
        var mx = (wl.x1 + wl.x2) * 0.5, mz = (wl.z1 + wl.z2) * 0.5, ang = -atan2(dz, dx), wh = wl.h || 0.72, wt = wl.thickness || 0.45, wy = wl.y || 0, pl = WALLS[wl.mat] || WALLS.wood, pr = wt * 0.54, wyM = wy + (wh - 0.28) * 0.5;
        wp.push(['b', pl[0], mx, wyM, mz, len, wh + 0.28, wt, 0, ang], ['b', pl[1], mx, wy + wh + 0.05, mz, len + 0.06, 0.12, wt + 0.08, 0, ang],
          ['c', pl[0], wl.x1, wyM, wl.z1, pr, wh + 0.34, pr], ['c', pl[0], wl.x2, wyM, wl.z2, pr, wh + 0.34, pr]);
      }
      var dy = holeDef.defaultYaw || 0, tsx = -sin(dy), tsz = cos(dy);
      wp.push(['b', 0x45e878, tee.x, tee.y + 0.025, tee.z, 0.96, 0.03, 1.46, 0, -dy],
        ['s', 0xff4757, tee.x + tsx * 0.92, tee.y + 0.1, tee.z + tsz * 0.92, 0.11], ['s', 0xff4757, tee.x - tsx * 0.92, tee.y + 0.1, tee.z - tsz * 0.92, 0.11]);
      for (var gi = 0; gi < gts.length; gi++) {
        var gtr = gts[gi], gax = gtr.axisX || 0, gaz = gtr.axisZ || 0;
        wp.push(['b', 0x1b2244, gtr.x, (gtr.y || 0) + 0.02, gtr.z, (gtr.amp || 1.5) * 2 + (abs(gaz) > abs(gax) ? (gtr.d || 1.6) : (gtr.w || 1.6)), 0.04, 0.24, 0, -atan2(gaz, gax)]);
      }

      [[sb, matVC], [gb, matGlow], [ib, matIce], [wb, matWater]].forEach(function (r) { if (!r[0].empty) holeGroup.add(new T.Mesh(r[0].toGeo(true), r[1])); });
      if (wp.length) holeGroup.add(new T.Mesh(merge(wp, true), matVC));

      if (pads.length) {
        var bpP = [], bpN = [], bpU = [], idx6 = [0, 1, 2, 0, 2, 3];
        for (var bpi = 0; bpi < pads.length; bpi++) {
          var bp = pads[bpi], bdx = bp.dirX != null ? bp.dirX : 1, bdz = bp.dirZ || 0, bl = hypot(bdx, bdz) || 1; bdx /= bl; bdz /= bl;
          var brx = -bdz, brz = bdx, hw2 = (bp.w || 2) * 0.5, hd2 = (bp.d || 2.4) * 0.5, py = (bp.y || 0) + 0.034;
          var fS = max(0.5, abs(bdx) * (bp.w || 2) + abs(bdz) * (bp.d || 2.4)), sS = max(0.5, abs(brx) * (bp.w || 2) + abs(brz) * (bp.d || 2.4));
          var cn = [[bp.x - hw2, bp.z - hd2], [bp.x - hw2, bp.z + hd2], [bp.x + hw2, bp.z + hd2], [bp.x + hw2, bp.z - hd2]];
          for (var bn = 0; bn < 6; bn++) {
            var q = cn[idx6[bn]]; bpP.push(q[0], py, q[1]); bpN.push(0, 1, 0);
            bpU.push(((q[0] - bp.x) * brx + (q[1] - bp.z) * brz) / sS + 0.5, ((q[0] - bp.x) * bdx + (q[1] - bp.z) * bdz) / fS + 0.5);
          }
        }
        holeGroup.add(new T.Mesh(mkGeo(bpP, bpN, null, bpU, true), matBoost));
      }

      for (var bi = 0; bi < bmps.length; bi++) addBumper(bmps[bi]);
      for (var gti = 0; gti < gts.length; gti++) addGate(gts[gti]);
      cupGroup.position.set(cup.x, cup.y, cup.z);

      var cnts = { pine: 0, tree: 0, cloudPuff: 0, crystal: 0, rock: 0, ring: 0 };
      for (var pri = 0; pri < props.length; pri++) {
        var pr = props[pri], k = propInsts[pr.kind] ? pr.kind : 'tree';
        if (cnts[k] < PROP_CAP) setI(propInsts[k], cnts[k]++, pr.x, (pr.y || 0) + (k === 'ring' || k === 'cloudPuff' ? 0 : -0.04), pr.z, pr.scale || 1, 0, k === 'ring' ? (holeDef.id === 7 ? 0 : PI / 2) : (pr.rot || pri * 1.1));
      }
      for (var pk2 in propInsts) setCnt(propInsts[pk2], cnts[pk2]);
    }

    function emit(ev) {
      if (!ev || !ev.type) return;
      var x = ev.x != null ? ev.x : ballGroup.position.x, y = ev.y != null ? ev.y : ballGroup.position.y, z = ev.z != null ? ev.z : ballGroup.position.z;
      var p = ev.power != null ? ev.power : 0.6, t = ev.type === 'celebrate' ? 'cup' : ev.type, v = VFX[t];
      if (t === 'strike') {
        squash = clamp(0.45 + p * 0.55, 0.35, 1); if (p > 0.6) shakeT = max(shakeT, 0.25 + p * 0.3);
        burst(x, y, z, 10 + ((p * 10) | 0), GOLD, 3.5 + p * 4.5, 3.2, 0.48, 0.85, 12); if (p > 0.72) shock(x, y, z, 0xffe44d, 2.2);
      } else if (t === 'oob') {
        shakeT = max(shakeT, 0.38); var w = ev.surface === 'water' || ev.reason === 'water';
        burst(x, y + 0.1, z, 18, w ? CYAN : GOLD, 5.5, 5.8, 0.65, 1.05, 13); shock(x, y + 0.05, z, w ? 0x52e8ff : 0xffffff, 3.2);
      } else if (v) {
        if (v[7]) squash = max(squash, v[7]); if (v[8]) shakeT = max(shakeT, v[8]);
        burst(x, y + 0.15, z, v[0], v[1], v[2], v[3], v[4], v[5], v[6]); shock(x, y + 0.08, z, v[9], v[10]);
        if (t === 'cup') shock(x, y + 0.35, z, 0x4ef6ff, 3.2);
        if (t === 'boost') boostTrail = 1.1;
        if (t === 'bumper') for (var i = 0; i < bumpers.length; i++) if ((ev.id && bumpers[i].id === ev.id) || hypot(bumpers[i].x - x, bumpers[i].z - z) < 1.8) bumpers[i].pop = 1;
      }
    }
    function clearFX() {
      trailPts.length = 0; setCnt(trailInst, 0);
      for (var i = 0; i < PART_CAP; i++) parts[i].l = 0; setCnt(partInst, 0);
      for (i = 0; i < SHOCK_CAP; i++) { shocks[i].l = 0; shocks[i].m.visible = false; }
      shakeT = squash = boostTrail = 0;
    }

    /* ---- Per-frame sync(snap, dtArg) ---- */
    function sync(snap, dtArg) {
      if (!snap) return;
      if (snap.hole && snap.hole !== curHole) loadHole(snap.hole);
      var hole = curHole, cup = hole && hole.cup, tee = hole && hole.tee, P = window.GolfPhysics, gSamp = P && P.sampleGround;
      var dt = clamp(dtArg != null ? dtArg : (snap.dt || 1 / 60), 0, 0.1), t = snap.t || 0, ht = snap.holeTime != null ? snap.holeTime : t, gs = snap.gateScale || 1;
      var phase = snap.phase || 'title', ball = snap.ball, aim = snap.aim, cc = snap.camera || {}, calm = reducedMotion, zV = ZV[activeZone] || ZV.meadow;

      if (!calm) { boostTex.offset.y = (boostTex.offset.y - dt * 1.8) % 1; matWater.emissiveIntensity = 0.24 + 0.1 * sin(t * 3.2); }

      for (var gi = 0; gi < gates.length; gi++) {
        var gn = gates[gi], gp = P ? P.getGatePos(gn.gt, ht, gs) : gn.gt;
        gn.g.position.set(gp.x, (gp.y || 0) - 0.06, gp.z); if (gn.blades && !calm) gn.blades.rotation.x = ht * 3.8;
      }
      for (var bi = 0; bi < bumpers.length; bi++) {
        var bn = bumpers[bi];
        if (bn.pop > 0) { bn.pop = max(0, bn.pop - dt * 4.5); var wv = sin(bn.pop * PI); bn.m.scale.set(1 + wv * 0.28, 1 - wv * 0.22, 1 + wv * 0.28); } else bn.m.scale.set(1, 1, 1);
      }

      var bx = ball ? ball.x : (tee ? tee.x : 0), by = ball ? ball.y : (tee ? tee.y + 0.28 : 0.28), bz = ball ? ball.z : (tee ? tee.z : 0), br = (ball && ball.r) || 0.28, inCup = !!(ball && ball.inCup);
      ballGroup.visible = phase !== 'scorecard';
      ballGroup.position.set(inCup && cup ? cup.x : bx, inCup && cup ? cup.y - 0.08 : by, inCup && cup ? cup.z : bz);

      if (ball && !inCup) {
        if (hasLastB) { var ml = hypot(bx - lastBX, bz - lastBZ); if (ml > 5e-4 && ml < 5) { _v1.set((bz - lastBZ) / ml, 0, -(bx - lastBX) / ml); rollQ.premultiply(_q2.setFromAxisAngle(_v1, ml / br)); } }
        lastBX = bx; lastBZ = bz; hasLastB = true; ballMesh.quaternion.copy(rollQ);
        if (planetRing.visible) planetRing.rotation.y = calm ? 0.25 : t * 1.4;
      } else hasLastB = false;

      if (squash > 0) squash = max(0, squash - dt * 5.2);
      var sq = calm ? 0 : squash; ballMesh.scale.set(1 + sq * 0.26, 1 - sq * 0.22, 1 + sq * 0.26);
      if (boostTrail > 0) boostTrail = max(0, boostTrail - dt);

      if (!calm && phase === 'rolling' && ball && !inCup) {
        if (hypot(ball.vx || 0, ball.vy || 0, ball.vz || 0) > 0.8 && (!trailPts.length || hypot(bx - trailPts[0].x, by - trailPts[0].y, bz - trailPts[0].z) > 0.34)) {
          trailPts.unshift({ x: bx, y: by, z: bz, hot: boostTrail > 0 }); if (trailPts.length > TRAIL_CAP) trailPts.pop();
        }
      } else if (phase !== 'rolling') trailPts.length = 0;
      if (!calm && trailPts.length) {
        var trH = (SKINS[activeSkin] || SKINS.classic)[0];
        for (var ti = 0; ti < trailPts.length; ti++) { var tp = trailPts[ti]; setI(trailInst, ti, tp.x, tp.y, tp.z, (1 - ti / TRAIL_CAP) * (tp.hot ? 1.35 : 0.92)); trailInst.setColorAt(ti, _c.setHex(tp.hot ? 0xff7b24 : trH)); }
        setCnt(trailInst, trailPts.length); if (trailInst.instanceColor) Kit.webgl.uploadRange(trailInst.instanceColor, trailPts.length * 3);
      } else setCnt(trailInst, 0);

      var colSt = snap.collectedStars || [], stN = 0, showDrop = false;
      if (shadows) shadows.reset();
      if (hole && !inCup && shadows) {
        var gs2 = gSamp ? gSamp(hole, bx, bz, by + 0.6) : null, gy = gs2 ? gs2.y : (ball && ball.grounded ? by - br : null);
        if (gy != null) {
          var alt = max(0, (by - br) - gy), sh = clamp(0.76 - alt * 0.045, 0.26, 0.78); shadows.add(bx, gy, bz, sh, sh, 0);
          if (!(ball && ball.grounded) && alt > 0.35) { showDrop = true; dropPos[0] = dropPos[3] = bx; dropPos[1] = by - br; dropPos[2] = dropPos[5] = bz; dropPos[4] = gy + 0.04; dropAttr.needsUpdate = true; dropRing.position.set(bx, gy + 0.045, bz); }
        }
      }
      dropLine.visible = dropRing.visible = showDrop;
      if (hole && hole.stars) for (var si = 0; si < hole.stars.length && stN < 12; si++) {
        var st = hole.stars[si]; if (colSt.indexOf(st.id) !== -1) continue;
        setI(starInst, stN++, st.x, (st.y || 0) + (calm ? 0 : sin(t * 3.4 + si * 1.7) * 0.12), st.z, calm ? 1 : (1 + sin(t * 5.2 + si) * 0.08), 0, calm ? 0.4 : t * 2.4 + si);
        if (shadows && gSamp) { var stG = gSamp(hole, st.x, st.z, (st.y || 0) + 0.5); if (stG) shadows.add(st.x, stG.y, st.z, 0.56, 0.56, 0); }
      }
      setCnt(starInst, stN);
      if (shadows && hole && hole.bumpers) for (var bs = 0; bs < hole.bumpers.length; bs++) { var bd = hole.bumpers[bs]; shadows.add(bd.x, bd.y || 0, bd.z, (bd.r || 0.9) * 2.1, (bd.r || 0.9) * 2.1, 0); }
      if (shadows) shadows.commit();

      if (!calm) { for (var fi2 = 0; fi2 < fA.count; fi2++) { var uF = fA.getX(fi2) / 1.45; fA.setZ(fi2, sin(t * 6.5 - uF * 3.8) * 0.16 * uF); } fA.needsUpdate = true; }
      if (cup) {
        var cD = hypot(bx - cup.x, bz - cup.z);
        flagLift += ((inCup ? 1 : (cD < 1.8 ? 1 - clamp((cD - 0.55) / 1.25, 0, 1) : 0)) - flagLift) * (1 - exp(-9 * dt));
        flagGroup.position.y = flagLift * 1.45; flagPoleMat.opacity = flagClothMat.opacity = 1 - flagLift * 0.72;
        cupGlow.scale.setScalar(calm ? 1 : (0.94 + 0.1 * sin(t * 4.5)));
      }

      var showAim = phase === 'aim' && aim && aim.active, aimYaw = aim && aim.yaw != null ? aim.yaw : (hole ? (hole.defaultYaw || 0) : 0), aimPwr = aim && aim.power || 0;
      aimArrow.visible = !!(phase === 'aim' && ball && !inCup);
      if (aimArrow.visible) { aimArrow.position.set(bx, by - br + 0.05, bz); aimArrow.rotation.y = -aimYaw; aimArrow.scale.set(0.85 + aimPwr * 0.45, 1, 1); }
      var pts = showAim && aim.points && aim.points.length > 1 ? aim.points : null;
      if (pts) {
        var cnt = min(pts.length, ARC_CAP), march = calm ? 0 : (t * 3.4) % 1;
        arcMat.color.setHex(aimPwr > 0.78 ? 0xffd426 : aimPwr > 0.42 ? 0x4dff88 : 0x3ee8ff);
        for (var ai = 0; ai < cnt; ai++) { var u = ai / max(1, cnt - 1); setI(arcInst, ai, pts[ai].x, pts[ai].y, pts[ai].z, (1.12 - u * 0.48) * (calm ? 1 : (0.82 + 0.28 * sin((u * 5.5 - march) * TAU)))); }
        setCnt(arcInst, cnt);
      } else setCnt(arcInst, 0);

      var land = showAim && aim.landing; landRing.visible = !!land;
      if (land) { landRing.position.set(land.x, (land.y || 0) + 0.045, land.z); landMat.color.setHex(land.surface === 'water' || land.surface === 'oob' ? 0xff4d6d : land.surface === 'sand' ? 0xffb833 : 0xffe44d); landRing.scale.setScalar(calm ? 1 : (0.94 + 0.12 * sin(t * 7))); }

      if (bgCloudInst.visible) { var cLim = lightMode ? 10 : BG_CLOUDS; for (var ci2 = 0; ci2 < cLim; ci2++) { var cs = bgCloudSeeds[ci2]; setI(bgCloudInst, ci2, hc.x + cs[0] + (calm ? 0 : sin(t * 0.22 + cs[4]) * 2.2), hc.y + cs[1], hc.z + cs[2], cs[3], 0, cs[4]); } setCnt(bgCloudInst, cLim); }
      if (sunGroup.visible) sunGroup.position.set(hc.x + zV[5] * 2.4, hc.y + 42, hc.z + zV[6] * 2.4);
      if (spaceStarInst.visible) { var sLim = lightMode ? 22 : SP_STARS; for (var s2 = 0; s2 < sLim; s2++) { var sd = spSeeds[s2]; setI(spaceStarInst, s2, hc.x + sd[0], hc.y + sd[1], hc.z + sd[2], sd[3] * (calm ? 1 : (0.72 + 0.35 * sin(t * 3.2 + sd[4]))), t * 0.5, sd[4]); } setCnt(spaceStarInst, sLim); }
      if (auroraMesh.visible) auroraMesh.position.set(hc.x + 86, hc.y + 18 + (calm ? 0 : sin(t * 0.85) * 2.2), hc.z);
      if (planetMesh.visible) { planetMesh.position.set(hc.x + 80, hc.y + 20, hc.z - 28); if (!calm) planetMesh.rotation.y = t * 0.12; }

      for (var sk = 0; sk < SHOCK_CAP; sk++) { var sw = shocks[sk]; if (sw.l <= 0) continue; sw.l -= dt; if (sw.l <= 0) { sw.m.visible = false; continue; } var prg = 1 - sw.l / sw.mx; sw.m.scale.setScalar(lerp(0.35, sw.s1, 1 - (1 - prg) * (1 - prg))); sw.mat.opacity = (1 - prg) * 0.85; }
      var ptN = 0;
      if (!calm) for (var p2 = 0; p2 < PART_CAP; p2++) {
        var pt2 = parts[p2]; if (pt2.l <= 0) continue; pt2.l -= dt; if (pt2.l <= 0) continue;
        pt2.vy -= pt2.g * dt; pt2.x += pt2.vx * dt; pt2.y += pt2.vy * dt; pt2.z += pt2.vz * dt;
        setI(partInst, ptN, pt2.x, pt2.y, pt2.z, pt2.s * max(0.08, pt2.l / pt2.m), t * 6 + p2, t * 5); partInst.setColorAt(ptN++, _c.setHex(pt2.c));
      }
      setCnt(partInst, ptN); if (ptN > 0 && partInst.instanceColor) Kit.webgl.uploadRange(partInst.instanceColor, ptN * 3);

      // Aspect-aware responsive camera (1280x720, 1100x620, 390x844 portrait)
      var asp = viewW / max(1, viewH), tFov = asp < 0.85 ? lerp(54, 46, clamp((asp - 0.45) / 0.4, 0, 1)) : 44;
      if (abs(camera.fov - tFov) > 0.05) { camera.fov = cc.snap ? tFov : lerp(camera.fov, tFov, 1 - exp(-7 * dt)); camera.updateProjectionMatrix(); }
      var aMul = clamp(1.12 / max(0.46, asp), 1, 1.68), cm = cc.mode || (phase === 'title' ? 'title' : phase === 'intro' ? 'intro' : phase === 'rolling' ? 'follow' : phase === 'holed' ? 'holed' : 'aim');
      var cyaw = cc.yaw != null ? cc.yaw : aimYaw, zm = cc.zoom || 1, cxY = cos(cyaw), czY = sin(cyaw), tx, ty, tz, lx = hc.x, ly = hc.y + 0.5, lz = hc.z;

      if (cm === 'title') {
        var orb = calm ? 0.65 : (0.55 + t * 0.16), rad = max(14, max(hc.sx, hc.sz) * 0.72) * aMul;
        tx = hc.x + cos(orb) * rad; ty = hc.y + max(9.5, rad * 0.48); tz = hc.z + sin(orb) * rad;
      } else if (cm === 'overview') {
        var vt = M.tan(camera.fov * 0.5 * PI / 180), fd = clamp(max((abs(-czY) * hc.sx + abs(cxY) * hc.sz + 5.5) / (2 * vt * max(0.4, asp)), (abs(cxY) * hc.sx + abs(czY) * hc.sz + 5.5) / (2 * vt)) * 1.34, 15, 78);
        tx = hc.x - cxY * fd * 0.24; ty = hc.y + fd * 0.97; tz = hc.z - czY * fd * 0.24; ly = hc.y;
      } else if (cm === 'intro' && cup && tee) {
        var it = clamp(cc.introT != null ? cc.introT : 0.5, 0, 1); it = it * it * (3 - 2 * it);
        tx = lerp(cup.x - cxY * 7.5 * aMul, tee.x - cxY * 8.8 * aMul, it); ty = lerp(cup.y + 5.2, tee.y + 5.2 * (0.9 + aMul * 0.12), it) + sin(it * PI) * 3.8; tz = lerp(cup.z - czY * 7.5 * aMul, tee.z - czY * 8.8 * aMul, it);
        lx = lerp(cup.x, tee.x + cxY * 3.2, it); ly = lerp(cup.y, tee.y, it) + 0.5; lz = lerp(cup.z, tee.z + czY * 3.2, it);
      } else if (cm === 'holed' && cup) {
        var ho = cyaw + (calm ? 0.5 : t * 0.45); tx = cup.x - cos(ho) * 6.2 * aMul; ty = cup.y + 4.4; tz = cup.z - sin(ho) * 6.2 * aMul; lx = cup.x; ly = cup.y + 0.65; lz = cup.z;
      } else {
        var isF = cm === 'follow', nc = isF && cup ? clamp(1 - (hypot(bx - cup.x, bz - cup.z) - 1.5) / 5, 0, 1) : 0;
        var d0 = (isF ? lerp(9.2 * zm, 6.4, nc * 0.65) : (8.8 + aimPwr * 2.2) * zm) * aMul;
        var h0 = (isF ? lerp(5.8, 4.2, nc * 0.55) : 5.2 + aimPwr * 1.1) * (0.9 + aMul * 0.14);
        var ld = isF ? lerp(2.8, 0.8, nc) : 2.5 + aimPwr * 2.2;
        tx = bx - cxY * d0; ty = isF ? max(by + h0, hc.y + 4.5) : by + h0; tz = bz - czY * d0; lx = bx + cxY * ld; ly = by + 0.25; lz = bz + czY * ld;
      }

      if (cc.snap) { camPos.set(tx, ty, tz); camLook.set(lx, ly, lz); }
      else { var sp = cm === 'overview' ? 6.5 : cm === 'follow' ? 6.8 : 8.5; dampV(camPos, tx, ty, tz, sp, dt); dampV(camLook, lx, ly, lz, sp + 1.5, dt); }

      var shX = 0, shY = 0;
      if (shakeT > 0) { if (calm) shakeT = 0; else { shakeT = max(0, shakeT - dt * 3); var sp2 = shakeT * shakeT * 0.26; shX = sin(t * 71) * sp2; shY = cos(t * 63) * sp2; } }
      camera.position.set(camPos.x + shX, camPos.y + shY, camPos.z); camera.lookAt(camLook.x, camLook.y, camLook.z); camera.updateMatrixWorld();
      var hSc = clamp(0.76 + camera.position.distanceTo(ballGroup.position) * 0.016, 0.78, 1.38); ballHalo.scale.set(hSc, hSc, 1); ballHalo.visible = !inCup;
    }

    function project(wx, wy, wz) {
      if (rect.width <= 0) refreshRect();
      _v1.set(wx, wy, wz || 0).sub(camera.position); camera.getWorldDirection(_v2); _prj.set(wx, wy, wz || 0).project(camera);
      return { x: rect.left + (_prj.x * 0.5 + 0.5) * rect.width, y: rect.top + (-_prj.y * 0.5 + 0.5) * rect.height, visible: _v1.dot(_v2) > 0.1 && abs(_prj.x) <= 1.15 && abs(_prj.y) <= 1.15 };
    }
    function screenToGround(cx, cy, planeY) {
      if (rect.width <= 0) refreshRect();
      var py = planeY || 0, nx = clamp(((cx - rect.left) / max(1, rect.width)) * 2 - 1, -1, 1), ny = clamp(-((cy - rect.top) / max(1, rect.height)) * 2 + 1, -1, 1);
      camera.updateMatrixWorld(); _rO.setFromMatrixPosition(camera.matrixWorld); _rD.set(nx, ny, 0.5).unproject(camera).sub(_rO).normalize();
      var th = abs(_rD.y) > 1e-4 ? (py - _rO.y) / _rD.y : -1;
      return th > 0 ? { x: _rO.x + _rD.x * th, y: py, z: _rO.z + _rD.z * th } : null;
    }
    function setLightMode(on) { lightMode = !!on; renderer.setPixelRatio(Kit.webgl.pixelRatio({ software: software, light: lightMode, max: 1.5, softRatio: 0.75, lightScale: 0.75 })); renderer.setSize(viewW, viewH, false); applyZone(activeZone); }
    function setReducedMotion(r) { reducedMotion = !!r; if (reducedMotion) { shakeT = 0; trailPts.length = 0; setCnt(trailInst, 0); } }
    function resize(w, h) { viewW = max(1, w || canvas.clientWidth || window.innerWidth || 1280); viewH = max(1, h || canvas.clientHeight || window.innerHeight || 720); renderer.setSize(viewW, viewH, false); camera.aspect = viewW / viewH; camera.updateProjectionMatrix(); refreshRect(); }
    function onRestored() { for (var i = 0; i < permT.length; i++) permT[i].needsUpdate = true; }
    var ctxWatch = (opts.onContextLost || opts.onContextRestored || opts.notice || opts.contextNotice)
      ? Kit.webgl.watchContext(canvas, { notice: opts.contextNotice || opts.notice, onLost: opts.onContextLost, onRestored: function (e) { onRestored(); if (opts.onContextRestored) opts.onContextRestored(e); } })
      : (canvas.addEventListener('webglcontextrestored', onRestored), null);

    var disposed = false;
    function dispose() {
      if (disposed) return; disposed = true;
      if (ctxWatch) ctxWatch.detach(); else canvas.removeEventListener('webglcontextrestored', onRestored);
      clearHole(); if (shadows) shadows.dispose(); pace.dispose(); drop(permG); drop(permM); drop(permT); renderer.dispose();
    }

    applyZone('meadow'); refreshRect();
    return {
      renderer: renderer, scene: scene, camera: camera, software: software,
      get calm() { return reducedMotion; }, set calm(v) { setReducedMotion(v); },
      loadHole: loadHole, setBallSkin: setBallSkin, setLightMode: setLightMode, setReducedMotion: setReducedMotion,
      sync: sync, emit: emit, clearFX: clearFX, project: project, screenToGround: screenToGround,
      mayDraw: pace.mayDraw, render: function () { renderer.render(scene, camera); pace.markDrawn(); },
      whenDrawn: pace.whenDrawn, resize: resize,
      prepare: function (done) { try { renderer.compile(scene, camera); } catch (e) {} if (done) done(); },
      dispose: dispose
    };
  }
  window.SkyboundArt = { createView: createView };
})();

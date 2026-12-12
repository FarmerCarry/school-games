/*
 * Free Kick Stars 3D («ركلة البطولة») — Stadium WebGL Renderer
 * Classic script IIFE exposing window.FreeKickRenderer.
 * Built on Three.js r159 + Kit.webgl guardrails (< 45 draw calls, zero per-frame GC).
 */
(function () {
  'use strict';

  var W = window;
  var M = Math, PI = M.PI, TAU = PI * 2;
  var sin = M.sin, cos = M.cos, abs = M.abs, min = M.min, max = M.max, sqrt = M.sqrt, exp = M.exp, atan2 = M.atan2;

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function damp(a, b, lambda, dt) { return lerp(a, b, 1 - exp(-lambda * dt)); }

  var GOAL_HW = 3.66, GOAL_H = 2.44, GOAL_D = 2.2, GOAL_TOP_D = 1.72, POST_R = 0.09, BALL_R = 0.24;

  var THEMES = {
    school: {
      sky: ['#1e90ff', '#67d1ff', '#dff7ff', '#fff5cc'],
      fog: 0xd2f1ff, fogNear: 42, fogFar: 112,
      hemiSky: 0xffffff, hemiGnd: 0x6ab04c, hemiInt: 1.25,
      sunCol: 0xfff7df, sunInt: 1.65, sunPos: [-12, 22, 18],
      grassA: 0x26c961, grassB: 0x1db453, apron: 0xe6673c,
      standMain: 0x2962ff, standAcc: 0xffca28, roof: 0xe2e8f0, tower: 0x94a3b8,
      adA: 0x1e3a8a, adB: 0xff5252, adIcon: 0xffd32a,
      line: 0xffffff, net: 0xf8fafc,
      beams: false, stars: false, clouds: true, trees: true, treeCol: 0x20bf6b
    },
    park: {
      sky: ['#0984e3', '#54c7ec', '#c8f7dc', '#fef9d7'],
      hemiSky: 0xffffff, hemiGnd: 0x4cd137, hemiInt: 1.3,
      fog: 0xcff7e3, fogNear: 44, fogFar: 114,
      sunCol: 0xfffbe6, sunInt: 1.7, sunPos: [14, 24, 16],
      grassA: 0x2ed573, grassB: 0x20bf6b, apron: 0xf39c12,
      standMain: 0x00a896, standAcc: 0xffeaa7, roof: 0xf1f5f9, tower: 0x7f8fa6,
      adA: 0x006266, adB: 0xff9f1a, adIcon: 0xffffff,
      line: 0xffffff, net: 0xffffff,
      beams: false, stars: false, clouds: true, trees: true, treeCol: 0x26de81
    },
    sunset: {
      sky: ['#2c1654', '#b83280', '#ff7b47', '#ffe066'],
      fog: 0xffae73, fogNear: 42, fogFar: 108,
      hemiSky: 0xffcf99, hemiGnd: 0x6d4c41, hemiInt: 1.18,
      sunCol: 0xff9e44, sunInt: 1.85, sunPos: [-20, 11, -14],
      grassA: 0x22b55b, grassB: 0x189948, apron: 0x9b2c5a,
      standMain: 0x5f27cd, standAcc: 0xff9f43, roof: 0xd1d8e0, tower: 0x57606f,
      adA: 0x341f97, adB: 0xff6b6b, adIcon: 0xfffa65,
      line: 0xfff8e7, net: 0xfff3d6,
      beams: true, beamCol: 0xffd180, beamOp: 0.08, stars: false, clouds: true, trees: false, treeCol: 0x15803d
    },
    neon: {
      sky: ['#050614', '#130f40', '#2b1055', '#005f73'],
      fog: 0x141238, fogNear: 40, fogFar: 104,
      hemiSky: 0x72efdd, hemiGnd: 0x240046, hemiInt: 1.12,
      sunCol: 0xd0f4ff, sunInt: 1.38, sunPos: [0, 26, 12],
      grassA: 0x0fb981, grassB: 0x0b9668, apron: 0x1e1b4b,
      standMain: 0x191645, standAcc: 0x00f5d4, roof: 0x312e81, tower: 0x334155,
      adA: 0x3c096c, adB: 0xf72585, adIcon: 0x00f5d4,
      line: 0x99f6e4, net: 0xa5f3fc,
      beams: true, beamCol: 0x00f5d4, beamOp: 0.16, stars: true, clouds: false, trees: false, treeCol: 0x0d9488
    },
    final: {
      sky: ['#040b1e', '#0f204b', '#1d3557', '#2b4c7e'],
      fog: 0x102246, fogNear: 42, fogFar: 112,
      hemiSky: 0xdbeafe, hemiGnd: 0x1e293b, hemiInt: 1.24,
      sunCol: 0xfffbeb, sunInt: 1.8, sunPos: [8, 28, 14],
      grassA: 0x22c55e, grassB: 0x16a34a, apron: 0x7f1d1d,
      standMain: 0x1e293b, standAcc: 0xfbbf24, roof: 0xe2e8f0, tower: 0xcbd5e1,
      adA: 0x991b1b, adB: 0xf59e0b, adIcon: 0xfef08a,
      line: 0xffffff, net: 0xffffff,
      beams: true, beamCol: 0xfef3c7, beamOp: 0.13, stars: true, clouds: false, trees: false, treeCol: 0x15803d
    }
  };
  var THEME_KEYS = ['school', 'park', 'sunset', 'neon', 'final'];

  var SKIN_META = {
    classic: { trail: 0x38bdf8, aura: 0x38bdf8, em: 0x000000, emI: 0 },
    gold:    { trail: 0xffd32a, aura: 0xffb703, em: 0x5c3c00, emI: 0.32 },
    neon:    { trail: 0x00f5d4, aura: 0x7b2cbf, em: 0x004455, emI: 0.45 },
    melon:   { trail: 0x7bed9f, aura: 0xff4757, em: 0x0a2916, emI: 0.12 },
    dragon:  { trail: 0xff9f1a, aura: 0xff4d4d, em: 0x551400, emI: 0.38 },
    galaxy:  { trail: 0x48dbfb, aura: 0xff9ff3, em: 0x24105e, emI: 0.36 }
  };

  var CONFETTI_COLS = [0xff4757, 0xffd32a, 0x2ed573, 0x00d2d3, 0x5352ed, 0xff6b81, 0xff9f1a, 0xffffff];

  // Golden-ratio icosahedron panel centers (12 pentagons + 20 hexagons) for crisp 3D soccer balls
  var PANEL_DIRS = (function () {
    var phi = (1 + sqrt(5)) * 0.5;
    var raw = [
      [-1,  phi, 0], [ 1,  phi, 0], [-1, -phi, 0], [ 1, -phi, 0],
      [0, -1,  phi], [0,  1,  phi], [0, -1, -phi], [0,  1, -phi],
      [ phi, 0, -1], [ phi, 0,  1], [-phi, 0, -1], [-phi, 0,  1]
    ];
    var verts = raw.map(function (v) {
      var l = sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]);
      return [v[0] / l, v[1] / l, v[2] / l];
    });
    var faces = [
      [0,11,5],[0,5,1],[0,1,7],[0,7,10],[0,10,11],
      [1,5,9],[5,11,4],[11,10,2],[10,7,6],[7,1,8],
      [3,9,4],[3,4,2],[3,2,6],[3,6,8],[3,8,9],
      [4,9,5],[2,4,11],[6,2,10],[8,6,7],[9,8,1]
    ];
    var out = verts.slice(); // indices 0..11 = 12 pentagons
    for (var i = 0; i < faces.length; i++) {
      var f = faces[i], a = verts[f[0]], b = verts[f[1]], c = verts[f[2]];
      var cx = a[0] + b[0] + c[0], cy = a[1] + b[1] + c[1], cz = a[2] + b[2] + c[2];
      var len = sqrt(cx * cx + cy * cy + cz * cz);
      out.push([cx / len, cy / len, cz / len]); // indices 12..31 = 20 hexagons
    }
    return out;
  })();

  function create(canvas, opts) {
    opts = opts || {};
    var T = W.THREE, Kit = W.Kit;
    if (!T || !T.WebGLRenderer || !Kit || !Kit.webgl || !canvas) return null;

    var wgl = null;
    try {
      wgl = Kit.webgl.createRenderer(canvas, {
        max: 1.25,
        maxRatio: 1.25,
        softRatio: 0.75,
        lightScale: 0.75,
        antialias: false,
        srgb: true,
        light: opts.gfx ? !!opts.gfx.light : opts.light,
        gfx: opts.gfx,
        powerPreference: 'high-performance'
      });
    } catch (e) {
      return null;
    }
    if (!wgl || !wgl.renderer) return null;

    var renderer = wgl.renderer;
    renderer.shadowMap.enabled = false;

    var isSoftware = !!wgl.software;
    var lightMode = !!wgl.light;
    var lowTier = isSoftware || lightMode;

    var pacer = Kit.webgl.pacer(renderer, { software: isSoftware });
    var drawCount = 0;
    var contextRestoredDirty = false;
    var ctxWatch = Kit.webgl.watchContext(canvas, {
      notice: opts.contextNotice || opts.notice,
      onLost: function (e) { if (opts.onLost) opts.onLost(e); },
      onRestored: function (e) {
        contextRestoredDirty = true;
        skyTex.needsUpdate = true;
        if (opts.onRestored) opts.onRestored(e);
      }
    });

    var disposablesGeo = [];
    var disposablesMat = [];
    function trackGeo(g) { if (g) disposablesGeo.push(g); return g; }
    function trackMat(m) { if (m) disposablesMat.push(m); return m; }

    var scene = new T.Scene();
    scene.fog = new T.Fog(0xd2f1ff, 42, 112);

    var camera = new T.PerspectiveCamera(38, 16 / 9, 0.2, 175);
    camera.position.set(0, 3.25, 28.5);
    camera.lookAt(0, 0.68, 2.0);

    // Scratch math objects (zero per-frame allocations)
    var _c1 = new T.Color(), _c2 = new T.Color(), _c3 = new T.Color();
    var _v1 = new T.Vector3(), _v2 = new T.Vector3(), _v3 = new T.Vector3();
    var _projVec = new T.Vector3(), _rayOrig = new T.Vector3(), _rayDir = new T.Vector3();
    var _mat4 = new T.Matrix4(), _quat = new T.Quaternion(), _euler = new T.Euler(), _scale = new T.Vector3(1, 1, 1);

    function linRGB(hex) { _c1.set(hex); return [_c1.r, _c1.g, _c1.b]; }
    function setInstCount(mesh, count) {
      var n = Kit.webgl.shrinkCount(mesh, count);
      mesh.visible = n > 0;
      return n;
    }

    // Geometry merging helper (all merged geometries share materials to keep draw calls < 42)
    function mergeGeos(parts, withColors) {
      var list = [];
      var total = 0;
      for (var i = 0; i < parts.length; i++) {
        var p = parts[i];
        var g = p.g.index ? p.g.toNonIndexed() : p.g.clone();
        if (p.m) g.applyMatrix4(p.m);
        list.push({ g: g, c: p.c });
        total += g.attributes.position.count;
      }
      var pos = new Float32Array(total * 3);
      var nor = new Float32Array(total * 3);
      var col = withColors ? new Float32Array(total * 3) : null;
      var off = 0;
      for (var j = 0; j < list.length; j++) {
        var item = list[j], ga = item.g.attributes, cnt = ga.position.count;
        pos.set(ga.position.array, off * 3);
        if (ga.normal) nor.set(ga.normal.array, off * 3);
        if (withColors) {
          var rgb = linRGB(item.c != null ? item.c : 0xffffff);
          for (var k = 0; k < cnt; k++) {
            var ci = (off + k) * 3;
            col[ci] = rgb[0]; col[ci + 1] = rgb[1]; col[ci + 2] = rgb[2];
          }
        }
        item.g.dispose();
        off += cnt;
      }
      var out = new T.BufferGeometry();
      out.setAttribute('position', new T.BufferAttribute(pos, 3));
      out.setAttribute('normal', new T.BufferAttribute(nor, 3));
      if (col) out.setAttribute('color', new T.BufferAttribute(col, 3));
      out.computeBoundingSphere();
      return trackGeo(out);
    }

    function xf(x, y, z, rx, ry, rz, sx, sy, sz) {
      var m = new T.Matrix4();
      _euler.set(rx || 0, ry || 0, rz || 0);
      _quat.setFromEuler(_euler);
      _v1.set(x || 0, y || 0, z || 0);
      _v2.set(sx != null ? sx : 1, sy != null ? sy : (sx != null ? sx : 1), sz != null ? sz : (sx != null ? sx : 1));
      return m.compose(_v1, _quat, _v2);
    }

    /* ============================================================ Lighting & Sky */
    var hemiLight = new T.HemisphereLight(0xffffff, 0x6ab04c, 1.25);
    var sunLight = new T.DirectionalLight(0xfff7df, 1.65);
    sunLight.position.set(-12, 22, 18);
    var rimLight = new T.DirectionalLight(0xa5f3fc, 0.48);
    rimLight.position.set(14, 10, -16);
    scene.add(hemiLight, sunLight, rimLight);

    var skyCanvas = document.createElement('canvas');
    skyCanvas.width = 4;
    skyCanvas.height = 128;
    var skyCtx = skyCanvas.getContext('2d');
    var skyTex = new T.CanvasTexture(skyCanvas);
    if (T.SRGBColorSpace && skyTex.colorSpace !== undefined) skyTex.colorSpace = T.SRGBColorSpace;
    scene.background = skyTex;

    function paintSky(stops) {
      if (!skyCtx) return;
      var gr = skyCtx.createLinearGradient(0, 0, 0, 128);
      gr.addColorStop(0, stops[0]);
      gr.addColorStop(0.42, stops[1]);
      gr.addColorStop(0.78, stops[2]);
      gr.addColorStop(1, stops[3]);
      skyCtx.fillStyle = gr;
      skyCtx.fillRect(0, 0, 4, 128);
      skyTex.needsUpdate = true;
    }

    /* ============================================================ Shared Materials */
    function makeLitMat(optsM) {
      return trackMat(new T.MeshLambertMaterial(optsM));
    }
    function makeBasicMat(optsM) {
      return trackMat(new T.MeshBasicMaterial(optsM));
    }

    var matLines = makeBasicMat({ color: 0xffffff, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
    var matStadiumVC = makeLitMat({ vertexColors: true });
    var matAdA = makeLitMat({ color: 0x1e3a8a });
    var matAdB = makeBasicMat({ color: 0xff5252 });
    var matAdIcon = makeBasicMat({ color: 0xffd32a });
    var matTree = makeLitMat({ color: 0x20bf6b });
    var matCloud = makeLitMat({ color: 0xffffff, emissive: 0xdbeafe, emissiveIntensity: 0.55 });
    var matStarSky = makeBasicMat({ color: 0xfef9c3, fog: false });
    var matBeam = makeBasicMat({
      color: 0x00f5d4, transparent: true, opacity: 0.14,
      blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide
    });
    var matBeamMagenta = makeBasicMat({
      color: 0xf72585, transparent: true, opacity: 0.13,
      blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide
    });
    var matVC = makeLitMat({ vertexColors: true });
    var matGoldGleam = makeLitMat({ vertexColors: true, emissive: 0x6b4200, emissiveIntensity: 0.36 });
    var matBasicVCNoFog = makeBasicMat({ vertexColors: true, fog: false });

    /* ============================================================ Pitch (1 Draw Call via Theme Geos) & Markings (1 Draw Call) */
    var pitchThemeGeos = {};
    var pitchMesh = null;
    (function buildPitch() {
      var stripeDepth = 3.0, pitchW = 46;
      var stripePlane = new T.PlaneGeometry(pitchW, stripeDepth);
      var apTop = new T.PlaneGeometry(110, 26);
      var apBot = new T.PlaneGeometry(110, 32);
      var apSide = new T.PlaneGeometry(34, 110);

      for (var tk = 0; tk < THEME_KEYS.length; tk++) {
        var key = THEME_KEYS[tk];
        var th = THEMES[key];
        var parts = [];
        for (var i = -5; i < 16; i++) {
          var z0 = i * stripeDepth + stripeDepth * 0.5;
          parts.push({ g: stripePlane, m: xf(0, 0, z0, -PI / 2, 0, 0), c: (i & 1) ? th.grassB : th.grassA });
        }
        parts.push({ g: apTop, m: xf(0, -0.02, -26, -PI / 2, 0, 0), c: th.apron });
        parts.push({ g: apBot, m: xf(0, -0.02, 62, -PI / 2, 0, 0), c: th.apron });
        parts.push({ g: apSide, m: xf(-40, -0.02, 18, -PI / 2, 0, 0), c: th.apron });
        parts.push({ g: apSide, m: xf(40, -0.02, 18, -PI / 2, 0, 0), c: th.apron });
        pitchThemeGeos[key] = mergeGeos(parts, true);
      }
      stripePlane.dispose(); apTop.dispose(); apBot.dispose(); apSide.dispose();

      pitchMesh = new T.Mesh(pitchThemeGeos.school, matStadiumVC);
      scene.add(pitchMesh);

      // Crisp white penalty box, 6-yard box, goal line, penalty spot & penalty arc
      var lines = [], lw = 0.13, ly = 0.014;
      function hLine(x0, x1, z) {
        var w = abs(x1 - x0);
        lines.push({ g: new T.PlaneGeometry(w + lw, lw), m: xf((x0 + x1) * 0.5, ly, z, -PI / 2, 0, 0) });
      }
      function vLine(x, z0, z1) {
        var d = abs(z1 - z0);
        lines.push({ g: new T.PlaneGeometry(lw, d + lw), m: xf(x, ly, (z0 + z1) * 0.5, -PI / 2, 0, 0) });
      }
      hLine(-21, 21, 0);
      vLine(-21, 0, 44);
      vLine(21, 0, 44);
      hLine(-21, 21, 44);
      hLine(-6.0, 6.0, 5.5);
      vLine(-6.0, 0, 5.5);
      vLine(6.0, 0, 5.5);
      hLine(-13.8, 13.8, 16.5);
      vLine(-13.8, 0, 16.5);
      vLine(13.8, 0, 16.5);
      lines.push({ g: new T.CircleGeometry(0.22, 14), m: xf(0, ly, 11, -PI / 2, 0, 0) });
      var arcR = 9.15, segs = 20, aMax = 0.925;
      for (var s = 0; s < segs; s++) {
        var a0 = -aMax + (s / segs) * aMax * 2;
        var a1 = -aMax + ((s + 1) / segs) * aMax * 2;
        var ax0 = sin(a0) * arcR, az0 = 11 + cos(a0) * arcR;
        var ax1 = sin(a1) * arcR, az1 = 11 + cos(a1) * arcR;
        var dx = ax1 - ax0, dz = az1 - az0, sl = sqrt(dx * dx + dz * dz);
        lines.push({
          g: new T.PlaneGeometry(sl + 0.03, lw),
          m: xf((ax0 + ax1) * 0.5, ly, (az0 + az1) * 0.5, -PI / 2, 0, -atan2(dz, dx))
        });
      }
      for (var cs = -1; cs <= 1; cs += 2) {
        var ca0 = cs < 0 ? 0 : PI * 0.5;
        for (var k = 0; k < 6; k++) {
          var t0 = ca0 + (k / 6) * (PI * 0.5), t1 = ca0 + ((k + 1) / 6) * (PI * 0.5);
          var cx0 = cs * 21 + cos(t0) * 1.1, cz0 = sin(t0) * 1.1;
          var cx1 = cs * 21 + cos(t1) * 1.1, cz1 = sin(t1) * 1.1;
          var cdx = cx1 - cx0, cdz = cz1 - cz0;
          lines.push({
            g: new T.PlaneGeometry(sqrt(cdx * cdx + cdz * cdz) + 0.02, lw),
            m: xf((cx0 + cx1) * 0.5, ly, (cz0 + cz1) * 0.5, -PI / 2, 0, -atan2(cdz, cdx))
          });
        }
      }
      scene.add(new T.Mesh(mergeGeos(lines, false), matLines));
    })();

    /* ============================================================ Stadium Grandstands, Floodlights, Crowd & 5 Landmarks */
    var crowdSeats = [];
    var standsThemeGeos = {};
    var standsMesh = null;
    var cloudsMesh = null, starsMesh = null, treesMesh = null, beamConesMesh = null, neonMagentaBeams = null;

    // 5 World Landmark meshes/groups toggled in setTheme()
    var landmarks = {
      school: null,
      parkArches: null,
      parkBalloons: null,
      sunsetSun: null,
      sunsetPalms: null,
      neonArches: null,
      finalArch: null,
      finalCup: null
    };
    var BALLOON_DEFS = [
      { x: -12.8, y: 11.4, z: -24.0, sc: 0.96, phase: 0.2, spd: 0.48, col: 0xff4757 },
      { x:  -5.6, y: 12.8, z: -27.5, sc: 1.14, phase: 1.5, spd: 0.42, col: 0xffd32a },
      { x:   1.4, y: 12.1, z: -25.2, sc: 1.02, phase: 2.8, spd: 0.52, col: 0x00d2d3 },
      { x:   8.2, y: 13.1, z: -28.0, sc: 1.10, phase: 4.1, spd: 0.44, col: 0xff9f1a },
      { x:  13.6, y: 11.2, z: -23.5, sc: 0.90, phase: 5.3, spd: 0.50, col: 0xa55eea }
    ];

    (function buildStadium() {
      var miscVC = [], adBg = [], adAlt = [], adIc = [], treeParts = [], beamParts = [], magentaBeamParts = [];
      var box = new T.BoxGeometry(1, 1, 1);

      var standSpecs = [
        { cx: 0,     cz: -8.8, width: 34.4, tiers: 5, rotY: 0 },
        { cx: -19.4, cz: -5.5, width: 15.6, tiers: 4, rotY: PI * 0.24 },
        { cx:  19.4, cz: -5.5, width: 15.6, tiers: 4, rotY: -PI * 0.24 },
        { cx: -24.2, cz: 13.0, width: 33.0, tiers: 4, rotY: PI * 0.5 },
        { cx:  24.2, cz: 13.0, width: 33.0, tiers: 4, rotY: -PI * 0.5 }
      ];

      // Build theme-colored bleachers + fascia + closed backwalls (1 draw call via standsThemeGeos!)
      var standTemplateM = [], standTemplateA = [];
      for (var si = 0; si < standSpecs.length; si++) {
        var sp = standSpecs[si];
        var cx = sp.cx, cz = sp.cz, width = sp.width, tiers = sp.tiers, rotY = sp.rotY;
        var dirSin = sin(rotY), dirCos = cos(rotY);
        var rightX = dirCos, rightZ = -dirSin;

        for (var t = 0; t < tiers; t++) {
          var h = 0.85 + t * 0.92;
          var dist = t * 1.45;
          var bx = cx - dirSin * dist, bz = cz - dirCos * dist;
          var targetArr = (t % 2 === 0) ? standTemplateM : standTemplateA;
          targetArr.push({ g: box, m: xf(bx, h * 0.5, bz, 0, rotY, 0, width, h, 1.54) });

          // Populate crowd seat coordinates along each tier
          var cols = M.floor((width - 2.2) / 1.55);
          for (var c = 0; c < cols; c++) {
            var u = (c - (cols - 1) * 0.5) * 1.55 + ((t & 1) ? 0.35 : -0.35);
            crowdSeats.push({
              x: bx + rightX * u,
              y: h + 0.32,
              z: bz + rightZ * u,
              ry: rotY,
              phase: (c * 0.73 + t * 1.37) % TAU,
              col: CONFETTI_COLS[(c * 3 + t * 5) % (CONFETTI_COLS.length - 1)]
            });
          }
        }

        // Closed rear grandstand backwall + sleek continuous canopy roof
        var rDist = (tiers - 1) * 1.45 + 0.72;
        var rx = cx - dirSin * rDist, rz = cz - dirCos * rDist;
        var ryH = tiers * 0.92 + 2.45;

        // Solid backwall closing the gap from bleachers cleanly up into the canopy roof
        standTemplateM.push({ g: box, m: xf(rx, ryH * 0.5, rz, 0, rotY, 0, width + 0.8, ryH, 0.42) });
        // Crisp light inner backwall cladding band under canopy eaves
        miscVC.push({ g: box, m: xf(rx + dirSin * 0.24, ryH - 1.35, rz + dirCos * 0.24, 0, rotY, 0, width + 0.3, 2.4, 0.14), c: 0xdbe4f0 });
        // Roof deck overlapping backwall cleanly and cantilevering over tiers
        miscVC.push({ g: box, m: xf(rx + dirSin * 2.55, ryH + 0.08, rz + dirCos * 2.55, 0.075, rotY, 0, width + 1.8, 0.36, 6.2), c: 0xf1f5f9 });
        // Bold accent fascia ribbon on front roof lip
        standTemplateA.push({ g: box, m: xf(rx + dirSin * 5.55, ryH - 0.18, rz + dirCos * 5.55, 0, rotY, 0, width + 1.85, 0.32, 0.26) });
        // Underside structural steel trusses & back columns
        var trussCount = max(2, M.round(width / 8.5));
        for (var p = 0; p < trussCount; p++) {
          var frac = (p / (trussCount - 1)) - 0.5;
          var px = rx + rightX * (width * 0.86 * frac), pz = rz + rightZ * (width * 0.86 * frac);
          miscVC.push({ g: box, m: xf(px + dirSin * 0.2, ryH * 0.5, pz + dirCos * 0.2, 0, rotY, 0, 0.40, ryH, 0.40), c: 0x64748b });
          miscVC.push({ g: box, m: xf(px + dirSin * 2.5, ryH - 0.16, pz + dirCos * 2.5, 0.075, rotY, 0, 0.26, 0.24, 5.4), c: 0x475569 });
        }
      }

      for (var stK = 0; stK < THEME_KEYS.length; stK++) {
        var tKey = THEME_KEYS[stK], th2 = THEMES[tKey];
        var mergedSt = [];
        for (var mi = 0; mi < standTemplateM.length; mi++) mergedSt.push({ g: standTemplateM[mi].g, m: standTemplateM[mi].m, c: th2.standMain });
        for (var ai2 = 0; ai2 < standTemplateA.length; ai2++) mergedSt.push({ g: standTemplateA[ai2].g, m: standTemplateA[ai2].m, c: th2.standAcc });
        standsThemeGeos[tKey] = mergeGeos(mergedSt, true);
      }
      standsMesh = new T.Mesh(standsThemeGeos.school, matStadiumVC);
      scene.add(standsMesh);

      // Ad-boards around goal & sidelines (pure geometric chevrons/diamonds, ZERO text!)
      function addAdStrip(x, z, len, rotY, segCount) {
        var segW = len / segCount;
        var dirCos = cos(rotY), dirSin = sin(rotY);
        for (var i = 0; i < segCount; i++) {
          var off = (i - (segCount - 1) * 0.5) * segW;
          var sx = x + dirCos * off, sz = z - dirSin * off;
          (i % 2 === 0 ? adBg : adAlt).push({ g: box, m: xf(sx, 0.48, sz, 0, rotY, 0, segW - 0.08, 0.96, 0.22) });
          var fx = sx + dirSin * 0.13, fz = sz + dirCos * 0.13;
          adIc.push({ g: box, m: xf(fx, 0.48, fz, 0, rotY, PI * 0.25, 0.42, 0.42, 0.05) });
        }
      }
      addAdStrip(-12.6, -3.9, 15.6, 0, 6);
      addAdStrip(12.6, -3.9, 15.6, 0, 6);
      addAdStrip(-22.2, 11.5, 28.0, PI * 0.5, 10);
      addAdStrip(22.2, 11.5, 28.0, -PI * 0.5, 10);

      // 2 Hero North Floodlight Towers visibly INSIDE fov=38 title & gameplay frame (x = ±17.8, z = -7.2)
      // plus 2 rear arena towers behind camera for surround glow
      var towerCoords = [
        [-17.8, -7.2,  0.46,  9.2, 1],
        [ 17.8, -7.2, -0.46,  9.2, 1],
        [-26.5, 29.5,  2.30, 15.5, 0],
        [ 26.5, 29.5, -2.30, 15.5, 0]
      ];
      var cylPole = new T.CylinderGeometry(0.24, 0.38, 1, 8);
      var lampSph = new T.BoxGeometry(0.68, 0.46, 0.12);
      var coneGeo = new T.ConeGeometry(5.2, 20, 10, 1, true);
      coneGeo.translate(0, -10, 0);

      for (var ti = 0; ti < towerCoords.length; ti++) {
        var tc = towerCoords[ti], tx = tc[0], tz = tc[1], tryA = tc[2], tH = tc[3], isHero = tc[4];
        // Tapered steel mast + cross-collar brace
        miscVC.push({ g: cylPole, m: xf(tx, tH * 0.5, tz, 0, 0, 0, 1, tH, 1), c: 0x94a3b8 });
        miscVC.push({ g: box, m: xf(tx, tH - 0.55, tz, 0, tryA, 0, 1.4, 0.22, 0.42), c: 0x475569 });
        // Floodlight lamp head housing
        var headY = tH + 0.35;
        miscVC.push({ g: box, m: xf(tx, headY, tz, 0.34, tryA, 0, 3.3, 1.42, 0.48), c: 0x1e293b });
        // Bright 6-lamp array (3 cols x 2 rows) on front face so towers read crisply in day & night!
        var fSin = sin(tryA), fCos = cos(tryA);
        var rCos = cos(tryA), rSin = -sin(tryA);
        for (var lr = -1; lr <= 1; lr += 2) {
          for (var lc = -1; lc <= 1; lc++) {
            var lx = tx + fSin * 0.27 + rCos * (lc * 0.94);
            var lz = tz + fCos * 0.27 + rSin * (lc * 0.94);
            var ly2 = headY + lr * 0.32;
            miscVC.push({ g: lampSph, m: xf(lx, ly2, lz, 0.34, tryA, 0), c: 0xfff9c4 });
          }
        }
        // Volumetric beam cones aimed smoothly onto pitch
        beamParts.push({ g: coneGeo, m: xf(tx, headY - 0.2, tz, 0.58 * (tz < 0 ? 1 : -0.7), tryA, (tx < 0 ? 0.38 : -0.38), 1, 1, 1) });
        if (isHero) {
          magentaBeamParts.push({ g: coneGeo, m: xf(tx, headY - 0.25, tz, 0.72, tryA * 0.55, (tx < 0 ? 0.62 : -0.62), 0.92, 1.05, 0.92) });
        }
      }

      // Corner flagpoles + Goalpost pennant pins
      var flagPin = new T.CylinderGeometry(0.035, 0.035, 1.35, 6);
      miscVC.push({ g: flagPin, m: xf(-21, 0.675, 0), c: 0xffffff });
      miscVC.push({ g: flagPin, m: xf(21, 0.675, 0), c: 0xffffff });
      var goalPin = new T.CylinderGeometry(0.025, 0.025, 0.58, 6);
      miscVC.push({ g: goalPin, m: xf(-GOAL_HW, GOAL_H + 0.29, 0), c: 0xe2e8f0 });
      miscVC.push({ g: goalPin, m: xf(GOAL_HW, GOAL_H + 0.29, 0), c: 0xe2e8f0 });

      // Lush low-poly trees behind school/park stands
      var coneTree = new T.ConeGeometry(2.2, 4.8, 7);
      var trunkGeo = new T.CylinderGeometry(0.35, 0.45, 1.8, 5);
      var treeSpots = [[-22, -14], [-17, -16], [17, -16], [22, -14], [-31, -2], [31, -2], [-31, 22], [31, 22]];
      for (var tr = 0; tr < treeSpots.length; tr++) {
        var tsx = treeSpots[tr][0], tsz = treeSpots[tr][1], sc = 0.85 + (tr % 3) * 0.22;
        treeParts.push({ g: coneTree, m: xf(tsx, 3.4 * sc, tsz, 0, tr * 0.9, 0, sc, sc, sc) });
        miscVC.push({ g: trunkGeo, m: xf(tsx, 0.9 * sc, tsz, 0, 0, 0, sc, sc, sc), c: 0x78350f });
      }

      // Fluffy stadium clouds & night sky stars
      var cloudParts = [], starParts = [];
      var puffGeo = new T.IcosahedronGeometry(1, 1);
      var cloudArcs = [[-28, 22, -46, 4.2], [-8, 26, -52, 5.0], [16, 24, -48, 4.5], [34, 20, -42, 3.8], [-38, 19, -24, 3.5], [40, 21, -22, 3.6]];
      for (var ci = 0; ci < cloudArcs.length; ci++) {
        var cl = cloudArcs[ci];
        cloudParts.push({ g: puffGeo, m: xf(cl[0], cl[1], cl[2], 0, 0, 0, cl[3] * 1.5, cl[3] * 0.72, cl[3] * 0.8) });
        cloudParts.push({ g: puffGeo, m: xf(cl[0] - cl[3] * 1.2, cl[1] - 0.7, cl[2] + 0.5, 0, 0, 0, cl[3] * 0.95, cl[3] * 0.58, cl[3] * 0.65) });
        cloudParts.push({ g: puffGeo, m: xf(cl[0] + cl[3] * 1.25, cl[1] - 0.5, cl[2] - 0.4, 0, 0, 0, cl[3] * 1.05, cl[3] * 0.62, cl[3] * 0.7) });
      }
      var starOct = new T.OctahedronGeometry(0.32, 0);
      for (var si2 = 0; si2 < 42; si2++) {
        var sa = -1.35 + (si2 / 41) * 2.7;
        var sy = 15 + ((si2 * 17) % 23);
        var sr = 58 + (si2 % 5) * 4;
        starParts.push({ g: starOct, m: xf(sin(sa) * sr, sy, -cos(sa) * sr + 6, si2 * 0.4, si2 * 0.7, 0, 0.7 + (si2 % 3) * 0.45) });
      }

      scene.add(new T.Mesh(mergeGeos(miscVC, true), matStadiumVC));
      scene.add(new T.Mesh(mergeGeos(adBg, false), matAdA));
      scene.add(new T.Mesh(mergeGeos(adAlt, false), matAdB));
      scene.add(new T.Mesh(mergeGeos(adIc, false), matAdIcon));

      treesMesh = new T.Mesh(mergeGeos(treeParts, false), matTree);
      cloudsMesh = new T.Mesh(mergeGeos(cloudParts, false), matCloud);
      starsMesh = new T.Mesh(mergeGeos(starParts, false), matStarSky);
      beamConesMesh = new T.Mesh(mergeGeos(beamParts, false), matBeam);
      beamConesMesh.renderOrder = 2;
      neonMagentaBeams = new T.Mesh(mergeGeos(magentaBeamParts, false), matBeamMagenta);
      neonMagentaBeams.renderOrder = 2;
      neonMagentaBeams.visible = false;
      scene.add(treesMesh, cloudsMesh, starsMesh, beamConesMesh, neonMagentaBeams);

      /* ---------- 5 World Landmarks behind the North Stand (z ~ -18..-34, y ~ 8..14.4) ---------- */
      // 1. SCHOOL: Red-brick schoolhouse silhouette with clock tower, white clock face & rooftop pennants
      (function buildSchoolLandmark() {
        var p = [];
        var cyl = new T.CylinderGeometry(1, 1, 1, 16);
        var spire = new T.ConeGeometry(1, 1, 4);
        var triFlag = new T.ConeGeometry(0.36, 0.78, 3);
        var z0 = -20.5;
        // Main red-brick hall + cream stone cornices
        p.push({ g: box, m: xf(0, 5.25, z0, 0, 0, 0, 16.4, 10.5, 4.6), c: 0xc84b31 });
        p.push({ g: box, m: xf(0, 10.55, z0 + 0.15, 0, 0, 0, 16.9, 0.34, 4.9), c: 0xf8fafc });
        p.push({ g: box, m: xf(0, 8.35, z0 + 0.12, 0, 0, 0, 16.7, 0.24, 4.75), c: 0xf1f5f9 });
        // Pitched slate roof
        p.push({ g: box, m: xf(0, 11.45, z0 + 1.1, -0.42, 0, 0, 17.0, 0.32, 3.0), c: 0x334155 });
        p.push({ g: box, m: xf(0, 11.45, z0 - 1.1,  0.42, 0, 0, 17.0, 0.32, 3.0), c: 0x1e293b });
        p.push({ g: box, m: xf(0, 11.35, z0, 0, 0, 0, 16.2, 1.35, 3.2), c: 0x334155 });
        // Sunlit classroom windows across upper facade (visible cleanly above North canopy)
        var winXs = [-6.2, -4.1, -2.0, 2.0, 4.1, 6.2];
        for (var wi = 0; wi < winXs.length; wi++) {
          p.push({ g: box, m: xf(winXs[wi], 9.45, z0 + 2.34, 0, 0, 0, 1.22, 1.36, 0.16), c: 0xffffff });
          p.push({ g: box, m: xf(winXs[wi], 9.45, z0 + 2.40, 0, 0, 0, 0.96, 1.08, 0.14), c: 0x7dd3fc });
        }
        // Central Clock Tower + White Clock Face + Hands + Cupola Spire
        p.push({ g: box, m: xf(0, 11.5, z0 + 0.6, 0, 0, 0, 3.4, 5.0, 3.4), c: 0xb83b24 });
        p.push({ g: box, m: xf(0, 13.95, z0 + 0.6, 0, 0, 0, 3.7, 0.30, 3.7), c: 0xf8fafc });
        p.push({ g: cyl, m: xf(0, 12.15, z0 + 2.34, PI * 0.5, 0, 0, 1.12, 0.18, 1.12), c: 0x1e293b });
        p.push({ g: cyl, m: xf(0, 12.15, z0 + 2.39, PI * 0.5, 0, 0, 0.96, 0.18, 0.96), c: 0xffffff });
        // Clock hands (10:10) + center pin
        p.push({ g: box, m: xf(-0.22, 12.34, z0 + 2.51, 0, 0, 0.72, 0.12, 0.62, 0.08), c: 0x1e293b });
        p.push({ g: box, m: xf( 0.28, 12.38, z0 + 2.51, 0, 0, -0.85, 0.10, 0.78, 0.08), c: 0x1e293b });
        p.push({ g: cyl, m: xf(0, 12.15, z0 + 2.53, PI * 0.5, 0, 0, 0.12, 0.12, 0.12), c: 0xffd32a });
        // Pointed cupola spire + golden finial
        p.push({ g: spire, m: xf(0, 15.05, z0 + 0.6, 0, PI * 0.25, 0, 2.5, 2.1, 2.5), c: 0x1e293b });
        p.push({ g: cyl, m: xf(0, 16.3, z0 + 0.6, 0, 0, 0, 0.08, 1.1, 0.08), c: 0xffd32a });
        // Flanking mini rooftop towers + colorful festive rooftop pennants
        var penCols = [0xff4757, 0xffd32a, 0x00f5d4, 0x38bdf8, 0x2ed573];
        for (var side = -1; side <= 1; side += 2) {
          p.push({ g: cyl, m: xf(side * 7.6, 12.2, z0 + 0.6, 0, 0, 0, 0.07, 2.1, 0.07), c: 0xf8fafc });
          p.push({ g: triFlag, m: xf(side * 7.6 + side * 0.42, 12.95, z0 + 0.6, 0, 0, -side * PI * 0.5), c: side < 0 ? 0xff4757 : 0xffd32a });
          for (var pf = 0; pf < 5; pf++) {
            var fu = (pf + 0.5) / 5;
            var fx = lerp(side * 1.9, side * 7.5, fu);
            var fy = lerp(13.25, 12.65, fu) - sin(fu * PI) * 0.42;
            p.push({ g: triFlag, m: xf(fx, fy, z0 + 0.85, 0, 0, PI, 0.9, 0.9, 0.3), c: penCols[(pf + (side > 0 ? 2 : 0)) % penCols.length] });
          }
        }
        landmarks.school = new T.Mesh(mergeGeos(p, true), matVC);
        scene.add(landmarks.school);
        cyl.dispose(); spire.dispose(); triFlag.dispose();
      })();

      // 2. PARK: Graceful park pergola arches + 5 colorful drifting hot-air balloons
      (function buildParkLandmark() {
        var p = [];
        var archCenters = [[-8.6, 11.4, 3.4], [0, 12.4, 4.4], [8.6, 11.4, 3.4]];
        var z0 = -19.8;
        var treeCrown = new T.IcosahedronGeometry(2.1, 1);
        for (var ai3 = 0; ai3 < archCenters.length; ai3++) {
          var ac = archCenters[ai3], ax = ac[0], peakY = ac[1], rad = ac[2];
          // Pillars
          p.push({ g: box, m: xf(ax - rad, (peakY - rad) * 0.5 + 1.5, z0, 0, 0, 0, 0.55, peakY - rad + 3.0, 0.55), c: 0xf8fafc });
          p.push({ g: box, m: xf(ax + rad, (peakY - rad) * 0.5 + 1.5, z0, 0, 0, 0, 0.55, peakY - rad + 3.0, 0.55), c: 0xf8fafc });
          // Segmented park arch ribs
          var nSeg = 10;
          for (var s = 0; s < nSeg; s++) {
            var aMid = ((s + 0.5) / nSeg) * PI;
            var sx = ax + cos(aMid) * rad;
            var sy = (peakY - rad) + sin(aMid) * rad;
            var segLen = (PI * rad) / nSeg + 0.14;
            p.push({ g: box, m: xf(sx, sy, z0, 0, 0, aMid - PI * 0.5, segLen, 0.42, 0.48), c: (s & 1) ? 0x10b981 : 0xf8fafc });
            if (s === 2 || s === 5 || s === 7) {
              p.push({ g: box, m: xf(sx, sy - 0.55, z0 + 0.1, 0, 0, PI * 0.25, 0.45, 0.45, 0.12), c: s === 5 ? 0xffd32a : 0xff6b81 });
            }
          }
        }
        // Lush rounded park treetops peaking behind the North Stand
        var parkTrees = [[-13.5, 9.6, -21.0, 1.3], [-4.5, 9.2, -21.2, 1.15], [4.5, 9.2, -21.2, 1.15], [13.5, 9.6, -21.0, 1.3]];
        for (var pt = 0; pt < parkTrees.length; pt++) {
          var tr2 = parkTrees[pt];
          p.push({ g: treeCrown, m: xf(tr2[0], tr2[1], tr2[2], 0, pt * 0.7, 0, tr2[3], tr2[3] * 0.9, tr2[3]), c: (pt & 1) ? 0x26de81 : 0x20bf6b });
        }
        landmarks.parkArches = new T.Mesh(mergeGeos(p, true), matVC);
        landmarks.parkArches.visible = false;
        scene.add(landmarks.parkArches);
        treeCrown.dispose();

        // Instanced colorful drifting hot-air balloons (1 draw call!)
        var envSph = new T.SphereGeometry(1.38, 10, 8);
        var envCone = new T.ConeGeometry(0.95, 1.15, 10);
        var envBand = new T.TorusGeometry(1.36, 0.11, 6, 12);
        var bsk = new T.BoxGeometry(0.56, 0.48, 0.56);
        var rope = new T.CylinderGeometry(0.03, 0.03, 0.75, 4);
        var bGeo = mergeGeos([
          { g: envSph, m: xf(0, 0.45, 0, 0, 0, 0, 1.0, 1.12, 1.0), c: 0xffffff },
          { g: envCone, m: xf(0, -0.92, 0, PI, 0, 0), c: 0xe2e8f0 },
          { g: envBand, m: xf(0, 0.45, 0, PI * 0.5, 0, 0), c: 0xfef9c3 },
          { g: rope, m: xf(-0.22, -1.65, 0), c: 0x94a3b8 },
          { g: rope, m: xf( 0.22, -1.65, 0), c: 0x94a3b8 },
          { g: bsk, m: xf(0, -2.1, 0), c: 0x92400e }
        ], true);
        envSph.dispose(); envCone.dispose(); envBand.dispose(); bsk.dispose(); rope.dispose();
        var balloonInst = new T.InstancedMesh(bGeo, matVC, BALLOON_DEFS.length);
        if (balloonInst.instanceMatrix.setUsage && T.DynamicDrawUsage !== undefined) {
          balloonInst.instanceMatrix.setUsage(T.DynamicDrawUsage);
        }
        balloonInst.frustumCulled = false;
        for (var bi = 0; bi < BALLOON_DEFS.length; bi++) {
          balloonInst.setColorAt(bi, _c1.setHex(BALLOON_DEFS[bi].col));
        }
        if (balloonInst.instanceColor) balloonInst.instanceColor.needsUpdate = true;
        balloonInst.visible = false;
        landmarks.parkBalloons = balloonInst;
        scene.add(balloonInst);
      })();

      // 3. SUNSET: Big glowing golden sunset sun disc on horizon + stylized palm trees
      (function buildSunsetLandmark() {
        var cOuter = new T.CircleGeometry(7.8, 28);
        var cMid = new T.CircleGeometry(6.0, 28);
        var cCore = new T.CircleGeometry(4.4, 28);
        var stripe = new T.PlaneGeometry(14.0, 0.42);
        var sunParts = [
          { g: cOuter, m: xf(0, 10.9, -34.4), c: 0xff7b47 },
          { g: cMid,   m: xf(0, 10.9, -34.2), c: 0xffbe0b },
          { g: cCore,  m: xf(0, 10.9, -34.0), c: 0xfff3a0 },
          { g: stripe, m: xf(0, 8.9, -33.85), c: 0xff7b47 },
          { g: stripe, m: xf(0, 9.75, -33.85, 0, 0, 0, 0.88, 0.65, 1), c: 0xff9f43 }
        ];
        landmarks.sunsetSun = new T.Mesh(mergeGeos(sunParts, true), matBasicVCNoFog);
        landmarks.sunsetSun.visible = false;
        scene.add(landmarks.sunsetSun);
        cOuter.dispose(); cMid.dispose(); cCore.dispose(); stripe.dispose();

        // Stylized tropical palm trees flanking behind North Stand
        var trunkSeg = new T.CylinderGeometry(0.24, 0.34, 2.8, 6);
        var frondGeo = new T.BoxGeometry(0.68, 0.14, 3.1);
        var nutGeo = new T.SphereGeometry(0.22, 6, 5);
        var palmSpecs = [
          [-14.6, -18.8, 1.08,  0.22],
          [-10.8, -19.8, 1.22,  0.14],
          [ -7.2, -20.6, 0.96, -0.10],
          [  7.2, -20.6, 0.98,  0.12],
          [ 10.8, -19.8, 1.24, -0.15],
          [ 14.6, -18.8, 1.10, -0.22]
        ];
        var palmParts = [];
        for (var pi2 = 0; pi2 < palmSpecs.length; pi2++) {
          var ps = palmSpecs[pi2], px0 = ps[0], pz0 = ps[1], pSc = ps[2], lean = ps[3];
          var curX = px0, curY = 2.0;
          for (var seg = 0; seg < 4; seg++) {
            var tilt = lean * (seg + 0.6);
            var sh = 2.6 * pSc;
            palmParts.push({ g: trunkSeg, m: xf(curX, curY + sh * 0.5, pz0, 0, 0, -tilt, pSc * (1 - seg * 0.1), pSc, pSc * (1 - seg * 0.1)), c: (seg & 1) ? 0x6d4c41 : 0x5c3a21 });
            curX += sin(tilt) * sh * 0.92;
            curY += cos(tilt) * sh * 0.94;
          }
          // Coconuts under crown
          palmParts.push({ g: nutGeo, m: xf(curX - 0.25, curY - 0.18, pz0 + 0.2), c: 0x78350f });
          palmParts.push({ g: nutGeo, m: xf(curX + 0.25, curY - 0.18, pz0 + 0.2), c: 0x78350f });
          // 7 arching palm fronds
          for (var fr = 0; fr < 7; fr++) {
            var fa = (fr / 7) * TAU + pi2 * 0.4;
            var fx2 = curX + cos(fa) * 1.45 * pSc;
            var fz2 = pz0 + sin(fa) * 1.45 * pSc;
            var fCol = (fr % 2 === 0) ? 0x15803d : 0x22c55e;
            palmParts.push({ g: frondGeo, m: xf(fx2, curY + 0.15, fz2, 0.34, -fa + PI * 0.5, 0, pSc, pSc, pSc), c: fCol });
          }
        }
        landmarks.sunsetPalms = new T.Mesh(mergeGeos(palmParts, true), matVC);
        landmarks.sunsetPalms.visible = false;
        scene.add(landmarks.sunsetPalms);
        trunkSeg.dispose(); frondGeo.dispose(); nutGeo.dispose();
      })();

      // 4. NEON: Glowing neon cyber arches + neon pylon spires (paired with cyan + magenta volumetric beams)
      (function buildNeonLandmark() {
        var p = [];
        var arches = [
          { z: -18.6, rad: 10.4, baseY: 2.0, col: 0x00f5d4, thick: 0.34 },
          { z: -21.4, rad: 13.0, baseY: 1.0, col: 0xf72585, thick: 0.38 },
          { z: -24.2, rad: 15.6, baseY: -0.6, col: 0x38bdf8, thick: 0.34 }
        ];
        var nSeg = 18;
        for (var ai4 = 0; ai4 < arches.length; ai4++) {
          var ar = arches[ai4];
          for (var s = 0; s < nSeg; s++) {
            var ang = ((s + 0.5) / nSeg) * PI;
            var ax = cos(ang) * ar.rad;
            var ay = ar.baseY + sin(ang) * ar.rad;
            var sl = (PI * ar.rad) / nSeg + 0.12;
            p.push({ g: box, m: xf(ax, ay, ar.z, 0, 0, ang - PI * 0.5, sl, ar.thick, ar.thick), c: ar.col });
          }
        }
        // Twin flanking cyber-neon diamond pylons
        var oct = new T.OctahedronGeometry(0.95, 0);
        for (var side = -1; side <= 1; side += 2) {
          var px2 = side * 14.2, pz2 = -18.8;
          p.push({ g: box, m: xf(px2, 7.6, pz2, 0, 0, 0, 0.42, 9.8, 0.42), c: 0x7b2cbf });
          p.push({ g: box, m: xf(px2, 10.6, pz2, 0, 0, 0, 1.5, 0.24, 0.5), c: 0x00f5d4 });
          p.push({ g: box, m: xf(px2, 11.7, pz2, 0, 0, 0, 1.1, 0.24, 0.5), c: 0xf72585 });
          p.push({ g: oct, m: xf(px2, 13.1, pz2, 0, PI * 0.25, 0, 0.85, 1.2, 0.85), c: 0x00f5d4 });
        }
        landmarks.neonArches = new T.Mesh(mergeGeos(p, true), matBasicVCNoFog);
        landmarks.neonArches.visible = false;
        scene.add(landmarks.neonArches);
        oct.dispose();
      })();

      // 5. FINAL: Grand overhead stadium arch + Giant gleaming Golden Championship Cup monument
      (function buildFinalLandmark() {
        // Grand Overhead Stadium Arch spanning North Stand (x = -17.6..+17.6, peaking at y = 14.2)
        var ap = [];
        var spanX = 17.6, baseY = 6.2, riseY = 8.0, zArch = -14.8;
        var nSeg = 20;
        for (var s = 0; s < nSeg; s++) {
          var u0 = s / nSeg, u1 = (s + 1) / nSeg, uM = (u0 + u1) * 0.5;
          var x0 = lerp(-spanX, spanX, u0), x1 = lerp(-spanX, spanX, u1), xm = (x0 + x1) * 0.5;
          var y0 = baseY + sin(u0 * PI) * riseY;
          var y1 = baseY + sin(u1 * PI) * riseY;
          var ym = (y0 + y1) * 0.5;
          var ang = atan2(y1 - y0, x1 - x0);
          var sl = sqrt((x1 - x0) * (x1 - x0) + (y1 - y0) * (y1 - y0)) + 0.14;
          // Twin parallel silver-white chords + golden inner spine
          ap.push({ g: box, m: xf(xm, ym + 0.34, zArch, 0, 0, ang, sl, 0.32, 0.45), c: 0xf8fafc });
          ap.push({ g: box, m: xf(xm, ym - 0.34, zArch, 0, 0, ang, sl, 0.28, 0.42), c: 0xcbd5e1 });
          ap.push({ g: box, m: xf(xm, ym, zArch + 0.08, 0, 0, ang + 0.45, 0.22, 0.78, 0.24), c: 0xfbbf24 });
        }
        // Royal arch abutment pillars at ±17.6
        ap.push({ g: box, m: xf(-spanX, 3.4, zArch, 0, 0, 0, 1.35, 6.8, 1.35), c: 0x334155 });
        ap.push({ g: box, m: xf( spanX, 3.4, zArch, 0, 0, 0, 1.35, 6.8, 1.35), c: 0x334155 });
        landmarks.finalArch = new T.Mesh(mergeGeos(ap, true), matVC);
        landmarks.finalArch.visible = false;
        scene.add(landmarks.finalArch);

        // Giant Gleaming Golden Championship Cup Monument (x = 0, z = -19.6, y = 6.8..13.6)
        var cp = [];
        var cyl12 = new T.CylinderGeometry(1, 1, 1, 14);
        var torHandle = new T.TorusGeometry(0.95, 0.20, 8, 16, PI * 1.15);
        var starCrown = new T.OctahedronGeometry(0.75, 0);
        var zc = -19.6;
        // Stepped dark navy & gold pedestal
        cp.push({ g: box,   m: xf(0, 7.2, zc, 0, 0, 0, 4.4, 1.6, 3.2), c: 0x1e293b });
        cp.push({ g: box,   m: xf(0, 8.12, zc, 0, 0, 0, 3.8, 0.32, 2.8), c: 0xfbbf24 });
        // Flared trophy foot + stem + ornamental collar
        cp.push({ g: cyl12, m: xf(0, 8.6, zc, 0, 0, 0, 1.35, 0.65, 1.35), c: 0xf59e0b });
        cp.push({ g: cyl12, m: xf(0, 9.3, zc, 0, 0, 0, 0.56, 1.1, 0.56), c: 0xffd32a });
        cp.push({ g: cyl12, m: xf(0, 9.8, zc, 0, 0, 0, 0.92, 0.34, 0.92), c: 0xfff3a0 });
        // Sculpted golden chalice bowl (tapered wide cup)
        var bowlGeo = new T.CylinderGeometry(1.85, 0.72, 2.55, 16);
        cp.push({ g: bowlGeo, m: xf(0, 11.15, zc), c: 0xffd32a });
        // Bright crown rim lip
        var rimTor = new T.TorusGeometry(1.86, 0.18, 8, 18);
        cp.push({ g: rimTor, m: xf(0, 12.42, zc, PI * 0.5, 0, 0), c: 0xfff799 });
        // Iconic curved left & right ceremonial trophy handles
        cp.push({ g: torHandle, m: xf(-1.68, 11.2, zc, 0, 0, PI * 0.42), c: 0xfbbf24 });
        cp.push({ g: torHandle, m: xf( 1.68, 11.2, zc, 0, PI, PI * 0.42), c: 0xfbbf24 });
        // Hovering Championship Star atop the Cup
        cp.push({ g: starCrown, m: xf(0, 13.35, zc, 0, PI * 0.25, 0, 0.95, 1.18, 0.55), c: 0xfff9c4 });
        landmarks.finalCup = new T.Mesh(mergeGeos(cp, true), matGoldGleam);
        landmarks.finalCup.visible = false;
        scene.add(landmarks.finalCup);
        cyl12.dispose(); bowlGeo.dispose(); rimTor.dispose(); torHandle.dispose(); starCrown.dispose();
      })();

      box.dispose(); cylPole.dispose(); lampSph.dispose(); coneGeo.dispose(); flagPin.dispose();
      goalPin.dispose(); coneTree.dispose(); trunkGeo.dispose(); puffGeo.dispose(); starOct.dispose();
    })();

    // Instanced cheering spectators with rounded heads & shoulders (1 draw call!)
    var maxCrowd = crowdSeats.length;
    var crowdGeo = (function () {
      var torso = new T.CylinderGeometry(0.24, 0.29, 0.54, 8);
      var shoulders = new T.SphereGeometry(0.26, 8, 6);
      var head = new T.SphereGeometry(0.21, 8, 6);
      var g = mergeGeos([
        { g: torso, m: xf(0, -0.02, 0) },
        { g: shoulders, m: xf(0, 0.22, 0, 0, 0, 0, 1.24, 0.56, 0.86) },
        { g: head, m: xf(0, 0.51, 0) }
      ], false);
      torso.dispose(); shoulders.dispose(); head.dispose();
      return g;
    })();
    var matCrowd = makeLitMat({ color: 0xffffff });
    var crowdMesh = new T.InstancedMesh(crowdGeo, matCrowd, maxCrowd);
    if (crowdMesh.instanceMatrix.setUsage && T.DynamicDrawUsage !== undefined) {
      crowdMesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    }
    crowdMesh.frustumCulled = false;
    for (var ci2 = 0; ci2 < maxCrowd; ci2++) {
      var seat = crowdSeats[ci2];
      _c1.setHex(seat.col);
      crowdMesh.setColorAt(ci2, _c1);
      _euler.set(0, seat.ry, 0);
      _quat.setFromEuler(_euler);
      _v1.set(seat.x, seat.y, seat.z);
      _mat4.compose(_v1, _quat, _scale);
      crowdMesh.setMatrixAt(ci2, _mat4);
    }
    if (crowdMesh.instanceColor) crowdMesh.instanceColor.needsUpdate = true;
    scene.add(crowdMesh);
    var activeCrowdCount = lowTier ? min(maxCrowd, 72) : maxCrowd;
    Kit.webgl.shrinkCount(crowdMesh, activeCrowdCount);

    /* ============================================================ 3D Goal & Deforming Net */
    var goalGroup = new T.Group();
    scene.add(goalGroup);

    var matPost = makeLitMat({ color: 0xffffff, emissive: 0x1e293b, emissiveIntensity: 0.12 });
    (function buildGoalFrame() {
      var p = [];
      var postCyl = new T.CylinderGeometry(POST_R, POST_R, GOAL_H + POST_R, 12);
      var barCyl = new T.CylinderGeometry(POST_R, POST_R, GOAL_HW * 2 + POST_R * 2, 12);
      var backCyl = new T.CylinderGeometry(0.055, 0.055, 1, 8);
      var jointSph = new T.SphereGeometry(POST_R * 1.12, 10, 8);

      p.push({ g: postCyl, m: xf(-GOAL_HW, (GOAL_H + POST_R) * 0.5, 0) });
      p.push({ g: postCyl, m: xf(GOAL_HW, (GOAL_H + POST_R) * 0.5, 0) });
      p.push({ g: barCyl, m: xf(0, GOAL_H, 0, 0, 0, PI * 0.5) });
      p.push({ g: jointSph, m: xf(-GOAL_HW, GOAL_H, 0) });
      p.push({ g: jointSph, m: xf(GOAL_HW, GOAL_H, 0) });

      for (var s = -1; s <= 1; s += 2) {
        var gx = s * GOAL_HW;
        p.push({ g: backCyl, m: xf(gx, GOAL_H, -GOAL_TOP_D * 0.5, PI * 0.5, 0, 0, 1, GOAL_TOP_D, 1) });
        p.push({ g: backCyl, m: xf(gx, 0.045, -GOAL_D * 0.5, PI * 0.5, 0, 0, 1, GOAL_D, 1) });
        var dy = GOAL_H - 0.045, dz = GOAL_D - GOAL_TOP_D, sl = sqrt(dy * dy + dz * dz);
        p.push({ g: backCyl, m: xf(gx, GOAL_H * 0.5, -(GOAL_TOP_D + GOAL_D) * 0.5, atan2(dz, dy), 0, 0, 1, sl, 1) });
      }
      p.push({ g: backCyl, m: xf(0, 0.045, -GOAL_D, 0, 0, PI * 0.5, 1, GOAL_HW * 2, 1) });
      p.push({ g: backCyl, m: xf(0, GOAL_H, -GOAL_TOP_D, 0, 0, PI * 0.5, 1, GOAL_HW * 2, 1) });

      goalGroup.add(new T.Mesh(mergeGeos(p, false), matPost));
      postCyl.dispose(); barCyl.dispose(); backCyl.dispose(); jointSph.dispose();
    })();

    // Subdivided dynamic 3D Goal Net (LineSegments with smooth ripple deformation)
    var matNet = trackMat(new T.LineBasicMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.78 }));
    var netBasePos = null, netPos = null, netWeights = null, netGeo = null, netDirty = false;
    (function buildGoalNet() {
      var segs = [];
      function backZAt(y) { return lerp(-GOAL_D, -GOAL_TOP_D, clamp(y / GOAL_H, 0, 1)); }
      function weightAt(x, y, z) {
        var frontPin = (z > -0.06) && (abs(abs(x) - GOAL_HW) < 0.08 || abs(y - GOAL_H) < 0.08);
        var groundPin = y < 0.06;
        if (frontPin || groundPin) return 0;
        var edgeFade = min(1, abs(z) * 1.15) * min(1, y * 1.4);
        return clamp(edgeFade, 0.15, 1);
      }
      function pushSeg(x0, y0, z0, x1, y1, z1) { segs.push(x0, y0, z0, x1, y1, z1); }

      var nx = 18, ny = 10, nz = 7;
      var i, j, x0, x1, y0, y1, z0, z1;
      for (j = 0; j <= ny; j++) {
        y0 = (j / ny) * GOAL_H; z0 = backZAt(y0);
        for (i = 0; i < nx; i++) {
          x0 = -GOAL_HW + (i / nx) * GOAL_HW * 2;
          x1 = -GOAL_HW + ((i + 1) / nx) * GOAL_HW * 2;
          pushSeg(x0, y0, z0, x1, y0, z0);
        }
      }
      for (i = 0; i <= nx; i++) {
        x0 = -GOAL_HW + (i / nx) * GOAL_HW * 2;
        for (j = 0; j < ny; j++) {
          y0 = (j / ny) * GOAL_H; y1 = ((j + 1) / ny) * GOAL_H;
          pushSeg(x0, y0, backZAt(y0), x0, y1, backZAt(y1));
        }
      }
      for (j = 0; j <= nz; j++) {
        z0 = -(j / nz) * GOAL_TOP_D;
        for (i = 0; i < nx; i++) {
          x0 = -GOAL_HW + (i / nx) * GOAL_HW * 2;
          x1 = -GOAL_HW + ((i + 1) / nx) * GOAL_HW * 2;
          pushSeg(x0, GOAL_H, z0, x1, GOAL_H, z0);
        }
      }
      for (i = 0; i <= nx; i++) {
        x0 = -GOAL_HW + (i / nx) * GOAL_HW * 2;
        for (j = 0; j < nz; j++) {
          z0 = -(j / nz) * GOAL_TOP_D; z1 = -((j + 1) / nz) * GOAL_TOP_D;
          pushSeg(x0, GOAL_H, z0, x0, GOAL_H, z1);
        }
      }
      for (var side = -1; side <= 1; side += 2) {
        var sx = side * GOAL_HW;
        for (j = 0; j <= ny; j++) {
          y0 = (j / ny) * GOAL_H;
          var zb = backZAt(y0);
          for (i = 0; i < nz; i++) {
            pushSeg(sx, y0, (i / nz) * zb, sx, y0, ((i + 1) / nz) * zb);
          }
        }
        for (i = 1; i < nz; i++) {
          var u = i / nz;
          for (j = 0; j < ny; j++) {
            y0 = (j / ny) * GOAL_H; y1 = ((j + 1) / ny) * GOAL_H;
            pushSeg(sx, y0, u * backZAt(y0), sx, y1, u * backZAt(y1));
          }
        }
      }

      var vCount = segs.length / 3;
      netBasePos = new Float32Array(segs);
      netPos = new Float32Array(segs);
      netWeights = new Float32Array(vCount);
      for (var v = 0; v < vCount; v++) {
        netWeights[v] = weightAt(netBasePos[v * 3], netBasePos[v * 3 + 1], netBasePos[v * 3 + 2]);
      }
      netGeo = trackGeo(new T.BufferGeometry());
      var attr = new T.BufferAttribute(netPos, 3);
      if (attr.setUsage && T.DynamicDrawUsage !== undefined) attr.setUsage(T.DynamicDrawUsage);
      netGeo.setAttribute('position', attr);
      netGeo.computeBoundingSphere();
      netGeo.boundingSphere.radius = 8;
      var netLines = new T.LineSegments(netGeo, matNet);
      netLines.frustumCulled = false;
      goalGroup.add(netLines);
    })();

    /* ============================================================ Dynamic Wind Pennants & Corner Flags (1 Draw Call) */
    var FLAG_DEFS = [
      { x: -GOAL_HW, y: GOAL_H + 0.56, z: 0, len: 0.92, h: 0.28, c: 0xff4757 },
      { x:  GOAL_HW, y: GOAL_H + 0.56, z: 0, len: 0.92, h: 0.28, c: 0xffd32a },
      { x: -21,      y: 1.32,          z: 0, len: 0.78, h: 0.36, c: 0xff9f1a },
      { x:  21,      y: 1.32,          z: 0, len: 0.78, h: 0.36, c: 0x00f5d4 }
    ];
    var FLAG_SEGS = 6;
    var flagVertsPer = FLAG_SEGS * 6;
    var flagPos = new Float32Array(FLAG_DEFS.length * flagVertsPer * 3);
    var flagCol = new Float32Array(FLAG_DEFS.length * flagVertsPer * 3);
    var flagGeo = trackGeo(new T.BufferGeometry());
    (function initFlags() {
      for (var f = 0; f < FLAG_DEFS.length; f++) {
        var rgb = linRGB(FLAG_DEFS[f].c);
        var base = f * flagVertsPer * 3;
        for (var k = 0; k < flagVertsPer; k++) {
          flagCol[base + k * 3] = rgb[0];
          flagCol[base + k * 3 + 1] = rgb[1];
          flagCol[base + k * 3 + 2] = rgb[2];
        }
      }
      var pAttr = new T.BufferAttribute(flagPos, 3);
      if (pAttr.setUsage && T.DynamicDrawUsage !== undefined) pAttr.setUsage(T.DynamicDrawUsage);
      flagGeo.setAttribute('position', pAttr);
      flagGeo.setAttribute('color', new T.BufferAttribute(flagCol, 3));
      var matFlag = makeBasicMat({ vertexColors: true, side: T.DoubleSide });
      var flagMesh = new T.Mesh(flagGeo, matFlag);
      flagMesh.frustumCulled = false;
      scene.add(flagMesh);
    })();

    function updateWindFlags(windVal, time, reduced) {
      var wSign = windVal >= 0 ? 1 : -1;
      var wMag = abs(windVal);
      var stretch = clamp(0.28 + wMag * 0.22, 0.28, 1.15);
      var droopMax = clamp(0.32 - wMag * 0.08, 0.03, 0.32);
      var flutterAmp = reduced ? 0 : (0.025 + wMag * 0.038);
      var flutterSpd = 6.5 + wMag * 3.8;
      var o = 0;

      for (var f = 0; f < FLAG_DEFS.length; f++) {
        var fd = FLAG_DEFS[f];
        var dirX = wMag < 0.08 ? (f % 2 === 0 ? 1 : -1) : wSign;
        for (var s = 0; s < FLAG_SEGS; s++) {
          var u0 = s / FLAG_SEGS, u1 = (s + 1) / FLAG_SEGS;
          var x0 = fd.x + dirX * fd.len * stretch * u0;
          var x1 = fd.x + dirX * fd.len * stretch * u1;
          var yDrop0 = droopMax * u0 * u0 * fd.len;
          var yDrop1 = droopMax * u1 * u1 * fd.len;
          var z0 = fd.z + sin(time * flutterSpd - u0 * 5.2 + f * 1.3) * flutterAmp * u0;
          var z1 = fd.z + sin(time * flutterSpd - u1 * 5.2 + f * 1.3) * flutterAmp * u1;
          var h0 = fd.h * (1 - u0 * 0.78), h1 = fd.h * (1 - u1 * 0.78);
          var yt0 = fd.y - yDrop0, yb0 = yt0 - h0;
          var yt1 = fd.y - yDrop1, yb1 = yt1 - h1;

          flagPos[o] = x0; flagPos[o+1] = yt0; flagPos[o+2] = z0; o += 3;
          flagPos[o] = x0; flagPos[o+1] = yb0; flagPos[o+2] = z0; o += 3;
          flagPos[o] = x1; flagPos[o+1] = yt1; flagPos[o+2] = z1; o += 3;

          flagPos[o] = x1; flagPos[o+1] = yt1; flagPos[o+2] = z1; o += 3;
          flagPos[o] = x0; flagPos[o+1] = yb0; flagPos[o+2] = z0; o += 3;
          flagPos[o] = x1; flagPos[o+1] = yb1; flagPos[o+2] = z1; o += 3;
        }
      }
      Kit.webgl.uploadRange(flagGeo.attributes.position, flagPos.length);
    }

    /* ============================================================ 3D Wind-Breeze Ribbons (1 Draw Call, Midfield) */
    var RIBBON_DEFS = [
      { y: 1.55, z:  5.8, len: 5.2, amp: 0.24, phase: 0.0, spd: 1.00 },
      { y: 2.30, z:  9.8, len: 5.8, amp: 0.28, phase: 2.1, spd: 1.18 },
      { y: 1.85, z: 14.0, len: 4.8, amp: 0.22, phase: 4.2, spd: 0.92 }
    ];
    var RIBBON_SEGS = 10;
    var ribbonVertsPer = RIBBON_SEGS * 6;
    var ribbonPos = new Float32Array(RIBBON_DEFS.length * ribbonVertsPer * 3);
    var ribbonGeo = trackGeo(new T.BufferGeometry());
    var matWindRibbon = makeBasicMat({
      color: 0xe0f7ff, transparent: true, opacity: 0.34,
      side: T.DoubleSide, depthWrite: false
    });
    var windRibbonMesh = (function initWindRibbons() {
      var attr = new T.BufferAttribute(ribbonPos, 3);
      if (attr.setUsage && T.DynamicDrawUsage !== undefined) attr.setUsage(T.DynamicDrawUsage);
      ribbonGeo.setAttribute('position', attr);
      var m = new T.Mesh(ribbonGeo, matWindRibbon);
      m.frustumCulled = false;
      m.visible = false;
      m.renderOrder = 2;
      scene.add(m);
      return m;
    })();

    function updateWindRibbons(windVal, time, reduced) {
      var wMag = abs(windVal);
      if (wMag < 0.8 || reduced || lowTier) {
        windRibbonMesh.visible = false;
        return;
      }
      windRibbonMesh.visible = true;
      matWindRibbon.opacity = clamp(0.20 + (wMag - 0.8) * 0.09, 0.20, 0.42);
      var wSign = windVal >= 0 ? 1 : -1;
      var flowSpd = (3.4 + wMag * 2.1);
      var spanX = 24.0;
      var o = 0;

      for (var r = 0; r < RIBBON_DEFS.length; r++) {
        var rd = RIBBON_DEFS[r];
        var travel = ((time * flowSpd * rd.spd + rd.phase * 3.7) % spanX);
        var headX = wSign > 0 ? (-spanX * 0.5 + travel) : (spanX * 0.5 - travel);
        for (var s = 0; s < RIBBON_SEGS; s++) {
          var u0 = s / RIBBON_SEGS, u1 = (s + 1) / RIBBON_SEGS;
          var x0 = headX - wSign * rd.len * u0;
          var x1 = headX - wSign * rd.len * u1;
          var y0 = rd.y + sin(u0 * TAU * 1.15 - time * 5.0 + rd.phase) * rd.amp;
          var y1 = rd.y + sin(u1 * TAU * 1.15 - time * 5.0 + rd.phase) * rd.amp;
          var z0 = rd.z + cos(u0 * PI * 2.0 + rd.phase) * 0.16;
          var z1 = rd.z + cos(u1 * PI * 2.0 + rd.phase) * 0.16;
          var hw0 = 0.09 * sin(u0 * PI);
          var hw1 = 0.09 * sin(u1 * PI);

          ribbonPos[o] = x0; ribbonPos[o+1] = y0 + hw0; ribbonPos[o+2] = z0; o += 3;
          ribbonPos[o] = x0; ribbonPos[o+1] = y0 - hw0; ribbonPos[o+2] = z0; o += 3;
          ribbonPos[o] = x1; ribbonPos[o+1] = y1 + hw1; ribbonPos[o+2] = z1; o += 3;

          ribbonPos[o] = x1; ribbonPos[o+1] = y1 + hw1; ribbonPos[o+2] = z1; o += 3;
          ribbonPos[o] = x0; ribbonPos[o+1] = y0 - hw0; ribbonPos[o+2] = z0; o += 3;
          ribbonPos[o] = x1; ribbonPos[o+1] = y1 - hw1; ribbonPos[o+2] = z1; o += 3;
        }
      }
      Kit.webgl.uploadRange(ribbonGeo.attributes.position, ribbonPos.length);
    }

    /* ============================================================ Grounded Blob Shadows */
    var shadows = Kit.webgl.blobShadowPool(scene, 24, { opacity: 0.44, yOffset: 0.018 });

    /* ============================================================ Expressive 3D Cartoon Striker (5 Draw Calls!) */
    var kickerGroup = new T.Group();
    var kickerHip = new T.Group();
    kickerHip.position.y = 0.72;
    kickerGroup.add(kickerHip);
    scene.add(kickerGroup);

    var strikerTorsoGeos = (function buildStrikerTorsoGeos() {
      var presets = {
        '1p': { jersey: 0x10b981, accent: 0xfef08a, band: 0xffd32a },
        'p1': { jersey: 0x38bdf8, accent: 0xffffff, band: 0xffd32a },
        'p2': { jersey: 0xfb7185, accent: 0xffffff, band: 0x00f5d4 }
      };
      var out = {};
      var torsoCyl = new T.CylinderGeometry(0.24, 0.19, 0.54, 10);
      var shortsCyl = new T.CylinderGeometry(0.20, 0.21, 0.23, 10);
      var neckCyl = new T.CylinderGeometry(0.085, 0.095, 0.12, 8);
      var chevBar = new T.BoxGeometry(0.24, 0.07, 0.06);
      var backBar = new T.BoxGeometry(0.24, 0.10, 0.06);
      var headSph = new T.SphereGeometry(0.26, 14, 12);
      var earSph = new T.SphereGeometry(0.065, 8, 6);
      var bandCyl = new T.CylinderGeometry(0.268, 0.268, 0.085, 14);
      var bandTail = new T.BoxGeometry(0.075, 0.24, 0.035);
      var hairCap = new T.SphereGeometry(0.255, 12, 8, 0, TAU, 0, PI * 0.56);
      var hairTuft = new T.ConeGeometry(0.095, 0.22, 6);
      var eyeW = new T.SphereGeometry(0.065, 8, 6);
      var pupil = new T.SphereGeometry(0.036, 8, 6);
      var brow = new T.BoxGeometry(0.09, 0.028, 0.035);
      var smile = new T.BoxGeometry(0.11, 0.036, 0.035);

      var keys = ['1p', 'p1', 'p2'];
      for (var k = 0; k < keys.length; k++) {
        var key = keys[k], pr = presets[key];
        // Model built facing -Z (toward goal), +X is striker's right side
        var parts = [
          { g: torsoCyl, m: xf(0, 0.21, 0), c: pr.jersey },
          { g: shortsCyl, m: xf(0, -0.11, 0), c: 0x0f172a },
          { g: neckCyl, m: xf(0, 0.49, -0.01), c: 0xffc89b },
          // Crisp V-chevron on front chest (-Z) + sporty horizontal badge on back (+Z visible from behind camera!)
          { g: chevBar, m: xf(-0.08, 0.26, -0.21, 0, 0, -0.45), c: pr.accent },
          { g: chevBar, m: xf( 0.08, 0.26, -0.21, 0, 0,  0.45), c: pr.accent },
          { g: backBar, m: xf(0, 0.30, 0.20), c: pr.accent },
          { g: backBar, m: xf(0, 0.16, 0.19, 0, 0, 0, 0.65, 1.3, 1), c: 0xffffff },
          // Expressive cartoon head + ears
          { g: headSph, m: xf(0, 0.72, -0.02), c: 0xffc89b },
          { g: earSph, m: xf(-0.25, 0.71, -0.02), c: 0xf4b082 },
          { g: earSph, m: xf( 0.25, 0.71, -0.02), c: 0xf4b082 },
          // Sporty headband + dynamic trailing tails on back (+Z)
          { g: bandCyl, m: xf(0, 0.81, -0.02), c: pr.band },
          { g: bandTail, m: xf(-0.06, 0.74, 0.26, 0.42, 0, -0.22), c: pr.band },
          { g: bandTail, m: xf( 0.06, 0.75, 0.26, 0.55, 0,  0.28), c: pr.band },
          // Spiky athletic hair crown
          { g: hairCap, m: xf(0, 0.77, 0.0), c: 0x1e272e },
          { g: hairTuft, m: xf( 0.00, 1.03, -0.07, -0.35, 0,  0.05), c: 0x1e272e },
          { g: hairTuft, m: xf(-0.11, 1.00,  0.02,  0.20, 0,  0.42), c: 0x1e272e },
          { g: hairTuft, m: xf( 0.11, 1.00,  0.02,  0.22, 0, -0.42), c: 0x1e272e },
          // Face on front (-Z side, visible during attract orbit & celebrate!)
          { g: eyeW, m: xf(-0.09, 0.73, -0.24), c: 0xffffff },
          { g: eyeW, m: xf( 0.09, 0.73, -0.24), c: 0xffffff },
          { g: pupil, m: xf(-0.09, 0.73, -0.285), c: 0x141b3d },
          { g: pupil, m: xf( 0.09, 0.73, -0.285), c: 0x141b3d },
          { g: brow, m: xf(-0.09, 0.80, -0.26, 0, 0, 0.14), c: 0x1e272e },
          { g: brow, m: xf( 0.09, 0.80, -0.26, 0, 0, -0.14), c: 0x1e272e },
          { g: smile, m: xf(0, 0.62, -0.26), c: 0x1e272e }
        ];
        out[key] = mergeGeos(parts, true);
      }
      torsoCyl.dispose(); shortsCyl.dispose(); neckCyl.dispose(); chevBar.dispose(); backBar.dispose();
      headSph.dispose(); earSph.dispose(); bandCyl.dispose(); bandTail.dispose();
      hairCap.dispose(); hairTuft.dispose(); eyeW.dispose(); pupil.dispose(); brow.dispose(); smile.dispose();
      return out;
    })();

    var kickerParts = (function buildKicker() {
      var torsoMesh = new T.Mesh(strikerTorsoGeos['1p'], matVC);
      kickerHip.add(torsoMesh);

      function buildStrikerLegGeo(bootCol, stripeCol) {
        var thigh = new T.CylinderGeometry(0.082, 0.072, 0.24, 8);
        var sock = new T.CylinderGeometry(0.074, 0.064, 0.28, 8);
        var boot = new T.BoxGeometry(0.15, 0.12, 0.27);
        var stripe = new T.BoxGeometry(0.16, 0.04, 0.14);
        var g = mergeGeos([
          { g: thigh, m: xf(0, -0.12, 0), c: 0xffc89b },
          { g: sock, m: xf(0, -0.36, 0), c: 0xffffff },
          { g: boot, m: xf(0, -0.52, -0.05), c: bootCol },
          { g: stripe, m: xf(0, -0.50, -0.05), c: stripeCol }
        ], true);
        thigh.dispose(); sock.dispose(); boot.dispose(); stripe.dispose();
        return g;
      }
      var plantLegGeo = buildStrikerLegGeo(0x1e293b, 0x38bdf8);
      var kickLegGeo = buildStrikerLegGeo(0xff4757, 0xffd32a);

      var plantLeg = new T.Mesh(plantLegGeo, matVC);
      plantLeg.position.set(-0.11, -0.16, 0);
      var kickLeg = new T.Mesh(kickLegGeo, matVC);
      kickLeg.position.set(0.11, -0.16, 0);
      kickerHip.add(plantLeg, kickLeg);

      var armGeo = (function () {
        var upper = new T.CylinderGeometry(0.068, 0.058, 0.22, 8);
        var lower = new T.CylinderGeometry(0.055, 0.048, 0.22, 8);
        var band = new T.CylinderGeometry(0.062, 0.062, 0.06, 8);
        var hand = new T.SphereGeometry(0.068, 8, 6);
        var g = mergeGeos([
          { g: upper, m: xf(0, -0.10, 0), c: 0xf8fafc },
          { g: lower, m: xf(0, -0.29, 0), c: 0xffc89b },
          { g: band,  m: xf(0, -0.36, 0), c: 0xffd32a },
          { g: hand,  m: xf(0, -0.43, 0), c: 0xffc89b }
        ], true);
        upper.dispose(); lower.dispose(); band.dispose(); hand.dispose();
        return g;
      })();
      var armL = new T.Group();
      armL.position.set(-0.27, 0.42, 0);
      armL.add(new T.Mesh(armGeo, matVC));
      var armR = new T.Group();
      armR.position.set(0.27, 0.42, 0);
      armR.add(new T.Mesh(armGeo, matVC));
      kickerHip.add(armL, armR);

      return { torso: torsoMesh, plantLeg: plantLeg, kickLeg: kickLeg, armL: armL, armR: armR };
    })();
    var lastStrikerKit = '1p';

    /* ============================================================ Chunky Expressive Cartoon Goalkeeper (7 Draw Calls!) */
    var keeperGroup = new T.Group();
    var keeperHip = new T.Group();
    keeperHip.position.y = 0.86;
    keeperGroup.add(keeperHip);
    scene.add(keeperGroup);

    var matDark = makeLitMat({ color: 0x141b3d });
    var keeperTorsoGeos = (function buildKeeperTorsoGeos() {
      var kits = {
        gold: { jersey: 0xff9f1a, chev: 0xffd32a },
        neon: { jersey: 0xf72585, chev: 0x00f5d4 },
        p1:   { jersey: 0x38bdf8, chev: 0xffffff },
        p2:   { jersey: 0xff5e57, chev: 0xffd32a }
      };
      var torsoCyl = new T.CylinderGeometry(0.32, 0.26, 0.68, 12);
      var shortsCyl = new T.CylinderGeometry(0.27, 0.28, 0.28, 12);
      var collarTor = new T.TorusGeometry(0.18, 0.045, 6, 12);
      var chevL = new T.BoxGeometry(0.28, 0.11, 0.08);
      var chevR = new T.BoxGeometry(0.28, 0.11, 0.08);
      var waist = new T.CylinderGeometry(0.275, 0.275, 0.08, 12);

      var out = {};
      var keys = ['gold', 'neon', 'p1', 'p2'];
      for (var k = 0; k < keys.length; k++) {
        var key = keys[k], kit = kits[key];
        var parts = [
          { g: torsoCyl,  m: xf(0, 0.24, 0), c: kit.jersey },
          { g: shortsCyl, m: xf(0, -0.15, 0), c: 0x1e293b },
          { g: waist,     m: xf(0, -0.02, 0), c: 0xffffff },
          { g: collarTor, m: xf(0, 0.56, 0, PI * 0.5, 0, 0), c: kit.chev },
          // Bold chunky V-chevron across the chest matching thumb.svg!
          { g: chevL, m: xf(-0.10, 0.30, 0.27, 0, 0, -0.52), c: kit.chev },
          { g: chevR, m: xf( 0.10, 0.30, 0.27, 0, 0,  0.52), c: kit.chev },
          { g: chevL, m: xf(-0.10, 0.15, 0.26, 0, 0, -0.52, 0.85, 0.8, 1), c: 0xffffff },
          { g: chevR, m: xf( 0.10, 0.15, 0.26, 0, 0,  0.52, 0.85, 0.8, 1), c: 0xffffff }
        ];
        out[key] = mergeGeos(parts, true);
      }
      torsoCyl.dispose(); shortsCyl.dispose(); collarTor.dispose(); chevL.dispose(); chevR.dispose(); waist.dispose();
      return out;
    })();
    var lastKeeperKit = 'gold';

    var keeperParts = (function buildKeeper() {
      var torsoMesh = new T.Mesh(keeperTorsoGeos.gold, matVC);
      keeperHip.add(torsoMesh);

      // Chunkier, bigger expressive cartoon head matching thumb.svg (1 draw call!)
      var headGroup = new T.Group();
      headGroup.position.set(0, 0.80, 0.03);
      keeperHip.add(headGroup);

      var headParts = [
        { g: new T.SphereGeometry(0.36, 14, 12), m: null, c: 0xffc89b },
        { g: new T.SphereGeometry(0.085, 8, 6), m: xf(-0.34, -0.01, 0), c: 0xf4b082 },
        { g: new T.SphereGeometry(0.085, 8, 6), m: xf( 0.34, -0.01, 0), c: 0xf4b082 },
        // Red sporty headband + dark sweeping hair tuft
        { g: new T.CylinderGeometry(0.368, 0.368, 0.115, 14), m: xf(0, 0.12, 0), c: 0xff4757 },
        { g: new T.SphereGeometry(0.34, 12, 8, 0, TAU, 0, PI * 0.54), m: xf(0, 0.08, -0.02), c: 0x2f3542 },
        { g: new T.ConeGeometry(0.14, 0.27, 6), m: xf(0.06, 0.42, 0.10, 0.38, 0, -0.26), c: 0x2f3542 },
        { g: new T.ConeGeometry(0.11, 0.22, 6), m: xf(-0.09, 0.40, 0.04, 0.22, 0, 0.32), c: 0x2f3542 },
        // Expressive eyebrows + surprised cartoon mouth + wide bright eye whites
        { g: new T.BoxGeometry(0.13, 0.042, 0.045), m: xf(-0.125, 0.12, 0.34, 0, 0, -0.15), c: 0x141b3d },
        { g: new T.BoxGeometry(0.13, 0.042, 0.045), m: xf( 0.125, 0.12, 0.34, 0, 0,  0.15), c: 0x141b3d },
        { g: new T.SphereGeometry(0.072, 10, 8), m: xf(0, -0.13, 0.33, 0, 0, 0, 1.25, 0.85, 0.55), c: 0x141b3d },
        { g: new T.SphereGeometry(0.096, 10, 8), m: xf(-0.12, 0.015, 0.305), c: 0xffffff },
        { g: new T.SphereGeometry(0.096, 10, 8), m: xf( 0.12, 0.015, 0.305), c: 0xffffff }
      ];
      headGroup.add(new T.Mesh(mergeGeos(headParts, true), matVC));
      for (var hi = 0; hi < headParts.length; hi++) headParts[hi].g.dispose();

      // Merged ball-tracking pupils (1 draw call!)
      var pupilSph = new T.SphereGeometry(0.052, 8, 6);
      var pupilsGeo = mergeGeos([
        { g: pupilSph, m: xf(-0.12, 0.015, 0.38) },
        { g: pupilSph, m: xf( 0.12, 0.015, 0.38) }
      ], false);
      pupilSph.dispose();
      var pupilsMesh = new T.Mesh(pupilsGeo, matDark);
      headGroup.add(pupilsMesh);

      // Articulated Arms with Oversized Bright Cyan (#00f5d4) Padded Gloves & Yellow Cuffs (#ffd32a)
      var armGloveGeo = (function () {
        var sleeve = new T.CylinderGeometry(0.092, 0.082, 0.44, 8);
        var cuff = new T.CylinderGeometry(0.118, 0.110, 0.13, 8);
        var palm = new T.BoxGeometry(0.31, 0.34, 0.17);
        var padHighlight = new T.BoxGeometry(0.22, 0.22, 0.19);
        var thumb = new T.BoxGeometry(0.13, 0.17, 0.14);
        var g = mergeGeos([
          { g: sleeve,       m: xf(0, -0.19, 0), c: 0xffb703 },
          { g: cuff,         m: xf(0, -0.39, 0), c: 0xffd32a },
          { g: palm,         m: xf(0, -0.57, 0.02), c: 0x00f5d4 },
          { g: padHighlight, m: xf(0, -0.57, 0.03), c: 0xa8ffef },
          { g: thumb,        m: xf(0.16, -0.51, 0.04, 0, 0, -0.42), c: 0x00f5d4 }
        ], true);
        sleeve.dispose(); cuff.dispose(); palm.dispose(); padHighlight.dispose(); thumb.dispose();
        return g;
      })();

      function makeArm(side) {
        var pivot = new T.Group();
        pivot.position.set(side * 0.37, 0.48, 0);
        var m = new T.Mesh(armGloveGeo, matVC);
        if (side < 0) m.scale.x = -1;
        pivot.add(m);
        keeperHip.add(pivot);
        return pivot;
      }
      var armL = makeArm(-1), armR = makeArm(1);

      var legGeo = (function () {
        var shin = new T.CylinderGeometry(0.095, 0.080, 0.56, 8);
        var boot = new T.BoxGeometry(0.19, 0.14, 0.30);
        var g = mergeGeos([
          { g: shin, m: xf(0, -0.28, 0), c: 0xffffff },
          { g: boot, m: xf(0, -0.58, 0.05), c: 0xff4757 }
        ], true);
        shin.dispose(); boot.dispose();
        return g;
      })();
      var legL = new T.Mesh(legGeo, matVC); legL.position.set(-0.14, -0.22, 0);
      var legR = new T.Mesh(legGeo, matVC); legR.position.set(0.14, -0.22, 0);
      keeperHip.add(legL, legR);

      return { torso: torsoMesh, head: headGroup, pupils: pupilsMesh, armL: armL, armR: armR, legL: legL, legR: legR };
    })();

    /* ============================================================ Behavior-Readable Defender Wall (InstancedMesh Pools!) */
    var MAX_WALL = 5;
    var wallHitFlash = new Float32Array(MAX_WALL);

    function buildWallBodyGeo(behavior) {
      var jc = behavior === 'jump' ? 0xec4899 : behavior === 'slide' ? 0x8b5cf6 : 0x3b82f6;
      var parts = [
        // Shorts + mascot torso + chest accent
        { g: new T.BoxGeometry(0.52, 0.24, 0.34), m: xf(0, 0.64, 0), c: 0x0f172a },
        { g: new T.BoxGeometry(0.58, 0.56, 0.38), m: xf(0, 1.02, 0), c: jc },
        // Tucked guard arms
        { g: new T.BoxGeometry(0.14, 0.44, 0.17), m: xf(-0.35, 1.0, 0.06, -0.25, 0, 0.14), c: jc },
        { g: new T.BoxGeometry(0.14, 0.44, 0.17), m: xf( 0.35, 1.0, 0.06, -0.25, 0, -0.14), c: jc },
        // Cute robot helmet + visor + glowing cyan eyes + antenna bobble
        { g: new T.BoxGeometry(0.48, 0.44, 0.44), m: xf(0, 1.53, 0), c: 0xf8fafc },
        { g: new T.BoxGeometry(0.50, 0.16, 0.11), m: xf(0, 1.74, 0.04), c: jc },
        { g: new T.BoxGeometry(0.40, 0.18, 0.09), m: xf(0, 1.53, 0.20), c: 0x0f172a },
        { g: new T.BoxGeometry(0.09, 0.08, 0.10), m: xf(-0.095, 1.53, 0.21), c: 0x00f5d4 },
        { g: new T.BoxGeometry(0.09, 0.08, 0.10), m: xf( 0.095, 1.53, 0.21), c: 0x00f5d4 },
        { g: new T.CylinderGeometry(0.028, 0.028, 0.20, 6), m: xf(0, 1.84, 0), c: 0x94a3b8 },
        { g: new T.SphereGeometry(0.075, 8, 6), m: xf(0, 1.96, 0), c: behavior === 'slide' ? 0x00f5d4 : 0xffd32a }
      ];

      if (behavior === 'jump') {
        // Coiled golden spring boots + upward gold bounce chevron on chest!
        var coilTor = new T.TorusGeometry(0.105, 0.032, 6, 12);
        var padCyl = new T.CylinderGeometry(0.13, 0.14, 0.07, 10);
        for (var ls = -1; ls <= 1; ls += 2) {
          var lx = ls * 0.15;
          parts.push({ g: padCyl, m: xf(lx, 0.035, 0.02), c: 0xf59e0b });
          parts.push({ g: coilTor, m: xf(lx, 0.13, 0.01, PI * 0.5, 0, 0.10), c: 0xffd32a });
          parts.push({ g: coilTor, m: xf(lx, 0.25, 0.01, PI * 0.5, 0, -0.10), c: 0xfbbf24 });
          parts.push({ g: coilTor, m: xf(lx, 0.37, 0.01, PI * 0.5, 0, 0.10), c: 0xffd32a });
          parts.push({ g: padCyl, m: xf(lx, 0.48, 0.01), c: 0xf8fafc });
        }
        // Upward golden jump chevron on chest
        parts.push({ g: new T.BoxGeometry(0.24, 0.08, 0.08), m: xf(-0.08, 1.04, 0.19, 0, 0, 0.55), c: 0xffd32a });
        parts.push({ g: new T.BoxGeometry(0.24, 0.08, 0.08), m: xf( 0.08, 1.04, 0.19, 0, 0, -0.55), c: 0xffd32a });
      } else if (behavior === 'slide') {
        // Glowing cyan hover/skate pads under boots + side-slide cyan chest stripe!
        var legCyl = new T.CylinderGeometry(0.075, 0.075, 0.38, 8);
        var skateDeck = new T.BoxGeometry(0.24, 0.09, 0.44);
        var hoverGlow = new T.TorusGeometry(0.14, 0.036, 6, 12);
        for (var ss = -1; ss <= 1; ss += 2) {
          var sx = ss * 0.16;
          parts.push({ g: legCyl, m: xf(sx, 0.36, 0), c: 0xe2e8f0 });
          parts.push({ g: skateDeck, m: xf(sx, 0.13, 0.03), c: 0x0f172a });
          parts.push({ g: hoverGlow, m: xf(sx, 0.05, 0.03, PI * 0.5, 0, 0, 1.05, 1.45, 1), c: 0x00f5d4 });
        }
        // Glowing cyan horizontal slide visor bar & chest arrow
        parts.push({ g: new T.BoxGeometry(0.56, 0.11, 0.40), m: xf(0, 1.02, 0.01), c: 0x00f5d4 });
        parts.push({ g: new T.BoxGeometry(0.16, 0.16, 0.42), m: xf(0, 1.02, 0.01, 0, 0, PI * 0.25), c: 0xffffff });
      } else {
        // Classic sturdy boots + white stripe
        parts.push({ g: new T.BoxGeometry(0.18, 0.14, 0.28), m: xf(-0.14, 0.07, 0.04), c: 0x1e293b });
        parts.push({ g: new T.BoxGeometry(0.18, 0.14, 0.28), m: xf( 0.14, 0.07, 0.04), c: 0x1e293b });
        parts.push({ g: new T.CylinderGeometry(0.075, 0.075, 0.44, 8), m: xf(-0.14, 0.34, 0), c: 0xe2e8f0 });
        parts.push({ g: new T.CylinderGeometry(0.075, 0.075, 0.44, 8), m: xf( 0.14, 0.34, 0), c: 0xe2e8f0 });
        parts.push({ g: new T.BoxGeometry(0.60, 0.12, 0.39), m: xf(0, 1.02, 0), c: 0xffffff });
      }

      var geo = mergeGeos(parts, true);
      for (var i = 0; i < parts.length; i++) parts[i].g.dispose();
      return geo;
    }

    function makeWallInst(geo, mat) {
      var m = new T.InstancedMesh(geo, mat, MAX_WALL);
      if (m.instanceMatrix.setUsage && T.DynamicDrawUsage !== undefined) {
        m.instanceMatrix.setUsage(T.DynamicDrawUsage);
      }
      m.frustumCulled = false;
      m.count = 0;
      m.visible = false;
      scene.add(m);
      return m;
    }

    var wallStillInst = makeWallInst(buildWallBodyGeo('still'), matVC);
    var wallJumpInst  = makeWallInst(buildWallBodyGeo('jump'), matVC);
    var wallSlideInst = makeWallInst(buildWallBodyGeo('slide'), matVC);

    // Crisp Energy Riot-Shield InstancedMesh (1 draw call for all shielded defenders!)
    var shieldGeo = (function () {
      var p = [
        // Outer glowing cyan energy frame
        { g: new T.BoxGeometry(0.84, 1.06, 0.08), m: xf(0, 0.98, 0.29), c: 0x00f5d4 },
        // Inner translucent pale-cyan energy pane
        { g: new T.BoxGeometry(0.64, 0.84, 0.10), m: xf(0, 0.98, 0.30), c: 0xe0f7ff },
        // Top & bottom neon emitter bars
        { g: new T.BoxGeometry(0.86, 0.09, 0.13), m: xf(0, 1.48, 0.30), c: 0x38bdf8 },
        { g: new T.BoxGeometry(0.86, 0.09, 0.13), m: xf(0, 0.48, 0.30), c: 0x38bdf8 },
        // Central gold shield diamond emblem
        { g: new T.BoxGeometry(0.30, 0.30, 0.13), m: xf(0, 0.98, 0.31, 0, 0, PI * 0.25), c: 0xffd32a }
      ];
      var g = mergeGeos(p, true);
      for (var i = 0; i < p.length; i++) p[i].g.dispose();
      return g;
    })();
    var matShield = makeBasicMat({ vertexColors: true, transparent: true, opacity: 0.86 });
    var wallShieldInst = makeWallInst(shieldGeo, matShield);

    // Dizzy Star Ring InstancedMesh (1 draw call for all stunned defenders!)
    var dizzyRingGeo = (function () {
      var st = new T.OctahedronGeometry(0.095, 0);
      st.scale(1, 0.55, 1);
      var p = [];
      for (var s = 0; s < 3; s++) {
        var a = (s / 3) * TAU;
        p.push({ g: st, m: xf(cos(a) * 0.30, 0, sin(a) * 0.30, 0, a, 0), c: s === 1 ? 0x00f5d4 : 0xffd32a });
      }
      var g = mergeGeos(p, true);
      st.dispose();
      return g;
    })();
    var matDizzy = makeBasicMat({ vertexColors: true });
    var wallDizzyInst = makeWallInst(dizzyRingGeo, matDizzy);

    /* ============================================================ Floating Target Rings (2 InstancedMeshes max!) */
    var MAX_TARGETS = 6;
    var matTgtVC = makeBasicMat({ vertexColors: true });
    var tgtGeos = (function () {
      var oRing = new T.TorusGeometry(1, 0.13, 8, 26);
      var iRing = new T.TorusGeometry(0.54, 0.085, 8, 22);
      var core = new T.OctahedronGeometry(0.23, 0);
      var gold = mergeGeos([
        { g: oRing, m: null, c: 0xffd32a },
        { g: iRing, m: null, c: 0xff4757 },
        { g: core, m: null, c: 0xffffff }
      ], true);
      var cyan = mergeGeos([
        { g: oRing, m: null, c: 0x00f5d4 },
        { g: iRing, m: null, c: 0xff4757 }
      ], true);
      oRing.dispose(); iRing.dispose(); core.dispose();
      return { gold: gold, cyan: cyan };
    })();

    function makeTgtInst(geo) {
      var m = new T.InstancedMesh(geo, matTgtVC, MAX_TARGETS);
      if (m.instanceMatrix.setUsage && T.DynamicDrawUsage !== undefined) {
        m.instanceMatrix.setUsage(T.DynamicDrawUsage);
      }
      m.frustumCulled = false;
      m.count = 0;
      m.visible = false;
      scene.add(m);
      return m;
    }
    var targetGoldInst = makeTgtInst(tgtGeos.gold);
    var targetCyanInst = makeTgtInst(tgtGeos.cyan);

    /* ============================================================ Spinning 3D Corridor Coins (1 Draw Call!) */
    var MAX_COINS = 4;
    var coinGeo = (function () {
      var body = new T.CylinderGeometry(1.0, 1.0, 0.24, 16);
      var rim = new T.TorusGeometry(0.96, 0.13, 8, 16);
      var star = new T.OctahedronGeometry(0.52, 0);
      var g = mergeGeos([
        { g: body, m: xf(0, 0, 0, PI * 0.5, 0, 0), c: 0xffd32a },
        { g: rim,  m: xf(0, 0, 0), c: 0xf59e0b },
        { g: star, m: xf(0, 0, 0.14, 0, 0, PI * 0.25, 0.9, 0.9, 0.24), c: 0xfff9c4 },
        { g: star, m: xf(0, 0, -0.14, 0, 0, PI * 0.25, 0.9, 0.9, 0.24), c: 0xfff9c4 }
      ], true);
      body.dispose(); rim.dispose(); star.dispose();
      return g;
    })();
    var coinInstMesh = new T.InstancedMesh(coinGeo, matGoldGleam, MAX_COINS);
    if (coinInstMesh.instanceMatrix.setUsage && T.DynamicDrawUsage !== undefined) {
      coinInstMesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    }
    coinInstMesh.frustumCulled = false;
    coinInstMesh.count = 0;
    coinInstMesh.visible = false;
    scene.add(coinInstMesh);

    /* ============================================================ 6 Procedural 3D Soccer Ball Skins */
    function buildBallSkinGeo(skinId) {
      var detail = lowTier ? 3 : 4;
      var base = new T.IcosahedronGeometry(BALL_R, detail);
      var g = base.index ? base.toNonIndexed() : base;
      var pos = g.attributes.position.array;
      var nor = g.attributes.normal.array;
      var vCount = g.attributes.position.count;
      var col = new Float32Array(vCount * 3);

      for (var t = 0; t < vCount; t += 3) {
        var i0 = t * 3, i1 = (t + 1) * 3, i2 = (t + 2) * 3;
        var cx = (pos[i0] + pos[i1] + pos[i2]) / 3;
        var cy = (pos[i0 + 1] + pos[i1 + 1] + pos[i2 + 1]) / 3;
        var cz = (pos[i0 + 2] + pos[i1 + 2] + pos[i2 + 2]) / 3;
        var invL = 1 / (sqrt(cx * cx + cy * cy + cz * cz) || 1);
        var nx = cx * invL, ny = cy * invL, nz = cz * invL;

        var best = -2, second = -2, bestIdx = 0;
        for (var p = 0; p < PANEL_DIRS.length; p++) {
          var pd = PANEL_DIRS[p];
          var d = nx * pd[0] + ny * pd[1] + nz * pd[2];
          if (d > best) { second = best; best = d; bestIdx = p; }
          else if (d > second) { second = d; }
        }
        var isPent = bestIdx < 12;
        var seam = (best - second) < 0.024;
        var hex = 0xffffff;

        if (skinId === 'classic') {
          hex = seam ? 0x94a3b8 : (isPent ? 0x1e272e : 0xffffff);
        } else if (skinId === 'gold') {
          hex = seam ? 0xb45309 : (isPent ? 0xff9f1a : ((bestIdx & 1) ? 0xffd32a : 0xffeaa7));
        } else if (skinId === 'neon') {
          hex = seam ? ((bestIdx & 1) ? 0x00f5d4 : 0x9d4edd) : (isPent ? 0x00bbf9 : 0x15162c);
        } else if (skinId === 'melon') {
          var ang = atan2(nz, nx);
          var rind = sin(ang * 6) > 0.15;
          hex = (best > 0.968 && isPent) ? 0xff4757 : (seam ? 0x0b6b3a : (rind ? 0x2ed573 : 0x10ac84));
        } else if (skinId === 'dragon') {
          hex = seam ? 0xfffa65 : (isPent ? 0xff9f1a : ((bestIdx % 3 === 0) ? 0xdc2626 : 0xff4d4d));
        } else if (skinId === 'galaxy') {
          hex = seam ? 0x48dbfb : (isPent ? 0xff9ff3 : ((bestIdx & 1) ? 0x5f27cd : 0x341f97));
        }

        var rgb = linRGB(hex);
        var pdBest = PANEL_DIRS[bestIdx];
        for (var v = 0; v < 3; v++) {
          var vi = (t + v) * 3;
          var vx = pos[vi], vy = pos[vi + 1], vz = pos[vi + 2];
          var vl = 1 / (sqrt(vx * vx + vy * vy + vz * vz) || 1);
          var snx = vx * vl * 0.78 + pdBest[0] * 0.22;
          var sny = vy * vl * 0.78 + pdBest[1] * 0.22;
          var snz = vz * vl * 0.78 + pdBest[2] * 0.22;
          var nl = 1 / (sqrt(snx * snx + sny * sny + snz * snz) || 1);
          nor[vi] = snx * nl; nor[vi + 1] = sny * nl; nor[vi + 2] = snz * nl;
          col[vi] = rgb[0]; col[vi + 1] = rgb[1]; col[vi + 2] = rgb[2];
        }
      }
      g.setAttribute('color', new T.BufferAttribute(col, 3));
      g.computeBoundingSphere();
      return trackGeo(g);
    }

    var ballGeos = {
      classic: buildBallSkinGeo('classic'),
      gold:    buildBallSkinGeo('gold'),
      neon:    buildBallSkinGeo('neon'),
      melon:   buildBallSkinGeo('melon'),
      dragon:  buildBallSkinGeo('dragon'),
      galaxy:  buildBallSkinGeo('galaxy')
    };

    var currentSkinId = 'classic';
    var ballGroup = new T.Group();
    var ballSquashGroup = new T.Group();
    var matBall = makeLitMat({ vertexColors: true, emissive: 0x000000, emissiveIntensity: 0 });
    var ballMesh = new T.Mesh(ballGeos.classic, matBall);
    ballSquashGroup.add(ballMesh);

    var auraGeo = trackGeo(new T.IcosahedronGeometry(BALL_R * 1.42, 2));
    var matAura = makeBasicMat({
      color: 0xff6b00, transparent: true, opacity: 0.42,
      blending: T.AdditiveBlending, depthWrite: false
    });
    var auraMesh = new T.Mesh(auraGeo, matAura);
    auraMesh.visible = false;
    ballSquashGroup.add(auraMesh);
    ballGroup.add(ballSquashGroup);
    scene.add(ballGroup);

    var spotRingGeo = trackGeo(new T.RingGeometry(0.32, 0.46, 24));
    spotRingGeo.rotateX(-PI * 0.5);
    var matSpotRing = makeBasicMat({ color: 0x38bdf8, transparent: true, opacity: 0.7, depthWrite: false });
    var spotRingMesh = new T.Mesh(spotRingGeo, matSpotRing);
    spotRingMesh.position.y = 0.02;
    scene.add(spotRingMesh);

    // Flight Ribbon/Bead Trail (InstancedMesh of 24 tapered spheres — 1 draw call!)
    var TRAIL_CAP = 24;
    var trailPts = [];
    for (var trp = 0; trp < TRAIL_CAP; trp++) trailPts.push({ x: 0, y: -10, z: 0, s: 0 });
    var trailCount = 0, trailSampleAcc = 0;
    var trailGeo = trackGeo(new T.IcosahedronGeometry(BALL_R * 0.88, 1));
    var matTrail = makeBasicMat({
      color: 0x38bdf8, transparent: true, opacity: 0.52,
      blending: T.AdditiveBlending, depthWrite: false
    });
    var trailMesh = new T.InstancedMesh(trailGeo, matTrail, TRAIL_CAP);
    if (trailMesh.instanceMatrix.setUsage && T.DynamicDrawUsage !== undefined) {
      trailMesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    }
    trailMesh.frustumCulled = false;
    trailMesh.count = 0;
    trailMesh.visible = false;
    scene.add(trailMesh);

    /* ============================================================ Live 3D Curve Trajectory Preview */
    var ARC_CAP = 32;
    var arcGeo = trackGeo(new T.SphereGeometry(0.115, 8, 6));
    var matArc = makeBasicMat({ color: 0x38bdf8, transparent: true, opacity: 0.92, depthWrite: false });
    var arcMesh = new T.InstancedMesh(arcGeo, matArc, ARC_CAP);
    if (arcMesh.instanceMatrix.setUsage && T.DynamicDrawUsage !== undefined) {
      arcMesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    }
    arcMesh.frustumCulled = false;
    arcMesh.count = 0;
    arcMesh.visible = false;
    scene.add(arcMesh);

    var reticleGroup = new T.Group();
    reticleGroup.visible = false;
    var retRingGeo = (function () {
      var r1 = new T.RingGeometry(0.24, 0.34, 24);
      var r2 = new T.RingGeometry(0.05, 0.11, 16);
      var g = mergeGeos([{ g: r1, m: null }, { g: r2, m: null }], false);
      r1.dispose(); r2.dispose();
      return g;
    })();
    var matReticle = makeBasicMat({ color: 0x38bdf8, transparent: true, opacity: 0.92, side: T.DoubleSide, depthWrite: false });
    reticleGroup.add(new T.Mesh(retRingGeo, matReticle));
    scene.add(reticleGroup);

    /* ============================================================ Pooled 3D VFX (Zero GC!) */
    var PART_CAP = 160;
    var particles = [];
    for (var pi = 0; pi < PART_CAP; pi++) {
      particles.push({
        x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0,
        rx: 0, ry: 0, rz: 0, vrx: 0, vry: 0,
        sx: 1, sy: 1, sz: 1, g: 12, drag: 0.98,
        life: 0, maxLife: 1, col: 0xffffff
      });
    }
    var activeParts = 0;
    var partBoxGeo = trackGeo(new T.BoxGeometry(0.16, 0.16, 0.08));
    var matPart = makeBasicMat({ color: 0xffffff });
    var partMesh = new T.InstancedMesh(partBoxGeo, matPart, PART_CAP);
    if (partMesh.instanceMatrix.setUsage && T.DynamicDrawUsage !== undefined) {
      partMesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    }
    partMesh.frustumCulled = false;
    partMesh.count = 0;
    partMesh.visible = false;
    for (var pc = 0; pc < PART_CAP; pc++) partMesh.setColorAt(pc, _c1.setHex(0xffffff));
    scene.add(partMesh);

    var STAR_CAP = 20;
    var starParts = [];
    for (var sti = 0; sti < STAR_CAP; sti++) {
      starParts.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, rot: 0, s: 1, life: 0, maxLife: 1, col: 0xffd32a });
    }
    var activeStars = 0;
    var vfxStarGeo = trackGeo(new T.OctahedronGeometry(0.18, 0));
    var matVfxStar = makeBasicMat({ color: 0xffffff });
    var starVfxMesh = new T.InstancedMesh(vfxStarGeo, matVfxStar, STAR_CAP);
    if (starVfxMesh.instanceMatrix.setUsage && T.DynamicDrawUsage !== undefined) {
      starVfxMesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    }
    starVfxMesh.frustumCulled = false;
    starVfxMesh.count = 0;
    starVfxMesh.visible = false;
    for (var stc = 0; stc < STAR_CAP; stc++) starVfxMesh.setColorAt(stc, _c1.setHex(0xffd32a));
    scene.add(starVfxMesh);

    var RING_CAP = 3;
    var shockRings = [];
    var shockGeo = trackGeo(new T.RingGeometry(0.72, 1.0, 24));
    for (var ri = 0; ri < RING_CAP; ri++) {
      var sm = makeBasicMat({ color: 0xffffff, transparent: true, opacity: 0, side: T.DoubleSide, depthWrite: false });
      var rMesh = new T.Mesh(shockGeo, sm);
      rMesh.visible = false;
      scene.add(rMesh);
      shockRings.push({ mesh: rMesh, mat: sm, life: 0, maxLife: 0.4, s0: 0.3, s1: 2.0 });
    }

    var rngSeed = 1337;
    function rnd() {
      rngSeed = (rngSeed * 1664525 + 1013904223) >>> 0;
      return rngSeed / 4294967296;
    }
    function rndBi() { return rnd() * 2 - 1; }

    function spawnParticle(x, y, z, vx, vy, vz, col, sx, sy, sz, life, grav) {
      if (activeParts >= (lowTier ? 84 : PART_CAP)) return;
      var p = particles[activeParts++];
      p.x = x; p.y = y; p.z = z;
      p.vx = vx; p.vy = vy; p.vz = vz;
      p.rx = rnd() * TAU; p.ry = rnd() * TAU; p.rz = rnd() * TAU;
      p.vrx = rndBi() * 9; p.vry = rndBi() * 9;
      p.sx = sx; p.sy = sy; p.sz = sz;
      p.life = life; p.maxLife = life;
      p.g = grav != null ? grav : 13;
      p.col = col;
    }

    function spawnStar(x, y, z, vx, vy, vz, col, sc, life) {
      if (activeStars >= (lowTier ? 10 : STAR_CAP)) return;
      var s = starParts[activeStars++];
      s.x = x; s.y = y; s.z = z;
      s.vx = vx; s.vy = vy; s.vz = vz;
      s.rot = rnd() * TAU;
      s.s = sc; s.life = life; s.maxLife = life; s.col = col;
    }

    function spawnRing(x, y, z, rx, col, s0, s1, dur) {
      var slot = shockRings[0];
      for (var i = 0; i < RING_CAP; i++) {
        if (shockRings[i].life <= 0) { slot = shockRings[i]; break; }
      }
      slot.mesh.position.set(x, y, z);
      slot.mesh.rotation.set(rx, 0, 0);
      slot.mesh.scale.setScalar(s0);
      slot.mesh.visible = true;
      slot.mat.color.setHex(col);
      slot.mat.opacity = 0.92;
      slot.s0 = s0; slot.s1 = s1;
      slot.life = dur; slot.maxLife = dur;
    }

    /* ============================================================ Transient Animation State */
    var currentTheme = '';
    var animTime = 0;
    var camPos = new T.Vector3(0, 3.05, 25.4);
    var camLook = new T.Vector3(0, 0.82, 4.5);
    var camSnap = true;
    var shakeTrauma = 0;
    var goalShudder = 0, goalShudderPart = 0;
    var localSquash = 0;
    var crowdCheerTimer = 0;
    var adWaveDirty = false;
    var localNetHit = { active: false, x: 0, y: 1.2, strength: 0, age: 0 };
    var lastSpotX = 0, lastSpotZ = 19;
    var lastBallPos = new T.Vector3(0, BALL_R, 19);
    var ballVisualQuat = new T.Quaternion();

    function addShake(amount) {
      if (Kit.motion && Kit.motion.reduced()) return;
      shakeTrauma = min(1, shakeTrauma + amount);
    }

    function restoreThemeAdColors() {
      var th = THEMES[currentTheme] || THEMES.school;
      matAdA.color.setHex(th.adA);
      matAdB.color.setHex(th.adB);
      matAdIcon.color.setHex(th.adIcon);
      adWaveDirty = false;
    }

    /* ============================================================ Public API Methods */
    function setTheme(themeId) {
      var key = THEMES[themeId] ? themeId : 'school';
      if (key === currentTheme) return;
      currentTheme = key;
      var th = THEMES[key];

      paintSky(th.sky);
      scene.fog.color.setHex(th.fog);
      scene.fog.near = th.fogNear;
      scene.fog.far = th.fogFar;

      hemiLight.color.setHex(th.hemiSky);
      hemiLight.groundColor.setHex(th.hemiGnd);
      hemiLight.intensity = th.hemiInt;
      sunLight.color.setHex(th.sunCol);
      sunLight.intensity = th.sunInt;
      sunLight.position.set(th.sunPos[0], th.sunPos[1], th.sunPos[2]);

      if (pitchMesh && pitchThemeGeos[key]) pitchMesh.geometry = pitchThemeGeos[key];
      if (standsMesh && standsThemeGeos[key]) standsMesh.geometry = standsThemeGeos[key];

      restoreThemeAdColors();
      matLines.color.setHex(th.line);
      matNet.color.setHex(th.net);
      matTree.color.setHex(th.trees ? th.treeCol : th.grassB);

      if (treesMesh) treesMesh.visible = !!th.trees;
      if (cloudsMesh) cloudsMesh.visible = !!th.clouds;
      if (starsMesh) starsMesh.visible = !!th.stars;
      if (beamConesMesh) {
        beamConesMesh.visible = !!th.beams;
        if (th.beamCol) matBeam.color.setHex(th.beamCol);
        if (th.beamOp != null) matBeam.opacity = lowTier ? th.beamOp * 0.8 : th.beamOp;
      }
      if (neonMagentaBeams) {
        neonMagentaBeams.visible = key === 'neon';
        matBeamMagenta.opacity = lowTier ? 0.09 : 0.13;
      }

      // Toggle the 5 world landmarks cleanly
      if (landmarks.school)       landmarks.school.visible = key === 'school';
      if (landmarks.parkArches)   landmarks.parkArches.visible = key === 'park';
      if (landmarks.parkBalloons) landmarks.parkBalloons.visible = key === 'park';
      if (landmarks.sunsetSun)    landmarks.sunsetSun.visible = key === 'sunset';
      if (landmarks.sunsetPalms)  landmarks.sunsetPalms.visible = key === 'sunset';
      if (landmarks.neonArches)   landmarks.neonArches.visible = key === 'neon';
      if (landmarks.finalArch)    landmarks.finalArch.visible = key === 'final';
      if (landmarks.finalCup)     landmarks.finalCup.visible = key === 'final';
    }

    function setBallSkin(skinId) {
      var id = ballGeos[skinId] ? skinId : 'classic';
      currentSkinId = id;
      ballMesh.geometry = ballGeos[id];
      var sm = SKIN_META[id];
      matBall.emissive.setHex(sm.em);
      matBall.emissiveIntensity = sm.emI;
      matTrail.color.setHex(sm.trail);
    }

    function resize() {
      var cw = canvas.clientWidth || W.innerWidth || 1280;
      var ch = canvas.clientHeight || W.innerHeight || 720;
      if (cw < 1) cw = 1;
      if (ch < 1) ch = 1;
      var ratio = Kit.webgl.pixelRatio({
        software: isSoftware,
        gfx: opts.gfx,
        light: lightMode,
        max: 1.25,
        softRatio: 0.75,
        lightScale: 0.75
      });
      renderer.setPixelRatio(ratio);
      renderer.setSize(cw, ch, false);
      camera.aspect = cw / ch;
      camera.updateProjectionMatrix();
    }

    function setLightMode(isLight) {
      lightMode = !!isLight;
      lowTier = isSoftware || lightMode;
      activeCrowdCount = lowTier ? min(maxCrowd, 64) : maxCrowd;
      Kit.webgl.shrinkCount(crowdMesh, activeCrowdCount);
      var th = THEMES[currentTheme] || THEMES.school;
      if (beamConesMesh) {
        beamConesMesh.visible = !!th.beams;
        if (th.beamOp != null) matBeam.opacity = lowTier ? th.beamOp * 0.8 : th.beamOp;
      }
      if (neonMagentaBeams) {
        neonMagentaBeams.visible = currentTheme === 'neon';
        matBeamMagenta.opacity = lowTier ? 0.09 : 0.13;
      }
      if (lowTier && windRibbonMesh) windRibbonMesh.visible = false;
      resize();
    }

    function triggerEvent(ev) {
      if (!ev || !ev.type) return;
      var reduced = !!(Kit.motion && Kit.motion.reduced());
      var t = ev.type;
      var n, i, a, sp, col;

      if (t === 'kick') {
        var kx = ev.x != null ? ev.x : lastSpotX;
        var kz = ev.z != null ? ev.z : lastSpotZ;
        var pwr = clamp(ev.power != null ? ev.power : 0.75, 0.2, 1.1);
        localSquash = max(localSquash, 0.42 * pwr);
        trailCount = 0;
        addShake(0.16 * pwr);
        if (!reduced) {
          spawnRing(kx, 0.03, kz, -PI * 0.5, ev.fireBall ? 0xff9f1a : (ev.sweetSpot ? 0xffd32a : 0xffffff), 0.25, 1.35 + pwr * 0.5, 0.32);
          n = lowTier ? 8 : 16;
          for (i = 0; i < n; i++) {
            a = rnd() * TAU; sp = 1.8 + rnd() * 4.5 * pwr;
            col = (i % 3 === 0) ? 0xffffff : (ev.fireBall ? 0xff9f1a : (ev.sweetSpot ? 0xffd32a : 0x2ed573));
            spawnParticle(kx + rndBi() * 0.18, 0.08, kz + rndBi() * 0.18, cos(a) * sp, 1.8 + rnd() * 3.4, sin(a) * sp + 1.2, col, 0.9, 0.9, 0.9, 0.35 + rnd() * 0.25, 14);
          }
        }
      } else if (t === 'coin') {
        var cx2 = ev.x != null ? ev.x : lastBallPos.x;
        var cy2 = ev.y != null ? ev.y : lastBallPos.y;
        var cz2 = ev.z != null ? ev.z : lastBallPos.z;
        addShake(0.10);
        if (!reduced) {
          spawnRing(cx2, cy2, cz2, 0, 0xffd32a, 0.28, 1.45, 0.32);
          n = lowTier ? 8 : 14;
          for (i = 0; i < n; i++) {
            a = (i / n) * TAU + rnd() * 0.25;
            sp = 2.0 + rnd() * 3.8;
            spawnParticle(cx2, cy2, cz2, cos(a) * sp, sin(a) * sp + 1.5, rndBi() * 2.2, (i & 1) ? 0xffd32a : 0xfff9c4, 0.95, 0.95, 0.75, 0.42 + rnd() * 0.22, 8.5);
          }
          var sc2 = lowTier ? 3 : 5;
          for (i = 0; i < sc2; i++) {
            a = (i / sc2) * TAU;
            spawnStar(cx2, cy2, cz2, cos(a) * 2.8, sin(a) * 2.6 + 1.4, 0.8 + rnd() * 1.4, (i & 1) ? 0xffd32a : 0xfff799, 1.1, 0.56);
          }
        }
      } else if (t === 'target') {
        var tx = ev.x || 0, ty = ev.y != null ? ev.y : 1.4, tz = ev.z != null ? ev.z : 0.08;
        addShake(0.18);
        if (!reduced) {
          var tCol = (ev.bullseye || (ev.mult && ev.mult >= 2)) ? 0xffd32a : 0x00f5d4;
          spawnRing(tx, ty, tz, 0, tCol, 0.35, 1.9, 0.38);
          n = lowTier ? 10 : 20;
          for (i = 0; i < n; i++) {
            a = (i / n) * TAU + rnd() * 0.3; sp = 2.4 + rnd() * 4.8;
            spawnParticle(tx + cos(a) * 0.35, ty + sin(a) * 0.35, tz, cos(a) * sp, sin(a) * sp + 1.2, rndBi() * 2.2, (i & 1) ? tCol : 0xffffff, 1.1, 1.1, 0.8, 0.45 + rnd() * 0.25, 9);
          }
          for (i = 0; i < 5; i++) {
            a = (i / 5) * TAU;
            spawnStar(tx, ty, tz + 0.08, cos(a) * 3.2, sin(a) * 3.2 + 1.0, 1.2 + rnd(), 0xffd32a, 1.15, 0.55);
          }
        }
      } else if (t === 'wallHit') {
        var wx = ev.x != null ? ev.x : lastBallPos.x;
        var wy = ev.y != null ? ev.y : 1.1;
        var wz = ev.z != null ? ev.z : 11.5;
        if (ev.index >= 0 && ev.index < MAX_WALL) wallHitFlash[ev.index] = 1.25;
        localSquash = max(localSquash, 0.36);
        addShake(ev.smashed ? 0.38 : 0.24);
        if (!reduced) {
          spawnRing(wx, wy, wz + 0.2, 0, ev.smashed ? 0xff9f1a : 0x00f5d4, 0.25, 1.6, 0.32);
          n = lowTier ? 10 : 18;
          for (i = 0; i < n; i++) {
            a = rnd() * TAU; sp = 2.2 + rnd() * 5.2;
            col = ev.smashed ? ((i & 1) ? 0xff9f1a : 0xff4d4d) : CONFETTI_COLS[i % 5];
            spawnParticle(wx, wy, wz, cos(a) * sp, 1.5 + rnd() * 4.2, sin(a) * sp, col, 1.15, 1.15, 1.15, 0.42 + rnd() * 0.25, 13);
          }
          for (i = 0; i < 4; i++) {
            a = (i / 4) * TAU;
            spawnStar(wx, wy + 0.4, wz, cos(a) * 2.4, 2.5 + rnd() * 1.5, sin(a) * 2.4, 0xffd32a, 0.95, 0.6);
          }
        }
      } else if (t === 'postHit') {
        var px = ev.x != null ? ev.x : (ev.part === 'left' ? -GOAL_HW : ev.part === 'right' ? GOAL_HW : 0);
        var py = ev.y != null ? ev.y : (ev.part === 'crossbar' ? GOAL_H : 1.3);
        var pz = ev.z != null ? ev.z : 0;
        goalShudder = 1.0;
        goalShudderPart = ev.part === 'left' ? -1 : ev.part === 'right' ? 1 : 0;
        localSquash = max(localSquash, 0.45);
        addShake(0.36);
        if (!reduced) {
          spawnRing(px, py, pz + 0.06, 0, 0xfffa65, 0.2, 1.5, 0.28);
          n = lowTier ? 10 : 22;
          for (i = 0; i < n; i++) {
            a = rnd() * TAU; sp = 3.2 + rnd() * 6.5;
            spawnParticle(px, py, pz, cos(a) * sp, sin(a) * sp + 1.5, 1.2 + rnd() * 4.5, (i & 1) ? 0xfffa65 : 0xffffff, 0.75, 0.75, 1.4, 0.32 + rnd() * 0.22, 14);
          }
        }
      } else if (t === 'save') {
        var sx = ev.x != null ? ev.x : keeperGroup.position.x;
        var sy = ev.y != null ? ev.y : 1.25;
        var sz = ev.z != null ? ev.z : 0.4;
        localSquash = max(localSquash, 0.38);
        addShake(ev.superSave ? 0.32 : 0.20);
        if (!reduced) {
          spawnRing(sx, sy, sz + 0.12, 0, 0x00f5d4, 0.3, ev.superSave ? 2.2 : 1.65, 0.36);
          n = lowTier ? 8 : 16;
          for (i = 0; i < n; i++) {
            a = (i / n) * TAU; sp = 2.5 + rnd() * 4.2;
            spawnParticle(sx, sy, sz, cos(a) * sp, sin(a) * sp + 1.2, 1.5 + rnd() * 3.0, (i & 1) ? 0x00f5d4 : 0xffffff, 0.95, 0.95, 0.95, 0.36 + rnd() * 0.2, 11);
          }
          for (i = 0; i < 4; i++) {
            spawnStar(sx, sy, sz + 0.1, rndBi() * 3.2, 2.0 + rnd() * 2.5, 1.8 + rnd() * 2.0, 0x00f5d4, 1.0, 0.5);
          }
        }
      } else if (t === 'goal') {
        var gx = clamp(ev.x != null ? ev.x : lastBallPos.x, -GOAL_HW + 0.2, GOAL_HW - 0.2);
        var gy = clamp(ev.y != null ? ev.y : lastBallPos.y, 0.25, GOAL_H - 0.15);
        crowdCheerTimer = 2.2;
        localNetHit.active = true;
        localNetHit.x = gx;
        localNetHit.y = gy;
        localNetHit.strength = ev.topBin || ev.fireBall ? 1.25 : 0.95;
        localNetHit.age = 0;
        addShake(ev.topBin ? 0.38 : 0.26);

        if (!reduced) {
          var cannonN = lowTier ? 22 : 46;
          for (var cSide = -1; cSide <= 1; cSide += 2) {
            var cx = cSide * (GOAL_HW + 0.55);
            for (i = 0; i < cannonN; i++) {
              col = CONFETTI_COLS[i % CONFETTI_COLS.length];
              spawnParticle(
                cx + rndBi() * 0.35, 0.75 + rnd() * 0.9, -0.35 + rndBi() * 0.25,
                -cSide * (1.5 + rnd() * 3.8) + rndBi() * 1.4,
                6.8 + rnd() * 6.5,
                rndBi() * 2.6 + 0.9,
                col, 1.45, 0.92, 0.38, 1.2 + rnd() * 0.65, 7.8
              );
            }
          }
          var fwN = lowTier ? 10 : (ev.topBin ? 26 : 16);
          for (i = 0; i < fwN; i++) {
            a = (i / fwN) * TAU + rnd() * 0.2;
            var elev = rndBi() * 1.2;
            sp = 3.2 + rnd() * 5.2;
            col = ev.topBin ? ((i & 1) ? 0xffd32a : 0x00f5d4) : CONFETTI_COLS[i % CONFETTI_COLS.length];
            spawnParticle(gx, gy, -0.4, cos(a) * sp, sin(a) * sp + 2.2 + elev, rndBi() * 3.4, col, 1.1, 1.1, 1.1, 0.65 + rnd() * 0.35, 6.5);
          }
          var stCount = ev.topBin ? 8 : 5;
          for (i = 0; i < stCount; i++) {
            a = (i / stCount) * TAU;
            spawnStar(gx, gy, 0.05, cos(a) * 3.8, sin(a) * 3.5 + 1.5, 1.5 + rnd() * 2.0, i % 2 ? 0xffd32a : 0xfffa65, 1.25, 0.78);
          }
        }
      } else if (t === 'fireballOn') {
        if (!reduced) {
          for (i = 0; i < 12; i++) {
            a = (i / 12) * TAU;
            spawnParticle(lastBallPos.x, lastBallPos.y, lastBallPos.z, cos(a) * 2.6, 1.8 + rnd() * 2.5, sin(a) * 2.6, (i & 1) ? 0xff9f1a : 0xff4d4d, 1.1, 1.1, 1.1, 0.45, 5);
          }
        }
      }
    }

    /* ============================================================ Frame Update & Render */
    function render(simState, uiState, dt) {
      if (ctxWatch && ctxWatch.lost) return;
      simState = simState || {};
      uiState = uiState || {};
      var stepDt = clamp(dt > 0 ? dt : 1 / 60, 0, 0.1);
      var reduced = !!(uiState.reducedMotion || (Kit.motion && Kit.motion.reduced()));
      var attract = !!uiState.attract;
      var phase = simState.phase || 'aim';
      var playing = !attract && (phase === 'flight' || phase === 'celebrate' || !!uiState.playing);
      var forceDraw = !!(contextRestoredDirty || uiState.forceDraw);

      var now = W.performance && W.performance.now ? W.performance.now() : Date.now();
      if (pacer && !forceDraw && !pacer.mayDraw(now, playing)) return;
      contextRestoredDirty = false;

      animTime += stepDt;

      // 1. Theme & Keeper Jersey Kit Sync
      if (simState.theme && simState.theme !== currentTheme) setTheme(simState.theme);
      else if (!currentTheme) setTheme('school');

      var nextKeeperKit = (simState.mode === 'duo' && simState.duo)
        ? (simState.duo.keeper === 0 ? 'p1' : 'p2')
        : (currentTheme === 'neon' ? 'neon' : 'gold');
      if (nextKeeperKit !== lastKeeperKit) {
        lastKeeperKit = nextKeeperKit;
        keeperParts.torso.geometry = keeperTorsoGeos[nextKeeperKit];
      }

      // 1b. Animate Park Drifting Hot-Air Balloons (only when Park theme active)
      if (currentTheme === 'park' && landmarks.parkBalloons) {
        var bMesh = landmarks.parkBalloons;
        for (var bi = 0; bi < BALLOON_DEFS.length; bi++) {
          var bd = BALLOON_DEFS[bi];
          var driftX = reduced ? 0 : sin(animTime * 0.22 * bd.spd + bd.phase) * 2.2;
          var bobY = reduced ? 0 : sin(animTime * 0.95 * bd.spd + bd.phase) * 0.45;
          var swayZ = reduced ? 0 : sin(animTime * 0.75 + bd.phase) * 0.06;
          _euler.set(0, animTime * 0.15 + bd.phase, swayZ);
          _quat.setFromEuler(_euler);
          _v1.set(bd.x + driftX, bd.y + bobY, bd.z);
          _v2.set(bd.sc, bd.sc, bd.sc);
          _mat4.compose(_v1, _quat, _v2);
          bMesh.setMatrixAt(bi, _mat4);
        }
        Kit.webgl.uploadRange(bMesh.instanceMatrix, BALLOON_DEFS.length * 16);
      }

      // 2. Wind Pennants, Corner Flags & Midfield Wind Ribbons
      var windVal = typeof simState.wind === 'number' ? simState.wind : (simState.wind && simState.wind.x) || 0;
      updateWindFlags(windVal, animTime, reduced);
      updateWindRibbons(windVal, animTime, reduced);

      // 3. Reset Blob Shadows Pool for Dynamic Actors
      if (shadows) shadows.reset();

      // 4. Soccer Ball, Squash-Stretch, Fire Aura & Flight Trail
      var b = simState.ball || {};
      var spot = simState.spot || { x: 0, z: 19 };
      lastSpotX = spot.x != null ? spot.x : 0;
      lastSpotZ = spot.z != null ? spot.z : 19;

      var bx = b.x != null ? b.x : lastSpotX;
      var by = b.y != null ? b.y : BALL_R;
      var bz = b.z != null ? b.z : lastSpotZ;
      lastBallPos.set(bx, by, bz);
      ballGroup.position.set(bx, by, bz);

      var bvx = b.vx || 0, bvy = b.vy || 0, bvz = b.vz || 0;
      var bSpeed = sqrt(bvx * bvx + bvy * bvy + bvz * bvz);
      var bSpin = b.spin != null ? b.spin : ((simState.aim && simState.aim.spin) || 0);
      if (attract && !reduced) {
        ballMesh.rotation.set(0.22, animTime * 1.35, 0.12);
      } else if (b.rx != null && b.ry != null) {
        ballMesh.rotation.set(b.rx, b.ry, b.rz || 0);
      } else if (phase === 'flight' || bSpeed > 0.25) {
        _euler.set((bvz / BALL_R) * stepDt * 0.55, bSpin * 16 * stepDt, (-bvx / BALL_R) * stepDt * 0.55);
        _quat.setFromEuler(_euler);
        ballVisualQuat.premultiply(_quat).normalize();
        ballMesh.quaternion.copy(ballVisualQuat);
      }

      localSquash = max(0, localSquash - stepDt * 3.8);
      var engSquash = typeof b.squash === 'number' ? clamp(b.squash, 0, 1) : 0;
      var sq = reduced ? 0 : max(localSquash, engSquash);
      var syScale = 1 - sq * 0.34, sxzScale = 1 + sq * 0.20;
      ballSquashGroup.scale.set(sxzScale, syScale, sxzScale);

      var isFire = !!(simState.fireBall || b.fireBall);
      var highCurve = phase === 'flight' && abs(bSpin) >= 0.45 && bSpeed > 4;
      if (isFire || highCurve) {
        auraMesh.visible = true;
        matAura.color.setHex(isFire ? 0xff6b00 : SKIN_META[currentSkinId].aura);
        matAura.opacity = isFire ? 0.48 : 0.28;
        var aPulse = reduced ? 1 : (1 + sin(animTime * 22) * 0.09);
        auraMesh.scale.setScalar(aPulse);
        auraMesh.rotation.y = animTime * 5;
      } else {
        auraMesh.visible = false;
      }

      if (phase === 'aim' && !attract) {
        spotRingMesh.visible = true;
        spotRingMesh.position.set(bx, 0.018, bz);
        var srScale = reduced ? 1 : (1 + sin(animTime * 4.2) * 0.07);
        spotRingMesh.scale.setScalar(srScale);
        matSpotRing.color.setHex(isFire ? 0xff9f1a : 0x38bdf8);
      } else {
        spotRingMesh.visible = false;
      }

      if (shadows) {
        var hFade = clamp(1 - (by - BALL_R) * 0.16, 0.28, 1);
        var shR = 0.68 * (1 + clamp((by - BALL_R) * 0.12, 0, 0.6)) * hFade;
        shadows.add(bx, 0, bz, shR, shR, 0);
      }

      // Flight Trail Update
      if (phase === 'flight' && bSpeed > 1.5 && !reduced) {
        trailSampleAcc += stepDt;
        if (trailSampleAcc >= 0.016) {
          trailSampleAcc = 0;
          var top = min(trailCount, TRAIL_CAP - 1);
          for (var ti = top; ti > 0; ti--) {
            trailPts[ti].x = trailPts[ti - 1].x;
            trailPts[ti].y = trailPts[ti - 1].y;
            trailPts[ti].z = trailPts[ti - 1].z;
            trailPts[ti].s = trailPts[ti - 1].s * 0.92;
          }
          trailPts[0].x = bx; trailPts[0].y = by; trailPts[0].z = bz;
          trailPts[0].s = isFire ? 1.15 : (abs(bSpin) > 0.35 ? 0.92 : 0.72);
          if (trailCount < TRAIL_CAP) trailCount++;
        }
        matTrail.color.setHex(isFire ? 0xff7b00 : SKIN_META[currentSkinId].trail);
        matTrail.opacity = isFire ? 0.62 : 0.44;
      } else if (trailCount > 0) {
        for (var td = 0; td < trailCount; td++) trailPts[td].s *= (1 - stepDt * 6.5);
        if (trailPts[0].s < 0.05) trailCount = 0;
      }

      var drawnTrail = 0;
      for (var tm = 0; tm < trailCount; tm++) {
        var tp = trailPts[tm];
        var sc = tp.s * (1 - tm / TRAIL_CAP);
        if (sc <= 0.03) continue;
        _v1.set(tp.x, tp.y, tp.z);
        _quat.identity();
        _v2.set(sc, sc, sc);
        _mat4.compose(_v1, _quat, _v2);
        trailMesh.setMatrixAt(drawnTrail++, _mat4);
      }
      setInstCount(trailMesh, drawnTrail);

      // 4b. Expressive 3D Cartoon Striker Update (reads simState.kicker with graceful fallback)
      var kr = simState.kicker;
      var kkrX = (kr && kr.x != null) ? kr.x : (lastSpotX - 0.86);
      var kkrY = (kr && kr.y != null) ? max(0, kr.y) : 0;
      var kkrZ = (kr && kr.z != null) ? kr.z : (lastSpotZ + 0.98);
      var kkrRotY = (kr && kr.rotY != null) ? kr.rotY : -0.48;
      var kkrTeam = (kr && kr.team != null) ? (kr.team | 0) : ((simState.mode === 'duo' && simState.duo) ? (simState.duo.shooter | 0) : 0);

      var kkrState, kkrAnim;
      if (kr && kr.state) {
        kkrState = kr.state;
        kkrAnim = clamp(kr.anim != null ? kr.anim : 0, 0, 1);
      } else if (phase === 'aim') {
        var isChg = !!(uiState.charging || (simState.aim && simState.aim.charging));
        kkrState = isChg ? 'charge' : 'ready';
        var chgPwr = uiState.power != null ? uiState.power : ((simState.aim && simState.aim.power) || 0.38);
        kkrAnim = isChg ? clamp((chgPwr - 0.35) / 0.65, 0, 1) : 0;
      } else if (phase === 'flight') {
        kkrState = 'kick';
        kkrAnim = clamp((b.flightTime || 0) / 0.34, 0, 1);
      } else if (phase === 'celebrate') {
        kkrState = b.scored ? 'celebrate' : 'sad';
        kkrAnim = 1;
      } else {
        kkrState = 'ready';
        kkrAnim = 0;
      }

      var strikerKit = simState.mode === 'duo' ? (kkrTeam === 1 ? 'p2' : 'p1') : '1p';
      if (strikerKit !== lastStrikerKit) {
        lastStrikerKit = strikerKit;
        kickerParts.torso.geometry = strikerTorsoGeos[strikerKit];
      }

      // Reset articulated joints cleanly each frame
      kickerHip.position.set(0, 0.72, 0);
      kickerHip.rotation.set(0, 0, 0);
      kickerParts.plantLeg.rotation.set(0, 0, 0);
      kickerParts.kickLeg.rotation.set(0, 0, 0);
      kickerParts.armL.rotation.set(0, 0, 0);
      kickerParts.armR.rotation.set(0, 0, 0);

      var strideFwd = 0;
      if (kkrState === 'charge') {
        // Coils back athletically as power builds; quiver subtly near peak charge
        var quiver = (!reduced && kkrAnim > 0.55) ? sin(animTime * 38) * 0.025 * (kkrAnim - 0.55) : 0;
        kickerHip.position.y = 0.72 - kkrAnim * 0.06;
        kickerHip.rotation.set(-0.06 - kkrAnim * 0.12, -0.14 - kkrAnim * 0.36 + quiver, 0.05 + kkrAnim * 0.08);
        kickerParts.kickLeg.rotation.set(-0.24 - kkrAnim * 1.15, 0, 0.06);
        kickerParts.plantLeg.rotation.set(0.14 + kkrAnim * 0.14, 0, -0.05);
        kickerParts.armL.rotation.set(0.32 + kkrAnim * 0.48, 0, -0.42 - kkrAnim * 0.38);
        kickerParts.armR.rotation.set(-0.22 - kkrAnim * 0.50, 0, 0.30 + kkrAnim * 0.25);
      } else if (kkrState === 'kick') {
        // Explosive snap-through keeping torso well left of camera's sightline to ball/arc/wall/goal!
        var kSnap = sin(min(1, kkrAnim * 1.5) * PI * 0.5);
        var settle = kkrAnim > 0.65 ? (kkrAnim - 0.65) / 0.35 : 0;
        strideFwd = 0.24 * kSnap;
        kickerHip.position.y = 0.71 + sin(kSnap * PI) * 0.05;
        kickerHip.rotation.set(lerp(-0.14, 0.08, kSnap), lerp(-0.46, 0.42, kSnap), 0.16 * kSnap);
        kickerParts.kickLeg.rotation.set(lerp(-1.25, 1.28, kSnap) - settle * 0.42, 0, -0.16 * kSnap);
        kickerParts.plantLeg.rotation.set(-0.18 * kSnap, 0, -0.08 * kSnap);
        kickerParts.armL.rotation.set(-0.52 * kSnap, 0, -0.92 * kSnap);
        kickerParts.armR.rotation.set(0.72 * kSnap, 0, 0.42);
      } else if (kkrState === 'celebrate') {
        var cHop = reduced ? 0.10 : abs(sin(animTime * 9.2)) * 0.34;
        kickerHip.position.y = 0.74 + cHop;
        kickerHip.rotation.y = reduced ? 0 : sin(animTime * 5.2) * 0.28;
        kickerParts.armL.rotation.set(0.14, 0, -2.62);
        kickerParts.armR.rotation.set(0.14, 0, 2.62);
        kickerParts.kickLeg.rotation.x = cHop * 0.95;
        kickerParts.plantLeg.rotation.x = -cHop * 0.75;
      } else if (kkrState === 'sad') {
        kickerHip.position.y = 0.59;
        kickerHip.rotation.x = -0.38;
        kickerParts.armL.rotation.set(0.48, 0, -0.22);
        kickerParts.armR.rotation.set(0.48, 0, 0.22);
        kickerParts.plantLeg.rotation.x = 0.18;
        kickerParts.kickLeg.rotation.x = 0.14;
      } else {
        // Athletic ready stance beside ball
        var rBob = reduced ? 0 : abs(sin(animTime * 3.6)) * 0.04;
        kickerHip.position.y = 0.71 + rBob;
        kickerHip.rotation.set(-0.06, -0.08, 0);
        kickerParts.kickLeg.rotation.set(-0.20, 0, 0.05);
        kickerParts.plantLeg.rotation.set(0.10, 0, -0.05);
        kickerParts.armL.rotation.set(0.18, 0, -0.34 - rBob * 0.8);
        kickerParts.armR.rotation.set(-0.14, 0, 0.34 + rBob * 0.8);
      }

      // Apply subtle forward stride along striker's facing vector (-sin(rotY), -cos(rotY))
      var kPosX = kkrX - sin(kkrRotY) * strideFwd;
      var kPosZ = kkrZ - cos(kkrRotY) * strideFwd;
      kickerGroup.position.set(kPosX, kkrY, kPosZ);
      kickerGroup.rotation.y = kkrRotY;

      if (shadows) {
        shadows.add(kPosX, 0, kPosZ, 0.92, 0.78, 0);
      }

      // 5. Goalkeeper Pose & Ball-Tracking Eyes
      var kp = simState.keeper || {};
      var kx = kp.x != null ? kp.x : (attract ? sin(animTime * 1.1) * 1.4 : 0);
      var ky = max(0, kp.y || 0);
      var kz = kp.z != null ? kp.z : 0.35;
      var kState = kp.state || 'idle';
      var dp = clamp(kp.diveProgress != null ? kp.diveProgress : 0, 0, 1);
      var dHigh = !!kp.diveHigh;

      keeperGroup.position.set(kx, ky, kz);
      keeperHip.rotation.set(0, 0, 0);
      keeperHip.position.set(0, 0.86, 0);
      keeperParts.legL.rotation.set(0, 0, 0);
      keeperParts.legR.rotation.set(0, 0, 0);

      if (kState === 'diveL' || kState === 'diveR' || kp.diving) {
        var kvx = kp.vx || 0;
        var diveDir = abs(kvx) > 0.35 ? (kvx < 0 ? -1 : 1) : (kState === 'diveL' || kp.diveDir < 0 ? -1 : 1);
        var prog = dp > 0 ? sin(min(1, dp * 1.25) * PI * 0.5) : 0.85;
        keeperHip.rotation.z = -diveDir * prog * (dHigh ? 1.18 : 1.38);
        keeperHip.position.y = lerp(0.86, dHigh ? 1.22 : 0.56, prog);
        keeperParts.armL.rotation.set(-0.25, 0, diveDir < 0 ? -2.75 * prog : -2.2 * prog);
        keeperParts.armR.rotation.set(-0.25, 0, diveDir > 0 ? 2.75 * prog : 2.2 * prog);
        keeperParts.legL.rotation.z = -0.18 * prog;
        keeperParts.legR.rotation.z = 0.18 * prog;
      } else if (kState === 'jump') {
        keeperHip.position.y = 0.96;
        keeperParts.armL.rotation.set(-0.2, 0, -2.65);
        keeperParts.armR.rotation.set(-0.2, 0, 2.65);
        keeperParts.legL.rotation.x = 0.35;
        keeperParts.legR.rotation.x = -0.25;
      } else if (kState === 'celebrate') {
        var hop = reduced ? 0 : abs(sin(animTime * 9.5)) * 0.32;
        keeperHip.position.y = 0.88 + hop;
        keeperHip.rotation.y = reduced ? 0 : sin(animTime * 6) * 0.3;
        keeperParts.armL.rotation.set(0, 0, -2.7);
        keeperParts.armR.rotation.set(0, 0, 2.7);
      } else if (kState === 'sad') {
        keeperHip.position.y = 0.68;
        keeperHip.rotation.x = 0.42;
        keeperParts.armL.rotation.set(-0.65, 0, -0.35);
        keeperParts.armR.rotation.set(-0.65, 0, 0.35);
      } else {
        var bounce = reduced ? 0 : abs(sin(animTime * 4.8)) * 0.08;
        var sway = reduced ? 0 : sin(animTime * 2.4) * 0.05;
        keeperHip.position.y = 0.83 + bounce;
        keeperHip.rotation.z = sway;
        keeperParts.armL.rotation.set(-0.45, 0, -0.82 - bounce * 1.4);
        keeperParts.armR.rotation.set(-0.45, 0, 0.82 + bounce * 1.4);
        keeperParts.legL.rotation.z = -0.12;
        keeperParts.legR.rotation.z = 0.12;
      }

      var lookDX = clamp((bx - kx) * 0.013, -0.036, 0.036);
      var lookDY = clamp((by - (ky + 1.62)) * 0.013, -0.028, 0.030);
      keeperParts.pupils.position.set(lookDX, lookDY, 0);
      keeperParts.head.rotation.y = clamp((bx - kx) * 0.045, -0.42, 0.42);

      if (shadows) {
        var kShadowW = (kState === 'diveL' || kState === 'diveR') ? 1.85 : 1.05;
        shadows.add(kx, 0, kz, kShadowW, 0.82, 0);
      }

      // 6. Behavior-Readable Defender Wall Update (InstancedMesh Pools!)
      var wallArr = Array.isArray(simState.wall) ? simState.wall : [];
      var cntStill = 0, cntJump = 0, cntSlide = 0, cntShield = 0, cntDizzy = 0;

      for (var wIdx = 0; wIdx < MAX_WALL; wIdx++) {
        if (wallHitFlash[wIdx] > 0) wallHitFlash[wIdx] = max(0, wallHitFlash[wIdx] - stepDt);
        if (wIdx >= wallArr.length || !wallArr[wIdx]) continue;
        var wd = wallArr[wIdx];
        if (wd.active === false) continue;

        var dwx = wd.x != null ? wd.x : (wd.offsetX || 0);
        var dwy = max(0, wd.y || 0);
        var dwz = wd.z != null ? wd.z : 11.5;

        var scaleW = clamp(wd.width ? wd.width / 0.68 : 1, 0.7, 1.5);
        var scaleH = clamp(wd.height ? wd.height / 1.78 : 1, 0.7, 1.4);
        var beh = wd.behavior || 'still';

        // Spring-boot stretch on airborne jumpers!
        if (beh === 'jump' && dwy > 0.06 && !reduced) {
          scaleH *= 1.07;
          scaleW *= 0.94;
        }

        var isStunned = !!(wd.stunned || wd.smashed || wallHitFlash[wIdx] > 0);
        var rxW = 0, rzW = 0;
        if (wd.smashed) {
          rxW = -0.95;
          rzW = (wIdx & 1 ? 1 : -1) * 0.65;
        } else if (isStunned && !reduced) {
          rxW = sin(animTime * 18) * 0.16;
          rzW = cos(animTime * 15) * 0.18;
        } else if (beh === 'slide' && !reduced) {
          // Hover-skate carve lean!
          rzW = clamp(-(wd.vx || 0) * 0.06, -0.18, 0.18) + sin(animTime * 4.5 + wIdx) * 0.025;
        } else {
          rzW = reduced ? 0 : sin(animTime * 3.5 + wIdx * 0.8) * 0.03;
        }

        _euler.set(rxW, 0, rzW);
        _quat.setFromEuler(_euler);
        _v1.set(dwx, dwy, dwz);
        _v2.set(scaleW, scaleH, 1);
        _mat4.compose(_v1, _quat, _v2);

        if (beh === 'jump') wallJumpInst.setMatrixAt(cntJump++, _mat4);
        else if (beh === 'slide') wallSlideInst.setMatrixAt(cntSlide++, _mat4);
        else wallStillInst.setMatrixAt(cntStill++, _mat4);

        if (wd.shield || beh === 'shield') {
          var shPulse = reduced ? 1 : (1 + sin(animTime * 5.2 + wIdx) * 0.022);
          _v2.set(scaleW * shPulse, scaleH * shPulse, 1);
          _mat4.compose(_v1, _quat, _v2);
          wallShieldInst.setMatrixAt(cntShield++, _mat4);
        }

        if (isStunned) {
          _euler.set(0, reduced ? 0 : (animTime * 7.5 + wIdx), 0);
          _quat.setFromEuler(_euler);
          _v1.set(dwx, dwy + 2.08 * scaleH, dwz);
          _v2.set(1, 1, 1);
          _mat4.compose(_v1, _quat, _v2);
          wallDizzyInst.setMatrixAt(cntDizzy++, _mat4);
        }

        if (shadows) shadows.add(dwx, 0, dwz, 0.92 * scaleW, 0.72, 0);
      }

      setInstCount(wallStillInst, cntStill);
      setInstCount(wallJumpInst, cntJump);
      setInstCount(wallSlideInst, cntSlide);
      setInstCount(wallShieldInst, cntShield);
      setInstCount(wallDizzyInst, cntDizzy);

      // 6b. Spinning 3D Corridor Coins (up to 4 pooled in 1 draw call!)
      var coinsArr = Array.isArray(simState.coins) ? simState.coins : null;
      var coinCount = 0;
      if (coinsArr) {
        var cLim = min(coinsArr.length, MAX_COINS);
        for (var cIdx = 0; cIdx < cLim; cIdx++) {
          var cd = coinsArr[cIdx];
          if (!cd || cd.collected) continue;
          var cr = cd.r || 0.44;
          var cPh = cd.phase || (cIdx * 1.4);
          var cBob = reduced ? 0 : sin(animTime * 3.4 + cPh) * 0.10;
          var cRot = reduced ? 0.35 : (animTime * 2.9 + cPh);
          var cx3 = cd.x || 0, cy3 = (cd.y != null ? cd.y : 1.5) + cBob, cz3 = cd.z != null ? cd.z : 9.5;
          _euler.set(0, cRot, 0);
          _quat.setFromEuler(_euler);
          _v1.set(cx3, cy3, cz3);
          _v2.set(cr, cr, cr);
          _mat4.compose(_v1, _quat, _v2);
          coinInstMesh.setMatrixAt(coinCount++, _mat4);
          if (shadows) shadows.add(cx3, 0, cz3, 0.58, 0.44, 0);
        }
      }
      setInstCount(coinInstMesh, coinCount);

      if (shadows) shadows.commit();

      // 7. Floating Target Rings & Bonus Bullseyes (InstancedMesh Pools!)
      var targets = Array.isArray(simState.targets) ? simState.targets : [];
      var cntGold = 0, cntCyan = 0;
      for (var tIdx = 0; tIdx < min(targets.length, MAX_TARGETS); tIdx++) {
        var td2 = targets[tIdx];
        if (!td2 || td2.hit || td2.active === false) continue;
        var tr = td2.r || 0.55;
        var pAng = td2.pulse != null ? td2.pulse : (animTime * 4.2 + tIdx * 1.1);
        var pulseS = reduced ? 1 : (1 + sin(pAng) * 0.065);
        _v1.set(td2.x || 0, td2.y != null ? td2.y : 1.4, td2.z != null ? td2.z : 0.08);
        _quat.identity();
        _v2.set(tr * pulseS, tr * pulseS, tr * pulseS);
        _mat4.compose(_v1, _quat, _v2);
        var isGold = !!(td2.bullseye || (td2.mult && td2.mult >= 2));
        if (isGold) targetGoldInst.setMatrixAt(cntGold++, _mat4);
        else targetCyanInst.setMatrixAt(cntCyan++, _mat4);
      }
      setInstCount(targetGoldInst, cntGold);
      setInstCount(targetCyanInst, cntCyan);

      // 8. Goal Shudder & Dynamic Net Ripple
      if (goalShudder > 0) {
        goalShudder = max(0, goalShudder - stepDt * 2.6);
        if (!reduced) {
          var shAmp = goalShudder * goalShudder * 0.065;
          goalGroup.position.x = sin(animTime * 54) * shAmp * (goalShudderPart || 0.6);
          goalGroup.rotation.z = sin(animTime * 48) * shAmp * 0.35;
        } else {
          goalGroup.position.x = 0;
          goalGroup.rotation.z = 0;
        }
      } else {
        goalGroup.position.x = 0;
        goalGroup.rotation.z = 0;
      }

      if (localNetHit.active) {
        localNetHit.age += stepDt;
        if (localNetHit.age > 1.65) localNetHit.active = false;
      }
      var nh = (simState.netHit && simState.netHit.active) ? simState.netHit : (localNetHit.active ? localNetHit : null);
      if (nh && !reduced) {
        var nhAge = nh.age || 0;
        var nhStr = clamp(nh.strength != null ? nh.strength : 1, 0.2, 1.8);
        var env = exp(-nhAge * 2.9) * nhStr;
        if (env > 0.004) {
          var hx = clamp(nh.x || 0, -GOAL_HW, GOAL_HW);
          var hy = clamp(nh.y != null ? nh.y : 1.2, 0.1, GOAL_H);
          var hz = lerp(-GOAL_D, -GOAL_TOP_D, hy / GOAL_H);
          var vc = netWeights.length;
          for (var nv = 0; nv < vc; nv++) {
            var w = netWeights[nv];
            var idx3 = nv * 3;
            var bx0 = netBasePos[idx3], by0 = netBasePos[idx3 + 1], bz0 = netBasePos[idx3 + 2];
            if (w <= 0) {
              netPos[idx3] = bx0; netPos[idx3 + 1] = by0; netPos[idx3 + 2] = bz0;
              continue;
            }
            var dx = bx0 - hx, dy = by0 - hy, dz = bz0 - hz;
            var d2 = dx * dx + dy * dy + dz * dz;
            var d = sqrt(d2);
            var pocket = 0.88 * exp(-d2 * 0.36) + 0.26 * sin(d * 4.4 - nhAge * 21) * exp(-d * 0.42);
            var disp = w * env * pocket;
            netPos[idx3] = bx0 + (bx0 / GOAL_HW) * disp * 0.24;
            netPos[idx3 + 1] = by0 + (by0 > GOAL_H - 0.15 ? disp * 0.22 : 0);
            netPos[idx3 + 2] = bz0 - disp * 0.85;
          }
          Kit.webgl.uploadRange(netGeo.attributes.position, netPos.length);
          netDirty = true;
        } else if (netDirty) {
          netPos.set(netBasePos);
          Kit.webgl.uploadRange(netGeo.attributes.position, netPos.length);
          netDirty = false;
        }
      } else if (netDirty) {
        netPos.set(netBasePos);
        Kit.webgl.uploadRange(netGeo.attributes.position, netPos.length);
        netDirty = false;
      }

      // 9. Cheering Stadium Crowd Pulse & Gentle (< 2.5 Hz) Celebratory Ad-Board Wave
      if (crowdCheerTimer > 0) crowdCheerTimer = max(0, crowdCheerTimer - stepDt);
      if (crowdCheerTimer > 0 && !reduced) {
        // Gentle 1.8 Hz celebratory wave strictly under WCAG 3-flashes/sec
        var thNow = THEMES[currentTheme] || THEMES.school;
        var wEnv = min(1, crowdCheerTimer * 1.1) * 0.72;
        var waveA = (0.5 + 0.5 * sin(animTime * 1.8 * TAU)) * wEnv;
        var waveB = (0.5 + 0.5 * sin(animTime * 1.8 * TAU + PI)) * wEnv;
        _c1.setHex(thNow.adA); _c2.setHex(0xffd32a);
        matAdA.color.copy(_c1).lerp(_c2, waveA);
        _c1.setHex(thNow.adB); _c2.setHex(0x00f5d4);
        matAdB.color.copy(_c1).lerp(_c2, waveB);
        _c1.setHex(thNow.adIcon); _c3.setHex(0xffffff);
        matAdIcon.color.copy(_c1).lerp(_c3, waveA * 0.65);
        adWaveDirty = true;
      } else if (adWaveDirty) {
        restoreThemeAdColors();
      }

      if ((crowdCheerTimer > 0 || attract) && !reduced && !lowTier) {
        var cAmp = crowdCheerTimer > 0 ? 0.34 * min(1, crowdCheerTimer * 1.4) : 0.07;
        var cSpd = crowdCheerTimer > 0 ? 12.5 : 3.2;
        for (var cf = 0; cf < activeCrowdCount; cf++) {
          var st = crowdSeats[cf];
          var jump = abs(sin(animTime * cSpd + st.phase)) * cAmp;
          _euler.set(0, st.ry, 0);
          _quat.setFromEuler(_euler);
          _v1.set(st.x, st.y + jump, st.z);
          _mat4.compose(_v1, _quat, _scale);
          crowdMesh.setMatrixAt(cf, _mat4);
        }
        Kit.webgl.uploadRange(crowdMesh.instanceMatrix, activeCrowdCount * 16);
      }

      // 10. Live 3D Curve Trajectory Preview + Goal Reticle
      var arcPts = (uiState.showArc && Array.isArray(uiState.arcPoints)) ? uiState.arcPoints : null;
      if (arcPts && arcPts.length > 1) {
        var aimObj = simState.aim || {};
        var aPwr = uiState.power != null ? uiState.power : (aimObj.power != null ? aimObj.power : 0.6);
        var aSpin = abs(uiState.spin != null ? uiState.spin : (aimObj.spin || 0));
        var arcHex = isFire ? 0xff6b00 : ((aSpin >= 0.45 || (aPwr >= 0.72 && aPwr <= 0.92)) ? 0xffd32a : 0x38bdf8);
        matArc.color.setHex(arcHex);
        matReticle.color.setHex(arcHex);

        var count = min(arcPts.length, ARC_CAP);
        var march = reduced ? 0 : (animTime * 3.8) % 1;
        var goalPtX = null, goalPtY = null;

        for (var ai = 0; ai < count; ai++) {
          var p0 = arcPts[ai];
          var u = ai / max(1, count - 1);
          var pulseBead = reduced ? 1 : (0.82 + 0.30 * sin((u * 6 - march) * TAU));
          var taper = (1.12 - u * 0.52) * pulseBead;
          _v1.set(p0.x, p0.y, p0.z);
          _quat.identity();
          _v2.set(taper, taper, taper);
          _mat4.compose(_v1, _quat, _v2);
          arcMesh.setMatrixAt(ai, _mat4);

          if (ai > 0 && goalPtX === null) {
            var prev = arcPts[ai - 1];
            if (prev.z >= 0 && p0.z <= 0) {
              var frac = (prev.z - 0) / max(0.0001, prev.z - p0.z);
              goalPtX = lerp(prev.x, p0.x, frac);
              goalPtY = lerp(prev.y, p0.y, frac);
            }
          }
        }
        if (goalPtX === null) {
          var lastP = arcPts[count - 1];
          if (lastP.z < 2.5) { goalPtX = lastP.x; goalPtY = lastP.y; }
        }
        setInstCount(arcMesh, count);

        if (goalPtX !== null) {
          reticleGroup.visible = true;
          reticleGroup.position.set(goalPtX, max(0.18, goalPtY), 0.04);
          var rScale = reduced ? 1 : (0.94 + sin(animTime * 7) * 0.08);
          reticleGroup.scale.setScalar(rScale);
          reticleGroup.rotation.z = reduced ? 0 : animTime * 1.8;
        } else {
          reticleGroup.visible = false;
        }
      } else {
        if (arcMesh.count !== 0 || arcMesh.visible) setInstCount(arcMesh, 0);
        reticleGroup.visible = false;
      }

      // 11. Pooled 3D VFX Particles, Stars & Shockwave Rings
      if (activeParts > 0) {
        var colorsDirty = false;
        for (var pIdx = activeParts - 1; pIdx >= 0; pIdx--) {
          var pr = particles[pIdx];
          pr.life -= stepDt;
          if (pr.life <= 0) {
            activeParts--;
            if (pIdx < activeParts) {
              var tmp = particles[pIdx];
              particles[pIdx] = particles[activeParts];
              particles[activeParts] = tmp;
            }
            continue;
          }
          pr.vy -= pr.g * stepDt;
          pr.x += pr.vx * stepDt;
          pr.y += pr.vy * stepDt;
          pr.z += pr.vz * stepDt;
          if (pr.y < 0.04) { pr.y = 0.04; pr.vy = abs(pr.vy) * 0.32; pr.vx *= 0.78; pr.vz *= 0.78; }
          pr.rx += pr.vrx * stepDt;
          pr.ry += pr.vry * stepDt;
          var lifeRatio = clamp(pr.life / pr.maxLife, 0, 1);
          var pSc = sin(min(1, lifeRatio * 1.4) * PI * 0.5);
          _euler.set(pr.rx, pr.ry, pr.rz);
          _quat.setFromEuler(_euler);
          _v1.set(pr.x, pr.y, pr.z);
          _v2.set(pr.sx * pSc, pr.sy * pSc, pr.sz * pSc);
          _mat4.compose(_v1, _quat, _v2);
          partMesh.setMatrixAt(pIdx, _mat4);
          partMesh.setColorAt(pIdx, _c1.setHex(pr.col));
          colorsDirty = true;
        }
        setInstCount(partMesh, activeParts);
        if (colorsDirty && partMesh.instanceColor) partMesh.instanceColor.needsUpdate = true;
      }

      if (activeStars > 0) {
        var stDirty = false;
        for (var sIdx = activeStars - 1; sIdx >= 0; sIdx--) {
          var sp2 = starParts[sIdx];
          sp2.life -= stepDt;
          if (sp2.life <= 0) {
            activeStars--;
            if (sIdx < activeStars) {
              var tmpS = starParts[sIdx];
              starParts[sIdx] = starParts[activeStars];
              starParts[activeStars] = tmpS;
            }
            continue;
          }
          sp2.vy -= 5.5 * stepDt;
          sp2.x += sp2.vx * stepDt;
          sp2.y += sp2.vy * stepDt;
          sp2.z += sp2.vz * stepDt;
          sp2.rot += 7 * stepDt;
          var sRatio = clamp(sp2.life / sp2.maxLife, 0, 1);
          _euler.set(0, sp2.rot, sp2.rot * 0.6);
          _quat.setFromEuler(_euler);
          _v1.set(sp2.x, sp2.y, sp2.z);
          var sSc = sp2.s * sRatio;
          _v2.set(sSc, sSc, sSc);
          _mat4.compose(_v1, _quat, _v2);
          starVfxMesh.setMatrixAt(sIdx, _mat4);
          starVfxMesh.setColorAt(sIdx, _c1.setHex(sp2.col));
          stDirty = true;
        }
        setInstCount(starVfxMesh, activeStars);
        if (stDirty && starVfxMesh.instanceColor) starVfxMesh.instanceColor.needsUpdate = true;
      }

      for (var rIdx = 0; rIdx < RING_CAP; rIdx++) {
        var sr = shockRings[rIdx];
        if (sr.life <= 0) continue;
        sr.life -= stepDt;
        if (sr.life <= 0) { sr.mesh.visible = false; continue; }
        var ru = 1 - clamp(sr.life / sr.maxLife, 0, 1);
        sr.mesh.scale.setScalar(lerp(sr.s0, sr.s1, 1 - (1 - ru) * (1 - ru)));
        sr.mat.opacity = (1 - ru) * 0.9;
      }

      // 12. Dynamic Camera Framing & Motion-Safe Impact Shake
      var targetCamX, targetCamY, targetCamZ, targetLookX, targetLookY, targetLookZ, targetFov = 38;
      if (attract) {
        if (reduced) {
          targetCamX = 6.5; targetCamY = 3.5; targetCamZ = 21.0;
        } else {
          var orb = animTime * 0.28;
          targetCamX = sin(orb) * 8.6;
          targetCamY = 3.35 + sin(orb * 1.7) * 0.42;
          targetCamZ = 20.5 + cos(orb) * 3.0;
        }
        targetLookX = 0; targetLookY = 1.30; targetLookZ = 1.8;
        targetFov = 40;
      } else if (phase === 'celebrate') {
        targetCamX = clamp(bx * 0.52, -3.2, 3.2);
        targetCamY = 2.15;
        targetCamZ = 8.6;
        targetLookX = clamp(bx * 0.55, -3.2, 3.2);
        targetLookY = clamp(by * 0.42 + 0.92, 1.0, 2.0);
        targetLookZ = -0.85;
        targetFov = 42;
      } else if (phase === 'flight') {
        var followZ = clamp(bz + 7.6, 9.2, lastSpotZ + 8.4);
        targetCamX = lerp(lastSpotX * 0.72, clamp(bx * 0.48, -4.2, 4.2), 0.5);
        targetCamY = lerp(2.45, 3.25, clamp(bz / max(1, lastSpotZ), 0, 1));
        targetCamZ = followZ;
        targetLookX = clamp(bx * 0.42, -3.4, 3.4);
        targetLookY = clamp(by * 0.36 + 0.82, 0.75, 2.05);
        targetLookZ = clamp(bz * 0.24, -0.8, 2.8);
        targetFov = 37;
      } else {
        var aimYaw = (simState.aim && simState.aim.yaw) || 0;
        var aimLoft = (simState.aim && simState.aim.loft != null) ? simState.aim.loft : 1.2;
        targetCamX = lastSpotX * 0.92 + aimYaw * 0.06;
        targetCamY = 3.25;
        targetCamZ = lastSpotZ + 8.4;
        targetLookX = lastSpotX * 0.25 + aimYaw * 0.14;
        targetLookY = 0.68 + (aimLoft - 1.2) * 0.08;
        targetLookZ = 2.2;
        targetFov = 38;
      }

      if (camSnap) {
        camPos.set(targetCamX, targetCamY, targetCamZ);
        camLook.set(targetLookX, targetLookY, targetLookZ);
        camera.fov = targetFov;
        camera.updateProjectionMatrix();
        camSnap = false;
      } else {
        var camSpd = (phase === 'flight' || phase === 'celebrate') ? 6.5 : 8.5;
        camPos.x = damp(camPos.x, targetCamX, camSpd, stepDt);
        camPos.y = damp(camPos.y, targetCamY, camSpd, stepDt);
        camPos.z = damp(camPos.z, targetCamZ, camSpd, stepDt);
        camLook.x = damp(camLook.x, targetLookX, camSpd + 2, stepDt);
        camLook.y = damp(camLook.y, targetLookY, camSpd + 2, stepDt);
        camLook.z = damp(camLook.z, targetLookZ, camSpd + 2, stepDt);
        if (abs(camera.fov - targetFov) > 0.05) {
          camera.fov = damp(camera.fov, targetFov, 5.5, stepDt);
          camera.updateProjectionMatrix();
        }
      }

      var shX = 0, shY = 0;
      if (shakeTrauma > 0) {
        if (reduced) {
          shakeTrauma = 0;
        } else {
          shakeTrauma = max(0, shakeTrauma - stepDt * 2.8);
          var shP = shakeTrauma * shakeTrauma * 0.24;
          shX = sin(animTime * 67) * shP;
          shY = cos(animTime * 59) * shP;
        }
      }

      camera.position.set(camPos.x + shX, camPos.y + shY, camPos.z);
      camera.lookAt(camLook.x, camLook.y, camLook.z);
      camera.updateMatrixWorld();

      renderer.render(scene, camera);
      drawCount++;
      if (pacer) pacer.markDrawn();
    }

    function projectToScreen(x, y, z) {
      var rect = canvas.getBoundingClientRect ? canvas.getBoundingClientRect() : null;
      var rw = (rect && rect.width) || canvas.clientWidth || W.innerWidth || 1280;
      var rh = (rect && rect.height) || canvas.clientHeight || W.innerHeight || 720;
      var rl = (rect && rect.left) || 0;
      var rt = (rect && rect.top) || 0;

      _v1.set(x, y, z).sub(camera.position);
      camera.getWorldDirection(_v2);
      var inFront = _v1.dot(_v2) > 0.1;

      _projVec.set(x, y, z).project(camera);
      var sx = rl + (_projVec.x * 0.5 + 0.5) * rw;
      var sy = rt + (-_projVec.y * 0.5 + 0.5) * rh;
      var vis = inFront && _projVec.x >= -1.15 && _projVec.x <= 1.15 && _projVec.y >= -1.15 && _projVec.y <= 1.15;
      return { x: sx, y: sy, visible: vis };
    }

    function screenRayToGoal(clientX, clientY) {
      var rect = canvas.getBoundingClientRect ? canvas.getBoundingClientRect() : null;
      var rw = (rect && rect.width) || canvas.clientWidth || W.innerWidth || 1280;
      var rh = (rect && rect.height) || canvas.clientHeight || W.innerHeight || 720;
      var rl = (rect && rect.left) || 0;
      var rt = (rect && rect.top) || 0;

      var ndcX = clamp(((clientX - rl) / max(1, rw)) * 2 - 1, -1, 1);
      var ndcY = clamp(-((clientY - rt) / max(1, rh)) * 2 + 1, -1, 1);

      camera.updateMatrixWorld();
      _rayOrig.setFromMatrixPosition(camera.matrixWorld);
      _rayDir.set(ndcX, ndcY, 0.5).unproject(camera).sub(_rayOrig).normalize();

      var hitX, hitY;
      if (_rayDir.z < -0.001) {
        var t = -_rayOrig.z / _rayDir.z;
        hitX = _rayOrig.x + _rayDir.x * t;
        hitY = _rayOrig.y + _rayDir.y * t;
      } else {
        hitX = ndcX * 4.6;
        hitY = (ndcY * 0.5 + 0.5) * 3.0 + 0.2;
      }
      return {
        yaw: clamp(hitX, -4.6, 4.6),
        loft: clamp(hitY, 0.2, 3.2)
      };
    }

    function reset() {
      activeParts = 0;
      activeStars = 0;
      trailCount = 0;
      trailSampleAcc = 0;
      shakeTrauma = 0;
      goalShudder = 0;
      localSquash = 0;
      crowdCheerTimer = 0;
      restoreThemeAdColors();
      localNetHit.active = false;
      localNetHit.age = 0;
      camSnap = true;
      wallHitFlash.fill(0);

      setInstCount(partMesh, 0);
      setInstCount(starVfxMesh, 0);
      setInstCount(trailMesh, 0);
      setInstCount(arcMesh, 0);
      setInstCount(coinInstMesh, 0);
      setInstCount(wallStillInst, 0);
      setInstCount(wallJumpInst, 0);
      setInstCount(wallSlideInst, 0);
      setInstCount(wallShieldInst, 0);
      setInstCount(wallDizzyInst, 0);
      setInstCount(targetGoldInst, 0);
      setInstCount(targetCyanInst, 0);
      reticleGroup.visible = false;
      auraMesh.visible = false;
      if (windRibbonMesh) windRibbonMesh.visible = false;
      goalGroup.position.set(0, 0, 0);
      goalGroup.rotation.set(0, 0, 0);

      for (var i = 0; i < RING_CAP; i++) {
        shockRings[i].life = 0;
        shockRings[i].mesh.visible = false;
      }
      if (netDirty) {
        netPos.set(netBasePos);
        Kit.webgl.uploadRange(netGeo.attributes.position, netPos.length);
        netDirty = false;
      }
      if (shadows) shadows.clear();
    }

    function onWindowResize() { resize(); }
    W.addEventListener('resize', onWindowResize);

    var disposed = false;
    function dispose() {
      if (disposed) return;
      disposed = true;
      W.removeEventListener('resize', onWindowResize);
      if (ctxWatch) ctxWatch.detach();
      if (pacer) pacer.dispose();
      if (shadows) shadows.dispose();
      for (var i = 0; i < disposablesGeo.length; i++) {
        if (disposablesGeo[i] && disposablesGeo[i].dispose) disposablesGeo[i].dispose();
      }
      for (var j = 0; j < disposablesMat.length; j++) {
        if (disposablesMat[j] && disposablesMat[j].dispose) disposablesMat[j].dispose();
      }
      if (skyTex && skyTex.dispose) skyTex.dispose();
      if (renderer && renderer.dispose) renderer.dispose();
    }

    setTheme(opts.theme || 'school');
    setBallSkin(opts.ballSkin || 'classic');
    resize();

    return {
      renderer: renderer,
      scene: scene,
      camera: camera,
      software: isSoftware,
      maxDpr: 1.25,
      drawCount: function () { return drawCount; },
      pacerActive: function () { return !!(pacer && pacer.active); },
      lightMode: function () { return lightMode; },
      setTheme: setTheme,
      setBallSkin: setBallSkin,
      setLightMode: setLightMode,
      triggerEvent: triggerEvent,
      render: render,
      projectToScreen: projectToScreen,
      screenRayToGoal: screenRayToGoal,
      resize: resize,
      reset: reset,
      dispose: dispose
    };
  }

  W.FreeKickRenderer = { create: create };
})();

/* منحدر النيون — the neon slope in Three.js (instanced, unlit, no shadows), the ball and its
 * trail, the screens, input (arrows and Space, or holding a side of the screen and tapping its
 * middle), sounds, saves and play statistics around the pure rules (engine.js). Kit.dda sets
 * the speed and how busy the slope is at every start. */
(function () {
  'use strict';
  var Kit = window.Kit, NS = window.NS, THREE = window.THREE, J = Kit.juice;
  var $ = function (id) { return document.getElementById(id); };
  function LTR(v) { return '\u2066' + v + '\u2069'; }
  function hex(c) { return '#' + c.toString(16).padStart(6, '0'); }
  var canvas = $('gl'), TW = NS.TW, TL = NS.TL, COLS = NS.COLS, PER = NS.PER, R = NS.R, HALF = NS.HALF, SLOPE = 0.16;
  var AHEAD = 66, BEHIND = 4;
  Kit.muteButton();

  /* ------------------------------------------------------------ saves */
  var store = Kit.store('neon-slope');
  var saveStatus = Kit.saveStatus({ retry: persist });
  var save = NS.loadSave(store.get('save', null));
  var fresh = Kit.period.isFresh(store.get('lastTs', 0));
  function persist() {
    if (store.set('save', save) === false) { saveStatus.failed(); return false; }
    store.set('lastTs', Math.max(Date.now(), Kit.period.start || 0));
    saveStatus.saved();
    return true;
  }
  var dda = Kit.dda('neon-slope', { id: 'main', start: 0.3, target: 0.7 });
  var ddaRun = Kit.dda('neon-slope', { id: 'endless', start: 0.3, target: 0.6 });

  /* ------------------------------------------------------------ renderer */
  var dirty = true, renderer = null;
  var gfx = Kit.gfx('neon-slope', { apply: function () { resize(); } });
  var wgl = Kit.webgl.createRenderer(canvas, { gfx: gfx, softRatio: 0.65, alpha: false, noGL: { hide: 'title', callFail: true } });
  if (!wgl) return;
  renderer = wgl.renderer;
  var pace = Kit.webgl.pacer(renderer, { software: wgl.software });
  var scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(62, 16 / 9, 0.1, 300);
  scene.fog = new THREE.Fog(0x2a0a4a, 60, 150);
  function resize() {
    if (!renderer) return;
    var w = Math.max(1, window.innerWidth), h = Math.max(1, window.innerHeight);
    renderer.setPixelRatio(Kit.webgl.pixelRatio({ gfx: gfx, software: wgl.software, softRatio: 0.65 }));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    baseFov = w / h < 1.4 ? 74 : 62;
    camera.fov = baseFov;
    camera.updateProjectionMatrix();
    dirty = true;
  }
  var baseFov = 62;
  window.addEventListener('resize', resize);
  resize();
  Kit.webgl.watchContext(canvas, { onRestored: function () { dirty = true; } });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { dirty = true; });

  /* ------------------------------------------------------------ textures (drawn once) */
  function tex(w, h, draw, rep) {
    var cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    draw(cv.getContext('2d'), w, h);
    var t = new THREE.CanvasTexture(cv);
    if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 2;
    return t;
  }
  // a tile: dark glass with a bright rim; the instance colour tints the rim
  var tileTex = tex(64, 64, function (c, w, h) {
    c.fillStyle = '#181040'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#ffffff'; c.fillRect(0, 0, w, 5); c.fillRect(0, h - 5, w, 5); c.fillRect(0, 0, 5, h); c.fillRect(w - 5, 0, 5, h);
    c.fillStyle = '#4a4488'; c.fillRect(14, 30, w - 28, 3); c.fillRect(30, 14, 3, h - 28);
  });
  var blockTex = tex(64, 64, function (c, w, h) {
    c.fillStyle = '#7a0016'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#ff2b4a'; c.fillRect(0, 0, w, 7); c.fillRect(0, h - 7, w, 7); c.fillRect(0, 0, 7, h); c.fillRect(w - 7, 0, 7, h);
    c.fillStyle = '#ffc2cc'; c.fillRect(3, 3, w - 6, 2);
    c.fillStyle = '#ff5a70'; for (var i = 0; i < 3; i++) c.fillRect(14, 18 + i * 12, w - 28, 4);
  });
  var arrowTex = tex(64, 64, function (c, w, h) {
    c.clearRect(0, 0, w, h);
    c.fillStyle = '#ffffff';
    for (var y = 4; y < h; y += 30) { c.beginPath(); c.moveTo(w / 2, y); c.lineTo(w - 6, y + 22); c.lineTo(w - 18, y + 22); c.lineTo(w / 2, y + 9); c.lineTo(18, y + 22); c.lineTo(6, y + 22); c.closePath(); c.fill(); }
  });
  var checkTex = tex(64, 16, function (c, w, h) {
    for (var x = 0; x < w; x += 8) for (var y = 0; y < h; y += 8) { c.fillStyle = ((x + y) / 8) % 2 ? '#ffffff' : '#16123a'; c.fillRect(x, y, 8, 8); }
  });
  var ballTex = tex(64, 32, function (c, w, h) {
    c.fillStyle = '#ffffff'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#7f88b8'; c.fillRect(0, h / 2 - 3, w, 6);
    for (var x = 0; x < w; x += 16) c.fillRect(x, 0, 4, h);
  });
  var glowTex = tex(64, 64, function (c, w, h) {
    var g = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(255,255,255,0.95)'); g.addColorStop(0.3, 'rgba(255,255,255,0.4)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
  });
  var gridTex = tex(128, 128, function (c, w, h) {
    c.fillStyle = '#000000'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#ffffff'; c.fillRect(0, 0, w, 3); c.fillRect(0, 0, 3, h);
  }, true);
  var sunTex = tex(256, 256, function (c, w, h) {
    var g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#fff6a8'); g.addColorStop(0.5, '#ffffff'); g.addColorStop(1, '#ffffff');
    c.fillStyle = g; c.beginPath(); c.arc(w / 2, h / 2, w / 2 - 2, 0, Math.PI * 2); c.fill();
    c.globalCompositeOperation = 'destination-out';
    for (var i = 0; i < 6; i++) { var y = h * 0.55 + i * 18; c.fillRect(0, y, w, 4 + i * 2); }
  });
  var skyCv = document.createElement('canvas'); skyCv.width = 4; skyCv.height = 256;
  var skyTex = new THREE.CanvasTexture(skyCv);
  scene.background = skyTex;

  /* ------------------------------------------------------------ the world */
  // The slope lies in a group tilted downhill: x sideways, y up, z = -distance.
  var course = new THREE.Group();
  course.rotation.x = -SLOPE;
  scene.add(course);
  var M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S3 = new THREE.Vector3(), C = new THREE.Color();
  function pool(geo, mat, n, colors) {
    var m = new THREE.InstancedMesh(geo, mat, n);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    if (colors) { m.setColorAt(0, new THREE.Color(0xffffff)); m.instanceColor.setUsage(THREE.DynamicDrawUsage); }
    m.count = 0; m.frustumCulled = false;
    course.add(m);
    return m;
  }
  function put(m, i, x, y, z, sx, sy, sz, rx, ry, rz) {
    P.set(x, y, z); S3.set(sx, sy, sz); E.set(rx || 0, ry || 0, rz || 0); Q.setFromEuler(E);
    M4.compose(P, Q, S3); m.setMatrixAt(i, M4);
  }
  function done(m, n) { Kit.webgl.shrinkCount(m, n); if (m.instanceColor && n) m.instanceColor.needsUpdate = true; }
  var basic = function (o) { return new THREE.MeshBasicMaterial(o); };
  var tiles = pool(new THREE.BoxGeometry(TW * 0.96, 0.3, TL * 0.96), basic({ map: tileTex }), COLS * (AHEAD + BEHIND + 2), true);
  var tall = pool(new THREE.BoxGeometry(TW * 0.86, NS.TALL_H, TL * 0.86), basic({ map: blockTex }), 260);
  var low = pool(new THREE.BoxGeometry(TW * 0.94, NS.LOW_H, NS.HURDLE_D), basic({ map: blockTex, color: 0xffb3c0 }), 140);
  var movers = pool(new THREE.BoxGeometry(TW * 0.86, NS.TALL_H, TL * 0.86), basic({ map: blockTex, color: 0xffd0ff }), 16);
  var gemMat = basic({ color: 0x7ff6ff }), gems = pool(new THREE.OctahedronGeometry(0.34), gemMat, 220);
  var bigs = pool(new THREE.OctahedronGeometry(0.62), basic({ color: 0xffe14d }), 4);
  var bigHalo = pool(new THREE.TorusGeometry(0.95, 0.07, 6, 24), basic({ color: 0xffe14d, transparent: true, opacity: 0.7, fog: false }), 4);
  var arrows = pool(new THREE.PlaneGeometry(TW * 0.9, TL * 0.9), basic({ map: arrowTex, color: 0xffd23f, transparent: true, depthWrite: false }), 60);
  // a ramp: a wedge rising toward the gap
  var wedge = new THREE.BufferGeometry();
  (function () {
    var w = TW * 0.47, l = TL * 0.48, hgt = 0.7;
    var v = [-w, 0, l, w, 0, l, w, hgt, -l, -w, 0, l, w, hgt, -l, -w, hgt, -l, -w, 0, -l, -w, hgt, -l, w, hgt, -l, -w, 0, -l, w, hgt, -l, w, 0, -l,
      -w, 0, l, -w, hgt, -l, -w, 0, -l, w, 0, l, w, 0, -l, w, hgt, -l];
    wedge.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    var uv = []; for (var i = 0; i < v.length / 3; i++) uv.push((i % 3) / 2, i % 2);
    wedge.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  })();
  var ramps = pool(wedge, basic({ map: arrowTex, color: 0xffb020, side: THREE.DoubleSide }), 40);
  var poles = pool(new THREE.BoxGeometry(0.22, 3.4, 0.22), basic({ color: 0xff2bd6 }), 60);
  var gateParts = pool(new THREE.BoxGeometry(1, 1, 1), basic({ color: 0x7dff3a }), 18, true);
  var beams = [], beamMat = [];
  for (var bI = 0; bI < 6; bI++) {
    var mat = basic({ color: 0xff2b4a, transparent: true, opacity: 1, depthWrite: false });
    var beam = new THREE.Mesh(new THREE.BoxGeometry(HALF * 2 + 0.6, 0.16, 0.16), mat);
    beam.visible = false; course.add(beam); beams.push(beam); beamMat.push(mat);
  }
  var emitters = pool(new THREE.BoxGeometry(0.4, 1.1, 0.4), basic({ color: 0x3a1030 }), 12);
  var shields = [];
  for (var sI = 0; sI < 2; sI++) {
    var sh = new THREE.Mesh(new THREE.SphereGeometry(0.6, 16, 10), basic({ color: 0x7dff3a, transparent: true, opacity: 0.45, depthWrite: false }));
    sh.visible = false; course.add(sh); shields.push(sh);
  }
  // the grid far below, the side poles and the sun
  var grid = new THREE.Mesh(new THREE.PlaneGeometry(260, 360), basic({ map: gridTex, color: 0xff2bd6, transparent: true, opacity: 0.55 }));
  gridTex.repeat.set(260 / 8, 360 / 8);
  grid.rotation.x = -Math.PI / 2;
  course.add(grid);
  var sun = new THREE.Sprite(new THREE.SpriteMaterial({ map: sunTex, color: 0xff5fa8, fog: false, depthWrite: false }));
  sun.scale.set(70, 70, 1);
  scene.add(sun);
  // the ball, its glow, its shield, its trail and sparks
  var ballMat = basic({ map: ballTex, color: 0x19e6ff });
  var ball = new THREE.Mesh(new THREE.SphereGeometry(R, 24, 16), ballMat);
  course.add(ball);
  var glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0x19e6ff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  glow.scale.set(2.6, 2.6, 1);
  course.add(glow);
  var bubble = new THREE.Mesh(new THREE.SphereGeometry(R * 1.7, 16, 12), basic({ color: 0x7dff3a, transparent: true, opacity: 0.25, depthWrite: false }));
  course.add(bubble);
  var trail = pool(new THREE.SphereGeometry(R * 0.7, 10, 8), basic({ color: 0x19e6ff, transparent: true, opacity: 0.35, depthWrite: false }), 12);
  var SPARKS = 140, sparks = [];
  var sparkMesh = pool(new THREE.OctahedronGeometry(0.07), basic({ color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), SPARKS, true);

  /* ------------------------------------------------------------ zones */
  var zoneNow = -1;
  function dressZone(z) {
    if (z === zoneNow) return;
    zoneNow = z;
    var Z = NS.ZONES[z];
    var cx = skyCv.getContext('2d'), g = cx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, hex(Z.top)); g.addColorStop(0.5, hex(Z.sky)); g.addColorStop(0.58, hex(Z.sun)); g.addColorStop(0.66, hex(Z.sky)); g.addColorStop(1, hex(Z.top));
    cx.fillStyle = g; cx.fillRect(0, 0, 4, 256);
    skyTex.needsUpdate = true;
    scene.fog.color.setHex(Z.sky);
    grid.material.color.setHex(Z.grid);
    poles.material.color.setHex(Z.c);
    sun.material.color.setHex(Z.sun);
    document.body.style.setProperty('--zc', hex(Z.c));
    built = -1;
  }

  /* ------------------------------------------------------------ building what is in sight */
  var built = -1, builtRun = null;
  function buildCourse(st, i0) {
    built = i0; builtRun = st;
    var Z = NS.ZONES[NS.zoneAt ? NS.zoneAt(st) : 0] || NS.ZONES[0];
    var nt = 0, nb = 0, nl = 0, na = 0, nr = 0, np = 0, ng = 0, ne = 0, nbeam = 0;
    var rim = new THREE.Color(Z.c), dim = new THREE.Color(Z.c).multiplyScalar(0.6);
    for (var i = Math.max(0, i0); i < i0 + AHEAD + BEHIND; i++) {
      var r = NS.rowAt(st, i);
      if (!r) break;
      var z = -(i * TL + TL / 2);
      if (!r.hole) for (var c = 0; c < COLS; c++) {
        if (!((r.m >> c) & 1)) continue;
        put(tiles, nt, NS.colX(c), -0.15, z, 1, 1, 1);
        tiles.setColorAt(nt++, (i + c) % 2 ? rim : dim);
      }
      for (var k = 0; k < r.bl.length; k++) {
        var q = r.bl[k], x = NS.colX(q.c);
        if (q.low) put(low, nl++, x, NS.LOW_H / 2, z, 1, 1, 1);
        else put(tall, nb++, x, q.h / 2, z, 1, q.h / NS.TALL_H, 1);
      }
      for (c = 0; c < COLS; c++) {
        if ((r.boost >> c) & 1) put(arrows, na++, NS.colX(c), 0.02, z, 1, 1, 1, -Math.PI / 2);
        if ((r.ramp >> c) & 1) put(ramps, nr++, NS.colX(c), 0, z, 1, 1, 1);
      }
      if (i % 4 === 0) { put(poles, np++, -HALF - 1.0, 1.7, z, 1, 1, 1); put(poles, np++, HALF + 1.0, 1.7, z, 1, 1, 1); }
      if (r.gate) {
        var col = r.gate === 2 ? 0xffe14d : 0x7dff3a;
        C.setHex(col);
        put(gateParts, ng, -HALF - 0.4, 2.2, z, 0.35, 4.4, 0.35); gateParts.setColorAt(ng++, C);
        put(gateParts, ng, HALF + 0.4, 2.2, z, 0.35, 4.4, 0.35); gateParts.setColorAt(ng++, C);
        put(gateParts, ng, 0, 4.4, z, HALF * 2 + 1.2, 0.4, 0.35); gateParts.setColorAt(ng++, C);
      }
      if (r.lz && nbeam < beams.length) {
        beams[nbeam].position.set(0, 0.45, z); beams[nbeam].userData.lz = r.lz; beams[nbeam].visible = true; nbeam++;
        put(emitters, ne++, -HALF - 0.35, 0.55, z, 1, 1, 1); put(emitters, ne++, HALF + 0.35, 0.55, z, 1, 1, 1);
      }
    }
    for (var b = nbeam; b < beams.length; b++) beams[b].visible = false;
    done(tiles, nt); done(tall, nb); done(low, nl); done(arrows, na); done(ramps, nr); done(poles, np); done(gateParts, ng); done(emitters, ne);
  }
  // Every frame: the moving blocks, spinning gems and crystals, blinking lasers, shields.
  function drawMoving(st, t) {
    var i0 = Math.max(0, Math.floor(st.d / TL) - BEHIND), nm = 0, ng = 0, nb = 0, ns = 0, spin = t * 2.4;
    for (var i = i0; i < i0 + AHEAD; i++) {
      var r = NS.rowAt(st, i);
      if (!r) break;
      var z = -(i * TL + TL / 2), took = st.took[i] || 0;
      if (r.mv && nm < 16) put(movers, nm++, NS.colX(NS.moverCol(r.mv, st.t)), NS.TALL_H / 2, z, 1, 1, 1);
      if (r.gem) for (var c = 0; c < COLS; c++) if (((r.gem >> c) & 1) && !((took >> c) & 1) && ng < 220) put(gems, ng++, NS.colX(c), 0.75 + Math.sin(spin + i) * 0.08, z, 1, 1.3, 1, 0, spin, 0);
      for (var a = 0; a < r.air.length; a++) if (!((took >> (8 + a)) & 1) && ng < 220) put(gems, ng++, NS.colX(r.air[a].c), r.air[a].y, z, 1.15, 1.5, 1.15, 0, spin, 0);
      if (r.big >= 0 && !((took >> 12) & 1) && nb < 4) {
        put(bigs, nb, NS.colX(r.big), 1.1, z, 1, 1.45, 1, 0, spin * 0.7, 0);
        put(bigHalo, nb++, NS.colX(r.big), 1.1, z, 1, 1, 1, 0, spin * 0.5, 0);
      }
      if (r.shield >= 0 && !((took >> 13) & 1) && ns < shields.length) { shields[ns].position.set(NS.colX(r.shield), 0.9 + Math.sin(spin) * 0.1, z); shields[ns++].visible = true; }
    }
    for (var s = ns; s < shields.length; s++) shields[s].visible = false;
    done(movers, nm); done(gems, ng); done(bigs, nb); done(bigHalo, nb);
    for (var b = 0; b < beams.length; b++) {
      var bm = beams[b];
      if (!bm.visible) continue;
      var lz = bm.userData.lz, on = NS.laserOn(lz, st.t), warn = NS.laserWarn(lz, st.t);
      beamMat[b].opacity = on ? 1 : warn ? (Math.floor(st.t * 18) % 2 ? 0.7 : 0.15) : 0.1;
      bm.scale.y = on ? 1 : 0.5;
    }
  }

  /* ------------------------------------------------------------ sparks */
  function burst(x, y, z, color, n, speed) {
    if (Kit.motion.reduced()) return;
    C.setHex(color);
    for (var i = 0; i < n; i++) {
      if (sparks.length >= SPARKS) sparks.shift();
      var a = Math.random() * Math.PI * 2, u = Math.random() * 2 - 1, s = (speed || 6) * (0.4 + Math.random() * 0.8);
      sparks.push({ x: x, y: y, z: z, vx: Math.cos(a) * s * Math.sqrt(1 - u * u), vy: Math.abs(u) * s + 2, vz: Math.sin(a) * s * Math.sqrt(1 - u * u), life: 0.6 + Math.random() * 0.5, r: C.r, g: C.g, b: C.b });
    }
  }
  function stepSparks(dt) {
    for (var i = sparks.length - 1; i >= 0; i--) {
      var p = sparks[i];
      p.life -= dt;
      if (p.life <= 0) { sparks.splice(i, 1); continue; }
      p.vy -= 14 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    }
  }
  function drawSparks() {
    for (var i = 0; i < sparks.length; i++) {
      var p = sparks[i], f = Math.min(1, p.life * 2);
      put(sparkMesh, i, p.x, p.y, p.z, f + 0.3, f + 0.3, f + 0.3, p.life * 6, p.life * 4, 0);
      C.setRGB(p.r * f, p.g * f, p.b * f); sparkMesh.setColorAt(i, C);
    }
    done(sparkMesh, sparks.length);
  }

  /* ------------------------------------------------------------ state */
  var mode = 'title', kind = 'slope', idx = 0, run = null, demo = null, settled = null, roundOpen = false, god = false;
  var steerKeys = 0, holdL = false, holdR = false, pointers = {}, coach = 0, hintFor = '', hintT = 0, jumpHintSeen = false;
  var camX = 0, camY = 3.4, roll = 0, shakeT = 0, clock = 0, trailPts = [], lastHud = '', overIn = 0, cardT = 0;
  var touchSeen = false;

  function shortId(i) { return (Math.floor(i / PER) + 1) + '-' + (i % PER + 1); }
  function zoneName(i) { return NS.ZONES[Math.floor(i / PER)].name; }
  function nextSlope() {
    if (fresh) return 0;
    var open = NS.unlocked(save);
    for (var i = 0; i <= open; i++) if (!save.stars[i]) return i;
    return open;
  }
  function say(t) { $('live').textContent = t; }

  /* ------------------------------------------------------------ screens */
  var SCREENS = { title: 'title', map: 'map', balls: 'balls', paused: 'pause', over: 'over' };
  function setMode(m) {
    mode = m;
    cardT = 0;
    document.body.dataset.mode = m;
    for (var k in SCREENS) $(SCREENS[k]).hidden = k !== m;
    $('hud').hidden = !(m === 'play' || m === 'paused');
    $('btnPause').hidden = m !== 'play';
    $('btnJump').hidden = !(m === 'play' && touchSeen);
    if (m === 'title') paintTitle();
    if (m === 'map') paintMap();
    if (m === 'balls') paintBalls();
    if (m === 'play') { try { canvas.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
    holdL = holdR = false; pointers = {};
    dirty = true;
  }
  function ballColor() { var b = NS.BALLS.filter(function (x) { return x.id === save.ball; })[0] || NS.BALLS[0]; return b.c; }
  function newBall() { var t = NS.totalStars(save), seen = store.get('ballsSeen', 0); return NS.BALLS.some(function (b) { return b.need > seen && b.need <= t; }); }
  function paintTitle() {
    var n = nextSlope();
    $('playLabel').textContent = 'المنحدر ' + LTR(shortId(n));
    $('titleStars').textContent = NS.totalStars(save) + '⭐';
    var open = NS.endlessOpen(save);
    $('btnEndless').disabled = !open;
    $('titleBest').textContent = open ? (save.best ? LTR(save.best) : 'جديد!') : '🔒 ' + LTR('1-3');
    $('ballNew').hidden = !newBall();
  }
  function paintMap() {
    var open = NS.unlocked(save), html = '';
    $('mapStars').textContent = NS.totalStars(save) + '⭐';
    NS.ZONES.forEach(function (Z, zi) {
      html += '<div class="world" style="--zc:' + hex(Z.c) + '"><h3>' + Z.name + '</h3><div class="lv">';
      for (var j = 0; j < PER; j++) {
        var i = zi * PER + j, n = save.stars[i], lock = i > open;
        html += '<button type="button" class="lvl' + (i === idx ? ' cur' : '') + '" data-slope="' + i + '"' + (lock ? ' disabled aria-label="مقفل"' : ' aria-label="المنحدر ' + shortId(i) + '"') +
          '><span dir="ltr">' + (lock ? '🔒' : shortId(i)) + '</span><small dir="ltr">' + (lock ? '' : '★★★'.slice(0, n) + '☆☆☆'.slice(0, 3 - n)) + '</small></button>';
      }
      html += '</div></div>';
    });
    $('zones').innerHTML = html;
  }
  function paintBalls() {
    var t = NS.totalStars(save), html = '';
    store.set('ballsSeen', t);
    $('ballStars').textContent = t + '⭐';
    NS.BALLS.forEach(function (b) {
      var open = t >= b.need;
      html += '<button type="button" class="skin' + (save.ball === b.id ? ' on' : '') + '" data-ball="' + b.id + '"' + (open ? '' : ' disabled') +
        ' style="color:' + hex(b.c) + '"><i style="background:' + hex(b.c) + '"></i><span style="color:#fff">' + (open ? (save.ball === b.id ? '✓' : 'اختر') : '🔒 ' + LTR(b.need + '⭐')) + '</span></button>';
    });
    $('ballList').innerHTML = html;
  }

  /* ------------------------------------------------------------ a run */
  function start(i, k) {
    closeRound();
    kind = k || 'slope';
    if (kind === 'slope') idx = Kit.clamp(i, 0, NS.COUNT - 1);
    var seed = (Date.now() ^ Math.floor(Math.random() * 1e9)) >>> 0;
    run = kind === 'endless' ? NS.create(NS.ENDLESS, ddaRun.level, seed) : NS.create(NS.SLOPES[idx], dda.level, seed);
    run.god = god;
    settled = null; overIn = 0; sparks.length = 0; trailPts.length = 0; shakeT = 0; lastHud = '';
    camX = run.x * 0.55; camY = 3.4;
    coach = kind === 'slope' && idx === 0 && !save.coach ? 1 : 0;
    if (coach) Kit.stats.tutorial('start');
    jumpHintSeen = save.jumpCoach;
    hintT = 0;
    hint(coach ? '← → وجّه الكرة' : '');
    roundOpen = true;
    Kit.stats.round(kind === 'endless' ? 'endless' : 'w' + shortId(idx));
    Kit.track.tier(kind === 'endless' ? ddaRun.tier : dda.tier);
    $('slopeName').textContent = kind === 'endless' ? 'سباق النيون ⚡' : zoneName(idx) + ' · ' + LTR(shortId(idx));
    $('prog').classList.toggle('endless', kind === 'endless');
    $('prog').hidden = kind === 'endless';
    $('scoreBox').hidden = kind !== 'endless';
    $('bigBox').hidden = kind === 'endless';
    paintMarks();
    dressZone(NS.zoneAt(run));
    ballMat.color.setHex(ballColor()); glow.material.color.setHex(ballColor()); trail.material.color.setHex(ballColor());
    built = -1;
    Kit.keys.reset();
    setMode('play');
    if (J) J.select();
    pop(kind === 'endless' ? 'انطلق! ⚡' : LTR(shortId(idx)) + ' · انطلق!', '#19e6ff');
    say(kind === 'endless' ? 'سباق النيون' : 'المنحدر ' + shortId(idx));
  }
  function paintMarks() {
    var prog = $('prog');
    Array.prototype.slice.call(prog.querySelectorAll('u')).forEach(function (u) { u.remove(); });
    if (kind !== 'slope') return;
    NS.gateMarks(run).forEach(function (f) { var u = document.createElement('u'); u.style.right = (f * 100) + '%'; prog.appendChild(u); });
  }
  function closeRound() { if (roundOpen) { roundOpen = false; Kit.stats.end('quit'); } }
  function finishRun(won) {
    if (!roundOpen) return;
    roundOpen = false;
    var r = run;
    if (kind === 'endless') {
      var score = NS.score(r);
      Kit.stats.end('end', score);
      ddaRun.result(Kit.clamp(r.d / 1500, 0, 1));
      var rec = NS.recordEndless(save, score, r.gems);
      settled = { endless: true, score: score, dist: Math.floor(r.d), gems: r.gems, combo: r.bestCombo, best: rec.newBest };
    } else {
      var stars = NS.stars(r);
      Kit.stats.end(won ? 'win' : 'lose', r.gems);
      dda.result(Kit.clamp(1 - r.crashes / 4, 0, 1));
      settled = { stars: stars, gems: r.gems, big: r.big, crashes: r.crashes, news: NS.record(save, idx, { stars: stars, big: r.big, gems: r.gems }) };
    }
    fresh = false;
    if (coach) endCoach();
    persist();
    overIn = kind === 'endless' ? 1.1 : 1.3;
  }
  function endCoach() { if (!coach) return; coach = 0; save.coach = true; Kit.stats.tutorial('done'); hint(''); persist(); }
  function showOver() {
    var s = settled, news = [];
    $('overStars').hidden = !!s.endless;
    if (s.endless) {
      $('overTitle').textContent = s.best ? 'رقم جديد! 🏆' : 'انتهى السباق! ⚡';
      $('overSub').textContent = 'سباق النيون · الأفضل ' + LTR(save.best);
      $('oALabel').textContent = 'النقاط'; $('oA').textContent = s.score;
      $('oBLabel').textContent = 'المسافة'; $('oB').textContent = s.dist + ' م';
      $('oCLabel').textContent = 'أطول سلسلة'; $('oC').textContent = s.combo;
    } else {
      $('overTitle').textContent = s.stars === 3 ? 'منحدر مثالي! 🌟' : 'وصلت! 🏁';
      $('overSub').textContent = zoneName(idx) + ' · ' + LTR(shortId(idx));
      var st = $('overStars').children;
      for (var i = 0; i < 3; i++) st[i].className = i < s.stars ? 'on' : '';
      $('oALabel').textContent = 'جواهر'; $('oA').textContent = s.gems;
      $('oBLabel').textContent = 'البلّورات'; $('oB').textContent = s.big + '/3';
      $('oCLabel').textContent = 'اصطدام'; $('oC').textContent = s.crashes;
      var n = s.news;
      if (n.endless) news.push('⚡ فُتح سباق النيون!');
      else if (n.opened > 0 && n.opened === idx + 1) news.push('🔓 فُتح المنحدر التالي');
      if (n.ball) news.push('🔮 كرة جديدة!');
      if (s.stars < 3) news.push(s.big < 3 ? '💡 البلّورات الذهبية بعيدة عن الطريق: انحرف إليها!' : '💡 النجمة الثالثة: اصطدام واحد على الأكثر');
    }
    $('overNews').textContent = news.join(' · ');
    $('overNews').hidden = !news.length;
    $('btnNext').hidden = !(kind === 'slope' && idx < NS.COUNT - 1 && NS.unlocked(save) > idx);
    setMode('over');
    if (J && s.stars) for (var k = 0; k < s.stars; k++) J.star(k);
  }
  function pause() { if (mode === 'play') { setMode('paused'); say('استراحة'); } }
  function resume() { if (mode === 'paused') setMode('play'); }
  function leave() { closeRound(); setMode(kind === 'slope' ? 'map' : 'title'); }
  Kit.lifecycle({ pause: pause, reset: function () { Kit.keys.reset(); holdL = holdR = false; pointers = {}; } });
  window.addEventListener('pagehide', pause);

  /* ------------------------------------------------------------ hints, pops, the HUD */
  function hint(t) {
    if (t === hintFor) return;
    hintFor = t;
    $('hint').textContent = t;
    $('hint').hidden = !t;
  }
  var popT = 0;
  function pop(text, color, small) {
    var el = $(small ? 'pop2' : 'pop');
    el.textContent = text;
    el.style.setProperty('--pc', color || '#19e6ff');
    el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
  }
  function flash() { var f = $('flash'); f.classList.add('on'); setTimeout(function () { f.classList.remove('on'); }, 60); }
  function paintHud() {
    var r = run;
    var key = [r.gems, r.big, r.combo, r.shield, Math.floor(r.d / 4), NS.score(r)].join(',');
    if (key === lastHud) return;
    lastHud = key;
    $('gems').textContent = r.gems;
    var m = NS.mult(r.combo);
    $('comboBox').hidden = m < 2;
    if ($('combo').textContent !== '×' + m) { $('combo').textContent = '×' + m; $('comboBox').classList.remove('hot'); void $('comboBox').offsetWidth; $('comboBox').classList.add('hot'); }
    if (kind === 'slope') {
      var h = '';
      for (var i = 0; i < 3; i++) h += '<i class="bg' + (i < r.big ? '' : ' off') + '"></i>';
      $('bigs').innerHTML = h;
      var f = NS.progress(r) * 100;
      $('progFill').style.width = f + '%';
      $('progBall').style.right = f + '%';
      Array.prototype.forEach.call($('prog').querySelectorAll('u'), function (u) { u.classList.toggle('past', parseFloat(u.style.right) <= f); });
    } else {
      $('score').textContent = NS.score(r);
      $('metres').textContent = Math.floor(r.d);
    }
    $('shieldBox').hidden = !r.shield;
  }

  /* ------------------------------------------------------------ events → juice */
  function onEvent(e) {
    var r = run, bx = r.x, by = r.y + R, bz = -r.d;
    switch (e.type) {
      case 'gem':
        burst(bx, by + 0.4, bz - 0.8, e.air ? 0xffe14d : 0x7ff6ff, e.air ? 10 : 4, 4);
        if (J) J.coin(Math.min(8, e.combo));
        Kit.track.hit();
        if (e.mult > 1 && e.combo % 8 === 0) { pop('سلسلة ×' + LTR(e.mult) + '! 🔥', '#ffe14d', true); if (J) J.streak(e.mult); }
        break;
      case 'big':
        burst(bx, by + 0.6, bz - 0.6, 0xffe14d, 40, 8);
        pop('بلّورة ' + LTR(e.n + '/3') + ' ✨', '#ffe14d');
        if (J) J.chime(2 + e.n);
        say('بلّورة ' + e.n + ' من 3');
        break;
      case 'close':
        pop('قريب جدًا! +2', '#ff8ad8', true);
        if (J) J.whoosh(0.5);
        break;
      case 'jump':
        if (J) J.jump();
        if (!jumpHintSeen) { jumpHintSeen = true; save.jumpCoach = true; hint(''); }
        break;
      case 'land': if (J) J.land(0.4); break;
      case 'ramp': if (J) J.whoosh(0.9); burst(bx, by, bz, 0xffb020, 12, 5); break;
      case 'boost': if (J) J.whoosh(1); pop('سرعة! 🚀', '#ffd23f', true); break;
      case 'gate':
        burst(bx, by + 1.5, bz - 1, 0x7dff3a, 26, 7);
        pop('نقطة حفظ ✓', '#7dff3a', true);
        if (J) J.chime(1);
        break;
      case 'shield': pop('درع! 🛡', '#7dff3a'); if (J) J.levelUp(); break;
      case 'saved': pop('الدرع أنقذك! 🛡', '#7dff3a'); if (J) J.impact(0.6); burst(bx, by, bz, 0x7dff3a, 30, 8); break;
      case 'zone': pop(NS.ZONES[e.zone].name + ' 🌈', hex(NS.ZONES[e.zone].c)); if (J) J.levelUp(); break;
      case 'crash':
        burst(e.x, e.y + R, -e.d, e.why === 'fall' ? ballColor() : 0xff2b4a, 46, 9);
        if (!Kit.motion.reduced()) shakeT = 0.5;
        flash();
        Kit.track.miss();
        if (J) { J.impact(1); J.fail(); }
        pop(e.why === 'fall' ? 'سقطت! 😵' : e.why === 'laser' ? 'ليزر! ⚡' : 'اصطدام! 💥', '#ff5a70');
        if (kind === 'slope') hint(e.why === 'fall' ? (jumpHintSeen ? 'اقفز فوق الحفر بالمسافة ⬆' : 'ابقَ على البلاط المضيء') : e.why === 'laser' ? 'اقفز فوق الليزر أو مرّ وهو مطفأ' : '');
        hintT = 2.2;
        break;
      case 'respawn': pop('من نقطة الحفظ ↺', '#19e6ff', true); break;
      case 'finish':
        burst(bx, by + 2, bz - 2, 0xffe14d, 70, 10);
        if (J) J.levelUp();
        say('وصلت!');
        finishRun(true);
        break;
      case 'over':
        say('انتهى السباق');
        finishRun(false);
        break;
    }
  }

  /* ------------------------------------------------------------ input */
  function steerNow() {
    var k = Kit.keys, l = k.anyDown(['ArrowLeft', 'KeyA']) || holdL, r = k.anyDown(['ArrowRight', 'KeyD']) || holdR;
    return (r ? 1 : 0) - (l ? 1 : 0);
  }
  function jump() {
    if (mode !== 'play' || !run) return;
    NS.jump(run);
  }
  document.addEventListener('keydown', function (e) {
    if (!Kit.isGameKeyEvent(e)) return;
    var c = e.code, enter = c === 'Enter' || c === 'NumpadEnter';
    if (c === 'Escape' || c === 'KeyP') {
      if (e.repeat) return;
      if (mode === 'play') pause(); else if (mode === 'paused') resume();
      else if (mode === 'map' || mode === 'balls') setMode('title');
      else if (mode === 'over' && c === 'Escape') setMode(kind === 'slope' ? 'map' : 'title');
      return;
    }
    if (mode === 'play') {
      if (c === 'Space' || c === 'ArrowUp' || c === 'KeyW') { e.preventDefault(); if (!e.repeat) jump(); }
      else if (c === 'KeyR' && !e.repeat) start(kind === 'endless' ? 0 : idx, kind);
      return;
    }
    if (e.repeat) return;
    if (mode === 'title' && (enter || c === 'Space')) { e.preventDefault(); start(nextSlope(), 'slope'); }
    else if (mode === 'paused' && (enter || c === 'Space')) { e.preventDefault(); resume(); }
    else if (mode === 'paused' && c === 'KeyR') start(kind === 'endless' ? 0 : idx, kind);
    else if (mode === 'over' && cardT > 0.5) {
      if (c === 'KeyR') start(kind === 'endless' ? 0 : idx, kind);
      else if (enter || c === 'Space') { e.preventDefault(); if (!$('btnNext').hidden) start(idx + 1, 'slope'); else start(kind === 'endless' ? 0 : idx, kind); }
    }
  });
  // The mouse or a finger: hold the left or right part of the screen to steer, tap the middle to jump.
  function sideOf(e) { var f = e.clientX / Math.max(1, window.innerWidth); return f < 0.36 ? -1 : f > 0.64 ? 1 : 0; }
  function refreshHold() { holdL = holdR = false; for (var k in pointers) { if (pointers[k] < 0) holdL = true; if (pointers[k] > 0) holdR = true; } }
  canvas.addEventListener('pointerdown', function (e) {
    if (mode !== 'play') return;
    if (e.pointerType === 'touch' && !touchSeen) { touchSeen = true; $('btnJump').hidden = false; }
    var s = sideOf(e);
    if (s === 0) { jump(); return; }
    pointers[e.pointerId] = s; refreshHold();
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  });
  function lift(e) { delete pointers[e.pointerId]; refreshHold(); }
  canvas.addEventListener('pointerup', lift);
  canvas.addEventListener('pointercancel', lift);
  canvas.addEventListener('pointermove', function (e) { if (pointers[e.pointerId] != null) { var s = sideOf(e); if (s) { pointers[e.pointerId] = s; refreshHold(); } } });
  $('btnJump').addEventListener('pointerdown', function (e) { e.preventDefault(); jump(); });

  $('btnPlay').addEventListener('click', function () { start(nextSlope(), 'slope'); });
  $('btnEndless').addEventListener('click', function () { if (NS.endlessOpen(save)) start(0, 'endless'); });
  $('btnMap').addEventListener('click', function () { if (J) J.tap(); setMode('map'); });
  $('btnBalls').addEventListener('click', function () { if (J) J.tap(); setMode('balls'); });
  $('mapBack').addEventListener('click', function () { setMode('title'); });
  $('ballsBack').addEventListener('click', function () { setMode('title'); });
  $('btnPause').addEventListener('click', pause);
  $('btnResume').addEventListener('click', resume);
  $('btnRestart').addEventListener('click', function () { start(kind === 'endless' ? 0 : idx, kind); });
  $('btnMenu').addEventListener('click', leave);
  $('btnAgain').addEventListener('click', function () { start(kind === 'endless' ? 0 : idx, kind); });
  $('btnNext').addEventListener('click', function () { start(idx + 1, 'slope'); });
  $('overMap').addEventListener('click', function () { setMode(kind === 'slope' ? 'map' : 'title'); });
  $('zones').addEventListener('click', function (e) { var b = e.target.closest('[data-slope]'); if (b && !b.disabled) start(Number(b.dataset.slope), 'slope'); });
  $('ballList').addEventListener('click', function (e) {
    var b = e.target.closest('[data-ball]');
    if (!b || b.disabled) return;
    save.ball = b.dataset.ball; persist();
    if (J) J.pop(0.6);
    paintBalls();
    ballMat.color.setHex(ballColor()); glow.material.color.setHex(ballColor());
    dirty = true;
  });

  /* ------------------------------------------------------------ the coach */
  // 1: steer (until the ball has been steered); 2: pick up gems; and on the first slope with
  // jumps, a hint when something to jump comes on the path.
  function coachStep(st, dt) {
    if (hintT > 0) { hintT -= dt; if (hintT <= 0) hint(''); return; }
    if (coach === 1) { hint('← → وجّه الكرة'); if (st.steer) coach = 2; return; }
    if (coach === 2) { hint('اجمع الجواهر 💎 واحدة بعد واحدة'); if (st.gems >= 4) endCoach(); return; }
    if (!jumpHintSeen && st.grounded) {
      var i = Math.floor(st.d / TL), near = false;
      for (var k = i + 1; k < i + 8; k++) {
        var r = NS.rowAt(st, k);
        if (r && (r.hole || r.lz || r.bl.some(function (q) { return q.low; }))) { near = true; break; }
      }
      hint(near ? '⬆ اقفز بالمسافة (أو انقر وسط الشاشة)!' : '');
    } else if (hintFor && !hintT) hint('');
  }

  /* ------------------------------------------------------------ the demo on the title */
  function botSteer(st) {
    var i = Math.floor(st.d / TL), look = Math.max(1, Math.round(st.vz * 0.16 / TL)), dx = NS.colX(NS.pathAt(st, i + look)) - st.x;
    NS.steer(st, Math.abs(dx) < 0.15 ? 0 : dx);
    for (var k = i; k <= i + 3; k++) {
      var r = NS.rowAt(st, k), zc = k * TL + TL / 2;
      if (!r || zc < st.d) continue;
      if (r.ramp) break;
      if ((r.hole || r.lz || r.bl.some(function (q) { return q.low; })) && zc - st.d < st.vz * 0.2 + 1) { NS.jump(st); break; }
    }
  }
  function stepDemo(dt) {
    if (!demo || demo.done || demo.over || demo.d > 600) { demo = NS.create(NS.SLOPES[3], 0.3, 7); demo.god = true; }
    botSteer(demo);
    NS.step(demo, dt);
    demo.ev.length = 0;
    follow(demo, dt);
  }

  /* ------------------------------------------------------------ the loop */
  function follow(st, dt) {
    var k = Math.min(1, dt * 6.5);
    camX += (st.x * 0.55 - camX) * k;
    camY += (Math.max(0, st.y) * 0.4 + 3.4 - camY) * Math.min(1, dt * 5);
    roll -= (st.vz * dt) / R;
    if (st.dead > 0) return;
    trailPts.unshift([st.x, st.y + R, -st.d]);
    if (trailPts.length > 12) trailPts.length = 12;
  }
  function update(dt) {
    cardT += dt;
    // a paused scene stands still, so a redraw shows the very same frame
    if (mode === 'paused') return;
    clock += dt;
    stepSparks(dt);
    if (shakeT > 0) shakeT = Math.max(0, shakeT - dt);
    if (mode !== 'play') {
      if (mode === 'title' || mode === 'map' || mode === 'balls') stepDemo(dt);
      return;
    }
    var st = run;
    if (!st) return;
    if (settled) {
      overIn -= dt;
      follow(st, dt);
      if (overIn <= 0) showOver();
      return;
    }
    NS.steer(st, steerNow());
    NS.step(st, dt);
    for (var i = 0; i < st.ev.length; i++) onEvent(st.ev[i]);
    st.ev.length = 0;
    if (kind === 'slope' || coach) coachStep(st, dt);
    follow(st, dt);
    paintHud();
  }
  var CAM = new THREE.Vector3(), LOOK = new THREE.Vector3();
  function render() {
    var st = mode === 'play' || mode === 'paused' || mode === 'over' ? run : demo;
    var playing = mode === 'play' && run && !settled;
    var live = mode === 'play' || ((mode === 'title' || mode === 'map' || mode === 'balls') && demo);
    if (!st || (!live && !dirty)) return;
    // a one-off redraw (a resize, a pause, a restored context) never waits
    if (!dirty && !pace.mayDraw(performance.now(), playing)) return;
    dirty = false;
    dressZone(NS.zoneAt(st));
    var i0 = Math.floor(st.d / TL) - BEHIND;
    if (i0 !== built || st !== builtRun) buildCourse(st, i0);
    drawMoving(st, clock);
    drawSparks();
    // the grid far below follows in steps of its own squares, so it never slides
    grid.position.set(0, -6, -(Math.floor(st.d / 8) * 8) - 120);
    var dead = st.dead > 0 || (st.over && !st.shield);
    ball.visible = glow.visible = !dead && !(st.ghost > 0 && Math.floor(clock * 14) % 2);
    ball.position.set(st.x, st.y + R, -st.d);
    ball.rotation.set(roll, 0, -st.vx * 0.04);
    glow.position.copy(ball.position);
    bubble.visible = !!st.shield && !dead;
    bubble.position.copy(ball.position);
    var nt = 0;
    if (!Kit.motion.reduced() && !dead) for (var t = 2; t < trailPts.length; t++) { var q = trailPts[t], s = 1 - t / 13; put(trail, nt++, q[0], q[1], q[2], s, s, s); }
    done(trail, nt);
    // the camera: behind and above, looking down the slope; wider when fast
    var sx = shakeT > 0 ? Math.sin(clock * 83) * shakeT * 0.4 : 0;
    CAM.set(camX + sx, camY, -st.d + 6.6); course.localToWorld(CAM);
    LOOK.set(st.x * 0.7, 0.2, -st.d - 10); course.localToWorld(LOOK);
    camera.position.copy(CAM);
    camera.lookAt(LOOK);
    var fov = baseFov + Math.min(10, Math.max(0, st.vz - 12) * 0.9);
    if (Math.abs(camera.fov - fov) > 0.05) { camera.fov = fov; camera.updateProjectionMatrix(); }
    P.set(0, 26, -st.d - 230); course.localToWorld(P);
    sun.position.copy(P);
    renderer.render(scene, camera);
    pace.markDrawn();
  }

  // build every shader now, not when something first shows up mid-run
  demo = NS.create(NS.SLOPES[3], 0.3, 7); demo.god = true;
  dressZone(0);
  buildCourse(demo, -BEHIND);
  [movers, gems, bigs, bigHalo, trail, sparkMesh].forEach(function (m) { put(m, 0, 0, -50, 0, 1, 1, 1); m.count = 1; });
  beams[0].visible = true; shields[0].visible = true;
  course.updateMatrixWorld(true);
  try { renderer.compile(scene, camera); renderer.render(scene, camera); } catch (e) { /* drawn on first use */ }
  beams[0].visible = false; shields[0].visible = false;

  /* ------------------------------------------------------------ test and debug hook */
  var r2 = function (v) { return Math.round(v * 100) / 100; };
  window.__game = {
    get state() {
      var r = run;
      return {
        mode: mode, kind: kind, slope: idx, id: kind === 'endless' ? 'endless' : 'w' + shortId(idx),
        x: r ? r2(r.x) : 0, y: r ? r2(r.y) : 0, dist: r ? r2(r.d - 1) : 0, speed: r ? r2(r.vz) : 0, col: r ? NS.colOf(r.x) : 3,
        gemsRun: r ? r.gems : 0, big: r ? r.big : 0, crashes: r ? r.crashes : 0, combo: r ? r.combo : 0, score: r ? NS.score(r) : 0,
        shield: !!(r && r.shield), dead: !!(r && r.dead > 0), grounded: !!(r && r.grounded), jumps: r ? r.jumps : 0,
        done: !!(r && r.done), over: !!(r && r.over), stars: settled && settled.stars || 0,
        len: r ? r.len : 0, checkpoint: r ? r.cp : 0, coach: coach, hint: hintFor, tier: kind === 'endless' ? ddaRun.tier : dda.tier, ball: save.ball, gems: save.gems
      };
    },
    get save() { return JSON.parse(JSON.stringify(save)); },
    get god() { return god; },
    set god(v) { god = !!v; if (run) run.god = god; },
    get sparks() { return sparks.length; },
    start: function (i, k) { start(i == null ? nextSlope() : i, k || 'slope'); },
    restart: function () { start(kind === 'endless' ? 0 : idx, kind); },
    run: function () { return run; }
  };

  setMode('title');
  Kit.loop(update, render, { paused: function () { return mode !== 'play'; } });
  Kit.ready();
})();

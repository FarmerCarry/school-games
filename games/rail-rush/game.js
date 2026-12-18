/* عدّاء السكة — the 3D railway (Three.js, instanced and pooled, no shadows), the runner and the
 * rocket handcar, the screens, input (keys and swipes), sound, saves and statistics around the
 * pure rules (engine.js). Kit.dda sets the speed and how close the rows stand at every start;
 * the endless run has a difficulty of its own. */
(function () {
  'use strict';
  var Kit = window.Kit, RR = window.RR, THREE = window.THREE, J = Kit.juice;
  var $ = function (id) { return document.getElementById(id); };
  function LTR(v) { return '\u2066' + v + '\u2069'; }
  var canvas = $('gl'), LANE = RR.LANE, PER = RR.PER, laneX = RR.laneX;
  Kit.muteButton();

  /* ------------------------------------------------------------ saves */
  var store = Kit.store('rail-rush');
  var saveStatus = Kit.saveStatus({ retry: persist });
  var save = RR.loadSave(store.get('save', null));
  var fresh = Kit.period.isFresh(store.get('lastTs', 0));
  function persist() {
    if (store.set('save', save) === false) { saveStatus.failed(); return false; }
    store.set('lastTs', Math.max(Date.now(), Kit.period.start || 0));
    saveStatus.saved();
    return true;
  }
  var dda = Kit.dda('rail-rush', { id: 'main', start: 0.3, target: 0.7 });
  var ddaRun = Kit.dda('rail-rush', { id: 'endless', start: 0.3, target: 0.6 });

  /* ------------------------------------------------------------ renderer */
  var dirty = true;
  var gfx = Kit.gfx('rail-rush', { apply: function () { resize(); } });
  var wgl = Kit.webgl.createRenderer(canvas, { gfx: gfx, softRatio: 0.65, alpha: false, noGL: { hide: 'title', callFail: true } });
  if (!wgl) return;
  var renderer = wgl.renderer;
  var pace = Kit.webgl.pacer(renderer, { software: wgl.software });
  var scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(62, 16 / 9, 0.1, 240);
  scene.fog = new THREE.Fog(0xcfeeff, 55, 170);
  var hemi = new THREE.HemisphereLight(0xffffff, 0x7a8a6a, 1.15), sun = new THREE.DirectionalLight(0xffffff, 0.95);
  sun.position.set(-4, 10, 6);
  scene.add(hemi, sun);
  var baseFov = 62;
  function resize() {
    if (!renderer) return;
    var w = Math.max(1, window.innerWidth), h = Math.max(1, window.innerHeight);
    renderer.setPixelRatio(Kit.webgl.pixelRatio({ gfx: gfx, software: wgl.software, softRatio: 0.65 }));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    baseFov = w / h < 1.4 ? 70 : 62;
    camera.fov = baseFov;
    camera.updateProjectionMatrix();
    dirty = true;
  }
  window.addEventListener('resize', resize);
  resize();
  Kit.webgl.watchContext(canvas, { onRestored: function () { dirty = true; } });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { dirty = true; });

  /* ------------------------------------------------------------ textures (drawn once) */
  function tex(w, h, draw, rep) {
    var cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    draw(cv.getContext('2d'), w, h);
    var t = new THREE.CanvasTexture(cv);
    if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
    t.anisotropy = 2;
    return t;
  }
  function stripes(c, w, h, a, b) {
    c.fillStyle = a; c.fillRect(0, 0, w, h);
    c.fillStyle = b; for (var x = -32; x < w; x += 32) { c.beginPath(); c.moveTo(x, h); c.lineTo(x + 16, 0); c.lineTo(x + 32, 0); c.lineTo(x + 16, h); c.fill(); }
  }
  var trackTex = tex(256, 128, function (c, w, h) {
    c.fillStyle = '#9b8b7a'; c.fillRect(0, 0, w, h);
    for (var i = 0; i < 300; i++) { c.fillStyle = ['#8a7a6a', '#a99a88', '#7d6e60'][i % 3]; c.fillRect((i * 53) % w, (i * 31) % h, 3, 3); }
    for (var l = 0; l < 3; l++) {
      var cx = (l + 0.5) * w / 3;
      c.fillStyle = '#6b4a2e'; c.fillRect(cx - 34, 30, 68, 22); c.fillRect(cx - 34, 94, 68, 22);
      c.fillStyle = '#c9ced8'; c.fillRect(cx - 24, 0, 6, h); c.fillRect(cx + 18, 0, 6, h);
      c.fillStyle = '#ffffff'; c.fillRect(cx - 23, 0, 2, h); c.fillRect(cx + 19, 0, 2, h);
    }
  }, true);
  var winTex = tex(64, 128, function (c, w, h) {
    c.fillStyle = '#ffffff'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#b9c7e6';
    for (var y = 8; y < h - 8; y += 20) for (var x = 6; x < w - 6; x += 20) c.fillRect(x, y, 12, 13);
  });
  var winGlow = tex(64, 128, function (c, w, h) {
    c.fillStyle = '#000'; c.fillRect(0, 0, w, h);
    for (var y = 8; y < h - 8; y += 20) for (var x = 6; x < w - 6; x += 20) { c.fillStyle = (x * y) % 3 ? '#ffe9a8' : '#222'; c.fillRect(x, y, 12, 13); }
  });
  var trainTex = tex(256, 64, function (c, w, h) {
    c.fillStyle = '#ffffff'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#2b3550'; for (var x = 14; x < w - 20; x += 40) { c.beginPath(); c.roundRect(x, 12, 28, 22, 5); c.fill(); }
    c.fillStyle = '#d0d6e6'; c.fillRect(0, 44, w, 6);
    c.fillStyle = '#1c1a3a'; c.fillRect(0, h - 6, w, 6);
  });
  var faceTex = tex(128, 128, function (c, w, h) {
    c.fillStyle = '#ffffff'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#2b3550'; c.beginPath(); c.roundRect(16, 14, 96, 46, 10); c.fill();
    c.fillStyle = '#ffe14d'; c.beginPath(); c.arc(30, 92, 11, 0, 7); c.arc(98, 92, 11, 0, 7); c.fill();
    c.fillStyle = '#1c1a3a'; c.fillRect(48, 82, 32, 20);
  });
  var lowTex = tex(128, 32, function (c, w, h) { stripes(c, w, h, '#ffffff', '#ff3b3b'); });
  var barTex = tex(128, 32, function (c, w, h) { stripes(c, w, h, '#ffd23f', '#1c1a3a'); });
  var crateTex = tex(64, 64, function (c, w, h) {
    c.fillStyle = '#c98b4b'; c.fillRect(0, 0, w, h);
    c.strokeStyle = '#8a5a2b'; c.lineWidth = 6; c.strokeRect(3, 3, w - 6, h - 6);
    c.beginPath(); c.moveTo(6, 6); c.lineTo(w - 6, h - 6); c.moveTo(w - 6, 6); c.lineTo(6, h - 6); c.stroke();
    c.fillStyle = '#a86b33'; c.fillRect(0, h / 2 - 2, w, 4);
  });
  var rampTex = tex(64, 128, function (c, w, h) {
    c.fillStyle = '#ff9f1c'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#d97b00'; for (var y = 0; y < h; y += 16) c.fillRect(0, y, w, 3);
    c.fillStyle = '#ffffff'; for (var k = 0; k < 3; k++) { c.beginPath(); c.moveTo(w / 2, 14 + k * 38); c.lineTo(w - 12, 40 + k * 38); c.lineTo(12, 40 + k * 38); c.fill(); }
  });
  var ticketTex = tex(96, 64, function (c, w, h) {
    c.fillStyle = '#ffd23f'; c.beginPath(); c.roundRect(2, 2, w - 4, h - 4, 10); c.fill();
    c.strokeStyle = '#b07a00'; c.lineWidth = 4; c.stroke();
    c.fillStyle = '#b07a00'; c.font = 'bold 34px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('★', w / 2, h / 2 + 2);
  });

  /* ------------------------------------------------------------ the world */
  var LAMBERT = function (o) { return new THREE.MeshLambertMaterial(o); };
  var track = new THREE.Mesh(new THREE.PlaneGeometry(LANE * 3 + 0.6, 260), LAMBERT({ map: trackTex }));
  track.rotation.x = -Math.PI / 2; track.position.set(0, 0, -118);
  trackTex.repeat.set(1, 260 / 3.2);
  scene.add(track);
  var groundMat = LAMBERT({ color: 0x7ccf5a }), ground = new THREE.Mesh(new THREE.PlaneGeometry(420, 280), groundMat);
  ground.rotation.x = -Math.PI / 2; ground.position.set(0, -0.02, -118);
  scene.add(ground);
  var walkMat = LAMBERT({ color: 0xf2e6cf });
  [-1, 1].forEach(function (s) {
    var walk = new THREE.Mesh(new THREE.PlaneGeometry(4, 260), walkMat);
    walk.rotation.x = -Math.PI / 2; walk.position.set(s * (LANE * 1.5 + 2.3), 0.01, -118);
    scene.add(walk);
  });
  var hills = new THREE.Group(), hillMats = [];
  for (var hi = 0; hi < 7; hi++) {
    var hm = LAMBERT({ color: 0x5fa86b, flatShading: true }); hillMats.push(hm);
    var hill = new THREE.Mesh(new THREE.ConeGeometry(30 + hi * 3, 26 + (hi % 3) * 8, 7), hm);
    hill.position.set((hi - 3) * 34, 8, -215 - (hi % 2) * 14);
    hills.add(hill);
  }
  scene.add(hills);

  function pool(geo, mat, n, colors) {
    var m = new THREE.InstancedMesh(geo, mat, n);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    if (colors) { m.setColorAt(0, new THREE.Color(0xffffff)); m.instanceColor.setUsage(THREE.DynamicDrawUsage); }
    m.count = 0; m.frustumCulled = false;
    scene.add(m);
    return m;
  }
  var box = new THREE.BoxGeometry(1, 1, 1);
  var buildMat = LAMBERT({ map: winTex, emissiveMap: winGlow, emissive: 0x000000 });
  var buildings = pool(box, buildMat, 64, true);
  var treeTop = pool(new THREE.IcosahedronGeometry(1.6, 0), LAMBERT({ color: 0xffffff, flatShading: true }), 40, true);
  var treeTrunk = pool(new THREE.CylinderGeometry(0.18, 0.24, 1.6, 6), LAMBERT({ color: 0x7a4f2b }), 40);
  var posts = pool(new THREE.CylinderGeometry(0.08, 0.08, 4.2, 6), LAMBERT({ color: 0x4a5068 }), 24);
  var lampHeads = pool(new THREE.BoxGeometry(0.7, 0.18, 0.35), new THREE.MeshBasicMaterial({ color: 0xfff3c4 }), 24);
  var lowM = pool(box, LAMBERT({ map: lowTex }), 40);
  var legM = pool(box, LAMBERT({ color: 0x4a5068 }), 200);
  var barM = pool(box, LAMBERT({ map: barTex }), 40);
  var crateM = pool(box, LAMBERT({ map: crateTex }), 60);
  var carM = pool(box, LAMBERT({ map: trainTex }), 60, true);
  var roofM = pool(box, LAMBERT({ color: 0xdfe4ee }), 60);
  var faceM = pool(box, LAMBERT({ map: faceTex }), 24, true);
  var lightM = pool(new THREE.SphereGeometry(0.22, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }), 48, true);
  var rampGeo = (function () {
    // a wedge, its low end at z = 0 (towards the runner) and its high end at z = -1, height 1
    var g = new THREE.BufferGeometry(), w = 0.5;
    var p = [-w, 0, 0, w, 0, 0, w, 1, -1, -w, 0, 0, w, 1, -1, -w, 1, -1, -w, 0, 0, -w, 1, -1, -w, 0, -1, w, 0, 0, w, 0, -1, w, 1, -1, -w, 1, -1, w, 1, -1, w, 0, -1, -w, 1, -1, w, 0, -1, -w, 0, -1];
    var uv = [0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1, 0, 0, 0, 1, 1, 0, 0, 0, 1, 0, 1, 1, 0, 1, 1, 1, 1, 0, 0, 1, 1, 0, 0, 0];
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    return g;
  })();
  var rampM = pool(rampGeo, LAMBERT({ map: rampTex, side: THREE.DoubleSide }), 16);
  var coinGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.12, 16); coinGeo.rotateX(Math.PI / 2);
  var coinM = pool(coinGeo, LAMBERT({ color: 0xffc21a, emissive: 0x6b4a00 }), 260);
  var ticketM = pool(new THREE.BoxGeometry(1.1, 0.72, 0.08), LAMBERT({ map: ticketTex, emissive: 0x5a4200 }), 6);
  var shieldPickM = pool(new THREE.IcosahedronGeometry(0.55, 1), new THREE.MeshBasicMaterial({ color: 0x7fd0ff, transparent: true, opacity: 0.75 }), 4);
  var skyRailM = pool(box, new THREE.MeshBasicMaterial({ color: 0x7fd0ff }), 80, true);
  var sparkM = pool(new THREE.OctahedronGeometry(0.16, 0), new THREE.MeshBasicMaterial({ color: 0xffffff }), 80, true);
  var shadow = Kit.webgl.blobShadowPool(scene, 1, { size: 64, opacity: 0.45 });

  // the runner: a kid seen from behind, and the rocket handcar of the rush
  var kid = new THREE.Group(), parts = {};
  (function () {
    var skinMat = LAMBERT({ color: 0xf0b98a }), shirt = LAMBERT({ color: 0xff7a1a }), pants = LAMBERT({ color: 0x2b4fa8 }), capMat = LAMBERT({ color: 0xe53935 }), shoe = LAMBERT({ color: 0xffffff }), bag = LAMBERT({ color: 0x3d8bff });
    parts.shirt = shirt; parts.cap = capMat;
    function part(w, h, d, mat, x, y, z, parent) { var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); (parent || kid).add(m); return m; }
    parts.body = new THREE.Group(); kid.add(parts.body); parts.body.position.y = 0.95;
    part(0.62, 0.62, 0.38, shirt, 0, 0.12, 0, parts.body);
    part(0.46, 0.48, 0.2, bag, 0, 0.14, 0.27, parts.body);
    parts.head = part(0.5, 0.48, 0.46, skinMat, 0, 0.7, 0, parts.body);
    part(0.54, 0.14, 0.5, capMat, 0, 0.98, 0.0, parts.body);
    part(0.44, 0.06, 0.3, capMat, 0, 0.93, -0.36, parts.body);
    part(0.52, 0.2, 0.46, LAMBERT({ color: 0x3a2614 }), 0, 0.82, 0.03, parts.body);
    function limb(x, y, mat, len, w, foot) {
      var g = new THREE.Group(); g.position.set(x, y, 0); parts.body.add(g);
      part(w, len, w, mat, 0, -len / 2, 0, g);
      if (foot) part(w + 0.04, 0.1, w + 0.16, shoe, 0, -len, -0.05, g);
      return g;
    }
    parts.armL = limb(-0.4, 0.38, shirt, 0.55, 0.17); parts.armR = limb(0.4, 0.38, shirt, 0.55, 0.17);
    parts.legL = limb(-0.15, -0.2, pants, 0.62, 0.22, true); parts.legR = limb(0.15, -0.2, pants, 0.62, 0.22, true);
    // the handcar
    var cart = parts.cart = new THREE.Group(); kid.add(cart);
    part(1.5, 0.3, 2.0, LAMBERT({ color: 0xff3b6b }), 0, 0.15, 0, cart);
    part(1.6, 0.08, 2.1, LAMBERT({ color: 0xffd23f }), 0, 0.33, 0, cart);
    part(0.12, 0.7, 0.12, LAMBERT({ color: 0x4a5068 }), 0, 0.6, -0.5, cart);
    part(1.0, 0.1, 0.12, LAMBERT({ color: 0x4a5068 }), 0, 0.95, -0.5, cart);
    var wheel = new THREE.CylinderGeometry(0.22, 0.22, 0.12, 12), wm = LAMBERT({ color: 0x1c1a3a });
    [[-0.7, 0.75], [0.7, 0.75], [-0.7, -0.75], [0.7, -0.75]].forEach(function (p) { var m = new THREE.Mesh(wheel, wm); m.rotation.z = Math.PI / 2; m.position.set(p[0], 0, p[1]); cart.add(m); });
    parts.flame = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.3, 10), new THREE.MeshBasicMaterial({ color: 0xffb020 }));
    parts.flame.rotation.x = Math.PI / 2; parts.flame.position.set(0, 0.2, 1.6); cart.add(parts.flame);
    cart.visible = false;
    parts.bubble = new THREE.Mesh(new THREE.SphereGeometry(1.25, 18, 14), new THREE.MeshBasicMaterial({ color: 0x7fd0ff, transparent: true, opacity: 0.28, depthWrite: false }));
    parts.bubble.position.y = 1.0; parts.bubble.visible = false; kid.add(parts.bubble);
  })();
  scene.add(kid);
  function dressKid() {
    var sk = RR.SKINS.filter(function (k) { return k.id === save.skin; })[0] || RR.SKINS[0];
    parts.shirt.color.setHex(sk.shirt); parts.cap.color.setHex(sk.cap);
  }
  dressKid();

  /* ------------------------------------------------------------ scenery that recycles */
  var SPAN = 260, scen = [], rnd = Math.random;
  function newBuilding(b, z) {
    b.z = z; b.w = 5 + rnd() * 4; b.h = 7 + rnd() * 12; b.d = 6 + rnd() * 4; b.c = Math.floor(rnd() * 5);
    b.x = b.side * (LANE * 1.5 + 5 + b.w / 2 + rnd() * 3);
  }
  for (var s = -1; s <= 1; s += 2) for (var i = 0; i < 26; i++) { var bb = { side: s }; newBuilding(bb, i * 10 + rnd() * 3); scen.push(bb); }
  var trees = [];
  for (var t2 = 0; t2 < 30; t2++) trees.push({ side: t2 % 2 ? 1 : -1, z: t2 * 9 + rnd() * 4, s: 0.8 + rnd() * 0.5, c: Math.floor(rnd() * 3) });
  var lamps = [];
  for (var l2 = 0; l2 < 20; l2++) lamps.push({ side: l2 % 2 ? 1 : -1, z: Math.floor(l2 / 2) * 26 + (l2 % 2) * 13 });

  var M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), SC = new THREE.Vector3(), E = new THREE.Euler(), COL = new THREE.Color();
  function put(mesh, i, x, y, z, sx, sy, sz, ry, rx) {
    E.set(rx || 0, ry || 0, 0); Q.setFromEuler(E); V.set(x, y, z); SC.set(sx, sy, sz);
    M4.compose(V, Q, SC); mesh.setMatrixAt(i, M4);
  }
  function done(mesh, n) { Kit.webgl.shrinkCount(mesh, n); if (mesh.instanceColor && n > 0) Kit.webgl.uploadRange(mesh.instanceColor, n * 3); }

  var town = -1;
  function dressTown(ti) {
    if (ti === town) return;
    town = ti;
    var T = RR.TOWNS[ti];
    scene.background = new THREE.Color(T.sky);
    scene.fog.color.setHex(T.fog);
    groundMat.color.setHex(T.ground);
    hills.visible = !!(T.hills || T.dunes);
    hillMats.forEach(function (m, k) { m.color.setHex(T.dunes ? [0xe9b96e, 0xf2c98a, 0xdba65a][k % 3] : [0x5fa86b, 0x6dbb72, 0x4f9a5e][k % 3]); });
    hemi.intensity = T.night ? 0.65 : 1.15; sun.intensity = T.night ? 0.25 : 0.95;
    buildMat.emissive.setHex(T.night ? 0xffffff : 0x000000);
    walkMat.color.setHex(T.night ? 0x6b6f8a : T.dunes ? 0xf6e2b8 : 0xf2e6cf);
    dirty = true;
  }

  function drawScenery(d) {
    var T = RR.TOWNS[town], n = 0;
    for (var i = 0; i < scen.length; i++) {
      var b = scen[i];
      if (b.z < d - 12) newBuilding(b, b.z + SPAN);
      var hgt = T.dunes ? b.h * 0.45 : b.h;
      put(buildings, n, b.x, hgt / 2, -(b.z - d), b.w, hgt, b.d);
      buildings.setColorAt(n, COL.setHex(T.side[b.c]));
      n++;
    }
    done(buildings, n);
    var tn = 0;
    for (var k = 0; k < trees.length; k++) {
      var tr = trees[k];
      if (tr.z < d - 12) tr.z += 270;
      var tx = tr.side * (LANE * 1.5 + 3.6), tz = -(tr.z - d);
      put(treeTop, tn, tx, (T.dunes ? 3.6 : 2.6) * tr.s, tz, tr.s * (T.dunes ? 1.3 : 1), tr.s * (T.dunes ? 0.5 : 1.1), tr.s * (T.dunes ? 1.3 : 1));
      treeTop.setColorAt(tn, COL.setHex(T.night ? 0x2e6b4f : T.dunes ? [0x4f9a3e, 0x6db34a, 0x3d8a35][tr.c] : [0x3fae55, 0x52c46a, 0x2f9a4a][tr.c]));
      put(treeTrunk, tn, tx, (T.dunes ? 1.6 : 0.8) * tr.s, tz, tr.s, tr.s * (T.dunes ? 2 : 1), tr.s);
      tn++;
    }
    done(treeTop, tn); done(treeTrunk, tn);
    for (var m = 0; m < lamps.length; m++) {
      var lp = lamps[m];
      if (lp.z < d - 12) lp.z += 260;
      var lx = lp.side * (LANE * 1.5 + 1.1), lz = -(lp.z - d);
      put(posts, m, lx, 2.1, lz, 1, 1, 1);
      put(lampHeads, m, lx - lp.side * 0.3, 4.2, lz, 1, 1, 1);
    }
    done(posts, lamps.length); done(lampHeads, lamps.length);
    trackTex.offset.y = (d / 3.2) % 1;
  }

  /* ------------------------------------------------------------ obstacles and pick-ups */
  var sparks = [];
  var N = {};
  function drawItems(st, d, t) {
    N.low = N.leg = N.bar = N.crate = N.car = N.roof = N.face = N.light = N.ramp = N.coin = N.ticket = N.shield = N.rail = 0;
    var T = RR.TOWNS[town];
    for (var i = st.next; i < st.items.length; i++) {
      var it = st.items[i];
      if (it.z0 > d + 150) break;
      if (it.gone || it.z1 < d - 10) continue;
      var x = laneX(it.lane);
      if (it.k === 'train') { drawTrain(st, it, x, d, t, T, i); continue; }
      // small things behind the runner would fill the camera: drop them
      if (it.z1 < d - 0.6) continue;
      var z = -(it.z0 - d);
      if (it.k === 'low') {
        put(lowM, N.low++, x, 0.72, z, 1.9, 0.42, 0.18);
        put(legM, N.leg++, x - 0.75, 0.38, z, 0.1, 0.76, 0.1); put(legM, N.leg++, x + 0.75, 0.38, z, 0.1, 0.76, 0.1);
      } else if (it.k === 'bar') {
        put(barM, N.bar++, x, RR.BAR_LO + 0.25, z, 2.05, 0.42, 0.22);
        put(legM, N.leg++, x - 1.0, (RR.BAR_LO + 0.5) / 2, z, 0.12, RR.BAR_LO + 0.5, 0.12); put(legM, N.leg++, x + 1.0, (RR.BAR_LO + 0.5) / 2, z, 0.12, RR.BAR_LO + 0.5, 0.12);
      } else if (it.k === 'block') {
        put(crateM, N.crate++, x - 0.45, 0.55, z - 0.6, 1.0, 1.1, 1.1, 0.08);
        put(crateM, N.crate++, x + 0.5, 0.55, z - 0.6, 1.0, 1.1, 1.1, -0.06);
        put(crateM, N.crate++, x + 0.05, 1.65, z - 0.6, 1.05, 1.1, 1.1, 0.12);
      } else if (it.k === 'coin') {
        put(coinM, N.coin++, x, it.y, z, 1, 1, 1, t * 4 + it.z0);
      } else if (it.k === 'ticket') {
        put(ticketM, N.ticket++, x, it.y + Math.sin(t * 3) * 0.12, z, 1.15, 1.15, 1.15, Math.sin(t * 2) * 0.5);
      } else if (it.k === 'shield') {
        put(shieldPickM, N.shield++, x, it.y + Math.sin(t * 3) * 0.15, z, 1, 1, 1, t * 2);
      }
    }
    // the sky rail and its coins
    if (st.rush > 0 || st.sky.some(function (c) { return !c.gone && c.z0 > d; })) {
      for (var k = 0; k < st.sky.length; k++) {
        var c = st.sky[k];
        if (c.z0 < d - 6 || c.z0 > d + 150) continue;
        var cz = -(c.z0 - d);
        if (st.rush > 0) { put(skyRailM, N.rail, laneX(c.lane), RR.SKY - 0.12, cz, 0.5, 0.1, 2.3); skyRailM.setColorAt(N.rail++, COL.setHSL(((c.z0 * 0.01) + t * 0.2) % 1, 0.9, 0.65)); }
        if (!c.gone && c.z0 > d - 0.6) put(coinM, N.coin++, laneX(c.lane), c.y, cz, 1, 1, 1, t * 4 + c.z0);
      }
    }
    done(lowM, N.low); done(legM, N.leg); done(barM, N.bar); done(crateM, N.crate); done(carM, N.car); done(roofM, N.roof); done(faceM, N.face); done(lightM, N.light);
    done(rampM, N.ramp); done(coinM, N.coin); done(ticketM, N.ticket); done(shieldPickM, N.shield); done(skyRailM, N.rail);
    drawSparks();
  }
  function drawTrain(st, it, x, d, t, T, i) {
    var off = RR.trainZ(it, st.t), z0 = it.z0 - off, col = it.move ? 0xff5d5d : T.side[(i * 7) % T.side.length];
    for (var c = 0; c < it.cars; c++) {
      var cz = -(z0 + c * RR.CAR + RR.CAR / 2 - d);
      if (cz > 12 || cz < -170) continue;
      put(carM, N.car, x, RR.TRAIN_H / 2 + 0.05, cz, 2.05, RR.TRAIN_H - 0.1, RR.CAR - 0.5);
      carM.setColorAt(N.car++, COL.setHex(col));
      put(roofM, N.roof++, x, RR.TRAIN_H + 0.02, cz, 1.85, 0.12, RR.CAR - 0.7);
    }
    var fz = -(z0 - d);
    if (fz < 6) {
      put(faceM, N.face, x, RR.TRAIN_H / 2 + 0.05, fz + 0.03, 2.05, RR.TRAIN_H - 0.1, 0.08);
      faceM.setColorAt(N.face++, COL.setHex(col));
      // headlights: an oncoming train's blink white once it rolls
      var on = it.move ? (it.started != null ? (Math.floor(t * 6) % 2 ? 0xffffff : 0xffe14d) : 0xffe14d) : 0xffe9a8;
      for (var s = -1; s <= 1; s += 2) { put(lightM, N.light, x + s * 0.62, 0.62, fz + 0.12, 1, 1, 1); lightM.setColorAt(N.light++, COL.setHex(on)); }
    }
    if (it.ramp) put(rampM, N.ramp++, x, 0, -(z0 - RR.RAMP - d), 1.9, RR.TRAIN_H, RR.RAMP);
  }
  function burst(x, y, z, n, color, speed) {
    if (Kit.motion.reduced()) return;
    COL.setHex(color || 0xfff27a);
    for (var i = 0; i < n; i++) {
      sparks.push({ x: x, y: y, z: z, vx: (Math.random() - 0.5) * (speed || 5), vy: 2 + Math.random() * 4, vz: (Math.random() - 0.5) * 3, life: 0.5, r: COL.r, g: COL.g, b: COL.b });
    }
    if (sparks.length > 80) sparks.splice(0, sparks.length - 80);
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
    var sn = 0;
    for (var k = 0; k < sparks.length && sn < 80; k++) {
      var p = sparks[k];
      put(sparkM, sn, p.x, p.y, p.z, p.life * 2, p.life * 2, p.life * 2, p.life * 8);
      sparkM.setColorAt(sn++, COL.setRGB(p.r, p.g, p.b));
    }
    done(sparkM, sn);
  }

  /* ------------------------------------------------------------ state and screens */
  var mode = 'title', kind = 'route', idx = 0, run = null, demo = null, roundOpen = false, settled = null, overIn = 0, overAt = 0, clock = 0;
  var god = false, coach = 0, hintFor = '', hintT = 0, shakeT = 0, runPhase = 0, flashT = 0, camY = 3.5, camX = 0, lastRush = 0;
  function shortId(i) { return (Math.floor(i / PER) + 1) + '-' + (i % PER + 1); }
  function townName(i) { return RR.TOWNS[Math.floor(i / PER)].name; }
  function nextRoute() {
    if (fresh) return 0;
    var open = RR.unlocked(save);
    for (var i = 0; i <= open; i++) if (!save.stars[i]) return i;
    return open;
  }
  function say(t) { $('live').textContent = t; }
  var SCREENS = { title: 'title', map: 'map', skins: 'skins', pause: 'pause', over: 'over' };
  function setMode(m) {
    mode = m;
    for (var k in SCREENS) $(SCREENS[k]).hidden = k !== m;
    $('hud').hidden = !(m === 'play' || m === 'pause');
    $('pauseBtn').hidden = m !== 'play';
    document.body.dataset.mode = m;
    document.body.classList.toggle('rushing', m === 'play' && !!run && run.rush > 0);
    if (m === 'title') paintTitle();
    if (m === 'map') paintMap();
    if (m === 'skins') paintSkins();
    if (m === 'play') { if (document.hasFocus()) try { canvas.focus({ preventScroll: true }); } catch (e) { canvas.focus(); } }
    dirty = true;
  }
  function paintTitle() {
    var n = nextRoute();
    $('playLabel').textContent = 'الطريق ' + LTR(shortId(n)) + ' · ' + townName(n);
    $('titleStars').textContent = RR.totalStars(save) + '⭐';
    var open = RR.endlessOpen(save);
    $('endlessBtn').disabled = !open;
    $('titleBest').textContent = open ? (save.best ? LTR(save.best) : 'جديد!') : '🔒 ' + LTR('1-3');
    var seen = store.get('skinsSeen', 0), tot = RR.totalStars(save);
    $('skinNew').hidden = !RR.SKINS.some(function (k) { return k.need > seen && k.need <= tot; });
  }
  function paintMap() {
    var open = RR.unlocked(save), html = '';
    $('mapStars').textContent = RR.totalStars(save) + '⭐';
    RR.TOWNS.forEach(function (T, ti) {
      html += '<div class="world"><h3><i style="background:#' + T.sky.toString(16).padStart(6, '0') + '"></i>' + T.name + '</h3><div class="lv">';
      for (var j = 0; j < PER; j++) {
        var i = ti * PER + j, n = save.stars[i];
        html += '<button type="button" class="lvl' + (i === idx && kind === 'route' ? ' cur' : '') + '" data-route="' + i + '"' + (i > open ? ' disabled aria-label="مقفل"' : ' aria-label="الطريق ' + shortId(i) + '"') + '>' +
          '<span dir="ltr">' + (i > open ? '🔒' : shortId(i)) + '</span><small dir="ltr">' + (i > open ? '' : '★★★'.slice(0, n) + '☆☆☆'.slice(0, 3 - n)) + '</small></button>';
      }
      html += '</div></div>';
    });
    $('towns').innerHTML = html;
  }
  var SKIN_NAMES = { orange: 'برتقالي', blue: 'أزرق', green: 'أخضر', pink: 'وردي', purple: 'بنفسجي', gold: 'ذهبي', night: 'ليلي' };
  function paintSkins() {
    var tot = RR.totalStars(save), html = '';
    store.set('skinsSeen', tot);
    $('skinStars').textContent = tot + '⭐';
    RR.SKINS.forEach(function (k) {
      var open = tot >= k.need, col = '#' + k.shirt.toString(16).padStart(6, '0'), cap = '#' + k.cap.toString(16).padStart(6, '0');
      html += '<button type="button" class="skin' + (save.skin === k.id ? ' on' : '') + '" data-skin="' + k.id + '"' + (open ? '' : ' disabled') + '>' +
        '<i style="background:linear-gradient(' + cap + ' 0 30%, ' + col + ' 30%);color:' + col + '"></i><span>' + (open ? SKIN_NAMES[k.id] + (save.skin === k.id ? ' ✓' : '') : '🔒 ' + LTR(k.need + '⭐')) + '</span></button>';
    });
    $('skinList').innerHTML = html;
  }

  /* ------------------------------------------------------------ a run */
  function start(i, k) {
    closeRound();
    kind = k || 'route';
    if (kind === 'route') idx = Kit.clamp(i == null ? idx : i, 0, RR.COUNT - 1);
    var def = kind === 'endless' ? RR.ENDLESS : RR.ROUTES[idx];
    run = RR.create(def, kind === 'endless' ? ddaRun.level : dda.level, 1 + Math.floor(Math.random() * 1e9));
    run.god = god;
    dressTown(kind === 'endless' ? 0 : Math.floor(idx / PER));
    settled = null; sparks.length = 0; shakeT = 0; hintT = 0; hud = {}; camX = 0; camY = 3.5; lastRush = 0;
    hint('');
    coach = kind === 'route' && idx === 0 && !save.coach ? 1 : 0;
    if (coach) Kit.stats.tutorial('start');
    roundOpen = true;
    Kit.stats.round(kind === 'endless' ? 'endless' : 'w' + shortId(idx));
    Kit.track.tier(kind === 'endless' ? ddaRun.tier : dda.tier);
    Kit.keys.reset();
    $('routeName').textContent = kind === 'endless' ? 'سباق بلا نهاية ⚡' : townName(idx) + ' · ' + LTR(shortId(idx));
    $('prog').hidden = kind === 'endless';
    $('scoreBox').hidden = kind !== 'endless';
    $('ticketBox').hidden = kind === 'endless';
    paintHud();
    setMode('play');
    pop(kind === 'endless' ? 'انطلق! ⚡' : 'إلى المحطة! 🚉', '#fff27a');
    say(kind === 'endless' ? 'سباق بلا نهاية' : 'الطريق ' + shortId(idx));
    if (J) J.select();
  }
  function closeRound() { if (roundOpen) { roundOpen = false; Kit.stats.end('quit'); } }
  function settle(e) {
    if (!roundOpen) return;
    roundOpen = false;
    if (kind === 'endless') {
      var score = RR.score(run);
      Kit.stats.end('end', score);
      ddaRun.result(Kit.clamp(run.dist / 1500, 0, 1));
      settled = { endless: true, score: score, dist: Math.floor(run.dist), coins: run.coins, combo: run.bestCombo, news: RR.recordEndless(save, score, run.coins) };
    } else {
      Kit.stats.end('win', run.coins);
      dda.result(Kit.clamp(1 - run.hits / 4, 0, 1));
      settled = { stars: e.stars, coins: run.coins, tickets: run.tickets, hits: run.hits, news: RR.record(save, idx, { stars: e.stars, tickets: run.tickets, coins: run.coins }) };
      fresh = false;
    }
    if (coach) endCoach();
    persist();
    overIn = kind === 'endless' ? 1.0 : 1.2;
  }
  function endCoach() { if (!coach) return; coach = 0; save.coach = true; Kit.stats.tutorial('done'); hint(''); persist(); }
  function showOver() {
    var r = settled, stars = $('overStars').children, news = [];
    if (r.endless) {
      $('overTitle').textContent = r.news.newBest ? 'رقم قياسي جديد! 🏆' : 'أحسنت الجري! 🏃';
      $('overSub').textContent = 'سباق بلا نهاية · الأفضل ' + LTR(save.best);
      $('overStars').hidden = true;
      $('oALabel').textContent = 'النقاط'; $('oA').textContent = String(r.score);
      $('oBLabel').textContent = 'المسافة'; $('oB').textContent = r.dist + ' م';
      $('oCLabel').textContent = 'أطول سلسلة'; $('oC').textContent = String(r.combo);
      $('nextBtn').hidden = true;
    } else {
      $('overTitle').textContent = r.stars === 3 ? 'بطل السكة! 🏆' : 'وصلت المحطة! 🚉';
      $('overSub').textContent = townName(idx) + ' · ' + LTR(shortId(idx));
      $('overStars').hidden = false;
      for (var i = 0; i < 3; i++) stars[i].className = i < r.stars ? 'on' : '';
      $('oALabel').textContent = 'عملات'; $('oA').textContent = String(r.coins);
      $('oBLabel').textContent = 'تذاكر'; $('oB').textContent = r.tickets + '/3';
      $('oCLabel').textContent = 'اصطدام'; $('oC').textContent = String(r.hits);
      var n = r.news;
      if (n.endless) news.push('⚡ فُتح السباق بلا نهاية!');
      if (n.opened > idx && n.opened % PER === 0) news.push('🔓 مدينة جديدة: ' + townName(n.opened));
      else if (n.opened > idx) news.push('🔓 فُتح الطريق التالي');
      if (n.skin) news.push('👕 ملابس جديدة!');
      if (r.stars < 3) news.push(r.tickets < 3 ? '💡 التذاكر الذهبية بجانب الطريق: انحرف إليها ثم عُد!' : '💡 النجمة الثالثة: اصطدام واحد على الأكثر');
      $('nextBtn').hidden = !(idx < RR.COUNT - 1 && RR.unlocked(save) > idx);
    }
    $('overNews').textContent = news.join(' · ');
    $('overNews').hidden = !news.length;
    overAt = clock;
    setMode('over');
    if (J && r.stars) for (var s = 1; s <= r.stars; s++) J.star(s);
  }

  /* ------------------------------------------------------------ HUD */
  var hud = {};
  function paintHud() {
    if (!run) return;
    var h = '', i, mult = RR.mult(run.combo);
    if (hud.coins !== run.coins) { $('coins').textContent = String(run.coins); hud.coins = run.coins; }
    if (hud.tickets !== run.tickets) { for (i = 0; i < 3; i++) h += '<span class="tk' + (i < run.tickets ? '' : ' off') + '">★</span>'; $('tickets').innerHTML = h; hud.tickets = run.tickets; }
    if (hud.mult !== mult) { $('comboBox').hidden = mult < 2; $('combo').textContent = '×' + mult; $('comboBox').classList.toggle('hot', mult >= 4); hud.mult = mult; }
    if (hud.shield !== run.shield) { $('shieldBox').hidden = !run.shield; hud.shield = run.shield; }
    var rush = run.rush > 0 ? Math.round(run.rush / RR.RUSH_T * 100) : Math.round(Math.max(0, run.meter) / RR.RUSH_FULL * 100);
    if (hud.rush !== rush || hud.rushOn !== run.rush > 0) {
      $('rushFill').style.width = rush + '%';
      $('rush').classList.toggle('on', run.rush > 0);
      $('rush').classList.toggle('near', run.rush <= 0 && rush >= 80);
      hud.rush = rush; hud.rushOn = run.rush > 0;
      document.body.classList.toggle('rushing', run.rush > 0);
    }
    if (kind === 'endless') {
      var sc = RR.score(run), m = Math.floor(run.dist);
      if (hud.score !== sc) { $('score').textContent = String(sc); hud.score = sc; }
      if (hud.m !== m) { $('metres').textContent = String(m); hud.m = m; }
    } else {
      var p = run.len ? Math.min(1, run.dist / run.len) : 0, pk = Math.round(p * 400);
      if (hud.p !== pk) { $('progFill').style.width = (p * 100).toFixed(1) + '%'; $('progRunner').style.right = (p * 100).toFixed(1) + '%'; hud.p = pk; }
    }
  }
  function pop(text, color, small) {
    var el = $(small ? 'pop2' : 'pop');
    el.textContent = text;
    el.style.setProperty('--pc', color || '#fff27a');
    el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
  }
  function hint(t) {
    if (t === hintFor) return;
    hintFor = t;
    $('hint').textContent = t;
    $('hint').hidden = !t;
  }
  function flash() { flashT = 0.18; $('flash').classList.add('on'); }

  /* ------------------------------------------------------------ input */
  function act(a) {
    if (mode !== 'play' || !run || settled) return;
    if (a === 'left') RR.move(run, -1);
    else if (a === 'right') RR.move(run, 1);
    else if (a === 'jump') RR.jump(run);
    else RR.duck(run);
    handle();
  }
  function pause() { if (mode === 'play') { Kit.keys.reset(); setMode('pause'); say('استراحة'); } }
  function resume() { if (mode === 'pause') setMode('play'); }
  function again() { start(kind === 'endless' ? 0 : idx, kind); }
  Kit.lifecycle({ pause: pause, reset: function () { Kit.keys.reset(); sw = null; } });
  window.addEventListener('pagehide', pause);
  document.addEventListener('keydown', function (e) {
    if (!Kit.isGameKeyEvent(e)) return;
    var c = e.code, enter = c === 'Enter' || c === 'NumpadEnter';
    if (c === 'Escape' || c === 'KeyP') {
      if (e.repeat) return;
      if (mode === 'play') pause();
      else if (mode === 'pause') resume();
      else if (c === 'Escape' && (mode === 'map' || mode === 'skins')) setMode('title');
      else if (c === 'Escape' && mode === 'over') setMode(kind === 'endless' ? 'title' : 'map');
      return;
    }
    if (mode === 'play') {
      if (c === 'ArrowLeft' || c === 'KeyA' || c === 'ArrowRight' || c === 'KeyD' || c === 'ArrowUp' || c === 'ArrowDown' || c === 'Space') e.preventDefault();
      if (e.repeat) return;
      if (c === 'ArrowLeft' || c === 'KeyA') act('left');
      else if (c === 'ArrowRight' || c === 'KeyD') act('right');
      else if (c === 'ArrowUp' || c === 'KeyW' || c === 'Space') act('jump');
      else if (c === 'ArrowDown' || c === 'KeyS') act('duck');
      else if (c === 'KeyR') again();
      return;
    }
    if (e.repeat) return;
    if (mode === 'title' && (enter || c === 'Space')) { e.preventDefault(); start(nextRoute(), 'route'); }
    else if (mode === 'pause' && (enter || c === 'Space')) { e.preventDefault(); resume(); }
    else if (mode === 'pause' && c === 'KeyR') again();
    else if (mode === 'over' && clock - overAt > 0.5) {
      if (c === 'KeyR') again();
      else if (enter || c === 'Space') { e.preventDefault(); if (!$('nextBtn').hidden) start(idx + 1, 'route'); else again(); }
    }
  });
  // swipes (mouse or finger): left/right changes lane, up jumps, down slides; a tap jumps
  var sw = null;
  canvas.addEventListener('pointerdown', function (e) { if (mode === 'play') sw = { x: e.clientX, y: e.clientY, done: false }; });
  window.addEventListener('pointermove', function (e) {
    if (!sw || sw.done) return;
    var dx = e.clientX - sw.x, dy = e.clientY - sw.y, m = Math.max(24, Math.min(window.innerWidth, window.innerHeight) * 0.045);
    if (Math.abs(dx) < m && Math.abs(dy) < m) return;
    sw.done = true;
    if (Math.abs(dx) > Math.abs(dy)) act(dx < 0 ? 'left' : 'right'); else act(dy < 0 ? 'jump' : 'duck');
  });
  window.addEventListener('pointerup', function () { if (sw && !sw.done) act('jump'); sw = null; });
  window.addEventListener('pointercancel', function () { sw = null; });

  $('playBtn').addEventListener('click', function () { start(nextRoute(), 'route'); });
  $('mapBtn').addEventListener('click', function () { if (J) J.tap(); setMode('map'); });
  $('endlessBtn').addEventListener('click', function () { if (RR.endlessOpen(save)) start(0, 'endless'); });
  $('skinBtn').addEventListener('click', function () { if (J) J.tap(); setMode('skins'); });
  $('mapBack').addEventListener('click', function () { setMode('title'); });
  $('skinsBack').addEventListener('click', function () { setMode('title'); });
  $('pauseBtn').addEventListener('click', pause);
  $('resumeBtn').addEventListener('click', resume);
  $('restartBtn').addEventListener('click', again);
  $('menuBtn').addEventListener('click', function () { closeRound(); setMode(kind === 'endless' ? 'title' : 'map'); });
  $('againBtn').addEventListener('click', again);
  $('nextBtn').addEventListener('click', function () { start(idx + 1, 'route'); });
  $('overMap').addEventListener('click', function () { setMode(kind === 'endless' ? 'title' : 'map'); });
  $('towns').addEventListener('click', function (e) {
    var b = e.target.closest('[data-route]');
    if (b && !b.disabled) start(Number(b.dataset.route), 'route');
  });
  $('skinList').addEventListener('click', function (e) {
    var b = e.target.closest('[data-skin]');
    if (!b || b.disabled) return;
    save.skin = b.dataset.skin; persist(); dressKid();
    if (J) J.pop(0.6);
    paintSkins();
    dirty = true;
  });

  /* ------------------------------------------------------------ rule events → juice */
  var BUMP_TIP = { low: 'اقفز فوق الحاجز! ⬆', bar: 'انزلق تحت العارضة! ⬇', block: 'غيّر المسار! ← →', train: 'غيّر المسار أو اصعد المنحدر!' };
  function handle() {
    if (!run) return;
    var evs = run.ev, bx = run.x, by = run.y;
    for (var i = 0; i < evs.length; i++) {
      var e = evs[i];
      switch (e.type) {
        case 'coin':
          if (J) J.coin(Math.min(8, e.combo % 9));
          if (e.combo > 0 && e.combo % 15 === 0) { pop('سلسلة ×' + LTR(e.mult) + '! 🔥', '#ffb020', true); if (J) J.streak(e.mult); }
          burst(bx, by + 1, -0.6, 2, 0xffe14d);
          break;
        case 'ticket': Kit.track.hit(); if (J) J.chime(1 + e.n); pop('تذكرة ذهبية! ' + LTR(e.n + '/3') + ' 🎫', '#ffe14d'); burst(bx, by + 1.4, -0.6, 14, 0xffd23f, 6); say('تذكرة ' + e.n + ' من 3'); break;
        case 'close': Kit.track.hit(); pop('قريب جدًا! +3', '#ff8ad8', true); if (J) J.whoosh(0.6); break;
        case 'perfect': Kit.track.hit(); pop(e.what === 'jump' ? 'قفزة مثالية! +2' : 'انزلاق مثالي! +2', '#7dffb0', true); if (J) J.pop(0.8); break;
        case 'rush': pop('صاروخ العربة! 🚀', '#7fd0ff'); if (J) J.levelUp(); burst(bx, by + 0.5, 0, 26, 0xffb020, 8); say('صاروخ العربة'); shakeT = 0.2; break;
        case 'rushEnd': if (J) J.whoosh(0.4); break;
        case 'jump': if (J) J.jump(); break;
        case 'land': if (J) J.land(e.roof ? 0.6 : 0.4); break;
        case 'slide': if (J) J.whoosh(0.5); break;
        case 'roof': pop('على السطح! 🚃', '#7dffb0', true); break;
        case 'lane': break;
        case 'edge': if (J) J.tap(); shakeT = Math.max(shakeT, 0.08); break;
        case 'horn': if (J) J.error(); break;
        case 'shield': pop('درع! 🛡', '#7fd0ff'); if (J) J.levelUp(); break;
        case 'town': pop(RR.TOWNS[e.town].name + ' 🌆', '#fff27a'); dressTown(e.town); if (J) J.levelUp(); break;
        case 'bump':
          Kit.track.miss();
          burst(e.x, e.y + 1, 0, 22, e.k === 'train' ? 0xff5d5d : 0xffb020, 7);
          if (!Kit.motion.reduced()) shakeT = 0.4;
          flash();
          if (J) { J.impact(0.9); if (!e.saved) J.fail(); }
          if (e.saved) pop('الدرع أنقذك! 🛡', '#7fd0ff');
          else if (kind === 'route') { pop('اصطدام! 💥', '#ff5a70'); hint(BUMP_TIP[e.k] || ''); hintT = 2.2; }
          else pop('اصطدام! 💥', '#ff5a70');
          break;
        case 'finish': if (J) J.levelUp(); pop('وصلت المحطة! 🚉', '#7dffb0'); burst(bx, 2, -2, 30, 0x7dffb0, 9); say('وصلت المحطة'); settle(e); break;
        case 'over': say('انتهى السباق'); settle(e); break;
      }
    }
    evs.length = 0;
  }
  // The coach (the first run of 1-1): names the move for the next thing in the runner's lane.
  var COACH = { low: '⬆ اقفز فوق الحاجز!', bar: '⬇ انزلق تحت العارضة!', block: '← → غيّر المسار!', train: '← → غيّر المسار!', ramp: 'اركض على المنحدر إلى السطح! 🚃' };
  function coachStep(dt) {
    if (hintT > 0) { hintT -= dt; if (hintT <= 0) hint(''); return; }
    if (!coach || run.rush > 0) { if (hintFor) hint(''); return; }
    var want = '', items = run.items;
    for (var i = run.next; i < items.length; i++) {
      var it = items[i];
      if (it.z0 > run.dist + 24) break;
      if (it.gone || it.lane !== run.lane || it.z0 < run.dist - 0.5 || it.k === 'coin' || it.k === 'ticket' || it.k === 'shield') continue;
      if (it.k === 'low') want = run.air ? '' : COACH.low;
      else if (it.k === 'bar') want = run.slide > 0 ? '' : COACH.bar;
      else if (it.k === 'train' && it.ramp) want = run.roof ? '' : COACH.ramp;
      else want = COACH[it.k] || '';
      break;
    }
    hint(want);
  }

  /* ------------------------------------------------------------ the demo on the title */
  function demoBot(st) {
    var r = RR.nextRow(st);
    if (st.lane !== r.p) RR.move(st, r.p - st.lane);
    var dz = r.z - st.dist;
    if (r.act === 'jump' && !st.air && dz > st.speed * 0.13 && dz < st.speed * 0.3) RR.jump(st);
    if (r.act === 'slide' && st.slide <= 0.05 && dz > 0 && dz < st.speed * 0.4) RR.duck(st);
  }
  function stepDemo(dt) {
    if (!demo || demo.done || demo.dist > 500) { demo = RR.create(RR.ROUTES[4], 0.3, 11); demo.god = true; dressTown(1); }
    demoBot(demo);
    RR.step(demo, dt);
    demo.ev.length = 0;
    runPhase += dt * demo.speed * 0.95;
  }

  /* ------------------------------------------------------------ loop */
  function update(dt) {
    if (mode === 'pause') return;
    clock += dt;
    if (flashT > 0) { flashT -= dt; if (flashT <= 0) $('flash').classList.remove('on'); }
    stepSparks(dt);
    if (shakeT > 0) shakeT = Math.max(0, shakeT - dt);
    if (mode !== 'play') {
      if (mode === 'title' || mode === 'map' || mode === 'skins') stepDemo(dt);
      return;
    }
    if (!run) return;
    if (settled) {
      Kit.stats.busy();
      overIn -= dt;
      runPhase += dt * 4;
      if (overIn <= 0) showOver();
      return;
    }
    RR.step(run, dt);
    handle();
    if (kind === 'route') coachStep(dt);
    runPhase += dt * run.speed * 0.95;
    var warn = false;
    for (var k = run.next; k < run.items.length; k++) {
      var it = run.items[k];
      if (it.z0 > run.dist + 120) break;
      if (it.move && it.started != null && !it.gone && it.lane === run.lane && it.z0 - RR.trainZ(it, run.t) > run.dist + 4 && run.rush <= 0) { warn = true; break; }
    }
    $('warn').hidden = !warn;
    paintHud();
    Kit.keys.endFrame();
  }
  function poseKid(st, phase) {
    var x = st.x, y = st.y, rush = st.rush > 0, air = st.air && !rush, slide = st.slide > 0;
    kid.position.set(x, y, 0);
    var sw2 = Math.sin(phase) * (air ? 0.25 : 0.85);
    parts.cart.visible = rush;
    parts.flame.scale.set(1, 0.7 + Math.abs(Math.sin(clock * 30)) * 0.6, 1);
    if (rush) { sw2 = 0; parts.body.position.y = 0.95 + 0.45; parts.body.rotation.x = -0.05; }
    else { parts.body.rotation.x = slide ? 1.15 : air ? -0.15 : 0.08; parts.body.position.y = slide ? 0.45 : 0.95 + (air ? 0 : Math.abs(Math.cos(phase)) * 0.06); }
    parts.legL.rotation.x = rush ? 0 : air ? -0.9 : sw2; parts.legR.rotation.x = rush ? 0 : air ? 0.4 : -sw2;
    parts.armL.rotation.x = rush ? -2.6 : -sw2 * 0.9; parts.armR.rotation.x = rush ? -2.6 : sw2 * 0.9;
    kid.rotation.z = (RR.laneX(st.lane) - x) * -0.08;
    kid.visible = !(st.ghost > 0 && Math.floor(clock * 12) % 2);
    parts.bubble.visible = !!st.shield;
    var g = rush ? RR.SKY - 0.15 : RR.groundAt(st, x, st.dist);
    shadow.reset(); shadow.add(x, 0.02 + g, 0, 1.3 - Math.min(0.6, (y - g) * 0.12), 1.0); shadow.commit();
  }
  function render() {
    var playing = mode === 'play' && run && !settled;
    var live = mode === 'play' || mode === 'title' || mode === 'map' || mode === 'skins';
    if (!live && !dirty) return;
    if (!dirty && !pace.mayDraw(performance.now(), playing)) return;
    dirty = false;
    var st = (mode === 'play' || mode === 'pause' || mode === 'over') && run ? run : demo;
    if (!st) { demo = RR.create(RR.ROUTES[4], 0.3, 11); demo.god = true; st = demo; }
    if (st === demo && town !== 1) dressTown(1);
    var d = st.dist, t = clock;
    drawScenery(d);
    drawItems(st, d, t);
    poseKid(st, runPhase);
    var sx = shakeT > 0 ? Math.sin(clock * 83) * shakeT * 0.5 : 0, k = playing ? 0.12 : 1;
    camX += (st.x * 0.55 - camX) * (playing ? 0.18 : 1);
    camY += (3.5 + st.y * 0.85 - camY) * (playing ? 0.12 : 1);
    if (st === demo && mode !== 'play') {
      camera.position.set(2.8 + st.x * 0.3, 2.6 + st.y * 0.5, 5.6);
      camera.lookAt(st.x * 0.5, 1.3 + st.y * 0.5, -6);
    } else {
      camera.position.set(camX + sx, camY, 6.6);
      camera.lookAt(st.x * 0.75, 1.3 + st.y * 0.8, -9);
    }
    var fov = baseFov + (st.rush > 0 ? 8 : 0) + Math.max(0, st.speed - 12) * 0.5;
    if (Math.abs(camera.fov - fov) > 0.05) { camera.fov += (fov - camera.fov) * (k < 1 ? 0.1 : 1); camera.updateProjectionMatrix(); }
    renderer.render(scene, camera);
    pace.markDrawn();
  }

  // build every shader now, not when something first appears mid-run
  demo = RR.create(RR.ROUTES[4], 0.3, 11); demo.god = true;
  dressTown(1);
  [lowM, legM, barM, crateM, carM, roofM, faceM, lightM, rampM, coinM, ticketM, shieldPickM, skyRailM, sparkM].forEach(function (m) { put(m, 0, 0, -50, 0, 1, 1, 1); m.count = 1; });
  parts.cart.visible = true; parts.bubble.visible = true;
  try { renderer.compile(scene, camera); renderer.render(scene, camera); } catch (e) { /* drawn on first use */ }
  parts.cart.visible = false; parts.bubble.visible = false;
  dirty = true;

  /* ------------------------------------------------------------ test and debug hook */
  var r2 = function (v) { return Math.round(v * 100) / 100; };
  window.__game = {
    get state() {
      var r = run;
      return {
        mode: mode, kind: kind, route: idx, id: kind === 'endless' ? 'endless' : 'w' + shortId(idx),
        x: r ? r2(r.x) : 0, y: r ? r2(r.y) : 0, lane: r ? r.lane : 1, dist: r ? r2(r.dist) : 0, speed: r ? r2(r.speed) : 0,
        score: r ? RR.score(r) : 0, coins: r ? r.coins : 0, tickets: r ? r.tickets : 0, hits: r ? r.hits : 0, combo: r ? r.combo : 0,
        meter: r ? r.meter : 0, rush: !!(r && r.rush > 0), shield: !!(r && r.shield), slide: !!(r && r.slide > 0), air: !!(r && r.air), roof: !!(r && r.roof),
        done: !!(r && r.done), over: !!(r && r.over), stars: settled && settled.stars || 0, len: r ? r.len : 0,
        coach: coach, hint: hintFor, tier: kind === 'endless' ? ddaRun.tier : dda.tier, skin: save.skin
      };
    },
    get save() { return JSON.parse(JSON.stringify(save)); },
    get sparks() { return sparks.length; },
    get god() { return god; },
    set god(v) { god = !!v; if (run) run.god = god; },
    restart: again,
    start: function (i, k) { start(i == null ? nextRoute() : i, k || 'route'); },
    run: function () { return run; },
    // tests: clears the track just ahead of the runner and puts one obstacle in its lane
    put: function (k, ahead) {
      var r = run, z = r.dist + (ahead || 14);
      r.items.forEach(function (it) { if (it.k !== 'coin' && it.k !== 'ticket' && it.z1 > r.dist - 2 && it.z0 < z + 40) it.gone = true; });
      var it2 = { k: k, lane: r.lane, z0: z, z1: z + (k === 'train' ? RR.CAR * 2 : RR.DEPTH[k] || 0.5), cars: 2, ramp: false, move: 0, run: 0, y: 1.1 };
      var at = 0;
      while (at < r.items.length && r.items[at].z0 < z) at++;
      r.items.splice(at, 0, it2);
      return it2;
    }
  };

  setMode('title');
  Kit.loop(update, render, { paused: function () { return mode !== 'play'; } });
  Kit.ready();
})();

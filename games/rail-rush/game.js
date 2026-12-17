/* عدّاء السكة — the 3D track (Three.js, instanced and pooled, no shadows), the runner, the
 * screens, input (keys and swipes), sound, saves and statistics around the pure rules
 * (engine.js). Kit.dda sets the speed and how close the obstacles stand at every start. */
(function () {
  'use strict';
  var Kit = window.Kit, RR = window.RR, THREE = window.THREE, J = Kit.juice;
  var $ = function (id) { return document.getElementById(id); };
  function LTR(v) { return '\u2066' + v + '\u2069'; }
  var canvas = $('gl'), LANE = RR.LANE, PER = RR.PER;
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

  /* ------------------------------------------------------------ renderer */
  var dirty = true;
  var gfx = Kit.gfx('rail-rush', { apply: function () { resize(); } });
  var wgl = Kit.webgl.createRenderer(canvas, { gfx: gfx, softRatio: 0.65, alpha: false, noGL: { hide: 'title', callFail: true } });
  if (!wgl) return;
  var renderer = wgl.renderer;
  var pace = Kit.webgl.pacer(renderer, { software: wgl.software });
  var scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(62, 16 / 9, 0.1, 230);
  scene.fog = new THREE.Fog(0xcfeeff, 50, 160);
  var hemi = new THREE.HemisphereLight(0xffffff, 0x7a8a6a, 1.15), sun = new THREE.DirectionalLight(0xffffff, 0.95);
  sun.position.set(-4, 10, 6);
  scene.add(hemi, sun);
  function resize() {
    if (!renderer) return;
    var w = Math.max(1, window.innerWidth), h = Math.max(1, window.innerHeight);
    renderer.setPixelRatio(Kit.webgl.pixelRatio({ gfx: gfx, software: wgl.software, softRatio: 0.65 }));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = w / h < 1.4 ? 70 : 62;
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
  }, false);
  var winGlow = tex(64, 128, function (c, w, h) {
    c.fillStyle = '#000'; c.fillRect(0, 0, w, h);
    for (var y = 8; y < h - 8; y += 20) for (var x = 6; x < w - 6; x += 20) { c.fillStyle = (x * y) % 3 ? '#ffe9a8' : '#222'; c.fillRect(x, y, 12, 13); }
  }, false);
  var trainTex = tex(256, 64, function (c, w, h) {
    c.fillStyle = '#ffffff'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#2b3550'; for (var x = 14; x < w - 20; x += 40) { c.beginPath(); c.roundRect(x, 12, 28, 22, 5); c.fill(); }
    c.fillStyle = '#d0d6e6'; c.fillRect(0, 44, w, 6);
    c.fillStyle = '#1c1a3a'; c.fillRect(0, h - 6, w, 6);
  }, false);
  var faceTex = tex(128, 128, function (c, w, h) {
    c.fillStyle = '#ffffff'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#2b3550'; c.beginPath(); c.roundRect(16, 14, 96, 46, 10); c.fill();
    c.fillStyle = '#ffe14d'; c.beginPath(); c.arc(30, 92, 11, 0, 7); c.arc(98, 92, 11, 0, 7); c.fill();
    c.fillStyle = '#1c1a3a'; c.fillRect(48, 82, 32, 20);
  }, false);
  var stripeTex = tex(128, 32, function (c, w, h) {
    c.fillStyle = '#ffffff'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#ff3b3b'; for (var x = -32; x < w; x += 32) { c.beginPath(); c.moveTo(x, h); c.lineTo(x + 16, 0); c.lineTo(x + 32, 0); c.lineTo(x + 16, h); c.fill(); }
  }, false);
  var barTex = tex(128, 32, function (c, w, h) {
    c.fillStyle = '#ffd23f'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#1c1a3a'; for (var x = -32; x < w; x += 32) { c.beginPath(); c.moveTo(x, h); c.lineTo(x + 16, 0); c.lineTo(x + 32, 0); c.lineTo(x + 16, h); c.fill(); }
  }, false);
  var blockTex = tex(64, 128, function (c, w, h) {
    c.fillStyle = '#ff9f1c'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#ffffff'; c.fillRect(0, 20, w, 14); c.fillRect(0, 60, w, 14); c.fillRect(0, 100, w, 14);
    c.fillStyle = '#1c1a3a'; c.font = 'bold 34px sans-serif'; c.textAlign = 'center'; c.fillText('!', w / 2, 56);
  }, false);
  var rampTex = tex(64, 128, function (c, w, h) {
    c.fillStyle = '#c98b4b'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#a86b33'; for (var y = 0; y < h; y += 16) c.fillRect(0, y, w, 3);
    c.fillStyle = '#ffd23f'; c.beginPath(); c.moveTo(w / 2, 20); c.lineTo(w - 14, 50); c.lineTo(14, 50); c.fill();
  }, false);
  var ticketTex = tex(96, 64, function (c, w, h) {
    c.fillStyle = '#ffd23f'; c.beginPath(); c.roundRect(2, 2, w - 4, h - 4, 10); c.fill();
    c.strokeStyle = '#b07a00'; c.lineWidth = 4; c.stroke();
    c.fillStyle = '#b07a00'; c.font = 'bold 34px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('★', w / 2, h / 2 + 2);
  }, false);

  /* ------------------------------------------------------------ the world */
  var LAMBERT = function (o) { return new THREE.MeshLambertMaterial(o); };
  var track = new THREE.Mesh(new THREE.PlaneGeometry(LANE * 3 + 0.6, 240), LAMBERT({ map: trackTex }));
  track.rotation.x = -Math.PI / 2; track.position.set(0, 0, -110);
  trackTex.repeat.set(1, 240 / 3.2);
  scene.add(track);
  var groundMat = LAMBERT({ color: 0x7ccf5a }), ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 260), groundMat);
  ground.rotation.x = -Math.PI / 2; ground.position.set(0, -0.02, -110);
  scene.add(ground);
  var walkMat = LAMBERT({ color: 0xf2e6cf });
  [-1, 1].forEach(function (s) {
    var walk = new THREE.Mesh(new THREE.PlaneGeometry(4, 240), walkMat);
    walk.rotation.x = -Math.PI / 2; walk.position.set(s * (LANE * 1.5 + 2.3), 0.01, -110);
    scene.add(walk);
  });
  var hills = new THREE.Group();
  for (var hi = 0; hi < 7; hi++) {
    var hill = new THREE.Mesh(new THREE.ConeGeometry(30 + hi * 3, 26 + (hi % 3) * 8, 7), LAMBERT({ color: [0x5fa86b, 0x6dbb72, 0x4f9a5e][hi % 3] }));
    hill.position.set((hi - 3) * 34, 8, -205 - (hi % 2) * 14);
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
  var treeTop = pool(new THREE.IcosahedronGeometry(1.6, 0), LAMBERT({ color: 0x3fae55, flatShading: true }), 40, true);
  var treeTrunk = pool(new THREE.CylinderGeometry(0.18, 0.24, 1.6, 6), LAMBERT({ color: 0x7a4f2b }), 40);
  var posts = pool(new THREE.CylinderGeometry(0.08, 0.08, 4.2, 6), LAMBERT({ color: 0x4a5068 }), 24);
  var lampHeads = pool(new THREE.BoxGeometry(0.7, 0.18, 0.35), new THREE.MeshBasicMaterial({ color: 0xfff3c4 }), 24);
  var barrierM = pool(box, LAMBERT({ map: stripeTex }), 30);
  var legM = pool(box, LAMBERT({ color: 0x4a5068 }), 120);
  var barM = pool(box, LAMBERT({ map: barTex }), 30);
  var blockM = pool(box, LAMBERT({ map: blockTex }), 24);
  var carM = pool(box, LAMBERT({ map: trainTex }), 50, true);
  var roofM = pool(box, LAMBERT({ color: 0xdfe4ee }), 50);
  var faceM = pool(box, LAMBERT({ map: faceTex, emissive: 0x000000 }), 24, true);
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
  var coinM = pool(coinGeo, LAMBERT({ color: 0xffc21a, emissive: 0x6b4a00 }), 220);
  var ticketM = pool(new THREE.BoxGeometry(1.1, 0.72, 0.08), LAMBERT({ map: ticketTex, emissive: 0x5a4200 }), 6);
  var powerM = pool(new THREE.IcosahedronGeometry(0.5, 1), LAMBERT({ color: 0xffffff, emissive: 0x222222, flatShading: true }), 8, true);
  var sparkM = pool(new THREE.OctahedronGeometry(0.16, 0), new THREE.MeshBasicMaterial({ color: 0xfff27a }), 60);
  var shadow = Kit.webgl.blobShadowPool(scene, 1, { size: 64, opacity: 0.45 });

  // the runner: a little kid from behind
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
  for (var s = -1; s <= 1; s += 2) for (var i = 0; i < 26; i++) { var b = { side: s, kind: 'b' }; newBuilding(b, i * 10 + rnd() * 3); scen.push(b); }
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

  var town = 0;
  function dressTown(ti) {
    town = ti;
    var T = RR.TOWNS[ti];
    scene.background = new THREE.Color(T.sky);
    scene.fog.color.setHex(T.fog);
    groundMat.color.setHex(T.ground);
    hills.visible = !!T.hills;
    hemi.intensity = T.night ? 0.65 : 1.15; sun.intensity = T.night ? 0.25 : 0.95;
    buildMat.emissive.setHex(T.night ? 0xffffff : 0x000000);
    walkMat.color.setHex(T.night ? 0x6b6f8a : 0xf2e6cf);
    dirty = true;
  }

  function drawScenery(d) {
    var T = RR.TOWNS[town], n = 0;
    for (var i = 0; i < scen.length; i++) {
      var b = scen[i];
      if (b.z < d - 12) newBuilding(b, b.z + SPAN);
      put(buildings, n, b.x, b.h / 2, -(b.z - d), b.w, b.h, b.d);
      buildings.setColorAt(n, COL.setHex(T.side[b.c]));
      n++;
    }
    done(buildings, n);
    var tn = 0;
    for (var k = 0; k < trees.length; k++) {
      var tr = trees[k];
      if (tr.z < d - 12) tr.z += 270;
      var tx = tr.side * (LANE * 1.5 + 3.6), tz = -(tr.z - d);
      put(treeTop, tn, tx, 2.6 * tr.s, tz, tr.s, tr.s * 1.1, tr.s);
      treeTop.setColorAt(tn, COL.setHex(T.night ? 0x2e6b4f : [0x3fae55, 0x52c46a, 0x2f9a4a][tr.c]));
      put(treeTrunk, tn, tx, 0.8 * tr.s, tz, tr.s, tr.s, tr.s);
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
  function drawItems(st, d, t) {
    var n = { bar: 0, barrier: 0, leg: 0, block: 0, car: 0, roof: 0, face: 0, ramp: 0, coin: 0, ticket: 0, power: 0 };
    var T = RR.TOWNS[town];
    for (var i = st.next; i < st.items.length; i++) {
      var it = st.items[i];
      if (it.z0 > d + 140) break;
      if (it.gone || it.z1 < d - 8) continue;
      // pick-ups and small things behind the runner would fill the camera: drop them
      if (it.k !== 'train' && it.z1 < d - (it.k === 'ramp' ? 4 : 0.6)) continue;
      var x = it.lane * LANE, z = -(it.z0 - d);
      if (it.k === 'barrier') {
        put(barrierM, n.barrier++, x, 0.72, z, 1.9, 0.42, 0.18);
        put(legM, n.leg++, x - 0.75, 0.38, z, 0.1, 0.76, 0.1); put(legM, n.leg++, x + 0.75, 0.38, z, 0.1, 0.76, 0.1);
      } else if (it.k === 'bar') {
        put(barM, n.bar++, x, RR.BAR_Y + 0.22, z, 2.1, 0.38, 0.22);
        put(legM, n.leg++, x - 1.0, (RR.BAR_Y + 0.4) / 2, z, 0.12, RR.BAR_Y + 0.4, 0.12); put(legM, n.leg++, x + 1.0, (RR.BAR_Y + 0.4) / 2, z, 0.12, RR.BAR_Y + 0.4, 0.12);
      } else if (it.k === 'block') {
        put(blockM, n.block++, x, 1.2, z - 0.4, 1.9, 2.4, 0.8);
      } else if (it.k === 'train') {
        var col = it.move ? 0xff5d5d : T.side[(i * 7) % T.side.length];
        for (var c = 0; c < it.cars; c++) {
          var cz = -(it.z0 + c * RR.CAR + RR.CAR / 2 - d);
          put(carM, n.car, x, RR.TRAIN_H / 2 + 0.05, cz, 2.1, RR.TRAIN_H - 0.1, RR.CAR - 0.5);
          carM.setColorAt(n.car++, COL.setHex(col));
          put(roofM, n.roof++, x, RR.TRAIN_H + 0.02, cz, 1.9, 0.12, RR.CAR - 0.7);
        }
        put(faceM, n.face, x, RR.TRAIN_H / 2 + 0.05, z + 0.03, 2.1, RR.TRAIN_H - 0.1, 0.08);
        faceM.setColorAt(n.face++, COL.setHex(it.rolling ? 0xffffff : col));
      } else if (it.k === 'ramp') {
        put(rampM, n.ramp++, x, 0, -(it.z0 - d), 1.9, RR.TRAIN_H, RR.RAMP);
      } else if (it.k === 'coin') {
        put(coinM, n.coin++, x, it.y, z, 1, 1, 1, t * 4 + it.z0);
      } else if (it.k === 'ticket') {
        put(ticketM, n.ticket++, x, it.y + Math.sin(t * 3) * 0.12, z, 1, 1, 1, Math.sin(t * 2) * 0.5);
      } else if (it.k === 'magnet' || it.k === 'shield' || it.k === 'heart') {
        put(powerM, n.power, x, it.y + Math.sin(t * 3) * 0.15, z, 1, 1, 1, t * 2);
        powerM.setColorAt(n.power++, COL.setHex(it.k === 'magnet' ? 0xff4b6e : it.k === 'shield' ? 0x4dc3ff : 0xff5d9e));
      }
    }
    done(barrierM, n.barrier); done(legM, n.leg); done(barM, n.bar); done(blockM, n.block); done(carM, n.car); done(roofM, n.roof); done(faceM, n.face);
    done(rampM, n.ramp); done(coinM, n.coin); done(ticketM, n.ticket); done(powerM, n.power);
    var sn = 0;
    for (var k = sparks.length - 1; k >= 0; k--) {
      var p = sparks[k];
      if (p.life <= 0) { sparks.splice(k, 1); continue; }
      put(sparkM, sn++, p.x, p.y, p.z, p.life * 2, p.life * 2, p.life * 2, p.life * 8);
      if (sn >= 60) break;
    }
    done(sparkM, sn);
  }
  function burst(x, y, z, n) {
    if (Kit.motion.reduced()) return;
    for (var i = 0; i < n; i++) sparks.push({ x: x, y: y, z: z, vx: (Math.random() - 0.5) * 5, vy: 2 + Math.random() * 4, vz: (Math.random() - 0.5) * 3, life: 0.45 });
    if (sparks.length > 60) sparks.splice(0, sparks.length - 60);
  }

  /* ------------------------------------------------------------ state and screens */
  var mode = 'title', kind = 'route', idx = 0, run = null, roundOpen = false, settled = null, overAt = 0, clock = 0;
  var god = false, coach = 0, hintFor = '', hintIt = null, shakeT = 0, demoD = 0, runPhase = 0, flashT = 0;
  function shortId(i) { return (Math.floor(i / PER) + 1) + '-' + (i % PER + 1); }
  function townName(i) { return RR.TOWNS[Math.floor(i / PER)].name; }
  function nextRoute() {
    if (fresh) return 0;
    var open = RR.unlocked(save);
    for (var i = 0; i <= open; i++) if (!save.stars[i]) return i;
    return open;
  }
  var SCREENS = { title: 'title', map: 'map', skins: 'skins', pause: 'pause', over: 'over' };
  function setMode(m) {
    mode = m;
    for (var k in SCREENS) $(SCREENS[k]).hidden = k !== m;
    $('hud').hidden = !(m === 'play' || m === 'pause');
    $('pauseBtn').hidden = m !== 'play';
    document.body.dataset.mode = m;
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
    $('titleBest').textContent = open ? save.best + 'م' : '🔒';
    var seen = store.get('skinsSeen', 0), tot = RR.totalStars(save);
    $('skinNew').hidden = !RR.SKINS.some(function (k) { return k.need > seen && k.need <= tot; });
    if (!run) dressTown(Math.floor(n / PER));
  }
  function paintMap() {
    var open = RR.unlocked(save), html = '';
    $('mapStars').textContent = RR.totalStars(save) + '⭐';
    RR.TOWNS.forEach(function (T, ti) {
      html += '<div class="world"><h3><i style="background:#' + T.sky.toString(16).padStart(6, '0') + '"></i>' + T.name + '</h3><div class="lv">';
      for (var j = 0; j < PER; j++) {
        var i = ti * PER + j, n = save.stars[i];
        html += '<button type="button" class="lvl' + (i === idx && kind === 'route' ? ' cur' : '') + '" data-route="' + i + '"' + (i > open ? ' disabled' : '') + '>' +
          '<span dir="ltr">' + (i > open ? '🔒' : shortId(i)) + '</span><small dir="ltr">' + (i > open ? '' : '★★★'.slice(0, n) + '☆☆☆'.slice(0, 3 - n)) + '</small></button>';
      }
      html += '</div></div>';
    });
    $('towns').innerHTML = html;
  }
  var SKIN_NAMES = { orange: 'برتقالي', blue: 'أزرق', green: 'أخضر', pink: 'وردي', purple: 'بنفسجي', gold: 'ذهبي' };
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
    run = RR.create(def, dda.level, 1 + Math.floor(Math.random() * 1e9));
    run.god = god;
    dressTown(kind === 'endless' ? 3 : Math.floor(idx / PER));
    settled = null; sparks.length = 0; shakeT = 0; hintFor = ''; hudCache = {};
    coach = kind === 'route' && idx === 0 && !save.coach ? 1 : 0;
    if (coach) Kit.stats.tutorial('start');
    roundOpen = true;
    Kit.stats.round(kind === 'endless' ? 'endless' : 'w' + shortId(idx));
    if (kind === 'route') Kit.track.tier(dda.tier);
    Kit.keys.reset();
    $('routeName').textContent = kind === 'endless' ? 'بلا نهاية · أفضل ' + LTR(save.best + 'م') : townName(idx) + ' · ' + LTR(shortId(idx));
    document.querySelector('.prog').classList.toggle('endless', kind === 'endless');
    $('ticketBox').hidden = kind === 'endless';
    paintHud();
    setMode('play');
    pop(kind === 'endless' ? 'اركض بلا نهاية! ♾' : 'إلى المحطة! 🚉');
    if (J) J.select();
  }
  function closeRound() { if (roundOpen) { roundOpen = false; Kit.stats.end('quit'); } }
  function settle(e) {
    if (!roundOpen) return;
    roundOpen = false;
    if (kind === 'endless') {
      Kit.stats.end('end', Math.floor(run.dist));
      settled = { endless: true, dist: Math.floor(run.dist), coins: run.coins, news: RR.recordEndless(save, run.dist, run.coins) };
    } else if (e.type === 'finish') {
      Kit.stats.end('win', run.coins);
      dda.result(e.stars === 3 ? 1 : e.stars === 2 ? 0.8 : 0.55);
      settled = { won: true, stars: e.stars, coins: run.coins, tickets: run.tickets, hits: run.hits, news: RR.record(save, idx, { stars: e.stars, tickets: run.tickets, coins: run.coins }) };
      if (coach) endCoach();
      fresh = false;
    } else {
      Kit.stats.end('lose', run.coins);
      dda.result(run.dist / run.len > 0.6 ? 0.3 : 0.1);
      save.coins += run.coins;
      settled = { won: false, stars: 0, coins: run.coins, tickets: run.tickets, hits: run.hits, part: run.dist / run.len };
    }
    persist();
    overAt = 1.1;
  }
  function endCoach() { if (!coach) return; coach = 0; save.coach = true; Kit.stats.tutorial('done'); persist(); }
  function showOver() {
    var r = settled, stars = $('overStars').children;
    if (r.endless) {
      $('overTitle').textContent = r.news.newBest ? 'رقم قياسي جديد! 🏆' : 'أحسنت الجري! 🏃';
      $('overSub').textContent = 'بلا نهاية';
      $('overStars').hidden = true;
      $('oALabel').textContent = 'المسافة'; $('oA').textContent = r.dist + 'م';
      $('oBLabel').textContent = 'عملات'; $('oB').textContent = String(r.coins);
      $('oCLabel').textContent = 'الأفضل'; $('oC').textContent = save.best + 'م';
      $('overNews').hidden = true;
      $('nextBtn').hidden = true;
    } else {
      $('overTitle').textContent = !r.won ? 'كدت تصل! 💪' : r.stars === 3 ? 'بطل السكة! 🏆' : 'وصلت المحطة! 🚉';
      $('overSub').textContent = townName(idx) + ' · ' + LTR(shortId(idx));
      $('overStars').hidden = false;
      for (var i = 0; i < 3; i++) stars[i].className = i < r.stars ? 'on' : '';
      $('oALabel').textContent = 'عملات'; $('oA').textContent = String(r.coins);
      $('oBLabel').textContent = 'تذاكر'; $('oB').textContent = r.tickets + '/3';
      $('oCLabel').textContent = 'اصطدام'; $('oC').textContent = String(r.hits);
      var news = '';
      if (!r.won) news = 'وصلت إلى ' + LTR(Math.round(r.part * 100) + '%') + ' من الطريق. القلوب ❤ تحميك من 3 اصطدامات';
      else if (r.news.skin) news = 'ملابس جديدة! 👕';
      else if (r.news.opened >= 0 && r.news.opened % PER === 0) news = 'مدينة جديدة: ' + townName(r.news.opened) + '!';
      else if (r.news.opened === PER) news = 'فُتح الجري بلا نهاية ♾';
      else if (r.stars < 3) news = r.tickets < 3 ? 'النجمة الثالثة: اجمع التذاكر الذهبية الثلاث 🎫' : 'النجمة الثانية: اصطدام واحد على الأكثر';
      if (r.won && idx === PER - 1 && r.news.opened >= 0) news = 'فُتح الجري بلا نهاية ♾ ومدينة جديدة!';
      $('overNews').hidden = !news;
      $('overNews').textContent = news;
      $('nextBtn').hidden = !r.won || idx >= RR.COUNT - 1;
    }
    $('againBtn').textContent = r.won === false ? '↻ حاول مجددًا' : '↻ مرة أخرى';
    overAt = performance.now();
    setMode('over');
    if (J && r.stars) for (var s = 1; s <= r.stars; s++) J.star(s);
  }

  /* ------------------------------------------------------------ HUD */
  var hudCache = {};
  function paintHud() {
    if (!run) return;
    var h = '', i;
    if (hudCache.hearts !== run.hearts) { for (i = 0; i < RR.HEARTS; i++) h += '<span' + (i < run.hearts ? '' : ' class="off"') + '>❤️</span>'; $('hearts').innerHTML = h; hudCache.hearts = run.hearts; }
    if (hudCache.coins !== run.coins) { $('coins').textContent = String(run.coins); hudCache.coins = run.coins; }
    if (hudCache.tickets !== run.tickets) { h = ''; for (i = 0; i < 3; i++) h += '<span class="tk' + (i < run.tickets ? '' : ' off') + '">★</span>'; $('tickets').innerHTML = h; hudCache.tickets = run.tickets; }
    var p = run.len ? Math.min(1, run.dist / run.len) : 0;
    $('progFill').style.width = (p * 100).toFixed(1) + '%';
    $('progRunner').style.right = (p * 100).toFixed(1) + '%';
    var pw = (run.magnet > 0 ? '<span>🧲 ' + LTR(Math.ceil(run.magnet)) + '</span>' : '') + (run.shield > 0 ? '<span>🛡</span>' : '');
    if (hudCache.pw !== pw) { $('powers').innerHTML = pw; hudCache.pw = pw; }
  }
  var popT = 0;
  function pop(text) {
    var el = $('pop');
    el.textContent = text;
    el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
    $('live').textContent = text;
  }

  /* ------------------------------------------------------------ input */
  function act(a) {
    if (mode !== 'play' || !run) return;
    var ok = a === 'left' ? RR.move(run, -1) : a === 'right' ? RR.move(run, 1) : a === 'jump' ? RR.jump(run) : RR.duck(run);
    if (ok && coach && hintIt) { hintIt.ack = true; hintIt = null; hintFor = ''; $('hint').hidden = true; }
    handle();
  }
  function pause() { if (mode === 'play') { Kit.keys.reset(); setMode('pause'); } }
  function resume() { if (mode === 'pause') setMode('play'); }
  Kit.lifecycle({ pause: pause, reset: function () { Kit.keys.reset(); } });
  document.addEventListener('keydown', function (e) {
    if (!Kit.isGameKeyEvent(e)) return;
    var c = e.code;
    if (c === 'Escape' || c === 'KeyP') {
      if (mode === 'play') pause();
      else if (mode === 'pause') resume();
      else if (c === 'Escape' && (mode === 'map' || mode === 'skins')) setMode('title');
      else if (c === 'Escape' && mode === 'over') setMode(kind === 'endless' ? 'title' : 'map');
      return;
    }
    if (e.repeat) return;
    if (mode === 'play') {
      if (c === 'ArrowLeft' || c === 'KeyA') act('left');
      else if (c === 'ArrowRight' || c === 'KeyD') act('right');
      else if (c === 'ArrowUp' || c === 'KeyW' || c === 'Space') act('jump');
      else if (c === 'ArrowDown' || c === 'KeyS') act('duck');
      return;
    }
    if (mode === 'title' && (c === 'Enter' || c === 'NumpadEnter' || c === 'Space')) { e.preventDefault(); start(nextRoute(), 'route'); }
    else if (mode === 'pause' && (c === 'Enter' || c === 'Space')) { e.preventDefault(); resume(); }
    else if (mode === 'over' && performance.now() - overAt > 600) {
      if (c === 'KeyR') start(idx, kind);
      else if ((c === 'Enter' || c === 'NumpadEnter') && !$('nextBtn').hidden) { e.preventDefault(); start(idx + 1, 'route'); }
    }
  });
  // swipes (mouse or finger): left/right changes lane, up jumps, down slides, a tap jumps
  var sw = null;
  canvas.addEventListener('pointerdown', function (e) { if (mode === 'play') sw = { x: e.clientX, y: e.clientY, done: false }; });
  window.addEventListener('pointermove', function (e) {
    if (!sw || sw.done) return;
    var dx = e.clientX - sw.x, dy = e.clientY - sw.y, m = Math.max(28, Math.min(window.innerWidth, window.innerHeight) * 0.05);
    if (Math.abs(dx) < m && Math.abs(dy) < m) return;
    sw.done = true;
    if (Math.abs(dx) > Math.abs(dy)) act(dx < 0 ? 'left' : 'right'); else act(dy < 0 ? 'jump' : 'duck');
  });
  window.addEventListener('pointerup', function () { if (sw && !sw.done) act('jump'); sw = null; });

  $('playBtn').addEventListener('click', function () { start(nextRoute(), 'route'); });
  $('mapBtn').addEventListener('click', function () { if (J) J.tap(); setMode('map'); });
  $('endlessBtn').addEventListener('click', function () { start(0, 'endless'); });
  $('skinBtn').addEventListener('click', function () { if (J) J.tap(); setMode('skins'); });
  $('mapBack').addEventListener('click', function () { setMode('title'); });
  $('skinsBack').addEventListener('click', function () { setMode('title'); });
  $('pauseBtn').addEventListener('click', pause);
  $('resumeBtn').addEventListener('click', resume);
  $('restartBtn').addEventListener('click', function () { start(idx, kind); });
  $('menuBtn').addEventListener('click', function () { closeRound(); setMode(kind === 'endless' ? 'title' : 'map'); });
  $('againBtn').addEventListener('click', function () { start(idx, kind); });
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
  });

  /* ------------------------------------------------------------ rule events → juice */
  function handle() {
    if (!run) return;
    var evs = run.ev;
    for (var i = 0; i < evs.length; i++) {
      var e = evs[i];
      if (e.type === 'coin') { if (J) J.coin(e.n); burst(run.x, run.y + 1, -0.6, 3); }
      else if (e.type === 'ticket') { Kit.track.hit(); if (J) J.chime(e.n); pop('تذكرة ذهبية! ' + LTR(e.n + '/3') + ' 🎫'); burst(run.x, run.y + 1.4, -0.6, 10); }
      else if (e.type === 'power') { if (J) J.levelUp(); pop(e.k === 'magnet' ? 'مغناطيس العملات! 🧲' : 'درع! 🛡'); }
      else if (e.type === 'shield') { if (J) J.impact(); pop('الدرع حماك! 🛡'); shakeT = 0.2; }
      else if (e.type === 'heart') { if (J) J.chime(3); pop('قلب إضافي! ❤'); }
      else if (e.type === 'jump') { if (J) J.jump(); }
      else if (e.type === 'land') { if (J && run.y < 0.1) J.land(); }
      else if (e.type === 'slide') { if (J) J.whoosh(); }
      else if (e.type === 'bump' || e.type === 'edge') { if (J) J.tap(); shakeT = Math.max(shakeT, 0.12); }
      else if (e.type === 'hit') {
        Kit.track.miss();
        if (J) J.error();
        shakeT = 0.35; flashT = 0.2;
        $('flash').classList.add('on');
        pop(e.hearts > 0 ? (e.k === 'barrier' ? 'اقفز فوق الحاجز! ↑' : e.k === 'bar' ? 'انزلق تحت العارضة! ↓' : 'غيّر المسار! ← →') : 'انتهت القلوب!');
      } else if (e.type === 'finish') { if (J) J.levelUp(); pop('وصلت المحطة! 🚉'); burst(run.x, 2, -2, 20); settle(e); }
      else if (e.type === 'over') { if (J) J.fail(); settle(e); }
    }
    evs.length = 0;
  }
  // The coach (first run of 1-1): names the key when something stands in the runner's lane.
  function coachHint() {
    if (!coach || !run) return;
    var want = '', z = run.dist, l = run.lane;
    hintIt = null;
    for (var i = run.next; i < run.items.length; i++) {
      var it = run.items[i];
      if (it.z0 > z + 16) break;
      if (it.gone || it.ack || it.lane !== l || it.z1 < z) continue;
      hintIt = it;
      if (it.k === 'barrier') want = '↑ اقفز فوق الحاجز!';
      else if (it.k === 'bar') want = '↓ انزلق تحت العارضة!';
      else if (it.k === 'block' || it.k === 'train') want = '← → غيّر المسار!';
      if (want) break;
      hintIt = null;
    }
    if (want !== hintFor) { hintFor = want; $('hint').hidden = !want; $('hint').textContent = want; }
  }

  /* ------------------------------------------------------------ loop */
  function update(dt) {
    clock += dt;
    if (flashT > 0) { flashT -= dt; if (flashT <= 0) $('flash').classList.remove('on'); }
    if (mode !== 'play') {
      if (mode === 'title' || mode === 'map' || mode === 'skins') { demoD += dt * 9; runPhase += dt * 9; }
      return;
    }
    if (!run) return;
    if (settled) {
      Kit.stats.busy();
      overAt -= dt;
      runPhase += dt * 4;
      if (overAt <= 0) showOver();
      return;
    }
    RR.step(run, dt);
    handle();
    coachHint();
    runPhase += dt * run.speed * 0.95;
    if (shakeT > 0) shakeT -= dt;
    for (var i = 0; i < sparks.length; i++) { var p = sparks[i]; p.life -= dt; p.vy -= 14 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; }
    var warn = false;
    for (var k = run.next; k < run.items.length; k++) {
      var it = run.items[k];
      if (it.z0 > run.dist + 75) break;
      if (it.rolling && !it.gone && it.lane === run.lane && it.z0 > run.dist) { warn = true; break; }
    }
    $('warn').hidden = !warn;
    paintHud();
    Kit.keys.endFrame();
  }
  function poseKid(x, y, slide, air, inv, phase) {
    kid.position.set(x, y, 0);
    var sw2 = Math.sin(phase) * (air ? 0.25 : 0.85);
    parts.legL.rotation.x = air ? -0.9 : sw2; parts.legR.rotation.x = air ? 0.4 : -sw2;
    parts.armL.rotation.x = -sw2 * 0.9; parts.armR.rotation.x = sw2 * 0.9;
    parts.body.rotation.x = slide ? 1.15 : air ? -0.15 : 0.08;
    parts.body.position.y = slide ? 0.45 : 0.95 + (air ? 0 : Math.abs(Math.cos(phase)) * 0.06);
    kid.visible = !(inv > 0 && Math.floor(inv * 12) % 2);
    shadow.reset(); shadow.add(x, 0.02 + (run ? RR.groundAt(run, Math.round(x / LANE), run.dist) : 0), 0, 1.3 - Math.min(0.6, y * 0.12), 1.0); shadow.commit();
  }
  function render() {
    var playing = mode === 'play' && run && !settled;
    var live = mode === 'play' || mode === 'title' || mode === 'map' || mode === 'skins';
    if (!live && !dirty) return;
    if (!dirty && !pace.mayDraw(performance.now(), playing)) return;
    dirty = false;
    var t = clock;
    if (run && (mode === 'play' || mode === 'pause' || mode === 'over')) {
      var d = run.dist;
      drawScenery(d);
      drawItems(run, d, t);
      poseKid(run.x, run.y, run.slide > 0, run.air, run.inv, runPhase);
      var sx = shakeT > 0 ? (Math.random() - 0.5) * shakeT * 0.8 : 0;
      camera.position.set(run.x * 0.55 + sx, 3.5 + run.y * 0.5, 6.6);
      camera.lookAt(run.x * 0.75, 1.3 + run.y * 0.6, -9);
    } else {
      // the title: the runner on an empty track
      drawScenery(demoD);
      done(barrierM, 0); done(legM, 0); done(barM, 0); done(blockM, 0); done(carM, 0); done(roofM, 0); done(faceM, 0); done(rampM, 0); done(coinM, 0); done(ticketM, 0); done(powerM, 0); done(sparkM, 0);
      poseKid(Math.sin(t * 0.7) * LANE * 0.5, 0, false, false, 0, runPhase);
      camera.position.set(2.6, 2.2, 5.2);
      camera.lookAt(0, 1.3, -4);
    }
    renderer.render(scene, camera);
    pace.markDrawn();
  }

  // build every shader now, not when something first appears mid-run
  try { renderer.compile(scene, camera); } catch (e) { /* drawn on first use */ }

  /* ------------------------------------------------------------ test and debug hook */
  var r2 = function (v) { return Math.round(v * 100) / 100; };
  window.__game = {
    get state() {
      var r = run;
      return {
        mode: mode, kind: kind, route: idx, id: kind === 'endless' ? 'endless' : 'w' + shortId(idx),
        x: r ? r2(r.x) : 0, y: r ? r2(r.y) : 0, lane: r ? r.lane : 0, dist: r ? r2(r.dist) : 0, speed: r ? r2(r.speed) : 0,
        score: r ? r.coins + Math.floor(r.dist) : 0, coins: r ? r.coins : 0, tickets: r ? r.tickets : 0, hearts: r ? r.hearts : 0, hits: r ? r.hits : 0,
        slide: !!(r && r.slide > 0), air: !!(r && r.air), done: !!(r && r.done), over: !!(r && r.over), stars: settled && settled.stars || 0, len: r ? r.len : 0,
        coach: coach, hint: hintFor, tier: dda.tier, skin: save.skin
      };
    },
    get save() { return JSON.parse(JSON.stringify(save)); },
    get sparks() { return sparks.length; },
    get god() { return god; },
    set god(v) { god = !!v; if (run) run.god = god; },
    restart: function () { start(kind === 'endless' ? 0 : idx, kind); },
    start: function (i, k) { start(i, k || 'route'); },
    run: function () { return run; },
    // tests: the next obstacle of a kind ahead in the runner's lane, moved to just ahead
    put: function (k, ahead) {
      var r = run, z = r.dist + (ahead || 12);
      for (var i = r.next; i < r.items.length; i++) { var it = r.items[i]; if (!it.gone && it.z0 > r.dist - 2 && it.z0 < z + 30 && it.k !== 'coin') it.gone = true; }
      var it2 = { k: k, lane: r.lane, z0: z, z1: z + (k === 'train' ? RR.CAR : k === 'block' ? 0.8 : 0.5), cars: 1, move: 0, y: 1 };
      r.items.push(it2); r.items.sort(function (a, b) { return a.z0 - b.z0; });
      r.next = 0;
      return it2;
    }
  };

  setMode('title');
  Kit.loop(update, render, { paused: function () { return mode !== 'play'; } });
  Kit.ready();
})();

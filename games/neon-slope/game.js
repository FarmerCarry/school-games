/* منحدر النيون — the neon course in Three.js (instanced, one light, no shadows), the ball,
 * the screens, input (keys, or holding a side of the screen), sound, saves and statistics
 * around the pure rules (engine.js). Kit.dda sets the speed and how tight the course is. */
(function () {
  'use strict';
  var Kit = window.Kit, NS = window.NS, THREE = window.THREE, J = Kit.juice;
  var $ = function (id) { return document.getElementById(id); };
  function LTR(v) { return '\u2066' + v + '\u2069'; }
  function hex(c) { return '#' + c.toString(16).padStart(6, '0'); }
  var canvas = $('gl'), TW = NS.TW, TL = NS.TL, COLS = NS.COLS, PER = NS.PER, R = NS.R, SLOPE = 0.17;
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

  /* ------------------------------------------------------------ renderer */
  var dirty = true, renderer = null;
  var gfx = Kit.gfx('neon-slope', { apply: function () { resize(); } });
  var wgl = Kit.webgl.createRenderer(canvas, { gfx: gfx, softRatio: 0.65, alpha: false, noGL: { hide: 'title', callFail: true } });
  if (!wgl) return;
  renderer = wgl.renderer;
  var pace = Kit.webgl.pacer(renderer, { software: wgl.software });
  var scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(64, 16 / 9, 0.1, 260);
  scene.fog = new THREE.Fog(0x1c0638, 45, 165);
  var hemi = new THREE.HemisphereLight(0xffffff, 0x6655aa, 1.1);
  scene.add(hemi);
  function resize() {
    if (!renderer) return;
    var w = Math.max(1, window.innerWidth), h = Math.max(1, window.innerHeight);
    renderer.setPixelRatio(Kit.webgl.pixelRatio({ gfx: gfx, software: wgl.software, softRatio: 0.65 }));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = w / h < 1.4 ? 74 : 64;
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
    if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 2;
    return t;
  }
  // a tile: a dark glass square with a bright edge (the instance colour tints the edge)
  var tileTex = tex(64, 64, function (c, w, h) {
    c.fillStyle = '#16123a'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#ffffff'; c.fillRect(0, 0, w, 4); c.fillRect(0, h - 4, w, 4); c.fillRect(0, 0, 4, h); c.fillRect(w - 4, 0, 4, h);
    c.fillStyle = '#5a5490'; c.fillRect(10, 10, w - 20, 2); c.fillRect(10, h - 12, w - 20, 2);
  });
  var blockTex = tex(64, 64, function (c, w, h) {
    c.fillStyle = '#8a0018'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#ff1f3d'; c.fillRect(0, 0, w, 6); c.fillRect(0, h - 6, w, 6); c.fillRect(0, 0, 6, h); c.fillRect(w - 6, 0, 6, h);
    c.fillStyle = '#ffd0da'; c.fillRect(2, 2, w - 4, 2); c.fillRect(2, h - 4, w - 4, 2);
    c.strokeStyle = '#ff5a6e'; c.lineWidth = 4; c.beginPath(); c.moveTo(16, 16); c.lineTo(48, 48); c.moveTo(48, 16); c.lineTo(16, 48); c.stroke();
  });
  var rampTex = tex(64, 64, function (c, w, h) {
    c.fillStyle = '#3d2a00'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#ffd23f'; c.fillRect(0, 0, 5, h); c.fillRect(w - 5, 0, 5, h);
    for (var y = 6; y < h; y += 20) { c.beginPath(); c.moveTo(w / 2, y); c.lineTo(w - 12, y + 12); c.lineTo(w - 20, y + 12); c.lineTo(w / 2, y + 5); c.lineTo(20, y + 12); c.lineTo(12, y + 12); c.fill(); }
  });
  var padTex = tex(64, 64, function (c, w, h) {
    c.clearRect(0, 0, w, h);
    c.fillStyle = '#ffd23f';
    for (var y = 6; y < h; y += 22) { c.beginPath(); c.moveTo(w / 2, y); c.lineTo(w - 8, y + 16); c.lineTo(w - 18, y + 16); c.lineTo(w / 2, y + 7); c.lineTo(18, y + 16); c.lineTo(8, y + 16); c.fill(); }
  });
  var finishTex = tex(64, 16, function (c, w, h) {
    for (var x = 0; x < w; x += 8) for (var y = 0; y < h; y += 8) { c.fillStyle = ((x + y) / 8) % 2 ? '#ffffff' : '#16123a'; c.fillRect(x, y, 8, 8); }
  });
  var ballTex = tex(64, 32, function (c, w, h) {
    c.fillStyle = '#ffffff'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#8890b0'; c.fillRect(0, h / 2 - 3, w, 6);
    for (var x = 0; x < w; x += 16) c.fillRect(x, 0, 4, h);
  });
  var glowTex = tex(64, 64, function (c, w, h) {
    var g = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(0.35, 'rgba(255,255,255,0.35)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
  });
  var gridTex = tex(128, 128, function (c, w, h) {
    c.fillStyle = '#000000'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#ffffff'; c.fillRect(0, 0, w, 3); c.fillRect(0, 0, 3, h);
  }, true);
  var skyCv = document.createElement('canvas'); skyCv.width = 4; skyCv.height = 256;
  var skyTex = new THREE.CanvasTexture(skyCv);
  function paintSky(z) {
    var c = skyCv.getContext('2d'), g = c.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, hex(z.top)); g.addColorStop(0.55, hex(z.sky)); g.addColorStop(0.62, hex(z.sun)); g.addColorStop(0.7, hex(z.sky)); g.addColorStop(1, hex(z.top));
    c.fillStyle = g; c.fillRect(0, 0, 4, 256);
    skyTex.needsUpdate = true;
  }
  scene.background = skyTex;

  /* ------------------------------------------------------------ the world */
  // The course lies in a group tilted downhill: x sideways, y up, z = -distance.
  var course = new THREE.Group();
  course.rotation.x = -SLOPE;
  scene.add(course);
  function pool(geo, mat, n, colors) {
    var m = new THREE.InstancedMesh(geo, mat, n);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    if (colors) { m.setColorAt(0, new THREE.Color(0xffffff)); m.instanceColor.setUsage(THREE.DynamicDrawUsage); }
    m.count = 0; m.frustumCulled = false;
    course.add(m);
    return m;
  }
  var AHEAD = 72, BEHIND = 6, WIN = AHEAD + BEHIND;
  var box = new THREE.BoxGeometry(1, 1, 1);
  var tiles = pool(box, new THREE.MeshBasicMaterial({ map: tileTex }), WIN * COLS, true);
  var blocks = pool(box, new THREE.MeshBasicMaterial({ map: blockTex, fog: false }), 260);
  var rampGeo = (function () {
    var g = new THREE.BufferGeometry(), w = 0.5;
    var p = [-w, 0, 0, w, 0, 0, w, 1, -1, -w, 0, 0, w, 1, -1, -w, 1, -1, -w, 0, 0, -w, 1, -1, -w, 0, -1, w, 0, 0, w, 0, -1, w, 1, -1, -w, 1, -1, w, 1, -1, w, 0, -1, -w, 1, -1, w, 0, -1, -w, 0, -1];
    var uv = [0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1, 0, 0, 0, 1, 1, 0, 0, 0, 1, 0, 1, 1, 0, 1, 1, 1, 1, 0, 0, 1, 1, 0, 0, 0];
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    return g;
  })();
  var ramps = pool(rampGeo, new THREE.MeshBasicMaterial({ map: rampTex, side: THREE.DoubleSide }), 60);
  var padGeo = new THREE.PlaneGeometry(1, 1); padGeo.rotateX(-Math.PI / 2);
  var pads = pool(padGeo, new THREE.MeshBasicMaterial({ map: padTex, transparent: true, depthWrite: false }), 40);
  var posts = pool(box, new THREE.MeshBasicMaterial({ color: 0xffffff }), 40, true);
  var banners = pool(box, new THREE.MeshBasicMaterial({ map: finishTex }), 4);
  var gemGeo = new THREE.OctahedronGeometry(0.3, 0);
  var gemsM = pool(gemGeo, new THREE.MeshLambertMaterial({ color: 0x19e6ff, emissive: 0x0a6a80, flatShading: true }), 60);
  var bigM = pool(new THREE.OctahedronGeometry(0.55, 0), new THREE.MeshLambertMaterial({ color: 0xff2bd6, emissive: 0x80106a, flatShading: true }), 6);
  var sparkM = pool(new THREE.OctahedronGeometry(0.12, 0), new THREE.MeshBasicMaterial({ color: 0xffffff }), 90, true);
  var pillars = pool(box, new THREE.MeshBasicMaterial({ color: 0xffffff, fog: true }), 40, true);
  var floor = new THREE.Mesh(new THREE.PlaneGeometry(700, 460), new THREE.MeshBasicMaterial({ map: gridTex, color: 0xff2bd6 }));
  floor.rotation.x = -Math.PI / 2;
  gridTex.repeat.set(700 / 16, 460 / 16);
  course.add(floor);
  var ballMat = new THREE.MeshLambertMaterial({ map: ballTex, color: 0x19e6ff, emissive: 0x19e6ff, emissiveIntensity: 0.45 });
  var ball = new THREE.Mesh(new THREE.SphereGeometry(R, 24, 16), ballMat);
  course.add(ball);
  var glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0x19e6ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  glow.scale.set(2.4, 2.4, 1);
  course.add(glow);
  var trail = pool(new THREE.SphereGeometry(R * 0.8, 10, 8), new THREE.MeshBasicMaterial({ color: 0x19e6ff, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }), 10);
  var shadow = Kit.webgl.blobShadowPool(course, 1, { size: 64, opacity: 0.6 });
  function dressBall() {
    var b = NS.BALLS.filter(function (k) { return k.id === save.ball; })[0] || NS.BALLS[0];
    ballMat.color.setHex(b.c); ballMat.emissive.setHex(b.c); glow.material.color.setHex(b.c); trail.material.color.setHex(b.c);
  }
  dressBall();

  var M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), SC = new THREE.Vector3(), E = new THREE.Euler(), COL = new THREE.Color();
  function put(mesh, i, x, y, z, sx, sy, sz, ry, rx) {
    E.set(rx || 0, ry || 0, 0); Q.setFromEuler(E); V.set(x, y, z); SC.set(sx, sy, sz);
    M4.compose(V, Q, SC); mesh.setMatrixAt(i, M4);
  }
  function done(mesh, n) { Kit.webgl.shrinkCount(mesh, n); if (mesh.instanceColor && n > 0) Kit.webgl.uploadRange(mesh.instanceColor, n * 3); }

  /* ------------------------------------------------------------ zones and the sky */
  var zoneNow = -1, skyFrom = null;
  function zoneOfRow(st, i) { return st.endless ? Math.floor(i * TL / st.def.zoneLen) % NS.ZONES.length : st.def.zone; }
  function dressZone(z) {
    if (z === zoneNow) return;
    zoneNow = z;
    var Z = NS.ZONES[z];
    paintSky(Z);
    scene.fog.color.setHex(Z.sky);
    floor.material.color.setHex(Z.c).multiplyScalar(0.45);
    document.documentElement.style.setProperty('--zc', hex(Z.c));
    dirty = true;
  }

  /* ------------------------------------------------------------ building the visible course */
  var builtFrom = -1, builtRun = null;
  function buildCourse(st, i0) {
    builtFrom = i0; builtRun = st;
    var nt = 0, nb = 0, nr = 0, np = 0, npost = 0, nban = 0;
    for (var i = i0; i < i0 + WIN; i++) {
      var r = NS.rowAt(st, i);
      if (!r) continue;
      var zc = NS.ZONES[zoneOfRow(st, i)].c, z = -(i + 0.5) * TL;
      COL.setHex(r.cp || i === st.b.finish ? 0x7dff3a : zc);
      for (var c = 0; c < COLS; c++) {
        if (!((r.mask >> c) & 1)) continue;
        var x = NS.colX(c);
        put(tiles, nt, x, -0.3, z, TW * 0.96, 0.6, TL * 0.96);
        tiles.setColorAt(nt++, COL);
        if (r.ramp && (r.ramp >> c) & 1) put(ramps, nr++, x, 0, -i * TL, TW * 0.94, NS.RAMP_H, TL);
        if (r.pad && (r.pad >> c) & 1) put(pads, np++, x, 0.03, z, TW * 0.86, 1, TL * 0.86);
      }
      // blocks the ball has passed would stand between it and the camera
      if (r.blocks && i >= i0 + BEHIND) for (var k = 0; k < r.blocks.length; k++) put(blocks, nb++, NS.colX(r.blocks[k]), NS.BLOCK_H / 2, z, TW * 0.84, NS.BLOCK_H, TW * 0.84);
      // checkpoint arches (green) and the finish gate (chequered)
      if ((r.cp && i > 0) || i === st.b.finish) {
        var half = COLS * TW / 2 + 0.3, gc = i === st.b.finish ? 0xffffff : 0x7dff3a;
        for (var s = -1; s <= 1; s += 2) { put(posts, npost, s * half, 2, z, 0.3, 4, 0.3); posts.setColorAt(npost++, COL.setHex(gc)); }
        if (i === st.b.finish) put(banners, nban++, 0, 4.1, z, half * 2, 0.8, 0.2);
        else { put(posts, npost, 0, 4.1, z, half * 2, 0.22, 0.22); posts.setColorAt(npost++, COL.setHex(gc)); }
      }
    }
    done(tiles, nt); done(blocks, nb); done(ramps, nr); done(pads, np); done(posts, npost); done(banners, nban);
    blockBase = nb;
  }
  var blockBase = 0;
  // Things that move every frame: movers, gems, sparks, the trail, side pillars.
  var sparks = [];
  function drawMoving(st, t) {
    var i0 = Math.floor(st.d / TL) - BEHIND, nb = blockBase, ms = st.b.movers;
    for (var m = 0; m < ms.length; m++) {
      var mv = ms[m];
      if (mv.row < i0 || mv.row > i0 + WIN) continue;
      put(blocks, nb++, NS.colX(NS.moverCol(mv, st.t)), NS.BLOCK_H / 2, -(mv.row + 0.5) * TL, TW * 0.84, NS.BLOCK_H, TW * 0.84);
    }
    Kit.webgl.shrinkCount(blocks, nb);
    var ng = 0, nbig = 0, gs = st.b.gems;
    for (var g = 0; g < gs.length; g++) {
      var gm = gs[g];
      if (gm.gone || gm.row < i0 || gm.row > i0 + WIN - 10) continue;
      var bob = Math.sin(t * 3 + gm.row) * 0.12;
      if (gm.big) put(bigM, nbig++, gm.x, gm.y + 0.5 + bob, -(gm.row + 0.5) * TL, 1, 1.3, 1, t * 2.4);
      else if (ng < 60) put(gemsM, ng++, gm.x, gm.y + 0.2 + bob, -(gm.row + 0.5) * TL, 1, 1.3, 1, t * 3 + gm.row);
    }
    done(gemsM, ng); done(bigM, nbig);
  }
  var pillarsAt = [];
  for (var pi = 0; pi < 40; pi++) pillarsAt.push({ side: pi % 2 ? 1 : -1, z: Math.floor(pi / 2) * 14 + (pi % 2) * 7, h: 4 + Math.random() * 12, off: 9 + Math.random() * 16 });
  function drawScenery(d) {
    var n = 0, Z = NS.ZONES[Math.max(0, zoneNow)];
    for (var i = 0; i < pillarsAt.length; i++) {
      var p = pillarsAt[i];
      if (p.z < d - 12) { p.z += 280; p.h = 4 + Math.random() * 12; p.off = 9 + Math.random() * 16; }
      put(pillars, n, p.side * (COLS * TW / 2 + p.off), p.h / 2 - 8, -p.z, 0.35, p.h, 0.35);
      pillars.setColorAt(n++, COL.setHex(i % 3 ? Z.c : 0xffffff).multiplyScalar(0.7));
    }
    done(pillars, n);
    floor.position.set(0, -26, -d - 170);
    gridTex.offset.y = (d / 16) % 1;
  }
  function burst(x, y, z, n, col) {
    if (Kit.motion.reduced()) return;
    for (var i = 0; i < n; i++) sparks.push({ x: x, y: y, z: z, vx: (Math.random() - 0.5) * 9, vy: 2 + Math.random() * 7, vz: (Math.random() - 0.5) * 9, life: 0.6, c: col });
    if (sparks.length > 90) sparks.splice(0, sparks.length - 90);
  }
  function drawSparks() {
    var n = 0;
    for (var k = 0; k < sparks.length; k++) {
      var p = sparks[k];
      if (p.life <= 0) continue;
      put(sparkM, n, p.x, p.y, p.z, p.life * 2.2, p.life * 2.2, p.life * 2.2, p.life * 9);
      sparkM.setColorAt(n++, COL.setHex(p.c));
    }
    done(sparkM, n);
  }

  /* ------------------------------------------------------------ state and screens */
  var mode = 'title', kind = 'slope', idx = 0, run = null, roundOpen = false, settled = null, overAt = 0, clock = 0;
  var god = false, coach = 0, hintFor = '', hintIt = null, shakeT = 0, flashT = 0, demo = null, roll = 0, coastV = 0;
  var trailPts = [];
  function shortId(i) { return (Math.floor(i / PER) + 1) + '-' + (i % PER + 1); }
  function zoneName(i) { return NS.ZONES[Math.floor(i / PER)].name; }
  function nextSlope() {
    if (fresh) return 0;
    var open = NS.unlocked(save);
    for (var i = 0; i <= open; i++) if (!save.stars[i]) return i;
    return open;
  }
  var SCREENS = { title: 'title', map: 'map', balls: 'balls', paused: 'pause', over: 'over' };
  function setMode(m) {
    mode = m;
    for (var k in SCREENS) $(SCREENS[k]).hidden = k !== m;
    $('hud').hidden = !(m === 'play' || m === 'paused');
    $('btnPause').hidden = m !== 'play';
    document.body.dataset.mode = m;
    if (m === 'title') paintTitle();
    if (m === 'map') paintMap();
    if (m === 'balls') paintBalls();
    if (m === 'play') { if (document.hasFocus()) try { canvas.focus({ preventScroll: true }); } catch (e) { canvas.focus(); } }
    dirty = true;
  }
  function paintTitle() {
    var n = nextSlope();
    $('playLabel').textContent = 'المنحدر ' + LTR(shortId(n)) + ' · ' + zoneName(n);
    $('titleStars').textContent = NS.totalStars(save) + '⭐';
    var open = NS.endlessOpen(save);
    $('btnEndless').disabled = !open;
    $('titleBest').textContent = open ? save.best + 'م' : '🔒';
    var seen = store.get('ballsSeen', 0), tot = NS.totalStars(save);
    $('ballNew').hidden = !NS.BALLS.some(function (k) { return k.need > seen && k.need <= tot; });
    if (!run || !demo) startDemo(Math.floor(n / PER));
  }
  function paintMap() {
    var open = NS.unlocked(save), html = '';
    $('mapStars').textContent = NS.totalStars(save) + '⭐';
    NS.ZONES.forEach(function (Z, zi) {
      html += '<div class="world" style="--zc:' + hex(Z.c) + '"><h3>' + Z.name + '</h3><div class="lv">';
      for (var j = 0; j < PER; j++) {
        var i = zi * PER + j, n = save.stars[i];
        html += '<button type="button" class="lvl' + (i === idx && kind === 'slope' ? ' cur' : '') + '" data-slope="' + i + '"' + (i > open ? ' disabled' : '') + '>' +
          '<span dir="ltr">' + (i > open ? '🔒' : shortId(i)) + '</span><small dir="ltr">' + (i > open ? '' : '★★★'.slice(0, n) + '☆☆☆'.slice(0, 3 - n)) + '</small></button>';
      }
      html += '</div></div>';
    });
    $('zones').innerHTML = html;
  }
  var BALL_NAMES = { neon: 'سماوي', sun: 'شمسي', lime: 'ليموني', rose: 'وردي', violet: 'بنفسجي', prism: 'ماسي' };
  function paintBalls() {
    var tot = NS.totalStars(save), html = '';
    store.set('ballsSeen', tot);
    $('ballStars').textContent = tot + '⭐';
    NS.BALLS.forEach(function (b) {
      var open = tot >= b.need, col = hex(b.c);
      html += '<button type="button" class="skin' + (save.ball === b.id ? ' on' : '') + '" data-ball="' + b.id + '"' + (open ? '' : ' disabled') + '>' +
        '<i style="background:radial-gradient(circle at 35% 35%, #fff, ' + col + ' 45%, #06031a);color:' + col + '"></i><span>' + (open ? BALL_NAMES[b.id] + (save.ball === b.id ? ' ✓' : '') : '🔒 ' + LTR(b.need + '⭐')) + '</span></button>';
    });
    $('ballList').innerHTML = html;
  }
  // The title shows the ball rolling down an easy stretch of the next zone.
  function startDemo(zi) {
    demo = NS.create(NS.SLOPES[zi * PER], 0, 7);
    demo.god = true;
    builtFrom = -1;
    dressZone(zi);
  }

  /* ------------------------------------------------------------ a run */
  function start(i, k) {
    closeRound();
    kind = k || 'slope';
    if (kind === 'slope') idx = Kit.clamp(i == null ? idx : i, 0, NS.COUNT - 1);
    var def = kind === 'endless' ? NS.ENDLESS : NS.SLOPES[idx];
    run = NS.create(def, kind === 'endless' ? 0.3 : dda.level, 1 + Math.floor(Math.random() * 1e9));
    run.god = god;
    demo = null; settled = null; steered = false; sparks.length = 0; trailPts.length = 0; shakeT = 0; hintFor = ''; hintIt = null; builtFrom = -1; hudCache = {}; coastV = 0;
    dressZone(NS.zoneAt(run));
    coach = kind === 'slope' && idx === 0 && !save.coach ? 1 : 0;
    if (coach) Kit.stats.tutorial('start');
    roundOpen = true;
    Kit.stats.round(kind === 'endless' ? 'endless' : 'w' + shortId(idx));
    if (kind === 'slope') Kit.track.tier(dda.tier);
    Kit.keys.reset();
    $('slopeName').textContent = kind === 'endless' ? 'بلا نهاية · أفضل ' + LTR(save.best + 'م') : zoneName(idx) + ' · ' + LTR(shortId(idx));
    $('prog').classList.toggle('endless', kind === 'endless');
    $('bigBox').hidden = kind === 'endless';
    $('livesBox').hidden = kind !== 'endless';
    var marks = $('prog').querySelectorAll('u');
    for (var m = 0; m < marks.length; m++) marks[m].remove();
    NS.cpMarks(run).forEach(function (f) { var u = document.createElement('u'); u.style.right = (f * 100).toFixed(1) + '%'; $('prog').appendChild(u); });
    paintHud();
    setMode('play');
    pop(kind === 'endless' ? 'إلى أبعد ما تستطيع! ♾' : 'إلى خط النهاية! 🏁');
    if (coach) showHint('اضغط ← → لتوجّه الكرة');
    if (J) J.select();
  }
  function closeRound() { if (roundOpen) { roundOpen = false; Kit.stats.end('quit'); } }
  function settle(e) {
    if (!roundOpen) return;
    roundOpen = false;
    if (kind === 'endless') {
      // the score is the furthest point reached (a crash goes back to the last checkpoint)
      Kit.stats.end('end', Math.floor(run.far));
      settled = { endless: true, dist: Math.floor(run.far), gems: run.gems, news: NS.recordEndless(save, run.far, run.gems) };
    } else {
      Kit.stats.end('win', run.gems);
      dda.result(e.stars === 3 ? 1 : e.stars === 2 ? 0.8 : 0.55);
      settled = { won: true, stars: e.stars, gems: run.gems, big: run.big, crashes: run.crashes, news: NS.record(save, idx, { stars: e.stars, big: run.big, gems: run.gems }) };
      if (coach) endCoach();
      fresh = false;
    }
    persist();
    overAt = 1.2;
    coastV = run.vz;
  }
  function endCoach() { if (!coach) return; coach = 0; save.coach = true; Kit.stats.tutorial('done'); persist(); showHint(''); }
  function showOver() {
    var r = settled, stars = $('overStars').children;
    if (r.endless) {
      $('overTitle').textContent = r.news.newBest ? 'رقم قياسي جديد! 🏆' : 'أحسنت! ✨';
      $('overSub').textContent = 'بلا نهاية';
      $('overStars').hidden = true;
      $('oALabel').textContent = 'المسافة'; $('oA').textContent = r.dist + 'م';
      $('oBLabel').textContent = 'جواهر'; $('oB').textContent = String(r.gems);
      $('oCLabel').textContent = 'الأفضل'; $('oC').textContent = save.best + 'م';
      $('overNews').hidden = true;
      $('btnNext').hidden = true;
    } else {
      $('overTitle').textContent = r.stars === 3 ? 'نجم النيون! 🏆' : 'وصلت إلى النهاية! 🏁';
      $('overSub').textContent = zoneName(idx) + ' · ' + LTR(shortId(idx));
      $('overStars').hidden = false;
      for (var i = 0; i < 3; i++) stars[i].className = i < r.stars ? 'on' : '';
      $('oALabel').textContent = 'جواهر'; $('oA').textContent = String(r.gems);
      $('oBLabel').textContent = 'الكبيرة'; $('oB').textContent = r.big + '/3';
      $('oCLabel').textContent = 'اصطدام'; $('oC').textContent = String(r.crashes);
      var news = '';
      if (r.news.ball) news = 'كرة جديدة! 🔮';
      else if (r.news.opened === PER) news = 'فُتح الجري بلا نهاية ♾ ومنطقة جديدة!';
      else if (r.news.opened >= 0 && r.news.opened % PER === 0) news = 'منطقة جديدة: ' + zoneName(r.news.opened) + '!';
      else if (r.stars < 3) news = r.big < 3 ? 'النجمة الثالثة: اجمع الجواهر الكبيرة الثلاث 💎' : 'النجمة الثانية: اصطدام واحد على الأكثر';
      $('overNews').hidden = !news;
      $('overNews').textContent = news;
      $('btnNext').hidden = idx >= NS.COUNT - 1;
    }
    overAt = performance.now();
    setMode('over');
    if (J && r.stars) for (var s = 1; s <= r.stars; s++) J.star(s);
  }

  /* ------------------------------------------------------------ HUD */
  var hudCache = {};
  function paintHud() {
    if (!run) return;
    var h = '', i;
    if (hudCache.big !== run.big) { for (i = 0; i < 3; i++) h += '<span class="bg' + (i < run.big ? '' : ' off') + '"></span>'; $('bigs').innerHTML = h; hudCache.big = run.big; }
    if (hudCache.gems !== run.gems) { $('gems').textContent = String(run.gems); hudCache.gems = run.gems; }
    if (run.endless && hudCache.lives !== run.lives) { h = ''; for (i = 0; i < NS.LIVES; i++) h += i < run.lives ? '💠' : '▫️'; $('lives').textContent = h; hudCache.lives = run.lives; }
    if (run.endless) { var m = Math.floor(run.far); if (hudCache.m !== m) { $('slopeName').textContent = LTR(m + 'م') + ' · أفضل ' + LTR(save.best + 'م'); hudCache.m = m; } }
    else {
      var p = NS.progress(run), pc = (p * 100).toFixed(1) + '%';
      if (hudCache.p !== pc) { $('progFill').style.width = pc; $('progBall').style.right = pc; hudCache.p = pc; }
      if (hudCache.cp !== run.cp) {
        // a mark lights up once its checkpoint is saved (and stays lit after a crash)
        var marks = $('prog').querySelectorAll('u');
        for (var k = 0; k < marks.length; k++) marks[k].classList.toggle('past', run.cp >= run.b.cps[k + 1]);
        hudCache.cp = run.cp;
      }
    }
  }
  function pop(text, col) {
    var el = $('pop');
    el.textContent = text;
    el.style.setProperty('--pc', col || hex(NS.ZONES[Math.max(0, zoneNow)].c));
    el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
    $('live').textContent = text;
  }
  function showHint(text) {
    if (text === hintFor) return;
    hintFor = text;
    $('hint').hidden = !text;
    $('hint').textContent = text;
  }

  /* ------------------------------------------------------------ input */
  var holdDir = 0, steered = false;
  function pause() { if (mode === 'play') { Kit.keys.reset(); holdDir = 0; shakeT = 0; setMode('paused'); } }
  function resume() { if (mode === 'paused') setMode('play'); }
  Kit.lifecycle({ pause: pause, reset: function () { Kit.keys.reset(); holdDir = 0; } });
  document.addEventListener('keydown', function (e) {
    if (!Kit.isGameKeyEvent(e)) return;
    var c = e.code;
    if (c === 'Escape' || c === 'KeyP') {
      if (mode === 'play') pause();
      else if (mode === 'paused') resume();
      else if (c === 'Escape' && (mode === 'map' || mode === 'balls')) setMode('title');
      else if (c === 'Escape' && mode === 'over') setMode(kind === 'endless' ? 'title' : 'map');
      return;
    }
    if (e.repeat) return;
    if (mode === 'title' && (c === 'Enter' || c === 'NumpadEnter' || c === 'Space')) { e.preventDefault(); start(nextSlope(), 'slope'); }
    else if (mode === 'paused' && (c === 'Enter' || c === 'Space')) { e.preventDefault(); resume(); }
    else if (mode === 'paused' && c === 'KeyR') start(idx, kind);
    else if (mode === 'over' && performance.now() - overAt > 600) {
      if (c === 'KeyR') start(idx, kind);
      else if ((c === 'Enter' || c === 'NumpadEnter') && !$('btnNext').hidden) { e.preventDefault(); start(idx + 1, 'slope'); }
    }
  });
  // holding the left or right part of the screen steers that way
  function pointerDir(e) { var w = window.innerWidth; return e.clientX < w * 0.45 ? -1 : e.clientX > w * 0.55 ? 1 : 0; }
  canvas.addEventListener('pointerdown', function (e) { if (mode === 'play') { holdDir = pointerDir(e); try { canvas.setPointerCapture(e.pointerId); } catch (x) { /* fine */ } } });
  canvas.addEventListener('pointermove', function (e) { if (holdDir && e.buttons) holdDir = pointerDir(e); });
  function release() { holdDir = 0; }
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);

  $('btnPlay').addEventListener('click', function () { start(nextSlope(), 'slope'); });
  $('btnMap').addEventListener('click', function () { if (J) J.tap(); setMode('map'); });
  $('btnEndless').addEventListener('click', function () { start(0, 'endless'); });
  $('btnBalls').addEventListener('click', function () { if (J) J.tap(); setMode('balls'); });
  $('mapBack').addEventListener('click', function () { setMode('title'); });
  $('ballsBack').addEventListener('click', function () { setMode('title'); });
  $('btnPause').addEventListener('click', pause);
  $('btnResume').addEventListener('click', resume);
  $('btnRestart').addEventListener('click', function () { start(idx, kind); });
  $('btnMenu').addEventListener('click', function () { closeRound(); setMode(kind === 'endless' ? 'title' : 'map'); });
  $('btnAgain').addEventListener('click', function () { start(idx, kind); });
  $('btnNext').addEventListener('click', function () { start(idx + 1, 'slope'); });
  $('overMap').addEventListener('click', function () { setMode(kind === 'endless' ? 'title' : 'map'); });
  $('zones').addEventListener('click', function (e) {
    var b = e.target.closest('[data-slope]');
    if (b && !b.disabled) start(Number(b.dataset.slope), 'slope');
  });
  $('ballList').addEventListener('click', function (e) {
    var b = e.target.closest('[data-ball]');
    if (!b || b.disabled) return;
    save.ball = b.dataset.ball; persist(); dressBall();
    if (J) J.pop(0.6);
    paintBalls();
  });

  /* ------------------------------------------------------------ rule events → juice */
  function handle() {
    var evs = run.ev, zc = NS.ZONES[Math.max(0, zoneNow)].c;
    for (var i = 0; i < evs.length; i++) {
      var e = evs[i];
      if (e.type === 'gem') { if (J) J.coin(e.n); burst(run.x, run.y + 0.6, -run.d, 4, 0x19e6ff); }
      else if (e.type === 'big') { Kit.track.hit(); if (J) J.chime(e.n); pop('جوهرة كبيرة! ' + LTR(e.n + '/3') + ' 💎', '#ff2bd6'); burst(run.x, run.y + 0.8, -run.d, 16, 0xff2bd6); }
      else if (e.type === 'launch') { if (J) J.jump(); burst(run.x, run.y, -run.d, 8, 0xffd23f); if (coach && hintIt && hintIt.ramp) showHint(''); }
      else if (e.type === 'land') { if (J && e.air > 0.25) J.land(); if (e.air > 0.25) burst(run.x, 0.1, -run.d, 6, zc); }
      else if (e.type === 'rail') { if (J) J.tap(); }
      else if (e.type === 'checkpoint') {
        if (e.row > 0) { if (J) J.levelUp(); pop('نقطة حفظ ✓', '#7dff3a'); burst(run.x, 1.5, -run.d, 14, 0x7dff3a); }
      } else if (e.type === 'crash') {
        Kit.track.miss();
        if (J) { J.impact(); J.fail(); }
        shakeT = 0.4; flashT = 0.25;
        $('flash').classList.add('on');
        burst(run.x, run.y + R, -run.d, 26, zc); burst(run.x, run.y + R, -run.d, 10, 0xffffff); trailPts.length = 0;
        pop(e.why === 'fall' ? 'سقطت! ابقَ على البلاط' : 'تجنّب الأحمر! ← →', '#ff2b5a');
        if (run.endless) hudCache.lives = -1;
      } else if (e.type === 'respawn') { builtFrom = -1; trailPts.length = 0; if (J) J.whoosh(); }
      else if (e.type === 'finish') { if (J) J.levelUp(); pop('خط النهاية! 🏁', '#ffe14d'); burst(run.x, 1.5, -run.d, 30, 0xffe14d); settle(e); }
      else if (e.type === 'over') { settle(e); }
    }
    evs.length = 0;
  }
  // The coach (first run of 1-1) names the move for what is coming in the ball's column.
  function coachHint() {
    if (!coach || !run || run.dead > 0) return;
    if (!steered) return;
    var i = Math.floor(run.d / TL), c = NS.colOf(run.x), want = '', it = null;
    for (var k = i + 1; k < i + 9; k++) {
      var r = NS.rowAt(run, k);
      if (!r) break;
      if (r.blocks && r.blocks.indexOf(c) >= 0) { want = 'تجنّب الأحمر! ← →'; it = r; break; }
      if (r.ramp) { want = 'اصعد المنحدر الأصفر لتقفز! 🚀'; it = r; break; }
      if (r.pad) { want = 'مُرّ على الأسهم الصفراء لتقفز!'; it = r; break; }
      if (!((r.mask >> c) & 1) && !r.gap) { want = 'ابقَ على البلاط! ← →'; it = r; break; }
    }
    hintIt = it;
    showHint(want);
  }

  /* ------------------------------------------------------------ loop */
  function steerInput() {
    var l = Kit.keys.down('ArrowLeft') || Kit.keys.down('KeyA'), r = Kit.keys.down('ArrowRight') || Kit.keys.down('KeyD');
    var dir = (r ? 1 : 0) - (l ? 1 : 0) || holdDir;
    if (dir && !steered) { steered = true; if (coach) showHint(''); }
    return dir;
  }
  function update(dt) {
    if (flashT > 0) { flashT -= dt; if (flashT <= 0) $('flash').classList.remove('on'); }
    // a paused (or finished) scene keeps still, so a redraw shows the very same frame
    if (mode === 'paused' || mode === 'over') return;
    clock += dt;
    for (var i = 0; i < sparks.length; i++) { var p = sparks[i]; p.life -= dt; p.vy -= 18 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; }
    if (sparks.length && sparks[0].life <= 0) sparks = sparks.filter(function (q) { return q.life > 0; });
    if (mode === 'title' || mode === 'map' || mode === 'balls') {
      if (!demo) startDemo(Math.floor(nextSlope() / PER));
      NS.steer(demo, Math.sin(clock * 0.9) > 0.3 ? 1 : Math.sin(clock * 0.9) < -0.3 ? -1 : 0);
      NS.step(demo, dt);
      demo.ev.length = 0;
      follow(demo, dt);
      if (demo.d > demo.len - 30) { demo = null; }
      return;
    }
    if (mode !== 'play' || !run) return;
    if (settled) {
      Kit.stats.busy();
      overAt -= dt;
      if (!run.endless) { coastV *= Math.exp(-dt * 1.2); run.d += coastV * dt; follow(run, dt); }
      if (overAt <= 0) showOver();
      return;
    }
    NS.steer(run, steerInput());
    NS.step(run, dt);
    handle();
    coachHint();
    follow(run, dt);
    if (shakeT > 0) shakeT -= dt;
    paintHud();
    Kit.keys.endFrame();
  }
  var camX = 0, camY = 3, LOOK = new THREE.Vector3(), CAM = new THREE.Vector3();
  // The camera eases after the ball, the ball rolls, the trail follows: game time only, so a
  // redraw of a paused scene shows the very same frame.
  function follow(st, dt) {
    var k = Math.min(1, dt * 7.2);
    camX += (st.x * 0.6 - camX) * k;
    camY += (Math.max(0, st.y) * 0.45 + 3.1 - camY) * Math.min(1, dt * 6);
    roll -= (st.vz * dt) / R;
    if (st.dead > 0) return;
    trailPts.unshift([st.x, st.y + R, -st.d]);
    if (trailPts.length > 10) trailPts.length = 10;
  }
  function render() {
    var st = mode === 'play' || mode === 'paused' || mode === 'over' ? run : demo;
    var playing = mode === 'play' && run && !settled;
    var live = mode === 'play' || ((mode === 'title' || mode === 'map' || mode === 'balls') && demo);
    if (!st || (!live && !dirty)) return;
    // a one-off redraw (a resize, the pause screen, a restored context) never waits
    if (!dirty && !pace.mayDraw(performance.now(), playing)) return;
    dirty = false;
    dressZone(NS.zoneAt(st));
    var i0 = Math.floor(st.d / TL) - BEHIND;
    if (i0 !== builtFrom || st !== builtRun) buildCourse(st, i0);
    drawMoving(st, clock);
    drawScenery(st.d);
    drawSparks();
    // the ball: rolls, hides while it is in pieces, leaves a short glowing trail
    var dead = st.dead > 0;
    ball.visible = glow.visible = !dead;
    ball.position.set(st.x, st.y + R, -st.d);
    ball.rotation.set(roll, 0, -st.vx * 0.05);
    glow.position.copy(ball.position);
    var nt = 0;
    if (!Kit.motion.reduced()) for (var t = 2; t < trailPts.length; t += 1) { var q = trailPts[t], s = 1 - t / 11; put(trail, nt++, q[0], q[1], q[2], s, s, s); }
    done(trail, nt);
    shadow.reset();
    if (!dead && NS.tileAt(st, st.x, st.d)) shadow.add(st.x, 0.02, -st.d, 1.3 - Math.min(0.7, st.y * 0.2), 1.3);
    shadow.commit();
    // the camera: behind and above, looking down the slope (it eases in update)
    var sx = shakeT > 0 && !Kit.motion.reduced() ? (Math.random() - 0.5) * shakeT : 0;
    CAM.set(camX + sx, camY, -st.d + 6.4); course.localToWorld(CAM);
    LOOK.set(st.x * 0.75, 0.4, -st.d - 9); course.localToWorld(LOOK);
    camera.position.copy(CAM);
    camera.lookAt(LOOK);
    renderer.render(scene, camera);
    pace.markDrawn();
  }

  // build every shader now, not when something first appears mid-run
  // (the sky behind everything gets its own shader on the first draw, so draw once too)
  course.updateMatrixWorld(true);
  try { renderer.compile(scene, camera); renderer.render(scene, camera); } catch (e) { /* drawn on first use */ }

  /* ------------------------------------------------------------ test and debug hook */
  var r2 = function (v) { return Math.round(v * 100) / 100; };
  window.__game = {
    get state() {
      var r = run;
      return {
        mode: mode, kind: kind, slope: idx, id: kind === 'endless' ? 'endless' : 'w' + shortId(idx),
        x: r ? r2(r.x) : 0, y: r ? r2(r.y) : 0, dist: r ? r2(r.d - 1) : 0, speed: r ? r2(r.vz) : 0, col: r ? NS.colOf(r.x) : 4,
        gemsRun: r ? r.gems : 0, big: r ? r.big : 0, crashes: r ? r.crashes : 0, lives: r ? r.lives : 0, dead: !!(r && r.dead > 0),
        grounded: !!(r && r.grounded), done: !!(r && r.done), over: !!(r && r.over), stars: settled && settled.stars || 0,
        len: r ? r.len : 0, checkpoint: r ? r.cp : 0, coach: coach, hint: hintFor, tier: dda.tier, ball: save.ball, gems: save.gems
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

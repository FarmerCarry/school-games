/* ضربة الطلاء — the 3D view (three.js): the arena, the painters, flying paint, splats that stay
 * on the floor and the walls, pickups, a burst of drops on every hit, and the blaster in your
 * hands. It only reads the world (engine.js); game.js asks it to draw. */
(function () {
  'use strict';
  var SP = window.SP, T = window.THREE, M = Math, A = SP.art = {};
  var MAX_SHOTS = 160, MAX_DECALS = 520, MAX_DROPS = 260;
  var tmpM = new T.Matrix4(), tmpQ = new T.Quaternion(), tmpV = new T.Vector3(), tmpS = new T.Vector3(), tmpC = new T.Color(), Z = new T.Vector3(0, 0, 1);

  function splatTexture() {
    var c = document.createElement('canvas'); c.width = c.height = 128;
    var g = c.getContext('2d');
    g.fillStyle = '#fff';
    g.beginPath(); g.arc(64, 64, 34, 0, 7); g.fill();
    // blobby edge and drops around it, the same every time
    for (var i = 0; i < 16; i++) {
      var a = i / 16 * M.PI * 2 + (i % 3) * 0.2, r = 30 + (i * 37 % 13), s = 8 + (i * 53 % 9);
      g.beginPath(); g.arc(64 + M.cos(a) * r, 64 + M.sin(a) * r, s, 0, 7); g.fill();
      if (i % 2) { g.beginPath(); g.arc(64 + M.cos(a) * (r + 18), 64 + M.sin(a) * (r + 18), 3 + i % 4, 0, 7); g.fill(); }
    }
    var tx = new T.CanvasTexture(c);
    return tx;
  }
  function floorTexture(color) {
    var c = document.createElement('canvas'); c.width = c.height = 256;
    var g = c.getContext('2d');
    g.fillStyle = color; g.fillRect(0, 0, 256, 256);
    g.fillStyle = 'rgba(255,255,255,0.16)'; g.fillRect(0, 0, 128, 128); g.fillRect(128, 128, 128, 128);
    g.strokeStyle = 'rgba(0,0,0,0.1)'; g.lineWidth = 4; g.strokeRect(0, 0, 256, 256);
    var tx = new T.CanvasTexture(c);
    tx.wrapS = tx.wrapT = T.RepeatWrapping; tx.repeat.set(10, 10);
    return tx;
  }

  A.init = function (canvas, opts) {
    var wgl = Kit.webgl.createRenderer(canvas, { antialias: opts.antialias, gfx: opts.gfx, low: opts.low, max: 1.25, noGL: { hide: 'title', callFail: true } });
    if (!wgl) return null;
    var r = A.r = wgl.renderer;
    r.autoClear = true;
    A.ratio = wgl.ratio;
    A.scene = new T.Scene();
    A.camera = new T.PerspectiveCamera(75, 16 / 9, 0.05, 200);
    A.camera.rotation.order = 'YXZ';
    A.scene.add(A.camera);
    var hemi = new T.HemisphereLight(0xffffff, 0x8899aa, 1.6), sun = new T.DirectionalLight(0xfff4e0, 1.9);
    sun.position.set(-0.6, 1, 0.4);
    A.scene.add(hemi, sun);
    A.splatTex = splatTexture();
    // pools
    A.shots = new T.InstancedMesh(new T.SphereGeometry(1, 10, 8), new T.MeshLambertMaterial({ color: 0xffffff }), MAX_SHOTS);
    A.shots.instanceMatrix.setUsage(T.DynamicDrawUsage); A.shots.count = 0; A.shots.frustumCulled = false;
    A.shots.setColorAt(0, tmpC.set('#fff'));
    A.decals = new T.InstancedMesh(new T.PlaneGeometry(1, 1), new T.MeshLambertMaterial({ map: A.splatTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), MAX_DECALS);
    A.decals.count = 0; A.decals.frustumCulled = false; A.decals.setColorAt(0, tmpC.set('#fff'));
    A.decalN = 0;
    A.drops = new T.InstancedMesh(new T.SphereGeometry(1, 6, 5), new T.MeshLambertMaterial({ color: 0xffffff }), MAX_DROPS);
    A.drops.instanceMatrix.setUsage(T.DynamicDrawUsage); A.drops.count = 0; A.drops.frustumCulled = false; A.drops.setColorAt(0, tmpC.set('#fff'));
    A.dropList = [];
    A.scene.add(A.shots, A.decals, A.drops);
    A.blaster = makeBlaster('#ff4fa3');
    A.camera.add(A.blaster);
    A.blaster.position.set(0.24, -0.25, -0.62);
    A.kick = 0;
    return r;
  };
  function lambert(c) { return new T.MeshLambertMaterial({ color: c }); }
  function makeBlaster(color) {
    var g = new T.Group();
    var body = new T.Mesh(new T.BoxGeometry(0.08, 0.09, 0.42), lambert('#3a3550')); g.add(body);
    var tank = new T.Mesh(new T.SphereGeometry(0.065, 12, 10), lambert(color)); tank.position.set(0, 0.085, 0.06); g.add(tank);
    var nozzle = new T.Mesh(new T.CylinderGeometry(0.022, 0.034, 0.16, 10), lambert(color)); nozzle.rotation.x = M.PI / 2; nozzle.position.set(0, 0.01, -0.28); g.add(nozzle);
    var grip = new T.Mesh(new T.BoxGeometry(0.06, 0.12, 0.06), lambert('#3a3550')); grip.position.set(0, -0.09, 0.1); grip.rotation.x = 0.3; g.add(grip);
    g.userData = { tank: tank, nozzle: nozzle };
    return g;
  }
  A.setBlasterColor = function (c) { A.blaster.userData.tank.material.color.set(c); A.blaster.userData.nozzle.material.color.set(c); };

  /* ------------------------------------------------------------ an arena */
  A.build = function (w) {
    var mp = w.map.def;
    if (A.world) A.scene.remove(A.world);
    A.world = new T.Group();
    A.scene.add(A.world);
    A.scene.background = new T.Color(mp.sky);
    A.scene.fog = new T.Fog(mp.sky, 25, mp.fog);
    var floor = new T.Mesh(new T.PlaneGeometry(SP.HALF * 2, SP.HALF * 2), new T.MeshLambertMaterial({ map: floorTexture(mp.floor) }));
    floor.rotation.x = -M.PI / 2; A.world.add(floor);
    // the fence around it
    var fence = lambert('#ffffff');
    [[0, -SP.HALF - 0.5, SP.HALF * 2 + 2, 1], [0, SP.HALF + 0.5, SP.HALF * 2 + 2, 1], [-SP.HALF - 0.5, 0, 1, SP.HALF * 2], [SP.HALF + 0.5, 0, 1, SP.HALF * 2]].forEach(function (f) {
      var m = new T.Mesh(new T.BoxGeometry(f[2], 2.4, f[3]), fence); m.position.set(f[0], 1.2, f[1]); A.world.add(m);
      var top = new T.Mesh(new T.BoxGeometry(f[2] + 0.1, 0.3, f[3] + 0.1), lambert(mp.colors[0])); top.position.set(f[0], 2.5, f[1]); A.world.add(top);
    });
    var mats = mp.colors.map(lambert), dark = mp.colors.map(function (c) { return lambert(new T.Color(c).multiplyScalar(0.78)); });
    w.map.boxes.forEach(function (b) {
      var m = new T.Mesh(new T.BoxGeometry(b.x1 - b.x0, b.h, b.z1 - b.z0), mats[b.k % mats.length]);
      m.position.set((b.x0 + b.x1) / 2, b.h / 2, (b.z0 + b.z1) / 2); A.world.add(m);
      var lip = new T.Mesh(new T.BoxGeometry(b.x1 - b.x0 + 0.06, 0.08, b.z1 - b.z0 + 0.06), dark[b.k % dark.length]);
      lip.position.set(m.position.x, b.h - 0.04, m.position.z); A.world.add(lip);
    });
    // painters
    A.people = w.ents.map(function (e) { var p = makePerson(e); A.world.add(p); return p; });
    A.items = w.items.map(function (it) { var m = makeItem(it.type); m.position.set(it.x, it.y + 0.6, it.z); A.world.add(m); return m; });
    A.decals.count = 0; A.decalN = 0; A.dropList.length = 0; A.drops.count = 0;
    A.setBlasterColor(w.player.color);
  };
  function makePerson(e) {
    var g = new T.Group(), c = new T.Color(e.color);
    var body = new T.Mesh(new T.CylinderGeometry(0.38, 0.45, 1.0, 14), lambert(c)); body.position.y = 0.6; g.add(body);
    var head = new T.Mesh(new T.SphereGeometry(0.34, 16, 12), lambert('#ffe1c4')); head.position.y = 1.38; g.add(head);
    var goggles = new T.Mesh(new T.BoxGeometry(0.5, 0.15, 0.12), lambert('#2a2140')); goggles.position.set(0, 1.42, -0.28); g.add(goggles);
    var lens = lambert('#9be7ff');
    [-0.12, 0.12].forEach(function (x) { var l = new T.Mesh(new T.CylinderGeometry(0.07, 0.07, 0.04, 10), lens); l.rotation.x = M.PI / 2; l.position.set(x, 1.42, -0.35); g.add(l); });
    var gun = new T.Mesh(new T.BoxGeometry(0.14, 0.16, 0.6), lambert('#3a3550')); gun.position.set(0.36, 0.95, -0.3); g.add(gun);
    var tank = new T.Mesh(new T.SphereGeometry(0.13, 10, 8), lambert(c)); tank.position.set(0.36, 1.1, -0.15); g.add(tank);
    hat(g, e.hat, c);
    var shield = new T.Mesh(new T.SphereGeometry(1.05, 16, 12), new T.MeshBasicMaterial({ color: 0x9be7ff, transparent: true, opacity: 0.25, depthWrite: false }));
    shield.position.y = 0.9; shield.visible = false; g.add(shield);
    g.userData = { body: body, head: head, shield: shield };
    return g;
  }
  function hat(g, id, c) {
    var m;
    if (id === 'cap') { m = new T.Mesh(new T.SphereGeometry(0.35, 14, 8, 0, M.PI * 2, 0, M.PI / 2), lambert(c.clone().multiplyScalar(0.8))); m.position.y = 1.5; var b = new T.Mesh(new T.BoxGeometry(0.4, 0.04, 0.3), lambert(c.clone().multiplyScalar(0.8))); b.position.set(0, 1.52, -0.3); g.add(b); }
    else if (id === 'crown') { m = new T.Mesh(new T.CylinderGeometry(0.26, 0.22, 0.25, 8), lambert('#ffd23f')); m.position.y = 1.78; }
    else if (id === 'horns') { [-0.2, 0.2].forEach(function (x) { var h = new T.Mesh(new T.ConeGeometry(0.08, 0.3, 8), lambert('#fff3d6')); h.position.set(x, 1.72, 0); h.rotation.z = -x * 2; g.add(h); }); }
    else if (id === 'bow') { m = new T.Mesh(new T.TorusGeometry(0.12, 0.05, 6, 12), lambert('#ff4f8f')); m.position.set(0.2, 1.68, 0); }
    else if (id === 'chef') { m = new T.Mesh(new T.CylinderGeometry(0.3, 0.26, 0.4, 12), lambert('#ffffff')); m.position.y = 1.85; }
    else if (id === 'propeller') { m = new T.Mesh(new T.BoxGeometry(0.7, 0.03, 0.08), lambert('#ffd23f')); m.position.y = 1.8; m.userData.spin = true; }
    if (m) g.add(m);
    g.userData.hat = m;
  }
  function makeItem(type) {
    var g = new T.Group(), m;
    if (type === 'heal') { m = new T.Mesh(new T.CylinderGeometry(0.22, 0.22, 0.5, 12), lambert('#ffffff')); var cap = new T.Mesh(new T.CylinderGeometry(0.12, 0.12, 0.16, 10), lambert('#2fbf71')); cap.position.y = 0.32; g.add(cap); }
    else if (type === 'rapid') m = new T.Mesh(new T.OctahedronGeometry(0.35), lambert('#ffd23f'));
    else if (type === 'mega') m = new T.Mesh(new T.IcosahedronGeometry(0.42, 1), lambert('#ff4fa3'));
    else { m = new T.Mesh(new T.SphereGeometry(0.22, 12, 10), lambert('#2f9bff')); var m2 = new T.Mesh(new T.SphereGeometry(0.22, 12, 10), lambert('#7ed321')); m2.position.x = 0.3; g.add(m2); }
    g.add(m);
    var ring = new T.Mesh(new T.RingGeometry(0.5, 0.62, 24), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6, side: T.DoubleSide }));
    ring.rotation.x = -M.PI / 2; ring.position.y = -0.55; g.add(ring);
    return g;
  }

  /* ------------------------------------------------------------ paint */
  // a splat on a surface: n is its normal
  A.paint = function (x, y, z, n, color, big) {
    var i = A.decalN % MAX_DECALS;
    A.decalN++;
    tmpV.set(n[0], n[1], n[2]);
    tmpQ.setFromUnitVectors(Z, tmpV);
    var spin = new T.Quaternion().setFromAxisAngle(Z, (A.decalN * 2.399) % (M.PI * 2));
    tmpQ.multiply(spin);
    var s = (0.75 + (A.decalN * 0.37 % 0.5)) * (big || 1);
    tmpS.set(s, s, s);
    tmpM.compose(new T.Vector3(x + n[0] * 0.012, y + n[1] * 0.012, z + n[2] * 0.012), tmpQ, tmpS);
    A.decals.setMatrixAt(i, tmpM);
    A.decals.setColorAt(i, tmpC.set(color));
    A.decals.count = M.min(MAX_DECALS, A.decalN);
    A.decals.instanceMatrix.needsUpdate = true;
    if (A.decals.instanceColor) A.decals.instanceColor.needsUpdate = true;
  };
  A.burst = function (x, y, z, color, n, speed) {
    for (var i = 0; i < (n || 10); i++) {
      if (A.dropList.length >= MAX_DROPS) A.dropList.shift();
      var a = i * 2.399 + x, up = 0.4 + (i % 4) * 0.25, sp = (speed || 4) * (0.5 + (i % 3) * 0.3);
      A.dropList.push({ x: x, y: y, z: z, vx: M.cos(a) * sp, vy: up * sp, vz: M.sin(a) * sp, life: 0.6 + (i % 3) * 0.15, c: color, s: 0.06 + (i % 3) * 0.03 });
    }
  };

  /* ------------------------------------------------------------ each frame */
  A.sync = function (w, dt, view) {
    var t = w.t;
    // people
    for (var i = 0; i < w.ents.length; i++) {
      var e = w.ents[i], p = A.people[i];
      p.visible = e.alive && !(e.player && A.firstPerson);
      if (!p.visible) continue;
      p.position.set(e.x, e.y, e.z);
      p.rotation.y = e.yaw;
      var bob = M.hypot(e.vx, e.vz) > 1 ? M.abs(M.sin(t * 12 + e.id)) * 0.06 : 0;
      p.userData.body.position.y = 0.6 + bob;
      p.userData.body.material.emissive.setRGB(e.hitT > 0 ? 0.6 : 0, e.hitT > 0 ? 0.6 : 0, e.hitT > 0 ? 0.6 : 0);
      p.userData.shield.visible = e.shield > 0;
      var hatM = p.userData.hat;
      if (hatM && hatM.userData.spin) hatM.rotation.y = t * 12;
      // paint on them: the body takes on the colour of the last hit, as much as they are hurt
      var hurt = 1 - e.hp / 100;
      if (e.lastHit && hurt > 0.05) p.userData.head.material.color.set('#ffe1c4').lerp(tmpC.set(e.lastHit.color), hurt * 0.8);
      else p.userData.head.material.color.set('#ffe1c4');
    }
    // pickups
    for (var k = 0; k < w.items.length; k++) {
      var it = w.items[k], m = A.items[k];
      m.visible = it.t <= 0;
      m.rotation.y = t * 1.8 + k;
      m.position.y = it.y + 0.6 + M.sin(t * 3 + k) * 0.12;
    }
    // paint in the air
    var n = 0;
    for (var s = 0; s < w.shots.length && n < MAX_SHOTS; s++) {
      var sh = w.shots[s], r = sh.kind === 'balloon' ? 0.3 : sh.r;
      tmpM.makeScale(r, r, r); tmpM.setPosition(sh.x, sh.y, sh.z);
      A.shots.setMatrixAt(n, tmpM); A.shots.setColorAt(n, tmpC.set(sh.color)); n++;
    }
    A.shots.count = n;
    A.shots.instanceMatrix.needsUpdate = true;
    if (A.shots.instanceColor) A.shots.instanceColor.needsUpdate = true;
    // drops
    var d = 0;
    for (var q = A.dropList.length - 1; q >= 0; q--) {
      var o = A.dropList[q];
      o.life -= dt; o.vy -= 14 * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt;
      if (o.life <= 0 || o.y < 0) { A.dropList.splice(q, 1); continue; }
    }
    for (var j = 0; j < A.dropList.length; j++) {
      var dp = A.dropList[j];
      tmpM.makeScale(dp.s, dp.s, dp.s); tmpM.setPosition(dp.x, dp.y, dp.z);
      A.drops.setMatrixAt(d, tmpM); A.drops.setColorAt(d, tmpC.set(dp.c)); d++;
    }
    A.drops.count = d;
    A.drops.instanceMatrix.needsUpdate = true;
    if (A.drops.instanceColor) A.drops.instanceColor.needsUpdate = true;
    // the camera at the player's eyes (or circling the arena)
    var cam = A.camera;
    if (view) {
      cam.position.set(view.x, view.y, view.z);
      cam.rotation.set(view.pitch, view.yaw, 0);
    }
    A.kick = M.max(0, A.kick - dt * 6);
    A.blaster.visible = !!(view && view.hands);
    A.blaster.position.set(0.24, -0.25 + M.sin(t * 9) * (view && view.moving ? 0.01 : 0), -0.62 + A.kick * 0.06);
    A.blaster.rotation.x = A.kick * 0.2;
  };
  A.draw = function () { A.r.render(A.scene, A.camera); };

  /* ------------------------------------------------------------ your painter, on the title and in the locker */
  A.setDoll = function (color, hatId, rainbow) {
    if (!A.dScene) {
      A.dScene = new T.Scene();
      var l = new T.DirectionalLight(0xffffff, 2.2); l.position.set(1, 2, 3);
      A.dScene.add(new T.HemisphereLight(0xffffff, 0x8899aa, 1.5), l);
      A.dCam = new T.PerspectiveCamera(28, 1, 0.1, 30);
      A.dCam.position.set(0, 1.15, 5.2); A.dCam.lookAt(0, 0.95, 0);
      var pad = new T.Mesh(new T.CylinderGeometry(0.9, 1, 0.12, 28), lambert('#ffffff')); pad.position.y = -0.06; A.dScene.add(pad);
      A.dPad = pad;
    }
    var key = color + '|' + hatId + '|' + !!rainbow;
    if (A.dKey === key) return;
    A.dKey = key;
    if (A.doll) A.dScene.remove(A.doll);
    A.doll = makePerson({ color: color, hat: hatId, id: 0 });
    A.doll.userData.rainbow = !!rainbow;
    A.dScene.add(A.doll);
  };
  // x, y, w, h: the spot on the page in CSS pixels
  A.drawDoll = function (x, y, w, h, t) {
    if (!A.doll) return;
    var r = A.r, cw = r.domElement.clientWidth, ch = r.domElement.clientHeight, d = A.doll;
    d.rotation.y = M.PI + M.sin(t * 0.8) * 0.6;
    d.position.y = M.abs(M.sin(t * 2.4)) * 0.08;
    if (d.userData.rainbow) { tmpC.setHSL((t * 0.2) % 1, 0.9, 0.6); d.userData.body.material.color.copy(tmpC); }
    if (d.userData.hat && d.userData.hat.userData.spin) d.userData.hat.rotation.y = t * 10;
    A.dCam.aspect = w / h; A.dCam.updateProjectionMatrix();
    r.autoClear = false;
    r.setScissorTest(true);
    r.setViewport(x, ch - y - h, w, h); r.setScissor(x, ch - y - h, w, h);
    r.clearDepth();
    r.render(A.dScene, A.dCam);
    r.setScissorTest(false);
    r.setViewport(0, 0, cw, ch);
    r.autoClear = true;
  };
  A.resize = function (wd, ht, fov) {
    A.r.setSize(wd, ht, false);
    A.camera.aspect = wd / ht; A.camera.fov = fov || 75; A.camera.updateProjectionMatrix();
  };
})();

/* Desk Karts 3D (سباق المكاتب) — Silky 3D Three.js 3-Lane Desk Dash renderer.
 * Kit.gfx light graphics + DPR <= 1.25 + Kit.webgl.pacer + blobShadowPool + merged stationery meshes. */
(function () {
  'use strict';

  function createView(canvas, opts) {
    opts = opts || {};
    var T = window.THREE;
    var E = window.DeskKartsEngine;
    if (!T) {
      Kit.webgl.showNoGL({ el: 'scrError', callFail: true, error: 'three.js unavailable' });
      return null;
    }

    var gfx = opts.gfx || null;
    var wgl = Kit.webgl.createRenderer(canvas, {
      gfx: gfx,
      max: 1.25,
      softRatio: 0.75,
      srgb: true,
      noGL: { el: 'scrError', callFail: true }
    });
    if (!wgl) return null;

    var renderer = wgl.renderer;
    var software = wgl.software;
    var lowFx = software || wgl.light;

    var scene = new T.Scene();
    var skyColor = new T.Color(0x8cd8ff);
    scene.background = skyColor;
    scene.fog = new T.Fog(0xd8f0ff, 150, 380);

    var camera = new T.PerspectiveCamera(60, 16 / 9, 0.5, 420);
    camera.position.set(0, 6.5, 14);
    camera.lookAt(0, 1.5, 0);

    // Warm sunlit classroom lighting
    var hemi = new T.HemisphereLight(0xfffef2, 0xa8c8dc, 1.48);
    var sun = new T.DirectionalLight(0xfff5db, 1.85);
    sun.position.set(42, 78, 48);
    var fill = new T.DirectionalLight(0xffe9c7, 0.90);
    fill.position.set(-48, 36, -34);
    scene.add(hemi, sun, fill);

    var C = new T.Color(), M4 = new T.Matrix4(), Q = new T.Quaternion(), EU = new T.Euler();
    var V1 = new T.Vector3(), S1 = new T.Vector3();

    var MAT_LIT = new T.MeshLambertMaterial({ vertexColors: true });
    var MAT_GLOW = new T.MeshBasicMaterial({ vertexColors: true });
    var MAT_INK = new T.MeshLambertMaterial({ color: 0x2c1d6b, emissive: 0x120c32 });

    function mkTex(w, h, fn) {
      var c = document.createElement('canvas');
      c.width = w; c.height = h;
      fn(c.getContext('2d'));
      var tex = new T.CanvasTexture(c);
      if (T.SRGBColorSpace) tex.colorSpace = T.SRGBColorSpace;
      return tex;
    }

    var QUESTION_TEX = mkTex(128, 128, function (g) {
      var gr = g.createLinearGradient(0, 0, 128, 128);
      gr.addColorStop(0, '#ffe85c'); gr.addColorStop(0.55, '#ffb703'); gr.addColorStop(1, '#f48c06');
      g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
      g.strokeStyle = '#fff9db'; g.lineWidth = 8; g.strokeRect(8, 8, 112, 112);
      g.strokeStyle = '#7c3a00'; g.lineWidth = 4; g.strokeRect(2, 2, 124, 124);
      g.font = '800 84px Fredoka, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineWidth = 10; g.strokeStyle = '#222842'; g.strokeText('?', 64, 68);
      g.fillStyle = '#fff'; g.fillText('?', 64, 68);
    });

    /* ---------------------------------------------------- Batched Box Geometry */
    // Item: [cx, cy, cz, w, h, d, ry, rz, hex, glow]
    function buildBoxes(items) {
      var lit = [], glow = [];
      for (var i = 0; i < items.length; i++) (items[i][9] ? glow : lit).push(items[i]);
      var all = lit.concat(glow);
      var vertCount = all.length * 36;
      var pos = new Float32Array(vertCount * 3);
      var nor = new Float32Array(vertCount * 3);
      var col = new Float32Array(vertCount * 3);
      var o = 0;

      var faces = [
        { n: [ 1,  0,  0], v: [[ 0.5, -0.5,  0.5], [ 0.5, -0.5, -0.5], [ 0.5,  0.5, -0.5], [ 0.5,  0.5,  0.5]] },
        { n: [-1,  0,  0], v: [[-0.5, -0.5, -0.5], [-0.5, -0.5,  0.5], [-0.5,  0.5,  0.5], [-0.5,  0.5, -0.5]] },
        { n: [ 0,  1,  0], v: [[-0.5,  0.5,  0.5], [ 0.5,  0.5,  0.5], [ 0.5,  0.5, -0.5], [-0.5,  0.5, -0.5]] },
        { n: [ 0, -1,  0], v: [[-0.5, -0.5, -0.5], [ 0.5, -0.5, -0.5], [ 0.5, -0.5,  0.5], [-0.5, -0.5,  0.5]] },
        { n: [ 0,  0,  1], v: [[-0.5, -0.5,  0.5], [ 0.5, -0.5,  0.5], [ 0.5,  0.5,  0.5], [-0.5,  0.5,  0.5]] },
        { n: [ 0,  0, -1], v: [[ 0.5, -0.5, -0.5], [-0.5, -0.5, -0.5], [-0.5,  0.5, -0.5], [ 0.5,  0.5, -0.5]] }
      ];
      var idx6 = [0, 1, 2, 0, 2, 3];

      for (i = 0; i < all.length; i++) {
        var b = all[i];
        var cx = b[0], cy = b[1], cz = b[2], w = b[3], h = b[4], d = b[5];
        var ry = b[6] || 0, rz = b[7] || 0;
        C.setHex(b[8]);
        var cr = C.r, cg = C.g, cb = C.b;
        var cyc = Math.cos(ry), cys = Math.sin(ry), czc = Math.cos(rz), czs = Math.sin(rz);

        for (var f = 0; f < 6; f++) {
          var fc = faces[f];
          var nx0 = fc.n[0] * czc - fc.n[1] * czs;
          var ny0 = fc.n[0] * czs + fc.n[1] * czc;
          var nz0 = fc.n[2];
          var nx = nx0 * cyc + nz0 * cys, ny = ny0, nz = -nx0 * cys + nz0 * cyc;
          for (var k = 0; k < 6; k++) {
            var pt = fc.v[idx6[k]];
            var lx = pt[0] * w, ly = pt[1] * h, lz = pt[2] * d;
            var rx = lx * czc - ly * czs, ry2 = lx * czs + ly * czc;
            pos[o] = rx * cyc + lz * cys + cx;
            pos[o + 1] = ry2 + cy;
            pos[o + 2] = -rx * cys + lz * cyc + cz;
            nor[o] = nx; nor[o + 1] = ny; nor[o + 2] = nz;
            col[o] = cr; col[o + 1] = cg; col[o + 2] = cb;
            o += 3;
          }
        }
      }

      var geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.BufferAttribute(pos, 3));
      geo.setAttribute('normal', new T.BufferAttribute(nor, 3));
      geo.setAttribute('color', new T.BufferAttribute(col, 3));
      var split = lit.length * 36;
      if (split > 0) geo.addGroup(0, split, 0);
      if (vertCount > split) geo.addGroup(split, vertCount - split, 1);
      geo.computeBoundingSphere();
      return geo;
    }

    function makeDeskTex(L) {
      return mkTex(512, 512, function (g) {
        C.setHex(L.deskColor);
        g.fillStyle = '#' + C.getHexString();
        g.fillRect(0, 0, 512, 512);
        for (var y = 0; y < 512; y += 64) {
          g.fillStyle = 'rgba(70, 35, 10, 0.09)'; g.fillRect(0, y, 512, 3);
          g.fillStyle = 'rgba(255, 240, 210, 0.09)'; g.fillRect(0, y + 3, 512, 4);
        }
        var mx = 36, my = 44, mw = 440, mh = 424;
        g.fillStyle = 'rgba(40, 22, 8, 0.20)'; g.fillRect(mx + 6, my + 8, mw, mh);
        C.setHex(L.matColor);
        g.fillStyle = '#' + C.getHexString();
        g.fillRect(mx, my, mw, mh);
        g.strokeStyle = L.theme === 'math' ? 'rgba(72, 138, 220, 0.28)' : 'rgba(255, 255, 255, 0.24)';
        g.lineWidth = 1.6;
        var st = L.theme === 'math' ? 22 : 30;
        for (var gx = mx + st; gx < mx + mw; gx += st) { g.beginPath(); g.moveTo(gx, my); g.lineTo(gx, my + mh); g.stroke(); }
        for (var gy = my + st; gy < my + mh; gy += st) { g.beginPath(); g.moveTo(mx, gy); g.lineTo(mx + mw, gy); g.stroke(); }
        if (L.theme === 'math') {
          g.strokeStyle = 'rgba(255, 86, 86, 0.5)'; g.lineWidth = 2.5;
          g.beginPath(); g.moveTo(mx + 46, my); g.lineTo(mx + 46, my + mh); g.stroke();
        }
        g.strokeStyle = 'rgba(255, 255, 255, 0.72)'; g.lineWidth = 4;
        g.strokeRect(mx + 6, my + 6, mw - 12, mh - 12);
      });
    }

    // Sunlit Classroom Walls Panorama (1 merged mesh!)
    (function buildRoom() {
      var rb = [], WALL = 0xfff8e2, WOOD = 0xd99e5b, TRIM = 0xfffdf5, SKY = 0x8ad8ff;
      var BC = [0xff5252, 0x2979ff, 0x2ecc71, 0xffca28, 0x9b51ff];
      function P(x, y, z, w, h, d, c, gl, rz) { rb.push([x, y, z, w, h, d, 0, rz || 0, c, gl || 0]); }
      [[0, -185, 420, 4], [0, 185, 420, 4], [-210, 0, 4, 374], [210, 0, 4, 374]].forEach(function (a) {
        P(a[0], 34, a[1], a[2], 108, a[3], WALL);
        P(a[0], -12, a[1], a[2] === 4 ? 5 : a[2], 26, a[3] === 4 ? 5 : a[3], WOOD);
      });
      // Sunlit classroom windows & festive bunting
      [[-115, -181, 64, 40, 0], [115, -181, 64, 40, 0], [-206, -65, 68, 40, 1], [-206, 65, 68, 40, 1], [206, -65, 68, 40, 1], [206, 65, 68, 40, 1]].forEach(function (u) {
        var x = u[0], z = u[1], w = u[2], h = u[3], az = u[4];
        P(x, 38, z, az ? 1.8 : w, h, az ? w : 1.8, SKY, 1);
        P(x, 38 + h * 0.5, z, az ? 3 : w + 3, 2.8, az ? w + 3 : 3, TRIM);
        P(x, 38 - h * 0.5, z, az ? 3.4 : w + 4, 3.2, az ? w + 4 : 3.4, TRIM);
      });
      // Green school chalkboard on north wall
      P(0, 38, -181, 108, 44, 2.6, 0xb8753a);
      P(0, 38, -179.4, 100, 37, 1.0, 0x1e523d);
      for (var i = 0; i < 16; i++) {
        var px = -150 + i * 20, y = 72 - Math.sin((i / 15) * Math.PI) * 7;
        P(px, y, -178, 8, 9, 1, BC[i % 5], 1, i % 2 ? 0.12 : -0.12);
      }
      scene.add(new T.Mesh(buildBoxes(rb), [MAT_LIT, MAT_GLOW]));
    })();

    /* ---------------------------------------------------- 3-Lane Track Ribbon */
    function buildTrackRibbon(L) {
      var S = L.samples, N = S.length, hw = L.hw;
      // 9 strips: left curb, left edge, lane -1, dash -2.05, lane 0, dash +2.05, lane +1, right edge, right curb
      var strips = [
        [-hw - 0.2, -hw + 0.65, 'curb'],
        [-hw + 0.65, -hw + 0.92, 'edge'],
        [-hw + 0.92, -2.22,      'roadA'],
        [-2.22,      -1.88,      'dash'],
        [-1.88,       1.88,      'roadB'],
        [ 1.88,       2.22,      'dash'],
        [ 2.22,       hw - 0.92, 'roadA'],
        [ hw - 0.92,  hw - 0.65, 'edge'],
        [ hw - 0.65,  hw + 0.2,  'curb']
      ];
      var quadCount = N * strips.length;
      var pos = new Float32Array(quadCount * 18);
      var nor = new Float32Array(quadCount * 18);
      var col = new Float32Array(quadCount * 18);
      var o = 0;

      var cRoadA = new T.Color(L.roadColor).multiplyScalar(0.86);
      var cRoadB = new T.Color(L.roadColor).multiplyScalar(0.95);
      var cCurbA = new T.Color(L.curbA), cCurbB = new T.Color(L.curbB);
      var cWhite = new T.Color(0xffffff), cDark = new T.Color(0x222638), cDash = new T.Color(0xfff59d);

      function pushQuad(ax, az, bx, bz, cx, cz, dx, dz, y, colorObj) {
        var r = colorObj.r, g = colorObj.g, b = colorObj.b;
        var pts = [ax, y, az, bx, y, bz, cx, y, cz, ax, y, az, cx, y, cz, dx, y, dz];
        for (var p = 0; p < 18; p += 3) {
          pos[o] = pts[p]; pos[o + 1] = pts[p + 1]; pos[o + 2] = pts[p + 2];
          nor[o] = 0; nor[o + 1] = 1; nor[o + 2] = 0;
          col[o] = r; col[o + 1] = g; col[o + 2] = b;
          o += 3;
        }
      }

      for (var i = 0; i < N; i++) {
        var a = S[i], b = S[(i + 1) % N];
        var isStart = (i === 0 || i === 1 || i === N - 1);
        var curbCol = (Math.floor(i / 2) % 2 === 0) ? cCurbA : cCurbB;
        var dashOn = (Math.floor(i / 2) % 2 === 0);
        for (var st = 0; st < strips.length; st++) {
          var l0 = strips[st][0], l1 = strips[st][1], kind = strips[st][2];
          var cc = kind === 'roadB' ? cRoadB : cRoadA;
          var y = 0.055;
          if (kind === 'curb') { cc = curbCol; y = 0.072; }
          else if (kind === 'edge') { cc = cWhite; y = 0.066; }
          else if (kind === 'dash') { cc = dashOn ? cDash : cRoadA; y = 0.064; }
          if (isStart && kind !== 'curb') {
            cc = ((i + st) % 2 === 0) ? cWhite : cDark;
            y = 0.078;
          }
          pushQuad(
            a.x + a.nx * l0, a.z + a.nz * l0,
            a.x + a.nx * l1, a.z + a.nz * l1,
            b.x + b.nx * l1, b.z + b.nz * l1,
            b.x + b.nx * l0, b.z + b.nz * l0,
            y, cc
          );
        }
      }

      var geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.BufferAttribute(pos, 3));
      geo.setAttribute('normal', new T.BufferAttribute(nor, 3));
      geo.setAttribute('color', new T.BufferAttribute(col, 3));
      geo.computeBoundingSphere();
      return new T.Mesh(geo, MAT_LIT);
    }

    function buildPropsAndFeatures(L) {
      var boxes = [];
      var S = L.samples;
      var start = S[2];

      // Start / Finish Giant Pencil Archway cleanly ahead of starting grid!
      var archH = 12.5;
      for (var side = -1; side <= 1; side += 2) {
        var px = start.x + start.nx * side * (L.hw + 2.2);
        var pz = start.z + start.nz * side * (L.hw + 2.2);
        boxes.push([px, archH * 0.5, pz, 1.8, archH, 1.8, -start.ang, 0, 0xffca28, 0]);
        boxes.push([px, archH + 1.0, pz, 1.9, 1.6, 1.9, -start.ang, 0, 0xff77a9, 0]);
      }
      boxes.push([start.x, archH - 0.5, start.z, 2.2, 2.2, (L.hw + 2.6) * 2, -start.ang, 0, 0x222842, 0]);
      boxes.push([start.x, archH - 0.5, start.z, 2.4, 1.2, (L.hw + 1.6) * 2, -start.ang, 0, 0xffcf2b, 1]);

      // Textbook Jump Ramps placed cleanly on their lane!
      for (var ri = 0; ri < L.ramps.length; ri++) {
        var rm = L.ramps[ri];
        boxes.push([rm.x, 0.72, rm.z, 6.2, 1.1, 3.6, -rm.ang, 0.24, 0xff5252, 0]);
        boxes.push([rm.x, 1.32, rm.z, 5.4, 0.22, 3.2, -rm.ang, 0.24, 0xfff8dc, 1]);
      }

      // Colorful giant school stationery props safely outside road
      var propSpots = [
        [0, 0], [-52, 12], [58, -8], [-15, -24], [25, 22],
        [-168, -72], [168, -72], [-168, 72], [168, 72],
        [0, 118], [0, -118]
      ];
      var cols = [0xff5964, 0x29a8ff, 0xffd23f, 0x3ddc84, 0x9b51ff, 0xff8a24];
      for (var pi = 0; pi < propSpots.length; pi++) {
        var sx = propSpots[pi][0], sz = propSpots[pi][1];
        // Verify clear of track samples
        var clear = true;
        for (var si = 0; si < S.length; si += 4) {
          if (Math.hypot(S[si].x - sx, S[si].z - sz) < L.hw + 11) { clear = false; break; }
        }
        if (!clear) continue;
        var col = cols[pi % cols.length];
        if (pi % 3 === 0) {
          // Stacked giant colorful textbooks!
          boxes.push([sx, 2.0, sz, 15, 4, 11, pi * 0.4, 0, col, 0]);
          boxes.push([sx + 0.5, 5.8, sz - 0.4, 13.5, 3.6, 10, pi * 0.4 + 0.22, 0, cols[(pi + 2) % cols.length], 0]);
          boxes.push([sx - 0.4, 9.0, sz + 0.3, 12, 3.0, 9, pi * 0.4 - 0.18, 0, 0xfff8dc, 0]);
        } else if (pi % 3 === 1) {
          // Giant wooden ruler standing / leaning!
          boxes.push([sx, 1.2, sz, 26, 2.2, 5.5, pi * 0.7, 0, 0xf2c14e, 0]);
          boxes.push([sx, 2.4, sz, 24, 0.3, 1.0, pi * 0.7, 0, 0x3b2416, 0]);
        } else {
          // Giant colored pencil / beaker landmark!
          boxes.push([sx, 9.0, sz, 4.4, 18, 4.4, pi * 0.5, 0, col, 0]);
          boxes.push([sx, 19.2, sz, 3.2, 3.2, 3.2, pi * 0.5, 0, 0xffe4b5, 0]);
          boxes.push([sx, 21.4, sz, 1.6, 2.0, 1.6, pi * 0.5, 0, 0x222842, 0]);
        }
      }

      // Outer guardrail markers (giant pastel colored pencils along edges at wide bends!)
      for (var gi = 0; gi < S.length; gi += 10) {
        var sp = S[gi];
        var next = S[(gi + 10) % S.length];
        var mx = (sp.x + next.x) * 0.5, mz = (sp.z + next.z) * 0.5;
        var dx = next.x - sp.x, dz = next.z - sp.z;
        var segL = Math.hypot(dx, dz) * 0.82;
        var ang = Math.atan2(dz, dx);
        for (var sd = -1; sd <= 1; sd += 2) {
          var ox = mx + sp.nx * sd * (L.hw + 1.0);
          var oz = mz + sp.nz * sd * (L.hw + 1.0);
          boxes.push([ox, 0.65, oz, segL, 1.1, 0.9, -ang, 0, cols[(gi + (sd > 0 ? 2 : 0)) % cols.length], 0]);
        }
      }

      return new T.Mesh(buildBoxes(boxes), [MAT_LIT, MAT_GLOW]);
    }

    /* ---------------------------------------------------- Track State & Dynamic Meshes */
    var trackGroup = new T.Group();
    scene.add(trackGroup);
    var currentTrackId = null;
    var boostMeshes = [], eraserMeshes = [], boxMeshes = [], inkMeshes = [];
    var deskTex = null;

    var GEO_BOX = new T.BoxGeometry(1.75, 1.75, 1.75);
    var MAT_BOX = new T.MeshLambertMaterial({ map: QUESTION_TEX });
    var GEO_BOOST = new T.PlaneGeometry(5.6, 3.4);
    GEO_BOOST.rotateX(-Math.PI / 2);
    var BOOST_TEX = mkTex(128, 128, function (g) {
      g.fillStyle = '#08203e'; g.fillRect(0, 0, 128, 128);
      g.strokeStyle = '#38e8ff'; g.lineWidth = 10; g.lineCap = 'round'; g.lineJoin = 'round';
      for (var k = 0; k < 3; k++) {
        var x = 22 + k * 34;
        g.strokeStyle = k === 2 ? '#ffd23f' : '#38e8ff';
        g.beginPath(); g.moveTo(x, 22); g.lineTo(x + 28, 64); g.lineTo(x, 106); g.stroke();
      }
    });
    var MAT_BOOST = new T.MeshBasicMaterial({ map: BOOST_TEX });
    var GEO_INK = new T.CylinderGeometry(1, 1.05, 0.08, 14);

    function clearTrack() {
      while (trackGroup.children.length) {
        var ch = trackGroup.children[0];
        trackGroup.remove(ch);
        if (ch.geometry && ch.geometry !== GEO_BOX && ch.geometry !== GEO_BOOST && ch.geometry !== GEO_INK) {
          ch.geometry.dispose();
        }
      }
      if (deskTex) { deskTex.dispose(); deskTex = null; }
      boostMeshes.length = 0;
      eraserMeshes.length = 0;
      boxMeshes.length = 0;
      inkMeshes.length = 0;
    }

    function loadTrack(L) {
      if (currentTrackId === L.id) return;
      clearTrack();
      currentTrackId = L.id;
      skyColor.setHex(L.skyColor);
      scene.background = skyColor;
      scene.fog.color.setHex(L.skyColor).lerp(new T.Color(0xffffff), 0.45);

      // Giant Wooden School Desk Surface
      deskTex = makeDeskTex(L);
      var deskMesh = new T.Mesh(
        new T.PlaneGeometry(420, 360),
        new T.MeshLambertMaterial({ map: deskTex })
      );
      deskMesh.rotation.x = -Math.PI / 2;
      trackGroup.add(deskMesh);

      trackGroup.add(buildTrackRibbon(L));
      trackGroup.add(buildPropsAndFeatures(L));

      // Boost Pads
      for (var i = 0; i < L.boosts.length; i++) {
        var bp = L.boosts[i];
        var bm = new T.Mesh(GEO_BOOST, MAT_BOOST);
        bm.position.set(bp.x, 0.11, bp.z);
        bm.rotation.y = -bp.ang;
        trackGroup.add(bm);
        boostMeshes.push(bm);
      }

      // Bouncy Pink-and-Blue School Erasers!
      for (i = 0; i < L.erasers.length; i++) {
        var er = L.erasers[i];
        var eg = new T.Group();
        var pink = new T.Mesh(new T.BoxGeometry(2.4, 1.35, 1.9), new T.MeshLambertMaterial({ color: 0xff77a9 }));
        pink.position.set(-0.35, 0.68, 0);
        var blue = new T.Mesh(new T.BoxGeometry(1.1, 1.35, 1.9), new T.MeshLambertMaterial({ color: 0x3ba7ff }));
        blue.position.set(1.3, 0.68, 0);
        eg.add(pink, blue);
        eg.position.set(er.x, 0, er.z);
        eg.rotation.y = -er.ang + 0.35;
        trackGroup.add(eg);
        eraserMeshes.push(eg);
      }

      // Glossy Ink Puddles
      for (i = 0; i < L.inks.length; i++) {
        var ik = L.inks[i];
        var im = new T.Mesh(GEO_INK, MAT_INK);
        im.position.set(ik.x, 0.08, ik.z);
        im.scale.set(ik.r, 1, ik.r);
        trackGroup.add(im);
        inkMeshes.push(im);
      }

      // Glowing ? Gift Boxes
      for (i = 0; i < L.itemSpawns.length; i++) {
        var ib = L.itemSpawns[i];
        var qm = new T.Mesh(GEO_BOX, MAT_BOX);
        qm.position.set(ib.x, 1.35, ib.z);
        trackGroup.add(qm);
        boxMeshes.push(qm);
      }
    }

    /* ---------------------------------------------------- Pooled Coins, Shadows, Projectiles & Particles */
    var MAX_COINS = 40;
    var coinGeo = new T.CylinderGeometry(0.68, 0.68, 0.22, 12);
    coinGeo.rotateX(Math.PI / 2);
    var coinInst = new T.InstancedMesh(coinGeo, new T.MeshLambertMaterial({ color: 0xffd54f, emissive: 0x452800 }), MAX_COINS);
    coinInst.frustumCulled = false;
    coinInst.count = 0;
    scene.add(coinInst);

    var shadowPool = Kit.webgl.blobShadowPool(scene, 72, { opacity: 0.38, yOffset: 0.085 });

    // Projectiles (Homing Paper Planes & Eraser Blasts)
    var MAX_PROJ = 8;
    var planePool = [], shellPool = [];
    for (var pi = 0; pi < MAX_PROJ; pi++) {
      var pg = new T.Group();
      var wing = new T.Mesh(new T.ConeGeometry(1.1, 2.6, 3), new T.MeshLambertMaterial({ color: 0xffffff, emissive: 0x222233 }));
      wing.rotation.z = -Math.PI / 2;
      wing.scale.set(0.32, 1, 1.15);
      var stripe = new T.Mesh(new T.BoxGeometry(1.6, 0.18, 0.32), new T.MeshBasicMaterial({ color: 0xff3d7f }));
      pg.add(wing, stripe);
      pg.visible = false;
      scene.add(pg);
      planePool.push(pg);

      var sg = new T.Mesh(new T.BoxGeometry(1.6, 0.9, 1.3), new T.MeshLambertMaterial({ color: 0x29e3ff, emissive: 0x0c3c4f }));
      sg.visible = false;
      scene.add(sg);
      shellPool.push(sg);
    }

    // Pooled 3D Spark / Confetti Particles
    var MAX_PARTS = 96;
    var partInst = new T.InstancedMesh(new T.BoxGeometry(0.45, 0.45, 0.45), new T.MeshBasicMaterial({ color: 0xffffff }), MAX_PARTS);
    partInst.frustumCulled = false;
    partInst.count = 0;
    scene.add(partInst);
    var parts = [];
    for (var pti = 0; pti < MAX_PARTS; pti++) parts.push({ life: 0, max: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, g: 12, size: 0.5, color: 0xffffff });
    var partCursor = 0;

    function spawnPart(x, y, z, vx, vy, vz, color, size, life, g) {
      var pt = parts[partCursor];
      partCursor = (partCursor + 1) % MAX_PARTS;
      pt.x = x; pt.y = y; pt.z = z; pt.vx = vx; pt.vy = vy; pt.vz = vz;
      pt.color = color; pt.size = size; pt.life = life; pt.max = life; pt.g = g;
    }

    function burst(x, y, z, count, colors, speed, up, size, life) {
      if (view.calm) return;
      var n = lowFx ? Math.max(4, Math.floor(count * 0.55)) : count;
      for (var i = 0; i < n; i++) {
        var a = (i / n) * Math.PI * 2 + (i % 3) * 0.25;
        var sp = speed * (0.45 + ((i * 37) % 10) * 0.06);
        spawnPart(x, y, z, Math.cos(a) * sp, up * (0.5 + ((i * 19) % 10) * 0.06), Math.sin(a) * sp, colors[i % colors.length], size, life, 14);
      }
    }

    /* ---------------------------------------------------- Chunky 3D Toy Karts */
    var kartRigs = [];
    var GEO_WHEEL = new T.CylinderGeometry(0.48, 0.48, 0.42, 10);
    GEO_WHEEL.rotateX(Math.PI / 2);
    var MAT_TIRE = new T.MeshLambertMaterial({ color: 0x222842 });
    var MAT_HUB = new T.MeshLambertMaterial({ color: 0xfff8dc });

    function buildKartRig(k) {
      var root = new T.Group();
      var chassis = new T.Group();
      root.add(chassis);

      var mBody = new T.MeshLambertMaterial({ color: k.color });
      var mTrim = new T.MeshLambertMaterial({ color: k.trim });
      var mDark = new T.MeshLambertMaterial({ color: 0x222842 });

      if (k.body === 1) {
        // Pencil Rocket Kart
        var cyl = new T.Mesh(new T.CylinderGeometry(0.62, 0.72, 2.8, 8), mBody);
        cyl.rotation.z = -Math.PI / 2; cyl.position.y = 0.76;
        var nose = new T.Mesh(new T.ConeGeometry(0.62, 1.0, 8), new T.MeshLambertMaterial({ color: 0xffe4b5 }));
        nose.rotation.z = -Math.PI / 2; nose.position.set(1.85, 0.76, 0);
        chassis.add(cyl, nose);
      } else if (k.body === 2) {
        // Mini School Bus
        var bus = new T.Mesh(new T.BoxGeometry(3.1, 1.35, 1.85), mBody);
        bus.position.y = 1.02;
        var stripe = new T.Mesh(new T.BoxGeometry(3.14, 0.28, 1.88), mTrim);
        stripe.position.y = 0.86;
        chassis.add(bus, stripe);
      } else if (k.body === 3) {
        // Super Buggy
        var base = new T.Mesh(new T.BoxGeometry(2.9, 0.72, 1.85), mBody);
        base.position.y = 0.68;
        var wing = new T.Mesh(new T.BoxGeometry(0.55, 0.22, 2.2), mTrim);
        wing.position.set(-1.35, 1.38, 0);
        chassis.add(base, wing);
      } else {
        // Classic Chunky Eraser Racer
        var hull = new T.Mesh(new T.BoxGeometry(2.95, 0.78, 1.85), mBody);
        hull.position.y = 0.68;
        var hood = new T.Mesh(new T.BoxGeometry(1.1, 0.45, 1.5), mTrim);
        hood.position.set(0.75, 0.96, 0);
        var spoiler = new T.Mesh(new T.BoxGeometry(0.42, 0.18, 2.0), mTrim);
        spoiler.position.set(-1.32, 1.24, 0);
        chassis.add(hull, hood, spoiler);
      }

      // Driver helmet + visor
      var driver = new T.Group();
      driver.position.set(-0.15, k.body === 2 ? 1.82 : 1.32, 0);
      var head = new T.Mesh(new T.SphereGeometry(0.54, 10, 8), new T.MeshLambertMaterial({ color: k.helmet }));
      var visor = new T.Mesh(new T.BoxGeometry(0.45, 0.26, 0.72), mDark);
      visor.position.set(0.32, 0.05, 0);
      driver.add(head, visor);
      chassis.add(driver);

      // 4 chunky wheels
      var wheels = [];
      var wPos = [[0.95, 0.46, 1.05], [0.95, 0.46, -1.05], [-0.95, 0.46, 1.05], [-0.95, 0.46, -1.05]];
      for (var wi = 0; wi < 4; wi++) {
        var wg = new T.Group();
        wg.position.set(wPos[wi][0], wPos[wi][1], wPos[wi][2]);
        var tire = new T.Mesh(GEO_WHEEL, MAT_TIRE);
        var hub = new T.Mesh(new T.CylinderGeometry(0.24, 0.24, 0.46, 8), MAT_HUB);
        hub.rotation.x = Math.PI / 2;
        wg.add(tire, hub);
        root.add(wg);
        wheels.push(wg);
      }

      // Turbo Flame Cone
      var flame = new T.Mesh(new T.ConeGeometry(0.46, 1.9, 7), new T.MeshBasicMaterial({ color: 0xffcf2b }));
      flame.rotation.z = Math.PI / 2;
      flame.position.set(-2.15, 0.65, 0);
      flame.visible = false;
      chassis.add(flame);

      // Rubber Shield Bubble
      var shield = new T.Mesh(
        new T.SphereGeometry(2.05, 12, 10),
        new T.MeshBasicMaterial({ color: 0x38e890, transparent: true, opacity: 0.34, wireframe: false })
      );
      shield.position.y = 0.95;
      shield.visible = false;
      root.add(shield);

      // Floating held item diamond above rear
      var itemBadge = new T.Mesh(new T.OctahedronGeometry(0.44), new T.MeshBasicMaterial({ color: 0xffffff }));
      itemBadge.position.set(-0.9, 2.35, 0);
      itemBadge.visible = false;
      root.add(itemBadge);

      scene.add(root);
      return { root: root, chassis: chassis, driver: driver, wheels: wheels, flame: flame, shield: shield, itemBadge: itemBadge, body: k.body, color: k.color };
    }

    function ensureKarts(karts) {
      for (var i = 0; i < karts.length; i++) {
        var k = karts[i], rig = kartRigs[i];
        if (!rig || rig.body !== k.body || rig.color !== k.color) {
          if (rig) scene.remove(rig.root);
          kartRigs[i] = buildKartRig(k);
        }
      }
    }

    /* ---------------------------------------------------- Single Crisp 3D Follow Camera (1P & 2P!) */
    var camPos = new T.Vector3(0, 6.5, 14), camLook = new T.Vector3(0, 1.5, 0);
    var camYaw = 0, camFov = 60, lastAspect = 0, lastFov = 0;
    var viewW = 1280, viewH = 720;
    var shaker = Kit.shake({ decay: 3.4 });

    function setInst(inst, idx, x, y, z, sx, sy, sz, rx, ry, rz) {
      V1.set(x, y, z); EU.set(rx, ry, rz); Q.setFromEuler(EU); S1.set(sx, sy, sz);
      M4.compose(V1, Q, S1);
      inst.setMatrixAt(idx, M4);
    }

    function sync(w, dt, snapCam) {
      loadTrack(w.L);
      ensureKarts(w.karts);

      var t = w.worldTime;
      if (shadowPool) shadowPool.reset();

      for (var i = 0; i < w.erasers.length && i < eraserMeshes.length; i++) {
        var sq = w.erasers[i].squash;
        eraserMeshes[i].scale.set(1 + sq * 0.28, 1 - sq * 0.34, 1 + sq * 0.28);
      }
      for (i = 0; i < boostMeshes.length; i++) {
        var bpulse = 1 + Math.sin(t * 9 + i) * 0.05;
        boostMeshes[i].scale.set(bpulse, 1, 1);
      }
      for (i = 0; i < w.itemBoxes.length && i < boxMeshes.length; i++) {
        var ib = w.itemBoxes[i], bm = boxMeshes[i];
        bm.visible = ib.active;
        if (ib.active) {
          bm.position.y = 1.35 + Math.sin(t * 4 + i) * 0.24;
          bm.rotation.y = t * 2.2 + i;
          bm.rotation.x = Math.sin(t * 2 + i) * 0.25;
          if (shadowPool) shadowPool.add(ib.x, 0, ib.z, 1.8, 1.8, 0);
        }
      }

      var cnIdx = 0;
      for (i = 0; i < w.coins.length && cnIdx < MAX_COINS; i++) {
        var cn = w.coins[i];
        if (!cn.active) continue;
        setInst(coinInst, cnIdx++, cn.x, 1.05 + Math.sin(t * 4.5 + i) * 0.18, cn.z, 1, 1, 1, 0, t * 3.4 + i, 0);
        if (shadowPool) shadowPool.add(cn.x, 0, cn.z, 1.1, 1.1, 0);
      }
      Kit.webgl.shrinkCount(coinInst, cnIdx);

      // Projectiles
      var plCount = 0, shCount = 0;
      for (i = 0; i < w.projectiles.length; i++) {
        var pr = w.projectiles[i];
        if (pr.kind === 'plane' && plCount < MAX_PROJ) {
          var pm = planePool[plCount++];
          pm.visible = true;
          pm.position.set(pr.x, pr.y + Math.sin(t * 14 + pr.id) * 0.15, pr.z);
          pm.rotation.set(Math.sin(t * 10 + pr.id) * 0.18, -pr.ang, 0);
          if (shadowPool) shadowPool.add(pr.x, 0, pr.z, 1.5, 1.2, -pr.ang);
        } else if (pr.kind === 'shell' && shCount < MAX_PROJ) {
          var sm = shellPool[shCount++];
          sm.visible = true;
          sm.position.set(pr.x, pr.y * 0.75, pr.z);
          sm.rotation.set(0, t * 14 + pr.id, 0);
          if (shadowPool) shadowPool.add(pr.x, 0, pr.z, 1.5, 1.5, 0);
        }
      }
      for (i = plCount; i < MAX_PROJ; i++) planePool[i].visible = false;
      for (i = shCount; i < MAX_PROJ; i++) shellPool[i].visible = false;

      // Sync all 4 karts
      for (i = 0; i < w.karts.length; i++) {
        var k = w.karts[i], rig = kartRigs[i];
        rig.root.position.set(k.x, k.y, k.z);
        var slipYaw = k.drifting ? -k.driftDir * 0.34 : 0;
        var laneYaw = -k.leanVis * 0.24;
        var spinYaw = k.spinT > 0 ? k.spinT * Math.PI * 6 : 0;
        rig.root.rotation.y = -k.ang + slipYaw + laneYaw + spinYaw;

        var pitch = k.airborne ? E.clamp(k.vy * 0.04, -0.35, 0.40) : (k.boostT > 0 ? 0.06 : 0);
        var roll = -k.leanVis * 0.18 - (k.drifting ? k.driftDir * 0.10 : 0);
        var bob = Math.sin(t * (k.speed > 2 ? 22 : 8) + i * 1.4) * (k.speed > 2 ? 0.045 : 0.03);
        rig.chassis.position.y = bob;
        rig.chassis.rotation.z = pitch;
        rig.chassis.rotation.x = roll;
        rig.driver.rotation.x = -k.leanVis * 0.22;

        for (var wi = 0; wi < 4; wi++) rig.wheels[wi].rotation.z = -k.wheelSpin;

        if (k.boostT > 0 || k.rocketT > 0) {
          rig.flame.visible = true;
          var fs = 0.85 + Math.sin(t * 48 + i) * 0.35;
          rig.flame.scale.set(fs * 1.35, 0.85 + fs * 0.25, 0.85 + fs * 0.25);
          if (!view.calm && (!lowFx || i < 2) && Math.sin(t * 50 + i) > 0.3) {
            spawnPart(k.x - Math.cos(k.ang) * 1.9, k.y + 0.6, k.z - Math.sin(k.ang) * 1.9,
              -Math.cos(k.ang) * 5, 1.5, -Math.sin(k.ang) * 5, 0xffb703, 0.32, 0.26, 4);
          }
        } else {
          rig.flame.visible = false;
        }

        // Golden / Blue Auto-Drift Sparks!
        if (k.drifting && !view.calm && (!lowFx || i < 2)) {
          var spCol = k.driftStage === 2 ? 0xffd600 : (k.driftStage === 1 ? 0x38d9ff : 0xffffff);
          var rx = k.x - Math.cos(k.ang) * 1.3 + Math.sin(k.ang) * (k.driftDir * 0.9);
          var rz = k.z - Math.sin(k.ang) * 1.3 - Math.cos(k.ang) * (k.driftDir * 0.9);
          spawnPart(rx, k.y + 0.3, rz, -Math.cos(k.ang) * 4 + Math.sin(t * 37 + i) * 3.5, 2.8 + k.driftStage * 1.4, -Math.sin(k.ang) * 4 + Math.cos(t * 31 + i) * 3.5, spCol, 0.28 + k.driftStage * 0.1, 0.28, 12);
        }

        rig.shield.visible = k.shieldT > 0;
        if (k.shieldT > 0) rig.shield.rotation.y = t * 2.5;

        if (k.item && E.ITEMS[k.item]) {
          rig.itemBadge.visible = true;
          rig.itemBadge.material.color.setHex(E.ITEMS[k.item].color);
          rig.itemBadge.position.y = 2.25 + Math.sin(t * 6 + i) * 0.16;
          rig.itemBadge.rotation.y = t * 3.5;
        } else {
          rig.itemBadge.visible = false;
        }

        if (shadowPool) {
          var shSc = Math.max(0.55, 1.6 - k.y * 0.14);
          shadowPool.add(k.x, 0, k.z, shSc * 2.2, shSc * 1.6, -k.ang);
        }
      }
      if (shadowPool) shadowPool.commit();

      // Update Particles
      var ptIdx = 0;
      for (i = 0; i < MAX_PARTS; i++) {
        var pt = parts[i];
        if (pt.life <= 0) continue;
        pt.life -= dt;
        if (pt.life <= 0) continue;
        pt.vy -= pt.g * dt;
        pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.z += pt.vz * dt;
        if (pt.y < 0.08) { pt.y = 0.08; pt.vy *= -0.35; }
        var ps = pt.size * Math.max(0.1, pt.life / pt.max);
        setInst(partInst, ptIdx, pt.x, pt.y, pt.z, ps, ps, ps, t * 6 + i, t * 5, 0);
        partInst.setColorAt(ptIdx, C.setHex(pt.color));
        ptIdx++;
      }
      Kit.webgl.shrinkCount(partInst, ptIdx);
      if (ptIdx > 0 && partInst.instanceColor) Kit.webgl.uploadRange(partInst.instanceColor, ptIdx * 3);

      // Single crisp 3D follow camera (1P OR 2P same-camera framing!)
      shaker.update(dt);
      var p1 = w.karts[0], p2 = w.karts[1];
      var focusS = w.duo ? Math.max(p1.s, p2.s) - Math.min(10, Math.abs(p1.dist - p2.dist) * 0.45) : p1.s;
      var focusOff = w.duo ? (p1.off + p2.off) * 0.35 : p1.off * 0.42;
      var focusY = w.duo ? Math.max(p1.y, p2.y) : p1.y;
      var spF = E.sampleAt(w.L, focusS);
      var fx = spF.x + spF.nx * focusOff, fz = spF.z + spF.nz * focusOff;
      var spLook = E.sampleAt(w.L, focusS + 14);
      var desiredYaw = spF.ang;

      if (snapCam) camYaw = desiredYaw;
      else camYaw = E.wrapAngle(camYaw + E.wrapAngle(desiredYaw - camYaw) * E.clamp(dt * 6.5, 0, 1));

      var duoGap = w.duo ? Math.min(20, Math.abs(p1.dist - p2.dist)) : 0;
      var anyBoost = p1.boostT > 0 || (w.duo && p2.boostT > 0);
      var backDist = (w.duo ? 14.2 + duoGap * 0.38 : 11.4) + (anyBoost ? 1.3 : 0);
      var camH = (w.duo ? 8.0 + duoGap * 0.14 : 6.4) + focusY * 0.4;

      var tx = fx - Math.cos(camYaw) * backDist;
      var tz = fz - Math.sin(camYaw) * backDist;
      var lx = spLook.x + spLook.nx * focusOff * 0.5;
      var lz = spLook.z + spLook.nz * focusOff * 0.5;
      var ly = 1.65 + focusY * 0.32;

      if (snapCam) {
        camPos.set(tx, camH, tz);
        camLook.set(lx, ly, lz);
      } else {
        var sm = E.clamp(dt * 9.5, 0, 1);
        camPos.x = E.lerp(camPos.x, tx, sm);
        camPos.y = E.lerp(camPos.y, camH, sm);
        camPos.z = E.lerp(camPos.z, tz, sm);
        camLook.x = E.lerp(camLook.x, lx, sm);
        camLook.y = E.lerp(camLook.y, ly, sm);
        camLook.z = E.lerp(camLook.z, lz, sm);
      }

      var wantFov = (w.duo ? 64 : 60) + (anyBoost ? 10 : 0);
      camFov = snapCam ? wantFov : E.lerp(camFov, wantFov, E.clamp(dt * 7.5, 0, 1));

      var shx = (!view.calm && shaker.power > 0.005) ? shaker.x * 0.36 : 0;
      var shy = (!view.calm && shaker.power > 0.005) ? shaker.y * 0.32 : 0;
      camera.position.set(camPos.x + shx, camPos.y + shy, camPos.z);
      camera.lookAt(camLook.x, camLook.y, camLook.z);
    }

    var pace = Kit.webgl.pacer(renderer, { software: software });

    var view = {
      renderer: renderer,
      scene: scene,
      camera: camera,
      software: software,
      calm: !!opts.reducedMotion,
      burst: burst,
      shake: function (p) { if (!view.calm) shaker.add(p); },
      sync: sync,
      loadTrack: loadTrack,
      mayDraw: pace.mayDraw,
      setLight: function (on) {
        lowFx = software || !!on;
        var ratio = Kit.webgl.pixelRatio({ gfx: gfx, light: !!on, software: software, max: 1.25, softRatio: 0.75 });
        renderer.setPixelRatio(ratio);
        renderer.setSize(viewW, viewH, false);
      },
      camInfo: function () {
        return { fov: Math.round(camFov * 10) / 10, height: Math.round(camPos.y * 10) / 10, singleCam: true };
      },
      render: function () {
        var aspect = viewW / Math.max(1, viewH);
        if (Math.abs(lastAspect - aspect) > 1e-4 || Math.abs(lastFov - camFov) > 0.05) {
          camera.aspect = aspect;
          camera.fov = camFov;
          camera.updateProjectionMatrix();
          lastAspect = aspect;
          lastFov = camFov;
        }
        renderer.render(scene, camera);
        pace.markDrawn();
      },
      resize: function (w, h) {
        viewW = Math.max(1, w);
        viewH = Math.max(1, h);
        renderer.setSize(viewW, viewH, false);
        lastAspect = 0;
      },
      whenDrawn: pace.whenDrawn,
      dispose: function () {
        pace.dispose();
        clearTrack();
        if (shadowPool) shadowPool.dispose();
        renderer.dispose();
      }
    };

    return view;
  }

  window.DeskKartsArt = { createView: createView };
})();

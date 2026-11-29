/*
 * Road Hopper (عبور الطريق) — voxel models, drawn entirely in code.
 * Every model is a list of boxes merged into ONE vertex-coloured BufferGeometry,
 * so each object on screen is a single draw call.
 *
 * Box entry: [cx, y0, cz, w, h, d, color]  (x/z are centres, y0 is the bottom).
 * Characters / vehicles are authored in tenths of a tile (scale 0.1),
 * lanes in whole tiles (scale 1). Characters face -Z (forward), vehicles face +X.
 */
(function () {
  'use strict';
  var C = new THREE.Color();

  function build(list, scale) {
    scale = scale || 0.1;
    var n = list.length * 36;
    var pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
    var o = 0, r = 0, g = 0, b = 0;
    function v(x, y, z, nx, ny, nz) {
      pos[o] = x; pos[o + 1] = y; pos[o + 2] = z;
      nor[o] = nx; nor[o + 1] = ny; nor[o + 2] = nz;
      col[o] = r; col[o + 1] = g; col[o + 2] = b;
      o += 3;
    }
    function quad(a, bb, c, d, nx, ny, nz) {
      v(a[0], a[1], a[2], nx, ny, nz); v(bb[0], bb[1], bb[2], nx, ny, nz); v(c[0], c[1], c[2], nx, ny, nz);
      v(a[0], a[1], a[2], nx, ny, nz); v(c[0], c[1], c[2], nx, ny, nz); v(d[0], d[1], d[2], nx, ny, nz);
    }
    for (var i = 0; i < list.length; i++) {
      var e = list[i], s = scale;
      var x0 = (e[0] - e[3] / 2) * s, x1 = (e[0] + e[3] / 2) * s;
      var y0 = e[1] * s, y1 = (e[1] + e[4]) * s;
      var z0 = (e[2] - e[5] / 2) * s, z1 = (e[2] + e[5] / 2) * s;
      C.set(e[6]); r = C.r; g = C.g; b = C.b;
      quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], 1, 0, 0);
      quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], -1, 0, 0);
      quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], 0, 1, 0);
      quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], 0, -1, 0);
      quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], 0, 0, 1);
      quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], 0, 0, -1);
    }
    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.computeBoundingSphere();
    return geo;
  }

  function shade(hex, f) {
    var rr = (hex >> 16) & 255, gg = (hex >> 8) & 255, bb = hex & 255;
    rr = Math.min(255, Math.round(rr * f)); gg = Math.min(255, Math.round(gg * f)); bb = Math.min(255, Math.round(bb * f));
    return (rr << 16) | (gg << 8) | bb;
  }
  // Blend a colour toward white (f = 0..1), e.g. foam on water.
  function pale(hex, f) {
    var rr = (hex >> 16) & 255, gg = (hex >> 8) & 255, bb = hex & 255;
    return (Math.round(rr + (255 - rr) * f) << 16) | (Math.round(gg + (255 - gg) * f) << 8) | Math.round(bb + (255 - bb) * f);
  }

  var K = 0x23232d, W = 0xffffff, O = 0xff8a1f, PINK = 0xff9cc2, RED = 0xff4545;
  function b(L, x, y, z, w, h, d, c) { L.push([x, y, z, w, h, d, c]); }
  function sx(L, x, y, z, w, h, d, c) { L.push([-x, y, z, w, h, d, c], [x, y, z, w, h, d, c]); }
  function sz(L, x, y, z, w, h, d, c) { L.push([x, y, -z, w, h, d, c], [x, y, z, w, h, d, c]); }
  // Eye with a white sparkle. z = front surface of the head.
  function eye(L, x, y, z, s) {
    s = s || 1;
    b(L, x, y, z - 0.1, 1 * s, 1.1 * s, 0.3, K);
    b(L, x + 0.22 * s, y + 0.55 * s, z - 0.2, 0.38 * s, 0.38 * s, 0.2, W);
  }
  function eyes(L, dx, y, z, s) { eye(L, -dx, y, z, s); eye(L, dx, y, z, s); }

  /* ------------------------------------------------------------ characters */
  var CH = {};
  CH.chick = function (gold) {
    var Y = gold ? 0xffc928 : 0xffe14d, Y2 = gold ? 0xf0a800 : 0xf6c21c, L = [];
    b(L, 0, 1, 0, 6, 5.4, 6, Y);
    b(L, 0, 6.4, -0.6, 1.1, 1.4, 2.4, gold ? 0xff5a8a : RED);
    b(L, 0, 3.3, -3.55, 1.8, 1.1, 1.3, O);
    b(L, 0, 2.5, -3.2, 0.9, 0.9, 0.6, RED);
    eyes(L, 1.6, 4.1, -3);
    sx(L, 3.2, 2, 0.3, 0.5, 2.4, 3.2, Y2);
    sx(L, 1.3, 0, 0, 0.7, 1, 0.7, O);
    sx(L, 1.3, 0, -0.6, 1.2, 0.3, 1.4, O);
    b(L, 0, 4.2, 3.2, 2.2, 1.6, 0.8, Y2);
    sx(L, 2.3, 2.9, -3.02, 0.9, 0.5, 0.1, 0xffa0a0);
    if (gold) { // little crown
      var G = 0xfff176;
      b(L, 0, 6.4, 0.6, 3.4, 0.8, 3.0, G);
      sx(L, 1.3, 7.2, -0.6, 0.7, 0.9, 0.7, G);
      sx(L, 1.3, 7.2, 1.8, 0.7, 0.9, 0.7, G);
      b(L, 0, 7.2, 2.0, 0.7, 0.7, 0.3, 0x3fd0ff);
    }
    return L;
  };
  CH.frog = function () {
    var G = 0x5bd12e, G2 = 0x3a9e1c, L = [];
    b(L, 0, 0.6, 0.3, 7, 3.4, 6.2, G);
    b(L, 0, 0.8, -2.85, 5, 2.2, 0.2, 0xc8f07a);
    sx(L, 2, 3.6, -1.6, 2.4, 2, 2.4, G);
    sx(L, 2, 4.0, -2.85, 1.8, 1.4, 0.2, W);
    sx(L, 2, 4.2, -2.95, 0.9, 0.9, 0.2, K);
    b(L, 0, 2.4, -2.85, 3.6, 0.4, 0.2, 0x2b6b12);
    sx(L, 2.9, 2.6, -2.85, 0.8, 0.5, 0.2, PINK);
    sx(L, 3.8, 0, 1.6, 1.6, 1.6, 3.2, G2);
    sx(L, 2.4, 0, -2.4, 1.6, 0.7, 1.6, G2);
    b(L, 0, 4.0, 0.8, 2, 0.3, 2, G2);
    return L;
  };
  CH.cat = function () {
    var OR = 0xffa24c, ST = 0xe0721a, CR = 0xfff4e6, L = [];
    b(L, 0, 1, 1.0, 5.4, 3.8, 5, OR);
    b(L, 0, 3.6, -1.4, 5.8, 4, 3.8, OR);
    sx(L, 1.9, 7.6, -1.4, 1.5, 1.5, 1.3, OR);
    sx(L, 1.9, 7.7, -2.1, 0.7, 0.9, 0.2, PINK);
    eyes(L, 1.35, 5.3, -3.3);
    b(L, 0, 3.9, -3.35, 2.8, 1.3, 0.3, CR);
    b(L, 0, 4.8, -3.5, 0.9, 0.6, 0.3, PINK);
    sx(L, 1.1, 7.6, -1.4, 0.6, 0.12, 3.8, ST); b(L, 0, 7.6, -1.4, 0.6, 0.12, 3.8, ST);
    b(L, 0, 4.8, 1.2, 5.5, 0.12, 0.8, ST); b(L, 0, 4.8, 2.6, 5.5, 0.12, 0.8, ST);
    sx(L, 1.6, 0, -0.6, 1.2, 1, 1.2, CR);
    sx(L, 1.6, 0, 2.6, 1.2, 1, 1.2, OR);
    b(L, 0, 3.2, 3.9, 1, 4.4, 1, OR); b(L, 0, 7.6, 3.9, 1, 1, 1, CR);
    return L;
  };
  CH.penguin = function () {
    var B = 0x2b3150, L = [];
    b(L, 0, 0.6, 0, 5.6, 6.6, 5.2, B);
    b(L, 0, 0.8, -2.65, 4, 4.4, 0.2, W);
    b(L, 0, 4.6, -2.65, 4.2, 2, 0.2, W);
    sx(L, 1, 5.0, -2.75, 0.8, 1.0, 0.2, K);
    b(L, -0.85, 5.55, -2.85, 0.3, 0.3, 0.1, W); b(L, 1.15, 5.55, -2.85, 0.3, 0.3, 0.1, W);
    b(L, 0, 4.2, -3.3, 1.5, 0.8, 1.4, O);
    sx(L, 1.3, 0, -1, 1.6, 0.6, 2.2, O);
    sx(L, 3.1, 1.8, 0, 0.6, 3.4, 2.4, B);
    sx(L, 2.2, 3.9, -2.7, 0.8, 0.5, 0.1, PINK);
    b(L, 0, 7.2, 0, 4.2, 0.8, 3.8, 0xff4a6b); b(L, 0, 8.0, 0.3, 1.2, 1.2, 1.2, W); // beanie
    return L;
  };
  CH.robot = function () {
    var G = 0xb8c4d6, D = 0x5b6a82, CY = 0x3ef0ff, L = [];
    sx(L, 1.3, 0, 0, 1.2, 1.4, 1.4, D);
    b(L, 0, 1.4, 0, 5.4, 3.2, 4.4, G);
    b(L, 0, 2.0, -2.25, 2.8, 1.6, 0.2, D);
    b(L, -0.6, 2.4, -2.4, 0.7, 0.7, 0.2, RED); b(L, 0.6, 2.4, -2.4, 0.7, 0.7, 0.2, 0xffd23f);
    b(L, 0, 4.6, 0, 4.6, 3.2, 4.2, G);
    b(L, 0, 5.3, -2.15, 3.8, 1.5, 0.2, D);
    sx(L, 0.95, 5.55, -2.3, 1.0, 0.9, 0.2, CY);
    b(L, 0, 4.9, -2.2, 1.6, 0.3, 0.2, CY);
    b(L, 0, 7.8, 0, 0.4, 1.3, 0.4, D); b(L, 0, 9.0, 0, 1.1, 1.1, 1.1, RED);
    sx(L, 3.1, 1.8, 0, 0.8, 2.8, 1.2, D);
    sx(L, 2.45, 5.4, 0, 0.4, 1.2, 1.2, D);
    return L;
  };
  CH.dino = function () {
    var G = 0x4fcf6a, G2 = 0x36a852, S = 0xffb13b, L = [];
    b(L, 0, 1, 0.8, 5, 4, 5, G);
    b(L, 0, 3.4, -1.8, 4.6, 3.8, 4.2, G);
    b(L, 0, 3.8, -3.95, 3.6, 0.4, 0.2, W);
    eyes(L, 1.2, 5.4, -3.9);
    b(L, -0.6, 6.0, -3.95, 0.4, 0.3, 0.1, K);
    b(L, 0, 1.4, -1.75, 3, 2.4, 0.2, 0xd9f7a0);
    b(L, 0, 7.2, -1.4, 1, 1, 1.2, S); b(L, 0, 5, 0.8, 1, 1.2, 1.2, S); b(L, 0, 5, 2.6, 1, 1, 1.2, S);
    b(L, 0, 1.8, 4.1, 2.6, 2.2, 2.4, G); b(L, 0, 1.8, 5.7, 1.5, 1.5, 1.4, G); b(L, 0, 3.6, 4.2, 0.9, 0.9, 1, S);
    sx(L, 1.6, 0, 1.2, 1.5, 1.2, 1.8, G2);
    sx(L, 2.7, 2.6, -0.6, 0.6, 0.8, 1.2, G2);
    return L;
  };
  CH.sheep = function () {
    var F = 0x3a3a44, WO = 0xf8f8f8, L = [];
    sx(L, 1.5, 0, -1.2, 1, 1.5, 1, F);
    sx(L, 1.5, 0, 1.8, 1, 1.5, 1, F);
    b(L, 0, 1.4, 0.5, 6.2, 4, 5.8, WO);
    b(L, 0, 5.4, 0.5, 4.2, 0.9, 4.2, WO);
    sx(L, 3.2, 2.2, 0.5, 0.5, 2.4, 3.8, 0xeeeeee);
    b(L, 0, 2.8, -2.6, 3.2, 3.2, 2.6, F);
    sx(L, 0.8, 4.2, -3.95, 0.9, 0.9, 0.2, W);
    b(L, -0.7, 4.3, -4.05, 0.45, 0.5, 0.1, K); b(L, 0.9, 4.3, -4.05, 0.45, 0.5, 0.1, K);
    b(L, 0, 3.2, -3.95, 1.2, 0.5, 0.2, PINK);
    sx(L, 2.1, 4.4, -2.4, 1.3, 0.6, 0.9, F);
    b(L, 0, 6.0, -2.6, 3.4, 1.1, 2.8, WO);
    return L;
  };
  CH.bunny = function () {
    var L = [];
    b(L, 0, 0.8, 0.6, 5, 4, 5, W);
    b(L, 0, 4.4, -1, 4.6, 3.4, 3.6, W);
    sx(L, 1.1, 7.8, -0.6, 1.2, 3.8, 1, W);
    sx(L, 1.1, 8.2, -1.15, 0.6, 2.8, 0.2, PINK);
    eyes(L, 1.15, 5.8, -2.8);
    b(L, 0, 5.1, -2.95, 0.8, 0.6, 0.3, 0xff6f9f);
    b(L, 0, 4.4, -2.95, 1.0, 0.6, 0.2, 0xdddddd);
    sx(L, 1.9, 4.9, -2.85, 0.9, 0.5, 0.1, PINK);
    b(L, 0, 2, 3.3, 1.8, 1.8, 1.2, 0xf0f0f0);
    sx(L, 1.5, 0, -1.4, 1.4, 0.8, 2.2, 0xf4f4f4);
    return L;
  };
  CH.fox = function () {
    var OR = 0xff7b24, L = [];
    b(L, 0, 1, 0.8, 4.6, 3.6, 5.4, OR);
    b(L, 0, 3.4, -1.5, 5, 3.4, 3.6, OR);
    b(L, 0, 3.5, -3.95, 2.4, 1.6, 1.6, W);
    b(L, 0, 4.6, -4.8, 0.9, 0.6, 0.3, K);
    eyes(L, 1.3, 5.3, -3.3);
    sx(L, 1.7, 6.8, -1.4, 1.4, 1.6, 1, OR);
    sx(L, 1.7, 8.4, -1.4, 1.4, 0.6, 1, K);
    b(L, 0, 1.3, -1.95, 2.6, 2, 0.2, W);
    b(L, 0, 2.4, 4.6, 2.2, 2.2, 3, OR); b(L, 0, 2.4, 6.5, 2.2, 2.2, 1, W);
    sx(L, 1.4, 0, -1, 1, 1, 1, K);
    sx(L, 1.4, 0, 2.6, 1, 1, 1, K);
    return L;
  };
  CH.alien = function () {
    var S = 0x8cff66, SU = 0x7b4dff, Y = 0xfff04a, L = [];
    sx(L, 1.2, 0, 0, 1.2, 1.2, 1.4, SU);
    b(L, 0, 1.2, 0, 4.2, 3.2, 3.8, SU);
    b(L, 0, 2.2, -1.95, 1.4, 1.2, 0.2, Y);
    sx(L, 2.5, 2.2, 0, 0.8, 2.2, 1.0, S);
    b(L, 0, 4.4, 0, 6, 4.2, 5, S);
    sx(L, 1.4, 5.4, -2.55, 1.9, 1.6, 0.2, K);
    b(L, -1.05, 6.2, -2.7, 0.5, 0.5, 0.1, W); b(L, 1.75, 6.2, -2.7, 0.5, 0.5, 0.1, W);
    b(L, 0, 4.9, -2.55, 1.4, 0.35, 0.2, 0x2f7a1f);
    sx(L, 1.5, 8.6, 0, 0.4, 1.6, 0.4, S);
    sx(L, 1.5, 10.1, 0, 1, 1, 1, Y);
    return L;
  };
  CH.panda = function () {
    var L = [];
    b(L, 0, 1, 0.6, 5.6, 3.6, 5, W);
    b(L, 0, 3.1, 0.6, 5.7, 1.1, 5.1, K);
    b(L, 0, 4.2, -0.6, 5.2, 4, 4.4, W);
    sx(L, 2.1, 8.2, -0.6, 1.5, 1.3, 1.1, K);
    sx(L, 1.3, 5.5, -2.85, 1.7, 1.5, 0.2, K);
    b(L, -1.15, 6.0, -2.95, 0.55, 0.55, 0.2, W); b(L, 1.45, 6.0, -2.95, 0.55, 0.55, 0.2, W);
    b(L, 0, 4.9, -2.95, 0.9, 0.6, 0.3, K);
    sx(L, 2.1, 4.6, -2.85, 0.8, 0.45, 0.1, PINK);
    sx(L, 3.0, 1.6, -0.4, 0.8, 2.4, 1.6, K);
    sx(L, 1.5, 0, 0.4, 1.6, 1.2, 2, K);
    return L;
  };
  CH.camel = function () {
    var T = 0xe7b86b, D = 0xb88a3c, L = [];
    sx(L, 1.4, 0, -0.8, 0.9, 2.6, 0.9, D);
    sx(L, 1.4, 0, 2.4, 0.9, 2.6, 0.9, D);
    b(L, 0, 2.4, 0.8, 4.2, 2.6, 5, T);
    b(L, 0, 5.0, 1.0, 3.0, 1.8, 2.8, T); b(L, 0, 6.8, 1.0, 1.6, 0.6, 1.4, T);
    b(L, 0, 3.8, -2.2, 1.8, 3.6, 1.6, T);
    b(L, 0, 6.8, -2.9, 2.4, 1.9, 3.0, T);
    sx(L, 0.7, 7.9, -4.45, 0.7, 0.8, 0.2, K);
    b(L, -0.55, 8.3, -4.55, 0.25, 0.25, 0.1, W); b(L, 0.85, 8.3, -4.55, 0.25, 0.25, 0.1, W);
    b(L, 0, 7.0, -4.45, 1.4, 0.4, 0.2, D);
    sx(L, 1.1, 8.6, -2.2, 0.5, 0.6, 0.5, D);
    b(L, 0, 3.6, 3.5, 0.5, 1.6, 0.5, D);
    b(L, 0, 4.8, 0.2, 4.3, 0.3, 1.2, 0xff4a6b); b(L, 0, 4.8, 1.6, 4.3, 0.3, 0.6, 0x3fc1ff);
    return L;
  };
  CH.bee = function () {
    var Y = 0xffd21f, L = [];
    b(L, 0, 1.2, 0.4, 5, 4.4, 5.6, Y);
    b(L, 0, 1.1, 1.1, 5.1, 4.6, 1, K); b(L, 0, 1.1, 2.8, 5.1, 4.6, 0.9, K);
    b(L, 0, 2.6, 3.6, 0.8, 0.8, 1, K);
    eyes(L, 1.2, 3.6, -2.4);
    b(L, 0, 2.6, -2.5, 1.4, 0.35, 0.2, 0x9a5b00);
    sx(L, 1.9, 2.8, -2.5, 0.8, 0.5, 0.1, 0xff9f7a);
    sx(L, 1, 5.6, -1.4, 0.4, 1.6, 0.4, K);
    sx(L, 1, 7.1, -1.4, 0.8, 0.8, 0.8, K);
    sx(L, 1.8, 5.6, 1.4, 2.2, 2.6, 0.3, 0xdff6ff);
    sx(L, 1.3, 0.2, -0.4, 0.6, 1.0, 0.6, K);
    return L;
  };
  CH.owl = function () {
    var B = 0x9b6a3c, B2 = 0x7a4f28, LI = 0xf0d4a8, L = [];
    b(L, 0, 0.6, 0, 5.6, 6, 5, B);
    b(L, 0, 0.8, -2.55, 3.8, 2.8, 0.2, LI);
    b(L, 0, 3.6, -2.55, 5.2, 2.4, 0.2, LI);
    sx(L, 1.3, 3.8, -2.7, 2, 2, 0.2, W);
    b(L, -1.2, 4.2, -2.85, 1, 1, 0.2, K); b(L, 1.4, 4.2, -2.85, 1, 1, 0.2, K);
    b(L, -0.9, 4.8, -2.95, 0.35, 0.35, 0.1, W); b(L, 1.7, 4.8, -2.95, 0.35, 0.35, 0.1, W);
    b(L, 0, 3.0, -2.9, 0.9, 1.1, 0.6, O);
    sx(L, 2.2, 6.6, -0.6, 1, 1.4, 1, B2);
    sx(L, 3.0, 1.4, 0.4, 0.6, 3.8, 3.4, B2);
    sx(L, 1.2, 0, -1.2, 1.3, 0.6, 1.3, O);
    b(L, 0, 6.6, 0, 3, 0.2, 3, B2);
    return L;
  };
  CH.duck = function () {
    var Y = 0xffdc2e, L = [];
    b(L, 0, 0.4, 0.6, 5.8, 3.4, 6.2, Y);
    b(L, 0, 3.6, -1.3, 4.2, 3.6, 3.6, Y);
    b(L, 0, 4.0, -3.9, 2.8, 1.0, 1.8, O);
    eyes(L, 1.25, 5.4, -3.1);
    sx(L, 2, 4.4, -3.12, 0.8, 0.5, 0.1, 0xffa07a);
    b(L, 0, 3.2, 3.8, 2.2, 1.6, 1.2, Y);
    sx(L, 3.0, 1.2, 0.8, 0.5, 2, 3.4, 0xf2c200);
    b(L, 0, 0, 0.6, 5, 0.4, 5.6, O);
    return L;
  };

  // id, Arabic name, how it is unlocked, accent color (for cards), hop sound
  var WT = { q: 'square', t: 'triangle', w: 'sawtooth', s: 'sine' };
  var CHARS = [
    ['chick', 'الكتكوت', '#ffd84a', 520, 'q', function () { return CH.chick(false); }, 'start'],
    ['frog', 'الضفدع', '#5bd12e', 300, 't', CH.frog],
    ['cat', 'القطة', '#ffa24c', 620, 't', CH.cat],
    ['penguin', 'البطريق', '#5a6bd6', 440, 'q', CH.penguin],
    ['robot', 'الروبوت', '#9fb2cc', 880, 'q', CH.robot],
    ['dino', 'الديناصور', '#4fcf6a', 240, 'w', CH.dino],
    ['sheep', 'الخروف', '#e9e9f2', 380, 't', CH.sheep],
    ['bunny', 'الأرنب', '#ffb3d1', 700, 's', CH.bunny],
    ['fox', 'الثعلب', '#ff7b24', 560, 't', CH.fox],
    ['alien', 'الفضائي', '#8cff66', 990, 's', CH.alien],
    ['panda', 'الباندا', '#f2f2f2', 340, 'q', CH.panda],
    ['camel', 'الجمل', '#e7b86b', 260, 't', CH.camel],
    ['bee', 'النحلة', '#ffd21f', 760, 'w', CH.bee],
    ['owl', 'البومة', '#b07a45', 470, 's', CH.owl],
    ['gold', 'الكتكوت الذهبي', '#ffc928', 660, 'q', function () { return CH.chick(true); }, 'score', 100],
    ['duck', 'بطة المطاط', '#ffdc2e', 480, 's', CH.duck, 'splash', 10]
  ].map(function (r) {
    var o = { id: r[0], name: r[1], src: r[6] || 'machine', color: r[2], snd: [r[3], WT[r[4]]], build: r[5] };
    if (r[7] != null) o.need = r[7];
    return o;
  });

  /* ---------------------------------------------------------------- themes */
  // Every 50 rows the world changes.
  var THEMES = [
    ['المروج الخضراء', 0x9fe3ff, 0x9ae65f, 0x84d04d, 0x5a5e70, 0x44c6ff, 0xa8998a, 0x8b5a2b, 0x3fbf4f, 0x57d65e, 0xa4adb8, 0xa0612f, 0xe0aa6e],
    ['غابة الخريف', 0xffd9a3, 0xe6c85c, 0xdcbd52, 0x5c5566, 0x3aa6e0, 0xa08a78, 0x7a4a22, 0xff8c2e, 0xe84a3c, 0xff8f1f, 0x8c5226, 0xd99a5c],
    ['بلاد الثلج', 0xcfe8ff, 0xf4f8ff, 0xe6eefb, 0x60667c, 0x6fcfff, 0xa7a9b6, 0x6d4a2c, 0x2f8f5a, 0x3aa36a, W, 0xdff4ff, 0xb9e4ff],
    ['الصحراء الذهبية', 0xffe7a8, 0xf5d57f, 0xecca70, 0x6b5f58, 0x2fd3c7, 0xc2a57e, 0x3fae55, 0x3fae55, 0x46c25e, 0xd9894a, 0x9c6a3a, 0xe8b77a],
    ['أرض الحلوى', 0xffd6f0, 0xffc4e1, 0xffb6d9, 0x6e4a3a, 0x7ee8fa, 0xc99bb5, W, 0xff5fa8, 0x9b6bff, 0x5fd3ff, 0x6b3a1f, 0x8a5230]
  ].map(function (r) {
    return { name: r[0], sky: r[1], g1: r[2], g2: r[3], road: r[4], water: r[5], gravel: r[6], trunk: r[7], leaf1: r[8], leaf2: r[9], rock: r[10], log: r[11], logEnd: r[12] };
  });

  var HALF = 18;
  // Seamless sunlit full-width ground (dense bordering trees naturally frame playable lanes).
  function sideBoxes(L, y0, h, color, z, d) {
    b(L, 0, y0, z || 0, HALF * 2, h, d || 1, color);
  }
  function laneGeo(th, type, variant) {
    var t = THEMES[th], L = [];
    if (type === 'grass') {
      sideBoxes(L, -0.6, 0.6, variant ? t.g2 : t.g1);
    } else if (type === 'road') {
      sideBoxes(L, -0.6, 0.58, t.road);
      if (variant) for (var x = -17; x <= 17; x += 2) b(L, x, -0.02, 0.5, 0.9, 0.03, 0.1, W);
    } else if (type === 'river') {
      // Water top is y = -0.28; detail sits 0.01 above it. A few still ripples (two
      // patterns, bit 2 alternates them by row) and, when the next row is land (bit 1),
      // foam along that far bank. The near bank hides the edge of the water anyway.
      sideBoxes(L, -0.9, 0.62, t.water);
      var rip = pale(t.water, 0.3), foam = pale(t.water, 0.7), i;
      var rips = variant & 2 ? [[-2.4, -0.12, 0.8], [1.3, 0.12, 0.6], [3.5, -0.2, 0.5], [-7.8, 0.05, 0.9], [7.4, -0.1, 0.7]]
        : [[-3.3, 0.1, 0.6], [0.4, -0.16, 0.9], [2.9, 0.08, 0.5], [-6.6, -0.08, 0.7], [9.1, 0.1, 0.8]];
      for (i = 0; i < rips.length; i++) b(L, rips[i][0], -0.29, rips[i][1], rips[i][2], 0.02, 0.05, rip);
      if (variant & 1) {
        sideBoxes(L, -0.29, 0.02, foam, -0.46, 0.08);
        var laps = [[-3.1, 1.2, 0.17], [-0.6, 0.8, 0.13], [1.8, 1.4, 0.18], [3.9, 0.6, 0.12]];
        for (i = 0; i < laps.length; i++) b(L, laps[i][0], -0.29, -0.5 + laps[i][2] / 2, laps[i][1], 0.02, laps[i][2], foam);
      }
    } else if (type === 'rail') {
      sideBoxes(L, -0.6, 0.58, t.gravel);
      for (var sx0 = -17.5; sx0 <= 17.5; sx0 += 0.7) b(L, sx0, -0.02, 0, 0.28, 0.06, 0.86, 0x7a5236);
      sz(L, 0, 0.04, 0.26, 36, 0.09, 0.09, 0xd4d8e0);
    }
    return build(L, 1);
  }

  /* --------------------------------------------------------------- scenery */
  function treeBoxes(th, kind) {
    var t = THEMES[th], L = [];
    if (kind === 'rock') {
      if (th === 1) { // pumpkin
        b(L, 0, 0, 0, 7, 5, 7, 0xff8f1f); sx(L, 2.2, 0.1, 0, 0.3, 4.8, 7.1, 0xe36f00);
        b(L, 0, 5, 0, 1.2, 1.6, 1.2, 0x3b8a2e); b(L, 1, 5.4, 0, 1.6, 0.5, 0.8, 0x4fb33a);
      } else if (th === 2) { // snowman
        b(L, 0, 0, 0, 6.4, 4.4, 6.4, W); b(L, 0, 4.4, 0, 4.6, 3.6, 4.6, W);
        sx(L, 0.9, 6.2, -2.35, 0.7, 0.7, 0.2, K);
        b(L, 0, 5.4, -3.0, 0.8, 0.8, 1.6, 0xff7a1a);
        b(L, 0, 8.0, 0, 3.4, 0.4, 3.4, K); b(L, 0, 8.4, 0, 2.4, 1.8, 2.4, K);
        b(L, 0, 4.2, 0, 4.8, 0.7, 4.8, 0xff4a6b);
      } else if (th === 4) { // gumdrop
        b(L, 0, 0, 0, 7, 3.6, 7, 0x5fd3ff); b(L, 0, 3.6, 0, 5, 1.6, 5, 0x5fd3ff); b(L, 0, 5.2, 0, 2.6, 0.8, 2.6, 0x9ce6ff);
      } else {
        var rc = t.rock;
        b(L, 0, 0, 0, 7.4, 3.6, 7, rc); b(L, -0.6, 3.6, 0.4, 4.8, 2, 4.6, shade(rc, 1));
        b(L, 1.6, 0, -1.8, 3, 1.6, 3, shade(rc, 0.85));
      }
      return L;
    }
    var tall = kind === 'tree2';
    if (th === 2) { // snowy pine
      b(L, 0, 0, 0, 2.2, 2.4, 2.2, t.trunk);
      b(L, 0, 2.2, 0, 7.4, 2.8, 7.4, t.leaf1); b(L, 0, 5.0, 0, 7.5, 0.5, 7.5, W);
      b(L, 0, 5.2, 0, 5.4, 2.8, 5.4, t.leaf2); b(L, 0, 8.0, 0, 5.5, 0.5, 5.5, W);
      if (tall) { b(L, 0, 8.2, 0, 3.4, 3, 3.4, t.leaf1); b(L, 0, 11.2, 0, 3.5, 0.6, 3.5, W); }
    } else if (th === 3) { // cactus
      if (tall) {
        b(L, 0, 0, 0, 3, 11, 3, t.leaf1);
        b(L, -2.6, 4, 0, 2.4, 1.4, 1.8, t.leaf1); b(L, -3.4, 4, 0, 1.6, 4.6, 1.8, t.leaf2);
        b(L, 2.6, 6, 0, 2.4, 1.4, 1.8, t.leaf1); b(L, 3.4, 6, 0, 1.6, 3.6, 1.8, t.leaf2);
        b(L, 0, 11, 0, 1.4, 1, 1.4, 0xff5fa8);
      } else {
        b(L, 0, 0, 0, 6, 4.6, 6, t.leaf2); b(L, 0, 4.6, 0, 4, 0.8, 4, t.leaf1);
        b(L, 0, 5.4, 0, 1.6, 1.2, 1.6, 0xffd23f);
      }
    } else if (th === 4) { // lollipop / cupcake
      if (tall) {
        b(L, 0, 0, 0, 1.1, 6.5, 1.1, W);
        b(L, 0, 6.2, 0, 6.6, 5.6, 2.4, t.leaf1); b(L, 0, 8.4, 0, 6.8, 1.0, 2.5, W);
        b(L, -2.0, 6.2, 0, 1.0, 5.6, 2.5, W);
      } else {
        b(L, 0, 0, 0, 6, 3.2, 6, 0xff8fc7); sx(L, 1.5, 0.1, -3.05, 0.5, 3, 0.2, W);
        b(L, 0, 3.2, 0, 7, 2.2, 7, 0xfff4e0); b(L, 0, 5.4, 0, 4.4, 1.2, 4.4, 0xfff4e0);
        b(L, 0, 6.6, 0, 1.8, 1.8, 1.8, RED);
      }
    } else {
      var lc = tall ? t.leaf2 : t.leaf1, lt = shade(lc, 1.18), ld = shade(lc, 0.82);
      b(L, 0, 0, 0, 2.4, 3.6, 2.4, t.trunk);
      if (tall) {
        b(L, 0, 3.4, 0, 6.4, 7.4, 6.4, lc); b(L, 0, 10.8, 0, 4.6, 1.2, 4.6, lt);
        b(L, -1.6, 6.4, -3.25, 1.4, 1.4, 0.2, ld); b(L, 1.4, 4.4, -3.25, 1.4, 1.4, 0.2, ld);
      } else {
        b(L, 0, 3.4, 0, 6.4, 4.4, 6.4, lc); b(L, 0, 7.8, 0, 4.6, 1.0, 4.6, lt);
        b(L, 1.6, 5.0, -3.25, 1.4, 1.4, 0.2, ld);
      }
      if (th === 1 && !tall) b(L, -1.2, 8.8, 0.5, 2.0, 0.7, 2.0, 0xffb13b);
    }
    return L;
  }

  function logBoxes(th, len) {
    var t = THEMES[th], L = [], lw = len * 10 - 1.2;
    if (th === 2) { // ice floe
      b(L, 0, -3.4, 0, lw, 3.8, 8.4, t.log); b(L, 0, 0.4, 0, lw - 1.2, 0.3, 7.2, W);
      b(L, -lw / 4, 0.4, 2.2, 2, 0.35, 1.6, 0xb9e4ff);
    } else if (th === 4) { // chocolate bar
      b(L, 0, -3.4, 0, lw, 3.9, 8.2, t.log);
      for (var i = 0; i < len; i++) {
        var cx = -lw / 2 + 5 + i * 10;
        b(L, cx - 2.1, 0.5, -2, 3.6, 0.5, 3.4, t.logEnd); b(L, cx + 2.1, 0.5, -2, 3.6, 0.5, 3.4, t.logEnd);
        b(L, cx - 2.1, 0.5, 2, 3.6, 0.5, 3.4, t.logEnd); b(L, cx + 2.1, 0.5, 2, 3.6, 0.5, 3.4, t.logEnd);
      }
    } else {
      b(L, 0, -3.4, 0, lw, 3.9, 8, t.log);
      sx(L, lw / 2 + 0.1, -3.0, 0, 0.3, 3.2, 7.2, t.logEnd);
      b(L, 0, -2.8, 0.25, lw + 2, 0.3, 8.6, pale(t.water, 0.8));
      for (var j = 0; j < len; j++) {
        var bx = -lw / 2 + 3 + j * 10;
        b(L, bx, 0.5, -1.5, 3, 0.25, 1.2, shade(t.log, 0.8));
        b(L, bx + 3.5, 0.5, 2, 2.4, 0.25, 1.2, shade(t.log, 0.8));
      }
    }
    return L;
  }
  // Pads float on the water (water top is y = -0.28). Top surface: -0.21 (ice: -0.08).
  function padBoxes(th, flower) {
    var L = [];
    if (th === 2) { b(L, 0, -3.6, 0, 8, 2.5, 8, 0xe6f7ff); b(L, 0, -1.1, 0, 6.4, 0.3, 6.4, W); return L; }
    var G = th === 4 ? 0x7be08a : 0x3fae3f, G2 = shade(G, 0.8);
    b(L, 0, -3.0, 0, 8, 0.9, 6, G); b(L, 0, -3.0, 0, 6, 0.9, 8, G);
    b(L, 1.2, -2.12, -2.6, 1.6, 0.1, 3, G2);
    if (flower) {
      b(L, -1.6, -2.1, 1.4, 2.2, 1, 2.2, 0xff8fc7); b(L, -1.6, -1.1, 1.4, 1, 0.6, 1, 0xffe14d);
    }
    return L;
  }

  /* --------------------------------------------------------------- vehicles */
  var GLASS = 0xbfe9ff, HL = 0xfff3a0;
  function wheels(L, xs, halfW) {
    for (var i = 0; i < xs.length; i++) {
      sz(L, xs[i], 0, halfW, 2.6, 2.6, 1.3, K);
      sz(L, xs[i], 0.8, halfW + 0.7, 1, 1, 0.2, 0xcccccc);
    }
  }
  function vehicleBoxes(type, color) {
    var L = [], c2 = shade(color, 0.8);
    if (type === 'car') {
      b(L, 0, 1.2, 0, 13, 3, 8, color);
      b(L, -1, 4.2, 0, 7, 2.5, 7.2, GLASS);
      b(L, -1.4, 4.2, 0, 1, 2.5, 7.3, color);
      b(L, -1, 6.7, 0, 7.2, 0.6, 7.4, c2);
      sz(L, 6.6, 2.4, 2.6, 0.3, 1, 1.6, HL);
      sz(L, -6.6, 2.4, 2.6, 0.3, 1, 1.6, RED);
      b(L, 0, 1.2, 0, 13.4, 0.8, 8.2, c2);
      wheels(L, [-4, 4], 3.6);
    } else if (type === 'taxi') {
      b(L, 0, 1.2, 0, 13, 3, 8, 0xffc629);
      b(L, -1, 4.2, 0, 7, 2.5, 7.2, GLASS);
      b(L, -1, 6.7, 0, 7.2, 0.6, 7.4, 0xf0b400);
      b(L, -1, 7.3, 0, 2.6, 1.2, 3.4, W);
      sz(L, 0, 2.6, 4.05, 12, 0.8, 0.2, K);
      sz(L, 6.6, 2.4, 2.6, 0.3, 1, 1.6, HL);
      sz(L, -6.6, 2.4, 2.6, 0.3, 1, 1.6, RED);
      wheels(L, [-4, 4], 3.6);
    } else if (type === 'van') { // ice-cream van
      b(L, 0, 1.2, 0, 17, 6.6, 8.2, W);
      b(L, 0, 1.2, 0, 17.2, 1.4, 8.4, 0xff8fc7);
      b(L, 6.5, 4.4, 0, 4.2, 2.4, 8.4, GLASS);
      sz(L, -1.5, 4.4, 4.15, 7, 2.6, 0.2, 0x7ad7ff);
      b(L, 0, 7.8, 0, 17, 0.8, 8.2, 0xff8fc7);
      b(L, -2, 8.6, 0, 2.4, 2.6, 2.4, 0xe0a060); b(L, -2, 11.2, 0, 3.4, 2.4, 3.4, 0xfff0f6); b(L, -2, 13.6, 0, 1.2, 1.2, 1.2, RED);
      sz(L, 8.6, 2.4, 2.8, 0.3, 1, 1.6, HL);
      wheels(L, [-5.5, 5.5], 3.7);
    } else if (type === 'truck') {
      b(L, 8.5, 1.4, 0, 6, 5.8, 8, color);
      b(L, 10.3, 4.4, 0, 2.4, 2.2, 8.2, GLASS);
      sz(L, 11.6, 2.2, 2.8, 0.3, 1, 1.6, HL);
      b(L, -3, 1.4, 0, 17.4, 7.2, 8.6, 0xf4f4f4);
      sz(L, -3, 4.2, 4.35, 15, 1.4, 0.2, color);
      b(L, 2, 0.9, 0, 23, 0.6, 6, 0x444450);
      wheels(L, [-9, -5.5, 8], 3.8);
    } else if (type === 'bus') {
      b(L, 0, 1.3, 0, 27, 6.8, 8.4, 0xffc629);
      b(L, 0.5, 4.6, 0, 24, 2.2, 8.6, GLASS);
      for (var p = -9; p <= 10; p += 4) b(L, p, 4.6, 0, 0.8, 2.2, 8.7, 0xffc629);
      b(L, 13.6, 4.2, 0, 0.3, 3.4, 7, GLASS);
      b(L, 0, 8.1, 0, 26, 0.5, 8, 0xf0b400);
      b(L, 0, 2.6, 0, 27.2, 0.6, 8.6, K);
      sz(L, 13.6, 2.0, 3, 0.3, 1, 1.4, HL);
      wheels(L, [-9, 8.5], 3.9);
    }
    return L;
  }
  var TRAIN_LEN = 18;
  function trainBoxes() {
    var L = [], units = [[70, 38, 0xff4b4b], [31, 34, 0x3f7bff], [-5, 34, 0xff4b4b], [-41, 34, 0x3f7bff], [-73, 30, 0xff4b4b]];
    for (var i = 0; i < units.length; i++) {
      var cx = units[i][0], ln = units[i][1], c = units[i][2];
      b(L, cx, 1.4, 0, ln, 7.2, 8.8, c);
      b(L, cx, 4.8, 0, ln - 4, 2.2, 9.0, GLASS);
      b(L, cx, 3.2, 0, ln, 0.9, 9.0, W);
      b(L, cx, 8.6, 0, ln - 2, 0.6, 8, 0xd6d9e2);
      sz(L, cx - ln / 3, 0, 3.6, 4, 1.6, 1.4, K);
      sz(L, cx + ln / 3, 0, 3.6, 4, 1.6, 1.4, K);
      if (i > 0) b(L, cx + ln / 2 + 1, 2, 0, 2.4, 3, 4, 0x333340);
    }
    b(L, 89.2, 1.4, 0, 0.4, 7.2, 8.8, 0xffd23f);
    b(L, 89.4, 4.6, 0, 0.3, 2.6, 6.4, 0x223344);
    sz(L, 89.5, 2.2, 2.8, 0.3, 1.2, 1.4, 0xfffbd0);
    return L;
  }

  function coinBoxes(big) {
    var s = big ? 1.6 : 1.25, G = big ? 0x7ff0ff : 0xffcc1a, G2 = big ? 0x3fb8e0 : 0xf29d00;
    return [[0, -2.5 * s, 0, 3.2 * s, 5 * s, 1.6 * s, G], [0, -1.6 * s, 0, 5 * s, 3.2 * s, 1.6 * s, G], [0, -1.6 * s, 0, 1.2 * s, 3.2 * s, 1.8 * s, G2]];
  }

  function eagleParts() {
    var BR = 0x8a5a33, L = [];
    b(L, 0, -3, 0, 9, 7, 13, BR);
    b(L, 0, 1, -8, 7, 6, 6, W);
    b(L, 0, 1.8, -11.6, 3, 2.2, 2.2, 0xffc21a); b(L, 0, 1.0, -12.4, 2, 1.2, 1.2, 0xffc21a);
    sx(L, 2.1, 4, -11.05, 1.3, 1.5, 0.2, K);
    b(L, -1.8, 4.6, -11.15, 0.5, 0.5, 0.1, W); b(L, 2.4, 4.6, -11.15, 0.5, 0.5, 0.1, W);
    sx(L, 2.2, 5.6, -11.1, 2.2, 0.6, 0.2, 0x4a2f1a);
    b(L, 0, -2, 8.5, 8, 2.4, 5, W);
    sx(L, 2.4, -6, -1.5, 1.4, 3.2, 1.4, 0xffc21a);
    var wing = [[8, 0, 0, 12, 1.6, 9, BR], [17, 0.2, 1.5, 7, 1.2, 7, 0x6b4426], [21, 0.3, 2.5, 3, 1, 5, 0x6b4426]];
    return { body: L, wing: wing };
  }

  function signalBoxes() {
    return [[0, 0, 0, 1.2, 15, 1.2, 0xd8dbe4], [0, 0, 0, 2.4, 1, 2.4, 0x555566],
      [0, 11.6, 0, 5.8, 3.2, 1.6, 0x2a2a33],
      [-2.3, 16.3, 0.9, 5.4, 1.1, 0.3, W], [2.3, 16.3, 0.9, 5.4, 1.1, 0.3, W],
      [0, 16.1, 0.95, 1.2, 1.5, 0.3, RED]];
  }
  function lightBoxes() { return [[-1.45, 12.3, 0.95, 1.9, 1.9, 0.3, W], [1.45, 12.3, 0.95, 1.9, 1.9, 0.3, W]]; }

  window.RH = {
    build: build, shade: shade, CHARS: CHARS, THEMES: THEMES, laneGeo: laneGeo, treeBoxes: treeBoxes,
    logBoxes: logBoxes, padBoxes: padBoxes, vehicleBoxes: vehicleBoxes, trainBoxes: trainBoxes, TRAIN_LEN: TRAIN_LEN,
    coinBoxes: coinBoxes, eagleParts: eagleParts, signalBoxes: signalBoxes, lightBoxes: lightBoxes
  };
})();

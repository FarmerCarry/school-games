/* عاصفة الكرات — the rules, with no page and no clock: a jelly paddle, balls, a picture made of
 * jelly bricks, rings that copy every ball flying through them, the storm (every ball becomes
 * three) charged by popping bricks, capsules that drop from gems, and a bubble floor that
 * throws the last ball back up a few times. A level is cleared when every brick that can
 * break has popped; the endless mode slides new rows down from the top.
 * Units are the 1280 x 720 picture. Balls live in flat typed arrays and move in substeps
 * shorter than their radius, so none can skip through a brick. A seeded random keeps every
 * try repeatable. game.js owns the save and reads w.ev, the events of the last step. UMD. */
(function (root) {
  'use strict';
  var BS = root.BS || (root.BS = {}), M = Math;
  var W = 1280, H = 720, L = 40, R = 1240, TOP = 92;
  var CW = 60, CH = 40, COLS = 20, ROWS = 12, GX = 40, GY = 112, N = COLS * ROWS;
  var PY = 650, PH = 22, FLOOR = 694, LOST = 740, DANGER_ROW = 11;
  var RAD = 9, CAP = 300, ENDLESS_CAP = 30, LIFE = 7, PSPEED = 1150, FALL = 210, GATE_R = 36, SERVE_T = 3;
  var EMPTY = 0, JELLY = 1, STEEL = 2, TNT = 3, GEM = 4;
  var PAL = 'roygcbvpwkn', COLORS = ['#ff5a6e', '#ff9a2e', '#ffd84a', '#4fdc7a', '#4fd8ff', '#4f8bff', '#b36bff', '#ff7fc8', '#f4f1ff', '#3a3358', '#a8683a'];
  var CAPS = ['x3', 'plus', 'wide', 'fire', 'slow', 'bubble'], CAP_W = [26, 24, 16, 14, 12, 8];
  var POW_T = { wide: 12, fire: 7, slow: 7 };
  BS.W = W; BS.H = H; BS.COLORS = COLORS; BS.CAPS = CAPS; BS.POW_T = POW_T;
  BS.F = { L: L, R: R, TOP: TOP, CW: CW, CH: CH, COLS: COLS, ROWS: ROWS, GX: GX, GY: GY, PY: PY, PH: PH, FLOOR: FLOOR, RAD: RAD, CAP: CAP, ENDLESS_CAP: ENDLESS_CAP, LIFE: LIFE, GATE_R: GATE_R, SERVE_T: SERVE_T, DANGER_Y: GY + DANGER_ROW * CH };
  BS.T = { EMPTY: EMPTY, JELLY: JELLY, STEEL: STEEL, TNT: TNT, GEM: GEM };

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function rng(seed) { var s = (seed >>> 0) || 1; return function () { s = (s + 0x6d2b79f5) >>> 0; var t = s; t = M.imul(t ^ (t >>> 15), t | 1); t ^= t + M.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  BS.rng = rng;

  /* ------------------------------------------------------------ the levels */
  // How many bricks a level has that can break, and its time for the speed star.
  BS.info = function (i) {
    var lv = BS.LEVELS[i], n = 0;
    lv.rows.forEach(function (row) { for (var k = 0; k < row.length; k++) { var ch = row[k]; if (ch !== '.' && ch !== '#') n += ch >= 'A' && ch <= 'Z' ? 2 : 1; } });
    return { hits: n, par: M.round(14 + n * 0.3), storm: 14 + M.min(10, i) };
  };
  function load(w, lv) {
    var rows = lv.rows, h = rows.length, wd = rows[0].length, c0 = M.floor((COLS - wd) / 2);
    for (var r = 0; r < h; r++) for (var c = 0; c < wd; c++) {
      var ch = rows[r][c], i = r * COLS + c0 + c;
      if (ch === '.') continue;
      if (ch === '#') { w.kind[i] = STEEL; w.col[i] = 9; continue; }
      if (ch === 't') { w.kind[i] = TNT; w.hp[i] = 1; w.col[i] = 0; }
      else if (ch === '*' || ch === '3' || ch === '+') { w.kind[i] = GEM; w.hp[i] = 1; w.col[i] = 4; w.gem[i] = ch === '3' ? 1 : ch === '+' ? 2 : 3; }
      else { var low = ch.toLowerCase(), k = PAL.indexOf(low); w.kind[i] = JELLY; w.col[i] = k < 0 ? 0 : k; w.hp[i] = ch === low ? 1 : 2; }
      w.left++;
    }
    lv.gates.forEach(function (g, k) { w.gates.push({ id: k + 1, bit: 1 << k, cx: g[0], x: g[0], y: g[1], k: g[2], range: g[3], sp: g[4], ph: k * 1.7 }); });
  }

  /* ------------------------------------------------------------ a try */
  // lv: a level index, or -1 for the endless storm. o: { speed px/s, paddle px, bubbles, drop 0..1, seed, cap balls }
  BS.create = function (lv, o) {
    o = o || {};
    var def = lv >= 0 ? BS.LEVELS[lv] : null, info = def ? BS.info(lv) : null;
    var w = { lv: lv, def: def, endless: !def, cap: M.min(CAP, o.cap || (def ? CAP : ENDLESS_CAP)), t: 0, phase: 'serve', serveT: 0, rnd: rng(o.seed || 1),
      base: (o.speed || 440) * (def ? def.speed : 1), pw: o.paddle || 180, px: W / 2, vx: 0,
      bubbles: o.bubbles == null ? 2 : o.bubbles, bubbles0: 0, drop: o.drop == null ? 0.05 : o.drop,
      n: 0, x: new Float32Array(CAP), y: new Float32Array(CAP), dx: new Float32Array(CAP), dy: new Float32Array(CAP), gate: new Uint8Array(CAP), gateT: new Float32Array(CAP), life: new Float32Array(CAP),
      kind: new Uint8Array(N), hp: new Uint8Array(N), col: new Uint8Array(N), gem: new Uint8Array(N), left: 0,
      caps: [], gates: [], storm: 0, stormNeed: info ? info.storm : 12, wide: 0, fire: 0, slow: 0,
      popped: 0, score: 0, maxBalls: 1, combo: 0, stars: 0, par: info ? info.par : 0, rowT: 0, rows: 0, ev: [] };
    w.bubbles0 = w.bubbles;
    if (def) load(w, def);
    else { for (var r = 0; r < 4; r++) { shiftDown(w); fillRow(w, 0); } w.rowT = 0; }
    serve(w);
    return w;
  };
  function serve(w) {
    w.n = 1; w.phase = 'serve'; w.serveT = 0;
    w.x[0] = w.px; w.y[0] = PY - RAD; w.dx[0] = 0; w.dy[0] = -1; w.gate[0] = 0; w.life[0] = 0;
    w.ev.push({ type: 'serve' });
  }
  BS.speed = function (w) { return w.base * (w.slow > 0 ? 0.7 : 1) * (1 + M.min(0.25, w.t / 400)); };
  BS.paddleW = function (w) { return w.pw * (w.wide > 0 ? 1.55 : 1); };

  /* ------------------------------------------------------------ the endless storm */
  function shiftDown(w) {
    for (var r = ROWS - 1; r > 0; r--) for (var c = 0; c < COLS; c++) {
      var a = r * COLS + c, b = a - COLS;
      w.kind[a] = w.kind[b]; w.hp[a] = w.hp[b]; w.col[a] = w.col[b]; w.gem[a] = w.gem[b];
    }
    for (var k = 0; k < COLS; k++) w.kind[k] = EMPTY;
    w.rows++;
  }
  function fillRow(w, r) {
    var tough = M.min(0.7, 0.05 + w.rows * 0.02), color = M.floor(w.rnd() * 8);
    for (var c = 0; c < COLS; c++) {
      var i = r * COLS + c, p = w.rnd();
      if (p < 0.12) continue;
      if (p < 0.16) { w.kind[i] = GEM; w.hp[i] = 1; w.col[i] = 4; w.gem[i] = 3; }
      else if (p < 0.19) { w.kind[i] = TNT; w.hp[i] = 1; w.col[i] = 0; }
      else { w.kind[i] = JELLY; w.hp[i] = w.rnd() < tough ? 2 : 1; w.col[i] = (color + (c >> 2)) % 8; }
      w.left++;
    }
  }
  function countLeft(w) { var n = 0; for (var i = 0; i < N; i++) if (w.kind[i] !== EMPTY && w.kind[i] !== STEEL) n++; return n; }

  /* ------------------------------------------------------------ balls */
  // In the endless storm a new ball only lasts a while (the last ball in play never fades),
  // so the wall always wins in the end and a round stays a few minutes long.
  function addBall(w, x, y, dx, dy, gate, gt) {
    if (w.n >= w.cap) return -1;
    var i = w.n++;
    w.x[i] = x; w.y[i] = y; w.dx[i] = dx; w.dy[i] = dy; w.gate[i] = gate || 0; w.gateT[i] = gt || 0; w.life[i] = w.endless ? LIFE : 0;
    if (w.n > w.maxBalls) w.maxBalls = w.n;
    return i;
  }
  function removeBall(w, i) {
    var j = --w.n;
    w.x[i] = w.x[j]; w.y[i] = w.y[j]; w.dx[i] = w.dx[j]; w.dy[i] = w.dy[j]; w.gate[i] = w.gate[j]; w.gateT[i] = w.gateT[j]; w.life[i] = w.life[j];
  }
  // keep a ball from flying almost flat, which would take forever to come back
  function norm(w, i) {
    var dx = w.dx[i], dy = w.dy[i];
    if (M.abs(dy) < 0.28) dy = dy < 0 ? -0.28 : 0.28;
    var l = M.hypot(dx, dy) || 1;
    w.dx[i] = dx / l; w.dy[i] = dy / l;
  }
  // copies of ball i turned by a little each way
  function split(w, i, copies, spread) {
    var made = 0;
    for (var k = 1; k <= copies; k++) {
      var a = spread * (k % 2 ? 1 : -1) * M.ceil(k / 2), c = M.cos(a), s = M.sin(a);
      var j = addBall(w, w.x[i], w.y[i], w.dx[i] * c - w.dy[i] * s, w.dx[i] * s + w.dy[i] * c, w.gate[i], w.gateT[i]);
      if (j < 0) break;
      norm(w, j); made++;
    }
    return made;
  }
  BS.storm = function (w) {
    if (w.phase !== 'play' || w.storm < w.stormNeed) return 0;
    var n0 = w.n, made = 0;
    for (var i = 0; i < n0; i++) made += split(w, i, 2, 0.32);
    w.storm = 0; w.stormReady = false;
    if (w.endless) w.stormNeed += 4;   // each storm in the endless mode takes longer to charge
    w.ev.push({ type: 'storm', n: w.n, made: made });
    return made;
  };

  /* ------------------------------------------------------------ bricks */
  function cellRect(i) { var c = i % COLS, r = (i - c) / COLS; return [GX + c * CW, GY + r * CH]; }
  BS.cellRect = cellRect;
  function hitBrick(w, i, power) {
    var k = w.kind[i];
    if (k === STEEL) { w.ev.push({ type: 'steel', i: i }); return; }
    w.hp[i] = power ? 0 : w.hp[i] - 1;
    if (w.hp[i] > 0) { w.ev.push({ type: 'hit', i: i }); return; }
    pop(w, i, 0);
  }
  function pop(w, i, chain) {
    var k = w.kind[i], xy = cellRect(i);
    if (k === EMPTY || k === STEEL) return;
    w.kind[i] = EMPTY; w.left--; w.popped++;
    w.combo++; w.score += 10 * M.min(10, 1 + (w.combo >> 3));
    if (w.storm < w.stormNeed) w.storm++;
    var x = xy[0] + CW / 2, y = xy[1] + CH / 2;
    w.ev.push({ type: 'pop', i: i, x: x, y: y, c: w.col[i], kind: k, chain: chain });
    if (w.storm === w.stormNeed && !w.stormReady) { w.stormReady = true; w.ev.push({ type: 'stormReady' }); }
    if (k === GEM) drop(w, x, y, w.gem[i] === 1 ? 'x3' : w.gem[i] === 2 ? 'plus' : pick(w));
    else if (w.rnd() < w.drop) drop(w, x, y, pick(w));
    if (k === TNT) {
      w.ev.push({ type: 'boom', x: x, y: y });
      var c = i % COLS, r = (i - c) / COLS;
      for (var dr = -1; dr <= 1; dr++) for (var dc = -1; dc <= 1; dc++) {
        var rr = r + dr, cc = c + dc;
        if ((dr || dc) && rr >= 0 && rr < ROWS && cc >= 0 && cc < COLS) pop(w, rr * COLS + cc, chain + 1);
      }
    }
  }
  function pick(w) {
    var tot = 0, i;
    for (i = 0; i < CAPS.length; i++) tot += CAP_W[i];
    var p = w.rnd() * tot;
    for (i = 0; i < CAPS.length; i++) { p -= CAP_W[i]; if (p < 0) return CAPS[i]; }
    return 'x3';
  }
  function drop(w, x, y, kind) { w.caps.push({ x: x, y: y, kind: kind, t: 0 }); w.ev.push({ type: 'capsule', x: x, y: y, kind: kind }); }
  function take(w, kind) {
    var i, n0 = w.n;
    if (kind === 'x3') { for (i = 0; i < n0; i++) split(w, i, 2, 0.28); }
    else if (kind === 'plus') {
      for (i = 0; i < 8; i++) { var a = -0.9 + i * 0.26; if (addBall(w, w.px, PY - RAD - 2, M.sin(a), -M.cos(a)) < 0) break; }
      if (w.phase === 'serve') w.phase = 'play';
    } else if (kind === 'bubble') w.bubbles = M.min(6, w.bubbles + 1);
    else w[kind] = POW_T[kind];
    w.ev.push({ type: 'catch', kind: kind, n: w.n });
  }
  BS.take = take;

  /* ------------------------------------------------------------ one ball, one substep */
  function moveBall(w, i, d, pw) {
    var x = w.x[i] + w.dx[i] * d, y = w.y[i] + w.dy[i] * d;
    // walls
    if (x < L + RAD) { x = L + RAD; w.dx[i] = M.abs(w.dx[i]); norm(w, i); w.ev.push({ type: 'wall' }); }
    else if (x > R - RAD) { x = R - RAD; w.dx[i] = -M.abs(w.dx[i]); norm(w, i); w.ev.push({ type: 'wall' }); }
    if (y < TOP + RAD) { y = TOP + RAD; w.dy[i] = M.abs(w.dy[i]); norm(w, i); w.ev.push({ type: 'wall' }); }
    // bricks: the first one touched
    var c0 = M.floor((x - RAD - GX) / CW), c1 = M.floor((x + RAD - GX) / CW), r0 = M.floor((y - RAD - GY) / CH), r1 = M.floor((y + RAD - GY) / CH);
    outer:
    for (var r = r0; r <= r1; r++) {
      if (r < 0 || r >= ROWS) continue;
      for (var c = c0; c <= c1; c++) {
        if (c < 0 || c >= COLS) continue;
        var b = r * COLS + c;
        if (w.kind[b] === EMPTY) continue;
        var bx0 = GX + c * CW + 1, by0 = GY + r * CH + 1, bx1 = bx0 + CW - 2, by1 = by0 + CH - 2;
        var px = clamp(x, bx0, bx1), py = clamp(y, by0, by1), ddx = x - px, ddy = y - py, dist = M.hypot(ddx, ddy);
        if (dist >= RAD) continue;
        if (w.fire > 0 && w.kind[b] !== STEEL) { hitBrick(w, b, true); break outer; }
        var nx, ny;
        if (dist > 1e-4) { nx = ddx / dist; ny = ddy / dist; }
        else { // the centre got inside: leave by the nearest side
          var o = [x - bx0, bx1 - x, y - by0, by1 - y], k = o.indexOf(M.min.apply(null, o));
          nx = k === 0 ? -1 : k === 1 ? 1 : 0; ny = k === 2 ? -1 : k === 3 ? 1 : 0; dist = 0;
        }
        var dot = w.dx[i] * nx + w.dy[i] * ny;
        if (dot < 0) { w.dx[i] -= 2 * dot * nx; w.dy[i] -= 2 * dot * ny; norm(w, i); }
        x += nx * (RAD - dist + 0.2); y += ny * (RAD - dist + 0.2);
        hitBrick(w, b, false);
        break outer;
      }
    }
    // the paddle: where it lands on the paddle sets the angle
    if (w.dy[i] > 0 && y + RAD >= PY && w.y[i] + RAD <= PY + 12 && M.abs(x - w.px) <= pw / 2 + RAD) {
      var off = clamp((x - w.px) / (pw / 2), -1, 1), a = off * 1.05;
      w.dx[i] = M.sin(a); w.dy[i] = -M.cos(a); y = PY - RAD;
      w.paddleHits++;
    }
    // rings copy a ball once on its way through
    for (var g = 0; g < w.gates.length; g++) {
      var G = w.gates[g];
      if ((x - G.x) * (x - G.x) + (y - G.y) * (y - G.y) > GATE_R * GATE_R) continue;
      if (w.gate[i] & G.bit) continue;   // each ring copies a ball only once
      w.gate[i] |= G.bit; w.gateT[i] = w.t;
      w.x[i] = x; w.y[i] = y;
      var made = split(w, i, G.k - 1, 0.22);
      if (made) { G.flash = 0.25; w.gateHits += made; }
    }
    w.x[i] = x; w.y[i] = y;
  }

  /* ------------------------------------------------------------ one frame */
  // inp: { dir: -1..1 from keys, target: a paddle x from the mouse or null, launch, storm }
  BS.step = function (w, dt, inp) {
    inp = inp || {};
    w.ev.length = 0;
    if (w.phase === 'clear' || w.phase === 'over') return;
    w.t += dt;
    // the paddle
    var pw = BS.paddleW(w), old = w.px;
    if (inp.target != null) w.px += clamp(inp.target - w.px, -PSPEED * 1.6 * dt, PSPEED * 1.6 * dt);
    else w.px += (inp.dir || 0) * PSPEED * dt;
    w.px = clamp(w.px, L + pw / 2, R - pw / 2);
    w.vx = (w.px - old) / dt;
    if (w.wide > 0) w.wide -= dt;
    if (w.fire > 0) w.fire -= dt;
    if (w.slow > 0) w.slow -= dt;
    for (var g = 0; g < w.gates.length; g++) { var G = w.gates[g]; G.x = G.cx + M.sin(w.t * G.sp + G.ph) * G.range; if (G.flash > 0) G.flash -= dt; }
    // waiting on the paddle
    if (w.phase === 'serve') {
      w.serveT += dt;
      w.x[0] = w.px; w.y[0] = PY - RAD;
      if (inp.launch || w.serveT >= SERVE_T) {
        var a = clamp(w.vx / 2400, -0.5, 0.5) + (w.rnd() - 0.5) * 0.3;
        w.dx[0] = M.sin(a); w.dy[0] = -M.cos(a);
        w.phase = 'play';
        w.ev.push({ type: 'launch', auto: !inp.launch });
      } else { stepCaps(w, dt, pw); return; }
    }
    if (inp.storm) BS.storm(w);
    // the balls
    var sp = BS.speed(w), dist = sp * dt, steps = M.max(1, M.ceil(dist / (RAD * 0.8))), d = dist / steps;
    w.paddleHits = 0; w.gateHits = 0;
    for (var s = 0; s < steps; s++) for (var i = 0; i < w.n; i++) moveBall(w, i, d, pw);
    // a few bricks left: the balls lean toward them a little, so the last one is never a long hunt
    if (w.left > 0 && w.left <= 3 && !w.endless) home(w, dt);
    if (w.paddleHits) {
      w.combo = 0; w.ev.push({ type: 'paddle', n: w.paddleHits });
      // with only a few balls in play, catching them charges the storm too
      if (w.n < 6 && w.storm < w.stormNeed) { w.storm = M.min(w.stormNeed, w.storm + 2); if (w.storm === w.stormNeed && !w.stormReady) { w.stormReady = true; w.ev.push({ type: 'stormReady' }); } }
    }
    if (w.gateHits) w.ev.push({ type: 'gate', n: w.gateHits });
    // balls that fall (the last one may bounce on a bubble) and endless balls that fade
    for (var j = w.n - 1; j >= 0; j--) {
      if (w.life[j] > 0 && w.n > 1 && (w.life[j] -= dt) <= 0) { w.ev.push({ type: 'fizz', x: w.x[j], y: w.y[j] }); removeBall(w, j); continue; }
      if (w.y[j] < FLOOR) continue;
      if (w.n === 1 && w.bubbles > 0 && w.dy[j] > 0) {
        w.bubbles--; w.y[j] = FLOOR; w.dy[j] = -M.abs(w.dy[j]); norm(w, j);
        w.ev.push({ type: 'bubble', x: w.x[j], left: w.bubbles });
        continue;
      }
      if (w.y[j] > LOST) { removeBall(w, j); w.ev.push({ type: 'lost', left: w.n }); }
    }
    stepCaps(w, dt, pw);
    if (w.n === 0) { over(w); return; }
    if (w.endless) {
      w.rowT += dt;
      var every = M.max(1.1, 6 - w.rows * 0.1);
      if (w.rowT >= every) {
        w.rowT = 0;
        for (var c = 0; c < COLS; c++) if (w.kind[(ROWS - 1) * COLS + c] !== EMPTY) { over(w); return; }
        shiftDown(w); fillRow(w, 0); w.left = countLeft(w);
        w.ev.push({ type: 'row' });
        for (var c2 = 0; c2 < COLS; c2++) if (w.kind[DANGER_ROW * COLS + c2] !== EMPTY) { w.ev.push({ type: 'danger' }); break; }
      }
      return;
    }
    if (w.left <= 0) clear(w);
  };
  function home(w, dt) {
    var tx = 0, ty = 0, k = 0;
    for (var b = 0; b < N; b++) if (w.kind[b] !== EMPTY && w.kind[b] !== STEEL) { var xy = cellRect(b); tx = xy[0] + CW / 2; ty = xy[1] + CH / 2; k++; break; }
    if (!k) return;
    for (var i = 0; i < w.n; i++) {
      if (w.dy[i] > 0) continue;   // only on the way up
      var vx = tx - w.x[i], vy = ty - w.y[i], l = M.hypot(vx, vy) || 1;
      w.dx[i] += vx / l * dt * 1.4; w.dy[i] += vy / l * dt * 1.4; norm(w, i);
    }
  }
  function stepCaps(w, dt, pw) {
    for (var k = w.caps.length - 1; k >= 0; k--) {
      var cp = w.caps[k];
      cp.t += dt;
      cp.y += FALL * dt;
      // the capsule drifts toward the paddle a little, so a near miss still counts
      cp.x += clamp(w.px - cp.x, -60 * dt, 60 * dt);
      if (cp.y + 14 >= PY && cp.y - 14 <= PY + PH && M.abs(cp.x - w.px) <= pw / 2 + 18) { w.caps.splice(k, 1); take(w, cp.kind); continue; }
      if (cp.y > H + 20) { w.caps.splice(k, 1); w.ev.push({ type: 'missed', kind: cp.kind }); }
    }
  }
  function clear(w) {
    w.phase = 'clear';
    var used = w.bubbles0 - w.bubbles;
    w.stars = 1 + (w.t <= w.par ? 1 : 0) + (used <= 1 ? 1 : 0);
    w.ev.push({ type: 'clear', stars: w.stars });
  }
  function over(w) { w.phase = 'over'; w.ev.push({ type: 'over' }); }
  BS.over = over;

  /* ------------------------------------------------------------ saves, unlocks */
  BS.BALLS = [{ name: 'وردية', c: '#ff7fc8', stars: 0 }, { name: 'ذهبية', c: '#ffd84a', stars: 6 }, { name: 'نعناع', c: '#4fdc7a', stars: 12 },
    { name: 'سماوية', c: '#4fd8ff', stars: 20 }, { name: 'نارية', c: '#ff7a2e', stars: 30 }, { name: 'قوس قزح', c: 'rainbow', stars: 42 }];
  BS.PADDLES = [{ name: 'جيلي أخضر', c: '#3ddc84', stars: 0 }, { name: 'جيلي أزرق', c: '#4f8bff', stars: 9 }, { name: 'جيلي بنفسجي', c: '#b36bff', stars: 18 },
    { name: 'جيلي برتقالي', c: '#ff9a2e', stars: 27 }, { name: 'جيلي ذهبي', c: '#ffd84a', stars: 40 }];
  BS.ENDLESS_STARS = 8;
  BS.newSave = function () {
    var z = []; for (var i = 0; i < BS.LEVELS.length; i++) z.push(0);
    return { v: 2, stars: z.slice(), best: z.slice(), endless: 0, ball: 0, paddle: 0, coach: true, storm: 1 };
  };
  function int(v, lo, hi, d) { return typeof v === 'number' && v === v && v >= lo && v <= hi ? M.floor(v) : d; }
  // Reads this save or the first one (v1: 15 levels in worlds of 5): level j of the old game
  // becomes the same place in the new world of 6, so every star earned stays.
  BS.loadSave = function (raw) {
    var s = BS.newSave();
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return s;
    var v1 = raw.v !== 2, n = v1 ? 15 : s.stars.length;
    for (var j = 0; j < n; j++) {
      var to = v1 ? M.floor(j / 5) * 6 + j % 5 : j;
      if (Array.isArray(raw.stars)) s.stars[to] = int(raw.stars[j], 0, 3, 0);
      if (Array.isArray(raw.best)) s.best[to] = int(raw.best[j], 0, 1e9, 0);
    }
    s.endless = int(raw.endless, 0, 1e9, 0);
    s.storm = int(raw.storm, 1, CAP, 1);
    s.coach = v1 ? !(raw.coach === true || BS.total(s) > 0) : raw.coach !== false;
    s.ball = int(raw.ball, 0, BS.BALLS.length - 1, 0);
    s.paddle = int(raw.paddle, 0, BS.PADDLES.length - 1, 0);
    if (!BS.owns(s, 'ball', s.ball)) s.ball = 0;
    if (!BS.owns(s, 'paddle', s.paddle)) s.paddle = 0;
    return s;
  };
  BS.total = function (s) { var n = 0; for (var i = 0; i < s.stars.length; i++) n += s.stars[i]; return n; };
  BS.owns = function (s, kind, i) { var list = kind === 'ball' ? BS.BALLS : BS.PADDLES; return !!list[i] && BS.total(s) >= list[i].stars; };
  // a level opens when the one before it is cleared (or it was cleared itself, in a save from the first game)
  BS.isOpen = function (s, i) { return i === 0 || s.stars[i - 1] > 0 || s.stars[i] > 0; };
  BS.endlessOpen = function (s) { return BS.total(s) >= BS.ENDLESS_STARS; };
  BS.next = function (s) { for (var i = 0; i < s.stars.length; i++) if (!s.stars[i]) return i; return s.stars.length - 1; };
  // A finished level into the save. Returns what changed.
  BS.record = function (s, w) {
    var out = { stars: 0, newStars: 0, best: false, opened: -1 };
    if (w.endless) { if (w.popped > s.endless) { s.endless = w.popped; out.best = true; } }
    else if (w.phase === 'clear') {
      var i = w.lv, before = s.stars[i], total0 = BS.total(s);
      s.stars[i] = M.max(before, w.stars);
      out.stars = w.stars; out.newStars = s.stars[i] - before;
      if (w.score > s.best[i]) { s.best[i] = w.score; out.best = true; }
      if (!before && i + 1 < s.stars.length) out.opened = i + 1;
      out.unlocks = BS.BALLS.concat(BS.PADDLES).filter(function (u) { return u.stars > total0 && u.stars <= BS.total(s); }).map(function (u) { return u.name; });
    }
    if (w.maxBalls > s.storm) s.storm = w.maxBalls;
    return out;
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = BS;
})(this);

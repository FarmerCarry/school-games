/*
 * المراحل الماكرة — the rules. A fixed-step (60 Hz) one-screen platformer with no randomness and
 * no page access, so a recorded run replays the same in the browser and in Node (verify.js).
 *
 * A level is 32 x 18 tiles of 40 px, written as a text map (levels.js builds them):
 *   #  ground        =  fake ground (drawn like ground, you fall through)   -  one-way ledge
 *   I  ice           ^ v < >  spikes (pointing that way)                    J  spring
 *   P  start         D  the door (its lower tile; it is two tiles tall)     E  a fake door (it bites)
 *   F  flag (come back here after a trick)    B  the prank button (the troll gets a bucket of water)
 *   a-z  a group of tiles that a trick can move; its kind and options are in level.groups:
 *        kind ground | oneway | ice | spike (dir ^ v < >) | spring, hidden (not there until shown),
 *        ghost (solid but unseen until bumped), loop [dx, dy, seconds, phase] (glides there and back)
 *
 * A trick fires once per life when all its conditions hold, waits `wait` seconds, then acts:
 *   when: x [c0, c1] / y [r0, r1] (the hero's middle is in those columns / rows), on 'a' (standing
 *         on group a), near n (tiles from the door), air (off the ground), time s (seconds this
 *         life), after i (trick i has acted)
 *   act:  ['fall', 'ab', shake], ['show', 'a'], ['hide', 'a'], ['move', 'a', dx, dy, speed],
 *         ['stop', 'a'], ['door', col, row, speed] (speed 0: at once), ['say', text]
 * A trick that fired once is "seen" for the rest of the level: the drawing marks it, so a trick
 * only ever catches you by surprise. A death costs nothing but a moment: back to the last flag
 * with every trick armed again (the prank and the seen marks stay).
 */
(function (root) {
  'use strict';
  var SL = root.SL = root.SL || {};
  var M = Math;
  var T = 40, COLS = 32, ROWS = 18, W = COLS * T, H = ROWS * T, DT = 1 / 60;
  var PW = 26, PH = 34;
  var GRAV = 2500, FALL_MAX = 1050, JUMP = 880, CUT = 0.45, RUN = 290;
  var ACC = 2800, AIR = 2000, FRIC = 3400, ICE_ACC = 650, ICE_FRIC = 260;
  var SPRING = 1300, COYOTE = 0.1, BUFFER = 0.13, DEAD_T = 0.6, DROP_G = 3600;
  SL.T = T; SL.COLS = COLS; SL.ROWS = ROWS; SL.W = W; SL.H = H; SL.DT = DT; SL.PW = PW; SL.PH = PH;
  SL.JUMP = JUMP; SL.RUN = RUN; SL.DEAD_T = DEAD_T;
  SL.LEVELS = SL.LEVELS || [];
  SL.WORLDS = SL.WORLDS || [];

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function hit(a, b) { return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y; }
  var SPIKE = { '^': 1, 'v': 1, '<': 1, '>': 1 };
  // the part of a spike tile that hurts (a little smaller than it looks, to be kind)
  function spikeBox(x, y, dir) {
    if (dir === '^') return { x: x + 7, y: y + 20, w: T - 14, h: 20 };
    if (dir === 'v') return { x: x + 7, y: y, w: T - 14, h: 20 };
    if (dir === '<') return { x: x, y: y + 7, w: 20, h: T - 14 };
    return { x: x + 20, y: y + 7, w: 20, h: T - 14 };
  }
  SL.spikeBox = spikeBox;

  /* ------------------------------------------------------------ reading a map */
  function parse(def) {
    if (def._p) return def._p;
    var rows = def.map;
    if (!rows || rows.length !== ROWS) throw new Error((def.name || '?') + ': the map needs ' + ROWS + ' rows');
    var p = { tiles: [], spikes: [], springs: [], flags: [], fakes: [], groups: {}, order: [], start: null, door: null, button: null };
    for (var r = 0; r < ROWS; r++) {
      if (rows[r].length !== COLS) throw new Error(def.name + ': row ' + r + ' is ' + rows[r].length + ' wide');
      for (var c = 0; c < COLS; c++) {
        var ch = rows[r][c], t = 0;
        if (ch === '#') t = 1;
        else if (ch === 'I') t = 4;
        else if (ch === '=') t = 2;
        else if (ch === '-') t = 3;
        else if (SPIKE[ch]) p.spikes.push({ c: c, r: r, dir: ch });
        else if (ch === 'J') p.springs.push({ c: c, r: r });
        else if (ch === 'P') p.start = { x: c * T + (T - PW) / 2, y: (r + 1) * T - PH };
        else if (ch === 'D') p.door = { c: c, r: r };
        else if (ch === 'E') p.fakes.push({ c: c, r: r });
        else if (ch === 'F') p.flags.push({ c: c, r: r });
        else if (ch === 'B') p.button = { c: c, r: r };
        else if (ch >= 'a' && ch <= 'z') {
          if (!p.groups[ch]) { p.groups[ch] = []; p.order.push(ch); }
          p.groups[ch].push([c, r]);
        }
        p.tiles.push(t);
      }
    }
    if (!p.start) throw new Error(def.name + ': no start');
    if (!p.door) throw new Error(def.name + ': no door');
    def._p = p;
    return p;
  }
  SL.parse = parse;
  function doorRect(c, r) { return { x: c * T, y: (r - 1) * T, w: T, h: 2 * T }; }
  SL.doorRect = doorRect;

  /* ------------------------------------------------------------ a run */
  SL.create = function (def, opts) {
    var p = parse(def);
    var w = {
      def: def, p: p, opts: opts || {}, t: 0, life: 0, deaths: 0, phase: 'play', deadT: 0, ev: [],
      seen: {}, revealed: {}, fakeSeen: {}, floorSeen: {}, pranked: false, cp: -1, by: '', lastTrick: -1, jPrev: true
    };
    reset(w);
    return w;
  };
  function makeGroup(w, id) {
    var o = (w.def.groups || {})[id] || {}, cells = w.p.groups[id];
    var g = { id: id, kind: o.kind || 'ground', dir: o.dir || '^', cells: cells, o: o, ox: 0, oy: 0, dx: 0, dy: 0, vy: 0,
      on: !o.hidden, ghost: !!o.ghost && !w.revealed[id], drop: false, shake: 0, gone: false, mv: null, loop: o.loop || null, lt: 0, pop: o.hidden ? 0 : 1 };
    if (g.loop) { g.lt = (g.loop[3] || 0) * g.loop[2]; loopAt(g); }
    return g;
  }
  function loopAt(g) {
    var k = 0.5 - 0.5 * M.cos(g.lt / g.loop[2] * M.PI * 2);
    g.ox = g.loop[0] * T * k; g.oy = g.loop[1] * T * k;
  }
  // Back to the last flag with every trick armed again.
  function reset(w) {
    var p = w.p;
    w.groups = p.order.map(function (id) { return makeGroup(w, id); });
    w.g = {};
    w.groups.forEach(function (g) { w.g[g.id] = g; });
    w.door = { x: p.door.c * T, y: (p.door.r - 1) * T, tx: 0, ty: 0, sp: 0, moving: false };
    w.tricks = (w.def.tricks || []).map(function () { return { st: 0, t: 0 }; });
    var at = w.cp >= 0 ? { x: p.flags[w.cp].c * T + (T - PW) / 2, y: (p.flags[w.cp].r + 1) * T - PH } : p.start;
    w.pl = { x: at.x, y: at.y, vx: 0, vy: 0, face: 1, ground: false, ice: false, ride: null, coyote: 0, buffer: 0, jumping: false, air: 0 };
    w.life = 0; w.phase = 'play'; w.deadT = 0;
  }
  SL.reset = reset;

  /* ------------------------------------------------------------ geometry */
  function tileAt(w, c, r) { return c < 0 || c >= COLS || r < 0 || r >= ROWS ? 0 : w.p.tiles[r * COLS + c]; }
  SL.tileAt = tileAt;
  function solidGroup(g) { return g.on && !g.gone && (g.kind === 'ground' || g.kind === 'ice'); }
  function cellBox(g, cell) { return { x: cell[0] * T + g.ox, y: cell[1] * T + g.oy, w: T, h: T }; }
  // every solid box near a rectangle: [box, kind ('solid' | 'oneway'), ice, group]
  function boxesNear(w, r) {
    var out = [], c0 = M.floor(r.x / T) - 1, c1 = M.floor((r.x + r.w) / T) + 1, r0 = M.floor(r.y / T) - 1, r1 = M.floor((r.y + r.h) / T) + 1;
    for (var rr = r0; rr <= r1; rr++) for (var cc = c0; cc <= c1; cc++) {
      var t = tileAt(w, cc, rr);
      if (t === 1 || t === 4) out.push({ b: { x: cc * T, y: rr * T, w: T, h: T }, k: 'solid', ice: t === 4, g: null });
      else if (t === 3) out.push({ b: { x: cc * T, y: rr * T, w: T, h: 10 }, k: 'oneway', ice: false, g: null });
    }
    for (var i = 0; i < w.groups.length; i++) {
      var g = w.groups[i];
      if (!g.on || g.gone || (g.kind !== 'ground' && g.kind !== 'ice' && g.kind !== 'oneway')) continue;
      for (var j = 0; j < g.cells.length; j++) {
        var b = cellBox(g, g.cells[j]);
        if (g.kind === 'oneway') b.h = 10;
        if (b.x > r.x + r.w + T || b.x + b.w < r.x - T || b.y > r.y + r.h + T || b.y + b.h < r.y - T) continue;
        out.push({ b: b, k: g.kind === 'oneway' ? 'oneway' : 'solid', ice: g.kind === 'ice', g: g });
      }
    }
    return out;
  }
  function prect(pl) { return { x: pl.x, y: pl.y, w: PW, h: PH }; }

  /* ------------------------------------------------------------ the tricks */
  function holds(w, tr, i) {
    var c = tr.when || {}, pl = w.pl, cx = (pl.x + PW / 2) / T, cy = (pl.y + PH / 2) / T;
    if (c.x && !(cx >= c.x[0] && cx < c.x[1] + 1)) return false;
    if (c.y && !(cy >= c.y[0] && cy < c.y[1] + 1)) return false;
    if (c.on && !(pl.ground && pl.ride && pl.ride.id === c.on)) return false;
    if (c.air && pl.ground) return false;
    if (c.time != null && w.life < c.time) return false;
    if (c.after != null && w.tricks[c.after].st !== 2) return false;
    if (c.near != null) {
      var d = w.door, dx = d.x + T / 2 - (pl.x + PW / 2), dy = d.y + T - (pl.y + PH / 2);
      if (M.sqrt(dx * dx + dy * dy) > c.near * T) return false;
    }
    return i >= 0;
  }
  function act(w, a) {
    var k = a[0], ids = String(a[1] || '');
    if (k === 'fall') ids.split('').forEach(function (id) { var g = w.g[id]; if (g && !g.drop) { g.drop = true; g.shake = a[2] || 0; g.loop = null; g.mv = null; } });
    else if (k === 'show') ids.split('').forEach(function (id) { var g = w.g[id]; if (g) { g.on = true; g.pop = 0; } });
    else if (k === 'hide') ids.split('').forEach(function (id) { var g = w.g[id]; if (g) g.on = false; });
    else if (k === 'stop') ids.split('').forEach(function (id) { var g = w.g[id]; if (g) { g.loop = null; g.mv = null; } });
    else if (k === 'move') { var g = w.g[ids]; if (g) { g.loop = null; g.mv = { tx: a[2] * T, ty: a[3] * T, sp: (a[4] || 6) * T }; } }
    else if (k === 'door') {
      var d = w.door;
      d.tx = a[1] * T; d.ty = (a[2] - 1) * T; d.sp = (a[3] || 0) * T;
      if (!d.sp) { d.x = d.tx; d.y = d.ty; } else d.moving = true;
      w.ev.push({ t: 'door' });
    } else if (k === 'say') w.ev.push({ t: 'say', text: a[1] });
  }
  function runTricks(w) {
    var list = w.def.tricks || [];
    for (var i = 0; i < list.length; i++) {
      var tr = list[i], s = w.tricks[i];
      if (s.st === 0 && holds(w, tr, i)) { s.st = 1; s.t = tr.wait || 0; w.lastTrick = i; }
      if (s.st === 1) {
        s.t -= DT;
        if (s.t <= 0) {
          s.st = 2;
          w.seen[i] = true;
          w.ev.push({ t: 'trick', i: i });
          if (tr.say) w.ev.push({ t: 'say', text: tr.say });
          (tr.act || []).forEach(function (a) { act(w, a); });
        }
      }
    }
  }

  /* ------------------------------------------------------------ one step */
  function die(w, by) {
    if (w.phase !== 'play') return;
    w.phase = 'dead'; w.deadT = DEAD_T; w.by = by; w.deaths++;
    w.ev.push({ t: 'die', by: by, trick: w.lastTrick });
  }
  function moveGroups(w) {
    var pl = w.pl;
    for (var i = 0; i < w.groups.length; i++) {
      var g = w.groups[i], ox = g.ox, oy = g.oy;
      if (g.pop < 1) g.pop = M.min(1, g.pop + DT * 8);
      if (g.gone) continue;
      if (g.drop) {
        if (g.shake > 0) g.shake -= DT;
        else {
          if (g.vy === 0) w.ev.push({ t: 'drop', id: g.id });
          g.vy = M.min(1400, g.vy + DROP_G * DT);
          g.oy += g.vy * DT;
          if (g.o.land && landed(w, g)) { g.drop = false; g.vy = 0; w.ev.push({ t: 'thud', id: g.id }); }
          if (g.oy > H + T) g.gone = true;
        }
      } else if (g.mv) {
        var dx = g.mv.tx - g.ox, dy = g.mv.ty - g.oy, d = M.sqrt(dx * dx + dy * dy), s = g.mv.sp * DT;
        if (d <= s) { g.ox = g.mv.tx; g.oy = g.mv.ty; g.mv = null; } else { g.ox += dx / d * s; g.oy += dy / d * s; }
      } else if (g.loop) { g.lt += DT; loopAt(g); }
      g.dx = g.ox - ox; g.dy = g.oy - oy;
    }
    // carried by what you stand on
    if (pl.ground && pl.ride && (pl.ride.dx || pl.ride.dy)) {
      if (pl.ride.drop && pl.ride.dy > 0 && pl.ride.vy > GRAV * DT * 6) { pl.ground = false; pl.ride = null; }
      else { pl.x += pl.ride.dx; pl.y += pl.ride.dy; }
    }
  }
  // a falling group with `land` stops on solid ground below it
  function landed(w, g) {
    for (var j = 0; j < g.cells.length; j++) {
      var b = cellBox(g, g.cells[j]), below = M.floor((b.y + b.h) / T), c = g.cells[j][0];
      if (tileAt(w, c, below) === 1 || tileAt(w, c, below) === 4) {
        if (b.y + b.h >= below * T) { g.oy -= b.y + b.h - below * T; return true; }
      }
    }
    return false;
  }
  function movePlayer(w, inp) {
    var pl = w.pl, dt = DT;
    var dir = (inp.r ? 1 : 0) - (inp.l ? 1 : 0);
    if (dir) pl.face = dir;
    var acc = pl.ground ? (pl.ice ? ICE_ACC : ACC) : AIR, fr = pl.ground ? (pl.ice ? ICE_FRIC : FRIC) : AIR * 0.25;
    if (dir) {
      var want = dir * RUN;
      if (pl.vx * dir < 0 && !pl.ice) pl.vx += dir * (acc + fr) * dt; else if (pl.vx * dir < RUN) pl.vx += dir * acc * dt;
      if (pl.vx * dir > RUN && pl.ground) pl.vx = want;
    } else {
      var s = M.sign(pl.vx), v = M.abs(pl.vx) - fr * dt;
      pl.vx = v > 0 ? s * v : 0;
    }
    // jump: a short buffer before landing and a short grace after leaving an edge
    var press = inp.j && !w.jPrev;
    w.jPrev = !!inp.j;
    if (press) pl.buffer = BUFFER; else if (pl.buffer > 0) pl.buffer -= dt;
    if (pl.ground) pl.coyote = COYOTE; else if (pl.coyote > 0) pl.coyote -= dt;
    if (pl.buffer > 0 && pl.coyote > 0) {
      // jumping off something moving keeps its sideways speed
      if (pl.ride && pl.ride.dx) pl.vx = clamp(pl.vx + pl.ride.dx / DT, -RUN * 1.6, RUN * 1.6);
      pl.vy = -JUMP; pl.ground = false; pl.ride = null; pl.coyote = 0; pl.buffer = 0; pl.jumping = true;
      w.ev.push({ t: 'jump' });
    }
    if (pl.jumping && !inp.j) { if (pl.vy < -200) pl.vy *= CUT; pl.jumping = false; }
    if (pl.vy >= 0) pl.jumping = false;
    pl.vy = M.min(FALL_MAX, pl.vy + GRAV * dt);

    // across
    pl.x += pl.vx * dt;
    if (pl.x < 0) { pl.x = 0; pl.vx = 0; }
    if (pl.x > W - PW) { pl.x = W - PW; pl.vx = 0; }
    var r = prect(pl), list = boxesNear(w, r), i, b;
    for (i = 0; i < list.length; i++) {
      if (list[i].k !== 'solid') continue;
      b = list[i].b; r = prect(pl);
      if (!hit(r, b) || r.y + r.h - b.y < 1.5 || b.y + b.h - r.y < 1.5) continue;   // feet or head just touching
      if (list[i].g && list[i].g.dy > 0 && b.y + b.h - r.y < 14) continue;   // coming down on the head: that squashes, it does not push
      // a ledge no higher than a small step (a lift just leaving the floor) is stepped onto
      if (pl.ground && b.y >= pl.y + PH - 14) { pl.y = b.y - PH; continue; }
      if (pl.vx > 0 || (pl.vx === 0 && r.x + r.w / 2 < b.x + b.w / 2)) pl.x = b.x - PW; else pl.x = b.x + b.w;
      pl.vx = 0;
      reveal(w, list[i].g);
    }
    // down or up
    var bottom0 = pl.y + PH;
    pl.y += pl.vy * dt;
    var wasGround = pl.ground;
    pl.ground = false; pl.ice = false;
    var ride = null;
    r = prect(pl); list = boxesNear(w, r);
    for (i = 0; i < list.length; i++) {
      b = list[i].b; r = prect(pl);
      if (!hit(r, b)) continue;
      if (list[i].k === 'oneway') {
        if (pl.vy >= 0 && bottom0 <= b.y + 2 + (list[i].g ? M.max(0, list[i].g.dy) : 0)) { pl.y = b.y - PH; pl.vy = 0; pl.ground = true; ride = list[i].g; }
        continue;
      }
      if (pl.vy >= 0 && bottom0 <= b.y + 12 + (list[i].g ? M.abs(list[i].g.dy) : 0)) { pl.y = b.y - PH; pl.vy = 0; pl.ground = true; pl.ice = list[i].ice; ride = list[i].g; }
      else if (pl.vy < 0) { pl.y = b.y + b.h; pl.vy = 0; pl.jumping = false; w.ev.push({ t: 'bonk' }); }
      reveal(w, list[i].g);
    }
    // still standing on something that did not move into us (feet resting exactly on a top)
    if (!pl.ground && pl.vy >= 0) {
      var feet = { x: pl.x + 1, y: pl.y + PH, w: PW - 2, h: 2 };
      list = boxesNear(w, feet);
      for (i = 0; i < list.length; i++) {
        b = list[i].b;
        if (hit(feet, b) && M.abs(b.y - (pl.y + PH)) <= 2) { pl.y = b.y - PH; pl.vy = 0; pl.ground = true; pl.ice = list[i].ice; ride = list[i].g; break; }
      }
    }
    pl.ride = ride;
    if (pl.ground && !wasGround) w.ev.push({ t: 'land' });
    pl.air = pl.ground ? 0 : pl.air + dt;
  }
  function reveal(w, g) {
    if (g && g.ghost) { g.ghost = false; w.revealed[g.id] = true; w.ev.push({ t: 'reveal', id: g.id }); }
  }
  // a solid group that moved into the hero (a dropped block, a crusher) squashes them
  function crushed(w) {
    var r = prect(w.pl), core = { x: r.x + 4, y: r.y + 4, w: r.w - 8, h: r.h - 6 }, list = boxesNear(w, core);
    for (var i = 0; i < list.length; i++) if (list[i].k === 'solid' && list[i].g && (list[i].g.dx || list[i].g.dy) && hit(core, list[i].b)) return true;
    return false;
  }
  function touchThings(w) {
    var pl = w.pl, r = prect(pl), p = w.p, i, j;
    var core = { x: r.x + 3, y: r.y + 3, w: r.w - 6, h: r.h - 4 };
    for (i = 0; i < p.spikes.length; i++) {
      var s = p.spikes[i];
      if (hit(core, spikeBox(s.c * T, s.r * T, s.dir))) return die(w, 'spike');
    }
    for (i = 0; i < w.groups.length; i++) {
      var g = w.groups[i];
      if (!g.on || g.gone || g.pop < 0.6) continue;
      if (g.kind === 'spike') {
        for (j = 0; j < g.cells.length; j++) if (hit(core, spikeBox(g.cells[j][0] * T + g.ox, g.cells[j][1] * T + g.oy, g.dir))) return die(w, 'spike');
      } else if (g.kind === 'spring' && pl.vy > 0) {
        for (j = 0; j < g.cells.length; j++) if (springHit(pl, g.cells[j][0] * T + g.ox, g.cells[j][1] * T + g.oy)) { spring(w); break; }
      }
    }
    for (i = 0; i < p.springs.length; i++) if (pl.vy > 0 && springHit(pl, p.springs[i].c * T, p.springs[i].r * T)) { spring(w); break; }
    // the fake ground you fell through is remembered
    for (var rr = M.floor(r.y / T); rr <= M.floor((r.y + r.h) / T); rr++) for (var cc = M.floor(r.x / T); cc <= M.floor((r.x + r.w) / T); cc++) {
      if (tileAt(w, cc, rr) === 2 && !w.floorSeen[rr * COLS + cc]) { w.floorSeen[rr * COLS + cc] = true; w.ev.push({ t: 'fake-floor' }); }
    }
    for (i = 0; i < p.fakes.length; i++) {
      var f = doorRect(p.fakes[i].c, p.fakes[i].r);
      if (hit(core, { x: f.x + 8, y: f.y + 16, w: T - 16, h: 2 * T - 16 })) { w.fakeSeen[i] = true; return die(w, 'fake'); }
    }
    for (i = 0; i < p.flags.length; i++) {
      if (i > w.cp && hit(r, { x: p.flags[i].c * T, y: (p.flags[i].r - 1) * T, w: T, h: 2 * T })) { w.cp = i; w.ev.push({ t: 'flag', i: i }); }
    }
    if (p.button && !w.pranked && hit(r, { x: p.button.c * T + 6, y: p.button.r * T + 22, w: T - 12, h: 18 })) { w.pranked = true; w.ev.push({ t: 'prank' }); }
    if (pl.y > H + 20) return die(w, 'pit');
    var d = w.door;
    // a running door cannot be caught: it has to stop first
    if (!d.moving && hit(core, { x: d.x + 8, y: d.y + 18, w: T - 16, h: 2 * T - 18 })) { w.phase = 'won'; w.ev.push({ t: 'win' }); }
  }
  function springHit(pl, x, y) {
    var top = y + T - 14, feet = pl.y + PH;
    return pl.x + PW > x + 4 && pl.x < x + T - 4 && feet >= top && feet <= top + 16;
  }
  function spring(w) {
    var pl = w.pl;
    pl.vy = -SPRING; pl.ground = false; pl.ride = null; pl.jumping = false; pl.coyote = 0;
    w.ev.push({ t: 'spring' });
  }
  function moveDoor(w) {
    var d = w.door;
    if (!d.moving) return;
    var dx = d.tx - d.x, dy = d.ty - d.y, l = M.sqrt(dx * dx + dy * dy), s = d.sp * DT;
    if (l <= s) { d.x = d.tx; d.y = d.ty; d.moving = false; } else { d.x += dx / l * s; d.y += dy / l * s; }
  }

  // inp: { l, r, j } (held keys). Returns this step's events.
  SL.step = function (w, inp) {
    w.ev = [];
    inp = inp || {};
    if (w.phase === 'won') return w.ev;
    w.t += DT;
    if (w.phase === 'dead') {
      w.deadT -= DT;
      w.jPrev = !!inp.j;
      if (w.deadT <= 0) { reset(w); w.jPrev = true; w.ev.push({ t: 'respawn' }); }
      return w.ev;
    }
    w.life += DT;
    runTricks(w);
    moveGroups(w);
    if (crushed(w)) { die(w, 'crush'); return w.ev; }
    moveDoor(w);
    movePlayer(w, inp);
    touchThings(w);
    return w.ev;
  };

  // Stars: one for the door, one for few tricks fallen for (dda can allow more), one for the prank.
  SL.FEW = 3;
  SL.starsFor = function (w, few) {
    if (w.phase !== 'won') return 0;
    return 1 + (w.deaths <= (few == null ? SL.FEW : few) ? 1 : 0) + (w.pranked ? 1 : 0);
  };

  /* ------------------------------------------------------------ saves */
  SL.SKINS = [
    { id: 'blob', name: 'بلوب', need: 0 }, { id: 'party', name: 'المحتفل', need: 6 },
    { id: 'shades', name: 'الرائع', need: 14 }, { id: 'cat', name: 'القطّ', need: 22 },
    { id: 'ninja', name: 'النينجا', need: 30 }, { id: 'crown', name: 'الملك', need: 38 },
    { id: 'alien', name: 'الفضائي', need: 46 }, { id: 'astro', name: 'رائد الفضاء', need: 56 },
    { id: 'gold', name: 'الذهبي', need: 66 }
  ];
  var OLD_N = 30, OLD_NEED = { blob: 0, party: 6, shades: 14, cat: 24, ninja: 34, crown: 46, alien: 58, astro: 72, gold: 90 };
  function count() { return SL.LEVELS.length; }
  function num(v) { v = +v; return isFinite(v) && v > 0 ? M.floor(v) : 0; }
  // v3; a v2 save (the 30-level game) keeps its first 24 levels' stars and every character it had open
  SL.loadSave = function (raw) {
    var n = count(), s = { v: 3, stars: [], best: [], skips: [], skin: 'blob', kept: [], coach: false, deaths: 0, pranks: 0, done: false }, i;
    for (i = 0; i < n; i++) { s.stars.push(0); s.best.push(-1); }
    if (!raw || typeof raw !== 'object') return s;
    var stars = Array.isArray(raw.stars) ? raw.stars : [];
    for (i = 0; i < n; i++) s.stars[i] = M.min(3, num(stars[i]));
    if (raw.v === 3 && Array.isArray(raw.best)) for (i = 0; i < n; i++) { var b = +raw.best[i]; s.best[i] = isFinite(b) && b >= 0 ? M.floor(b) : -1; }
    if (raw.v === 3 && Array.isArray(raw.skips)) raw.skips.forEach(function (k) { if (k === M.floor(k) && k >= 0 && k < n && s.skips.indexOf(k) < 0) s.skips.push(k); });
    var kept = Array.isArray(raw.kept) ? raw.kept.filter(function (k) { return SL.SKINS.some(function (q) { return q.id === k; }); }) : [];
    if (raw.v === 2) {
      var old = 0;
      for (i = 0; i < M.min(OLD_N, stars.length); i++) old += M.min(3, num(stars[i]));
      Object.keys(OLD_NEED).forEach(function (k) { if (old >= OLD_NEED[k] && kept.indexOf(k) < 0) kept.push(k); });
    }
    s.kept = kept;
    s.coach = !!raw.coach || SL.totalStars(s) > 0;
    s.deaths = num(raw.deaths);
    s.pranks = num(raw.pranks);
    s.done = raw.v === 3 && !!raw.done;
    s.skin = typeof raw.skin === 'string' ? raw.skin : 'blob';
    if (!SL.skinOpen(s, s.skin)) s.skin = 'blob';
    return s;
  };
  SL.totalStars = function (s) { var t = 0; for (var i = 0; i < s.stars.length; i++) t += s.stars[i] || 0; return t; };
  SL.skinOpen = function (s, id) {
    var k = SL.SKINS.filter(function (q) { return q.id === id; })[0];
    return !!k && (SL.totalStars(s) >= k.need || s.kept.indexOf(id) >= 0);
  };
  // the highest open level: one past the last level won (or skipped)
  SL.unlocked = function (s) {
    var top = 0;
    for (var i = 0; i < count(); i++) if (s.stars[i] || (s.skips || []).indexOf(i) >= 0) top = M.min(count() - 1, i + 1);
    return top;
  };
  // the level to play next: the first open one neither won nor skipped
  SL.nextUp = function (s) {
    var open = SL.unlocked(s);
    for (var i = 0; i <= open; i++) if (!s.stars[i] && (s.skips || []).indexOf(i) < 0) return i;
    return open;
  };
  // a level skipped after many tries opens the next one (and stays starless until won)
  SL.skip = function (s, i) {
    if (s.skips.indexOf(i) < 0 && !s.stars[i]) s.skips.push(i);
  };
  // records a won level; returns what is new for the result card
  SL.record = function (s, i, stars, deaths) {
    var before = SL.totalStars(s), open0 = SL.unlocked(s);
    var news = { first: !s.stars[i], better: stars > (s.stars[i] || 0), skin: null, world: -1 };
    s.stars[i] = M.max(s.stars[i] || 0, stars);
    if (s.best[i] < 0 || deaths < s.best[i]) s.best[i] = deaths;
    var after = SL.totalStars(s);
    SL.SKINS.forEach(function (k) { if (k.need > before && k.need <= after && s.kept.indexOf(k.id) < 0) news.skin = news.skin || k; });
    var open1 = SL.unlocked(s);
    if (open1 > open0 && SL.LEVELS[open1] && SL.LEVELS[open0] && SL.LEVELS[open1].world !== SL.LEVELS[open0].world) news.world = SL.LEVELS[open1].world;
    if (i === count() - 1) s.done = true;
    return news;
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = SL;
})(typeof globalThis !== 'undefined' ? globalThis : this);

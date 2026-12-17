/*
 * المراحل الماكرة — the rules: a fixed-step platformer (60 Hz, no randomness, no DOM) whose
 * tricks are written as data, so a recorded solution replays exactly in the browser and in
 * Node (verify.js).
 *
 * A level is 32 x 18 tiles of 40 px. Map legend:
 *   #  ground           =  fake ground (looks solid, is not)     -  one-way platform
 *   ^ v < >  spikes     a-z  a group (its kind and moves in level.groups, its tricks in level.tricks)
 *   P  start            D  door (the tile it stands on; it is two tiles tall)   E  a fake door
 *   F  checkpoint flag  C  the star coin    J  spring    B  button    G  gravity flip
 *
 * Group kinds: ground (default), oneway, spike (dir ^ v < >), saw, spring. Group options: hidden
 * (not there until a trick shows it), ghost (there but invisible until touched), loop
 * [dx, dy, seconds] (glides there and back; phase 0..1 starts it part way), land (a falling
 * group stops on the ground).
 *
 * A trick fires once per life when its condition holds, waits `wait` seconds, then acts.
 *   conditions: zone [x0, x1] (+ rows [y0, y1]), near (tiles from the door), time (seconds
 *     alive), on 'a' (standing on group a), coin, button (any) or btn (the n-th, from 0), fake
 *     (a fake door), flipped (a gravity pad was used), after (a trick's index: once it has
 *     acted and the door or groups it moved have arrived)
 *   actions: fall 'ab' (+ shake seconds), show 'a', hide 'a', move ['a', dx, dy, speed] (or a
 *     list of them; place is the same from where the group began), stop 'a', door [x, y]
 *     (+ speed), coinTo [x, y], flip, say 'text'
 * A death sends the player back to the last flag with everything reset, except that the star
 * coin stays collected and the tricks already seen are remembered (the drawing marks them).
 */
(function (root) {
  'use strict';

  var T = 40, COLS = 32, ROWS = 18, W = COLS * T, H = ROWS * T, DT = 1 / 60;
  var PW = 24, PH = 32;
  var PHYS = {
    run: 285, accG: 2600, turnG: 4600, decG: 3400, accA: 2000, decA: 700,
    g: 2250, jump: 690, cut: 260, maxFall: 950, spring: 1150, buffer: 0.14
  };
  var FALL_G = 2700, DEAD_T = 0.6, SHAKE = 0.3;
  var SL = {
    T: T, COLS: COLS, ROWS: ROWS, W: W, H: H, DT: DT, PW: PW, PH: PH, PHYS: PHYS,
    PER: 6, WORLDS: [], LEVELS: []
  };

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function approach(v, t, d) { return v < t ? Math.min(t, v + d) : Math.max(t, v - d); }
  function overlap(a, b) { return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y; }
  function has(list, id) { return list && list.indexOf(id) >= 0; }
  function lerp(a, b, t) { return a + (b - a) * t; }

  /* ------------------------------------------------------------ parsing a level (once) */
  var SPIKE = { '^': 1, 'v': 1, '<': 1, '>': 1 };
  function parse(def) {
    if (def._p) return def._p;
    var p = { tiles: [], start: null, door: null, fakes: [], flags: [], coin: null, springs: [], buttons: [], pads: [], groups: {}, order: [] };
    if (def.map.length !== ROWS) throw new Error(def.name + ': ' + def.map.length + ' rows');
    for (var y = 0; y < ROWS; y++) {
      var row = def.map[y];
      if (row.length !== COLS) throw new Error(def.name + ': row ' + y + ' has ' + row.length + ' columns');
      for (var x = 0; x < COLS; x++) {
        var ch = row.charAt(x), t = 0;
        if (ch === '#') t = 1;
        else if (ch === '=') t = 2;
        else if (ch === '-') t = 3;
        else if (SPIKE[ch]) t = ch;
        else if (ch === 'P') p.start = { x: x * T + (T - PW) / 2, y: (y + 1) * T - PH };
        else if (ch === 'D') p.door = { x: x * T, y: (y - 1) * T };
        else if (ch === 'E') p.fakes.push({ x: x * T, y: (y - 1) * T });
        else if (ch === 'F') p.flags.push({ x: x * T, y: y * T, cx: x });
        else if (ch === 'C') p.coin = { x: x * T + T / 2, y: y * T + T / 2 };
        else if (ch === 'J') p.springs.push({ x: x * T + 4, y: y * T + T - 14, w: T - 8, h: 14 });
        else if (ch === 'B') p.buttons.push({ x: x * T + 6, y: y * T + T - 10, w: T - 12, h: 10 });
        else if (ch === 'G') p.pads.push({ x: x * T + 8, y: y * T + 8, w: T - 16, h: T - 16 });
        else if (ch >= 'a' && ch <= 'z') {
          if (!p.groups[ch]) { p.groups[ch] = []; p.order.push(ch); }
          p.groups[ch].push([x, y]);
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

  /* ------------------------------------------------------------ a run */
  function makeGroup(id, tiles, opt) {
    opt = opt || {};
    var x0 = 99, y0 = 99, x1 = -1, y1 = -1;
    tiles.forEach(function (t) { x0 = Math.min(x0, t[0]); y0 = Math.min(y0, t[1]); x1 = Math.max(x1, t[0]); y1 = Math.max(y1, t[1]); });
    return {
      id: id, kind: opt.kind || 'ground', dir: opt.dir || '^', tiles: tiles, opt: opt,
      bx: x0 * T, by: y0 * T, bw: (x1 - x0 + 1) * T, bh: (y1 - y0 + 1) * T,
      ox: 0, oy: 0, dx: 0, dy: 0, hidden: !!opt.hidden, ghost: !!opt.ghost, revealed: false,
      shakeT: 0, fall: -1, fallV: 0, gone: false, moves: [], loop: opt.loop ? opt.loop.slice() : null,
      loopT: opt.loop ? (opt.phase || 0) * opt.loop[2] : 0
    };
  }
  SL.create = function (def, dial, opts) {
    var p = parse(def);
    var st = {
      def: def, p: p, dial: clamp(dial == null ? 0.5 : dial, 0, 1), opts: opts || {},
      t: 0, life: 0, deaths: 0, dead: 0, won: false, coin: false, ev: [], seen: {},
      flagsOn: p.flags.map(function () { return false; }), cp: null, src: {}, deathsBy: {}
    };
    reset(st);
    return st;
  };
  // Back to the start of a life (the last flag), with every trick armed again.
  function reset(st) {
    var p = st.p, def = st.def;
    st.groups = p.order.map(function (id) {
      var g = makeGroup(id, p.groups[id], (def.groups || {})[id]);
      if (g.loop) { var k = 0.5 - 0.5 * Math.cos(g.loopT / g.loop[2] * Math.PI * 2); g.ox = g.loop[0] * T * k; g.oy = g.loop[1] * T * k; }
      return g;
    });
    st.gmap = {};
    st.groups.forEach(function (g) { st.gmap[g.id] = g; });
    st.door = { x: p.door.x, y: p.door.y, tx: p.door.x, ty: p.door.y, speed: 0, run: false };
    st.fakes = p.fakes.map(function (f) { return { x: f.x, y: f.y, gone: false }; });
    st.coinAt = p.coin ? { x: p.coin.x, y: p.coin.y, tx: p.coin.x, ty: p.coin.y } : null;
    st.fired = (def.tricks || []).map(function () { return false; });
    st.pending = [];
    st.pressed = p.buttons.map(function () { return false; });
    st.grav = def.flipped ? -1 : 1;
    st.pad = false;
    st.events = {};
    var at = st.cp || p.start;
    st.x = at.x; st.y = at.y;
    st.vx = 0; st.vy = 0; st.face = 1; st.ground = false; st.ride = null; st.lastRide = null; st.rideT = 0;
    st.coyote = 0; st.buffer = 0; st.jumping = false; st.jHeld = true; st.life = 0;
    st.fellFake = 0;
  }

  /* ------------------------------------------------------------ geometry */
  function prect(st) { return { x: st.x, y: st.y, w: PW, h: PH }; }
  function tileAt(st, cx, cy) { return cx < 0 || cx >= COLS || cy < 0 || cy >= ROWS ? 0 : st.p.tiles[cy * COLS + cx]; }
  SL.tileAt = tileAt;
  function groupSolid(g) { return !g.gone && !g.hidden && (g.kind === 'ground' || g.kind === 'oneway'); }
  function groupRects(g) {
    var out = [];
    for (var i = 0; i < g.tiles.length; i++) out.push({ x: g.tiles[i][0] * T + g.ox, y: g.tiles[i][1] * T + g.oy, w: T, h: T, g: g });
    return out;
  }
  // Solid rectangles near r: ground tiles and solid groups (one-way ones flagged).
  function solids(st, r, out) {
    out.length = 0;
    var x0 = Math.floor(r.x / T) - 1, x1 = Math.floor((r.x + r.w) / T) + 1, y0 = Math.floor(r.y / T) - 1, y1 = Math.floor((r.y + r.h) / T) + 1;
    for (var cy = y0; cy <= y1; cy++) for (var cx = x0; cx <= x1; cx++) {
      var t = cx < 0 || cx >= COLS ? 1 : cy < 0 || cy >= ROWS ? 0 : st.p.tiles[cy * COLS + cx];
      if (t === 1) out.push({ x: cx * T, y: cy * T, w: T, h: T, g: null });
      else if (t === 3) out.push({ x: cx * T, y: cy * T, w: T, h: 12, g: null, one: true });
    }
    for (var i = 0; i < st.groups.length; i++) {
      var g = st.groups[i];
      if (!groupSolid(g)) continue;
      if (g.bx + g.ox > r.x + r.w + T || g.bx + g.ox + g.bw < r.x - T || g.by + g.oy > r.y + r.h + T || g.by + g.oy + g.bh < r.y - T) continue;
      for (var k = 0; k < g.tiles.length; k++) {
        var tx = g.tiles[k][0] * T + g.ox, ty = g.tiles[k][1] * T + g.oy;
        if (g.kind === 'oneway') out.push({ x: tx, y: ty, w: T, h: 12, g: g, one: true });
        else out.push({ x: tx, y: ty, w: T, h: T, g: g });
      }
    }
    return out;
  }
  var tmp = [];

  /* ------------------------------------------------------------ the player */
  function moveX(st, dx) {
    if (!dx) return;
    st.x += dx;
    var r = prect(st), list = solids(st, r, tmp);
    for (var i = 0; i < list.length; i++) {
      var s = list[i];
      if (s.one || !overlap(r, s)) continue;
      if (dx > 0) st.x = s.x - PW; else st.x = s.x + s.w;
      st.vx = 0; r.x = st.x;
      touch(st, s.g);
    }
  }
  // Moves along y; returns the rectangle it landed on (in the direction of gravity), if any.
  function moveY(st, dy) {
    if (!dy) return null;
    var prevTop = st.y, prevBot = st.y + PH;
    st.y += dy;
    var r = prect(st), list = solids(st, r, tmp), landed = null;
    for (var i = 0; i < list.length; i++) {
      var s = list[i];
      if (!overlap(r, s)) continue;
      if (s.one) {
        // a one-way platform only holds from the side gravity pulls towards
        if (st.grav > 0 ? !(dy > 0 && prevBot <= s.y + 0.5) : !(dy < 0 && prevTop >= s.y + s.h - 0.5)) continue;
      }
      if (dy > 0) { st.y = s.y - PH; if (st.grav > 0) landed = s; else bump(st, s); }
      else { st.y = s.y + s.h; if (st.grav < 0) landed = s; else bump(st, s); }
      st.vy = 0; r.y = st.y;
      touch(st, s.g);
    }
    return landed;
  }
  function bump(st, s) { st.ev.push({ type: 'bump', g: s.g ? s.g.id : '' }); st.jumping = false; }
  function touch(st, g) {
    if (g && g.ghost && !g.revealed) { g.revealed = true; st.seen[g.id] = true; st.ev.push({ type: 'reveal', g: g.id }); }
  }

  /* ------------------------------------------------------------ groups */
  function stepGroups(st) {
    for (var i = 0; i < st.groups.length; i++) {
      var g = st.groups[i], ox = g.ox, oy = g.oy;
      if (g.gone) { g.dx = g.dy = 0; continue; }
      if (g.shakeT > 0) g.shakeT = Math.max(0, g.shakeT - DT);
      if (g.fall >= 0) {
        if (g.fall > 0) g.fall = Math.max(0, g.fall - DT);
        else {
          g.fallV = Math.min(g.fallV + FALL_G * DT, 1400);
          g.oy += g.fallV * DT;
          if (g.opt.land && landed(st, g)) {
            g.oy = Math.floor((g.by + g.oy + 0.5) / T) * T - g.by;
            g.fall = -1; g.fallV = 0;
            st.ev.push({ type: 'thud', g: g.id });
          }
          if (g.by + g.oy > H + 40) { g.gone = true; g.fall = -1; }
        }
      } else if (g.moves.length) {
        var m = g.moves[0];
        if (m.wait > 0) m.wait -= DT;
        else {
          var ddx = m.tx - g.ox, ddy = m.ty - g.oy, d = Math.sqrt(ddx * ddx + ddy * ddy), step = m.speed * DT;
          if (d <= step) { g.ox = m.tx; g.oy = m.ty; g.moves.shift(); st.ev.push({ type: 'moved', g: g.id }); }
          else { g.ox += ddx / d * step; g.oy += ddy / d * step; }
        }
      } else if (g.loop) {
        g.loopT += DT;
        var k = 0.5 - 0.5 * Math.cos(g.loopT / g.loop[2] * Math.PI * 2);
        g.ox = g.loop[0] * T * k; g.oy = g.loop[1] * T * k;
      }
      g.dx = g.ox - ox; g.dy = g.oy - oy;
    }
  }
  // Has a falling group hit the ground (or another solid that is not itself)?
  function landed(st, g) {
    var rs = groupRects(g);
    for (var i = 0; i < rs.length; i++) {
      var r = rs[i], cx = Math.floor((r.x + T / 2) / T), cy = Math.floor((r.y + T - 1) / T);
      if (tileAt(st, cx, cy) === 1) return true;
      for (var k = 0; k < st.groups.length; k++) {
        var h = st.groups[k];
        if (h === g || !groupSolid(h)) continue;
        for (var q = 0; q < h.tiles.length; q++) {
          var hx = h.tiles[q][0] * T + h.ox, hy = h.tiles[q][1] * T + h.oy;
          if (Math.abs(hx - r.x) < T * 0.6 && r.y + T > hy && r.y + T < hy + T) return true;
        }
      }
    }
    return false;
  }
  // Carry the player on what it stands on, then push it out of anything that moved into it.
  function carry(st) {
    var g = st.ride;
    if (g && !g.gone && !g.hidden && (g.dx || g.dy)) {
      // a group falling away faster than gravity leaves the player behind
      if (!(g.fall === 0 && g.dy * st.grav > 0)) { moveX(st, g.dx); moveY(st, g.dy); }
    }
    var r = prect(st);
    for (var i = 0; i < st.groups.length; i++) {
      var h = st.groups[i];
      if (!groupSolid(h) || h.kind === 'oneway' || (!h.dx && !h.dy)) continue;
      var rs = groupRects(h);
      for (var k = 0; k < rs.length; k++) {
        var s = rs[k];
        if (!overlap(r, s)) continue;
        // out along the way it moved
        if (Math.abs(h.dy) >= Math.abs(h.dx)) st.y = h.dy > 0 ? s.y + s.h : s.y - PH;
        else st.x = h.dx > 0 ? s.x + s.w : s.x - PW;
        r = prect(st);
        if (stuck(st, r, h)) { die(st, 'crush', h.id); return; }
      }
    }
  }
  function stuck(st, r, except) {
    var list = solids(st, r, []);
    for (var i = 0; i < list.length; i++) if (!list[i].one && list[i].g !== except && overlap(r, list[i])) return true;
    return false;
  }

  /* ------------------------------------------------------------ hazards and things */
  function spikeBox(x, y, dir, inset) {
    if (dir === '^') return { x: x + inset, y: y + T * 0.5, w: T - 2 * inset, h: T * 0.5 };
    if (dir === 'v') return { x: x + inset, y: y, w: T - 2 * inset, h: T * 0.5 };
    if (dir === '<') return { x: x, y: y + inset, w: T * 0.5, h: T - 2 * inset };
    return { x: x + T * 0.5, y: y + inset, w: T * 0.5, h: T - 2 * inset };
  }
  SL.spikeBox = spikeBox;
  function hazards(st) {
    var r = prect(st), inset = lerp(11, 7, st.dial);
    var x0 = Math.floor(r.x / T), x1 = Math.floor((r.x + PW) / T), y0 = Math.floor(r.y / T), y1 = Math.floor((r.y + PH) / T);
    for (var cy = y0; cy <= y1; cy++) for (var cx = x0; cx <= x1; cx++) {
      var t = tileAt(st, cx, cy);
      // spikes reached because the ground gave way count for the trick that did it
      if (SPIKE[t] && overlap(r, spikeBox(cx * T, cy * T, t, inset))) return die(st, 'spike', st.rideT > 0 && st.lastRide ? st.lastRide.id : st.fellFake ? 'fake' : 'spike');
    }
    for (var i = 0; i < st.groups.length; i++) {
      var g = st.groups[i];
      if (g.gone || g.hidden || (g.kind !== 'spike' && g.kind !== 'saw')) continue;
      for (var k = 0; k < g.tiles.length; k++) {
        var tx = g.tiles[k][0] * T + g.ox, ty = g.tiles[k][1] * T + g.oy;
        if (g.kind === 'spike' ? overlap(r, spikeBox(tx, ty, g.dir, inset)) : circleHit(r, tx + T / 2, ty + T / 2, 17 - (1 - st.dial) * 3)) return die(st, g.kind, g.id);
      }
    }
    return false;
  }
  function circleHit(r, cx, cy, rad) {
    var nx = clamp(cx, r.x, r.x + r.w), ny = clamp(cy, r.y, r.y + r.h);
    return (nx - cx) * (nx - cx) + (ny - cy) * (ny - cy) < rad * rad;
  }
  function things(st) {
    var p = st.p, r = prect(st), i;
    for (i = 0; i < p.springs.length; i++) if (st.vy * st.grav >= 0 && overlap(r, p.springs[i])) boing(st, i, '');
    // springs in a group can move, hide and show
    for (i = 0; i < st.groups.length; i++) {
      var sg = st.groups[i];
      if (sg.kind !== 'spring' || sg.gone || sg.hidden || st.vy * st.grav < 0) continue;
      for (var k = 0; k < sg.tiles.length; k++) {
        if (overlap(r, { x: sg.tiles[k][0] * T + sg.ox + 4, y: sg.tiles[k][1] * T + sg.oy + T - 14, w: T - 8, h: 14 })) { boing(st, k, sg.id); break; }
      }
    }
    for (i = 0; i < p.flags.length; i++) {
      var f = p.flags[i];
      if (!st.flagsOn[i] && overlap(r, { x: f.x + 8, y: f.y - T, w: T - 16, h: 2 * T })) {
        st.flagsOn[i] = true;
        st.cp = { x: f.x + (T - PW) / 2, y: st.grav > 0 ? f.y + T - PH : f.y };
        st.cpGrav = st.grav;
        st.ev.push({ type: 'flag', i: i });
      }
    }
    if (st.coinAt && !st.coin && circleHit(r, st.coinAt.x, st.coinAt.y, 18)) {
      st.coin = true; st.events.coin = true;
      st.ev.push({ type: 'coin' });
    }
    for (i = 0; i < p.buttons.length; i++) {
      if (!st.pressed[i] && st.ground && overlap(r, p.buttons[i])) {
        st.pressed[i] = true; st.events.button = true; st.events['b' + i] = true;
        st.ev.push({ type: 'button', i: i });
      }
    }
    var onPad = false;
    for (i = 0; i < p.pads.length; i++) if (overlap(r, p.pads[i])) onPad = true;
    if (onPad && !st.pad) flip(st, 'pad');
    st.pad = onPad;
    for (i = 0; i < st.fakes.length; i++) {
      var e = st.fakes[i];
      if (!e.gone && overlap(r, { x: e.x + 10, y: e.y + 16, w: T - 20, h: 2 * T - 16 })) {
        e.gone = true; st.events.fake = true; st.seen['E' + i] = true;
        st.ev.push({ type: 'fakedoor', i: i, x: e.x + T / 2, y: e.y + T });
      }
    }
    var d = st.door;
    if (overlap(r, { x: d.x + 8, y: d.y + 18, w: T - 16, h: 2 * T - 18 })) win(st);
  }
  function boing(st, i, g) {
    st.vy = -PHYS.spring * st.grav; st.jumping = false; st.ground = false; st.coyote = 0;
    st.ev.push({ type: 'spring', i: i, g: g });
  }
  function flip(st, why) {
    st.grav = -st.grav; st.vy *= 0.25; st.jumping = false; st.coyote = 0;
    if (why === 'pad') st.events.flip = true;
    st.ev.push({ type: 'flip', why: why, grav: st.grav });
  }
  function win(st) {
    if (st.won) return;
    st.won = true; st.vx = 0;
    st.ev.push({ type: 'win', deaths: st.deaths, coin: st.coin, stars: SL.stars(st) });
  }
  function die(st, cause, src) {
    if (st.dead > 0 || st.won) return true;
    if (st.opts.god) return false;
    st.dead = DEAD_T; st.deaths++;
    st.seen[src] = true;
    st.deathsBy[src] = (st.deathsBy[src] || 0) + 1;
    st.ev.push({ type: 'die', cause: cause, src: src, x: st.x + PW / 2, y: st.y + PH / 2, n: st.deathsBy[src] });
    return true;
  }
  SL.stars = function (st) { return 1 + (st.coin ? 1 : 0) + (st.deaths <= 3 ? 1 : 0); };

  /* ------------------------------------------------------------ tricks */
  function letters(v) { return typeof v === 'string' ? v.split('') : []; }
  function fireTricks(st) {
    var tricks = st.def.tricks || [], cx = (st.x + PW / 2) / T, cy = (st.y + PH / 2) / T;
    for (var i = 0; i < tricks.length; i++) {
      if (st.fired[i]) continue;
      var tr = tricks[i], ok = true;
      if (tr.zone) ok = cx >= tr.zone[0] && cx < tr.zone[1] + 1 && (!tr.rows || (cy >= tr.rows[0] && cy < tr.rows[1] + 1));
      if (ok && tr.near != null) {
        ok = !st.door.run;
        var dx = (st.door.x + T / 2) / T - cx, dy = (st.door.y + T) / T - cy;
        ok = ok && dx * dx + dy * dy < tr.near * tr.near;
      }
      if (ok && tr.time != null) ok = st.life >= tr.time;
      if (ok && tr.on) ok = !!(st.ride && st.ride.id === tr.on);
      if (ok && tr.coin) ok = !!st.events.coin;
      if (ok && tr.button) ok = !!st.events.button;
      if (ok && tr.btn != null) ok = !!st.events['b' + tr.btn];
      if (ok && tr.fake) ok = !!st.events.fake;
      if (ok && tr.flipped) ok = !!st.events.flip;
      if (ok && tr.after != null) ok = finished(st, tr.after);
      if (!ok) continue;
      st.fired[i] = true;
      if (tr.wait) st.pending.push({ i: i, t: tr.wait });
      else act(st, i);
    }
    st.events = {};
  }
  // A trick is finished once it has acted and what it moved (the door, groups) has arrived.
  function finished(st, i) {
    if (!st.fired[i] || st.pending.some(function (q) { return q.i === i; })) return false;
    var tr = st.def.tricks[i];
    if (tr.door && st.door.run) return false;
    var moved = [].concat(tr.move ? (typeof tr.move[0] === 'string' ? [tr.move] : tr.move) : [], tr.place ? (typeof tr.place[0] === 'string' ? [tr.place] : tr.place) : []);
    return moved.every(function (m) { var g = st.gmap[m[0]]; return !g || !g.moves.length; });
  }
  function act(st, i) {
    var tr = st.def.tricks[i];
    st.ev.push({ type: 'trick', i: i });
    letters(tr.fall).forEach(function (id) {
      var g = st.gmap[id];
      if (g && g.fall < 0 && !g.gone) { g.fall = tr.shake != null ? tr.shake : SHAKE; g.shakeT = g.fall; g.loop = null; g.moves.length = 0; st.ev.push({ type: 'fall', g: id, shake: g.fall }); }
    });
    letters(tr.show).forEach(function (id) {
      var g = st.gmap[id];
      if (g && g.hidden) { g.hidden = false; g.revealed = true; st.ev.push({ type: g.kind === 'spike' ? 'pop' : 'show', g: id }); }
    });
    letters(tr.hide).forEach(function (id) {
      var g = st.gmap[id];
      if (g && !g.hidden) { g.hidden = true; st.ev.push({ type: 'poof', g: id }); }
    });
    letters(tr.stop).forEach(function (id) { var g = st.gmap[id]; if (g) g.loop = null; });
    // move: by (dx, dy) tiles from where it is headed; place: to (dx, dy) tiles from where it began
    [['move', false], ['place', true]].forEach(function (kind) {
      var spec = tr[kind[0]];
      if (!spec) return;
      var list = typeof spec[0] === 'string' ? [spec] : spec;
      list.forEach(function (m) {
        var g = st.gmap[m[0]];
        if (!g) return;
        var last = g.moves.length ? g.moves[g.moves.length - 1] : { tx: g.ox, ty: g.oy };
        g.loop = null;
        g.moves.push({ tx: (kind[1] ? 0 : last.tx) + m[1] * T, ty: (kind[1] ? 0 : last.ty) + m[2] * T, speed: (m[3] || 6) * T, wait: m[4] || 0 });
        g.shakeT = Math.max(g.shakeT, 0.15);
        st.ev.push({ type: 'move', g: m[0] });
      });
    });
    if (tr.door) {
      var d = st.door;
      d.tx = tr.door[0] * T; d.ty = (tr.door[1] - 1) * T; d.speed = (tr.door[2] || 9) * T; d.run = true;
      st.ev.push({ type: 'run', x: d.x + T / 2, y: d.y + T });
    }
    if (tr.coinTo && st.coinAt && !st.coin) {
      st.coinAt.tx = tr.coinTo[0] * T + T / 2; st.coinAt.ty = tr.coinTo[1] * T + T / 2;
      st.ev.push({ type: 'coinrun' });
    }
    if (tr.flip) flip(st, 'trick');
    if (tr.say) st.ev.push({ type: 'say', text: tr.say, who: tr.who || 'door' });
    if (tr.fall || tr.show || tr.move || tr.place || tr.door || tr.flip) st.seen['t' + i] = true;
  }
  function stepPending(st) {
    for (var k = st.pending.length - 1; k >= 0; k--) {
      var q = st.pending[k];
      q.t -= DT;
      if (q.t <= 0) { st.pending.splice(k, 1); act(st, q.i); }
    }
  }
  function stepRunners(st) {
    var d = st.door;
    if (d.run) {
      var dx = d.tx - d.x, dy = d.ty - d.y, len = Math.sqrt(dx * dx + dy * dy), s = d.speed * DT;
      if (len <= s) { d.x = d.tx; d.y = d.ty; d.run = false; st.ev.push({ type: 'stop' }); }
      else { d.x += dx / len * s; d.y += dy / len * s; }
    }
    var c = st.coinAt;
    if (c && (c.x !== c.tx || c.y !== c.ty)) {
      var cx = c.tx - c.x, cy = c.ty - c.y, cl = Math.sqrt(cx * cx + cy * cy), cs = 7 * T * DT;
      if (cl <= cs) { c.x = c.tx; c.y = c.ty; } else { c.x += cx / cl * cs; c.y += cy / cl * cs; }
    }
  }

  /* ------------------------------------------------------------ one step (1/60 s) */
  // inp: { l, r, j } (held this frame). Events for the drawing and sounds go to st.ev.
  SL.step = function (st, inp) {
    if (st.won) return;
    if (st.dead > 0) {
      st.dead -= DT;
      if (st.dead <= 0) { st.dead = 0; respawn(st); }
      return;
    }
    st.t += DT; st.life += DT;
    var jp = !!inp.j && !st.jHeld;
    st.jHeld = !!inp.j;
    stepPending(st);
    stepGroups(st);
    stepRunners(st);
    carry(st);
    if (st.dead > 0) return;

    // running
    var dir = (inp.r ? 1 : 0) - (inp.l ? 1 : 0), g = st.grav;
    if (dir) {
      st.face = dir;
      var acc = st.ground ? (st.vx * dir < 0 ? PHYS.turnG : PHYS.accG) : PHYS.accA;
      st.vx = approach(st.vx, dir * PHYS.run, acc * DT);
    } else st.vx = approach(st.vx, 0, (st.ground ? PHYS.decG : PHYS.decA) * DT);
    // jumping: a short grace after leaving an edge, and a jump pressed just before landing counts
    if (jp) st.buffer = PHYS.buffer; else st.buffer = Math.max(0, st.buffer - DT);
    if (st.ground) st.coyote = lerp(0.14, 0.1, st.dial); else st.coyote = Math.max(0, st.coyote - DT);
    if (st.buffer > 0 && st.coyote > 0) {
      st.vy = -PHYS.jump * g; st.buffer = 0; st.coyote = 0; st.jumping = true; st.ground = false;
      st.ev.push({ type: 'jump' });
    }
    if (st.jumping && !inp.j && st.vy * g < -PHYS.cut) st.vy = -PHYS.cut * g;
    if (st.vy * g >= 0) st.jumping = false;
    st.vy += PHYS.g * g * DT;
    if (st.vy * g > PHYS.maxFall) st.vy = PHYS.maxFall * g;

    var wasGround = st.ground, fallV = st.vy;
    moveX(st, st.vx * DT);
    var land = moveY(st, st.vy * DT);
    st.ground = !!land;
    st.ride = land && land.g ? land.g : null;
    if (st.ride) { st.lastRide = st.ride; st.rideT = 0.8; } else if (st.rideT > 0) st.rideT -= DT;
    if (st.ground && !wasGround) st.ev.push({ type: 'land', v: Math.abs(fallV) });
    if (st.x < 0) { st.x = 0; st.vx = 0; }
    if (st.x > W - PW) { st.x = W - PW; st.vx = 0; }
    // fell through fake ground?
    var fx = Math.floor((st.x + PW / 2) / T), fy = Math.floor((g > 0 ? st.y + PH + 2 : st.y - 2) / T);
    if (tileAt(st, fx, fy) === 2 || tileAt(st, fx, Math.floor((st.y + PH / 2) / T)) === 2) {
      if (!st.seen.fake) st.ev.push({ type: 'fake' });
      st.seen.fake = true; st.fellFake = 1;
    }
    if (hazards(st)) return;
    if (st.y > H + 30 || st.y + PH < -30) {
      die(st, 'fall', st.rideT > 0 && st.lastRide ? st.lastRide.id : st.fellFake ? 'fake' : 'pit');
      return;
    }
    things(st);
    if (st.won) return;
    fireTricks(st);
  };
  function respawn(st) {
    reset(st);
    if (st.cp && st.cpGrav) st.grav = st.cpGrav;
    st.ev.push({ type: 'respawn' });
  }
  SL.respawn = respawn;
  // Start the level over from the start (keeps the deaths and what was seen).
  SL.restart = function (st) { st.cp = null; st.flagsOn = st.flagsOn.map(function () { return false; }); st.dead = 0; reset(st); };

  /* ------------------------------------------------------------ copies (for the solver) */
  SL.clone = function (st) {
    var c = {}, k;
    for (k in st) c[k] = st[k];
    c.groups = st.groups.map(function (g) {
      var h = {}, q;
      for (q in g) h[q] = g[q];
      h.moves = g.moves.map(function (m) { return { tx: m.tx, ty: m.ty, speed: m.speed, wait: m.wait }; });
      h.loop = g.loop ? g.loop.slice() : null;
      return h;
    });
    c.gmap = {};
    c.groups.forEach(function (g) { c.gmap[g.id] = g; });
    c.ride = st.ride ? c.gmap[st.ride.id] : null;
    c.lastRide = st.lastRide ? c.gmap[st.lastRide.id] : null;
    c.door = Object.assign({}, st.door);
    c.fakes = st.fakes.map(function (f) { return Object.assign({}, f); });
    c.coinAt = st.coinAt ? Object.assign({}, st.coinAt) : null;
    c.fired = st.fired.slice(); c.pending = st.pending.map(function (q) { return { i: q.i, t: q.t }; });
    c.pressed = st.pressed.slice(); c.flagsOn = st.flagsOn.slice();
    c.seen = Object.assign({}, st.seen); c.deathsBy = Object.assign({}, st.deathsBy);
    c.events = {}; c.ev = [];
    c.cp = st.cp ? Object.assign({}, st.cp) : null;
    return c;
  };

  /* ------------------------------------------------------------ replays */
  // "R30 RJ12 N20 LJ8": hold the keys (L, R, J; N = none) for that many frames.
  SL.parseInput = function (s) {
    var out = [];
    String(s || '').trim().split(/\s+/).forEach(function (tok) {
      var m = /^([LRJN]+)(\d+)$/.exec(tok);
      if (!m) return;
      var inp = { l: m[1].indexOf('L') >= 0, r: m[1].indexOf('R') >= 0, j: m[1].indexOf('J') >= 0 };
      for (var i = 0; i < +m[2]; i++) out.push(inp);
    });
    return out;
  };
  SL.simulate = function (def, input, opts) {
    opts = opts || {};
    var st = SL.create(def, opts.dial == null ? 1 : opts.dial), frames = SL.parseInput(input), none = { l: false, r: false, j: false };
    var total = frames.length + (opts.extra == null ? 30 : opts.extra);
    for (var f = 0; f < total; f++) {
      SL.step(st, frames[f] || none);
      for (var e = 0; e < st.ev.length; e++) {
        var ev = st.ev[e];
        if (ev.type === 'die') return { result: 'die', cause: ev.cause, src: ev.src, x: ev.x / T, y: ev.y / T, seconds: +st.t.toFixed(2), coin: st.coin };
        if (ev.type === 'win') return { result: 'win', seconds: +st.t.toFixed(2), coin: st.coin };
      }
      st.ev.length = 0;
    }
    return { result: 'timeout', x: (st.x + PW / 2) / T, y: (st.y + PH / 2) / T, seconds: +st.t.toFixed(2), coin: st.coin };
  };

  /* ------------------------------------------------------------ worlds, saves */
  SL.addWorld = function (world, levels) {
    SL.WORLDS.push(world);
    levels.forEach(function (lv, i) { lv.world = SL.WORLDS.length - 1; lv.n = i; lv.id = SL.WORLDS.length + '-' + (i + 1); SL.LEVELS.push(lv); });
  };
  SL.SKINS = [
    { id: 'blob', name: 'بلوب', need: 0 }, { id: 'party', name: 'المحتفل', need: 6 },
    { id: 'shades', name: 'الرائع', need: 14 }, { id: 'cat', name: 'القطّ', need: 24 },
    { id: 'ninja', name: 'النينجا', need: 34 }, { id: 'crown', name: 'الملك', need: 46 },
    { id: 'alien', name: 'الفضائي', need: 58 }, { id: 'astro', name: 'رائد الفضاء', need: 72 },
    { id: 'gold', name: 'الذهبي', need: 90 }
  ];
  function count() { return SL.LEVELS.length; }
  SL.loadSave = function (raw) {
    var s = { v: 2, stars: [], coins: [], best: [], skipped: [], skin: 'blob', coach: false, deaths: 0, done: false, kept: [] };
    var n = count(), i;
    if (raw && typeof raw === 'object') {
      for (i = 0; i < n; i++) {
        s.stars[i] = clamp(Math.floor(+((raw.stars || [])[i]) || 0), 0, 3);
        s.coins[i] = !!(raw.coins || [])[i];
        var b = (raw.best || [])[i];
        s.best[i] = typeof b === 'number' && b >= 0 ? Math.floor(b) : null;
        s.skipped[i] = !!(raw.skipped || [])[i] && !s.stars[i];
      }
      if (typeof raw.skin === 'string' && SL.SKINS.some(function (k) { return k.id === raw.skin; })) s.skin = raw.skin;
      s.coach = !!raw.coach;
      // characters opened in the old game stay open
      if (Array.isArray(raw.kept)) s.kept = raw.kept.filter(function (id) { return SL.SKINS.some(function (k) { return k.id === id; }); });
      s.deaths = Math.max(0, Math.floor(+raw.deaths || 0));
      s.done = !!raw.done;
    } else for (i = 0; i < n; i++) { s.stars[i] = 0; s.coins[i] = false; s.best[i] = null; s.skipped[i] = false; }
    if (!SL.skinOpen(s, s.skin)) s.skin = 'blob';
    return s;
  };
  SL.totalStars = function (s) { return s.stars.reduce(function (a, b) { return a + (b || 0); }, 0); };
  SL.skinOpen = function (s, id) {
    var k = SL.SKINS.filter(function (q) { return q.id === id; })[0];
    return !!k && (SL.totalStars(s) >= k.need || (s.kept || []).indexOf(id) >= 0);
  };
  // The highest level index that is open: one past the last won (or skipped) level.
  SL.unlocked = function (s) {
    var top = 0;
    for (var i = 0; i < count(); i++) if (s.stars[i] || s.skipped[i]) top = Math.min(count() - 1, i + 1);
    return top;
  };
  // Records a win; returns the news for the result card.
  SL.record = function (s, i, r) {
    var before = SL.totalStars(s), wasOpen = SL.unlocked(s), news = { first: !s.stars[i], better: r.stars > (s.stars[i] || 0), skin: null, world: -1 };
    s.stars[i] = Math.max(s.stars[i] || 0, r.stars);
    if (r.coin) s.coins[i] = true;
    s.best[i] = s.best[i] == null ? r.deaths : Math.min(s.best[i], r.deaths);
    s.skipped[i] = false;
    s.deaths += r.deaths;
    var after = SL.totalStars(s);
    SL.SKINS.forEach(function (k) { if (k.need > before && k.need <= after && (s.kept || []).indexOf(k.id) < 0) news.skin = k.id; });
    var open = SL.unlocked(s);
    if (open > wasOpen && open % SL.PER === 0) news.world = open / SL.PER;
    return news;
  };
  SL.skip = function (s, i, deaths) {
    if (s.stars[i]) return;
    s.skipped[i] = true;
    s.deaths += deaths || 0;
  };

  if (typeof module === 'object' && module.exports) module.exports = SL;
  root.SL = SL;
})(typeof window !== 'undefined' ? window : this);

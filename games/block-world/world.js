/* Block World — Vertical Mine Drop & Blast (عالم المكعبات)
 * Pure deterministic 15x40 vertical shaft generator & arcade digging simulation engine.
 * Zero DOM, zero Canvas, zero Kit calls — runs identically in browser & Node tests! */
(function (root) {
  'use strict';
  var BW = root.BW;
  var T = BW.T, BLOCKS = BW.BLOCKS, W = BW.W, H = BW.H, clamp = BW.clamp;

  function makeRng(seed) {
    var s = (seed >>> 0) || 1;
    return function () {
      s = (s + 0x6d2b79f5) | 0;
      var t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function idx(x, y) { return y * W + x; }

  // Compact ASCII RLE for tiny <600 byte saves on visibilitychange/pause.
  function encodeRLE(arr) {
    var out = '', cur = arr[0], run = 1;
    for (var i = 1; i < arr.length; i++) {
      if (arr[i] === cur) run++;
      else {
        out += String.fromCharCode(65 + cur) + (run > 1 ? run : '');
        cur = arr[i]; run = 1;
      }
    }
    return out + String.fromCharCode(65 + cur) + (run > 1 ? run : '');
  }

  function decodeRLE(str) {
    if (typeof str !== 'string' || !str.length) return null;
    var arr = new Uint8Array(W * H), p = 0, i = 0;
    while (i < str.length && p < arr.length) {
      var code = str.charCodeAt(i++) - 65;
      if (code < 0 || code > 25) return null;
      var num = 0;
      while (i < str.length) {
        var ch = str.charCodeAt(i);
        if (ch < 48 || ch > 57) break;
        num = num * 10 + (ch - 48);
        i++;
      }
      var count = num || 1;
      for (var k = 0; k < count && p < arr.length; k++) arr[p++] = code;
    }
    return p === arr.length ? arr : null;
  }

  function createWorld(opts) {
    opts = opts || {};
    var freeMode = !!opts.freeMode;
    var stage = clamp((opts.stage | 0) || 1, 1, 99);
    var seed = ((opts.seed >>> 0) || (4219 + stage * 997)) >>> 0;
    var rng = makeRng(seed ^ (stage * 2654435761));
    var ddaLevel = clamp(typeof opts.ddaLevel === 'number' && isFinite(opts.ddaLevel) ? opts.ddaLevel : 0.35, 0, 1);
    var stats = BW.statsForUpgrades(opts.upgrades, ddaLevel);
    var tiles = new Uint8Array(W * H);
    var stageHard = 1 + Math.min(stage - 1, 8) * 0.08;
    var gemScale = stats.gemDensity;

    // 1. Build vibrant 15x40 vertical shaft across 5 colorful strata:
    //    y 0..3:  Sunny surface camp & launch deck
    //    y 4..10: Grass & Topsoil
    //    y 11..18: Gold Seam (Sandstone & Gold)
    //    y 19..26: Crystal Caverns
    //    y 27..33: Ruby & Diamond Core
    //    y 34..38: Golden Magma Treasure Vault (with Glowing Treasure Chest!)
    //    y 39 & x=0/14: Unbreakable bedrock frame
    for (var y = 0; y < H; y++) {
      for (var x = 0; x < W; x++) {
        if (x === 0 || x === W - 1 || y === H - 1) {
          tiles[idx(x, y)] = T.BEDROCK;
        } else if (y < 4) {
          tiles[idx(x, y)] = T.AIR;
        } else if (y === 4) {
          tiles[idx(x, y)] = T.GRASS;
        } else if (y <= 10) {
          var r1 = rng();
          tiles[idx(x, y)] = r1 < 0.14 * gemScale ? T.GOLD : r1 < 0.24 * gemScale ? T.COAL : r1 < 0.275 ? T.TNT_BARREL : T.DIRT;
        } else if (y <= 18) {
          var r2 = rng();
          tiles[idx(x, y)] = r2 < 0.18 * gemScale ? T.GOLD : r2 < 0.22 ? T.TNT_BARREL : r2 < 0.34 ? T.COAL : r2 < 0.56 ? T.SANDSTONE : T.STONE;
        } else if (y <= 26) {
          var r3 = rng();
          tiles[idx(x, y)] = r3 < 0.14 * gemScale ? T.DIAMOND : r3 < 0.26 * gemScale ? T.CRYSTAL_BLK : r3 < 0.35 ? T.RUBY : r3 < 0.39 ? T.TNT_BARREL : T.STONE;
        } else if (y <= 33) {
          var r4 = rng();
          var obsChance = stage === 1 ? 0.12 : clamp(0.16 + stage * 0.03, 0.16, 0.32);
          tiles[idx(x, y)] = r4 < 0.18 * gemScale ? T.DIAMOND : r4 < 0.31 * gemScale ? T.RUBY : r4 < 0.35 ? T.TNT_BARREL : r4 < 0.35 + obsChance ? T.OBSIDIAN : T.STONE;
        } else {
          tiles[idx(x, y)] = T.BRICK;
        }
      }
    }

    function carveRect(x0, y0, x1, y1, val) {
      for (var yy = Math.max(1, y0); yy <= Math.min(H - 2, y1); yy++) {
        for (var xx = Math.max(1, x0); xx <= Math.min(W - 2, x1); xx++) {
          tiles[idx(xx, yy)] = val == null ? T.AIR : val;
        }
      }
    }

    var sx = Math.floor(W / 2); // x = 7

    // 2. Natural mini-pockets & chain-reaction TNT clusters down the shaft so gravity pulls you excitedly!
    var pocketRows = [12, 17, 22, 28];
    for (var pIdx = 0; pIdx < pocketRows.length; pIdx++) {
      var py = pocketRows[pIdx] + Math.floor(rng() * 2);
      var px = 3 + Math.floor(rng() * (W - 6));
      var pw = 1 + Math.floor(rng() * 2);
      carveRect(px - pw, py, px + pw, py + 1, T.AIR);
      // Put a juicy TNT barrel + ore right at the pocket floor for instant chain fireworks!
      if (py + 2 < 34) {
        tiles[idx(px, py + 2)] = T.TNT_BARREL;
        if (px - 1 > 1) tiles[idx(px - 1, py + 2)] = py > 20 ? T.DIAMOND : T.GOLD;
        if (px + 1 < W - 2) tiles[idx(px + 1, py + 2)] = py > 20 ? T.RUBY : T.GOLD;
      }
    }

    // 3. Welcoming starter dig zone directly below the surface pad (instant 2-second TNT boom & gold shower!)
    for (var gx = sx - 3; gx <= sx + 3; gx++) tiles[idx(gx, 4)] = T.GRASS;
    tiles[idx(sx, 5)] = T.DIRT;
    tiles[idx(sx - 1, 5)] = T.GOLD;
    tiles[idx(sx + 1, 5)] = T.GOLD;
    tiles[idx(sx, 6)] = T.TNT_BARREL;
    tiles[idx(sx - 1, 6)] = T.GOLD;
    tiles[idx(sx + 1, 6)] = T.GOLD;
    tiles[idx(sx + 2, 6)] = T.TNT_BARREL;
    // Soft soil beside spawn for horizontal drill too
    tiles[idx(sx - 2, 5)] = T.DIRT;
    tiles[idx(sx + 2, 5)] = T.DIRT;

    // 4. Golden Magma Treasure Vault at the bottom (rows 34..38) — always clearly framed & inviting!
    carveRect(2, 34, W - 3, 38, T.BRICK);
    carveRect(3, 35, W - 4, 38, T.AIR);
    // Sparkling diamond & ruby vault pillars + celebratory entry TNT right in the ceiling!
    tiles[idx(sx, 34)] = T.TNT_BARREL;
    tiles[idx(sx - 1, 34)] = T.GOLD;
    tiles[idx(sx + 1, 34)] = T.GOLD;
    tiles[idx(2, 35)] = T.DIAMOND; tiles[idx(2, 36)] = T.RUBY; tiles[idx(2, 37)] = T.DIAMOND;
    tiles[idx(W - 3, 35)] = T.DIAMOND; tiles[idx(W - 3, 36)] = T.RUBY; tiles[idx(W - 3, 37)] = T.DIAMOND;

    // 5. Playful Gem-Piñata Slimes (0-damage bouncy bonus friends in mid caverns!)
    var slimes = [];
    var slimeCount = freeMode ? 2 : Math.min(4, 1 + Math.floor(stage / 2));
    for (var si = 0; si < slimeCount; si++) {
      var sly = 13 + si * 7;
      var slx = clamp(4 + Math.floor(rng() * (W - 8)), 3, W - 4);
      carveRect(slx - 1, sly - 1, slx + 1, sly, T.AIR);
      slimes.push({
        id: si + 1,
        x: slx + 0.5,
        y: sly + 0.1,
        vx: (si % 2 === 0 ? 1 : -1) * (1.7 + ddaLevel * 0.7),
        vy: 0,
        hopT: rng() * 1.1,
        col: sly > 24 ? '#ff5286' : '#32e8a0',
        alive: true
      });
    }

    var chest = { x: sx + 0.5, y: 38.42, open: false, openT: 0 };

    var world = {
      seed: seed,
      stage: stage,
      freeMode: freeMode,
      W: W,
      H: H,
      tiles: tiles,
      dmg: new Float32Array(W * H),
      stats: stats,
      stageHard: stageHard,
      ddaLevel: ddaLevel,
      time: 0,
      done: false,
      won: false,
      gemsRun: 0,
      score: 0,
      blasts: 0,
      maxChain: 0,
      blocksBroken: 0,
      depth: 0,
      maxDepth: 0,
      stratumIdx: 0,
      streak: 0,
      streakT: 0,
      selBlock: 0,
      chest: chest,
      slimes: slimes,
      tnts: [],
      drops: [],
      ev: [],
      nextId: 100,
      p: {
        x: sx + 0.5,
        y: 3.55,
        w: 0.64,
        h: 0.80,
        vx: 0,
        vy: 0,
        face: 1,
        aimAngle: Math.PI * 0.5, // starts pointing down toward the shaft!
        ground: true,
        jetting: false,
        fuel: stats.jetFuelMax,
        fuelMax: stats.jetFuelMax,
        tntAmmo: stats.tntMax,
        tntMax: stats.tntMax,
        tntTimer: 0,
        tntCooldown: 0,
        invuln: 0,
        drilling: null, // { x, y, pct }
        drillAnim: 0,
        squash: 0
      }
    };

    world.get = function (tx, ty) {
      if (tx < 0 || tx >= W || ty < 0 || ty >= H) return T.BEDROCK;
      return world.tiles[idx(tx, ty)];
    };
    world.set = function (tx, ty, val) {
      if (tx <= 0 || tx >= W - 1 || ty <= 0 || ty >= H - 1) return false;
      world.tiles[idx(tx, ty)] = val;
      world.dmg[idx(tx, ty)] = 0;
      return true;
    };
    world.serialize = function () {
      return {
        v: BW.SAVE_VERSION,
        seed: world.seed,
        stage: world.stage,
        freeMode: world.freeMode,
        time: Math.round(world.time * 100) / 100,
        gemsRun: world.gemsRun,
        score: world.score,
        blasts: world.blasts,
        blocksBroken: world.blocksBroken,
        px: Math.round(world.p.x * 100) / 100,
        py: Math.round(world.p.y * 100) / 100,
        chestOpen: world.chest.open ? 1 : 0,
        rle: encodeRLE(world.tiles)
      };
    };

    // Spawn 6 glowing bonus gold coins waiting inside the Treasure Vault around the chest!
    for (var vc = 0; vc < 6; vc++) {
      world.drops.push({
        id: ++world.nextId,
        x: 4.5 + vc * 1.2,
        y: 37.8,
        vx: 0, vy: 0,
        val: 8,
        col: vc % 2 === 0 ? '#ffd633' : '#38f6ee',
        age: 0,
        vault: true
      });
    }

    return world;
  }

  function restoreWorld(raw, upgrades, ddaLevel) {
    if (!raw || typeof raw !== 'object' || typeof raw.rle !== 'string') return null;
    var tiles = decodeRLE(raw.rle);
    if (!tiles) return null;
    var w = createWorld({
      seed: raw.seed || 4219,
      stage: raw.stage || 1,
      freeMode: !!raw.freeMode,
      upgrades: upgrades,
      ddaLevel: ddaLevel
    });
    w.tiles = tiles;
    w.time = Math.max(0, Number(raw.time) || 0);
    w.gemsRun = Math.max(0, raw.gemsRun | 0);
    w.score = Math.max(0, raw.score | 0);
    w.blasts = Math.max(0, raw.blasts | 0);
    w.blocksBroken = Math.max(0, raw.blocksBroken | 0);
    w.p.x = clamp(Number(raw.px) || w.p.x, 1.5, W - 1.5);
    w.p.y = clamp(Number(raw.py) || w.p.y, 1.5, H - 1.5);
    w.chest.open = !!raw.chestOpen;
    w.depth = clamp((w.p.y - 3.55) / (w.chest.y - 3.55), 0, 1);
    w.maxDepth = w.depth;
    w.stratumIdx = BW.stratumForY(Math.floor(w.p.y)).id;
    w.drops.length = 0;
    return w;
  }

  function emit(world, type, data) {
    var ev = { t: type };
    if (data) for (var k in data) ev[k] = data[k];
    world.ev.push(ev);
  }

  function solidAt(world, tx, ty) {
    var b = BLOCKS[world.get(tx, ty)];
    return !!(b && b.solid);
  }

  function spawnDrop(world, x, y, val, col) {
    var multVal = Math.max(1, Math.round(val * world.stats.gemBonus));
    world.drops.push({
      id: ++world.nextId,
      x: x, y: y,
      vx: ((world.nextId * 73 % 100) / 100 - 0.5) * 4.4,
      vy: -2.6 - ((world.nextId * 37 % 100) / 100) * 2.8,
      val: multVal,
      col: col || '#ffd633',
      age: 0,
      vault: false
    });
    if (world.drops.length > 140) world.drops.shift();
  }

  function breakTile(world, tx, ty, fromBlast, chainDepth) {
    var id = world.get(tx, ty);
    var def = BLOCKS[id];
    if (!def || !def.solid || def.unbreakable) return false;
    world.set(tx, ty, T.AIR);
    world.blocksBroken++;
    world.score += Math.max(3, def.gems * 2);

    // Chain-reaction buried TNT Barrel!!
    if (def.tnt) {
      var nextChain = (chainDepth | 0) + 1;
      if (nextChain > world.maxChain) world.maxChain = nextChain;
      world.tnts.push({
        id: ++world.nextId,
        x: tx + 0.5, y: ty + 0.5,
        fuse: fromBlast ? 0.13 : 0.22,
        maxFuse: fromBlast ? 0.13 : 0.22,
        radius: world.stats.tntRadius + 0.5,
        chain: true,
        chainDepth: nextChain
      });
      emit(world, 'tntChain', { x: tx + 0.5, y: ty + 0.5, chainDepth: nextChain });
      return true;
    }

    if (def.gems >= 6) {
      var dropCol = def.ore || def.hi || '#ffd633';
      var count = def.gems >= 24 ? 3 : def.gems >= 12 ? 2 : 1;
      var each = Math.max(1, Math.round(def.gems / count));
      for (var c = 0; c < count; c++) spawnDrop(world, tx + 0.5, ty + 0.5, each, dropCol);
    } else if (fromBlast || (tx + ty) % 3 === 0) {
      spawnDrop(world, tx + 0.5, ty + 0.5, Math.max(1, def.gems), '#ffe066');
    }
    emit(world, 'dig', { x: tx + 0.5, y: ty + 0.5, id: id, col: def.ore || def.col, blast: !!fromBlast });
    return true;
  }

  function plantTNT(world, tx, ty) {
    var p = world.p;
    if (!world.freeMode && (p.tntAmmo < 1 || p.tntCooldown > 0)) return false;
    var bx = clamp(Math.floor(tx == null ? p.x : tx), 1, W - 2) + 0.5;
    var by = clamp(Math.floor(ty == null ? p.y : ty), 1, H - 2) + 0.5;
    if (!world.freeMode) {
      p.tntAmmo--;
      p.tntCooldown = 0.20;
    }
    var fuse = 0.55;
    world.tnts.push({
      id: ++world.nextId,
      x: bx, y: by,
      fuse: fuse,
      maxFuse: fuse,
      radius: world.stats.tntRadius,
      chain: false,
      chainDepth: 0
    });
    emit(world, 'plant', { x: bx, y: by });
    return true;
  }

  function detonateTNT(world, tnt) {
    world.blasts++;
    var r = tnt.radius;
    var cx = Math.floor(tnt.x), cy = Math.floor(tnt.y);
    var ir = Math.ceil(r);
    var broken = 0;
    for (var dy = -ir; dy <= ir; dy++) {
      for (var dx = -ir; dx <= ir; dx++) {
        if (dx * dx + dy * dy <= r * r) {
          if (breakTile(world, cx + dx, cy + dy, true, tnt.chainDepth || 0)) broken++;
        }
      }
    }
    // Blast pops nearby slimes into generous gem piñatas!
    for (var si = 0; si < world.slimes.length; si++) {
      var sl = world.slimes[si];
      if (!sl.alive) continue;
      var sdx = sl.x - tnt.x, sdy = sl.y - tnt.y;
      if (sdx * sdx + sdy * sdy <= (r + 1.3) * (r + 1.3)) {
        sl.alive = false;
        world.score += 80;
        for (var k = 0; k < 5; k++) spawnDrop(world, sl.x, sl.y, 7, sl.col);
        emit(world, 'slimePop', { x: sl.x, y: sl.y, col: sl.col });
      }
    }
    // Kid-safe playful bounce if standing close to your own TNT (zero damage!)
    var p = world.p;
    var pdx = p.x - tnt.x, pdy = p.y - tnt.y;
    var pdist = Math.sqrt(pdx * pdx + pdy * pdy);
    if (pdist < r + 0.8) {
      var push = (1 - pdist / (r + 0.8)) * 5.2;
      p.vx += (pdist > 0.05 ? pdx / pdist : 0) * push;
      p.vy = Math.min(p.vy, -4.2);
      p.squash = 1;
    }
    emit(world, 'boom', { x: tnt.x, y: tnt.y, r: r, broken: broken, chain: !!tnt.chain, chainDepth: tnt.chainDepth || 0 });
  }

  function placeSandboxBlock(world, tx, ty) {
    if (!world.freeMode) return false;
    var gx = Math.floor(tx), gy = Math.floor(ty);
    if (gx <= 0 || gx >= W - 1 || gy <= 1 || gy >= H - 1) return false;
    var p = world.p;
    if (Math.abs((gx + 0.5) - p.x) < 0.72 && Math.abs((gy + 0.5) - p.y) < 0.82) return false;
    var pick = BW.SANDBOX_PALETTE[world.selBlock % BW.SANDBOX_PALETTE.length];
    if (world.get(gx, gy) !== T.AIR) return false;
    world.set(gx, gy, pick.id);
    emit(world, 'place', { x: gx + 0.5, y: gy + 0.5, id: pick.id });
    return true;
  }

  function step(world, dt, input) {
    if (!world || world.done) return world;
    dt = clamp(dt, 0, 0.05);
    input = input || {};
    var p = world.p;
    var st = world.stats;
    world.time += dt;

    if (p.invuln > 0) p.invuln = Math.max(0, p.invuln - dt);
    if (p.tntCooldown > 0) p.tntCooldown = Math.max(0, p.tntCooldown - dt);
    if (p.squash > 0) p.squash = Math.max(0, p.squash - dt * 5);
    else if (p.squash < 0) p.squash = Math.min(0, p.squash + dt * 5);
    if (world.streakT > 0) {
      world.streakT -= dt;
      if (world.streakT <= 0) world.streak = 0;
    }

    // Fast automatic TNT recharge so kids can blast caverns constantly!
    if (p.tntAmmo < p.tntMax) {
      p.tntTimer += dt;
      if (p.tntTimer >= st.tntReload) {
        p.tntTimer -= st.tntReload;
        p.tntAmmo++;
        emit(world, 'tntReady', { ammo: p.tntAmmo });
      }
    } else p.tntTimer = 0;

    if (input.tntPressed) plantTNT(world, input.tntX, input.tntY);
    if (input.placePressed && world.freeMode) placeSandboxBlock(world, input.placeX, input.placeY);

    // 1-Hand Input Vector: Keyboard (Arrows/WASD) OR Hold-Click/Drag steering!
    var mx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    var my = (input.down ? 1 : 0) - (input.up ? 1 : 0);
    var steerActive = false;
    var steerDx = 0, steerDy = 0;
    if (mx === 0 && my === 0 && input.steer) {
      steerDx = input.steer.x - p.x;
      steerDy = input.steer.y - p.y;
      var sLen = Math.sqrt(steerDx * steerDx + steerDy * steerDy);
      if (sLen > 0.22) {
        steerActive = true;
        mx = clamp(steerDx / Math.max(0.75, sLen), -1, 1);
        my = clamp(steerDy / Math.max(0.75, sLen), -1, 1);
      }
    }
    if (mx > 0.12) p.face = 1;
    else if (mx < -0.12) p.face = -1;
    if (Math.abs(mx) > 0.1 || Math.abs(my) > 0.1) {
      p.aimAngle = Math.atan2(my, mx);
    }

    // Horizontal velocity + crisp vertical gravity/jetpack
    var targetVx = mx * st.moveSpeed;
    p.vx += (targetVx - p.vx) * Math.min(1, dt * 18);

    p.jetting = false;
    if (my < -0.32) {
      if (p.fuel > 0 || world.freeMode) {
        p.jetting = true;
        p.vy -= st.jetAccel * dt * Math.min(1, Math.abs(my) * 1.35);
        if (p.vy < -8.6) p.vy = -8.6;
        if (!world.freeMode) p.fuel = Math.max(0, p.fuel - dt * 0.62);
      }
    } else if (my > 0.30 && !p.ground) {
      p.vy += 24 * dt; // swift dive straight into open pockets!
    }
    if (!p.jetting) {
      p.vy = Math.min(13.0, p.vy + 21.0 * dt);
    }

    // Move X
    var hw = p.w * 0.5, hh = p.h * 0.5;
    var nextX = p.x + p.vx * dt;
    var blockedX = null;
    if (Math.abs(p.vx) > 0.01) {
      var sideX = p.vx > 0 ? Math.floor(nextX + hw) : Math.floor(nextX - hw);
      var yTop = Math.floor(p.y - hh + 0.08), yBot = Math.floor(p.y + hh - 0.08);
      for (var yy = yTop; yy <= yBot; yy++) {
        if (solidAt(world, sideX, yy)) { blockedX = { x: sideX, y: yy }; break; }
      }
    }
    if (blockedX) {
      p.x = p.vx > 0 ? blockedX.x - hw - 0.002 : blockedX.x + 1 + hw + 0.002;
      p.vx = 0;
    } else {
      p.x = nextX;
    }

    // Move Y + ground detection + edge-slip assist so vertical drops never snag on 1px corners!
    var nextY = p.y + p.vy * dt;
    var blockedY = null;
    p.ground = false;
    var xL = Math.floor(p.x - hw + 0.08), xR = Math.floor(p.x + hw - 0.08);
    if (p.vy >= 0) {
      var footY = Math.floor(nextY + hh);
      for (var xx = xL; xx <= xR; xx++) {
        if (solidAt(world, xx, footY)) { blockedY = { x: xx, y: footY, dir: 1 }; break; }
      }
      if (blockedY) {
        // Gentle edge-slip: if holding down or falling and only 1 edge touches a solid while center is over air, nudge into the open hole!
        var centerTx = Math.floor(p.x);
        if (my > 0.25 && !solidAt(world, centerTx, footY)) {
          var targetCenter = centerTx + 0.5;
          p.x += clamp((targetCenter - p.x) * 14 * dt, -0.18, 0.18);
        }
        p.y = blockedY.y - hh - 0.002;
        p.vy = 0;
        p.ground = true;
      } else p.y = nextY;
    } else {
      var headY = Math.floor(nextY - hh);
      for (var xx2 = xL; xx2 <= xR; xx2++) {
        if (solidAt(world, xx2, headY)) { blockedY = { x: xx2, y: headY, dir: -1 }; break; }
      }
      if (blockedY) {
        p.y = blockedY.y + 1 + hh + 0.002;
        p.vy = 0;
      } else p.y = nextY;
    }

    // Super-fast jetpack recharge
    if (p.ground) p.fuel = Math.min(p.fuelMax, p.fuel + dt * 3.0);
    else if (!p.jetting) p.fuel = Math.min(p.fuelMax, p.fuel + dt * 0.75);

    // Effortless 1-Hand Tactile Drilling:
    // Priority: (1) Cursor-aimed adjacent block when dragging/holding mouse, (2) Downward/side/upward contact block!
    var drillTarget = null;
    if (steerActive && input.steer) {
      var curTx = Math.floor(input.steer.x), curTy = Math.floor(input.steer.y);
      var distCursor = Math.hypot((curTx + 0.5) - p.x, (curTy + 0.5) - p.y);
      if (distCursor <= 1.85 && solidAt(world, curTx, curTy) && !BLOCKS[world.get(curTx, curTy)].unbreakable) {
        drillTarget = { x: curTx, y: curTy };
      } else {
        // Ray-step 1 tile along cursor vector so holding mouse far below/beside drills straight toward cursor!
        var stepTx = Math.floor(p.x + mx * 0.85);
        var stepTy = Math.floor(p.y + my * 0.92);
        if (solidAt(world, stepTx, stepTy) && !BLOCKS[world.get(stepTx, stepTy)].unbreakable) {
          drillTarget = { x: stepTx, y: stepTy };
        }
      }
    }
    if (!drillTarget) {
      if (my > 0.25 && (p.ground || solidAt(world, Math.floor(p.x), Math.floor(p.y + hh + 0.2)))) {
        var bxD = Math.floor(p.x), byD = Math.floor(p.y + hh + 0.18);
        if (solidAt(world, bxD, byD)) drillTarget = { x: bxD, y: byD };
        else if (blockedY && blockedY.dir > 0) drillTarget = { x: blockedY.x, y: blockedY.y };
      } else if (blockedX && Math.abs(mx) > 0.2) {
        drillTarget = { x: blockedX.x, y: Math.floor(p.y) };
        if (!solidAt(world, drillTarget.x, drillTarget.y)) drillTarget = { x: blockedX.x, y: blockedX.y };
      } else if (my < -0.3 && blockedY && blockedY.dir < 0) {
        drillTarget = { x: Math.floor(p.x), y: blockedY.y };
        if (!solidAt(world, drillTarget.x, drillTarget.y)) drillTarget = { x: blockedY.x, y: blockedY.y };
      }
    }

    p.drilling = null;
    if (drillTarget) {
      var tId = world.get(drillTarget.x, drillTarget.y);
      var tDef = BLOCKS[tId];
      if (tDef && tDef.solid && !tDef.unbreakable) {
        var di = idx(drillTarget.x, drillTarget.y);
        var effHp = Math.max(0.05, tDef.hp * st.rockHardness * world.stageHard);
        world.dmg[di] += (st.drillPower * dt) / effHp;
        p.drillAnim += dt * 28;
        p.aimAngle = Math.atan2((drillTarget.y + 0.5) - p.y, (drillTarget.x + 0.5) - p.x);
        p.drilling = { x: drillTarget.x, y: drillTarget.y, pct: Math.min(1, world.dmg[di]) };
        if (world.dmg[di] >= 1) {
          breakTile(world, drillTarget.x, drillTarget.y, false, 0);
          p.drilling = null;
        }
      }
    }

    // Update depth progress & stratum milestone banners!
    world.depth = clamp((p.y - 3.55) / (world.chest.y - 3.55), 0, 1);
    if (world.depth > world.maxDepth) world.maxDepth = world.depth;
    var curStrat = BW.stratumForY(Math.floor(p.y));
    if (curStrat.id > world.stratumIdx) {
      world.stratumIdx = curStrat.id;
      world.score += 35;
      emit(world, 'stratum', { id: curStrat.id, name: curStrat.name, col: curStrat.col });
    }

    // Update active TNT bombs & chain detonations!
    for (var ti = world.tnts.length - 1; ti >= 0; ti--) {
      var bomb = world.tnts[ti];
      bomb.fuse -= dt;
      if (bomb.fuse <= 0) {
        world.tnts.splice(ti, 1);
        detonateTNT(world, bomb);
      }
    }

    // Update playful bouncy gem-piñata slimes (zero damage, pure joyful boing & gem drops!)
    for (var si = 0; si < world.slimes.length; si++) {
      var sl = world.slimes[si];
      if (!sl.alive) continue;
      sl.hopT -= dt;
      sl.vy = Math.min(9.5, sl.vy + 16 * dt);
      var nx = sl.x + sl.vx * dt;
      if (solidAt(world, Math.floor(nx + (sl.vx > 0 ? 0.36 : -0.36)), Math.floor(sl.y))) {
        sl.vx = -sl.vx;
      } else sl.x = nx;
      var ny = sl.y + sl.vy * dt;
      if (sl.vy >= 0 && solidAt(world, Math.floor(sl.x), Math.floor(ny + 0.36))) {
        sl.y = Math.floor(ny + 0.36) - 0.36;
        sl.vy = 0;
        if (sl.hopT <= 0) { sl.vy = -5.2; sl.hopT = 0.9 + (si % 3) * 0.3; }
      } else if (sl.vy < 0 && solidAt(world, Math.floor(sl.x), Math.floor(ny - 0.36))) {
        sl.vy = 0;
      } else sl.y = ny;

      var sdx = p.x - sl.x, sdy = p.y - sl.y;
      if (sdx * sdx + sdy * sdy < 0.78 * 0.78) {
        if (p.vy > 0.6 && p.y < sl.y + 0.15) {
          sl.alive = false;
          p.vy = -6.5;
          world.score += 80;
          for (var k = 0; k < 4; k++) spawnDrop(world, sl.x, sl.y, 7, sl.col);
          emit(world, 'slimePop', { x: sl.x, y: sl.y, col: sl.col });
        } else if (p.invuln <= 0) {
          p.invuln = 1.0;
          p.vx = (sdx >= 0 ? 1 : -1) * 5.8;
          p.vy = -4.5;
          emit(world, 'bonk', { x: p.x, y: p.y });
        }
      }
    }

    // Magnetized Gem & Coin Pickups!
    var magR = st.magnetRadius;
    var magR2 = magR * magR;
    for (var di2 = world.drops.length - 1; di2 >= 0; di2--) {
      var d = world.drops[di2];
      d.age += dt;
      if (!d.vault && d.age > 20) { world.drops.splice(di2, 1); continue; }
      var ddx = p.x - d.x, ddy = p.y - d.y;
      var dist2 = ddx * ddx + ddy * ddy;
      if (dist2 < magR2 && (d.vault || d.age > 0.06)) {
        var dist = Math.sqrt(dist2);
        var pull = (1 - dist / magR) * 26 + 12;
        var inv = 1 / Math.max(0.05, dist);
        d.vx += ddx * inv * pull * dt * 4.8;
        d.vy += ddy * inv * pull * dt * 4.8;
        d.vx *= 0.88; d.vy *= 0.88;
      } else if (!d.vault) {
        d.vy = Math.min(8, d.vy + 14 * dt);
        d.vx *= 0.94;
      }
      if (!d.vault || dist2 < magR2) {
        var dnx = d.x + d.vx * dt, dny = d.y + d.vy * dt;
        if (!solidAt(world, Math.floor(dnx), Math.floor(d.y))) d.x = dnx; else d.vx = -d.vx * 0.3;
        if (!solidAt(world, Math.floor(d.x), Math.floor(dny + 0.18))) d.y = dny; else { d.vy = 0; d.vx *= 0.7; }
      }
      if (dist2 < 0.78 * 0.78) {
        world.drops.splice(di2, 1);
        world.gemsRun += d.val;
        world.score += d.val * 3;
        world.streak++;
        world.streakT = 2.0;
        p.fuel = Math.min(p.fuelMax, p.fuel + 0.16);
        if (p.tntAmmo < p.tntMax) p.tntTimer += 0.18;
        emit(world, 'gem', { x: d.x, y: d.y, val: d.val, streak: world.streak, col: d.col });
      }
    }

    // Cracking Open the Glowing Treasure Chest at the Bottom of the Shaft!!
    var ch = world.chest;
    if (!ch.open) {
      var cdx = p.x - ch.x, cdy = p.y - ch.y;
      if (cdx * cdx + cdy * cdy < 1.38 * 1.38) {
        ch.open = true;
        ch.openT = 1;
        var chestGems = 85 + world.stage * 25;
        world.gemsRun += chestGems;
        var stars = BW.computeStars(world.stage, world.time, world.gemsRun);
        world.score += 300 + stars * 150 + world.stage * 60;
        if (!world.freeMode) {
          world.done = true;
          world.won = true;
          emit(world, 'win', {
            stage: world.stage,
            score: world.score,
            gems: world.gemsRun,
            chestGems: chestGems,
            stars: stars,
            elapsed: world.time
          });
          return world;
        } else {
          // In Creative Sandbox: joyful fireworks burst + gem fountain without ending play!
          for (var fg = 0; fg < 8; fg++) spawnDrop(world, ch.x, ch.y - 0.4, 10, fg % 2 ? '#38f6ee' : '#ffd633');
          emit(world, 'chestSandbox', { x: ch.x, y: ch.y, gems: chestGems });
        }
      }
    }

    return world;
  }

  function activeTarget(world) {
    var p = world.p, ch = world.chest;
    var dx = ch.x - p.x, dy = ch.y - p.y;
    return {
      kind: 'chest',
      x: ch.x,
      y: ch.y,
      col: '#ffd633',
      label: 'الكنز',
      dist: Math.max(0, Math.round(Math.sqrt(dx * dx + dy * dy)))
    };
  }

  BW.createWorld = createWorld;
  BW.restoreWorld = restoreWorld;
  BW.step = step;
  BW.plantTNT = plantTNT;
  BW.placeSandboxBlock = placeSandboxBlock;
  BW.activeTarget = activeTarget;
})(typeof window !== 'undefined' ? window : globalThis);

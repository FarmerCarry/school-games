/* Critter Mart (سوق الحيوانات) — Pure deterministic 30-Second Critter Diner Rush engine.
 * Zero DOM, zero Kit, zero Math.random, zero storage/network. Runs in browser & Node. */
(function (root, factory) {
  var api = factory(typeof module === 'object' && module.exports ? require('./data.js') : root.CM);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    root.CM = root.CM || {};
    root.CM.engine = api;
  }
})(typeof self !== 'undefined' ? self : this, function (D) {
  'use strict';

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }

  function nextRng(w) {
    w.rng = (w.rng + 0x6D2B79F5) >>> 0;
    var t = Math.imul(w.rng ^ (w.rng >>> 15), 1 | w.rng);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  function snackById(id) {
    for (var i = 0; i < D.SNACKS.length; i++) if (D.SNACKS[i].id === id) return D.SNACKS[i];
    return D.SNACKS[0];
  }

  function decorBonus(decor) {
    var b = 0;
    if (!decor) return 0;
    for (var i = 0; i < D.DECORS.length; i++) {
      if (decor[D.DECORS[i].id]) b += D.DECORS[i].bonus;
    }
    return b;
  }

  function spawnGuest(w, seatIdx, forcedSnackIdx, evs) {
    var seat = w.seats[seatIdx];
    if (!seat || seat.guest) return null;
    var spec = w.spec;
    w.spawnedTotal++;
    var isVip = w.spawnedTotal >= 3 && (w.spawnedTotal % spec.vipEvery === 0);
    var spIdx = Math.floor(nextRng(w) * D.CRITTERS.length);
    var crit = D.CRITTERS[spIdx];

    var sIdx = forcedSnackIdx != null ? (forcedSnackIdx % spec.snacks) : Math.floor(nextRng(w) * spec.snacks);
    // Avoid duplicating the exact same order across every seat if possible
    if (forcedSnackIdx == null && spec.snacks > 1) {
      var dup = 0;
      for (var i = 0; i < w.seats.length; i++) {
        if (w.seats[i].guest && w.seats[i].guest.snackIdx === sIdx) dup++;
      }
      if (dup >= 2) sIdx = (sIdx + 1) % spec.snacks;
    }

    var patBase = lerp(16.0, 9.6, w.dda) + (w.up.patience || 0) * 1.8 - Math.min(2.2, (w.stage - 1) * 0.35);
    var patience = clamp(patBase * (isVip ? 1.15 : 1.0), 7.5, 22);

    var guest = {
      id: ++w.nextGuestId,
      sp: crit.sp,
      color: crit.color || null,
      bow: crit.bow || null,
      vip: isVip,
      snackIdx: sIdx,
      snackId: D.SNACKS[sIdx].id,
      patience: patience,
      maxPatience: patience,
      state: 'enter', // 'enter' | 'wait' | 'happy' | 'leave'
      animT: 0,
      hopY: 70,
      happyT: 0,
      wiggleT: 0,
      phase: nextRng(w) * 6.28
    };
    seat.guest = guest;
    if (evs) evs.push({ type: 'arrive', seat: seatIdx, snackId: guest.snackId, vip: isVip, x: seat.x, y: seat.y });
    return guest;
  }

  function create(opts) {
    opts = opts || {};
    var stage = Math.max(1, (opts.stage | 0) || 1);
    var spec = D.stageSpec(stage);
    var seed = (opts.seed != null ? opts.seed : 2026) >>> 0;
    var dda = clamp(opts.dda != null ? opts.dda : 0.25, 0, 1);
    var up = opts.up || {};
    var decor = opts.decor || {};

    var pos = D.seatLayout(spec.seats);
    var seats = [];
    for (var i = 0; i < pos.length; i++) {
      seats.push({ idx: i, x: pos[i].x, y: pos[i].y, guest: null, cooldown: 0 });
    }

    var w = {
      seed: seed,
      rng: seed || 1,
      stage: stage,
      spec: spec,
      dda: dda,
      up: {
        patience: Math.max(0, up.patience | 0),
        tips: Math.max(0, up.tips | 0),
        fever: Math.max(0, up.fever | 0),
        helper: Math.max(0, up.helper | 0)
      },
      decor: Object.assign({}, decor),
      waitingStart: opts.waitStart !== false,
      time: 0,
      animTime: 0,
      timeLeft: opts.stageTime || spec.time,
      stageTime: opts.stageTime || spec.time,
      served: 0,
      missed: 0,
      score: 0,
      coinsEarned: 0,
      actions: 0,
      streak: 0,
      bestStreak: 0,
      feverT: 0,
      feverMax: 7.5 + (Math.max(0, up.fever | 0) * 1.4),
      feverMeter: 0, // 0..5 serves -> triggers Fever!
      cursor: 0, // active keyboard tray index (0..spec.snacks-1)
      trayBounce: [0, 0, 0, 0, 0],
      trayWrong: [0, 0, 0, 0, 0],
      chefJumpT: 0,
      chefLook: 0,
      flying: [], // flying snacks arcing from tray to critter!
      seats: seats,
      trays: D.trayLayout(spec.snacks),
      nextGuestId: 0,
      spawnedTotal: 0,
      spawnT: 0.7,
      helperT: 4.0,
      bannerT: 2.0,
      over: false,
      won: false,
      stars: 0,
      result: null
    };

    // Seat 2 adorable starting critters immediately on Frame 1 with unmistakable Stage-1 snacks!
    spawnGuest(w, 0, 0, null);
    if (seats[0].guest) { seats[0].guest.state = 'wait'; seats[0].guest.hopY = 0; }
    var secondSeat = spec.seats >= 4 ? 2 : 1;
    spawnGuest(w, secondSeat, 1, null);
    if (seats[secondSeat].guest) { seats[secondSeat].guest.state = 'wait'; seats[secondSeat].guest.hopY = 0; }

    return w;
  }

  function findBestSeatForSnack(w, snackIdx, preferredSeat) {
    if (preferredSeat != null && w.seats[preferredSeat]) {
      var pg = w.seats[preferredSeat].guest;
      if (pg && (pg.state === 'wait' || pg.state === 'enter') && pg.snackIdx === snackIdx) {
        return preferredSeat;
      }
    }
    // Serve the most urgent waiting critter who wants this snack!
    var best = -1, lowestPat = 1e9;
    for (var i = 0; i < w.seats.length; i++) {
      var g = w.seats[i].guest;
      if (!g || (g.state !== 'wait' && g.state !== 'enter')) continue;
      if (g.snackIdx === snackIdx && g.patience < lowestPat) {
        lowestPat = g.patience;
        best = i;
      }
    }
    return best;
  }

  function moveCursor(w, delta, evs) {
    if (w.over) return false;
    var n = w.spec.snacks;
    w.cursor = ((w.cursor + delta) % n + n) % n;
    w.actions++;
    if (w.waitingStart) {
      w.waitingStart = false;
      if (evs) evs.push({ type: 'roundStart' });
    }
    if (evs) evs.push({ type: 'cursor', idx: w.cursor });
    return true;
  }

  function serveSnack(w, snackIdx, preferredSeat, evs) {
    if (w.over) return { ok: false, reason: 'over' };
    if (snackIdx < 0 || snackIdx >= w.spec.snacks) return { ok: false, reason: 'invalid' };
    evs = evs || [];
    w.cursor = snackIdx;
    w.actions++;

    if (w.waitingStart) {
      w.waitingStart = false;
      evs.push({ type: 'roundStart' });
    }

    var seatIdx = findBestSeatForSnack(w, snackIdx, preferredSeat);
    if (seatIdx === -1) {
      // Gentle playful wobble — never cruel coin loss!
      w.trayWrong[snackIdx] = 0.36;
      w.streak = 0;
      evs.push({ type: 'wrong', snackIdx: snackIdx, x: w.trays[snackIdx].cx, y: w.trays[snackIdx].cy });
      return { ok: false, reason: 'nomatch' };
    }

    var seat = w.seats[seatIdx];
    var guest = seat.guest;
    var tray = w.trays[snackIdx];
    var snack = D.SNACKS[snackIdx];

    w.trayBounce[snackIdx] = 1.0;
    w.chefJumpT = 0.32;
    w.chefLook = clamp((seat.x - D.W * 0.5) / 420, -1, 1);

    // Launch juicy flying snack arc!
    w.flying.push({
      snackId: snack.id,
      x0: tray.cx, y0: tray.cy - 18,
      x1: seat.x, y1: seat.y - 72,
      t: 0, dur: 0.24
    });

    // Streak & Fever multipliers!
    w.streak++;
    if (w.streak > w.bestStreak) w.bestStreak = w.streak;

    var feverStarted = false;
    var mult = w.feverT > 0 ? 3 : (w.streak >= 3 ? 2 : 1);
    if (w.feverT <= 0) {
      w.feverMeter += guest.vip ? 2 : 1;
      var need = Math.max(3, 5 - Math.min(2, w.up.fever));
      if (w.feverMeter >= need) {
        w.feverMeter = 0;
        w.feverT = w.feverMax;
        mult = 3;
        feverStarted = true;
        // Top up every waiting critter's patience on Fever ignition!
        for (var si = 0; si < w.seats.length; si++) {
          var og = w.seats[si].guest;
          if (og && og.state === 'wait') og.patience = Math.min(og.maxPatience, og.patience + 4.5);
        }
      }
    }

    var tipMul = 1 + (w.up.tips || 0) * 0.25;
    var baseCoins = (snack.price + decorBonus(w.decor)) * (guest.vip ? 2 : 1);
    var speedBonus = guest.patience / guest.maxPatience > 0.65 ? 4 : 0;
    var coins = Math.round((baseCoins + speedBonus) * tipMul * (mult === 3 ? 1.5 : (mult === 2 ? 1.25 : 1)));
    var pts = Math.round((100 + speedBonus * 10) * mult * (guest.vip ? 2 : 1));

    w.served++;
    w.score += pts;
    w.coinsEarned += coins;

    guest.state = 'happy';
    guest.happyT = 0.48;
    seat.cooldown = 0.52;

    evs.push({
      type: 'serve',
      seat: seatIdx,
      snackIdx: snackIdx,
      snackId: snack.id,
      vip: guest.vip,
      x: seat.x,
      y: seat.y - 60,
      coins: coins,
      pts: pts,
      streak: w.streak,
      mult: mult,
      feverStarted: feverStarted
    });
    if (feverStarted) {
      evs.push({ type: 'fever', x: D.W * 0.5, y: 200 });
    }

    // Immediate celebratory early finish if stage goal is smashed? Keep playing full 30s OR
    // auto-spawn briskly so kids can rack up 3-star Fever scores in the crisp 30s shift!
    // Wait: if they reach goal + 4 bonus serves, give a bonus star sparkle!
    return { ok: true, seat: seatIdx, coins: coins, pts: pts, mult: mult, feverStarted: feverStarted };
  }

  function finishStage(w, evs) {
    if (w.over) return;
    w.over = true;
    var goal = w.spec.goal;
    w.won = w.served >= goal;
    if (w.served >= Math.ceil(goal * 1.45)) w.stars = 3;
    else if (w.served >= Math.ceil(goal * 1.18)) w.stars = 2;
    else if (w.served >= goal) w.stars = 1;
    else w.stars = 0;

    var stageBonus = w.won ? (20 + w.stars * 12 + w.stage * 5) : 10;
    w.coinsEarned += stageBonus;

    w.result = {
      stage: w.stage,
      won: w.won,
      stars: w.stars,
      served: w.served,
      goal: goal,
      missed: w.missed,
      score: w.score,
      bestStreak: w.bestStreak,
      coins: w.coinsEarned,
      stageBonus: stageBonus
    };
    if (evs) evs.push({ type: 'stageEnd', result: w.result });
  }

  function step(w, dt) {
    dt = clamp(dt || 0, 0, 0.05);
    var evs = [];
    if (w.over) return evs;

    w.animTime += dt;
    w.chefJumpT = Math.max(0, w.chefJumpT - dt);

    for (var ti = 0; ti < 5; ti++) {
      w.trayBounce[ti] = Math.max(0, w.trayBounce[ti] - dt * 4.5);
      w.trayWrong[ti] = Math.max(0, w.trayWrong[ti] - dt);
    }

    for (var fi = w.flying.length - 1; fi >= 0; fi--) {
      w.flying[fi].t += dt;
      if (w.flying[fi].t >= w.flying[fi].dur) w.flying.splice(fi, 1);
    }

    // In live zero-title waitingStart, critters gently bob and smile — clock & patience pause until first click/key!
    if (w.waitingStart) {
      for (var wi = 0; wi < w.seats.length; wi++) {
        var wg = w.seats[wi].guest;
        if (wg) wg.animT += dt;
      }
      return evs;
    }

    w.time += dt;
    w.bannerT = Math.max(0, w.bannerT - dt);
    if (w.feverT > 0) w.feverT = Math.max(0, w.feverT - dt);

    // Helper cat auto-earns cozy bonus tips during shifts!
    if (w.up.helper > 0) {
      w.helperT -= dt;
      if (w.helperT <= 0) {
        w.helperT = Math.max(2.0, 5.2 - w.up.helper * 0.7);
        var hCoins = 4 * w.up.helper;
        w.coinsEarned += hCoins;
        evs.push({ type: 'helperTip', coins: hCoins, x: 1120, y: 420 });
      }
    }

    w.timeLeft = Math.max(0, w.timeLeft - dt);
    if (w.timeLeft <= 0) {
      finishStage(w, evs);
      return evs;
    }

    // Step seated critters
    var activeCount = 0;
    for (var i = 0; i < w.seats.length; i++) {
      var seat = w.seats[i];
      if (seat.cooldown > 0) seat.cooldown = Math.max(0, seat.cooldown - dt);
      var g = seat.guest;
      if (!g) continue;
      g.animT += dt;
      if (g.state === 'enter') {
        g.hopY = Math.max(0, g.hopY - dt * 360);
        if (g.hopY <= 0) g.state = 'wait';
        activeCount++;
      } else if (g.state === 'wait') {
        activeCount++;
        var drain = w.feverT > 0 ? 0.55 : 1.0;
        g.patience -= dt * drain;
        if (g.patience <= 0) {
          g.state = 'leave';
          g.happyT = 0.35;
          w.missed++;
          w.streak = 0;
          evs.push({ type: 'timeout', seat: i, x: seat.x, y: seat.y - 50 });
        }
      } else if (g.state === 'happy' || g.state === 'leave') {
        g.happyT -= dt;
        if (g.happyT <= 0) {
          seat.guest = null;
          seat.cooldown = g.state === 'happy' ? 0.32 : 0.65;
        }
      }
    }

    // Brisk, joyful customer spawning so there is NEVER dead waiting time!
    w.spawnT -= dt;
    var spawnPace = lerp(1.75, 0.85, w.dda) * (w.feverT > 0 ? 0.65 : 1.0);
    if (activeCount === 0 || (w.spawnT <= 0 && activeCount < w.seats.length)) {
      var openSeats = [];
      for (var s = 0; s < w.seats.length; s++) {
        if (!w.seats[s].guest && w.seats[s].cooldown <= 0) openSeats.push(s);
      }
      if (openSeats.length > 0) {
        var pick = openSeats[Math.floor(nextRng(w) * openSeats.length)];
        spawnGuest(w, pick, null, evs);
        w.spawnT = activeCount < 1 ? 0.45 : spawnPace;
      }
    }

    return evs;
  }

  function defaultSave() {
    return {
      v: D.SAVE_VERSION,
      coins: 0,
      stage: 1,
      bestStage: 1,
      bestScore: 0,
      up: { patience: 0, tips: 0, fever: 0, helper: 0 },
      decor: {},
      stats: { earned: 0, served: 0, play: 0 },
      rate: 0,
      last: 0,
      tut: 0,
      pendingOffline: 0
    };
  }

  function loadSave(raw) {
    var d = defaultSave();
    if (!raw || typeof raw !== 'object') return d;
    // Gracefully accept both legacy v:1 saves (including sports-regression fixtures!) and v:2 saves
    if (raw.v !== 1 && raw.v !== D.SAVE_VERSION) return d;
    d.coins = Math.max(0, Number(raw.coins) || 0);
    d.stage = Math.max(1, (raw.stage | 0) || 1);
    d.bestStage = Math.max(d.stage, (raw.bestStage | 0) || (raw.lvl | 0) || 1);
    d.bestScore = Math.max(0, raw.bestScore | 0);
    d.rate = Math.max(0, Number(raw.rate) || 0);
    d.last = Math.max(0, Number(raw.last) || 0);
    d.tut = Math.max(0, raw.tut | 0);
    d.pendingOffline = Math.max(0, Math.floor(Number(raw.pendingOffline) || 0));
    if (raw.stats && typeof raw.stats === 'object') {
      d.stats.earned = Math.max(0, Number(raw.stats.earned) || 0);
      d.stats.served = Math.max(0, raw.stats.served | 0);
      d.stats.play = Math.max(0, Number(raw.stats.play) || 0);
    }
    if (raw.up && typeof raw.up === 'object') {
      for (var i = 0; i < D.UPGRADES.length; i++) {
        var uid = D.UPGRADES[i].id;
        d.up[uid] = clamp(raw.up[uid] | 0, 0, D.UPGRADES[i].costs.length);
      }
    }
    if (raw.decor && typeof raw.decor === 'object') {
      for (var j = 0; j < D.DECORS.length; j++) {
        var did = D.DECORS[j].id;
        if (raw.decor[did]) d.decor[did] = true;
      }
    }
    return d;
  }

  function loadMeta(raw) {
    var m = { hat: 'none', maxLvl: 1, best: 0 };
    if (!raw || typeof raw !== 'object') return m;
    var validHat = false;
    for (var i = 0; i < D.HATS.length; i++) if (D.HATS[i].id === raw.hat) validHat = true;
    m.hat = validHat ? raw.hat : 'none';
    m.maxLvl = Math.max(1, (raw.maxLvl | 0) || 1);
    m.best = Math.max(0, Number(raw.best) || 0);
    return m;
  }

  function buyUpgrade(save, id) {
    var def = null;
    for (var i = 0; i < D.UPGRADES.length; i++) if (D.UPGRADES[i].id === id) { def = D.UPGRADES[i]; break; }
    if (!def) return 'invalid';
    var lvl = save.up[id] | 0;
    if (lvl >= def.costs.length) return 'max';
    var cost = def.costs[lvl];
    if (save.coins < cost) return 'poor';
    save.coins -= cost;
    save.up[id] = lvl + 1;
    if (id === 'helper') save.rate = Math.max(save.rate, 2 + save.up.helper * 2);
    return 'buy';
  }

  function buyDecor(save, id) {
    var def = null;
    for (var i = 0; i < D.DECORS.length; i++) if (D.DECORS[i].id === id) { def = D.DECORS[i]; break; }
    if (!def) return 'invalid';
    if (save.decor[id]) return 'owned';
    if (save.coins < def.cost) return 'poor';
    save.coins -= def.cost;
    save.decor[id] = true;
    return 'buy';
  }

  function offlineEarnings(save, nowMs) {
    if (!save.last || save.rate <= 0) return 0;
    var el = (nowMs - save.last) / 1000;
    if (el < 60) return 0;
    var hasHelper = (save.up && save.up.helper > 0);
    var amt = Math.floor(Math.min(el, 3600) * save.rate * (hasHelper ? 0.4 : 0.12));
    return amt >= 5 ? amt : 0;
  }

  function applyResult(save, meta, res) {
    save.coins += res.coins;
    save.stats.earned += res.coins;
    save.stats.served += res.served;
    if (res.score > save.bestScore) save.bestScore = res.score;
    if (res.won) {
      save.stage = res.stage + 1;
      if (save.stage > save.bestStage) save.bestStage = save.stage;
      if (meta && save.bestStage > meta.maxLvl) meta.maxLvl = save.bestStage;
    }
    if (save.up.helper > 0) save.rate = Math.max(save.rate, 2 + save.up.helper * 2);
    return save;
  }

  function publicState(w, mode, save) {
    return {
      mode: mode,
      screen: mode,
      phase: w.over ? 'over' : (w.waitingStart ? 'ready' : mode),
      paused: mode === 'pause' || mode === 'confirm',
      waitingStart: w.waitingStart,
      stage: w.stage,
      time: +w.time.toFixed(3),
      timeLeft: +w.timeLeft.toFixed(2),
      served: w.served,
      goal: w.spec.goal,
      missed: w.missed,
      score: w.score,
      streak: w.streak,
      fever: w.feverT > 0,
      feverT: +w.feverT.toFixed(2),
      actions: w.actions,
      cursor: w.cursor,
      coins: save ? Math.floor(save.coins) : 0,
      coinsEarned: w.coinsEarned,
      earned: save ? Math.floor(save.stats.earned) : 0,
      play: save ? Math.round(save.stats.play) : 0,
      won: w.won,
      stars: w.stars,
      seats: w.seats.map(function (s) {
        return s.guest ? { seat: s.idx, sp: s.guest.sp, snack: s.guest.snackId, snackIdx: s.guest.snackIdx, vip: s.guest.vip, state: s.guest.state, pat: +(s.guest.patience / s.guest.maxPatience).toFixed(2) } : null;
      })
    };
  }

  return {
    snackById: snackById,
    decorBonus: decorBonus,
    create: create,
    moveCursor: moveCursor,
    serveSnack: serveSnack,
    step: step,
    defaultSave: defaultSave,
    loadSave: loadSave,
    loadMeta: loadMeta,
    buyUpgrade: buyUpgrade,
    buyDecor: buyDecor,
    offlineEarnings: offlineEarnings,
    applyResult: applyResult,
    publicState: publicState
  };
});

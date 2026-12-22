/* A beach volley and a kitchen duel share a 3D ball and two half courts.
 * The kitchen has no net. Its rotating spoons aim along the counter. */
Kit.rally = (api, kitchen) => {
  const { s, D, axis, p, clamp, rand, sound, pop, finish, label } = api;
  const duo = s.players === 2;
  const pair = (s.team = [-1, 1].map((side) => ({ side, x: side * 4, z: 0, y: 0, vy: 0, swing: 0, points: 0 })));
  const tap = i => jump(pair[i]);
  const padX = i => i ? 870 : 90;
  const drag = duo && !kitchen && Kit.arenaTouch(api, (i, x, y) => {
    if (Math.abs(x - padX(i)) > 86 || y < 426) return false;
    tap(i);
    return true;
  }, tap);
  const hint = globalThis.matchMedia?.('(pointer: coarse)').matches
    ? kitchen ? 'انقر على نصفك لقلب الوجبة' : 'اسحب في نصفك وانقر للقفز'
    : s.help;
  s.announcement = (duo ? hint : s.help) + '، أول من يسجّل 5 يفوز';
  s.status = '0 - 0';
  const b = (s.ball = {});
  s.flips = s.returns = s.smashes = 0;
  let steering = false, carry = 0, moveX = 0, moveZ = 0;
  function stop() {
    steering = false;
    carry = moveX = moveZ = 0;
  }
  s.noHint = true;
  let wait = 0, lastSide, rally;
  function serve(side) {
    const spread = s.elapsed && !duo ? s.difficulty : 0;
    Object.assign(b, {
      x: side * (3.93 + (spread ? spread * rand(-0.76, 1.14) : 0)), y: 4.54,
      z: spread ? spread * rand(-2.32, 2.32) : 0, vx: 0, vy: 0, vz: 0
    });
    lastSide = rally = 0;
    wait = 0.76 + (spread ? spread * rand(-0.19, 0.24) : 0);
  }
  serve(-1);
  function ready(a) {
    return lastSide !== a.side && b.x * a.side > 0 && b.vy < 0 && b.y <= 3.85 - 0.29 * s.difficulty && b.y >= 1.93 && !a.y;
  }
  function jump(a) {
    // A swing is committed at takeoff. Repeated taps in mid-air must
    // not extend the hit window until the next landing.
    if (a.y || a.vy) return;
    a.timed = ready(a);
    a.swing = 0.41;
    a.vy = 6.24;
    s.flips++;
    sound.jump(0.73);
  }
  function step(dt) {
    if (wait > 0) wait -= dt;
    else {
      b.x += b.vx * dt;
      b.z += b.vz * dt;
      b.vy -= 13 * dt;
      b.y += b.vy * dt;
      if (Math.abs(b.z) > 3.29) {
        b.z = Math.sign(b.z) * 3.29;
        b.vz *= -1;
      }
      if (!kitchen && Math.abs(b.x) < 0.31 && b.y < 2.06) {
        b.vx = -b.vx * 0.6;
        b.x = Math.sign(b.vx) * 0.319;
      }
    }
    for (const [i, a] of pair.entries()) {
      const bot = i && !duo;
      const speed = bot ? 2.51 + s.level * 0.41 : 6;
      let dx, dz;
      if (bot || kitchen) {
        dx = clamp(b.x - a.x, -1, 1);
        dz = clamp(b.z - a.z, -1, 1);
      } else {
        const dir = drag ? drag.axis(i, false) : axis(i, !duo);
        dx = clamp(dir.x, -1, 1);
        dz = clamp(dir.y, -1, 1);
        if (!i && !duo) {
          if (dx || dz) stop();
          if (steering) {
            const q = D.pick(p.x, p.y);
            moveX = clamp((q.x - a.x) * 2, -1, 1);
            moveZ = clamp((q.z - a.z) * 2, -1, 1);
          }
          // Releasing a moving finger jumps. Carry the takeoff velocity
          // through contact, just like holding a direction on the keyboard.
          if (steering || carry > 0) {
            dx = moveX;
            dz = moveZ;
            carry = Math.max(0, carry - dt);
          }
        }
      }
      a.x = a.side * clamp(a.x * a.side + dt * dx * speed * a.side, 1, 6.68);
      a.z = clamp(a.z + dt * dz * speed, -3.1, 3.1);
      a.y = Math.max(0, a.y + a.vy * dt);
      a.vy = a.y ? a.vy - dt * 14 : 0;
      a.swing = Math.max(0, a.swing - dt);
      if (bot && b.x > 0 && b.y < 2.95 && b.vy < 0 && !a.y && Math.abs(a.x - b.x) < 1.64) jump(a);
      // The first three beach stages allow a passive bump on descent.
      // Later stages require an active swing in the air, or feet on sand.
      const bump = !kitchen && (!a.y || s.level <= 3);
      if (
        a.side !== lastSide && a.side * b.x > 0 &&
        b.vy < 0 &&
        b.y < a.y + 1.69 &&
        Math.hypot(a.x - b.x, a.z - b.z) < 1.51 &&
        (a.swing > 0 || bump)
      ) {
        lastSide = a.side;
        rally++;
        b.y = a.y + 1.79;
        // Long rallies get faster and flatter, leaving less time to recover.
        const pressure = Math.min(2.25, Math.max(0, rally - 2) * 0.46);
        b.vy = (a.swing ? 8.41 : 8.24) - pressure;
        // Contact on the rising swing drives a deeper shot. Limit its
        // range so a clean strike from near the middle still lands in.
        const smash = !bot && a.timed && a.swing > 0;
        const flight = (b.vy + Math.sqrt(b.vy * b.vy + 26 * (b.y - 0.43))) / 13;
        // Early swings meet the ball with less forward power. A mistimed
        // jump still blocks, but gives the opponent a chance to recover.
        const block = !kitchen && s.level > 3 && !bot && a.swing && !a.timed;
        const speed = (smash ? 8.74 : block ? 6 : a.swing ? 7.33 : 4.8) + pressure * 1.91;
        b.vx = -a.side * Math.min(speed, (7.23 + Math.abs(b.x)) / flight);
        if (smash) {
          s.smashes++;
          pop(480, 447, 'ضربة قوية!');
        }
        b.vz = clamp((b.z - a.z) * 1.7 + rand(-1, 1), -2.41, 2.41);
        sound.impact(0.68);
        if (duo || !i) {
          s.score += 5;
          s.returns++;
        }
      }
    }
    if (b.y < 0.43 || Math.abs(b.x) > 7.54) {
      const i = b.x < 0 ? 1 : 0;
      pair[i].points++;
      pop(480, 210, 'نقطة!');
      sound.chime(1);
      if (duo || !i) s.score += 50;
      else s.errors++;
      s.status = pair[0].points + ' - ' + pair[1].points;
      s.announcement = (duo ? 'نقطة للاعب ' + (i + 1) : i ? 'نقطة للمنافس' : 'نقطة لك') +
        '، النتيجة ' + pair[0].points + ' مقابل ' + pair[1].points;
      if (pair[i].points === 5) return finish(duo || !i, duo ? 'فاز اللاعب ' + (i + 1) + '!' : i ? 'فاز المنافس' : 'فزت!');
      serve(i ? -1 : 1);
    }
  }
  const flat = -Math.PI / 2, white = '#fffbe3', red = '#f9454e', blue = '#356de2';
  // The camera is fixed. The uncovered area is entirely tile or sand.
  const backdrop = new THREE.Color(kitchen ? '#5ac7cb' : '#fff9bb');
  const face = D.panel;
  function kitchenSet() {
    // Teal tiles, a striped awning and the two condiment trays frame the
    // empty centre of the backsplash, where the food is in flight.
    for (let j = -11; j <= 11; j++) {
      face(j * 1.3, 3.82, -9.84, 0.068, 9, 1, '#adf3ee');
      D.box(j * 1.3, 4.1, -9.4, 1.3, j % 2 ? 1.4 : 1.21, 1.14, j % 2 ? red : white);
    }
    for (let j = 0; j <= 5; j++) face(0, j * 1.3, -9.85, 32, 0.067, 1, '#adf3ee');
    D.box(0, -0.27, -9.47, 38, 0.53, 0.4, white);
    for (const side of [-1, 1]) {
      D.box(side * 8.31, -0.31, -6.04, 4.56, 0.38, 2.08, red);
      for (let j = -1; j <= 1; j++) {
        const x = side * (8.31 + 1.32 * j), h = j ? 1.62 : 2.16;
        const col = j < 0 ? '#ff405d' : j > 0 ? '#984bc5' : '#ff9d15';
        D.cyl(x, h / 2 - 0.19, -6.04, 1.19, h, 1.19, col);
        D.cyl(x, h - 0.14, -6.04, 1.26, 0.21, 1.26, white);
        D.star(x, h / 2 - 0.19, -5.42, 0.92, 0.92, 0.12, white);
      }
    }
    for (let j = -6; j <= 5; j++) face(0, -0.47, j * 1.58, 38, 0.038, 1, '#d68b65', 0, 0, flat);
    face(0, -0.48, 0, 48, 22, 1, '#ffcd90', 0, 0, flat);
  }
  function beachSet() {
    for (const side of [-1, 1]) {
      const x = side * 9.51;
      D.cyl(x, 0.89, -4.58, 0.15, 3.06, 0.15, '#c57540');
      D.cone(x, 2.33, -4.58, 4.53, 1.53, 4.53, side > 0 ? blue : red);
      D.cone(x, 2.66, -4.58, 3.11, 1.04, 3.11, white);
      D.cone(x, 2.93, -4.58, 1.73, 0.58, 1.73, side > 0 ? blue : red);
      D.ball(x, 3.16, -4.58, 0.36, 0.36, 0.36, '#ffbc2e');
      for (let i = -2; i <= 2; i++) {
        face(x + 0.61 * i, -0.46, -2.66, 0.62, 2.66, 1, i % 2 ? white : '#fb5c79', 0, 0, flat);
      }
    }
    // Horizontal strips of foam meet the beach behind the playable sand.
    for (let j = 0; j < 23; j++) {
      face(j * 2 - 22, -0.51, -7.52 + 0.27 * Math.sin(j * 2.27), 2.22, 0.63, 1, white, 0, 0, flat);
      face(j * 7 % 31 - 15, -0.53, -9 - j * 3 % 13, 1.83, 0.18, 1, '#adffff', 0, 0, flat);
    }
    face(0, -0.55, -10, 64, 5, 1, '#23d6dc', 0, 0, flat);
    face(0, -0.56, -21.2, 80, 17.5, 1, '#1993d8', 0, 0, flat);
    face(0, 5.4, -30, 94, 14, 1, '#74d4ff');
  }
  function court() {
    D.box(0, -0.23, 0, 15.29, 0.46, 7.62, kitchen ? '#eeaa61' : '#ffd076');
    for (const i of [-1, 1]) {
      const color = i < 0 ? red : blue;
      face(0, 0.044, i * 3.56, 14.99, 0.15, 1, white, 0, 0, flat);
      face(7.43 * i, 0.044, 0, 0.15, 7.21, 1, white, 0, 0, flat);
      D.box(i * 3.82, -0.23, 3.82, 7.63, 0.46, 0.11, color);
      if (!kitchen) D.cyl(0, 1.04, i * 3.51, 0.17, 2.29, 0.17, red);
    }
    if (kitchen) {
      for (let i = -5; i <= 5; i++) face(0, 0.023, i * 0.63, 0.1, 0.36, 1, white, 0, 0, flat);
      kitchenSet();
    } else {
      D.box(0, 1.64, 0, 0.16, 0.15, 7.06, white);
      for (let i = 0; i < 4; i++) D.box(0, 0.37 + i * 0.317, 0, 0.043, 0.044, 7.02, '#476098');
      for (let i = -7; i <= 7; i++) D.box(0, 1, i * 0.44, 0.046, 1.32, 0.049, '#476098');
      beachSet();
    }
  }
  return {
    step,
    touch: !duo ? undefined : kitchen ? (type, id, x) => {
      if (type === 'pointerdown') tap(x >= 480 ? 1 : 0);
    } : drag.touch,
    key(k) {
      if (k === 'Space' || (kitchen && (k === 'KeyW' || (!duo && k === 'ArrowUp')))) jump(pair[0]);
      if (duo && (k === 'Enter' || (kitchen && k === 'ArrowUp'))) jump(pair[1]);
    },
    down(x) {
      if (!kitchen && !duo) {
        stop();
        steering = true;
      } else tap(duo && x >= 480 ? 1 : 0);
    },
    up() {
      if (!steering) return;
      steering = false;
      carry = 0.19;
      jump(pair[0]);
    },
    reset() {
      stop();
      if (drag) drag.reset();
    },
    draw() {
      D.eye(kitchen ? 0 : 2.65, 8.48, 13.98, 0, 1.55, 0, 42);
      D.scenery(court, court, backdrop);
      if (!kitchen) for (const i of [-1, 1]) D.shadow(i * 9.51, -4.58, 5.54, -0.48, 4.4);
      for (const a of pair) {
        D.shadow(a.x, a.z, 2.6);
        D.toy(
          kitchen ? 'chef' : 'crab',
          a.x,
          0.72 + a.y,
          a.z,
          1.65,
          -a.side * 0.62,
          a.swing * 8,
          a.side > 0 ? '#5771ed' : undefined,
          a.side * a.swing
        );
        if (kitchen) {
          const x = a.x - a.side * (1.42 - a.swing),
            y = a.y + 0.62 + a.swing * 4;
          D.rod(a.x, a.y + 0.66, a.z, x, y, a.z, 0.14, '#3468d7');
          D.ball(x, y, a.z, 1.09, 0.27, 1.01, '#97b2ec');
        }
      }
      const size = clamp(s.tipSize || 20, 20, 27);
      const strike = ready(pair[0]) || (duo && ready(pair[1]));
      D.shadow(b.x, b.z, 1.68);
      const diameter = strike ? 2.67 : 1.82;
      D.ring(b.x, 0.073, b.z, diameter, diameter, 0.29, strike ? '#31eb77' : '#713aa7', 0, 0, flat);
      D.toy(kitchen ? 'burger' : 'ball', b.x, b.y, b.z, 1.07, b.x, 0, undefined, b.z * 0.63);
      if (strike) label(kitchen ? 'اقلب الآن!' : 'اقفز الآن!', 480, 454, Math.max(size, 23), '#92ff85');
      else if (s.elapsed < 3 && !s.smashes) label('أول من يسجّل 5 يفوز', 480, 454, size);
      if (duo && s.elapsed < 5) label(hint, 480, 509, size);
      if (drag) for (const i of [0, 1]) {
        const tint = i ? '#94dfff' : '#ff9595';
        label('قفز ' + (i + 1), padX(i), 486, 30, pair[i].y ? white : tint, 144);
        drag.draw(i, tint);
      }
    }
  };
};

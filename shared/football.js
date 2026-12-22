// Cut the corners off an icosahedron. Each face gives one white hexagon
// and a triangle of each adjacent pentagon. Round the panels and use radial
// normals so that highlights stay continuous as the ball rotates.
Kit.footballModel = (T) => {
  const points = [new T.Vector3(0, 1, 0), new T.Vector3(0, -1, 0)];
  for (let i = 0; i < 10; i++) {
    const a = Math.PI * i / 5;
    points.push(new T.Vector3(2 * Math.sin(a), i % 2 ? -1 : 1, 2 * Math.cos(a)).normalize());
  }
  const white = [], navy = [];
  function panel(center, a, b, vertices) {
    const mid = a.clone().add(b);
    for (const v of [center, a, mid, center, mid, b]) {
      const n = v.clone().normalize();
      vertices.push(n.x, n.y, n.z);
    }
  }
  const cut = (a, b) => a.clone().lerp(b, 1 / 3);
  for (let i = 0; i < 12; i++)
    for (let j = i + 1; j < 12; j++)
      for (let k = j + 1; k < 12; k++) {
        const a = points[i];
        let b = points[j], c = points[k];
        if (a.dot(b) < 0.4 || a.dot(c) < 0.4 || b.dot(c) < 0.4) continue;
        if (a.dot(b.clone().cross(c)) < 0) [b, c] = [c, b];
        const center = a.clone().add(b).add(c);
        for (const [p, q, r] of [[a, b, c], [b, c, a], [c, a, b]]) {
          const left = cut(p, r), right = cut(p, q);
          panel(p, right, left, navy);
          panel(center, left, right, white);
          panel(center, right, cut(q, p), white);
        }
      }
  function shell(normals) {
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(normals.map(n => n / 2), 3));
    geometry.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
    return geometry;
  }
  return [[shell(white), '#fffdf1'], [shell(navy), '#191536']];
};

/* Ball flight in metres, including a lateral bend about the shot line.
 * The keeper's reach is evaluated at the actual goal plane. */
Kit.football = ({ D, s, axis, clamp, rand, dist, hurt, gain, sound, finish, pop, bar, box, oval, label, reduced }, free) => {
  const duo = s.players > 1,
    tally = [0, 0],
    goal = free || duo ? 3 : 4;
  s.goal = goal;
  if (duo) s.status = tally.join(' - ');
  s.life = duo ? 0 : 4;
  s.x = 0;
  s.y = 2.25;
  s.shots = 0;
  s.charge = 0;
  s.noHint = true;
  s.defence = false;
  s.outcome = '';
  let turn = 0,
    flight = 0,
    charging = false,
    rest = 0,
    defend = false,
    runup = 0,
    lean = 0;
  let endX,
    endY,
    keeperX = 0,
    keeperY = 1.19,
    arc = 0,
    dive = 0,
    power = 0;
  const radius = 0.417, greenStart = 0.52, greenEnd = 0.90;
  const meter = () => free ? s.charge : (Math.sin(s.elapsed * 3.1) + 1) / 2;
  const precise = value => value >= greenStart && value <= greenEnd;
  let shownAt = -1, shownPower, readyX, readyY;
  const keyboardDuel = duo && !globalThis.matchMedia?.('(pointer: coarse)').matches;
  const kick = keyboardDuel ? (free ? 'صوّب بـ WASD وأفلت المسافة عند الأخضر' : 'صوّب بـ WASD واضغط المسافة عند الأخضر') :
    free ? 'اضغط مطوّلًا وأفلت عند الأخضر' : 'سدّد عند الأخضر';
  const prompt = () => defend ? 'وجّه الحارس نحو الدائرة واضغط للتصدّي' :
    turn ? 'اللاعب 2 · اختر مكان التصدّي' : (duo ? 'اللاعب 1 · ' : '') + kick;
  const zone = (x, y) => (y > 2.65 ? 'أعلى' : y < 1.5 ? 'أسفل' : 'وسط') +
    (x < -1.45 ? ' اليسار' : x > 1.45 ? ' اليمين' : ' المرمى');
  const outcomes = { wall: 'الحائط', save: 'تصدٍّ', goal: 'هدف', out: 'خارج المرمى' };
  function announce() {
    const score = duo ? 'الهدّاف ' + tally[0] + '، الحارس ' + tally[1] : s.done + ' من ' + goal;
    const result = outcomes[s.outcome];
    // Only the solo keeper gets to know the incoming shot.
    s.announcement = (result || (flight ? 'تسديدة' : prompt() + (defend ? '، الهدف ' + zone(endX, endY) : '') +
      '، المؤشّر ' + zone(s.x, s.y))) + '، ' + score;
  }
  announce();
  const ball = { x: 0, y: radius, z: 6 };
  let spin = 0, rebound;
  // First contact is at the near face of the players, one ball radius
  // before the defenders' shirts. Sample this plane even on a slow frame.
  const wallTime = (6 - 0.34 - radius) / 12;
  function position(t) {
    const curve = 4 * t * (1 - t);
    ball.x = endX * t + arc * curve;
    ball.y = Math.max(radius, radius + (endY - radius) * t + curve * (free ? 0.55 + 1.65 * power : 0.84));
    ball.z = 6 - 12 * t;
    spin = -t * 10;
  }
  const keeper = () => Math.sin(s.elapsed * (0.81 + 0.12 * s.level)) * 2.45;
  function aim(x, y) {
    const q = D.pick(x, y, -6, true);
    s.x = clamp(q.x, -4.3, 4.3);
    s.y = clamp(q.y, 0.44, 3.85);
  }
  function shoot() {
    if (flight || rest || defend) return;
    if (duo && turn === 1) return;
    // Honour the marker the player actually saw between simulation steps.
    power = s.elapsed - shownAt < 0.09 ? shownPower : meter();
    shownAt = -1;
    const exact = precise(power);
    endX = s.x + (exact ? 0 : rand(-0.59, 0.59));
    endY = s.y + (exact ? 0 : rand(-0.51, 0.51));
    arc = free ? clamp(endX / 2, -1, 1) * (0.15 + 1.65 * power) : 0;
    lean = keeperX;
    if (duo) {
      turn = 1;
      s.defence = true;
      keeperX = 0;
      s.charge = 0;
      s.x = 0;
      s.y = 1.5;
    } else launch();
    charging = false;
  }
  function launch() {
    flight = 0.001;
    s.shots++;
    sound.impact(0.9);
  }
  function press() {
    if (rest || flight) return;
    if (defend) {
      dive = 1;
      runup = 0;
      return;
    }
    if (duo && turn === 1) {
      launch();
      return;
    }
    if (free) {
      shownAt = -1;
      charging = true;
      s.charge = 0.02;
    } else shoot();
  }
  function release() {
    if (charging) shoot();
  }
  function step(dt) {
    if (rest) {
      rest = Math.max(0, rest - dt);
      const t = 1 - rest;
      const blocked = s.outcome === 'wall' || s.outcome === 'save';
      // A blocked kick comes back onto the grass. A goal settles against
      // the net. Let the ball bounce once before the next kick.
      const drop = Math.sqrt((rebound.y - radius) / 6);
      const bounce = t - drop;
      ball.y = t < drop ? rebound.y - 6 * t * t : radius + Math.max(0, bounce * (5 * drop - 6 * bounce));
      ball.z = rebound.z + (blocked ? 3.6 * t : s.outcome === 'goal' ? -Math.min(1, t * 7) : -5 * t);
      spin += dt * (blocked ? 5 : -3);
      if (!rest) {
        Object.assign(ball, { x: 0, y: radius, z: 6 });
        spin = 0;
        s.outcome = '';
        s.x = 0;
        s.y = 1.88;
        s.charge = 0;
        dive = 0;
        if (!free && !duo) defend = !defend;
        runup = defend ? 2.35 : 0;
        if (defend) {
          endX = rand(-4.02, 4.02);
          endY = rand(0.75, 3.34);
          arc = 0;
        }
        turn = 0;
        s.defence = defend;
        keeperY = 1.19;
        keeperX = defend ? 0 : keeper();
      }
      return;
    }
    if (!flight) {
      const a = axis(turn, !duo);
      s.x = clamp(s.x + dt * a.x * 6.51, -4.3, 4.3);
      s.y = clamp(s.y - dt * a.y * 4.92, 0.44, 3.85);
      if (charging) s.charge = (s.charge + dt * 0.92) % 1;
      keeperX = defend || turn === 1 ? 0 : keeper();
      keeperY = 1.19;
      if (defend && (runup -= dt) <= 0) launch();
      return;
    }
    const previous = flight;
    flight = Math.min(1, flight + dt * (free ? 1.28 : 1.13));
    const t = flight;
    if (free && previous < wallTime && t >= wallTime) {
      position(wallTime);
      if (Math.abs(ball.x) <= 1.84 + radius && ball.y <= 2.25 + radius) {
        resolve(true);
        return;
      }
    }
    position(t);
    if (duo || defend) {
      keeperX = s.x * t;
      keeperY = Math.max(1.07, 1.19 + (s.y - 1.19) * t);
    } else {
      const catchUp = clamp((t - 0.47) * 1.9, 0, 1);
      keeperX = lean + clamp(endX - lean, -1.2, 1.2) * catchUp;
      keeperY = 1.19 + clamp(endY - 1.19, 0, 0.84) * catchUp;
    }
    if (t === 1) resolve(false);
  }
  function resolve(wall) {
    const onTarget = Math.abs(endX) <= 4.54 && endY < 4.04 && endY > 0;
    const saved = !wall && onTarget &&
      dist(keeperX, keeperY, endX, endY) < (duo || defend ? 1.88 + dive * 0.2 : 1.12 + 0.07 * s.level);
    const goalIn = !wall && !saved && onTarget;
    s.outcome = wall ? 'wall' : saved ? 'save' : goalIn ? 'goal' : 'out';
    rebound = { y: ball.y, z: ball.z };
    flight = 0;
    rest = 1;
    if (duo) {
      const winner = goalIn ? 0 : 1;
      tally[winner]++;
      s.status = tally.join(' - ');
      s.score += 10;
      sound.chime(2);
      pop(480, 258, goalIn ? 'هدف!' : wall ? 'الحائط!' : saved ? 'تصدٍّ!' : 'خارج المرمى!');
      if (tally[winner] >= 3) finish(true, winner ? 'فاز الحارس!' : 'فاز الهدّاف!');
    } else if (goalIn !== defend) {
      gain(480, 219, 1, defend ? 20 : Math.abs(endX) > 3 ? 30 : 15);
      pop(480, 284, defend ? 'تصدٍّ!' : 'هدف!');
    } else hurt(480, 268, defend ? 'هدف للخصم!' : wall ? 'الحائط!' : saved ? 'تصدٍّ!' : 'خارج المرمى!');
  }
  const sky = new THREE.Color('#50baff');
  function field() {
    Kit.stands(D.box);
    // The stands hide the lower sky. Keep just the banks above the flags.
    for (const [x, y, z] of [[-23, 9, -26], [-9, 10, -32], [11, 8, -28], [26, 10, -30]]) {
      D.hill(x, y, z, 9, 2.4, 3, '#fff');
      D.hill(x + 0.6, y + 0.8, z, 5, 3, 3.1, '#fff');
    }
    // This camera sees only the top of the pitch, bounded by the stands.
    // Adjacent strips meet edge to edge instead of shading the turf twice.
    for (let j = -14; j <= 14; j++)
      D.panel(1.5 * j, 0, -1, j % 2 ? 1.55 : 1.45, 24, 1,
        j % 2 ? '#5ed140' : '#72dc53', 0, 0, -Math.PI / 2);
    for (let j = -9; j <= 9; j++) D.panel(j * 0.5, 2.07, -7.4, 0.061, 4.16, 1, '#ddf6ff');
    for (let j = 0; j <= 9; j++) D.panel(0, j * 0.46, -7.39, 9.2, 0.06, 1, '#fff');
    for (const i of [-1, 1]) {
      D.cyl(i * 4.72, 2.14, -6, 0.21, 4.26, 0.21, '#fff');
      D.panel(i * 7, 0.031, -3, 0.075, 6, 1, '#fff', 0, 0, -Math.PI / 2);
    }
    D.box(0, 4.24, -6, 9.61, 0.21, 0.22, '#fff');
    D.panel(0, 0.036, 0, 14, 0.12, 1, '#fff', 0, 0, -Math.PI / 2);
    D.panel(0, 0.037, -6, 28, 0.13, 1, '#fff', 0, 0, -Math.PI / 2);
    for (const side of [-1, 1]) {
      // Tension lines connect the goal mouth with the back of the net.
      for (let j = 0; j <= 9; j++)
        D.box(side * 4.62, 0.46 * j, -6.7, 0.05, 0.048, 1.44, '#d5f4ff');
      D.box(side * 4.62, 2.07, -7.42, 0.065, 4.17, 0.065, '#fff');
      for (let i = 0; i <= 8; i++)
        D.box(side * (i * 0.5 + 0.25), 4.14, -6.7, 0.05, 0.048, 1.4, '#d5f4ff');
      // Reuse the stand material so switching from the title to the pitch
      // can draw the floodlights without initializing another GPU program.
      const x = side * 9.65;
      D.box(x, 3, -15, 0.24, 6, 0.28, '#34446a');
      D.box(x, 6, -14.87, 3.54, 1.65, 0.36, '#233262');
      for (let i = -2; i <= 2; i++)
        for (const row of [-1, 1])
          D.box(x + i * 0.66, 6 + row * 0.37, -14.62, 0.53, 0.56, 0.09, '#fffed5');
      for (let i = 0; i < 3; i++) {
        const goalSide = side * (6.2 + i * 4.9);
        D.box(goalSide, 5.85, -18, 0.085, 2.1, 0.09, '#f7f7ff');
        D.box(goalSide + 0.67 * side, 6.55, -18, 1.35, 0.75, 0.085, side > 0 ? '#ff2862' : '#1585f6');
        D.box(goalSide + 0.67 * side, 6.53, -17.94, 1.35, 0.14, 0.035, '#fff');
      }
    }
  }
  return {
    step,
    resting() {
      return reduced() && turn && !flight && !rest && readyX === s.x && readyY === s.y;
    },
    move(x, y) {
      if (!flight && !rest && (!duo || charging)) aim(x, y);
    },
    down(x, y) {
      if (flight || rest) return;
      aim(x, y);
      press();
    },
    up: release,
    key(k) {
      if (k === (turn ? 'Enter' : 'Space') || (!duo && k === 'Enter')) press();
    },
    release(k) {
      if (k === 'Space' || (k === 'Enter' && !duo)) release();
    },
    reset() {
      if (charging) s.charge = 0;
      charging = false;
      shownAt = -1;
    },
    draw() {
      announce();
      readyX = turn ? s.x : null;
      readyY = s.y;
      D.eye(0, 6.15, 16.1, 0, 0.68, -3.49, 41);
      D.scenery('football', field, sky);
      if (free)
        for (let i = -1; i <= 1; i++) {
          D.toy('striker', i * 1.14, 1.09, 0, 2.14, 0, reduced() ? 0 : s.elapsed * 2);
          D.shadow(i * 1.14, 0, 2.2);
        }
      D.toy('keeper', keeperX, keeperY, -5.61, 2.37, 0, 0, null, -keeperX * 0.19);
      D.shadow(keeperX, -5.61, 3);
      D.toy('football', ball.x, ball.y, ball.z, 2 * radius, spin * 0.33, 0, null, 0, spin + 0.38);
      D.shadow(ball.x, ball.z, 1.62);
      if (!flight && !rest) {
        const [x, y] = D.project(s.x, s.y, -6);
        label(prompt(), 480, 83, Math.max(20, s.tipSize || 0), turn || defend ? '#abeaff' : duo ? '#ffdf6b' : '#fff');
        if (defend) {
          D.toy('target', endX, endY, -5.52, 1.01);
          bar(351, 497, 258, runup / 2.35, runup < 0.6 ? '#ff647f' : '#52d9ff', 22);
        } else if (turn) label(keyboardDuel ? 'استخدم الأسهم و Enter' : 'المس المرمى للتصدّي', 480, 501, Math.max(21, s.tipSize || 0));
        oval(x, y, 19, 19, null, '#2d123d', 7);
        oval(x, y, 19, 19, null, '#fff', 4);
        oval(x, y, 5, 5, '#ff3968');
        if (!defend && !turn) {
          const charge = meter();
          shownPower = charge;
          shownAt = s.elapsed;
          bar(351, 497, 258, charge, '#ffb726', 22);
          box(354 + 252 * greenStart, 500, 252 * (greenEnd - greenStart), 16, '#4bea54', 8, null);
          const sweet = precise(charge);
          oval(354 + 252 * charge, 508, sweet ? 12 : 8, 14, '#fff', '#221042', 3);
          if (sweet) label(free ? 'أفلت!' : 'سدّد!', 676, 506, 22, '#adff90');
        }
      }
    }
  };
};

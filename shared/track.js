/* Forward-scrolling courses. Distance and the lateral offset are in metres.
 * Both racers share the course. Light mode can follow a close pair together. */
Kit.trackRace = ({ s, D, p, axis, down, clamp, sound, pop, hurt, finish, gain, label, bar, box }, rules) => {
  const { theme, vehicle, pace, colour, swipe, lanes } = rules;
  const swiping = () => swipe === 'touch' ? p.touch : swipe;
  const length = 235 + 35 * s.level,
    duo = s.players === 2;
  const touchSteering = () => rules.drag && p.touch && !duo;
  const moved = (x, y) => Math.hypot(x - p.sx, y - p.sy) > 12;
  let dragging = false;
  let separate = duo && !D.gfx.light;
  s.life = duo ? 0 : 4;
  s.distance = 0;
  const racers = (s.racers = Array.from({ length: s.players }, (_, i) => ({
    x: duo ? (i ? 1.4 : -1.4) : 0,
    vx: 0,
    h: 0,
    vy: 0,
    lane: 0,
    slide: 0,
    travel: 0,
    speed: 0,
    energy: 0,
    boost: 0,
    slow: 0,
    i,
    score: 0,
    combo: 0,
    last: -10,
    balance: 0
  })));
  // Free steering can park a racer halfway between the 2.42 m lanes.
  // Cover that seam with obstacles, keeping pickups and lane switches precise.
  const obstacleReach = lanes ? 1.04 : 1.24;
  const objects = [];
  for (let z = 9, j = 0; z < length - 4; z += Math.max(10, 17 - s.level), j++) {
    const lane = Kit.pick([-1, 0, 1]);
    const obstacle = rules.course(j, lane);
    if (j > 0) objects.push({ z, x: lane * 2.42, type: obstacle, reach: obstacleReach });
    const safe = j === 0 ? 0 : Kit.pick([-1, 0, 1].filter((a) => a !== lane));
    for (let k = 0; k < 3; k++)
      objects.push({ z: z + 2 * k, x: safe * 2.42, type: k === 1 && j % 4 === 3 ? 'boost' : 'prize' });
  }
  const rivals = rules.rivals
    ? [-2.58, 2.58, 0].map((x, i) => ({ x, travel: 6 + 5 * i, speed: pace * (0.89 + i * 0.03) }))
    : [];
  const curve = (z) => Math.sin(z * 0.052) * rules.bend + Math.sin(z * 0.103) * rules.bend * 0.39;
  function jump(a) {
    if (!a.h) {
      a.vy = 8.34;
      a.slide = 0;
      sound.jump(0.75);
    }
  }
  function command(a, code) {
    if (!a) return;
    if (lanes && (code === 'right' || code === 'left')) {
      a.lane = clamp(a.lane + (code === 'right' ? 1 : -1), -1, 1);
      p.active = false;
      sound.tap();
    }
    if (code === 'slide') {
      a.slide = 0.82;
      a.vy = -14;
    }
    if (code === 'jump') jump(a);
    rules.act?.(a, code, rivals);
  }
  function key(k) {
    const second = duo && (k.startsWith('Arrow') || k === 'Enter');
    const code = {
      ArrowLeft: 'left',
      KeyA: 'left',
      ArrowRight: 'right',
      KeyD: 'right',
      KeyW: 'up',
      ArrowUp: 'up',
      KeyS: 'slide',
      ArrowDown: 'slide',
      KeyE: 'action',
      Space: 'action',
      Enter: 'action'
    }[k];
    if (code)
      command(
        racers[+second],
        (code === 'up' && rules.upJump) || (code === 'action' && rules.canJump) ? 'jump' : code
      );
  }
  // Keep one running total per player during a row of pickups. The
  // individual contacts still trigger their own sound, score and particles.
  const awards = [];
  function award(a, at, value) {
    const effect = gain(...at, 0, value, duo ? a : s);
    const prev = awards[a.i];
    if (prev && effect) {
      if (prev.t > 0.51) {
        effect.points += prev.points;
        effect.message = '+' + effect.points;
      }
      prev.t = 0;
    }
    awards[a.i] = effect;
  }
  function step(dt) {
    const lead = racers[0];
    for (const r of rivals) r.travel += dt * r.speed * s.pace;
    for (const a of racers) {
      const dir = axis(a.i, !duo);
      if (dir.x) p.active = false;
      let dx = dir.x;
      if (lanes) dx = clamp((a.lane * 2.42 - a.x) * 1.8, -1, 1);
      if (!duo && !swiping() && p.active) dx = clamp(((p.x - 480) / 81 - a.x) * 2, -1, 1);
      a.slide = Math.max(0, a.slide - dt);
      a.boost = Math.max(0, a.boost - dt);
      a.slow = Math.max(0, a.slow - dt);
      const lateral = rules.laneSpeed?.(a) ?? 8.15;
      a.vx += (dx * lateral - a.vx) * Math.min(1, dt * (rules.grip || 14));
      a.x = clamp(a.x + a.vx * dt, -3.32, 3.32);
      a.h = Math.max(0, a.h + a.vy * dt);
      a.vy = a.h ? Math.max(-15, a.vy - 21.3 * dt) : 0;
      const factor = rules.drive?.(a, dir, dt) ?? 1;
      const target = pace * s.pace * factor * (a.boost ? 1.39 : a.slow ? 0.42 : 1);
      // A release-to-jump runner has no traction to brake against in midair.
      if (factor || !rules.coast || !a.h) a.speed += (target - a.speed) * Math.min(1, dt * 5);
      a.travel += dt * a.speed;
      for (const obj of objects) {
        if (obj[a.i] || Math.abs(obj.z - a.travel) > 0.61 || Math.abs(obj.x - a.x) > (obj.reach ?? 1.04)) continue;
        obj[a.i] = true;
        const at = duo ? [240 + 480 * a.i, 304] : D.project(a.x, 1.54, -(a.travel - s.distance));
        // Keep the streak of pickup scores clear of the racer and the next obstacle.
        const side = (duo ? a.i : at[0] >= 480) ? 1 : -1;
        at[0] += side * 132;
        at[1] += 52;
        if (obj.type === 'prize' || obj.type === 'boost') {
          award(a, at, 5);
          if (obj.type === 'boost') a.boost = Math.max(1.6, a.boost);
          rules.collect?.(a, obj.type);
        } else if (!a.boost && !a.slow && !(obj.type === 'arch' ? a.slide > 0 : obj.type !== 'wall' && a.h > 1)) {
          a.slow = 1.08;
          a.energy = 0;
          if (!duo) hurt(...at);
          else pop(...at, 'انتبه!');
        } else award(a, at, 15);
      }
    }
    s.distance = duo ? Math.max(lead.travel, racers[1].travel) : lead.travel;
    s.status = Math.min(length, Math.floor(s.distance)) + ' / ' + length;
    if (s.distance < length) return;
    s.score += length;
    if (duo) {
      // The step moves each racer at a constant speed. Recover the crossing
      // time within that step, even when both players finished in one frame.
      const past = (a) => (a.travel - length) / a.speed;
      const margin = past(lead) - past(racers[1]);
      if (Math.abs(margin) < 1e-6) return finish(true, 'تعادل!');
      const winner = margin > 0 ? lead : racers[1];
      s.score += winner.score;
      return finish(true, 'فاز اللاعب ' + (winner.i + 1) + '!');
    }
    const rank = 1 + rivals.filter((r) => r.travel > length).length;
    finish(rank <= 2, rules.rivals ? 'المركز ' + rank : undefined);
  }
  function view(seat) {
    const together = duo && !separate;
    const player = racers[seat], z = together ? Math.min(player.travel, racers[1].travel) : player.travel;
    const base = curve(z);
    const camX = together ? (player.x + racers[1].x) * 0.22 : player.x * (duo ? 0.72 : 0.45);
    const bend = curve(z + 8) - base;
    if (duo) D.eye(camX, 5, 8.5, camX * 0.78 + bend * 0.6, 1.35, -5.6, 54);
    else D.eye(camX, 4.28, 7.3, camX * 0.63 + bend, 1.36, -6, 50);
    if (rules.backdrop) rules.backdrop(base);
    else if (theme === 'stadium') D.setting('track', s.elapsed);
    else if (theme === 'school') D.group(0, 0, -35, 3, 0, 0, 0, () => D.setting(theme, s.elapsed));
    else D.setting(theme, s.elapsed);
    const road = (v) => curve(v) - base;
    for (let i = Math.floor((z - 12) / 2); i * 2 < Math.min(length + 5, z + 62); i++) {
      const a = i * 2,
        b = a + 2,
        x = (road(a) + road(b)) / 2,
        turn = Math.atan2(road(a) - road(b), 2);
      D.box(x, -0.17, z - a - 1, 8, 0.32, 2.44, colour, turn);
      rules.track?.(x, z - a - 1, turn);
      if (theme === 'school') {
        const side = turn > 0 ? 1 : -1;
        if (i % 6 === 0) {
          const sx = x + side * 4.86;
          D.box(sx, 1.15, z - a, 1.73, 0.97, 0.27, '#28467a', turn);
          for (const h of [-1, 1])
            for (const j of [-1, 1])
              D.glow(
                sx + h * 0.358,
                1.15 + j * 0.158,
                z - a + 0.18,
                0.134,
                0.469,
                0.17,
                '#29f9ff',
                0,
                j * side * 0.71
              );
          D.cyl(sx, 0.37, z - a, 0.11, 0.94, 0.11, '#697fb4');
        }
      }
      for (const u of [-1, 1]) {
        D.box(x + u * 3.92, 0.056, z - a - 1, 0.23, 0.168, 2.29, i % 2 ? '#fff' : rules.edge || '#ff3546', turn);
        if (!rules.track && i % 2 === 0) D.box(x + u * 1.25, 0.017, z - a - 1, 0.056, 0.025, 1.39, '#fff', turn);
        if (i % 4 === 0) {
          const left = x + u * 5.59;
          if (theme === 'school') {
            D.pencil(left, -0.35, z - a, 4 + Math.cos(a), i % 12 ? '#ff3356' : '#ffd113');
            D.books(left + u * 2, -0.35, z - a, 1.19);
          } else if (theme === 'neon') D.glow(left, 0.84, z - a, 0.19, 2.49, 0.18, i % 8 ? '#ff48c0' : '#25edff');
          else if (rules.sideline) rules.sideline(left, z - a, u, i);
          else D.tree(left, -0.38, z - a, 1.5);
        }
      }
    }
    // In solo view the infield colour can come from the clear itself.
    // Keep the depth-tested slab when the two racers share the framebuffer.
    if (['school', 'town', 'jungle', 'stadium'].includes(theme)) D.floor(theme, -0.38, !!rules.infield && !duo);
    for (const obj of objects) {
      const f = z - obj.z;
      if (f > 6 || f < -52 || (together ? obj[0] && obj[1] : obj[seat])) continue;
      const x = road(obj.z) + obj.x;
      if (obj.type === 'prize') {
        const y = 0.86 + Math.sin(s.elapsed * 4 + obj.z) * 0.12;
        if (rules.prize) rules.prize(x, y, f);
        else D.toy(rules.pickup || 'coin', x, y, f, 0.68, s.elapsed * 2);
      } else if (obj.type === 'boost') D.cube(x, 0.06, f, 2.07, 0.13, 1.81, '#45f986');
      else if (obj.type === 'arch') {
        for (const i of [-1, 1]) D.box(x + i * 1.08, 1.33, f, 0.15, 2.66, 0.32, '#ff3551');
        D.cube(x, 1.95, f, 2.31, 1.58, 0.54, '#ff3551');
        D.box(x, 1.47, f, 2.26, 0.214, 0.56, '#fff');
        for (const i of [-1, 1])
          D.box(x + i * 0.31, 2.12, f + 0.28, 0.84, 0.23, 0.06, '#fff', 0, i * 0.58);
      } else if (obj.type === 'wall' && rules.wall) rules.wall(x, f);
      else if (obj.type === 'wall') {
        D.cube(x, 1.37, f, 2.16, 2.84, 2.93, '#e52f46');
        D.cube(x, 1.93, f + 1.42, 1.69, 0.97, 0.15, '#372a68');
      } else D.toy(obj.type, x, 0.6, f, 1.26);
    }
    if (length - z < 55)
      for (let i = -4; i <= 4; i++)
        D.box(road(length) + i, 3.91, z - length, 1, 0.94, 0.38, i % 2 ? '#fff' : '#241531');
    for (const [i, r] of rivals.entries())
      if (Math.abs(r.travel - z) < 42) {
        const x = r.x + road(r.travel), f = z - r.travel;
        const tint = ['#be5cf2', '#00aef7', '#ffb512'][i];
        if (rules.distantRival && f < -9) rules.distantRival(x, f, tint, i);
        else D.toy(vehicle, x, 0.72, f, 1.58, Math.PI, r.travel, tint);
        D.shadow(x, f, 2);
      }
    for (const a of racers) {
      if (separate && a.i !== seat && (a.travel < z - 1 || a.travel > z + 42 ||
          (a.travel < z + 1.5 && Math.abs(a.x - player.x) < 1.15))) continue;
      const x = a.x + road(a.travel),
        f = z - a.travel,
        spin = rules.spin ? a.travel * 1.32 : 0;
      const small = rules.upJump && a.slide > 0;
      D.shadow(x, f, 2.17);
      D.toy(
        vehicle,
        x,
        a.h + (small ? 0.4 : 0.812),
        f,
        small ? 0.91 : 1.65,
        Math.PI - a.vx * 0.037,
        a.travel * 1.62,
        a.i ? '#ae43fb' : a.boost ? rules.boostColour : undefined,
        a.balance || a.vx * 0.022,
        spin
      );
      if (a.boost)
        for (const u of [-1, 1]) D.glow(x + u * 0.41, 0.41 + a.h, f + 1.45, 0.115, 0.14, 1.56, '#62fbff');
      if (together || (separate && a.i !== seat && a.travel > z + 1)) {
        const [u, v] = D.project(x, 2.31 + a.h, f);
        if (u > seat * 480 + 24 && u < (together ? 936 : seat * 480 + 456) && v > 116)
          label(a.i + 1, u, v, 15);
      }
    }
  }
  function draw() {
    s.hintY = s.tipSize > 21 ? 104 : 94;
    // Split once when either racer would become hard to follow. Keep each
    // camera on its player through overtakes instead of flickering between views.
    if (duo && !separate) {
      const [a, b] = racers;
      const gap = Math.abs(a.travel - b.travel);
      separate = gap > 6 || (gap < 1.5 && Math.abs(a.x - b.x) < 1.15);
    }
    if (separate) {
      D.split(view);
      box(477, 0, 6, 540, '#221042', 0, null);
    } else {
      view(0);
      if (!duo) bar(301, 55, 358, s.distance / length);
    }
    rules.hud?.(racers[0]);
  }
  function raceScores() {
    for (const a of racers) {
      const x = a.i ? 499 : 99;
      const color = a.i ? '#dfb7ff' : '#ffdc36';
      label('اللاعب ' + (a.i + 1), x + 282, 28, 19, color, 128);
      label(Math.max(0, Math.floor(a.travel)) + ' / ' + length, x + 91, 28, 19, '#fff', 158);
      bar(x, 53, 362, a.travel / length, color);
    }
    if (s.elapsed < 5 && s.help) label(s.help, 480, s.hintY, s.tipSize);
  }
  return {
    scores: duo ? raceScores : undefined,
    step,
    draw,
    key,
    down(x, y, b) {
      if (touchSteering()) {
        dragging = p.active = false;
        return;
      }
      if (!duo && !swiping()) command(racers[0], b === 2 ? 'slide' : rules.canJump ? 'jump' : 'action');
    },
    move(x, y) {
      if (!touchSteering()) return;
      if (p.held && moved(x, y)) dragging = true;
      p.active = dragging && p.held;
    },
    up(x, y) {
      // A drag never spends a plane or jumps. A tap anywhere performs
      // the action without leaving a steering target under the finger.
      if (touchSteering()) {
        p.active = false;
        if (!dragging && !moved(x, y)) command(racers[0], rules.canJump ? 'jump' : 'action');
        return;
      }
      if (!swiping()) {
        rules.release?.(racers[0], 'Space');
        return;
      }
      const dx = x - p.sx,
        dy = y - p.sy;
      command(
        racers[0],
        Math.abs(dx) > Math.max(23, Math.abs(dy)) ? (dx > 0 ? 'right' : 'left') : dy > 32 ? 'slide' : 'jump'
      );
    },
    release(k) {
      rules.release?.(racers[0], k);
    }
  };
};

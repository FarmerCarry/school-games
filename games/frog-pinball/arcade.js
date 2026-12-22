'use strict';
Arcade(
  {
    slug: 'frog-pinball',
    bg: 'lake',
    hero: 'frog',
    prop: 'duck',
    tag: 'أصب البطّات والضفدع قبل سقوط الكرة',
    keys: '[←] [→] أو المس جهة الذراع · [مسافة] إطلاق'
  },
  ({ s, clamp, rand, D, label, gain, hurt, sound, reduced, gold }) => {
    s.life = 4;
    s.goal = 12 + s.level * 2;
    s.flips = s.returns = 0;
    s.noHint = true;
    const cream = '#fff6c2', pink = '#ff3882', blue = '#2951b6', lime = '#83e337';
    const water = new THREE.Color('#2ecafc');
    let vx, vz;
    const pegs = [
      [-2.13, -2.15], [2.13, -2.15], [0, -0.69],
      [-2.51, 0.34], [2.51, 0.34], [0, -3.86]
    ].map(([x, z], i) => ({ x, z, frog: i === 5, cool: 0 }));
    const pivot = 3.22, base = 3.04, length = 2.79 - 0.26 * s.difficulty, rest = 0.39, raised = -0.45;
    const bats = [-1, 1].map(side => ({ side, angle: rest, time: 0, cool: 0 }));
    function rack() {
      s.x = 2.37;
      s.z = 2.16;
      vx = vz = 0;
      s.rolling = false;
      for (const a of pegs) { a.lit = false; a.cool = 0; }
      for (const bat of bats) { bat.angle = rest; bat.time = bat.cool = 0; }
      s.announcement = 'أطلق الكرة بالمسافة أو بلمس إحدى الجهتين. الكرات المتبقية ' + s.life;
    }
    rack();
    // Each bumper pays once per trip. A successful return lights a new set.
    function launch() {
      if (s.rolling) return;
      s.rolling = true;
      s.announcement = 'انطلقت الكرة. استخدم السهمين أو المس الجهتين لصدّها.';
      s.grace = 0;
      for (const a of pegs) a.lit = false;
      vz = -12.75;
      vx = rand(-7.2, -5.96);
      sound.whoosh(0.58);
    }
    function flip(i) {
      const bat = bats[i];
      if (bat.cool > 0) return;
      s.flips++;
      bat.hit = false;
      bat.time = 0.126;
      bat.cool = 0.29;
      sound.tap();
      launch();
    }
    function bumper(a) {
      const dx = s.x - a.x, dz = s.z - a.z;
      if (dx * dx + dz * dz >= 0.94 ** 2) return;
      const d = Math.hypot(dx, dz);
      const nx = d ? dx / d : 0, nz = d ? dz / d : 1;
      s.x = a.x + nx * 0.941;
      s.z = a.z + nz * 0.941;
      const hit = nx * vx + nz * vz;
      if (hit >= 0) return;
      // Preserve the grazing component of the incoming velocity.
      const impulse = Math.max(5.8, -hit * 0.94) - hit;
      vx += nx * impulse;
      vz += nz * impulse;
      const scale = Math.min(1, 12 / Math.hypot(vx, vz));
      vx *= scale;
      vz *= scale;
      if (a.cool > 0 || a.lit) return;
      a.lit = true;
      a.cool = 0.32;
      const n = a.frog ? 2 : 1;
      gain(...D.project(a.x, 1.16, a.z), Math.min(n, s.goal - s.done), n * 10);
      s.announcement = (a.frog ? 'ضفدع' : 'بطّة') + '، ' + s.done + ' من ' + s.goal;
    }
    function paddle(bat, dt) {
      const { side, angle } = bat;
      bat.cool = Math.max(0, bat.cool - dt);
      bat.time = Math.max(0, bat.time - dt);
      bat.angle = bat.time > 0 ? Math.max(raised, angle - dt * 12.8) : Math.min(rest, angle + dt * 8.7);
      if (!s.rolling || s.z < 1.21) return;
      // Closest point on the very same capsule that is drawn. The tip
      // sweeps faster than the hinge, so it can send the ball further.
      const dx = -side * Math.cos(bat.angle), dz = Math.sin(bat.angle);
      const t = clamp((s.x - side * pivot) * dx + (s.z - base) * dz, 0, length);
      const x = side * pivot + dx * t, z = base + dz * t;
      const distance = Math.hypot(s.x - x, s.z - z);
      if (distance >= 0.55) return;
      const nx = distance ? (s.x - x) / distance : 0, nz = distance ? (s.z - z) / distance : -1;
      s.x = x + nx * 0.551;
      s.z = z + nz * 0.551;
      const speed = t * (bat.angle - angle) / dt;
      const surface = speed * side * (nx * dz - nz * dx);
      const inward = vx * nx + vz * nz;
      if (inward >= surface) return;
      if (speed < 0 && nz < -0.25) {
        if (bat.hit) return;
        bat.hit = true;
        for (const a of pegs) a.lit = false;
        vz = -Math.min(14.6, 8.8 + 2.2 * t);
        vx = clamp(0.24 * vx + side * (t - 1.67) * 3.65, -6, 6);
        s.returns++;
        s.announcement = 'صدّ ناجح، عادت الأهداف. عدد الصدّات ' + s.returns;
        sound.impact(0.8);
      } else {
        const impulse = (surface - inward) * 1.17;
        vx += nx * impulse;
        vz += nz * impulse;
      }
    }
    function physics(dt) {
      if (s.rolling) {
        vz += dt * 7.6 * s.pace;
        s.x += vx * dt;
        s.z += vz * dt;
        if (Math.abs(s.x) > 3.21) {
          s.x = clamp(s.x, -3.21, 3.21);
          vx = -Math.sign(s.x) * Math.abs(vx) * 0.94;
        }
        if (s.z < -4.46) {
          s.z = -4.46;
          vz = Math.abs(vz) * 0.91;
        }
        for (const a of pegs) bumper(a);
        if (s.z > 5.23) {
          hurt(480, 412, 'أطلق كرة أخرى');
          rack();
        }
      }
      for (const bat of bats) paddle(bat, dt);
    }
    function lake() {
      for (let i = 0; i < 70; i++) {
        const x = (i * 5.67) % 24 - 12;
        if (Math.abs(x) > 4) D.panel(x, -0.795, (i * 1.73) % 16 - 9, 0.45 + 0.24 * (i % 3),
          0.09, 1, i % 3 ? '#1394c5' : '#a3f5fd', 0, 0, -Math.PI / 2);
      }
      for (const side of [-1, 1]) {
        for (let i = 0; i < 4; i++) {
          const x = side * [8.39, 5.78, 9.19, 6.51][i], z = [-3.4, -1.84, 0.62, 1.04][i];
          const size = i % 2 ? 1.4 : 3.16;
          D.cyl(x, -0.78, z, size, 0.21, size * 0.86, i % 2 ? '#80d84e' : '#45c65f');
          if (i % 2) continue;
          for (let j = 0; j < 5; j++) {
            const a = Math.PI * j / 2.5;
            D.jewel(x + Math.cos(a) * 0.51, -0.54, z + Math.sin(a) * 0.51,
              1.39, 0.47, 0.74, j % 2 ? '#ff74ab' : '#ffeee5', -a, 0.34);
          }
          D.cyl(x, -0.29, z, 0.62, 0.27, 0.62, gold);
        }
        D.box(side * 3.74, 0.16, -0.17, 0.42, 0.97, 10.09, '#20567e');
        D.box(side * 3.74, 0.66, -0.17, 0.24, 0.05, 10.04, gold);
        for (const z of [-4.94, -1.06, 1.65, 4.61])
          D.box(side * 3.75, 0.25, z, 0.59, 1.07, 0.62, '#ff9943');
        for (let j = 0; j < 5; j++)
          D.panel(side * (0.95 + 0.48 * j), 0.073, 4.68, 0.27, 0.35, 1, j % 2 ? pink : cream, 0.37, 0, -Math.PI / 2);
      }
      D.box(0, 0.16, -5.02, 7.5, 1.03, 0.44, '#184876');
      D.box(0, 0.71, -5.02, 7.5, 0.12, 0.28, gold);
      D.box(0, -0.35, -0.23, 7.74, 0.7, 10.41, '#21bf9b');
      D.box(0, 0.012, 4.73, 1.33, 0.04, 0.49, '#242157');
    }
    function drawPeg(a) {
      const t = reduced() ? 0 : a.cool / 0.32;
      const x = a.x, z = a.z;
      D.cyl(x, 0.105, z, 1.41, 0.19, 1.41, '#155d7a');
      D.cyl(x, 0.305, z, 1.23, 0.25, 1.23, a.cool > 0 ? cream : a.lit ? pink : a.frog ? lime : gold);
      if (a.frog) D.toy('frog', x, 0.97 + 0.23 * t, z, 1.83, 0, 3 * t, undefined, 0, -0.61);
      else {
        D.group(x, 0.86 + 0.21 * t, z, 1, -x * 0.17, t * 0.36, -0.79, () => {
          D.ball(0, 0, 0, 0.99, 0.86, 0.9, '#ffda18');
          D.ball(0, -0.077, 0.46, 0.52, 0.2, 0.22, '#ff6109');
          for (const i of [-1, 1]) D.ball(i * 0.19, 0.073, 0.4, 0.114, 0.176, 0.1, '#231448');
        });
      }
    }
    return {
      key(k) {
        if (['KeyA', 'KeyZ', 'ArrowLeft'].includes(k)) flip(0);
        if (['KeyD', 'Slash', 'ArrowRight'].includes(k)) flip(1);
        if (k === 'Space') {
          if (!s.rolling) launch();
          else { flip(0); flip(1); }
        }
      },
      down(x, y, b) { flip(+(x >= 480 || b === 2)); },
      touch(type, id, x) {
        if (type === 'pointerdown') flip(+(x >= 480));
      },
      resting() { return !s.rolling; },
      step(dt) {
        if (!s.rolling) return;
        for (const a of pegs) a.cool = Math.max(0, a.cool - dt);
        for (let i = 0; i < 3; i++) physics(dt / 3);
      },
      draw() {
        D.eye(0, 13.08, 8.3, 0, 0.12, 0.02, 42);
        D.scenery(lake, lake, water);
        for (const a of pegs) drawPeg(a);
        for (const { side, angle, time } of bats) {
          const x = side * (pivot - length * Math.cos(angle)), z = base + length * Math.sin(angle);
          const color = side < 0 ? pink : blue;
          D.rod(side * pivot, 0.32, base, x, 0.32, z, 0.46, color);
          D.cyl(x, 0.32, z, 0.46, 0.43, 0.46, color);
          D.cyl(side * pivot, 0.34, base, 0.64, 0.59, 0.64, color);
          D.cyl(side * pivot, 0.64, base, 0.32, 0.05, 0.32, cream);
          const u = 480 + side * 336;
          const inbound = vz > 0 && s.z > 1 && s.z < 3.9 && side * s.x >= 0;
          label(side < 0 ? '←' : '→', u, 425, 34, time > 0 ? gold : inbound ? '#83fdd9' : cream, 108);
        }
        D.shadow(s.x, s.z, 0.91);
        D.ball(s.x, 0.329, s.z, 0.65, 0.65, 0.65, '#fff');
        D.cyl(s.x, 0.329, s.z, 0.658, 0.24, 0.658, '#ed224b', 0, s.x - s.z, -0.42);
        if (!s.rolling) label('اضغط للإطلاق', 480, 404, Math.max(22, s.tipSize || 0));
        label('الضفدع ×2', 175, 83, Math.max(19, s.tipSize || 0), gold);
      }
    };
  }
);

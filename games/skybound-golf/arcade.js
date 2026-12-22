'use strict';
Arcade(
  {
    slug: 'skybound-golf',
    bg: 'clouds',
    hero: 'golf',
    prop: 'cup',
    tag: 'أدخل الكرة في الحفرة فوق الغيوم',
    keys: '[اسحب] للخلف · [←] [→] توجيه · [مسافة] قوة · [Shift] دقّة'
  },
  ({ s, p, axis, down, clamp, dist, D, bar, label, pop, finish, sound }) => {
    const hole = s.hole = { x: Math.sin(s.level * 2) * 2.4, z: -5.4 };
    const walls = s.walls = Array.from({ length: s.level - 1 }, (_, i) => ({
      x: (i % 2 ? 1 : -1) * (1.17 + i * 0.32),
      z: 2.8 - i * 1.37
    }));
    s.x = s.angle = s.charge = s.strokes = 0;
    s.z = 5.1;
    s.life = 8;
    s.rolling = false;
    s.hintY = 68;
    let charging, ball, accumulator = 0;
    const tick = 1 / 120, rail = 3.94;
    function launch(power) {
      const v = 1.5 + power * 12.3;
      return { x: s.x, z: s.z, vx: Math.sin(s.angle) * v, vz: -Math.cos(s.angle) * v };
    }
    // Both the dotted guide and a released putt use this fixed-step solver.
    // Resolve the overlap as well as the velocity, including very slow hits.
    function advance(b, live) {
      b.x += b.vx * tick;
      b.z += b.vz * tick;
      let bounce = false;
      for (const a of walls) {
        const d = dist(b.x, b.z, a.x, a.z);
        if (d >= 0.91) continue;
        const nx = d ? (b.x - a.x) / d : 1, nz = d ? (b.z - a.z) / d : 0;
        b.x = a.x + 0.91 * nx;
        b.z = a.z + 0.91 * nz;
        const k = b.vx * nx + b.vz * nz;
        if (k < 0) {
          b.vx -= 1.93 * nx * k;
          b.vz -= 1.93 * nz * k;
          bounce = true;
        }
      }
      if (dist(b.x, b.z, hole.x, hole.z) < 0.53) return 'cup';
      if (Math.abs(b.x) > 4.45 || Math.abs(b.z) > 6.99) return 'out';
      if (Math.abs(b.x) > rail && Math.abs(b.z) < 5) {
        b.vx = -Math.sign(b.x) * Math.abs(b.vx) * 0.81;
        b.x = clamp(b.x, -rail, rail);
        bounce = true;
      }
      if (bounce && live) sound.pop(0.5);
      const v = Math.hypot(b.vx, b.vz);
      if (v <= 5 * tick) return 'rest';
      const slow = 1 - 5 * tick / v;
      b.vx *= slow;
      b.vz *= slow;
    }
    function cancel() {
      charging = null;
      s.charge = 0;
    }
    function shoot() {
      if (!s.rolling && s.charge >= 0.03) {
        ball = launch(s.charge);
        accumulator = 0;
        s.strokes++;
        s.rolling = true;
        sound.impact(0.64);
      }
      cancel();
    }
    function pull(x, y) {
      const length = dist(p.sx, p.sy, x, y);
      s.charge = Math.min(1, length / 151);
      if (length < 4) return;
      // Use the putting surface instead of a screen-space angle so the
      // preview follows the finger at both ends of the perspective view.
      const from = D.pick(p.sx, p.sy, 0.28), to = D.pick(x, y, 0.28);
      s.angle = Math.atan2(from.x - to.x, to.z - from.z);
    }
    function course() {
      for (const side of [-1, 1]) {
        for (let i = 0; i < 4; i++) {
          const x = side * (8 + i % 2 * 6), z = 7 - i * 8;
          D.hill(x, -4, z, 7.6, 1.95, 4.61, '#fff');
          D.hill(x + side, -3.41, z, 3.73, 3, 3.21, '#fff');
        }
        const x = 8.56 * side, z = -4.8 + side * 1.8;
        D.cyl(x, -0.76, z, 4.45, 0.64, 4.45, '#86d640');
        D.cone(x, -2.28, z, 4.39, 2.57, 4.39, '#9266ac', 0, Math.PI);
        for (const i of [-1, 0, 1]) D.tree(x + i, -0.45, z + Math.abs(i) * 0.8, i ? 0.91 : 1.39);
        // Tether a striped balloon and basket above the distant clouds.
        const bx = side * 14.45, bz = -10.91 + side;
        D.hill(bx, -0.82, bz, 3.86, 4.68, 3.86, side < 0 ? '#fc4962' : '#ff9d21');
        D.cyl(bx, -0.89, bz, 3.93, 0.59, 3.93, '#fff6a5');
        for (const k of [-1, 1]) D.box(bx + k * 0.45, -3.32, bz, 0.09, 1.24, 0.09, '#78422b');
        D.box(bx, -3.98, bz, 1.38, 0.74, 1.16, '#cd6c34');
        D.box(4.34 * side, 0.16, 0, 0.243, 0.42, 10, '#fffcdf');
        for (let j = -2; j <= 2; j++)
          D.box(side * 4.34, 0.17, j * 2, 0.27, 0.43, 0.82, '#06afb9');
        for (const k of [-1, 1])
          D.box(4.29 * side, 0.013, 6 * k, 0.21, 0.035, 1.94, '#ff9644');
      }
      D.panel(0, -0.81, 7, 8.8, 0.94, 1, '#7556aa');
      D.panel(0, -0.27, 7.055, 8.88, 0.17, 1, '#e99644');
      for (let i = -6; i <= 6; i++)
        D.box(0, -0.086, i * 1.079, 8.91, 0.18, 1.079, i % 2 ? '#48c45b' : '#5ed966');
      for (const a of walls) {
        D.cyl(a.x, 0.29, a.z, 1.26, 0.58, 1.26, '#eb5347');
        D.cyl(a.x, 0.33, a.z, 1.28, 0.14, 1.28, '#fff');
        D.cyl(a.x, 0.59, a.z, 1.14, 0.09, 1.14, '#ffb904');
        D.star(a.x, 0.65, a.z, 0.65, 0.65, 0.12, '#fff4bb', 0, 0, -Math.PI / 2);
      }
      D.cyl(hole.x, 0.028, hole.z, 1.34, 0.034, 1.34, '#fff');
      D.cyl(hole.x, 0.054, hole.z, 1.06, 0.04, 1.06, '#162e4d');
      D.flag(hole.x, 0.06, hole.z);
      D.panel(0, -8.4, -9, 90, 78, 1, '#70cfff', 0, 0, -Math.PI / 2);
    }
    function guide() {
      const active = s.charge >= 0.03;
      const path = launch(active ? s.charge : 0.41);
      let x = s.x, z = s.z, end;
      // Even at maximum charge the ball stops within three seconds.
      for (let i = 0; i < 3 / tick && !end; i++) {
        end = advance(path, false);
        if (dist(path.x, path.z, x, z) >= 0.47) {
          x = path.x;
          z = path.z;
          D.jewel(x, 0.119, z, 0.21, 0.19, 0.21, active ? '#173d75' : '#fff');
        }
      }
      if (active) {
        if (end === 'out') D.toy('cross', path.x, 0.11, path.z, 0.78, 0, 0, '#ff3e42', 0, -Math.PI / 2);
        else D.ring(path.x, 0.11, path.z, 0.84, 0.84, 0.46, end === 'cup' ? '#ffdb28' : '#173d75', 0, 0, Math.PI / 2);
      }
    }
    return {
      key(k) {
        if (!s.rolling && !charging && (k === 'Space' || k === 'Enter')) charging = k;
      },
      release(k) {
        if (charging === k) shoot();
      },
      down() {
        if (!s.rolling && !charging) charging = 'pointer';
      },
      move(x, y) {
        if (charging === 'pointer' && p.held) pull(x, y);
      },
      up(x, y) {
        if (charging !== 'pointer') return;
        pull(x, y);
        shoot();
      },
      reset: cancel,
      step(dt) {
        if (!s.rolling) {
          if (charging === 'pointer') return;
          const fine = down('ShiftLeft', 'ShiftRight');
          s.angle += axis().x * dt * (fine ? 0.34 : 1.44);
          if (charging) s.charge = Math.min(1, s.charge + dt * (fine ? 0.37 : 0.8));
          return;
        }
        accumulator += dt;
        while (accumulator >= tick) {
          accumulator -= tick;
          const end = advance(ball, true);
          s.x = ball.x;
          s.z = ball.z;
          if (!end) continue;
          s.rolling = false;
          if (end === 'cup') {
            s.score = s.life * 40;
            s.errors = s.strokes - 1;
            return finish();
          }
          if (end === 'out') {
            s.x = 0;
            s.z = 5.1;
            pop(480, 417, 'خارج الملعب');
          }
          s.angle = Math.atan2(hole.x - s.x, s.z - hole.z);
          if (!--s.life) finish(false);
          break;
        }
      },
      draw() {
        D.eye(0, 12.58, 14.78, 0, 0, 0.88, 45);
        D.scenery(course, course, true);
        for (const a of walls) D.shadow(a.x, a.z, 1.84);
        D.shadow(s.x, s.z, 0.93);
        D.toy('golf', s.x, 0.289, s.z, 0.57);
        if (!s.rolling) guide();
        label('القوة ' + Math.round(s.charge * 100) + '٪', 480, 475, 17);
        bar(348, 497, 264, s.charge, '#fcb500');
      }
    };
  }
);

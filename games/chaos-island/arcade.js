'use strict';
Arcade(
  {
    slug: 'chaos-island',
    bg: 'beach',
    hero: 'chick',
    prop: 'troll',
    tag: 'ابتعد عن الدائرة أو اقفز عند ظهور علامة التعجّب',
    keys: '[الأسهم] أو [اسحب] للتحريك · [مسافة] أو [المس] للقفز',
    players: 2,
    duo: 'اسحب في نصفك للتحرّك أو استخدم الحروف والمسافة والسهام و Enter'
  },
  (api) => {
    const { s, p, D, clamp, rand, hurt, finish, sound, label, text, reduced, gold } = api;
    const meteors = (s.meteors = []);
    s.life = 4;
    s.time = 21 + s.level * 3;
    s.jumps = 0;
    const solo = s.players === 1;
    const water = new THREE.Color('#84deff');
    const pads = ['#8be9ff', '#ff9be7'];
    let delay = 0, tracking = false, steering = false;
    function jump(a) {
      // A tap just before landing should count for the next jump.
      if (a.vy < -5) a.buffer = 0.15;
      if (a.y || a.vy) return;
      a.buffer = 0;
      a.vy = 8.5;
      s.jumps++;
      sound.jump(0.82);
    }
    const jumpPad = (x, y) => x >= 812 && y >= 432;

    const tap = i => jump(s.people[i]);
    const drag = Kit.arenaTouch(api, (i, x, y) => {
      if (!jumpPad(x, y) && (solo || x >= 148 || y < 432)) return false;
      tap(i);
      return true;
    }, tap);
    function controls() {
      if (solo) {
        const h = drag.target || (steering && p.held ? p : null);
        if (h) {
          const dest = D.pick(h.x, h.y);
          D.cyl(clamp(dest.x, -6.34, 6.34), 0.13, clamp(dest.z, -3.56, 3.56), 0.54, 0.04, 0.54, '#fff');
        }
        label('قفز', 881, 484, 31, gold, 121);
        text('اسحب لتتحرّك', 480, 499, 21);
        return;
      }
      for (const i of [0, 1]) {
        const colour = pads[i];
        drag.draw(i, colour);
        label('قفز ' + (i + 1), i ? 881 : 79, 484, 30, colour, 126);
      }
      text('اسحب في نصفك للتحرّك', 480, 499, 22);
    }

    function island() {
      // Build the beach from narrow strips. Only the exposed shore needs
      // geometry around the grass, even when the full island is in view.
      const grass = '#82da46', diagonal = Math.SQRT2;
      D.box(0, -0.16, 0, 14.16, 0.32, 6.88, grass);
      for (const side of [-1, 1]) {
        D.box(0, -0.16, 3.84 * side, 12.56, 0.32, 0.8, grass);
        for (const end of [-1, 1])
          D.box(6.28 * end, -0.16, 3.44 * side, 0.8 * diagonal, 0.32, 0.8 * diagonal, grass, Math.PI / 4);
      }
      function shore(x, z, w, y, h, color) {
        // Keep the diagonal edges the same distance apart as the straight edges.
        const cut = 0.8 + (z - 4.24) * (2 - diagonal);
        const inset = cut - (diagonal - 1) * w;
        const mid = (w / diagonal - cut) / 2;
        for (const side of [-1, 1]) {
          D.box(0, y, side * (z + w / 2), 2 * (x - inset), h, w, color);
          D.box(side * (x + w / 2), y, 0, w, h, 2 * (z - inset), color);
          for (const end of [-1, 1])
            D.box(end * (x + mid), y, side * (z + mid), diagonal * (cut + w * (2 - diagonal)),
              h, w, color, side * end * Math.PI / 4);
        }
      }
      shore(7.06, 4.22, 0.18, -0.34, 0.45, '#b97437');
      shore(7.22, 4.38, 0.56, -0.6, 0.36, '#ffca6d');
      shore(7.76, 4.92, 0.23, -0.81, 0.25, '#e0ffff');
      shore(7.97, 5.13, 0.46, -0.92, 0.24, '#29cde3');
      for (let i = 0; i < 13; i++) {
        const x = (i * 5.43) % 12.5 - 6.25, z = (i * 3.73) % 6.81 - 3.4;
        D.jewel(x, 0.009, z, 0.26, 0.04, 0.125, '#a4eb54', 0.51);
        D.jewel(x + 0.19, 0.009, z + 0.13, 0.17, 0.03, 0.1, '#6ccd46', -0.51);
      }
      // Plant palms on the outer sandbars, clear of the playable shore.
      for (const side of [-1, 1]) {
        const x = side * 8.7, z = side === -1 ? -4.2 : -5.4;
        D.cyl(x, -0.67, z, 3.4, 0.5, 2.96, '#ffd47b');
        D.cyl(x, -0.82, z, 3.95, 0.31, 3.3, '#42dfe5');
        D.cone(x, 0.94, z, 0.62, 3.1, 0.62, '#b95732', 0, side * 0.17);
        for (let i = 0; i < 7; i++) {
          const a = i * 0.898;
          D.jewel(x - side * 0.25 + Math.sin(a) * 0.83, 2.46, z + Math.cos(a) * 0.83,
            0.97, 0.42, 2.28, i % 2 ? '#1cc573' : '#83da1e', a, 0, i % 2 ? 0.4 : -0.14);
        }
        for (let i = 0; i < 3; i++)
          D.jewel(x + i * 0.44 - 0.46, -0.29, z + 0.86, 1, 1.17 - i * 0.21, 0.94, '#645981', i);
        for (let i = 0; i < 4; i++) {
          const r = 0.18 + 0.04 * i;
          D.jewel(side * (5.35 + 0.26 * i), -0.39, 4.63 + Math.sin(4 * i) * 0.13, r, r, r, i % 2 ? '#ff6e64' : '#ffe8b4');
        }
        for (let i = 0; i < 9; i++) {
          const wx = side * (8.86 + (i * 1.27) % 4), wz = (i * 4.17) % 16 - 7;
          D.jewel(wx, -0.89, wz, 1.24, 0.04, 0.18, '#ecffff');
          if (i % 2 === 0) D.jewel(wx + 0.32, -0.89, wz + 0.2, 0.7, 0.04, 0.16, '#38c5eb');
        }
        for (let i = 0; i < 8; i++) {
          D.jewel((i - 3.5) * 1.73, 0.009, side * 3.93, 0.4, 0.025, 0.14, '#c4f957');
          D.jewel(side * 6.79, 0.009, (i - 3.5) * 0.93, 0.14, 0.025, 0.36, '#c4f957');
        }
      }
    }
    const arena = Kit.arena({ ...api, axis: drag.axis }, 'beach', 'chick', ({ people, separation }) => ({
      open: true,
      get pointer() {
        return steering && p.held;
      },
      act: jump,
      timeout() {
        finish(true, 'نجوت!');
      },
      step(dt) {
        if ((delay -= dt) < 0) {
          const target = Kit.pick(people);
          const duration = 1.68 / s.pace;
          meteors.push({
            x: clamp(target.x + rand(-0.38, 0.38), -6.34, 6.34),
            z: clamp(target.z + rand(-0.4, 0.4), -3.56, 3.56),
            t: duration, duration
          });
          // The jump takes 0.84 s. Space even the fastest warnings far
          // enough apart to allow landing and another deliberate jump.
          delay = 1.21 / (0.5 + s.pace * 0.5);
        }
        for (const a of people) {
          if (a.buffer > 0) {
            if (!a.y) jump(a);
            else a.buffer -= dt;
          }
          a.x = clamp(a.x, -6.34, 6.34);
          a.z = clamp(a.z, -3.56, 3.56);
        }
        for (const m of meteors) {
          m.t -= dt;
          if (!m.warned && m.t <= 0.54) {
            m.warned = true;
            sound.tap();
          }
          if (m.t <= 0 && !m.hit) {
            m.hit = true;
            sound.land(0.48);
            for (const a of people) {
              if (separation(a, m) < 1.88 && a.y < 1.26) hurt(...D.project(a.x, 1, a.z));
              else {
                a.points++;
                s.score += 10;
              }
            }
          }
        }
        if (meteors[0]?.t < -0.41) meteors.shift();
      },
      draw() {
        D.scenery('island', island, water);
        const still = reduced();
        for (const m of meteors) {
          const { x, z, t } = m;
          if (m.hit) {
            const fade = 1 + t / 0.41;
            D.cyl(x, 0.037, z, 3.76 * fade, 0.06, 3.76 * fade, '#f67332');
            if (!still) for (let i = 0; i < 7; i++) {
              const a = i * 0.898, size = fade * 0.61;
              D.jewel(x - Math.cos(a) * t * 5, size * 0.4 + 4 * fade * (1 - fade), z - Math.sin(a) * t * 5,
                size, size, size, i % 2 ? '#ffb40e' : '#7c3949', a);
            }
            continue;
          }
          const warn = m.warned, color = warn ? '#ef2944' : '#ff8d1a';
          // A second rock may already target this spot. Keep the urgent
          // warning above the next circle and its tick marks.
          const layer = warn ? 0.09 : 0;
          D.cyl(x, layer + 0.032, z, 3.76, 0.05, 3.76, color);
          D.cyl(x, layer + 0.064, z, 3.25, 0.036, 3.25, warn ? '#ff725c' : '#ffca47');
          // Count down around the rim so a player at the centre cannot hide the cue.
          for (let i = 0; i < 12 * t / m.duration; i++) {
            const a = i * Math.PI / 6;
            D.box(x + 1.67 * Math.sin(a), layer + 0.099, z - 1.67 * Math.cos(a), 0.53, 0.05, 0.13, '#fff', -a);
          }
          const h = t * (3.14 + 2.84 * t) + 0.64;
          // A tumbling rock with glowing seams and a tapered tail.
          const spin = still ? 0 : t * 2.8;
          D.jewel(x, h + 0.62, z, 1.96, 2.69, 1.83, '#fe5217', spin);
          D.jewel(x, h, z, 1.86, 1.82, 1.76, '#672f52', spin, 0.26);
          D.jewel(x + 0.19, h + 0.12, z + 0.15, 1.45, 1.55, 1.54, '#954351', spin + 0.8, 0.46);
          D.jewel(x - 0.12, h + 1.39, z, 1.04, 2.21, 1.09, '#ffcf24', spin);
          if (!still) for (const side of [-1, 1])
            D.jewel(x + side * 0.56, h + 1.37 + Math.sin(18 * t + side) * 0.23, z + 0.15,
              0.33, 1.06, 0.44, '#ff9e16', 0, -side * 0.17);
          if (warn) label('!', ...D.project(x, 0.23, z + 1.25), 22, '#fff', 36);
        }
        controls();
      }
    }));
    for (const a of s.people) a.yaw = 0;
    return {
      ...arena,
      touch: drag.touch,
      down(x, y) {
        if (!solo || jumpPad(x, y)) jump(s.people[!solo && jumpPad(x, y) ? 1 : 0]);
        else tracking = true;
      },
      move(x, y) {
        if (tracking && Math.hypot(x - p.sx, y - p.sy) > 12) steering = true;
      },
      up() {
        if (tracking && !steering) jump(s.people[0]);
        tracking = steering = false;
      },
      reset() {
        drag.reset();
        tracking = steering = false;
        for (const a of s.people) a.buffer = 0;
      }
    };
  }
);

'use strict';
Arcade(
  {
    slug: 'cannon-buckets',
    bg: 'clouds',
    hero: 'cannon',
    prop: 'bucket',
    tag: 'ضاعف الكرات بالحلقة وأصب الدلو',
    keys: '[اسحب] وأفلت للإطلاق · [الأسهم] للتصويب · [مسافة] إطلاق'
  },
  ({ s, axis, clamp, D, label, gain, hurt, sound, reduced, bar }) => {
    s.x = 0;
    s.goal = 16 + 3 * s.level;
    s.life = 7;
    s.shots = 0;
    s.noHint = true;
    const balls = [];
    const gold = '#ffba0b', red = '#fa344c', navy = '#25316a', cream = '#fffad7';
    // The preview, ring crossing and bucket all use the same ballistic arc.
    const y = t => 1.13 + 6.16 * t - 6.05 * t * t;
    const z = t => 5 - 9.2 * t;
    const gate = (5 - 0.48) / 9.2;
    const land = (6.16 + Math.sqrt(6.16 ** 2 - 4 * 6.05 * (1.32 - 1.13))) / 12.1;
    const reach = 0.54 + s.level * 0.44;
    const bucket = t => Math.sin(t * 0.74) * reach;
    let cd = 0, aiming = false, flash = -1, caught = -1;
    function fire() {
      if (cd > 0 || !s.life) return;
      s.shots++;
      cd = 0.47;
      sound.impact(0.71);
      const volley = { remaining: 3, caught: 0 };
      for (let i = -1; i <= 1; i++) balls.push({ volley, t: 0, vx: s.x + i * 0.41 });
    }
    function aim(x) {
      // Measuring the pointer in the plane of the rim keeps a tap on the
      // moving bucket aligned with it at any display size.
      const unit = D.project(1, y(land), z(land))[0] - 480;
      s.x = clamp((x - 480) / (unit * land), -5, 5);
    }
    function deck() {
      for (const side of [-1, 1]) {
        for (let j = -4; j <= 4; j++) {
          D.box(10.4 * side, -0.4, j * 1.75, 6.4, 0.64, 1.68, j % 2 ? '#ec9248' : '#fcad4c');
          D.box(side * 7.61, -0.06, j * 1.75, 0.15, 0.07, 0.15, '#8e4f53');
        }
        for (let j = -2; j <= 2; j++) {
          D.cyl(side * 7.31, 0.05, j * 3.72, 0.67, 1.77, 0.67, '#85465a');
          D.cyl(side * 7.31, 0.84, j * 3.72, 0.72, 0.24, 0.72, cream);
          if (j < 2) D.box(side * 7.31, 0.53, (j + 0.5) * 3.72, 0.18, 0.18, 3.72, '#ffd26e');
        }
        // Life rings and mooring cleats.
        D.ring(side * 9.13, 0.26, -2.39, 2.28, 2.28, 2.28, red, 0, 0, Math.PI / 2);
        for (const i of [-1, 1]) {
          D.box(side * 9.13, 0.26, -2.39 + i * 0.89, 0.43, 0.48, 0.48, cream);
          D.box(side * 9.13 + i * 0.89, 0.26, -2.39, 0.48, 0.48, 0.43, cream);
          D.box(side * 8.45, 0.18, 2.32 + i * 0.46, 2.13, 0.52, 0.81, '#be5b32');
          D.box(side * 8.45, 0.48, 2.32 + i * 0.46, 2.13, 0.11, 0.66, '#ffe084');
        }
      }
      for (let i = 0; i < 72; i++)
        D.box((i * 2.54) % 13.8 - 6.9, -1.39, (i * 5.21) % 15 - 8, 0.25 + (i % 4) * 0.17,
          0.05, 0.092, i % 3 ? '#46edf7' : '#128cae');
      for (let i = -5; i <= 5; i++) {
        D.box(i * 0.75, -0.36, 6.49, 0.72, 0.61, 4.06, i % 2 ? '#ffc463' : '#ffa446');
        D.box(i * 0.75, -0.04, 4.59, 0.75, 0.16, 0.31, i % 2 ? cream : red);
      }
      D.cyl(0, 0.12, 5, 2.86, 0.4, 2.86, navy);
      D.cyl(0, 0.35, 5, 2.53, 0.14, 2.53, gold);
      D.panel(0, -1.43, 0, 42, 42, 1, '#16c6dd', 0, 0, -Math.PI / 2);
    }
    function cannon() {
      const kick = reduced() ? 0 : clamp((cd - 0.28) / 0.19, 0, 1);
      D.group(0, 0, 5, 1, -Math.atan2(s.x, 9.2), 0, 0, () => {
        for (const side of [-1, 1]) {
          D.cyl(side * 0.72, 0.84, 0, 1.19, 0.44, 1.19, red, 0, Math.PI / 2);
          D.cyl(side * 0.97, 0.84, 0, 0.6, 0.19, 0.6, gold, 0, Math.PI / 2);
        }
        D.group(0, 1.13, 0, 1, 0, 0, 0.58, () => {
          const back = kick * 0.29;
          D.cyl(0, 0, back - 0.39, 1.21, 2.09, 1.21, '#3f5cdb', 0, 0, Math.PI / 2);
          D.cyl(0, 0, back - 1.28, 1.42, 0.37, 1.42, gold, 0, 0, Math.PI / 2);
          D.ball(0, 0, back + 0.59, 1.22, 1.22, 1.06, navy);
          D.star(0, 0.58, back - 0.19, 0.91, 0.91, 0.34, cream, 0, 0, -Math.PI / 2);
        });
      });
    }
    return {
      key(k) { if (k === 'Space' && !aiming) fire(); },
      down(x) { aiming = true; aim(x); },
      move(x) { aim(x); },
      up(x) {
        if (!aiming) return;
        aiming = false;
        aim(x);
        fire();
      },
      reset() { aiming = false; },
      step(dt) {
        if (!aiming) s.x = clamp(s.x + axis().x * dt * 6.4, -5, 5);
        cd = Math.max(0, cd - dt);
        for (let i = balls.length - 1; i >= 0; i--) {
          const b = balls[i];
          if (b.t < gate && b.t + dt >= gate && Math.abs(b.vx * gate) < 1.28) {
            if (flash !== s.elapsed) sound.coin(1);
            flash = s.elapsed;
            b.volley.remaining++;
            balls.push({ ...b, t: b.t + dt, split: true });
          }
          b.t += dt;
          if (b.t < land) continue;
          const x = bucket(s.elapsed - (b.t - land));
          const hit = b.vx * land + (b.split ? 0.66 * (land - gate) : 0);
          if (Math.abs(hit - x) < 1.4) b.volley.caught++;
          if (!--b.volley.remaining) {
            const n = b.volley.caught;
            if (n) {
              caught = s.elapsed;
              gain(...D.project(x, 2.21, z(land)), Math.min(n, s.goal - s.done), n * 10);
            } else hurt(480, 202, 'صوّب أمام الدلو');
          }
          balls.splice(i, 1);
        }
      },
      draw() {
        D.eye(0, 16.1, 10.2, 0, 1.6, 1.09, 40);
        D.scenery(deck, deck, true);
        const x = bucket(s.elapsed), rim = z(land);
        D.cyl(x, -0.06, rim, 2.91, 2.39, 2.91, red);
        D.cyl(x, 0.39, rim, 2.95, 0.29, 2.95, cream);
        D.cyl(x, 1.14, rim, 3.28, 0.36, 3.28, s.elapsed - caught < 0.34 ? '#69fa50' : gold);
        D.cyl(x, 1.321, rim, 2.81, 0.018, 2.81, navy);
        D.star(x, 0.27, rim + 1.48, 1.27, 1.27, 0.65, gold);
        for (const i of [-1, 1]) {
          D.box(i * 1.47, 0.38, 0.48, 0.23, 3.62, 0.31, navy);
          D.box(i * 1.47, -1.15, 0.48, 0.8, 0.47, 1.19, gold);
        }
        D.ring(0, y(gate), 0.48, 3.64, 3.3, 1.16, s.elapsed - flash < 0.21 ? '#fff7a9' : gold, 0, 0, -0.36);
        label('×2', ...D.project(2.25, y(gate), 0.48), 19, gold);
        cannon();
        const landing = s.x * land;
        for (let j = 2; j < 13; j++) {
          const t = j * land / 13;
          D.jewel(s.x * t, y(t), z(t), 0.18, 0.18, 0.18, '#fff');
        }
        const aim = Math.abs(landing - bucket(s.elapsed + land)) < 1;
        D.ring(landing, 1.38, rim, 0.84, 0.84, 0.62, aim ? '#69ff45' : '#fff', 0, 0, Math.PI / 2);
        for (const b of balls) {
          const offset = b.split ? 0.66 * (b.t - gate) : 0;
          D.ball(b.vx * b.t + offset, y(b.t), z(b.t), 0.5, 0.5, 0.5, b.split ? '#ffef41' : '#ff4d7d');
        }
        bar(397, 509, 166, 1 - cd / 0.47, '#83fa42', 13);
        if (!s.shots) label(aiming ? 'أفلت للإطلاق' : 'صوّب أمام الدلو', 158, 375, 21);
      }
    };
  }
);

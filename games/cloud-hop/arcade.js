'use strict';
Arcade(
  {
    slug: 'cloud-hop',
    bg: 'clouds',
    hero: 'marsh',
    prop: 'cloud',
    // The spring and the trio of floating coins belong to this title only.
    intro(D, jump, t) {
      const x = -5.47, lift = 0.14 + 0.59 * jump;
      D.cyl(x, 0.04, 0, 1.93, 0.19, 1.93, '#7148ce');
      for (let n = 0; n < 24; n++) {
        const a = n * Math.PI / 4, b = (n + 1) * Math.PI / 4;
        D.rod(
          x + 0.56 * Math.cos(a), 0.14 + lift * n / 24, 0.56 * Math.sin(a),
          x + 0.56 * Math.cos(b), 0.14 + lift * (n + 1) / 24, 0.56 * Math.sin(b), 0.104, '#ac83ff'
        );
      }
      D.cyl(x, 0.17 + lift, 0, 1.97, 0.247, 1.97, '#9b74fe');
      D.cyl(x, 0.31 + lift, 0, 1.6, 0.067, 1.6, '#e9cdff');
      D.shadow(x, 0, 4.37 - jump * 0.4);
      D.toy('marsh', x, 2.09 + jump * 0.854, 0, 3.71, 0.55 + Math.sin(t * 1.38) * 0.32,
        t * 4, null, 0.08 * Math.sin(t * 2 - 1));
      D.toy('cloud', -x, 1.06, 0, 3.61);
      for (let j = -1; j <= 1; j++)
        D.toy('coin', -x + 1.09 * j, 2.63 - 0.32 * j * j + 0.18 * Math.sin(t + j),
          0, 1.05, 0.58 * Math.sin(t + j * 0.3));
    },
    tag: 'اقفز بين الغيوم واجمع النجوم',
    keys: '[←] [→] توجيه · [مسافة] قفز · أو المس السحابة التالية'
  },
  ({ s, p, axis, down, clamp, D, gain, hurt, sound, reduced }) => {
    const clouds = [{ x: 0, z: 0, y: 0 }];
    s.life = 3;
    s.goal = 8 + s.level * 2;
    s.x = 0;
    s.z = 0;
    s.y = 0;
    s.help = 'اقفز إلى الحلقة الزرقاء أو المسها';
    const size = 3.36 - s.level * 0.12;
    for (let i = 1; i <= s.goal; i++)
      clouds.push({
        x: Math.sin(i * 1.3) * (i === 1 && s.level === 1 ? 1.15 : 1.98),
        z: -4 * i,
        y: i * 0.48,
        move: i > 3 ? Math.min(1, s.difficulty) * 0.93 : 0
      });
    let flight = 0,
      camera = 0,
      buffer = 0,
      aimOffset = null;
    const cx = (i, t = s.elapsed) => clouds[i].x + (clouds[i].move || 0) * Math.sin(t * 1.8 + i);
    let drawnX, drawnAxis, drawnHud;
    const hud = () => +(s.elapsed < 2.65) + (s.combo >= 3 && s.elapsed - s.last < 1.5 ? 2 : 0);
    function announce() {
      const next = s.done + 1;
      const dx = next <= s.goal ? cx(next) - s.x : 0;
      const direction = Math.abs(dx) < 0.6 ? 'أمامك' : dx < 0 ? 'إلى اليسار' : 'إلى اليمين';
      s.announcement = 'النجوم ' + s.done + ' من ' + s.goal + '، القلوب ' + s.life +
        (next <= s.goal ? '، السحابة التالية ' + direction + (clouds[next].move ? ' وتتحرّك' : '') : '');
    }
    announce();
    // A tap selects a point on the platform. Keep that offset as the
    // platform moves, independent of camera travel or screen size.
    function aim(x, y) {
      const to = clouds[s.done + 1];
      if (to) aimOffset = D.pick(x, y, to.z, true).x - cx(s.done + 1);
    }
    function sky(t) {
      // Each island is anchored in the course, so a near waterfall passes
      // quicker than a far cloud bank. Carry the terrain up the 12% grade.
      for (let j = Math.floor(-camera / 11) - 1; j <= Math.floor(-camera / 11) + 4; j++) {
        const side = j % 2 ? 1 : -1, z = -11 * j - 4, y = -z * 0.12;
        const x = side * (8.4 + Math.sin(j) * 1.25);
        D.cone(x, y - 3.26, z, 5.07, 5.2, 5.07, '#785caa', 0, Math.PI);
        D.cyl(x, y - 0.61, z, 5.27, 0.61, 5.27, '#80dd48');
        for (let n = -1; n <= 1; n++) {
          const h = n ? 1.7 : 2.8;
          D.box(x + n * 1.13, y + 0.05, z, 0.28, 0.89, 0.28, '#96553d');
          D.cone(x + n * 1.13, y + h * 0.5, z, 1.47, h, 1.47, n ? '#11b991' : '#06a67d');
        }
        D.box(x - side * 1.28, y - 0.31, z + 0.79, 2.56, 0.09, 0.93, '#42e5fb');
        D.glow(x - side * 2.38, y - 6.31, z + 0.79, 0.4, 12, 1.01, '#43c8ff');
        D.hill(x - side * 2.38, y - 12, z + 0.79, 4.57, 1.78, 3.56, '#e3fcff');
        D.hill(x - side * 3.46, y - 11.48, z + 0.94, 1.47, 1.44, 2.65, '#fff');
        for (let n = 0; n < 4; n++)
          D.glow(x - side * 2.61, y - 0.86 - (n * 2.31 + t * 3.7) % 9.24, z + 0.5 + n % 2 * 0.51,
            0.07, 0.95, 0.17, '#b4ffff');
        const bx = -side * (12 + Math.cos(j) * 2);
        // Keep the distant cloud banks distinct from scalloped landing pads.
        D.hill(bx, y + 0.4, z - 10, 9.6, 2.17, 3.41, '#e7faff');
        D.hill(bx + side * 0.67, y + 0.94, z - 10, 5.6, 2.93, 3.56, '#e7faff');
      }
    }
    function step(dt) {
      const dx = axis().x;
      if (dx) aimOffset = null;
      const from = clouds[s.done],
        to = clouds[s.done + 1];
      if (!to) return;
      if (!flight) s.x += cx(s.done) - cx(s.done, s.elapsed - dt);
      if (p.active && aimOffset !== null)
        s.x += clamp(cx(s.done + 1) + aimOffset - s.x, -dt * 7, dt * 7);
      else s.x += dx * dt * 6;
      s.x = clamp(s.x, -4.56, 4.56);
      if (!flight) {
        s.x = clamp(s.x, cx(s.done) - 1.18, cx(s.done) + 1.18);
        if (buffer > 0 || down('Space', 'ArrowUp', 'KeyW')) {
          flight = 0.001;
          sound.jump(0.8);
          buffer = 0;
        }
      }
      if (flight) {
        flight = Math.min(1, flight + dt / 0.91);
        s.z = from.z - 4 * flight;
        s.y = from.y + 0.48 * flight + Math.sin(flight * Math.PI) * 2.27;
        if (flight >= 1) {
          flight = 0;
          aimOffset = null;
          if (Math.abs(s.x - cx(s.done + 1)) < size * 0.49) {
            const perfect = Math.abs(s.x - cx(s.done + 1)) < 0.55;
            gain(...D.project(s.x, s.y + 0.6, s.z), 1, perfect ? 25 : 10);
          } else {
            hurt(480, 360, 'اقترب من الوسط!');
            s.x = cx(s.done);
            s.z = from.z;
            s.y = from.y;
          }
          announce();
        }
      }
      buffer -= dt;
      camera += (s.z - camera) * dt * 6;
    }
    return {
      step,
      // Later stages keep moving their platforms even with reduced motion.
      resting() {
        return reduced() && s.level === 1 && !flight && buffer <= 0 && Math.abs(s.z - camera) < 0.001 &&
          drawnX === s.x && drawnAxis === axis().x && drawnHud === hud();
      },
      key(k) {
        if (['ArrowUp', 'KeyW', 'Space'].includes(k)) buffer = 0.2;
      },
      down(x, y) {
        aim(x, y);
        if (!flight) buffer = 0.2;
      },
      move(x, y) {
        if (flight || p.held) aim(x, y);
      },
      reset() {
        aimOffset = null;
        buffer = 0;
      },
      draw() {
        drawnX = s.x;
        drawnAxis = axis().x;
        drawnHud = hud();
        D.eye(s.x * 0.34, 4.8 - camera * 0.12, 7.6 + camera, s.x * 0.24, 1.52 - camera * 0.12, camera - 3.7, 45);
        const t = reduced() ? 0 : s.elapsed;
        sky(t);
        for (let i = Math.max(0, s.done - 2); i < clouds.length; i++) {
          const a = clouds[i],
            x = cx(i);
          const distance = i - s.done - flight;
          if (distance < 5) D.cloud(x, a.y - 0.28, a.z, size, size, size, '#fff');
          else D.ball(x, a.y - 0.45, a.z, size, size * 0.37, size, '#fff');
          if (i === s.done + 1) {
            const span = 1.63 + (reduced() ? 0 : Math.sin(s.elapsed * 4) * 0.09);
            D.ring(x, a.y + 0.085, a.z, span, span, 0.26, '#079efc', 0, 0, Math.PI / 2);
            // A small gold marker shows where a straight landing would fall.
            D.jewel(s.x, a.y + 0.26, a.z, 0.32, 0.41, 0.32, '#ff8b19');
          }
          if (i === s.goal) D.flag(x + 0.71, a.y, a.z);
          if (i > s.done) {
            const height = a.y + 1.25 + 0.12 * Math.sin(3 * t + i);
            if (distance < 4) {
              D.toy('coin', x, height, a.z, 1.09, 0.62 * Math.sin(t * 2 + i));
              D.jewel(x + 0.49, height + 0.34, a.z, 0.13, 0.26, 0.13, '#ffffff');
            } else D.star(x, height, a.z, 1.46, 1.46, 0.89, '#ffc719');
          }
          if (Math.abs(s.z - a.z) < size * 0.5) D.shadow(s.x, s.z, 1.82, a.y + 0.087);
        }
        D.toy(
          'marsh',
          s.x,
          s.y + 0.68,
          s.z,
          1.5,
          Math.PI + drawnAxis * 0.28,
          flight * 7,
          undefined,
          drawnAxis * -0.13
        );
      }
    };
  }
);

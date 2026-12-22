'use strict';
Arcade(
  {
    slug: 'troll-level',
    bg: 'jungle',
    hero: 'troll',
    prop: 'bucket',
    tag: 'تجاوز المنصّات الخادعة لتصل إلى العلم',
    keys: '[الأسهم] تحرّك · [مسافة] قفز · أو المس المنصة التالية'
  },
  ({ s, axis, clamp, D, pop, gain, hurt, sound, reduced }) => {
    s.life = 4;
    s.x = 0;
    s.z = 0;
    s.y = 0;
    s.goal = 6 + s.level;
    s.help = 'اقفز بالمسافة أو المس المنصة التالية';
    let target, vy = 0,
      buffer = 0,
      grace = 0.11;
    const tiles = Array.from({ length: s.goal + 1 }, (_, i) => ({
      x: i ? Math.sin(i * 1.51) * 2.1 : 0,
      z: -i * 3.37,
      trap: i > 1 && i < s.goal && i % 2 === 0,
      fall: 0
    }));
    const lake = new THREE.Color('#26c4dc');
    function shore() {
      for (const [i, q] of tiles.entries()) {
        if (q.z > s.z + 5 || q.z < s.z - 23) continue;
        const side = i % 2 ? -1 : 1, x = side * (6.6 + 0.72 * Math.cos(i * 3.7));
        D.cyl(x, -3.73, q.z, 4.7, 0.24, 3.96, '#83f5ef');
        D.cyl(x, -3.57, q.z, 4.22, 0.41, 3.48, '#86cb39');
        D.tree(x, -3.46, q.z, 2.05 + 0.3 * Math.cos(i));
        if (q.z > s.z - 12) {
          D.tree(x + side * 1.18, -3.46, q.z + 0.61, 1.26);
          for (const j of [-1, 1]) {
            D.hill(x - side * 1.05, -3.38, q.z + 0.52 * j, 0.93, 0.8, 1.1, '#32a565');
            D.jewel(x - side * 1.12, -2.99, q.z + 0.52 * j, 0.33, 0.33, 0.33, j < 0 ? '#ff4385' : '#ffd63a');
          }
        }
        for (const j of [-1, 1]) {
          const u = 3.97 * j + Math.cos(i * 1.8) * 0.74;
          D.box(u, -3.66, q.z + j, 1.38, 0.04, 0.09, '#70ebff');
          D.box(u + 0.49, -3.66, q.z + j - 0.39, 0.71, 0.04, 0.09, '#b6f7ff');
        }
      }
    }
    function reset() {
      const a = tiles[s.done];
      s.x = a.x;
      s.z = a.z;
      s.y = 0.1;
      vy = 0;
      buffer = 0;
      target = null;
      grace = 0.12;
      for (const tile of tiles) tile.fall = 0;
    }
    return {
      key(k) {
        if (k === 'Space') {
          target = null;
          buffer = 0.22;
        }
      },
      down(x, y) {
        // Pick just the next island or its floating coin. Preserve the
        // normal take-off window, jump arc and keyboard air control.
        if (grace <= 0) return;
        const next = tiles[s.done + 1];
        if (!next) return;
        const [u, v] = D.project(next.x, 0.52, next.z);
        target = Math.abs(x - u) <= 78 && Math.abs(y - v) <= 64 ? next : null;
        buffer = 0.2;
      },
      step(dt) {
        const a = axis();
        if (a.x || a.y) target = null;
        if (target) {
          a.x = clamp((target.x - s.x) / (dt * 5.38), -1, 1);
          a.y = clamp((target.z - s.z) / (dt * 5.32), -1, 1);
        }
        s.x = clamp(s.x + a.x * dt * 5.38, -6, 6);
        s.z += a.y * dt * 5.32;
        if (grace > 0 && buffer > 0) {
          vy = 7.41;
          buffer = grace = 0;
          sound.jump(0.8);
        }
        buffer -= dt;
        grace -= dt;
        const old = s.y;
        vy -= 19 * dt;
        s.y += vy * dt;
        for (const [i, q] of tiles.entries()) {
          if (q.fall) q.fall += dt;
          if (
            Math.abs(s.x - q.x) > 1.61 ||
            Math.abs(s.z - q.z) > 1.48 ||
            q.fall > 0.98 ||
            old < 0 ||
            s.y > 0 ||
            vy > 0
          )
            continue;
          s.y = 0;
          vy = 0;
          target = null;
          grace = 0.13;
          if (q.trap && !q.fall) {
            q.fall = 0.001;
            pop(480, 126, 'اقفز!');
          }
          if (i > s.done) gain(q.x > 0 ? 708 : 252, 345, i - s.done);
        }
        if (s.y < -3) {
          hurt(480, 349);
          reset();
        }
      },
      reset() {
        if (buffer > 0) target = null;
        buffer = 0;
      },
      draw() {
        D.eye(s.x * 0.58, 7.54, s.z + 7.51, s.x * 0.31, 0, s.z - 2.55, 51);
        D.scenery(shore, shore, lake);
        for (const [i, q] of tiles.entries()) {
          if (q.z > s.z + 5 || q.z < s.z - 22 || q.fall > 1.39) continue;
          const y = Math.min(0, (0.98 - q.fall) * 9), near = q.z > s.z - 10;
          const cap = near ? D.cube : D.box;
          D.box(q.x, y - 0.58, q.z, 2.99, 0.93, 2.65, '#99583a');
          cap(q.x, y - 0.15, q.z, 3.21, 0.3, 2.93, q.trap ? '#ff9c24' : '#79dc31');
          if (near) {
            D.box(q.x, y - 0.38, q.z, 3, 0.16, 2.69, '#e5a05c');
            if (q.trap) {
              for (const side of [-1, 1]) {
                D.box(q.x + side * 0.96, y + 0.01, q.z, 0.11, 0.04, 1.54, '#a23726', side * 0.4);
                D.box(q.x + side * 1.12, y + 0.01, q.z - 0.71, 0.11, 0.04, 0.91, '#a23726', -side * 0.96);
              }
              if (q.fall && q.fall <= 0.98) {
                D.box(q.x, -0.35, q.z + 1.38, 2.7, 0.23, 0.11, '#552545');
                D.box(q.x, -0.35, q.z + 1.46, 2.6 * (1 - q.fall / 0.98), 0.15, 0.08, '#fff67a');
              }
            }
            if (i === s.done + 1)
              for (const side of [-1, 1])
                D.box(q.x + side * 0.24, y + 0.024, q.z + 0.81, 0.65, 0.045, 0.19, '#fff', -side * 0.6);
          }
          if (i === s.goal) D.flag(q.x, 0, q.z);
          if (i > s.done && i < s.goal) {
            if (near) D.toy('coin', q.x, 0.91, q.z, 0.83, reduced() ? 0 : Math.sin(s.elapsed * 2));
            else D.cyl(q.x, 0.91, q.z, 0.76, 0.12, 0.76, '#ffd323', 0, 0, Math.PI / 2);
          }
        }
        D.shadow(s.x, s.z, 1.88);
        D.toy('runner', s.x, s.y + 0.71, s.z, 1.42, Math.PI + axis().x * 0.34, s.z * 4);
        D.cyl(4.4, 0.67, s.z - 6.3, 1.83, 0.21, 1.83, '#7648ea');
        D.toy('troll', 4.4, 1.6, s.z - 6.3, 1.74, -0.35, reduced() ? 0 : s.elapsed * 3);
      }
    };
  }
);

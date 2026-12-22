'use strict';
Arcade(
  {
    slug: 'candy-rope',
    bg: 'sugar',
    hero: 'monster',
    prop: 'candy',
    tag: 'اقطع الحبال وأطعم الوحش',
    keys: '[اسحب] أو [←] [→] للقطع · زر [أفلت] أو [مسافة] لإفلات الحلوى'
  },
  ({ s, p, clamp, dist, D, hurt, finish, sound, reduced, label, text, ink, box, oval }) => {
    const target = s.level === 1 ? 0 : (s.level % 2 ? 1 : -1) * (1.02 + 0.22 * s.level);
    const cream = '#fff3d4', raspberry = '#ee2363', lime = '#9dee23';
    s.z = 0;
    s.life = 4;
    s.cuts = 0;
    s.noHint = true;
    const hint = !target ? 'اقطع الحبلين' : target < 0 ? 'اقطع الحبل الأيمن أولًا' : 'اقطع الحبل الأيسر أولًا';
    const caught = (x, y) => (x - target) ** 2 + (y - 1.24) ** 2 < 1.25 ** 2;
    const lost = (x, y) => y < 0.22 || Math.abs(x) > 9;
    const tick = 1 / 60;
    let vx, vy, ropes, last;
    const single = () => ropes[0].on !== ropes[1].on;
    const buttonX = () => ropes[0].on ? 846 : 114;
    // Check the same collision circle and fixed steps as a real release.
    // The candy can enter the mouth well before reaching its centre height.
    function forecast() {
      let x = s.x, y = s.y, speed = vy;
      do {
        speed -= 12 * tick;
        x += vx * tick;
        y += speed * tick;
        if (caught(x, y)) return true;
      } while (!lost(x, y));
      return false;
    }
    function cue() {
      s.ready = forecast();
      s.announcement = s.ready ? 'اقطع الآن! اضغط مسافة أو المس زر أفلت' : 'انتظر التأرجح';
    }
    function reset() {
      s.x = 0;
      s.y = 4.34;
      vx = vy = 0;
      last = null;
      s.ready = !target;
      s.announcement = hint;
      ropes = [-1, 1].map(side => ({ x: side * 3.53, y: 7.46, len: Math.hypot(3.53, 3.12), on: true }));
    }
    reset();
    function snip(r) {
      if (!r.on) return;
      r.on = false;
      r.at = s.elapsed;
      r.endX = s.x;
      r.endY = s.y;
      s.cuts++;
      if (single()) cue();
      else s.announcement = 'أفلتّ الحلوى';
      sound.whoosh(0.68);
    }
    function cut(x, y) {
      const q = D.pick(x, y, 0, true);
      const a = last || q;
      last = q;
      for (const r of ropes) {
        if (!r.on) continue;
        const dx = r.x - s.x, dy = r.y - s.y;
        const t = clamp(((q.x - s.x) * dx + (q.y - s.y) * dy) / (dx * dx + dy * dy), 0, 1);
        if (dist(s.x + dx * t, s.y + dy * t, q.x, q.y) < 0.39) {
          snip(r);
          continue;
        }
        // A fast swipe can skip over the entire string between two events.
        // Intersect finite segments on the vertical plane of the pendulum.
        const ux = q.x - a.x, uy = q.y - a.y;
        const det = ux * dy - uy * dx;
        if (Math.abs(det) < 1e-8) continue;
        const ax = s.x - a.x, ay = s.y - a.y;
        const stroke = (ax * dy - ay * dx) / det;
        const rope = (ax * uy - ay * ux) / det;
        if (stroke >= 0 && stroke <= 1 && rope >= 0 && rope <= 1) snip(r);
      }
    }
    const wall = new THREE.Color('#56b7c2');
    function shop() {
      // Spun-sugar stalls frame the swing. Keep the middle of the wall quiet.
      for (let i = -7; i <= 7; i++) {
        const c = i % 2 ? cream : raspberry;
        D.box(i * 1.5, 9.86, -1.8, 1.5, 2.5, 1.45, c);
        D.cyl(i * 1.5, 8.65, -1.8, 1.5, 1.45, 1.16, c, 0, 0, Math.PI / 2);
      }
      for (const side of [-1, 1]) {
        for (let i = 0; i < 3; i++) {
          const x = side * (6.05 + i * 1.44), y = [2.91, 5.24, 3.87][i];
          const c = ['#ff7a25', raspberry, '#7354ef'][i];
          D.cyl(x, y / 2, -1.72, 0.14, y, 0.14, cream);
          D.cyl(x, y, -1.63, 1.79, 0.38, 1.79, c, 0, 0, Math.PI / 2);
          D.cyl(x, y, -1.42, 1.47, 0.09, 1.47, cream, 0, 0, Math.PI / 2);
          D.star(x, y, -1.35, 1.44, 1.44, 0.58, c, 0, side * 0.25);
        }
        for (let i = 0; i < 4; i++)
          D.star(side * (4.94 + (i % 2) * 1.9), 1.44 + i * 1.8, -2.91, 0.69, 0.69, 0.69, cream, 0, i);
      }
      D.box(0, -0.36, 0, 22, 0.72, 6.7, '#f77195');
      D.box(0, 0.01, 0, 22, 0.06, 6.68, cream);
      D.box(0, -0.32, 3.36, 22, 0.11, 0.14, raspberry);
      D.cyl(target, 0.11, 0, 3.36, 0.16, 2.74, '#922b87');
      D.cyl(target, 0.21, 0, 3.22, 0.08, 2.61, '#ffaf39');
    }
    function friend(ready) {
      const t = reduced() ? 0 : s.elapsed;
      const lift = 0.045 * Math.sin(t * 3.6);
      D.shadow(target, 0, 2.64, 0.26);
      D.group(target, 1.24 + lift, 0, 1, clamp((s.x - target) * 0.14, -0.54, 0.54), 0, -0.18, () => {
        D.ball(0, 0, 0, 2.38, 1.86, 1.94, lime);
        for (const i of [-1, 1]) {
          D.cone(i * 0.68, 0.83, 0, 0.46, 0.88, 0.43, cream, 0, -i * 0.56);
          D.ball(i * 0.49, -0.82, 0.32, 0.66, 0.33, 0.58, '#67bc14');
          D.ball(i * 1.06, ready ? 0.06 : -0.37, 0.18, 0.49, 0.65, 0.42, lime, 0, -0.6 * i);
          D.ball(i * 0.42, 0.34, 0.8, 0.29, 0.42, 0.22, ink);
          D.ball(i * 0.42 - 0.03, 0.43, 0.89, 0.11, 0.11, 0.09, '#fff');
          D.ball(i * 0.72, 0.03, 0.74, 0.33, 0.14, 0.16, '#ff689c');
        }
        D.ball(0, -0.18, 0.9, ready ? 1.27 : 0.83, ready ? 0.85 : 0.48, 0.27, '#381139');
        D.ball(0, ready ? -0.41 : -0.3, 1.01, ready ? 0.73 : 0.47, 0.21, 0.09, '#ff4c81');
        if (ready) for (const i of [-1, 1]) D.cone(i * 0.26, 0.08, 1.04, 0.18, 0.21, 0.16, cream, 0, Math.PI);
      });
    }
    return {
      resting() { return reduced() && ropes[0].on && ropes[1].on; },
      down(x, y) {
        last = null;
        if (single() && Math.abs(x - buttonX()) <= 100 && Math.abs(y - 452) <= 68) {
          snip(ropes[0].on ? ropes[0] : ropes[1]);
          return;
        }
        // The anchor is a stationary target even when the rope swings away.
        for (const a of ropes) if (a.on) {
          const [u, v] = D.project(a.x, a.y, 0);
          if (dist(x, y, u, v) < 55) {
            snip(a);
            break;
          }
        }
        cut(x, y);
      },
      move(x, y) { if (p.held && last) cut(x, y); },
      up(x, y) { if (last && x != null) cut(x, y); last = null; },
      reset() { last = null; },
      key(k) {
        if (k === 'ArrowLeft' || k === 'Space') snip(ropes[0]);
        if (k === 'ArrowRight' || k === 'Space') snip(ropes[1]);
      },
      step(dt) {
        if (ropes[0].on && ropes[1].on) return;
        vy -= 12 * dt;
        s.x += vx * dt;
        s.y += vy * dt;
        for (const a of ropes) {
          if (!a.on) continue;
          const d = dist(s.x, s.y, a.x, a.y);
          if (d <= a.len) continue;
          const nx = (s.x - a.x) / d, ny = (s.y - a.y) / d;
          s.x = a.x + nx * a.len;
          s.y = a.y + ny * a.len;
          const speed = vx * nx + vy * ny;
          vx -= speed * nx;
          vy -= speed * ny;
        }
        if (caught(s.x, s.y)) {
          s.score = 100 * s.life;
          finish();
        } else if (lost(s.x, s.y)) {
          hurt(480, 342, 'حاول ثانية');
          reset();
        } else if (single()) cue();
      },
      draw() {
        D.eye(0, 4.8, 12.82, 0, 4.1, 0, 40);
        D.scenery(shop, shop, wall);
        const one = single(), size = s.tipSize || 18;
        const speed = vy - 6 * tick;
        const flight = (speed + Math.sqrt(speed * speed + 24 * Math.max(0, s.y - 1.24))) / 12;
        const ready = one ? s.ready : Math.abs(s.x - target) < 0.98;
        if (one) for (let j = 1; j <= 6; j++) {
          const t = j * flight / 7;
          D.jewel(s.x + vx * t, s.y + speed * t - 6 * t * t, 0, 0.2, 0.2, 0.2, ready ? '#ffff8a' : '#41588b');
        }
        for (const a of ropes) {
          D.cyl(a.x, a.y, -0.21, 0.83, 0.5, 0.83, a.on ? '#a444d4' : '#826197', 0, 0, Math.PI / 2);
          const f = a.on ? 1 : reduced() ? 0 : Math.max(0, 1 - (s.elapsed - a.at) / 0.18);
          if (f > 0) {
            const x = a.on ? s.x : a.x + (a.endX - a.x) * f, y = a.on ? s.y : a.y + (a.endY - a.y) * f;
            D.rod(a.x, a.y, 0, x, y, 0, 0.17, '#733329');
            D.rod(a.x, a.y, 0.066, x, y, 0.066, 0.074, '#ffcf45');
          }
          if (a.on) {
            const [u, v] = D.project(a.x, a.y, 0);
            oval(u, v, 29, 29, '#7427ac', '#fff', 3);
            text(a.x < 0 ? '←' : '→', u, v, 40, '#fff', null);
          }
        }
        friend(ready);
        D.group(s.x, s.y, 0, 1, 0, s.x * 0.56, 0, () => {
          D.ball(0, 0, 0, 1.07, 1.07, 1.02, raspberry);
          D.cyl(0, 0, 0, 1.086, 0.31, 1.086, '#ffe4a3', 0, 0.47);
          D.ball(-0.13, 0.26, 0.42, 0.24, 0.16, 0.14, '#fff');
          for (const i of [-1, 1]) D.cone(i * 0.67, 0, 0, 0.69, 0.49, 0.59, '#fa3e77', 0, i * Math.PI / 2);
        });
        if (one) {
          const x = buttonX(), color = ready ? '#ffda37' : '#fff';
          label(ready ? 'اقطع الآن!' : 'انتظر التأرجح', 480, 86, Math.max(size, 23), color);
          box(x - 86, 417, 172, 76, ink, 38);
          box(x - 86, 411, 172, 76, color, 38);
          text('أفلت', x, 451, 33, ink, null);
        } else if (ropes[0].on) label(hint, 480, 86, Math.max(size, 21));
      }
    };
  }
);

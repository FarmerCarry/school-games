'use strict';
Arcade(
  {
    slug: 'blob-battle',
    bg: 'sugar',
    hero: 'blob',
    prop: 'monster',
    tag: 'اجمع الحلوى وكُل الصغار وتجنّب القرون',
    keys: '[اسحب] أو [الأسهم] حركة · [انقر] أو [مسافة] اندفاع'
  },
  ({ s, p, axis, clamp, rand, dist, D, label, bar, gain, hurt, sound, reduced }) => {
    s.x = s.z = s.boost = s.dashes = s.bites = 0;
    s.size = 1.46;
    s.goal = 15 + s.level * 6;
    s.life = 3;
    s.announcement = 'اجمع الحلوى وكُل الصغار. تجنّب أصحاب القرون. الهدف ' + s.goal;
    const sky = new THREE.Color('#ffa0dd');
    const ink = '#31204d', pink = '#fa4281', cream = '#fff9da', cyan = '#16bfd7';
    const food = s.sweets = Array.from({ length: 72 }, (_, i) => ({
      x: (i % 9 - 4) * 2.68 + rand(-0.68, 0.68),
      z: (Math.floor(i / 9) - 3.5) * 2.53 + rand(-0.58, 0.58),
      type: i % 3, wait: 0
    }));
    const bots = s.bots = Array.from({ length: 6 }, (_, i) => ({
      x: (i % 3 - 1) * 7.4, z: i % 2 ? -6 : 6, size: 1.18 + i * 0.39
    }));
    let angle = 0, dashX = 0, dashZ = 0, dragged, hand, lastBite = -1, stride = 0;
    const pad = (x, y) => x > 735 && y > 405;
    function dashTo(x, y) {
      const q = D.pick(x, y);
      dash(q.x - s.x, q.z - s.z);
    }
    function dash(x, z) {
      if (s.boost > 0) return;
      if (x || z) angle = Math.atan2(x, z);
      dashX = Math.sin(angle);
      dashZ = Math.cos(angle);
      s.boost = 1.45;
      s.dashes++;
      s.announcement = 'اندفاع! ' + s.done + ' من ' + s.goal;
      sound.whoosh(0.9);
    }
    function reset() {
      hand = null;
      dragged = p.active = false;
    }
    function eat(x, z, value) {
      lastBite = s.elapsed;
      s.size += value * 0.046;
      if (value === 3) s.bites++;
      gain(...D.project(x, 1, z), Math.min(value, s.goal - s.done), value === 3 ? 45 : 10);
      if (value === 3 || !(s.done % 5))
        s.announcement = (value === 3 ? 'التهمت صغيرًا، ' : 'جمعت الحلوى، ') + s.done + ' من ' + s.goal;
    }
    function candyIsland() {
      const face = D.panel, flat = -Math.PI / 2;
      // The wafer is tiled in world space, so the moving camera gives a
      // clear sense of direction even when there are no enemies nearby.
      for (let i = -6; i <= 6; i++)
        for (let j = -5; j + (i & 1) <= 5; j += 2)
          face(i * 2, 0, (j + (i & 1)) * 2, 2, 2, 1, '#ffdfa2', 0, 0, flat);
      face(0, -0.012, 0, 26, 22, 1, '#ffebb3', 0, 0, flat);
      face(0, -0.45, 11, 26, 0.89, 1, '#d98145');
      face(0, -0.39, 11.02, 26, 0.22, 1, '#ffe0a2');
      for (const side of [-1, 1]) {
        for (let j = -6; j <= 6; j++) D.box(j * 2, 0.09, side * 10.85, 1.98, 0.2, 0.32, j % 2 ? pink : cream);
        for (let j = -5; j <= 5; j++) D.box(side * 12.84, 0.09, j * 2, 0.32, 0.2, 1.98, j % 2 ? pink : cream);
        for (let j = -2; j <= 2; j++) {
          const x = side * 14.5, z = j * 5;
          D.cyl(x, -0.05, z, 0.16, 1.72, 0.16, cream);
          D.cyl(x, 1.26, z, 1.81, 0.43, 1.81, j % 2 ? pink : '#a850e8', -side * 0.29, 0, 1.04);
          D.star(x, 1.49, z + 0.22, 1.94, 1.94, 0.41, cream, -side * 0.29, 0, -0.53);
        }
      }
      for (let i = 0; i < 42; i++)
        face(i * 7.1 % 45 - 22, -0.83, i % 2 ? -12 - i % 9 : 12 + i % 9, 0.86, 0.21, 1,
          i % 3 ? '#fac3ec' : '#fffad0', 0.4 * i, 0, flat);
    }
    function jelly(a, hero, t) {
      const threat = !hero && a.size >= s.size;
      const color = hero ? s.grace > 0.4 ? '#9df5ff' : cyan : threat ? '#f13966' : '#76d939';
      const bounce = reduced() ? 0 : hero ? 0.07 * Math.sin(stride) : 0.045 * Math.sin(t * 6 + a.size * 5);
      const open = hero && s.elapsed - lastBite < 0.19;
      D.shadow(a.x, a.z, a.size * 1.47, 0, a.size * 1.17);
      D.group(a.x, a.size * 0.38, a.z, a.size, hero ? 0.31 * Math.sin(angle) : 0, 0, -0.57, () => {
        D.ball(0, 0, 0, 1 - bounce, 0.88 + bounce, 0.9, color);
        for (const i of [-1, 1]) {
          D.ball(i * 0.199, 0.071, 0.404, 0.092, 0.142, 0.078, ink);
          if (threat) {
            D.cone(i * 0.29, 0.361, 0.07, 0.18, 0.33, 0.19, cream, 0, -i * 0.29);
            D.box(i * 0.202, 0.165, 0.388, 0.19, 0.05, 0.069, ink, 0, i * 0.42);
          } else {
            D.jewel(i * 0.287, -0.019, 0.368, 0.13, 0.087, 0.078, '#ff9b99');
          }
        }
        D.ball(0, -0.07, 0.441, open ? 0.4 : 0.20, open ? 0.31 : 0.12, 0.054, ink);
        if (hero) {
          D.ball(0.212, 0.261, 0.278, 0.15, 0.093, 0.068, '#beffff', 0, -0.43);
          D.cyl(0, 0.434, 0, 0.45, 0.13, 0.38, '#ffad11');
          for (let i = -1; i <= 1; i++)
            D.cone(i * 0.15, 0.543, 0, 0.16, i ? 0.21 : 0.32, 0.17, '#ffe127', 0, -i * 0.26);
          D.jewel(0, 0.46, 0.21, 0.131, 0.16, 0.09, pink);
        } else if (!threat) {
          D.box(0, 0.485, 0, 0.05, 0.19, 0.055, '#177e36');
          D.jewel(0.106, 0.54, 0, 0.35, 0.16, 0.23, '#198850', 0, 0.48);
        }
      });
    }
    return {
      key(k) {
        if (k === 'Space') {
          const a = axis();
          dash(a.x, a.y);
        }
      },
      touch(type, id, x, y) {
        if (type === 'pointerdown') {
          p.active = false;
          if (hand?.moved) dashTo(hand.x, hand.y);
          else if (pad(x, y)) dash();
          else if (!hand) hand = { id, sx: x, sy: y };
        } else if (hand?.id === id) {
          if (type === 'pointermove') {
            hand.x = x;
            hand.y = y;
            if (dist(x, y, hand.sx, hand.sy) > 12) hand.moved = true;
          } else {
            if (type === 'pointerup' && !hand.moved && dist(x, y, hand.sx, hand.sy) <= 12) dashTo(x, y);
            hand = null;
          }
        }
      },
      down(x, y) {
        dragged = pad(x, y);
        p.active = false;
        if (dragged) dash();
      },
      move(x, y) {
        if (p.held && dist(x, y, p.sx, p.sy) > 12) dragged = true;
        p.active = p.held ? dragged && !pad(p.sx, p.sy) : !pad(x, y);
      },
      up(x, y) {
        if (!dragged && dist(x, y, p.sx, p.sy) <= 12) dashTo(x, y);
        dragged = p.active = false;
      },
      reset,
      step(dt) {
        const a = axis();
        if (a.x || a.y) p.active = false;
        const q = hand?.moved && !a.x && !a.y ? D.pick(hand.x, hand.y) : p.active ? D.pick(p.x, p.y) : null;
        const x = q ? q.x - s.x : a.x, z = q ? q.z - s.z : a.y;
        const d = Math.hypot(x, z), fast = s.boost > 1.24;
        if (!fast && d > 0.15) angle = Math.atan2(x, z);
        const v = dt * (fast ? 15 : d > 0.15 ? Math.min(1, d) * 5.9 : 0);
        stride += v * 3;
        s.x = clamp(s.x + (fast ? dashX : Math.sin(angle)) * v, -12, 12);
        s.z = clamp(s.z + (fast ? dashZ : Math.cos(angle)) * v, -10, 10);
        s.boost = Math.max(0, s.boost - dt);
        for (const f of food) {
          if (f.wait > 0) {
            f.wait = Math.max(0, f.wait - dt);
            if (!f.wait && dist(s.x, s.z, f.x, f.z) < 4) f.wait = 1;
          } else if (dist(f.x, f.z, s.x, s.z) < s.size * 0.48 + 0.29) {
            eat(f.x, f.z, 1);
            f.wait = 4;
            if (s.done === s.goal) return;
          }
        }
        for (const [i, b] of bots.entries()) {
          const angle = s.elapsed * 0.94 + i * 1.29;
          b.x = clamp(b.x + Math.sin(angle) * dt * 2.08, -11.7, 11.7);
          b.z = clamp(b.z + Math.cos(angle) * dt * 1.91, -9.7, 9.7);
          if (dist(s.x, s.z, b.x, b.z) >= (b.size + s.size) * 0.435) continue;
          if (s.size > b.size) eat(b.x, b.z, 3);
          else if (hurt(...D.project(s.x, s.size, s.z), 'تجنّب القرون!'))
            s.announcement = 'تجنّب القرون! القلوب المتبقية ' + s.life;
          b.z = s.z < 0 ? 7.82 : -7.82;
          b.x = rand(-10, 10);
          if (s.done === s.goal || !s.life) return;
        }
      },
      draw() {
        D.eye(s.x, 9.72 + s.size, s.z + 8.8, s.x, 0.11, s.z, 48);
        D.scenery(candyIsland, candyIsland, sky);
        const t = reduced() ? 0 : s.elapsed;
        for (const f of food) {
          if (f.wait) continue;
          if (!f.type) D.jewel(f.x, 0.36, f.z, 0.74, 0.92, 0.7, '#0db6dd', t);
          else {
            D.jewel(f.x, 0.32, f.z, 0.66, 0.54, 0.61, f.type === 1 ? pink : '#9742cd', 0, 0, 0.65);
            for (const i of [-1, 1]) D.point(f.x + i * 0.36, 0.32, f.z, 0.29, 0.3, 0.29, '#f45d48', 0, i * Math.PI / 2);
          }
        }
        for (const bot of bots) jelly(bot, false, t);
        if (stride || s.boost) {
          const d = 0.6 * s.size + 0.24, fast = s.boost > 1.24;
          for (const side of [-1, 1]) {
            D.panel(s.x + Math.sin(angle) * d + side * Math.cos(angle) * 0.15, 0.04,
              s.z + Math.cos(angle) * d - side * Math.sin(angle) * 0.15,
              0.47, 0.14, 1, fast ? pink : '#167494', angle + side * 0.73, 0, -Math.PI / 2);
          }
        }
        jelly(s, true, t);
        label(s.boost ? 'شحن' : 'اندفع', 836, 460, Math.max(28, s.tipSize || 0), s.boost ? cream : '#89f6fc', 156);
        bar(758, 501, 156, 1 - s.boost / 1.45, cyan);
      }
    };
  }
);

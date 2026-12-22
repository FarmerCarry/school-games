'use strict';
Arcade(
  {
    slug: 'sandwich-tower',
    bg: 'kitchen',
    hero: 'sandwich',
    prop: 'chef',
    tag: 'أسقط المكوّنات وسط الطبق',
    keys: '[مسافة] أو [انقر] للإسقاط',
    players: 2,
    duo: 'المس جهتك أو استخدم المسافة لليسار و Enter لليمين'
  },
  ({ s, D, gain, hurt, finish, sound, reduced, label, gold }) => {
    const solo = s.players === 1;
    const wall = new THREE.Color('#59b4ab');
    s.life = solo ? 4 : 0;
    s.goal = 6 + s.level;
    s.drops = 0;
    s.noHint = true;
    s.announcement = solo ? 'أسقط المكوّن عندما يشير السهم إلى الأسفل' : s.help;
    const towers = (s.towers = Array.from({ length: s.players }, (_, i) => ({
      base: solo ? 0 : i ? 4.17 : -4.17,
      parts: [0],
      fall: 0,
      speed: 0,
      dx: 0,
      feedback: '',
      until: 0
    })));
    const height = i => 0.47 + i * 0.34;
    const offset = t => t.dx - t.parts.at(-1);
    const choose = x => drop(towers[solo || x < 480 ? 0 : 1]);
    function drop(t) {
      if (t.fall) return;
      // Release the ingredient at the position the player actually saw.
      // The simulation can advance several ticks between GPU submissions.
      if (t.shown != null) t.dx = t.shown;
      t.shown = null;
      t.fall = 6;
      t.speed = 3;
      s.drops++;
      sound.whoosh(0.65);
    }
    function land(t) {
      const distance = Math.abs(offset(t)), precise = distance < 0.39;
      t.fall = 0;
      t.until = s.elapsed + 0.55;
      if (distance >= 1.35) {
        t.feedback = 'حاول ثانية';
        if (solo) hurt(...D.project(t.base, 2.46, 0), 'في الوسط!');
        else sound.error();
        return;
      }
      if (precise) t.dx = t.parts.at(-1);
      t.feedback = precise ? 'ممتاز!' : '';
      t.parts.push(t.dx);
      gain(...D.project(t.dx + t.base, height(t.parts.length), 0), solo ? 1 : 0, precise ? 25 : 10);
    }
    function diner() {
      // A tiled splashback, shelf and condiment bottles behind the counter.
      for (let j = -8; j <= 8; j++)
        D.panel(j * 1.55, 4, -5.947, 0.048, 12, 1, '#a8f3d9');
      for (let j = 0; j <= 6; j++)
        D.panel(0, j * 1.55, -5.88, 30, 0.05, 1, '#a8f3d9');
      D.box(0, 1.31, -4.89, 26, 0.35, 1.89, '#b3432d');
      D.box(0, 1.53, -4.89, 26, 0.12, 2.02, '#fff1c7');
      for (const k of [-1, 1]) {
        for (let i = 0; i < 3; i++) {
          const x = k * (7.42 + 1.24 * i), h = 1.88 + i * 0.33;
          D.cyl(x, 1.59 + h / 2, -4.87, 1.09, h, 1.09, ['#ff3343', '#ffbb09', '#259553'][i]);
          D.cyl(x, 1.47 + h / 2, -4.87, 1.19, 0.74, 1.19, '#fff1c7');
          D.cone(x, 1.92 + h, -4.87, 0.81, 0.78, 0.81, '#fff');
        }
        for (let i = 0; i < 5; i++)
          D.box(k * (0.57 + i * 1.14), 0.03, 2.88, 0.57, 0.04, 1.18, '#fb6b65');
      }
      D.box(0, -0.23, 0, 28, 0.46, 8, '#ffd28e');
      D.box(0, -0.12, 3.58, 28, 0.32, 0.42, '#b14c2c');
      D.box(0, 0.009, 2.88, 26, 0.012, 1.18, '#fffbdd');
    }
    function layer(x, y, i) {
      if (i === 0 || i === s.goal) {
        // The last drop closes the sandwich with a domed sesame bun.
        D.cyl(x, y - 0.043, 0, 2.79, 0.254, 2.79, '#e67c25');
        if (i === 0) D.cyl(x, y + 0.12, 0, 2.74, 0.1, 2.74, '#ffbc52');
        else {
          D.ball(x, y + 0.13, 0, 2.81, 0.89, 2.81, '#ffa529');
          for (let j = 0; j < 13; j++) {
            const r = Math.sqrt(j / 13), a = j * 2.4;
            D.jewel(x + Math.cos(a) * 1.29 * r, y + 0.58 - 0.3 * r * r, Math.sin(a) * r * 1.29,
              0.21, 0.098, 0.12, '#fff5bc', a);
          }
        }
      } else if (i % 4 === 1) {
        D.cyl(x, y, 0, 2.64, 0.34, 2.64, '#58bb25');
        for (let j = 0; j < 10; j++) {
          const a = j * Math.PI / 5;
          D.jewel(x + Math.sin(a) * 1.24, y + (j % 2 ? 0.05 : -0.05), Math.cos(a) * 1.24,
            1.12, 0.44, 0.77, j % 2 ? '#98ed2e' : '#47c328', a, 0, 0.15);
        }
      } else if (i % 4 === 2) {
        D.cyl(x, y, 0, 2.82, 0.34, 2.82, '#813520');
        for (let j = -2; j <= 2; j++)
          D.box(x + j * 0.47, y + 0.17, 0, 0.14, 0.022, 2.46 - j * j * 0.17, '#55201c');
      } else if (i % 4 === 3) {
        D.box(x, y, 0, 2.51, 0.34, 2.51, '#ffce05', 0.44);
        for (let j = -1; j <= 1; j++)
          D.cyl(x + j * 0.68, y + 0.17, j * 0.3, 0.33, 0.018, 0.33, '#ff8f00');
      } else {
        D.cyl(x, y, 0, 2.69, 0.34, 2.69, '#e82a26');
        D.cyl(x, y + 0.17, 0, 2.35, 0.019, 2.35, '#ff6753');
        for (let j = 0; j < 7; j++) D.jewel(x + Math.sin(j) * 0.77, y + 0.18, Math.cos(j) * 0.77,
          0.29, 0.05, 0.14, '#ffc163', j);
      }
    }
    return {
      down: choose,
      touch(type, id, x) {
        if (type === 'pointerdown') choose(x);
      },
      key(k) {
        if (k === 'Space' || k === 'KeyS') drop(towers[0]);
        if (k === 'ArrowDown' || k === 'Enter') drop(towers[1] || towers[0]);
      },
      step(dt) {
        let landed = false;
        const swing = Math.sin(s.elapsed * s.pace * 2.12) * (solo ? 2.75 : 2.52);
        for (const t of towers) {
          if (t.fall) {
            t.speed += dt * 29;
            t.fall -= dt * t.speed;
            if (t.fall <= height(t.parts.length)) {
              land(t);
              landed = true;
            }
          }
          // The new ingredient must start on the rail, even on the very
          // frame the previous one lands. Otherwise its aim flashes green.
          if (!t.fall) t.dx = swing;
        }
        if (!landed) return;
        s.announcement = towers.map((t, i) => (solo ? '' : 'اللاعب ' + (i + 1) + '، ') +
          (t.until > s.elapsed && t.feedback ? t.feedback + ' ' : '') + (t.parts.length - 1) + ' من ' + s.goal).join('. ');
        if (!solo) {
          // Resolve the tick as a whole so a shared finish favours neither side.
          const [left, right] = towers.map(t => t.parts.length - 1);
          s.status = left + ' - ' + right;
          if (left === s.goal && right === s.goal) finish(true, 'تعادل!');
          else if (left === s.goal || right === s.goal) finish(true, 'فاز اللاعب ' + (left === s.goal ? 1 : 2) + '!');
        }
      },
      draw() {
        D.eye(0, 6, 14.6, 0, 3.48, 0, 35);
        D.scenery('diner', diner, wall);
        for (const [i, t] of towers.entries()) {
          const dx = offset(t), ok = Math.abs(dx) < 1.35, precise = Math.abs(dx) < 0.39, x = t.base + t.dx;
          const hue = i ? '#ff75b7' : '#2788ff';
          D.shadow(t.base, 0, 5.74);
          D.cyl(t.base, 0.12, 0, 4.5, 0.22, 4.5, hue);
          D.cyl(t.base, 0.239, 0, 4.22, 0.13, 4.22, '#fffefa');
          t.parts.forEach((v, j) => layer(t.base + v, height(j), j));
          if (t.parts.length <= s.goal) layer(x, t.fall || 6, t.parts.length);
          if (!t.fall && t.parts.length <= s.goal) {
            t.shown = t.dx;
            D.box(x, 7.48, 0, 0.099, 2.45, 0.099, '#482854');
            D.box(x, 6.32, 0, 0.57, 0.29, 0.46, hue);
            const target = t.base + t.parts.at(-1), y = height(t.parts.length);
            for (const k of [-1, 1]) {
              D.box(target + k * 1.35, y, 0, 0.08, 0.32, 1.25, '#41246c');
              D.box(target + k * 1.13, y - 0.13, 0, 0.49, 0.08, 1.25, '#41246c');
            }
            // The arrow follows the ingredient. Its direction still works
            // when the two colours are difficult to distinguish.
            if (ok) for (let h = 4.32; h > y + 0.16; h -= 0.45)
              D.box(x, h, 0, 0.08, 0.21, 0.08, precise ? gold : '#fffeed');
            label(ok ? '↓' : dx > 0 ? '←' : '→', ...D.project(x, 5, 0), 32, precise ? gold : ok ? '#86f754' : '#ff9776', 47);
          }
          const message = t.until > s.elapsed && t.feedback;
          const guide = solo ? 'أسقط عند ظهور السهم ↓' : (i ? 'اللاعب ٢' : 'اللاعب ١') + '   ' + (t.parts.length - 1) + '/' + s.goal;
          label(message || guide, solo ? 480 : i ? 727 : 233, 504, 22,
            message ? gold : solo ? '#fff' : i ? '#ffaad3' : '#98e6ff');
        }
        if (solo) {
          D.shadow(-5.37, 0, 3.94);
          D.toy('chef', -5.37, 1.69, 0, 3.3, 0.62, reduced() ? 0 : s.elapsed * 3);
        }
      }
    };
  }
);

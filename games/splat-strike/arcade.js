'use strict';
Arcade(
  {
    slug: 'splat-strike',
    bg: 'town',
    hero: 'paint',
    prop: 'water',
    tag: 'لوّن الآليين قبل عبورهم الخط الأصفر',
    keys: '[WASD] حركة · [انقر] أو [F] طلاء · [G] بالون · [مسافة] قفز'
  },
  ({ s, p, axis, down, clamp, rand, ink, gold, D, oval, bar, label, text, gain, hurt, sound, reduced }) => {
    s.goal = 10;
    s.life = 5;
    s.x = 0;
    s.z = 4;
    s.h = s.fired = s.bomb = 0;
    s.armed = false;
    let vy = 0, cool = 0, gesture = '', pointing = false, yaw = Math.PI;
    const bots = (s.bots = Array.from({ length: 4 }, (_, i) => ({ x: i * 3 - 4.5, z: -4 - i * 1.5, phase: i * 2 })));
    const shots = (s.shots = []), spots = [];
    const pink = '#ff207b', blue = '#1560ba', mint = '#0edbb7';
    function jump() {
      if (s.h || vy) return;
      vy = 7;
      sound.jump(0.93);
    }
    // Mouse and touch aim at a projected robot. Keyboard players line up
    // horizontally and see the same reticle before choosing to fire.
    function target() {
      let best = Infinity, bot;
      for (const b of bots) {
        const [u, v] = D.project(b.x, 1, b.z);
        const radius = Math.max(p.touch ? 34 : 24, Math.abs(v - D.project(b.x, 2.1, b.z)[1]));
        const miss = pointing ? Math.hypot(p.x - u, p.y - v) / radius : Math.abs(b.x - s.x) / 1.6;
        if (miss <= 1 && miss < best) {
          best = miss;
          bot = b;
        }
      }
      return bot;
    }
    function fire(big) {
      if (cool > 0 || (big && s.bomb > 0)) return;
      if (big) {
        s.bomb = 3;
        s.armed = false;
      }
      const bot = target();
      const q = bot ? { x: bot.x, y: 1, z: bot.z }
        : pointing ? D.pick(p.x, p.y, -8, true) : { x: s.x, y: 1, z: -8 };
      const x = s.x, y = s.h + 1.17, z = s.z - 0.3;
      const rate = 31 / Math.hypot(q.x - x, q.y - y, q.z - z);
      if (bot) {
        // Lead the current sideways motion during the short flight.
        q.x += Math.sin(bot.phase + (s.elapsed + 0.5 / rate) * 1.91) * 1.73 / rate;
        q.z += (0.62 + s.level * 0.096) / rate;
      }
      yaw = Math.atan2(q.x - x, q.z - z);
      shots.push({ x, y, z, vx: (q.x - x) * rate, vy: (q.y - y) * rate, vz: (q.z - z) * rate, big, age: 0 });
      s.fired++;
      cool = 0.17;
      sound.pop(big ? 1 : 0.65);
    }
    const sky = new THREE.Color('#5ac3ff');
    function paintYard() {
      D.box(0, -0.24, -3.2, 16, 0.46, 23.8, '#b8d9ef');
      D.box(0, 0, 1, 15, 0.022, 0.2, '#ffb300');
      for (let i = -3; i <= 3; i++)
        D.box(i * 2, 0.003, -6.3, 0.041, 0.02, 14.24, '#e4f4ff');
      for (let i = 0; i < 7; i++)
        D.box(0, 0.004, -i * 2 - 0.91, 15, 0.02, 0.036, '#e4f4ff');
      // Painted backstop with alternating lanes and a skyline beyond it.
      D.box(0, 1.93, -14.4, 16.6, 4.3, 0.64, '#4368a8');
      D.box(0, 4.13, -14.39, 16.8, 0.17, 0.83, '#ffe9b2');
      for (let i = -3; i <= 3; i++) {
        const x = i * 2.31, c = [pink, blue, mint, '#ffbb2b'][Math.abs(i)];
        D.box(x, 2, -14, 2.16, 4, 0.14, c);
        for (const side of [-1, 1])
          D.box(x + side * 0.29, 3, -13.88, 0.81, 0.21, 0.13, '#fff', 0, -side * 0.69);
      }
      for (const side of [-1, 1]) {
        D.hill(side * 10, 5.1, -22, 6.4, 1.56, 2.7, '#fff');
        D.hill(side * 10 - 0.63, 5.75, -22, 3.37, 1.85, 2.8, '#fff');
        D.box(side * 7.94, 0.68, -3, 1.07, 1.67, 22.3, blue);
        D.box(side * 7.94, 1.57, -3, 1.12, 0.13, 22.3, '#fff');
        for (let i = 0; i < 7; i++) {
          const z = 5.7 - i * 3.12;
          D.box(7.38 * side, 0.73, z, 0.097, 1.25, 2.85, (i % 2 ? mint : '#139cfa'));
          const h = 4 + ((i * 2.57) % 5);
          D.box(side * (11.9 + i), h / 2 - 1, -i * 4, 4.2, h, 4, i % 2 ? '#7cbbdb' : '#acdff0');
          for (let j = 0; j < 3; j++) {
            const y = h - 2 - j * 1.22;
            if (y > 0) D.panel(side * (9.78 + i), y, -i * 4, 3.06, 0.57, 1, '#5291bc', -side * Math.PI / 2);
          }
          if (i % 2 === 0) {
            const x = 8.03 * side;
            D.cyl(x, 2.17, z, 1.09, 1.15, 1.09, i % 4 ? gold : pink);
            D.cyl(x, 2.76, z, 1.17, 0.1, 1.17, '#fff');
            D.cyl(x, 2.82, z, 0.97, 0.07, 0.97, i % 4 ? gold : pink);
          }
        }
      }
    }
    return {
      key(k) {
        if (k === 'Space') jump();
        if (k === 'KeyG' || k === 'KeyF') fire(k === 'KeyG' || s.armed);
      },
      down(x, y) {
        pointing = false;
        if (y >= 431 && x <= 196) {
          if (s.bomb <= 0) {
            s.armed = !s.armed;
            sound.select();
          }
        } else if (y >= 431 && x >= 817) jump();
        else if (y > 453) gesture = 'move';
        else {
          pointing = true;
          gesture = 'paint';
          fire(s.armed);
        }
      },
      move(x, y) {
        if (!p.held && !p.touch) pointing = y < 431;
      },
      up() {
        gesture = '';
        if (p.touch) pointing = false;
      },
      reset() {
        gesture = '';
        pointing = s.armed = false;
      },
      step(dt) {
        let { x, y } = axis();
        if (gesture === 'move') {
          x = clamp((p.x - p.sx) / 52, -1, 1);
          y = clamp((p.y - p.sy) / 52, -1, 1);
        }
        if ((x || y) && !gesture && p.touch) pointing = false;
        s.x = clamp(s.x + x * dt * 6, -6.6, 6.6);
        s.z = clamp(s.z + y * dt * 5, 2.15, 6);
        vy -= 18 * dt;
        s.h = Math.max(0, s.h + vy * dt);
        if (!s.h) vy = 0;
        cool -= dt;
        s.bomb = Math.max(0, s.bomb - dt);
        if (down('KeyF') || (gesture === 'paint' && p.held)) fire(s.armed);
        for (const b of bots) {
          b.x = clamp(b.x + Math.sin(b.phase + s.elapsed * 1.91) * 1.73 * dt, -6.66, 6.66);
          b.z += dt * (0.62 + s.level * 0.096);
          if (b.z > 1) {
            if (s.h < 0.25) hurt(480, 300);
            b.z = -12;
          }
        }
        for (let i = shots.length - 1; i >= 0; i--) {
          const q = shots[i];
          q.x += q.vx * dt;
          q.y += q.vy * dt;
          q.z += q.vz * dt;
          q.age += dt;
          let hit = false;
          for (const b of bots) {
            if (Math.hypot(b.x - q.x, q.y - 1, b.z - q.z) >= (q.big ? 2.34 : 1.21)) continue;
            gain(...D.project(b.x, 1, b.z));
            hit = true;
            b.x = rand(-5.5, 5.5);
            b.z = -12;
            if (!q.big || s.done >= s.goal) break;
          }
          if (hit || q.y < 0 || q.z < -14 || Math.abs(q.x) > 7.25 || q.age > 1.1) {
            if ((hit || q.y <= 0) && Math.abs(q.x) < 7.3) {
              spots.push({ x: q.x, z: q.z, size: q.big ? 3.25 : 1.42, t: s.elapsed });
              if (spots.length > 16) spots.shift();
            }
            shots.splice(i, 1);
          }
        }
      },
      draw() {
        D.eye(s.x * 0.22 + 0.82, 5.56 + s.h * 0.28, 11.5 + s.z * 0.25, s.x * 0.22, 0.32, -3.5, 42);
        D.scenery('yard', paintYard, sky);
        for (const q of spots) {
          const age = s.elapsed - q.t;
          D.cyl(q.x, 0.044, q.z, q.size, 0.032, q.size * 0.8, pink);
          if (age < 0.38 && !reduced()) for (let i = 0; i < 6; i++) {
            const r = q.size * (0.24 + age * 1.52);
            D.jewel(q.x + Math.cos(i * 1.047) * r, (0.38 - age) * (2 + i), q.z + Math.sin(i * 1.047) * r,
              0.22, 0.45, 0.22, pink, i);
          }
        }
        for (const b of bots) {
          D.shadow(b.x, b.z, 2.84);
          D.toy('bot', b.x, 1, b.z, 2, 0, s.elapsed * 5);
          if (b.z > -0.8) label('!', ...D.project(b.x, 2.48, b.z), 20, gold, 34);
        }
        D.shadow(s.x, s.z, 2.73);
        D.toy('paint', s.x, 1 + s.h, s.z, 2, yaw, (s.x + s.z) * 3);
        for (const q of shots) {
          const size = q.big ? 0.94 : 0.43;
          D.ball(q.x, q.y, q.z, size, size, size, pink);
        }
        const b = target();
        const [u, v] = b ? D.project(b.x, 1, b.z) : pointing ? [p.x, p.y] : D.project(s.x, 1, -5);
        const size = s.armed ? 27 : 15;
        oval(u, v, size, size, null, ink, 6);
        oval(u, v, size, size, null, b || s.armed ? gold : '#fff', 3);
        oval(u, v, 3, 3, '#fff', ink, 1);
        label(s.armed ? 'اختر هدفًا' : s.bomb ? 'بالون  ' + Math.ceil(s.bomb) : 'بالون', 104, 476, 23,
          s.armed ? gold : s.bomb ? '#b8cde2' : '#fff', 154);
        bar(36, 500, 136, 1 - s.bomb / 3, pink, 13);
        label('قفز', 881, 484, 28, gold, 110);
        if (gesture === 'move') {
          oval(p.sx, p.sy, 32, 32, null, ink, 4);
          oval(p.sx + clamp(p.x - p.sx, -26, 26), p.sy + clamp(p.y - p.sy, -26, 26), 14, 14, '#fff', ink);
        } else text('اسحب هنا للتحرّك', 480, 507, 18);
      }
    };
  }
);

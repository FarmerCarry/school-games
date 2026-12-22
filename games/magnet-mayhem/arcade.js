'use strict';
Arcade(
  {
    slug: 'magnet-mayhem',
    bg: 'neon',
    hero: 'magnet',
    prop: 'bot',
    tag: 'ادفع خصمك خارج الحلبة قبل أن يدفعك',
    keys: '[الأسهم] أو [اسحب] حركة · [مسافة] أو [انقر] دفع',
    players: 2,
    duo: 'الأول WASD ومسافة · الثاني الأسهم وEnter'
  },
  api => {
    const { p, s, reduced, D, label, bar, dist } = api;
    const cream = '#fffadd', aqua = '#27f1f8', coral = '#ff5161', yellow = '#ffd626', night = '#211745';
    const radius = 5.4, range = 3.72, recharge = 1.12, warning = 0.83 - s.difficulty * 0.35;
    const color = a => a.i ? coral : aqua;
    const space = new THREE.Color('#2c1c5c'), flat = -Math.PI / 2;
    const padX = i => s.players === 1 ? 852 : i ? 774 : 186;
    const fire = i => game.key(i ? 'Enter' : 'Space');
    const drag = Kit.arenaTouch(api, (i, x, y) => {
      if (Math.abs(x - padX(i)) > 106 || y < 420) return false;
      fire(i);
      return true;
    }, fire);
    const hint = globalThis.matchMedia?.('(pointer: coarse)').matches ? 'اسحب في نصفك وانقر للدفع' : s.help;
    let settled = false;
    function orbit() {
      // Neon track and edge ticks sit just inside the physical boundary.
      for (let i = 0; i < 40; i++) {
        const a = i * Math.PI / 20, x = Math.sin(a), z = Math.cos(a);
        D.box(x * 5.2, 0.044, z * 5.2, 0.75, 0.072, 0.29, i % 5 ? '#7e68ec' : yellow, a);
        if (i % 2 === 0) D.panel(x * 4.61, 0.055, z * 4.61, 0.09, 0.32, 1, '#c68fff', a, 0, flat);
        if (i % 5 === 0) D.box(x * 5.32, -0.44, z * 5.32, 1.31, 0.36, 0.33, '#5439af', a);
      }
      for (let i = 0; i < 24; i++) {
        const a = i * Math.PI / 12;
        D.panel(Math.sin(a) * 2.65, 0.043, Math.cos(a) * 2.65, 0.63, 0.075, 1, '#9d72ff', a, 0, flat);
      }
      D.star(0, 0.044, 0, 3.67, 3.67, 0.09, '#c7a7ff', 0, 0, -Math.PI / 2);
      D.cyl(0, -0.36, 0, radius * 2, 0.74, radius * 2, '#50369a');
      D.cyl(0, -0.81, 0, 10.42, 0.22, 10.42, aqua);
      D.cyl(0, -1.12, 0, 9.94, 0.42, 9.94, '#41215c');
      for (let i = 0; i < 74; i++) {
        const x = (i * 5.62 % 32) - 16, z = (i * 9.71 % 30) - 19;
        if (Math.abs(x) > 5.7 || z < -8)
          D.jewel(x, -2.6 - i % 4, z, 0.11 + i % 3 * 0.1, 0.24, 0.17, i % 2 ? '#ffe080' : '#bbe7ff');
      }
      D.hill(-9.46, -3.1, -6.52, 4.75, 4.75, 4.75, '#f75692');
      D.ring(-9.46, -3.1, -6.52, 8.61, 8.61, 1.26, '#ffac30', 0.55, 0, 1.15);
      D.hill(9.86, -3, -4.58, 4.4, 4.4, 4.4, '#5976f6');
      for (const [x, z, size] of [[9.3, -3.8, 1.3], [10.77, -4.76, 0.95], [10.8, -3.64, 0.61]])
        D.cyl(x, -1.23, z, size, 0.29, size, '#4452ae');
    }
    function robot(a) {
      const shell = color(a), lit = !a.cool, charge = s.bot === a && s.warning > 0;
      const pulse = !reduced() && lit ? 0.048 * Math.sin(s.elapsed * 4.2 + a.i) : 0;
      D.group(a.x, 0.91 + pulse, a.z, 1, 0.21 * Math.sin(a.yaw), 0, -0.49, () => {
        D.cube(0, 0, 0, 1.37, 1.29, 1.06, shell);
        D.cube(0, 0.09, 0.37, 1.17, 0.85, 0.55, night);
        D.box(0, 0.73, 0, 0.11, 0.45, 0.1, night);
        D.jewel(0, 1, 0, 0.39, 0.4, 0.39, charge ? coral : yellow);
        for (const side of [-1, 1]) {
          D.box(side * 0.24, 0.11, 0.66, 0.135, 0.31, 0.06, lit ? '#fff' : shell, 0, charge ? side * 0.5 : 0);
          D.cyl(side * 0.34, -0.61, 0, 0.49, 0.34, 0.6, night);
          D.cyl(side * 0.34, -0.8, 0, 0.36, 0.14, 0.39, lit ? yellow : '#887bb4');
        }
        // The poles light when the magnet has recharged.
        D.box(0, -0.59, 0.75, 1.44, 0.21, 0.3, shell);
        for (const side of [-1, 1]) {
          D.box(side * 0.68, -0.37, 0.75, 0.24, 0.59, 0.31, shell);
          D.box(side * 0.68, -0.01, 0.75, 0.25, 0.22, 0.33, lit ? cream : '#806797');
        }
      });
    }
    const game = Kit.arena({ ...api, axis: drag.axis }, 'neon', 'magnet', ({ hurt, sound, people, solo, main, separation, score }) => {
      s.life = solo ? 3 : 0;
      s.goal = 3 + s.level;
      s.announcement = (solo ? s.help : hint) + '، الهدف ' + s.goal;
      s.rings = s.hits = s.warning = 0;
      s.noHint = true;
      const rival = solo ? (s.bot = { i: 1, yaw: 0 }) : people[1];
      const all = [main, rival], waves = [];
      let resetAt = 0;
      function lineUp() {
        s.warning = 0;
        resetAt = s.elapsed;
        p.active = false;
        drag.reset();
        for (const a of all) {
          a.vx = a.vz = 0;
          a.cool = s.elapsed ? 0.62 : 0;
          a.x = solo ? 0 : a.i ? 2.55 : -2.55;
          a.z = solo ? a.i ? -4.34 : 0.94 : 0;
        }
        if (solo) {
          const angle = (s.done + s.errors) * 2.32;
          rival.x = 4.34 * Math.sin(angle);
          rival.z = -4.34 * Math.cos(angle);
          main.z *= Math.cos(angle);
          main.x = -0.94 * Math.sin(angle);
        }
      }
      lineUp();
      function pulse(a) {
        if (a.cool) return;
        const b = all[1 - a.i], d = separation(a, b);
        waves.push({ x: a.x, z: a.z, color: color(a), t: 0 });
        s.rings++;
        a.cool = recharge;
        s.announcement = (solo ? a === main ? 'موجتك' : 'موجة الخصم' : 'موجة اللاعب ' + (a.i + 1)) +
          (d > range ? ' خارج المدى' : ' أصابت الهدف');
        sound.whoosh(0.87);
        if (d > range) return;
        s.hits++;
        // Interrupting a telegraphed attack reflects its stored energy.
        const thrust = a === s.bot ? 23 + 5 * s.difficulty : s.warning ? 31 : 25.6;
        b.vx += (d ? (b.x - a.x) / d : 1) * thrust;
        b.vz += (d ? (b.z - a.z) / d : 0) * thrust;
        if (b === s.bot) s.warning = 0;
        sound.impact(0.62);
      }
      function cpu(dt) {
        const a = rival;
        a.cool = Math.max(0, a.cool - dt);
        const d = separation(main, a);
        const speed = s.warning ? 0.78 : 2.13 + 1.1 * s.difficulty;
        const scale = speed / Math.max(0.4, d), drag = Math.exp(-dt * 5);
        a.vx = a.vx * drag + (main.x - a.x) * scale * (1 - drag);
        a.vz = a.vz * drag + (main.z - a.z) * scale * (1 - drag);
        a.x += a.vx * dt;
        a.z += a.vz * dt;
        if (!a.cool && d < 3.14) {
          if (!s.warning) {
            s.warning = warning;
            s.announcement = main.cool ? 'ابتعد!' : 'اعكس الموجة!';
          }
          s.warning = Math.max(0, s.warning - dt);
          if (!s.warning) pulse(a);
        } else s.warning = 0;
      }
      return {
        open: true, pointer: true, drag: 5, act: pulse,
        camera() { D.eye(0, 12.8, 10.7, 0, 0, 0.23, 43); },
        avatar: robot,
        step(dt) {
          if (solo) cpu(dt);
          const d = separation(main, rival);
          if (d < 1.48) {
            const push = (1.48 - d) / 2;
            const x = d ? (main.x - rival.x) / d : 1, z = d ? (main.z - rival.z) / d : 0;
            main.x += x * push;
            main.z += z * push;
            rival.x -= x * push;
            rival.z -= z * push;
          }
          for (const a of all) {
            if (Math.hypot(a.x, a.z) <= radius) continue;
            if (solo && a === main) hurt(480, 381, 'عُد إلى الوسط!');
            else score(all[1 - a.i], a.x, a.z);
            s.announcement = solo ? 'النقاط ' + s.done + ' من ' + s.goal + '، القلوب ' + s.life :
              'اللاعب 1 سجّل ' + main.points + '، اللاعب 2 سجّل ' + rival.points;
            lineUp();
            break;
          }
          for (const w of waves) w.t += dt;
          while (waves[0]?.t > 0.35) waves.shift();
        },
        draw() {
          D.scenery(orbit, orbit, space);
          settled = !solo && s.elapsed >= 5 && !drag.active && !waves.length && all.every(a => !a.cool);
          if (solo) {
            D.shadow(rival.x, rival.z, 1.8);
            robot(rival);
          }
          for (const w of waves) {
            const size = range / 0.39 * (1 - (1 - w.t / 0.35) ** 2);
            D.ring(w.x, 0.32, w.z, size, size, 0.41, w.color, 0, 0, Math.PI / 2);
          }
          const ready = separation(main, rival) <= range;
          for (const a of all) {
            if (a.cool || !ready) continue;
            for (let i = 0; i < 4; i++) {
              const u = i * Math.PI / 2 + (reduced() ? 0 : s.elapsed * 2);
              D.jewel(a.x + 1.23 * Math.sin(u), 0.12, a.z + 1.23 * Math.cos(u), 0.29, 0.24, 0.29, yellow);
            }
          }
          if (solo) {
            const prompt = s.warning ? main.cool ? 'ابتعد!' : 'اعكس الموجة!' : ready && !main.cool ? 'ادفع الآن!' : 'اقترب من خصمك';
            if (s.warning || !main.cool && (ready || s.elapsed - resetAt < 2.5))
              label(prompt, 480, 472, Math.max(22, s.tipSize || 0), s.warning ? '#ff978e' : ready ? yellow : cream);
            if (s.warning) bar(390, 435, 180, s.warning / warning, coral, 10);
          } else if (s.elapsed < 5) label(hint, 480, 491, Math.max(21, s.tipSize || 0));
          for (const a of people) {
            const x = padX(a.i);
            const action = (a.cool ? 'شحن' : 'ادفع') + (solo ? '' : ' ' + (a.i + 1));
            label(action, x, 462, 28, a.cool ? '#d1c9ed' : color(a), 176);
            bar(x - 88, 502, 176, 1 - a.cool / recharge, color(a));
            drag.draw(a.i, color(a));
          }
        }
      };
    });
    // Mouse users can also fire by clicking their own half without dragging.
    let dragged;
    return {
      ...game,
      touch: drag.touch,
      resting() {
        return settled && reduced() && !drag.active &&
          s.people.every(a => !a.cool && Math.abs(a.vx) + Math.abs(a.vz) < 0.001);
      },
      down() { dragged = false; p.active = false; },
      move(x, y) {
        if (p.held && dist(x, y, p.sx, p.sy) > 12) dragged = true;
        p.active = p.held && dragged;
      },
      up(x, y) {
        p.active = false;
        if (!dragged && dist(x, y, p.sx, p.sy) <= 12) fire(s.players > 1 && p.sx >= 480 ? 1 : 0);
      },
      reset() { dragged = false; p.active = false; drag.reset(); }
    };
  }
);

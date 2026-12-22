'use strict';
Arcade(
  {
    slug: 'robo-swarm',
    bg: 'neon',
    hero: 'magnet',
    prop: 'bot',
    tag: 'اهرب من الدوائر الحمراء واهزم القائد',
    keys: '[الأسهم] حركة · [مسافة] اندفاع · [اسحب] للحركة أو انقر للاندفاع',
    players: 2,
    duo: 'الأول بالحروف والمسافة، والثاني بالأسهم و Enter'
  },
  (api) => {
    const { s, p, D, axis, clamp, dist, rand, gain, hurt, sound, bar, label, reduced } = api;
    const aqua = '#21faff', pink = '#ff5cbd', red = '#ff3158', gold = '#ffcf20';
    const color = (a) => a.i ? pink : aqua;
    function factory() {
      // Recessed cooling channels surround an elevated assembly platform.
      for (let i = -7; i <= 7; i++) {
        D.box(i * 2, -2, 0, 0.11, 0.15, 24, '#352872');
        D.box(0, -2, i * 2, 28, 0.12, 0.1, '#322064');
      }
      for (let i = -4; i <= 4; i++)
        for (let j = -2; j <= 2; j++)
          D.glow(i * 1.8, -0.016, j * 2, 1.77, 0.032, 1.97, (i + j) % 2 ? '#4f468d' : '#4b4387');
      for (const side of [-1, 1]) {
        const x = side * 8.18, z = side * 5.1;
        D.box(x, 0.11, 0, 0.28, 0.38, 10.47, '#837eeb');
        D.glow(x, 0.31, 0, 0.14, 0.035, 10.47, aqua);
        D.box(0, 0.1, z, 16.4, 0.39, 0.26, '#817ae6');
        D.glow(0, 0.31, z, 16.4, 0.04, 0.12, aqua);
        for (let i = -2; i <= 2; i++) {
          D.box(10.9 * side, -0.62, i * 4, 2.63, 2.66, 3.42, '#272463');
          D.box(10.9 * side, 0.69, i * 4, 2.23, 0.24, 3.03, '#5844ae');
          for (let j = -2; j <= 2; j++)
            D.glow(10.9 * side, 0.824, i * 4 + j * 0.44, 1.62, 0.03, 0.18, i % 2 ? pink : aqua);
          D.box(i * 2.8, -0.23, z, 1.32, 0.53, 0.46, '#373170');
          D.glow(i * 2.8, -0.38, z + 0.24, 0.88, 0.1, 0.09, pink);
        }
        for (const dx of [2.5, 6.5]) {
          D.box(dx * side, -0.36, -7.56, 3.78, 3.57, 2.95, '#392d82');
          D.box(dx * side, 1.51, -7.56, 3.82, 0.29, 3, '#7663ce');
          for (let k = 0; k < 6; k++)
            D.glow(dx * side + k * 0.52 - 1.28, 0.94, -6.06, 0.26, 0.34, 0.11, k < 4 ? aqua : gold);
        }
        for (const i of [-1, 0, 1])
          D.panel(7.58 * side, 0.03, i * 3.5, 0.46, 1.01, 1, '#f4be3e', -0.5, 0, -Math.PI / 2);
      }
      // The camera never looks behind the platform. Fill the seams and
      // service pit last, after the deck and vents have written depth.
      D.glow(0, -0.055, 0, 16.77, 0.02, 10.86, '#271e5d');
      D.panel(0, -0.75, 5.43, 16.77, 1.41, 1, '#201954');
      D.glow(0, -2.1, 0, 54, 0.04, 54, '#19143f');
    }
    const game = Kit.arena(api, 'neon', 'magnet', ({ people, solo, nearest, separation }) => {
      s.goal = 13 + 4 * s.level;
      s.life = 5;
      s.dashes = 0;
      const bots = s.bots = [], shots = [], alerts = s.alerts = [];
      let wave = 0, nextAlert = 2.8, launched = 0;
      function damage(b, a) {
        if (b.hp && !--b.hp) {
          gain(...D.project(b.x, 1, b.z));
          a.points++;
        }
      }
      function spawn(boss) {
        const hp = boss ? (9 + s.level) * s.players : 1 + Math.floor(s.level / 4);
        const side = Kit.pick([-1, 1]);
        const b = { x: boss ? 0 : side * 7.33, z: boss ? -3.91 : rand(-4, 4), hp, max: hp, boss };
        if (separation(b, nearest(b, people)) < 2.4) {
          if (boss) b.z *= -1;
          else b.x *= -1;
        }
        bots.push(b);
        if (boss) s.boss = b;
        launched++;
      }
      spawn(false);
      wave = 0.92 / s.pace;
      return {
        open: true,
        pointer: true,
        act(a, k) {
          if (a.cool) return;
          const v = axis(a.i, solo);
          if (k === 'click') {
            const q = D.pick(p.x, p.y);
            v.x = q.x - a.x;
            v.y = q.z - a.z;
          }
          if (v.x || v.y) a.yaw = Math.atan2(v.x, v.y);
          a.cool = 1;
          a.dash = ++s.dashes;
          a.vx = Math.sin(a.yaw) * 34;
          a.vz = Math.cos(a.yaw) * 34;
          sound.whoosh(0.81);
        },
        step(dt) {
          for (const a of people) {
            a.x = clamp(a.x, -7.43, 7.43);
            a.z = clamp(a.z, -4.43, 4.43);
          }
          // Reserve the last point for exactly one commander. Never replace a
          // defeated minion while a previous wave can still score the last hit.
          if (launched < s.goal - 1) {
            if ((wave -= dt) <= 0) {
              spawn(false);
              wave += 0.92 / s.pace;
            }
          } else if (!bots.length && !s.boss) spawn(true);
          if (s.elapsed >= nextAlert) {
            for (const a of people)
              alerts.push({ x: a.x, z: a.z, t: 0, delay: (s.boss ? 1.04 : 1.34) / s.pace });
            nextAlert += (s.boss ? 1.57 : 2.66) / s.pace;
            sound.pop(0.42);
          }
          for (let i = alerts.length - 1; i >= 0; i--) {
            const q = alerts[i];
            q.t += dt;
            if (q.t >= q.delay && !q.fired) {
              q.fired = true;
              for (const a of people)
                if (a.cool < 0.7 && separation(a, q) < 1.58) hurt(...D.project(a.x, 1, a.z));
            }
            if (q.t > q.delay + 0.19) alerts.splice(i, 1);
          }
          for (const b of bots) {
            const a = nearest(b, people);
            const d = separation(b, a);
            const step = dt * s.pace * (b.boss ? 1.54 : 2.16);
            if (d > 0.15) {
              b.x += (a.x - b.x) * step / d;
              b.z += (a.z - b.z) * step / d;
            }
            if (d < (b.boss ? 1.43 : 1.02)) {
              if (a.cool >= 0.7) {
                if (b.dash !== a.dash) {
                  b.dash = a.dash;
                  damage(b, a);
                }
              } else hurt(...D.project(a.x, 1, a.z));
            }
          }
          for (const a of people) {
            const b = nearest(a, bots);
            if (!b) continue;
            a.aim = Math.atan2(b.x - a.x, b.z - a.z);
            if (!a.fire || a.fire < s.elapsed) {
              a.fire = s.elapsed + (solo && s.level >= 4 ? 0.26 : 0.37);
              shots.push({ x: a.x, z: a.z, vx: Math.sin(a.aim) * 12, vz: Math.cos(a.aim) * 12, a });
            }
          }
          for (let i = shots.length - 1; i >= 0; i--) {
            const q = shots[i];
            q.x += q.vx * dt;
            q.z += q.vz * dt;
            const b = bots.find((b) => b.hp > 0 && separation(q, b) < (b.boss ? 1 : 0.6));
            if (b) damage(b, q.a);
            if (b || Math.abs(q.x) > 9 || Math.abs(q.z) > 6) shots.splice(i, 1);
          }
          for (let i = bots.length - 1; i >= 0; i--) if (!bots[i].hp) bots.splice(i, 1);
        },
        camera() {
          D.eye(0, 13.4, 11.5, 0, 0, 0.16, 44);
          D.scenery(factory, factory, true);
        },
        draw() {
          for (const q of alerts) {
            // Shrinking brackets meet the cross at impact. Shape and timing
            // communicate the danger even without colour or sound.
            const radius = 1.56 * Math.max(0, 1 - q.t / q.delay);
            for (let i = 0; i < 12; i++) {
              const t = i * Math.PI / 6;
              D.glow(q.x + 1.58 * Math.sin(t), 0.05, q.z + 1.58 * Math.cos(t), 0.67, 0.05, 0.16, red, t);
            }
            for (const side of [-1, 1]) {
              D.glow(q.x, 0.067, q.z, q.fired ? 2.81 : 0.82, 0.05, 0.18, q.fired ? gold : red, side * 0.79);
              D.glow(q.x + radius * side, 0.07, q.z, 0.15, 0.05, 0.88, '#fff');
            }
            if (q.fired) D.glow(q.x, 1.17, q.z, 0.16, 2.3, 0.16, gold);
          }
          for (const b of bots) {
            D.shadow(b.x, b.z, b.boss ? 2.84 : 1.51);
            D.toy('bot', b.x, b.boss ? 1.19 : 0.62, b.z, b.boss ? 2.48 : 1.27,
              0, reduced() ? 0 : s.elapsed * 7, b.boss ? '#ff6339' : '#aa63fd', 0, -0.36);
            if (b.boss) {
              D.star(b.x, 2.77, b.z, 0.84, 0.84, 0.41, gold);
              const x = solo ? 748 : 480;
              label('القائد', x, 476, 18, gold);
              bar(x - 107, 499, 214, b.hp / b.max, red);
            }
          }
          for (const q of shots) D.jewel(q.x, 0.7, q.z, 0.37, 0.37, 0.37, gold);
          for (const a of people) {
            const x = solo ? 480 : a.i ? 766 : 194;
            if (a.cool >= 0.7)
              D.ring(a.x, 0.21, a.z, 2.31, 2.31, 0.52, color(a), 0, 0, Math.PI / 2);
            label(a.cool ? 'شحن' : 'اندفع', x, 476, 18, a.cool ? '#fff' : color(a));
            bar(x - 90, 499, 180, 1 - a.cool, color(a));
          }
        },
        avatar(a) {
          D.group(a.x, 0.7, a.z, 1.46, a.aim ?? 0, 0, 0, () => {
            D.toy('magnet', 0, 0, 0, 1, 0, a.walk, color(a));
            D.box(0, 0.13, -0.31, 0.55, 0.29, 0.08, '#1f2353');
            for (let i = -1; i <= 1; i++)
              D.glow(i * 0.14, 0.13, -0.36, 0.07, 0.18, 0.034, a.cool > (1 - i) / 3 ? '#485189' : gold);
          });
        }
      };
    });
    let dragged;
    return {
      ...game,
      down() { dragged = false; p.active = false; },
      move(x, y) {
        if (p.held && dist(x, y, p.sx, p.sy) > 12) dragged = true;
        p.active = p.held && dragged;
      },
      up(x, y) {
        p.active = false;
        if (!dragged && dist(x, y, p.sx, p.sy) <= 12) game.down(x, y);
      },
      reset() { dragged = false; p.active = false; }
    };
  }
);

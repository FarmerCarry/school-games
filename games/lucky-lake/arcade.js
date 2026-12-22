'use strict';
Arcade(
  {
    slug: 'lucky-lake',
    bg: 'lake',
    hero: 'cat',
    prop: 'fish',
    tag: 'ارمِ قرب السمكة واضغط مجددًا عند العضّة',
    keys: '[انقر] للرمي والسحب · [الأسهم] للتصويب و[مسافة] للرمي والسحب',
    players: 2,
    duo: 'الأول بالحروف والمسافة، والثاني بالأسهم و Enter'
  },
  ({ s, axis, clamp, rand, dist, D, label, bar, gain, finish, sound, reduced }) => {
    const duo = s.players === 2;
    const touchScreen = globalThis.matchMedia?.('(pointer: coarse)').matches;
    const water = new THREE.Color('#20cde3');
    const contacts = new Map();
    const rods = (s.rods = Array.from({ length: s.players }, (_, i) => ({
      x: i ? 3 : -3, z: 0, t: 0, bite: 0, points: 0, casts: 0, index: -1
    })));
    const fish = Array.from({ length: 15 }, (_, i) => ({
      x: -5 + (i % 3) * 5 + rand(-1.05, 1.05),
      z: -3.15 + Math.floor(i / 3) * 1.48 + rand(-0.19, 0.19),
      speed: (i % 2 ? -1 : 1) * rand(0.44, 1.54),
      colour: ['#ff7025', '#6346ec', '#fa2470'][(i + Math.floor(i / 3)) % 3]
    }));
    const windowTime = 1.49 / s.pace;
    s.time = 55;
    s.goal = duo ? 5 : 4 + s.level;
    if (duo) {
      s.status = '0 - 0';
      if (touchScreen) s.help = 'المس نصفك للرمي ثم المسه مجددًا عند العضّة';
    }
    s.announcement = duo
      ? 'اللاعب 1 يسارًا واللاعب 2 يمينًا. ' + s.help
      : 'ارمِ قرب السمكة واسحب عند العضّة. الهدف ' + s.goal;
    function announce(a, message) {
      a.message = message;
      s.announcement = duo ? rods.map((r, i) => 'اللاعب ' + (i + 1) + '، ' + (r.message || 'جاهز')).join('. ') : message;
    }
    function release(a) {
      a.bite = a.t = 0;
      a.index = -1;
    }
    function cast(a) {
      if (!a) return;
      if (a.bite > 0) {
        const b = fish[a.index];
        b.x = b.speed < 0 ? 7.12 : -7.12;
        b.z = rand(-3, 3);
        release(a);
        if (!duo) gain(...D.project(a.x, 0.8, a.z));
        else {
          a.points++;
          s.status = rods[0].points + ' - ' + rods[1].points;
          s.score += 10;
          sound.coin(a.points);
          if (a.points === s.goal) finish(true, a === rods[0] ? 'فاز اللاعب 1!' : 'فاز اللاعب 2!');
        }
        announce(a, 'صيد ناجح، ' + (duo ? a.points : s.done) + ' من ' + s.goal);
      } else if (a.t) {
        release(a);
        announce(a, 'سحبت مبكرًا. ارمِ مجددًا');
        sound.back();
      } else {
        a.t = 0.01;
        a.casts++;
        announce(a, 'انتظر العضّة');
        sound.pop(0.8);
      }
    }
    function aim(a, x, y) {
      if (a.t) return;
      const q = D.pick(x, y, 0.16);
      a.x = clamp(q.x, -7, 7);
      a.z = clamp(q.z, -3.7, 3.45);
    }
    const side = x => duo && x >= 480 ? 1 : 0;
    function throwLine(x, y) {
      const a = rods[side(x)];
      aim(a, x, y);
      cast(a);
    }
    function attract(a, dt) {
      // Reserve a fish for one float until the player reels in or misses.
      // A close cast gets an immediate approach. An empty spot takes longer.
      if (a.index < 0) {
        let nearest = a.t < 1.65 ? 1.62 : Infinity;
        for (let i = 0; i < fish.length; i++) {
          if (rods.some(r => r.index === i)) continue;
          const f = fish[i], d = dist(f.x, f.z, a.x, a.z);
          if (d < nearest) {
            nearest = d;
            a.index = i;
          }
        }
      }
      const f = fish[a.index];
      if (!f) return;
      const dx = a.x - f.x, dz = a.z - f.z, d = Math.hypot(dx, dz);
      if (d > 0.14) f.yaw = Math.atan2(dx, dz);
      const k = Math.min(1, dt * 3.6 / Math.max(d, 0.01));
      f.x += dx * k;
      f.z += dz * k;
      if (d < 0.19 && a.t >= 0.46) {
        a.bite = windowTime;
        announce(a, 'عضّة! اسحب الآن');
        sound.chime(1);
      }
    }
    function lake() {
      D.box(0, 0.06, -12, 54, 0.47, 13, '#78c940');
      for (let i = -6; i <= 6; i++) {
        const x = i * 1.68;
        D.hill(x, 0.01, -5.61, 2.39, 0.75, 1.43, i % 3 ? '#a7dd3b' : '#56bf48');
        if (i % 2) D.tree(x, 0.22, -6.4, 1.25 + 0.1 * Math.abs(i));
        else {
          D.hill(x, 0.17, -9.46, 5.94, 2.49, 2.78, '#5cc843');
          for (let j = -2; j <= 2; j++)
            D.jewel(x + j * 0.38, 0.49, -6.34 + Math.sin(j) * 0.22, 0.22, 0.36, 0.22,
              j % 2 ? '#f2feff' : '#ffdb2e');
        }
        D.box(i * 1.49, 0.1, 5.6, 1.46, 0.34, 3.61, i % 2 ? '#ba6538' : '#d88443');
        for (const side of [-1, 1])
          D.panel(i * 1.49 + 0.47 * side, 0.299, 4.18, 0.086, 0.086, 1, '#643d44', 0, 0, -Math.PI / 2);
      }
      for (const side of [-1, 1]) {
        for (let j = 0; j < 5; j++) {
          const x = (8.25 + 0.36 * Math.sin(j * 3)) * side, z = 3.2 - 1.7 * j;
          D.cyl(x, 0.035, z, 1.09, 0.07, 0.86, '#3fa753');
          D.cyl(x + 0.58 * side, 0.032, z - 0.56, 0.78, 0.065, 0.68, '#81cf36');
          if (j % 2) {
            for (let k = 0; k < 4; k++)
              D.ball(x + Math.sin(k * 1.57) * 0.16, 0.19, z + Math.cos(k * 1.57) * 0.16, 0.27, 0.18, 0.27, '#ffacdc');
            D.ball(x, 0.28, z, 0.26, 0.17, 0.26, '#ffbb14');
          }
        }
        D.cyl(side * 6.02, 0.26, 4.51, 0.65, 1.16, 0.65, '#90482f');
        D.cyl(side * 6.02, 0.85, 4.51, 0.62, 0.09, 0.62, '#ffc076');
        D.cyl(side * 6.02, 0.57, 4.51, 0.68, 0.13, 0.68, '#fff2c4');
      }
      for (let i = 0; i < 38; i++)
        D.panel((i * 7.19) % 17 - 8.5, 0.021, (i * 4.67) % 8.2 - 4.6,
          0.19 + (i % 4) * 0.18, 0.045, 1, i % 2 ? '#5fe4e9' : '#10a8bc', 0, 0, -Math.PI / 2);
    }
    function swimmer(f, t) {
      const wag = Math.sin(t * 7 + f.z);
      D.shadow(f.x, f.z, 1.47, 0, 0.97);
      D.group(f.x, 0.27, f.z, 1, (f.yaw ?? Math.sign(f.speed) * 1.57) + 0.11 * wag, 0, 0, () => {
        D.ball(0, 0, 0, 0.62, 0.61, 1.05, f.colour);
        D.cyl(0, 0, -0.14, 0.624, 0.107, 0.613, '#fff6bb', 0, 0, 1.57);
        for (const side of [-1, 1]) {
          D.jewel(0.12 * side + 0.09 * wag, 0.03, -0.62, 0.42, 0.29, 0.61, '#ffad14', -0.42 * side);
          D.jewel(side * 0.31, -0.05, 0, 0.33, 0.17, 0.43, '#ffb421', -0.6 * side);
          D.ball(side * 0.19, 0.147, 0.29, 0.19, 0.19, 0.19, '#fff');
          D.jewel(side * 0.227, 0.188, 0.329, 0.13, 0.13, 0.13, '#261744');
        }
      });
    }
    return {
      timeout() {
        if (!duo) return finish(false, 'انتهى الوقت!');
        const d = rods[0].points - rods[1].points;
        finish(true, d > 0 ? 'فاز اللاعب 1!' : d < 0 ? 'فاز اللاعب 2!' : 'تعادل!');
      },
      key(k) {
        if (k === 'Space') cast(rods[0]);
        if (k === 'Enter') cast(rods[1]);
      },
      move(x, y) { if (!duo) aim(rods[0], x, y); },
      down: throwLine,
      touch(type, id, x, y) {
        if (type === 'pointermove') return;
        if (type === 'pointerdown') {
          // An extra finger on the same side must not reel in an early cast.
          if (contacts.has(side(x))) return;
          contacts.set(side(x), id);
          throwLine(x, y);
        } else {
          for (const [i, owner] of contacts) if (owner === id) contacts.delete(i);
        }
      },
      reset() { contacts.clear(); },
      step(dt) {
        fish.forEach((f, i) => {
          if (rods[0].index === i || rods[1]?.index === i) return;
          f.yaw = undefined;
          f.x += dt * f.speed;
          if (Math.abs(f.x) > 7.19) {
            f.x = clamp(f.x, -7.19, 7.19);
            f.speed *= -1;
          }
        });
        rods.forEach((a, i) => {
          if (!a.t) {
            const d = axis(i, !duo);
            a.x = clamp(a.x + dt * d.x * 6, -7, 7);
            a.z = clamp(a.z + dt * d.y * 6, -3.7, 3.45);
          } else if (a.bite) {
            if ((a.bite -= dt) <= 0) {
              release(a);
              s.errors++;
              announce(a, 'هربت السمكة. ارمِ مجددًا');
              sound.error();
            }
          } else {
            a.t += dt;
            attract(a, dt);
          }
        });
      },
      draw() {
        D.eye(0, 10.7, 11.8, 0, 0, 0.1, 45);
        D.scenery('pier', lake, water);
        const time = reduced() ? 0 : s.elapsed;
        for (const f of fish) swimmer(f, time);
        rods.forEach((a, i) => {
          const x = i ? 3 : -3, col = i ? '#ff347c' : '#ffda18';
          D.toy(i ? 'bear' : 'cat', x, 1.05, 4.57, 1.53, Math.PI + (x - a.x) * 0.065);
          D.rod(x, 0.93, 4.55, x + 0.34, 2.37, 3, 0.113, '#5d3141');
          const w = a.bite ? 2.12 : 1.66;
          D.ring(a.x, 0.11, a.z, w, w, 0.22, col, 0, 0, 1.57);
          if (a.t) {
            const y = a.bite ? 0.68 : 0.4 + Math.sin(time * 5) * 0.052;
            D.rod(x + 0.34, 2.37, 3, a.x, y, a.z, 0.042, '#fff');
            D.ball(a.x, y, a.z, 0.34, 0.5, 0.34, col);
            D.cyl(a.x, y, a.z, 0.35, 0.095, 0.35, '#fff');
          }
          if (a.bite) {
            const [u, v] = D.project(a.x, 1.39, a.z);
            // Both players may cast at the very same spot. Keep the keys
            // and countdowns separate and in a consistent player order.
            const cx = duo ? x * 44 + 480 : clamp(u, 80, 880);
            const cy = duo ? 477 : Math.max(143, v);
            const cue = !duo ? 'اسحب!' : touchScreen ? 'اسحب ' + (i + 1) : i ? 'Enter' : 'مسافة';
            label(cue, cx, cy, Math.max(22, s.tipSize || 0), i ? '#ff8ebf' : col, 138);
            bar(cx - 68, cy + 31, 136, a.bite / windowTime, col, 14);
          }
        });
      }
    };
  }
);

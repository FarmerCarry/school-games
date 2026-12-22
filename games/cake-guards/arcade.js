'use strict';
Arcade(
  {
    slug: 'cake-guards',
    bg: 'sugar',
    hero: 'cake',
    prop: 'blob',
    tag: 'احمِ الكعكة وابنِ أبراج الحلوى',
    keys: '[انقر] تصويب · [مسافة] إطلاق · [1] [2] [3] أبراج'
  },
  ({ s, p, down, dist, gold, D, label, bar, oval, pop, gain, hurt, sound, reduced }) => {
    s.life = 5;
    s.goal = 15 + s.level * 4;
    s.coins = 8;
    s.shots = 0;
    s.announcement = 'لديك 8 عملات. اختر برجًا من 1 إلى 3 للبناء أو الترقية مقابل 4 عملات.';
    const cloth = new THREE.Color('#ca83dc');
    const spots = s.spots = [
      [-3, 2],
      [0, -2.21],
      [3.4, 2.66]
    ].map(([x, z]) => ({ x, z, power: 0, cool: 0 }));
    const enemies = s.enemies = [], balls = [];
    const path = (x) => Math.sin(x * 0.89) * 1.7;
    const speed = 1.43 * s.pace;
    let wait = 0, cool = 0, aim = Math.PI, wave = 0, mouse, finger;
    const badge = (a) => D.project(a.x, a.power ? 1.58 + a.power * 0.22 : 0.42, a.z);
    const reach = (a) => 3.41 + a.power * 0.46;
    const tower = (x, y) => spots.findIndex((a) =>
      dist(x, y, ...badge(a)) < 32 || dist(x, y, ...D.project(a.x, 0.36, a.z)) < 36 ||
      (a.power && dist(x, y, ...D.project(a.x, 1, a.z)) < 34));
    const pad = (x, y) => x > 735 && y > 410;
    function build(i) {
      const a = spots[i];
      if (s.coins >= 4 && a.power < 3) {
        a.power++;
        s.coins -= 4;
        a.range = 0.94;
        s.announcement = 'البرج ' + (i + 1) + '، المستوى ' + a.power + '، رصيدك ' + s.coins;
        sound.chime(a.power);
      } else {
        const message = a.power === 3 ? 'أعلى مستوى' : 'تحتاج ٤ عملات';
        s.announcement = 'البرج ' + (i + 1) + '، ' + message + '، رصيدك ' + s.coins;
        pop(...badge(a), message);
        sound.error();
      }
    }
    function fire(x, z, q, tower) {
      // Lead a moving target along the actual curve. Do not move a player's
      // manually chosen aim point on empty ground.
      let tx = q.x, tz = q.z;
      if (q.hp) {
        for (let i = 0; i < 2; i++) {
          tx = q.x + speed * dist(tx, tz, x, z) / 13;
          tz = path(tx);
        }
      }
      const angle = Math.atan2(tx - x, tz - z);
      balls.push({ x, z, vx: Math.sin(angle) * 13, vz: Math.cos(angle) * 13, life: 1.3, tower });
      return angle;
    }
    function shoot(auto, point = p) {
      if (cool) return;
      let q = enemies[0];
      if (!auto) {
        let radius = 34;
        q = null;
        for (const e of enemies) {
          const d = dist(point.x, point.y, ...D.project(e.x, 0.6, e.z));
          if (d < radius) { q = e; radius = d; }
        }
        q ??= D.pick(point.x, point.y, 0.6);
      }
      if (!q) return;
      aim = fire(0, 4.28, q, false);
      s.shots++;
      cool = 0.34;
      sound.pop(0.36);
    }
    function bakery() {
      for (const side of [-1, 1]) {
        for (let j = -8; j <= 8; j++) {
          D.box(j * 1.1, 0.09, side * 5.21, 1.09, 0.2, 0.46, j % 2 ? '#ff5175' : '#fff7e2');
          D.panel(j, 0.035, side * (3.74 + 0.55 * Math.sin(j * 4)), 0.31, 0.113, 1,
            ['#fc457c', '#fff9d6', '#04c7c2'][Math.abs(j) % 3], j * 2.44, 0, -Math.PI / 2);
        }
        for (const end of [-1, 1]) {
          const x = side * 8.54, z = end * 4.04;
          D.cyl(x, 0.49, z, 1.28, 0.99, 1.28, '#ff4d82');
          D.cyl(x, 0.52, z, 1.32, 0.26, 1.32, '#fff2c8');
          D.cone(x, 1.64, z, 1.67, 1.63, 1.67, '#6f48de');
          D.jewel(x, 2.55, z, 0.46, 0.46, 0.46, '#ffd500');
        }
      }
      // A wafer path, with each piece turned along the direction of travel.
      for (let j = -18; j <= 16; j++) {
        const x = j * 0.45, dz = path(x + 0.225) - path(x - 0.225);
        const angle = -Math.atan2(dz, 0.45), length = Math.hypot(0.45, dz);
        D.glow(x, 0.052, path(x), length - 0.014, 0.018, 1.18, j % 2 ? '#ffffb4' : '#ffea90', angle);
        D.glow(x, 0.025, path(x), length + 0.41, 0.02, 1.35, '#f68c3e', angle);
      }
      D.cyl(7.15, 0.15, 0, 2.93, 0.2, 2.93, '#fff7f1');
      D.toy('cake', 7.15, 1.04, 0, 2.48);
      for (const a of spots) {
        D.cyl(a.x, 0.18, a.z, 1.58, 0.26, 1.58, '#682daa');
        D.cyl(a.x, 0.33, a.z, 1.46, 0.06, 1.46, '#b25bfb');
      }
      D.cyl(0, 0.2, 4.28, 2.02, 0.38, 2.02, '#443b97');
      D.cyl(0, 0.42, 4.28, 1.72, 0.13, 1.72, '#33cfec');
      // Only the icing and front cut are exposed to the fixed camera.
      D.glow(0, -0.009, 0, 19, 0.018, 10.91, '#ffa1ce');
      D.panel(0, -0.09, 5.455, 19, 0.18, 1, '#fd91be');
      D.panel(0, -0.24, 5.41, 18.91, 0.17, 1, '#ffe5af');
      D.panel(0, -0.56, 5.385, 18.85, 0.57, 1, '#d57033');
      // The clear colour supplies the light squares between the cloth stripes.
      for (let i = -8; i <= 8; i++)
        D.panel(0, -0.84, i * 2, 40, 0.86, 1, '#ad67b9', 0, 0, -Math.PI / 2);
      for (let j = -19; j <= 19; j += 2)
        D.panel(j, -0.85, 0, 1, 36, 1, '#8b4ead', 0, 0, -Math.PI / 2);
    }
    return {
      key(k) {
        if (/^(Digit|Numpad)[1-3]$/.test(k)) build(+k.at(-1) - 1);
        if (k === 'Space') shoot(true);
      },
      down(x, y) {
        const i = tower(x, y);
        mouse = i < 0 ? { auto: pad(x, y) } : null;
        if (mouse) shoot(mouse.auto);
        else build(i);
      },
      touch(type, id, x, y) {
        if (type === 'pointerdown') {
          const i = tower(x, y);
          if (i >= 0) build(i);
          else if (!finger) {
            finger = { id, x, y, auto: pad(x, y) };
            shoot(finger.auto, finger);
          }
        } else if (finger?.id === id) {
          if (type === 'pointermove') { finger.x = x; finger.y = y; }
          else finger = null;
        }
      },
      up() { mouse = null; },
      reset() { mouse = finger = null; },
      step(dt) {
        wait -= dt;
        cool = Math.max(0, cool - dt);
        if (wait <= 0) {
          const hp = 1 + Math.floor(s.level / 3) + (++wave % 5 === 0 ? 2 : 0);
          enemies.push({ x: -8, z: path(-8), hp, max: hp });
          wait += 1.08 / s.pace;
        }
        if (finger) shoot(finger.auto, finger);
        else if (mouse && p.held) shoot(mouse.auto);
        else if (down('Space')) shoot(true);
        for (const a of spots) {
          if (!a.power) continue;
          a.cool -= dt;
          a.range = Math.max(0, a.range - dt);
          if (a.cool > 0) continue;
          const q = enemies.find((e) => dist(a.x, a.z, e.x, e.z) < reach(a));
          if (q) {
            fire(a.x, a.z, q, true);
            a.cool = 1.42 / a.power;
          }
        }
        for (const e of enemies) {
          e.x += dt * speed;
          e.z = path(e.x);
        }
        for (let i = balls.length - 1; i >= 0; i--) {
          const b = balls[i];
          b.life -= dt;
          b.x += dt * b.vx;
          b.z += dt * b.vz;
          const hit = enemies.find((e) => e.hp && dist(e.x, e.z, b.x, b.z) < 0.653);
          if (hit && !--hit.hp) {
            gain(...D.project(hit.x, 1, hit.z));
            s.coins++;
          }
          if (hit || b.life <= 0) balls.splice(i, 1);
        }
        for (let i = enemies.length - 1; i >= 0; i--)
          if (!enemies[i].hp || enemies[i].x > 7.06) {
            if (enemies[i].hp && hurt(...D.project(7.15, 1, 0)))
              s.announcement = 'أصيبت الكعكة، القلوب المتبقية ' + s.life;
            enemies.splice(i, 1);
          }
      },
      draw() {
        D.eye(0, 12.41, 11.54, 0, 0, 0.32, 42);
        D.scenery(bakery, bakery, cloth);
        // Shadow instances live in a separate pool that resets every frame.
        D.shadow(7.15, 0, 3.39, 0.06);
        for (const [i, a] of spots.entries()) {
          D.shadow(a.x, a.z, 2.04, 0.071);
          if (a.power) {
            if (a.range)
              for (let j = 0; j < 32; j++) {
                const t = j * Math.PI / 16;
                const z = a.z + Math.cos(t) * reach(a);
                if (Math.abs(z) < 4.97)
                  D.panel(a.x + Math.sin(t) * reach(a), 0.104, z, 0.34, 0.1, 1, '#fff', t, 0, -Math.PI / 2);
              }
            for (let j = 0; j < a.power; j++)
              D.cyl(a.x, 0.44 + j * 0.21, a.z, 1.16, 0.2, 1.16, j % 2 ? '#ab34ad' : '#ffcf36');
            D.toy('muffin', a.x, 0.86 + a.power * 0.21, a.z, 1.54);
          }
          label(i + 1, ...badge(a), Math.max(20, s.tipSize || 0), a.power === 3 ? '#8ff6c1' : gold, 50);
        }
        for (const e of enemies) {
          const heavy = e.max > 1 + Math.floor(s.level / 3);
          D.shadow(e.x, e.z, 1.46, 0.067);
          D.toy('blob', e.x, 0.58, e.z, heavy ? 1.52 : 1.26, 0.74, reduced() ? 0 : s.elapsed * 7,
            heavy ? '#6323be' : '#0eaab8');
          if (e.max > 1) {
            const [x, y] = D.project(e.x, 1.47, e.z);
            bar(x - 19, y - 7, 38, e.hp / e.max, '#baff52', 11);
          }
        }
        for (const b of balls) D.ball(b.x, 0.68, b.z, 0.43, 0.43, 0.43, b.tower ? gold : '#fff');
        const recoil = reduced() ? 0 : Math.max(0, cool - 0.19);
        D.toy('cannon', 0, 0.96 - recoil, 4.28, 1.64, aim, 0, null, 0, 1.03);
        label('رصيدك ' + s.coins + ' · تكلفة البرج 4', 480, 502, Math.max(20, s.tipSize || 0));
        const active = finger?.auto || mouse?.auto || down('Space');
        label(active ? 'تلقائي' : 'إطلاق', 829, 472, Math.max(28, s.tipSize || 0), active ? '#8ff6c1' : gold, 168);
        if (finger && !finger.auto) {
          oval(finger.x, finger.y, 32, 32, null, '#351858', 7);
          oval(finger.x, finger.y, 32, 32, null, '#fff', 3);
        }
      }
    };
  }
);

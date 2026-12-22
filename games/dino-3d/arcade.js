'use strict';
Arcade(
  {
    slug: 'dino-3d',
    bg: 'jungle',
    hero: 'dino',
    prop: 'egg',
    tag: 'اجمع البيض لتشغّل الزئير الذهبي',
    keys: '[←] [→] مسار · [مسافة] قفز · [↓] انزلاق · أو اسحب'
  },
  (api) => {
    const { D, s, box, oval } = api;
    const sky = new THREE.Color('#69ceff');
    function horizon() {
      // Distant ridges stay on the horizon, palms below follow the bends.
      for (let i = -4; i <= 4; i++) {
        const x = i * 12, h = 8 + Math.cos(i * 4) * 3;
        D.cone(x, 0, -48 + (i % 3) * 3, 23, h * 2, 19, i % 2 ? '#16869b' : '#25a778');
        if (!(i % 2)) {
          D.hill(x + 6, h + 3, -41, 13, 2.6, 4, '#fff');
          D.hill(x + 5, h + 4, -41, 6, 3.8, 4, '#fff');
        }
      }
    }
    return Kit.trackRace(api, {
      theme: 'jungle',
      vehicle: 'dino',
      pace: 11.5,
      colour: '#ffac4b',
      bend: 4,
      lanes: true,
      // Leave enough time to cross both lanes between the last egg in
      // one row and the next obstacle, including during a golden roar.
      laneSpeed: a => Math.max(8.15, a.speed * 0.79),
      grip: 19,
      swipe: 'touch',
      canJump: true,
      upJump: true,
      boostColour: '#ffcc12',
      backdrop() {
        D.scenery('canopy', horizon, sky);
      },
      sideline(x, z, side, i) {
        const j = Math.abs(i / 4 + side);
        const h = 3.65 + 1.21 * Math.sin(j * 5);
        x += side * (0.94 + (j % 3));
        const far = z < -31;
        const trunk = far ? D.box : D.cyl;
        trunk(x, h * 0.5 - 0.22, z, 0.46, h + 0.43, 0.46, '#a36237');
        for (let k = 0; k < 6; k += far ? 2 : 1) {
          const a = k * Math.PI / 3 + j;
          const y = h + (far ? 0 : k % 2 ? -0.18 : 0.2);
          D.box(x + Math.cos(a) * 0.96, y, z - Math.sin(a) * 0.96,
            2.38, far ? 0.55 : 0.32, far ? 1.4 : 0.94, far ? '#42bd47' : k % 2 ? '#19a75c' : '#76d434', a, k % 2 ? -0.31 : 0.15);
        }
        D.cone(x + side * 1.48, 0.5, z, 2.91, 2.07, 2.8, '#28b562');
        if (!far) D.cone(x, 0.12, z, 1.94, 1.13, 1.83, '#87d925');
        if (z > -25) {
          D.shadow(x, z, 4.12, -0.375, 2.61);
          for (const u of [-1, 1]) D.ball(x + u * 0.23, h - 0.39, z + 0.26, 0.46, 0.56, 0.46, '#ff9f12');
        }
      },
      prize(x, y, z) {
        D.ball(x, y, z, 0.65, 0.84, 0.65, '#fff9d4');
        if (z > -26) {
          for (const i of [-1, 1])
            D.ball(x + 0.14 * i, y - 0.08 * i, z + 0.27, 0.22, 0.24, 0.12, '#1bc490');
          D.shadow(x, z, 1.12);
        }
      },
      course: (j) => (j % 3 === 0 ? 'arch' : j % 2 ? 'crate' : 'troll'),
      collect(a) {
        if (++a.energy >= 6) {
          a.energy = 0;
          a.boost = 2.5;
          api.sound.levelUp();
        }
      },
      hud(a) {
        box(369, 480, 222, 48, '#231744', 24, '#fff');
        for (let i = 0; i < 6; i++) {
          const x = 400 + i * 32, filled = i < a.energy;
          oval(x, 504, 10, 14, filled ? '#ffce23' : '#59487d', '#fff2b8', 2);
          if (filled) oval(x - 3, 499, 3, 4, '#fff');
        }
        s.noHint = !!a.boost;
        if (a.boost) {
          const size = Math.max(21, s.tipSize || 0);
          api.label('الزئير الذهبي!', 480, s.hintY, size, '#ffdf26');
          api.bar(381, s.hintY + size + 2, 198, a.boost / 2.5, '#ffde39', 11);
        } else if (api.p.touch && s.elapsed < 5)
          api.label('اسحب لتغيير المسار أو للأسفل للانزلاق', 480, 441, s.tipSize);
      }
    });
  }
);

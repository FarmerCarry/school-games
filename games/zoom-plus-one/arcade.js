'use strict';
Arcade(
  {
    slug: 'zoom-plus-one',
    bg: 'sugar',
    hero: 'runner',
    prop: 'duck',
    tag: 'اضغط للجري واترك للقفز فوق البط',
    keys: '[مسافة] جري · [←] [→] توجيه · اترك للقفز'
  },
  (api) => {
    const { down, p, D, s } = api;
    const running = () => down('ArrowUp', 'KeyW', 'Space') || p.held;
    const icing = ['#37e6de', '#a775ff', '#ff386f', '#ffc32e'];
    return Kit.trackRace(api, {
      theme: 'sugar',
      vehicle: 'runner',
      pace: 10,
      colour: '#fe77b5',
      edge: '#af40df',
      bend: 2,
      coast: true,
      backdrop() {
        for (let j = -4; j <= 4; j++) {
          const x = j * 11, z = -37 + 3 * (j % 2), y = Math.cos(j * 2.4) * 3;
          D.hill(x, y - 3.6, z, 12.4, 14.2, 10, icing[(j + 5) % 4]);
          D.hill(x, y + 2.43, z, 9, 3.8, 9, '#fff5d7');
          if (j % 2) {
            D.hill(x + 4, 9 + y, z, 12, 3, 5, '#fff');
            D.hill(x + 3, 10 + y, z, 6, 4, 5, '#fff');
          }
        }
      },
      sideline(x, z, side, i) {
        // Alternate pairs of sweets between sides to leave the bends clear.
        if (side === (Math.floor(i / 8) % 2 ? 1 : -1)) return;
        const j = Math.abs(i / 4 + side), sweet = icing[j % 4];
        // Wafer bases anchor the lollipops to the floating track.
        D.box(x - side * 0.73, -0.76, z, 3.42, 1.04, 2.11, '#c35b40');
        D.box(x - side * 0.73, -0.34, z, 3.46, 0.2, 2.16, '#fff3b3');
        D.cyl(x, 0.92, z, 0.19, 2.52, 0.19, '#fff9e3');
        if (j % 2) {
          D.ball(x, 2.38, z, 1.62, 1.64, 1.62, sweet);
          if (z > -26) D.ball(x - 0.28, 2.72, z + 0.64, 0.27, 0.38, 0.2, '#fff');
        } else {
          D.cyl(x, 2.58, z, 2.36, 0.61, 2.36, sweet, 0, 0, 1.57);
          D.cyl(x, 2.58, z + 0.31, 2.01, 0.06, 2.01, '#fff9e3', 0, 0, 1.57);
          if (z > -32)
            for (let k = 0; k < 4; k++)
              D.box(x, 2.58, z + 0.356 + k * 0.004, 0.29, 1.94, 0.028, sweet, 0, k * Math.PI / 4 + i);
        }
      },
      prize(x, y, z) {
        D.group(x, y, z, 1, Math.sin(s.elapsed * 4 + z) * 0.54, 0, 0, () => {
          D.star(0, 0, 0, 1.37, 1.4, 0.8, '#ffce02');
          if (z > -21)
            for (const a of [-1, 1]) D.ball(a * 0.088, 0.05, 0.123, 0.058, 0.103, 0.046, '#33132a');
        });
        if (z > -24) D.shadow(x, z, 1.04);
      },
      course: () => 'duck',
      drive(a) {
        return running() ? 1 + a.energy * 0.033 : 0;
      },
      collect(a) {
        a.energy = Math.min(24, a.energy + 1);
      },
      release(a, key) {
        if (['Space', 'ArrowUp', 'KeyW'].includes(key) && !running() && !a.h && a.speed > 0.1) {
          a.vy = 9;
          api.sound.jump(0.7);
        }
      },
      hud(a) {
        api.label('السرعة', 426, 501, 21, '#fff', 114);
        api.label('+' + a.energy, 525, 501, 22, '#ffda28', 75);
        if (!a.h && !running() && a.speed < 0.5 && s.elapsed > 2.65)
          api.label('اضغط مطوّلًا للجري', 480, 102, 20);
      }
    });
  }
);

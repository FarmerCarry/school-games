'use strict';
Arcade(
  {
    slug: 'neon-slope',
    bg: 'neon',
    hero: 'marble',
    prop: 'gem',
    tag: 'اجمع الجواهر وتفادَ الحواجز',
    keys: '[←] [→] أو اسحب للتوجيه · [مسافة] أو انقر للقفز'
  },
  (api) => {
    const { D, s } = api;
    s.help = 'اقفز فوق الصناديق وابتعد عن الحواجز الحمراء';
    const sky = new THREE.Color('#25124f');
    function city() {
      D.setting('neon', 0);
      D.ball(-2.8, 5.92, -36, 6.1, 6.1, 6.1, '#ff438c');
      D.ring(-2.8, 5.92, -36, 12.5, 12.5, 2.25, '#ffd755', 0, -0.34, 1.35);
    }
    return Kit.trackRace(api, {
      drag: true,
      theme: 'neon',
      backdrop: () => D.scenery(city, city, sky),
      vehicle: 'marble',
      pace: 14,
      grip: 7,
      colour: '#252054',
      edge: '#00eacb',
      bend: 5.1,
      canJump: true,
      upJump: true,
      spin: true,
      pickup: 'gem',
      course: (j) => (j % 3 ? 'crate' : 'wall'),
      wall(x, z) {
        D.box(x, 1.49, z, 2.21, 3, 1.34, '#e70b4d');
        D.box(x, 1.5, z + 0.68, 1.8, 2.32, 0.06, '#44154d');
        for (const side of [-1, 1]) {
          D.glow(x, 1.52, z + 0.74, 0.29, 1.97, 0.08, '#fff', 0, side * 0.69);
          D.glow(x + side, 1.5, z + 0.68, 0.13, 2.89, 0.07, '#ff5373');
        }
      },
      drive(a, dir, dt) {
        a.energy = Math.min(1, a.energy + dt * 0.022);
        return 1 + a.energy;
      },
      collect(a) {
        a.energy += 0.019;
      },
      hud: (a) => api.label(Math.round(a.speed * 3.6) + ' كم/س', 480, 495, 18)
    });
  }
);

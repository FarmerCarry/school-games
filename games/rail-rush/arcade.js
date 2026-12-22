'use strict';
Arcade(
  {
    slug: 'rail-rush',
    bg: 'town',
    hero: 'runner',
    prop: 'rocket',
    tag: 'تفادَ القطارات واجمع ٩ عملات للاندفاع',
    keys: '[←] [→] مسار · [↑] قفز · [↓] انزلاق · أو [اسحب]'
  },
  (api) => {
    const { D, s, box, bar, label } = api;
    const infield = new THREE.Color('#cfd3ee');
    let offset;
    function station(travel) {
      // Keep each block anchored beside the route as the track curves.
      // Recycle it behind the camera and add the next one in the haze.
      const block = Math.floor(travel / 7);
      for (const side of [-1, 1]) {
        const yaw = -side * Math.PI / 2;
        for (let j = block; j < block + 10; j++) {
          const z = 1 + travel - 7 * j;
          const x = (15.4 + (j % 3) * 1.12) * side - offset;
          const h = 6 + (j * 5 + 2 * side + 7) % 7;
          const wall = ['#f67d5c', '#527fce', '#28a9b7'][j % 3];
          const near = z > -44;
          if (near) {
            D.box(x, h, z, 5.25, 0.35, 6.82, '#fff3ca');
            D.box(x - side * 2.74, 2.56, z, 0.82, 0.23, 5.7, '#ffbf20');
            D.panel(x - side * 2.52, 1.26, z, 5.22, 2.18, 1, '#34548a', yaw);
          }
          for (let k = 3.64; k < h - 0.6; k += 2.34) {
            if (near) D.panel(x - side * 2.54, k, z, 0.33, 1.12, 1, wall, yaw);
            D.panel(x - side * 2.52, k, z, 5.22, 1.11, 1, '#b4effb', yaw);
            D.panel(x, k, z + 3.31, 3.92, 1.11, 1, '#b4effb');
          }
          D.panel(x, h / 2 + 0.08, z + 3.3, 5, h - 0.16, 1, wall);
          D.panel(x - side * 2.5, h / 2 + 0.08, z, 6.6, h - 0.16, 1, wall, yaw);
        }
        D.hill(4 * side, 9 + side, -37, 8, 2, 4, '#fff');
        D.hill(5 * side, 9.7 + side, -37, 4, 3, 4, '#fff');
        D.panel(31 * side, 21.62, -27, 80, 44, 1, '#59beff', yaw);
      }
      // The near platform is flat. Only its far end needs distance fog.
      D.panel(0, -0.38, -41, 64, 51, 1, '#b5bedb', 0, 0, -Math.PI / 2);
      D.panel(0, 21.62, -66, 65, 44, 1, '#55bcff');
    }
    return Kit.trackRace(api, {
      theme: 'town',
      vehicle: 'runner',
      pace: 12,
      colour: '#807699',
      edge: '#ffbf20',
      boostColour: '#10dadd',
      bend: 2.5,
      lanes: true,
      // On the faster stages a train can be only 11 m from the next
      // row. Leave time for two lane changes after a line of coins.
      laneSpeed: (a) => Math.max(9, a.speed * 0.79),
      grip: 19,
      upJump: true,
      canJump: true,
      swipe: true,
      course: (j) => ['wall', 'crate', 'arch', 'wall'][j % 4],
      collect(a) {
        if (++a.energy >= 9) {
          a.boost = 3;
          a.energy = 0;
          api.sound.whoosh(1);
        }
      },
      infield,
      backdrop(base) {
        offset = base;
        D.scenery(s.distance, station, infield);
      },
      track(x, z, turn) {
        if (z > -34) {
          for (const t of [-0.5, 0.5])
            D.panel(x + t * Math.sin(turn), 0.022, z + t, 7.23, 0.25, 1, '#564466', turn, 0, -Math.PI / 2);
        }
        for (const u of [-1, 1]) {
          for (const rail of [0.51, 1.91, 2.93])
            D.panel(x + u * rail, 0.064, z, 0.117, 2.17, 1, '#d2dfef', turn, 0, -Math.PI / 2);
        }
      },
      sideline(x, z, u, i) {
        if (i % 12) {
          D.box(x, 1.85, z, 0.18, 3.6, 0.18, '#253968');
          D.box(x, 0.28, z, 0.52, 0.29, 0.52, '#405685');
          D.box(x, 3.55, z, 0.77, 1.53, 0.37, '#172c50');
          for (const v of [-1, 0, 1])
            D.glow(x, 3.55 + v * 0.44, z + 0.21, 0.37, 0.34, 0.07, v === -1 ? '#29ffac' : '#4d6295');
        } else {
          D.box(x + u, 2.03, z, 0.4, 4.11, 0.48, '#375598');
          D.box(x + u, 4.11, z, 4.27, 0.37, 6.1, '#0075aa');
          D.box(x + u, 4.27, z, 4.4, 0.18, 6.21, '#5ee6ea');
          D.box(x + u, 0.68, z + 1.38, 1, 0.21, 2.11, '#ff7246');
          D.box(x + u, 0.38, z + 1.38, 0.64, 0.46, 1.68, '#253968');
        }
      },
      wall(x, z) {
        D.cube(x, 1.65, z, 2.19, 2.85, 3.09, '#eb2945');
        D.box(x, 3.09, z, 1.66, 0.18, 2.56, '#ffa523');
        D.box(x, 1.91, z + 1.51, 1.94, 1.02, 0.15, '#1b2250');
        D.box(x, 1.91, z + 1.59, 0.107, 1.02, 0.04, '#ff5955');
        D.glow(x, 2.68, z + 1.55, 1.27, 0.14, 0.1, '#ffed68');
        D.box(x, 1.1, z + 1.51, 2.11, 0.47, 0.13, '#ff9433');
        D.box(x, 0.35, z + 1.53, 2.12, 0.42, 0.15, '#252350');
        for (const u of [-1, 1]) {
          D.glow(x + u * 0.72, 1.1, z + 1.6, 0.41, 0.31, 0.095, '#fff8bc');
          D.box(x + u * 0.68, 0.14, z, 0.29, 0.34, 2.84, '#22233f');
        }
      },
      hud(a) {
        const size = Math.max(20, s.tipSize || 18);
        const height = Math.max(44, size * 1.7 + 10);
        box(320, 502 - height / 2, 320, height, '#28194c', height / 2, null);
        if (a.boost) {
          const color = a.boost < 0.65 ? '#ffb341' : '#40fbef';
          bar(333, 491, 155, a.boost / 3, color, 23);
          label('اندفاع!', 565, 502, size, color, 128);
        } else {
          for (let i = 0; i < 9; i++)
            box(335 + i * 22, 493, 18, 18, i < a.energy ? '#ffce1b' : '#81769a', 9, null);
          label(a.energy + '/9', 581, 502, size, '#ffdf43', 92);
        }
      }
    });
  }
);

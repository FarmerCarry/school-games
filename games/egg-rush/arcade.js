'use strict';
Arcade(
  {
    slug: 'egg-rush',
    bg: 'stadium',
    hero: 'egg',
    prop: 'cup',
    tag: 'وازن البيضة وتسابق حتى النهاية',
    keys: '[←] [→] توازن · [↑] سرعة · [مسافة] قفز · اضغط مطوّلًا للإسراع',
    players: 2,
    duo: 'الأول بالحروف والمسافة، والثاني بالأسهم و Enter'
  },
  (api) => {
    const { D, s, p, box, oval, text, reduced } = api;
    const jerseys = ['#00bff1', '#ffba14', '#ff488d', '#69da38', '#8b50fa'];
    if (s.players === 1) s.help = 'انقر للقفز أو اضغط مطوّلًا للإسراع واسحب للتوجيه';
    function gauge(a) {
      const x = a.i ? 816 : 144;
      const lean = api.clamp(a.balance / 0.82, -1, 1);
      box(x - 113, 468, 226, 57, '#221042', 18);
      text(a.sprinting ? 'سرعة!' : 'التوازن', x, 484, 18, '#fff', null);
      box(x - 96, 500, 192, 12, '#ff5261', 6, null);
      box(x - 68, 500, 136, 12, '#ffd736', 5, null);
      box(x - 39, 500, 78, 12, '#5becca', 4, null);
      oval(x + lean * 92, 506, 10, 10, '#fff', '#221042', 3);
    }
    const infield = s.players === 1 && new THREE.Color('#72e54a');
    function stadium() {
      // The grass meets these three walls even in split view. Keep the
      // finish line open between the floodlight towers.
      D.panel(0, 21.62, -66, 65, 44, 1, '#53bfff');
      for (const side of [-1, 1]) {
        D.panel(31 * side, 21.62, -27, 80, 44, 1, '#59beff', -side * Math.PI / 2);
        for (let j = 0; j < 3; j++) {
          const x = (6 + 6 * j) * side, z = -40 + j * 11, y = 8 + (j + side) % 3;
          D.hill(x, y, z, 8, 2, 4, '#fff');
          D.hill(x + 0.6, y + 0.8, z, 4, 3, 4, '#fff');
        }
        for (const z of [-15, -40]) {
          const x = side * 14;
          D.box(x, 3, z, 0.3, 7, 0.3, '#244487');
          D.box(x, 6.7, z, 4.5, 2.32, 0.45, '#244487');
          for (let i = 0; i < 8; i++)
            D.panel(x + i % 4 - 1.5, i < 4 ? 6.23 : 7.17, z + 0.25, 0.81, 0.76, 1, '#fffbc3');
        }
      }
    }
    const race = Kit.trackRace(api, {
      infield,
      backdrop: () => D.scenery(stadium, stadium, infield || true),
      theme: 'stadium',
      vehicle: 'egg',
      pace: 10,
      colour: '#e36543',
      bend: 2.13,
      canJump: true,
      rivals: api.s.players === 1,
      course: (j) => (j % 2 ? 'duck' : 'crate'),
      sideline(x, z, side, i) {
        // Alternating pennants and terraced seating follow the actual bends.
        // Keep the crowd outside the track, even when the camera faces a turn.
        if (z < -49 || z > 9) return;
        const t = reduced() ? 0 : s.elapsed;
        if (i % 8) {
          D.box(x, 1.15, z, 0.095, 3.06, 0.095, '#263e81');
          D.jewel(x, 2.71, z, 0.23, 0.23, 0.23, '#ffdb33');
          const wave = Math.sin(t * 4 + i) * 0.22;
          D.box(x + side * 0.48, 2.21, z, 0.97, 0.65, 0.095, side < 0 ? '#ff347e' : '#02b6ff', wave);
          D.box(x + side * 1.16, 2.18, z - side * wave * 0.32, 0.45, 0.58, 0.09, '#ffdc3d', -wave);
          return;
        }
        // Space spectators in staggered rows on slower renderers. Keep the
        // full silhouette of the stands and the team's colours in either mode.
        const stride = z < -29 ? 3 : D.gfx.light || z < -19 ? 2 : 1;
        for (let row = 0; row < 3; row++) {
          const sx = x + side * (2.7 + row * 1.09), y = 0.45 + row * 0.78;
          D.box(sx, y / 2 - 0.19, z, 1.12, y + 0.38, 10.4, row % 2 ? '#186ce1' : '#4730ac');
          D.panel(sx, y + 0.06, z, 1.18, 10.47, 1, '#f4fbff', 0, 0, -Math.PI / 2);
          for (let j = -4 + row % stride; j <= 4; j += stride) {
            const k = Math.abs(7 * i + j * 3 + row * 4 + side);
            const bounce = 0.13 * Math.sin(t * 4 + k);
            D.box(sx, y + 0.26, z + j * 1.1, 0.52, 0.49 + bounce, 0.62, jerseys[k % jerseys.length]);
            D.box(sx, y + 0.65 + bounce, z + j * 1.1, 0.39, 0.39, 0.39, k % 3 ? '#ffcf99' : '#bc784a');
          }
        }
      },
      drive(a, dir, dt) {
        a.balance += (a.vx * 0.113 - a.balance) * dt * 4;
        if (Math.abs(a.balance) > 0.82) {
          a.slow = 0.82;
          a.balance = 0;
          api.pop(s.players === 2 ? 240 + 480 * a.i : 480, 304, 'توازن!');
        }
        a.sprinting = dir.y < 0 || (s.players === 1 && p.held);
        return a.sprinting ? 1.23 : 1;
      },
      hud() {
        for (const racer of s.racers) gauge(racer);
      }
    });
    // A tap jumps immediately wherever the thumb lands. Only a deliberate
    // horizontal drag steers. Lifting a finger releases that steering target.
    let dragging = false;
    return {
      ...race,
      down(x, y, button) {
        dragging = false;
        if (p.touch) p.active = false;
        race.down(x, y, button);
      },
      move(x) {
        if (!p.touch) return;
        if (p.held && Math.abs(x - p.sx) > 12) dragging = true;
        p.active = p.held && dragging;
      },
      up(x, y) {
        if (p.touch) p.active = false;
        race.up(x, y);
      }
    };
  }
);

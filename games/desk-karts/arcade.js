'use strict';
Arcade(
  {
    slug: 'desk-karts',
    bg: 'school',
    hero: 'kart',
    prop: 'plane',
    tag: 'انزلق لشحن التيربو وتخطَّ منافسيك',
    keys: '[←] [→] أو اسحب للتوجيه · [Shift] انزلاق · [مسافة] أو انقر للطائرة',
    players: 2,
    duo: 'الأول بالحروف والمسافة، والثاني بالأسهم و Enter'
  },
  (api) => {
    const { down, s, sound, D, p } = api;
    if (s.players === 1) s.help = 'اسحب للأعلى للتسريع أو للأسفل مع الانعطاف لشحن التيربو';
    const infield = s.players === 1 && new THREE.Color('#ffc27c');
    function classroom() {
      // Close the room against the desk, including the two wide turns
      // and split cameras. No extra full-screen sky behind the windows.
      for (const side of [-1, 1]) {
        D.panel(side * 29, 21.62, -26, 76, 44, 1, '#87cdf0', -side * Math.PI / 2);
        D.cyl(15 * side, 2.55, -36, 4.6, 5.8, 4.6, '#ffb31b');
        for (let j = 0; j < 4; j++)
          D.pencil(15 * side - 1.5 + j, 4.6, -36, 3.8 + Math.sin(j * 4) * 1.65, ['#ff4665', '#347bea', '#2fc88f', '#fe80ae'][j]);
      }
      for (let i = -2; i <= 2; i++) {
        const x = i * 11.5;
        D.panel(x, 6, -46, 0.48, 12, 1, '#fff');
        D.panel(x, 6, -46, 10.5, 0.48, 1, '#fff');
        D.panel(x, 6, -46.6, 10.5, 12, 1, '#55c5ff');
        D.panel(x, 6, -47, 11, 13, 1, '#fff');
      }
      D.panel(0, 21.62, -64, 60, 44, 1, '#85cbed');
    }
    return Kit.trackRace(api, {
      theme: 'school',
      infield,
      backdrop: () => D.scenery(classroom, classroom, infield || true),
      vehicle: 'kart',
      pace: 14,
      colour: '#e4a060',
      bend: 5.78,
      drag: true,
      rivals: s.players === 1,
      // The camera only sees the back of distant karts. Retain the
      // silhouettes, animal ears and tail lights without the wheel hubs.
      distantRival(x, z, tint, i) {
        const fur = ['#fff', '#ff9631', '#c77541'][i];
        D.box(x, 0.58, z, 1.3, 0.44, 1.85, tint);
        D.box(x, 0.91, z + 0.09, 0.76, 0.29, 0.67, '#241846');
        D.box(x, 0.95, z + 0.85, 1.52, 0.13, 0.32, tint);
        D.hill(x, 1.31, z + 0.08, 0.65, 0.55, 0.57, fur);
        for (const side of [-1, 1]) {
          for (const j of [-1, 1])
            D.box(x + side * 0.61, 0.42, z + j * 0.55, 0.24, 0.49, 0.48, '#26194d');
          D.box(x + side * 0.53, 0.69, z + 0.96, 0.19, 0.17, 0.09, '#ffca21');
          if (i === 1) D.cone(x + side * 0.19, 1.54, z + 0.08, 0.21, 0.26, 0.23, fur, 0, -side * 0.4);
          else D.hill(x + side * 0.18, 1.57, z + 0.08, 0.19, i ? 0.24 : 0.52, 0.18, fur);
        }
      },
      pickup: 'plane',
      course: (j) => (j % 2 ? 'crate' : 'block'),
      drive(a, dir, dt) {
        const pull = s.players === 1 && p.touch && p.held && p.active ? p.y - p.sy : 0;
        if (dir.y > 0 || pull > 46 || (!a.i && down('ShiftLeft', 'ShiftRight')))
          a.energy = Math.min(1, a.energy + Math.abs(a.vx) * dt * 0.22);
        else if (a.energy > 0.28) {
          a.boost = a.energy * 2.7;
          a.energy = 0;
          sound.whoosh(1);
        }
        return dir.y < 0 || pull < -46 ? 1.13 : 1;
      },
      collect(a) {
        a.ammo = 1;
      },
      act(a, k, rivals) {
        if (k === 'action' && a.ammo) {
          a.ammo = 0;
          a.boost = 0.84;
          const target =
            s.players === 2
              ? s.racers[1 - a.i]
              : rivals.filter((r) => r.travel > a.travel).sort((a, b) => a.travel - b.travel)[0];
          if (target) target.travel -= 8;
          sound.whoosh(0.8);
        }
      },
      hud() {
        for (const a of s.racers) {
          const x = s.players === 2 ? 240 + 480 * a.i : 480;
          api.bar(x - 115, 507, 230, a.energy, '#24eaff');
          if (a.ammo) api.label('طائرة جاهزة!', x, 473, 18);
        }
      }
    });
  }
);

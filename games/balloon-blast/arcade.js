'use strict';
Arcade(
  {
    slug: 'balloon-blast',
    bg: 'beach',
    hero: 'duck',
    prop: 'water',
    tag: 'بلّل الصناديق وابتعد عن الدائرة قبل الانفجار',
    keys: '[الأسهم] أو [اسحب] للتحرّك · [مسافة] أو [المس] بالون · [E] ركلة',
    players: 2,
    duo: 'اسحب في نصفك للتحرّك والمس زر البالون أو الركلة'
  },
  (api) => {
    const { s, p, D, clamp, sound, hurt, reduced, label, gold, text } = api;
    const blocks = [], bombs = [], bursts = [];
    const solo = s.players === 1;
    const reach = 2.74, danger = 1.77, fuse = 1.65;
    const sea = new THREE.Color('#28d4ee');
    const pads = ['#8be9ff', '#ff9bd8'];
    let tracking = false, steering = false, layout = {}, idleHud;
    for (let i = -3; i <= 3; i++)
      for (let j = -2; j <= 2; j++)
        if ((i + j) % 2 && i) blocks.push({ x: i * 2, z: 2 * j });
    s.goal = solo ? 5 + s.level : 4;
    if (!solo) s.status = '0 - 0';
    s.life = solo ? 4 : 0;
    s.placed = s.kicks = 0;
    s.announcement = s.help;

    const plant = i => arena.key(i ? 'Enter' : 'Space');
    function pad(i, x, y) {
      if (y < 448) return false;
      if (solo) {
        if (x < 166) arena.key('KeyE');
        else if (x > 794) plant(0);
        else return false;
      } else {
        const edge = i ? 960 - x : x;
        if (edge < 160) plant(i);
        else if (edge < 310) arena.key(i ? 'ShiftRight' : 'KeyE');
        else return false;
      }
      return true;
    }
    const drag = Kit.arenaTouch(api, pad, plant);
    // The only changes on a quiet pier are the hint and combo expiring.
    function hudPhase() {
      return (s.elapsed < (solo ? 2.65 : 5) ? 1 : 0) + (s.combo >= 3 && s.elapsed - s.last < 1.5 ? 2 : 0);
    }

    function pier() {
      const foam = '#affaf5';
      for (const k of [-1, 1]) {
        D.box(0, -0.65, 5.32 * k, 16.74, 0.05, 0.39, foam);
        D.box(8.29 * k, -0.65, 0, 0.37, 0.05, 10.8, foam);
        for (let j = 0; j < 18; j++) {
          const x = (j * 4.33) % 21 - 10.5, z = 5.75 + (j * 1.34) % 5;
          D.panel(x, -0.58, k * z, 0.42 + j % 4 * 0.22, 0.094, 1, j % 3 ? foam : '#18a1ca', 0, 0, -Math.PI / 2);
          if (j < 10) D.panel(k * (8.9 + j % 4 * 0.97), -0.6, j - 5, 0.7, 0.096, 1, foam, 0, 0, -Math.PI / 2);
        }
        for (let j = -4; j <= 4; j++) {
          D.box(1.76 * j, 0.04, k * 5.01, 1.75, 0.29, 0.19, j % 2 ? '#fff' : '#ff4e54');
          D.box(7.97 * k, 0.04, j * 1.1, 0.19, 0.29, 1.09, j % 2 ? '#fff' : '#ff4e54');
        }
        for (const end of [-1, 1]) {
          const x = end * 7.97, z = k * 5.01;
          D.cyl(x, -0.24, z, 0.56, 1.43, 0.56, '#843d38');
          D.cyl(x, 0.42, z, 0.6, 0.23, 0.6, '#fff5b8');
        }
      }
      for (let j = -5; j <= 5; j++)
        D.box(0, -0.35, 0.95 * j, 16.52, 0.7, 0.938, j % 2 ? '#ffca78' : '#ffd38a');
      for (const k of [-1, 1]) {
        D.box(0, -0.53, k * 5.21, 16.54, 0.54, 0.03, '#974238');
        D.box(k * 8.25, -0.53, 0, 0.03, 0.54, 10.45, '#974238');
      }
      for (let j = -5; j < 5; j++) D.box(0, -0.07, (j + 0.5) * 0.95, 16.52, 0.1, 0.048, '#b75f32');
      for (const b of blocks) crate(b);
    }
    function crate({ x, z }) {
      D.box(x, 0.63, z, 1.36, 1.26, 1.36, '#a14c2c');
      D.box(x, 0.64, z + 0.721, 1.23, 0.16, 0.078, '#ffc05b', 0, 0.65);
      for (const k of [-1, 1]) {
        D.box(x, 0.65 + k * 0.47, z + 0.715, 1.14, 0.17, 0.074, '#ffa139');
        D.box(x + k * 0.62, 0.68, z, 0.17, 1.36, 1.44, '#f49331');
        D.box(x, 0.69, z + k * 0.62, 1.22, 1.3, 0.17, '#d97721');
        D.box(x, 1.31, z, 1.41, 0.115, 0.19, '#ffd26b', k * 0.78);
      }
    }
    function avatar(a) {
      const t = reduced() ? 0 : Math.sin(a.walk);
      const color = a.i ? '#fe65b7' : '#ffca08';
      D.cyl(a.x, 0.12, a.z, 1.5, 0.2, 1.5, a.i ? '#9f2695' : '#1360d1');
      D.toy('duck', a.x, 0.81 + 0.075 * Math.abs(t), a.z, 1.55, Math.sin(a.yaw) * 0.54, 0, color, t * 0.1, -0.78);
      for (const k of [-1, 1]) {
        D.jewel(a.x + k * 0.69, 0.6 + k * t * 0.12, a.z + 0.16, 0.51, 0.42, 0.74, color, -k * 0.42);
        // A chevron shows the exact kick direction even while backpedalling.
        const dir = a.yaw + k * 0.19;
        D.box(a.x + Math.sin(dir), 0.23, a.z + Math.cos(dir), 0.49, 0.12, 0.15,
          '#311b64', a.yaw + k * 0.68);
      }
    }
    const blocked = q => blocks.some(b => Math.abs(b.x - q.x) < 1.05 && Math.abs(b.z - q.z) < 1.05);
    const arena = Kit.arena({ ...api, axis: drag.axis }, 'beach', 'duck', ({ main, people, separation, nearest, score }) => {
      people.forEach((a, i) => {
        a.yaw = 0;
        if (!solo) {
          a.x = i ? 1.58 : -1.58;
          a.z = i ? 2 : -2;
        }
      });
      return {
        solid: blocked,
        open: true,
        avatar,
        secondKick: true,
        get pointer() { return steering && p.held; },
        act(a, k) {
          if (k === 'KeyE' || k === 'ShiftLeft' || k === 'ShiftRight') {
            const b = nearest(a, bombs);
            if (b && separation(a, b) < 1.73) {
              b.vx = Math.sin(a.yaw) * 6;
              b.vz = Math.cos(a.yaw) * 6;
              s.kicks++;
              s.announcement = 'ركلة من اللاعب ' + (a.i + 1);
              sound.whoosh(0.6);
            }
            return;
          }
          if (a.cool) return;
          bombs.push({ x: a.x, z: a.z, vx: 0, vz: 0, a, t: fuse });
          a.cool = 0.66;
          s.placed++;
          s.announcement = solo ? 'ابتعد عن الدائرة الحمراء!' : 'وضع اللاعب ' + (a.i + 1) + ' بالونًا';
          sound.pop(0.7);
        },
        step(dt) {
          for (const a of people) {
            a.x = clamp(a.x, -7.35, 7.35);
            a.z = clamp(a.z, -4.45, 4.45);
          }
          for (let i = bombs.length - 1; i >= 0; i--) {
            const q = bombs[i];
            if (q.vx || q.vz) {
              const next = { x: clamp(q.x + q.vx * dt, -7, 7), z: clamp(q.z + q.vz * dt, -4, 4) };
              if (blocked(next)) q.vx = q.vz = 0;
              else Object.assign(q, next);
            }
            if ((q.t -= dt) > 0) continue;
            bursts.push({ ...q, t: 0.39 });
            bombs.splice(i, 1);
            sound.impact(0.6);
            const before = blocks.length;
            for (let j = blocks.length - 1; j >= 0; j--)
              if (separation(q, blocks[j]) < reach) {
                const b = blocks.splice(j, 1)[0];
                score(q.a, b.x, b.z);
              }
            if (before !== blocks.length) layout = {};
            if (solo && separation(main, q) < danger) hurt(...D.project(q.x, 1, q.z));
            s.announcement = (solo ? 'القلوب ' + s.life + '. ' : 'اللاعب ' + (q.a.i + 1) + '. ') +
              'الصناديق ' + q.a.points + ' من ' + s.goal;
          }
          for (const b of bursts) b.t -= dt;
          while (bursts[0]?.t <= 0) bursts.shift();
        },
        draw() {
          idleHud = hudPhase();
          D.scenery(layout, pier, sea);
          for (const b of blocks) D.shadow(b.x + 0.1, b.z + 0.15, 2.4);
          for (const q of bombs) {
            const hot = q.t < 0.57;
            const size = reduced() ? 1.27 : 1.25 + 0.1 * Math.cos(s.elapsed * (hot ? 24 : 12));
            D.toy('water', q.x, 0.72, q.z, size, 0, 0, q.a.i ? '#ff73bf' : '#1687ff');
            for (let j = 0; j < 20; j++) {
              const a = j * Math.PI / 10;
              const mark = (r, w, color) => D.box(q.x + Math.sin(a) * r, 0.07, q.z + Math.cos(a) * r,
                w, 0.052, 0.125, color, a);
              mark(reach, 0.73, q.a.i ? '#fc51b5' : '#147cea');
              // Keep the danger radius visible right up to the splash.
              if (solo) mark(danger, j < 20 * q.t / fuse ? 0.49 : 0.21, hot ? '#ff2136' : '#cf3026');
            }
            if (hot) label('!', ...D.project(q.x, 1.77, q.z), 23, '#fff', 34);
          }
          for (const b of bursts) {
            const t = 1 - b.t / 0.39;
            for (let i = 0; i < 16; i++) {
              const r = reduced() ? reach : reach * t;
              D.jewel(b.x + Math.sin(i * 2.4) * r, 0.26 + (reduced() ? 0 : 5 * t * (1 - t)),
                b.z + Math.cos(i * 2.4) * r, 0.41, 0.67, 0.41, i % 2 ? '#46e4ff' : '#fff', i);
            }
          }
          if (solo) {
            const b = nearest(main, bombs);
            const h = drag.target || (steering && p.held ? p : null);
            if (h) {
              const dest = D.pick(h.x, h.y);
              D.cyl(clamp(dest.x, -7.35, 7.35), 0.08, clamp(dest.z, -4.45, 4.45), 0.52, 0.06, 0.52, '#fff');
            }
            label('ركلة', 89, 494, 25, b && separation(main, b) < 1.73 ? gold : '#fff', 112);
            label('بالون', 871, 494, 25, main.cool ? '#d6e5ff' : gold, 112);
          } else {
            for (const a of people) {
              const i = a.i, b = nearest(a, bombs);
              drag.draw(i, pads[i]);
              label('بالون ' + (i + 1), i ? 877 : 83, 494, 27, a.cool ? '#d6e5ff' : pads[i], 133);
              label('ركلة', i ? 727 : 233, 494, 27, b && separation(a, b) < 1.73 ? gold : '#fff', 123);
            }
            text(s.goal + ' صناديق للفوز', 480, 494, 23);
          }
        }
      };
    });
    return {
      ...arena,
      touch: drag.touch,
      resting() {
        return idleHud === hudPhase() && !bombs.length && !bursts.length && !steering && !drag.active &&
          s.people.every(a => Math.abs(a.vx) + Math.abs(a.vz) < 0.001);
      },
      down(x, y, button) {
        if (button === 2) arena.key('KeyE');
        else if (!pad(solo || x < 480 ? 0 : 1, x, y)) {
          if (solo) tracking = true;
          else arena.down(x, y, button);
        }
      },
      move(x, y) {
        if (tracking && Math.hypot(x - p.sx, y - p.sy) > 12) steering = true;
      },
      up() {
        if (tracking && !steering) arena.key('Space');
        tracking = steering = false;
      },
      reset() {
        drag.reset();
        tracking = steering = false;
      }
    };
  }
);

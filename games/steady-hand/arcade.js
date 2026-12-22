'use strict';
// Each level owns one immutable circuit per renderer. Restarting a round
// reuses the same mesh instead of allocating another set of WebGL buffers.
const circuits = new WeakMap();
function circuit(D, level, wave, width) {
  if (!circuits.has(D)) circuits.set(D, []);
  const cache = circuits.get(D);
  return (cache[level] ??= D.model((T) => {
    // All four strips share samples. At this camera distance 0.006 world
    // units is less than half a pixel. Keep the gem positions exact.
    const path = [[-7, wave(-7)]];
    function segment(x, z, end, next) {
      const mid = (x + end) / 2, y = wave(mid);
      if (end - x > 0.5 || Math.abs(y - (z + next) / 2) > 0.006) {
        segment(x, z, mid, y);
        segment(mid, y, end, next);
      } else path.push([end, next]);
    }
    for (let x = -7; x < 7; x += 2) segment(x, wave(x), x + 2, wave(x + 2));
    // Extrude the cross section along X. The two cyan strips are exactly
    // where the centre of the ball can cross the playable boundary.
    function strip(profile, color) {
      const vertices = [], indices = [], n = profile.length;
      for (const [i, [x, z]] of path.entries()) {
        for (const [side, height] of profile) vertices.push(x, height, z + side);
        if (!i) continue;
        for (let j = 0; j < n - 1; j++) {
          const k = (i - 1) * n + j;
          indices.push(k, k + 1, k + n, k + 1, k + n + 1, k + n);
        }
      }
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      return [geo, color];
    }
    const w = width;
    return [
      strip([[-w, 0], [w, 0]], '#463598'),
      strip([[-w - 0.09, -0.48], [-w - 0.09, 0], [-w, 0.05], [-w, 0]], '#18ddea'),
      strip([[w, 0], [w, 0.05], [w + 0.09, 0], [w + 0.09, -0.48]], '#22d8ea'),
      strip([[-0.086, 0.008], [0, 0.063], [0.086, 0.008]], '#ffe764')
    ];
  }));
}
Arcade(
  {
    slug: 'steady-hand',
    bg: 'space',
    hero: 'bulb',
    prop: 'gem',
    tag: 'اتبع السلك الذهبي وأضئ المصباح',
    keys: '[اسحب الكرة] أو [الأسهم] · [تمهّل] أو [Shift] للدقّة'
  },
  ({ s, p, axis, down, clamp, dist, D, label, gain, hurt, reduced, sound }) => {
    const wave = (x) => Math.sin(x * (0.64 + 0.041 * s.level)) * (1.74 + s.level * 0.159) + 0.35 * Math.sin(2 * x);
    const width = (1.22 - 0.086 * s.level) * 0.89;
    const wire = circuit(D, s.level, wave, width);
    const night = new THREE.Color('#231956');
    const height = 0.46;
    s.x = -7;
    s.z = wave(s.x);
    s.life = 5;
    s.time = 60;
    s.goal = 7;
    s.precision = false;
    s.announcement = 'اتبع السلك من اليسار إلى اليمين واجمع ست جواهر ثم أضئ المصباح';
    let active = false, button = false, offsetX = 0, offsetZ = 0;
    let changed = true, second, hint, slow;
    const fine = () => s.precision || down('ShiftLeft', 'ShiftRight');
    const help = () => !active && !s.done && s.elapsed < 3;
    function grab(x, y) {
      if (button || active || (p.touch && !p.held)) return;
      const q = D.pick(x, y, height);
      if (dist(q.x, q.z, s.x, s.z) > (p.touch ? 1.6 : 1.35)) return;
      active = changed = true;
      offsetX = p.touch ? s.x - q.x : 0;
      offsetZ = p.touch ? s.z - q.z : 0;
    }
    function reset() {
      active = button = false;
      changed = true;
    }
    function sky() {
      // Leave the wire clear. Larger stars sparkle around the outside.
      for (let i = 1; i <= 57; i++) {
        const x = (i * 113) % 956, y = (i * 197) % 530;
        const a = D.pick(x, y, -4);
        if (i % 3 === 0 && (x < 135 || x > 824 || y < 117 || y > 418)) {
          D.jewel(a.x, -4, a.z, 0.1, 0.07, 0.46, '#ffe6a4');
          D.jewel(a.x, -4, a.z, 0.31, 0.07, 0.11, '#fff5c8');
        } else {
          const w = i % 4 ? 0.065 : 0.127;
          D.jewel(a.x, -4, a.z, w, w, w, '#92baff');
        }
      }
      for (const [x, y, r, color, tilt] of [[121, 131, 1.93, '#de4a9a', 0.78], [627, 476, 1.89, '#1b8ef1', 0.31]]) {
        const a = D.pick(x, y, -3.4);
        D.ball(a.x, a.y, a.z, r, r, r, color);
        D.ring(a.x, a.y, a.z, r * 1.86, r * 1.86, 0.43, '#ffd150', 0.32, 0.37, tilt);
      }
      wire();
      for (const x of [-7, 7]) {
        const span = Math.max(1.85, width * 2 + 0.32);
        D.cyl(x, -0.24, wave(x), span, 0.51, span, '#2d1e73');
        D.cyl(x, 0.052, wave(x), span - 0.16, 0.06, span - 0.16, '#7867f7');
      }
    }
    return {
      resting() {
        return reduced() && !changed && second === Math.ceil(s.time) && hint === help() && slow === fine();
      },
      move: grab,
      down(x, y) {
        if (x < 747 || y < 431) return grab(x, y);
        active = false;
        button = changed = true;
        s.precision = !s.precision;
        s.announcement = s.precision ? 'التحكّم الدقيق، سرعة بطيئة' : 'السرعة العادية';
        sound.select();
      },
      up: reset,
      reset,
      step(dt) {
        let { x: dx, y: dz } = axis();
        if (dx || dz) reset();
        if (active) {
          const q = D.pick(p.x, p.y, height);
          dx = q.x + offsetX - s.x;
          dz = q.z + offsetZ - s.z;
        }
        const speed = fine() ? 1.65 : 4.18;
        const k = (dt * speed) / Math.max(active ? 0.21 : 1, Math.hypot(dx, dz));
        if (Math.abs(dx) + Math.abs(dz) > 0.0001) changed = true;
        s.x = clamp(s.x + dx * k, -7, 7);
        s.z += dz * k;
        if (Math.abs(s.z - wave(s.x)) > width) {
          hurt(...D.project(s.x, height, s.z), 'الحافة!');
          s.x = -7 + s.done * 2;
          s.z = wave(s.x);
          s.announcement = s.done ? 'عُدت إلى الجوهرة ' + s.done : 'عُدت إلى البداية';
          reset();
        }
        // A drag converges on the pointer. Touching the lamp's base counts
        // even when the pointer is a pixel shy of the centre of the socket.
        if (s.x >= (s.done === 6 ? 6.8 : -5 + s.done * 2)) {
          gain(...D.project(s.x, 1, s.z));
          s.announcement = s.done < 6 ? 'الجوهرة ' + s.done + ' من 6' : 'اتجه إلى المصباح';
        }
      },
      draw() {
        changed = false;
        second = Math.ceil(s.time);
        hint = help();
        slow = fine();
        D.eye(0, 14.35, 8.8, 0, 0, 0, 41);
        D.scenery('circuit-' + s.level, sky, night);
        const time = reduced() ? 0 : s.elapsed;
        for (let i = 0; i < 6; i++) {
          const x = -5 + i * 2, z = wave(x);
          D.cyl(x, 0.064, z, 0.57, 0.09, 0.57, i < s.done ? '#65fa64' : '#c4348e');
          if (i >= s.done) D.toy('gem', x, 0.53, z, 0.53, time * 1.5);
          else D.star(x, 0.13, z, 0.46, 0.46, 0.09, '#fffedf', 0, 0, -Math.PI / 2);
        }
        const end = wave(7), lit = s.done >= 6;
        D.cyl(7, 0.31, end, 0.69, 0.53, 0.69, '#302170');
        for (const y of [0.24, 0.43]) D.cyl(7, y, end, 0.78, 0.095, 0.78, '#bcdfff');
        D.ball(7, 1, end, 1.09, 1.23, 1.09, lit ? '#fff785' : '#ffb212');
        D.ball(6.79, 1.45, end + 0.21, 0.19, 0.12, 0.2, '#fff');
        if (lit) for (let i = 0; i < 8; i++) {
          const a = i * Math.PI / 4;
          D.cube(7 + Math.cos(a) * 0.82, 1.09, end + Math.sin(a) * 0.82, 0.38, 0.08, 0.08, '#ffdf23', -a);
        }
        D.shadow(s.x, s.z, 1.18, 0.08);
        const edge = Math.abs(s.z - wave(s.x)) / width;
        if (edge > 0.67 || slow)
          D.ring(s.x, 0.14, s.z, 1.34, 1.34, 0.28, edge > 0.67 ? '#ff4262' : '#9bffdb', 0, 0, Math.PI / 2);
        D.toy('marble', s.x, height, s.z, 0.92, s.x, 0, undefined, -s.x * 2.3, s.z);
        if (hint) label('ابدأ هنا', ...D.project(-7, 2.12, wave(-7)), 20);
        const speedLabel = s.precision ? 'سرعة عادية' : slow ? 'ببطء' : 'تمهّل';
        label(speedLabel, 850, 483, 30, slow ? '#92ffd3' : '#ffdc1c', 179);
      }
    };
  }
);

'use strict';
Arcade(
  {
    slug: 'magic-crayon',
    bg: 'school',
    hero: 'truck',
    prop: 'block',
    tag: 'ارسم جسرًا يمرّ بالنجوم وأوصل الشاحنة',
    keys: '[اسحب] أو اضغط مطوّلًا على [الأسهم] للرسم · [مسافة] انطلاق · [Z] تراجع'
  },
  ({ s, p, down, clamp, dist, gold, D, label, hurt, finish, sound }) => {
    const tracks = [], spacing = 0.18;
    const paper = '#fff4d1', blue = '#174bad', ink = '#312357';
    s.rolling = false;
    s.x = -6;
    s.z = 0;
    s.strokes = 0;
    s.life = 5;
    s.noHint = true;
    const curve = x => Math.sin(x * 0.81) * s.difficulty * 2;
    let line, button, yaw = 0, miss, nodes = 0;
    let held, repeatAt, changed = true;
    const hint = 'صِل النجوم من اليسار إلى اليمين';
    s.announcement = hint + ' بالسحب أو بالأسهم، ثم اضغط مسافة للانطلاق';
    function describe(repeating = false) {
      changed = true;
      const path = tracks.at(-1);
      if (s.rolling) s.announcement = 'انطلقت الشاحنة، اضغط مسافة لإيقافها';
      else if (!path) s.announcement = hint;
      else {
        const q = path.at(-1);
        const position = q.x < -4.5 ? 'عند البداية' : q.x > 4.5 ? 'عند الضفة الأخرى' :
          Math.abs(q.z - curve(q.x)) < 0.5 ? 'على المسار' : q.z > curve(q.x) ? 'أسفل المسار' : 'فوق المسار';
        // During a hold, speak course corrections without counting every repeat.
        s.announcement = (s.x > -6 ? 'الشاحنة متوقفة، ' : '') + 'القلم ' + position;
        if (!repeating) s.announcement += '، ' + (path.marks ? 'الخطوة ' + path.marks.length : 'الخط ' + tracks.length);
      }
    }
    function begin(keyboard = false) {
      if (s.rolling || tracks.length === 20 || nodes >= 1000) return;
      const path = [];
      if (keyboard) path.marks = [];
      tracks.push(path);
      s.strokes = tracks.length;
      return path;
    }
    function extend(path, x, z) {
      x = clamp(x, -7.3, 7.3);
      z = clamp(z, -3.95, 3.95);
      const prev = path.at(-1);
      const length = prev ? dist(prev.x, prev.z, x, z) : 0;
      if (prev && length < 0.13) return;
      // Bound the total across all strokes, including repeated scribbles.
      // This leaves capacity in the shared mesh pool for the rest of the set.
      const count = Math.max(1, Math.ceil(length / spacing));
      if (nodes + count > 1000) return;
      if (prev) {
        for (let j = 1; j <= count; j++)
          path.push({ x: prev.x + (x - prev.x) * j / count, z: prev.z + (z - prev.z) * j / count });
      } else path.push({ x, z });
      nodes += count;
      changed = true;
      miss = null;
    }
    function add(x, y) {
      const q = D.pick(x, y);
      extend(line, q.x, q.z);
    }
    function remove() {
      const path = tracks.pop();
      if (path) nodes -= path.length;
      s.strokes = tracks.length;
    }
    function cancel() {
      if (line) remove();
      held = line = button = null;
      describe();
    }
    function undo() {
      const path = tracks.at(-1);
      if (path?.marks?.length > 1) {
        const length = path.marks.pop();
        nodes -= path.length - length;
        path.length = length;
      } else remove();
    }
    function stroke(k, repeating = false) {
      const dx = +(k === 'ArrowRight') - (k === 'ArrowLeft');
      const dz = +(k === 'ArrowDown') - (k === 'ArrowUp');
      let path = tracks.at(-1);
      if (!path?.marks) {
        const start = path?.at(-1) || { x: -5, z: 0 };
        path = begin(true);
        if (!path) return;
        extend(path, start.x, start.z);
      }
      const n = path.length, point = path[n - 1];
      extend(path, point.x + dx * 0.5, point.z + dz * 0.5);
      if (path.length > n) path.marks.push(n);
      else if (!path.marks.length) remove();
      else { held = null; return; }
      describe(repeating);
    }
    function control(x, y) {
      if (Math.abs(y - 488) > 36) return;
      if (Math.abs(x - 480) < 111) return 'go';
      if (s.rolling) return;
      if (Math.abs(x - 712) < 91) return 'undo';
      if (Math.abs(x - 248) < 91) return 'clear';
    }
    function activate(action) {
      held = null;
      if (action === 'go') {
        s.rolling = !s.rolling;
        sound.whoosh(0.8);
      } else if (!s.rolling && action === 'undo') undo();
      else if (!s.rolling && action === 'clear') {
        while (tracks.length) remove();
        miss = null;
        s.x = -6;
        s.z = yaw = 0;
      }
      describe();
    }
    const water = new THREE.Color('#51a7ff');
    function river() {
      // From the fixed camera only the top, front and inner edges of the
      // notebooks are visible. Draw the markings before the sheet below.
      const face = D.panel, rightAngle = Math.PI / 2;
      function surface(x, y, z, width, depth, color) {
        face(x, y, z, width, depth, 1, color, 0, 0, -rightAngle);
      }
      for (const side of [-1, 1]) {
        const x = side * 8.8, color = side < 0 ? '#ec3566' : '#7640d6';
        if (side > 0) {
          for (let j = -3; j <= 3; j++) for (let k = 0; k < 2; k++)
            surface(5.75 + k * 0.23, 0.14, j * 0.23, 0.23, 0.23, (j + k) % 2 ? '#fff' : '#110d25');
        }
        for (let j = -2; j <= 2; j++) surface(side * 6.32 + j * 0.64, 0.115, 0, 0.34, 0.09, paper);
        D.box(side * 6.32, 0.055, 0, 3.62, 0.09, 1.67, ink);
        surface(side * 4.82, 0.04, 0, 0.036, 5.84, '#ff5964');
        for (let j = -5; j <= 5; j++)
          if (Math.abs(j) > 1) surface(x, 0.03, j * 0.5, 8.4, 0.025, '#91c9e8');
        surface(x, 0.022, 0, 8.4, 5.82, paper);
        surface(x, 0, 0, 8.62, 6.38, color);
        for (const [y, height, tint] of [[-0.07, 0.14, color], [-0.57, 0.86, paper], [-1.34, 0.68, color]]) {
          face(x, y, 3.19, 8.62, height, 1, tint);
          face(side * 4.49, y, 0, 6.38, height, 1, tint, -side * rightAngle);
        }
        for (let j = 1; j < 4; j++) face(x, -0.23 * j, 3.20, 8.62, 0.025, 1, '#ecb279');
        for (let j = 0; j < 2; j++) {
          const paint = [blue, '#fc4939', '#27cf62', '#ffc619'][side + 1 + j];
          D.group(side * (8.53 + j * 0.22), 0.36, -2.46 + j * 0.69, 1, side * 0.2, 0, 0, () => {
            for (const angle of [0, Math.PI / 4]) {
              D.box(0, 0, 0, 2.94, 0.46, 0.46, paint, 0, 0, angle);
              for (const i of [-1, 1]) D.box(i * 0.94, 0, 0, 0.13, 0.48, 0.48, paper, 0, 0, angle);
            }
            D.cone(-side * 1.72, 0, 0, 0.49, 0.56, 0.49, paint, 0, side * Math.PI / 2);
          });
        }
      }
      D.flag(6.66, 0, -0.38);
      for (let j = 0; j < 36; j++)
        surface((j * 3.87) % 23 - 11.5, -1.63, (j * 1.68) % 17 - 10,
          0.34 + (j % 3) * 0.27, 0.087, j % 2 ? '#7cd7ff' : '#4777cc');
      // Small folded paper boats float below the book covers.
      for (const side of [-1, 1])
        D.group(side * 3.93, -1.47, -5.9, 1, side * 0.3, 0, 0, () => {
          for (const i of [-1, 1]) {
            D.box(i * 0.54, 0, 0, 1.44, 0.27, 0.74, '#ffdfba', 0, i * 0.28);
            D.box(i * 0.39, 0.56, 0, 1.21, 0.11, 0.74, i > 0 ? '#dae9ff' : '#fff', 0, -i * 0.89);
          }
          D.box(0, 0.09, 0.38, 1.69, 0.31, 0.1, '#fff8dd');
        });
      for (let j = -8; j <= 8; j++) {
        const x = j * 0.53, z = curve(x);
        if (j % 4) D.jewel(x, -0.09, z, 0.24, 0.19, 0.24, '#fffeda');
        else D.star(x, -0.1, z, 0.71, 0.71, 0.48, '#ffd122', 0, 0, -Math.PI / 2);
      }
    }
    function bridge(track) {
      // Straight portions share one beam even when a finger moved slowly.
      for (let j = 1; j < track.length;) {
        const a = track[j - 1];
        let b = track[j++];
        const angle = Math.atan2(b.z - a.z, b.x - a.x);
        while (j < track.length) {
          const c = track[j];
          if (Math.abs(angle - Math.atan2(c.z - b.z, c.x - b.x)) > 0.06) break;
          b = track[j++];
        }
        const dx = b.x - a.x, dz = b.z - a.z;
        D.box(a.x + dx / 2, 0.026, a.z + dz / 2, Math.hypot(dx, dz) + 0.26, 0.16, 1.47,
          blue, -Math.atan2(dz, dx));
      }
      for (let j = 2; j < track.length; j += 6)
        D.box(track[j].x, 0.116, track[j].z, 0.29, 0.015, 0.11, paper,
          -Math.atan2(track[j].z - track[j - 1].z, track[j].x - track[j - 1].x));
    }
    return {
      resting() { return !changed && !s.rolling; },
      down(x, y, b) {
        held = null;
        if (b === 2) { if (!line) activate('undo'); return; }
        button = control(x, y);
        if (button) return;
        line = begin();
        if (line) add(x, y);
      },
      move(x, y) { if (p.held && line) add(x, y); },
      up(x, y) {
        if (line) {
          if (x != null) add(x, y);
          if (line.length < 2) remove();
          describe();
        } else if (button && button === control(x, y)) activate(button);
        line = button = null;
      },
      reset: cancel,
      key(k) {
        if (line || button) return;
        if (k === 'Space' || k === 'Enter') activate('go');
        else if (k === 'KeyZ') activate('undo');
        else if (k === 'KeyC') activate('clear');
        else if (!s.rolling && k.startsWith('Arrow')) {
          held = k;
          repeatAt = s.elapsed + 0.36;
          stroke(k);
        }
      },
      release(k) {
        if (k === held) {
          held = null;
          describe();
        }
      },
      step(dt) {
        if (held && s.elapsed >= repeatAt && down(held)) {
          repeatAt += 0.12;
          stroke(held, true);
        }
        if (!s.rolling) return;
        s.x += dt * 3.15;
        let near, next = Infinity;
        for (const track of tracks)
          for (const q of track) {
            const d = (q.x - s.x - 0.36) ** 2 + (q.z - s.z) ** 2;
            if (d < next) {
              next = d;
              near = q;
            }
          }
        // Steer back onto the printed road as the front wheels reach the bank.
        const target = s.x >= 4.35 ? 0 : near && next < 1.4 ** 2 ? near.z : s.z;
        const dz = clamp(target - s.z, -dt * 5, dt * 5);
        s.z += dz;
        yaw += (Math.atan2(-dz, dt * 3.15) - yaw) * Math.min(1, dt * 9);
        if (Math.abs(s.x) < 4.6 && (next > 1.01 ** 2 || Math.abs(s.z - curve(s.x)) > 1.87)) {
          s.rolling = false;
          miss = s.x;
          s.announcement = 'الجسر غير مكتمل، صِل المسار عند علامة التعجب';
          hurt(...D.project(s.x, 1, s.z), 'أكمل الجسر!');
          s.x = -6;
          s.z = yaw = 0;
        }
        if (s.x >= 5.96) {
          s.score = 100 * s.life;
          finish();
        }
      },
      draw() {
        changed = false;
        const size = s.tipSize || 18;
        D.eye(0, 11.24, 9.14, 0, 0, 0, 45);
        D.scenery(river, river, water);
        for (const track of tracks) bridge(track);
        if (miss != null) label('!', ...D.project(miss, 0.48, curve(miss)), Math.max(size, 22), '#ffad80');
        const tip = tracks.at(-1);
        if (!s.rolling && (line || tip?.marks)) {
          const q = tip.at(-1);
          D.cone(q.x, 0.41, q.z, 0.45, 0.55, 0.45, gold, 0, Math.PI);
          D.cyl(q.x, 1.08, q.z, 0.46, 0.86, 0.46, '#ff487f');
        }
        D.shadow(s.x, s.z, 2.02, 0.13);
        D.toy('truck', s.x, 0.81, s.z, 1.64, Math.PI / 2 + yaw);
        if (!s.rolling) {
          label('تراجع', 712, 488, Math.max(size, 23), '#fff', 172);
          label('مسح', 248, 488, Math.max(size, 23), '#ffe1e9', 172);
          if (!tracks.length) label(hint, 480, 83, Math.max(size, 21));
          else if (nodes >= 950 || tracks.length === 20) label('تراجع أو امسح لتكمل الرسم', 480, 83, Math.max(size, 20));
        }
        label(s.rolling ? 'توقّف' : s.x > -6 ? 'تابع' : 'انطلق!', 480, 488, Math.max(size, 27), gold, 205);
      }
    };
  }
);

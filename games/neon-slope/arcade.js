'use strict';
(() => {
  const sides = [-1, 1], gold = '#ffcf26', cyan = '#36fff8';
  const tracks = new WeakMap();
  // A continuous banked ribbon. Share its buffers between restarts. Each
  // station has the same height and cross slope as the objects on the track.
  function makeTrack(D) {
    const strips = [], count = 44;
    const draw = D.model(T => {
      const strip = (color, ...bands) => {
        const geo = new T.BufferGeometry(), index = [];
        const vertices = new T.BufferAttribute(new Float32Array((count + 1) * bands.length * 3), 3);
        vertices.setUsage(T.DynamicDrawUsage);
        geo.setAttribute('position', vertices);
        for (let i = 0; i < count * bands.length; i += 2) {
          const j = i + bands.length;
          index.push(i, i + 1, j, j, i + 1, j + 1);
        }
        geo.setIndex(index);
        strips.push({ vertices, bands });
        return [geo, color];
      };
      return [
        strip('#271e50', -3.87, -1.31, -1.26, 1.26, 1.31, 3.87),
        strip('#493b8a', -4.25, -4, 4, 4.25),
        strip('#1dd6ff', -4, -3.87, 3.87, 4),
        strip('#ff3795', -4.35, -4.25, 4.25, 4.35),
        strip('#59509b', -1.31, -1.26, 1.26, 1.31)
      ];
    }, { unlit: true });
    let previous, anchor;
    function update(d, curve, rise, bank) {
      const origin = curve(d), height = rise(d);
      for (let i = 0; i <= count; i++) {
        const z = d + i * 1.5 - 6;
        const x = curve(z) - origin, y = rise(z) - height, slope = bank(z);
        for (const { vertices, bands } of strips) {
          for (let k = 0; k < bands.length; k++) {
            const offset = bands[k];
            vertices.setXYZ(i * bands.length + k, x + offset, y + slope * offset, d - z);
          }
        }
      }
      // The neon ribbon is self-lit. Only positions change as it rolls past.
      for (const { vertices } of strips) vertices.needsUpdate = true;
    }
    return (d, curve, rise, bank) => {
      // Move the mesh as a whole between stations. Only upload new vertices
      // when the next segment enters view or the player changes course.
      const at = Math.floor(d / 1.5) * 1.5;
      if (at !== anchor || previous !== curve) {
        update(at, curve, rise, bank);
        previous = curve;
        anchor = at;
      }
      D.group(curve(at) - curve(d), rise(at) - rise(d), d - at, 1, 0, 0, 0, draw);
    };
  }
  // Capitals are aerial rings, lower case letters mark gaps in walls.
  // A dash is a low beam across the entire track.
  const routes = [
    'ClcrRclcLrc',
    'CrclLcr-cRcl',
    'Clr-RclrL-rc',
    'C-lcrLrc-lRclr-',
    'Crl-clR-lrcLr-lc',
    'C-lr-clLrc-rlR-lrc'
  ];
  Arcade({
    slug: 'neon-slope',
    bg: 'neon',
    hero: 'marble',
    prop: 'gem',
    tag: 'اقفز عبر الحلقات الذهبية لتحصل على درع',
    keys: '[←] [→] أو اسحب للتوجيه · [مسافة] أو انقر للقفز',
    collection: {
      read: (row, safe) => ({ rings: Math.min(3, safe(row?.rings)) }),
      update(record, s) {
        record.rings = Math.max(record.rings, s.done);
      },
      display(button, { rings: earned }) {
        button.setAttribute('aria-label', button.getAttribute('aria-label') + '، الحلقات ' + earned + ' من 3');
        const row = document.createElement('span');
        row.className = 'rings';
        row.setAttribute('aria-hidden', 'true');
        for (let i = 0; i < 3; i++) {
          const ring = document.createElement('i');
          if (i < earned) ring.className = 'earned';
          row.append(ring);
        }
        button.append(row);
      }
    },
    intro(D, jump, t) {
      for (const side of sides) {
        D.shadow(side * 5.52, 0, 3.5 - jump * 0.5);
        D.ring(side * 5.52, 2.68, -0.45, 4.55, 4.55, 1.45, gold, -side * 0.45);
        D.toy(side < 0 ? 'marble' : 'gem', side * 5.52, 2.2 + jump, 0.36, 2.2, t, t, null, 0, side < 0 ? -t : 0);
      }
    }
  }, ({ s, D, p, axis, clamp, reduced, gain, hurt, finish, label, bar, sound }) => {
    if (!tracks.has(D)) tracks.set(D, makeTrack(D));
    const track = tracks.get(D), route = routes[s.level - 1];
    const spacing = 25 - s.difficulty * 3, lane = 2.56;
    const a = { x: 0, vx: 0, h: 0, vy: 0, speed: 9, boost: 0, shield: false };
    const gates = s.gates = Array.from(route, (code, i) => ({
      z: 34 + i * spacing,
      x: code === '-' ? 0 : ('lcr'.indexOf(code.toLowerCase()) - 1) * lane,
      ring: /[LCR]/.test(code),
      jump: code === '-'
    }));
    const length = s.length = gates.at(-1).z + 23;
    const gems = [];
    for (const g of gates)
      for (let i = 0; i < 3; i++) gems.push({ z: g.z - 15 + i * 3, x: g.x });
    s.racers = [a];
    s.distance = s.next = 0;
    s.life = 4;
    s.help = 'اقفز عبر الحلقات ومرّ بين الحواجز الحمراء';
    s.announcement = s.help;
    s.status = 'حلقات 0/3';
    const phase = (s.level - 1) * 1.7;
    const curve = z => Math.sin(z * 0.059 + phase) * (4.6 + s.difficulty * 1.4) + 1.45 * Math.sin(z * 0.124);
    const rise = z => -0.084 * z + 2.22 * Math.cos(z * 0.095 + phase) + 0.54 * Math.sin(z * 0.18);
    const bank = z => Math.sin(z * 0.059 + phase) * 0.09;
    const accent = ['#ff408a', '#48fff3', '#ff9254', '#c28fff', '#a6ff3d', '#ff43d0'][s.level - 1];
    let dragging = false, cue = '', gem = 0, bonus = 0, steeringId, gemEffect;
    const moved = (x, y) => Math.hypot(x - p.sx, y - p.sy) > 12;
    function jump() {
      if (a.h || a.vy) return;
      a.vy = 8.55;
      sound.jump(0.75);
    }
    function cross(g) {
      const dx = Math.abs(a.x - g.x);
      if (g.ring && Math.hypot(dx, a.h - 1.62) < 1.07) {
        a.shield = true;
        a.boost = 1.25;
        gain(627, 333, 1, 85);
        s.status = 'حلقات ' + s.done + '/3';
        s.announcement = 'درع وتسارع! ' + s.status;
      } else if (g.ring ? dx < 1.4 && a.h < 0.74 : g.jump ? a.h < 0.74 : dx > 1.03) {
        g.hit = true;
        if (a.shield) {
          a.shield = false;
          s.announcement = 'حماك الدرع!';
          a.boost = 0;
        } else {
          a.speed *= 0.57;
          bonus = 0;
          hurt(480, 324, g.ring || g.jump ? 'اقفز!' : 'اتبع الجواهر!');
        }
      } else {
        gain(627, 333, 0, 15);
      }
    }
    function step(dt) {
      let turn = axis().x;
      if (turn) p.active = false;
      if (p.active) turn = clamp(((p.x - 480) / 81 - a.x) * 2, -1, 1);
      a.vx += (turn * 9.7 - a.vx) * Math.min(1, dt * 13);
      a.x = clamp(a.x + a.vx * dt, -3.32, 3.32);
      a.h = Math.max(0, a.h + a.vy * dt - 10 * dt * dt);
      a.vy = a.h ? a.vy - 20 * dt : 0;
      a.boost = Math.max(0, a.boost - dt);
      const descent = rise(s.distance) - rise(s.distance + 1);
      const target = (12.9 + bonus + 5.5 * descent) * s.pace * (a.boost ? 1.23 : 1);
      a.speed += (target - a.speed) * Math.min(1, dt * 2.2);
      s.distance += a.speed * dt;
      while (gem < gems.length && gems[gem].z <= s.distance) {
        if (Math.abs(a.x - gems[gem++].x) < 1 && a.h < 1.22) {
          bonus = Math.min(1.6, bonus + 0.09);
          const effect = gain(a.x > 0 ? 306 : 654, 392, 0, 5);
          if (effect && gemEffect && gemEffect.t > 0.44) {
            effect.points += gemEffect.points;
            effect.message = '+' + effect.points;
            gemEffect.t = 0;
          }
          gemEffect = effect;
        }
      }
      if (gates[s.next]?.z <= s.distance) cross(gates[s.next++]);
      const next = gates[s.next];
      const eta = next ? (next.z - s.distance) / a.speed : Infinity;
      cue = '';
      if (eta < 1.38) {
        if (Math.abs(a.x - next.x) > 0.94 && !next.jump)
          cue = a.x < next.x ? 'يمينًا →' : '← يسارًا';
        else if (eta < 0.76 && eta > 0.1 && !a.h && (next.jump || next.ring)) cue = 'اقفز الآن!';
      }
      if (cue) s.announcement = cue;
      if (s.distance >= length) {
        s.score += Math.floor(length);
        finish(true, s.done === 3 ? 'أحسنت! عبرت الحلقات الثلاث!' : 'وصلت! ' + s.status);
      }
    }
    const night = new THREE.Color('#301858');
    function skyline(d) {
      const base = curve(d);
      // Retro sun and a second, slower layer of buildings behind the towers.
      const sunX = 8.2 - base * 0.4;
      for (let i = -10; i <= 10; i++)
        D.panel(sunX, 4.68 + i * 0.438, -32, 0.876 * Math.sqrt(110 - i * i),
          0.296 + i * 0.006, 1, i > 3 ? '#ffcc43' : i > -2 ? '#ff7342' : accent);
      for (let i = -19; i <= 19; i++) {
        const top = -1 + Math.sin(i * 23.42) * 2.8;
        D.panel(i * 2.7 - base * 0.66, top - 20, -35, 2.7, 40, 1, '#31206b');
        D.panel(i * 2.45, 5 + top * 1.82, -25, 0.11, 0.11, 1, '#dbbeff', 0, 0.7);
      }
      for (const side of sides) {
        for (let i = Math.floor(d / 5); i * 5 < d + 46; i++) {
          const z = d - i * 5, top = -1.9 + 5.1 * Math.cos(i * 1.43 + side);
          const x = curve(i * 5) - base + side * (10 + 2 * Math.sin(i * 31));
          const tint = i % 2 ? accent : cyan;
          D.box(x, top - 10, z, 3.6, 20, 3.34, i % 2 ? '#21164b' : '#35226e');
          D.glow(x, top, z, 3.64, 0.12, 3.4, tint);
          for (let j = 1; j < 6; j++)
            D.panel(x, top - j * 0.94, z + 1.69, j % 3 ? 2.59 : 1.28, 0.18, 1, tint);
          if (i % 2) {
            D.box(x - side, top + 1, z, 0.13, 2, 0.13, '#463983');
            D.glow(x - side, top + 2, z, 0.23, 0.23, 0.23, accent);
          }
        }
      }
    }
    function draw() {
      const d = s.distance, base = curve(d), height = rise(d), t = reduced() ? 0 : s.elapsed;
      const x = z => curve(z) - base, y = (z, u) => rise(z) - height + u * bank(z);
      const cam = reduced() ? 0 : a.x * 0.33;
      D.eye(cam, 4.23, 7, cam * 0.6 + x(d + 8) * 0.59, 0.9 + (reduced() ? 0 : y(d + 9, 0) * 0.24), -6.4, 53);
      // Clear to the night sky behind the moving city. This avoids painting
      // a full-screen sky texture behind the road and every tower.
      D.scenery(d, skyline, night);
      track(d, curve, rise, bank);
      for (let z = Math.floor(d / 3) * 3; z < d + 52; z += 3) {
        const tilt = Math.atan(bank(z));
        D.box(x(z), y(z, 0) + 0.026, d - z, 7.8, 0.016, 0.049, '#4b3d8b', 0, tilt);
        for (const side of sides) {
          const edge = 4.13 * side, h = y(z, edge);
          D.glow(x(z) + edge, h + 0.11, d - z, 0.17, 0.23, 0.18, '#fff');
          if (z % 9 === 0) {
            D.box(x(z) + edge, h - 5.7, d - z, 0.25, 11.4, 0.25, '#251651');
            D.glow(x(z) + edge, h - 0.96, d - z + 0.14, 0.14, 1.93, 0.09, accent);
          }
        }
      }
      for (let i = gem; i < gems.length && gems[i].z < d + 43; i++) {
        const g = gems[i], px = x(g.z) + g.x, py = y(g.z, g.x);
        D.jewel(px, py + 0.76, d - g.z, 0.68, 1.06, 0.68, '#1eeaff', t * 2.8 + i);
        D.shadow(px, d - g.z, 0.92, py);
      }
      for (let i = Math.max(0, s.next - 1); i < gates.length && gates[i].z < d + 50; i++) {
        const g = gates[i], z = d - g.z, px = x(g.z) + g.x, py = y(g.z, g.x);
        if (z > 1.6 || g.hit) continue;
        const tilt = Math.atan(bank(g.z));
        if (g.ring || g.jump) {
          const width = g.ring ? 2.12 : 8;
          D.box(px, py + 0.36, z, width, 0.72, 0.5, '#fa6617', 0, tilt);
          D.glow(px, py + 0.61, z + 0.26, width, 0.17, 0.03, gold, 0, tilt);
          for (let k = -1; k <= 1; k++) {
            const at = g.z - 6 + k * 1.42;
            for (const side of sides)
              D.glow(x(at) + g.x + side * 0.39, y(at, g.x + side * 0.39) + 0.07, d - at,
                0.93, 0.09, 0.23, gold, -side * 0.56, tilt, rise(at + 1) - rise(at));
          }
          if (g.ring) {
            const width = 3.66 + (reduced() ? 0 : Math.max(0, z) * 1.15);
            D.ring(px, py + 2.2, z, width, width, 0.86, gold);
            for (const side of sides) D.star(px + side * 1.48, py + 2.2, z + 0.18, 0.61, 0.61, 0.6, '#fff');
          }
        } else {
          for (let j = -1; j <= 1; j++) {
            const u = j * lane;
            if (u === g.x) continue;
            const xx = x(g.z) + u, h = y(g.z, u) + 1.51;
            D.box(xx, h, z, 2.35, 3.12, 0.7, '#ec174c', 0, tilt);
            D.panel(xx, h, z + 0.36, 2.03, 2.66, 1, '#53174e', 0, tilt);
            for (const side of sides) D.glow(xx, h, z + 0.4, 0.26, 2.01, 0.05, '#fff', 0, side * 0.73 + tilt);
          }
        }
      }
      if (d > length - 53) {
        for (const side of sides)
          D.glow(x(length) + side * 4, y(length, 0) + 1.8, d - length, 0.26, 5, 0.27, cyan);
        for (let i = -6; i <= 6; i++)
          for (let j = 0; j < 2; j++)
            D.box(x(length) + i * 0.64, y(length, 0) + 4.13 + j * 0.64, d - length,
              0.64, 0.64, 0.29, (i + j) % 2 ? '#fff' : '#17102d');
      }
      const floor = a.x * bank(d), h = floor + 0.59 + a.h;
      D.shadow(a.x, 0, 1.94 - a.h * 0.26, floor + 0.04);
      D.toy('marble', a.x, h, 0, 1.19, a.vx * 0.04, 0, s.grace ? '#ff4351' : '#71fff2', -a.x, -d / 0.59);
      if (a.shield) D.ring(a.x, h, 0, 2.23, 2.23, 0.54, gold, 0, 0, 1.13);
      if (!reduced()) {
        for (let i = 1; i <= (a.boost ? 8 : 4); i++) {
          const z = d - i * 0.35, w = 0.22 - i * 0.022;
          for (const side of sides)
            D.jewel(x(z) + a.x - a.vx * 0.017 * i + side * 0.33, y(z, a.x) + 0.34 + a.h, d - z,
              w, w, 0.57, a.boost ? gold : cyan);
        }
      }
      const size = s.tipSize || 18;
      s.noHint = Boolean(cue || d > 22);
      if (cue) label(cue, 480, 83, size + 6, gold);
      else if (a.boost) label('درع وتسارع!', 480, 83, size + 3, gold);
      bar(301, 507, 358, d / length, a.shield ? gold : cyan);
      label(Math.round(a.speed * 3.6) + ' كم/س', 117, 489, size);
    }
    const controls = {
      step, draw,
      key(k) {
        if (['ArrowUp', 'KeyW', 'KeyE', 'Space', 'Enter'].includes(k)) jump();
      },
      down() {
        if (p.touch) dragging = p.active = false;
        else jump();
      },
      move(x, y) {
        if (!p.touch) return;
        if (p.held && moved(x, y)) dragging = true;
        p.active = dragging && p.held;
      },
      up(x, y) {
        if (!p.touch) return;
        p.active = false;
        if (!dragging && !moved(x, y)) jump();
      },
      touch(type, id, x, y) {
        // Leave the steering target with the original contact. The other
        // finger can jump repeatedly without the player lifting their thumb.
        if (type === 'pointerdown') {
          if (steeringId != null) {
            dragging = true;
            jump();
            return;
          }
          steeringId = id;
          Object.assign(p, { x, y, sx: x, sy: y, touch: true, held: true });
          controls.down();
        } else if (id === steeringId) {
          p.x = x;
          p.y = y;
          if (type === 'pointermove') controls.move(x, y);
          else {
            steeringId = null;
            p.active = p.held = false;
            if (type === 'pointerup') controls.up(x, y);
          }
        }
      },
      reset() {
        steeringId = null;
        dragging = false;
      }
    };
    return controls;
  });
})();

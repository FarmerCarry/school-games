'use strict';
// Fold one sheet along the keel, wings and upturned tips. The paper has
// a visible underside when banking. Reuse the same mesh after a restart.
const gliders = new WeakMap();
function foldedPlane(D) {
  if (!gliders.has(D)) gliders.set(D, D.model(T => {
    const paper = [], ink = [], stripe = [];
    function sheet(color, a, b, c) {
      color.push(...a, ...b, ...c, ...c, ...b, ...a);
    }
    const nose = [0, 0.1, -1.72], keel = [0, -0.44, 1.26];
    for (const i of [-1, 1]) {
      const fold = [i * 0.27, 0.09, 1.1], edge = [i * 1.28, 0.23, 1.28];
      const line = [i * 1.02, 0.19, 1.24], tip = [i * 1.39, 0.56, 1.51];
      sheet(ink, nose, keel, fold);
      sheet(paper, nose, fold, line);
      sheet(stripe, nose, line, edge);
      sheet(ink, nose, edge, tip);
      sheet(stripe, [0, 0.09, 0.27], fold, keel);
    }
    function face(points, color) {
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute(points, 3));
      geo.computeVertexNormals();
      return [geo, color];
    }
    return [face(paper, '#fffbe0'), face(ink, '#2354d8'), face(stripe, '#fa4833')];
  }));
  return gliders.get(D);
}
Arcade(
  {
    slug: 'paper-glider',
    bg: 'school',
    hero: 'plane',
    prop: 'coin',
    tag: 'حلّق عبر الحلقات واشحن وقود الطائرة',
    keys: '[اسحب] أو [الأسهم] توجيه · [مسافة] أو [دفع] تسريع'
  },
  ({ s, p, axis, down, clamp, dist, D, bar, label, oval, gain, hurt, sound, reduced }) => {
    const plane = foldedPlane(D), blue = '#2853b9', cream = '#fff7d8';
    s.y = 3.65;
    s.x = s.z = 0;
    s.goal = 8 + s.level;
    s.life = 4;
    s.fuel = 1;
    s.passed = 0;
    s.boosting = false;
    const rings = Array.from({ length: s.goal + s.life }, (_, i) => ({
      x: Math.sin(i * 1.48) * (2.52 + 0.91 * s.difficulty),
      y: 3.65 + Math.sin(i * 0.94) * (1.27 + 0.54 * s.difficulty),
      z: 19 + i * 16
    }));
    s.next = rings[0];
    s.announcement = 'الحلقة الأولى أمامك. حلّق عبر ' + s.goal + ' حلقات.';
    let vy = 0, vx = 0, thrust = false, stick, boost;
    const pad = (x, y) => x > 747 && y > 402;
    const face = D.panel, right = Math.PI / 2;
    function hall() {
      // The camera never leaves the corridor. Walls, floor and roof close
      // the view, including at maximum climb and at the edges of a bank.
      face(0, 5.3, -54, 18, 11, 1, '#82e0ef');
      face(0, 0, -22, 18, 64, 1, '#dea270', 0, 0, -right);
      face(0, 10.6, -22, 18, 64, 1, '#bad9ee', 0, 0, right);
      for (const i of [-1, 1]) {
        // Stop the upper wall behind the trim instead of covering the
        // entire lower panel a second time.
        face(8.5 * i, 6.27, -22, 64, 8.66, 1, '#ffe6a9', -i * right);
        face(8.47 * i, 0.98, -22, 64, 1.96, 1, '#32abc2', -i * right);
        face(8.44 * i, 2, -22, 64, 0.22, 1, cream, -i * right);
        face(i * 5.24, 0.018, -22, 0.16, 64, 1, cream, 0, 0, -right);
      }
    }
    function scenery() {
      const first = Math.floor(s.z / 6);
      for (let j = 0; j < 11; j++) {
        const z = 3 + s.z % 6 - j * 6, n = first + j;
        face(0, 0.012, z, 17, 0.045, 1, '#bc7b53', 0, 0, -right);
        face(0, 10.56, z, 4.6, 1.23, 1, '#fffde2', 0, 0, right);
        for (const i of [-1, 1]) {
          const wall = -i * right, x = 8.4 * i;
          if ((n + i) % 3) {
            face(x, 6.6, z, 5.16, 4.03, 1, '#66caff', wall);
            face(x - 0.015 * i, 3.86, z, 5.16, 1.55, 1, '#b2edff', wall);
            D.box(x - i * 0.07, 5.86, z, 0.14, 5.63, 0.14, cream);
            D.box(x - i * 0.07, 6.7, z, 0.15, 0.17, 5.2, cream);
            D.box(x - i * 0.12, 3.04, z, 0.42, 0.22, 5.56, blue);
          } else {
            for (let k = -1; k <= 1; k++) {
              const at = z + k * 1.74;
              D.box(i * 7.91, 2.85, at, 1.1, 5.7, 1.68, k === 0 ? '#ff555e' : blue);
              face(i * 7.34, 2.9, at + 0.42, 0.21, 0.7, 1, cream, wall);
              for (let h = 0; h < 2; h++) face(i * 7.34, 4.6 + 0.3 * h, at, 0.91, 0.11, 1, '#282657', wall);
            }
            D.star(i * 8.25, 7.6, z, 3.18, 3.18, 0.45, '#ffbd13', wall);
          }
        }
      }
    }
    return {
      down(x, y) { thrust = pad(x, y); },
      up() { thrust = false; p.active = false; },
      touch(type, id, x, y) {
        if (type === 'pointerdown') {
          if (pad(x, y)) boost ??= { id, sx: x, sy: y, x, y };
          else stick ??= { id, sx: x, sy: y, x, y };
        } else if (type === 'pointermove') {
          const point = stick?.id === id ? stick : boost?.id === id ? boost : null;
          if (point) { point.x = x; point.y = y; }
        } else {
          if (boost?.id === id) boost = null;
          if (stick?.id === id) stick = null;
        }
      },
      reset() { thrust = s.boosting = false; boost = stick = null; },
      step(dt) {
        const a = axis();
        s.boosting = (thrust || !!boost || down('Space')) && s.fuel > 0;
        if (s.boosting) s.fuel = Math.max(0, s.fuel - dt * 0.46);
        // One thumb can drag from the boost pad. A separate steering
        // contact takes priority regardless of which landed first.
        const drag = stick || (p.held ? p : null) || boost;
        const steer = drag ? clamp((drag.x - drag.sx) / 94, -1, 1) : a.x;
        const lift = drag ? clamp((drag.sy - drag.y) / 82, -1, 1) : -a.y;
        // A centred stick holds altitude. Exponential damping keeps the
        // bank and the stopping distance consistent across frame rates.
        const follow = 1 - Math.exp(-dt * 10);
        vx += (steer * 7.5 - vx) * follow;
        vy += (lift * 5.35 - vy) * follow;
        s.x = clamp(s.x + vx * dt, -5.8, 5.8);
        s.y = clamp(s.y + vy * dt, 0.82, 6.92);
        s.z += dt * s.pace * (s.boosting ? 14.4 : 9.2);
        const gate = s.next;
        if (gate && s.z >= gate.z) {
          s.next = rings[++s.passed];
          const hit = dist(s.x, s.y, gate.x, gate.y) < 1.62;
          if (hit) {
            gain(...D.project(gate.x, gate.y, 0));
            s.fuel = Math.min(1, s.fuel + 0.23);
            sound.whoosh(0.8);
          } else hurt(480, 350, 'نحو النجمة!');
          s.announcement = hit ? 'أصبت ' + s.done + ' من ' + s.goal : 'فاتتك الحلقة، القلوب المتبقية ' + s.life;
          if (s.next && s.life && s.done < s.goal) {
            const dx = s.next.x - s.x, dy = s.next.y - s.y;
            s.announcement += '. التالية ' + (Math.abs(dx) < 0.8 ? 'أمامك' : dx > 0 ? 'يمينًا' : 'يسارًا')
              + (Math.abs(dy) < 0.7 ? '' : dy > 0 ? ' وأعلى' : ' وأسفل');
          }
        }
      },
      draw() {
        D.eye(s.x * 0.78, 2.43 + s.y * 0.92, 6.87, s.x * 0.8, s.y * 0.9 + 0.1, -6, 53);
        D.scenery(hall, hall, true);
        scenery();
        for (let i = s.passed; i < rings.length; i++) {
          const r = rings[i], z = s.z - r.z;
          if (z < -47) break;
          const near = i === s.passed, aligned = dist(r.x, r.y, s.x, s.y) < 1.62;
          const color = near ? aligned ? '#44ef85' : '#ff9d16' : '#28c3ef';
          D.ring(r.x, r.y, z, 4.98, 4.98, 1.36, color);
          D.star(r.x, r.y, z, 1.81, 1.81, 0.68, '#ffd32a', reduced() ? 0 : 0.44 * Math.sin(s.elapsed * 4));
          if (!near) continue;
          for (let j = 0; j < 4; j++) {
            const a = j * right;
            D.box(r.x + 1.94 * Math.cos(a), r.y + 1.94 * Math.sin(a), z, 1.08, 0.29, 0.34, cream, 0, a);
          }
          if (!aligned && z > -11) {
            const dx = r.x - s.x, dy = r.y - s.y;
            label(Math.abs(dx) > Math.abs(dy) ? dx > 0 ? '→' : '←' : dy > 0 ? '↑' : '↓', 480, 128, 29, '#fff');
          }
        }
        D.shadow(s.x, 0, 2.6, 0, 1.63);
        D.group(s.x, s.y, 0, 1, -vx * 0.018, -vx * 0.061, vy * 0.035, () => {
          plane();
          if (s.boosting && !reduced())
            for (const i of [-1, 1]) D.glow(i * 1.28, 0.22, 2.13, 0.064, 0.06, 1.87, '#77ffff');
        });
        bar(351, 492, 258, s.fuel, '#04eef7', 20);
        if (stick) {
          const dx = stick.x - stick.sx, dy = stick.y - stick.sy;
          const scale = Math.max(1, Math.hypot(dx, dy) / 46);
          // Keep the input display clear of the next ring even if the
          // player starts a drag right over the aircraft.
          oval(122, 450, 52, 52, '#28134c47', '#ffffffcf', 4);
          oval(122 + dx / scale, 450 + dy / scale, 16, 16, '#8ef8ff', '#231649');
        }
        label('دفع', 836, 463, 29, s.boosting ? '#83ff9b' : '#ffdb36', 141);
      }
    };
  }
);

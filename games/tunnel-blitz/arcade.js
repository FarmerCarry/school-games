'use strict';
Arcade(
  {
    slug: 'tunnel-blitz',
    bg: 'neon',
    hero: 'marble',
    prop: 'rocket',
    tag: 'دوّر النفق ومُرّ من الفتحات',
    keys: '[←] [→] أو المس أحد الجانبين · استمرّ للّف'
  },
  ({ s, p, axis, clamp, D, gain, hurt, finish, reduced }) => {
    s.angle = 0;
    s.distance = 0;
    s.goal = 12 + s.level * 3;
    s.life = 4;
    s.help = 'اتبع السهم لتضع الجوهرة أمام الكرة';
    const delta = Math.PI / 6, tolerance = delta * (s.level > 4 ? 1.24 : 1.52);
    const gates = [];
    let a = 0;
    for (let i = 0; i < s.goal; i++) {
      a += Kit.pick([-1, 1]) * (1 + Math.floor(Math.random() * (1 + s.level * 0.4))) * delta;
      gates.push({ z: 24 + i * 19, a });
    }
    function offset() {
      const angle = (gates[s.done]?.a ?? s.angle) - s.angle;
      return Math.atan2(Math.sin(angle), Math.cos(angle));
    }
    s.turn = offset();
    // A down/up pair can arrive between frames. Each tap still turns one
    // facet. Holding continues at the same speed and reversing cancels it.
    let pending = 0;
    function nudge(dir) {
      if (pending * dir < 0) pending = 0;
      pending = clamp(pending + dir * delta, -Math.PI, Math.PI);
    }
    const deep = new THREE.Color('#372781');
    function rim() {
      for (let j = 0; j < 12; j++) {
        const theta = j * delta - s.angle;
        D.group(0, 0, 0, 1, 0, theta, 0, () => {
          D.panel(0, -4.95, -34, 2.68, 88, 1, j % 2 ? '#28215b' : '#30276c', 0, 0, -Math.PI / 2);
          D.glow(0, -4.925, -34, 0.062, 0.045, 88, j % 3 ? '#24dffd' : '#fa49ee');
          for (let k = 0; k < 10; k++)
            D.glow(0, -4.931, -1 - 7 * k + (s.distance % 7), 2.68, 0.031, 0.087, '#6447d5');
        });
      }
    }
    return {
      key(k) {
        if (k === 'ArrowRight' || k === 'KeyD') nudge(1);
        if (k === 'ArrowLeft' || k === 'KeyA') nudge(-1);
      },
      down(x) { nudge(x > 480 ? 1 : -1); },
      reset() { pending = 0; },
      step(dt) {
        const dir = axis().x || (p.held ? (p.x > 480 ? 1 : -1) : 0);
        const speed = dt * 3.76;
        if (dir * pending < 0) pending = 0;
        const step = clamp(pending, -speed, speed);
        s.angle += dir ? dir * speed : step;
        pending -= step;
        s.distance += dt * (12 + s.pace * 3 + s.done * 0.27);
        if (s.distance > gates[s.done].z) {
          const error = Math.abs(offset());
          if (error < tolerance) gain(480, 367, 1, error < 0.34 ? 30 : 10);
          else {
            hurt(480, 357);
            s.done++;
            if (s.done >= s.goal && s.life) finish();
          }
        }
        s.turn = offset();
      },
      draw() {
        D.eye(0, -0.44, 7.1, 0, -1.11, -13, 66);
        // The camera is fixed but the shell rotates and slides every frame.
        D.scenery(s.distance, rim, deep);
        const aligned = Math.abs(s.turn) < tolerance;
        for (let i = s.done; i < gates.length; i++) {
          const g = gates[i], z = s.distance - g.z;
          if (z < -61) break;
          const first = i === s.done;
          D.group(0, 0, z, 1, 0, g.a - s.angle, 0, () => {
            D.toy('gem', 0, -4.12, 0, 1.09, reduced() ? 0 : s.elapsed * 2, 0, '#ffdf26');
            for (let j = 2; j <= 10; j++) {
              const theta = delta * j, x = Math.sin(theta), y = -Math.cos(theta);
              const block = first ? D.cube : D.box;
              block(3.64 * x, 3.64 * y, 0, 2.26, 2.84, 0.92, first ? '#e21e5b' : '#973b98', 0, theta);
              D.glow(3.64 * x, 3.64 * y, 0.476, 1.47, 0.27, 0.042, first ? '#ffb335' : '#ff73dc', 0, theta);
            }
            if (!first) return;
            for (const side of [-1, 1]) {
              // Outline both free edges. The line spans just the open arc.
              D.glow(side * 2.57, -2.81, 0.53, 0.16, 2.62, 0.08, '#fffbd7', 0, side * 1.047);
              D.glow(side * 2.36, -4.09, 0, 2.55, 0.17, 0.33, aligned ? '#53ffaf' : '#ffcd22', 0, side * delta);
            }
            D.glow(0, -4.73, 0, 2.6, 0.17, 0.33, aligned ? '#53ffaf' : '#ffcd22');
          });
        }
        D.toy('marble', 0, -4.15, 0, 1.42, 0, 0, null, 0, -s.distance);
        for (const side of [-1, 1]) {
          if (aligned) D.glow(side * 1.12, -4.28, 0, 0.43, 0.11, 0.24, '#53ffaf');
          else {
            const dir = Math.sign(s.turn);
            D.glow(dir * 1.36, -4.08 + side * 0.21, 0, 0.18, 0.69, 0.21, '#fff9a5', 0, dir * side * 0.84);
          }
        }
      }
    };
  }
);

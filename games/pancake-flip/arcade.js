'use strict';
Arcade(
  {
    slug: 'pancake-flip',
    bg: 'kitchen',
    hero: 'chef',
    prop: 'pancakes',
    tag: 'أفلت داخل المنطقة الخضراء لتكدّس الفطائر',
    keys: '[مسافة] أو [المس] مطوّلًا للشحن ثم أفلت'
  },
  ({ s, clamp, D, label, box, gain, hurt, sound, reduced }) => {
    s.goal = 4 + s.level;
    s.life = 4;
    s.power = s.flips = 0;
    s.holding = s.flying = false;
    s.noHint = true;
    const cream = '#fffad7', berry = '#ee385c', teal = '#109894', navy = '#26305c';
    const start = -4.22, height = 1.54, reach = 1.2, thickness = 0.19;
    const plate = t => 3.36 + Math.sin(t * 1.65) * s.difficulty * 0.98;
    const arc = t => height + 11.72 * t * (1 - t);
    const speed = power => 3.4 + power * 7.84;
    let input, shown, phase = 0, flight = 0, landing, vx = 0, cheer = -1;
    // Solve the descending crossing of the stack surface. The target on
    // the meter is where the plate will be then, even while it is moving.
    function aim() {
      landing = 0.5 + Math.sqrt(0.25 + (height - 0.61 - thickness * s.done) / 11.72);
      const center = (plate(s.elapsed + landing) - start) / landing;
      // Leave a small margin for one display interval of plate motion.
      const half = (reach - 0.15) / landing;
      s.low = (center - half - speed(0)) / 7.84;
      s.high = (center + half - speed(0)) / 7.84;
    }
    aim();
    function press(source) {
      if (s.flying || s.holding) return;
      input = source;
      phase = s.power = 0;
      shown = null;
      s.holding = true;
    }
    function cancel() {
      s.holding = false;
      s.power = phase = 0;
      shown = input = null;
    }
    function release(source) {
      if (!s.holding || input !== source) return;
      s.holding = false;
      s.flying = true;
      flight = 0;
      s.power = shown ?? s.power;
      vx = speed(s.power);
      s.flips++;
      sound.whoosh(0.88);
    }
    function kitchen() {
      const wall = D.panel;
      // Counters and tiled backsplash are drawn once into the static batch.
      for (const i of [-1, 1]) {
        const x = i * 6.53;
        D.box(x, 3.54, -5.89, 5.34, 0.26, 1.23, '#ab5733');
        for (let j = -1; j <= 1; j++) {
          const u = x + j * 1.48, jam = [berry, '#ffa30b', '#7350bd'][j + 1];
          D.cyl(u, 4.31, -5.88, 1.1, 1.28, 1.1, jam);
          D.cyl(u, 5.01, -5.88, 1.17, 0.2, 1.17, cream);
          D.box(u, 4.34, -5.31, 0.73, 0.59, 0.09, cream);
          D.star(u, 4.34, -5.21, 0.69, 0.69, 0.24, jam);
        }
      }
      for (let j = -11; j <= 11; j++) {
        wall(j * 1.1, 4.7, -6.67, 0.036, 9.4, 1, '#c1f6e8');
        wall(j * 1.1, 0.99, -6.45, 1.1, 1.21, 1, j % 2 ? berry : cream);
      }
      for (let j = 1; j <= 8; j++) wall(0, j * 1.1, -6.68, 26, 0.042, 1, '#c1f6e8');
      wall(0, 6, -6.72, 48, 13, 1, '#66d7d0');
      D.box(0, 0.19, -6.26, 26, 0.43, 0.36, '#b55828');
      for (let j = -3; j <= 3; j++)
        wall(0, 0.008, j * 1.7, 23, 0.045, 1, '#cd7b43', 0, 0, -Math.PI / 2);
      wall(0, 0, 0, 40, 20, 1, '#ffb95e', 0, 0, -Math.PI / 2);
      D.box(start, 0.34, 0, 3.81, 0.66, 3.44, berry);
      D.box(start, 0.72, 0, 3.94, 0.18, 3.51, cream);
      D.cyl(start, 0.91, 0, 2.72, 0.22, 2.72, navy);
      D.cyl(start, 1.06, 0, 2.5, 0.15, 2.5, '#fd681d');
      for (const i of [-1, 1]) {
        D.cyl(start + i * 0.94, 0.36, 1.81, 0.41, 0.22, 0.41, navy, 0, 0, Math.PI / 2);
        D.box(start + i * 0.94, 0.43, 1.94, 0.05, 0.16, 0.03, cream);
      }
    }
    function pancake(x, y, roll) {
      D.group(x, y, 0, 1, 0, roll, 0, () => {
        D.cyl(0, 0, 0, 1.92, 0.21, 1.92, '#cb651f');
        D.cyl(0, 0.06, 0, 1.86, 0.135, 1.86, '#ffb331');
        for (let j = 0; j < 5; j++) {
          const angle = 1.2566 * j;
          D.jewel(0.62 * Math.cos(angle), 0.129, 0.62 * Math.sin(angle), 0.21, 0.1, 0.21, '#78393b');
        }
        D.box(0, 0.207, 0, 0.61, 0.16, 0.53, '#ffed68', 0.42);
      });
    }
    function meter() {
      const x = 250, y = 474, w = 460;
      box(x - 4, y - 4, w + 8, 36, navy, 19, null);
      box(x, y, w, 28, '#fff1c4', 14, null);
      box(x + w * s.low, y, (s.high - s.low) * w, 28, '#37d78b', 13, null);
      for (const q of [s.low, s.high]) box(x + w * q - 2, y, 4, 28, navy, 1, null);
      const valid = s.power >= s.low && s.power <= s.high;
      box(x + w * s.power - 7, y - 10, 14, 48, '#fff', 7, navy, 3);
      if (!s.flying)
        label(s.holding ? valid ? 'أفلت!' : 'بين الخطّين' : 'اضغط مطوّلًا', 480, 427, 21, valid ? '#99ff79' : '#fff');
    }
    return {
      down() { press('pointer'); },
      up() { release('pointer'); },
      key(k) { if (['Space', 'KeyW', 'ArrowUp'].includes(k)) press(k); },
      release,
      reset() { if (s.holding) cancel(); },
      step(dt) {
        if (!s.flying) {
          aim();
          if (s.holding) {
            phase = (phase + dt * (0.71 + s.difficulty * 0.19)) % 2;
            s.power = 1 - Math.abs(phase - 1);
          }
          return;
        }
        flight += dt;
        if (flight < landing) return;
        const x = start + vx * landing, target = plate(s.elapsed - (flight - landing));
        s.flying = false;
        cancel();
        if (Math.abs(x - target) <= reach) {
          cheer = s.elapsed;
          gain(...D.project(target, 1.5 + s.done * thickness, 0));
        } else hurt(480, 244, x > target ? 'أخفّ!' : 'أقوى!');
        aim();
      },
      draw() {
        D.eye(0, 5.96, 13.86, 0, 2.26, 0, 34);
        D.scenery(kitchen, kitchen, true);
        const x = plate(s.elapsed), t = reduced() ? 0 : Math.max(0, 1 - (s.elapsed - cheer) * 2.3);
        D.shadow(5.96, -2.29, 3.1, 0, 2.14);
        D.shadow(x, 0, 4.58);
        D.toy('chef', 5.96, 1.68 + 0.55 * Math.sin(t * Math.PI), -2.29, 3.23, -0.46, t * 6);
        D.cyl(x, 0.24, 0, 3.68, 0.42, 3.68, '#f8fcff');
        D.cyl(x, 0.25, 0, 3.7, 0.1, 3.7, teal);
        D.cyl(x, 0.46, 0, 3.02, 0.03, 3.02, '#bdebf3');
        for (let i = 0; i < s.done; i++) {
          const y = 0.59 + i * thickness;
          if (i === s.done - 1) pancake(x, y, 0);
          else D.cyl(x, y, 0, 1.94, thickness, 1.94, i % 2 ? '#f58d26' : '#ffd063');
        }
        D.group(start, 1.27, 0, 1, 0, reduced() ? 0 : 0.24 * Math.max(0, 1 - flight * 3) * s.flying, 0, () => {
          D.cyl(0, 0, 0, 3.04, 0.26, 3.04, navy);
          D.box(-2.18, 0.02, 0, 1.74, 0.21, 0.38, navy);
          D.box(-2.57, 0.02, 0, 1.17, 0.27, 0.42, berry);
        });
        if (s.holding) {
          shown = s.power;
          for (let j = 1; j <= 13; j++) {
            const q = landing * j / 13;
            D.jewel(start + speed(shown) * q, arc(q), 0, 0.173, 0.173, 0.173, cream);
          }
        }
        const time = s.flying ? flight : 0, pos = start + vx * time;
        if (s.flying) D.shadow(pos, 0, 2.22);
        pancake(s.flying ? pos : start, arc(time), s.flying ? -2 * Math.PI * time / landing : 0);
        meter();
      }
    };
  }
);

'use strict';
Arcade(
  {
    slug: 'critter-mart',
    bg: 'kitchen',
    hero: 'cat',
    prop: 'muffin',
    tag: 'قدّم الطلب الصحيح قبل نفاد الوقت',
    keys: '[1] إلى [5] أو المس الطبق · [الأسهم] و [Enter]'
  },
  ({ s, gold, ink, D, label, box, oval, text, gain, hurt, reduced }) => {
    s.time = 30;
    s.goal = 8 + 2 * s.level;
    s.cursor = 0;
    s.actions = 0;
    s.noHint = true;
    const food = ['apple', 'milk', 'muffin', 'pizza', 'berry'],
      names = ['تفاح', 'حليب', 'كب كيك', 'بيتزا', 'عنب'],
      clients = ['cat', 'bunny', 'bear', 'troll', 'frog'];
    const plate = i => (i - 2) * 2.36;
    let enter = 0, wait = 0, last = -1, mistake = 0;
    let second, cursor, comboShown, hintShown;
    const showCombo = () => s.combo >= 3 && s.elapsed - s.last < 1.5;
    s.order = Kit.randInt(0, 4);
    function announce(prefix = '') {
      s.announcement = prefix + 'الطلب ' + (s.done + 1) + ' من ' + s.goal + '، ' +
        names[s.order] + '، الطبق رقم ' + (s.order + 1);
    }
    announce();
    function serve(i) {
      if (i < 0 || i >= food.length || wait > 0) return;
      s.actions++;
      s.cursor = i;
      if (s.order !== i) {
        wait = 0.42;
        mistake = 1.1;
        hurt(280, 158, 'جرّب ثانية');
        announce('جرّب ثانية، ');
        return;
      }
      wait = 0.21;
      enter = 0.32;
      mistake = 0;
      last = i;
      gain(307, 215, 1, s.combo >= 4 ? 30 : 10);
      if (s.done >= s.goal) return;
      s.order = Kit.randInt(0, 4);
      announce();
    }
    // A plate, its number and its name all select the same item. Use the
    // nearest centre so two neighbouring plates can never share a tap.
    function choice(x, y) {
      const [left, mid] = D.project(plate(0), 1, 2.55);
      const step = D.project(plate(1), 1, 2.55)[0] - left;
      const i = Math.round((x - left) / step);
      if (i < 0 || i >= food.length || y < mid - 62 || y > 527) return -1;
      return i;
    }
    const sky = new THREE.Color('#6fb3d5');
    function market() {
      D.box(0, 0.89, -7.9, 30, 1.78, 0.44, '#42bfa9');
      for (let i = -6; i <= 6; i++) {
        const x = i * 1.45, tint = i % 2 ? '#fff4cb' : '#fa3857';
        D.box(x, 6.1, -4, 1.45, 0.28, 3.6, tint, 0, 0, 0.23);
        D.box(x, 5.48, -2.26, 1.45, 0.56, 0.21, tint);
        D.box(x, 5.18, -2.26, 1.09, 0.11, 0.19, tint);
      }
      for (const side of [-1, 1]) {
        D.box(7.25 * side, 2.64, -2.64, 0.34, 5.44, 0.38, '#ad5633');
        for (let j = 0; j < 2; j++) {
          const y = j * 1.58, x = 6.29 * side;
          D.box(x, y + 0.72, -4.6, 4.22, 1.46, 1.46, '#9e4d2a');
          for (let k = 0; k < 3; k++)
            D.box(x, y + 0.31 + k * 0.49, -3.83, 4.32, 0.38, 0.19, '#ef963a');
          for (let k = -2; k <= 2; k++) {
            const px = x + k * 0.74;
            D.jewel(px, y + 1.55, -4.36, 0.91, 1, 1, j ? '#93d922' : '#ff5061');
            D.jewel(px + 0.18, y + 2.02, -4.37, 0.57, 0.28, 0.24, '#188947', 0, 0.58);
          }
        }
      }
      D.box(0, -0.12, 5.14, 16, 0.54, 0.12, '#cc6235');
      for (let i = -8; i <= 8; i++)
        D.box(i * 0.9, 0.25, 2.79, 0.4, 0.02, 4.61, '#30c5c1');
      D.box(0, 0.29, 0.64, 16, 0.12, 0.17, '#fff1b6');
      D.box(0, 0.13, 2.79, 16, 0.23, 4.67, '#24b4bc');
      D.panel(0, 0, -3.5, 34, 8.6, 1, '#ffd87e', 0, 0, -Math.PI / 2);
    }
    return {
      resting() {
        return reduced() && second === Math.ceil(s.time) && cursor === s.cursor &&
          hintShown === (mistake > 0) && comboShown === showCombo();
      },
      step(dt) {
        wait -= dt;
        mistake = Math.max(0, mistake - dt);
        enter = Math.max(0, enter - dt);
      },
      key(k) {
        if (k === 'Space' || k === 'Enter' || k === 'NumpadEnter') serve(s.cursor);
        if (k === 'ArrowLeft' || k === 'ArrowRight') {
          s.cursor = (s.cursor + (k === 'ArrowRight' ? 1 : 4)) % 5;
          s.announcement = 'الطبق ' + (s.cursor + 1) + '، ' + names[s.cursor] + '، المطلوب ' + names[s.order];
        }
        if (/^(Digit|Numpad)[1-5]$/.test(k)) serve(+k.at(-1) - 1);
      },
      move(x, y) {
        const i = choice(x, y);
        if (i >= 0) s.cursor = i;
      },
      down(x, y) { serve(choice(x, y)); },
      draw() {
        second = Math.ceil(s.time);
        cursor = s.cursor;
        hintShown = mistake > 0;
        comboShown = showCombo();
        const size = Math.max(24, s.tipSize || 18);
        D.eye(0, 5.47, 11.37, 0, 2.1, 0, 43);
        D.scenery('market', market, sky);
        const still = reduced(), t = still ? 0 : s.elapsed, slide = still ? 0 : enter / 0.32;
        const x = -1.35 - slide * 1.84;
        D.toy(clients[s.done % 5], x, 1.55, -1.34, 3.06, 0.32, t * 3);
        D.shadow(x, -1.34, 4.59);
        // Keep the order facing forward so the picture always matches its tray.
        D.cube(1.74, 3.46, -1.51, 3.04, 2.46, 0.36, '#fffbe9');
        D.box(0.4, 2.83, -1.5, 0.61, 0.58, 0.21, '#fffbe9', 0, 0.4);
        D.toy(food[s.order], 1.74, 3.64, -0.99, 1.7);
        label(names[s.order], ...D.project(1.74, 2.23, -1.28), size, '#fff', 136);
        for (let i = 0; i < 5; i++) {
          const x = plate(i), active = s.cursor === i, hint = mistake > 0 && i === s.order;
          const color = hint ? '#8df555' : active ? gold : '#fff';
          D.shadow(x, 2.55, 2.61, 0.26);
          D.cyl(x, 0.38, 2.55, 2.16, 0.24, 2.16, color);
          D.cyl(x, 0.51, 2.55, 1.82, 0.05, 1.82, '#fff5df');
          D.toy(food[i], x, 1.24 + (active ? 0.11 : 0), 2.55, 1.43, 0.19 * Math.sin(t + i));
          const u = D.project(x, 1, 2.55)[0];
          box(u - 75, 468, 150, 54, color, 27);
          oval(u - 48, 495, 21, 21, ink);
          text(i + 1, u - 48, 496, size + 2, '#fff', null);
          text(names[i], u + 20, 495, size, ink, null, 92);
          if (hint) label('↓', ...D.project(x, 2.54, 2.55), Math.max(size, 26), color, 46);
        }
        if (slide) D.toy(food[last], plate(last) * slide - 1.35 * (1 - slide),
          1.46 + 4 * slide * (1 - slide), -0.49 + 3.04 * slide, 0.65 + 0.63 * slide);
      }
    };
  }
);

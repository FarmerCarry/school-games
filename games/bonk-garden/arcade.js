'use strict';
Arcade(
  {
    slug: 'bonk-garden',
    bg: 'garden',
    hero: 'carrot',
    prop: 'hammer',
    tag: 'اضرب الجزر واترك الأرانب',
    keys: '[انقر] أو اضغط الحرف · [الأسهم] اختيار · [مسافة] ضربة',
    typing: true
  },
  ({ s, dist, D, label, gain, hurt, sound, gold, reduced }) => {
    s.goal = 11 + s.level * 2;
    s.time = 34;
    s.swings = 0;
    s.selected = 5;
    const letters = 'QWERASDFZXCV';
    const holes = s.holes = Array.from(letters, (letter, i) => ({
      x: ((i % 4) - 1.5) * 2.64,
      z: (Math.floor(i / 4) - 1) * 2.78,
      letter,
      t: 0
    }));
    const life = 1.85 / s.pace;
    let spawn = 0.65 / s.pace, strike = 0, struck = 0, cursor = false;
    Kit.pick(holes).t = life;
    function garden() {
      for (let j = -10; j <= 10; j++) {
        D.box(j * 1.09, 0.21, -5.56, 0.78, 1.58, 0.24, '#ffebbb');
        D.box(j * 1.09, 1, -5.56, 0.56, 0.56, 0.23, '#ffebbb', 0, Math.PI / 4);
      }
      D.box(0, 0.45, -5.69, 23, 0.22, 0.18, '#df904b');
      for (const side of [-1, 1]) {
        D.tree(side * 8.26, -0.5, -5.98, 2.23);
        D.tree(side * 6.42, -0.5, -7.28, 1.79);
        for (let j = 0; j < 6; j++) {
          const x = side * (6.23 + (j % 3) * 0.5), z = -3.84 + j * 1.63;
          D.glow(x, -0.47, z + 0.12, 0.82, 0.01, 0.68, '#60b83e', 0.65);
          for (let k = 0; k < 3; k++)
            D.box(x, -0.32, z, 0.21, 0.16, 0.86, j % 2 ? '#fff9d9' : '#ff6aa1', k * 1.05);
          D.jewel(x, -0.15, z, 0.4, 0.33, 0.4, '#ffb500');
        }
      }
      // Three wooden planter boxes, each with a recessed bed of earth.
      for (const z of [-2.78, 0, 2.78]) {
        for (const side of [-1, 1]) {
          D.glow(0, 0.14, z + side * 1.18, 11.2, 0.03, 0.21, '#ffbf4f');
          D.panel(0, -0.096, z + side * 1.18 + 0.105, 11.2, 0.49, 1, '#ffac48');
          D.box(side * 5.47, -0.09, z, 0.26, 0.52, 2.59, '#ffc464');
          for (let j = -1; j <= 1; j++)
            D.box(j * 2.64 + side * 0.18, 0.012, z + 0.59 * side, 0.19, 0.03, 0.12, '#df8a47', j);
        }
        D.glow(0, -0.01, z, 10.84, 0.02, 2.41, '#d77339');
        D.panel(0, -0.45, z + 1.35, 11.4, 0.14, 1, '#529836', 0, 0, -Math.PI / 2);
      }
      for (const a of holes) {
        D.cyl(a.x, 0.118, a.z, 1.59, 0.023, 1.59, '#42233c');
        D.cyl(a.x, 0.055, a.z, 1.88, 0.119, 1.88, '#93412b');
      }
      // Soil and grass are horizontal under fixed lights. Use their lit
      // colours directly and let the beds reject hidden lawn fragments.
      for (let j = -16; j <= 16; j++)
        D.glow(1.1 * j, -0.49, 0, 1.1, 0.02, 32, j % 2 ? '#88e350' : '#95f250');
    }
    const badge = (a) => D.project(a.x, 0.18, a.z + 0.86);
    function hit(i) {
      const a = holes[i];
      if (!a) return;
      struck = s.selected = i;
      strike = 0.22;
      s.swings++;
      sound.impact(0.4);
      if (!a.t) return;
      if (!a.rabbit) gain(...D.project(a.x, 1, a.z));
      else {
        hurt(...D.project(a.x, 1, a.z), 'أرنب!');
        s.time = Math.max(0, s.time - 1.5);
      }
      a.t = 0;
    }
    return {
      step(dt) {
        strike = Math.max(0, strike - dt);
        for (const a of holes) a.t = Math.max(0, a.t - dt);
        if ((spawn -= dt) <= 0) {
          const a = Kit.pick(holes.filter((a, i) => !a.t && (!strike || i !== struck)));
          a.t = life;
          a.rabbit = Math.random() < 0.16;
          spawn += 0.65 / s.pace;
        }
      },
      key(k) {
        const moves = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -4, ArrowDown: 4 };
        const delta = moves[k];
        if (delta) {
          cursor = true;
          const next = s.selected + delta;
          if (holes[next] && (Math.abs(delta) === 4 || (next >> 2) === (s.selected >> 2))) s.selected = next;
        } else if (k === 'Enter' || k === 'Space') {
          cursor = true;
          hit(s.selected);
        } else if (/^Key[A-Z]$/.test(k)) {
          cursor = false;
          hit(letters.indexOf(k[3]));
        }
      },
      down(x, y) {
        cursor = false;
        // The back row is compressed by perspective. Test the actual key
        // badges and the raised toys as well as the mouth of each hole.
        let best = 53, index = -1;
        holes.forEach((a, i) => {
          const d = Math.min(
            dist(x, y, ...badge(a)) * 1.45,
            dist(x, y, ...D.project(a.x, 0.13, a.z)),
            a.t ? dist(x, y, ...D.project(a.x, 1.02, a.z)) : Infinity
          );
          if (d < best) {
            best = d;
            index = i;
          }
        });
        hit(index);
      },
      draw() {
        D.eye(0, 11.28, 6.58, 0, 0, 0, 44);
        D.scenery(garden, garden, true);
        const t = reduced() ? 0 : s.elapsed;
        holes.forEach((a, i) => {
          const active = cursor && i === s.selected;
          if (active) D.ring(a.x, 0.16, a.z, 2.09, 2.09, 0.62, gold, 0, 0, Math.PI / 2);
          if (a.t) {
            const rise = reduced() ? 1 : Math.min(1, a.t * 7, 0.24 + (life - a.t) * 7);
            D.toy(a.rabbit ? 'bunny' : 'carrot', a.x, rise * 0.74, a.z, 1.46,
              0.24 * Math.sin(t * 6), t * 8, null, 0, -0.44);
          }
          label(a.letter, ...badge(a), 20, active ? gold : '#fffbe5', 46);
        });
        if (strike && !reduced()) {
          const a = holes[struck], lift = (1 - strike / 0.22) ** 2;
          D.toy('hammer', a.x + 0.31 + lift, 0.56 + lift * 1.8, a.z, 1.57, 0, 0, null, 1.44 - lift);
        }
      }
    };
  }
);

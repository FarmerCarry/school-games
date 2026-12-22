'use strict';
Arcade(
  {
    slug: 'tic-tac-toe',
    bg: 'school',
    hero: 'cross',
    prop: 'nought',
    tag: 'اصنع صفًّا قبل خصمك',
    keys: '[انقر] أو اختر مربعًا بالأسهم و [Enter]',
    players: 2,
    duo: 'تبادلا الأدوار لاختيار المربعات'
  },
  ({ s, reduced, clamp, gold, ink, D, label, text, gain, finish, sound }) => {
    // Four in a row on a 4×4 board leaves only ten lines, most easily
    // blocked. A fifth row and column allow overlapping threats and forks.
    const n = s.level === 6 ? 5 : s.level > 3 ? 4 : 3,
      need = s.level === 6 ? 4 : 3,
      d = 6 / n;
    const lines = [];
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++)
        for (const [a, b] of [[0, 1], [1, 0], [1, 1], [-1, 1]]) {
          if (x + a * (need - 1) < 0 || x + a * (need - 1) >= n || y + b * (need - 1) >= n) continue;
          lines.push(Array.from({ length: need }, (_, i) => x + y * n + i * (a + n * b)));
        }
    let wait = 0, win = null, resetAt = 0, showCursor = true, blocked = 0;
    const cells = (s.board = Array(n * n).fill(0)),
      wins = (s.wins = [0, 0, 0]);
    const placed = Array(n * n).fill(-1);
    const paper = new THREE.Color('#fffddd');
    let dirty = true;
    s.turn = 1;
    s.cursor = 0;
    s.noHint = true;
    s.moves = 0;
    s.status = 'الفوز بجولتين';
    const names = ['', 'إكس', 'أو'];
    const cx = i => -3 + ((i % n) + 0.5) * d;
    const cz = i => -3 + (Math.floor(i / n) + 0.5) * d;
    const position = i => 'الصف ' + (1 + Math.floor(i / n)) + '، العمود ' + (1 + i % n) + ' من اليسار';
    const result = () => win ? 'نقطة لصالح ' + names[s.turn] + '!' : 'تعادل!';
    const thinking = () => s.turn === 2 && s.players === 1;
    function describe(prefix = '') {
      dirty = true;
      const focus = showCursor ? '. ' + position(s.cursor) + '، ' + (names[cells[s.cursor]] || 'فارغ') : '';
      s.announcement = prefix + (resetAt ? result() + ' إكس ' + wins[1] + '، أو ' + wins[2] :
        thinking() ? 'الخصم يفكّر' : 'دور ' + names[s.turn] + focus);
    }
    describe('اجمع ' + need + ' في صف. تحرّك بالأسهم واضغط Enter للاختيار. ');
    function move(i) {
      cells[i] = s.turn;
      placed[i] = s.elapsed;
      s.moves++;
      blocked = 0;
      sound.pop(0.7);
      win = lines.find(l => l.every(k => cells[k] === s.turn));
      if (win || !cells.includes(0)) {
        resetAt = s.elapsed + 1;
        if (win) {
          wins[s.turn]++;
          if (s.players === 2 || s.turn === 1) gain(s.turn === 1 ? 150 : 810, 340, 0, 50);
          else s.errors++;
        }
      } else {
        s.turn = 3 - s.turn;
        wait = 0.52;
      }
      describe(names[cells[i]] + ' في ' + position(i) + '. ');
    }
    function ai() {
      const legal = cells.flatMap((v, i) => (v ? [] : [i]));
      const rank = i =>
        lines.reduce((v, l) => {
          if (!l.includes(i)) return v;
          const a = l.filter(k => cells[k] === 1).length,
            b = l.filter(k => cells[k] === 2).length;
          return v + (!a ? Math.pow(12, b) * 2 : !b ? Math.pow(12, a) : 0);
        }, Math.random() * 4);
      const moves = legal.map(i => [i, rank(i)]).sort((a, b) => b[1] - a[1]);
      move(Math.random() < [0, 0.55, 0.28, 0.08, 0.3, 0.12, 0.02][s.level] ? Kit.pick(legal) : moves[0][0]);
    }
    function step(dt) {
      if (blocked && blocked <= s.elapsed) {
        blocked = 0;
        describe();
      }
      if (resetAt) {
        if (s.elapsed < resetAt) return;
        if (wins[s.turn] === 2) return finish(s.players === 2 || s.turn === 1, 'فاز ' + names[s.turn] + '!');
        cells.fill(0);
        win = null;
        resetAt = 0;
        s.turn = 3 - s.turn;
        wait = 0.55;
        describe('جولة جديدة. ');
      } else if (thinking() && (wait -= dt) <= 0) ai();
    }
    function play(i) {
      if (resetAt || thinking()) return;
      if (cells[i]) {
        blocked = s.elapsed + 0.67;
        sound.error();
        describe('مربّع مشغول. ');
      } else move(i);
    }
    function hitCell(x, y) {
      const q = D.pick(x, y, 0.55);
      if (Math.abs(q.x) >= 3 || Math.abs(q.z) >= 3) return -1;
      return Math.floor((q.x + 3) / d) + n * Math.floor((q.z + 3) / d);
    }
    function desk() {
      // Graph paper under the board, with a bound edge and a wooden ruler.
      // The paper colour fills the gaps between grid lines. Draw the
      // wooden margin flush with the page, without an exposed side wall.
      const strip = (x, y, z, w, h, color) => D.panel(x, y, z, w, h, 1, color, 0, 0, -Math.PI / 2);
      for (const k of [-1, 1]) {
        strip(k * 11.15, -0.04, 0, 5.7, 11, '#e59656');
        strip(0, -0.04, k * 9.5, 28, 8, '#e59656');
      }
      for (let i = -11; i <= 11; i++) {
        strip(i * 0.71, 0.003, 0, 0.023, 11, '#b1c6c1');
        if (Math.abs(i) < 8) strip(0, 0.009, i * 0.71, 16.6, 0.023, '#b1c6c1');
      }
      strip(6.87, 0.017, 0, 0.04, 11, '#ff7989');
      for (let i = -6; i <= 6; i++) {
        D.box(-7.72, 0.015, i * 0.8, 0.23, 0.02, 0.23, '#734980');
        D.box(-8.13, 0.093, i * 0.8, 0.9, 0.15, 0.12, '#535082');
      }
      D.group(5.5, 0.09, -4.5, 1, -0.38, 0, 0, () => {
        D.box(0, 0, 0, 4.9, 0.14, 0.87, '#ffaf25');
        for (let i = -11; i <= 11; i++)
          D.box(i * 0.2, 0.08, 0.32, 0.036, 0.03, i % 5 ? 0.18 : 0.39, '#834137');
      });
      D.box(0, 0.281, 0, 6.27, 0.512, 6.27, '#3c236f');
      for (const k of [-1, 1]) {
        D.box(k * 3.18, 0.23, 0, 0.13, 0.41, 6.48, '#a77fff');
        D.box(0, 0.23, k * 3.18, 6.23, 0.41, 0.13, '#a77fff');
      }
    }
    return {
      step,
      resting() { return reduced() && !dirty; },
      down(x, y) {
        const i = hitCell(x, y);
        if (i < 0) return;
        s.cursor = i;
        showCursor = false;
        play(i);
      },
      move(x, y) {
        const i = hitCell(x, y);
        if (i === (showCursor ? s.cursor : -1)) return;
        showCursor = i >= 0;
        if (showCursor) s.cursor = i;
        describe();
      },
      key(k) {
        if (k.startsWith('Arrow')) {
          const x = s.cursor % n, y = Math.floor(s.cursor / n);
          s.cursor = clamp(x + (k === 'ArrowRight') - (k === 'ArrowLeft'), 0, n - 1)
            + n * clamp(y + (k === 'ArrowDown') - (k === 'ArrowUp'), 0, n - 1);
          showCursor = true;
          blocked = 0;
          describe();
        } else if (k === 'Enter' || k === 'Space' || /^Digit[1-9]$/.test(k)) {
          showCursor = true;
          if (k.startsWith('Digit')) s.cursor = +k[5] - 1;
          play(s.cursor);
        }
      },
      draw() {
        D.eye(0, 9.5, 8.1, 0, 0.26, 0, n === 5 ? 34 : 36);
        D.scenery('notebook', desk, paper);
        dirty = false;
        const still = reduced(), t = still ? 0 : s.elapsed;
        cells.forEach((v, i) => {
          const x = cx(i), z = cz(i), high = win?.includes(i) ? 0.16 : 0;
          const selected = showCursor && !resetAt && s.cursor === i && (s.players === 2 || s.turn === 1);
          const color = high ? '#abef54' : selected ? '#ffd345' : '#f8f1d6';
          if (high) D.box(x, 0.65, z, d - 0.12, 0.26, d - 0.12, '#418134');
          D.panel(x, 0.55 + high * 1.5, z, d - 0.12, d - 0.12, 1, color, 0, 0, -Math.PI / 2);
          if (selected) {
            const edge = d / 2 - 0.13;
            for (const a of [-1, 1]) for (const b of [-1, 1]) {
              D.box(x + a * edge, 0.58, z + b * (edge - 0.09), 0.065, 0.055, 0.24, ink);
              D.box(x + a * (edge - 0.09), 0.58, z + b * edge, 0.24, 0.055, 0.065, ink);
            }
          }
          if (v) {
            const lift = still ? 0 : (1 - Math.min(1, (s.elapsed - placed[i]) / 0.21)) ** 2;
            D.toy(v === 1 ? 'cross' : 'nought', x, 0.55 + d * 0.09 + high * 1.5 + lift,
              z, d * 0.79, 0, 0, null, 0.32 * lift);
          } else if (n === 3) text(i + 1, ...D.project(x, 0.56, z), 25, selected ? ink : '#675481', null);
        });
        if (win) {
          const a = win[0], b = win.at(-1);
          const y = 0.84 + 0.18 * d;
          D.rod(cx(a), y, cz(a), cx(b), y, cz(b), 0.095, '#502378');
        }
        for (const j of [1, 2]) {
          const x = (j === 1 ? -1 : 1) * (n === 5 ? 4.53 : 4.74), u = j === 1 ? 130 : 830;
          const active = s.turn === j && !resetAt;
          D.shadow(x, 1.14, 3.15);
          D.toy(j === 1 ? 'bunny' : 'bear', x, 1.22 + (active ? 0.15 * Math.abs(Math.sin(t * 4)) : 0),
            1.1, n === 5 ? 2.06 : 2.27, j === 1 ? 0.39 : -0.39, active ? t * 3 : 0, undefined, 0, -0.54);
          label((j === 1 ? 'X   ' : 'O   ') + wins[j], u, 391, 27, j === 1 ? '#8ddfff' : '#ff9baf', 121);
          if (active) label(j === 2 && s.players === 1 ? 'يفكّر…' : 'دور ' + names[j], u, 448, 22, gold);
        }
        const msg = resetAt ? result() :
          blocked > s.elapsed ? 'اختر مربعًا فارغًا' : 'اجمع ' + need + ' في صف';
        label(msg, 480, 76, 22, resetAt ? gold : '#fff');
      }
    };
  }
);

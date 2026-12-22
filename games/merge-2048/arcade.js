'use strict';
Arcade(
  {
    slug: 'merge-2048',
    bg: 'sugar',
    hero: 'two',
    prop: 'block',
    tag: 'ادمج الأعداد المتساوية',
    keys: '[الأسهم] أو اسحب أو انقر اتجاهًا · [Z] تراجع'
  },
  ({ s, p, ink, gold, D, text, label, box, pop, finish, sound, reduced }) => {
    const cells = (s.board = Array(16).fill(0)), history = [];
    const colors = [
      '#ece8fa', '#fff290', '#ffc134', '#ff9543', '#ff7996', '#ff6acb',
      '#d597ff', '#94abff', '#22cfff', '#46eabc', '#88ed2d', '#ffe005'
    ];
    const goal = [32, 64, 128, 256, 512, 2048][s.level - 1];
    const x = i => ((i % 4) - 1.5) * 1.6, z = i => ((i >> 2) - 1.5) * 1.6;
    const arrows = [[754, 249, '←'], [828, 176, '↑'], [902, 249, '→'], [828, 322, '↓']];
    const keys = ['ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown', 'KeyA', 'KeyW', 'KeyD', 'KeyS'];
    const lines = arrows.map((_, direction) => Array.from({ length: 4 }, (_, row) =>
      Array.from({ length: 4 }, (_, i) => {
        const col = direction > 1 ? 3 - i : i;
        return direction % 2 ? row + col * 4 : row * 4 + col;
      })
    ));
    s.undo = 3;
    s.moves = 0;
    s.noHint = true;
    let started = 0, direction = -1, contact = false;
    const paths = [], changed = [];
    function announce() {
      // Read each row in the same left-to-right order as its arrow keys.
      const rows = lines[0].map(ids => ids.map(i => cells[i] || 'فارغ').join('، '));
      s.announcement = 'الهدف ' + goal + '. الصفوف من اليسار إلى اليمين. ' +
        rows.join('. ') + '. فرص التراجع ' + s.undo;
    }
    function spawn() {
      const i = Kit.pick(cells.flatMap((v, i) => v ? [] : [i]));
      cells[i] = Math.random() < 0.1 ? 4 : 2;
      changed.push(i);
    }
    spawn();
    spawn();
    announce();
    function slide(dir) {
      if (dir < 0) return;
      const old = cells.slice(), score = s.score;
      const travel = [], merges = [];
      for (const line of lines[dir]) {
        const sources = line.filter(i => old[i]);
        for (const to of line) {
          const from = sources.shift();
          if (from === undefined) { cells[to] = 0; continue; }
          const v = old[from];
          cells[to] = v;
          travel.push({ from, to, v });
          if (v === old[sources[0]]) {
            travel.push({ from: sources.shift(), to, v });
            cells[to] *= 2;
            s.score += cells[to];
            merges.push(to);
          }
        }
      }
      if (old.every((v, i) => cells[i] === v)) return;
      history.push({ old, score });
      if (history.length > 3) history.shift();
      s.moves++;
      direction = dir;
      paths.splice(0, paths.length, ...travel);
      changed.splice(0, changed.length, ...merges);
      started = s.elapsed;
      for (const i of merges) pop(...D.project(x(i), 1.26, z(i)), '+' + cells[i]);
      spawn();
      announce();
      sound.pop(merges.length ? 1 : 0.6);
      if (cells.includes(goal)) finish();
      else if (!cells.some((v, i) => !v || (i % 4 < 3 && cells[i + 1] === v) || cells[i + 4] === v)) finish(false);
    }
    function undo() {
      if (!history.length || !s.undo) return;
      s.undo--;
      s.errors++;
      s.moves--;
      const { old, score } = history.pop();
      cells.splice(0, 16, ...old);
      s.score = score;
      changed.length = paths.length = 0;
      started = s.elapsed;
      direction = -1;
      announce();
      sound.back();
    }
    function tray() {
      // Sugar tiles sit in individual wells on a raised wafer tray.
      for (let i = 0; i < 16; i++) D.glow(x(i), 0.326, z(i), 1.49, 0.09, 1.49, '#74499c');
      D.box(0, 0.123, 0, 6.79, 0.33, 6.79, '#422572');
      D.box(0, -0.1, 0, 6.91, 0.16, 6.91, '#ffb453');
      D.box(0, -0.24, 0, 6.92, 0.16, 6.92, '#ad4869');
      for (let n = -5; n <= 5; n++) {
        const c = n % 2 ? '#ff5384' : '#fff3cf';
        for (const side of [-1, 1]) {
          D.box(n * 0.62, 0.355, side * 3.37, 0.62, 0.18, 0.19, c);
          D.box(side * 3.37, 0.355, n * 0.59, 0.19, 0.18, 0.59, c);
        }
      }
      D.cyl(-4.97, -0.04, 0.27, 2.65, 0.66, 2.45, '#e4548c');
      D.cyl(-4.97, 0.28, 0.27, 2.71, 0.21, 2.55, '#ffebb4');
      for (let n = 0; n < 40; n++) {
        const x = n % 2 ? 1 : -1;
        D.glow(x * (3.9 + n * 0.278 % 3.42), -0.29, n * 3.71 % 10 - 6, 0.13, 0.06, 0.42,
          ['#ff81a8', '#ffeca1', '#fff2fa'][n % 3], n * 4.2);
      }
      D.glow(0, -0.38, 0, 40, 0.12, 40, '#ffb1cb');
    }
    function piece(v, X, Z, rise) {
      const h = 0.57 + rise;
      D.cube(X, 0.38 + h / 2, Z, 1.49, h, 1.49, colors[Math.log2(v)]);
      text(v, ...D.project(X, 0.39 + h, Z), v >= 1000 ? 27 : 35, ink, null, 67);
    }
    return {
      key(k) {
        if (k === 'KeyZ' || k === 'KeyU') undo();
        else slide(keys.indexOf(k) % 4);
      },
      down() { contact = true; },
      reset() { contact = false; },
      up(u, v) {
        if (!contact) return;
        contact = false;
        const dx = u - p.sx, dy = v - p.sy;
        if (Math.max(Math.abs(dx), Math.abs(dy)) >= 22)
          slide(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 2 : 0) : dy > 0 ? 3 : 1);
        else if (Math.abs(u - 828) <= 98 && Math.abs(v - 429) <= 35) undo();
        else slide(arrows.findIndex(([a, b]) => Math.abs(a - u) <= 36 && Math.abs(b - v) <= 36));
      },
      resting() { return s.elapsed - started > 0.36; },
      draw() {
        D.eye(0, 10.7, 6.71, 0, 0, 0, 37);
        D.scenery(tray, tray, true);
        const age = s.elapsed - started, slideTime = 0.135;
        const glide = reduced() ? 1 : 1 - Math.max(0, 1 - age / slideTime) ** 3;
        if (paths.length && glide < 1) {
          for (const { from, to, v } of paths)
            piece(v, x(from) + (x(to) - x(from)) * glide, z(from) + (z(to) - z(from)) * glide, 0);
        } else {
          const rise = reduced() ? 0 : Math.max(0, 0.21 - (age - (paths.length ? slideTime : 0))) * 1.17;
          cells.forEach((v, i) => { if (v) piece(v, x(i), z(i), changed.includes(i) ? rise : 0); });
        }
        const lift = !reduced() && changed.length > 1 ? Math.sin(Math.PI * Math.min(age / 0.33, 1)) * 0.36 : 0;
        D.toy('marsh', -4.97, 1.18 + lift, 0.27, 1.94, 0.35, lift * 4);
        D.shadow(-4.97, 0.27, 2.28, 0.39);
        label('الهدف ' + goal, 135, 128, 27, '#fff', 185);
        label('الحركات ' + s.moves, 135, 367, 23);
        arrows.forEach(([a, b, ch], i) => {
          box(a - 34, b - 29, 68, 66, ink, 18, null);
          box(a - 34, b - 34, 68, 65, i === direction && age < 0.25 ? gold : '#fff', 18);
          text(ch, a, b - 5, 42, ink, null);
        });
        label('تراجع  ' + s.undo, 828, 429, 29, s.undo && history.length ? gold : '#efdff8', 190);
      }
    };
  }
);

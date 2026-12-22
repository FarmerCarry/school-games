'use strict';
Arcade(
  {
    slug: 'block-burst',
    bg: 'space',
    hero: 'block',
    prop: 'gem',
    tag: 'املأ صفًا أو عمودًا لتفجيره',
    keys: '[اسحب] أو اختر [1–3] ثم [الأسهم] و[مسافة]'
  },
  ({ s, p, clamp, gold, D, label, text, pop, gain, finish, sound }) => {
    const N = 8;
    const sky = new THREE.Color('#241c55');
    const names = ['مربع واحد', 'مربعان أفقيان', 'مربعان رأسيان', 'ثلاثة أفقية', 'زاوية صغيرة',
      'مربع كبير', 'شكل تي', 'أربعة أفقية', 'زاوية طويلة', 'درج'];
    const pieces = [
      '00', '0010', '0001', '001020', '000111',
      '00100111', '00102011', '00102030', '00010212', '00101121'
    ].map((shape) => shape.match(/../g).map((pair) => [+pair[0], +pair[1]]));
    const colors = [null, '#08bef5', '#ff4182', '#80da20', '#ffa310', '#a35aff'];
    const grid = (s.grid = Array(N * N).fill(0));
    const lines = Array.from({ length: 2 * N }, (_, i) =>
      Array.from({ length: N }, (_, j) => i < N ? i * N + j : j * N + i - N)
    );
    s.goal = 2 + s.level;
    s.noHint = true;
    s.selected = 0;
    s.moves = 0;
    const cursor = (s.cursor = { x: 3, y: 3, visible: false });
    let hand, drag = false, keyboard = false, hinted = false, confirm = false, repaint = true;
    s.announcement = 'اختر قطعة بالأرقام من 1 إلى 3 أو اضغط H لاقتراح مكان.';
    function deal() {
      hand = s.hand = [0, 1, 2].map((_, i) => {
        const id = Kit.randInt(0, Math.min(pieces.length - 1, 4 + s.level));
        const shape = pieces[id];
        return {
          shape, name: names[id], color: ((id + i) % 5) + 1,
          w: Math.max(...shape.map(([x]) => x)) + 1,
          h: Math.max(...shape.map(([, y]) => y)) + 1
        };
      });
    }
    deal();
    function valid(piece, x, y) {
      return x + piece.w <= N && y + piece.h <= N && piece.shape.every(([a, b]) => !grid[x + a + (y + b) * N]);
    }
    function opening(piece) {
      return grid.findIndex((_, i) => valid(piece, i % N, Math.floor(i / N)));
    }
    function aim(x, y) {
      const piece = hand[s.selected];
      cursor.x = clamp(x, 0, N - piece.w);
      cursor.y = clamp(y, 0, N - piece.h);
      cursor.visible = true;
    }
    function select(i) {
      if (!hand[i]) return;
      s.selected = i;
      sound.select();
      aim(cursor.x, cursor.y);
      cursor.visible = keyboard;
    }
    function locate(x, y) {
      const before = cursor.visible && cursor.y * N + cursor.x;
      repaint ||= keyboard || hinted;
      keyboard = hinted = false;
      const q = D.pick(x, y, 0.39);
      if (q.x < -6 || q.x >= 2 || Math.abs(q.z) >= 4) cursor.visible = false;
      else aim(Math.floor(q.x + 6), Math.floor(q.z + 4));
      repaint ||= before !== (cursor.visible && cursor.y * N + cursor.x);
    }
    // A cross clears two lines but its shared cell only bursts once.
    function preview(piece = hand[s.selected], { x, y } = cursor) {
      if (!valid(piece, x, y)) return null;
      const cells = piece.shape.map(([a, b]) => x + a + (y + b) * N);
      const full = lines.filter((line) => line.every((i) => grid[i] || cells.includes(i)));
      return { cells, full };
    }
    function announce() {
      const q = hand[s.selected], move = cursor.visible && preview();
      const spot = cursor.visible ? '، الصف ' + (cursor.y + 1) + '، العمود ' + (cursor.x + 1) + ' من اليسار، ' +
        (!move ? 'مشغول' : move.full.length ? 'خطوط ستختفي ' + move.full.length : 'متاح') : '';
      s.announcement = (hinted ? 'تلميح، ' : '') + 'القطعة ' + (s.selected + 1) + '، ' + q.name + spot + '، الخطوط ' + s.done + ' من ' + s.goal;
    }
    // Prefer a line clear, then a legal move for the selected piece.
    // Leave confirmation to the player, even on a second tap on the hint.
    function suggest() {
      let best;
      for (let i = 0; i < hand.length; i++) {
        const slot = (s.selected + i) % hand.length;
        if (!hand[slot]) continue;
        for (let k = 0; k < grid.length; k++) {
          const cell = { x: k % N, y: Math.floor(k / N) };
          const move = preview(hand[slot], cell);
          if (move && (!best || move.full.length > best.lines))
            best = { slot, ...cell, lines: move.full.length };
        }
      }
      if (!best) return;
      select(best.slot);
      aim(best.x, best.y);
      hinted = true;
      announce();
    }
    function onSuggestion(x, y) {
      if (!hinted) return false;
      const q = D.pick(x, y, 0.46);
      const dx = Math.floor(q.x + 6) - cursor.x, dy = Math.floor(q.z + 4) - cursor.y;
      return hand[s.selected].shape.some(([a, b]) => a === dx && b === dy);
    }
    function place() {
      const move = preview();
      if (!move) return sound.error();
      const { cells, full } = move;
      for (const k of cells) grid[k] = hand[s.selected].color;
      hand[s.selected] = null;
      s.moves++;
      s.score += cells.length;
      sound.land(0.5);
      for (const k of new Set(full.flat())) {
        grid[k] = 0;
        pop(...D.project((k % N) - 5.5, 0.74, Math.floor(k / N) - 3.5));
      }
      if (!hand.some(Boolean)) deal();
      const next = hand.findIndex(q => q && opening(q) >= 0);
      s.selected = next < 0 ? hand.findIndex(Boolean) : next;
      aim(cursor.x, cursor.y);
      cursor.visible = false;
      // A winning gain resets input immediately, so the next hand must
      // already be valid when the reset announces its selection.
      if (full.length) gain(382, 265, full.length, full.length * 50);
      if (s.done < s.goal && next < 0) finish(false, 'امتلأت اللوحة!');
    }
    const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    function board() {
      for (let i = 0; i < 48; i++) {
        const x = ((i * 29) % 47) * 0.49 - 11;
        const z = (i * 7.51) % 14 - 7;
        if (Math.abs(x) > 7 || Math.abs(z) > 4.6)
          D.jewel(x, -0.76, z, 0.11, 0.21, 0.11, i % 2 ? '#8e85fe' : '#6cd5ff');
      }
      for (const side of [-1, 1]) {
        const x = side * 8.75, z = side * 0.74 - 2.45;
        D.ball(x, -0.61, z, 1.28, 1.28, 1.28, side < 0 ? '#a076ff' : '#28b6ff');
        D.ring(x, -0.61, z, 2.17, 2.17, 0.51, '#ffbd5c', 0.65 * side, 0, 1.41);
      }
      D.box(-2, 0.13, 0, 8.31, 0.22, 8.31, '#8c7aff');
      D.box(-2, -0.1, 0, 8.54, 0.38, 8.54, '#5842b2');
      // Keep a full pixel of separation even on narrow embedded boards.
      const cell = s.tipSize > 24 ? 0.905 : 0.956;
      for (let i = 0; i < N * N; i++) {
        const x = (i % N) - 5.5, z = Math.floor(i / N) - 3.5;
        D.panel(x, 0.25, z, cell, cell, 1, (x + z) % 2 ? '#302461' : '#382c74', 0, 0, -Math.PI / 2);
      }
      for (let i = -1; i <= 1; i++) D.box(4.75, -0.08, i * 2.86, 4.17, 0.36, 2.6, '#483497');
      for (const side of [-1, 1]) {
        for (let i = 0; i < 7; i++) {
          const x = side * (7.7 + ((i * 1.39) % 2.6)), z = (i - 3) * 1.72;
          const size = i % 3 ? 0.16 : 0.36;
          D.jewel(x, -0.3, z, size, size * 2, size, i % 2 ? '#78f6ff' : '#b391ff');
        }
      }
    }
    return {
      key(k) {
        const dir = arrows[k];
        if (!dir && !/^(Digit[123]|Enter|Space|KeyH)$/.test(k)) return;
        keyboard = repaint = true;
        drag = confirm = hinted = false;
        if (dir) aim(cursor.x + dir[0], cursor.y + dir[1]);
        else if (k === 'KeyH') return suggest();
        else if (k.startsWith('Digit')) select(Number(k[5]) - 1);
        else if (cursor.visible) place();
        else aim(cursor.x, cursor.y);
        announce();
      },
      down(x, y, button) {
        repaint = true;
        confirm = button !== 2 && onSuggestion(x, y);
        if (confirm) return;
        keyboard = drag = hinted = cursor.visible = false;
        if (button === 2) return announce();
        if (x > 627 && x < 828 && y > 24 && y < 102) return suggest();
        const hit = D.pick(x, y, 0.48);
        if (hit.x > 2.5 && hit.x < 7.1) {
          const i = Math.round(hit.z / 2.86) + 1;
          if (!hand[i]) return;
          select(i);
          drag = true;
        } else {
          locate(x, y);
          drag = cursor.visible;
        }
        announce();
      },
      move(x, y) {
        if (hinted || (!drag && p.touch)) return;
        locate(x, y);
      },
      up(x, y) {
        if (confirm) {
          confirm = false;
          if (!onSuggestion(x, y)) return;
          hinted = false;
          repaint = true;
          place();
          return announce();
        }
        if (!drag) return;
        repaint = true;
        drag = false;
        locate(x, y);
        if (cursor.visible) place();
        announce();
      },
      reset() {
        repaint = true;
        drag = confirm = hinted = cursor.visible = false;
        announce();
      },
      resting() {
        return !repaint && (s.combo < 3 || s.elapsed - s.last >= 1.5);
      },
      draw() {
        repaint = false;
        D.eye(0, 13.4, 8.5, 0, 0.15, 0, 36);
        D.scenery(s.tipSize > 24 ? 'compact' : 'burst', board, sky);
        const move = cursor.visible && preview();
        const clear = move && new Set(move.full.flat());
        grid.forEach((id, i) => {
          if (!id) return;
          const x = (i % N) - 5.5, z = Math.floor(i / N) - 3.5;
          D.cube(x, 0.47, z, 0.94, 0.43, 0.94, clear && clear.has(i) ? gold : colors[id]);
          D.box(x, 0.7, z, 0.37, 0.075, 0.37, clear && clear.has(i) ? '#fff' : colors[id]);
        });
        hand.forEach((q, i) => {
          const z = (i - 1) * 2.86, selected = i === s.selected;
          if (!q) return;
          D.box(4.75, 0.13, z, 4.17, 0.25, 2.6, selected ? gold : '#8874ea');
          D.box(4.75, 0.26, z, 3.84, 0.12, 2.28, selected ? '#4a307e' : '#312661');
          const step = q.h > 2 ? 0.62 : 0.74;
          for (const [a, b] of q.shape) {
            const x = 4.94 + (a - (q.w - 1) / 2) * step, row = z + (b - (q.h - 1) / 2) * step;
            D.cube(x, 0.54, row, step - 0.04, 0.42, step - 0.04, colors[q.color]);
            D.box(x, 0.77, row, 0.29, 0.08, 0.29, colors[q.color]);
          }
          label(i + 1, ...D.project(3.06, 0.47, z), 19, selected ? gold : '#fff', 33);
        });
        if (cursor.visible) {
          const q = hand[s.selected];
          for (const [a, b] of q.shape) {
            const x = cursor.x + a - 5.5, z = cursor.y + b - 3.5;
            const h = move ? 0.32 : 0.78;
            D.box(x, h, z, 0.98, 0.09, 0.98, move ? '#fff' : '#ff284c');
            if (move) D.cube(x, h + 0.1, z, 0.74, 0.14, 0.74, colors[q.color]);
            else text('×', ...D.project(x, h + 0.06, z), 25);
          }
        }
        const hint = move && move.full.length ? (move.full.length === 1 ? 'سيختفي خط واحد' : 'ستختفي عدة خطوط')
          : keyboard ? 'الأسهم للتحريك · مسافة للوضع'
          : hinted ? 'المس المربع المضيء للوضع'
          : cursor.visible ? (move ? 'أفلت القطعة هنا' : 'المكان مشغول')
          : 'اسحب قطعة أو المس مكانها';
        label(hint, 363, 73, s.tipSize, move && move.full.length ? gold : '#fff', s.tipSize > 28 ? 472 : 0);
        label('تلميح  H', 728, 74, s.tipSize > 24 ? 31 : 27, hinted ? '#83ffde' : gold, 172);
      }
    };
  }
);

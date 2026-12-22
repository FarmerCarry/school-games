'use strict';
Arcade(
  {
    slug: 'seek-zoom',
    bg: 'school',
    hero: 'cat',
    prop: 'target',
    tag: 'اعثر على اللعبة المطلوبة',
    keys: '[المس] أو [الأسهم] ثم [Enter] · [H] تلميح · [Z] تكبير'
  },
  ({ s, p, clamp, rand, dist, D, label, gain, hurt, reduced }) => {
    // Use distinct silhouettes for the clues. The marble and ball had
    // matching stripes, and the bulb looked like another apple.
    const names = {
      cat: 'القطة', bee: 'النحلة', rocket: 'الصاروخ', apple: 'التفاحة', truck: 'الشاحنة',
      burger: 'البرغر', fish: 'السمكة', frog: 'الضفدع', berry: 'العنب', bot: 'الروبوت',
      crab: 'السلطعون', milk: 'الحليب', carrot: 'الجزرة', chef: 'الطبّاخ', hammer: 'المطرقة',
      pizza: 'البيتزا', cake: 'الكعكة', monster: 'الوحش', duck: 'البطة', ball: 'الكرة',
      kart: 'السيارة', gem: 'الجوهرة', paint: 'الرسّام', candy: 'الحلوى', egg: 'البيضة', bunny: 'الأرنب'
    };
    const pool = Kit.shuffle(Object.keys(names));
    const wood = new THREE.Color('#ffbe7c');
    const count = 14 + s.level * 2,
      rows = Math.ceil(count / 6);
    const items = pool.slice(0, count).map((id, i) => ({
      id,
      x: ((i % 6) - 2.5) * 1.87,
      z: (Math.floor(i / 6) - (rows - 1) / 2) * 1.68,
      yaw: rand(-0.42, 0.42)
    }));
    s.goal = 6 + s.level;
    s.time = 49;
    s.cursor = 0;
    s.noHint = true;
    let answer, hint, pressed, pan, second, shown, combo, changed;
    function describe() {
      changed = true;
      s.announcement = 'المطلوب ' + names[s.target] + '، المحدّد ' + names[items[s.cursor].id] +
        '، وجدت ' + s.done + ' من ' + s.goal;
    }
    function focus(index) {
      if (index < 0 || index === s.cursor) return;
      s.cursor = index;
      if (s.zoom === 1) pan = null;
      describe();
    }
    const comboVisible = () => s.combo >= 3 && s.elapsed - s.last < 1.5;
    function next() {
      answer = Kit.pick(items.filter((q) => !q.found));
      s.zoom = 1;
      pan = null;
      s.target = answer.id;
      hint = s.elapsed + 6;
      describe();
    }
    next();
    function select() {
      const a = items[s.cursor];
      if (a.found) return;
      if (answer !== a) {
        if (hurt(...D.project(a.x, 1, a.z), 'ابحث مجددًا'))
          s.announcement = 'حاول مجددًا، اخترت ' + names[a.id] + '، المطلوب ' + names[s.target];
        return;
      }
      a.found = true;
      gain(...D.project(a.x, 1, a.z));
      if (s.done === s.goal) return;
      // Keep the cursor on the nearest toy even if its row is empty.
      let best = Infinity;
      items.forEach((q, i) => {
        const d = dist(a.x, a.z, q.x, q.z);
        if (!q.found && d < best) {
          s.cursor = i;
          best = d;
        }
      });
      next();
    }
    function navigate(dx, dz) {
      // Traverse the whole tray with left/right. After several finds a toy
      // can be surrounded by empty places in both its row and its column.
      if (dx) {
        do s.cursor = (s.cursor + dx + count) % count;
        while (items[s.cursor].found);
        pan = items[s.cursor];
        describe();
        return;
      }
      const a = items[s.cursor];
      let best = Infinity;
      items.forEach((q, i) => {
        const along = (q.z - a.z) * dz;
        const score = along + 2 * Math.abs(q.x - a.x);
        if (!q.found && along > 0 && score < best) {
          s.cursor = i;
          best = score;
        }
      });
      pan = items[s.cursor];
      describe();
    }
    // Test the full grid, including vacated places. A touch on a collected
    // star must never count against a neighbouring toy.
    function hit(x, y) {
      const at = D.pick(x, y, 0.78);
      const col = Math.round(at.x / 1.87 + 2.5), row = Math.round(at.z / 1.68 + (rows - 1) / 2);
      if (col < 0 || col >= 6 || row < 0) return -1;
      const index = row * 6 + col, q = items[index];
      return q && !q.found ? index : -1;
    }
    function zoom(value) {
      // A wheel or keyboard zoom can happen with the mouse button down.
      // The old press no longer refers to the same point on the tray.
      pressed = null;
      // A hint followed by zoom should frame the same toy as zoom then hint.
      if (pan !== answer) pan = items[s.cursor];
      s.zoom = clamp(value, 1, 1.52);
      changed = true;
    }
    function reveal() {
      hint = -1;
      pan = answer;
      changed = true;
      const i = items.indexOf(answer);
      s.announcement = names[s.target] + '، الصف ' + (1 + Math.floor(i / 6)) +
        '، العمود ' + (1 + i % 6) + ' من اليسار';
    }
    function table() {
      D.floor('school', 0, true);
      const depth = rows * 1.68;
      D.box(0, 0.03, 0, 11.81, 0.13, depth + 0.61, '#15858f');
      D.box(0, 0.1, 0, 11.56, 0.07, depth + 0.37, '#58d4c5');
      for (const a of items) D.cyl(a.x, 0.14, a.z, 1.62, 0.12, 1.56, '#fff4d4');
      for (const side of [-1, 1]) {
        D.box(5.85 * side, 0.13, 0, 0.15, 0.21, depth + 0.6, '#167084');
        // Pencil marks on the lacquered rim.
        for (let i = -5; i <= 5; i++)
          D.box(i, 0.144, (depth / 2 + 0.08) * side, 0.36, 0.01, 0.05, '#e1ffdd');
      }
    }
    return {
      resting() {
        return reduced() && !changed && second === Math.ceil(s.time) &&
          shown === (s.elapsed >= hint) && combo === comboVisible();
      },
      wheel(n) {
        zoom(s.zoom - n * 0.001);
      },
      down(x, y) {
        pressed = null;
        if (x < 202 && y > 112 && y < 395) return reveal();
        if (x < 201 && y >= 395 && y < 489) return zoom(s.zoom > 1 ? 1 : 1.52);
        const index = hit(x, y);
        pressed = { x, y, index, pan };
        focus(index);
      },
      move(x, y) {
        if (!pressed) {
          if (p.held || x < 202) return;
          focus(hit(x, y));
          return;
        }
        if (dist(pressed.x, pressed.y, x, y) > 12) pressed.drag = true;
        if (s.zoom > 1 && pressed.drag) {
          // Pan in the plane of the toys. Use the original drag anchor so
          // the result is independent of the pointer event frequency.
          const scale = 1 - 1 / s.zoom;
          const a = D.pick(pressed.x, pressed.y, 0.78), b = D.pick(x, y, 0.78);
          changed = true;
          pan = {
            x: clamp(pressed.pan.x + (a.x - b.x) / scale, -4.675, 4.675),
            z: clamp(pressed.pan.z + (a.z - b.z) / scale, items[0].z, items[count - 1].z)
          };
        }
      },
      up(x, y) {
        const a = pressed;
        pressed = null;
        if (a && !a.drag && a.index >= 0 && a.index === hit(x, y)) {
          s.cursor = a.index;
          select();
        }
      },
      reset() { pressed = null; },
      key(k) {
        if (k === 'KeyH') reveal();
        else if (k === 'KeyZ') zoom(s.zoom > 1 ? 1 : 1.52);
        else if (k === 'Space' || k === 'Enter') select();
        else if (k === 'ArrowUp') navigate(0, -1);
        else if (k === 'ArrowDown') navigate(0, 1);
        else if (k === 'ArrowLeft') navigate(-1, 0);
        else if (k === 'ArrowRight') navigate(1, 0);
      },
      draw() {
        changed = false;
        second = Math.ceil(s.time);
        shown = s.elapsed >= hint;
        combo = comboVisible();
        // Dolly along the ray through the selected toy, keeping it in view.
        const q = pan || items[s.cursor], inv = 1 / s.zoom;
        const x = -1.55 * inv + q.x * (1 - inv), z = q.z * (1 - inv), y = 0.78 * (1 - inv);
        D.eye(x, y + 12.3 * inv, z + 9 * inv, x, y, z, 39);
        D.scenery('tray-' + rows, table, wood);
        const still = reduced();
        for (const [i, a] of items.entries()) {
          if (a.found) {
            D.star(a.x, 0.25, a.z, 1.65, 1.65, 0.32, '#ffb314', 0, 0, -Math.PI / 2);
            continue;
          }
          D.shadow(a.x, a.z, 1.47, 0.2);
          const yaw = still ? 0 : a.yaw + 0.2 * Math.sin(s.elapsed * 0.72 + i);
          D.toy(a.id, a.x, 0.78, a.z, 1.19, yaw, 0, undefined, 0, -0.52);
          if (s.cursor === i)
            D.ring(a.x, 0.24, a.z, 1.85, 1.85, 0.43, '#184fff', 0, 0, 1.57);
          if (a === answer && shown) {
            D.ring(a.x, 0.32, a.z, 2.06, 2.06, 0.47, '#ffb600', 0, 0, 1.57);
            D.cone(a.x, 1.92, a.z, 0.44, 0.54, 0.44, '#ffbf19', 0, Math.PI);
          }
        }
        // A camera-facing card keeps the clue separate even when the
        // magnified board slides behind it. All three layers move with the eye.
        const card = D.pick(113, 290, y + 4.3 * inv);
        D.cube(card.x, card.y, card.z, 2.29 * inv, 4.86 * inv, 0.08 * inv,
          '#2e2752', 0, 0, -Math.atan2(12.3, 9));
        const back = D.pick(113, 253, y + 5.18 * inv);
        const size = 1.74 * inv;
        D.ball(back.x, back.y, back.z, size, size, size, '#532ba5');
        const front = D.pick(113, 253, y + 6 * inv);
        D.toy(s.target, front.x, front.y, front.z, 1.08 * inv, 0.12, 0, undefined, 0, -0.52);
        const sizeText = Math.max(24, s.tipSize || 0);
        label('أين ' + names[s.target] + '؟', 113, 144, sizeText, '#fff', 166);
        label('تلميح', 113, 363, sizeText, '#ffdc1c', 152);
        label(s.zoom > 1 ? 'تصغير −' : 'تكبير +', 113, 438, sizeText, '#91edff', 152);
      }
    };
  }
);

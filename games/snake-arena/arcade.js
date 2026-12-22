'use strict';
Arcade(
  {
    slug: 'snake-arena',
    bg: 'neon',
    hero: 'snake',
    prop: 'gem',
    tag: 'اجمع الجواهر وابتعد عن ذيول المنافسين',
    keys: '[←] [→] لفّ · [مسافة] تسريع · اسحب للتوجيه وانقر للاندفاع'
  },
  ({ s, p, axis, down, clamp, rand, dist, D, gain, hurt, reduced, bar, label }) => {
    s.turns = 0;
    s.angle = 0;
    s.goal = 15 + s.level * 5;
    s.life = 4;
    s.x = s.z = 0;
    s.energy = 1;
    const lime = '#a3fa23', cyan = '#23f6f5', pink = '#ff45bc';
    const food = s.gems = [];
    // Jitter a grid so the first view has readable gaps between the gems.
    for (let i = -5; i <= 5; i++)
      for (let j = -4; j <= 4; j++) {
        if (i === 0 && j >= -1 && j <= 2) continue;
        food.push({ x: i * 2.45 + rand(-0.78, 0.78), z: j * 2.73 + rand(-0.79, 0.79) });
      }
    // Leave the starting lane open while the player learns to turn.
    const phases = [3.7, 2.49, -0.82, 1.56];
    const rivals = ['#ff4778', '#ff8b28', '#43beff', '#c77fff'].map((col, i) => ({
      col, side: i % 2 ? 1 : -1, offset: i < 2 ? 5 : -5,
      phase: phases[i], speed: s.pace * (0.68 + i * 0.026), trail: []
    }));
    function position(a, time, point) {
      const angle = time * a.speed + a.phase;
      point.x = a.side * 5.86 + 6.34 * Math.sin(angle);
      point.z = a.offset + 5.15 * Math.cos(angle);
      return angle;
    }
    // Seed each tail from the actual path so the first frame is playable.
    const tail = Array.from({ length: 9 }, (_, i) => ({ x: 0, z: i * 0.51 }));
    const backStep = 0.09;
    for (const a of rivals) {
      for (let j = 0; j < 15; j++) {
        const point = {};
        position(a, -j * backStep / a.speed, point);
        a.trail.push(point);
      }
      a.angle = facing(position(a, 0, a));
    }
    function facing(angle) {
      return Math.atan2(6.34 * Math.cos(angle), -5.15 * Math.sin(angle));
    }
    function trace(a, path, capacity) {
      if (dist(a.x, a.z, path[0].x, path[0].z) < 0.45) return;
      const b = path.length >= capacity ? path.pop() : {};
      b.x = a.x;
      b.z = a.z;
      path.unshift(b);
    }
    let target, pressedAt, dragged, burst = 0, steering, boostId;
    function point(x, y) {
      const hit = D.pick(x, y, 0.5);
      if (dist(hit.x, hit.z, s.x, s.z) > 0.54) target = Math.atan2(hit.x - s.x, s.z - hit.z);
    }
    function start(x, y) {
      pressedAt = s.elapsed;
      dragged = false;
      point(x, y);
    }
    function release() {
      if (!dragged && s.elapsed - pressedAt < 0.22) burst = 0.52;
      pressedAt = undefined;
    }
    // The camera looks steeply down and the snakes stay above the deck.
    // Use the clear colour for the solid surface between the recessed seams.
    const floor = new THREE.Color('#292461');
    function deck() {
      // Neon seams follow the floor in both axes. Solid rails cast a
      // coloured edge against the darker stands beyond each wall.
      for (const side of [-1, 1]) {
        D.box(0, 0.1, side * 13.28, 28.7, 0.56, 0.46, '#753276');
        D.glow(0, 0.4, side * 13.28, 28.7, 0.06, 0.31, pink);
        D.box(side * 14.28, 0.1, 0, 0.46, 0.56, 26.2, '#19579a');
        D.glow(side * 14.28, 0.4, 0, 0.31, 0.06, 26.2, cyan);
        for (let i = -4; i <= 4; i++) {
          const n = i * 3.28;
          D.glow(n, 0.02, side * 12.75, 1.14, 0.02, 0.13, pink);
          D.glow(side * 13.75, 0.02, n, 0.13, 0.02, 1.14, cyan);
          const h = 0.74 + Math.sin(n * 7) * 0.58;
          D.box(n, 0, side * 16.3, 2.97, h, 3.34, '#422d80');
          D.box(side * 17.3, 0, n, 3.34, h, 2.97, '#303078');
          D.glow(n, h / 2 + 0.02, side * 16.3, 1.63, 0.05, 0.43, '#af52dd');
          D.glow(side * 17.3, h / 2 + 0.02, n, 0.43, 0.05, 1.63, '#4498ec');
        }
      }
      for (let n = -5; n <= 5; n++) {
        D.panel(n * 2.6, 0.01, 0, 0.044, 26, 1, '#404a8e', 0, 0, -Math.PI / 2);
        D.panel(0, 0.01, n * 2.44, 28, 0.044, 1, '#404a8e', 0, 0, -Math.PI / 2);
      }
      for (const side of [-1, 1]) {
        D.glow(0, -0.12, side * 25.1, 80, 0.22, 24, '#141238');
        D.glow(side * 26.1, -0.12, 0, 24, 0.22, 26.2, '#141238');
      }
    }
    function snake(a, path, facing, col, stripe) {
      for (let i = 1; i < path.length; i++) {
        const b = path[i], prev = path[i - 1];
        const w = Math.min(0.87, 0.45 + (path.length - i) * 0.1);
        D.cube(b.x, 0.46, b.z, w, w, w * 0.97, i % 4 === 1 ? stripe : col,
          Math.atan2(prev.x - b.x, prev.z - b.z));
      }
      D.shadow(a.x, a.z, 1.92);
      D.ball(a.x, 0.64, a.z, 1.34, 1.11, 1.41, col, facing);
      const u = Math.sin(facing), v = Math.cos(facing);
      D.box(a.x + u * 0.81, 0.52, a.z + v * 0.81, 0.12, 0.075, 0.42, '#ff406e', facing);
      // Wide-set eyes face upward enough to read from the chase camera.
      for (const side of [-1, 1]) {
        const x = a.x + u * 0.19 + side * v * 0.28, z = a.z + v * 0.19 - side * u * 0.28;
        D.ball(x, 1.12, z, 0.46, 0.46, 0.46, '#fff');
        D.ball(x + u * 0.064, 1.31, z + v * 0.064 + 0.08, 0.23, 0.19, 0.23, '#28103d');
      }
    }
    return {
      down: start,
      up: release,
      touch(type, id, x, y) {
        // A second finger supplies thrust without redirecting the head.
        if (type === 'pointerdown') {
          if (!steering) {
            steering = { id, x, y };
            start(x, y);
          } else if (boostId == null) {
            boostId = id;
            dragged = true;
          }
        } else if (id === boostId) {
          if (type !== 'pointermove') boostId = undefined;
        } else if (id === steering?.id) {
          if (type === 'pointermove') {
            if (dist(x, y, steering.x, steering.y) > 14) dragged = true;
            point(x, y);
          } else {
            if (type === 'pointerup') release();
            else pressedAt = target = undefined;
            steering = boostId = undefined;
          }
        }
      },
      move(x, y) {
        if (p.touch && !p.held) return;
        if (p.held && dist(x, y, p.sx, p.sy) > 14) dragged = true;
        point(x, y);
      },
      reset() {
        steering = boostId = pressedAt = target = undefined;
        burst = 0;
      },
      step(dt) {
        const dx = axis().x;
        if (dx) {
          s.turns++;
          target = undefined;
          s.angle += dx * dt * 3.64;
        } else if (target !== undefined) {
          const a = target - s.angle;
          s.angle += clamp(Math.atan2(Math.sin(a), Math.cos(a)), -dt * 5, dt * 5);
        }
        const wants = burst > 0 || boostId != null || ((p.held || steering) && !dragged && s.elapsed - pressedAt >= 0.22)
          || down('Space', 'ArrowUp');
        burst = Math.max(0, burst - dt);
        s.boosting = wants && s.energy > (s.boosting ? 0 : 0.16);
        s.energy = clamp(s.energy + dt * (s.boosting ? -0.5 : 0.24), 0, 1);
        const speed = dt * (s.boosting ? 8.43 : 4.17);
        s.x += speed * Math.sin(s.angle);
        s.z -= speed * Math.cos(s.angle);
        if (Math.abs(s.x) > 14 || Math.abs(s.z) > 13) {
          if (Math.abs(s.x) > 14) s.angle = -s.angle;
          if (Math.abs(s.z) > 13) s.angle = Math.PI - s.angle;
          target = undefined;
          s.x = clamp(s.x, -14, 14);
          s.z = clamp(s.z, -13, 13);
        }
        trace(s, tail, 9 + s.done * 2);
        for (const a of rivals) {
          const angle = position(a, s.elapsed, a);
          a.angle = facing(angle);
          trace(a, a.trail, 15);
          if (!s.grace && (dist(a.x, a.z, s.x, s.z) < 0.89 ||
              a.trail.some(b => dist(b.x, b.z, s.x, s.z) < 0.65))) hurt(480, 257);
        }
        for (const f of food)
          if (dist(f.x, f.z, s.x, s.z) < (s.boosting ? 1.53 : 1.04)) {
            gain(...D.project(f.x, 0.65, f.z));
            s.energy = Math.min(1, s.energy + 0.09);
            if (s.done === s.goal) return;
            f.x = rand(-13, 13);
            f.z = rand(-12, 12);
          }
      },
      draw() {
        D.eye(s.x, 12, s.z + 8, s.x, 0.23, s.z, 51);
        D.scenery(deck, deck, floor);
        const t = reduced() ? 0 : s.elapsed;
        for (const f of food) D.jewel(f.x, 0.46, f.z, 0.63, 0.88, 0.63, '#ffda1d', t);
        for (const a of rivals) snake(a, a.trail, a.angle, a.col, '#5d2d91');
        snake(s, tail, Math.PI - s.angle, lime, '#fff');
        const u = Math.sin(s.angle), v = -Math.cos(s.angle);
        for (const side of [-1, 1])
          D.glow(s.x + 1.83 * u + side * 0.19 * v, 0.3, s.z + 1.83 * v - side * 0.19 * u,
            0.16, 0.12, 0.61, s.boosting ? '#fff' : lime, -s.angle - side * 0.78);
        if (s.grace || s.boosting)
          D.ring(s.x, 0.13, s.z, 3.14, 3.14, 0.47, s.grace ? pink : cyan, 0, 0, Math.PI / 2);
        const hint = s.energy < 0.16 ? 'شحن الطاقة' : steering && dragged ? 'إصبع ثانٍ للتسريع' : 'الطاقة';
        label(s.boosting ? 'تسريع' : hint, 480, 473, 22, s.boosting ? cyan : '#fff');
        bar(382, 498, 196, s.energy, s.energy < 0.16 ? '#ff8271' : cyan);
      }
    };
  }
);

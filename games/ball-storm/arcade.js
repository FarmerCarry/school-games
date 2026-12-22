'use strict';
Arcade(
  {
    slug: 'ball-storm',
    bg: 'space',
    hero: 'marble',
    prop: 'block',
    tag: 'حطّم المكعبات وأطلق العاصفة بعد خمس إصابات',
    keys: '[←] [→] أو [اسحب] للتحريك · [مسافة] أو [المس] للإطلاق'
  },
  ({ s, p, axis, clamp, D, text, box, gold, gain, hurt, sound, reduced }) => {
    s.x = 0;
    s.life = 4;
    s.charge = 0;
    s.launches = 0;
    s.noHint = true;
    const prompt = 'اسحب ثم أفلت أو اضغط مسافة';
    s.announcement = prompt;
    const sky = new THREE.Color('#241c55');
    const bricks = (s.bricks = []), balls = (s.balls = []);
    const wall = 6.78, back = -4.99, front = 3.92, cyan = '#31e7fc';
    let gesture = '', contact = 0, paintedX;
    for (let i = 0; i < 9; i++)
      for (let j = 0; j < 3 + Math.floor(s.level / 2); j++) {
        if ((i + j + s.level) % 7)
          bricks.push({
            x: (i - 4) * 1.51,
            z: -4.43 + j * 0.806,
            col: ['#ff3972', '#ffb22b', '#66e334', '#23cde7', '#4d65f9', '#b64fe3'][j]
          });
      }
    s.goal = bricks.length;
    // Aim towards the open half of the table. The preview and launch use
    // exactly the same vector, including after the last movement of a drag.
    function serve() {
      const vx = s.x > 0 ? -2.73 : 2.73;
      return { x: s.x, z: 3.76, vx, vz: -7.62 };
    }
    function launch() {
      if (!balls.length) balls.push(serve());
      else if (s.charge === 5 && balls.length < 12) {
        for (const b of balls.slice(0, 4))
          for (const side of [-1, 1]) if (balls.length < 12) balls.push({ x: b.x, z: b.z, vx: side * 5.25, vz: -6.76 });
        s.charge = 0;
        sound.levelUp();
      } else return;
      s.launches++;
      s.announcement = balls.length === 1 ? 'انطلقت الكرة' : 'انطلقت العاصفة';
      sound.whoosh(0.74);
    }
    function steer(x, y) {
      s.x = clamp(D.pick(x, y, 0.31).x, -5.64, 5.64);
    }
    const reflect = x => Math.abs(x) > wall ? Math.sign(x) * 2 * wall - x : x;
    const returnSpeed = offset => 3.92 * offset;
    const forward = vx => -Math.sqrt(72 - vx * vx);
    function advance(b, dt) {
      // Bound travel within each collision check, even on slow level-six
      // frames. Resolve the entry face, not the axis of the final overlap.
      const steps = Math.ceil(dt * 9 / 0.16);
      for (let i = 0; i < steps; i++) {
        const z = b.z, x = b.x;
        const nextX = x + b.vx * dt / steps;
        b.x = reflect(nextX);
        b.z += b.vz * dt / steps;
        if (b.x !== nextX) {
          b.vx *= -1;
          sound.tap();
        }
        if (b.z < back) {
          b.z = 2 * back - b.z;
          b.vz = Math.abs(b.vz);
        }
        if (b.vz > 0 && z < front && b.z >= front) {
          const impact = reflect(x + (nextX - x) * (front - z) / (b.z - z));
          const offset = impact - s.x;
          if (Math.abs(offset) < 1.75) {
            // Travel the remainder along the previewed return. A paddle
            // near the rail can send the ball into it in the very same step.
            const remaining = (b.z - front) / b.vz;
            b.vx = returnSpeed(offset);
            b.vz = forward(b.vx);
            const endX = impact + remaining * b.vx;
            b.x = reflect(endX);
            if (b.x !== endX) b.vx *= -1;
            b.z = front + remaining * b.vz;
            contact = 0.13;
            sound.impact(0.46);
          }
        }
        if (b.z > 0.24) continue;
        for (let j = 0; j < bricks.length; j++) {
          const a = bricks[j];
          if (Math.abs(a.x - b.x) >= 0.919 || Math.abs(a.z - b.z) >= 0.54) continue;
          const entryX = (Math.abs(a.x - x) - 0.919) / (Math.abs(b.x - x) || 0.00001);
          const entryZ = (Math.abs(a.z - z) - 0.54) / (Math.abs(b.z - z) || 0.00001);
          if (entryX > entryZ) {
            b.vx *= -1;
            b.x = x;
          } else {
            b.vz *= -1;
            b.z = z;
          }
          bricks.splice(j, 1);
          if (s.charge < 5 && ++s.charge === 5) s.announcement = 'العاصفة جاهزة، اضغط مسافة أو المس زر العاصفة';
          gain(...D.project(a.x, 0.7, a.z));
          break;
        }
      }
    }
    // Once the ball clears the last possible brick, only a wall can
    // change its course. Guide the nearest return, even in a storm.
    function guide() {
      let time = Infinity, x;
      for (const b of balls) {
        if (b.vz <= 0 || b.z <= 0.24 || b.z >= front) continue;
        const t = (front - b.z) / b.vz;
        if (t < time) {
          time = t;
          x = reflect(b.x + b.vx * t);
        }
      }
      if (x === undefined) return;
      const offset = x - s.x, hit = Math.abs(offset) < 1.75;
      for (const side of [-1, 1])
        D.glow(x + side * 0.22, 0.1, front - 0.16, 0.57, 0.08, 0.14, hit ? cyan : gold, side * 0.66);
      if (!hit) return;
      const vx = returnSpeed(offset), vz = forward(vx);
      for (let i = 1; i <= 5; i++) {
        const t = i * 0.052;
        D.jewel(reflect(x + vx * t), 0.14, front + vz * t, 0.19, 0.24, 0.19, cyan);
      }
    }
    function table() {
      for (let i = -6; i <= 6; i++) D.box(i, 0, 0, 0.058, 0.01, 10.68, '#302866');
      for (let j = -5; j <= 5; j++) D.box(0, 0, j, 14.03, 0.01, 0.061, '#302866');
      for (const side of [-1, 1]) {
        D.box(7.22 * side, 0.13, 0, 0.54, 0.52, 11.06, '#534692');
        D.box(7.06 * side, 0.397, 0, 0.107, 0.031, 10.99, cyan);
        for (let i = -2; i <= 2; i++) {
          D.cube(side * 7.38, 0.23, 2.33 * i, 0.56, 0.31, 1.86, '#7662e4');
          D.box(side * 7.39, 0.41, 2.33 * i, 0.17, 0.061, 1.15, '#251e5b');
        }
        for (let i = 0; i < 13; i++)
          D.jewel(side * (8.5 + (i * 1.379) % 4.73), -0.85, (i * 3.57) % 14 - 7,
            0.1, 0.17, 0.1, i % 3 ? cyan : '#ca8fff');
      }
      D.box(0, 0.02, -5.45, 14.43, 0.6, 0.43, '#6050d8');
      D.box(0, 0.34, -5.45, 14.14, 0.05, 0.12, '#bd7aff');
      for (let i = -8; i <= 8; i++) D.box(i * 0.8, 0.015, 3.96, 0.36, 0.02, 0.04, '#786cb5');
      D.box(0, -0.41, 0, 14.76, 0.78, 11.12, '#241e52');
    }
    const onButton = (x, y) => y > 460 && Math.abs(x - 480) < 158;
    return {
      key(k) {
        if (k === 'Space' || k === 'Enter') {
          gesture = '';
          launch();
        }
      },
      down(x, y) {
        if (onButton(x, y)) gesture = 'button';
        else {
          gesture = balls.length ? 'move' : 'serve';
          steer(x, y);
        }
      },
      move(x, y) {
        if (gesture !== 'button' && (!p.touch || gesture)) steer(x, y);
      },
      up(x, y) {
        if (gesture === 'serve' && !balls.length) {
          steer(x, y);
          launch();
        } else if (gesture === 'button' && onButton(x, y)) launch();
        else if (gesture === 'move' && balls.length && s.charge === 5 && Math.hypot(p.sx - x, p.sy - y) < 10) launch();
        gesture = '';
      },
      reset() {
        gesture = '';
      },
      resting() {
        return !balls.length && s.x === paintedX && (s.combo < 3 || s.elapsed - s.last >= 1.5);
      },
      step(dt) {
        const dir = axis().x;
        if (dir) s.x = clamp(s.x + dir * dt * 11, -5.64, 5.64);
        contact = Math.max(0, contact - dt);
        for (let i = balls.length - 1; i >= 0; i--) {
          const b = balls[i];
          advance(b, dt * s.pace);
          if (b.z > 5.8) {
            balls.splice(i, 1);
            if (!balls.length && bricks.length) {
              hurt(480, 409);
              s.charge = 0;
              s.announcement = 'المحاولات المتبقية ' + s.life + '، ' + prompt;
            }
          }
        }
      },
      draw() {
        paintedX = s.x;
        D.eye(0, 15.6, 8.92, 0, 0, 0.11, 41);
        D.scenery('storm', table, sky);
        for (let i = 0; i < s.charge; i++) for (const side of [-1, 1])
          D.box(side * 7.39, 0.47, (2 - i) * 2.33, 0.16, 0.07, 1.12, gold);
        for (const b of bricks) {
          D.cube(b.x, 0.38, b.z, 1.45, 0.742, 0.751, b.col);
          D.box(b.x, 0.76, b.z, 0.43, 0.045, 0.085, '#fffcf0');
        }
        D.cube(s.x, 0.24, 4.39, 3.04, 0.55, 0.54, contact ? gold : '#fa446b');
        D.cube(s.x, 0.35, 4.39, 2.44, 0.46, 0.597, '#fff');
        D.box(s.x, 0.59, 4.39, 0.75, 0.05, 0.13, '#0c88de');
        if (balls.length) guide();
        else {
          const b = serve();
          for (let t = 0.11; t < 0.93; t += 0.067) {
            const x = b.x + b.vx * t, z = b.z + b.vz * t;
            if (bricks.some(a => Math.abs(a.x - x) < 1.04 && Math.abs(a.z - z) < 0.69)) break;
            D.jewel(x, 0.29, z, 0.18, 0.24, 0.18, cyan);
          }
        }
        for (const b of balls.length ? balls : [serve()]) {
          D.shadow(b.x, b.z, 0.83);
          if (balls.length && !reduced())
            D.jewel(b.x - b.vx * 0.056, 0.34, b.z - b.vz * 0.056, 0.27, 0.23, 0.67, cyan, Math.atan2(b.vx, b.vz));
          D.ball(b.x, 0.37, b.z, 0.646, 0.646, 0.646, '#fffcde');
        }
        const ready = s.charge === 5 && balls.length < 12;
        const message = !balls.length ? 'أطلق الكرة' : ready ? 'أطلق العاصفة!' : 'العاصفة  ' + s.charge + '/5';
        box(341, 480, 278, 46, !balls.length || ready ? gold : '#4c3fab', 24);
        text(message, 480, 504, Math.max(22, s.tipSize || 0), !balls.length || ready ? '#231549' : '#fff', null, 260);
        if (!balls.length) text(prompt, 480, 65, s.tipSize || 19);
      }
    };
  }
);

'use strict';
Arcade(
  {
    slug: 'tank-splat',
    bg: 'garden',
    hero: 'tank',
    prop: 'bot',
    tag: 'صوّب وارتدّ بكرات الطلاء',
    keys: '[الأسهم] أو اسحب للحركة · [مسافة] أو المس للتصويب والإطلاق',
    players: 3,
    duo: 'الأول بالحروف والمسافة، والثاني بالأسهم و Enter، والثالث IJKL و U'
  },
  (api) => {
    const { p, s, axis, dist, D } = api;
    let dragged = false, pressedAt = 0;
    function steer(i, solo) {
      const keys = axis(i, solo);
      if (!solo || !p.held || !dragged || keys.x || keys.y) return keys;
      return { x: (p.x - p.sx) / 82, y: (p.y - p.sy) / 82 };
    }
    const game = Kit.arena(
      { ...api, axis: steer },
      'garden',
      'tank',
      ({ down, rand, hurt, sound, people, solo, main, separation, score }) => {
        s.goal = solo ? 5 + s.level : 4;
        s.life = solo ? 5 : 0;
        s.fired = 0;
        if (solo) s.help = 'اسحب للقيادة والمس الهدف لإطلاق الطلاء';
        // Start clear of every wall, including the third seat by the upper barrier.
        if (!solo)
          people.forEach((a, i) => {
            a.x = [-5, 5, 0][i];
            a.z = i === 2 ? -1 : 1;
          });
        const bots = s.bots = solo
            ? [
                { x: -6, z: -3, cool: 2 },
                { x: 6, z: 3, cool: 2.4 }
              ]
            : [],
          all = [...people, ...bots],
          shots = [],
          spots = [];
        const walls = [
          [-3, -2],
          [-3, 2],
          [3, -2],
          [3, 2],
          [0, -3.44],
          [0, 3.44]
        ];
        const wall = (q, r) =>
          walls.some(([x, z]) => Math.abs(x - q.x) < 0.43 + r && Math.abs(z - q.z) < 1.02 + r);
        function aim(a) {
          if (solo && a === main && !dragged && (p.active || p.held)) {
            const q = D.pick(p.x, p.y, 0.73);
            return Math.atan2(q.x - a.x, q.z - a.z);
          }
          // The cannon follows the driver's last heading on keyboard.
          // Keeping Space down alone must not track or farm moving rivals.
          if (a.i !== undefined) return a.yaw;
          return Math.atan2(main.x - a.x, main.z - a.z);
        }
        function fire(a) {
          if (a.cool > 0) return;
          a.cool = a.i === undefined ? 2.2 / s.pace : 0.37;
          const angle = aim(a),
            speed = a.i === undefined ? 5 : 10;
          shots.push({
            x: a.x,
            z: a.z,
            vx: speed * Math.sin(angle),
            vz: speed * Math.cos(angle),
            a,
            life: 2.54,
            col: ['#008cfb', '#ee10ae', '#ffd041'][a.i] || '#ed4058'
          });
          if (a.i !== undefined) {
            s.fired++;
            sound.pop(0.7);
          }
        }
        // Aim dots and actual paintballs use the same step and wall radius.
        function advance(q, dt) {
          q.x += q.vx * dt;
          if (Math.abs(q.x) > 7.87 || wall(q, 0.13)) {
            q.x -= q.vx * dt;
            q.vx *= -1;
            q.life -= 0.36;
          }
          q.z += q.vz * dt;
          if (Math.abs(q.z) > 4.87 || wall(q, 0.13)) {
            q.z -= q.vz * dt;
            q.vz *= -1;
            q.life -= 0.36;
          }
        }
        const outer = new THREE.Color('#30b693');
        function field() {
          D.box(0, -0.49, 0, 16.41, 0.94, 10.46, '#6fca7a');
          for (let i = -7; i <= 7; i++)
            for (let j = -4; j <= 4; j++)
              if ((i + j) % 2 === 0)
                D.panel(i, -0.01, j, 1, 1, 1, '#83d984', 0, 0, -Math.PI / 2);
          for (const side of [-1, 1]) {
            D.box(side * 8.07, 0.04, 0, 0.32, 0.46, 10.4, '#edfaff');
            D.box(0, 0.04, side * 5.08, 16.2, 0.46, 0.32, '#edfaff');
            const paint = side < 0 ? '#0974ed' : '#ff325d';
            for (let i = -4; i <= 4; i += 2)
              D.box(side * 8.07, 0.05, i, 0.34, 0.48, 0.89, paint);
            for (let i = 1; i < 8; i += 2)
              for (const j of [-1, 1]) D.box(i * side, 0.05, 5.08 * j, 0.93, 0.48, 0.34, paint);
            for (let j = -2; j <= 2; j++) {
              const x = side * (10 + (j % 2) * 0.45);
              D.hill(x, -0.95, 3 * j, 3.66, 2.11, 4.08, '#6dd646');
              D.tree(x, 0, 3 * j, j % 2 ? 1.11 : 1.74);
            }
            D.box(side * 5.6, -0.59, -6.78, 11.2, 0.56, 1.28, '#e3ac6b');
            for (let i = 1; i < 11; i++) {
              D.box((i - 0.5) * side, -0.31, -6.78, 0.9, 0.05, 1.28, '#fdd67c');
              if (i % 2) D.cyl(i * side, -0.33, -7.44, 0.31, 1.07, 0.31, '#995639');
            }
          }
          for (const [x, z] of walls) {
            D.box(x, 0.6, z, 0.86, 1.24, 2.04, '#373785');
            D.cube(x, 1.17, z, 0.92, 0.31, 2.11, '#7585ed');
            for (const j of [-1, 1]) D.box(x, 0.7, z + j * 0.64, 0.91, 1.3, 0.17, '#ffd955');
          }
        }
        return {
          open: true,
          camera() {
            D.eye(0, 13.4, 11.5, 0, 0, 0.16, 44);
            D.scenery(field, field, outer);
          },
          solid: (a) => Math.abs(a.x) > 7.45 || Math.abs(a.z) > 4.55 || wall(a, 0.47),
          act: fire,
          step(dt) {
            for (const a of all) a.aim = aim(a);
            for (const [i, a] of bots.entries()) {
              a.z += dt * 2.7 * s.pace * Math.cos(s.elapsed * 0.82 + i * 3.14);
              a.z = Math.max(-4.35, Math.min(4.35, a.z));
              a.cool -= dt;
              fire(a);
            }
            if (down('Space') || (solo && p.held && !dragged && (!p.touch || s.elapsed - pressedAt >= 0.2))) fire(main);
            for (let i = shots.length - 1; i >= 0; i--) {
              const q = shots[i];
              q.life -= dt;
              advance(q, dt);
              const hit = all.find((a) => a !== q.a && separation(q, a) < 0.71);
              if (hit) {
                if (q.a.i !== undefined) score(q.a, hit.x, hit.z);
                else if (hit === main) hurt(...D.project(hit.x, 1, hit.z));
                spots.push(q);
                if (spots.length > 40) spots.shift();
                if (hit.i === undefined) {
                  hit.z = rand(-4, 4);
                  hit.x = -hit.x;
                }
              }
              if (hit || q.life <= 0) shots.splice(i, 1);
            }
          },
          draw() {
            for (const q of spots) D.cyl(q.x, 0.025, q.z, 1.29, 0.041, 1.29, q.col);
            if (solo) {
              const theta = main.aim ?? main.yaw;
              const dot = { x: main.x, z: main.z, vx: 10 * Math.sin(theta), vz: 10 * Math.cos(theta), life: 1 };
              for (let i = 1; i <= 39; i++) {
                advance(dot, 1 / 60);
                if (bots.some((b) => separation(dot, b) < 0.71)) break;
                if (i >= 9 && i % 4 === 1) D.box(dot.x, 0.71, dot.z, 0.16, 0.16, 0.16, dot.life < 1 ? '#fff863' : '#fff');
              }
            }
            for (const a of bots) {
              D.shadow(a.x, a.z, 1.8);
              D.toy('tank', a.x, 0.67, a.z, 1.42, a.aim, 0, '#ff3549');
            }
            for (const q of shots) D.ball(q.x, 0.71, q.z, 0.43, 0.43, 0.43, q.col);
          },
          avatar(a) {
            D.toy('tank', a.x, 0.65, a.z, 1.36, a.aim ?? a.yaw, a.walk, ['#0878ff', '#ee56cc', '#ffb429'][a.i]);
          }
        };
      }
    );
    if (s.players > 1) return game;
    function isDrag(x, y) { return dist(p.sx, p.sy, x, y) > 16; }
    return {
      ...game,
      down(x, y, button) {
        pressedAt = s.elapsed;
        dragged = false;
        if (!p.touch) game.down(x, y, button);
      },
      move(x, y) {
        if (p.touch && p.held && isDrag(x, y)) dragged = true;
      },
      up(x, y) {
        if (p.touch && !dragged && !isDrag(x, y) && s.elapsed - pressedAt < 0.2) game.down(x, y);
        if (dragged) p.active = false;
        dragged = false;
      },
      reset() { dragged = false; }
    };
  }
);

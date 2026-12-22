'use strict';
Arcade(
  {
    slug: 'block-world',
    bg: 'jungle',
    hero: 'drill',
    prop: 'gem',
    tag: 'احفر بحثًا عن الجواهر ثم عُد إلى البوابة',
    keys: '[الأسهم] أو لمس مطوّل للحفر · [الخريطة] للتوجيه · [مسافة] أو نقرة للتفجير'
  },
  ({ s, p, axis, clamp, rand, dist, D, label, bar, box, oval, pop, gain, sound, reduced }) => {
    const size = 19, blocks = new Map();
    const sites = [[3, 4], [14, 7], [10, 15], [16, 13], [5, 16], [7, 2], [2, 10], [12, 3]];
    const id = (x, z) => Math.round(x) + size * Math.round(z);
    const loot = new Map();
    for (let i = 0; i < 2 + s.level; i++) {
      const [x, z] = sites[(i + s.level - 1) % sites.length];
      loot.set(id(x, z), { x, z });
    }
    s.time = 80 + s.level * 5;
    s.goal = loot.size + 1;
    s.status = '0/' + loot.size;
    s.x = s.z = 9;
    s.broken = 0;
    s.blast = 0;
    s.announcement = 'اجمع ' + loot.size + ' جواهر ثم عُد إلى البوابة. تحرّك بالأسهم أو اضغط مطوّلًا على الخريطة';
    const turf = ['#75c83a', '#79d84d', '#64c744', '#86d746', '#8bd14a'];
    const earth = ['#a65b38', '#bc6b3b', '#d48648'];
    let angle = 0, pressed, digging, waveX, waveZ, steps = 0;
    let mapHold, aim, second, moved, helpShown;
    let mapX, mapY, scale;
    let terrain = {};
    // Draw the closest cells first. The map keys are also the cell indices.
    for (let z = size - 1; z >= 0; z--)
      for (let x = 0; x < size; x++) {
        if (Math.hypot(9 - x, 9 - z) <= 1.4) continue;
        const h = rand(0.84, 1.24), grass = Kit.pick(turf);
        blocks.set(id(x, z), { x, z, h, grass, soil: earth[(x + z * 2) % 3] });
      }
    function clear(x, z, burst = false) {
      const k = id(x, z);
      if (!blocks.delete(k)) return;
      terrain = {};
      s.broken++;
      if (!burst || s.broken % 4 === 0) pop(...D.project(x, 0.91, z));
      if (!burst) sound.land(0.33);
    }
    function blast() {
      if (s.blast > 0) return;
      s.blast = 2.52;
      waveX = s.x;
      waveZ = s.z;
      sound.impact(1);
      for (const b of blocks.values()) if (dist(b.x, b.z, s.x, s.z) < 2.93) clear(b.x, b.z, true);
    }
    const water = new THREE.Color('#30dced');
    function field() {
      // A closed column would also draw the bottom and buried sides. Only
      // submit the cap and the exposed section of each camera-facing wall.
      const face = D.panel, rightAngle = Math.PI / 2;
      for (const [k, b] of blocks) {
        const { x, z, h } = b;
        face(x, h, z, 1, 1, 1, b.grass, 0, 0, -rightAngle);
        const front = (z < 18 && blocks.get(k + size)?.h) || 0;
        if (front < h) face(x, (h + front) / 2, z + 0.5, 1, h - front, 1, b.soil);
        const side = s.x < x ? -1 : 1;
        const near = (x + side >= 0 && x + side < size && blocks.get(k + side)?.h) || 0;
        if (near < h) face(x + side * 0.5, (h + near) / 2, z, 1, h - near, 1, b.soil, side * rightAngle);
        if (k % 19 && k % 13 === 0) {
          D.box(x - 0.06, h + 0.075, z, 0.12, 0.16, 0.09, '#189f58', 0, 0.32);
          D.box(x + 0.09, h + 0.11, z, 0.09, 0.23, 0.1, '#259f45', 0, -0.36);
          if (x % 2) D.box(x + 0.13, h + 0.25, z, 0.18, 0.12, 0.19, '#ffca12');
        }
      }
      // Only dug cells expose soil. Join neighbouring cells in each row.
      for (let z = 0; z < size; z++) {
        let from = 0;
        for (let x = 0; x <= size; x++) {
          if (x < size && !blocks.has(x + z * size)) continue;
          if (x > from) face((from + x - 1) / 2, 0, z, x - from, 1, 1, '#d69755', 0, 0, -rightAngle);
          from = x + 1;
        }
      }
      face(9, -0.52, 18.5, size, 1.04, 1, '#d69755');
      for (let i = 0; i < size; i += 3) {
        D.tree(i, -0.77, -1.85, 1.45);
        D.tree(-1.91, -0.77, i, 1.1);
        D.tree(19.91, -0.77, i, 1.1);
      }
    }
    // Map coordinates stay fixed as the camera moves. Holding a gem steers
    // straight to it, releasing immediately gives control back to the player.
    function point(x, y) {
      const q = {
        x: clamp(Math.round(9 + (x - mapX) / scale), 0, 18),
        z: clamp(Math.round(9 + (y - mapY) / scale), 0, 18)
      };
      let best = q, radius = 2.5;
      for (const gem of loot.values()) {
        const d = dist(q.x, q.z, gem.x, gem.z);
        if (d < radius) {
          best = gem;
          radius = d;
        }
      }
      if (!loot.size && dist(q.x, q.z, 9, 9) <= 3) return { x: 9, z: 9 };
      return best;
    }
    function radar() {
      scale = s.tipSize > 22 ? 10 : 7.5;
      const radius = 10.5 * scale;
      const x = mapX = 23 + radius, y = mapY = 515 - radius;
      box(23, 515 - 2 * radius, 2 * radius, 2 * radius, '#192148ed', 20, '#fff');
      for (let i = -1; i <= 1; i++) {
        box(x + i * scale * 6, y - 9 * scale, 1, 18 * scale, '#ffffff3d', 0, null);
        box(x - 9 * scale, y + i * scale * 6, 18 * scale, 1, '#ffffff3d', 0, null);
      }
      oval(x, y, scale * 1.22, scale * 1.22, null, loot.size ? '#d2c7ff' : '#ffda14', 3);
      for (const gem of loot.values())
        oval(x + (gem.x - 9) * scale, y + (gem.z - 9) * scale, scale * 0.66, scale * 0.8, '#0ffbff', '#fff', 1.5);
      if (aim) oval(x + (aim.x - 9) * scale, y + (aim.z - 9) * scale, scale * 1.5, scale * 1.5, null, '#ffda14', 3);
      const px = x + (s.x - 9) * scale, py = y + (s.z - 9) * scale;
      oval(px, py, scale, scale, '#ff4b62', '#fff', 2);
      oval(px + scale * Math.sin(angle), py + scale * Math.cos(angle), 3, 3, '#fff');
    }
    function release() {
      mapHold = false;
      aim = pressed = null;
    }
    return {
      resting() {
        // The shared solo hint expires between two whole-second timer ticks.
        return reduced() && !moved && !p.held && !s.blast && second === Math.ceil(s.time) &&
          helpShown === (s.elapsed < 2.65) &&
          (s.combo < 3 || s.elapsed - s.last >= 1.5);
      },
      key(k) {
        if (k === 'Space') blast();
      },
      down(x, y) {
        pressed = s.elapsed;
        digging = false;
        mapHold = Math.max(Math.abs(x - mapX), Math.abs(y - mapY)) <= 10.5 * scale;
      },
      up(x, y) {
        if (pressed != null && !mapHold && !digging && s.elapsed - pressed < 0.17 && dist(x, y, p.sx, p.sy) < 12) blast();
        release();
      },
      reset: release,
      step(dt) {
        s.blast = Math.max(0, s.blast - dt);
        let { x, y: z } = axis();
        if (p.held && pressed != null) {
          if (s.elapsed - pressed >= 0.17 || dist(p.x, p.y, p.sx, p.sy) >= 12) digging = true;
          if (digging) {
            if (mapHold && (!aim || dist(p.x, p.y, aim.px, aim.py) > scale)) {
              aim = { ...point(p.x, p.y), px: p.x, py: p.y };
            }
            const q = aim || D.pick(p.x, p.y);
            x = q.x - s.x;
            z = q.z - s.z;
            if (aim && Math.hypot(x, z) < 0.05) x = z = 0;
          }
        }
        const len = Math.max(1, Math.hypot(x, z));
        if (x || z) {
          moved = true;
          angle = Math.atan2(x, z);
        }
        const ahead = id(clamp(s.x + (x / len) * 0.55, 0, 18), clamp(s.z + (z / len) * 0.55, 0, 18));
        const speed = (blocks.has(ahead) ? 2.89 : 5.52) * dt;
        const nx = clamp(s.x + (x / len) * speed, 0, 18), nz = clamp(s.z + (z / len) * speed, 0, 18);
        steps += dist(nx, nz, s.x, s.z) * 4;
        s.x = nx;
        s.z = nz;
        clear(s.x, s.z);
        if (loot.delete(id(s.x, s.z))) {
          gain(480, 211, 1, 50);
          s.status = s.done + '/' + (s.goal - 1);
          s.announcement = loot.size ? 'الجواهر ' + s.done + ' من ' + (s.goal - 1) :
            'جمعت كل الجواهر! عُد إلى البوابة الذهبية وسط الخريطة';
        }
        if (!loot.size && dist(s.x, s.z, 9, 9) < 0.82) gain(480, 266);
      },
      draw() {
        second = Math.ceil(s.time);
        helpShown = s.elapsed < 2.65;
        moved = false;
        D.eye(s.x, 10.56, s.z + 7.46, s.x, 0, s.z, 48);
        D.scenery(terrain, field, water);
        const t = reduced() ? 0 : s.elapsed;
        for (const gem of loot.values()) {
          const { x, z } = gem;
          D.toy('gem', x, 1.98 + 0.13 * Math.sin(3 * t + x), z, 1.07, t * 1.8);
          D.shadow(x, z, 1.04, blocks.get(id(x, z))?.h || 0);
        }
        const gate = loot.size ? '#7755cf' : '#ffca10';
        D.cyl(9, 0.061, 9, 2.25, 0.12, 2.25, '#403773');
        D.ring(9, 0.19, 9, 2.71, 2.71, 1.05, gate, 0, 0, Math.PI / 2);
        D.star(9, 0.15, 9, 2.25, 2.25, 0.15, '#fff19d', 0, 0, Math.PI / 2);
        if (s.blast > 2.06 && s.blast < 2.52 && !reduced()) {
          const size = (2.52 - s.blast) * 14;
          D.ring(waveX, 0.52, waveZ, size, size, 0.68, '#ffdc49', 0, 0, Math.PI / 2);
        }
        if (aim) {
          // Mark the heading above the tallest grass, clear of the drill.
          const distance = dist(s.x, s.z, aim.x, aim.z);
          for (let i = 1.4; i < distance - 0.6; i += 0.8) {
            const f = i / distance;
            D.jewel(s.x + f * (aim.x - s.x), 1.42, s.z + f * (aim.z - s.z), 0.26, 0.29, 0.26, '#ffcb19');
          }
        }
        // Raise the cab on tracks so its face stays above the trench.
        D.shadow(s.x, s.z, 1.49);
        D.group(s.x, 0, s.z, 1, angle, 0, 0, () => {
          for (const side of [-1, 1]) {
            D.box(side * 0.31, 0.22, 0, 0.43, 0.42, 1.07, '#32244e');
            D.box(side * 0.31, 0.26, 0.54, 0.32, 0.12, 0.04, '#ffc619');
          }
          D.toy('drill', 0, 1.11, 0, 1.51, 0, steps);
        });
        radar();
        bar(377, 496, 206, 1 - s.blast / 2.52, '#ffca10');
        const size = s.tipSize || 18;
        if (!loot.size) label('عُد إلى البوابة!', 480, 83, Math.max(size, 21), '#ffda37');
        else if (s.elapsed < 5 && !s.blast && !p.held)
          label('اضغط مطوّلًا على الخريطة للتوجيه', size > 22 ? 575 : 480, 454, size);
      }
    };
  }
);

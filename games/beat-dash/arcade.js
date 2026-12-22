'use strict';
Arcade(
  {
    slug: 'beat-dash',
    bg: 'neon',
    hero: 'beat',
    prop: 'gem',
    tag: 'اقفز عند السهم الذهبي واجمع الجواهر',
    keys: '[مسافة] أو [انقر] · اضغط مطوّلًا لتكرار القفز'
  },
  ({ s, p, down, D, label, box, text, gain, hurt, finish, sound, reduced }) => {
    s.y = 0;
    s.distance = 0;
    s.life = 4;
    s.goal = 11 + 2 * s.level;
    s.jumps = 0;
    const bpm = 94 + 6 * s.level;
    const sky = new THREE.Color('#391b74');
    // One tile per beat. The rest after each fourth jump adds one tile.
    const beats = Array.from({ length: s.goal }, (_, i) => ({
      at: 3 + i * 2 + Math.floor(i / 4),
      tall: s.level > 2 && i % 3 === 2
    }));
    let clock = 0, launch = -2, buffer = 0;
    function queue() { buffer = 0.18; }
    function height(t) {
      const age = t - launch;
      return age > 0 && age < 1.9 ? 3.45 * age * (1.9 - age) : 0;
    }
    function skyline() {
      D.ball(7.6, 4.13, -13.6, 6.35, 6.35, 0.94, '#ad418f');
      D.ball(7.6, 4.13, -13, 5.74, 5.74, 1, '#ffcd53');
      for (let i = 0; i < 5; i++) {
        const drop = 0.54 * i - 0.12;
        const w = 2 * Math.sqrt(2.83 ** 2 - drop ** 2);
        D.glow(7.6, 4.13 - drop, -12.47, w, 0.13 + i * 0.076, 0.04, i < 2 ? '#ff8e49' : '#ff598c');
      }
      for (let j = 0; j < 34; j++) {
        const x = (j * 7.81) % 32 - 15, y = 1 + (j * 0.37) % 7;
        D.glow(x, y, -15, 0.078, 0.078, 0.09, '#dcbaff', 0, 0.7);
      }
      for (let i = -7; i <= 8; i++) {
        const x = i * 2.15, top = 1.2 + 2.3 * Math.sin(5 * i);
        D.box(x, -7, -10, 2.07, 14 + 2 * top, 1.47, i % 2 ? '#332170' : '#4c2686');
        for (let j = 0; j < 4; j++)
          D.glow(x, top - 0.36 - j * 0.61, -9.24, 1.28, 0.16, 0.05, j % 3 ? '#674bcb' : '#a05de5');
      }
      // A continuous runway keeps the joins stable as the markers scroll.
      D.box(2, -0.62, 0, 36, 1.22, 3.52, '#43328b');
      D.glow(2, -0.19, 1.76, 36, 0.14, 0.04, '#28efff');
      D.box(2, -1.24, 0, 36, 0.25, 3.62, '#241557');
      D.glow(2, -1.19, 1.82, 36, 0.065, 0.05, '#f747dc');
    }
    return {
      key(k) {
        if (['KeyW', 'ArrowUp', 'Space'].includes(k)) queue();
      },
      down: queue,
      step(dt) {
        const prev = clock, b = beats[s.done];
        const repeat = (down('Space', 'ArrowUp', 'KeyW') || p.held) && clock >= launch + 2;
        if (!s.y && (buffer > 0 || repeat)) {
          launch = prev;
          s.jumps++;
          sound.jump(0.77);
          buffer = 0;
        }
        buffer -= dt;
        clock += dt * bpm / 60;
        s.distance = clock * 5;
        s.y = height(clock);
        if (Math.floor(clock) !== Math.floor(prev)) {
          if (Math.floor(clock) === b.at - 1) sound.pop(0.76);
          else sound.land(0.41);
        }
        if (clock < b.at) return;
        // Sample the crossing itself, independent of frame rate.
        const clearance = height(b.at);
        b.hit = clearance >= (b.tall ? 1.96 : 1.26);
        if (!b.hit) {
          hurt(...D.project(0, 2.33, 0));
          s.done++;
          if (s.done === s.goal && s.life) finish();
        } else gain(...D.project(0, 4.99, 0), 1, clearance > 2.89 ? 25 : 10);
      },
      draw() {
        D.eye(5.4, 5.21, 12.9, 3.81, 1.94, 0, 46);
        D.scenery('beat', skyline, sky);
        const motion = !reduced(), pulse = motion ? 1 - clock % 1 : 0.44;
        for (let i = -2; i < 4; i++) {
          const x = (i - clock % 1) * 5;
          D.box(x, 0, 0, 0.094, 0.04, 3.51, '#997bf6');
          D.glow(x, -0.56, 1.78, 0.16, 0.51, 0.06, '#5c9fff');
        }
        for (let i = -9; i < 15; i++) {
          const h = 1.57 + (0.4 + 1.15 * Math.abs(Math.sin(i))) * pulse;
          D.box(i * 1.09, h / 2 - 2.62, -4.2, 0.76, h, 0.6, '#44229a');
          D.glow(i * 1.09, h - 2.62, -4.2, 0.76, 0.088, 0.6, i % 3 ? '#915dea' : '#459bf2');
        }
        for (const b of beats) {
          const x = (b.at - clock) * 5;
          if (x < -7 || x > 19) continue;
          if (x >= -2) {
            D.box(x - 5, 0.04, 0, 1.91, 0.09, 3.5, '#ff9e06');
            for (const u of [-1, 1])
              D.glow(x - 5, 0.103, u * 0.57, 0.38, 0.056, 1.61, '#fff6af', -u * 0.69);
            D.glow(x - 5, -0.39, 1.8, 1.91, 0.82, 0.11, '#ffca14');
          }
          const h = b.tall ? 1.96 : 1.26;
          D.box(x, 0.1, 0, 1.17, 0.2, 3.49, '#b60c64');
          for (let j = -1; j <= 1; j++) D.cone(x, h / 2 + 0.11, j * 1.12, 1.05, h, 1.05, '#ff2549');
          if (x > 0) D.toy('gem', x, 3.62, 0, 0.98, motion ? s.elapsed * 2 : 0);
        }
        D.shadow(0, 0, 2.31, 0.11);
        D.toy('beat', 0, 0.89 + s.y, 0, 1.76, 0.69, s.elapsed * 4, undefined, motion ? -s.y * 0.22 : 0);
        const wait = beats[s.done]?.at - clock - 1;
        const cue = !s.y && wait <= 0.34 && wait >= -0.44;
        const rest = s.done && s.done % 4 === 0 && wait > 0.85;
        const size = Math.max(24, s.tipSize || 0);
        if (cue) label('اقفز!', ...D.project(0, 2.69, 0), size, '#ffdf34');
        // Show the previous group through its extra beat, even with audio off.
        const first = rest ? s.done - 4 : s.done - s.done % 4;
        const count = Math.min(4, beats.length - first);
        box(470 - 29 * count, 461, 58 * count + 20, 62, '#221042', 25, '#8a73fb');
        for (let i = 0; i < count; i++) {
          const x = 480 + (i - (count - 1) / 2) * 58, beat = beats[first + i];
          const color = beat.hit ? '#49ffcc' : beat.hit === false ? '#ff598c' :
            first + i === s.done ? '#ffdc33' : '#6651a4';
          box(x - 24, 472, 48, 40, color, 13, null);
          text(beat.hit ? '✓' : beat.hit === false ? '×' : i + 1, x, 493, 26, color === '#6651a4' ? '#fff' : '#221042', null);
        }
        if (rest) label('انتظر نبضة', ...D.project(4.25, 2.69, 0), size, '#7fffee');
      }
    };
  }
);

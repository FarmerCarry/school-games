/* Ground-plane locomotion shared by the arenas. y/vy are independent of
 * steering to allow jumping over projectiles, floor hazards and rivals. */
Kit.arena = (api, theme, model, game) => {
  const { s, D, p, axis, down, clamp, dist, sound, pop, gain, finish } = api;
  const people = (s.people = Array.from({ length: s.players }, (_, i) => ({
    i,
    x: s.players === 1 ? 0 : i === 0 ? -3 : i === 1 ? 3 : 0,
    y: 0,
    z: i === 2 ? -3 : 1,
    vx: 0,
    vz: 0,
    vy: 0,
    yaw: Math.PI,
    cool: 0,
    walk: 0,
    points: 0
  })));
  const solo = s.players === 1,
    main = people[0];
  const separation = (a, b) => dist(a.x, a.z, b.x, b.z);
  const nearest = (a, list) =>
    list.reduce((best, e) => (!best || separation(a, e) < separation(a, best) ? e : best), null);
  function score(a, x, z) {
    a.points++;
    if (solo) gain(...D.project(x, 0.9, z));
    else {
      s.score = Math.max(s.score, a.points * 10);
      pop(...D.project(x, 1, z), '+1');
      sound.coin(1);
      if (a.points >= s.goal) finish(true, 'فاز اللاعب ' + (a.i + 1) + '!');
    }
  }
  const controls = game({ ...api, people, solo, main, separation, nearest, score });
  function step(dt) {
    for (const a of people) {
      let { x, y: z } = axis(a.i, solo);
      if (x || z) p.active = false;
      if (controls.pointer && solo && p.active) {
        const q = D.pick(p.x, p.y);
        x = q.x - a.x;
        z = q.z - a.z;
      }
      const len = Math.max(1, Math.hypot(x, z)),
        speed = controls.speed || 5.7;
      if (x || z) a.yaw = Math.atan2(x, z);
      const drag = Math.exp(-dt * (controls.drag || 12));
      a.vx = a.vx * drag + ((speed * x) / len) * (1 - drag);
      a.vz = a.vz * drag + ((speed * z) / len) * (1 - drag);
      a.vy -= 20 * dt;
      a.y = Math.max(0, a.y + dt * a.vy);
      if (!a.y) a.vy = 0;
      const ox = a.x,
        oz = a.z;
      a.x += a.vx * dt;
      if (controls.solid?.(a)) a.x = ox;
      a.z += a.vz * dt;
      if (controls.solid?.(a)) a.z = oz;
      if (!controls.open) {
        a.x = clamp(a.x, -7.45, 7.45);
        a.z = clamp(a.z, -4.55, 4.55);
      }
      a.walk += Math.hypot(a.x - ox, a.z - oz) * 2.4;
      a.cool = Math.max(0, a.cool - dt);
    }
    controls.step(dt);
    if (!solo) s.status = people.map((a) => a.points).join(' - ');
  }
  function draw() {
    if (controls.camera) controls.camera();
    else D.eye(0, 13.4, 11.5, 0, 0, 0.16, 44);
    if (!controls.open) {
      D.setting(theme, s.elapsed);
      D.floor(theme, -1.03);
      D.cube(0, -0.52, 0, 17, 1, 10.9, theme === 'neon' ? '#36316e' : theme === 'beach' ? '#ffdf89' : '#85dc65');
      for (let i = -7; i <= 7; i++)
        for (let j = -4; j <= 4; j++)
          if ((i + j) % 2 === 0)
            D.box(
              i,
              -0.02,
              j,
              0.984,
              0.02,
              0.984,
              theme === 'neon' ? '#443f88' : theme === 'beach' ? '#ffe69f' : '#92e76c'
            );
      for (const i of [-1, 1]) {
        D.cube(i * 8.03, 0.03, 0, 0.27, 0.39, 10.3, '#fbfcff');
        D.cube(0, 0.03, i * 5.02, 16, 0.39, 0.227, '#fbfcff');
      }
    }
    controls.draw();
    for (const a of people) {
      D.shadow(a.x, a.z, 1.76);
      if (controls.avatar) controls.avatar(a);
      else D.toy(model, a.x, a.y + 0.65, a.z, 1.36, a.aim ?? a.yaw, a.walk, [undefined, '#ee56cc', '#ffb429'][a.i]);
      if (!solo) api.label(a.i + 1, ...D.project(a.x, a.y + 1.59, a.z), 15);
    }
  }
  function action(a, code) {
    if (a) controls.act?.(a, code);
  }
  return {
    step,
    draw,
    timeout: controls.timeout,
    key(k) {
      if (k === 'ShiftRight' && people[1] && controls.secondKick) return action(people[1], k);
      if (['Space', 'KeyF', 'KeyG', 'KeyE', 'ShiftLeft', 'ShiftRight'].includes(k)) action(main, k);
      if (k === 'Enter' || k === 'Slash') action(people[1] || main, k);
      if (k === 'KeyU') action(people[2], k);
    },
    down(x, y, b) {
      action(main, b === 2 ? 'KeyE' : 'click');
    }
  };
};

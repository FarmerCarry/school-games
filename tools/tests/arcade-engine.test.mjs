// Exercise the real 3D model transforms, perspective camera, picking and round
// logic without allocating a GPU context per stage. npm run check covers WebGL.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, writeFileSync } from 'node:fs';
import vm from 'node:vm';

const file = (path) => new URL('../../' + path, import.meta.url);
const source = (path) => readFileSync(file(path), 'utf8');
const noop = () => {};
let seed = 1;
const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
const rand = (a, b) => a + (b - a) * random();
const randInt = (a, b) => Math.floor(rand(a, b + 1));
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const dist = (x, y, a, b) => Math.hypot(x - a, y - b);
const games = new Map();
// Deterministic geometry counts make a cheap first pass before running WebGL.
// Exclude shadows (the fixture has no GPU), include instancing and all stages.
let frame, splitView, viewX;
const profile = {};
let bucket;
const tally = (slug, kind) => {
  const game = (profile[slug] ??= {});
  bucket = game[kind] ??= { frames: 0, instances: 0, triangles: 0, peakTriangles: 0 };
};
const renderer = {
  setPixelRatio: noop,
  setSize: noop,
  autoClear: true,
  setViewport(x, y, w) {
    viewX = x;
    splitView = Math.floor(w) === 480;
  },
  render(scene, camera) {
    assert.ok(camera.isPerspectiveCamera);
    assert.equal(renderer.autoClear, !viewX, 'clear once before the first viewport');
    // Both halves cost GPU work, but together they are one gameplay frame.
    if (!splitView || !viewX) frame = { instances: 0, triangles: 0 };
    for (const mesh of scene.children)
      if (mesh.isInstancedMesh && mesh.visible) {
        const data = mesh.instanceMatrix.array.subarray(0, mesh.count * 16);
        assert.ok(data.every(Number.isFinite), 'finite model matrices');
        const available = mesh.instanceMatrix.count - mesh.count;
        assert.ok(available > 0 || (available === 0 && mesh.overflow), 'mesh pool has headroom');
        const geometry = mesh.geometry;
        const vertices = geometry.index?.count ?? geometry.attributes.position.count;
        frame.instances += mesh.count;
        frame.triangles += (vertices / 3) * mesh.count;
      }
    assert.ok(frame.instances > 10, 'a populated 3D scene');
    if (splitView && !viewX) return;
    if (bucket) {
      bucket.frames++;
      bucket.instances += frame.instances;
      bucket.triangles += frame.triangles;
      bucket.peakTriangles = Math.max(bucket.peakTriangles, frame.triangles);
    }
  }
};
const Kit = {
  clamp,
  randInt,
  pick: (list) => list[randInt(0, list.length - 1)],
  shuffle: (list) => list.slice().reverse(),
  gfx: () => ({ light: true }),
  webgl: {
    createRenderer: () => ({ renderer, ratio: 1 }),
    pacer: () => ({ markDrawn: noop }),
    watchContext: noop,
    uploadRange: noop,
    shrinkCount: noop,
    blobShadowPool: () => ({ reset: noop, add: noop, commit: noop })
  }
};
const context = vm.createContext({
  Kit,
  innerWidth: 960,
  innerHeight: 540,
  addEventListener: noop,
  window: {},
  Math: Object.assign(Object.create(Math), { random }),
  document: {
    createElement: () => ({
      getContext: () => ({ createLinearGradient: () => ({ addColorStop: noop }), fillRect: noop })
    })
  },
  Arcade: (spec, create) => games.set(spec.slug, { spec, create })
});
const load = (path) => vm.runInContext(source(path), context, { filename: path });
load('js/catalog.js');
load('lib/three/three.min.js');
for (const name of ['scene', 'toys', 'arena', 'arena-touch', 'track', 'stadium', 'football', 'rally']) load('shared/' + name + '.js');
const D = Kit.scene('test', {});
Kit.toys(D);
const originals = new Set(['drift-king', 'keyboard-obby', 'road-hopper']);
for (const { slug } of context.window.GAMES) {
  if (originals.has(slug)) continue;
  const base = 'games/' + slug + '/';
  assert.ok(existsSync(file(base + 'classic.html')));
  const page = source(base + 'index.html');
  assert.match(page, /shared\/scene\.js/);
  assert.match(page, /src="arcade\.js"/);
  load(base + 'arcade.js');
  assert.ok(games.has(slug), slug);
}
function round(slug, level = 1, players = 1) {
  // Three.js allocates random UUIDs during setup. A geometry or pool change
  // must not change the obstacles and puzzles used by a matched scene run.
  seed = players * 10 + level;
  const { spec, create } = games.get(slug);
  const s = {
    level,
    players,
    elapsed: 0,
    difficulty: (level - 1) / 5,
    pace: 1 + (level - 1) * 0.08,
    done: 0,
    life: 0,
    score: 0,
    errors: 0,
    goal: 0,
    time: 0,
    grace: 0
  };
  const p = { held: false, active: false, x: 480, y: 270, sx: 480, sy: 270 };
  const keys = new Set();
  let result, caption;
  function finish(won = true, message) {
    if (result === undefined) {
      result = won;
      caption = message;
    }
  }
  function gain(x, y, n = 1, points = 10, owner = s) {
    s.done += n;
    owner.score += points;
    if (s.goal && s.done >= s.goal) finish();
  }
  function hurt() {
    if (s.grace > 0) return false;
    s.grace = 0.85;
    s.errors++;
    if (s.life && !--s.life) finish(false);
    return true;
  }
  const down = (...codes) => codes.some((k) => keys.has(k));
  const axis = (player = 0, solo = true) => {
    const layout = player === 2 ? ['KeyJ', 'KeyL', 'KeyI', 'KeyK'] : ['KeyA', 'KeyD', 'KeyW', 'KeyS'];
    const arrows = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];
    const held = (i) => player === 1 ? down(arrows[i]) : down(layout[i]) || (!player && solo && down(arrows[i]));
    return { x: +held(1) - held(0), y: +held(3) - held(2) };
  };
  const r = create({
    D,
    s,
    p,
    clamp,
    dist,
    rand,
    down,
    axis,
    gain,
    hurt,
    finish,
    box: noop,
    oval: noop,
    bar: noop,
    text: noop,
    label: noop,
    pop: noop,
    sound: new Proxy({}, { get: () => noop }),
    gold: '#ffdc05',
    ink: '#221042',
    reduced: () => false
  });
  const draw = () => {
    D.begin(spec.bg);
    r.draw();
    D.end();
  };
  function step(frames = 1) {
    const dt = 1 / 60;
    for (let i = 0; i < frames && result === undefined; i++) {
      s.elapsed += dt;
      s.grace = Math.max(0, s.grace - dt);
      s.time = Math.max(0, s.time - dt);
      r.step?.(dt);
    }
  }
  function press(k, frames = 1) {
    keys.add(k);
    r.key?.(k, k);
    step(frames);
    keys.delete(k);
    r.release?.(k);
  }
  draw();
  return { s, r, p, draw, step, press, won: () => result, caption: () => caption };
}
test('the full 3D catalog builds six stages, solo and in every supported player count', (t) => {
  for (const [slug, { spec }] of games) {
    tally(slug, 'title');
    D.begin(spec.bg);
    D.title(spec, 0.3);
    D.end();
    tally(slug, 'play');
    for (let players = 1; players <= (spec.players || 1); players++)
      for (let level = 1; level <= 6; level++) {
        try {
          const game = round(slug, level, players);
          game.press('ArrowRight', 14);
          game.press('Space', 28);
          game.press('Enter', 4);
          game.step(54);
          game.draw();
          game.r.reset?.();
        } catch (e) {
          throw new Error(slug + ' stage ' + level + ' players ' + players, { cause: e });
        }
      }
  }
  bucket = null;
  const runs = Object.values(profile).map((row) => row.play);
  const count = runs.reduce((sum, row) => sum + row.frames, 0);
  const triangles = runs.reduce((sum, row) => sum + row.triangles, 0);
  t.diagnostic(`${count} gameplay frames, ${triangles} triangles across ${runs.length} games`);
  if (process.env.SG_SCENE_REPORT)
    writeFileSync(process.env.SG_SCENE_REPORT, JSON.stringify(profile, null, 2) + '\n');
});
test('the football panels meet in a closed shell and face outwards', () => {
  const T = context.THREE;
  const edges = new Map();
  for (const [geometry] of Kit.footballModel(T)) {
    const positions = geometry.getAttribute('position');
    const id = v => v.toArray().map(x => Math.round(x * 1e5)).join(',');
    for (let i = 0; i < positions.count; i += 3) {
      const [a, b, c] = [0, 1, 2].map(j => new T.Vector3().fromBufferAttribute(positions, i + j));
      assert.ok(b.clone().sub(a).cross(c.clone().sub(a)).dot(a) > 0);
      for (const [p, q] of [[a, b], [b, c], [c, a]]) {
        assert.ok(Math.abs(p.length() - 0.5) < 1e-6);
        const key = [id(p), id(q)].sort().join('|');
        edges.set(key, (edges.get(key) || 0) + 1);
      }
    }
  }
  assert.ok(edges.size > 0 && [...edges.values()].every(count => count === 2));
});
test('a low free kick stops at the wall while a charged corner kick reaches the goal', () => {
  const tap = round('free-kick');
  tap.r.down(...D.project(0, 0.6, -6));
  tap.r.up();
  tap.step(20);
  assert.equal(tap.s.outcome, '', 'still in front of the wall');
  tap.step();
  assert.equal(tap.s.outcome, 'wall');
  tap.draw();
  tap.step(40);
  assert.equal(tap.s.life, 3, 'rebound cannot cost a second life');
  assert.equal(tap.s.done, 0);
  for (let level = 1; level <= 6; level++) {
    const kick = round('free-kick', level);
    kick.r.down(...D.project(0, 0.6, -6));
    kick.r.move(...D.project(-3.6, 3.3, -6));
    kick.step(45);
    kick.r.up();
    kick.step(46);
    assert.equal(kick.s.outcome, '', 'cleared the wall but short of the goal');
    kick.step();
    assert.equal(kick.s.outcome, 'goal');
    assert.equal(kick.s.done, 1);
    assert.equal(kick.s.life, 4);
  }
});
test('Penalty Cup alternates roles in solo and waits for the second player in a duel', () => {
  const solo = round('penalty-cup');
  solo.press('Space');
  solo.step(116);
  assert.equal(solo.s.defence, true);
  solo.step(120);
  assert.equal(solo.s.shots, 1, 'keeper still has time to choose');
  solo.press('Space');
  assert.equal(solo.s.shots, 2);
  solo.step(116);
  assert.equal(solo.s.defence, false);
  const duo = round('penalty-cup', 1, 2);
  for (let i = 0; i < 3; i++) {
    duo.press('Space');
    duo.step(160);
    assert.equal(duo.s.shots, i);
    assert.equal(duo.s.defence, true);
    duo.press('Enter');
    duo.step(54);
    assert.equal(duo.s.outcome, 'save');
    assert.equal(duo.s.status, '0 - ' + (i + 1));
    duo.step(60);
  }
  assert.equal(duo.won(), true);
  assert.match(duo.caption(), /الحارس/);
});
test('both football duels accept a touch shot and a separate keeper choice without giving away the shot', () => {
  for (const slug of ['free-kick', 'penalty-cup']) {
    const { r, s, step, draw } = round(slug, 1, 2);
    assert.equal(s.goal, 3);
    assert.equal(s.status, '0 - 0');
    const left = D.project(-3.6, 3.3, -6);
    const right = D.project(3.6, 3.3, -6);
    if (slug === 'free-kick') {
      r.down(...left);
      step(18);
      r.reset();
      r.up();
      assert.equal(s.charge, 0);
      assert.equal(s.defence, false);
      r.down(...right);
      r.move(...left);
      step(42);
      draw();
      r.up();
    } else r.down(...left);
    r.move(...left);
    step(120);
    draw();
    assert.equal(s.x, 0, 'hovering over the old shot must not aim the keeper');
    assert.equal(s.shots, 0);
    assert.match(s.announcement, /اللاعب 2/);
    assert.doesNotMatch(s.announcement, /اليسار/);
    r.down(...right);
    r.up();
    r.down(...left);
    step(54);
    assert.equal(s.shots, 1);
    assert.equal(s.status, '1 - 0');
    assert.equal(s.outcome, 'goal');
  }
});
test('a bridge following the dotted guide carries the truck to every finish flag', () => {
  for (let level = 1; level <= 6; level++) {
    const { s, r, p, press, step, won } = round('magic-crayon', level);
    p.held = true;
    const point = (x) => D.project(x, 0, Math.sin(x * 0.81) * s.difficulty * 2);
    r.down(...point(-5), 0);
    for (let x = -4.9; x <= 5; x += 0.1) r.move(...point(x));
    r.up();
    p.held = false;
    press('Space');
    step(260);
    assert.equal(won(), true, 'stage ' + level);
  }
});
test('a timed cut can feed the monster in all six pendulum layouts', () => {
  for (let level = 1; level <= 6; level++) {
    const { press, step, won } = round('candy-rope', level);
    if (level > 1) press(level % 2 ? 'ArrowLeft' : 'ArrowRight', 22);
    press('Space');
    step(100);
    assert.equal(won(), true, 'stage ' + level);
  }
});

test('the candy release cue agrees with the actual catch on both passes of the swing', () => {
  for (let level = 2; level <= 6; level++) {
    const right = level % 2 === 0;
    let catches = 0;
    for (const delay of [1, 6, 12, 15, 25, 35, 40, 45, 158, 165, 175, 188, 194]) {
      const { r, s, press, step, won } = round('candy-rope', level);
      press(right ? 'ArrowRight' : 'ArrowLeft', delay);
      const now = s.ready;
      assert.equal(s.announcement.includes('اقطع الآن'), now);
      r.down(right ? 846 : 114, 452);
      assert.equal(s.cuts, 2);
      step(100);
      assert.equal(won() === true, now, 'stage ' + level + ' release after ' + delay + ' ticks');
      if (now) catches++;
      else assert.equal(s.life, 3);
    }
    assert.ok(catches > 1 && catches < 13);
  }
});

test('Arabic and English answers advance each word stage to completion', () => {
  for (let level = 1; level <= 6; level++) {
    const { s, r, step, won } = round('word-garden', level);
    for (let i = 0; i < s.goal; i++) {
      r.key('KeyA', s.answer);
      step(45);
    }
    assert.equal(won(), true);
    assert.equal(s.errors, 0);
  }
});
test('two humans can win a match by picking 3D board cells in alternating rounds', () => {
  const { s, r, step, won } = round('tic-tac-toe', 1, 2);
  for (const moves of [
    [0, 3, 1, 4, 2],
    [3, 0, 4, 1, 6, 2]
  ]) {
    for (const i of moves) r.down(...D.project(((i % 3) - 1) * 2, 0.54, (Math.floor(i / 3) - 1) * 2));
    step(65);
  }
  assert.equal(s.moves, 11);
  assert.equal(won(), true);
});

test('the camera culls hidden models and retains scaled, rotated objects that cross a screen edge', () => {
  D.begin('school');
  D.eye(0, 0, 10, 0, 0, 0, 90);
  for (let x = -6; x <= 6; x++) D.box(x, 0, 0, 1, 1, 1, '#fff');
  D.group(20, 0, 0, 3, Math.PI / 4, 0, 0, () =>
    D.group(0, 0, 0, 2, 0, 0, 0, () => D.cube(0, 0, 0, 1, 1, 1, '#abc'))
  );
  D.box(0, 10.2, 0, 1, 1, 1, '#fea');
  D.ball(-55, 0, 0, 1, 1, 1, '#ade');
  D.cube(50, 0, 0, 1, 1, 1, '#bea');
  D.box(0, 30, 0, 1, 1, 1, '#cdf');
  D.box(0, -44, 0, 1, 1, 1, '#abf');
  D.box(0, 0, 14, 1, 1, 1, '#eeb');
  D.box(0, 0, -300, 1, 1, 1, '#efb');
  D.end();
  assert.equal(frame.instances, 15);
});

test('distant details keep every object while using fewer triangles', () => {
  function sample(draw, z) {
    D.begin('stadium');
    D.eye(0, 0, 10);
    for (let i = 0; i < 12; i++) draw(i / 10, 0, z, 1, 1, 1, '#fd3');
    D.end();
    assert.equal(frame.instances, 12);
    return frame.triangles;
  }
  for (const name of ['ball', 'cube', 'cone', 'ring'])
    assert.ok(sample(D[name], -70) < sample(D[name], 0), name);
});

test('a crowded batch grows once and retains the correct count across frames', () => {
  for (const count of [425, 20, 560]) {
    D.begin('stadium');
    D.eye(0, 0, 10);
    D.scenery('crowd', () => {
      for (let i = 0; i < 300; i++) D.cube(i % 5, 0, 0, 1, 1, 1, '#f96');
    });
    for (let i = 0; i < count; i++) D.cube(i % 6, 1, 0, 1, 1, 1, '#fd3');
    D.end();
    assert.equal(frame.instances, count + 300);
  }
});

test('fixed scenery reuses only the unchanged prefix of each mesh buffer', (t) => {
  let builds = 0;
  const row = () => {
    for (let i = -6; i <= 6; i++) D.box(i / 3, 0, 0, 0.2, 1, 1, '#fff');
  };
  const backdrop = () => {
    builds++;
    row();
  };
  const uploads = [];
  t.mock.method(Kit.webgl, 'uploadRange', (attr, count, start) => uploads.push([start, count]));
  function render(x, camera = 0, bg = 'school', fov = 42) {
    uploads.length = 0;
    D.begin(bg);
    D.eye(camera, 0, 10, 0, 0, 0, fov);
    if (bg) D.scenery(bg, backdrop);
    else row(); // A menu or animated scene can overwrite the entire buffer.
    D.box(x, 1, 0, 0.5, 1, 1, '#ff0');
    D.end();
    assert.equal(frame.instances, 14);
  }
  render(0);
  assert.deepEqual(uploads, [[0, 224], [0, 42]]);
  render(1);
  assert.equal(builds, 1);
  assert.deepEqual(uploads, [[208, 16], [39, 3]]);
  render(0, 1);
  render(0, 1, 'kitchen');
  render(0, 1, 'kitchen', 45);
  assert.equal(builds, 4);
  render(0, 1, null);
  render(0, 1, 'kitchen', 45);
  assert.equal(builds, 5);
  assert.deepEqual(uploads, [[0, 224], [0, 42]]);
});

test('Cloud Hop follows a tapped moving platform with or without midair corrections', () => {
  for (let level = 1; level <= 6; level++) {
    const { s, p, r, step, draw, won } = round('cloud-hop', level);
    for (let i = 1; i <= s.goal; i++) {
      const base = Math.sin(i * 1.3) * (i === 1 && level === 1 ? 1.15 : 1.98);
      const target = () =>
        base + (i > 3 ? s.difficulty * 0.93 * Math.sin(s.elapsed * 1.8 + i) : 0);
      function point() {
        draw();
        [p.x, p.y] = D.project(target(), 0.48 * i, -4 * i);
        p.active = true;
      }
      point();
      r.down(p.x, p.y);
      for (let frame = 0; frame < 55; frame += 5) {
        if (frame && i > 3 && level > 1 && i % 2) {
          point();
          r.move(p.x, p.y);
        } else draw(); // The camera moves each time between pointer events.
        step(5);
      }
      assert.equal(s.done, i, 'level ' + level + ', jump ' + i);
      assert.ok(Math.abs(s.x - target()) < 0.55, 'center bonus on jump ' + i);
      if (i < s.goal && i > 3) {
        const offset = s.x - target();
        step(40);
        assert.ok(Math.abs(s.x - target() - offset) < 0.001, 'waiting carries the player with the cloud');
      }
    }
    assert.equal(won(), true);
    assert.equal(s.life, 3);
  }
});

test('a reset clears a queued Cloud Hop tap', () => {
  const hop = round('cloud-hop');
  hop.r.down(480, 210);
  hop.r.reset();
  hop.step(12);
  assert.equal(hop.s.z, 0);
});

test('Egg Rush keeps solo and two-player acceleration separate', () => {
  const solo = round('egg-rush');
  solo.p.held = true;
  solo.step(60);
  assert.ok(solo.s.racers[0].speed > 12);
  solo.p.held = false;
  solo.step(30);
  assert.ok(solo.s.racers[0].speed < 10.4);
  const duo = round('egg-rush', 1, 2);
  duo.p.held = true;
  duo.press('ArrowUp', 60);
  assert.ok(duo.s.racers[0].speed < 10.1);
  assert.ok(duo.s.racers[1].speed > 12);
});

for (const slug of ['egg-rush', 'neon-slope', 'desk-karts', 'zoom-plus-one']) {
  test(slug + ' has no obstacle-free seam between lanes for a stationary touch', () => {
    for (const level of [1, 6]) {
      for (const dx of [-98, 98]) {
        const { s, p, r, step } = round(slug, level);
        Object.assign(p, { active: true, held: true, touch: true });
        r.down(480, 270, 0);
        step(3);
        p.x += dx;
        p.active = true;
        r.move?.(p.x, p.y);
        step(3400);
        assert.ok(Math.abs(s.racers[0].x - dx / 81) < 0.01);
        assert.ok(s.errors > 0, 'an obstacle reaches the middle of the gap');
      }
    }
  });
}

test('a keyboard player can clear every Neon Slope route and collect all three rings', () => {
  const routes = new Set();
  for (let level = 1; level <= 6; level++) {
    const { s, press, step, won, draw } = round('neon-slope', level);
    routes.add(JSON.stringify(s.gates.map(g => [g.x, g.ring, g.jump])));
    const ball = s.racers[0];
    for (const gate of s.gates) {
      const dx = gate.x - ball.x;
      // Let steering coast to rest after releasing the key.
      if (Math.abs(dx) > 0.3) press(dx > 0 ? 'ArrowRight' : 'ArrowLeft', Math.round(Math.abs(dx) * 60 / 9.7));
      for (let frames = 0; frames < 240 && s.distance < gate.z; frames++) {
        if ((gate.ring || gate.jump) && (gate.z - s.distance) < ball.speed * 0.43 && !ball.h) press('Space');
        else step();
      }
      draw();
      assert.ok(s.distance >= gate.z && !gate.hit, 'clean crossing at ' + gate.z + ' on level ' + level);
    }
    step(180);
    assert.equal(won(), true);
    assert.equal(s.done, 3);
    assert.equal(s.errors, 0);
  }
  assert.equal(routes.size, 6);
});

test('a Neon Slope shield absorbs one collision and a missed jump gives no ring', () => {
  const { s, step, press, won } = round('neon-slope');
  const ball = s.racers[0];
  const rollTo = z => {
    for (let i = 0; i < 300 && s.distance < z; i++) step();
    assert.ok(s.distance >= z);
  };
  rollTo(s.gates[0].z - 6);
  assert.match(s.announcement, /اقفز الآن/);
  press('Space');
  rollTo(s.gates[0].z);
  assert.ok(ball.boost > 0 && ball.shield);
  rollTo(s.gates[1].z);
  assert.equal(ball.shield, false);
  assert.equal(s.life, 4);
  rollTo(s.gates[3].z);
  assert.equal(s.life, 3);
  const idle = round('neon-slope');
  idle.step(1800);
  assert.equal(idle.s.done, 0);
  assert.equal(idle.won(), false);
  assert.equal(won(), undefined);
});

test('Sneaky Levels accepts projected taps at every jump and respects manual steering', () => {
  const { r, s, step, draw, won } = round('troll-level', 6);
  for (let i = 1; i <= s.goal; i++) {
    draw();
    r.down(...D.project(Math.sin(i * 1.51) * 2.1, i % 2 ? 0.91 : 0, -i * 3.37));
    step(20);
    assert.ok(s.y > 1 && s.done === i - 1, 'player follows a jump arc');
    step(30);
    assert.equal(s.done, i);
  }
  assert.ok(won());
  assert.equal(s.errors, 0);
  const manual = round('troll-level');
  manual.r.down(...D.project(2.1, 0, -3.37));
  manual.press('ArrowLeft', 12);
  assert.ok(manual.s.x < 0 && manual.s.y > 0);
});

test('Tunnel Blitz remembers rapid presses between steps and cancels on reset', () => {
  const { r, s, step, press } = round('tunnel-blitz');
  r.down(740);
  r.key('ArrowRight');
  step(20);
  assert.ok(Math.abs(s.angle - Math.PI / 3) < 1e-6);
  r.down(120);
  r.reset();
  step(20);
  assert.ok(Math.abs(s.angle - Math.PI / 3) < 1e-6);
  press('ArrowLeft', 30);
  assert.ok(s.angle < -0.7, 'holding continues past the first facet');
});

test('Paint Tanks requires a driver to aim, and scores from directed fire', () => {
  const { s, press } = round('tank-splat');
  press('Space', 120);
  assert.ok(s.fired > 1);
  assert.equal(s.people[0].aim, Math.PI);
  assert.equal(s.done, 0);
  const duo = round('tank-splat', 1, 2);
  // Both drivers enter the corridor between the barricades.
  duo.press('KeyW', 10);
  duo.press('ArrowUp', 10);
  duo.step(22);
  duo.press('KeyD', 5);
  duo.press('Space');
  duo.step(65);
  assert.equal(duo.s.people[0].points, 1);
  assert.equal(duo.s.people[1].points, 0);
});

test('Snake Arena distinguishes drag steering, tap acceleration and keyboard steering', () => {
  for (const level of [1, 6]) {
    const start = round('snake-arena', level);
    start.press('Space', 120);
    assert.equal(start.s.life, 4, 'clear runway even with two seconds of boost');
  }
  const { s, p, r, step, press } = round('snake-arena');
  Object.assign(p, { active: true, held: true, touch: true });
  r.down(480, 270);
  r.move(645, 211);
  step(9);
  p.held = false;
  r.up();
  step();
  assert.ok(s.angle > 0 && !s.boosting && s.energy === 1);
  r.down(480, 115);
  r.up();
  step(5);
  assert.ok(s.boosting && s.energy < 1);
  press('ArrowLeft', 12);
  const heading = s.angle;
  step(21);
  assert.equal(s.angle, heading, 'old touch target does not override the keyboard');
  assert.equal(s.boosting, false, 'a tap only accelerates briefly');
  const energy = s.energy;
  step(5);
  assert.ok(s.energy > energy);
  assert.equal(s.life, 4);
});

test('Snake Arena keeps steering on the first contact while the second controls boost', () => {
  const { s, r, step } = round('snake-arena');
  r.touch('pointerdown', 9, 480, 270);
  r.touch('pointermove', 9, 760, 220);
  step(5);
  assert.ok(s.angle > 0 && !s.boosting);
  const angle = s.angle;
  r.touch('pointerdown', 12, 45, 480);
  r.touch('pointermove', 12, 64, 490);
  step(3);
  assert.ok(s.angle > angle && s.boosting);
  r.touch('pointercancel', 12);
  r.touch('pointermove', 9, 180, 222);
  step(6);
  assert.ok(s.angle < angle && !s.boosting);
  r.touch('pointerdown', 6, 245, 411);
  r.reset();
  r.touch('pointerup', 9);
  step(5);
  assert.equal(s.boosting, false);
});

test('Merge moves each tile at most once, restores score on undo and ignores cancelled gestures', () => {
  const { s, p, r, step, press } = round('merge-2048');
  s.board.fill(0);
  s.board.fill(2, 0, 4);
  const original = [...s.board];
  r.down();
  r.reset();
  r.up(p.sx + 120, p.sy);
  assert.equal(s.moves, 0);
  press('ArrowLeft');
  assert.deepEqual([...s.board.slice(0, 2)], [4, 4]);
  assert.equal(s.score, 8);
  assert.equal(r.resting(), false);
  step(30);
  assert.equal(r.resting(), true);
  press('KeyU');
  assert.deepEqual([...s.board], original);
  assert.equal(s.score, 0);
  assert.equal(s.moves, 0);
  assert.equal(s.undo, 2);
  assert.match(s.announcement, /فرص التراجع 2$/);
  Object.assign(p, { sx: 902, sy: 249 });
  r.down();
  r.up(p.sx, p.sy);
  assert.deepEqual([...s.board.slice(2, 4)], [4, 4]);
  press('KeyZ');
  assert.deepEqual([...s.board], original);
});

test('Word Garden offers a numbered and directional route in both writing directions', () => {
  for (const level of [1, 6]) {
    const { s, r, step, press } = round('word-garden', level);
    assert.match(s.announcement, /فراغ/);
    r.key('KeyQ', level === 1 ? 'q' : 'ض');
    press('Space');
    assert.equal(s.tries, 0);
    const forward = level === 1 ? 'ArrowLeft' : 'ArrowRight';
    press(forward);
    assert.equal(s.cursor, 0);
    const index = s.choices.indexOf(s.answer);
    for (let i = 0; i < index; i++) press(forward);
    assert.equal(s.cursor, index);
    press('Enter');
    assert.equal(s.done, 1);
    assert.match(s.announcement, /أحسنت/);
    step(50);
    assert.equal(s.cursor, -1);
    step(300);
    assert.match(s.announcement, /النحلة/);
    press((level === 1 ? 'Digit' : 'Numpad') + (1 + s.choices.indexOf(s.answer)));
    assert.equal(s.done, 2);
    assert.equal(s.tries, 2);
    assert.equal(s.errors, 0);
  }
});

test('each local racer stays in their own camera even a long way apart', (t) => {
  const shots = [];
  const render = renderer.render;
  t.mock.method(renderer, 'render', (scene, camera) => {
    render(scene, camera);
    shots.push([camera.aspect, ...D.project(0, 0.8, 0)]);
  });
  for (const slug of ['egg-rush', 'desk-karts']) {
    shots.length = 0;
    const race = round(slug, 1, 2);
    assert.equal(shots.length, 1, 'light mode can follow both starters in one view');
    for (const a of race.s.racers) {
      a.travel = a.i ? 190 : 35;
      a.x = 0;
    }
    shots.length = 0;
    race.draw();
    assert.equal(shots.length, 2);
    for (const [i, [aspect, x, y]] of shots.entries()) {
      assert.equal(aspect, 8 / 9);
      assert.ok(x > 480 * i && x < 480 * (i + 1) && y > 100 && y < 490, slug + ' camera ' + i);
    }
    assert.equal(splitView, false);
    assert.equal(viewX, 0);
    shots.length = 0;
    Object.assign(race.s.racers[0], { travel: 190, x: -1.4 });
    race.draw();
    assert.equal(shots.length, 2, 'an overtake should not switch cameras again');
    const overlap = round(slug, 1, 2);
    overlap.s.racers[0].x = overlap.s.racers[1].x;
    shots.length = 0;
    overlap.draw();
    assert.equal(shots.length, 2, 'racing in the same lane needs separate views');
    shots.length = 0;
    round(slug);
    assert.equal(shots.length, 1);
    assert.equal(shots[0][0], 16 / 9);
  }
});

test('a close finish is decided by crossing time even when both players finish in one frame', () => {
  for (const slug of ['egg-rush', 'desk-karts']) {
    for (const first of [0, 1]) {
      const race = round(slug, 1, 2);
      // The slower racer reaches the line first but travels a shorter distance beyond it.
      Object.assign(race.s.racers[first], { travel: 269.97, speed: 6 });
      Object.assign(race.s.racers[1 - first], { travel: 269.82, speed: 21 });
      race.step();
      assert.equal(race.caption(), 'فاز اللاعب ' + (first + 1) + '!', slug);
    }
    const tie = round(slug, 1, 2);
    for (const a of tie.s.racers) Object.assign(a, { travel: 269.9, speed: 10 });
    tie.step();
    assert.equal(tie.caption(), 'تعادل!', slug);
  }
});

test('a pickup belongs to the racer who collected it and the result shows the winner’s score', () => {
  for (const slug of ['egg-rush', 'desk-karts']) {
    for (const winner of [0, 1]) {
      const race = round(slug, 1, 2);
      const racer = race.s.racers[winner];
      Object.assign(racer, { x: 0, travel: 8.91, speed: 10 });
      race.step();
      assert.equal(racer.score, 5);
      assert.equal(race.s.racers[1 - winner].score, 0);
      racer.travel = 269.95;
      race.step();
      assert.equal(race.s.score, 275);
    }
  }
});

test('a touch lane change and slide do not jump, while a tap still jumps in Dino 3D', () => {
  const { s, r, p, step } = round('dino-3d');
  const a = s.racers[0];
  function gesture(x, y) {
    Object.assign(p, { sx: 480, sy: 270, x: 480 + x, y: 270 + y, active: true, touch: true });
    r.down(p.sx, p.sy, 0);
    step(2);
    r.up(p.x, p.y);
    step(15);
  }
  gesture(111, 4);
  assert.ok(a.x > 1 && a.lane === 1 && a.h === 0);
  gesture(0, 123);
  assert.ok(a.slide > 0 && a.h === 0);
  gesture(0, 0);
  assert.ok(a.h > 1 && a.slide === 0);
});

test('Zooom +1 keeps takeoff speed until landing and stops on the ground after release', () => {
  const { s, press, step, r } = round('zoom-plus-one');
  const a = s.racers[0];
  r.release('Space');
  assert.equal(a.vy, 0);
  press('Space', 61);
  const start = a.travel, speed = a.speed;
  step(40);
  assert.ok(a.h > 1);
  assert.equal(a.speed, speed);
  assert.ok(a.travel > start + 6);
  step(90);
  assert.equal(a.h, 0);
  assert.ok(a.speed < 0.1);
});

test('changing zoom during a press cancels the old drag and selection', () => {
  const { s, r, draw } = round('seek-zoom');
  const [x, y] = D.project(-0.935, 0.78, 0);
  r.down(x, y);
  r.wheel(-550);
  draw();
  r.move(x + 80, y);
  r.up(x + 80, y);
  assert.ok(s.zoom > 1);
  r.down(x, y);
  r.key('KeyZ');
  draw();
  r.up(x, y);
  assert.equal(s.zoom, 1);
  assert.equal(s.done + s.errors, 0);
});

test('Seek & Zoom selects accurately at both scales, skips empty places and finishes every board', (t) => {
  let order;
  const shuffle = Kit.shuffle;
  t.mock.method(Kit, 'shuffle', (pool) => (order = shuffle(pool)));
  for (let level = 1; level <= 6; level++) {
    const { s, r, draw, step, won } = round('seek-zoom', level);
    const rows = Math.ceil((14 + 2 * level) / 6), taken = new Set();
    const pos = (index) => D.project(((index % 6) - 2.5) * 1.87, 0.78, (Math.floor(index / 6) - (rows - 1) / 2) * 1.68);
    const tap = (x, y) => {
      r.down(x, y);
      r.up(x, y);
      step();
    };
    for (let i = 0; i < s.goal; i++) {
      const index = order.indexOf(s.target);
      assert.match(s.announcement, /المطلوب .+، المحدّد .+/);
      if (i % 3 !== 2) {
        if (i % 3 === 0) r.key('KeyH');
        tap(112, 438);
        assert.ok(s.zoom > 1);
        if (i % 3 === 1) r.key('KeyH');
        assert.ok(s.announcement.includes('الصف ' + (1 + Math.floor(index / 6)) + '، العمود ' + (1 + index % 6)));
        draw();
      }
      const [x, y] = pos(index);
      assert.ok(x > 202 && x < 920 && y > 70 && y < 510, 'target is clear of the clue and HUD');
      tap(x, y);
      assert.equal(s.done, i + 1);
      taken.add(index);
      if (won()) break;
      assert.equal(s.zoom, 1);
      assert.ok(!taken.has(s.cursor));
      draw();
      tap(...pos(index));
      assert.equal(s.done, i + 1);
      const count = 14 + 2 * level - taken.size, seen = new Set();
      for (let j = 0; j < count; j++) {
        r.key('ArrowRight');
        assert.ok(!taken.has(s.cursor));
        seen.add(s.cursor);
      }
      assert.equal(seen.size, count, 'every remaining toy is keyboard reachable');
      for (const key of ['ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowUp']) {
        r.key(key);
        assert.ok(!taken.has(s.cursor));
      }
    }
    assert.equal(s.errors, 0);
    assert.ok(won());
  }
});

test('map holds guide the drill while taps and cancelled map gestures spend no blast', () => {
  for (const [tipSize, scale] of [[18, 7.5], [32, 10]]) {
    const { r, s, p, step, draw } = round('block-world');
    s.tipSize = tipSize;
    draw();
    const x = 23 + 10.5 * scale - 6 * scale;
    const y = 515 - 10.5 * scale - 5 * scale;
    Object.assign(p, { x, y, sx: x, sy: y, held: true });
    r.down(x, y);
    r.up(x, y);
    assert.equal(s.blast, 0);
    r.down(x, y);
    step(35);
    assert.ok(s.x < 9 && s.z < 9);
    r.reset();
    const stopped = [s.x, s.z];
    step(30);
    assert.deepEqual([s.x, s.z], stopped);
    r.down(x, y);
    step(250);
    assert.equal(s.done, 1);
    assert.match(s.announcement, /1 من 3/);
    assert.ok(dist(s.x, s.z, 3, 4) < 0.1);
    assert.equal(s.blast, 0);
  }
});

test('Block World reserves blasts for taps and allows every gem and the gate to be reached', () => {
  for (let level = 1; level <= 6; level++) {
    const { s, p, r, step, press, won } = round('block-world', level);
    Object.assign(p, { held: true, sx: 795, sy: 270, x: 795, y: 270 });
    r.down(p.x, p.y);
    step(30);
    p.held = false;
    r.up(p.x, p.y);
    assert.ok(s.x > 9.5 && s.blast === 0);
    r.down(p.x, p.y);
    r.up(p.x, p.y);
    assert.ok(s.blast > 2 && s.broken > 10);
    const move = (key, target) => {
      const delta = target - s[key];
      const code = key === 'x' ? (delta > 0 ? 'ArrowRight' : 'ArrowLeft') : (delta > 0 ? 'ArrowDown' : 'ArrowUp');
      for (let i = 0; i < 460 && !won() && Math.abs(s[key] - target) > 0.1; i++) press(code);
    };
    const sites = [[3, 4], [14, 7], [10, 15], [16, 13], [5, 16], [7, 2], [2, 10], [12, 3]];
    for (let i = 0; i < level + 2; i++) {
      const [x, z] = sites[(level - 1 + i) % sites.length];
      move('x', x);
      move('z', z);
    }
    assert.equal(s.done, s.goal - 1);
    move('x', 9);
    move('z', 9);
    assert.ok(won() && s.time > 0);
  }
});

test('Steady Hand accepts a continuous drag to the lamp on every circuit', () => {
  for (let level = 1; level <= 6; level++) {
    const { s, p, r, step, draw, won } = round('steady-hand', level);
    const wave = x => Math.sin(x * (0.64 + 0.041 * level)) * (1.74 + level * 0.159) + 0.35 * Math.sin(2 * x);
    function target(x) { [p.x, p.y] = D.project(x, 0.46, wave(x)); }
    p.touch = p.held = true;
    target(-7);
    r.down(p.x, p.y);
    // Stop just short of the centre, as a finger on an actual screen would.
    for (let i = 1; i <= 140; i++) {
      target(-7 + i * 13.94 / 140);
      r.move(p.x, p.y);
      step(6);
      if (i % 20 === 0) draw();
    }
    assert.ok(won() && s.time > 0, 'level ' + level);
    assert.deepEqual([s.done, s.life, s.errors], [7, 5, 0]);
  }
});

test('Steady Hand precision stays on between drags until the player toggles it off', () => {
  const { s, r, press } = round('steady-hand');
  for (const slow of [true, false]) {
    r.down(850, 483);
    r.up();
    r.reset();
    assert.equal(s.precision, slow);
    assert.equal(s.announcement.includes('بطيئة'), slow);
    const start = s.x;
    press('ArrowRight', 6);
    assert.ok(Math.abs(s.x - start - (slow ? 0.165 : 0.418)) < 1e-6);
  }
});

test('lifting or cancelling a Steady Hand drag stops it, and drifting off returns to the last gem', () => {
  const { s, p, r, step, press } = round('steady-hand');
  for (const end of ['up', 'reset']) {
    p.touch = p.held = true;
    [p.x, p.y] = D.project(s.x, 0.46, s.z);
    r.down(p.x, p.y);
    p.x += 90;
    step(2);
    p.held = false;
    r[end]();
    const pos = [s.x, s.z];
    step(10);
    assert.deepEqual([s.x, s.z], pos);
  }
  for (let i = 0; i < 40 && !s.done; i++) press('ArrowRight');
  assert.deepEqual([s.done, s.errors], [1, 0]);
  for (let i = 0; i < 60 && !s.errors; i++) press('ArrowDown');
  assert.deepEqual([s.life, s.x], [4, -5]);
});

test('fishing taps use their own side even when the right player casts first', () => {
  const { r, s, step } = round('lucky-lake', 1, 2);
  const [a, b] = s.rods;
  const tap = (id, x) => {
    const pos = D.project(x, 0.16, -0.23);
    r.touch('pointerdown', id, ...pos);
    r.touch('pointerup', id, ...pos);
  };
  r.touch('pointerdown', 9, ...D.project(5, 0.16, -0.23));
  tap(3, 4);
  r.touch('lostpointercapture', 9);
  tap(6, -5);
  assert.ok(Math.abs(a.x + 5) < 0.01 && Math.abs(b.x - 5) < 0.01);
  step(62);
  assert.ok(a.bite && b.bite && a.index !== b.index);
  assert.match(s.announcement, /اللاعب 1.*اسحب.*اللاعب 2.*اسحب/);
  tap(5, 1);
  assert.ok(a.bite && b.points === 1);
  tap(7, -1);
  assert.equal(s.status, '1 - 1');
});

test('Lucky Lake releases early and missed casts, then accepts a catch at an empty spot', () => {
  for (let level = 1; level <= 6; level++) {
    const { s, r, step, press, won } = round('lucky-lake', level);
    const a = s.rods[0];
    press('ArrowRight', 105);
    press('ArrowUp', 40);
    press('Space');
    press('Space');
    assert.deepEqual([a.bite, a.t, a.index, s.done], [0, 0, -1, 0]);
    press('Space');
    step(580);
    assert.deepEqual([a.bite, a.t, a.index, s.errors], [0, 0, -1, 1]);
    for (let i = 0; i < s.goal; i++) {
      r.key('Space');
      for (let j = 0; j < 395 && !a.bite; j++) step();
      assert.ok(a.bite && a.index >= 0, 'the fish reaches the hook');
      press('Space');
      assert.equal(a.index, -1);
    }
    assert.ok(won() && s.time > 0);
  }
});

test('two players casting on the same spot reserve different fish and release them independently', () => {
  const { r, s, step, press, caption } = round('lucky-lake', 1, 2);
  const [a, b] = s.rods;
  press('KeyD', 60);
  assert.ok(Math.abs(a.x - b.x) < 0.001);
  r.key('Space');
  r.key('Enter');
  for (let i = 0; i < 140 && (a.index < 0 || b.index < 0); i++) step();
  assert.ok(a.index >= 0 && b.index >= 0 && a.index !== b.index);
  const second = b.index;
  r.key('Space');
  assert.equal(b.index, second);
  for (let catchNumber = 1; catchNumber <= 5; catchNumber++) {
    if (!b.t) r.key('Enter');
    for (let i = 0; i < 395 && !b.bite; i++) step();
    assert.ok(b.bite);
    press('Enter');
    assert.equal(b.points, catchNumber);
  }
  assert.equal(caption(), 'فاز اللاعب 2!');
});

test('Beat Dash rewards a tap exactly one beat before every spike at all six tempos', () => {
  for (let level = 1; level <= 6; level++) {
    const { s, step, press, r, won } = round('beat-dash', level);
    for (let i = 0; i < s.goal; i++) {
      const cue = 10 + i * 10 + Math.floor(i / 4) * 5;
      for (let j = 0; j < 130 && s.distance < cue; j++) step();
      assert.ok(s.distance >= cue);
      if (i % 2) r.down();
      else press('Space');
    }
    step(55);
    assert.ok(won());
    assert.deepEqual([s.life, s.jumps, s.score], [4, s.goal, s.goal * 25]);
    const idle = round('beat-dash', level);
    idle.step(450);
    assert.equal(idle.won(), false);
  }
});

for (const slug of ['rail-rush', 'dino-3d']) test(slug + ' keeps every pickup reachable during consecutive two-lane switches', () => {
  for (let level = 1; level <= 6; level++) {
    const pick = Kit.pick;
    const route = [0];
    // Force the longest possible consecutive lane changes.
    Kit.pick = list => {
      if (list.length === 3) return 0;
      if (list.length !== 2) return pick(list);
      const lane = list[route.length % 2];
      route.push(lane);
      return lane;
    };
    let game;
    try { game = round(slug, level); } finally { Kit.pick = pick; }
    const { s, step, r, won } = game;
    const a = s.racers[0];
    for (const [i, lane] of route.entries()) {
      for (let j = 0; j < 2 && a.lane !== lane; j++) r.key(a.lane < lane ? 'ArrowRight' : 'ArrowLeft');
      assert.equal(a.lane, lane);
      const end = 13 + (17 - level) * i;
      for (let j = 0; j < 160 && a.travel < end && won() === undefined; j++) step();
      assert.ok(a.travel >= end || won());
      if (slug === 'rail-rush' && i === 2) assert.ok(a.boost > 2.8 && a.energy === 0, 'nine coins on level ' + level);
      if (slug === 'dino-3d' && i === 1) assert.ok(a.boost > 2.3 && a.energy === 0, 'six eggs on level ' + level);
    }
    step(180);
    assert.ok(won() && s.life === 4, 'level ' + level);
    assert.equal(s.score, 235 + 35 * level + 15 * route.length, 'three pickups per row on level ' + level);
  }
});

test('Block Burst hints prefer a clear, survive hover and require a separate confirmation', () => {
  const { s, r, draw } = round('block-burst');
  s.hand[0] = { name: 'مربعان أفقيان', shape: [[0, 0], [1, 0]], w: 2, h: 1, color: 1 };
  s.hand[1] = s.hand[2] = null;
  s.grid.fill(1, 56, 62);
  const right = D.project(1.5, 0.46, 3.5);
  for (let i = 0; i < 2; i++) {
    r.down(724, 72);
    r.up(724, 72);
    r.move(350, 220);
    assert.deepEqual([s.cursor.x, s.cursor.y, s.moves], [6, 7, 0]);
    assert.match(s.announcement, /الصف 8، العمود 7/);
    draw();
  }
  r.down(...right);
  r.reset();
  r.up(...right);
  assert.equal(s.moves, 0);
  r.down(724, 72);
  r.up(724, 72);
  r.down(...right);
  r.up(...right);
  assert.deepEqual([s.moves, s.done, s.grid.filter(Boolean).length], [1, 1, 0]);
});

test('Block Burst previews an occupied cell, cancels a drag and scores intersecting lines once each', () => {
  const g = round('block-burst'), { s, r } = g;
  const cell = (x, y) => D.project(x - 5.5, 0.39, y - 3.5);
  r.down(...cell(2, 3));
  assert.equal(s.moves, 0);
  r.reset();
  r.up(...cell(2, 3));
  assert.equal(s.moves, 0);
  s.hand[1] = { shape: [[0, 0]], w: 1, h: 1, color: 3 };
  for (let i = 1; i < 8; i++) s.grid[i] = s.grid[i * 8] = 1;
  g.press('Digit2');
  r.down(...cell(1, 0));
  r.up(...cell(1, 0));
  assert.equal(s.moves, 0);
  g.press('KeyH');
  assert.deepEqual([s.cursor.x, s.cursor.y, s.cursor.visible], [0, 0, true]);
  g.draw();
  g.press('Enter');
  assert.equal(s.moves, 1);
  assert.equal(s.done, 2);
  assert.equal(s.grid.filter(Boolean).length, 0);
  assert.equal(s.cursor.visible, false);
  assert.equal(s.hand[1], null);
  g.press('ArrowRight');
  g.press('Space');
  assert.equal(s.moves, 2);
});

test('Block Burst clamps each shape to the board and never suggests an impossible cell', () => {
  for (let level = 1; level <= 6; level++) {
    const g = round('block-burst', level);
    for (let i = 0; i < 3; i++) {
      g.press('Digit' + (i + 1));
      for (let j = 0; j < 8; j++) {
        g.press('ArrowRight');
        g.press('ArrowDown');
      }
      const { cursor, hand } = g.s;
      assert.equal(cursor.x + hand[i].w, 8);
      assert.equal(cursor.y + hand[i].h, 8);
    }
    g.press('KeyH');
    g.press('Space');
    assert.equal(g.s.moves, 1);
    assert.equal(g.s.grid.length, 64);
  }
});

test('Chaos Island separates tap, drag, cancellation and local two-player jump controls', () => {
  const g = round('chaos-island', 6), { s, p, r } = g;
  p.held = p.active = true;
  r.down(p.sx, p.sy);
  p.x += 200;
  r.move(p.x, p.y);
  g.step(24);
  assert.ok(s.people[0].x > 1);
  r.up();
  assert.equal(s.jumps, 0);
  r.down(400, 280);
  r.reset();
  r.up();
  assert.equal(s.jumps, 0);
  p.held = false;
  r.down(400, 280);
  r.up();
  assert.equal(s.jumps, 1);
  const duo = round('chaos-island', 1, 2);
  duo.press('Enter', 12);
  assert.ok(duo.s.people[1].y > 0 && !duo.s.people[0].y);
  duo.press('Space', 6);
  assert.ok(duo.s.people.every(a => a.y > 0));
});

test('Chaos Island holds drag ownership across the midpoint and releases cancelled or paused fingers', () => {
  const { r, s, step } = round('chaos-island', 1, 2);
  const [left, right] = s.people;
  r.touch('pointerdown', 9, 400, 320);
  r.touch('pointerdown', 4, 600, 330);
  r.touch('pointermove', 9, 540, 320);
  r.touch('pointermove', 4, 420, 330);
  step(10);
  assert.ok(left.vx > 4 && right.vx < -4);
  r.touch('lostpointercapture', 9, 0, 0);
  step(18);
  assert.ok(left.vx < 0.2 && right.vx < -4);
  r.touch('pointercancel', 4, 420, 330);
  r.touch('pointerdown', 5, 620, 350);
  r.touch('pointermove', 5, 820, 350);
  step(10);
  assert.ok(right.vx > 4);
  r.reset();
  step(18);
  assert.ok(right.vx < 0.2);
  assert.equal(s.jumps, 0);
});

test('Chaos Island warning gives enough time to jump through the first impact at every pace', () => {
  for (let level = 1; level <= 6; level++) {
    const g = round('chaos-island', level);
    for (let frames = 0; frames < 110 && !g.s.meteors[0]?.warned; frames++) g.step();
    const m = g.s.meteors[0];
    assert.ok(m.warned && m.t > 0.5);
    g.step(7);
    g.press('Space', 28);
    assert.ok(m.hit);
    assert.equal(g.s.errors, 0);
    assert.equal(g.s.score, 10);
  }
});

test('Splat Strike jumps and arms separately, then consumes exactly one balloon per cooldown', () => {
  const g = round('splat-strike'), { s, r, p } = g;
  const tap = (x, y) => {
    p.active = p.touch = p.held = true;
    r.down(p.x = x, p.y = y);
    g.step(2);
    p.held = false;
    r.up();
  };
  tap(880, 476);
  assert.ok(s.h > 0);
  tap(105, 473);
  assert.ok(s.armed);
  assert.equal(s.fired, 0);
  g.draw();
  const a = s.bots[0];
  tap(...D.project(a.x, 1, a.z));
  assert.ok(s.shots[0].big && s.bomb > 2 && !s.armed);
  g.step(36);
  assert.ok(s.done >= 1);
  g.press('KeyG');
  assert.equal(s.fired, 1);
  g.press('KeyF');
  assert.equal(s.fired, 2);
  g.step(180);
  assert.equal(s.bomb, 0);
  tap(105, 473);
  r.reset();
  assert.equal(s.armed, false);
});

test('Ball Storm serves from the final preview and never serves after a cancelled touch', () => {
  const g = round('ball-storm'), { s, r, p } = g;
  p.touch = true;
  const start = D.project(-3, 0.31, 4), finish = D.project(3, 0.31, 4);
  r.down(...start);
  r.move(...finish);
  assert.equal(s.launches, 0);
  r.reset();
  r.up(...finish);
  assert.equal(s.balls.length, 0);
  r.down(...start);
  r.up(...finish);
  assert.ok(Math.abs(s.x - 3) < 1e-5);
  assert.equal(s.balls[0].x, s.x);
  assert.ok(s.balls[0].vx < 0);
  s.charge = 5;
  r.down(480, 504);
  r.up(480, 504);
  assert.equal(s.charge, 0);
  assert.equal(s.balls.length, 3);
  assert.ok(Math.abs(s.x - 3) < 1e-5);
});

test('Ball Storm returns from the actual intercept when paddle and side wall meet in one step', () => {
  const { s, r, draw } = round('ball-storm');
  s.x = 5.42;
  s.balls.push({ x: 6.74, z: 3.89, vx: 6, vz: 6 });
  draw();
  r.step(1 / 60);
  const b = s.balls[0], speed = 3.92 * (6.77 - s.x);
  assert.ok(b.vz < 0 && b.z < 3.92);
  assert.ok(Math.abs(b.vx + speed) < 1e-8);
  assert.ok(Math.abs(b.x - (2 * 6.78 - 6.77 - speed * (1 / 60 - 0.005))) < 1e-8);
});

test('Ball Storm handles a fast side impact, reflected walls and one loss for the final group', () => {
  const { s, r } = round('ball-storm', 6);
  s.bricks.splice(0, s.bricks.length, { x: 0, z: -3 }, { x: -4, z: -4 });
  s.balls.push({ x: -1.01, z: -3, vx: 8.4, vz: 0 });
  r.step(0.05);
  assert.ok(s.balls[0].vx < 0);
  assert.equal(s.charge, 1);
  assert.equal(s.bricks.length, 1);
  Object.assign(s.balls[0], { x: 6.74, z: 0, vx: 8.4 });
  r.step(0.05);
  assert.ok(s.balls[0].x < 6.78 && s.balls[0].vx < 0);
  s.charge = 5;
  r.key('Space');
  for (const b of s.balls) Object.assign(b, { z: 5.75, vz: 8 });
  r.step(0.05);
  assert.equal(s.balls.length, 0);
  assert.equal(s.life, 3);
  assert.equal(s.errors, 1);
});

test('Chaos Island allows repeated warning jumps on the fastest stage and clears queued input on pause', () => {
  const g = round('chaos-island', 6);
  g.s.pace = 1.5;
  let last;
  for (let frame = 0; frame < 900; frame++) {
    const m = g.s.meteors.find(m => m.warned && !m.hit);
    if (m && m !== last) {
      last = m;
      g.press('Space');
    } else g.step();
  }
  assert.ok(g.s.people[0].points >= 14);
  assert.equal(g.s.errors, 0);
  for (const pause of [true, false]) {
    const test = round('chaos-island');
    test.press('Space', 46);
    test.press('Space');
    assert.equal(test.s.jumps, 1);
    if (pause) test.r.reset();
    test.step(8);
    assert.equal(test.s.jumps, pause ? 1 : 2);
  }
});

test('board controls stay in their row and address all 25 tiles on the last stage', () => {
  const { s, r, press, step } = round('tic-tac-toe', 6, 2);
  assert.match(s.announcement, /اجمع 4/);
  for (let i = 0; i < 5; i++) press('ArrowRight');
  assert.equal(s.cursor, 4);
  for (let i = 0; i < 5; i++) press('ArrowDown');
  press('Enter');
  assert.equal(s.board[24], 1);
  assert.match(s.announcement, /إكس في الصف 5، العمود 5 من اليسار.*دور أو/);
  press('Space');
  assert.match(s.announcement, /مشغول/);
  assert.equal(s.moves, 1, 'playing on an occupied tile leaves the turn intact');
  r.down(...D.project(-2.4, 0.55, -2.4));
  assert.equal(s.board[0], 2);
  for (const i of [21, 5, 22, 11, 23]) {
    const hit = D.project((i % 5 - 2) * 1.2, 0.55, (Math.floor(i / 5) - 2) * 1.2);
    r.move(...hit);
    assert.equal(s.cursor, i);
    r.down(...hit);
  }
  assert.equal(s.wins[1], 1);
  step(74);
  assert.ok(s.board.every(v => !v));
  assert.equal(s.turn, 2);
});

test('the market announces the order, keyboard selection and next customer', () => {
  const { s, press } = round('critter-mart');
  const key = s.order + 1;
  assert.ok(s.announcement.endsWith('رقم ' + key));
  press('ArrowLeft');
  assert.match(s.announcement, /الطبق 5، عنب/);
  press('Numpad' + key);
  assert.equal(s.done, 1);
  assert.match(s.announcement, /الطلب 2 من 10/);
});

test('the market accepts the numeric labels, rejects gaps outside the counter and serves once per tap', () => {
  const { s, r, step, press } = round('critter-mart');
  const centre = i => D.project((i - 2) * 2.36, 1, 2.55);
  r.down(480, 151);
  r.down(5, 496);
  assert.equal(s.actions, 0);
  for (let i = 0; i < 5; i++) {
    s.order = i;
    r.down(centre(i)[0], 496);
    r.down(...centre(i));
    assert.equal(s.actions, i + 1);
    assert.equal(s.done, i + 1);
    step(25);
  }
  press('ArrowRight');
  assert.equal(s.cursor, 0);
  s.order = 2;
  press('Enter');
  assert.equal(s.errors, 1);
  step(32);
  press('Digit3');
  assert.equal(s.done, 6);
});

test('dragging a duck steers without planting, and cancelling a gesture leaves both actions idle', () => {
  const { s, p, r, step, press } = round('balloon-blast');
  const a = s.people[0];
  press('KeyE');
  assert.equal(s.placed, 0, 'a kick without a nearby balloon never plants one');
  Object.assign(p, { held: true, active: true, sx: 480, sy: 270, x: 480, y: 270 });
  r.down(p.sx, p.sy);
  r.up();
  assert.equal(s.placed, 1);
  r.down(88, 494);
  assert.equal(s.kicks, 1);
  r.down(p.sx, p.sy);
  [p.x, p.y] = D.project(0, 0, -3.55);
  r.move(p.x, p.y);
  step(54);
  assert.ok(a.z < -2, 'dragged out of the splash');
  p.held = false;
  r.up();
  r.down(480, 270);
  r.reset();
  r.up();
  step(52);
  assert.equal(s.placed, 1);
  assert.equal(s.done, 2);
  assert.equal(s.life, 4);
  r.down(875, 494);
  assert.equal(s.placed, 2);
});
test('a second duck can kick with the right shift key', () => {
  const { s, press, step } = round('balloon-blast', 1, 2);
  press('Enter');
  press('ShiftRight');
  assert.equal(s.kicks, 1);
  assert.equal(s.placed, 1);
  step(101);
  assert.equal(s.people[0].points, 0);
  assert.ok(s.people[1].points > 0);
});

test('both ducks keep their own drag across the centre, kick independently and clear on pause', () => {
  const { r, s, step, draw } = round('balloon-blast', 1, 2);
  assert.ok(r.resting());
  r.touch('pointerdown', 9, 611, 215);
  r.touch('pointermove', 9, 700, 215);
  r.touch('pointermove', 9, 611, 215);
  assert.ok(!r.resting(), 'the second thumbstick is visible even back at its anchor');
  r.touch('pointerup', 9, 611, 215);
  assert.ok(r.resting());
  r.touch('pointerdown', 7, 405, 251);
  r.touch('pointerdown', 4, 555, 301);
  r.touch('pointermove', 7, 553, 251);
  r.touch('pointermove', 4, 391, 301);
  step(11);
  assert.ok(!r.resting());
  assert.ok(s.people[0].x > -1.45 && s.people[1].x < 1.45);
  for (const [id, x] of [[1, 83], [2, 880], [3, 237], [6, 723]]) {
    r.touch('pointerdown', id, x, 485);
    r.touch('pointerup', id, x, 485);
  }
  assert.equal(s.placed, 2);
  assert.equal(s.kicks, 2);
  r.touch('pointercancel', 4, 393, 301);
  r.reset();
  r.touch('pointerup', 7, 405, 251);
  step(152);
  draw();
  assert.ok(r.resting());
  assert.equal(s.placed, 2);
  step(150);
  assert.ok(!r.resting(), 'the initial hint must clear');
  draw();
  assert.ok(r.resting());
});

test('concurrent sandwich drops can finish in a tie, and the next ingredient starts on its rail', () => {
  const { r, s, step, draw, caption } = round('sandwich-tower', 1, 2);
  for (let i = 0; i < s.goal; i++) {
    for (const t of s.towers) t.dx = 0;
    draw();
    r.touch('pointerdown', 8, 725);
    r.touch('pointerdown', 5, 225);
    r.touch('pointermove', 8, 200);
    assert.equal(s.drops, 2 * (i + 1));
    for (let k = 0; k < 60 && s.towers[0].fall; k++) step();
    draw();
    for (const t of s.towers) {
      assert.equal(t.parts.length, i + 2);
      if (i + 1 < s.goal) assert.equal(t.shown, Math.sin(s.elapsed * s.pace * 2.12) * 2.52);
    }
  }
  assert.equal(caption(), 'تعادل!');
});

test('touch drops the correct player’s sandwich layer, with one drop per flight', () => {
  const { r, s, draw, step } = round('sandwich-tower', 1, 2);
  const [left, right] = s.towers;
  r.down(725, 185);
  r.down(722, 338);
  assert.ok(right.fall && !left.fall);
  assert.equal(s.drops, 1);
  step(2);
  r.down(224, 203);
  assert.ok(left.fall && right.fall);
  assert.equal(s.drops, 2);
  step(40);
  draw();
  assert.equal(left.parts.length, 2);
  assert.equal(right.parts.length, 2);
});

test('sky culling respects the far corners, cached floors, transformed rooms and separate views', t => {
  const backgrounds = [];
  t.mock.method(renderer, 'render', scene => backgrounds.push(!!scene.background));
  function view(x = 0) { D.eye(x, 11, 8, x, 0, 0, 46); }
  function ground() { D.floor('school'); }
  for (const x of [0, 0, 48, 48]) {
    D.begin('school');
    view(x);
    D.scenery('test-floor', ground);
    D.end();
  }
  D.begin('school');
  D.eye(0, 4, 7, 0, 4, 0, 50);
  ground();
  D.end();
  D.begin('school');
  view();
  D.group(60, 0, 0, 1, 0, 0, 0, ground);
  D.end();
  D.begin('school');
  D.split(i => {
    view(i * 49);
    ground();
  });
  D.end();
  assert.deepEqual(backgrounds, [false, false, true, true, true, true, false, true]);
});

test('a sandwich falls from the displayed position even after several simulation ticks', () => {
  const { s, step, press } = round('sandwich-tower', 6);
  const [tower] = s.towers;
  step(19);
  assert.ok(tower.dx > 1.35);
  press('Space');
  assert.equal(tower.dx, 0);
  step(40);
  assert.equal(s.done, 1);
  assert.equal(s.life, 4);
});

test('a held arrow builds a continuous bridge and releasing stops the pencil', () => {
  const { s, r, draw, press, step, won } = round('magic-crayon');
  assert.equal(r.resting(), true);
  press('ArrowRight', 10);
  assert.equal(r.resting(), false);
  draw();
  step(70);
  assert.equal(r.resting(), true);
  assert.match(s.announcement, /الخطوة 1$/);
  press('KeyZ');
  assert.equal(s.strokes, 0);
  press('ArrowRight', 165);
  assert.equal(s.strokes, 1);
  assert.match(s.announcement, /الضفة الأخرى/);
  draw();
  assert.equal(r.resting(), true);
  press('Space');
  assert.equal(r.resting(), false);
  step(260);
  assert.equal(won(), true);
});

test('the keyboard bridge supports undo, clear, stopping to draw, and resuming without losing a life', () => {
  const { s, press, step, won } = round('magic-crayon');
  press('ArrowUp');
  press('KeyZ');
  assert.equal(s.strokes, 0);
  press('ArrowDown');
  press('KeyC');
  assert.equal(s.strokes, 0);
  for (let i = 0; i < 10; i++) press('ArrowRight');
  press('Space', 70);
  press('Space');
  const stopped = s.x;
  assert.ok(stopped > -3 && stopped < 0);
  press('ArrowUp');
  press('KeyZ');
  for (let i = 0; i < 10; i++) press('ArrowRight');
  step(60);
  assert.equal(s.x, stopped);
  assert.equal(s.strokes, 1);
  press('Enter', 220);
  assert.equal(won(), true);
  assert.equal(s.life, 5);
});

test('leading the bucket by one second and releasing sends a single volley on each stage', () => {
  for (let level = 1; level <= 6; level++) {
    const { s, r, step, won } = round('cannon-buckets', level);
    for (let shot = 1; shot <= 18 && won() === undefined; shot++) {
      const target = Math.sin((s.elapsed + 1) * 0.74) * (0.54 + 0.44 * level);
      const point = D.project(target, 1.32, -4.08);
      r.down(80, 370);
      r.move(...point);
      assert.equal(s.shots, shot - 1);
      r.up(...point);
      assert.equal(s.shots, shot);
      step(37);
    }
    assert.equal(won(), true, 'stage ' + level);
    assert.equal(s.done, s.goal);
    assert.equal(s.life, 7);
    assert.ok(s.shots * 3 < s.goal, 'hoop multiplied the catch');
  }
});

test('the waiting table sleeps and either side can launch immediately after a drain', () => {
  const { s, r, step } = round('frog-pinball');
  assert.equal(r.resting(), true);
  r.touch('pointerdown', 7, 830);
  r.touch('pointerdown', 1, 140);
  assert.equal(s.flips, 2);
  assert.equal(r.resting(), false);
  s.z = 5.5;
  step();
  assert.ok(r.resting() && s.life === 3);
  assert.match(s.announcement, /المتبقية 3/);
  r.touch('pointerdown', 8, 140);
  assert.ok(s.rolling && s.flips === 3);
});

test('timing the flipper on the descending side returns balls and clears the pinball stages', () => {
  for (let level = 1; level <= 6; level++) {
    const { s, r, step, won } = round('frog-pinball', level);
    let previous = s.z, ready = 0;
    for (let frame = 0; frame < 3000 && won() === undefined; frame++) {
      if (!s.rolling) r.key('Space');
      else if (s.z > 2.3 && s.z > previous && frame >= ready) {
        r.key(s.x > 0 ? 'ArrowRight' : 'ArrowLeft');
        ready = frame + 12;
      }
      previous = s.z;
      step();
    }
    assert.equal(won(), true, 'stage ' + level);
    assert.equal(s.done, s.goal);
    assert.ok(s.returns > 0 && s.returns <= s.flips);
  }
});

test('a stationary blast updates the cached terrain without moving the drill', () => {
  const { s, press, step, draw } = round('block-world');
  const initial = frame.instances;
  draw();
  assert.equal(frame.instances, initial);
  press('Space');
  step(45);
  draw();
  assert.equal(s.x, 9);
  assert.equal(s.z, 9);
  assert.ok(s.broken > 0);
  assert.ok(frame.instances < initial, 'the removed columns must disappear even while the camera is still');
  const after = frame.instances;
  draw();
  assert.equal(frame.instances, after);
});

test('a long crayon scribble stays within the mesh pool and can be cleared for a fresh bridge', () => {
  const { s, r, p, draw, press, won } = round('magic-crayon', 6);
  p.held = true;
  for (let row = 0; row < 20; row++) {
    const z = row * 0.2 - 2;
    r.down(...D.project(-5, 0, z), 0);
    for (let i = 1; i <= 70; i++) r.move(...D.project(-5 + 0.15 * i, 0, z + i % 2 * 0.16));
    r.up();
  }
  p.held = false;
  draw();
  assert.ok(s.strokes > 0 && s.strokes < 20, 'stop accepting new lines once the point budget is full');
  press('KeyC');
  draw();
  assert.equal(s.strokes, 0);
  press('ArrowRight');
  assert.equal(s.strokes, 1);
  assert.equal(won(), undefined);
});

test('steering from the initial contact reaches every glider gate on every course', () => {
  for (let level = 1; level <= 6; level++) {
    const { r, s, p, step, won } = round('paper-glider', level);
    p.held = true;
    r.down(p.sx, p.sy);
    for (let i = 0; i < 300 && won() === undefined; i++) {
      p.x = p.sx + 94 * clamp(1.28 * (s.next.x - s.x), -1, 1);
      p.y = p.sy - 82 * clamp(1.4 * (s.next.y - s.y), -1, 1);
      step(6);
    }
    assert.equal(won(), true);
    assert.equal(s.passed, s.goal);
    assert.equal(s.errors, 0);
  }
});

test('the displayed pancake target accounts for plate motion and the height of the stack', () => {
  for (let level = 1; level <= 6; level++) {
    const { r, s, step, draw, won } = round('pancake-flip', level);
    for (let j = 0; j < s.goal; j++) {
      r.key('Space');
      for (let i = 0; i < 60 && s.power < (s.low + s.high) / 2; i++) step(2);
      assert.ok(s.low >= 0 && s.low < s.power && s.power < s.high && s.high <= 1);
      draw();
      const shown = s.power;
      step(3);
      r.release('Space');
      assert.equal(s.power, shown, 'a late render cannot change the selected power');
      step(72);
      assert.equal(s.done, j + 1);
    }
    assert.equal(won(), true);
    assert.equal(s.flips, s.goal);
  }
});

test('reflecting a telegraphed wave can clear all six magnet challenges without taking a hit', () => {
  for (let level = 1; level <= 6; level++) {
    const { r, s, step, won } = round('magnet-mayhem', level);
    for (let i = 0; i < 2400 && won() === undefined; i++) {
      if (s.warning > 0 && s.warning < 0.24 && !s.people[0].cool) r.key('Space');
      step();
    }
    assert.equal(won(), true);
    assert.equal(s.errors, 0);
    assert.equal(s.hits, s.goal);
  }
});

test('both local magnet players can score exactly one point per fall', () => {
  const { s, press, step } = round('magnet-mayhem', 1, 2);
  const [left, right] = s.people;
  press('KeyD', 30);
  press('Space', 70);
  assert.deepEqual([left.points, right.points], [1, 0]);
  press('ArrowLeft', 30);
  press('Enter', 70);
  step(120);
  assert.deepEqual([left.points, right.points], [1, 1]);
  assert.equal(s.hits, 2);
});

test('steering and boost can start or end independently and a pause clears both', () => {
  for (const boostFirst of [true, false]) {
    const { s, r, step } = round('paper-glider');
    const start = () => r.touch('pointerdown', 6, 836, 460);
    if (boostFirst) start();
    r.touch('pointerdown', 1, 321, 241);
    r.touch('pointermove', 1, 401, 210);
    if (!boostFirst) start();
    step(15);
    assert.ok(s.x > 0.6 && s.y > 3.85 && s.boosting && s.fuel < 1);
    const x = s.x, fuel = s.fuel;
    if (boostFirst) {
      r.touch('lostpointercapture', 6);
      step(13);
      assert.ok(s.x > x + 0.9 && !s.boosting && s.fuel === fuel);
    } else {
      r.touch('pointerup', 1);
      step(13);
      assert.ok(s.x < x + 0.7 && s.boosting && s.fuel < fuel);
    }
    r.reset();
    step(1);
    assert.equal(s.boosting, false);
  }
});

test('a jelly dash keeps the heading of the drag and ignores a late finger release', () => {
  const { s, r, step } = round('blob-battle');
  r.touch('pointerdown', 0, 480, 240);
  r.touch('pointermove', 0, 680, 270);
  r.touch('pointerdown', 5, 830, 462);
  r.touch('pointerup', 5, 830, 462);
  step(12);
  assert.ok(s.x > 2.6 && Math.abs(s.z) < 0.2 && s.dashes === 1);
  r.touch('pointermove', 0, 210, 270);
  step(40);
  assert.ok(s.x < 0);
  r.touch('lostpointercapture', 0);
  const x = s.x;
  step(60);
  r.touch('pointerup', 0, 480, 240);
  assert.equal(s.x, x);
  assert.equal(s.dashes, 1);
});

test('jelly dashes maintain their heading, recharge and cannot collect the same candy twice', () => {
  const { s, r, press, step } = round('blob-battle');
  const candy = s.sweets[0];
  candy.x = 1.9;
  candy.z = 0;
  press('ArrowRight', 2);
  r.key('Space');
  press('ArrowLeft', 10);
  assert.ok(s.x > 2.5 && Math.abs(s.z) < 0.01);
  assert.ok(candy.wait > 0 && s.size > 1.46);
  const delay = candy.wait;
  press('Space', 4);
  assert.ok(candy.wait < delay);
  assert.equal(s.dashes, 1);
  step(92);
  press('Space');
  assert.equal(s.dashes, 2);
});

test('arena duels keep each touch on its original side, limit speed and release on cancel or reset', () => {
  for (const slug of ['crab-volley', 'magnet-mayhem']) {
    const { r, s, step } = round(slug, 1, 2);
    const [a, b] = s.team || s.people;
    const initial = a.x;
    r.touch('pointerdown', 7, 390, 270);
    r.touch('pointerdown', 3, 570, 270);
    r.touch('pointermove', 7, 610, 270);
    r.touch('pointermove', 3, 350, 270);
    step(8);
    assert.ok(a.x > initial && a.x < initial + 0.81);
    assert.ok(Math.abs(a.x + b.x) < 1e-6);
    r.touch('lostpointercapture', 7, 610, 270);
    r.touch('pointercancel', 3, 350, 270);
    r.touch('pointerdown', 1, 200, 240);
    r.touch('pointerdown', 2, 760, 240);
    r.reset();
    r.touch('pointerup', 1, 200, 240);
    r.touch('pointerup', 2, 760, 240);
    assert.equal(s.flips ?? s.rings, 0);
    r.touch('pointerdown', 4, 740, 200);
    r.touch('pointerup', 4, 740, 200);
    assert.ok(b.vy || b.cool);
    assert.ok(!a.vy && !a.cool);
  }
});

test('a shared kitchen rally credits both players and names the winner', () => {
  for (const player of [0, 1]) {
    const { s, step, caption, won } = round('recess-kitchen', 1, 2);
    for (let i = 0; i < 5; i++) {
      s.ball.x = player ? -4 : 4;
      s.ball.y = 0.3;
      step();
    }
    assert.equal(won(), true);
    assert.equal(s.errors, 0);
    assert.equal(s.score, 250);
    assert.equal(s.team[player].points, 5);
    assert.equal(caption(), 'فاز اللاعب ' + (player + 1) + '!');
  }
});

test('rallies commit one swing at takeoff and give each player their own side of the screen', () => {
  for (const game of ['recess-kitchen', 'crab-volley']) {
    const { r, s, step } = round(game, 1, 2);
    r.down(740, 400);
    step(8);
    assert.ok(s.team[1].y > 0 && !s.team[0].y);
    const swing = s.team[1].swing;
    r.key('Enter');
    assert.equal(s.team[1].swing, swing);
    r.down(220, 400);
    step();
    assert.ok(s.team[0].y > 0);
    assert.equal(s.flips, 2);
  }
});

test('a descending serve can be driven into the opposite court in both rally games on all stages', () => {
  for (const game of ['recess-kitchen', 'crab-volley']) {
    for (let level = 1; level <= 6; level++) {
      const { s, press, step } = round(game, level);
      for (let i = 0; i < 120 && s.ball.y > 3.12; i++) step();
      press('Space', 19);
      assert.equal(s.smashes, 1);
      assert.equal(s.returns, 1);
      assert.ok(s.ball.vx > 0);
      for (let i = 0; i < 120 && !s.team[0].points; i++) {
        assert.ok(Math.abs(s.ball.x) < 7.54, 'the ball stays in bounds');
        step();
      }
      assert.equal(s.team[0].points, 1);
    }
  }
});

test('Bonk Garden maps every raised target and its key badge to the nearest hole', () => {
  for (const raised of [false, true]) {
    for (let i = 0; i < 12; i++) {
      const { s, r } = round('bonk-garden');
      for (const a of s.holes) {
        a.t = 1;
        a.rabbit = false;
      }
      const a = s.holes[i];
      r.down(...D.project(a.x, raised ? 1.02 : 0.18, raised ? a.z : a.z + 0.86));
      assert.equal(s.selected, i);
      assert.equal(s.done, 1);
      assert.equal(a.t, 0);
    }
  }
  const { s, press } = round('bonk-garden');
  press('ArrowUp');
  press('ArrowLeft');
  press('ArrowLeft');
  assert.equal(s.selected, 0, 'arrows stop at the edge');
  Object.assign(s.holes[0], { rabbit: true, t: 1 });
  press('Space');
  assert.equal(s.errors, 1);
  assert.ok(s.time < 32.5);
  press('KeyR');
  assert.equal(s.selected, 3);
});

test('holding the cannon and upgrading a tower have independent contact lifetimes', () => {
  const { s, r, step } = round('cake-guards');
  step(2);
  r.touch('pointerdown', 5, 829, 472);
  r.touch('pointerdown', 8, ...D.project(0, 0.36, -2.21));
  r.touch('pointercancel', 8);
  assert.match(s.announcement, /البرج 2، المستوى 1، رصيدك 4/);
  step(44);
  assert.ok(s.shots >= 2 && s.spots[1].power === 1);
  const shots = s.shots;
  r.touch('lostpointercapture', 5);
  step(60);
  assert.equal(s.shots, shots);
});

test('Cake Guards treats a held upgrade as a single purchase, then supports keyboard defence on all stages', () => {
  const { s, r, p, step, press } = round('cake-guards');
  const a = s.spots[1];
  press('Numpad2');
  p.held = true;
  r.down(...D.project(a.x, 1.8, a.z));
  step(41);
  assert.deepEqual([a.power, s.coins, s.shots], [2, 0, 0]);
  r.reset();
  step(30);
  assert.equal(s.shots, 0);
  for (let level = 1; level <= 6; level++) {
    const game = round('cake-guards', level);
    const { spots } = game.s;
    for (let i = 0; i < 60 && game.won() === undefined; i++) {
      const power = Math.min(...spots.map(a => a.power));
      if (game.s.coins >= 4 && power < 3) game.press('Digit' + (1 + spots.findIndex(a => a.power === power)));
      game.press('Space', 48);
    }
    assert.ok(game.won() && game.s.shots > 0 && game.s.coins >= 0);
  }
});

test('Robo Swarm rewards movement and reserves the last point for one commander', () => {
  for (let level = 1; level <= 6; level++) {
    const idle = round('robo-swarm', level);
    idle.step(2100);
    assert.equal(idle.won(), false);
    const { s, press, won } = round('robo-swarm', level);
    let commander;
    for (let i = 0; i < 34 && won() === undefined; i++) {
      press(['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'][i % 4], 82);
      if (!s.boss || won()) continue;
      commander ??= s.boss;
      assert.equal(s.bots.length, 1);
      assert.equal(s.bots[0], commander);
      assert.equal(s.done, s.goal - 1);
    }
    assert.ok(won() && commander && commander.hp === 0);
    assert.equal(s.done, s.goal);
  }
  const duo = round('robo-swarm', 1, 2);
  duo.press('Space');
  duo.press('Space');
  duo.press('Enter');
  assert.equal(duo.s.dashes, 2, 'cooldowns are per player');
});

test('Skybound Golf follows the projected pull and can sink all six courses, including rebounds', () => {
  for (let level = 1; level <= 6; level++) {
    const { s, r, step, p, won } = round('skybound-golf', level);
    for (let i = 0; i < 8 && won() === undefined; i++) {
      const [x, y] = D.project(s.x, 0.28, s.z);
      const [hx, hy] = D.project(s.hole.x, 0.28, s.hole.z);
      const speed = Math.sqrt(10 * Math.hypot(s.hole.x - s.x, s.hole.z - s.z));
      const scale = (speed - 1.5) / 12.3 * 151 / Math.hypot(hx - x, hy - y);
      Object.assign(p, { sx: Math.round(x), sy: Math.round(y), held: true });
      r.down(p.sx, p.sy);
      const end = [Math.round(x + (x - hx) * scale), Math.round(y + (y - hy) * scale)];
      r.move(...end);
      p.held = false;
      r.up(...end);
      assert.ok(s.rolling);
      step(220);
    }
    assert.ok(won(), 'course ' + level);
    assert.equal(s.errors, s.strokes - 1);
  }
});

test('Skybound Golf cancels interrupted shots and ignores releases from another device', () => {
  const { r, s, step, press } = round('skybound-golf');
  r.key('Space');
  step(40);
  r.up(480, 360);
  r.release('Enter');
  assert.ok(s.charge > 0.5 && !s.rolling);
  r.reset();
  r.release('Space');
  assert.equal(s.strokes, 0);
  press('ArrowRight', 9);
  press('Space', 54);
  step(180);
  assert.equal(s.score, 320);
});

test('late beach stages reward a timed swing more than jumping before the cue', () => {
  function strike(height) {
    const { s, step, press } = round('crab-volley', 6);
    for (let i = 0; i < 140 && s.ball.y > height; i++) step();
    press('Space');
    for (let i = 0; i < 60 && !s.returns; i++) step();
    assert.equal(s.returns, 1);
    return s;
  }
  const early = strike(4.45), timed = strike(3.04);
  assert.ok(!early.smashes && timed.smashes);
  assert.ok(early.ball.vx < timed.ball.vx);
});

test('stationary tower and bumper shadows survive reuse of the scenery buffers', t => {
  const shadows = t.mock.method(D, 'shadow').mock;
  for (const slug of ['cake-guards', 'skybound-golf']) {
    shadows.resetCalls();
    const { draw } = round(slug, 6);
    const first = shadows.calls.map(call => call.arguments);
    assert.ok(first.length >= 4);
    shadows.resetCalls();
    draw();
    assert.deepEqual(shadows.calls.map(call => call.arguments), first);
  }
});

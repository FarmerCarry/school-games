/* One perspective scene per game. A batch per geometry, with a matrix and
 * linear colour per instance, lets the small meshes share one draw call.
 * Y is height. The default camera faces towards negative Z. */
Kit.scene = (slug, canvas, onLost, onRestored) => {
  const T = THREE,
    gfx = Kit.gfx(slug, { apply: () => resize() });
  const ctx = Kit.webgl.createRenderer(canvas, {
    gfx,
    srgb: true,
    max: 1.35,
    softRatio: 0.9,
    noGL: { callFail: true }
  });
  if (!ctx) return;
  const { renderer, software } = ctx;
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(42, 16 / 9, 0.08, 220);
  const pacer = Kit.webgl.pacer(renderer, { always: true, duty: 0 });
  const guard = Kit.webgl.watchContext(canvas, { onLost, onRestored });
  const shadowPool = Kit.webgl.blobShadowPool(scene, 300, { opacity: 0.52 });
  let pixelHeight, width, height, leftWidth, rightWidth, half = -1;
  function resize() {
    const w = Math.max(1, Math.round(Math.min(innerWidth, (innerHeight * 16) / 9)));
    const h = Math.max(1, Math.round((w * 9) / 16));
    const ratio = Math.min(ctx.ratio, (software ? 960 : gfx.light ? 1050 : 1850) / w);
    pixelHeight = h * ratio;
    width = w;
    height = h;
    // Three floors viewport coordinates after scaling. Split on
    // physical pixels and use their centres so an odd final column is covered.
    const pixels = Math.floor(w * ratio);
    leftWidth = (Math.floor(pixels / 2) + 0.5) / ratio;
    rightWidth = (Math.ceil(pixels / 2) + 0.5) / ratio;
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h, false);
  }
  resize();
  addEventListener('resize', resize);
  const key = new T.DirectionalLight(0xfff2de, 2.25),
    rim = new T.DirectionalLight(0xfffaff, 1.5);
  key.position.set(-6, 10, 5);
  rim.position.set(4, 5, -8);
  scene.add(new T.HemisphereLight(0xfffcff, 0xc3bde9, 1.75), key, rim);
  const backdrop = document.createElement('canvas');
  backdrop.width = 4;
  backdrop.height = 256;
  const brush = backdrop.getContext('2d');
  const sky = new T.CanvasTexture(backdrop);
  sky.colorSpace = T.SRGBColorSpace;
  scene.fog = new T.Fog(0xb2efff, 23, 74);
  let lastTheme;
  function light(theme) {
    if (theme === lastTheme) return;
    lastTheme = theme;
    const [a, b] = {
      neon: ['#24114b', '#674bd7'],
      space: ['#160f41', '#3f4198'],
      sugar: ['#ff7bc7', '#ffe5a6'],
      jungle: ['#43bcf4', '#fff5b5'],
      kitchen: ['#ffb399', '#fff1bc'],
      school: ['#52b7ff', '#e2fcff']
    }[theme] || ['#39b6ff', '#d1f8ff'];
    const grad = brush.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, a);
    grad.addColorStop(1, b);
    brush.fillStyle = grad;
    brush.fillRect(0, 0, 4, 256);
    sky.needsUpdate = true;
    scene.fog.color.set(b);
  }
  // Rounded cube with normals continuous over the seams.
  function rounded() {
    const geo = new T.BoxGeometry(1, 1, 1, 3, 3, 3),
      { position, normal } = geo.attributes;
    const pt = new T.Vector3(),
      core = new T.Vector3();
    for (let i = 0; i < position.count; i++) {
      pt.fromBufferAttribute(position, i);
      core.copy(pt).clampScalar(-0.33, 0.33);
      pt.sub(core).normalize();
      normal.setXYZ(i, pt.x, pt.y, pt.z);
      pt.multiplyScalar(0.17).add(core);
      position.setXYZ(i, pt.x, pt.y, pt.z);
    }
    return geo;
  }
  const lit = new T.MeshPhongMaterial({ shininess: 26, specular: 0x202032 }),
    matte = new T.MeshLambertMaterial(),
    bright = new T.MeshBasicMaterial();
  const pools = [];
  const color = new T.Color(),
    cache = new Map();
  const matrix = new T.Matrix4(),
    rot = new T.Euler(),
    quat = new T.Quaternion(),
    pos = new T.Vector3(),
    scale = new T.Vector3();
  const parents = [new T.Matrix4()];
  const sizes = [1];
  let depth = 0;
  function transform(x, y, z, w, h, d, yaw = 0, roll = 0, pitch = 0) {
    if (yaw || roll || pitch) {
      quat.setFromEuler(rot.set(pitch, yaw, roll, 'YXZ'));
      matrix.compose(pos.set(x, y, z), quat, scale.set(w, h, d));
    } else matrix.makeScale(w, h, d).setPosition(x, y, z);
    if (depth) matrix.premultiply(parents[depth]);
  }
  function group(x, y, z, sz, yaw, roll, pitch, draw) {
    transform(x, y, z, sz, sz, sz, yaw, roll, pitch);
    depth++;
    sizes[depth] = sizes[depth - 1] * Math.abs(sz);
    (parents[depth] ??= new T.Matrix4()).copy(matrix);
    draw();
    depth--;
  }
  // An instanced draw normally tests the bounding volume of the entire pool.
  // Test each centre in view space before sending its transform to the GPU.
  // All group transforms are uniformly scaled, so half a unit cube's diagonal
  // times the longest scaled axis encloses even a rotated child model.
  let fx, fy, sideX, sideY, focal;
  function pool(geo, max, mat) {
    const mesh = new T.InstancedMesh(geo, mat, max);
    // Select the instanced-colour shader even for a pool not used on the title.
    mesh.setColorAt(0, color);
    mesh.instanceColor.setUsage(T.DynamicDrawUsage);
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.count = 0;
    mesh.fixedCount = 0;
    scene.add(mesh);
    pools.push(mesh);
    return mesh;
  }
  function batch(geo, max, mat = lit, detail, distant, cutoff = 24) {
    // Reserve the larger buffers for terrain and scenery. Keep the full
    // original capacity available without uploading unused slots on startup.
    const capacity = Math.min(max, max >= 1600 ? 1024 : 256);
    const main = pool(geo, capacity, mat);
    const small = detail && pool(detail, capacity, mat);
    const tiny = distant && pool(distant, capacity, mat);
    return (x, y, z, w, h, d, col, yaw, roll, pitch) => {
      // Ungrouped scenery already supplies a world-space centre. Skip its
      // rotation and matrix work entirely when it is outside the view.
      if (depth) transform(x, y, z, w, h, d, yaw, roll, pitch);
      const m = matrix.elements,
        v = camera.matrixWorldInverse.elements;
      const a = depth ? m[12] : x,
        b = depth ? m[13] : y,
        c = depth ? m[14] : z;
      const size = sizes[depth] * Math.max(Math.abs(w), Math.abs(h), Math.abs(d));
      const radius = size * 0.867;
      const distance = -(v[2] * a + v[6] * b + v[10] * c + v[14]);
      if (distance + radius < camera.near || distance - radius > camera.far) return;
      const vx = v[0] * a + v[4] * b + v[8] * c + v[12];
      const vy = v[1] * a + v[5] * b + v[9] * c + v[13];
      if (Math.abs(vx) * fx > distance + radius * sideX || Math.abs(vy) * fy > distance + radius * sideY) return;
      // Keep the same lighting and smooth normals for small round details.
      let mesh = tiny && size * focal < distance * 10 ? tiny : small && size * focal < distance * cutoff ? small : main;
      if (mesh.count === capacity) {
        if (capacity === max) return;
        mesh = (mesh.overflow ??= pool(mesh.geometry, max - capacity, mat));
        if (mesh.count >= max - capacity) return;
      }
      if (!depth) transform(x, y, z, w, h, d, yaw, roll, pitch);
      if (!cache.has(col)) cache.set(col, color.set(col).clone());
      mesh.setColorAt(mesh.count, cache.get(col));
      mesh.setMatrixAt(mesh.count++, matrix);
    };
  }
  const block = new T.BoxGeometry();
  const box = batch(block, 2000, matte);
  const cube = batch(rounded(), 900, lit, block, null, 10);
  const sphere = (w, h) => new T.SphereGeometry(0.5, w, h);
  const medium = sphere(12, 9);
  const ball = batch(
    gfx.light ? medium : sphere(18, 14),
    1200,
    lit,
    gfx.light ? sphere(9, 7) : medium,
    sphere(6, 5)
  );
  // A double-sided, raised five-point stamp. The ten rim quads connect
  // both faces so rotating coins stay solid even when seen edge-on.
  function starStamp() {
    const vertices = [];
    function point(i, side) {
      const angle = i * Math.PI / 5, r = i % 2 ? 0.16 : 0.35;
      return [Math.sin(angle) * r, Math.cos(angle) * r, side * 0.13];
    }
    for (let i = 0; i < 10; i++) {
      const a = point(i, 1), b = point(i + 1, 1), c = point(i, -1), d = point(i + 1, -1);
      vertices.push(0, 0, 0.168, ...b, ...a, 0, 0, -0.168, ...c, ...d, ...a, ...b, ...c, ...c, ...b, ...d);
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
    geo.computeVertexNormals();
    return geo;
  }
  // Join the lobes of a cloud into one smooth closed surface. Shared vertices
  // keep the lighting continuous from the scalloped rim to the landing pad.
  function cloudShape() {
    const segments = 48, vertices = [0, -0.25, 0], indices = [];
    // Radius, height, radius variation, height variation, bottom to top.
    const rings = [
      [0.32, -0.228, 0.028, -0.02],
      [0.45, -0.19, 0.048, -0.022],
      [0.51, -0.105, 0.052, -0.008],
      [0.50, -0.045, 0.05, 0.014],
      [0.434, 0.012, 0.039, 0.03],
      [0.33, 0.04, 0.02, 0.021],
      [0.206, 0.086, 0.006, 0.004]
    ];
    const top = 1 + rings.length * segments;
    for (const [j, [r, h, dr, dh]] of rings.entries()) {
      for (let i = 0; i < segments; i++) {
        const angle = i * 2 * Math.PI / segments;
        const lobe = Math.cos(8 * angle), radius = r + dr * lobe;
        vertices.push(radius * Math.sin(angle), h + dh * lobe, radius * Math.cos(angle));
        const a = 1 + j * segments + i, b = i === segments - 1 ? a - i : a + 1;
        if (!j) indices.push(0, b, a);
        if (j === rings.length - 1) indices.push(a, b, top);
        else indices.push(a, b, a + segments, b, b + segments, a + segments);
      }
    }
    vertices.push(0, 0.102, 0);
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }
  // Only allocate the specialty meshes in games that actually use them.
  let star, cloud, shaft, point, panel, hill;
  const cyl = batch(new T.CylinderGeometry(0.5, 0.5, 1, 20), 600, lit, new T.CylinderGeometry(0.5, 0.5, 1, 10));
  const cone = batch(new T.CylinderGeometry(0.065, 0.5, 1, 12), 400, matte,
    new T.CylinderGeometry(0.065, 0.5, 1, 8));
  const ring = batch(new T.TorusGeometry(0.39, 0.105, 8, 30), 300, lit,
    new T.TorusGeometry(0.39, 0.105, 5, 14));
  const jewel = batch(new T.OctahedronGeometry(0.55), 400);
  const glow = batch(block, 800, bright);
  // Each panel colour shares the existing toy or glow shader. Allocate
  // these pools once, only for games that register the model.
  function model(build, options) {
    const parts = build(T).map(([geometry, color]) => ({
      draw: batch(geometry, 4, options?.unlit ? bright : lit), color
    }));
    return () => {
      for (const part of parts) part.draw(0, 0, 0, 1, 1, 1, part.color);
    };
  }
  function eye(x, y, z, tx = 0, ty = 0, tz = 0, fov = 42) {
    const aspect = half < 0 ? 16 / 9 : 8 / 9;
    if (camera.fov !== fov || camera.aspect !== aspect) {
      camera.fov = fov;
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
    }
    camera.position.set(x, y, z);
    camera.lookAt(tx, ty, tz);
    camera.updateMatrixWorld();
    fx = camera.projectionMatrix.elements[0];
    fy = camera.projectionMatrix.elements[5];
    sideX = Math.hypot(fx, 1);
    sideY = Math.hypot(fy, 1);
    focal = fy * pixelHeight * 0.5;
  }
  const v = new T.Vector3();
  function project(x, y, z) {
    v.set(x, y, z).project(camera);
    return [half < 0 ? (1 + v.x) * 480 : half * 480 + (1 + v.x) * 240, (1 - v.y) * 270];
  }
  // Intersect the pointer ray with a playing surface. Used by board games,
  // aiming, dragging and steering. Read it using the camera of the last frame.
  function pick(x, y, height = 0, vertical = false) {
    v.set(x / 480 - 1, 1 - y / 270, 0.5)
      .unproject(camera)
      .sub(camera.position);
    const axis = vertical ? 'z' : 'y',
      origin = camera.position;
    v.multiplyScalar((height - origin[axis]) / (v[axis] || 0.0001)).add(origin);
    return v.clone();
  }
  // The ground is opaque. If each far corner reaches the slab within
  // its footprint, so does every ray between them. Keep the sky for a
  // grazing camera, a transformed floor or a view beyond any edge.
  function ground(y, color) {
    box(0, y - 0.39, 0, 100, 0.78, 150, color);
    const eye = camera.position;
    if (depth || eye.y - y < 1) return;
    for (let i = 0; i < 4; i++) {
      v.set(i & 1 ? 1 : -1, i & 2 ? 1 : -1, 1).unproject(camera);
      if (v.y >= y) return;
      v.lerp(eye, (y - v.y) / (eye.y - v.y));
      if (Math.abs(v.x) >= 50 || Math.abs(v.z) >= 75) return;
    }
    scene.background = null;
  }
  function rod(x, y, z, a, b, d, r, col) {
    const dx = a - x,
      dy = b - y,
      dz = d - z,
      length = Math.hypot(dx, dy, dz);
    if (length > 0.00001)
      cyl(
        (x + a) / 2,
        (y + b) / 2,
        (z + d) / 2,
        r,
        length,
        r,
        col,
        Math.atan2(dx, dz),
        0,
        Math.acos(Kit.clamp(dy / length, -1, 1))
      );
  }
  // A fixed backdrop drawn first owns the beginning of each instance buffer.
  // Keep those transforms on the GPU until the camera, resolution or set changes.
  const fixedView = new T.Matrix4();
  let fixedKey, fixedFocal, fixedFov, fixedAspect, currentKey, reused;
  let fixedSky;
  function scenery(key, draw, enclosed = false) {
    // A fixed room or floor can already fill the entire frustum. Skip the
    // full-resolution sky pass there, including when reusing the scenery.
    // A level surface seen entirely from above can use the clear colour
    // between its 3D features and skip a full-screen floor pass too.
    if (enclosed) scene.background = enclosed === true ? null : enclosed;
    if (depth || currentKey != null || pools.some((mesh) => mesh.count)) return draw(key, 0);
    currentKey = key;
    if (fixedKey === key && fixedFov === camera.fov && fixedAspect === camera.aspect &&
        fixedFocal === focal && fixedView.equals(camera.matrixWorldInverse)) {
      for (const mesh of pools) mesh.count = mesh.fixedCount;
      scene.background = fixedSky;
      reused = true;
      return;
    }
    draw(key, 0);
    fixedSky = scene.background;
    fixedFov = camera.fov;
    fixedAspect = camera.aspect;
    fixedFocal = focal;
    fixedView.copy(camera.matrixWorldInverse);
    for (const mesh of pools) mesh.fixedCount = mesh.count;
  }
  function begin(theme) {
    scene.background = sky;
    currentKey = null;
    reused = false;
    for (const pool of pools) pool.count = 0;
    shadowPool.reset();
    light(theme);
  }
  function submit() {
    fixedKey = currentKey;
    shadowPool.commit();
    for (const mesh of pools) {
      mesh.visible = mesh.count > 0;
      if (!mesh.visible) continue;
      const start = reused ? mesh.fixedCount : 0;
      const count = mesh.count - start;
      if (!count) continue;
      Kit.webgl.uploadRange(mesh.instanceMatrix, count * 16, start * 16);
      Kit.webgl.uploadRange(mesh.instanceColor, count * 3, start * 3);
    }
    if (half >= 0) {
      const x = half * leftWidth, w = half ? rightWidth : leftWidth;
      renderer.setViewport(x, 0, w, height);
    }
    renderer.render(scene, camera);
  }
  // Clear the whole canvas once. Each viewport confines its own triangles
  // and sky, so both views can use the same colour and depth buffers.
  function split(draw) {
    half = 0;
    draw(0);
    submit();
    begin(lastTheme);
    half = 1;
    draw(1);
  }
  function end() {
    if (half === 1) renderer.autoClear = false;
    submit();
    if (half >= 0) {
      half = -1;
      renderer.autoClear = true;
      renderer.setViewport(0, 0, width, height);
    }
    pacer.markDrawn();
  }
  return {
    split,
    model,
    scenery,
    eye,
    project,
    pick,
    ground,
    group,
    box,
    cube,
    ball,
    cyl,
    ring,
    cone,
    glow,
    jewel,
    // A single outward-facing quad for exposed voxel faces. It uses the
    // existing matte lighting program and shares its buffer across rounds.
    get panel() {
      return (panel ??= batch(new T.PlaneGeometry(1, 1), 1600, matte));
    },
    // Distant scenery can use the road's matte shader and depth buffer.
    get hill() {
      return (hill ??= batch(medium, 40, matte));
    },
    get star() {
      return (star ??= batch(starStamp(), 128));
    },
    get cloud() {
      return (cloud ??= batch(cloudShape(), 48));
    },
    // Hexagonal pencils stand in the desk or a cup. Their base is buried
    // and their top is covered by the sharpened wood.
    get shaft() {
      return (shaft ??= batch(new T.CylinderGeometry(0.5, 0.5, 1, 6, 1, true), 64, matte));
    },
    get point() {
      return (point ??= batch(new T.CylinderGeometry(0, 0.5, 1, 6, 1, true), 128, matte));
    },
    rod,
    shadow: (x, z, size, y = 0, d = size) => shadowPool.add(x, y + 0.024, z, size, d),
    begin,
    end,
    // Start the material programs together. Three polls for completion on
    // drivers with parallel shader support and yields once on other drivers.
    prepare: () => renderer.compileAsync(scene, camera),
    ready: () => !guard.lost && pacer.mayDraw(performance.now(), true),
    gfx
  };
};

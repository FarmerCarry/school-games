// shared/webgl.js (Kit.webgl). Node only: exercises software-GPU detection, DPR clamping,
// fenceSync/finish pacing, context-loss wiring, nogl fallback, deferred boot3D, and size budget.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const kitSource = readFileSync(path.join(repo, 'shared/kit.js'), 'utf8');
const webglSource = readFileSync(path.join(repo, 'shared/webgl.js'), 'utf8');
const require = createRequire(import.meta.url);

function mockGl({ renderer = 'ANGLE (Intel, UHD 620)', unmasked = '', hasFence = true, signaled = true, lost = false } = {}) {
  let lostCalls = 0, finishes = 0, flushes = 0, deleted = 0, syncSeq = 0;
  const gl = {
    RENDERER: 0x1f01,
    SYNC_GPU_COMMANDS_COMPLETE: 0x9117,
    SYNC_STATUS: 0x9114,
    SIGNALED: 0x9119,
    UNSIGNALED: 0x9118,
    TIMEOUT_EXPIRED: 0x911b,
    ALREADY_SIGNALED: 0x911a,
    SYNC_FLUSH_COMMANDS_BIT: 1,
    getParameter(p) {
      if (p === 0x1f01) return renderer;
      if (p === 0x9246) return unmasked;
      return '';
    },
    getExtension(name) {
      if (name === 'WEBGL_debug_renderer_info' && unmasked) return { UNMASKED_RENDERER_WEBGL: 0x9246 };
      if (name === 'WEBGL_lose_context') return { loseContext() { lostCalls++; } };
      return null;
    },
    isContextLost() { return lost; },
    flush() { flushes++; },
    finish() { finishes++; },
    setSignaled(v) { signaled = v; },
    setLost(v) { lost = v; },
    get stats() { return { lostCalls, finishes, flushes, deleted, syncSeq }; }
  };
  if (hasFence) {
    gl.fenceSync = () => ({ id: ++syncSeq });
    gl.getSyncParameter = () => (signaled ? gl.SIGNALED : gl.UNSIGNALED);
    gl.clientWaitSync = () => (signaled ? gl.ALREADY_SIGNALED : gl.TIMEOUT_EXPIRED);
    gl.deleteSync = () => { deleted++; };
  }
  return gl;
}

function harness({ glFactory, dpr = 2, clock = { now: 0 }, stored = {}, session, search = '' } = {}) {
  const elements = new Map();
  const bodyChildren = [];
  const makeEl = (tag, id = '') => {
    const listeners = {}, attrs = {};
    const el = {
      tagName: tag.toUpperCase(), id, className: '', hidden: false, textContent: '', children: [],
      width: 0, height: 0,
      setAttribute(k, v) { attrs[k] = String(v); },
      getAttribute(k) { return attrs[k]; },
      appendChild(child) { this.children.push(child); if (child.id) elements.set(child.id, child); return child; },
      addEventListener(type, fn) { (listeners[type] ||= []).push(fn); },
      removeEventListener(type, fn) {
        const list = listeners[type];
        if (list) { const i = list.indexOf(fn); if (i >= 0) list.splice(i, 1); }
      },
      emit(type, ev = {}) { for (const fn of (listeners[type] || []).slice()) fn(ev); },
      getContext(kind) {
        if (kind === '2d') {
          return {
            createRadialGradient: () => ({ addColorStop() {} }),
            fillRect() {}
          };
        }
        return glFactory ? glFactory(kind) : null;
      }
    };
    if (id) elements.set(id, el);
    return el;
  };
  const body = makeEl('body');
  body.appendChild = child => { bodyChildren.push(child); if (child.id) elements.set(child.id, child); return child; };
  const document = {
    hidden: false,
    documentElement: makeEl('html'),
    body,
    createElement: tag => makeEl(tag),
    getElementById: id => elements.get(id) || null,
    addEventListener() {}
  };
  const values = new Map(Object.entries(stored));
  const sessionMap = session instanceof Map ? session : new Map(Object.entries(session || {}));
  const sessionStorage = session === 'throw' ? {
    getItem() { throw new Error('blocked'); },
    setItem() { throw new Error('blocked'); }
  } : {
    getItem: k => sessionMap.get(k) ?? null,
    setItem: (k, v) => sessionMap.set(k, String(v)),
    removeItem: k => sessionMap.delete(k)
  };
  const timers = [], rafs = [];
  const window = {
    document, parent: null, devicePixelRatio: dpr,
    location: { search },
    performance: { now: () => clock.now },
    localStorage: {
      getItem: k => values.get(k) ?? null,
      setItem: (k, v) => values.set(k, String(v)),
      removeItem: k => values.delete(k)
    },
    sessionStorage,
    addEventListener() {},
    matchMedia: () => ({ matches: false, addEventListener() {}, addListener() {} }),
    requestAnimationFrame(fn) { rafs.push(fn); return rafs.length; },
    cancelAnimationFrame(id) { rafs[id - 1] = null; }
  };
  window.parent = window;
  const context = {
    window, document, console, Intl, WeakSet,
    setTimeout(fn, ms) { timers.push({ fn, ms, cleared: false }); return timers.length; },
    clearTimeout(id) { if (timers[id - 1]) timers[id - 1].cleared = true; },
    requestAnimationFrame: window.requestAnimationFrame,
    cancelAnimationFrame: window.cancelAnimationFrame
  };
  vm.runInNewContext(kitSource, context, { filename: 'kit.js' });
  let canvasCreates = 0;
  const baseCreate = document.createElement;
  document.createElement = tag => { if (tag === 'canvas') canvasCreates++; return baseCreate(tag); };
  vm.runInNewContext(webglSource, context, { filename: 'webgl.js' });
  assert.equal(canvasCreates, 0, 'loading webgl.js does not create a canvas or touch WebGL');
  return { window, document, elements, bodyChildren, timers, rafs, makeEl, Kit: window.Kit, webgl: window.Kit.webgl, clock, sessionMap };
}

test('loading without Kit defines nothing and does not throw', () => {
  const window = {};
  assert.doesNotThrow(() => vm.runInNewContext(webglSource, { window }, { filename: 'webgl.js' }));
  assert.equal(window.Kit, undefined);
});

test('software-renderer detection checks RENDERER and WEBGL_debug_renderer_info, caches, and releases probe context', () => {
  const probeGl = mockGl({ renderer: 'WebKit WebGL', unmasked: 'Google SwiftShader' });
  let probes = 0;
  const h = harness({ glFactory: () => { probes++; return probeGl; } });
  const p1 = h.webgl.probe();
  assert.deepEqual({ ...p1 }, { ok: true, software: true, renderer: 'Google SwiftShader' });
  assert.equal(probeGl.stats.lostCalls, 1, 'probe releases its temporary context');
  assert.equal(h.webgl.isSoftware(), true);
  assert.equal(probes, 1, 'probe result is cached');
  for (const name of ['llvmpipe (LLVM 15)', 'Microsoft Basic Render Driver', 'Mesa Offscreen', 'Direct3D11 WARP', 'Software Rasterizer']) {
    const g = mockGl({ renderer: 'ANGLE', unmasked: name });
    assert.equal(h.webgl.isSoftware(g), true, name);
    assert.equal(g.stats.lostCalls, 0, 'inspecting a live context never loses it');
  }
  assert.equal(h.webgl.isSoftware(mockGl({ renderer: 'ANGLE (Intel, UHD 630)' })), false);
  const none = harness({ glFactory: () => null });
  assert.deepEqual({ ...none.webgl.probe() }, { ok: false, software: false, renderer: '' });
  assert.equal(none.webgl.isSoftware(), false);
});

test('pixelRatio clamps cleanly for hardware, software, Kit.gfx light, and low modes', () => {
  const h = harness({ glFactory: () => mockGl({ renderer: 'Intel UHD' }), dpr: 2 });
  assert.equal(h.webgl.pixelRatio(), 1.5);
  assert.equal(h.webgl.pixelRatio({ max: 1.25 }), 1.25);
  assert.equal(h.webgl.pixelRatio({ software: true }), 0.75);
  assert.equal(h.webgl.pixelRatio({ software: true, softRatio: 0.7 }), 0.7);
  assert.equal(h.webgl.pixelRatio({ gfx: { light: true } }), 0.75);
  assert.equal(h.webgl.pixelRatio({ low: true }), 0.5);
  assert.equal(h.webgl.pixelRatio({ low: true, lowRatio: 0.6 }), 0.6);
});

test('pacer and whenDrawn pace software frames via fenceSync and fall back to finish() on WebGL1', () => {
  const clock = { now: 100 };
  const gl = mockGl({ renderer: 'WebKit WebGL', unmasked: 'SwiftShader', hasFence: true, signaled: false });
  const h = harness({ glFactory: () => gl, clock });
  const p = h.webgl.pacer(gl, { software: true });
  assert.equal(p.mayDraw(100, false), true);
  p.markDrawn();
  assert.equal(gl.stats.syncSeq, 1);
  assert.equal(gl.stats.flushes, 1);
  assert.equal(p.mayDraw(120, false), false, 'waits while fence is unsignaled');
  assert.equal(p.mayDraw(120, true), true, 'playing frames bypass menu pacing');
  gl.setSignaled(true);
  clock.now = 160;
  assert.equal(p.mayDraw(160, false), false, 'respects busy * 2 cooldown after 60 ms frame');
  assert.equal(p.mayDraw(220, false), true, 'allows next draw once cooldown passes');
  assert.equal(gl.stats.deleted, 1);

  let drawn = 0;
  gl.setSignaled(false);
  p.whenDrawn(() => { drawn++; }, 5000);
  assert.equal(drawn, 0);
  gl.setSignaled(true);
  h.timers.filter(t => !t.cleared).forEach(t => t.fn());
  assert.equal(drawn, 1);
  p.dispose();

  // WebGL1 fallback (no fenceSync): uses finish() and still invokes done().
  const gl1 = mockGl({ renderer: 'SwiftShader', hasFence: false });
  let done1 = 0;
  const p1 = h.webgl.pacer(gl1, { software: true });
  p1.markDrawn();
  assert.equal(gl1.stats.finishes, 1);
  h.webgl.whenDrawn(gl1, () => { done1++; });
  assert.equal(done1, 1);
  assert.equal(gl1.stats.finishes, 2);
});

test('watchContext prevents default, toggles notice, fires callbacks, and detaches cleanly', () => {
  const h = harness();
  const canvas = h.makeEl('canvas');
  const notice = h.makeEl('div', 'ctxNotice');
  notice.hidden = true;
  const events = [];
  const w = h.webgl.watchContext(canvas, {
    notice: 'ctxNotice',
    onLost: () => events.push('lost'),
    onRestored: () => events.push('restored')
  });
  assert.equal(w.lost, false);
  let prevented = false;
  canvas.emit('webglcontextlost', { preventDefault() { prevented = true; } });
  assert.equal(prevented, true);
  assert.equal(w.lost, true);
  assert.equal(notice.hidden, false);
  canvas.emit('webglcontextrestored', {});
  assert.equal(w.lost, false);
  assert.equal(notice.hidden, true);
  assert.deepEqual(events, ['lost', 'restored']);
  w.detach();
  canvas.emit('webglcontextlost', { preventDefault() {} });
  assert.equal(w.lost, false);
});

test('watchContext reports unrecovered webglcontextlost to Kit.fail("webgl") and cancels on restore or detach', () => {
  const h = harness();
  const posted = [];
  h.window.parent = { postMessage(msg) { posted.push(msg); } };
  const canvas = h.makeEl('canvas');
  const w = h.webgl.watchContext(canvas, { failAfterMs: 5000 });
  // Transient loss + restore cancels the timeout without calling Kit.fail.
  canvas.emit('webglcontextlost', { preventDefault() {} });
  assert.equal(h.timers.length, 1);
  assert.equal(h.timers[0].ms, 5000);
  canvas.emit('webglcontextrestored', {});
  assert.equal(h.timers[0].cleared, true, 'restore cancels the unrecovered-loss fail timer');
  assert.equal(posted.length, 0);

  // Detach also cancels a pending loss timer.
  canvas.emit('webglcontextlost', { preventDefault() {} });
  const t2 = h.timers[1];
  assert.equal(t2.cleared, false);
  w.detach();
  assert.equal(t2.cleared, true, 'detach cancels the unrecovered-loss fail timer');
  assert.equal(posted.length, 0);

  // Unrecovered loss fires Kit.fail with sub='webgl'.
  const h2 = harness();
  const posted2 = [];
  h2.window.parent = { postMessage(msg) { posted2.push(msg); } };
  const c2 = h2.makeEl('canvas');
  h2.webgl.watchContext(c2, { failAfterMs: 5000 });
  c2.emit('webglcontextlost', { preventDefault() {} });
  h2.timers.filter(t => !t.cleared).forEach(t => t.fn());
  assert.equal(posted2.length, 1);
  assert.equal(posted2[0].type, 'sg:error');
  assert.equal(posted2[0].sub, 'webgl');
});

test('showNoGL reveals an existing #nogl or creates an Arabic fallback panel and hides targets', () => {
  const h = harness();
  const title = h.makeEl('div', 'title');
  const created = h.webgl.showNoGL({ hide: 'title' });
  assert.equal(title.hidden, true);
  assert.equal(created.id, 'sg-nogl');
  assert.equal(created.hidden, false);
  assert.equal(created.getAttribute('role'), 'alert');
  assert.match(created.children[0].children[1].textContent, /ثلاثية الأبعاد/);

  const h2 = harness();
  const existing = h2.makeEl('div', 'nogl');
  existing.hidden = true;
  const shown = h2.webgl.showNoGL();
  assert.equal(shown, existing);
  assert.equal(existing.hidden, false);

  const h3 = harness();
  const posted = [];
  h3.window.parent = { postMessage(msg) { posted.push(msg); } };
  h3.webgl.showNoGL({ callFail: true });
  assert.equal(posted.length, 1);
  assert.equal(posted[0].type, 'sg:error');
  assert.equal(posted[0].sub, 'webgl', 'noGL tags Kit.fail with normalized webgl sub');

  const h4 = harness();
  const posted4 = [];
  h4.window.parent = { postMessage(msg) { posted4.push(msg); } };
  assert.equal(h4.webgl.createRenderer(h4.makeEl('canvas'), { noGL: { callFail: true } }), null);
  assert.equal(posted4.length, 1);
  assert.equal(posted4[0].sub, 'webgl', 'createRenderer noGL failure tags sg:error with webgl');
});

test('boot runs once via rAF + setTimeout(0) or fallback timer when rAF is blocked', () => {
  const h = harness();
  let runs = 0;
  h.webgl.boot(() => { runs++; });
  assert.equal(runs, 0);
  h.rafs.shift()();
  assert.equal(runs, 0, 'defers via setTimeout(0) after rAF');
  h.timers.filter(t => !t.cleared).forEach(t => t.fn());
  assert.equal(runs, 1, 'fallback timer does not run it a second time');

  const h2 = harness();
  let runs2 = 0;
  h2.webgl.boot(() => { runs2++; }, { fallbackMs: 80 });
  // Simulate test-offline.mjs where rAF never fires: fallback timer still boots once.
  h2.timers.filter(t => !t.cleared).forEach(t => t.fn());
  assert.equal(runs2, 1);
});

test('pixelRatio and createRenderer auto-protect software GPUs and respect sg:site:gfx-light', () => {
  const softH = harness({ glFactory: () => mockGl({ renderer: 'ANGLE', unmasked: 'Google SwiftShader' }), dpr: 2 });
  assert.equal(softH.webgl.pixelRatio(), 0.75, 'auto-detects software GPU when opts.software is omitted');

  for (const val of ['1', 'true']) {
    const h = harness({ glFactory: () => mockGl({ renderer: 'Intel UHD' }), dpr: 2, stored: { 'sg:site:gfx-light': val } });
    assert.equal(h.webgl.pixelRatio(), 0.75, 'honors sg:site:gfx-light=' + val);
    assert.equal(h.webgl.pixelRatio({ gfx: { light: false } }), 1.5, 'explicit gfx.light=false overrides site flag');
    assert.equal(h.webgl.pixelRatio({ light: false }), 1.5, 'explicit opts.light=false overrides site flag');
    let capturedParams = null, setRatio = null;
    const gl = mockGl({ renderer: 'Intel UHD' });
    h.window.THREE = {
      WebGLRenderer: class {
        constructor(p) { capturedParams = p; }
        setPixelRatio(r) { setRatio = r; }
        getContext() { return gl; }
      }
    };
    const res = h.webgl.createRenderer(h.makeEl('canvas'));
    assert.equal(res.software, false);
    assert.equal(res.light, true);
    assert.equal(res.ratio, 0.75);
    assert.equal(setRatio, 0.75);
    assert.equal(capturedParams.antialias, false, 'disables MSAA under sg:site:gfx-light=' + val);
  }
});

test('uploadRange, shrinkCount, and blobShadowPool skip 0-count uploads and write compact instanced shadows', () => {
  const h = harness();
  const attr = { updateRanges: [], needsUpdate: false };
  h.webgl.uploadRange(attr, 0);
  assert.equal(attr.needsUpdate, false, 'skips GPU upload when count === 0');
  assert.equal(attr.updateRanges.length, 0);
  h.webgl.uploadRange(attr, 48);
  assert.equal(attr.needsUpdate, true);
  assert.equal(attr.updateRanges.length, 1);
  assert.deepEqual({ ...attr.updateRanges[0] }, { start: 0, count: 48 });
  const rngRef = attr.updateRanges[0];
  attr.needsUpdate = false;
  h.webgl.uploadRange(attr, 32, 16);
  assert.equal(attr.updateRanges[0], rngRef, 'reuses range object without allocating');
  assert.deepEqual({ ...attr.updateRanges[0] }, { start: 16, count: 32 });
  h.webgl.uploadRange(attr, 48);
  assert.equal(attr.updateRanges[0].start, 0);
  const legacy = { updateRange: {} };
  h.webgl.uploadRange(legacy, 12, 6);
  assert.deepEqual(legacy.updateRange, { offset: 6, count: 12 });

  const mesh = { count: 10, instanceMatrix: { count: 8, updateRanges: [], needsUpdate: false } };
  assert.equal(h.webgl.shrinkCount(mesh, 0), 0);
  assert.equal(mesh.count, 0);
  assert.equal(mesh.instanceMatrix.needsUpdate, false, 'shrinkCount(0) skips GPU upload');
  assert.equal(h.webgl.shrinkCount(mesh, 12), 8, 'clamps to capacity');
  assert.equal(mesh.count, 8);
  assert.equal(mesh.instanceMatrix.needsUpdate, true);
  assert.equal(mesh.instanceMatrix.updateRanges[0].count, 128);

  const added = [], removed = [];
  let disposed = 0, rotated = 0, usage = null;
  h.window.THREE = {
    DynamicDrawUsage: 35048,
    CanvasTexture: class { constructor(c) { this.image = c; } dispose() { disposed++; } },
    PlaneGeometry: class { rotateX(a) { rotated = a; } dispose() { disposed++; } },
    MeshBasicMaterial: class { constructor(o) { this.opts = o; } dispose() { disposed++; } },
    InstancedMesh: class {
      constructor(g, m, n) {
        this.geometry = g; this.material = m; this.count = n;
        this.instanceMatrix = {
          count: n, array: new Float32Array(n * 16), updateRanges: [], needsUpdate: false,
          setUsage(u) { usage = u; }
        };
      }
    }
  };
  const scene = { add: m => added.push(m), remove: m => removed.push(m) };
  const pool = h.webgl.blobShadowPool(scene, 4, { opacity: 0.5, yOffset: 0.02 });
  assert.equal(added.length, 1);
  assert.equal(pool.mesh.count, 0);
  assert.equal(usage, 35048);
  assert.ok(Math.abs(rotated + Math.PI / 2) < 1e-6);
  assert.equal(pool.commit(), 0);
  assert.equal(pool.mesh.instanceMatrix.needsUpdate, false);
  assert.equal(pool.add(3, 0, -5, 2, 1.5), 0);
  assert.equal(pool.add(1, 0, 2, 1, 1, Math.PI / 2), 1);
  assert.equal(pool.commit(), 2);
  assert.equal(pool.mesh.count, 2);
  assert.equal(pool.mesh.instanceMatrix.needsUpdate, true);
  assert.equal(pool.mesh.instanceMatrix.updateRanges[0].count, 32);
  const a = pool.mesh.instanceMatrix.array;
  assert.equal(a[0], 2); assert.equal(a[10], 1.5); assert.equal(a[12], 3); assert.ok(Math.abs(a[13] - 0.02) < 1e-6); assert.equal(a[14], -5);
  assert.ok(Math.abs(a[16]) < 1e-6 && Math.abs(a[18] + 1) < 1e-6 && Math.abs(a[24] - 1) < 1e-6, 'writes Y rotation cleanly');
  pool.clear();
  assert.equal(pool.mesh.count, 0);
  pool.dispose();
  assert.equal(removed.length, 1);
  assert.equal(disposed, 3);
});

test('createRenderer and pixelRatio hard-guard software/light GPUs (AA=false, ratio<=0.75) unless ?hq overrides', () => {
  const mkThree = gl => {
    const out = { params: null, ratio: null };
    out.THREE = {
      WebGLRenderer: class {
        constructor(p) { out.params = p; }
        setPixelRatio(r) { out.ratio = r; }
        getContext() { return gl; }
      }
    };
    return out;
  };
  const softGl = mockGl({ renderer: 'ANGLE', unmasked: 'Google SwiftShader' });
  const h = harness({ glFactory: () => softGl, dpr: 2 });
  const t1 = mkThree(softGl);
  h.window.THREE = t1.THREE;
  const r1 = h.webgl.createRenderer(h.makeEl('canvas'), { softRatio: 1.0, max: 1.75, antialias: true });
  assert.equal(r1.software, true);
  assert.equal(r1.ratio, 0.75, 'software softRatio > 0.75 is clamped to 0.75');
  assert.equal(t1.ratio, 0.75);
  assert.equal(t1.params.antialias, false, 'software forces antialias: false even when caller passes true');
  assert.equal(h.webgl.pixelRatio({ software: true, softRatio: 1.0, max: 1.75 }), 0.75);

  const lightGl = mockGl({ renderer: 'Intel UHD' });
  const lh = harness({ glFactory: () => lightGl, dpr: 2, stored: { 'sg:site:gfx-light': 'true' } });
  const t2 = mkThree(lightGl);
  lh.window.THREE = t2.THREE;
  const r2 = lh.webgl.createRenderer(lh.makeEl('canvas'), { lightScale: 1.0, antialias: true });
  assert.equal(r2.light, true);
  assert.equal(r2.ratio, 0.75, 'light mode clamps ratio <= 0.75');
  assert.equal(t2.params.antialias, false, 'light mode forces antialias: false even when caller passes true');

  const hq = harness({ glFactory: () => softGl, dpr: 2, search: '?hq' });
  const t3 = mkThree(softGl);
  hq.window.THREE = t3.THREE;
  const r3 = hq.webgl.createRenderer(hq.makeEl('canvas'), { softRatio: 1.0, max: 1.75, antialias: true });
  assert.equal(r3.ratio, 1.0, '?hq overrides software softRatio clamp');
  assert.equal(t3.params.antialias, true, '?hq overrides software antialias guardrail');
  assert.equal(hq.webgl.pixelRatio({ software: true, softRatio: 1.0, max: 1.75 }), 1.0);
});

test('probe() caches result in sessionStorage across games, honors force=true, and survives blocked storage', () => {
  const sharedSession = new Map();
  let probes1 = 0;
  const h1 = harness({
    glFactory: () => { probes1++; return mockGl({ renderer: 'WebKit WebGL', unmasked: 'Google SwiftShader' }); },
    session: sharedSession
  });
  const first = h1.webgl.probe();
  assert.deepEqual({ ...first }, { ok: true, software: true, renderer: 'Google SwiftShader' });
  assert.equal(probes1, 1);
  assert.ok(sharedSession.has('sg:webgl:probe'), 'persists probe in sessionStorage');

  let probes2 = 0;
  const h2 = harness({
    glFactory: () => { probes2++; return mockGl({ renderer: 'Intel UHD' }); },
    session: sharedSession
  });
  assert.deepEqual({ ...h2.webgl.probe() }, { ok: true, software: true, renderer: 'Google SwiftShader' });
  assert.equal(h2.webgl.isSoftware(), true);
  assert.equal(probes2, 0, 'second game skips creating throwaway WebGL probe context');

  const forced = h2.webgl.probe(true);
  assert.deepEqual({ ...forced }, { ok: true, software: false, renderer: 'Intel UHD' });
  assert.equal(probes2, 1, 'probe(true) re-probes live context and updates sessionStorage');
  assert.equal(JSON.parse(sharedSession.get('sg:webgl:probe')).software, false);

  const blocked = harness({
    glFactory: () => mockGl({ renderer: 'Intel UHD' }),
    session: 'throw'
  });
  assert.doesNotThrow(() => {
    const res = blocked.webgl.probe();
    assert.deepEqual({ ...res }, { ok: true, software: false, renderer: 'Intel UHD' });
  });

  const failedSession = new Map();
  const none = harness({ glFactory: () => null, session: failedSession });
  assert.deepEqual({ ...none.webgl.probe() }, { ok: false, software: false, renderer: '' });
  assert.equal(failedSession.has('sg:webgl:probe'), false, 'failed probe does not poison sessionStorage');
});

test('minified shared/webgl.js stays compact and fits webglBytes budget', () => {
  const esbuild = require('esbuild');
  const code = esbuild.transformSync(webglSource, { loader: 'js', minify: true, target: 'chrome100', legalComments: 'none', charset: 'utf8' }).code;
  const bytes = Buffer.byteLength(code);
  const budgets = JSON.parse(readFileSync(path.join(repo, 'tools/asset-budgets.json'), 'utf8'));
  assert.ok(bytes <= budgets.webglBytes, bytes + ' exceeds webglBytes ' + budgets.webglBytes);
});
